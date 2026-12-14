// Doing a week again for one exercise.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { blockWeeks, newScheme, resolveProfile } from '../library.js';
import { planWorkouts, repeatHtml, repeatWeek, undoRepeat } from '../workouts.js';

const PROGRAM = JSON.parse(readFileSync(new URL('../program_data.json', import.meta.url), 'utf8'));
const line = (name, reps, more = {}) => ({ name, sets: '3', reps, intensity: 'RPE 7', type: 'rpe', rpe: 7, percent: null, lift: null, trackedId: null, note: '', ...more });
const NAME = 'AW Belt Supination Curl';
const ID = 'ex-aw-belt-supination-curl';
// The owner's own block: the targets are in the notes, and week 5 is light.
const KG = [25, 26.3, 27.5, 28.8, 25, 30, 31.3, 32.5];
const profileOf = (make, more = {}) => ({
  customExercises: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`${i + 1}-0`, [line('Face Pulls', '12'), ...(i < 8 ? [make(i)].flat() : [line(NAME, '1')]), line('Crunches', '20')]])),
  logs: {}, links: {}, ...more
});
const belt = (i) => line(NAME, i === 4 ? '6 (no hold)' : '6-8 + 10s hold', { note: `Target ${KG[i]} kg. Elbow fixed.` });
const weeks = (profile, pick = (l) => Number(l.note.match(/[\d.]+/))) => Array.from({ length: 8 }, (_, i) => profile.customExercises[`${i + 1}-0`].filter((l) => l.name.startsWith(NAME)).map(pick)).flat();
const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);

test('week 3 again: the weeks after it move up with their notes, the light week too, and week 9 stays', () => {
  const profile = profileOf(belt, { logs: { '3-0-1': { repsDone: '5' }, '4-0-2': { repsDone: '20' } } });
  const plan = repeatWeek(profile, PROGRAM, [], [3, 0, 1]);
  const after = { ...profile, ...plan.data };
  same(weeks(after), [25, 26.3, 27.5, 27.5, 28.8, 25, 30, 31.3]);
  assert.equal(after.customExercises['9-0'][1].reps, '1');
  same(after.logs, profile.logs); // another exercise's log on the same day
  same(after.customExercises['4-0'].map((l) => l.name), ['Face Pulls', NAME, 'Crunches']);
  assert.equal(plan.data.links, undefined); // it follows its own workouts
  const html = repeatHtml(plan, 3, resolveProfile(profile, PROGRAM, []).exercises);
  assert.match(html, /Week 4, day 1.*28\.8 kg<\/s> → <b>.*27\.5 kg/);
  assert.match(html, /Week 8's plan drops out: .*32\.5 kg/);
  same({ ...after, ...undoRepeat(after, plan.undo) }, JSON.parse(JSON.stringify(profile)));
});

test('a later week with something filled in stops it; week 8, squat and the originals cannot', () => {
  const profile = profileOf(belt, { logs: { '5-0-1': { weightUsed: '25' } } });
  same(repeatWeek(profile, PROGRAM, [], [3, 0, 1]), { exercise: NAME, logged: 5 });
  assert.equal(repeatWeek(profile, PROGRAM, [], [8, 0, 1]), null);
  assert.equal(repeatWeek({ customExercises: {}, logs: {} }, PROGRAM, [], [1, 0, 0]), null);
});

test('weeks that are all the same: nothing to repeat', () => {
  const plan = repeatWeek(profileOf(() => line(NAME, '8-10')), PROGRAM, [], [2, 0, 1]);
  same(plan.changes, []);
  assert.match(repeatHtml(plan, 2, []), /nothing to repeat/);
});

test('undo leaves everything alone once one of those days was changed or logged', () => {
  const profile = profileOf(belt);
  const plan = repeatWeek(profile, PROGRAM, [], [3, 0, 1]);
  const after = { ...profile, ...plan.data };
  assert.equal(undoRepeat({ ...after, logs: { '4-0-1': { repsDone: '8' } } }, plan.undo), null);
  assert.equal(undoRepeat({ ...after, customExercises: { ...after.customExercises, '6-0': [] } }, plan.undo), null);
});

test('with an own progression Update workouts does not put it back, and twice works too', () => {
  const scheme = newScheme('own', 'Mine');
  const [group] = scheme.weeks[0].sessions[0].groups;
  scheme.weeks = [10, 12, 14, 16].map((reps, i) => ({ week: i + 1, sessions: [{ day: 1, groups: [{ ...group, reps: { min: reps, max: reps } }] }] }));
  let profile = profileOf(() => line(NAME, '5'), { links: { [ID]: { schemeId: 'own', own: { '4-0-0': { targetKg: { base: null, own: 30 } } } } }, earning: { [NAME]: { on: true, step: 1, raised: { '4-0-0': { kg: 30, before: null }, '2-0-0': { kg: 20, before: null } } } } });
  const update = () => planWorkouts(profile, PROGRAM, resolveProfile(profile, PROGRAM, [scheme]));
  profile = { ...profile, ...update().data };
  const reps = () => weeks(profile, (l) => Number(l.reps));
  same(reps(), [10, 12, 14, 16, 10, 12, 14, 16]);
  const first = repeatWeek(profile, PROGRAM, [scheme], [3, 0, 1]);
  const before = profile;
  profile = { ...profile, ...first.data };
  same(reps(), [10, 12, 14, 14, 16, 10, 12, 14]);
  same(update().changes, []);
  same(profile.links[ID].repeated, [3]);
  same(Object.keys(profile.links[ID].own), ['5-0-0']); // its own target moves along
  same(profile.earning[NAME].raised, { '2-0-0': { kg: 20, before: null }, '5-0-0': { kg: 30, before: null } });
  same({ ...profile, ...undoRepeat(profile, first.undo) }, JSON.parse(JSON.stringify(before)));
  profile = { ...profile, ...repeatWeek(profile, PROGRAM, [scheme], [4, 0, 1]).data };
  same(reps(), [10, 12, 14, 14, 14, 16, 10, 12]);
  same(update().changes, []);
  same(blockWeeks(scheme, [3, 4]).map((w) => w.repeats ?? w.week), [1, 2, 3, 3, 3, 4, 1, 2]);
});

test('a top set and its back-offs move together, also when a week has other lines', () => {
  const both = (i) => [line(`${NAME} - top set`, '5', { sets: '1', targetKg: 20 + i }), ...(i === 4 ? [] : [line(`${NAME} - back-off`, '8', { percentOfTop: 0.85 })])];
  const profile = profileOf(both);
  const plan = repeatWeek(profile, PROGRAM, [], [3, 0, 1]);
  const after = { ...profile, ...plan.data };
  same(weeks(after, (l) => l.targetKg ?? 'b'), [20, 'b', 21, 'b', 22, 'b', 22, 'b', 23, 'b', 24, 25, 'b', 26, 'b']);
  same(after.customExercises['6-0'].map((l) => l.name), ['Face Pulls', `${NAME} - top set`, 'Crunches']);
  same({ ...after, ...undoRepeat(after, plan.undo) }, JSON.parse(JSON.stringify(profile)));
});
