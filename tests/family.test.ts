import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { installedApps, libraryFolders, localPlaytime } from '../src/main/localSteam'
import { mergeLibrary } from '../src/main/mergeLibrary'
import { parseVdf } from '../src/main/vdf'

const ME = '76561198000000001' // account id 39734273
const SIBLING = '76561198000000002'

describe('parseVdf', () => {
  it('parses nested objects, escapes and comments', () => {
    const v = parseVdf(`// comment\n"a"\n{\n\t"path"\t\t"D:\\\\Games\\\\Steam"\n\t"b" { "c" "1" }\n}`)
    expect(v).toEqual({ a: { path: 'D:\\Games\\Steam', b: { c: '1' } } })
  })
})

describe('local Steam files', () => {
  const root = mkdtempSync(join(tmpdir(), 'cp-steam-'))
  const lib2 = mkdtempSync(join(tmpdir(), 'cp-lib2-'))
  afterAll(() => {
    rmSync(root, { recursive: true, force: true })
    rmSync(lib2, { recursive: true, force: true })
  })
  mkdirSync(join(root, 'steamapps'), { recursive: true })
  mkdirSync(join(lib2, 'steamapps'), { recursive: true })
  writeFileSync(join(root, 'steamapps', 'libraryfolders.vdf'), `"libraryfolders"\n{\n "0" { "path" "${root.replace(/\\/g, '\\\\')}" }\n "1" { "path" "${lib2.replace(/\\/g, '\\\\')}" }\n}`)
  const manifest = (dir: string, id: number, name: string, owner: string) =>
    writeFileSync(join(dir, 'steamapps', `appmanifest_${id}.acf`), `"AppState"\n{\n "appid" "${id}"\n "name" "${name}"\n "installdir" "${name}"\n "LastOwner" "${owner}"\n}`)
  manifest(root, 1145360, 'Hades', ME)
  manifest(lib2, 1426210, 'It Takes Two', SIBLING) // shared by a family member, on a 2nd drive
  manifest(root, 228980, 'Steamworks Common Redistributables', ME)
  mkdirSync(join(root, 'userdata', '39734273', 'config'), { recursive: true })
  writeFileSync(
    join(root, 'userdata', '39734273', 'config', 'localconfig.vdf'),
    `"UserLocalConfigStore" { "Software" { "Valve" { "Steam" { "apps" { "1426210" { "LastPlayed" "1764000000" "Playtime" "300" "Playtime2wks" "45" } } } } } }`
  )

  it('finds every library folder and manifest, including other drives', () => {
    expect(libraryFolders(root)).toContain(lib2)
    const apps = installedApps(root)
    expect(apps.map((a) => a.name).sort()).toEqual(['Hades', 'It Takes Two', 'Steamworks Common Redistributables'])
    expect(apps.find((a) => a.appId === 1426210)?.lastOwner).toBe(SIBLING)
  })

  it('reads local playtime for the linked account', () => {
    expect(localPlaytime(root, ME).get(1426210)).toEqual({ lastPlayed: 1764000000, playtime: 300, playtime2Weeks: 45 })
  })

  it('merges owned, family and installed games without duplicates or tools', () => {
    const owned = [{ appId: 1145360, name: 'Hades', playtimeForever: 2400, playtime2Weeks: 0, lastPlayed: 0 }]
    const games = mergeLibrary(owned, null, installedApps(root), localPlaytime(root, ME), ME)
    expect(games).toHaveLength(2)
    expect(games.find((g) => g.appId === 1145360)?.source).toBe('owned')
    expect(games.find((g) => g.appId === 1426210)).toMatchObject({ source: 'family', playtimeForever: 300, playtime2Weeks: 45 })
  })

  it('uses the family list when Steam provides it, even for games not installed', () => {
    const family = [{ appId: 892970, name: 'Valheim', playtimeForever: 0, playtime2Weeks: 0, lastPlayed: 0 }]
    const games = mergeLibrary([], family, [], new Map(), ME)
    expect(games).toEqual([expect.objectContaining({ appId: 892970, source: 'family' })])
  })
})
