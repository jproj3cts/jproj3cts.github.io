/* The oscilloscope's bandwidth is on its signals (TB-30): one pole at 100 MHz, or at 20 MHz with its limit on, in size and in
   phase, on what it draws, measures, multiplies and triggers by; a slow wave is as it was. Against the pole worked out here,
   and a square wave through one pole stepped through time. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';

const E = await engine(), X = await import('../../src/engines/elec.js'), { INST } = await import('../../src/ui/instruments.js');
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, (what || '') + ': ' + a + ', not ' + b);
const gen = (id, o) => ({ type: 'elec', kind: 'sig', id, name: id, x: -400, y: 0, angle: 0, wave: 'sine', f: 1000, amp: 1, offset: 0, ...o });
const wire = (a, b, j = 0) => ({ a: [a, 0], b: [b, j], wire: true });
/* a scope (its settings o) with generators on Ch1, Ch2 and its external trigger */
function scope(o, ...G) {
  E.EL.loadProject({ format: 'jekray', version: 1, elements: [...G.map((g, i) => gen('G' + i, g)), { type: 'elec', kind: 'scope', id: 'O', name: 'O', x: 0, y: 0, angle: 0, ...o }], fibres: G.map((g, i) => wire('G' + i, 'O', i)) });
  E.TRACE.traceScene();
  const el = E.ST.project.elements.find(e => e.id === 'O');
  return { el, ch: X.scopeSignals(el) };
}
const m = (kind, ...S) => INST.measureOne(kind, ...S).v;

test('a sine comes through smaller by √(1 + (f/B)²) and later by atan(f/B)', () => {
  for (const [bwl, B] of [['off', 1e8], ['on', 2e7]]) for (const f of [1e3, 1e7, 1e8, 2e9]) {
    const { ch: [S] } = scope({ bwl }, { f, amp: 2 }), A = 2 / Math.hypot(1, f / B), lag = Math.atan(f / B), what = f + ' Hz, ' + bwl;
    near(m('vpp', S), 2 * A, 1e-9, what); near(m('max', S), A, 1e-9, what); near(m('rms', S), A / Math.SQRT2, 1e-9, what); near(m('freq', S), f, 1e-6 * f, what);
    const span = 2 / f, T = INST.trace(S, span, 400);
    T.v.forEach((v, k) => near(v, A * Math.sin(2 * Math.PI * f * k * span / 399 - lag), 1e-9, what + ', sample ' + k));
  }
  near(m('max', scope({}, { f: 2e9, amp: 2 }).ch[0]), 0.1, 2e-4, 'a 2 GHz, 2 V sine');
});
test('the noise ends where the scope’s pole has it: π/2 times the bandwidth', () => {
  for (const [bwl, B] of [['off', 1e8], ['on', 2e7]]) {
    E.EL.loadProject({ format: 'jekray', version: 1, elements: [{ type: 'elec', kind: 'noise', id: 'N', name: 'N', x: -40, y: 0, angle: 0, psd: 10, bw: 1e10 }, { type: 'elec', kind: 'scope', id: 'O', name: 'O', x: 0, y: 0, angle: 0, bwl }], fibres: [wire('N', 'O')] });
    const sd = INST.trace(X.scopeSignals(E.ST.project.elements[1])[0], 1e-3, 100).sd, want = 1e-8 * Math.sqrt(B * Math.atan(1e10 / B));
    near(sd / want, 1, 0.01, bwl);
  }
});
test('a square wave: its tops as far as one pole lets them come, its slow ones untouched, its edges 2.2 time constants', () => {
  const B = 1e8, tau = 1 / (2 * Math.PI * B);
  for (const f of [1e3, 1e6, 1e7, 1e8]) {
    const { ch: [S] } = scope({}, { wave: 'square', f, amp: 1, offset: 0.5 });
    // settled, it goes to and fro between ± tanh(T / 4 tau)
    const top = Math.tanh(1 / f / 4 / tau);
    near(m('vpp', S), 2 * top, f < 1e7 ? 1e-4 : 0.012, f + ' Hz'); near(m('mean', S), 0.5, 1e-12, 'its level');
    for (const v of INST.trace(S, 3 / f, 1200).v) assert.ok(v <= 1.5 + 1e-9 && v >= -0.5 - 1e-9, 'never past the square');
  }
  near(m('rise', scope({}, { wave: 'square', f: 1e7, amp: 1 }).ch[0]), Math.log(9) * tau, 0.12 * Math.log(9) * tau, 'its rise');
});
test('its sum, product and external trigger are of what comes through', () => {
  const G = [{ f: 1e8, amp: 1 }, { f: 1e8, amp: 1 }, { f: 1e8, amp: 1 }];
  near(m('max', scope({ math: 'add' }, ...G).ch[2]), Math.SQRT2, 1e-9, 'the sum');
  near(scope({ math: 'mul' }, ...G).ch[2].dc, 0.25, 1e-9, 'the product’s mean, half the squares of 1/√2');
  near(m('max', X.scopeExt(scope({ tsrc: 'ext' }, ...G).el)), Math.SQRT1_2, 1e-9, 'its external trigger');
});
test('a photodiode’s own oscilloscope has it too; its spectrum and its list of tones do not', () => {
  const S = { dc: 1, unit: 'V', psd: null, tones: [{ f: 1e8, re: 1, im: 0 }, { f: 2e8, re: 1, im: 0, incoh: true }] }, F = X.scopeBand(S);
  near(Math.hypot(F.tones[0].re, F.tones[0].im), Math.SQRT1_2, 1e-12); near(F.tones[0].im / F.tones[0].re, -1, 1e-12);
  assert.ok(F.tones[1].incoh); assert.equal(S.tones[0].re, 1); assert.equal(X.scopeBand(S), F, 'kept');
});
test('a short pulse keeps its top: 5 ns at 10 MHz comes to (1 − e^(−2πBw)) / (1 − e^(−2πBT)) through one pole', () => {
  const { ch: [S] } = scope({}, { wave: 'pulse', f: 1e7, duty: 5 }), want = (1 - Math.exp(-2 * Math.PI * 1e8 * 5e-9)) / (1 - Math.exp(-2 * Math.PI * 1e8 * 1e-7));
  near(m('max', S), want, 0.004, 'its top'); near(m('min', S), 0, 1e-3, 'its foot');
  near(Math.max(...INST.trace(S, 1e-7, 2001).v), want, 0.004, 'as drawn');
});
