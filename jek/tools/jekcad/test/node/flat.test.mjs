/* A flat face filled with triangles from its outline (core/flat.js): every place in the outline covered once, none in a
   hole, checked against the outline itself at random points. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillFlat, loopsOf, ringArea } from '../../src/core/flat.js';

const ringOf = (c, r, n, t = 0) => Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos(t + 2 * Math.PI * i / n), c[1] + r * Math.sin(t + 2 * Math.PI * i / n)]);
const inRing = (r, p) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function check(rings, what) {
  const idx = fillFlat(rings), pts = rings.flat();
  assert.ok(idx, what + ': filled');
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let area = 0; const tris = [];
  for (let i = 0; i < idx.length; i += 3) { const t = [pts[idx[i]], pts[idx[i + 1]], pts[idx[i + 2]]]; assert.ok(cross(...t) > 0, what + ': each triangle anticlockwise'); area += cross(...t) / 2; tris.push(t); }
  const A = rings.map(r => Math.abs(ringArea(r))), want = 2 * Math.max(...A) - A.reduce((s, a) => s + a, 0);
  assert.ok(Math.abs(area - want) < 1e-9 * Math.max(1, want), what + ': its area ' + area + ' of ' + want);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), lo = [Math.min(...xs), Math.min(...ys)], hi = [Math.max(...xs), Math.max(...ys)];
  // (a corner part way along another triangle's side leaves a crack that lets pixels through)
  if (/plate/.test(what)) for (const t of tris) for (const p of pts) for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3], d = (p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1]), L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2; if (cross(a, b, p) === 0 && d > 1e-9 && d < L2 - 1e-9) assert.fail(what + ': ' + p + ' stands on the side ' + a + ' to ' + b); }
  for (let k = 0; k < 1500; k++) {
    const p = [lo[0] + rnd() * (hi[0] - lo[0]), lo[1] + rnd() * (hi[1] - lo[1])];
    const inside = rings.reduce((s, r) => s !== inRing(r, p), false), n = tris.filter(t => cross(t[0], t[1], p) > 0 && cross(t[1], t[2], p) > 0 && cross(t[2], t[0], p) > 0).length;
    assert.equal(n, inside ? 1 : 0, what + ': ' + p + ' covered ' + n + ' times');
  }
}
test('a flat face’s outline is filled once over, its holes left open', () => {
  check([[[0, 0], [4, 0], [4, 3], [0, 3]]], 'a rectangle');
  check([[[0, 0], [0, 6], [2, 6], [2, 2], [6, 2], [6, 0]]], 'an L, drawn clockwise');
  const holes = []; for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) holes.push(ringOf([10 + i * 11, 10 + j * 11], 2.5, 63));
  check([...holes.slice(0, 50), [[0, 0], [120, 0], [120, 120], [0, 120]], ...holes.slice(50)], 'a plate of a hundred holes');
  check([ringOf([0, 0], 10, 97, 0.1), ringOf([0, 0], 9.5, 41)], 'a thin ring');
  const star = ringOf([0, 0], 1, 60).map((p, i) => (i % 2 ? [p[0] * 20, p[1] * 20] : [p[0] * 7, p[1] * 7]));
  check([star, ...ringOf([0, 0], 4.5, 7).map(c => ringOf(c, 1.4, 20, 0.3))], 'a star with seven holes');
  for (let k = 0; k < 25; k++) {
    const N = 5 + Math.floor(rnd() * 60), blob = Array.from({ length: N }, (_, i) => { const a = 2 * Math.PI * i / N, r = 20 + 25 * rnd(); return [r * Math.cos(a), r * Math.sin(a)]; });
    const hs = []; for (let t = 0; t < 30; t++) { const r = 0.4 + 2 * rnd(), a = 2 * Math.PI * rnd(), d = rnd() * 12, c = [d * Math.cos(a), d * Math.sin(a)]; if (d + r < 13 && hs.every(h => Math.hypot(h[0] - c[0], h[1] - c[1]) > h[2] + r + 0.05)) hs.push([...c, r]); }
    check([blob, ...hs.map(h => ringOf(h, h[2], 3 + Math.floor(rnd() * 30), rnd()))], 'outline ' + k);
  }
});
test('polylines end to end make loops; ones that touch or are left over make none', () => {
  const sq = [[[0, 0, 0], [1, 0, 0]], [[1, 1, 0], [1, 0, 0]], [[1, 1, 0], [0, 1, 0]], [[0, 0, 0], [0, 1, 0]]];
  const L = loopsOf(sq, 1e-6);
  assert.equal(L.length, 1); assert.equal(L[0].length, 4);
  assert.equal(loopsOf(sq.slice(0, 3), 1e-6), null);
  assert.equal(loopsOf(sq.concat(sq.map(l => l.map(p => [-p[0], -p[1], 0]))), 1e-6), null);
});
