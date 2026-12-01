# Checkpoint tester guide

Thanks for helping test! Setup takes about 5 minutes. You'll need a Windows PC with Steam installed.

## 1. Install

1. Download `Checkpoint-Setup-x.y.z.exe` from the Releases page.
2. Run it. If Windows shows "Windows protected your PC", click **More info → Run anyway**. The app isn't code-signed yet; that's the only reason for the warning.

## 2. Get a Steam API key (2 minutes)

1. Go to **https://steamcommunity.com/dev/apikey** and sign in with Steam.
2. For **Domain Name**, type `localhost`. It doesn't matter for this app.
3. Tick the agreement and click **Register**.
4. Copy the key (32 letters and numbers) and paste it into Checkpoint.

**About Steam's warning on that page:** it's there because a key can read your account's public info. Checkpoint only uses it to read your game list and playtime, sends it only to Steam, and stores it encrypted on your PC. You can remove it in Checkpoint's Settings and revoke it on the same Steam page anytime.

## 3. Link your profile

In Steam, click your name at the top, right-click the page → **Copy Page URL**, and paste it into Checkpoint.

**"Your game details are private"?** In Steam, go to **Profile → Edit Profile → Privacy Settings** and set **Game details** to **Public**. Then click **Check again** in Checkpoint. It can take a minute for Steam to update.

## 4. Set limits, then play normally

Pick a preset or set your own. Then just use Steam as usual. Checkpoint lives in the system tray (bottom-right, near the clock) and tracks in the background.

## Things to try

- **Home:** check how much time you have left today and this week.
- **What to play:** pick an amount of time and see if the suggestions make sense. Tell us when they don't!
- **Plan ahead:** hit **Plan** on a game you don't have installed and pick *Tomorrow*. It shows under **Up next** on Home, with an Install button and a reminder notification.
- **The alarm:** to see it without waiting hours, open **Settings** and set the school-night/weekend limit to a couple of minutes more than you've played today, then launch any game. Try the 15-minute extension too.
- **Auto-close (optional):** turn on "Close the game automatically" with a 1-minute grace period, and try it with a game where losing progress doesn't matter.

## Sharing feedback

1. In **Settings → Help improve Checkpoint**, turn on **Keep a local event log** at the start of testing.
2. Write notes in the **Feedback** box anytime.
3. At the end, click **Export log…** and send us the file. It contains app events and your notes, with no API key and no Steam ID.

## Uninstalling

**Settings → Reset everything** deletes all Checkpoint data. Then uninstall from Windows Settings → Apps. Revoke your key on Steam's key page if you like.
