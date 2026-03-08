import { Card, GamePhase } from './poker.js';
export interface PublicPlayerState {
    userId: string;
    displayName: string;
    seatIndex: number;
    stack: number;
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
    sidePots: {
        amount: number;
        eligiblePlayerIds: string[];
    }[];
    actorUserId: string | null;
    amountToCall: number;
    minimumRaiseTo: number;
    players: PublicPlayerState[];
    actionDeadlineTs: number | null;
    actionLog: string[];
}
export interface PrivateGameState extends PublicGameState {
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
export interface ServerToClientEvents {
    table_created: (payload: {
        tableId: string;
        tableCode: string;
    }) => void;
    table_joined: (payload: {
        tableId: string;
    }) => void;
    table_state: (payload: TableSnapshot) => void;
    action_rejected: (payload: {
        reason: string;
    }) => void;
    hand_started: (payload: {
        handId: string;
    }) => void;
    showdown_result: (payload: {
        winners: {
            userId: string;
            amount: number;
        }[];
    }) => void;
    reconnect_state: (payload: PrivateGameState) => void;
}
export interface ClientToServerEvents {
    create_table: (payload: unknown) => void;
    join_table: (payload: unknown) => void;
    take_seat: (payload: {
        tableId: string;
        seatIndex: number;
    }) => void;
    stand_up: (payload: {
        tableId: string;
    }) => void;
    ready_up: (payload: {
        tableId: string;
        isReady: boolean;
    }) => void;
    start_game: (payload: {
        tableId: string;
    }) => void;
    player_action: (payload: unknown) => void;
    request_reconnect_state: (payload: {
        tableId: string;
    }) => void;
}
