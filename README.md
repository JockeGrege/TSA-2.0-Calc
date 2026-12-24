<p align="center"><img src="assets/anvil-logo-black.svg" alt="Anvil" width="220" /></p>

# Anvil

Anvil is a mobile-first progressive web app for the **TSA Intermediate Approach 2.0** (9-week powerlifting program by Bryce Lewis / The Strength Athlete).

## Features

### Core
- **Setup maxes**: Enter recent heavy singles/low-rep sets + optional RPE → automatic estimated 1RM using the official TSA RPE chart (or Brzycki fallback).
- **Rounding**: Choose 2.5 kg or 5 lb plate increments.
- **All 9 weeks** with correct day structure and calculated loads for percentage-based main lifts.
- **Logging**: A row for every planned set, with weight, reps, RPE and, when the plan has one, the hold in seconds. What's planned, or what you did in the set before, shows in grey: tap the tick to accept it, or type what you did. Sets can be added and removed. Exercises can be logged with left and right arm separately (in their Edit form or on the board). An exercise with a total for the day, such as 20 pull-ups, counts towards it and suggests the reps that are left. Logs from before 1.8.0 show the same numbers in every planned set. The fields only accept numbers — weight and reps clamp negative values to 0, and RPE clamps to 1–10. RPE is color-coded by intensity band (green 4–5, yellow 6–7.5, orange 8–9, red 9.5+) everywhere it appears — the log input, the prescribed "@RPE" target badge, and the Program Table. Data syncs to your account and is cached locally for offline use.
- **Accessory e1RM**: Each accessory exercise can have its own e1RM in real kg (in its Edit form, on the board, or on its progression's page). Sets without a typed target then get a weight from their % of 1RM, or from the RPE chart at their lowest reps (up to 12 reps, RPE 6 and up). Back-offs with a % of the top set follow the top set, and once that's done, the weight it really was.
- **Smallest jump**: Each accessory exercise can have its own (Edit, or its panel on the board), so a small muscle goes up in smaller steps than a leg press. It's what weights from the e1RM, back-offs and adjusted weeks are rounded to, and how much is added unless you fill that in. Without one they're rounded to 0.5 kg. The choices come from the small weights you have, alone or as a pair; tick those in the Edit form. On a machine with weights of its own, those decide the rounding.
- **Earned weight**: Off until you turn it on for an exercise (Edit, or its panel on the board). When every planned set reaches the top of its rep range, the card suggests a weight for next time, one your machine can make, and changes the coming weeks only if you accept. Lighter weeks stay light and logged weeks are never touched. Not for squat, bench and deadlift, nor for a progression with the method Fixed weight or Maintenance. With Hold time, the weight goes up once every set reaches the longest hold in the weeks; until then the card shows your last holds as the number to beat.
- **Adjusting to a lift**: For an exercise that gets its weights from an e1RM. Log a set with its RPE, and if it was lighter or heavier than the plan, the card offers to adjust the coming weeks to that lift, each for its own reps and RPE. You choose the weeks; the e1RM stays as it is. It goes by the first set, unless you turn on "Look at all sets, not just the first" for the exercise (Edit, or its panel on the board), which also works without an e1RM. Then the card waits until every planned set is done. Every set at the top of the range and not above the planned RPE: one step up, or two if every set was at least 2 RPE easier than planned. Two or more sets under the range, or 1 RPE or more above the plan: down. Anything else: the weight you used stays.
- **Board** (Profiles → Open Board): Every exercise in a profile and the progression it follows, as connected cards. Drag to arrange, filter and search, connect exercises to another progression, and edit an exercise's name, group, note, e1RM and weekly targets in its panel. On a phone it's the same board with the same layout: one finger moves the view, two fingers zoom, and holding a finger still opens the menu (move it from there to drag a card, an arrow or a box around cards). The buttons are under the three dots, and the details come from below.
- **Progressions**: Weeks with top sets, back-offs, holds, RPE, % of 1RM, % of top set and real target weights. They can repeat, end in a max test in week 9, and be copied, locked, archived or deleted. The original program's are read-only; copy one to change it. "Update workouts" shows what will change in a profile's workouts before it does, and can be undone.
- **Machines** (Profiles → Machines, or the board): What the number on a machine is in real weight. Measure a few of its weights with a dynamometer and a third-degree curve through the readings gives the rest; any weight and the coefficients can be corrected by hand. A 1:1 machine needs no readings. A machine can have a picture (made small on the device), a note and the extra plates you put on its stack. Choose one for an exercise in its Edit form or on the board: the card then shows what to set for its target, adding that machine's own extra plates, in any combination, when each plate brings it at least 0.25 kg closer. In the log you type the machine's number, and the real weight is kept beside it and used for the Progress view.
- **Warmup calculator**: Generate a warmup ramp (Slow / Medium / Fast schemes) for each main lift's working weight, with an expandable stage-by-stage table and an editable target weight if you want to recalibrate.
- **Program Table view**: A compact, spreadsheet-style overview of the whole program — switch between all 9 weeks or a single week, with per-day sections, highlighted main-lift rows and the reps of every set you did. Tap a day to open it, or an exercise to go straight to it; back returns to the same place in the table. Uses the full screen width on larger/landscape viewports (≥760px) instead of scrolling.
- **Progress view**: A chart of estimated 1RM per lift across the 9-week block, from the best set of each week (with two arms, the weaker one counts) — squat/bench/deadlift by default (or, for a custom profile without SBD tracking, whichever tracked lifts you've marked "Main" instead — see Profiles below), plus any exercise you mark as a "tracked" accessory lift (picked by name from a small registry, so the same lift stays on one line across different weeks). Click a data point to see exactly which day/set produced it, with a button to jump straight there. Filter by All / Main Lifts / Accessory (resets to "All" each session, not synced — this is toggled often enough that syncing it isn't worth the extra writes), and toggle individual lifts on/off in the legend just for the current visit. Also uses the full screen width on larger viewports, like the Program Table.
- **Plate Calculator**: Given a target weight, shows the barbell + plate breakdown per side, with color swatches matching real competition plate colors. Configurable barbell weight, collar weight, available plate inventory (per unit, with an "Unlimited" option), and unit (kg/lb).
- **RPE Calculator**: A standalone what-if calculator, reachable from every screen. Enter a Weight/Reps/RPE combo to get an estimated 1RM (using the same RPE chart and formula as the rest of the app), then pick a target rep count to see a suggested weight at every RPE from 10 down to 6. Not tied to logged sets — nothing here is saved or synced. An exercise's Edit form opens the same calculator over it (More → Calculate), to fill in its e1RM.
- **Accounts & cloud sync**: Sign in with email/password or Google. New accounts are closed on the live site. Data syncs across devices via Firebase, with offline support (edits made without a connection sync once you're back online). The Profiles screen shows the signed-in account's email.
- **Profiles**: Maintain multiple training-block profiles under one account. "+ New Profile" creates the original TSA program with Squat/Bench/Deadlift tracking; "+ New Custom Profile" opens a short wizard letting you keep that same setup or start a fully custom program instead — no preset exercises, your own name for each week, and up to 3 of your own tracked lifts marked "Main" (they get a Home summary card and full Progress treatment in place of Squat/Bench/Deadlift). Rename, duplicate (copies the program, not your maxes, logged sets or tracked lifts), switch, and see the active profile clearly marked. A "more actions" menu per profile handles Export, Save as Blueprint, Reset to Original Default, Reset to Blueprint, Hide/Unhide, and Delete — all destructive actions ask for confirmation first. Hidden profiles (backups, retired training blocks, anything you don't need day-to-day) drop out of the main list into a collapsed "Hidden Profiles" section — expand it to find one, then unhide it to bring it back. Hidden state persists across sessions.
- **Blueprints**: Save any profile's current setup (maxes, custom exercises, plate settings, tracked lifts, rounding — not logged sets) as a reusable named template from its "more actions" menu. Reset a profile back to a saved blueprint later, or pick one to seed a brand-new profile from instead of starting blank. Manage saved blueprints (rename/delete) from their own screen, reachable from the Profiles list.
- **Import/Export**: Export any profile to a JSON file for an offline backup, with everything it uses: its progressions, machines (pictures included), left/right choices and exercise notes, and its place on the board. Importing a file shows what it will add, and always creates a new profile. Progressions and machines you already have are used as they are; one that has changed since is added as a copy, so nothing is overwritten. A file holds one profile, not the whole account.
- **Share with a coach**: Turn on "Anyone with the link can view" for a profile and send the link. It opens that one profile read-only (maxes, logs, exercises, notes, Program Table, and the weights of the machines it uses, without their pictures and notes) and updates live, with no account or sign-in. Turning sharing off ends access, enforced server-side by the Firestore security rules. The link can be forwarded. Turning sharing on again always creates a new link; old ones never work again.

### Customization
- **Repeat a week**: Do a week again for one exercise (in its Edit form, or its panel on the board). Everything after it comes a week later, with its targets and notes, and you see what moves first. Week 9 stays, logged weeks are never moved, and it can be undone until the app is closed. Not for squat, bench, deadlift and the original progressions.
- **Edit any exercise**: Change name, sets, reps, intensity, type (percentage / RPE / other), which 1RM it references (hidden on a custom profile without SBD tracking, since there's no 1RM to reference), and a free-text note (e.g. equipment used) shown in small text under the exercise name. An exercise that follows a progression can be moved to another one here, and a change can count for that week only or go into the progression.
- **Add accessory movements**: Name them, set sets/reps/RPE, etc. Or choose a progression: the exercise then goes into every week it has, from the week you're in, and you see which inputs that gives before anything is added.
- **Remove exercises**.
- **Reset individual days** back to the original program template.
- All customizations and logs persist per profile and sync to your account.

### Appearance
- **Themes** (Profiles → Theme): **Anvil** (default: gold on deep black, cream text) and **Blue** (the original). The choice is saved to your account, so the website and the Android app follow each other, and it's applied before the first paint (no flash).
- The active profile is shown at the top of Home; tap it to change profile. Choosing a profile confirms with "Switched to: <name>".

### Mobile/touch
Designed for one-handed phone use: large tap targets throughout (the whole load/weight badge is tappable, not just the icon), an easy-to-hit "Unlimited" checkbox, and numeric inputs that select their existing value on focus so you can immediately type a replacement. On Android, the hardware/gesture back button navigates within the app (closing an open modal first, then stepping back through screens) instead of exiting straight away.

## How to run

### Option 1 – Local static server (recommended)
```bash
python3 -m http.server 8080
# then open http://localhost:8080 on your phone or browser
```

### Option 2 – Open directly
Most modern browsers allow opening `index.html` directly, but `fetch` for the JSON may be blocked by CORS when using `file://`. Prefer a local server.

### Android (website)
1. Open the URL in Chrome.
2. Menu → "Add to Home screen" / "Install app" (PWA).
3. It will open fullscreen like a native app. Works offline after first load (data is local).

### Android app (Capacitor)
A native Android app (`com.anvilstrength.app`) built from the same web files, so every change ships to both. It starts faster and fully offline: the app's files and the Firebase SDK are bundled inside it, with no service worker or CDN involved.

Requirements: Node.js, Android Studio (Android SDK + `adb`), JDK 21 (Capacitor 8's Gradle doesn't run on Android Studio's bundled JDK 25; Arch/CachyOS: `sudo pacman -S jdk21-openjdk`, macOS: `brew install openjdk@21`), and `android/app/google-services.json` from the Firebase console (Project settings → Your apps → Anvil Android; gitignored).

```bash
npm install          # first time only
npm run android      # build a signed release and install it on the USB-connected phone
npm run android:build # only build the signed release APK
npm run android:open # or open the project in Android Studio
```

- `scripts/android.sh` finds JDK 21 and the Android SDK on Linux and macOS, then runs Gradle.
- `scripts/build-www.mjs` copies the web app into `www/` (what Capacitor packages), bundles the Firebase SDK locally and adds `capacitor.js`. GitHub Pages keeps serving the repo root unchanged.
- The Android version comes from `APP_VERSION` in `app.js` (versionCode `1.2.3` → `10203`).
- Release signing reads `~/Keys/anvil/keystore.properties` (outside the repo; the keystore is backed up separately). Without it the release build is unsigned.
- App-only behaviour lives behind `IS_NATIVE` in `app.js`: native Google sign-in (Google blocks its web sign-in inside app web views), export via the Android share sheet, the hardware back button, and share links pointing at the public site.
- For Google sign-in, the signing key's SHA-1 must be registered on the Firebase Android app, and the web API key must allow `https://localhost/*` (the app's page address).

### Tests
- `npm test` runs the real `app.js` against a fake page and an in-memory Firebase (`tests/harness.mjs`). It needs Node.js only, no `npm install`.
- `npm run test:rules` tests `firestore.rules` in the local Firestore emulator.
- `npm run dev` serves a test copy of the website at http://localhost:8090, connected to local Auth and Firestore emulators. Nothing touches the real project, and all test data is gone when it stops.

The last two need `npm install`, the Firebase CLI (`firebase-tools`) and JDK 21.

## Data
- Your maxes, logs, plate settings, custom exercises, and tracked-lift registry sync to your account via Firebase (Auth + Firestore), with a local cache so the app keeps working offline.
- Each account can hold multiple profiles (`users/{uid}/profiles/{profileId}`) and any number of saved blueprints (`users/{uid}/blueprints/{blueprintId}`); a shared profile has a read-only copy at `shares/{code}`, where the code is the random part of its link and must match the profile's current `shareCode`.
- Progressions (`users/{uid}/schemes`) and exercise details (`users/{uid}/exercises`) belong to the account and are shared by its profiles. Which progression an exercise follows (`links`), its e1RM (`e1rms`) and the board's layout are fields of the profile. The workouts themselves stay in `customExercises`; a progression only changes them through "Update workouts" or the Edit form.
- Program structure extracted from the official LiftVault / TSA spreadsheet.

## Firebase setup (for developers)
This app needs its own Firebase project with Authentication and Firestore enabled. To set one up from scratch:

1. **Create a project.** Go to the [Firebase Console](https://console.firebase.google.com/), click **Add project**, and follow the prompts (Google Analytics is optional, not used by this app).

2. **Register a Web App.** In the project's Overview page, click the **Web** (`</>`) icon to add a web app. Give it a nickname (Firebase Hosting setup can be skipped unless you plan to use it). Firebase will show a `firebaseConfig` object — copy its values into `firebase-config.js` at the repo root:
   ```js
   window.FIREBASE_CONFIG = {
     apiKey: "...",
     authDomain: "...",
     projectId: "...",
     storageBucket: "...",
     messagingSenderId: "...",
     appId: "..."
   };
   ```
   This file is loaded as a plain script before the Firebase SDK, so no build step or environment variables are needed. The values here aren't secret — access is controlled by the Firestore rules below, not by hiding this file.

3. **Enable sign-in providers.** In the console, go to **Authentication → Sign-in method** and enable both:
   - **Email/Password**
   - **Google**

   To keep others from making accounts, turn off **Enable create (sign-up)** under **Authentication → Settings → User actions**. Existing accounts keep working. The sign-in screen only offers "Create one" if `firebase-config.js` also sets `window.ANVIL_SIGNUP_OPEN = true;` (the test copy does).

4. **Authorize your domain(s).** Still under Authentication, go to **Settings → Authorized domains** and add every domain the app will actually be served from (e.g. your GitHub Pages domain). `localhost` is included by default, which covers local development. Google sign-in's popup flow will fail with an `unauthorized-domain` error on any domain not in this list.

5. **Create the Firestore database.** Go to **Firestore Database → Create database**, choose **Production mode** (the security rules in this repo — not the default-deny production rules — are what actually govern access), and pick a region.

6. **Deploy the security rules.** Install the CLI (`npm install --no-save firebase-tools`), then:
   ```bash
   npx firebase login
   npx firebase use --add        # select your project, e.g. as the "default" alias
   npx firebase deploy --only firestore:rules
   ```
   `firestore.rules` makes accounts, profiles and blueprints owner-only. A shared copy (`shares/{code}`) can be opened by anyone who has its code while that is the profile's current `shareCode`; copies can't be listed, and only the owner can write them. `firestore.indexes.json` is empty — this app doesn't need any composite indexes.

7. **(Optional) Firebase Hosting.** `firebase.json` already declares a hosting config pointing at the repo root, if you'd rather deploy there than to GitHub Pages: `npx firebase deploy --only hosting`.

8. **(Recommended) Restrict the API key.** `firebase-config.js` is committed to the repo and its `apiKey` is visible to anyone — this is normal for Firebase web apps and isn't itself a vulnerability (it doesn't grant data access; the Firestore rules above are what actually do that). As an extra guardrail against quota abuse, restrict the key in the [Google Cloud Console](https://console.cloud.google.com/) (Firebase projects are Google Cloud projects, so this is the same project): **APIs & Services → Credentials**, open the key (usually named something like "Browser key (auto created by Firebase)"), then:
   - Under **Application restrictions**, choose **HTTP referrers** and add every domain the app is served from, e.g. `https://yourusername.github.io/*` and `http://localhost:8080/*`.
   - Under **API restrictions**, choose **Restrict key** and select only what this app actually calls: **Identity Toolkit API**, **Token Service API**, **Cloud Firestore API**, and **Firebase Installations API**.
   - Save, then re-test sign-in (email/password and Google) on every domain you added. If something breaks, the browser console error will name the specific API to add back.

## Offline app shell
`sw.js` caches the app shell (HTML/CSS/JS + the Firebase SDK) so a cold start works with no connection. There's no build step to hash filenames automatically, so bump `CACHE_VERSION` in `sw.js` by hand whenever any cached file changes — otherwise visitors keep getting the stale cached version. Once a new version is downloaded, the app reloads into it automatically the next time the user is on the Home (or sign-in) screen with nothing open, so an update never interrupts someone mid-workout. The service worker only handles the app's own files and the Firebase SDK; Firebase sign-in and database traffic go straight to the network.

Startup never waits on the network: profiles come from Firestore's offline cache first, and Firebase Auth's startup account check is skipped (see `firebase-init.js`), so a weak or hanging connection doesn't leave the app on "Loading…".

Actions never wait for the server either: creating, renaming, hiding, duplicating, resetting or deleting a profile, blueprint changes and sharing changes are saved on the device immediately and synced by Firestore in the background (`applyLocally` in `firebase-init.js`). If the server later rejects a change, a toast says so. Reads give the server 1.5 s before falling back to the device's copy. In the Android app, the Google Fonts are bundled too (`scripts/build-www.mjs`), so nothing at startup touches the network.

## Credits
- Original program: **The Strength Athlete** (Bryce Lewis) – https://www.thestrengthathlete.com
- Spreadsheet source: LiftVault.com
- This web app is an independent recreation for personal use.
