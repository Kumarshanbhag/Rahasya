'use client';

import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, useEffect, useId, useState } from 'react';

type Tone = 'primary' | 'secondary' | 'danger' | 'privileged';

const TONES: Record<Tone, string> = {
  primary: 'bg-accent text-on-accent',
  secondary: 'border border-surface-edge bg-surface text-foreground',
  danger: 'border border-danger bg-danger-soft text-danger',
  // Amber marks actions that need extra privilege, such as recovery.
  privileged: 'bg-warning text-on-accent',
};

export function Button({
  tone = 'primary',
  busy,
  children,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; busy?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      aria-busy={busy}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 font-[family-name:var(--font-heading)] text-label disabled:opacity-50 ${TONES[tone]} ${className}`}
    >
      {busy ? 'Please wait…' : children}
    </button>
  );
}

export function Field({ label, hint, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="px-1 text-label text-muted">
        {label}
      </label>
      <input {...rest} id={id} className="min-h-12 rounded-input border border-surface-edge bg-surface px-5 text-body text-foreground" />
      {hint && <p className="px-1 text-caption text-muted">{hint}</p>}
    </div>
  );
}

/** The brand orb, drawn in CSS for the console. */
export function Orb({ size = 96 }: { size?: number }) {
  return (
    <div
      aria-hidden
      className="rounded-full shadow-[0_0_40px_var(--color-orb-glow)]"
      style={{ width: size, height: size, background: 'radial-gradient(circle at 35% 30%, #fff 0%, #c9b8ff 30%, #8b6cff 60%, #ff9a6b 100%)' }}
    />
  );
}

export function Heading({ children }: { children: ReactNode }) {
  return <h1 className="font-[family-name:var(--font-heading)] text-title text-foreground">{children}</h1>;
}

/** A dialog over the page; Esc or the backdrop closes it. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 md:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[440px] flex-col gap-4 rounded-t-sheet border border-surface-edge bg-background p-6 md:rounded-card"
      >
        <h2 className="font-[family-name:var(--font-heading)] text-title">{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** Asks why before an action on someone's account; the reason goes in the audit log. */
export function ReasonDialog({
  title,
  action,
  tone = 'primary',
  onConfirm,
  onClose,
}: {
  title: string;
  action: string;
  tone?: Tone;
  onConfirm: (reason: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  async function confirm() {
    if (reason.trim().length < 3) return setError('Say why, in a few words. It goes in the audit log.');
    setBusy(true);
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <Field label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
      {error && (
        <p role="alert" className="text-label text-danger">
          {error}
        </p>
      )}
      <Button tone={tone} busy={busy} onClick={confirm}>
        {action}
      </Button>
      <Button tone="secondary" onClick={onClose}>
        Cancel
      </Button>
    </Dialog>
  );
}

const COUNT_UP_MS = 800;

/** A number that counts up from zero when it first appears; with reduced motion it shows at once. */
function useCountUp(target: number) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return setShown(target);
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / COUNT_UP_MS);
      setShown(Math.round(target * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return shown;
}

/** A summary tile; the number counts up as it appears. */
export function Tile({ label, value, suffix = '', detail }: { label: string; value: number; suffix?: string; detail?: string }) {
  const shown = useCountUp(value);
  return (
    <div className="flex flex-col gap-1 rounded-card border border-surface-edge bg-surface p-4" aria-label={`${label}: ${value}${suffix}`}>
      <span aria-hidden className="font-[family-name:var(--font-heading)] text-page text-foreground">
        {shown}
        {suffix}
      </span>
      <span className="text-label text-muted">{label}</span>
      {detail && <span className="text-caption text-muted">{detail}</span>}
    </div>
  );
}

export function Chip({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'success' | 'warning' | 'danger' | 'accent' }) {
  const look = {
    muted: 'bg-soft text-muted',
    success: 'bg-soft text-success',
    warning: 'bg-soft text-warning',
    danger: 'bg-danger-soft text-danger',
    accent: 'bg-selected text-accent',
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-caption ${look}`}>{children}</span>;
}

/** A row's actions, behind a small button. */
export function Menu({ label, items }: { label: string; items: { label: string; onSelect: () => void; danger?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button aria-label={label} aria-expanded={open} onClick={() => setOpen((o) => !o)} className="size-10 rounded-full text-title text-muted hover:bg-soft">
        ⋯
      </button>
      {open && (
        <ul role="menu" className="absolute right-0 z-20 mt-1 min-w-48 rounded-row border border-surface-edge bg-background p-1 shadow-lg">
          {items.map((item) => (
            <li key={item.label} role="none">
              <button
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
                className={`w-full rounded-row px-3 py-2 text-left text-label hover:bg-soft ${item.danger ? 'text-danger' : 'text-foreground'}`}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <input
      type="search"
      aria-label={label}
      placeholder={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-10 w-full rounded-full border border-surface-edge bg-surface px-4 text-label md:w-64"
    />
  );
}

export const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');
