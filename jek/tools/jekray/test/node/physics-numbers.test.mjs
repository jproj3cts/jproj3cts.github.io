/* Figures the user simulator's visits found wrong (test/usersim/USERSIM-BUGS.md), each held against one worked out another
   way: a closed form, the same bench turned about its beam, or another light model known to be right. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../src/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const TRACE = await import('../../src/engines/trace.js');
const { refIndex } = await import('../../src/core/glass.js');
const { faceArrivals, detectorReading } = await import('../../src/engines/fibre-face.js');

const load = (elements, more) => { loadProject({ format: 'jekray', version: 1, name: 'numbers', elements, ...more }); TRACE.setLastTraceKey(null); TRACE.traceScene(); return TRACE.lastTrace; };
const byId = id => ST.project.elements.find(e => e.id === id);
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b} (within ${tol})`);
// the opening bench without its fold: a beam of 5 mm radius, an f = 50 mm lens, a screen at its focus
const SRC = { type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 632.8, width: 10, rays: 15, pattern: 'hex', gauss: true, w0: 5, z0: 0 };
const LENS = { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] };
const SCREEN = { type: 'screen', id: 'D', name: 'D', x: 51.2, y: 0, angle: 180, length: 12 };
const GAUSS = { light: { rays: false, envelope: true, field: false } }, RAYS = { light: { rays: true, envelope: false, field: false } }, FIELD = { light: { rays: false, envelope: false, field: true } };

/* The bench turned a quarter turn about its beam is the same bench: a part moved up is the part moved across, with the
   polarisation turned too (s, out of the bench plane, for p, in it) and a cylinder's power in the plane for out of it. */
test('a part off the beam’s height bends and splits a beam as the same part moved across it does', () => {
  const parts = {
    'biconvex lens': () => LENS,
    'asphere': () => ({ ...LENS, surfaces: [{ R: 40, k: -1, A: [1e-6] }, { R: -80 }] }),
    'biconcave lens': () => ({ ...LENS, surfaces: [{ R: -60 }, { R: 60 }] }),
    'cylinder': up => ({ ...LENS, cyl: up ? 'out' : 'plane' }),
    'strong lens': () => ({ ...LENS, diameter: 9.8, surfaces: [{ R: 5.2 }, { R: -30 }], gaps: [5] }),
    'concave mirror': () => ({ type: 'mirror', id: 'L', name: 'L', x: 0, y: 0, angle: 180, length: 25.4, R: -80 }),
  };
  for (const [name, make] of Object.entries(parts)) for (const w0 of [0.5, 3]) for (const d of [0.2, 0.5, 2, 4]) {
    const beams = up => {
      const T = load([{ ...SRC, w0, pol: up ? 'p' : 's' }, { ...make(up), y: up ? 0 : d, z: 75 + (up ? d : 0) }, { ...SCREEN, ...(name === 'concave mirror' ? { x: -50, angle: 0 } : null), length: 1000 }], GAUSS);
      return T.beams.map(b => ({ end: b.endEl, w: b.w, at: up ? b.z0 + (b.d3 ? b.d3[2] * b.len3 : (b.uz || 0) * b.len) - 75 : b.y0 + b.dy * b.len }));
    };
    const a = beams(false), b = beams(true), what = `${name}, w ${w0} mm, ${d} mm off`;
    assert.deepEqual(b.map(q => q.end), a.map(q => q.end), what + ': the same beams');
    // (beams that end on nothing are drawn to an arbitrary length)
    a.forEach((q, i) => { near(b[i].w, q.w, 2e-4, what + ', beam ' + i + '’s power'); if (q.end) near(b[i].at, q.at, 1e-4 * (1 + Math.abs(q.at)), what + ', where beam ' + i + ' lands'); });
  }
});

test('a lens a little off the beam’s height still focuses it: its spot moves down with the lens and keeps its light', () => {
  const at = o => { load([SRC, { ...LENS, ...o }, SCREEN], GAUSS); const A = faceArrivals(byId('D')); assert.equal(A.length, 2, 'the source’s two polarisations, once each'); return A[0]; };
  const c = at({}), z = at({ z: 74.5 });
  near(z.v0, -0.5, 2e-3, 'the spot follows the lens');
  near(z.J[0] ** 2 + z.J[2] ** 2, c.J[0] ** 2 + c.J[2] ** 2, 1e-4, 'with the same power');
});

test('a polarised beam off a lens’s middle loses at its face what Fresnel gives, above it as beside it', () => {
  // a thin beam 4 mm off the middle of a face of 5.2 mm radius: it meets it at asin(4 / 5.2)
  const n = refIndex({ glass: 'N-BK7' }, 632.8), i = Math.asin(4 / 5.2), t = Math.asin(Math.sin(i) / n);
  const Ts = 1 - (Math.sin(i - t) / Math.sin(i + t)) ** 2, Tp = 1 - (Math.tan(i - t) / Math.tan(i + t)) ** 2;
  // (s is up, out of the bench: across the plane of incidence of a lens beside the beam, in that of one above it)
  for (const [up, pol, T] of [[false, 's', Ts], [false, 'p', Tp], [true, 's', Tp], [true, 'p', Ts]]) {
    const L = load([{ ...SRC, w0: 0.15, pol }, { ...LENS, diameter: 9.8, surfaces: [{ R: 5.2 }, { R: -30 }], gaps: [5], y: up ? 0 : 4, z: 75 + (up ? 4 : 0) }, SCREEN], GAUSS);
    near(L.beams[1].w, T, 5e-3, `the lens ${up ? 'above' : 'beside'} the beam, polarised ${pol}`);
  }
});

/* ---------- a detector in Rays ---------- */
const DET = { type: 'detector', id: 'D', name: 'D', x: 51.2, y: 0, angle: 180, length: 12 };
test('in Rays a detector reads one unpolarised laser along one path, and refuses only the same light by two', () => {
  // two faces of N-BK7 met nearly square: (1 - R)² of the milliwatt sent
  const n = refIndex({ glass: 'N-BK7' }, 632.8), T = (1 - ((n - 1) / (n + 1)) ** 2) ** 2;
  for (const pol of [undefined, 'p']) {
    load([{ ...SRC, power: 1, pol }, LENS, DET], RAYS);
    const r = detectorReading(byId('D'));
    assert.ok(!r.refused, `polarised ${pol}: ${r.refused}`);
    near(r.mw, T, 1e-3, 'what gets through the lens');
  }
  // a Mach-Zehnder's two arms brought back together: each half of the light by two paths, whatever its polarisation
  const cube = (id, x, y) => ({ type: 'cube', id, name: id, x, y, angle: 0, size: 12.7 });
  const mir = (id, x, y) => ({ type: 'mirror', id, name: id, x, y, angle: id === 'M1' ? 135 : -45, length: 25 });
  for (const pol of [undefined, 'p']) {
    load([{ ...SRC, width: 2, w0: 1, pol }, cube('B1', 0, 0), mir('M1', 50, 0), mir('M2', 0, 50), cube('B2', 50, 50), { ...DET, x: 100, y: 50 }], RAYS);
    const paths = new Set(TRACE.lastTrace.screens.D.map(t => t.path)).size;
    assert.equal(paths, 2, 'both arms land on it');
    assert.match(detectorReading(byId('D')).refused || '', /by 2 paths/);
  }
});
