import { describe, expect, it } from 'vitest'
import { computeUsage, minutesInRange, startOfWeek, isWeekendRules } from '../src/main/time'
import type { Limits, Session } from '../src/shared/types'

const limits: Limits = { weekdayMinutes: 60, weekendMinutes: 120, weeklyMinutes: 300, warnMinutes: 10, forceClose: false, graceMinutes: 5, extensionsPerDay: 2 }
const at = (s: string) => new Date(s).getTime()
const sess = (start: string, end: string | null, appId = 1): Session => ({ id: start, appId, name: 'G', start: at(start), end: end ? at(end) : null, lastSeen: at(start) })

describe('time', () => {
  it('weeks start on Monday', () => {
    expect(new Date(startOfWeek(at('2026-12-03T10:00:00'))).getDay()).toBe(1) // Thursday → Monday
    expect(new Date(startOfWeek(at('2026-12-06T10:00:00'))).getDate()).toBe(30) // Sunday → previous Monday (Nov 30)
  })
  it('Fri and Sat use weekend rules', () => {
    expect(isWeekendRules(at('2026-12-04T20:00:00'))).toBe(true) // Fri
    expect(isWeekendRules(at('2026-12-06T20:00:00'))).toBe(false) // Sun = school night
  })
  it('splits sessions that cross midnight', () => {
    const s = [sess('2026-12-01T23:30:00', '2026-12-02T00:45:00')]
    expect(minutesInRange(s, at('2026-12-02T00:00:00'), at('2026-12-03T00:00:00'), at('2026-12-02T12:00:00'))).toBe(45)
  })
  it('counts open sessions up to now and picks the binding limit', () => {
    const now = at('2026-12-02T20:50:00') // Wednesday
    const u = computeUsage({ sessions: [sess('2026-12-02T20:00:00', null)], limits, extensionsToday: 0, extensionMinutes: 15, now })
    expect(u.todayMinutes).toBe(50)
    expect(u.remainingMinutes).toBe(10)
    expect(u.reason).toBe('daily')
  })
  it('weekly budget can be the binding limit, and extensions add time', () => {
    const now = at('2026-12-04T18:00:00') // Friday
    const s = [sess('2026-11-30T10:00:00', '2026-11-30T14:50:00')] // 290 min on Monday
    const u = computeUsage({ sessions: s, limits, extensionsToday: 1, extensionMinutes: 15, now })
    expect(u.reason).toBe('weekly')
    expect(u.remainingMinutes).toBe(25)
  })
})
