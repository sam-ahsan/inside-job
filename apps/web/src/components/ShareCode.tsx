import { useState } from 'react';
import { useGame } from '../store/game';
import { Button, inputClass } from './ui';

/** Room code with a copyable link. Falls back to a selectable field on plain-http LAN. */
export function ShareCode({ code }: { code: string }) {
  const toast = useGame((s) => s.toast);
  const [showLink, setShowLink] = useState(false);
  const url = `${location.origin}/r/${code}`;

  async function copy() {
    try {
      // Undefined outside secure contexts, which lands in the catch.
      await navigator.clipboard.writeText(url);
      toast('Link copied');
    } catch {
      setShowLink(true);
    }
  }

  return (
    <div className="text-center">
      <p className="text-slate-400">Room code</p>
      <p className="font-mono text-4xl tracking-[0.2em] text-amber-400">{code}</p>
      <Button variant="secondary" className="mt-3" onClick={copy}>
        Copy link
      </Button>
      {showLink && <input readOnly autoFocus value={url} aria-label="Room link" onFocus={(e) => e.currentTarget.select()} className={`mt-3 text-center ${inputClass}`} />}
    </div>
  );
}
