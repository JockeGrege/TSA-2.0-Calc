import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { nameInList, addGroup, addWeek, analyzeProfile, applyChoices, blockWeeks, choiceFor, copyScheme, describeGroup, duplicateWeek, newScheme, originalLibrary, parseGroup, parseNote, parseNumber, parseRange, parseReps, removeWeek, setTest, testGroup } from '../library.js';

const PROGRAM = JSON.parse(readFileSync(new URL('../program_data.json', import.meta.url), 'utf8'));
const RULE = 'Add 1-2.5 kg when all sets hit top of range; cap RPE 8.5.';

// A block built like a real hybrid program: the original lifts plus armwrestling exercises, weeks 1-8.
const line = (name, sets, reps, rpe, note = '') => ({ name, sets: String(sets), reps, intensity: `RPE ${rpe}`, type: 'rpe', rpe, percent: null, lift: null, trackedId: null, note });
const RPES = [7, 7.5, 8, 8, 6, 8, 8, 8];
const HOLDS = [10, 10, 10, 10, 0, 10, 12, 15];
function armwrestlingBlock() {
  const customExercises = {};
  for (let w = 1; w <= 8; w++) {
    const rpe = RPES[w - 1];
    const deload = w === 5;
    const early = w < 5;
    const kept = (day, names) => PROGRAM[w].days[day].exercises.filter((e) => names.includes(e.name));
    const held = (name, kg, note = '') => (deload
      ? line(name, 2, '6 (no hold)', rpe, `Target ${kg} kg. ${note}${RULE}`)
      : line(name, 3, `${early ? '6-8' : '4-6'} + ${HOLDS[w - 1]}s hold`, rpe, `Target ${kg} kg. ${note}${RULE}`));
    const twoSets = (name, first, later) => line(name, deload ? 1 : 2, deload ? '8' : early ? first : later, rpe, `Target ${10 + w} kg. Left arm first. ${RULE}`);

    const day1 = kept(0, ['Competition Squat', 'Bench Press']);
    if (deload) day1.push(line('AW Wrist Curl', 2, '8', 6));
    else if (w % 2) day1.push(line('AW Wrist Curl - top set', 1, '5-6', 8, 'Target 20 kg on stack (~12.5 kg real). Add 1-2.5 kg when the top set hits the top of the rep range.'), line('AW Wrist Curl - back-off', 2, '8-10', 8));
    else day1.push(line('Low Cupping', 2, w > 5 ? '5-8 + 10s hold' : '8-12', w > 5 ? 8 : 7));
    day1.push(held('AW Supination', 10 + w / 2));
    customExercises[`${w}-0`] = day1;
    customExercises[`${w}-1`] = [...kept(1, ['Deadlift', 'Bench Press']), held('AW Back Pressure', 12.5, 'Load = machine stack kg. '), twoSets('AW Pronation', '8-10', '4-6')];
    customExercises[`${w}-2`] = [...kept(2, ['Competition Squat']), line('AW EZ Curl', early ? 3 : 2, deload ? '6' : early ? '5-7' : '4-6', deload ? 6 : early ? 7 : 8, RULE), twoSets('AW Rising', '8-12', '5-8')];
    customExercises[`${w}-3`] = kept(3, ['Bench Press']).concat(PROGRAM[w].days[3].exercises.filter((e) => e.name.includes('Lat Pulldown')).map((e) => ({ ...e, name: 'Fat Grip Lat Pulldown' })));
  }
  return { customExercises };
}

test('every line of the original program is understood', () => {
  Object.values(PROGRAM).forEach((w) => w.days.forEach((d) => d.exercises.forEach((ex) => {
    const g = parseGroup(ex);
    assert.equal(g.repsText, undefined, ex.reps);
    assert.ok(g.sets || g.totalReps, ex.name);
    if (ex.type === 'percentage') assert.equal(g.percent, ex.percent);
    if (ex.type === 'rpe') assert.equal(g.rpe, ex.rpe);
  })));
});

test('reps, holds and notes are read as a person means them', () => {
  assert.deepEqual(parseReps('6-8 + 10s hold'), { reps: { min: 6, max: 8 }, hold: 10 });
  assert.deepEqual(parseReps('6 (no hold)'), { reps: { min: 6, max: 6 }, hold: null });
  assert.equal(parseReps('as many as possible'), null);
  assert.equal(parseGroup({ sets: '3', reps: 'as many as possible', type: 'other' }).repsText, 'as many as possible');

  const note = parseNote(`Target 42.5 kg. Elbow at 90. ${RULE}`);
  assert.equal(note.target, 42.5);
  assert.equal(note.maxRpe, 8.5);
  assert.deepEqual(note.increment, { min: 1, max: 2.5 });
  assert.equal(note.earnedBy, 'allSets');
  assert.equal(note.onStack, false);
  assert.equal(note.instructions, `Elbow at 90. ${RULE}`);
});

test('the original library has one scheme per lift, with its top sets, back-offs and test week', () => {
  const { exercises, schemes, links } = originalLibrary(PROGRAM);
  assert.equal(new Set(exercises.map((e) => e.id)).size, exercises.length);
  assert.equal(links.length, exercises.length);
  const squat = schemes.find((s) => s.id === 'tsa-scheme-competition-squat');
  assert.equal(squat.method, 'percentage');
  assert.equal(squat.weeks.length, 9);
  assert.deepEqual(squat.weeks[0].sessions.map((s) => s.groups.map((g) => `${g.kind} ${describeGroup(g)}`)),
    [['top 1×3 @ 80%', 'backoff 3×8 @ 69%'], ['work 6×4 @ 73%']]);
  assert.equal(describeGroup(squat.weeks[8].sessions[1].groups[0]), '1×1 @ RPE 9.5+');
});

test('armwrestling exercises are grouped by their actual progression', () => {
  const { exercises, schemes, links } = analyzeProfile(armwrestlingBlock(), PROGRAM);
  const using = (schemeName) => {
    const { id } = schemes.find((s) => s.name === schemeName);
    return links.filter((l) => l.schemeId === id).map((l) => exercises.find((e) => e.id === l.exerciseId).name).sort();
  };
  assert.deepEqual(schemes.map((s) => s.name).sort(), ['Armwrestling-Cupping', 'Armwrestling-Heavy-Curl', 'Armwrestling-Reps-And-Hold', 'Armwrestling-Top-Set-Back-Off', 'Armwrestling-Two-Sets']);
  assert.deepEqual(using('Armwrestling-Reps-And-Hold'), ['AW Back Pressure', 'AW Supination']);
  assert.deepEqual(using('Armwrestling-Two-Sets'), ['AW Pronation', 'AW Rising']);
  assert.deepEqual(using('Armwrestling-Top-Set-Back-Off'), ['AW Wrist Curl']);

  const holds = schemes.find((s) => s.name === 'Armwrestling-Reps-And-Hold');
  assert.equal(holds.method, 'double');
  assert.deepEqual(holds.rules, { increment: { min: 1, max: 2.5 }, maxRpe: 8.5, earnedBy: 'allSets' });
  // What a note leaves out gets the usual rule: no maximum RPE for the wrist curl, nothing at all for cupping.
  assert.deepEqual(schemes.find((s) => s.name === 'Armwrestling-Top-Set-Back-Off').rules, { increment: { min: 1, max: 2.5 }, maxRpe: 8.5, earnedBy: 'topSet' });
  const cupping = schemes.find((s) => s.name === 'Armwrestling-Cupping');
  assert.deepEqual([cupping.method, cupping.rules], ['double', holds.rules]);
});

test('each exercise keeps its own rep ranges and left/right setting', () => {
  const { exercises, links } = analyzeProfile(armwrestlingBlock(), PROGRAM);
  const link = (id) => links.find((l) => l.exerciseId === id);
  assert.deepEqual(link('ex-aw-rising').overrides['1-0-0'].reps, { min: 8, max: 12 });
  assert.equal(link('ex-aw-rising').overrides['5-0-0'], undefined); // the same in both
  assert.deepEqual(link('ex-aw-pronation').overrides, {});
  assert.equal(exercises.find((e) => e.id === 'ex-aw-rising').sides, 'each');
  assert.equal(exercises.find((e) => e.id === 'ex-aw-ez-curl').sides, 'both');
});

test('unchanged original lifts, and other exercises with the same progression, use the original schemes', () => {
  const { exercises, links } = analyzeProfile(armwrestlingBlock(), PROGRAM);
  const scheme = (id) => links.find((l) => l.exerciseId === id).schemeId;
  assert.equal(scheme('tsa-ex-competition-squat'), 'tsa-scheme-competition-squat');
  assert.equal(scheme('tsa-ex-deadlift'), 'tsa-scheme-deadlift');
  assert.equal(scheme('ex-fat-grip-lat-pulldown'), 'tsa-scheme-neutral-underhand-lat-pulldown');
  assert.ok(!exercises.some((e) => e.id.startsWith('tsa-')));

  const untouched = analyzeProfile({ customExercises: {} }, PROGRAM);
  assert.deepEqual([untouched.exercises, untouched.schemes], [[], []]);
  assert.ok(untouched.links.every((l) => l.schemeId.startsWith('tsa-scheme-')));
});

test('a changed original lift gets a scheme of its own, and the original stays as it was', () => {
  const day = structuredClone(PROGRAM[1].days[1].exercises);
  day.find((e) => e.name === 'Deadlift').sets = '3';
  const { schemes, links } = analyzeProfile({ customExercises: { '1-1': day } }, PROGRAM);
  assert.deepEqual(schemes.map((s) => s.name), ['Deadlift']);
  assert.equal(links.find((l) => l.exerciseId === 'tsa-ex-deadlift').schemeId, 'scheme-deadlift');
  assert.equal(originalLibrary(PROGRAM).schemes.find((s) => s.id === 'tsa-scheme-deadlift').weeks[0].sessions[0].groups[0].sets, 4);
});

test('analysing twice gives the same result and leaves the profile alone', () => {
  const profile = armwrestlingBlock();
  const before = structuredClone(profile);
  assert.deepEqual(analyzeProfile(profile, PROGRAM), analyzeProfile(profile, PROGRAM));
  assert.deepEqual(profile, before);
});

// ---------- Own schemes ----------
const shape = (scheme) => blockWeeks(scheme).map((w) => w.repeats ?? `w${w.week}`);

test('a copy of an original can be edited without touching the original', () => {
  const original = originalLibrary(PROGRAM).schemes.find((s) => s.id === 'tsa-scheme-deadlift');
  const copy = copyScheme(original, 'mine', 'Deadlift, my way');
  copy.weeks[0].sessions[0].groups[0].sets = 99;
  assert.equal(original.weeks[0].sessions[0].groups[0].sets, 4);
  assert.equal(copy.locked, false);
  assert.equal(copy.category, 'accessory');
  assert.equal(copy.weeks.length, 9);
});

test('a short scheme repeats until week 8, and the test takes week 9', () => {
  const scheme = newScheme('s', 'Short');
  addWeek(scheme);
  addWeek(scheme);
  assert.deepEqual(shape(scheme), ['w1', 'w2', 'w3', 1, 2, 3, 1, 2]);
  setTest(scheme, true);
  assert.deepEqual(shape(scheme), ['w1', 'w2', 'w3', 1, 2, 3, 1, 2, 'w9']);
  assert.equal(describeGroup(testGroup(scheme)), '1×1 @ RPE 9.5+');
  scheme.repeat = false;
  assert.deepEqual(shape(scheme), ['w1', 'w2', 'w3', 'w9']);
  addWeek(scheme);
  duplicateWeek(scheme, 0);
  removeWeek(scheme, 1);
  assert.deepEqual(shape(scheme), ['w1', 'w2', 'w3', 'w4', 'w9']); // the test stays in week 9
  setTest(scheme, false);
  assert.deepEqual(shape(scheme), ['w1', 'w2', 'w3', 'w4']);
});

test('the original max tests in week 9 are recognised, also in a copy', () => {
  const { schemes } = originalLibrary(PROGRAM);
  assert.deepEqual(schemes.filter(testGroup).map((s) => s.name), ['TSA Competition Squat', 'TSA Bench Press', 'TSA Deadlift']);
  const copy = copyScheme(schemes[0], 'mine', 'Squat');
  assert.ok(testGroup(copy));
  setTest(copy, false);
  assert.equal(copy.weeks.at(-1).week, 9); // day 1 of that week, 5×2 at 80%, stays
  assert.equal(copy.weeks.at(-1).sessions.length, 1);
});

test('a profile can connect an exercise to another scheme, and losing that scheme falls back to the program', () => {
  const found = analyzeProfile(armwrestlingBlock(), PROGRAM);
  const mine = newScheme('mine', 'Squat, double progression');
  const stored = { 'tsa-ex-competition-squat': { schemeId: 'mine' } };
  const squat = (result) => result.links.find((l) => l.exerciseId === 'tsa-ex-competition-squat').schemeId;
  assert.equal(squat(applyChoices(found, stored, [mine])), 'mine');
  assert.equal(squat(applyChoices(found, stored, [])), 'tsa-scheme-competition-squat');
  assert.equal(squat(applyChoices(found, null, [mine])), 'tsa-scheme-competition-squat');
});

test('after editing a worked-out scheme, an exercise keeps its own rep ranges until the scheme gets other ones', () => {
  const found = analyzeProfile(armwrestlingBlock(), PROGRAM);
  const from = found.links.find((l) => l.exerciseId === 'ex-aw-rising').schemeId;
  const edited = { ...copyScheme(found.schemes.find((s) => s.id === from), 'mine', 'Two sets'), from };
  edited.weeks[1].sessions[0].groups[0].sets = 4;
  edited.weeks[2].sessions[0].groups[0].reps = { min: 5, max: 5 };
  const choice = choiceFor(found.links.find((l) => l.exerciseId === 'ex-aw-rising'), found.schemes.find((s) => s.id === from), 'mine');
  const stored = { 'ex-aw-rising': choice, 'ex-aw-pronation': { schemeId: 'mine' } };
  const { links, schemes } = applyChoices(found, stored, [edited]);
  const rising = links.find((l) => l.exerciseId === 'ex-aw-rising');
  assert.deepEqual(rising.overrides['1-0-0'].reps, { min: 8, max: 12 });
  assert.deepEqual(rising.overrides['2-0-0'].reps, { min: 8, max: 12 });
  assert.equal(rising.overrides['3-0-0'], undefined);
  assert.ok(!schemes.some((s) => s.id === from)); // replaced by the edited one
});

test('weeks can be added, duplicated and removed, and keep counting correctly', () => {
  const scheme = newScheme('s', 'Weeks');
  addWeek(scheme);
  scheme.weeks[0].sessions[0].groups[0].sets = 5;
  duplicateWeek(scheme, 0);
  assert.deepEqual(scheme.weeks.map((w) => [w.week, w.sessions[0].groups[0].sets]), [[1, 5], [2, 5], [3, 3]]);
  scheme.weeks[1].sessions[0].groups[0].sets = 4;
  assert.equal(scheme.weeks[0].sessions[0].groups[0].sets, 5);
  removeWeek(scheme, 0);
  assert.deepEqual(scheme.weeks.map((w) => [w.week, w.sessions[0].groups[0].sets]), [[1, 4], [2, 3]]);
});

test('a scheme trained every other week keeps its weeks when one is removed, and gaps can be filled', () => {
  const scheme = newScheme('s', 'Odd weeks');
  addWeek(scheme, 3);
  addWeek(scheme, 5);
  assert.deepEqual(scheme.weeks.map((w) => w.week), [1, 3, 5]);
  removeWeek(scheme, 1);
  assert.deepEqual(scheme.weeks.map((w) => w.week), [1, 5]);
  addWeek(scheme, 2);
  assert.deepEqual(scheme.weeks.map((w) => w.week), [1, 2, 5]);
});

test('a top set goes first, and a back-off starts lighter than the top set', () => {
  const session = { day: 1, groups: [] };
  addGroup(session, 'work');
  session.groups[0].targetKg = 40;
  session.groups[0].percent = 0.75;
  addGroup(session, 'top');
  session.groups.splice(1, 1);
  addGroup(session, 'backoff');
  assert.deepEqual(session.groups.map((g) => [g.kind, g.sets, g.targetKg, g.percentOfTop, g.percent]), [['top', 1, 40, null, 0.75], ['backoff', 3, null, 0.85, 0.7]]);
});

test('numbers can be typed with a comma, and stay within reason', () => {
  assert.equal(parseNumber('22,5', 'targetKg'), 22.5);
  assert.equal(parseNumber('', 'rpe'), null);
  assert.equal(parseNumber('12', 'rpe'), 10);
  assert.deepEqual(parseRange('12-8'), { min: 8, max: 12 });
  assert.deepEqual(parseRange('10'), { min: 10, max: 10 });
  assert.equal(parseRange('abc'), null);
});

test('a worked-out progression is told apart from a saved one with the same name', () => {
  const saved = { id: 'uuid', name: 'Top Set' };
  const worked = { id: 'scheme-top-set', name: 'Top Set' };
  assert.equal(nameInList(worked, [saved]), 'Top Set (from these workouts)');
  assert.equal(nameInList(saved, [saved]), 'Top Set');
  assert.equal(nameInList(worked, []), 'Top Set');
  assert.equal(nameInList(worked, [{ ...saved, archived: true }]), 'Top Set'); // not in the list
});
