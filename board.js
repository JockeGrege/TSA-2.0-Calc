// The board: a full-screen map of a profile's exercises and the progression schemes they follow. Website only;
// app.js loads this file when the board is opened.
import {
  analyzeProfile, blockWeeks, copyScheme, describeGroup, escapeHtml as esc, METHODS, newScheme, originalLibrary, ruleText
} from './library.js';
import { closeEditor, openEditor } from './scheme-editor.js';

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
const LOCK = '<svg class="board-lock" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" role="img" aria-label="Can\'t be changed"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

// The board's own stylesheet comes with it, and is in place before the board is first shown.
if (typeof document !== 'undefined') {
  await new Promise((resolve) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'board.css', onload: resolve, onerror: resolve });
    document.head.appendChild(link);
  });
}

let root = null;
let app = null;            // what app.js passed to open()
let graph = null;          // { exercises, schemes, links, positions, blocks, symbols }
let profile = null;        // the profile shown
let ownSchemes = null;     // the person's own schemes, the same for every profile
let colors = null;         // { groups, schemes }: colours that were changed
let editing = null;        // the scheme open in the editor
let layoutTimer = null;
let selected = null;       // id of the card shown in the panel
let view = { x: 0, y: 0, zoom: 1 };
let profileId = null;
let showAll = false;
let loads = 0;             // numbers the loads, so a slow one can't replace a later choice

// options: { profiles, profileId, program, loadProfile(id), saveLayout(id, positions), listSchemes(), saveScheme(scheme),
//   deleteScheme(id), loadColors(), saveColors(colors), openPage('scheme'), onClose() }
export function open(options) {
  app = options;
  if (!root) build();
  root.classList.remove('hidden');
  document.body.classList.add('board-open');
  selected = null;
  root.querySelector('#board-search').value = '';
  const choice = root.querySelector('#board-profile');
  choice.innerHTML = app.profiles.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}${p.hidden ? ' (hidden)' : ''}</option>`).join('');
  choice.value = app.profileId;
  choice.focus({ preventScroll: true });
  ownSchemes = null;
  colors = null;
  load(app.profileId);
}

export function close() {
  if (!root) return;
  closeEditor();
  saveLayoutNow();
  root.classList.add('hidden');
  document.body.classList.remove('board-open');
  loads++;
}

// Two pages: the board, and the editor of one scheme on top of it. app.js calls this when its view changes, so the
// browser's back button works.
export function showPage(page) {
  if (page === 'scheme' && editing) {
    openEditor(editing, {
      colorOf,
      onChange: (scheme) => {
        ownSchemes = [...ownSchemes.filter((s) => s.id !== scheme.id), scheme];
        app.saveScheme(scheme);
      },
      onCopy: copyAndEdit,
      onDelete: (scheme) => {
        ownSchemes = ownSchemes.filter((s) => s.id !== scheme.id);
        app.deleteScheme(scheme.id);
        selected = null;
        app.onClose();
      },
      onBack: () => app.onClose()
    });
    return;
  }
  if (!editing) return;
  closeEditor();
  const { id } = editing;
  editing = null;
  if (!profile) return;
  refresh();
  if (graph.positions[id]) { select(id); reveal(id); }
}

function edit(scheme) {
  editing = scheme;
  app.openPage('scheme');
}

const isEditable = (scheme) => ownSchemes.some((s) => s.id === scheme.id);

function copyAndEdit(scheme) {
  const copy = copyScheme(scheme, crypto.randomUUID(), freeName(`${scheme.name.replace(/ \(copy( \d+)?\)$/, '')} (copy)`));
  ownSchemes = [...ownSchemes, copy];
  app.saveScheme(copy);
  const alreadyEditing = !!editing;
  editing = copy;
  if (alreadyEditing) showPage('scheme');
  else app.openPage('scheme');
}

function createScheme() {
  const scheme = newScheme(crypto.randomUUID(), freeName('New progression'));
  ownSchemes = [...ownSchemes, scheme];
  app.saveScheme(scheme);
  edit(scheme);
}

function freeName(name) {
  const taken = new Set([...ownSchemes, ...graph.schemes].map((s) => s.name));
  let n = 1;
  let result = name;
  while (taken.has(result)) result = name.endsWith(')') ? name.replace(/\)$/, ` ${++n})`) : `${name} ${++n}`;
  return result;
}

async function load(id) {
  saveLayoutNow();
  const mine = ++loads;
  profileId = id;
  profile = null;
  selected = null;
  setMessage('Loading…');
  let data = null;
  try {
    const [loaded, schemes, chosen] = await Promise.all([app.loadProfile(id), ownSchemes ?? app.listSchemes(), colors ?? app.loadColors()]);
    if (mine !== loads) return;
    data = loaded;
    ownSchemes = schemes;
    colors = { groups: { ...chosen.groups }, schemes: { ...chosen.schemes } };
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
  fit();
}

// Builds the cards again, after a profile was loaded or a scheme changed.
function refresh() {
  graph = buildGraph(profile, app.program, { everything: showAll, ownSchemes, saved: profile.boardLayout });
  draw();
}

// Every exercise and scheme the profile uses, and the person's own schemes. With everything on, also the originals it
// doesn't use. saved: the positions of cards that have been moved.
export function buildGraph(profile, program, { everything = false, ownSchemes = [], saved = null } = {}) {
  const original = originalLibrary(program);
  const found = analyzeProfile(profile, program);
  const usedExercises = new Set(found.links.map((l) => l.exerciseId));
  const usedSchemes = new Set(found.links.map((l) => l.schemeId));
  const keep = (used) => (item) => everything || used.has(item.id);
  const exercises = [...found.exercises, ...original.exercises.filter(keep(usedExercises))].map((e) => ({ ...e, unused: !usedExercises.has(e.id) }));
  const schemes = [...found.schemes, ...ownSchemes, ...original.schemes.filter(keep(usedSchemes))].map((s) => ({ ...s, unused: !usedSchemes.has(s.id) }));
  const arranged = layout(exercises, schemes, found.links, original.links);
  return {
    exercises, schemes, links: found.links, blocks: arranged.blocks,
    positions: withSaved(arranged, exercises, schemes, saved), symbols: sharedSymbols(schemes, found.links)
  };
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
    const p = saved[id];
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
      <label class="board-field board-field-search"><span class="board-sr">Search</span><input id="board-search" type="search" placeholder="Search exercises and schemes" autocomplete="off" /></label>
      <label class="board-check"><input id="board-all" type="checkbox" /> Show unused originals</label>
      <div class="board-tools">
        <button class="btn btn-primary" data-tool="new">New progression</button>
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
      <p id="board-message" class="board-message hidden" role="status"></p>
      <aside id="board-panel" class="board-panel hidden" aria-label="Details"></aside>
    </div>`;
  document.body.appendChild(root);

  const on = (selector, type, handler) => root.querySelector(selector).addEventListener(type, handler);
  on('#board-close', 'click', () => app.onClose());
  on('#board-profile', 'change', (e) => load(e.target.value));
  on('#board-all', 'change', (e) => { showAll = e.target.checked; if (profile) { refresh(); fit(); } });
  on('.board-tools', 'click', (e) => {
    const { tool } = e.target.dataset;
    if (!tool || !graph) return;
    if (tool === 'new') createScheme();
    if (tool === 'organize') { graph.positions = organize(graph.positions, graph.schemes); layoutChanged(); draw(); fit(); }
    if (tool === 'reset' && confirm('Put every card back in its automatic place?')) {
      profile.boardLayout = null;
      layoutChanged(null);
      refresh();
      fit();
    }
  });
  on('#board-legend', 'click', () => { if (graph) select('colors'); });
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
    const scheme = graph?.schemes.find((s) => s.id === selected);
    if (e.target.closest('[data-edit]')) edit(ownSchemes.find((s) => s.id === selected));
    if (e.target.closest('[data-copy]')) copyAndEdit(scheme);
    const swatch = e.target.closest('[data-color]');
    if (swatch) setColor(swatch.closest('[data-color-for]').dataset.colorFor, swatch.dataset.color);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && selected && !editing && !root.classList.contains('hidden')) select(null); });
  wireCanvas(root.querySelector('#board-canvas'));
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
const colorOf = (scheme) => COLORS[colors?.schemes[scheme.id]] || COLORS[groupColor(scheme.category)] || COLORS.stone;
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
  return `${n} ${n === 1 ? 'week' : 'weeks'}${blockWeeks(s).some((w) => w.repeats) ? ', repeats' : ''}${s.test ? ' + test' : ''}`;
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
  world.innerHTML = `
    <svg class="board-arrows" width="1" height="1" aria-hidden="true">
      <defs><marker id="board-arrowhead" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker></defs>
      ${graph.links.map((l) => `<path class="board-arrow" data-from="${esc(l.exerciseId)}" data-to="${esc(l.schemeId)}" d="${arrowPath(l)}" marker-end="url(#board-arrowhead)"/>`).join('')}
    </svg>
    ${graph.blocks.map((b) => {
      const { x, y } = graph.positions[`block:${b.id}`];
      return `<div class="board-block" data-id="block:${b.id}" style="left:${x}px;top:${y}px;width:${PAIR_W}px" title="Drag to move the whole group"><h2>${b.title}</h2>${b.id === 'original' ? `${LOCK}<span>Locked</span>` : ''}</div>`;
    }).join('')}
    ${graph.exercises.map((e) => cardHtml(e, 'exercise')).join('')}
    ${graph.schemes.map((s) => cardHtml(s, 'scheme')).join('')}`;
  root.querySelector('#board-legend').innerHTML = BLOCKS.map((b) => `<span><i style="background:${COLORS[groupColor(b.id)]}"></i>${b.title}</span>`).join('');
  applyEmphasis();
  drawPanel();
}

// Search dims what doesn't match; a selected card dims what it isn't connected to.
function applyEmphasis() {
  if (!graph) return;
  const matches = matchingIds();
  const near = selected && selected !== 'colors' && new Set([selected, ...graph.links.flatMap((l) => (l.exerciseId === selected ? [l.schemeId] : l.schemeId === selected ? [l.exerciseId] : []))]);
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
  panel.classList.toggle('hidden', !exercise && !scheme && selected !== 'colors');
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
  const own = isEditable(s);
  return `
    <div class="board-actions">
      ${own ? `<button class="btn btn-primary" data-edit>${s.locked ? 'Open' : 'Edit'}</button>` : ''}
      <button class="btn ${own ? 'btn-secondary' : 'btn-primary'}" data-copy>Copy and edit</button>
    </div>
    <h3>Method</h3><p>${METHODS[s.method]}</p>
    ${s.rules ? `<p>${ruleText(s.rules)}</p>` : ''}
    <h3>Used by</h3>
    ${users.length ? users.map(goLink).join('') : '<p>No exercise in this profile.</p>'}
    <h3>Colour</h3>${swatches(`schemes/${s.id}`, colors?.schemes[s.id], colors?.schemes[s.id] ? 'Use the group colour' : '')}
    <h3>Weeks</h3>${weekTable(s)}`;
}

const KINDS = { top: 'Top set', backoff: 'Back-off', work: '', test: 'Max test' };

// With a link: that exercise's own rep ranges and planned weights.
function weekTable(scheme, link = null) {
  const withKg = link && Object.keys(link.planned).length > 0;
  const rows = blockWeeks(scheme).map((w) => {
    if (w.repeats) return `<tbody class="is-again"><tr><th>${w.week}</th><td>Same as week ${w.repeats}</td>${withKg ? '<td></td>' : ''}</tr></tbody>`;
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
  const height = clientHeight - 40; // the colour legend is at the bottom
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
  if (graph) frame(boxOf(Object.keys(graph.positions)), 1);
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
  root.querySelectorAll('.board-arrow').forEach((el) => {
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

function wireCanvas(canvas) {
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !graph) return;
    const id = e.target.closest('[data-id]')?.dataset.id;
    const ids = id ? idsMovedWith(id) : [];
    drag = { pointer: e.pointerId, startX: e.clientX, startY: e.clientY, view: { ...view }, ids, from: ids.map((i) => graph.positions[i]), moved: false };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      canvas.setPointerCapture(drag.pointer);
      canvas.classList.add(drag.ids.length ? 'is-moving' : 'is-panning');
    }
    if (drag.ids.length) {
      drag.ids.forEach((id, i) => moveTo(id, drag.from[i].x + dx / view.zoom, drag.from[i].y + dy / view.zoom));
      redrawArrows(drag.ids);
    } else {
      view = { ...view, x: drag.view.x + dx, y: drag.view.y + dy };
      applyView();
    }
  });
  const end = () => {
    canvas.classList.remove('is-panning', 'is-moving');
    if (drag?.moved && drag.ids.length) layoutChanged();
    setTimeout(() => { drag = null; }); // after the click that follows, which must know this was a drag
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('click', (e) => {
    if (drag?.moved) return;
    select(e.target.closest('.board-card')?.dataset.id ?? null);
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
