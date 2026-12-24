// The Progressions page, on top of the board (board.js): all schemes in a sidebar, and the editor of the chosen one.
// Every change is saved as it's made.
import {
  addGroup, addWeek, BLOCK_WEEKS, blockWeeks, duplicateWeek, escapeHtml as esc, lastBodyWeek, METHODS, newScheme, parseNumber,
  parseRange, removeWeek, setTest, TEST_WEEK, testGroup
} from './library.js';

const METHOD_HELP = {
  double: 'Add reps first. Once the sets reach the top of the rep range, the weight goes up and the reps start over.',
  percentage: "Each set is a percentage of the exercise's own 1RM.",
  rpe: 'You choose the weight, so that the set ends at the planned RPE.',
  time: 'Hold for longer first. Once every set reaches the longest hold in the weeks, the weight goes up and the hold starts over.',
  fixed: 'The weight stays the same, for speed and technique work. More weight is never suggested.',
  maintenance: 'No planned progress, for recovery and prehab. More weight is never suggested.',
  custom: 'Your own rules. Write them in the note.'
};
const ADDS_WEIGHT = ['double', 'time', 'rpe', 'custom'];
const KIND_NAMES = { top: 'Top set', backoff: 'Back-off sets', work: 'Sets', test: 'Max test' };
// A set's fields, in order: the table's head, or on a phone above each field.
const LABELS = { sets: 'Sets', reps: 'Reps', hold: 'Hold, s', rpe: 'RPE', percent: '% of 1RM', percentOfTop: '% of top set', targetKg: 'Target, real kg' };
const SAVE_DELAY_MS = 500;
const UNDO_STEPS = 50;

// A small screen, also a phone on its side. The board (board.js) uses it too.
export const phone = globalThis.matchMedia?.('(max-width: 899px), (max-height: 500px)') ?? { matches: false };

let page = null;
let listOnly = false;  // on a phone: the list was opened by itself, so there's no editor to go back to
let scheme = null;     // the working copy
let handlers = null;
let readOnly = false;  // an original
let canDelete = false;
let undo = [];
let timer = null;

// options: { readOnly, canDelete }. actions: { groups(), colorOf(scheme), onSelect(id), onNew(), onChange(scheme),
//   onCopy(scheme), onWorkouts(), waiting() (see waitingWorkouts() in board.js), confirmDelete(scheme) (a promise of yes or no), onDelete(scheme), onBack() }; groups() gives [{ title, schemes: [{ id, name, locked, color, users }] }].
export function openEditor(original, options, actions) {
  handlers = actions;
  if (scheme?.id === original.id) return; // the app drew itself again: keep what's being typed
  leaveField();
  save();
  ({ readOnly, canDelete } = options);
  scheme = structuredClone(original);
  undo = [];
  if (!page) build();
  page.classList.remove('hidden', 'is-listing');
  draw();
  page.querySelector('.scheme-body').scrollTop = 0;
  page.querySelector('.scheme-list [aria-current]')?.scrollIntoView({ block: 'nearest' });
}

// A field still being edited counts as a change.
function leaveField() {
  if (page?.contains(document.activeElement)) document.activeElement.blur();
}

export function selectName() {
  page.querySelector('.scheme-name').select();
}

// On a phone the list of progressions is a page of its own, instead of beside the editor.
export function showList(only = true) {
  listOnly = only;
  page.classList.add('is-listing');
}

// Back to the editor. Returns false if that isn't where the person came from.
export function closeList() {
  if (!phone.matches || listOnly || !page?.classList.contains('is-listing')) return false;
  page.classList.remove('is-listing');
  return true;
}

export function closeEditor() {
  if (!scheme) return;
  leaveField();
  save();
  scheme = null;
  page.classList.add('hidden');
}

function save() {
  if (!timer) return;
  clearTimeout(timer);
  timer = null;
  handlers.onChange(structuredClone(scheme));
  canDelete = true;
  drawList();
  showWaiting();
  showArchive();
  const button = page.querySelector('[data-do="delete"]');
  if (button) button.disabled = scheme.locked;
}

// A progression an exercise here follows can't go to the archive.
function showArchive() {
  const button = page.querySelector('[data-do="archive"]');
  if (!button || scheme.archived) return;
  const { users = 0 } = handlers.groups().flatMap((g) => g.schemes).find((s) => s.id === scheme.id) ?? {};
  button.disabled = users > 0 || !canDelete;
  button.title = users ? 'Exercises in this profile follow it. Connect them to another progression first.' : 'Put it away without deleting it';
}

// Makes a change, keeping the state before it for Undo.
function change(edit) {
  undo.push(JSON.stringify(scheme));
  if (undo.length > UNDO_STEPS) undo.shift();
  edit();
  clearTimeout(timer);
  timer = setTimeout(save, SAVE_DELAY_MS);
  showWaiting();
}

function build() {
  page = document.createElement('div');
  page.className = 'scheme-page hidden';
  document.getElementById('board').appendChild(page);
  page.addEventListener('click', onClick);
  page.addEventListener('change', onChange);
  // Enter finishes a field, as it would in a spreadsheet.
  page.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input')) e.target.blur(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
}

// ========== DRAWING ==========
// Called by the board too, after the workouts changed. Right after an edit the button is on: what it comes to is only known
// once that's saved.
export function showWaiting() {
  if (!scheme) return;
  const { label, any } = handlers.waiting();
  const button = page.querySelector('[data-do="workouts"]');
  button.textContent = label;
  button.disabled = !any && !timer;
}
function draw() {
  const locked = readOnly || scheme.locked || scheme.archived;
  const scrolled = page.querySelector('.scheme-body')?.scrollTop ?? 0;
  const listScrolled = page.querySelector('.scheme-list')?.scrollTop ?? 0;
  page.innerHTML = `
    <header class="board-bar">
      <button class="btn-icon" data-do="back" aria-label="Back to the board" title="Back to the board"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg></button>
      <input class="scheme-name" data-set="name" aria-label="Name" title="Name" placeholder="Name" value="${esc(scheme.name)}" maxlength="80" ${locked ? 'disabled' : ''} />
      <h1 class="scheme-title">Progressions</h1>
      <button class="btn-icon scheme-all" data-do="list" aria-label="All progressions" title="All progressions"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg></button>
      <button class="btn-icon board-more" data-more aria-label="More" aria-expanded="false"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg></button>
      <div class="board-tools">
        ${readOnly ? `<button class="btn btn-secondary" data-do="workouts">Update workouts</button><button class="btn btn-primary" data-do="copy">Copy and edit</button>` : `
        <button class="btn btn-primary" data-do="workouts">Update workouts</button>
        <button class="btn btn-secondary" data-do="undo" ${undo.length && !locked ? '' : 'disabled'}>Undo</button>
        <button class="btn btn-secondary" data-do="copy">Copy</button>
        ${scheme.archived ? '<button class="btn btn-primary" data-do="archive">Bring back</button>' : `
        <button class="btn btn-secondary" data-do="lock" aria-pressed="${!!scheme.locked}">${scheme.locked ? 'Unlock' : 'Lock'}</button>
        <button class="btn btn-secondary" data-do="archive">Archive</button>`}
        <button class="btn btn-danger" data-do="delete" ${scheme.locked || !canDelete ? 'disabled' : ''}>Delete</button>`}
      </div>
    </header>
    <div class="scheme-main">
    <nav class="scheme-list" aria-label="Progressions"></nav>
    <div class="scheme-body">
      ${readOnly ? '<p class="scheme-locked">Part of the original TSA program, so it can\'t be changed. Copy it to make your own version.</p>'
    : scheme.archived ? '<p class="scheme-locked">In the archive: not on the board, and not to choose for an exercise. Bring it back to edit or use it.</p>'
    : locked ? '<p class="scheme-locked">This progression is locked, so it can\'t be changed by accident. Unlock it to edit.</p>' : ''}
      <div id="scheme-overview"></div>
      <div class="scheme-columns">
        <fieldset class="scheme-weeks" ${locked ? 'disabled' : ''}>
          ${scheme.weeks.map(weekHtml).join('')}
          ${lastBodyWeek(scheme) < BLOCK_WEEKS ? '<button class="btn-add" data-do="add-week">+ Add week</button>' : ''}
        </fieldset>
        <div class="scheme-side">
          ${e1rmsHtml()}
          <fieldset class="scheme-settings" ${locked ? 'disabled' : ''}>${settingsHtml()}</fieldset>
        </div>
      </div>
    </div>
    </div>`;
  drawOverview();
  drawList();
  showWaiting();
  showArchive();
  page.querySelector('.scheme-body').scrollTop = scrolled;
  page.querySelector('.scheme-list').scrollTop = listScrolled;
}

function drawList() {
  const list = page.querySelector('.scheme-list');
  const item = (s) => {
    const current = s.id === scheme.id;
    const uses = s.users === 1 ? '1 exercise' : `${s.users} exercises`;
    return `<button data-do="select" data-id="${esc(s.id)}" ${current ? 'aria-current="true"' : ''}>
      <i style="background:${s.color}"></i><span>${esc(current ? scheme.name : s.name)}<small>${s.users ? `Used by ${uses}` : 'Not used in this profile'}${s.locked ? ', locked' : ''}</small></span></button>`;
  };
  list.innerHTML = `<button class="btn btn-primary" data-do="new">New progression</button>
    ${handlers.groups().filter((g) => g.schemes.length).map((g) => `<h2>${g.title}</h2>${g.schemes.map(item).join('')}`).join('')}`;
}

// The whole block at a glance: own weeks, repeated ones, gaps and the test.
function drawOverview() {
  page.style.setProperty('--kind', handlers.colorOf(scheme));
  const locked = readOnly || scheme.locked || scheme.archived;
  const weeks = blockWeeks(scheme);
  const cells = [];
  for (let week = 1; week <= TEST_WEEK; week++) {
    const w = weeks.find((x) => x.week === week);
    const groups = w ? w.sessions.flatMap((s) => s.groups) : [];
    const rpe = Math.max(0, ...groups.map((g) => g.rpe ?? 0));
    const percent = Math.max(0, ...groups.map((g) => g.percent ?? 0));
    const effort = rpe ? rpe / 10 : percent;
    const height = effort ? Math.round(6 + Math.min(1, Math.max(0, (effort - 0.55) / 0.4)) * 30) : w ? 10 : 2;
    const label = !w ? 'Nothing planned' : w.repeats ? `Same as week ${w.repeats}` : groups.some((g) => g.kind === 'test') ? 'Max test' : rpe ? `RPE ${rpe}` : percent ? `${Math.round(percent * 1000) / 10}%` : 'Planned';
    const action = !w && !locked ? `data-do="add-week" data-week="${week}" title="Add week ${week}"` : w ? `data-do="go" data-week="${w.repeats ?? week}"` : 'disabled';
    cells.push(`<button class="scheme-cell${!w ? ' is-empty' : w.repeats ? ' is-again' : ''}" ${action}><i style="height:${height}px"></i><b>${week}</b><span>${!w && !locked ? '+ Add' : label}</span></button>`);
  }
  page.querySelector('#scheme-overview').innerHTML = cells.join('');
}

const part = (value) => (value == null ? '' : Math.round(value * 1000) / 10);
// The e1RMs of the exercises that follow this progression. Not squat, bench and deadlift: theirs are in Setup.
const knownE1rms = () => handlers.e1rms().filter((e) => e.kg && !e.fromMaxes).map((e) => e.kg);
// Exercises with different e1RMs give different numbers: then it's the lowest and the highest.
const range = (values) => {
  const known = values.filter((v) => v != null);
  const [min, max] = [Math.min(...known), Math.max(...known)];
  return !known.length ? '–' : min === max ? `${min}` : `${min}–${max}`;
};
// What a set's weight comes to, in grey where no target is filled in: a back-off's share of the top set, or else from the e1RM.
function weightHint(g, groups) {
  const top = groups.find((x) => x.kind === 'top');
  const known = handlers.e1rms().filter((e) => e.kg && !e.fromMaxes);
  return range((known.length ? known : [{ kg: null, rounding: handlers.standardJump }]).map(({ kg: e1rm, rounding }) => {
    const fromE1rm = (set) => handlers.weightFromE1rm(e1rm, { percent: set.percent, reps: set.reps?.min, rpe: set.rpe }, rounding);
    const topKg = g.kind === 'backoff' && g.percentOfTop && top ? top.targetKg ?? fromE1rm(top) : null;
    return topKg ? handlers.toJump(topKg * g.percentOfTop, rounding) : fromE1rm(g);
  }));
}
// And the other way: which part of the e1RM a target is.
const percentHint = (g) => range(g.targetKg ? knownE1rms().map((e1rm) => part(g.targetKg / e1rm)) : []);

function drawHints() {
  page.querySelectorAll('tr[data-group-index]').forEach((row) => {
    const { groups } = scheme.weeks[indexOf(row, 'week')].sessions[indexOf(row, 'session')];
    const group = groups[indexOf(row, 'group')];
    row.querySelector('[data-field="targetKg"]').placeholder = weightHint(group, groups);
    row.querySelector('[data-field="percent"]').placeholder = percentHint(group);
  });
}
const num = (value) => (value == null ? '' : value);
const repsValue = (g) => (g.totalReps ?? (g.reps ? (g.reps.min === g.reps.max ? g.reps.min : `${g.reps.min}-${g.reps.max}`) : g.repsText ?? ''));

function weekHtml(w, wi) {
  return `
    <section class="scheme-week" data-week-index="${wi}" id="scheme-week-${w.week}">
      <div class="scheme-week-head">
        <h2>Week ${w.week}</h2>
        <button class="link-btn" data-do="duplicate-week" ${w.week < TEST_WEEK && lastBodyWeek(scheme) < BLOCK_WEEKS ? '' : 'disabled'}>Duplicate</button>
        <button class="link-btn" data-do="remove-week" ${scheme.weeks.length > 1 ? '' : 'disabled'}>Remove</button>
      </div>
      ${w.sessions.map((s, si) => sessionHtml(s, wi, si, w.sessions.length)).join('')}
      <button class="link-btn scheme-add-day" data-do="add-day">+ Training day</button>
    </section>`;
}

function sessionHtml(s, wi, si, count) {
  return `
    <div class="scheme-session" data-session-index="${si}">
      ${count > 1 ? `<div class="scheme-day"><h3>Training day ${si + 1}</h3><button class="link-btn" data-do="remove-day">Remove day</button></div>` : ''}
      <table>
        <thead><tr><th>Type</th>${Object.values(LABELS).map((label) => `<th>${label}</th>`).join('')}<th></th></tr></thead>
        <tbody>${s.groups.map((g, gi) => groupHtml(g, `Week ${scheme.weeks[wi].week}`, gi, s.groups)).join('')}</tbody>
      </table>
      <div class="scheme-add">
        <button data-do="add-group" data-kind="top">+ Top set</button>
        <button data-do="add-group" data-kind="backoff">+ Back-off sets</button>
        <button data-do="add-group" data-kind="work">+ Sets</button>
      </div>
      <label class="scheme-note">Note for ${count > 1 ? `training day ${si + 1}` : 'this training day'}<textarea data-session-note rows="${s.note ? 2 : 1}" maxlength="1000" placeholder="Anything to remember that day">${esc(s.note || '')}</textarea></label>
    </div>`;
}

function groupHtml(g, where, gi, groups) {
  const field = (name, value, label, mode = 'decimal', placeholder = '') =>
    `<td data-label="${LABELS[name]}"><input data-field="${name}" inputmode="${mode}" value="${esc(value)}" placeholder="${esc(placeholder)}" aria-label="${where}, ${label}" autocomplete="off" /></td>`;
  return `
    <tr data-group-index="${gi}" class="scheme-group-${g.kind}">
      <td><select data-field="kind" aria-label="${where}, type">${Object.entries(KIND_NAMES).map(([id, name]) => `<option value="${id}" ${g.kind === id ? 'selected' : ''}>${name}</option>`).join('')}</select></td>
      ${field('sets', num(g.sets), 'sets', 'numeric', 'any')}
      ${field('reps', repsValue(g), 'reps', 'text')}
      ${field('hold', num(g.hold), 'hold in seconds', 'numeric', '–')}
      ${field('rpe', g.rpe == null ? '' : `${g.rpe}${g.rpeOpen ? '+' : ''}`, 'RPE', 'decimal', '–')}
      ${field('percent', g.percent == null ? '' : Math.round(g.percent * 1000) / 10, 'percent of 1RM', 'decimal', percentHint(g))}
      ${g.kind === 'backoff' ? field('percentOfTop', part(g.percentOfTop), 'percent of the top set', 'decimal', '–') : '<td></td>'}
      ${field('targetKg', num(g.targetKg), 'target in real kg', 'decimal', weightHint(g, groups))}
      <td><button class="btn-icon" data-do="remove-group" aria-label="Remove these sets" title="Remove">&times;</button></td>
    </tr>`;
}

function settingsHtml() {
  const option = (value, label, current) => `<option value="${value}" ${value === current ? 'selected' : ''}>${label}</option>`;
  const { rules } = scheme;
  const goal = scheme.method === 'time' ? 'the longest hold' : 'the top of the range';
  const last = lastBodyWeek(scheme);
  const test = testGroup(scheme);
  return `
    <label class="scheme-field">Method
      <select data-set="method">${Object.entries(METHODS).map(([id, name]) => option(id, name, scheme.method)).join('')}</select></label>
    <p class="scheme-help">${METHOD_HELP[scheme.method]}</p>
    ${ADDS_WEIGHT.includes(scheme.method) ? `
      <div class="scheme-field">When to add weight
        <select data-set="earnedBy" aria-label="When to add weight">
          ${option('allSets', `All sets reach ${goal}`, rules?.earnedBy)}${option('topSet', `The top set reaches ${goal}`, rules?.earnedBy)}</select></div>
      <div class="scheme-pair">
        <label class="scheme-field">Add, kg<input data-set="increment" value="${rules?.increment ? (rules.increment.min === rules.increment.max ? rules.increment.min : `${rules.increment.min}-${rules.increment.max}`) : ''}" placeholder="1-2.5" /></label>
        <label class="scheme-field">Highest RPE<input data-set="maxRpe" inputmode="decimal" value="${num(rules?.maxRpe)}" placeholder="None" /></label>
      </div>` : ''}
    <label class="scheme-toggle"><input type="checkbox" data-set="repeat" ${scheme.repeat ? 'checked' : ''} ${last >= BLOCK_WEEKS ? 'disabled' : ''} /> Repeat until week ${BLOCK_WEEKS}</label>
    <p class="scheme-help">${last >= BLOCK_WEEKS ? `It already has ${last} weeks, so there's nothing to repeat.` : `After week ${last} it starts over from week 1.`}</p>
    <label class="scheme-toggle"><input type="checkbox" data-set="test" ${test ? 'checked' : ''} /> Max test in week ${TEST_WEEK}</label>
    ${test ? `<p class="scheme-help">Change its reps and RPE in week ${TEST_WEEK}.</p>` : ''}
    ${readOnly ? '' : `<label class="scheme-field">Group on the board
      <select data-set="category">${option('armwrestling', 'Armwrestling', scheme.category)}${option('accessory', 'Other', scheme.category)}</select></label>`}
    <label class="scheme-field">Note<textarea data-set="note" rows="4" maxlength="2000">${esc(scheme.note || '')}</textarea></label>
    <p class="scheme-help">Target is always the real weight. It counts for every exercise that follows this progression, except one with its own.</p>
    <p class="scheme-help">Your workouts change when you press Update workouts. You see what will change first.</p>`;
}

// Each exercise has its own e1RM, so these aren't part of the progression: a lock doesn't cover them, nor does Undo.
function e1rmsHtml() {
  const exercises = handlers.e1rms();
  return !exercises.length ? '' : `<section><h2>e1RM, real kg</h2>
    ${exercises.map((e) => `<label class="scheme-field">${esc(e.name)}${e.fromMaxes ? '<br>From your maxes in Setup' : `<input data-e1rm="${esc(e.id)}" inputmode="decimal" value="${esc(e.kg ?? '')}" placeholder="Not set" autocomplete="off" />`}</label>`).join('')}
    <p class="scheme-help">Gives each exercise its weights, from % of 1RM or from RPE and the lowest reps. A target you type goes first.</p></section>`;
}

// ========== CHANGES ==========
const indexOf = (el, name) => Number(el.closest(`[data-${name}-index]`)?.getAttribute(`data-${name}-index`));

function onClick(e) {
  const button = e.target.closest('[data-do]');
  if (!button || button.disabled) return;
  const action = button.dataset.do;
  const wi = indexOf(button, 'week');
  const si = indexOf(button, 'session');
  const redraw = (edit) => { change(edit); draw(); };
  if (action === 'back') { if (!closeList()) handlers.onBack(); }
  else if (action === 'list') { leaveField(); showList(false); }
  else if (action === 'go') page.querySelector(`#scheme-week-${button.dataset.week}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  else if (action === 'select') { leaveField(); page.classList.remove('is-listing'); handlers.onSelect(button.dataset.id); }
  else if (action === 'new') { leaveField(); save(); handlers.onNew(); }
  else if (action === 'copy') { save(); handlers.onCopy(structuredClone(scheme)); }
  else if (action === 'workouts') { leaveField(); save(); handlers.onWorkouts(); }
  else if (action === 'lock') redraw(() => { scheme.locked = !scheme.locked; });
  else if (action === 'archive') { redraw(() => { scheme.archived = !scheme.archived; }); save(); }
  else if (action === 'undo') {
    scheme = JSON.parse(undo.pop());
    clearTimeout(timer);
    timer = setTimeout(save, SAVE_DELAY_MS);
    draw();
  } else if (action === 'delete') {
    leaveField();
    const asked = scheme;
    handlers.confirmDelete(asked).then((yes) => {
      if (!yes || scheme?.id !== asked.id) return;
      clearTimeout(timer);
      timer = null; // or leaving would save it again
      const gone = scheme;
      scheme = null;
      handlers.onDelete(gone);
    });
  } else if (action === 'add-week') {
    const week = Number(button.dataset.week) || undefined;
    redraw(() => addWeek(scheme, week));
    page.querySelector(`#scheme-week-${week ?? lastBodyWeek(scheme)}`).scrollIntoView({ block: 'nearest' });
  } else if (action === 'duplicate-week') redraw(() => duplicateWeek(scheme, wi));
  else if (action === 'remove-week') redraw(() => removeWeek(scheme, wi));
  else if (action === 'add-day') {
    redraw(() => {
      const { sessions } = scheme.weeks[wi];
      sessions.push({ ...structuredClone(sessions.at(-1)), note: '', day: sessions.at(-1).day + 1 });
    });
  } else if (action === 'remove-day') redraw(() => scheme.weeks[wi].sessions.splice(si, 1));
  else if (action === 'add-group') redraw(() => addGroup(scheme.weeks[wi].sessions[si], button.dataset.kind));
  else if (action === 'remove-group') redraw(() => scheme.weeks[wi].sessions[si].groups.splice(indexOf(button, 'group'), 1));
}

// A field that was filled in. Only what depends on it is drawn again, so the next field keeps its focus.
function onChange(e) {
  const el = e.target;
  if (!scheme) return;
  if (el.dataset.e1rm) { handlers.onE1rm(el); drawHints(); return; }
  if (el.dataset.field) {
    const group = scheme.weeks[indexOf(el, 'week')].sessions[indexOf(el, 'session')].groups[indexOf(el, 'group')];
    change(() => setGroupField(group, el.dataset.field, el.value));
    if (el.dataset.field === 'kind') { draw(); return; } // other fields, and the test may have come or gone
    const row = el.closest('tr');
    row.className = `scheme-group-${group.kind}`;
    const shown = { sets: num(group.sets), reps: repsValue(group), hold: num(group.hold), rpe: group.rpe == null ? '' : `${group.rpe}${group.rpeOpen ? '+' : ''}`, percent: group.percent == null ? '' : Math.round(group.percent * 1000) / 10, percentOfTop: part(group.percentOfTop), targetKg: num(group.targetKg) };
    row.querySelectorAll('input').forEach((input) => { input.value = shown[input.dataset.field]; });
    drawHints();
    drawOverview();
  } else if (el.hasAttribute('data-session-note')) {
    change(() => { scheme.weeks[indexOf(el, 'week')].sessions[indexOf(el, 'session')].note = el.value.trim(); });
  } else if (el.dataset.set === 'test') {
    change(() => setTest(scheme, el.checked));
    draw();
  } else if (el.dataset.set) {
    change(() => setSchemeField(el.dataset.set, el));
    if (el.dataset.set === 'name') el.value = scheme.name;
    else page.querySelector('.scheme-settings').innerHTML = settingsHtml();
    drawOverview();
  }
  page.querySelector('[data-do="undo"]').disabled = !undo.length;
}

// No number of sets means the reps are the day's total, in as many sets as it takes.
function setGroupField(group, field, value) {
  if (field === 'kind') {
    group.kind = value;
    if (value !== 'backoff') group.percentOfTop = null;
  }
  else if (field === 'reps' || field === 'sets') {
    const range = field === 'reps' ? parseRange(value) : group.reps || (group.totalReps ? { min: group.totalReps, max: group.totalReps } : null);
    if (field === 'sets') group.sets = parseNumber(value, 'sets');
    if (range) delete group.repsText;
    group.reps = group.sets ? range : null;
    group.totalReps = group.sets ? null : range?.max ?? null;
  } else if (field === 'percent' || field === 'percentOfTop') {
    const percent = parseNumber(value, field);
    group[field] = percent == null ? null : percent / 100;
    // With an e1RM the percentage and the target say the same thing, so the one typed last counts and the other is worked out.
    if (field === 'percent' && percent != null && knownE1rms().length) Object.assign(group, { targetKg: null, percentOfTop: null });
  } else {
    group[field] = parseNumber(value, field);
    if (field === 'targetKg' && group.targetKg && knownE1rms().length) group.percent = null;
    if (field === 'rpe') group.rpeOpen = group.rpe != null && /\+\s*$/.test(value);
  }
}

function setSchemeField(field, el) {
  const { value } = el;
  if (field === 'name') scheme.name = value.trim() || scheme.name;
  else if (field === 'method') {
    scheme.method = value;
    if (value === 'double' && !scheme.rules) scheme.rules = newScheme('', '').rules;
  } else if (field === 'repeat') scheme.repeat = el.checked;
  else if (field === 'category' || field === 'note') scheme[field] = value;
  else {
    scheme.rules = { increment: null, maxRpe: null, earnedBy: 'allSets', ...scheme.rules };
    if (field === 'earnedBy') scheme.rules.earnedBy = value;
    if (field === 'maxRpe') scheme.rules.maxRpe = parseNumber(value, 'rpe');
    if (field === 'increment') {
      const [a, b] = value.split(/[-–]/).map((t) => parseNumber(t, 'increment'));
      scheme.rules.increment = a == null && b == null ? null : { min: Math.min(a ?? b, b ?? a), max: Math.max(a ?? b, b ?? a) };
    }
  }
}
