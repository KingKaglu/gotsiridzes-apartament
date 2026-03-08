import { describe, expect, it } from 'vitest';
import type { TableSettings } from '@poker/shared';
import { TableEngine } from '../game/tableEngine.js';
import { toPrivateGameState, toTableSnapshot } from './stateMapper.js';

const settings: TableSettings = {
  name: 'Map test',
  maxPlayers: 6,
  startingStack: 1000,
  smallBlind: 5,
  bigBlind: 10,
  actionTimeoutSec: 20,
  allowSpectators: false,
  allowRebuys: true,
  blindIncreaseSchedule: null,
};

describe('state mapper', () => {
  it('keeps private hole cards only in private state', () => {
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

    const publicState = toTableSnapshot(engine);
    const privateState = toPrivateGameState(engine, 'u1');

    expect(publicState.game).not.toBeNull();
    expect((publicState.game as unknown as { selfHoleCards?: unknown }).selfHoleCards).toBeUndefined();
    expect(privateState?.selfHoleCards.length).toBe(2);
  });

  it('computes private amountToCall from requester contribution', () => {
    const engine = new TableEngine({
      tableId: 'table-2',
      tableCode: 'XYZ999',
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

    const hand = engine.state.hand!;
    const actor = hand.actorUserId!;
    const other = actor === 'u1' ? 'u2' : 'u1';
    hand.streetContributions[actor] = 10;
    hand.streetContributions[other] = 30;

    const privateState = toPrivateGameState(engine, actor);
    expect(privateState?.amountToCall).toBe(20);
  });
});

