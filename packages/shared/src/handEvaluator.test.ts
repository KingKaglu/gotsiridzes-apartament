import { describe, expect, it } from 'vitest';
import { compareHands, evaluateBestHand } from './handEvaluator.js';
import { HandCategory } from './poker.js';
import type { Card } from './poker.js';

function c(rank: Card['rank'], suit: Card['suit']): Card {
  return { rank, suit };
}

describe('hand evaluator', () => {
  it('detects royal flush', () => {
    const hand = evaluateBestHand([c('A', 's'), c('K', 's'), c('Q', 's'), c('J', 's'), c('T', 's'), c('2', 'd'), c('3', 'c')]);
    expect(hand.category).toBe(HandCategory.RoyalFlush);
  });

  it('handles wheel straight A-2-3-4-5', () => {
    const hand = evaluateBestHand([c('A', 'c'), c('2', 'd'), c('3', 'h'), c('4', 's'), c('5', 'c'), c('K', 'd'), c('Q', 'h')]);
    expect(hand.category).toBe(HandCategory.Straight);
    expect(hand.rankVector[0]).toBe(5);
  });

  it('uses kickers correctly for pair hands', () => {
    const first = evaluateBestHand([c('A', 'c'), c('A', 'd'), c('K', 's'), c('J', 'h'), c('9', 'd'), c('3', 'c'), c('2', 'h')]);
    const second = evaluateBestHand([c('A', 's'), c('A', 'h'), c('Q', 'd'), c('J', 's'), c('9', 'c'), c('3', 'd'), c('2', 'c')]);
    expect(compareHands(first, second)).toBe(1);
  });

  it('prefers full house over flush', () => {
    const fullHouse = evaluateBestHand([c('K', 'c'), c('K', 'd'), c('K', 's'), c('9', 'h'), c('9', 'd'), c('2', 'c'), c('3', 'h')]);
    const flush = evaluateBestHand([c('A', 'h'), c('K', 'h'), c('9', 'h'), c('6', 'h'), c('2', 'h'), c('Q', 'd'), c('J', 's')]);
    expect(compareHands(fullHouse, flush)).toBe(1);
  });

  it('ties exactly equal straights', () => {
    const a = evaluateBestHand([c('9', 'c'), c('8', 'd'), c('7', 'h'), c('6', 's'), c('5', 'c'), c('2', 'd'), c('A', 'h')]);
    const b = evaluateBestHand([c('9', 's'), c('8', 'h'), c('7', 'd'), c('6', 'c'), c('5', 'h'), c('3', 'd'), c('K', 's')]);
    expect(compareHands(a, b)).toBe(0);
  });

  it('evaluates deterministic best hand from seven cards', () => {
    const cards = [c('A', 's'), c('K', 's'), c('Q', 's'), c('J', 's'), c('9', 's'), c('2', 'c'), c('3', 'd')];
    const first = evaluateBestHand(cards);
    const second = evaluateBestHand(cards);
    expect(first).toEqual(second);
    expect(first.category).toBe(HandCategory.Flush);
  });

  it('handles two pair with correct kicker', () => {
    const better = evaluateBestHand([c('K', 'c'), c('K', 'd'), c('Q', 's'), c('Q', 'h'), c('A', 'd'), c('2', 'c'), c('3', 'h')]);
    const worse = evaluateBestHand([c('K', 's'), c('K', 'h'), c('Q', 'd'), c('Q', 'c'), c('J', 'd'), c('2', 'd'), c('3', 'c')]);
    expect(compareHands(better, worse)).toBe(1);
  });
});



