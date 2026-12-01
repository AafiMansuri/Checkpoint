// Pure time/usage helpers (no Electron imports, so they are unit-testable).
import type { Limits, Session } from '../shared/types'

export const MIN = 60_000

export function startOfDay(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function addDays(t: number, n: number): number {
  const d = new Date(t)
  d.setDate(d.getDate() + n)
  return d.getTime()
}

/** Weeks start on Monday, local time. */
export function startOfWeek(t: number): number {
  const day = startOfDay(t)
  const dow = (new Date(day).getDay() + 6) % 7 // Mon=0 … Sun=6
  return addDays(day, -dow)
}

export function localDateKey(t: number): string {
  const d = new Date(t)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** "School night" rules: Fri and Sat nights use the weekend limit. */
export function isWeekendRules(t: number): boolean {
  const dow = new Date(t).getDay()
  return dow === 5 || dow === 6
}

/** Minutes of play that fall inside [from, to). Open sessions count up to `now`. */
export function minutesInRange(sessions: Session[], from: number, to: number, now: number): number {
  let ms = 0
  for (const s of sessions) {
    const end = s.end ?? now
    const a = Math.max(s.start, from)
    const b = Math.min(end, to)
    if (b > a) ms += b - a
  }
  return ms / MIN
}

export interface UsageInput {
  sessions: Session[]
  limits: Limits
  extensionsToday: number
  extensionMinutes: number
  now: number
}

export interface Usage {
  todayMinutes: number
  weekMinutes: number
  todayLimit: number | null
  weekLimit: number | null
  remainingMinutes: number | null
  reason: 'daily' | 'weekly' | null // which limit is the binding one
  isWeekendRules: boolean
}

export function computeUsage({ sessions, limits, extensionsToday, extensionMinutes, now }: UsageInput): Usage {
  const day = startOfDay(now)
  const week = startOfWeek(now)
  const todayMinutes = minutesInRange(sessions, day, addDays(day, 1), now)
  const weekMinutes = minutesInRange(sessions, week, addDays(week, 7), now)
  const weekend = isWeekendRules(now)
  const extra = extensionsToday * extensionMinutes

  const baseDaily = weekend ? limits.weekendMinutes : limits.weekdayMinutes
  const todayLimit = baseDaily > 0 ? baseDaily + extra : null
  const weekLimit = limits.weeklyMinutes > 0 ? limits.weeklyMinutes + extra : null

  const remDay = todayLimit === null ? null : todayLimit - todayMinutes
  const remWeek = weekLimit === null ? null : weekLimit - weekMinutes
  let remainingMinutes: number | null = null
  let reason: Usage['reason'] = null
  if (remDay !== null && (remWeek === null || remDay <= remWeek)) {
    remainingMinutes = remDay
    reason = 'daily'
  } else if (remWeek !== null) {
    remainingMinutes = remWeek
    reason = 'weekly'
  }
  return { todayMinutes, weekMinutes, todayLimit, weekLimit, remainingMinutes, reason, isWeekendRules: weekend }
}
