// Local test copy of the website, connected to the Firebase emulators instead of the real project:
//   npm run dev      then open http://localhost:8090
// Everything (accounts, profiles) lives in the emulators and is gone when they stop.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const PORT = 8090;
const root = new URL('..', import.meta.url).pathname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };

// The app itself has no emulator code; the connection is added to the copy served here.
function connectToEmulators(source) {
  const add = (text, after, line) => {
    if (!text.includes(after)) throw new Error(`firebase-init.js no longer contains "${after}"; update scripts/dev-server.mjs`);
    return text.replace(after, () => `${line}\n${after}`);
  };
  let out = source.replace('initializeAuth,', 'initializeAuth, connectAuthEmulator,').replace('initializeFirestore,', 'initializeFirestore, connectFirestoreEmulator,');
  out = add(out, 'auth.authStateReady()', "connectAuthEmulator(auth, 'http://127.0.0.1:9099');");
  return add(out, 'const DEFAULT_PROFILE_DATA', "connectFirestoreEmulator(db, '127.0.0.1', 8085);");
}

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
  const file = path === '/' ? '/index.html' : path;
  try {
    if (file === '/sw.js') throw new Error('no offline cache while testing');
    let body = await readFile(join(root, file));
    if (file === '/firebase-init.js') body = connectToEmulators(body.toString());
    if (file === '/firebase-config.js') body = "window.FIREBASE_CONFIG = { apiKey: 'demo', projectId: 'demo-anvil' }; window.ANVIL_SIGNUP_OPEN = true;";
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Test copy of Anvil: http://localhost:${PORT} (Ctrl+C to stop)`));
