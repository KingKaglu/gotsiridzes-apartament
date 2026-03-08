import { Card } from './poker.js';
export declare function createDeck(): Card[];
export declare function shuffleDeck(cards: Card[], random?: () => number): Card[];
export declare function cardKey(card: Card): string;
export declare function assertValidDeck(cards: Card[]): void;
