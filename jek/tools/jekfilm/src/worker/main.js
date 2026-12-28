import { filmJob, jobWords } from '../core/film-jobs.js';

/* ==========================================================================
   The worker's side: one piece of work at a time (core/film-jobs.js), gone through without a pause, as the page ends it by
   ending the worker. Message in: { kind, film, opts }; out: { words } now and then, how far it has come, and at the end
   { out } or { err }.
   ========================================================================== */
export function workerMain() {
  self.onmessage = e => {
    const { kind, film, opts } = e.data;
    try {
      const steps = filmJob(kind, film, opts);
      let s, told = performance.now();
      while (!(s = steps.next()).done) { const t = performance.now(); if (t - told > 150) { told = t; self.postMessage({ words: jobWords(kind, s.value) }); } }
      self.postMessage({ out: s.value });
    } catch (err) { self.postMessage({ err: String((err && err.message) || err) }); }
  };
}
