import { useGame } from '../store/game';

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  const dismiss = useGame((s) => s.dismiss);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-14 z-50 flex flex-col items-center gap-2 px-4" aria-live="polite">
      {toasts.map((t) => (
        <button key={t.id} type="button" onClick={() => dismiss(t.id)} className="hard-shadow pointer-events-auto rounded-[6px] border-2 border-ink bg-paper px-4 py-2 text-base text-ink">
          {t.text}
        </button>
      ))}
    </div>
  );
}
