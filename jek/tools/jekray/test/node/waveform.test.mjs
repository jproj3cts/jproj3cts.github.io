/* How far a signal goes (core/waveform.js), against waveforms whose ends are known in closed form: tones that share a period,
   tones of two clocks that share none, a square cut off at its last harmonic, a signal held at a limit; how often a wave
   rises, and what tones too quick to draw fill. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sigEnvelope, sigFreq, sigRange, spanIs } from '../../src/core/waveform.js';

const c = (f, a, p = 0) => ({ f, re: a * Math.cos(p), im: a * Math.sin(p) }), sig = (dc, ...tones) => ({ dc, tones });
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, (what || '') + ': ' + a + ', not ' + b);
const ends = (S, lo, hi, tol, what) => { const R = sigRange(S); near(R.lo, lo, tol, what + ', least'); near(R.hi, hi, tol, what + ', most'); assert.equal(R.mean, S.dc); return R; };
const square = (f, lo, hi, last = 99) => { const T = []; for (let n = 1; n <= last; n += 2) T.push(c(n * f, 2 * (hi - lo) / Math.PI / n, -Math.PI / 2)); return sig((lo + hi) / 2, ...T); };

test('tones that share a period: the ends of the waveform, not the sum of the tones', () => {
  ends(sig(2), 2, 2, 0, 'a level');
  ends(sig(1, c(3, 0.5, 1)), 0.5, 1.5, 1e-12, 'one tone');
  // cos x + cos 2x = 2 u² + u − 1 of u = cos x: from −9/8 (u = −1/4) to 2
  ends(sig(0, c(1, 1), c(2, 1)), -9 / 8, 2, 1e-9, 'cos x + cos 2x');
  // 2 and 3 kHz, which are no harmonics of one another
  const f = x => Math.cos(2 * x) + 0.8 * Math.cos(3 * x + 0.4); let lo = 9, hi = -9;
  for (let i = 0; i < 1e5; i++) { const v = f(2 * Math.PI * i / 1e5); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  ends(sig(0, c(2000, 1), c(3000, 0.8, 0.4)), lo, hi, 1e-7, '2 and 3 kHz');
});

test('two clocks with no common period: every pair of moments comes sooner or later', () => {
  const g = 1000 * Math.SQRT2;
  assert.ok(ends(sig(0, c(1000, 1), c(g, 1, 0.3)), -2, 2, 1e-9, 'two sines').sure);
  // cos a (1 + cos b), whose tones add up to 2 as well: −2 to 2. And (1 + cos a)(1 + cos b)/4, 0 to 1, whose tones add up to 1.25 about 0.25
  ends(sig(0, c(1000, 1), c(1000 + g, 0.5), c(g - 1000, 0.5)), -2, 2, 1e-9, 'a sine times one of the other clock');
  ends(sig(0.25, c(1000, 0.25), c(g, 0.25), c(1000 + g, 0.125), c(g - 1000, 0.125)), 0, 1, 1e-9, 'light through two modulators');
  // hundreds of tones: exp(k cos a) cos(b), a Fourier series of Bessel functions: e^k either way
  const I = (n, k) => { let s = 0; for (let i = 0; i < 400; i++) { const x = Math.PI * (i + 0.5) / 400; s += Math.exp(k * Math.cos(x)) * Math.cos(n * x) / 400; } return s; }, T = [];
  for (let n = -12; n <= 12; n++) T.push(c(Math.abs(1e5 * g + n * 1000), I(Math.abs(n), 1.5)));
  ends(sig(0, ...T), -Math.exp(1.5), Math.exp(1.5), 2e-3, 'a carrier whose size another drive sets');
  // three: no more than the three together, and said not to be known better
  const R = sigRange(sig(0, c(1000, 1), c(g, 1), c(1000 * Math.sqrt(3), 1)));
  near(R.hi, 3, 1e-9); near(R.lo, -3, 1e-9); assert.equal(R.sure, false);
});

test('a square cut off at its last harmonic goes no further than the square', () => {
  const S = square(500, 0, 2.031), raw = Math.max(...Array.from({ length: 4000 }, (_, i) => S.dc + S.tones.reduce((a, t) => a + t.re * Math.cos(2 * Math.PI * t.f * i / 2e6) - t.im * Math.sin(2 * Math.PI * t.f * i / 2e6), 0)));
  assert.ok(raw > 2.031 * 1.05, 'its series rings past, by a tenth: ' + raw);
  const R = sigRange(S);
  assert.ok(R.lo >= 0 && R.hi <= 2.031, 'never past: ' + JSON.stringify(R)); near(R.lo, 0, 0.01); near(R.hi, 2.031, 0.01);
  // where its ends are known they are what is given
  ends(spanIs(S, 0, 2.031), 0, 2.031, 0, 'a chopper’s');
  // only a bound: held within it
  const B = sigRange(spanIs(sig(0.5, c(1, 0.5000001)), 0, 1, false)); assert.ok(B.lo === 0 && B.hi === 1);
});

test('asked again, a signal of thousands of tones is not worked out again', () => {
  const T = [];
  for (let n = -30; n <= 30; n++) for (let m = 0; m <= 30; m++) { const f = n * 1000 + m * 1414.2137; if (m || n > 0) T.push(c(Math.abs(f), Math.exp(-(n * n + m * m) / 50))); }
  const all = T.reduce((a, t) => a + t.re, 0), t0 = performance.now();
  near(sigRange(sig(0, ...T)).hi, all, 1e-6 * all, 'all in step at the start');
  const first = performance.now() - t0, t1 = performance.now();
  for (let i = 0; i < 10; i++) sigRange(sig(0, ...T.map(t => ({ ...t }))));
  const again = (performance.now() - t1) / 10;
  assert.ok(again < first / 10, 'first ' + first.toFixed(0) + ' ms, again ' + again.toFixed(1) + ' ms');
});

test('a wave’s frequency is how often it rises through its middle', () => {
  assert.equal(sigFreq(sig(1)), 0);
  near(sigFreq(sig(0, c(1, 0.01), c(2, 1))), 2, 1e-9, 'a weak 1 Hz under 2 Hz');
  near(sigFreq(square(500, 0, 2)), 500, 1e-9, 'a square');
  near(sigFreq(sig(0, c(1000, 1), c(1414.2, 0.3))), 1000, 0.5, 'a weaker tone of another clock');
  near(sigFreq(sig(0, c(1e6, 1), c(1e6 - 1000, 0.5), c(1e6 + 1000, 0.5))), 1e6, 1e-3, 'a carrier fully modulated');
  near(sigFreq(sig(0, c(1000, 1), c(2000, 0.3))), 1000, 1e-9, 'with a harmonic');
});

test('what tones too quick to draw fill: the waveform while a moment goes by, not the sum of them', () => {
  const S = square(500, 0, 2.031), E = sigEnvelope(spanIs(S, 0, 2.031), () => true);
  assert.deepEqual(E(0, S.dc), [0, 2.031]);
  // a carrier whose size a slow sine sets: cos(2 pi F t)(1 + 0.5 cos(2 pi t)), 1.5 either way at t = 0, 0.5 at half a cycle
  const A = sigEnvelope(sig(0, c(1, 1e-6), c(1e6, 1), c(1e6 - 1, 0.25), c(1e6 + 1, 0.25)), t => t.f > 100);
  for (const [t, a] of [[0, 1.5], [0.25, 1], [0.5, 0.5]]) { const [lo, hi] = A(t, 0); near(hi, a, 0.02, 'at ' + t); near(lo, -a, 0.02, 'at ' + t); }
  assert.equal(sigEnvelope(sig(0, c(1, 1)), t => t.f > 100), null);
});
