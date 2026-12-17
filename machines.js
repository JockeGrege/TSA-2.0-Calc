// What a machine's number means in real weight, and back. Pure functions, like library.js.
// machine: { id, name, note, kind, settings, plates, readings, coefficients, fixed, thumb, picture }
//   kind: 'measured' (a curve through readings) or 'direct' (1:1, the machine's number is the real weight).
//   settings: the weights that can be set, ascending. May be empty for 'direct'.
//   plates: the small plates there are to put on the stack. They go through the cable, so 40 + 1.25 counts as 41.25 on the curve.
//   readings: [{ setting, real }], measured by the person. Half-filled ones have a null.
//   coefficients: null to calculate them from the readings, or [a, b, c, d] the person typed, for a·s³ + b·s² + c·s + d.
//   fixed: [{ setting, real }], real weights the person corrected by hand. These go before the curve.
//   thumb, picture: the same picture, small and large, as data URLs. Or null.

const DEGREE = 3;
const MAX_KG = 1000;
export const PLATES = [0.25, 0.5, 1, 1.25, 1.5, 2, 2.5, 5];
const WORTH_A_PLATE = 0.25; // a plate has to bring the weight at least this much closer to the target
export const newMachine = (id) => ({ id, name: '', note: '', kind: 'measured', settings: [], plates: [], readings: [], coefficients: null, fixed: [], thumb: null, picture: null });

// A machine from a shared profile, so written by someone else: only numbers where numbers belong. No pictures.
export function cleanMachine(data) {
  const number = (value) => (Number.isFinite(value) ? value : null);
  const numbers = (list) => (Array.isArray(list) ? list.map(number).filter((n) => n !== null) : []);
  const pairs = (list) => (Array.isArray(list) ? list.map((r) => ({ setting: number(r?.setting), real: number(r?.real) })) : []);
  const coefficients = numbers(data?.coefficients);
  return {
    ...newMachine(String(data?.id ?? '')),
    name: String(data?.name ?? ''),
    kind: data?.kind === 'direct' ? 'direct' : 'measured',
    settings: numbers(data?.settings).sort(ascending),
    plates: numbers(data?.plates),
    readings: pairs(data?.readings),
    coefficients: coefficients.length === DEGREE + 1 ? coefficients : null,
    fixed: pairs(data?.fixed).filter((r) => r.setting !== null && r.real !== null)
  };
}

const tenth = (kg) => Math.round(kg * 10) / 10;
const ascending = (a, b) => a - b;

// ========== TYPED NUMBERS ==========
// null for anything that isn't a number. Commas count as decimal points.
export function parseKg(text) {
  const value = parseNumber(text);
  return value === null || value < 0 || value > MAX_KG ? null : value;
}

// Also negative and as "7.69e-4", for coefficients.
export function parseNumber(text) {
  const clean = String(text ?? '').trim().replace(',', '.').replace('−', '-');
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(clean) ? Number(clean) : null;
}

// A list of weights in any layout: "2.5, 5, 7.5", "[15, 17.5]", or "2,5 5 7,5" where the comma is a decimal point.
export function parseSettings(text) {
  const decimalComma = !/\d\.\d/.test(text) && /\d,\d/.test(text) && /\d[\s;]+\d/.test(text);
  const found = (decimalComma ? text.replace(/(\d),(\d)/g, '$1.$2') : text).match(/\d+(?:\.\d+)?/g) || [];
  return [...new Set(found.map(Number))].filter((s) => s <= MAX_KG).sort(ascending);
}

export function evenSettings(from, to, step) {
  if (!(step > 0) || to < from || (to - from) / step > 400) return [];
  return Array.from({ length: Math.floor((to - from) / step + 1e-9) + 1 }, (_, i) => Math.round((from + i * step) * 1000) / 1000);
}

// ========== THE CURVE ==========
const complete = (machine) => machine.readings.filter((r) => r.setting != null && r.real != null);
const curve = ([a, b, c, d], s) => ((a * s + b) * s + c) * s + d;

// The third-degree polynomial closest to the readings (least squares): through all of them if there are four. With fewer
// settings measured, the highest degree they allow; null with fewer than two.
export function fitCurve(readings) {
  const xs = readings.map((r) => r.setting);
  const degree = Math.min(DEGREE, new Set(xs).size - 1);
  if (degree < 1) return null;
  // Worked out around the middle of the settings, where the numbers stay small enough to keep their precision.
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
  const scale = (Math.max(...xs) - Math.min(...xs)) / 2;
  const powers = xs.map((x) => Array.from({ length: degree + 1 }, (_, i) => ((x - middle) / scale) ** i));
  const sum = (f) => readings.reduce((total, r, n) => total + f(powers[n], r.real), 0);
  const rows = powers[0].map((_, i) => [...powers[0].map((_, j) => sum((p) => p[i] * p[j])), sum((p, real) => p[i] * real)]);
  const [k0, k1 = 0, k2 = 0, k3 = 0] = solve(rows).map((k, i) => k / scale ** i);
  return [k3, k2 - 3 * k3 * middle, k1 - 2 * k2 * middle + 3 * k3 * middle ** 2, k0 - k1 * middle + k2 * middle ** 2 - k3 * middle ** 3];
}

// Gaussian elimination. rows: each equation's factors, then its result.
function solve(rows) {
  const n = rows.length;
  for (let i = 0; i < n; i++) {
    const best = rows.slice(i).reduce((top, row) => (Math.abs(row[i]) > Math.abs(top[i]) ? row : top));
    rows[rows.indexOf(best)] = rows[i];
    rows[i] = best;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const factor = rows[j][i] / rows[i][i];
      rows[j] = rows[j].map((value, k) => value - factor * rows[i][k]);
    }
  }
  return rows.map((row, i) => row[n] / row[i]);
}

export const coefficientsOf = (machine) => machine.coefficients ?? fitCurve(complete(machine));

// Where the curve can be trusted: between the lightest and the heaviest reading. Typed coefficients without readings
// count everywhere.
export function measuredRange(machine) {
  const xs = complete(machine).map((r) => r.setting);
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : [-Infinity, Infinity];
}

// The curve's weight, not rounded. Past the readings a third-degree curve soon goes wrong, so there it continues in a
// straight line.
function onCurve(coefficients, [low, high], setting) {
  if (setting >= low && setting <= high) return curve(coefficients, setting);
  const end = setting < low ? low : high;
  const [a, b, c] = coefficients;
  const slope = (3 * a * end + 2 * b) * end + c;
  const average = high > low ? (curve(coefficients, high) - curve(coefficients, low)) / (high - low) : 1;
  return curve(coefficients, end) + (slope > 0 ? slope : average) * (setting - end);
}

// What a setting really weighs: { kg, estimate, corrected }, or null if the machine isn't measured yet. estimate: it's outside
// the readings. plate: what's added on the stack.
export function realWeight(machine, setting, plate = 0) {
  return weigher(machine)(setting, plate);
}

// realWeight for one machine, with its curve worked out once: for many weights on it.
function weigher(machine) {
  if (machine.kind === 'direct') return (setting, plate = 0) => ({ kg: Math.round((setting + plate) * 1000) / 1000, estimate: false, corrected: false });
  const coefficients = coefficientsOf(machine);
  const range = coefficients && measuredRange(machine);
  return (setting, plate = 0) => weighOn(machine, coefficients, range, setting, plate);
}

function weighOn(machine, coefficients, range, setting, plate) {
  const total = setting + plate;
  const own = machine.fixed.find((f) => f.setting === setting);
  if (own && !plate) return { kg: own.real, estimate: false, corrected: true };
  if (!coefficients) return null;
  const weigh = (s) => onCurve(coefficients, range, s);
  // On a corrected weight, a plate adds what it adds on the curve.
  const kg = own ? own.real + weigh(total) - weigh(setting) : weigh(total);
  return { kg: Math.max(0, tenth(kg)), estimate: total < range[0] || total > range[1], corrected: !!own };
}

// The setting closest to a real weight: { setting, plates, kg, estimate, limit }, or null. plates: the machine's own plates to add,
// each at most once, if they come clearly closer: every plate more has to bring it WORTH_A_PLATE closer. limit: 'heaviest' or
// 'lightest' if the machine doesn't go as far as that weight.
export function settingFor(machine, real) {
  if (machine.kind === 'direct' && !machine.settings.length) return { setting: real, kg: real, estimate: false, limit: null };
  const weigh = weigher(machine);
  const withPlates = (plates) => machine.settings.map((setting) => ({ setting, plates, ...weigh(setting, plates.reduce((a, b) => a + b, 0)) })).filter((o) => o.kg != null);
  const bare = withPlates([]);
  if (!bare.length) return null;
  const off = (o) => Math.abs(o.kg - real);
  const closest = (list) => list.reduce((best, o) => (off(o) < off(best) ? o : best));
  // Every combination of the plates, as [[], [0.5], [1.25], [0.5, 1.25], ...], smallest plates first.
  const sizes = [...new Set((machine.plates ?? []).map(Number))].sort((a, b) => a - b);
  // Of combinations that add up to the same, the one with the fewest plates.
  const all = sizes.reduce((list, kg) => [...list, ...list.map((c) => [...c, kg])], [[]]);
  const sum = (c) => Math.round(c.reduce((a, b) => a + b, 0) * 1000);
  const combos = [...new Map(all.sort((a, b) => a.length - b.length).map((c) => [sum(c), c]).reverse()).values()];
  const byCount = sizes.map((_, n) => combos.filter((c) => c.length === n + 1).flatMap(withPlates));
  const options = [bare, ...byCount].flat();
  const best = byCount.reduce((chosen, list) => {
    const better = list.length && closest(list);
    return better && off(chosen) - off(better) >= WORTH_A_PLATE - 1e-9 ? better : chosen;
  }, closest(bare));
  const { setting, plates, kg, estimate } = best;
  const weights = options.map((o) => o.kg);
  const limit = real > Math.max(...weights) ? 'heaviest' : real < Math.min(...weights) ? 'lightest' : null;
  return { setting, ...(plates.length ? { plates } : {}), kg, estimate, limit };
}

// How far the curve is from each reading, in the order of machine.readings. null for a half-filled one.
export function misses(machine) {
  const coefficients = coefficientsOf(machine);
  return machine.readings.map(({ setting, real }) => {
    if (!coefficients || setting == null || real == null) return null;
    const kg = tenth(curve(coefficients, setting));
    return { kg, off: tenth(kg - real) };
  });
}

// The first stretch where more on the machine would be less in real weight, as [from, to], or null. Then a reading is probably wrong.
export function wrongWay(machine) {
  if (machine.kind === 'direct' || !coefficientsOf(machine)) return null;
  const [low, high] = measuredRange(machine);
  const between = Number.isFinite(low) ? Array.from({ length: 21 }, (_, i) => low + ((high - low) * i) / 20) : [];
  const steps = [...new Set([...between, ...machine.settings])].sort(ascending);
  const weigh = (s) => machine.fixed.find((f) => f.setting === s)?.real ?? onCurve(coefficientsOf(machine), [low, high], s);
  const falls = (n) => n > 0 && n < steps.length && weigh(steps[n]) < weigh(steps[n - 1]) - 0.05;
  const start = steps.findIndex((_, n) => falls(n));
  if (start < 0) return null;
  let end = start;
  while (falls(end + 1)) end++;
  return [tenth(steps[start - 1]), tenth(steps[end])];
}
