import { motion } from 'motion/react';
import type { EndReason, GameView, SeatId } from '@inside-job/engine';
import type { PlayerView } from '@inside-job/protocol';
import { useGame } from '../store/game';
import { spring } from '../theme';
import { cardName, CardFace, Intel } from '../components/cards';
import { Dossier } from '../components/Mission';
import { PixelIcon } from '../components/PixelIcon';
import { nameOf, ROLE_NAME } from '../components/Players';
import { Button, Panel, Tag } from '../components/ui';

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
    <main className="mx-auto max-w-md space-y-4 px-4 pt-5 pb-8">
      <header className="text-center">
        <motion.h1
          initial={{ scale: 2, opacity: 0, rotate: 0 }}
          animate={{ scale: 1, opacity: 1, rotate: -3 }}
          transition={spring.bouncy}
          className={`mx-auto w-fit rounded-[6px] border-4 border-ink px-4 py-2 text-3xl font-bold text-paper ${agentsWon ? 'bg-suit-blue' : 'bg-stamp'}`}
        >
          {agentsWon ? 'The Agents win' : 'The Insider wins'}
        </motion.h1>
        <p className="mt-3">{why(outcome.reason, agentsWon)}</p>
      </header>
      <Dossier tab="Case file">
        <ul aria-label="Results" className="divide-y-2 divide-manila-dark">
          {game.seats.map((s, i) => {
            const seat = i as SeatId;
            const vote = votes?.[seat];
            return (
              <li key={seat} className="flex items-center gap-3 py-2">
                <PixelIcon name={s.role!} size={36} className={s.role === 'insider' ? 'text-stamp' : 'text-suit-blue'} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-pixel text-lg leading-tight font-semibold">{nameOf(view, seat)}</p>
                  <p className="leading-tight">
                    {ROLE_NAME[s.role!]}
                    {vote && `, ${vote.length ? `voted for ${vote.map((v) => view.seats[v]?.name).join(', ')}` : "didn't vote"}`}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5">
                    <span className="rounded-[3px] bg-ink px-1.5 py-0.5">
                      <Intel n={s.intel} />
                    </span>
                    {outcome.winners.includes(seat) && <Tag className="bg-lamp text-ink">Winner</Tag>}
                  </p>
                </div>
                {/* Only the last cards are of interest; after an early win there are too many to show. */}
                {hands[seat]!.length <= 2 && (
                  <span className="flex gap-1">
                    {hands[seat]!.map((c) => (
                      <CardFace key={c} small card={c} />
                    ))}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </Dossier>
      {hands[0]!.length > 2 && (
        <Panel>
          <details>
            <summary className="min-h-8 cursor-pointer font-pixel text-lg">Cards left in hand</summary>
            {hands.map((hand, i) => (
              <div key={i} className="mt-2">
                <p>{nameOf(view, i as SeatId)}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {hand.map((c) => (
                    <CardFace key={c} small card={c} />
                  ))}
                </div>
              </div>
            ))}
          </details>
        </Panel>
      )}
      <Panel>
        <h2 className="mb-1 text-lg">Broken suits</h2>
        {suitBreaks.length === 0 ? (
          <p className="text-paper/85">The Insider followed suit whenever they could.</p>
        ) : (
          <ul className="space-y-1">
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
        <p className="text-center text-paper/80">Waiting for the host…</p>
      )}
    </main>
  );
}
