import { createHash, randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import type { PlayerAction } from '@poker/shared';
import type { TableEngine } from '../game/tableEngine.js';

interface HandTracking {
  dbHandId: string;
  gameId: string;
  actionOrder: number;
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

export class DatabasePersistence {
  private readonly prisma = new PrismaClient();
  private enabled = false;
  private readonly activeGameByTableId = new Map<string, string>();
  private readonly handTrackingByEngineHandId = new Map<string, HandTracking>();
  private readonly handCounterByGameId = new Map<string, number>();
  private readonly memoryReconnectTokens = new Map<
    string,
    { token: string; tableId: string; userId: string; expiresAt: number }
  >();

  async init(): Promise<void> {
    try {
      await this.prisma.$connect();
      this.enabled = true;
    } catch {
      this.enabled = false;
    }
  }

  async stop(): Promise<void> {
    await this.prisma.$disconnect();
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  async getTableHistory(tableId: string, limit = 20): Promise<
    Array<{
      handId: string;
      handNumber: number;
      createdAt: string;
      boardCards: unknown;
      potTotal: number;
      winners: Array<{ userId: string; displayName: string; winnings: number }>;
      actions: Array<{
        orderIndex: number;
        userId: string;
        actionType: string;
        amount: number | null;
        street: string;
      }>;
    }>
  > {
    if (!this.enabled) return [];

    const hands = await this.prisma.hand.findMany({
      where: {
        game: {
          tableId,
        },
      },
      include: {
        players: {
          include: {
            user: true,
          },
        },
        actions: {
          orderBy: {
            orderIndex: 'asc',
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: limit,
    });

    return hands.map((hand) => ({
      handId: hand.id,
      handNumber: hand.handNumber,
      createdAt: hand.createdAt.toISOString(),
      boardCards: hand.boardCards,
      potTotal: hand.potTotal,
      winners: hand.players
        .filter((player) => player.winnings > 0)
        .map((player) => ({
          userId: player.userId,
          displayName: player.user.displayName,
          winnings: player.winnings,
        })),
      actions: hand.actions.map((action) => ({
        orderIndex: action.orderIndex,
        userId: action.userId,
        actionType: action.actionType,
        amount: action.amount,
        street: action.street,
      })),
    }));
  }

  async issueReconnectToken(tableId: string, userId: string, ttlSeconds = 60 * 60): Promise<string | null> {
    if (!this.enabled) {
      const now = Date.now();
      for (const [key, row] of this.memoryReconnectTokens.entries()) {
        if (row.expiresAt <= now) {
          this.memoryReconnectTokens.delete(key);
        }
      }
      const token = randomUUID();
      this.memoryReconnectTokens.set(token, {
        token,
        tableId,
        userId,
        expiresAt: now + ttlSeconds * 1000,
      });
      return token;
    }
    await this.prisma.reconnectToken.deleteMany({
      where: {
        expiresAt: {
          lte: new Date(),
        },
      },
    });

    const token = randomUUID();
    const hash = createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    await this.prisma.reconnectToken.create({
      data: {
        tableId,
        userId,
        tokenHash: hash,
        expiresAt,
      },
    });

    return token;
  }

  async consumeReconnectToken(token: string, tableId: string): Promise<{ userId: string } | null> {
    if (!this.enabled) {
      const now = Date.now();
      const row = this.memoryReconnectTokens.get(token);
      if (!row) {
        return null;
      }
      this.memoryReconnectTokens.delete(token);
      if (row.expiresAt <= now || row.tableId !== tableId) {
        return null;
      }
      return { userId: row.userId };
    }

    const hash = createHash('sha256').update(token).digest('hex');
    const now = new Date();
    await this.prisma.reconnectToken.deleteMany({
      where: {
        expiresAt: {
          lte: now,
        },
      },
    });
    const row = await this.prisma.reconnectToken.findFirst({
      where: {
        tokenHash: hash,
        tableId,
        expiresAt: {
          gt: now,
        },
      },
    });

    if (!row) {
      return null;
    }

    await this.prisma.reconnectToken.delete({
      where: {
        id: row.id,
      },
    });

    return { userId: row.userId };
  }

  async createTableWithHost(table: TableEngine, hostDisplayName: string): Promise<void> {
    if (!this.enabled) return;

    const hostUserId = table.state.hostUserId;
    await this.ensureUser(hostUserId, hostDisplayName);

    await this.prisma.table.upsert({
      where: { id: table.state.tableId },
      update: {
        code: table.state.tableCode,
        name: table.state.settings.name,
        hostUserId,
        maxPlayers: table.state.settings.maxPlayers,
        startingStack: table.state.settings.startingStack,
        smallBlind: table.state.settings.smallBlind,
        bigBlind: table.state.settings.bigBlind,
        actionTimeoutSec: table.state.settings.actionTimeoutSec,
        blindIncreaseEveryHands:
          table.state.settings.blindIncreaseSchedule?.everyHands ?? null,
        blindIncreasePercent:
          table.state.settings.blindIncreaseSchedule?.increasePercent ?? null,
        allowSpectators: table.state.settings.allowSpectators,
        allowRebuys: table.state.settings.allowRebuys,
      },
      create: {
        id: table.state.tableId,
        code: table.state.tableCode,
        name: table.state.settings.name,
        hostUserId,
        maxPlayers: table.state.settings.maxPlayers,
        startingStack: table.state.settings.startingStack,
        smallBlind: table.state.settings.smallBlind,
        bigBlind: table.state.settings.bigBlind,
        actionTimeoutSec: table.state.settings.actionTimeoutSec,
        blindIncreaseEveryHands:
          table.state.settings.blindIncreaseSchedule?.everyHands ?? null,
        blindIncreasePercent:
          table.state.settings.blindIncreaseSchedule?.increasePercent ?? null,
        allowSpectators: table.state.settings.allowSpectators,
        allowRebuys: table.state.settings.allowRebuys,
      },
    });

    await this.upsertTablePlayer(table, hostUserId, hostDisplayName);
  }

  async upsertTablePlayer(table: TableEngine, userId: string, displayName: string): Promise<void> {
    if (!this.enabled) return;

    const player = table.state.players.get(userId);
    if (!player) return;

    await this.ensureUser(userId, displayName);

    await this.prisma.tablePlayer.upsert({
      where: {
        tableId_userId: {
          tableId: table.state.tableId,
          userId,
        },
      },
      update: {
        seatIndex: player.seatIndex,
        stack: player.stack,
        isReady: player.isReady,
        isSittingOut: player.isSittingOut,
      },
      create: {
        tableId: table.state.tableId,
        userId,
        seatIndex: player.seatIndex,
        stack: player.stack,
        isReady: player.isReady,
        isSittingOut: player.isSittingOut,
      },
    });
  }

  async syncTablePlayers(table: TableEngine): Promise<void> {
    if (!this.enabled) return;
    const currentPlayerIds = [...table.state.players.keys()];
    for (const player of table.state.players.values()) {
      await this.upsertTablePlayer(table, player.userId, player.displayName);
    }
    await this.prisma.tablePlayer.deleteMany({
      where: {
        tableId: table.state.tableId,
        userId: {
          notIn: currentPlayerIds.length > 0 ? currentPlayerIds : ['__none__'],
        },
      },
    });
  }

  async ensureGameForTable(table: TableEngine): Promise<string | null> {
    if (!this.enabled) return null;

    const existing = this.activeGameByTableId.get(table.state.tableId);
    if (existing) return existing;

    const game = await this.prisma.game.create({
      data: {
        tableId: table.state.tableId,
        status: 'in_progress',
      },
    });

    this.activeGameByTableId.set(table.state.tableId, game.id);
    this.handCounterByGameId.set(game.id, 0);
    return game.id;
  }

  async ensureHandRecord(table: TableEngine): Promise<void> {
    if (!this.enabled || !table.state.hand) return;
    const engineHandId = table.state.hand.handId;
    if (this.handTrackingByEngineHandId.has(engineHandId)) return;

    const gameId = await this.ensureGameForTable(table);
    if (!gameId) return;

    const handNumber = (this.handCounterByGameId.get(gameId) ?? 0) + 1;
    this.handCounterByGameId.set(gameId, handNumber);

    const hand = await this.prisma.hand.create({
      data: {
        gameId,
        handNumber,
        boardCards: toJson(table.state.hand.board),
        potTotal: table.state.hand.pot,
        sidePots: toJson(table.state.hand.sidePots),
        actionLog: toJson(table.state.hand.actionLog),
      },
    });

    this.handTrackingByEngineHandId.set(engineHandId, {
      dbHandId: hand.id,
      gameId,
      actionOrder: 0,
    });

    for (const player of table.state.players.values()) {
      if (player.seatIndex === null) continue;
      const invested = table.state.hand.totalContributions[player.userId] ?? 0;
      const startingStack = player.stack + invested;

      await this.prisma.handPlayer.upsert({
        where: {
          handId_userId: {
            handId: hand.id,
            userId: player.userId,
          },
        },
        update: {
          seatIndex: player.seatIndex,
          startingStack,
          endingStack: player.stack,
          holeCards: toJson(player.holeCards),
          didFold: false,
          wasAllIn: false,
          winnings: 0,
        },
        create: {
          handId: hand.id,
          userId: player.userId,
          seatIndex: player.seatIndex,
          startingStack,
          endingStack: player.stack,
          holeCards: toJson(player.holeCards),
          didFold: false,
          wasAllIn: false,
          winnings: 0,
        },
      });
    }
  }

  async recordAction(table: TableEngine, action: PlayerAction): Promise<void> {
    if (!this.enabled || !table.state.hand) return;

    await this.ensureHandRecord(table);
    const tracking = this.handTrackingByEngineHandId.get(table.state.hand.handId);
    if (!tracking) return;

    const nextOrder = tracking.actionOrder + 1;
    tracking.actionOrder = nextOrder;

    await this.prisma.actionLog.create({
      data: {
        handId: tracking.dbHandId,
        userId: action.playerId,
        orderIndex: nextOrder,
        street: table.state.hand.phase,
        actionType: action.action,
        amount: action.amount,
      },
    });

    await this.prisma.hand.update({
      where: { id: tracking.dbHandId },
      data: {
        boardCards: toJson(table.state.hand.board),
        potTotal: table.state.hand.pot,
        sidePots: toJson(table.state.hand.sidePots),
        actionLog: toJson(table.state.hand.actionLog),
      },
    });
  }

  async finalizeHand(table: TableEngine): Promise<void> {
    if (!this.enabled || !table.state.hand) return;

    const engineHandId = table.state.hand.handId;
    const tracking = this.handTrackingByEngineHandId.get(engineHandId);
    if (!tracking) return;

    await this.prisma.hand.update({
      where: { id: tracking.dbHandId },
      data: {
        boardCards: toJson(table.state.hand.board),
        potTotal: table.state.hand.pot,
        sidePots: toJson(table.state.hand.sidePots),
        actionLog: toJson(table.state.hand.actionLog),
        completedAt: new Date(),
      },
    });

    const winnings = new Map<string, number>(
      table.state.hand.winners.map((winner) => [winner.userId, winner.amount]),
    );

    for (const player of table.state.players.values()) {
      if (player.seatIndex === null) continue;
      await this.prisma.handPlayer.updateMany({
        where: {
          handId: tracking.dbHandId,
          userId: player.userId,
        },
        data: {
          endingStack: player.stack,
          holeCards: toJson(player.holeCards),
          didFold: table.state.hand.folded.has(player.userId),
          wasAllIn: table.state.hand.allIn.has(player.userId),
          winnings: winnings.get(player.userId) ?? 0,
        },
      });
    }

    this.handTrackingByEngineHandId.delete(engineHandId);
  }

  async maybeFinalizeGame(table: TableEngine): Promise<void> {
    if (!this.enabled) return;
    if (table.state.status !== 'lobby') return;

    const activeGameId = this.activeGameByTableId.get(table.state.tableId);
    if (!activeGameId) return;

    const readyPlayers = [...table.state.players.values()].filter(
      (player) => player.seatIndex !== null && player.stack > 0 && !player.isSittingOut,
    ).length;

    if (readyPlayers >= 2) {
      return;
    }

    await this.prisma.game.update({
      where: { id: activeGameId },
      data: {
        status: 'completed',
        endedAt: new Date(),
      },
    });

    this.activeGameByTableId.delete(table.state.tableId);
    this.handCounterByGameId.delete(activeGameId);
  }

  private async ensureUser(userId: string, displayName: string): Promise<void> {
    await this.prisma.user.upsert({
      where: { id: userId },
      update: {
        displayName,
      },
      create: {
        id: userId,
        displayName,
      },
    });
  }
}
