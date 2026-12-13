// The editor of one progression scheme: a page on top of the board (board.js). Every change is saved as it's made.
import {
  addGroup, addWeek, BLOCK_WEEKS, blockWeeks, DEFAULT_TEST, duplicateWeek, escapeHtml as esc, METHODS, newScheme, parseNumber,
  parseRange, removeWeek, TEST_WEEK
} from './library.js';

const METHOD_HELP = {
  double: 'Add reps first. Once the sets reach the top of the rep range, the weight goes up and the reps start over.',
  percentage: "Each set is a percentage of the exercise's own 1RM.",
  rpe: 'You choose the weight, so that the set ends at the planned RPE.',
  time: 'Hold for longer first. Once every set reaches the planned hold, the weight goes up.',
  fixed: 'The weight stays the same, for speed and technique work.',
  maintenance: 'No planned progress, for recovery and prehab.',
  custom: 'Your own rules. Write them in the note.'
};
const ADDS_WEIGHT = ['double', 'time', 'rpe', 'custom'];
const KIND_NAMES = { top: 'Top set', backoff: 'Back-off sets', work: 'Sets' };
const SAVE_DELAY_MS = 500;
const UNDO_STEPS = 50;

let page = null;
let scheme = null;     // the working copy
let handlers = null;   // { colorOf, onChange, onCopy, onDelete, onBack }
let undo = [];
let timer = null;

export function openEditor(original, options) {
  handlers = options;
  if (scheme?.id === original.id) return; // the app drew itself again: keep what's being typed
  save();
  scheme = structuredClone(original);
  undo = [];
  if (!page) build();
  page.classList.remove('hidden');
  draw();
  page.querySelector('.scheme-body').scrollTop = 0;
}

export function closeEditor() {
  if (!scheme) return;
  document.activeElement?.blur?.(); // a field still being edited counts as a change
  save();
  scheme = null;
  page.classList.add('hidden');
}

function save() {
  if (!timer) return;
  clearTimeout(timer);
  timer = null;
  handlers.onChange(structuredClone(scheme));
}

// Makes a change, keeping the state before it for Undo.
function change(edit) {
  undo.push(JSON.stringify(scheme));
  if (undo.length > UNDO_STEPS) undo.shift();
  edit();
  clearTimeout(timer);
  timer = setTimeout(save, SAVE_DELAY_MS);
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
function draw() {
  const { locked } = scheme;
  page.innerHTML = `
    <header class="board-bar">
      <button class="btn-icon" data-do="back" aria-label="Back to the board" title="Back to the board"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg></button>
      <input class="scheme-name" data-set="name" aria-label="Name" value="${esc(scheme.name)}" maxlength="80" ${locked ? 'disabled' : ''} />
      <div class="board-tools">
        <button class="btn btn-secondary" data-do="undo" ${undo.length && !locked ? '' : 'disabled'}>Undo</button>
        <button class="btn btn-secondary" data-do="copy">Copy</button>
        <button class="btn btn-secondary" data-do="lock" aria-pressed="${locked}">${locked ? 'Unlock' : 'Lock'}</button>
        <button class="btn btn-danger" data-do="delete" ${locked ? 'disabled' : ''}>Delete</button>
      </div>
    </header>
    <div class="scheme-body">
      ${locked ? '<p class="scheme-locked">This progression is locked, so it can\'t be changed by accident. Unlock it to edit.</p>' : ''}
      <div id="scheme-overview"></div>
      <div class="scheme-columns">
        <fieldset class="scheme-weeks" ${locked ? 'disabled' : ''}>
          ${scheme.weeks.map(weekHtml).join('')}
          ${(scheme.weeks.at(-1)?.week ?? 0) < TEST_WEEK ? '<button class="btn-add" data-do="add-week">+ Add week</button>' : ''}
        </fieldset>
        <fieldset class="scheme-settings" ${locked ? 'disabled' : ''}>${settingsHtml()}</fieldset>
      </div>
    </div>`;
  drawOverview();
}

// The whole block at a glance: own weeks, repeated ones, gaps and the test.
function drawOverview() {
  page.style.setProperty('--kind', handlers.colorOf(scheme));
  const weeks = blockWeeks(scheme);
  const cells = [];
  for (let week = 1; week <= TEST_WEEK; week++) {
    const w = weeks.find((x) => x.week === week);
    const groups = w ? w.sessions.flatMap((s) => s.groups) : [];
    const rpe = Math.max(0, ...groups.map((g) => g.rpe ?? 0));
    const percent = Math.max(0, ...groups.map((g) => g.percent ?? 0));
    const effort = rpe ? rpe / 10 : percent;
    const height = effort ? Math.round(6 + Math.min(1, Math.max(0, (effort - 0.55) / 0.4)) * 30) : w ? 10 : 2;
    const label = !w ? 'Nothing planned' : w.test ? 'Max test' : w.repeats ? `Same as week ${w.repeats}` : rpe ? `RPE ${rpe}` : percent ? `${Math.round(percent * 1000) / 10}%` : 'Planned';
    const action = !w && !scheme.locked ? `data-do="add-week" data-week="${week}" title="Add week ${week}"` : w && !w.test ? `data-do="go" data-week="${w.repeats ?? week}"` : 'disabled';
    cells.push(`<button class="scheme-cell${!w ? ' is-empty' : w.repeats ? ' is-again' : ''}" ${action}><i style="height:${height}px"></i><b>${week}</b><span>${!w && !scheme.locked ? '+ Add' : label}</span></button>`);
  }
  page.querySelector('#scheme-overview').innerHTML = cells.join('');
}

const num = (value) => (value == null ? '' : value);
const repsValue = (g) => (g.totalReps ?? (g.reps ? (g.reps.min === g.reps.max ? g.reps.min : `${g.reps.min}-${g.reps.max}`) : g.repsText ?? ''));

function weekHtml(w, wi) {
  return `
    <section class="scheme-week" data-week-index="${wi}" id="scheme-week-${w.week}">
      <div class="scheme-week-head">
        <h2>Week ${w.week}</h2>
        <button class="link-btn" data-do="duplicate-week" ${(scheme.weeks.at(-1).week < TEST_WEEK) ? '' : 'disabled'}>Duplicate</button>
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
        <thead><tr><th>Type</th><th>Sets</th><th>Reps</th><th>Hold, s</th><th>RPE</th><th>% of 1RM</th><th>Target, real kg</th><th></th></tr></thead>
        <tbody>${s.groups.map((g, gi) => groupHtml(g, `Week ${scheme.weeks[wi].week}`, gi)).join('')}</tbody>
      </table>
      <div class="scheme-add">
        <button data-do="add-group" data-kind="top">+ Top set</button>
        <button data-do="add-group" data-kind="backoff">+ Back-off sets</button>
        <button data-do="add-group" data-kind="work">+ Sets</button>
      </div>
    </div>`;
}

function groupHtml(g, where, gi) {
  const field = (name, value, label, mode = 'decimal', placeholder = '') =>
    `<td><input data-field="${name}" inputmode="${mode}" value="${esc(value)}" placeholder="${placeholder}" aria-label="${where}, ${label}" autocomplete="off" /></td>`;
  return `
    <tr data-group-index="${gi}" class="scheme-group-${g.kind}">
      <td><select data-field="kind" aria-label="${where}, type">${Object.entries(KIND_NAMES).map(([id, name]) => `<option value="${id}" ${g.kind === id ? 'selected' : ''}>${name}</option>`).join('')}</select></td>
      ${field('sets', num(g.sets), 'sets', 'numeric', 'any')}
      ${field('reps', repsValue(g), 'reps', 'text')}
      ${field('hold', num(g.hold), 'hold in seconds', 'numeric', '–')}
      ${field('rpe', g.rpe == null ? '' : `${g.rpe}${g.rpeOpen ? '+' : ''}`, 'RPE', 'decimal', '–')}
      ${field('percent', g.percent == null ? '' : Math.round(g.percent * 1000) / 10, 'percent of 1RM', 'decimal', '–')}
      ${field('targetKg', num(g.targetKg), 'target in real kg', 'decimal', '–')}
      <td><button class="btn-icon" data-do="remove-group" aria-label="Remove these sets" title="Remove">&times;</button></td>
    </tr>`;
}

function settingsHtml() {
  const option = (value, label, current) => `<option value="${value}" ${value === current ? 'selected' : ''}>${label}</option>`;
  const { rules, test } = scheme;
  const last = scheme.weeks.at(-1)?.week ?? 0;
  return `
    <label class="scheme-field">Method
      <select data-set="method">${Object.entries(METHODS).map(([id, name]) => option(id, name, scheme.method)).join('')}</select></label>
    <p class="scheme-help">${METHOD_HELP[scheme.method]}</p>
    ${ADDS_WEIGHT.includes(scheme.method) ? `
      <div class="scheme-field">When to add weight
        <select data-set="earnedBy" aria-label="When to add weight">
          ${option('allSets', 'All sets reach the top of the range', rules?.earnedBy)}${option('topSet', 'The top set reaches the top of the range', rules?.earnedBy)}</select></div>
      <div class="scheme-pair">
        <label class="scheme-field">Add, kg<input data-set="increment" value="${rules?.increment ? (rules.increment.min === rules.increment.max ? rules.increment.min : `${rules.increment.min}-${rules.increment.max}`) : ''}" placeholder="1-2.5" /></label>
        <label class="scheme-field">Highest RPE<input data-set="maxRpe" inputmode="decimal" value="${num(rules?.maxRpe)}" placeholder="None" /></label>
      </div>` : ''}
    <label class="scheme-toggle"><input type="checkbox" data-set="repeat" ${scheme.repeat ? 'checked' : ''} ${last >= BLOCK_WEEKS ? 'disabled' : ''} /> Repeat until week ${BLOCK_WEEKS}</label>
    <p class="scheme-help">${last >= BLOCK_WEEKS ? `It already has ${last} weeks, so there's nothing to repeat.` : `After week ${last} it starts over from week 1.`}</p>
    <label class="scheme-toggle"><input type="checkbox" data-set="test" ${test ? 'checked' : ''} /> Max test in week ${TEST_WEEK}</label>
    ${test ? `<div class="scheme-pair">
        <label class="scheme-field">Reps<input data-set="testReps" inputmode="numeric" value="${test.reps}" /></label>
        <label class="scheme-field">RPE<input data-set="testRpe" inputmode="decimal" value="${test.rpe}" /></label>
      </div>` : ''}
    ${test && scheme.weeks.some((w) => w.week === TEST_WEEK) ? `<p class="scheme-help">The test replaces week ${TEST_WEEK}. Turn it off to use your own week again.</p>` : ''}
    <label class="scheme-field">Group on the board
      <select data-set="category">${option('armwrestling', 'Armwrestling', scheme.category)}${option('accessory', 'Other', scheme.category)}</select></label>
    <label class="scheme-field">Note<textarea data-set="note" rows="4" maxlength="2000">${esc(scheme.note || '')}</textarea></label>
    <p class="scheme-help">Target is always the real weight. It's a suggestion for every exercise that follows this progression; an exercise's own target comes first.</p>`;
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
  if (action === 'back') handlers.onBack();
  else if (action === 'go') page.querySelector(`#scheme-week-${button.dataset.week}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  else if (action === 'copy') { save(); handlers.onCopy(structuredClone(scheme)); }
  else if (action === 'lock') redraw(() => { scheme.locked = !scheme.locked; });
  else if (action === 'undo') {
    scheme = JSON.parse(undo.pop());
    clearTimeout(timer);
    timer = setTimeout(save, SAVE_DELAY_MS);
    draw();
  } else if (action === 'delete') {
    if (!confirm(`Delete "${scheme.name}"? This cannot be undone.`)) return;
    clearTimeout(timer);
    timer = null; // or leaving would save it again
    const gone = scheme;
    scheme = null;
    page.classList.add('hidden');
    handlers.onDelete(gone);
  } else if (action === 'add-week') {
    const week = Number(button.dataset.week) || undefined;
    redraw(() => addWeek(scheme, week));
    page.querySelector(`#scheme-week-${week ?? scheme.weeks.at(-1).week}`).scrollIntoView({ block: 'nearest' });
  } else if (action === 'duplicate-week') redraw(() => duplicateWeek(scheme, wi));
  else if (action === 'remove-week') redraw(() => removeWeek(scheme, wi));
  else if (action === 'add-day') {
    redraw(() => {
      const { sessions } = scheme.weeks[wi];
      sessions.push({ ...structuredClone(sessions.at(-1)), day: sessions.at(-1).day + 1 });
    });
  } else if (action === 'remove-day') redraw(() => scheme.weeks[wi].sessions.splice(si, 1));
  else if (action === 'add-group') redraw(() => addGroup(scheme.weeks[wi].sessions[si], button.dataset.kind));
  else if (action === 'remove-group') redraw(() => scheme.weeks[wi].sessions[si].groups.splice(indexOf(button, 'group'), 1));
}

// A field that was filled in. Only what depends on it is drawn again, so the next field keeps its focus.
function onChange(e) {
  const el = e.target;
  if (!scheme) return;
  if (el.dataset.field) {
    const group = scheme.weeks[indexOf(el, 'week')].sessions[indexOf(el, 'session')].groups[indexOf(el, 'group')];
    change(() => setGroupField(group, el.dataset.field, el.value));
    const row = el.closest('tr');
    row.className = `scheme-group-${group.kind}`;
    const shown = { sets: num(group.sets), reps: repsValue(group), hold: num(group.hold), rpe: group.rpe == null ? '' : `${group.rpe}${group.rpeOpen ? '+' : ''}`, percent: group.percent == null ? '' : Math.round(group.percent * 1000) / 10, targetKg: num(group.targetKg) };
    row.querySelectorAll('input').forEach((input) => { input.value = shown[input.dataset.field]; });
    drawOverview();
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
  if (field === 'kind') group.kind = value;
  else if (field === 'reps' || field === 'sets') {
    const range = field === 'reps' ? parseRange(value) : group.reps || (group.totalReps ? { min: group.totalReps, max: group.totalReps } : null);
    if (field === 'sets') group.sets = parseNumber(value, 'sets');
    if (range) delete group.repsText;
    group.reps = group.sets ? range : null;
    group.totalReps = group.sets ? null : range?.max ?? null;
  } else if (field === 'percent') {
    const percent = parseNumber(value, 'percent');
    group.percent = percent == null ? null : percent / 100;
  } else {
    group[field] = parseNumber(value, field);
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
  else if (field === 'test') scheme.test = el.checked ? { ...DEFAULT_TEST } : null;
  else if (field === 'testReps') scheme.test.reps = parseNumber(value, 'reps') ?? scheme.test.reps;
  else if (field === 'testRpe') scheme.test.rpe = parseNumber(value, 'rpe') ?? scheme.test.rpe;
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
