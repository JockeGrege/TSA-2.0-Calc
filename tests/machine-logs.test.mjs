import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profile, sleep, startApp } from './harness.mjs';

const line = (name, more = {}) => ({ name, sets: '1', reps: '8', intensity: 'RPE 8', type: 'rpe', rpe: 8, percent: null, lift: null, trackedId: 'curl', note: '', ...more });
const STC = {
  id: 'stc', name: 'STC <b>', kind: 'measured', settings: [15, 25, 40, 47.5],
  readings: [[15, 14.5], [25, 21.4], [40, 28.6], [47.5, 35]].map(([setting, real]) => ({ setting, real }))
};
const TABLE = { id: 'table', name: 'Table', kind: 'direct', settings: [] };
const start = async ({ lines = [line('Curl')], machines = [STC, TABLE], chosen = { Curl: 'stc' }, logs = {} } = {}) => {
  const started = await startApp({ machines, profiles: { a: profile({ name: 'A', customExercises: { '1-0': lines }, machines: chosen, logs }) } });
  await sleep(60);
  return started;
};
const plain = (value) => JSON.parse(JSON.stringify(value));
const first = (state, ex = 0) => plain(state.logs[`1-0-${ex}`].sets[0]);
const text = (app, log) => app.loggedMachineHtml(1, 0, 0, log).replace(/<[^>]+>/g, '');

test('a log keeps the number on the machine, its real weight and the machine', async () => {
  const { app, state } = await start();
  assert.equal(app.saveLog(1, 0, 0, 'weightUsed', '40'), '40');
  app.saveLog(1, 0, 0, 'repsDone', '8');
  assert.deepEqual(first(state), { weightUsed: '40', machine: 'stc', realKg: 28.6, repsDone: '8', rpe: '8', done: true });
  assert.equal(text(app, state.logs['1-0-0']), '40 kg on STC &lt;b&gt; = 28.6 kg real');
  assert.equal(app.loggedWeightHtml(state.logs['1-0-0']), '40 (28.6 real)');
  app.saveLog(1, 0, 0, 'weightUsed', '');
  assert.deepEqual(first(state), { repsDone: '8', rpe: '8', done: true });
});

test('the progress chart uses the real weight', async () => {
  const { app } = await start({ logs: { '1-0-0': { weightUsed: '40', realKg: 28.6, machine: 'stc', repsDone: '8', rpe: '8' } } });
  assert.equal(app.computeLiftProgress('curl')[1].value, app.estimate1RM(28.6, 8, 8));
});

test('a log from before stays as it was, until the person says it was on the machine', async () => {
  const { app, state } = await start({ logs: { '1-0-0': { weightUsed: '40', repsDone: '8', rpe: '8' } } });
  assert.equal(app.computeLiftProgress('curl')[1].value, app.estimate1RM(40, 8, 8));
  assert.equal(text(app, state.logs['1-0-0']), '40 counts as real kg. It was on STC &lt;b&gt;');
  app.saveLog(1, 0, 0, 'rpe', '9');
  assert.equal(state.logs['1-0-0'].machine, undefined);
  app.loggedOnMachine(1, 0, 0);
  assert.equal(state.logs['1-0-0'].realKg, 28.6);
  assert.ok(state.logs['1-0-0'].sets.every((s) => s.realKg === 28.6));
});

test('a later change to the readings or the machine leaves what was logged', async () => {
  const { app, state } = await start();
  app.saveLog(1, 0, 0, 'weightUsed', '40');
  state.machineList = [{ ...STC, fixed: [{ setting: 40, real: 30 }], readings: STC.readings }, TABLE];
  state.machines = { Curl: 'table' };
  assert.equal(app.loggedRealKg(first(state)), 28.6);
  state.machineList = []; // deleted, or a coach's view
  assert.equal(text(app, first(state)), '40 kg on the machine = 28.6 kg real');
});

test('a machine that is not measured has no real weight until it is', async () => {
  const { app, state } = await start({ machines: [{ ...STC, readings: [] }] });
  app.saveLog(1, 0, 0, 'weightUsed', '40');
  app.saveLog(1, 0, 0, 'repsDone', '8');
  assert.equal(app.computeLiftProgress('curl')[1], null);
  assert.equal(text(app, state.logs['1-0-0']), "STC &lt;b&gt; isn't measured yet, so the real weight is unknown.");
  state.machineList = [{ ...state.machineList[0], readings: STC.readings }];
  assert.equal(app.loggedRealKg(state.logs['1-0-0']), 28.6);
});

test('a number the machine does not have, an estimate, 1:1 and no machine', async () => {
  const { app, state } = await start({ lines: [line('Curl'), line('Table'), line('Rows'), line('Bench', { lift: 'bench' })], chosen: { Curl: 'stc', Table: 'table', Bench: 'stc', Rows: 'gone' } });
  app.saveLog(1, 0, 0, 'weightUsed', '50');
  assert.match(text(app, first(state)), /^50 kg on STC &lt;b&gt; = about [\d.]+ kg real. 50 isn't one of its weights. Did you mean:47.5 kg \(35 real\)$/);
  assert.match(text(app, { weightUsed: '41', machine: 'stc', realKg: 29.3 }), /Did you mean:40 kg \(28.6 real\)47.5 kg \(35 real\)$/);
  app.saveLog(1, 0, 1, 'weightUsed', '22.5');
  assert.deepEqual(first(state, 1), { weightUsed: '22.5', machine: 'table', realKg: 22.5 });
  assert.equal(app.loggedMachineHtml(1, 0, 1, first(state, 1)), '');
  for (const i of [2, 3]) {
    app.saveLog(1, 0, i, 'weightUsed', '60');
    assert.deepEqual(first(state, i), { weightUsed: '60' });
  }
});

test('a decimal comma', async () => {
  const { app } = await start();
  assert.equal(app.saveLog(1, 0, 0, 'weightUsed', '47,5'), '47.5');
  assert.equal(app.saveLog(1, 0, 0, 'rpe', '7,5'), '7.5');
});

test('plates on top: logged apart, counted in the real weight', async () => {
  const { app, state } = await start({ machines: [{ ...STC, plates: [1.25, 2.5] }, TABLE] });
  app.saveLog(1, 0, 0, 'weightUsed', '40');
  state.logs['1-0-0'].sets[0].plates = [1.25];
  app.saveLog(1, 0, 0, 'weightUsed', '40');
  assert.deepEqual(first(state), { weightUsed: '40', machine: 'stc', plates: [1.25], realKg: 29.4 });
  assert.equal(text(app, first(state)), '40 + 1.25 kg on STC &lt;b&gt; = 29.4 kg realChange extra plates');
  assert.equal(app.loggedWeightHtml(first(state)), '40 + 1.25 (29.4 real)');
  assert.match(text(app, { weightUsed: '41.25', machine: 'stc', realKg: 29.4 }), /Did you mean:40 \+ 1.25 kg \(29.4 real\)40 kg \(28.6 real\)47.5 kg/);
  app.saveLog(1, 0, 0, 'weightUsed', '');
  assert.equal(state.logs['1-0-0'], undefined);
});

test("a coach's view: the same weights, nothing to press, and no code from the copy", async () => {
  const lines = [line('Curl', { targetKg: 28.5 }), line('Bad', { targetKg: 20 })];
  const bad = { id: 'bad', name: '<img src=x>', kind: 'direct', settings: ['<img src=x>', 20], plates: ['<b>'], readings: 'x', coefficients: [1], fixed: [null] };
  const { app } = await startApp({ search: '?share=abc', signedIn: false, profiles: { a: profile({
    name: 'A', shareCode: 'abc', customExercises: { '1-0': lines }, machines: { Curl: 'stc', Bad: 'bad' }, machineList: [{ ...STC, plates: [1.25] }, bad]
  }) } });
  await sleep(60);
  assert.match(app.targetHtml(lines, 0), /STC &lt;b&gt;.*<strong>40<\/strong> kg \(28.6 kg real\)/s);
  assert.match(app.targetHtml(lines, 1), /&lt;img src=x&gt;.*<strong>20<\/strong> kg/s);
  assert.equal(text(app, { weightUsed: '41', machine: 'stc', realKg: 29.3 }), '41 kg on STC &lt;b&gt; = 29.3 kg real');
  assert.equal(app.loggedMachineHtml(1, 0, 0, { weightUsed: '40' }), '');
  assert.ok(!app.loggedMachineHtml(1, 0, 0, { weightUsed: '40', machine: 'stc', realKg: 28.6 }).includes('<button'));
  assert.ok(!app.loggedMachineHtml(1, 0, 0, { weightUsed: '<img>', plates: ['<img>'], machine: 'x', realKg: '<img>' }).includes('<img'));
});
