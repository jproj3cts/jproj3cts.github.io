import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discTris, mirrorSolid, mirrorThick, partSolids, sagSolidTris } from '../../src/core/part-solids.js';
import { topView } from '../../src/core/topview.js';
import { elementSurfaces } from '../../src/core/stl.js';
import { normElement } from '../../src/state/elements.js';

/* An optic's body for its drawing on the bench (core/part-solids.js): the mirror, seen from above. */
const mirror = o => normElement(Object.assign({ type: 'mirror', id: 'm', name: 'm', x: 0, y: 0, angle: 0, length: 25.4 }, o));
const area = L => { let a = 0; for (let i = 0; i < L.length; i += 2) { const k = (i + 2) % L.length; a += L[i] * L[k + 1] - L[k] * L[i + 1]; } return a / 2; };
const box = L => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < L.length; i += 2) { x0 = Math.min(x0, L[i]); x1 = Math.max(x1, L[i]); y0 = Math.min(y0, L[i + 1]); y1 = Math.max(y1, L[i + 1]); } return [x0, x1, y0, y1]; };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);

test('a level flat mirror from above is a slab: its width across, its thickness behind the face', () => {
  const el = mirror({}), B = mirrorSolid(el, elementSurfaces(el)[0]), t = mirrorThick(25.4);
  const v = topView(B.T, 0, 0, { grid: 384 });
  assert.equal(v.loops.length, 1);
  const [x0, x1, y0, y1] = box(v.loops[0]);
  near(x1, 0, 0.1, 'its face at its own plane'); near(x0, -t, 0.1, 'its back'); near(y1 - y0, 25.4, 0.2, 'its width');
  near(area(v.loops[0]), 25.4 * t, 1.5, 'the slab');
});

test('tipped up 30°, the face comes into sight as an ellipse, half as deep as it is wide', () => {
  const el = mirror({ tip: 30 }), B = mirrorSolid(el, elementSurfaces(el)[0]);
  const f = topView(B.F, 30, 0, { grid: 384 });
  assert.equal(f.loops.length, 1);
  const [x0, x1, y0, y1] = box(f.loops[0]);
  near(y1 - y0, 25.4, 0.2, 'as wide as the mirror'); near(x1 - x0, 25.4 * Math.sin(30 * Math.PI / 180), 0.2, 'foreshortened by the sine of the tip');
  near(area(f.loops[0]), Math.PI * 12.7 * 12.7 * 0.5, 3, 'an ellipse');
});

test('an elliptical mirror and one with a hole: the body follows the outline', () => {
  const e = mirror({ height: 12.7, tip: 90 }), E = mirrorSolid(e, elementSurfaces(e)[0]);
  const v = topView(E.F, 90, 0, { grid: 384 });                      // face-on from above
  near(area(v.loops[0]), Math.PI * 12.7 * 6.35, 3, 'the ellipse, face on');
  const h = mirror({ hole: 8, tip: 90 }), H = mirrorSolid(h, elementSurfaces(h)[0]);
  const w = topView(H.T, 90, 0, { grid: 384 });
  assert.equal(w.loops.length, 2, 'the hole is open through it');
  near(w.loops.map(area).reduce((a, b) => a + b, 0), Math.PI * (12.7 * 12.7 - 16), 4, 'a ring');
});

test('a curved face is the face the light meets: the body’s front follows its sag', () => {
  const s = { sag: r => r * r / 80 };
  const B = sagSolidTris((y, z) => (y * y + z * z) / 80, 10, -3, {});
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < B.F.length; i += 3) { lo = Math.min(lo, B.F[i]); hi = Math.max(hi, B.F[i]); }
  near(lo, 0, 1e-6, 'its vertex'); near(hi, 100 / 80, 1e-4, 'its edge, by the sag at its half-width');
  assert.ok(s);
});

test('every free-space part with a body gives one that can be drawn from above, tipped', () => {
  const types = ['waveplate', 'polariser', 'filter', 'mask', 'gain', 'faraday', 'isolator', 'stop', 'screen', 'grating', 'lens', 'cube', 'prism', 'crystal', 'aom', 'eom', 'cell', 'nlc', 'detector', 'spectrometer', 'ccd', 'source'];
  for (const type of types) {
    const el = normElement({ type, id: 'p', name: 'p', x: 0, y: 0, angle: 0 }), pieces = partSolids(el);
    assert.ok(pieces && pieces.length, type + ' has a body');
    for (const p of pieces) {
      assert.ok(p.T.length >= 9 && p.T.length % 9 === 0 && p.T.every(Number.isFinite), type + ': whole triangles of finite numbers');
      const v = topView(p.T, 35, 10, { grid: 256 });
      assert.ok(v.loops.length >= 1 && v.edges.length >= 1, type + ' is seen from above');
    }
  }
});

test('a tipped plate is the ellipse it is seen as; a cube tipped shows more than its square', () => {
  const wp = normElement({ type: 'waveplate', id: 'w', name: 'w', x: 0, y: 0, angle: 0 }), [p] = partSolids(wp), r = wp.length / 2;
  const v = topView(p.T, 90, 0, { grid: 256 });
  near(area(v.loops[0]), Math.PI * r * r, 0.03 * Math.PI * r * r, 'face on, a disc of its own radius');
  const cube = normElement({ type: 'cube', id: 'c', name: 'c', x: 0, y: 0, angle: 0 }), [q] = partSolids(cube), a = cube.size;
  near(area(topView(q.T, 0, 0, { grid: 256 }).loops[0]), a * a, 0.02 * a * a, 'level: its square');
  assert.ok(area(topView(q.T, 35, 0, { grid: 256 }).loops[0]) > 1.2 * a * a, 'tipped: its top and a side');
});

test('tones: a round bar lying down has a light band along its top and dark strips down its sides', () => {
  const r = 10, L = 40, v = topView(discTris(L, r, 0, 96), 0, 0, { grid: 512 });
  const sum = Ls => Ls.reduce((a, P) => a + area(P), 0);
  // facing the eye (within 37 degrees of it): |y| < 0.6 r; sloping steeply away (past 66 degrees): |y| > 0.917 r
  near(sum(v.light), 1.2 * r * L, 0.08 * 1.2 * r * L, 'the band along the top');
  near(sum(v.dark), 2 * (1 - Math.sqrt(1 - 0.16)) * r * L, 0.35 * 2 * 0.0835 * r * L + 4, 'the strips at its sides');
  // a block standing level shows only its top: all of it light
  const b = topView(partSolids(normElement({ type: 'cube', id: 'c', name: 'c', x: 0, y: 0, angle: 0 }))[0].T, 0, 0, { grid: 256 });
  near(sum(b.light), area(b.loops[0]), 0.02 * area(b.loops[0]), 'a level top is light all over'); assert.equal(b.dark.length, 0);
});
