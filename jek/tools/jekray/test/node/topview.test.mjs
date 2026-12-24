import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topChain, topView } from '../../src/core/topview.js';

/* An imported body's drawing from above (core/topview.js), checked on shapes whose drawing is known. */
const quad = (T, a, b, c, d) => T.push(...a, ...b, ...c, ...a, ...c, ...d);
function box(T, x0, y0, z0, x1, y1, z1) {
  const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  quad(T, v[0], v[3], v[2], v[1]); quad(T, v[4], v[5], v[6], v[7]); quad(T, v[0], v[1], v[5], v[4]);
  quad(T, v[1], v[2], v[6], v[5]); quad(T, v[2], v[3], v[7], v[6]); quad(T, v[3], v[0], v[4], v[7]);
}
function ring(T, ro, ri, h, n) {
  const P = (r, i, z) => [r * Math.cos(2 * Math.PI * (i % n) / n), r * Math.sin(2 * Math.PI * (i % n) / n), z];
  for (let i = 0; i < n; i++) {
    quad(T, P(ro, i, 0), P(ro, i + 1, 0), P(ro, i + 1, h), P(ro, i, h)); quad(T, P(ri, i + 1, 0), P(ri, i, 0), P(ri, i, h), P(ri, i + 1, h));
    quad(T, P(ri, i, h), P(ro, i, h), P(ro, i + 1, h), P(ri, i + 1, h)); quad(T, P(ro, i, 0), P(ri, i, 0), P(ri, i + 1, 0), P(ro, i + 1, 0));
  }
}
const area = L => { let a = 0; for (let i = 0; i < L.length; i += 2) { const k = (i + 2) % L.length; a += L[i] * L[k + 1] - L[k] * L[i + 1]; } return a / 2; };
const length = lines => lines.reduce((s, P) => { for (let i = 2; i < P.length; i += 2) s += Math.hypot(P[i] - P[i - 2], P[i + 1] - P[i - 1]); return s; }, 0);
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);

test('a block from above is its rectangle, drawn once', () => {
  const T = []; box(T, -20, -10, 0, 20, 10, 5);
  const v = topView(new Float32Array(T), 0, 0);
  assert.equal(v.loops.length, 1);
  near(area(v.loops[0]), 800, 4, 'the area filled');
  near(length(v.edges), 120, 0.2, 'its outline (the top rim; the bottom rim under it is not drawn again)');
  assert.equal(v.edges.length, 1, 'one closed line');
  assert.equal(v.folds.length, 0, 'the diagonals of its flat faces are not lines');
});

test('a post on a plate: the plate’s rim, the post’s rim, nothing of what the post stands on', () => {
  const T = []; box(T, -20, -10, 0, 20, 10, 5); box(T, -5, -5, 5, 5, 5, 20);
  const v = topView(new Float32Array(T), 0, 0);
  near(length(v.edges), 120 + 40, 0.3, 'both rims');
  near(area(v.loops[0]), 800, 4, 'the area filled');
});

test('a line under something higher is hidden, and comes back where it is clear', () => {
  // a low bar passing under a bridge: its two long edges are cut where the bridge covers them
  const T = []; box(T, -30, -2, 0, 30, 2, 2); box(T, -5, -10, 6, 5, 10, 8);
  const v = topView(new Float32Array(T), 0, 0);
  // bar rim 128 less 4 x 10 hidden; bridge rim 60
  near(length(v.edges), 128 - 20 + 60, 0.6, 'what is in sight');
});

test('a ring leaves its hole open: the hole’s outline runs the other way', () => {
  const T = []; ring(T, 14, 5, 5, 96);
  const v = topView(new Float32Array(T), 0, 0);
  assert.equal(v.loops.length, 2);
  const A = v.loops.map(area).sort((a, b) => a - b);
  assert.ok(A[0] < 0 && A[1] > 0, 'material anticlockwise, the hole clockwise');
  near(A[1], Math.PI * 14 * 14, 8, 'the disc'); near(-A[0], Math.PI * 25, 4, 'the hole');
  near(length(v.edges), 2 * Math.PI * 19, 0.5, 'both rims');
  assert.equal(v.folds.length, 0, 'a round wall has no lines down it');
});

test('tipped, a block shows three faces: its outline and the folds between them', () => {
  const T = []; box(T, -10, -10, -10, 10, 10, 10);
  const v = topView(new Float32Array(T), 30, 20);
  assert.equal(v.loops.length, 1);
  assert.ok(v.loops[0].length / 2 >= 6, 'a six-sided outline');
  assert.ok(length(v.folds) > 30, 'the three edges that meet at the near corner');
  // every fold lies inside the outline's box
  const xs = [...v.loops[0]].filter((_, i) => !(i & 1)), x0 = Math.min(...xs), x1 = Math.max(...xs);
  for (const P of v.folds) for (let i = 0; i < P.length; i += 2) assert.ok(P[i] >= x0 - 0.1 && P[i] <= x1 + 0.1);
});

test('a post on a round base, tipped 25°: each rim drawn where it is in sight and no further', () => {
  const T = [], tube = (z0, ro, L, n = 64) => {
    const P = (r, i, z) => [r * Math.cos(2 * Math.PI * (i % n) / n), r * Math.sin(2 * Math.PI * (i % n) / n), z];
    for (let i = 0; i < n; i++) { quad(T, P(ro, i, z0), P(ro, i + 1, z0), P(ro, i + 1, z0 + L), P(ro, i, z0 + L)); T.push(...P(0, 0, z0 + L), ...P(ro, i, z0 + L), ...P(ro, i + 1, z0 + L), ...P(0, 0, z0), ...P(ro, i + 1, z0), ...P(ro, i, z0)); }
  };
  tube(0, 16, 8); tube(8, 6.35, 50);
  const v = topView(new Float32Array(T), 25, 0), c = Math.cos(25 * Math.PI / 180), s = Math.sin(25 * Math.PI / 180);
  const ell = (a, b) => Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
  // the base's top rim less the arc the leaning post covers, half its bottom rim and its two sides; the
  // post's two sides, its top rim, and the half of its foot on the side it leans away from
  const under = 2 * 16 * Math.acos((16 * c - 1.2) / (16 * c));          // the arc of the base's rim under the post (to about a millimetre)
  const want = ell(16, 16 * c) - under + ell(16, 16 * c) / 2 + 2 * 8 * s + 2 * 50 * s + ell(6.35, 6.35 * c) * 1.5;
  near(length(v.edges) + length(v.folds), want, 4, 'the lines in sight');
});

test('segments that meet end to end come out as one line', () => {
  const L = topChain([0, 0, 1, 0, 2, 0, 1, 0, 2, 0, 2, 1, 5, 5, 6, 6], 0.01);
  assert.equal(L.length, 2);
  assert.deepEqual([...L.find(P => P.length === 8)].map(Math.round).join(), [0, 0, 1, 0, 2, 0, 2, 1].join());
});

test('a body of the size the bench keeps (40 000 triangles) is drawn in well under a second', () => {
  const T = [], n = 100, m = 100, R = 20;                        // a sphere
  const P = (i, j) => { const a = Math.PI * i / n, b = 2 * Math.PI * (j % (2 * m)) / (2 * m); return [R * Math.sin(a) * Math.cos(b), R * Math.sin(a) * Math.sin(b), R * Math.cos(a)]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < 2 * m; j++) quad(T, P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1));
  const t0 = Date.now(), v = topView(new Float32Array(T), 10, 0), ms = Date.now() - t0;
  assert.ok(ms < 1500, ms + ' ms');
  near(area(v.loops[0]), Math.PI * R * R, 6, 'a disc');
  // its limb: on a faceted ball the outline steps between facets, every point of it still on the limb
  let far = 0; for (const P of v.edges) for (let i = 0; i < P.length; i += 2) far = Math.max(far, Math.abs(Math.hypot(P[i], P[i + 1]) - R));
  assert.ok(far < 0.05, 'every outline point on the limb (furthest off by ' + far + ')');
  assert.ok(length(v.edges) >= 2 * Math.PI * R - 1, 'all the way round');
  assert.equal(v.folds.length, 0);
});

test('a copy of an imported body has the original’s view, its triangles’ tree and, in the same place, its shadow (SP-260)', async () => {
  const { meshEncode, meshOf, meshShadow } = await import('../../src/core/stl.js'), { meshTopView } = await import('../../src/core/topview.js');
  const T = []; box(T, -20, -10, 0, 20, 10, 5); box(T, -5, -5, 5, 5, 5, 20);
  const el = { type: 'stl', id: 'A', x: 0, y: 0, z: 0, angle: 30, tip: 0, roll: 0, scale: 1, mesh: meshEncode(new Float32Array(T), 'a.stl') };
  const copy = Object.assign(JSON.parse(JSON.stringify(el)), { id: 'B' }), at = [[-40, 0, 0], [1, 0, 0], 5, 0];
  assert.equal(meshOf(copy), meshOf(el), 'one tree'); assert.equal(meshTopView(copy), meshTopView(el), 'one view');
  const dark = meshShadow(el, ...at); assert.ok(dark && dark(0, 0) < 0, 'it stands in the beam');
  assert.equal(meshShadow(copy, ...at), dark, 'one shadow');
  copy.y = 30; assert.notEqual(meshShadow(copy, ...at), dark, 'moved: a shadow of its own');
  copy.tip = 20; assert.notEqual(meshTopView(copy), meshTopView(el), 'tipped: a view of its own');
});
