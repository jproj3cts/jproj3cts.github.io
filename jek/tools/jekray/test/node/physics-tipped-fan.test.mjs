/* A tipped source's fan (RB-52): its pattern laid out square to the beam and its divergence turned about the beam's own
   axis, so a tipped fan is the level fan turned: a converging hex meets at one point, a beam straight down leaves whole */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');

const deg = Math.PI / 180;
function run(elements) { loadProject({ format: 'jekray', version: 1, elements, fibres: [] }); TRACE.setLastTraceKey(null); TRACE.traceScene(); return TRACE.lastTrace; }
const src = o => Object.assign({ type: 'source', id: 'S', name: 'S', x: 0, y: 0, z: 0, angle: 30, width: 77, divergence: -5.33,
  pattern: 'hex', rays: 7, gauss: false, wavelength: 633, power: 1 }, o);
// each ray's first segment: its start and unit direction in 3D
const starts = T => T.rays.filter(r => r.src === 'S' && r.pts.length >= 4).map(r => {
  const p = [r.pts[0], r.pts[1], r.zs ? r.zs[0] : 0], q = [r.pts[2], r.pts[3], r.zs ? r.zs[1] : 0];
  const d = q.map((v, i) => v - p[i]), L = Math.hypot(...d);
  return { p, d: d.map(v => v / L) };
});
// the beam's frame for a source at angle A tipped by E: along, across in the plane, up across
const frame = (A, E) => [[Math.cos(A * deg) * Math.cos(E * deg), Math.sin(A * deg) * Math.cos(E * deg), Math.sin(E * deg)],
  [-Math.sin(A * deg), Math.cos(A * deg), 0], [-Math.cos(A * deg) * Math.sin(E * deg), -Math.sin(A * deg) * Math.sin(E * deg), Math.cos(E * deg)]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const local = (R, F) => R.map(({ p, d }) => [...F.map(f => dot(f, p)), ...F.map(f => dot(f, d))].map(v => Math.round(v * 1e6) / 1e6).join(',')).sort();

test('a tipped fan is the level fan turned: each ray the same in the beam\u2019s own frame', () => {
  const level = local(starts(run([src({ tip: 0 })])), frame(30, 0));
  for (const tip of [-66.47, 25, -90]) {
    const R = starts(run([src({ tip })]));
    assert.ok(R.length >= 7, 'rays ' + R.length);
    assert.deepEqual(local(R, frame(30, tip)), level, 'tip ' + tip);
  }
});

test('a steeply tipped converging hex meets at one point where the level one does', () => {
  const f = 77 / (5.33 * deg), F = frame(30, -66.47);
  const R = starts(run([src({ tip: -66.47 })]));
  const meet = F[0].map(v => v * f);
  for (const { p, d } of R) {
    // the ray where it is f along the beam
    const s = (f - dot(F[0], p)) / dot(F[0], d), at = p.map((v, i) => v + s * d[i]);
    assert.ok(Math.hypot(...at.map((v, i) => v - meet[i])) < 0.1, 'misses by ' + Math.hypot(...at.map((v, i) => v - meet[i])));
  }
});

test('a parallel hex straight down starts every ray in the source\u2019s plane, so none stops where it crosses it', () => {
  const T = run([src({ z: 1250, angle: 0, tip: -90, width: 290, divergence: 0, rays: 15 })]);
  const R = starts(T);
  assert.ok(R.length > 15);
  for (const { p, d } of R) { assert.ok(Math.abs(p[2] - 1250) < 1e-9, 'starts at z ' + p[2]); assert.ok(d[2] < -0.999999); }
  const xs = new Set(R.map(r => Math.round(r.p[0] * 1e3))), ys = new Set(R.map(r => Math.round(r.p[1] * 1e3)));
  assert.ok(xs.size > 3 && ys.size > 3, 'laid out across the beam, not in one plane');
});
