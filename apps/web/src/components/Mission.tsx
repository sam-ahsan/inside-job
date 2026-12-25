import { motion } from 'motion/react';
import { missionById, missionOutlook } from '@inside-job/engine';
import type { GameView, MissionId, Suit } from '@inside-job/engine';
import type { PlayerView } from '@inside-job/protocol';
import { spring } from '../theme';
import { CardFace, SUIT_COLOR } from './cards';
import { PixelIcon } from './PixelIcon';
import { nameOf } from './Players';

function TrumpBadge({ suit }: { suit: Suit }) {
  return (
    <span className={`flex shrink-0 flex-col items-center rounded-[4px] border-2 border-ink bg-paper px-2 pt-1 ${SUIT_COLOR[suit]}`}>
      <PixelIcon name={suit} size={30} />
      <span className="font-pixel text-sm leading-5 font-bold">
        <span className="sr-only">Trump </span>
        {suit}
      </span>
    </span>
  );
}

/** What a mission asks for, and its trump suit. */
export function MissionText({ id }: { id: MissionId }) {
  const mission = missionById(id);
  return (
    <span className="flex w-full items-center justify-between gap-3 text-left text-ink">
      <span className="font-pixel text-lg leading-tight font-semibold">{mission.text}</span>
      <TrumpBadge suit={mission.trump} />
    </span>
  );
}

/** A manila folder. */
export function Dossier({ tab, children, className = '' }: { tab: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`relative pt-6 text-ink ${className}`}>
      <span className="absolute top-0 left-3 rounded-t-[6px] border-2 border-b-0 border-ink bg-manila-dark px-3 pb-1 font-pixel text-sm leading-6 font-semibold">{tab}</span>
      <div className="hard-shadow relative rounded-[6px] border-2 border-ink bg-manila p-3 short:p-2">{children}</div>
    </section>
  );
}

function Stamp({ ok }: { ok: boolean }) {
  return (
    <motion.span
      aria-hidden
      initial={{ scale: 2.4, opacity: 0, rotate: -4 }}
      animate={{ scale: 1, opacity: 1, rotate: -6 }}
      transition={spring.bouncy}
      className={`pointer-events-none absolute top-1/2 left-1/2 z-20 -mt-6 -ml-28 w-48 rounded-[6px] border-4 bg-manila/90 py-1 text-center font-pixel text-3xl font-bold ${ok ? 'border-success text-success' : 'border-stamp text-stamp'}`}
    >
      {ok ? 'COMPLETE' : 'FAILED'}
    </motion.span>
  );
}

const OUTLOOK = { open: 'Still possible', failed: 'Already failed', complete: 'Already complete' } as const;

/** The middle of the table: the mission, and the cards played for it in order. */
export function MissionTable({ view, game }: { view: PlayerView; game: GameView }) {
  const { trickResult: result, trick } = game;
  const players = game.seats.length;
  if (!game.activeMission) {
    // The leader's own choice of missions is shown by the hand instead.
    if (game.leader === view.you.seat) return null;
    return (
      <Dossier tab={`Trick ${game.tricksPlayed + 1}`}>
        <p className="grid min-h-40 place-items-center px-4 text-center font-pixel text-lg">{nameOf(view, game.leader)} is choosing a mission</p>
      </Dossier>
    );
  }
  const outlook = missionOutlook(missionById(game.activeMission), trick, players);
  return (
    <Dossier tab={`Trick ${result ? game.tricksPlayed : game.tricksPlayed + 1}`}>
      <div role="group" aria-label="Mission" className="relative">
        <MissionText id={game.activeMission} />
        {/* Over the mission, never the cards: this is the last chance to see them. */}
        {result && <Stamp ok={result.missionSucceeded} />}
      </div>
      <div className="relative mt-3 short:mt-1">
        <ol aria-label="Trick" className="flex justify-center gap-1.5">
          {Array.from({ length: players }, (_, i) => {
            const p = trick[i];
            if (!p) {
              return (
                <li key={i} aria-hidden className="flex flex-col items-center">
                  <span className="font-pixel text-sm leading-5 text-ink/60">{i + 1}</span>
                  <span className="block h-(--card-h) w-(--card-w) rounded-[4px] border-2 border-dashed border-manila-dark" />
                </li>
              );
            }
            return (
              <li key={i} className="flex w-(--card-w) flex-col items-center">
                <span className="font-pixel text-sm leading-5">{i + 1}</span>
                {/* Every card lands the same way: nothing may hint that one broke suit. */}
                <motion.span
                  initial={{ y: p.seat === view.you.seat ? 90 : -70, opacity: 0, rotate: 6 }}
                  animate={{ y: 0, opacity: 1, rotate: 0 }}
                  transition={spring.flight}
                  className={`relative rounded-[4px] ${result?.winner === p.seat ? 'outline-4 outline-stamp' : ''}`}
                >
                  <CardFace card={p.card} />
                  {p.wagered && (
                    <span className="absolute -bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-[3px] border-2 border-ink bg-lamp px-0.5 font-pixel text-xs leading-4 font-bold text-ink">
                      <PixelIcon name="intel" size={12} />
                      <span className="sr-only">Wager, counts as </span>trump
                    </span>
                  )}
                </motion.span>
                <span className="mt-1.5 w-full truncate text-center text-base leading-5">{nameOf(view, p.seat)}</span>
              </li>
            );
          })}
        </ol>
      </div>
      <p role="status" className="mt-1 min-h-6 text-center">
        {result ? (
          <>
            <span className="sr-only">Mission {result.missionSucceeded ? 'succeeded' : 'failed'}. </span>
            {nameOf(view, result.winner)} won the trick and {result.tokens} intel.
          </>
        ) : (
          trick.length > 0 && OUTLOOK[outlook]
        )}
      </p>
    </Dossier>
  );
}
