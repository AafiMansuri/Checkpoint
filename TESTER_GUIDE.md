# Checkpoint tester guide

Thanks for helping test! Setup takes about 5 minutes. You'll need a Windows PC with Steam installed.

## Setup

1. [Download `Checkpoint-Setup.exe`](https://github.com/AafiMansuri/Checkpoint/releases/latest/download/Checkpoint-Setup.exe) and run it.
2. Follow **[Getting started](README.md#getting-started)** in the README. It covers the two Steam settings you'll need (the Steam Guard Mobile Authenticator and a public profile), getting your API key, and linking your profile.
3. Set your limits, then use Steam as usual. Checkpoint lives in the system tray (bottom-right, near the clock).

## Things to try

<p align="center"><img src="docs/screenshots/home.jpg" alt="Home screen" width="720"></p>

- **Home:** check how much time you have left today and this week.
- **What to play:** pick an amount of time and see if the suggestions make sense. Tell us when they don't!
- **Games outside Steam:** in **Library → Add a game**, try *Find installed games* if you use Epic, GOG or Riot, or *Pick from running apps* for anything else. Then play it and check that Home shows it as *Now playing*.
- **Plan ahead:** hit **Plan** on a game you don't have installed and pick *Tomorrow*. It shows under **Up next** on Home, with an Install button and a reminder notification.
- **The alarm:** to see it without waiting hours, open **Settings** and set the school-night/weekend limit to a couple of minutes more than you've played today, then launch any game. Try the 15-minute extension too.
<p align="center"><img src="docs/screenshots/alarm.jpg" alt="The alarm window" width="320"></p>

- **Auto-close (optional):** turn on "Close the game automatically" with a 1-minute grace period, and try it with a game where losing progress doesn't matter.

## Sharing feedback

1. In **Settings → Help improve Checkpoint**, turn on **Keep a local event log** at the start of testing.
2. Write notes in the **Feedback** box anytime.
3. At the end, click **Export log…** and send us the file. It contains app events and your notes, with no API key and no Steam ID.

## Uninstalling

**Settings → Reset everything** deletes all Checkpoint data. Then uninstall from **Windows Settings → Apps**. Revoke your key on Steam's key page if you like.
