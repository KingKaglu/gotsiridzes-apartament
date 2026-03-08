import { describe, expect, it } from 'vitest';
import { compareHands, evaluateBestHand } from './handEvaluator.js';
import { HandCategory } from './poker.js';
import type { Card } from './poker.js';

function c(rank: Card['rank'], suit: Card['suit']): Card {
  return { rank, suit };
}

describe('hand evaluator regression matrix', () => {
  it('identifies all standard ranking categories', () => {
    expect(evaluateBestHand([c('A', 's'), c('K', 's'), c('Q', 's'), c('J', 's'), c('T', 's'), c('2', 'd'), c('3', 'c')]).category).toBe(HandCategory.RoyalFlush);
    expect(evaluateBestHand([c('9', 'h'), c('8', 'h'), c('7', 'h'), c('6', 'h'), c('5', 'h'), c('2', 'c'), c('3', 'd')]).category).toBe(HandCategory.StraightFlush);
    expect(evaluateBestHand([c('A', 's'), c('A', 'h'), c('A', 'd'), c('A', 'c'), c('K', 'd'), c('2', 'h'), c('3', 's')]).category).toBe(HandCategory.FourOfAKind);
    expect(evaluateBestHand([c('Q', 's'), c('Q', 'h'), c('Q', 'd'), c('T', 'c'), c('T', 'h'), c('2', 'd'), c('4', 's')]).category).toBe(HandCategory.FullHouse);
    expect(evaluateBestHand([c('A', 'd'), c('J', 'd'), c('8', 'd'), c('6', 'd'), c('2', 'd'), c('K', 'h'), c('Q', 's')]).category).toBe(HandCategory.Flush);
    expect(evaluateBestHand([c('T', 's'), c('9', 'h'), c('8', 'd'), c('7', 'c'), c('6', 's'), c('2', 'h'), c('3', 'd')]).category).toBe(HandCategory.Straight);
    expect(evaluateBestHand([c('J', 's'), c('J', 'h'), c('J', 'd'), c('9', 'c'), c('7', 's'), c('2', 'h'), c('3', 'd')]).category).toBe(HandCategory.ThreeOfAKind);
    expect(evaluateBestHand([c('K', 's'), c('K', 'h'), c('9', 'd'), c('9', 'c'), c('A', 's'), c('2', 'h'), c('3', 'd')]).category).toBe(HandCategory.TwoPair);
    expect(evaluateBestHand([c('A', 's'), c('A', 'h'), c('Q', 'd'), c('9', 'c'), c('7', 's'), c('2', 'h'), c('3', 'd')]).category).toBe(HandCategory.OnePair);
    expect(evaluateBestHand([c('A', 's'), c('K', 'h'), c('Q', 'd'), c('9', 'c'), c('7', 's'), c('2', 'h'), c('3', 'd')]).category).toBe(HandCategory.HighCard);
  });

  it('compares full houses by trips then pair', () => {
    const queensFull = evaluateBestHand([c('Q', 's'), c('Q', 'h'), c('Q', 'd'), c('9', 'c'), c('9', 'h'), c('2', 'd'), c('3', 's')]);
    const jacksFull = evaluateBestHand([c('J', 's'), c('J', 'h'), c('J', 'd'), c('A', 'c'), c('A', 'h'), c('2', 'c'), c('3', 'd')]);
    expect(compareHands(queensFull, jacksFull)).toBe(1);
  });

  it('compares full houses with equal trips by pair rank', () => {
    const tensOverAces = evaluateBestHand([c('T', 's'), c('T', 'h'), c('T', 'd'), c('A', 'c'), c('A', 'h'), c('2', 'd'), c('3', 's')]);
    const tensOverKings = evaluateBestHand([c('T', 'c'), c('T', 'd'), c('T', 'h'), c('K', 's'), c('K', 'd'), c('2', 'c'), c('3', 'd')]);
    expect(compareHands(tensOverAces, tensOverKings)).toBe(1);
  });

  it('compares flushes by highest cards', () => {
    const aceHighFlush = evaluateBestHand([c('A', 'h'), c('J', 'h'), c('9', 'h'), c('7', 'h'), c('3', 'h'), c('2', 'c'), c('4', 'd')]);
    const kingHighFlush = evaluateBestHand([c('K', 'h'), c('Q', 'h'), c('9', 'h'), c('7', 'h'), c('3', 'h'), c('2', 'd'), c('4', 'c')]);
    expect(compareHands(aceHighFlush, kingHighFlush)).toBe(1);
  });

  it('compares flushes through deep kickers', () => {
    const better = evaluateBestHand([c('A', 'h'), c('Q', 'h'), c('9', 'h'), c('6', 'h'), c('4', 'h'), c('2', 'c'), c('3', 'd')]);
    const worse = evaluateBestHand([c('A', 'd'), c('Q', 'd'), c('9', 'd'), c('6', 'd'), c('3', 'd'), c('2', 'h'), c('4', 'c')]);
    expect(compareHands(better, worse)).toBe(1);
  });

  it('handles straight wheel vs higher straight correctly', () => {
    const wheel = evaluateBestHand([c('A', 'c'), c('2', 'd'), c('3', 'h'), c('4', 's'), c('5', 'c'), c('K', 'd'), c('Q', 'h')]);
    const sixHigh = evaluateBestHand([c('6', 'c'), c('5', 'd'), c('4', 'h'), c('3', 's'), c('2', 'c'), c('K', 'h'), c('Q', 'd')]);
    expect(wheel.rankVector[0]).toBe(5);
    expect(compareHands(sixHigh, wheel)).toBe(1);
  });

  it('uses kickers for same pair hands', () => {
    const aceKicker = evaluateBestHand([c('K', 's'), c('K', 'h'), c('A', 'd'), c('9', 'c'), c('7', 's'), c('2', 'h'), c('3', 'd')]);
    const queenKicker = evaluateBestHand([c('K', 'd'), c('K', 'c'), c('Q', 's'), c('9', 'h'), c('7', 'd'), c('2', 'c'), c('3', 'h')]);
    expect(compareHands(aceKicker, queenKicker)).toBe(1);
  });

  it('ties board-only hands and split-equivalent outcomes', () => {
    const p1 = evaluateBestHand([c('A', 's'), c('K', 'h'), c('Q', 'd'), c('J', 'c'), c('T', 's'), c('2', 'h'), c('3', 'd')]);
    const p2 = evaluateBestHand([c('A', 'd'), c('K', 'c'), c('Q', 'h'), c('J', 's'), c('T', 'd'), c('4', 'h'), c('5', 'c')]);
    expect(compareHands(p1, p2)).toBe(0);
  });
});
