# Anvil (TSA-2.0-Calc)

Mobile-first tracker for the TSA Intermediate 2.0 program. See `README.md` for features and setup.

**Status:** last release 1.10.2 (2026-12-24): the exercise form's title bar and buttons stay clear while it scrolls. Before it 1.10.1 (2026-12-24): suggestions from all sets, a smallest jump per exercise, and the RPE calculator over the exercise form. Phase 7 is done; next is phase 8, not planned yet. The full feature is split over phases 4-8; spec in `docs/phase4-spec.md`, split and notes for later phases in `docs/phase4-plan.md`.

**Way of working:** the phased-delivery skill; plans in `docs/phaseN-plan.md`, releases in `docs/release.md`. One phase = one branch (`phaseN/<name>`) = one version.

## Stack
- Vanilla JS, no framework, no bundler. GitHub Pages serves the repo root from `main`, so **merging to `main` is a production deploy**.
- `scripts/build-www.mjs` builds `www/` for the Android app (Capacitor, `com.anvilstrength.app`).
- Checks: `npm test` (app), `npm run test:rules` (Firestore rules), `npm run dev` (test copy with emulators on port 8090).
- `app.js`: global `state`, `render()` builds HTML strings. `firebase-init.js`: all Firebase access, exposed as `window.Firebase`. `sets.js`: the rules for logged sets (plain script, loaded before `app.js`). `library.js`: exercises, progression schemes and links worked out from a program (pure functions). `workouts.js`: carries progressions over to a profile's workouts and back (pure functions), used by the board and the exercise form. `earned.js`: when an exercise has earned more weight or its RPE asks for another one, and which weeks get it; by the first set, or by all of them for exercises the person chose that for (pure functions). `machines.js`: what a machine's number is in real weight (pure functions). `machine-editor.js`: the Machines pages, loaded when opened, also in the app. `transfer.js`: what an exported profile's file holds (pure functions). `PictureConverterPlugin.java` (Android): HEIC photos to JPEG. `board.js` + `scheme-editor.js` + `board.css`: the board and its progression editor, loaded when opened, also in the app. On a small screen (`phone` in `scheme-editor.js`, the same query in `board.css`) the buttons are a menu and the details a sheet; a new mouse action on the board needs a touch one too (`wireCanvas()`).

## Hard rules
- The repo is public and `docs/` is gitignored on purpose. Never commit anything from `docs/`, and don't describe unreleased security problems in commits, branches, PRs or this file.
- Never commit or print the signing keystore, its passwords, or `google-services.json`.
- A release bumps `APP_VERSION` (`app.js`), `version` (`package.json` and `package-lock.json`) and `CACHE_VERSION` (`sw.js`) together.
- A new file the web app loads must be added to `APP_SHELL` (`sw.js`) and `WEB_FILES` (`scripts/build-www.mjs`); `npm test` checks the second.
- The Firebase SDK version appears in `firebase-init.js`, `sw.js` and `scripts/build-www.mjs`; change all three together.
- Never make startup or a user action wait for the network (see "Offline app shell" in the README).
- Run `npm test` before every commit that touches `app.js`. Values from a profile go through `escapeHtml()` in HTML, and new profile fields are loaded in `applyProfileData()`.
- A new profile field must be added to `PROFILE_FIELDS` (`transfer.js`), or exports leave it out.
- A new profile field that coaches should see must be added to `SHARED_FIELDS` (`firebase-init.js`).
- Firestore rules don't deploy with the website; the person runs `firebase deploy --only firestore:rules`.
- Never uninstall the Android app from a phone to get past a signature mismatch: unsynced training data would be lost.
