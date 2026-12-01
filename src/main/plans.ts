// "Up next" plans: games the player intends to play in a later session.
// Pure helpers here; persistence lives in store.ts and wiring in index.ts.
import type { Plan, PlanWhen } from '../shared/types'
import { addDays, localDateKey, startOfDay } from './time'

/** The local date a plan is for. "This weekend" means the coming Friday (or today if it's Fri–Sun). */
export function planDate(when: PlanWhen, now: number): string | null {
  const today = startOfDay(now)
  if (when === 'today') return localDateKey(today)
  if (when === 'tomorrow') return localDateKey(addDays(today, 1))
  if (when === 'weekend') {
    const dow = new Date(today).getDay() // Sun=0 … Sat=6
    if (dow === 5 || dow === 6 || dow === 0) return localDateKey(today)
    return localDateKey(addDays(today, 5 - dow))
  }
  return null
}

export function upsertPlan(list: Plan[], p: { appId: number; name: string; when: PlanWhen }, now: number): Plan[] {
  const rest = list.filter((x) => x.appId !== p.appId)
  return [...rest, { ...p, date: planDate(p.when, now), addedAt: now }]
}

/** Plans whose day is today or tomorrow, whose game isn't installed, and that weren't reminded today. */
export function remindersDue(list: Plan[], isInstalled: (appId: number) => boolean | undefined, now: number): Plan[] {
  const today = localDateKey(now)
  const tomorrow = localDateKey(addDays(startOfDay(now), 1))
  return list.filter(
    (p) => p.date !== null && p.date <= tomorrow && isInstalled(p.appId) === false && p.remindedOn !== today
  )
}

/** Sort for display: dated plans soonest first, then "someday" by when they were added. */
export function sortPlans<T extends Plan>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    if (a.date && b.date) return a.date.localeCompare(b.date) || a.addedAt - b.addedAt
    if (a.date) return -1
    if (b.date) return 1
    return a.addedAt - b.addedAt
  })
}

/** Drop dated plans more than 3 days past their day (they're stale). */
export function pruneStale(list: Plan[], now: number): Plan[] {
  const cutoff = localDateKey(addDays(startOfDay(now), -3))
  return list.filter((p) => p.date === null || p.date >= cutoff)
}
