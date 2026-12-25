import { printedSuit, valueOf } from '@inside-job/engine';
import type { CardId, Suit } from '@inside-job/engine';
import { PixelIcon } from './PixelIcon';

/** Each suit has its own icon as well as a colour. */
export const SUIT_COLOR: Record<Suit, string> = {
  blue: 'text-suit-blue',
  green: 'text-suit-green',
  yellow: 'text-suit-yellow',
  pink: 'text-suit-pink',
};

export const cardName = (card: CardId) => `${printedSuit(card)} ${valueOf(card)}`;

/** A card face. The number and suit sit in the top left corner, which a fanned hand leaves showing. */
export function CardFace({ card, small = false, dimmed = false, className = '' }: { card: CardId; small?: boolean; dimmed?: boolean; className?: string }) {
  const suit = printedSuit(card);
  return (
    <span className={`relative block shrink-0 drop-shadow-[2px_2px_0_var(--color-ink)] ${SUIT_COLOR[suit]} ${className}`}>
      <span className={`pixel-corners block bg-ink p-[2px] ${small ? 'h-[52px] w-[40px]' : 'h-(--card-h) w-(--card-w)'}`}>
        <span className={`pixel-corners relative block h-full bg-paper ${dimmed ? 'brightness-[.55] saturate-50' : ''}`}>
          <span className="absolute top-1 left-1 flex w-5 flex-col items-center">
            <span aria-hidden className={`font-pixel leading-none font-bold ${small ? 'text-lg' : 'text-[22px]'}`}>
              {valueOf(card)}
            </span>
            <PixelIcon name={suit} size={small ? 14 : 16} className="mt-0.5" />
          </span>
          {!small && <PixelIcon name={suit} className="absolute right-1 bottom-1 size-[calc(var(--card-w)*0.42)]" />}
        </span>
      </span>
      <span className="sr-only">{cardName(card)}</span>
    </span>
  );
}

export function SuitTag({ suit }: { suit: Suit }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-[3px] border-2 border-ink bg-paper px-1.5 font-pixel text-base leading-6 font-bold ${SUIT_COLOR[suit]}`}>
      <PixelIcon name={suit} size={16} /> {suit}
    </span>
  );
}

/** Intel tokens, as an icon and a number. */
export function Intel({ n, of }: { n: number; of?: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-lamp" title="Intel">
      <PixelIcon name="intel" size={16} />
      <span className="font-pixel text-base leading-none font-bold">
        {n}
        {of !== undefined && <span className="text-paper/70">/{of}</span>}
      </span>
      <span className="sr-only">intel</span>
    </span>
  );
}
