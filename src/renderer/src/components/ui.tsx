import clsx from 'clsx'
import { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'

export const api = window.checkpoint

export function fmtMin(min: number | null | undefined): string {
  if (min === null || min === undefined) return '—'
  const m = Math.max(0, Math.floor(min))
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`
}

export function headerImage(appId: number): string {
  return `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg`
}

/** Re-renders every `ms` so live timers tick. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'warn'
export function Button({ variant = 'primary', className, busy, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button
      {...p}
      disabled={p.disabled || busy}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'primary' && 'bg-accent text-bg hover:brightness-110',
        variant === 'secondary' && 'border border-line bg-panel2 text-ink hover:bg-line',
        variant === 'ghost' && 'text-dim hover:bg-panel2 hover:text-ink',
        variant === 'danger' && 'border border-danger/40 bg-danger/10 text-danger hover:bg-danger/20',
        variant === 'warn' && 'bg-warn text-bg hover:brightness-110',
        className
      )}
    >
      {busy && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx('rounded-2xl border border-line bg-panel p-5', className)}>{children}</div>
}

export function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...p}
      className={clsx(
        'w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink placeholder:text-dim/60 focus:border-accent focus:outline-none',
        p.className
      )}
    />
  )
}

export function Badge({ children, tone = 'dim' }: { children: ReactNode; tone?: 'dim' | 'accent' | 'warn' | 'good' | 'danger' }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold',
        tone === 'dim' && 'bg-panel2 text-dim',
        tone === 'accent' && 'bg-accent/15 text-accent',
        tone === 'warn' && 'bg-warn/15 text-warn',
        tone === 'good' && 'bg-good/15 text-good',
        tone === 'danger' && 'bg-danger/15 text-danger'
      )}
    >
      {children}
    </span>
  )
}

export function Notice({ tone = 'info', title, children, action }: { tone?: 'info' | 'warn' | 'danger'; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div
      className={clsx(
        'flex items-start gap-4 rounded-xl border p-4',
        tone === 'info' && 'border-accent/30 bg-accent/5',
        tone === 'warn' && 'border-warn/30 bg-warn/5',
        tone === 'danger' && 'border-danger/30 bg-danger/5'
      )}
    >
      <div className="flex-1">
        <div className={clsx('text-sm font-semibold', tone === 'info' ? 'text-accent' : tone === 'warn' ? 'text-warn' : 'text-danger')}>{title}</div>
        {children && <div className="mt-1 text-sm text-dim">{children}</div>}
      </div>
      {action}
    </div>
  )
}

export function Ring({ value, size = 220, stroke = 16, tone = 'accent', children }: { value: number; size?: number; stroke?: number; tone?: 'accent' | 'warn' | 'danger'; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  const color = tone === 'accent' ? '#4fd1c5' : tone === 'warn' ? '#f6ad55' : '#f56565'
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#2a323d" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: 'stroke-dashoffset .6s ease, stroke .3s' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <div>
        <div className="text-sm font-medium">{label}</div>
        {hint && <div className="text-xs text-dim">{hint}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={clsx('relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-accent' : 'bg-line')}
      >
        <span className={clsx('absolute top-0.5 h-5 w-5 rounded-full bg-white transition', checked ? 'left-[22px]' : 'left-0.5')} />
      </button>
    </label>
  )
}

/** Minutes input shown as hours + minutes. */
export function MinutesField({ label, hint, value, onChange, max = 1440, allowOff = true }: { label: string; hint?: string; value: number; onChange: (v: number) => void; max?: number; allowOff?: boolean }) {
  const h = Math.floor(value / 60)
  const m = value % 60
  const set = (hh: number, mm: number) => onChange(Math.max(0, Math.min(max, hh * 60 + mm)))
  return (
    <div className="py-2">
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="text-sm font-medium">{label}</div>
          {hint && <div className="text-xs text-dim">{hint}</div>}
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={0}
            value={h}
            onChange={(e) => set(Number(e.target.value) || 0, m)}
            className="w-16 rounded-lg border border-line bg-bg px-2 py-1.5 text-right text-sm focus:border-accent focus:outline-none"
          />
          <span className="text-xs text-dim">h</span>
          <input
            type="number"
            min={0}
            max={59}
            value={m}
            onChange={(e) => set(h, Math.min(59, Number(e.target.value) || 0))}
            className="w-16 rounded-lg border border-line bg-bg px-2 py-1.5 text-right text-sm focus:border-accent focus:outline-none"
          />
          <span className="text-xs text-dim">m</span>
        </div>
      </div>
      {allowOff && value === 0 && <div className="mt-1 text-right text-xs text-dim">0 means no limit</div>}
    </div>
  )
}

export function GameImage({ appId, className }: { appId: number; className?: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <div className={clsx('flex items-center justify-center bg-panel2 text-xs text-dim', className)}>No image</div>
  return <img src={headerImage(appId)} onError={() => setFailed(true)} className={clsx('object-cover', className)} alt="" draggable={false} />
}
