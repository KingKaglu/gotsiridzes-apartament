import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@poker/shared';

export interface ClientIdentity {
  userId: string;
  displayName: string;
}

const STORAGE_KEY = 'poker.identity';

export function loadIdentity(): ClientIdentity | null {
  const raw = sessionStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as ClientIdentity;
  } catch {
    return null;
  }
}

export function persistIdentity(identity: ClientIdentity): void {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(identity));
}

export function reconnectTokenKey(tableId: string): string {
  return `poker.reconnect.${tableId}`;
}

export function tableCodeKey(tableId: string): string {
  return `poker.tableCode.${tableId}`;
}

export function loadReconnectToken(tableId: string): string | null {
  return sessionStorage.getItem(reconnectTokenKey(tableId));
}

export function storeReconnectToken(tableId: string, token: string): void {
  sessionStorage.setItem(reconnectTokenKey(tableId), token);
}

export function clearReconnectToken(tableId: string): void {
  sessionStorage.removeItem(reconnectTokenKey(tableId));
}

export function loadTableCode(tableId: string): string | null {
  return sessionStorage.getItem(tableCodeKey(tableId));
}

export function storeTableCode(tableId: string, tableCode: string): void {
  sessionStorage.setItem(tableCodeKey(tableId), tableCode.toUpperCase());
}

export function clearTableCode(tableId: string): void {
  sessionStorage.removeItem(tableCodeKey(tableId));
}

export function connectSocket(identity: ClientIdentity): Socket<ServerToClientEvents, ClientToServerEvents> {
  const socket = io(import.meta.env.VITE_SERVER_URL ?? 'http://localhost:4000', {
    autoConnect: true,
    auth: identity,
    transports: ['websocket'],
  });

  socket.on('connect', () => {
    persistIdentity(identity);
  });

  return socket;
}

