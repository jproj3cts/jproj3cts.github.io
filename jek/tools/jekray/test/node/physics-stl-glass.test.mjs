/* A clear imported solid (an STL object with a material): its faces met as surfaces of its glass, wherever the ray meets
   them in 3D, so it refracts, reflects inside and loses to Fresnel as a glass part of the same shape does */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const STATE = await import('../../src/state/project.js');
const { loadProject } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { meshEncode } = await import('../../src/core/stl.js');
const { absorbAt, refIndex } = await import('../../src/core/glass.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' ' + a + ' vs ' + b);
function run(elements) { loadProject({ format: 'jekray', version: 1, elements, fibres: [] }); TRACE.setLastTraceKey(null); TRACE.traceScene(); return TRACE.lastTrace; }
// a prism of a polygon (in x, y), h tall, as triangles wound outward (or all the other way)
function extrude(P, h, flip) {
  const T = [], tri = (a, b, c) => T.push(...(flip ? [...a, ...c, ...b] : [...a, ...b, ...c]));
  const lo = P.map(([x, y]) => [x, y, -h / 2]), hi = P.map(([x, y]) => [x, y, h / 2]);
  for (let i = 1; i < P.length - 1; i++) { tri(lo[0], lo[i + 1], lo[i]); tri(hi[0], hi[i], hi[i + 1]); }
  for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length; tri(lo[i], lo[j], hi[j]); tri(lo[i], hi[j], hi[i]); }
  return meshEncode(T, 'test');
}
const ray = (o = {}) => Object.assign({ type: 'source', id: 'S', name: 'S', x: -50, y: 0, angle: 0, wavelength: 633, power: 1, rays: 1, width: 0.5, divergence: 0 }, o);
const lastSeg = T => T.rays.reduce((a, r) => (r.w > (a ? a.w : 0) && r.pts[0] > 0 ? r : a), null);

test('a clear block bends a ray as a plate does: its offset t sin(θ − θ\u2032)/cos θ\u2032, its faces wound either way', () => {
  const n = refIndex({ glass: 'N-BK7' }, 633), th = 30 * Math.PI / 180, tr = Math.asin(Math.sin(th) / n), want = 20 * Math.sin(th - tr) / Math.cos(tr);
  for (const flip of [false, true]) {
    const T = run([ray(), { type: 'stl', id: 'B', name: 'B', x: 0, y: 0, angle: 30, mesh: extrude([[-10, -10], [10, -10], [10, 10], [-10, 10]], 20, flip), material: { glass: 'N-BK7' } }]);
    const outs = T.rays.filter(r => r.pts[0] > 5 && r.pts[2] > 50), out = outs[0];
    assert.equal(outs.length, 2, 'a ray leaves the block (its two polarisations)');
    near(out.pts[1], want, 1e-6, 'the offset, flip ' + flip); near(out.pts[3], want, 1e-6, 'and parallel');
    // its two faces' Fresnel losses, an unpolarised ray: the average of s and p through both; and its glass's absorption over 20 mm / cos θ′
    const ct = Math.cos(th), cr = Math.cos(tr), rs = ((ct - n * cr) / (ct + n * cr)) ** 2, rp = ((cr - n * ct) / (cr + n * ct)) ** 2;
    near(outs[0].w + outs[1].w, ((1 - rs) ** 2 + (1 - rp) ** 2) / 2 * Math.exp(-absorbAt({ glass: 'N-BK7' }, 633) * 20 / Math.cos(tr)), 1e-6, 'what gets through');
  }
});

test('a clear solid bends light as the glass part of the same shape: an equilateral prism', () => {
  const size = 30, a = size / 2, hgt = size * Math.sqrt(3) / 2, P = [[-hgt / 3, -a], [2 * hgt / 3, 0], [-hgt / 3, a]];
  const end = els => { const T = run(els); const r = T.rays.filter(r => r.pts[0] > 5 || r.pts[2] > 5).sort((p, q) => q.w - p.w); return r.find(q => Math.hypot(q.pts[2] - q.pts[0], q.pts[3] - q.pts[1]) > 20); };
  const src = ray({ x: -60, y: -4, angle: 0 });
  const A = end([src, { type: 'prism', id: 'P', name: 'P', x: 0, y: 0, angle: 90, shape: 'equilateral', size, material: { glass: 'N-BK7' } }]);
  const B = end([src, { type: 'stl', id: 'P', name: 'P', x: 0, y: hgt / 6, angle: 90, mesh: extrude(P, 60), material: { glass: 'N-BK7' } }]);
  assert.ok(A && B);
  const dir = r => Math.atan2(r.pts[3] - r.pts[1], r.pts[2] - r.pts[0]);
  // (an imported body is centred on its box, the prism part on its middle: hgt/6 apart; its corners kept to a part in 65535 of its size, core/stl.js meshEncode)
  near(dir(B), dir(A), 2e-5, 'the same deviation');
  near(B.pts[0], A.pts[0], 2e-3); near(B.pts[1], A.pts[1], 2e-3, 'leaving from the same point');
  assert.ok(Math.abs(dir(A)) > 0.1, 'and it is bent');
});

test('light inside a clear solid reflects totally at a face past the critical angle (a right-angle prism turns it back)', () => {
  // a right-angle prism, its long face to the light: in through it, twice off the short faces by total reflection, back out
  // (an imported body is centred on its box: the long face at x = 7.5)
  const P = [[0, -15], [0, 15], [-15, 0]];
  const T = run([ray({ x: 50, y: 5, angle: 180 }), { type: 'stl', id: 'P', name: 'P', x: 0, y: 0, angle: 0, mesh: extrude(P, 40), material: { glass: 'N-BK7' } },
    { type: 'detector', id: 'D', name: 'D', x: 40, y: -5, angle: 180, length: 6 }]);
  const mw = detectorReading(STATE.project.elements.find(e => e.id === 'D')).mw;
  const n = refIndex({ glass: 'N-BK7' }, 633), R = ((n - 1) / (n + 1)) ** 2;
  // (along x in to the short face, 10 mm across to the other, and out: 30 mm of glass)
  near(mw, (1 - R) ** 2 * Math.exp(-absorbAt({ glass: 'N-BK7' }, 633) * 30), 1e-6, 'back 10 mm down, the long face\u2019s two Fresnel losses and the glass\u2019s own: no loss at the reflections');
  assert.ok(T.rays.some(r => r.pts.length === 8 && Math.abs(r.pts[2] + 2.5) < 1e-3), 'turned at both short faces inside');
});

test('a clear solid tipped out of the plane bends the ray up or down, in 3D', () => {
  const n = refIndex({ glass: 'N-BK7' }, 633), th = 20 * Math.PI / 180, tr = Math.asin(Math.sin(th) / n), want = 20 * Math.sin(th - tr) / Math.cos(tr);
  const T = run([ray(), { type: 'stl', id: 'B', name: 'B', x: 0, y: 0, angle: 0, tip: 20, mesh: extrude([[-10, -10], [10, -10], [10, 10], [-10, 10]], 20), material: { glass: 'N-BK7' } }]);
  const out = T.rays.find(r => r.pts[0] > 5 && r.pts[2] > 50);
  near(Math.abs(out.zs[1] - out.zs[0]), 0, 1e-6, 'leaving level');
  near(Math.abs(out.zs[0] - STATE.project.elements[0].z || out.zs[0] - 75), want, 1e-6, 'moved up or down by the plate\u2019s offset');
});

test('without a material an imported solid stays opaque', () => {
  const T = run([ray(), { type: 'stl', id: 'B', name: 'B', x: 0, y: 0, angle: 30, mesh: extrude([[-10, -10], [10, -10], [10, 10], [-10, 10]], 20) }]);
  assert.ok(!T.rays.some(r => r.pts[2] > 15), 'nothing past it');
  assert.equal(STATE.project.elements[1].material, undefined);
});

test('a Gaussian beam goes through a clear solid as through the glass part of its shape', () => {
  const sq = [[-10, -10], [10, -10], [10, 10], [-10, 10]];
  const beams = part => { run([ray({ rays: 7, width: 1, gauss: true }), part]); return TRACE.lastTrace.beams.map(b => [b.x0, b.y0, b.qr, b.qi, b.n, b.w]); };
  const A = beams({ type: 'prism', id: 'B', name: 'B', x: 0, y: 0, angle: 30, shape: 'polygon', verts: sq, size: 20, material: { glass: 'N-BK7' } });
  const B = beams({ type: 'stl', id: 'B', name: 'B', x: 0, y: 0, angle: 30, mesh: extrude(sq, 20), material: { glass: 'N-BK7' } });
  assert.equal(B.length, A.length);
  A.forEach((a, i) => a.forEach((v, k) => near(B[i][k], v, 1e-6 * Math.max(1, Math.abs(v)), 'beam ' + i + ' value ' + k)));
});
