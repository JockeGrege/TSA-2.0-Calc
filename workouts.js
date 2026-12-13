// Carries the board's progressions over to a profile's workouts, and back again for Undo. Pure functions, like library.js.
// Only exercises the person connected or whose progression they edited can differ from it (link.chosen), and only lines
// that differ are touched. A line with a log is left alone, so the log keeps saying what it was an answer to.
import { blockWeeks, collectExercises, originalLibrary, parseGroup } from './library.js';

const LINE_KINDS = { top: ' - top set', backoff: ' - back-off' };
const hasLog = (log) => !!log && Object.values(log).some((v) => v !== '' && v != null);
const dayKey = (week, dayIdx) => `${week}-${dayIdx}`;

// The fields of a workout line that a group of sets decides. A line can't hold both a percentage and an RPE, so then the
// RPE is only in its text.
function lineFields(group, reps) {
  const range = reps ? (reps.min === reps.max ? `${reps.min}` : `${reps.min}-${reps.max}`) : group.repsText ?? '';
  const rpe = group.rpe == null ? '' : `RPE ${group.rpe}${group.rpeOpen ? '+' : ''}`;
  const percent = group.percent == null ? '' : `${Math.round(group.percent * 1000) / 10}%`;
  return {
    sets: group.sets ? String(group.sets) : '',
    reps: `${group.totalReps ?? range}${group.hold ? ` + ${group.hold}s hold` : ''}`,
    intensity: [percent, rpe].filter(Boolean).join(', '),
    type: percent ? 'percentage' : rpe ? 'rpe' : 'other',
    percent: group.percent ?? null,
    rpe: percent ? null : group.rpe ?? null
  };
}

// Two ways of writing the same sets ("69%" and "0.69", "6" and "6 (no hold)") are not a difference.
function sameSets(line, fields) {
  const facts = ({ kind, ...group }) => JSON.stringify(group);
  if (facts(parseGroup(line)) !== facts(parseGroup(fields))) return false;
  return !fields.intensity.includes(', ') || line.intensity === fields.intensity;
}

export const describeLine = (l) => `${l.sets ? `${l.sets}×` : ''}${l.reps || '?'}${l.sets ? '' : ' reps in total'}${l.type === 'other' || !l.intensity ? '' : ` @ ${l.type === 'percentage' && l.percent != null && !l.intensity.includes('RPE') ? `${Math.round(l.percent * 1000) / 10}%` : l.intensity}`}`;

// graph: { exercises, schemes, links } as on the board. only: limit it to these exercise ids.
// Returns { changes, kept, data, undo }. changes and kept (lines left alone because they're logged):
//   [{ exerciseId, name, week, day, before, after }], where before is null for a new line and after null for a removed one.
// data is what to save in the profile; undo goes with it, for undoWorkouts().
export function planWorkouts(profile, program, graph, only = null) {
  const weekNumbers = Object.keys(program).map(Number).sort((a, b) => a - b);
  const days = new Map(); // "week-day" -> [{ line, was }], was: its position in the day before
  const dayOf = (week, dayIdx) => {
    const key = dayKey(week, dayIdx);
    if (!days.has(key)) days.set(key, (profile.customExercises?.[key] || program[week].days[dayIdx].exercises).map((line, was) => ({ line, was })));
    return days.get(key);
  };
  const linesOf = (week) => program[week].days.map((_, dayIdx) => dayOf(week, dayIdx).map((x) => x.line));
  const collected = collectExercises(weekNumbers, linesOf);
  const originals = originalLibrary(program).exercises;
  const touched = new Set();
  const changes = [];
  const kept = [];

  for (const link of graph.links) {
    if (!link.chosen || (only && !only.includes(link.exerciseId))) continue;
    const exercise = graph.exercises.find((e) => e.id === link.exerciseId);
    const scheme = graph.schemes.find((s) => s.id === link.schemeId);
    const { name, entries } = collected.get(exercise.name);
    const isOriginal = originals.some((e) => e.name === name);
    const slots = entries.map((e) => ({ ...e, slot: dayOf(e.week, e.dayIdx).find((x) => x.was === e.exIdx) })); // another exercise may have moved it
    const daysIn = (week) => [...new Set(slots.filter((s) => s.week === week).map((s) => s.dayIdx))];
    const planned = new Map(blockWeeks(scheme).map((w) => [w.week, w]));
    const note = (list, slot, week, dayIdx, after) => list.push({
      exerciseId: exercise.id, name: (after || slot.line).name, week, day: dayIdx + 1, before: slot ? slot.line : null, after
    });
    const isLogged = (week, dayIdx, slot) => hasLog(profile.logs?.[`${week}-${dayIdx}-${slot.was}`]);
    const remove = (week, dayIdx, slot) => {
      if (isLogged(week, dayIdx, slot)) { note(kept, slot, week, dayIdx, null); return; }
      note(changes, slot, week, dayIdx, null);
      const list = dayOf(week, dayIdx);
      list.splice(list.indexOf(slot), 1);
      touched.add(dayKey(week, dayIdx));
    };

    for (const week of weekNumbers) {
      const sessions = planned.get(week)?.sessions ?? [];
      const { matched, unused } = matchDays(sessions, daysIn(week), () => nearestDays(week, weekNumbers, daysIn), program[week].days.length);
      unused.forEach((dayIdx) => slots.filter((s) => s.week === week && s.dayIdx === dayIdx).forEach((s) => remove(week, dayIdx, s.slot)));

      sessions.forEach((session, si) => {
        const dayIdx = matched[si];
        if (dayIdx === undefined) return; // more training days than the week has
        const mine = slots.filter((s) => s.week === week && s.dayIdx === dayIdx);
        const pairs = matchGroups(session.groups, mine);
        mine.filter((s) => !pairs.includes(s)).forEach((s) => remove(week, dayIdx, s.slot));
        const list = dayOf(week, dayIdx);
        let previous = null;
        session.groups.forEach((group, gi) => {
          const reps = link.repOverrides[`${planned.get(week).repeats ?? week}-${si}-${gi}`] ?? group.reps;
          const fields = lineFields(group, reps);
          const present = pairs[gi];
          const lineName = isOriginal ? null : name + (LINE_KINDS[group.kind] || '');
          if (present) {
            previous = present.slot;
            const { line } = previous;
            const after = {
              ...line,
              ...(sameSets(line, fields) ? {} : fields),
              // The name only says top set or back-off where it did before, or where that changed.
              name: lineName && present.kind !== group.kind ? lineName : line.name
            };
            if (after.name === line.name && sameSets(line, fields)) return;
            if (isLogged(week, dayIdx, previous)) { note(kept, previous, week, dayIdx, after); return; }
            note(changes, previous, week, dayIdx, after);
            previous.line = after;
          } else {
            const like = (slots.find((s) => s.kind === group.kind) || slots[0]).slot.line;
            const after = { name: lineName || name, ...fields, lift: like.lift ?? null, note: session.note || '', trackedId: like.trackedId ?? null };
            note(changes, null, week, dayIdx, after);
            const slot = { line: after, was: null };
            const first = list.indexOf(mine.find((s) => list.includes(s.slot))?.slot);
            const at = previous ? list.indexOf(previous) + 1 : first >= 0 ? first : list.length;
            list.splice(at, 0, slot);
            previous = slot;
          }
          touched.add(dayKey(week, dayIdx));
        });
      });
    }
  }

  const customExercises = { ...profile.customExercises };
  const logs = { ...profile.logs };
  const undo = {};
  for (const key of touched) {
    const list = days.get(key);
    const after = list.map((x) => x.line);
    moveLogs(logs, profile.logs, key, list.map((x) => x.was));
    undo[key] = { before: profile.customExercises?.[key] ?? null, after, was: list.map((x) => x.was) };
    customExercises[key] = after;
  }
  return { changes, kept, data: { customExercises, logs }, undo };
}

// Puts the days of the last update back. A day that was changed since, or with a log in a line the update added, stays.
// Returns { data, left }: left counts those days.
export function undoWorkouts(profile, undo) {
  const customExercises = { ...profile.customExercises };
  const logs = { ...profile.logs };
  let left = 0;
  for (const [key, { before, after, was }] of Object.entries(undo)) {
    const added = was.some((old, i) => old === null && hasLog(profile.logs?.[`${key}-${i}`]));
    if (added || stable(profile.customExercises?.[key]) !== stable(after)) { left++; continue; }
    const now = [];
    was.forEach((old, i) => { if (old !== null) now[old] = i; });
    moveLogs(logs, profile.logs, key, Array.from(now, (i) => i ?? null));
    if (before) customExercises[key] = before;
    else delete customExercises[key];
  }
  return { data: { customExercises, logs }, left };
}

// Logs are kept by a line's place in its day. was: for every new place, the place before, or null.
function moveLogs(logs, previous, key, was) {
  Object.keys(logs).filter((k) => k.startsWith(`${key}-`)).forEach((k) => { delete logs[k]; });
  was.forEach((old, i) => {
    const log = old === null ? null : previous?.[`${key}-${old}`];
    if (log) logs[`${key}-${i}`] = log;
  });
}

// The database doesn't keep the order of an object's fields.
const stable = (lines) => JSON.stringify(lines, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

// Which day of the week each training day of the progression falls on. The exercise stays on the days it's on.
function matchDays(sessions, present, nearest, dayCount) {
  const matched = [];
  const free = [...present];
  const take = (si, dayIdx) => { matched[si] = dayIdx; free.splice(free.indexOf(dayIdx), 1); };
  if (sessions.length !== present.length) sessions.forEach((s, si) => { if (free.includes(s.day - 1)) take(si, s.day - 1); });
  sessions.forEach((_, si) => { if (matched[si] === undefined && free.length) take(si, free[0]); });
  sessions.forEach((s, si) => {
    if (matched[si] !== undefined) return;
    const options = [nearest()[si], s.day - 1, ...Array.from({ length: dayCount }, (_, i) => i)];
    matched[si] = options.find((d) => d !== undefined && d < dayCount && !matched.includes(d));
  });
  return { matched, unused: free };
}

function nearestDays(week, weekNumbers, daysIn) {
  const trained = weekNumbers.filter((w) => daysIn(w).length).sort((a, b) => Math.abs(a - week) - Math.abs(b - week) || a - b);
  return trained.length ? daysIn(trained[0]) : [];
}

// The line for each group: one of the same kind if there is one, so that removing the top set leaves the back-off's line.
function matchGroups(groups, mine) {
  const free = [...mine];
  const take = (i) => free.splice(i, 1)[0];
  const pairs = groups.map((g) => {
    const i = free.findIndex((s) => s.kind === g.kind);
    return i < 0 ? undefined : take(i);
  });
  return pairs.map((p) => p ?? (free.length ? take(0) : undefined));
}
