import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { matchRunning, metaFor, nameFromPath, nextId, normalize, ownedFromSessions } from '../src/main/customCore'
import { gogFromRegistry, scanEpic, scanRiot } from '../src/main/launchers'
import { suggest } from '../src/main/suggest'
import { modesFor } from '../src/shared/modes'
import type { CustomGame, CustomGameInput, Session } from '../src/shared/types'

const input = (p: Partial<CustomGameInput> = {}): CustomGameInput => ({ name: 'Hollow Knight', processNames: ['Hollow_Knight.exe'], exePath: 'C:\\Games\\HK\\hollow_knight.exe', launch: null, source: 'manual', style: 'medium', modes: ['solo'], ...p })

describe('custom games', () => {
  it('gives negative, unique ids and lowercases program names', () => {
    const a = normalize(input(), [], 1)
    expect(a.id).toBe(-1)
    expect(a.processNames).toEqual(['hollow_knight.exe'])
    const b = normalize(input({ name: 'Celeste', processNames: ['celeste.exe'] }), [a], 2)
    expect(b.id).toBe(-2)
    expect(nextId([a, b])).toBe(-3)
  })
  it('rejects empty names, missing programs and duplicates', () => {
    const a = normalize(input(), [], 1)
    expect(() => normalize(input({ name: '  ' }), [], 1)).toThrow(/name/)
    expect(() => normalize(input({ processNames: [] }), [], 1)).toThrow(/program/)
    expect(() => normalize(input({ name: 'Copy' }), [a], 1)).toThrow(/already uses/)
    // editing keeps the id and may reuse its own program name
    expect(normalize(input({ id: a.id, name: 'HK' }), [a], 5)).toMatchObject({ id: -1, name: 'HK', addedAt: 1 })
  })
  it('only allows Epic launch links, never arbitrary URIs', () => {
    expect(normalize(input({ launch: { kind: 'uri', target: 'https://evil.example' } }), [], 1).launch).toBeNull()
    const ok = 'com.epicgames.launcher://apps/Fortnite?action=launch&silent=true'
    expect(normalize(input({ launch: { kind: 'uri', target: ok } }), [], 1).launch).toEqual({ kind: 'uri', target: ok })
  })
  it('detects a running game by program name', () => {
    const g = normalize(input(), [], 1)
    expect(matchRunning([g], new Set(['explorer.exe', 'hollow_knight.exe']))?.id).toBe(-1)
    expect(matchRunning([g], new Set(['explorer.exe']))).toBeNull()
  })
  it('computes playtime from sessions and feeds the suggestion engine', () => {
    const now = Date.now()
    const g: CustomGame = { ...normalize(input({ name: 'VALORANT', processNames: ['valorant.exe'], style: 'medium', modes: ['pvp'] }), [], 1) }
    const s: Session[] = [{ id: '1', appId: g.id, name: g.name, start: now - 3 * 3600e3, end: now - 3600e3, lastSeen: now - 3600e3 }]
    const owned = ownedFromSessions(g, s, now)
    expect(owned).toMatchObject({ appId: -1, playtimeForever: 120, playtime2Weeks: 120 })
    const meta = metaFor(g)
    expect(modesFor(meta)).toMatchObject({ pvp: true, solo: false })
    const out = suggest(60, [owned], new Map([[g.id, meta]]), now, 'd', { mode: 'competitive' })
    expect(out[0]).toMatchObject({ appId: -1, name: 'VALORANT' })
  })
  it('names games from their program path', () => {
    expect(nameFromPath('C:\\Riot Games\\VALORANT\\live\\ShooterGame\\Binaries\\Win64\\VALORANT-Win64-Shipping.exe')).toBe('VALORANT')
    expect(nameFromPath('C:\\Epic\\Fortnite\\FortniteGame\\Binaries\\Win64\\FortniteClient-Win64-Shipping.exe')).toBe('Fortnite')
    expect(nameFromPath('D:\\Games\\Hollow Knight\\hollow_knight.exe')).toBe('Hollow Knight')
    expect(nameFromPath('D:\\Games\\Something\\bin\\game.exe')).toBe('Something')
    expect(nameFromPath('/Applications/Celeste.app/Contents/MacOS/Celeste')).toBe('Celeste')
  })
})

describe('launcher import', () => {
  const root = mkdtempSync(join(tmpdir(), 'cp-pd-'))
  afterAll(() => rmSync(root, { recursive: true, force: true }))
  const epic = join(root, 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests')
  mkdirSync(epic, { recursive: true })
  const item = (f: string, o: object) => writeFileSync(join(epic, f), JSON.stringify(o))
  item('a.item', { DisplayName: 'Fortnite', AppName: 'Fortnite', InstallLocation: 'C:\\Epic\\Fortnite', LaunchExecutable: 'FortniteGame\\Binaries\\Win64\\FortniteClient-Win64-Shipping.exe', AppCategories: ['public', 'games'] })
  item('b.item', { DisplayName: 'Half done', AppName: 'X', LaunchExecutable: 'x.exe', bIsIncompleteInstall: true })
  item('c.item', { DisplayName: 'Unreal Editor', AppName: 'UE', LaunchExecutable: 'ue.exe', AppCategories: ['applications'] })
  mkdirSync(join(root, 'Riot Games', 'Metadata', 'valorant.live'), { recursive: true })
  writeFileSync(join(root, 'Riot Games', 'RiotClientInstalls.json'), JSON.stringify({ rc_default: 'C:/Riot Games/Riot Client/RiotClientServices.exe' }))

  it('reads Epic manifests, skipping half-installed games and non-games', () => {
    const f = scanEpic(root)
    expect(f.map((x) => x.name)).toEqual(['Fortnite'])
    expect(f[0].processNames).toEqual(['fortniteclient-win64-shipping.exe'])
    expect(f[0].launch).toEqual({ kind: 'uri', target: 'com.epicgames.launcher://apps/Fortnite?action=launch&silent=true' })
  })
  it('finds installed Riot games and launches them through the Riot Client', () => {
    const f = scanRiot(root)
    expect(f.map((x) => x.name)).toEqual(['VALORANT'])
    expect(f[0].launch).toMatchObject({ kind: 'exe', args: ['--launch-product=valorant', '--launch-patchline=live'] })
  })
  it('parses GOG registry entries', () => {
    const reg = [
      'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\GOG.com\\Games\\1207658924',
      '    gameName    REG_SZ    The Witcher 3: Wild Hunt',
      '    exe    REG_SZ    D:\\GOG\\The Witcher 3\\bin\\x64\\witcher3.exe',
      ''
    ].join('\r\n')
    expect(gogFromRegistry(reg)).toEqual([expect.objectContaining({ name: 'The Witcher 3: Wild Hunt', processNames: ['witcher3.exe'], source: 'gog' })])
  })
})
