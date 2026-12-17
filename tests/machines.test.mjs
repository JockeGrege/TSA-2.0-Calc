import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coefficientsOf, evenSettings, fitCurve, misses, newMachine, parseKg, parseNumber, parseSettings, realWeight, settingFor, wrongWay } from '../machines.js';

const READINGS = [[15, 14.5], [25, 21.4], [40, 28.6], [47.5, 35]].map(([setting, real]) => ({ setting, real }));
const SETTINGS = [2.5, 5, 7.5, 10, 12.5, 15, 17.5, 21.25, 25, 28.75, 32.5, 36.25, 40, 43.75, 47.5];
const stack = (more = {}) => ({ ...newMachine('m'), name: 'STC', settings: SETTINGS, readings: READINGS, ...more });
const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);

test('four readings give the third-degree curve through all of them', () => {
  [0.000769003, -0.069920228, 2.544780627, -10.535042735].forEach((k, i) => near(coefficientsOf(stack())[i], k));
  assert.deepEqual(misses(stack()).map((m) => m.off), [0, 0, 0, 0]);
  assert.deepEqual([17.5, 32.5, 43.75].map((s) => realWeight(stack(), s).kg), [16.7, 24.7, 31.4]);
});

test('the curve gives back the one the readings came from, also with more readings', () => {
  const real = [0.0004, -0.03, 1.4, -1.5];
  const readings = [2.5, 12.5, 12.5, 25, 36.25, 47.5].map((s) => ({ setting: s, real: real[0] * s ** 3 + real[1] * s ** 2 + real[2] * s + real[3] }));
  fitCurve(readings).forEach((k, i) => near(k, real[i], 1e-9));
});

test('with more than four readings each one can be off a little', () => {
  const off = misses(stack({ readings: [...READINGS, { setting: 32.5, real: 26 }, { setting: 50, real: null }] })).map((m) => m && m.off);
  assert.equal(off.at(-1), null);
  assert.ok(off.slice(0, 5).some((o) => o !== 0) && off.slice(0, 5).every((o) => Math.abs(o) < 1.5), off);
});

test('fewer than four readings use a simpler curve, and one is not enough', () => {
  assert.deepEqual(fitCurve(READINGS.slice(0, 1)), null);
  assert.equal(realWeight(stack({ readings: READINGS.slice(0, 1) }), 25), null);
  assert.equal(settingFor(stack({ readings: [] }), 25), null);
  const two = stack({ readings: [{ setting: 10, real: 8 }, { setting: 20, real: 14 }] });
  assert.equal(realWeight(two, 15).kg, 11);
});

test('outside the readings it goes on in a straight line and says it is an estimate', () => {
  assert.deepEqual(realWeight(stack(), 2.5), { kg: 2.4, estimate: true, corrected: false }); // the curve itself gives -4.6
  assert.equal(realWeight(stack(), 15).estimate, false);
});

test('the nearest setting for a target, and the limits of the machine', () => {
  assert.deepEqual(settingFor(stack(), 24), { setting: 32.5, kg: 24.7, estimate: false, limit: null });
  assert.deepEqual(settingFor(stack(), 28.5), { setting: 40, kg: 28.6, estimate: false, limit: null });
  assert.deepEqual(settingFor(stack(), 60), { setting: 47.5, kg: 35, estimate: false, limit: 'heaviest' });
  assert.equal(settingFor(stack(), 1).limit, 'lightest');
});

test('a corrected weight goes before the curve, and typed coefficients before the readings', () => {
  const corrected = stack({ fixed: [{ setting: 32.5, real: 23.9 }] });
  assert.deepEqual(realWeight(corrected, 32.5), { kg: 23.9, estimate: false, corrected: true });
  assert.deepEqual(settingFor(corrected, 24), { setting: 32.5, kg: 23.9, estimate: false, limit: null });
  const typed = stack({ readings: [], coefficients: [0, 0, 0.5, 1] });
  assert.deepEqual(realWeight(typed, 40), { kg: 21, estimate: false, corrected: false });
});

test('a 1:1 machine shows the target itself, or the nearest of its settings', () => {
  const table = { ...newMachine('t'), kind: 'direct' };
  assert.deepEqual(settingFor(table, 28.5), { setting: 28.5, kg: 28.5, estimate: false, limit: null });
  assert.equal(settingFor({ ...table, settings: [25, 27.5, 30] }, 28.5).setting, 27.5);
});

test('a reading that makes the weight go down is pointed out', () => {
  assert.equal(wrongWay(stack()), null);
  const [from, to] = wrongWay(stack({ readings: READINGS.map((r) => (r.setting === 40 ? { ...r, real: 18.6 } : r)) }));
  assert.ok(from > 20 && from < 27 && to > 33 && to <= 40, `${from}-${to}`);
  assert.deepEqual(wrongWay(stack({ fixed: [{ setting: 32.5, real: 40 }] }))[1] > 32.5, true);
});

test('settings can be pasted in any layout', () => {
  assert.deepEqual(parseSettings('availableSettings: [\n 2.5, 5, 7.5,\n 21.25, 15\n],'), [2.5, 5, 7.5, 15, 21.25]);
  assert.deepEqual(parseSettings('2.5,5,7.5'), [2.5, 5, 7.5]);
  assert.deepEqual(parseSettings('2,5 5 7,5 5'), [2.5, 5, 7.5]);
  assert.deepEqual(parseSettings('2,5; 5; 7,5'), [2.5, 5, 7.5]);
  assert.deepEqual(parseSettings('10, 15, 20'), [10, 15, 20]);
  assert.deepEqual(parseSettings(''), []);
  assert.deepEqual(evenSettings(5, 12.5, 2.5), [5, 7.5, 10, 12.5]);
  assert.deepEqual(evenSettings(5, 10, 0), []);
});

test('typed numbers', () => {
  assert.deepEqual(['14,5', ' 21.4 ', '', 'x', '-3', '1e9'].map(parseKg), [14.5, 21.4, null, null, null, null]);
  assert.deepEqual(['-0,0699', '7.69e-4', '−3', '1.2.3'].map(parseNumber), [-0.0699, 0.000769, -3, null]);
});

test('an extra plate goes on the stack, through the curve', () => {
  const plated = (more) => stack({ plates: [0.25, 1.25, 2.5], ...more });
  assert.equal(realWeight(plated(), 40, 1.25).kg, realWeight(plated(), 41.25).kg);
  assert.equal(realWeight(plated({ fixed: [{ setting: 40, real: 30 }] }), 40, 1.25).kg, 30.8); // the correction stays, 0.8 more
  assert.equal(realWeight({ ...plated(), kind: 'direct' }, 40, 1.25).kg, 41.25);
  // A target uses plates only when they come clearly closer.
  assert.deepEqual(settingFor(plated(), 29.5), { setting: 40, plates: [1.25], kg: 29.4, estimate: false, limit: null });
  assert.equal(settingFor(plated(), 28.5).plates, undefined);
  assert.deepEqual([settingFor(plated(), 60).setting, settingFor(plated(), 60).plates, settingFor(plated(), 60).limit], [47.5, [1.25, 2.5], 'heaviest']); // the 0.25 brings it less than 0.25 closer
  assert.equal(settingFor(stack({ plates: undefined }), 29.5).plates, undefined);
});

test('plates are combined when one is not enough, and only the machine\'s own', () => {
  const plated = (plates) => stack({ plates });
  assert.deepEqual(settingFor(plated([0.25, 1.25, 2.5]), 28.1), { setting: 36.25, plates: [0.25, 2.5], kg: 28, estimate: false, limit: null });
  assert.equal(settingFor(plated([2.5]), 28.1).plates, undefined); // without the 0.25, a plate doesn't help enough
  assert.ok([20, 25, 28.5, 31, 33].every((kg) => (settingFor(plated([0.5, 1.25]), kg).plates ?? []).every((p) => [0.5, 1.25].includes(p))));
  // The same total with fewer plates: 3.75 rather than 1.25 + 2.5
  const three = plated([1.25, 2.5, 3.75]);
  const sets = Array.from({ length: 200 }, (_, i) => settingFor(three, 15 + i / 10).plates ?? []);
  assert.ok(sets.some((p) => p.includes(3.75)) && sets.every((p) => p.join() !== '1.25,2.5'));
});
