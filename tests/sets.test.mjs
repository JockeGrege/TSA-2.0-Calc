import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profile, sleep, startApp } from './harness.mjs';

const line = (name, more = {}) => ({ name, sets: '3', reps: '6-8 + 10s hold', intensity: 'RPE 7', type: 'rpe', rpe: 7, percent: null, lift: null, trackedId: 'bp', note: '', targetKg: 28.5, ...more });
const STC = { id: 'stc', name: 'STC', kind: 'measured', plates: [1.25], settings: [15, 25, 40, 47.5], readings: [[15, 14.5], [25, 21.4], [40, 28.6], [47.5, 35]].map(([setting, real]) => ({ setting, real })) };
const start = async ({ lines = [line('Back Pressure')], logs = {}, chosen = {}, more = {}, details = {} } = {}) => {
  const started = await startApp({ machines: [STC], details, profiles: { a: profile({ name: 'A', customExercises: { '1-0': lines }, machines: chosen, logs, ...more }) } });
  await sleep(60);
  return started;
};
const plain = (value) => JSON.parse(JSON.stringify(value));

test('what a workout line asks for', async () => {
  const { app } = await start();
  const plan = (sets, reps) => plain(app.plannedSets({ sets, reps }));
  assert.deepEqual(plan('3', '6-8 + 10s hold'), { sets: 3, reps: '6', total: null, hold: '10' });
  assert.deepEqual(plan(3, '8'), { sets: 3, reps: '8', total: null, hold: '' });
  assert.deepEqual(plan('2', '6 (no hold)'), { sets: 2, reps: '6', total: null, hold: '' });
  assert.deepEqual(plan('', '20'), { sets: null, reps: '', total: 20, hold: '' }); // a total for the day
});

test('grey: first what is planned, then the same as the set before', async () => {
  const { app } = await start({ chosen: { 'Back Pressure': 'stc' } });
  assert.deepEqual(plain(app.greyFor(1, 0, 0, 2)), { weightUsed: '40', repsDone: '6', right: '6', hold: '10', rpe: '7' });
  app.saveLog(1, 0, 0, 'repsDone', '8', 0);
  app.saveLog(1, 0, 0, 'weightUsed', '47,5', 1);
  assert.deepEqual(plain(app.greyFor(1, 0, 0, 1)), { weightUsed: '40', repsDone: '8', right: '8', hold: '10', rpe: '7' });
  assert.deepEqual(plain(app.greyFor(1, 0, 0, 2)), { weightUsed: '47.5', repsDone: '8', right: '8', hold: '10', rpe: '7' });
});

test('reps make a set done at the grey weight; the best set is kept the old way too', async () => {
  const { app, state } = await start({ chosen: { 'Back Pressure': 'stc' } });
  app.saveLog(1, 0, 0, 'repsDone', '8', 0);
  assert.deepEqual(plain(state.logs['1-0-0']), { weightUsed: '40', repsDone: '8', machine: 'stc', realKg: 28.6, sets: [{ repsDone: '8', done: true, weightUsed: '40', machine: 'stc', realKg: 28.6 }] });
  app.saveLog(1, 0, 0, 'weightUsed', '47.5', 1); // only a weight: not done, so it doesn't count yet
  assert.equal(state.logs['1-0-0'].weightUsed, '40');
  app.saveLog(1, 0, 0, 'repsDone', '6', 1);
  assert.equal(state.logs['1-0-0'].weightUsed, '47.5');
  assert.equal(app.computeLiftProgress('bp')[1].value, app.estimate1RM(35, 6, null));
  app.saveLog(1, 0, 0, 'repsDone', '', 1);
  assert.equal(state.logs['1-0-0'].weightUsed, '40');
});

test('emptying every set leaves no log', async () => {
  const { app, state } = await start();
  app.saveLog(1, 0, 0, 'weightUsed', '20', 2);
  assert.equal(state.logs['1-0-0'].sets.length, 3);
  app.saveLog(1, 0, 0, 'weightUsed', '', 2);
  assert.equal(state.logs['1-0-0'], undefined);
});

test('an older log stays one line until the person splits it', async () => {
  const old = { weightUsed: '40', repsDone: '8', rpe: '7' };
  const { app, state } = await start({ logs: { '1-0-0': old } });
  const html = app.setsHtml(1, 0, 0, app.getExercises(1, 0));
  assert.equal(html.match(/data-set=/g).length, 1);
  assert.match(html, />All</);
  assert.deepEqual(plain(state.logs['1-0-0']), old);
  app.saveLog(1, 0, 0, 'rpe', '8');
  assert.deepEqual(plain(state.logs['1-0-0']), { ...old, rpe: '8' });
  app.splitIntoSets(1, 0, 0);
  assert.deepEqual(plain(state.logs['1-0-0']), { weightUsed: '40', repsDone: '8', rpe: '8', sets: [{ weightUsed: '40', repsDone: '8', rpe: '8', done: true }] });
  assert.equal(app.setsHtml(1, 0, 0, app.getExercises(1, 0)).match(/data-set=/g).length, 3);
});

test("a coach's view: every set, no fields, and no code from the copy", async () => {
  const bad = '<img src=x>';
  const { app } = await startApp({ search: '?share=abc', signedIn: false, profiles: { a: profile({ name: 'A', shareCode: 'abc', customExercises: { '1-0': [line('X'), line('Y'), line('Z')] }, logs: {
    '1-0-0': { sets: [{ weightUsed: '40', repsDone: '8', done: true }, { weightUsed: bad, repsDone: bad, hold: bad, rpe: bad, plates: [bad], done: bad }, null] }, '1-0-1': { sets: 'x' }, '1-0-2': { sets: [1, 'a'] }
  } }) } });
  await sleep(60);
  const html = [0, 1, 2].map((i) => app.setsHtml(1, 0, i, app.getExercises(1, 0))).join('');
  assert.match(html, />40</);
  assert.ok(!/<(img|input|button)/.test(html));
});

test('two arms: done with both, the right follows the left, the weaker one counts', async () => {
  const { app, state } = await start({ lines: [line('AW Rising (left arm first)', { sets: '2', reps: '8-12', targetKg: 20 })] });
  app.saveLog(1, 0, 0, 'repsDone', '11', 0);
  assert.equal(state.logs['1-0-0'].sets[0].done, undefined);
  assert.equal(app.greyFor(1, 0, 0, 0).right, '11');
  app.saveLog(1, 0, 0, 'right', '9', 0);
  assert.deepEqual(plain(state.logs['1-0-0']), { weightUsed: '20', repsDone: '9', sets: [{ repsDone: '11', right: '9', done: true, weightUsed: '20' }] });
  assert.equal(app.greyFor(1, 0, 0, 1).right, '9');
});

test('the choice for an exercise goes before what its name says, and is kept under the id the board uses', async () => {
  const details = { 'ex-rows': { name: 'Rows', sides: 'each' }, 'ex-curl': { name: 'Curl', sides: 'both' } };
  const { app, state } = await start({ details, lines: [line('Rows'), line('Curl', { note: 'Left arm first' }), line('Curl 2', { note: 'Left arm first' }), line('Squat', { lift: 'squat' })] });
  const each = () => app.getExercises(1, 0).map((ex) => app.isEachSide(ex));
  assert.deepEqual([...each()], [true, false, true, false]);
  await app.saveEachSide('Curl - top set', true);
  assert.deepEqual([...each()], [true, true, true, false]);
  assert.deepEqual(plain(details['ex-curl']), { name: 'Curl', sides: 'each' });
  assert.equal(state.exerciseDetails['ex-curl'].sides, 'each');
  state.readOnly = true; // a coach looking: their own choices don't count
  assert.deepEqual([...each()], [false, true, true, false]);
});

test('a total for the day: all rows from the start, sharing what is left', async () => {
  const { app, state } = await start({ lines: [line('Pull-ups', { sets: '', reps: '20', targetKg: null })] });
  const rows = (week = 1) => app.setsHtml(week, 0, 0, app.getExercises(week, 0)).match(/data-set=/g).length;
  const grey = () => [0, 1, 2, 3].map((i) => app.greyFor(1, 0, 0, i).repsDone);
  assert.equal(rows(), 4);
  assert.deepEqual(grey(), ['5', '5', '5', '5']);
  app.saveLog(1, 0, 0, 'repsDone', '12', 0);
  assert.equal(rows(), 4);
  assert.deepEqual(grey().slice(1), ['3', '3', '2']);
  assert.equal(app.totalText(1, 0, 0), '12 of 20 reps');
  for (const i of [1, 2, 3]) app.saveLog(1, 0, 0, 'repsDone', '2', i);
  assert.equal(rows(), 5); // 18: not there yet
  app.saveLog(1, 0, 0, 'repsDone', '2', 4);
  assert.equal(rows(), 5);
  assert.equal(app.totalText(1, 0, 0), '20 of 20 reps');
  assert.equal(state.logs['1-0-0'].sets.length, 5);
});

test('a total for the day: as many rows as last time', async () => {
  const { app, state } = await start({ lines: [line('Pull-ups', { sets: '', reps: '20', targetKg: null })] });
  app.setExercises(2, 0, app.getExercises(1, 0));
  state.logs['1-0-0'] = { sets: [{ repsDone: '10', done: true }, { repsDone: '10', done: true }] };
  assert.equal(app.usualSets(2, 0, 0), 2);
});

test('only the right arm filled in: kept, and no number made up for the left', async () => {
  const { app, state } = await start({ lines: [line('AW Rising (left arm first)')] });
  app.saveLog(1, 0, 0, 'right', '9', 0);
  assert.deepEqual(plain(state.logs['1-0-0']), { sets: [{ right: '9' }] });
});
