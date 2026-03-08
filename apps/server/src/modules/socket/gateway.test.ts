import { describe, expect, it } from 'vitest';
import type { TableSettings } from '@poker/shared';
import { TableEngine } from '../game/tableEngine.js';
import {
  type HandState,
  NEXT_HAND_START_DELAY_MS,
  buildDealOrder,
  buildHandResultSummary,
  canAccessTablePrivateState,
  shouldProcessHandComplete,
} from './gateway.js';

function makeSeats(count: number): Array<string | null> {
  return Array.from({ length: count }, (_, idx) => `u${idx + 1}`);
}

describe('buildDealOrder', () => {
  it.each([
    { count: 2, dealerSeat: 0, expected: ['u2', 'u1', 'u2', 'u1'] },
    { count: 3, dealerSeat: 1, expected: ['u3', 'u1', 'u2', 'u3', 'u1', 'u2'] },
    { count: 6, dealerSeat: 4, expected: ['u6', 'u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u1', 'u2', 'u3', 'u4', 'u5'] },
    { count: 9, dealerSeat: 8, expected: ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8', 'u9', 'u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8', 'u9'] },
  ])('builds clockwise two-round order for $count players', ({ count, dealerSeat, expected }) => {
    const seats = makeSeats(count);
    const participants = new Set(seats.filter((id): id is string => id !== null));
    const order = buildDealOrder(seats, dealerSeat, participants);

    expect(order.map((entry) => entry.playerId)).toEqual(expected);
    expect(order.filter((entry) => entry.cardIndex === 0)).toHaveLength(count);
    expect(order.filter((entry) => entry.cardIndex === 1)).toHaveLength(count);
  });

  it('skips non-participants and preserves clockwise order', () => {
    const seats: Array<string | null> = ['u1', 'u2', 'u3', 'u4', null, 'u6'];
    const participants = new Set(['u1', 'u3', 'u6']);
    const order = buildDealOrder(seats, 1, participants);
    expect(order.map((entry) => `${entry.playerId}:${entry.cardIndex}`)).toEqual([
      'u3:0',
      'u6:0',
      'u1:0',
      'u3:1',
      'u6:1',
      'u1:1',
    ]);
  });

  it('processes hand_complete once per hand id transition', () => {
    expect(
      shouldProcessHandComplete({
        currentPhase: 'hand_complete',
        previousPhase: 'river',
        handId: 'h1',
        lastProcessedHandId: null,
      }),
    ).toBe(true);

    expect(
      shouldProcessHandComplete({
        currentPhase: 'hand_complete',
        previousPhase: 'hand_complete',
        handId: 'h1',
        lastProcessedHandId: 'h1',
      }),
    ).toBe(false);

    expect(
      shouldProcessHandComplete({
        currentPhase: 'hand_complete',
        previousPhase: 'hand_complete',
        handId: 'h2',
        lastProcessedHandId: 'h1',
      }),
    ).toBe(true);

    expect(
      shouldProcessHandComplete({
        currentPhase: 'turn',
        previousPhase: 'flop',
        handId: 'h3',
        lastProcessedHandId: 'h2',
      }),
    ).toBe(false);
  });

  it('authorizes private reconnect state only for table members', () => {
    const settings: TableSettings = {
      name: 'Secure Table',
      maxPlayers: 6,
      startingStack: 1000,
      smallBlind: 5,
      bigBlind: 10,
      actionTimeoutSec: 20,
      allowSpectators: false,
      allowRebuys: true,
      blindIncreaseSchedule: null,
    };
    const table = new TableEngine({
      tableId: 'table-secure',
      tableCode: 'SEC123',
      hostUserId: 'u1',
      settings,
    });
    table.addOrReconnectPlayer('u1', 'Alice');
    table.addOrReconnectPlayer('u2', 'Bob');

    expect(canAccessTablePrivateState(table, 'u1')).toBe(true);
    expect(canAccessTablePrivateState(table, 'u2')).toBe(true);
    expect(canAccessTablePrivateState(table, 'u3')).toBe(false);
  });

  it('builds uncontested winner summary from server hand result', () => {
    const settings: TableSettings = {
      name: 'Summary Table',
      maxPlayers: 6,
      startingStack: 1000,
      smallBlind: 5,
      bigBlind: 10,
      actionTimeoutSec: 20,
      allowSpectators: false,
      allowRebuys: true,
      blindIncreaseSchedule: null,
    };
    const table = new TableEngine({
      tableId: 'table-summary-1',
      tableCode: 'SUM111',
      hostUserId: 'u1',
      settings,
    });
    table.addOrReconnectPlayer('u1', 'Alex');
    table.addOrReconnectPlayer('u2', 'Nika');
    table.takeSeat('u1', 0);
    table.takeSeat('u2', 1);
    table.setReady('u1', true);
    table.setReady('u2', true);
    table.startGame('u1');
    table.completeInitialDeal();
    const handId = table.state.hand?.handId;
    const actor = table.state.hand?.actorUserId;
    if (!handId || !actor) {
      throw new Error('Missing active hand for summary test');
    }
    table.applyAction({
      playerId: actor,
      action: 'fold',
      handId,
      actionId: 'sum-uncontested',
    });

    const summary = buildHandResultSummary(table);
    expect(summary?.outcome).toBe('uncontested');
    expect(summary?.message.toLowerCase()).toContain('uncontested');
    expect(summary?.winners).toEqual(table.state.hand?.winners);
  });

  it('builds showdown/split summary aligned with server winners', () => {
    const settings: TableSettings = {
      name: 'Summary Table 2',
      maxPlayers: 6,
      startingStack: 1000,
      smallBlind: 5,
      bigBlind: 10,
      actionTimeoutSec: 20,
      allowSpectators: false,
      allowRebuys: true,
      blindIncreaseSchedule: null,
    };
    const table = new TableEngine({
      tableId: 'table-summary-2',
      tableCode: 'SUM222',
      hostUserId: 'u1',
      settings,
    });
    table.addOrReconnectPlayer('u1', 'Alex');
    table.addOrReconnectPlayer('u2', 'Nika');
    table.takeSeat('u1', 0);
    table.takeSeat('u2', 1);
    table.setReady('u1', true);
    table.setReady('u2', true);
    table.startGame('u1');
    table.completeInitialDeal();

    const handId = table.state.hand?.handId;
    if (!handId) {
      throw new Error('Missing active hand for showdown summary test');
    }

    const firstActor = table.state.hand?.actorUserId;
    if (!firstActor) {
      throw new Error('Missing first actor');
    }
    const firstToCall = Math.max(
      0,
      (table.state.hand?.currentBet ?? 0) -
        (table.state.hand?.streetContributions[firstActor] ?? 0),
    );
    table.applyAction({
      playerId: firstActor,
      action: firstToCall > 0 ? 'call' : 'check',
      handId,
      actionId: 'sum-showdown-1',
    });
    const secondActor = table.state.hand?.actorUserId;
    if (!secondActor) {
      throw new Error('Missing second actor');
    }
    const secondToCall = Math.max(
      0,
      (table.state.hand?.currentBet ?? 0) -
        (table.state.hand?.streetContributions[secondActor] ?? 0),
    );
    table.applyAction({
      playerId: secondActor,
      action: secondToCall > 0 ? 'call' : 'check',
      handId,
      actionId: 'sum-showdown-2',
    });

    let idx = 0;
    while (table.state.hand && table.state.hand.phase !== 'hand_complete') {
      const actor = table.state.hand.actorUserId;
      if (!actor) {
        break;
      }
      idx += 1;
      table.applyAction({
        playerId: actor,
        action: 'check',
        handId,
        actionId: `sum-showdown-next-${idx}-${table.state.hand.phase}-${actor}`,
      });
    }

    const summary = buildHandResultSummary(table);
    expect(summary).toBeDefined();
    expect(summary?.winners.map((winner) => ({ userId: winner.userId, amount: winner.amount }))).toEqual(
      table.state.hand?.winners,
    );
    expect(['showdown', 'split', 'sidepot']).toContain(summary?.outcome);
    if (summary?.outcome === 'showdown') {
      expect(summary.message).toContain('with');
      expect(summary.winners[0]?.handLabel).toBeDefined();
    }
  });

  it('uses a stable next-hand transition delay constant', () => {
    expect(NEXT_HAND_START_DELAY_MS).toBe(3200);
    expect(NEXT_HAND_START_DELAY_MS).toBeGreaterThanOrEqual(2500);
  });

  it('produces descriptive full house winner summary labels', () => {
    const settings: TableSettings = {
      name: 'Summary Label Table',
      maxPlayers: 6,
      startingStack: 1000,
      smallBlind: 5,
      bigBlind: 10,
      actionTimeoutSec: 20,
      allowSpectators: false,
      allowRebuys: true,
      blindIncreaseSchedule: null,
    };
    const table = new TableEngine({
      tableId: 'table-summary-3',
      tableCode: 'SUM333',
      hostUserId: 'u1',
      settings,
    });
    table.addOrReconnectPlayer('u1', 'Alex');
    table.addOrReconnectPlayer('u2', 'Nika');
    table.takeSeat('u1', 0);
    table.takeSeat('u2', 1);
    const alex = table.state.players.get('u1');
    const nika = table.state.players.get('u2');
    if (!alex || !nika) throw new Error('missing players');
    alex.holeCards = [{ rank: 'Q', suit: 's' }, { rank: 'Q', suit: 'h' }];
    nika.holeCards = [{ rank: 'A', suit: 's' }, { rank: 'K', suit: 'c' }];
    table.state.hand = {
      handId: 'manual-hand',
      phase: 'hand_complete',
      board: [
        { rank: 'Q', suit: 'd' },
        { rank: 'T', suit: 's' },
        { rank: 'T', suit: 'h' },
        { rank: '2', suit: 'c' },
        { rank: '3', suit: 'd' },
      ],
      deck: [],
      dealerSeat: 0,
      smallBlindSeat: 0,
      bigBlindSeat: 1,
      actorUserId: null,
      actionDeadlineTs: null,
      folded: new Set<string>(),
      allIn: new Set<string>(),
      pendingToAct: new Set<string>(),
      totalContributions: { u1: 700, u2: 700 },
      streetContributions: { u1: 0, u2: 0 },
      pot: 1400,
      sidePots: [],
      currentBet: 0,
      minimumRaiseIncrement: 10,
      actionLog: [],
      winners: [{ userId: 'u1', amount: 1400 }],
      processedActionIds: new Set<string>(),
      dealingComplete: true,
    } satisfies HandState;
    const summary = buildHandResultSummary(table);
    expect(summary?.message).toContain('Full House');
    expect(summary?.winners[0]?.handLabel).toContain('Full House');
  });
});
