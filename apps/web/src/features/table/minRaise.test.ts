import { describe, expect, it } from 'vitest';

function minRaiseTo(currentBet: number, minIncrement: number): number {
  return currentBet + minIncrement;
}

describe('table ui math helper', () => {
  it('computes minimum raise target', () => {
    expect(minRaiseTo(40, 20)).toBe(60);
  });
});

