import { AnimatePresence, motion } from 'motion/react';
import { useGame } from '../store/game';
import { spring } from '../theme';

/** Big text across the table when someone's role comes out. */
export function Announcer() {
  const current = useGame((s) => s.announcement);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[34dvh] z-40 flex justify-center px-4" aria-live="assertive">
      <AnimatePresence>
        {current && (
          <motion.p
            key={current.id}
            initial={{ opacity: 0, scale: 0.4, rotate: -8 }}
            animate={{ opacity: 1, scale: 1, rotate: -3 }}
            exit={{ opacity: 0, scale: 1.2 }}
            transition={spring.bouncy}
            className="hard-shadow rounded-[6px] border-4 border-ink bg-lamp px-5 py-3 text-center font-pixel text-3xl leading-tight font-bold text-ink"
          >
            {current.text}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
