import { APP_SRC, DEV_WORKER } from '../../../shared/core/runtime.js';
import { workerShim } from '../../../shared/worker/shim.js';
import { filmJob, jobWords } from '../core/film-jobs.js';

/* ==========================================================================
   The page's side of the work that takes its time: asked for, told of as it goes, and stopped by ending the worker. The
   worker is this same script run with the shared shim in front (on the dev page, the modules as a module worker), kept for
   the next time. Where none can be started (an old browser, a page's policy) the work is done on the page, a few
   hundredths of a second at a time with the page free between.
   ========================================================================== */
const SW = { w: null, failed: false };
function searchWorker() {
  if (SW.w || SW.failed) return SW.w;
  try {
    if (!APP_SRC) SW.w = new Worker(DEV_WORKER, { type: 'module' });
    else { const url = URL.createObjectURL(new Blob(['(' + workerShim + ')();\n', APP_SRC], { type: 'text/javascript' })); SW.w = new Worker(url); URL.revokeObjectURL(url); }
  } catch (err) { SW.failed = true; }
  return SW.w;
}
const endWorker = () => { if (SW.w) SW.w.terminate(); SW.w = null; };
async function onPage(kind, film, opts, tell, over) {
  const steps = filmJob(kind, film, opts);
  for (;;) {
    await new Promise(r => setTimeout(r, 0));
    if (over()) return null;
    const t = performance.now();
    let s;
    do { s = steps.next(); if (s.done) return s.value; } while (performance.now() - t < 40);
    tell(jobWords(kind, s.value));
  }
}
/* one piece of work: kind (core/film-jobs.js) on a copy of the coating as plain data, opts what it is to go by; tell(words) now and then. Gives
   { result: a promise of what it came to, null once stopped, stop() } */
export function searchRun(kind, film, tell, opts) {
  let over = false, done, failed;
  const result = new Promise((res, rej) => { done = v => { over = true; res(v); }; failed = err => { over = true; rej(err); }; });
  const here = () => { onPage(kind, film, opts, tell, () => over).then(done, failed); }, w = searchWorker();
  if (!w) here();
  else {
    w.onmessage = e => { const m = e.data; if (m.words) tell(m.words); else if (m.err) failed(new Error(m.err)); else done(m.out); };
    // (it could not be started: the page does it, now and from now on)
    w.onerror = e => { e.preventDefault(); endWorker(); SW.failed = true; if (!over) here(); };
    w.postMessage({ kind, film, opts });
  }
  return { result, stop() { if (over) return; endWorker(); done(null); } };
}
