# Playing Stick Warriors on a phone

The game is packaged with [Capacitor](https://capacitorjs.com), which puts the finished web build inside a real iPhone or Android app.

**Why not only an installable web page?** An iPhone home-screen page can't lock itself to landscape or stop edge swipes from interrupting a thumb stick, and a web page can't go straight into the app stores. Capacitor does both and keeps one codebase. The page can still be added to a home screen, which is the quickest way to try a change.

## Quickest try: no app, same Wi-Fi

1. On your computer, run `npm install`, then `npm run dev -- --host`.
2. Open the `Network` address it prints on your phone.
3. On an iPhone, tap Share, then **Add to Home Screen**, and open it from the icon. On Android, play it in Chrome. Installing it there needs an `https` address.

Turn the phone sideways yourself. Online 1v1 works here, because `npm run dev` runs the match relay too.

## Android phone

You need [Node.js](https://nodejs.org) 24 or later and [Android Studio](https://developer.android.com/studio) 2026.1.4 or later, on Windows, Mac or Linux.

1. On the phone, open **Settings > About phone** and tap **Build number** seven times. Then turn on **USB debugging** in **Developer options**.
2. Run `npm install`, `npm run app:sync`, then `npx cap open android`.
3. Let Android Studio finish syncing. Accept any SDK downloads it offers.
4. Connect the phone by USB, accept the prompt on the phone, choose it in the device list and press **Run**.

To get a file you can send to another Android phone, run `./gradlew assembleDebug` in `android/`. The app is `android/app/build/outputs/apk/debug/app-debug.apk`.

## iPhone or iPad

You need a Mac with Node.js 24 or later and Xcode 27 or later. A free Apple account is enough for your own phone. Apps signed with one stop opening after 7 days, and running it again from Xcode renews it.

1. Run `npm install`, `npm run app:sync`, then `npx cap open ios`.
2. In Xcode, select the **App** project, open **Signing & Capabilities** and choose your own team. If the bundle identifier is taken, change it to one of your own. Don't commit either change.
3. Connect the iPhone and tap **Trust**. Turn on **Settings > Privacy & Security > Developer Mode** and restart the phone.
4. Choose the iPhone at the top of Xcode and press **Run**.
5. If iOS blocks the app, allow it in **Settings > General > VPN & Device Management**.

After any change to the game, run `npm run app:sync` again before pressing **Run**.

## Speed and touch checklist

Use the installed app on a real phone, and include the oldest phone you want to support. Write down the phone model and system version.

**Screen**
- [ ] The splash shows paper and ink, with no white or black flash before the fight.
- [ ] The game stays in landscape and flips when the phone is turned the other way round.
- [ ] No gauge, stick or button is under the notch, camera or rounded corners, either way round.
- [ ] The status and navigation bars stay hidden, and hide again after you return from another app.

**Touch**
- [ ] Hold the left stick and strike with the right stick for a full round. Neither drops out and the page never zooms or scrolls.
- [ ] Slide each thumb off its stick and back. The move continues, and letting go returns to neutral.
- [ ] Swipe in from every edge while fighting. The game doesn't close or switch apps on the first swipe.
- [ ] A punch appears to start as soon as you tap. Film it in slow motion if you are unsure: under about 100 ms feels immediate.
- [ ] Pressing block as an attack is thrown grabs it and takes the attacker down.
- [ ] On Android, back opens the menu and pauses the fight, and back again closes the menu.

**Speed**
- [ ] A one-on-one fight and a late Horde wave with an Elite both look smooth. Aim for 60 frames a second, and never below 30. See the frame rate in Safari's Web Inspector (iPhone) or `chrome://inspect` (Android).
- [ ] The first fight is playable within 3 seconds of tapping the icon.
- [ ] After 15 minutes of Horde the phone is warm at most, and the game hasn't slowed down.
- [ ] Take a call or switch apps mid-fight, then return. The fight carries on with nothing stuck.
- [ ] Saved skills and appearance survive closing and reopening the app.

**Offline and online**
- [ ] In airplane mode the game starts with its handwritten lettering.
- [ ] The menu shows no Online mode until a relay is hosted (see below).

## Turning on Online 1v1 in the app

An installed app has no server beside it, so it doesn't look for a relay and the menu doesn't offer Online. Once a relay is hosted, build with its address, which must start with `wss://` and include the `/match` path:

```bash
VITE_RELAY_URL=wss://relay.example.com/match npm run app:sync
```

## Icon and splash artwork

The drawings are in `resources/`. After changing one, export it again over the PNGs in `public/`, `android/app/src/main/res/` and `ios/App/App/Assets.xcassets/`. The splash lettering uses the Caveat font.
