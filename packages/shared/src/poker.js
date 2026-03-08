export const RANK_TO_VALUE = {
    '2': 2,
    '3': 3,
    '4': 4,
    '5': 5,
    '6': 6,
    '7': 7,
    '8': 8,
    '9': 9,
    T: 10,
    J: 11,
    Q: 12,
    K: 13,
    A: 14,
};
export const SUITS = ['c', 'd', 'h', 's'];
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
export var HandCategory;
(function (HandCategory) {
    HandCategory[HandCategory["HighCard"] = 1] = "HighCard";
    HandCategory[HandCategory["OnePair"] = 2] = "OnePair";
    HandCategory[HandCategory["TwoPair"] = 3] = "TwoPair";
    HandCategory[HandCategory["ThreeOfAKind"] = 4] = "ThreeOfAKind";
    HandCategory[HandCategory["Straight"] = 5] = "Straight";
    HandCategory[HandCategory["Flush"] = 6] = "Flush";
    HandCategory[HandCategory["FullHouse"] = 7] = "FullHouse";
    HandCategory[HandCategory["FourOfAKind"] = 8] = "FourOfAKind";
    HandCategory[HandCategory["StraightFlush"] = 9] = "StraightFlush";
    HandCategory[HandCategory["RoyalFlush"] = 10] = "RoyalFlush";
})(HandCategory || (HandCategory = {}));
//# sourceMappingURL=poker.js.map