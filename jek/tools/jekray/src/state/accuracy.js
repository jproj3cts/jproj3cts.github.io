import { clamp } from '../../../shared/core/limits.js';
import { allParts, project } from './project.js';
import { hooks } from '../core/hooks.js';

/* The bench's accuracy: Draft, Normal, Fine or Custom, one choice for how finely its light is worked out, as the light
   model is one choice for which model works it out. Normal is the figures the bench always had. It sets the numbers
   that are the model's resolution, never its physics:
   - each source's rays and field grid, and a fibre tip's, while they are at the level's own figure (a part whose
     count was set by hand keeps it: raysSet / popSet, or a count that is not the level's);
   - the bench's power floor, while it is the level's;
   - the samples the engines take of their own accord (a screen's map, the 3D view's volume, a steep focus's pupil, a
     particle's dipoles and the cone of its scattered light, a cavity's scan): accN, each its own knob.
   A level is a spec: rays (times Normal's), grid (points), floor (%), and a factor on Normal for each engine's knob.
   Custom is the bench's own spec (project.accCustom), set in its window.
   Following weak reflections stays its own setting: it changes which light is followed, not how finely. */
export const ACCURACIES = ['draft', 'normal', 'fine', 'custom'];
/* the engines' own knobs, each a factor on its Normal figure */
export const ACC_KNOBS = ['map', 'vol', 'pupil', 'dip', 'cone', 'cav'];
const preset = (f, grid, floor) => ({ rays: f, grid, floor, ...Object.fromEntries(ACC_KNOBS.map(k => [k, f])) });
export const ACC_PRESETS = { draft: preset(0.5, 128, 1), normal: preset(1, 256, 0.1), fine: preset(2, 512, 0.01) };
const GRIDS = [128, 256, 512, 1024];
/* a Custom spec as kept: every value present and in its range (Normal's where missing) */
export function normAccCustom(c) {
  c = c && typeof c === 'object' ? c : {};
  const n = ACC_PRESETS.normal, f = (v, d, lo, hi) => (Number.isFinite(+v) && +v > 0 ? clamp(+v, lo, hi) : d);
  return { rays: f(c.rays, n.rays, 0.1, 10), grid: GRIDS.includes(+c.grid) ? +c.grid : n.grid, floor: f(c.floor, n.floor, 1e-6, 50),
    ...Object.fromEntries(ACC_KNOBS.map(k => [k, f(c[k], 1, 0.25, 4)])) };
}
export const accuracyOf = p => ACCURACIES.includes(p && p.accuracy) ? p.accuracy : 'normal';
export const accuracy = () => accuracyOf(project);
/* the spec of a level (a name, or a spec itself) */
export const accSpec = (a = accuracy(), p = project) => (a && typeof a === 'object' ? a : a === 'custom' ? normAccCustom(p && p.accCustom) : ACC_PRESETS[a] || ACC_PRESETS.normal);
/* what the traces and fields are keyed by: the level, and a Custom spec's values */
export const accuracyKey = () => accuracy() === 'custom' ? 'custom' + JSON.stringify(accSpec()) : accuracy();
/* a count the engine chooses for itself, its knob's factor on its Normal figure n */
export const accN = (n, lo = 1, hi = Infinity, knob = 'map') => clamp(Math.round(n * (accSpec()[knob] || 1)), lo, hi);

export const autoPop = a => accSpec(a).grid;
export const autoFloor = a => accSpec(a).floor;
/* a part's rays at a level: a source's fan (a lamp's rays in all), a fibre tip's */
const raysKey = el => el.type === 'fibre' ? 'emitRays' : 'rays';
function baseRays(el) {
  if (el.type === 'fibre') return 5;
  return el.lamp ? (el.lampShape === 'chip' ? 200 : el.lampFlat ? 180 : 500) : 11;
}
export function autoRays(el, a) {
  const n = Math.round(baseRays(el) * accSpec(a).rays);
  return el.type === 'fibre' ? clamp(n, 1, 51) : clamp(n, 1, 1001);
}
const counted = el => el && (el.type === 'source' && !el.mmw || el.type === 'fibre');
/* does a part's count follow the bench's level a (its rays, its field grid)? */
export const raysFollow = (el, a = accuracy()) => counted(el) && !el.raysSet && el[raysKey(el)] === autoRays(el, a);
export const popFollows = (el, a = accuracy()) => counted(el) && !el.popSet && el.popN === autoPop(a);
export const floorFollows = (p = project, a = accuracyOf(p)) => !p.floorSet && p.minPower === autoFloor(accSpec(a, p));

/* a part's counts that follow the bench, moved from spec `from` to spec `to` */
export function accuracyPart(el, from, to) {
  if (!counted(el)) return;
  if (raysFollow(el, from)) el[raysKey(el)] = autoRays(el, to);
  if (popFollows(el, from)) el.popN = autoPop(to);
}
/* a new part: its counts at the bench's level (its own make gives Normal's) */
export function accuracyNew(el) { if (el) accuracyPart(el, 'normal', accSpec()); return el; }
/* the bench's level set (and, for Custom, its spec): every part's counts that followed the old one, and the power
   floor if it did, moved to the new */
export function setAccuracy(level, custom) {
  const to = ACCURACIES.includes(level) ? level : 'normal', from = accSpec();
  const toC = to === 'custom' ? normAccCustom(custom || project.accCustom || (accuracy() !== 'custom' ? from : null)) : null;
  const toSpec = toC || ACC_PRESETS[to];
  if (to === accuracy() && JSON.stringify(from) === JSON.stringify(toSpec)) return false;
  for (const el of allParts()) accuracyPart(el, from, toSpec);
  if (floorFollows(project, accuracy())) project.minPower = toSpec.floor;
  project.accuracy = to;
  if (toC) project.accCustom = toC;
  hooks.accuracySet();
  return true;
}
/* a count set by hand from a panel: it keeps its value whatever the level */
export function countSet(el, what) { if (counted(el)) { if (what === 'pop') el.popSet = true; else el.raysSet = true; } }
