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
      assert.equal(stored.a.logs['1-0-0'].weightUsed, '111');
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
  assert.equal(stored.a.logs['1-0-0'].weightUsed, '111');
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
  assert.equal(stored.a.logs['1-0-0'].weightUsed, '111');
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
  assert.equal(stored.a.logs['1-0-0'].weightUsed, '111');
});

test('changes from another device still arrive after an offline edit', async () => {
  const { app, state } = await startApp({ profiles: twoBlocks(), online: false });
  app.saveLog(1, 0, 0, 'weightUsed', '111');
  await sleep(700);
  await app.Firebase.saveProfileData('user', 'a', { rounding: 5 }, { waitForServer: false });
  await sleep(20);
  assert.equal(state.rounding, 5);
});
