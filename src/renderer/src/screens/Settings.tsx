import { FlaskConical } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type { AppState, Limits, OwnedGame } from '@shared/types'
import { api, Button, Card, fmtMin, Input, MinutesField, Toggle } from '../components/ui'

function Section({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <Card>
      <div className="mb-2">
        <div className="font-semibold">{title}</div>
        {desc && <div className="text-sm text-dim">{desc}</div>}
      </div>
      {children}
    </Card>
  )
}

export default function Settings({ state }: { state: AppState }) {
  const [l, setL] = useState<Limits>(state.settings.limits)
  const [saved, setSaved] = useState(false)
  const dirty = JSON.stringify(l) !== JSON.stringify(state.settings.limits)
  const patch = (p: Partial<Limits>) => {
    setSaved(false)
    setL({ ...l, ...p })
  }
  const save = async () => {
    const s = await api.updateSettings({ limits: l })
    setL(s.settings.limits)
    setSaved(true)
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>

      <Section title="Limits" desc="Changes apply right away, including to a game that's running.">
        <div className="divide-y divide-line">
          <MinutesField label="School nights (Sun–Thu)" value={l.weekdayMinutes} onChange={(v) => patch({ weekdayMinutes: v })} />
          <MinutesField label="Weekend nights (Fri & Sat)" value={l.weekendMinutes} onChange={(v) => patch({ weekendMinutes: v })} />
          <MinutesField label="Weekly budget" hint="Mon–Sun" value={l.weeklyMinutes} max={10080} onChange={(v) => patch({ weeklyMinutes: v })} />
          <NumberRow label="Warn me before the limit" suffix="min" value={l.warnMinutes} min={1} max={60} onChange={(v) => patch({ warnMinutes: v })} />
          <NumberRow label="Extensions per day" hint="Each adds 15 minutes and takes a typed confirmation" value={l.extensionsPerDay} min={0} max={5} onChange={(v) => patch({ extensionsPerDay: v })} />
          <Toggle
            label="Close the game automatically"
            hint="After the grace period, Checkpoint asks the game to close (like clicking its X), then forces it if needed. Off by default."
            checked={l.forceClose}
            onChange={(v) => patch({ forceClose: v })}
          />
          {l.forceClose && <NumberRow label="Grace period to save and quit" suffix="min" value={l.graceMinutes} min={1} max={30} onChange={(v) => patch({ graceMinutes: v })} />}
        </div>
        <div className="mt-4 flex items-center justify-end gap-3">
          {saved && !dirty && <span className="text-sm text-good">Saved</span>}
          <Button disabled={!dirty} onClick={save}>Save limits</Button>
        </div>
      </Section>

      {state.demoTools && <DemoTools state={state} setLimits={(p) => { const next = { ...l, ...p }; setL(next); void api.updateSettings({ limits: next }) }} />}

      <Section title="Steam account">
        <div className="flex items-center justify-between py-2 text-sm">
          <div>
            <div className="font-medium">{state.settings.personaName ?? 'No profile linked'}</div>
            <div className="text-xs text-dim">{state.library.count} games{state.library.private ? ' · game details are private' : ''}</div>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => api.syncLibrary()}>Sync library</Button>
            <Button variant="secondary" onClick={() => api.updateSettings({ onboarded: false })}>Change profile</Button>
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-line py-3 text-sm">
          <div>
            <div className="font-medium">Steam API key</div>
            <div className="text-xs text-dim">{state.hasKey ? 'Saved, encrypted on this PC. Only sent to api.steampowered.com.' : 'Not saved.'}</div>
          </div>
          {state.hasKey ? (
            <Button variant="danger" onClick={() => confirm('Remove your Steam API key from Checkpoint? Tracking keeps working; library sync stops until you add a key again.') && api.removeApiKey()}>Remove key</Button>
          ) : (
            <Button variant="secondary" onClick={() => api.updateSettings({ onboarded: false })}>Add key</Button>
          )}
        </div>
        <div className="text-xs text-dim">To fully revoke it, also click "Revoke my Steam Web API Key" on <button className="text-accent hover:underline" onClick={() => api.openExternal('https://steamcommunity.com/dev/apikey')}>Steam's key page</button>.</div>
      </Section>

      <Section title="App">
        <Toggle label="Start with Windows" hint="Runs quietly in the tray so sessions are always tracked." checked={state.settings.launchAtLogin} onChange={(v) => api.updateSettings({ launchAtLogin: v })} />
      </Section>

      <Testing state={state} />

      <Section title="Danger zone">
        <div className="flex items-center justify-between text-sm">
          <div className="text-dim">Delete all Checkpoint data on this PC: key, profile, sessions, limits and logs.</div>
          <Button variant="danger" onClick={() => confirm('Delete all Checkpoint data on this PC? This cannot be undone.') && api.resetAllData()}>Reset everything</Button>
        </div>
      </Section>
    </div>
  )
}

function NumberRow({ label, hint, value, onChange, min, max, suffix }: { label: string; hint?: string; value: number; onChange: (v: number) => void; min: number; max: number; suffix?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div>
        <div className="text-sm font-medium">{label}</div>
        {hint && <div className="text-xs text-dim">{hint}</div>}
      </div>
      <div className="flex items-center gap-1.5">
        <input type="number" min={min} max={max} value={value} onChange={(e) => onChange(Math.max(min, Math.min(max, Number(e.target.value) || 0)))} className="w-16 rounded-lg border border-line bg-bg px-2 py-1.5 text-right text-sm focus:border-accent focus:outline-none" />
        {suffix && <span className="text-xs text-dim">{suffix}</span>}
      </div>
    </div>
  )
}

function Testing({ state }: { state: AppState }) {
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)
  const [exported, setExported] = useState<string | null>(null)
  return (
    <Section title="Help improve Checkpoint" desc="Everything here stays on this PC unless you choose to share it.">
      <Toggle
        label="Keep a local event log"
        hint="Records things like alarms, extensions and accepted suggestions, with no API key or Steam ID. Off unless you turn it on."
        checked={state.settings.eventLogEnabled}
        onChange={(v) => api.updateSettings({ eventLogEnabled: v })}
      />
      <div className="flex gap-2 py-2">
        <Button variant="secondary" onClick={async () => { const r = await api.exportEvents(); if (r.ok) setExported(r.value) }}>Export log…</Button>
        <Button variant="ghost" onClick={() => api.clearEvents()}>Clear log</Button>
        {exported && <span className="self-center truncate text-xs text-good">Saved to {exported}</span>}
      </div>
      <div className="mt-2 border-t border-line pt-3">
        <div className="text-sm font-medium">Feedback</div>
        <div className="text-xs text-dim">Notes are saved into the event log export, so you can send everything in one file.</div>
        <textarea
          value={text}
          onChange={(e) => { setText(e.target.value); setSent(false) }}
          placeholder="What felt good? What was confusing or annoying?"
          className="mt-2 h-24 w-full resize-none rounded-lg border border-line bg-bg p-3 text-sm focus:border-accent focus:outline-none"
        />
        <div className="flex items-center justify-end gap-3">
          {sent && <span className="text-sm text-good">Saved, thanks!</span>}
          <Button variant="secondary" disabled={!text.trim()} onClick={async () => { await api.submitFeedback(text); setText(''); setSent(true) }}>Save feedback</Button>
        </div>
      </div>
    </Section>
  )
}

function DemoTools({ state, setLimits }: { state: AppState; setLimits: (p: Partial<Limits>) => void }) {
  const [games, setGames] = useState<OwnedGame[]>([])
  const [pick, setPick] = useState<number>(0)
  useEffect(() => {
    void api.getLibrary().then((g) => {
      setGames(g)
      if (g[0]) setPick(g[0].appId)
    })
  }, [state.library.count])
  const used = Math.ceil(state.usage.todayMinutes)
  return (
    <Card className="border-dashed border-accent/40">
      <div className="mb-3 flex items-center gap-2 font-semibold"><FlaskConical className="h-4 w-4 text-accent" />Demo & testing tools</div>
      <div className="text-sm text-dim">Simulate a game session to try limits and the alarm without launching a real game. Works on any OS.</div>
      <div className="mt-3 flex gap-2">
        {state.running?.simulated ? (
          <Button variant="secondary" onClick={() => api.simulateStop()}>Stop simulated session ({state.running.name})</Button>
        ) : (
          <>
            {games.length > 0 ? (
              <select value={pick} onChange={(e) => setPick(Number(e.target.value))} className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 text-sm">
                {games.slice(0, 200).map((g) => <option key={g.appId} value={g.appId}>{g.name}</option>)}
              </select>
            ) : (
              <Input value={pick || ''} onChange={(e) => setPick(Number(e.target.value) || 0)} placeholder="Steam App ID, e.g. 1145360" />
            )}
            <Button disabled={!pick || !!state.running} onClick={() => api.simulateStart(pick)}>Start simulated session</Button>
          </>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-dim">Quick limits:</span>
        <Button variant="ghost" onClick={() => setLimits({ weekdayMinutes: used + 2, weekendMinutes: used + 2, warnMinutes: 1 })}>Limit hits in 2 min</Button>
        <Button variant="ghost" onClick={() => setLimits({ weekdayMinutes: used + 2, weekendMinutes: used + 2, warnMinutes: 1, forceClose: true, graceMinutes: 1 })}>…with 1 min auto-close</Button>
        <span className="text-xs text-dim">(today so far: {fmtMin(used)})</span>
      </div>
    </Card>
  )
}
