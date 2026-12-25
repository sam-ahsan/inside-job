import { useState } from 'react';
import { missionById, printedSuit } from '@inside-job/engine';
import type { CardId, GameView, MissionId, OwnView, SeatId } from '@inside-job/engine';
import type { PlayerView } from '@inside-job/protocol';
import { useGame } from '../store/game';
import { cardName, CardFace, SuitTag } from '../components/cards';
import { Countdown } from '../components/Countdown';
import { HoldToSee } from '../components/HoldToSee';
import { nameOf, Players } from '../components/Players';
import { RoleInfo } from '../components/RoleInfo';
import { Button, Panel } from '../components/ui';
import { GameOver } from './GameOver';

export function Game({ view, game }: { view: PlayerView; game: GameView }) {
  const { you, phase } = game;
  if (phase === 'gameOver') return <GameOver view={view} game={game} />;
  return (
    <main className="mx-auto max-w-md space-y-3 p-3">
      <Score game={game} view={view} />
      <Players view={view} game={game} />
      {(phase === 'missionSelect' || phase === 'playing' || phase === 'trickResult') && <TableCentre view={view} game={game} />}
      {/* Keyed by step, so a half-made choice never carries over into the next turn. */}
      {you ? <YourPart key={view.step} view={view} game={game} you={you} /> : <p className="text-center text-slate-400">You're watching. You'll get a seat after this game if there's room.</p>}
      {you && phase !== 'roleReveal' && (
        <HoldToSee label="Hold to see your role">
          <RoleInfo role={you.role} game={game} />
        </HoldToSee>
      )}
    </main>
  );
}

function Score({ view, game }: { view: PlayerView; game: GameView }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
      <span>
        Missions {game.missionsCompleted}/{game.missionTarget}
      </span>
      <span>{game.maxTricks - game.tricksPlayed} tricks left</span>
      <span>Reveal at {game.revealThreshold} intel</span>
      <Countdown view={view} />
    </div>
  );
}

function MissionText({ id }: { id: MissionId }) {
  const mission = missionById(id);
  return (
    <span className="flex flex-1 items-center justify-between gap-2 text-left">
      <span>{mission.text}</span>
      <span className="flex shrink-0 items-center gap-1 text-xs">
        Trump <SuitTag suit={mission.trump} />
      </span>
    </span>
  );
}

function TableCentre({ view, game }: { view: PlayerView; game: GameView }) {
  const { trickResult: result } = game;
  if (!game.activeMission) {
    return game.leader === view.you.seat ? null : <Panel className="text-center">{nameOf(view, game.leader)} is choosing a mission</Panel>;
  }
  return (
    <Panel className="space-y-3">
      <div aria-label="Mission" role="group" className="font-semibold">
        <MissionText id={game.activeMission} />
      </div>
      <ol aria-label="Trick" className="flex min-h-24 justify-center gap-2">
        {game.trick.map((p, i) => (
          <li key={p.seat} className="flex w-14 flex-col items-center gap-0.5 text-xs">
            <span className="text-slate-400">{i + 1}</span>
            <CardFace card={p.card} className={result?.winner === p.seat ? 'ring-3 ring-amber-400' : ''} />
            <span className="w-full truncate text-center">{nameOf(view, p.seat)}</span>
            {p.wagered && <span className="font-bold text-amber-400">Wager</span>}
          </li>
        ))}
      </ol>
      {result && (
        <p role="status" className="text-center">
          Mission {result.missionSucceeded ? 'succeeded' : 'failed'}. {nameOf(view, result.winner)} won the trick and {result.tokens} intel.
        </p>
      )}
    </Panel>
  );
}

function YourPart({ view, game, you }: { view: PlayerView; game: GameView; you: OwnView }) {
  const act = useGame((s) => s.act);
  const done = game.seats[you.seat]!.done;
  switch (game.phase) {
    case 'roleReveal':
      return <RoleReveal game={game} you={you} done={done} />;
    case 'discussion':
      return (
        <Panel className="space-y-3">
          <h2 className="text-lg font-semibold">Who is the Insider?</h2>
          <p className="text-sm text-slate-300">Talk it over. The vote starts when everyone is ready{view.deadline === null ? '' : ' or time runs out'}.</p>
          <Button className="w-full" disabled={done} onClick={() => act({ type: 'readyToVote' })}>
            {done ? 'Waiting for the others…' : 'Ready to vote'}
          </Button>
        </Panel>
      );
    case 'vote':
      return <Vote view={view} you={you} />;
    default:
      return (
        <>
          {you.missionOffer && (
            <Panel className="space-y-2">
              <h2 className="font-semibold">Choose a mission</h2>
              <p className="text-sm text-slate-400">Don't tell anyone about the one you discard.</p>
              {you.missionOffer.map((id) => (
                <Button key={id} variant="secondary" className="flex w-full items-center py-2" onClick={() => act({ type: 'chooseMission', missionId: id })}>
                  <MissionText id={id} />
                </Button>
              ))}
            </Panel>
          )}
          <Hand game={game} you={you} />
        </>
      );
  }
}

function RoleReveal({ game, you, done }: { game: GameView; you: OwnView; done: boolean }) {
  const act = useGame((s) => s.act);
  const [seen, setSeen] = useState(false);
  return (
    <Panel className="space-y-3">
      <h2 className="text-lg font-semibold">Your secret role</h2>
      <HoldToSee label="Press and hold to see your role" onSeen={() => setSeen(true)}>
        <RoleInfo role={you.role} game={game} />
      </HoldToSee>
      <Button className="w-full" disabled={!seen || done} onClick={() => act({ type: 'ackRole' })}>
        {done ? 'Waiting for the others…' : 'I know my role'}
      </Button>
    </Panel>
  );
}

function Hand({ game, you }: { game: GameView; you: OwnView }) {
  const act = useGame((s) => s.act);
  const [selected, setSelected] = useState<CardId | null>(null);
  const [wager, setWager] = useState(false);
  const myTurn = you.legal.length > 0;
  const led = game.trick[0] && printedSuit(game.trick[0].card);
  const couldFollow = you.hand.some((c) => printedSuit(c) === led);
  /** Only the Insider ever has a legal card that breaks suit. */
  const breaksSuit = (c: CardId) => myTurn && couldFollow && you.legal.includes(c) && printedSuit(c) !== led;

  return (
    <div className="space-y-3">
      <p className="text-center text-sm">{myTurn ? <strong className="text-amber-400">Your turn. Pick a card.</strong> : 'Your hand'}</p>
      <div role="group" aria-label="Your hand" className="flex flex-wrap justify-center gap-1">
        {you.hand.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={selected === c}
            disabled={!you.legal.includes(c)}
            onClick={() => setSelected(selected === c ? null : c)}
            className={`relative rounded ${selected === c ? '-translate-y-1 ring-3 ring-amber-400' : ''} ${myTurn ? 'disabled:opacity-35' : ''}`}
          >
            <CardFace card={c} />
            {breaksSuit(c) && (
              <span className="absolute -top-1 -right-1 rounded-full bg-red-700 px-1 text-xs text-white">
                <span aria-hidden>!</span>
                <span className="sr-only">breaks suit</span>
              </span>
            )}
          </button>
        ))}
      </div>
      {myTurn && (
        <div className="flex items-center gap-3">
          {you.canWager && (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" className="size-5" checked={wager} onChange={(e) => setWager(e.target.checked)} />
              Wager 1 intel
            </label>
          )}
          <Button className="flex-1" disabled={!selected} onClick={() => selected && act({ type: 'playCard', card: selected, wager: wager && you.canWager })}>
            {selected ? `Play ${cardName(selected)}${wager && you.canWager ? ' as trump' : ''}` : 'Play a card'}
          </Button>
        </div>
      )}
    </div>
  );
}

function Vote({ view, you }: { view: PlayerView; you: OwnView }) {
  const act = useGame((s) => s.act);
  const [target, setTarget] = useState<SeatId | null>(null);
  if (you.vote) {
    return <Panel className="text-center">{you.vote.length ? `You voted for ${nameOf(view, you.vote[0]!)}.` : 'You have nobody to vote for.'} Waiting for the others…</Panel>;
  }
  return (
    <Panel className="space-y-3">
      <fieldset className="space-y-2">
        <legend className="mb-2 text-lg font-semibold">Vote for the Insider</legend>
        {you.voteTargets.map((seat) => (
          <label key={seat} className="flex min-h-11 items-center gap-3 rounded border border-slate-600 px-3 has-[:checked]:border-amber-400">
            <input type="radio" name="vote" className="size-5" checked={target === seat} onChange={() => setTarget(seat)} />
            {nameOf(view, seat)}
          </label>
        ))}
      </fieldset>
      <Button className="w-full" disabled={target === null} onClick={() => target !== null && act({ type: 'castVote', targets: [target] })}>
        {target === null ? 'Pick a player' : `Accuse ${nameOf(view, target)}`}
      </Button>
    </Panel>
  );
}
