/* A face reaches its own edge only with a radius of at least its half width times √(1 + k) (core/geometry.js): its sag
   c r² / (1 + √(1 − (1 + k) c² r²)) is real there only so. Such a radius, or a width, clear radius, conic or offset that
   would make one, is held off or refused wherever it is set; a file that has one opens, and its part says so. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const { setParam, getPath } = await import('../../src/state/params.js');
const G = await import('../../src/core/geometry.js');
const { sagR2 } = await import('../../src/core/sag.js');
const { sweepLimit } = await import('../../src/ui/sweeps.js');
const D = await import('../../src/engines/lens-design.js');
const O = await import('../../src/engines/lens-opt.js');
const { openBench } = await import('../../headless.mjs');

const N = 'N-BK7';
const lens = o => Object.assign({ type: 'lens', id: 'L', name: 'Lens', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 50 }, { R: -50 }], gaps: [5], materials: [{ glass: N }] }, o);
const load = els => { loadProject({ format: 'jekray', version: 1, elements: els }); return ST.project.elements[0]; };
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, a + ' is not ' + b);

test('the least radius is the one at which the sag at the edge stops being real, for a sphere, an ellipsoid, and never for a paraboloid', () => {
  for (const k of [0, 1.7, -0.6]) {
    const R = G.tightestRadius(12.7, k);
    assert.ok(isFinite(sagR2(1 / (R * 1.000001), k, 0, null, null, 12.7 ** 2, false)) && Number.isNaN(sagR2(1 / (R * 0.999999), k, 0, null, null, 12.7 ** 2, false)), 'k ' + k);
  }
  assert.ok(G.tightestRadius(12.7, -1) === 0 && G.tightestRadius(12.7, -3) === 0 && isFinite(sagR2(1, -1, 0, null, null, 1e4, false)));
});

test('a setting set (a sweep’s step, the bench’s optimiser) is held where the face still reaches its edge', () => {
  let el = load([lens()]);
  const set = (path, v) => { setParam(el, path, v); return getPath(el, path); };
  near(set('surfaces.0.R', 5), 12.7); near(set('surfaces.0.R', -5), -12.7); near(set('surfaces.0.R', 12.7), 12.7);
  near(set('surfaces.0.R', 20), 20); near(set('surfaces.0.k', 9), (20 / 12.7) ** 2 - 1);
  near(set('surfaces.0.k', -1), -1); near(set('surfaces.0.R', 3), 3);          // a paraboloid may have any
  near(set('surfaces.0.k', 0), (3 / 12.7) ** 2 - 1);
  el = load([lens({ surfaces: [{ R: 20 }, { R: -50 }] })]);
  near(set('diameter', 60), 40); near(set('surfaces.1.semi', 80), 50);
  el = load([lens({ surfaces: [{ R: 20, semi: 10 }, { R: -50 }], diameter: 60 })]);
  setParam(el, 'surfaces.0.semi', null); near(el.surfaces[0].semi, 20);         // blank, the lens’s own, is too wide for it
  el = load([{ type: 'mirror', id: 'M', name: 'M', x: 0, y: 0, length: 25.4, R: 40 }]);
  near(set('length', 100), 80); near(set('length', 25.4), 25.4); near(set('offset', -60), -27.3); near(set('R', 1), 40);
  el = load([{ type: 'screen', id: 'S', name: 'S', x: 0, y: 0, length: 20, R: -30 }]);
  near(set('R', -4), -10); near(set('length', 90), 20);
});

test('settings set one after another end as asked whichever comes first; one alone never waits for a later one', async () => {
  const el = load([lens({ surfaces: [{ R: 50 }, { R: null }] })]);
  setParam(el, 'surfaces.0.R', 6); setParam(el, 'diameter', 10);
  assert.deepEqual([el.surfaces[0].R, el.diameter], [6, 10]);
  setParam(el, 'diameter', 25.4); setParam(el, 'surfaces.0.R', 50);
  assert.deepEqual([el.surfaces[0].R, el.diameter], [50, 25.4]);
  setParam(el, 'surfaces.0.R', 6); await null; setParam(el, 'diameter', 10);
  near(el.surfaces[0].R, 12.7);
});

test('a sweep’s ends and a scan’s steps know the limit, either side of flat', () => {
  const el = load([lens()]);
  near(sweepLimit(el, 'surfaces.0.R', 5), 12.7); near(sweepLimit(el, 'surfaces.0.R', -5), -12.7); near(sweepLimit(el, 'diameter', 150), 100);
  assert.equal(sweepLimit(el, 'surfaces.0.R', 20), null);
});

test('a file with such a face opens as it is, its part says so, and it may be brought right but made no worse', () => {
  const el = load([lens({ surfaces: [{ R: 5 }, { R: -50 }] })]);
  assert.equal(el.surfaces[0].R, 5);
  assert.deepEqual(G.tightFaces(el), ['Face 1 has a radius of 5 mm, which does not reach its edge, 12.7 mm from its middle: it takes 12.7 mm or more. Light further out than the face reaches misses it.']);
  assert.equal(G.reachRefused(el, 'diameter', 20), ''); assert.match(G.reachRefused(el, 'diameter', 30), /^Wider than 25\.4 mm, a face of radius 5 mm does not reach its edge$/);
  setParam(el, 'diameter', 9); assert.deepEqual(G.tightFaces(el), []);
});

test('a script is told, and nothing is changed', async () => {
  const B = await openBench({ format: 'jekray', version: 1, elements: [lens()] });
  assert.throws(() => B.set('Lens', 'surfaces.0.R', 5), /Lens: A radius under 12\.7 mm does not reach the edge of this face/);
  assert.equal(B.get('Lens', 'surfaces.0.R'), 50);
  B.set('Lens', 'surfaces.0.R', 13); assert.equal(B.get('Lens', 'surfaces.0.R'), 13);
});

test('the Optics designer: a change that makes such a face is known, the F-number solve is held, and the optimiser keeps every radius and conic it varies in reach', () => {
  load([Object.assign(lens({ surfaces: [{ R: 50 }, { R: -50 }] }), { group: 'g' })]);
  ST.project.assemblies = [];
  loadProject({ format: 'jekray', version: 1, elements: [Object.assign(lens({ asphere: true, gaps: [30] }), { group: 'g' })], assemblies: [{ id: 'g', name: 'G', ref: 'L',
    cond: { aperture: { kind: 'epd', v: 20 }, fields: [{ deg: 0, w: 1 }], waves: [{ nm: 587.56, w: 1 }], primary: 0 }, design: { vars: ['R:L.0', 'R:L.1'], solves: { 't:image': { kind: 'focus' } }, merit: { ops: [{ op: 'EFL', target: 8, weight: 100 }] } } }] });
  const asm = ST.project.assemblies[0];
  let P = D.designPrescription(asm);
  const was = D.designFaces(asm);
  P.surfaces[1].R = -4; D.commitDesign(asm, P);
  assert.match(D.facesRefused(asm, was), /^Lens: face 2 has a radius of 4 mm/);
  P = D.designPrescription(asm); P.surfaces[1].R = -50; D.commitDesign(asm, P); assert.equal(D.facesRefused(asm, was), '');
  // the focal length asked for (8 mm) wants radii of about 8 mm on a lens of 12.7 mm half width
  const prob = O.optProblem(asm, D.designPrescription(asm)), out = O.optRun(prob, { mode: 'dls', iters: 40 });
  P = D.designPrescription(asm); O.optApply(P, prob, out, asm.design); D.commitDesign(asm, P);
  const el = ST.project.elements[0];
  assert.deepEqual(G.tightFaces(el), [], JSON.stringify(el.surfaces.map(s => [s.R, s.k])));
  assert.ok(el.surfaces.some(s => Math.abs(s.R) / (12.7 * Math.sqrt(Math.max(0, 1 + (s.k || 0)))) < 1.01), 'none came to its limit: ' + JSON.stringify(el.surfaces.map(s => [s.R, s.k])));
  // a conic it asked for past the limit, likewise
  { const d2 = Object.assign({}, asm.design, { vars: ['k:L.0'] }), p2 = O.optProblem({ cond: asm.cond, design: d2 }, D.designPrescription(asm)), P2 = D.designPrescription(asm); P2.surfaces[0].R = 25.4;
    p2.P.surfaces[0].R = 25.4; O.optApply(P2, p2, { vars: O.optVars(p2), x: [40] }, d2); near(P2.surfaces[0].k, 3, 1e-9); }
  // the F-number solve on the back face
  const Q = D.designPrescription(asm); Q.surfaces[0].R = 200; Q.surfaces[0].k = 0; Q.surfaces[1].k = 0;
  const notes = D.solveDesign({ cond: asm.cond, design: Object.assign({}, asm.design, { vars: [], solves: { 'R:L.1': { kind: 'fno', v: 0.3 } } }) }, Q);
  near(Math.abs(Q.surfaces[1].R), 12.7, 1e-6); assert.match(notes.join(), /too tight for the face to reach its edge: held at -12\.7 mm/);
});
