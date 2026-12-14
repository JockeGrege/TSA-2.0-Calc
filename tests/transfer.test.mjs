import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { originalLibrary } from '../library.js';
import { PROFILE_FIELDS, buildExport, cleanScheme, planImport } from '../transfer.js';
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
  links: { 'ex-back-pressure': { schemeId: 'own-1', own: { '1-0-0': { rpe: { base: null, own: 8 } } }, repeated: [3], from: 2 } },
  boardLayout: { 'ex-back-pressure': { x: 1, y: 2 }, 'block:accessory': { x: 0, y: 920 } },
  plateSettings: { barbellKg: 20 },
  shareCode: 'secret-code',
  viewerEmails: ['coach@example.com']
});
const account = () => ({
  schemes: [scheme('own-1', { from: 'scheme-x' }), scheme('other-profile')],
  machines: [machine('cable'), machine('old-gym'), machine('unused')],
  details: { 'ex-back-pressure': { name: 'Back Pressure', sides: 'each', note: 'elbow in', updatedAt: 'a time' }, 'not-here': { name: 'Not here', sides: 'each' } },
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
  assert.deepEqual(file.library.exercises, { 'ex-back-pressure': { name: 'Back Pressure', sides: 'each', note: 'elbow in' } });
  assert.deepEqual(file.library.colors, { 'scheme-x': 'blue' });
  assert.deepEqual(missing, []);
});

test("settings of the original program's exercises are in the file too", () => {
  const a = account();
  a.details['tsa-ex-leg-press-or-hack-squat'] = { name: 'Leg Press or Hack Squat', sides: 'each' };
  assert.ok(originalLibrary(program).exercises.some((e) => e.id === 'tsa-ex-leg-press-or-hack-squat'));
  assert.equal(build(armProfile(), a).file.library.exercises['tsa-ex-leg-press-or-hack-squat'].sides, 'each');
});

test('the share link and email addresses are never in the file', () => {
  assert.doesNotMatch(JSON.stringify(build(armProfile()).file), /secret-code|coach@example|updatedAt/);
});

test('what is missing is named by its exercise, only for exercises in the profile', () => {
  const p = armProfile();
  p.links['ex-rising'] = { schemeId: originalLibrary(program).schemes[0].id }; // part of the program, so never missing
  p.links['ex-gone'] = { schemeId: 'deleted' }; // an exercise that was taken out
  p.machines.Gone = 'deleted';
  assert.deepEqual(build(p, { ...account(), schemes: [], machines: [] }).missing, [
    { exercise: 'Back Pressure', kind: 'progression' }, { exercise: 'Back Pressure', kind: 'machine' }, { exercise: 'Rising', kind: 'machine' } // Rising: in a logged set
  ]);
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
  assert.equal(file.links['ex-back-pressure'].schemeId, 'own-1');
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

test('with something missing it says what and asks first, and no means no file', async () => {
  let question = '';
  const options = { profiles: { a: armProfile() }, schemes: [], confirm: (text) => { question = text; return false; } };
  assert.equal((await exported('a', options)).file, null);
  assert.match(question, /have been deleted[^]*• Back Pressure: its saved progression\n/);
  await exported('a', { ...options, online: false });
  assert.match(question, /aren't on this device[^]*connect to the internet/);
});

// ========== IMPORT ==========
const empty = () => ({ schemes: [], machines: [], exercises: {}, colors: {}, certain: true });
const full = () => { const { details, ...rest } = account(); return { ...rest, exercises: details, certain: true }; };
const file = () => JSON.parse(JSON.stringify(build(armProfile()).file));
const ids = () => { let n = 0; return () => `new-${++n}`; };
const afterImport = (plan, before = empty()) => ({
  schemes: [...before.schemes, ...plan.library.schemes], machines: [...before.machines, ...plan.library.machines],
  exercises: { ...before.exercises, ...plan.library.exercises }, colors: { schemes: { ...before.colors.schemes, ...plan.library.colors } }, certain: true
});

test('into an empty account and out again gives the same file', () => {
  const first = file();
  const plan = planImport(first, empty(), program, ids());
  const again = JSON.parse(JSON.stringify(buildExport({ ...first, ...plan.profile }, 'AW', afterImport(plan), program, 'now').file));
  first.library.schemes = first.library.schemes.map(cleanScheme);
  first.library.colors = { ...first.library.colors, 'own-1': 'blue' }; // it showed the colour of the one it started as
  first.library.schemes = first.library.schemes.map((s) => JSON.parse(JSON.stringify(s)));
  assert.deepEqual(again, first);
  assert.deepEqual(plan.report.added, { schemes: ['own-1'], machines: ['cable', 'old-gym'] });
});

test('into the account it came from adds nothing to the library', () => {
  const plan = planImport(file(), full(), program, ids());
  assert.deepEqual(plan.library, { schemes: [], machines: [], exercises: {}, colors: {} });
  assert.deepEqual(plan.report.same, { schemes: ['own-1'], machines: ['cable', 'old-gym'] });
});

test('what changed since becomes a copy, and the new profile points to it everywhere', () => {
  const mine = full();
  mine.machines[0].readings[0].real = 9;
  mine.schemes[0].weeks[0].sessions[0].groups[0].sets = 5;
  const untouched = structuredClone(mine);
  const { profile: p, library, report } = planImport(file(), mine, program, ids());
  assert.deepEqual(mine, untouched);
  const [s] = library.schemes;
  const [m] = library.machines;
  assert.equal(s.name, 'own-1 (imported)');
  assert.equal(s.weeks[0].sessions[0].groups[0].sets, 3);
  assert.equal(s.from, undefined); // the account has one that started there already
  assert.equal(library.colors[s.id], 'blue'); // so it has its colour itself
  assert.equal(m.name, 'cable (imported)');
  assert.equal(m.picture, 'data:image/jpeg;base64,BB');
  assert.ok(![...mine.schemes, ...mine.machines].some(({ id }) => id === s.id || id === m.id));
  assert.equal(p.links['ex-back-pressure'].schemeId, s.id);
  assert.deepEqual(p.links['ex-back-pressure'].own, { '1-0-0': { rpe: { base: null, own: 8 } } });
  assert.deepEqual(p.links['ex-back-pressure'].repeated, [3]);
  assert.equal(p.links['ex-back-pressure'].from, 2);
  assert.equal(p.machines['Back Pressure'], m.id);
  assert.equal(p.logs['1-0-0'].machine, m.id);
  assert.equal(p.logs['1-0-0'].sets[0].machine, m.id);
  assert.equal(p.logs['1-0-1'].sets[0].machine, 'old-gym');
  assert.deepEqual(report.copied, { schemes: ['own-1 (imported)'], machines: ['cable (imported)'] });

  const second = planImport(file(), afterImport({ library }, mine), program, ids());
  assert.deepEqual(second.library.schemes.concat(second.library.machines), [], 'importing the same file again uses the copies');
  assert.equal(second.profile.machines['Back Pressure'], m.id);
});

test('settings for every profile are only filled in where there are none', () => {
  const f = file();
  f.library.exercises = { 'ex-back-pressure': { name: 'Back Pressure', sides: 'each', note: 'from the file' } };
  const mine = full();
  mine.exercises = { 'ex-back-pressure': { name: 'Back Pressure', sides: 'both', note: '' } };
  assert.deepEqual(planImport(f, mine, program, ids()).library.exercises, { 'ex-back-pressure': { name: 'Back Pressure', note: 'from the file' } });
});

test('when the device may not know everything, nothing gets an id that could be taken', () => {
  const f = file();
  f.library.exercises = { 'ex-back-pressure': { name: 'Back Pressure', sides: 'each' } };
  const { library, profile: p, report } = planImport(f, { ...empty(), certain: false }, program, ids());
  assert.deepEqual([...library.schemes, ...library.machines].map((x) => x.id), ['new-1', 'new-2', 'new-3']);
  assert.equal(p.links['ex-back-pressure'].schemeId, 'new-1');
  assert.deepEqual(library.exercises, {});
  assert.equal(report.left, true);
});

test('a connection to something that is nowhere is left out and counted', () => {
  const f = file();
  f.library.schemes = [];
  f.library.machines = [];
  f.links['ex-rising'] = { schemeId: originalLibrary(program).schemes[0].id };
  const { profile: p, report } = planImport(f, empty(), program, ids());
  assert.deepEqual(Object.keys(p.links), ['ex-rising']);
  assert.deepEqual(p.machines, {});
  assert.deepEqual(report.broken, [{ exercise: 'Back Pressure', kind: 'progression' }, { exercise: 'Back Pressure', kind: 'machine' }, { exercise: 'Rising', kind: 'machine' }]);
});

test("a file can't bring in anything the app wouldn't make", () => {
  const bad = '"><img src=x onerror=alert(1)>';
  const f = file();
  f.library.schemes[0] = { ...scheme('own-1'), category: bad, method: 'constructor', rules: { increment: { min: bad, max: 2 }, maxRpe: bad }, weeks: [{ week: bad, sessions: [] }, { week: 1, sessions: [{ day: bad, groups: [{ kind: bad, sets: 1e9, rpe: bad, reps: { min: 1, max: bad }, extra: bad }, null] }] }] };
  f.library.schemes.push({ ...scheme(bad), name: 'x' }, scheme('tsa-scheme-deadlift'), null, 5);
  f.library.machines = [{ ...machine('cable'), thumb: `https://example.com/${bad}`, picture: 'data:image/svg+xml;base64,AA', settings: [bad, 10] }, machine('other-picture')];
  f.library.colors = { 'own-1': bad, 'scheme-x': 5 };
  f.library.exercises = { [bad]: { name: 'x', sides: 'each' }, 'ex-ok': { name: 'ok', sides: bad } };
  f.boardLayout = { [bad]: { x: 1, y: 1 }, 'ex-back-pressure': { x: bad, y: 1 }, 'ex-ok': { x: 1, y: 2, z: bad } };
  f.links['ex-back-pressure'].repeated = [bad, 0, 9, 2.5];
  f.links['ex-back-pressure'].from = bad;
  f.links['ex-back-pressure'].own = { [bad]: {}, '1-0-0': { kind: { base: bad, own: bad }, [bad]: { base: 1, own: 1 } } };
  f.links['ex-rising'] = null;
  const { library, profile: p } = planImport(f, empty(), program, ids());
  const { logs, ...connections } = p;
  assert.doesNotMatch(JSON.stringify([library, connections]), /onerror/);
  assert.ok([...library.schemes, ...library.machines].every((x) => /^(own-1|cable|new-\d)$/.test(x.id)));
  assert.deepEqual(library.schemes[0].weeks, [{ week: 1, sessions: [{ day: 1, groups: [{ kind: 'work', sets: null, reps: null, rpe: null }] }] }]);
  assert.deepEqual(p.boardLayout, { 'new-1': { x: 1, y: 1 }, 'ex-ok': { x: 1, y: 2 } }); // new-1: the progression that had the bad id
  for (const library of [null, [], 'x', { schemes: 'x', machines: {}, exercises: [], colors: 3 }]) planImport({ ...f, library, links: 'x', machines: [], boardLayout: 1, logs: { a: null, b: { sets: 'x' } } }, empty(), program, ids());
});

test('importing in the app: shown first, then the whole profile with its connections', async () => {
  const { app, state, stored, element } = await startApp({ profiles: { a: profile() } });
  await app.importParsedProfile(file());
  assert.equal(Object.keys(stored).length, 1, 'nothing is saved before the person agrees');
  assert.match(element('modal-body').innerHTML, /New: 1 progression and 2 machines/);
  element('confirm-import').onclick();
  await new Promise((r) => setTimeout(r, 30));
  const added = Object.values(stored)[1];
  assert.equal(added.name, 'AW (Imported)');
  assert.equal(added.links['ex-back-pressure'].schemeId, 'own-1');
  assert.equal(added.machines['Back Pressure'], 'cable');
  assert.equal(state.profiles.length, 2);
});

test('a file from before 1.8.1 is imported at once, one from a newer app not at all', async () => {
  const { app, stored } = await startApp({ profiles: { a: profile() } });
  const { library, links, machines, boardLayout, ...old } = file();
  await app.importParsedProfile({ ...old, schemaVersion: 1 });
  assert.deepEqual(Object.values(stored)[1].logs, old.logs);
  await app.importParsedProfile({ ...file(), schemaVersion: 3 });
  assert.equal(Object.keys(stored).length, 2);
});
