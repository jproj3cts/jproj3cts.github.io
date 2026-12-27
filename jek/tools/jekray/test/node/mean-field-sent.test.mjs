/* The diffracted field seen at its mean, as a worker sends it to the page (worker/main.js fwPackRun, page/workers.js
   fwUnpackRun): each segment comes with the beam of its own moment, where the page has only the trace of one. A mirror
   steered at 1 kHz turns the beam to another place at every moment, and a laser's frequency drive gives it another
   wavelength: the bench could not be drawn with either. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { popRun, popSources } = await import('../../src/engines/beam-tree.js');
const { shownBeams } = await import('../../src/engines/travel.js');
const { fwPackRun } = await import('../../src/worker/main.js');
const { fwUnpackRun } = await import('../../src/page/workers.js');

const wire = (a, i, b, j) => ({ a: [a, i], b: [b, j], wire: true });
const laser = o => ({ id: 'L', type: 'source', name: 'Laser', x: -100, y: 0, angle: 0, wavelength: 1064, gauss: true, w0: 1, z0: 0, power: 1, pol: 's', ...o });
const gen = { id: 'G', type: 'elec', kind: 'sig', name: 'G', x: 0, y: 150, angle: 0, wave: 'sine', f: 1000, amp: 1 };
const benches = {
  'a steering mirror': [[laser(), gen, { id: 'M', type: 'mirror', name: 'M', x: 0, y: 0, angle: 135, length: 25, steer: true, steerK: 1 }, { id: 'W', type: 'screen', name: 'W', x: 0, y: 100, angle: 270, length: 40, absorb: true }], [wire('G', 0, 'M', 0)]],
  'a laser\u2019s frequency': [[laser({ ext: true, fmk: 5000 }), gen, { id: 'W', type: 'screen', name: 'W', x: 100, y: 0, angle: 180, length: 20, absorb: true }], [wire('G', 0, 'L', 1)]],
};
for (const [what, [elements, fibres]] of Object.entries(benches)) test('the field at its mean, sent to the page: ' + what, () => {
  loadProject({ format: 'jekray', version: 1, name: 't', ghosts: false, light: { rays: false, envelope: false, field: true }, elements, fibres });
  TRACE.setLastTraceKey(null); TRACE.traceScene();
  const page = shownBeams(), R = popRun(page, popSources(), {});
  assert.ok(R.segs.some(g => g.i >= page.length), 'more moments than the page has beams for');
  const keep = R.segs.map(g => ['x0', 'y0', 'dx', 'dy', 'len', 'nm', 'w', 'src', 'endEl', 'bench'].map(k => g.b[k]));
  const ends = R.segs.map(g => (g.b.ev ? g.b.ev.el : null));
  const got = fwUnpackRun(structuredClone(fwPackRun(R, [], true)), page);
  got.segs.forEach((g, i) => {
    assert.ok(g.b, 'segment ' + i + ' has its beam');
    assert.deepEqual(['x0', 'y0', 'dx', 'dy', 'len', 'nm', 'w', 'src', 'endEl', 'bench'].map(k => g.b[k]), keep[i]);
    assert.deepEqual(g.b.ev ? g.b.ev.el : null, ends[i], 'and what it meets');
  });
});
