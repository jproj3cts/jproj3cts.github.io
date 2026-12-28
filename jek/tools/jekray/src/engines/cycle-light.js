import { hooks } from '../core/hooks.js';
import { CLOCK, clockShown, viewTime } from '../state/clock.js';
import { project } from '../state/project.js';
import { ELEC, ELEC_IN, steadySig } from './elec.js';
import { beamMw, beamNames, cycleMost, rayMw, rayName } from './steady.js';
import { lastTrace, loadGen } from './trace.js';

/* ==========================================================================
   How bright a beam that a drive changes is drawn while the bench is seen moving: in proportion to its power, against its
   own brightest moment of the cycle, where it is as bright as any beam of that power is drawn (ui/render.js, by a log scale
   over four decades). On that scale alone 0.65 to 1 mW was 0.85 to 1 of the drawn strength, and most who watched saw nothing
   move. A beam nothing drives is at its most at every moment, so it is drawn as it always was, and so is every beam in
   Steady state.
   A beam's most is taken from the moments its steady light was made of, where that has been worked out for the bench as it
   is (steady.js cycleMost), and from the moments shown since: nothing is traced for it. Those shown are kept over two
   stretches of a cycle or more each, so that one that was drawn before its light was all
   worked out is let go of (none is while a drive is held by itself, which may be all that keeps a beam from its most).
   ========================================================================== */
const SPAN = 8, SAME = 1e-4, GROWN = 0.005;
/* bench: the bench at rest that the figures are of; now, was: the most in this stretch of time and in the last, name ->
   [mW, w]; driven: the names seen to change with the bench as it is; gen: up by one as a figure grows by more than GROWN;
   span: how long a stretch is; left: some drive is too quick to be seen (both the bench's, so asked once for it) */
const K = { bench: '', now: new Map(), was: new Map(), driven: new Set(), from: 0, gen: 0, span: SPAN, left: false };
let last = { L: null, T: null, bench: '', out: null };
const past = t => { if (t < K.from) K.from = t; if (!CLOCK.hold.size && t - K.from > K.span) { K.was = K.now; K.now = new Map(); K.from = t; } };
/* the light on show, L ({ beams, rays }), as it is to be drawn: null in Steady state; else { beams, rays: a list one for one
   with L's, each null where it is drawn as ever, or [its power now over its most, its share of its launch then over that now] } */
export function cycleLight(L) {
  const T = viewTime();
  if (T === null || !L || !lastTrace) return null;
  const rest = ELEC_IN.restKey(), bench = loadGen + '|' + project.tab + '|' + CLOCK.rate + '|' + rest;
  if (last.L === L && last.T === T && last.bench === bench) return last.out;
  if (K.bench !== bench) {
    // (a part moved by hand, or by a sweep, is another bench at every step: the beams known to be driven keep their most)
    const on = K.bench.startsWith(loadGen + '|') && (hooks.playing() || hooks.byHand()), keep = M => new Map(on ? [...M].filter(([k]) => K.driven.has(k)) : []);
    K.now = keep(K.now); K.was = keep(K.was); if (!on) { K.driven.clear(); K.from = clockShown(); }
    K.bench = bench; K.gen++; K.span = Math.max(SPAN, 2 / (ELEC.driveRates()[0] || 1)); K.left = steadySig() !== '';
  }
  past(clockShown());
  // (what is too quick to be seen is at its mean here: the steady light's moments, which go through it, are then no guide)
  const seed = K.left ? null : cycleMost(rest);
  const names = beamNames(L.beams || []), one = new Map(), had = k => { let q = K.now.get(k); for (const M of [K.was, seed]) { const v = M && M.get(k); if (v && !(q && q[0] >= v[0])) q = v; } return q; };
  const put = (k, p, w) => { const q = one.get(k); if (!q || p > q[0]) one.set(k, [p, w]); };
  (L.beams || []).forEach((b, i) => put(names[i], beamMw(b, lastTrace), b.w === undefined ? 1 : b.w));
  const rays = (L.rays || []).map(rayName);
  (L.rays || []).forEach((r, i) => put(rays[i], rayMw(r, lastTrace), r.w));
  const at = new Map();
  for (const [k, v] of one) {
    const q = had(k), m = K.now.get(k);
    if (q && Math.abs(v[0] - q[0]) > SAME * q[0]) K.driven.add(k);
    if (!m || v[0] > m[0]) K.now.set(k, v);
    if (q && v[0] > q[0] * (1 + GROWN)) K.gen++;
    at.set(k, q && q[0] > v[0] * (1 + SAME) ? q : null);
  }
  const of = (k, p, w) => { const q = at.get(k); return q ? [p / q[0], w > 0 ? q[1] / w : 1] : null; };
  const out = { beams: names.map((k, i) => of(k, beamMw(L.beams[i], lastTrace), L.beams[i].w)), rays: rays.map((k, i) => at.get(k) ? [one.get(k)[0] / at.get(k)[0], at.get(k)[1] / (one.get(k)[1] || 1)] : null) };
  last = { L, T, bench, out };
  return out;
}
/* is a drive's cycle on show, going on or paused: what is drawn to one scale through it (a screen's map, the field in 3D) is
   then drawn so. By the bench at rest, the tab and the view: another of any has a scale of its own */
export const cycleShown = () => (viewTime() !== null && (ELEC.driveGroups().length > 0 || ELEC.drivesMoving()) ? loadGen + '|' + project.tab + '|' + CLOCK.rate + '|' + ELEC_IN.restKey() : '');
/* what a picture kept of the light goes by, besides the light */
export const cycleGen = () => (viewTime() === null ? 0 : K.gen);
