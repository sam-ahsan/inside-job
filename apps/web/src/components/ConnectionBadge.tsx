import { useGame } from '../store/game';

/** Small connection indicator; text, not just color. */
export function ConnectionBadge() {
  const status = useGame((s) => s.status);
  const failures = useGame((s) => s.failures);
  const text =
    status === 'open' ? 'Connected' : status === 'offline' ? "You're offline" : failures >= 5 ? 'Server busy, retrying…' : status === 'connecting' ? 'Connecting…' : 'Reconnecting…';
  return (
    <span role="status" className="text-xs text-slate-400">
      {text}
    </span>
  );
}
