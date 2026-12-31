import { facesOf, withDiodes } from '../core/det-pair.js';
import { APP_SRC, DEV_WORKER, TEST_MODE } from '../../../shared/core/runtime.js';
import { project } from '../state/project.js';
import { CLOCK, clockShown } from '../state/clock.js';
import { ELEC } from '../engines/elec.js';
import { loopSent } from '../engines/loop.js';
import { VSRC, applyHolders, getEl, serialize } from '../state/elements.js';
import {
  TW_FREE, adoptTraceFrom, afterTrace, benchPose, lastTrace, lastTraceKey, setLastTrace, setLastTraceKey,
  setLastTraceMs, setTraceCount, setTraceTaken, traceTaken, scatPics, surfsBack, traceAdoptable, traceAtHand, traceAnswers, traceBehind, traceCount, traceHasPics,
  traceKeyNow, traceScene, loadGen, lastTraceMs, traceOther
} from '../engines/trace.js';
import { steadyWaits } from '../engines/steady.js';
import { requestRender } from '../ui/render.js';
import { drag } from '../ui/pointer.js';
import { TRACES, playing, renderedPeriod, showActivityNow } from '../ui/sweeps.js';
import { modDelta } from '../engines/mods.js';
import { onTab } from '../state/tabs.js';
import { syncPanel } from '../ui/panel.js';
import { popLeg } from '../engines/field.js';
import { readingKeep, readingKey } from '../engines/fibre-face.js';
import { cavAtOf, cavSolved } from '../engines/cavity.js';
import { popLeg2 } from '../engines/field2d.js';
import { diffCache } from '../engines/diffraction.js';
import { popScreenState, statsCache } from '../engines/pd-cavity.js';
import { binCache, figWork, figsKeep, lightMs, screenStats } from '../engines/screen-stats.js';
import { updateReadouts } from '../ui/readouts.js';
import { workerShim } from '../../../shared/worker/shim.js';
import { STUDY } from '../core/study.js';
import { hooks } from '../core/hooks.js';
import { stepCav } from '../engines/sweep-store.js';
import { cavExperimental } from '../engines/scatter-cavity.js';

/* ==========================================================================
   The field worker
   The diffracted field (the bench's, each screen's, a cavity's steady state, the close-up
   and a sweep's frames rendered ahead) is worked out in a background thread, so the page
   never waits on it. The worker is this same script, run with a few stand-ins for the
   page it does not have: it is sent the bench as saved, traces it exactly as the page does,
   runs the job and sends back plain data (fields, figures, images), which the page takes
   up under the same keys it would have computed them by. One job runs at a time; a newer
   request for the same thing replaces one still waiting, and one already running is
   abandoned (the worker started afresh) once the bench has moved on. Where workers are not
   available, or one fails, everything runs on the page as before, a slice at a time.
   ========================================================================== */

/* a worker running this app: the page's own script with the shim in front, or on the dev page
   the modules as a module worker; null where there can be none. A script worker (script: true,
   Tools › Scripts, page/script-worker.js) is a module worker on the built page too, as Pyodide
   needs one, and is told what it is before the script runs (JEKRAY_SCRIPT_WORKER, or ?script) */
export const WORKERS_OK = !!(APP_SRC || DEV_WORKER) && typeof Worker !== 'undefined';
/* The worker's script is built into a Blob URL once and kept while the page lives (the app's whole source, some
   megabytes: made again for every worker it cost the page tens of milliseconds each time a job was replaced). A spare
   classic worker is kept started, so one taken (a worker stopped for an out-of-date job, a render pool) runs at once;
   another is started a moment later. */
const APP_URL = { classic: null, module: null };
function appUrl(script) {
  const k = script ? 'module' : 'classic';
  if (!APP_URL[k]) APP_URL[k] = URL.createObjectURL(new Blob(['(' + workerShim + ')();\n', script ? 'self.JEKRAY_SCRIPT_WORKER = true;\n' : '', APP_SRC], { type: 'text/javascript' }));
  return APP_URL[k];
}
const SPARE = { w: null, timer: 0 };
function spareLater() {
  if (SPARE.w || SPARE.timer || TEST_MODE) return;
  SPARE.timer = setTimeout(() => { SPARE.timer = 0; if (!SPARE.w) try { SPARE.w = new Worker(appUrl(false)); } catch (err) { SPARE.w = null; } }, 1500);
}
export function newAppWorker(script) {
  if (!APP_SRC) return new Worker(DEV_WORKER + (script ? '?script' : ''), { type: 'module' });
  if (script) return new Worker(appUrl(true), { type: 'module' });
  const w = SPARE.w || new Worker(appUrl(false));
  SPARE.w = null;
  spareLater();
  return w;
}

export const FW = { w: null, failed: false, seq: 0, queue: [], busy: null, sent: null };
/* A second field worker beside the first, for work that shares nothing with what the first is on and so can go on
   at the same time: the ideal behind a screen's Strehl ratio, a field run of its own as long as the real one (slots
   'strehl:…', a study's 'study|strehl:…'), and a servo's loop, up to a minute where a cavity's field is in it, which the bench's
   own field and its photodiodes' would otherwise wait behind. Started when first asked for, where the computer has cores for it, and let go a minute after its
   last job (it holds a copy of the tool and its own kept steps). FW.failed speaks for both. */
export const FW2 = { w: null, seq: 0, queue: [], busy: null, sent: null, idle: 0 };
export const fw2Ok = () => ((typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4) >= 4;
const fwLane = slot => (/^((study\|)?strehl:|figs$|loop$)/.test(slot) && fw2Ok() ? FW2 : FW);
/* what the field workers are on and have waiting, by kind (the activity bar, the tests' calm) */
export const fwBusy = () => [FW, FW2].filter(L => L.busy).map(L => L.busy.kind);
/* how far the job running for a slot is (its prog, worker/main.js), null where it has said nothing yet */
export const fwProg = slot => { const L = [FW, FW2].find(q => q.busy && q.busy.slot === slot); return (L && L.busy.prog) || null; };
/* the same for the job on the field workers, whatever it is, or of that kind (a servo's loop, its drives' levels: hooks.jobSaid) */
export const fwJobSaid = kind => [FW, FW2].map(L => L.busy && (!kind || L.busy.kind === kind) && L.busy.prog && L.busy.prog.job).find(Boolean) || null;
export const fwWaiting = () => [...FW.queue, ...FW2.queue].map(j => j.kind);
/* the field workers' jobs, running then waiting: [slot, the accuracy its bench was sent with] (the tests) */
export const fwJobs = () => [FW, FW2].flatMap(L => [L.busy, ...L.queue]).filter(Boolean).map(j => [j.slot, JSON.parse(j.proj).accuracy || 'normal']);
function laneWorker(L) {
  if (L.w) return L.w;
  if (FW.failed || TEST_MODE || !WORKERS_OK || typeof OffscreenCanvas === 'undefined') return null;
  try {
    const w = newAppWorker();
    w.onmessage = e => fwReply(L, e);
    w.onerror = e => { e.preventDefault(); fwFail(e.message || 'the field worker stopped'); };
    L.w = w;
  } catch (err) { FW.failed = true; return null; }
  return L.w;
}
export function fieldWorker() { return laneWorker(FW); }
/* the bench as the worker needs it: what is saved, less the view and when it was saved (the tab on show with it: the field
   is that tab's, popSources), and the clock's time where a slow drive moves a part, which stands where the page has it */
export function fwProject() { const d = serialize(); delete d.mods; d.saved = ''; d.view = null; d.benches = d.benches.map(b => ({ id: b.id, name: b.name })); if (lastTrace && lastTrace.cavLoad) d.cavLoad = lastTrace.cavLoad; const loops = loopSent(); if (loops) d.loops = loops; if (CLOCK.on ? CLOCK.on.size : CLOCK.live && ELEC.drivesMoving()) { d.clock = clockShown(); if (CLOCK.on) d.drives = [...CLOCK.on]; d.rate = CLOCK.rate; if (CLOCK.hold.size) d.held = [...CLOCK.hold].map(([k, { id, v }]) => [k, { id, v }]); } return JSON.stringify(d); }
const FRESH_MS = 250;
/* Asks the worker for a job; resolves with its answer, or null if it was replaced or
   abandoned, and rejects if the worker failed (the caller then does it on the page). proj: the bench as it stood for the
   trace on show, where that is behind the bench (TW.proj) */
export function fwRequest(kind, slot, args, proj) {
  return new Promise((resolve, reject) => {
    // (a study's own: what the page asks for of the bench on show neither replaces it nor stops it)
    if (STUDY.step) slot = 'study|' + slot;
    const L = fwLane(slot);
    // (the worker given up on since this was decided on: done on the page instead, not left waiting for a worker that will
    // never come, the activity bar saying it is at work for ever)
    if (!laneWorker(L)) { reject(new Error('no field worker')); return; }
    // (nor for a bench that cannot be sent)
    try { proj = proj || fwProject(); } catch (err) { fwGiveUp(err); reject(err); return; }
    const job = { kind, slot, args: args || {}, generation: loadGen, proj, trace: lastTrace, resolve, reject, passed: midDrag() };
    const k = L.queue.findIndex(j => j.slot === slot);
    if (k >= 0) { L.queue[k].resolve(null); L.queue.splice(k, 1); }
    L.queue.push(job);
    // mid-drag each step replaces the last: the worker gets the one where the drag ends. The bench's own field runs on
    // through the drag, one place after another, each finished before the next is asked for (ui/heavy.js schedulePop)
    if (midDrag()) { lanePump(L); return; }
    // (one only just begun is given a quarter of a second, as it may be done by then; no more: a servo's loop asked for by a
    // number half typed was left to its half a minute, its answer shown first, before the one for the whole number was begun)
    const on = L.busy, age = on ? performance.now() - on.t0 : 0;
    if (on && on.slot === slot) {
      if (on.passed || age > FRESH_MS) fwStop(L);
      else setTimeout(() => { if (L.busy === on && !midDrag() && L.queue.some(j => j.slot === slot)) { fwStop(L); lanePump(L); } }, FRESH_MS - age);
    }
    lanePump(L);
  });
}
/* a job no longer wanted (its answer is at hand): out of the queue, or stopped if it is the one running */
export function fwDrop(slot) {
  const L = fwLane(slot), k = L.queue.findIndex(j => j.slot === slot);
  if (k >= 0) L.queue.splice(k, 1)[0].resolve(null);
  if (L.busy && L.busy.slot === slot) { fwRestart(L); lanePump(L); }
}
/* The bench's accuracy set: every field under way or waiting is of the old one, and is dropped, each asked for again at the
   new. (A screen's was let finish, a Fine field's many seconds, before the one wanted began.) A study's own are left. */
const FIELD_SLOT = /^(bench$|vol3d$|closeup|(screen|strehl|screentrap|detector|face|ccd):)/;
export function fwFieldsDrop() {
  for (const L of [FW, FW2]) {
    const old = L.queue.filter(j => FIELD_SLOT.test(j.slot));
    L.queue = L.queue.filter(j => !old.includes(j));
    for (const j of old) j.resolve(null);
    if (L.busy && FIELD_SLOT.test(L.busy.slot)) { fwRestart(L); lanePump(L); }
  }
  popScreenState.jobs.clear();
}
export const midDrag = () => !!(typeof drag !== 'undefined' && drag && drag.started && /^(move|rotate|grip|bend)$/.test(drag.mode));
function lanePump(L) {
  // A new file may reuse part IDs. Treat old requests as abandoned, including queued ones.
  while (L.queue.length && L.queue[0].generation !== loadGen) L.queue.shift().resolve(null);
  // (in a drag the bench's field, and a camera's exposure, which asks for one at a time itself: engines/ccd.js)
  const at = midDrag() ? L.queue.findIndex(j => j.slot === 'bench' || j.kind === 'ccd') : 0;
  if (L.busy || !L.queue.length || at < 0 || !laneWorker(L)) return;
  const job = L.queue.splice(at, 1)[0];
  L.busy = job; job.t0 = performance.now(); job.id = ++L.seq;
  const msg = { id: job.id, kind: job.kind, args: job.args, mods: modDelta(L.w) };
  if (job.proj !== L.sent) { msg.proj = job.proj; L.sent = job.proj; }
  if (L === FW2) clearTimeout(FW2.idle);
  L.w.postMessage(msg);
}
export function fwPump() { lanePump(FW); lanePump(FW2); }
function fwReply(L, e) {
  const m = e.data, job = L.busy;
  if (!job || job.id !== m.id) return;
  if (m.prog) { job.prog = m.prog; return; }     // (how far its field run is, for the bar)
  if (m.part) { (job.parts || (job.parts = [])).push(...m.part); return; }     // (some of a large run's fields, ahead of it: worker/main.js fwPackParts)
  L.busy = null;
  if (job.generation !== loadGen) job.resolve(null);
  else {
    if (!m.ok) { console.warn('JEKray field worker:', m.err); job.reject(new Error(m.err)); fwFail(m.err); return; }
    if (m.cav && m.cav.length) fwCavities(m.cav, job.trace);
    if (job.parts) for (const [i, F0] of job.parts) m.out.R.segs[i].F0 = F0;
    job.resolve(m.out);
  }
  lanePump(L);
  if (L === FW2 && !FW2.busy && !FW2.queue.length) { clearTimeout(FW2.idle); FW2.idle = setTimeout(() => { if (!FW2.busy && !FW2.queue.length && FW2.w) { FW2.w.terminate(); FW2.w = null; FW2.sent = null; } }, 60000); }
}
/* The worker traced a different bench from the page's: it happens in passing (a change
   between asking and answering) and the answer is simply dropped; if it keeps happening,
   something is wrong, and the page takes the work back */
export function fwMismatch(same) {
  FW.mismatch = same ? 0 : (FW.mismatch || 0) + 1;
  if (FW.mismatch > 4) { console.warn('JEKray field worker: its trace keeps differing from the page\u2019s; working on the page instead'); fwFail('trace mismatch'); }
}
/* The running job is out of date. The bench's field is worked out a slice at a time and hears that it is (worker/main.js):
   the worker stays, warm and with the steps it keeps, and answers in a moment; one that has not by then, and any other
   job, is stopped by starting a fresh worker for what is waiting. passed: asked for in a drag, of a place since passed */
const STOP_MS = 400;
function fwStop(L) {
  const job = L.busy;
  if (job.kind !== 'bench') { fwRestart(L); return; }
  if (job.stopped) return;
  job.stopped = true;
  L.w.postMessage({ cancel: job.id });
  setTimeout(() => { if (L.busy === job) { fwRestart(L); lanePump(L); } }, STOP_MS);
}
/* the running job is out of date: drop it and start a fresh worker for what is waiting */
function fwRestart(L) {
  const job = L.busy;
  L.busy = null;
  if (L.w) L.w.terminate();
  L.w = null; L.sent = null;
  if (job) job.resolve(null);
}
/* An error on the way to a worker's answer or in taking it up, whatever threw: the worker is asked for nothing more, and the
   page does the work itself. Every request's catch calls it before what was asked for is let be asked for again: the bench
   being as it was, it would fail as it did, and a panel that asked at each failure asked without end and killed its tab.
   (What an answer has drawn, hooks.answered, is drawn after it: a fault in a panel is no fault of the worker's) */
export function fwGiveUp(err) {
  if (FW.failed) return;
  console.warn('JEKray field worker: working on the page instead:', err);
  fwFail(String(err && err.message || err));
}
/* the worker cannot be relied on: every job waiting is handed back, to be done on the page */
function fwFail(msg) {
  FW.failed = true;
  const all = [];
  for (const L of [FW, FW2]) {
    if (L.w) L.w.terminate();
    L.w = null; L.sent = null;
    all.push(L.busy, ...L.queue);
    L.busy = null; L.queue = [];
  }
  for (const j of all.filter(Boolean)) j.reject(new Error(msg));
}

export function fwUnpackRun(R, beams) {
  for (const sg of R.segs) {
    // (of a mean over several moments: that moment's beam, meeting what the page's own in its place does)
    const b0 = beams[sg.own ? sg.own.at : sg.i];
    sg.b = sg.own ? Object.assign({}, b0 && b0.src === sg.own.b.src && b0.endEl === sg.own.b.endEl ? b0 : null, sg.own.b) : b0; sg.src = getEl(sg.src);
    // (a sweep's kept step: a 2D leg without its samples has no light to ask for, see fieldSlim)
    if (sg.F0.slim) { sg.leg = null; R.slim = true; continue; }
    sg.leg = sg.eng === '2d' ? popLeg2(sg.F0) : popLeg(sg.F0);
  }
  return R;
}
/* The cavities' steady states the worker solved, by the trace they were solved for: a sweep's steps come back as the very
   traces kept for them (engines/trace.js traceStore), and a step played again takes its cavities from here rather than
   asking the worker again (ui/panel-cavity.js cavityLater). Kept while the trace is. */
export const cavByTrace = stepCav;                 // (kept with the sweeps' steps: engines/sweep-store.js)
function fwCavities(list, trace) {
  const fix = r => { if (r) r.at = cavAtOf(r.H, r.m, r.beta); return r; };
  const got = list.map(c => [c.k, { eng: c.eng, delta: c.delta, mode: c.mode, launch: c.launch, scale: c.scale, trace, res: fix(c.res), others: c.others.map(o => ({ delta: o.delta, launch: o.launch, mode: o.mode, scale: o.scale, res: fix(o.res) })) }]);
  if (trace) { const M = cavByTrace.get(trace) || new Map(); for (const [k, v] of got) M.set(k, v); cavByTrace.set(trace, M); }
  // (one for a trace the bench has moved on from is kept for it, not shown)
  if (trace !== lastTrace) return;
  for (const [k, v] of got) cavSolved.set(k, v);
  syncPanel();
}

/* The trace worker: a second copy of the script that only traces. A bench slower to trace
   than TRACE_ASYNC_MS is traced there while something is dragged or a sweep plays: the page
   sends the bench as it now stands, takes up the whole trace that comes back (traceBehind: the light drawn and read as
   it was a moment ago, a trace old), and asks again with whatever has changed meanwhile (never more than one trace in
   flight). Once a drag's light has gone to the worker it stays there, however quick a trace of it turns out (the worker
   and the page are not equally fast), and the last of it, let go of, is the worker's too wherever its answer can be taken
   as the page's own: traced here it held the page as the hand let go. While a sweep plays the page traces every so often
   where the worker's cannot be read, so readouts keep following. */
const TRACE_ASYNC_MS = 30;
// (a part dragged while sweeps play: every frame's light is a new one, and with the drawing beside it must fit a thirtieth
// of a second. At 30 a bench whose light takes about that went to and fro between the page and the worker)
const TRACE_BOTH_MS = 12;
const TRACE_HELD_MS = 75;                        // (a trace that would hold the page: ui/sweeps.js REF_HERE_MS)
const asyncMs = () => (playing.size && midDrag() ? TRACE_BOTH_MS : TRACE_ASYNC_MS);
// (the light changed: what reading the last one's screens took says nothing of this one, and its first trace is not to wait
// for a worker while the page shows no light)
const litMs = () => (traceOther() ? lastTraceMs : lightMs());
const TRACE_FULL_MS = 150;          // a bench slower than this is traced in full in the worker too, once let go of
const TRACE_NEW_PARTS = 4;           // so many parts more than the last trace had, and how long that took says nothing of this one: in the worker too
export const TW = { w: null, failed: false, busy: false, want: null, n: 0, lastSync: 0, timer: null, full: null, refused: null, sentScat: new Map(), of: 0, sound: true, parts: Infinity, away: false };
// (of: when the bench stood as the trace shown has it; sound: whether that trace may be read, not only drawn; parts: how many
// were on the bench at its last trace; away: the drag's light is the worker's, and stays so until the bench is caught up with)
// While dragging we may show the preceding trace, but only within the same project.
function syncTraceProject() {
  if (TW.generation === loadGen) return;
  TW.generation = loadGen;
  TW.want = TW.full = TW.refused = null; TW.away = false; TW.parts = Infinity;
  // (the light of the file before is none of this one's: nothing is shown until its own is traced)
  if (!String(lastTraceKey).startsWith(loadGen + '|')) { setLastTrace({ rays: [], screens: {} }); setLastTraceKey(null); }
  TW.sentScat.clear();
}
function traceWorker() {
  if (TW.w) return TW.w;
  if (TW.failed || TEST_MODE || !WORKERS_OK) return null;
  try {
    TW.w = newAppWorker();
    TW.w.onmessage = e => traceReply(e.data);
    TW.w.onerror = e => { e.preventDefault(); TW.failed = true; TW.sentScat.clear(); if (TW.w) TW.w.terminate(); TW.w = null; TW.busy = false; requestRender(); };
  } catch (err) { TW.failed = true; return null; }
  return TW.w;
}
/* the trace worker's answer */
export function traceReply(d) {
  const job = TW.busy;
  if (!job || job.id !== d.id) return;
  if (d.prog) return;                            // (how far a servo's loop in it is: the answer is still to come)
  TW.busy = false;
  syncTraceProject();
  if (job.generation !== loadGen) { twPump(); return; }
  if (d.ok && d.out.any) adoptAny(d.out, d.cav, job);
  else if (d.ok && d.out.full) adoptTrace(d.out, job);
  else if (d.ok) takeBehind(job, d.out);
  else { console.warn('JEKray trace worker:', d.err); TW.failed = true; TW.w.terminate(); TW.w = null; }
  requestRender();
  twPump();
}
/* A bench whose light a drag will want of the worker has it started, and its script made into a Blob, while the page has
   nothing to do: begun in the drag they took its first moved frame, and its light came a start-up later */
let warming = false;
function warmTracer() {
  if (warming || TW.w || TW.failed || TEST_MODE || !WORKERS_OK || !(lightMs() > TRACE_ASYNC_MS || bodiesOn()) || typeof window.requestIdleCallback !== 'function') return;
  warming = true;
  window.requestIdleCallback(() => { warming = false; if (!midDrag()) traceWorker(); }, { timeout: 2000 });
}
function twPump() {
  if (TW.busy || !TW.want || !traceWorker()) return;
  // (the bench as it is sent, for its trace to be taken up as it stood: traceBehind)
  TW.busy = { id: ++TW.n, generation: loadGen, was: TW.want.was, t0: TW.want.t0, proj: TW.want.proj, held: TW.want.held, key: TW.want.key };
  // (held: traced with its particles' scattered light held, as the page has it while a sweep's is being solved)
  // (cavx: the experimental setting an answer's key has in it: without it the worker knows none of those it is sent)
  const args = { key: TW.want.key, figs: figIds(), held: TW.want.held, cavx: cavExperimental() };
  if (TW.want.any || !TW.want.full) {
    // the particles' answers the page has and the worker has not had yet (it keeps them from one job to the next)
    args.scat = traceAnswers().filter(([id, k]) => TW.sentScat.get(id) !== k);
    for (const [id, k] of args.scat) TW.sentScat.set(id, k);
  }
  TW.w.postMessage({ id: TW.busy.id, kind: TW.want.any ? 'fullany' : TW.want.full ? 'full' : 'trace', proj: TW.want.proj, args, mods: modDelta(TW.w) });
  TW.want = null;
}
/* the screens on show, whose figures the bench draws beside them: worked out where the light is traced (engines/screen-stats.js) */
export const figIds = () => project.elements.filter(e => e.type === 'screen' && onTab(e)).map(e => e.id);
/* A screen or a photodiode the bench's light lands on in many beams (a laser's hundreds of passes) takes seconds to sum: what
   it shows is asked of the worker, and until it comes its panel says it is being worked out. True while it is waited for. One
   asked for is given up when the bench changes (figsDrop); while sweeps play, one at a time, each kept with its own step's
   trace. The page does it itself where there is no worker, and for a study or a script, which read as they go. */
const FIG_BEAMS = 60;
const FIGS = { T: null, bad: null };
export function figWaits(el) {
  const T = lastTrace;
  if (el && el.type === 'screen' && steadyWaits()) return true;
  if (!el || el.type !== 'screen' && el.type !== 'detector' || STUDY.step || FIGS.bad === T || !facesOf(el).some(f => figWork(f) >= FIG_BEAMS)) return false;
  if (FIGS.T === T || FIGS.T && playing.size) return true;
  if (!laneWorker(fwLane('figs'))) return false;
  // (the light on show is of a bench since changed: its own is on the way, and its figures with it)
  if (lastTraceKey !== traceKeyNow()) return true;
  FIGS.T = T;
  const over = () => { if (FIGS.T === T) FIGS.T = null; }, ids = figIds(), was = JSON.stringify(el);
  const dets = withDiodes(project.elements).filter(e => e.type === 'detector' && onTab(e) && figWork(e) >= FIG_BEAMS).map(e => ({ id: e.id, key: readingKey(e) }));
  fwRequest('figs', 'figs', { ids, dets }).then(out => {
    over();
    if (out && out.beams === (T.beams || []).length) {
      figsKeep(T, out.figs, out.ms);
      for (const { key, reading } of out.dets) readingKeep(T, key, reading);
    } else if (out) FIGS.bad = T;
    if (T !== lastTrace) return;
    // (not among what came, the bench being the same: read here, not asked for without end)
    if (out && JSON.stringify(el) === was && facesOf(el).some(f => figWork(f) >= FIG_BEAMS)) FIGS.bad = T;
    requestRender(); syncPanel();
  }, () => { over(); FIGS.bad = T; requestRender(); syncPanel(); });
  showActivityNow();
  return true;
}
/* the bench has changed: its old light's figures are given up */
function figsDrop() { if (FIGS.T && !playing.size) { FIGS.T = null; fwDrop('figs'); } }
/* How far behind the bench the light on show is, and so whether the figures beside it are to be dimmed (ui/panel.js): a
   trace a moment old is read as it is, as it follows the hand; one the bench has left for longer, or that only shows the
   light, is dimmed until the bench's own is in */
const BEHIND_MS = 300;
export const lightBehind = () => !TW.sound || performance.now() - TW.of > BEHIND_MS;
/* what is read from the trace on show, read now, while the parts stand where it has them: the panels' figures, and each
   screen's, whose curve the bench draws beside it (kept with the trace: engines/screen-stats.js) */
function readNow() {
  for (const id of figIds()) if (!figWaits(getEl(id))) screenStats(getEl(id));
  updateReadouts();
}
/* a trace of the bench as it stood when the worker was sent it: drawn and read until the next */
function takeBehind(job, out) {
  TW.n++;
  // (the bench traced here, or its kept step taken up, since it was sent: the light on show is the later)
  if (lastTraceKey !== null && (lastTraceKey === traceKeyNow() || TW.of > job.t0 && !TW.proj)) return;
  // (a part put on or taken off meanwhile, an Undo: the light is not this bench's, and its own is on the way)
  if (!out.T || !job.was || job.was.length !== project.elements.length || job.was.some(([e], i) => project.elements[i] !== e)) return;
  TW.sound = traceBehind(out.rest, out.T, out.ms, out.V, job.was, sound => { if (sound) readNow(); }, job.held);
  TW.of = job.t0; TW.proj = TW.sound ? job.proj : null;
}
/* A full trace from the worker, taken as this page's own if the bench is still as it was
   when it was asked for; otherwise shown until the next one, asked for already (a part dragged in 3D) */
function adoptTrace(out, job) {
  TW.n++;
  // (one whose surfaces could not be told, surfsNoted, is not asked for again: the page traces that bench itself)
  if (!out.T) { TW.full = null; TW.refused = out.key; return; }
  if (out.key !== traceKeyNow()) { takeBehind(job, out); return; }
  statsCache.clear(); diffCache.clear(); binCache.clear();
  setLastTrace(surfsBack(out.T)); scatPics(out.T);
  setLastTraceKey(out.key); setLastTraceMs(out.ms); setTraceCount(traceCount + 1); setTraceTaken(traceTaken + 1);
  TW.full = null;
  afterTrace();
  syncPanel();
}
/* A full trace from the worker of a bench with more than free-space parts (fibres, circuits, imported bodies, particles):
   taken as this page's own when it is for the bench as it now is (adoptTraceFrom checks it, and that its particles'
   answers are the page's); one it will not take is not asked for again for that bench, which the page traces itself */
function adoptAny(out, cav, job) {
  TW.n++;
  // (the bench has moved on and its own is asked for already: that ask stands)
  if (TW.full === out.key) TW.full = null;
  // (one asked for before a sweep began or a drag started is dropped: the sweep's steps are its own, kept or traced)
  if (out.key !== traceKeyNow() && !midDrag() && !playing.size) { if (out.T) takeBehind(job, out); return; }
  if (out.key !== traceKeyNow() || midDrag() || (typeof playing !== 'undefined' && playing.size > 0)) return;
  if (!adoptTraceFrom(out.rest, out.T, out.ms, out.V)) { TW.refused = out.key; return; }
  if (cav && cav.length) fwCavities(cav, lastTrace);
  syncPanel();
}
/* Whether a sweep's step just set is to be traced by the worker, the parts drawn at once and their light as it comes
   (traceLater), rather than on the page: a bench slow to trace, no trace of the step to hand, its steps being traced
   ahead or about to be (TRACES). One not traced ahead is traced here and kept, so that its next cycle has it. Not while
   the page is tracing the first steps itself (cold). A rendered cycle's step whose light is not to hand (a particle's
   answer came after the step was rendered) is the worker's where it would hold the page: that cycle waits for each step's
   light (sampleShown), so none is passed by. Nor where the worker's trace could not be read; a part dragged as the
   sweep plays always is, as its light then follows the hand */
export function traceWaits() {
  if (firstSteps()) return !traceAtHand() && !!traceWorker();
  if (!(litMs() > asyncMs()) || !(midDrag() || traceAdoptable() && (TRACES.run ? !TRACES.run.cold : TRACES.edited || lightMs() > TRACE_HELD_MS && renderedPeriod() > 0))) return false;
  return !traceAtHand() && !!traceWorker();
}
// (an imported body: how long the last trace took says nothing of the next, where a beam now lands on one and its shadow is
// to be worked out, some tens of ms for each of its planes)
export const bodiesOn = () => project.elements.some(e => e.type === 'stl' && e.mesh);
// (so with the first steps of a sweep, played before any worker has traced one ahead: taken to be as quick as the bench at rest,
// 20 ms, one that brought a beam onto a mount held the page for 160 to 500)
const firstSteps = () => !!(TRACES.run && TRACES.run.cold && playing.size && !midDrag() && bodiesOn() && traceAdoptable());
const slowTrace = () => TW.away || lightMs() > TRACE_FULL_MS || project.elements.length >= TW.parts + TRACE_NEW_PARTS || bodiesOn();
const fullOffloadAny = () => slowTrace() && traceAdoptable();
const fullOffload = () => slowTrace() && !(project.fibres || []).length && !VSRC.size && project.elements.every(e => TW_FREE.has(e.type));
/* Brings the trace up to date, or has it brought up to date in the background; true while
   what is drawn comes from the background (the full trace is behind the bench) */
export function traceLater() {
  syncTraceProject();
  // (the bench as it physically stands, before its key is taken: a worker sent the bench brings a mounted optic within its
  // holder's reach and its holder to it, as traceScene does, and its answer must be for the bench the page holds)
  applyHolders();
  const key = traceKeyNow();
  if (key !== lastTraceKey) figsDrop();
  // (a full trace still asked for is wanted no more: left standing where the page had traced the last place itself, its bar went
  // on with nothing at work)
  const caughtUp = () => {
    warmTracer(); if (!midDrag()) TW.away = false;
    TW.of = performance.now(); TW.sound = true; TW.proj = null; TW.parts = project.elements.length;
    TW.full = null; if (TW.want && TW.want.full) TW.want = null;
    return false;
  };
  // (with the particles' pictures ticked now, as traceScene has it)
  if (key === lastTraceKey && lastTrace.beams && traceHasPics(lastTrace)) { scatPics(lastTrace); return caughtUp(); }
  const dragging = midDrag(), anim = typeof playing !== 'undefined' && playing.size > 0, now = performance.now();
  const bg = (dragging && TW.away || (dragging || anim) && litMs() > asyncMs() || firstSteps() && !traceAtHand()) && traceWorker();
  if (bg && dragging) TW.away = true;
  // (let go of, with the worker on this very bench already: the trace on its way is taken as the bench's own)
  if (!dragging && !anim && TW.away && TW.busy && TW.busy.key === key) { showActivityNow(); return true; }
  // a slow bench let go of: the full trace too is done in the worker, and the page carries on
  if (!dragging && !anim && TW.refused !== key && fullOffload() && traceWorker()) {
    if (TW.full !== key) { TW.full = key; TW.want = { key, proj: fwProject(), full: true, was: benchPose(), t0: now }; twPump(); showActivityNow(); setTimeout(() => requestRender(), BEHIND_MS + 10); }
    return true;
  }
  // the same for a slow bench with fibres, circuits, imported bodies or particles on it
  if (!dragging && !anim && TW.refused !== key && fullOffloadAny() && !traceAtHand() && traceWorker()) {
    if (TW.full !== key) { TW.full = key; TW.want = { key, proj: fwProject(), full: true, any: true, was: benchPose(), t0: now }; twPump(); showActivityNow(); setTimeout(() => requestRender(), BEHIND_MS + 10); }
    return true;
  }
  // a sweep's readouts follow it, read from each trace as it comes; from a full trace here every so often only where the
  // worker's cannot be read (a laser's gain settling, a mod's part)
  if (!bg || (!dragging && !traceAdoptable() && now - TW.lastSync > Math.max(500, 6 * lightMs()))) { traceScene(); TW.lastSync = now; return caughtUp(); }
  TW.want = { key, proj: fwProject(), was: benchPose(), t0: now, held: hooks.scatHeld() }; TW.full = null;
  twPump();
  // once the dragging or playing stops, trace in full (nothing else may ask for a redraw)
  clearTimeout(TW.timer);
  TW.timer = setTimeout(() => requestRender(), BEHIND_MS + 10);
  return true;
}

/* The worker's side: load the bench when it changes, trace it, run the job, answer */
