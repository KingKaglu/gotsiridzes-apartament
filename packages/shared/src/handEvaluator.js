import { HandCategory, RANK_TO_VALUE } from './poker.js';
function sortDesc(values) {
    return [...values].sort((a, b) => b - a);
}
function requireDefined(value, message) {
    if (value === undefined) {
        throw new Error(message);
    }
    return value;
}
function getStraightHigh(ranks) {
    const unique = [...new Set(ranks)].sort((a, b) => b - a);
    if (unique.length !== 5) {
        return null;
    }
    const highest = requireDefined(unique[0], 'Missing highest straight rank');
    const lowest = requireDefined(unique[4], 'Missing lowest straight rank');
    if (highest - lowest === 4) {
        return highest;
    }
    const wheel = [14, 5, 4, 3, 2];
    if (wheel.every((value, index) => value === unique[index])) {
        return 5;
    }
    return null;
}
export function evaluateFiveCardHand(cards) {
    if (cards.length !== 5) {
        throw new Error('evaluateFiveCardHand requires exactly 5 cards');
    }
    const ranks = cards.map((card) => RANK_TO_VALUE[card.rank]);
    const suits = cards.map((card) => card.suit);
    const firstSuit = requireDefined(suits[0], 'Missing first suit');
    const isFlush = suits.every((suit) => suit === firstSuit);
    const straightHigh = getStraightHigh(ranks);
    const counts = new Map();
    for (const rank of ranks) {
        counts.set(rank, (counts.get(rank) ?? 0) + 1);
    }
    const groups = [...counts.entries()].sort((a, b) => {
        if (b[1] !== a[1]) {
            return b[1] - a[1];
        }
        return b[0] - a[0];
    });
    const g0 = requireDefined(groups[0], 'Missing group0');
    const g1 = requireDefined(groups[1], 'Missing group1');
    if (isFlush && straightHigh !== null) {
        const isRoyal = straightHigh === 14 && sortDesc(ranks).join(',') === '14,13,12,11,10';
        return {
            category: isRoyal ? HandCategory.RoyalFlush : HandCategory.StraightFlush,
            rankVector: [straightHigh],
            cards,
        };
    }
    if (g0[1] === 4) {
        return {
            category: HandCategory.FourOfAKind,
            rankVector: [g0[0], g1[0]],
            cards,
        };
    }
    if (g0[1] === 3 && g1[1] === 2) {
        return {
            category: HandCategory.FullHouse,
            rankVector: [g0[0], g1[0]],
            cards,
        };
    }
    if (isFlush) {
        return {
            category: HandCategory.Flush,
            rankVector: sortDesc(ranks),
            cards,
        };
    }
    if (straightHigh !== null) {
        return {
            category: HandCategory.Straight,
            rankVector: [straightHigh],
            cards,
        };
    }
    if (g0[1] === 3) {
        const kickers = groups.slice(1).map(([rank]) => rank).sort((a, b) => b - a);
        return {
            category: HandCategory.ThreeOfAKind,
            rankVector: [g0[0], ...kickers],
            cards,
        };
    }
    if (g0[1] === 2 && g1[1] === 2) {
        const g2 = requireDefined(groups[2], 'Missing group2 for two pair');
        const pairRanks = [g0[0], g1[0]].sort((a, b) => b - a);
        return {
            category: HandCategory.TwoPair,
            rankVector: [...pairRanks, g2[0]],
            cards,
        };
    }
    if (g0[1] === 2) {
        const kickers = groups.slice(1).map(([rank]) => rank).sort((a, b) => b - a);
        return {
            category: HandCategory.OnePair,
            rankVector: [g0[0], ...kickers],
            cards,
        };
    }
    return {
        category: HandCategory.HighCard,
        rankVector: sortDesc(ranks),
        cards,
    };
}
function combinations(arr, size) {
    const out = [];
    const current = [];
    const visit = (start) => {
        if (current.length === size) {
            out.push([...current]);
            return;
        }
        for (let i = start; i <= arr.length - (size - current.length); i += 1) {
            const value = arr[i];
            if (value === undefined) {
                continue;
            }
            current.push(value);
            visit(i + 1);
            current.pop();
        }
    };
    visit(0);
    return out;
}
export function compareHands(a, b) {
    if (a.category !== b.category) {
        return a.category > b.category ? 1 : -1;
    }
    const length = Math.max(a.rankVector.length, b.rankVector.length);
    for (let i = 0; i < length; i += 1) {
        const left = a.rankVector[i] ?? 0;
        const right = b.rankVector[i] ?? 0;
        if (left !== right) {
            return left > right ? 1 : -1;
        }
    }
    return 0;
}
export function evaluateBestHand(cards) {
    if (cards.length < 5 || cards.length > 7) {
        throw new Error('evaluateBestHand requires 5-7 cards');
    }
    const combos = cards.length === 5 ? [cards] : combinations(cards, 5);
    const first = requireDefined(combos[0], 'No combinations generated');
    let best = evaluateFiveCardHand(first);
    for (let i = 1; i < combos.length; i += 1) {
        const combo = combos[i];
        if (!combo) {
            continue;
        }
        const candidate = evaluateFiveCardHand(combo);
        if (compareHands(candidate, best) > 0) {
            best = candidate;
        }
    }
    return best;
}
//# sourceMappingURL=handEvaluator.js.map