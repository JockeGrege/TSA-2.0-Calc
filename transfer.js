// What an exported file holds: a profile, and the part of the account's library it uses. Pure functions, like library.js.
// file: { schemaVersion, exportedAt, name, ...PROFILE_FIELDS, library }
// library: { schemes: [scheme], machines: [machine, picture included], exercises: { id: details }, colors: { schemeId: color } }
//   Own schemes, machines and exercise details belong to the account, not to a profile (see firebase-init.js).

import { exerciseIdOf, METHODS, originalLibrary, repeatedWeeks, resolveProfile, splitName, stable, startWeek, TEST_WEEK } from './library.js';
import { cleanMachine } from './machines.js';

export const FILE_VERSION = 2; // 1: without links, machines, boardLayout and library

// Everything of a profile that goes in the file. Left out on purpose: the share link, hidden, and the board's undo.
export const PROFILE_FIELDS = ['maxes', 'rounding', 'customExercises', 'e1rms', 'logs', 'plateSettings', 'trackedLifts', 'trackSbd', 'weekTitles', 'links', 'machines', 'earning', 'jumps', 'boardLayout'];

const without = (object, ...fields) => Object.fromEntries(Object.entries(object).filter(([name]) => !fields.includes(name)));
const pick = (object, ids) => Object.fromEntries([...ids].filter((id) => object?.[id] !== undefined).map((id) => [id, object[id]]));

// The ids of the machines a profile needs: chosen for an exercise, or used in a log.
export function machinesUsed(profile) {
  const logged = Object.values(profile.logs || {}).flatMap((log) => [log, ...(Array.isArray(log?.sets) ? log.sets : [])]).map((entry) => entry?.machine);
  return new Set([...Object.values(profile.machines || {}), ...logged].filter(Boolean));
}

// account: { schemes, machines, exercises, colors }, everything the account has.
// Returns { file, missing }. missing: what the profile refers to and the account doesn't have, see lost().
export function buildExport(profile, name, account, program, exportedAt) {
  const choices = Object.entries(profile.links || {});
  const chosen = new Set(choices.map(([, choice]) => choice.schemeId));
  const schemes = account.schemes.filter((s) => chosen.has(s.id));
  const known = new Set([...schemes, ...originalLibrary(program).schemes].map((s) => s.id));

  const used = machinesUsed(profile);
  const machines = account.machines.filter((m) => used.has(m.id));

  const { found } = resolveProfile(profile, program, account.schemes);
  // From the links: found.exercises doesn't have the original program's own.
  const exerciseIds = new Set([...found.links.map((l) => l.exerciseId), ...choices.map(([id]) => id)]);
  // An own scheme without a colour shows the colour of the one it started as.
  const colored = new Set([...found.links.map((l) => l.schemeId), ...schemes.flatMap((s) => [s.id, s.from])].filter(Boolean));

  return {
    file: {
      schemaVersion: FILE_VERSION,
      exportedAt,
      name,
      ...pick(profile, PROFILE_FIELDS),
      library: {
        schemes: schemes.map((s) => without(s, 'updatedAt')),
        machines: machines.map((m) => without(m, 'updatedAt')),
        exercises: Object.fromEntries(Object.entries(pick(account.exercises, exerciseIds)).map(([id, d]) => [id, without(d, 'updatedAt')])),
        colors: pick(account.colors?.schemes, colored)
      }
    },
    missing: lost(profile, program, found.links, (id) => known.has(id), (id) => machines.some((m) => m.id === id))
  };
}

// The exercises whose progression or machine isn't there, by name: [{ exercise, kind: 'progression' | 'machine' }]. Only those
// that are in the profile's workouts or logs: a connection of one that isn't there any more does nothing.
function lost(profile, program, links, hasScheme, hasMachine) {
  const found = new Map();
  const add = (exercise, kind) => found.set(`${kind} ${exercise}`, { exercise, kind });
  const lines = (week, day) => profile.customExercises?.[`${week}-${day}`] || program[week]?.days[day]?.exercises || [];
  const names = new Map();
  for (const week of Object.keys(program)) program[week].days.forEach((_, day) => lines(week, day).forEach((line) => {
    const { name } = splitName(line.name);
    names.set(name, exerciseIdOf(name, program));
  }));
  const used = new Set(links.map((l) => l.exerciseId));
  for (const [name, id] of names) {
    const choice = profile.links?.[id];
    if (used.has(id) && choice && !hasScheme(choice.schemeId)) add(name, 'progression');
    const machine = profile.machines?.[name];
    if (machine && !hasMachine(machine)) add(name, 'machine');
  }
  for (const [key, log] of Object.entries(profile.logs || {})) {
    const [week, day, line] = key.split('-');
    const name = lines(week, day)[line]?.name;
    if (name && [...machinesUsed({ logs: { [key]: log } })].some((id) => !hasMachine(id))) add(splitName(name).name, 'machine');
  }
  return [...found.values()];
}

const count = (n, one) => (n ? [`${n} ${one}${n === 1 ? '' : 's'}`] : []);

// "2 progressions and 1 machine", or '' for none.
export const countText = ({ schemes, machines }) => [...count(schemes, 'progression'), ...count(machines, 'machine')].join(' and ');

// ========== CHECKING A FILE ==========
// A file can be written by anyone, so only what the app itself would have made is let in.
const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const entries = (value) => (isObject(value) ? Object.entries(value) : []);
const list = (value, max) => (Array.isArray(value) ? value.filter(isObject).slice(0, max) : []);
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const number = (min, max) => (value) => (Number.isFinite(value) && value >= min && value <= max ? value : null);
const whole = (min, max) => (value) => (Number.isInteger(value) ? number(min, max)(value) : null);
const isId = (id) => typeof id === 'string' && /^[A-Za-z0-9-]{1,300}$/.test(id) && !id.endsWith('-picture'); // that's where a machine's picture is
const isExerciseId = (id) => isId(id) && /^(tsa-)?ex-/.test(id);
const isOriginal = (id) => id.startsWith('tsa-scheme-');
const isWorkedOut = (id) => isId(id) && /^(tsa-)?scheme-/.test(id);
const isBlock = (id) => /^block:(original|armwrestling|accessory)$/.test(id); // a whole group, moved on the board
const isColor = (color) => typeof color === 'string' && /^[a-z]{1,20}$/.test(color);
const picture = (src, max) => (typeof src === 'string' && src.length <= max && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src) ? src : null);

const MAX_SCHEMES = 150;
const MAX_MACHINES = 100;

const range = (min, max) => (value) => {
  const [low, high] = [number(min, max)(value?.min), number(min, max)(value?.max)];
  return low === null || high === null ? null : { min: low, max: high };
};
const GROUP_FIELDS = {
  kind: (value) => (['top', 'backoff', 'work', 'test'].includes(value) ? value : 'work'),
  sets: whole(1, 50), reps: range(0, 1000), repsText: (value) => text(value, 100) || null, totalReps: number(0, 10000), hold: number(0, 3600),
  rpe: number(0, 10), rpeOpen: (value) => value === true, percent: number(0, 2), percentOfTop: number(0, 2), targetKg: number(0, 1000)
};
const cleanGroup = (group) => ({
  kind: 'work',
  ...Object.fromEntries(Object.entries(GROUP_FIELDS).filter(([name]) => group[name] !== undefined).map(([name, clean]) => [name, clean(group[name])]))
});

export function cleanScheme(data) {
  const weeks = new Map(); // by number: a week can only be there once
  list(data.weeks, TEST_WEEK).filter((w) => whole(1, TEST_WEEK)(w.week)).forEach((w) => weeks.set(w.week, {
    week: w.week,
    sessions: list(w.sessions, 14).map((s, i) => ({
      day: whole(1, 14)(s.day) ?? i + 1,
      groups: list(s.groups, 30).map(cleanGroup),
      ...(s.note ? { note: text(s.note, 1000) } : {})
    }))
  }));
  return {
    id: data.id, schemaVersion: 1, name: text(data.name, 80).trim() || 'Progression',
    category: data.category === 'armwrestling' ? 'armwrestling' : 'accessory',
    method: Object.hasOwn(METHODS, data.method) ? data.method : 'custom',
    rules: isObject(data.rules) ? {
      increment: range(0, 50)(data.rules.increment), maxRpe: number(0, 10)(data.rules.maxRpe), earnedBy: data.rules.earnedBy === 'topSet' ? 'topSet' : 'allSets'
    } : null,
    weeks: [...weeks.values()].sort((a, b) => a.week - b.week),
    locked: data.locked === true, archived: data.archived === true, repeat: data.repeat === true, note: text(data.note, 2000),
    ...(isWorkedOut(data.from) ? { from: data.from } : {})
  };
}

const cleanMachineFully = (data) => ({
  ...cleanMachine(data), id: data.id, name: text(data.name, 200), note: text(data.note, 5000),
  thumb: picture(data.thumb, 30_000), picture: picture(data.picture, 200_000)
});

function cleanDetails(data) {
  const clean = { name: text(data.name, 200), note: text(data.note, 5000) };
  if (['armwrestling', 'accessory'].includes(data.category)) clean.category = data.category;
  if (['each', 'both'].includes(data.sides)) clean.sides = data.sides;
  return Object.fromEntries(Object.entries(clean).filter(([, value]) => value));
}

const cleanOwn = (own) => Object.fromEntries(entries(own).filter(([key]) => /^\d{1,2}-\d{1,2}-\d{1,2}$/.test(key)).map(([key, fields]) => [key,
  Object.fromEntries(entries(fields).filter(([name, value]) => Object.hasOwn(GROUP_FIELDS, name) && isObject(value))
    .map(([name, { base, own: mine }]) => [name, { base: base == null ? null : GROUP_FIELDS[name](base), own: mine == null ? null : GROUP_FIELDS[name](mine) }]))]));

// ========== IMPORT ==========
export const isFromNewerApp = (file) => Number(file?.schemaVersion) > FILE_VERSION;

// What an import adds to the account. Nothing that is there gets changed: what's missing is added, what's the same is used,
// and what differs is added as a copy, which the new profile then points to.
// account: as in buildExport, and certain: false if it may be incomplete (offline). Then what seems to be missing gets a new
//   id, so it can't end up on top of something that is there, and the settings that count for every profile are left out.
// Returns { profile: { links, machines, boardLayout, logs }, library (as in a file, only what to add), report }.
//   report: { added, same, copied: each { schemes: [name], machines: [name] }, broken, left }. broken: exercises connected
//   to something that is in neither the file nor the account, see lost(). left: whether settings were left out.
export function planImport(file, account, program, newId) {
  const library = isObject(file.library) ? file.library : {};
  const report = { added: { schemes: [], machines: [] }, same: { schemes: [], machines: [] }, copied: { schemes: [], machines: [] }, broken: [], left: false };

  // Returns { ids: id in the file -> id in the account, items: what to add }.
  const place = (kind, incoming, clean) => {
    const ids = new Map();
    const items = [];
    const here = account[kind].map((item) => clean(item));
    const names = new Set(here.map((item) => item.name));
    const content = (item, ...except) => stable(without(item, 'id', 'from', 'locked', 'archived', ...except)); // locking or archiving one doesn't make it another
    for (const data of incoming) {
      if (typeof data.id !== 'string' || ids.has(data.id)) continue;
      const item = clean(data);
      const existing = here.find((h) => h.id === data.id);
      // An earlier import of the same file may have made the copy already.
      const same = existing && content(existing) === content(item) ? existing
        : here.find((h) => (existing ? h.name.startsWith(`${item.name} (imported`) : h.name === item.name) && content(h, 'name') === content(item, 'name'));
      if (same) {
        ids.set(data.id, same.id);
        report.same[kind].push(same.name);
        continue;
      }
      const copy = !!existing;
      const usable = isId(data.id) && !(kind === 'schemes' && isWorkedOut(data.id));
      item.id = copy || !usable || !account.certain ? newId() : data.id;
      if (copy) {
        const { name } = item;
        item.name = `${name} (imported)`;
        for (let n = 2; names.has(item.name); n++) item.name = `${name} (imported ${n})`;
      }
      names.add(item.name);
      ids.set(data.id, item.id);
      items.push(item);
      report[copy ? 'copied' : 'added'][kind].push(item.name);
    }
    return { ids, items };
  };
  const schemes = place('schemes', list(library.schemes, MAX_SCHEMES), cleanScheme);
  const machines = place('machines', list(library.machines, MAX_MACHINES), cleanMachineFully);

  // Only one scheme can be the one a worked-out scheme became.
  const started = new Set(account.schemes.map((s) => s.from).filter(Boolean));
  const colors = {};
  const colorOf = (id) => (isColor(library.colors?.[id]) ? library.colors[id] : null);
  const setColor = (id, color) => { if (color && !account.colors?.schemes?.[id]) colors[id] = color; };
  const before = new Map([...schemes.ids].map(([from, to]) => [to, from]));
  for (const scheme of schemes.items) {
    setColor(scheme.id, colorOf(before.get(scheme.id)) ?? colorOf(scheme.from));
    if (started.has(scheme.from)) delete scheme.from;
    else if (scheme.from) started.add(scheme.from);
  }

  const exercises = {};
  if (account.certain) {
    entries(library.colors).filter(([id]) => isWorkedOut(id)).forEach(([id]) => setColor(id, colorOf(id)));
    for (const [id, data] of entries(library.exercises)) {
      if (!isExerciseId(id) || !isObject(data)) continue;
      const { name, ...values } = cleanDetails(data);
      const missing = Object.fromEntries(Object.entries(values).filter(([field]) => !account.exercises[id]?.[field]));
      if (name && Object.keys(missing).length) exercises[id] = { name: account.exercises[id]?.name || name, ...missing };
    }
  } else report.left = entries(library.exercises).length > 0;

  const schemeFor = (id) => schemes.ids.get(id) ?? (typeof id === 'string' && (isOriginal(id) || account.schemes.some((s) => s.id === id)) ? id : null);
  const machineFor = (id) => machines.ids.get(id) ?? (account.machines.some((m) => m.id === id) ? id : null);
  const connected = (pairs, target) => pairs.filter(([, to]) => target(to) !== null);
  const choices = entries(file.links).filter(([id, choice]) => isExerciseId(id) && isObject(choice)).map(([id, choice]) => [id, choice.schemeId, choice]);

  // A log keeps the id of a machine that's gone: its real weight is in the log itself.
  const moved = (entry) => (isObject(entry) && machines.ids.has(entry.machine) ? { ...entry, machine: machines.ids.get(entry.machine) } : entry);
  const logs = Object.fromEntries(entries(file.logs).map(([key, log]) => [key, isObject(log) && Array.isArray(log.sets) ? { ...moved(log), sets: log.sets.map(moved) } : moved(log)]));

  try {
    const { links } = resolveProfile({ ...file, links: {} }, program, []);
    report.broken = lost(file, program, links, (id) => schemeFor(id) !== null, (id) => machineFor(id) !== null);
  } catch (e) {
    console.warn('Could not name what is missing', e); // workouts the app can't read: that's no reason to refuse the rest
  }

  return {
    profile: {
      links: Object.fromEntries(connected(choices, schemeFor).map(([id, to, choice]) => [id, { schemeId: schemeFor(to), ...(isObject(choice.own) ? { own: cleanOwn(choice.own) } : {}), ...(repeatedWeeks(choice.repeated).length ? { repeated: repeatedWeeks(choice.repeated) } : {}), ...(startWeek(choice.from) ? { from: choice.from } : {}) }])),
      machines: Object.fromEntries(connected(entries(file.machines), machineFor).map(([name, id]) => [name, machineFor(id)])),
      boardLayout: isObject(file.boardLayout) ? Object.fromEntries(entries(file.boardLayout).filter(([id, at]) => (isId(id) || isBlock(id) || schemes.ids.has(id)) && Number.isFinite(at?.x) && Number.isFinite(at?.y))
        .map(([id, { x, y }]) => [schemes.ids.get(id) ?? id, { x, y }])) : null,
      logs
    },
    library: { schemes: schemes.items, machines: machines.items, exercises, colors },
    report
  };
}
