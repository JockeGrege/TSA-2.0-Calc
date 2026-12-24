// The board: a full-screen map of a profile's exercises and the progression schemes they follow. app.js loads this file
// when the board is opened. On a phone it has the same functions, with a menu for the buttons and the details from below.
import {
  BLOCK_WEEKS, blockWeeks, copyScheme, defaultStep, describeGroup, escapeHtml as esc, keepsWeight, METHODS, nameInList, newScheme, originalLibrary, parseNote, parseNumber, resolveProfile, ruleText, splitName, testGroup
} from './library.js';
import { adoptScheme, changesHtml, connectExercises, loggedText, planWorkouts, renameExercise, repeatHtml, repeatWeek, setTarget, undoRepeat, undoWorkouts } from './workouts.js';
import { closeEditor, closeList, openEditor, phone, selectName, showList, showWaiting } from './scheme-editor.js';

const CARD_W = 250;
const CARD_H = { exercise: 64, scheme: 104 };
const GAP = 14;            // between cards above each other
const ROW_GAP = 30;        // between schemes
const ARROW_W = 110;       // between an exercise and its scheme
const PAIR_W = CARD_W * 2 + ARROW_W;
const BLOCK_GAP = 130;     // between blocks next to each other
const ORIGINAL_ROWS = 8;   // per column
const HEAD_H = 56;         // a block's title and the space below it
const TITLE_H = 34;
const GRID = { col: CARD_W + ARROW_W, row: 124 }; // what Organize lines the cards up with
const ZOOM = { min: 0.25, max: 1.75 };
const PHONE_MIN_ZOOM = 0.1; // or a whole board doesn't fit

const BLOCKS = [
  { id: 'armwrestling', title: 'Armwrestling' },
  { id: 'accessory', title: 'Other' },
  { id: 'original', title: 'TSA originals' }
];
// Colours follow the progression: each group has one, and a scheme can have its own.
export const COLORS = {
  red: '#ef5350', orange: '#fb8c3c', green: '#4cc38a', teal: '#2bbfb3', blue: '#5b9dff',
  indigo: '#8b8cf8', purple: '#b983f5', pink: '#ee78b4', stone: '#a8a29e'
};
const GROUP_COLORS = { original: 'red', armwrestling: 'teal', accessory: 'blue' };
const SYMBOLS = [
  ['#ffd54a', '<circle cx="8" cy="8" r="6"/>'],
  ['#ff8ad1', '<path d="M8 1.5 15 14H1z"/>'],
  ['#8ee6ff', '<path d="M8 .8 15.2 8 8 15.2.8 8z"/>'],
  ['#b6f26b', '<rect x="2" y="2" width="12" height="12" rx="1.5"/>'],
  ['#ffab6b', '<path d="m8 .8 2.1 4.7 5.1.5-3.9 3.4 1.2 5L8 11.8l-4.5 2.6 1.2-5L.8 6l5.1-.5z"/>'],
  ['#d7b8ff', '<path d="M4.3 1.5h7.4L15.4 8l-3.7 6.5H4.3L.6 8z"/>']
];
const MORE = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
const LOCK = '<svg class="board-lock" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" role="img" aria-label="Can\'t be changed"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

// The board's own stylesheet comes with it, and is in place before the board is first shown.
if (typeof document !== 'undefined') {
  await new Promise((resolve) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'board.css', onload: resolve, onerror: resolve });
    document.head.appendChild(link);
  });
}

// On a narrow screen the details come from below, over part of the board. phone: any small screen, also on its side.
const sheet = globalThis.matchMedia?.('(max-width: 699px)') ?? { matches: false };
const touchFirst = globalThis.matchMedia?.('(pointer: coarse)') ?? { matches: false };

let root = null;
let app = null;            // what app.js passed to open()
let graph = null;          // { exercises, schemes, links, positions, blocks, symbols }
let profile = null;        // the profile shown
let ownSchemes = null;     // the person's own schemes, the same for every profile
let colors = null;         // { groups, schemes }: colours that were changed
let details = null;        // { exerciseId: { name, note, category, sides } }, what the person filled in
let editing = null;        // id of the scheme on the Progressions page
let drafts = new Map();    // worked-out scheme's id -> the id it gets once it's edited
let layoutTimer = null;
let selected = null;       // what the panel shows: a card's id or 'colors'
let chosen = new Set();    // the selected cards
let picking = false;       // touch: each tap adds a card to the selection or takes it out
let touching = false;      // the board was last touched with a finger, not a mouse
let connecting = null;     // { ids, sticky }: an arrow being dragged to another scheme, for these exercises
let view = { x: 0, y: 0, zoom: 1 };
let profileId = null;
let show = '';             // the filter, one of FILTERS
let loads = 0;             // numbers the loads, so a slow one can't replace a later choice

// What was open when the page was left, for a reload or a visit to Machines: { profileId, view, show, selected, editing }.
const SESSION_KEY = 'anvil-board';
function remember() {
  if (!root || root.classList.contains('hidden')) return;
  const editedFrom = [...drafts].find(([, id]) => id === editing)?.[0];
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ profileId, view, show, selected, editing: editedFrom || editing })); } catch (e) { /* it then starts fresh */ }
}
function remembered() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch (e) { return null; }
}

// options: { profiles, profileId, program, resume, loadProfile(id), saveLayout(id, positions), saveLinks(id, links),
//   saveWorkouts(id, data), weightFromE1rm(e1rm, set, jump), toJump(kg, jump), standardJump, jumpChoices(plateSettings, current), estimate1RM(weight, reps, rpe), machines(), settingFor(machine, real), openPicture(machine),
//   openMachines(), newMachine(choose(id)), toast(text, ms, action), listSchemes(), saveScheme(scheme), deleteScheme(id), loadDetails(),
//   saveDetails(exerciseId, details), loadColors(),
//   saveColors(colors), openPage('scheme'), onClose() }. exerciseId: the card to open on, or null. resume: as it was before the page was reloaded.
export async function open(options) {
  app = options;
  if (!root) build();
  root.classList.remove('hidden');
  document.body.classList.add('board-open');
  const before = options.resume ? remembered() : null;
  const startId = app.profiles.some((p) => p.id === before?.profileId) ? before.profileId : app.profileId;
  show = before?.show ?? '';
  root.querySelector('#board-show').value = show;
  root.querySelector('#board-search').value = '';
  const choice = root.querySelector('#board-profile');
  choice.innerHTML = app.profiles.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}${p.hidden ? ' (hidden)' : ''}</option>`).join('');
  choice.value = startId;
  ownSchemes = null;
  colors = null;
  details = null;
  editing = before?.editing ?? null;
  await load(startId);
  if (before?.view && profile) { view = before.view; applyView(); }
  if (page === 'scheme' && profile) showEditor();
  else if (before) { if (graph?.positions[before.selected]) select(before.selected); }
  else if (options.exerciseId && graph?.positions[options.exerciseId]) { select(options.exerciseId); centreOn([options.exerciseId]); }
}

export function close() {
  if (!root) return;
  remember();
  closeEditor();
  leaveNote();
  saveLayoutNow();
  closeMenu();
  stopConnecting();
  root.querySelectorAll('dialog').forEach((d) => d.close());
  editing = null;
  page = null;
  fitToKeyboard();
  root.classList.add('hidden');
  document.body.classList.remove('board-open');
  loads++;
}

// The phone's back button closes what's on top of the page first. Returns false if there's nothing, so it leaves the page.
export function back() {
  if (!root || !phone.matches) return false;
  const dialog = root.querySelector('dialog[open]');
  if (dialog) dialog.close();
  else if (closeTools()) return true;
  else if (page === 'scheme') return closeList();
  else if (menuItems) closeMenu();
  else if (connecting) stopConnecting();
  else if (picking || selected) select(null);
  else return false;
  return true;
}

// Two pages: the board, and the progressions on top of it. app.js calls this when its view changes, so the browser's
// back button works.
let page = null;
export function showPage(next) {
  const previous = page;
  page = next;
  if (!profile) return; // still loading; open() continues from there
  if (page === 'scheme') { showEditor(); return; }
  if (previous !== 'scheme') return;
  closeEditor();
  const id = editing;
  editing = null;
  refresh();
  showCard(id);
}

// ========== PROGRESSIONS ==========
const isOwn = (id) => ownSchemes.some((s) => s.id === id);
const isOriginal = (scheme) => scheme.category === 'original';
const draftId = (scheme) => {
  if (!drafts.has(scheme.id)) drafts.set(scheme.id, crypto.randomUUID());
  return drafts.get(scheme.id);
};

// Every scheme there is: the person's own, the ones worked out from this profile's program, and all originals.
const allSchemes = () => [...graph.schemes.filter((s) => !isOriginal(s)), ...originalLibrary(app.program).schemes];

function openProgressions(id = null) {
  editing = id;
  app.openPage('scheme');
}

// A worked-out scheme is opened under the id it will have once something is changed; until then nothing is saved.
function showEditor() {
  const schemes = allSchemes();
  const none = editing === null;
  const scheme = schemes.find((s) => s.id === editing || drafts.get(s.id) === editing) || schemes[0];
  const isDraft = !isOwn(scheme.id) && !isOriginal(scheme);
  editing = isDraft ? draftId(scheme) : scheme.id;
  openEditor(isDraft ? copyScheme(scheme, editing, scheme.name) : scheme, { readOnly: isOriginal(scheme), canDelete: isOwn(scheme.id) }, {
    colorOf: (s) => colorOf({ ...s, id: graph.schemes.find((x) => drafts.get(x.id) === s.id)?.id ?? s.id }),
    groups: () => [...BLOCKS, { id: 'archived', title: 'Archived' }].map(({ id, title }) => ({
      title,
      schemes: allSchemes().filter((s) => (s.archived ? 'archived' : s.category) === id).map((s) => ({
        id: isOwn(s.id) || isOriginal(s) ? s.id : draftId(s),
        name: s.name, locked: s.locked, color: colorOf(s), users: graph.links.filter((l) => l.schemeId === s.id).length
      }))
    })),
    onSelect: (id) => { editing = id; showEditor(); },
    e1rms: () => graph.links.filter((l) => drafts.get(l.schemeId) === editing || l.schemeId === editing).map(({ exerciseId: id }) => ({
      id, name: graph.exercises.find((e) => e.id === id).name, kg: e1rmOf(id), rounding: roundingOf(id), fromMaxes: usesMaxes(id)
    })),
    onE1rm: saveE1rm,
    weightFromE1rm: app.weightFromE1rm,
    toJump: app.toJump,
    standardJump: app.standardJump,
    onNew: () => createScheme(),
    onChange: (changed) => {
      const source = graph.schemes.find((s) => drafts.get(s.id) === changed.id);
      if (source) adopt(source, changed);
      else storeScheme(changed);
      rebuild();
    },
    onCopy: copyAndEdit,
    onWorkouts: () => reviewWorkouts(editing),
    waiting: () => waitingWorkouts((c) => graph.links.some((l) => l.exerciseId === c.exerciseId && l.schemeId === editing)),
    onDelete: (gone) => {
      removeScheme(gone);
      editing = null;
      showEditor();
    },
    confirmDelete: askToDelete,
    onBack: () => app.onClose()
  });
  if (none) showList(); // on a phone, where the list isn't beside the editor
}

function removeScheme(gone) {
  ownSchemes = ownSchemes.filter((s) => s.id !== gone.id);
  app.deleteScheme(gone.id);
  rebuild();
  app.toast(`Deleted ${gone.name}`, 5000, { label: 'Undo', run: () => restoreScheme(gone) });
}

async function deleteFromBoard(id) {
  const scheme = ownSchemes.find((s) => s.id === id);
  const from = profileId;
  if (!scheme || scheme.locked || !(await askToDelete(scheme)) || from !== profileId || !isOwn(id)) return;
  removeScheme(scheme);
  select(null);
  draw();
}

function askToDelete(scheme) {
  const dialog = root.querySelector('#board-delete');
  const users = graph.links.filter((l) => l.schemeId === scheme.id).length;
  dialog.innerHTML = `
    <h2>Delete this progression?</h2>
    <p>${esc(scheme.name)}${users ? `, used by ${users === 1 ? '1 exercise' : `${users} exercises`} in this profile` : ''}</p>
    <p>Workouts stay as they are. Exercises that use it, in any profile, go back to the progression in their program.</p>
    <form method="dialog" class="board-actions">
      <button class="btn btn-secondary" autofocus>Cancel</button>
      <button class="btn btn-danger" value="delete">Delete</button>
    </form>`;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) => { dialog.onclose = () => resolve(dialog.returnValue === 'delete'); });
}

// Exercises still point to a deleted scheme, so with the same id they follow it again, in every profile.
function restoreScheme(scheme) {
  if (!ownSchemes || !profile) { app.saveScheme(scheme); return; } // the board is loading, and reads it again
  storeScheme(scheme);
  refresh();
  if (page === 'scheme') {
    editing = scheme.id;
    showEditor();
  }
}

function storeScheme(scheme) {
  const index = ownSchemes.findIndex((s) => s.id === scheme.id);
  ownSchemes = index < 0 ? [...ownSchemes, scheme] : ownSchemes.with(index, scheme);
  app.saveScheme(scheme);
}

// Makes a worked-out scheme one of the person's own, in the same place, for the same exercises. The program itself
// stays as it is.
function adopt(source, scheme = copyScheme(source, draftId(source), source.name)) {
  const own = { ...scheme, from: source.id };
  drafts.delete(source.id);
  storeScheme(own);
  storeLinks(adoptScheme(profile.links, graph.links, source, own.id));
  return own;
}

function storeLinks(links) {
  profile.links = links;
  app.saveLinks(profileId, links);
}

// Connects exercises to a scheme, in this profile only. null: back to what the program gives.
function connect(exerciseIds, schemeId) {
  const { links, schemes } = connectExercises(profile, app.program, ownSchemes, exerciseIds, schemeId, draftId);
  schemes.forEach((s) => { drafts.delete(s.from); storeScheme(s); });
  storeLinks(links);
  refresh();
}

// ========== UPDATING THE WORKOUTS ==========
// What the Update workouts button says, and whether there's anything to update. Logged sets count for the second: they
// can be changed too, if asked.
function waitingWorkouts(filter = () => true) {
  const changes = graph.workouts.changes.filter(filter).length;
  return {
    label: changes ? `Update workouts (${changes})` : 'Update workouts',
    any: changes > 0 || graph.workouts.kept.some((c) => c.after && filter(c))
  };
}

const differs = (exerciseId) => [...graph.workouts.changes, ...graph.workouts.kept].some((c) => c.exerciseId === exerciseId);

// Shows what would change in the workouts, and changes them after a yes. openScheme: only the exercises that follow it.
async function reviewWorkouts(openScheme = null) {
  const schemeId = [...drafts].find(([, draft]) => draft === openScheme)?.[0] ?? openScheme;
  const id = profileId;
  const dialog = root.querySelector('#board-workouts');
  saveLayoutNow();
  const fresh = await app.loadProfile(id).catch(() => null); // something may have been logged on the phone meanwhile
  if (id !== profileId || !fresh) return;
  profile = { ...fresh, boardLayout: profile.boardLayout, links: profile.links };
  refresh();
  const only = schemeId && graph.links.filter((l) => l.schemeId === schemeId).map((l) => l.exerciseId);
  const scheme = schemeId && graph.schemes.find((s) => s.id === schemeId);
  const nothing = only && !only.length ? 'No exercise in this profile follows this progression. Connect one on the board first.' : 'The workouts already match.';
  let logged = false;
  const show = () => {
    const { changes, kept } = planWorkouts(profile, app.program, graph, { only, logged });
    const canChange = logged || kept.some((c) => c.after);
    dialog.innerHTML = `
      <h2>Update workouts</h2>
      <p>${esc(app.profiles.find((p) => p.id === id)?.name ?? '')}${scheme ? `, exercises with ${esc(scheme.name)}` : ''}</p>
      <div class="board-changes workout-changes">
        ${changes.length ? changesHtml(changes, graph.exercises) : kept.length ? '' : `<p>${nothing}</p>`}
        ${kept.length ? `<h2>Already logged, so left alone</h2>${changesHtml(kept, graph.exercises)}` : ''}
      </div>
      ${canChange ? `<label class="board-check"><input type="checkbox" data-logged ${logged ? 'checked' : ''} /> Also change sets I've already logged. What I logged stays.</label>` : ''}
      <div class="board-actions">
        ${profile.workoutsUndo ? '<button class="btn btn-secondary" data-undo>Undo last update</button>' : ''}
        <button class="btn btn-secondary" data-cancel>${changes.length ? 'Cancel' : 'Close'}</button>
        ${changes.length ? `<button class="btn btn-primary" data-apply>Update ${changes.length} ${changes.length === 1 ? 'line' : 'lines'}</button>` : ''}
      </div>`;
  };
  show();
  dialog.onchange = (e) => {
    if (!e.target.matches('[data-logged]')) return;
    logged = e.target.checked;
    show();
    dialog.querySelector('[data-logged]').focus();
  };
  const run = async (work) => {
    dialog.close();
    const latest = await app.loadProfile(id).catch(() => null);
    if (!latest || id !== profileId) { app.toast('Could not update the workouts. Nothing was changed.'); return; }
    const message = work({ ...latest, links: profile.links });
    const { customExercises, logs, workoutsUndo } = message.data;
    app.saveWorkouts(id, { customExercises, logs, workoutsUndo });
    Object.assign(profile, { customExercises, logs, workoutsUndo });
    refresh();
    app.toast(message.text);
  };
  dialog.onclick = (e) => {
    if (e.target.closest('[data-cancel]')) dialog.close();
    if (e.target.closest('[data-apply]')) {
      run((latest) => {
        const plan = planWorkouts(latest, app.program, graph, { only, logged });
        return { data: { ...plan.data, workoutsUndo: plan.undo }, text: 'Workouts updated' };
      });
    }
    if (e.target.closest('[data-undo]')) {
      run((latest) => {
        const { data, left } = undoWorkouts(latest, latest.workoutsUndo || {});
        return { data: { ...data, workoutsUndo: null }, text: left ? `Put back, except ${left} ${left === 1 ? 'day' : 'days'} changed since then` : 'The workouts are as they were' };
      });
    }
  };
  if (!dialog.open) dialog.showModal();
}

function toggleLock(scheme) {
  if (isOwn(scheme.id)) storeScheme({ ...scheme, locked: !scheme.locked });
  else {
    const own = adopt(scheme, { ...copyScheme(scheme, draftId(scheme), scheme.name), locked: true });
    if (selected === scheme.id) { selected = own.id; chosen = new Set([own.id]); }
  }
  refresh();
}

function setArchived(id, archived) {
  const scheme = ownSchemes.find((s) => s.id === id);
  if (!scheme) return;
  storeScheme({ ...scheme, archived });
  refresh();
  if (archived) app.toast(`Archived ${scheme.name}`, 5000, { label: 'Undo', run: () => setArchived(id, false) });
}

// ========== EXERCISES ==========
function fillIn(exercise, values) {
  details[exercise.id] = { ...details[exercise.id], ...values };
  app.saveDetails(exercise.id, { name: exercise.name, ...values });
}

// The targets of one exercise: key -> { value, hint }, with the key of its group in the block. hint: what counts while the
// person hasn't set one, from the note on the workout card or a back-off's share of the top set, or the e1RM.
function targetsOf(scheme, link) {
  const result = {};
  const isLift = usesMaxes(link.exerciseId);
  const e1rm = isLift ? null : e1rmOf(link.exerciseId);
  const rounding = roundingOf(link.exerciseId);
  for (const { week, sessions } of blockWeeks(scheme, link.repeated)) {
    sessions.forEach((session, si) => {
      let top = null;
      session.groups.forEach((g, gi) => {
        const key = `${week}-${si}-${gi}`;
        const group = { ...g, ...link.overrides[key] };
        const place = placeOf(link.exerciseId, key);
        const note = place ? parseNote(lineAt(place).note) : {};
        const fromTop = group.percentOfTop && top ? app.toJump(top * group.percentOfTop, rounding) : null;
        const fromE1rm = app.weightFromE1rm(e1rm, { percent: group.percent, reps: group.reps?.min, rpe: group.rpe }, rounding);
        const fromNote = note.real ?? note.target;
        const hint = fromTop ?? fromE1rm ?? (fromNote == null ? '' : `${fromNote}${note.onStack && note.real == null ? ' stack' : ''}`);
        result[key] = { value: group.targetKg ?? '', hint, place, fromMaxes: isLift && group.percent != null };
        if (g.kind === 'top') top = group.targetKg ?? fromE1rm ?? note.real;
      });
    });
  }
  return result;
}
const e1rmOf = (exerciseId) => profile.e1rms?.[graph.exercises.find((e) => e.id === exerciseId).name] ?? null;
// Squat, bench and deadlift, and what's calculated from them, have their 1RM in Setup.
const usesMaxes = (exerciseId) => Object.entries(graph.workouts.places).some(([place, p]) => p.exerciseId === exerciseId && lineAt(place).lift);

function saveE1rm(input) {
  const { name } = graph.exercises.find((e) => e.id === input.dataset.e1rm);
  const kg = parseNumber(input.value, 'targetKg') || null;
  const { [name]: _, ...others } = profile.e1rms || {};
  profile.e1rms = kg ? { ...others, [name]: kg } : others;
  input.value = kg ?? '';
  app.saveWorkouts(profileId, { e1rms: profile.e1rms });
  refreshTargets();
}

// The smallest jump of an exercise, or null. A machine with weights of its own gets the closest of those, so nothing is rounded before.
const jumpOf = (exerciseId) => profile.jumps?.[graph.exercises.find((e) => e.id === exerciseId).name] ?? null;
const roundingOf = (exerciseId) => (machineOf(exerciseId)?.settings?.length ? app.standardJump : jumpOf(exerciseId) ?? app.standardJump);

function saveJump(select) {
  const { name } = graph.exercises.find((e) => e.id === select.dataset.jump);
  const { [name]: _, ...others } = profile.jumps || {};
  profile.jumps = select.value ? { ...others, [name]: Number(select.value) } : others;
  app.saveWorkouts(profileId, { jumps: profile.jumps });
  const step = root.querySelector('#board-step');
  if (step) step.placeholder = select.value || step.dataset.standard;
  refreshTargets();
}

// Whether the workout card suggests more weight, and how much. An empty step: what the progression says.
function saveEarning(input) {
  const { name } = graph.exercises.find((e) => e.id === input.dataset.earning);
  const before = profile.earning?.[name] || {};
  const now = input.type === 'checkbox' ? { ...before, [input.dataset.choice]: input.checked } : { ...before, step: parseNumber(input.value, 'increment') || null };
  if (input.type !== 'checkbox') input.value = now.step ?? '';
  profile.earning = { ...profile.earning, [name]: now };
  app.saveWorkouts(profileId, { earning: profile.earning });
  root.querySelector('#board-earning').classList.toggle('hidden', !now.on && !now.whole);
}

const machineOf = (exerciseId) => {
  const id = profile.machines?.[graph.exercises.find((e) => e.id === exerciseId).name];
  return app.machines().find((m) => m.id === id) ?? null;
};

// id: 'new' to make one first.
function saveMachine(exerciseId, id) {
  const { name } = graph.exercises.find((e) => e.id === exerciseId);
  const { [name]: _, ...others } = profile.machines || {};
  if (id === 'new') {
    const { saveWorkouts } = app;
    const to = profileId;
    app.newMachine((made) => saveWorkouts(to, { machines: { ...others, [name]: made } }));
    return;
  }
  profile.machines = id ? { ...others, [name]: id } : others;
  app.saveWorkouts(profileId, { machines: profile.machines });
  const panel = root.querySelector('#board-panel');
  const { scrollTop } = panel;
  drawPanel();
  panel.scrollTop = scrollTop;
  panel.querySelector('[data-machine]').focus();
}

// What to set the exercise's machine to for a target: "Set 40 + 1.25".
function onMachine(exerciseId, kg) {
  const machine = exerciseId && Number(kg) > 0 && machineOf(exerciseId);
  const found = machine && (machine.kind === 'measured' || machine.settings.length) && app.settingFor(machine, Number(kg));
  return found ? `Set ${[found.setting, ...(found.plates ?? [])].join(' + ')}` : '';
}

const placeOf = (exerciseId, key) => Object.entries(graph.workouts.places).find(([, p]) => p.exerciseId === exerciseId && p.key === key)?.[0];
function lineAt(place) {
  const [week, dayIdx, exIdx] = place.split('-').map(Number);
  return (profile.customExercises?.[`${week}-${dayIdx}`] || app.program[week].days[dayIdx].exercises)[exIdx];
}

// One at a time: each save starts from the profile as the one before it left it, or the first of two would be lost.
let targetSaves = Promise.resolve();
function saveTarget(input) {
  const { target: key, exercise: exerciseId } = input.dataset;
  const kg = parseNumber(input.value, 'targetKg') || null;
  const id = profileId;
  targetSaves = targetSaves.then(() => storeTarget(id, exerciseId, key, kg)).catch((error) => {
    console.error(error);
    app.toast('Could not save the target.');
  });
}

async function storeTarget(id, exerciseId, key, kg) {
  if (id !== profileId) return;
  const latest = await app.loadProfile(id).catch(() => null);
  if (id !== profileId) return;
  const place = placeOf(exerciseId, key);
  if (!latest || !place) { app.toast('Could not save the target.'); return; }
  const data = setTarget({ ...latest, links: profile.links }, app.program, ownSchemes, place, kg);
  app.saveWorkouts(id, data);
  Object.assign(profile, { customExercises: latest.customExercises, logs: latest.logs }, data);
  rebuild();
  refreshTargets();
}

// The panel isn't drawn again, so the next field keeps its focus and what's typed in it.
function refreshTargets() {
  const link = graph.links.find((l) => l.exerciseId === selected);
  if (!link) return;
  const targets = targetsOf(schemeOf(selected), link);
  root.querySelectorAll('[data-target]').forEach((el) => {
    const { value, hint } = targets[el.dataset.target] ?? {};
    el.placeholder = hint || '–';
    if (el !== document.activeElement) el.value = value;
    el.nextElementSibling.textContent = onMachine(selected, value || hint);
  });
}

// The new name is used in all workouts of this profile. Other profiles keep theirs.
async function rename(exercise, text) {
  const id = profileId;
  saveLayoutNow();
  const latest = await app.loadProfile(id).catch(() => null);
  if (id !== profileId) return;
  const result = latest ? renameExercise({ ...latest, links: profile.links, boardLayout: profile.boardLayout }, app.program, ownSchemes, exercise.id, text, draftId)
    : { error: 'Could not change the name.' };
  if (result.error || result.id === exercise.id) {
    if (result.error) app.toast(result.error, 4000);
    drawPanel();
    return;
  }
  result.schemes.forEach((s) => { drafts.delete(s.from); storeScheme(s); });
  app.saveWorkouts(id, result.data);
  Object.assign(profile, latest, result.data);
  // What was filled in goes along. The group too: without this the name would decide it.
  const { note, sides } = details[exercise.id] || {};
  const named = { id: result.id, name: splitName(text.trim()).name };
  fillIn(named, { category: exercise.category, ...(note === undefined ? {} : { note }), ...(sides === undefined ? {} : { sides }) });
  if (selected === exercise.id) select(null);
  refresh();
  showCard(result.id);
  app.toast(`Renamed to ${named.name}`, 5000, { label: 'Undo', run: () => { if (id === profileId) rename({ ...exercise, ...named }, exercise.name); } });
}

function setFilter(value) {
  show = value;
  root.querySelector('#board-show').value = show;
  if (!profile) return;
  refresh();
  showStart();
}

// Selects a card and brings it into view, also if the filter hides it.
function showCard(id) {
  if (!graph.positions[id]) return;
  if (graph.hidden.has(id)) setFilter(graph.schemes.find((s) => s.id === id)?.archived ? 'archived' : '');
  if (graph.hidden.has(id)) setFilter('all');
  select(id);
  reveal(id);
}

function copyAndEdit(scheme) {
  const copy = copyScheme(scheme, crypto.randomUUID(), freeName(`${scheme.name.replace(/ \(copy( \d+)?\)$/, '')} (copy)`));
  storeScheme(copy);
  rebuild();
  showInEditor(copy.id);
}

// at: where on the board to put its card.
function createScheme(at = null) {
  const scheme = newScheme(crypto.randomUUID(), freeName('New progression'));
  storeScheme(scheme);
  if (at) layoutChanged({ ...profile.boardLayout, ...graph.positions, [scheme.id]: at });
  rebuild();
  showInEditor(scheme.id);
}

// For a scheme that was just made: its name is ready to be typed over.
function showInEditor(id) {
  if (page !== 'scheme') openProgressions(id);
  else {
    editing = id;
    showEditor();
  }
  selectName();
}

function freeName(name) {
  const taken = new Set(allSchemes().map((s) => s.name));
  let n = 1;
  let result = name;
  while (taken.has(result)) result = name.endsWith(')') ? name.replace(/\)$/, ` ${++n})`) : `${name} ${++n}`;
  return result;
}

async function load(id) {
  saveLayoutNow();
  if (profile) select(null); // the panel of what was open before
  const mine = ++loads;
  profileId = id;
  profile = null;
  drafts = new Map();
  stopConnecting();
  clearSelection();
  setMessage('Loading…');
  let data = null;
  try {
    const [loaded, schemes, picked, filledIn] = await Promise.all([app.loadProfile(id), ownSchemes ?? app.listSchemes(), colors ?? app.loadColors(), details ?? app.loadDetails()]);
    if (mine !== loads) return;
    data = loaded;
    ownSchemes = schemes;
    colors = { groups: { ...picked.groups }, schemes: { ...picked.schemes } };
    details = filledIn;
  } catch (e) {
    console.warn('Could not load the profile for the board', e);
  }
  if (mine !== loads) return;
  if (!data) {
    graph = null;
    draw();
    setMessage("Couldn't load this profile. Check your connection and choose it again.");
    return;
  }
  setMessage('');
  profile = data;
  refresh();
  showStart();
}

// Builds the cards again, after a profile was loaded or a scheme changed.
function refresh() {
  rebuild();
  draw();
}

function rebuild() {
  graph = buildGraph(profile, app.program, { show, ownSchemes, details, saved: profile.boardLayout });
  graph.workouts = planWorkouts(profile, app.program, graph);
  const { label, any } = waitingWorkouts();
  const button = root.querySelector('[data-tool="workouts"]');
  button.textContent = label;
  button.disabled = !any;
  root.querySelector('[data-tool="undo-workouts"]').classList.toggle('hidden', !profile.workoutsUndo);
  if (page === 'scheme') showWaiting();
}

// Every exercise and scheme the profile uses, and the person's own schemes. With everything on, also the originals it
// doesn't use. details: what the person filled in for exercises. saved: the positions of cards that have been moved. show: a
// filter; it only decides which cards are in `hidden`, so the others stay where they are.
export function buildGraph(profile, program, { show = '', everything = ['original', 'unused', 'all'].includes(show), ownSchemes = [], details = {}, saved = null } = {}) {
  const { original, found } = resolveProfile(profile, program, ownSchemes);
  // In the order of their exercises, so an edited scheme takes the place of the one it started as.
  const following = [...new Set(found.links.map((l) => l.schemeId))].map((id) => [...found.schemes, ...ownSchemes].find((s) => s.id === id)).filter(Boolean);
  const own = [...following, ...ownSchemes.filter((s) => !following.includes(s))];
  const usedExercises = new Set(found.links.map((l) => l.exerciseId));
  const usedSchemes = new Set(found.links.map((l) => l.schemeId));
  const keep = (used) => (item) => everything || used.has(item.id);
  const asFilledIn = (e) => ({ ...e, category: details?.[e.id]?.category ?? e.category, sides: details?.[e.id]?.sides ?? e.sides });
  const exercises = [...found.exercises.map(asFilledIn), ...original.exercises.filter(keep(usedExercises))].map((e) => ({ ...e, unused: !usedExercises.has(e.id) }));
  const schemes = [...own, ...original.schemes.filter(keep(usedSchemes))].map((s) => ({ ...s, unused: !usedSchemes.has(s.id) }));
  const arranged = layout(exercises, schemes, found.links, original.links);
  return {
    exercises, schemes, links: found.links, blocks: arranged.blocks,
    positions: withSaved(arranged, exercises, schemes, saved), symbols: sharedSymbols(schemes, found.links),
    hidden: hiddenCards(show, exercises, schemes, found.links)
  };
}

const FILTERS = [['', 'This profile'], ['armwrestling', 'Armwrestling'], ['accessory', 'Other'], ['original', 'TSA originals'], ['unused', 'Not used here'], ['archived', 'Archived'], ['all', 'Everything']];

// An archived progression stays out of sight, except where an exercise still follows it. A group is shown together with
// what its cards are connected to.
function hiddenCards(show, exercises, schemes, links) {
  const cards = [...exercises, ...schemes];
  const away = (c) => c.archived && c.unused;
  const wanted = cards.filter((c) => (show === 'archived' ? c.archived : !away(c) && (show === 'unused' ? c.unused : !show || show === 'all' || c.category === show)));
  const shown = new Set(wanted.map((c) => c.id));
  links.forEach((l) => {
    const [from, to] = [l.exerciseId, l.schemeId].map((id) => wanted.some((c) => c.id === id));
    if (from) shown.add(l.schemeId);
    if (to) shown.add(l.exerciseId);
  });
  return new Set(cards.filter((c) => !shown.has(c.id)).map((c) => c.id));
}

// A symbol for each scheme that more than one exercise follows, so those exercises can be recognised anywhere.
export function sharedSymbols(schemes, links) {
  const shared = schemes.filter((s) => links.filter((l) => l.schemeId === s.id).length > 1);
  return Object.fromEntries(shared.map((s, i) => [s.id, i % SYMBOLS.length]));
}

// ========== WHERE CARDS ARE ==========
// Positions hold the cards by id and the blocks' titles by "block:id".
const cellOf = ({ x, y, h }) => ({ col: Math.round(x / GRID.col), row: Math.round((y + h / 2) / GRID.row) });
const boxesOf = (positions, schemes) => {
  const isScheme = new Set(schemes.map((s) => s.id));
  return Object.entries(positions).map(([id, p]) => ({
    id, x: p.x, y: p.y, h: id.startsWith('block:') ? TITLE_H : isScheme.has(id) ? CARD_H.scheme : CARD_H.exercise, cols: id.startsWith('block:') ? 2 : 1, w: id.startsWith('block:') ? PAIR_W : CARD_W
  }));
};

// Puts every card in the nearest free place of a grid, so they line up in rows and columns. Cards keep their order as
// well as possible: the one nearest the top left chooses first, and moving down is preferred to moving sideways.
export function organize(positions, schemes) {
  const taken = new Set();
  const result = {};
  const boxes = boxesOf(positions, schemes).map((b) => ({ ...b, ...cellOf(b) })).sort((a, b) => a.row - b.row || a.col - b.col || a.y - b.y || a.x - b.x);
  const isFree = (col, row, cols) => Array.from({ length: cols }, (_, i) => `${col + i}:${row}`).every((c) => !taken.has(c));
  for (const box of boxes) {
    let best = null;
    for (let distance = 0; !best; distance++) {
      for (let dc = -Math.floor(distance / 6); dc <= Math.floor(distance / 6); dc++) {
        const dr = distance - Math.abs(dc) * 6;
        const row = [box.row + dr, box.row - dr].find((r) => isFree(box.col + dc, r, box.cols));
        if (row !== undefined) { best = { col: box.col + dc, row }; break; }
      }
    }
    for (let i = 0; i < box.cols; i++) taken.add(`${best.col + i}:${best.row}`);
    result[box.id] = { x: best.col * GRID.col, y: best.row * GRID.row - box.h / 2 };
  }
  return result;
}

// The automatic arrangement, with the cards that were moved where they were put. A card that is new since then goes to
// its automatic place, or the nearest one below it that's free.
export function withSaved({ positions, blocks }, exercises, schemes, saved) {
  const all = { ...positions, ...Object.fromEntries(blocks.map((b) => [`block:${b.id}`, { x: b.x, y: b.y }])) };
  if (!saved) return all;
  const kept = {};
  const fresh = [];
  for (const id of Object.keys(all)) {
    const { from } = schemes.find((s) => s.id === id) || {};
    const p = saved[id] ?? (from && !all[from] ? saved[from] : null); // it was moved before it got its own id
    if (Number.isFinite(p?.x) && Number.isFinite(p?.y)) kept[id] = { x: p.x, y: p.y };
    else fresh.push(id);
  }
  const placed = boxesOf(kept, schemes);
  for (const id of fresh) {
    const [box] = boxesOf({ [id]: all[id] }, schemes);
    const hit = () => placed.find((b) => b.x < box.x + box.w && box.x < b.x + b.w && b.y < box.y + box.h && box.y < b.y + b.h);
    for (let other = hit(); other; other = hit()) box.y = other.y + other.h + GAP;
    placed.push(box);
    kept[id] = { x: box.x, y: box.y };
  }
  return kept;
}

// Own exercises on the left, the originals to the right of them. Every scheme gets a row with its exercises before it,
// so the arrows run straight and rarely cross. An original the profile doesn't use still sits next to its own scheme
// (found in originalLinks), without an arrow.
export function layout(exercises, schemes, links, originalLinks = []) {
  const positions = {};
  const blocks = [];
  let ownBottom = 0;
  const hasOwn = exercises.some((e) => e.category !== 'original') || schemes.some((s) => s.category !== 'original');

  for (const { id, title } of BLOCKS) {
    const mine = exercises.filter((e) => e.category === id);
    const targetOf = (e) => (links.find((l) => l.exerciseId === e.id) || originalLinks.find((l) => l.exerciseId === e.id))?.schemeId;
    const categoryOf = (exerciseId) => exercises.find((e) => e.id === exerciseId)?.category;
    const usedFromElsewhere = (s) => links.some((l) => l.schemeId === s.id && categoryOf(l.exerciseId) !== id);
    let rows = schemes.filter((s) => s.category === id).map((s) => ({ scheme: s, exercises: mine.filter((e) => targetOf(e) === s.id) }));
    // A scheme used from another block goes to the bottom of the first column, so that arrow passes below the others.
    const far = rows.filter((r) => usedFromElsewhere(r.scheme));
    const near = rows.filter((r) => !far.includes(r));
    rows = [...near.filter((r) => !r.scheme.unused), ...near.filter((r) => r.scheme.unused)];
    rows.splice(Math.max(0, ORIGINAL_ROWS - far.length), 0, ...far);
    const placed = new Set(rows.flatMap((r) => r.exercises));
    mine.filter((e) => !placed.has(e)).forEach((e) => rows.push({ scheme: null, exercises: [e] }));
    if (!rows.length) continue;

    const isOriginal = id === 'original';
    const left = isOriginal && hasOwn ? PAIR_W + BLOCK_GAP : 0;
    const top = isOriginal ? 0 : ownBottom;
    let x = left;
    let y = top + HEAD_H;
    let bottom = y;
    let columns = 1;
    rows.forEach((row, i) => {
      if (isOriginal && i && i % ORIGINAL_ROWS === 0) {
        x += PAIR_W + 60;
        y = top + HEAD_H;
        columns++;
      }
      const stack = row.exercises.length * (CARD_H.exercise + GAP) - GAP;
      const height = Math.max(stack, row.scheme ? CARD_H.scheme : 0);
      row.exercises.forEach((e, n) => { positions[e.id] = { x, y: y + (height - stack) / 2 + n * (CARD_H.exercise + GAP) }; });
      if (row.scheme) positions[row.scheme.id] = { x: x + CARD_W + ARROW_W, y: y + (height - CARD_H.scheme) / 2 };
      y += height + ROW_GAP;
      bottom = Math.max(bottom, y - ROW_GAP);
    });
    blocks.push({ id, title, x: left, y: top, w: columns * PAIR_W + (columns - 1) * 60, h: bottom - top });
    if (!isOriginal) ownBottom = bottom + 70;
  }
  return { positions, blocks };
}

// ========== DRAWING ==========
function build() {
  root = document.createElement('div');
  root.id = 'board';
  root.className = 'board hidden';
  root.innerHTML = `
    <header class="board-bar">
      <button id="board-close" class="btn-icon" aria-label="Close the board" title="Close"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg></button>
      <h1>Board</h1>
      <label class="board-field"><span>Profile</span><select id="board-profile"></select></label>
      <label class="board-field board-field-search"><span class="board-sr">Search</span><input id="board-search" type="search" enterkeyhint="search" placeholder="Search exercises and schemes" autocomplete="off" /></label>
      <label class="board-field"><span>Show</span><select id="board-show">${FILTERS.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select></label>
      <button class="btn-icon board-more" data-more aria-label="More" aria-expanded="false">${MORE}</button>
      <div class="board-tools">
        <button class="btn btn-primary" data-tool="progressions">Progressions</button>
        <button class="btn btn-secondary" data-tool="machines" title="What the number on a machine is in real weight">Machines</button>
        <button class="btn btn-secondary" data-tool="workouts" title="Carry the progressions over to this profile's workouts">Update workouts</button>
        <button class="btn btn-secondary hidden" data-tool="undo-workouts" title="Put the workouts back as they were before the last update">Undo update</button>
        <button class="btn btn-secondary" data-tool="organize" title="Line the cards up in the nearest rows and columns">Organize</button>
        <button class="btn btn-secondary" data-tool="reset" title="Put every card back in its automatic place">Reset layout</button>
      </div>
      <div class="board-zoom">
        <button data-zoom="out" aria-label="Zoom out" title="Zoom out">−</button>
        <output id="board-zoom-value">100%</output>
        <button data-zoom="in" aria-label="Zoom in" title="Zoom in">+</button>
        <button data-zoom="fit">Fit</button>
      </div>
    </header>
    <div class="board-body">
      <div id="board-canvas" class="board-canvas"><div id="board-world" class="board-world"></div></div>
      <button id="board-legend" class="board-legend" title="Change the colours"></button>
      <div id="board-hint" class="board-hint" role="status"></div>
      <div id="board-menu" class="board-menu hidden" role="menu"></div>
      <p id="board-message" class="board-message hidden" role="status"></p>
      <aside id="board-panel" class="board-panel hidden" aria-label="Details"></aside>
    </div>
    <dialog id="board-workouts" class="board-dialog" aria-label="Update workouts"></dialog>
    <dialog id="board-delete" class="board-dialog" aria-label="Delete this progression?"></dialog>`;
  document.body.appendChild(root);

  const on = (selector, type, handler) => root.querySelector(selector).addEventListener(type, handler);
  on('#board-close', 'click', () => app.onClose());
  on('#board-profile', 'change', (e) => load(e.target.value));
  on('#board-show', 'change', (e) => setFilter(e.target.value));
  on('.board-tools', 'click', (e) => {
    const { tool } = e.target.dataset;
    if (!tool || !graph) return;
    if (tool === 'machines') app.openMachines();
    if (tool === 'progressions') openProgressions();
    if (tool === 'workouts' || tool === 'undo-workouts') reviewWorkouts();
    if (tool === 'organize') organizeAll();
    if (tool === 'reset' && confirm('Put every card back in its automatic place?')) {
      profile.boardLayout = null;
      layoutChanged(null);
      refresh();
      showStart();
    }
  });
  // On a phone the buttons are a menu, here and on the Progressions page.
  root.addEventListener('click', (e) => {
    const more = e.target.closest('[data-more]');
    if (!more) { if (e.target.closest('.board-tools button')) closeTools(); return; }
    const open = more.nextElementSibling.classList.toggle('is-open');
    more.setAttribute('aria-expanded', open);
  });
  on('#board-hint', 'click', (e) => {
    const action = e.target.dataset.hint;
    if (action === 'cancel') stopConnecting();
    if (action === 'done') select(null);
    if (action === 'connect') startConnecting(exercisesAmong([...chosen]), true);
  });
  wireSheet(root.querySelector('#board-panel'));
  window.visualViewport?.addEventListener('resize', fitToKeyboard);
  window.visualViewport?.addEventListener('scroll', fitToKeyboard);
  on('#board-legend', 'click', () => { if (graph) select('colors'); });
  on('#board-search', 'input', applyEmphasis);
  on('#board-search', 'keydown', (e) => { if (e.key !== 'Enter') return; if (touchFirst.matches) e.target.blur(); centreOnMatches(); });
  on('.board-zoom', 'click', (e) => {
    const action = e.target.dataset.zoom;
    if (action === 'fit') fit();
    else if (action) zoomAt(action === 'in' ? 1.2 : 1 / 1.2);
  });
  on('#board-panel', 'click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { select(go.dataset.go); centreOn([go.dataset.go]); }
    if (e.target.closest('[data-close]')) select(null);
    if (e.target.closest('[data-picture]')) app.openPicture(machineOf(selected));
    const again = e.target.closest('[data-repeat]');
    if (again) askRepeat(again.dataset.repeat, Number(root.querySelector('#board-again').value));
    if (e.target.closest('[data-undo-repeat]')) undoRepeated();
    const calculate = e.target.closest('[data-calculate]');
    if (calculate) showCalculator(calculate.getAttribute('aria-expanded') === 'false');
    const use = e.target.closest('[data-use-e1rm]');
    if (use) {
      const input = root.querySelector('#board-e1rm');
      input.value = use.dataset.useE1rm;
      saveE1rm(input);
      showCalculator(false);
    }
    const scheme = graph?.schemes.find((s) => s.id === selected);
    if (e.target.closest('[data-edit]')) openProgressions(selected);
    if (e.target.closest('[data-copy]')) copyAndEdit(scheme);
    if (e.target.closest('[data-lock]')) toggleLock(scheme);
    if (e.target.closest('[data-delete]')) deleteFromBoard(selected);
    const swatch = e.target.closest('[data-color]');
    if (swatch) setColor(swatch.closest('[data-color-for]').dataset.colorFor, swatch.dataset.color);
  });
  on('#board-panel', 'input', (e) => { if (e.target.matches('[data-calc]')) updateCalculator(); });
  on('#board-panel', 'change', (e) => {
    if (!graph) return;
    if (e.target.matches('[data-progression]')) connect([selected], e.target.value || null);
    const exercise = graph?.exercises.find((x) => x.id === e.target.dataset.note);
    if (exercise) {
      fillIn(exercise, { note: e.target.value.trim() });
    }
    if (e.target.matches('[data-target]')) saveTarget(e.target);
    if (e.target.matches('[data-e1rm]')) saveE1rm(e.target);
    if (e.target.matches('[data-earning]')) saveEarning(e.target);
    if (e.target.matches('[data-jump]')) saveJump(e.target);
    if (e.target.matches('[data-machine]')) saveMachine(selected, e.target.value);
    const { setting } = e.target.dataset;
    const edited = graph?.exercises.find((x) => x.id === e.target.dataset.exercise);
    if (!edited) return;
    if (setting === 'name') rename(edited, e.target.value);
    if (setting === 'sides') fillIn(edited, { sides: e.target.checked ? 'each' : 'both' });
    if (setting === 'category') {
      const { [edited.id]: _, ...others } = profile.boardLayout || {};
      if (profile.boardLayout) layoutChanged(others); // to its new group
      fillIn(edited, { category: e.target.value });
    }
    if (setting === 'sides' || setting === 'category') { refresh(); reveal(edited.id); }
  });
  on('#board-menu', 'click', (e) => {
    const index = e.target.closest('[data-item]')?.dataset.item;
    if (index === undefined) return;
    const { run } = menuItems[index];
    closeMenu();
    run();
  });
  // The menu opens under a finger that's still held: the browser would select its text or open a menu of its own.
  on('#board-menu', 'contextmenu', (e) => { if (touching) e.preventDefault(); });
  on('#board-menu', 'keydown', (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const items = [...e.currentTarget.children];
    items.at((items.indexOf(document.activeElement) + step) % items.length).focus();
  });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#board-menu')) closeMenu(); if (!e.target.closest('.board-tools, [data-more]')) closeTools(); }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || page !== 'board' || root.querySelector('dialog[open]')) return;
    if (menuItems) closeMenu();
    else if (connecting) stopConnecting();
    else select(null);
  });
  window.addEventListener('pagehide', remember);
  wireCanvas(root.querySelector('#board-canvas'));
}

function closeTools() {
  const open = root.querySelector('.board-tools.is-open');
  open?.classList.remove('is-open');
  open?.previousElementSibling.setAttribute('aria-expanded', false);
  return !!open;
}

// A phone's keyboard makes the page smaller (in the app) or covers part of it (in a browser): then the board gets the part
// that's left. Either way, the field that's typed in stays in sight.
let roomBefore = Infinity;
function fitToKeyboard() {
  const { height, offsetTop, scale } = window.visualViewport ?? {};
  const covered = page !== null && scale < 1.01 && window.innerHeight - height > 120;
  root.style.height = covered ? `${height}px` : '';
  root.style.top = covered ? `${offsetTop}px` : '';
  const field = document.activeElement;
  if (height < roomBefore - 60 && field?.matches('input, textarea') && field.closest('.board-panel, .scheme-body')) field.scrollIntoView({ block: 'center' });
  roomBefore = height;
}

// The details on a phone: their head is dragged up for the whole screen and down to close. A tap does the same.
function setSheet(full) {
  const panel = root.querySelector('#board-panel');
  panel.style.height = '';
  panel.classList.toggle('is-full', full);
  if (!full && graph?.positions[selected]) keepInView(selected);
}

function wireSheet(panel) {
  let pull = null; // { y, height, moved }
  const headOf = (e) => sheet.matches && !e.target.closest('button') && e.target.closest('.board-panel-head');
  panel.addEventListener('pointerdown', (e) => {
    if (!headOf(e)) return;
    leaveNote();
    pull = { y: e.clientY, height: panel.offsetHeight, moved: false };
    panel.setPointerCapture(e.pointerId);
  });
  panel.addEventListener('pointermove', (e) => {
    if (!pull || (!pull.moved && Math.abs(e.clientY - pull.y) < 6)) return;
    pull.moved = true;
    panel.style.height = `${Math.max(0, pull.height + pull.y - e.clientY)}px`;
  });
  const release = (e) => {
    if (!pull) return;
    const { moved, y } = pull;
    pull = null;
    const part = panel.offsetHeight / panel.parentElement.clientHeight;
    const wasFull = panel.classList.contains('is-full');
    if (!moved) setSheet(e.type === 'pointerup' && !wasFull);
    else if (e.clientY > y && part < 0.35) select(null);
    else setSheet(e.clientY < y ? part > 0.6 : part > 0.85);
  };
  panel.addEventListener('pointerup', release);
  panel.addEventListener('pointercancel', release);
  // Room to type, above the keyboard.
  panel.addEventListener('focusin', (e) => {
    if (sheet.matches && e.target.matches('input:not([type="checkbox"]), textarea')) setSheet(true);
  });
}

function setMessage(text) {
  const el = root.querySelector('#board-message');
  el.textContent = text;
  el.classList.toggle('hidden', !text);
}

function setColor(target, color) {
  const [kind, id] = target.split('/');
  if (color) colors[kind][id] = color;
  else delete colors[kind][id];
  app.saveColors(colors);
  draw();
}

const groupColor = (group) => colors?.groups[group] || GROUP_COLORS[group];
// A scheme that started as a worked-out one keeps that one's colour until it gets another.
const ownColor = (scheme) => colors?.schemes[scheme.id] ?? colors?.schemes[scheme.from];
const colorOf = (scheme) => COLORS[ownColor(scheme)] || COLORS[groupColor(scheme.category)] || COLORS.stone;
const schemeOf = (exerciseId) => graph.schemes.find((s) => s.id === graph.links.find((l) => l.exerciseId === exerciseId)?.schemeId);

function symbol(scheme) {
  const index = scheme && graph.symbols[scheme.id];
  if (index === undefined) return '';
  const [color, shape] = SYMBOLS[index];
  return `<svg class="board-symbol" width="15" height="15" viewBox="0 0 16 16" fill="${color}" role="img" aria-label="Shared progression ${index + 1}">${shape}</svg>`;
}

// One bar per week, so a block's build-up and its light weeks can be seen at a glance. Repeated weeks are fainter.
function weekBars(scheme) {
  const effort = (w) => Math.max(0, ...w.sessions.flatMap((s) => s.groups.map((g) => (g.rpe != null ? g.rpe / 10 : g.percent ?? 0))));
  const weeks = blockWeeks(scheme);
  const bars = [];
  for (let week = 1; week <= Math.max(9, ...weeks.map((w) => w.week)); week++) {
    const w = weeks.find((x) => x.week === week);
    const value = w ? effort(w) : null;
    const height = value == null ? 2 : value === 0 ? 8 : Math.round(4 + Math.min(1, Math.max(0, (value - 0.55) / 0.4)) * 18);
    bars.push(`<i class="${value == null ? 'off' : w.repeats ? 'again' : ''}" style="height:${height}px"></i>`);
  }
  return `<span class="board-bars" aria-hidden="true">${bars.join('')}</span>`;
}

function weeksText(s) {
  const n = s.weeks.length;
  return `${n} ${n === 1 ? 'week' : 'weeks'}${blockWeeks(s).some((w) => w.repeats) ? ', repeats' : ''}${testGroup(s) ? ', max test' : ''}`;
}

function cardHtml(item, type) {
  const { x, y } = graph.positions[item.id];
  const scheme = type === 'scheme' ? item : schemeOf(item.id);
  const locked = type === 'scheme' && (item.category === 'original' || item.locked);
  const badges = `${type === 'exercise' && item.sides === 'each' ? '<span class="board-sides" title="Left and right logged separately">L R</span>' : ''}${symbol(scheme)}${locked ? LOCK : ''}`;
  const meta = type === 'scheme' ? `<span class="board-card-meta">${METHODS[item.method]}, ${weeksText(item)}</span>${weekBars(item)}` : '';
  return `<button class="board-card board-card-${type}${item.unused ? ' is-unused' : ''}" data-id="${esc(item.id)}"
    style="--kind:${scheme ? colorOf(scheme) : COLORS[groupColor(item.category)]};left:${x}px;top:${y}px;width:${CARD_W}px;height:${CARD_H[type]}px" title="${esc(item.name)}">
    <span class="board-card-top"><span class="board-card-name">${esc(item.name)}</span>${badges}</span>${meta}</button>`;
}

// From the side of the exercise that faces the scheme, wherever the two have been moved.
function arrowPath(link) {
  const a = graph.positions[link.exerciseId];
  const b = graph.positions[link.schemeId];
  const HEAD = 9; // room for the arrowhead
  const ay = a.y + CARD_H.exercise / 2;
  const by = b.y + CARD_H.scheme / 2;
  if (b.x < a.x + CARD_W + 30 && b.x + CARD_W + 30 > a.x) { // above or below each other
    const down = by > ay;
    const x1 = a.x + CARD_W / 2;
    const x2 = b.x + CARD_W / 2;
    const y1 = down ? a.y + CARD_H.exercise : a.y;
    const y2 = down ? b.y - HEAD : b.y + CARD_H.scheme + HEAD;
    const bend = Math.max(24, Math.abs(y2 - y1) / 2) * (down ? 1 : -1);
    return `M${x1} ${y1} C${x1} ${y1 + bend} ${x2} ${y2 - bend} ${x2} ${y2}`;
  }
  const right = b.x > a.x;
  const x1 = right ? a.x + CARD_W : a.x;
  const x2 = right ? b.x - HEAD : b.x + CARD_W + HEAD;
  const bend = Math.max(40, Math.abs(x2 - x1) / 2) * (right ? 1 : -1);
  return `M${x1} ${ay} C${x1 + bend} ${ay} ${x2 - bend} ${by} ${x2} ${by}`;
}

function draw() {
  const world = root.querySelector('#board-world');
  if (!graph) { world.innerHTML = ''; drawPanel(); return; }
  const visible = (id) => !graph.hidden.has(id);
  const shown = [...graph.exercises, ...graph.schemes].filter((c) => visible(c.id));
  const links = graph.links.filter((l) => visible(l.exerciseId) && visible(l.schemeId));
  setMessage(shown.length ? '' : 'No cards to show here.');
  world.innerHTML = `
    <svg class="board-arrows" width="1" height="1" aria-hidden="true">
      <defs><marker id="board-arrowhead" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker></defs>
      ${links.map((l) => `<path class="board-arrow-grip" data-from="${esc(l.exerciseId)}" data-to="${esc(l.schemeId)}" d="${arrowPath(l)}"><title>Drag to another progression</title></path><path class="board-arrow" data-from="${esc(l.exerciseId)}" data-to="${esc(l.schemeId)}" d="${arrowPath(l)}" marker-end="url(#board-arrowhead)"/>`).join('')}
      <g id="board-drafts"></g>
    </svg>
    ${graph.blocks.filter((b) => shown.some((c) => c.category === b.id)).map((b) => {
      const { x, y } = graph.positions[`block:${b.id}`];
      return `<div class="board-block" data-id="block:${b.id}" style="left:${x}px;top:${y}px;width:${PAIR_W}px" title="Drag to move the whole group"><h2>${b.title}</h2>${b.id === 'original' ? `${LOCK}<span>Locked</span>` : ''}</div>`;
    }).join('')}
    ${graph.exercises.filter((e) => visible(e.id)).map((e) => cardHtml(e, 'exercise')).join('')}
    ${graph.schemes.filter((s) => visible(s.id)).map((s) => cardHtml(s, 'scheme')).join('')}`;
  root.querySelector('#board-legend').innerHTML = BLOCKS.map((b) => `<span><i style="background:${COLORS[groupColor(b.id)]}"></i>${b.title}</span>`).join('');
  chosen = new Set([...chosen].filter((id) => graph.positions[id] && visible(id)));
  if (graph.hidden.has(selected)) selected = null;
  showHint();
  applyEmphasis();
  drawPanel();
}

// Search dims what doesn't match; a selected card dims what it isn't connected to.
function applyEmphasis() {
  if (!graph) return;
  const matches = matchingIds();
  const near = graph.positions[selected] && new Set([selected, ...graph.links.flatMap((l) => (l.exerciseId === selected ? [l.schemeId] : l.schemeId === selected ? [l.exerciseId] : []))]);
  const strong = matches || near;
  root.querySelectorAll('.board-card').forEach((el) => {
    const { id } = el.dataset;
    el.classList.toggle('is-selected', chosen.has(id));
    el.classList.toggle('is-dim', !!strong && !strong.has(id));
  });
  root.querySelectorAll('.board-arrow[data-from]').forEach((el) => {
    const { from, to } = el.dataset;
    const mine = !matches && !!selected && (from === selected || to === selected);
    el.classList.toggle('is-strong', mine);
    el.classList.toggle('is-dim', !!strong && !(matches ? matches.has(from) && matches.has(to) : mine));
  });
}

// The cards whose name matches the search, with what they're connected to. null: nothing is being searched for.
function matchingIds() {
  const words = root.querySelector('#board-search').value.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const hits = new Set([...graph.exercises, ...graph.schemes].filter((i) => words.every((w) => i.name.toLowerCase().includes(w))).map((i) => i.id));
  const result = new Set(hits);
  graph.links.forEach((l) => {
    if (hits.has(l.exerciseId)) result.add(l.schemeId);
    if (hits.has(l.schemeId)) result.add(l.exerciseId);
  });
  return result;
}

function centreOnMatches() {
  const ids = graph && matchingIds();
  if (ids?.size) centreOn([...ids]);
}

// Selects one card and shows its details, or nothing.
function select(id) {
  selected = id;
  picking = false;
  chosen = new Set(graph?.positions[id] ? [id] : []);
  applyEmphasis();
  drawPanel();
  showHint();
  if (sheet.matches && graph?.positions[id]) keepInView(id);
}

// Selects a card without its details, which would cover it on a phone.
function mark(id) {
  selected = null;
  chosen = new Set([id]);
  applyEmphasis();
  drawPanel();
  showHint();
}

// Selecting by touch: from now on each tap adds a card or takes it out, until Done.
function pick(ids) {
  picking = true;
  selected = null;
  chosen = new Set(ids);
  applyEmphasis();
  drawPanel();
  showHint();
}

// Selects several cards. Details are for one at a time.
function selectMany(ids) {
  if (ids.length === 1) { select(ids[0]); return; }
  selected = null;
  chosen = new Set(ids);
  applyEmphasis();
  drawPanel();
}

// A note still being written counts as written.
function leaveNote() {
  if (document.activeElement?.matches('[data-note], [data-target], [data-e1rm], [data-setting="name"]')) document.activeElement.blur();
}

function clearSelection() {
  selected = null;
  picking = false;
  chosen = new Set();
}

function organizeAll() {
  graph.positions = organize(graph.positions, graph.schemes);
  layoutChanged();
  draw();
  fit();
}

function showHint() {
  const hint = root.querySelector('#board-hint');
  const button = (action, label) => `<button class="btn btn-secondary" data-hint="${action}">${label}</button>`;
  hint.classList.toggle('is-picking', picking && !connecting);
  if (connecting) {
    hint.innerHTML = touchFirst.matches || touching
      ? `<span>${connecting.sticky ? 'Tap the progression to connect to' : 'Let go on a progression'}</span>${connecting.sticky ? button('cancel', 'Cancel') : ''}`
      : 'Click the progression to connect to. Esc cancels.';
  } else if (picking) {
    hint.innerHTML = `<span>${chosen.size ? `${chosen.size} selected` : 'Tap cards to select them'}</span>${exercisesAmong([...chosen]).length ? button('connect', 'Connect') : ''}${button('done', 'Done')}`;
  } else {
    hint.textContent = touchFirst.matches ? 'Hold a card or the background for more. Pinch to zoom.' : 'Drag to select. Hold Space, or use the middle mouse button, to move around.';
  }
}

// ========== RIGHT-CLICK MENU, OR HOLDING A FINGER STILL ==========
let menuItems = null;
function openMenu(x, y, items) {
  const menu = root.querySelector('#board-menu');
  menuItems = items.filter(Boolean);
  menu.innerHTML = menuItems.map((item, i) => `<button role="menuitem" data-item="${i}">${esc(item.label)}</button>`).join('');
  menu.classList.remove('hidden');
  const area = root.querySelector('.board-body').getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(x - area.left, area.width - menu.offsetWidth - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(y - area.top, area.height - menu.offsetHeight - 8))}px`;
  menu.firstElementChild.focus({ preventScroll: true });
}

function closeMenu() {
  if (!menuItems) return;
  menuItems = null;
  root.querySelector('#board-menu').classList.add('hidden');
}

function menuFor(id, point) {
  if (!id) {
    return [
      { label: 'New progression', run: () => createScheme({ x: point.x, y: point.y }) },
      touching && { label: 'Select cards', run: () => pick([...chosen]) },
      { label: 'Organize', run: organizeAll },
      { label: 'Show everything', run: fit }
    ];
  }
  // With a mouse: Shift or Ctrl and a click.
  const more = touching && !picking && { label: 'Select more cards', run: () => pick([...chosen]) };
  const scheme = graph.schemes.find((s) => s.id === id);
  if (scheme) {
    const original = isOriginal(scheme);
    return [
      { label: original || scheme.locked ? 'Open' : 'Edit', run: () => openProgressions(id) },
      { label: 'Copy and edit', run: () => copyAndEdit(scheme) },
      !original && { label: scheme.locked ? 'Unlock' : 'Lock', run: () => toggleLock(scheme) },
      isOwn(id) && (scheme.archived || scheme.unused) && { label: scheme.archived ? 'Bring back from the archive' : 'Archive', run: () => setArchived(id, !scheme.archived) },
      isOwn(id) && !scheme.locked && { label: 'Delete', run: () => deleteFromBoard(id) },
      more
    ];
  }
  const ids = exercisesAmong(chosen.has(id) ? [...chosen] : [id]);
  const several = ids.length > 1;
  return [
    { label: several ? `Connect ${ids.length} exercises to another progression` : 'Connect to another progression', run: () => startConnecting(ids, true) },
    ids.some(differs) && { label: "Back to the program's progression", run: () => connect(ids, null) },
    !several && schemeOf(id) && { label: 'Open its progression', run: () => openProgressions(schemeOf(id).id) },
    !several && !isOriginal(graph.exercises.find((e) => e.id === id)) && { label: 'Rename', run: () => { select(id); root.querySelector('[data-setting="name"]').select(); } },
    !several && { label: 'Edit note', run: () => { select(id); root.querySelector('[data-note]').focus(); } },
    more
  ];
}

// ========== CONNECTING ==========
const exercisesAmong = (ids) => ids.filter((id) => graph.links.some((l) => l.exerciseId === id));

// The exercises' arrows follow the mouse. sticky: until a click, instead of until the mouse button is released.
function startConnecting(ids, sticky) {
  if (phone.matches && selected) mark(selected); // the details would cover what to connect to
  connecting = { ids, sticky };
  root.querySelector('#board-canvas').classList.add('is-connecting');
  root.querySelectorAll('.board-arrow').forEach((el) => el.classList.toggle('is-held', ids.includes(el.dataset.from)));
  showHint();
}

function stopConnecting(keepSticky = false) {
  if (!connecting || (keepSticky && connecting.sticky)) return;
  connecting = null;
  root.querySelector('#board-canvas').classList.remove('is-connecting');
  root.querySelectorAll('.is-held, .is-target').forEach((el) => el.classList.remove('is-held', 'is-target'));
  const group = root.querySelector('#board-drafts');
  if (group) group.innerHTML = '';
  showHint();
}

const schemeAt = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('.board-card-scheme') ?? null;

function drawConnecting(e, point) {
  const target = schemeAt(e);
  root.querySelectorAll('.is-target').forEach((el) => el.classList.remove('is-target'));
  target?.classList.add('is-target');
  root.querySelector('#board-drafts').innerHTML = connecting.ids.map((id) => {
    const a = graph.positions[id];
    const right = point.x > a.x + CARD_W / 2;
    const x1 = right ? a.x + CARD_W : a.x;
    const y1 = a.y + CARD_H.exercise / 2;
    const bend = Math.max(30, Math.abs(point.x - x1) / 2) * (right ? 1 : -1);
    return `<path class="board-arrow is-strong" d="M${x1} ${y1} C${x1 + bend} ${y1} ${point.x - bend} ${point.y} ${point.x} ${point.y}" marker-end="url(#board-arrowhead)"/>`;
  }).join('');
}

function finishConnecting(e) {
  const { ids } = connecting;
  const target = schemeAt(e)?.dataset.id;
  stopConnecting();
  if (target) connect(ids, target);
}

// ========== DETAILS ==========
function drawPanel() {
  leaveNote();
  const panel = root.querySelector('#board-panel');
  const exercise = selected && graph?.exercises.find((e) => e.id === selected);
  const scheme = selected && graph?.schemes.find((s) => s.id === selected);
  panel.classList.toggle('hidden', !exercise && !scheme && selected !== 'colors');
  if (panel.classList.contains('hidden')) panel.classList.remove('is-full');
  if (selected === 'colors' && graph) { panel.innerHTML = colorSettings(); return; }
  if (!exercise && !scheme) { panel.innerHTML = ''; return; }
  const item = exercise || scheme;
  panel.innerHTML = `
    <div class="board-panel-head" style="--kind:${exercise ? (schemeOf(item.id) ? colorOf(schemeOf(item.id)) : COLORS.stone) : colorOf(scheme)}">
      <p>${exercise ? 'Exercise' : 'Progression scheme'}</p>
      <h2>${esc(item.name)}</h2>
      <button class="btn-icon" data-close aria-label="Close details">&times;</button>
    </div>
    ${item.category === 'original' ? `<p class="board-panel-note">${LOCK} ${exercise ? 'Part of the original TSA program.' : "Part of the original TSA program, so it can't be changed. Copy it to make your own version."}</p>` : ''}
    ${exercise ? exerciseDetails(exercise) : schemeDetails(scheme)}`;
  panel.scrollTop = 0;
}

const swatches = (target, current, resetLabel) => `<div class="board-swatches" data-color-for="${esc(target)}">
  ${Object.entries(COLORS).map(([name, hex]) => `<button data-color="${name}" class="${name === current ? 'is-current' : ''}" style="background:${hex}" aria-label="${name}" aria-pressed="${name === current}" title="${name}"></button>`).join('')}
  ${resetLabel ? `<button data-color="" class="board-swatch-reset">${resetLabel}</button>` : ''}</div>`;

const colorSettings = () => `
  <div class="board-panel-head"><h2>Colours</h2><button class="btn-icon" data-close aria-label="Close details">&times;</button></div>
  <p class="board-panel-note">An exercise has the colour of the progression it follows. One progression can also have its own colour: click its card.</p>
  ${BLOCKS.map((b) => `<h3>${b.title}</h3>${swatches(`groups/${b.id}`, groupColor(b.id))}`).join('')}`;

const goLink = (item, label = item.name) => `<button class="board-go" data-go="${esc(item.id)}">${esc(label)}</button>`;

function exerciseDetails(e) {
  const link = graph.links.find((l) => l.exerciseId === e.id);
  const scheme = link && graph.schemes.find((s) => s.id === link.schemeId);
  const options = (list) => list.map((s) => `<option value="${esc(s.id)}" ${s.id === link?.schemeId ? 'selected' : ''}>${esc(nameInList(s, ownSchemes))}</option>`).join('');
  return `
    ${isOriginal(e) ? '' : `
      <h3><label for="board-name">Name</label></h3>
      <input id="board-name" class="board-select" data-exercise="${esc(e.id)}" data-setting="name" value="${esc(e.name)}" maxlength="120" autocomplete="off" />
      <h3><label for="board-group">Group</label></h3>
      <select id="board-group" class="board-select" data-exercise="${esc(e.id)}" data-setting="category">${BLOCKS.filter((b) => b.id !== 'original').map((b) => `<option value="${b.id}" ${b.id === e.category ? 'selected' : ''}>${b.title}</option>`).join('')}</select>`}
    <h3>Progression in this profile</h3>
    ${scheme ? `<select class="board-select" data-progression aria-label="Progression">
        ${differs(e.id) ? "<option value=\"\">Back to the program's progression</option>" : ''}
        ${BLOCKS.map((b) => `<optgroup label="${b.title}">${options(allSchemes().filter((s) => s.category === b.id && (!s.archived || s.id === link.schemeId)))}</optgroup>`).join('')}</select>
      ${goLink(scheme, 'Show it on the board')}
      ${graph.workouts.changes.some((c) => c.exerciseId === e.id) ? '<p class="board-panel-note">The workouts still have the sets from before. Press Update workouts to change them.</p>' : ''}` : '<p>Not used in this profile.</p>'}
    <h3><label for="board-note">General note</label></h3>
    <textarea id="board-note" class="board-textarea" data-note="${esc(e.id)}" rows="5" maxlength="4000" placeholder="Setup, cues, anything to remember">${esc(details?.[e.id]?.note ?? e.instructions)}</textarea>
    <p class="board-panel-note">The same in every profile with this exercise. Weights go in the table below.</p>
    ${scheme ? `<h3><label for="board-e1rm">e1RM, real kg</label></h3>
      ${usesMaxes(e.id) ? '<p class="board-panel-note">Comes from your maxes in Setup.</p>' : `<input id="board-e1rm" class="board-select" data-e1rm="${esc(e.id)}" inputmode="decimal" value="${esc(e1rmOf(e.id) ?? '')}" placeholder="Not set" autocomplete="off" />
      <button class="btn btn-secondary" data-calculate aria-expanded="false" aria-controls="board-calc">Calculate from a set</button>
      ${calculatorHtml()}
      <p class="board-panel-note">Gives the weeks below a weight, from their % of 1RM or from their RPE and lowest reps.</p>`}
      ${usesMaxes(e.id) ? '' : machineField(e.id)}
      ${usesMaxes(e.id) ? '' : jumpField(e.id) + earningField(e, scheme)}
      <h3>Weeks</h3>${weekTable(scheme, link)}` : ''}
    ${scheme ? '<p class="board-panel-note">Targets are real weights, for this exercise only. A grey one comes from the top set, the e1RM or the note on that workout card, in that order. Type a weight to set your own.</p>' : ''}
    ${scheme ? repeatField(e.id, scheme) : ''}
    <h3>Logging</h3>
    <label class="board-check"><input type="checkbox" data-exercise="${esc(e.id)}" data-setting="sides" ${e.sides === 'each' ? 'checked' : ''} /> Left and right arm separately</label>`;
}

function jumpField(id) {
  const jump = jumpOf(id);
  return `<h3><label for="board-jump">Smallest jump</label></h3>
    <select id="board-jump" class="board-select" data-jump="${esc(id)}"><option value="">Standard (rounds to ${app.standardJump} kg)</option>${app.jumpChoices(profile.plateSettings, jump).map((kg) => `<option value="${esc(kg)}" ${kg === jump ? 'selected' : ''}>${esc(kg)} kg</option>`).join('')}</select>
    <p class="board-panel-note">The choices come from the weights you have. Change those in the exercise's Edit form on a workout.</p>`;
}

function earningField({ id, name }, scheme) {
  if (keepsWeight(scheme)) return `<h3>Adding weight</h3><p class="board-panel-note">This progression keeps the weight the same (${METHODS[scheme.method]}), so more weight is never suggested. Change its Method if you want that.</p>`;
  const { on, step, whole } = profile.earning?.[name] || {};
  return `<h3>Adding weight</h3>
    <label class="board-check"><input type="checkbox" data-earning="${esc(id)}" data-choice="on" ${on ? 'checked' : ''} /> Suggest more weight when every set earns it</label>
    <label class="board-check"><input type="checkbox" data-earning="${esc(id)}" data-choice="whole" ${whole ? 'checked' : ''} /> Look at all sets, not just the first</label>
    <div id="board-earning" class="${on || whole ? '' : 'hidden'}"><label class="board-panel-note" for="board-step">How much to add, real kg</label>
      <input id="board-step" class="board-select" data-earning="${esc(id)}" inputmode="decimal" value="${esc(step ?? '')}" placeholder="${esc(jumpOf(id) ?? defaultStep(scheme.rules))}" data-standard="${defaultStep(scheme.rules)}" autocomplete="off" />
      <p class="board-panel-note">The workout card asks first. ${e1rmOf(id) ? "A week you raise there gets a weight of its own and no longer follows the e1RM. The e1RM is kept: empty that week's target below to go back to it." : 'A week you raise there gets that weight as its target below.'}</p></div>`;
}

// The weeks an exercise can do again: the same rules as repeatWeek(), without working it out for each of them.
let lastRepeat = null; // { profileId, week, undo }, since the board was opened
function repeatField(id, scheme) {
  if (usesMaxes(id) || scheme.category === 'original') return '';
  const weeks = [...new Set(Object.entries(graph.workouts.places).filter(([, p]) => p.exerciseId === id).map(([at]) => Number(at.split('-')[0])))].filter((w) => w < BLOCK_WEEKS).sort((a, b) => a - b);
  const undo = lastRepeat?.profileId === profileId && lastRepeat.undo.id === id;
  return !weeks.length ? '' : `<h3><label for="board-again">Do a week again</label></h3>
    <select id="board-again" class="board-select">${weeks.map((w) => `<option value="${w}">Week ${w}</option>`).join('')}</select>
    <button class="btn btn-secondary" data-repeat="${esc(id)}">Repeat…</button>
    ${undo ? `<button class="btn btn-secondary" data-undo-repeat>Undo: week ${lastRepeat.week} was repeated</button>` : ''}`;
}

// Shows what moves, and moves it after a yes. What's logged can have changed on the phone meanwhile, so it's read again.
async function askRepeat(exerciseId, week) {
  const id = profileId;
  const latest = async () => {
    const fresh = await app.loadProfile(id).catch(() => null);
    if (id !== profileId) return null;
    if (!fresh) app.toast('Could not load the workouts. Nothing was changed.');
    return fresh && { ...fresh, links: profile.links, boardLayout: profile.boardLayout };
  };
  const planFor = (from) => {
    const at = Object.entries(graph.workouts.places).find(([place, p]) => p.exerciseId === exerciseId && place.startsWith(`${week}-`))?.[0].split('-').map(Number);
    return at && repeatWeek(from, app.program, ownSchemes, at);
  };
  const fresh = await latest();
  if (!fresh) return;
  profile = fresh;
  refresh();
  const plan = planFor(fresh);
  if (!plan) return;
  if (plan.logged) { app.toast(loggedText(plan), 5000); return; }
  const dialog = root.querySelector('#board-workouts');
  dialog.onchange = null;
  dialog.innerHTML = `<h2>Repeat week ${week}?</h2><div class="board-changes">${repeatHtml(plan, week, graph.exercises)}</div>
    <div class="board-actions"><button class="btn btn-secondary" data-cancel>${plan.changes.length ? 'Cancel' : 'Close'}</button>
      ${plan.changes.length ? `<button class="btn btn-primary" data-apply>Repeat week ${week}</button>` : ''}</div>`;
  dialog.onclick = async (e) => {
    if (e.target.closest('[data-cancel]')) dialog.close();
    if (!e.target.closest('[data-apply]')) return;
    dialog.close();
    const now = await latest();
    const sure = now && planFor(now);
    if (!sure) return;
    if (sure.logged) { app.toast(loggedText(sure), 5000); return; }
    saveMoved(sure.data);
    lastRepeat = { profileId: id, week, undo: sure.undo };
    refresh();
    app.toast(`Week ${week} comes again in week ${week + 1}`);
  };
  dialog.showModal();
}

async function undoRepeated() {
  const { profileId: id, undo } = lastRepeat;
  const fresh = await app.loadProfile(id).catch(() => null);
  if (!fresh || id !== profileId) return;
  const data = undoRepeat({ ...fresh, links: profile.links }, undo);
  lastRepeat = null;
  if (data) saveMoved(data);
  refresh();
  app.toast(data ? 'The weeks are as they were' : 'Those days have changed since, so nothing was undone', 4000);
}

function saveMoved(data) {
  app.saveWorkouts(profileId, data);
  Object.assign(profile, data);
}

function machineField(exerciseId) {
  const machine = machineOf(exerciseId);
  const all = [...app.machines()].sort((a, b) => a.name.localeCompare(b.name));
  return `<h3><label for="board-machine">Machine</label></h3>
    <div class="board-machine">
      ${machine?.thumb ? `<button class="machine-thumb" data-picture aria-label="Show the picture"><img src="${esc(machine.thumb)}" alt="" /></button>` : ''}
      <select id="board-machine" class="board-select" data-machine><option value="">No machine</option>
        ${all.map((m) => `<option value="${esc(m.id)}" ${m === machine ? 'selected' : ''}>${esc(m.name || 'Unnamed machine')}</option>`).join('')}
        <option value="new">New machine…</option></select></div>
    ${machine ? '<p class="board-panel-note">Below each target in the weeks is what to set on it.</p>' : ''}`;
}

// The e1RM from one heavy set, the same way as in the app's RPE calculator.
const calculatorHtml = () => {
  const options = (values) => values.map((v) => `<option>${v}</option>`).join('');
  return `<div id="board-calc" class="board-calc hidden">
    <label>Weight, real kg<input data-calc="weight" class="board-select" inputmode="decimal" autocomplete="off" /></label>
    <label>Reps<select data-calc="reps" class="board-select"><option value=""></option>${options(Array.from({ length: 12 }, (_, i) => i + 1))}</select></label>
    <label>RPE<select data-calc="rpe" class="board-select"><option value="">Not sure</option>${options([10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6])}</select></label>
    <button class="btn btn-primary" data-use-e1rm disabled>Fill in weight and reps</button>
  </div>`;
};

function updateCalculator() {
  const value = (name) => root.querySelector(`[data-calc="${name}"]`).value;
  const kg = app.estimate1RM(parseNumber(value('weight'), 'targetKg'), value('reps'), value('rpe'));
  const button = root.querySelector('[data-use-e1rm]');
  button.disabled = !kg;
  button.dataset.useE1rm = kg ?? '';
  button.textContent = kg ? `Use ${kg} kg` : 'Fill in weight and reps';
}

function showCalculator(open) {
  root.querySelector('#board-calc').classList.toggle('hidden', !open);
  root.querySelector('[data-calculate]').setAttribute('aria-expanded', open);
  root.querySelector(open ? '[data-calc="weight"]' : '[data-calculate]').focus();
}

function schemeDetails(s) {
  const users = graph.links.filter((l) => l.schemeId === s.id).map((l) => graph.exercises.find((e) => e.id === l.exerciseId));
  const own = !isOriginal(s);
  return `
    <div class="board-actions">
      ${own ? `<button class="btn btn-primary" data-edit>${s.locked ? 'Open' : 'Edit'}</button>` : ''}
      <button class="btn ${own ? 'btn-secondary' : 'btn-primary'}" data-copy>Copy and edit</button>
      ${own ? `<button class="btn btn-secondary" data-lock>${s.locked ? 'Unlock' : 'Lock'}</button>
      <button class="btn btn-danger" data-delete ${isOwn(s.id) && !s.locked ? '' : 'disabled'}>Delete</button>` : ''}
    </div>
    ${own && !isOwn(s.id) ? "<p class=\"board-panel-note\">It comes from your workouts, so it can't be deleted while exercises follow it. Connect them to another progression first.</p>" : ''}
    <h3>Method</h3><p>${METHODS[s.method]}</p>
    ${s.rules && !keepsWeight(s) ? `<p>${ruleText(s.rules, s.method)}</p>` : ''}
    ${s.note ? `<p class="board-text">${esc(s.note)}</p>` : ''}
    <h3>Used by</h3>
    ${users.length ? users.map((u) => goLink(u)).join('') : '<p>No exercise in this profile.</p>'}
    <h3>Colour</h3>${swatches(`schemes/${s.id}`, ownColor(s), ownColor(s) ? 'Use the group colour' : '')}
    <h3>Weeks</h3>${weekTable(s)}`;
}

const KINDS = { top: 'Top set', backoff: 'Back-off', work: '', test: 'Max test' };

// With a link: that exercise's own values, and a field for each target.
function weekTable(scheme, link = null) {
  const targets = link && targetsOf(scheme, link);
  const withKg = link || scheme.weeks.some((w) => w.sessions.some((s) => s.groups.some((g) => g.targetKg != null)));
  const targetCell = (g, week, key) => {
    if (!withKg) return '';
    const { value, hint, place, fromMaxes } = targets?.[key] ?? { value: g.targetKg ?? '' };
    // A percentage of a 1RM in Setup decides the weight by itself. Without a place it isn't in the workouts yet.
    if (!place || (fromMaxes && value === '')) return `<td class="board-kg">${value === '' ? '' : `${value} kg`}</td>`;
    return `<td class="board-kg"><input data-target="${key}" data-exercise="${esc(link.exerciseId)}" inputmode="decimal" value="${value}" placeholder="${esc(hint || '–')}" aria-label="Week ${week}, target in real kg" autocomplete="off" /><small>${onMachine(link.exerciseId, value || hint)}</small></td>`;
  };
  const rows = blockWeeks(scheme, link?.repeated).map((w) => {
    if (w.repeats && !link) return `<tbody class="is-again"><tr><th>${w.week}</th><td>Same as week ${w.repeats}</td>${withKg ? '<td></td>' : ''}</tr></tbody>`;
    const lines = w.sessions.flatMap((s, si) => s.groups.map((g, gi) => {
      const key = `${w.week}-${si}-${gi}`;
      const day = w.sessions.length > 1 && gi === 0 ? `<b>Day ${s.day}</b>` : '';
      const kind = KINDS[g.kind] ? `<small>${KINDS[g.kind]}</small>` : '';
      return `<tr>${si + gi === 0 ? `<th rowspan="${w.sessions.reduce((n, x) => n + x.groups.length, 0)}">${w.week}</th>` : ''}
        <td>${day}${kind}${esc(describeGroup({ ...g, ...link?.overrides[key], targetKg: null }))}</td>${targetCell(g, w.week, key)}</tr>`;
    }));
    const remarks = w.sessions.filter((s) => s.note).map((s) => `<tr><td></td><td colspan="2" class="board-text">${esc(s.note)}</td></tr>`);
    return `<tbody>${lines.join('')}${remarks.join('')}</tbody>`;
  });
  return `<table class="board-weeks"><thead><tr><th>Week</th><th>Sets</th>${withKg ? '<th class="board-kg">Target, real kg</th>' : ''}</tr></thead>${rows.join('')}</table>`;
}

// ========== MOVING AROUND ==========
function applyView() {
  root.querySelector('#board-world').style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`;
  root.querySelector('#board-zoom-value').textContent = `${Math.round(view.zoom * 100)}%`;
}

const clampZoom = (z) => Math.min(ZOOM.max, Math.max(phone.matches ? PHONE_MIN_ZOOM : ZOOM.min, z));

// Keeps the point under (px, py) in place; without one, the middle of the canvas.
function zoomAt(factor, px, py) {
  const { clientWidth, clientHeight } = root.querySelector('#board-canvas');
  const cx = px ?? clientWidth / 2;
  const cy = py ?? clientHeight / 2;
  const zoom = clampZoom(view.zoom * factor);
  const ratio = zoom / view.zoom;
  view = { x: cx - (cx - view.x) * ratio, y: cy - (cy - view.y) * ratio, zoom };
  applyView();
}

function frame(box, maxZoom) {
  const { clientWidth, clientHeight } = root.querySelector('#board-canvas');
  const margin = phone.matches ? 14 : 40;
  const height = clientHeight - (phone.matches ? 84 : 40); // the colour legend is at the bottom, on a phone below the hint
  const zoom = clampZoom(Math.min(maxZoom, (clientWidth - margin * 2) / box.w, (height - margin * 2) / box.h));
  view = { x: (clientWidth - box.w * zoom) / 2 - box.x * zoom, y: (height - box.h * zoom) / 2 - box.y * zoom, zoom };
  applyView();
}

const boxOf = (ids) => {
  const boxes = boxesOf(Object.fromEntries(ids.map((id) => [id, graph.positions[id]])), graph.schemes);
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
};

function fit() {
  if (!graph) return;
  const shown = [...graph.exercises, ...graph.schemes].filter((c) => !graph.hidden.has(c.id));
  if (!shown.length) return;
  const titles = graph.blocks.filter((b) => shown.some((c) => c.category === b.id)).map((b) => `block:${b.id}`);
  frame(boxOf([...titles, ...shown.map((c) => c.id)]), 1);
}

// What to see first. A whole board is too small to read on a phone: there it's the top of the first group, as wide as fits.
function showStart() {
  const shown = graph && [...graph.exercises, ...graph.schemes].filter((c) => !graph.hidden.has(c.id));
  if (!phone.matches || !shown?.length) { fit(); return; }
  const corners = graph.blocks.filter((b) => shown.some((c) => c.category === b.id)).map((b) => graph.positions[`block:${b.id}`]);
  const first = corners.reduce((a, b) => (b.y < a.y || (b.y === a.y && b.x < a.x) ? b : a));
  const { clientWidth } = root.querySelector('#board-canvas');
  const zoom = clampZoom(Math.min(0.9, (clientWidth - 24) / PAIR_W));
  view = { x: 12 - first.x * zoom, y: 12 - first.y * zoom, zoom };
  applyView();
}

// Moves the view just enough to show a card, without zooming.
function keepInView(id) {
  const { clientWidth, clientHeight } = root.querySelector('#board-canvas');
  const box = boxOf([id]);
  const shift = (from, size, room) => (from + size > room - 12 ? Math.max(12 - from, room - 12 - from - size) : Math.max(0, 12 - from));
  view = {
    ...view,
    x: view.x + shift(box.x * view.zoom + view.x, box.w * view.zoom, clientWidth),
    y: view.y + shift(box.y * view.zoom + view.y, box.h * view.zoom, clientHeight)
  };
  applyView();
}

function centreOn(ids) {
  frame(boxOf(ids), Math.max(view.zoom, 0.9));
}

function reveal(id) {
  const card = root.querySelector(`[data-id="${CSS.escape(id)}"]`).getBoundingClientRect();
  const canvas = root.querySelector('#board-canvas').getBoundingClientRect();
  if (card.left < canvas.left || card.right > canvas.right || card.top < canvas.top || card.bottom > canvas.bottom) centreOn([id]);
}

// ========== MOVING CARDS ==========
// A block's title takes its cards along.
function idsMovedWith(id) {
  if (!id.startsWith('block:')) return [id];
  const category = id.slice(6);
  return [id, ...[...graph.exercises, ...graph.schemes].filter((i) => i.category === category).map((i) => i.id)];
}

function moveTo(id, x, y) {
  graph.positions[id] = { x, y };
  const el = root.querySelector(`[data-id="${CSS.escape(id)}"]`);
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
}

function redrawArrows(ids) {
  root.querySelectorAll('.board-arrow[data-from], .board-arrow-grip').forEach((el) => {
    const { from, to } = el.dataset;
    if (ids.includes(from) || ids.includes(to)) el.setAttribute('d', arrowPath({ exerciseId: from, schemeId: to }));
  });
}

// Saved with the profile. Kept for cards that aren't shown right now (unused originals) too.
function layoutChanged(positions = { ...profile.boardLayout, ...graph.positions }) {
  profile.boardLayout = positions && Object.fromEntries(Object.entries(positions).map(([id, p]) => [id, { x: Math.round(p.x), y: Math.round(p.y) }]));
  clearTimeout(layoutTimer);
  const save = { id: profileId, positions: profile.boardLayout };
  layoutTimer = setTimeout(saveLayoutNow, 600);
  unsavedLayout = save;
}

let unsavedLayout = null;
function saveLayoutNow() {
  clearTimeout(layoutTimer);
  if (unsavedLayout) app.saveLayout(unsavedLayout.id, unsavedLayout.positions);
  unsavedLayout = null;
}

// Mouse, left button: drag a card, an arrow, or a box around cards. Middle button, or Space held down: move the view.
// Touch: a finger moves the view wherever it starts, since cards fill a small screen, and two fingers zoom. Holding a
// finger still opens the menu; moving it from there drags what's under it, as the mouse does.
const HOLD_MS = 450;
const EDGE = 44;           // this close to the edge, a finger that drags something also moves the view
function wireCanvas(canvas) {
  let drag = null;         // { kind: 'cards' | 'arrow' | 'box' | 'pan' | 'click', ... }
  let spaceDown = false;
  const fingers = new Map(); // pointer id -> where it is, { clientX, clientY }
  let pinch = null;
  let holdTimer = null;
  let gestureEnd = -Infinity; // a tap's click comes a moment after the finger is lifted; one that ends a gesture isn't a tap
  const pointOf = (e) => {
    const box = canvas.getBoundingClientRect();
    return { x: (e.clientX - box.left - view.x) / view.zoom, y: (e.clientY - box.top - view.y) / view.zoom };
  };
  canvas.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }); // no scroll mode or paste
  const box = document.createElement('div');
  box.className = 'board-box hidden';
  canvas.appendChild(box);

  // What dragging does from here: { kind, ... }. id: a card's or a group title's.
  const dragOf = (id, arrow, e) => {
    if (arrow) return { kind: 'arrow', exercise: arrow };
    if (!id) return { kind: 'box', keep: picking || e.shiftKey || e.ctrlKey || e.metaKey ? [...chosen] : [] };
    const ids = chosen.has(id) ? [...new Set([...chosen].flatMap(idsMovedWith))] : idsMovedWith(id);
    return { kind: 'cards', ids, from: ids.map((i) => graph.positions[i]) };
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (!graph || e.button > 1) return;
    touching = e.pointerType === 'touch';
    const id = e.target.closest('.board-world [data-id]')?.dataset.id;
    const arrow = e.target.closest('.board-arrow-grip')?.dataset.from;
    const base = { pointer: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false, point: pointOf(e) };
    if (touching) {
      if (!fingers.size) gestureEnd = -Infinity;
      fingers.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
      if (fingers.size > 1) { startPinch(); return; }
      drag = { ...base, kind: 'pan', view: { ...view }, id, arrow };
      if (!connecting) holdTimer = setTimeout(hold, HOLD_MS);
    } else if (e.button === 1 || spaceDown) {
      e.preventDefault();
      drag = { ...base, kind: 'pan', view: { ...view } };
    } else if (connecting) {
      drag = { ...base, kind: 'click' };
    } else {
      drag = { ...base, ...dragOf(id, arrow, e) };
    }
  });

  function hold() {
    const { id, arrow, pointer } = drag;
    const at = fingers.get(pointer);
    const card = id?.startsWith('block:') ? null : id ?? arrow ?? null;
    drag.held = true;
    if (card && !chosen.has(card)) mark(card);
    openMenu(at.clientX, at.clientY, menuFor(card, pointOf(at)));
  }

  function startPinch() {
    clearTimeout(holdTimer);
    closeMenu();
    if (drag) finish(false);
    drag = null;
    const [a, b] = [...fingers.values()];
    const area = canvas.getBoundingClientRect();
    const middle = () => ({ x: (a.clientX + b.clientX) / 2 - area.left, y: (a.clientY + b.clientY) / 2 - area.top });
    const distance = () => Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
    pinch = { middle, distance, start: middle(), length: distance(), view: { ...view } };
  }

  canvas.addEventListener('pointermove', (e) => {
    const finger = fingers.get(e.pointerId);
    if (finger) Object.assign(finger, { clientX: e.clientX, clientY: e.clientY });
    if (pinch) {
      const { start, length, view: before } = pinch;
      const zoom = clampZoom(before.zoom * (pinch.distance() / length));
      const now = pinch.middle();
      view = { x: now.x - (start.x - before.x) * (zoom / before.zoom), y: now.y - (start.y - before.y) * (zoom / before.zoom), zoom };
      applyView();
      return;
    }
    if (connecting && graph && e.pointerType !== 'touch') drawConnecting(e, pointOf(e));
    if (!drag || drag.over || e.pointerId !== drag.pointer || drag.kind === 'click') return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < (finger ? 10 : 4)) return;
      drag.moved = true;
      clearTimeout(holdTimer);
      if (drag.held) {
        closeMenu();
        Object.assign(drag, dragOf(drag.id, drag.arrow, e));
        requestAnimationFrame(moveAtEdge);
      }
      canvas.setPointerCapture(drag.pointer);
      canvas.classList.toggle('is-panning', drag.kind === 'pan' || drag.kind === 'cards');
      if (drag.kind === 'arrow') startConnecting(chosen.has(drag.exercise) ? exercisesAmong([...chosen]) : [drag.exercise], false);
    }
    follow(e);
  });

  // Takes along what's being dragged. at: where the pointer is, { clientX, clientY }.
  function follow(at) {
    const p = pointOf(at);
    if (drag.kind === 'pan') {
      view = { ...view, x: drag.view.x + at.clientX - drag.startX, y: drag.view.y + at.clientY - drag.startY };
      applyView();
    } else if (drag.kind === 'cards') {
      drag.ids.forEach((id, i) => moveTo(id, drag.from[i].x + p.x - drag.point.x, drag.from[i].y + p.y - drag.point.y));
      redrawArrows(drag.ids);
    } else if (drag.kind === 'arrow') {
      if (connecting) drawConnecting(at, p);
    } else if (drag.kind === 'box') {
      const area = { x: Math.min(p.x, drag.point.x), y: Math.min(p.y, drag.point.y), w: Math.abs(p.x - drag.point.x), h: Math.abs(p.y - drag.point.y) };
      Object.assign(box.style, { left: `${area.x * view.zoom + view.x}px`, top: `${area.y * view.zoom + view.y}px`, width: `${area.w * view.zoom}px`, height: `${area.h * view.zoom}px` });
      box.classList.remove('hidden');
      const inside = boxesOf(graph.positions, graph.schemes).filter((b) => b.cols === 1 && !graph.hidden.has(b.id) && b.x < area.x + area.w && area.x < b.x + b.w && b.y < area.y + area.h && area.y < b.y + b.h);
      chosen = new Set([...drag.keep, ...inside.map((b) => b.id)]);
      selected = null;
      applyEmphasis();
    }
  }

  // Little of the board fits on a phone, so a finger that drags something to the edge moves the view on.
  function moveAtEdge() {
    const at = drag?.held && drag.moved && !drag.over && fingers.get(drag.pointer);
    if (!at) return;
    const area = canvas.getBoundingClientRect();
    const step = (value, low, high) => (value < low + EDGE ? Math.min(1, (low + EDGE - value) / EDGE) : value > high - EDGE ? -Math.min(1, (value - high + EDGE) / EDGE) : 0) * 9;
    const x = step(at.clientX, area.left, area.right);
    const y = step(at.clientY, area.top, area.bottom);
    if (x || y) {
      view = { ...view, x: view.x + x, y: view.y + y };
      applyView();
      follow(at);
    }
    requestAnimationFrame(moveAtEdge);
  }

  // done: the pointer was lifted where the person wanted it. Otherwise it was interrupted.
  function finish(done, e) {
    canvas.classList.remove('is-panning');
    box.classList.add('hidden');
    if (!drag?.moved) return;
    if (drag.kind === 'cards') layoutChanged();
    if (!done) stopConnecting(drag.kind !== 'arrow');
    else if (drag.kind === 'arrow' && connecting) finishConnecting(e);
    else if (drag.kind === 'box') {
      if (drag.held) pick([...chosen]);
      else selectMany([...chosen]);
    }
  }

  const end = (e) => {
    clearTimeout(holdTimer);
    fingers.delete(e.pointerId);
    if (pinch) {
      gestureEnd = performance.now();
      if (fingers.size > 1) { startPinch(); return; }
      pinch = null;
      // The finger that's left goes on moving the view.
      const [left] = fingers;
      drag = left ? { pointer: left[0], startX: left[1].clientX, startY: left[1].clientY, moved: true, kind: 'pan', view: { ...view } } : null;
      return;
    }
    if (!drag || e.pointerId !== drag.pointer) return;
    if (drag.moved || drag.held) gestureEnd = performance.now();
    finish(e.type === 'pointerup', e);
    const ended = drag;
    ended.over = true;
    setTimeout(() => { if (drag === ended) drag = null; }); // after the click that follows, which must know this was a drag
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('click', (e) => {
    if (drag?.moved || !graph || (touching && performance.now() - gestureEnd < 400)) return;
    if (connecting) {
      if (!touching || schemeAt(e)) finishConnecting(e); // a tap that misses doesn't cancel: there's a button for that
      return;
    }
    const id = e.target.closest('.board-card')?.dataset.id ?? e.target.closest('.board-arrow-grip')?.dataset.from ?? null;
    if (picking) { if (id) pick(chosen.has(id) ? [...chosen].filter((x) => x !== id) : [...chosen, id]); return; }
    if (id && (e.shiftKey || e.ctrlKey || e.metaKey)) selectMany(chosen.has(id) ? [...chosen].filter((x) => x !== id) : [...chosen, id]);
    else select(id);
  });
  canvas.addEventListener('contextmenu', (e) => {
    if (!graph) return;
    e.preventDefault();
    if (e.pointerType === 'touch' || drag?.id !== undefined || fingers.size) return; // hold() does that
    stopConnecting();
    const id = e.target.closest('.board-card')?.dataset.id ?? e.target.closest('.board-arrow-grip')?.dataset.from ?? null;
    if (id && !chosen.has(id)) select(id);
    // Opened from the keyboard, it has no position of its own.
    const at = e.clientX || e.clientY ? e : { clientX: e.target.getBoundingClientRect().left + 20, clientY: e.target.getBoundingClientRect().bottom };
    openMenu(at.clientX, at.clientY, menuFor(id, pointOf(at)));
  });
  // With the mouse over the board, Space is for moving it, even if a button was just clicked.
  const holdsSpace = (e) => e.code === 'Space' && page === 'board' && canvas.matches(':hover') && !document.activeElement.matches('input, textarea, select');
  document.addEventListener('keydown', (e) => {
    if (!holdsSpace(e)) return;
    e.preventDefault();
    spaceDown = true;
    canvas.classList.add('can-pan');
  });
  document.addEventListener('keyup', (e) => {
    if (e.code !== 'Space') return;
    if (spaceDown) e.preventDefault();
    spaceDown = false;
    canvas.classList.remove('can-pan');
  });
  // Arrow keys move the card that has focus.
  canvas.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
    const id = e.target.closest('.board-card')?.dataset.id;
    if (!step || !id) return;
    e.preventDefault();
    moveTo(id, graph.positions[id].x + step[0], graph.positions[id].y + step[1]);
    redrawArrows([id]);
    layoutChanged();
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const box = canvas.getBoundingClientRect();
    zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)), e.clientX - box.left, e.clientY - box.top);
  }, { passive: false });
  // Tabbing to a card outside the view: the browser would scroll the canvas, which the board's own view doesn't know of.
  canvas.addEventListener('focusin', (e) => {
    canvas.scrollTo(0, 0);
    const card = e.target.closest('.board-card');
    if (card?.matches(':focus-visible')) reveal(card.dataset.id);
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveLayoutNow(); });
}
