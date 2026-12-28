import { TEST_MODE } from '../../../shared/core/runtime.js';
import { fmtLen } from '../core/format.js';
import { MODS } from '../core/modulators.js';
import { GLASS, glassInfo, outOfRange } from '../core/glass.js';
import { rangeWords } from '../../../shared/core/glass-cat.js';
import { METAL_NAMES } from '../../../shared/core/metals.js';
import { particleOf } from '../core/traps.js';
import { deg } from '../core/maths.js';
import { V, project, selectedId } from '../state/project.js';
import { getEl } from '../state/elements.js';
import { modDelta } from '../engines/mods.js';
import { cavExperimental } from '../engines/scatter-cavity.js';
import {
  SCAT_NHARD, SCAT_NMAX, particleTrapNow, scatCache, scatFind, scatKeep, scatStore, scatterNow, scatterPrep,
  scatKept, scatterRun, setScatMode, trapKeep, trapKeyOf, trapKept
} from '../engines/scatter.js';
import { popRun } from '../engines/beam-tree.js';
import { lastTrace, loadGen, offerTrace } from '../engines/trace.js';
import { lightMs, trapReport } from '../engines/screen-stats.js';
import { DPR, H, W, benchLight, ctx, getCss, glowA, glowOp, inkA, lightLayer, requestRender, sx, sy } from './render.js';
import { SCAT_SCALES, scatDbOf, scatFieldLevel, scatPlaneAt, scatReach } from '../engines/scatter-field.js';
import { bindSync, helpLine, panel, param, pins, selectField, syncPanel, vs } from './panel.js';
import { h } from '../../../shared/ui/dom.js';
import { axisFont, drawAxes, magma, plotArea, plotCsv, plotSaveRow, scatRamp } from './plots.js';
import { WORKERS_OK, figIds, fwProject, midDrag, newAppWorker } from '../page/workers.js';
import { TRACE_SHARE_MS, leftText, poolClock, traceAhead } from './sweeps.js';
import { stepClaim, stepKeyOf, stepStore } from '../engines/sweep-store.js';
import { changed } from './actions.js';
import { checkpoint } from './tabs.js';

/* ---------- A particle's scattered field on the 2D bench ----------
   The estimate engines/scatter-field.js makes (a particle with scatField on: lastTrace.scat.fans[].field), drawn as the
   diffracted field is, as bright as the irradiance is on its own log scale and added to what is under it, but in its
   own cool ramp (scatRamp), not the light's colour, so it is told from the beam where they overlap. An image in the bench's own millimetres over what of the field's square is in view (and a quarter of a view
   more each way), at about two of the screen's pixels to its own, kept while the view stays inside it at about that scale:
   a pan or a zoom draws the same image moved. A particle without it costs nothing here. */
const SF_IMG = new WeakMap();
/* A fan's light past the parts in the bench plane (its field's `through`, engines/scatter-field.js scatThrough): the strips
   between neighbouring rays of each cone's two spokes nearest the plane (ring by ring out from the axis on either side,
   and across the axis between the two first rings), a quad for each step along them, its irradiance the four corners'
   mean; and the box (mm) the field and they cover. Kept with the fan. */
const SF_STRIPS = new WeakMap();
function scatStrips(F) {
  let T = SF_STRIPS.get(F);
  if (T) return T;
  const P = F.pos, bb = [P[0], P[1], P[0], P[1]], quads = [];
  for (const c of F.through || []) {
    const half = c.nP / 2, side = j => c.rays.filter(r => r.sj === j).sort((a, b) => a.ri - b.ri);
    const line = side(half).reverse().concat(side(0));
    for (let i = 0; i + 1 < line.length; i++) {
      const A = line[i].s, B = line[i + 1].s, n = Math.min(A.length, B.length) / 5;
      if (Math.abs(line[i].ri - line[i + 1].ri) > 1) continue;
      for (let m = 0; m + 1 < n; m++) {
        const a = 5 * m, b = 5 * (m + 1);
        if (Math.hypot(A[b] - A[a], A[b + 1] - A[a + 1]) === 0 && Math.hypot(B[b] - B[a], B[b + 1] - B[a + 1]) === 0) continue;
        quads.push([A[a], A[a + 1], A[b], A[b + 1], B[b], B[b + 1], B[a], B[a + 1], 0.25 * (A[a + 3] + A[b + 3] + B[a + 3] + B[b + 3])]);
      }
    }
    for (const r of c.rays) for (let o = 0; o < r.s.length; o += 5) { bb[0] = Math.min(bb[0], r.s[o]); bb[1] = Math.min(bb[1], r.s[o + 1]); bb[2] = Math.max(bb[2], r.s[o]); bb[3] = Math.max(bb[3], r.s[o + 1]); }
  }
  T = { quads, bb };
  SF_STRIPS.set(F, T);
  return T;
}                   // a field -> { key, x0, y0, x1, y1, mmpp, cv }
export function drawScatField() {
  const SC = lastTrace.scat;
  if (!SC || !SC.fans) return;
  for (const F of SC.fans) {
    const G = F.field;
    if (!G || F.bench !== project.tab || !(G.top > 0)) continue;
    const db = scatDbOf((getEl(F.part) || {}).scatScale), Rd = scatReach(G, db), v = V(), k = v.scale, P = F.pos, hw = W / 2 / k, hh = H / 2 / k, T = scatStrips(F);
    const E = [Math.min(T.bb[0], P[0] - Rd), Math.min(T.bb[1], P[1] - Rd), Math.max(T.bb[2], P[0] + Rd), Math.max(T.bb[3], P[1] + Rd)];
    // in view: the field's square (and where its light goes on past the parts) cut to the view
    const vx0 = Math.max(E[0], v.cx - hw), vx1 = Math.min(E[2], v.cx + hw), vy0 = Math.max(E[1], v.cy - hh), vy1 = Math.min(E[3], v.cy + hh);
    if (!(vx1 > vx0 && vy1 > vy0)) continue;
    const want = 2 / (k * DPR), key = lightLayer + '|' + db;
    let C = SF_IMG.get(G);
    if (!C || C.key !== key || C.want > 1.5 * want || C.want < want / 1.5 || C.x0 > vx0 || C.x1 < vx1 || C.y0 > vy0 || C.y1 < vy1) {
      const x0 = Math.max(E[0], v.cx - 1.5 * hw), x1 = Math.min(E[2], v.cx + 1.5 * hw), y0 = Math.max(E[1], v.cy - 1.5 * hh), y1 = Math.min(E[3], v.cy + 1.5 * hh);
      // (at most about 250 thousand pixels: past that, coarser)
      const mmpp = Math.max(want, Math.sqrt((x1 - x0) * (y1 - y0) / 2.5e5)), nx = Math.max(1, Math.ceil((x1 - x0) / mmpp)), ny = Math.max(1, Math.ceil((y1 - y0) / mmpp));
      const cv = C && C.cv && C.cv.width === nx && C.cv.height === ny ? C.cv : document.createElement('canvas');
      cv.width = nx; cv.height = ny;
      const lut = new Uint8Array(768);
      for (let c = 0; c < 256; c++) lut.set(scatRamp(c / 255, lightLayer), 3 * c);
      // (read back as it is drawn: kept in memory, not on the GPU, so the read does not wait on it)
      const g = cv.getContext('2d', { willReadFrequently: true }), px = (x1 - x0) / nx, py = (y1 - y0) / ny;
      // past the parts: the strips between the cones' rays in the bench plane, each as bright as the light it carries, laid
      // down first as levels (grey, the brighter kept where two meet, each a little wider than it is so no seam shows)
      let lv = null;
      if (T.quads.length) {
        g.save();
        g.clearRect(0, 0, nx, ny);
        g.globalCompositeOperation = 'lighten';
        g.setTransform(1 / px, 0, 0, -1 / py, -x0 / px, y1 / py);
        g.lineWidth = 1.5 * px; g.lineJoin = 'round';
        for (const Q of T.quads) {
          const a = scatFieldLevel(G, Q[8], db);
          if (!(a > 0)) continue;
          const c = Math.max(1, Math.round(255 * a));
          g.fillStyle = g.strokeStyle = 'rgb(' + c + ',' + c + ',' + c + ')';
          g.beginPath(); g.moveTo(Q[0], Q[1]); g.lineTo(Q[2], Q[3]); g.lineTo(Q[4], Q[5]); g.lineTo(Q[6], Q[7]); g.closePath(); g.fill(); g.stroke();
        }
        g.restore();
        lv = g.getImageData(0, 0, nx, ny).data;
      }
      const img = g.createImageData(nx, ny), d = img.data;
      for (let j = 0; j < ny; j++) {
        const dy = y1 - (j + 0.5) * py - P[1];
        for (let i = 0; i < nx; i++) {
          const o = 4 * (j * nx + i);
          // the 1/r² picture, or where the light has gone on past a part, that (they meet where it enters the part)
          const a = Math.max(scatFieldLevel(G, scatPlaneAt(G, x0 + (i + 0.5) * px - P[0], dy, Rd), db), lv && lv[o + 3] ? lv[o] / 255 : 0);
          if (!(a > 0)) continue;
          const c = 3 * Math.round(255 * a);
          d[o] = lut[c]; d[o + 1] = lut[c + 1]; d[o + 2] = lut[c + 2]; d[o + 3] = Math.round(255 * glowA(0.95 * a));
        }
      }
      g.putImageData(img, 0, 0);
      C = { key, x0, y0, x1, y1, want, cv };      // (want: the scale it was made for, which a coarser image past its cap still is)
      SF_IMG.set(G, C);
    }
    ctx.save();
    ctx.globalCompositeOperation = glowOp();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(C.cv, sx(C.x0), sy(C.y1), (C.x1 - C.x0) * k, (C.y1 - C.y0) * k);
    ctx.restore();
  }
}

/* ---------- The Scattering tab ----------
   A screen's particle (the one its Trap tab holds) and the light it scatters: the settings,
   the run (in a worker of its own, so a dipole array's minutes hold nothing else up and can
   be stopped), the readouts and the pattern's plots. The physics is engines/scatter.js. */

/* The worker: this app again, asked for kind 'scatter' (worker/main.js), which sends its
   progress as it goes and the answer at the end. One run at a time; a run whose bench has
   moved on is let finish if it is nearly instant and stopped otherwise; Stop ends the worker. */
const SCW = { w: null, failed: false, job: null, queue: [], stopped: new Map(), seq: 0, timer: null, ahead: null, done: 0, letFinish: () => false, inSweep: () => false };
export const scatWork = SCW;
function scatWorker() {
  if (SCW.w) return SCW.w;
  if (SCW.failed || TEST_MODE || !WORKERS_OK) return null;
  try {
    const w = newAppWorker();
    w.onmessage = e => {
      const m = e.data, J = SCW.job;
      if (!J || J.id !== m.id) return;
      if (m.prog) { J.prog = m.prog; syncPanel(); return; }
      SCW.job = null; clearTimeout(J.kill);
      if (!m.ok) { console.warn('JEKray scattering worker:', m.err); scatFail(); if (J.reject) J.reject(new Error(m.err)); return; }
      const o = m.out || {};
      // (a Particle part's answer is what the bench's trace launches its scattered light from: kept, the bench is drawn again)
      // (a step solved ahead is kept for when the sweep gets there, not put on show)
      // (as its step's, in the sweeps' store; one for a run since replaced, J.gen, is no step's of this one: stepKeep sees to it)
      if (o.S && o.key) { if (J.proj) scatStore(o.key, o.S, J.gen === stepStore.gen ? stepKeyOf(J.sets) : null); else scatKeep(J.elId, o.key, o.S); SCW.done++; requestRender(); }
      // (on a bench slow to trace, the bench traced there with the answer: a sweep's step kept for when it plays (ui/sweeps.js),
      // the bench as it is now offered for its next trace, so the page need not trace it again for the answer)
      if (o.trace) { if (J.proj) traceAhead(o.trace, J.gen === stepStore.gen ? stepKeyOf(J.sets) : null); else if (o.S && o.key) offerTrace(o.trace.rest, o.trace.T, o.trace.ms, o.trace.V); }
      if (o.T !== undefined && o.key) { trapKeep(trapKeyOf(o.key), o.T); requestRender(); }
      if (J.resolve) J.resolve(o.cancelled ? null : o);
      syncPanel(); scatPump();
    };
    w.onerror = e => { e.preventDefault(); scatFail(); };
    SCW.w = w;
  } catch (err) { SCW.failed = true; return null; }
  return SCW.w;
}
// the worker cannot be relied on: the page does the work itself from here on
function scatFail() {
  SCW.failed = true;
  setScatMode('sync');
  if (SCW.w) SCW.w.terminate();
  const all = [SCW.job, ...SCW.queue].filter(Boolean);
  SCW.w = null; SCW.job = null; SCW.queue = [];
  for (const j of all) if (j.reject) j.reject(new Error('the scattering worker failed'));
  syncPanel();
}
/* The running job is out of date: the worker is asked to drop it (it hears between slices of its work, and keeps what it
   has worked out, the answers it combines included); one that has not answered within a few seconds (a long step that
   cannot be broken off) is stopped, and a fresh worker (a spare kept ready: page/workers.js) takes the next job. */
function scatCancel() {
  const J = SCW.job;
  if (!J || J.cancelling) return;
  J.cancelling = true;
  if (SCW.w) SCW.w.postMessage({ cancel: J.id });
  J.kill = setTimeout(() => { if (SCW.job === J) { scatKill(); scatPump(); } }, 3000);
}
function scatKill() {
  const J = SCW.job;
  if (SCW.w) SCW.w.terminate();
  SCW.w = null; SCW.job = null;
  if (J) { clearTimeout(J.kill); if (J.resolve) J.resolve(null); }
}
function scatPump() {
  if (SCW.job || !SCW.queue.length) return;
  // (a moment after the last change, so a value being typed or dragged starts one run, not ten)
  clearTimeout(SCW.timer);
  SCW.timer = setTimeout(() => {
    if (SCW.job || !SCW.queue.length) return;
    if (midDrag()) { scatPump(); return; }
    const q = SCW.queue.shift(), el = getEl(q.elId), w = el && scatWorker();
    // (one asked for live: still wanted only if the bench still asks for it)
    if (!w || (!q.proj && (!scatterPrep(el) || scatterPrep(el).key !== q.key))) { if (q.resolve) q.resolve(null); syncPanel(); scatPump(); return; }
    SCW.job = Object.assign(q, { id: ++SCW.seq, t0: performance.now(), prog: null });
    try { w.postMessage({ id: SCW.job.id, kind: q.kind, args: { id: q.elId, sets: q.sets || null, trap: false, trace: !!q.trace, figs: figIds(), cavx: cavExperimental() }, proj: q.proj || fwProject(), mods: modDelta(w) }); } catch (err) { console.warn('JEKray scattering worker:', err); scatFail(); return; }
    syncPanel();
  }, SCW.queue[0].proj ? 0 : 120);
}
/* ask for a job (kind 'scatter' or 'trap') for a particle as the bench now is: one waiting for the same part and kind
   is replaced, and one running for a state the bench has left is dropped */
function scatWant(el, key, kind) {
  SCW.queue = SCW.queue.filter(q => q.proj || q.elId !== el.id || q.kind !== kind);
  const live = { kind, elId: el.id, key, trace: kind === 'scatter' && lightMs() > TRACE_SHARE_MS };
  // (live work goes before a sweep's steps solved ahead)
  const at = SCW.queue.findIndex(q => q.proj);
  if (at < 0) SCW.queue.push(live); else SCW.queue.splice(at, 0, live);
  const J = SCW.job;
  // (while sweeps play, one running is let finish: its answer is kept for when the sweep comes back to it, where one
  // stopped at each step would never be done)
  if (J && !J.proj && J.elId === el.id && J.kind === kind && J.key !== key && !SCW.letFinish()) scatCancel();
  scatPump();
}
/* A sweep's step solved ahead: the bench as it is (proj) with the step's values set (sets: [id, path, value]); resolves
   with { key, S }, or null when it was dropped */
export function scatterAhead(elId, proj, sets, trace, kind = 'scatter') {
  if (TEST_MODE || SCW.failed || !WORKERS_OK || !scatWorker()) return null;
  return new Promise((resolve, reject) => { SCW.queue.push({ kind, elId, key: null, proj, sets, trace, gen: stepStore.gen, resolve, reject }); scatPump(); });
}
/* a study's step (core/study.js): the bench as it is now, solved on the worker and kept by its key, ahead of what the
   page asks for (it is waited for) */
export function scatterAsk(el) {
  if (TEST_MODE || SCW.failed || !WORKERS_OK || !scatWorker()) return null;
  return new Promise((resolve, reject) => { SCW.queue.unshift({ kind: 'scatter', elId: el.id, key: null, proj: fwProject(), sets: null, gen: -1, resolve, reject }); scatPump(); }).then(o => (o && o.S ? true : undefined));
}
/* What the steps solved ahead came to: for the bench as it was sent, its swept settings aside (said), the key of each step's
   answer and of its trap. The sweep played again after a pause finds the ones still kept by them, where it asked the worker
   for every step of the cycle once more, the scattered light and the trap off the bench meanwhile */
const SOLVED = { said: '', at: new Map() };
export function solvedFor(list, proj) {
  const d = JSON.parse(proj);
  delete d.clock;                                    // (each step has its own time, in its sets)
  for (const [el, path] of list) {
    const keys = path.split('.'), last = keys.pop(), o = keys.reduce((q, k) => (q ? q[k] : q), (d.elements || []).find(e => e.id === el.id));
    if (o) o[last] = null;
  }
  const said = JSON.stringify([d, loadGen, MODS.rev, cavExperimental()]);
  if (SOLVED.said !== said) { SOLVED.said = said; SOLVED.at.clear(); }
}
const solvedName = (kind, elId, sets) => kind + '|' + elId + '|' + JSON.stringify(sets);
/* a step's answer (or its trap) kept from before, taken as this run's: true where there is one */
function solvedHere(kind, elId, sets) {
  const key = SOLVED.at.get(solvedName(kind, elId, sets));
  if (key === undefined) return false;
  if (kind === 'trap') return trapKept.has(trapKeyOf(key));
  if (!scatKept.has(key)) return false;
  stepClaim('scat', key, stepKeyOf(sets));
  return true;
}
/* a step solved ahead, unless it is kept: false when it was dropped (ask: what solves it, the tests' own) */
export async function solveStep(kind, elId, proj, sets, trace, ask = scatterAhead) {
  if (solvedHere(kind, elId, sets)) return true;
  const said = SOLVED.said, o = await ask(elId, proj, sets, trace, kind);
  if (o && o.key && SOLVED.said === said) SOLVED.at.set(solvedName(kind, elId, sets), o.key);
  return !!o;
}
/* A sweep's steps solved ahead for every Particle part whose light is on, one after another on the scattering worker
   (beside the field's workers), each answer kept by its key (engines/scatter.js scatKept) so that each step, played,
   finds its own. valueAt(el, path, i) the step's value, as the sweep will set it; live() false once the sweep is gone;
   wanted(i), if given, false for a step the render will not keep (ui/sweeps.js renderStride).
   Its progress is SCW.ahead, which the activity bar reads. On the page alone (no workers, the tests) the steps are
   solved where the field's own render does them (particlesAheadNow). */
export async function particlesAhead(list, n, valueAt, live, wanted) {
  SCW.sweep = { list, n, valueAt, live, wanted, traps: new Map() };
  const parts = project.elements.filter(e => e.type === 'particle' && e.scatLight !== false && scatterPrep(e));
  if (!parts.length || TEST_MODE || SCW.failed || !WORKERS_OK || !scatWorker()) return;
  scatterAheadStop();
  const run = SCW.ahead = { i: 0, n, done: 0, of: n * parts.length, t0: performance.now(), names: parts.map(e => e.name), clock: poolClock(1) };
  // (on a bench slow to trace, each step's trace comes back with its answer, the last particle's of the step, so that the
  // page need not trace the step when it plays: TRACE_SHARE_MS in ui/sweeps.js)
  const proj = fwProject(), slow = lightMs() > TRACE_SHARE_MS;
  solvedFor(list, proj);
  try {
    // (a step the render does not keep is put by, not solved and not counted in what is left, and looked at again after
    // the rest: the render may take it up after all, once it knows what each step takes: ui/sweeps.js stepDone)
    const todo = Array.from({ length: n }, (_, i) => i), put = [];
    for (let q = 0; q < todo.length || put.length; q++) {
      if (q >= todo.length) {
        const again = put.filter(j => !wanted || wanted(j));
        if (!again.length) break;
        for (const j of again) { put.splice(put.indexOf(j), 1); todo.push(j); run.of += parts.length; }
      }
      const i = todo[q];
      if (wanted && !wanted(i)) { put.push(i); run.of -= parts.length; continue; }
      for (const [k, el] of parts.entries()) {
        if (SCW.ahead !== run || !live()) { if (SCW.ahead === run) SCW.ahead = null; return; }
        run.i = i; run.clock.step(0);
        await solveStep('scatter', el.id, proj, list.map(([e, p]) => [e.id, p, valueAt(e, p, i)]), slow && k === parts.length - 1);
        if (SCW.ahead !== run) return;
        run.done++;
        syncPanel();
      }
    }
  } catch (err) { /* the worker failed: the steps are worked out live */ }
  if (SCW.ahead === run) SCW.ahead = null;
  // (every step's answer in: the scattered light, held meanwhile, is added to the playing sweep now)
  requestRender(); syncPanel();
}
/* whether a particle's trap is read now, of the sweep W, and that sweep is still the one going */
const trapWanted = (el, W) => SCW.sweep === W && W.live() && SCW.inSweep() && vs(el).screenTab === 'trap' && (el.id === selectedId || pins.includes(el.id)) && getEl(el.id) === el;
/* The trap of a Particle part whose Trap tab is read while sweeps play, solved for every step of the sweep once the
   scattering is, as particlesAhead does it: its figures come when all are in, where a trap asked for at each step came
   and went with it. Left (another tab, a pause) part way, it goes on from there when it is read again. */
async function trapsAhead(el, W, run) {
  const on = () => trapWanted(el, W);
  run.going = true;
  const proj = fwProject();
  solvedFor(W.list, proj);
  try {
    while (on() && (scatAheadOn() || run.i < W.n)) {
      if (scatAheadOn()) { await new Promise(r => setTimeout(r, 100)); continue; }
      const i = run.i;
      if (!W.wanted || W.wanted(i)) { run.solving = true; if (!await solveStep('trap', el.id, proj, W.list.map(([e, p]) => [e.id, p, W.valueAt(e, p, i)]), false)) break; }
      run.i++;
    }
  } catch (err) { /* the worker failed: worked out on the page */ }
  run.going = run.solving = false;
  syncPanel();
}
/* a particle's trap while sweeps play, or their steps are worked out before they play, as
   particleTrapLater gives it */
const TRAP_SWEEP = 'Being worked out for every step of the sweep: shown once all of them are';
function trapInSweep(el) {
  const J = scatterPrep(el), W = SCW.sweep;
  if (!J) return { T: null, busy: false, none: true };
  // (sweeps at unlike rates come to no set of steps: a trap at each would never be the one on show)
  if (!W) return { T: null, busy: false, says: 'The trap is worked out when the sweep is paused.' };
  if (scatAheadOn() && SCW.ahead.names.includes(el.name)) { trapRun(el, W); return { T: null, busy: true, says: TRAP_SWEEP }; }
  const c = scatFind(el.id, J.key, true), S = c && c.S, own = S && S.error ? { error: S.error === 'no beam' ? 'no focused beam' : S.error } : S && S.trapRaw;
  if (own) return { T: own.error ? { error: own.error } : trapReport(el, own), busy: false };
  if (trapRun(el, W).i < W.n) return { T: null, busy: true, says: TRAP_SWEEP };
  const T = trapKept.get(trapKeyOf(J.key));
  // (a step the sweep does not keep has none: asked for as it goes by, it would be dropped at the next)
  return T ? { T: T.error ? { error: T.error } : trapReport(el, T), busy: false } : { T: null, busy: false, says: 'This step\u2019s trap is worked out when the sweep is paused.' };
}
export function trapRun(el, W) {
  let r = W.traps.get(el.id);
  if (!r) W.traps.set(el.id, r = { i: 0, going: false, solving: false });
  // (a particle put where the trap holds it has its trap in its scattering's answers, unless its light is not sent: none are solved)
  // (and none is begun where it would stop at once, the sweep not yet playing or gone: it ends by drawing the panel again,
  // whose Trap tab asks for it again, without end)
  if (!r.going && r.i < W.n && trapWanted(el, W) && (el.scatAt !== 'trap' || el.scatLight === false)) trapsAhead(el, W, r);
  return r;
}
/* the same on the page, for one step as the bench now stands (the render on the page sets each step's values) */
export function particlesAheadNow(i, n) {
  const parts = project.elements.filter(el => el.type === 'particle' && el.scatLight !== false && scatterPrep(el));
  if (!parts.length) return;
  SCW.ahead = { i, n, done: i, of: n, t0: performance.now(), names: parts.map(e => e.name), page: true };
  for (const el of parts) {
    const J = scatterPrep(el);
    if (scatFind(el.id, J.key, true)) continue;
    scatKeep(el.id, J.key, scatterRun(el, popRun(lastTrace.beams, J.srcs, { keep: J.keep, bare: true }), { trap: false }), true);
  }
}
/* the steps on the page are done (or stopped) */
export function particlesAheadDone() { if (SCW.ahead && SCW.ahead.page) SCW.ahead = null; }
/* What the scattering is doing, for the activity bar's own line (ui/sweeps.js): a sweep's steps solved ahead, or the
   particle's solve on show; null when nothing is (or for less than a moment) */
export function scatActivity() {
  const A = SCW.ahead, J = SCW.job, now = performance.now();
  const stage = P => !P ? '' : P.stage === 'dipoles' ? (P.combined ? 'combined from earlier answers' : 'dipole array, ' + P.N + ' dipoles, iteration ' + P.iter) : P.stage === 'pattern' ? 'the pattern' : P.stage === 'sphere' ? 'Mie' : 'the light at the particle';
  // a solve's progress in its run: its stage, and a dipole solve's residual on its way down to the tolerance (on a log scale)
  const frac = P => !P ? 0 : P.stage === 'light' ? 0.05 : P.stage === 'dipoles' ? 0.1 + 0.75 * (P.combined ? 1 : Math.min(1, Math.max(0, Math.log(Math.max(P.resid, 1e-300)) / Math.log(P.tol || 1e-5)))) : P.stage === 'sphere' ? 0.5 : P.stage === 'pattern' ? 0.9 : 0;
  if (A) {
    const part = J && J.proj ? frac(J.prog) : 0;
    return { text: 'Scattering' + (A.names.length === 1 ? ' by ' + A.names[0] : '') + ' for the sweep: step ' + (Math.min(A.n, A.i + 1)) + ' of ' + A.n + (J && J.proj && J.prog ? ', ' + stage(J.prog) : '') + (scatWork.letFinish() ? '; added once every step is solved' : ''), frac: (A.done + part) / A.of };
  }
  const TR = SCW.sweep && [...SCW.sweep.traps].find(([, r]) => r.solving);
  if (TR && getEl(TR[0])) return { text: 'The trap that holds ' + getEl(TR[0]).name + ' for the sweep: step ' + (TR[1].i + 1) + ' of ' + SCW.sweep.n, frac: TR[1].i / SCW.sweep.n };
  if (J && now - J.t0 > 250) {
    const el = getEl(J.elId), who = el ? el.name : 'the particle';
    if (J.kind === 'trap') return { text: 'Finding the trap that holds ' + who, frac: null };
    return { text: 'Scattering by ' + who + (J.prog ? ': ' + stage(J.prog) : '') + (J.cancelling ? ' (stopping: the bench has moved on)' : ''), frac: frac(J.prog) };
  }
  return null;
}
/* the same with the time left, once a step has told how long they take */
export function scatSaid() {
  const s = scatActivity(), A = s && scatAheadEta(), left = A && A.done >= 1 ? leftText(A.left) : '';
  return s && left ? Object.assign({}, s, { text: s.text + ' (' + left + ')' }) : s;
}
/* The same for a particle's Trap tab, which waits for its scattering too (ui/panels.js): a line and a bar, up while the
   trap is worked out and none is on show. Past its first few seconds, how long it has been at it: a trap's solve has no
   steps to count */
export function trapProgress() {
  const line = h('span'), fill = h('i'), bar = h('div', { class: 'rt-pbar rt-busy', role: 'progressbar', 'aria-label': 'Trap progress', style: 'flex:1;min-width:4rem' }, fill);
  const box = h('div', { class: 'rt-traprun', style: 'display:flex;align-items:center;flex-wrap:wrap;gap:0.6rem;margin-top:0.6rem;font-size:0.8125rem;color:var(--jek-ink-soft)' }, line, bar);
  let since = null, tick = null;
  const show = busy => {
    clearTimeout(tick);
    box.style.display = busy ? 'flex' : 'none';
    if (!busy) { since = null; return; }
    since ??= performance.now();
    const A = scatSaid(), frac = A ? A.frac : null, s = Math.floor((performance.now() - since) / 1000);
    const text = (A ? A.text : 'Finding the trap') + (frac === null && s >= 3 ? ', ' + s + ' s so far' : '');
    if (line.textContent !== text) line.textContent = text;
    bar.classList.toggle('rt-indet', frac === null);
    fill.style.width = frac === null ? '' : (100 * Math.max(0, Math.min(1, frac))).toFixed(1) + '%';
    tick = setTimeout(() => { if (box.isConnected) show(true); }, 500);
  };
  show(false);
  return { box, show };
}
/* the steps solved ahead on the worker, for a sweep's estimate (ui/sweeps.js): seconds so far, steps done and in all; null when none are */
/* whether a sweep's steps are being solved ahead on the worker (not the page's own, the tests'): its scattered light is
   held meanwhile (ui/sweeps.js scatLayerHeld) */
export const scatAheadOn = () => !!(SCW.ahead && !SCW.ahead.page);
export function scatAheadEta() { const A = SCW.ahead; return A && !A.page ? { dt: (performance.now() - A.t0) / 1000, done: A.done, of: A.of, left: A.clock ? A.clock.left(A.of - A.done - 1) || 0 : 0 } : null; }
/* every step solved ahead dropped (the sweep stopped or rendered again) */
export function scatterAheadStop() {
  for (const q of SCW.queue) if (q.proj && q.resolve) q.resolve(null);
  SCW.queue = SCW.queue.filter(q => !q.proj);
  if (SCW.job && SCW.job.proj) scatCancel();
  SCW.ahead = null;
}
/* A screen's scattering: { S, busy, prog, stopped }. S is the last answer for this screen (stale
   while busy), null before the first; prog the run's progress. */
export function scatterLater(el) {
  const J = scatterPrep(el);
  if (!J) return { S: null, busy: false, none: true };
  const k = scatFind(el.id, J.key);
  if (k) { if (k.fresh) requestRender(); return { S: k.S, busy: false }; }
  const c = scatCache.get(el.id);
  if (TEST_MODE || SCW.failed || !WORKERS_OK) return { S: scatterNow(el, { trap: false }), busy: false };
  if (SCW.stopped.get(el.id) === J.key) return { S: c ? c.S : null, busy: false, stopped: true, stale: !!c };
  const job = SCW.job;
  if (job && job.elId === el.id && job.kind === 'scatter' && job.key === J.key && !job.cancelling) return { S: c ? c.S : null, busy: true, prog: job.prog, t0: job.t0, stale: !!c };
  // (a sweep's steps being solved ahead: this one comes with them; nothing is asked meanwhile)
  if (SCW.ahead && !SCW.ahead.page && SCW.ahead.names.includes(el.name)) return { S: c ? c.S : null, busy: true, prog: null, stale: !!c, ahead: true };
  if (!SCW.queue.some(q => !q.proj && q.elId === el.id && q.kind === "scatter" && q.key === J.key)) scatWant(el, J.key, "scatter");
  return { S: c ? c.S : null, busy: true, prog: null, stale: !!c };
}
/* A Particle part's trap: in its answer when the run solved it (the particle put where the trap holds it), else kept from
   before, else asked of the worker apart: { T, busy } as particleTrapLater takes them */
function trapLater(el) {
  const J = scatterPrep(el);
  if (!J) return { T: null, busy: false };
  const c = scatFind(el.id, J.key, true);
  if (c && c.S && c.S.trapRaw) return { T: c.S.trapRaw, busy: false };
  const tk = trapKeyOf(J.key);
  if (trapKept.has(tk)) return { T: trapKept.get(tk), busy: false };
  if (TEST_MODE || SCW.failed || !WORKERS_OK) return { T: particleTrapNow(el), busy: false };
  const job = SCW.job;
  if (!(job && job.elId === el.id && job.kind === 'trap' && job.key === J.key) && !SCW.queue.some(q => !q.proj && q.elId === el.id && q.kind === 'trap' && q.key === J.key)) scatWant(el, J.key, 'trap');
  return { T: null, busy: true };
}
function scatStop(el) {
  const J = scatterPrep(el);
  if (J) SCW.stopped.set(el.id, J.key);
  SCW.queue = SCW.queue.filter(q => q.proj || q.elId !== el.id);
  if (SCW.job && SCW.job.elId === el.id) scatKill();
  syncPanel();
}
function scatGo(el) { SCW.stopped.delete(el.id); syncPanel(); }

export const PARTICLE_SHAPES = [['sphere', 'A sphere'], ['cylinder', 'A rod with flat ends'], ['capsule', 'A rod with round ends'], ['spheroid', 'A spheroid']];
/* a particle's materials: the built-in glasses and the metals, the catalogue glass it is made of (with its maker), and the
   search of the makers' catalogues */
export const particleMats = cur => {
  const I = cur && !GLASS[cur] && !METAL_NAMES[cur] ? glassInfo(cur) : null;
  return [...(I ? [[cur, cur + ' (' + I.maker + ')']] : []), ...Object.keys(GLASS).filter(g => g !== 'Water').map(g => [g, g]),
    ...Object.entries(METAL_NAMES).map(([k, n]) => [k, n + ' (absorbing)']), ['search', 'Search the glass catalogues\u2026']];
};
/* the Scattering tab's own rows for a Particle part (the Trap tab has the sphere's) */
function particleRows(el) {
  const rows = h('div', { class: 'rt-rows' });
  if (el.type === 'particle') {
    // a Particle part: what it is made of is on its own tab; here the model and where it is (the collection lens is set under the figure)
    const sph = el.trapShape === 'sphere';
    rows.append(selectField('Model', [['auto', 'Auto'], ['rayleigh', 'Rayleigh (one dipole)'], ['mie', 'Mie (a sphere, exact)'], ['dda', 'Dipole array']], () => el.scatModel, v => { el.scatModel = v; }));
    if (el.scatModel === 'dda' || (el.scatModel === 'auto' && !sph)) rows.append(param('Dipoles across (0: automatic)', el, 'scatDip', { noSweep: true }),
      helpLine('Automatic: at least 10 across its narrowest width, fine enough that the light\u2019s phase changes by under 0.5 rad across one dipole in the material, up to ' + SCAT_NMAX.toLocaleString('en-GB') + ' dipoles. A number sets how many across: fewer is faster and coarser, more is finer and slower (up to ' + SCAT_NHARD.toLocaleString('en-GB') + ').'));
    rows.append(selectField('Where it is', [['part', 'Where the part is'], ['trap', 'Where the trap holds it']], () => el.scatAt, v => { el.scatAt = v; }, { wide: true }),
      param('Moved across (µm)', el, 'scatDx'), param('Moved up (µm)', el, 'scatDy'), param('Moved along the beam (µm)', el, 'scatDz'));
    return rows;
  }
  return rows;
}
const scatSig = (v, p = 3) => (v === 0 ? '0' : Math.abs(v) >= 1e4 || Math.abs(v) < 1e-3 ? v.toExponential(p - 1).replace('e', ' × 10^').replace('^+', '^') : String(+v.toPrecision(p)));
const scatArea = m2 => { const a = Math.abs(m2); return a >= 1e-14 ? scatSig(m2 * 1e12, 4) + ' µm²' : a >= 1e-19 ? scatSig(m2 * 1e18, 4) + ' nm²' : scatSig(m2 * 1e18, 3) + ' nm²'; };
const scatPw = v => { const a = Math.abs(v); return a >= 1 ? scatSig(v, 3) + ' W' : a >= 1e-3 ? scatSig(v * 1e3, 3) + ' mW' : a >= 1e-6 ? scatSig(v * 1e6, 3) + ' µW' : a >= 1e-9 ? scatSig(v * 1e9, 3) + ' nW' : a >= 1e-12 ? scatSig(v * 1e12, 3) + ' pW' : scatSig(v * 1e15, 3) + ' fW'; };
const scatPct = v => scatSig(100 * v, 3) + '%';
const scatCplx = c => (c[1] > 1e-9 ? scatSig(c[0], 4) + ' + ' + scatSig(c[1], 4) + 'i' : String(+c[0].toPrecision(5)));
const MODEL_NAME = { mie: 'Lorenz–Mie', dda: 'Dipole array', rayleigh: 'Rayleigh (one dipole)' };
const FLAG_TEXT = {
  coarse: 'The dipole lattice is coarse for this particle (|m|kd above 0.5, or fewer than 6 dipoles across it): take the figures as rough, or choose Settings \u203a Fine accuracy (or set more dipoles across).',
  capped: 'The run was held to its limit of dipoles, so the lattice is coarser than asked for.',
  noconv: 'The dipole array’s solver did not reach its tolerance: the figures are not to be trusted.',
  highIndex: 'An index this far from the medium’s (|m| above 2.5) is hard for a dipole array: it converges slowly and its error can reach tens of percent. For a sphere, Mie is exact.',
  rayleighBig: 'This particle is too large for a single dipole (|m|k·size/2 above 0.5): Rayleigh is shown because it was asked for.',
  mieNotSphere: 'Mie is for a sphere: shown for the sphere of this particle’s volume, not its shape.',
  mieShape: 'Mie is for spheres: the dipole array is used for this shape, so its scattering follows the shape and how it is turned.',
  medium: 'The medium set here is not the bench’s where the light is: the focus is the bench’s, the wavelength in the medium the one set.',
  unsampled: 'The light at the particle is not to be relied on: it is too far from the focus, or too wide, for the samples of a lens or an opening of this shape.',
  varies: 'The beam changes across the particle but is taken as one plane wave (it is too gently focused for the vector focus model, above NA 0.3): rough for this size.',
  skipped: 'A beam through here was left out: no field could be taken for it.',
  notrap: 'No stable trap was found, so the particle is where the beam meets the screen.',
  fresnel: 'The cavity\u2019s Fresnel number (its mirrors\u2019 radius squared over the wavelength times their spacing) is under 10: the returns are taken as rays with their phase and the rims as hard edges, which diffraction at the rims makes rough here.',
  pupilFar: 'This cavity is further from the one that re-images its light than the solve has been checked: checked to 0.2 rad of round-trip Gouy phase from it (50 µm short of concentric with 90% mirrors), the light at the particle is 2 to 7% out at 0.4 rad and 28% at 0.6 rad.',
  modeNear: 'This cavity’s transverse modes step by under 1 rad a round trip, and only those up to order 12 are kept: the part of the light at the particle that is off resonance is not to be trusted here (it has been found with the wrong sign). The shift and widening come from the resonant part.',
  cavHeld: 'A solve for a cavity like this one is an experimental feature, off here: \u201cParticles in degenerate cavities\u201d, switched on from the account menu in JEKsuite. With it on the cavity is solved, and what has and has not been checked is said beside the answer.',
  cavity: 'Scattering inside a cavity is not modelled: the light here comes back to the particle more than once, and these readings take its scattered light back to it once only.',
};
/* why a cavity's modes do not take a particle's light (engines/scatter-cavity.js) */
const CAV_WHY = {
  degenerate: 'the cavity is degenerate or near it (its transverse modes up to six orders above the lowest resonate within three linewidths of it): they share resonances, so they are not solved one by one.',
  near: 'the cavity\u2019s transverse modes step by under 1 rad a round trip, where the solve in its modes has been found out.',
  unstable: 'the cavity is not stable, so it has no Hermite-Gauss modes to solve in.',
  ring: 'a ring cavity: the light the particle sends back would run round the other way, which the trace does not follow.',
  legs: 'only a two-mirror cavity with the particle on its axis is solved in its modes.',
  turned: 'a part of the cavity is turned out of the plane: its modes are not solved here.',
  misaligned: 'the cavity\u2019s axis is off its pilot (a mirror tilted): its modes are not solved here.',
  clipped: 'a mirror\u2019s edge cuts the mode (within three of its radii): its modes are not Hermite-Gauss ones.',
  entry: 'the light let in does not pass the particle on its way into the cavity: not solved here.',
  steady: 'the cavity\u2019s steady state is not worked out yet.',
  loss: 'the cavity keeps too little of its light round a trip to resonate.',
  noimage: 'the cavity is degenerate, but its mirrors do not bring the particle\u2019s light back to a focus on it within six reflections: not solved here.',
  parts: 'one of the cavity\u2019s mirrors is not a mirror part, or is tipped or rolled: its returns are not traced here.',
};
/* the beams at a particle and how they add, for its Trap and Scattering tabs: { beams, launches, lasers } */
export const beamsSaid = q => q.beams < 2 ? 'one beam' : q.beams + ' beams, ' + (q.launches < q.beams ? 'interfering'
  : q.lasers === 1 ? 'the s and p halves of one unpolarised source, which add as powers'
  : q.lasers < q.launches ? 'from ' + q.lasers + ' lasers, an unpolarised one\u2019s s and p halves counted apart' : 'from separate lasers');
/* the readout's rows for an answer */
function scatterRows(el, S) {
  const rows = [], D = S.dda;
  const how = S.model === 'mie' ? ', ' + S.mie.terms + ' terms' + (S.shape === 'sphere' ? ', exact for a sphere' : '')
    : S.model === 'dda' ? ': ' + D.N + ' dipoles ' + scatSig(D.d, 3) + ' nm apart (' + scatSig(D.across, 3) + ' across), |m|kd = ' + scatSig(D.mkd, 2) + ', lattice dispersion relation; ' +
      (D.converged ? 'solved in ' + D.iters + ' iterations' : 'not converged after ' + D.iters + ' iterations') + ' (residual ' + scatSig(D.resid, 2) + ')' + (D.combined ? '; ' + (D.runs ? D.combined + ' of its ' + (D.runs + D.combined) + ' solves' : 'its solve' + (D.combined > 1 ? 's' : '')) + ' combined from answers already worked out for other light (the particle is linear in it)' : '') + (D.warm ? '; started from the nearest answer worked out before' : '')
      : ', good while the particle is much smaller than the wavelength';
  rows.push(['Model', MODEL_NAME[S.model] + how + (S.auto ? ' (Auto’s choice)' : '') + '; ' + scatSig(S.ms / 1000, 2) + ' s']);
  const size = S.shape === 'sphere' ? 'a sphere ' + fmtLen(S.D * 1e-6) + ' across' : ({ cylinder: 'a rod with flat ends', capsule: 'a rod with round ends', spheroid: 'a spheroid' })[S.shape] + ', ' + fmtLen(S.L * 1e-6) + ' × ' + fmtLen(S.D * 1e-6);
  rows.push(['Particle', (METAL_NAMES[S.mat] || S.mat) + ', n = ' + scatCplx(S.np) + ', ' + size + ', in a medium of n = ' + (+S.nMed.toPrecision(5)) +
    '; size parameter k·a = ' + scatSig(S.x, 3) + (S.shape === 'sphere' ? '' : ' for the sphere of its volume (k·length/2 = ' + scatSig(S.kL, 3) + ')')]);
  const oor = !METAL_NAMES[S.mat] && outOfRange({ glass: S.mat }, S.nm);
  if (oor) rows.push(['Outside its range', S.nm + ' nm is outside ' + S.mat + '\u2019s range: its formula is fitted over ' + rangeWords(oor) + ', so its index here is extrapolated']);
  const I = S.I0, It = I >= 1e7 ? scatSig(I / 1e7, 4) + ' kW/cm²' : scatSig(I / 1e4, 4) + ' W/cm²';
  rows.push(['Light', beamsSaid(S) + ' at ' + S.nm + ' nm, ' +
    (S.pupils ? 'the tight focus as ' + S.waves + ' plane waves' : 'taken as a plane wave where the particle is') + '; ' + It + ' at the particle']);
  rows.push(['Cross-sections', 'scattering ' + scatArea(S.Csca) + ', extinction ' + scatArea(S.Cext) + ', absorption ' + (Math.abs(S.Cabs) < 1e-6 * Math.abs(S.Cext) ? 'none' : scatArea(S.Cabs)) +
    (S.model === 'mie' && S.shape === 'sphere' ? '' : ' (a plane wave along the beam, polarised as the light at the particle)')]);
  rows.push(['Efficiencies', 'Q scattering ' + scatSig(S.Qsca, 4) + ', extinction ' + scatSig(S.Qext, 4) + ', absorption ' + (Math.abs(S.Qabs) < 1e-6 * Math.abs(S.Qext) ? '0' : scatSig(S.Qabs, 4)) +
    ' (over πa²' + (S.shape === 'sphere' ? '' : ', a the radius of the sphere of its volume, ' + scatSig(S.rEq, 4) + ' nm') + ')']);
  rows.push(['Asymmetry', 'g = ' + scatSig(S.g, 3) + ' (the mean cosine of the scattering angle); back-scattering efficiency ' + scatSig(S.Qback, 3)]);
  rows.push(['In this light', scatPw(S.Psca) + ' scattered' + (S.Pabs > 1e-4 * S.Psca ? ', ' + scatPw(S.Pabs) + ' absorbed' : '') +
    (S.I0 > 0 ? ' (' + scatArea(S.Psca / S.I0) + ' of the irradiance at the particle)' : '')]);
  rows.push(['Forward and back', scatPct(S.fwd) + ' of the scattered power goes ahead of the particle, ' + scatPct(S.back) + ' back: ' + scatSig(S.fwd / (S.back || 1e-300), 3) + ' to 1']);
  const C = S.collect, where = { fwd: 'ahead', back: 'behind', side: 'to the side', up: 'above', angle: 'at ' + (+(el.scatAng || 0).toFixed(1)) + '°' }[C.dir] || 'ahead';
  rows.push(['Collected', scatPct(C.frac) + ' of the scattered power, ' + scatPw(C.P) + ', into NA ' + (+C.na.toPrecision(3)) + ' ' + where + ' (a cone of ' + scatSig(C.halfDeg, 3) + '° half-angle)']);
  if (S.model !== 'rayleigh' && S.rayleigh.Csca > 0) {
    const off = S.rayleigh.Csca / S.Csca - 1;
    rows.push(['Rayleigh would give', 'scattering ' + scatArea(S.rayleigh.Csca) + ', ' + (Math.abs(off) < 5e-4 ? 'the same' : scatSig(100 * Math.abs(off), 2) + '% ' + (off > 0 ? 'more' : 'less')) + ', and as much back as forward']);
  }
  if (S.model === 'dda' && S.shape === 'sphere') rows.push(['Mie gives', 'scattering ' + scatArea(S.mieEq.Csca) + ': the dipole array is ' + scatSig(100 * (S.Csca / S.mieEq.Csca - 1), 2) + '% from it']);
  if (S.at.trap) rows.push(['Where', 'where the trap holds it: ' + fmtLen(Math.abs(S.at.z)) + (S.at.z >= 0 ? (el.type === 'particle' ? ' past the part' : ' past the screen') : ' before it') + ' along the beam']);
  // in a cavity: solved in its modes, or why not
  const K = S.cav;
  if (K && K.solved && K.method === 'pupil') rows.push(['In ' + K.name, 'a degenerate cavity: its mirrors bring the particle\u2019s light back to it re-imaged (every ' + (K.pattern === 1 ? 'reflection' : K.pattern + ' reflections') + '). ' +
    'Solved over ' + K.nodes + ' directions across their caps, every round trip at once; the light at the particle is ' + scatSig(100 * (K.E2ratio - 1), 3) + '% from the empty cavity\u2019s, and the detectors read the cavity with the particle in it']);
  else if (K && K.solved) rows.push(['In ' + K.name, 'its light comes back to the particle round the cavity: solved in the cavity\u2019s ' + K.modes + ' Hermite-Gauss modes it couples to. ' +
    'The resonance moves by ' + scatSig(K.shiftLw, 3) + ' of a linewidth (' + scatSig(K.shiftHz / 1e3, 3) + ' kHz) and widens by ' + scatSig(K.widenLw, 3) + ' (' + scatSig(K.widenHz / 1e3, 3) + ' kHz); ' +
    'the detectors read the cavity with the particle in it']);
  else if (K && K.why) rows.push(['In ' + K.name, CAV_WHY[K.why] || 'its light comes back to the particle round the cavity, and that is not solved here']);
  for (const f of S.flags) if (FLAG_TEXT[f]) rows.push(['', FLAG_TEXT[f]]);
  return rows;
}
/* A Particle part: where its scattered light goes on the bench (the readout's last rows), a row for each part that catches some (its share of the
   scattered power and the power, as launched into the part's aperture) and one for what no part catches */
function caughtRows(el) {
  const R = lastTrace.scat && lastTrace.scat.parts && lastTrace.scat.parts[el.id], rows = [];
  if (el.scatLight === false) return [['On the bench', 'Its scattered light is not sent to the parts (On the bench, below, turns it on).']];
  if (!R || R.state === 'dark' || R.state === 'none') return rows;
  if (R.state === 'wait') return [['On the bench', 'Working out the scattered light…']];
  if (R.state === 'held') return [['On the bench', 'Being worked out for every step of the sweep: added to it once all of them are']];
  for (const r of R.rows) rows.push(['Caught by ' + r.name, scatPct(r.share) + ' of the scattered power, ' + scatPw(r.P) + (r.followed ? '' : ' (not traced on: only the ' + R.rows.filter(q => q.followed).length + ' parts that catch most are)')]);
  rows.push(['Not collected', scatPct(R.lostShare) + ', ' + scatPw(R.lost) + (R.rows.length ? '' : ': no part has a clear line to the particle')]);
  if (R.state === 'stale') rows.push(['', 'From before the last change: being worked out again.']);
  return rows;
}
/* A Particle part's trap, from its scattering run (which solves the trap where it is): { T, busy } as the Trap tab takes them */
export function particleTrapLater(el) {
  if (!TEST_MODE && !SCW.failed && WORKERS_OK && SCW.inSweep()) return trapInSweep(el);
  const A = scatterLater(el), S = A.S;
  if (S && S.error) return { T: { error: S.error === 'no beam' ? 'no focused beam' : S.error }, busy: !!A.busy, none: !!A.none };
  const P = trapLater(el);
  return { T: P.T ? (P.T.error ? { error: P.T.error } : trapReport(el, P.T)) : null, busy: !!A.busy || P.busy, none: !!A.none };
}
/* The bench's trace launches each Particle part's scattered light from the answer kept for it. Where that answer is from
   before the last change (or there is none yet), the worker is asked for a new one; when it comes the bench is drawn
   again with it. Called as the bench is drawn. */
export function scatterKeepUp() {
  const P = lastTrace.scat && lastTrace.scat.parts;
  if (!P) return;
  for (const el of project.elements) if (el.type === 'particle' && el.scatLight !== false && P[el.id] && (P[el.id].state === 'stale' || P[el.id].state === 'wait')) scatterLater(el);
}
/* the page's wiring: where there are workers a trace does not wait for a scattering run */
export function wireScatter() { if (!TEST_MODE && WORKERS_OK) setScatMode('async'); }
/* the pattern on one cut as a polar plot: the angle as on the bench (or from the beam, up), the radius the intensity */
function drawPolar(cv, el, S, which) {
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 280, side = Math.min(w, 340), c = cv.getContext('2d');
  cv.style.height = side + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round(side * dpr);
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, side);
  cv._csv = null;
  if (!S || !S.cutIn) return;
  const cut = which === 'out' ? S.cutOut : S.cutIn, dB = scatDbOf(el.scatScale), log = dB > 0;     // (dB: the Scale's depth)
  const cx = w / 2, cy = side / 2, R = side / 2 - 30, n = cut.I.length;
  let mx = 0; for (const v of cut.I) if (v > mx) mx = v;
  if (!(mx > 0)) return;
  const rOf = v => (log ? Math.max(0, 1 + 10 * Math.log10(Math.max(v / mx, 1e-30)) / dB) : v / mx) * R;
  c.font = axisFont(); c.lineWidth = 1;
  // rings and spokes
  c.strokeStyle = inkA(0.12); c.fillStyle = getCss('--jek-ink-soft');
  for (let q = 1; q <= 4; q++) { c.beginPath(); c.arc(cx, cy, R * q / 4, 0, 2 * Math.PI); c.stroke(); }
  c.beginPath();
  for (let a = 0; a < 360; a += 30) { c.moveTo(cx, cy); c.lineTo(cx + R * Math.cos(a * deg), cy - R * Math.sin(a * deg)); }
  c.stroke();
  c.textAlign = 'left'; c.textBaseline = 'bottom';
  for (let q = 1; q <= 3; q++) c.fillText(log ? '−' + (dB * (4 - q) / 4) + ' dB' : String(q / 4), cx + 3, cy - R * q / 4 - 1);
  c.textBaseline = 'middle';
  for (const a of [0, 90, 180, 270]) {
    const x = cx + (R + 12) * Math.cos(a * deg), y = cy - (R + 12) * Math.sin(a * deg);
    c.textAlign = a === 0 ? 'right' : a === 180 ? 'left' : 'center';
    c.fillText(a + '°', a === 0 ? cx + R + 21 : a === 180 ? cx - R - 21 : x, y);
  }
  // the detector's cone, where its axis lies in this plane
  const C = S.collect, d0 = S.dir;
  const coneAt = which === 'out' ? (C.dir === 'fwd' ? 0 : C.dir === 'back' ? 180 : C.dir === 'up' ? 90 : null) : (Math.abs(C.axis[2]) < 1e-6 ? Math.atan2(C.axis[1], C.axis[0]) / deg : null);
  if (coneAt !== null && C.halfDeg > 0) {
    c.fillStyle = inkA(0.07); c.beginPath(); c.moveTo(cx, cy);
    c.arc(cx, cy, R, -(coneAt + C.halfDeg) * deg, -(coneAt - C.halfDeg) * deg); c.closePath(); c.fill();
  }
  // which way the light goes: an arrow in to the particle
  const bd = which === 'out' ? 0 : Math.atan2(d0[1], d0[0]) / deg;
  c.strokeStyle = getCss('--jek-orange'); c.fillStyle = getCss('--jek-orange'); c.lineWidth = 1.5;
  {
    const ux = Math.cos(bd * deg), uy = -Math.sin(bd * deg), x0 = cx - ux * R, y0 = cy - uy * R, x1 = cx - ux * R * 0.72, y1 = cy - uy * R * 0.72;
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    c.beginPath(); c.moveTo(x1 + ux * 2, y1 + uy * 2); c.lineTo(x1 - ux * 6 - uy * 4, y1 - uy * 6 + ux * 4); c.lineTo(x1 - ux * 6 + uy * 4, y1 - uy * 6 - ux * 4); c.closePath(); c.fill();
  }
  const line = (ys, dash, col, lw) => {
    c.strokeStyle = col; c.lineWidth = lw; c.setLineDash(dash); c.beginPath();
    for (let i = 0; i < n; i++) { const a = i * 360 / (n - 1) * deg, r = rOf(ys[i]), x = cx + r * Math.cos(a), y = cy - r * Math.sin(a); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    c.stroke(); c.setLineDash([]);
  };
  line(cut.Is, [4, 3], inkA(0.55), 1);
  line(cut.I, [], getCss('--jek-cyan'), 1.8);
  // the particle, and the key
  c.fillStyle = getCss('--jek-ink-soft'); c.beginPath(); c.arc(cx, cy, 2, 0, 2 * Math.PI); c.fill();
  c.textAlign = 'left'; c.textBaseline = 'top';
  c.fillText(which === 'out' ? '0°: the beam’s way, 90°: up' : 'angles as on the bench', 2, 1);
  c.textBaseline = 'bottom';
  // (a beam that rises: its own frame, the level line across it and the line up from it, square to it)
  const tl = !!(S && S.dir && Math.abs(S.dir[2]) > 1e-9), pIn = tl ? 'across the beam, level' : 'in the bench plane', pOut = tl ? 'up from the beam' : 'out of the plane';
  c.fillText('dashed: polarised ' + (which === 'out' ? pIn : pOut), 2, side - 1);
  const an = which === 'out' ? 'angle from the beam towards up' : tl ? 'angle round the level line across the beam' : 'bench angle';
  plotCsv(cv, el.name + ' scattering ' + (which === 'out' ? pOut : pIn), [an + ' (deg)', 'intensity (W/sr)', 'polarised ' + (which === 'out' ? 'across the beam in the plane' : 'out of the plane') + ' (W/sr)'],
    () => Array.from({ length: n }, (_, i) => [i * 360 / (n - 1), cut.I[i], cut.Is[i]]));
}
/* the pattern over every direction: the angle from the beam across, the angle round it up */
function drawScatMap(cv, el, S) {
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 280, hgt = Math.min(260, Math.round(w * 0.8)), key = 30, c = cv.getContext('2d');       // (key: its colours' scale, under it)
  cv.style.height = hgt + key + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round((hgt + key) * dpr);
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hgt + key);
  cv._csv = null;
  if (!S || !S.map) return;
  const M = S.map, dB = scatDbOf(el.scatScale), log = dB > 0;
  const sxA = { kind: 'plain', title: 'angle from the beam (°)' }, syA = { kind: 'plain', title: S.dir && Math.abs(S.dir[2]) > 1e-9 ? 'round the beam (°): 0 level, 90 up from it' : 'round the beam (°): 0 in the plane, 90 up' };
  const A = plotArea(c, w, hgt, [0, 360], syA);
  let mx = 0; for (const v of M.I) if (v > mx) mx = v;
  if (!(mx > 0)) return;
  // an image a pixel a degree-and-a-bit, each from the grid's values either side
  const W2 = 180, H2 = 180, img = c.createImageData(W2, H2), th = M.theta, nT = M.nT, nP = M.nP;
  for (let i = 0; i < W2; i++) {
    const t = (i + 0.5) / W2 * 180;
    let a = 0; while (a < nT - 1 && th[a + 1] > t) a++;           // theta falls along the grid
    const b = Math.min(nT - 1, a + 1), f = th[a] === th[b] ? 0 : Math.min(1, Math.max(0, (th[a] - t) / (th[a] - th[b])));
    for (let j = 0; j < H2; j++) {
      const p = (1 - (j + 0.5) / H2) * nP, p0 = Math.floor(p) % nP, p1 = (p0 + 1) % nP, g = p - Math.floor(p);
      const v = (1 - f) * ((1 - g) * M.I[a * nP + p0] + g * M.I[a * nP + p1]) + f * ((1 - g) * M.I[b * nP + p0] + g * M.I[b * nP + p1]);
      const u = log ? 1 + 10 * Math.log10(Math.max(v / mx, 1e-30)) / dB : v / mx, rgb = magma(u), o = 4 * (j * W2 + i);
      img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255;
    }
  }
  const off = document.createElement('canvas'); off.width = W2; off.height = H2; off.getContext('2d').putImageData(img, 0, 0);
  c.imageSmoothingEnabled = true; c.drawImage(off, A.l, A.t, A.w, A.h);
  drawAxes(c, A, [0, 180], [0, 360], sxA, syA, { noGrid: true });
  // what its colours stand for: a bar of them from the floor to the brightest direction
  for (let i = 0; i < A.w; i++) { c.fillStyle = 'rgb(' + magma(i / Math.max(1, A.w - 1)).map(Math.round).join() + ')'; c.fillRect(A.l + i, hgt + 6, 1.5, 7); }
  c.font = axisFont(); c.fillStyle = getCss('--jek-ink-soft'); c.textBaseline = 'alphabetic';
  c.textAlign = 'left'; c.fillText(log ? '\u2212' + dB + ' dB' : '0', A.l, hgt + 25);
  c.textAlign = 'right'; c.fillText((log ? '0 dB, ' : '') + scatSig(mx, 3) + ' W/sr', A.l + A.w, hgt + 25);
  plotCsv(cv, el.name + ' scattering map', ['angle from the beam (deg)', 'angle round the beam (deg)', 'intensity (W/sr)'],
    () => { const out = []; for (let i = nT - 1; i >= 0; i--) for (let j = 0; j < nP; j++) out.push([th[i], M.phi[j], M.I[i * nP + j]]); return out; });
}
/* A Particle part's Scattering tab */
export function scatterSection(el) {
  const isPart = el.type === 'particle';
  panel.append(h('h3', null, 'Scattering'));
  panel.append(particleRows(el));
  if (!isPart) {
    panel.append(helpLine('Choose a particle to read the light it scatters here.', ['Choose a sphere, a rod or a spheroid to read the light it scatters from the beams through this screen: its cross-sections, where the scattered light goes, and how much a lens of a given numerical aperture would collect. Put the screen at (or near) the focus and untick “Stop the rays it records” on the Screen tab so the light carries on. The same particle is the one the Trap tab reads.'], 'note', 'margin-top:0.5rem'));
    return;
  }
  const status = h('div', { class: 'rt-scatrun', role: 'status', 'aria-live': 'polite', style: 'display:none;align-items:center;flex-wrap:wrap;gap:0.6rem;margin-top:0.6rem;font-size:0.8125rem;color:var(--jek-ink-soft)' });
  const fill = h('i'), bar = h('div', { class: 'rt-pbar rt-scatbar', role: 'progressbar', 'aria-label': 'Scattering progress', style: 'flex:1;min-width:4rem' }, fill);
  const box = h('div', { class: 'rt-readout' });
  const views = [['in', 'In the bench plane'], ['out', 'Out of the plane'], ['map', 'Every direction']];
  const tabs = h('div', { class: 'rt-inline', style: 'margin:0.5rem 0 0.3rem;flex-wrap:wrap;column-gap:0.8rem;row-gap:0.2rem' });
  const cv = h('canvas', { style: 'width:100%;display:block' });
  let last = null, sigT = '', sigS = '';
  const draw = () => { const v = vs(el).scatView || el.scatView; if (v === 'map') drawScatMap(cv, el, last); else drawPolar(cv, el, last, v); [...tabs.children].forEach((b, i) => { b.style.fontWeight = views[i][0] === v ? '700' : '600'; b.style.textDecoration = views[i][0] === v ? 'underline' : 'none'; }); };
  for (const [key, text] of views) tabs.append(h('button', { class: 'rt-link', type: 'button', onclick: () => { vs(el).scatView = key; draw(); } }, text));
  // under the figure: its scale, and the lens the Collected figure is for (a notional lens: the particle is lit by every
  // beam through it whatever these say, and its light reaches every part that sees it)
  const scale = h('div', { class: 'rt-rows', style: 'margin-top:0.3rem' }, selectField('Scale', SCAT_SCALES.map(q => [q[0], q[1]]), () => el.scatScale, v => { el.scatScale = v; }, { rebuild: false }),
    param('Collection lens NA', el, 'scatNA'),
    selectField('Collection lens faces', [['fwd', 'Ahead (the beam’s way)'], ['back', 'Behind (back along it)'], ['side', 'The side, in the plane'], ['up', 'Above'], ['angle', 'A direction on the bench']], () => el.scatDir, v => { el.scatDir = v; }));
  if (el.scatDir === 'angle') scale.append(param('Direction (°)', el, 'scatAng'));
  scale.append(helpLine('The Collected figure is for this lens alone: the particle is lit by every beam through it whatever is set here.'));
  if (isPart) {
    // on the bench: what is sent to the parts, then how it is drawn (the fan; the field's picture, engines/scatter-field.js,
    // off unless asked for, on the Scale above)
    const check = (key, text, on) => { const c = h('input', { type: 'checkbox' }); c.checked = on(); c.onchange = () => { checkpoint(); el[key] = c.checked; changed(true); }; return h('label', { class: 'rt-check wide' }, c, text); };
    const sfLine = h('div', { class: 'rt-note', style: 'font-size:0.75rem;color:var(--jek-ink-soft);margin-top:0.15rem' });
    scale.append(h('h4', { style: 'margin:0.6rem 0 0.1rem;font-size:0.8125rem' }, 'On the bench'),
      check('scatLight', 'Send its scattered light to the parts', () => el.scatLight !== false),
      check('scatFan', 'Draw the scattered light in every direction', () => el.scatFan !== false),
      check('scatField', 'Draw an estimate of its scattered field', () => !!el.scatField), sfLine,
      helpLine('The far-field pattern falling off as 1/r², and past the parts the light the cones carry on, drawn as the diffracted field is, in cool colours on the Scale above.', ['Drawn on the bench and in 3D as the diffracted field is, in a ramp of its own (navy to cyan to white on the dark bench, pale cyan to navy on paper) so it is told from the beam, from the pattern the plots show: the irradiance along each direction is the power scattered into a unit solid angle over the distance squared, as far as the first part that direction meets. Past a part that passes it on (a lens, a window) it is the light the cones\u2019 rays carry, each ray\u2019s power over the tube it and its neighbours bound, joining the 1/r\u00b2 picture where it enters the part. ',
        'It is the intensity alone, with no fringes against the beam (they are a wavelength apart), the far field alone, which holds from a few micrometres out, and past the parts the rays\u2019 geometry alone, with no diffraction. The scattered light is a millionth of the beam or less, so it has a scale of its own, the Scale above: logarithmic over its dB on the bench (and half of them in 3D, where the light is added along each line of sight and so falls as 1/r, not 1/r\u00b2: the light reaches as far), or linear. A deeper scale draws it further out. It changes nothing of how the beam is drawn. A picture: no reading takes it.'], 'note'),
      check('scatShape3d', 'Draw its radiation pattern in 3D', () => !!el.scatShape3d),
      helpLine('A see-through surface about the particle in the 3D view, as far out each way as it scatters that way: linear, whatever the Scale.', ['Its distance from the particle in each direction is the scattered intensity that way against the strongest, so a lobe twice as long scatters twice as much (a small sphere\u2019s doughnut, with its hole along the polarisation). It is always linear, whatever the Scale above, and it turns with the particle. Its largest radius is five times the particle\u2019s sign: about 180 pixels close in, never more than 5 mm on the bench. Nothing is drawn on the 2D bench, and nothing while the scattered light is not sent to the parts. A picture: no reading takes it.'], 'note'));
    bindSync(sfLine, () => {
      const G = el.scatField && lastTrace.scat && ((lastTrace.scat.fans || []).find(F => F.part === el.id) || {}).field;
      const db = scatDbOf(el.scatScale), t = G ? 'Its scale: ' + (db ? '' : 'linear, 0 to ') + scatSig(G.top, 3) + ' W/mm² at the top (' + fmtLen(G.rTop) + ' out along the brightest direction)' + (db ? ', to ' + db + ' dB below (' + db / 2 + ' dB along a line of sight in 3D)' : '') + ', out to ' + fmtLen(scatReach(G, db)) + '.' : '';
      // with the ramp it is drawn in on the bench (scatRamp), floor to top
      if (sfLine.dataset.t !== t + benchLight()) {
        sfLine.dataset.t = t + benchLight();
        const rc = h('canvas', { width: 120, height: 1, style: 'display:block;width:100%;max-width:15rem;height:8px;margin:0.2rem 0 0.1rem;border-radius:2px' }), g = rc.getContext('2d'), img = g.createImageData(120, 1);
        for (let i = 0; i < 120; i++) img.data.set([...scatRamp(i / 119, benchLight()), 255], 4 * i);
        g.putImageData(img, 0, 0);
        sfLine.replaceChildren(...(t ? [t, rc] : []));
      }
      sfLine.hidden = !t;
    });
  }
  panel.append(status, box, tabs, h('div', { class: 'rt-plot' }, cv), plotSaveRow(cv, true), scale);
  let drawnW = -1;
  new ResizeObserver(() => requestAnimationFrame(() => { const w = cv.clientWidth; if (w && Math.abs(w - drawnW) > 0.5) { drawnW = w; draw(); } })).observe(cv);
  bindSync(box, () => {
    const A = scatterLater(el), S = A.S && !A.S.error ? A.S : null;
    // the run's line: what it is doing, and Stop; or that it was stopped, and Run
    let st = [], frac = null;
    // (with a bar of its own beside the line: what the bench's scattering bar reads, scatActivity)
    const act = scatActivity();
    if (A.busy || (act && SCW.ahead)) {
      const P = A.prog;
      const what = act && SCW.ahead ? act.text + '…' : !P ? 'Working out the scattering…' : P.stage === 'dipoles' ? (P.combined ? 'Dipole array: combined from answers already worked out…' : 'Dipole array, ' + P.N + ' dipoles: ' + (P.iter ? 'iteration ' + P.iter + ', residual ' + scatSig(P.resid, 2) : 'starting') + '…')
        : P.stage === 'pattern' ? 'Working out the pattern…' : 'Taking the light at the particle…';
      frac = act ? act.frac : null;
      st = [what, A.busy && !A.ahead ? 'stop' : ''];
    } else if (A.stopped) st = ['Stopped.', 'run'];
    else if (A.S && A.S.error) st = ['No scattering: ' + (A.S.error === 'no beam' || A.S.error === 'no focused beam' || A.S.error === 'no light' ? 'no Gaussian beam through here has a field to take.' : A.S.error), ''];
    else if (A.none) st = [isPart ? 'No Gaussian beam passes the particle (within three beam radii of it).' : 'No Gaussian beam reaches this screen.', ''];
    const s1 = JSON.stringify(st);
    if (s1 !== sigT) {
      sigT = s1;
      status.replaceChildren(...(st.length ? [h('span', null, st[0]), st[1] === 'stop' ? h('button', { class: 'rt-zb', type: 'button', onclick: () => scatStop(el) }, 'Stop')
        : st[1] === 'run' ? h('button', { class: 'rt-zb', type: 'button', onclick: () => scatGo(el) }, 'Run') : ''] : []), bar);
      status.style.display = st.length ? 'flex' : 'none';
    }
    bar.hidden = !st.length || !A.busy && !SCW.ahead;
    // (pulsing while it works: style.css .rt-busy)
    bar.classList.toggle('rt-busy', !bar.hidden); bar.classList.toggle('rt-indet', frac === null);
    fill.style.width = frac === null ? '0' : (100 * Math.max(0, Math.min(1, frac))).toFixed(1) + '%';
    if (frac === null) bar.removeAttribute('aria-valuenow'); else bar.setAttribute('aria-valuenow', String(Math.round(100 * Math.max(0, Math.min(1, frac)))));
    box.style.opacity = A.busy && S ? '0.55' : '';              // figures from before the last change, while their run is redone
    // (a Particle part: after its own figures, where its scattered light goes on the bench)
    const rows = (S ? scatterRows(el, S) : []).concat(isPart && (S || A.none) ? caughtRows(el) : []);
    const s2 = JSON.stringify(rows) + '|' + el.scatScale + '|' + (vs(el).scatView || el.scatView);
    if (s2 !== sigS || S !== last) {
      sigS = s2; last = S;
      box.replaceChildren(h('dl', null, ...rows.flatMap(([a, b]) => [h('dt', null, a), h('dd', null, b)])));
      box.hidden = !rows.length;
      draw();
    }
  });
  const P = particleOf(el);
  if (isPart) {
    panel.append(helpLine('The light the particle scatters, and the parts that catch it.', ['Lorenz–Mie is exact for a sphere of any size; a dipole array (the discrete dipole approximation) takes a rod or a spheroid; Rayleigh is one dipole, right only for a particle much smaller than the wavelength. Auto takes Mie for a sphere and the dipole array for other shapes. ',
      'The light is every Gaussian beam that passes within three of its radii of the particle. A steep focus (NA above 0.3) is its full vector field, as plane waves from its pupil; a gentler beam is one plane wave where the particle is. Beams of one laser add as fields; separate lasers as powers. ',
      'On the bench each part with a clear line to the particle is sent a cone of rays carrying the scattered field, and its Caught by row gives the share of the scattered power that enters its aperture. What no part catches is the Not collected row. The plots and the Collected figure are the pattern itself, whatever is on the bench.'], 'note', 'margin-top:0.4rem'));
    return;
  }
  panel.append(helpLine('The light the particle scatters, from the beams through this screen.', ['Three models. Lorenz–Mie is exact for a homogeneous sphere of any size. A dipole array (the discrete dipole approximation) takes any shape: the particle as point dipoles on a cubic lattice, each driven by the light and by all the others, their polarisability from the lattice dispersion relation; good to a few percent while |m|kd stays under about 0.5 and the lattice draws the shape (10 dipoles across unless set; ' + SCAT_NMAX + ' dipoles at most unless more across are asked for), and poor for metals. Rayleigh is one dipole, right only for a particle much smaller than the wavelength; Auto takes it only then. ',
    'The light is every beam through the screen’s region, as the Trap tab takes them. A steep focus (NA above 0.3) is its full vector field: each sample of its pupil is a plane wave onto the particle with its own direction, polarisation and phase, and a sphere’s scattered field is the sum of every wave’s Mie field, added as fields, so the particle may sit off the focus. A gentler beam is taken as one plane wave where the particle is. Beams of one laser add as fields; separate lasers as powers. ',
    'Cross-sections and efficiencies are a plane wave’s (for a shape that is not a sphere: along the strongest beam, polarised as the light at the particle is); the powers, the forward and back shares, the collected fraction and the plots are for the light as it is. The collected fraction is the scattered power into a cone of the numerical aperture set, about the direction chosen. One particle, alone: nothing the scattered light meets afterwards is counted, and a screen’s particle sends no light onto the bench. A Particle part (Add, Active and atomic) does: its scattered light goes on to the lenses, detectors and fibres that can see it.' +
    (P.shape !== 'sphere' ? ' The Trap tab takes this particle as the sphere of its volume.' : '')], 'note', 'margin-top:0.4rem'));
}
