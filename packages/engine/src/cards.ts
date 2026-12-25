export const SUITS = ['blue', 'green', 'yellow', 'pink'] as const;
export type Suit = (typeof SUITS)[number];
export type Value = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;
export type CardId = `${'B' | 'G' | 'Y' | 'P'}${Value}`; // e.g. "Y7" = yellow 7

const BY_LETTER: Record<string, Suit> = { B: 'blue', G: 'green', Y: 'yellow', P: 'pink' };

/** All 52 cards, by suit then value. */
export const DECK: readonly CardId[] = Object.keys(BY_LETTER).flatMap((l) => Array.from({ length: 13 }, (_, i) => `${l}${i + 1}` as CardId));

/** The suit printed on the card. A wager doesn't change it. */
export const printedSuit = (card: CardId): Suit => BY_LETTER[card[0]!]!;
export const valueOf = (card: CardId): number => Number(card.slice(1));
export const isCard = (s: string): s is CardId => (DECK as readonly string[]).includes(s);

export const sortCards = (cards: readonly CardId[]): CardId[] => [...cards].sort((a, b) => DECK.indexOf(a) - DECK.indexOf(b));
