import type { Server as HttpServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import {
  chatMessageSchema,
  type ClientToServerEvents,
  HandCategory,
  RANK_TO_VALUE,
  createTableSchema,
  evaluateBestHand,
  joinTableSchema,
  leaveTableSchema,
  playerActionSchema,
  rebuySchema,
  type ServerToClientEvents,
} from '@poker/shared';
import { Server, type Socket } from 'socket.io';
import { z } from 'zod';
import { SessionRegistry } from '../../state/tableRegistry.js';
import type { TableRegistry } from '../../state/tableRegistry.js';
import type { TableEngine } from '../game/tableEngine.js';
import type { DatabasePersistence } from '../persistence/databasePersistence.js';
import { toPrivateGameState, toTableSnapshot } from './stateMapper.js';

interface SocketData {
  userId: string;
  displayName: string;
}

export const NEXT_HAND_START_DELAY_MS = 3200;

interface HandResultSummary {
  outcome: 'uncontested' | 'showdown' | 'split' | 'sidepot';
  message: string;
  winners: Array<{
    userId: string;
    amount: number;
    handCategory?: HandCategory;
    handLabel?: string;
  }>;
}

function socketTableRoom(tableId: string): string {
  return `table:${tableId}`;
}

export function buildDealOrder(
  seats: Array<string | null>,
  dealerSeat: number,
  participants: Set<string>,
): Array<{ playerId: string; cardIndex: 0 | 1 }> {
  const playerOrder: string[] = [];
  for (let offset = 1; offset <= seats.length; offset += 1) {
    const seat = (dealerSeat + offset) % seats.length;
    const userId = seats[seat];
    if (userId && participants.has(userId)) {
      playerOrder.push(userId);
    }
  }

  const out: Array<{ playerId: string; cardIndex: 0 | 1 }> = [];
  for (let round = 0; round < 2; round += 1) {
    for (const playerId of playerOrder) {
      out.push({ playerId, cardIndex: round as 0 | 1 });
    }
  }
  return out;
}

export function shouldProcessHandComplete(params: {
  currentPhase: string | null;
  previousPhase: string | null;
  handId: string | null;
  lastProcessedHandId: string | null;
}): boolean {
  const { currentPhase, previousPhase, handId, lastProcessedHandId } = params;
  if (currentPhase !== 'hand_complete') {
    return false;
  }
  if (!handId) {
    return false;
  }
  if (lastProcessedHandId === handId) {
    return false;
  }
  return previousPhase !== 'hand_complete' || lastProcessedHandId !== handId;
}

export function canAccessTablePrivateState(table: TableEngine, userId: string): boolean {
  return table.state.players.has(userId);
}

function rankValueLabel(value: number): string {
  if (value === RANK_TO_VALUE.A) return 'Ace';
  if (value === RANK_TO_VALUE.K) return 'King';
  if (value === RANK_TO_VALUE.Q) return 'Queen';
  if (value === RANK_TO_VALUE.J) return 'Jack';
  if (value === RANK_TO_VALUE.T) return 'Ten';
  return String(value);
}

function describeEvaluatedHand(
  category: HandCategory,
  rankVector: number[],
): string {
  if (category === HandCategory.RoyalFlush) {
    return 'Royal Flush';
  }
  if (category === HandCategory.StraightFlush) {
    return `Straight Flush, ${rankValueLabel(rankVector[0] ?? 0)} high`;
  }
  if (category === HandCategory.FourOfAKind) {
    return `Four of a Kind, ${rankValueLabel(rankVector[0] ?? 0)}s`;
  }
  if (category === HandCategory.FullHouse) {
    return `Full House, ${rankValueLabel(rankVector[0] ?? 0)}s full of ${rankValueLabel(rankVector[1] ?? 0)}s`;
  }
  if (category === HandCategory.Flush) {
    return `Flush, ${rankValueLabel(rankVector[0] ?? 0)} high`;
  }
  if (category === HandCategory.Straight) {
    return `Straight, ${rankValueLabel(rankVector[0] ?? 0)} high`;
  }
  if (category === HandCategory.ThreeOfAKind) {
    return `Three of a Kind, ${rankValueLabel(rankVector[0] ?? 0)}s`;
  }
  if (category === HandCategory.TwoPair) {
    return `Two Pair, ${rankValueLabel(rankVector[0] ?? 0)}s and ${rankValueLabel(rankVector[1] ?? 0)}s`;
  }
  if (category === HandCategory.OnePair) {
    const kicker = rankVector[1] ? `, ${rankValueLabel(rankVector[1])} kicker` : '';
    return `Pair of ${rankValueLabel(rankVector[0] ?? 0)}s${kicker}`;
  }
  return `High Card, ${rankValueLabel(rankVector[0] ?? 0)}`;
}

export function buildHandResultSummary(table: TableEngine): HandResultSummary | undefined {
  const hand = table.state.hand;
  if (!hand || hand.phase !== 'hand_complete' || hand.winners.length === 0) {
    return undefined;
  }

  const winnerDetails = hand.winners.map((winner) => ({
    userId: winner.userId,
    amount: winner.amount,
  }));
  const contenders = Object.keys(hand.totalContributions).filter(
    (userId) => !hand.folded.has(userId),
  );

  if (contenders.length <= 1) {
    const onlyWinner = hand.winners[0];
    if (!onlyWinner) {
      return undefined;
    }
    const winnerName =
      table.state.players.get(onlyWinner.userId)?.displayName ?? onlyWinner.userId;
    return {
      outcome: 'uncontested',
      message: `${winnerName} wins ${onlyWinner.amount} chips uncontested`,
      winners: winnerDetails,
    };
  }

  const withHands: HandResultSummary['winners'] = winnerDetails.map((winner) => {
    const player = table.state.players.get(winner.userId);
    if (!player || player.holeCards.length < 2) {
      return {
        ...winner,
        handCategory: undefined,
        handLabel: undefined,
      };
    }
    const evaluated = evaluateBestHand([...player.holeCards, ...hand.board]);
    return {
      ...winner,
      handCategory: evaluated.category,
      handLabel: describeEvaluatedHand(evaluated.category, evaluated.rankVector),
    };
  });

  if (withHands.length === 1) {
    const winner = withHands[0];
    if (!winner) {
      return undefined;
    }
    const winnerName = table.state.players.get(winner.userId)?.displayName ?? winner.userId;
    return {
      outcome: 'showdown',
      message: `${winnerName} wins ${winner.amount} chips${winner.handLabel ? ` with ${winner.handLabel}` : ''}`,
      winners: withHands,
    };
  }

  const allEqual = withHands.every((winner) => winner.amount === withHands[0]?.amount);
  const names = withHands
    .map((winner) => table.state.players.get(winner.userId)?.displayName ?? winner.userId)
    .join(', ');
  if (allEqual) {
    const sharedLabel = withHands.every((winner) => winner.handLabel === withHands[0]?.handLabel)
      ? withHands[0]?.handLabel
      : undefined;
    return {
      outcome: 'split',
      message: `Split pot: ${names} each win ${withHands[0]?.amount ?? 0} chips${sharedLabel ? ` with ${sharedLabel}` : ''}`,
      winners: withHands,
    };
  }

  const parts = withHands
    .map((winner) => {
      const name = table.state.players.get(winner.userId)?.displayName ?? winner.userId;
      return `${name} +${winner.amount}`;
    })
    .join(', ');
  return {
    outcome: 'sidepot',
    message: `Multiple winners: ${parts}`,
    winners: withHands,
  };
}

export function createSocketGateway(
  server: HttpServer,
  corsOrigin: string,
  tableRegistry: TableRegistry,
  persistence: DatabasePersistence,
  opts?: { isProduction?: boolean },
): Server {
  const isProduction = opts?.isProduction ?? process.env.NODE_ENV === 'production';
  const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(server, {
    cors: {
      origin: corsOrigin,
      credentials: true,
    },
  });

  const sessionRegistry = new SessionRegistry();
  const socketsByUser = new Map<string, Set<string>>();
  const lastPhaseByTable = new Map<string, string | null>();
  const lastHandByTable = new Map<string, string | null>();
  const processedCompleteHandByTable = new Map<string, string | null>();
  const handStartSequenceByTable = new Map<string, { handId: string; timers: Array<ReturnType<typeof setTimeout>> }>();
  const lastChatAtBySocket = new Map<string, number>();
  const actionError = (error: unknown, fallback = 'Action failed'): string => {
    if (!isProduction && error instanceof Error) {
      return error.message;
    }
    return fallback;
  };
  const emitRejected = (socket: Socket, reason: string): void => {
    socket.emit('action_rejected', { reason });
  };
  const tableOnlySchema = z.object({
    tableId: z.string().min(1),
  });
  const seatSchema = z.object({
    tableId: z.string().min(1),
    seatIndex: z.number().int().min(0).max(9),
  });
  const readySchema = z.object({
    tableId: z.string().min(1),
    isReady: z.boolean(),
  });
  const startLogsEnabled = process.env.NODE_ENV !== 'production';
  const logStart = (event: string, meta: Record<string, unknown>): void => {
    if (!startLogsEnabled) {
      return;
    }
    console.info('[start_flow]', event, JSON.stringify(meta));
  };
  const clearHandStartSequence = (tableId: string): void => {
    const active = handStartSequenceByTable.get(tableId);
    if (!active) {
      return;
    }
    for (const timer of active.timers) {
      clearTimeout(timer);
    }
    handStartSequenceByTable.delete(tableId);
  };

  const bindUserSocket = (socket: Socket, userId: string): void => {
    const bucket = socketsByUser.get(userId) ?? new Set<string>();
    bucket.add(socket.id);
    socketsByUser.set(userId, bucket);
  };

  const unbindUserSocket = (socket: Socket, userId: string): void => {
    const bucket = socketsByUser.get(userId);
    if (!bucket) {
      return;
    }
    bucket.delete(socket.id);
    if (bucket.size === 0) {
      socketsByUser.delete(userId);
    }
  };

  const emitState = async (tableId: string): Promise<void> => {
    const table = tableRegistry.getById(tableId);
    if (!table) {
      return;
    }
    const previousPhase = lastPhaseByTable.get(tableId) ?? null;
    const previousHandId = lastHandByTable.get(tableId) ?? null;
    const snapshot = toTableSnapshot(table);
    io.to(socketTableRoom(tableId)).emit('table_state', snapshot);
    const currentPhase = snapshot.game?.phase ?? null;
    const currentHandId = snapshot.game?.handId ?? null;

    if (currentPhase && currentPhase !== previousPhase) {
      io.to(socketTableRoom(tableId)).emit('street_changed', {
        tableId,
        phase: currentPhase,
      });
    }
    if (currentHandId && currentHandId !== previousHandId) {
      io.to(socketTableRoom(tableId)).emit('cards_dealt', {
        tableId,
        handId: currentHandId,
      });
    }
    lastPhaseByTable.set(tableId, currentPhase);
    lastHandByTable.set(tableId, currentHandId);

    for (const player of table.state.players.values()) {
      const socketIds = socketsByUser.get(player.userId);
      if (!socketIds) {
        continue;
      }
      const privateState = toPrivateGameState(table, player.userId);
      if (!privateState) {
        continue;
      }
      for (const socketId of socketIds) {
        io.to(socketId).emit('reconnect_state', privateState);
      }
    }

    const shouldHandleComplete = shouldProcessHandComplete({
      currentPhase,
      previousPhase,
      handId: currentHandId,
      lastProcessedHandId: processedCompleteHandByTable.get(tableId) ?? null,
    });

    if (shouldHandleComplete && table.state.hand?.phase === 'hand_complete') {
      processedCompleteHandByTable.set(tableId, table.state.hand.handId);
      clearHandStartSequence(tableId);
      await persistence.finalizeHand(table);
      const showdownReveals = [...table.state.players.values()]
        .filter(
          (player) =>
            player.seatIndex !== null &&
            player.holeCards.length === 2 &&
            !table.state.hand?.folded.has(player.userId),
        )
        .map((player) => ({
          playerId: player.userId,
          cards: player.holeCards,
        }));
      io.to(socketTableRoom(tableId)).emit('showdown_reveal', {
        tableId,
        handId: table.state.hand.handId,
        reveals: showdownReveals,
      });
      io.to(socketTableRoom(tableId)).emit('showdown_result', {
        winners: table.state.hand.winners,
        summary: buildHandResultSummary(table),
      });
      io.to(socketTableRoom(tableId)).emit('hand_history_entry', {
        tableId,
        handId: table.state.hand.handId,
        pot: table.state.hand.pot,
        winners: table.state.hand.winners,
      });
      const timer = setTimeout(() => {
        table.startNextHand();
        void persistence.ensureHandRecord(table);
        void emitState(tableId);
        scheduleHandStartSequence(table);
      }, NEXT_HAND_START_DELAY_MS);
      handStartSequenceByTable.set(tableId, {
        handId: table.state.hand.handId,
        timers: [timer],
      });
    }
    await persistence.maybeFinalizeGame(table);
  };

  const scheduleHandStartSequence = (table: TableEngine): void => {
    const hand = table.state.hand;
    if (!hand) {
      return;
    }
    const tableId = table.state.tableId;
    const room = socketTableRoom(tableId);
    const handId = hand.handId;
    const dealerUserId = table.state.seats[hand.dealerSeat];
    const smallBlindUserId = table.state.seats[hand.smallBlindSeat];
    const bigBlindUserId = table.state.seats[hand.bigBlindSeat];

    if (!dealerUserId || !smallBlindUserId || !bigBlindUserId) {
      return;
    }

    const existing = handStartSequenceByTable.get(tableId);
    if (existing?.handId === handId) {
      return;
    }
    clearHandStartSequence(tableId);
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    handStartSequenceByTable.set(tableId, { handId, timers });

    io.to(room).emit('hand_starting', { tableId, handId });

    timers.push(setTimeout(() => {
      const current = table.state.hand;
      if (!current || current.handId !== handId) {
        return;
      }
      io.to(room).emit('dealer_button_set', {
        tableId,
        handId,
        dealerUserId,
        smallBlindUserId,
        bigBlindUserId,
      });
    }, 180));

    timers.push(setTimeout(() => {
      const current = table.state.hand;
      if (!current || current.handId !== handId) {
        return;
      }
      io.to(room).emit('blinds_posted', {
        tableId,
        handId,
        postings: [
          {
            userId: smallBlindUserId,
            type: 'small_blind',
            amount: table.state.settings.smallBlind,
          },
          {
            userId: bigBlindUserId,
            type: 'big_blind',
            amount: table.state.settings.bigBlind,
          },
        ],
      });
    }, 380));

    const participants = new Set<string>(Object.keys(hand.totalContributions));
    const dealOrder = buildDealOrder(table.state.seats, hand.dealerSeat, participants);
    let delay = 560;
    for (const item of dealOrder) {
      timers.push(setTimeout(() => {
        const current = table.state.hand;
        if (!current || current.handId !== handId) {
          return;
        }
        io.to(room).emit('deal_card', {
          tableId,
          handId,
          playerId: item.playerId,
          cardIndex: item.cardIndex,
          totalCardsForPlayer: 2,
          isFaceDownForOthers: true,
        });

        const card = table.state.players.get(item.playerId)?.holeCards[item.cardIndex];
        if (!card) {
          return;
        }
        const playerSockets = socketsByUser.get(item.playerId);
        if (!playerSockets) {
          return;
        }
        for (const socketId of playerSockets) {
          io.to(socketId).emit('deal_card', {
            tableId,
            handId,
            playerId: item.playerId,
            cardIndex: item.cardIndex,
            totalCardsForPlayer: 2,
            isFaceDownForOthers: false,
            card,
          });
        }
      }, delay));
      delay += 190;
    }

    timers.push(setTimeout(() => {
      const current = table.state.hand;
      if (!current || current.handId !== handId) {
        return;
      }
      table.completeInitialDeal();
      io.to(room).emit('betting_started', {
        tableId,
        handId,
        phase: 'preflop',
      });
      void emitState(tableId);
      clearHandStartSequence(tableId);
    }, delay + 80));
  };

  setInterval(() => {
    for (const table of tableRegistry.all()) {
      const hand = table.state.hand;
      if (
        !hand ||
        hand.phase === 'showdown' ||
        hand.phase === 'hand_complete' ||
        !hand.actorUserId ||
        !hand.actionDeadlineTs
      ) {
        continue;
      }
      if (Date.now() >= hand.actionDeadlineTs) {
        try {
          table.applyTimeoutAutoAction(hand.actorUserId);
          void emitState(table.state.tableId);
        } catch (error) {
          logStart('timeout_auto_action_failed', {
            tableId: table.state.tableId,
            actorUserId: hand.actorUserId,
            error: error instanceof Error ? error.message : 'unknown',
          });
        }
      }
    }
  }, 1000);

  io.on('connection', (socket) => {
    const queryName = socket.handshake.auth.displayName;

    const displayName = typeof queryName === 'string' && queryName.trim().length > 1 ? queryName : `Player-${randomUUID().slice(0, 5)}`;
    const userId = `guest_${randomUUID()}`;

    socket.data.userId = userId;
    socket.data.displayName = displayName;

    sessionRegistry.attach(socket.id, { userId, displayName });
    bindUserSocket(socket, userId);

    const currentUserId = (): string => socket.data.userId;

    const remapSocketIdentity = (nextUserId: string, nextDisplayName: string): void => {
      const previousUserId = socket.data.userId;
      if (previousUserId !== nextUserId) {
        unbindUserSocket(socket, previousUserId);
        socket.data.userId = nextUserId;
        bindUserSocket(socket, nextUserId);
      }
      socket.data.displayName = nextDisplayName;
      sessionRegistry.attach(socket.id, { userId: nextUserId, displayName: nextDisplayName });
    };

    socket.on('create_table', (payload) => {
      const parsed = createTableSchema.safeParse(payload);
      if (!parsed.success) {
        emitRejected(socket, 'Invalid create table payload');
        return;
      }

      const actorUserId = currentUserId();
      const table = tableRegistry.createTable(actorUserId, parsed.data);
      table.addOrReconnectPlayer(actorUserId, displayName);
      void persistence.createTableWithHost(table, displayName);

      socket.join(socketTableRoom(table.state.tableId));
      socket.emit('table_created', { tableId: table.state.tableId, tableCode: table.state.tableCode });
      socket.emit('table_joined', { tableId: table.state.tableId, userId: actorUserId });
      void persistence.issueReconnectToken(table.state.tableId, actorUserId).then((token) => {
        if (token) {
          socket.emit('reconnect_token_issued', { tableId: table.state.tableId, token });
        }
      });
      void emitState(table.state.tableId);
    });

    socket.on('join_table', (payload) => {
      const parsed = joinTableSchema.safeParse(payload);
      if (!parsed.success) {
        emitRejected(socket, 'Invalid join table payload');
        return;
      }

      const table = tableRegistry.getByCode(parsed.data.tableCode);
      if (!table) {
        socket.emit('action_rejected', { reason: 'Table not found' });
        return;
      }

      const joinWithIdentity = async (): Promise<void> => {
        try {
          let effectiveUserId = currentUserId();
          if (parsed.data.reconnectToken) {
            const restored = await persistence.consumeReconnectToken(
              parsed.data.reconnectToken,
              table.state.tableId,
            );
            if (restored) {
              remapSocketIdentity(restored.userId, parsed.data.displayName);
              effectiveUserId = restored.userId;
            }
          }

          const existingPlayer = table.state.players.get(effectiveUserId);
          const seatedCount = [...table.state.players.values()].filter(
            (player) => player.seatIndex !== null,
          ).length;
          if (
            !table.state.settings.allowSpectators &&
            !existingPlayer &&
            seatedCount >= table.state.settings.maxPlayers
          ) {
            socket.emit('action_rejected', {
              reason: 'Table is full and spectators are disabled',
            });
            return;
          }

          socket.data.displayName = parsed.data.displayName;
          table.addOrReconnectPlayer(effectiveUserId, parsed.data.displayName);
          void persistence.upsertTablePlayer(table, effectiveUserId, parsed.data.displayName);
          socket.join(socketTableRoom(table.state.tableId));
          io.to(socketTableRoom(table.state.tableId)).emit('player_joined', {
            tableId: table.state.tableId,
            userId: effectiveUserId,
            displayName: parsed.data.displayName,
          });
          socket.emit('table_joined', { tableId: table.state.tableId, userId: effectiveUserId });
          void persistence.issueReconnectToken(table.state.tableId, effectiveUserId).then((token) => {
            if (token) {
              socket.emit('reconnect_token_issued', { tableId: table.state.tableId, token });
            }
          });
          void emitState(table.state.tableId);
        } catch (error) {
          emitRejected(socket, actionError(error, 'Failed to join table'));
        }
      };
      void joinWithIdentity();
    });

    socket.on('take_seat', (payload) => {
      const parsed = seatSchema.safeParse(payload);
      if (!parsed.success) {
        emitRejected(socket, 'Invalid seat request');
        return;
      }
      const table = tableRegistry.getById(parsed.data.tableId);
      if (!table) {
        emitRejected(socket, 'Table not found');
        return;
      }
      try {
        table.takeSeat(currentUserId(), parsed.data.seatIndex);
        logStart('seat_taken', {
          tableId: parsed.data.tableId,
          userId: currentUserId(),
          seatIndex: parsed.data.seatIndex,
        });
        void persistence.syncTablePlayers(table);
        void emitState(parsed.data.tableId);
      } catch (error) {
        emitRejected(socket, actionError(error));
      }
    });

    socket.on('leave_table', (payload) => {
      const parsed = leaveTableSchema.safeParse(payload);
      if (!parsed.success) {
        emitRejected(socket, 'Invalid leave table payload');
        return;
      }

      const table = tableRegistry.getById(parsed.data.tableId);
      if (!table) {
        emitRejected(socket, 'Table not found');
        return;
      }

      try {
        const actorUserId = currentUserId();
        table.leaveTable(actorUserId);
        socket.leave(socketTableRoom(parsed.data.tableId));
        io.to(socketTableRoom(parsed.data.tableId)).emit('player_left', {
          tableId: parsed.data.tableId,
          userId: actorUserId,
        });
        void persistence.syncTablePlayers(table);
        void emitState(parsed.data.tableId);
      } catch (error) {
        emitRejected(socket, actionError(error));
      }
    });

    socket.on('stand_up', (payload) => {
      const parsed = tableOnlySchema.safeParse(payload);
      if (!parsed.success) {
        emitRejected(socket, 'Invalid stand-up payload');
        return;
      }
      const table = tableRegistry.getById(parsed.data.tableId);
      if (!table) {
        emitRejected(socket, 'Table not found');
        return;
      }
      try {
        table.standUp(currentUserId());
        void persistence.syncTablePlayers(table);
        void emitState(parsed.data.tableId);
      } catch (error) {
        emitRejected(socket, actionError(error));
      }
    });

    socket.on('ready_up', (payload) => {
      const parsed = readySchema.safeParse(payload);
      if (!parsed.success) {
        emitRejected(socket, 'Invalid ready payload');
        return;
      }
      const table = tableRegistry.getById(parsed.data.tableId);
      if (!table) {
        emitRejected(socket, 'Table not found');
        return;
      }
      try {
        table.setReady(currentUserId(), parsed.data.isReady);
        logStart('ready_changed', {
          tableId: parsed.data.tableId,
          userId: currentUserId(),
          isReady: parsed.data.isReady,
        });
        void persistence.syncTablePlayers(table);
        void emitState(parsed.data.tableId);
      } catch (error) {
        emitRejected(socket, actionError(error));
      }
    });

    socket.on('start_game', (payload) => {
      const parsed = tableOnlySchema.safeParse(payload);
      if (!parsed.success) {
        emitRejected(socket, 'Invalid start game payload');
        return;
      }
      const table = tableRegistry.getById(parsed.data.tableId);
      if (!table) {
        emitRejected(socket, 'Table not found');
        return;
      }
      try {
        logStart('manual_start_request', {
          tableId: parsed.data.tableId,
          requester: currentUserId(),
        });
        table.startGame(currentUserId());
        void persistence.ensureGameForTable(table);
        void persistence.ensureHandRecord(table);
        const handId = table.state.hand?.handId ?? '';
        io.to(socketTableRoom(parsed.data.tableId)).emit('hand_started', { handId });
        void emitState(parsed.data.tableId);
        scheduleHandStartSequence(table);
      } catch (error) {
        emitRejected(socket, actionError(error));
      }
    });

    socket.on('player_action', (payload) => {
      const parsed = playerActionSchema.safeParse(payload);
      if (!parsed.success) {
        emitRejected(socket, 'Invalid action payload');
        return;
      }

      const table = tableRegistry.getById(parsed.data.tableId);
      if (!table) {
        emitRejected(socket, 'Table not found');
        return;
      }

      const dedupeKey = `${parsed.data.handId}:${parsed.data.actionId}`;
      const hand = table.state.hand;
      if (!hand || hand.handId !== parsed.data.handId || hand.processedActionIds.has(dedupeKey)) {
        emitRejected(socket, 'Stale or duplicate action');
        return;
      }

      try {
        table.applyAction({
          playerId: currentUserId(),
          action: parsed.data.action,
          amount: parsed.data.amount,
          handId: parsed.data.handId,
          actionId: dedupeKey,
        });
        void persistence.recordAction(table, {
          playerId: currentUserId(),
          action: parsed.data.action,
          amount: parsed.data.amount,
          handId: parsed.data.handId,
          actionId: dedupeKey,
        });
        void persistence.upsertTablePlayer(table, currentUserId(), socket.data.displayName);
        void emitState(parsed.data.tableId);
      } catch (error) {
        emitRejected(socket, actionError(error));
      }
    });

    socket.on('rebuy', (payload) => {
      const parsed = rebuySchema.safeParse(payload);
      if (!parsed.success) {
        emitRejected(socket, 'Invalid rebuy payload');
        return;
      }

      const table = tableRegistry.getById(parsed.data.tableId);
      if (!table) {
        emitRejected(socket, 'Table not found');
        return;
      }

      try {
        table.rebuy(currentUserId(), parsed.data.amount);
        void persistence.syncTablePlayers(table);
        void emitState(parsed.data.tableId);
      } catch (error) {
        emitRejected(socket, actionError(error));
      }
    });

    socket.on('issue_reconnect_token', (payload) => {
      const parsed = tableOnlySchema.safeParse(payload);
      if (!parsed.success) {
        emitRejected(socket, 'Invalid reconnect token request');
        return;
      }
      const table = tableRegistry.getById(parsed.data.tableId);
      if (!table) {
        emitRejected(socket, 'Table not found');
        return;
      }
      if (!table.state.players.has(currentUserId())) {
        emitRejected(socket, 'Not seated at this table');
        return;
      }

      void persistence.issueReconnectToken(parsed.data.tableId, currentUserId()).then((token) => {
        if (!token) {
          // Reconnect tokens are optional when persistent storage is unavailable.
          return;
        }
        socket.emit('reconnect_token_issued', { tableId: parsed.data.tableId, token });
      });
    });

    socket.on('request_reconnect_state', (payload) => {
      const parsed = tableOnlySchema.safeParse(payload);
      if (!parsed.success) {
        emitRejected(socket, 'Invalid reconnect state request');
        return;
      }
      const table = tableRegistry.getById(parsed.data.tableId);
      if (!table) {
        emitRejected(socket, 'Table not found');
        return;
      }
      const actorUserId = currentUserId();
      if (!canAccessTablePrivateState(table, actorUserId)) {
        emitRejected(socket, 'Not a table member');
        return;
      }
      const privateState = toPrivateGameState(table, actorUserId);
      if (privateState) {
        socket.emit('reconnect_state', privateState);
      }
    });

    socket.on('send_chat', (payload) => {
      const parsed = chatMessageSchema.safeParse(payload);
      if (!parsed.success) {
        emitRejected(socket, 'Invalid chat payload');
        return;
      }

      const table = tableRegistry.getById(parsed.data.tableId);
      if (!table) {
        emitRejected(socket, 'Table not found');
        return;
      }
      const actorUserId = currentUserId();
      if (!table.state.players.has(actorUserId)) {
        emitRejected(socket, 'Not a table member');
        return;
      }

      const now = Date.now();
      const last = lastChatAtBySocket.get(socket.id) ?? 0;
      if (now - last < 350) {
        emitRejected(socket, 'Chat rate limit exceeded');
        return;
      }
      lastChatAtBySocket.set(socket.id, now);

      io.to(socketTableRoom(parsed.data.tableId)).emit('chat_message', {
        id: randomUUID(),
        tableId: parsed.data.tableId,
        userId: actorUserId,
        displayName: socket.data.displayName,
        text: parsed.data.text,
        createdAt: new Date(now).toISOString(),
      });
    });

    socket.on('disconnect', () => {
      lastChatAtBySocket.delete(socket.id);
      const session = sessionRegistry.detach(socket.id);
      if (!session) {
        return;
      }
      unbindUserSocket(socket, session.userId);
      for (const table of tableRegistry.all()) {
        if (table.state.players.has(session.userId)) {
          table.disconnectPlayer(session.userId);
          io.to(socketTableRoom(table.state.tableId)).emit('player_left', {
            tableId: table.state.tableId,
            userId: session.userId,
          });
          void persistence.syncTablePlayers(table);
          void emitState(table.state.tableId);
        }
      }
    });
  });

  return io;
}

