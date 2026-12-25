import { useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { CardId } from '@inside-job/engine';
import { fanLayout, fanSize } from '../cards/fanLayout';
import { spring } from '../theme';
import { CardFace } from './cards';

interface Props {
  cards: CardId[];
  legal: CardId[];
  selected: CardId | null;
  /** Cards that would break suit. Marked for the Insider's eyes only. */
  risky: (c: CardId) => boolean;
  onSelect: (c: CardId) => void;
}

/** Your hand, fanned along the bottom of the table. Big hands take two rows. */
export function Hand({ cards, legal, selected, risky, onSelect }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 343, cardW: 56, cardH: 78 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => {
      const css = getComputedStyle(document.documentElement);
      setBox({ width: el.clientWidth, cardW: parseInt(css.getPropertyValue('--card-w')), cardH: parseInt(css.getPropertyValue('--card-h')) });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, []);

  const myTurn = legal.length > 0;
  const size = fanSize(cards.length, box.width, box.cardW, box.cardH);
  return (
    <div ref={ref} role="group" aria-label="Your hand" className="-mt-2">
      <div className="relative mx-auto" style={{ width: size.width, height: size.height }}>
        {cards.map((c, i) => {
          const at = fanLayout(i, cards.length, box.width, box.cardW, box.cardH);
          const playable = legal.includes(c);
          return (
            <motion.button
              key={c}
              type="button"
              aria-pressed={selected === c}
              disabled={!playable}
              onClick={() => onSelect(c)}
              initial={{ x: at.x, y: at.y + 60, opacity: 0 }}
              animate={{ x: at.x, y: at.y - (selected === c ? 14 : 0), rotate: at.rotate, opacity: 1 }}
              transition={{ ...spring.flight, opacity: { duration: 0.15 } }}
              style={{ zIndex: i, transformOrigin: '50% 100%' }}
              className="absolute top-0 left-0 rounded-[4px] focus-visible:outline-3 focus-visible:outline-lamp"
            >
              <CardFace card={c} dimmed={myTurn && !playable} className={selected === c ? 'rounded-[4px] outline-3 outline-lamp' : ''} />
              {risky(c) && (
                <span className="absolute top-1 left-[27px] rounded-[3px] bg-stamp px-1 font-pixel text-sm leading-4 font-bold text-paper">
                  <span aria-hidden>!</span>
                  <span className="sr-only">breaks suit</span>
                </span>
              )}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
