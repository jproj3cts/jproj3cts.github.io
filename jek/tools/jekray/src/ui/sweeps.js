import { shownBeams } from '../engines/travel.js';
import { reachHeld } from '../core/geometry.js';
import { spmAsked } from '../core/pulses.js';
import { V, future, project, selectedId } from '../state/project.js';
import { CLOCK, CLOCK_ID, clockT, setClockT, drivesHold, viewTime } from '../state/clock.js';
import { benchNms, fieldDec, getEl, lightOf, holdersFor, serialize } from '../state/elements.js';
import { loopClosedHere, loopTake } from '../engines/loop.js';
import { holdTrace, keepTraceFrom, lastTrace, lastTraceKey, lastTraceMs, loadGen, setLastTraceKey, traceAdoptable, traceAtHand, traceKeyNow, traceReadAtHand, traceScene, traceStoreCan } from '../engines/trace.js';
import { lightMs } from '../engines/screen-stats.js';
import {
  STEP_BUDGET, setStepBudget, stepBytes, stepClaim, stepInvalidate, stepKeep, stepKeyOf, stepMaps, stepDelete,
  setStep, stepRunBegin, stepStore, stepSwap
} from '../engines/sweep-store.js';
import { H, W, answerFirst, answering, requestRender, setDrawHeld, viewShut } from './render.js';
import { heavyLook, heavySaid } from './heavy.js';
import { SWEEP_STEPS_MAX, getPath, setParam } from '../state/params.js';
import { MODS } from '../core/modulators.js';
import { ATOMS, ATOM_ISO, C_SI } from '../core/cells.js';
import { fbgBand } from '../core/fbg.js';
import { modDelta } from '../engines/mods.js';
import { sweepRowsSay } from './sweeps-window.js';
import { studyJob, tick, updateSweepButtons } from './optimise.js';
import { pins, syncPanel, vs } from './panel.js';
import { tabsJoined } from '../state/tabs.js';
import { h } from '../../../shared/ui/dom.js';
import { cavJob, cavOwn } from './panel-cavity.js';
import { AHEAD, FINER, finerAsk, finerSaid, readsAhead, readsSaid } from './finer.js';
import { cavitiesOf } from '../engines/cavity.js';
import { popKeyOf, popPerFor, popRun, popRunGen, popSources, popSourcesJoined, popState, runShare, runSlim } from '../engines/beam-tree.js';
import { CLOSEUP_STEP, closeupImage } from '../engines/closeup.js';
import { closeupFrame, closeupKey, closeupOnShow, closeupView } from './closeup.js';
import { litFaces, diffFns, popDiffraction, popScreenPrep } from '../engines/diffraction.js';
import { popScreenState } from '../engines/pd-cavity.js';
import { changed, toast } from './actions.js';
import { checkpoint, checkpointWith, snapshot } from './tabs.js';
import { scheduleSave } from '../io/autosave.js';
import { ELEC } from '../engines/elec.js';
import { bodiesOn, fieldWorker, figIds, fwBusy, fwGiveUp, fwJobSaid, fwProg, fwProject, fwRequest, fwUnpackRun, fwWaiting, midDrag, newAppWorker, TW, WORKERS_OK } from '../page/workers.js';
import { track } from '../../../shared/io/usage.js';
import { clamp } from '../../../shared/core/limits.js';
import {
  particlesAhead, particlesAheadDone, particlesAheadNow, scatAheadEta, scatAheadOn, scatSaid, scatWork,
  scatterAheadStop
} from './scatter.js';
import { IN_WORKER, TEST_MODE } from '../../../shared/core/runtime.js';
import { fieldCardArg } from './field-card.js';

/* ---------- Sweeps: each value oscillates on one shared clock ----------
   value = From + (To − From) · shape(f·T + phase/360), so phases are relative
   to one another and "Zero phases" simply zeroes them all. */

export const playing = new Map();          // "id|path" → { id, path }
/* The clock with no sweep playing: it runs in real time while something on the page goes by it (a steering mirror's slow
   drive, ui/drives.js; a scope's Roll view, ui/instruments.js), and is the sweeps' own to run while any plays, or its
   steps are rendered (ui/optimise.js tick). Nobody asking for a while, the tab hidden, and it has stood still. */
let idleLast = null;
export function clockIdle() {
  const now = performance.now(), dt = idleLast === null ? 0 : (now - idleLast) / 1000;
  if (playing.size || sweepJob) { idleLast = null; return clockT; }
  idleLast = now;
  return dt < 5 ? setClockT(clockT + dt, true) : clockT;
}
/* The time the sweeps are at, in the bench's own seconds: the drives', slowed with them in Slow motion (state/clock.js
   CLOCK.rate). A sweep's rate, its cycle and the cycle it shares with the drives are all in those seconds */
export const sweepT = () => clockT * CLOCK.rate;
export const setSweepT = t => setClockT(t / CLOCK.rate);
/* A cycle's step i of n over P seconds, with the drives that play (ui/drives.js: those up to 5 Hz) at the step's
   own time: they are swept by the clock as a setting is by its sweep. Where none does, the settings are the whole of it.
   driveSweeps: their tones as sweeps' rates, for the cycle that brings everything back (commonPeriod) */
const drivesMove = () => ELEC.drivesMoving();
const driveSweeps = () => drivesMove() ? ELEC.driveRates().map(f => ({ freq: f / CLOCK.rate })) : [];
const clockStep = (i, n, P) => { CLOCK.at = drivesMove() ? (((i % n) + n) % n) * P / n / CLOCK.rate : null; };
export const putStep = (list, i, n, P) => { list.forEach(([el, path]) => setParam(el, path, stepValue(el.sweeps[path], i, n, P))); clockStep(i, n, P); };
const stepSets = (list, i, n, P) => [...list.map(([el, path]) => [el.id, path, stepValue(el.sweeps[path], i, n, P)]), ...(drivesMove() ? [[CLOCK_ID, '', i * P / n / CLOCK.rate]] : [])];
export let animFrame = null, animLast = null;
export function setAnimLast(v) { return (animLast = v); }
export function setAnimFrame(v) { return (animFrame = v); }

export const WAVES = { sine: 'Sine', triangle: 'Triangle', ramp: 'Ramp (sawtooth)' };
function waveShape(wave, u) {
  u -= Math.floor(u);
  if (wave === 'triangle') return u < 0.5 ? 2 * u : 2 - 2 * u;
  if (wave === 'ramp') return u;
  return (1 - Math.cos(2 * Math.PI * u)) / 2;
}
function waveInverse(wave, f) {    // earliest cycle position that gives fraction f
  if (wave === 'triangle') return f / 2;
  if (wave === 'ramp') return f;
  return Math.acos(clamp(1 - 2 * f, -1, 1)) / (2 * Math.PI);
}

const PARAM_LABEL = {
  x: 'X', y: 'Y', angle: 'Angle', wavelength: 'Wavelength', width: 'Beam width',
  divergence: 'Divergence', rays: 'Rays', length: 'Length', R: 'Radius', k: 'Conic',
  reflect: 'Reflectance', offset: 'Off-axis offset', diameter: 'Diameter', size: 'Size',
  thickness: 'Thickness', aperture: 'Clear aperture', outer: 'Outer size', n: 'Index',
};
export const paramNamed = path => /^(surfaces|gaps|materials?)\b/.test(path) || path.split('.')[0] in PARAM_LABEL;
export function paramLabel(path) {
  const k = path.split('.');
  if (k[0] === 'surfaces') {
    const what = k[2] === 'A' ? 'A' + (4 + 2 * +k[3]) : (PARAM_LABEL[k[2]] || k[2]);
    return 'surface ' + (+k[1] + 1) + ' ' + what.toLowerCase();
  }
  if (k[0] === 'gaps') return 'thickness ' + (+k[1] + 1);
  if (k[0] === 'materials') return 'index ' + (+k[1] + 1);
  if (k[0] === 'material') return 'index';
  return (PARAM_LABEL[k[0]] || k[0]).toLowerCase();
}

/* a filter's or a grating's own line: [centre, width], nm, or null */
const ownLine = el => el.type === 'filter' && el.ftype === 'bandpass' ? [el.centre, el.fwhm] : el.type === 'gain' ? [el.centre, el.fwhm]
  : el.type === 'fcomp' && (el.kind === 'fbg' || el.kind === 'tbf') ? [el.centre, el.kind === 'fbg' && el.model !== 'band' ? fbgBand(el).fwhm : el.fwhm] : null;
/* a wavelength's sweep: three widths either side of the line it is about, the part's own or, for a source, the nearest
   within 2% of it on the bench (reached from where it is set); 6 GHz either side for a source on the line of a vapour
   cell, whose hyperfine lines lie within that; otherwise 2% either side */
function wavelengthRange(v, el, own) {
  const near = own ? [] : project.elements.filter(e => e !== el), all = (own ? [el && ownLine(el)] : near.map(ownLine)).filter(L => L && L[1] > 0 && Math.abs(L[0] - v) < 0.02 * v);
  const L = all.sort((a, b) => Math.abs(a[0] - v) - Math.abs(b[0] - v))[0], GHZ = v * v / C_SI;
  const cell = near.some(e => e.type === 'cell' && ATOMS[e.atom] && Math.abs(C_SI / ATOM_ISO[ATOMS[e.atom].iso[0][0]][e.line].nu * 1e9 - v) < 20 * GHZ);
  const lo = cell ? v - 6 * GHZ : L ? Math.min(v, L[0] - 3 * L[1]) : v * 0.98, hi = cell ? v + 6 * GHZ : L ? Math.max(v, L[0] + 3 * L[1]) : v * 1.02;
  const d = clamp(2 - Math.floor(Math.log10(hi - lo)), 0, 9);
  return [Math.max(100, +lo.toFixed(d)), +hi.toFixed(d)];
}
/* A mirror at the end of a resonant cavity, moved along `path` (x or y): the range that takes the cavity LINES_ACROSS of its
   lines' widths to either side of where it stands. The light's way round grows with the move by the mirror's part of it, in
   less out along the move (k: 2 for a mirror pushed square on), and its phase goes through a line's width, 2 pi over the
   finesse, in a wavelength / (k finesse): the finesse of the cavity's solved mode where it is known, else of its coatings.
   null for any other part, for a move along the mirror's face, and where the lines are too broad to be told apart */
const LINES_ACROSS = 3;
function cavityRange(path, v, el) {
  if (!el || el.type !== 'mirror' || path !== 'x' && path !== 'y') return null;
  for (const c of cavitiesOf(el)) {
    const F = (cavOwn(c) || c).finesse, B = c.segs, i = B.findIndex(b => b.endEl === el.id), a = B[i], b = B[(i + 1) % B.length];
    if (!a || !(F > 4 * LINES_ACROSS) || a.dx * b.dx + a.dy * b.dy > -0.9) continue;
    const k = (a.n || 1) * Math.abs(path === 'x' ? a.dx - b.dx : a.dy - b.dy);
    if (k < 0.2) continue;
    const w = LINES_ACROSS * c.lam0 / (k * F), d = clamp(Math.ceil(1.4 - Math.log10(w)), 0, 12);      // (each end within 2 % of the range, in no more digits than its box shows)
    return [+(v - w).toFixed(d), +(v + w).toFixed(d)];
  }
  return null;
}
/* a mirror's Angle starts at this either way (degrees): at each end the returned beam is tilted by twice it, some 3 fringes
   across each millimetre of a red beam in an interferometer. (Light longer than 0.1 mm, an RF bench's, has no fringes that
   close: as any other part's) */
const MIRROR_TURN = 0.05;
/* the range a setting's sweep starts with: v what it is set to, el its part */
export function sweepDefault(path, v, el) {
  const last = path.split('.').pop();
  const spans = { x: 10, y: 10, z: 10, tip: 5, roll: 15, angle: 15, divergence: 5, width: 5, rays: 10, reflect: 50 };
  if (v > 0 && (last === 'wavelength' || last === 'centre' || last === 'edge' || last === 'blaze')) {
    const [min, max] = wavelengthRange(v, el, last !== 'wavelength');
    return { min, max, freq: 0.5, phase: 0, wave: 'sine' };
  }
  const cav = cavityRange(path, v, el);
  if (cav) return { min: cav[0], max: cav[1], freq: 0.5, phase: 0, wave: 'sine' };
  if (path === 'angle' && el && el.type === 'mirror' && !el.mmw && !benchNms().some(nm => nm > 1e5)) return { min: +(v - MIRROR_TURN).toFixed(6), max: +(v + MIRROR_TURN).toFixed(6), freq: 0.5, phase: 0, wave: 'sine' };
  let lo, hi;
  if (last === 'R' && v === null) { lo = 100; hi = 1000; }
  else if (last === 'reflect') { lo = 0; hi = 100; }
  else if (last === 'phase' || last === 'demodPhase' || last === 'splitPhase') { lo = 0; hi = 360; }      // (a phase in degrees: one turn)
  else if (last === 'spin') { lo = 0; hi = 360; }      // (a group's turn about its pivot: once round)
  else if (spans[last] !== undefined) { lo = v - spans[last]; hi = v + spans[last]; }
  else if (!v) { lo = 0; hi = 1; }
  else { lo = v * 0.5; hi = v * 1.5; if (lo > hi) [lo, hi] = [hi, lo]; }
  if (['rays', 'width', 'divergence', 'length', 'diameter', 'size', 'thickness'].includes(last) || path.startsWith('gaps')) lo = Math.max(last === 'rays' ? 1 : 0, lo);
  return { min: +lo.toPrecision(6), max: +hi.toPrecision(6), freq: 0.5, phase: 0, wave: 'sine' };
}
export const sweepKey = (el, path) => el.id + '|' + path;
export const isPlaying = (el, path) => playing.has(sweepKey(el, path));
/* (to a millionth of a millionth of the range, or a little finer: past that it is the arithmetic's own error, and a sweep
   from −10 to 10 stood at −1.8e-15 where it crosses 0; the ends are the numbers given) */
export function sweepValue(sw, frac) {
  if (frac <= 0) return sw.min;
  if (frac >= 1) return sw.max;
  const span = Math.abs(sw.max - sw.min), v = sw.min + (sw.max - sw.min) * frac;
  return span > 0 ? +v.toFixed(clamp(12 - Math.floor(Math.log10(span)), 0, 100)) + 0 : v;
}
export const clockValueAt = (sw, t) => sweepValue(sw, waveShape(sw.wave, sw.freq * t + sw.phase / 360));
const clockValue = sw => clockValueAt(sw, sweepT());
/* step i of n over a cycle P of the clock: the sweep at that point of its own cycles (P holds a
   whole number of them), from the fraction alone, so the same step comes out the same to the
   last digit at any rate, and finds the field rendered for it */
export function stepValue(sw, i, n, P) {
  let j = Math.max(1, Math.round(sw.freq * P)) * i;
  // A sine or a triangle comes back the way it went: its step on the way down is the very step on the way up (the same
  // number, so the same state: worked out once, not once each way with a last digit between them). The two are j and
  // n − m − j, m twice the phase in steps, where that is a whole number (always, with no phase); the lower stands for both.
  if (sw.wave !== 'ramp') {
    const m = 2 * (sw.phase || 0) * n / 360, mi = Math.round(m);
    if (Math.abs(m - mi) < 1e-9) { j = ((j % n) + n) % n; const t = (((n - mi - j) % n) + n) % n; if (t < j) j = t; }
  }
  return sweepValue(sw, waveShape(sw.wave, j / n + sw.phase / 360));
}
/* The slider of a sweep at a fraction of its range: the nearest of the steps it plays on, so each place it is pulled to
   is a step already worked out (its trace, field and particle's answer kept) and not a state between two of them,
   worked out from nothing at every move of the hand */
export function sweepSnap(el, path, frac) {
  const sw = el.sweeps[path], want = sweepValue(sw, frac);
  const R = fieldRendered && fieldWanted() && fieldRendered.keys.has(sweepKey(el, path)) ? fieldRendered : null, n = R ? R.n : playStepsOf(sw), P = R ? R.period : 1 / sw.freq;
  let best = want, d = Infinity;
  for (let i = 0; i < n; i++) { const v = stepValue(sw, i, n, P), e = Math.abs(v - want); if (e < d) { d = e; best = v; } }
  return best;
}
/* what a setting is held to where v lies past its limit, or null: tried on a copy of its part. (A count rounded and an
   angle brought round the circle are no limit: a value further out moves them on) */
export function sweepLimit(el, path, v) {
  const c = Object.fromEntries(Object.entries(el).map(([k, q]) => [k, k === 'mesh' || !q || typeof q !== 'object' ? q : JSON.parse(JSON.stringify(q))]));
  if (typeof v !== 'number' || !isFinite(v) || (typeof getPath(c, path) !== 'number' && !/(^|\.)R$/.test(path)) || (el.type === 'fcomp' && /^(ways|ins|outs)$/.test(path))) return null;
  const held = q => { setParam(c, path, q); return getPath(c, path); }, got = held(v);
  if (typeof got !== 'number' || Math.abs(got - v) <= 1e-9 * Math.max(1, Math.abs(v))) return null;
  if (reachHeld(el, path, v)) return got;                 // (a radius is held away from 0 on both sides of it)
  return held(v - Math.sign(got - v) * 10.37 * Math.max(1, Math.abs(got - v))) === got ? got : null;      // (no whole number of turns)
}
export function sweepFrac(el, path) {
  const sw = el.sweeps[path], v = getPath(el, path);
  if (!sw || sw.max === sw.min || v === null || !isFinite(v)) return 0;
  return clamp((v - sw.min) / (sw.max - sw.min), 0, 1);
}
export function allSweeps() {
  const out = [];
  for (const el of project.elements) for (const path of Object.keys(el.sweeps || {})) out.push([el, path]);
  return out;
}

/* The render workers' traces of the steps (asked for on a bench slow to trace: TRACE_SHARE_MS), kept as the page's own
   (engines/trace.js keepTraceFrom, in the sweeps' store with the step they are for: its key, given, or the step the
   worker was sent), so that the sweep's first cycle draws each step rather than tracing it here, a long wait at every
   step. */
export const TRACE_SHARE_MS = 30;
/* Where a step's servo loop ended, by the step, sent with whatever else is asked of a worker for it: the loop is most of a
   minute's work, and each worker that was handed the step, to trace it, to render its field, to play it again after a pause,
   solved it anew. (It carries the name of the very bench it is of: loop.js loopTake; another bench does not find it) */
const stepLoops = new Map();
export const loopFor = sets => stepLoops.get(stepKeyOf(sets)) || null;
/* A sweep that goes there and back (a sine, a triangle) passes most of its places twice, and the two are one step. Of order,
   the first at each place, and all those at each (twins) */
export function stepsOnce(order, keyAt) {
  const twins = new Map(), once = [], again = [];
  for (const i of order) { const k = keyAt(i), T = twins.get(k); if (T) { T.push(i); again.push(i); } else { twins.set(k, [i]); once.push(i); } }
  return { once, again, twins };
}
export function traceAhead(t, step) {
  if (t && t.loop) { loopTake(t.loop); if (step) stepLoops.set(step, t.loop); while (stepLoops.size > 256) stepLoops.delete(stepLoops.keys().next().value); }
  return !!t && keepTraceFrom(t.rest, t.T, t.ms, t.V, step, t.held);
}
/* A sweep's steps traced ahead of its first cycle, on a bench slow to trace: by the render workers, the traces alone and
   before any field, coarse to fine as the field is rendered. Until each is in the play shows the nearest step before it
   that is, the part and its light of that one step (ui/optimise.js tick), so the page traces none of them itself: it did,
   each step as it came, while the workers traced the same ones. in: the steps in. Over (run null) once all are, or where
   they cannot be kept, or are for another bench than the page now has: the play then traces as it goes.
   Workers only just started take a second or so to load before the first answers. Until it does the page traces the steps
   as they come (cold; tracedHere), each kept as the workers' are, so the sweep moves from the press of Play; not where a
   trace is itself a wait: one here took longer than max (ms), or the bench's last, often its first and so its slowest,
   four times that. behind: the bench edited as the sweep plays: every step is shown meanwhile, its light a trace behind
   (page/workers.js traceWaits), and with its own once that is in. min: how slow a trace is shared at all (both changed by the tests alone).
   edited: the bench edited as it plays, the steps not yet begun again for it. */
export const TRACES = { run: null, min: TRACE_SHARE_MS, max: 250, here: 0, edited: false };
/* whether a sweep's steps are slow to trace: as the trace on show was, or with an imported body or a mount on the bench, whose
   shadows are kept for the light on show and worked out afresh, many times as long, at each new place */
const stepsSlow = () => lightMs() > TRACES.min || !TEST_MODE && bodiesOn();
export const tracesStop = () => { TRACES.run = null; };
function tracesAhead(list, n, valueAt, live, behind) {
  tracesStop(); TRACES.edited = false;
  // (none where a slow drive moves a part beside them: with no field to render the sweeps step on their own and the drives
  // go by the clock, so no two times round are the same light)
  // (a servo's loop is solved anew at each step, and the step's light waits for it)
  const shut = loopClosedHere(), pool = !drivesMove() && (stepsSlow() || shut) && traceStoreCan() && !closeupOnShow() && swPool();
  TRACES.here = 0;
  if (!pool) return Promise.resolve(false);
  const run = TRACES.run = { in: new Set(), n, held: scatLayerHeld(), behind: !!behind, cold: !behind && !shut && !pool.some(W => W.up) && lightMs() <= 4 * TRACES.max, at: null }, proj = fwProject(), on = () => TRACES.run === run && run.held === scatLayerHeld() && live();
  // (those kept from an earlier play, read at the screens, are in already)
  const saved = list.map(([el, path]) => getPath(el, path)), figs = figIds();
  for (let i = 0; i < n; i++) { list.forEach(([el, path]) => setParam(el, path, valueAt(el, path, i))); if (figs.length ? traceReadAtHand() : traceAtHand()) run.in.add(i); }
  list.forEach(([el, path], k) => setParam(el, path, saved[k]));
  const setsAt = i => list.map(([el, path]) => [el.id, path, valueAt(el, path, i)]), { once: order, twins } = stepsOnce(sweepCoarseToFine(n), i => stepKeyOf(setsAt(i)));
  for (let q = order.length - 1; q >= 0; q--) if (run.in.has(order[q])) order.splice(q, 1);
  let next = 0;
  // (how long is left is said from the first step on, looked at before the rest: withRef)
  run.clock = poolClock(Math.min(pool.length, order.length)); run.left = () => run.clock.left(order.length - next);
  if (refMs > 0) run.clock.first(refMs);
  refMs = 0;
  const one = async W => {
    while (on() && next < order.length) {
      const i = order[next++], sets = setsAt(i), key = stepKeyOf(sets);
      if (run.in.has(i)) continue;
      run.clock.step(W);
      const o = await swAsk(W, proj, { sets, figs: figIds(), held: run.held, loop: loopFor(sets) }, 'steptrace');
      run.cold = false;
      if (!on()) return;
      if (!traceAhead(o, key)) { tracesStop(); return; }
      for (const j of twins.get(key)) run.in.add(j);
      syncPanel();
    }
    run.clock.step(W, performance.now(), false);
  };
  // (true: every step's trace is kept as the play will want it to the end, so the fields' jobs need not send them)
  return Promise.all(pool.map(one)).then(() => on() && run.in.size === n && !run.held, () => false).then(all => { if (TRACES.run === run) tracesStop(); if (!sweepJob) swRelease(); return all; });
}
/* the step to show for step i of n while the steps are being traced ahead: i, or the nearest before it that is in; null
   when none is yet (the bench stays as it is). i as it is when nothing is traced ahead for the bench as it stands */
export function tracedStep(i, n) {
  // (the render's first step not traced yet, withRef: the bench stands, with its own light, until the first step is in)
  if (sweepJob && sweepJob.starting) return null;
  const R = TRACES.run;
  if (!R || R.behind || R.n !== n || R.held !== scatLayerHeld()) return i;
  if (R.cold) { R.at = i; return i; }
  for (let k = 0; k < n; k++) { const j = (((i - k) % n) + n) % n; if (R.in.has(j)) return j; }
  return null;
}
/* the step just set was traced on the page: true where that was its turn to (no worker having answered yet), and the step is in */
export function tracedHere() {
  const R = TRACES.run;
  if (!R || !R.cold || R.at === null) return false;
  R.in.add(R.at); TRACES.here++;
  if (lastTraceMs > TRACES.max) R.cold = false;
  return true;
}
/* the step just set is one the worker traces (page/workers.js traceWaits): steps said to be in are not this bench's
   (but for the first of them, before any is: they are its own to trace where a mount may be met) */
export function tracesLeft() { if (TRACES.run && !TRACES.run.behind && !TRACES.run.cold) tracesStop(); }
/* ---- the steps a sweep plays on with no field to render ----
   Its own Steps, or, with none set, about PLAIN_HZ a second of its own clock, so that it moves evenly: 60 a cycle at 0.5 Hz.
   Never fewer than the field's count, nor more than its Steps may be or than the memory its traces may have holds (PLAIN_BYTES).
   With its field rendered, or with a Particle whose light on the bench is solved for each step, every step is a wait: there
   it keeps the field's count (fieldFramesOf). A computer that cannot draw so many steps is asked for fewer (plainPace): the
   steps are to take at most PLAIN_SHARE of its time, which leaves the page over 20 frames a second. */
const PLAIN_HZ = 30, PLAIN_SHARE = 0.65, PLAIN_BYTES = 150e6, PLAIN_LOOK_MS = 1000;
const PLAIN = { gen: -1, hz: PLAIN_HZ, spare: 0, raised: 0, most: SWEEP_STEPS_MAX, t0: null, n: 0, moved: 0, gap: 0, last: null };
export function playStepsOf(sw) {
  if (!sw || sw.steps || !(sw.freq > 0) || fieldWanted() || project.elements.some(e => e.type === 'particle' && e.scatLight !== false)) return fieldFramesOf(sw);
  return Math.max(FIELD_FRAMES, Math.min(PLAIN.gen === loadGen ? PLAIN.most : SWEEP_STEPS_MAX, 2 * Math.round((PLAIN.gen === loadGen ? PLAIN.hz : PLAIN_HZ) / sw.freq / 2)));
}
/* (as a sweep starts, or its steps are other steps) */
function plainBegin() {
  if (PLAIN.gen !== loadGen) { PLAIN.gen = loadGen; PLAIN.hz = PLAIN_HZ; PLAIN.spare = PLAIN.raised = 0; PLAIN.most = SWEEP_STEPS_MAX; }
  PLAIN.t0 = null;
}
/* the steps a second a page can be asked for that drew `frames` frames in `ms`, `moved` of them a sweep's step: hz as it
   was where it kept up (22 frames a second or more), else as many as take PLAIN_SHARE of its time, a frame that moved
   nothing taken to last a sixtieth of a second */
export function plainHz(hz, frames, moved, ms) {
  if (!moved || frames * 1000 / ms >= 22) return hz;
  const each = Math.max(1, ms - (frames - moved) * 1000 / 60) / moved;
  return Math.min(hz, PLAIN_SHARE * 1000 / each);
}
/* and where it was asked for fewer than PLAIN_HZ: the steps a second it has time for as it draws them now, if that is half as many again as it is asked
   for, or more; else 0 */
export function plainMore(hz, frames, moved, ms) {
  if (!moved || hz >= PLAIN_HZ || frames * 1000 / ms < 22) return 0;
  const could = Math.min(PLAIN_HZ, PLAIN_SHARE * 1000 / (Math.max(1, ms - (frames - moved) * 1000 / 60) / moved));
  return could >= 1.5 * hz ? could : 0;
}
/* a frame of the play at t, its sweeps on steps of their own, moved: a new step of them. Looked at once a second: fewer
   steps from then on where the page falls behind. More again once two looks running find time to spare, and PLAIN_RAISES times at most for as long as
   the bench is open (or the steps would be others at every look): the first second of a play is often the bench's busiest, its mounts still being drawn,
   and a sweep judged by that alone kept to 6 steps a second on a page that stood idle. A second with one long halt in it (the 3D view opened, another
   window) says nothing of the rest */
const PLAIN_RAISES = 3;
export function plainPace(t, moved) {
  if (PLAIN.gen !== loadGen) plainBegin();
  if (PLAIN.t0 === null) { PLAIN.t0 = PLAIN.last = t; PLAIN.n = PLAIN.moved = PLAIN.gap = 0; return; }
  PLAIN.gap = Math.max(PLAIN.gap, t - PLAIN.last); PLAIN.last = t; PLAIN.n++; if (moved) PLAIN.moved++;
  const ms = t - PLAIN.t0;
  if (ms < PLAIN_LOOK_MS) return;
  const more = PLAIN.gap > ms / 2 || PLAIN.raised >= PLAIN_RAISES || TRACES.run ? 0 : plainMore(PLAIN.hz, PLAIN.n, PLAIN.moved, ms), up = more > 0 && ++PLAIN.spare >= 2;
  if (!more || up) PLAIN.spare = 0;
  if (up) PLAIN.raised++;
  const hz = up ? more : PLAIN.gap > ms / 2 ? PLAIN.hz : plainHz(PLAIN.hz, PLAIN.n, PLAIN.moved, ms), n = () => [...playing.values()].map(p => { const e = getEl(p.id); return playStepsOf(e && e.sweeps && e.sweeps[p.path]); }).join();
  const was = n(), kept = stepMaps.trace.size;
  PLAIN.t0 = null; PLAIN.hz = hz;
  if (kept) PLAIN.most = Math.min(PLAIN.most, 2 * Math.floor(PLAIN_BYTES * kept / stepBytes(['trace']) / 2));
  if (n() !== was) aheadPlain();
}
/* the steps of a cycle, coarse to fine: every 8th, then every 4th, 2nd, and the rest */
export function sweepCoarseToFine(n) {
  const order = [], seen = new Set();
  for (let st = 8; st >= 1; st >>= 1) for (let i = 0; i < n; i += st) if (!seen.has(i)) { seen.add(i); order.push(i); }
  return order;
}
/* the run the sweeps' store keeps steps for (engines/sweep-store.js): these sweeps over n steps of the cycle */
// (also: another count of steps of the same sweeps whose kept things are this run's too, after its own)
function sweepRun(list, n, period, also = 0) {
  const ask = (k, i) => stepValue(list[k][0].sweeps[list[k][1]], i < n ? i : i - n, i < n ? n : also, period(list[k][0], list[k][1])), all = n + also;
  // each step's values as the bench holds them (a setting keeps to its limits, an angle comes round): set, read, put back
  const saved = list.map(([el, path]) => getPath(el, path)), held = [];
  for (let i = 0; i < all; i++) { list.forEach(([el, path], k) => setParam(el, path, ask(k, i))); held.push(list.map(([el, path]) => getPath(el, path))); }
  list.forEach(([el, path], k) => setParam(el, path, saved[k]));
  return stepRunBegin(list.map(([el, path]) => [el.id, path]), all, ask, sweepShapes(list) + (also ? '+' + also : ''), (k, i) => held[i][k]);
}
/* where each setting was as its sweep began to play (v), and where the play last left it (at): paused there, its row in
   the dock offers the way back (ui/sweeps-window.js). Played on from there, the first is kept, and so it is when the
   row's slider or a move of the part itself (a drag, the arrow keys) takes the setting on from there; a value typed
   meanwhile is where the next play begins from. from: where it stood as this play began, for as long as it plays: what
   Undo goes back to, where a sweep paused part way and played on began from neither (v) nor from rest */
const began = new WeakMap();
const beganOf = (el, path) => (el && began.get(el) || {})[path];
const restedNow = (el, path) => { const r = beganOf(el, path); if (r) delete r.from; };
/* settings about to be moved by the slider or by moving their part. One the sweep left where it is keeps where the sweep
   began; the slider pulled from anywhere else begins from there (own), as a play would, while a part moved from anywhere
   else is only being placed. (on: played since, so the way back is offered.) Settled once moved: changed() */
let byHand = [];
export function sweepsByHand(els, paths, own) {
  for (const el of els) for (const path of paths) {
    if (!el.sweeps || !el.sweeps[path]) continue;
    if (byHand.some(([e, p]) => e === el && p === path)) continue;
    const R = began.get(el) || {}, now = getPath(el, path);
    if (!R[path] || R[path].at !== now) { if (!own) continue; R[path] = { v: now, at: now }; began.set(el, R); }
    byHand.push([el, path, !!own]);
  }
}
export function sweepsHandDone() { if (byHand.length) { for (const [el, path, own] of byHand) { sweepMoved(el, path); if (!own && beganOf(el, path)) beganOf(el, path).placed = true; } byHand = []; } }
export function sweepMoved(el, path) { const r = beganOf(el, path); if (r) { r.at = getPath(el, path); r.placed = false; } }
/* whether a setting stands at a place a sweep left it (the play, or its row's slider), not one it was put at (placed): that
   is no place anyone chose, so a drag from it goes to whole steps of the bench (ui/pointer.js snapMove) */
export const sweepLeft = (el, path) => { const r = beganOf(el, path); return !!(r && r.on && !r.placed && r.at !== r.v && r.at === getPath(el, path)); };
/* where a sweep began, to go back to (null: where the setting has none, a flat face); undefined, no way back is wanted */
export function sweepBack(el, path) {
  const r = began.get(el) && began.get(el)[path];
  return r && r.on && !isPlaying(el, path) && r.at !== r.v && r.at === getPath(el, path) ? r.v : undefined;
}
/* the same as its row offers it: also from a value typed as it played, which paused it there. (A value typed is one chosen:
   the next play begins from it, and the sweep removed leaves it, so sweepBack does not count it.) */
export function sweepOffer(el, path) {
  const r = beganOf(el, path);
  return r && r.over && !isPlaying(el, path) && getPath(el, path) !== r.v ? r.v : sweepBack(el, path);
}
/* While a sweep plays (or the bench stands at a step being rendered for one), its setting is the clock's. What is kept of
   the bench, saved or for Undo, has each as it was before its sweep began: these are those settings, "id|path" → value.
   A paused sweep's setting is the bench's own again, where it stopped (sweepBack is the way back).
   step: for Undo, as it was before this play of it (from) */
function restValues(step) {
  const out = new Map(), put = (el, path, now) => {
    const r = beganOf(el, path), v = r && (step ? r.from !== undefined ? r.from : now === undefined ? r.v : now : r.v);
    out.set(sweepKey(el, path), r && (now === undefined || r.at === now) ? v : now);
  };
  for (const p of playing.values()) { const el = getEl(p.id); if (el && began.get(el) && began.get(el)[p.path]) put(el, p.path); }
  if (sweepJob && sweepJob.saved) sweepJob.list.forEach(([el, path], k) => { if (!out.has(sweepKey(el, path))) put(el, path, sweepJob.saved[k]); });
  return out;
}
/* the parts given, any with a setting being swept as a copy with it as it was before (the part itself goes on moving), its
   holder where it stood with it */
export function restParts(els, step) {
  const rest = restValues(step);
  if (!rest.size) return els;
  const was = new Map(), out = els.map(el => {
    const mine = [...rest].filter(([k]) => k.startsWith(el.id + '|')).map(([k, v]) => [k.slice(el.id.length + 1), v]).filter(([path, v]) => getPath(el, path) !== v);
    if (!mine.length) return el;
    // (a mesh shared, not copied: it can be tens of MB, and Undo keeps it once: ui/tabs.js)
    const c = Object.fromEntries(Object.entries(el).map(([k, v]) => [k, k === 'mesh' || !v || typeof v !== 'object' ? v : JSON.parse(JSON.stringify(v))]));
    for (const [path, v] of mine) {
      // (a count of ports set by setParam moves the bench's fibres too: here it is a copy's, and only the number)
      if (el.type === 'fcomp' && /^(ways|ins|outs)$/.test(path)) c[path] = v; else setParam(c, path, v);
    }
    was.set(c, el);
    return c;
  });
  return holdersFor(out, was);
}
/* the bench as it is saved: a file, this browser's autosave and earlier versions, a share link, the cloud, the benches
   that use a design. (What is worked out from the bench as it stands, in a worker or a script, is given serialize()) */
export function benchToSave() {
  const d = serialize(), view = Object.assign({}, d.view, viewShut());
  d.elements = restParts(d.elements); d.view = view; d.benches = d.benches.map(b => (b.id === project.tab ? Object.assign({}, b, { view }) : b));
  return d;
}
/* the settings that stand, in the bench as Undo keeps it, away from where their sweeps began: [part id, path, where it
   began]. Kept with the step, so that a step back to a paused sweep has its way back too */
export function sweepsBegan() {
  const out = [], rest = restValues(true);
  for (const [el, path] of allSweeps()) {
    const r = beganOf(el, path), k = sweepKey(el, path), v = rest.has(k) ? rest.get(k) : getPath(el, path);
    if (r && r.on && (rest.has(k) || r.at === v) && v !== r.v) out.push([el.id, path, r.v]);
  }
  return out;
}
/* the parts put back by Undo's way or a script's (new objects, the same ids): where each sweep began goes with them, or is
   what the step says it was (kept: sweepsBegan) */
export function sweepsCarry(was, kept) {
  for (const o of was) { const r = began.get(o), el = r && getEl(o.id); if (el && el !== o) began.set(el, r); }
  for (const [id, path, v] of kept || []) { const el = getEl(id); if (el) began.set(el, Object.assign({}, began.get(el), { [path]: { v, at: getPath(el, path), on: true } })); }
}
/* Sweeps stopped by hand (Pause, Pause all): one Undo step, back to where each stood as it began to play, and none where
   nothing has moved. Play itself is no step: it changes nothing of what the bench is set to. Nor is a stop while there is
   something to redo: a step of its own there would take Redo away for a pause */
function stopStep(stop) {
  if (!playing.size || future.length) { stop(); return; }
  const before = snapshot(), list = [...playing.values()].map(p => [getEl(p.id), p.path]).filter(([el, path]) => beganOf(el, path) && beganOf(el, path).from !== undefined).map(([el, path]) => [el, path, beganOf(el, path).from]);
  stop();
  if (list.some(([el, path, from]) => !isPlaying(el, path) && getPath(el, path) !== from)) checkpointWith(before);
}
/* The bench put back by Undo or Redo (back) as sweeps play: they play on from where they are, every one the bench still
   has, on the parts put back. Each part's setting is as the step has it, and is where its sweep now goes back to; it
   is then moved to where the play stands. A field being rendered beside them carries on for them, and is looked at as
   after any edit (sweepBenchEdited): kept where the light is as it was, begun again where it is not. One rendered on
   the page's own bench, or for a sweep the step took away, is begun again here. */
export function sweepsThrough(back) {
  const job = sweepJob, left = [], at = new Map([...playing].map(([k, p]) => { const el = getEl(p.id); return [k, el && getPath(el, p.path)]; }));
  const swept = (id, path) => { const el = getEl(id); return el && el.sweeps && el.sweeps[path] && getPath(el, path) !== undefined ? el : null; };
  back();
  if (job && sweepJob === job) {
    job.list.forEach((q, k) => { const el = swept(q[0].id, q[1]); if (!el) return; q[0] = el; job.saved[k] = getPath(el, q[1]); left.push(q); });
  }
  for (const [k, p] of playing) {
    const el = swept(p.id, p.path);
    if (!el) { playing.delete(k); continue; }
    const R = Object.assign({}, began.get(el)), rest = getPath(el, p.path), r = R[p.path];
    if (typeof at.get(k) === typeof rest) setParam(el, p.path, at.get(k));
    R[p.path] = { v: r && (r.at === rest || r.from === rest) ? r.v : rest, from: rest, at: getPath(el, p.path), on: true };
    began.set(el, R);
  }
  if (job && sweepJob === job && (left.length < job.list.length || !job.layered)) {
    job.list = left;
    if (left.length) sweepStepsChanged('bench'); else { job.quiet = true; job.cancel(); barsDown(); }
  }
  if (!playing.size && !sweepJob) { scatterAheadStop(); holdEnd(); }
  else if (!sweepJob && !fieldWanted()) { scatterAheadStop(); aheadPlain(); }
  updateSweepButtons();
}
function startLoop() {
  for (const p of playing.values()) {
    const el = getEl(p.id); if (!el) continue;
    const R = began.get(el) || {}, now = getPath(el, p.path);
    if (!R[p.path] || R[p.path].at !== now) R[p.path] = { v: now, at: now };
    R[p.path].on = true; delete R[p.path].over;
    if (R[p.path].from === undefined) R[p.path].from = now;
    began.set(el, R);
  }
  playStep = null;
  fieldWantedWas = fieldWanted();      // (whether the bench shows the field as it starts: sweepBenchEdited sees it asked for later)
  if (!animFrame) { animLast = null; animFrame = requestAnimationFrame(tick); }
  scatWork.letFinish = () => playing.size > 0;
  // (played with the field not on show, on steps that may be others than the field's: shown again, it is looked up or
  // rendered for the steps played: sweepBenchEdited)
  if (!sweepJob && !fieldWanted()) fieldRendered = null;
  if (!sweepJob && !renderedPeriod()) aheadPlain();
  syncPanel(); updateSweepButtons();
}
/* Sweeps playing on steps of their own (no field rendered ahead), all at one rate and number of steps: the particles'
   scattering for each step solved ahead, as the play will set it (ui/optimise.js tick), so a step that takes longer to
   solve than it is shown is ready when it comes round. (A sweep with no Steps set plays on its automatic steps: the same.) */
/* (their run, for the store: the steps they share; none when each steps to its own count or rate) */
function plainRun(list) {
  if (!list.length) return 0;
  const sw0 = list[0][0].sweeps[list[0][1]], n = playStepsOf(sw0), f = fieldFramesOf(sw0);
  if (list.some(([e, p]) => playStepsOf(e.sweeps[p]) !== n || e.sweeps[p].freq !== sw0.freq)) { stepInvalidate('run'); return 0; }
  // (a field rendered for them before stays kept, for when it is shown again: its steps are this run's as well)
  sweepRun(list, n, (e, p) => 1 / e.sweeps[p].freq, n !== f && (fieldFrames.bench.size || fieldFrames.screens.size) ? f : 0);
  return n;
}
function aheadPlain() {
  scatWork.inSweep = () => playing.size > 0 || !!sweepJob || HOLD.on;
  plainBegin();
  const list = [...playing.values()].map(p => [getEl(p.id), p.path]).filter(([e, p]) => e && e.sweeps && e.sweeps[p]);
  const n = plainRun(list);
  scatWork.sweep = null;
  tracesStop();
  if (!n) return;
  const at = (e, p, i) => stepValue(e.sweeps[p], i, n, 1 / e.sweeps[p].freq), live = () => list.every(([e, p]) => getEl(e.id) && e.sweeps && e.sweeps[p] && playing.has(sweepKey(e, p)));
  // (it plays at once; the particles' scattered light is added when every step's is solved: scatLayerHeld)
  const run = project.elements.some(e => e.type === 'particle') ? particlesAhead(list, n, at, live) : null;
  tracesAhead(list, n, at, live);
  if (!run) return;
  Promise.resolve(run).then(() => { requestRender(); syncPanel(); });
}
export function play(el, path) {
  const sw = el.sweeps && el.sweeps[path];
  if (!sw) return;
  renderStopped.clear();
  track('sweep', el.type);
  // the sweeps that will move together: the ones already playing and this one (and, during a render, the ones it is
  // for: the render starts again with this one too, and they all play once it is done)
  const list = [...playing.values()].map(p => [getEl(p.id), p.path]).filter(q => q[0]);
  if (sweepJob) {
    if (jobHas(sweepJob, el, path)) { sweepJob.cancel(); return; }
    for (const q of sweepJob.list) if (getEl(q[0].id) && q[0].sweeps && q[0].sweeps[q[1]] && !list.some(([e, p]) => e.id === q[0].id && p === q[1])) list.push(q);
    sweepJob.quiet = true; sweepJob.cancel();
  }
  if (!list.some(([e, p]) => e.id === el.id && p === path)) list.push([el, path]);
  if (fieldWanted(list.map(q => q[0]))) {
    playing.clear();
    renderSweepFrames(list, () => { for (const [e, p] of list) if (e !== el && getEl(e.id) && e.sweeps && e.sweeps[p]) playing.set(sweepKey(e, p), { id: e.id, path: p }); playNow(el, path); });
    return;
  }
  for (const [e, p] of list) if (e !== el && !playing.has(sweepKey(e, p))) playing.set(sweepKey(e, p), { id: e.id, path: p });
  playNow(el, path);
}
function playNow(el, path) {
  const sw = el.sweeps && el.sweeps[path];
  if (!sw) return;
  if (!playing.size) {
    // first one to start: move the shared clock so this value carries on from where it is
    const u = waveInverse(sw.wave, sweepFrac(el, path));
    setSweepT((u - sw.phase / 360) / sw.freq);
  }
  playing.set(sweepKey(el, path), { id: el.id, path });
  startLoop();
}
export function playAll() {
  const list = allSweeps();
  if (!list.length) return;
  renderStopped.clear();
  if (sweepJob) { sweepJob.quiet = true; sweepJob.cancel(); }     // rendered again, for all of them
  if (fieldWanted(list.map(q => q[0]))) {
    playing.clear();
    renderSweepFrames(list, () => playAllNow());
    return;
  }
  playAllNow();
}
function playAllNow() {
  const list = allSweeps();
  if (!list.length) return;
  for (const [el, path] of list) playing.set(sweepKey(el, path), { id: el.id, path });
  startLoop();
}
/* A sweep's Steps changed while its field is being rendered or played: the frames rendered are for the old steps,
   and playing on without them works the field out live at every step (it never catches up). So the render starts
   again at the new steps, and what was playing (or about to) plays on once it is done. */
export function sweepStepsChanged(why, say) {
  fieldRendered = null;
  // ('field': the field asked for of a sweep already playing: its steps and the light are what they were)
  if (why !== 'field') stepInvalidate(why || 'run');
  const job = sweepJob;
  const list = job ? job.list.filter(([e]) => getEl(e.id)) : [...playing.values()].map(p => [getEl(p.id), p.path]).filter(q => q[0]);
  // (playing with no field to render: the steps it plays on now are its run)
  // (and its particles' scattering solved ahead for them, what was being solved for the old steps dropped)
  const want = fieldWanted(list.map(q => q[0]));
  if (list.length && !want && !job && playing.size) { scatterAheadStop(); aheadPlain(); }
  if (!list.length || !want) return;
  if (job) { job.quiet = true; job.cancel(); }
  playing.clear();
  renderSweepFrames(list, () => { for (const [el, path] of list) if (el.sweeps && el.sweeps[path]) playing.set(sweepKey(el, path), { id: el.id, path }); startLoop(); syncPanel(); updateSweepButtons(); });
  if (job && sweepJob) sweepJob.again = say || (why === 'bench' ? 'the bench has changed' : why === 'field' ? 'what it shows has changed' : 'its steps have changed');     // (said beside its count)
}
/* A sweep's own settings changed in its panel (what: steps, min, max, phase, wave, freq), once the edit is finished. If it
   is playing or rendering, its steps are other steps now: everything worked out ahead for them starts again (as for
   Steps). Its rate alone moves no step (they are points of its cycle), unless its steps are the automatic count, which
   follows the rate, and no field rendered holds it to the count it had. */
export function sweepEdited(el, path, what) {
  if (!isPlaying(el, path) && !jobHas(sweepJob, el, path)) return;
  if (what === 'freq' && ((el.sweeps[path] && el.sweeps[path].steps) || sweepJob || renderedPeriod() > 0)) return;
  sweepStepsChanged();
}
/* The bench edited while a sweep renders or plays its field. What the frames hold is the light, keyed by the bench's
   field (popKeyOf over the trace): an edit the light never reaches (a part off the beam, a drawing, a part on another
   tab, a name) leaves that key as it was, and the render and the play carry on with every frame. An edit that changes
   the light changes it: the frames are for a bench that is gone, so the render starts again for this one and what was
   playing plays on (as for a change of Steps). Looked at once the edits settle, at the sweep's first step. */
let sweepEditTimer = 0, sweepEditTurn = 0, fieldWantedWas = null;
export function sweepBenchEdited() {
  FINER.edits++;                       // (the drives' cycle, by itself: from its first steps again, ui/drives.js)
  // The field asked for while a sweep plays without it (Light's tick, a screen's Diffraction tab opened, an Undo):
  // rendered for the steps it plays on, as if it had been played with the field on. Nothing rendered it otherwise, and
  // the page worked each step out as it came, dropped each for the next, and never showed one.
  { const want = fieldWanted(), on = want && fieldWantedWas === false, off = !want && fieldWantedWas === true; fieldWantedWas = want;
    // The field no longer wanted while it renders (Rays or Gaussian beams chosen, nothing else showing it): the render
    // stops, its bars go and the sweep plays on without it. The steps it finished are kept for when it is asked for again
    if (!want && sweepJob) {
      const job = sweepJob;
      clearTimeout(sweepEditTimer);
      job.quiet = true; barsDown(); job.cancel(); previewShow();
      if (!job.layered) { for (const [el, path] of job.list) if (el.sweeps && el.sweeps[path]) playing.set(sweepKey(el, path), { id: el.id, path }); startLoop(); }
      updateActivity(); syncPanel(); updateSweepButtons();
      return;
    }
    // (no longer wanted once rendered: it plays on steps of its own again, the field's kept for when it is)
    if (off && playing.size && !sweepJob) aheadPlain();
    if (on && playing.size && !sweepJob && !fieldRendered) { clearTimeout(sweepEditTimer); sweepEditTimer = setTimeout(() => { if (playing.size && !sweepJob && !fieldRendered && fieldWanted()) sweepStepsChanged('field'); }, 350); return; } }
  if (!sweepJob && !(fieldRendered && fieldRendered.ref)) {
    // (no field: the steps of a bench slow to trace are other steps now, traced ahead again once the hand is off it)
    if (playing.size && !fieldWantedWas && lightMs() > TRACES.min) { TRACES.edited = true; clearTimeout(sweepEditTimer); sweepEditTimer = setTimeout(plainEdited, 350); }
    return;
  }
  TRACES.edited = true;
  clearTimeout(sweepEditTimer);
  sweepEditTimer = setTimeout(sweepEditCheck, 350);
}
function plainEdited() {
  if (playing.size && midDrag()) { sweepEditTimer = setTimeout(plainEdited, 350); return; }
  TRACES.edited = false;
  if (!playing.size || sweepJob || fieldRendered || fieldWanted() || traceAtHand()) return;
  const list = [...playing.values()].map(p => [getEl(p.id), p.path]).filter(([e, p]) => e && e.sweeps && e.sweeps[p]);
  stepInvalidate('bench');
  const n = plainRun(list);
  if (n) tracesAhead(list, n, (e, p, i) => stepValue(e.sweeps[p], i, n, 1 / e.sweeps[p].freq), () => list.every(([e, p]) => getEl(e.id) && e.sweeps && e.sweeps[p] && playing.has(sweepKey(e, p))), true);
}
function sweepEditCheck() {
  const job = sweepJob, ref = job ? job.ref : fieldRendered && fieldRendered.ref;
  // (edited before the render has begun: looked at once it has)
  if (job && !ref) { clearTimeout(sweepEditTimer); sweepEditTimer = setTimeout(sweepEditCheck, 350); return; }
  TRACES.edited = false;
  // (the field turned off: nothing drawn from the frames, which stay)
  if (!ref || (!ref.key && ref.tab === project.tab) || !popSourcesJoined().length) return;
  const list = job ? job.list.filter(([e]) => getEl(e.id)) : [...playing.values()].map(p => [getEl(p.id), p.path]).filter(q => q[0]);
  if (!list.length || list.some(([e, p]) => !e.sweeps || !e.sweeps[p])) { if (job) { job.quiet = true; job.cancel(); } return; }
  // Another tab on show than the frames are for: rendered for this one, where the sweep moves its light (fieldWanted);
  // the steps already in are kept, for that tab come back to
  if (ref.tab !== project.tab) { if (fieldWanted()) sweepStepsChanged('field'); return; }
  const shape = ref.shape === sweepShapes(list), turn = ++sweepEditTurn;
  if (!shape) { sweepStepsChanged('run'); return; }
  TRACES.edited = playing.size > 0;
  // (looked at again, or the render begun again, while a worker was at it: not this one's to say)
  withRef(list, ref.n, ref.period, () => turn === sweepEditTurn && (sweepJob ? sweepJob.ref : fieldRendered && fieldRendered.ref) === ref, now => sweepEdit2(ref, now));
}
/* a screen slid along its own face, or turned where the light lands: the same light, so the bench's field is the steps' own
   still, but its picture on the screen is of another place */
const facesMoved = (a, b) => Object.keys(a).some(id => id in b && b[id] !== a[id]);
function sweepEdit2(ref, now) {
  const moved = facesMoved(ref.faces, now.faces);
  if (now.key === ref.key && !moved) { TRACES.edited = false; return; }
  // (the light as it was and only the 3D view's board another, the view opened or shut as the sweep plays: what is
  // kept stays its steps', and the render takes up what each step still lacks, its volume in 3D, nothing in 2D)
  // (the steps as they were, the light another: what is kept is no step's of the run to come)
  refSeen = now;
  try { sweepStepsChanged(ref.light !== undefined && now.light === ref.light ? 'field' : 'bench', moved && 'the bench has changed'); } finally { refSeen = null; }
}
/* the field's key at a sweep's first step, the bench put back after: what its rendered frames depend on (in 3D, with the
   board as the light meets it, which the volumes are cut to) */
/* the bench put back as it was after a look at one of a sweep's steps: traced again here, unless a trace is slow, where
   the next frame brings it up to date as it does any change (in the background while a sweep plays: page/workers.js
   traceLater), not the page held for it */
const SWEEP_CHECK_MS = 250, SWEEP_SLOW_MS = 200;
// (back: the trace held from before the look, taken up again as it was, its figures with it, where it is this bench's)
function traceBack(back) { if (back) back(); if (lastTraceKey !== null && lastTraceKey === traceKeyNow()) return; if (TEST_MODE || !(lastTraceMs > SWEEP_SLOW_MS || bodiesOn())) traceScene(); else requestRender(); }
function sweepRef(list, n, period) {
  if (!popSourcesJoined().length) return { key: '', n, period, tab: project.tab, faces: {} };
  const saved = list.map(([el, path]) => getPath(el, path)), back = holdTrace(), at = CLOCK.at;
  putStep(list, 0, n, period);
  traceScene();
  // (every source whose light could reach this tab at one of the steps, not only those that do at the first)
  const light = popKeyOf(shownBeams(), popSourcesJoined()), key = light + '|' + sweepVol.boxKey(), faces = litFaces(fieldReadouts().map(e => e.id));
  list.forEach(([el, path], k) => setParam(el, path, saved[k])); CLOCK.at = at;
  traceBack(back);
  return { key, light, n, period, shape: sweepShapes(list), tab: project.tab, faces };
}
/* The same handed to go: at once where a trace is quick, and on a bench slow to trace once a worker has traced the
   step, the page left alone, if it is still wanted then (two traces of a trap were most of the 2 s its Play all stood still, SP-219) */
const REF_HERE_MS = 75;       // (two such traces here: under the 0.2 s a click is to be answered in)
// (how long the step took a worker, ms, where its trace came back with the look: the sweep's first step in, and how long the rest will be)
let refMs = 0;
let refSeen = null;             // (the look an edit was found by, for the render begun at once for it)
function withRef(list, n, period, wanted, go) {
  if (refSeen && refSeen.n === n && refSeen.period === period && refSeen.tab === project.tab && refSeen.shape === sweepShapes(list)) { go(refSeen); return; }
  // (an imported body, a mount: the trace now on show has its shadows kept, and the look at another place works them out afresh, many times as long)
  const W = (lightMs() > REF_HERE_MS || bodiesOn()) && !MODS.packs.size && popSourcesJoined().length ? swLook() : null;
  if (!W) { go(sweepRef(list, n, period)); return; }
  const shape = sweepShapes(list), tab = project.tab, sets = stepSets(list, 0, n, period), t0 = performance.now();
  // (its trace with it, on a bench whose steps the workers trace: a servo's loop solved for the look was solved again for the
  // step. Not with a particle, whose light the steps' traces hold back while it is solved and the look does not)
  const trace = !drivesMove() && traceStoreCan() && !project.elements.some(e => e.type === 'particle');
  refMs = 0;
  swAsk(W, fwProject(), { sets, box: sweepVol.box(), ids: fieldReadouts().map(e => e.id), trace, figs: figIds(), loop: loopFor(sets) }, 'stepref')
    .then(o => { if (o && o.trace && wanted() && traceAhead(o.trace, stepKeyOf(sets))) refMs = performance.now() - t0; return o; })
    .then(o => wanted() && go({ key: o.light + '|' + o.box, light: o.light, n, period, shape, tab, faces: o.faces }), err => {
      // (the workers stopped on purpose, for another render: asked again, if it is not this one's place that was taken)
      if (!wanted()) return;
      if (err && err.stopped) withRef(list, n, period, wanted, go); else { SW.failed = true; go(sweepRef(list, n, period)); }
    });
}
/* what a sweep's steps are, other than its rate (which the steps hold at): From, To, its phase and shape; the frames
   are for these, so a change to any of them while its field is rendered renders it again (as Steps does) */
const sweepShapes = list => JSON.stringify(list.map(([el, path]) => { const sw = el.sweeps && el.sweeps[path]; return sw ? [el.id, path, sw.min, sw.max, sw.phase, sw.wave, sw.steps] : null; }).concat(drivesMove() ? [ELEC.driveShape()] : []));
/* whether a render is for this sweep (or, without a path, any of this part's) */
export const jobHas = (job, el, path) => !!job && job.list.some(([e, p]) => e.id === el.id && (path === undefined || p === path || (path.endsWith('.') && p.startsWith(path))));
/* a sweep paused, removed, typed over or its part deleted: the render for it is stopped too (else it renders on, and
   when done starts the sweep playing again, over what was typed) */
/* a render stopped before it was done: its sweeps say so in the Sweeps panel (which step it had got to, and that playing
   starts it again) until they are played again or their steps changed */
const renderStopped = new Map();                         // sweep's key -> [step, of, its part, the sweeps, the bench then]
function jobStopped(job) { if (!job) return; const at = benchApart(job.list); for (const [e, p] of job.list) renderStopped.set(sweepKey(e, p), [(job.kept && job.kept()) || job.i + 1, job.n, e, job.list, at]); }
/* the bench as its light has it (a trace's key, without the count of the particles' answers), but for what these sweeps move; their ranges beside it,
   not their rates, and no lock: neither is in the light */
function benchApart(list) {
  const here = list.filter(([e, p]) => getEl(e.id) === e && e.sweeps && e.sweeps[p]), was = here.map(([e, p]) => getPath(e, p));
  const shapes = sweepShapes(here), off = [];
  here.forEach(([e, p]) => setParam(e, p, e.sweeps[p].min));
  for (const e of project.elements) for (const k of ['sweeps', 'locked']) if (e[k] !== undefined) { off.push([e, k, e[k]]); e[k] = undefined; }
  try { return traceKeyNow().replace(/^([^|]*\|[^|]*\|)[^|]*/, '$1') + shapes; }
  finally { for (const [e, k, v] of off) e[k] = v; here.forEach(([e, p], k) => setParam(e, p, was[k])); }
}
/* whether the bench has been changed since a render was stopped (s: sweepStoppedAt's): its steps are taken up again only where
   their light is as it was. Asked at every look at the Sweeps panel, so worked out again only once the bench's key is another */
let apartSeen = { key: null };
export function stoppedChanged(s) {
  const key = traceKeyNow();
  if (apartSeen.key !== key || apartSeen.list !== s[3]) apartSeen = { key, list: s[3], at: benchApart(s[3]) };
  return apartSeen.at !== s[4];
}
export const sweepStoppedAt = (el, path) => { const s = renderStopped.get(sweepKey(el, path)); return s && s[2] === el ? s : null; };      // (another bench opened can have a part of the same id)
export function cancelJobFor(el, path) {
  if (!jobHas(sweepJob, el, path)) return false;
  sweepJob.quiet = true; sweepJob.cancel();
  return true;
}
export const pauseByHand = (el, path) => stopStep(() => pause(el, path));
/* (as part of another change, which keeps its own Undo step first) */
export function pause(el, path) {
  jobStopped(jobHas(sweepJob, el, path) ? sweepJob : null);
  if (cancelJobFor(el, path)) barsDown();
  playing.delete(sweepKey(el, path)); restedNow(el, path);
  // (what is kept for the steps stays: the slider pulled along a paused sweep finds each step as it was worked out)
  if (!playing.size) { scatterAheadStop(); holdEnd(); }
  syncPanel(); updateSweepButtons(); scheduleSave(); requestRender();         // (drawn again: the rays finer once nothing plays)
}
/* parts about to be moved by hand (a drag, the arrow keys): the sweeps of what the move changes (paths) are paused, and it
   says so, or the next step would put the part back on its sweep. Called once the move's Undo step is kept, which has
   the settings as they were before their sweeps */
export function sweepsGiveWay(els, paths) {
  sweepsByHand(els, paths);
  const list = [];
  for (const el of els) for (const path of paths) if (el.sweeps && el.sweeps[path] && (isPlaying(el, path) || jobHas(sweepJob, el, path))) list.push([el, path]);
  if (!list.length) return;
  for (const [el, path] of list) pause(el, path);
  toast(list.length === 1 ? 'The sweep of ' + list[0][0].name + ': ' + paramLabel(list[0][1]) + ' is paused, as you are moving it. Play it again in the Sweeps panel' : list.length + ' sweeps are paused, as you are moving what they sweep. Play them again in the Sweeps panel');
}
/* a value typed for a setting whose sweep plays, or is being rendered: the sweep stops, and it says so, as for a move */
export function sweepTypedOver(el, path) {
  if (!isPlaying(el, path) && !jobHas(sweepJob, el, path)) return;
  pause(el, path);
  if (beganOf(el, path)) beganOf(el, path).over = true;
  toast('The sweep of ' + el.name + ': ' + paramLabel(path) + ' is paused, as you have set a value for it. Play it again in the Sweeps panel');
}
/* what a move changes of a part, by kind */
export const MOVES = { slide: ['x', 'y'], turn: ['angle', 'held.post', 'held.base'], any: ['x', 'y', 'z', 'angle', 'tip', 'roll', 'held.post', 'held.base'] };
/* a reload stops the sweeps that play (their settings are kept where they began): how many, left in the tab's own store as
   the page goes, and said once as it is back */
const PLAYED_KEY = 'jek-sweeps-played';
export function wireReloadSaid() { window.addEventListener('pagehide', () => { try { sessionStorage.setItem(PLAYED_KEY, String(playing.size)); } catch (err) { /* not said */ } }); }
export function reloadSaid(restored) {
  let n = 0;
  try { n = +sessionStorage.getItem(PLAYED_KEY) || 0; sessionStorage.removeItem(PLAYED_KEY); } catch (err) { return; }
  if (restored && n && allSweeps().length) toast((n === 1 ? 'The sweep that was playing' : 'The ' + n + ' sweeps that were playing') + ' stopped as the page was reloaded. Play ' + (n === 1 ? 'it' : 'them') + ' again in the Sweeps panel');
}
export function pauseAll() { drivesHold(); stopStep(stopAll); updateSweepButtons(); }
/* whether a sweep's steps are being worked out: its field, its traces, a sensor's readings, a particle's light or the steps between */
export const stepsWorking = () => !!sweepJob || HOLD.on || playing.size > 0 && !!(TRACES.run || FINER.run || AHEAD.run || scatAheadOn());
/* Stop: what is being worked out is dropped, and each sweep it stops goes back to where it began (as its row's Back to does).
   One Undo step, and none where every setting is back where it was before this play */
export function stopSweeps() {
  const list = [...playing.values()].map(p => [getEl(p.id), p.path]);
  for (const q of sweepJob ? sweepJob.list : []) if (!list.some(([e, p]) => e === q[0] && p === q[1])) list.push(q);
  drivesHold();
  stopStep(() => {
    stopAll();
    for (const [el, path] of list) { const v = el && el.sweeps && el.sweeps[path] ? sweepBack(el, path) : undefined; if (v !== undefined) setParam(el, path, v); }
  });
  changed(false); updateSweepButtons();
}
/* (another bench takes this one's place, its own step kept: they stop with no step of theirs) */
export function stopAll() {
  if (sweepJob) sweepJob.cancel();
  holdEnd();
  if (!playing.size) return;
  for (const p of playing.values()) restedNow(getEl(p.id), p.path);
  playing.clear(); scatterAheadStop();
  syncPanel(); updateSweepButtons(); scheduleSave(); requestRender();
}
/* (ui/optimise.js stopSweepsFor: sweeps stopped with their part) */
export const sweepRested = p => restedNow(getEl(p.id), p.path);
export function syncPhases() {
  const list = allSweeps();
  if (!list.length) return;
  checkpoint();
  setClockT(0);
  for (const [el, path] of list) {
    const sw = el.sweeps[path];
    sw.phase = 0;
    setParam(el, path, clockValue(sw));
  }
  toast('All sweeps set to phase 0°, starting together');
  changed(false);
}
/* ---------- Sweeps with the diffracted field rendered ahead ----------
   The field takes far longer to work out than a trace, so a sweep that shows it renders it
   first: the shared clock is sampled at the sweep's steps over one cycle (FIELD_FRAMES unless
   it sets its own), and at each sample the bench's field and the field on every screen the
   light reaches are worked out and kept under the same keys the live runs use. The sweep
   then plays by stepping between those samples, so every step finds its field ready, on
   whichever screen is opened. Whatever was not rendered (a change to the bench) is simply
   worked out live, as it always was. */
export const FIELD_FRAMES = 24;               // samples per cycle, unless a sweep sets its steps
/* the samples a cycle a sweep's field is rendered at: FIELD_FRAMES, unless it sets its own Steps (each step is a field
   to render, so the count is kept low; a slow sweep that should glide asks for more with its Steps). With no field to
   render a sweep plays on more of them (playStepsOf) */
export const fieldFramesOf = sw => (sw && sw.steps) || FIELD_FRAMES;
const FIELD_KEEP = 400;                // rendered fields kept, oldest dropped first
/* (the frames are layers of the sweeps' one store, engines/sweep-store.js, where every step's kept things are, and which
   keeps them within the budget) */
export const fieldFrames = { bench: stepMaps.bench, screens: stepMaps.screens, closeup: stepMaps.closeup };
export const setFramesLast = n => { framesLast = n; };
let framesLast = FIELD_FRAMES;         // samples a cycle in the render last run, for what is kept
/* the samples a cycle for sweeps rendered together: the most any of them asks for */
// (and where a slow drive moves a part beside them, at least DRIVE_STEPS to a cycle of its quickest tone over the P seconds
// they share, a whole number of times the sweeps' own, up to DRIVE_FRAMES in all)
const DRIVE_STEPS = 12, DRIVE_FRAMES = 96;
const sweepFrames = (list, P) => {
  const n = Math.max(...list.map(([el, path]) => fieldFramesOf(el.sweeps[path]))), need = DRIVE_STEPS * P * Math.max(0, ...driveSweeps().map(s => s.freq));
  return n * Math.max(1, Math.min(Math.ceil(need / n - 1e-9), Math.floor(DRIVE_FRAMES / n)));
};
/* What a sweep's steps kept may take, in bytes, the frames of all three kinds together: an eighth of the computer's
   memory (as the browser says it, at most 8 GB), from 384 MB to 1.5 GB. A frame of a 2D field holds every segment's
   starting field (59 segments of 256 × 256 points, both polarisations, are 140 MB a step), and a cycle of 240 such steps
   kept whole ran the page out of memory: its tab was closed. Past the budget the oldest go first (the store: what is no
   step's of the sweeps playing, then their steps whole), and a render whose cycle would not fit renders fewer of its
   steps, evenly spread (renderStride), the rest shown as the step before them, as while it fills in. The store's own
   budget is this and STEP_EXTRA more, for the steps' 3D volumes, particles' answers and traces. */
export const FRAME_BUDGET = STEP_BUDGET;
let frameBudget = FRAME_BUDGET;
/* (tests) a smaller budget (none: put back) */
export function setFrameBudget(b) { frameBudget = b > 0 ? b : FRAME_BUDGET; setStepBudget(b > 0 ? b : 0); }
/* a frame's bytes: its typed arrays (each buffer once), its pictures; not the trace's beams and sources it points at */
export function frameBytes(v) {
  const seen = new Set();
  const walk = (o, d) => {
    if (!o || typeof o !== 'object' || d > 6 || seen.has(o)) return 0;
    seen.add(o);
    if (ArrayBuffer.isView(o)) { if (seen.has(o.buffer)) return 0; seen.add(o.buffer); return o.buffer.byteLength; }
    if (o instanceof ArrayBuffer) return o.byteLength;
    if ((typeof ImageBitmap !== 'undefined' && o instanceof ImageBitmap) || (typeof HTMLCanvasElement !== 'undefined' && o instanceof HTMLCanvasElement) ||
      (typeof OffscreenCanvas !== 'undefined' && o instanceof OffscreenCanvas)) return 4 * o.width * o.height;
    if (typeof ImageData !== 'undefined' && o instanceof ImageData) return o.data.byteLength;
    let b = 0;
    for (const k in o) if (k !== 'b' && k !== 'src' && k !== 'leg') b += walk(o[k], d + 1);
    return b;
  };
  return walk(v, 0);
}
export function framesBytes() { return stepBytes(['bench', 'screens', 'closeup']); }
/* the bytes kept for a render's step since it began (stepDone): its frames and its 3D volume */
const keptNow = { get bytes() { return stepStore.kept; }, set bytes(v) { stepStore.kept = v; } };
/* a frame kept, for the step given (its key: stepKeyOf) or the step the bench is at */
export function keepFrame(map, key, v, step) {
  const name = map === fieldFrames.closeup ? 'closeup' : map === fieldFrames.screens ? 'screens' : 'bench';
  // close-up pictures are big: two cycles' worth of them; the rest, a cycle at every readout at least; all of them within
  // the budget
  const cap = name === 'closeup' ? 2 * framesLast : Math.max(FIELD_KEEP, framesLast * (1 + fieldReadouts().length));
  stepKeep(name, key, v, { bytes: frameBytes(v), step, cap, count: true });
}
/* The steps of a render apart, so that its cycle fits the budget: 1 (every step) unless a step's frames (stepBytes) times
   the steps would not fit in most of it. A sweep rendered so plays the steps rendered, each shown until the next. */
export function renderStride(n, stepBytes) {
  if (!(stepBytes > 0)) return 1;
  const fit = Math.max(1, Math.floor(0.85 * frameBudget / stepBytes));
  return fit >= n ? 1 : Math.ceil(n / fit);
}
/* a render's step done (sequential renders): kept among those rendered. After the first, the steps apart worked out from
   what it kept, as if every step took as much. The second says what each further step really takes: a sweep that
   moves nothing of the beams (a particle turned, a detector moved) has one field for all its steps, the first step's,
   and each step after adds little or nothing, so the cycle fits after all and the steps put by are taken up again
   (strideSecond). Taken for a cycle of 60 such fields, only a third of the steps were rendered, and of a particle's
   answers solved. */
function stepDone(job, i) {
  job.done.add(i);
  if (job.done.size === 1) job.stride = job.rs.k = renderStride(job.n, keptNow.bytes);
  else if (job.done.size === 2 && job.stride > 1 && strideSecond(job)) { const k = job.stride; job.todo.push(...job.held.filter(q => q % k === 0)); job.held = job.held.filter(q => q % k !== 0); }
  keptNow.bytes = 0;
}
/* the second step in: the steps apart again, from what it added; true when they come closer (the caller takes up the
   steps it had put by). Said only now, once it is known */
function strideSecond(job) {
  const s2 = renderStride(job.n, keptNow.bytes), closer = s2 < job.stride;
  if (closer) job.stride = job.rs.k = s2;
  if (job.stride > 1) strideNote(job.n, job.stride);
  return closer;
}
const strideNote = (n, k) => toast('This sweep\u2019s field is too large to keep at all ' + n + ' steps in this browser\u2019s memory: one step in ' + k + ' is rendered, each shown until the next', true);
/* the 3D view's field volume, rendered with each step while that view shows the field: box() the
   board the volumes are cut to (null when the 3D view is not showing the field), keep() a step's
   volume filed under the key the view will ask for (both installed by the 3D view) */
// (shown: in the 3D view, whether the step on show has its field there: null when the 3D view is not showing it)
// (keyAt: the key a step's volume is kept under, for the bench's field key, or null when the 3D view shows no field)
export const sweepVol = { box: () => null, keep: () => {}, shown: () => null, bytes: () => 0, has: () => true, boxKey: () => '', begin: () => {}, mark: () => {}, keyAt: () => null, said: () => null };
export let sweepJob = null;                   // { list, i, n, cancel } while a sweep's field is rendering
export let fieldRendered = null;              // { keys, period } of the sweeps last rendered, for stepping
/* the rendered cycle taken on to m steps, once those between are in (ui/finer.js) */
function finerTake(R, m) { if (fieldRendered !== R) return; fieldRendered = Object.assign({}, R, { n: m, rate: null, ref: R.ref && Object.assign({}, R.ref, { n: m }) }); framesLast = m; playStep = null; requestRender(); syncPanel(); }
/* asked at each turn of a play over rendered steps (ui/optimise.js tick), P their period */
export function sweepFiner(P) {
  const R = fieldRendered;
  if (!R || R.pending || R.preview || R.done || !R.ref || TRACES.edited) return;
  const list = [...playing.values()].map(p => [getEl(p.id), p.path]).filter(([e, p]) => e && e.sweeps && e.sweeps[p]);
  const at = { base: R, n: R.n, P, setsAt: (i, m) => stepSets(list, i, m, P), live: () => fieldRendered === R && playing.size > 0 && !TRACES.edited };
  readsAhead(at);
  if (list.some(([e, p]) => e.sweeps[p].steps)) return;
  finerAsk({ ...at,
    ready: m => { framesLast = m; sweepRun(list, m, () => P); }, take: m => finerTake(R, m) });
}
export let playStep = null, stepSince = 0;    // the rendered step on show while they play, and since when
export function setStepSince(v) { return (stepSince = v); }
export function setPlayStep(v) { return (playStep = v); }
/* the cycle the rendered steps cover, if they are for exactly what is playing. One sweep's steps
   are points of its cycle, so they hold at any rate: its frequency can change as it plays and
   every step is still found. Sweeps together hold while their rates keep the same cycle. None with the field not on
   show: on rays and beams each sweep plays on its own steps, whatever the field was last rendered at */
export function renderedPeriod() {
  if (!fieldRendered || !fieldWanted() || ![...playing.keys()].every(k => fieldRendered.keys.has(k))) return 0;
  const sws = [...playing.values()].map(p => { const e = getEl(p.id); return e && e.sweeps && e.sweeps[p.path]; });
  if (!sws.length || sws.some(sw => !sw || !(sw.freq > 0))) return 0;
  const driven = driveSweeps();
  if (sws.length === 1 && fieldRendered.keys.size === 1 && !driven.length) return 1 / sws[0].freq;
  const T = commonPeriod([...sws, ...driven]);
  return T && Math.abs(T - fieldRendered.period) < 1e-9 * T ? T : 0;
}
/* the step on show is drawn in full: the bench's field and every open screen's are there */
export function sampleShown() {
  if (fieldHeld()) return true;                  // (the field still rendering: the step is shown without it)
  if (midDrag()) return true;                    // (a part in the hand: the frames are of the bench before it, and none is waited for)
  if (lightMs() > TRACES.min && traceAdoptable() && lastTraceKey !== traceKeyNow()) return false;      // (its light still on the way)
  const srcs = popSources();
  // in 3D the bench's field is the 3D view's (the 2D one is not drawn there, so would never be in step: each step
  // would wait out its 4 s)
  const in3d = srcs.length ? sweepVol.shown() : null;
  if (in3d === false) return false;
  if (in3d === null && srcs.length && lastTrace && (popKeyOf(shownBeams(), srcs) !== popState.key || !popState.result)) return false;
  return !popScreenState.jobs.size;
}
/* how long a render has left: the time its steps have taken so far, on average, for each left */
export function sweepEta(j) {
  if (j.clock) return leftText(j.clock.left(j.left()));
  if (j.t0 === null) return '';
  const done = j.i + (j.part || 0) - j.i0, dt = (performance.now() - j.t0) / 1000;
  if (done < 0.5 || dt < 1.5) return '';
  return leftText(dt / done * (j.n - j.i0 - done));
}
/* The same for steps worked out several at once, one a worker: how long a step takes, by the workers' own last few, and so
   how long the steps still to start and what is left of those at work will keep them all. NaN until each worker has
   finished one: the first to come in is the quickest of them, and says nothing of the rest */
export function poolClock(size) {
  const at = new Map(), had = new Set(); let ms = [], guess = 0;
  return {
    // a worker takes up a step (and has finished the one before), or has no more to take up
    step(W, now = performance.now(), more = true) {
      if (at.has(W)) { ms.push(now - at.get(W)); had.add(W); if (ms.length > 2 * size) ms = ms.slice(-2 * size); }
      if (more) at.set(W, now); else at.delete(W);
    },
    // (the step it is at was kept from before, and says nothing of how long one takes)
    skip(W) { at.delete(W); },
    // (how long one took before these began: what is said until each worker has finished one)
    first(t) { guess = t; },
    clear() { at.clear(); had.clear(); ms = []; },
    left(todo, now = performance.now()) {
      if (had.size < size && !(guess > 0)) return NaN;
      const m = had.size < size ? Math.max(guess, ...ms) : ms.reduce((a, v) => a + v, 0) / ms.length, on = [...at.values()].map(t => Math.max(0, m - (now - t)));
      return Math.max(todo > 0 ? m : 0, ...on, (todo * m + on.reduce((a, v) => a + v, 0)) / size) / 1000;
    },
  };
}
/* time left as said on the bars: about 25 s, about 1 min 20 s, about 1.5 h */
export function leftText(left) {
  if (!(left >= 1)) return '';
  if (left < 60) return 'about ' + Math.ceil(left / 5) * 5 + ' s left';
  if (left < 3600) { const s = Math.round(left / 10) * 10, m = Math.floor(s / 60), r = s % 60; return 'about ' + m + ' min' + (r ? ' ' + r + ' s' : '') + ' left'; }
  return 'about ' + (left / 3600).toFixed(1) + ' h left';
}
/* ---------- A long render held ----------
   (Only where the field is rendered before the sweep plays, not beside it: zoomed in to the close-up, a bench with
   modules, no workers. Where it can play beside the render it plays at once, in layers: see fieldHeld.)
   A sweep whose work ahead (its field's frames, its particles' scattering) is predicted to take longer than SWEEP_HOLD_S
   does not play its steps as they trickle in: the bench is held as it was (render.js draws nothing new), the bars alone
   say how it goes, and the cycle plays once all of it is ready. The prediction is the time the steps worked out so far
   have taken, for every step there is to do, made again as each finishes: one that crosses the limit part way holds from
   there. Under the limit the sweep behaves as it always has. Pause or Stop let go at once. */
export const SWEEP_HOLD_S = 30;
let holdLimit = SWEEP_HOLD_S;
/* (the tests: a lower limit, so a quick sweep counts as a long one; none puts it back) */
export function setSweepHoldLimit(s) { holdLimit = s > 0 ? s : SWEEP_HOLD_S; }
export const HOLD = { on: false, wait: 0, plain: false };
export const sweepHolding = () => HOLD.on;
/* the whole of the work ahead, predicted (s), or null before a step has been timed: the longer of the field's and the particles' */
export function sweepPredict(j) {
  let T = null;
  if (j && j.t0 !== null && j.t0 !== undefined) {
    const done = j.i + (j.part || 0) - j.i0 + (j.pool ? 1 : 0), dt = (performance.now() - j.t0) / 1000;
    if (done >= 1) T = dt / done * (j.n - j.i0);
  }
  const A = scatAheadEta();
  if (A && A.done >= 1) T = Math.max(T || 0, A.dt / A.done * A.of);
  return T;
}
/* the time left on whatever is still worked out ahead (s), for the bars */
function holdLeft(j) {
  let L = 0;
  if (j && j.clock) L = j.clock.left(j.left()) || 0;
  else if (j && j.t0 !== null && j.t0 !== undefined) { const done = j.i + (j.part || 0) - j.i0, dt = (performance.now() - j.t0) / 1000; if (done >= 1) L = dt / done * (j.n - j.i0 - done); }
  const A = scatAheadEta();
  if (A && A.done >= 1) L = Math.max(L, A.left);
  return L;
}
function holdCheck(j) {
  if (HOLD.on) return;
  const T = sweepPredict(j);
  if (T !== null && T > holdLimit) { HOLD.on = true; updateActivity(); }
}
export function holdEnd() {
  clearTimeout(HOLD.wait); HOLD.wait = 0; HOLD.plain = false;
  if (!HOLD.on) return;
  HOLD.on = false;
  requestRender(); syncPanel();
}
/* once the particles' steps ahead are done too (when held: the cycle plays whole), then go */
function whenReady(go) {
  clearTimeout(HOLD.wait);
  if (!HOLD.on || !scatAheadEta()) { go(); return; }
  HOLD.wait = setTimeout(() => whenReady(go), 150);
}
/* the play loop asks each frame: held (nothing moves), after looking again at a plain sweep's particles solved ahead */
export function sweepHoldTick() {
  if (HOLD.plain && !HOLD.on) holdCheck(null);
  return HOLD.on || answering();
}
/* screens whose diffracted field is on show: their panel is open at the Diffraction tab, or at its figures in the diffracted field */
const openScreens = () => project.elements.filter(e => (e.type === 'screen' || e.type === 'mirror') && (vs(e).screenTab === 'plots' || vs(e).screenTab === 'trap' || vs(e).screenTab === 'figs' && lightOf().field) &&
  (e.id === selectedId || pins.includes(e.id)));
/* whether the sweeps given (those rendering or playing) have a field to be rendered ahead: the tab on show has one, or an
   open screen, on a tab joined to one of theirs. A sweep on a tab apart moves none of it, and plays without: the field on
   show, one for all its steps, is worked out as on a still bench */
const sweepsMoving = () => (sweepJob ? sweepJob.list.map(q => q[0]) : [...playing.values()].map(p => getEl(p.id)).filter(Boolean));
export function fieldWanted(els = sweepsMoving()) {
  const by = id => { if (!els.length) return true; const on = tabsJoined(id); return els.some(e => on.has(e.bench)); };
  return popSourcesJoined().length > 0 && by(project.tab) || openScreens().some(e => by(e.bench));
}
/* ---------- A sweep plays in layers ----------
   A sweep follows the bench's own Light settings: where the bench shows the diffracted field (Light › Show the
   diffracted field, or a screen's or mirror's Diffraction tab open), the sweep renders it ahead for its steps; where it
   does not, nothing of it is worked out. (A sweep saved with the old "Render the diffracted field" tick, field: true or
   not, is read and left alone: the bench decides.) Playing starts at once with what is quick: the parts, the rays, the
   beams' outlines, the readings and plots, each step's trace kept. The slow layers are worked out meanwhile on the
   workers, each with its bar, and none of a layer is shown until every step of it is there; then it is added to the
   playing sweep in one go, so no frame shows it for some steps and not others:
   - the diffracted field (the bench's, the screens', in 3D its volume): while it renders the bench shows the beams'
     outlines, as with the field off (fieldHeld). The field from before Play would lie where the beams no longer go;
   - a particle's scattered light (its light to the parts, its glow, its radiation pattern in 3D): while its steps are
     solved, none is launched (scatLayerHeld; the trace then has the particle's light held, kept apart from the full one).
   Each is added as it is ready, whichever comes first. Where the field cannot be rendered beside the play (zoomed in
   to the close-up, a bench with modules, no workers) it is rendered first and then played, as before (holdCheck). */
export const fieldHeld = () => playing.size > 0 && !!(fieldRendered && fieldRendered.pending);
export const scatLayerHeld = () => playing.size > 0 && scatAheadOn();
/* whether a sweep works out the diffracted field: the bench shows it */
export const sweepShowsField = () => fieldWanted();
/* can a sweep play while its field is rendered beside it, or must every step be in first (renderSweepFrames says why) */
const playsInLayers = () => !!swPool() && !MODS.packs.size && !closeupOnShow();
/* what Play waits for, for the Sweeps panel: '' where it plays at once with nothing to add */
export function sweepFieldSaid() {
  const zoomed = closeupOnShow(), field = sweepShowsField();
  // (a servo's loop solved anew at each step, tracesAhead: the steps come in one by one, the first with the workers still to start)
  if (!zoomed && loopClosedHere() && !(field && MODS.packs.size)) {
    // (beside a drive seen moving, or with a module on the bench, none is solved ahead: ui/optimise.js loopStepped)
    if (drivesMove() || MODS.packs.size) return 'The servo\u2019s loop is solved again at every step: the first time round, a sweep waits at each step until it is.' + (field ? ' The diffracted field is added once every step is rendered.' : '');
    const left = sweepJob ? (/about .* left/.exec(sweepJobSaid().text) || [''])[0] : '';
    return 'The servo\u2019s loop is solved again at every step: the first time it plays, a sweep waits for its steps' + (left ? ' (' + left + ')' : '. That can take minutes; the time left is said once the first step is in') + '.' + (field ? ' The diffracted field is added once every step is rendered.' : '');
  }
  if (!field) return '';
  if (!(sweepJob ? !sweepJob.layered : HOLD.on) && !zoomed && !MODS.packs.size) return 'The bench shows the diffracted field: a sweep plays at once, and its field is added once every step is rendered.';
  const lit = project.elements.filter(e => e.type === 'particle' && e.scatLight !== false).map(e => e.name), eta = sweepJob && !sweepJob.layered || HOLD.on ? leftText(holdLeft(sweepJob)) : '';
  return (zoomed ? 'Zoomed in this far the bench shows the light itself: a' : 'A') + ' sweep waits until the field' + (lit.length ? ' and the light scattered by ' + (lit.length > 1 ? lit.length + ' particles' : lit[0]) : '') + (lit.length ? ' are' : ' is')
    + ' worked out at every step, then plays' + (eta ? ' (' + eta + ')' : '. That can take minutes; the time left is said here once it begins') + '.';
}
/* the elements whose diffracted field a sweep's frames work out: every screen, and a mirror
   whose Diffraction tab is open (a bench has many mirrors, and few are read) */
export const fieldReadouts = () => {
  const all = project.elements.filter(e => e.type === 'screen' || (e.type === 'mirror' && (vs(e).screenTab === 'plots' || vs(e).screenTab === 'figs')));
  // (the bench not showing the field: only the screens that show theirs, a Diffraction or Trap tab open or the pattern
  // painted on the face in 3D; the rest show the rays' hits, and are worked out when one is opened)
  if (lightOf().field) return all;
  const open = new Set(openScreens().map(e => e.id));
  return all.filter(e => open.has(e.id) || e.faceMap);
};
/* the screens whose trap a sweep's steps work out: those whose Trap tab is open (nothing else shows a trap) */
const trapScreens = () => openScreens().filter(e => vs(e).screenTab === 'trap').map(e => e.id);
/* one cycle of the clock that brings every sweep in the list back to its start, if there is
   a short one: equal rates, or rates in small whole ratios */
export function commonPeriod(sws) {
  const P = sws.map(sw => 1 / sw.freq), Pmax = Math.max(...P);
  for (let k = 1; k <= 8; k++) {
    const T = Pmax * k;
    if (P.every(p => Math.abs(T / p - Math.round(T / p)) < 1e-6)) return T;
  }
  return null;
}
function renderSweepFrames(list, onDone) {
  const period = commonPeriod([...list.map(([el, path]) => el.sweeps[path]), ...driveSweeps()]);
  if (!period) {
    scatWork.sweep = null;
    toast(commonPeriod(list.map(([el, path]) => el.sweeps[path])) ? 'The sweep and a drive on the bench run at unrelated rates, so the field cannot be rendered ahead; it will be worked out live. Rates a whole number of times apart (0.25 and 1 Hz) can be.' : 'These sweeps run at unrelated rates, so their field cannot be rendered ahead; it will be worked out live.', true);
    onDone();
    return;
  }
  const saved = list.map(([el, path]) => getPath(el, path));
  const n = sweepFrames(list, period);
  framesLast = n;
  sweepRun(list, n, () => period);
  scatWork.inSweep = () => playing.size > 0 || !!sweepJob || HOLD.on;
  // the particles' scattering for every step, solved ahead on their own worker beside the field (ui/scatter.js)
  setDrawHeld(sweepHolding); holdEnd();
  // (only the steps the render keeps: a cycle too large to keep whole renders every so many, see renderStride)
  const rs = { k: 1 };
  particlesAhead(list, n, (e, p, i) => stepValue(e.sweeps[p], i, n, period), () => list.every(([e, p]) => getEl(e.id) && e.sweeps && e.sweeps[p]), i => i % rs.k === 0);
  sweepVol.begin();
  // every step already rendered (played before, paused, played again): straight on, no render pass
  {
    // (Each step is traced here, on the page, to know its field: on a bench slow to trace that held the page for as long
    // as all of them took, 48 s for 30 steps of a bench at 1.6 s a trace, at every Play and every change of Steps. So it is
    // given a quarter of a second: not through them by then, it is not known, and the render sees to it on the workers,
    // where a step whose field is kept already costs its trace alone.)
    let all = true; const back = holdTrace(), clockWas = CLOCK.at;
    const tEnd = performance.now() + SWEEP_CHECK_MS;
    for (let i = 0; i < n && all; i++) {
      if (!TEST_MODE && performance.now() > tEnd) { all = false; break; }
      putStep(list, i, n, period);
      // (nor is one step traced here where a trace is slow and the step's is not kept: the workers trace them, tracesAhead)
      if (stepsSlow() && (!TEST_MODE || traceStoreCan() && !closeupOnShow() && !SW.failed) && !traceAtHand()) { all = false; break; }
      traceScene();
      const srcs = popSources();
      // (the bench's field, and in 3D its volume: a step with only one of them would be worked out live as it played)
      // (what is there already is this step's from here on)
      if (srcs.length) { const pk = popKeyOf(shownBeams(), srcs); if (!fieldFrames.bench.has(pk) || !sweepVol.has(pk)) all = false; else { sweepVol.mark(pk); stepClaim('bench', pk); } }
      // (a step kept without its trap is not this step's whole once the screen's Trap tab is open)
      const traps = trapScreens();
      for (const scr of fieldReadouts()) { const J = all && popScreenPrep(scr); if (J && (!fieldFrames.screens.has(J.key) || (traps.includes(scr.id) && fieldFrames.screens.get(J.key).trapLeft))) all = false; else if (J) stepClaim('screens', J.key); }
    }
    list.forEach(([el, path], k) => setParam(el, path, saved[k])); CLOCK.at = clockWas;
    traceBack(back);
    if (all) { fieldRendered = { keys: new Set(list.map(([el, path]) => sweepKey(el, path))), period, n, ref: sweepRef(list, n, period) }; changed(false); onDone(); return; }
  }
  // the cycle as it is now: a rate changed meanwhile moves the steps with it, each the same point of its cycle
  const cyc = () => commonPeriod([...list.map(([el, path]) => el.sweeps[path] || { freq: 1 / period }), ...driveSweeps()]) || period;
  const job = { list, saved, i: 0, n, t0: null, i0: 0, ref: null, done: new Set(), stride: 1, rs, slow: stepsSlow() && !MODS.packs.size, todo: Array.from({ length: n }, (_, k) => k), held: [] };
  keptNow.bytes = 0;
  const timing = i => { if (job.t0 === null) { job.t0 = performance.now(); job.i0 = i; } };   // timed from the first step that needs working out
  sweepJob = job;
  const finish = ok => {
    if (sweepJob !== job) return;
    sweepJob = null; particlesAheadDone(); CLOCK.at = null;
    list.forEach(([el, path], k) => { if (getEl(el.id)) setParam(el, path, saved[k]); });
    if (ok) fieldRendered = Object.assign({ keys: new Set(list.map(([el, path]) => sweepKey(el, path))), period: cyc(), n, ref: job.ref }, job.stride > 1 ? { done: job.done } : null);
    if (!ok && !job.quiet) { jobStopped(job); barsDown(); }
    changed(false);
    // (held: it plays once the particles' steps are done too, the whole cycle ready)
    if (ok) whenReady(() => { holdEnd(); onDone(); });
    else { holdEnd(); if (!job.quiet) toast('Stopped rendering the field'); }
  };
  job.cancel = () => finish(false);
  const gone = () => list.some(([el, path]) => !getEl(el.id) || !el.sweeps || !el.sweeps[path]);
  // (the worker given up on, or the bench closed up on by the time the first step's light is known: as it then is)
  const go = pool => {
    if (stepsFor(job.ref, n) && stepsIn.M.size) job.i = stepsIn.M.size - 1;     // (steps kept from before a pause: said from the start)
    if (pool && job.layered) fieldRendered = Object.assign({}, fieldRendered, { ref: job.ref });
    if (pool) renderOnPool(pool, list, n, cyc, job, onDone); else renderHere();
  };
  // several workers at once, each step whole on one of them, the page left alone (see swPool)
  const pool = swPool();
  // the pool leaves the page's bench alone, so the sweep plays at once beside it, the field held until all of it is in
  // (not with modules, whose results are asked for on the page at each step, nor in the close-up, whose picture is the
  // light itself: rendered first there)
  job.layered = playsInLayers();
  job.starting = true;       // (so said by whatever is drawn before its steps are counted)
  if (job.layered) {
    // (stopped before the render has begun: the play it was for goes on without the field, as when the render is stopped)
    job.cancel = () => { if (sweepJob !== job) return; sweepJob = null; if (!job.quiet) { jobStopped(job); barsDown(); } holdEnd(); if (fieldRendered && fieldRendered.pending) fieldRendered = null; changed(false); if (!job.quiet) toast('Stopped rendering the field'); };
    fieldRendered = { keys: new Set(list.map(([el, path]) => sweepKey(el, path))), period, n, ref: null, pending: true };
    list.forEach(([el, path], k) => setParam(el, path, saved[k]));
    onDone();
  }
  withRef(list, n, period, () => sweepJob === job, ref => { job.ref = ref; job.starting = false; go(SW.failed ? null : pool); });
  updateSweepButtons(); syncPanel();
  if (sweepJob === job) { sweepJobSaid(true); sweepRowsSay(); }       // (its count known by now on a quick bench: said in the click's own frame)
  function renderHere() {
  if (job.layered) { job.layered = false; fieldRendered = null; playing.clear(); job.cancel = () => finish(false); }
  if (fieldWorker()) {
    // the same, each field worked out in the worker while the page stays free
    const live = () => sweepJob === job;
    (async () => {
      for (let q = 0; q < job.todo.length; q++) {
        const i = job.todo[q];
        if (job.stride > 1 && i % job.stride) { job.held.push(i); continue; }           // (a cycle too large to keep whole: see renderStride; put by, see stepDone)
        if (gone()) { job.quiet = true; job.cancel(); return; }
        job.i = i;
        const at = () => putStep(list, i, n, cyc());
        at();
        job.stage = 'tracing'; job.part = 0;
        traceScene();
        requestRender(); syncPanel();
        await new Promise(r => setTimeout(r, 0));
        if (!live()) return;
        const srcs = popSources();
        if (srcs.length) {
          traceScene();
          if (MODS.packs.size) { await modsReady(); if (!live()) return; }
          const key = popKeyOf(shownBeams(), srcs), beams = shownBeams();
          if (sweepVol.has(key)) sweepVol.mark(key);
          // (one kept already is this step's, counted with what the step keeps if an earlier run left it)
          if (fieldFrames.bench.has(key)) stepClaim('bench', key, undefined, true);
          // (and its 3D volume, when the view shows the field and has not got it: rendered in 2D, played in 3D)
          if (!fieldFrames.bench.has(key) || !sweepVol.has(key)) {
            timing(i); job.stage = 'the bench';
            const o = await fwRequest('bench', 'sweep', { vol: sweepVol.box(), slim: true });
            if (!live()) return;
            if (o && o.key === key) { keepFrame(fieldFrames.bench, key, fwUnpackRun(o.R, beams)); if (o.vol) sweepVol.keep(o.vol.key, o.vol.tab, o.vol.bb, o.vol.V); requestRender(); }
          }
          // zoomed in to the close-up: its picture for this frame too, for this view
          if (closeupOnShow() && !fieldFrames.closeup.has(closeupKey(key))) {
            job.stage = 'the close-up';
            const vk = closeupKey(key), view = { cx: V().cx, cy: V().cy, s: V().scale, W, H, tab: project.tab };
            const o = await fwRequest('closeup', 'sweep', { key, view, step: CLOSEUP_STEP, log: fieldDec(lightOf().scale) });
            if (!live()) return;
            if (o && !o.mismatch && o.img) keepFrame(fieldFrames.closeup, vk, closeupFrame(o, CLOSEUP_STEP));
          }
        }
        const screens = fieldReadouts();
        for (const [k, scr] of screens.entries()) {
          job.part = (k + 1) / (screens.length + 1);
          at();
          traceScene();
          const J = popScreenPrep(scr);
          if (J && fieldFrames.screens.has(J.key)) stepClaim('screens', J.key, undefined, true);
          if (!J || fieldFrames.screens.has(J.key)) continue;
          timing(i); job.stage = scr.name;
          const o = await fwRequest('screen', 'sweep', { id: scr.id });
          if (!live()) return;
          if (o && o.key === J.key && o.D) keepFrame(fieldFrames.screens, J.key, diffFns(o.D));
        }
        job.part = 1; stepDone(job, i); holdCheck(job);        // (the step done: the whole predicted again)
      }
      finish(true);
    })().catch(err => {
      // the worker failed: start the rendering again on the page
      fwGiveUp(err);
      if (!live()) return;
      sweepJob = null;
      list.forEach(([el, path], k) => setParam(el, path, saved[k]));
      renderSweepFrames(list, onDone);
    });
    updateSweepButtons(); syncPanel();
    return;
  }
  // run a field to the end, a slice at a time, handing control back between slices
  const run = function* (gen) { let r; while (!(r = gen.next()).done) yield; return r.value; };
  const frames = (function* () {
    for (let q = 0; q < job.todo.length; q++) {
      const i = job.todo[q];
      if (job.stride > 1 && i % job.stride) { job.held.push(i); continue; }
      if (gone()) { job.quiet = true; job.cancel(); return; }
      job.i = i;
      putStep(list, i, n, cyc());
      job.stage = 'tracing'; job.part = 0;
      traceScene();
      requestRender(); syncPanel();
      yield;
      // (no scattering worker: the particles' answers for this step, here)
      if (TEST_MODE || !WORKERS_OK) { particlesAheadNow(i, n); yield; }
      const srcs = popSources();
      if (srcs.length) {
        traceScene();
        const key = popKeyOf(shownBeams(), srcs);
        if (fieldFrames.bench.has(key)) stepClaim('bench', key, undefined, true);
        if (!fieldFrames.bench.has(key)) {
          timing(i); job.stage = 'the bench';
          const R = yield* run(popRunGen(shownBeams(), srcs, { draw: true, light: true, per: popPerFor(shownBeams(), srcs) }));
          keepFrame(fieldFrames.bench, key, runSlim(R));
          requestRender();
        }
        if (closeupOnShow() && fieldFrames.bench.has(key) && !fieldFrames.closeup.has(closeupKey(key))) {
          job.stage = 'the close-up';
          const view = { cx: V().cx, cy: V().cy, s: V().scale, W, H, tab: project.tab };
          keepFrame(fieldFrames.closeup, closeupKey(key), closeupFrame(closeupImage(benchWhole(key).segs, view, CLOSEUP_STEP, fieldDec(lightOf().scale)), CLOSEUP_STEP));
          yield;
        }
      }
      const screens = fieldReadouts();
      for (const [k, scr] of screens.entries()) {
        job.part = (k + 1) / (screens.length + 1);
        traceScene();                  // the bench may have been redrawn meanwhile: this sample's trace
        const J = popScreenPrep(scr);
        if (J && fieldFrames.screens.has(J.key)) stepClaim('screens', J.key, undefined, true);
        if (!J || fieldFrames.screens.has(J.key)) continue;
        timing(i); job.stage = scr.name;
        const R = yield* run(popRunGen(J.beams, J.srcs, { keep: J.keep }));
        traceScene();
        keepFrame(fieldFrames.screens, J.key, popDiffraction(scr, R));
      }
      job.part = 1; stepDone(job, i); holdCheck(job);          // (the step done: the whole predicted again)
    }
  })();
  const step = () => {
    if (sweepJob !== job) return;
    const until = performance.now() + 40;
    let r;
    do r = frames.next(); while (!r.done && performance.now() < until);
    if (r.done) finish(true); else setTimeout(step, 0);
  };
  updateSweepButtons(); syncPanel();
  setTimeout(step, 0);
  }
}

/* ---------- A sweep's field rendered on several workers at once ----------
   Each worker holds the bench as it was when Play was pressed; for a step it is sent only the
   swept values, which it sets as the page would (setParam), traces, and works out the bench's
   field and every screen's there, so what comes back is filed under the very keys the page
   will ask for when it plays that step. The page itself is left alone meanwhile, so the sweep
   can play as the steps come in. They are rendered coarse to fine: every eighth first, then
   the fourths, the halves and the rest; once the first pass is in, it plays, each step it has
   not got yet shown as the nearest one before it that it has, so the motion is there at once
   and fills in. As many workers as the computer has cores to spare, up to six: two are left to the page, one to
   work out the frame and one to paint it. With one left, on four cores, the page waited for its own painting (the Michelson's
   Play: tasks of 50 to 80 ms, 48 frames a second; with two left none, 59, and its steps done no later). */
export const SW = { pool: [], look: null, failed: false, idle: null };
const swSize = () => Math.max(1, Math.min(6, ((typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4) - 2));
function swNew() {
  const W = { w: newAppWorker(), sent: null, jobs: new Map(), seq: 0 };
  W.w.onmessage = e => { W.up = true; const j = W.jobs.get(e.data.id); if (!j) return; if (e.data.prog) { j.prog = e.data.prog; return; } W.jobs.delete(e.data.id); if (e.data.ok) j.resolve(e.data.out); else j.reject(new Error(e.data.err)); };
  W.w.onerror = e => { e.preventDefault(); for (const j of W.jobs.values()) j.reject(new Error(e.message || 'a render worker stopped')); W.jobs.clear(); };
  return W;
}
/* (most: no more of them than that, and no more started) */
export function swPool(most = Infinity) {
  if (SW.failed || TEST_MODE || IN_WORKER || !WORKERS_OK || typeof OffscreenCanvas === 'undefined') return null;
  clearTimeout(SW.idle);
  try {
    while (SW.pool.length < Math.min(most, swSize())) SW.pool.push(swNew());
  } catch (err) { SW.failed = true; swDrop(); return null; }
  return SW.pool.length > most ? SW.pool.slice(0, most) : SW.pool;
}
/* The worker a look at a sweep's first step is asked of (withRef): one that is at no step, or, all of them rendering, one
   of its own. Asked behind a step, an edit was not heard of until that step's field was done, ten seconds and more on a
   fine grid, the old render counting on meanwhile (SP-307). A step under way is in jobs until it is answered */
function swLook() {
  const pool = swPool();
  if (!pool) return null;
  const free = pool.find(W => !W.jobs.size);
  if (free) return free;
  try { return SW.look || (SW.look = swNew()); } catch (err) { return null; }
}
export function swAsk(W, proj, args, kind) {
  return new Promise((resolve, reject) => {
    const id = ++W.seq;
    W.jobs.set(id, { resolve, reject });
    const msg = { id, kind: kind || 'step', args, mods: modDelta(W.w) };
    // (a step's swept values change the worker's bench from the one it was sent: until it is sent the bench again, only
    // another step, which sets them all again, may take it as it is. A 3D view's share of a paused step's field asked of a
    // worker still at the last step it rendered was answered as another bench's, and asked again, for ever)
    const steps = /^step/.test(msg.kind);
    if (W.sent !== proj || (W.stepped && !steps)) { msg.proj = proj; W.sent = proj; W.stepped = false; }
    if (steps && args && args.sets && args.sets.length) W.stepped = true;
    W.w.postMessage(msg);
  });
}
// (what each was still asked for is handed back as failed: a promise left waiting on a stopped worker would hold up
// whatever waits on it, the 3D view's field among them, until the page was reloaded)
// (a stop asked for is marked stopped: what waited on it is let go, and not taken for the workers failing)
export function swDrop() { clearTimeout(SW.idle); for (const W of SW.look ? [...SW.pool, SW.look] : SW.pool) { W.w.terminate(); for (const j of W.jobs.values()) j.reject(Object.assign(new Error('the render workers were stopped'), { stopped: true })); W.jobs.clear(); } SW.pool = []; SW.look = null; }
// kept a minute after a render, for the next; then let go (each holds a copy of the tool)
export const swRelease = () => { clearTimeout(SW.idle); SW.idle = setTimeout(swDrop, 60000); };
/* A bench with mods: their code runs only on the page, so a step's results (for its swept values)
   are asked for here, with the bench set to the step and traced, and waited for, before the step
   goes to a worker, which then has them (see modDelta). The page is put back after each. */
async function modsReady() {
  for (let i = 0; i < 30 && MODS.waiting.size; i++) { await Promise.allSettled([...MODS.waiting.values()]); setLastTraceKey(null); traceScene(); }
}
function modsPrep(list) {
  if (!MODS.packs.size) return () => Promise.resolve();
  let chain = Promise.resolve();
  return sets => (chain = chain.then(async () => {
    const saved = list.map(([el, path]) => getPath(el, path));
    const at = CLOCK.at, live = CLOCK.live;
    setStep(sets);
    setLastTraceKey(null); traceScene();
    await modsReady();
    list.forEach(([el, path], k) => setParam(el, path, saved[k])); CLOCK.at = at; CLOCK.live = live;
    setLastTraceKey(null); traceScene();
  }));
}
/* ---------- A preview first ----------
   A bench whose field is the 2D one takes long at each step, by the square of its grid. Where the render plays beside
   the sweep (layered), each step is first worked out on a grid of PREVIEW_N points, about (N / PREVIEW_N)^2 sooner,
   and that cycle is added to the playing sweep as the field's layer is, whole. Then every step is rendered as the bench
   asks, each taking its preview's place as it comes in (every eighth step first, then the steps between).
   The preview's frames are kept under the keys the full ones will have, marked (preview), and are gone with the render
   if it is stopped: nothing coarse is left to be taken for a result. A preview may be wrong (a coarse grid can lose a fine pattern or a
   wide beam's power): while it plays, a box at the top of the bench says so and carries the full render's bar
   (previewShow), and the numbers read off the field are the preview's. Not where the full render is quick anyway (under PREVIEW_MS for the cycle),
   on a bench with a cavity (the worker says: none is coarsened), or with the 3D view's field volume on show. */
/* The steps a render on the workers has finished, in full: what each kept (its bench's field, its screens'), by the
   swept values it was worked out at. A render paused or stopped and played again sends each of these steps with the keys
   the page still holds (stepHave): the worker traces the step, finds its light is the same and works out nothing again.
   ref: the light the steps are for, in 2D and 3D alike (sweepRef; stepHave asks for a step's volume where it is wanted); n, stride: the steps rendered of the cycle. */
let stepsIn = { ref: null, faces: {}, n: 0, stride: 1, M: new Map() };
const stepsFor = (ref, n) => stepsIn.ref === ref.light && stepsIn.n === n && !facesMoved(stepsIn.faces, ref.faces);
const inFull = (map, k) => { const f = map.get(k); return f && !f.preview ? f : null; };
function stepHave(sets, ids, traps, close) {
  const q = stepsIn.M.get(stepKeyOf(sets));
  if (!q || (q.bench && !(inFull(fieldFrames.bench, q.bench) && sweepVol.has(q.bench)))) return null;
  if (close && q.bench && !fieldFrames.closeup.has(closeupKey(q.bench, close.view, close.scale))) return null;
  for (const id of ids) { if (!q.screens.has(id)) return null; const k = q.screens.get(id), f = k === null ? null : inFull(fieldFrames.screens, k); if (k !== null && (!f || (f.trapLeft && traps.includes(id)))) return null; }
  return { bench: q.bench, screens: [...q.screens] };
}
export const PREVIEW_N = 128;
let previewMs = 3000, previewOff = false;
/* (the tests: the least full render a preview is made for, ms; off: false) */
export function setSweepPreview(ms) { previewOff = ms === false; previewMs = ms > 0 || ms === 0 ? ms : 3000; }
function renderOnPool(pool, list, n, cyc, job, onDone) {
  const live = () => sweepJob === job, proj = fwProject(), ids = fieldReadouts().map(e => e.id), traps = trapScreens(), prep = modsPrep(list), slow = job.slow;     // (as it was at Play: the steps already played may since have been quick)
  let trace = slow;
  const gone = () => list.some(([el, path]) => !getEl(el.id) || !el.sweeps || !el.sweeps[path]);
  const keys = new Set(list.map(([el, path]) => sweepKey(el, path)));
  let first = Math.ceil(n / 8);
  const done = job.done;
  let next = 0, started = !!job.layered;       // (layered: playing already)
  // the steps finished before a pause, for this same light: they come first, and the count goes on from them
  if (!stepsFor(job.ref, n)) stepsIn = { ref: job.ref.light, faces: job.ref.faces, n, stride: 1, M: new Map() };
  // zoomed in to the close-up: its picture for each step too, for the view as it is when the step is sent
  const closeNow = () => closeupOnShow() ? { view: closeupView(), step: CLOSEUP_STEP, log: fieldDec(lightOf().scale), scale: lightOf().scale } : null;
  const setsAt = i => stepSets(list, i, n, cyc());
  // (a step come back to on the way back is the step it was on the way out: after the rest, when it is found kept)
  const { once, again } = stepsOnce(sweepCoarseToFine(n), i => JSON.stringify(setsAt(i))), order = [...once, ...again];
  const had = stepsIn.M.size ? order.filter(i => i % stepsIn.stride === 0 && stepHave(setsAt(i), ids, traps, closeNow())) : [], K = had.length;
  if (K) {
    job.stride = job.rs.k = stepsIn.stride;
    const inIt = new Set(had), rest = order.filter(i => i % job.stride === 0 && !inIt.has(i));
    order.length = 0; order.push(...had, ...rest);
    first = Math.min(first, Math.ceil(n / job.stride));
  }
  const at = S => Math.max(K, S.size) - 1;
  const keptIn = (step, o) => { stepsIn.M.set(step, { bench: o.bench ? o.bench.key : null, screens: new Map(ids.map((id, k) => [id, o.screens[k] ? o.screens[k].key : null])) }); stepsIn.stride = job.stride; };
  job.t0 = performance.now(); job.i0 = K; job.i = K - 1; job.part = 0; job.pool = true;
  job.stage = pool.length > 1 ? pool.length + ' at once' : '';
  job.clock = poolClock(pool.length); job.left = () => new Set(order.slice(next).map(i => JSON.stringify(setsAt(i)))).size;
  // the pass: 'coarse' (the preview's steps), 'full' (the steps again, kept aside), or 'plain' (once, as ever)
  let pass = job.layered && !previewOff && !sweepVol.box() ? 'coarse' : 'plain';
  const pre = { bench: new Set(), screens: new Set() }, aside = [], asideKeys = new Set(), full = new Set();
  job.kept = () => Math.max(K, pass === 'full' ? full.size : pass === 'plain' ? done.size : 0);
  // a preview's frames still kept are let go (replaced by the full ones, they are no longer marked)
  const preDrop = () => { for (const name of ['bench', 'screens']) { for (const k of pre[name]) { const v = fieldFrames[name].get(k); if (v && v.preview) stepDelete(name, k); } pre[name].clear(); } };
  const play = () => { if (started || !live()) return; started = true; fieldRendered = { keys, period: cyc(), n, done, ref: job.ref }; onDone(); };
  const runOne = async W => {
    while (live() && next < order.length) {
      // (a sweep removed, or its part deleted, meanwhile: nothing left to render for)
      if (gone()) { job.quiet = true; job.cancel(); return; }
      const i = order[next++];
      job.clock.step(W);
      // the step at the rate as it is now (one changed meanwhile moves the steps with it), and the 3D view's board as
      // it is now (the view may have been opened meanwhile)
      const sets = setsAt(i), vol = sweepVol.box(), close = closeNow();
      await prep(sets);
      if (!live()) return;
      const cz = pass === 'coarse' ? PREVIEW_N : 0, t0 = performance.now();
      let o = await swAsk(W, proj, { sets, ids, traps, vol: cz ? null : vol, trace: trace && pass !== 'full', figs: figIds(), coarse: cz, card: fieldCardArg(), close, have: stepHave(sets, ids, traps, close), loop: loopFor(sets) });
      if (!live()) return;
      if (o.had) job.clock.skip(W);
      // (the first coarse step in says whether there is a preview to make: nothing of the bench was held coarse, and
      // its frames are the full ones, rendered once as ever; or the full cycle is quick, and the preview is let be)
      if (cz && pass === 'coarse' && !pre.asked && !o.had) {
        pre.asked = true;
        const ms = (o.ms || performance.now() - t0) * (o.coarse / PREVIEW_N) ** 2 * n / pool.length;
        if (!o.coarse || ms < previewMs) { pass = 'plain'; job.clock.clear(); } else job.preview = 'first';
      }
      // (a coarse step that comes in after the preview was let be: asked for again, in full)
      if (cz && pass === 'plain' && o.coarse) { order.splice(next, 0, i); continue; }
      if (pass === 'full') {
        // the full pass: each step's frames take its preview's place as they come in (the box says a preview is on
        // show until the last is)
        // (one the worker says it has sent before, in an earlier render, that is neither aside nor kept here in full:
        // asked for again)
        const got = (name, k) => asideKeys.has(name + k) || (fieldFrames[name].has(k) && !fieldFrames[name].get(k).preview);
        if ((o.bench && o.bench.same && !got('bench', o.bench.key)) || o.screens.some(S => S && S.same && !got('screens', S.key))) { o = await swAsk(W, proj, { sets, ids, traps, vol, trace: false, force: true, card: fieldCardArg() }); if (!live()) return; }
        if (o.bench && !o.bench.same) asideKeys.add('bench' + o.bench.key);
        for (const S of o.screens) if (S && !S.same && S.D) asideKeys.add('screens' + S.key);
        const step = stepKeyOf(sets), put = [];
        if (o.bench && !o.bench.same) put.push([fieldFrames.bench, o.bench.key, { packed: o.bench.R }, step]);
        if (o.vol) aside.push(() => sweepVol.keep(o.vol.key, o.vol.tab, o.vol.bb, o.vol.V, step));
        for (const S of o.screens) if (S && !S.same && S.D) put.push([fieldFrames.screens, S.key, diffFns(S.D), step]);
        for (const a of put) keepFrame(...a);
        keptIn(step, o);
        full.add(i); job.i = at(full);
        requestRender();
        // (the first full step in: whether the full cycle fits the budget, as a plain render asks of its first)
        if (full.size === 1 && !K) {
          const k = renderStride(n, put.reduce((b, a) => b + frameBytes(a[2]), 0));
          if (k > job.stride) { job.stride = job.rs.k = k; const rest = order.slice(next).filter(q => q % k === 0); order.length = next; order.push(...rest); }
        }
        syncPanel();
        continue;
      }
      // (a field the worker says it has sent before, the same key: this step's too if it is still kept here; let go
      // meanwhile, it is asked for in full)
      const lost = (o.bench && o.bench.same && !(fieldFrames.bench.has(o.bench.key) && sweepVol.has(o.bench.key))) || o.screens.some(S => S && S.same && !fieldFrames.screens.has(S.key));
      if (lost) { o = await swAsk(W, proj, { sets, ids, traps, vol: cz ? null : vol, trace: false, force: true, coarse: cz, card: fieldCardArg(), close }); if (!live()) return; }
      // (a preview's frame is never put over one kept in full from an earlier render: that one is this step's)
      const pv = !!cz && pass === 'coarse' && !!o.coarse, whole = (name, k) => pv && fieldFrames[name].has(k) && !fieldFrames[name].get(k).preview;
      // (each kept as this step's: the swept values it was sent)
      const step = stepKeyOf(sets);
      traceAhead(o.trace, step);
      if (o.bench && (o.bench.same || whole('bench', o.bench.key))) { stepClaim('bench', o.bench.key, step, true); sweepVol.mark(o.bench.key); }
      else if (o.bench) { keepFrame(fieldFrames.bench, o.bench.key, pv ? { packed: o.bench.R, preview: true } : { packed: o.bench.R }, step); if (pv) pre.bench.add(o.bench.key); }
      if (o.vol) sweepVol.keep(o.vol.key, o.vol.tab, o.vol.bb, o.vol.V, step);
      if (o.close) keepFrame(fieldFrames.closeup, closeupKey(o.bench.key, close.view, close.scale), closeupFrame(o.close, close.step, close.view), step);
      for (const S of o.screens) { if (S && (S.same || whole('screens', S.key))) stepClaim('screens', S.key, step, true); else if (S && S.D) { const D = diffFns(S.D); if (pv) { D.preview = true; pre.screens.add(S.key); } keepFrame(fieldFrames.screens, S.key, D, step); } }
      if (!pv) keptIn(step, o);
      done.add(i); job.i = at(done);
      // (the first step in: whether the cycle fits the budget, and if not, only the steps that do are rendered, evenly spread;
      // a render taken up again: as it was found to)
      if (K) { /* known */ }
      else if (done.size === 1) {
        job.stride = job.rs.k = renderStride(n, keptNow.bytes);
        if (job.stride > 1) {
          job.held = order.slice(next).filter(k => k % job.stride !== 0);
          const rest = order.slice(next).filter(k => k % job.stride === 0);
          order.length = next; order.push(...rest);
          first = Math.min(first, Math.ceil(n / job.stride));
        }
      } else if (done.size === 2 && job.stride > 1 && strideSecond(job)) {
        // (the second step in added less than a whole field: the steps put by that fit after all are rendered too)
        order.push(...job.held.filter(k => k % job.stride === 0)); job.held = job.held.filter(k => k % job.stride !== 0);
      }
      keptNow.bytes = 0;
      if (!job.layered) holdCheck(job);
      // (held: nothing plays until the whole cycle is there)
      if (!started && !HOLD.on && done.size >= first && order.slice(0, first).every(k => done.has(k))) play();
      // (layered: the field stays held until every step is in, so nothing is drawn of it meanwhile)
      if (!job.layered) requestRender();
      syncPanel();
    }
    job.clock.step(W, performance.now(), false);
  };
  // stopped part way: what plays on is worked out live, not held to the coarse steps rendered so far
  job.cancel = () => { if (!live()) return; sweepJob = null; if (!job.quiet) { jobStopped(job); barsDown(); } swDrop(); holdEnd(); preDrop(); if (fieldRendered && (fieldRendered.done === done || fieldRendered.pending || fieldRendered.preview)) fieldRendered = null; changed(false); if (!job.quiet) toast('Stopped rendering the field'); };
  // (playing beside it on a bench slow to trace: the steps' traces first, which the play goes by, then their fields)
  const stepsTraced = slow && job.layered ? tracesAhead(list, n, (el, path, i) => stepValue(el.sweeps[path], i, n, cyc()), () => live() && !gone()) : Promise.resolve(false);
  job.tracing = !!TRACES.run && slow && job.layered;
  stepsTraced.then(all => { job.tracing = false; if (all) trace = false; job.t0 = performance.now(); job.clock.clear(); return Promise.all(pool.map(runOne)); }).then(() => {
    if (!live()) { preDrop(); return null; }
    if (pass !== 'coarse') return null;
    // the preview is in: added to the playing sweep, and every step it holds rendered again in full, each put in its place
    fieldRendered = Object.assign({ keys, period: cyc(), n, ref: job.ref, preview: true }, job.stride > 1 ? { done } : null);
    changed(false);
    pass = 'full'; job.preview = 'playing'; next = 0; job.clock.clear(); job.t0 = performance.now(); job.i0 = K; job.i = K - 1;
    return Promise.all(pool.map(runOne));
  }).then(() => {
    if (!live()) { preDrop(); return; }
    sweepJob = null; swRelease();
    // (the full cycle has taken the preview's place step by step; a preview's step the full pass left out, the budget, goes)
    for (const put of aside) put();
    aside.length = 0; preDrop();
    const kept = pass === 'full' ? full : done;
    fieldRendered = Object.assign({ keys, period: cyc(), n, ref: job.ref }, job.stride > 1 ? { done: kept } : null);
    changed(false);
    whenReady(() => { holdEnd(); if (!started) { started = true; onDone(); } });
  }, err => {
    // a worker failed: the pool is not used again, and the render starts again the old way
    if (!live()) { preDrop(); return; }
    preDrop(); aside.length = 0;
    if (fieldRendered && fieldRendered.preview) fieldRendered = Object.assign({}, fieldRendered, { preview: false, pending: true });
    sweepJob = null;
    // (playing beside it: the old way renders on the page's bench, so the play waits for it, as it did)
    if (job.layered) { fieldRendered = null; playing.clear(); started = false; }
    // the workers stopped on purpose (the optimiser, Undo, a file opened): started again, not given up on
    if (err && err.stopped) { renderSweepFrames(list, started ? () => {} : onDone); return; }
    console.warn('JEKray render workers:', err && err.message);
    SW.failed = true; swDrop();
    renderSweepFrames(list, started ? () => {} : onDone);
  });
  updateSweepButtons(); syncPanel();
}
/* a rendered bench field, put back together against the trace the page has for it, the first time it is drawn */
export function benchFrame(key) {
  const f = fieldFrames.bench.get(key);
  if (f && f.packed) { const u = fwUnpackRun(f.packed, shownBeams()); if (f.preview) u.preview = true; return stepSwap('bench', key, u); }
  return f;
}

/* The bench's field run with every leg's light, for whoever reads it on the page: the kept frame if it is whole, or,
   where a sweep kept the step without its 2D legs' samples (fieldSlim), the run worked out again here (the last kept) */
let wholeKept = { key: null, beams: null, R: null };
export function benchWhole(key) {
  const f = popState.key === key && popState.result ? popState.result : benchFrame(key);
  if (f && !f.slim) return f;
  if (wholeKept.key !== key || wholeKept.beams !== shownBeams()) wholeKept = { key, beams: shownBeams(), R: popRun(shownBeams(), popSources(), {}) };
  return wholeKept.R;
}

/* ---------- What is being worked out: a bar at the bottom left of the window ----------
   Every background job leaves its state where it runs; this reads them all a few times a
   second and says what the slowest thing in progress is. Steps it can count show a filling
   bar, the rest a moving one. It shows only once a job has run for a moment, so quick ones
   do not flicker it. */
const KIND_SAID = { steady: 'the light averaged over its drives', strehl: 'the Strehl ratio', figs: 'the light on the screens', loop: 'the servo’s loop', optical: 'the light at each level of its drives', detlevels: 'the light at each level of its drives', detector: 'the light at the photodiodes', closeup: 'the close-up', cavity: 'the cavity’s steady state', screen: 'the field at the screens', bench: 'the diffracted field on the bench' };
export function activityNow() {
  // (a preview on show: its box at the top of the bench says so and carries the bar, previewBox)
  if (sweepJob && sweepJob.preview === 'playing') return null;
  if (sweepJob) return sweepJobSaid();
  if (HOLD.on) { const A = scatAheadEta(), eta = leftText(holdLeft(null)); return { text: 'The sweep plays once its steps are worked out' + (A && A.of > 1 ? ': ' + Math.min(A.of, A.done + 1) + ' of ' + A.of : '') + (eta ? ' (' + eta + ')' : ''), frac: A ? A.done / A.of : null }; }
  // (a sweep with no field to render, played on the steps in so far while the workers trace the rest)
  if (TRACES.run && !TRACES.run.behind) return tracesSaid();
  if (studyJob) return { text: studyText(studyJob), frac: studyJob.n ? studyJob.i / studyJob.n : null };
  const jobs = [];
  if (popState.job) jobs.push('the diffracted field on the bench');
  const J0 = [...popScreenState.jobs.values()], scr = J0.map(J => J.el.name);
  if (scr.length) jobs.push((J0[0].finishing ? 'the figures at ' : 'the field at ') + scr[0] + (scr.length > 1 ? ' and ' + (scr.length - 1) + ' more screen' + (scr.length > 2 ? 's' : '') : ''));
  if (cavJob && !cavJob.done) jobs.push('the cavity’s steady state');
  if (spmAsked.size) jobs.push('the pulse through the fibre');
  if (TW.full || (TW.away && TW.busy && !midDrag() && !playing.size && TW.busy.key !== lastTraceKey)) jobs.push('the rays');         // (or a drag's last trace, waited for once it is let go)
  // (the steady light of what is too quick to see is asked for afresh at each moment while the drives or a sweep play: it is
  // the playing, not something to wait for, and the bar was up nearly all the time)
  const seen = viewTime() !== null || playing.size > 0, busy = fwBusy().filter(k => !(k === 'steady' && seen)), at0 = busy.includes('loop') ? 'loop' : busy[0];
  if (!jobs.length && busy.length) jobs.push(KIND_SAID[at0] || 'the field');
  if (!jobs.length) return readsSaid() || finerSaid();
  // (a servo's loop at work beside them, on a worker of its own, is what takes the longest: first, with its own count, which
  // is none of the field's)
  const own = jobs.length === 1 && jobs[0] === KIND_SAID[at0], J = loopSaid(fwJobSaid(at0), at0);
  if (J && own) return { text: 'Computing ' + jobs[0] + ': ' + J.text, frac: J.frac };
  if (at0 === 'loop' && !own) return { text: 'Computing the servo\u2019s loop' + (J ? ': ' + J.text : '') + '; also ' + jobs.join(', '), frac: J ? J.frac : null };
  const text = jobs.join(', ');
  // (how far the field at work is, its own beam segments counted: the bench's, or the first screen's)
  const at = fwProg('bench') || (popState.job && popState.job.at && popState.job.at.of ? popState.job.at : null) || (J0[0] && fwProg('screen:' + J0[0].el.id));
  const share = at && jobs.length === 1 ? at.share !== undefined ? at.share : runShare(at) : null;
  return { text: 'Computing ' + text + (at ? ': ' + segsSaid(at) : ''), frac: share };
}
/* a servo's loop, or the levels of its drives, in words and as a share (null where there is no telling how many are to
   come: a loop traces the bench wherever its drives go, and may run its time a second time) */
export function loopSaid(at, kind) {
  if (!at) return null;
  if (at.traces !== undefined) return { text: 'the bench traced ' + at.traces + ' time' + (at.traces === 1 ? '' : 's') + (at.part === 'ends' ? ', now for its loop gain where it ends'
    : at.of > 0 ? (at.part === 'cycle' ? ', round ' + at.round + ' of the bench\u2019s other signals after the run' : at.again ? at.again === 'finer' ? ', run again in finer steps' : ', ' + at.again + ' run from the light where the ' + ({ third: 'second', fourth: 'third' }[at.again] || 'first') + ' settled' : '') + ', ' + ELEC.fmtSig(Math.min(at.t, at.of), 's') + ' of ' + ELEC.fmtSig(at.of, 's') : ''), frac: null };
  return { text: 'level ' + at.level + (at.of ? ' of ' + at.of : at.about ? ' of about ' + at.about : kind === 'loop' ? ' of its drives' : ''), frac: at.of || at.about ? (at.level - 1) / (at.of || at.about) : null };
}
/* a field run's count, in words; or, where a servo's loop is solved first for a sweep's step, how far that is */
export const segsSaid = at => (at.done === undefined && !at.draw ? 'the servo’s loop: ' + loopSaid(at, 'loop').text : at.draw ? 'drawing beam segment ' + Math.min(at.draw, at.drawn + 1) + ' of ' + at.draw : 'beam segment ' + at.done + ' of ' + at.of);
/* A sweep's field being rendered, in words: which pass (the low-resolution preview, which counts its own steps, then the
   full render), how far and how long is left. The bench's bar, the preview's box and the sweep's row in the dock all say
   this one, worked out as the bars are drawn (updateActivity), so no two of them are a step or a second apart */
let jobSaid = null;
function tracesSaid() { const { in: { size }, n, left } = TRACES.run, t = leftText(left()); return { text: 'Tracing the steps: ' + size + ' of ' + n + (t ? ', ' + t : ''), frac: size / n }; }
export function sweepJobSaid(fresh) {
  const j = sweepJob;
  if (!j) return (jobSaid = null);
  if (jobSaid && jobSaid.job === j && !fresh && !TEST_MODE) return jobSaid;
  // (its steps' traces first, which the fields are worked out on)
  if (j.starting) return (jobSaid = { job: j, text: 'Tracing the first step', frac: null });
  if (j.tracing && TRACES.run) return (jobSaid = { job: j, ...tracesSaid() });
  const eta = HOLD.on ? leftText(holdLeft(j)) : sweepEta(j);
  // (the steps at work, one a worker: how far each is, and while none is in yet the furthest's own count)
  const ats = j.pool ? SW.pool.flatMap(W => [...W.jobs.values()]).map(q => q.prog).filter(Boolean) : [], part = ats.reduce((a, q) => a + (q.share || 0), 0);
  const first = !(j.i >= j.i0) && ats.length ? ats.reduce((a, q) => (q.share > a.share ? q : a)) : null;
  return (jobSaid = { job: j, text: (j.preview === 'first' ? 'Pass 1 of 2, low-resolution preview' : j.preview === 'playing' ? 'Pass 2 of 2, full render' : 'Rendering the field') +
    ': step ' + Math.max(1, j.i + 1) + ' of ' + j.n + (first ? ', ' + segsSaid(first) : '') + (eta ? ', ' + eta : '') + (HOLD.on ? '; then it plays' : ''),
    frac: j.pool && j.i < 0 && !part ? null : clamp((j.i + (j.part || 0) + (j.pool ? 1 + part : 0)) / j.n, 0, 1) });
}
/* a study at work said in words: what, how far, and the time left once it has run long enough to tell */
export function studyText(j) {
  const el = (performance.now() - j.t0) / 1000, left = j.i > 0 && j.i < j.n && el > 1 ? el * (j.n - j.i) / j.i : null;
  const lt = left !== null ? leftText(left) : '';
  return j.what + ': ' + j.i + (j.n ? ' of ' + j.n : '') + (j.unit ? ' ' + j.unit : '') + (lt ? ' (' + lt + ')' : '');
}
/* A picture of the bench asked for while its light is still being worked out waits for it (the plain beams stood in for the field in it, and nothing said so): a line says what for,
   with a button to have it as it stands. true: make it now; false: another bench has come up meanwhile, and this one's picture is not made. Light that plays, a sweep or a drive on
   the go, is taken as it is, and so is a page left out of sight, where nothing is drawn. busy(): more to wait for (the light in 3D) */
export async function lightIn(what, busy) {
  const bench = project, at = () => (TW.full || popState.timer || popState.job || lastTraceKey !== traceKeyNow() || activityNow() || fwBusy().length || fwWaiting().length || scatSaid() || (busy && busy()) || null);
  if (TEST_MODE || playing.size || viewTime() !== null || !at()) return true;
  let now = false, told = false, calm = 0;
  for (const t0 = performance.now(); !now && calm < 4 && !document.hidden;) {
    await new Promise(r => setTimeout(r, 80));
    if (project !== bench) { toast('Another bench was opened: ' + what + ' was not saved', true); return false; }
    calm = at() ? 0 : calm + 1; if (playing.size) break;
    if (!told && !calm && performance.now() - t0 > 400) { told = true; toast('Waiting for the light, then ' + what + ' is saved', false, { label: 'Save it as it is now', fn: () => { now = true; }, stays: true }); }
  }
  return true;
}
/* two bars: what the bench is working out, and below it, apart, the particles' scattering (ui/scatter.js scatSaid:
   a sweep's steps solved ahead, or a solve on show), so a slow particle is seen to be at work beside the field */
const activity = { box: null, text: null, bar: null, since: 0, now: false, shown: 0, cls: '' };
const scatBar = { box: null, text: null, bar: null, since: 0, now: false, shown: 0, cls: ' rt-act-scat' };
/* for a job about to block the page: show the bar straight away, skipping the usual delay */
export function showActivityNow() { if (TEST_MODE) return; activity.now = true; updateActivity(); }
/* The preview's box, top middle of the bench (style.css .rt-previewbox): while a sweep plays its field's coarse first
   pass (renderOnPool), it says that what is drawn and read is a preview and can be wrong, and carries the bar of the
   full render that will take its place. */
const previewBox = { box: null, line: null, bar: null };
function previewShow() {
  const P = sweepJob && sweepJob.preview === 'playing' ? sweepJobSaid() : null, B = previewBox;
  if (!P) { if (B.box) B.box.hidden = true; return; }
  if (!B.box) {
    B.line = h('span');
    B.bar = h('i');
    B.box = h('div', { class: 'rt-previewbox', role: 'status', 'aria-live': 'polite' }, h('b', {}, 'Low-resolution preview'),
      h('p', {}, 'The field and its readings may be wrong until the full render is done.'),
      h('p', { class: 'rt-preview-step' }, B.line), h('div', { class: 'rt-act-bar rt-busy' }, B.bar));
    document.getElementById('stage').append(B.box);
  }
  B.box.hidden = false;
  if (B.line.textContent !== P.text) B.line.textContent = P.text;
  B.bar.style.width = (100 * P.frac).toFixed(1) + '%';
}
/* a render stopped by hand: its box and bar go in the click's own frame, before the bench is drawn without it */
function barsDown() { answerFirst(); previewShow(); if (activity.box) activity.box.hidden = true; activity.since = 0; }
export function updateActivity() {
  sweepJobSaid(true); sweepRowsSay(); previewShow(); heavyLook();
  barShow(activity, activityNow());
  // (the Custom accuracy window, open over the bench: what the bar says, as the bar comes and goes)
  const acc = document.getElementById('accBusy'), bar = activity.box && !activity.box.hidden ? activity.text.textContent.trim() : '', said = bar && heavySaid() ? bar + ' (' + heavySaid() + ')' : bar;
  if (acc && acc.textContent !== said) acc.textContent = said;
  barShow(scatBar, scatSaid());
  placeBars();
}
/* The bars' dock (style.css .rt-actdock): at the bottom right of the bench, above its tab strip, clear of the parts rail
   at the top. Whatever else sits at the bottom of the bench across its width (the minimap, the 3D view's key, the
   drawing hint, the measuring bar, a note, an embed's bar) puts it above them; it is never higher than just under the
   rail, and never wider than the bench. */
const DOCK_AVOID = '.rt-lightswitch, .rt-viewswitch, .rt-viewswitch .said, .rt-minimap, .rt-v3dkey, .rt-drawhint, .rt-measurebar, .rt-welcome, .rt-embedbar';
export function actDock() {
  const stage = document.getElementById('stage');
  let d = stage.querySelector(':scope > .rt-actdock');
  if (!d) { d = h('div', { class: 'rt-actdock' }); stage.append(d); }
  return d;
}
export function placeBars() {
  const stage = document.getElementById('stage'), d = stage && stage.querySelector(':scope > .rt-actdock');
  if (!d || ![...d.children].some(c => !c.hidden)) return;
  const S = stage.getBoundingClientRect(), base = 2.6 * 16, gap = 6;
  d.style.bottom = base + 'px'; d.style.right = '';
  const D = d.getBoundingClientRect(), over = [];
  let bottom = base;
  for (const o of stage.querySelectorAll(DOCK_AVOID)) {
    if (o.hidden || !o.offsetParent || getComputedStyle(o).display === 'none' || getComputedStyle(o).visibility === 'hidden') continue;
    const r = o.getBoundingClientRect();
    if (!r.width || !r.height || r.top >= S.bottom) continue;
    over.push(r);
    if (r.right <= D.left || r.left >= D.right) continue;
    bottom = Math.max(bottom, S.bottom - r.top + gap);
  }
  // (on a phone the panel is a sheet over the bottom of the bench: above it)
  for (const sheet of document.querySelectorAll('.rt-panel')) if (!sheet.hidden && sheet.offsetParent && getComputedStyle(sheet).position === 'absolute') { const r = sheet.getBoundingClientRect(); if (r.height && r.top < S.bottom && r.left < D.right && r.right > D.left) bottom = Math.max(bottom, S.bottom - r.top + gap); }
  // (no higher than just under the rail and what the top overlays need: on a short bench it stays at its base)
  const top = parseFloat(getComputedStyle(stage).getPropertyValue('--rt-top')) || 0;
  // (nor over the preview's box at the top: on a short bench it stands at its base, beside what is in its way there)
  const box = stage.querySelector(':scope > .rt-previewbox:not([hidden])'), B = box && box.getBoundingClientRect();
  const under = B && B.right > D.left && B.left < D.right ? Math.max(top, B.bottom - S.top) : top;
  if (S.height - bottom - D.height < under + gap) {
    bottom = base;
    const left = Math.min(...over.filter(r => r.right > D.left && r.left < D.right).map(r => r.left)) - gap - D.width;
    if (isFinite(left) && left > S.left + gap && !over.some(r => r.right > left && r.left < left + D.width)) d.style.right = S.right - left - D.width + 'px';
  }
  d.style.bottom = bottom + 'px';
}
/* (the tests) the two bars drawn now, as they stand: shown, pulsing, what they say */
export function activityBars() {
  activity.now = scatBar.now = true; updateActivity();
  return [activity, scatBar].map(B => ({ shown: !!B.box && !B.box.hidden, busy: !!B.track && B.track.classList.contains('rt-busy'), text: B.label ? B.label.textContent : '' }));
}
function barShow(B, a) {
  const now = performance.now();
  if (!a) {
    B.since = 0;
    // once up, it stays long enough to read rather than flashing
    if (B.box && !B.box.hidden && now - B.shown > 400) B.box.hidden = true;
    // (its pulse stops the moment the work does: a bar left up a moment is plainly finished)
    if (B.track) B.track.classList.remove('rt-busy');
    return;
  }
  if (!B.since) B.since = now;
  if (now - B.since < 250 && !B.now) return;
  B.now = false;
  if (!B.box) {
    B.label = h('span');
    B.pct = h('span', { class: 'rt-act-pct' });
    B.text = h('span', { class: 'rt-act-text' }, B.label, ' ', B.pct);
    B.bar = h('i');
    B.track = h('div', { class: 'rt-act-bar' }, B.bar);
    B.box = h('div', { class: 'rt-activity' + B.cls, role: 'status', 'aria-live': 'polite' }, B.text, B.track);
    // (in the bars' own dock, the bench's first, the scattering's under it)
    if (B === activity) actDock().prepend(B.box); else actDock().append(B.box);
  }
  if (B.box.hidden) B.shown = now;
  B.box.hidden = false;
  if (B.label.textContent !== a.text) B.label.textContent = a.text;
  const pct = a.frac === null ? '' : Math.round(100 * clamp(a.frac, 0, 1)) + '%';
  if (B.pct.textContent !== pct) B.pct.textContent = pct;
  B.box.classList.toggle('indeterminate', a.frac === null);
  // a pulse runs along it while the work goes on (style.css .rt-busy): it has not stopped, however slowly it fills
  B.track.classList.add('rt-busy'); B.track.classList.toggle('rt-indet', a.frac === null);
  B.bar.style.width = a.frac === null ? '' : (100 * clamp(a.frac, 0, 1)).toFixed(1) + '%';
}

