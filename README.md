# Checkpoint

A desktop companion for your Steam library that helps you game in a way that's both healthy and fun.

- **Tracks your playtime** automatically while you play Steam games.
- **Holds you to limits you set**, with a heads-up before the limit, an alarm when it's reached, and an optional auto-close after a grace period to save.
- **Suggests what to play** from your own library based on how much time you have, with a short reason for each pick.

Everything runs locally. There is no server, no account and no sync. You bring your own Steam API key, which is stored encrypted and only ever sent to `api.steampowered.com`.

> Testers: see **[TESTER_GUIDE.md](TESTER_GUIDE.md)** for setup steps.

## Install

Download `Checkpoint-Setup-x.y.z.exe` from the [Releases](../../releases) page and run it. Windows SmartScreen may warn because the installer isn't code-signed. Click **More info → Run anyway**.

## Build from source

Requires Node 20+ and Git.

```bash
git clone <this repo>
cd checkpoint
npm install
npm run dev        # run in development (hot reload)
npm test           # unit tests for limits/usage and suggestions
npm run dist:win   # build the Windows installer into release/
```

### Separate environments

- All dependencies install into the project's own `node_modules`; nothing is installed globally. The Node version is pinned in `.nvmrc` (`nvm use`).
- **Dev runs use their own data folder** (`%APPDATA%\Checkpoint-dev` on Windows, `~/Library/Application Support/Checkpoint-dev` on macOS), so testing with tiny limits never touches an installed copy's data.
- Copy `.env.example` to `.env` for dev switches. `CHECKPOINT_DATA_DIR=<folder>` points the app at any folder, which is handy for keeping separate test profiles.

## How it works

| Piece | Where | Notes |
|---|---|---|
| Game detection | `src/main/detector.ts` | Polls `HKCU\Software\Valve\Steam\RunningAppID` every 5 s (Windows). |
| Sessions & limits | `src/main/engine.ts`, `src/main/time.ts` | Sessions are clipped to day/week boundaries, so play past midnight counts on the right day. A sleep or a gap of over 60 s ends the session. A crash closes it at the last time it was seen. |
| Alarm | `src/renderer/src/screens/Alarm.tsx` | An always-on-top window with a soft chime that slowly gets louder and keeps going until the game closes. |
| Force-close (optional) | `closeGame()` in `detector.ts` | Finds the game's install folder from Steam's manifests and asks its processes to close (like clicking X, so games can prompt to save). Forces them only if they're still open 10 s later. |
| Suggestions | `src/main/suggest.ts` | Each Steam tag maps to a typical session length (e.g. *Roguelike* 15–60 min, *Open World* 60–240 min). Games are scored by fit, then by personal signals: playing lately, old favorites, untouched backlog. A "Who's playing?" filter (Anything / Just me / With friends / Competitive) narrows by play mode. Online matches get ~10 min of queue time added and rank lower in short windows unless you pick Competitive, since they can't be paused. "Not for me" hides a game from suggestions (undo from the Library). |
| Family Sharing | `src/main/localSteam.ts`, `src/main/mergeLibrary.ts` | Shared games aren't "owned", so `GetOwnedGames` skips them. Checkpoint first tries Steam's undocumented family endpoints with your key. It always also reads the Steam client's local files: `appmanifest_*.acf` for installed games (`LastOwner` marks shared ones) and `userdata/<id>/config/localconfig.vdf` for playtime. |
| Installed status & Up next | `src/main/plans.ts`, `refreshInstalled()` in `src/main/index.ts` | Steam's manifests are re-read every 2 min (`StateFlags` tells fully installed apart from downloading). Games that aren't installed show **Install** (opens `steam://install/<id>`) and rank lower for a session right now. Games can be planned for *later today / tomorrow / this weekend / someday*. Home shows them under **Up next**, a once-a-day notification reminds you to install a game planned for today or tomorrow, and launching a planned game clears its plan. |
| Play modes | `src/shared/modes.ts` | Solo / co-op / local co-op / PvP / MMO, from Steam store categories, with SteamSpy tags as a fallback. |
| Metadata | `src/main/metadata.ts` | Tags from SteamSpy plus genres and play-mode categories from the Steam store, fetched slowly in the background (backing off if rate-limited) and cached locally for offline use. No API key is sent. |
| Storage | `src/main/store.ts` | JSON files in the app data folder. |
| API key | `src/main/secrets.ts` | Encrypted with Electron `safeStorage` (Windows DPAPI / macOS Keychain). |

### Design decisions

- **JSON files instead of SQLite.** The data is small, and avoiding native modules means the Windows installer can be built from any OS and in CI without extra build tooling.
- **Limits:** a school-night daily limit (Sun–Thu), a weekend daily limit (Fri & Sat) and a weekly budget. Whichever runs out first applies.
- **Overrides are possible but deliberate.** Each extension adds 15 minutes and needs the sentence *"I choose to keep playing"* typed out (pasting is disabled). There's a daily cap (2 by default), and usage shows on the Home screen.
- **Auto-close is off by default.** When it's on, the alarm shows a visible countdown (5 minutes by default), and closing starts politely before it forces anything.
- **Closing the window keeps tracking in the tray.** Quit from the tray menu.

### Known limitations

- Live detection is Windows-only for now. On macOS/Linux, use the demo tools (Settings → *Demo & testing tools*) to simulate sessions.
- Exclusive-fullscreen games can draw over the alarm window. The chime and the Windows notification still come through, and borderless/windowed games show the alarm on top.
- Only Steam games are tracked.

## Privacy

- The API key is sent only to `api.steampowered.com`, enforced in one place (`steamApi()` in `src/main/steam.ts`).
- Remove the key anytime in Settings, and revoke it on [Steam's key page](https://steamcommunity.com/dev/apikey).
- The event log is **opt-in**, stays local and contains no key or Steam ID. You choose whether to export and share it.

## License

MIT
