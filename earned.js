// When an exercise has earned more weight, how much, and which coming weeks get it. Pure functions, like library.js.
// Always in real kg: a machine's number only counts through its readings.
import { defaultStep, parseGroup, parseNote, TEST_WEEK } from './library.js';
import { realWeight, settingFor } from './machines.js';
import { hasLog, progressionOf, setTarget } from './workouts.js';

const round = (kg) => Math.round(kg * 100) / 100;
const NEAR = 0.1; // "26.3" in a plan is 26.25 on the bar

// The sets of a line that were planned, held against it: { reached, used, holdMissing }.
//   reached: all of them done, at the top of the range with the weaker arm, held as long as planned, and not above maxRpe. An empty
//   RPE doesn't stop it. An empty hold does, as nobody knows: then holdMissing, if the rest is there.
//   used: the lightest weight of those sets. null if a set's real weight is unknown.
// sets: as from setsFrom() in sets.js. real(set): its real weight.
export function judge(line, sets, real, maxRpe = null) {
  const { sets: count, reps, hold } = parseGroup(line);
  const planned = sets.slice(0, count ?? 0);
  const weakest = (s) => Math.min(Number(s.repsDone), Number(s.right || s.repsDone));
  if (!count || !reps || planned.length < count || !planned.every((s) => s.done && weakest(s) >= reps.max && !(maxRpe && Number(s.rpe) > maxRpe))) return { reached: false };
  if (hold && planned.some((s) => s.hold && Number(s.hold) < hold)) return { reached: false };
  if (hold && planned.some((s) => !s.hold)) return { reached: false, holdMissing: true };
  const weights = planned.map((s) => parseFloat(real(s)));
  return { reached: true, used: weights.every((kg) => kg > 0) ? Math.min(...weights) : null };
}

// A line's target: { kg }, with kg null if it has none. { calculated } if a percentage or the top set decides it, { fromE1rm } if
// the e1RM does. { unknown } if its note gives a machine's number, and that can't be worked out. suggested: what's calculated
// for it, or null.
export function targetOf(line, machine, suggested = null) {
  if (line.targetKg != null) return { kg: Number(line.targetKg) };
  if (line.percent != null || parseGroup(line).percentOfTop != null) return { calculated: true, kg: suggested };
  if (suggested != null) return { fromE1rm: true, kg: suggested };
  const { target, real, onStack } = parseNote(line.note);
  if (real != null || target == null || !onStack) return { kg: real ?? target };
  const kg = machine && realWeight(machine, target)?.kg;
  return kg == null ? { unknown: true, kg: null } : { kg };
}

// The lightest weight that is at least step more: { kg }, or null if the machine doesn't go that far.
export function nextWeight(machine, used, step) {
  const goal = round(used + step);
  if (!machine || (machine.kind === 'direct' && !machine.settings.length)) return { kg: goal };
  // As the card will show it, which leaves out a plate that hardly changes anything.
  const makes = [0, ...(machine.plates ?? [])].flatMap((plate) => machine.settings.map((setting) => realWeight(machine, setting, plate)?.kg))
    .filter((kg) => kg != null).map((kg) => settingFor(machine, kg).kg).filter((kg) => kg >= goal - 0.05);
  return makes.length ? { kg: Math.min(...makes) } : null;
}

// Which weeks are lighter on purpose: less than the week before, or as little as a light week before it.
// weeks: [{ kg }], in order. Returns a list of true and false.
export function lightWeeks(weeks) {
  const light = [];
  let before = null;
  weeks.forEach(({ kg }, i) => {
    light[i] = kg != null && before !== null && (kg < weeks[before].kg || (kg === weeks[before].kg && light[before]));
    if (kg != null) before = i;
  });
  return light;
}

// The highest RPE a line's sets may have. Without rules of its own it's the planned one; "RPE 8+" has no limit.
const MAX_RPE = 8.5; // if none is planned
function maxRpeOf(line, rules) {
  if (rules) return rules.maxRpe;
  const { rpe, rpeOpen } = parseGroup(line);
  return rpeOpen ? null : rpe ?? MAX_RPE;
}

// What a line of a workout has earned, or null if there's nothing to say. For exercises the person turned this on for, and only for
// the last time one was logged. With back-offs it's the top set's line that earns it.
// at: [week, day, line]. sets(at), suggested(at): a line's logged sets and calculated weight. real(set): its real weight.
// step: the person's own for this exercise, or null.
// Returns { kind, exercise, ... }:
//   'more':    kg, used, added, step, raise: [{ week, key, before }] the weeks to change, light: [{ week, kg }] the ones that stay
//              light, fromE1rm: whether a week to change follows the e1RM now
//   'planned': kg, week. The next week already asks for enough
//   'hold':    the holds aren't filled in
//   'machine': the weights are a machine's numbers and can't be worked out
//   'heaviest': the machine doesn't go any higher
export function earnedWeight({ profile, program, schemes, at: [week, dayIdx, exIdx], sets, suggested, real, machine, step: own }) {
  const dayLines = (w, d) => profile.customExercises?.[`${w}-${d}`] || program[w].days[d].exercises;
  const line = dayLines(week, dayIdx)[exIdx];
  if (line.lift) return null;
  const first = judge(line, sets([week, dayIdx, exIdx]), real);
  if (!first.reached && !first.holdMissing) return null; // the rest takes longer to find out

  const found = progressionOf(profile, program, schemes, week, dayIdx, exIdx);
  if (!found) return null;
  const { place, places, exercise, scheme: { rules } } = found;
  const [, session, group] = place.key.split('-');
  const { kind } = found.group;
  if (kind === 'test' || kind === 'backoff') return null;

  const mine = Object.entries(places).filter(([, p]) => p.exerciseId === exercise.id).map(([at, p]) => {
    const [w, d, i] = at.split('-').map(Number);
    return { at: [w, d, i], week: w, key: p.key, line: dayLines(w, d)[i] };
  });
  const judged = [judge(line, sets([week, dayIdx, exIdx]), real, maxRpeOf(line, rules))];
  if (kind === 'top' && rules?.earnedBy !== 'topSet') {
    mine.filter((m) => m.week === week && m.key.startsWith(`${week}-${session}-`) && m.key !== place.key)
      .forEach((m) => judged.push(judge(m.line, sets(m.at), real, maxRpeOf(m.line, rules))));
  }
  const isTop = (m) => /\s-\s+top set$/i.test(m.line.name);
  const series = mine.filter((m) => m.key === `${m.week}-${session}-${group}` && m.week < TEST_WEEK && isTop(m) === isTop({ line }))
    .sort((a, b) => a.week - b.week).map((m) => ({ ...m, ...targetOf(m.line, machine, suggested(m.at)) }));
  const coming = series.filter((m) => m.week > week);
  if (!coming.length || coming.some((m) => hasLog(profile.logs?.[m.at.join('-')]))) return null;
  if (judged.some((j) => !j.reached && !j.holdMissing)) return null;
  const about = { exercise: exercise.name };
  if (judged.some((j) => j.holdMissing)) return { kind: 'hold', ...about };

  const target = series.find((m) => m.week === week);
  const { used } = judged[0];
  if (used === null || target?.unknown || coming.some((m) => m.unknown)) return { kind: 'machine', ...about };
  const asked = target?.kg == null ? null : machine ? Math.min(target.kg, settingFor(machine, target.kg)?.kg ?? target.kg) : target.kg;
  if (asked !== null && used < asked - NEAR) return null;

  const light = lightWeeks(series);
  const open = coming.filter((m) => !m.calculated && !light[series.indexOf(m)]);
  if (!open.length) return null;
  const step = own || defaultStep(rules);
  const next = nextWeight(machine, used, step);
  const raise = next ? open.filter((m) => m.kg == null || m.kg < next.kg - 0.05) : [];
  if (!next) return { kind: 'heaviest', ...about };
  if (!raise.length) return { kind: 'planned', ...about, week: open[0].week, kg: open[0].kg };
  return {
    kind: 'more', ...about, kg: next.kg, used, step, added: round(next.kg - used),
    raise: raise.map((m) => ({ week: m.week, key: m.key, before: m.line.targetKg ?? null })),
    fromE1rm: raise.some((m) => m.fromE1rm),
    light: coming.filter((m) => light[series.indexOf(m)]).map((m) => ({ week: m.week, kg: m.kg }))
  };
}

// Gives weeks another target. changes: [{ key, kg }], key as in raise; kg null takes it out. Only where it still is what's in from, if
// that's given, and never in a logged week. Returns what to save in the profile, or null if nothing changes.
export function changeTargets(profile, program, schemes, at, changes, from = undefined) {
  const { places, place } = progressionOf(profile, program, schemes, ...at) ?? {};
  let data = null;
  for (const { key, kg } of places ? changes : []) {
    const found = Object.entries(places).find(([, p]) => p.exerciseId === place.exerciseId && p.key === key)?.[0];
    if (!found || hasLog(profile.logs?.[found])) continue;
    const now = { ...profile, ...data };
    const [w, d, i] = found.split('-').map(Number);
    const line = (now.customExercises?.[`${w}-${d}`] || program[w].days[d].exercises)[i];
    if (from !== undefined && line.targetKg !== from) continue;
    data = { ...data, ...setTarget(now, program, schemes, found, kg) };
  }
  return data;
}
