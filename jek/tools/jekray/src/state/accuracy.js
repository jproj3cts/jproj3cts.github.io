import { clamp } from '../core/constants.js';
import { allParts, project } from './project.js';

/* The bench's accuracy: Draft, Normal or Fine, one choice for how finely its light is worked out, as the light model is
   one choice for which model works it out. Normal is the figures the bench always had. It sets the numbers that are
   the model's resolution, never its physics:
   - each source's rays and field grid, and a fibre tip's, while they are at the level's own figure (a part whose
     count was set by hand keeps it: raysSet / popSet, or a count that is not the level's);
   - the bench's power floor, while it is the level's;
   - the samples the engines take of their own accord (a screen's map, the 3D view's volume, a steep focus's pupil, a
     particle's dipoles and the cone of its scattered light, a cavity's scan, a drive's levels): accN.
   Following weak reflections stays its own setting: it changes which light is followed, not how finely. */
export const ACCURACIES = ['draft', 'normal', 'fine'];
const ACC_F = { draft: 0.5, normal: 1, fine: 2 };
export const accuracyOf = p => ACCURACIES.includes(p && p.accuracy) ? p.accuracy : 'normal';
export const accuracy = () => accuracyOf(project);
export const accFactor = (a = accuracy()) => ACC_F[a] || 1;
/* a count the engine chooses for itself, raised or lowered with the bench's accuracy (its Normal figure n) */
export const accN = (n, lo = 1, hi = Infinity) => clamp(Math.round(n * accFactor()), lo, hi);

const ACC_POP = { draft: 128, normal: 256, fine: 512 };
const ACC_FLOOR = { draft: 1, normal: 0.1, fine: 0.01 };
export const autoPop = a => ACC_POP[a] || 256;
export const autoFloor = a => ACC_FLOOR[a] || 0.1;
/* a part's rays at a level: a source's fan (a lamp's rays in all), a fibre tip's */
const raysKey = el => el.type === 'fibre' ? 'emitRays' : 'rays';
function baseRays(el) {
  if (el.type === 'fibre') return 5;
  return el.lamp ? (el.lampFlat ? 180 : 500) : 11;
}
export function autoRays(el, a) {
  const n = Math.round(baseRays(el) * accFactor(a));
  return el.type === 'fibre' ? clamp(n, 1, 51) : clamp(n, 1, 1001);
}
const counted = el => el && (el.type === 'source' && !el.mmw || el.type === 'fibre');
/* does a part's count follow the bench's level a (its rays, its field grid)? */
export const raysFollow = (el, a = accuracy()) => counted(el) && !el.raysSet && el[raysKey(el)] === autoRays(el, a);
export const popFollows = (el, a = accuracy()) => counted(el) && !el.popSet && el.popN === autoPop(a);
export const floorFollows = (p = project, a = accuracyOf(p)) => !p.floorSet && p.minPower === autoFloor(a);

/* a part's counts that follow the bench, moved from level `from` to level `to` */
export function accuracyPart(el, from, to) {
  if (!counted(el)) return;
  if (raysFollow(el, from)) el[raysKey(el)] = autoRays(el, to);
  if (popFollows(el, from)) el.popN = autoPop(to);
}
/* a new part: its counts at the bench's level (its own make gives Normal's) */
export function accuracyNew(el) { if (el) accuracyPart(el, 'normal', accuracy()); return el; }
/* set the bench's level: every part's counts that followed the old one, and the power floor if it did */
export function setAccuracy(level) {
  const to = ACCURACIES.includes(level) ? level : 'normal', from = accuracy();
  if (to === from) return false;
  for (const el of allParts()) accuracyPart(el, from, to);
  if (floorFollows(project, from)) project.minPower = autoFloor(to);
  project.accuracy = to;
  return true;
}
/* a count set by hand from a panel: it keeps its value whatever the level */
export function countSet(el, what) { if (counted(el)) { if (what === 'pop') el.popSet = true; else el.raysSet = true; } }
