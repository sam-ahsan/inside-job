import { useState, type ReactNode } from 'react';
import { Button } from './ui';

/** Shows its children only while pressed, so a secret is safe with people nearby. */
export function HoldToSee({ label, children, onSeen, className = '' }: { label: string; children: ReactNode; onSeen?: () => void; className?: string }) {
  const [held, setHeld] = useState(false);
  const show = () => {
    setHeld(true);
    onSeen?.();
  };
  const hide = () => setHeld(false);
  return (
    <div className={className}>
      <Button
        variant="secondary"
        className="w-full touch-none select-none"
        onPointerDown={show}
        onPointerUp={hide}
        onPointerLeave={hide}
        onPointerCancel={hide}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && show()}
        onKeyUp={hide}
        onBlur={hide}
      >
        {label}
      </Button>
      {held && <div className="mt-2">{children}</div>}
    </div>
  );
}
