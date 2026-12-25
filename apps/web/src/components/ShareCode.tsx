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
      <div className="flex items-center justify-between gap-3">
        <div className="text-left">
          <p className="text-paper/80">Room code</p>
          <p className="hard-text-shadow font-pixel text-4xl leading-none font-bold tracking-[0.12em] text-lamp">{code}</p>
        </div>
        <Button onClick={copy}>Copy link</Button>
      </div>
      {showLink && <input readOnly autoFocus value={url} aria-label="Room link" onFocus={(e) => e.currentTarget.select()} className={`mt-3 text-center ${inputClass}`} />}
    </div>
  );
}
