import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildGraph, ruleText } from '../board.js';

const PROGRAM = JSON.parse(readFileSync(new URL('../program_data.json', import.meta.url), 'utf8'));
const aw = (name, reps) => ({ name, sets: '3', reps, intensity: 'RPE 8', type: 'rpe', rpe: 8, lift: null });
const day = PROGRAM[1].days[1].exercises.filter((e) => e.name === 'Deadlift');
const PROFILE = { customExercises: { '1-1': [...day, aw('AW Back Pressure', '6-8 + 10s hold'), aw('AW Side Pressure', '6-8 + 10s hold')] } };

test('every card has its own place, and every arrow has both its cards', () => {
  for (const everything of [false, true]) {
    const { exercises, schemes, links, positions } = buildGraph(PROFILE, PROGRAM, everything);
    const boxes = [...exercises.map((e) => ({ id: e.id, h: 64 })), ...schemes.map((s) => ({ id: s.id, h: 104 }))].map((b) => ({ ...b, ...positions[b.id] }));
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
      const overlap = a.x < b.x + 250 && b.x < a.x + 250 && a.y < b.y + b.h && b.y < a.y + a.h;
      assert.ok(!overlap, `${a.id} and ${b.id} overlap`);
    }));
    links.forEach((l) => assert.ok(positions[l.exerciseId] && positions[l.schemeId], l.exerciseId));
  }
});

test('originals the profile does not use are only shown on request, marked as unused', () => {
  const without = { customExercises: Object.fromEntries(Object.entries(PROGRAM).flatMap(([w, x]) => x.days.map((d, i) => [`${w}-${i}`, d.exercises.filter((e) => e.name !== 'Pull-ups')]))) };
  assert.ok(!buildGraph(without, PROGRAM).exercises.some((e) => e.name === 'Pull-ups'));
  assert.equal(buildGraph(without, PROGRAM, true).exercises.find((e) => e.name === 'Pull-ups').unused, true);
});

test('a rule is written out in words', () => {
  assert.equal(ruleText({ increment: { min: 1, max: 2.5 }, maxRpe: 8.5, earnedBy: 'allSets' }), 'Add 1–2.5 kg when all sets reach the top of the rep range. Stay at or below RPE 8.5.');
});
