import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../core/numeric.js';

test('complex multiplication, squared magnitude and division use [real, imaginary]', () => {
  const z = [3, 4], w = [1, -2];
  assert.deepEqual(N.cmul(z, w), [11, -2]);
  assert.equal(N.cabs2(z), 25);
  assert.deepEqual(N.cdiv([11, -2], w), z);
});

test('the cross product is right-handed and normalisation handles zero length', () => {
  assert.deepEqual(N.cross3([1, 0, 0], [0, 1, 0]), [0, 0, 1]);
  assert.equal(N.dot3([1, 2, 3], [2, -1, 0]), 0);
  assert.deepEqual(N.unit3([0, 3, 4]), [0, 0.6, 0.8]);
  assert.deepEqual(N.unit3([0, 0, 0]), [0, 0, 0]);
});

test('the same seed reproduces the sequence used by existing simulations', () => {
  const rnd = N.seededRng(42);
  assert.deepEqual(Array.from({ length: 4 }, () => rnd() * 2 ** 32), [2581720956, 1925393290, 3661312704, 2876485805]);
});

test('a small linear system is solved exactly, a singular one refused, and Cholesky agrees with elimination', () => {
  const A = [[4, 1, 2], [1, 5, 3], [2, 3, 6]], b = [1, 2, 3];
  const x = N.solveLinear(A, b);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(A[i].reduce((s, v, j) => s + v * x[j], 0) - b[i]) < 1e-12);
  assert.equal(N.solveLinear([[1, 2], [2, 4]], [1, 2]), null);
  const y = N.solveCholesky(Float64Array.from(A.flat()), b, 3);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(x[i] - y[i]) < 1e-12);
  assert.equal(N.solveCholesky(Float64Array.from([1, 2, 2, 1]), [1, 1], 2), null, 'not positive definite');
});

test('a seeded source repeats, lies in [0, 1) and is spread evenly; its normals have unit variance', () => {
  const a = N.seededRng(42), b = N.seededRng(42), c = N.seededRng(43);
  const xs = Array.from({ length: 20000 }, () => a());
  assert.ok(xs.every((v, i) => v === b() && v >= 0 && v < 1));
  assert.notEqual(xs[0], c());
  const mean = xs.reduce((s, v) => s + v, 0) / xs.length;
  assert.ok(Math.abs(mean - 0.5) < 0.01, 'mean ' + mean);
  const r = N.seededRng(7), gs = Array.from({ length: 20000 }, () => N.randn(r)), v = gs.reduce((s, g) => s + g * g, 0) / gs.length;
  assert.ok(Math.abs(v - 1) < 0.05, 'variance ' + v);
});
