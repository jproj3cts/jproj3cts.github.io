/* How long the diffracted field takes on the example benches, a step of a sweep at a time: what there is to gain
   from a change to the field engines, measured before and after on the same benches. Not a test (nothing is asserted;
   test/run.mjs does not run it):

     node test/field-timing.mjs [part of a demo's name] [repeats, the best taken: 2]

   For each bench with a Gaussian source, one thread, the steps kept between runs (popStepCache) emptied first, as for
   a step that changes the light from the source on:
     trace       the rays and beams
     propagate   the field carried through the tree (the bench's run, less what it takes once every step is kept)
     draw        the bench's picture of it (the run again with every step kept, no slices kept: popSliceCache)
     ideal       each screen's aberration-free twin, behind its Strehl ratio (its screens, less the same again kept)
     figures     each screen's map and figures (its screens with every step kept)
   A sweep's step on the page is these on one of its render workers; steps before the swept part are kept. While a
   sweep plays the ideal is left out (the Strehl ratio is filled in on pause): that is the last column, playing. */
import fs from 'node:fs';
import { workerShim } from '../../shared/worker/shim.js';
globalThis.self = globalThis; globalThis.location = { hostname: '', hash: '', search: '', href: '' };
globalThis.ImageData = class { constructor(a, b, c) { if (typeof a === 'number') { this.width = a; this.height = b; this.data = new Uint8ClampedArray(a * b * 4); } else { this.data = a; this.width = b; this.height = c || a.length / 4 / b; } } };
workerShim();
const STATE = await import('../src/state/project.js'), ELS = await import('../src/state/elements.js'), TRACE = await import('../src/engines/trace.js');
const BT = await import('../src/engines/beam-tree.js'), DIF = await import('../src/engines/diffraction.js');
const DEMOS = new URL('../../demos/', import.meta.url), now = () => performance.now();
const only = process.argv[2] || '', reps = +(process.argv[3] || 2);
const rows = [];
for (const f of fs.readdirSync(DEMOS).filter(n => n.endsWith('.jekray') && n.includes(only))) {
  try {
    ELS.loadProject(JSON.parse(fs.readFileSync(new URL(f, DEMOS), 'utf8'))); TRACE.setLastTraceKey(null);
    let t = now(); TRACE.traceScene(); const trace = now() - t;
    const srcs = BT.popSources(); if (!srcs.length) continue;
    const beams = TRACE.lastTrace.beams;
    const noSlices = () => { BT.popSliceCache.map.clear(); BT.popSliceCache.bytes = 0; };
    const clear = () => { BT.popStepCache.map.clear(); BT.popStepCache.bytes = 0; noSlices(); };
    const screens = () => { let n = 0; for (const el of STATE.project.elements.filter(e => e.type === 'screen')) { const J = DIF.popScreenPrep(el); if (!J) continue; DIF.popDiffraction(el, BT.popRun(beams, J.srcs, { keep: J.keep })); n++; } return n; };
    let cold = Infinity, kept = Infinity, s1 = Infinity, s2 = Infinity, n = 0;
    for (let i = 0; i < reps; i++) {
      clear(); t = now(); BT.popRun(beams, srcs, { draw: true }); cold = Math.min(cold, now() - t);
      t = now(); n = screens(); s1 = Math.min(s1, now() - t);
      t = now(); screens(); s2 = Math.min(s2, now() - t);
      noSlices(); t = now(); BT.popRun(beams, srcs, { draw: true }); kept = Math.min(kept, now() - t);
    }
    rows.push({ f: f.replace('.jekray', ''), beams: beams.length, trace, prop: Math.max(0, cold - kept), draw: kept, n, ideal: Math.max(0, s1 - s2), fig: s2, all: trace + cold + s1 });
  } catch (err) { rows.push({ f, err: String(err.message).slice(0, 90) }); }
}
rows.sort((a, b) => (b.all || 0) - (a.all || 0));
const c = (v, w = 9) => String(typeof v === 'number' ? v.toFixed(0) : v).padStart(w);
console.log('bench'.padEnd(26) + c('beams', 6) + c('trace') + c('propagate', 10) + c('draw') + c('screens') + c('ideal') + c('figures') + c('a step') + c('playing') + '   (ms)');
for (const r of rows) console.log(r.err ? r.f + ': ' + r.err : r.f.padEnd(26) + c(r.beams, 6) + c(r.trace) + c(r.prop, 10) + c(r.draw) + c(r.n) + c(r.ideal) + c(r.fig) + c(r.all) + c(r.all - r.ideal));
