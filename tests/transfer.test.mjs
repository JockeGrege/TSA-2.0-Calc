import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { originalLibrary } from '../library.js';
import { PROFILE_FIELDS, buildExport } from '../transfer.js';
import { profile, startApp } from './harness.mjs';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const program = JSON.parse(read('program_data.json'));
const scheme = (id, more = {}) => ({ id, name: id, category: 'armwrestling', method: 'double', rules: {}, weeks: [{ week: 1, sessions: [{ day: 0, groups: [{ kind: 'work', sets: 3, reps: { min: 6, max: 8 } }] }] }], updatedAt: 'a time', ...more });
const machine = (id) => ({ id, name: id, kind: 'measured', settings: [10, 20], plates: [1.25], readings: [{ setting: 10, real: 8 }], coefficients: null, fixed: [{ setting: 20, real: 15 }], note: 'mine', thumb: 'data:image/jpeg;base64,AA', picture: 'data:image/jpeg;base64,BB', updatedAt: 'a time' });

const armProfile = () => profile({
  name: 'AW',
  customExercises: { '1-0': [{ name: 'Back Pressure', sets: 3, reps: '6-8' }, { name: 'Rising', sets: 2, reps: '8-12' }] },
  logs: {
    '1-0-0': { weightUsed: '20', machine: 'cable', sets: [{ weightUsed: '20', repsDone: '8', done: true, machine: 'cable' }] },
    '1-0-1': { weightUsed: '10', sets: [{ weightUsed: '10', repsDone: '8', done: true, machine: 'old-gym' }] }
  },
  machines: { 'Back Pressure': 'cable' },
  links: { 'back-pressure': { schemeId: 'own-1', own: { '1-0-0': { rpe: { base: null, own: 8 } } } } },
  boardLayout: { 'back-pressure': { x: 1, y: 2 } },
  shareCode: 'secret-code',
  viewerEmails: ['coach@example.com']
});
const account = () => ({
  schemes: [scheme('own-1', { from: 'scheme-x' }), scheme('other-profile')],
  machines: [machine('cable'), machine('old-gym'), machine('unused')],
  details: { 'back-pressure': { name: 'Back Pressure', sides: 'each', note: 'elbow in', updatedAt: 'a time' }, 'not-here': { name: 'Not here', sides: 'each' } },
  colors: { groups: { original: 'red' }, schemes: { 'scheme-x': 'blue', 'other-profile': 'red' } }
});
const build = (p, { details, ...rest } = account()) => buildExport(p, 'AW', { ...rest, exercises: details }, program, 'now');

test('the file has the connections and everything they point to, and nothing the profile does not use', () => {
  const { file, missing } = build(armProfile());
  const p = armProfile();
  for (const field of ['links', 'machines', 'boardLayout', 'logs', 'customExercises']) assert.deepEqual(file[field], p[field]);
  assert.deepEqual(file.library.schemes.map((s) => s.id), ['own-1']);
  assert.deepEqual(file.library.machines.map((m) => m.id), ['cable', 'old-gym']); // old-gym: only in one logged set
  const { updatedAt, ...cable } = machine('cable');
  assert.deepEqual(file.library.machines[0], cable);
  assert.deepEqual(file.library.exercises, { 'back-pressure': { name: 'Back Pressure', sides: 'each', note: 'elbow in' } });
  assert.deepEqual(file.library.colors, { 'scheme-x': 'blue' });
  assert.deepEqual(missing, { schemes: 0, machines: 0 });
});

test('the share link and email addresses are never in the file', () => {
  assert.doesNotMatch(JSON.stringify(build(armProfile()).file), /secret-code|coach@example|updatedAt/);
});

test('what cannot be found is counted, but a progression of the original program is not missing', () => {
  const p = armProfile();
  p.links.rising = { schemeId: originalLibrary(program).schemes[0].id };
  assert.deepEqual(build(p, { ...account(), schemes: [], machines: [machine('cable')] }).missing, { schemes: 1, machines: 1 });
});

// The export once missed every field that was added after it was written.
test('every profile field the app loads is exported', () => {
  const body = read('app.js').match(/function applyProfileData\(data\) \{([\s\S]*?)\n\}/)[1];
  const loaded = [...new Set([...body.matchAll(/\bdata\.(\w+)/g)].map((m) => m[1]))];
  assert.ok(loaded.length > 8);
  assert.deepEqual(loaded.filter((f) => !PROFILE_FIELDS.includes(f)), []);
});

// Runs the app's own export and returns the file it would download, or null.
async function exported(id, { profiles, confirm = () => true, ...rest }, before = () => {}) {
  const { app, element } = await startApp({ profiles, ...account(), ...rest });
  let json = null;
  app.confirm = confirm;
  app.Blob = class { constructor([text]) { json = text; } };
  app.URL = { createObjectURL: () => '', revokeObjectURL() {} };
  app.document.createElement = () => ({ click() {} });
  app.document.body = { appendChild() {}, removeChild() {} };
  before(app);
  await app.exportProfileHandler(id);
  return { file: json && JSON.parse(json), toast: element('toast').textContent };
}

test('exporting the open profile includes an edit made just before', async () => {
  const { file, toast } = await exported('a', { profiles: { a: armProfile() } }, (app) => app.saveLog(1, 0, 0, 'repsDone', '7'));
  assert.equal(file.schemaVersion, 2);
  assert.equal(file.logs['1-0-0'].sets[0].repsDone, '7');
  assert.equal(file.links['back-pressure'].schemeId, 'own-1');
  assert.equal(toast, 'Profile exported, with 1 progression and 2 machines');
});

test('a profile that is not open is exported in full, also an old one without the newer fields', async () => {
  const { logs, ...old } = profile({ name: 'Old' });
  const profiles = { a: profile(), b: armProfile(), old };
  assert.equal((await exported('b', { profiles })).file.library.machines.length, 2);
  const { file } = await exported('old', { profiles });
  assert.deepEqual(file.logs, {});
  assert.ok(file.plateSettings); // an import asks for it
});

test('with something missing it asks first, and no means no file', async () => {
  let question = '';
  const { file } = await exported('a', { profiles: { a: armProfile() }, machines: [], confirm: (text) => { question = text; return false; } });
  assert.match(question, /2 machines that can't be found/);
  assert.equal(file, null);
});
