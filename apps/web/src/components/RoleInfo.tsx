import type { GameView, Role } from '@inside-job/engine';
import { ROLE_NAME } from './Players';

/** Your role and how you win. Only render this inside HoldToSee. */
export function RoleInfo({ role, game }: { role: Role; game: GameView }) {
  return (
    <div data-testid="role" className="rounded bg-slate-950 p-3 text-center">
      <p className="text-xl font-bold text-amber-400">{ROLE_NAME[role]}</p>
      {role === 'insider' ? (
        <p className="mt-1 text-sm">
          Collect {game.revealThreshold} intel by winning tricks, or avoid being caught in the final vote. You may ignore the led suit, but don't get noticed.
        </p>
      ) : (
        <p className="mt-1 text-sm">
          Complete {game.missionTarget} missions together, or catch the Insider in the final vote. You must follow the led suit if you can.
        </p>
      )}
    </div>
  );
}
