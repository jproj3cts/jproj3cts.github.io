/* The sweeps' clock against real time (ui/optimise.js tick), its frames given by hand: a slow sweep keeps its time on a
   machine that draws few frames, one whose steps take longer than they last slows by that much, and a frame on the same
   step traces nothing. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
globalThis.requestAnimationFrame = () => 1;
const { loadProject } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const SW = await import('../../src/ui/sweeps.js');
const OP = await import('../../src/ui/optimise.js');
const TR = await import('../../src/engines/trace.js');

/* played for `secs` s of frames `ms` apart: how far the clock went, the pace said, and how many frames gave a new trace */
function played(freq, ms, secs) {
  loadProject({ format: 'jekray', version: 1, elements: [{ type: 'source', id: 'S', name: 'S', x: -50, y: 0 },
    { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, surfaces: [{ R: 50 }, { R: -50 }], gaps: [5], materials: [{ glass: 'N-BK7' }], sweeps: { x: { min: -10, max: 10, freq, phase: 0, wave: 'sine' } } }] });
  const el = ST.project.elements[1];
  SW.playing.clear(); SW.playing.set(SW.sweepKey(el, 'x'), { id: 'L', path: 'x' }); SW.setAnimLast(null);
  const from = SW.clockT; let traces = 0, was = null;
  for (let t = 1000; t <= 1000 + 1000 * secs; t += ms) { OP.tick(t); if (TR.lastTrace !== was) { was = TR.lastTrace; traces++; } }
  const out = { gone: (SW.clockT - from) / secs, pace: OP.sweepPace(), traces, n: SW.fieldFramesOf(el.sweeps.x) };
  SW.playing.clear();
  return out;
}
test('at 4 frames a second a 0.05 Hz sweep keeps its time, and a frame on the same step traces nothing', () => {
  const r = played(0.05, 250, 20);
  assert.ok(Math.abs(r.gone - 1) < 0.02 && Math.abs(r.pace - 1) < 0.02, JSON.stringify(r));
  assert.ok(r.traces <= r.n + 1, JSON.stringify(r));
});
test('one whose steps take longer than they last goes a step a frame, no more, and its pace says how slow that is', () => {
  const r = played(0.5, 500, 10);           // 24 steps in 2 s: 83 ms each, drawn every 500 ms (0.1 s a frame, as before)
  assert.ok(Math.abs(r.pace - 0.2) < 0.02, JSON.stringify(r));
  const s = played(0.1, 1000, 20);          // 0.417 s a step, drawn every second
  assert.ok(Math.abs(s.pace - 1 / (0.1 * s.n)) < 0.02, JSON.stringify(s));
});
test('at 60 frames a second a sweep of any rate keeps its time', () => {
  for (const f of [0.05, 0.5, 5, 20]) { const r = played(f, 1000 / 60, 4); assert.ok(Math.abs(r.gone - 1) < 0.02, f + ' Hz: ' + JSON.stringify(r)); }
});
