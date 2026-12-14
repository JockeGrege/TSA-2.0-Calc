// Adding an exercise together with its progression.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { newScheme, resolveProfile } from '../library.js';
import { addHtml, addWithProgression, planWorkouts, undoAdd } from '../workouts.js';

const PROGRAM = JSON.parse(readFileSync(new URL('../program_data.json', import.meta.url), 'utf8'));
const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);
const plain = (x) => JSON.parse(JSON.stringify(x));
const NAME = 'AW Cupping';
const profile = { customExercises: {}, logs: { '2-1-0': { repsDone: '5' } }, links: {} };
const add = (schemes, more = {}, from = profile) => addWithProgression(from, PROGRAM, schemes, { week: 1, dayIdx: 1, line: { name: NAME, note: '', trackedId: null }, schemeId: 'own', ...more });
const linesOf = (data, at) => (data.customExercises[at] || []).filter((l) => l.name.startsWith(NAME));

const single = () => ({ ...newScheme('own', 'Mine') });
function topAndBackoff() {
  const s = newScheme('own', 'Mine');
  const [g] = s.weeks[0].sessions[0].groups;
  s.weeks[0].sessions[0] = { day: 1, note: 'Strap high.', groups: [{ ...g, kind: 'top', sets: 1, reps: { min: 5, max: 6 } }, { ...g, kind: 'backoff', sets: 2, percentOfTop: 0.85 }] };
  return s;
}

test('every week the progression has, on the chosen day, after what is there', () => {
  const scheme = single();
  const plan = add([scheme]);
  same(plan.changes.map((c) => [c.week, c.day, c.before]), [1, 2, 3, 4, 5, 6, 7, 8].map((w) => [w, 2, null]));
  const after = { ...profile, ...plan.data };
  const day = PROGRAM[3].days[1].exercises;
  same(after.customExercises['3-1'].slice(0, -1), plain(day));
  same([after.customExercises['3-1'].at(-1)].map((l) => [l.name, l.sets, l.reps, l.rpe, l.lift]), [[NAME, '3', '8-12', 8, null]]);
  same(planWorkouts(after, PROGRAM, resolveProfile(after, PROGRAM, [scheme])).changes, []);
  same(undoAdd(after, plan.undo), plain({ customExercises: {}, logs: profile.logs, links: {} }));
});

test('a top set and back-offs: two inputs, said beforehand, with the note in every week', () => {
  const scheme = topAndBackoff();
  const plan = add([scheme]);
  const after = { ...profile, ...plan.data };
  for (const w of [1, 2, 8]) same(linesOf(after, `${w}-1`).map((l) => [l.name, l.sets, l.percentOfTop ?? null, l.note]), [[`${NAME} - top set`, '1', null, 'Strap high.'], [`${NAME} - back-off`, '2', 0.85, 'Strap high.']]);
  assert.match(addHtml(plan, []), /This will create two inputs on a day: top set and back-offs\./);
  assert.match(addHtml(plan, []), /Week 1, day 2.*top set: <b>1×5-6 @ RPE 8<\/b> added/);
  const own = add([scheme], { line: { name: NAME, note: 'My note', trackedId: 't' } });
  same(linesOf(own.data, '5-1').map((l) => [l.note, l.trackedId]), [['My note', 't'], ['My note', 't']]);
  same(planWorkouts(after, PROGRAM, resolveProfile(after, PROGRAM, [scheme])).changes, []);
});

test('added in week 4: not in the weeks before, also not by Update workouts later', () => {
  const scheme = single();
  const plan = add([scheme], { week: 4, dayIdx: 2 });
  same(plan.changes.map((c) => c.week), [4, 5, 6, 7, 8]);
  const after = { ...profile, ...plan.data };
  assert.equal(after.links['ex-aw-cupping'].from, 4);
  same(planWorkouts(after, PROGRAM, resolveProfile(after, PROGRAM, [scheme])).changes, []);
});

test('a max test in week 9 comes along, and a progression that skips the week it is added in', () => {
  const scheme = single();
  scheme.repeat = false;
  const week = scheme.weeks[0];
  scheme.weeks = [2, 4, 9].map((w) => ({ ...structuredClone(week), week: w }));
  const plan = add([scheme], { dayIdx: 3 });
  same(plan.changes.map((c) => [c.week, c.day]), [[2, 4], [4, 4], [9, 4 - 3]]);
  assert.equal(linesOf(plan.data, '1-3').length, 0);
});

test('an exercise that is already there is named', () => {
  const taken = { ...profile, ...add([single()]).data };
  assert.match(add([single()], { line: { name: 'aw cupping ' } }, taken).error, /^AW Cupping is already in this profile/);
  assert.match(add([single()], { line: { name: 'Bench Press' } }).error, /^Bench Press is already/);
});
