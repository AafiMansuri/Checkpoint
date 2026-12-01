# Healthy Gaming Companion — Project Plan

> Working title. Feel free to suggest a better name.

## The idea

A desktop app that connects to a user's Steam library and helps them game in a way that's both **healthy** and **enjoyable**. It tracks how much time they spend playing, holds them to limits they set for themselves, and suggests games from their own library that fit the time they actually have, so a short evening goes to a game that suits a short session instead of being wasted starting something that needs three hours.

The goal isn't to make people game less. It's to help them feel good about the time they do spend.

## Who it's for

Gamers who want more control over their playtime without giving up the hobby. For this version, the realistic audience is technically comfortable testers (classmates, friends who game), since each user brings their own Steam API key.

## What this needs to be

A **functional, demoable app with a decent UI** that real people can install and use for user testing. The timeline is roughly **1–2 days**, so favor a working end-to-end experience over breadth. A smaller app that works smoothly beats a bigger one that breaks during a demo.

## Ground rules

These are the few hard constraints. Everything else is open.

- **No backend or external services.** Everything runs locally on the user's machine. No hosted servers, no accounts, no sync.
- **Windows first.** Other platforms are welcome later but shouldn't slow things down now.
- **Users bring their own Steam API key**, entered in the app.
- **Handle the API key with care:**
  - Only ever send it to Steam's own API (`api.steampowered.com`).
  - Store it encrypted (e.g. Electron's `safeStorage` or the OS keychain), never in plain text.
  - Give users a clear way to remove it from the app.
- **The repo will be public**, so keep secrets out of it and keep the code readable.

## Suggested stack

A starting point, not a requirement. If you see a better fit, propose it and explain why.

- **Electron + TypeScript** for the desktop app (system tray, process detection, overlays)
- **React + Tailwind + shadcn/ui** for a clean UI without designing from scratch
- **SQLite** for local storage
- **electron-builder** for packaging a Windows installer

## Core features

### 1. Playtime tracking

Know when the user is playing and for how long.

- On Windows, Steam writes the currently running game's App ID to the registry at `HKCU\Software\Valve\Steam\RunningAppID` (0 when nothing is running). Process detection is a reasonable alternative or complement.
- Log sessions locally so daily and weekly totals are easy to compute.
- `IPlayerService/GetOwnedGames` provides lifetime and recent playtime, useful for history and context.

### 2. Time limits that actually hold

The user sets daily and/or weekly limits, and the app enforces them.

- Warn as the limit approaches, then raise an alarm when it's reached that keeps going until the game is closed.
- Optionally force-close the game after a grace period.
- **Respect the player.** Killing a game mid-fight or before a save is the fastest way to make someone uninstall the app. A grace period to save and quit matters. Think about how overrides should work: possible, but deliberate enough that they don't become a habit.
- The alarm is a key demo moment. It should feel serious without feeling hostile.

### 3. Smart game suggestions

"I have 45 minutes. What should I play?"

- Pull the user's library, then enrich each game with genres and tags. The Steam store `appdetails` endpoint and SteamSpy both work without a key and expose tags like *Roguelike*, *Open World*, *Linear*, *Story Rich*, *Multiplayer*.
- Cache this metadata locally so suggestions are fast and work offline.
- Match games to the time available. Short windows might suit roguelites or single matches; longer ones might suit story progress or open-world exploration. Personal signals (recency, playtime, nearly finished games) could help too.
- Each suggestion should come with a short reason so users understand and trust it.
- This is the most open-ended part of the project. Experiment with what makes suggestions feel genuinely useful.

## Onboarding

Keep setup as light as possible:

1. **Paste a Steam API key.** Link to Steam's key registration page, mention that `localhost` works as the domain, and validate the key right away.
2. **Paste a Steam profile URL.** No Steam login needed. A `/profiles/<SteamID>` URL already contains the ID; a `/id/<name>` URL can be resolved with `ISteamUser/ResolveVanityURL`.
3. **Set limits.**

**Watch for private profiles.** If a user's game details aren't public, their library comes back empty with no error. Detect this and explain how to fix it, with a way to check again. This will matter a lot in user testing.

Steam's key page shows a strong warning about sharing keys. Briefly explain in the app what the key is used for, where it goes, and that it can be revoked anytime.

## The screens that matter most

Polish effort is best spent where people will look:

- **Onboarding:** key, profile, limits
- **Home:** time left today and this week, at a glance
- **Library & suggestions:** "how much time do you have?" → a few good picks with reasons
- **The alarm:** the moment that defines the app

Settings and history can stay simple.

## Making it testable

- Packaged Windows installer published via GitHub Releases, plus build-from-source instructions in the README
- Graceful handling of common real-world situations: no internet, Steam not running, a non-Steam game, the PC sleeping mid-session, an invalid key
- A way to learn from testers, such as a simple feedback option and an **opt-in**, exportable local log of key events (alarm triggered, override used, suggestion accepted)
- A short tester guide covering setup and the API key step

## A rough path

One reasonable order, so there's something working at each step. Adjust as makes sense.

1. Detect the running game and log sessions
2. Limits, warnings, and the alarm
3. Onboarding and library import
4. Suggestions
5. UI polish, edge cases, packaging

## Room to explore

Ideas worth considering if they fit naturally. None of these are required:

- Different limit styles (per-day, weekly budget, "school night" vs. weekend rules)
- Rollover or borrowing time from tomorrow
- Gentle insights ("you play most on Sunday nights")
- Smarter session-fit signals for suggestions
- Anything else that makes gaming healthier *and* more fun

If you have a better approach to anything in this plan, suggest it. The constraints in **Ground rules** are firm; the rest is a starting point.

## Working style

- Commit after each working step.
- Test with tiny limits (like 2 minutes) instead of waiting on real ones.
- When a decision is genuinely ambiguous, pick a sensible default, note it, and keep moving rather than stalling.
