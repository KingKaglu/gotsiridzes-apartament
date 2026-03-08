import { describe, expect, it } from 'vitest';
import { assertValidDeck, createDeck, shuffleDeck } from './cards.js';

describe('cards', () => {
  it('creates a standard 52-card deck with no duplicates', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(52);
    expect(() => assertValidDeck(deck)).not.toThrow();
  });

  it('shuffles with Fisher-Yates result preserving all cards', () => {
    let idx = 0;
    const pseudoRandom = (): number => {
      idx += 1;
      return (idx % 17) / 17;
    };
    const deck = createDeck();
    const shuffled = shuffleDeck(deck, pseudoRandom);
    expect(shuffled).toHaveLength(52);
    expect(() => assertValidDeck(shuffled)).not.toThrow();
    expect(shuffled).not.toEqual(deck);
  });
});


