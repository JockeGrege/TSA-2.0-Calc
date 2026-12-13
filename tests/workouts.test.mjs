import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildGraph } from '../board.js';
import { analyzeProfile, choiceFor, copyScheme, newScheme } from '../library.js';
import { changeProgression, connectExercises, describeLine, keepOwn, planWorkouts, progressionOf, renameExercise, resolveProfile, setTarget, undoWorkouts } from '../workouts.js';

const PROGRAM = JSON.parse(readFileSync(new URL('../program_data.json', import.meta.url), 'utf8'));
const line = (name, sets, reps, rpe, note = '') => ({ name, sets: String(sets), reps, intensity: `RPE ${rpe}`, type: 'rpe', rpe, percent: null, lift: null, trackedId: null, note });
const CURL = 'AW Wrist Curl';
const ID = 'ex-aw-wrist-curl';

// Wrist curls every other week, with a top set and back-offs but not in the deload, then another exercise on the same day.
function block() {
  const customExercises = {};
  for (let w = 1; w <= 9; w++) {
    const day = [line('Bench', 3, '5', 8)];
    if (w === 5) day.push(line(CURL, 2, '8', 6));
    else if (w % 2 && w < 9) day.push(line(`${CURL} - top set`, 1, '5-6', 8, 'Target 45 kg on stack.'), line(`${CURL} - back-off`, 2, '8-10', 8));
    day.push(line('AW Rising', 3, '8', 8));
    PROGRAM[w].days.forEach((_, i) => { customExercises[`${w}-${i}`] = i ? [] : day; });
  }
  return { customExercises, logs: { '1-0-3': { weightUsed: '20' } } };
}

// The wrist curl's progression, edited.
function edited(profile, edit) {
  const found = analyzeProfile(profile, PROGRAM);
  const link = found.links.find((l) => l.exerciseId === ID);
  const source = found.schemes.find((s) => s.id === link.schemeId);
  const mine = { ...copyScheme(source, 'mine', 'Mine'), from: source.id };
  edit(mine);
  const linked = { ...profile, links: { [ID]: choiceFor(link, source, 'mine') } };
  return { profile: linked, ownSchemes: [mine], plan: (p = linked) => planWorkouts(p, PROGRAM, buildGraph(p, PROGRAM, { ownSchemes: [mine] })) };
}
const names = (day) => day.map((l) => l.name);
const same = (a, b) => assert.deepEqual(a, b);

test('a progression that was not changed leaves every workout alone', () => {
  const { plan } = edited(block(), () => {});
  const { changes, kept, undo } = plan();
  same([changes, kept, undo], [[], [], {}]);
});

test('changed reps and RPE reach the card, and only that card', () => {
  const { profile, plan } = edited(block(), (s) => {
    const [top] = s.weeks[0].sessions[0].groups;
    Object.assign(top, { reps: { min: 4, max: 6 }, rpe: 8.5 });
  });
  const { changes, data } = plan();
  same(changes.map((c) => [c.week, c.day, c.name, describeLine(c.before), describeLine(c.after)]), [[1, 1, `${CURL} - top set`, '1×5-6 @ RPE 8', '1×4-6 @ RPE 8.5']]);
  same(data.customExercises['1-0'][1], { ...profile.customExercises['1-0'][1], reps: '4-6', rpe: 8.5, intensity: 'RPE 8.5' });
  same(data.customExercises['3-0'], profile.customExercises['3-0']);
  same(data.logs, profile.logs);
  same(plan({ ...profile, ...data }).changes, []); // nothing left to do
});

test('taking the top set out keeps the back-off line, and other exercises keep their logs', () => {
  const { profile, plan } = edited(block(), (s) => { s.weeks[0].sessions[0].groups.shift(); });
  const { data, undo } = plan();
  same(names(data.customExercises['1-0']), ['Bench', `${CURL} - back-off`, 'AW Rising']);
  same(data.logs, { '1-0-2': { weightUsed: '20' } });
  const back = undoWorkouts({ ...profile, ...data }, undo);
  same([back.data.customExercises, back.data.logs, back.left], [profile.customExercises, profile.logs, 0]);
});

test('added sets get a card after the ones before them, and an added week is put on the usual day', () => {
  const { profile, plan } = edited(block(), (s) => {
    const { groups } = s.weeks[0].sessions[0];
    groups.push({ ...groups[1], kind: 'work', sets: 1, reps: { min: 15, max: 15 }, hold: 10 });
    s.weeks.splice(1, 0, { week: 2, sessions: structuredClone(s.weeks[0].sessions) });
  });
  const { data } = plan();
  same(names(data.customExercises['1-0']), ['Bench', `${CURL} - top set`, `${CURL} - back-off`, CURL, 'AW Rising']);
  assert.equal(data.customExercises['1-0'][3].reps, '15 + 10s hold');
  same(data.logs, { '1-0-4': { weightUsed: '20' } });
  same(names(data.customExercises['2-0']), ['Bench', 'AW Rising', `${CURL} - top set`, `${CURL} - back-off`, CURL]);
  same(plan({ ...profile, ...data }).changes, []);
});

test('lines with a log stay as they were, also when the progression no longer has them', () => {
  const start = block();
  start.logs = { '1-0-1': { weightUsed: '43.25', repsDone: '6', rpe: '8' }, '3-0-1': { weightUsed: '', repsDone: '' } };
  const { profile, plan } = edited(start, (s) => {
    s.weeks[0].sessions[0].groups.shift();
    s.weeks[1].sessions[0].groups[0].rpe = 9;
  });
  const { changes, kept, data } = plan();
  same(kept.map((c) => [c.week, c.name, c.after]), [[1, `${CURL} - top set`, null]]);
  same(changes.map((c) => c.week), [3]); // an emptied log is no log
  same(data.customExercises['1-0'], profile.customExercises['1-0']);
});

test('the rest of a lift follows when it is connected to another progression, and comes back with the original', () => {
  const links = { 'tsa-ex-competition-squat': { schemeId: 'dp' } };
  const ownSchemes = [{ ...newScheme('dp', 'Double'), repeat: true }];
  const plan = (p) => planWorkouts(p, PROGRAM, buildGraph(p, PROGRAM, { ownSchemes }));
  const first = plan({ links });
  const squats = first.data.customExercises['1-0'].filter((l) => l.name === 'Competition Squat');
  same(squats.map(describeLine), ['3×8-12 @ RPE 8']);
  assert.equal(squats[0].lift, 'squat'); // percentages can still be worked out
  assert.ok(!first.data.customExercises['1-2'].some((l) => /Squat/.test(l.name) && l.lift));
  assert.ok(first.changes.every((c) => /Squat/.test((c.after || c.before).name)));
  const second = plan({ ...first.data, links: { 'tsa-ex-competition-squat': { schemeId: 'tsa-scheme-competition-squat' } } });
  const sets = (customExercises) => Object.entries(PROGRAM).flatMap(([w, x]) => x.days.map((d, i) => (customExercises[`${w}-${i}`] || d.exercises).filter((l) => l.lift === 'squat').map(describeLine)));
  same(sets(second.data.customExercises), sets({}));
});

test('two exercises on the same day can both change', () => {
  const { profile, ownSchemes } = edited(block(), (s) => { s.weeks[0].sessions[0].groups.shift(); });
  const other = newScheme('other', 'Other');
  const linked = { ...profile, links: { ...profile.links, 'ex-aw-rising': { schemeId: 'other' } } };
  const { data } = planWorkouts(linked, PROGRAM, buildGraph(linked, PROGRAM, { ownSchemes: [...ownSchemes, { ...other, repeat: true }] }));
  same(names(data.customExercises['1-0']), ['Bench', `${CURL} - back-off`, 'AW Rising']);
  same(data.customExercises['1-0'].map((l) => l.reps), ['5', '8-10', '8']); // Rising is logged
  same(data.customExercises['3-0'].map((l) => l.reps), ['5', '5-6', '8-10', '8-12']);
  same(data.logs, { '1-0-2': { weightUsed: '20' } });
});

test('Undo leaves a day alone that was changed since', () => {
  const { profile, plan } = edited(block(), (s) => { s.weeks.forEach((w) => { w.sessions[0].groups[0].sets = 5; }); });
  const { data, undo } = plan();
  const later = { ...profile, ...structuredClone(data) };
  later.customExercises['3-0'][0].reps = '6';
  const { data: back, left } = undoWorkouts(later, undo);
  assert.equal(left, 1);
  same(back.customExercises['1-0'], profile.customExercises['1-0']);
  same(back.customExercises['3-0'], later.customExercises['3-0']);
});

// What the exercise form does: week 1's top set (day 1, line 1) is changed to these sets.
function formEdit(profile, ownSchemes, how, fields, [week, exIdx] = [1, 1]) {
  const old = profile.customExercises[`${week}-0`][exIdx];
  const line = { ...old, ...fields };
  const { links, schemes } = how(progressionOf(profile, PROGRAM, ownSchemes, week, 0, exIdx), profile.links ?? {}, line, () => 'mine');
  const customExercises = { ...profile.customExercises, [`${week}-0`]: profile.customExercises[`${week}-0`].with(exIdx, line) };
  const own = [...ownSchemes.filter((s) => !schemes.some((x) => x.id === s.id)), ...schemes];
  const after = { ...profile, links, customExercises };
  return { after, own, plan: (options) => planWorkouts(after, PROGRAM, resolveProfile(after, PROGRAM, own), options) };
}
const RPE9 = { intensity: 'RPE 9', rpe: 9 };

test('a value kept for one exercise stays, until the progression gets another one there', () => {
  const { after, own, plan } = formEdit(block(), [], keepOwn, { ...RPE9, targetKg: 28.5 });
  same(own[0].weeks[0].sessions[0].groups[0].rpe, 8);
  same(plan().changes, []); // Update workouts doesn't take it back
  const other = structuredClone(own);
  other[0].weeks[0].sessions[0].groups[0].rpe = 7;
  const { changes } = planWorkouts(after, PROGRAM, resolveProfile(after, PROGRAM, other));
  same(changes.map((c) => describeLine(c.after)), ['1×5-6 @ RPE 7, 28.5 kg']);
});

test('a change from a workout to the progression reaches the other exercises that follow it, and nothing else', () => {
  const profile = block();
  for (const w of [1, 3, 7]) profile.customExercises[`${w}-0`].push(line('AW Hook - top set', 1, '3', 8), line('AW Hook - back-off', 2, '8-10', 8));
  profile.customExercises['5-0'].push(line('AW Hook', 2, '8', 6));
  const { own, plan } = formEdit(profile, [], changeProgression, RPE9);
  assert.equal(own[0].weeks[0].sessions[0].groups[0].rpe, 9);
  const { changes } = plan({ sets: '1-0-0' });
  same(changes.map((c) => [c.name, describeLine(c.after)]), [['AW Hook - top set', '1×3 @ RPE 9']]); // with its own reps
  same(plan().changes, changes);
});

test('the target weight and the part of the top set go to the card and back', () => {
  const start = block();
  const { profile, plan } = edited(start, (s) => {
    const [top, backoff] = s.weeks[0].sessions[0].groups;
    top.targetKg = 30;
    backoff.percentOfTop = 0.85;
  });
  const { data } = plan();
  same(data.customExercises['1-0'].slice(1, 3).map((l) => [l.targetKg, l.percentOfTop]), [[30, undefined], [undefined, 0.85]]);
  const from = progressionOf({ ...profile, ...data }, PROGRAM, [{ ...newScheme('x', 'X') }], 1, 0, 2);
  assert.equal(from.group.percentOfTop, 0.85);
});

test('"~85% of top set" in a note counts, and is not a difference', () => {
  const start = block();
  start.customExercises['1-0'][2].note = 'Target 40 kg on stack. Back-off ~85% of top set.';
  const { plan, ownSchemes } = edited(start, () => {});
  assert.equal(ownSchemes[0].weeks[0].sessions[0].groups[1].percentOfTop, 0.85);
  same(plan().changes, []);
  const without = edited(start, (s) => { s.weeks[0].sessions[0].groups[1].percentOfTop = null; });
  const { data, changes } = without.plan();
  assert.equal(changes.length, 1);
  same(without.plan({ ...without.profile, ...data }).changes, []);
});

test('logged sets change when asked, and keep their log', () => {
  const start = block();
  start.logs = { '1-0-1': { weightUsed: '43.25' } };
  const { profile, ownSchemes } = edited(start, (s) => { s.weeks[0].sessions[0].groups[0].rpe = 9; });
  const { changes, kept, data } = planWorkouts(profile, PROGRAM, resolveProfile(profile, PROGRAM, ownSchemes), { logged: true });
  same([changes.length, kept.length], [1, 0]);
  same(data.logs, profile.logs);
});

test('a week that repeats another one can have its own value, or change the week it repeats', () => {
  const links = { [ID]: { schemeId: 'r' } };
  const ownSchemes = [{ ...newScheme('r', 'Repeats'), repeat: true }];
  const start = { ...block(), links, logs: {} };
  const ready = { ...start, ...planWorkouts(start, PROGRAM, resolveProfile(start, PROGRAM, ownSchemes)).data };
  const own = formEdit(ready, ownSchemes, keepOwn, RPE9, [3, 1]);
  same(own.plan().changes, []);
  const all = formEdit(ready, ownSchemes, changeProgression, RPE9, [3, 1]);
  same(all.plan({ sets: '1-0-0' }).changes.map((c) => c.week), [1, 2, 4, 5, 6, 7, 8]);
});

test('a worked-out progression is kept when its last exercise is connected to another one', () => {
  const { links, schemes } = connectExercises(block(), PROGRAM, [], [ID], 'tsa-scheme-deadlift', () => 'mine');
  same(links, { [ID]: { schemeId: 'tsa-scheme-deadlift' } });
  same(schemes.map((s) => s.id), ['mine']);
  same(connectExercises({ ...block(), links }, PROGRAM, schemes, [ID], null).links[ID].schemeId, 'mine');
});

test('a renamed exercise keeps its progression, place, logs and the other exercises theirs', () => {
  const profile = { ...block(), boardLayout: { [ID]: { x: 1, y: 2 } } };
  const { data, schemes, id } = renameExercise(profile, PROGRAM, [], ID, ' Thick bar curl ', () => 'mine');
  same(names(data.customExercises['1-0']), ['Bench', 'Thick bar curl - top set', 'Thick bar curl - back-off', 'AW Rising']);
  same([id, data.boardLayout, data.logs], ['ex-thick-bar-curl', { 'ex-thick-bar-curl': { x: 1, y: 2 } }, undefined]);
  const after = { ...profile, ...data };
  assert.equal(resolveProfile(after, PROGRAM, schemes).links.find((l) => l.exerciseId === id).schemeId, 'mine');
  same(planWorkouts(after, PROGRAM, resolveProfile(after, PROGRAM, schemes)).changes, []);
  same(renameExercise({ ...profile, e1rms: { [CURL]: 40, Bench: 100 } }, PROGRAM, [], ID, 'Thick bar curl').data.e1rms, { Bench: 100, 'Thick bar curl': 40 });
  same(renameExercise({ ...profile, machines: { [CURL]: 'stc' } }, PROGRAM, [], ID, 'Thick bar curl').data.machines, { 'Thick bar curl': 'stc' });
  const back = renameExercise(after, PROGRAM, schemes, id, CURL);
  same([back.id, back.schemes, back.data.customExercises, back.data.boardLayout], [ID, [], profile.customExercises, profile.boardLayout]);
});

test('an exercise cannot get an empty name or that of another one', () => {
  for (const name of ['  ', 'aw rising', 'Competition Squat', 'Squat']) assert.ok(renameExercise(block(), PROGRAM, [], ID, name).error, name);
  same(renameExercise(block(), PROGRAM, [], ID, CURL).id, ID); // the same name: nothing changes
});

test('a target typed on the board goes to that workout only, and clearing it brings back the progression one', () => {
  const plain = block();
  same(setTarget(plain, PROGRAM, [], '1-0-1', 30).links, undefined); // still what the program gives
  const { profile, ownSchemes, plan } = edited(plain, (s) => { s.weeks[0].sessions[0].groups[0].rpe = 9; });
  const typed = { ...profile, ...setTarget(profile, PROGRAM, ownSchemes, '1-0-1', 30) };
  same([typed.customExercises['1-0'][1].targetKg, typed.customExercises['3-0'][1].targetKg], [30, undefined]);
  same(plan(typed).changes.map((c) => describeLine(c.after)), ['1×5-6 @ RPE 9, 30 kg']); // an edit that waits isn't lost
  ownSchemes[0].weeks[0].sessions[0].groups[0].targetKg = 25;
  const cleared = { ...typed, ...setTarget(typed, PROGRAM, ownSchemes, '1-0-1', null) };
  assert.equal(cleared.customExercises['1-0'][1].targetKg, 25);
});
