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
export async function startApp({ profiles, online = true }) {
  const stored = structuredClone(profiles);
  const elements = {};
  const element = (id) => (elements[id] ??= fakeElement());

  let watcher = null;
  const notify = (id) => {
    const target = watcher;
    if (!target || target.id !== id) return;
    const data = structuredClone(stored[id]);
    setTimeout(() => { if (watcher === target) target.callback(data); }, 5);
  };
  const list = () => Object.entries(stored).map(([id, p]) => ({ id, name: p.name, hidden: !!p.hidden }));

  const Firebase = {
    onWriteError() {},
    onAuthChange: (callback) => callback({ uid: 'user', email: 'user@example.com' }),
    ensureUserDoc: async () => ({ currentProfileId: Object.keys(stored)[0] }),
    watchUserDoc: () => () => {},
    listProfiles: async () => list(),
    setCurrentProfileId: async () => {},
    loadProfileData: async (uid, id) => structuredClone(stored[id]),
    watchCurrentProfile(uid, id, callback) {
      const mine = { id, callback };
      watcher = mine;
      notify(id);
      return () => { if (watcher === mine) watcher = null; };
    },
    // Like Firestore: applied on the device at once, confirmed by the server later or (offline) never.
    async saveProfileData(uid, id, data, { waitForServer = true } = {}) {
      Object.assign(stored[id], structuredClone(data));
      notify(id);
      if (waitForServer) await (online ? sleep(50) : new Promise(() => {}));
    }
  };

  const context = {
    document: {
      getElementById: element,
      documentElement: fakeElement(),
      addEventListener() {},
      querySelector: () => null,
      activeElement: null,
      visibilityState: 'visible'
    },
    console, setTimeout, clearTimeout, URL, URLSearchParams,
    navigator: { onLine: online },
    location: { search: '', href: 'http://localhost/', origin: 'http://localhost', pathname: '/' },
    history: { pushState() {}, replaceState() {}, back() {}, go() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    addEventListener() {},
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
  return { app: context, state: context.state, stored, element };
}
