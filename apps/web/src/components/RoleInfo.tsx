import type { GameView, Role } from '@inside-job/engine';
import { PixelIcon } from './PixelIcon';
import { ROLE_NAME } from './Players';

/** Your role and how you win. Only render this inside HoldToSee. */
export function RoleInfo({ role, game }: { role: Role; game: GameView }) {
  const insider = role === 'insider';
  return (
    <div data-testid="role" className="hard-shadow rounded-[8px] border-2 border-ink bg-paper p-5 text-center text-ink">
      <p className={`font-pixel text-4xl font-bold ${insider ? 'text-stamp' : 'text-suit-blue'}`}>{ROLE_NAME[role]}</p>
      <PixelIcon name={role} size={90} className={`my-3 ${insider ? 'text-stamp' : 'text-suit-blue'}`} />
      {insider ? (
        <>
          <p>Win {game.revealThreshold} intel, or avoid being caught in the final vote.</p>
          <p className="mt-2">You may ignore the led suit. Cards that break suit are marked, only for you.</p>
        </>
      ) : (
        <>
          <p>Complete {game.missionTarget} missions together, or catch the Insider in the final vote.</p>
          <p className="mt-2">You must follow the led suit if you can.</p>
        </>
      )}
    </div>
  );
}
