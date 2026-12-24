import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test('the Android build has every file the app loads', () => {
  const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
  const packed = read('scripts/build-www.mjs').match(/WEB_FILES = \[(.*?)\]/s)[1].match(/[\w.-]+(?=')/g);
  for (const file of packed.filter((name) => name.endsWith('.js'))) {
    const loaded = [...read(file).matchAll(/(?:from|import\()\s*'\.\/([\w.-]+)'/g)].map((m) => m[1]);
    for (const name of loaded) assert.ok(packed.includes(name), `${file} loads ${name}, which isn't in WEB_FILES`);
  }
  assert.ok(packed.includes('board.css')); // board.js adds it to the page itself
});
