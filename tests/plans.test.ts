import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { installedApps } from '../src/main/localSteam'
import { mergeLibrary } from '../src/main/mergeLibrary'
import { planDate, pruneStale, remindersDue, sortPlans, upsertPlan } from '../src/main/plans'
import { suggest } from '../src/main/suggest'
import type { GameMeta, OwnedGame, Plan } from '../src/shared/types'

const at = (s: string) => new Date(s).getTime()
const WED = at('2026-12-02T18:00:00')

describe('planDate', () => {
  it('maps choices to local dates', () => {
    expect(planDate('today', WED)).toBe('2026-12-02')
    expect(planDate('tomorrow', WED)).toBe('2026-12-03')
    expect(planDate('weekend', WED)).toBe('2026-12-04') // coming Friday
    expect(planDate('weekend', at('2026-12-05T10:00:00'))).toBe('2026-12-05') // already Saturday
    expect(planDate('someday', WED)).toBeNull()
  })
})

describe('plans', () => {
  const plan = (appId: number, when: Plan['when'], extra: Partial<Plan> = {}): Plan => ({ appId, name: `G${appId}`, when, date: planDate(when, WED), addedAt: appId, ...extra })

  it('re-planning a game replaces the old plan', () => {
    const list = upsertPlan([plan(1, 'weekend')], { appId: 1, name: 'G1', when: 'tomorrow' }, WED)
    expect(list).toHaveLength(1)
    expect(list[0].date).toBe('2026-12-03')
  })
  it('reminds once a day, only for soon plans that are not installed', () => {
    const list = [plan(1, 'tomorrow'), plan(2, 'weekend'), plan(3, 'today'), plan(4, 'today', { remindedOn: '2026-12-02' }), plan(5, 'someday')]
    const installed = (id: number) => (id === 3 ? true : false)
    expect(remindersDue(list, installed, WED).map((p) => p.appId)).toEqual([1])
  })
  it('never reminds when install status is unknown', () => {
    expect(remindersDue([plan(1, 'today')], () => undefined, WED)).toEqual([])
  })
  it('sorts soonest first and drops stale plans', () => {
    const list = [plan(5, 'someday'), plan(2, 'weekend'), plan(1, 'today'), plan(9, 'today', { date: '2026-11-20' })]
    expect(sortPlans(pruneStale(list, WED)).map((p) => p.appId)).toEqual([1, 2, 5])
  })
})

describe('installed status', () => {
  const root = mkdtempSync(join(tmpdir(), 'cp-inst-'))
  afterAll(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, 'steamapps'), { recursive: true })
  const manifest = (id: number, flags: number) =>
    writeFileSync(join(root, 'steamapps', `appmanifest_${id}.acf`), `"AppState" { "appid" "${id}" "name" "G${id}" "installdir" "G${id}" "StateFlags" "${flags}" }`)
  manifest(1, 4) // fully installed
  manifest(2, 1026) // downloading / update required

  it('reads StateFlags and marks owned games that are missing', () => {
    const apps = installedApps(root)
    expect(apps.find((a) => a.appId === 1)?.installed).toBe(true)
    expect(apps.find((a) => a.appId === 2)?.installed).toBe(false)
    const owned: OwnedGame[] = [1, 2, 3].map((appId) => ({ appId, name: `G${appId}`, playtimeForever: 60, playtime2Weeks: 0, lastPlayed: 0 }))
    const lib = mergeLibrary(owned, null, apps, new Map(), '1')
    expect(lib.map((g) => [g.appId, g.installed])).toEqual([[1, true], [2, false], [3, false]])
  })

  it('ranks not-installed games lower for a session right now', () => {
    const meta = (appId: number): GameMeta => ({ appId, tags: ['Roguelike'], genres: [], categories: ['Single-player'], fetchedAt: 0, source: 'steamspy' })
    const games: OwnedGame[] = [
      { appId: 1, name: 'Installed', playtimeForever: 60, playtime2Weeks: 0, lastPlayed: 0, installed: true },
      { appId: 2, name: 'Missing', playtimeForever: 60, playtime2Weeks: 0, lastPlayed: 0, installed: false }
    ]
    const out = suggest(30, games, new Map([[1, meta(1)], [2, meta(2)]]), WED, 'd')
    expect(out[0].name).toBe('Installed')
    expect(out[1]).toMatchObject({ installed: false })
    expect(out[1].reasons.join(' ')).toMatch(/not installed/i)
  })
})
