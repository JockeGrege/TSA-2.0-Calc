// What was done in each set of an exercise. Plain functions without a page, loaded before app.js.
// log: { sets: [set], and the best set's own fields beside them }. An older log has only those fields, for the whole exercise.
// set: { weightUsed, repsDone, hold, rpe, done }, and on a machine { machine, realKg, plates } as in a log. Missing: not filled in.
//   done: it counts. A weight can be filled in before the set is.

const SET_SUMMARY = ['weightUsed', 'repsDone', 'rpe', 'machine', 'realKg', 'plates'];

// Logs also come from shared profiles and imported files, so anything else than a list of sets is left out.
const setsOf = (log) => (Array.isArray(log?.sets) ? log.sets.map((s) => (s && typeof s === 'object' ? s : {})) : []);

// Logged before there were sets: one line for the whole exercise.
const isOneLine = (log) => !setsOf(log).length && ['weightUsed', 'repsDone', 'rpe'].some((f) => log?.[f]);

// What a workout line asks for: "3", "6-8 + 10s hold". sets: null when the reps are a total for the day.
function plannedSets(ex) {
  const reps = String(ex.reps ?? '').match(/^\s*(\d+)/);
  const hold = String(ex.reps ?? '').match(/\+\s*(\d+)\s*s hold/i);
  const sets = parseInt(ex.sets, 10) || null;
  return { sets, reps: sets && reps ? reps[1] : '', hold: hold ? hold[1] : '' };
}

// What shows in grey in each field of set i: the same as the set before it, or for the first one what's planned.
// planned: { weightUsed, plates, repsDone, hold, rpe }
function greySet(sets, i, planned) {
  if (i === 0) return planned;
  const before = sets[i - 1] || {};
  const grey = greySet(sets, i - 1, planned);
  return {
    ...(before.weightUsed ? { weightUsed: before.weightUsed, plates: before.plates } : { weightUsed: grey.weightUsed, plates: grey.plates }),
    repsDone: before.repsDone || grey.repsDone,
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
  return { ...Object.fromEntries(SET_SUMMARY.filter((f) => best?.[f] != null).map((f) => [f, best[f]])), sets };
}
