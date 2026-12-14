import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profile, sleep, startApp } from './harness.mjs';

test('opens on Home with the active profile', async () => {
  const { state, element } = await startApp({ profiles: { a: profile({ name: 'Block A' }) } });
  assert.equal(state.view, 'home');
  assert.match(element('main').innerHTML, /Block A/);
});

test('a logged set is saved to the active profile', async () => {
  const { app, stored } = await startApp({ profiles: { a: profile() } });
  app.saveLog(1, 0, 0, 'weightUsed', '100');
  await sleep(700);
  assert.equal(stored.a.logs['1-0-0'].sets[0].weightUsed, '100');
});
