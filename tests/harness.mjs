// Runs the real app.js against a minimal fake page and an in-memory Firebase, so behaviour can be tested without
// a browser, an account or any dependency.
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import vm from 'node:vm';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const APP_SOURCE = read('app.js');
const PROGRAM_JSON = read('program_data.json');

export { sleep };

function fakeElement() {
  const classes = new Set(['hidden']);
  return {
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      toggle: (c, on = !classes.has(c)) => { if (on) classes.add(c); else classes.delete(c); },
      contains: (c) => classes.has(c)
    },
    addEventListener() {},
    contains: () => false,
    focus() {},
    dataset: {},
    style: {},
    innerHTML: '',
    textContent: '',
    value: ''
  };
}

export function profile(overrides = {}) {
  const lift = () => ({ weight: '', reps: '', rpe: '', e1rm: null });
  return {
    name: 'Profile',
    maxes: { squat: lift(), bench: lift(), deadlift: lift() },
    rounding: 2.5,
    customExercises: {},
    logs: {},
    trackedLifts: {},
    ...overrides
  };
}

// Starts the app signed in, on the first of `profiles` ({ id: profile data }).
// online: false makes the server never confirm a write, as Firestore behaves without a connection.
// search: the page's query string, e.g. a share link's.
// signedIn: false opens the app without an account, as a share link's visitor may.
// slow: { id: ms } delays the first data of a profile. fire(type) triggers a window or document event.
export async function startApp({ profiles, online = true, slow = {}, search = '', signedIn = true }) {
  const stored = structuredClone(profiles);
  const elements = {};
  const element = (id) => (elements[id] ??= fakeElement());

  const watchers = new Set();
  const notify = (id, delay = 5) => {
    for (const target of watchers) {
      if (target.id !== id || !stored[id]) continue;
      const data = structuredClone(stored[id]);
      setTimeout(() => { if (watchers.has(target)) target.callback(data); }, delay);
    }
  };
  const list = () => Object.entries(stored).map(([id, p]) => ({ id, name: p.name, hidden: !!p.hidden, linkSharing: p.linkSharing === true }));

  let authCallback = null;
  const Firebase = {
    onWriteError() {},
    onAuthChange(callback) {
      authCallback = callback;
      callback(signedIn ? { uid: 'user', email: 'user@example.com' } : null);
    },
    signOutUser: async () => authCallback(null),
    deleteProfile: async (uid, id) => { delete stored[id]; },
    ensureUserDoc: async () => ({ currentProfileId: Object.keys(stored)[0] }),
    watchUserDoc: () => () => {},
    listProfiles: async () => list(),
    setCurrentProfileId: async () => {},
    // Like firestore.rules: other people's profiles are readable only while link sharing is on.
    async loadProfileData(uid, id) {
      if (uid !== 'user' && stored[id]?.linkSharing !== true) throw Object.assign(new Error('refused'), { code: 'permission-denied' });
      return structuredClone(stored[id]);
    },
    async setLinkSharing(uid, id, on) {
      Object.assign(stored[id], { linkSharing: on, viewerEmails: [] });
      if (!on) for (const w of watchers) if (w.id === id && w.uid !== 'user') { watchers.delete(w); w.onError({ code: 'permission-denied' }); }
    },
    watchCurrentProfile(uid, id, callback, onError) {
      const mine = { uid, id, callback, onError };
      watchers.add(mine);
      notify(id, slow[id]);
      return () => watchers.delete(mine);
    },
    // Like Firestore: applied on the device at once, confirmed by the server later or (offline) never.
    async saveProfileData(uid, id, data, { waitForServer = true } = {}) {
      stored[id] = { ...stored[id], ...structuredClone(data) }; // like setDoc: creates the document if it's missing
      notify(id);
      if (waitForServer) await (online ? sleep(50) : new Promise(() => {}));
    }
  };

  const saved = {};
  const listeners = {};
  const addEventListener = (type, callback) => { (listeners[type] ??= []).push(callback); };
  const fire = (type) => (listeners[type] || []).forEach((callback) => callback({}));

  const context = {
    document: {
      getElementById: element,
      documentElement: fakeElement(),
      addEventListener,
      querySelector: () => null,
      activeElement: null,
      visibilityState: 'visible'
    },
    console, setTimeout, clearTimeout, URL, URLSearchParams,
    navigator: { onLine: online },
    location: { search, href: 'http://localhost/', origin: 'http://localhost', pathname: '/' },
    history: { pushState() {}, replaceState() {}, back() {}, go() {} },
    localStorage: { getItem: (k) => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; }, removeItem: (k) => { delete saved[k]; } },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    addEventListener,
    confirm: () => true,
    alert() {},
    fetch: async () => ({ json: async () => JSON.parse(PROGRAM_JSON) }),
    Firebase,
    __firebaseReady: true
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(`${APP_SOURCE}\nwindow.state = state;`, context, { filename: 'app.js' });
  await sleep(30);
  return { app: context, state: context.state, stored, element, fire, saved };
}
