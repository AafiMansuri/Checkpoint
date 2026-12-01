import type { HistoryData, Session } from '../shared/types'
import { addDays, localDateKey, MIN, minutesInRange, startOfDay } from './time'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const PARTS: [number, string][] = [[5, 'mornings'], [12, 'afternoons'], [17, 'evenings'], [22, 'late nights']]

function partOfDay(h: number): string {
  let label = 'late nights'
  for (const [start, name] of PARTS) if (h >= start) label = name
  return label
}

/** "You play most on Sunday evenings": the busiest weekday + time-of-day over the last 4 weeks. */
export function insight(list: Session[], now: number): string | null {
  const from = addDays(startOfDay(now), -28)
  const buckets = new Map<string, number>()
  let total = 0
  for (const s of list) {
    const end = s.end ?? now
    for (let t = Math.max(s.start, from); t < end; t += MIN) {
      const d = new Date(t)
      const key = `${DAYS[d.getDay()]} ${partOfDay(d.getHours())}`
      buckets.set(key, (buckets.get(key) ?? 0) + 1)
      total++
    }
  }
  if (total < 180) return null // need ~3h of data before saying anything
  const [best, mins] = [...buckets.entries()].sort((a, b) => b[1] - a[1])[0]
  const share = Math.round((mins / total) * 100)
  return `You play most on ${best}: ${share}% of your playtime in the last 4 weeks.`
}

export function history(list: Session[], now: number): HistoryData {
  const today = startOfDay(now)
  const days = []
  for (let i = 13; i >= 0; i--) {
    const d = addDays(today, -i)
    days.push({ date: localDateKey(d), minutes: Math.round(minutesInRange(list, d, addDays(d, 1), now)) })
  }
  const since = addDays(today, -30)
  const per = new Map<number, { appId: number; name: string; minutes: number }>()
  for (const s of list) {
    const m = minutesInRange([s], since, now + 1, now)
    if (m <= 0) continue
    const e = per.get(s.appId) ?? { appId: s.appId, name: s.name, minutes: 0 }
    e.minutes += m
    per.set(s.appId, e)
  }
  const topGames = [...per.values()].sort((a, b) => b.minutes - a.minutes).slice(0, 5).map((g) => ({ ...g, minutes: Math.round(g.minutes) }))
  return { days, topGames, sessions: list.slice(-30).reverse(), insight: insight(list, now) }
}
