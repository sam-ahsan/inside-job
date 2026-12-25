import { useGame } from '../store/game';

/** Says so when the connection is down; just a small light otherwise. */
export function ConnectionBadge() {
  const status = useGame((s) => s.status);
  const failures = useGame((s) => s.failures);
  if (status === 'open') {
    return (
      <span role="status" className="size-2.5 rounded-[2px] bg-success" title="Connected">
        <span className="sr-only">Connected</span>
      </span>
    );
  }
  const text = status === 'offline' ? "You're offline" : failures >= 5 ? 'Server busy, retrying…' : status === 'connecting' ? 'Connecting…' : 'Reconnecting…';
  return (
    <span role="status" className="text-lamp">
      {text}
    </span>
  );
}
