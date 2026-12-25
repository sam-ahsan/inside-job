import type { EndReason, GameView, SeatId } from '@inside-job/engine';
import type { PlayerView } from '@inside-job/protocol';
import { useGame } from '../store/game';
import { cardName, CardFace } from '../components/cards';
import { nameOf, ROLE_NAME } from '../components/Players';
import { Button, Panel } from '../components/ui';

function why(reason: EndReason, agentsWon: boolean): string {
  if (reason === 'intel') return 'The Insider collected enough intel.';
  if (reason === 'missions') return 'The Agents completed enough missions.';
  return agentsWon ? 'The vote caught the Insider.' : 'The vote missed the Insider.';
}

export function GameOver({ view, game }: { view: PlayerView; game: GameView }) {
  const send = useGame((s) => s.send);
  const { outcome, votes, hands, suitBreaks } = game.gameOver!;
  const agentsWon = outcome.side === 'agents';
  return (
    <main className="mx-auto max-w-md space-y-4 p-4">
      <header className="text-center">
        <h1 className="text-3xl font-bold text-amber-400">{agentsWon ? 'The Agents win' : 'The Insider wins'}</h1>
        <p className="mt-1 text-slate-300">{why(outcome.reason, agentsWon)}</p>
      </header>
      <Panel>
        <ul aria-label="Results" className="space-y-3">
          {game.seats.map((s, i) => {
            const seat = i as SeatId;
            const vote = votes?.[seat];
            return (
              <li key={seat}>
                <p className="flex justify-between gap-2">
                  <span className="truncate font-semibold">{nameOf(view, seat)}</span>
                  <span>
                    {ROLE_NAME[s.role!]}
                    {outcome.winners.includes(seat) && <strong className="text-amber-400"> · Winner</strong>}
                  </span>
                </p>
                <p className="text-sm text-slate-400">
                  {s.intel} intel
                  {vote && ` · ${vote.length ? `voted for ${vote.map((v) => view.seats[v]?.name).join(', ')}` : "didn't vote"}`}
                </p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {hands[seat]!.map((c) => (
                    <CardFace key={c} card={c} />
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>
      <Panel>
        <h2 className="mb-2 text-lg font-semibold">Caught breaking suit</h2>
        {suitBreaks.length === 0 ? (
          <p className="text-slate-300">The Insider followed suit whenever they could.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {suitBreaks.map((b) => (
              <li key={b.trick}>
                Trick {b.trick}: {nameOf(view, b.seat)} played {cardName(b.card)} when {b.led} was led.
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {view.you.isHost ? (
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => send({ type: 'startGame' })}>
            Rematch
          </Button>
          <Button variant="secondary" className="flex-1" onClick={() => send({ type: 'backToLobby' })}>
            Back to lobby
          </Button>
        </div>
      ) : (
        <p className="text-center text-slate-400">Waiting for the host…</p>
      )}
    </main>
  );
}
