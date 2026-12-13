import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profile, startApp } from './harness.mjs';

// Shared profiles and imported files are written by other people. Every special character must come out escaped.
const MARK = `Q"Q<Q>Q'Q`;
const UNESCAPED = /Q["<>']Q/;

const hostile = () => profile({
  name: MARK,
  rounding: MARK,
  maxes: Object.fromEntries(['squat', 'bench', 'deadlift'].map((lift) => [lift, { weight: `100${MARK}`, reps: `1${MARK}`, rpe: MARK, e1rm: MARK }])),
  customExercises: {
    '1-0': [
      { name: `Squat ${MARK}`, sets: MARK, reps: MARK, intensity: MARK, note: MARK, type: 'percentage', percent: 0.8, lift: 'squat' },
      { name: MARK, sets: MARK, reps: MARK, intensity: MARK, note: MARK, type: 'rpe', rpe: MARK, lift: null, trackedId: 'row-123' },
      { name: MARK, type: 'percentage', percent: MARK, lift: 'bench', trackedId: `x${MARK}` }
    ]
  },
  logs: Object.fromEntries([0, 1, 2].map((i) => [`1-0-${i}`, { weightUsed: `100${MARK}`, repsDone: `5${MARK}`, rpe: MARK }])),
  trackedLifts: {
    'row-123': { label: MARK, color: MARK, isMain: true },
    [`x${MARK}`]: { label: 'Bad id', color: 'red', isMain: true }
  },
  weekTitles: { 1: MARK },
  linkSharing: true,
  viewerEmails: [MARK],
  plateSettings: {
    barbellKg: MARK, barbellLb: MARK, collars: MARK,
    platesKg: { 25: { count: MARK, unlimited: false }, 20: { count: MARK, unlimited: false } },
    platesLb: { 45: { count: MARK, unlimited: false } }
  }
});

function checkEveryScreen(app, state, element) {
  const check = (where, id = 'main') => {
    const html = element(id).innerHTML;
    assert.ok(html.length > 0, `${where} rendered nothing`);
    assert.doesNotMatch(html, UNESCAPED, where);
  };
  state.currentWeek = 1;
  state.currentDayIdx = 0;
  state.tableViewWeek = 1;
  state.plateCalcWeight = `100${MARK}`;
  state.rpeCalc.weight = `100${MARK}`;
  state.warmupCalc.targetWeight = `100${MARK}`;
  app.generateWarmup(1, 0, 0, 'fast', 100);
  state.warmups['1-0-0'].targetWeight = `100${MARK}`;
  state.plateBreakdownOpen['main-1-0-0'] = true;
  for (const trackSbd of [true, false]) {
    state.trackSbd = trackSbd;
    for (const view of ['home', 'setup', 'week', 'day', 'table', 'progress', 'profiles', 'plates', 'rpe-calc', 'warmup-calc']) {
      state.view = view;
      app.render();
      check(`${view} (trackSbd ${trackSbd})`);
    }
    for (const [name, open] of Object.entries({
      'tracked lifts': () => app.openManageTrackedLiftsModal(),
      'progress point': () => app.showProgressPointDetail('row-123', 1),
      'progress point, nothing logged': () => app.showProgressPointDetail('row-123', 2),
      'edit exercise': () => app.openEditModal(1, 0, 1),
      'add exercise': () => app.openAddModal(1, 0),
      'plate settings': () => app.openPlateSettingsModal(),
      'plate count': () => app.openPlateCountModal(25, false)
    })) {
      element('modal-body').innerHTML = '';
      open();
      check(`${name} modal (trackSbd ${trackSbd})`, 'modal-body');
    }
  }
}

test('special characters in an own (e.g. imported) profile are shown as text everywhere', async () => {
  const { app, state, element } = await startApp({ profiles: { a: hostile() } });
  checkEveryScreen(app, state, element);
  await app.openShareModal('a');
  assert.doesNotMatch(element('modal-body').innerHTML, UNESCAPED, 'share modal');
});

test('special characters in a shared profile are shown as text to the coach', async () => {
  const { app, state, element } = await startApp({ profiles: { a: hostile() }, search: '?shareUid=athlete&shareProfile=a' });
  assert.equal(state.readOnly, true);
  checkEveryScreen(app, state, element);
});

test('tracked lifts keep valid ids and colors, and lose invalid ones', async () => {
  const { state } = await startApp({ profiles: { a: profile({
    trackedLifts: {
      'front-squat-123': { label: 'Front Squat', color: 'var(--chart-blue)', isMain: true },
      'row-456': { label: 'Row', color: 'red;background:url(https://example.com)' },
      "x');alert(1);('": { label: 'Bad', color: 'var(--chart-blue)' }
    }
  }) } });
  assert.deepEqual(Object.keys(state.trackedLifts), ['front-squat-123', 'row-456']);
  assert.deepEqual({ ...state.trackedLifts['front-squat-123'] }, { label: 'Front Squat', color: 'var(--chart-blue)', isMain: true });
  assert.match(state.trackedLifts['row-456'].color, /^var\(--chart-[a-z]+\)$/);
});

test('plate settings survive loading unchanged', async () => {
  const plateSettings = {
    barbellKg: 15, barbellLb: 35, collars: true,
    platesKg: { 25: { count: 4, unlimited: false }, 20: { count: 0, unlimited: true } },
    platesLb: { 45: { count: 2, unlimited: false } }
  };
  const { state } = await startApp({ profiles: { a: profile({ plateSettings }) } });
  const loaded = JSON.parse(JSON.stringify(state.plateSettings));
  assert.equal(loaded.barbellKg, 15);
  assert.equal(loaded.collars, true);
  assert.deepEqual(loaded.platesKg[25], { count: 4, unlimited: false });
  assert.deepEqual(loaded.platesLb[45], { count: 2, unlimited: false });
});

test('a name with quotes and < is stored as typed and shown as text', async () => {
  const name = 'Pause "Comp" Squat <3 s';
  const { app, state, element } = await startApp({ profiles: { a: profile({ customExercises: { '1-0': [{ name, type: 'other' }] } }) } });
  Object.assign(state, { currentWeek: 1, currentDayIdx: 0, view: 'day' });
  app.render();
  assert.ok(element('main').innerHTML.includes('Pause &quot;Comp&quot; Squat &lt;3 s'));
  assert.equal(state.customExercises['1-0'][0].name, name);
});
