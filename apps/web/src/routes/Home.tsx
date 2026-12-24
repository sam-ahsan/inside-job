import { useState, type FormEvent } from 'react';
import { ROOM_CODE_RE, sanitizeNickname } from '@inside-job/protocol';
import { ApiError, createRoom } from '../lib/api';
import { navigate } from '../lib/router';
import { storage } from '../lib/storage';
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
        <h1 className="text-4xl font-bold text-amber-400">Inside Job</h1>
        <p className="mt-1 text-slate-300">Win the missions. Find the Insider. 3–5 players.</p>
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
        <p role="alert" className="rounded bg-red-900 px-4 py-3 text-center">
          {error}
        </p>
      )}
    </main>
  );
}
