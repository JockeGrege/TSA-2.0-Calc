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

const LEGACY_STORAGE_KEY = "tsa9week_v1";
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
  viewerEmails: [],
  plateSettings: {
    barbellKg: 20,
    barbellLb: 45,
    collars: false,
    platesKg: Object.fromEntries([25, 20, 15, 10, 5, 2.5, 1.25].map((d) => [d, { count: 0, unlimited: true }])),
    platesLb: Object.fromEntries([45, 35, 25, 10, 5, 2.5].map((d) => [d, { count: 0, unlimited: true }]))
  }
};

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
    await setDoc(ref, data);
    return data;
  }
  return snap.data();
}

async function setCurrentProfileId(uid, profileId) {
  await setDoc(userDocRef(uid), { currentProfileId: profileId }, { merge: true });
}

async function listProfiles(uid, { preferCache = false } = {}) {
  let snap = preferCache ? await getDocsFromCache(profilesCollectionRef(uid)).catch(() => null) : null;
  if (!snap || snap.empty) snap = await getDocs(profilesCollectionRef(uid));
  const profiles = [];
  snap.forEach((d) => profiles.push({ id: d.id, name: d.data().name || "Untitled", hidden: !!d.data().hidden }));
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
  await setDoc(ref, data);
  return ref.id;
}

async function renameProfile(uid, profileId, name) {
  await setDoc(profileDocRef(uid, profileId), { name, updatedAt: serverTimestamp() }, { merge: true });
}

async function setProfileHidden(uid, profileId, hidden) {
  await setDoc(profileDocRef(uid, profileId), { hidden: !!hidden, updatedAt: serverTimestamp() }, { merge: true });
}

async function deleteProfile(uid, profileId) {
  await deleteDoc(profileDocRef(uid, profileId));
}

async function loadProfileData(uid, profileId) {
  const snap = await getDoc(profileDocRef(uid, profileId));
  return snap.exists() ? snap.data() : null;
}

async function saveProfileData(uid, profileId, data) {
  // mergeFields (not a plain {merge: true}) so each top-level field - customExercises,
  // logs, etc. - is REPLACED wholesale. A plain merge:true recursively merges into nested
  // map fields, silently preserving any subkey (e.g. a deleted day's exercise override)
  // that isn't present in the new value, since Firestore has no way to distinguish
  // "delete this subkey" from "I just didn't mention it" without an explicit deleteField().
  await setDoc(
    profileDocRef(uid, profileId),
    { ...data, updatedAt: serverTimestamp() },
    { mergeFields: [...Object.keys(data), 'updatedAt'] }
  );
}

async function listBlueprints(uid) {
  const snap = await getDocs(blueprintsCollectionRef(uid));
  const blueprints = [];
  snap.forEach((d) => blueprints.push({ id: d.id, name: d.data().name || "Untitled" }));
  return blueprints;
}

async function createBlueprint(uid, name, data) {
  const ref = doc(blueprintsCollectionRef(uid));
  await setDoc(ref, {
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
  });
  return ref.id;
}

async function renameBlueprint(uid, blueprintId, name) {
  await setDoc(blueprintDocRef(uid, blueprintId), { name, updatedAt: serverTimestamp() }, { merge: true });
}

async function deleteBlueprint(uid, blueprintId) {
  await deleteDoc(blueprintDocRef(uid, blueprintId));
}

async function loadBlueprintData(uid, blueprintId) {
  const snap = await getDoc(blueprintDocRef(uid, blueprintId));
  return snap.exists() ? snap.data() : null;
}

async function setViewerEmails(uid, profileId, emails) {
  await setDoc(
    profileDocRef(uid, profileId),
    { viewerEmails: emails, updatedAt: serverTimestamp() },
    { mergeFields: ['viewerEmails', 'updatedAt'] }
  );
}

function watchCurrentProfile(uid, profileId, callback) {
  return onSnapshot(profileDocRef(uid, profileId), (snap) => {
    if (snap.exists()) callback(snap.data());
  });
}

function readLegacyLocalStorage() {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;
    return data;
  } catch (e) {
    return null;
  }
}

async function importLegacyLocalStorageIfNeeded(uid) {
  const existing = await listProfiles(uid);
  if (existing.length > 0) return null;

  const legacy = readLegacyLocalStorage();
  const seed = legacy
    ? {
        maxes: legacy.maxes || DEFAULT_PROFILE_DATA.maxes,
        rounding: legacy.rounding || DEFAULT_PROFILE_DATA.rounding,
        customExercises: legacy.customExercises || {},
        logs: legacy.logs || {}
      }
    : null;

  const name = legacy ? "My Training Block" : "Default";
  const profileId = await createProfile(uid, name, seed || {});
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
  setViewerEmails,
  watchCurrentProfile,
  importLegacyLocalStorageIfNeeded
};

window.__firebaseReady = true;
window.dispatchEvent(new CustomEvent("firebase-ready"));
