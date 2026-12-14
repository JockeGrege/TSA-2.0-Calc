import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profile, sleep, startApp } from './harness.mjs';

const block = (name, weight) => profile({
  name,
  maxes: { squat: { weight, reps: '1', rpe: '10', e1rm: null }, bench: {}, deadlift: {} },
  logs: { '1-0-0': { weightUsed: weight } }
});
const twoBlocks = () => ({ a: block('A', '100'), b: block('B', '200') });
const AFTER_SAVE = 900; // longer than the save delay plus the server's answer

for (const online of [true, false]) {
  for (const wait of [0, 1500]) {
    test(`switching ${wait} ms after an edit keeps both profiles intact (${online ? 'online' : 'offline'})`, async () => {
      const { app, state, stored } = await startApp({ profiles: twoBlocks(), online });
      app.saveLog(1, 0, 0, 'weightUsed', '111');
      await sleep(wait);
      await app.switchProfile('b');

      assert.equal(state.profileId, 'b');
      assert.equal(state.logs['1-0-0'].weightUsed, '200');

      app.saveLog(1, 0, 1, 'repsDone', '5');
      await sleep(AFTER_SAVE);
      assert.equal(stored.a.logs['1-0-0'].sets[0].weightUsed, '111');
      assert.equal(stored.a.logs['1-0-1'], undefined);
      assert.equal(stored.b.logs['1-0-0'].weightUsed, '200');
      assert.equal(stored.b.logs['1-0-1'].repsDone, '5');
      assert.equal(stored.b.maxes.squat.weight, '200');
    });
  }
}

test('an edit made while the next profile is still loading belongs to the old profile', async () => {
  const { app, state, stored } = await startApp({ profiles: twoBlocks(), slow: { b: 300 } });
  const switching = app.switchProfile('b');
  await sleep(50);
  assert.equal(state.profileId, 'a');
  app.saveLog(1, 0, 0, 'weightUsed', '111');
  await switching;
  await sleep(AFTER_SAVE);
  assert.equal(state.logs['1-0-0'].weightUsed, '200');
  assert.equal(stored.a.logs['1-0-0'].sets[0].weightUsed, '111');
  assert.equal(stored.b.logs['1-0-0'].weightUsed, '200');
});

test('the last of two quick switches wins, even if the first one loads later', async () => {
  const { app, state, element } = await startApp({ profiles: { ...twoBlocks(), c: block('C', '300') }, slow: { b: 200 } });
  app.switchProfile('b');
  await app.switchProfile('c');
  await sleep(300);
  assert.equal(state.profileId, 'c');
  assert.equal(state.logs['1-0-0'].weightUsed, '300');
  assert.equal(element('toast').textContent, 'Switched to: C');
});

test('tapping the active profile cancels a switch that is still loading', async () => {
  const { app, state } = await startApp({ profiles: twoBlocks(), slow: { b: 200 } });
  app.switchProfile('b');
  await app.switchProfile('a');
  await sleep(300);
  assert.equal(state.profileId, 'a');
  assert.equal(state.logs['1-0-0'].weightUsed, '100');
});

test('fields missing from the new profile do not carry over from the old one', async () => {
  const { app, state } = await startApp({ profiles: { a: block('A', '100'), b: { name: 'B' } } });
  await app.switchProfile('b');
  assert.equal(Object.keys(state.logs).length, 0);
  assert.equal(state.maxes.squat.weight, '');
});

for (const reset of ['resetAllData', 'resetProfileHandler']) {
  test(`an edit just before ${reset} does not undo the reset`, async () => {
    const { app, state, stored } = await startApp({ profiles: twoBlocks() });
    app.saveLog(1, 0, 0, 'weightUsed', '111');
    await app[reset]('a');
    await sleep(AFTER_SAVE);
    assert.deepEqual(stored.a.logs, {});
    assert.equal(Object.keys(state.logs).length, 0);
  });
}

test('an edit just before signing out is saved', async () => {
  const { app, stored } = await startApp({ profiles: twoBlocks() });
  app.saveLog(1, 0, 0, 'weightUsed', '111');
  await app.signOutHandler();
  assert.equal(stored.a.logs['1-0-0'].sets[0].weightUsed, '111');
  await sleep(AFTER_SAVE);
});

test('an edit just before deleting its profile does not bring the profile back', async () => {
  const { app, state, stored } = await startApp({ profiles: twoBlocks() });
  app.saveLog(1, 0, 0, 'weightUsed', '111');
  await app.deleteProfileHandler('a');
  await sleep(AFTER_SAVE);
  assert.deepEqual(Object.keys(stored), ['b']);
  assert.equal(state.profileId, 'b');
});

test('a waiting edit is saved at once when the app goes to the background', async () => {
  const { app, stored, fire } = await startApp({ profiles: twoBlocks() });
  app.saveLog(1, 0, 0, 'weightUsed', '111');
  app.document.visibilityState = 'hidden';
  fire('visibilitychange');
  assert.equal(stored.a.logs['1-0-0'].sets[0].weightUsed, '111');
});

test('changes from another device still arrive after an offline edit', async () => {
  const { app, state } = await startApp({ profiles: twoBlocks(), online: false });
  app.saveLog(1, 0, 0, 'weightUsed', '111');
  await sleep(700);
  await app.Firebase.saveProfileData('user', 'a', { rounding: 5 }, { waitForServer: false });
  await sleep(20);
  assert.equal(state.rounding, 5);
});

test('a duplicated profile has the program, but no maxes, logged sets or tracked lifts, and is not shared', async () => {
  const trackedLifts = { 'lift-1': { label: 'Front Squat', color: 'var(--chart-teal)' } };
  const customExercises = { '1-0': [{ name: 'Front Squat', sets: '3', reps: '5', trackedId: 'lift-1' }] };
  const original = { ...block('A', '100'), trackedLifts, customExercises, weekTitles: { 1: 'Intro' }, rounding: 5, shareCode: 'abc' };
  const { app, state, stored } = await startApp({ profiles: { a: original } });
  await app.duplicateProfileHandler('Copy');
  const copy = Object.values(stored).find((p) => p.name === 'Copy');
  assert.deepEqual(copy.customExercises, { '1-0': [{ name: 'Front Squat', sets: '3', reps: '5', trackedId: null }] });
  assert.deepEqual(copy.weekTitles, { 1: 'Intro' });
  assert.equal(copy.rounding, 5);
  assert.deepEqual(copy.logs, {});
  assert.deepEqual(copy.trackedLifts, {});
  assert.equal(copy.maxes.squat.weight, '');
  assert.ok(!copy.shareCode);
  // The original is untouched.
  assert.equal(state.customExercises['1-0'][0].trackedId, 'lift-1');
  assert.deepEqual(stored.a, original);
});

test('training data is not left on the device for the next account', async () => {
  const { app, saved } = await startApp({ profiles: twoBlocks(), device: { tsa9week_v1: '{"logs":{}}', other: 'kept' } });
  assert.equal(saved.tsa9week_v1, undefined); // a copy left by an earlier version
  assert.equal(saved.other, 'kept');
  app.saveLog(1, 0, 0, 'weightUsed', '111');
  await sleep(AFTER_SAVE);
  await app.resetProfileHandler('a');
  await app.signOutHandler();
  assert.equal(saved.tsa9week_v1, undefined);
});

test('warmups, open plate breakdowns and hidden charts stay behind when switching profile', async () => {
  const { app, state, stored } = await startApp({ profiles: twoBlocks() });
  const open = () => [state.warmups, state.plateBreakdownOpen, state.progressHiddenLifts].map((x) => Object.keys(x).length);
  state.warmups['1-0-0'] = { scheme: 'slow', targetWeight: 100, expanded: true };
  state.plateBreakdownOpen['main-1-0-0'] = true;
  state.progressHiddenLifts.squat = true;

  await app.Firebase.saveProfileData('user', 'a', { logs: { '1-0-0': { weightUsed: '105' } } }); // from another device
  assert.equal(state.logs['1-0-0'].weightUsed, '105');
  assert.deepEqual(open(), [1, 1, 1]);

  await app.switchProfile('b');
  assert.deepEqual(open(), [0, 0, 0]);
  assert.equal(stored.b.logs['1-0-0'].weightUsed, '200');
});
