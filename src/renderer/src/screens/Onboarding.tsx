import clsx from 'clsx'
import { Check, ExternalLink, Lock, ShieldCheck } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { AppState, Limits } from '@shared/types'
import { api, Button, fmtMin, Input, Logo, MinutesField, Notice } from '../components/ui'

const KEY_URL = 'https://steamcommunity.com/dev/apikey'
const PRIVACY_URL = 'https://steamcommunity.com/my/edit/settings'

const STAGES = [
  { label: 'Link the key', title: 'Plug in your Steam key', blurb: "Checkpoint uses your own key to read your games. There's no Checkpoint account and no server." },
  { label: 'Find your profile', title: 'Which player are you?', blurb: "No Steam login needed. Just paste your profile link and we'll load your library." },
  { label: 'Set your limits', title: 'Pick your pace', blurb: 'When you hit a limit, Checkpoint gives you time to save before anything happens. You can change these anytime.' }
]

export default function Onboarding({ state }: { state: AppState }) {
  const [step, setStep] = useState(state.hasKey ? 1 : 0)
  const stage = STAGES[step]
  return (
    <div className="flex h-full overflow-y-auto">
      <aside className="relative flex w-[400px] shrink-0 flex-col overflow-hidden border-r border-edge/70 bg-void/70 p-10">
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rotate-45 border-[28px] border-plasma/10" />
        <div className="flex items-center gap-3">
          <Logo size={34} />
          <span className="font-display text-xl font-bold uppercase tracking-[0.18em]">Checkpoint</span>
        </div>
        <div className="mt-auto">
          <div className="label text-plasma">Stage {step + 1} of 3</div>
          <h1 className="mt-2 font-display text-[44px] font-bold uppercase leading-[0.95]">{stage.title}</h1>
          <p className="mt-4 text-[15px] leading-relaxed text-mute">{stage.blurb}</p>
        </div>
        <ol className="mt-10 space-y-2">
          {STAGES.map((s, i) => (
            <li key={s.label} className="flex items-center gap-3">
              <span
                className={clsx(
                  'cut-xs flex h-7 w-7 items-center justify-center font-display text-xs font-bold',
                  i < step ? 'bg-volt text-void' : i === step ? 'bg-raise text-volt ring-1 ring-inset ring-volt' : 'bg-raise text-faint'
                )}
              >
                {i < step ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
              </span>
              <span className={clsx('font-display text-sm font-semibold uppercase tracking-wide', i === step ? 'text-ink' : 'text-faint')}>{s.label}</span>
            </li>
          ))}
        </ol>
      </aside>
      <div className="flex flex-1 items-center justify-center p-10">
        <div className="animate-rise w-full max-w-xl" key={step}>
          {step === 0 && <KeyStep state={state} onDone={() => setStep(1)} />}
          {step === 1 && <ProfileStep state={state} onBack={() => setStep(0)} onDone={() => setStep(2)} />}
          {step === 2 && <LimitsStep state={state} onBack={() => setStep(1)} />}
        </div>
      </div>
    </div>
  )
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="font-display text-lg font-bold leading-6 text-volt">{String(n).padStart(2, '0')}</span>
      <span className="text-[15px] leading-6 text-mute">{children}</span>
    </li>
  )
}

function KeyStep({ state, onDone }: { state: AppState; onDone: () => void }) {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async () => {
    setBusy(true)
    setError(null)
    const r = await api.setApiKey(key)
    setBusy(false)
    if (r.ok) onDone()
    else setError(r.error)
  }
  return (
    <div>
      <ol className="space-y-3">
        <Step n={1}>
          Open Steam's key page and sign in.{' '}
          <button className="inline-flex items-center gap-1 font-semibold text-volt hover:underline" onClick={() => api.openExternal(KEY_URL)}>
            steamcommunity.com/dev/apikey <ExternalLink className="h-3 w-3" />
          </button>
        </Step>
        <Step n={2}>For <b className="text-ink">Domain Name</b>, type <code className="cut-xs bg-raise px-1.5 py-0.5 text-ink">localhost</code>, accept the terms and click Register.</Step>
        <Step n={3}>Copy the key and paste it below.</Step>
      </ol>

      <div className="mt-7 flex gap-2">
        <Input type="password" autoFocus placeholder="32-character key" value={key} onChange={(e) => setKey(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && key && submit()} />
        <Button onClick={submit} busy={busy} disabled={!key.trim()}>Verify</Button>
      </div>
      {error && <div className="mt-3 text-sm text-hot">{error}</div>}
      {state.hasKey && !error && (
        <div className="mt-3 flex items-center justify-between text-sm text-volt">
          <span>A key is already saved.</span>
          <Button variant="ghost" size="sm" onClick={onDone}>Keep it and continue</Button>
        </div>
      )}

      <div className="cut-sm mt-8 bg-panel p-5 text-sm">
        <div className="mb-3 flex items-center gap-2 font-display font-semibold uppercase tracking-wide"><ShieldCheck className="h-4 w-4 text-plasma" />About Steam's warning</div>
        <dl className="grid grid-cols-[110px_1fr] gap-x-4 gap-y-2 text-mute">
          <dt className="label pt-0.5 text-faint">Used for</dt><dd>Reading your game list and playtime. It can't buy, trade or change anything.</dd>
          <dt className="label pt-0.5 text-faint">Sent to</dt><dd>Only Steam itself (api.steampowered.com), straight from this PC.</dd>
          <dt className="label pt-0.5 text-faint">Stored</dt><dd>Encrypted with your OS's secure storage, never in plain text.</dd>
          <dt className="label pt-0.5 text-faint">Undo</dt><dd>Remove it in Settings anytime, or revoke it on Steam's key page.</dd>
        </dl>
        {!state.keyEncryptionAvailable && (
          <div className="mt-3 flex items-center gap-2 text-warn"><Lock className="h-4 w-4" />Secure storage isn't available on this system, so the key can't be saved.</div>
        )}
      </div>
    </div>
  )
}

function ProfileStep({ state, onBack, onDone }: { state: AppState; onBack: () => void; onDone: () => void }) {
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ count: number; private: boolean } | null>(
    state.settings.steamId && state.library.lastSync ? { count: state.library.count, private: state.library.private } : null
  )

  const sync = async () => {
    setBusy(true)
    setError(null)
    const r = await api.syncLibrary()
    setBusy(false)
    if (r.ok) setResult(r.value)
    else setError(r.error)
  }
  const submit = async () => {
    setBusy(true)
    setError(null)
    setResult(null)
    const r = await api.setProfile(input)
    if (!r.ok) {
      setBusy(false)
      setError(r.error)
      return
    }
    await sync()
  }

  return (
    <div>
      <p className="text-[15px] leading-relaxed text-mute">
        In Steam, click your name at the top, right-click the page and choose <b className="text-ink">Copy Page URL</b>. It looks like{' '}
        <code className="cut-xs bg-raise px-1.5 py-0.5 text-ink">steamcommunity.com/id/yourname</code>.
      </p>
      <div className="mt-6 flex gap-2">
        <Input autoFocus placeholder="https://steamcommunity.com/id/yourname" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && input && submit()} />
        <Button onClick={submit} busy={busy} disabled={!input.trim()}>Find me</Button>
      </div>
      {error && <div className="mt-3 text-sm text-hot">{error}</div>}

      {state.settings.personaName && result && (
        <div className="cut-sm mt-6 flex items-center gap-4 bg-panel p-4">
          {state.settings.avatarUrl && <img src={state.settings.avatarUrl} className="cut-xs h-12 w-12" alt="" />}
          <div className="flex-1">
            <div className="font-display text-lg font-bold uppercase">{state.settings.personaName}</div>
            <div className="text-sm text-mute">{result.private ? 'Library not visible yet' : `${result.count} games loaded`}</div>
          </div>
          {!result.private && <span className="cut-xs bg-volt p-1.5 text-void"><Check className="h-4 w-4" strokeWidth={3} /></span>}
        </div>
      )}

      {result?.private && (
        <div className="mt-4">
          <Notice tone="warn" title="Your game details are private" action={<Button variant="secondary" size="sm" busy={busy} onClick={sync}>Check again</Button>}>
            Steam hides your library from apps unless <b className="text-ink">Game details</b> is public.
            <ol className="mt-2 list-decimal space-y-0.5 pl-5">
              <li>Open your <button className="text-volt hover:underline" onClick={() => api.openExternal(PRIVACY_URL)}>Steam privacy settings</button>.</li>
              <li>Set <b className="text-ink">My profile</b> and <b className="text-ink">Game details</b> to Public.</li>
              <li>Untick "Always keep my total playtime private" for playtime-based picks.</li>
              <li>Come back and click <b className="text-ink">Check again</b>. Steam can take a minute.</li>
            </ol>
          </Notice>
        </div>
      )}
      {result && !result.private && result.count === 0 && (
        <div className="mt-4"><Notice tone="info" title="No games found">This account doesn't own any games yet. Time tracking still works.</Notice></div>
      )}

      <div className="mt-10 flex justify-between">
        <Button variant="ghost" onClick={onBack}>Back</Button>
        <div className="flex gap-2">
          {result?.private && <Button variant="ghost" onClick={onDone}>Skip library</Button>}
          <Button onClick={onDone} disabled={!result || result.private}>Continue</Button>
        </div>
      </div>
    </div>
  )
}

const PRESETS: { name: string; desc: string; limits: Partial<Limits> }[] = [
  { name: 'Light', desc: '1h school nights · 2h weekends', limits: { weekdayMinutes: 60, weekendMinutes: 120, weeklyMinutes: 480 } },
  { name: 'Balanced', desc: '1.5h school nights · 3h weekends', limits: { weekdayMinutes: 90, weekendMinutes: 180, weeklyMinutes: 720 } },
  { name: 'Weekend warrior', desc: '45m school nights · 4h weekends', limits: { weekdayMinutes: 45, weekendMinutes: 240, weeklyMinutes: 660 } }
]

function LimitsStep({ state, onBack }: { state: AppState; onBack: () => void }) {
  const [l, setL] = useState<Limits>(state.settings.limits)
  const [busy, setBusy] = useState(false)
  const patch = (p: Partial<Limits>) => setL({ ...l, ...p })
  const finish = async () => {
    setBusy(true)
    await api.updateSettings({ limits: l })
    await api.finishOnboarding()
  }
  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {PRESETS.map((p) => {
          const active = p.limits.weekdayMinutes === l.weekdayMinutes && p.limits.weekendMinutes === l.weekendMinutes && p.limits.weeklyMinutes === l.weeklyMinutes
          return (
            <button key={p.name} onClick={() => patch(p.limits)} className={clsx('cut-sm p-4 text-left transition', active ? 'bg-volt text-void' : 'bg-panel hover:bg-raise')}>
              <div className="font-display text-base font-bold uppercase leading-tight">{p.name}</div>
              <div className={clsx('mt-1 text-xs', active ? 'text-void/70' : 'text-mute')}>{p.desc}</div>
            </button>
          )
        })}
      </div>
      <div className="mt-6 divide-y divide-edge/50">
        <MinutesField label="School nights" hint="Sun–Thu daily limit" value={l.weekdayMinutes} onChange={(v) => patch({ weekdayMinutes: v })} />
        <MinutesField label="Weekend nights" hint="Fri & Sat daily limit" value={l.weekendMinutes} onChange={(v) => patch({ weekendMinutes: v })} />
        <MinutesField label="Weekly budget" hint={`Mon–Sun total · ${fmtMin(l.weeklyMinutes)}`} value={l.weeklyMinutes} max={10080} onChange={(v) => patch({ weeklyMinutes: v })} />
      </div>
      <div className="mt-10 flex justify-between">
        <Button variant="ghost" onClick={onBack}>Back</Button>
        <Button size="lg" onClick={finish} busy={busy}>Start playing</Button>
      </div>
    </div>
  )
}
