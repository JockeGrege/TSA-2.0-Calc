// The progression library: exercises, progression schemes and the links between them, worked out from a program.
// Pure functions, no page and no Firebase, so they can be tested on their own.
//
// exercise: { id, name, category, instructions, sides: 'both' | 'each' }
// scheme:   { id, name, category, method, rules, weeks: [{ week, sessions: [{ day, groups: [group] }] }] }
//   A session is one training day. A group is a number of equal sets:
//   { kind: 'top' | 'backoff' | 'work' | 'test', sets, reps: { min, max }, totalReps, hold, rpe, rpeOpen, percent, percentOfTop }
//   percentOfTop: a back-off's weight, as a part (0-1) of the top set's that day.
//   Own schemes also have: locked, archived, repeat (start over until the block is full) and note, and from: the worked-out scheme it
//   started as. A session can have a note too.
//   In a group and in a workout line, targetKg is the real weight, never a machine's stack.
// link:     { exerciseId, schemeId, overrides }
//   overrides: what this exercise does differently, such as { reps } or { rpe, targetKg }. Keyed "week-session-group" (session and group counted from 0).

export const SCHEMA_VERSION = 1;
const ORIGINAL = 'original';

// The original program spells two exercises in two ways.
const SAME_EXERCISE = { 'Squat': 'Competition Squat', 'Chest-supported Row': 'Chest Supported Row' };

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const groupKey = (week, session, group) => `${week}-${session}-${group}`;

// ========== READING ONE LINE OF A DAY ==========
// "6-8 + 10s hold", "6 (no hold)", "10-12", "5". Returns null for text it doesn't understand.
export function parseReps(text) {
  const m = String(text ?? '').trim().match(/^(\d+)(?:\s*-\s*(\d+))?(?:\s*\+\s*(\d+)\s*s hold|\s*\(no hold\))?$/i);
  if (!m) return null;
  return { reps: { min: Number(m[1]), max: Number(m[2] ?? m[1]) }, hold: m[3] ? Number(m[3]) : null };
}

// "Back-off ~85% of top set" in the note counts, until the line has a value of its own (null is one too).
function partOfTop(ex) {
  if (ex.percentOfTop !== undefined) return ex.percentOfTop;
  const m = String(ex.note ?? '').match(/(\d+(?:\.\d+)?)% of (?:the )?top set/i);
  return m ? Number(m[1]) / 100 : null;
}

export function parseGroup(ex) {
  const parsed = parseReps(ex.reps);
  const sets = parseInt(ex.sets, 10) || null;
  const group = { kind: 'work', sets, reps: parsed?.reps ?? null, totalReps: null, hold: parsed?.hold ?? null, rpe: null, rpeOpen: false, percent: null, percentOfTop: partOfTop(ex) };
  if (!parsed) group.repsText = String(ex.reps ?? '');
  // No number of sets: the reps are a total for the day, in as many sets as it takes.
  if (!sets && parsed) { group.totalReps = parsed.reps.max; group.reps = null; }
  if (ex.type === 'percentage' && ex.percent != null) group.percent = Number(ex.percent);
  if (ex.type === 'rpe' && ex.rpe != null) {
    group.rpe = Number(ex.rpe);
    group.rpeOpen = /\+\s*$/.test(ex.intensity || ''); // "RPE 9.5+"
  }
  return group;
}

// "AW Fat Grip Wrist Curl (50mm) - top set" is the top set of "AW Fat Grip Wrist Curl (50mm)".
export function splitName(name) {
  const m = name.match(/^(.*?)\s+-\s+(top set|back-?off)$/i);
  if (!m) return { name: SAME_EXERCISE[name] || name, kind: null };
  return { name: m[1], kind: /^top/i.test(m[2]) ? 'top' : 'backoff' };
}

// The facts people have had to keep in the note: "Target 42.5 kg. ... Add 1-2.5 kg when ...; cap RPE 8.5."
export function parseNote(note) {
  const text = String(note ?? '');
  const num = (re) => { const m = text.match(re); return m ? Number(m[1]) : null; };
  const add = text.match(/Add (\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))? kg when (all sets|the top set)/i);
  return {
    target: num(/^Target (\d+(?:\.\d+)?) kg/i),
    real: num(/^Target [\d.]+ kg[^(]*\(~?([\d.]+) kg real\)/i), // what that weight on a machine really is
    onStack: /\bstack\b/i.test(text),
    maxRpe: num(/cap RPE (\d+(?:\.\d+)?)/i),
    increment: add ? { min: Number(add[1]), max: Number(add[2] ?? add[1]) } : null,
    earnedBy: add ? (/top set/i.test(add[3]) ? 'topSet' : 'allSets') : null,
    eachSide: /\b(left|right) arm first\b/i.test(text),
    instructions: text.replace(/^Target [\d.]+ kg( on stack \(~[\d.]+ kg real\))?\.\s*/i, '').trim()
  };
}

// ========== COLLECTING EACH EXERCISE'S WEEKS ==========
// days: (week) => [[exercise, ...], ...]. Returns name -> { name, entries, weeks }, in the order they appear. An entry is
// one line: where it is, and the kind of its group.
export function collectExercises(weekNumbers, days) {
  const found = new Map();
  weekNumbers.forEach((week) => days(week).forEach((exercises, dayIdx) => exercises.forEach((ex, exIdx) => {
    const { name, kind } = splitName(ex.name);
    if (!found.has(name)) found.set(name, { name, entries: [], weeks: [] });
    const item = found.get(name);
    let w = item.weeks.find((x) => x.week === week);
    if (!w) item.weeks.push(w = { week, sessions: [] });
    let session = w.sessions.find((s) => s.day === dayIdx + 1);
    if (!session) w.sessions.push(session = { day: dayIdx + 1, groups: [] });
    const group = parseGroup(ex);
    if (kind) group.kind = kind;
    session.groups.push(group);
    item.entries.push({ key: groupKey(week, w.sessions.indexOf(session), session.groups.length - 1), ex, week, dayIdx, exIdx, group, note: parseNote(ex.note) });
  })));
  for (const item of found.values()) {
    item.weeks.forEach((w) => w.sessions.forEach(markTopSet));
    item.entries.forEach((e) => { e.kind = e.group.kind; });
  }
  return found;
}

// A single set followed by more sets on the same day is a top set with back-offs (how the original program does it).
// Two singles ("2 x 1 @ RPE 8") count as well.
function markTopSet({ groups }) {
  // One rep at RPE 9.5 or more is a test of the day's max.
  groups.filter((g) => g.kind === 'work' && g.sets === 1 && g.reps?.max === 1 && g.rpe >= 9.5).forEach((g) => { g.kind = 'test'; });
  if (groups.length < 2 || groups.some((g) => g.kind !== 'work')) return;
  const [first, ...rest] = groups;
  if (first.sets > 2 || (first.sets === 2 && first.reps?.max !== 1)) return;
  first.kind = 'top';
  rest.forEach((g) => { g.kind = 'backoff'; });
}

// The same progression gives the same text. Which weekday it's on doesn't matter; reps can be left out to find
// progressions that only differ in their rep ranges.
function signature(weeks, { withReps = true } = {}) {
  return JSON.stringify(weeks.map((w) => [w.week, w.sessions.map((s) => s.groups.map((g) =>
    [g.kind, g.sets, withReps ? g.reps : null, withReps ? g.repsText : null, g.totalReps, g.hold, g.rpe, g.rpeOpen, g.percent, g.percentOfTop]))]));
}

function methodOf(weeks, rules) {
  const groups = weeks.flatMap((w) => w.sessions.flatMap((s) => s.groups));
  if (groups.some((g) => g.percent != null)) return 'percentage';
  if (rules?.increment) return 'double';
  return groups.some((g) => g.rpe != null) ? 'rpe' : 'fixed';
}

// ========== THE ORIGINAL TSA PROGRAM ==========
// Built from program_data.json every time and never stored, so nobody can change it. The ids are fixed.
export function originalLibrary(program) {
  const exercises = [];
  const schemes = [];
  const links = [];
  const weekNumbers = Object.keys(program).map(Number).sort((a, b) => a - b);
  for (const { name, weeks } of collectExercises(weekNumbers, (w) => program[w].days.map((d) => d.exercises)).values()) {
    const exerciseId = `tsa-ex-${slug(name)}`;
    exercises.push({ id: exerciseId, name, category: ORIGINAL, instructions: '', sides: 'both' });
    const same = schemes.find((s) => signature(s.weeks) === signature(weeks));
    if (same) {
      same.name += ` / ${name}`;
      links.push({ exerciseId, schemeId: same.id, overrides: {} });
      continue;
    }
    const id = `tsa-scheme-${slug(name)}`;
    schemes.push({ id, name: `TSA ${name}`, category: ORIGINAL, method: methodOf(weeks), rules: null, weeks });
    links.push({ exerciseId, schemeId: id, overrides: {} });
  }
  return { exercises, schemes, links };
}

// ========== A PROFILE'S OWN EXERCISES ==========
// The id an exercise has by its name, the same as on the board.
export const exerciseIdOf = (name, program) => originalLibrary(program).exercises.find((e) => e.name === name)?.id ?? `ex-${slug(name)}`;

const isArmwrestling = (name) => /\bAW\b|\bcupping\b/i.test(name);

// What an armwrestling scheme does when the notes don't say.
const ARMWRESTLING_RULES = { increment: { min: 1, max: 2.5 }, maxRpe: 8.5, earnedBy: 'allSets' };
const withDefaults = (rules) => Object.fromEntries(Object.entries(ARMWRESTLING_RULES).map(([k, v]) => [k, rules?.[k] ?? v]));

// Suggested names for new armwrestling schemes; anything else is named after its first exercise.
function suggestSchemeName(name, weeks) {
  if (!isArmwrestling(name)) return name;
  const sessions = weeks.flatMap((w) => w.sessions);
  const held = sessions.filter((s) => s.groups.some((g) => g.hold)).length;
  if (sessions.some((s) => s.groups.some((g) => g.kind === 'backoff'))) return 'Armwrestling-Top-Set-Back-Off';
  if (/\bcupping\b/i.test(name)) return 'Armwrestling-Cupping';
  if (held > sessions.length / 2) return 'Armwrestling-Reps-And-Hold';
  if (/\bcurl\b/i.test(name)) return 'Armwrestling-Heavy-Curl';
  if (sessions.every((s) => s.groups.every((g) => g.sets <= 2))) return 'Armwrestling-Two-Sets';
  return `Armwrestling-${slug(name.replace(/\bAW\b/, '')).split('-').slice(0, 3).map((w) => w[0].toUpperCase() + w.slice(1)).join('-')}`;
}

// Works out which exercises and schemes a profile needs. Returns only the new ones, plus every link of the profile;
// links of unchanged original exercises point into the original library. Ids come from the names, so doing it twice
// gives the same result.
export function analyzeProfile(profile, program) {
  const original = originalLibrary(program);
  const weekNumbers = Object.keys(program).map(Number).sort((a, b) => a - b);
  const days = (week) => program[week].days.map((day, dayIdx) => profile.customExercises?.[`${week}-${dayIdx}`] || day.exercises);
  const exercises = [];
  const schemes = [];
  const links = [];
  const uniqueName = (name) => {
    let n = 1;
    let result = name;
    while (schemes.some((s) => s.name === result)) result = `${name}-${++n}`;
    return result;
  };

  for (const { name, weeks, entries } of collectExercises(weekNumbers, days).values()) {
    const known = original.exercises.find((e) => e.name === name);
    let exerciseId = known?.id;
    if (!known) {
      exerciseId = `ex-${slug(name)}`;
      exercises.push({
        id: exerciseId, name, category: isArmwrestling(name) ? 'armwrestling' : 'accessory',
        instructions: entries.map((e) => e.note.instructions).find(Boolean) || '',
        sides: entries.some((e) => e.note.eachSide) || /\b(left|right) arm first\b/i.test(name) ? 'each' : 'both'
      });
    }
    const link = { exerciseId, schemeId: null, overrides: {} };
    entries.forEach(({ key, ex }) => { if (ex.targetKg != null) link.overrides[key] = { targetKg: ex.targetKg }; });
    links.push(link);

    const originalMatch = findOriginalScheme(original, known, weeks);
    if (originalMatch) { link.schemeId = originalMatch.id; continue; }

    const same = schemes.find((s) => signature(s.weeks) === signature(weeks));
    if (same) { link.schemeId = same.id; continue; }

    const similar = isArmwrestling(name) && schemes.find((s) => s.category === 'armwrestling'
      && signature(s.weeks, { withReps: false }) === signature(weeks, { withReps: false }));
    if (similar) {
      link.schemeId = similar.id;
      for (const [key, reps] of Object.entries(differentReps(similar.weeks, weeks))) link.overrides[key] = { reps, ...link.overrides[key] };
      continue;
    }

    const ruleNote = entries.map((e) => e.note).find((n) => n.increment || n.maxRpe);
    const found = ruleNote ? { increment: ruleNote.increment, maxRpe: ruleNote.maxRpe, earnedBy: ruleNote.earnedBy } : null;
    const rules = isArmwrestling(name) ? withDefaults(found) : found;
    const schemeName = uniqueName(suggestSchemeName(name, weeks));
    link.schemeId = `scheme-${slug(schemeName)}`;
    schemes.push({
      id: link.schemeId, name: schemeName, category: isArmwrestling(name) ? 'armwrestling' : 'accessory',
      method: methodOf(weeks, rules), rules, weeks
    });
  }
  return { exercises, schemes, links };
}

// An original exercise keeps its own scheme even if it was removed from some weeks; what's left must be unchanged.
// Any other exercise (a fat-grip version of an original, say) must match a scheme completely.
function findOriginalScheme(original, known, weeks) {
  if (known) {
    const { schemeId } = original.links.find((l) => l.exerciseId === known.id);
    const scheme = original.schemes.find((s) => s.id === schemeId);
    const unchanged = weeks.every((w) => {
      const there = scheme.weeks.find((x) => x.week === w.week);
      return there && signature([there]) === signature([w]);
    });
    if (unchanged) return scheme;
  }
  return original.schemes.find((s) => signature(s.weeks) === signature(weeks));
}

function differentReps(base, weeks) {
  const overrides = {};
  weeks.forEach((w, wi) => w.sessions.forEach((s, si) => s.groups.forEach((g, gi) => {
    const other = base[wi].sessions[si].groups[gi];
    if (JSON.stringify(g.reps) !== JSON.stringify(other.reps)) overrides[groupKey(w.week, si, gi)] = g.reps;
  })));
  return overrides;
}

// ========== A PROFILE'S OWN CHOICES ==========
// stored: the profile's links field, { exerciseId: { schemeId, own, repeated, from } }, for exercises the person connected to another
// scheme than the one their program gives. own: what the exercise does differently, see ownValues(). An own scheme that started
// as a worked-out one has that one's id in "from".
// A scheme that no longer exists is ignored, which takes the exercise back to what its program gives.
export function applyChoices(found, stored, available) {
  const links = found.links.map((link) => {
    const choice = stored?.[link.exerciseId];
    const scheme = choice && available.find((s) => s.id === choice.schemeId);
    if (!scheme) return link;
    const overrides = {};
    const repeated = repeatedWeeks(choice.repeated);
    const weeks = blockWeeks(scheme, repeated);
    for (const [key, fields] of Object.entries(choice.own || {})) {
      const [week, session, group] = key.split('-').map(Number);
      const current = weeks.find((w) => w.week === week)?.sessions[session]?.groups[group];
      const valid = Object.entries(fields).filter(([name, { base }]) => current && stable(current[name] ?? null) === stable(base));
      if (valid.length) overrides[key] = Object.fromEntries(valid.map(([name, { own }]) => [name, own]));
    }
    return { exerciseId: link.exerciseId, schemeId: scheme.id, overrides, chosen: true, ...(repeated.length ? { repeated } : {}), ...(startWeek(choice.from) ? { from: choice.from } : {}) };
  });
  const used = new Set(links.map((l) => l.schemeId));
  return { exercises: found.exercises, schemes: found.schemes.filter((s) => used.has(s.id)), links };
}

// The database doesn't keep the order of an object's fields.
export const stable = (value) => JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

// What an exercise does differently from a group of its scheme, as stored in links: { field: { base, own } }. base is the
// scheme's value it replaces, so it gives way once the person changes that in the scheme.
export function ownValues(group, values) {
  return Object.fromEntries(Object.entries(values).filter(([name, own]) => stable(group[name] ?? null) !== stable(own ?? null))
    .map(([name, own]) => [name, { base: group[name] ?? null, own: own ?? null }]));
}

// What to store in links for an exercise that follows a worked-out scheme, once that scheme is saved under its own id.
export function choiceFor(link, scheme, schemeId) {
  const own = Object.fromEntries(Object.entries(link.overrides).map(([key, values]) => {
    const [week, session, group] = key.split('-').map(Number);
    return [key, ownValues(scheme.weeks.find((w) => w.week === week).sessions[session].groups[group], values)];
  }));
  return { schemeId, own };
}

// A profile's exercises, schemes and links, with the person's choices. given: the same as the program alone gives it.
export function resolveProfile(profile, program, ownSchemes) {
  const original = originalLibrary(program);
  const given = analyzeProfile(profile, program);
  const found = applyChoices(given, profile.links, [...ownSchemes, ...original.schemes]);
  return {
    given, found, original, links: found.links,
    exercises: [...found.exercises, ...original.exercises],
    schemes: [...found.schemes, ...ownSchemes, ...original.schemes]
  };
}

// A scheme's name in a list to choose from. A worked-out one can have the same name as one the person saved.
export function nameInList(scheme, ownSchemes) {
  const isOwn = ownSchemes.some((s) => s.id === scheme.id);
  return !isOwn && ownSchemes.some((s) => s.name === scheme.name && !s.archived) ? `${scheme.name} (from these workouts)` : scheme.name;
}

export function describeGroup(g) {
  const { reps } = g;
  const range = reps ? (reps.min === reps.max ? `${reps.min}` : `${reps.min}-${reps.max}`) : g.repsText || '';
  let text = g.totalReps ? `${g.totalReps} reps in total` : `${g.sets ?? '?'}×${range}`;
  if (g.hold) text += ` + ${g.hold} s hold`;
  if (g.percent != null) text += ` @ ${Math.round(g.percent * 1000) / 10}%`;
  if (g.rpe != null) text += ` @ RPE ${g.rpe}${g.rpeOpen ? '+' : ''}`;
  if (g.percentOfTop != null) text += `, ${Math.round(g.percentOfTop * 1000) / 10}% of top set`;
  if (g.targetKg != null) text += `, ${g.targetKg} kg`;
  return text;
}

// ========== OWN SCHEMES ==========
export const METHODS = {
  double: 'Double progression', percentage: 'Percentage', rpe: 'RPE', time: 'Hold time',
  fixed: 'Fixed weight', maintenance: 'Maintenance', custom: 'Custom'
};
export const BLOCK_WEEKS = 8;  // what a repeating scheme fills; week 9 is the optional test
export const TEST_WEEK = 9;

const newGroup = (kind) => ({ kind, sets: kind === 'top' ? 1 : 3, reps: { min: 8, max: 12 }, totalReps: null, hold: null, rpe: 8, rpeOpen: false, percent: null, targetKg: null });

export function newScheme(id, name) {
  return {
    id, schemaVersion: SCHEMA_VERSION, name, category: 'accessory', method: 'double', note: '',
    rules: { ...ARMWRESTLING_RULES, increment: { ...ARMWRESTLING_RULES.increment } },
    weeks: [{ week: 1, sessions: [{ day: 1, groups: [newGroup('work')] }] }],
    locked: false, repeat: true
  };
}

// An editable copy of any scheme, the originals included. Repeats and notes carry over.
export function copyScheme(scheme, id, name) {
  const copy = structuredClone(scheme);
  return {
    id, schemaVersion: SCHEMA_VERSION, name,
    category: copy.category === 'original' ? 'accessory' : copy.category,
    method: copy.method, rules: copy.rules ?? null,
    weeks: copy.weeks.map((w) => ({ ...w, sessions: w.sessions.map((s) => ({ ...s, groups: s.groups.map((g) => ({ targetKg: null, ...g })) })) })),
    locked: false, repeat: !!copy.repeat, note: copy.note ?? ''
  };
}

// Week 9 stands on its own: it's where the max test goes, and it's never repeated, moved or filled in by accident.
const bodyWeeks = (scheme) => scheme.weeks.filter((w) => w.week < TEST_WEEK);
export const lastBodyWeek = (scheme) => bodyWeeks(scheme).at(-1)?.week ?? 0;
const isTest = (g) => g.kind === 'test';
export const testGroup = (scheme) => scheme.weeks.find((w) => w.week === TEST_WEEK)?.sessions.flatMap((s) => s.groups).find(isTest) ?? null;

// The block as it will be trained: a repeating scheme starts over until week 8. Weeks that are a repeat say which week
// they come from.
// repeated: the weeks an exercise did again, in the order that happened, see repeatWeek() in workouts.js. Everything after such a week
// is a week later, and what no longer fits before week 9 is gone.
export function blockWeeks(scheme, repeated = []) {
  const weeks = scheme.weeks.map((w) => ({ ...w, repeats: null }));
  const last = lastBodyWeek(scheme);
  if (scheme.repeat && last > 0) {
    for (let week = last + 1; week <= BLOCK_WEEKS; week++) {
      const from = ((week - 1) % last) + 1;
      const source = scheme.weeks.find((w) => w.week === from);
      if (source) weeks.push({ ...source, week, repeats: from });
    }
  }
  return repeated.reduce((block, again) => block.flatMap((w) => {
    if (w.week < again || w.week > BLOCK_WEEKS) return [w];
    const later = w.week < BLOCK_WEEKS ? [{ ...w, week: w.week + 1, repeats: w.repeats ?? w.week }] : [];
    return w.week === again ? [w, ...later] : later;
  }), weeks).sort((a, b) => a.week - b.week);
}

// The week an exercise was added in, from a profile or a file: null if it's there from the start.
export const startWeek = (week) => (Number.isInteger(week) && week > 1 && week <= TEST_WEEK ? week : null);

// Which weeks were repeated, from a profile or a file.
export const repeatedWeeks = (list) => (Array.isArray(list) ? list.filter((w) => Number.isInteger(w) && w >= 1 && w < BLOCK_WEEKS).slice(0, 50) : []);

// Turning the test on gives week 9 a training day with one max set, next to anything already planned that week.
// Turning it off takes out the test and leaves the rest of the week.
export function setTest(scheme, on) {
  let week = scheme.weeks.find((w) => w.week === TEST_WEEK);
  if (on) {
    if (testGroup(scheme)) return;
    if (!week) scheme.weeks.push(week = { week: TEST_WEEK, sessions: [] });
    const group = { ...newGroup('test'), sets: 1, reps: { min: 1, max: 1 }, rpe: 9.5, rpeOpen: true };
    week.sessions.push({ day: (week.sessions.at(-1)?.day ?? 0) + 1, groups: [group] });
    return;
  }
  if (!week) return;
  week.sessions.forEach((s) => { s.groups = s.groups.filter((g) => !isTest(g)); });
  week.sessions = week.sessions.filter((s) => s.groups.length);
  if (!week.sessions.length) scheme.weeks = scheme.weeks.filter((w) => w !== week);
}

// Adds a week, as a copy of the one before it. Without a number: after the last one. With one: in that gap, for schemes
// that are only trained some weeks.
export function addWeek(scheme, week = lastBodyWeek(scheme) + 1) {
  const before = scheme.weeks.filter((w) => w.week < week).at(-1) || bodyWeeks(scheme)[0];
  scheme.weeks.push(before ? { ...structuredClone(before), week } : { week, sessions: [{ day: 1, groups: [newGroup('work')] }] });
  scheme.weeks.sort((a, b) => a.week - b.week);
}

export function duplicateWeek(scheme, index) {
  const copy = structuredClone(scheme.weeks[index]);
  copy.week += 1;
  if (scheme.weeks[index + 1]?.week === copy.week) bodyWeeks(scheme).slice(index + 1).forEach((w) => { w.week += 1; });
  scheme.weeks.splice(index + 1, 0, copy);
}

// The weeks after it move up, unless the scheme skips weeks on purpose: then the others stay where they are.
export function removeWeek(scheme, index) {
  const hasGaps = bodyWeeks(scheme).some((w, i) => w.week !== i + 1);
  const [gone] = scheme.weeks.splice(index, 1);
  if (!hasGaps && gone.week < TEST_WEEK) bodyWeeks(scheme).slice(index).forEach((w) => { w.week -= 1; });
}

// A new line copies what's sensible from the line before it: a back-off is lighter than its top set.
export function addGroup(session, kind) {
  const before = session.groups.at(-1);
  const group = before ? { ...structuredClone(before), kind, totalReps: null } : newGroup(kind);
  group.reps ??= { min: 8, max: 12 };
  if (kind !== 'backoff') group.percentOfTop = null;
  delete group.repsText;
  if (kind === 'top') {
    group.sets = 1;
    session.groups.unshift(group);
  } else {
    if (kind === 'backoff') {
      group.sets = 3;
      if (before?.targetKg) Object.assign(group, { targetKg: null, percentOfTop: before.percentOfTop ?? 0.85 });
      if (before?.percent) group.percent = Math.round((before.percent - 0.05) * 1000) / 1000;
    }
    session.groups.push(group);
  }
}

const LIMITS = { sets: [1, 20], reps: [1, 100], hold: [0, 600], rpe: [1, 10], percent: [1, 120], percentOfTop: [1, 120], targetKg: [0, 1000], increment: [0, 50] };

// "22,5" -> 22.5. Empty or not a number: null. Anything else is kept within what makes sense for the field.
export function parseNumber(text, field) {
  const value = parseFloat(String(text ?? '').replace(',', '.'));
  if (!Number.isFinite(value)) return null;
  const [min, max] = LIMITS[field];
  const kept = Math.min(max, Math.max(min, value));
  return field === 'sets' || field === 'reps' || field === 'hold' ? Math.round(kept) : Math.round(kept * 100) / 100;
}

// "8-12", "8–12", "12-8" or "10". null when there's no number in it.
export function parseRange(text) {
  const [a, b] = String(text ?? '').split(/[-–]/).map((t) => parseNumber(t, 'reps'));
  if (a == null && b == null) return null;
  const low = a ?? b;
  const high = b ?? a;
  return { min: Math.min(low, high), max: Math.max(low, high) };
}

export function ruleText({ increment, maxRpe, earnedBy }, method = null) {
  const kg = !increment ? null : increment.min === increment.max ? `${increment.min}` : `${increment.min}–${increment.max}`;
  const add = kg ? `Add ${kg} kg when ${earnedBy === 'topSet' ? 'the top set reaches' : 'all sets reach'} ${method === 'time' ? 'the longest hold' : 'the top of the rep range'}.` : '';
  return `${add}${maxRpe ? ` Stay at or below RPE ${maxRpe}.` : ''}`.trim();
}

// Progressions of the person's own that are meant to stay at one weight. A worked-out one is only called fixed because its notes say
// nothing about the RPE, so that doesn't count.
export const keepsWeight = (scheme) => !!scheme?.schemaVersion && ['fixed', 'maintenance'].includes(scheme.method);

// How much weight to add when it's earned, for an exercise without a step of its own.
export const defaultStep = (rules) => rules?.increment?.min || rules?.increment?.max || 1;

export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
