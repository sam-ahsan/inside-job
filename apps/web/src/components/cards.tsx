import { printedSuit, valueOf } from '@inside-job/engine';
import type { CardId, Suit } from '@inside-job/engine';

/** Each suit has a shape as well as a colour. */
export const SUIT_STYLE: Record<Suit, { icon: string; text: string }> = {
  blue: { icon: '◆', text: 'text-sky-700' },
  green: { icon: '▲', text: 'text-green-700' },
  yellow: { icon: '●', text: 'text-yellow-600' },
  pink: { icon: '♥', text: 'text-pink-600' },
};

export const cardName = (card: CardId) => `${printedSuit(card)} ${valueOf(card)}`;

export function CardFace({ card, className = '' }: { card: CardId; className?: string }) {
  const { icon, text } = SUIT_STYLE[printedSuit(card)];
  return (
    <span className={`flex h-14 w-11 flex-col items-center justify-center rounded border-2 border-slate-400 bg-slate-50 leading-none font-bold ${text} ${className}`}>
      <span aria-hidden className="text-lg">
        {valueOf(card)}
      </span>
      <span aria-hidden>{icon}</span>
      <span className="sr-only">{cardName(card)}</span>
    </span>
  );
}

export function SuitTag({ suit }: { suit: Suit }) {
  const { icon, text } = SUIT_STYLE[suit];
  return (
    <span className={`inline-flex items-center gap-1 rounded bg-slate-50 px-2 py-0.5 font-bold ${text}`}>
      <span aria-hidden>{icon}</span> {suit}
    </span>
  );
}
