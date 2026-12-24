import { initializeApp } from "https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js";
import {
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  browserPopupRedirectResolver,
  getRedirectResult,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signInWithCredential,
  GoogleAuthProvider,
  signOut
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDoc,
  getDocFromCache,
  setDoc,
  collection,
  getDocs,
  getDocsFromCache,
  deleteDoc,
  updateDoc,
  writeBatch,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";

// Firebase Auth re-checks the saved account with Google (accounts:lookup) on every startup, and doesn't report the
// signed-in user until that answers. On a connection that hangs instead of failing (weak signal, or a VPN with no
// network underneath) that took up to 60 s on phones, stuck on "Loading…", and it costs a round trip on every
// normal start too. When that check fails with a network error Firebase simply keeps the saved user, and a deleted
// or disabled account is still caught at the next token refresh. So during startup the check is answered straight
// away with a network failure; after startup (sign-in, sign-up) it goes through normally.
const ACCOUNT_LOOKUP_URL = "https://identitytoolkit.googleapis.com/v1/accounts:lookup";
let authStarted = false;
const browserFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  const url = typeof input === "string" ? input : (input?.url || String(input));
  if (!authStarted && url.startsWith(ACCOUNT_LOOKUP_URL)) return Promise.reject(new TypeError("Account check skipped during startup"));
  return browserFetch(input, init);
};

const app = initializeApp(window.FIREBASE_CONFIG);
// Not getAuth(): that also installs the popup/redirect helper, and on phones (and Safari) Firebase loads that
// helper's Google page from the network *before* reporting the signed-in user. Offline, that made startup wait
// on "Loading…". Same storage as getAuth (so existing sessions carry over); the helper is passed only to the
// calls that open Google's web sign-in.
const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence]
});
auth.authStateReady().finally(() => { authStarted = true; });

// Without the helper installed at startup, a finished redirect sign-in isn't picked up automatically,
// so collect it here, but only after a redirect we started (this needs the network).
const REDIRECT_FLAG = "anvil-google-redirect";
try {
  if (sessionStorage.getItem(REDIRECT_FLAG)) {
    sessionStorage.removeItem(REDIRECT_FLAG);
    getRedirectResult(auth, browserPopupRedirectResolver).catch((e) => console.warn("Google redirect sign-in failed", e));
  }
} catch (e) { /* sessionStorage unavailable: nothing to collect */ }
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

const DEFAULT_PROFILE_DATA = {
  maxes: {
    squat: { weight: "", reps: "", rpe: "", e1rm: null },
    bench: { weight: "", reps: "", rpe: "", e1rm: null },
    deadlift: { weight: "", reps: "", rpe: "", e1rm: null }
  },
  rounding: 2.5,
  customExercises: {},
  logs: {},
  trackedLifts: {},
  trackSbd: true,
  weekTitles: {},
  hidden: false,
  shareCode: null,
  plateSettings: {
    barbellKg: 20,
    barbellLb: 45,
    collars: false,
    platesKg: Object.fromEntries([25, 20, 15, 10, 5, 2.5, 1.25, 1, 0.5].map((d) => [d, { count: 0, unlimited: d > 1 }])),
    platesLb: Object.fromEntries([45, 35, 25, 10, 5, 2.5].map((d) => [d, { count: 0, unlimited: true }]))
  }
};

// ---------- Offline-friendly writes and reads ----------
// Firestore applies a write to the on-device cache (and to every listener) straight away and syncs it to the server
// whenever it can. The write's promise only settles once the server confirms, so awaiting it froze the app offline or
// on a hanging connection. Writes made through applyLocally() return once queued locally; if the server later rejects
// one (e.g. a rules error), the app is told through onWriteError().
let writeErrorHandler = null;
function onWriteError(callback) {
  writeErrorHandler = callback;
}
function applyLocally(serverConfirmation, what) {
  serverConfirmation.catch((e) => {
    console.error(`Saving ${what} failed`, e);
    writeErrorHandler?.(what, e);
  });
}

// Server-first reads (getDoc/getDocs) wait up to ~10 s on a hanging connection before Firestore falls back to the
// cache. Give the server a short head start instead, then use what's on the device if it has anything.
const SERVER_READ_GRACE_MS = 1500;
const TIMED_OUT = Symbol("timed out");
async function readPreferringServer(serverRead, cacheRead, isUsable) {
  const server = serverRead();
  server.catch(() => {}); // may lose the race below; its failure is handled (or irrelevant) either way
  const first = await Promise.race([server, new Promise((r) => setTimeout(() => r(TIMED_OUT), SERVER_READ_GRACE_MS))]);
  if (first !== TIMED_OUT) return first;
  const cached = await cacheRead().catch(() => null);
  return cached && isUsable(cached) ? cached : server;
}
const readDoc = (ref) => readPreferringServer(() => getDoc(ref), () => getDocFromCache(ref), (snap) => snap.exists());
const readDocs = (query, { allowEmpty }) => readPreferringServer(() => getDocs(query), () => getDocsFromCache(query), (snap) => allowEmpty || !snap.empty);

function userDocRef(uid) {
  return doc(db, "users", uid);
}

function profileDocRef(uid, profileId) {
  return doc(db, "users", uid, "profiles", profileId);
}

function profilesCollectionRef(uid) {
  return collection(db, "users", uid, "profiles");
}

function blueprintDocRef(uid, blueprintId) {
  return doc(db, "users", uid, "blueprints", blueprintId);
}

function blueprintsCollectionRef(uid) {
  return collection(db, "users", uid, "blueprints");
}

async function signUpEmail(email, password) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  return cred.user;
}

async function signInEmail(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

// Android app only (Capacitor). Google blocks its sign-in page inside app web views, so the app signs in
// with the phone's Google account natively and hands the resulting token to the Firebase web SDK.
const isNativeApp = () => !!window.Capacitor?.isNativePlatform?.();
let nativeAuthPlugin = null;
const nativeAuth = () => (nativeAuthPlugin ??= window.Capacitor.registerPlugin("FirebaseAuthentication"));

async function signInGoogle() {
  const provider = new GoogleAuthProvider();
  if (isNativeApp()) {
    const result = await nativeAuth().signInWithGoogle();
    const idToken = result?.credential?.idToken;
    if (!idToken) return null;
    const cred = await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
    return cred.user;
  }
  try {
    const cred = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
    return cred.user;
  } catch (err) {
    if (err.code === "auth/popup-blocked" || err.code === "auth/popup-closed-by-user") {
      try { sessionStorage.setItem(REDIRECT_FLAG, "1"); } catch (e) { /* redirect result then arrives on the next start */ }
      await signInWithRedirect(auth, provider, browserPopupRedirectResolver);
      return null;
    }
    throw err;
  }
}

async function signOutUser() {
  await signOut(auth);
  // Also forget the native Google session, so the next sign-in offers the account picker again.
  if (isNativeApp()) await nativeAuth().signOut().catch(() => {});
}

function onAuthChange(callback) {
  return onAuthStateChanged(auth, callback);
}

// Cache-first: getDoc() waits for the server whenever the browser thinks it's online, which on a
// bad connection means up to Firestore's 10s timeout before startup can continue.
async function ensureUserDoc(uid, email) {
  const ref = userDocRef(uid);
  const cached = await getDocFromCache(ref).catch(() => null);
  if (cached?.exists()) return cached.data();
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    const data = { email: email || null, currentProfileId: null, createdAt: serverTimestamp() };
    applyLocally(setDoc(ref, data), "your account");
    return data;
  }
  return snap.data();
}

async function setCurrentProfileId(uid, profileId) {
  applyLocally(setDoc(userDocRef(uid), { currentProfileId: profileId }, { merge: true }), "the selected profile");
}

// Appearance setting, stored on the account so the website and the Android app follow each other.
async function setTheme(uid, theme) {
  applyLocally(setDoc(userDocRef(uid), { theme }, { merge: true }), "the theme");
}

// Live account settings (currently the theme): fires with the device copy first, then with changes from other devices.
function watchUserDoc(uid, callback) {
  return onSnapshot(userDocRef(uid), (snap) => { if (snap.exists()) callback(snap.data()); }, (e) => console.warn("Account settings listener failed", e));
}

async function listProfiles(uid, { preferCache = false } = {}) {
  let snap = preferCache ? await getDocsFromCache(profilesCollectionRef(uid)).catch(() => null) : null;
  // An empty list never counts as usable: every account has at least one profile.
  if (!snap || snap.empty) snap = await readDocs(profilesCollectionRef(uid), { allowEmpty: false });
  const profiles = [];
  snap.forEach((d) => profiles.push({ id: d.id, name: d.data().name || "Untitled", hidden: !!d.data().hidden, shareCode: rememberShareCode(d) }));
  return profiles;
}

async function createProfile(uid, name, seedData) {
  const ref = doc(profilesCollectionRef(uid));
  const data = {
    name,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...DEFAULT_PROFILE_DATA,
    ...(seedData || {})
  };
  applyLocally(setDoc(ref, data), "the new profile");
  return ref.id;
}

async function renameProfile(uid, profileId, name) {
  applyLocally(setDoc(profileDocRef(uid, profileId), { name, updatedAt: serverTimestamp() }, { merge: true }), "the profile name");
  updateSharedCopy(profileId, { name });
}

async function setProfileHidden(uid, profileId, hidden) {
  applyLocally(setDoc(profileDocRef(uid, profileId), { hidden: !!hidden, updatedAt: serverTimestamp() }, { merge: true }), "the profile's visibility");
}

async function deleteProfile(uid, profileId) {
  const code = shareCodes.get(profileId);
  applyLocally(deleteDoc(profileDocRef(uid, profileId)), "the profile deletion");
  if (code) deleteDoc(shareDocRef(code)).catch((e) => console.warn("Removing the shared copy failed", e));
  shareCodes.delete(profileId);
}

async function loadProfileData(uid, profileId) {
  const snap = await readDoc(profileDocRef(uid, profileId));
  return snap.exists() ? snap.data() : null;
}

// Returns the server confirmation by default: autosave uses it for the sync indicator (without blocking on it).
// Pass { waitForServer: false } to return as soon as the change is applied on the device.
async function saveProfileData(uid, profileId, data, { waitForServer = true } = {}) {
  // mergeFields (not a plain {merge: true}) so each top-level field - customExercises,
  // logs, etc. - is REPLACED wholesale. A plain merge:true recursively merges into nested
  // map fields, silently preserving any subkey (e.g. a deleted day's exercise override)
  // that isn't present in the new value, since Firestore has no way to distinguish
  // "delete this subkey" from "I just didn't mention it" without an explicit deleteField().
  const write = setDoc(
    profileDocRef(uid, profileId),
    { ...data, updatedAt: serverTimestamp() },
    { mergeFields: [...Object.keys(data), 'updatedAt'] }
  );
  updateSharedCopy(profileId, data);
  if (!waitForServer) return applyLocally(write, "the profile");
  await write;
}

// preferCache: read what's on the device (right after a change, it already includes it). An empty cached
// list is trusted too: having no blueprints is normal.
async function listBlueprints(uid, { preferCache = false } = {}) {
  const query = blueprintsCollectionRef(uid);
  const cached = preferCache ? await getDocsFromCache(query).catch(() => null) : null;
  const snap = cached || await readDocs(query, { allowEmpty: true });
  const blueprints = [];
  snap.forEach((d) => blueprints.push({ id: d.id, name: d.data().name || "Untitled" }));
  return blueprints;
}

async function createBlueprint(uid, name, data) {
  const ref = doc(blueprintsCollectionRef(uid));
  applyLocally(setDoc(ref, {
    name,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    maxes: data.maxes,
    rounding: data.rounding,
    customExercises: data.customExercises,
    plateSettings: data.plateSettings,
    trackedLifts: data.trackedLifts,
    trackSbd: data.trackSbd !== false,
    weekTitles: data.weekTitles || {}
  }), "the blueprint");
  return ref.id;
}

async function renameBlueprint(uid, blueprintId, name) {
  applyLocally(setDoc(blueprintDocRef(uid, blueprintId), { name, updatedAt: serverTimestamp() }, { merge: true }), "the blueprint name");
}

async function deleteBlueprint(uid, blueprintId) {
  applyLocally(deleteDoc(blueprintDocRef(uid, blueprintId)), "the blueprint deletion");
}

async function loadBlueprintData(uid, blueprintId) {
  // A blueprint's contents never change after it's saved (only its name can), so a copy on the device is current.
  const ref = blueprintDocRef(uid, blueprintId);
  const cached = await getDocFromCache(ref).catch(() => null);
  if (cached?.exists()) return cached.data();
  const snap = await readDoc(ref);
  return snap.exists() ? snap.data() : null;
}

// ---------- Progression library ----------
// The person's own progression schemes, shared by all their profiles (see library.js for what's in one).
function schemeDocRef(uid, schemeId) {
  return doc(db, "users", uid, "schemes", schemeId);
}

async function listSchemes(uid) {
  const snap = await readDocs(collection(db, "users", uid, "schemes"), { allowEmpty: true });
  return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
}

async function saveScheme(uid, scheme) {
  applyLocally(setDoc(schemeDocRef(uid, scheme.id), { ...scheme, updatedAt: serverTimestamp() }), "the progression");
}

async function deleteScheme(uid, schemeId) {
  applyLocally(deleteDoc(schemeDocRef(uid, schemeId)), "the progression's deletion");
}

// The person's machines and what their numbers really weigh (see machines.js for what's in one).
function machineDocRef(uid, machineId) {
  return doc(db, "users", uid, "equipment", machineId);
}

// A machine's large picture is a document of its own beside it, so that typing in the editor doesn't upload it every time.
// The small one (thumb) is in the machine itself.
function machinePictureRef(uid, machineId) {
  return doc(db, "users", uid, "equipment", `${machineId}-picture`);
}

// Calls back with all of them: the device's copy first, then after every change, also from another device.
function watchMachines(uid, callback) {
  machines = null;
  return onSnapshot(collection(db, "users", uid, "equipment"),
    (snap) => {
      const docs = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      const pictures = new Map(docs.filter((d) => d.pictureOf).map((d) => [d.pictureOf, d.picture]));
      machines = docs.filter((d) => !d.pictureOf);
      callback(machines.map((m) => ({ ...m, picture: pictures.get(m.id) ?? null })));
    },
    (e) => console.warn("Machines unavailable", e));
}

async function saveMachine(uid, { picture, ...machine }) {
  applyLocally(setDoc(machineDocRef(uid, machine.id), { ...machine, updatedAt: serverTimestamp() }), "the machine");
  machinesChanged([...(machines ?? []).filter((m) => m.id !== machine.id), machine], machine.id);
}

async function deleteMachine(uid, machineId) {
  applyLocally(deleteDoc(machineDocRef(uid, machineId)), "the machine's deletion");
  machinesChanged((machines ?? []).filter((m) => m.id !== machineId), machineId);
  saveMachinePicture(uid, machineId, null);
}

// picture: a data URL, or null to remove it.
async function saveMachinePicture(uid, machineId, picture) {
  const ref = machinePictureRef(uid, machineId);
  applyLocally(picture ? setDoc(ref, { pictureOf: machineId, picture, updatedAt: serverTimestamp() }) : deleteDoc(ref), "the picture");
}

// What the person wrote or chose for exercises, the same in every profile: { exerciseId: { name, note, category, sides } }.
async function loadExerciseDetails(uid) {
  const snap = await readDocs(collection(db, "users", uid, "exercises"), { allowEmpty: true });
  return Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
}

// Calls back with the same, the device's copy first, then after every change.
function watchExerciseDetails(uid, callback) {
  return onSnapshot(collection(db, "users", uid, "exercises"),
    (snap) => callback(Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]))),
    (e) => console.warn("Exercise settings unavailable", e));
}

async function saveExerciseDetails(uid, exerciseId, details) {
  const ref = doc(db, "users", uid, "exercises", exerciseId);
  applyLocally(setDoc(ref, { ...details, updatedAt: serverTimestamp() }, { merge: true }), "the exercise");
}

// Colours chosen on the board: { groups: { original: "red" }, schemes: { "tsa-scheme-deadlift": "blue" } }.
async function loadBoardColors(uid) {
  const snap = await readDoc(userDocRef(uid));
  return snap.data()?.boardColors || {};
}

async function saveBoardColors(uid, boardColors) {
  applyLocally(setDoc(userDocRef(uid), { boardColors }, { mergeFields: ["boardColors"] }), "the board's colours");
}

// Everything the account's profiles can refer to, for an export or import: { schemes, machines (pictures included), exercises,
// colors, certain }. An empty list on the device isn't trusted here: it may not have been loaded yet. certain: false if any of
// it came from the device, so something could be missing.
async function loadLibrary(uid) {
  let certain = true;
  const read = async (name) => {
    const snap = await readDocs(collection(db, "users", uid, name), { allowEmpty: false });
    if (snap.metadata.fromCache) certain = false;
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  };
  const readColors = async () => {
    const snap = await readDoc(userDocRef(uid));
    if (snap.metadata.fromCache) certain = false;
    return snap.data()?.boardColors || {};
  };
  const [schemes, equipment, exercises, colors] = await Promise.all([read("schemes"), read("equipment"), read("exercises"), readColors()]);
  const pictures = new Map(equipment.filter((d) => d.pictureOf).map((d) => [d.pictureOf, d.picture]));
  return {
    schemes,
    machines: equipment.filter((d) => !d.pictureOf).map((m) => ({ ...m, picture: pictures.get(m.id) ?? null })),
    exercises: Object.fromEntries(exercises.map(({ id, ...details }) => [id, details])),
    colors,
    certain
  };
}

// A new profile with what it needs in the library (see planImport() in transfer.js), all at once or not at all.
async function importProfile(uid, name, seedData, library) {
  const batch = writeBatch(db);
  const updatedAt = serverTimestamp();
  const ref = doc(profilesCollectionRef(uid));
  batch.set(ref, { ...DEFAULT_PROFILE_DATA, ...seedData, name, createdAt: updatedAt, updatedAt });
  library.schemes.forEach((s) => batch.set(schemeDocRef(uid, s.id), { ...s, updatedAt }));
  library.machines.forEach(({ picture, ...m }) => {
    batch.set(machineDocRef(uid, m.id), { ...m, updatedAt });
    if (picture) batch.set(machinePictureRef(uid, m.id), { pictureOf: m.id, picture, updatedAt });
  });
  Object.entries(library.exercises).forEach(([id, details]) => batch.set(doc(db, "users", uid, "exercises", id), { ...details, updatedAt }, { merge: true }));
  if (Object.keys(library.colors).length) batch.set(userDocRef(uid), { boardColors: { schemes: library.colors } }, { merge: true });
  applyLocally(batch.commit(), "the imported profile");
  return ref.id;
}

// ---------- Link sharing ----------
// A shared profile has a read-only copy at shares/{code}, where code is the random part of its link. The profile's own
// shareCode says which code is current; firestore.rules refuses every other one. Each time sharing is turned on it
// gets a new code, so old links never work again. Changes to a profile are written to its copy as well.
const SHARED_FIELDS = ["name", "maxes", "rounding", "customExercises", "e1rms", "jumps", "machines", "logs", "plateSettings", "trackedLifts", "trackSbd", "weekTitles"];
const shareCodes = new Map(); // profile id -> current code, kept up to date from every profile read below
const chosenMachines = new Map(); // profile id -> { exercise name: machine id }, kept up to date in the same way

// The copy also has the machines its exercises are on, as machineList, so a coach sees what was set. Without the pictures
// and the person's own notes.
let machines = null; // the account's, once loaded
const SHARED_MACHINE_FIELDS = ["id", "name", "kind", "settings", "plates", "readings", "coefficients", "fixed"];
function machinesFor(chosen) {
  const used = new Set(Object.values(chosen || {}));
  return machines.filter((m) => used.has(m.id))
    .map((m) => Object.fromEntries(SHARED_MACHINE_FIELDS.filter((f) => m[f] !== undefined).map((f) => [f, m[f]])));
}

function machinesChanged(list, machineId) {
  machines = list;
  shareCodes.forEach((code, profileId) => {
    const chosen = chosenMachines.get(profileId);
    if (Object.values(chosen || {}).includes(machineId)) updateSharedCopy(profileId, { machines: chosen });
  });
}

function shareDocRef(code) {
  return doc(db, "shares", code);
}

function rememberShareCode(snap) {
  const code = snap.data().shareCode;
  chosenMachines.set(snap.id, snap.data().machines);
  if (code) shareCodes.set(snap.id, code);
  else shareCodes.delete(snap.id);
  return code || null;
}

function sharedFieldsOf(data) {
  return Object.fromEntries(SHARED_FIELDS.filter((f) => data[f] !== undefined).map((f) => [f, data[f]]));
}

// Separate from the profile's own write on purpose: if sharing was turned off on another device in the meantime this
// one is refused, and that must never take the person's training data with it.
function updateSharedCopy(profileId, data) {
  const code = shareCodes.get(profileId);
  const changes = sharedFieldsOf(data);
  if (data.machines) {
    chosenMachines.set(profileId, data.machines);
    if (machines) changes.machineList = machinesFor(data.machines);
  }
  if (!code || !Object.keys(changes).length) return;
  updateDoc(shareDocRef(code), changes).catch((e) => console.warn("Updating the shared copy failed", e));
}

// Returns the new link's code, or null when turned off.
async function setLinkSharing(uid, profileId, on) {
  const ref = profileDocRef(uid, profileId);
  const snap = await readDoc(ref);
  if (!snap.exists()) throw new Error("Profile not found");
  const oldCode = rememberShareCode(snap);
  const code = on ? doc(collection(db, "shares")).id : null;
  if (on && !machines) {
    const all = await readDocs(collection(db, "users", uid, "equipment"), { allowEmpty: true });
    machines = all.docs.map((d) => ({ ...d.data(), id: d.id })).filter((d) => !d.pictureOf);
  }
  const batch = writeBatch(db);
  // viewerEmails: sharing used to be a list of coach emails; it has no use any more.
  batch.set(ref, { shareCode: code, viewerEmails: [], updatedAt: serverTimestamp() }, { mergeFields: ["shareCode", "viewerEmails", "updatedAt"] });
  if (oldCode) batch.delete(shareDocRef(oldCode));
  if (code) batch.set(shareDocRef(code), { ownerUid: uid, profileId, ...sharedFieldsOf(snap.data()), machineList: machinesFor(snap.data().machines) });
  applyLocally(batch.commit(), "the sharing setting");
  if (code) shareCodes.set(profileId, code);
  else shareCodes.delete(profileId);
  return code;
}

async function loadSharedProfile(code) {
  const snap = await readDoc(shareDocRef(code));
  return snap.exists() ? snap.data() : null;
}

// onEnd: sharing was turned off (the copy is gone, or the server refuses it), or the connection failed for good.
function watchSharedProfile(code, callback, onEnd) {
  return onSnapshot(shareDocRef(code), (snap) => {
    if (snap.exists()) callback(snap.data());
    else if (!snap.metadata.fromCache) onEnd({ code: "permission-denied" });
  }, onEnd);
}

function watchCurrentProfile(uid, profileId, callback) {
  return onSnapshot(profileDocRef(uid, profileId), (snap) => {
    if (!snap.exists()) return;
    rememberShareCode(snap);
    callback(snap.data());
  });
}

// A new account starts with one empty profile. Returns its id, or null if the account already has profiles.
async function createFirstProfileIfNeeded(uid) {
  const existing = await listProfiles(uid);
  if (existing.length > 0) return null;
  const profileId = await createProfile(uid, "Default");
  await setCurrentProfileId(uid, profileId);
  return profileId;
}

window.Firebase = {
  onAuthChange,
  signUpEmail,
  signInEmail,
  signInGoogle,
  signOutUser,
  ensureUserDoc,
  setCurrentProfileId,
  setTheme,
  watchUserDoc,
  listProfiles,
  createProfile,
  renameProfile,
  setProfileHidden,
  deleteProfile,
  loadProfileData,
  saveProfileData,
  listBlueprints,
  createBlueprint,
  renameBlueprint,
  deleteBlueprint,
  loadBlueprintData,
  setLinkSharing,
  loadSharedProfile,
  watchSharedProfile,
  onWriteError,
  watchCurrentProfile,
  listSchemes,
  saveScheme,
  deleteScheme,
  watchMachines,
  saveMachine,
  deleteMachine,
  saveMachinePicture,
  loadExerciseDetails,
  watchExerciseDetails,
  saveExerciseDetails,
  loadBoardColors,
  saveBoardColors,
  loadLibrary,
  importProfile,
  createFirstProfileIfNeeded
};

window.__firebaseReady = true;
window.dispatchEvent(new CustomEvent("firebase-ready"));
