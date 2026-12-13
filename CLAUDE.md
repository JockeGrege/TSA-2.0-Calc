# Anvil (TSA-2.0-Calc)

Mobile-first tracker for the TSA Intermediate 2.0 program. See `README.md` for features and setup.

**Status:** last release 1.4.1 (2026-12-13, tag `v1.4.1`: edits stay in the right profile, special characters shown as typed, Linux Android build, first tests). Next: phase 2, release 1.5.0, branch `phase2/share-link`, waiting for a go.

**Way of working:** the phased-delivery skill; plans in `docs/phaseN-plan.md`, releases in `docs/release.md`. One phase = one branch (`phaseN/<name>`) = one version.

## Stack
- Vanilla JS, no framework, no bundler. GitHub Pages serves the repo root from `main`, so **merging to `main` is a production deploy**.
- `scripts/build-www.mjs` builds `www/` for the Android app (Capacitor, `com.anvilstrength.app`).
- `app.js`: global `state`, `render()` builds HTML strings. `firebase-init.js`: all Firebase access, exposed as `window.Firebase`.

## Hard rules
- The repo is public and `docs/` is gitignored on purpose. Never commit anything from `docs/`, and don't describe unreleased security problems in commits, branches, PRs or this file.
- Never commit or print the signing keystore, its passwords, or `google-services.json`.
- A release bumps `APP_VERSION` (`app.js`), `version` (`package.json` and `package-lock.json`) and `CACHE_VERSION` (`sw.js`) together.
- A new file the web app loads must be added to `APP_SHELL` (`sw.js`) and `WEB_FILES` (`scripts/build-www.mjs`).
- The Firebase SDK version appears in `firebase-init.js`, `sw.js` and `scripts/build-www.mjs`; change all three together.
- Never make startup or a user action wait for the network (see "Offline app shell" in the README).
- Run `npm test` before every commit that touches `app.js`. Values from a profile go through `escapeHtml()` in HTML, and new profile fields are loaded in `applyProfileData()`.
- Never uninstall the Android app from a phone to get past a signature mismatch: unsynced training data would be lost.
