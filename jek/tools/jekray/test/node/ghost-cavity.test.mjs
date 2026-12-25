/* A lens's own two faces: uncoated, the light bouncing between them is a ghost, weaker each
   time round, and not a cavity (solved as one, its narrow mode stood in for the beam going
   through: the field after a germanium lens collapsed to a thread). Coated to reflect most of
   the light, the same part is a solid etalon, and a cavity it stays. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { findCavities } = await import('../../src/engines/cavity.js');

const bench = coat => ({
  format: 'jekray', version: 1, name: 't', tab: 'b1', fibres: [], minPower: 0.001, maxBounces: 40,
  benches: [{ id: 'b1', name: 'Bench 1', view: { cx: 0, cy: 0, scale: 4 } }],
  elements: [
    { id: 's', type: 'source', name: 'Laser', x: -60, y: 0, angle: 0, bench: 'b1', wavelength: 10600, gauss: true, w0: 3, z0: 0, rays: 5, power: 1, width: 2, divergence: 0, sweeps: {} },
    { id: 'l', type: 'lens', name: 'Ge PCX', x: 0, y: 0, angle: 0, bench: 'b1', diameter: 25, gaps: [3], materials: [{ glass: 'Germanium', abs: 0 }], sweeps: {},
      surfaces: [{ R: 150.19, k: 0, a2: 0, A: [], semi: null, coat }, { R: null, k: 0, a2: 0, A: [], semi: null, coat }] },
    { id: 'sc', type: 'screen', name: 'Screen', x: 120, y: 0, angle: 0, bench: 'b1', length: 25, sweeps: {} },
  ],
});
const cavities = coat => { loadProject(bench(coat)); TRACE.setLastTraceKey(null); TRACE.traceScene(); return findCavities(); };

test('an uncoated germanium lens is not a cavity', () => {
  assert.equal(cavities({ mode: 'bare', R: 4 }).length, 0);
});
/* An equilateral prism of plain glass met by s light: the ring inside it, face to face to face, keeps 3% a round. Solved as
   a cavity it had a card, whose steady state was never reached with seven wavelengths' beams before it (US-224). */
const { popRun } = await import('../../src/engines/beam-tree.js');
const { allSources } = await import('../../src/state/elements.js');
const CAV = await import('../../src/engines/cavity.js');
const spectrum = { id: 's', type: 'source', name: 'White light', x: -30, y: 4, angle: 0, bench: 'b1', wavelength: 587.6, lines: [405, 450, 486, 530, 610, 656, 700], gauss: false, width: 3, divergence: 0, rays: 5, power: 1, pol: 's', sweeps: {} };
const prism = { id: 'p', type: 'prism', name: 'Prism', x: 10, y: 0, angle: 56.829, bench: 'b1', shape: 'equilateral', size: 25, material: { glass: 'N-SF11', abs: 0 }, coat: { mode: 'bare', R: 4 }, sweeps: {} };
test('a bare prism is not a cavity, the light going round inside it a ghost', () => {
  {
    loadProject({ ...bench({ mode: 'bare', R: 4 }), minPower: 0.01, maxBounces: 20, elements: [spectrum, prism] });
    TRACE.setLastTraceKey(null); TRACE.traceScene();
    assert.equal(findCavities().length, 0);
  }
});
test('a cavity the field run never comes to says why', () => {
  const mirror = (id, x, angle, R) => ({ id, type: 'mirror', name: id, x, y: 0, angle, bench: 'b1', diameter: 25, R: 0, coat: { mode: 'band', R, lo: 380, hi: 780 }, thickness: 3, sweeps: {} });
  const b = bench({ mode: 'bare', R: 4 }); b.minPower = 0.001;
  // (a prism in eight colours, more beams than a source's 2D field follows; a hundredth of the light picked off before it, to
  // two mirrors: among its weakest branches. Another laser's beams would not count against it, SP-179)
  b.elements = [{ ...spectrum, gauss: true, w0: 0.3, popN: 64, popModel: '2d' }, { id: 'c', type: 'cube', name: 'Pick-off', x: -20, y: 4, angle: 0, bench: 'b1', size: 6, reflect: 1, material: { glass: 'N-BK7' }, sweeps: {} },
    ...[1, -1].flatMap(q => [{ ...mirror('A' + q, 0, 90, 60), x: -20, y: 4 + 40 * q }, { ...mirror('B' + q, 0, 90, 60), x: -20, y: 4 + 90 * q }]), prism];
  loadProject(b); TRACE.setLastTraceKey(null); TRACE.traceScene();
  const found = findCavities();
  assert.ok(found.length > 0);
  CAV.cavSolved.clear(); CAV.cavNone.clear();
  popRun(TRACE.lastTrace.beams, allSources(), {});
  for (const c of found) assert.ok(CAV.cavSolved.has(c.id) || CAV.cavNone.has(c.id), 'solved, or a reason: ' + c.id);
  assert.ok(CAV.cavNone.size > 0, 'the bench has one the run does not come to');
  assert.ok([...CAV.cavNone.values()].every(v => v.trace === TRACE.lastTrace && v.why === 'many'));
});
test('the same lens coated to reflect 95% is a solid etalon, a cavity', () => {
  assert.equal(cavities({ mode: 'band', R: 95, lo: 8000, hi: 12000 }).length, 1);
});
