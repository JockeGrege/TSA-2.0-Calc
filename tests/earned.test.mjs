import assert from 'node:assert/strict';
import { test } from 'node:test';
import { judge, lightWeeks, nextWeight, targetOf } from '../earned.js';
import { newScheme } from '../library.js';
import { newMachine } from '../machines.js';
import { profile, sleep, startApp } from './harness.mjs';

const line = (reps, targetKg, more = {}) => ({ name: 'AW Belt Supination Curl', sets: '3', reps, intensity: 'RPE 7', type: 'rpe', rpe: 7, percent: null, lift: null, trackedId: null, note: '', ...(targetKg == null ? {} : { targetKg }), ...more });
const real = (s) => s.weightUsed;
const done = (reps, more = {}) => ({ weightUsed: '20', repsDone: String(reps), done: true, ...more });
const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);

// The owner's own block: week 5 is light on purpose, and the rep range drops in week 6.
const TARGETS = [25, 26.3, 27.5, 28.8, 25, 30, 31.3, 32.5];
const REPS = ['6-8 + 10s hold', '6-8 + 10s hold', '6-8 + 10s hold', '6-8 + 10s hold', '6 (no hold)', '4-6 + 10s hold', '4-6 + 12s hold', '4-6 + 15s hold'];
const block = (make = (i) => line(REPS[i], TARGETS[i])) => Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`${i + 1}-0`, i < 8 ? [make(i)].flat() : []]));
const NAME = 'AW Belt Supination Curl';

async function start({ customExercises = block(), earning = { [NAME]: { on: true, step: 2.5 } }, ...more } = {}) {
  const { machines = [], schemes = [], details = {}, ...own } = more;
  const started = await startApp({ machines, schemes, details, profiles: { a: profile({ customExercises, earning, ...own }) } });
  await sleep(80);
  const { app, state } = started;
  return {
    ...started,
    train: (week, reps, sets = [{}, {}, {}], at = 0) => sets.forEach((set, i) => Object.entries({ repsDone: String(reps), hold: '10', ...set }).forEach(([field, value]) => app.saveLog(week, 0, at, field, value, i))),
    targets: (at = 0) => Array.from({ length: 8 }, (_, i) => state.customExercises[`${i + 1}-0`][at]?.targetKg ?? null)
  };
}

test('every set at the top of the range, or it is not earned', () => {
  const plan = line('8-12');
  same(judge(plan, [done(12), done(12), done(12)], real), { reached: true, used: 20 });
  same(judge(plan, [done(12), done(11), done(10)], real), { reached: false });
  same(judge(plan, [done(12), done(12)], real), { reached: false }); // one set missing
  same(judge(plan, [done(12), done(12), { ...done(12), done: false }], real), { reached: false });
  same(judge(plan, [done(12), done(12), done(12), done(6)], real), { reached: true, used: 20 }); // an extra set takes nothing away
  same(judge({ ...plan, sets: '' }, [done(20)], real), { reached: false }); // a total for the day
});

test('both arms, the RPE cap and the hold count', () => {
  const plan = line('8-10');
  const three = (more) => [done(10), done(10), done(10, more)];
  same(judge(plan, three({ right: '9' }), real), { reached: false });
  same(judge(plan, three({ right: '10' }), real), { reached: true, used: 20 });
  same(judge(plan, three({ rpe: '9' }), real, 8.5), { reached: false });
  same(judge(plan, three({ rpe: '8.5' }), real, 8.5), { reached: true, used: 20 });
  const held = line('6-8 + 10s hold');
  const hold = (last) => [done(8, { hold: '10' }), done(8, { hold: '12' }), done(8, last)];
  same(judge(held, hold({ hold: '10' }), real), { reached: true, used: 20 });
  same(judge(held, hold({ hold: '7' }), real), { reached: false });
  same(judge(held, hold({}), real), { reached: false, holdMissing: true });
});

test('a target: its own, a calculated one, or only in the note', () => {
  const note = (text) => targetOf({ ...line('6-8'), note: text }, null);
  same(note('Target 26.3 kg. Belt/strap around hand.'), { kg: 26.3 });
  same(note('Target 47.5 kg on stack (~30 kg real). Cupped.'), { kg: 30 });
  same(note('Target 40 kg. Load = machine stack kg.'), { unknown: true, kg: null }); // never taken for real weight
  same(note('Slow.'), { kg: null });
  same(targetOf(line('6-8'), null, 22), { fromE1rm: true, kg: 22 });
  same(targetOf(line('6-8', null, { percentOfTop: 0.85 }), null, 22), { calculated: true, kg: 22 });
});

test('the next weight the machine can make', () => {
  const stc = { ...newMachine('stc'), settings: [40, 43.75, 47.5], plates: [1.25], readings: [[15, 14.5], [25, 21.4], [40, 28.6], [47.5, 35]].map(([setting, kg]) => ({ setting, real: kg })) };
  same(nextWeight(null, 20, 1.25), { kg: 21.25 });
  assert.ok(nextWeight(stc, 28.6, 1).kg >= 29.6 && nextWeight(stc, 28.6, 1).kg < 32);
  same(nextWeight(stc, 35, 5), null);
  same(nextWeight({ ...newMachine('d'), kind: 'direct', settings: [20, 22.5, 25] }, 20, 1), { kg: 22.5 });
  same(nextWeight({ ...newMachine('d'), kind: 'direct' }, 20, 1), { kg: 21 });
});

test('a light week, and one after it that is just as light', () => {
  const light = (...kg) => lightWeeks(kg.map((k) => ({ kg: k })));
  same(light(...TARGETS), [false, false, false, false, true, false, false, false]);
  same(light(30, 25, 25, 31), [false, true, true, false]);
  same(light(null, 20, null, 18), [false, false, false, true]);
});

test('off until the person turns it on', async () => {
  const { app, train } = await start({ earning: {} });
  train(1, 8);
  assert.equal(app.earnedHtml(1, 0, 0), '');
});

test('Use changes the lower weeks only, and Undo brings them back', async () => {
  const { app, state, stored, train, targets } = await start();
  train(1, 8);
  assert.match(app.earnedHtml(1, 0, 0), /earned more: <strong>27\.5<\/strong> kg next time[\s\S]*Changes week 2\. Week 5 stays light\./);
  same(targets(), TARGETS); // nothing changes by itself
  app.useEarned(1, 0, 0);
  same(targets(), [25, 27.5, 27.5, 28.8, 25, 30, 31.3, 32.5]);
  assert.equal(stored.a.customExercises['2-0'][0].targetKg, 27.5);
  same(stored.a.earning[NAME].raised, { '2-0-0': { kg: 27.5, before: 26.3 } });
  assert.match(app.earnedHtml(1, 0, 0), /Week 2 is planned at <strong>27\.5<\/strong> kg\..*Undo/);
  app.undoEarned(1, 0, 0);
  same(targets(), TARGETS);
  same(state.earning[NAME].raised, {});
});

test('more than planned: the step goes on top of what was used', async () => {
  const { app, train, targets } = await start();
  train(1, 8, [{ weightUsed: '28' }, { weightUsed: '28' }, { weightUsed: '28' }]);
  app.useEarned(1, 0, 0);
  same(targets(), [25, 30.5, 30.5, 30.5, 25, 30.5, 31.3, 32.5]);
});

test('lighter than planned, or an older week, earns nothing', async () => {
  const { app, train } = await start();
  train(1, 8, [{ weightUsed: '20' }, { weightUsed: '20' }, { weightUsed: '20' }]);
  assert.equal(app.earnedHtml(1, 0, 0), '');
  train(2, 8);
  assert.notEqual(app.earnedHtml(2, 0, 0), '');
  train(3, 5);
  assert.equal(app.earnedHtml(2, 0, 0), '');
});

test('a later week only counts once a set is done, and the card says which week that is', async () => {
  const { app, state, train } = await start();
  train(1, 8);
  train(3, 5);
  assert.equal(app.earnedHtml(1, 0, 0), ''); // only opened
  same(app.earnedOn(1, 0, 0), { kind: 'later', exercise: NAME, week: 3 });
  state.logs['3-0-0'].sets.forEach((s) => { s.done = false; }); // unticked: the numbers stay
  assert.match(app.earnedHtml(1, 0, 0), /You've earned more: <strong>27\.5/);
  app.useEarned(1, 0, 0);
  assert.equal(state.customExercises['2-0'][0].targetKg, 27.5);
});

test('Not now stays, until the sets earn more than that', async () => {
  const { app, state, train } = await start();
  train(1, 8);
  app.keepWeight(1, 0, 0);
  assert.equal(app.earnedHtml(1, 0, 0), '');
  app.saveLog(1, 0, 0, 'rpe', '7', 0);
  assert.equal(state.logs['1-0-0'].keptAt, 27.5);
  assert.equal(app.earnedHtml(1, 0, 0), '');
  train(1, 8, [{ weightUsed: '28' }, { weightUsed: '28' }, { weightUsed: '28' }]);
  assert.match(app.earnedHtml(1, 0, 0), /30\.5/);
});

test('targets that are only in the note: the light week stays, and the old target is not shown any more', async () => {
  const { app, state, train, targets } = await start({ customExercises: block((i) => line(REPS[i], null, { note: `Target ${TARGETS[i]} kg. Elbow fixed.` })) });
  train(1, 8, [{ weightUsed: '25' }, { weightUsed: '25' }, { weightUsed: '25' }]);
  app.useEarned(1, 0, 0);
  same(targets(), [null, 27.5, null, null, null, null, null, null]);
  assert.equal(app.shownNote(state.customExercises['2-0'][0]), 'Elbow fixed.');
  assert.equal(app.shownNote(state.customExercises['3-0'][0]), 'Target 27.5 kg. Elbow fixed.');
  assert.match(state.customExercises['2-0'][0].note, /^Target 26\.3/); // only hidden
});

test('with an e1RM: the weeks get their own weight after a warning, the e1RM is kept, and they can go back to it', async () => {
  const { app, state, stored, train, targets } = await start({ customExercises: block(() => line('6-8', null)), e1rms: { [NAME]: 29.1 }, earning: { [NAME]: { on: true } } });
  train(1, 8);
  assert.match(app.earnedHtml(1, 0, 0), /won't follow the e1RM \(29\.1 kg\)/);
  app.useEarned(1, 0, 0);
  assert.ok(targets().slice(1).every((kg) => kg === Number(state.logs['1-0-0'].weightUsed) + 1));
  assert.equal(stored.a.e1rms[NAME], 29.1);
  train(2, 7); // trained: stays
  await app.openEditModal(1, 0, 0);
  await sleep(80);
  app.lowerRaisedWeeks();
  same(targets().map((kg) => kg !== null), [false, true, false, false, false, false, false, false]);
  same(stored.a.earning[NAME].raised, {});
});

test('a top set decides for its back-offs, which follow it', async () => {
  const lines = (i) => [line('5-6', 28 + i, { name: `${NAME} - top set`, sets: '1' }), line('8-10', null, { name: `${NAME} - back-off`, sets: '2', percentOfTop: 0.85 })];
  const { app, train, targets } = await start({ customExercises: block(lines) });
  train(1, 6, [{}]);
  assert.equal(app.earnedHtml(1, 0, 0), ''); // all sets have to
  train(1, 10, [{}, {}], 1);
  assert.equal(app.earnedHtml(1, 0, 1), '');
  app.useEarned(1, 0, 0);
  same(targets(0).slice(0, 4), [28, 30.5, 30.5, 31]);
  same(targets(1), Array(8).fill(null));
});

test('an accessory on an RPE progression can have it too; squat, bench and deadlift cannot', async () => {
  // The owner's Leg Press: the planned RPE is the limit.
  const press = (more) => ({ customExercises: block((i) => line(i < 4 ? '8-10' : '6-8', null, { name: 'Leg Press', intensity: 'RPE 7.5', rpe: 7.5, ...more })), earning: { 'Leg Press': { on: true } } });
  const { app, train, targets } = await start(press());
  train(1, 10, [{ weightUsed: '50', rpe: '8' }, { weightUsed: '50', rpe: '7' }, { weightUsed: '50' }]);
  assert.equal(app.earnedHtml(1, 0, 0), ''); // above RPE 7.5
  app.saveLog(1, 0, 0, 'rpe', '7.5', 0);
  app.useEarned(1, 0, 0);
  same(targets(), [null, ...Array(7).fill(51)]);
  // Nothing planned: 8.5. "RPE 8+": no limit.
  for (const [more, rpe, earns] of [[{ intensity: '', type: 'other', rpe: null }, '8.5', true], [{ intensity: '', type: 'other', rpe: null }, '9', false], [{ intensity: 'RPE 8+', rpe: 8 }, '9.5', true]]) {
    const other = await start(press(more));
    other.train(1, 10, [{ weightUsed: '50', rpe }, { weightUsed: '50' }, { weightUsed: '50' }]);
    assert.equal(other.app.earnedHtml(1, 0, 0) !== '', earns, `${more.intensity} ${rpe}`);
  }
  const squat = await start({ customExercises: block(() => line('5', 100, { name: 'Squat', lift: 'squat' })), earning: { Squat: { on: true } } });
  squat.train(1, 5);
  assert.equal(squat.app.earnedHtml(1, 0, 0), '');
});

test('choices from a file are checked', async () => {
  const { state } = await start({ earning: { A: { on: 'yes', step: '<b>', raised: { '"><': { kg: 1 }, '2-0-0': { kg: 5, before: 'x' } } }, B: null } });
  same(state.earning, { A: { on: false, step: null, raised: { '2-0-0': { kg: 5, before: null } } } });
});

// The owner's own example: 37.5 x 5 at RPE 9 is an e1RM of 44.8, so 5 at RPE 8 is 36.5. It turned out to be 35.
const fromE1rm = (more = {}) => ({ customExercises: block((i) => line(i < 4 ? '5-7' : '3-5', null, { intensity: 'RPE 8', rpe: 8 })), e1rms: { [NAME]: 44.8 }, earning: {}, ...more });
const lifted = (weightUsed, rpe) => [{ weightUsed, rpe }];

test('a lift at another weight than the e1RM gave: the weeks with the same reps follow it, and the e1RM stays', async () => {
  const { app, state, stored, train, targets } = await start(fromE1rm());
  train(1, 5, lifted('35', '8'));
  const { weeks } = app.fromLift(1, 0, 0);
  same(weeks.map((w) => [w.week, w.now, w.kg, w.pick]), [[2, 36.5, 35, true], [3, 36.5, 35, true], [4, 36.5, 35, true], [5, 38.5, 37, false], [6, 38.5, 37, false], [7, 38.5, 37, false], [8, 38.5, 37, false]]);
  assert.match(app.earnedHtml(1, 0, 0), /You did 35 kg × 5 at RPE 8\./);
  app.raiseWeeks(1, 0, 0, weeks.filter((w) => w.pick));
  same(targets(), [null, 35, 35, 35, null, null, null, null]);
  assert.equal(stored.a.e1rms[NAME], 44.8);
  assert.match(app.earnedHtml(1, 0, 0), /Weeks 2–4 changed\..*Undo/);
  // A week later it's heavier than planned: the adjusted weeks move again, and still go back to the e1RM.
  train(2, 5, lifted('35', '9'));
  same(app.fromLift(2, 0, 0).weeks.filter((w) => w.pick).map((w) => [w.week, w.kg]), [[3, 34], [4, 34]]);
  app.raiseWeeks(2, 0, 0, app.fromLift(2, 0, 0).weeks.filter((w) => w.pick));
  same(targets().slice(1, 4), [35, 34, 34]);
  same(state.earning[NAME].raised['3-0-0'], { kg: 34, before: null });
  app.undoEarned(2, 0, 0);
  same(targets().slice(1, 4), [35, 35, 35]);
  await app.openEditModal(2, 0, 0);
  await sleep(80);
  app.lowerRaisedWeeks();
  same(targets(), [null, 35, null, null, null, null, null, null]); // week 2 is trained
});

test('weeks left out are not asked about again for the same lift, until Undo', async () => {
  const { app, state, train } = await start(fromE1rm());
  train(1, 5, lifted('35', '8'));
  app.raiseWeeks(1, 0, 0, app.fromLift(1, 0, 0).weeks.slice(0, 2));
  app.setKept('1-0-0', { keptLift: '35 kg × 5 at RPE 8' }); // as useLift() does
  assert.match(app.earnedHtml(1, 0, 0), /Weeks 2 and 3 changed/);
  app.undoEarned(1, 0, 0);
  assert.equal(state.logs['1-0-0'].keptLift, undefined);
  assert.match(app.earnedHtml(1, 0, 0), /Adjust the coming weeks/);
});

test('the last week before the reps change adjusts the weeks after it', async () => {
  const { app, train } = await start(fromE1rm());
  train(4, 5, lifted('35', '8'));
  same(app.fromLift(4, 0, 0).weeks.map((w) => [w.week, w.kg, w.pick]), [[5, 37, true], [6, 37, true], [7, 37, true], [8, 37, true]]);
});

test('nothing is asked when the lift went as planned, has no RPE, or another target is in the way', async () => {
  const asks = async (sets, more, reps = 5) => { const { app, train } = await start(fromE1rm(more)); train(1, reps, sets); return app.earnedHtml(1, 0, 0) !== ''; };
  assert.equal(await asks(lifted('36.5', '8')), false);
  assert.equal(await asks(lifted('36.5', '8.5')), false); // half an RPE is within the guess
  assert.equal(await asks(lifted('36.5', '9')), true);
  assert.equal(await asks(lifted('35', '')), false);
  assert.equal(await asks(lifted('35', '8'), { e1rms: {} }), false);
  assert.equal(await asks(lifted('35', '8'), { customExercises: block(() => line('5-7', 36.5, { intensity: 'RPE 8', rpe: 8 })) }), false);
  // More reps with the planned weight: double progression, if that's on.
  assert.equal(await asks(lifted('36.5', '8'), {}, 7), true);
  assert.equal(await asks(lifted('36.5', '8'), { earning: { [NAME]: { on: true } } }, 6), false);
});

// 3 × 6-8 at RPE 8, which the e1RM puts at 17.5 kg. sets: [reps, rpe, weight].
const side = async (sets, { reps = '6-8', step = null, on = false, count = '3', whole = true, ...more } = {}) => {
  const { app } = await start({ customExercises: block(() => line(reps, null, { sets: count, intensity: 'RPE 8', rpe: 8 })), e1rms: { [NAME]: 22.3 }, earning: { [NAME]: { on, step, whole } }, ...more });
  const next = [];
  sets.forEach(([r, rpe, weightUsed = '17.5'], i) => {
    Object.entries({ weightUsed, repsDone: String(r), rpe }).forEach(([field, value]) => app.saveLog(1, 0, 0, field, value, i));
    next.push((on ? app.earnedOn(1, 0, 0)?.kg : null) ?? app.fromLift(1, 0, 0)?.weeks[0].kg ?? null);
  });
  return { app, next };
};

test('looking at all sets: the coming weeks follow them, and only once they are done', async () => {
  const next = async (...args) => (await side(...args)).next;
  same(await next([[8, '7.5'], [8, '7.5'], [6, '8']]), [null, null, null]); // the owner's own: stay
  same(await next([[8, '7.5'], [8, '7.5'], [8, '8']]), [null, null, 18.5]);
  same(await next([[8, '6'], [8, '6'], [8, '6']]), [null, null, 19.5]); // easy: two steps
  same(await next([[8, '6'], [8, '6'], [8, '6.5']]), [null, null, 18.5]);
  same(await next([[8, '6'], [8, '6'], [8, '']]), [null, null, 18.5]); // nobody knows
  same(await next([[8, '8'], [8, '8'], [8, '8.5']]), [null, null, null]);
  same(await next([[5, '9'], [6, '8'], [6, '8']]), [null, null, null]); // one bad set
  same(await next([[6, '8'], [6, '9'], [5, '9']]), [null, null, 17]);
  same(await next([[8, '8'], [5, '8'], [5, '8']]), [null, null, 17]); // two bad ones: down, however good the first was
  same(await next([[8, '8'], [8, '8'], [8, '8']], { step: 0.25 }), [null, null, 17.75]); // the person's own step, however small
  same(await next([[7, '8', '20'], [7, '8', '20'], [6, '8', '20']]), [null, null, 20]); // heavier than planned, and it went well
  same(await next([[8, '8'], [8, '8'], [6, '8', '15']]), [null, null, null]); // the last one lighter: the plan stays
  same(await next([[5, '9']], { count: '1' }), [16.5]); // the only set decides
});

test('without a range, the planned reps at the planned RPE are no reason for more', async () => {
  const next = async (sets) => (await side(sets, { reps: '6' })).next.at(-1);
  assert.equal(await next([[6, '8'], [6, '8'], [6, '8']]), null);
  assert.equal(await next([[6, '7'], [6, '7'], [6, '7.5']]), 18.5);
});

test('with more weight for reps turned on, the same rules count', async () => {
  same((await side([[8, '7.5'], [8, '7.5'], [6, '8']], { on: true })).next, [null, null, null]);
  same((await side([[8, '7.5'], [8, '7.5'], [8, '8']], { on: true })).next, [null, null, 18.5]);
  same((await side([[5, '9'], [5, '9'], [5, '9']], { on: true })).next, [null, null, 16.5]);
  const { app, next } = await side([[8, '6'], [8, '6'], [8, '6']], { on: true });
  same(next, [null, null, 19.5]);
  assert.match(app.earnedHtml(1, 0, 0), /two steps/);
});

test('the card says which sets it goes by, and why', async () => {
  const { app } = await side([[8, '7.5'], [8, '7.5'], [8, '8']]);
  assert.match(app.earnedHtml(1, 0, 0), /You did 17\.5 kg × 8 at RPE 7\.5, 7\.5, 8\. Every set reached the top, so one step up\./);
  const hard = await side([[5, '9'], [5, '9'], [6, '8']]);
  assert.match(hard.app.earnedHtml(1, 0, 0), /2 sets were too hard or under the planned reps, so less weight\./);
});

test('off until it is chosen: the first set decides, as before', async () => {
  same((await side([[8, '7.5'], [8, '7.5'], [6, '8']], { whole: false })).next, [19, 19, 19]);
  same((await side([[8, '6'], [8, '6'], [8, '6']], { whole: false, on: true })).next, [null, null, 18.5]); // one step
});

test('all sets, for an exercise without an e1RM: its own targets move, light weeks stay', async () => {
  const week1 = async (sets, make) => {
    const { app, state, targets } = await start({ customExercises: block(make), earning: { [NAME]: { whole: true, step: 2.5 } } });
    sets.forEach(([reps, rpe], i) => Object.entries({ weightUsed: '25', repsDone: String(reps), hold: '10', rpe }).forEach(([f, v]) => app.saveLog(1, 0, 0, f, v, i)));
    const weeks = app.fromLift(1, 0, 0)?.weeks.map((w) => [w.week, w.kg, w.pick]) ?? null;
    if (weeks) app.raiseWeeks(1, 0, 0, app.fromLift(1, 0, 0).weeks.filter((w) => w.pick));
    const after = targets();
    if (weeks) app.undoEarned(1, 0, 0);
    return { weeks, after, back: targets(), html: app.earnedHtml(1, 0, 0), state };
  };
  const up = await week1([[8, '7'], [8, '7'], [8, '7']]);
  same(up.weeks, [[2, 27.5, true]]);
  same(up.after, [25, 27.5, 27.5, 28.8, 25, 30, 31.3, 32.5]);
  same(up.back, TARGETS);
  same((await week1([[8, '7'], [8, '7'], [6, '7']])).weeks, null); // the plan goes on
  const down = await week1([[6, '8'], [6, '8'], [5, '8']]);
  same(down.weeks.map(([w, , pick]) => [w, pick]), [[2, true], [3, false], [4, false]]); // not the light week, nor other reps
  assert.ok(down.weeks.every(([, kg]) => kg < 25));
  // Beyond the RPE chart, and no weight planned: a step.
  const high = (i) => line('15-20', null, { intensity: '', type: 'other', rpe: null });
  same((await week1([[20, ''], [20, ''], [20, '']], high)).weeks[0], [2, 27.5, true]);
  const less = await week1([[14, ''], [14, ''], [15, '']], high);
  same(less.weeks[0], [2, 22.5, true]);
  assert.match(less.html, /You did 25 kg × 14, 14, 15\. 2 sets were[\s\S]*no weight yet/);
});

test('all sets: the back-offs count too, and the card waits for them', async () => {
  const lines = () => [line('5-6', 28, { name: `${NAME} - top set`, sets: '1' }), line('8-10', null, { name: `${NAME} - back-off`, sets: '2', percentOfTop: 0.85 })];
  const { app, train } = await start({ customExercises: block(lines), earning: { [NAME]: { whole: true, step: 1 } } });
  train(1, 6, [{ rpe: '7' }]);
  assert.equal(app.fromLift(1, 0, 0), null);
  train(1, 10, [{ rpe: '7' }, { rpe: '7' }], 1);
  assert.equal(app.fromLift(1, 0, 0).weeks[0].kg, 29);
  train(1, 7, [{ rpe: '7' }, { rpe: '7' }], 1);
  assert.ok(app.fromLift(1, 0, 0).weeks[0].kg < 28);
});

test('the smallest jump is what weights are rounded to, and the step', async () => {
  const next = async (sets, jump, more) => (await side(sets, { jumps: { [NAME]: jump }, ...more })).next.at(-1);
  const all = (reps, rpe) => [[reps, rpe], [reps, rpe], [reps, rpe]];
  assert.equal(await next(all(8, '8'), 1.25), 18.75);
  assert.equal(await next(all(8, '8'), 2.5), 20);
  assert.equal(await next(all(8, '8'), 2.5, { step: 1 }), 18.5); // a step of its own comes first
  assert.equal(await next(all(8, '8'), 1.25, { on: true }), 18.75);
  assert.equal(await next(all(5, '9'), 1.25), 16.25);
  assert.equal(await next([[8, '7.5']], 1.25, { whole: false }), 18.75); // the first set, as before
});

test('the choice is saved from the form and survives a file', async () => {
  const { app, state, stored } = await start({ earning: { [NAME]: { on: true, step: 2.5, whole: 'yes' } } });
  same(state.earning[NAME], { on: true, step: 2.5, raised: {} });
  app.saveEarning(NAME, false, true, 0.25);
  same(stored.a.earning[NAME], { raised: {}, on: false, step: 0.25, whole: true });
  same(app.cleanEarning(stored.a.earning)[NAME], { on: false, step: 0.25, whole: true, raised: {} });
});

test('Not now to a lift stays until the lift changes', async () => {
  const { app, state, train } = await start(fromE1rm());
  train(1, 5, lifted('35', '8'));
  app.keepWeight(1, 0, 0);
  assert.equal(app.earnedHtml(1, 0, 0), '');
  app.saveLog(1, 0, 0, 'hold', '9', 0);
  assert.equal(app.earnedHtml(1, 0, 0), '');
  app.saveLog(1, 0, 0, 'rpe', '9', 0);
  assert.match(app.earnedHtml(1, 0, 0), /at RPE 9/);
  assert.ok(state.logs['1-0-0'].keptLift);
});

test('adjusted weeks are the base for double progression, and back-offs follow them', async () => {
  const lines = () => [line('5-7', null, { name: `${NAME} - top set`, sets: '1', intensity: 'RPE 8', rpe: 8 }), line('8-10', null, { name: `${NAME} - back-off`, sets: '2', percentOfTop: 0.85 })];
  const { app, state, train } = await start(fromE1rm({ customExercises: block(lines), earning: { [NAME]: { on: true } } }));
  train(1, 5, lifted('35', '8'));
  app.raiseWeeks(1, 0, 0, app.fromLift(1, 0, 0).weeks.filter((w) => w.pick));
  assert.match(app.targetHtml(state.customExercises['2-0'], 1), /<strong>30<\/strong> kg real, 85% of top set/); // 85% of 35
  train(2, 7, lifted('35', '8'));
  train(2, 10, [{}, {}], 1);
  assert.match(app.earnedHtml(2, 0, 0), /earned more.*36<\/strong>/);
});

test('a back-off follows what the top set really was, once that is done', async () => {
  const lines = () => [line('5-7', null, { name: `${NAME} - top set`, sets: '1', intensity: 'RPE 8', rpe: 8 }), line('8-10', null, { name: `${NAME} - back-off`, sets: '2', percentOfTop: 0.85 })];
  const { app, state, train } = await start(fromE1rm({ customExercises: block(lines) }));
  assert.equal(app.greyFor(1, 0, 1, 0).weightUsed, '31');
  app.saveLog(1, 0, 0, 'weightUsed', '35', 0); // not done yet
  assert.equal(app.greyFor(1, 0, 1, 0).weightUsed, '31');
  train(1, 5, lifted('35', '8'));
  assert.equal(app.greyFor(1, 0, 1, 0).weightUsed, '30');
  assert.match(app.targetHtml(app.getExercises(1, 0), 1, 1, 0), /<strong>30<\/strong> kg real, 85% of the 35 kg you did/);
  assert.match(app.targetHtml(app.getExercises(2, 0), 1, 2, 0), /<strong>31<\/strong> kg real, 85% of top set/); // other weeks: the plan
  state.customExercises['1-0'][1].targetKg = 28; // its own target
  assert.equal(app.greyFor(1, 0, 1, 0).weightUsed, '28');
});

// An own progression that the exercise was connected to.
const follows = (method, group, more = {}) => {
  const scheme = { ...newScheme('own', 'Mine'), method };
  Object.assign(scheme.weeks[0].sessions[0].groups[0], { sets: 3, reps: { min: 6, max: 8 }, rpe: 7 });
  scheme.weeks = group.map((g, i) => ({ week: i + 1, sessions: [{ day: 1, groups: [{ ...scheme.weeks[0].sessions[0].groups[0], ...g }] }] }));
  return { schemes: [scheme], links: { [`ex-${slug(NAME)}`]: { schemeId: 'own' } }, ...more };
};
const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-');

test('Fixed weight and Maintenance never ask for another weight', async () => {
  for (const [method, asks] of [['double', true], ['fixed', false], ['maintenance', false]]) {
    const { app, train } = await start({ customExercises: block(() => line('6-8', 20)), ...follows(method, [{}]) });
    train(1, 8);
    assert.equal(app.earnedHtml(1, 0, 0) !== '', asks, method);
  }
});

test('hold time: work up to the longest hold, then the weight goes up and the hold starts over', async () => {
  const holds = [8, 10, 12, 15, 8, 10, 12, 15];
  const { app, state, train, targets } = await start({ customExercises: block((i) => line(`6-8 + ${holds[i]}s hold`, 20)), ...follows('time', holds.map((hold) => ({ hold }))) });
  const card = (week) => app.targetHtml(app.getExercises(week, 0), 0, week, 0);
  assert.match(card(1), /More weight at 15 s/);
  assert.equal(app.greyFor(1, 0, 0, 0).hold, ''); // nothing to beat yet, and the goal isn't what was done
  train(1, 8, [{ hold: '9' }, { hold: '8' }, { hold: '8' }]);
  assert.equal(app.earnedHtml(1, 0, 0), ''); // the week's hold, but not the longest
  assert.match(card(2), /Last hold 9, 8, 8 s, more weight at 15 s/);
  assert.equal(app.greyFor(2, 0, 0, 0).hold, '9');
  train(2, 6, [{ hold: '15' }, { hold: '15' }, { hold: '16' }]); // the lowest reps are enough
  assert.match(app.earnedHtml(2, 0, 0), /earned more: <strong>22\.5<\/strong>.*Every set was held for 15 s\. The hold starts over/s);
  app.useEarned(2, 0, 0);
  same(targets(), [20, 20, ...Array(6).fill(22.5)]);
  assert.match(card(3), /More weight at 15 s/);
  assert.equal(app.greyFor(3, 0, 0, 0).hold, '');
  assert.ok(state.logs['2-0-0']);
});
