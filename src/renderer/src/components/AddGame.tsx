import clsx from 'clsx'
import { ArrowLeft, FolderOpen, Image as ImageIcon, MonitorPlay, RefreshCw, ScanSearch, Swords, Trash2, User, Users, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { CustomGame, CustomGameInput, CustomMode, FoundGame, RunningApp, SessionStyle } from '@shared/types'
import { api, Button, Input, Tag } from './ui'

const STYLES: { id: SessionStyle; label: string; hint: string }[] = [
  { id: 'quick', label: 'Quick', hint: '10–45 min · runs, rounds' },
  { id: 'medium', label: 'Medium', hint: '30–90 min · a match or two' },
  { id: 'long', label: 'Long', hint: '1–4 h · story, building' }
]
const MODES: { id: CustomMode; label: string; icon: typeof User }[] = [
  { id: 'solo', label: 'Solo', icon: User },
  { id: 'coop', label: 'Co-op', icon: Users },
  { id: 'pvp', label: 'Competitive', icon: Swords }
]
const SOURCE_LABEL = { epic: 'Epic', gog: 'GOG', riot: 'Riot', manual: 'Added by you' } as const

type Step = 'menu' | 'scan' | 'running' | 'form'

/** Modal for adding a non-Steam game (or editing one, when `editing` is given). */
export default function AddGame({ editing, onClose }: { editing?: CustomGame | null; onClose: () => void }) {
  const [step, setStep] = useState<Step>(editing ? 'form' : 'menu')
  const [draft, setDraft] = useState<CustomGameInput | null>(
    editing
      ? { id: editing.id, name: editing.name, processNames: editing.processNames, exePath: editing.exePath, launch: editing.launch, source: editing.source, style: editing.style, modes: editing.modes }
      : null
  )

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const startForm = (d: CustomGameInput) => {
    setDraft(d)
    setStep('form')
  }
  const browse = async () => {
    const r = await api.pickExe()
    if (r) startForm({ name: r.suggestedName, processNames: [r.processName], exePath: r.path, launch: { kind: 'exe', path: r.path }, source: 'manual', style: 'medium', modes: ['solo'] })
  }

  // Portal to <body>: the page's fade-in transform would otherwise trap this fixed overlay.
  return createPortal(
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-void/80 p-8 backdrop-blur-sm" onMouseDown={onClose}>
      <div className="cut animate-rise flex max-h-full w-full max-w-2xl flex-col bg-panel ring-1 ring-inset ring-edge" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-edge/70 px-6 py-4">
          {step !== 'menu' && !editing && (
            <button className="text-mute hover:text-ink" onClick={() => setStep('menu')} title="Back"><ArrowLeft className="h-4 w-4" /></button>
          )}
          <div className="flex-1">
            <div className="label text-plasma">{editing ? 'Edit game' : 'Outside Steam'}</div>
            <div className="font-display text-xl font-bold uppercase tracking-wide">
              {editing ? editing.name : step === 'scan' ? 'Installed games' : step === 'running' ? 'Running apps' : step === 'form' ? 'Game details' : 'Add a game'}
            </div>
          </div>
          <button className="text-mute hover:text-ink" onClick={onClose} title="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="overflow-y-auto p-6">
          {step === 'menu' && <Menu onScan={() => setStep('scan')} onRunning={() => setStep('running')} onBrowse={browse} />}
          {step === 'scan' && <Scan onDone={onClose} />}
          {step === 'running' && (
            <Running
              onPick={(a) =>
                startForm({ name: a.suggestedName, processNames: [a.processName], exePath: a.path, launch: a.path ? { kind: 'exe', path: a.path } : null, source: 'manual', style: 'medium', modes: ['solo'] })
              }
            />
          )}
          {step === 'form' && draft && <Details draft={draft} setDraft={setDraft} editing={editing ?? null} onDone={onClose} />}
        </div>
      </div>
    </div>,
    document.body
  )
}

function Option({ icon: Icon, title, desc, onClick }: { icon: typeof User; title: string; desc: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="cut-sm group flex w-full items-center gap-4 bg-raise px-5 py-4 text-left transition hover:bg-edge">
      <Icon className="h-6 w-6 shrink-0 text-volt" />
      <div>
        <div className="font-display text-base font-bold uppercase tracking-wide">{title}</div>
        <div className="text-sm text-mute">{desc}</div>
      </div>
    </button>
  )
}

function Menu({ onScan, onRunning, onBrowse }: { onScan: () => void; onRunning: () => void; onBrowse: () => void }) {
  return (
    <div className="space-y-2">
      <p className="mb-4 text-[15px] text-mute">Track games from Epic, Riot, GOG or anywhere else. Checkpoint spots them while they run, so limits, the alarm and suggestions work just like for Steam games.</p>
      <Option icon={ScanSearch} title="Find installed games" desc="Look through Epic Games, GOG Galaxy and Riot (VALORANT, League of Legends)." onClick={onScan} />
      <Option icon={MonitorPlay} title="Pick from running apps" desc="Start the game first, then pick it from the list. Works for anything." onClick={onRunning} />
      <Option icon={FolderOpen} title="Browse for the program" desc="Choose the game's .exe file yourself." onClick={onBrowse} />
    </div>
  )
}

function Scan({ onDone }: { onDone: () => void }) {
  const [found, setFound] = useState<(FoundGame & { pick: boolean })[] | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void api.scanLaunchers().then((f) => setFound(f.map((x) => ({ ...x, pick: true }))))
  }, [])
  const set = (key: string, p: Partial<FoundGame & { pick: boolean }>) => setFound((l) => l!.map((x) => (x.key === key ? { ...x, ...p } : x)))
  const picked = found?.filter((f) => f.pick) ?? []
  const add = async () => {
    setBusy(true)
    await api.importCustomGames(picked.map(({ pick: _pick, ...f }) => f))
    onDone()
  }
  if (!found) return <div className="flex items-center gap-2 py-8 text-sm text-mute"><RefreshCw className="h-4 w-4 animate-spin" />Looking through your launchers…</div>
  if (!found.length)
    return (
      <div className="py-6 text-[15px] text-mute">
        No new games found in Epic, GOG or Riot. If a game came from somewhere else, use <b className="text-ink">Pick from running apps</b> or <b className="text-ink">Browse for the program</b> instead.
      </div>
    )
  return (
    <div>
      <p className="mb-4 text-sm text-mute">Pick the games to add, and roughly how long a session usually runs. You can change these later.</p>
      <div className="divide-y divide-edge/60">
        {found.map((f) => (
          <div key={f.key} className="flex items-center gap-3 py-2.5">
            <button
              onClick={() => set(f.key, { pick: !f.pick })}
              className={clsx('cut-xs flex h-5 w-5 shrink-0 items-center justify-center', f.pick ? 'bg-volt text-void' : 'bg-raise ring-1 ring-inset ring-edge')}
              aria-pressed={f.pick}
            >
              {f.pick && <span className="text-xs font-bold">✓</span>}
            </button>
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{f.name}</div>
            </div>
            <Tag tone="plasma">{SOURCE_LABEL[f.source]}</Tag>
            <select
              value={f.style}
              onChange={(e) => set(f.key, { style: e.target.value as SessionStyle })}
              className="cut-xs bg-void px-2 py-1 font-display text-[11px] font-semibold uppercase tracking-wider outline-none ring-1 ring-inset ring-edge"
            >
              {STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
        ))}
      </div>
      <div className="mt-6 flex justify-end">
        <Button onClick={add} busy={busy} disabled={!picked.length}>Add {picked.length} game{picked.length === 1 ? '' : 's'}</Button>
      </div>
    </div>
  )
}

function Running({ onPick }: { onPick: (a: RunningApp) => void }) {
  const [apps, setApps] = useState<RunningApp[] | null>(null)
  const load = () => {
    setApps(null)
    void api.listRunningApps().then(setApps)
  }
  useEffect(load, [])
  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-4">
        <p className="text-sm text-mute">Start the game, then pick it here. Checkpoint will recognise it by its program name from now on.</p>
        <Button size="sm" variant="secondary" onClick={load}><RefreshCw className="h-3.5 w-3.5" />Refresh</Button>
      </div>
      {!apps && <div className="flex items-center gap-2 py-6 text-sm text-mute"><RefreshCw className="h-4 w-4 animate-spin" />Checking what's running…</div>}
      {apps && !apps.length && <div className="py-6 text-sm text-mute">No apps with a window found. Start the game and click Refresh.</div>}
      <div className="max-h-80 space-y-1 overflow-y-auto pr-1">
        {apps?.map((a) => (
          <button key={a.processName} onClick={() => onPick(a)} className="cut-xs flex w-full items-center gap-3 bg-raise/60 px-3 py-2.5 text-left transition hover:bg-edge">
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{a.suggestedName}</div>
              <div className="truncate text-xs text-faint">{a.title ? `${a.title} · ` : ''}{a.processName}</div>
            </div>
            <span className="label text-volt">Pick</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <div className="label mb-2 text-mute">{label}</div>
      {children}
      {hint && <div className="mt-1.5 text-xs text-faint">{hint}</div>}
    </div>
  )
}

function Details({ draft, setDraft, editing, onDone }: { draft: CustomGameInput; setDraft: (d: CustomGameInput) => void; editing: CustomGame | null; onDone: () => void }) {
  const [art, setArt] = useState<string | null>(null)
  const [removeArt, setRemoveArt] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const patch = (p: Partial<CustomGameInput>) => setDraft({ ...draft, ...p })
  const hasArt = !removeArt && (art !== null || (editing?.artVersion ?? null) !== null)

  const save = async () => {
    setBusy(true)
    setError(null)
    const r = await api.saveCustomGame({ ...draft, artPath: art, removeArt })
    setBusy(false)
    if (r.ok) onDone()
    else setError(r.error)
  }
  const remove = async () => {
    if (!editing || !confirm(`Remove ${editing.name} from Checkpoint? Its past sessions stay in your Logbook.`)) return
    await api.removeCustomGame(editing.id)
    onDone()
  }
  const toggleMode = (m: CustomMode) => {
    const has = draft.modes.includes(m)
    const next = has ? draft.modes.filter((x) => x !== m) : [...draft.modes, m]
    patch({ modes: next.length ? next : [m] })
  }

  return (
    <div className="space-y-6">
      <Field label="Name">
        <Input value={draft.name} onChange={(e) => patch({ name: e.target.value })} autoFocus={!editing} />
      </Field>

      <Field label="Session length" hint="Used to suggest this game when your free time fits.">
        <div className="grid grid-cols-3 gap-2">
          {STYLES.map((s) => (
            <button key={s.id} onClick={() => patch({ style: s.id })} className={clsx('cut-sm px-3 py-2.5 text-left transition', draft.style === s.id ? 'bg-volt text-void' : 'bg-raise hover:bg-edge')}>
              <div className="font-display text-sm font-bold uppercase">{s.label}</div>
              <div className={clsx('text-xs', draft.style === s.id ? 'text-void/70' : 'text-mute')}>{s.hint}</div>
            </button>
          ))}
        </div>
      </Field>

      <Field label="How it's played">
        <div className="flex flex-wrap gap-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => toggleMode(m.id)}
              className={clsx('cut-sm flex items-center gap-2 px-3.5 py-2 font-display text-xs font-bold uppercase tracking-wide transition', draft.modes.includes(m.id) ? 'bg-plasma text-void' : 'bg-raise text-mute hover:text-ink')}
            >
              <m.icon className="h-3.5 w-3.5" />{m.label}
            </button>
          ))}
        </div>
      </Field>

      <Field label="Cover art" hint="Optional. Without art, the game gets a title card.">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              const p = await api.pickArt()
              if (p) {
                setArt(p)
                setRemoveArt(false)
              }
            }}
          >
            <ImageIcon className="h-3.5 w-3.5" />{hasArt ? 'Change image' : 'Choose image…'}
          </Button>
          {art && <span className="truncate text-xs text-mute">{art.split(/[\\/]/).pop()}</span>}
          {hasArt && <Button size="sm" variant="ghost" onClick={() => { setArt(null); setRemoveArt(true) }}>Remove</Button>}
        </div>
      </Field>

      <Field label="Recognised as" hint="Checkpoint looks for this program while it runs.">
        <div className="flex flex-wrap gap-1.5">
          {draft.processNames.map((p) => <code key={p} className="cut-xs bg-void px-2 py-1 text-xs text-mute ring-1 ring-inset ring-edge">{p}</code>)}
        </div>
      </Field>

      {error && <div className="text-sm text-hot">{error}</div>}
      <div className="flex items-center justify-between border-t border-edge/60 pt-5">
        {editing ? <Button variant="danger" size="sm" onClick={remove}><Trash2 className="h-3.5 w-3.5" />Remove game</Button> : <span />}
        <Button onClick={save} busy={busy} disabled={!draft.name.trim()}>{editing ? 'Save changes' : 'Add game'}</Button>
      </div>
    </div>
  )
}
