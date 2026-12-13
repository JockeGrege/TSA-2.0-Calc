// The board: a full-screen map of a profile's exercises and the progression schemes they follow. Website only;
// app.js loads this file when the board is opened.
import { analyzeProfile, describeGroup, originalLibrary } from './library.js';

const CARD_W = 250;
const CARD_H = { exercise: 64, scheme: 104 };
const GAP = 14;            // between cards above each other
const ROW_GAP = 30;        // between schemes
const ARROW_W = 110;       // between an exercise and its scheme
const PAIR_W = CARD_W * 2 + ARROW_W;
const BLOCK_GAP = 130;     // between blocks next to each other
const ORIGINAL_ROWS = 8;   // per column
const HEAD_H = 56;         // a block's title and column names
const ZOOM = { min: 0.25, max: 1.75 };

const METHODS = {
  percentage: 'Percentage', rpe: 'RPE', double: 'Double progression', time: 'Hold time',
  fixed: 'Fixed', maintenance: 'Maintenance', custom: 'Custom'
};
const BLOCKS = [
  { id: 'armwrestling', title: 'Armwrestling' },
  { id: 'accessory', title: 'Other exercises' },
  { id: 'original', title: 'TSA originals' }
];
const LOCK = '<svg class="board-lock" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" role="img" aria-label="Can\'t be changed"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// The board's own stylesheet comes with it, and is in place before the board is first shown.
if (typeof document !== 'undefined') {
  await new Promise((resolve) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'board.css', onload: resolve, onerror: resolve });
    document.head.appendChild(link);
  });
}

let root = null;
let app = null;            // what app.js passed to open()
let graph = null;          // { exercises, schemes, links, positions, blocks }
let selected = null;       // id of the card shown in the panel
let view = { x: 0, y: 0, zoom: 1 };
let profileId = null;
let showAll = false;
let loads = 0;             // numbers the loads, so a slow one can't replace a later choice

// options: { profiles, profileId, program, loadProfile(id), onClose() }
export function open(options) {
  app = options;
  if (!root) build();
  root.classList.remove('hidden');
  document.body.classList.add('board-open');
  selected = null;
  root.querySelector('#board-search').value = '';
  const select = root.querySelector('#board-profile');
  select.innerHTML = app.profiles.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}${p.hidden ? ' (hidden)' : ''}</option>`).join('');
  select.value = app.profileId;
  select.focus({ preventScroll: true });
  load(app.profileId);
}

export function close() {
  if (!root) return;
  root.classList.add('hidden');
  document.body.classList.remove('board-open');
  loads++;
}

async function load(id) {
  const mine = ++loads;
  profileId = id;
  selected = null;
  setMessage('Loading…');
  let data = null;
  try {
    data = await app.loadProfile(id);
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
  graph = buildGraph(data, app.program, showAll);
  draw();
  fit();
}

// Every exercise and scheme the profile uses; with everything on, also the originals it doesn't use.
export function buildGraph(profile, program, everything = false) {
  const original = originalLibrary(program);
  const own = analyzeProfile(profile, program);
  const usedExercises = new Set(own.links.map((l) => l.exerciseId));
  const usedSchemes = new Set(own.links.map((l) => l.schemeId));
  const keep = (used) => (item) => everything || used.has(item.id);
  const exercises = [...own.exercises, ...original.exercises.filter(keep(usedExercises))].map((e) => ({ ...e, unused: !usedExercises.has(e.id) }));
  const schemes = [...own.schemes, ...original.schemes.filter(keep(usedSchemes))].map((s) => ({ ...s, unused: !usedSchemes.has(s.id) }));
  return { exercises, schemes, links: own.links, ...layout(exercises, schemes, own.links, original.links) };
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
      <label class="board-field board-field-search"><span class="board-sr">Search</span><input id="board-search" type="search" placeholder="Search exercises and schemes" autocomplete="off" /></label>
      <label class="board-check"><input id="board-all" type="checkbox" /> Show unused originals</label>
      <div class="board-zoom">
        <button data-zoom="out" aria-label="Zoom out" title="Zoom out">−</button>
        <output id="board-zoom-value">100%</output>
        <button data-zoom="in" aria-label="Zoom in" title="Zoom in">+</button>
        <button data-zoom="fit">Fit</button>
      </div>
    </header>
    <div class="board-body">
      <div id="board-canvas" class="board-canvas"><div id="board-world" class="board-world"></div></div>
      <p id="board-message" class="board-message hidden" role="status"></p>
      <aside id="board-panel" class="board-panel hidden" aria-label="Details"></aside>
    </div>`;
  document.body.appendChild(root);

  const on = (selector, type, handler) => root.querySelector(selector).addEventListener(type, handler);
  on('#board-close', 'click', () => app.onClose());
  on('#board-profile', 'change', (e) => load(e.target.value));
  on('#board-all', 'change', (e) => { showAll = e.target.checked; load(profileId); });
  on('#board-search', 'input', applyEmphasis);
  on('#board-search', 'keydown', (e) => { if (e.key === 'Enter') centreOnMatches(); });
  on('.board-zoom', 'click', (e) => {
    const action = e.target.dataset.zoom;
    if (action === 'fit') fit();
    else if (action) zoomAt(action === 'in' ? 1.2 : 1 / 1.2);
  });
  on('#board-panel', 'click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { select(go.dataset.go); centreOn([go.dataset.go]); }
    if (e.target.closest('[data-close]')) select(null);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && selected && !root.classList.contains('hidden')) select(null); });
  wireCanvas(root.querySelector('#board-canvas'));
}

function setMessage(text) {
  const el = root.querySelector('#board-message');
  el.textContent = text;
  el.classList.toggle('hidden', !text);
}

// One bar per week, so a block's build-up and its light weeks can be seen at a glance.
function weekBars(scheme) {
  const effort = (w) => Math.max(...w.sessions.flatMap((s) => s.groups.map((g) => (g.rpe != null ? g.rpe / 10 : g.percent ?? 0))));
  const bars = [];
  for (let week = 1; week <= 9; week++) {
    const w = scheme.weeks.find((x) => x.week === week);
    const value = w ? effort(w) : null;
    const height = value == null ? 2 : value === 0 ? 8 : Math.round(4 + Math.min(1, Math.max(0, (value - 0.55) / 0.4)) * 18);
    bars.push(`<i class="${value == null ? 'off' : ''}" style="height:${height}px"></i>`);
  }
  return `<span class="board-bars" aria-hidden="true">${bars.join('')}</span>`;
}

const schemeWeeks = (s) => {
  const n = s.weeks.length;
  return `${n} ${n === 1 ? 'week' : 'weeks'}`;
};

function cardHtml(item, type) {
  const { x, y } = graph.positions[item.id];
  const locked = item.category === 'original';
  const meta = type === 'scheme'
    ? `<span class="board-card-meta">${METHODS[item.method]}, ${schemeWeeks(item)}</span>${weekBars(item)}`
    : item.sides === 'each' ? '<span class="board-card-sides" title="Left and right logged separately">L R</span>' : '';
  return `<button class="board-card board-card-${type}${locked ? ' is-locked' : ''}${item.unused ? ' is-unused' : ''}" data-id="${esc(item.id)}"
    style="left:${x}px;top:${y}px;width:${CARD_W}px;height:${CARD_H[type]}px" title="${esc(item.name)}">
    <span class="board-card-name">${esc(item.name)}</span>${locked ? LOCK : ''}${meta}</button>`;
}

function arrowPath(link) {
  const from = graph.positions[link.exerciseId];
  const to = graph.positions[link.schemeId];
  const x1 = from.x + CARD_W;
  const y1 = from.y + CARD_H.exercise / 2;
  const x2 = to.x - 9; // room for the arrowhead
  const y2 = to.y + CARD_H.scheme / 2;
  const bend = Math.max(40, (x2 - x1) / 2);
  return `M${x1} ${y1} C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`;
}

function draw() {
  const world = root.querySelector('#board-world');
  if (!graph) { world.innerHTML = ''; drawPanel(); return; }
  const right = Math.max(...graph.blocks.map((b) => b.x + b.w));
  const bottom = Math.max(...graph.blocks.map((b) => b.y + b.h));
  world.innerHTML = `
    <svg class="board-arrows" width="${right}" height="${bottom}" aria-hidden="true">
      <defs><marker id="board-arrowhead" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker></defs>
      ${graph.links.map((l) => `<path class="board-arrow" data-from="${esc(l.exerciseId)}" data-to="${esc(l.schemeId)}" d="${arrowPath(l)}" marker-end="url(#board-arrowhead)"/>`).join('')}
    </svg>
    ${graph.blocks.map((b) => `<div class="board-block" style="left:${b.x}px;top:${b.y}px;width:${b.w}px"><h2>${b.title}</h2>${b.id === 'original' ? `${LOCK}<span>Locked</span>` : ''}</div>`).join('')}
    ${graph.exercises.map((e) => cardHtml(e, 'exercise')).join('')}
    ${graph.schemes.map((s) => cardHtml(s, 'scheme')).join('')}`;
  applyEmphasis();
  drawPanel();
}

// Search dims what doesn't match; a selected card dims what it isn't connected to.
function applyEmphasis() {
  if (!graph) return;
  const matches = matchingIds();
  const near = selected && new Set([selected, ...graph.links.flatMap((l) => (l.exerciseId === selected ? [l.schemeId] : l.schemeId === selected ? [l.exerciseId] : []))]);
  const strong = matches || near;
  root.querySelectorAll('.board-card').forEach((el) => {
    const { id } = el.dataset;
    el.classList.toggle('is-selected', id === selected);
    el.classList.toggle('is-dim', !!strong && !strong.has(id));
  });
  root.querySelectorAll('.board-arrow').forEach((el) => {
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

function select(id) {
  selected = id;
  applyEmphasis();
  drawPanel();
}

// ========== DETAILS ==========
function drawPanel() {
  const panel = root.querySelector('#board-panel');
  const exercise = selected && graph?.exercises.find((e) => e.id === selected);
  const scheme = selected && graph?.schemes.find((s) => s.id === selected);
  panel.classList.toggle('hidden', !exercise && !scheme);
  if (!exercise && !scheme) { panel.innerHTML = ''; return; }
  const item = exercise || scheme;
  panel.innerHTML = `
    <div class="board-panel-head board-panel-${exercise ? 'exercise' : 'scheme'}">
      <p>${exercise ? 'Exercise' : 'Progression scheme'}</p>
      <h2>${esc(item.name)}</h2>
      <button class="btn-icon" data-close aria-label="Close details">&times;</button>
    </div>
    ${item.category === 'original' ? `<p class="board-panel-note">${LOCK} Part of the original TSA program, so it can't be changed.</p>` : ''}
    ${exercise ? exerciseDetails(exercise) : schemeDetails(scheme)}`;
  panel.scrollTop = 0;
}

const goLink = (item) => `<button class="board-go" data-go="${esc(item.id)}">${esc(item.name)}</button>`;

function exerciseDetails(e) {
  const link = graph.links.find((l) => l.exerciseId === e.id);
  const scheme = link && graph.schemes.find((s) => s.id === link.schemeId);
  return `
    <h3>Progresses by</h3>
    ${scheme ? goLink(scheme) : '<p>Not used in this profile.</p>'}
    ${scheme ? `<h3>Weeks</h3>${weekTable(scheme, link)}` : ''}
    ${link?.plannedBasis === 'displayed' ? '<p class="board-panel-note">These are weights read off the machine, not the real weight.</p>' : ''}
    ${e.instructions ? `<h3>Instructions</h3><p>${esc(e.instructions)}</p>` : ''}
    <h3>Logging</h3><p>${e.sides === 'each' ? 'Left and right arm separately' : 'One value for each set'}</p>`;
}

function schemeDetails(s) {
  const users = graph.links.filter((l) => l.schemeId === s.id).map((l) => graph.exercises.find((e) => e.id === l.exerciseId));
  return `
    <h3>Method</h3><p>${METHODS[s.method]}</p>
    ${s.rules ? `<p>${ruleText(s.rules)}</p>` : ''}
    <h3>Used by</h3>
    ${users.length ? users.map(goLink).join('') : '<p>No exercise in this profile.</p>'}
    <h3>Weeks</h3>${weekTable(s)}`;
}

export function ruleText({ increment, maxRpe, earnedBy }) {
  const kg = increment.min === increment.max ? `${increment.min}` : `${increment.min}–${increment.max}`;
  return `Add ${kg} kg when ${earnedBy === 'topSet' ? 'the top set reaches' : 'all sets reach'} the top of the rep range.${maxRpe ? ` Stay at or below RPE ${maxRpe}.` : ''}`;
}

const KINDS = { top: 'Top set', backoff: 'Back-off', work: '' };

// With a link: that exercise's own rep ranges and planned weights.
function weekTable(scheme, link = null) {
  const withKg = link && Object.keys(link.planned).length > 0;
  const rows = scheme.weeks.map((w) => {
    const lines = w.sessions.flatMap((s, si) => s.groups.map((g, gi) => {
      const key = `${w.week}-${si}-${gi}`;
      const day = w.sessions.length > 1 && gi === 0 ? `<b>Day ${s.day}</b>` : '';
      const kind = KINDS[g.kind] ? `<small>${KINDS[g.kind]}</small>` : '';
      return `<tr>${si + gi === 0 ? `<th rowspan="${w.sessions.reduce((n, x) => n + x.groups.length, 0)}">${w.week}</th>` : ''}
        <td>${day}${kind}${esc(describeGroup(g, link?.repOverrides[key] ?? g.reps))}</td>
        ${withKg ? `<td class="board-kg">${link.planned[key] != null ? `${link.planned[key]} kg` : ''}</td>` : ''}</tr>`;
    }));
    return `<tbody>${lines.join('')}</tbody>`;
  });
  return `<table class="board-weeks"><thead><tr><th>Week</th><th>Sets</th>${withKg ? '<th class="board-kg">Planned</th>' : ''}</tr></thead>${rows.join('')}</table>`;
}

// ========== MOVING AROUND ==========
function applyView() {
  root.querySelector('#board-world').style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`;
  root.querySelector('#board-zoom-value').textContent = `${Math.round(view.zoom * 100)}%`;
}

const clampZoom = (z) => Math.min(ZOOM.max, Math.max(ZOOM.min, z));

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
  const margin = 40;
  const zoom = clampZoom(Math.min(maxZoom, (clientWidth - margin * 2) / box.w, (clientHeight - margin * 2) / box.h));
  view = { x: (clientWidth - box.w * zoom) / 2 - box.x * zoom, y: (clientHeight - box.h * zoom) / 2 - box.y * zoom, zoom };
  applyView();
}

function fit() {
  if (!graph?.blocks.length) return;
  const w = Math.max(...graph.blocks.map((b) => b.x + b.w));
  const h = Math.max(...graph.blocks.map((b) => b.y + b.h));
  frame({ x: 0, y: 0, w, h }, 1);
}

function centreOn(ids) {
  const boxes = ids.map((id) => ({ ...graph.positions[id], h: graph.schemes.some((s) => s.id === id) ? CARD_H.scheme : CARD_H.exercise }));
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  frame({ x, y, w: Math.max(...boxes.map((b) => b.x)) + CARD_W - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }, Math.max(view.zoom, 0.9));
}

function wireCanvas(canvas) {
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX - view.x, y: e.clientY - view.y, startX: e.clientX, startY: e.clientY, moved: false, card: e.target.closest('.board-card') };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 4) return;
    if (!drag.moved) { drag.moved = true; canvas.setPointerCapture(drag.id); canvas.classList.add('is-panning'); }
    view.x = e.clientX - drag.x;
    view.y = e.clientY - drag.y;
    applyView();
  });
  const end = () => { canvas.classList.remove('is-panning'); setTimeout(() => { drag = null; }); };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('click', (e) => {
    if (drag?.moved) return; // the end of a drag, not a click
    select(e.target.closest('.board-card')?.dataset.id ?? null);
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
    if (!card || !card.matches(':focus-visible')) return;
    const a = card.getBoundingClientRect();
    const b = canvas.getBoundingClientRect();
    if (a.left < b.left || a.right > b.right || a.top < b.top || a.bottom > b.bottom) centreOn([card.dataset.id]);
  });
}
