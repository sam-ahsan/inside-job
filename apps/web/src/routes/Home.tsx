import { useState, type FormEvent } from 'react';
import { ROOM_CODE_RE, sanitizeNickname } from '@inside-job/protocol';
import { ApiError, createRoom } from '../lib/api';
import { navigate } from '../lib/router';
import { storage } from '../lib/storage';
import { PixelIcon } from '../components/PixelIcon';
import { Button, inputClass, NicknameField, Panel } from '../components/ui';

export function Home() {
  const [nickname, setNickname] = useState(storage.nickname());
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = sanitizeNickname(nickname);

  async function onCreate() {
    if (!name) return setError('Pick a nickname first.');
    setBusy(true);
    setError(null);
    try {
      storage.setNickname(name);
      const room = await createRoom();
      storage.setToken(room.code, room.playerToken);
      navigate(`/r/${room.code}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
      setBusy(false);
    }
  }

  function onJoin(e: FormEvent) {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!name) return setError('Pick a nickname first.');
    if (!ROOM_CODE_RE.test(c)) return setError('Room codes are 5 letters and numbers.');
    storage.setNickname(name);
    navigate(`/r/${c}`);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-4">
      <header className="text-center">
        <PixelIcon name="insider" size={90} className="text-lamp drop-shadow-[4px_4px_0_var(--color-ink)]" />
        <h1 className="mt-2 text-6xl leading-none font-bold text-paper" style={{ textShadow: '4px 4px 0 var(--color-ink)' }}>
          Inside Job
        </h1>
        <p className="mt-3 text-xl text-balance">Win the missions. Find the Insider. 3–5 players.</p>
      </header>
      <Panel className="space-y-4">
        <NicknameField value={nickname} onChange={setNickname} />
        <Button className="w-full" onClick={onCreate} disabled={busy}>
          {busy ? 'Creating…' : 'Create room'}
        </Button>
      </Panel>
      <Panel>
        <form onSubmit={onJoin} className="flex gap-2">
          <input
            aria-label="Room code"
            placeholder="Room code"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={5}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            className={inputClass}
          />
          <Button type="submit" variant="secondary">
            Join
          </Button>
        </form>
      </Panel>
      {error && (
        <p role="alert" className="rounded-[6px] border-2 border-ink bg-stamp px-4 py-3 text-center">
          {error}
        </p>
      )}
    </main>
  );
}
