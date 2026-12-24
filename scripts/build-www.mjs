// Builds www/, the folder Capacitor packages into the Android app.
// The web app itself is still served straight from the repo root by GitHub Pages; this copy only
// differs in two ways: no service worker (the app's files are already on the phone), and the
// Firebase SDK is bundled locally instead of loaded from gstatic, so the app can cold start offline.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const FIREBASE_VERSION = '12.18.0';
const CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/`;
const SDK_FILES = ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'];
const WEB_FILES = ['index.html', 'app.js', 'sets.js', 'styles.css', 'manifest.json', 'program_data.json', 'firebase-config.js', 'firebase-init.js', 'library.js', 'workouts.js', 'earned.js', 'machines.js', 'machine-editor.js', 'transfer.js', 'board.js', 'board.css', 'scheme-editor.js'];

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

// Google Fonts: bundle the stylesheet and font files too, so first paint never waits on fonts.googleapis.com.
// The stylesheet URL is read from index.html, so changing fonts there carries over automatically.
const FONT_CSS_LINK = /<link href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)" rel="stylesheet" \/>/;
const FONT_PRECONNECTS = /\s*<link rel="preconnect" href="https:\/\/fonts\.(googleapis|gstatic)\.com"[^>]*\/>/g;
let page = readFileSync(join(out, 'index.html'), 'utf8');
const fontLink = page.match(FONT_CSS_LINK);
if (fontLink) {
  const fontCache = join(root, '.cache', 'fonts');
  mkdirSync(fontCache, { recursive: true });
  mkdirSync(join(out, 'fonts'), { recursive: true });
  const cssUrl = fontLink[1].replaceAll('&amp;', '&');
  const cssCacheFile = join(fontCache, Buffer.from(cssUrl).toString('base64url').slice(-80) + '.css');
  if (!existsSync(cssCacheFile)) {
    // Google serves woff2 only to browsers it recognises.
    const res = await fetch(cssUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36' } });
    if (!res.ok) throw new Error(`Downloading ${cssUrl} failed: ${res.status}`);
    writeFileSync(cssCacheFile, await res.text());
  }
  let css = readFileSync(cssCacheFile, 'utf8');
  for (const url of new Set(css.match(/https:\/\/fonts\.gstatic\.com\/[^)]+/g) || [])) {
    const name = url.split('/').slice(-3).join('-');
    const cached = join(fontCache, name);
    if (!existsSync(cached)) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Downloading ${url} failed: ${res.status}`);
      writeFileSync(cached, Buffer.from(await res.arrayBuffer()));
    }
    cpSync(cached, join(out, 'fonts', name));
    css = css.replaceAll(url, `./${name}`);
  }
  writeFileSync(join(out, 'fonts', 'fonts.css'), css);
  page = page.replace(fontLink[0], '<link href="fonts/fonts.css" rel="stylesheet" />').replace(FONT_PRECONNECTS, '');
  writeFileSync(join(out, 'index.html'), page);
}
if (page.includes('fonts.googleapis.com/css')) throw new Error('index.html loads Google Fonts in a way FONT_CSS_LINK no longer matches; update it in scripts/build-www.mjs');

// Capacitor's JS runtime gives the page window.Capacitor.registerPlugin (there's no bundler to import it).
// It must load before app.js and firebase-init.js, which check window.Capacitor to detect the app.
cpSync(join(root, 'node_modules', '@capacitor', 'core', 'dist', 'capacitor.js'), join(out, 'capacitor.js'));
const html = readFileSync(join(out, 'index.html'), 'utf8');
const firstScript = html.indexOf('<script');
if (firstScript < 0) throw new Error('index.html has no <script> tag to insert capacitor.js before');
writeFileSync(join(out, 'index.html'), html.slice(0, firstScript) + '<script src="capacitor.js"></script>\n  ' + html.slice(firstScript));

console.log(`www/ built (Firebase SDK ${FIREBASE_VERSION} and fonts bundled)`);
