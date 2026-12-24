import type { ButtonHTMLAttributes, ReactNode } from 'react';

export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' }) {
  const face = variant === 'primary' ? 'bg-amber-400 text-slate-900' : 'bg-slate-700 text-slate-100';
  return (
    <button
      type="button"
      {...props}
      className={`min-h-11 rounded px-4 font-semibold hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 disabled:cursor-not-allowed disabled:opacity-40 ${face} ${className}`}
    />
  );
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded border border-slate-700 bg-slate-800 p-4 ${className}`}>{children}</section>;
}

export const inputClass = 'min-h-11 w-full rounded border border-slate-600 bg-slate-950 px-3 text-lg placeholder:text-slate-500';

export function NicknameField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm">Your nickname</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={16} autoComplete="nickname" className={inputClass} />
    </label>
  );
}
