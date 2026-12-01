import clsx from 'clsx'
import { CalendarPlus } from 'lucide-react'
import { createPortal } from 'react-dom'
import type { CustomGame, Plan, PlanWhen } from '@shared/types'
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'

export const api = window.checkpoint

export function fmtMin(min: number | null | undefined): string {
  if (min === null || min === undefined) return '—'
  const m = Math.max(0, Math.floor(min))
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`
}

/** "1:05" style clock from minutes. */
export function fmtClock(min: number): string {
  const m = Math.max(0, Math.floor(min))
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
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

// ---------- Game art ----------
const CDN = 'https://cdn.akamai.steamstatic.com/steam/apps'
const ART: Record<'header' | 'capsule' | 'hero', string[]> = {
  header: ['header.jpg'],
  capsule: ['library_600x900.jpg', 'header.jpg'],
  hero: ['library_hero.jpg', 'header.jpg']
}

// Cover art for games the user added (negative IDs): id -> art version, or null for none.
const customArt = new Map<number, { version: number | null; name: string }>()
export function setCustomArt(list: CustomGame[]): void {
  customArt.clear()
  for (const g of list) customArt.set(g.id, { version: g.artVersion, name: g.name })
}

/** A generated title card for games without art: a gradient picked from the name, plus its initials. */
function TitleCard({ appId, kind, className, children }: { appId: number; kind: 'header' | 'capsule' | 'hero'; className?: string; children?: ReactNode }) {
  const name = customArt.get(appId)?.name ?? 'Game'
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const hues = [[262, 300], [200, 262], [320, 350], [160, 210], [20, 330]][h % 5]
  const words = name.split(/\s+/).filter((w) => w && !/^(of|the|a|an|and|&|-|:)$/i.test(w))
  const initials = words.slice(0, 2).map((w) => w[0]).join('').toUpperCase()
  return (
    <div
      className={clsx('overflow-hidden', !/\babsolute\b/.test(className ?? '') && 'relative', className)}
      style={{ background: `linear-gradient(135deg, hsl(${hues[0]} 55% 22%), hsl(${hues[1]} 60% 12%))` }}
    >
      <div className="stripes absolute inset-0 opacity-60" />
      <div className={clsx('absolute inset-0 flex items-center justify-center font-display font-bold text-white/85', kind === 'capsule' ? 'pb-16 text-6xl' : 'text-4xl')}>{initials}</div>
      {children}
    </div>
  )
}

/** Steam art with a fallback chain (not every game has every image type). */
export function GameArt({ appId, kind = 'header', className, children }: { appId: number; kind?: 'header' | 'capsule' | 'hero'; className?: string; children?: ReactNode }) {
  if (appId < 0) return <CustomArt appId={appId} kind={kind} className={className}>{children}</CustomArt>
  return <SteamArt appId={appId} kind={kind} className={className}>{children}</SteamArt>
}

function CustomArt({ appId, kind, className, children }: { appId: number; kind: 'header' | 'capsule' | 'hero'; className?: string; children?: ReactNode }) {
  const [failed, setFailed] = useState(false)
  const v = customArt.get(appId)?.version ?? null
  useEffect(() => setFailed(false), [appId, v])
  if (v === null || failed) return <TitleCard appId={appId} kind={kind} className={className}>{children}</TitleCard>
  return (
    <div className={clsx('overflow-hidden bg-raise', !/\babsolute\b/.test(className ?? '') && 'relative', className)}>
      <img src={`cp-art://game/${appId}?v=${v}`} onError={() => setFailed(true)} className="absolute inset-0 h-full w-full object-cover" alt="" draggable={false} />
      {children}
    </div>
  )
}

function SteamArt({ appId, kind = 'header', className, children }: { appId: number; kind?: 'header' | 'capsule' | 'hero'; className?: string; children?: ReactNode }) {
  const [step, setStep] = useState(0)
  useEffect(() => setStep(0), [appId, kind])
  const files = ART[kind]
  const failed = step >= files.length
  return (
    // Callers that pass `absolute` position it themselves; otherwise it's a positioned box.
    <div className={clsx('overflow-hidden bg-raise', !/\babsolute\b/.test(className ?? '') && 'relative', className)}>
      {failed ? (
        <div className="stripes absolute inset-0 flex items-center justify-center">
          <span className="label text-faint">No art</span>
        </div>
      ) : (
        <img
          key={files[step]}
          src={`${CDN}/${appId}/${files[step]}`}
          onError={() => setStep((s) => s + 1)}
          className={clsx('absolute inset-0 h-full w-full object-cover', kind === 'capsule' && step > 0 && 'scale-[1.9] blur-[1px]')}
          alt=""
          draggable={false}
        />
      )}
      {children}
    </div>
  )
}

// ---------- Buttons ----------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'plasma'
export function Button({
  variant = 'primary',
  size = 'md',
  className,
  busy,
  children,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; busy?: boolean }) {
  return (
    <button
      {...p}
      disabled={p.disabled || busy}
      className={clsx(
        'cut-sm inline-flex items-center justify-center gap-2 font-display font-semibold uppercase tracking-wider transition duration-150 focus:outline-none focus-visible:brightness-125 disabled:cursor-not-allowed disabled:opacity-40',
        size === 'sm' && 'px-3 py-1.5 text-[11px]',
        size === 'md' && 'px-4 py-2 text-xs',
        size === 'lg' && 'px-6 py-3 text-sm',
        variant === 'primary' && 'bg-volt text-void hover:brightness-110 active:translate-y-px',
        variant === 'plasma' && 'bg-plasma text-void hover:brightness-110 active:translate-y-px',
        variant === 'secondary' && 'bg-raise text-ink hover:bg-edge',
        variant === 'ghost' && 'text-mute hover:bg-raise hover:text-ink',
        variant === 'danger' && 'bg-hot/15 text-hot hover:bg-hot/25',
        className
      )}
    >
      {busy && <span className="h-3 w-3 animate-spin border-2 border-current border-t-transparent" />}
      {children}
    </button>
  )
}

// ---------- Surfaces ----------
/** A chamfered panel with a 1px frame. */
export function Card({ className, inner, children, glow }: { className?: string; inner?: string; children: ReactNode; glow?: 'volt' | 'plasma' | 'hot' }) {
  return (
    <div
      className={clsx(
        'cut p-px',
        glow === 'volt' ? 'bg-volt/50' : glow === 'plasma' ? 'bg-plasma/50' : glow === 'hot' ? 'bg-hot/60' : 'bg-edge',
        className
      )}
    >
      <div className={clsx('cut h-full bg-panel/95 p-5', inner)}>{children}</div>
    </div>
  )
}

/** Section label: "01 // TODAY". */
export function Label({ n, children, className, right }: { n?: string; children: ReactNode; className?: string; right?: ReactNode }) {
  return (
    <div className={clsx('mb-3 flex items-center gap-3', className)}>
      {n && <span className="label text-volt">{n}</span>}
      <span className="label text-mute">{children}</span>
      <span className="h-px flex-1 bg-gradient-to-r from-edge to-transparent" />
      {right}
    </div>
  )
}

export function PageTitle({ kicker, title, sub, right }: { kicker: string; title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-7 flex items-end justify-between gap-6">
      <div>
        <div className="label mb-1 text-plasma">{kicker}</div>
        <h1 className="font-display text-[34px] font-bold uppercase leading-none tracking-wide">{title}</h1>
        {sub && <p className="mt-2 text-[15px] text-mute">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

export function Tag({ children, tone = 'dim' }: { children: ReactNode; tone?: 'dim' | 'volt' | 'plasma' | 'warn' | 'hot' }) {
  return (
    <span
      className={clsx(
        'cut-xs inline-flex items-center px-1.5 py-[3px] font-display text-[10px] font-semibold uppercase leading-none tracking-wider',
        tone === 'dim' && 'bg-raise text-mute',
        tone === 'volt' && 'bg-volt/15 text-volt',
        tone === 'plasma' && 'bg-plasma/20 text-[#b8adff]',
        tone === 'warn' && 'bg-warn/15 text-warn',
        tone === 'hot' && 'bg-hot/15 text-hot'
      )}
    >
      {children}
    </span>
  )
}
/** Back-compat alias. */
export const Badge = ({ children, tone }: { children: ReactNode; tone?: 'dim' | 'accent' | 'warn' | 'good' | 'danger' }) => (
  <Tag tone={tone === 'accent' ? 'plasma' : tone === 'good' ? 'volt' : tone === 'danger' ? 'hot' : tone === 'warn' ? 'warn' : 'dim'}>{children}</Tag>
)

export function Notice({ tone = 'info', title, children, action }: { tone?: 'info' | 'warn' | 'danger'; title: string; children?: ReactNode; action?: ReactNode }) {
  const color = tone === 'info' ? 'bg-plasma' : tone === 'warn' ? 'bg-warn' : 'bg-hot'
  return (
    <div className="cut-sm relative flex items-start gap-4 bg-panel/90 py-3.5 pl-5 pr-4">
      <span className={clsx('absolute inset-y-0 left-0 w-1', color)} />
      <div className="flex-1">
        <div className={clsx('font-display text-sm font-semibold uppercase tracking-wide', tone === 'info' ? 'text-[#b8adff]' : tone === 'warn' ? 'text-warn' : 'text-hot')}>{title}</div>
        {children && <div className="mt-0.5 text-sm text-mute">{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  )
}

/**
 * HUD energy bar made of segments. `value` is 0..1 of the bar that's filled.
 */
export function SegmentBar({ value, segments = 20, tone = 'volt', className, height = 'h-3' }: { value: number; segments?: number; tone?: 'volt' | 'warn' | 'hot' | 'plasma'; className?: string; height?: string }) {
  const filled = Math.round(Math.max(0, Math.min(1, value)) * segments)
  const on = tone === 'volt' ? 'bg-volt' : tone === 'warn' ? 'bg-warn' : tone === 'hot' ? 'bg-hot' : 'bg-plasma'
  return (
    <div className={clsx('flex gap-[3px]', className)}>
      {Array.from({ length: segments }, (_, i) => (
        <div
          key={i}
          className={clsx('flex-1 -skew-x-12 transition-colors duration-300', height, i < filled ? on : 'bg-edge/70', i < filled && i === filled - 1 && 'brightness-125')}
        />
      ))}
    </div>
  )
}

export function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...p}
      className={clsx(
        'cut-sm w-full border-0 bg-void px-3 py-2.5 text-sm text-ink outline-none ring-1 ring-inset ring-edge placeholder:text-faint focus:ring-volt',
        p.className
      )}
    />
  )
}

export function Select({ value, onChange, children, className }: { value: string; onChange: (v: string) => void; children: ReactNode; className?: string }) {
  return (
    <div className={clsx('relative', className)}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="cut-sm h-full w-full cursor-pointer bg-void py-2.5 pl-3 pr-9 font-display text-xs font-semibold uppercase tracking-wider text-ink outline-none ring-1 ring-inset ring-edge focus:ring-volt"
      >
        {children}
      </select>
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-mute">▼</span>
    </div>
  )
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-6 py-3">
      <div>
        <div className="text-[15px] font-medium">{label}</div>
        {hint && <div className="mt-0.5 text-[13px] text-mute">{hint}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={clsx('cut-xs relative mt-0.5 flex h-6 w-12 shrink-0 items-center px-1 transition', checked ? 'bg-volt/20' : 'bg-raise')}
      >
        <span className={clsx('cut-xs h-4 w-5 transition-all', checked ? 'translate-x-5 bg-volt' : 'translate-x-0 bg-faint')} />
      </button>
    </label>
  )
}

function NumBox({ value, onChange, min = 0, max }: { value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  return (
    <input
      type="number"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value) || 0)}
      className="cut-xs w-14 bg-void px-2 py-1.5 text-right font-display text-sm font-semibold tnum outline-none ring-1 ring-inset ring-edge focus:ring-volt"
    />
  )
}

/** Minutes input shown as hours + minutes. */
export function MinutesField({ label, hint, value, onChange, max = 1440, allowOff = true }: { label: string; hint?: string; value: number; onChange: (v: number) => void; max?: number; allowOff?: boolean }) {
  const h = Math.floor(value / 60)
  const m = value % 60
  const set = (hh: number, mm: number) => onChange(Math.max(0, Math.min(max, hh * 60 + mm)))
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <div className="text-[15px] font-medium">{label}</div>
        <div className="mt-0.5 text-[13px] text-mute">{allowOff && value === 0 ? 'No limit' : hint}</div>
      </div>
      <div className="flex items-center gap-1.5">
        <NumBox value={h} onChange={(v) => set(v, m)} />
        <span className="label text-faint">h</span>
        <NumBox value={m} max={59} onChange={(v) => set(h, Math.min(59, v))} />
        <span className="label text-faint">m</span>
      </div>
    </div>
  )
}

export function NumberRow({ label, hint, value, onChange, min, max, suffix }: { label: string; hint?: string; value: number; onChange: (v: number) => void; min: number; max: number; suffix?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <div className="text-[15px] font-medium">{label}</div>
        {hint && <div className="mt-0.5 text-[13px] text-mute">{hint}</div>}
      </div>
      <div className="flex items-center gap-1.5">
        <NumBox value={value} min={min} max={max} onChange={(v) => onChange(Math.max(min, Math.min(max, v)))} />
        {suffix && <span className="label text-faint">{suffix}</span>}
      </div>
    </div>
  )
}

/** Diamond tokens, e.g. extensions left. */
export function Tokens({ total, left }: { total: number; left: number }) {
  return (
    <span className="inline-flex gap-1">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={clsx('h-2.5 w-2.5 rotate-45', i < left ? 'bg-plasma' : 'bg-edge')} />
      ))}
    </span>
  )
}

/** The app's mark: a cut square with a check. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <div className="cut-sm flex items-center justify-center bg-volt text-void" style={{ width: size, height: size }}>
      <svg viewBox="0 0 24 24" style={{ width: size * 0.6, height: size * 0.6 }} fill="none" stroke="currentColor" strokeWidth={3.4} strokeLinecap="square">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </div>
  )
}

// ---------- Plans ----------
export const PLAN_OPTIONS: { id: PlanWhen; label: string }[] = [
  { id: 'today', label: 'Later today' },
  { id: 'tomorrow', label: 'Tomorrow' },
  { id: 'weekend', label: 'This weekend' },
  { id: 'someday', label: 'Someday' }
]
export const planLabel = (w: PlanWhen) => PLAN_OPTIONS.find((o) => o.id === w)?.label ?? 'Later'

/**
 * "Plan for later" button with a small menu. The menu renders in a portal with fixed
 * positioning, because the app's cut-corner panels clip anything that overflows them.
 */
export function PlanButton({ appId, plans, size = 'sm', variant = 'ghost', align = 'right' }: { appId: number; plans: Plan[]; size?: 'sm' | 'md'; variant?: 'ghost' | 'secondary'; align?: 'left' | 'right' }) {
  const [pos, setPos] = useState<{ x: number; y: number; up: boolean } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const current = plans.find((p) => p.appId === appId)
  const MENU_W = 176
  const MENU_H = current ? 196 : 160

  useEffect(() => {
    if (!pos) return
    const close = () => setPos(null)
    window.addEventListener('click', close)
    window.addEventListener('resize', close)
    document.querySelector('main')?.addEventListener('scroll', close)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('resize', close)
      document.querySelector('main')?.removeEventListener('scroll', close)
    }
  }, [pos])

  const toggle = () => {
    if (pos) return setPos(null)
    const r = ref.current!.getBoundingClientRect()
    const up = r.bottom + MENU_H + 8 > window.innerHeight
    const x = align === 'right' ? Math.max(8, r.right - MENU_W) : Math.min(window.innerWidth - MENU_W - 8, r.left)
    setPos({ x, y: up ? r.top - MENU_H - 4 : r.bottom + 4, up })
  }
  const choose = (fn: () => Promise<void>) => {
    void fn()
    setPos(null)
  }

  return (
    <div ref={ref} className="inline-block" onClick={(e) => e.stopPropagation()}>
      <Button size={size} variant={current ? 'secondary' : variant} onClick={toggle} title="Plan this game for a later session">
        <CalendarPlus className={clsx('h-3.5 w-3.5', current && 'text-plasma')} />
        {current ? planLabel(current.when) : 'Plan'}
      </Button>
      {pos &&
        createPortal(
          <div
            onClick={(e) => e.stopPropagation()}
            className="cut-sm animate-rise fixed z-50 bg-raise p-1 shadow-plasma ring-1 ring-inset ring-edge"
            style={{ left: pos.x, top: pos.y, width: MENU_W }}
          >
            <div className="label px-2.5 py-1.5 text-faint">Play it…</div>
            {PLAN_OPTIONS.map((o) => (
              <button
                key={o.id}
                onClick={() => choose(() => api.addPlan(appId, o.id))}
                className={clsx('flex w-full items-center justify-between px-2.5 py-1.5 text-left text-sm hover:bg-edge', current?.when === o.id ? 'text-volt' : 'text-ink')}
              >
                {o.label}
                {current?.when === o.id && <span className="h-1.5 w-1.5 rotate-45 bg-volt" />}
              </button>
            ))}
            {current && (
              <button onClick={() => choose(() => api.removePlan(appId))} className="mt-1 w-full border-t border-edge px-2.5 py-1.5 text-left text-sm text-hot hover:bg-edge">
                Remove plan
              </button>
            )}
          </div>,
          document.body
        )}
    </div>
  )
}
