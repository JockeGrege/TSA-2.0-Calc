// The connection between a profile's workouts and its progressions, both ways. Pure functions, like library.js.
// To the workouts: planWorkouts() and undoWorkouts(). Only exercises the person connected or whose progression they edited
// can differ from it (link.chosen), and only lines that differ are touched. A line with a log is left alone unless asked,
// so the log keeps saying what it was an answer to.
// From a workout: progressionOf(), then keepOwn() or changeProgression(). connectExercises() is for either side.
import {
  BLOCK_WEEKS, blockWeeks, choiceFor, collectExercises, copyScheme, escapeHtml, originalLibrary, ownValues, parseGroup, parseNote, nameInList, repeatedWeeks, resolveProfile, splitName, stable
} from './library.js';

const LINE_KINDS = { top: ' - top set', backoff: ' - back-off' };
export const hasLog = (log) => !!log && Object.values(log).some((v) => v !== '' && v != null);
const dayKey = (week, dayIdx) => `${week}-${dayIdx}`;

// The fields of a workout line that a group of sets decides. A line can't hold both a percentage and an RPE, so then the
// RPE is only in its text.
function lineFields(group) {
  const { reps } = group;
  const range = reps ? (reps.min === reps.max ? `${reps.min}` : `${reps.min}-${reps.max}`) : group.repsText ?? '';
  const rpe = group.rpe == null ? '' : `RPE ${group.rpe}${group.rpeOpen ? '+' : ''}`;
  const percent = group.percent == null ? '' : `${Math.round(group.percent * 1000) / 10}%`;
  return {
    sets: group.sets ? String(group.sets) : '',
    reps: `${group.totalReps ?? range}${group.hold ? ` + ${group.hold}s hold` : ''}`,
    intensity: [percent, rpe].filter(Boolean).join(', '),
    type: percent ? 'percentage' : rpe ? 'rpe' : 'other',
    percent: group.percent ?? null,
    rpe: percent ? null : group.rpe ?? null,
    ...(group.targetKg == null ? {} : { targetKg: group.targetKg }),
    ...(group.percentOfTop == null ? {} : { percentOfTop: group.percentOfTop })
  };
}

// Two ways of writing the same sets ("69%" and "0.69", "6" and "6 (no hold)") are not a difference.
function sameSets(line, fields) {
  const facts = ({ kind, ...group }) => JSON.stringify(group);
  if (facts(parseGroup(line)) !== facts(parseGroup(fields))) return false;
  if ((line.targetKg ?? null) !== (fields.targetKg ?? null)) return false;
  return !fields.intensity.includes(', ') || line.intensity === fields.intensity;
}

// Takes out a target or part of the top set that the progression doesn't have, also one that's only in the note.
const withFields = (line, fields) => ({
  ...line,
  ...(line.targetKg == null ? {} : { targetKg: null }),
  ...(parseGroup(line).percentOfTop == null ? {} : { percentOfTop: null }),
  ...fields
});

const percentText = (part) => (part == null ? '' : `, ${Math.round(part * 1000) / 10}% of top set`);

export const describeLine = (l) => `${l.sets ? `${l.sets}×` : ''}${l.reps || '?'}${l.sets ? '' : ' reps in total'}${l.type === 'other' || !l.intensity ? '' : ` @ ${l.type === 'percentage' && l.percent != null && !l.intensity.includes('RPE') ? `${Math.round(l.percent * 1000) / 10}%` : l.intensity}`}${percentText(parseGroup(l).percentOfTop)}${l.targetKg == null ? '' : `, ${l.targetKg} kg`}`;

// graph: { exercises, schemes, links } as on the board. only: limit it to these exercise ids. sets: limit it to one group of the
// scheme, "week-session-group". logged: also change lines that have a log (never remove them).
// Returns { changes, kept, data, undo }. changes and kept (lines left alone because they're logged):
//   [{ exerciseId, name, week, day, before, after }], where before is null for a new line and after null for a removed one.
// data is what to save in the profile; undo goes with it, for undoWorkouts().
// places: "week-day-line" -> { exerciseId, schemeId, key, source }, for every line that has a group in its scheme. key is the
// group's place in the block, source in the scheme (another week, if the scheme repeats).
export function planWorkouts(profile, program, graph, { only = null, sets = null, logged = false } = {}) {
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
  const places = {};

  for (const link of graph.links) {
    const chosen = link.chosen && (!only || only.includes(link.exerciseId));
    const exercise = graph.exercises.find((e) => e.id === link.exerciseId);
    const scheme = graph.schemes.find((s) => s.id === link.schemeId);
    const { name, entries } = collected.get(exercise.name);
    const isOriginal = originals.some((e) => e.name === name);
    const slots = entries.map((e) => ({ ...e, slot: dayOf(e.week, e.dayIdx).find((x) => x.was === e.exIdx) })); // another exercise may have moved it
    const daysIn = (week) => [...new Set(slots.filter((s) => s.week === week).map((s) => s.dayIdx))];
    const planned = new Map(blockWeeks(scheme, link.repeated).map((w) => [w.week, w]));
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
      const live = chosen && week >= (link.from ?? 1); // not in the weeks before the exercise was added
      const sessions = planned.get(week)?.sessions ?? [];
      const { matched, unused } = matchDays(sessions, daysIn(week), () => nearestDays(week, weekNumbers, daysIn), program[week].days.length);
      if (live && !sets) unused.forEach((dayIdx) => slots.filter((s) => s.week === week && s.dayIdx === dayIdx).forEach((s) => remove(week, dayIdx, s.slot)));

      sessions.forEach((session, si) => {
        const dayIdx = matched[si];
        if (dayIdx === undefined) return; // more training days than the week has
        const mine = slots.filter((s) => s.week === week && s.dayIdx === dayIdx);
        const pairs = matchGroups(session.groups, mine);
        const keys = session.groups.map((_, gi) => ({ key: `${week}-${si}-${gi}`, source: `${planned.get(week).repeats ?? week}-${si}-${gi}` }));
        pairs.forEach((p, gi) => { if (p) places[`${week}-${dayIdx}-${p.exIdx}`] = { exerciseId: exercise.id, schemeId: scheme.id, ...keys[gi] }; });
        if (!live) return;
        if (!sets) mine.filter((s) => !pairs.includes(s)).forEach((s) => remove(week, dayIdx, s.slot));
        const list = dayOf(week, dayIdx);
        let previous = null;
        session.groups.forEach((group, gi) => {
          const present = pairs[gi];
          if (sets && (!present || keys[gi].source !== sets)) return;
          const fields = lineFields({ ...group, ...link.overrides[keys[gi].key] });
          const lineName = isOriginal ? null : name + (LINE_KINDS[group.kind] || '');
          if (present) {
            previous = present.slot;
            const { line } = previous;
            const after = {
              ...(sameSets(line, fields) ? line : withFields(line, fields)),
              // The name only says top set or back-off where it did before, or where that changed.
              name: lineName && present.kind !== group.kind ? lineName : line.name
            };
            if (after.name === line.name && sameSets(line, fields)) return;
            if (!logged && isLogged(week, dayIdx, previous)) { note(kept, previous, week, dayIdx, after); return; }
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
  return { changes, kept, data: { customExercises, logs }, undo, places };
}

// ========== ADDING AN EXERCISE ==========
// An exercise that isn't in the profile yet, with a progression: its lines go on the given day, from the given week on. line: what
// was filled in, { name, note, trackedId }.
// Returns { error }, or { exercise, changes (as in planWorkouts), kinds: the kinds of sets it has on one day, data, schemes, undo }: what
// to save, and what to give undoAdd().
export function addWithProgression(profile, program, ownSchemes, { week, dayIdx, line, schemeId }, newId = uuid) {
  const { name } = splitName(line.name.trim());
  const before = resolveProfile(profile, program, ownSchemes);
  const there = before.found.exercises.find((e) => e.name.toLowerCase() === name.toLowerCase())
    ?? before.links.map((l) => before.exercises.find((e) => e.id === l.exerciseId)).find((e) => e.name.toLowerCase() === name.toLowerCase());
  if (there) return { error: `${there.name} is already in this profile. Open it in Edit to choose its progression.` };

  // A line that can't be mistaken for another exercise's sets, which the progression then fills in.
  const key = dayKey(week, dayIdx);
  const day = profile.customExercises?.[key] || program[week].days[dayIdx].exercises;
  const blank = { name, sets: '', reps: 'new', intensity: '', type: 'other', percent: null, rpe: null, lift: null, note: line.note || '', trackedId: line.trackedId ?? null };
  const started = { ...profile, customExercises: { ...profile.customExercises, [key]: [...day, blank] } };
  const { id } = resolveProfile(started, program, ownSchemes).exercises.find((e) => e.name === name);
  if (before.links.some((l) => l.exerciseId === id)) return { error: `The name ${name} is too much like one that's already in this profile.` };
  const { links, schemes } = connectExercises(started, program, ownSchemes, [id], schemeId, newId);
  links[id] = { schemeId, ...links[id], ...(week > 1 ? { from: week } : {}) };
  const linked = { ...started, links };
  const plan = planWorkouts(linked, program, resolveProfile(linked, program, [...ownSchemes, ...schemes]), { only: [id] });

  const scheme = [...ownSchemes, ...schemes, ...before.schemes].find((s) => s.id === links[id].schemeId);
  const days = {};
  const customExercises = { ...plan.data.customExercises };
  for (const k of new Set([key, ...Object.keys(plan.undo)])) {
    const was = profile.customExercises?.[k] ?? null;
    const [w, d] = k.split('-').map(Number);
    const count = (was || program[w].days[d].exercises).length;
    const notes = scheme.weeks.find((x) => x.week === (blockWeeks(scheme).find((b) => b.week === w)?.repeats ?? w))?.sessions ?? [];
    const note = line.note || (notes.length === 1 ? notes[0].note : notes.find((s) => s.day === d + 1)?.note) || '';
    customExercises[k] = customExercises[k].map((l, i) => (i < count ? l : { ...l, note: line.note || l.note || note }));
    days[k] = { before: was, after: customExercises[k], was: customExercises[k].map((_, i) => (i < count ? i : null)) };
  }
  return {
    exercise: name,
    changes: plan.changes.filter((c) => c.after).map((c) => ({ ...c, before: null })),
    kinds: scheme.weeks.flatMap((w) => w.sessions).reduce((most, s) => (s.groups.length > most.length ? s.groups : most), []).map((g) => g.kind),
    data: { customExercises, links }, schemes, undo: { days, id }
  };
}

const INPUT_NAMES = { top: 'top set', backoff: 'back-offs', work: 'sets', test: 'max test' };
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
// What adding it does, for the person to agree to.
export function addHtml({ exercise, changes, kinds }, exercises) {
  const names = kinds.map((k) => INPUT_NAMES[k]);
  const inputs = names.length > 1 ? `<p>This will create ${NUMBERS[names.length] ?? names.length} inputs on a day: ${names.slice(0, -1).join(', ')} and ${names.at(-1)}.</p>` : '';
  return `${inputs}<div class="workout-changes">${changesHtml(changes, [...exercises, { id: changes[0]?.exerciseId, name: exercise }])}</div>`;
}

// Returns what to save, or null if one of those days was changed or logged since: then nothing is taken out.
export function undoAdd(profile, { days, id }) {
  const { data, left } = undoWorkouts(profile, days);
  const { [id]: _, ...links } = profile.links || {};
  return left ? null : { ...data, links };
}

// ========== DOING A WEEK AGAIN ==========
// The week of the line at [week, day, line] comes again a week later for that exercise only, and everything after it comes a week later. What was
// planned for week 8 drops out, and week 9 stays. Lines move as they are, with their targets and notes.
// Returns null if the exercise can't: squat, bench, deadlift, what follows an original progression, and from week 8 on.
// Or { exercise, logged }: the first later week that has something filled in. Or { exercise, changes (as in planWorkouts), gone: [line],
// data, undo }: what to save in the profile, and what to give undoRepeat(). Without changes the weeks are all the same.
export function repeatWeek(profile, program, ownSchemes, [week, dayIdx, exIdx]) {
  const linesAt = (w, d) => profile.customExercises?.[dayKey(w, d)] || program[w].days[d].exercises;
  if (week >= BLOCK_WEEKS || linesAt(week, dayIdx)[exIdx].lift) return null;
  const found = progressionOf(profile, program, ownSchemes, week, dayIdx, exIdx);
  if (!found || found.scheme.category === 'original') return null;
  const { exercise: { id, name } } = found;
  const weekNumbers = Object.keys(program).map(Number).sort((a, b) => a - b);
  const { entries } = collectExercises(weekNumbers, (w) => program[w].days.map((_, d) => linesAt(w, d))).get(name);
  if (entries.some((e) => e.ex.lift)) return null;
  const logged = entries.find((e) => e.week > week && e.week <= BLOCK_WEEKS && hasLog(profile.logs?.[`${e.week}-${e.dayIdx}-${e.exIdx}`]));
  if (logged) return { exercise: name, logged: logged.week };

  const sessionsOf = (w) => [...new Set(entries.filter((e) => e.week === w).map((e) => e.dayIdx))].map((d) => ({ dayIdx: d, lines: entries.filter((e) => e.week === w && e.dayIdx === d).map((e) => e.ex) }));
  const changes = [];
  const undo = {};
  const customExercises = { ...profile.customExercises };
  const logs = { ...profile.logs };
  for (let to = week + 1; to <= BLOCK_WEEKS; to++) {
    const from = sessionsOf(to - 1);
    const now = sessionsOf(to);
    const days = new Map();
    for (let i = 0; i < Math.max(from.length, now.length); i++) {
      const d = now[i]?.dayIdx ?? from[i].dayIdx;
      days.set(d, { out: [...(days.get(d)?.out ?? []), ...(now[i]?.lines ?? [])], in: [...(days.get(d)?.in ?? []), ...(from[i]?.lines ?? [])] });
    }
    for (const [d, lines] of days) {
      if (stable(lines.out) === stable(lines.in)) continue;
      const before = linesAt(to, d);
      const list = before.map((line, was) => ({ line, was }));
      const first = list.findIndex((x) => lines.out.includes(x.line));
      const rest = list.filter((x) => !lines.out.includes(x.line));
      rest.splice(first < 0 ? rest.length : first, 0, ...lines.in.map((line) => ({ line: structuredClone(line), was: null })));
      const key = dayKey(to, d);
      const after = rest.map((x) => x.line);
      const was = rest.map((x) => x.was);
      undo[key] = { before: profile.customExercises?.[key] ?? null, after, was };
      customExercises[key] = after;
      moveLogs(logs, profile.logs, key, was);
      for (let i = 0; i < Math.max(lines.out.length, lines.in.length); i++) {
        const [old, line] = [lines.out[i], lines.in[i]].map((l) => (l ? withNoteTarget(l) : null));
        if (!old || !line || describeLine(old) !== describeLine(line)) changes.push({ exerciseId: id, name: (line || old).name, week: to, day: d + 1, before: old, after: line });
      }
    }
  }
  const choice = profile.links?.[id];
  const earning = profile.earning?.[name];
  return {
    exercise: name, changes, gone: changes.length ? sessionsOf(BLOCK_WEEKS).flatMap((s) => s.lines).map(withNoteTarget) : [],
    data: {
      customExercises, logs,
      ...(found.resolved.links.find((l) => l.exerciseId === id).chosen ? { links: { ...profile.links, [id]: { ...choice, own: weekLater(choice.own, week), repeated: [...repeatedWeeks(choice.repeated), week] } } } : {}),
      ...(earning ? { earning: { ...profile.earning, [name]: { ...earning, raised: weekLater(earning.raised, week) } } } : {})
    },
    undo: { days: undo, id, name, choice: choice ?? null, raised: earning?.raised ?? null }
  };
}

// What a repeat does, for the person to agree to.
export function repeatHtml({ exercise, changes, gone }, week, exercises) {
  if (!changes.length) return `<p>The weeks after week ${week} already ask for the same, so there's nothing to repeat.</p>`;
  return `<p>Week ${week + 1} becomes the same as week ${week}, and everything after it comes a week later. Only for ${escapeHtml(exercise)}.</p>
    <div class="workout-changes">${changesHtml(changes, exercises)}</div>
    ${gone.length ? `<p>Week ${BLOCK_WEEKS}'s plan drops out: ${gone.map((l) => escapeHtml(describeLine(l))).join(', then ')}. Week 9 stays as it is.</p>` : ''}`;
}
export const loggedText = ({ exercise, logged }) => `Week ${logged} of ${exercise} already has something filled in. Clear that first, or repeat a later week.`;

// The target that's only in a line's note, to show what moves.
function withNoteTarget(line) {
  const { target, real, onStack } = parseNote(line.note);
  const kg = line.targetKg ?? real ?? (onStack ? null : target);
  return kg == null ? line : { ...line, targetKg: kg };
}

// Values kept by "week-session-group", after a week is done again.
function weekLater(values, again) {
  const entries = Object.entries(values || {}).map(([key, value]) => [...key.split(/-(.*)/), value]);
  return Object.fromEntries([
    ...entries.filter(([w]) => w <= again || w > BLOCK_WEEKS),
    ...entries.filter(([w]) => w >= again && w < BLOCK_WEEKS).map(([w, rest, _, value]) => [Number(w) + 1, rest, _, value])
  ].map(([w, rest, _, value]) => [`${w}-${rest}`, value]));
}

// Returns what to save, or null if one of those days was changed or logged since: then nothing is put back.
export function undoRepeat(profile, { days, id, name, choice, raised }) {
  const { data, left } = undoWorkouts(profile, days);
  if (left) return null;
  return {
    ...data,
    ...(choice ? { links: { ...profile.links, [id]: choice } } : {}),
    ...(raised && profile.earning?.[name] ? { earning: { ...profile.earning, [name]: { ...profile.earning[name], raised } } } : {})
  };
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

// ========== FROM A WORKOUT TO ITS PROGRESSION ==========
// The sets a workout line asks for, as a group of a scheme.
function lineValues(line) {
  const { kind, ...values } = parseGroup(line);
  return { ...values, repsText: values.repsText ?? null, targetKg: line.targetKg ?? null };
}
export { nameInList, resolveProfile };
export const sameLineSets = (a, b) => stable(lineValues(a)) === stable(lineValues(b));

// The progression behind one workout line: { resolved, exercise, scheme, group, place, places, users }, or null if it has none.
// places: of all lines, as from planWorkouts().
// editable: whether the line's sets can be kept or changed there. Not for an original program's exercise on its own
// original scheme: that line simply becomes different from the original.
export function progressionOf(profile, program, ownSchemes, week, dayIdx, exIdx) {
  const resolved = resolveProfile(profile, program, ownSchemes);
  const { places } = planWorkouts(profile, program, resolved, { only: [] });
  const place = places[`${week}-${dayIdx}-${exIdx}`];
  if (!place) return null;
  const link = resolved.links.find((l) => l.exerciseId === place.exerciseId);
  const scheme = resolved.schemes.find((s) => s.id === place.schemeId);
  return {
    resolved, place, places, scheme, group: { ...groupAt(scheme, place.source), ...link.overrides[place.key] },
    exercise: resolved.exercises.find((e) => e.id === place.exerciseId),
    users: resolved.links.filter((l) => l.schemeId === scheme.id).map((l) => l.exerciseId),
    editable: !!link.chosen || scheme.category !== 'original',
    locked: !!scheme.locked || scheme.category === 'original'
  };
}

function groupAt(scheme, key) {
  const [week, session, group] = key.split('-').map(Number);
  return scheme.weeks.find((w) => w.week === week).sessions[session].groups[group];
}

// Saves a worked-out scheme as one of the person's own: what to store for the exercises that follow it. Their workouts
// and the program stay as they are.
export function adoptScheme(links, resolvedLinks, source, id) {
  const choices = resolvedLinks.filter((l) => l.schemeId === source.id).map((l) => [l.exerciseId, choiceFor(l, source, id)]);
  return { ...links, ...Object.fromEntries(choices) };
}

// The scheme of a line as one that can be stored, with the links that go with it.
function asOwn({ resolved, scheme }, links, newId) {
  if (!resolved.found.schemes.includes(scheme)) return { scheme, links: { ...links }, isNew: false };
  const own = { ...copyScheme(scheme, newId(), scheme.name), from: scheme.id };
  return { scheme: own, links: adoptScheme(links, resolved.links, scheme, own.id), isNew: true };
}
const uuid = () => crypto.randomUUID();

// The line's new sets count for this exercise only. Returns { links, schemes }: what to store, schemes being changed ones.
export function keepOwn(progression, links, line, newId = uuid) {
  const { place } = progression;
  const result = asOwn(progression, links, newId);
  const choice = result.links[place.exerciseId];
  const own = { ...choice.own, [place.key]: ownValues(groupAt(result.scheme, place.source), lineValues(line)) };
  if (!Object.keys(own[place.key]).length) delete own[place.key];
  result.links[place.exerciseId] = { ...choice, own };
  return { links: result.links, schemes: result.isNew ? [result.scheme] : [] };
}

// A target typed for one exercise on one day: for this exercise only, and in its workout at once. null takes it out, which
// brings back the progression's. Returns what to save in the profile.
export function setTarget(profile, program, ownSchemes, place, targetKg) {
  const [week, dayIdx, exIdx] = place.split('-').map(Number);
  const { place: at, resolved, scheme } = progressionOf(profile, program, ownSchemes, week, dayIdx, exIdx);
  const group = groupAt(scheme, at.source);
  const key = dayKey(week, dayIdx);
  const lines = profile.customExercises?.[key] || program[week].days[dayIdx].exercises;
  const line = { ...lines[exIdx], targetKg: targetKg ?? group.targetKg ?? null };
  const data = { customExercises: { ...profile.customExercises, [key]: lines.with(exIdx, line) } };
  if (!resolved.links.find((l) => l.exerciseId === at.exerciseId).chosen) return data;
  const choice = profile.links[at.exerciseId];
  const { targetKg: _, ...rest } = choice.own?.[at.key] || {};
  const own = { ...choice.own, [at.key]: { ...rest, ...(targetKg == null ? {} : ownValues(group, { targetKg })) } };
  return { ...data, links: { ...profile.links, [at.exerciseId]: { ...choice, own } } };
}

// The line's new sets go into the progression, for every exercise that follows it.
export function changeProgression(progression, links, line, newId = uuid) {
  const { place } = progression;
  const result = asOwn(progression, links, newId);
  const scheme = structuredClone(result.scheme);
  const group = groupAt(scheme, place.source);
  Object.assign(group, lineValues(line));
  if (group.repsText == null) delete group.repsText;
  const choice = result.links[place.exerciseId];
  const { [place.key]: _, ...own } = choice.own || {};
  result.links[place.exerciseId] = { ...choice, own };
  return { links: result.links, schemes: [scheme] };
}

// ========== CONNECTING ==========
// Connects exercises to a scheme, in this profile only. null: back to what the program gives. Returns { links, schemes }:
// what to store, schemes being worked-out ones that now have to be saved. newId(scheme) gives such a scheme's id.
export function connectExercises(profile, program, ownSchemes, exerciseIds, schemeId, newId = uuid) {
  const { given, found, links: current } = resolveProfile(profile, program, ownSchemes);
  const givenLink = (id) => given.links.find((l) => l.exerciseId === id);
  const worked = (id) => found.schemes.find((s) => s.id === id);
  const startedAs = (id) => ownSchemes.find((s) => s.from && s.from === givenLink(id).schemeId);
  // Back on the scheme that began as its own, an exercise gets its own values back.
  const choice = (id, to) => {
    const source = given.schemes.find((s) => s.id === givenLink(id).schemeId);
    return source && startedAs(id)?.id === to ? choiceFor(givenLink(id), source, to) : { schemeId: to };
  };
  const schemes = [];
  let links = { ...profile.links };
  const adopt = (source) => {
    const own = { ...copyScheme(source, newId(source), source.name), from: source.id };
    schemes.push(own);
    links = adoptScheme(links, current, source, own.id);
    return own.id;
  };
  let target = schemeId;
  if (target && worked(target) && !exerciseIds.every((id) => givenLink(id).schemeId === target)) target = adopt(worked(target));
  if (target) {
    // A worked-out scheme exists only while an exercise follows it. Keep one that is left by its last, so it can be used again.
    const left = new Set(current.filter((l) => exerciseIds.includes(l.exerciseId)).map((l) => l.schemeId));
    left.forEach((id) => {
      if (id !== schemeId && worked(id) && current.every((l) => l.schemeId !== id || exerciseIds.includes(l.exerciseId))) adopt(worked(id));
    });
  }
  exerciseIds.forEach((id) => {
    const to = target ?? (links[id]?.schemeId !== startedAs(id)?.id ? startedAs(id)?.id : null);
    if (!to || givenLink(id).schemeId === to) delete links[id];
    else links[id] = { ...choice(id, to), ...(links[id]?.from ? { from: links[id].from } : {}) };
  });
  return { links, schemes };
}

// ========== RENAMING ==========
// Gives one of the person's own exercises another name, in all workouts of this profile. It keeps its progression: a
// worked-out one can depend on the name, so it's saved as an own one first. Returns { data, schemes, id }: what to save in
// the profile, schemes to store, and the exercise's new id. Or { error } if the name can't be used.
export function renameExercise(profile, program, ownSchemes, exerciseId, text, newId = uuid) {
  const { exercises, links: current, found } = resolveProfile(profile, program, ownSchemes);
  const { name: before } = exercises.find((e) => e.id === exerciseId);
  const { name } = splitName(text.trim());
  if (!name) return { error: 'An exercise needs a name.' };
  const customExercises = Object.fromEntries(Object.entries(profile.customExercises).map(([key, lines]) => [key, lines.map((line) =>
    (splitName(line.name).name === before ? { ...line, name: name + line.name.slice(before.length) } : line))]));
  const id = resolveProfile({ ...profile, customExercises }, program, ownSchemes).exercises.find((e) => e.name === name)?.id;
  if (exercises.some((e) => e.name.toLowerCase() === name.toLowerCase() || e.id === id) && id !== exerciseId) return { error: `There's already an exercise called ${name}.` };

  const link = current.find((l) => l.exerciseId === exerciseId);
  const source = found.schemes.find((s) => s.id === link.schemeId);
  const schemes = source ? [{ ...copyScheme(source, newId(source), source.name), from: source.id }] : [];
  const { [exerciseId]: choice, ...others } = source ? adoptScheme(profile.links, current, source, schemes[0].id) : { ...profile.links };
  const { [exerciseId]: place, ...layout } = profile.boardLayout || {};
  const { [before]: e1rm, ...e1rms } = profile.e1rms || {};
  const { [before]: machine, ...machines } = profile.machines || {};
  const { [before]: earning, ...earnings } = profile.earning || {};
  const { [before]: jump, ...jumps } = profile.jumps || {};
  return {
    id, schemes,
    data: {
      customExercises,
      links: choice ? { ...others, [id]: choice } : others,
      ...(e1rm ? { e1rms: { ...e1rms, [name]: e1rm } } : {}),
      ...(machine ? { machines: { ...machines, [name]: machine } } : {}),
      ...(earning ? { earning: { ...earnings, [name]: earning } } : {}),
      ...(jump ? { jumps: { ...jumps, [name]: jump } } : {}),
      ...(profile.boardLayout ? { boardLayout: place ? { ...layout, [id]: place } : layout } : {})
    }
  };
}

// ========== SHOWING CHANGES ==========
// A list of changes or kept from planWorkouts(), by exercise.
export function changesHtml(items, exercises) {
  return [...new Set(items.map((c) => c.exerciseId))].map((exerciseId) => {
    const { name } = exercises.find((e) => e.id === exerciseId);
    return `<h3>${escapeHtml(name)}</h3><ul>${items.filter((c) => c.exerciseId === exerciseId).map((c) => changeHtml(c, name)).join('')}</ul>`;
  }).join('');
}

function changeHtml({ week, day, name, before, after }, exerciseName) {
  const part = name === exerciseName ? '' : `${escapeHtml(name.split(' - ').at(-1))}: `;
  const [was, now] = [before, after].map((l) => l && escapeHtml(describeLine(l)));
  const text = !before ? `<b>${now}</b> added` : !after ? `<s>${was}</s> removed` : was === now ? `renamed to <b>${escapeHtml(after.name)}</b>` : `<s>${was}</s> → <b>${now}</b>`;
  return `<li><span>Week ${week}, day ${day}</span> <span>${part}${text}</span></li>`;
}
