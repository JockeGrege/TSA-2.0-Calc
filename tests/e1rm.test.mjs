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

test('the smallest jump rounds the weights from an e1RM and the back-offs, but not on a machine with its own weights', async () => {
  const lines = [line('Pronation - top set', '6', 8, { sets: '1' }), line('Pronation - back-off', '8', 8, { percentOfTop: 0.85 }), line('Press', '6', 8), line('Squat', '5', 8, { lift: 'squat' })];
  const weights = async (jumps, more = {}) => {
    const { app } = await startApp({ profiles: { a: profile({ customExercises: { '1-0': lines }, e1rms: { Pronation: 11.9, Press: 52.5 }, jumps, ...more }) }, machines: [{ id: 'm', name: 'M', kind: 'direct', settings: [8, 9, 9.5, 10], plates: [], readings: [] }] });
    return lines.map((_, i) => Number(app.targetHtml(lines, i).match(/<strong>([\d.]+)/)?.[1] ?? 0));
  };
  assert.deepEqual(await weights({}), [9.5, 8, 41.5, 0]);
  assert.deepEqual(await weights({ Pronation: 1.25, Press: 2.5 }), [8.75, 7.5, 42.5, 0]);
  assert.deepEqual(await weights({ Pronation: 5 }), [10, 10, 41.5, 0]);
  assert.deepEqual(await weights({ Pronation: 5 }, { machines: { Pronation: 'm' } }), [9.5, 8, 41.5, 0]);
});

test('the choices for a jump follow the weights someone has', async () => {
  const { app, state } = await start([], {});
  const choices = (current) => [...app.jumpChoices(app.ownedSmall(state.plateSettings), current)];
  assert.deepEqual(choices(), [1.25, 2.5, 5]);
  assert.deepEqual(choices(0.25), [0.25, 1.25, 2.5, 5]); // what it is now stays
  for (const kg of [0.5, 1]) state.plateSettings.platesKg[kg] = { count: 0, unlimited: true };
  assert.deepEqual(choices(), [0.5, 1, 1.25, 2, 2.5, 5]);
  state.plateSettings.platesKg[2.5] = { count: 0, unlimited: false };
  state.plateSettings.platesKg[5] = { count: 0, unlimited: false };
  assert.deepEqual(choices(), [0.5, 1, 1.25, 2, 2.5]); // 2.5 is a pair of 1.25
});

test('the plate calculator only uses the small plates someone has, and finds what heaviest first misses', async () => {
  const { app, state } = await start([], {});
  const side = (kg) => { const b = app.computePlateBreakdown(20 + kg * 2); return [b.perSide.map((p) => `${p.count}x${p.denom}`).join(' '), Math.round(b.leftoverPerSide * 100) / 100]; };
  assert.deepEqual(side(2), ['1x1.25', 0.75]);
  assert.deepEqual(side(41.25), ['1x25 1x15 1x1.25', 0]);
  for (const kg of [0.5, 1]) state.plateSettings.platesKg[kg] = { count: 4, unlimited: false };
  assert.deepEqual(side(2), ['2x1', 0]);
  assert.deepEqual(side(23.25), ['1x20 1x1.25 2x1', 0]);
  assert.deepEqual(side(41.25), ['1x25 1x15 1x1.25', 0]);
});

test('only numbers are taken from a shared or imported profile', async () => {
  const { state } = await start([], { a: '<b>', b: -5, c: '42.5' });
  assert.deepEqual({ ...state.e1rms }, { c: 42.5 });
});
