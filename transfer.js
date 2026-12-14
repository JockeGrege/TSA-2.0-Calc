// What an exported file holds: a profile, and the part of the account's library it uses. Pure functions, like library.js.
// file: { schemaVersion, exportedAt, name, ...PROFILE_FIELDS, library }
// library: { schemes: [scheme], machines: [machine, picture included], exercises: { id: details }, colors: { schemeId: color } }
//   Own schemes, machines and exercise details belong to the account, not to a profile (see firebase-init.js).

import { originalLibrary, resolveProfile } from './library.js';

export const FILE_VERSION = 2; // 1: without links, machines, boardLayout and library

// Everything of a profile that goes in the file. Left out on purpose: the share link, hidden, and the board's undo.
export const PROFILE_FIELDS = ['maxes', 'rounding', 'customExercises', 'e1rms', 'logs', 'plateSettings', 'trackedLifts', 'trackSbd', 'weekTitles', 'links', 'machines', 'boardLayout'];

const without = (object, ...fields) => Object.fromEntries(Object.entries(object).filter(([name]) => !fields.includes(name)));
const pick = (object, ids) => Object.fromEntries([...ids].filter((id) => object?.[id] !== undefined).map((id) => [id, object[id]]));

// The ids of the machines a profile needs: chosen for an exercise, or used in a log.
export function machinesUsed(profile) {
  const logged = Object.values(profile.logs || {}).flatMap((log) => [log, ...(log?.sets || [])]).map((entry) => entry?.machine);
  return new Set([...Object.values(profile.machines || {}), ...logged].filter(Boolean));
}

// account: { schemes, machines, exercises, colors }, everything the account has.
// Returns { file, missing }. missing: { schemes, machines }, how many the profile refers to that the account doesn't have.
export function buildExport(profile, name, account, program, exportedAt) {
  const choices = Object.entries(profile.links || {});
  const chosen = new Set(choices.map(([, choice]) => choice.schemeId));
  const schemes = account.schemes.filter((s) => chosen.has(s.id));
  const known = new Set([...schemes, ...originalLibrary(program).schemes].map((s) => s.id));

  const used = machinesUsed(profile);
  const machines = account.machines.filter((m) => used.has(m.id));

  const { found } = resolveProfile(profile, program, account.schemes);
  const exerciseIds = new Set([...found.exercises.map((e) => e.id), ...choices.map(([id]) => id)]);
  // An own scheme without a colour shows the colour of the one it started as.
  const colored = new Set([...found.links.map((l) => l.schemeId), ...schemes.flatMap((s) => [s.id, s.from])].filter(Boolean));

  return {
    file: {
      schemaVersion: FILE_VERSION,
      exportedAt,
      name,
      ...pick(profile, PROFILE_FIELDS),
      library: {
        schemes: schemes.map((s) => without(s, 'updatedAt')),
        machines: machines.map((m) => without(m, 'updatedAt')),
        exercises: Object.fromEntries(Object.entries(pick(account.exercises, exerciseIds)).map(([id, d]) => [id, without(d, 'updatedAt')])),
        colors: pick(account.colors?.schemes, colored)
      }
    },
    missing: {
      schemes: [...chosen].filter((id) => !known.has(id)).length,
      machines: used.size - machines.length
    }
  };
}

const count = (n, one) => (n ? [`${n} ${one}${n === 1 ? '' : 's'}`] : []);

// "2 progressions and 1 machine", or '' for none.
export const countText = ({ schemes, machines }) => [...count(schemes, 'progression'), ...count(machines, 'machine')].join(' and ');
