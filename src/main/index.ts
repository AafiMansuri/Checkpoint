import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, Notification, powerMonitor, protocol, shell, Tray } from 'electron'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { EXTENSION_PHRASE, type AppState, type CustomGameInput, type FoundGame, type Limits, type PlanWhen, type PlayMode, type Settings } from '../shared/types'
import { nameFromPath, normalize } from './customCore'
import { allGames, allMeta, findCustom, launchCustom, listRunningApps } from './customGames'
import { scanLaunchers } from './launchers'
import * as engine from './engine'
import { history } from './history'
import { enrichLibrary, enrichProgress, setMetaListener } from './metadata'
import { encryptionAvailable, hasKey, loadKey, removeKey, saveKey } from './secrets'
import { getFamilySharedGames, getOwnedGames, resolveProfile, SteamError, validateKey } from './steam'
import { installedApps, localPlaytime, steamRoot } from './localSteam'
import { mergeLibrary } from './mergeLibrary'
import { pruneStale, remindersDue, sortPlans, upsertPlan } from './plans'
import { customGames, defaultSettings, events, flushAll, library, logEvent, plans, resetAll, sessions, settings } from './store'
import { suggest } from './suggest'
import { localDateKey } from './time'

// ---- Environment: dev runs get their own data folder so they never touch a real install ----
function loadDotEnv(): void {
  const f = join(process.cwd(), '.env')
  if (app.isPackaged || !existsSync(f)) return
  for (const line of readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2]
  }
}
loadDotEnv()
const isDev = !app.isPackaged
const useDevData = process.env.CHECKPOINT_DEV_DATA ? process.env.CHECKPOINT_DEV_DATA === '1' : isDev
if (process.env.CHECKPOINT_DATA_DIR) app.setPath('userData', process.env.CHECKPOINT_DATA_DIR)
else if (useDevData) app.setPath('userData', join(app.getPath('appData'), 'Checkpoint-dev'))
const demoTools = isDev || process.env.CHECKPOINT_DEMO === '1' || process.argv.includes('--demo')

if (!app.requestSingleInstanceLock()) app.quit()

let mainWin: BrowserWindow | null = null
let alarmWin: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
let lastLibraryError: string | null = null

const iconPath = () => (app.isPackaged ? join(process.resourcesPath, 'icon.png') : join(__dirname, '../../resources/icon.png'))

function loadRenderer(win: BrowserWindow, hash: string): void {
  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}#${hash}`)
  else void win.loadFile(join(__dirname, '../renderer/index.html'), { hash })
}

const webPreferences = () => ({
  preload: join(__dirname, '../preload/index.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true
})

function createMainWindow(): void {
  mainWin = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 900,
    minHeight: 640,
    backgroundColor: '#0B0A12',
    title: 'Checkpoint',
    icon: iconPath(),
    autoHideMenuBar: true,
    show: false,
    webPreferences: webPreferences()
  })
  mainWin.once('ready-to-show', () => mainWin?.show())
  // Closing the window keeps tracking in the tray; quitting is explicit.
  mainWin.on('close', (e) => {
    if (!quitting) {
      e.preventDefault()
      mainWin?.hide()
      showTrayHintOnce()
    }
  })
  lockDownNavigation(mainWin)
  loadRenderer(mainWin, '/')
}

let trayHintShown = false
function showTrayHintOnce(): void {
  if (trayHintShown) return
  trayHintShown = true
  notify('Checkpoint is still running', 'It keeps tracking from the tray. Right-click the tray icon to quit.')
}

function createAlarmWindow(): BrowserWindow {
  const w = new BrowserWindow({
    width: 560,
    height: 620,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: false,
    alwaysOnTop: true,
    backgroundColor: '#0B0A12',
    title: "Checkpoint: Time's up",
    icon: iconPath(),
    show: false,
    // The chime must play without a click: the player is in a game, not in this window.
    webPreferences: { ...webPreferences(), autoplayPolicy: 'no-user-gesture-required' as const, backgroundThrottling: false }
  })
  w.setAlwaysOnTop(true, 'screen-saver')
  w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  // The alarm can't be dismissed by closing it, only by quitting the game or using an extension.
  w.on('close', (e) => {
    if (!quitting) e.preventDefault()
  })
  lockDownNavigation(w)
  loadRenderer(w, '/alarm')
  return w
}

function showAlarm(): void {
  if (!alarmWin || alarmWin.isDestroyed()) alarmWin = createAlarmWindow()
  const w = alarmWin
  const reveal = () => {
    if (!w.isVisible()) w.show()
    w.moveTop()
    w.flashFrame(true)
  }
  if (w.webContents.isLoading()) w.webContents.once('did-finish-load', reveal)
  else reveal()
}

function hideAlarm(): void {
  if (alarmWin && !alarmWin.isDestroyed()) {
    alarmWin.flashFrame(false)
    alarmWin.hide()
  }
}

function notify(title: string, body: string): void {
  if (Notification.isSupported()) new Notification({ title, body, icon: iconPath() }).show()
}

// Only allow opening a few known sites externally; never navigate the app windows elsewhere.
const EXTERNAL_ALLOW = [/^https:\/\/(steamcommunity\.com|store\.steampowered\.com|help\.steampowered\.com|github\.com)\//, /^steam:\/\/(rungameid|install)\/\d+$/, /^com\.epicgames\.launcher:\/\/apps\/[\w%.:-]+\?action=launch&silent=true$/]
function openExternalSafe(url: string): void {
  if (EXTERNAL_ALLOW.some((r) => r.test(url))) void shell.openExternal(url)
}
function lockDownNavigation(w: BrowserWindow): void {
  w.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url)
    return { action: 'deny' }
  })
  w.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(process.env.ELECTRON_RENDERER_URL ?? 'file://')) e.preventDefault()
  })
}

// ---- Installed status: re-read Steam's manifests now and then (cheap, local only) ----
let installKnown = false
async function refreshInstalled(): Promise<void> {
  const root = await steamRoot()
  if (!root) {
    installKnown = false
    return
  }
  const apps = installedApps(root)
  installKnown = apps.length > 0
  if (!installKnown) return
  const ok = new Map(apps.map((a) => [a.appId, a.installed]))
  let changed = false
  library.update((lib) => {
    for (const g of lib.games) {
      const now = ok.get(g.appId) ?? false
      if (g.installed !== now) {
        g.installed = now
        changed = true
      }
    }
  })
  if (changed) broadcast()
}

const PLAN_LABEL: Record<PlanWhen, string> = { today: 'later today', tomorrow: 'tomorrow', weekend: 'this weekend', someday: 'later' }

/** One reminder a day for planned games (today/tomorrow) that still aren't installed. */
function checkPlanReminders(): void {
  const now = Date.now()
  plans.update((p) => (p.list = pruneStale(p.list, now)))
  const installed = new Map(library.get().games.map((g) => [g.appId, g.installed]))
  const due = remindersDue(plans.get().list, (id) => installed.get(id), now)
  if (!due.length) return
  const today = localDateKey(now)
  for (const p of due) {
    notify(`Install ${p.name} ${p.date === today ? 'now' : 'tonight'}`, `It's planned for ${PLAN_LABEL[p.when]} but isn't installed yet. Start the download so it's ready to play.`)
    logEvent('plan_install_reminder', { appId: p.appId, when: p.when })
  }
  plans.update((p) => {
    for (const x of p.list) if (due.some((d) => d.appId === x.appId)) x.remindedOn = today
  })
}

// ---- Cover art for games the user added, served to the UI as cp-art://game/<id> ----
const artFile = (id: number) => join(app.getPath('userData'), 'art', `${-id}.jpg`)
function saveArt(id: number, src: string): void {
  const img = nativeImage.createFromPath(src)
  if (img.isEmpty()) throw new Error("That image couldn't be read. Try a JPG or PNG.")
  const { width } = img.getSize()
  const out = width > 600 ? img.resize({ width: 600, quality: 'best' }) : img
  mkdirSync(join(app.getPath('userData'), 'art'), { recursive: true })
  writeFileSync(artFile(id), out.toJPEG(85))
}
protocol.registerSchemesAsPrivileged([{ scheme: 'cp-art', privileges: { standard: true, secure: true, supportFetchAPI: true } }])

function buildState(): AppState {
  const e = engine.engineState()
  const lib = library.get()
  const p = enrichProgress()
  return {
    settings: settings.get(),
    hasKey: hasKey(),
    keyEncryptionAvailable: encryptionAvailable(),
    isWindows: process.platform === 'win32',
    demoTools,
    running: e.running,
    steamDetected: e.steamDetected,
    usage: e.usage,
    alarm: e.alarm,
    installKnown,
    customGames: customGames.get().list,
    plans: sortPlans(plans.get().list).map((p) => {
      if (p.appId < 0) return { ...p, installed: null }
      const g = lib.games.find((x) => x.appId === p.appId)
      return { ...p, installed: installKnown ? g?.installed ?? false : null }
    }),
    library: {
      count: lib.games.length,
      ownedCount: lib.games.filter((g) => (g.source ?? 'owned') === 'owned').length,
      sharedCount: lib.games.filter((g) => g.source === 'family').length,
      familyApi: lib.familyApi ?? 'unknown',
      lastSync: lib.lastSync,
      private: lib.private,
      enrichDone: p.done,
      enrichTotal: p.total,
      error: lastLibraryError
    }
  }
}

function broadcast(): void {
  const s = buildState()
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('state', s)
  updateTray(s)
}

function fmt(min: number): string {
  const m = Math.max(0, Math.floor(min))
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`
}

let lastTrayLabel = ''
function updateTray(s: AppState): void {
  if (!tray) return
  const rem = s.usage.remainingMinutes
  const label = rem === null ? 'No limit set' : rem > 0 ? `${fmt(rem)} left today` : 'Limit reached'
  const playing = s.running ? `Playing: ${s.running.name}` : 'Not playing'
  tray.setToolTip(`Checkpoint: ${label}`)
  const key = label + playing
  if (key === lastTrayLabel) return
  lastTrayLabel = key
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label, enabled: false },
      { label: playing, enabled: false },
      { type: 'separator' },
      { label: 'Open Checkpoint', click: () => showMain() },
      { label: 'Quit Checkpoint', click: () => quit() }
    ])
  )
}

function showMain(): void {
  if (!mainWin || mainWin.isDestroyed()) createMainWindow()
  else {
    mainWin.show()
    mainWin.focus()
  }
}

function quit(): void {
  quitting = true
  app.quit()
}

function errorResult(e: unknown) {
  if (e instanceof SteamError) return { ok: false as const, error: e.message, code: e.code }
  return { ok: false as const, error: e instanceof Error ? e.message : String(e) }
}

async function syncLibrary() {
  const key = loadKey()
  const steamId = settings.get().steamId
  if (!key || !steamId) return { ok: false as const, error: 'Add your API key and profile first.' }
  try {
    const r = await getOwnedGames(key, steamId)
    // Family Sharing games aren't "owned", so the API skips them. Look in two more places.
    const family = await getFamilySharedGames(key, steamId)
    const root = await steamRoot()
    const installed = root ? installedApps(root) : []
    const local = root ? localPlaytime(root, steamId) : new Map()
    const owned = r.private ? library.get().games.filter((g) => (g.source ?? 'owned') === 'owned') : r.games
    const games = mergeLibrary(owned, family, installed, local, steamId)
    const shared = games.filter((g) => g.source === 'family').length
    library.set({ games, lastSync: Date.now(), private: r.private, familyApi: family ? 'ok' : 'unavailable' })
    lastLibraryError = null
    logEvent('library_sync', { owned: r.games.length, shared, installedOnly: games.length - r.games.length - shared, private: r.private, familyApi: !!family, steamFolderFound: !!root })
    installKnown = installed.length > 0
    void enrichLibrary()
    broadcast()
    return { ok: true as const, value: { count: r.games.length, private: r.private } }
  } catch (e) {
    lastLibraryError = e instanceof Error ? e.message : String(e)
    broadcast()
    return errorResult(e)
  }
}

function clampLimits(l: Limits): Limits {
  const n = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number(v) || 0)))
  return {
    weekdayMinutes: n(l.weekdayMinutes, 0, 1440),
    weekendMinutes: n(l.weekendMinutes, 0, 1440),
    weeklyMinutes: n(l.weeklyMinutes, 0, 10080),
    warnMinutes: n(l.warnMinutes, 1, 60),
    forceClose: !!l.forceClose,
    graceMinutes: n(l.graceMinutes, 1, 30),
    extensionsPerDay: n(l.extensionsPerDay, 0, 5)
  }
}

function registerIpc(): void {
  ipcMain.handle('getState', () => buildState())

  ipcMain.handle('setApiKey', async (_e, key: string) => {
    const k = String(key ?? '').trim()
    try {
      await validateKey(k)
      saveKey(k)
      logEvent('key_saved')
      broadcast()
      return { ok: true, value: true }
    } catch (e) {
      return errorResult(e)
    }
  })
  ipcMain.handle('removeApiKey', () => {
    removeKey()
    logEvent('key_removed')
    broadcast()
  })
  ipcMain.handle('setProfile', async (_e, input: string) => {
    const key = loadKey()
    if (!key) return { ok: false, error: 'Add your API key first.' }
    try {
      const p = await resolveProfile(key, String(input ?? ''))
      settings.update((s) => {
        s.steamId = p.steamId
        s.personaName = p.personaName
        s.avatarUrl = p.avatarUrl
      })
      broadcast()
      return { ok: true, value: { steamId: p.steamId, personaName: p.personaName } }
    } catch (e) {
      return errorResult(e)
    }
  })
  ipcMain.handle('syncLibrary', () => syncLibrary())
  ipcMain.handle('finishOnboarding', () => {
    settings.update((s) => (s.onboarded = true))
    logEvent('onboarding_complete', { limits: settings.get().limits })
    engine.refresh()
    broadcast()
  })

  ipcMain.handle('updateSettings', (_e, patch: Partial<Settings> & { limits?: Partial<Limits> }) => {
    settings.update((s) => {
      if (patch.limits) s.limits = clampLimits({ ...s.limits, ...patch.limits })
      if (typeof patch.eventLogEnabled === 'boolean') s.eventLogEnabled = patch.eventLogEnabled
      if (typeof patch.launchAtLogin === 'boolean') {
        s.launchAtLogin = patch.launchAtLogin
        if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: patch.launchAtLogin, args: ['--hidden'] })
      }
      if (patch.onboarded === false) s.onboarded = false
    })
    if (patch.limits) logEvent('limits_changed', { limits: settings.get().limits })
    engine.refresh()
    const s = buildState()
    broadcast()
    return s
  })

  ipcMain.handle('getLibrary', () => {
    const meta = allMeta()
    return allGames()
      .map((g) => ({ ...g, meta: meta.get(g.appId) ?? null }))
      .sort((a, b) => b.lastPlayed - a.lastPlayed || b.playtimeForever - a.playtimeForever)
  })
  ipcMain.handle('suggest', (_e, minutes: number, mode: PlayMode) => {
    const m = Math.max(5, Math.min(600, Math.round(Number(minutes) || 60)))
    const pm: PlayMode = ['any', 'solo', 'friends', 'competitive'].includes(mode) ? mode : 'any'
    const metaMap = allMeta()
    const hidden = new Set(settings.get().hiddenGames)
    const out = suggest(m, allGames(), metaMap, Date.now(), localDateKey(Date.now()), { mode: pm, hidden })
    logEvent('suggestions_shown', { minutes: m, mode: pm, appIds: out.map((s) => s.appId) })
    return out
  })
  ipcMain.handle('setHidden', (_e, appId: number, hidden: boolean) => {
    const id = Math.floor(Number(appId))
    if (!id) return
    settings.update((s) => {
      const set = new Set(s.hiddenGames)
      if (hidden) set.add(id)
      else set.delete(id)
      s.hiddenGames = [...set]
    })
    logEvent(hidden ? 'suggestion_hidden' : 'suggestion_unhidden', { appId: id })
    broadcast()
  })
  ipcMain.handle('addPlan', (_e, appId: number, when: PlanWhen) => {
    const id = Math.floor(Number(appId))
    const w: PlanWhen = ['today', 'tomorrow', 'weekend', 'someday'].includes(when) ? when : 'someday'
    const g = allGames().find((x) => x.appId === id)
    if (!g) return
    plans.update((p) => (p.list = upsertPlan(p.list, { appId: id, name: g.name, when: w }, Date.now())))
    logEvent('plan_added', { appId: id, when: w, installed: g.installed ?? null })
    checkPlanReminders()
    broadcast()
  })
  ipcMain.handle('removePlan', (_e, appId: number) => {
    const id = Math.floor(Number(appId))
    plans.update((p) => (p.list = p.list.filter((x) => x.appId !== id)))
    logEvent('plan_removed', { appId: id })
    broadcast()
  })
  ipcMain.handle('installGame', (_e, appId: number) => {
    const id = Math.floor(Number(appId))
    if (!id) return
    logEvent('install_requested', { appId: id })
    openExternalSafe(`steam://install/${id}`)
  })
  ipcMain.handle('launchGame', (_e, appId: number, fromSuggestion: boolean) => {
    const id = Math.floor(Number(appId))
    if (!id) return
    logEvent(fromSuggestion ? 'suggestion_accepted' : 'game_launched', { appId: id })
    if (id < 0) {
      const g = findCustom(id)
      if (g && !launchCustom(g, openExternalSafe)) notify(`Couldn't start ${g.name}`, 'Its program file was moved or uninstalled. Edit the game in your Library to pick it again.')
      return
    }
    openExternalSafe(`steam://rungameid/${id}`)
  })

  // ---- Games added by the user ----
  ipcMain.handle('pickExe', async () => {
    const win = process.platform === 'win32'
    const r = await dialog.showOpenDialog({
      title: 'Choose the game\'s program',
      properties: ['openFile'],
      filters: win ? [{ name: 'Programs', extensions: ['exe'] }] : [{ name: 'Applications', extensions: ['app'] }, { name: 'All files', extensions: ['*'] }]
    })
    const p = r.filePaths[0]
    if (r.canceled || !p) return null
    // On macOS an .app is a folder; its running process is named after the bundle.
    const processName = (p.endsWith('.app') ? basename(p, '.app') : basename(p)).toLowerCase()
    return { path: p, processName, suggestedName: nameFromPath(p) }
  })
  ipcMain.handle('listRunningApps', () => listRunningApps())
  ipcMain.handle('scanLaunchers', () => scanLaunchers(customGames.get().list))
  ipcMain.handle('pickArt', async () => {
    const r = await dialog.showOpenDialog({ title: 'Choose cover art', properties: ['openFile'], filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }] })
    return r.canceled ? null : r.filePaths[0] ?? null
  })
  ipcMain.handle('saveCustomGame', (_e, input: CustomGameInput) => {
    try {
      const g = normalize(input, customGames.get().list, Date.now())
      if (input.removeArt) {
        rmSync(artFile(g.id), { force: true })
        g.artVersion = null
      }
      if (input.artPath) {
        saveArt(g.id, String(input.artPath))
        g.artVersion = Date.now()
      }
      customGames.update((c) => {
        c.list = [...c.list.filter((x) => x.id !== g.id), g]
      })
      logEvent(input.id === undefined ? 'custom_game_added' : 'custom_game_edited', { source: g.source, style: g.style, modes: g.modes })
      engine.refresh()
      broadcast()
      return { ok: true, value: g }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })
  ipcMain.handle('importCustomGames', (_e, list: FoundGame[]) => {
    let added = 0
    for (const f of (Array.isArray(list) ? list : []).slice(0, 200)) {
      try {
        const g = normalize({ ...f, id: undefined }, customGames.get().list, Date.now())
        customGames.update((c) => c.list.push(g))
        added++
      } catch {
        /* skip duplicates or bad entries */
      }
    }
    logEvent('custom_games_imported', { count: added })
    engine.refresh()
    broadcast()
    return added
  })
  ipcMain.handle('removeCustomGame', (_e, id: number) => {
    const n = Math.floor(Number(id))
    if (n >= 0) return
    customGames.update((c) => (c.list = c.list.filter((g) => g.id !== n)))
    plans.update((p) => (p.list = p.list.filter((x) => x.appId !== n)))
    rmSync(artFile(n), { force: true })
    logEvent('custom_game_removed')
    broadcast()
  })

  ipcMain.handle('requestExtension', (_e, phrase: string) => {
    const r = engine.requestExtension(String(phrase ?? ''), EXTENSION_PHRASE)
    broadcast()
    return r.ok ? { ok: true, value: true } : r
  })

  ipcMain.handle('getHistory', () => history(sessions.get().list, Date.now()))
  ipcMain.handle('exportEvents', async () => {
    const r = await dialog.showSaveDialog({
      title: 'Export event log',
      defaultPath: `checkpoint-events-${localDateKey(Date.now())}.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    if (r.canceled || !r.filePath) return { ok: false, error: 'cancelled' }
    // The export contains events only: no API key, no Steam ID.
    const payload = { app: 'Checkpoint', version: app.getVersion(), platform: process.platform, exportedAt: new Date().toISOString(), events: events.get().list }
    writeFileSync(r.filePath, JSON.stringify(payload, null, 2))
    return { ok: true, value: r.filePath }
  })
  ipcMain.handle('clearEvents', () => events.set({ list: [] }))
  ipcMain.handle('submitFeedback', (_e, text: string) => {
    const t = String(text ?? '').slice(0, 5000).trim()
    if (t) logEvent('feedback', { text: t }, true)
  })
  ipcMain.handle('simulateStart', (_e, appId: number) => {
    if (demoTools) engine.simulate(Math.floor(Number(appId)) || null)
  })
  ipcMain.handle('simulateStop', () => engine.simulate(null))
  ipcMain.handle('resetAllData', () => {
    engine.simulate(null)
    resetAll()
    settings.set(defaultSettings())
    broadcast()
  })
  ipcMain.handle('openExternal', (_e, url: string) => openExternalSafe(String(url)))
}

app.on('second-instance', () => showMain())

app.whenReady().then(() => {
  protocol.handle('cp-art', (req) => {
    const id = Number(new URL(req.url).pathname.slice(1))
    const f = Number.isInteger(id) && id < 0 ? artFile(id) : ''
    return f && existsSync(f) ? net.fetch(pathToFileURL(f).href) : new Response('Not found', { status: 404 })
  })
  if (process.platform === 'win32') app.setAppUserModelId('app.checkpoint.companion')
  Menu.setApplicationMenu(null)
  registerIpc()
  setMetaListener(() => broadcast())

  const img = nativeImage.createFromPath(iconPath()).resize({ width: 16, height: 16 })
  tray = new Tray(img)
  tray.on('click', () => showMain())

  engine.startEngine({
    onChange: broadcast,
    showAlarm,
    hideAlarm,
    notify,
    // Playing a planned game completes the plan.
    onSessionStart: (appId) => {
      if (!plans.get().list.some((p) => p.appId === appId)) return
      plans.update((p) => (p.list = p.list.filter((x) => x.appId !== appId)))
      logEvent('plan_played', { appId })
    }
  })
  void refreshInstalled().then(checkPlanReminders)
  setInterval(() => void refreshInstalled().then(checkPlanReminders), 2 * 60_000)
  powerMonitor.on('suspend', () => engine.onSuspend())
  powerMonitor.on('resume', () => engine.onResume())

  if (!process.argv.includes('--hidden') || !settings.get().onboarded) createMainWindow()

  // Refresh the library in the background if it's more than 6 hours old.
  const last = library.get().lastSync ?? 0
  if (settings.get().onboarded && Date.now() - last > 6 * 3600 * 1000) void syncLibrary()
  else if (settings.get().onboarded) void enrichLibrary()
})

app.on('before-quit', () => {
  quitting = true
  engine.stopEngine()
  flushAll()
})

// Stay alive in the tray when all windows are closed.
app.on('window-all-closed', () => {})
