import type { Card, GamePhase, HandCategory } from './poker.js';

export interface BlindIncreaseSchedule {
  everyHands: number;
  increasePercent: number;
}

export interface PublicPlayerState {
  userId: string;
  displayName: string;
  seatIndex: number;
  stack: number;
  isReady: boolean;
  isConnected: boolean;
  isDealer: boolean;
  isSmallBlind: boolean;
  isBigBlind: boolean;
  hasFolded: boolean;
  isAllIn: boolean;
  isSittingOut: boolean;
  currentBet: number;
}

export interface PublicGameState {
  handId: string;
  phase: GamePhase;
  board: Card[];
  pot: number;
  sidePots: { amount: number; eligiblePlayerIds: string[] }[];
  actorUserId: string | null;
  amountToCall: number;
  minimumRaiseTo: number;
  players: PublicPlayerState[];
  actionDeadlineTs: number | null;
  actionLog: string[];
}

export interface PrivateGameState extends PublicGameState {
  selfUserId: string;
  selfHoleCards: Card[];
}

export interface TableSettings {
  name: string;
  maxPlayers: number;
  startingStack: number;
  smallBlind: number;
  bigBlind: number;
  actionTimeoutSec: number;
  allowSpectators: boolean;
  allowRebuys: boolean;
  blindIncreaseSchedule: BlindIncreaseSchedule | null;
}

export interface TableSnapshot {
  tableId: string;
  tableCode: string;
  hostUserId: string;
  settings: TableSettings;
  status: 'lobby' | 'in_hand';
  players: PublicPlayerState[];
  game: PublicGameState | null;
}

export interface ChatMessage {
  id: string;
  tableId: string;
  userId: string;
  displayName: string;
  text: string;
  createdAt: string;
}

export interface ServerToClientEvents {
  table_created: (payload: { tableId: string; tableCode: string }) => void;
  table_joined: (payload: { tableId: string; userId: string }) => void;
  table_state: (payload: TableSnapshot) => void;
  action_rejected: (payload: { reason: string }) => void;
  player_joined: (payload: { tableId: string; userId: string; displayName: string }) => void;
  player_left: (payload: { tableId: string; userId: string }) => void;
  hand_started: (payload: { handId: string }) => void;
  hand_starting: (payload: { tableId: string; handId: string }) => void;
  dealer_button_set: (payload: {
    tableId: string;
    handId: string;
    dealerUserId: string;
    smallBlindUserId: string;
    bigBlindUserId: string;
  }) => void;
  blinds_posted: (payload: {
    tableId: string;
    handId: string;
    postings: Array<{ userId: string; type: 'small_blind' | 'big_blind'; amount: number }>;
  }) => void;
  deal_card: (payload: {
    tableId: string;
    handId: string;
    playerId: string;
    cardIndex: number;
    totalCardsForPlayer: number;
    isFaceDownForOthers: boolean;
    card?: Card;
  }) => void;
  betting_started: (payload: { tableId: string; handId: string; phase: GamePhase }) => void;
  cards_dealt: (payload: { tableId: string; handId: string }) => void;
  street_changed: (payload: { tableId: string; phase: GamePhase }) => void;
  showdown_reveal: (payload: {
    tableId: string;
    handId: string;
    reveals: Array<{ playerId: string; cards: Card[] }>;
  }) => void;
  showdown_result: (payload: {
    winners: { userId: string; amount: number }[];
    summary?: {
      outcome: 'uncontested' | 'showdown' | 'split' | 'sidepot';
      message: string;
      winners: Array<{
        userId: string;
        amount: number;
        handCategory?: HandCategory;
        handLabel?: string;
      }>;
    };
  }) => void;
  hand_history_entry: (payload: {
    tableId: string;
    handId: string;
    pot: number;
    winners: { userId: string; amount: number }[];
  }) => void;
  reconnect_state: (payload: PrivateGameState) => void;
  reconnect_token_issued: (payload: { tableId: string; token: string }) => void;
  chat_message: (payload: ChatMessage) => void;
}

export interface ClientToServerEvents {
  create_table: (payload: unknown) => void;
  join_table: (payload: unknown) => void;
  leave_table: (payload: { tableId: string }) => void;
  take_seat: (payload: { tableId: string; seatIndex: number }) => void;
  stand_up: (payload: { tableId: string }) => void;
  ready_up: (payload: { tableId: string; isReady: boolean }) => void;
  start_game: (payload: { tableId: string }) => void;
  player_action: (payload: unknown) => void;
  rebuy: (payload: unknown) => void;
  issue_reconnect_token: (payload: { tableId: string }) => void;
  request_reconnect_state: (payload: { tableId: string }) => void;
  send_chat: (payload: { tableId: string; text: string }) => void;
}

