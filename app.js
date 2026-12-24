/**
 * Anvil – TSA 9-Week Intermediate Program tracker (web app)
 * Based on The Strength Athlete Intermediate Approach 2.0
 */

// Bump with every release so it matches the git tag (vX.Y.Z), along with CACHE_VERSION in sw.js.
const APP_VERSION = '1.10.2';
// True only inside the Android app (Capacitor): scripts/build-www.mjs adds capacitor.js to that build's index.html.
const IS_NATIVE = !!window.Capacitor?.isNativePlatform?.();
const HEADER_BRAND = '<span class="header-brand" role="img" aria-label="Anvil"></span>';

// ========== DATA ==========
const RPE_CHART = {
  "10":   [1.0, 0.955, 0.922, 0.892, 0.863, 0.837, 0.811, 0.786, 0.762, 0.739, 0.707, 0.68],
  "9.5":  [0.978, 0.939, 0.907, 0.878, 0.85, 0.824, 0.799, 0.774, 0.751, 0.723, 0.694, 0.667],
  "9":    [0.955, 0.922, 0.892, 0.863, 0.837, 0.811, 0.786, 0.762, 0.739, 0.707, 0.68, 0.653],
  "8.5":  [0.939, 0.907, 0.878, 0.85, 0.824, 0.799, 0.774, 0.751, 0.723, 0.694, 0.667, 0.64],
  "8":    [0.922, 0.892, 0.863, 0.837, 0.811, 0.786, 0.762, 0.739, 0.707, 0.68, 0.653, 0.626],
  "7.5":  [0.907, 0.878, 0.85, 0.824, 0.799, 0.774, 0.751, 0.723, 0.694, 0.667, 0.64, 0.613],
  "7":    [0.892, 0.863, 0.837, 0.811, 0.786, 0.762, 0.739, 0.707, 0.68, 0.653, 0.626, 0.599],
  "6.5":  [0.878, 0.85, 0.824, 0.799, 0.774, 0.751, 0.723, 0.694, 0.667, 0.64, 0.613, 0.586],
  "6":    [0.864, 0.837, 0.811, 0.787, 0.762, 0.740, 0.707, 0.681, 0.654, 0.627, 0.600, 0.573]
};

let PROGRAM = null; // loaded from JSON

const WARMUP_SCHEMES = {
  slow: {
    label: 'Slow',
    steps: [
      { percentLabel: '50',    percent: 0.50,   reps: '8', rest: '2 minutes' },
      { percentLabel: '60',    percent: 0.60,   reps: '5', rest: '2 minutes' },
      { percentLabel: '70',    percent: 0.70,   reps: '3', rest: '2 minutes' },
      { percentLabel: '80',    percent: 0.80,   reps: '2', rest: '2 minutes' },
      { percentLabel: '85',    percent: 0.85,   reps: '1', rest: '3 minutes' },
      { percentLabel: '90',    percent: 0.90,   reps: '1', rest: '3 minutes' },
      { percentLabel: '95',    percent: 0.95,   reps: '1', rest: '5 minutes' }
    ]
  },
  medium: {
    label: 'Medium',
    steps: [
      { percentLabel: '50', percent: 0.50, reps: '5', rest: '2 minutes' },
      { percentLabel: '65', percent: 0.65, reps: '5', rest: '2 minutes' },
      { percentLabel: '78', percent: 0.78, reps: '3', rest: '2 minutes' },
      { percentLabel: '88', percent: 0.88, reps: '2', rest: '3 minutes' },
      { percentLabel: '95', percent: 0.95, reps: '1', rest: '3 minutes' }
    ]
  },
  fast: {
    label: 'Fast',
    steps: [
      { percentLabel: '52.94', percent: 0.5294, reps: '10', rest: '2 minutes' },
      { percentLabel: '70.58', percent: 0.7058, reps: '8',  rest: '2 minutes' },
      { percentLabel: '82.35', percent: 0.8235, reps: '5',  rest: '2 minutes' },
      { percentLabel: '91.17', percent: 0.9117, reps: '3',  rest: '3 minutes' }
    ]
  }
};

// ========== PLATE CALCULATOR DATA ==========
const PLATE_DENOMS_KG = [25, 20, 15, 10, 5, 2.5, 1.25, 1, 0.5];
const EXTRA_PLATES_KG = [1, 0.5]; // not everyone has these, so only once they're chosen
const PLATE_DENOMS_LB = [45, 35, 25, 10, 5, 2.5];
const BARBELL_OPTIONS_KG = [12, 15, 20, 25, 30];
const BARBELL_OPTIONS_LB = [33, 35, 45, 55];

const PLATE_VISUAL_KG = {
  25:   { color: '#dc2626', width: 26, height: 100 },
  20:   { color: '#2563eb', width: 22, height: 100 },
  15:   { color: '#facc15', width: 18, height: 90 },
  10:   { color: '#4ade80', width: 16, height: 80 },
  5:    { color: '#f8fafc', width: 12, height: 60, border: '#334155' },
  2.5:  { color: '#000000', width: 8,  height: 45, border: '#6b7280' },
  1.25: { color: '#6b7280', width: 6,  height: 35, border: '#000000' },
  1:    { color: '#4ade80', width: 6,  height: 31, border: '#14532d' },
  0.5:  { color: '#f8fafc', width: 5,  height: 27, border: '#334155' }
};
const PLATE_VISUAL_LB = {
  45: { color: '#dc2626', width: 26, height: 100 },
  35: { color: '#2563eb', width: 22, height: 90 },
  25: { color: '#facc15', width: 18, height: 80 },
  10: { color: '#4ade80', width: 14, height: 70 },
  5:  { color: '#f8fafc', width: 10, height: 55, border: '#334155' },
  2.5:{ color: '#000000', width: 7,  height: 40, border: '#6b7280' }
};

const BARBELL_ICON_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><line x1="1" y1="12" x2="4" y2="12"/><rect x="4" y="9" width="2" height="6" fill="currentColor"/><rect x="6" y="6" width="3" height="12" fill="currentColor"/><line x1="9" y1="12" x2="15" y2="12"/><rect x="15" y="6" width="3" height="12" fill="currentColor"/><rect x="18" y="9" width="2" height="6" fill="currentColor"/><line x1="20" y1="12" x2="23" y2="12"/></svg>`;

function defaultPlateSettings() {
  const platesKg = {};
  PLATE_DENOMS_KG.forEach((d) => { platesKg[d] = { count: 0, unlimited: !EXTRA_PLATES_KG.includes(d) }; });
  const platesLb = {};
  PLATE_DENOMS_LB.forEach((d) => { platesLb[d] = { count: 0, unlimited: true }; });
  return {
    barbellKg: 20,
    barbellLb: 45,
    collars: false,
    platesKg,
    platesLb
  };
}

// ========== STATE ==========
const state = {
  view: 'home', // home | setup | week | day | auth | profiles | plates | table | progress | rpe-calc
  viewHistory: [], // back-stack of prior views; goBack() pops it
  currentWeek: null,
  currentDayIdx: 0,
  machineId: null, // the one open in the 'machine' view
  maxes: {
    squat: { weight: '', reps: '', rpe: '', e1rm: null },
    bench: { weight: '', reps: '', rpe: '', e1rm: null },
    deadlift: { weight: '', reps: '', rpe: '', e1rm: null }
  },
  rounding: 2.5,
  // Custom program overrides: { "1-0-3": { name, sets, reps, ... } } keyed by week-dayIdx-exIdx
  // or full custom days stored
  customExercises: {}, // week -> dayIdx -> array of exercises (full override if present)
  jumps: {}, // exercise name -> the smallest jump its weights go by, in real kg. Without one they're rounded to STANDARD_JUMP
  e1rms: {}, // exercise name -> its e1RM in real kg. Not for squat, bench and deadlift: those are in maxes
  machines: {}, // exercise name -> id of the machine it's done on
  // Exercise name -> { on, step, raised }, for exercises whose card suggests more weight when it's earned. step: how much, in real kg,
  // or null for what the progression says. raised: the weeks that got more, see useEarned().
  earning: {},
  machineList: null, // the account's machines (see machines.js), or null until they're loaded
  machinesUnsubscribe: null,
  exerciseDetails: {}, // what the person chose for exercises, in every profile: id -> { name, sides, ... }
  detailsUnsubscribe: null,
  // "week-dayIdx-exIdx" -> { weightUsed, repsDone, rpe }. On a machine also { machine, realKg, plates }: its id, what weightUsed, the
  // machine's number, was in real weight then, and the plates on top of it, such as [1.25]. realKg includes them.
  // With sets: see sets.js. These fields are then the best set's. keptAt and keptLift: an earned weight the
  // person said "Not now" to, and a lift they've answered about adjusting the coming weeks to it.
  logs: {},
  editing: null, // { week, dayIdx, exIdx } or 'add'

  // Plate calculator settings (persisted, synced like maxes/rounding)
  plateSettings: defaultPlateSettings(),

  // Tracked-lift registry for accessory-lift progress charting (persisted, synced like maxes/rounding)
  trackedLifts: {}, // id -> { label, color }

  // Warmup calculator (session-only; never saved or synced)
  warmups: {}, // "week-dayIdx-exIdx" -> { scheme, targetWeight, expanded }

  // Plate breakdown UI (session-only; never saved or synced)
  plateBreakdownOpen: {}, // id -> boolean
  plateCalcWeight: '', // manual weight entry on the standalone Plate Calculator screen
  tableViewWeek: null, // null = all 9 weeks, 1-9 = a single week, in the Program Table view
  openProfileMenuId: null, // id of the profile row whose "more actions" menu is open, if any
  hiddenProfilesExpanded: false, // session-only; never saved or synced
  progressHiddenLifts: {}, // key -> boolean, session-only per-lift chart visibility toggle in Progress view
  progressFilterMode: 'all', // 'all' | 'main' | 'accessory' - session-only, never saved or synced (changed too often to sync)

  // RPE Calculator (session-only scratch calculator; never saved or synced)
  rpeCalc: { weight: '', reps: '', rpe: '', targetReps: 1, roundIncrement: null, exercise: null }, // roundIncrement: null | 1.25 | 2.5, or the exercise's own jump. exercise: whose form it's open over

  // Standalone Warmup Calculator (session-only scratch calculator; never saved or synced)
  warmupCalc: { targetWeight: '', scheme: null }, // scheme: null | 'slow' | 'medium' | 'fast'

  // Auth / cloud sync
  user: null,
  authReady: false,
  authMode: 'login', // 'login' | 'signup'
  authError: '',
  // True from the moment a sign-in starts until the account's data has loaded (or sign-in fails).
  authBusy: false,
  authEmail: '', // kept so the email field stays filled while signing in and after a failed attempt
  profileId: null,
  profiles: [], // [{ id, name }]
  profileUnsubscribe: null,
  userDocUnsubscribe: null, // live account settings (theme)
  syncStatus: 'synced', // 'synced' | 'syncing' | 'offline' | 'error'

  // Read-only coach view: set when opening a ?share=CODE link.
  // While set, we never write - we're viewing someone else's profile, not our own.
  readOnly: false,
  sharedView: null // { code, profileName, problem: null | 'not-shared' | 'connection' } or null
};

// ========== PERSISTENCE ==========
// Versions before 1.5.1 left a copy of the open profile here, which the next account on the device could pick up.
try { localStorage.removeItem('tsa9week_v1'); } catch (e) { /* storage unavailable: nothing to remove */ }
const SAVE_DELAY_MS = 600;
// The edit waiting to be saved: { uid, profileId, data, timer }, or null. It remembers the profile it was made in,
// so it can never end up in another one, whichever profile is active by the time it's saved.
let pendingSave = null;
let saveEpoch = 0; // numbers the saves, so only the latest one's confirmation changes the sync indicator

function saveState() {
  if (state.readOnly) return; // someone else's profile: never store it as this person's own
  const toSave = {
    maxes: state.maxes,
    rounding: state.rounding,
    customExercises: state.customExercises,
    logs: state.logs,
    plateSettings: state.plateSettings,
    trackedLifts: state.trackedLifts
  };

  if (state.user && state.profileId) {
    setSyncStatus('syncing');
    clearTimeout(pendingSave?.timer);
    pendingSave = {
      uid: state.user.uid,
      profileId: state.profileId,
      data: toSave,
      timer: setTimeout(flushPendingSave, SAVE_DELAY_MS)
    };
  }
}

// Saves the waiting edit now. Firestore has it on the device from here on, and syncs it when it can.
function flushPendingSave() {
  if (!pendingSave) return;
  const { uid, profileId, data, timer } = pendingSave;
  clearTimeout(timer);
  pendingSave = null;
  const epoch = ++saveEpoch;
  const isLatest = () => epoch === saveEpoch && !pendingSave;
  window.Firebase.saveProfileData(uid, profileId, data)
    .then(() => { if (isLatest()) setSyncStatus('synced'); })
    .catch((e) => {
      console.warn('Cloud sync failed', e);
      if (isLatest()) setSyncStatus(navigator.onLine ? 'error' : 'offline');
    });
}

// Drops the waiting edit of a profile that is about to be reset or deleted, so it can't undo that.
function discardPendingSave(profileId) {
  if (pendingSave?.profileId !== profileId) return;
  clearTimeout(pendingSave.timer);
  pendingSave = null;
  setSyncStatus(navigator.onLine ? 'synced' : 'offline');
}

// The app may be closed for good once it's in the background, so don't leave an edit waiting.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushPendingSave();
});
window.addEventListener('pagehide', flushPendingSave);

const syncIndicator = document.getElementById('sync-indicator');

function setSyncStatus(status) {
  state.syncStatus = status;
  syncIndicator.className = 'sync-dot ' + status;
  syncIndicator.classList.toggle('hidden', state.view === 'auth' || (status === 'synced' && navigator.onLine));
  syncIndicator.title = {
    syncing: 'Syncing…',
    synced: 'All changes synced',
    offline: 'Offline — changes saved locally, will sync when back online',
    error: 'Sync error — changes saved locally'
  }[status];
}

window.addEventListener('online', () => setSyncStatus(state.syncStatus === 'offline' ? 'synced' : state.syncStatus));
window.addEventListener('offline', () => setSyncStatus('offline'));

// ========== CALCULATIONS ==========
function estimate1RM(weight, reps, rpe) {
  weight = parseFloat(weight);
  reps = parseInt(reps);
  if (!weight || !reps || weight <= 0 || reps <= 0) return null;

  let percent;
  if (rpe && RPE_CHART[String(rpe)]) {
    const idx = Math.min(Math.max(reps, 1), 12) - 1;
    percent = RPE_CHART[String(rpe)][idx];
  } else {
    // Brzycki-like fallback used in original sheet
    percent = 1.0278 - 0.0278 * reps;
  }
  if (!percent || percent <= 0) return null;
  return Math.round((weight / percent) * 10) / 10;
}

// The weight for a set from an exercise's own e1RM: its percentage, or else the RPE chart at the set's lowest reps. The chart
// stops at 12 reps and RPE 6; beyond that there's no weight rather than a guess. Also used by the board.
const STANDARD_JUMP = 0.5;
function weightFromE1rm(e1rm, { percent, reps, rpe }, jump = STANDARD_JUMP) {
  const part = percent ?? RPE_CHART[String(rpe)]?.[reps - 1];
  return e1rm && part ? toJump(e1rm * part, jump) : null;
}

function rpeColorClass(rpe) {
  const v = parseFloat(rpe);
  if (isNaN(v)) return '';
  if (v < 6) return 'rpe-green';
  if (v < 8) return 'rpe-yellow';
  if (v < 9.5) return 'rpe-orange';
  return 'rpe-red';
}

// At least one jump, so a light weight doesn't become nothing.
const toJump = (kg, jump) => mround(kg, jump) || jump;

function mround(value, multiple) {
  if (!multiple || multiple <= 0) return value;
  return Math.round(value / multiple) * multiple;
}

function calcLoad(percent, lift) {
  const e1rm = state.maxes[lift]?.e1rm;
  if (!e1rm || percent == null) return null;
  return mround(e1rm * percent, state.rounding);
}

function rpeChartRowsForReps(reps, e1rm) {
  const idx = Math.min(Math.max(parseInt(reps) || 1, 1), 12) - 1;
  return Object.keys(RPE_CHART)
    .map((rpeKey) => ({
      rpe: parseFloat(rpeKey),
      percent: RPE_CHART[rpeKey][idx],
      weight: e1rm ? Math.round(e1rm * RPE_CHART[rpeKey][idx] * 10) / 10 : null,
    }))
    .sort((a, b) => b.rpe - a.rpe);
}

// ========== PLATE CALCULATOR ==========
function getPlateUnit() {
  return state.rounding === 2.5 ? 'kg' : 'lb';
}

function getPlateDenoms() {
  return getPlateUnit() === 'kg' ? PLATE_DENOMS_KG : PLATE_DENOMS_LB;
}

function getPlateVisual() {
  return getPlateUnit() === 'kg' ? PLATE_VISUAL_KG : PLATE_VISUAL_LB;
}

function getActivePlates() {
  return getPlateUnit() === 'kg' ? state.plateSettings.platesKg : state.plateSettings.platesLb;
}

function getBarbellWeight() {
  return getPlateUnit() === 'kg' ? state.plateSettings.barbellKg : state.plateSettings.barbellLb;
}

function getCollarWeight() {
  return state.plateSettings.collars ? state.rounding : 0;
}

function computePlateBreakdown(targetWeight) {
  const barbell = getBarbellWeight();
  const collarWeight = getCollarWeight();
  const unit = getPlateUnit();
  let perSide = (targetWeight - barbell - collarWeight) / 2;
  const shortBy = perSide < 0 ? -perSide * 2 : 0;
  perSide = Math.max(0, perSide);

  const plates = getActivePlates();
  const denoms = getPlateDenoms();
  const breakdown = [];
  let remaining = perSide;

  denoms.forEach((d) => {
    const info = plates[d] || { count: 0, unlimited: false };
    const maxUsable = info.unlimited ? Infinity : Math.floor(info.count / 2);
    const n = Math.min(maxUsable, Math.floor(remaining / d + 1e-9));
    if (n > 0) {
      breakdown.push({ denom: d, count: n });
      remaining -= n * d;
    }
  });

  // Heaviest first can miss with small plates: 2 is 1 + 1, not 1.25 + 0.5.
  const closer = remaining > 0.001 ? closestPlates(perSide, denoms, plates) : null;
  const better = closer && closer.leftover < remaining - 0.001 ? closer : { plates: breakdown, leftover: remaining };

  return {
    barbell,
    collars: state.plateSettings.collars,
    collarWeight,
    perSide: better.plates,
    leftoverPerSide: better.leftover,
    shortBy,
    unit
  };
}

// The plates for one side that come closest without going over, and the fewest of them: { plates, leftover }.
function closestPlates(perSide, denoms, owned) {
  const UNIT = 0.25; // every plate is a multiple of this
  const size = Math.floor(perSide / UNIT + 1e-9);
  // For each weight: the plates that make it, or null.
  let made = Array(size + 1).fill(null);
  made[0] = { n: 0, plates: [] };
  denoms.forEach((d) => {
    const { count = 0, unlimited = false } = owned[d] || {};
    const step = d / UNIT;
    made = made.map((best, at) => {
      for (let n = 1; n * step <= at && (unlimited || n <= Math.floor(count / 2)); n++) {
        const rest = made[at - n * step];
        if (rest && (!best || rest.n + n < best.n)) best = { n: rest.n + n, plates: [...rest.plates, { denom: d, count: n }] };
      }
      return best;
    });
  });
  const at = made.findLastIndex(Boolean);
  return { plates: made[at].plates, leftover: perSide - at * UNIT };
}

function formatPlateBreakdown(breakdown) {
  if (breakdown.shortBy > 0.001) {
    return `Below empty bar${breakdown.collars ? ' + collars' : ''} by ${breakdown.shortBy}`;
  }
  if (breakdown.perSide.length === 0) {
    return 'Empty bar only';
  }
  const parts = breakdown.perSide.map((p) => `${p.count}×${p.denom}`).join(' + ');
  const leftoverNote = breakdown.leftoverPerSide > 0.001
    ? ` (short ${(breakdown.leftoverPerSide * 2).toFixed(2).replace(/\.00$/, '')} — not enough plates)`
    : '';
  return `${parts} per side${leftoverNote}`;
}

function updateE1RMs() {
  for (const lift of ['squat', 'bench', 'deadlift']) {
    const m = state.maxes[lift];
    m.e1rm = estimate1RM(m.weight, m.reps, m.rpe);
  }
}

// ========== GET EXERCISES (with custom overrides) ==========
function getExercises(week, dayIdx) {
  const key = `${week}-${dayIdx}`;
  if (state.customExercises[key]) {
    return state.customExercises[key];
  }
  // Deep clone from program
  const day = PROGRAM[String(week)]?.days[dayIdx];
  if (!day) return [];
  return JSON.parse(JSON.stringify(day.exercises));
}

function setExercises(week, dayIdx, exercises) {
  const key = `${week}-${dayIdx}`;
  state.customExercises[key] = exercises;
  forgetRows(`${key}-`);
  saveState();
}

function getLogKey(week, dayIdx, exIdx) {
  return `${week}-${dayIdx}-${exIdx}`;
}

// ========== PROGRESS ==========
const FIXED_LIFTS = ['squat', 'bench', 'deadlift'];

// Populated fresh by every renderProgress() call, so showProgressPointDetail() (clicking
// a chart point) can reuse that just-computed series instead of recomputing it - always
// current for whatever's on screen, no manual invalidation needed.
let progressSeriesCache = {};

function isMainLiftExercise(ex) {
  return !!(ex.lift && (ex.type === 'percentage' || (ex.type === 'rpe' && (ex.name.toLowerCase().includes('squat') || ex.name.toLowerCase().includes('bench') || ex.name.toLowerCase().includes('deadlift')))));
}

// Returns 10 entries, index 0..9. Each entry is either null (nothing for that
// week) or { value, dayIdx, exIdx, log } where value is the best (max) e1RM
// implied by any matching logged set that week, and dayIdx/exIdx/log identify
// which exercise produced it (used by the click-to-detail popup).
// `key` is either a fixed lift key ('squat'|'bench'|'deadlift', matched via
// ex.lift + isMainLiftExercise) or a tracked-registry id (matched via ex.trackedId).
function computeLiftProgress(key) {
  const isTracked = !FIXED_LIFTS.includes(key);
  const points = new Array(10).fill(null);

  if (!isTracked) {
    const startValue = state.maxes[key]?.e1rm ?? null;
    points[0] = startValue != null ? { value: startValue, dayIdx: null, exIdx: null, log: null } : null;
  }

  for (let week = 1; week <= 9; week++) {
    const days = PROGRAM[String(week)]?.days || [];
    let best = null;
    days.forEach((day, dayIdx) => {
      getExercises(week, dayIdx).forEach((ex, exIdx) => {
        const matches = isTracked ? ex.trackedId === key : (isMainLiftExercise(ex) && ex.lift === key);
        if (!matches) return;
        loggedSets(getLogKey(week, dayIdx, exIdx)).forEach((log, set) => {
          const e1rm = log.done ? setStrength(log) : null;
          if (e1rm != null && (best == null || e1rm > best.value)) {
            best = { value: e1rm, dayIdx, exIdx, set, log };
          }
        });
      });
    });
    points[week] = best;
  }
  return points;
}

function latestProgressValue(points) {
  for (let i = points.length - 1; i >= 0; i--) {
    if (points[i] != null) return points[i].value;
  }
  return null;
}

function buildChartSegments(points) {
  const segments = [];
  let current = [];
  points.forEach((p, week) => {
    if (p == null) {
      if (current.length) segments.push(current);
      current = [];
    } else {
      current.push({ week, value: p.value });
    }
  });
  if (current.length) segments.push(current);
  return segments;
}

function chooseAxisStep(range) {
  const candidates = [5, 10, 25, 50, 100, 250, 500];
  const targetTicks = 5;
  for (const step of candidates) {
    if (range / step <= targetTicks) return step;
  }
  return candidates[candidates.length - 1];
}

function niceAxisScale(values) {
  const nums = values.filter((v) => v != null);
  if (nums.length === 0) return null;
  let min = Math.min(...nums);
  let max = Math.max(...nums);
  if (min === max) { min -= 10; max += 10; }
  const step = chooseAxisStep(max - min);
  min = Math.max(0, Math.floor((min - step * 0.5) / step) * step);
  max = Math.ceil((max + step * 0.5) / step) * step;
  const ticks = [];
  for (let v = min; v <= max + 1e-9; v += step) ticks.push(Math.round(v));
  return { min, max, ticks };
}

const LIFT_CHART_COLOR = { squat: 'var(--accent)', bench: 'var(--chart-indigo)', deadlift: 'var(--chart-magenta)' };
const LIFT_LABEL = { squat: 'Squat', bench: 'Bench', deadlift: 'Deadlift' };
const ACCESSORY_CHART_PALETTE = [
  'var(--chart-teal)',
  'var(--chart-blue)',
  'var(--chart-purple)',
  'var(--chart-lime)',
  'var(--chart-stone)',
  'var(--chart-fuchsia)'
];

function slugify(label) {
  return label.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'lift';
}

// Creates a new tracked-lift registry entry and returns its id. The id is an
// internal disambiguator only (slug + random 3-digit suffix) — never shown to the user.
function createTrackedLift(label) {
  const base = slugify(label);
  let id;
  do {
    id = `${base}-${Math.floor(100 + Math.random() * 900)}`;
  } while (state.trackedLifts[id]);

  const color = ACCESSORY_CHART_PALETTE[Object.keys(state.trackedLifts).length % ACCESSORY_CHART_PALETTE.length];
  state.trackedLifts[id] = { label, color };
  return id;
}

// Shared setup for a Save-less, info-only modal: sets state.editing, the title, and
// hides the Save button. Callers fill #modal-body and call openModalOverlay() themselves,
// since how the body gets built (inline, a reusable render function, or after an async
// fetch) differs per caller.
function beginInfoModal(editing, title) {
  state.editing = editing;
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-save').classList.add('hidden');
}

function openManageTrackedLiftsModal() {
  beginInfoModal({ mode: 'manage-tracked-lifts' }, 'Manage Tracked Lifts');
  renderManageTrackedLiftsModalBody();
  openModalOverlay();
}

function renderManageTrackedLiftsModalBody() {
  const entries = Object.entries(state.trackedLifts || {}).sort((a, b) => a[1].label.localeCompare(b[1].label));
  const noSbd = state.trackSbd === false;
  document.getElementById('modal-body').innerHTML = `
    <p class="note" style="margin-bottom:12px;">Deleting a tracked lift removes it from the Progress chart and un-tags it from every exercise that uses it. Logged sets themselves aren't deleted.</p>
    ${noSbd ? '<p class="note" style="margin-bottom:12px;">Mark up to 3 as your main lifts — they\'ll get a summary card on Home and always show in Progress.</p>' : ''}
    <div class="plate-list">
      ${entries.length === 0 ? '<p class="note">No tracked lifts yet.</p>' : entries.map(([id, t]) => `
        <div class="plate-list-row">
          <span style="display:flex;align-items:center;gap:8px;">
            <span class="chart-legend-swatch" style="background:${t.color};"></span>
            ${escapeHtml(t.label)}
          </span>
          ${noSbd ? `
            <label style="display:flex;align-items:center;gap:4px;font-size:0.75rem;color:var(--text-muted);flex:none;">
              <input type="checkbox" style="width:auto;" ${t.isMain ? 'checked' : ''} onchange="toggleTrackedLiftMain('${id}')" /> Main
            </label>
          ` : ''}
          <button class="btn-icon" style="width:28px;height:28px;flex:none;" onclick="deleteTrackedLift('${id}')" title="Delete">&times;</button>
        </div>
      `).join('')}
    </div>
  `;
}

function toggleTrackedLiftMain(id) {
  const t = state.trackedLifts[id];
  if (!t) return;
  if (!t.isMain) {
    const mainCount = Object.values(state.trackedLifts).filter((x) => x.isMain).length;
    if (mainCount >= 3) {
      showToast('You can mark up to 3 lifts as main lifts');
      renderManageTrackedLiftsModalBody();
      return;
    }
  }
  t.isMain = !t.isMain;
  saveState();
  renderManageTrackedLiftsModalBody();
}

function deleteTrackedLift(id) {
  const t = state.trackedLifts[id];
  if (!t) return;
  if (!confirm(`Delete "${t.label}"? This removes it from the Progress chart and un-tags it from every exercise that uses it. This cannot be undone.`)) return;

  delete state.trackedLifts[id];
  Object.keys(state.customExercises).forEach((key) => {
    state.customExercises[key].forEach((ex) => {
      if (ex.trackedId === id) ex.trackedId = null;
    });
  });
  delete state.progressHiddenLifts[id];
  saveState();
  renderManageTrackedLiftsModalBody();
  showToast(`Deleted "${t.label}"`);
}

function getProgressCandidates() {
  const mode = state.progressFilterMode || 'all';
  const hidden = state.progressHiddenLifts || {};
  const trackSbd = state.trackSbd !== false;

  let main, accessory;
  if (trackSbd) {
    main = FIXED_LIFTS.map((key) => ({
      key, label: LIFT_LABEL[key], color: LIFT_CHART_COLOR[key], category: 'main'
    }));
    accessory = Object.keys(state.trackedLifts || {}).map((id) => {
      const t = state.trackedLifts[id];
      return { key: id, label: t.label, color: t.color, category: 'accessory' };
    });
  } else {
    const entries = Object.entries(state.trackedLifts || {});
    main = entries.filter(([, t]) => t.isMain).map(([id, t]) => ({ key: id, label: t.label, color: t.color, category: 'main' }));
    accessory = entries.filter(([, t]) => !t.isMain).map(([id, t]) => ({ key: id, label: t.label, color: t.color, category: 'accessory' }));
  }

  let candidates;
  if (mode === 'main') candidates = main;
  else if (mode === 'accessory') candidates = accessory;
  else candidates = main.concat(accessory);

  return candidates.map((c) => ({ ...c, hidden: !!hidden[c.key] }));
}

function setProgressFilterMode(mode) {
  state.progressFilterMode = mode;
  render(); // session-only - not persisted, to avoid a Firestore write on every toggle
}

function toggleProgressLiftActive(key) {
  state.progressHiddenLifts[key] = !state.progressHiddenLifts[key];
  render();
}

function goToWeekDay(week, dayIdx) {
  state.currentWeek = week;
  state.currentDayIdx = dayIdx;
  navigateTo('day');
  loadProgressions();
}

function showProgressPointDetail(key, week) {
  const candidate = getProgressCandidates().find((c) => c.key === key)
    || (FIXED_LIFTS.includes(key) ? { key, label: LIFT_LABEL[key] } : null);
  if (!candidate) return;

  const series = progressSeriesCache[key] || computeLiftProgress(key);
  const point = series[week];

  beginInfoModal({ mode: 'progress-point' }, `${candidate.label} — ${week === 0 ? 'Start' : 'Week ' + week}`);

  let body;
  if (week === 0) {
    body = `
      <p>This is your Setup baseline${point ? ` — estimated 1RM ${point.value}.` : '.'}</p>
      ${state.readOnly ? '' : '<button class="btn btn-secondary btn-block mt-4" onclick="closeModal();goSetup();">Go to Setup</button>'}
    `;
  } else if (!point) {
    body = `<p>Nothing logged for ${escapeHtml(candidate.label)} in Week ${week}.</p>`;
  } else {
    const day = PROGRAM[String(week)]?.days[point.dayIdx];
    const dayName = day ? day.name : `Day ${point.dayIdx + 1}`;
    const sets = loggedSets(getLogKey(week, point.dayIdx, point.exIdx));
    const lines = sets.map((s, i) => (s.done ? `<li class="${i === point.set ? 'is-best' : ''}">Set ${i + 1}: ${loggedSetHtml(s)}${i === point.set && sets.length > 1 ? ' <span>best</span>' : ''}</li>` : ''));
    body = `
      <div class="form-group"><label>Day</label><p class="log-readonly-value">${dayName} (Week ${week})</p></div>
      <div class="form-group"><label>Logged</label><ul class="logged-sets">${lines.join('')}</ul></div>
      <div class="form-group"><label>Estimated 1RM</label><p class="log-readonly-value">${point.value}</p></div>
      <button class="btn btn-primary btn-block mt-4" onclick="closeModal();goToWeekDay(${week}, ${point.dayIdx});">Go to Day</button>
    `;
  }

  document.getElementById('modal-body').innerHTML = body;
  openModalOverlay();
}

function renderProgressChart(candidates, seriesByKey) {
  const W = 340, H = 200;
  const marginLeft = 34, marginRight = 8, marginTop = 8, marginBottom = 20;
  const chartW = W - marginLeft - marginRight;
  const chartH = H - marginTop - marginBottom;

  const withData = candidates.filter((c) => seriesByKey[c.key].some((p) => p != null));
  if (withData.length === 0) {
    return `<div class="empty-state"><p>No data yet.</p></div>`;
  }

  const plotted = withData.filter((c) => !c.hidden);
  const scale = plotted.length
    ? niceAxisScale(plotted.flatMap((c) => seriesByKey[c.key].map((p) => (p ? p.value : null))))
    : null;

  const xFor = (week) => marginLeft + (week / 9) * chartW;
  const yFor = (v) => marginTop + chartH - ((v - scale.min) / (scale.max - scale.min)) * chartH;

  let xLabels = '';
  for (let week = 0; week <= 9; week++) {
    xLabels += `<text x="${xFor(week)}" y="${H - marginBottom + 14}" class="chart-axis-label" text-anchor="middle">${week === 0 ? 'Start' : week}</text>`;
  }

  let gridlines = '';
  let linesSvg = '';
  if (scale) {
    scale.ticks.forEach((tick) => {
      const y = yFor(tick);
      gridlines += `
        <line x1="${marginLeft}" y1="${y}" x2="${W - marginRight}" y2="${y}" class="chart-gridline" />
        <text x="${marginLeft - 6}" y="${y}" class="chart-axis-label" text-anchor="end" dominant-baseline="middle">${tick}</text>
      `;
    });

    plotted.forEach((c) => {
      const points = seriesByKey[c.key];
      buildChartSegments(points).forEach((seg) => {
        if (seg.length >= 2) {
          const pts = seg.map((p) => `${xFor(p.week)},${yFor(p.value)}`).join(' ');
          linesSvg += `<polyline points="${pts}" fill="none" stroke="${c.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />`;
        }
      });
      points.forEach((point, week) => {
        if (point == null) return;
        linesSvg += `<circle cx="${xFor(week)}" cy="${yFor(point.value)}" r="3.5" fill="${c.color}" stroke="var(--bg-card)" stroke-width="1.5" style="cursor:pointer" onclick="showProgressPointDetail('${c.key}', ${week})" />`;
      });
    });
  }

  const legend = withData.map((c) => {
    const latest = [...seriesByKey[c.key]].reverse().find((p) => p != null);
    return `
      <div class="chart-legend-item ${c.hidden ? 'inactive' : ''}" style="cursor:pointer" onclick="toggleProgressLiftActive('${c.key}')">
        <span class="chart-legend-swatch" style="background:${c.color}"></span>
        <span>${escapeHtml(c.label)}</span>
        <span class="chart-legend-value">${latest ? latest.value : '—'}</span>
      </div>
    `;
  }).join('');

  const omitted = candidates.filter((c) => !withData.includes(c));
  const omittedNote = omitted.length
    ? `<p class="note">${omitted.map((c) => escapeHtml(c.label)).join(' &amp; ')} — no data yet.</p>` : '';

  return `
    <svg viewBox="0 0 ${W} ${H}" class="progress-chart-svg" preserveAspectRatio="xMidYMid meet">
      ${gridlines}${xLabels}${linesSvg}
    </svg>
    <div class="chart-legend">${legend}</div>
    ${omittedNote}
  `;
}

function renderProgress() {
  const candidates = getProgressCandidates();
  const seriesByKey = {};
  candidates.forEach((c) => { seriesByKey[c.key] = computeLiftProgress(c.key); });
  progressSeriesCache = seriesByKey;

  const hasAnyData = candidates.some((c) => seriesByKey[c.key].some((p) => p != null));

  const filterPills = `
    <div class="choice-row mb-2">
      <button class="choice-btn ${state.progressFilterMode === 'all' ? 'active' : ''}" onclick="setProgressFilterMode('all')">All</button>
      <button class="choice-btn ${state.progressFilterMode === 'main' ? 'active' : ''}" onclick="setProgressFilterMode('main')">Main Lifts</button>
      <button class="choice-btn ${state.progressFilterMode === 'accessory' ? 'active' : ''}" onclick="setProgressFilterMode('accessory')">Accessory</button>
    </div>
  `;

  if (!hasAnyData) {
    const emptyMsg = state.trackSbd !== false
      ? 'No data yet. Enter your maxes in Setup or log a few sets to see your estimated 1RM progress here.'
      : 'No data yet. Log a few sets to see your estimated 1RM progress here.';
    mainEl.innerHTML = `
      ${filterPills}
      <div class="empty-state"><p>${emptyMsg}</p></div>
    `;
    return;
  }

  const manageLink = (!state.readOnly && Object.keys(state.trackedLifts || {}).length > 0)
    ? `<button class="link-btn" onclick="openManageTrackedLiftsModal()">Manage Tracked Lifts</button>`
    : '';

  mainEl.innerHTML = `
    ${filterPills}
    <div class="card">${renderProgressChart(candidates, seriesByKey)}</div>
    <p class="note">Each point is the best estimated 1RM of all sets you did that week for that lift. Where you log each arm, the weaker one counts. "Start" is your Setup baseline (main lifts only). Weeks with nothing logged are skipped, not interpolated. Tap a point for details, or a legend entry to hide/show it.</p>
    <p class="note">Estimated 1RM is calculated from the logged weight, reps, and RPE using the official TSA RPE-to-percentage chart when RPE is given, or a Brzycki-style formula when it isn't — the same method used for the Setup screen's e1RM and every load calculation in the program.</p>
    ${manageLink ? `<div class="mt-2">${manageLink}</div>` : ''}
  `;
}

function goProgress() {
  navigateTo('progress');
}

function goRpeCalc() {
  navigateTo('rpe-calc');
}

function goWarmupCalc() {
  navigateTo('warmup-calc');
}

// ========== RENDER ==========
const appEl = document.getElementById('app');
const mainEl = document.getElementById('main');
const headerTitle = document.getElementById('header-title');
const btnBack = document.getElementById('btn-back');
const btnHome = document.getElementById('btn-home');
const btnSetup = document.getElementById('btn-setup');
const btnProfile = document.getElementById('btn-profile');
const headerTools = document.getElementById('header-tools');
const bottomNav = document.getElementById('bottom-nav');
const sharedBanner = document.getElementById('shared-banner');
const sharedBannerText = document.getElementById('shared-banner-text');

// ========== THEME ==========
// Two color themes, defined in styles.css: Blue (the original) and Anvil (gold on deep black). The choice is stored
// on the device (applied by an inline script in index.html before the first paint, so there's no flash) and on the
// account, so the website and the Android app follow each other. DEFAULT_THEME applies to anyone who hasn't chosen;
// keep it in sync with the inline script in index.html.
const THEMES = { anvil: 'Anvil', blue: 'Blue' };
const DEFAULT_THEME = 'anvil';
const THEME_STORAGE_KEY = 'anvil-theme';

function currentTheme() {
  const t = document.documentElement.dataset.theme;
  return t in THEMES ? t : DEFAULT_THEME;
}

function applyTheme(theme) {
  if (!(theme in THEMES)) theme = DEFAULT_THEME;
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(THEME_STORAGE_KEY, theme); } catch (e) { /* storage unavailable: theme lasts this session */ }
  // Browser UI / status bar color follows the theme's background.
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}

function setThemeHandler(theme) {
  if (theme === currentTheme()) return;
  applyTheme(theme);
  if (state.user) window.Firebase.setTheme(state.user.uid, theme);
  render();
  showToast(`Theme: ${THEMES[theme]}`);
}

function stopWatchingUserDoc() {
  if (state.userDocUnsubscribe) {
    state.userDocUnsubscribe();
    state.userDocUnsubscribe = null;
  }
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// action: { label, run }, a button in the message, such as Undo.
let toastTimer = null;
function showToast(msg, duration = 2000, action = null) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  if (action) {
    const button = document.createElement('button');
    button.textContent = action.label;
    button.onclick = () => {
      toast.classList.add('hidden');
      action.run();
    };
    toast.append(button);
  }
  toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add('hidden'), duration);
}

function render() {
  if (state.view !== 'day') {
    platesOpen = null;
    forgetRows();
  }
  if (!state.authReady) {
    btnBack.classList.add('hidden');
    btnHome.classList.add('hidden');
    btnSetup.classList.add('hidden');
    btnProfile.classList.add('hidden');
    headerTools.classList.add('hidden');
    syncIndicator.classList.add('hidden');
    bottomNav.classList.add('hidden');
    headerTitle.innerHTML = HEADER_BRAND;
    mainEl.innerHTML = `<div class="empty-state"><p>Loading…</p></div>`;
    return;
  }

  if (state.sharedView?.problem) {
    [btnBack, btnHome, btnSetup, btnProfile, headerTools, syncIndicator, bottomNav, sharedBanner].forEach((el) => el.classList.add('hidden'));
    headerTitle.innerHTML = HEADER_BRAND;
    renderSharedProfileProblem();
    return;
  }

  if (!state.user && !state.sharedView) state.view = 'auth';

  updateBoard();
  updateE1RMs();
  appEl.classList.toggle('wide-view', state.view === 'table' || state.view === 'progress');
  btnBack.classList.toggle('hidden', state.view === 'home' || state.view === 'auth');
  btnHome.classList.toggle('hidden', state.view === 'home' || state.view === 'auth');
  btnSetup.classList.toggle('hidden', state.view === 'auth' || state.readOnly);
  btnProfile.classList.toggle('hidden', state.view === 'auth' || state.readOnly);
  headerTools.classList.toggle('hidden', state.view === 'auth');
  setSyncStatus(state.syncStatus);
  bottomNav.classList.add('hidden');
  sharedBanner.classList.toggle('hidden', !state.readOnly || state.view === 'auth');
  if (state.readOnly) sharedBannerText.textContent = `Viewing "${state.sharedView.profileName}" (read-only)`;

  const activeProfile = state.profiles.find((p) => p.id === state.profileId);
  btnProfile.title = activeProfile ? `Profiles (${activeProfile.name})` : 'Profiles';

  if (state.view === 'auth') {
    headerTitle.textContent = 'Sign In';
    renderAuth();
  } else if (state.view === 'profiles') {
    headerTitle.textContent = 'Profiles';
    renderProfiles();
  } else if (state.view === 'board' || state.view === 'scheme') {
    headerTitle.textContent = 'Board';
    mainEl.innerHTML = '';
  } else if (state.view === 'machines' || state.view === 'machine') {
    headerTitle.textContent = state.view === 'machines' ? 'Machines' : 'Machine';
    renderMachines();
  } else if (state.view === 'plates') {
    headerTitle.textContent = 'Plate Calculator';
    renderPlateCalculator();
  } else if (state.view === 'table') {
    headerTitle.textContent = 'Program Table';
    renderTableView();
  } else if (state.view === 'progress') {
    headerTitle.textContent = 'Progress';
    renderProgress();
  } else if (state.view === 'rpe-calc') {
    headerTitle.textContent = 'RPE Calculator';
    renderRpeCalc();
  } else if (state.view === 'warmup-calc') {
    headerTitle.textContent = 'Warmup Calculator';
    renderWarmupCalcScreen();
  } else if (state.view === 'home') {
    headerTitle.innerHTML = HEADER_BRAND;
    renderHome();
  } else if (state.view === 'setup') {
    headerTitle.textContent = 'Setup';
    renderSetup();
  } else if (state.view === 'week') {
    const w = PROGRAM[String(state.currentWeek)];
    const weekTitle = state.weekTitles?.[state.currentWeek] || w?.title || `Week ${state.currentWeek}`;
    headerTitle.textContent = weekTitle.replace(/^Week \d+\s*-\s*/, '');
    renderWeek();
  } else if (state.view === 'day') {
    const w = PROGRAM[String(state.currentWeek)];
    const day = w?.days[state.currentDayIdx];
    headerTitle.textContent = day?.name || 'Day';
    renderDay();
  }
  applyUpdateIfSafe();
}

function renderHome() {
  const trackSbd = state.trackSbd !== false;
  const hasMaxes = trackSbd && (state.maxes.squat.e1rm || state.maxes.bench.e1rm || state.maxes.deadlift.e1rm);
  const mainTrackedIds = !trackSbd ? Object.keys(state.trackedLifts || {}).filter((id) => state.trackedLifts[id].isMain) : [];

  let html = '';
  // Which profile you're training in, always visible; tap to change it. The read-only coach view names the
  // profile in its own banner instead.
  const activeProfile = !state.readOnly && state.profiles.find((p) => p.id === state.profileId);
  if (activeProfile) {
    html += `
      <button class="active-profile" onclick="goProfiles()" aria-label="Active profile: ${escapeHtml(activeProfile.name)}. Change profile">
        <span class="active-profile-label">Profile</span>
        <span class="active-profile-name">${escapeHtml(activeProfile.name)}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
      </button>
    `;
  }
  if (trackSbd) {
    if (hasMaxes) {
      html += `
        <div class="setup-summary">
          <div class="setup-stat">
            <div class="label">Squat</div>
            <div class="value">${state.maxes.squat.e1rm || '—'}</div>
          </div>
          <div class="setup-stat">
            <div class="label">Bench</div>
            <div class="value">${state.maxes.bench.e1rm || '—'}</div>
          </div>
          <div class="setup-stat">
            <div class="label">Deadlift</div>
            <div class="value">${state.maxes.deadlift.e1rm || '—'}</div>
          </div>
        </div>
      `;
    } else {
      html += `
        <div class="card">
          ${state.readOnly
            ? '<p style="color:var(--text-muted);">No maxes entered yet.</p>'
            : `<p style="color:var(--text-muted);margin-bottom:12px;">Enter your recent heavy singles or low-rep sets to calculate training loads.</p>
          <button class="btn btn-primary btn-block" onclick="goSetup()">Set Up Maxes →</button>`}
        </div>
      `;
    }
  } else if (mainTrackedIds.length > 0) {
    html += `
      <div class="setup-summary">
        ${mainTrackedIds.map((id) => {
          const t = state.trackedLifts[id];
          const latest = latestProgressValue(computeLiftProgress(id));
          return `
            <div class="setup-stat">
              <div class="label">${escapeHtml(t.label)}</div>
              <div class="value">${latest != null ? latest : '—'}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else {
    html += `
      <div class="card">
        <p style="color:var(--text-muted);margin-bottom:12px;">Mark up to 3 tracked lifts as "Main" to see their progress here.</p>
        ${!state.readOnly ? '<button class="btn btn-secondary btn-block" onclick="openManageTrackedLiftsModal()">Manage Tracked Lifts</button>' : ''}
      </div>
    `;
  }

  html += `
    <div class="form-row mt-2">
      <button class="btn btn-secondary" onclick="goProgress()">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>
        Progress
      </button>
      <button class="btn btn-secondary" onclick="goTable(null)">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/></svg>
        View as Table
      </button>
    </div>
    <div class="card-title" style="margin-top:16px;">Program Weeks</div>
    <div class="week-list">`;

  for (let i = 1; i <= 9; i++) {
    const w = PROGRAM[String(i)];
    const title = state.weekTitles?.[i] || w?.title || `Week ${i}`;
    const short = title.replace(/^Week \d+\s*-\s*/, '');
    html += `
      <div class="week-item" onclick="goWeek(${i})">
        <div class="week-num">${i}</div>
        <div class="week-info">
          <h3>${escapeHtml(short)}</h3>
          <p>${w?.days?.length || 0} days</p>
        </div>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--text-dim)" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
      </div>
    `;
  }
  html += `</div>`;

  html += `
    <p class="note" style="margin-top:24px;text-align:center;">
      Program by The Strength Athlete (Bryce Lewis)<br>
      Anvil · Synced to your account<br>
      <span style="opacity:0.7;">v${APP_VERSION}</span>
    </p>
  `;

  mainEl.innerHTML = html;
}

function renderSetup() {
  const lifts = state.trackSbd !== false ? [
    { key: 'squat', label: 'Squat' },
    { key: 'bench', label: 'Bench Press' },
    { key: 'deadlift', label: 'Deadlift' }
  ] : [];

  let html = `
    <div class="card">
      <p class="note" style="margin-bottom:16px;">
        Enter a recent heavy single or low-rep top set (1–3 reps ideal). Add RPE if known. The app estimates your 1RM and builds every load from it.
      </p>
  `;

  for (const lift of lifts) {
    const m = state.maxes[lift.key];
    html += `
      <div class="form-group">
        <label>${lift.label}</label>
        <div class="form-row">
          <div>
            <input type="text" inputmode="decimal" placeholder="Weight"
              value="${escapeHtml(m.weight || '')}"
              onchange="this.value = updateMax('${lift.key}','weight',this.value)"
              oninput="updateMax('${lift.key}','weight',this.value)" />
          </div>
          <div>
            <input type="text" inputmode="numeric" placeholder="Reps"
              value="${escapeHtml(m.reps || '')}"
              onchange="this.value = updateMax('${lift.key}','reps',this.value)"
              oninput="updateMax('${lift.key}','reps',this.value)" />
          </div>
          <div>
            <input type="text" inputmode="decimal" placeholder="RPE" step="0.5" min="1" max="10"
              value="${escapeHtml(m.rpe || '')}"
              onchange="this.value = updateMax('${lift.key}','rpe',this.value)"
              oninput="updateMax('${lift.key}','rpe',this.value)" />
          </div>
        </div>
        <div class="e1rm" id="e1rm-${lift.key}">${m.e1rm ? `e1RM ≈ ${m.e1rm}` : '—'}</div>
      </div>
    `;
  }

  html += `
      <div class="form-group">
        <label>Rounding / Units</label>
        <select onchange="updateRounding(this.value)">
          <option value="2.5" ${state.rounding === 2.5 ? 'selected' : ''}>2.5 (kg plates)</option>
          <option value="5" ${state.rounding === 5 ? 'selected' : ''}>5 (lb plates)</option>
        </select>
      </div>
    </div>
    <button class="btn btn-primary btn-block" onclick="goHome()">Done</button>
    <button class="btn btn-secondary btn-block mt-2" onclick="resetAllData()">Reset All Data</button>
  `;

  mainEl.innerHTML = html;
}

function renderWeek() {
  const w = PROGRAM[String(state.currentWeek)];
  if (!w) return;

  let html = `
    <div class="day-header">
      <h2>Week ${state.currentWeek}</h2>
      <p>${escapeHtml(state.weekTitles?.[state.currentWeek] || w.title)}</p>
    </div>
    <button class="btn btn-secondary mb-2" onclick="goTable(${state.currentWeek})">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/></svg>
      View as Table
    </button>
    <div class="week-list">
  `;

  w.days.forEach((day, idx) => {
    const exercises = getExercises(state.currentWeek, idx);
    html += `
      <div class="week-item" onclick="goDay(${idx})">
        <div class="week-num" style="font-size:0.85rem;">${idx + 1}</div>
        <div class="week-info">
          <h3>${day.name}</h3>
          <p>${exercises.length} exercises</p>
        </div>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--text-dim)" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
      </div>
    `;
  });
  html += `</div>`;
  mainEl.innerHTML = html;
}

// For the table: a line for every weight, with the reps of each set at it: "40 | 8, 8, 6 | 7, 8". Two arms: "11/9".
function loggedLines(sets) {
  const done = sets.filter((s) => s.done);
  const lines = [];
  (done.length ? done : sets.filter((s) => s.weightUsed || s.rpe)).forEach((s) => {
    const weight = loggedWeightHtml(s);
    if (lines.at(-1)?.weight !== weight) lines.push({ weight, sets: [] });
    lines.at(-1).sets.push(s);
  });
  return lines.map(({ weight, sets: at }) => {
    const holds = at.some((s) => s.hold) ? `<small>hold ${at.map((s) => escapeHtml(s.hold || '—')).join(', ')} s</small>` : '';
    const rpes = [...new Set(at.map((s) => s.rpe).filter(Boolean))];
    return {
      weight,
      reps: `${at.map(repsHtml).join(', ')}${holds}`,
      rpe: rpes.map((rpe) => `<span class="badge ${rpeColorClass(rpe)}">${escapeHtml(rpe)}</span>`).join(' ') || '—'
    };
  });
}

function renderTableViewDayTable(week, dayIdx, day) {
  let rows = '';
  getExercises(week, dayIdx).forEach((ex, exIdx) => {
    const isMain = ex.lift && (ex.type === 'percentage' || (ex.type === 'rpe' && (ex.name.toLowerCase().includes('squat') || ex.name.toLowerCase().includes('bench') || ex.name.toLowerCase().includes('deadlift'))));
    const load = (ex.type === 'percentage' && ex.percent != null && ex.lift) ? calcLoad(ex.percent, ex.lift) : null;
    const logged = loggedLines(loggedSets(getLogKey(week, dayIdx, exIdx)));
    const cell = (part) => logged.map((l) => `<div>${l[part]}</div>`).join('') || '—';
    rows += `
      <tr class="${isMain ? 'main-lift-row' : ''}" onclick="openFromTable(${week},${dayIdx},${exIdx})">
        <td class="col-exercise"><button>${escapeHtml(ex.name)}</button></td>
        <td>${escapeHtml(ex.sets || '—')}</td>
        <td>${escapeHtml(ex.reps || '—')}</td>
        <td>${escapeHtml(ex.intensity || '—')}</td>
        <td>${load ?? escapeHtml(ex.targetKg ?? '—')}</td>
        <td class="col-logged">${cell('weight')}</td>
        <td class="col-logged">${cell('reps')}</td>
        <td class="col-logged">${cell('rpe')}</td>
      </tr>
    `;
  });

  return `
    <div class="program-day-block">
      <button class="program-day-banner" onclick="openFromTable(${week},${dayIdx})">${day.name} <span aria-hidden="true">›</span></button>
      <div class="program-table-wrap">
        <table class="program-table">
          <thead>
            <tr>
              <th class="col-exercise">Exercise</th>
              <th>Sets</th>
              <th>Reps</th>
              <th>Intensity</th>
              <th>Load</th>
              <th class="col-logged">Weight Used</th>
              <th class="col-logged">Reps Done</th>
              <th class="col-logged">RPE</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;
}

function renderTableView() {
  const selectedWeek = state.tableViewWeek;
  const weeks = selectedWeek ? [selectedWeek] : [1, 2, 3, 4, 5, 6, 7, 8, 9];

  let html = `
    <div class="choice-row" style="margin-bottom:16px;">
      <button class="choice-btn ${selectedWeek == null ? 'active' : ''}" onclick="goTable(null)">All</button>
      ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="choice-btn ${selectedWeek === n ? 'active' : ''}" onclick="goTable(${n})">${n}</button>`).join('')}
    </div>
  `;

  weeks.forEach((week) => {
    const w = PROGRAM[String(week)];
    if (!w) return;
    html += `<div class="program-week-block">`;
    html += `<div class="program-week-banner">${escapeHtml(state.weekTitles?.[week] || w.title)}</div>`;
    w.days.forEach((day, dayIdx) => {
      html += renderTableViewDayTable(week, dayIdx, day);
    });
    html += `</div>`;
  });

  mainEl.innerHTML = html;
}

function renderDay() {
  const week = state.currentWeek;
  const dayIdx = state.currentDayIdx;
  const w = PROGRAM[String(week)];
  const day = w?.days[dayIdx];
  if (!day) return;

  const exercises = getExercises(week, dayIdx);

  // Bottom nav for days
  bottomNav.classList.remove('hidden');
  bottomNav.innerHTML = w.days.map((d, i) => `
    <button class="nav-tab ${i === dayIdx ? 'active' : ''}" onclick="goDay(${i})">
      ${d.name.replace('Day ', 'D').replace(' - MEET OR MOCK MEET', ' Meet')}
    </button>
  `).join('');

  let html = `
    <div class="day-header">
      <h2>${day.name}</h2>
      <p>${escapeHtml(state.weekTitles?.[week] || w.title)}</p>
    </div>
  `;

  exercises.forEach((ex, exIdx) => {
    const isMain = ex.lift && (ex.type === 'percentage' || (ex.type === 'rpe' && (ex.name.toLowerCase().includes('squat') || ex.name.toLowerCase().includes('bench') || ex.name.toLowerCase().includes('deadlift'))));
    const load = (ex.type === 'percentage' && ex.percent != null && ex.lift)
      ? calcLoad(ex.percent, ex.lift)
      : null;

    const logKey = getLogKey(week, dayIdx, exIdx);

    html += `
      <div class="exercise ${isMain ? 'main-lift' : 'accessory'}" id="exercise-${exIdx}">
        <div class="exercise-header">
          <div class="exercise-name">${escapeHtml(ex.name)}</div>
          ${state.readOnly ? '' : `
          <div class="exercise-actions">
            <button class="btn-icon" style="width:32px;height:32px;" onclick="openEditModal(${week},${dayIdx},${exIdx})" title="Edit">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="btn-icon" style="width:32px;height:32px;" onclick="clearExerciseLog(${week},${dayIdx},${exIdx})" title="Clear logged weight/reps/RPE">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
            </button>
          </div>
          `}
        </div>
        ${shownNote(ex) ? `<div class="exercise-note">${escapeHtml(shownNote(ex))}</div>` : ''}
        <div class="exercise-meta">
          <div class="meta-item"><strong>${escapeHtml(ex.sets || '—')}</strong> sets</div>
          <div class="meta-item"><strong>${escapeHtml(ex.reps || '—')}</strong> reps</div>
          ${ex.intensity ? `<div class="meta-item">${escapeHtml(ex.intensity)}</div>` : ''}
          <span class="target" id="target-${logKey}">${targetHtml(exercises, exIdx, week, dayIdx)}</span>
          ${load != null ? `<div class="load-badge has-plate-toggle" onclick="togglePlateBreakdown('main-${logKey}')">${load}${renderPlateToggleButton(`main-${logKey}`)}</div>` : ''}
          ${ex.type === 'rpe' && ex.rpe ? `<div class="load-badge rpe-badge ${rpeColorClass(ex.rpe)}">@RPE ${escapeHtml(ex.rpe)}</div>` : ''}
        </div>
        ${load != null && state.plateBreakdownOpen[`main-${logKey}`] ? renderPlateInlineDetail(load) : ''}
        ${isMain && load != null ? renderWarmupBlock(week, dayIdx, exIdx, load) : ''}
        ${setsHtml(week, dayIdx, exIdx, exercises)}
        <div class="log-machine" id="log-machine-${logKey}">${loggedMachineHtml(week, dayIdx, exIdx, entryAt(logKey, shownSet(logKey)))}</div>
        ${setButtonsHtml(week, dayIdx, exIdx, ex)}
        <div class="earned" id="earned-${logKey}" aria-live="polite">${earnedHtml(week, dayIdx, exIdx)}</div>
      </div>
    `;
  });

  if (!state.readOnly) {
    html += `
      <button class="btn-add" onclick="openAddModal(${week},${dayIdx})">+ Add Exercise</button>
      <button class="btn btn-secondary btn-block mt-2" style="margin-top:16px;" onclick="clearDayLogs(${week},${dayIdx})">
        Clear All Logs for This Day
      </button>
      <button class="btn btn-secondary btn-block mt-2" onclick="resetDayCustom(${week},${dayIdx})">
        Reset Day to Default
      </button>
    `;
  }

  const dayWarmupPrefix = `${week}-${dayIdx}-`;
  const hasWarmupsThisDay = Object.keys(state.warmups).some((k) => k.startsWith(dayWarmupPrefix));
  if (hasWarmupsThisDay) {
    html += `
      <button class="btn btn-secondary btn-block mt-2" onclick="toggleAllWarmupsForDay(${week},${dayIdx})">Show/Hide All Warmups</button>
      <button class="btn btn-secondary btn-block mt-2" onclick="resetWarmupsForDay(${week},${dayIdx})">Reset Warmup Tables</button>
    `;
  }

  mainEl.innerHTML = html;
}

function renderPlateToggleButton(id) {
  const open = !!state.plateBreakdownOpen[id];
  return `<span class="plate-toggle-btn ${open ? 'open' : ''}" title="Plate breakdown">${BARBELL_ICON_SVG}</span>`;
}

function renderPlateInlineDetail(weight) {
  const breakdown = computePlateBreakdown(weight);
  return `
    <div class="plate-inline-detail">
      <span>${formatPlateBreakdown(breakdown)}</span>
      <a href="#" onclick="openPlateCalculatorFor(${weight});return false;">View barbell →</a>
    </div>
  `;
}

function togglePlateBreakdown(id) {
  state.plateBreakdownOpen[id] = !state.plateBreakdownOpen[id];
  render();
}

function openPlateCalculatorFor(weight) {
  state.plateCalcWeight = String(weight);
  navigateTo('plates');
}

function renderWarmupBlock(week, dayIdx, exIdx, defaultWeight) {
  const key = getLogKey(week, dayIdx, exIdx);
  const warmup = state.warmups[key];

  let html = `
    <div class="warmup-block">
      <div class="warmup-buttons">
        ${Object.keys(WARMUP_SCHEMES).map((s) => `
          <button class="btn-warmup ${warmup && warmup.scheme === s ? 'active' : ''}" onclick="generateWarmup(${week},${dayIdx},${exIdx},'${s}',${defaultWeight})">${WARMUP_SCHEMES[s].label}</button>
        `).join('')}
      </div>
  `;

  if (warmup) {
    html += `
      <div class="warmup-table-wrap">
        <div class="warmup-table-header" onclick="toggleWarmupExpanded(${week},${dayIdx},${exIdx})">
          <span>${WARMUP_SCHEMES[warmup.scheme].label} Warmup — target ${escapeHtml(warmup.targetWeight)}</span>
          <svg class="chevron ${warmup.expanded ? 'open' : ''}" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>
        </div>
        <div class="warmup-recalibrate ${warmup.expanded ? '' : 'hidden'}">
          <label>Target Weight</label>
          <input type="text" inputmode="decimal" value="${escapeHtml(warmup.targetWeight)}"
            onchange="recalibrateWarmup(${week},${dayIdx},${exIdx},this.value)" />
        </div>
        <table class="warmup-table ${warmup.expanded ? '' : 'hidden'}">
          <thead><tr><th>Stage</th><th>Weight</th><th>Reps</th><th>Rest</th></tr></thead>
          <tbody>${renderWarmupTableRows(warmup.scheme, warmup.targetWeight, week, dayIdx, exIdx)}</tbody>
        </table>
      </div>
    `;
  }

  html += `</div>`;
  return html;
}

function renderWarmupTableRows(scheme, targetWeight, week, dayIdx, exIdx) {
  const rows = [`<tr><td>Empty Bar</td><td>—</td><td>8-10</td><td>N/A</td></tr>`];
  WARMUP_SCHEMES[scheme].steps.forEach((s, stepIdx) => {
    const weight = mround(targetWeight * s.percent, state.rounding);
    const id = `warmup-${week}-${dayIdx}-${exIdx}-${stepIdx}`;
    rows.push(`<tr><td>${s.percentLabel}%</td><td><span class="warmup-weight-cell" onclick="togglePlateBreakdown('${id}')">${weight} ${renderPlateToggleButton(id)}</span></td><td>${s.reps}</td><td>${s.rest}</td></tr>`);
    if (state.plateBreakdownOpen[id]) {
      rows.push(`<tr><td colspan="4">${renderPlateInlineDetail(weight)}</td></tr>`);
    }
  });
  return rows.join('');
}

// Firebase itself decides whether new accounts can be made; this only leaves out a form that would be refused.
const SIGNUP_OPEN = !!window.ANVIL_SIGNUP_OPEN;

function renderAuth() {
  const isSignup = state.authMode === 'signup';
  let html = `
    <div class="auth-logo" role="img" aria-label="Anvil"></div>
    <div class="card">
      <p class="note" style="margin-bottom:16px;">${isSignup ? 'Create an account to sync your data across devices.' : 'Sign in to sync your training data across devices.'}</p>
      <div class="form-group">
        <label>Email</label>
        <input type="email" id="auth-email" inputmode="email" autocomplete="email" />
      </div>
      <div class="form-group">
        <label>Password</label>
        <input type="password" id="auth-password" autocomplete="${isSignup ? 'new-password' : 'current-password'}" />
      </div>
      ${state.authError ? `<p class="note" style="color:var(--danger);margin-bottom:12px;">${state.authError}</p>` : ''}
      ${state.authBusy ? `<div class="auth-busy" role="status"><span class="spinner"></span>Signing in…</div>` : ''}
      <button class="btn btn-primary btn-block" onclick="submitAuth()" ${state.authBusy ? 'disabled' : ''}>${isSignup ? 'Create Account' : 'Sign In'}</button>
      <button class="btn btn-secondary btn-block mt-2" onclick="handleGoogleSignIn()" ${state.authBusy ? 'disabled' : ''}>Sign in with Google</button>
      ${!SIGNUP_OPEN ? '' : `<p class="note" style="text-align:center;margin-top:16px;">
        ${isSignup ? 'Already have an account?' : "Don't have an account?"}
        <a href="#" onclick="toggleAuthMode();return false;">${isSignup ? 'Sign In' : 'Create one'}</a>
      </p>`}
    </div>
  `;
  mainEl.innerHTML = html;
  // Set as a property rather than in the markup, so no escaping is needed.
  document.getElementById('auth-email').value = state.authEmail;
}

function renderProfileRow(p) {
  const active = p.id === state.profileId;
  return `
      <div class="week-item${active ? ' week-item-active' : ''}" onclick="switchProfile('${p.id}')">
        <div class="week-info week-info-flex">
          <h3>${escapeHtml(p.name)}</h3>
          ${active ? '<span class="badge badge-accent">Active</span>' : ''}
          ${p.shareCode ? '<span class="badge badge-muted">Shared</span>' : ''}
        </div>
        <button class="btn-icon" style="width:32px;height:32px;flex:none;" onclick="event.stopPropagation();openRenameProfileModal('${p.id}')" title="Rename">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button class="btn-icon" style="width:32px;height:32px;flex:none;" onclick="event.stopPropagation();openShareModal('${p.id}')" title="Share with a link (read-only)">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
        </button>
        <div class="profile-menu-wrap">
          <button class="btn-icon" style="width:32px;height:32px;flex:none;" onclick="event.stopPropagation();toggleProfileMenu('${p.id}')" title="More actions">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
          </button>
          ${state.openProfileMenuId === p.id ? `
            <div class="profile-menu">
              <button onclick="event.stopPropagation();closeProfileMenu();exportProfileHandler('${p.id}')">Export</button>
              <button onclick="event.stopPropagation();closeProfileMenu();openSaveBlueprintModal('${p.id}')">Save as Blueprint</button>
              <button onclick="event.stopPropagation();closeProfileMenu();resetProfileHandler('${p.id}')">Reset to Original Default</button>
              <button onclick="event.stopPropagation();closeProfileMenu();openResetToBlueprintModal('${p.id}')">Reset to Blueprint</button>
              <button onclick="event.stopPropagation();closeProfileMenu();toggleProfileHiddenHandler('${p.id}', ${!p.hidden})">${p.hidden ? 'Unhide' : 'Hide'}</button>
              <button class="profile-menu-danger" onclick="event.stopPropagation();closeProfileMenu();deleteProfileHandler('${p.id}')">Delete</button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
}

function renderProfiles() {
  const visibleProfiles = state.profiles.filter((p) => !p.hidden);
  const hiddenProfiles = state.profiles.filter((p) => p.hidden);

  let html = `<p class="note" style="margin-bottom:12px;">Signed in as ${state.user.email}</p>`;
  html += `<div class="week-list">`;
  visibleProfiles.forEach((p) => { html += renderProfileRow(p); });
  html += `</div>`;

  if (hiddenProfiles.length > 0) {
    html += `
      <div class="collapsible-section-wrap mt-2">
        <div class="warmup-table-header" onclick="toggleHiddenProfilesExpanded()">
          <span>Hidden Profiles (${hiddenProfiles.length})</span>
          <svg class="chevron ${state.hiddenProfilesExpanded ? 'open' : ''}" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>
        </div>
        <div class="week-list ${state.hiddenProfilesExpanded ? '' : 'hidden'}" style="padding:0 12px 12px;">
          ${hiddenProfiles.map(renderProfileRow).join('')}
        </div>
      </div>
    `;
  }

  const themeSection = `
    <div class="card-title" style="margin-top:20px;">Theme</div>
    <div class="theme-options" role="radiogroup" aria-label="Theme">
      ${Object.entries(THEMES).map(([id, label]) => `
        <button class="theme-option${currentTheme() === id ? ' theme-option-active' : ''}" role="radio" aria-checked="${currentTheme() === id}" onclick="setThemeHandler('${id}')">
          <span class="theme-swatch theme-swatch-${id}"><span></span><span></span><span></span></span>
          <span class="theme-option-label">${label}${id === DEFAULT_THEME ? ' <span class="theme-default">(default)</span>' : ''}</span>
        </button>
      `).join('')}
    </div>
  `;

  html += `
    <button class="btn btn-primary btn-block mt-4" onclick="openNewProfileModal()">+ New Profile</button>
    <p class="note" style="margin:4px 0 12px;">Creates the original TSA program with Squat/Bench/Deadlift tracking.</p>
    <button class="btn btn-secondary btn-block" onclick="openNewCustomProfileModal()">+ New Custom Profile</button>
    <p class="note" style="margin:4px 0 12px;">Choose your own setup — with or without Squat/Bench/Deadlift tracking, and your own week names.</p>
    <button class="btn btn-secondary btn-block mt-2" onclick="openDuplicateProfileModal()">Duplicate Current Profile</button>
    <button class="btn btn-secondary btn-block mt-2" onclick="openManageBlueprintsModal()">Manage Blueprints</button>
    <button class="btn btn-secondary btn-block mt-2" onclick="navigateTo('machines')">Machines</button>
    <button class="btn btn-secondary btn-block mt-2" onclick="importProfileHandler()">Import Profile from File</button>
    <button class="btn btn-secondary btn-block mt-2" onclick="goBoard()">Open Board</button>
    ${themeSection}
    <button class="btn btn-secondary btn-block mt-4" onclick="signOutHandler()">Sign Out</button>
  `;
  mainEl.innerHTML = html;
}

function toggleProfileMenu(profileId) {
  state.openProfileMenuId = state.openProfileMenuId === profileId ? null : profileId;
  render();
}

function closeProfileMenu() {
  state.openProfileMenuId = null;
  render();
}

function toggleHiddenProfilesExpanded() {
  state.hiddenProfilesExpanded = !state.hiddenProfilesExpanded;
  render();
}

async function toggleProfileHiddenHandler(profileId, hidden) {
  try {
    await window.Firebase.setProfileHidden(state.user.uid, profileId, hidden);
    await refreshProfilesAndToast(hidden ? 'Profile hidden' : 'Profile unhidden');
  } catch (e) {
    console.error('Failed to update profile visibility', e);
    showToast('Could not update profile. Please try again.');
  }
}

function renderBarbellVisual(breakdown) {
  const visual = getPlateVisual();
  let html = `<div id="plate-barbell-visual" class="barbell-visual" onclick="openPlateSettingsModal()">`;
  html += `<div class="barbell-sleeve"></div>`;
  if (breakdown.collars) html += `<div class="barbell-collar"></div>`;
  breakdown.perSide.forEach((p) => {
    const v = visual[p.denom] || { color: 'var(--text-dim)', width: 10, height: 50 };
    const borderStyle = v.border ? `border:2px solid ${v.border};` : '';
    for (let i = 0; i < p.count; i++) {
      html += `<div class="barbell-plate-hit" onclick="event.stopPropagation();openPlateCountModal(${p.denom},false)" title="${p.denom} ${breakdown.unit}"><div class="barbell-plate" style="width:${v.width}px;height:${v.height}px;background:${v.color};${borderStyle}"></div></div>`;
    }
  });
  html += `<div class="barbell-bar"></div>`;
  html += `</div>`;
  return html;
}

function renderPlateSummary(breakdown) {
  if (!breakdown) {
    return `<p class="note">Enter a weight above to see the plate breakdown.</p>`;
  }
  const totalPerSide = breakdown.perSide.reduce((sum, p) => sum + p.denom * p.count, 0);
  const total = breakdown.barbell + breakdown.collarWeight + totalPerSide * 2;
  const visuals = getPlateVisual();

  let html = `<div class="plate-summary-row"><span>Barbell</span><span>${breakdown.barbell} ${breakdown.unit}</span></div>`;
  if (breakdown.collars) {
    html += `<div class="plate-summary-row"><span>Collars</span><span>${breakdown.collarWeight} ${breakdown.unit}</span></div>`;
  }
  if (breakdown.perSide.length === 0) {
    html += `<div class="plate-summary-row"><span>Plates per side</span><span>—</span></div>`;
  } else {
    breakdown.perSide.forEach((p) => {
      const v = visuals[p.denom] || {};
      const swatchStyle = `background:${v.color || '#888'};${v.border ? `border:2px solid ${v.border};` : ''}`;
      html += `<div class="plate-summary-row"><span class="plate-swatch-label"><span class="plate-swatch" style="${swatchStyle}"></span>${p.denom} ${breakdown.unit} × ${p.count} (per side)</span><span>${p.denom * p.count * 2} ${breakdown.unit}</span></div>`;
    });
  }
  html += `<div class="plate-summary-row plate-summary-total"><span>Total</span><span>${total}</span></div>`;

  if (breakdown.shortBy > 0.001) {
    html += `<p class="note" style="color:var(--danger);margin-top:8px;">Below the minimum loadable weight (empty bar${breakdown.collars ? ' + collars' : ''}) by ${breakdown.shortBy}</p>`;
  } else if (breakdown.leftoverPerSide > 0.001) {
    html += `<p class="note" style="color:var(--warning);margin-top:8px;">Not enough plates available — short ${(breakdown.leftoverPerSide * 2).toFixed(2).replace(/\.00$/, '')} ${breakdown.unit}</p>`;
  }
  return html;
}

function refreshPlateCalcDisplay() {
  const weight = parseFloat(state.plateCalcWeight);
  const breakdown = !isNaN(weight) ? computePlateBreakdown(weight) : null;
  document.getElementById('plate-barbell-visual').outerHTML = renderBarbellVisual(breakdown || { collars: state.plateSettings.collars, perSide: [], unit: getPlateUnit() });
  document.getElementById('plate-summary').innerHTML = renderPlateSummary(breakdown);
}

function updatePlateCalcWeight(value) {
  state.plateCalcWeight = value;
  refreshPlateCalcDisplay();
}

function renderPlateCalculator() {
  const weight = parseFloat(state.plateCalcWeight);
  const breakdown = !isNaN(weight) ? computePlateBreakdown(weight) : null;

  let html = `
    <p class="note" style="margin-bottom:12px;">Put these plates on each side (tap the bar to edit barbell/collars/plates)</p>
    ${renderBarbellVisual(breakdown || { collars: state.plateSettings.collars, perSide: [], unit: getPlateUnit() })}
    <div class="card-title" style="margin-top:16px;">Summary</div>
    <div class="card" id="plate-summary">${renderPlateSummary(breakdown)}</div>
    <div class="form-group" style="margin-top:16px;">
      <label>Weight (${getPlateUnit()})</label>
      <input type="text" inputmode="decimal" placeholder="0" value="${escapeHtml(state.plateCalcWeight)}"
        oninput="updatePlateCalcWeight(this.value)" />
    </div>
  `;
  mainEl.innerHTML = html;
}

// ========== RPE CALCULATOR ==========
const RPE_CALC_REPS_OPTIONS = Array.from({ length: 12 }, (_, i) => i + 1);
const RPE_CALC_RPE_OPTIONS = ['10', '9.5', '9', '8.5', '8', '7.5', '7', '6.5', '6'];

const CALC_ROUNDINGS = [1.25, 2.5];

function renderRpeCalc() {
  state.rpeCalc.exercise = null;
  if (!CALC_ROUNDINGS.includes(state.rpeCalc.roundIncrement)) state.rpeCalc.roundIncrement = null; // an exercise's own jump
  mainEl.innerHTML = `${rpeCalcHtml()}
    <button class="link-btn mt-2" onclick="openRpeInfoModal()">About the RPE Calculator</button>`;
}

// An exercise's e1RM is always in real kg, whatever the plates are in.
const rpeCalcUnit = () => (state.rpeCalc.exercise === null ? getPlateUnit() : 'real kg');

function rpeCalcHtml() {
  const rc = state.rpeCalc;
  return `
    <div class="form-row">
      <div class="form-group">
        <label>Weight (${rpeCalcUnit()})</label>
        <input type="text" inputmode="decimal" placeholder="0"
          value="${escapeHtml(rc.weight)}"
          onchange="this.value = updateRpeCalc('weight', this.value)"
          oninput="updateRpeCalc('weight', this.value)" />
      </div>
      <div class="form-group">
        <label>Reps</label>
        <select onchange="updateRpeCalc('reps', this.value)">
          <option value="">—</option>
          ${RPE_CALC_REPS_OPTIONS.map((n) => `<option value="${n}" ${String(rc.reps) === String(n) ? 'selected' : ''}>${n}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>RPE</label>
        <select onchange="updateRpeCalc('rpe', this.value)">
          <option value="">—</option>
          ${RPE_CALC_RPE_OPTIONS.map((v) => `<option value="${v}" ${String(rc.rpe) === v ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
      </div>
    </div>
    <div id="rpe-calc-results">${renderRpeCalcResults()}</div>
  `;
}

// The calculator over an exercise's form, which stays as it is underneath. The button at the bottom and the phone's back both
// lead back to it.
const isFormCalcOpen = () => !!document.querySelector('.calc-view');
function openFormCalc() {
  const exercise = exerciseName(document.getElementById('edit-name').value);
  if (state.rpeCalc.exercise !== exercise) Object.assign(state.rpeCalc, { weight: '', reps: '', rpe: '', exercise }); // not another exercise's set
  if (jumpInForm()) state.rpeCalc.roundIncrement = jumpInForm();
  else if (!CALC_ROUNDINGS.includes(state.rpeCalc.roundIncrement)) state.rpeCalc.roundIncrement = null;
  const view = document.createElement('div');
  view.className = 'calc-view';
  view.setAttribute('role', 'dialog');
  view.setAttribute('aria-modal', 'true');
  view.setAttribute('aria-label', 'RPE Calculator');
  view.innerHTML = `
    <div class="calc-view-body"><h2>RPE Calculator</h2>${rpeCalcHtml()}</div>
    <button type="button" class="btn btn-secondary btn-block" onclick="closeFormCalc()">Back to ${escapeHtml(exercise || 'the exercise')}</button>`;
  document.body.append(view);
  view.querySelector('input').focus();
  pushHistoryEntry();
}
function removeFormCalc() {
  document.querySelector('.calc-view').remove();
  document.getElementById('edit-e1rm-calc').focus();
}
function closeFormCalc() {
  removeFormCalc();
  consumeHistoryEntry();
}

// Only fills in the field: the form's Save keeps it.
function useCalculatedE1rm(button) {
  const { weight, reps, rpe } = state.rpeCalc;
  const field = document.getElementById('edit-e1rm');
  field.value = estimate1RM(weight, reps, rpe);
  field.dispatchEvent(new Event('input')); // the target follows it
  button.textContent = 'Filled in';
  button.disabled = true;
}

function renderRpeCalcResults() {
  const rc = state.rpeCalc;
  const e1rm = estimate1RM(rc.weight, rc.reps, rc.rpe);

  if (e1rm == null) {
    return `<p class="note">Enter your last set for weight suggestions</p>`;
  }

  const unit = rpeCalcUnit();
  const rows = rpeChartRowsForReps(rc.targetReps, e1rm);
  const decimals = rc.roundIncrement === 1.25 ? 2 : 1;
  const roundings = [...new Set([...CALC_ROUNDINGS, ...(rc.exercise !== null && rc.roundIncrement ? [rc.roundIncrement] : []), ...(rc.exercise !== null && jumpInForm() ? [jumpInForm()] : [])])].sort((x, y) => x - y);

  return `
    <div class="card-title" style="margin-top:16px;">Estimated 1RM</div>
    <div class="card"><div class="e1rm">${e1rm} ${unit}</div>
      ${rc.exercise === null ? '' : '<button type="button" class="btn btn-primary btn-block mt-2" onclick="useCalculatedE1rm(this)">Fill in as e1RM</button>'}</div>
    <div class="card-title" style="margin-top:16px;">RPE chart with weight suggestions</div>
    <div class="card">
      <p class="note" style="margin-bottom:8px;">How many reps is your next set?</p>
      <div class="choice-row mb-2">
        ${RPE_CALC_REPS_OPTIONS.map((n) => `<button class="choice-btn ${rc.targetReps === n ? 'active' : ''}" onclick="setRpeCalcTargetReps(${n})">${n}</button>`).join('')}
      </div>
      <div class="form-row mb-2">
        ${roundings.map((kg) => `<label style="display:flex;align-items:center;gap:6px;font-size:0.85rem;color:var(--text-muted);">
          <input type="checkbox" style="width:auto;" ${rc.roundIncrement === kg ? 'checked' : ''} onchange="setRpeCalcRounding(this.checked ? ${kg} : null)" />
          Round to nearest ${kg}
        </label>`).join('')}
      </div>
      <table class="warmup-table">
        <thead><tr><th>RPE</th><th>% of 1RM</th><th>${unit}</th></tr></thead>
        <tbody>
          ${rows.map((row) => {
            const weight = rc.roundIncrement ? mround(row.weight, rc.roundIncrement) : row.weight;
            const isHalf = Math.abs(row.rpe % 1) > 0.01;
            return `<tr class="${isHalf ? 'row-half' : ''}"><td>${row.rpe.toFixed(1)}</td><td>${(row.percent * 100).toFixed(1)}</td><td>${weight.toFixed(decimals)}</td></tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function setRpeCalcRounding(value) {
  state.rpeCalc.roundIncrement = value;
  refreshRpeCalcResults();
}

function refreshRpeCalcResults() {
  const el = document.getElementById('rpe-calc-results');
  if (el) el.innerHTML = renderRpeCalcResults();
}

function updateRpeCalc(field, value) {
  const sanitized = field === 'weight' ? sanitizeNonNegativeDecimal(value) : value;
  if (state.rpeCalc[field] !== sanitized) { // leaving the field unchanged would redraw the button being tapped
    state.rpeCalc[field] = sanitized;
    refreshRpeCalcResults();
  }
  return sanitized;
}

function setRpeCalcTargetReps(n) {
  state.rpeCalc.targetReps = n;
  refreshRpeCalcResults();
}

function openRpeInfoModal() {
  beginInfoModal({ mode: 'rpe-info' }, 'About the RPE Calculator');
  document.getElementById('modal-body').innerHTML = `
    <p class="note">
      Estimated 1RM uses the same RPE chart and formula as the rest of the app: the logged weight, reps, and RPE
      are looked up in the Mike Tuchscherer / Reactive Training Systems RPE chart to get a percentage of your true 1RM,
      or a Brzycki-style formula when no RPE is given.
    </p>
    <p class="note" style="margin-top:12px;">
      The "RPE chart with weight suggestions" table works in reverse: for the number of reps you pick, it shows what
      weight to load at every RPE from 10 down to 6, based on that estimated 1RM.
    </p>
  `;
  openModalOverlay();
}

// ========== STANDALONE WARMUP CALCULATOR ==========
// Reachable from every screen via the header icon. Reuses the same Slow/Medium/Fast
// schemes and table rendering as the per-exercise warmup blocks in the Day view, just
// driven by a manually-entered target weight instead of a lift's calculated load.
function renderWarmupCalcScreen() {
  const wc = state.warmupCalc;
  let html = `
    <div class="form-group">
      <label>Target Weight (${getPlateUnit()})</label>
      <input type="text" inputmode="decimal" placeholder="0" value="${escapeHtml(wc.targetWeight)}"
        oninput="updateWarmupCalcWeight(this.value)" />
    </div>
    <div class="warmup-buttons mt-2">
      ${Object.keys(WARMUP_SCHEMES).map((s) => `
        <button class="btn-warmup ${wc.scheme === s ? 'active' : ''}" onclick="setWarmupCalcScheme('${s}')">${WARMUP_SCHEMES[s].label}</button>
      `).join('')}
    </div>
    <div id="warmup-calc-results">${renderWarmupCalcResults()}</div>
  `;
  mainEl.innerHTML = html;
}

function renderWarmupCalcResults() {
  const wc = state.warmupCalc;
  const targetWeight = parseFloat(wc.targetWeight);

  if (!wc.scheme) {
    return `<p class="note mt-2">Pick a warmup scheme to get started</p>`;
  }
  if (isNaN(targetWeight) || targetWeight <= 0) {
    return `<p class="note mt-2">Enter a target weight above</p>`;
  }

  return `
    <div class="warmup-table-wrap mt-2">
      <table class="warmup-table">
        <thead><tr><th>Stage</th><th>Weight</th><th>Reps</th><th>Rest</th></tr></thead>
        <tbody>${renderWarmupTableRows(wc.scheme, targetWeight, 'calc', 0, 0)}</tbody>
      </table>
    </div>
  `;
}

function updateWarmupCalcWeight(value) {
  state.warmupCalc.targetWeight = sanitizeNonNegativeDecimal(value);
  refreshWarmupCalcResults();
}

function setWarmupCalcScheme(scheme) {
  state.warmupCalc.scheme = scheme;
  render();
}

function refreshWarmupCalcResults() {
  const el = document.getElementById('warmup-calc-results');
  if (el) el.innerHTML = renderWarmupCalcResults();
}

// ========== BROWSER HISTORY / BACK BUTTON ==========
// Every view-navigation and every modal-open pushes one browser history entry, so the
// Android hardware/gesture back button (which fires a real popstate only if there's
// history to pop) can drive the exact same transitions as the on-screen back arrow and
// modal-close buttons. Those on-screen actions keep doing their real work synchronously,
// exactly as before, and just also consume the matching entry via history.back() -
// suppressPopstate stops that self-triggered popstate from repeating the work.
let suppressPopstate = false;

function pushHistoryEntry() {
  history.pushState({ tsaNav: true }, '', location.href);
}

function consumeHistoryEntry() {
  suppressPopstate = true;
  history.back();
}

function resetNavigationToRoot() {
  const depth = state.viewHistory.length;
  state.viewHistory = [];
  if (depth > 0) {
    suppressPopstate = true;
    history.go(-depth);
  }
}

// Android app: Capacitor's default back handling walks the WebView's own history, which can hold more entries
// than the app's back-stack, so back on Home didn't leave the app. Handle the button explicitly with the same
// actions as the on-screen controls, and on Home (or sign-in) send the app to the background like other apps do,
// which also keeps it warm for a faster reopen.
if (IS_NATIVE) {
  const NativeApp = window.Capacitor.registerPlugin('App');
  NativeApp.addListener('backButton', () => {
    if (isPictureOpen()) closePicture();
    else if (isFormCalcOpen()) closeFormCalc();
    else if (isNoteFullScreen()) toggleNoteFullScreen();
    else if (!document.getElementById('modal-overlay').classList.contains('hidden')) closeModal();
    else if (boardOpen && board.back()) { /* it closed something on the board */ }
    else if (state.view !== 'home' && state.view !== 'auth') goBack();
    else NativeApp.minimizeApp();
  });
}

window.addEventListener('popstate', () => {
  if (suppressPopstate) { suppressPopstate = false; return; }
  if (isPictureOpen()) { removePicture(); return; }
  if (isFormCalcOpen()) { removeFormCalc(); return; }
  if (isNoteFullScreen()) { setNoteFullScreen(false); return; }
  if (!document.getElementById('modal-overlay').classList.contains('hidden')) {
    performCloseModal();
  } else if (boardOpen && board.back()) {
    pushHistoryEntry(); // still on the board: this entry was the board's own
  } else {
    performGoBack();
  }
});

// ========== NAVIGATION ==========
// state.viewHistory is a back-stack: every navigateTo() push the view being left,
// and goBack() pops it, so "back" always returns to wherever the user actually came
// from, however they got here (header icons, inline links, etc).
function navigateTo(view) {
  if (state.view !== view) {
    state.viewHistory.push(state.view);
    pushHistoryEntry();
  }
  state.view = view;
  render();
}

function performGoBack() {
  state.view = state.viewHistory.pop() || 'home';
  render();
  if (state.view === 'table') document.body.scrollTop = tableScroll;
}

function goBack() {
  performGoBack();
  consumeHistoryEntry();
}

function goHome() {
  resetNavigationToRoot();
  state.view = 'home';
  render();
}

function goSetup() {
  navigateTo('setup');
}

function goWeek(week) {
  state.currentWeek = week;
  navigateTo('week');
}

function goDay(dayIdx) {
  state.currentDayIdx = dayIdx;
  navigateTo('day');
  loadProgressions(); // they may have changed on the board
}

function goProfiles() {
  navigateTo('profiles');
}

function goPlates() {
  navigateTo('plates');
}

// ========== MACHINES ==========
let machineMath = null; // machines.js, once loaded. Cards show real weights until then

async function loadMachineMath() {
  try {
    machineMath ??= await import('./machines.js');
  } catch (e) {
    console.warn('Could not load the machines', e);
  }
  return machineMath;
}

// Draws the day again, but not while something in it is being filled in.
let idleTimer = null;
function renderDayWhenIdle() {
  clearTimeout(idleTimer);
  if (state.view !== 'day') return;
  if (mainEl.contains(document.activeElement) && document.activeElement.matches('input, textarea, select')) idleTimer = setTimeout(renderDayWhenIdle, 1000);
  else render();
}

// In the background: starting the app doesn't wait for it.
async function watchMachines(uid) {
  stopWatchingMachines();
  if (!await loadMachineMath()) return;
  if (state.user?.uid !== uid || state.machinesUnsubscribe) return;
  state.machinesUnsubscribe = window.Firebase.watchMachines(uid, (list) => {
    state.machineList = list.map((m) => ({ ...machineMath.newMachine(m.id), ...m }));
    if (state.view === 'machines') render();
    else renderDayWhenIdle();
  });
}

function watchExerciseDetails(uid) {
  state.detailsUnsubscribe?.();
  state.detailsUnsubscribe = window.Firebase.watchExerciseDetails(uid, (details) => {
    state.exerciseDetails = details;
    renderDayWhenIdle();
  });
}

// Whether each arm is logged: the person's choice, or else what the name or note says, as on the board.
function isEachSide(ex) {
  if (ex.lift) return false;
  const name = exerciseName(ex.name);
  // The choices belong to the signed-in person, not to the profile a coach is looking at.
  const chosen = !state.readOnly && Object.values(state.exerciseDetails).find((d) => d.name === name && d.sides)?.sides;
  return chosen ? chosen === 'each' : /\b(left|right) arm first\b/i.test(`${ex.name} ${ex.note ?? ''}`);
}

async function saveEachSide(name, each) {
  const { uid } = state.user;
  const choice = { name: exerciseName(name), sides: each ? 'each' : 'both' };
  const { exerciseIdOf } = await import('./library.js');
  const id = exerciseIdOf(choice.name, PROGRAM);
  state.exerciseDetails = { ...state.exerciseDetails, [id]: { ...state.exerciseDetails[id], ...choice } };
  window.Firebase.saveExerciseDetails(uid, id, choice);
  if (state.view === 'day') render();
}

function stopWatchingMachines() {
  state.machinesUnsubscribe?.();
  state.machinesUnsubscribe = null;
  state.machineList = null;
}

const machineById = (id) => state.machineList?.find((m) => m.id === id) ?? null;

// The machine an exercise is done on, or null. Squat, bench and deadlift are on a bar.
const machineOf = (ex) => (ex.lift ? null : machineById(state.machines[exerciseName(ex.name)]));
const machineName = (machine) => machine.name || 'Unnamed machine';

// What to set the machine to for a real weight: "40 kg (28.6 kg real)". null if it can't be worked out.
function machineWeightHtml(machine, real) {
  const found = machineMath?.settingFor(machine, real);
  if (!found) return null;
  const inReal = machine.kind === 'direct' ? '' : ` (${found.estimate ? '~' : ''}${found.kg} kg real)`;
  return `<strong>${[found.setting, ...(found.plates ?? [])].join(' + ')}</strong> kg${inReal}${found.limit ? `, its ${found.limit}. Target ${escapeHtml(real)} kg real` : ''}`;
}

function chooseMachine(name, id) {
  const key = exerciseName(name);
  if ((state.machines[key] ?? null) === id) return;
  const { [key]: _, ...others } = state.machines;
  state.machines = id ? { ...others, [key]: id } : others;
  moveOpenSets(key);
  window.Firebase.saveProfileData(state.user.uid, state.profileId, { machines: state.machines }, { waitForServer: false });
}

// The Machine field in the exercise form. The choice is kept in state.editing until the form is saved.
function drawMachineField() {
  const { machineId } = state.editing;
  const chosen = machineById(machineId);
  const row = (id, name, about, machine = null) => `<div class="machine-option">${machine ? thumbButton(machine) : ''}
    <button type="button" role="option" aria-selected="${(chosen?.id ?? '') === id}" data-machine="${escapeHtml(id)}"><strong>${escapeHtml(name)}</strong><span>${about}</span></button></div>`;
  document.getElementById('edit-machine').innerHTML = `
    <div class="machine-chosen">${chosen?.thumb ? thumbButton(chosen) : ''}<button type="button" class="machine-choice" id="edit-machine-button" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="edit-machine-label edit-machine-button">${escapeHtml(chosen ? machineName(chosen) : 'No machine')}</button></div>
    <div class="machine-menu hidden" id="edit-machine-menu" role="listbox">
      ${row('', 'No machine', 'Shows the real weight')}
      ${[...state.machineList ?? []].sort((a, b) => machineName(a).localeCompare(machineName(b))).map((m) => row(m.id, machineName(m), m.kind === 'direct' ? '1:1' : 'Measured', m)).join('')}
      <div class="machine-option"><button type="button" data-new-machine><strong>New machine</strong><span>Leaves this form without saving it</span></button></div>
    </div>
    <p class="note" id="edit-machine-weight"></p>`;
  const menu = document.getElementById('edit-machine-menu');
  const button = document.getElementById('edit-machine-button');
  button.onclick = () => button.setAttribute('aria-expanded', !menu.classList.toggle('hidden'));
  menu.onclick = (e) => {
    const option = e.target.closest('button');
    if (!option || 'picture' in option.dataset) return;
    if ('newMachine' in option.dataset) { createMachineFor(document.getElementById('edit-name').value); return; }
    state.editing.machineId = option.dataset.machine || null;
    state.editing.machinePicked = true;
    drawMachineField();
    document.getElementById('edit-machine-button').focus();
  };
  document.getElementById('edit-machine').onclick = (e) => {
    const picture = e.target.closest('[data-picture]');
    if (picture) openPicture(machineById(picture.dataset.picture));
  };
  showMachineWeight();
}

// A machine's picture, small. Tapping it shows it large.
const thumbButton = (m) => (m.thumb
  ? `<button type="button" class="machine-thumb" data-picture="${escapeHtml(m.id)}" aria-label="Show the picture of ${escapeHtml(machineName(m))}"><img src="${escapeHtml(m.thumb)}" alt="" /></button>`
  : '<i class="machine-thumb"></i>');

// Below the field: what the target comes to on the machine.
function showMachineWeight() {
  const machine = machineById(state.editing.machineId);
  const target = document.getElementById('edit-target');
  const kg = parseFloat((target.value || target.placeholder || '').replace(',', '.'));
  document.getElementById('edit-machine-weight').innerHTML = !machine ? ''
    : !(kg > 0) ? 'Shows what to set once there is a target in real kg.'
    : machineWeightHtml(machine, kg) ?? 'This machine needs its settings and readings first.';
}

let machineFor = null; // a new machine being made for an exercise: { id, choose(id) }. Chosen for it once there's something to save

function createMachineFor(name) {
  performCloseModal();
  state.machineId = crypto.randomUUID();
  machineFor = name.trim() ? { id: state.machineId, choose: (id) => chooseMachine(name, id) } : null;
  // The form's step back in the browser's history is now the editor's.
  state.viewHistory.push(state.view);
  state.view = 'machine';
  render();
}

let machineEditor = null;

// What a machine's number is in real weight: machine-editor.js, loaded when it's first opened.
async function renderMachines() {
  const { uid } = state.user;
  const { view, machineId } = state;
  let editor;
  try {
    editor = machineEditor = await import('./machine-editor.js');
  } catch (e) {
    console.warn('Could not load the machines page', e);
    mainEl.innerHTML = '<div class="empty-state"><p>Could not open this page. Check your connection and try again.</p></div>';
    return;
  }
  if (state.view !== view || state.machineId !== machineId || state.user?.uid !== uid) return;
  editor.show(mainEl, view, view === 'machine' ? machineId : null, {
    uid,
    machines: () => state.machineList,
    save: (machine) => {
      state.machineList = [...state.machineList.filter((m) => m.id !== machine.id), machine];
      window.Firebase.saveMachine(uid, machine);
      if (machineFor?.id === machine.id) { machineFor.choose(machine.id); machineFor = null; }
    },
    remove: (id) => {
      state.machineList = state.machineList.filter((m) => m.id !== id);
      window.Firebase.deleteMachine(uid, id);
    },
    savePicture: (id, picture) => window.Firebase.saveMachinePicture(uid, id, picture),
    openPicture,
    photoUsed: deleteCameraFiles,
    isNative: IS_NATIVE,
    pictureToJpeg: IS_NATIVE ? pictureToJpeg : null,
    toast: showToast,
    open: (id) => { state.machineId = id; navigateTo('machine'); },
    askToDelete: askToDeleteMachine
  });
}

// The phone's photos are often HEIC, which only Android itself can read (PictureConverterPlugin.java).
async function pictureToJpeg(file) {
  const address = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const { data } = await nativePlugins().PictureConverter.toJpeg({ data: address.slice(address.indexOf(',') + 1) });
  return `data:image/jpeg;base64,${data}`;
}

// The Android app's camera leaves the full-size photo in a folder of the app's own. Only the small copies are needed.
function deleteCameraFiles() {
  if (!IS_NATIVE) return;
  nativePlugins().Filesystem.rmdir({ path: 'Pictures', directory: 'EXTERNAL', recursive: true })
    .catch(() => { /* the picture didn't come from the camera */ });
}

// A machine's picture over the whole screen. A tap, Escape or back closes it.
const isPictureOpen = () => !!document.querySelector('.picture-view');
function openPicture(machine) {
  const view = document.createElement('button');
  view.className = 'picture-view';
  view.setAttribute('aria-label', 'Close the picture');
  view.innerHTML = `<img src="${escapeHtml(machine.picture ?? machine.thumb)}" alt="${escapeHtml(machineName(machine))}" />`;
  view.onclick = closePicture;
  view.onkeydown = (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation(); // only this, not also what's under it
    closePicture();
  };
  document.body.append(view);
  view.focus();
  pushHistoryEntry();
}
const removePicture = () => document.querySelector('.picture-view').remove();
function closePicture() {
  removePicture();
  consumeHistoryEntry();
}

function askToDeleteMachine(name, yes) {
  const users = Object.keys(state.machines).filter((exercise) => state.machines[exercise] === state.machineId);
  beginInfoModal({ mode: 'delete-machine' }, 'Delete this machine?');
  document.getElementById('modal-body').innerHTML = `<p>${escapeHtml(name)}</p>
    ${users.length ? `<p class="mt-2">In this profile it's used for ${escapeHtml(users.join(', '))}. Those cards go back to the real weight.</p>` : ''}
    <button id="confirm-delete" class="btn btn-danger btn-block mt-4">Delete</button>`;
  document.getElementById('confirm-delete').onclick = () => {
    performCloseModal();
    yes();
    performGoBack();
    // One step for the window and one for the editor: two calls would be answered as if the second were the person's own.
    suppressPopstate = true;
    history.go(-2);
  };
  openModalOverlay();
}

// The board (exercises and their progression schemes) is loaded when it's first opened.
let board = null;
let boardOpen = false;
let boardExercise = null; // the exercise it opens on, if any

async function goBoard(exerciseId = null) {
  try {
    board ??= await import('./board.js');
  } catch (e) {
    console.warn('Could not load the board', e);
    showToast('Could not open the board. Check your connection.');
    return;
  }
  boardExercise = exerciseId;
  resumeBoard = false;
  navigateTo('board');
}

// Reloading the page on the board comes back to the board.
const BOARD_PAGE_KEY = 'anvil-board-page';
let resumeBoard = false;
if (!IS_NATIVE) {
  window.addEventListener('pagehide', () => {
    try {
      if (boardOpen) sessionStorage.setItem(BOARD_PAGE_KEY, JSON.stringify({ uid: state.user.uid, view: state.view }));
      else sessionStorage.removeItem(BOARD_PAGE_KEY);
    } catch (e) { /* storage unavailable: a reload then starts at Home */ }
  });
}

function reopenBoardAfterReload(uid) {
  let saved = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(BOARD_PAGE_KEY));
    sessionStorage.removeItem(BOARD_PAGE_KEY);
  } catch (e) { /* nothing to reopen */ }
  // The browser's history still has the entries from before the reload, so Back works as it did.
  if (saved?.uid !== uid || !history.state?.tsaNav) return;
  import('./board.js').then((module) => {
    if (state.user?.uid !== uid || state.view !== 'home') return;
    board = module;
    resumeBoard = true;
    state.viewHistory = saved.view === 'scheme' ? ['home', 'profiles', 'board'] : ['home', 'profiles'];
    state.view = saved.view;
    render();
  }).catch((e) => console.warn('Could not reopen the board', e));
}

// Called by render(): the board and its progression editor are pages of their own on top of the app.
function updateBoard() {
  const shouldBeOpen = state.view === 'board' || state.view === 'scheme';
  if (shouldBeOpen && !boardOpen) {
    const resume = resumeBoard;
    resumeBoard = false;
    const { uid } = state.user;
    flushPendingSave(); // so it shows the latest edit
    machineEditor?.leave();
    board.open({
      profiles: state.profiles,
      profileId: state.profileId,
      program: PROGRAM,
      resume,
      exerciseId: boardExercise,
      loadProfile: (id) => window.Firebase.loadProfileData(uid, id),
      saveLayout: (id, boardLayout) => window.Firebase.saveProfileData(uid, id, { boardLayout }, { waitForServer: false }),
      saveLinks: (id, links) => window.Firebase.saveProfileData(uid, id, { links }, { waitForServer: false }),
      // The active profile's state follows by itself, as with a change made on another device.
      saveWorkouts: (id, data) => {
        flushPendingSave();
        window.Firebase.saveProfileData(uid, id, data, { waitForServer: false });
      },
      weightFromE1rm,
      toJump,
      standardJump: STANDARD_JUMP,
      jumpChoices: (plateSettings, current) => jumpChoices(ownedSmall(cleanPlateSettings(plateSettings)), current),
      estimate1RM,
      machines: () => state.machineList ?? [],
      settingFor: (machine, real) => machineMath?.settingFor(machine, real),
      openPicture,
      openMachines: () => navigateTo('machines'),
      newMachine: (choose) => {
        state.machineId = crypto.randomUUID();
        machineFor = { id: state.machineId, choose };
        navigateTo('machine');
      },
      toast: showToast,
      listSchemes: () => window.Firebase.listSchemes(uid),
      saveScheme: (scheme) => window.Firebase.saveScheme(uid, scheme),
      deleteScheme: (id) => window.Firebase.deleteScheme(uid, id),
      loadDetails: () => window.Firebase.loadExerciseDetails(uid),
      saveDetails: (exerciseId, details) => window.Firebase.saveExerciseDetails(uid, exerciseId, details),
      loadColors: () => window.Firebase.loadBoardColors(uid),
      saveColors: (colors) => window.Firebase.saveBoardColors(uid, colors),
      openPage: navigateTo,
      onClose: goBack
    });
  } else if (!shouldBeOpen && boardOpen) {
    board.close();
    resumeBoard = state.view === 'machines' || state.view === 'machine'; // back from there it's as it was
  }
  if (shouldBeOpen) board.showPage(state.view);
  boardOpen = shouldBeOpen;
}

let tableScroll = 0; // where the program table was when a day was opened from it, for the way back. The body scrolls, not the window

// A day, at one of its exercises if that's given.
function openFromTable(week, dayIdx, exIdx = null) {
  tableScroll = document.body.scrollTop;
  goToWeekDay(week, dayIdx);
  const card = exIdx === null ? null : document.getElementById(`exercise-${exIdx}`);
  if (!card) { document.body.scrollTop = 0; return; }
  const header = document.querySelector('.header').offsetHeight;
  document.body.scrollTop += card.getBoundingClientRect().top - header - 12;
  card.classList.add('is-found');
}

function goTable(week) {
  tableScroll = 0;
  state.tableViewWeek = week ?? null;
  navigateTo('table');
}

// ========== SETUP HANDLERS ==========
function updateMax(lift, field, value) {
  let sanitized;
  if (field === 'weight') sanitized = sanitizeNonNegativeDecimal(value);
  else if (field === 'reps') sanitized = sanitizeNonNegativeInt(value);
  else if (field === 'rpe') sanitized = sanitizeRPEValue(value);
  else sanitized = value;

  state.maxes[lift][field] = sanitized;
  updateE1RMs();
  const el = document.getElementById(`e1rm-${lift}`);
  if (el) {
    el.textContent = state.maxes[lift].e1rm ? `e1RM ≈ ${state.maxes[lift].e1rm}` : '—';
  }
  saveState();
  return sanitized;
}

function updateRounding(val) {
  const parsed = parseFloat(val);
  if (!isNaN(parsed)) state.rounding = parsed;
  saveState();
}

function defaultProfileData() {
  return {
    maxes: {
      squat: { weight: '', reps: '', rpe: '', e1rm: null },
      bench: { weight: '', reps: '', rpe: '', e1rm: null },
      deadlift: { weight: '', reps: '', rpe: '', e1rm: null }
    },
    rounding: 2.5,
    customExercises: {},
    e1rms: {},
    jumps: {},
    earning: {},
    logs: {},
    plateSettings: defaultPlateSettings(),
    trackedLifts: {},
    trackSbd: true,
    weekTitles: {}
  };
}

// Shared profiles and imported files are written by other people. Text is escaped where it's shown, but these values
// end up inside onclick, style or calculations, so only the formats the app itself creates are let in.
function cleanTrackedLifts(trackedLifts) {
  const clean = {};
  Object.entries(trackedLifts || {}).forEach(([id, t]) => {
    if (!/^[a-z0-9-]+$/.test(id) || !t) return;
    const color = ACCESSORY_CHART_PALETTE.includes(t.color)
      ? t.color
      : ACCESSORY_CHART_PALETTE[Object.keys(clean).length % ACCESSORY_CHART_PALETTE.length];
    clean[id] = { ...t, label: String(t.label ?? ''), color };
  });
  return clean;
}

function cleanEarning(earning) {
  const kg = (value) => (Number(value) > 0 && Number(value) <= 1000 ? Number(value) : null);
  return Object.fromEntries(Object.entries(earning || {}).filter(([, e]) => e && typeof e === 'object').map(([name, e]) => [name, {
    on: e.on === true, step: kg(e.step), ...(e.whole === true ? { whole: true } : {}),
    raised: Object.fromEntries(Object.entries(e.raised || {}).filter(([key, r]) => /^\d-\d{1,2}-\d{1,2}$/.test(key) && kg(r?.kg)).map(([key, r]) => [key, { kg: kg(r.kg), before: kg(r.before) }]))
  }]));
}

function cleanPlateSettings(settings) {
  const clean = defaultPlateSettings();
  if (!settings) return clean;
  clean.barbellKg = Number(settings.barbellKg) || clean.barbellKg;
  clean.barbellLb = Number(settings.barbellLb) || clean.barbellLb;
  clean.collars = !!settings.collars;
  ['platesKg', 'platesLb'].forEach((unit) => {
    Object.keys(clean[unit]).forEach((denom) => {
      const plate = settings[unit]?.[denom];
      if (plate) clean[unit][denom] = { count: Number(plate.count) || 0, unlimited: !!plate.unlimited };
    });
  });
  return clean;
}

// Replaces everything that belongs to a profile. Missing fields get defaults, so nothing carries over from the
// profile that was open before.
function applyProfileData(data) {
  const defaults = defaultProfileData();
  state.maxes = data.maxes || defaults.maxes;
  state.rounding = Number(data.rounding) > 0 ? Number(data.rounding) : defaults.rounding;
  state.customExercises = data.customExercises || defaults.customExercises;
  // Also from shared profiles and imported files, so only numbers are let in.
  const weights = (byName) => Object.fromEntries(Object.entries(byName || {}).filter(([, kg]) => Number(kg) > 0).map(([name, kg]) => [name, Number(kg)]));
  state.e1rms = weights(data.e1rms);
  state.jumps = weights(data.jumps);
  state.earning = cleanEarning(data.earning);
  state.logs = data.logs || defaults.logs;
  state.plateSettings = cleanPlateSettings(data.plateSettings);
  state.trackedLifts = cleanTrackedLifts(data.trackedLifts);
  state.trackSbd = data.trackSbd !== false;
  state.weekTitles = data.weekTitles || defaults.weekTitles;
  state.machines = data.machines || {}; // like links, saved only when one changes
  state.links = data.links || {}; // exercises connected to a progression; saved only when one changes
}

// Session-only display state that belongs to the open profile.
function clearProfileUi() {
  state.warmups = {};
  state.plateBreakdownOpen = {};
  state.progressHiddenLifts = {};
}

function resetAllData() {
  if (confirm('Reset all maxes, logs, custom exercises, and tracked lifts? This cannot be undone.')) {
    discardPendingSave(state.profileId);
    const defaults = defaultProfileData();
    applyProfileData(defaults);
    if (state.user && state.profileId) {
      window.Firebase.saveProfileData(state.user.uid, state.profileId, defaults)
        .catch((e) => console.warn('Cloud reset failed', e));
    }
    showToast('All data reset');
    render();
  }
}

// ========== AUTH ==========
function toggleAuthMode() {
  state.authMode = state.authMode === 'login' ? 'signup' : 'login';
  state.authError = '';
  render();
}

// None of these may say whether an email address has an account.
function friendlyAuthError(e) {
  const code = (e && e.code) || '';
  if (['wrong-password', 'invalid-credential', 'user-not-found'].some((c) => code.includes(c))) return 'Incorrect email or password.';
  if (code.includes('email-already-in-use')) return "Couldn't create the account. If you already have one, sign in instead.";
  if (code.includes('weak-password')) return 'Password should be at least 6 characters.';
  if (code.includes('admin-restricted-operation')) return "New accounts are closed. If you already have one, sign in the way you did before.";
  return 'Something went wrong. Please try again.';
}

async function submitAuth() {
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value;
  state.authEmail = email;
  if (!email || !password) {
    state.authError = 'Email and password are required.';
    render();
    return;
  }
  setAuthBusy(true);
  try {
    if (state.authMode === 'signup') {
      await window.Firebase.signUpEmail(email, password);
    } else {
      await window.Firebase.signInEmail(email, password);
    }
  } catch (e) {
    state.authBusy = false;
    state.authError = friendlyAuthError(e);
    render();
  }
}

// Shows "Signing in…" on the sign-in screen. Cleared by the auth-change handler once the account's data
// has loaded, or by the caller when sign-in fails or is cancelled.
function setAuthBusy(busy) {
  state.authBusy = busy;
  state.authError = '';
  render();
}

async function handleGoogleSignIn() {
  setAuthBusy(true);
  try {
    const user = await window.Firebase.signInGoogle();
    // null: the Android account picker was dismissed, or the browser is redirecting to Google.
    if (!user) { state.authBusy = false; render(); }
  } catch (e) {
    state.authBusy = false;
    // Closing the Google account picker isn't an error worth showing.
    state.authError = /cancel/i.test(e?.message || e?.code || '') ? '' : friendlyAuthError(e);
    render();
  }
}

async function signOutHandler() {
  flushPendingSave();
  stopWatchingUserDoc();
  stopWatchingProfile();
  try {
    await window.Firebase.signOutUser();
  } catch (e) {
    console.error('Sign out failed', e);
    showToast('Sign out failed. Please try again.');
  }
}

// ========== PROFILES ==========
let cancelProfileLoad = null; // set while a profile's first data is on its way

function stopWatchingProfile() {
  cancelProfileLoad?.();
  if (state.profileUnsubscribe) {
    state.profileUnsubscribe();
    state.profileUnsubscribe = null;
  }
}

// Opens a profile and keeps it up to date. The previous profile stays fully active until the new one's data is
// here, and then the two change places in one go, so one profile's data is never shown or saved under another's id.
// Resolves to true once that has happened, or to false if another profile was opened (or the user left) first.
function subscribeToProfile(profileId) {
  cancelProfileLoad?.();
  return new Promise((resolve) => {
    let loaded = false;
    const unsubscribe = window.Firebase.watchCurrentProfile(state.user.uid, profileId, (data) => {
      if (!loaded) {
        loaded = true;
        cancelProfileLoad = null;
        flushPendingSave(); // an edit made in the previous profile
        stopWatchingProfile();
        state.profileUnsubscribe = unsubscribe;
        state.profileId = profileId;
        clearProfileUi();
        applyProfileData(data);
        render();
        resolve(true);
        return;
      }
      // This data doesn't include an edit that is still waiting to be saved. Once saved it always does, confirmed by
      // the server or not, so there's no need to hold updates back any longer than that.
      if (pendingSave) return;
      applyProfileData(data);
      const active = document.activeElement;
      const isEditingInput = active && mainEl.contains(active) && (active.tagName === 'INPUT' || active.tagName === 'SELECT');
      if (!isEditingInput) render();
    });
    cancelProfileLoad = () => {
      cancelProfileLoad = null;
      unsubscribe();
      resolve(false);
    };
  });
}

// Confirms which profile is now active, by name (also when the tapped profile was already active).
function showSwitchedToast(profileId) {
  const p = state.profiles.find((x) => x.id === profileId);
  showToast(`Switched to: ${p ? p.name : 'profile'}`);
}

async function switchProfile(profileId) {
  if (profileId === state.profileId) {
    cancelProfileLoad?.(); // changed their mind while another profile was loading
    state.view = 'home';
    render();
    showSwitchedToast(profileId);
    return;
  }
  try {
    const uid = state.user.uid;
    if (!(await subscribeToProfile(profileId))) return;
    // Not awaited: Firestore write promises resolve only when the server confirms, so awaiting
    // this made switching slow on a bad connection and hang forever offline. The write is still
    // queued locally and syncs when the connection allows.
    window.Firebase.setCurrentProfileId(uid, profileId)
      .catch((e) => console.warn('Could not save current profile', e));
    state.view = 'home';
    render();
    showSwitchedToast(profileId);
  } catch (e) {
    console.error('Failed to switch profile', e);
    showToast('Could not switch profile. Please try again.');
  }
}

function openProfileNameModal(mode, title, prefill, id) {
  state.editing = id != null ? { mode, id } : { mode };
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-save').classList.remove('hidden');
  document.getElementById('modal-body').innerHTML = `
    <div class="form-group">
      <label>Name</label>
      <input type="text" id="profile-name" placeholder="e.g. Block B - higher reps" value="${escapeHtml(prefill || '')}" />
    </div>
  `;
  openModalOverlay();
}

async function openNewProfileModal() {
  let blueprints = [];
  try {
    blueprints = await window.Firebase.listBlueprints(state.user.uid);
  } catch (e) {
    console.error('Failed to load blueprints', e);
  }
  state.editing = { mode: 'new-profile' };
  document.getElementById('modal-title').textContent = 'New Profile';
  document.getElementById('modal-save').classList.remove('hidden');
  document.getElementById('modal-body').innerHTML = `
    <div class="form-group">
      <label>Name</label>
      <input type="text" id="profile-name" placeholder="e.g. Block B - higher reps" />
    </div>
    <div class="form-group">
      <label>Start from</label>
      <select id="new-profile-blueprint">
        <option value="__default__">Original TSA-Default</option>
        ${blueprints.map((b) => `<option value="${b.id}">${escapeHtml(b.name)}</option>`).join('')}
      </select>
    </div>
  `;
  openModalOverlay();
}

function openNewCustomProfileModal() {
  state.editing = { mode: 'new-custom-profile' };
  document.getElementById('modal-title').textContent = 'New Custom Profile';
  document.getElementById('modal-save').classList.remove('hidden');
  document.getElementById('modal-body').innerHTML = `
    <div class="form-group">
      <label>Name</label>
      <input type="text" id="profile-name" placeholder="e.g. Push/Pull/Legs" />
    </div>
    <div class="form-group">
      <label style="display:flex;align-items:center;gap:6px;font-size:0.85rem;">
        <input type="checkbox" id="custom-profile-sbd" style="width:auto;" checked onchange="toggleCustomProfileWeeksGroup()" />
        Include Squat/Bench/Deadlift tracking
      </label>
      <p class="note" style="margin-top:6px;">Keeps the original TSA program and tracks your Squat, Bench, and Deadlift 1RMs. Uncheck to start a fully empty program instead — no preset exercises, and you'll name your own weeks below.</p>
    </div>
    <div id="custom-profile-weeks-group" class="hidden">
      <p class="note" style="margin-bottom:8px;">Name your weeks (optional — leave blank to keep TSA week naming)</p>
      ${Array.from({ length: 9 }, (_, i) => `
        <div class="form-group">
          <input type="text" id="custom-week-name-${i + 1}" placeholder="Week ${i + 1}" />
        </div>
      `).join('')}
    </div>
  `;
  openModalOverlay();
}

function toggleCustomProfileWeeksGroup() {
  const checked = document.getElementById('custom-profile-sbd').checked;
  document.getElementById('custom-profile-weeks-group').classList.toggle('hidden', checked);
}

function openRenameProfileModal(profileId) {
  const p = state.profiles.find((x) => x.id === profileId);
  if (!p) return;
  openProfileNameModal('rename-profile', 'Rename Profile', p.name, profileId);
}

function openDuplicateProfileModal() {
  const current = state.profiles.find((p) => p.id === state.profileId);
  openProfileNameModal('duplicate-profile', 'Duplicate Profile', current ? current.name + ' (copy)' : '');
}

async function openShareModal(profileId) {
  const p = state.profiles.find((x) => x.id === profileId);
  if (!p) return;
  try {
    const data = await window.Firebase.loadProfileData(state.user.uid, profileId);
    beginInfoModal({
      mode: 'share-profile',
      profileId,
      shareCode: data?.shareCode || null,
      wasSharedByEmail: !!data?.viewerEmails?.length
    }, `Share "${p.name}"`);
    renderShareModalBody();
    openModalOverlay();
  } catch (e) {
    console.error('Failed to open share modal', e);
    showToast('Could not load sharing settings. Please try again.');
  }
}

function renderShareModalBody() {
  const { shareCode, wasSharedByEmail } = state.editing;
  document.getElementById('modal-body').innerHTML = `
    ${wasSharedByEmail ? '<p class="note" style="margin-bottom:12px;">This profile was shared with a coach by email. That has been replaced by link sharing: turn it on below and send your coach the new link. They no longer need to sign in.</p>' : ''}
    <label class="unlimited-toggle">
      <input type="checkbox" id="link-sharing-input" ${shareCode ? 'checked' : ''} onchange="setLinkSharingHandler(this.checked)" />
      <span>Anyone with the link can view</span>
    </label>
    <p class="note" style="margin:12px 0;">They see everything in this profile, including maxes, logs and notes, but can't change anything. No account needed. Your other profiles stay private.</p>
    <button class="btn btn-primary btn-block" onclick="copyShareLink()" ${shareCode ? '' : 'disabled'}>${IS_NATIVE ? 'Share Link' : 'Copy Link'}</button>
    <p class="note" style="margin-top:12px;">The link can be forwarded. Turning sharing off stops it working for good; turning it on again creates a new link.</p>
  `;
}

async function setLinkSharingHandler(on) {
  const editing = state.editing;
  document.getElementById('link-sharing-input').disabled = true; // until it's done; the window is redrawn then
  try {
    flushPendingSave(); // so the shared copy starts with the latest edit
    editing.shareCode = await window.Firebase.setLinkSharing(state.user.uid, editing.profileId, on);
    editing.wasSharedByEmail = false;
    const p = state.profiles.find((x) => x.id === editing.profileId);
    if (p) p.shareCode = editing.shareCode;
    if (navigator.onLine) showToast(on ? 'Sharing is on, with a new link' : 'Sharing is off. The link no longer works.');
    else showToast(`You're offline. Sharing turns ${on ? 'on' : 'off'} when you're back online.`, 4000);
    if (state.view === 'profiles') render();
  } catch (e) {
    console.error('Failed to change link sharing', e);
    showToast('Could not change sharing. Please try again.');
  }
  if (state.editing === editing) renderShareModalBody();
}

// The public website, where share links must point. Inside the Android app the page's own address is
// https://localhost/, which only exists on the phone itself.
const WEB_APP_URL = 'https://jockegrege.github.io/TSA-2.0-Calc/';

async function copyShareLink() {
  const base = IS_NATIVE ? WEB_APP_URL : `${location.origin}${location.pathname}`;
  const link = `${base}?share=${state.editing.shareCode}`;
  if (IS_NATIVE) {
    try {
      await nativePlugins().Share.share({ url: link, dialogTitle: 'Share profile link' });
    } catch (e) {
      if (!/cancel/i.test(e?.message || '')) showToast(link, 6000);
    }
    return;
  }
  navigator.clipboard.writeText(link).then(
    () => showToast('Link copied'),
    () => showToast(link, 6000)
  );
}

// Shared tail for actions that change the profile list: re-read it, toast, re-render.
// Read from the device: it already includes the change just made, even offline.
async function refreshProfilesAndToast(message) {
  state.profiles = await window.Firebase.listProfiles(state.user.uid, { preferCache: true });
  showToast(message);
  render();
}

async function createProfileHandler(name, blueprintId) {
  try {
    const uid = state.user.uid;
    let seed = {};
    if (blueprintId && blueprintId !== '__default__') {
      const bp = await window.Firebase.loadBlueprintData(uid, blueprintId);
      if (bp) {
        seed = {
          maxes: bp.maxes,
          rounding: bp.rounding,
          customExercises: bp.customExercises,
          plateSettings: bp.plateSettings,
          trackedLifts: bp.trackedLifts,
          trackSbd: bp.trackSbd !== false,
          weekTitles: bp.weekTitles || {}
        };
      }
    }
    await window.Firebase.createProfile(uid, name, seed);
    await refreshProfilesAndToast('Profile created');
  } catch (e) {
    console.error('Failed to create profile', e);
    showToast('Could not create profile. Please try again.');
  }
}

async function createCustomProfileHandler(name, includeSbd, weekTitles) {
  try {
    const uid = state.user.uid;
    let seed = {};
    if (!includeSbd) {
      const customExercises = {};
      for (let w = 1; w <= 9; w++) {
        const week = PROGRAM[String(w)];
        if (!week) continue;
        week.days.forEach((_, dayIdx) => { customExercises[`${w}-${dayIdx}`] = []; });
      }
      seed = { trackSbd: false, weekTitles, customExercises };
    }
    await window.Firebase.createProfile(uid, name, seed);
    await refreshProfilesAndToast('Profile created');
  } catch (e) {
    console.error('Failed to create custom profile', e);
    showToast('Could not create profile. Please try again.');
  }
}

// Copies the program, not the lifter's data: the copy starts without maxes, logged sets and tracked lifts (so its
// exercises aren't tagged with one either).
async function duplicateProfileHandler(name) {
  const customExercises = {};
  Object.entries(state.customExercises).forEach(([key, exercises]) => {
    customExercises[key] = exercises.map((ex) => ({ ...ex, trackedId: null }));
  });
  const seed = {
    rounding: state.rounding,
    customExercises,
    plateSettings: state.plateSettings,
    trackSbd: state.trackSbd,
    weekTitles: state.weekTitles
  };
  try {
    // The board's fields are part of the program too. They aren't kept in state.
    const saved = await window.Firebase.loadProfileData(state.user.uid, state.profileId);
    for (const field of ['links', 'machines', 'earning', 'jumps', 'boardLayout']) if (saved?.[field]) seed[field] = saved[field];
    await window.Firebase.createProfile(state.user.uid, name, seed);
    await refreshProfilesAndToast('Profile duplicated');
  } catch (e) {
    console.error('Failed to duplicate profile', e);
    showToast('Could not duplicate profile. Please try again.');
  }
}

async function exportProfileHandler(profileId) {
  const p = state.profiles.find((x) => x.id === profileId);
  if (!p) return;

  let result;
  let transfer;
  let certain;
  try {
    const { uid } = state.user;
    transfer = await import('./transfer.js');
    flushPendingSave(); // so the file has the latest edit
    const [saved, account] = await Promise.all([window.Firebase.loadProfileData(uid, profileId), window.Firebase.loadLibrary(uid)]);
    if (!saved) {
      showToast('Could not load that profile');
      return;
    }
    ({ certain } = account);
    result = transfer.buildExport({ ...defaultProfileData(), ...saved }, p.name, account, PROGRAM, new Date().toISOString());
  } catch (e) {
    console.error('Export failed', e);
    alert('Export failed, so no file was made. Please try again.');
    return;
  }
  // Deleted, or not on this device yet. Never a file that only looks complete.
  if (result.missing.length && !confirm(missingText(result.missing, certain))) return;

  const json = JSON.stringify(result.file, null, 2);
  const safeName = p.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'profile';
  const filename = `anvil-${safeName}-${new Date().toISOString().slice(0, 10)}.json`;

  const { schemes, machines } = result.file.library;
  const included = transfer.countText({ schemes: schemes.length, machines: machines.length });
  const message = `Profile exported${included ? `, with ${included}` : ''}`;

  if (IS_NATIVE) {
    // Browser-style downloads don't work in the Android app: write the file to the app's cache and open the
    // share sheet, where it can be saved to Files/Drive or sent anywhere.
    try {
      const { Filesystem, Share } = nativePlugins();
      const { uri } = await Filesystem.writeFile({ path: filename, data: json, directory: 'CACHE', encoding: 'utf8' });
      await Share.share({ title: filename, files: [uri], dialogTitle: 'Export profile' });
      showToast(message);
    } catch (e) {
      // Closing the share sheet without choosing a target also lands here; that isn't an error worth showing.
      if (!/cancel/i.test(e?.message || '')) alert('Export failed: ' + (e?.message || e));
    }
    return;
  }

  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showToast(message);
}

// missing: see lost() in transfer.js. certain: false if they may only not be on this device.
function missingText(missing, certain) {
  const names = missing.map(({ exercise, kind }) => `• ${exercise}: its ${kind === 'progression' ? 'saved progression' : kind}`).join('\n');
  if (!certain) return `Anvil can't reach your account right now, and these aren't on this device:\n\n${names}\n\nTo include them, cancel, connect to the internet and export again. Export without them?`;
  const effects = [
    missing.some((m) => m.kind === 'progression') && "Without it, an exercise uses the progression Anvil makes from this profile's workouts. It does that already, and will after an import.",
    missing.some((m) => m.kind === 'machine') && 'Logged sets on a deleted machine are kept.'
  ].filter(Boolean).join(' ');
  return `These have been deleted, so they can't be in the file:\n\n${names}\n\n${effects} Everything else is included.\n\nExport?`;
}

function importProfileHandler() {
  const input = document.getElementById('import-profile-input');
  input.value = '';
  input.click();
}

function handleImportFileSelected(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    let parsed;
    try {
      parsed = JSON.parse(reader.result);
    } catch (err) {
      alert('That file is not valid JSON. Please choose an Anvil profile export file.');
      return;
    }
    importParsedProfile(parsed);
  };
  reader.onerror = () => {
    alert('Could not read that file. Please try again.');
  };
  reader.readAsText(file);
}

async function importParsedProfile(parsed) {
  const looksValid = parsed && typeof parsed === 'object' && !Array.isArray(parsed) &&
    ('maxes' in parsed) && ('logs' in parsed) && ('plateSettings' in parsed);
  if (!looksValid) {
    alert('That file does not look like an Anvil profile export.');
    return;
  }

  const defaults = defaultProfileData();
  const seed = {
    maxes: parsed.maxes || defaults.maxes,
    rounding: typeof parsed.rounding === 'number' ? parsed.rounding : defaults.rounding,
    customExercises: parsed.customExercises || {},
    e1rms: parsed.e1rms || {},
    jumps: parsed.jumps || {},
    earning: cleanEarning(parsed.earning),
    logs: parsed.logs || {},
    plateSettings: parsed.plateSettings || defaults.plateSettings,
    trackedLifts: parsed.trackedLifts || {},
    trackSbd: parsed.trackSbd !== false,
    weekTitles: parsed.weekTitles || {}
  };

  let name = (typeof parsed.name === 'string' && parsed.name.trim())
    ? parsed.name.trim() + ' (Imported)'
    : 'Imported Profile';
  const existingNames = new Set(state.profiles.map((p) => p.name));
  if (existingNames.has(name)) {
    let n = 2;
    while (existingNames.has(`${name} (${n})`)) n++;
    name = `${name} (${n})`;
  }

  let transfer;
  let plan;
  try {
    const { uid } = state.user;
    transfer = await import('./transfer.js');
    if (transfer.isFromNewerApp(parsed)) {
      alert('That file was made by a newer version of Anvil. Update this one first, then import it.');
      return;
    }
    // Files from before 1.8.1 have nothing for the library, so they don't need to know what's in it.
    const account = parsed.library ? await window.Firebase.loadLibrary(uid) : { schemes: [], machines: [], exercises: {}, colors: {}, certain: true };
    if (state.user?.uid !== uid) return;
    plan = transfer.planImport(parsed, account, PROGRAM, () => crypto.randomUUID());
  } catch (err) {
    console.error('Import failed', err);
    alert('Import failed, and nothing was changed. Please try again.');
    return;
  }

  const save = async () => {
    try {
      await window.Firebase.importProfile(state.user.uid, name, { ...seed, ...plan.profile }, plan.library);
      await refreshProfilesAndToast(`Imported as "${name}"`);
    } catch (err) {
      console.error('Import failed', err);
      alert('Import failed. Please try again.');
    }
  };
  if (!parsed.library) return save();
  beginInfoModal({ mode: 'import' }, 'Import profile?');
  document.getElementById('modal-body').innerHTML = importPreviewHtml(name, plan.report, transfer.countText);
  document.getElementById('confirm-import').onclick = () => { closeModal(); save(); };
  openModalOverlay();
}

function importPreviewHtml(name, { added, same, copied, broken, left }, countText) {
  const part = (title, { schemes, machines }, note = '') => {
    if (!schemes.length && !machines.length) return '';
    const items = [...schemes.map((s) => [s, 'Progression']), ...machines.map((m) => [m || 'Machine without a name', 'Machine'])];
    return `<h2>${title}: ${countText({ schemes: schemes.length, machines: machines.length })}</h2>${note && `<p class="note">${note}</p>`}
      <ul>${items.map(([item, kind]) => `<li>${escapeHtml(item)} <span class="note">${kind}</span></li>`).join('')}</ul>`;
  };
  return `<p>Adds a new profile, <strong>${escapeHtml(name)}</strong>. Nothing you already have is changed.</p>
    <div class="import-preview">
      ${part('New', added)}
      ${part('Added as a copy', copied, "Yours has changed since this file was made. Yours stays as it is, and the new profile uses the file's version.")}
      ${part('Already in your account', same)}
      ${broken.length ? `<h2>Not in the file</h2><p class="note">Deleted before the file was made, or left out of it. These exercises use the progression Anvil makes from the profile's workouts, and their logged sets are kept.</p>
        <ul>${broken.map(({ exercise, kind }) => `<li>${escapeHtml(exercise)} <span class="note">${kind === 'machine' ? 'Machine' : 'Progression'}</span></li>`).join('')}</ul>` : ''}
      ${left ? "<p class=\"note\">Anvil can't reach your account right now, so left/right choices and notes for exercises aren't imported. Connect to the internet first to include them.</p>" : ''}
    </div>
    <button id="confirm-import" class="btn btn-primary btn-block mt-4">Import</button>`;
}

async function resetProfileHandler(profileId) {
  const p = state.profiles.find((x) => x.id === profileId);
  if (!p) return;
  if (!confirm(`Reset "${p.name}" to default? This clears its maxes, logs, and custom exercises. This cannot be undone.`)) return;

  try {
    const uid = state.user.uid;
    const defaults = defaultProfileData();
    discardPendingSave(profileId);
    await window.Firebase.saveProfileData(uid, profileId, defaults, { waitForServer: false });

    if (profileId === state.profileId) {
      applyProfileData(defaults);
    }
    showToast('Profile reset to default');
    render();
  } catch (e) {
    console.error('Failed to reset profile', e);
    showToast('Could not reset profile. Please try again.');
  }
}

function openSaveBlueprintModal(profileId) {
  openProfileNameModal('save-blueprint', 'Save as Blueprint', '', profileId);
}

async function saveBlueprintHandler(profileId, name) {
  try {
    const uid = state.user.uid;
    let source;
    if (profileId === state.profileId) {
      source = {
        maxes: state.maxes,
        rounding: state.rounding,
        customExercises: state.customExercises,
        plateSettings: state.plateSettings,
        trackedLifts: state.trackedLifts,
        trackSbd: state.trackSbd,
        weekTitles: state.weekTitles
      };
    } else {
      const remote = await window.Firebase.loadProfileData(uid, profileId);
      if (!remote) {
        showToast('Could not load that profile');
        return;
      }
      source = {
        maxes: remote.maxes,
        rounding: remote.rounding,
        customExercises: remote.customExercises,
        plateSettings: remote.plateSettings,
        trackedLifts: remote.trackedLifts,
        trackSbd: remote.trackSbd,
        weekTitles: remote.weekTitles
      };
    }
    await window.Firebase.createBlueprint(uid, name, source);
    showToast(`Saved blueprint "${name}"`);
    render();
  } catch (e) {
    console.error('Failed to save blueprint', e);
    showToast('Could not save blueprint. Please try again.');
  }
}

async function openResetToBlueprintModal(profileId) {
  const p = state.profiles.find((x) => x.id === profileId);
  if (!p) return;
  try {
    const blueprints = await window.Firebase.listBlueprints(state.user.uid);
    beginInfoModal({ mode: 'reset-to-blueprint', profileId, blueprints }, `Reset "${p.name}" to Blueprint`);
    document.getElementById('modal-body').innerHTML = `
      <p class="note" style="margin-bottom:12px;">Choose a blueprint to reset this profile to. This clears its current maxes, logs, and custom exercises. This cannot be undone.</p>
      <div class="plate-list">
        ${blueprints.length === 0 ? '<p class="note">No blueprints yet — save one via "Save as Blueprint" first.</p>' : blueprints.map((b) => `
          <div class="plate-list-row" onclick="pickResetBlueprint('${b.id}')">
            <span>${escapeHtml(b.name)}</span>
          </div>
        `).join('')}
      </div>
    `;
    openModalOverlay();
  } catch (e) {
    console.error('Failed to load blueprints', e);
    showToast('Could not load blueprints. Please try again.');
  }
}

function pickResetBlueprint(blueprintId) {
  const { profileId, blueprints } = state.editing;
  const bp = blueprints.find((b) => b.id === blueprintId);
  closeModal();
  resetToBlueprintHandler(profileId, blueprintId, bp ? bp.name : 'blueprint');
}

async function resetToBlueprintHandler(profileId, blueprintId, blueprintName) {
  const p = state.profiles.find((x) => x.id === profileId);
  if (!confirm(`Reset "${p ? p.name : 'this profile'}" to blueprint "${blueprintName}"? This clears its current maxes, logs, and custom exercises. This cannot be undone.`)) return;

  try {
    const uid = state.user.uid;
    const bp = await window.Firebase.loadBlueprintData(uid, blueprintId);
    if (!bp) {
      showToast('Could not load that blueprint');
      return;
    }
    const seed = {
      maxes: bp.maxes,
      rounding: bp.rounding,
      customExercises: bp.customExercises,
      plateSettings: bp.plateSettings,
      trackedLifts: bp.trackedLifts,
      trackSbd: bp.trackSbd !== false,
      weekTitles: bp.weekTitles || {},
      logs: {}
    };
    discardPendingSave(profileId);
    await window.Firebase.saveProfileData(uid, profileId, seed, { waitForServer: false });

    if (profileId === state.profileId) {
      applyProfileData(seed);
    }
    showToast(`Reset to blueprint "${blueprintName}"`);
    render();
  } catch (e) {
    console.error('Failed to reset to blueprint', e);
    showToast('Could not reset profile. Please try again.');
  }
}

async function openManageBlueprintsModal({ preferCache = false } = {}) {
  try {
    const blueprints = await window.Firebase.listBlueprints(state.user.uid, { preferCache });
    beginInfoModal({ mode: 'manage-blueprints', blueprints }, 'Manage Blueprints');
    renderManageBlueprintsModalBody();
    openModalOverlay();
  } catch (e) {
    console.error('Failed to load blueprints', e);
    showToast('Could not load blueprints. Please try again.');
  }
}

function renderManageBlueprintsModalBody() {
  const { blueprints } = state.editing;
  document.getElementById('modal-body').innerHTML = `
    <div class="plate-list">
      ${blueprints.length === 0 ? '<p class="note">No blueprints yet — save one from a profile\'s ⋮ menu first.</p>' : blueprints.map((b) => `
        <div class="plate-list-row">
          <span>${escapeHtml(b.name)}</span>
          <button class="btn-icon" style="width:28px;height:28px;flex:none;" onclick="openRenameBlueprintModal('${b.id}')" title="Rename">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="btn-icon" style="width:28px;height:28px;flex:none;" onclick="deleteBlueprintHandler('${b.id}')" title="Delete">&times;</button>
        </div>
      `).join('')}
    </div>
  `;
}

function openRenameBlueprintModal(blueprintId) {
  const { blueprints } = state.editing;
  const b = blueprints.find((x) => x.id === blueprintId);
  if (!b) return;
  openProfileNameModal('rename-blueprint', 'Rename Blueprint', b.name, blueprintId);
}

async function renameBlueprintHandler(blueprintId, name) {
  try {
    await window.Firebase.renameBlueprint(state.user.uid, blueprintId, name);
    showToast('Blueprint renamed');
    await openManageBlueprintsModal({ preferCache: true });
  } catch (e) {
    console.error('Failed to rename blueprint', e);
    showToast('Could not rename blueprint. Please try again.');
  }
}

async function deleteBlueprintHandler(blueprintId) {
  const { blueprints } = state.editing;
  const b = blueprints.find((x) => x.id === blueprintId);
  if (!confirm(`Delete blueprint "${b ? b.name : 'this blueprint'}"? This cannot be undone. Profiles already created from it are not affected.`)) return;
  try {
    await window.Firebase.deleteBlueprint(state.user.uid, blueprintId);
    showToast('Blueprint deleted');
    await openManageBlueprintsModal({ preferCache: true });
  } catch (e) {
    console.error('Failed to delete blueprint', e);
    showToast('Could not delete blueprint. Please try again.');
  }
}

async function renameProfileHandler(profileId, name) {
  try {
    await window.Firebase.renameProfile(state.user.uid, profileId, name);
    await refreshProfilesAndToast('Profile renamed');
  } catch (e) {
    console.error('Failed to rename profile', e);
    showToast('Could not rename profile. Please try again.');
  }
}

async function deleteProfileHandler(profileId) {
  if (state.profiles.length <= 1) {
    showToast("Can't delete your only profile");
    return;
  }
  const p = state.profiles.find((x) => x.id === profileId);
  if (!confirm(`Delete "${p ? p.name : 'this profile'}"? This cannot be undone.`)) return;
  try {
    const uid = state.user.uid;
    discardPendingSave(profileId); // saving it afterwards would bring the profile back
    await window.Firebase.deleteProfile(uid, profileId);
    state.profiles = await window.Firebase.listProfiles(uid, { preferCache: true });
    if (state.profileId === profileId) {
      await switchProfile(state.profiles[0].id);
    } else {
      render();
    }
    showToast('Profile deleted');
  } catch (e) {
    console.error('Failed to delete profile', e);
    showToast('Could not delete profile. Please try again.');
  }
}

// ========== LOGGING ==========
function sanitizeNonNegativeDecimal(value) {
  if (value == null || value === '') return '';
  const num = parseFloat(String(value).replace(',', '.').replace(/[^0-9.\-]/g, ''));
  if (isNaN(num)) return '';
  return String(Math.max(0, num));
}

function sanitizeNonNegativeInt(value) {
  if (value == null || value === '') return '';
  const num = parseFloat(String(value).replace(/[^0-9.\-]/g, ''));
  if (isNaN(num)) return '';
  return String(Math.max(0, Math.trunc(num)));
}

function sanitizeRPEValue(value) {
  if (value == null || value === '') return '';
  const num = parseFloat(String(value).replace(',', '.').replace(/[^0-9.\-]/g, ''));
  if (isNaN(num)) return '';
  return String(Math.min(10, Math.max(1, num)));
}

function fillHoldAndRpe(entry, grey) {
  for (const field of ['hold', 'rpe']) if (!entry[field] && grey[field]) entry[field] = grey[field];
}

// set: which one, counted from 0.
function saveLog(week, dayIdx, exIdx, field, value, set = 0) {
  let sanitized;
  if (field === 'weightUsed') sanitized = sanitizeNonNegativeDecimal(value);
  else if (['repsDone', 'right', 'hold'].includes(field)) sanitized = sanitizeNonNegativeInt(value);
  else if (field === 'rpe') sanitized = sanitizeRPEValue(value);
  else sanitized = value;

  const key = getLogKey(week, dayIdx, exIdx);
  const exercises = getExercises(week, dayIdx);
  let entry = { ...entryAt(key, set) };
  if (field === 'weightUsed') {
    const { machine, realKg: __, plates, ...others } = entry;
    // Plates belong to the machine they were put on.
    const same = (machine ?? null) === machineIdOf(exercises[exIdx]);
    entry = { ...others, ...weightOnMachine(exercises[exIdx], sanitized, same ? plates : []) };
  } else {
    entry[field] = sanitized;
  }
  // The reps say that the set is done, and then what's in grey is taken over, as with the tick. Not again after that, so a field
  // can be emptied.
  if (field === 'repsDone' || field === 'right') {
    const wasDone = entry.done;
    entry.done = !!entry.repsDone && (!isEachSide(exercises[exIdx]) || !!entry.right);
    const grey = greyFor(week, dayIdx, exIdx, set);
    if (entry.done && !entry.weightUsed && grey.weightUsed) Object.assign(entry, weightOnMachine(exercises[exIdx], grey.weightUsed, grey.plates));
    if (entry.done && !wasDone) fillHoldAndRpe(entry, grey);
  }
  putEntry(key, set, entry);
  return sanitized;
}

// What's logged for an exercise, set by set. key: getLogKey().
function loggedSets(key) {
  const [week, dayIdx, exIdx] = key.split('-').map(Number);
  const ex = getExercises(week, dayIdx)[exIdx];
  return setsFrom(state.logs[key], plannedSets(ex), isEachSide(ex), setStrength);
}

const setStrength = (s) => estimate1RM(loggedRealKg(s), setReps(s), s.rpe);

// An older log says what every planned set was, so it's written out before the plan changes.
function writeOutSets(key) {
  if (isOneLine(state.logs[key])) putEntry(key, 0, loggedSets(key)[0]);
}

const entryAt = (key, set) => loggedSets(key)[set] || {};

// What the person already answered, which stays when a set changes.
const keptOf = ({ keptAt, keptLift } = {}) => ({ ...(keptAt ? { keptAt } : {}), ...(keptLift ? { keptLift } : {}) });

function setKept(key, kept) {
  if (!state.logs[key]) return;
  const { keptAt, keptLift, ...log } = state.logs[key];
  state.logs[key] = { ...log, ...keptOf(kept) };
  saveState();
}

function putEntry(key, set, entry) {
  const log = withSet({ sets: loggedSets(key) }, set, entry, setStrength);
  if (log) state.logs[key] = { ...log, ...keptOf(state.logs[key]) };
  else delete state.logs[key];
  saveState();
}

// ========== SETS ON THE CARD ==========
const activeSets = {}; // log key -> the set being filled in, whose machine and plates show below the sets
const shownRows = {}; // log key -> how many rows the card shows, when that's more than planned

function shownSet(key) {
  return activeSets[key] ?? Math.max(0, loggedSets(key).findLastIndex((s) => s.weightUsed));
}

// Without a number of sets there's one row to start with, and the next one comes when that's done.
const plannedRows = (week, dayIdx, exIdx) => plannedSets(getExercises(week, dayIdx)[exIdx]).sets ?? 1;

// For the logs whose key starts like this: the cards are drawn as if they're opened for the first time.
function forgetRows(prefix = '') {
  [activeSets, shownRows].forEach((of) => Object.keys(of).filter((key) => key.startsWith(prefix)).forEach((key) => { delete of[key]; }));
}

// Every set is done, but the total for the day isn't reached yet.
function needsNextSet(week, dayIdx, exIdx) {
  const { total } = plannedSets(getExercises(week, dayIdx)[exIdx]);
  const sets = loggedSets(getLogKey(week, dayIdx, exIdx));
  return !!total && !state.readOnly && sets.length > 0 && sets.every((s) => s.done) && repsSoFar(sets) < total;
}

function rowCount(week, dayIdx, exIdx) {
  const key = getLogKey(week, dayIdx, exIdx);
  const logged = loggedSets(key).length;
  return Math.max(plannedRows(week, dayIdx, exIdx), logged, shownRows[key] ?? (needsNextSet(week, dayIdx, exIdx) ? logged + 1 : 0));
}

// The target as it's set on the machine or bar, and the planned reps, hold and RPE.
function greyFor(week, dayIdx, exIdx, set) {
  const exercises = getExercises(week, dayIdx);
  const ex = exercises[exIdx];
  const plan = plannedSets(ex);
  const load = ex.type === 'percentage' && ex.percent != null && ex.lift ? calcLoad(ex.percent, ex.lift) : null;
  const real = load ?? ex.targetKg ?? topLifted(week, dayIdx, exIdx)?.kg ?? suggestedWeight(exercises, exIdx);
  const last = lastHolds(week, dayIdx, exIdx); // the hold is then a number to beat, not the goal
  const machine = machineOf(ex);
  const found = machine && real != null ? machineMath.settingFor(machine, Number(real)) : null;
  const weight = machine ? found?.setting : real;
  const sets = loggedSets(getLogKey(week, dayIdx, exIdx));
  const grey = greySet(sets, set, {
    weightUsed: weight == null ? '' : String(weight), plates: found?.plates,
    repsDone: plan.reps, right: plan.reps, hold: last ? last.holds[set] ?? last.holds.at(-1) ?? '' : plan.hold, rpe: ex.type === 'rpe' && ex.rpe != null ? String(ex.rpe) : ''
  });
  // The weight in grey comes from the last set before with one. Lifted on another machine, it's shown in this one's numbers.
  const from = sets.slice(0, set).findLast((s) => s.weightUsed);
  const now = from?.machine && from.machine !== machineIdOf(ex) ? weightNow(ex, from) : null;
  if (now) Object.assign(grey, now);
  if (plan.total) {
    grey.repsDone = grey.right = shareOfTotal(plan.total, sets, rowCount(week, dayIdx, exIdx), set);
  }
  const left = sets[set]?.repsDone;
  return left ? { ...grey, right: left } : grey; // the right arm matches the left
}

const TICK_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const platesTag = (plates) => (plates?.length ? `+${escapeHtml(plates.join(' +'))}` : '');

function setFields(ex, sets) {
  const reps = isEachSide(ex) || sets.some((s) => s.right) ? [['repsDone', 'Left', 'numeric'], ['right', 'Right', 'numeric']] : [['repsDone', 'Reps', 'numeric']];
  const hold = plannedSets(ex).hold || sets.some((s) => s.hold) ? [['hold', 'Hold, s', 'numeric']] : [];
  return [['weightUsed', 'Weight', 'decimal'], ...reps, ...hold, ['rpe', 'RPE', 'decimal']];
}

function setsHtml(week, dayIdx, exIdx, exercises) {
  const key = getLogKey(week, dayIdx, exIdx);
  const fields = setFields(exercises[exIdx], loggedSets(key));
  const count = rowCount(week, dayIdx, exIdx);
  if (plannedSets(exercises[exIdx]).total) shownRows[key] = count; // from now on only a set that's done, or the buttons, change it
  const rows = Array.from({ length: count }, (_, i) => setRowHtml(week, dayIdx, exIdx, i, fields));
  return `<div class="log-sets" id="sets-${key}" data-at="${key}" style="--fields:${fields.length}">
      <div class="set-row set-head"><span>Set</span>${fields.map(([, label]) => `<span>${label}</span>`).join('')}<span></span></div>${rows.join('')}</div>`;
}

function setRowHtml(week, dayIdx, exIdx, set, fields) {
  const entry = entryAt(getLogKey(week, dayIdx, exIdx), set);
  const grey = state.readOnly ? {} : greyFor(week, dayIdx, exIdx, set);
  const name = `Set ${set + 1}`;
  const cells = fields.map(([field, label, mode]) => {
    const color = field === 'rpe' ? rpeColorClass(entry.rpe) : '';
    const value = escapeHtml(entry[field] || '');
    const plates = field === 'weightUsed' ? `<small>${platesTag(entry.weightUsed ? platesOf(entry) : grey.plates)}</small>` : '';
    return state.readOnly ? `<div><p class="log-readonly-value ${color}">${value || '—'}</p>${plates}</div>`
      : `<div><input type="text" inputmode="${mode}" data-field="${field}" class="${color}" value="${value}" placeholder="${escapeHtml(grey[field] || '—')}" aria-label="${name}, ${label}" autocomplete="off"
          onfocus="setFocused(this)" oninput="setTyped(this)" onchange="setChanged(this)" />${plates}</div>`;
  });
  const tick = state.readOnly ? '<span></span>' : `<button class="set-tick" aria-pressed="${!!entry.done}" aria-label="${name} done" onpointerdown="this.was = this.ariaPressed" onkeydown="this.was = null" onclick="tickSet(this)">${TICK_ICON}</button>`;
  return `<div class="set-row ${entry.done ? 'is-done' : ''}" data-set="${set}"><span class="set-number">${set + 1}</span>${cells.join('')}${tick}</div>`;
}

// "14 of 20 reps", for an exercise with a total for the day.
function totalText(week, dayIdx, exIdx) {
  const { total } = plannedSets(getExercises(week, dayIdx)[exIdx]);
  const sets = loggedSets(getLogKey(week, dayIdx, exIdx));
  return total && sets.length ? `${repsSoFar(sets)} of ${total} reps` : '';
}

function setButtonsHtml(week, dayIdx, exIdx, ex) {
  const total = `<span data-total>${totalText(week, dayIdx, exIdx)}</span>`;
  if (state.readOnly) return `<div class="set-buttons">${total}</div>`;
  const at = `${week},${dayIdx},${exIdx}`;
  const more = rowCount(week, dayIdx, exIdx) > plannedRows(week, dayIdx, exIdx);
  return `<div class="set-buttons"><button onclick="addSet(${at})">+ Set</button>${more ? `<button onclick="removeSet(${at})">Remove last set</button>` : ''}${total}</div>`;
}

// Where a field or button on the card belongs: [week, dayIdx, exIdx, set].
function placeOfSet(el) {
  const row = el.closest('.set-row');
  return [...row.parentElement.dataset.at.split('-').map(Number), Number(row.dataset.set)];
}

function setFocused(input) {
  const [week, dayIdx, exIdx, set] = placeOfSet(input);
  activeSets[getLogKey(week, dayIdx, exIdx)] = set;
  showLoggedMachine(week, dayIdx, exIdx);
}

function setTyped(input) {
  const [week, dayIdx, exIdx] = placeOfSet(input);
  if (input.dataset.field === 'rpe') input.className = rpeColorClass(input.value);
  if (input.dataset.field === 'weightUsed') showLoggedMachine(week, dayIdx, exIdx, input.value);
}

function setChanged(input) {
  const [week, dayIdx, exIdx, set] = placeOfSet(input);
  input.value = saveLog(week, dayIdx, exIdx, input.dataset.field, input.value, set);
  refreshSets(week, dayIdx, exIdx);
  if (['repsDone', 'right'].includes(input.dataset.field)) showNextSet(week, dayIdx, exIdx);
}

// Takes over what's in grey. Again: the set isn't done after all, and what was filled in stays.
// What counts is how the tick looked when the tap began: leaving the reps field can mark the set done just before the click.
function tickSet(button) {
  const [week, dayIdx, exIdx, set] = placeOfSet(button);
  const key = getLogKey(week, dayIdx, exIdx);
  const entry = { ...entryAt(key, set) };
  entry.done = button.was ? button.was !== 'true' : !entry.done;
  button.was = null;
  if (entry.done) {
    const grey = greyFor(week, dayIdx, exIdx, set);
    if (!entry.weightUsed && grey.weightUsed) Object.assign(entry, weightOnMachine(getExercises(week, dayIdx)[exIdx], grey.weightUsed, grey.plates));
    entry.repsDone ||= grey.repsDone;
    if (isEachSide(getExercises(week, dayIdx)[exIdx])) entry.right ||= grey.right || entry.repsDone;
    fillHoldAndRpe(entry, grey);
  }
  if (entry.done && !entry.repsDone && plannedSets(getExercises(week, dayIdx)[exIdx]).total) { // the total is reached, so there's nothing to suggest
    button.closest('.set-row').querySelector('[data-field="repsDone"]').focus();
    return;
  }
  putEntry(key, set, entry);
  activeSets[key] = set;
  refreshSets(week, dayIdx, exIdx);
  showNextSet(week, dayIdx, exIdx);
}

// The next row towards a total, with what's left in grey. A moment later, so that nothing moves under a tap that's still going on.
let nextSetTimer = null;
function showNextSet(week, dayIdx, exIdx) {
  clearTimeout(nextSetTimer);
  nextSetTimer = setTimeout(() => {
    const key = getLogKey(week, dayIdx, exIdx);
    const list = document.getElementById(`sets-${key}`);
    const set = loggedSets(key).length;
    if (!list || !needsNextSet(week, dayIdx, exIdx) || rowCount(week, dayIdx, exIdx) > set) return;
    const ex = getExercises(week, dayIdx)[exIdx];
    shownRows[key] = set + 1;
    list.insertAdjacentHTML('beforeend', setRowHtml(week, dayIdx, exIdx, set, setFields(ex, loggedSets(key))));
    list.parentElement.querySelector('.set-buttons').outerHTML = setButtonsHtml(week, dayIdx, exIdx, ex);
  }, 250);
}

// Puts what's logged on the card without drawing it again, so a field keeps its focus and a tap isn't lost.
function refreshSets(week, dayIdx, exIdx) {
  drawSets(week, dayIdx, exIdx);
  // The back-offs go by what the top set was.
  const exercises = getExercises(week, dayIdx);
  exercises.forEach((ex, i) => { if (i > exIdx && percentOfTop(ex) != null && exerciseName(ex.name) === exerciseName(exercises[exIdx].name)) drawSets(week, dayIdx, i); });
  editedCards.add(raisedKey(getLogKey(week, dayIdx, exIdx)));
  showEarnedSoon(week, dayIdx);
}

function drawSets(week, dayIdx, exIdx) {
  const key = getLogKey(week, dayIdx, exIdx);
  document.getElementById(`target-${key}`).innerHTML = targetHtml(getExercises(week, dayIdx), exIdx, week, dayIdx);
  const list = document.getElementById(`sets-${key}`);
  const rows = list.querySelectorAll('[data-set]').length;
  if (rows > plannedRows(week, dayIdx, exIdx)) shownRows[key] = rows; // a row that's emptied stays until it's removed
  list.parentElement.querySelector('[data-total]').textContent = totalText(week, dayIdx, exIdx);
  list.querySelectorAll('[data-set]').forEach((row) => {
    const set = Number(row.dataset.set);
    const entry = entryAt(key, set);
    const grey = greyFor(week, dayIdx, exIdx, set);
    row.classList.toggle('is-done', !!entry.done);
    row.querySelector('.set-tick')?.setAttribute('aria-pressed', !!entry.done);
    row.querySelectorAll('input').forEach((input) => {
      const { field } = input.dataset;
      input.value = entry[field] || '';
      input.placeholder = grey[field] || '—';
      if (field === 'rpe') input.className = rpeColorClass(entry.rpe);
      if (field === 'weightUsed') input.nextElementSibling.textContent = platesTag(entry.weightUsed ? platesOf(entry) : grey.plates);
    });
  });
  showLoggedMachine(week, dayIdx, exIdx);
}

function addSet(week, dayIdx, exIdx) {
  shownRows[getLogKey(week, dayIdx, exIdx)] = rowCount(week, dayIdx, exIdx) + 1;
  render();
}

function removeSet(week, dayIdx, exIdx) {
  clearTimeout(nextSetTimer);
  const key = getLogKey(week, dayIdx, exIdx);
  const last = rowCount(week, dayIdx, exIdx) - 1;
  if (loggedSets(key).length > last) putEntry(key, last, {});
  delete activeSets[key];
  shownRows[key] = last;
  render();
}

// ========== EARNING MORE WEIGHT ==========
let progressions = null; // { uid, earned, library, schemes }: earned.js, library.js and the person's own progressions, once loaded. Until then the cards suggest nothing
const lastRaise = {}; // profile and log key -> { weeks, changes: [{ key, kg, from }], raised }, to undo a weight taken over since the app was opened

async function loadProgressions() {
  const { user } = state;
  if (!user || state.readOnly) return;
  try {
    const [earned, library, schemes] = await Promise.all([import('./earned.js'), import('./library.js'), window.Firebase.listSchemes(user.uid)]);
    if (state.user?.uid !== user.uid) return;
    progressions = { uid: user.uid, earned, library, schemes };
    if (state.view !== 'day') return;
    const { currentWeek: week, currentDayIdx: dayIdx } = state;
    getExercises(week, dayIdx).forEach((ex, exIdx) => { if (lastHolds(week, dayIdx, exIdx)) drawSets(week, dayIdx, exIdx); });
    showEarned(week, dayIdx);
  } catch (e) {
    console.warn('Could not load the progressions', e);
  }
}

const editedCards = new Set(); // as in lastRaise: the cards that were logged on since the app was opened
const raisedKey = (key) => `${state.profileId} ${key}`;

// The person's own progression that an exercise follows, or null.
function ownProgression(ex) {
  if (state.readOnly || progressions?.uid !== state.user?.uid) return null;
  const id = progressions.library.exerciseIdOf(exerciseName(ex.name), PROGRAM);
  return progressions.schemes.find((s) => s.id === state.links[id]?.schemeId) ?? null;
}

// For an exercise that progresses on hold time: { goal, holds }, the seconds to work up to and those of the last time at this weight.
function lastHolds(week, dayIdx, exIdx) {
  if (!progressions?.schemes.some((s) => s.method === 'time')) return null; // quick, as it's asked for every set
  const exercises = getExercises(week, dayIdx);
  const ex = exercises[exIdx];
  if (!plannedSets(ex).hold || ownProgression(ex)?.method !== 'time') return null;
  const same = (w) => (PROGRAM[w]?.days ?? []).flatMap((_, d) => getExercises(w, d).map((line, i) => ({ line, week: w, at: [w, d, i] })).filter(({ line }) => line.name === ex.name));
  const all = [1, 2, 3, 4, 5, 6, 7, 8].flatMap(same);
  const goal = progressions.earned.holdGoal(all.map((m) => m.line));
  const sets = all.filter((m) => m.week < week || (m.week === week && m.at[1] < dayIdx)).map((m) => loggedSets(m.at.join('-')).filter((s) => s.done && s.hold)).findLast((s) => s.length);
  const machine = machineOf(ex);
  const asked = ex.targetKg ?? suggestedWeight(exercises, exIdx);
  const planned = machine && asked != null ? machineMath.settingFor(machine, Number(asked))?.kg : asked;
  // More weight than last time: the hold starts over.
  const heavier = sets && planned != null && Number(planned) > Number(loggedRealKg(sets[0])) + 0.5;
  return { goal, holds: heavier || !sets ? [] : sets.map((s) => s.hold) };
}

function earnedOn(week, dayIdx, exIdx) {
  const choice = state.earning[exerciseName(getExercises(week, dayIdx)[exIdx].name)];
  return choice?.on ? workOut('earnedWeight', [week, dayIdx, exIdx], { step: choice.step, raised: choice.raised, whole: choice.whole }) : null;
}

// What the RPE of the first set says about the coming weeks, for exercises with an e1RM. Or what all sets say, for any exercise the
// person chose that for.
function askLift(week, dayIdx, exIdx) {
  const ex = getExercises(week, dayIdx)[exIdx];
  const { on = false, step = null, raised = {}, whole = false } = state.earning[exerciseName(ex.name)] || {};
  if (!whole && !e1rmOf(ex)) return null;
  return workOut(whole ? 'weightsFromSets' : 'weightsFromLift', [week, dayIdx, exIdx], { step, part: (reps, rpe) => RPE_CHART[String(rpe)]?.[reps - 1], raised, earns: on });
}

function fromLift(week, dayIdx, exIdx) {
  const lift = askLift(week, dayIdx, exIdx);
  return lift?.later ? null : lift;
}

// Only right after logging, not on every older week that's opened.
const laterHtml = (key, text, week) => (editedCards.has(raisedKey(key)) ? `<p class="note">${text}, but week ${week} is logged already. What's next shows there.</p>` : '');

function workOut(what, at, more) {
  if (state.readOnly || !machineMath || !state.machineList || progressions?.uid !== state.user?.uid) return null;
  const [week, dayIdx, exIdx] = at;
  const ex = getExercises(week, dayIdx)[exIdx];
  try {
    return progressions.earned[what]({
      profile: state, program: PROGRAM, schemes: progressions.schemes, at,
      sets: (of) => loggedSets(of.join('-')), real: loggedRealKg, machine: machineOf(ex), jump: jumpOf(ex), rounding: roundingOf(ex),
      suggested: ([w, d, i]) => suggestedWeight(getExercises(w, d), i), ...more
    });
  } catch (e) {
    console.warn('Could not work out what was earned', e); // the card works without it
    return null;
  }
}

// "week 2", "weeks 2 and 3", "weeks 2–4 and 6–8"
function weekList(weeks) {
  const runs = [];
  weeks.forEach((w) => { if (runs.at(-1)?.at(-1) === w - 1) runs.at(-1).push(w); else runs.push([w]); });
  const parts = runs.flatMap((run) => (run.length > 2 ? [`${run[0]}–${run.at(-1)}`] : run));
  return `week${weeks.length > 1 ? 's' : ''} ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ` : ''}${parts.at(-1)}`;
}

function earnedHtml(week, dayIdx, exIdx) {
  const key = getLogKey(week, dayIdx, exIdx);
  const earned = earnedOn(week, dayIdx, exIdx);
  if (!earned || (earned.kind === 'more' && Number(state.logs[key]?.keptAt) >= earned.kg)) return liftHtml(week, dayIdx, exIdx);
  const at = `${week},${dayIdx},${exIdx}`;
  const name = escapeHtml(earned.exercise);
  const machine = machineOf(getExercises(week, dayIdx)[exIdx]);
  const weight = (kg) => (machine && machineWeightHtml(machine, kg)) || `<strong>${escapeHtml(kg)}</strong> kg`;
  if (earned.kind === 'later') return laterHtml(key, 'You earned more weight here', earned.week);
  if (earned.kind === 'hold') return '<p>Every set reached the top of the range. Fill in how long you held them to see if you can add weight.</p>';
  if (earned.kind === 'machine') return `<p>You've earned more weight. Its plan has the machine's numbers, so choose a measured machine for ${name} in Edit to see how much to add.</p>`;
  if (earned.kind === 'heaviest') return `<p>You've earned more weight, but ${escapeHtml(machineName(machine))} doesn't go any higher.</p>`;
  if (earned.kind === 'planned') {
    const undo = lastRaise[raisedKey(key)] ? ` <button class="earned-undo" onclick="undoEarned(${at})">Undo</button>` : '';
    return `<p>You've earned more. Week ${earned.week} is planned at ${weight(earned.kg)}.${undo}</p>`;
  }
  const weeks = earned.raise.map((r) => r.week);
  const easy = earned.steps > 1 ? 'Every set was at least 2 RPE easier than planned, so that\'s two steps. ' : '';
  const more = easy + (earned.added > earned.step * earned.steps + 0.05 ? `That's +${earned.added} kg real, your step is ${earned.step}: the machine has nothing in between. ` : '');
  const light = earned.light.length ? ` ${weekList(earned.light.map((l) => l.week)).replace('w', 'W')} stay${earned.light.length > 1 ? '' : 's'} light.` : '';
  const e1rm = earned.fromE1rm ? ` ${weeks.length > 1 ? 'The changed weeks' : `Week ${weeks[0]}`} won't follow the e1RM (${e1rmOf(getExercises(week, dayIdx)[exIdx])} kg) any more. It's kept, and you can go back to it in Edit.` : '';
  return `<p>You've earned more: ${weight(earned.kg)} next time</p>
    <p class="note">${earned.goal ? `Every set was held for ${earned.goal} s. The hold starts over with the new weight. ` : ''}${more}Changes ${weekList(weeks)}.${light}${e1rm}</p>
    <div class="earned-buttons"><button class="btn btn-primary" onclick="useEarned(${at})">Use</button><button class="btn btn-secondary" onclick="keepWeight(${at})">Not now</button></div>`;
}

// "35 kg × 5 at RPE 8", to tell whether a lift is still the one the person said "Not now" to.
const liftText = ({ used, reps, rpe }) => `${used} kg × ${reps}${rpe ? ` at RPE ${rpe}` : ''}`;

function liftHtml(week, dayIdx, exIdx) {
  const key = getLogKey(week, dayIdx, exIdx);
  const at = `${week},${dayIdx},${exIdx}`;
  const ex = getExercises(week, dayIdx)[exIdx];
  const lift = askLift(week, dayIdx, exIdx);
  if (lift?.later) return laterHtml(key, "This lift isn't what the plan had", lift.later);
  if (!lift || state.logs[key]?.keptLift === liftText(lift)) {
    const last = lastRaise[raisedKey(key)];
    return last ? `<p>${weekList(last.weeks).replace('w', 'W')} changed. <button class="earned-undo" onclick="undoEarned(${at})">Undo</button></p>` : '';
  }
  const machine = machineOf(ex);
  const weight = (kg) => (machine && machineWeightHtml(machine, kg)) || `<strong>${escapeHtml(kg)}</strong> kg`;
  const why = lift.steps ? `Every set reached the top${lift.steps > 1 ? ' and was at least 2 RPE easier than planned, so two steps up' : ', so one step up'}. `
    : lift.down ? `${lift.down > 1 ? `${lift.down} sets were` : 'That was'} too hard or under the planned reps, so less weight. ` : '';
  return `<p>You did ${escapeHtml(liftText(lift))}${machine ? ' (real)' : ''}. ${why}Adjust the coming weeks${lift.steps === undefined ? ' to this lift' : ''}?</p>
    <div class="earned-weeks">${lift.weeks.map((w) => `<label><input type="checkbox" value="${escapeHtml(w.key)}" ${w.pick ? 'checked' : ''} /><span>Week ${w.week}: ${weight(w.kg)}<small>${w.now == null ? 'no weight yet' : `was ${escapeHtml(w.now)} kg${machine ? ' real' : ''}`}</small></span></label>`).join('')}</div>
    ${e1rmOf(ex) ? `<p class="note">Worked out for each week's own reps and RPE. The e1RM (${escapeHtml(e1rmOf(ex))} kg) stays as it is, and you can go back to it in Edit.</p>` : ''}
    <div class="earned-buttons"><button class="btn btn-primary" onclick="useLift(${at})">Adjust</button><button class="btn btn-secondary" onclick="keepWeight(${at})">Not now</button></div>`;
}

// Also the other cards: a back-off's sets can decide what the top set earned.
function showEarned(week, dayIdx) {
  getExercises(week, dayIdx).forEach((_, exIdx) => {
    const el = document.getElementById(`earned-${getLogKey(week, dayIdx, exIdx)}`);
    if (!el) return;
    const html = earnedHtml(week, dayIdx, exIdx);
    if (el.shown !== html) el.innerHTML = el.shown = html;
  });
}

// A moment later, so that nothing moves under a tap that's still going on.
let earnedTimer = null;
function showEarnedSoon(week, dayIdx) {
  clearTimeout(earnedTimer);
  earnedTimer = setTimeout(() => showEarned(week, dayIdx), 250);
}

function saveTargets(data) {
  flushPendingSave();
  Object.assign(state, data);
  window.Firebase.saveProfileData(state.user.uid, state.profileId, data, { waitForServer: false });
}

// Gives the weeks in changes ({ week, key, kg, before }) their new weight, and keeps what they had.
function raiseWeeks(week, dayIdx, exIdx, changes) {
  const data = progressions.earned.changeTargets(state, PROGRAM, progressions.schemes, [week, dayIdx, exIdx], changes.map(({ key, kg }) => ({ key, kg })));
  if (!data) return;
  const name = exerciseName(getExercises(week, dayIdx)[exIdx].name);
  const choice = { on: false, step: null, raised: {}, ...state.earning[name] };
  // What a week had before its first change is what it goes back to.
  const raised = Object.fromEntries(changes.map(({ key, kg, before }) => [key, { kg, before: choice.raised[key]?.kg === before && before != null ? choice.raised[key].before : before }]));
  lastRaise[raisedKey(getLogKey(week, dayIdx, exIdx))] = { weeks: changes.map((c) => c.week), changes: changes.map(({ key, kg, before }) => ({ key, kg: before, from: kg })), raised: choice.raised };
  saveTargets({ ...data, earning: { ...state.earning, [name]: { ...choice, raised: { ...choice.raised, ...raised } } } });
  showEarned(week, dayIdx);
  const weights = [...new Set(changes.map((c) => c.kg))];
  showToast(`${weekList(changes.map((c) => c.week)).replace('w', 'W')} changed${weights.length > 1 ? '' : ` to ${weights[0]} kg real`}`);
}

function useEarned(week, dayIdx, exIdx) {
  const earned = earnedOn(week, dayIdx, exIdx);
  if (earned?.kind === 'more') raiseWeeks(week, dayIdx, exIdx, earned.raise.map((r) => ({ ...r, kg: earned.kg })));
}

function useLift(week, dayIdx, exIdx) {
  const lift = fromLift(week, dayIdx, exIdx);
  const ticked = [...document.querySelectorAll(`#earned-${getLogKey(week, dayIdx, exIdx)} input:checked`)].map((el) => el.value);
  const changes = lift?.weeks.filter((w) => ticked.includes(w.key)) || [];
  if (!changes.length) return showToast('Choose at least one week');
  raiseWeeks(week, dayIdx, exIdx, changes);
  setKept(getLogKey(week, dayIdx, exIdx), { ...keptOf(state.logs[getLogKey(week, dayIdx, exIdx)]), keptLift: liftText(lift) }); // so the weeks that were left out aren't asked again
  showEarned(week, dayIdx);
}

// Only the weeks that still have that weight: one that was changed or logged since stays as it is.
function undoEarned(week, dayIdx, exIdx) {
  const key = raisedKey(getLogKey(week, dayIdx, exIdx));
  const { changes, raised } = lastRaise[key];
  const name = exerciseName(getExercises(week, dayIdx)[exIdx].name);
  const data = progressions.earned.changeTargets(state, PROGRAM, progressions.schemes, [week, dayIdx, exIdx], changes);
  delete lastRaise[key];
  const log = getLogKey(week, dayIdx, exIdx);
  setKept(log, { ...keptOf(state.logs[log]), keptLift: null });
  if (data) saveTargets({ ...data, earning: { ...state.earning, [name]: { ...state.earning[name], raised } } });
  showEarned(week, dayIdx);
  showToast(data ? 'The weeks are as they were' : 'Those weeks have changed since, so nothing was undone', 3000);
}

// The raised weeks of the exercise in the form that can still go back: not logged, and not changed since.
function raisedWeeks() {
  const { week, dayIdx, exIdx, progression } = state.editing;
  const { raised = {} } = state.earning[exerciseName(getExercises(week, dayIdx)[exIdx].name)] || {};
  return Object.entries(progression?.places || {}).filter(([at, p]) => p.exerciseId === progression.exercise.id && raised[p.key] && !progressions.earned.isDone(state.logs[at]))
    .filter(([at, p]) => { const [w, d, i] = at.split('-').map(Number); return getExercises(w, d)[i].targetKg === raised[p.key].kg; })
    .map(([at, { key }]) => ({ week: Number(at.split('-')[0]), key, ...raised[key] })).sort((a, b) => a.week - b.week);
}

function lowerRaisedWeeks() {
  const { week, dayIdx, exIdx } = state.editing;
  const name = exerciseName(getExercises(week, dayIdx)[exIdx].name);
  const weeks = raisedWeeks();
  const data = progressions.earned.changeTargets(state, PROGRAM, progressions.schemes, [week, dayIdx, exIdx], weeks.map(({ key, kg, before }) => ({ key, kg: before, from: kg })));
  saveTargets({ ...data, earning: { ...state.earning, [name]: { ...state.earning[name], raised: {} } } });
  closeModal();
  render();
  showToast(`${weekList(weeks.map((w) => w.week)).replace('w', 'W')} ${weeks.length > 1 ? 'have' : 'has'} the weight from before again`, 3000);
}

function keepWeight(week, dayIdx, exIdx) {
  const key = getLogKey(week, dayIdx, exIdx);
  const earned = earnedOn(week, dayIdx, exIdx);
  const lift = fromLift(week, dayIdx, exIdx);
  const earnedMore = earned?.kind === 'more' && !(Number(state.logs[key].keptAt) >= earned.kg);
  if (!earnedMore && !lift) return;
  // Not now to more weight is also Not now to what the same lift says about the weeks.
  const kept = { ...(earnedMore ? { keptAt: earned.kg } : {}), ...(lift ? { keptLift: liftText(lift) } : {}) };
  const before = keptOf(state.logs[key]);
  const set = (answers) => {
    setKept(key, answers);
    showEarned(week, dayIdx);
  };
  set({ ...before, ...kept });
  const { profileId } = state;
  showToast('The plan stays as it is', 5000, { label: 'Undo', run: () => { if (state.profileId === profileId) set(before); } });
}

// ========== A WEIGHT ON A MACHINE ==========
// What a log keeps of a weight: with a machine, its number counts as that machine's.
const platesOf = (log) => (Array.isArray(log.plates) ? log.plates : []);
const plateSum = (plates) => plates.reduce((sum, kg) => sum + Number(kg), 0);
const realOnMachine = (machine, log) => machineMath.realWeight(machine, Number(log.weightUsed), plateSum(platesOf(log)));
const withPlates = (log) => escapeHtml([log.weightUsed, ...platesOf(log)].join(' + '));

const machineIdOf = (ex) => (ex.lift ? null : state.machines[exerciseName(ex.name)] ?? null);

// The same real weight in the numbers of the exercise's machine now, as { weightUsed, plates }. null if it can't be worked out.
function weightNow(ex, log) {
  const real = loggedRealKg(log);
  const machine = machineOf(ex);
  if (real == null || (machineIdOf(ex) && !machine) || (machine && !machineMath)) return null; // the machines aren't loaded yet
  const found = machine ? machineMath.settingFor(machine, Number(real)) : { setting: real };
  return found && { weightUsed: String(found.setting), plates: found.plates ?? [] };
}

// After the exercise's machine changed: a set that isn't done gets the same real weight on the new one. Done sets stay as they
// were lifted.
function moveOpenSets(exercise) {
  Object.keys(state.logs).forEach((key) => {
    const [week, dayIdx, exIdx] = key.split('-').map(Number);
    const ex = getExercises(week, dayIdx)?.[exIdx];
    if (!ex || exerciseName(ex.name) !== exercise) return;
    loggedSets(key).forEach((s, set) => {
      if (s.done || !s.machine || s.machine === machineIdOf(ex)) return; // without one, the person says what the number was
      const now = weightNow(ex, s);
      if (!now) return;
      const { machine: _, realKg: __, plates: ___, ...others } = s;
      putEntry(key, set, { ...others, ...weightOnMachine(ex, now.weightUsed, now.plates) });
    });
  });
}

function weightOnMachine(ex, weightUsed, plates = []) {
  const id = machineIdOf(ex);
  const machine = machineById(id);
  if (!weightUsed || !id || (state.machineList && !machine)) return { weightUsed };
  const log = { weightUsed, machine: id, ...(plates.length ? { plates } : {}) };
  const real = machine && realOnMachine(machine, log);
  return { ...log, ...(real ? { realKg: real.kg } : {}) };
}

// The real weight of a log, for the charts and e1RM. null if its machine wasn't measured then and still isn't.
function loggedRealKg(log) {
  if (!log.machine) return log.weightUsed;
  const machine = machineById(log.machine);
  return log.realKg ?? (machine && realOnMachine(machine, log)?.kg) ?? null;
}

function loggedWeightHtml(log) {
  const real = log.machine ? loggedRealKg(log) : null;
  return (log.weightUsed ? withPlates(log) : '—') + (real != null && Number(real) !== Number(log.weightUsed) ? ` (${escapeHtml(real)} real)` : '');
}

const repsHtml = (s) => escapeHtml(s.right ? `${s.repsDone || '—'}/${s.right}` : s.repsDone || '—');

// "40 (28.6 real) × 8 + 10 s hold @RPE 7". Two arms: "× 11 left, 9 right".
function loggedSetHtml(s) {
  const reps = s.right ? `${escapeHtml(s.repsDone || '—')} left, ${escapeHtml(s.right)} right` : repsHtml(s);
  return `${loggedWeightHtml(s)} × ${reps}${s.hold ? ` + ${escapeHtml(s.hold)} s hold` : ''}${s.rpe ? ` @RPE ${escapeHtml(s.rpe)}` : ''}`;
}

// Below the log's fields: "40 kg on STC Cable machine = 28.6 kg real".
function loggedMachineHtml(week, dayIdx, exIdx, log) {
  if (!log.weightUsed || (state.readOnly && !log.machine)) return '';
  const weight = escapeHtml(log.weightUsed);
  if (!log.machine) {
    // Logged before the exercise had a machine. Only the person knows what the number was.
    const now = machineOf(getExercises(week, dayIdx)[exIdx]);
    return now?.kind !== 'measured' ? '' : `${weight} counts as real kg. <button onmousedown="event.preventDefault()" onclick="loggedOnMachine(${week},${dayIdx},${exIdx})">It was on ${escapeHtml(machineName(now))}</button>`;
  }
  const machine = machineById(log.machine);
  if (machine?.kind === 'direct' && !(machine.settings.length && machine.plates?.length)) return '';
  const name = machine ? escapeHtml(machineName(machine)) : 'the machine';
  const real = loggedRealKg(log);
  if (real == null) return machine ? `${name} isn't measured yet, so the real weight is unknown.` : '';
  const about = machine && realOnMachine(machine, log)?.estimate ? 'about ' : '';
  const line = `${withPlates(log)} kg on ${name} = <strong>${about}${escapeHtml(real)} kg real</strong>`;
  const settings = machine?.settings ?? [];
  const typed = Number(log.weightUsed);
  if (state.readOnly || !settings.length || settings.includes(typed)) return line + plateChipsHtml(week, dayIdx, exIdx, log, machine);
  // Not a weight it has: the nearest one below and above, to tap.
  const near = [settings.filter((s) => s < typed).at(-1), settings.find((s) => s > typed)].filter((s) => s != null).map((s) => [s]);
  // "41.25" is also 40 with a plate of 1.25.
  const plate = machine.plates?.find((p) => settings.includes(typed - p));
  if (plate) near.unshift([typed - plate, plate]);
  // Without preventDefault the field loses focus first, which redraws this line, and the tap would miss.
  const options = near.map(([s, p = 0]) => `<button class="log-option" onmousedown="event.preventDefault()" onclick="useLoggedWeight(${week},${dayIdx},${exIdx},${Number(s)},${Number(p)})"><strong>${Number(s)}${p ? ` + ${Number(p)}` : ''} kg</strong> (${escapeHtml(machineMath.realWeight(machine, s, p).kg)} real)</button>`);
  return `${line}. ${weight} isn't one of its weights. Did you mean:<div class="log-options">${options.join('')}</div>`;
}

let platesOpen = null; // the log whose plates are shown to choose from

// A button that opens the plates the machine has. Each can be on or off.
function plateChipsHtml(week, dayIdx, exIdx, log, machine) {
  if (!machine) return ''; // deleted, or a coach's view
  const on = platesOf(log);
  const plates = [...new Set([...(machine.plates ?? []), ...on])].map(Number).sort((a, b) => a - b);
  if (state.readOnly || !plates.length || machine !== machineOf(getExercises(week, dayIdx)[exIdx])) return '';
  const at = `${week},${dayIdx},${exIdx}`;
  const keep = 'onmousedown="event.preventDefault()"'; // as with the options for a weight
  if (platesOpen !== getLogKey(week, dayIdx, exIdx)) return `<button class="plate-open" ${keep} onclick="openPlates(${at})">${on.length ? 'Change extra plates' : 'Add extra plate (optional)'}</button>`;
  return `<div class="plate-label">Extra plates (optional)</div><div class="plate-chips">${plates.map((kg) => `<button class="choice-btn ${on.includes(kg) ? 'active' : ''}" aria-pressed="${on.includes(kg)}" ${keep} onclick="togglePlate(${at},${kg})">+${kg}</button>`).join('')}<button class="btn btn-secondary plate-done" ${keep} onclick="closePlates()">Done</button></div>`;
}

function openPlates(week, dayIdx, exIdx) {
  platesOpen = getLogKey(week, dayIdx, exIdx);
  saveFocused(week, dayIdx, exIdx);
}

// The plates are only there while choosing, so a stray tap can't change a logged weight.
function closePlates() {
  const [week, dayIdx, exIdx] = platesOpen.split('-').map(Number);
  platesOpen = null;
  if (document.getElementById(`log-machine-${getLogKey(week, dayIdx, exIdx)}`)) saveFocused(week, dayIdx, exIdx);
}

// A tap anywhere else closes them. On the way down (capture), as the tapped button may be redrawn after it.
document.addEventListener('click', (e) => {
  if (platesOpen && !e.target.closest(`#log-machine-${platesOpen}`)) closePlates();
}, true);

// The buttons below the sets leave the field focused, so what's typed in it, a weight or something else, may not be saved yet.
function saveFocused(week, dayIdx, exIdx) {
  const key = getLogKey(week, dayIdx, exIdx);
  const input = document.querySelector(`#sets-${key} input:focus`);
  if (input) {
    const { field } = input.dataset;
    const set = placeOfSet(input)[3];
    if (input.value !== String(entryAt(key, set)[field] ?? '')) saveLog(week, dayIdx, exIdx, field, input.value, set);
  }
  refreshSets(week, dayIdx, exIdx);
}

function togglePlate(week, dayIdx, exIdx, kg) {
  saveFocused(week, dayIdx, exIdx);
  const key = getLogKey(week, dayIdx, exIdx);
  const set = shownSet(key);
  const entry = entryAt(key, set);
  const on = platesOf(entry);
  setPlates(week, dayIdx, exIdx, set, entry.weightUsed, on.includes(kg) ? on.filter((p) => p !== kg) : [...on, kg].sort((a, b) => a - b));
}

function useLoggedWeight(week, dayIdx, exIdx, weight, plate = 0) {
  saveFocused(week, dayIdx, exIdx);
  const key = getLogKey(week, dayIdx, exIdx);
  const set = shownSet(key);
  setPlates(week, dayIdx, exIdx, set, String(weight), plate ? [plate] : platesOf(entryAt(key, set)));
}

function setPlates(week, dayIdx, exIdx, set, weight, plates) {
  const key = getLogKey(week, dayIdx, exIdx);
  const { machine: _, realKg: __, plates: ___, ...others } = entryAt(key, set);
  putEntry(key, set, { ...others, ...weightOnMachine(getExercises(week, dayIdx)[exIdx], weight, plates) });
  refreshSets(week, dayIdx, exIdx);
}

// typed: what's in the field before it's saved.
function showLoggedMachine(week, dayIdx, exIdx, typed) {
  const key = getLogKey(week, dayIdx, exIdx);
  const entry = entryAt(key, shownSet(key));
  const log = typed === undefined ? entry : weightOnMachine(getExercises(week, dayIdx)[exIdx], sanitizeNonNegativeDecimal(typed), platesOf(entry));
  document.getElementById(`log-machine-${key}`).innerHTML = loggedMachineHtml(week, dayIdx, exIdx, log);
}

// The other sets at that weight were on it too, so one tap is enough.
function loggedOnMachine(week, dayIdx, exIdx) {
  saveFocused(week, dayIdx, exIdx);
  const key = getLogKey(week, dayIdx, exIdx);
  const { weightUsed } = entryAt(key, shownSet(key));
  loggedSets(key).forEach((s, set) => {
    if (s.weightUsed === weightUsed && !s.machine) saveLog(week, dayIdx, exIdx, 'weightUsed', weightUsed, set);
  });
  showLoggedMachine(week, dayIdx, exIdx);
}

function clearExerciseLog(week, dayIdx, exIdx) {
  if (!confirm('Clear all logged sets for this exercise?')) return;
  const key = getLogKey(week, dayIdx, exIdx);
  delete state.logs[key];
  delete activeSets[key];
  delete shownRows[key];
  saveState();
  render();
}

function clearDayLogs(week, dayIdx) {
  if (!confirm('Clear all logged sets for this entire day? This cannot be undone.')) return;
  const prefix = `${week}-${dayIdx}-`;
  Object.keys(state.logs).forEach((key) => {
    if (key.startsWith(prefix)) delete state.logs[key];
  });
  forgetRows(prefix);
  saveState();
  render();
}

// ========== CUSTOM EXERCISES ==========
function trackedLiftFormGroupHtml(selectedId) {
  const entries = Object.entries(state.trackedLifts || {}).sort((a, b) => a[1].label.localeCompare(b[1].label));
  const options = entries.map(([id, t]) =>
    `<option value="${id}" ${selectedId === id ? 'selected' : ''}>${escapeHtml(t.label)}</option>`
  ).join('');
  return `
    <div class="form-group" id="edit-tracked-group">
      <label>Track as accessory lift (optional)</label>
      <select id="edit-tracked">
        <option value="" ${!selectedId ? 'selected' : ''}>Not tracked</option>
        ${options}
        <option value="__new__">+ New tracked lift...</option>
      </select>
    </div>
    <div class="form-group hidden" id="edit-tracked-new-group">
      <label>New tracked lift name</label>
      <input type="text" id="edit-tracked-new-name" placeholder="e.g. Front Squat" />
    </div>
  `;
}

// The real weight in a note such as "Target 45 kg on stack (~28.5 kg real)", for an exercise without a target of its own.
function noteRealTarget(note) {
  const m = String(note || '').match(/^Target [\d.]+ kg[^(]*\(~?([\d.]+) kg real\)/i);
  return m ? Number(m[1]) : null;
}

// The note as the card shows it: without "Target 26.3 kg." at its start once the exercise has another target than that.
function shownNote(ex) {
  const note = String(ex.note || '');
  const m = ex.targetKg == null ? null : note.match(/^Target ([\d.]+) kg(?: on stack \(~[\d.]+ kg real\))?\.\s*/i);
  return m && Number(ex.targetKg) !== (noteRealTarget(note) ?? Number(m[1])) ? note.slice(m[0].length) : note;
}

// A back-off's weight as a part (0-1) of the top set's: its own value, or else what the note says. Like partOfTop() in
// library.js.
function percentOfTop(ex) {
  if (ex.percentOfTop !== undefined) return ex.percentOfTop;
  const m = String(ex.note || '').match(/(\d+(?:\.\d+)?)% of (?:the )?top set/i);
  return m ? Number(m[1]) / 100 : null;
}

// An exercise's name without its top set or back-off part, which is what its e1RM is stored under. Like splitName() in library.js.
function exerciseName(name) {
  const base = String(name ?? '').trim().replace(/\s+-\s+(top set|back-?off)$/i, '');
  return base === 'Chest-supported Row' ? 'Chest Supported Row' : base;
}
const e1rmOf = (ex) => (ex.lift ? null : state.e1rms[exerciseName(ex.name)] ?? null);
const weightOfLine = (ex, e1rm, jump) => weightFromE1rm(e1rm, { percent: ex.percent, reps: parseInt(ex.sets, 10) ? parseInt(ex.reps, 10) : null, rpe: ex.rpe }, jump);

// What an exercise's weights are rounded to. A machine with weights of its own gets the closest of those, so nothing is rounded before.
const jumpOf = (ex) => (ex.lift ? null : state.jumps[exerciseName(ex.name)] ?? null);
const roundingOf = (ex, jump = jumpOf(ex)) => (machineOf(ex)?.settings?.length ? STANDARD_JUMP : jump ?? STANDARD_JUMP);

// The weight for a line without a target of its own: a back-off's share of the top set, or else from the e1RM.
const suggestedWeight = (exercises, exIdx, e1rm = e1rmOf(exercises[exIdx]), jump = roundingOf(exercises[exIdx])) =>
  weightFromTop(exercises, exIdx, e1rm, jump) ?? weightOfLine(exercises[exIdx], e1rm, jump);

// What a back-off's share of the top set comes to, from that top set's target. Always real weight.
function weightFromTop(exercises, exIdx, e1rm, jump) {
  const ex = exercises[exIdx];
  const part = percentOfTop(ex);
  if (part == null) return null;
  const top = exercises.findLast((e, i) => i < exIdx && exerciseName(e.name) === exerciseName(ex.name) && percentOfTop(e) == null);
  const target = top && (top.targetKg ?? weightOfLine(top, e1rm, jump) ?? noteRealTarget(top.note));
  return target ? toJump(target * part, jump) : null;
}

// The same once the top set is done that day: { kg, top }, from its real weight. null before that, and for a back-off with a target of
// its own.
function topLifted(week, dayIdx, exIdx) {
  const exercises = getExercises(week, dayIdx);
  const ex = exercises[exIdx];
  const part = percentOfTop(ex);
  if (part == null || ex.targetKg != null) return null;
  const top = exercises.findLastIndex((e, i) => i < exIdx && exerciseName(e.name) === exerciseName(ex.name) && percentOfTop(e) == null);
  const kg = top < 0 ? 0 : Number(loggedSets(getLogKey(week, dayIdx, top)).filter((s) => s.done).map(loggedRealKg).find((real) => Number(real) > 0) ?? 0);
  return kg > 0 ? { kg: toJump(kg * part, roundingOf(ex)), top: kg } : null;
}

// The target on a workout card, in real kg. A target of its own comes before a back-off's share of the top set, and
// that before the e1RM.
function targetHtml(exercises, exIdx, week = null, dayIdx = null) {
  const last = week === null ? null : lastHolds(week, dayIdx, exIdx);
  const holds = last ? `<div class="meta-item">${last.holds.length ? `Last hold ${last.holds.map(escapeHtml).join(', ')} s, more` : 'More'} weight at ${last.goal} s</div>` : '';
  return targetWeightHtml(exercises, exIdx, week === null ? null : topLifted(week, dayIdx, exIdx)) + holds;
}

function targetWeightHtml(exercises, exIdx, lifted) {
  const ex = exercises[exIdx];
  const part = percentOfTop(ex);
  const kg = ex.targetKg ?? lifted?.kg ?? suggestedWeight(exercises, exIdx);
  const share = part == null ? '' : `${Math.round(part * 1000) / 10}% of ${lifted ? `the ${escapeHtml(lifted.top)} kg you did` : 'top set'}`;
  const machine = machineOf(ex);
  if (machine) {
    const onMachine = kg == null ? null : machineWeightHtml(machine, kg);
    const reason = share || (ex.targetKg == null && kg != null ? 'from e1RM' : '');
    return `<div class="meta-item">${escapeHtml(machineName(machine))}</div>
      ${kg == null && !share ? '' : `<div class="meta-item">${[kg == null ? '' : onMachine ?? `<strong>${escapeHtml(kg)}</strong> kg real`, reason].filter(Boolean).join(', ')}</div>`}`;
  }
  if (kg == null) return share && `<div class="meta-item">${share}</div>`;
  return `<div class="meta-item"><strong>${escapeHtml(kg)}</strong> kg real${share ? `, ${share}` : ex.targetKg == null ? ', from e1RM' : ' target'}</div>`;
}

// Shared by openEditModal/openAddModal - `ex` supplies field values (an existing
// exercise for Edit, a plain object of defaults for Add).
function exerciseFormFieldsHtml(ex, suggested = null) {
  const isNew = ex.name == null;
  const nameField = `
    <div class="form-group">
      <label>Name</label>
      <input type="text" id="edit-name" placeholder="e.g. Face Pulls" value="${escapeHtml(ex.name || '')}" />
    </div>`;
  const e1rm = e1rmOf(ex);
  return `
    ${isNew ? `${nameField}<div id="add-progression"></div>` : ''}
    <div class="form-row" id="edit-sets-group">
      <div class="form-group">
        <label>Sets</label>
        <input type="text" id="edit-sets" placeholder="3" value="${escapeHtml(ex.sets || '')}" />
      </div>
      <div class="form-group">
        <label>Reps</label>
        <input type="text" id="edit-reps" placeholder="10-12" value="${escapeHtml(ex.reps || '')}" />
      </div>
    </div>
    <div class="form-group" id="edit-intensity-group">
      <label>Intensity (e.g. 75%, RPE 7, or leave blank)</label>
      <input type="text" id="edit-intensity" placeholder="RPE 7" value="${escapeHtml(ex.intensity || '')}" />
    </div>
    <div class="form-group" id="edit-target-group">
      <label>Target weight, real kg</label>
      <input type="text" inputmode="decimal" id="edit-target" placeholder="${suggested ?? '—'}" value="${escapeHtml(ex.targetKg ?? (percentOfTop(ex) == null && suggested == null ? noteRealTarget(ex.note) : null) ?? '')}" />
    </div>
    <div class="form-group ${ex.lift ? 'hidden' : ''}" id="edit-machine-group">
      <label id="edit-machine-label">Machine (all weeks)</label>
      <div id="edit-machine"></div>
    </div>
    <label class="form-check ${ex.lift ? 'hidden' : ''}" id="edit-sides-group"><input type="checkbox" id="edit-sides" ${!isNew && isEachSide(ex) ? 'checked' : ''} /> Log left and right arm separately (all weeks)</label>
    ${isNew ? '' : jumpFieldHtml(ex) + earningFieldHtml(ex, e1rm)}
    <div class="form-group note-field" id="edit-note-group">
      <div class="note-field-head">
        <label for="edit-note">Note (equipment, etc.)</label>
        <button type="button" class="btn btn-secondary" id="edit-note-full" onclick="toggleNoteFullScreen()">Full screen</button>
      </div>
      <textarea id="edit-note" rows="2" placeholder="e.g. trap bar, close grip">${escapeHtml(ex.note || '')}</textarea>
    </div>
    <details class="form-more">
      <summary>More</summary>
      ${isNew ? '' : nameField}
      <div class="form-group ${ex.lift ? 'hidden' : ''}" id="edit-e1rm-group">
        <div class="note-field-head">
          <label for="edit-e1rm">e1RM, real kg (this exercise, all weeks)</label>
          <button type="button" class="btn btn-secondary" id="edit-e1rm-calc" onclick="openFormCalc()">Calculate</button>
        </div>
        <input type="text" inputmode="decimal" id="edit-e1rm" placeholder="—" value="${escapeHtml(e1rm ?? '')}" />
      </div>
      <div class="form-group ${percentOfTop(ex) != null || /back-?off/i.test(ex.name || '') ? '' : 'hidden'}" id="edit-top-group">
        <label>% of top set</label>
        <input type="text" inputmode="decimal" id="edit-top" placeholder="85" value="${escapeHtml(percentOfTop(ex) == null ? '' : Math.round(percentOfTop(ex) * 1000) / 10)}" />
      </div>
      <div class="form-group ${state.trackSbd === false ? 'hidden' : ''}" id="edit-lift-group">
        <label>Lift for load calc (optional)</label>
        <select id="edit-lift">
          <option value="" ${!ex.lift ? 'selected' : ''}>None (accessory)</option>
          <option value="squat" ${ex.lift === 'squat' ? 'selected' : ''}>Squat</option>
          <option value="bench" ${ex.lift === 'bench' ? 'selected' : ''}>Bench</option>
          <option value="deadlift" ${ex.lift === 'deadlift' ? 'selected' : ''}>Deadlift</option>
        </select>
      </div>
      ${trackedLiftFormGroupHtml(ex.trackedId || null)}
      <div class="form-group" id="edit-type-group">
        <label>Type</label>
        <select id="edit-type">
          <option value="percentage" ${ex.type === 'percentage' ? 'selected' : ''}>Percentage of 1RM</option>
          <option value="rpe" ${ex.type === 'rpe' || !ex.type ? 'selected' : ''}>RPE (choose weight by feel)</option>
          <option value="other" ${ex.type === 'other' ? 'selected' : ''}>Other</option>
        </select>
      </div>
      <div class="form-group ${ex.type === 'percentage' ? '' : 'hidden'}" id="edit-percent-group">
        <label>Percent (0–1, e.g. 0.75 for 75%)</label>
        <input type="text" inputmode="decimal" id="edit-percent" value="${escapeHtml(ex.percent ?? '')}" />
      </div>
    </details>
  `;
}

// ========== SMALLEST JUMP ==========
const SMALL_PLATES_KG = PLATE_DENOMS_KG.filter((kg) => kg <= 5).reverse();
const ownsPlate = (plate) => !!plate && (plate.unlimited || plate.count > 0);
function ownedSmall({ platesKg }) {
  return SMALL_PLATES_KG.filter((kg) => ownsPlate(platesKg[kg]));
}

// What the jump can be with these weights: one of them, or a pair. The current one stays, also without the weights for it.
function jumpChoices(owned, current = null) {
  const pairs = owned.map((kg) => kg * 2).filter((kg) => kg <= 5);
  return [...new Set([...owned, ...pairs, ...(current ? [current] : [])])].sort((a, b) => a - b);
}

const jumpOptionsHtml = (owned, current) => `<option value="">Standard (rounds to ${STANDARD_JUMP} kg)</option>${jumpChoices(owned, current).map((kg) => `<option value="${kg}" ${kg === current ? 'selected' : ''}>${kg} kg</option>`).join('')}`;
const ownedText = (owned) => `Weights you have: ${owned.length ? `${owned.join(', ')} kg` : 'none'}`;

function jumpFieldHtml(ex) {
  const owned = ownedSmall(state.plateSettings);
  return `<div id="edit-jump-group" class="form-group ${ex.lift ? 'hidden' : ''}">
      <label for="edit-jump">Smallest jump (all weeks)</label>
      <select id="edit-jump" onchange="showJump()">${jumpOptionsHtml(owned, jumpOf(ex))}</select>
      <details class="jump-plates">
        <summary id="edit-owned-text">${ownedText(owned)}</summary>
        <div class="jump-plates-list" id="edit-owned">${SMALL_PLATES_KG.map((kg) => `<label class="form-check"><input type="checkbox" value="${kg}" ${owned.includes(kg) ? 'checked' : ''} onchange="showOwned()" /> ${kg} kg</label>`).join('')}</div>
        <p class="note">For every exercise, and for the plate calculator. A pair counts too: with 1 kg you can also choose 2.</p>
      </details>
    </div>`;
}

const ownedInForm = () => [...document.querySelectorAll('#edit-owned input:checked')].map((el) => Number(el.value));
const jumpInForm = () => Number(document.getElementById('edit-jump')?.value) || null;

function showOwned() {
  document.getElementById('edit-owned-text').textContent = ownedText(ownedInForm());
  document.getElementById('edit-jump').innerHTML = jumpOptionsHtml(ownedInForm(), jumpInForm());
}

// The weight in grey and the step follow the jump, before it's saved.
function showJump() {
  document.getElementById('edit-step').placeholder = jumpInForm() ?? state.editing.defaultStep ?? 1;
  document.getElementById('edit-e1rm').dispatchEvent(new Event('input'));
}

// Saved by themselves, only when they change.
function saveJump(name, jump) {
  const key = exerciseName(name);
  if ((state.jumps[key] ?? null) === jump) return;
  const { [key]: _, ...others } = state.jumps;
  state.jumps = jump ? { ...others, [key]: jump } : others;
  window.Firebase.saveProfileData(state.user.uid, state.profileId, { jumps: state.jumps }, { waitForServer: false });
}

function saveOwned() {
  const changed = [...document.querySelectorAll('#edit-owned input')].filter((el) => el.checked !== el.defaultChecked);
  if (!changed.length) return;
  changed.forEach((el) => { state.plateSettings.platesKg[el.value] = { count: 0, unlimited: el.checked }; });
  saveState();
}

// How much to add only matters when something is suggested.
function showEarningStep(keeps = false) {
  const on = ['edit-earning', 'edit-whole'].some((id) => document.getElementById(id).checked);
  document.getElementById('edit-earning-more').classList.toggle('hidden', keeps || !on);
}

function earningFieldHtml(ex, e1rm) {
  const { on = false, step = null, whole = false } = state.earning[exerciseName(ex.name)] || {};
  return `<div id="edit-earning-group" class="${ex.lift ? 'hidden' : ''}">
      <label class="form-check" id="edit-earning-label"><input type="checkbox" id="edit-earning" ${on ? 'checked' : ''} onchange="showEarningStep()" /> Suggest more weight when every set earns it (all weeks)</label>
      <label class="form-check" id="edit-whole-label"><input type="checkbox" id="edit-whole" ${whole ? 'checked' : ''} onchange="showEarningStep()" /> Look at all sets, not just the first (all weeks)</label>
      <div id="edit-earning-more" class="${on || whole ? '' : 'hidden'}">
        <p class="note form-group">All sets: once every planned set is done, the card suggests more weight, less or the same.</p>
        <div class="form-group">
          <label for="edit-step">How much to add, real kg</label>
          <input type="text" inputmode="decimal" id="edit-step" placeholder="${jumpOf(ex) ?? 1}" value="${step ?? ''}" />
          ${e1rm ? `<p class="note">The e1RM (${escapeHtml(e1rm)} kg) gives this exercise its weights now. A week you raise gets a weight of its own instead. The e1RM is kept, so you can go back to it here.</p>` : ''}
        </div>
      </div>
      <p id="edit-keeps" class="note form-group hidden"></p>
      <div id="edit-raised" class="form-group"></div>
      <div id="edit-repeat" class="form-group"></div>
    </div>`;
}

// Shared by openEditModal/openAddModal - wires the cross-field show/hide behavior once
// the form HTML above is in the DOM.
function wireExerciseFormFieldListeners() {
  drawMachineField();
  document.getElementById('edit-target').addEventListener('input', showMachineWeight);
  document.getElementById('edit-note').addEventListener('input', growNote);
  // The intensity decides the type and percentage under More, so they can't be left behind at their old value.
  document.getElementById('edit-intensity').addEventListener('change', (e) => {
    const percent = e.target.value.match(/(\d+(?:[.,]\d+)?)\s*%/);
    if (!percent && !/RPE\s*\d/i.test(e.target.value)) return;
    document.getElementById('edit-type').value = percent ? 'percentage' : 'rpe';
    document.getElementById('edit-percent').value = percent ? Number(percent[1].replace(',', '.')) / 100 : '';
    document.getElementById('edit-percent-group').classList.toggle('hidden', !percent);
  });
  document.getElementById('edit-type').addEventListener('change', (e) => {
    document.getElementById('edit-percent-group').classList.toggle('hidden', e.target.value !== 'percentage');
  });
  document.getElementById('edit-tracked').addEventListener('change', (e) => {
    document.getElementById('edit-tracked-new-group').classList.toggle('hidden', e.target.value !== '__new__');
  });
  document.getElementById('edit-lift').addEventListener('change', (e) => {
    document.getElementById('edit-tracked-group').classList.toggle('hidden', !!e.target.value);
    document.getElementById('edit-e1rm-group').classList.toggle('hidden', !!e.target.value);
    document.getElementById('edit-machine-group').classList.toggle('hidden', !!e.target.value);
    ['edit-earning-group', 'edit-jump-group'].forEach((id) => document.getElementById(id)?.classList.toggle('hidden', !!e.target.value));
    if (e.target.value) document.getElementById('edit-tracked-new-group').classList.add('hidden');
  });
}

// The note's field grows with its text, up to part of the screen. It can be dragged further.
function growNote() {
  const note = document.getElementById('edit-note');
  if (note.scrollHeight > note.clientHeight) note.style.height = `${Math.min(note.scrollHeight + 2, window.innerHeight * 0.4)}px`;
}

// Full screen is the same field, only larger, so there's nothing to carry over. Back leaves it, as Done does.
const isNoteFullScreen = () => !!document.querySelector('.note-field.is-full');
function setNoteFullScreen(full) {
  const group = document.getElementById('edit-note-group');
  group.classList.toggle('is-full', full);
  document.getElementById('edit-note-full').textContent = full ? 'Done' : 'Full screen';
  fitNoteToScreen();
  if (full) document.getElementById('edit-note').focus();
  else growNote();
}
function toggleNoteFullScreen() {
  const full = !isNoteFullScreen();
  setNoteFullScreen(full);
  if (full) pushHistoryEntry();
  else consumeHistoryEntry();
}
// Stays above a phone's keyboard, which covers the page without making it smaller.
function fitNoteToScreen() {
  const group = document.getElementById('edit-note-group');
  if (group) group.style.height = isNoteFullScreen() ? `${window.visualViewport?.height ?? window.innerHeight}px` : '';
}
window.visualViewport?.addEventListener('resize', fitNoteToScreen);

function openEditModal(week, dayIdx, exIdx) {
  const exercises = getExercises(week, dayIdx);
  const ex = exercises[exIdx];
  if (!ex) return;

  state.editing = { week, dayIdx, exIdx, mode: 'edit', machineId: state.machines[exerciseName(ex.name)] ?? null };

  document.getElementById('modal-title').textContent = ex.name;
  document.getElementById('modal-body').innerHTML = '<div id="edit-progression"></div>' + exerciseFormFieldsHtml(ex, suggestedWeight(exercises, exIdx)) + `
    <button class="btn btn-danger btn-block mt-4" onclick="deleteExercise()">Delete Exercise</button>
  `;

  wireExerciseFormFieldListeners();
  // The weight it comes to shows in the target field, where a weight from the note gives way to it.
  document.getElementById('edit-e1rm').addEventListener('input', (e) => {
    const target = document.getElementById('edit-target');
    const suggested = suggestedWeight(exercises, exIdx, parseFloat(e.target.value.replace(',', '.')) || null, roundingOf(ex, jumpInForm()));
    target.placeholder = suggested ?? '—';
    if (suggested != null && ex.targetKg == null && Number(target.value) === noteRealTarget(ex.note)) target.value = '';
    showMachineWeight();
  });
  if (ex.lift) document.getElementById('edit-tracked-group').classList.add('hidden');

  openModalOverlay();
  showProgressionInForm(state.editing);
}

// ========== AN EXERCISE'S PROGRESSION ==========
function schemeOptions(workouts, resolved, ownSchemes, current = null) {
  const option = (s) => `<option value="${escapeHtml(s.id)}" ${s.id === current ? 'selected' : ''}>${escapeHtml(workouts.nameInList(s, ownSchemes))}</option>`;
  return [['Armwrestling', 'armwrestling'], ['Other', 'accessory'], ['TSA originals', 'original']]
    .map(([title, category]) => `<optgroup label="${title}">${resolved.schemes.filter((s) => s.category === category && (!s.archived || s.id === current)).map(option).join('')}</optgroup>`).join('');
}

// Which progression the exercise follows, at the top of the form. Filled in once it's loaded; until then the form works
// as it does without one.
async function showProgressionInForm(editing) {
  try {
    const schemes = await window.Firebase.listSchemes(state.user.uid);
    const workouts = await import('./workouts.js');
    const { defaultStep, keepsWeight, METHODS } = await import('./library.js');
    if (state.editing !== editing) return;
    const { week, dayIdx, exIdx } = editing;
    const found = workouts.progressionOf(state, PROGRAM, schemes, week, dayIdx, exIdx);
    if (!found) return;
    Object.assign(editing, { workouts, schemes, progression: found });
    document.getElementById('edit-progression').innerHTML = `
      <div class="form-group">
        <label for="edit-scheme">Progression${found.locked ? ' (locked)' : ''}</label>
        <select id="edit-scheme" ${found.locked ? 'disabled' : ''}>${schemeOptions(workouts, found.resolved, schemes, found.scheme.id)}</select>
        ${found.locked ? '<p class="note">To follow another progression, connect the exercise on the board.</p>' : ''}
      </div>
      <button class="btn btn-secondary btn-block board-entry" onclick="openOnBoard()">Open on the board</button>`;
    const target = document.getElementById('edit-target');
    if (!target.value && found.group.targetKg != null) target.value = found.group.targetKg;
    showMachineWeight();
    if (found.group.kind === 'backoff') document.getElementById('edit-top-group').classList.remove('hidden');
    editing.defaultStep = defaultStep(found.scheme.rules);
    document.getElementById('edit-step').placeholder = jumpInForm() ?? editing.defaultStep;
    const again = workouts.repeatWeek(state, PROGRAM, schemes, [week, dayIdx, exIdx]);
    const undo = lastRepeat?.profileId === state.profileId && lastRepeat.undo.id === found.exercise.id;
    document.getElementById('edit-repeat').innerHTML = `
      ${again ? `<button type="button" class="btn btn-secondary btn-block" onclick="askRepeat()">Repeat week ${week} next week</button>` : ''}
      ${undo ? `<button type="button" class="btn btn-secondary btn-block mt-2" onclick="undoRepeated()">Undo: week ${lastRepeat.week} was repeated</button>` : ''}`;
    const showKeeps = () => {
      const scheme = found.resolved.schemes.find((s) => s.id === document.getElementById('edit-scheme').value);
      const keeps = keepsWeight(scheme);
      const text = document.getElementById('edit-keeps');
      document.getElementById('edit-earning-label').classList.toggle('hidden', keeps);
      document.getElementById('edit-whole-label').classList.toggle('hidden', keeps);
      showEarningStep(keeps);
      text.classList.toggle('hidden', !keeps);
      text.textContent = keeps ? `${scheme.name} keeps the weight the same (${METHODS[scheme.method]}), so more weight is never suggested. That's its Method on the board.` : '';
    };
    document.getElementById('edit-scheme').addEventListener('change', showKeeps);
    showKeeps();
    const raised = progressions ? raisedWeeks() : [];
    if (raised.length) {
      const followsE1rm = raised.every((r) => r.before === null) && e1rmOf(getExercises(week, dayIdx)[exIdx]);
      document.getElementById('edit-raised').innerHTML = `<button type="button" class="btn btn-secondary btn-block" onclick="lowerRaisedWeeks()">${followsE1rm ? 'Go back to the e1RM' : 'Go back to the weights from before'} in ${weekList(raised.map((r) => r.week))}</button>`;
    }
  } catch (e) {
    console.warn('Could not load the progression', e);
  }
}

function openOnBoard() {
  const { id } = state.editing.progression.exercise;
  closeModal();
  goBoard(id);
}

// Saving the form of an exercise with a progression. Returns false if there's nothing to ask: then only the line changes.
function saveWithProgression(line, old) {
  const { workouts, progression, schemes, week, dayIdx, exIdx } = state.editing;
  if (!progression || line.name !== old.name) return false;
  const picked = document.getElementById('edit-scheme').value;
  if (picked !== progression.scheme.id) {
    reviewConnection(workouts.connectExercises(state, PROGRAM, schemes, [progression.exercise.id], picked), line);
    return true;
  }
  if (!progression.editable || workouts.sameLineSets(line, old)) return false;
  const keep = () => finishProgression(workouts.keepOwn(progression, state.links, line), withLine(line), 'Exercise updated');
  // A target that only comes from the note or the progression is nothing the person changed.
  const untouched = old.targetKg == null && [noteRealTarget(old.note), progression.group.targetKg].includes(line.targetKg);
  if (progression.locked || workouts.sameLineSets({ ...line, ...(untouched ? { targetKg: null } : {}) }, old)) { keep(); return true; }

  const { length } = progression.users;
  const source = progression.place.source.split('-')[0];
  askInModal('Where should this change?', `
    <p><s>${escapeHtml(workouts.describeLine(old))}</s><br><strong>${escapeHtml(workouts.describeLine(line))}</strong></p>
    <button id="keep-own" class="btn btn-secondary btn-block mt-4">Only this exercise, week ${week}</button>
    <button id="change-progression" class="btn btn-primary btn-block mt-2">The progression${length === 1 ? '' : ` (${length} exercises)`}, week ${week}</button>
    <p class="mt-2">${escapeHtml(progression.scheme.name)}${source === String(week) ? '' : `: week ${week} repeats week ${source}, so every week that does changes too`}</p>`);
  document.getElementById('keep-own').onclick = keep;
  document.getElementById('change-progression').onclick = () => {
    const result = workouts.changeProgression(progression, state.links, line);
    const profile = { ...state, links: result.links, customExercises: withLine(line) };
    const own = [...schemes.filter((s) => !result.schemes.some((x) => x.id === s.id)), ...result.schemes];
    const plan = workouts.planWorkouts(profile, PROGRAM, workouts.resolveProfile(profile, PROGRAM, own), { only: progression.users, sets: progression.place.source });
    const others = plan.changes.length;
    finishProgression(result, plan.data.customExercises, `Progression updated${others ? `, and ${others} more ${others === 1 ? 'workout' : 'workouts'}` : ''}${plan.kept.length ? `. ${plan.kept.length} already logged, left alone` : ''}`);
  };
  return true;

  function withLine(changed) {
    const day = getExercises(week, dayIdx).with(exIdx, changed);
    return { ...state.customExercises, [`${week}-${dayIdx}`]: day };
  }
}

// Another progression changes the exercise's other workouts too, so those are shown first.
function reviewConnection(result, line) {
  const { workouts, progression, schemes, week, dayIdx, exIdx } = state.editing;
  // The note and the other fields of the form are kept; the sets come from the new progression.
  const { sets, reps, intensity, type, percent, rpe, targetKg, percentOfTop: part } = getExercises(week, dayIdx)[exIdx];
  const kept = { ...line, sets, reps, intensity, type, percent, rpe, targetKg: targetKg ?? null, ...(part === undefined ? {} : { percentOfTop: part }) };
  const customExercises = { ...state.customExercises, [`${week}-${dayIdx}`]: getExercises(week, dayIdx).with(exIdx, kept) };
  const profile = { ...state, links: result.links, customExercises };
  const resolved = workouts.resolveProfile(profile, PROGRAM, [...schemes, ...result.schemes]);
  const plan = workouts.planWorkouts(profile, PROGRAM, resolved, { only: [progression.exercise.id] });
  askInModal('Change progression?', `
    <p>${escapeHtml(progression.exercise.name)} will follow <strong>${escapeHtml(resolved.schemes.find((s) => s.id === (result.links[progression.exercise.id]?.schemeId ?? document.getElementById('edit-scheme').value)).name)}</strong>.</p>
    <div class="workout-changes">
      ${plan.changes.length ? workouts.changesHtml(plan.changes, resolved.exercises) : '<p>No workouts change.</p>'}
      ${plan.kept.length ? `<h2>Already logged, so left alone</h2>${workouts.changesHtml(plan.kept, resolved.exercises)}` : ''}
    </div>
    <button id="confirm-progression" class="btn btn-primary btn-block mt-4">Change progression</button>`);
  document.getElementById('confirm-progression').onclick = () => finishProgression(result, plan.data.customExercises, 'Progression changed', { logs: plan.data.logs, workoutsUndo: plan.undo });
}

// ========== DOING A WEEK AGAIN ==========
let lastRepeat = null; // { profileId, week, undo }, since the app was opened

function askRepeat() {
  const { workouts, progression, schemes, week, dayIdx, exIdx } = state.editing;
  const plan = workouts.repeatWeek(state, PROGRAM, schemes, [week, dayIdx, exIdx]);
  if (plan.logged) { showToast(workouts.loggedText(plan), 5000); return; }
  askInModal(`Repeat week ${week}?`, `${workouts.repeatHtml(plan, week, progression.resolved.exercises)}
    ${plan.changes.length ? `<button id="confirm-repeat" class="btn btn-primary btn-block mt-4">Repeat week ${week}</button>` : ''}`);
  document.getElementById('confirm-repeat')?.addEventListener('click', () => {
    const { profileId } = state;
    saveMoved(plan.data);
    lastRepeat = { profileId, week, undo: plan.undo, workouts };
    showToast(`Week ${week} comes again in week ${week + 1}`, 6000, { label: 'Undo', run: () => { if (state.profileId === profileId) undoRepeated(); } });
  });
}

function undoRepeated() {
  const data = lastRepeat?.workouts.undoRepeat(state, lastRepeat.undo);
  if (data) saveMoved(data);
  else closeModal();
  lastRepeat = null;
  showToast(data ? 'The weeks are as they were' : 'Those days have changed since, so nothing was undone', 4000);
}

function saveMoved(data) {
  forgetRows();
  saveTargets(data);
  if (!document.getElementById('modal-overlay').classList.contains('hidden')) closeModal();
  render();
}

// The second step of a form: a question in the same window. Closing it changes nothing.
function askInModal(title, html) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = html;
  document.getElementById('modal-save').classList.add('hidden');
}

function finishProgression({ links, schemes }, customExercises, message, more = {}) {
  forgetRows();
  flushPendingSave();
  const data = { links, customExercises, ...more };
  state.links = links;
  state.customExercises = customExercises;
  if (more.logs) state.logs = more.logs;
  schemes.forEach((s) => window.Firebase.saveScheme(state.user.uid, s));
  if (progressions) progressions.schemes = [...progressions.schemes.filter((s) => !schemes.some((x) => x.id === s.id)), ...schemes];
  window.Firebase.saveProfileData(state.user.uid, state.profileId, data, { waitForServer: false });
  closeModal();
  render();
  showToast(message);
}

function openAddModal(week, dayIdx) {
  state.editing = { week, dayIdx, mode: 'add' };

  document.getElementById('modal-title').textContent = 'Add Exercise';
  document.getElementById('modal-body').innerHTML = exerciseFormFieldsHtml({ sets: '3', reps: '10-12', intensity: 'RPE 7', type: 'rpe' });

  wireExerciseFormFieldListeners();

  openModalOverlay();
  showProgressionsToAdd(state.editing);
}

// Without one the exercise is added to this day only, as it's filled in. With one the progression says what its sets are.
async function showProgressionsToAdd(editing) {
  try {
    const schemes = await window.Firebase.listSchemes(state.user.uid);
    const workouts = await import('./workouts.js');
    if (state.editing !== editing) return;
    const resolved = workouts.resolveProfile(state, PROGRAM, schemes);
    Object.assign(editing, { workouts, schemes, resolved });
    const { week } = editing;
    document.getElementById('add-progression').innerHTML = `
      <div class="form-group">
        <label for="add-scheme">Progression</label>
        <select id="add-scheme"><option value="">None, only this day</option>${schemeOptions(workouts, resolved, schemes)}</select>
        <p class="note hidden" id="add-scheme-note">It decides the sets, reps and RPE, ${week > 1 ? `from week ${week} on` : 'in every week it has'}. You see them before anything is added.</p>
      </div>`;
    document.getElementById('add-scheme').addEventListener('change', (e) => {
      const picked = !!e.target.value;
      for (const id of ['edit-sets-group', 'edit-intensity-group', 'edit-target-group', 'edit-type-group']) document.getElementById(id).classList.toggle('hidden', picked);
      document.getElementById('edit-lift-group').classList.toggle('hidden', picked || state.trackSbd === false);
      document.getElementById('add-scheme-note').classList.toggle('hidden', !picked);
    });
  } catch (e) {
    console.warn('Could not load the progressions', e);
  }
}

// line: what was filled in. saveRest: saves the fields that count for the exercise as a whole.
function reviewAdding(line, saveRest) {
  const { workouts, schemes, resolved, week, dayIdx } = state.editing;
  const plan = workouts.addWithProgression(state, PROGRAM, schemes, { week, dayIdx, line, schemeId: document.getElementById('add-scheme').value });
  if (plan.error) { showToast(plan.error, 5000); return; }
  if (!plan.changes.length) { showToast(`That progression has nothing from week ${week} on`, 4000); return; }
  askInModal(`Add ${plan.exercise}?`, `${workouts.addHtml(plan, resolved.exercises)}
    <button id="confirm-add" class="btn btn-primary btn-block mt-4">Add exercise</button>`);
  document.getElementById('confirm-add').onclick = () => {
    const { profileId } = state;
    saveRest();
    finishProgression({ links: plan.data.links, schemes: plan.schemes }, plan.data.customExercises, '');
    showToast('Exercise added', 6000, { label: 'Undo', run: () => {
      if (state.profileId !== profileId) return;
      const data = workouts.undoAdd(state, plan.undo);
      if (data) saveMoved(data);
      showToast(data ? `${plan.exercise} is taken out again` : 'Those days have changed since, so nothing was undone', 4000);
    } });
  };
}

function openModalOverlay() {
  document.getElementById('modal-overlay').classList.remove('hidden');
  if (document.getElementById('edit-note')) growNote();
  pushHistoryEntry();
}

function performCloseModal() {
  document.getElementById('modal-overlay').classList.add('hidden');
  document.getElementById('modal-save').classList.remove('hidden');
  document.getElementById('modal-save').textContent = 'Save';
  const wasManagingTrackedLifts = state.editing && state.editing.mode === 'manage-tracked-lifts';
  state.editing = null;
  if (wasManagingTrackedLifts) render(); // reflect any tracked-lift deletions on the Progress chart underneath
}

function closeModal() {
  performCloseModal();
  consumeHistoryEntry();
}

// saveModal() dispatches to one of three unrelated domains, based on what kind of
// modal is currently open - each is otherwise independent, sharing no logic beyond
// reading state.editing.mode and calling closeModal().
function saveModal() {
  if (!state.editing) return;
  const mode = state.editing.mode;

  if (mode === 'plate-count') return saveModalPlateCount();
  if (mode === 'new-custom-profile') return saveModalNewCustomProfile();
  if (mode === 'new-profile' || mode === 'rename-profile' || mode === 'duplicate-profile' ||
      mode === 'save-blueprint' || mode === 'rename-blueprint') return saveModalProfileName();
  saveModalExercise();
}

function saveModalPlateCount() {
  const denom = state.editing.denom;
  const returnToSettings = state.editing.returnToSettings;
  const unlimited = document.getElementById('plate-unlimited-input').checked;
  const countVal = Math.max(0, parseInt(document.getElementById('plate-count-input').value, 10) || 0);
  getActivePlates()[denom] = { count: countVal, unlimited };
  saveState();
  closeModal();
  if (returnToSettings) openPlateSettingsModal();
  if (state.view === 'plates') refreshPlateCalcDisplay();
  if (state.view !== 'plates' && !returnToSettings) render();
}

function saveModalProfileName() {
  const profileName = document.getElementById('profile-name').value.trim();
  if (!profileName) {
    showToast('Name is required');
    return;
  }
  const mode = state.editing.mode;
  if (mode === 'new-profile') {
    const blueprintId = document.getElementById('new-profile-blueprint').value;
    createProfileHandler(profileName, blueprintId);
  } else if (mode === 'rename-profile') {
    renameProfileHandler(state.editing.id, profileName);
  } else if (mode === 'duplicate-profile') {
    duplicateProfileHandler(profileName);
  } else if (mode === 'save-blueprint') {
    saveBlueprintHandler(state.editing.id, profileName);
  } else if (mode === 'rename-blueprint') {
    renameBlueprintHandler(state.editing.id, profileName);
  }
  closeModal();
}

function saveModalNewCustomProfile() {
  const name = document.getElementById('profile-name').value.trim();
  if (!name) {
    showToast('Name is required');
    return;
  }
  const includeSbd = document.getElementById('custom-profile-sbd').checked;
  let weekTitles = {};
  if (!includeSbd) {
    for (let i = 1; i <= 9; i++) {
      const val = document.getElementById(`custom-week-name-${i}`).value.trim();
      if (val) weekTitles[i] = val;
    }
  }
  createCustomProfileHandler(name, includeSbd, weekTitles);
  closeModal();
}

function saveModalExercise() {
  const { week, dayIdx, exIdx, mode } = state.editing;

  const name = document.getElementById('edit-name').value.trim();
  if (!name) {
    document.querySelector('.form-more').open = true;
    showToast('Name is required');
    return;
  }

  const sets = document.getElementById('edit-sets').value.trim();
  const reps = document.getElementById('edit-reps').value.trim();
  const intensity = document.getElementById('edit-intensity').value.trim();
  const note = document.getElementById('edit-note').value.trim();
  const lift = document.getElementById('edit-lift').value || null;
  const type = document.getElementById('edit-type').value;
  let percent = null;
  let rpe = null;

  if (type === 'percentage') {
    percent = parseFloat(document.getElementById('edit-percent').value);
    if (isNaN(percent)) percent = null;
  } else if (type === 'rpe' && intensity) {
    const match = intensity.toUpperCase().match(/RPE\s*([\d.]+)/);
    if (match) rpe = parseFloat(match[1]);
    if (isNaN(rpe)) rpe = null;
  }

  const trackedSel = document.getElementById('edit-tracked').value;
  let trackedId = null;
  if (trackedSel === '__new__') {
    const newLabel = document.getElementById('edit-tracked-new-name').value.trim();
    if (!newLabel) {
      document.querySelector('.form-more').open = true;
      showToast('Enter a name for the new tracked lift');
      return;
    }
    trackedId = createTrackedLift(newLabel);
  } else if (trackedSel) {
    trackedId = trackedSel;
  }

  const decimal = (id) => parseFloat(document.getElementById(id).value.replace(',', '.'));
  const target = decimal('edit-target');
  const topPart = decimal('edit-top');
  const newEx = { name, sets, reps, intensity, note, type, lift, percent, rpe, trackedId };
  const exercises = getExercises(week, dayIdx);
  const old = mode === 'edit' ? exercises[exIdx] : {};
  if (target > 0 || old.targetKg != null) newEx.targetKg = target > 0 ? target : null;
  if (topPart > 0 || percentOfTop(old) != null) newEx.percentOfTop = topPart > 0 ? topPart / 100 : null;

  if (mode === 'add' && document.getElementById('add-scheme')?.value) {
    const { machinePicked, machineId } = state.editing;
    const e1rm = decimal('edit-e1rm');
    const { checked, defaultChecked } = document.getElementById('edit-sides');
    const exercise = exerciseName(name);
    reviewAdding({ name, note, trackedId }, () => {
      if (trackedSel === '__new__') saveState();
      saveE1rm(exercise, e1rm, mode);
      if (machinePicked) chooseMachine(exercise, machineId);
      if (checked !== defaultChecked) saveEachSide(exercise, checked);
    });
    return;
  }

  if (mode === 'edit' && ['sets', 'reps'].some((f) => String(newEx[f] ?? '') !== String(old[f] ?? ''))) writeOutSets(getLogKey(week, dayIdx, exIdx));
  if (!lift) saveE1rm(name, decimal('edit-e1rm'), mode);
  if (!lift && mode === 'edit') {
    saveJump(name, jumpInForm());
    saveOwned();
  }
  if (!lift && mode === 'edit') saveEarning(name, !!document.getElementById('edit-earning').checked, !!document.getElementById('edit-whole').checked, decimal('edit-step'));
  if (!lift && state.editing.machinePicked) chooseMachine(name, state.editing.machineId);
  const sides = document.getElementById('edit-sides');
  const lostByRename = mode === 'edit' && name !== old.name && sides.checked && !isEachSide(newEx);
  if (!lift && (sides.checked !== sides.defaultChecked || lostByRename)) saveEachSide(name, sides.checked);
  if (trackedSel === '__new__') saveState();
  if (mode === 'edit' && saveWithProgression(newEx, old)) return;

  if (mode === 'edit') {
    exercises[exIdx] = newEx;
  } else {
    exercises.push(newEx);
  }

  setExercises(week, dayIdx, exercises);
  closeModal();
  render();
  showToast(mode === 'edit' ? 'Exercise updated' : 'Exercise added');
}

// Saved by itself, only when it changes. An empty field in the Add form says nothing about an exercise that already has one.
function saveE1rm(name, value, mode) {
  const key = exerciseName(name);
  const kg = value > 0 ? value : null;
  if ((state.e1rms[key] ?? null) === kg || (mode === 'add' && !kg)) return;
  const { [key]: _, ...others } = state.e1rms;
  state.e1rms = kg ? { ...others, [key]: kg } : others;
  window.Firebase.saveProfileData(state.user.uid, state.profileId, { e1rms: state.e1rms }, { waitForServer: false });
}

// Saved by itself, only when it changes. Turning it off keeps the step and what's needed to go back.
function saveEarning(name, on, whole, value) {
  const key = exerciseName(name);
  const before = state.earning[key];
  const step = value > 0 ? Math.min(value, 50) : null;
  if (on === !!before?.on && whole === !!before?.whole && step === (before?.step ?? null)) return;
  state.earning = { ...state.earning, [key]: { raised: {}, ...before, on, whole, step } };
  window.Firebase.saveProfileData(state.user.uid, state.profileId, { earning: state.earning }, { waitForServer: false });
}

function deleteExercise() {
  if (!state.editing || state.editing.mode !== 'edit') return;
  if (!confirm('Delete this exercise?')) return;

  const { week, dayIdx, exIdx } = state.editing;
  let exercises = getExercises(week, dayIdx);
  const oldLength = exercises.length;
  exercises.splice(exIdx, 1);
  setExercises(week, dayIdx, exercises);

  // Logs are keyed by array index, so every exercise after the deleted one shifts
  // down by one slot too - without this, a later exercise would silently inherit
  // whatever log used to belong to the one that came right after it.
  for (let i = exIdx; i < oldLength - 1; i++) {
    const nextKey = getLogKey(week, dayIdx, i + 1);
    const key = getLogKey(week, dayIdx, i);
    if (state.logs[nextKey]) state.logs[key] = state.logs[nextKey];
    else delete state.logs[key];
  }
  delete state.logs[getLogKey(week, dayIdx, oldLength - 1)];
  saveState();
  closeModal();
  render();
  showToast('Exercise deleted');
}

function resetDayCustom(week, dayIdx) {
  if (!confirm('Reset this day to the original program exercises? Custom changes and this day\'s logs for custom slots will be lost.')) return;
  const key = `${week}-${dayIdx}`;
  delete state.customExercises[key];
  forgetRows(`${week}-${dayIdx}-`);
  // Optionally clear logs for this day
  Object.keys(state.logs).forEach(k => {
    if (k.startsWith(`${week}-${dayIdx}-`)) delete state.logs[k];
  });
  saveState();
  render();
  showToast('Day reset to default');
}

// ========== WARMUP CALCULATOR (session-only, not persisted) ==========
function generateWarmup(week, dayIdx, exIdx, scheme, defaultWeight) {
  const key = getLogKey(week, dayIdx, exIdx);
  state.warmups[key] = { scheme, targetWeight: defaultWeight, expanded: true };
  render();
}

function recalibrateWarmup(week, dayIdx, exIdx, value) {
  const key = getLogKey(week, dayIdx, exIdx);
  const w = state.warmups[key];
  if (!w) return;
  const parsed = parseFloat(value);
  if (!isNaN(parsed)) w.targetWeight = parsed;
  render();
}

function toggleWarmupExpanded(week, dayIdx, exIdx) {
  const w = state.warmups[getLogKey(week, dayIdx, exIdx)];
  if (!w) return;
  w.expanded = !w.expanded;
  render();
}

function toggleAllWarmupsForDay(week, dayIdx) {
  const keys = Object.keys(state.warmups).filter((k) => k.startsWith(`${week}-${dayIdx}-`));
  const anyExpanded = keys.some((k) => state.warmups[k].expanded);
  keys.forEach((k) => { state.warmups[k].expanded = !anyExpanded; });
  render();
}

function resetWarmupsForDay(week, dayIdx) {
  Object.keys(state.warmups).forEach((k) => {
    if (k.startsWith(`${week}-${dayIdx}-`)) delete state.warmups[k];
  });
  render();
}

// ========== PLATE CALCULATOR SETTINGS ==========
function openPlateSettingsModal() {
  const unit = getPlateUnit();
  const barbellOptions = unit === 'kg' ? BARBELL_OPTIONS_KG : BARBELL_OPTIONS_LB;
  const currentBarbell = getBarbellWeight();
  const denoms = getPlateDenoms();
  const plates = getActivePlates();
  const visuals = getPlateVisual();

  beginInfoModal({ mode: 'plate-settings' }, 'Barbell & Plates');
  document.getElementById('modal-body').innerHTML = `
    <div class="form-group">
      <label>Barbell (${unit})</label>
      <div class="choice-row">
        ${barbellOptions.map((b) => `<button class="choice-btn ${b === currentBarbell ? 'active' : ''}" onclick="setBarbellWeight(${b})">${b}</button>`).join('')}
      </div>
    </div>
    <div class="form-group">
      <label>Collars</label>
      <div class="choice-row">
        <button class="choice-btn ${!state.plateSettings.collars ? 'active' : ''}" onclick="setCollars(false)">Off</button>
        <button class="choice-btn ${state.plateSettings.collars ? 'active' : ''}" onclick="setCollars(true)">${state.rounding}</button>
      </div>
    </div>
    <div class="form-group">
      <label>Total available plates (${unit})</label>
      <div class="plate-list">
        ${denoms.map((d) => {
          const info = plates[d] || { count: 0, unlimited: true };
          const v = visuals[d] || {};
          const swatchStyle = `background:${v.color || '#888'};${v.border ? `border:2px solid ${v.border};` : ''}`;
          return `
            <button class="plate-list-row" onclick="openPlateCountModal(${d},true)">
              <span class="plate-swatch-label"><span class="plate-swatch" style="${swatchStyle}"></span>${d} ${unit}</span>
              <span>${info.unlimited ? '∞' : 'x' + info.count}</span>
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `;
  openModalOverlay();
}

function setBarbellWeight(val) {
  if (getPlateUnit() === 'kg') state.plateSettings.barbellKg = val;
  else state.plateSettings.barbellLb = val;
  saveState();
  openPlateSettingsModal();
  if (state.view === 'plates') refreshPlateCalcDisplay();
}

function setCollars(val) {
  state.plateSettings.collars = val;
  saveState();
  openPlateSettingsModal();
  if (state.view === 'plates') refreshPlateCalcDisplay();
}

function openPlateCountModal(denom, returnToSettings) {
  const plates = getActivePlates();
  const info = plates[denom] || { count: 0, unlimited: true };
  state.editing = { mode: 'plate-count', denom, returnToSettings };

  document.getElementById('modal-title').textContent = 'Total available plates';
  document.getElementById('modal-body').innerHTML = `
    <p style="text-align:center;font-size:1.3rem;font-weight:700;margin-bottom:16px;">${denom} ${getPlateUnit()}</p>
    <div class="form-group">
      <label>Total count you own (both sides)</label>
      <input type="text" inputmode="numeric" id="plate-count-input" value="${info.count}" ${info.unlimited ? 'disabled' : ''} />
    </div>
    <label class="unlimited-toggle">
      <input type="checkbox" id="plate-unlimited-input" ${info.unlimited ? 'checked' : ''}
        onchange="document.getElementById('plate-count-input').disabled = this.checked;" />
      <span>Unlimited</span>
    </label>
  `;
  document.getElementById('modal-save').textContent = 'Update';
  document.getElementById('modal-save').classList.remove('hidden');
  openModalOverlay();
  if (!info.unlimited) document.getElementById('plate-count-input').focus();
}

// ========== EVENT LISTENERS ==========
document.addEventListener('focusin', (e) => {
  if (e.target.tagName === 'INPUT' && (e.target.inputMode === 'decimal' || e.target.inputMode === 'numeric')) e.target.select();
});

document.addEventListener('click', (e) => {
  if (state.openProfileMenuId && !e.target.closest('.profile-menu-wrap')) {
    state.openProfileMenuId = null;
    render();
  }
});

document.getElementById('btn-back').addEventListener('click', goBack);

document.getElementById('btn-home').addEventListener('click', goHome);

document.getElementById('btn-setup').addEventListener('click', goSetup);
document.getElementById('btn-profile').addEventListener('click', goProfiles);
document.getElementById('btn-plates').addEventListener('click', goPlates);
document.getElementById('btn-warmup').addEventListener('click', goWarmupCalc);
document.getElementById('btn-progress').addEventListener('click', goProgress);
document.getElementById('btn-rpe').addEventListener('click', goRpeCalc);
document.getElementById('btn-exit-shared').addEventListener('click', exitSharedView);
document.getElementById('import-profile-input').addEventListener('change', handleImportFileSelected);

document.getElementById('modal-close').addEventListener('click', closeModal);
document.getElementById('modal-cancel').addEventListener('click', closeModal);
document.getElementById('modal-save').addEventListener('click', saveModal);

document.getElementById('modal-overlay').addEventListener('click', (e) => {
  if (e.target === document.getElementById('modal-overlay')) closeModal();
});

// ========== INIT ==========
function waitForFirebase() {
  if (window.__firebaseReady) return Promise.resolve();
  return new Promise((resolve) => {
    window.addEventListener('firebase-ready', () => resolve(), { once: true });
  });
}

async function loadUserProfileContext(uid) {
  const userData = await window.Firebase.ensureUserDoc(uid, state.user.email);
  let profileId = userData.currentProfileId || null;
  if (userData.theme) applyTheme(userData.theme);
  // Pick up a theme chosen on another device while this one is open.
  stopWatchingUserDoc();
  state.userDocUnsubscribe = window.Firebase.watchUserDoc(uid, (data) => {
    if (data.theme && data.theme !== currentTheme()) { applyTheme(data.theme); render(); }
  });

  if (!profileId) {
    profileId = await window.Firebase.createFirstProfileIfNeeded(uid);
  }
  if (!profileId) {
    const existing = await window.Firebase.listProfiles(uid);
    profileId = existing[0]?.id || null;
  }

  if (profileId) {
    await subscribeToProfile(profileId);
  } else {
    state.profileId = null;
  }
  state.profiles = await window.Firebase.listProfiles(uid, { preferCache: true });
  refreshProfileListInBackground(uid);
  if (state.view === 'auth') {
    state.view = 'home';
    state.viewHistory = [];
  }
  if (!IS_NATIVE) reopenBoardAfterReload(uid);
  watchMachines(uid);
  watchExerciseDetails(uid);
  loadProgressions();
}

// Startup shows the cached profile list immediately; this picks up changes made on other devices.
function refreshProfileListInBackground(uid) {
  window.Firebase.listProfiles(uid)
    .then((profiles) => {
      if (state.user?.uid !== uid) return;
      state.profiles = profiles;
      if (state.view === 'profiles') render();
    })
    .catch((e) => console.warn('Background profile list refresh failed', e));
}

// Opens the profile a share link points to. Works signed in or not.
async function loadSharedProfileContext() {
  const { code } = state.sharedView;
  stopWatchingProfile();
  state.readOnly = true;
  state.sharedView.problem = null;
  try {
    const [data] = await Promise.all([code ? window.Firebase.loadSharedProfile(code) : null, loadMachineMath()]);
    if (!data) throw Object.assign(new Error('Shared profile not found'), { code: 'permission-denied' });
    state.view = 'home';
    applySharedProfileData(data);
    state.profileUnsubscribe = window.Firebase.watchSharedProfile(code, applySharedProfileData, showSharedProfileProblem);
  } catch (e) {
    console.warn('Could not load shared profile', e);
    showSharedProfileProblem(e);
  }
}

function applySharedProfileData(data) {
  state.sharedView.profileName = data.name || 'Shared Profile';
  applyProfileData(data);
  state.machineList = machineMath && Array.isArray(data.machineList) ? data.machineList.map(machineMath.cleanMachine) : null;
  render();
}

// The server refuses the same way for a wrong link and for sharing that is (or was just) turned off.
function showSharedProfileProblem(e) {
  stopWatchingProfile();
  state.sharedView.problem = e?.code === 'permission-denied' ? 'not-shared' : 'connection';
  applyProfileData({}); // don't keep the profile around once access has ended
  state.machineList = null;
  performCloseModal();
  render();
}

function renderSharedProfileProblem() {
  const notShared = state.sharedView.problem === 'not-shared';
  mainEl.innerHTML = `
    <div class="empty-state">
      <p>${notShared ? "This profile isn't shared" : "Couldn't load the shared profile"}</p>
      <p class="note mt-2">${notShared ? 'The link may be wrong, or its owner has turned sharing off. Ask them for a new link.' : 'Check your connection and try again.'}</p>
      ${notShared ? '' : '<button class="btn btn-primary mt-4" onclick="location.reload()">Try Again</button>'}
      <button class="btn btn-secondary mt-4" onclick="exitSharedView()">${state.user ? 'Go to My Profiles' : 'Go to Anvil'}</button>
    </div>
  `;
}

// Starts over without the share link: nothing of the shared profile stays behind, and the app opens the person's
// own Home, or the sign-in screen.
function exitSharedView() {
  stopWatchingProfile();
  location.replace(location.pathname);
}

async function init() {
  applyTheme(currentTheme());
  try {
    const res = await fetch('program_data.json');
    PROGRAM = await res.json();
  } catch (e) {
    console.error('Failed to load program data', e);
    mainEl.innerHTML = `<div class="empty-state"><p>Failed to load program data.</p></div>`;
    return;
  }

  const shareParams = new URLSearchParams(location.search);
  if (shareParams.has('share')) {
    state.sharedView = { code: shareParams.get('share'), profileName: '' };
  } else if (shareParams.has('shareUid')) {
    state.sharedView = { code: null, profileName: '' }; // a link from before 1.5.0: explain that it has ended
  }

  render();
  // Startup keeps waiting either way; this just replaces an endless spinner with an explanation and a way out.
  const slowStartupTimer = setTimeout(showSlowStartupMessage, 15000);
  await waitForFirebase();
  // Profile and blueprint changes return once saved on the device and sync in the background (see applyLocally in
  // firebase-init.js), so a change the server later rejects is reported here rather than by the action itself.
  window.Firebase.onWriteError(() => showToast('A change could not be saved to your account. Please try again.'));

  window.Firebase.onAuthChange(async (user) => {
    state.user = user;
    state.authReady = true;
    state.authError = '';

    try {
      if (state.sharedView) {
        await loadSharedProfileContext();
      } else if (user) {
        await loadUserProfileContext(user.uid);
      } else {
        stopWatchingUserDoc();
        stopWatchingProfile();
        stopWatchingMachines();
        state.detailsUnsubscribe?.();
        state.detailsUnsubscribe = null;
        state.exerciseDetails = {};
        state.profileId = null;
        state.profiles = [];
        state.view = 'auth';
        resetNavigationToRoot();
      }
    } catch (e) {
      console.error('Failed to load profile data', e);
      state.view = 'auth';
      state.authError = 'Something went wrong loading your data. Please try signing in again.';
    }
    clearTimeout(slowStartupTimer);
    state.authBusy = false;
    render();
  });
}

function showSlowStartupMessage() {
  mainEl.innerHTML = `
    <div class="empty-state">
      <p>Loading…</p>
      <p class="note mt-2">This is taking longer than usual. Check your connection — the app will keep trying.</p>
      <button class="btn btn-secondary mt-4" onclick="location.reload()">Retry</button>
    </div>
  `;
}

// A new version takes over the service worker mid-session. Reloading at a random moment would
// lose the user's place (e.g. mid-workout in a Day view), so wait until they're on a root screen.
let updateReady = false;

function applyUpdateIfSafe() {
  if (!updateReady || pendingSave) return; // a waiting edit renders again once saved, which retries this
  const modalOpen = !document.getElementById('modal-overlay').classList.contains('hidden');
  const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
  if ((state.view === 'home' || state.view === 'auth') && !modalOpen && !typing) {
    updateReady = false;
    location.reload();
  }
}

let nativePluginCache = null;
function nativePlugins() {
  nativePluginCache ??= {
    Filesystem: window.Capacitor.registerPlugin('Filesystem'),
    Share: window.Capacitor.registerPlugin('Share'),
    PictureConverter: window.Capacitor.registerPlugin('PictureConverter')
  };
  return nativePluginCache;
}

// The Android app ships its files inside the app, so it has no use for the service worker (and its update logic).
if ('serviceWorker' in navigator && !IS_NATIVE) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return; // first install, not an update
    updateReady = true;
    applyUpdateIfSafe();
  });
  // An installed PWA resumed from the background doesn't navigate, so it never checks for updates on its own.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      navigator.serviceWorker.getRegistration().then((reg) => reg?.update()).catch(() => {});
    }
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker registration failed', e));
  });
}

init();
