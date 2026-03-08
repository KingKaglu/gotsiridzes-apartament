import { compareHands } from './handEvaluator.js';
import type { EvaluatedHand, SidePot } from './poker.js';

export interface PotBuildInput {
  contributions: Record<string, number>;
  contenders: string[];
}

export interface PotResult {
  pots: SidePot[];
}

function requireHand(playerId: string, handByPlayer: Record<string, EvaluatedHand>): EvaluatedHand {
  const hand = handByPlayer[playerId];
  if (!hand) {
    throw new Error(`Missing evaluated hand for ${playerId}`);
  }
  return hand;
}

export function buildSidePots(input: PotBuildInput): PotResult {
  const levels = [...new Set(Object.values(input.contributions).filter((chips) => chips > 0))].sort(
    (a, b) => a - b,
  );

  const pots: SidePot[] = [];
  let previous = 0;

  for (const level of levels) {
    const participants = Object.entries(input.contributions)
      .filter(([, amount]) => amount >= level)
      .map(([playerId]) => playerId);

    const eligible = participants.filter((playerId) => input.contenders.includes(playerId));
    const amount = (level - previous) * participants.length;

    if (amount > 0 && eligible.length > 0) {
      pots.push({ amount, eligiblePlayerIds: eligible });
    }

    previous = level;
  }

  return { pots };
}

export interface SettlementInput {
  pots: SidePot[];
  handByPlayer: Record<string, EvaluatedHand>;
  seatOrder: string[];
  dealerButtonIndex: number;
}

export interface SettlementResult {
  winnings: Record<string, number>;
}

function oddChipOrder(seatOrder: string[], dealerButtonIndex: number): string[] {
  const out: string[] = [];
  for (let offset = 1; offset <= seatOrder.length; offset += 1) {
    const player = seatOrder[(dealerButtonIndex + offset) % seatOrder.length];
    if (player) {
      out.push(player);
    }
  }
  return out;
}

export function settlePots(input: SettlementInput): SettlementResult {
  const winnings: Record<string, number> = {};

  for (const pot of input.pots) {
    const ranked = pot.eligiblePlayerIds
      .filter((playerId) => input.handByPlayer[playerId] !== undefined)
      .sort((a, b) => compareHands(requireHand(b, input.handByPlayer), requireHand(a, input.handByPlayer)));

    const first = ranked[0];
    if (!first) {
      continue;
    }

    const best = requireHand(first, input.handByPlayer);
    const winners = ranked.filter(
      (playerId) => compareHands(requireHand(playerId, input.handByPlayer), best) === 0,
    );

    const evenShare = Math.floor(pot.amount / winners.length);
    let remainder = pot.amount % winners.length;

    for (const winner of winners) {
      winnings[winner] = (winnings[winner] ?? 0) + evenShare;
    }

    if (remainder > 0) {
      // Odd chips are awarded from the first active seat to the left of the dealer button, clockwise.
      const order = oddChipOrder(input.seatOrder, input.dealerButtonIndex);
      for (const seat of order) {
        if (remainder === 0) {
          break;
        }
        if (winners.includes(seat)) {
          winnings[seat] = (winnings[seat] ?? 0) + 1;
          remainder -= 1;
        }
      }
    }
  }

  return { winnings };
}

