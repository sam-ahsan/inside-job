import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'danger';

const FACE: Record<Variant, string> = {
  primary: 'bg-lamp text-ink',
  secondary: 'bg-table text-paper',
  danger: 'bg-stamp text-paper',
};

/** A chunky pixel button. Pressing pushes its face down onto the hard shadow. */
export function Button({ variant = 'primary', className = '', faceClass = '', children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; faceClass?: string }) {
  return (
    <button
      type="button"
      {...props}
      className={`group relative min-h-11 rounded-[6px] bg-ink pb-1 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-lamp disabled:cursor-not-allowed ${className}`}
    >
      <span
        className={`flex h-full min-h-10 items-center justify-center rounded-[6px] border-2 border-ink px-4 transition-transform duration-75 group-enabled:group-hover:brightness-110 group-enabled:group-active:translate-y-1 group-disabled:bg-muted group-disabled:text-ink ${FACE[variant]} ${faceClass}`}
      >
        {children}
      </span>
    </button>
  );
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`hard-shadow rounded-[8px] border-2 border-ink bg-table-dark/90 p-4 ${className}`}>{children}</section>;
}

/** A small label. */
export function Tag({ children, className = 'bg-table-deep text-paper' }: { children: ReactNode; className?: string }) {
  return <span className={`shrink-0 rounded-[3px] border-2 border-ink px-1 font-pixel text-xs leading-4 ${className}`}>{children}</span>;
}

export const inputClass =
  'min-h-11 w-full rounded-[6px] border-2 border-ink bg-paper px-3 text-2xl text-ink placeholder:text-ink/45 focus:outline-3 focus:outline-lamp disabled:bg-table-deep disabled:text-paper';

export function NicknameField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block font-pixel text-base">Your nickname</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={16} autoComplete="nickname" className={inputClass} />
    </label>
  );
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="group flex min-h-11 cursor-pointer items-center justify-between gap-3 has-[:disabled]:cursor-default">
      <span>
        <span className="block font-pixel text-base">{label}</span>
        {hint && <span className="block text-paper/75">{hint}</span>}
      </span>
      <span className="relative inline-flex shrink-0 items-center">
        <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-7 w-12 rounded-[4px] border-2 border-ink bg-table-deep peer-checked:bg-lamp peer-focus-visible:outline-3 peer-focus-visible:outline-lamp" />
        <span className="absolute left-1 size-5 rounded-[2px] border-2 border-ink bg-paper transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

/** A modal sheet: from the bottom on a phone, centred on bigger screens. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    // The native dialog traps focus, closes on Escape and hides the page from screen readers.
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className="mx-auto mt-auto mb-0 max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-[12px] border-2 border-ink bg-table-dark p-0 text-paper backdrop:bg-ink/70 sm:my-auto sm:rounded-[12px]"
    >
      <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="hard-text-shadow text-2xl">{title}</h2>
          <button type="button" aria-label="Close" onClick={() => ref.current?.close()} className="grid size-11 place-items-center rounded-[6px] text-2xl hover:bg-paper/10 focus-visible:outline-3 focus-visible:outline-lamp">
            ×
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
