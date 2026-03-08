import { create } from 'zustand';
import type { Card, ChatMessage, PrivateGameState, TableSnapshot } from '@poker/shared';
import type { Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@poker/shared';
import { connectSocket, loadIdentity, persistIdentity } from '../services/socket/client';
import { storeReconnectToken } from '../services/socket/client';
import { clearTableCode, storeTableCode } from '../services/socket/client';

interface ActionState {
  amount: number;
}

interface DealingState {
  handId: string | null;
  status: 'idle' | 'starting' | 'dealing' | 'betting';
  message: string | null;
  dealtCounts: Record<string, number>;
  privateCards: Record<string, Card[]>;
  showdownReveals: Record<string, Card[]>;
  showdownWinners: Array<{ userId: string; amount: number }>;
  showdownSummary: string | null;
}

interface PokerStore {
  socket: Socket<ServerToClientEvents, ClientToServerEvents> | null;
  identity: { userId: string; displayName: string } | null;
  connectionStatus: 'connecting' | 'connected' | 'disconnected';
  currentTableId: string | null;
  table: TableSnapshot | null;
  privateGame: PrivateGameState | null;
  dealing: DealingState;
  actionState: ActionState;
  chat: ChatMessage[];
  error: string | null;
  connect: (displayName: string, forceNewIdentity?: boolean) => void;
  createTable: (payload: Record<string, unknown>) => void;
  joinTable: (payload: { tableCode: string; displayName: string; reconnectToken?: string }) => void;
  leaveTable: () => void;
  takeSeat: (seatIndex: number) => void;
  standUp: () => void;
  readyUp: (isReady: boolean) => void;
  startGame: () => void;
  rebuy: (amount: number) => void;
  requestReconnectToken: () => void;
  requestReconnectState: () => void;
  clearError: () => void;
  setActionAmount: (amount: number) => void;
  act: (action: 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'all_in') => void;
  sendChat: (text: string) => void;
}

const initialIdentity = loadIdentity();

function wireSocket(set: (fn: (state: PokerStore) => Partial<PokerStore>) => void, socket: Socket<ServerToClientEvents, ClientToServerEvents>): void {
  socket.on('connect', () => {
    set(() => ({ connectionStatus: 'connected' }));
  });

  socket.on('disconnect', () => {
    set(() => ({ connectionStatus: 'disconnected' }));
  });

  socket.on('connect_error', () => {
    set(() => ({ connectionStatus: 'disconnected' }));
  });

  socket.on('table_created', ({ tableId }) => {
    set(() => ({ currentTableId: tableId, error: null }));
  });

  socket.on('table_joined', ({ tableId, userId }) => {
    set((state) => {
      if (!state.identity) {
        return { currentTableId: tableId, error: null };
      }
      const nextIdentity = { ...state.identity, userId };
      persistIdentity(nextIdentity);
      return { currentTableId: tableId, identity: nextIdentity, error: null };
    });
  });

  socket.on('table_state', (table) => {
    storeTableCode(table.tableId, table.tableCode);
    set((state) => {
      const currentHandId = table.game?.handId ?? null;
      const sameHand = state.dealing.handId !== null && state.dealing.handId === currentHandId;
      return {
        table,
        currentTableId: table.tableId,
        error: null,
        dealing: sameHand
          ? state.dealing
          : {
              handId: currentHandId,
              status: currentHandId
                ? table.game?.actorUserId
                  ? 'betting'
                  : 'starting'
                : 'idle',
              message: currentHandId
                ? table.game?.actorUserId
                  ? null
                  : 'Starting hand...'
                : null,
              dealtCounts: {},
              privateCards: {},
              showdownReveals: {},
              showdownWinners: [],
              showdownSummary: null,
            },
      };
    });
  });

  socket.on('reconnect_state', (game) => {
    set((state) => {
      if (!state.identity || state.identity.userId === game.selfUserId) {
        return { privateGame: game };
      }
      const nextIdentity = { ...state.identity, userId: game.selfUserId };
      persistIdentity(nextIdentity);
      return {
        privateGame: game,
        identity: nextIdentity,
      };
    });
  });

  socket.on('action_rejected', ({ reason }) => {
    set(() => ({ error: reason }));
  });

  socket.on('reconnect_token_issued', ({ tableId, token }) => {
    storeReconnectToken(tableId, token);
  });

  socket.on('hand_starting', ({ handId }) => {
    set(() => ({
      dealing: {
        handId,
        status: 'starting',
        message: 'Starting hand...',
        dealtCounts: {},
        privateCards: {},
        showdownReveals: {},
        showdownWinners: [],
        showdownSummary: null,
      },
    }));
  });

  socket.on('dealer_button_set', ({ handId }) => {
    set((state) => {
      if (state.dealing.handId !== handId) {
        return {};
      }
      return {
        dealing: {
          ...state.dealing,
          status: 'starting',
          message: 'Dealer button moved',
        },
      };
    });
  });

  socket.on('blinds_posted', ({ handId }) => {
    set((state) => {
      if (state.dealing.handId !== handId) {
        return {};
      }
      return {
        dealing: {
          ...state.dealing,
          status: 'starting',
          message: 'Posting blinds',
        },
      };
    });
  });

  socket.on('deal_card', (payload) => {
    set((state) => {
      if (state.dealing.handId !== payload.handId) {
        return {};
      }
      const nextCount = Math.max(
        state.dealing.dealtCounts[payload.playerId] ?? 0,
        payload.cardIndex + 1,
      );
      const nextPrivateCards = { ...state.dealing.privateCards };
      if (payload.card) {
        const cards = [...(nextPrivateCards[payload.playerId] ?? [])];
        cards[payload.cardIndex] = payload.card;
        nextPrivateCards[payload.playerId] = cards;
      }
      return {
        dealing: {
          ...state.dealing,
          status: 'dealing',
          message: 'Dealing cards...',
          dealtCounts: {
            ...state.dealing.dealtCounts,
            [payload.playerId]: nextCount,
          },
          privateCards: nextPrivateCards,
          showdownReveals: state.dealing.showdownReveals,
        },
      };
    });
  });

  socket.on('betting_started', ({ handId }) => {
    set((state) => {
      if (state.dealing.handId !== handId) {
        return {};
      }
      return {
        dealing: {
          ...state.dealing,
          status: 'betting',
          message: null,
        },
      };
    });
  });

  socket.on('showdown_reveal', ({ handId, reveals }) => {
    set((state) => {
      if (state.dealing.handId !== handId) {
        return {};
      }
      const nextReveals = { ...state.dealing.showdownReveals };
      for (const reveal of reveals) {
        nextReveals[reveal.playerId] = reveal.cards;
      }
      return {
        dealing: {
          ...state.dealing,
          showdownReveals: nextReveals,
        },
      };
    });
  });

  socket.on('showdown_result', ({ winners, summary }) => {
    set((state) => ({
      dealing: {
        ...state.dealing,
        showdownWinners: winners,
        showdownSummary: summary?.message ?? null,
      },
    }));
  });

  socket.on('chat_message', (message) => {
    set((state) => ({
      chat: [...state.chat.slice(-79), message],
    }));
  });
}

export const usePokerStore = create<PokerStore>((set, get) => ({
  socket: null,
  identity: initialIdentity,
  connectionStatus: 'disconnected',
  currentTableId: null,
  table: null,
  privateGame: null,
  dealing: {
    handId: null,
    status: 'idle',
    message: null,
    dealtCounts: {},
    privateCards: {},
    showdownReveals: {},
    showdownWinners: [],
    showdownSummary: null,
  },
  actionState: { amount: 0 },
  chat: [],
  error: null,
  connect: (displayName, forceNewIdentity = false) => {
    const trimmedName = displayName.trim();
    const previousIdentity = get().identity;
    const shouldRotateIdentity =
      forceNewIdentity ||
      !previousIdentity ||
      (trimmedName.length > 0 && trimmedName !== previousIdentity.displayName);

    const identity = shouldRotateIdentity
      ? {
          userId: `guest_${crypto.randomUUID()}`,
          displayName: trimmedName || 'Player',
        }
      : previousIdentity;

    identity.displayName = trimmedName || identity.displayName;
    persistIdentity(identity);

    const existingSocket = get().socket;
    if (existingSocket) {
      if (shouldRotateIdentity) {
        existingSocket.disconnect();
        const socket = connectSocket(identity);
        wireSocket(set, socket);
        set(() => ({
          socket,
          identity,
          connectionStatus: socket.connected ? 'connected' : 'connecting',
          currentTableId: null,
          table: null,
          privateGame: null,
          chat: [],
          dealing: {
            handId: null,
            status: 'idle',
            message: null,
            dealtCounts: {},
            privateCards: {},
            showdownReveals: {},
            showdownWinners: [],
            showdownSummary: null,
          },
        }));
        return;
      }
      if (!existingSocket.connected) {
        existingSocket.connect();
      }
      set(() => ({ identity }));
      return;
    }

    const socket = connectSocket(identity);
    wireSocket(set, socket);
    set(() => ({ socket, identity, connectionStatus: socket.connected ? 'connected' : 'connecting' }));
  },
  createTable: (payload) => {
    set(() => ({ error: null }));
    get().socket?.emit('create_table', payload);
  },
  joinTable: ({ tableCode, displayName, reconnectToken }) => {
    const socket = get().socket;
    if (!socket) {
      return;
    }
    set(() => ({ error: null }));
    socket.emit('join_table', { tableCode, displayName, reconnectToken });
  },
  takeSeat: (seatIndex) => {
    const tableId = get().currentTableId;
    if (!tableId) {
      return;
    }
    get().socket?.emit('take_seat', { tableId, seatIndex });
  },
  leaveTable: () => {
    const tableId = get().currentTableId;
    if (!tableId) {
      return;
    }
    get().socket?.emit('leave_table', { tableId });
    clearTableCode(tableId);
    set(() => ({
      currentTableId: null,
      table: null,
      privateGame: null,
      chat: [],
      dealing: {
        handId: null,
        status: 'idle',
        message: null,
        dealtCounts: {},
        privateCards: {},
        showdownReveals: {},
        showdownWinners: [],
        showdownSummary: null,
      },
    }));
  },
  standUp: () => {
    const tableId = get().currentTableId;
    if (!tableId) {
      return;
    }
    get().socket?.emit('stand_up', { tableId });
  },
  readyUp: (isReady) => {
    const tableId = get().currentTableId;
    if (!tableId) {
      return;
    }
    get().socket?.emit('ready_up', { tableId, isReady });
  },
  startGame: () => {
    const tableId = get().currentTableId;
    if (!tableId) {
      return;
    }
    get().socket?.emit('start_game', { tableId });
  },
  rebuy: (amount) => {
    const tableId = get().currentTableId;
    if (!tableId || amount <= 0) {
      return;
    }
    get().socket?.emit('rebuy', { tableId, amount });
  },
  requestReconnectToken: () => {
    const tableId = get().currentTableId;
    if (!tableId) {
      return;
    }
    get().socket?.emit('issue_reconnect_token', { tableId });
  },
  requestReconnectState: () => {
    const tableId = get().currentTableId;
    if (!tableId) {
      return;
    }
    get().socket?.emit('request_reconnect_state', { tableId });
  },
  clearError: () => set(() => ({ error: null })),
  setActionAmount: (amount) => {
    const nextAmount = Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
    set((state) => ({ actionState: { ...state.actionState, amount: nextAmount } }));
  },
  act: (action) => {
    const { socket, currentTableId, table, actionState } = get();
    const handId = table?.game?.handId;
    if (!socket || !currentTableId || !handId) {
      return;
    }

    socket.emit('player_action', {
      tableId: currentTableId,
      handId,
      action,
      actionId: crypto.randomUUID(),
      amount: ['bet', 'raise'].includes(action) ? actionState.amount : undefined,
    });
  },
  sendChat: (text) => {
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }
    const tableId = get().currentTableId;
    if (!tableId) {
      return;
    }
    get().socket?.emit('send_chat', { tableId, text: trimmed });
  },
}));

