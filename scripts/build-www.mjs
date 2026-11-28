// Builds www/, the folder Capacitor packages into the Android app.
// The web app itself is still served straight from the repo root by GitHub Pages; this copy only
// differs in two ways: no service worker (the app's files are already on the phone), and the
// Firebase SDK is bundled locally instead of loaded from gstatic, so the app can cold start offline.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const FIREBASE_VERSION = '12.18.0';
const CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/`;
const SDK_FILES = ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'];
const WEB_FILES = ['index.html', 'app.js', 'styles.css', 'manifest.json', 'program_data.json', 'firebase-config.js', 'firebase-init.js'];

const root = new URL('..', import.meta.url).pathname;
const out = join(root, 'www');
const cache = join(root, '.cache', 'firebase', FIREBASE_VERSION);

// Every CDN URL firebase-init.js imports must belong to the version bundled here.
const init = readFileSync(join(root, 'firebase-init.js'), 'utf8');
const cdnUrls = [...init.matchAll(/https:\/\/www\.gstatic\.com\/firebasejs\/[^"']+/g)].map((m) => m[0]);
const stray = cdnUrls.filter((u) => !u.startsWith(CDN));
if (stray.length) throw new Error(`firebase-init.js uses another SDK version than ${FIREBASE_VERSION}: ${stray.join(', ')}. Update FIREBASE_VERSION in scripts/build-www.mjs.`);

mkdirSync(cache, { recursive: true });
for (const f of SDK_FILES) {
  const p = join(cache, f);
  if (existsSync(p)) continue;
  const res = await fetch(CDN + f);
  if (!res.ok) throw new Error(`Downloading ${CDN + f} failed: ${res.status}`);
  writeFileSync(p, await res.text());
}

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'vendor', 'firebase'), { recursive: true });
for (const f of WEB_FILES) cpSync(join(root, f), join(out, f));
cpSync(join(root, 'assets'), join(out, 'assets'), { recursive: true });

// The SDK modules import each other by absolute CDN URL; point them at the local copies.
for (const f of SDK_FILES) {
  const src = readFileSync(join(cache, f), 'utf8').replaceAll(CDN, './');
  writeFileSync(join(out, 'vendor', 'firebase', f), src);
}
writeFileSync(join(out, 'firebase-init.js'), init.replaceAll(CDN, './vendor/firebase/'));

// Capacitor's JS runtime gives the page window.Capacitor.registerPlugin (there's no bundler to import it).
// It must load before app.js and firebase-init.js, which check window.Capacitor to detect the app.
cpSync(join(root, 'node_modules', '@capacitor', 'core', 'dist', 'capacitor.js'), join(out, 'capacitor.js'));
const html = readFileSync(join(out, 'index.html'), 'utf8');
const firstScript = html.indexOf('<script');
if (firstScript < 0) throw new Error('index.html has no <script> tag to insert capacitor.js before');
writeFileSync(join(out, 'index.html'), html.slice(0, firstScript) + '<script src="capacitor.js"></script>\n  ' + html.slice(firstScript));

console.log(`www/ built (Firebase SDK ${FIREBASE_VERSION} bundled)`);
