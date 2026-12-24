import { APP_SRC, DEV_WORKER } from '../../../shared/core/runtime.js';
import { workerShim } from '../../../shared/worker/shim.js';
import { KERNEL_DIR } from '../core/doc.js';
import { cadRun, loadCad } from '../worker/main.js';

/* ==========================================================================
   The page's side of the kernel worker: requests as promises, one at a time in order. A regeneration still
   waiting is replaced by a newer one (the last wins), so typing in a field never queues up stale models. The
   worker is this same script run with JEKray's shim in front (on the dev page, the modules as a module worker).
   A worker that stops is started again and given its request once more; if it stops again before answering one, or
   none can be made, the kernel runs on the page instead (the same code), and the page says so (KW.say). A
   regeneration can be ended (kernelStop): its worker is, and the next request starts another.
   ========================================================================== */
export const KW = { w: null, failed: false, seq: 0, queue: [], busy: null, local: null, loads: 0, fails: 0, last: null, cold: false, step: null, say: null };
/* what the kernel says when it is past going on with (its memory spent, or a fault in it): it answers nothing after */
const KW_DEAD = /memory access out of bounds|out of memory|unreachable|Aborted\(|table index is out of bounds|Cannot enlarge memory/i;
const kernelBase = () => new URL(KERNEL_DIR, location.href).href;
function cadWorker() {
  if (KW.w || KW.failed) return KW.w;
  try {
    let w;
    if (!APP_SRC && DEV_WORKER) w = new Worker(DEV_WORKER, { type: 'module' });
    else if (APP_SRC) { const url = URL.createObjectURL(new Blob(['(' + workerShim + ')();\n', APP_SRC], { type: 'text/javascript' })); w = new Worker(url); URL.revokeObjectURL(url); }
    else throw new Error('no worker source');
    w.onmessage = kwReply;
    w.onerror = e => { e.preventDefault(); kwFail(e.message || 'the kernel worker stopped'); };
    KW.w = w;
  } catch (err) { KW.failed = true; KW.w = null; if (KW.say) KW.say(); }
  return KW.w;
}
/* ask the kernel: kind ('regen', 'refs', 'measure', 'step', 'stl', 'project'), its arguments. slot 'regen'
   requests replace one another while waiting (the one replaced resolves null) */
export function kernelAsk(kind, args, slot) {
  return new Promise((resolve, reject) => {
    const job = { kind, args: Object.assign({ base: kernelBase() }, args || {}), slot, resolve, reject };
    if (slot) { const k = KW.queue.findIndex(j => j.slot === slot); if (k >= 0) { KW.queue[k].resolve(null); KW.queue.splice(k, 1); } }
    KW.queue.push(job);
    kwPump();
  });
}
/* is a request of this slot waiting or being worked on (a regeneration still to come back) */
export const kernelHas = slot => !!(KW.busy && KW.busy.slot === slot) || KW.queue.some(j => j.slot === slot);
/* a document as it is now (a file brought in, which nothing changes, not copied again) */
const docCopy = d => (d && Array.isArray(d.features) ? Object.assign(JSON.parse(JSON.stringify(Object.assign({}, d, { features: [] }))), { features: d.features.map(f => (typeof f.data === 'string' ? Object.assign(JSON.parse(JSON.stringify(Object.assign({}, f, { data: '' }))), { data: f.data }) : JSON.parse(JSON.stringify(f)))) }) : d);
function kwPump() {
  if (KW.busy || !KW.queue.length) return;
  let job = KW.queue.shift();
  // a new kernel knows no model: the one on the page is made in it before anything is asked about it
  if (KW.cold && KW.last && job.kind !== 'regen') { KW.queue.unshift(job); job = { kind: 'regen', args: KW.last, resolve() {}, reject() {} }; }
  if (job.kind === 'regen') { KW.cold = false; if (job.args !== KW.last) job.args = Object.assign({}, job.args, { doc: docCopy(job.args.doc) }); }
  KW.busy = job; job.id = ++KW.seq;
  const w = cadWorker();
  if (w) { w.postMessage({ id: job.id, kind: job.kind, args: job.args }); return; }
  // no worker: on the page, a moment later so the page can draw first
  setTimeout(async () => {
    try { const K = await loadCad(job.args.base); kwDone(job, { out: cadRun(K, job.kind, job.args) }); }
    catch (err) { kwDone(job, { error: err.message || String(err) }); }
  }, 0);
}
function kwDone(job, m) {
  if (KW.busy !== job) return;
  KW.busy = null; KW.fails = 0;
  if (job.kind === 'regen' && !m.error) KW.last = job.args;
  if (m.error) job.reject(new Error(m.error)); else job.resolve(m.out);
  kwPump();
}
function kwReply(e) {
  const m = e.data || {}, job = KW.busy;
  if (e.target !== KW.w || !job || m.id !== job.id) return;
  if (m.step) { if (KW.step) KW.step(m.step, job); return; }
  if (m.error && KW_DEAD.test(m.error)) kwFail(m.error); else kwDone(job, m);
}
function kwEnd() { try { KW.w.terminate(); } catch (err) { /* gone */ } KW.w = null; KW.cold = true; }
function kwFail(msg) {
  const job = KW.busy;
  kwEnd(); KW.busy = null;
  if (++KW.fails > 1) { KW.failed = true; if (KW.say) KW.say(msg); }
  if (job) KW.queue.unshift(job);
  kwPump();
}
/* the request being worked on ended, by ending the worker (nothing else stops the kernel part way): it is refused, as
   stopped; what waits goes to a new worker. False where there is nothing to end, or the kernel is on the page. */
export function kernelStop() {
  const job = KW.busy;
  if (!job || !KW.w) return false;
  kwEnd(); KW.busy = null;
  job.reject(Object.assign(new Error('stopped'), { stopped: true }));
  kwPump();
  return true;
}
export const kernelBusy = () => !!KW.busy || KW.queue.length > 0;
