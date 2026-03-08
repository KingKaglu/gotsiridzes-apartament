export type Suit = 'c' | 'd' | 'h' | 's';
export type Rank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'T' | 'J' | 'Q' | 'K' | 'A';
export interface Card {
    rank: Rank;
    suit: Suit;
}
export declare const RANK_TO_VALUE: Record<Rank, number>;
export declare const SUITS: Suit[];
export declare const RANKS: Rank[];
export declare enum HandCategory {
    HighCard = 1,
    OnePair = 2,
    TwoPair = 3,
    ThreeOfAKind = 4,
    Straight = 5,
    Flush = 6,
    FullHouse = 7,
    FourOfAKind = 8,
    StraightFlush = 9,
    RoyalFlush = 10
}
export interface EvaluatedHand {
    category: HandCategory;
    rankVector: number[];
    cards: Card[];
}
export interface SidePot {
    amount: number;
    eligiblePlayerIds: string[];
}
export type ActionType = 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'all_in';
export type GamePhase = 'waiting_for_players' | 'hand_setup' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown' | 'hand_complete';
export interface PlayerAction {
    playerId: string;
    action: ActionType;
    amount?: number;
    handId: string;
    actionId: string;
}
