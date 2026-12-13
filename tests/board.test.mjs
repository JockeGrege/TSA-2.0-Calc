import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildGraph, organize } from '../board.js';
import { copyScheme, newScheme, ruleText } from '../library.js';

const PROGRAM = JSON.parse(readFileSync(new URL('../program_data.json', import.meta.url), 'utf8'));
const aw = (name, reps) => ({ name, sets: '3', reps, intensity: 'RPE 8', type: 'rpe', rpe: 8, lift: null });
const day = PROGRAM[1].days[1].exercises.filter((e) => e.name === 'Deadlift');
const PROFILE = { customExercises: { '1-1': [...day, aw('AW Back Pressure', '6-8 + 10s hold'), aw('AW Side Pressure', '6-8 + 10s hold')] } };

const boxes = ({ exercises, schemes, positions }) => [...exercises.map((e) => ({ id: e.id, h: 64 })), ...schemes.map((x) => ({ id: x.id, h: 104 }))].map((b) => ({ ...b, ...positions[b.id] }));
function assertNoOverlap(graph) {
  const all = boxes(graph);
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
    const overlap = a.x < b.x + 250 && b.x < a.x + 250 && a.y < b.y + b.h && b.y < a.y + a.h;
    assert.ok(!overlap, `${a.id} and ${b.id} overlap`);
  }));
}

test('every card has its own place, and every arrow has both its cards', () => {
  for (const everything of [false, true]) {
    const graph = buildGraph(PROFILE, PROGRAM, { everything, ownSchemes: [newScheme('mine', 'Mine')] });
    assertNoOverlap(graph);
    graph.links.forEach((l) => assert.ok(graph.positions[l.exerciseId] && graph.positions[l.schemeId], l.exerciseId));
  }
});

test('moved cards stay where they were put, and a new card never lands on one', () => {
  const first = buildGraph(PROFILE, PROGRAM);
  const free = buildGraph(PROFILE, PROGRAM, { ownSchemes: [newScheme('mine', 'Mine')] }).positions.mine;
  const saved = { ...first.positions, 'ex-aw-back-pressure': free }; // moved to exactly where the new card would go
  const graph = buildGraph(PROFILE, PROGRAM, { ownSchemes: [newScheme('mine', 'Mine')], saved });
  assert.deepEqual(graph.positions['ex-aw-back-pressure'], free);
  assert.notDeepEqual(graph.positions.mine, free);
});

test('Organize lines cards up in the nearest rows and columns, without stacking any', () => {
  const graph = buildGraph(PROFILE, PROGRAM, { everything: true });
  graph.positions['ex-aw-back-pressure'] = { x: 31, y: 140 };
  graph.positions['ex-aw-side-pressure'] = { x: 12, y: 133 }; // almost on top of each other
  const positions = organize(graph.positions, graph.schemes);
  assertNoOverlap({ ...graph, positions });
  boxes({ ...graph, positions }).forEach((b) => {
    assert.equal(b.x % 360, 0, b.id);
    assert.equal((b.y + b.h / 2) % 124, 0, b.id);
  });
  assert.equal(positions['ex-aw-side-pressure'].x, 0);
  assert.deepEqual(organize(positions, graph.schemes), positions); // already organized: nothing moves
});

test('exercises with the same progression share a symbol, others have none', () => {
  const { symbols, links } = buildGraph(PROFILE, PROGRAM);
  const scheme = links.find((l) => l.exerciseId === 'ex-aw-back-pressure').schemeId;
  assert.deepEqual(Object.keys(symbols), [scheme]);
});

test('originals the profile does not use are only shown on request, marked as unused', () => {
  const without = { customExercises: Object.fromEntries(Object.entries(PROGRAM).flatMap(([w, x]) => x.days.map((d, i) => [`${w}-${i}`, d.exercises.filter((e) => e.name !== 'Pull-ups')]))) };
  assert.ok(!buildGraph(without, PROGRAM).exercises.some((e) => e.name === 'Pull-ups'));
  assert.equal(buildGraph(without, PROGRAM, { everything: true }).exercises.find((e) => e.name === 'Pull-ups').unused, true);
});

test('a rule is written out in words', () => {
  assert.equal(ruleText({ increment: { min: 1, max: 2.5 }, maxRpe: 8.5, earnedBy: 'allSets' }), 'Add 1–2.5 kg when all sets reach the top of the rep range. Stay at or below RPE 8.5.');
});

test('an edited progression takes the place of the worked-out one, and goes back when the exercises do', () => {
  const before = buildGraph(PROFILE, PROGRAM);
  const worked = before.links.find((l) => l.exerciseId === 'ex-aw-back-pressure').schemeId;
  const mine = { ...copyScheme(before.schemes.find((s) => s.id === worked), 'mine', 'Mine'), from: worked };
  const links = { 'ex-aw-back-pressure': { schemeId: 'mine' }, 'ex-aw-side-pressure': { schemeId: 'mine' } };
  const after = buildGraph({ ...PROFILE, links }, PROGRAM, { ownSchemes: [mine] });
  assert.ok(!after.schemes.some((s) => s.id === worked));
  assert.deepEqual(after.positions.mine, before.positions[worked]);
  assert.equal(after.schemes.length, before.schemes.length);
  assert.ok(buildGraph(PROFILE, PROGRAM, { ownSchemes: [mine] }).schemes.some((s) => s.id === worked));
});

test('a filter hides cards without moving the others, and shows what they are connected to', () => {
  const all = buildGraph(PROFILE, PROGRAM);
  const some = buildGraph(PROFILE, PROGRAM, { show: 'armwrestling' });
  assert.deepEqual(some.positions, all.positions);
  assert.equal(all.hidden.size, 0);
  assert.ok(some.hidden.has('tsa-ex-deadlift') && !some.hidden.has('ex-aw-back-pressure'));
  const linked = buildGraph({ ...PROFILE, links: { 'ex-aw-back-pressure': { schemeId: 'tsa-scheme-deadlift' } } }, PROGRAM, { show: 'armwrestling' });
  assert.ok(!linked.hidden.has('tsa-scheme-deadlift'));
});

test('an archived progression is hidden, unless an exercise still follows it', () => {
  const ownSchemes = [{ ...newScheme('old', 'Old'), archived: true }];
  const hidden = (options, links) => buildGraph({ ...PROFILE, links }, PROGRAM, { ownSchemes, ...options }).hidden.has('old');
  assert.ok(hidden({}) && hidden({ show: 'all' }) && hidden({ show: 'unused' }));
  assert.ok(!hidden({ show: 'archived' }));
  assert.ok(!hidden({}, { 'ex-aw-back-pressure': { schemeId: 'old' } }));
});

test('the group and the left/right setting of an exercise can be changed', () => {
  const { exercises } = buildGraph(PROFILE, PROGRAM, { details: { 'ex-aw-back-pressure': { category: 'accessory', sides: 'each' } } });
  const { category, sides } = exercises.find((e) => e.id === 'ex-aw-back-pressure');
  assert.deepEqual([category, sides], ['accessory', 'each']);
});
