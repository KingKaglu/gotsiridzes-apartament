import { describe, expect, it } from 'vitest';
import type { TableSettings } from '@poker/shared';
import { TableEngine } from './tableEngine.js';

const settings: TableSettings = {
  name: 'Test Table',
  maxPlayers: 6,
  startingStack: 1000,
  smallBlind: 5,
  bigBlind: 10,
  actionTimeoutSec: 20,
  allowSpectators: false,
  allowRebuys: true,
  blindIncreaseSchedule: null,
};

function setupHeadsUp(): TableEngine {
  const engine = new TableEngine({
    tableId: 'table-1',
    tableCode: 'ABC123',
    hostUserId: 'u1',
    settings,
  });

  engine.addOrReconnectPlayer('u1', 'Alice');
  engine.addOrReconnectPlayer('u2', 'Bob');
  engine.takeSeat('u1', 0);
  engine.takeSeat('u2', 1);
  engine.setReady('u1', true);
  engine.setReady('u2', true);
  engine.startGame('u1');
  engine.completeInitialDeal();
  return engine;
}

describe('table engine', () => {
  it('applies correct heads-up blind/button rules', () => {
    const engine = setupHeadsUp();
    const hand = engine.state.hand!;
    const smallBlindUser = engine.state.seats[hand.smallBlindSeat];

    expect(hand.smallBlindSeat).toBe(hand.dealerSeat);
    expect(hand.bigBlindSeat).not.toBe(hand.dealerSeat);
    expect(hand.actorUserId).toBe(smallBlindUser);
  });

  it('rejects out-of-turn actions', () => {
    const engine = setupHeadsUp();
    const hand = engine.state.hand!;
    const offTurn = hand.actorUserId === 'u1' ? 'u2' : 'u1';

    expect(() =>
      engine.applyAction({
        playerId: offTurn,
        action: 'fold',
        handId: hand.handId,
        actionId: 'a1',
      }),
    ).toThrow('Out of turn action');
  });

  it('enforces minimum raise size', () => {
    const engine = setupHeadsUp();
    const hand = engine.state.hand!;
    const actor = hand.actorUserId!;
    const toCall = Math.max(0, hand.currentBet - (hand.streetContributions[actor] ?? 0));
    if (toCall > 0) {
      engine.applyAction({
        playerId: actor,
        action: 'call',
        handId: hand.handId,
        actionId: 'a1',
      });
    } else {
      engine.applyAction({
        playerId: actor,
        action: 'check',
        handId: hand.handId,
        actionId: 'a1',
      });
    }

    const nextActor = engine.state.hand!.actorUserId!;
    expect(() =>
      engine.applyAction({
        playerId: nextActor,
        action: 'raise',
        handId: hand.handId,
        actionId: 'a2',
        amount: engine.state.hand!.currentBet + 5,
      }),
    ).toThrow();
  });

  it('auto-wins pot when all opponents fold', () => {
    const engine = setupHeadsUp();
    const hand = engine.state.hand!;
    const actor = hand.actorUserId!;

    engine.applyAction({
      playerId: actor,
      action: 'fold',
      handId: hand.handId,
      actionId: 'a1',
    });

    const winner = actor === 'u1' ? 'u2' : 'u1';
    expect(engine.state.hand?.winners[0]?.userId).toBe(winner);
  });

  it('moves from preflop to flop with correct actor order in heads-up', () => {
    const engine = setupHeadsUp();
    const hand = engine.state.hand!;
    const firstActor = hand.actorUserId!;
    const firstToCall = Math.max(
      0,
      hand.currentBet - (hand.streetContributions[firstActor] ?? 0),
    );

    engine.applyAction({
      playerId: firstActor,
      action: firstToCall > 0 ? 'call' : 'check',
      handId: hand.handId,
      actionId: 'pre-1',
    });

    const secondActor = engine.state.hand!.actorUserId!;
    const secondToCall = Math.max(
      0,
      engine.state.hand!.currentBet -
        (engine.state.hand!.streetContributions[secondActor] ?? 0),
    );
    engine.applyAction({
      playerId: secondActor,
      action: secondToCall > 0 ? 'call' : 'check',
      handId: hand.handId,
      actionId: 'pre-2',
    });

    expect(engine.state.hand?.phase).toBe('flop');
    const flopActor = engine.state.hand?.actorUserId;
    const nonDealer =
      engine.state.seats[engine.state.hand!.bigBlindSeat] ??
      engine.state.seats[engine.state.hand!.smallBlindSeat];
    expect(flopActor).toBe(nonDealer);
  });

  it('does not reopen action on short all-in raise', () => {
    const engine = new TableEngine({
      tableId: 'table-2',
      tableCode: 'DEF456',
      hostUserId: 'u1',
      settings,
    });
    engine.addOrReconnectPlayer('u1', 'Alice');
    engine.addOrReconnectPlayer('u2', 'Bob');
    engine.addOrReconnectPlayer('u3', 'Cara');
    engine.takeSeat('u1', 0);
    engine.takeSeat('u2', 1);
    engine.takeSeat('u3', 2);
    engine.state.players.get('u2')!.stack = 12;
    engine.setReady('u1', true);
    engine.setReady('u2', true);
    engine.setReady('u3', true);
    engine.startGame('u1');
    engine.completeInitialDeal();

    const hand = engine.state.hand!;
    const firstActor = hand.actorUserId!;
    engine.applyAction({
      playerId: firstActor,
      action: 'raise',
      amount: 20,
      handId: hand.handId,
      actionId: 'r1',
    });

    const shortActor = engine.state.hand!.actorUserId!;
    engine.applyAction({
      playerId: shortActor,
      action: 'all_in',
      handId: hand.handId,
      actionId: 'a1',
    });

    expect(engine.state.hand!.currentBet).toBe(20);
    expect(engine.state.hand!.minimumRaiseIncrement).toBe(10);
  });

  it('applies blind increase schedule after configured hand interval', () => {
    const engine = new TableEngine({
      tableId: 'table-3',
      tableCode: 'GHI789',
      hostUserId: 'u1',
      settings: {
        ...settings,
        blindIncreaseSchedule: {
          everyHands: 1,
          increasePercent: 50,
        },
      },
    });
    engine.addOrReconnectPlayer('u1', 'Alice');
    engine.addOrReconnectPlayer('u2', 'Bob');
    engine.takeSeat('u1', 0);
    engine.takeSeat('u2', 1);
    engine.setReady('u1', true);
    engine.setReady('u2', true);
    engine.startGame('u1');
    engine.completeInitialDeal();

    // Complete current hand quickly by folding first actor.
    const first = engine.state.hand!.actorUserId!;
    engine.applyAction({
      playerId: first,
      action: 'fold',
      handId: engine.state.hand!.handId,
      actionId: 'f1',
    });

    engine.startNextHand();
    expect(engine.state.settings.smallBlind).toBe(8);
    expect(engine.state.settings.bigBlind).toBe(15);
  });

  it('rejects rebuy during active hand', () => {
    const engine = setupHeadsUp();
    expect(() => engine.rebuy('u1', 1000)).toThrow('Rebuy only allowed between hands');
  });

  it('allows leaving table in lobby and transfers host to next seated player', () => {
    const engine = new TableEngine({
      tableId: 'table-4',
      tableCode: 'JKL012',
      hostUserId: 'u1',
      settings,
    });
    engine.addOrReconnectPlayer('u1', 'Alice');
    engine.addOrReconnectPlayer('u2', 'Bob');
    engine.addOrReconnectPlayer('u3', 'Cara');
    engine.takeSeat('u1', 0);
    engine.takeSeat('u2', 2);
    engine.takeSeat('u3', 4);

    engine.leaveTable('u1');

    expect(engine.state.players.has('u1')).toBe(false);
    expect(engine.state.seats[0]).toBeNull();
    expect(engine.state.hostUserId).toBe('u2');
  });

  it('marks player not ready when taking a seat', () => {
    const engine = new TableEngine({
      tableId: 'table-4b',
      tableCode: 'JKL013',
      hostUserId: 'u1',
      settings,
    });
    engine.addOrReconnectPlayer('u1', 'Alice');
    engine.takeSeat('u1', 0);

    expect(engine.state.players.get('u1')?.isReady).toBe(false);
  });

  it('resets readiness when seated player leaves and rejoins', () => {
    const engine = new TableEngine({
      tableId: 'table-4c',
      tableCode: 'JKL014',
      hostUserId: 'u1',
      settings,
    });
    engine.addOrReconnectPlayer('u1', 'Alice');
    engine.takeSeat('u1', 0);
    engine.setReady('u1', true);
    expect(engine.state.players.get('u1')?.isReady).toBe(true);

    engine.leaveTable('u1');
    engine.addOrReconnectPlayer('u1', 'Alice');
    engine.takeSeat('u1', 1);

    expect(engine.state.players.get('u1')?.isReady).toBe(false);
    expect(engine.state.players.get('u1')?.seatIndex).toBe(1);
  });

  it('requires all connected seated players to be ready before game start', () => {
    const engine = new TableEngine({
      tableId: 'table-5',
      tableCode: 'MNO345',
      hostUserId: 'u1',
      settings,
    });
    engine.addOrReconnectPlayer('u1', 'Alice');
    engine.addOrReconnectPlayer('u2', 'Bob');
    engine.addOrReconnectPlayer('u3', 'Cara');
    engine.takeSeat('u1', 0);
    engine.takeSeat('u2', 1);
    engine.takeSeat('u3', 2);
    engine.setReady('u1', true);
    engine.setReady('u2', true);
    engine.setReady('u3', false);

    expect(() => engine.startGame('u1')).toThrow('All connected seated players must be ready');
    engine.setReady('u3', true);
    expect(() => engine.startGame('u1')).not.toThrow();
    expect(engine.state.status).toBe('in_hand');
    expect(engine.state.hand).not.toBeNull();
  });

  it('allows start when disconnected seated player is excluded from ready gate', () => {
    const engine = new TableEngine({
      tableId: 'table-5b',
      tableCode: 'MNO346',
      hostUserId: 'u1',
      settings,
    });
    engine.addOrReconnectPlayer('u1', 'Alice');
    engine.addOrReconnectPlayer('u2', 'Bob');
    engine.addOrReconnectPlayer('u3', 'Cara');
    engine.takeSeat('u1', 0);
    engine.takeSeat('u2', 1);
    engine.takeSeat('u3', 2);
    engine.setReady('u1', true);
    engine.setReady('u2', true);
    engine.setReady('u3', true);
    engine.disconnectPlayer('u3');

    expect(() => engine.startGame('u1')).not.toThrow();
    expect(engine.state.status).toBe('in_hand');
  });

  it('rejects ready changes while a hand is running', () => {
    const engine = setupHeadsUp();
    expect(() => engine.setReady('u1', false)).toThrow('Ready state can only be changed in lobby');
  });

  it('rejects startGame while a hand is already running', () => {
    const engine = setupHeadsUp();
    expect(() => engine.startGame('u1')).toThrow('Game already in progress');
  });

  it('keeps all-in stack-zero players as showdown contenders', () => {
    const engine = setupHeadsUp();
    const hand = engine.state.hand!;
    const actor = hand.actorUserId!;
    const other = actor === 'u1' ? 'u2' : 'u1';

    engine.state.players.get(actor)!.stack = 0;
    hand.allIn.add(actor);
    hand.totalContributions[actor] = 100;
    hand.totalContributions[other] = 100;
    hand.folded.clear();

    const contenders = (engine as unknown as { contenders: () => string[] }).contenders();
    expect(contenders).toContain(actor);
    expect(contenders).toContain(other);
  });

  it('rejects duplicate action ids for idempotency', () => {
    const engine = setupHeadsUp();
    const hand = engine.state.hand!;
    const actor = hand.actorUserId!;
    const actionId = 'dup-a1';

    engine.applyAction({
      playerId: actor,
      action: 'fold',
      handId: hand.handId,
      actionId,
    });

    expect(() =>
      engine.applyAction({
        playerId: actor,
        action: 'fold',
        handId: hand.handId,
        actionId,
      }),
    ).toThrow('Duplicate action');
  });

  it('does not allow actions until initial dealing is complete', () => {
    const engine = new TableEngine({
      tableId: 'table-6',
      tableCode: 'PQR678',
      hostUserId: 'u1',
      settings,
    });
    engine.addOrReconnectPlayer('u1', 'Alice');
    engine.addOrReconnectPlayer('u2', 'Bob');
    engine.takeSeat('u1', 0);
    engine.takeSeat('u2', 1);
    engine.setReady('u1', true);
    engine.setReady('u2', true);
    engine.startGame('u1');
    const hand = engine.state.hand!;

    expect(hand.actorUserId).toBeNull();
    expect(() =>
      engine.applyAction({
        playerId: 'u1',
        action: 'fold',
        handId: hand.handId,
        actionId: 'predeal-a1',
      }),
    ).toThrow('Dealing in progress');

    engine.completeInitialDeal();
    expect(engine.state.hand?.actorUserId).not.toBeNull();
  });

  it('ignores timeout auto-action when hand is already complete', () => {
    const engine = setupHeadsUp();
    const hand = engine.state.hand!;
    const actor = hand.actorUserId!;

    engine.applyAction({
      playerId: actor,
      action: 'fold',
      handId: hand.handId,
      actionId: 'timeout-complete-1',
    });

    expect(engine.state.hand?.phase).toBe('hand_complete');
    if (engine.state.hand) {
      engine.state.hand.actorUserId = actor;
      engine.state.hand.actionDeadlineTs = Date.now() - 1000;
    }

    expect(() => engine.applyTimeoutAutoAction(actor)).not.toThrow();
  });

  it('deals unique cards to all active players with a valid 52-card deck', () => {
    const engine = new TableEngine({
      tableId: 'table-7',
      tableCode: 'STU901',
      hostUserId: 'u1',
      settings: {
        ...settings,
        maxPlayers: 10,
      },
    });
    for (let i = 1; i <= 9; i += 1) {
      const userId = `u${i}`;
      engine.addOrReconnectPlayer(userId, `P${i}`);
      engine.takeSeat(userId, i - 1);
      engine.setReady(userId, true);
    }
    engine.startGame('u1');

    const hand = engine.state.hand!;
    const holeCards = [...engine.state.players.values()]
      .filter((player) => player.seatIndex !== null && !player.isSittingOut && player.stack >= 0)
      .flatMap((player) => player.holeCards);

    expect(holeCards).toHaveLength(18);
    const uniqueHoleCards = new Set(holeCards.map((card) => `${card.rank}${card.suit}`));
    expect(uniqueHoleCards.size).toBe(18);

    const deckKeys = new Set(hand.deck.map((card) => `${card.rank}${card.suit}`));
    expect(hand.deck).toHaveLength(34);
    expect(deckKeys.size).toBe(34);
    for (const key of uniqueHoleCards) {
      expect(deckKeys.has(key)).toBe(false);
    }
  });
});

