import { motion } from 'motion/react';
import type { GameView, SeatId } from '@inside-job/engine';
import type { PlayerView } from '@inside-job/protocol';
import { useGame } from '../store/game';
import { Intel } from './cards';
import { PixelIcon } from './PixelIcon';
import { Button, Tag } from './ui';

export const ROLE_NAME = { agent: 'Agent', insider: 'Insider' } as const;

export function nameOf(view: PlayerView, seat: SeatId): string {
  return view.you.seat === seat ? 'You' : (view.seats[seat]?.name ?? '?');
}

/** Everyone at the table in turn order, with what is public about them. */
export function Players({ view, game }: { view: PlayerView; game: GameView }) {
  const send = useGame((s) => s.send);
  const { phase } = game;
  const waitsForAll = phase === 'roleReveal' || phase === 'discussion' || phase === 'vote';
  const onTurn = phase === 'missionSelect' || phase === 'playing';
  const away = game.seats.flatMap((s, i) => (!s.isBot && !view.seats[i]?.connected ? [i as SeatId] : []));
  return (
    <div className="space-y-2">
      <ul aria-label="Players" className="mt-1 grid auto-cols-fr grid-flow-col gap-1.5">
        {game.seats.map((s, i) => {
          const seat = i as SeatId;
          const active = onTurn && game.turn === seat;
          const me = view.you.seat === seat;
          return (
            <li
              key={seat}
              aria-current={active || undefined}
              className={`relative flex min-w-0 flex-col items-center gap-1 rounded-[6px] border-2 border-ink px-1 pt-2 pb-1 text-center ${active ? 'bg-table' : 'bg-table-dark/90'}`}
            >
              {active && <motion.span layoutId="turn" aria-hidden className="absolute -inset-[4px] rounded-[8px] border-3 border-lamp" />}
              {onTurn && game.leader === seat && (
                <span className="absolute -top-2.5 z-10 flex">
                  <Tag className="bg-manila text-ink">Leads</Tag>
                </span>
              )}
              <span className={`w-full truncate font-pixel text-sm leading-tight ${me ? 'text-lamp' : ''}`}>
                {me ? (
                  <>
                    You<span className="sr-only"> ({view.seats[seat]?.name})</span>
                  </>
                ) : (
                  view.seats[seat]?.name
                )}
              </span>
              <span className="flex items-center gap-1.5">
                <Intel n={s.intel} of={s.revealed ? undefined : game.revealThreshold} />
                <span className="hidden items-center gap-1 text-paper/75 min-[480px]:inline-flex" title="Cards in hand">
                  <PixelIcon name="cards" size={14} />
                  {s.cardCount}
                </span>
              </span>
              <span className={`-mx-1 flex min-h-5 items-center justify-center gap-0.5 ${s.isBot ? '' : 'flex-wrap'}`}>
                {s.role && <Tag className={s.role === 'insider' ? 'bg-stamp text-paper' : 'bg-suit-blue text-paper'}>{ROLE_NAME[s.role]}</Tag>}
                {s.isBot && (
                  <span title="Bot" className="flex shrink-0">
                    <PixelIcon name="bot" size={s.role ? 12 : 16} />
                    <span className="sr-only">Bot</span>
                  </span>
                )}
                {away.includes(seat) && <Tag className="bg-stamp text-paper">Away</Tag>}
                {waitsForAll && !s.isBot && s.done && <Tag className="bg-success text-paper">{phase === 'vote' ? 'Voted' : 'Ready'}</Tag>}
              </span>
            </li>
          );
        })}
      </ul>
      {away.map((seat) => (
        <div key={seat} className="flex items-center justify-between gap-2 rounded-[6px] border-2 border-ink bg-table-deep/90 px-3 py-1">
          <span>{view.seats[seat]?.name} is away. The game waits for them.</span>
          {view.you.isHost && (
            <Button variant="secondary" className="shrink-0 text-sm" onClick={() => send({ type: 'seatToBot', seat })}>
              Let a bot play
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
