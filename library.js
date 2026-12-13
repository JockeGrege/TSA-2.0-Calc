// The progression library: exercises, progression schemes and the links between them, worked out from a program.
// Pure functions, no page and no Firebase, so they can be tested on their own.
//
// exercise: { id, name, category, instructions, sides: 'both' | 'each' }
// scheme:   { id, name, category, method, rules, weeks: [{ week, sessions: [{ day, groups: [group] }] }] }
//   A session is one training day. A group is a number of equal sets:
//   { kind: 'top' | 'backoff' | 'work', sets, reps: { min, max }, totalReps, hold, rpe, rpeOpen, percent }
// link:     { exerciseId, schemeId, repOverrides, planned, plannedBasis }
//   repOverrides and planned are keyed "week-session-group" (session and group counted from 0).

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

export function parseGroup(ex) {
  const parsed = parseReps(ex.reps);
  const sets = parseInt(ex.sets, 10) || null;
  const group = { kind: 'work', sets, reps: parsed?.reps ?? null, totalReps: null, hold: parsed?.hold ?? null, rpe: null, rpeOpen: false, percent: null };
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
function splitName(name) {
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
    onStack: /\bstack\b/i.test(text),
    maxRpe: num(/cap RPE (\d+(?:\.\d+)?)/i),
    increment: add ? { min: Number(add[1]), max: Number(add[2] ?? add[1]) } : null,
    earnedBy: add ? (/top set/i.test(add[3]) ? 'topSet' : 'allSets') : null,
    eachSide: /\b(left|right) arm first\b/i.test(text),
    instructions: text.replace(/^Target [\d.]+ kg( on stack \(~[\d.]+ kg real\))?\.\s*/i, '').trim()
  };
}

// ========== COLLECTING EACH EXERCISE'S WEEKS ==========
// days: (week) => [[exercise, ...], ...]. Returns name -> { name, notes, weeks }, in the order they appear.
function collectExercises(weekNumbers, days) {
  const found = new Map();
  weekNumbers.forEach((week) => days(week).forEach((exercises, dayIdx) => exercises.forEach((ex) => {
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
    item.entries.push({ key: groupKey(week, w.sessions.indexOf(session), session.groups.length - 1), ex, note: parseNote(ex.note) });
  })));
  for (const item of found.values()) item.weeks.forEach((w) => w.sessions.forEach(markTopSet));
  return found;
}

// A single set followed by more sets on the same day is a top set with back-offs (how the original program does it).
// Two singles ("2 x 1 @ RPE 8") count as well.
function markTopSet({ groups }) {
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
    [g.kind, g.sets, withReps ? g.reps : null, withReps ? g.repsText : null, g.totalReps, g.hold, g.rpe, g.rpeOpen, g.percent]))]));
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
      links.push({ exerciseId, schemeId: same.id, repOverrides: {}, planned: {}, plannedBasis: null });
      continue;
    }
    const id = `tsa-scheme-${slug(name)}`;
    schemes.push({ id, name: `TSA ${name}`, category: ORIGINAL, method: methodOf(weeks), rules: null, weeks });
    links.push({ exerciseId, schemeId: id, repOverrides: {}, planned: {}, plannedBasis: null });
  }
  return { exercises, schemes, links };
}

// ========== A PROFILE'S OWN EXERCISES ==========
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
    const planned = {};
    entries.forEach(({ key, note }) => { if (note.target != null) planned[key] = note.target; });
    const link = {
      exerciseId, schemeId: null, repOverrides: {}, planned,
      // A weight read off a machine isn't the real weight until that machine has been measured.
      plannedBasis: !Object.keys(planned).length ? null : entries.some((e) => e.note.onStack) ? 'displayed' : 'unknown'
    };
    links.push(link);

    const originalMatch = findOriginalScheme(original, known, weeks);
    if (originalMatch) { link.schemeId = originalMatch.id; continue; }

    const same = schemes.find((s) => signature(s.weeks) === signature(weeks));
    if (same) { link.schemeId = same.id; continue; }

    const similar = isArmwrestling(name) && schemes.find((s) => s.category === 'armwrestling'
      && signature(s.weeks, { withReps: false }) === signature(weeks, { withReps: false }));
    if (similar) {
      link.schemeId = similar.id;
      link.repOverrides = differentReps(similar.weeks, weeks);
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

// A group as a person would write it: "3×6-8 + 10 s hold @ RPE 8".
export function describeGroup(g, reps = g.reps) {
  const range = reps ? (reps.min === reps.max ? `${reps.min}` : `${reps.min}-${reps.max}`) : g.repsText || '';
  let text = g.totalReps ? `${g.totalReps} reps in total` : `${g.sets ?? '?'}×${range}`;
  if (g.hold) text += ` + ${g.hold} s hold`;
  if (g.percent != null) text += ` @ ${Math.round(g.percent * 1000) / 10}%`;
  if (g.rpe != null) text += ` @ RPE ${g.rpe}${g.rpeOpen ? '+' : ''}`;
  return text;
}
