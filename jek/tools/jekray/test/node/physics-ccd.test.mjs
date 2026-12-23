/* A CCD sensor's chain against what it must give: the photons in a known energy, one electron a photon at the quantum
   efficiency, Poisson's spread (shot noise the root of the signal), the read noise as the floor, the well and the last
   count as ceilings, a seed's frame repeated, a Bayer sensor's colours where the pattern puts them. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
const C = await import('../../src/core/ccd.js');
const { seededRng } = await import('../../../shared/core/numeric.js');

const flat = [[300, 1], [1100, 1]];
const S0 = { nx: 64, ny: 64, qe: [[400, 0.2], [600, 0.6], [1000, 0.1]], exposure: 1e-3, well: 20000, read: 0, dark: 0, gain: 0, bits: 12, offset: 0 };
const band = (S, W, nm = 633) => [{ nm, W: new Float64Array(S.nx * S.ny).fill(W) }];
const stats = a => { let m = 0; for (const v of a) m += v; m /= a.length; let s = 0; for (const v of a) s += (v - m) * (v - m); return { mean: m, sd: Math.sqrt(s / (a.length - 1)) }; };

test('the photons in a joule: 1 nW at 632.8 nm for 1 ms is 3.186 million of them', () => {
  const n = 1e-9 * 1e-3 * C.ccdPhotons(632.8);
  assert.ok(Math.abs(n / 3.18566e6 - 1) < 1e-4, String(n));
});

test('a curve is read straight between its points and is nothing outside them', () => {
  assert.equal(C.ccdCurve(S0.qe, 500), 0.4);
  assert.ok(Math.abs(C.ccdCurve(S0.qe, 800) - 0.35) < 1e-12);
  assert.equal(C.ccdCurve(S0.qe, 399), 0); assert.equal(C.ccdCurve(S0.qe, 1001), 0);
  assert.equal(C.ccdCurve(S0.qe, 400), 0.2); assert.equal(C.ccdCurve(S0.qe, 1000), 0.1);
});

test('the mean signal is the photons times the quantum efficiency, wavelengths added', () => {
  const S = Object.assign({}, S0), W = 2e-12;
  const mu = C.ccdMean(S, [...band(S, W, 500), ...band(S, W, 800)]);
  const want = W * S.exposure * (C.ccdPhotons(500) * 0.4 + C.ccdPhotons(800) * 0.35);
  assert.ok(Math.abs(mu[100] / want - 1) < 1e-12, mu[100] + ' ' + want);
});

test('with no noise the frame is the mean, to the count: electrons over the gain, plus the offset', () => {
  const S = Object.assign({}, S0, { qe: flat, gain: 2, offset: 100 });
  const mu = new Float64Array(S.nx * S.ny).fill(5000);
  const F = C.ccdFrame(S, mu, { noise: false });
  assert.equal(F.counts[7], 2600); assert.equal(F.e[7], 5000); assert.equal(F.full, 0); assert.equal(F.top, 0);
});

test('shot noise: a pixel’s electrons spread as the root of their mean, small means and large', () => {
  for (const m of [3, 30, 400, 9000]) {
    const rnd = seededRng(7), a = Array.from({ length: 40000 }, () => C.ccdPoisson(m, rnd)), s = stats(a);
    assert.ok(Math.abs(s.mean / m - 1) < 0.01, 'mean at ' + m + ': ' + s.mean);
    assert.ok(Math.abs(s.sd / Math.sqrt(m) - 1) < 0.015, 'spread at ' + m + ': ' + s.sd);
  }
});

test('a frame’s noise is the shot, dark and read noise together (ccdNoise), in counts through the gain', () => {
  const S = Object.assign({}, S0, { nx: 200, ny: 200, qe: flat, well: 1e6, read: 12, dark: 2000, exposure: 0.05, gain: 0.5, bits: 16, offset: 200 });
  const mu = new Float64Array(S.nx * S.ny).fill(1500), F = C.ccdFrame(S, mu, { seed: 3 }), s = stats(F.counts);
  const q = 1500 + 2000 * 0.05, want = C.ccdNoise(S, 1500) / 0.5;
  assert.ok(Math.abs(s.mean - (q / 0.5 + 200)) < 0.5, 'mean ' + s.mean);
  assert.ok(Math.abs(s.sd / want - 1) < 0.02, 'spread ' + s.sd + ' against ' + want);
  assert.ok(Math.abs(C.ccdNoise(S, 1500) - Math.sqrt(1500 + 100 + 144 + 0.25 / 12)) < 1e-9);
});

test('in the dark the frame is the offset, spread by the read noise', () => {
  const S = Object.assign({}, S0, { nx: 200, ny: 200, read: 8, gain: 1, offset: 300, bits: 14 });
  const F = C.ccdFrame(S, new Float64Array(S.nx * S.ny), { seed: 11 }), s = stats(F.counts);
  assert.ok(Math.abs(s.mean - 300) < 0.2, 'mean ' + s.mean);
  assert.ok(Math.abs(s.sd / Math.sqrt(64 + 1 / 12) - 1) < 0.02, 'spread ' + s.sd);
});

test('the well holds no more than it holds, and the last count is the last', () => {
  const S = Object.assign({}, S0, { qe: flat, well: 20000, gain: 4, bits: 12 });
  const mu = new Float64Array(S.nx * S.ny).fill(1e7), F = C.ccdFrame(S, mu, { seed: 5 });
  assert.equal(F.full, S.nx * S.ny); assert.ok(F.e.every(v => v === 20000));
  assert.ok(F.counts.every(v => v === 4095)); assert.equal(F.top, S.nx * S.ny);
  // gain 0: the well spread over the counts, so a full well reads the last count exactly
  const A = Object.assign({}, S, { gain: 0, offset: 50 });
  assert.ok(Math.abs(C.ccdGain(A) - 20000 / (4095 - 50)) < 1e-12);
  assert.equal(C.ccdFrame(A, mu, { noise: false }).counts[0], 4095);
});

test('a seed’s frame is the same frame again, and another seed’s is another', () => {
  const S = Object.assign({}, S0, { read: 5 }), mu = C.ccdMean(S, band(S, 3e-12));
  const a = C.ccdFrame(S, mu, { seed: 42 }).counts, b = C.ccdFrame(S, mu, { seed: 42 }).counts, c = C.ccdFrame(S, mu, { seed: 43 }).counts;
  assert.deepEqual(Array.from(a), Array.from(b));
  assert.notDeepEqual(Array.from(a), Array.from(c));
});

test('a Bayer sensor: each pixel answers with its own colour’s curve, and the picture is put together from its neighbours', () => {
  const R = [[550, 0], [600, 0.5], [700, 0.5]], G = [[480, 0], [530, 0.6], [590, 0]], B = [[400, 0.4], [480, 0.4], [520, 0]];
  const S = Object.assign({}, S0, { nx: 8, ny: 8, bayer: 'RGGB', qeRGB: [R, G, B], well: 1e9, gain: 1, bits: 20 });
  assert.deepEqual([C.bayerAt('RGGB', 0, 0), C.bayerAt('RGGB', 1, 0), C.bayerAt('RGGB', 0, 1), C.bayerAt('RGGB', 1, 1)], [0, 1, 1, 2]);
  assert.deepEqual([C.bayerAt('GBRG', 0, 0), C.bayerAt('GBRG', 1, 0), C.bayerAt('GBRG', 0, 1), C.bayerAt('GBRG', 1, 1)], [1, 2, 0, 1]);
  // red light: only the red pixels answer
  const mu = C.ccdMean(S, band(S, 1e-12, 650));
  assert.ok(mu[0] > 0); assert.equal(mu[1], 0); assert.equal(mu[8], 0); assert.equal(mu[9], 0);
  // an even field of three colours: the picture is even in each
  const all = C.ccdMean(S, [...band(S, 1e-12, 650), ...band(S, 1e-12, 530), ...band(S, 1e-12, 450)]);
  const F = C.ccdFrame(S, all, { noise: false }), [r, g, b] = C.ccdDemosaic(S, F.counts);
  for (const [name, ch, own] of [['red', r, F.counts[0]], ['green', g, F.counts[1]], ['blue', b, F.counts[9]]]) {
    assert.ok(ch.every(v => Math.abs(v - own) < 1e-9), name + ' is not even');
  }
});
