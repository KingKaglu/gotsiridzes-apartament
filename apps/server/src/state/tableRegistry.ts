import { randomUUID } from 'node:crypto';
import type { TableSettings } from '@poker/shared';
import { generateTableCode, generateId } from '../modules/game/ids.js';
import { TableEngine } from '../modules/game/tableEngine.js';

export class TableRegistry {
  private readonly byId = new Map<string, TableEngine>();
  private readonly byCode = new Map<string, TableEngine>();

  createTable(hostUserId: string, settings: TableSettings): TableEngine {
    const tableId = randomUUID();
    let code = generateTableCode();
    while (this.byCode.has(code)) {
      code = generateTableCode();
    }

    const engine = new TableEngine({
      tableId,
      tableCode: code,
      hostUserId,
      settings,
    });

    this.byId.set(tableId, engine);
    this.byCode.set(code, engine);
    return engine;
  }

  getByCode(code: string): TableEngine | null {
    return this.byCode.get(code) ?? null;
  }

  getById(id: string): TableEngine | null {
    return this.byId.get(id) ?? null;
  }

  all(): TableEngine[] {
    return [...this.byId.values()];
  }
}

export interface UserSession {
  userId: string;
  displayName: string;
}

export class SessionRegistry {
  private readonly bySocketId = new Map<string, UserSession>();

  attach(socketId: string, session: UserSession): void {
    this.bySocketId.set(socketId, session);
  }

  detach(socketId: string): UserSession | null {
    const existing = this.bySocketId.get(socketId) ?? null;
    this.bySocketId.delete(socketId);
    return existing;
  }

  get(socketId: string): UserSession | null {
    return this.bySocketId.get(socketId) ?? null;
  }

  createGuest(displayName: string): UserSession {
    return {
      userId: generateId('guest'),
      displayName,
    };
  }
}
