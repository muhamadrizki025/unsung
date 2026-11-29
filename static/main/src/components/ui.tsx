import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { HelpEvent } from '../api';

export type Kind = HelpEvent['kind'];

export const KIND_LABEL: Record<Kind, string> = { unblock: 'Unblocked', answer: 'Answered', 'doc-care': 'Cared for docs' };
export const KIND_NOUN: Record<Kind, string> = { unblock: 'unblocks', answer: 'answers', 'doc-care': 'doc fixes' };

let teamOrder: string[] = [];
export function setTeamOrder(teams: string[]): void {
  teamOrder = [...teams].sort();
}
export function teamColor(team?: string): string {
  if (!team) return 'var(--u-team-x)';
  const i = teamOrder.indexOf(team);
  return i < 0 ? 'var(--u-team-x)' : `var(--u-team-${i % 4})`;
}

export const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
export const firstName = (name: string): string => name.split(/\s+/)[0];

export function Avatar({ name, team, size, isNew }: { name: string; team?: string; size?: 'sm' | 'lg'; isNew?: boolean }) {
  return (
    <span className={`u-avatar ${size ?? ''} ${isNew ? 'new' : ''}`} style={{ background: teamColor(team) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function TeamChip({ team }: { team?: string }) {
  if (!team) return null;
  return (
    <span className="u-chip team" style={{ background: teamColor(team) }}>
      {team}
    </span>
  );
}

export function KindIcon({ kind, size = 16 }: { kind: Kind; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  if (kind === 'unblock')
    return (
      <svg {...common}>
        <rect x="2.5" y="7" width="11" height="7" rx="1.6" />
        <path d="M5 7V5a3 3 0 0 1 5.8-1.1" />
      </svg>
    );
  if (kind === 'answer')
    return (
      <svg {...common}>
        <path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z" />
        <path d="M6.3 6.2a1.7 1.7 0 1 1 2.4 1.6c-.4.2-.7.5-.7.9" />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="M4 2.5h5.5L12 5v8.5H4z" />
      <path d="M6.5 9.3l1.3 1.3 2.4-2.6" />
    </svg>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="u-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; disabled?: boolean }) {
  return (
    <label className="u-switch">
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="u-switch-track" aria-hidden="true" />
      <span>{label}</span>
    </label>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('textarea, button, input')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="u-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="u-modal" role="dialog" aria-modal="true" aria-labelledby={id} ref={ref}>
        <h2 className="u-h2" id={id}>
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

export function Toast({ message }: { message?: string }) {
  return (
    <div aria-live="polite" className="sr-only-container">
      {message ? <div className="u-toast" role="status">{message}</div> : null}
    </div>
  );
}

export function Skeleton({ h = 16, w = '100%', style }: { h?: number; w?: number | string; style?: React.CSSProperties }) {
  return <div className="u-skel" style={{ height: h, width: w, ...style }} aria-hidden="true" />;
}

export function ConfidenceDots({ value }: { value: number }) {
  const n = Math.max(1, Math.round(value * 5));
  return (
    <span className="u-conf" role="img" title={`Confidence ${Math.round(value * 100)}%`} aria-label={`Confidence ${Math.round(value * 100)} percent`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <i key={i} className={i < n ? 'on' : ''} />
      ))}
    </span>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: ReactNode; action?: ReactNode }) {
  return (
    <div className="u-empty">
      <svg width="88" height="64" viewBox="0 0 88 64" fill="none" aria-hidden="true">
        <ellipse cx="44" cy="56" rx="30" ry="5" fill="var(--u-glow-soft)" />
        <path d="M44 6 30 50h28z" fill="var(--u-glow)" opacity="0.35" />
        <circle cx="44" cy="8" r="5" fill="var(--u-ink)" />
        <circle cx="30" cy="44" r="7" fill="var(--u-team-0)" />
        <circle cx="58" cy="44" r="7" fill="var(--u-team-1)" />
        <path d="M37 44h14" stroke="var(--u-glow-strong)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="3 4" />
      </svg>
      <h2 className="u-h2">{title}</h2>
      <p className="u-muted" style={{ margin: 0, maxWidth: 460 }}>
        {body}
      </p>
      {action}
    </div>
  );
}

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg className="u-brand-mark" width={size} height={size} viewBox="0 0 34 34" aria-hidden="true">
      <defs>
        <radialGradient id="u-logo-g" cx="50%" cy="20%" r="80%">
          <stop offset="0" stopColor="#3a2f73" />
          <stop offset="1" stopColor="#1d1838" />
        </radialGradient>
        <linearGradient id="u-logo-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffc451" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffc451" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="34" height="34" rx="10" fill="url(#u-logo-g)" />
      <path d="M17 7 9.5 27h15z" fill="url(#u-logo-beam)" />
      <circle cx="17" cy="8.5" r="2.6" fill="#ffc451" />
      <circle cx="10.5" cy="25" r="2.6" fill="#f6f1ff" />
      <circle cx="23.5" cy="25" r="2.6" fill="#f6f1ff" />
      <path d="M13 25h8" stroke="#ffc451" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function relTime(iso: string, now = Date.now()): string {
  const d = (now - Date.parse(iso)) / 86_400_000;
  if (d < 1 / 24) return 'just now';
  if (d < 1) return `${Math.round(d * 24)}h ago`;
  if (d < 2) return 'yesterday';
  if (d < 14) return `${Math.round(d)} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
