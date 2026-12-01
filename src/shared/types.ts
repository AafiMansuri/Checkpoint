// Types shared by the main process, preload and renderer.

export interface Limits {
  /** Daily limit in minutes on school/work nights (Sun–Thu). 0 = no daily limit. */
  weekdayMinutes: number
  /** Daily limit in minutes on Fri/Sat nights. 0 = no daily limit. */
  weekendMinutes: number
  /** Weekly budget in minutes (Mon–Sun). 0 = no weekly limit. */
  weeklyMinutes: number
  /** Warn this many minutes before a limit is reached. */
  warnMinutes: number
  /** Close the game automatically after the grace period. */
  forceClose: boolean
  /** Minutes to save and quit after the alarm starts. */
  graceMinutes: number
  /** How many 15-minute extensions are allowed per day. */
  extensionsPerDay: number
}

export interface Settings {
  steamId: string | null
  personaName: string | null
  avatarUrl: string | null
  onboarded: boolean
  limits: Limits
  /** Opt-in local event log for user testing. */
  eventLogEnabled: boolean
  launchAtLogin: boolean
  /** App IDs the user marked "Not for me"; never suggested. */
  hiddenGames: number[]
}

export interface Session {
  id: string
  appId: number
  name: string
  start: number // epoch ms
  end: number | null // null while open
  lastSeen: number // last tick we saw the game running
  simulated?: boolean
}

export interface OwnedGame {
  appId: number
  name: string
  playtimeForever: number // minutes
  playtime2Weeks: number // minutes
  lastPlayed: number // epoch seconds, 0 = unknown/never
  /** Where the game came from. Missing = owned (older caches). */
  source?: 'owned' | 'family' | 'installed'
  /** Fully installed on this PC. Undefined when we can't tell (no local Steam folder). */
  installed?: boolean
}

export type PlanWhen = 'today' | 'tomorrow' | 'weekend' | 'someday'

/** A game the player intends to play in a later session. */
export interface Plan {
  appId: number
  name: string
  when: PlanWhen
  /** Local date (YYYY-MM-DD) the plan is for; null for "someday". */
  date: string | null
  addedAt: number
  /** Local date the install reminder was last shown. */
  remindedOn?: string
}

export interface GameMeta {
  appId: number
  tags: string[] // top tags, most-voted first
  genres: string[]
  /** Steam store categories, e.g. "Single-player", "Online PvP", "Online Co-op". Missing in old caches. */
  categories?: string[]
  fetchedAt: number
  source: 'steamspy' | 'store' | 'none' | 'custom'
}

// ---------- Games added by the user (not from Steam) ----------
export type SessionStyle = 'quick' | 'medium' | 'long'
export type CustomMode = 'solo' | 'coop' | 'pvp'
export type CustomSource = 'manual' | 'epic' | 'gog' | 'riot'

/** How to start a custom game: open a launcher link, or run a program (optionally with arguments). */
export type LaunchSpec = { kind: 'uri'; target: string } | { kind: 'exe'; path: string; args?: string[] }

export interface CustomGame {
  /** Negative, so it never collides with a Steam App ID. */
  id: number
  name: string
  /** Program names to look for in the running-process list, lowercase (e.g. "valorant-win64-shipping.exe"). */
  processNames: string[]
  exePath: string | null
  launch: LaunchSpec | null
  source: CustomSource
  style: SessionStyle
  modes: CustomMode[]
  addedAt: number
  /** Changes whenever cover art is set, to bust the image cache. Null = no art. */
  artVersion: number | null
}

/** What the "Add a game" form sends. `artPath` is a local image to use as cover art. */
export interface CustomGameInput {
  id?: number
  name: string
  processNames: string[]
  exePath: string | null
  launch: LaunchSpec | null
  source: CustomSource
  style: SessionStyle
  modes: CustomMode[]
  artPath?: string | null
  removeArt?: boolean
}

/** A game found in another launcher's install data, ready to import. */
export interface FoundGame extends Omit<CustomGameInput, 'id' | 'artPath' | 'removeArt'> {
  key: string
}

/** A program with a window that's running right now. */
export interface RunningApp {
  processName: string
  path: string | null
  title: string
  suggestedName: string
}

export type AlarmPhase = 'none' | 'alarm' | 'closing' | 'done'

export interface AppState {
  settings: Settings
  hasKey: boolean
  keyEncryptionAvailable: boolean
  isWindows: boolean
  demoTools: boolean
  running: { appId: number; name: string; since: number; simulated: boolean } | null
  steamDetected: boolean // can we read Steam's running-game state on this OS?
  usage: {
    todayMinutes: number
    weekMinutes: number
    todayLimit: number | null // effective incl. extensions; null = unlimited
    weekLimit: number | null
    remainingMinutes: number | null // min of the two; null = unlimited
    extensionsUsedToday: number
    extensionsLeftToday: number
    isWeekendRules: boolean
  }
  alarm: {
    phase: AlarmPhase
    startedAt: number | null
    closeAt: number | null // when the game will be force-closed (if enabled)
    reason: 'daily' | 'weekly' | null
  }
  plans: (Plan & { installed: boolean | null })[]
  customGames: CustomGame[]
  /** Whether installed/not-installed status is available on this PC. */
  installKnown: boolean
  library: {
    count: number
    lastSync: number | null
    private: boolean
    ownedCount: number
    sharedCount: number
    familyApi: 'ok' | 'unavailable' | 'unknown'
    enrichDone: number
    enrichTotal: number
    error: string | null
  }
}

export interface Suggestion {
  appId: number
  name: string
  fitMinutes: [number, number] // typical session length range
  score: number
  reasons: string[]
  style: string // e.g. "Quick runs", "Story chapter"
  modes: string[] // badges, e.g. ["Solo", "Co-op"]
  shared: boolean // available through Steam Family Sharing
  installed: boolean | null // null = unknown on this PC
}

/** "Who's playing?" filter for suggestions. */
export type PlayMode = 'any' | 'solo' | 'friends' | 'competitive'

export interface DayTotal {
  date: string // YYYY-MM-DD local
  minutes: number
}

export interface HistoryData {
  days: DayTotal[] // last 14 days, oldest first
  topGames: { appId: number; name: string; minutes: number }[] // last 30 days
  sessions: Session[] // most recent 30
  insight: string | null
}

export interface LoggedEvent {
  t: number
  type: string
  data?: Record<string, unknown>
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string; code?: string }

export interface CheckpointApi {
  getState(): Promise<AppState>
  onState(cb: (s: AppState) => void): () => void
  // onboarding / steam
  setApiKey(key: string): Promise<Result<true>>
  removeApiKey(): Promise<void>
  setProfile(input: string): Promise<Result<{ steamId: string; personaName: string }>>
  syncLibrary(): Promise<Result<{ count: number; private: boolean }>>
  finishOnboarding(): Promise<void>
  // settings
  updateSettings(patch: Partial<Omit<Settings, 'limits'>> & { limits?: Partial<Limits> }): Promise<AppState>
  // library & suggestions
  getLibrary(): Promise<(OwnedGame & { meta: GameMeta | null })[]>
  suggest(minutes: number, mode: PlayMode): Promise<Suggestion[]>
  setHidden(appId: number, hidden: boolean): Promise<void>
  addPlan(appId: number, when: PlanWhen): Promise<void>
  removePlan(appId: number): Promise<void>
  installGame(appId: number): Promise<void>
  // games added by the user
  pickExe(): Promise<{ path: string; processName: string; suggestedName: string } | null>
  listRunningApps(): Promise<RunningApp[]>
  scanLaunchers(): Promise<FoundGame[]>
  pickArt(): Promise<string | null>
  saveCustomGame(input: CustomGameInput): Promise<Result<CustomGame>>
  importCustomGames(list: FoundGame[]): Promise<number>
  removeCustomGame(id: number): Promise<void>
  launchGame(appId: number, fromSuggestion: boolean): Promise<void>
  // alarm
  requestExtension(phrase: string): Promise<Result<true>>
  // history & testing
  getHistory(): Promise<HistoryData>
  exportEvents(): Promise<Result<string>>
  clearEvents(): Promise<void>
  submitFeedback(text: string): Promise<void>
  simulateStart(appId: number): Promise<void>
  simulateStop(): Promise<void>
  resetAllData(): Promise<void>
  openExternal(url: string): Promise<void>
}

export const EXTENSION_MINUTES = 15
export const EXTENSION_PHRASE = 'I choose to keep playing'
