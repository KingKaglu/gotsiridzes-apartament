import { Card, EvaluatedHand } from './poker.js';
export declare function evaluateFiveCardHand(cards: Card[]): EvaluatedHand;
export declare function compareHands(a: EvaluatedHand, b: EvaluatedHand): number;
export declare function evaluateBestHand(cards: Card[]): EvaluatedHand;
