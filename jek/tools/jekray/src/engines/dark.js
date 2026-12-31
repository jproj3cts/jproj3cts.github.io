import { facesOf } from '../core/det-pair.js';
import { pdArea } from '../core/pd-model.js';
import { detBox, detHoused } from '../core/det-housing.js';
import { ccdBody } from '../parts/ccd.js';
import { allParts, project } from '../state/project.js';
import { VSRC, getEl, lightMode } from '../state/elements.js';
import { hooks } from '../core/hooks.js';
import { TRACE_STATEFUL, holdTrace, lastTrace, lastTraceMs, traceScene, zOf } from './trace.js';
import { ccdRead } from './ccd.js';
import { isNetPd, netPdReading } from './detector.js';
import { detectorReading } from './fibre-face.js';
import { screenStats } from './screen-stats.js';
import { stepStore } from './sweep-store.js';
import { deg } from '../core/maths.js';
import { viewTime } from '../state/clock.js';
import { ELEC_IN } from './elec.js';

/* ---------- Why a part is dark ----------
   In words, for the line under its name and the Bench panel (ui/optimise.js, ui/readouts.js), from what is on the
   bench and the last trace; '' when none of these is why. */
/* nothing on the bench sends light: no source, or every one at 0 mW (a fibre laser, an amplifier or a chip may send some) */
export function noSource() {
  const src = project.elements.filter(e => e.type === 'source');
  if (VSRC.size || project.elements.some(e => e.type === 'pic' || (e.type === 'fcomp' && (e.kind === 'laser' || e.kind === 'amp')))) return '';
  if (!src.length) return allParts().some(e => e.type === 'source') ? 'the source is suppressed' : 'there is no source on the bench';
  return src.some(e => e.power === undefined || e.power > 0) ? '' : src.length > 1 ? 'every source is at 0 mW' : 'the source is at 0 mW';
}
/* how light passes a flat face it is not read on: 'back', from behind; 'edge', along it; '' neither. Each straight
   stretch of the light within the face's half width of its centre counts, as turned round, or square on, the face would
   have met it; one that ends on the detector's own housing, or a camera's, is taken on to the diode or the pixels inside */
export function missedSide(el) {
  const T = lastTrace, { a: r, b: up } = pdArea(el), nx = Math.cos(el.angle * deg), ny = Math.sin(el.angle * deg), z = zOf(el), B = detHoused(el) ? detBox(el) : null, reach = B ? B.x1 - B.x0 + 1 : el.type === 'ccd' ? 1 - ccdBody(el)[0] : 0;
  let edge = false;
  if (!T || !(r > 0)) return '';
  // (from x, y at height h, along dx, dy rising uz a mm, for len mm)
  const fromBack = (x, y, dx, dy, len, h, uz) => {
    const t = Math.max(0, Math.min(len, (el.x - x) * dx + (el.y - y) * dy)), c = dx * nx + dy * ny;
    if (c < -0.1 || Math.hypot(x + t * dx - el.x, y + t * dy - el.y) > r || Math.abs(h + uz * t - z) > up) return false;
    if (c <= 0.1) { edge = true; return false; }
    return true;
  };
  for (const b of T.beams || []) {
    if (b.bench !== el.bench || b.fan || !(b.w > 1e-3)) continue;
    const own = typeof b.endEl === 'string' && b.endEl.startsWith(el.id + ':housing');
    if (fromBack(b.x0, b.y0, b.dx, b.dy, (Number.isFinite(b.len) ? b.len : 1e6) + (own ? reach : 0), b.z0 === undefined ? z : b.z0, b.uz || 0)) return 'back';
  }
  for (const R of T.rays || []) {
    if (R.bench !== el.bench) continue;
    const p = R.pts, n = p.length >> 1;
    for (let i = 0; i + 1 < n; i++) {
      const dx = p[2 * i + 2] - p[2 * i], dy = p[2 * i + 3] - p[2 * i + 1], L = Math.hypot(dx, dy);
      if (!(L > 0)) continue;
      const h0 = R.zs ? R.zs[i] : z, h1 = R.zs ? R.zs[i + 1] : z;
      if (fromBack(p[2 * i], p[2 * i + 1], dx / L, dy / L, L + (i + 2 === n ? reach : 0), h0, (h1 - h0) / L)) return 'back';
    }
  }
  return edge ? 'edge' : '';
}
/* A part that reads nothing because the light on its way to it fell below the bench's power floor: { mw, floor }, what it
   would read were the floor ten thousand times lower, from the bench traced so and put back (mw null in the diffracted
   field, whose reading is a worker's), and the floor, % of the source; null when that is not why. Kept with the trace it
   is asked of. Not asked while sweeps play, of a trace that takes long, nor where a trace starts from the one before. */
const FLOOR_ASKED = new WeakMap();
/* the light a part reads, mW: in the diffracted field, 1 where a beam reaches it, 0 where none does */
function mwOn(el) {
  if (isNetPd(el)) return netPdReading(el).mw;
  if (el.type === 'detector' || el.type === 'ccd') return lightMode() === 'field' ? +facesOf(el).some(f => (lastTrace.beams || []).some(b => b.endEl === f.id)) : el.type === 'detector' ? facesOf(el).reduce((a, f) => a + detectorReading(f).mw, 0) : ccdRead(el).mW;
  const st = screenStats(el);
  return st && !st.empty ? st.mw : 0;
}
/* a screen whose beams cancel over its whole face */
const allCancel = el => { const st = el.type === 'screen' ? screenStats(el) : null; return !!(st && st.dark); };
export function underFloor(el) {
  const T = lastTrace, t = T && T.tally && T.tally[el.bench], floor = project.minPower;
  if (!t || !t.dropped || hooks.playing() || lastTraceMs > 250 || floor <= 1e-6) return null;
  if (!(el.type === 'screen' || el.type === 'mirror' || el.type === 'detector' || el.type === 'ccd' || isNetPd(el))) return null;
  if (project.elements.some(e => TRACE_STATEFUL.has(e.type))) return null;
  let M = FLOOR_ASKED.get(T);
  if (!M) FLOOR_ASKED.set(T, M = new Map());
  if (M.has(el.id)) return M.get(el.id);
  if (mwOn(el) > 0 || allCancel(el)) { M.set(el.id, null); return null; }
  const back = holdTrace(), was = stepStore.bypass;
  let r = null;
  try {
    stepStore.bypass = true; project.minPower = Math.max(1e-6, floor * 1e-4);
    traceScene();
    const mw = mwOn(el);
    if (mw > 0) r = { mw: lightMode() === 'field' && (el.type === 'detector' || el.type === 'ccd') ? null : mw, floor };
  } finally { project.minPower = floor; stepStore.bypass = was; back(); }
  M.set(el.id, r);
  return r;
}
/* While the drives play the light on each part comes and goes, and by the light of the moment the names would change places
   with it: they go by the most each has had since the bench was last changed, to the nearest doubling, and those alike by
   the bench's order. { L: [id, mW] of each, gone: what leaves the bench } */
const endsMost = { key: '', of: new Map() };
function endsNow(bench, t) {
  if (viewTime() === null) { endsMost.key = ''; return { L: Object.entries(t.ends), gone: t.gone }; }
  const key = ELEC_IN.restKey();
  if (endsMost.key !== key) { endsMost.key = key; endsMost.of.clear(); }
  if (!endsMost.of.has(bench)) endsMost.of.set(bench, { mw: new Map(), gone: 0 });
  const M = endsMost.of.get(bench);
  M.gone = Math.max(M.gone, t.gone);
  for (const [id, mw] of Object.entries(t.ends)) M.mw.set(id, Math.max(M.mw.get(id) || 0, mw));
  const at = new Map(project.elements.map((e, i) => [e.id, i])), place = id => at.get(id) ?? at.size;
  return { L: [...M.mw].filter(q => q[1] > 0).sort((a, b) => place(a[0]) - place(b[0])).map(([id, mw]) => [id, 2 ** Math.round(Math.log2(mw))]), gone: M.gone };
}
/* where a bench's light ends, for a part or a tab it does not reach: the parts that take most of it, as the trace told them (its
   tally's ends), up to three of them by name and the rest that take a hundredth of it or more by their number; '' where some of it does end on that part (its reading may still be on its way), or where half of it or more leaves the bench without ending on any */
export function lightEnds(bench, el) {
  const t = lastTrace && lastTrace.tally && lastTrace.tally[bench]; if (!t || !t.ends || (el && facesOf(el).some(f => t.ends[f.id] > 1e-20))) return '';
  const name = id => (getEl(id) || (project.boxes || []).find(b => b.id === id) || {}).name;
  const E = endsNow(bench, t), L = E.L.filter(([id]) => name(id)).sort((a, b) => b[1] - a[1]), all = L.reduce((a, [, mw]) => a + mw, 0);
  if (!(all > E.gone)) return '';
  const at = []; let n = 0;
  for (const [id, mw] of L) { if (at.length === 3 || n >= 0.9 * all) break; at.push(name(id)); n += mw; }
  const more = L.slice(at.length).filter(([, mw]) => mw >= 0.01 * all).length;
  if (more) at.push(more + (more > 1 ? ' others' : ' other'));
  return 'The light ends at ' + (at.length > 1 ? at.slice(0, -1).join(', ') + ' and ' : '') + at[at.length - 1];
}
/* does a part that reads light on its face get none? */
export const unlit = el => facesOf(el).every(f => !((lastTrace.screens || {})[f.id] || []).length && !(lastTrace.beams || []).some(b => b.endEl === f.id && b.w > 1e-14));
/* does any light come to a part, now or, while the drives play, at any moment of their cycle: by its mean (a photodiode's), or
   one seen since the bench was last changed? */
export function everLit(el) {
  const t = lastTrace && lastTrace.tally && lastTrace.tally[el.bench];
  // (asked first: what is lit now is kept for when it is dark)
  const seen = !!(t && t.ends) && endsNow(el.bench, t).L.some(([id, mw]) => facesOf(el).some(f => f.id === id) && mw > 1e-20);
  return !unlit(el) || seen || viewTime() !== null && ELEC_IN.meanMw(el) > 1e-20;
}
/* (a photodiode's: where all the other beams on the bench end is no help with one that is dark) */
export const NO_BEAM = 'No beam reaches it';
/* the line for a part that reads nothing */
export function darkLine(el) {
  const s = noSource();
  if (s) return 'No light: ' + s;
  // (a photodiode dark at one moment of the drives and lit at another reads nothing now: its figure says so)
  if (el.type === 'detector' && viewTime() !== null && everLit(el)) return '';
  if (el.type !== 'screen' && el.type !== 'detector' && el.type !== 'ccd') return el.type === 'fibre' ? lightEnds(el.bench, el) : '';
  if (allCancel(el)) return 'Dark: the beams that reach it cancel' + (lightMode() === 'field' ? '. The field\u2019s figures: Diffraction tab' : '');
  const m = missedSide(el);
  if (m) return m === 'back' ? (el.type === 'screen' && el.absorb ? 'Light reaches its back, which stops it' : 'The light meets its back') + ': right-click it \u203a Turn round' : 'The light meets it edge-on: turn it to face the light';
  return underFloor(el) ? 'Its light is below the power floor' : noRayThrough(el.bench) || (lightEnds(el.bench, el) && (el.type === 'detector' ? NO_BEAM : lightEnds(el.bench, el)));
}
/* in Rays, every ray of a tab stopped at one stop that has an opening (a double slit far narrower than the gaps between
   the rays): none met it, though light would go through. Said so, with what shows it; '' otherwise */
function noRayThrough(bench) {
  const t = lastTrace && lastTrace.tally && lastTrace.tally[bench], ends = t && t.ends && Object.entries(t.ends).filter(([, mw]) => mw > 0);
  if (lightMode() !== 'rays' || !ends || ends.length !== 1 || t.gone > 0) return '';
  const S = getEl(ends[0][0]);
  if (!S || S.type !== 'stop' || S.shape === 'knife' || S.shape === 'disc' || !(S.aperture > 0)) return '';
  return 'No ray meets an opening of ' + S.name + ': choose Gaussian beams or Diffracted field, or give the source more rays';
}
/* a lens or a mirror that less than a hundredth of a beam lands on: the trace neither splits the beam there nor cuts it, but
   sends it on through the part, or off it, whole (trace.js), its field cut to the part; '' for any other */
export function mostMisses(el) {
  const c = lightMode() !== 'rays' && lastTrace && lastTrace.caught ? lastTrace.caught[el.id] : undefined;
  return c === undefined ? '' : 'Most of the beam misses it: ' + (100 * c < 1e-4 ? 'under 0.0001' : +(100 * c).toPrecision(2)) + '% lands on it. ' + (lightMode() === 'field' ? 'The light that goes round it is not followed' : 'The beam is still sent ' + (el.type === 'lens' ? 'through' : 'off') + ' it whole');
}
