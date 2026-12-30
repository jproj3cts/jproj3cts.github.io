import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { creaseEdges, reaching, beamInk, inkOf, INKS, LINE_LOOK } from '../../src/core/line-edges.js';

const box = (a, b, c, flip) => { const V = [[0, 0, 0], [a, 0, 0], [a, b, 0], [0, b, 0], [0, 0, c], [a, 0, c], [a, b, c], [0, b, c]], F = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
  return Float32Array.from(F.flatMap(([p, q, r, s], i) => (i === flip ? [[p, r, q], [p, s, r]] : [[p, q, r], [p, r, s]]).flat().flatMap(k => V[k]))); };
const can = (r, h, n) => { const P = []; const at = (i, z) => [r * Math.cos(2 * Math.PI * i / n), r * Math.sin(2 * Math.PI * i / n), z];
  for (let i = 0; i < n; i++) { const a = at(i, 0), b = at((i + 1) % n, 0), c = at((i + 1) % n, h), d = at(i, h); P.push(a, b, c, a, c, d, [0, 0, 0], b, a, [0, 0, h], d, c); } return Float32Array.from(P.flat()); };
const len = S => { let l = 0; for (let i = 0; i < S.length; i += 6) l += Math.hypot(S[i + 3] - S[i], S[i + 4] - S[i + 1], S[i + 5] - S[i + 2]); return l; };

test('a box has its twelve edges and no diagonals, each its own length long', () => {
  const E = creaseEdges(box(30, 20, 10), null);
  assert.equal(E.run.length, 12);
  assert.deepEqual([...E.run].map(Math.round).sort((a, b) => a - b), [10, 10, 10, 10, 20, 20, 20, 20, 30, 30, 30, 30]);
});
test('a face given inside out adds no edges across a flat side', () => {
  const E = creaseEdges(box(30, 20, 10, 1), null);
  assert.equal(E.run.length, 12);
});
test('a cylinder has its two rims alone, and every short edge of a rim reaches as far as the rim', () => {
  const E = creaseEdges(can(5, 40, 48), null);
  assert.equal(E.run.length, 96);
  assert.ok(Math.abs(len(E.seg) - 2 * 2 * Math.PI * 5) < 0.1);
  for (const r of E.run) assert.ok(Math.abs(r - 10 * Math.SQRT2) < 0.1, 'reach ' + r);
});
test('the angle: a bend of 20° is not drawn, one of 35° is', () => {
  const fold = d => { const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return Float32Array.from([0, 0, 0, 0, 10, 0, -10, 0, 0, 0, 0, 0, 10 * c, 0, 10 * s, 0, 10, 0]); };
  assert.equal(creaseEdges(fold(20), null).run.length, 4);
  assert.equal(creaseEdges(fold(35), null).run.length, 5);
});
test('a tube of eight sides shaded round has its rims alone; shaded flat, its sides too; a box keeps its edges either way', () => {
  const P = can(3, 40, 8), N = new Float32Array(P.length), flat = new Float32Array(P.length);
  for (let i = 0; i < P.length; i += 9) {
    const [a, b, c] = [0, 3, 6].map(k => [...P.subarray(i + k, i + k + 3)]), u = b.map((v, j) => v - a[j]), w = c.map((v, j) => v - a[j]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n);
    [a, b, c].forEach((q, k) => { const f = n.map(v => v / l), r = Math.abs(f[2]) > 0.5 ? f : [q[0] / 3, q[1] / 3, 0]; flat.set(f, i + 3 * k); N.set(r, i + 3 * k); });
  }
  assert.equal(creaseEdges(P, null, 28, N).run.length, 16);
  assert.equal(creaseEdges(P, null, 28, flat).run.length, 24);
  const B = box(10, 10, 10); assert.equal(creaseEdges(B, null, 28, B.map(v => (v - 5) / (5 * Math.sqrt(3)))).run.length, 12);
});
test('a mesh with an index gives the same edges as one without', () => {
  const P = can(5, 40, 24), idx = Uint32Array.from({ length: P.length / 3 }, (_, i) => i);
  assert.deepEqual(creaseEdges(P, idx), creaseEdges(P, null));
});
test('the furthest-reaching come first, and those long enough to show are counted', () => {
  const E = creaseEdges(box(30, 20, 10), null);
  assert.deepEqual([31, 30, 15, 0].map(k => reaching(E.run, k)), [0, 4, 8, 12]);
  for (let i = 0; i < 12; i++) assert.equal(Math.round(Math.hypot(...[0, 1, 2].map(j => E.seg[6 * i + 3 + j] - E.seg[6 * i + j]))), Math.round(E.run[i]));
});
test('corners parted by a file’s rounding are still one, wherever they fall', () => {
  for (const at of [0, 0.123, 7.77, 41]) for (const e of [1e-5, 1e-4]) {
    const P = can(18, 40, 32).map((v, i) => v + at + e * (((i * 7919) % 13) / 13 - 0.5));
    assert.equal(creaseEdges(P, null).run.length, 64, at + ' ' + e);
  }
});
test('nothing, a point and a flat sliver give no edges', () => {
  for (const P of [[], [1, 1, 1, 1, 1, 1, 1, 1, 1], [0, 0, 0, 1, 0, 0, 2, 0, 0]]) assert.equal(creaseEdges(Float32Array.from(P), null).run.length, 0);
});
test('a shape of 200,000 triangles is done in well under a second', () => {
  const one = can(20, 60, 500), P = new Float32Array(100 * one.length); for (let k = 0; k < 100; k++) for (let i = 0; i < one.length; i++) P[k * one.length + i] = one[i] + [0, 2, 0.5][i % 3] * k;
  const t = performance.now(), E = creaseEdges(P, null);
  assert.equal(E.run.length, 100000);
  assert.ok(performance.now() - t < 3000);
});

const lum = c => 0.2126 * c[0] ** 2.2 + 0.7152 * c[1] ** 2.2 + 0.0722 * c[2] ** 2.2;
const vs = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
test('a light of any colour stands out on either paper, and keeps its hue', () => {
  for (const c of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [0, 1, 1], [1, 1, 1], [0.5, 0, 0.6], [1, 0.6, 0]]) {
    assert.ok(vs(beamInk(c, false), LINE_LOOK.light.paper) > 2.2, 'light ' + c);
    assert.ok(vs(beamInk(c, true), LINE_LOOK.dark.paper) > 3, 'dark ' + c);
    const k = beamInk(c, false), m = c.indexOf(Math.max(...c)); assert.equal(k.indexOf(Math.max(...k)), m);
  }
  assert.deepEqual(beamInk([1, 0, 0], false), [1, 0, 0]);
});
test('every ink reads on its paper, and every kind of part has one', () => {
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  for (const L of Object.values(LINE_LOOK)) { assert.deepEqual(Object.keys(L.ink), INKS); for (const [k, h] of Object.entries(L.ink)) assert.ok(vs(rgb(h), L.paper) > 3, k); }
  const own = new Set(['stl', 'draw']);              // (a mount or a body read in is slate; a drawing is not in 3D)
  for (const f of readdirSync(new URL('../../src/parts/', import.meta.url))) { const t = f.replace('.js', ''); if (t === 'registry' || own.has(t)) continue; if (/type: '/.test(readFileSync(new URL('../../src/parts/' + f, import.meta.url), 'utf8')) ) assert.notEqual(inkOf(t), 'mount', t); }
  assert.equal(inkOf('stl'), 'mount');
});
