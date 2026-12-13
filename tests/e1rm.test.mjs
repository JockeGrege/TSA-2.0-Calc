import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profile, startApp } from './harness.mjs';

const line = (name, reps, rpe, more = {}) => ({ name, sets: '2', reps, intensity: `RPE ${rpe}`, type: 'rpe', rpe, percent: null, lift: null, trackedId: null, note: '', ...more });
const start = (lines, e1rms) => startApp({ profiles: { a: profile({ name: 'A', customExercises: { '1-0': lines }, e1rms }) } });
const card = (app, lines, i) => app.targetHtml(lines, i).replace(/<[^>]+>/g, '');

test('a set gets its weight from the exercise\'s e1RM, at its lowest reps', async () => {
  const lines = [
    line('AW Pronation', '8-10', 7), line('AW Pronation', '5', null, { type: 'percentage', percent: 0.75 }),
    line('AW Pronation', '8-10', 7, { targetKg: 31 }), line('AW Pronation', '15-20', 8), line('AW Pronation', '8', 5),
    line('Curls', '8-10', 7), line('Squat', '5', 8, { lift: 'squat' })
  ];
  const { app } = await start(lines, { 'AW Pronation': 40, Squat: 100 });
  assert.deepEqual(lines.map((_, i) => card(app, lines, i)), ['28.5 kg real, from e1RM', '30 kg real, from e1RM', '31 kg real target', '', '', '', '']);
});

test('a back-off follows its top set, which can get its weight from the e1RM', async () => {
  const note = 'Target 45 kg on stack (~28.5 kg real).';
  const lines = [line('Wrist Curl - top set', '5-6', 8, { sets: '1', note }), line('Wrist Curl - back-off', '8-10', 8, { percentOfTop: 0.85 })];
  const without = await start(lines, {});
  assert.equal(card(without.app, lines, 1), '24 kg real, 85% of top set');
  const { app } = await start(lines, { 'Wrist Curl': 40 });
  assert.equal(card(app, lines, 0), '32.5 kg real, from e1RM');
  assert.equal(card(app, lines, 1), '27.5 kg real, 85% of top set');
});

test('only numbers are taken from a shared or imported profile', async () => {
  const { state } = await start([], { a: '<b>', b: -5, c: '42.5' });
  assert.deepEqual({ ...state.e1rms }, { c: 42.5 });
});
