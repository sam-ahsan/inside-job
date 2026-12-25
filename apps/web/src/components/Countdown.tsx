import { useEffect, useState } from 'react';
import type { PlayerView } from '@inside-job/protocol';

/** Time left in the current turn or phase, corrected for this device's clock being off. */
export function Countdown({ view }: { view: PlayerView }) {
  const { deadline, serverNow } = view;
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (deadline === null) return setLeft(null);
    const end = Date.now() + (deadline - serverNow);
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [deadline, serverNow]);
  if (left === null) return null;
  return (
    <span role="timer" className={`font-pixel text-base tabular-nums ${left <= 10 ? 'text-lamp' : ''}`}>
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </span>
  );
}
