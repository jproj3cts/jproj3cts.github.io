/* A field run is told by the beams it was of, whatever the bench has come to by the time its figures are worked out: the
   page without its workers runs a screen's field a slice at a time, and the bench may be traced anew between two slices */
import test from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis; globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const { setLastTraceKey, traceScene } = await import('../../src/engines/trace.js');
const { popRunGen, popRun } = await import('../../src/engines/beam-tree.js');
const { popDiffraction, popScreenPrep } = await import('../../src/engines/diffraction.js');

const lens = (id, x) => ({ id, type: 'lens', name: id, x, y: 0, angle: 0, diameter: 20, surfaces: [{ R: 103 }, { R: -103 }], gaps: [3], materials: [{ glass: 'N-BK7' }] });
const bench = lenses => ({ format: 'jekray', version: 1, name: 't', light: { rays: false, envelope: false, field: true }, fibres: [], elements: [
  { id: 'L', type: 'source', name: 'L', x: -100, y: 0, angle: 0, gauss: true, w0: 2, wavelength: 633 }, ...lenses,
  { id: 'S', type: 'screen', name: 'S', x: 160, y: 0, angle: 180, length: 10 }] });
const open = b => { loadProject(b); setLastTraceKey(null); traceScene(); };

test('a screen\u2019s Strehl ratio is of the beams its field was run for, though the bench was traced again before the end', () => {
  const full = bench([lens('A', 0), lens('B', 20), lens('C', 40)]);
  open(full); const J0 = popScreenPrep(getEl('S')), want = popDiffraction(getEl('S'), popRun(J0.beams, J0.srcs, { keep: J0.keep })).strehl;
  assert.ok(want > 0 && want <= 1.001, 'a ratio: ' + want);
  for (const after of [bench([]), bench([lens('A', -60), lens('B', -30), lens('C', 100)])]) {
    open(full); const el = getEl('S'), J = popScreenPrep(el), g = popRunGen(J.beams, J.srcs, { keep: J.keep });
    let r = g.next(); open(after); while (!r.done) r = g.next();
    assert.ok(Math.abs(popDiffraction(el, r.value).strehl - want) < 1e-9, 'the ratio of the run: ' + want);
  }
});
