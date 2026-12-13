// The Machines page: a list, and the editor of one machine with its conversion to real weight. app.js opens it as two of its
// views, 'machines' and 'machine', on the phone and the website.
import { coefficientsOf, evenSettings, measuredRange, misses, newMachine, PLATES, parseKg, parseNumber, parseSettings, realWeight, wrongWay } from './machines.js';
import { escapeHtml as esc } from './library.js';

const SAVE_DELAY_MS = 500;
const FIRST_READINGS = 4; // what a third-degree curve needs
const NO_NAME = 'Unnamed machine';
const DELETE_ICON = '&times;';

let app = null;       // see show()
let root = null;
let shown = '';       // which page and machine root holds
let machines = [];    // all the person's machines
let machine = null;   // the one being edited. Its readings can have empty rows here
let timer = null;     // a change waiting to be saved

// Draws a page into main, unless it's there already: app.js draws again on every sync.
// options: { uid, machines(), save(machine), remove(id), toast(text, ms, action), open(id), askToDelete(name, yes),
//   savePicture(id, picture), openPicture(machine), photoUsed(), isNative,
//   pictureToJpeg(file) }, which gives a data URL, for pictures the browser can't read. null where there is no such thing.
// machines() gives null until they're loaded. askToDelete leaves the editor after yes().
export function show(main, view, id, options) {
  const key = `${options.uid} ${view} ${id ?? ''}`;
  const here = root && main.contains(root) && shown === key;
  if (here && view === 'machine') return; // being edited
  if (!here) save(); // the editor's last change
  app = options;
  const loaded = app.machines();
  if (loaded) machines = loaded;
  shown = loaded ? key : '';
  machine = null;
  root = document.createElement('div');
  root.className = 'machines';
  main.replaceChildren(root);
  if (!loaded) { root.innerHTML = '<div class="empty-state"><p>Loading…</p></div>'; return; }
  if (view === 'machines') drawList();
  else edit(id);
}

// ========== THE LIST ==========
const summary = (m) => {
  const range = m.settings.length ? `, ${m.settings[0]}–${m.settings.at(-1)} kg` : '';
  if (m.kind === 'direct') return `1:1${range}`;
  return `${m.readings.length === 1 ? '1 reading' : `${m.readings.length} readings`}${range}`;
};

function drawList() {
  const sorted = [...machines].sort((a, b) => a.name.localeCompare(b.name));
  root.innerHTML = `
    <p class="note">What the number on a machine is in real weight.</p>
    ${sorted.length ? `<div class="week-list">${sorted.map((m) => `
      <button class="machine-row" data-open="${esc(m.id)}">${thumbHtml(m)}<span><strong>${esc(m.name || NO_NAME)}</strong><small>${esc(summary(m))}</small></span></button>`).join('')}</div>`
    : '<div class="empty-state"><p>No machines yet.</p></div>'}
    <button class="btn btn-primary btn-block mt-4" data-open="">New machine</button>`;
  root.onclick = (e) => {
    const row = e.target.closest('[data-open]');
    if (row) app.open(row.dataset.open || crypto.randomUUID());
  };
}

// ========== PICTURES ==========
// Only pictures made here are shown, never an address from somewhere else.
const isPicture = (src) => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src ?? '');
const NO_PICTURE = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m4 17 5-4 3 2 4-4 4 4"/></svg>';
export const thumbHtml = (m) => `<i class="machine-thumb">${isPicture(m.thumb) ? `<img src="${m.thumb}" alt="" />` : NO_PICTURE}</i>`;

const THUMB = { side: 112, quality: 0.7 };
const LARGE = [[800, 0.75], [800, 0.6], [800, 0.45], [640, 0.45], [480, 0.4]]; // longest side and quality, tried in turn
const LARGE_MAX = 60 * 1024;

// A photo of several MB as { thumb, picture }: about 4 kB and at most 60 kB. Throws if it can't be read.
async function shrink(file) {
  const photo = new Image();
  const address = URL.createObjectURL(file);
  photo.src = address;
  try {
    await photo.decode().catch(async (e) => {
      if (!app.pictureToJpeg) throw e;
      photo.src = await app.pictureToJpeg(file);
      await photo.decode();
    });
    const draw = (w, h, crop, quality) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff'; // behind a see-through picture
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingQuality = 'high';
      context.drawImage(photo, ...crop, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', quality);
    };
    const { naturalWidth: w, naturalHeight: h } = photo;
    const square = Math.min(w, h);
    const thumb = draw(THUMB.side, THUMB.side, [(w - square) / 2, (h - square) / 2, square, square], THUMB.quality);
    let picture;
    for (const [side, quality] of LARGE) {
      const scale = Math.min(1, side / Math.max(w, h));
      picture = draw(w * scale, h * scale, [0, 0, w, h], quality);
      if (picture.length <= LARGE_MAX) break;
    }
    return { thumb, picture };
  } finally {
    URL.revokeObjectURL(address);
  }
}

function drawPicture() {
  const has = isPicture(machine.thumb);
  // A computer has no camera app to open.
  const camera = app.isNative || matchMedia('(pointer: coarse)').matches;
  root.querySelector('#machine-picture').innerHTML = `
    ${has ? `<button class="machine-picture-open" data-do="open-picture" aria-label="Show the picture large">${thumbHtml(machine)}</button>` : thumbHtml(machine)}
    <div>
      ${camera ? '<label class="btn btn-secondary">Take picture<input type="file" accept="image/*" capture="environment" data-picture /></label>' : ''}
      <label class="btn btn-secondary">Choose picture<input type="file" accept="image/*" data-picture /></label>
      ${has ? '<button class="btn btn-secondary" data-do="remove-picture">Remove</button>' : ''}
    </div>`;
}

async function usePicture(input) {
  const [file] = input.files;
  const to = machine;
  if (!file) return;
  let made;
  try {
    made = await shrink(file);
  } catch (e) {
    console.warn('Could not read the picture', e);
    const heic = /hei[cf]/i.test(`${file.type} ${file.name}`);
    app.toast(heic && !app.pictureToJpeg ? "This browser can't read HEIC photos. Add it in the Android app, or choose a JPG." : "Couldn't read that picture. Try another one.", 5000);
    return;
  } finally {
    input.value = ''; // so the same one can be chosen again
    app.photoUsed();
  }
  if (machine === to) setPicture(made);
}

function setPicture({ thumb, picture }) {
  Object.assign(machine, { thumb, picture });
  app.savePicture(machine.id, picture);
  drawPicture();
  changed();
}

// ========== THE EDITOR ==========
function edit(id) {
  machine = structuredClone(machines.find((m) => m.id === id) ?? newMachine(id));
  while (machine.readings.length < FIRST_READINGS) machine.readings.push({ setting: null, real: null });
  root.innerHTML = `
    <div class="form-group"><label for="machine-name">Name</label>
      <input id="machine-name" data-field="name" value="${esc(machine.name)}" placeholder="e.g. STC Cable machine" maxlength="80" autocomplete="off" /></div>
    <div class="form-group machine-picture" id="machine-picture" role="group" aria-label="Picture"></div>
    <div class="form-group" role="group" aria-label="How its weights work"><div class="machine-kinds">
      <button class="choice-btn" data-kind="measured">Measured</button><button class="choice-btn" data-kind="direct">1:1</button></div>
      <p class="note" id="machine-kind-note"></p></div>
    <div class="form-group"><label for="machine-settings" id="machine-settings-label"></label>
      <textarea id="machine-settings" data-field="settings" rows="3" placeholder="2.5, 5, 7.5, 10">${machine.settings.join(', ')}</textarea>
      <p class="note" id="machine-settings-note"></p>
      <details class="machine-even"><summary>Add a series of weights</summary><div class="machine-even-fields">
        ${[['from', 'From, kg'], ['to', 'To, kg'], ['step', 'Kg between']].map(([name, label]) => `<label>${label}<input data-even="${name}" inputmode="decimal" autocomplete="off" /></label>`).join('')}
        <button class="btn btn-secondary" data-do="even" disabled>Add</button>
        <p class="note">If the steps change along the way, add one series for each.</p></div></details></div>
    <div class="form-group" id="machine-plates" role="group" aria-label="Extra plates"></div>
    <div id="machine-measured">
      <h2>Readings</h2>
      <p class="note">Set the machine to a weight and measure what it really is. Four are enough; include the lightest and the heaviest you use.</p>
      <div class="machine-table" id="machine-readings"></div>
      <button class="btn btn-secondary btn-block" data-do="add-reading">Add reading</button>
      <p class="machine-warning" id="machine-warning" role="status"></p>
      <h2>Curve</h2>
      <div id="machine-chart"></div>
      <h2>Formula</h2>
      <p class="note">Real weight = a·s³ + b·s² + c·s + d, where s is the machine's setting.</p>
      <div class="machine-formula">${['a', 'b', 'c', 'd'].map((name, i) => `<label>${name}<input data-coefficient="${i}" inputmode="text" autocomplete="off" spellcheck="false" /></label>`).join('')}</div>
      <p class="note" id="machine-formula-note"></p>
      <button class="btn btn-secondary btn-block" data-do="from-readings">Back to the readings</button>
      <h2>All settings</h2>
      <p class="note" id="machine-all-note"></p>
      <div class="machine-table" id="machine-all"></div>
    </div>
    <div class="form-group machine-note"><label for="machine-note">Note</label>
      <textarea id="machine-note" data-field="note" rows="3" maxlength="2000" placeholder="Setup, handle, pulley height">${esc(machine.note)}</textarea></div>
    <button class="btn btn-danger btn-block" data-do="delete" ${machines.some((m) => m.id === id) ? '' : 'disabled'}>Delete machine</button>`;
  root.onclick = onClick;
  root.oninput = onInput;
  root.onchange = onChange;
  drawPicture();
  drawPlates(false);
  drawReadings();
  drawFormula();
  update();
}

// Rows with nothing in them aren't kept.
const stored = () => ({ ...machine, name: machine.name.trim(), readings: machine.readings.filter((r) => r.setting != null || r.real != null) });

function save() {
  if (!timer) return;
  clearTimeout(timer);
  timer = null;
  const saved = structuredClone(stored());
  machines = [...machines.filter((m) => m.id !== saved.id), saved];
  app.save(saved);
  const button = root.querySelector('[data-do="delete"]');
  if (button) button.disabled = false;
}

// Saves the last change at once, before another page reads it.
export const leave = () => save();

function changed() {
  clearTimeout(timer);
  timer = setTimeout(save, SAVE_DELAY_MS);
  update();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });

const kgText = (value) => (value == null ? '' : `${value}`);

function drawReadings() {
  root.querySelector('#machine-readings').innerHTML = `<div class="machine-line is-head"><span>Machine, kg</span><span>Real, kg</span><span>Formula</span><span></span></div>
    ${machine.readings.map((r, i) => `<div class="machine-line" data-reading="${i}">
      <input data-reading-field="setting" inputmode="decimal" value="${kgText(r.setting)}" aria-label="Reading ${i + 1}, machine" autocomplete="off" />
      <input data-reading-field="real" inputmode="decimal" value="${kgText(r.real)}" aria-label="Reading ${i + 1}, real weight" autocomplete="off" />
      <output></output>
      <button class="btn-icon" data-do="remove-reading" aria-label="Remove reading ${i + 1}" title="Remove">${DELETE_ICON}</button></div>`).join('')}`;
}

const digits = (k) => `${Number(k.toPrecision(8))}`;
// Calculated coefficients are grey; with one typed, all four are the person's own.
function drawFormula() {
  root.querySelectorAll('[data-coefficient]').forEach((input, i) => {
    if (input !== document.activeElement) input.value = machine.coefficients ? digits(machine.coefficients[i]) : '';
  });
}

// Everything that's worked out. Fields are kept, so typing isn't interrupted.
function update() {
  const measured = machine.kind === 'measured';
  root.querySelectorAll('[data-kind]').forEach((b) => {
    b.classList.toggle('active', b.dataset.kind === machine.kind);
    b.setAttribute('aria-pressed', b.dataset.kind === machine.kind);
  });
  root.querySelector('#machine-kind-note').textContent = measured ? 'The number on the machine is not the real weight. You measure a few, and the rest is worked out.' : 'The number is the real weight, so there is nothing to convert.';
  root.querySelector('#machine-settings-label').textContent = measured ? 'Weights you can set, kg' : 'Weights you can set, kg (optional)';
  const { settings } = machine;
  root.querySelector('#machine-settings-note').textContent = settings.length ? `${settings.length} settings, ${settings[0]} to ${settings.at(-1)} kg`
    : measured ? 'All of them, separated by commas or spaces.' : 'Without a list, a target is shown as it is.';
  root.querySelector('#machine-measured').classList.toggle('hidden', !measured);
  if (!measured) return;

  const off = misses(machine);
  root.querySelectorAll('[data-reading] output').forEach((out, i) => {
    const miss = off[i];
    out.textContent = !miss ? '' : miss.off === 0 ? `${miss.kg}` : `${miss.kg} (${miss.off > 0 ? '+' : '−'}${Math.abs(miss.off)})`;
    out.classList.toggle('is-off', !!miss && Math.abs(miss.off) >= 1);
  });

  const fitted = coefficientsOf({ ...machine, coefficients: null });
  root.querySelectorAll('[data-coefficient]').forEach((input, i) => { input.placeholder = fitted ? digits(fitted[i]) : '–'; });
  root.querySelector('#machine-formula-note').textContent = machine.coefficients ? 'These are your own. The readings are only compared with them.' : 'Worked out from the readings. Type in one to use your own.';
  root.querySelector('[data-do="from-readings"]').classList.toggle('hidden', !machine.coefficients);

  const count = new Set(machine.readings.filter((r) => r.setting != null && r.real != null).map((r) => r.setting)).size;
  const wrong = wrongWay(machine);
  root.querySelector('#machine-warning').textContent = wrong ? `Between ${wrong[0]} and ${wrong[1]} kg the real weight goes down while the machine goes up. Check the readings there.`
    : !machine.coefficients && count < FIRST_READINGS ? `${FIRST_READINGS - count} more ${FIRST_READINGS - count === 1 ? 'reading' : 'readings'} at other weights needed for a third-degree curve.` : '';
  drawChart();
  drawSettings();
}

function drawSettings() {
  const table = root.querySelector('#machine-all');
  const { settings } = machine;
  const known = !!coefficientsOf(machine);
  root.querySelector('#machine-all-note').textContent = !settings.length ? 'Fill in the weights you can set, further up.'
    : 'Type a real weight to correct one. Empty the field to use the formula again. An estimate is lighter or heavier than your readings.';
  if (table.dataset.settings !== settings.join()) {
    table.dataset.settings = settings.join();
    table.innerHTML = !settings.length ? '' : `<div class="machine-line is-head"><span>Machine, kg</span><span>Real, kg</span><span></span></div>
      ${settings.map((s) => `<div class="machine-line"><span>${s}</span><input data-fixed="${s}" inputmode="decimal" aria-label="Real weight at ${s} kg" autocomplete="off" /><output></output></div>`).join('')}`;
  }
  table.querySelectorAll('[data-fixed]').forEach((input) => {
    const setting = Number(input.dataset.fixed);
    const own = machine.fixed.find((f) => f.setting === setting);
    const calculated = known ? realWeight({ ...machine, fixed: [] }, setting) : null;
    input.placeholder = calculated ? `${calculated.kg}` : '–';
    if (input !== document.activeElement) input.value = own ? `${own.real}` : '';
    input.nextElementSibling.textContent = own ? (calculated ? `Yours, formula ${calculated.kg}` : 'Yours') : calculated?.estimate ? 'Estimate' : '';
  });
}

// ========== THE CURVE ==========
const CHART = { w: 340, h: 220, left: 34, right: 12, top: 12, bottom: 26 };
let place = null; // from the chart's pixels to the machine's weights, for pointing at it

function drawChart() {
  const box = root.querySelector('#machine-chart');
  const readings = machine.readings.filter((r) => r.setting != null && r.real != null);
  const weigh = (s) => realWeight({ ...machine, fixed: [] }, s);
  const top = Math.max(0, ...machine.settings, ...readings.map((r) => r.setting));
  if (!coefficientsOf(machine) || !top) { box.innerHTML = '<p class="note">Shows once there are two readings.</p>'; return; }
  const bottom = Math.min(...machine.settings, ...readings.map((r) => r.setting));
  const points = Array.from({ length: 81 }, (_, i) => bottom + ((top - bottom) * i) / 80).map((s) => ({ s, ...weigh(s) }));
  const step = [1, 2, 5, 10, 20, 50, 100, 200].find((n) => Math.max(top, ...points.map((p) => p.kg)) / n <= 6) ?? 500;
  const ends = (value) => Math.ceil(value / step) * step;
  const maxX = ends(top);
  const maxY = ends(Math.max(...points.map((p) => p.kg), ...readings.map((r) => r.real)));
  const { w, h, left, right } = CHART;
  const x = (s) => left + (s / maxX) * (w - left - right);
  const y = (kg) => h - CHART.bottom - (kg / maxY) * (h - CHART.top - CHART.bottom);
  const ticks = (max) => Array.from({ length: max / step + 1 }, (_, i) => i * step);
  const [low, high] = measuredRange(machine);
  const path = (list) => (list.length < 2 ? '' : `M${list.map((p) => `${x(p.s).toFixed(1)} ${y(p.kg).toFixed(1)}`).join('L')}`);
  const edge = (s) => (s >= bottom && s <= top ? [{ s, ...weigh(s) }] : []);
  const parts = [
    ['is-estimate', [...points.filter((p) => p.s < low), ...edge(low)]],
    ['', [...edge(low), ...points.filter((p) => p.s > low && p.s < high), ...edge(high)]],
    ['is-estimate', [...edge(high), ...points.filter((p) => p.s > high)]]
  ];
  box.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" class="machine-chart" role="img" aria-label="Real weight for each setting. The same values are in the table below.">
      ${ticks(maxY).map((v) => `<line class="chart-gridline" x1="${left}" x2="${w - right}" y1="${y(v)}" y2="${y(v)}"/><text class="chart-axis-label" x="${left - 6}" y="${y(v) + 3}" text-anchor="end">${v}</text>`).join('')}
      ${ticks(maxX).map((v) => `<text class="chart-axis-label" x="${x(v)}" y="${h - 8}" text-anchor="middle">${v}</text>`).join('')}
      ${parts.map(([kind, list]) => `<path class="machine-curve ${kind}" d="${path(list)}"/>`).join('')}
      ${readings.map((r) => `<circle class="machine-reading" cx="${x(r.setting)}" cy="${y(r.real)}" r="4.5"/>`).join('')}
      ${machine.fixed.filter((f) => machine.settings.includes(f.setting)).map((f) => `<circle class="machine-reading is-yours" cx="${x(f.setting)}" cy="${y(Math.min(f.real, maxY))}" r="4.5"/>`).join('')}
      <line class="machine-cursor" y1="${CHART.top}" y2="${h - CHART.bottom}" visibility="hidden"/>
      <rect class="machine-chart-area" x="${left}" y="0" width="${w - left - right}" height="${h}"/>
    </svg>
    <p class="note" id="machine-chart-text">${chartText()}</p>`;
  place = { x, maxX };
  const area = box.querySelector('.machine-chart-area');
  area.onpointermove = area.onpointerdown = pointAt;
  area.onpointerleave = () => {
    box.querySelector('.machine-cursor').setAttribute('visibility', 'hidden');
    box.querySelector('#machine-chart-text').textContent = chartText();
  };
}

const chartText = () => `Across: machine, kg. Up: real, kg. Dots are your readings${machine.fixed.length ? ', rings your own corrections' : ''}; dashed is estimated.`;

function pointAt(e) {
  const area = e.currentTarget.getBoundingClientRect();
  const s = ((e.clientX - area.left) / area.width) * place.maxX;
  const options = machine.settings.length ? machine.settings : [Math.round(s * 2) / 2];
  const setting = options.reduce((best, o) => (Math.abs(o - s) < Math.abs(best - s) ? o : best));
  const real = realWeight(machine, setting);
  const line = root.querySelector('.machine-cursor');
  line.setAttribute('x1', place.x(setting));
  line.setAttribute('x2', place.x(setting));
  line.setAttribute('visibility', 'visible');
  root.querySelector('#machine-chart-text').textContent = `${setting} kg on the machine is ${real.kg} kg real${real.estimate ? ' (estimate)' : ''}`;
}

// ========== CHANGES ==========
const readingOf = (el) => machine.readings[Number(el.closest('[data-reading]').dataset.reading)];

const series = () => {
  const [from, to, step] = ['from', 'to', 'step'].map((name) => parseKg(root.querySelector(`[data-even="${name}"]`).value));
  return [from, to, step].includes(null) ? [] : evenSettings(from, to, step);
};

function onInput(e) {
  if (e.target.dataset.even) {
    const { length } = series();
    const button = root.querySelector('[data-do="even"]');
    button.disabled = !length;
    button.textContent = !length ? 'Add' : length === 1 ? 'Add 1 weight' : `Add ${length} weights`;
    return;
  }
  const { field, readingField, coefficient, fixed } = e.target.dataset;
  const { value } = e.target;
  if (field === 'settings') machine.settings = parseSettings(value);
  else if (field) machine[field] = value;
  else if (readingField) readingOf(e.target)[readingField] = parseKg(value);
  else if (coefficient) {
    const i = Number(coefficient);
    const fitted = coefficientsOf({ ...machine, coefficients: null });
    machine.coefficients = (machine.coefficients ?? fitted ?? [0, 0, 0, 0]).with(i, parseNumber(value) ?? fitted?.[i] ?? 0);
    drawFormula();
  } else if (fixed) {
    const setting = Number(fixed);
    const real = parseKg(value);
    machine.fixed = [...machine.fixed.filter((f) => f.setting !== setting), ...(real == null ? [] : [{ setting, real }])];
  } else return;
  changed();
}

// A finished field shows what was understood.
function onChange(e) {
  if (!machine) return; // the page was left with the phone's back button: the field is gone
  if ('picture' in e.target.dataset) { usePicture(e.target); return; }
  const { field, readingField, coefficient, fixed } = e.target.dataset;
  if (field === 'settings') e.target.value = machine.settings.join(', ');
  if (readingField) e.target.value = kgText(readingOf(e.target)[readingField]);
  if (coefficient && machine.coefficients) e.target.value = digits(machine.coefficients[Number(coefficient)]);
  if (fixed) e.target.value = kgText(machine.fixed.find((f) => f.setting === Number(fixed))?.real);
}

// One line until the person wants to change them, so a stray tap can't.
let platesOpen = false;
function drawPlates(open) {
  platesOpen = open;
  const own = machine.plates;
  root.querySelector('#machine-plates').innerHTML = open ? `<label>Extra plates you have, kg</label>
      <div class="plate-chips">${PLATES.map((kg) => `<button class="choice-btn ${own.includes(kg) ? 'active' : ''}" data-plate="${kg}" aria-pressed="${own.includes(kg)}">${kg}</button>`).join('')}
        <button class="btn btn-secondary plate-done" data-do="close-plates">Done</button></div>
      <p class="note">The small plates you can put on top of the stack. Then you can log them, and a target uses one when that comes closer.</p>`
    : `<div class="machine-plates-line"><span>Extra plates: <strong>${own.length ? `${own.join(', ')} kg` : 'none'}</strong></span>
        <button class="btn btn-secondary" data-do="open-plates">${own.length ? 'Change' : 'Choose'}</button></div>`;
}

function onClick(e) {
  if (platesOpen && !e.target.closest('#machine-plates')) drawPlates(false);
  const plate = e.target.closest('[data-plate]');
  if (plate) {
    const kg = Number(plate.dataset.plate);
    const on = !machine.plates.includes(kg);
    machine.plates = PLATES.filter((p) => (p === kg ? on : machine.plates.includes(p)));
    plate.classList.toggle('active', on);
    plate.setAttribute('aria-pressed', on);
    changed();
    return;
  }
  const { kind } = e.target.dataset;
  if (kind && kind !== machine.kind) { machine.kind = kind; changed(); }
  const action = e.target.closest('[data-do]')?.dataset.do;
  if (action === 'open-plates' || action === 'close-plates') {
    drawPlates(action === 'open-plates');
    root.querySelector('#machine-plates button').focus({ preventScroll: true });
  } else if (action === 'open-picture') app.openPicture(machine);
  else if (action === 'remove-picture') setPicture({ thumb: null, picture: null });
  else if (action === 'add-reading') {
    machine.readings.push({ setting: null, real: null });
    drawReadings();
    update();
    root.querySelector('#machine-readings .machine-line:last-child input').focus();
  } else if (action === 'remove-reading') {
    machine.readings.splice(machine.readings.indexOf(readingOf(e.target)), 1);
    drawReadings();
    changed();
  } else if (action === 'from-readings') {
    machine.coefficients = null;
    drawFormula();
    changed();
  } else if (action === 'even') {
    machine.settings = [...new Set([...machine.settings, ...series()])].sort((a, b) => a - b);
    root.querySelector('#machine-settings').value = machine.settings.join(', ');
    changed();
  } else if (action === 'delete') {
    save();
    const gone = machines.find((m) => m.id === machine.id);
    app.askToDelete(gone.name || NO_NAME, () => {
      machines = machines.filter((m) => m !== gone);
      app.remove(gone.id);
      app.toast(`Deleted ${gone.name || NO_NAME}`, 5000, { label: 'Undo', run: () => restore(gone) });
    });
  }
}

function restore(gone) {
  machines = [...machines, gone];
  app.save(gone);
  if (gone.picture) app.savePicture(gone.id, gone.picture);
  if (shown.endsWith(' machines ') && root.isConnected) drawList();
}
