import type { GameConfig } from '@inside-job/engine';
import { useGame } from '../store/game';
import { inputClass } from './ui';

const DISCUSSION = [60, 120, 180, 300, 600, null];
const TURN = [null, 30, 60, 90] as const;

/** Game settings: the host edits, everyone else sees them. */
export function ConfigEditor({ config, canEdit }: { config: GameConfig; canEdit: boolean }) {
  const send = useGame((s) => s.send);
  const set = (change: Partial<GameConfig>) => send({ type: 'lobby.setConfig', config: { ...config, ...change } });
  const parse = (v: string) => (v === '' ? null : Number(v));
  return (
    <fieldset disabled={!canEdit} className="space-y-3">
      <label className="flex min-h-11 items-center justify-between gap-3">
        <span>
          Wagering
          <span className="block text-sm text-slate-400">Turn off for a first game.</span>
        </span>
        <input type="checkbox" className="size-6" checked={config.wagering} onChange={(e) => set({ wagering: e.target.checked })} />
      </label>
      <label className="flex items-center justify-between gap-3">
        Final discussion
        <select className={`max-w-36 ${inputClass}`} value={config.discussionSec ?? ''} onChange={(e) => set({ discussionSec: parse(e.target.value) })}>
          {DISCUSSION.map((s) => (
            <option key={s} value={s ?? ''}>
              {s === null ? 'No limit' : `${s / 60} min`}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center justify-between gap-3">
        Turn timer
        <select className={`max-w-36 ${inputClass}`} value={config.turnTimerSec ?? ''} onChange={(e) => set({ turnTimerSec: parse(e.target.value) as GameConfig['turnTimerSec'] })}>
          {TURN.map((s) => (
            <option key={s} value={s ?? ''}>
              {s === null ? 'Off' : `${s} sec`}
            </option>
          ))}
        </select>
      </label>
    </fieldset>
  );
}
