import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profile, sleep, startApp } from './harness.mjs';

const line = (name, more = {}) => ({ name, sets: '3', reps: '6-8 + 10s hold', intensity: 'RPE 7', type: 'rpe', rpe: 7, percent: null, lift: null, trackedId: 'bp', note: '', targetKg: 28.5, ...more });
const STC = { id: 'stc', name: 'STC', kind: 'measured', plates: [1.25], settings: [15, 25, 40, 47.5], readings: [[15, 14.5], [25, 21.4], [40, 28.6], [47.5, 35]].map(([setting, real]) => ({ setting, real })) };
const start = async ({ lines = [line('Back Pressure')], logs = {}, chosen = {}, more = {} } = {}) => {
  const started = await startApp({ machines: [STC], profiles: { a: profile({ name: 'A', customExercises: { '1-0': lines }, machines: chosen, logs, ...more }) } });
  await sleep(60);
  return started;
};
const plain = (value) => JSON.parse(JSON.stringify(value));

test('what a workout line asks for', async () => {
  const { app } = await start();
  const plan = (sets, reps) => plain(app.plannedSets({ sets, reps }));
  assert.deepEqual(plan('3', '6-8 + 10s hold'), { sets: 3, reps: '6', hold: '10' });
  assert.deepEqual(plan(3, '8'), { sets: 3, reps: '8', hold: '' });
  assert.deepEqual(plan('2', '6 (no hold)'), { sets: 2, reps: '6', hold: '' });
  assert.deepEqual(plan('', '20'), { sets: null, reps: '', hold: '' }); // a total for the day
});

test('grey: first what is planned, then the same as the set before', async () => {
  const { app } = await start({ chosen: { 'Back Pressure': 'stc' } });
  assert.deepEqual(plain(app.greyFor(1, 0, 0, 2)), { weightUsed: '40', repsDone: '6', hold: '10', rpe: '7' });
  app.saveLog(1, 0, 0, 'repsDone', '8', 0);
  app.saveLog(1, 0, 0, 'weightUsed', '47,5', 1);
  assert.deepEqual(plain(app.greyFor(1, 0, 0, 1)), { weightUsed: '40', repsDone: '8', hold: '10', rpe: '7' });
  assert.deepEqual(plain(app.greyFor(1, 0, 0, 2)), { weightUsed: '47.5', repsDone: '8', hold: '10', rpe: '7' });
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
