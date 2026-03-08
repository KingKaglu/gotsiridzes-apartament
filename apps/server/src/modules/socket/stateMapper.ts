import type { PrivateGameState, PublicPlayerState, TableSnapshot } from '@poker/shared';
import type { TableEngine } from '../game/tableEngine.js';

function buildPublicPlayers(engine: TableEngine): PublicPlayerState[] {
  const hand = engine.state.hand;
  const players = [...engine.state.players.values()]
    .filter((player) => player.seatIndex !== null)
    .sort((a, b) => (a.seatIndex ?? 0) - (b.seatIndex ?? 0));

  return players.map((player) => ({
    userId: player.userId,
    displayName: player.displayName,
    seatIndex: player.seatIndex!,
    stack: player.stack,
    isReady: player.isReady,
    isConnected: player.isConnected,
    isDealer: hand ? player.seatIndex === hand.dealerSeat : false,
    isSmallBlind: hand ? player.seatIndex === hand.smallBlindSeat : false,
    isBigBlind: hand ? player.seatIndex === hand.bigBlindSeat : false,
    hasFolded: hand ? hand.folded.has(player.userId) : false,
    isAllIn: hand ? hand.allIn.has(player.userId) : false,
    isSittingOut: player.isSittingOut,
    currentBet: hand ? hand.streetContributions[player.userId] ?? 0 : 0,
  }));
}

export function toTableSnapshot(engine: TableEngine): TableSnapshot {
  const hand = engine.state.hand;
  return {
    tableId: engine.state.tableId,
    tableCode: engine.state.tableCode,
    hostUserId: engine.state.hostUserId,
    settings: engine.state.settings,
    status: engine.state.status,
    players: buildPublicPlayers(engine),
    game: hand
      ? {
          handId: hand.handId,
          phase: hand.phase,
          board: hand.board,
          pot: hand.pot,
          sidePots: hand.sidePots,
          actorUserId: hand.actorUserId,
          amountToCall: hand.actorUserId
            ? Math.max(0, hand.currentBet - (hand.streetContributions[hand.actorUserId] ?? 0))
            : 0,
          minimumRaiseTo: hand.actorUserId
            ? hand.currentBet + hand.minimumRaiseIncrement
            : hand.currentBet,
          players: buildPublicPlayers(engine),
          actionDeadlineTs: hand.actionDeadlineTs,
          actionLog: hand.actionLog,
        }
      : null,
  };
}

export function toPrivateGameState(engine: TableEngine, userId: string): PrivateGameState | null {
  const snapshot = toTableSnapshot(engine);
  if (!snapshot.game) {
    return null;
  }

  const player = engine.state.players.get(userId);
  const highestBet = Math.max(0, ...snapshot.game.players.map((entry) => entry.currentBet));
  const myStreetBet = snapshot.game.players.find((entry) => entry.userId === userId)?.currentBet ?? 0;
  return {
    ...snapshot.game,
    selfUserId: userId,
    amountToCall: Math.max(0, highestBet - myStreetBet),
    minimumRaiseTo: highestBet + (engine.state.hand?.minimumRaiseIncrement ?? 0),
    selfHoleCards: player?.holeCards ?? [],
  };
}
