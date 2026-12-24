// When an exercise has earned more weight or its RPE asks for another one, how much, and which coming weeks get it. Pure functions, like library.js.
// Always in real kg: a machine's number only counts through its readings.
import { defaultStep, keepsWeight, parseGroup, parseNote, TEST_WEEK } from './library.js';
import { realWeight, settingFor } from './machines.js';
import { progressionOf, setTarget } from './workouts.js';

const round = (kg) => Math.round(kg * 100) / 100;
const NEAR = 0.1; // "26.3" in a plan is 26.25 on the bar

// To the smallest jump of an exercise, but never to nothing.
const toJump = (kg, jump) => Math.round(kg / jump) * jump || jump;

// The sets of a line that were planned, held against it: { reached, used, holdMissing }.
//   reached: all of them done, at the top of the range with the weaker arm, held as long as planned, and not above maxRpe. An empty
//   RPE doesn't stop it. An empty hold does, as nobody knows: then holdMissing, if the rest is there.
//   used: the lightest weight of those sets. null if a set's real weight is unknown.
// sets: as from setsFrom() in sets.js. real(set): its real weight. goal: seconds, for a progression on hold time. Then the hold decides,
// and the lowest reps are enough.
export function judge(line, sets, real, maxRpe = null, goal = null) {
  const { sets: count, reps, hold: plannedHold } = parseGroup(line);
  const hold = goal ?? plannedHold;
  const planned = sets.slice(0, count ?? 0);
  const weakest = (s) => Math.min(Number(s.repsDone), Number(s.right || s.repsDone));
  if (!count || !reps || planned.length < count || !planned.every((s) => s.done && weakest(s) >= (goal ? reps.min : reps.max) && !(maxRpe && Number(s.rpe) > maxRpe))) return { reached: false };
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

const plannedRpe = (line, rules) => parseGroup(line).rpe ?? rules?.maxRpe ?? MAX_RPE;

// The same, for a person who looks at all sets: then the planned RPE counts, also if the rules allow more.
function limitOf(line, rules, whole) {
  const limit = maxRpeOf(line, rules);
  if (!whole || parseGroup(line).rpeOpen) return limit;
  return Math.min(plannedRpe(line, rules), limit ?? Infinity);
}

// Whether every planned set was far easier than planned. An empty RPE says nothing.
const EASY = 2; // RPE under the plan
const isEasy = (line, sets, rules) => sets.slice(0, parseGroup(line).sets).every((s) => s.rpe && Number(s.rpe) <= plannedRpe(line, rules) - EASY);

// The weight after that many steps, or after one if the machine doesn't go that far: { kg, steps }. null if it can't go up at all.
function stepUp(machine, used, step, steps) {
  const next = nextWeight(machine, used, step * steps);
  if (next) return { kg: next.kg, steps };
  return steps > 1 ? stepUp(machine, used, step, 1) : null;
}

// The line at [week, day, line] in its progression: { found, mine, series }. mine: every line of that exercise, series: the same sets in
// every week, with their targets. null without a progression, and for a max test or back-offs.
function seriesOf({ profile, program, schemes, at: [week, dayIdx, exIdx], suggested, machine }) {
  const dayLines = (w, d) => profile.customExercises?.[`${w}-${d}`] || program[w].days[d].exercises;
  const line = dayLines(week, dayIdx)[exIdx];
  const found = progressionOf(profile, program, schemes, week, dayIdx, exIdx);
  if (!found || found.group.kind === 'test' || found.group.kind === 'backoff') return null;
  const [, session, group] = found.place.key.split('-');
  const mine = Object.entries(found.places).filter(([, p]) => p.exerciseId === found.exercise.id).map(([at, p]) => {
    const [w, d, i] = at.split('-').map(Number);
    return { at: [w, d, i], week: w, key: p.key, line: dayLines(w, d)[i] };
  });
  const isTop = (m) => /\s-\s+top set$/i.test(m.line.name);
  const series = mine.filter((m) => m.key === `${m.week}-${session}-${group}` && m.week < TEST_WEEK && isTop(m) === isTop({ line }))
    .sort((a, b) => a.week - b.week).map((m) => ({ ...m, ...targetOf(m.line, machine, suggested(m.at)) }));
  return { found, mine, series };
}

// The lines beside a top set, on the same day.
const backoffsOf = (mine, place, week) => mine.filter((m) => m.week === week && m.key.startsWith(`${week}-${place.key.split('-')[1]}-`) && m.key !== place.key);

// lightWeeks() going by the plan from before: a week that was adjusted to a lighter lift isn't a light week.
const lightOf = (series, raised, machine, suggested) => lightWeeks(series.map((m) => (m.line.targetKg != null && m.line.targetKg === raised[m.key]?.kg
  ? targetOf({ ...m.line, targetKg: raised[m.key].before }, machine, suggested(m.at)) : m)));

// What to work up to before the weight goes up: the longest hold in the block. null if no hold is planned.
export const holdGoal = (lines) => Math.max(0, ...lines.map((line) => parseGroup(line).hold ?? 0)) || null;


// Whether anything in a log was done. Numbers that are only filled in don't count.
export const isDone = (log) => !!(Array.isArray(log?.sets) ? log.sets.some((s) => s?.done) : log?.repsDone);
const lastDone = (profile, weeks) => weeks.findLast((m) => isDone(profile.logs?.[m.at.join('-')]))?.week;

// What a line of a workout has earned, or null if there's nothing to say. For exercises the person turned this on for, and only for
// the last time one was logged. With back-offs it's the top set's line that earns it.
// at: [week, day, line]. sets(at), suggested(at): a line's logged sets and calculated weight. real(set): its real weight.
// whole: the person looks at all sets (see weightsFromSets), so the planned RPE is the limit and easy sets earn two steps.
// step: the person's own for this exercise, or null. jump: its smallest jump, or null, which is the step without one. raised: the weights the card gave it before, { key: { kg, before } }.
// Returns { kind, exercise, ... }:
//   'more':    kg, used, added, step, steps: two if it was easy, raise: [{ week, key, before }] the weeks to change, light: [{ week, kg }] the ones that stay
//              light, goal: the hold in seconds that was reached, for a progression on hold time, fromE1rm: whether a week to change follows the e1RM now
//   'planned': kg, week. The next week already asks for enough
//   'later':   week. That one is logged already, so what to do next is up to it
//   'hold':    the holds aren't filled in
//   'machine': the weights are a machine's numbers and can't be worked out
//   'heaviest': the machine doesn't go any higher
export function earnedWeight({ profile, program, schemes, at: [week, dayIdx, exIdx], sets, suggested, real, machine, step: own, jump = null, raised = {}, whole = false }) {
  const dayLines = (w, d) => profile.customExercises?.[`${w}-${d}`] || program[w].days[d].exercises;
  const line = dayLines(week, dayIdx)[exIdx];
  if (line.lift) return null;
  const count = parseGroup(line).sets;
  if (!count || sets([week, dayIdx, exIdx]).slice(0, count).filter((s) => s.done).length < count) return null; // the rest takes longer to find out

  const planned = seriesOf({ profile, program, schemes, at: [week, dayIdx, exIdx], suggested, machine });
  if (!planned) return null;
  const { mine, series, found: { place, exercise, scheme, group: { kind } } } = planned;
  if (keepsWeight(scheme)) return null;
  const { rules } = scheme;
  const goal = scheme.method === 'time' ? holdGoal(series.map((m) => m.line)) : null;
  const judged = [judge(line, sets([week, dayIdx, exIdx]), real, limitOf(line, rules, whole), goal)];
  let easy = whole && !goal && isEasy(line, sets([week, dayIdx, exIdx]), rules);
  if (kind === 'top' && rules?.earnedBy !== 'topSet') {
    backoffsOf(mine, place, week).forEach((m) => {
      judged.push(judge(m.line, sets(m.at), real, limitOf(m.line, rules, whole)));
      easy &&= isEasy(m.line, sets(m.at), rules);
    });
  }
  const coming = series.filter((m) => m.week > week);
  if (!coming.length) return null;
  if (judged.some((j) => !j.reached && !j.holdMissing)) return null;
  const about = { exercise: exercise.name };
  const later = lastDone(profile, coming);
  if (later) return { kind: 'later', ...about, week: later };
  if (judged.some((j) => j.holdMissing)) return { kind: 'hold', ...about };

  const target = series.find((m) => m.week === week);
  const { used } = judged[0];
  if (used === null || target?.unknown || coming.some((m) => m.unknown)) return { kind: 'machine', ...about };
  const asked = target?.kg == null ? null : machine ? Math.min(target.kg, settingFor(machine, target.kg)?.kg ?? target.kg) : target.kg;
  if (asked !== null && used < asked - NEAR) return null;

  const light = lightOf(series, raised, machine, suggested);
  const open = coming.filter((m) => !m.calculated && !light[series.indexOf(m)]);
  if (!open.length) return null;
  const step = own || jump || defaultStep(rules);
  const next = stepUp(machine, used, step, easy ? 2 : 1);
  const raise = next ? open.filter((m) => m.kg == null || m.kg < next.kg - 0.05) : [];
  if (!next) return { kind: 'heaviest', ...about };
  if (!raise.length) return { kind: 'planned', ...about, week: open[0].week, kg: open[0].kg };
  return {
    kind: 'more', ...about, kg: next.kg, used, step, steps: next.steps, added: round(next.kg - used),
    raise: raise.map((m) => ({ week: m.week, key: m.key, before: m.line.targetKg ?? null })),
    goal, fromE1rm: raise.some((m) => m.fromE1rm),
    light: coming.filter((m) => light[series.indexOf(m)]).map((m) => ({ week: m.week, kg: m.kg }))
  };
}

// A smaller difference than this isn't worth asking about: about half an RPE is 1.6%.
const WORTH_IT = 0.02;

// What the coming weeks would weigh going by the RPE of this lift, for weeks that get their weight from the e1RM or got it from a lift
// before. The e1RM itself stays. Or null if the plan is right as it is. Takes what earnedWeight does, and:
// part(reps, rpe): what part of a 1RM that is, or undefined. rounding: what the weights are rounded to. raised: the exercise's own weights the card gave, { key: { kg } }.
// earns: the exercise also earns weight through its reps, so more reps with the planned weight is no reason to change it.
// Returns { exercise, used, reps, rpe, asked, later, weeks: [{ week, key, kg, now, before, pick }] }. later: the last week that's logged
// already, so what to do next is up to it. pick: suggested. Those are the next weeks
// with the same reps, or after the last of them the next weeks that are alike.
export function weightsFromLift({ profile, program, schemes, at, sets, suggested, real, machine, part, rounding = 0.5, raised = {}, earns = false }) {
  const [week, dayIdx, exIdx] = at;
  const line = (profile.customExercises?.[`${week}-${dayIdx}`] || program[week].days[dayIdx].exercises)[exIdx];
  if (line.lift) return null;
  const { sets: count } = parseGroup(line);
  // The first one, as the plan's weight is for a set that's fresh.
  const set = sets(at).slice(0, count ?? 0).find((s) => s.done && s.rpe && s.repsDone && s.weightUsed);
  if (!set) return null;
  const reps = Math.min(Number(set.repsDone), Number(set.right || set.repsDone));
  const rpe = Number(set.rpe);
  const used = parseFloat(real(set));
  const lifted = part(reps, rpe);
  if (!(used > 0) || !lifted) return null;

  const planned = seriesOf({ profile, program, schemes, at, suggested, machine });
  if (!planned) return null;
  const { series, found: { exercise, scheme } } = planned;
  if (keepsWeight(scheme)) return null;
  const coming = series.filter((m) => m.week > week);
  const open = coming.filter((m) => m.fromE1rm || (m.line.targetKg != null && m.line.targetKg === raised[m.key]?.kg)).map((m) => {
    const { reps: range, rpe: asks } = parseGroup(m.line);
    const share = range && asks != null && part(range.min, asks);
    const kg = !share ? null : range.min === reps && asks === rpe ? round(used) : toJump((used / lifted) * share, rounding);
    return { week: m.week, key: m.key, kg, now: m.kg, before: m.line.targetKg ?? null, range: range && `${range.min}-${range.max}` };
  }).filter((m) => m.kg);
  if (!open.length) return null;

  const sameReps = open[0].range;
  const end = open.findIndex((m) => m.range !== sameReps);
  const weeks = open.map(({ range, ...m }, i) => ({ ...m, pick: end < 0 || i < end })).filter((m) => m.kg !== m.now);
  const picked = weeks.filter((m) => m.pick && Math.abs(m.kg - m.now) >= m.now * WORTH_IT);
  if (!picked.length) return null;
  const asked = series.find((m) => m.week === week)?.kg ?? null;
  const planKg = asked !== null && machine ? settingFor(machine, asked)?.kg ?? asked : asked;
  if (earns && picked[0].kg > picked[0].now && planKg !== null && used <= Math.max(planKg, asked) + NEAR) return null;
  return { exercise: exercise.name, used, reps, rpe, asked, weeks, later: lastDone(profile, coming) ?? null };
}

const weakerArm = (s) => Math.min(Number(s.repsDone), Number(s.right || s.repsDone));

// The same, going by every planned set instead of the first, for an exercise the person chose that for. Only once they're all done,
// with the back-offs unless the progression goes by the top set. Also for weeks with a target of their own, except light ones.
//   every set at the top of the range and not above the planned RPE: a step up, or two if it was easy (see isEasy)
//   two sets or more (or the only one) under the range, or 1 RPE or more above the plan: down, to what all sets together were worth
//   anything else: the weight that was used stays
// Takes what weightsFromLift does, and step and jump as in earnedWeight.
// Returns the same, and { steps, down }: how many steps up, how many sets were too much. used, reps and rpe are then text: "8, 8, 6",
// or once if every set was the same. now is null for a week without a weight.
export function weightsFromSets({ profile, program, schemes, at, sets, suggested, real, machine, part, step: own, jump = null, rounding = 0.5, raised = {}, earns = false }) {
  const [week, dayIdx, exIdx] = at;
  const line = (profile.customExercises?.[`${week}-${dayIdx}`] || program[week].days[dayIdx].exercises)[exIdx];
  if (line.lift) return null;
  const { sets: count, reps: range } = parseGroup(line);
  const doneOf = (its, where) => sets(where).slice(0, parseGroup(its).sets ?? 0).filter((s) => s.done && s.repsDone);
  const did = doneOf(line, at).filter((s) => s.weightUsed);
  if (!count || !range || did.length < count) return null;
  const weights = did.map((s) => parseFloat(real(s)));
  if (!weights.every((kg) => kg > 0)) return null;

  const planned = seriesOf({ profile, program, schemes, at, suggested, machine });
  if (!planned) return null;
  const { mine, series, found: { place, exercise, scheme, group: { kind } } } = planned;
  if (keepsWeight(scheme)) return null;
  const { rules } = scheme;
  const all = [{ line, did }];
  if (kind === 'top' && rules?.earnedBy !== 'topSet') all.push(...backoffsOf(mine, place, week).map((m) => ({ line: m.line, did: doneOf(m.line, m.at) })));
  if (all.some((l) => l.did.length < (parseGroup(l.line).sets ?? 0))) return null;

  const target = plannedRpe(line, rules);
  const share = part(range.min, target);
  const step = own || jump || defaultStep(rules);
  const asked = series.find((m) => m.week === week)?.kg ?? null;
  const planKg = asked !== null && machine ? settingFor(machine, asked)?.kg ?? asked : asked;
  // What the plan would ask for going by each set. A set without an RPE counts as hard as planned.
  const worth = !share ? [] : did.map((s, i) => (weights[i] / part(weakerArm(s), Number(s.rpe || target))) * share).filter((kg) => kg > 0);
  const together = worth.length ? toJump(worth.reduce((a, b) => a + b, 0) / worth.length, rounding) : null;
  const tooMuch = all.flatMap((l) => {
    const { reps, rpeOpen } = parseGroup(l.line);
    return l.did.filter((s) => (reps && weakerArm(s) < reps.min) || (!rpeOpen && Number(s.rpe) >= plannedRpe(l.line, rules) + 1));
  }).length;
  const down = tooMuch >= Math.min(2, all.reduce((n, l) => n + l.did.length, 0)) ? tooMuch : 0;
  // The planned weight, if that's among what was used.
  const [lightest, heaviest] = [Math.min(...weights), Math.max(...weights)];
  const used = planKg === null ? lightest : Math.min(Math.max(planKg, lightest), heaviest);
  let steps = 0;
  let base = used;
  if (down) {
    base = Math.min(together ?? used - step, used - Math.min(rounding, step));
  } else if (planKg !== null && used < planKg - NEAR) { // lighter than planned: only as much less as the sets say
    base = Math.min(asked, Math.max(used, together ?? used));
  } else {
    const goal = scheme.method === 'time' ? holdGoal(series.map((m) => m.line)) : null;
    // Without a range, the planned reps at the planned RPE are the plan, and no reason for more.
    const stronger = goal || range.max > range.min || (worth.length === count && Math.min(...worth) > used + NEAR);
    const reached = all.every((l, i) => judge(l.line, l.did, real, limitOf(l.line, rules, true), i ? null : goal).reached);
    const up = stronger && reached ? stepUp(machine, lightest, step, !goal && all.every((l) => isEasy(l.line, l.did, rules)) ? 2 : 1) : null;
    if (up) ({ kg: base, steps } = up);
  }
  if (!(base > 0)) return null;

  const light = lightOf(series, raised, machine, suggested);
  const coming = series.filter((m) => m.week > week && !m.calculated && !m.unknown);
  const open = coming.map((m) => {
    const { reps } = parseGroup(m.line);
    const range2 = reps && `${reps.min}-${reps.max}`;
    const sameReps = range2 === `${range.min}-${range.max}`;
    const given = m.line.targetKg != null && m.line.targetKg === raised[m.key]?.kg;
    const about = { week: m.week, key: m.key, now: m.kg, before: m.line.targetKg ?? null, range: range2 };
    if (m.fromE1rm || (given && raised[m.key].before == null)) {
      const asks = plannedRpe(m.line, rules);
      const its = reps && part(reps.min, asks);
      return { ...about, kg: reps?.min === range.min && asks === target ? round(base) : its && share ? toJump((base / share) * its, rounding) : null };
    }
    // Its own weight is a plan too: only a step up or down changes it, and only a week that needs it.
    const changes = !light[series.indexOf(m)] && (m.kg == null ? steps || down : steps ? m.kg < base - 0.05 : down && sameReps && m.kg > base + 0.05);
    return { ...about, own: true, kg: changes ? round(base) : null };
  }).filter((m) => m.kg);
  if (!open.length) return null;

  const end = open.findIndex((m) => m.range !== open[0].range);
  // Less weight in a plan that goes up by itself: just the next week, as the ones after it may still work out.
  const weeks = open.map(({ range: _, own: planned, ...m }, i) => ({ ...m, pick: planned ? !!steps || i === 0 : end < 0 || i < end })).filter((m) => m.kg !== m.now);
  // A step is what the person chose, however small.
  const picked = weeks.filter((m) => m.pick && (m.now == null || Math.abs(m.kg - m.now) >= (steps || down ? NEAR : m.now * WORTH_IT)));
  if (!picked.length) return null;
  if (earns && (picked[0].now == null ? steps : picked[0].kg > picked[0].now) && (planKg === null || used <= Math.max(planKg, asked) + NEAR)) return null;
  const text = (values) => (new Set(values).size > 1 ? values.join(', ') : String(values[0]));
  return {
    exercise: exercise.name, used: text(weights), reps: text(did.map(weakerArm)), rpe: did.some((s) => s.rpe) ? text(did.map((s) => s.rpe || '–')) : '',
    steps, down, asked, weeks, later: lastDone(profile, series.filter((m) => m.week > week)) ?? null
  };
}

// Gives weeks another target. changes: [{ key, kg, from }], key as in raise; kg null takes it out. Only where it still is from, if
// that's given, and never in a logged week. Returns what to save in the profile, or null if nothing changes.
export function changeTargets(profile, program, schemes, at, changes) {
  const { places, place } = progressionOf(profile, program, schemes, ...at) ?? {};
  let data = null;
  for (const { key, kg, from } of places ? changes : []) {
    const found = Object.entries(places).find(([, p]) => p.exerciseId === place.exerciseId && p.key === key)?.[0];
    if (!found || isDone(profile.logs?.[found])) continue;
    const now = { ...profile, ...data };
    const [w, d, i] = found.split('-').map(Number);
    const line = (now.customExercises?.[`${w}-${d}`] || program[w].days[d].exercises)[i];
    if (from !== undefined && line.targetKg !== from) continue;
    data = { ...data, ...setTarget(now, program, schemes, found, kg) };
  }
  return data;
}
