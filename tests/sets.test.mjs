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

test('reps make a set done with what is in grey; the best set is kept the old way too', async () => {
  const { app, state } = await start({ chosen: { 'Back Pressure': 'stc' } });
  app.saveLog(1, 0, 0, 'repsDone', '8', 0);
  assert.deepEqual(plain(state.logs['1-0-0']), { weightUsed: '40', repsDone: '8', rpe: '7', machine: 'stc', realKg: 28.6, sets: [{ repsDone: '8', done: true, weightUsed: '40', machine: 'stc', realKg: 28.6, hold: '10', rpe: '7' }] });
  app.saveLog(1, 0, 0, 'weightUsed', '47.5', 1); // only a weight: not done, so it doesn't count yet
  assert.equal(state.logs['1-0-0'].weightUsed, '40');
  app.saveLog(1, 0, 0, 'repsDone', '6', 1);
  assert.equal(state.logs['1-0-0'].weightUsed, '47.5');
  assert.equal(app.computeLiftProgress('bp')[1].value, app.estimate1RM(35, 6, 7));
  app.saveLog(1, 0, 0, 'repsDone', '', 1);
  assert.equal(state.logs['1-0-0'].weightUsed, '40');
});

test('what you typed stays, and a field you empty after that stays empty', async () => {
  const { app, state } = await start();
  app.saveLog(1, 0, 0, 'rpe', '9', 0);
  app.saveLog(1, 0, 0, 'repsDone', '8', 0);
  const set = () => plain(state.logs['1-0-0'].sets[0]);
  assert.deepEqual([set().rpe, set().hold], ['9', '10']);
  app.saveLog(1, 0, 0, 'hold', '', 0);
  app.saveLog(1, 0, 0, 'repsDone', '7', 0);
  assert.ok(!set().hold);
});

test('emptying every set leaves no log', async () => {
  const { app, state } = await start();
  app.saveLog(1, 0, 0, 'weightUsed', '20', 2);
  assert.equal(state.logs['1-0-0'].sets.length, 3);
  app.saveLog(1, 0, 0, 'weightUsed', '', 2);
  assert.equal(state.logs['1-0-0'], undefined);
});

test('an older log, also an imported one, shows every planned set filled in, and is only changed by the person', async () => {
  const old = { weightUsed: '120', repsDone: '8', rpe: '6' };
  const { app, state } = await start({ logs: { '1-0-0': old } });
  const html = app.setsHtml(1, 0, 0, app.getExercises(1, 0));
  assert.equal(html.match(/data-set=/g).length, 3);
  assert.equal(html.match(/value="120"/g).length, 3);
  assert.equal(html.match(/aria-pressed="true"/g).length, 3);
  assert.deepEqual(plain(state.logs['1-0-0']), old);
  app.saveLog(1, 0, 0, 'repsDone', '6', 2);
  assert.deepEqual(plain(state.logs['1-0-0']), { ...old, sets: [{ ...old, done: true }, { ...old, done: true }, { ...old, repsDone: '6', done: true }] });
});

test('an older log with both arms, with a total, and with only an RPE', async () => {
  const { app } = await start({
    lines: [line('AW Rising (left arm first)', { sets: '2' }), line('Pull-ups', { sets: '', reps: '20' }), line('Rows')],
    logs: { '1-0-0': { weightUsed: '20', repsDone: '8' }, '1-0-1': { weightUsed: '80', repsDone: '20' }, '1-0-2': { rpe: '7' } }
  });
  assert.deepEqual(plain(app.loggedSets('1-0-0')), Array(2).fill({ weightUsed: '20', repsDone: '8', right: '8', done: true }));
  assert.equal(app.totalText(1, 0, 1), '20 of 20 reps');
  assert.equal(app.setsHtml(1, 0, 1, app.getExercises(1, 0)).match(/data-set=/g).length, 1);
  assert.ok(app.loggedSets('1-0-2').every((s) => !s.done));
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
  assert.deepEqual(plain(state.logs['1-0-0']), { weightUsed: '20', repsDone: '9', rpe: '7', sets: [{ repsDone: '11', right: '9', done: true, weightUsed: '20', rpe: '7' }] });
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

const rowsOn = (app, ex = 0) => app.setsHtml(1, 0, ex, app.getExercises(1, 0)).match(/data-set=/g).length;

test('a total for the day: the next row when a set is done, and it can be removed', async () => {
  const { app, state } = await start({ lines: [line('Pull-ups', { sets: '', reps: '20', targetKg: null })] });
  app.goToWeekDay(1, 0);
  const grey = (set) => app.greyFor(1, 0, 0, set).repsDone;
  assert.equal(rowsOn(app), 1);
  assert.equal(grey(0), '20');
  app.saveLog(1, 0, 0, 'repsDone', '11', 0);
  app.goToWeekDay(1, 0); // opened again: what's left is there to fill in
  assert.equal(rowsOn(app), 1);
  app.goHome();
  assert.equal(rowsOn(app), 2);
  assert.equal(grey(1), '9');
  app.goToWeekDay(1, 0);
  app.addSet(1, 0, 0);
  assert.deepEqual([grey(1), grey(2)], ['5', '4']);
  app.saveLog(1, 0, 0, 'repsDone', '9', 1);
  assert.equal(app.totalText(1, 0, 0), '20 of 20 reps');
  assert.equal(grey(2), ''); // reached: nothing more to suggest
  app.removeSet(1, 0, 0);
  app.removeSet(1, 0, 0);
  assert.equal(rowsOn(app), 1);
  assert.equal(state.logs['1-0-0'].sets.length, 1);
  assert.doesNotMatch(app.setButtonsHtml(1, 0, 0, app.getExercises(1, 0)[0]), /Remove/);
});

test('an added row counts once when it is filled in, and is removed before any planned one', async () => {
  const { app, state } = await start();
  app.goToWeekDay(1, 0);
  for (const i of [0, 1, 2]) app.saveLog(1, 0, 0, 'repsDone', '8', i);
  app.addSet(1, 0, 0);
  app.saveLog(1, 0, 0, 'repsDone', '7', 3);
  assert.equal(rowsOn(app), 4);
  app.saveLog(1, 0, 0, 'repsDone', '', 3);
  app.saveLog(1, 0, 0, 'weightUsed', '', 3);
  app.removeSet(1, 0, 0);
  assert.equal(rowsOn(app), 3);
  assert.equal(state.logs['1-0-0'].sets.length, 3);
});

test('a change made by an app from before there were sets goes to the best set', async () => {
  const sets = [{ weightUsed: '40', repsDone: '8', done: true }, { weightUsed: '35', repsDone: '8', done: true }];
  const { app, state } = await start({ logs: { '1-0-0': { weightUsed: '50', repsDone: '6', sets } } });
  assert.deepEqual(plain(app.loggedSets('1-0-0')).map((s) => `${s.weightUsed}x${s.repsDone}`), ['50x6', '35x8']);
  app.saveLog(1, 0, 0, 'rpe', '8', 1);
  assert.equal(state.logs['1-0-0'].weightUsed, '50');
  state.logs['1-0-0'] = { weightUsed: '35', repsDone: '8', sets }; // any set that's done: not a change
  assert.deepEqual(plain(app.loggedSets('1-0-0')), sets);
});

test('an older log is written out before the plan changes', async () => {
  const { app, state } = await start({ lines: [line('Pull-ups', { sets: '', reps: '20' })], logs: { '1-0-0': { repsDone: '20' } } });
  app.writeOutSets('1-0-0');
  app.setExercises(1, 0, [line('Pull-ups', { sets: '4', reps: '5' })]);
  assert.deepEqual(plain(app.loggedSets('1-0-0')), [{ repsDone: '20', done: true }]);
  assert.equal(state.logs['1-0-0'].repsDone, '20');
});

test('the best set without a weight or a measured machine: the heaviest, then the most reps', async () => {
  const { app, state } = await start({ lines: [line('Dips', { targetKg: null })] });
  app.saveLog(1, 0, 0, 'repsDone', '5', 0);
  app.saveLog(1, 0, 0, 'repsDone', '12', 1);
  assert.equal(state.logs['1-0-0'].repsDone, '12');
});

test('both arms turned on later: a set that was done stays done', async () => {
  const { app, state } = await start({ lines: [line('Rise (left arm first)')], logs: { '1-0-0': { weightUsed: '20', repsDone: '8', sets: [{ weightUsed: '20', repsDone: '8', done: true }] } } });
  app.saveLog(1, 0, 0, 'repsDone', '9', 0);
  assert.deepEqual(plain(state.logs['1-0-0'].sets), [{ weightUsed: '20', repsDone: '9', right: '8', done: true }]);
});

test('odd numbers of sets from a file do not freeze or hide anything', async () => {
  const { app } = await start({ lines: [line('A', { sets: '-2' }), line('B', { sets: '1e9999' }), line('C', { sets: '99999999' })], logs: { '1-0-0': { weightUsed: '100', repsDone: '5' }, '1-0-1': { sets: Array(30000).fill({}) } } });
  assert.equal(rowsOn(app, 0), 2); // a total of 8, 5 done
  assert.equal(app.loggedSets('1-0-0')[0].weightUsed, '100');
  assert.equal(rowsOn(app, 1), 50);
  assert.equal(rowsOn(app, 2), 30);
});

test('only the right arm filled in: kept, and no number made up for the left', async () => {
  const { app, state } = await start({ lines: [line('AW Rising (left arm first)')] });
  app.saveLog(1, 0, 0, 'right', '9', 0);
  assert.deepEqual(plain(state.logs['1-0-0']), { sets: [{ right: '9' }] });
});

test('a change made by an older app only touches what it changed', async () => {
  const { app, state } = await start({ lines: [line('Rise (left arm first)')] });
  const read = (log) => { state.logs['1-0-0'] = log; return plain(app.loggedSets('1-0-0')); };
  const arms = { weightUsed: '20', repsDone: '11', right: '9', hold: '10', done: true };
  assert.deepEqual(read({ weightUsed: '20', repsDone: '9', rpe: '8', sets: [arms] }), [{ ...arms, rpe: '8' }]);
  assert.deepEqual(read({ weightUsed: '20', repsDone: '7', sets: [arms] }), [{ ...arms, repsDone: '7', right: '7' }]);
  assert.deepEqual(read({ weightUsed: '', repsDone: '', rpe: '', sets: [arms] }), [{ hold: '10' }]);
  assert.deepEqual(read({ repsDone: '8', sets: [{ weightUsed: '40', hold: '12' }] }), [{ weightUsed: '40', hold: '12', repsDone: '8', done: true, right: '8' }]);
  const zero = { ...arms, weightUsed: '0', machine: 'x', realKg: 0 };
  assert.deepEqual(read({ weightUsed: '0', repsDone: '9', machine: 'x', realKg: 0, sets: [zero] }), [zero]);
});

test('added rows are forgotten when the day is reset', async () => {
  const { app } = await start();
  app.goToWeekDay(1, 0);
  app.addSet(1, 0, 0);
  assert.equal(app.rowCount(1, 0, 0), 4);
  app.setExercises(1, 0, [line('Back Pressure', { sets: '2' })]);
  assert.equal(app.rowCount(1, 0, 0), 2);
});

test('progress: the best of all sets, with the weaker arm, also after an older log', async () => {
  const { app, state } = await start({ lines: [line('Rise (left arm first)', { trackedId: 'rise' })] });
  state.trackedLifts = { rise: { label: 'Rise', color: '#fff' } };
  state.logs['1-0-0'] = { sets: [{ weightUsed: '20', repsDone: '12', right: '6', done: true }, { weightUsed: '20', repsDone: '9', right: '9', done: true }, { weightUsed: '90', repsDone: '9', right: '9' }] };
  const point = app.computeLiftProgress('rise')[1];
  assert.equal(point.set, 1);
  assert.equal(point.value, app.estimate1RM(20, 9, null));
  state.logs['1-0-0'] = { weightUsed: '20', repsDone: '8', rpe: '8' };
  assert.equal(app.computeLiftProgress('rise')[1].value, app.estimate1RM(20, 8, 8));
});

test('the program table: every set, a line for each weight, and nothing raw from a file', async () => {
  const { app } = await start();
  const set = (weightUsed, repsDone, more = {}) => ({ weightUsed, repsDone, done: true, ...more });
  const lines = (sets) => plain(app.loggedLines(sets)).map((l) => Object.values(l).join(' | ').replace(/<small>/g, ' ').replace(/<[^>]+>/g, ''));
  assert.deepEqual(lines([set('40', '8', { rpe: '7' }), set('40', '6', { rpe: '8' }), set('35', '8')]), ['40 | 8, 6 | 7 8', '35 | 8 | —']);
  assert.deepEqual(lines([set('20', '11', { right: '9', hold: '10' }), { weightUsed: '25' }]), ['20 | 11/9 hold 10 s | —']);
  assert.deepEqual(lines([{ weightUsed: '25' }]), ['25 | — | —']);
  assert.deepEqual(lines([]), []);
  const bad = '<img src=x>';
  assert.doesNotMatch(JSON.stringify(app.loggedLines([set(bad, bad, { right: bad, hold: bad, rpe: bad })])) + app.loggedSetHtml(set(bad, bad, { right: bad, hold: bad, rpe: bad })), /<img/);
});
