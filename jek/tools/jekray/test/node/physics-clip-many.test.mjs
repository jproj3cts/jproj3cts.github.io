/* A signal held at an amplifier's or a photodetector's limit whose frequencies share no period: its harmonics and its products
   against Rice's integral for a sum of sines (and noise) through a limiter, c(n) = 2/pi int sin(uL) / u^2 e^{-u^2 s^2 / 2}
   prod J_n(A u) sin(u dc + |n| pi / 2) du, worked out here, and against a long run through time, sampled and transformed here.
   Two to five frequencies are followed, in a bounded time; six are refused, and said to be. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const EL = await import('../../src/engines/elec.js');
const { manyClocks } = await import('../../src/core/many-clocks.js');
const I = EL.ELEC_IN;

// J_0 .. J_n of x by Miller's downward recurrence
function bessels(n, x) {
  const out = new Float64Array(n + 1), N = 2 * Math.ceil((Math.max(n, x) + 20 + Math.sqrt(40 * Math.max(n, x))) / 2);
  let a = 0, b = 1e-300, s = 0;
  for (let k = N; k > 0; k--) {
    const c = 2 * k / x * b - a; a = b; b = c;
    if (k - 1 <= n) out[k - 1] = b;
    if (k % 2 === 1 && k > 1) s += 2 * b;
    if (Math.abs(b) > 1e200) { a /= 1e200; b /= 1e200; s /= 1e200; for (let i = 0; i <= n; i++) out[i] /= 1e200; }
  }
  return out.map(v => v / (s + b));
}
// the coefficients at the combinations ks (each number 0 or more) of dc + sum A cos, with noise sd, held within +-L
function rice(A, dc, L, sd, ks, top = 500, h = 0.05) {
  const most = Math.max(...ks.flat()), c = ks.map(() => 0);
  for (let u = h / 2; u < top; u += h) {
    const J = A.map(a => bessels(most, a * u)), w = 2 / Math.PI * Math.sin(u * L) / (u * u) * Math.exp(-u * u * sd * sd / 2) * h;
    ks.forEach((k, q) => { c[q] += w * k.reduce((p, n, i) => p * J[i][n], 1) * Math.sin(u * dc + k.reduce((s, n) => s + n, 0) * Math.PI / 2); });
  }
  return c;
}
const upTo = (D, most) => { const L = [], go = (k, o) => { if (k.length === D) { L.push(k); return; } for (let n = 0; n <= most - o; n++) go([...k, n], o + n); }; go([], 0); return L; };
const F = [1000, 1414.2135, 1732.0508, 2645.7513, 3316.6248, 4123.1056], AMPS = [1, 0.83, 0.71, 0.62, 0.55, 0.5];
const signal = (dc, tones, noise = 0) => { const S = I.zero('V'); S.dc = dc; S.tones = tones.map(([f, re, im = 0]) => ({ f, re, im })); if (noise) S.psd.fill(noise * noise / 1e10); return S; };
const at = (S, f) => S.tones.find(t => Math.abs(t.f - f) < 1e-7 * f) || { re: 0, im: 0, none: true };
const power = S => S.dc ** 2 + S.tones.reduce((a, t) => a + (t.re ** 2 + t.im ** 2) / 2, 0) + I.noiseRms(S, 0.01, 1e10) ** 2;

for (const [D, right] of [[2, 1e-5], [3, 6e-5], [4, 1e-4], [5, 6e-4]]) test(`${D} sines of no common period held at a limit: every harmonic and product to ${right} of the range, against Rice's integral, in a bounded time`, () => {
  const A = AMPS.slice(0, D), size = Math.hypot(...A), ks = upTo(D, [0, 0, 9, 7, 5, 4][D]);
  for (const [lev, dc, sd] of [[0.1, 0.05, 0], [0.3, 0.1, 0], [0.8, 0.4, 0], [1.4, 0.2, 0], [0.5, 0.1, 0.02], [0.5, 0.1, 0.5]]) {
    const L = lev * size, notes = [], S = signal(dc, A.map((a, i) => [F[i], a]), sd), want = rice(A, dc, L, sd ? I.noiseRms(S, 0.01, 1e10) : 0, ks);
    const t0 = performance.now(), O = I.clipSig(S, -L, L, 'Its output', m => notes.push(m), true), ms = performance.now() - t0;
    assert.ok(!O.refused && notes.length === 1 && /held at the end of its range/.test(notes[0]), JSON.stringify(notes));
    assert.ok(ms < 3000, ms + ' ms');
    // (a product too weak to keep is under the weakest that is)
    const weakest = Math.min(...O.tones.map(t => Math.hypot(t.re, t.im)));
    ks.forEach((k, i) => {
      const f = k.reduce((s, n, j) => s + n * F[j], 0), q = f ? at(O, f) : { re: O.dc, im: 0 }, w = (f ? 2 : 1) * want[i];
      const off = q.none ? Math.max(0, Math.abs(w) - weakest) : Math.hypot(q.re - w, q.im);
      assert.ok(off <= right * 2 * L, `${k} at ${lev}, noise ${sd}: ${q.re} against ${w}, ${off / 2 / L} of the range`);
    });
  }
});

test('and against a long run through time: three tones of any phase, held, sampled and transformed under a window', () => {
  const T = [[1000, 0.9, 0.3], [1414.2135, -0.2, 0.7], [23456.789, 0.4, -0.5]], dc = 0.15, L = 0.7, O = I.clipSig(signal(dc, T), -L, L, 'x', () => {}, true);
  // 2 s of it at 2 MHz, about; a Blackman-Harris window's side lobes are 92 dB down, a few hertz off
  const N = 1 << 22, rate = 2.0971e6, x = new Float64Array(N); let sum = 0;
  for (let n = 0; n < N; n++) {
    const t = n / rate, p = 2 * Math.PI * n / N, w = 0.35875 - 0.48829 * Math.cos(p) + 0.14128 * Math.cos(2 * p) - 0.01168 * Math.cos(3 * p);
    const v = T.reduce((s, [f, re, im]) => s + re * Math.cos(2 * Math.PI * f * t) - im * Math.sin(2 * Math.PI * f * t), dc);
    x[n] = w * Math.max(-L, Math.min(L, v)); sum += w;
  }
  for (const k of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [2, -1, 0], [1, 1, 0], [-1, -1, 1], [-2, 0, 1], [0, 2, 1], [3, 0, 0], [1, -2, 1]]) {
    const f = k.reduce((s, n, i) => s + n * T[i][0], 0); let re = 0, im = 0;
    for (let n = 0; n < N; n++) { const a = 2 * Math.PI * f * n / rate; re += x[n] * Math.cos(a); im -= x[n] * Math.sin(a); }
    const q = at(O, f); assert.ok(Math.hypot(q.re - 2 * re / sum, q.im - 2 * im / sum) < 2e-4 * 2 * L, `${k}: ${q.re}, ${q.im} against ${2 * re / sum}, ${2 * im / sum}`);
  }
});

test('its mean square is that of the held waveform, its noise in it, to what the weakest products left out carry', () => {
  let seed = 1; const u = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  for (const [D, sd, tol] of [[2, 0, 0.001], [3, 0.3, 0.005], [5, 0, 0.005], [5, 0.3, 0.005]]) {
    const A = AMPS.slice(0, D), L = 0.5 * Math.hypot(...A), S = signal(0.1, A.map((a, i) => [F[i], a]), sd), s = sd ? I.noiseRms(S, 0.01, 1e10) : 0, O = I.clipSig(S, -L, L, 'x', () => {}, true);
    let sq = 0; const N = 2e6;
    for (let n = 0; n < N; n++) { let v = 0.1; for (const a of A) v += a * Math.cos(2 * Math.PI * u()); if (s) v += s * Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()); sq += Math.max(-L, Math.min(L, v)) ** 2; }
    assert.ok(Math.abs(power(O) / (sq / N) - 1) < tol, `${D} tones, noise ${sd}: ${power(O)} against ${sq / N}`);
  }
});

test('the frequencies a signal is made of: products placed on them, a share found, near ones and a carrier\'s sidebands kept apart', () => {
  const K = L => { const T = L.map(([f, a]) => ({ f, re: a, im: 0 })), R = manyClocks(T); if (R) T.forEach((t, i) => { if (R.at[i]) assert.ok(Math.abs(R.at[i].reduce((s, n, d) => s + n * R.K[d], 0) - t.f) < 1e-8 * t.f, 'placed at ' + t.f); }); return R && R.K.length; };
  const r = F[1];
  assert.equal(K([[1000 + r, 1], [r - 1000, 1], [1000, 0.5]]), 2);
  assert.equal(K([[1000, 1], [r, 1], [(1000 + r) / 3, 1]]), 2);
  assert.equal(K([[1e9, 1], [1e9 + 1000, 0.3], [1e9 - 1000, 0.3], [3e9 / Math.PI, 1]]), 3);
  const square = f => Array.from({ length: 50 }, (_, i) => [(2 * i + 1) * f, 1 / (2 * i + 1)]);
  assert.equal(K(F.slice(0, 5).flatMap(square)), 5);
  assert.equal(K(F.map(f => [f, 1])), null);
});

const bench = (tones, B) => {
  const els = tones.map(([f, amp], i) => ({ id: 'G' + i, kind: 'sig', wave: 'sine', f, amp, offset: 0 })), w = []; let from = ['G0', 0];
  for (let i = 1; i < tones.length; i++) { els.push({ id: 'S' + i, kind: 'sum', ga: 1, gb: 1 }); w.push([from, ['S' + i, 0]], [['G' + i, 0], ['S' + i, 1]]); from = ['S' + i, 2]; }
  els.push({ id: 'B', ...B }, { id: 'F', kind: 'lpf', fc: 1e6 }); w.push([from, ['B', 0]], [['B', 1], ['F', 0]]);
  loadProject({ format: 'jekray', version: 1, name: 'm' + tones.length, elements: els.map((e, i) => ({ type: 'elec', name: e.id, x: i * 40, y: 0, angle: 0, ...e })), fibres: w.map(([a, b]) => ({ a, b, wire: true })) });
  return EL.solve();
};
test('on the bench: an amplifier clips three generators to those products, and refuses six, as does what it feeds', () => {
  const amp = { kind: 'amp', gain: 2, vmax: 1, en: 0, bw: 1e9 }, A = AMPS.slice(0, 3).map(a => 2 * a), R = bench(A.map((a, i) => [F[i], a / 2]), amp), S = R.out.get('B#1');
  const ks = upTo(3, 5), want = rice(A, 0, 1, 0, ks);
  ks.forEach((k, i) => { const f = k.reduce((s, n, j) => s + n * F[j], 0); if (f) assert.ok(Math.abs(Math.hypot(at(S, f).re, at(S, f).im) - Math.abs(2 * want[i])) < 4e-4, k + ''); });
  assert.ok(!R.out.get('F#1').refused && R.warn.get('B').some(m => /held at the end of its range/.test(m)));
  const Q = bench(F.map((f, i) => [f, AMPS[i]]), amp);
  assert.ok(Q.out.get('B#1').refused && Q.out.get('F#1').refused);
  assert.ok(Q.warn.get('B').some(m => /more than 5 frequencies that share no period/.test(m)) && Q.warn.get('F').some(m => /clipped upstream/.test(m)), JSON.stringify([...Q.warn]));
});
