import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ROOM_CODE_RE, sanitizeNickname } from '@inside-job/protocol';
import { navigate } from '../lib/router';
import { storage } from '../lib/storage';
import { useGame } from '../store/game';
import type { Fatal } from '../store/game';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { HelpSheet } from '../components/HelpSheet';
import { SettingsSheet } from '../components/SettingsSheet';
import { Button, NicknameField, Panel } from '../components/ui';
import { Game } from './Game';
import { Lobby } from './Lobby';

const FATAL_TEXT: Record<NonNullable<Fatal>, [title: string, body: string]> = {
  notFound: ['Room not found', "This room doesn't exist or has expired. Ask for a new code."],
  kicked: ['You left the room', 'You left or were removed by the host.'],
  expired: ['Room closed', 'This room expired after being idle.'],
  full: ['Room is full', 'All the seats are taken.'],
};

function Centered({ children }: { children: ReactNode }) {
  return <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-4">{children}</main>;
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <Centered>
      <Panel className="text-center">
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-2 text-paper/85">{body}</p>
        <Button className="mt-4 w-full" onClick={() => navigate('/')}>
          Back to home
        </Button>
      </Panel>
    </Centered>
  );
}

export function Room({ code }: { code: string }) {
  // A first-time visitor on a shared link picks a name before taking a seat.
  const [nickname, setNickname] = useState(storage.nickname);
  const [draft, setDraft] = useState('');
  const [sheet, setSheet] = useState<'help' | 'settings' | null>(null);
  const { view, fatal, connect, disconnect, send } = useGame();
  const valid = ROOM_CODE_RE.test(code);

  useEffect(() => {
    if (!valid || !nickname) return;
    connect(code, nickname);
    return disconnect;
  }, [code, valid, nickname, connect, disconnect]);

  if (!valid) return <Message title="That's not a room code" body="Room codes are 5 letters and numbers, like K7QX9." />;

  if (!nickname) {
    const submit = (e: FormEvent) => {
      e.preventDefault();
      const name = sanitizeNickname(draft);
      if (!name) return;
      storage.setNickname(name);
      setNickname(name);
    };
    return (
      <Centered>
        <h1 className="text-center text-2xl font-bold">Join room {code}</h1>
        <Panel>
          <form onSubmit={submit} className="space-y-4">
            <NicknameField value={draft} onChange={setDraft} />
            <Button type="submit" className="w-full" disabled={!sanitizeNickname(draft)}>
              Join
            </Button>
          </form>
        </Panel>
      </Centered>
    );
  }

  if (fatal) return <Message title={FATAL_TEXT[fatal][0]} body={FATAL_TEXT[fatal][1]} />;

  function leave() {
    const playing = !!view?.game && view.you.seat !== null;
    if (!confirm(playing ? 'Leave this game? Open the same link to come back to your seat.' : 'Leave this room?')) return;
    send({ type: 'leave' });
    // The seat in a running game stays yours, so keep the key to it.
    if (!playing) storage.setToken(code, null);
    navigate('/');
  }

  return (
    <div>
      <header className="flex h-12 items-center gap-3 border-b-2 border-ink bg-table-deep/90 pr-1 pl-3">
        <span className="hard-text-shadow font-pixel text-xl font-bold text-lamp">Inside Job</span>
        <ConnectionBadge />
        <span className="flex-1" />
        <Button variant="secondary" className="!min-h-9 text-sm" faceClass="!min-h-8 !px-3" onClick={() => setSheet('help')}>
          Rules
        </Button>
        <Button variant="secondary" className="!min-h-9 text-sm" faceClass="!min-h-8 !px-3" onClick={() => setSheet('settings')}>
          Menu
        </Button>
      </header>
      {sheet === 'help' && <HelpSheet onClose={() => setSheet(null)} />}
      {sheet === 'settings' && <SettingsSheet onClose={() => setSheet(null)} onLeave={leave} />}
      {view?.game ? <Game view={view} game={view.game} /> : view ? <Lobby view={view} /> : <p className="mt-24 text-center text-paper/80">Connecting to room {code}…</p>}
    </div>
  );
}
