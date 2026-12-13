# Anvil (TSA-2.0-Calc)

Mobile-first tracker for the TSA Intermediate 2.0 program. See `README.md` for features and setup.

**Status:** last release 1.5.1 (2026-12-13, tag `v1.5.1`). Next: phase 4, release 1.6.0 (progression library and board, web only), branch `phase4/board`, agreed; steps 2b, 3 and connecting (board, Progressions page, notes, locks, Update workouts) built, waiting for the person's check; then the exercise editor, filters and archive. The full feature is split over phases 4-8; spec in `docs/phase4-spec.md`.

**Way of working:** the phased-delivery skill; plans in `docs/phaseN-plan.md`, releases in `docs/release.md`. One phase = one branch (`phaseN/<name>`) = one version.

## Stack
- Vanilla JS, no framework, no bundler. GitHub Pages serves the repo root from `main`, so **merging to `main` is a production deploy**.
- `scripts/build-www.mjs` builds `www/` for the Android app (Capacitor, `com.anvilstrength.app`).
- Checks: `npm test` (app), `npm run test:rules` (Firestore rules), `npm run dev` (test copy with emulators on port 8090).
- `app.js`: global `state`, `render()` builds HTML strings. `firebase-init.js`: all Firebase access, exposed as `window.Firebase`. `library.js`: exercises, progression schemes and links worked out from a program (pure functions). `workouts.js`: carries the board's progressions over to a profile's workouts, and undoes it (pure functions). `board.js` + `scheme-editor.js` + `board.css`: the board and its progression editor, loaded when opened.

## Hard rules
- The repo is public and `docs/` is gitignored on purpose. Never commit anything from `docs/`, and don't describe unreleased security problems in commits, branches, PRs or this file.
- Never commit or print the signing keystore, its passwords, or `google-services.json`.
- A release bumps `APP_VERSION` (`app.js`), `version` (`package.json` and `package-lock.json`) and `CACHE_VERSION` (`sw.js`) together.
- A new file the web app loads must be added to `APP_SHELL` (`sw.js`) and `WEB_FILES` (`scripts/build-www.mjs`). Exception: the board, `library.js` and `workouts.js` are website only, so they're not in `WEB_FILES`.
- The Firebase SDK version appears in `firebase-init.js`, `sw.js` and `scripts/build-www.mjs`; change all three together.
- Never make startup or a user action wait for the network (see "Offline app shell" in the README).
- Run `npm test` before every commit that touches `app.js`. Values from a profile go through `escapeHtml()` in HTML, and new profile fields are loaded in `applyProfileData()`.
- A new profile field that coaches should see must be added to `SHARED_FIELDS` (`firebase-init.js`).
- Firestore rules don't deploy with the website; the person runs `firebase deploy --only firestore:rules`.
- Never uninstall the Android app from a phone to get past a signature mismatch: unsynced training data would be lost.
