import type { TableSettings } from '@poker/shared';
import { TableEngine } from './tableEngine.js';

const settings: TableSettings = {
  name: 'Simulation Table',
  maxPlayers: 6,
  startingStack: 1000,
  smallBlind: 5,
  bigBlind: 10,
  actionTimeoutSec: 15,
  allowSpectators: false,
  allowRebuys: true,
  blindIncreaseSchedule: null,
};

function run(handCount = 200): void {
  const engine = new TableEngine({
    tableId: 'sim-table',
    tableCode: 'SIM123',
    hostUserId: 'u1',
    settings,
  });

  for (let i = 1; i <= settings.maxPlayers; i += 1) {
    const userId = `u${i}`;
    engine.addOrReconnectPlayer(userId, `Player ${i}`);
    engine.takeSeat(userId, i - 1);
    engine.setReady(userId, true);
  }

  engine.startGame('u1');
  let actionId = 0;
  let completed = 0;

  while (completed < handCount) {
    const hand = engine.state.hand;
    if (!hand) {
      throw new Error('Hand state missing during simulation');
    }

    engine.completeInitialDeal();

    while (engine.state.hand && engine.state.hand.phase !== 'hand_complete') {
      const actor = engine.state.hand.actorUserId;
      if (!actor) {
        throw new Error('Missing actor during active hand');
      }
      actionId += 1;
      engine.applyAction({
        playerId: actor,
        action: 'fold',
        handId: engine.state.hand.handId,
        actionId: `sim-${completed}-${actionId}`,
      });
    }

    completed += 1;
    for (const player of engine.state.players.values()) {
      if (player.seatIndex === null) {
        continue;
      }
      player.stack = settings.startingStack;
      player.isSittingOut = false;
      player.isReady = true;
    }

    if (completed < handCount) {
      engine.startNextHand();
    }
  }

  console.log(`Simulation complete for ${completed} hands.`);
}

run(Number(process.argv[2] ?? 200));

