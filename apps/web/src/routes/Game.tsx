import { useState } from 'react';
import { printedSuit } from '@inside-job/engine';
import type { CardId, GameView, OwnView, SeatId } from '@inside-job/engine';
import type { PlayerView } from '@inside-job/protocol';
import { useGame } from '../store/game';
import { cardName } from '../components/cards';
import { Countdown } from '../components/Countdown';
import { Hand } from '../components/Hand';
import { HoldToSee } from '../components/HoldToSee';
import { Dossier, MissionTable, MissionText } from '../components/Mission';
import { nameOf, Players } from '../components/Players';
import { RoleInfo } from '../components/RoleInfo';
import { Button, Panel } from '../components/ui';
import { GameOver } from './GameOver';

export function Game({ view, game }: { view: PlayerView; game: GameView }) {
  const { you, phase } = game;
  if (phase === 'gameOver') return <GameOver view={view} game={game} />;
  const inTrick = phase === 'missionSelect' || phase === 'playing' || phase === 'trickResult';
  return (
    <main className="mx-auto flex min-h-[calc(100dvh-3rem)] max-w-xl flex-col gap-3 px-3 pt-2 short:gap-1.5 short:pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] short:pb-[max(0.25rem,env(safe-area-inset-bottom))]">
      <Progress game={game} view={view} />
      <Players view={view} game={game} />
      <div className="flex flex-1 flex-col justify-center gap-3 short:gap-1.5">
        {inTrick && <MissionTable view={view} game={game} />}
        {inTrick && you?.missionOffer && <MissionChoice offer={you.missionOffer} />}
        {you && phase === 'roleReveal' && <RoleReveal game={game} you={you} />}
        {you && phase === 'discussion' && <Discussion view={view} done={game.seats[you.seat]!.done} />}
        {you && phase === 'vote' && <Vote view={view} you={you} />}
        {!you && <p className="text-center text-paper/80">You're watching. You'll get a seat after this game if there's room.</p>}
      </div>
      {you && inTrick && <Turn step={view.step} game={game} you={you} />}
      {you && !inTrick && phase !== 'roleReveal' && (
        <HoldToSee label="Hold to see your role">
          <RoleInfo role={you.role} game={game} />
        </HoldToSee>
      )}
    </main>
  );
}

function Progress({ view, game }: { view: PlayerView; game: GameView }) {
  const left = game.maxTricks - game.tricksPlayed;
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-2">
        <span className="font-pixel text-base whitespace-nowrap">
          Missions {game.missionsCompleted}/{game.missionTarget}
        </span>
        <span aria-hidden className="flex gap-[3px]">
          {Array.from({ length: game.missionTarget }, (_, i) => (
            <span key={i} className={`h-3.5 w-2 border-2 border-ink ${i < game.missionsCompleted ? 'bg-lamp' : 'bg-table-deep'}`} />
          ))}
        </span>
      </span>
      {game.phase !== 'trickResult' && <Countdown view={view} />}
      <span className="whitespace-nowrap text-paper/80">{left === 1 ? '1 trick left' : `${left} tricks left`}</span>
    </div>
  );
}

function MissionChoice({ offer }: { offer: string[] }) {
  const act = useGame((s) => s.act);
  return (
    <Dossier tab="Choose a mission">
      <div className="space-y-2">
        {offer.map((id) => (
          <Button key={id} className="w-full" faceClass="!bg-paper !px-3 py-2" onClick={() => act({ type: 'chooseMission', missionId: id })}>
            <MissionText id={id} />
          </Button>
        ))}
      </div>
      <p className="mt-2 text-center">The one you don't pick stays secret.</p>
    </Dossier>
  );
}

function RoleReveal({ game, you }: { game: GameView; you: OwnView }) {
  const act = useGame((s) => s.act);
  const [seen, setSeen] = useState(false);
  const { done } = game.seats[you.seat]!;
  return (
    <Dossier tab="Top secret">
      <div className="space-y-4 px-2 py-4 text-center">
        <h2 className="text-2xl font-bold">Your secret role</h2>
        <p>Make sure nobody else can see your screen.</p>
        <HoldToSee label="Press and hold to see it" className="w-full" onSeen={() => setSeen(true)}>
          <RoleInfo role={you.role} game={game} />
        </HoldToSee>
        <Button className="w-full" disabled={!seen || done} onClick={() => act({ type: 'ackRole' })}>
          {done ? 'Waiting for the others…' : 'I know my role'}
        </Button>
      </div>
    </Dossier>
  );
}

function Turn({ step, game, you }: { step: number; game: GameView; you: OwnView }) {
  const act = useGame((s) => s.act);
  // Tied to its step, so a half-made choice never carries over into the next turn.
  const [choice, setChoice] = useState<{ step: number; card: CardId | null; wager: boolean }>({ step, card: null, wager: false });
  const { card: selected, wager } = choice.step === step ? choice : { card: null, wager: false };
  const setSelected = (card: CardId | null) => setChoice({ step, card, wager });
  const setWager = (on: boolean) => setChoice({ step, card: selected, wager: on });
  const myTurn = you.legal.length > 0;
  const led = game.trick[0] && printedSuit(game.trick[0].card);
  const couldFollow = you.hand.some((c) => printedSuit(c) === led);
  /** Only the Insider ever has a legal card that breaks suit. */
  const breaksSuit = (c: CardId) => myTurn && couldFollow && you.legal.includes(c) && printedSuit(c) !== led;
  const wagering = wager && you.canWager;

  return (
    <div>
      {myTurn && <p className="hard-text-shadow text-center font-pixel text-lg text-lamp">Your turn. Pick a card.</p>}
      <Hand cards={you.hand} legal={you.legal} selected={selected} risky={breaksSuit} onSelect={(c) => setSelected(selected === c ? null : c)} />
      <div className="mt-3 flex items-stretch gap-2 short:mt-2">
        <HoldToSee label="Role" className="shrink-0">
          <RoleInfo role={you.role} game={game} />
        </HoldToSee>
        {you.canWager && (
          <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-[6px] border-2 border-ink bg-table-deep px-2 has-[:checked]:bg-lamp has-[:checked]:text-ink has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-lamp">
            <input type="checkbox" className="size-5 accent-ink" checked={wager} onChange={(e) => setWager(e.target.checked)} />
            Wager
            <span className="sr-only"> 1 intel</span>
          </label>
        )}
        <Button className="min-w-0 flex-1" faceClass="!px-2" disabled={!selected} onClick={() => selected && act({ type: 'playCard', card: selected, wager: wagering })}>
          {selected ? `Play ${cardName(selected)}${wagering ? ' as trump' : ''}` : myTurn ? 'Play a card' : you.missionOffer ? 'Choose a mission first' : 'Wait'}
        </Button>
      </div>
    </div>
  );
}

function Discussion({ view, done }: { view: PlayerView; done: boolean }) {
  const act = useGame((s) => s.act);
  return (
    <Panel className="space-y-3 text-center">
      <h2 className="hard-text-shadow text-2xl">Who is the Insider?</h2>
      <p>Talk it over. The vote starts when everyone is ready{view.deadline === null ? '' : ' or time runs out'}.</p>
      <Button className="w-full" disabled={done} onClick={() => act({ type: 'readyToVote' })}>
        {done ? 'Waiting for the others…' : 'Ready to vote'}
      </Button>
    </Panel>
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
        <legend className="hard-text-shadow mb-2 text-2xl">Vote for the Insider</legend>
        {you.voteTargets.map((seat) => (
          <label
            key={seat}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[6px] border-2 border-ink bg-table-deep px-3 font-pixel text-lg has-[:checked]:bg-lamp has-[:checked]:text-ink has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-lamp"
          >
            <input type="radio" name="vote" className="size-5 accent-ink" checked={target === seat} onChange={() => setTarget(seat)} />
            {nameOf(view, seat)}
          </label>
        ))}
      </fieldset>
      <Button variant="danger" className="w-full" disabled={target === null} onClick={() => target !== null && act({ type: 'castVote', targets: [target] })}>
        {target === null ? 'Pick a player' : `Accuse ${nameOf(view, target)}`}
      </Button>
    </Panel>
  );
}
