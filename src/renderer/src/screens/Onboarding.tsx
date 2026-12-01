import clsx from 'clsx'
import { Check, ExternalLink, KeyRound, Lock, ShieldCheck, Timer, User } from 'lucide-react'
import { useState } from 'react'
import type { AppState, Limits } from '@shared/types'
import { api, Button, Card, fmtMin, Input, MinutesField, Notice } from '../components/ui'

const KEY_URL = 'https://steamcommunity.com/dev/apikey'
const PRIVACY_URL = 'https://steamcommunity.com/my/edit/settings'

export default function Onboarding({ state }: { state: AppState }) {
  const initial = state.hasKey ? 1 : 0
  const [step, setStep] = useState(initial)
  const steps = [
    { label: 'API key', icon: KeyRound },
    { label: 'Profile', icon: User },
    { label: 'Limits', icon: Timer }
  ]
  return (
    <div className="flex h-full flex-col items-center overflow-y-auto px-6 py-10">
      <div className="w-full max-w-2xl">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold">Welcome to Checkpoint</h1>
          <p className="mt-2 text-dim">Game as much as you planned to, and enjoy every minute of it. Setup takes about two minutes.</p>
        </div>
        <div className="mb-8 flex items-center justify-center gap-2">
          {steps.map((s, i) => (
            <div key={s.label} className="flex items-center gap-2">
              <div
                className={clsx(
                  'flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium',
                  i === step ? 'bg-accent/15 text-accent' : i < step ? 'text-good' : 'text-dim'
                )}
              >
                {i < step ? <Check className="h-4 w-4" /> : <s.icon className="h-4 w-4" />}
                {s.label}
              </div>
              {i < steps.length - 1 && <div className="h-px w-8 bg-line" />}
            </div>
          ))}
        </div>
        {step === 0 && <KeyStep state={state} onDone={() => setStep(1)} />}
        {step === 1 && <ProfileStep state={state} onBack={() => setStep(0)} onDone={() => setStep(2)} />}
        {step === 2 && <LimitsStep state={state} onBack={() => setStep(1)} />}
      </div>
    </div>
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
    <Card className="p-7">
      <h2 className="text-xl font-semibold">Paste your Steam API key</h2>
      <p className="mt-1 text-sm text-dim">Checkpoint uses your own key to read your game library. There's no Checkpoint account and no server.</p>

      <ol className="mt-5 space-y-2 text-sm">
        <li className="flex gap-3"><span className="font-bold text-accent">1</span><span>Open Steam's key page and sign in.{' '}
          <button className="inline-flex items-center gap-1 font-semibold text-accent hover:underline" onClick={() => api.openExternal(KEY_URL)}>steamcommunity.com/dev/apikey <ExternalLink className="h-3 w-3" /></button></span></li>
        <li className="flex gap-3"><span className="font-bold text-accent">2</span><span>For <b>Domain Name</b>, type <code className="rounded bg-bg px-1.5 py-0.5">localhost</code>, agree to the terms, and click Register.</span></li>
        <li className="flex gap-3"><span className="font-bold text-accent">3</span><span>Copy the key and paste it below.</span></li>
      </ol>

      <div className="mt-5 flex gap-2">
        <Input
          type="password"
          autoFocus
          placeholder="32-character key, e.g. 1A2B3C…"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && key && submit()}
        />
        <Button onClick={submit} busy={busy} disabled={!key.trim()}>Verify key</Button>
      </div>
      {error && <div className="mt-3 text-sm text-danger">{error}</div>}
      {state.hasKey && !error && (
        <div className="mt-3 flex items-center justify-between text-sm text-good">
          <span>A key is already saved.</span>
          <Button variant="ghost" onClick={onDone}>Keep it and continue</Button>
        </div>
      )}

      <div className="mt-6 rounded-xl border border-line bg-bg/60 p-4 text-sm">
        <div className="mb-2 flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4 text-accent" />About that scary warning on Steam's page</div>
        <ul className="space-y-1.5 text-dim">
          <li>• <b className="text-ink">What it's for:</b> reading your game list and playtime. It can't buy, trade or change anything.</li>
          <li>• <b className="text-ink">Where it goes:</b> only to Steam itself (api.steampowered.com), straight from this PC.</li>
          <li>• <b className="text-ink">How it's stored:</b> encrypted with your operating system's secure storage, never in plain text.</li>
          <li>• <b className="text-ink">Changed your mind?</b> Remove it in Settings anytime, or revoke it on Steam's key page.</li>
        </ul>
        {!state.keyEncryptionAvailable && (
          <div className="mt-3 flex items-center gap-2 text-warn"><Lock className="h-4 w-4" />Secure storage isn't available on this system, so the key can't be saved.</div>
        )}
      </div>
    </Card>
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
    <Card className="p-7">
      <h2 className="text-xl font-semibold">Link your Steam profile</h2>
      <p className="mt-1 text-sm text-dim">No Steam login needed. Just paste your profile link.</p>
      <p className="mt-3 text-sm text-dim">
        In Steam, click your name at the top, then right-click the page and choose <b className="text-ink">Copy Page URL</b>. It looks like{' '}
        <code className="rounded bg-bg px-1.5 py-0.5">steamcommunity.com/id/yourname</code> or{' '}
        <code className="rounded bg-bg px-1.5 py-0.5">…/profiles/7656…</code>
      </p>
      <div className="mt-5 flex gap-2">
        <Input
          autoFocus
          placeholder="https://steamcommunity.com/id/yourname"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && input && submit()}
        />
        <Button onClick={submit} busy={busy} disabled={!input.trim()}>Find me</Button>
      </div>
      {error && <div className="mt-3 text-sm text-danger">{error}</div>}

      {state.settings.personaName && result && (
        <div className="mt-5 flex items-center gap-3 rounded-xl border border-line bg-bg/60 p-3">
          {state.settings.avatarUrl && <img src={state.settings.avatarUrl} className="h-10 w-10 rounded-lg" alt="" />}
          <div className="flex-1">
            <div className="font-semibold">{state.settings.personaName}</div>
            <div className="text-xs text-dim">{result.private ? 'Library not visible yet' : `${result.count} games found`}</div>
          </div>
          {!result.private && <Check className="h-5 w-5 text-good" />}
        </div>
      )}

      {result?.private && (
        <div className="mt-4">
          <Notice
            tone="warn"
            title="Your game details are private"
            action={<Button variant="secondary" busy={busy} onClick={sync}>Check again</Button>}
          >
            Steam hides your library from apps unless <b className="text-ink">Game details</b> is public. To fix it:
            <ol className="mt-2 list-decimal space-y-0.5 pl-5">
              <li>Open your <button className="font-semibold text-accent hover:underline" onClick={() => api.openExternal(PRIVACY_URL)}>Steam privacy settings</button>.</li>
              <li>Set <b className="text-ink">My profile</b> and <b className="text-ink">Game details</b> to <b className="text-ink">Public</b>.</li>
              <li>Untick "Always keep my total playtime private" if you'd like playtime-based suggestions.</li>
              <li>Come back and click <b className="text-ink">Check again</b>. Steam can take a minute to update.</li>
            </ol>
          </Notice>
        </div>
      )}
      {result && !result.private && result.count === 0 && (
        <div className="mt-4"><Notice tone="info" title="No games found">This account doesn't own any games yet. Time tracking still works.</Notice></div>
      )}

      <div className="mt-7 flex justify-between">
        <Button variant="ghost" onClick={onBack}>Back</Button>
        <div className="flex gap-2">
          {result?.private && <Button variant="ghost" onClick={onDone}>Continue without library</Button>}
          <Button onClick={onDone} disabled={!result || result.private}>Continue</Button>
        </div>
      </div>
    </Card>
  )
}

const PRESETS: { name: string; desc: string; limits: Partial<Limits> }[] = [
  { name: 'Light', desc: '1h school nights, 2h weekends', limits: { weekdayMinutes: 60, weekendMinutes: 120, weeklyMinutes: 480 } },
  { name: 'Balanced', desc: '1.5h school nights, 3h weekends', limits: { weekdayMinutes: 90, weekendMinutes: 180, weeklyMinutes: 720 } },
  { name: 'Weekend warrior', desc: '45m school nights, 4h weekends', limits: { weekdayMinutes: 45, weekendMinutes: 240, weeklyMinutes: 660 } }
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
    <Card className="p-7">
      <h2 className="text-xl font-semibold">Set your limits</h2>
      <p className="mt-1 text-sm text-dim">Pick what feels right. You can change these later. When you hit a limit, Checkpoint gives you time to save before anything happens.</p>
      <div className="mt-5 grid grid-cols-3 gap-3">
        {PRESETS.map((p) => {
          const active = p.limits.weekdayMinutes === l.weekdayMinutes && p.limits.weekendMinutes === l.weekendMinutes && p.limits.weeklyMinutes === l.weeklyMinutes
          return (
            <button
              key={p.name}
              onClick={() => patch(p.limits)}
              className={clsx('rounded-xl border p-3 text-left transition', active ? 'border-accent bg-accent/10' : 'border-line hover:border-dim')}
            >
              <div className="font-semibold">{p.name}</div>
              <div className="text-xs text-dim">{p.desc}</div>
            </button>
          )
        })}
      </div>
      <div className="mt-5 divide-y divide-line">
        <MinutesField label="School nights (Sun–Thu)" hint="Daily limit" value={l.weekdayMinutes} onChange={(v) => patch({ weekdayMinutes: v })} />
        <MinutesField label="Weekend nights (Fri & Sat)" hint="Daily limit" value={l.weekendMinutes} onChange={(v) => patch({ weekendMinutes: v })} />
        <MinutesField label="Weekly budget" hint={`Mon–Sun total · ${fmtMin(l.weeklyMinutes)}`} value={l.weeklyMinutes} max={10080} onChange={(v) => patch({ weeklyMinutes: v })} />
      </div>
      <div className="mt-7 flex justify-between">
        <Button variant="ghost" onClick={onBack}>Back</Button>
        <Button onClick={finish} busy={busy}>Start using Checkpoint</Button>
      </div>
    </Card>
  )
}
