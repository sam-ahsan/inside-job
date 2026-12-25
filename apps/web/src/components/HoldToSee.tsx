import { useState, type ReactNode } from 'react';
import { Button } from './ui';
import { PixelIcon } from './PixelIcon';

/**
 * Shows its children only while pressed, so a secret is safe with people nearby. They appear over
 * the page, clear of the pressing thumb, and nothing on the page moves.
 */
export function HoldToSee({ label, children, onSeen, className = '' }: { label: string; children: ReactNode; onSeen?: () => void; className?: string }) {
  const [held, setHeld] = useState(false);
  const show = () => {
    setHeld(true);
    onSeen?.();
  };
  const hide = () => setHeld(false);
  return (
    <>
      <Button
        variant="secondary"
        className={`touch-none select-none ${className}`}
        onPointerDown={show}
        onPointerUp={hide}
        onPointerLeave={hide}
        onPointerCancel={hide}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && show()}
        onKeyUp={hide}
        onBlur={hide}
      >
        <PixelIcon name="eye" size={20} className="mr-2" />
        {label}
      </Button>
      {held && (
        <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[12dvh] z-50 mx-auto max-w-sm px-5">
          {children}
        </div>
      )}
    </>
  );
}
