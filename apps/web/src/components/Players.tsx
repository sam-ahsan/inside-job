import type { GameView, SeatId } from '@inside-job/engine';
import type { PlayerView } from '@inside-job/protocol';
import { useGame } from '../store/game';
import { Button } from './ui';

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
  return (
    <ul aria-label="Players" className="space-y-1">
      {game.seats.map((s, i) => {
        const seat = i as SeatId;
        const room = view.seats[seat];
        const active = onTurn && game.turn === seat;
        const away = !room?.connected && !s.isBot;
        return (
          <li key={seat} aria-current={active || undefined} className={`flex min-h-9 flex-wrap items-center gap-x-2 rounded border px-2 text-sm ${active ? 'border-amber-400' : 'border-slate-700'}`}>
            <span className="min-w-0 flex-1 truncate">
              {active && <span aria-hidden>▶ </span>}
              {room?.name}
              {view.you.seat === seat && ' (you)'}
            </span>
            {onTurn && game.leader === seat && <span className="text-xs text-slate-400">Leads</span>}
            {s.role && phase !== 'gameOver' && <span className="text-xs font-bold text-amber-400">{ROLE_NAME[s.role]}</span>}
            {s.isBot && <span className="text-xs text-slate-400">Bot</span>}
            {away && <span className="text-xs text-red-300">Away</span>}
            {waitsForAll && !s.isBot && <span className="text-xs text-slate-400">{s.done ? (phase === 'vote' ? 'Voted' : 'Ready') : '…'}</span>}
            <span title="Intel">{s.intel} intel</span>
            <span className="text-xs text-slate-400">{s.cardCount} cards</span>
            {away && view.you.isHost && phase !== 'gameOver' && (
              <Button variant="secondary" className="my-1 text-xs" onClick={() => send({ type: 'seatToBot', seat })}>
                Let a bot play
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
