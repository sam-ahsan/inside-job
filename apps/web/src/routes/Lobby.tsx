import { MAX_PLAYERS, MIN_PLAYERS } from '@inside-job/engine';
import type { SeatId } from '@inside-job/engine';
import type { PlayerView } from '@inside-job/protocol';
import { useGame } from '../store/game';
import { ConfigEditor } from '../components/ConfigEditor';
import { ShareCode } from '../components/ShareCode';
import { Button, Panel } from '../components/ui';

export function Lobby({ view }: { view: PlayerView }) {
  const send = useGame((s) => s.send);
  const players = view.seats.filter(Boolean).length;
  return (
    <main className="mx-auto max-w-md space-y-4 p-4">
      <Panel>
        <ShareCode code={view.code} />
      </Panel>
      <Panel>
        <h2 className="mb-3 text-lg font-semibold">
          Players {players}/{MAX_PLAYERS}
        </h2>
        <ol aria-label="Seats" className="space-y-2">
          {view.seats.map((s, i) => (
            <li key={i} className="flex min-h-12 items-center gap-2 rounded border border-slate-700 px-3">
              {s ? (
                <>
                  <span className="min-w-0 flex-1 truncate">
                    {s.name}
                    {view.you.seat === i && ' (you)'}
                  </span>
                  {s.isHost && <span className="text-xs text-amber-400">Host</span>}
                  {!s.connected && <span className="text-xs text-slate-400">{s.isBot ? 'Bot' : 'Away'}</span>}
                  {view.you.isHost && (
                    <span className="flex">
                      <SeatButton label={`Move ${s.name} up`} disabled={i === 0} onClick={() => send({ type: 'lobby.moveSeat', from: i as SeatId, to: (i - 1) as SeatId })}>
                        ↑
                      </SeatButton>
                      <SeatButton label={`Move ${s.name} down`} disabled={i === MAX_PLAYERS - 1} onClick={() => send({ type: 'lobby.moveSeat', from: i as SeatId, to: (i + 1) as SeatId })}>
                        ↓
                      </SeatButton>
                      {view.you.seat !== i && (
                        <SeatButton label={`${s.isBot ? 'Remove' : 'Kick'} ${s.name}`} onClick={() => send({ type: 'lobby.kick', seat: i as SeatId })}>
                          ✕
                        </SeatButton>
                      )}
                    </span>
                  )}
                </>
              ) : (
                <span className="text-slate-500">Empty seat</span>
              )}
            </li>
          ))}
        </ol>
        {view.you.isHost && (
          <Button variant="secondary" className="mt-3 w-full" disabled={players === MAX_PLAYERS} onClick={() => send({ type: 'lobby.addBot' })}>
            Add a bot
          </Button>
        )}
        {view.spectators.length > 0 && <p className="mt-3 text-sm text-slate-400">Watching: {view.spectators.join(', ')}</p>}
      </Panel>
      <Panel>
        <h2 className="mb-3 text-lg font-semibold">Settings</h2>
        <ConfigEditor config={view.config} canEdit={view.you.isHost} />
      </Panel>
      {view.you.isHost ? (
        <Button className="w-full" disabled={players < MIN_PLAYERS} onClick={() => send({ type: 'startGame' })}>
          {players < MIN_PLAYERS ? `Need ${MIN_PLAYERS - players} more to start` : 'Start game'}
        </Button>
      ) : (
        <p className="text-center text-slate-400">Waiting for the host to start…</p>
      )}
    </main>
  );
}

function SeatButton({ label, ...rest }: { label: string; disabled?: boolean; onClick: () => void; children: string }) {
  return <button type="button" aria-label={label} title={label} {...rest} className="grid size-11 place-items-center rounded hover:bg-slate-700 disabled:opacity-30" />;
}
