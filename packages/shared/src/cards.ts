import { RANKS, SUITS } from './poker.js';
import type { Card } from './poker.js';

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit });
    }
  }
  return deck;
}

export function shuffleDeck(cards: Card[], random: () => number = Math.random): Card[] {
  const deck = [...cards];
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const left = deck[i];
    const right = deck[j];
    if (!left || !right) {
      throw new Error('Shuffle index out of bounds');
    }
    deck[i] = right;
    deck[j] = left;
  }
  return deck;
}

export function cardKey(card: Card): string {
  return `${card.rank}${card.suit}`;
}

export function assertValidDeck(cards: Card[]): void {
  if (cards.length !== 52) {
    throw new Error('Deck must have 52 cards');
  }
  const seen = new Set(cards.map(cardKey));
  if (seen.size !== 52) {
    throw new Error('Deck contains duplicate cards');
  }
}

