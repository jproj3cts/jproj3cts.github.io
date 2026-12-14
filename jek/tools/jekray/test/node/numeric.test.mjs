/* The small numerics the engines share (core/numeric.js, core/sag.js, core/special.js), against closed forms:
   a linear system solved exactly and a singular one refused; Cholesky agreeing with elimination; a seeded source
   repeating and spread evenly; the sag of a sphere and of a conic; and the series J_n agreeing with J0 and J1. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
const N = await import('../../src/core/numeric.js');
const SG = await import('../../src/core/sag.js');
const SP = await import('../../src/core/special.js');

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

test('the sag of a sphere, of a conic, with aspheric terms; NaN or the edge beyond the sphere’s own', () => {
  const R = 50, c = 1 / R;
  for (const r of [0, 5, 10, 20]) assert.ok(Math.abs(SG.sagR2(c, 0, 0, null, null, r * r, false) - (R - Math.sqrt(R * R - r * r))) < 1e-12);
  // a paraboloid (k = -1): r² / 2R exactly
  assert.ok(Math.abs(SG.sagR2(c, -1, 0, null, null, 400, false) - 400 / (2 * R)) < 1e-12);
  assert.ok(Math.abs(SG.sagR2(c, 0, 1e-3, [1e-6, 1e-9], [1e-2], 100, false) - (R - Math.sqrt(R * R - 100) + 1e-3 * 100 + 1e-6 * 1e4 + 1e-9 * 1e6 + 1e-2 * 10)) < 1e-12);
  assert.ok(Number.isNaN(SG.sagR2(c, 0, 0, null, null, 60 * 60, false)));
  assert.ok(Math.abs(SG.sagR2(c, 0, 0, null, null, 60 * 60, true) - c * 3600) < 1e-12, 'clamped to the edge');
  // in the plane of the fields: a cylinder curved out of it is flat there
  assert.equal(SG.sagInPlane({ R: 50, cyl: 'x', A: [1e-6] }, 10), 0);
  assert.ok(Math.abs(SG.sagInPlane({ R: 50 }, 10) - (R - Math.sqrt(R * R - 100))) < 1e-12);
});

test('the series J_n agrees with J0 and J1, and J_{-n} = (-1)^n J_n', () => {
  for (const x of [0, 0.5, 2.4048255577, 5, 11.9]) {
    const [j0, j1] = SP.besselJ01(x);
    assert.ok(Math.abs(SP.besselJn(0, x) - j0) < 1e-13 && Math.abs(SP.besselJn(1, x) - j1) < 1e-13, 'at ' + x);
    assert.ok(Math.abs(SP.besselJn(-2, x) - SP.besselJn(2, x)) < 1e-15 && Math.abs(SP.besselJn(-3, x) + SP.besselJn(3, x)) < 1e-15);
  }
  assert.ok(Math.abs(SP.besselJ01(2.4048255577)[0]) < 1e-9, 'the first zero of J0');
});

test('J0 asked for alone is the pair’s J0 to the last bit, either side of 12 and of zero', () => {
  let seed = 12345;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const xs = [0, -0, 1e-300, 1e-9, 2.4048255577, 11.999999999, 12, 12.000000001, -12, 40, 1e3, 1e6, -7.5];
  for (let i = 0; i < 20000; i++) xs.push((rnd() - 0.3) * (i % 3 ? 40 : 4000));
  for (const x of xs) assert.ok(Object.is(SP.besselJ0(x), SP.besselJ01(x)[0]), 'at ' + x);
});

test('the Hankel transform, four rows of its kernel at a time, is the plain row-by-row sum to the last bit', async () => {
  const { qdht, hankel, ihankel } = await import('../../src/engines/field.js');
  let seed = 7;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5;
  for (const N of [1, 3, 7, 64, 129, 130, 131]) {                    // rows left over after the fours: 1, 3, 3, 0, 1, 2, 3
    const Q = qdht(N), R = 3.7, re = Float64Array.from({ length: N }, rnd), im = Float64Array.from({ length: N }, rnd);
    const plain = scale => {
      const or = new Float64Array(N), oi = new Float64Array(N);
      for (let m = 0; m < N; m++) {
        let sr = 0, si = 0;
        for (let n = 0; n < N; n++) { const c = Q.C[m * N + n]; sr += c * (re[n] * Q.inv[n]); si += c * (im[n] * Q.inv[n]); }
        or[m] = sr * scale; oi[m] = si * scale;
      }
      return [or, oi];
    };
    const V = Q.S / (2 * Math.PI * R);
    for (const [got, want] of [[hankel(Q, R, re, im), plain(1 / (Math.PI * V * V))], [ihankel(Q, R, re, im), plain(1 / (Math.PI * R * R))]])
      for (let i = 0; i < N; i++) assert.ok(Object.is(got[0][i], want[0][i]) && Object.is(got[1][i], want[1][i]), 'N ' + N + ', row ' + i);
  }
});

test('a cut’s four numbers written in place are the ones cutVec returns, to the last bit', async () => {
  const { cutVec, cutVecTo } = await import('../../src/engines/beam-tree.js');
  let seed = 99;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5;
  const n = 40, arr = () => Float64Array.from({ length: n }, rnd), J = [0.6, 0.1, -0.3, 0.7], o = [0, 0, 0, 0];
  const round = { x: Float64Array.from({ length: n }, (_, i) => 0.05 + 0.1 * i), re: arr(), im: arr(), sym: true, b: 3.1 };
  const flat = { x: Float64Array.from({ length: n }, (_, i) => -2 + 0.1 * i), re: arr(), im: arr(), sym: false, b: 0 };
  const vec = { ...flat, re2: arr(), im2: arr(), b: -1.7 }, vecRound = { ...round, re2: arr(), im2: arr() };
  for (const c of [round, flat, vec, vecRound]) for (const par of [0, 1])
    for (const x of [0, 0.01, 0.05, 0.3333, -0.3333, 1.95, -1.95, 1.9, -2, -2.5, 3.95, 3.96, 7, -7]) {
      const want = cutVec(c, x, J, par), got = cutVecTo(c, x, J, par, o);
      for (let k = 0; k < 4; k++) assert.ok(Object.is(got[k], want[k]), 'x ' + x + ', number ' + k);
    }
});

test('a mask’s footprint asked through each side alone, or not at all where a side is one number, is the footprint asked through the pair, to the last bit', async () => {
  const { maskFns, maskFootprint } = await import('../../src/core/mask.js');
  let seed = 5;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5;
  let jumps = 0;
  for (const el of [{ amp: '0.6*cos(2*pi*x/1.5)', delay: '0' }, { amp: '1', delay: 'mod(x/0.1 + theta/(2*pi), 1)' }, { amp: 'circ(r/0.5)', delay: 'step(x)*0.5' }, { amp: '1/x', delay: 'rect(x/0.3)*0.25+y' }]) {
    const fn = maskFns(el).fn, pair = (u, v, lam) => fn(u, v, lam);        // the second has no delay of its own: a mod's table
    assert.equal(typeof fn.delay, 'function');
    for (let i = 0; i < 4000; i++) {
      const u = i % 50 ? rnd() * 2 : 0, v = i % 77 ? rnd() * 2 : 0, du = 10 ** (rnd() * 3 - 2), dv = 10 ** (rnd() * 3 - 2), radial = i % 5 === 0;
      assert.ok(Object.is(fn.delay(u, v, 633e-6), fn(u, v, 633e-6)[1]));
      const a = maskFootprint(fn, u, v, du, dv, 633e-6, radial), b = maskFootprint(pair, u, v, du, dv, 633e-6, radial);
      assert.equal(a === null, b === null);
      if (a) { jumps++; for (let k = 0; k < 3; k++) assert.ok(Object.is(a[k], b[k])); }
    }
  }
  assert.ok(jumps > 500, 'samples with a jump in them were among those tried: ' + jumps);
  // a side with no x, y, r, theta or lambda in it is one number everywhere, which the footprint then never asks the formula for
  const K = el => { const f = maskFns(el).fn; return [f.constA, f.constD]; };
  assert.deepEqual(K({ amp: '1', delay: '0' }), [1, 0]);
  assert.deepEqual(K({ amp: '2*pi', delay: 'x' }), [2 * Math.PI, null]);
  assert.deepEqual(K({ amp: 'r<1', delay: '1/0' }), [null, 0]);
  assert.deepEqual(K({ amp: 'theta', delay: '3/lambda' }), [null, null]);
});

test('both components of a polarised field read at once are each the one read on its own, to the last bit', async () => {
  const { interp2, interp2Both } = await import('../../src/engines/field2d.js');
  let seed = 31;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5;
  const N = 16, arr = () => Float64Array.from({ length: N * N }, rnd);
  const F = { N, re: arr(), im: arr(), re2: arr(), im2: arr(), ax: { d: 0.1 }, ay: { d: 0.07 } };
  for (let i = 0; i < 3000; i++) {
    const x = rnd() * 2, y = rnd() * 1.4, [a, b] = interp2(F, x, y), [c, d] = interp2(F, x, y, F.re2, F.im2), got = interp2Both(F, x, y);
    assert.ok(Object.is(got[0], a) && Object.is(got[1], b) && Object.is(got[2], c) && Object.is(got[3], d), 'at ' + x + ', ' + y);
  }
});

test('a polarised field read with its slopes: the value is the plain reading to the last bit, the slopes the interpolant’s own', async () => {
  const { interp2Both, interp2Grad } = await import('../../src/engines/field2d.js');
  let seed = 77;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5;
  const N = 16, arr = () => Float64Array.from({ length: N * N }, rnd);
  const F = { N, re: arr(), im: arr(), re2: arr(), im2: arr(), ax: { d: 0.1 }, ay: { d: 0.07 } };
  let inside = 0, worst = 0;
  for (let i = 0; i < 3000; i++) {
    const x = rnd() * 2, y = rnd() * 1.4, plain = interp2Both(F, x, y), G = interp2Grad(F, x, y);
    for (let k = 0; k < 4; k++) assert.ok(Object.is(G.v[k], plain[k]), 'value at ' + x + ', ' + y);
    // against a difference of the plain reading over a step that stays inside one cell (the interpolant is a cubic there)
    const h = 1e-6, cell = (u, d) => Math.floor((u + h) / d + N / 2) === Math.floor((u - h) / d + N / 2);
    if (!plain.some(v => v !== 0) || !cell(x, 0.1) || !cell(y, 0.07)) continue;
    inside++;
    const xp = interp2Both(F, x + h, y), xm = interp2Both(F, x - h, y), yp = interp2Both(F, x, y + h), ym = interp2Both(F, x, y - h);
    for (let k = 0; k < 4; k++) worst = Math.max(worst, Math.abs(G.dx[k] - (xp[k] - xm[k]) / (2 * h)), Math.abs(G.dy[k] - (yp[k] - ym[k]) / (2 * h)));
  }
  assert.ok(inside > 1000, 'points inside the grid: ' + inside);
  assert.ok(worst < 1e-6, 'the slopes against a difference of the reading, of values of order 1 over 0.1 mm: ' + worst);
});

test('a mask’s edge check a row at a time answers as the check of each sample alone', async () => {
  const { maskFns, maskFootprint, maskFootprintRow, maskRows } = await import('../../src/core/mask.js');
  const lam = 633e-6, N = 96;
  // [amplitude, delay, the samples' size, the fewest that should need no model]
  const masks = [
    ['1', 'mod(x/0.1 + theta/(2*pi), 1)', 0.004, 0.9],                 // a forked grating: whole-wave resets and a vortex's core
    ['1', '-(sqrt(r^2+10000)-100)/lambda', 0.01, 0.9],                  // a lens's phase, steep and smooth
    ['1', '0.5*step(x)', 0.01, 0.9],                                    // a half-wave step
    ['circ(r/0.2)', '0', 0.01, 0.8],                                    // a hole
    ['1', '0.5*step(sin(2*pi*x/0.07))', 0.004, 0.5],                    // a binary grating
    ['0.6*cos(2*pi*x/1.5)+0.4*sin(2*pi*x/0.5)', '0', 0.01, 0.8],       // an amplitude that swings
    ['1', '0.25*(step(x)+step(y))', 0.01, 0.9],                         // steps both ways
    ['exp(-r^2/0.1)', 'theta/(2*pi)', 0.01, 0.9],                       // a vortex under a Gaussian
  ];
  for (const [amp, delay, d, share] of masks) {
    const fn = maskFns({ amp, delay }).fn, S = maskRows(N);
    let edges = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      // (off the formula's own axes, as a grid on a part met off its centre is)
      const u = (i - N / 2 + 0.31) * d, v = (j - N / 2 + 0.17) * d;
      const a = maskFootprintRow(S, i, fn, u, v, d, d, lam), b = maskFootprint(fn, u, v, d, d, lam, false);
      assert.deepEqual(a, b, delay + ' · ' + amp + ' at ' + i + ', ' + j);
      if (b) edges++;
    }
    assert.ok(S.fast >= share * N * N, delay + ' · ' + amp + ': ' + S.fast + ' of ' + N * N + ' samples needed no model');
    if (/step|circ/.test(amp + delay)) assert.ok(edges > 0, 'and its edges are found');
  }
  // a grid out of step (a dark sample skipped, a row begun) goes the long way and answers the same
  const fn = maskFns({ amp: '1', delay: '0.5*step(x)' }).fn, S = maskRows(8);
  assert.deepEqual(maskFootprintRow(S, 3, fn, 0.001, 0, 0.01, 0.01, lam), maskFootprint(fn, 0.001, 0, 0.01, 0.01, lam, false));
  assert.equal(S.fast, 0);
});

test('a surface that only passes the light: the short matrix is the full one', async () => {
  const P = await import('../../src/engines/polarisation.js');
  const one = P.polCoeff({ surf: {}, mode: 'M' }, 633);
  assert.ok(one.unit, 'a mask’s coefficients are marked as changing nothing');
  assert.ok(!P.polCoeff({ surf: { kind: 'mirror', el: { reflect: 99 } }, mode: 'R' }, 633).unit, 'a mirror’s are not');
  let s = 12345; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 - 0.5; };
  for (const up of [false, true]) for (let k = 0; k < 2000; k++) {
    // a beam along c (rising where up), a sample's ray a little off it, a normal anywhere near
    const c = up ? [0.6 * Math.cos(0.2), 0.8 * Math.cos(0.2), Math.sin(0.2)] : [0.6, 0.8, 0], ex = [-0.8, 0.6, 0], ey = up ? [-0.6 * Math.sin(0.2), -0.8 * Math.sin(0.2), Math.cos(0.2)] : [0, 0, 1];
    const tx = 0.3 * rnd(), ty = 0.3 * rnd();
    let d = [0, 1, 2].map(i => c[i] + tx * ex[i] + ty * ey[i]); const L = Math.hypot(...d); d = d.map(v => v / L);
    let n = [c[0] + 0.5 * rnd(), c[1] + 0.5 * rnd(), c[2] + 0.5 * rnd()]; const Ln = Math.hypot(...n); n = n.map(v => v / Ln);
    const eIn = up ? { sg: 1, v: ex, u: ey, d: c } : { sg: 1, v: ex }, A = new Float64Array(8), B = new Float64Array(8);
    P.polMatrixTo(A, one, ...d, ...n, ...d, eIn, eIn, ...c, 0, 0);
    P.polUnitTo(B, ...d, eIn, eIn, ...c);
    for (let i = 0; i < 8; i++) assert.ok(Math.abs(A[i] - B[i]) < 1e-13, 'element ' + i + ': ' + A[i] + ' against ' + B[i]);
  }
});
