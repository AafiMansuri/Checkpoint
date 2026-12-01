// The heart of the app: polls for the running game, records sessions, applies limits,
// and drives the warning → alarm → (optional) close flow.
import { randomUUID } from 'node:crypto'
import { closeGame, detect, getSimulated, setSimulated } from './detector'
import { allGames } from './customGames'
import { daily, logEvent, sessions, settings } from './store'
import { computeUsage, localDateKey, type Usage } from './time'
import { EXTENSION_MINUTES, type AlarmPhase, type Session } from '../shared/types'

const TICK_MS = 5_000
/** If we haven't seen the game for this long (PC asleep, app frozen), start a new session. */
const GAP_MS = 60_000
/** Sessions shorter than this are discarded as noise (e.g. a launcher flashing open). */
const MIN_SESSION_MS = 20_000

export interface EngineHooks {
  onChange(): void
  showAlarm(): void
  hideAlarm(): void
  notify(title: string, body: string): void
  onSessionStart?(appId: number): void
}

export interface AlarmState {
  phase: AlarmPhase
  startedAt: number | null
  closeAt: number | null
  reason: 'daily' | 'weekly' | null
}

let hooks: EngineHooks
let timer: NodeJS.Timeout | null = null
let ticking = false
let steamDetected = false
let running: { appId: number; name: string; since: number; simulated: boolean } | null = null
let alarm: AlarmState = { phase: 'none', startedAt: null, closeAt: null, reason: null }
let lastUsage: Usage | null = null

export function gameName(appId: number): string {
  return allGames().find((g) => g.appId === appId)?.name ?? (appId < 0 ? 'Your game' : `Steam game ${appId}`)
}

function today() {
  const key = localDateKey(Date.now())
  const d = daily.get().byDay[key] ?? { extensions: 0, warnedFor: -1 }
  return { key, ...d }
}

function setToday(patch: Partial<{ extensions: number; warnedFor: number }>): void {
  const t = today()
  daily.update((d) => {
    d.byDay[t.key] = { extensions: t.extensions, warnedFor: t.warnedFor, ...patch }
  })
}

function openSession(): Session | undefined {
  const list = sessions.get().list
  const last = list[list.length - 1]
  return last && last.end === null ? last : undefined
}

function closeSession(s: Session, at: number): void {
  sessions.update((store) => {
    s.end = Math.max(s.start, at)
    if (s.end - s.start < MIN_SESSION_MS) store.list = store.list.filter((x) => x.id !== s.id)
  })
  logEvent('session_end', { appId: s.appId, minutes: Math.round((s.end! - s.start) / 600) / 100, simulated: !!s.simulated })
}

/** Close a dangling session left by a crash or power loss, at the last moment we saw the game. */
function recoverSessions(): void {
  const s = openSession()
  if (s) closeSession(s, s.lastSeen)
}

export function usage(): Usage {
  const now = Date.now()
  lastUsage = computeUsage({
    sessions: sessions.get().list,
    limits: settings.get().limits,
    extensionsToday: today().extensions,
    extensionMinutes: EXTENSION_MINUTES,
    now
  })
  return lastUsage
}

function recordTick(appId: number | null, simulated: boolean, now: number): void {
  const cur = openSession()
  if (cur) {
    const gap = now - cur.lastSeen
    if (cur.appId === appId && gap < GAP_MS) {
      cur.lastSeen = now
      sessions.update(() => {})
      return
    }
    closeSession(cur, gap < GAP_MS ? now : cur.lastSeen)
  }
  if (appId !== null) {
    const s: Session = { id: randomUUID(), appId, name: gameName(appId), start: now, end: null, lastSeen: now, simulated }
    sessions.update((store) => store.list.push(s))
    logEvent('session_start', { appId, simulated })
    hooks.onSessionStart?.(appId)
  }
}

async function tick(): Promise<void> {
  if (ticking) return
  ticking = true
  try {
    const now = Date.now()
    const d = await detect()
    steamDetected = d.steamDetected
    recordTick(d.appId, d.simulated, now)
    const cur = openSession()
    running = cur ? { appId: cur.appId, name: cur.name, since: cur.start, simulated: !!cur.simulated } : null

    const u = usage()
    const lim = settings.get().limits
    const t = today()

    // Gentle heads-up before the limit.
    if (running && u.remainingMinutes !== null && u.remainingMinutes > 0 && u.remainingMinutes <= lim.warnMinutes && t.warnedFor !== t.extensions) {
      setToday({ warnedFor: t.extensions })
      hooks.notify(
        `${Math.ceil(u.remainingMinutes)} minutes left`,
        `You're close to your ${u.reason === 'weekly' ? 'weekly' : 'daily'} limit. A good moment to find a save point.`
      )
      logEvent('warning_shown', { remaining: Math.ceil(u.remainingMinutes), reason: u.reason })
    }

    // Alarm state machine.
    if (alarm.phase === 'none' && running && u.remainingMinutes !== null && u.remainingMinutes <= 0) {
      alarm = {
        phase: 'alarm',
        startedAt: now,
        closeAt: lim.forceClose ? now + lim.graceMinutes * 60_000 : null,
        reason: u.reason
      }
      logEvent('alarm_triggered', { appId: running.appId, reason: u.reason, forceClose: lim.forceClose })
      hooks.notify("Time's up", `You've reached your ${u.reason} limit. Save and quit when you can.`)
      hooks.showAlarm()
    } else if ((alarm.phase === 'alarm' || alarm.phase === 'closing') && !running) {
      logEvent('alarm_resolved', { seconds: Math.round((now - (alarm.startedAt ?? now)) / 1000), how: alarm.phase === 'closing' ? 'force_closed' : 'player_quit' })
      alarm = { ...alarm, phase: 'done' }
      setTimeout(() => {
        if (alarm.phase === 'done') {
          alarm = { phase: 'none', startedAt: null, closeAt: null, reason: null }
          hooks.hideAlarm()
          hooks.onChange()
        }
      }, 6000)
    } else if ((alarm.phase === 'alarm' || alarm.phase === 'closing') && running) {
      hooks.showAlarm() // keep it in front until the game is closed
      if (alarm.phase === 'alarm' && alarm.closeAt && now >= alarm.closeAt) {
        alarm = { ...alarm, phase: 'closing' }
        logEvent('force_close', { appId: running.appId })
        if (running.simulated) setSimulated(null)
        else void closeGame(running.appId)
      }
    }
  } catch (e) {
    console.error('tick failed', e)
  } finally {
    ticking = false
    hooks.onChange()
  }
}

export function startEngine(h: EngineHooks): void {
  hooks = h
  recoverSessions()
  void tick()
  timer = setInterval(() => void tick(), TICK_MS)
}

export function stopEngine(): void {
  if (timer) clearInterval(timer)
  const s = openSession()
  if (s) closeSession(s, Date.now())
}

/** PC going to sleep: end the session now; a new one starts on resume if the game is still open. */
export function onSuspend(): void {
  const s = openSession()
  if (s) closeSession(s, Date.now())
  logEvent('suspend')
}

export function onResume(): void {
  logEvent('resume')
  void tick()
}

export function refresh(): void {
  void tick()
}

export function engineState() {
  const u = lastUsage ?? usage()
  const t = today()
  const allowed = settings.get().limits.extensionsPerDay
  return {
    running,
    steamDetected,
    alarm,
    usage: {
      todayMinutes: u.todayMinutes,
      weekMinutes: u.weekMinutes,
      todayLimit: u.todayLimit,
      weekLimit: u.weekLimit,
      remainingMinutes: u.remainingMinutes,
      extensionsUsedToday: t.extensions,
      extensionsLeftToday: Math.max(0, allowed - t.extensions),
      isWeekendRules: u.isWeekendRules
    }
  }
}

export function requestExtension(phrase: string, expected: string): { ok: true } | { ok: false; error: string } {
  const t = today()
  const allowed = settings.get().limits.extensionsPerDay
  if (t.extensions >= allowed) return { ok: false, error: "You've used all of today's extensions." }
  if (phrase.trim().toLowerCase() !== expected.toLowerCase()) return { ok: false, error: 'Type the sentence exactly to confirm.' }
  setToday({ extensions: t.extensions + 1 })
  logEvent('override_used', { number: t.extensions + 1, reason: alarm.reason, secondsIntoAlarm: alarm.startedAt ? Math.round((Date.now() - alarm.startedAt) / 1000) : null })
  alarm = { phase: 'none', startedAt: null, closeAt: null, reason: null }
  hooks.hideAlarm()
  void tick()
  return { ok: true }
}

export function simulate(appId: number | null): void {
  setSimulated(appId)
  logEvent(appId ? 'simulate_start' : 'simulate_stop', appId ? { appId } : undefined)
  void tick()
}

export { getSimulated }
