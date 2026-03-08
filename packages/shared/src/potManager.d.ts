import { EvaluatedHand, SidePot } from './poker.js';
export interface PotBuildInput {
    contributions: Record<string, number>;
    contenders: string[];
}
export interface PotResult {
    pots: SidePot[];
}
export declare function buildSidePots(input: PotBuildInput): PotResult;
export interface SettlementInput {
    pots: SidePot[];
    handByPlayer: Record<string, EvaluatedHand>;
    seatOrder: string[];
    dealerButtonIndex: number;
}
export interface SettlementResult {
    winnings: Record<string, number>;
}
export declare function settlePots(input: SettlementInput): SettlementResult;
