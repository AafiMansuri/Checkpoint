import clsx from 'clsx'
import { FlaskConical } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type { AppState, Limits, OwnedGame } from '@shared/types'
import { api, Button, fmtMin, Input, MinutesField, NumberRow, PageTitle, Select, Toggle } from '../components/ui'

function Section({ n, title, desc, children, className }: { n: string; title: string; desc?: string; children: ReactNode; className?: string }) {
  return (
    <section className={clsx('grid grid-cols-[240px_1fr] gap-10 border-t border-edge/70 py-8 first:border-0 first:pt-0', className)}>
      <div>
        <div className="label text-volt">{n}</div>
        <h2 className="mt-1 font-display text-xl font-bold uppercase tracking-wide">{title}</h2>
        {desc && <p className="mt-1.5 text-sm text-mute">{desc}</p>}
      </div>
      <div className="divide-y divide-edge/50">{children}</div>
    </section>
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
    <div>
      <PageTitle kicker="Options" title="Settings" />

      <Section n="01" title="Limits" desc="Changes apply right away, even to a game that's running.">
        <MinutesField label="School nights" hint="Sun–Thu daily limit" value={l.weekdayMinutes} onChange={(v) => patch({ weekdayMinutes: v })} />
        <MinutesField label="Weekend nights" hint="Fri & Sat daily limit" value={l.weekendMinutes} onChange={(v) => patch({ weekendMinutes: v })} />
        <MinutesField label="Weekly budget" hint="Mon–Sun total" value={l.weeklyMinutes} max={10080} onChange={(v) => patch({ weeklyMinutes: v })} />
        <NumberRow label="Heads-up before the limit" suffix="min" value={l.warnMinutes} min={1} max={60} onChange={(v) => patch({ warnMinutes: v })} />
        <NumberRow label="Extensions per day" hint="Each adds 15 minutes and needs a typed confirmation" value={l.extensionsPerDay} min={0} max={5} onChange={(v) => patch({ extensionsPerDay: v })} />
        <Toggle
          label="Close the game automatically"
          hint="After the grace period, Checkpoint asks the game to close (like clicking its X), then forces it if needed."
          checked={l.forceClose}
          onChange={(v) => patch({ forceClose: v })}
        />
        {l.forceClose && <NumberRow label="Grace period to save and quit" suffix="min" value={l.graceMinutes} min={1} max={30} onChange={(v) => patch({ graceMinutes: v })} />}
        <div className="flex items-center justify-end gap-3 pt-4">
          {saved && !dirty && <span className="label text-volt">Saved</span>}
          <Button disabled={!dirty} onClick={save}>Save limits</Button>
        </div>
      </Section>

      {state.demoTools && (
        <DemoTools
          state={state}
          setLimits={(p) => {
            const next = { ...l, ...p }
            setL(next)
            void api.updateSettings({ limits: next })
          }}
        />
      )}

      <Section n="03" title="Steam account">
        <div className="flex items-center justify-between gap-4 py-3">
          <div className="flex items-center gap-3">
            {state.settings.avatarUrl && <img src={state.settings.avatarUrl} className="cut-xs h-10 w-10" alt="" />}
            <div>
              <div className="font-display text-base font-semibold">{state.settings.personaName ?? 'No profile linked'}</div>
              <div className="text-[13px] text-mute">
                {state.library.ownedCount} owned{state.library.sharedCount ? ` · ${state.library.sharedCount} via Family Sharing` : ''}
                {state.library.private ? ' · game details are private' : ''}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => api.syncLibrary()}>Sync library</Button>
            <Button variant="secondary" size="sm" onClick={() => api.updateSettings({ onboarded: false })}>Change profile</Button>
          </div>
        </div>
        {state.library.familyApi === 'unavailable' && (
          <div className="py-3 text-[13px] text-mute">Family Sharing games are found from what's installed or played on this PC. Install a shared game to have it show up.</div>
        )}
        <div className="flex items-center justify-between gap-4 py-3">
          <div>
            <div className="text-[15px] font-medium">Steam API key</div>
            <div className="mt-0.5 text-[13px] text-mute">{state.hasKey ? 'Saved, encrypted on this PC. Only sent to api.steampowered.com.' : 'Not saved.'}</div>
            <div className="mt-0.5 text-[13px] text-faint">
              To fully revoke it, also use "Revoke my Steam Web API Key" on{' '}
              <button className="text-volt hover:underline" onClick={() => api.openExternal('https://steamcommunity.com/dev/apikey')}>Steam's key page</button>.
            </div>
          </div>
          {state.hasKey ? (
            <Button variant="danger" size="sm" onClick={() => confirm('Remove your Steam API key from Checkpoint? Tracking keeps working; library sync stops until you add a key again.') && api.removeApiKey()}>Remove key</Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => api.updateSettings({ onboarded: false })}>Add key</Button>
          )}
        </div>
      </Section>

      <Section n="04" title="App">
        <Toggle label="Start with Windows" hint="Runs quietly in the tray so sessions are always tracked." checked={state.settings.launchAtLogin} onChange={(v) => api.updateSettings({ launchAtLogin: v })} />
      </Section>

      <Testing state={state} />

      <Section n="06" title="Danger zone">
        <div className="flex items-center justify-between gap-4 py-3">
          <div className="text-[15px] text-mute">Delete all Checkpoint data on this PC: key, profile, sessions, limits and logs.</div>
          <Button variant="danger" size="sm" onClick={() => confirm('Delete all Checkpoint data on this PC? This cannot be undone.') && api.resetAllData()}>Reset everything</Button>
        </div>
      </Section>
    </div>
  )
}

function Testing({ state }: { state: AppState }) {
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)
  const [exported, setExported] = useState<string | null>(null)
  return (
    <Section n="05" title="Help improve it" desc="Everything here stays on this PC unless you choose to share it.">
      <Toggle
        label="Keep a local event log"
        hint="Records things like alarms, extensions and accepted suggestions. Never your API key or Steam ID. Off unless you turn it on."
        checked={state.settings.eventLogEnabled}
        onChange={(v) => api.updateSettings({ eventLogEnabled: v })}
      />
      <div className="flex items-center gap-2 py-3">
        <Button variant="secondary" size="sm" onClick={async () => { const r = await api.exportEvents(); if (r.ok) setExported(r.value) }}>Export log…</Button>
        <Button variant="ghost" size="sm" onClick={() => api.clearEvents()}>Clear log</Button>
        {exported && <span className="truncate text-xs text-volt">Saved to {exported}</span>}
      </div>
      <div className="py-3">
        <div className="text-[15px] font-medium">Feedback</div>
        <div className="mt-0.5 text-[13px] text-mute">Notes go into the event log export, so you can send everything as one file.</div>
        <textarea
          value={text}
          onChange={(e) => { setText(e.target.value); setSent(false) }}
          placeholder="What felt good? What was confusing or annoying?"
          className="cut-sm mt-3 h-24 w-full resize-none bg-void p-3 text-sm outline-none ring-1 ring-inset ring-edge placeholder:text-faint focus:ring-volt"
        />
        <div className="mt-2 flex items-center justify-end gap-3">
          {sent && <span className="label text-volt">Saved, thanks!</span>}
          <Button variant="secondary" size="sm" disabled={!text.trim()} onClick={async () => { await api.submitFeedback(text); setText(''); setSent(true) }}>Save feedback</Button>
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
    <section className="cut-sm stripes my-2 grid grid-cols-[240px_1fr] gap-10 bg-plasma/[0.06] p-6">
      <div>
        <div className="label flex items-center gap-1.5 text-plasma"><FlaskConical className="h-3.5 w-3.5" />02 · Dev</div>
        <h2 className="mt-1 font-display text-xl font-bold uppercase tracking-wide">Demo tools</h2>
        <p className="mt-1.5 text-sm text-mute">Simulate a session to try limits and the alarm without a real game. Works on any OS.</p>
      </div>
      <div className="space-y-4">
        <div className="flex gap-2">
          {state.running?.simulated ? (
            <Button variant="secondary" onClick={() => api.simulateStop()}>Stop simulated session · {state.running.name}</Button>
          ) : (
            <>
              {games.length > 0 ? (
                <Select value={String(pick)} onChange={(v) => setPick(Number(v))} className="min-w-0 flex-1">
                  {games.slice(0, 200).map((g) => <option key={g.appId} value={g.appId}>{g.name}</option>)}
                </Select>
              ) : (
                <Input value={pick || ''} onChange={(e) => setPick(Number(e.target.value) || 0)} placeholder="Steam App ID, e.g. 1145360" />
              )}
              <Button disabled={!pick || !!state.running} onClick={() => api.simulateStart(pick)}>Start session</Button>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setLimits({ weekdayMinutes: used + 2, weekendMinutes: used + 2, warnMinutes: 1 })}>Limit hits in 2 min</Button>
          <Button variant="secondary" size="sm" onClick={() => setLimits({ weekdayMinutes: used + 2, weekendMinutes: used + 2, warnMinutes: 1, forceClose: true, graceMinutes: 1 })}>…with 1 min auto-close</Button>
          <span className="text-xs text-mute">Today so far: {fmtMin(used)}</span>
        </div>
      </div>
    </section>
  )
}
