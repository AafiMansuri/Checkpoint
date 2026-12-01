# Checkpoint

A desktop companion for your Steam library that helps you game in a way that's both healthy and fun.

- **Tracks your playtime** automatically while you play Steam games.
- **Holds you to limits you set**, with a heads-up before the limit, an alarm when it's reached, and an optional auto-close after a grace period to save.
- **Suggests what to play** from your own library, based on how much time you have and who you're playing with.
- **Works beyond Steam.** Add games from Epic, Riot, GOG or anywhere else, and they're tracked the same way.

Everything runs on your PC. There's no server, no account and no sync.

<p align="center"><img src="docs/screenshots/home.jpg" alt="Checkpoint home screen: time left tonight, the last game you played, and games planned for later" width="860"></p>

### ⬇️ [Download Checkpoint for Windows](https://github.com/AafiMansuri/Checkpoint/releases/latest/download/Checkpoint-Setup.exe)

Windows 10 or 11 with Steam installed. Older versions are on the [Releases page](https://github.com/AafiMansuri/Checkpoint/releases).

**Contents:** [Getting started](#getting-started) · [Using Checkpoint](#using-checkpoint) · [Troubleshooting](#troubleshooting) · [Privacy](#privacy) · [For developers](#for-developers)

📄 **[Project overview (PDF)](docs/Checkpoint-Project-Overview.pdf)**: a short, plain-language tour of what Checkpoint does and how it's built.

---

## Getting started

Setup takes about 5 minutes.

### Before you begin

Checkpoint reads your game list through Steam's official API. Steam has two account settings it needs:

- **Steam Guard Mobile Authenticator turned on.** Steam only hands out API keys to accounts protected by the authenticator in the Steam mobile app. If you already approve logins from your phone, you're all set. If not, open the Steam app, go to **Steam Guard → Add authenticator**, and you're done in a minute.
- **A public profile with public game details.** This lets Checkpoint see which games you own and how long you've played them. It shows only your game list and playtime, which most Steam profiles already show.

### 1. Install

1. [Download `Checkpoint-Setup.exe`](https://github.com/AafiMansuri/Checkpoint/releases/latest/download/Checkpoint-Setup.exe) and run it.
2. If Windows shows **"Windows protected your PC"**, click **More info → Run anyway**. The installer isn't code-signed yet, and that's the only reason for the warning.

### 2. Add your Steam API key

1. Go to **[steamcommunity.com/dev/apikey](https://steamcommunity.com/dev/apikey)** and sign in.
2. For **Domain Name**, type `localhost`. The value doesn't matter for this app.
3. Accept the terms and click **Register**. Steam may ask you to confirm on your phone.
4. Copy the key (32 letters and numbers) and paste it into Checkpoint.

Steam shows a caution on that page because a key can read your account's public info. Checkpoint uses it only to read your game list and playtime. It sends the key only to Steam and stores it encrypted on your PC.

<p align="center"><img src="docs/screenshots/onboarding.jpg" alt="Setup screen explaining where the API key goes" width="640"></p>

### 3. Link your profile

1. In Steam, click your name at the top, then right-click the page and choose **Copy Page URL**.
2. Paste it into Checkpoint.

If Checkpoint says your game details are private, go to Steam's **Profile → Edit Profile → Privacy Settings**. Set both **My profile** and **Game details** to **Public**, then click **Check again** in Checkpoint. Steam can take a minute to update.

### 4. Set your limits

Pick a preset or set your own:

- a **school-night** daily limit (Sun–Thu),
- a **weekend** daily limit (Fri & Sat),
- a **weekly** budget.

Whichever runs out first applies. Then use Steam as usual. Checkpoint lives in the system tray (bottom-right, near the clock) and tracks in the background.

---

## Using Checkpoint

<table>
<tr>
<td width="50%"><img src="docs/screenshots/what-to-play.jpg" alt="What to play screen"><br><b>What to play.</b> Pick how much time you have and who's playing. You get picks from your own library, each with a reason.</td>
<td width="50%"><img src="docs/screenshots/library.jpg" alt="Library screen"><br><b>Library.</b> Every game, including Family Sharing ones. See what's installed, filter by solo, co-op or PvP, and plan games for later.</td>
</tr>
<tr>
<td><img src="docs/screenshots/logbook.jpg" alt="Logbook screen"><br><b>Logbook.</b> Daily playtime, your most-played games and a log of every session.</td>
<td><img src="docs/screenshots/settings.jpg" alt="Settings screen"><br><b>Settings.</b> Limits, auto-close, start with Windows, library sync and data reset.</td>
</tr>
</table>

**Home** shows your time left, what you're playing and your **Up next** plans (see the screenshot at the top). Games that aren't installed get an **Install** button and a reminder before the day you planned them.

**Games outside Steam.** In **Library**, click **Add a game** and choose one of:

- **Find installed games:** imports games from Epic Games, GOG Galaxy and Riot (VALORANT, League of Legends).
- **Pick from running apps:** start the game first, then pick it from the list. Works for any game.
- **Browse for the program:** choose the game's `.exe` yourself.

Give it a session length (quick, medium or long) and how it's played, plus cover art if you like. From then on it's tracked, limited and suggested just like a Steam game. To change or remove it, hover over its card and click the pencil.

<img src="docs/screenshots/alarm.jpg" alt="The alarm window with a countdown and the extension box" width="340" align="right">

**When you hit your limit,** an alarm window appears with a soft chime that keeps playing until the game closes. You can extend by 15 minutes by typing *"I choose to keep playing"* (up to twice a day by default).

**Auto-close** is off by default. When it's on, the alarm shows a countdown and then closes the game, politely first so it can prompt you to save.

**Closing the window doesn't quit.** Checkpoint keeps tracking from the tray. Right-click the tray icon to quit.

<br clear="right">

---

## Troubleshooting

**A game I added isn't being detected.**
Some games (often ones with anti-cheat) run under a different program name than the one you picked. Remove the game, start it, then add it again with **Add a game → Pick from running apps**. That records the name it actually runs under.

**Steam won't give me an API key.**
Make sure the Steam Guard Mobile Authenticator is on (see [Before you begin](#before-you-begin)). Steam also doesn't issue keys to *limited* accounts, meaning accounts that haven't spent at least $5 in the Steam store.

**"Your game details are private."**
Set **My profile** and **Game details** to Public in Steam's privacy settings, then click **Check again**.

**My Family Sharing games are missing.**
Click **Settings → Sync library**. Shared games that are installed or played on this PC always show up. Others appear when Steam's family service makes them available to your key.

**A game drew over the alarm window.**
Some exclusive-fullscreen games do this. The chime and the Windows notification still come through. Borderless or windowed mode shows the alarm on top.

**Uninstalling.**
**Settings → Reset everything** deletes all Checkpoint data. Then uninstall from **Windows Settings → Apps**. You can also revoke your key on [Steam's key page](https://steamcommunity.com/dev/apikey).

---

## Privacy

- Your API key is sent **only** to `api.steampowered.com`. This is enforced in one place, `steamApi()` in [`src/main/steam.ts`](src/main/steam.ts).
- The key is stored encrypted with Windows DPAPI (macOS Keychain on a Mac). Remove it anytime in Settings.
- Game tags come from SteamSpy and the Steam store without sending your key.
- The event log is **opt-in**, stays on your PC and contains no key or Steam ID. You choose whether to export and share it.

Testing Checkpoint for us? See **[TESTER_GUIDE.md](TESTER_GUIDE.md)** for things to try and how to send feedback.

---

## For developers

Checkpoint is an Electron + React + TypeScript app, built with electron-vite and styled with Tailwind.

### Run from source

Requires Node 20+ (pinned in [`.nvmrc`](.nvmrc)) and Git.

```bash
git clone https://github.com/AafiMansuri/Checkpoint.git
cd Checkpoint
npm ci
npm run dev        # run with hot reload
npm test           # unit tests
npm run typecheck
npm run dist:win   # build the installer into release/Checkpoint-Setup.exe
```

- **Dev runs use their own data folder** (`%APPDATA%\Checkpoint-dev`, or `~/Library/Application Support/Checkpoint-dev` on macOS), so testing with tiny limits never touches an installed copy.
- Copy [`.env.example`](.env.example) to `.env` for dev switches. For example, `CHECKPOINT_DATA_DIR=<folder>` keeps separate test profiles.
- Live game detection is Windows-only. On macOS/Linux, use **Settings → Demo & testing tools** to simulate sessions.

### Publishing a release

Bump `version` in [`package.json`](package.json), then push a matching tag:

```bash
git tag v0.2.0
git push origin v0.2.0
```

[`.github/workflows/release.yml`](.github/workflows/release.yml) then typechecks, tests and builds on Windows, and publishes a GitHub Release with `Checkpoint-Setup.exe` attached. The download link at the top of this README always points to the newest one.

### Project layout

```
src/
  main/       Electron main process: detection, limits, Steam, storage
  preload/    The typed bridge exposed to the UI
  renderer/   React UI (screens/ and components/)
  shared/     Types and play-mode logic used by both sides
tests/        Vitest unit tests
resources/    App and tray icons
```

### How it works

| Piece | Where | Notes |
|---|---|---|
| Game detection | [`detector.ts`](src/main/detector.ts) | Polls `HKCU\Software\Valve\Steam\RunningAppID` every 5 s. |
| Sessions & limits | [`engine.ts`](src/main/engine.ts), [`time.ts`](src/main/time.ts) | Sessions are clipped to day/week boundaries, so play past midnight counts on the right day. A sleep or a gap of over 60 s ends a session, and a crash closes it at the last time it was seen. |
| Alarm | [`Alarm.tsx`](src/renderer/src/screens/Alarm.tsx) | An always-on-top window with a chime that slowly gets louder until the game closes. |
| Auto-close | `closeGame()` in [`detector.ts`](src/main/detector.ts) | Finds the game's folder from Steam's manifests and asks its processes to close, like clicking X. Forces them only if they're still open 10 s later. |
| Suggestions | [`suggest.ts`](src/main/suggest.ts) | Each Steam tag maps to a typical session length (e.g. *Roguelike* 15–60 min, *Open World* 60–240 min). Games are scored by fit, then by personal signals: playing lately, old favorites, untouched backlog. Online matches get ~10 min of queue time added and rank lower in short windows, since they can't be paused. |
| Games outside Steam | [`customGames.ts`](src/main/customGames.ts), [`customCore.ts`](src/main/customCore.ts), [`launchers.ts`](src/main/launchers.ts) | **Library → Add a game.** Import from Epic (install manifests), GOG (registry) and Riot (VALORANT, League), pick a running app, or browse for the `.exe`. Added games are spotted by program name in the process list every 5 s, and get limits, the alarm, auto-close, suggestions and plans like Steam games. Their playtime comes from Checkpoint's own sessions. |
| Play modes | [`modes.ts`](src/shared/modes.ts) | Solo / co-op / local co-op / PvP / MMO, from Steam store categories with SteamSpy tags as a fallback. |
| Family Sharing | [`localSteam.ts`](src/main/localSteam.ts), [`mergeLibrary.ts`](src/main/mergeLibrary.ts) | `GetOwnedGames` skips shared games, so Checkpoint also tries Steam's family endpoints and reads the Steam client's local files: `appmanifest_*.acf` (`LastOwner` marks shared games) and `localconfig.vdf` (playtime). |
| Installed status & Up next | [`plans.ts`](src/main/plans.ts), `refreshInstalled()` in [`index.ts`](src/main/index.ts) | Manifests are re-read every 2 min. Uninstalled games rank lower and offer `steam://install/<id>`. Plans show under **Up next**, with a daily reminder to install a game planned for today or tomorrow. |
| Metadata | [`metadata.ts`](src/main/metadata.ts) | Tags, genres and categories, fetched slowly in the background (backing off if rate-limited) and cached for offline use. |
| Storage | [`store.ts`](src/main/store.ts) | JSON files in the app data folder. |
| API key | [`secrets.ts`](src/main/secrets.ts) | Encrypted with Electron `safeStorage`. |

### Design decisions

- **JSON files instead of SQLite.** The data is small, and without native modules the Windows installer can be built from any OS and in CI.
- **Limits:** school-night, weekend and weekly. Whichever runs out first applies.
- **Overrides are possible but deliberate.** An extension needs a typed sentence (pasting is disabled), has a daily cap and shows on Home.
- **Auto-close is opt-in** and always shows a visible countdown first.

## License

[MIT](LICENSE)
