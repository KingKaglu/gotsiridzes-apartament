import { RANKS, SUITS } from './poker.js';
export function createDeck() {
    const deck = [];
    for (const suit of SUITS) {
        for (const rank of RANKS) {
            deck.push({ rank, suit });
        }
    }
    return deck;
}
export function shuffleDeck(cards, random = Math.random) {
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
export function cardKey(card) {
    return `${card.rank}${card.suit}`;
}
export function assertValidDeck(cards) {
    if (cards.length !== 52) {
        throw new Error('Deck must have 52 cards');
    }
    const seen = new Set(cards.map(cardKey));
    if (seen.size !== 52) {
        throw new Error('Deck contains duplicate cards');
    }
}
//# sourceMappingURL=cards.js.map