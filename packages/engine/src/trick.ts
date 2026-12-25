import { printedSuit, valueOf } from './cards.js';
import type { CardId, Suit } from './cards.js';
import type { SeatId } from './types.js';

export interface PlayedCard {
  seat: SeatId;
  card: CardId;
  /** An intel token sits on the card, which makes it count as trump. */
  wagered: boolean;
}

/** The suit a card counts as, for winning the trick and for the mission. */
export function effectiveSuit(p: PlayedCard, trump: Suit): Suit {
  return p.wagered ? trump : printedSuit(p.card);
}

/** Index (in play order) of the card that wins the trick. */
export function winningIndex(trick: readonly PlayedCard[], trump: Suit): number {
  const led = printedSuit(trick[0]!.card);
  // Any trump beats any led-suit card; anything else can't win.
  const strength = (p: PlayedCard) => {
    const suit = effectiveSuit(p, trump);
    return suit === trump ? 100 + valueOf(p.card) : suit === led ? valueOf(p.card) : 0;
  };
  let best = 0;
  trick.forEach((p, i) => {
    // `>=`: two trumps can tie on value through wagers, and the later one wins.
    if (strength(p) >= strength(trick[best]!)) best = i;
  });
  return best;
}
