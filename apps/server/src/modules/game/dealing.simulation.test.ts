import { describe, expect, it } from 'vitest';
import type { TableSettings } from '@poker/shared';
import { TableEngine } from './tableEngine.js';
import { buildDealOrder } from '../socket/gateway.js';

const baseSettings: TableSettings = {
  name: 'Sim Table',
  maxPlayers: 10,
  startingStack: 1000,
  smallBlind: 5,
  bigBlind: 10,
  actionTimeoutSec: 20,
  allowSpectators: false,
  allowRebuys: true,
  blindIncreaseSchedule: null,
};

function nextSeatClockwise(seats: Array<string | null>, fromSeat: number, participants: Set<string>): number {
  for (let offset = 1; offset <= seats.length; offset += 1) {
    const seat = (fromSeat + offset) % seats.length;
    const userId = seats[seat];
    if (userId && participants.has(userId)) {
      return seat;
    }
  }
  return fromSeat;
}

function nextActiveSeatFromOrdered(
  seats: Array<string | null>,
  currentSeat: number,
  participants: Set<string>,
): number {
  return nextSeatClockwise(seats, currentSeat, participants);
}

function setupEngine(playerCount: number): TableEngine {
  const engine = new TableEngine({
    tableId: `sim-${playerCount}`,
    tableCode: `SIM${playerCount}`,
    hostUserId: 'u1',
    settings: { ...baseSettings },
  });

  for (let i = 1; i <= playerCount; i += 1) {
    const userId = `u${i}`;
    engine.addOrReconnectPlayer(userId, `P${i}`);
    engine.takeSeat(userId, i - 1);
    engine.setReady(userId, true);
  }
  engine.startGame('u1');
  return engine;
}

describe('dealing simulation', () => {
  it('keeps deck, order, and preflop actor valid across 500 simulated hands', () => {
    const configs = [2, 3, 6, 9] as const;
    const handsPerConfig = 125;
    let actionId = 0;

    for (const playerCount of configs) {
      const engine = setupEngine(playerCount);

      for (let handIx = 0; handIx < handsPerConfig; handIx += 1) {
        const hand = engine.state.hand;
        expect(hand).not.toBeNull();
        if (!hand) {
          throw new Error('hand missing');
        }

        const activeIds = Object.keys(hand.totalContributions);
        expect(activeIds).toHaveLength(playerCount);
        const activeSet = new Set(activeIds);

        for (const userId of activeIds) {
          const player = engine.state.players.get(userId);
          expect(player?.holeCards).toHaveLength(2);
        }

        const dealt = activeIds.flatMap((userId) => engine.state.players.get(userId)?.holeCards ?? []);
        const dealtKeys = dealt.map((card) => `${card.rank}${card.suit}`);
        expect(new Set(dealtKeys).size).toBe(dealt.length);
        const deckKeys = hand.deck.map((card) => `${card.rank}${card.suit}`);
        expect(deckKeys.length + dealtKeys.length).toBe(52);
        const allKeys = new Set([...deckKeys, ...dealtKeys]);
        expect(allKeys.size).toBe(52);

        const dealOrder = buildDealOrder(engine.state.seats, hand.dealerSeat, activeSet);
        expect(dealOrder).toHaveLength(playerCount * 2);
        expect(dealOrder.filter((entry) => entry.cardIndex === 0)).toHaveLength(playerCount);
        expect(dealOrder.filter((entry) => entry.cardIndex === 1)).toHaveLength(playerCount);

        const orderSeats: number[] = [];
        for (const entry of dealOrder.slice(0, playerCount)) {
          const seat = engine.state.players.get(entry.playerId)?.seatIndex;
          expect(typeof seat).toBe('number');
          orderSeats.push(seat ?? -1);
        }
        for (let i = 1; i < orderSeats.length; i += 1) {
          const previousSeat = orderSeats[i - 1];
          if (previousSeat === undefined) {
            throw new Error('previous seat missing');
          }
          expect(orderSeats[i]).toBe(
            nextActiveSeatFromOrdered(engine.state.seats, previousSeat, activeSet),
          );
        }

        engine.completeInitialDeal();
        const actorUserId = engine.state.hand?.actorUserId;
        expect(actorUserId).not.toBeNull();
        if (!actorUserId || !engine.state.hand) {
          throw new Error('actor missing after dealing');
        }

        const expectedActorSeat =
          playerCount === 2
            ? engine.state.hand.dealerSeat
            : nextSeatClockwise(engine.state.seats, engine.state.hand.bigBlindSeat, activeSet);
        const actorSeat = engine.state.players.get(actorUserId)?.seatIndex;
        expect(actorSeat).toBe(expectedActorSeat);

        while (engine.state.hand && engine.state.hand.phase !== 'hand_complete') {
          const actor = engine.state.hand.actorUserId;
          expect(actor).not.toBeNull();
          if (!actor) {
            break;
          }
          actionId += 1;
          engine.applyAction({
            playerId: actor,
            action: 'fold',
            handId: engine.state.hand.handId,
            actionId: `sim-${playerCount}-${actionId}`,
          });
        }
        expect(engine.state.hand?.phase).toBe('hand_complete');

        // Keep each simulation hand independent from bankroll elimination.
        for (const player of engine.state.players.values()) {
          if (player.seatIndex === null) {
            continue;
          }
          player.stack = 1000;
          player.isSittingOut = false;
          player.isReady = true;
        }

        if (handIx < handsPerConfig - 1) {
          engine.startNextHand();
        }
      }
    }
  });
});
