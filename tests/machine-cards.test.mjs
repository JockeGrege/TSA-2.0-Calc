import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profile, sleep, startApp } from './harness.mjs';

const line = (name, more = {}) => ({ name, sets: '2', reps: '8-10', intensity: 'RPE 7', type: 'rpe', rpe: 7, percent: null, lift: null, trackedId: null, note: '', ...more });
const STC = {
  id: 'stc', name: 'STC <b>', kind: 'measured', settings: [2.5, 25, 28.75, 32.5, 36.25, 40, 43.75, 47.5],
  readings: [[15, 14.5], [25, 21.4], [40, 28.6], [47.5, 35]].map(([setting, real]) => ({ setting, real }))
};
const TABLE = { id: 'table', name: 'Table', kind: 'direct', settings: [] };
const start = async (lines, chosen, machines = [STC, TABLE], more = {}) => {
  const started = await startApp({ machines, profiles: { a: profile({ name: 'A', customExercises: { '1-0': lines }, machines: chosen, ...more }) } });
  await sleep(60);
  return started;
};
const text = (app, lines, i) => app.targetHtml(lines, i).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

test('the card shows what to set on the machine, with the real weight', async () => {
  const lines = [line('Curl - top set', { targetKg: 28.5 }), line('Curl - back-off', { percentOfTop: 0.85 }), line('Rows', { targetKg: 28.5 }), line('Squat', { lift: 'squat', targetKg: 28.5 })];
  const { app } = await start(lines, { Curl: 'stc', Squat: 'stc' });
  assert.equal(text(app, lines, 0), 'STC &lt;b&gt; 40 kg (28.6 kg real)');
  assert.equal(text(app, lines, 1), 'STC &lt;b&gt; 32.5 kg (24.7 kg real), 85% of top set');
  assert.equal(text(app, lines, 2), '28.5 kg real target');
  assert.equal(text(app, lines, 3), '28.5 kg real target');
});

test('a 1:1 machine, an estimate and a target the machine cannot reach', async () => {
  const lines = [line('Table', { targetKg: 28.5 }), line('Curl', { targetKg: 60 }), line('Curl', { targetKg: 2 }), line('Curl')];
  const { app } = await start(lines, { Table: 'table', Curl: 'stc' });
  assert.equal(text(app, lines, 0), 'Table 28.5 kg');
  assert.equal(text(app, lines, 1), 'STC &lt;b&gt; 47.5 kg (35 kg real), its heaviest. Target 60 kg real');
  assert.equal(text(app, lines, 2), 'STC &lt;b&gt; 2.5 kg (~2.4 kg real), its lightest. Target 2 kg real');
  assert.equal(text(app, lines, 3), 'STC &lt;b&gt;'); // no target yet
});

test('without its readings, or deleted, the real weight shows', async () => {
  const lines = [line('Curl', { targetKg: 28.5 }), line('Rows', { targetKg: 20 })];
  const { app } = await start(lines, { Curl: 'stc', Rows: 'gone' }, [{ ...STC, readings: [] }]);
  assert.equal(text(app, lines, 0), 'STC &lt;b&gt; 28.5 kg real');
  assert.equal(text(app, lines, 1), '20 kg real target');
});

test('choosing a machine changes only that exercise, and a duplicate keeps it', async () => {
  const { app, state, stored } = await start([line('Curl - top set')], { Rows: 'table' });
  app.chooseMachine('Curl - top set', 'stc');
  assert.deepEqual({ ...stored.a.machines }, { Rows: 'table', Curl: 'stc' });
  app.chooseMachine('Curl - back-off', null);
  assert.deepEqual({ ...state.machines }, { Rows: 'table' });
  await app.duplicateProfileHandler('Copy');
  assert.deepEqual({ ...Object.values(stored).find((p) => p.name === 'Copy').machines }, { Rows: 'table' });
});
