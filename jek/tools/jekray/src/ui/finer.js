import { TEST_MODE } from '../../../shared/core/runtime.js';
import { CLOCK_ID } from '../state/clock.js';
import { project, selectedId } from '../state/project.js';
import { getEl } from '../state/elements.js';
import { MODS } from '../core/modulators.js';
import { loadGen } from '../engines/trace.js';
import { CCD_STEPS, ccdTake } from '../engines/ccd.js';
import { lightMs } from '../engines/screen-stats.js';
import { stepBytes, stepKeyOf, stepStore } from '../engines/sweep-store.js';
import { fieldCardArg } from './field-card.js';
import { closeupOnShow } from './closeup.js';
import { recHolds } from '../io/video.js';
import { figIds, fwProject, midDrag } from '../page/workers.js';
import { diffFns } from '../engines/diffraction.js';
import { leftText, TRACE_SHARE_MS, fieldFrames, fieldReadouts, keepFrame, loopFor, poolClock, stepsOnce, sweepCoarseToFine, sweepJob, sweepVol, swAsk, swPool, swRelease, traceAhead } from './sweeps.js';

/* ---------- The steps between, worked out as a cycle plays ----------
   A cycle with the diffracted field on show plays on FIELD_FRAMES steps, so that it is there soon: over eight seconds that is
   three pictures a second, however quick the computer. Once all of them are in, the steps half way between them are worked out
   on the render workers while it plays, each as any other step is (the same trace, the same grid), and when the last is in the
   cycle plays on twice as many; and so again, until it shows FINER_RATE steps a second or more. It is a sweep's rendered cycle
   (ui/optimise.js tick) or the drives' own (ui/drives.js driveFieldStep), whichever plays: base, whatever stands for it,
   another once its steps are others. Half of the workers, so that the page keeps its share of the computer.
   Not begun where the cycle twice as fine would take more than FINER_SHARE of the memory the steps may, nor for a sweep given
   its own Steps, nor beside light that is worked out elsewhere (a module's, a particle's, the close-up's). What is under way
   is let go as the play stops or the bench is changed: what came in by then is found again. */
const FINER_RATE = 20, FINER_SHARE = 0.5, FINER_MAX = 192;
/* (room: the memory a drives' cycle's 3D volumes may take, bytes, once it is on finer steps: they are no render's, and the most kept of
   a still bench's is less than a finer cycle of them: each let go before it came round was worked out again at every turn. 0: the usual) */
export const FINER = { run: null, off: false, no: null, done: 0, edits: 0, room: 0 };
/* what came of each step between, by its values: { bench: its field's key, screens }. (Only where to look: the worker traces the step
   and takes what is kept for its own only if the light has that very key) */
let had = { gen: -1, at: new Map() };
export const finerStop = () => { FINER.run = null; };
const keptWhole = (name, k) => { const f = fieldFrames[name].get(k); return !!f && !f.preview; };
const stillHere = q => !!q && (!q.bench || keptWhole('bench', q.bench) && sweepVol.has(q.bench)) && q.screens.every(([, k]) => k === null || keptWhole('screens', k));
/* Asked at each turn of what plays: base; n steps over P seconds of the clock (rate a second of ours: n / P); setsAt(i, n) the
   values of step i of n; live() whether base is still what plays; ready() called as the run begins, take(n) once every step of
   the finer cycle is in */
export function finerAsk({ base, n, P, setsAt, live, ready, take }) {
  if (FINER.run) { if (FINER.run.base !== base) finerStop(); return; }
  if (FINER.off || TEST_MODE || FINER.no === base || !(n / P < FINER_RATE) || 2 * n > FINER_MAX || sweepJob || midDrag() || recHolds()) return;
  if (MODS.packs.size || closeupOnShow() || project.elements.some(e => e.type === 'particle' && e.scatLight !== false) || 2 * stepBytes() > FINER_SHARE * stepStore.budget) { FINER.no = base; return; }
  const pool = swPool();
  if (!pool) { FINER.no = base; return; }
  const m = 2 * n, run = FINER.run = { base, n: m, i: 0, of: 0, clock: null, left: () => 0 }, on = () => FINER.run === run && live() && !sweepJob && !recHolds();
  const proj = fwProject(), ids = fieldReadouts().map(e => e.id), lanes = pool.slice(0, Math.max(1, Math.floor(pool.length / 2)));
  if (had.gen !== loadGen || had.at.size > 2000) had = { gen: loadGen, at: new Map() };
  if (ready) ready(m);
  const name = i => JSON.stringify(setsAt(i, m)), there = new Set(Array.from({ length: n }, (_, i) => name(2 * i)));
  const order = stepsOnce(sweepCoarseToFine(m).filter(i => i % 2), name).once.filter(i => !there.has(name(i)));
  let next = 0, volsIn = 0; const vols = [], trace = lightMs() > TRACE_SHARE_MS;
  run.of = order.length; run.clock = poolClock(lanes.length); run.left = () => run.clock.left(order.length - next);
  const one = async W => {
    while (on() && next < order.length) {
      const i = order[next++], sets = setsAt(i, m), q = had.at.get(name(i)), have = stillHere(q) ? q : null, step = sets.some(s => s[0] !== CLOCK_ID) ? stepKeyOf(sets) : null;
      run.clock.step(W);
      const ask = force => swAsk(W, proj, { sets, ids, traps: [], vol: sweepVol.box(), trace: trace && !force, figs: figIds(), coarse: 0, card: fieldCardArg(), have: force ? null : have, force, loop: loopFor(sets) });
      let o = await ask(false);
      if (FINER.run !== run) return;
      if (o.trace) traceAhead(o.trace, step || undefined);
      if (o.had) run.clock.skip(W);
      // (a field the worker says it has sent before, and the page has let go: in full)
      if (o.bench && o.bench.same && !(keptWhole('bench', o.bench.key) && sweepVol.has(o.bench.key)) || o.screens.some(S => S && S.same && !keptWhole('screens', S.key))) { o = await ask(true); if (FINER.run !== run) return; }
      const at = step === null ? undefined : step;
      if (o.bench && !o.bench.same && !keptWhole('bench', o.bench.key)) keepFrame(fieldFrames.bench, o.bench.key, { packed: o.bench.R }, at);
      // (their volumes put by until all are in: the 3D view's one scale is taken over those there are)
      if (o.vol) volsIn += sweepVol.bytes(o.vol.V);
      if (o.vol) vols.push(() => sweepVol.keep(o.vol.key, o.vol.tab, o.vol.bb, o.vol.V, at));
      for (const S of o.screens) if (S && !S.same && S.D && !keptWhole('screens', S.key)) keepFrame(fieldFrames.screens, S.key, diffFns(S.D), at);
      had.at.set(name(i), { bench: o.bench ? o.bench.key : null, screens: ids.map((id, k) => [id, o.screens[k] ? o.screens[k].key : null]) });
      run.i++;
      // (more than was thought: what is there stays as it is, and no more is asked for)
      if (stepBytes() + volsIn > FINER_SHARE * stepStore.budget * 1.2) { FINER.no = base; finerStop(); return; }
    }
    run.clock.step(W, performance.now(), false);
  };
  Promise.all(lanes.map(one)).then(() => {
    const whole = on() && run.i >= run.of;
    if (FINER.run === run) FINER.run = null;
    if (!sweepJob) swRelease();
    if (!whole) return;
    if (setsAt(1, m).every(s => s[0] === CLOCK_ID)) FINER.room = 1.2 * FINER_SHARE * stepStore.budget;
    for (const v of vols) v();
    FINER.done++; take(m);
  }, err => {
    if (FINER.run === run) FINER.run = null;
    // (the workers stopped on purpose, for another render: looked at again; failed, let be: the cycle plays as it is)
    if (!(err && err.stopped)) { FINER.no = base; console.warn('JEKray, the steps between:', err && err.message); }
  });
}
/* A camera's or a wavefront sensor's readings at every step of a cycle that plays, where its panel is open and a step has none
   (engines/ccd.js): worked out in turn on the render workers, coarse to fine, and kept. Asked for only as each step came round,
   a step was answered after it had gone by, and a cycle of fifty took minutes to have them all, with no saying how long.
   As finerAsk's arguments; after it, so that the steps are the ones the cycle stays on */
export const AHEAD = { run: null, no: null, done: 0 };
export function readsAhead({ base, n, P, setsAt, live }) {
  const id = CCD_STEPS.id;
  if (AHEAD.run) { if (AHEAD.run.base !== base) { AHEAD.run = null; CCD_STEPS.ahead = null; } return; }
  if (id === null || FINER.run || TEST_MODE || sweepJob || midDrag() || recHolds() || MODS.packs.size) return;
  CCD_STEPS.id = null;
  const el = getEl(id), what = el && base.n + '|' + ccdReads(el);
  if (!el || AHEAD.no && AHEAD.no.base === base && AHEAD.no.what === what) return;
  const pool = swPool();
  if (!pool) return;
  const gen = loadGen, run = AHEAD.run = { base, i: 0, of: 0, clock: null, left: () => 0, name: el.name };
  const on = () => AHEAD.run === run && live() && !sweepJob && !recHolds() && loadGen === gen && getEl(id) === el && selectedId === id && ccdReads(el) === what.slice(what.indexOf('|') + 1);
  const proj = fwProject(), lanes = pool, order = stepsOnce(sweepCoarseToFine(n), i => JSON.stringify(setsAt(i, n))).once;
  let next = 0;
  CCD_STEPS.ahead = id;
  run.of = order.length; run.clock = poolClock(lanes.length); run.left = () => run.clock.left(order.length - next);
  const one = async W => {
    while (on() && next < order.length) {
      const sets = setsAt(order[next++], n), step = sets.some(s => s[0] !== CLOCK_ID) ? stepKeyOf(sets) : undefined;
      run.clock.step(W);
      const o = await swAsk(W, proj, { sets, id, loop: loopFor(sets) }, 'stepccd');
      if (!on()) return;
      if (o) ccdTake(o, step);
      run.i++;
    }
    run.clock.step(W, performance.now(), false);
  };
  const over = whole => {
    if (AHEAD.run === run) { AHEAD.run = null; CCD_STEPS.ahead = null; }
    if (whole) { AHEAD.no = { base, what }; AHEAD.done++; }
    if (!sweepJob) swRelease();
  };
  Promise.all(lanes.map(one)).then(() => over(on() && run.i >= run.of), err => { over(!(err && err.stopped)); if (!(err && err.stopped)) console.warn('JEKray, a sensor\u2019s readings:', err && err.message); });
}
// (what a sensor makes of its light, not where it is: that may be what is swept)
const ccdReads = el => JSON.stringify([el.id, el.nx, el.ny, el.pitch, el.pixH, el.fill, el.line, el.bayer, el.exposure, el.gain, el.bits, el.well, el.read, el.dark, el.noise, el.seed, el.arr]);
/* the bar's words for them, or null */
export function readsSaid() {
  const R = AHEAD.run;
  if (!R) return null;
  const t = leftText(R.left());
  return { text: 'Playing; working out what ' + R.name + ' reads at each step: ' + Math.min(R.of, R.i + 1) + ' of ' + R.of + (t ? ', ' + t : ''), frac: R.i / R.of };
}
/* the bar's words for it, or null */
export function finerSaid() {
  const R = FINER.run;
  if (!R || !R.of) return null;
  const t = leftText(R.left());
  return { text: 'Playing; working out the steps between, for a smoother cycle: ' + Math.min(R.of, R.i + 1) + ' of ' + R.of + (t ? ', ' + t : ''), frac: R.i / R.of };
}
