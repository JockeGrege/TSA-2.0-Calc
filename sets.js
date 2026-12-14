// What was done in each set of an exercise. Plain functions without a page, loaded before app.js.
// log: { sets: [set], and the best set's own fields beside them }. An older log has only those fields, for the whole exercise.
// set: { weightUsed, repsDone, right, hold, rpe, done }, and on a machine { machine, realKg, plates } as in a log. Missing: not filled in.
//   right: the right arm's reps, where each arm is logged; repsDone is then the left's.
//   done: it counts. A weight can be filled in before the set is.

const SET_SUMMARY = ['weightUsed', 'repsDone', 'rpe', 'machine', 'realKg', 'plates'];

// Logs also come from shared profiles and imported files, so anything else than a list of sets is left out.
const setsOf = (log) => (Array.isArray(log?.sets) ? log.sets.map((s) => (s && typeof s === 'object' ? s : {})) : []);

// Logged before there were sets: one line for the whole exercise.
const isOneLine = (log) => !setsOf(log).length && ['weightUsed', 'repsDone', 'rpe'].some((f) => log?.[f]);

// What a workout line asks for: "3", "6-8 + 10s hold". Without a number of sets the reps are a total for the day, in as many as it takes.
function plannedSets(ex) {
  const reps = String(ex.reps ?? '').match(/^\s*(\d+)/);
  const hold = String(ex.reps ?? '').match(/\+\s*(\d+)\s*s hold/i);
  const sets = parseInt(ex.sets, 10) || null;
  return { sets, reps: sets && reps ? reps[1] : '', total: !sets && reps ? Number(reps[1]) : null, hold: hold ? hold[1] : '' };
}

// With two arms, the weaker one decides what the set was worth.
const setReps = (set) => (set.right && set.repsDone ? String(Math.min(Number(set.repsDone), Number(set.right))) : set.repsDone);

const repsSoFar = (sets) => sets.filter((s) => s.done).reduce((sum, s) => sum + (Number(setReps(s)) || 0), 0);

// How many rows there are to fill in. usual: how many to start with towards a total; one more comes when they're done and it isn't reached.
function rowsFor(plan, sets, usual) {
  if (!plan.total) return Math.max(plan.sets ?? 1, sets.length);
  const short = sets.length >= usual && sets.every((s) => s.done) && repsSoFar(sets) < plan.total;
  return Math.max(usual, sets.length) + (short ? 1 : 0);
}

// Reps for set i towards a total: what's left, spread over the rows that aren't done. 20 over 4 rows: 5 each.
function shareOfTotal(total, sets, rows, i) {
  const open = Array.from({ length: Math.max(rows, i + 1) }, (_, n) => n).filter((n) => !sets[n]?.done);
  const left = total - repsSoFar(sets);
  const place = open.indexOf(i);
  if (left <= 0 || place < 0) return '';
  return String(Math.max(1, Math.floor(left / open.length) + (place < left % open.length ? 1 : 0)));
}

// What shows in grey in each field of set i: the same as the set before it, or for the first one what's planned.
// planned: { weightUsed, plates, repsDone, right, hold, rpe }
function greySet(sets, i, planned) {
  if (i === 0) return planned;
  const before = sets[i - 1] || {};
  const grey = greySet(sets, i - 1, planned);
  return {
    ...(before.weightUsed ? { weightUsed: before.weightUsed, plates: before.plates } : { weightUsed: grey.weightUsed, plates: grey.plates }),
    repsDone: before.repsDone || grey.repsDone,
    right: before.right || before.repsDone || grey.right,
    hold: before.hold || grey.hold,
    rpe: before.rpe || grey.rpe
  };
}

// The log with set i changed. null when nothing is left in it. strength(set): what decides the best set, or null.
function withSet(log, i, set, strength) {
  const sets = setsOf(log);
  while (sets.length <= i) sets.push({});
  sets[i] = Object.fromEntries(Object.entries(set).filter(([, v]) => v !== '' && v != null && v !== false && !(Array.isArray(v) && !v.length)));
  while (sets.length && !Object.keys(sets.at(-1)).length) sets.pop();
  if (!sets.length) return null;
  const best = sets.filter((s) => s.done).reduce((top, s) => (!top || (strength(s) ?? 0) > (strength(top) ?? 0) ? s : top), null);
  // The best set is also kept the way a log was before: for the program table, the charts and apps that aren't updated.
  const summary = best ? { ...best, repsDone: setReps(best) } : {};
  return { ...Object.fromEntries(SET_SUMMARY.filter((f) => summary[f] != null).map((f) => [f, summary[f]])), sets };
}
