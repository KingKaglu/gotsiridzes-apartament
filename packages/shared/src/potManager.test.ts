import { describe, expect, it } from 'vitest';
import { evaluateBestHand } from './handEvaluator.js';
import type { Card } from './poker.js';
import { buildSidePots, settlePots } from './potManager.js';

function c(rank: Card['rank'], suit: Card['suit']): Card {
  return { rank, suit };
}

describe('side pot manager', () => {
  it('builds main and side pots for multiple all-ins', () => {
    const { pots } = buildSidePots({
      contributions: {
        a: 100,
        b: 250,
        c: 400,
        d: 400,
      },
      contenders: ['a', 'b', 'c', 'd'],
    });

    expect(pots).toEqual([
      { amount: 400, eligiblePlayerIds: ['a', 'b', 'c', 'd'] },
      { amount: 450, eligiblePlayerIds: ['b', 'c', 'd'] },
      { amount: 300, eligiblePlayerIds: ['c', 'd'] },
    ]);
  });

  it('distributes ties with deterministic odd-chip rule', () => {
    const handA = evaluateBestHand([c('A', 's'), c('A', 'd'), c('K', 's'), c('Q', 'd'), c('J', 'c'), c('2', 'h'), c('3', 'd')]);
    const handB = evaluateBestHand([c('A', 'h'), c('A', 'c'), c('K', 'h'), c('Q', 'c'), c('J', 'd'), c('4', 'h'), c('5', 'd')]);

    const result = settlePots({
      pots: [{ amount: 5, eligiblePlayerIds: ['a', 'b'] }],
      handByPlayer: { a: handA, b: handB },
      seatOrder: ['a', 'b'],
      dealerButtonIndex: 1,
    });

    expect(result.winnings.a).toBe(3);
    expect(result.winnings.b).toBe(2);
  });

  it('ignores folded players when settling pots', () => {
    const winningHand = evaluateBestHand([c('K', 's'), c('K', 'd'), c('Q', 'c'), c('Q', 'd'), c('2', 'c'), c('3', 'h'), c('4', 'd')]);
    const result = settlePots({
      pots: [{ amount: 200, eligiblePlayerIds: ['winner'] }],
      handByPlayer: { winner: winningHand },
      seatOrder: ['winner', 'folded'],
      dealerButtonIndex: 0,
    });
    expect(result.winnings.winner).toBe(200);
  });

  it('splits a board tie pot evenly for equal best hands', () => {
    const boardStraightA = evaluateBestHand([c('A', 's'), c('K', 'h'), c('Q', 'd'), c('J', 'c'), c('T', 's'), c('2', 'h'), c('3', 'd')]);
    const boardStraightB = evaluateBestHand([c('A', 'd'), c('K', 'c'), c('Q', 'h'), c('J', 's'), c('T', 'd'), c('4', 'h'), c('5', 'c')]);

    const result = settlePots({
      pots: [{ amount: 200, eligiblePlayerIds: ['a', 'b'] }],
      handByPlayer: { a: boardStraightA, b: boardStraightB },
      seatOrder: ['a', 'b'],
      dealerButtonIndex: 0,
    });

    expect(result.winnings.a).toBe(100);
    expect(result.winnings.b).toBe(100);
  });

  it('awards side pot only among eligible players', () => {
    const strong = evaluateBestHand([c('A', 's'), c('A', 'h'), c('K', 'd'), c('Q', 'c'), c('J', 's'), c('2', 'h'), c('3', 'd')]);
    const medium = evaluateBestHand([c('K', 's'), c('K', 'h'), c('Q', 'd'), c('J', 'c'), c('9', 's'), c('2', 'c'), c('3', 'h')]);
    const weak = evaluateBestHand([c('Q', 's'), c('Q', 'h'), c('J', 'd'), c('9', 'c'), c('8', 's'), c('2', 'd'), c('3', 'c')]);

    const result = settlePots({
      pots: [
        { amount: 300, eligiblePlayerIds: ['a', 'b', 'c'] },
        { amount: 200, eligiblePlayerIds: ['b', 'c'] },
      ],
      handByPlayer: { a: weak, b: strong, c: medium },
      seatOrder: ['a', 'b', 'c'],
      dealerButtonIndex: 1,
    });

    expect(result.winnings.b).toBe(500);
    expect(result.winnings.a ?? 0).toBe(0);
    expect(result.winnings.c ?? 0).toBe(0);
  });
});



