/* A signal clipped hard, at any moment: what a scope draws of it, times and measures, and where it puts a part it drives as the
   bench is seen in time, against the same worked out here directly at each moment, a sum of sines held to a limit twice over, and
   through one pole step by step in time. Its edges last a small part of a millisecond and the tones that are kept of it end near
   150 Hz, so none of this can come from the tones. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const { ELEC, scopeBand, scopeSignals } = await import('../../src/engines/elec.js');
const EL = await import('../../src/engines/elec.js');
const TRACE = await import('../../src/engines/trace.js');
const { INST } = await import('../../src/ui/instruments.js');
const { CLOCK, setClockT } = await import('../../src/state/clock.js');

const NEAR = [1.23, 2.72, 3.14], APART = [Math.SQRT2, Math.E, Math.PI];        // of a common period of 100 s, and of none
const hold = v => Math.max(-1, Math.min(1, v)), wave = F => t => hold(2 * hold(20 * F.reduce((a, f) => a + Math.sin(2 * Math.PI * f * t), 0)));
const SCOPE = { id: 'O', kind: 'scope' };
function bench(F, last = [SCOPE], opt = [], end = null) {
  const els = [...F.map((f, i) => ({ id: 'G' + i, kind: 'sig', wave: 'sine', f, amp: 1, offset: 0 })), { id: 'S', kind: 'sum', ga: 1, gb: 1 }, { id: 'T', kind: 'sum', ga: 1, gb: 1 }, { id: 'A', kind: 'amp', gain: 20, vmax: 1, en: 0, bw: 1e12 }, { id: 'B', kind: 'amp', gain: 2, vmax: 1, en: 0, bw: 1e12 }, ...last];
  const w = [[['G0', 0], ['S', 0]], [['G1', 0], ['S', 1]], [['S', 2], ['T', 0]], [['G2', 0], ['T', 1]], [['T', 2], ['A', 0]], [['A', 1], ['B', 0]]]; let from = ['B', 1];
  for (const b of last) { w.push([from, [b.id, 0]]); from = [b.id, 1]; }
  if (end) w.push([from, end]);
  loadProject({ format: 'jekray', version: 1, name: 'edges', light: { rays: false, envelope: true, field: false }, elements: [...els.map((e, i) => ({ type: 'elec', name: e.id, x: -300 + i * 40, y: 100, angle: 0, ...e })), ...opt], fibres: w.map(([a, b]) => ({ a, b, wire: true })) });
  TRACE.setLastTraceKey(null); TRACE.traceScene();
  return EL.solve();
}
/* x through one pole of time tau (or what the pole takes off it), at N moments dt apart from 0, in steps of h */
function poled(x, tau, dt, N, take = false) {
  const m = Math.ceil(dt / Math.min(tau / 400, dt / 4)), h = dt / m, a = Math.exp(-h / tau), out = []; let y = 0;
  for (let i = -Math.ceil(20 * tau / h); i <= (N - 1) * m; i++) { y = a * y + (1 - a) * x((i - 0.5) * h); if (i >= 0 && i % m === 0) out.push(take ? x(i * h) - y : y); }
  return out;
}
const worst = (v, w) => v.reduce((a, x, i) => Math.max(a, Math.abs(x - w[i])), 0);
const N = 1200, at = (x, dt) => Array.from({ length: N }, (_, i) => x(i * dt));
/* the first whole rise of x from 10 to 90 % of -1 to 1, looked for a microsecond at a time */
const riseOf = x => { for (let t = 0, a = null, was = x(0); ; t += 1e-6) { const v = x(t); if (was < -0.8 && v >= -0.8) a = t; if (a !== null && v >= 0.8) return t - a; was = v; } };

test('a scope\'s trace of three sines clipped twice, gains 20 and 2: at every moment the clamp\'s, its edges and flat tops too', () => {
  for (const F of [NEAR, APART]) {
    const R = bench(F), S = scopeSignals(getEl('O'))[0], x = wave(F);
    assert.ok(!S.refused, JSON.stringify([...R.warn]));
    for (const span of [1, 0.01, 10]) { const dt = span / (N - 1); assert.ok(worst(INST.trace(S, span, N).v, at(x, dt)) < 1e-6, F + ' over ' + span + ' s: ' + worst(INST.trace(S, span, N).v, at(x, dt))); }
    const rise = INST.measureOne('rise', S).v, want = riseOf(x), fall = INST.measureOne('fall', S).v;
    assert.ok(Math.abs(rise - want) < 3e-6, `${F}: rises in ${rise} s, ${want} worked out`);
    assert.ok(fall > 2e-4 && fall < 5e-3, 'falls in ' + fall);
    assert.ok(Math.abs(INST.measureOne('vpp', S).v - 2) < 1e-6);
    const t = INST.trigAt(S, 'rise', 0.3); assert.ok(t.ok && Math.abs(x(t.t0) - 0.3) < 1e-6 && x(t.t0 + 1e-5) > x(t.t0 - 1e-5), 'triggered at ' + t.t0);
    assert.ok(!INST.trigAt(S, 'rise', 1.5).ok);
  }
});

test('the scope\'s own bandwidth and its AC coupling, and a filter on the way, act on that waveform', () => {
  for (const F of [NEAR, APART].map(L => L.map(f => 4e6 * f))) {
    bench(F); const S = scopeSignals(getEl('O'))[0], span = 2.5e-7, dt = span / (N - 1), e = worst(INST.trace(S, span, N).v, poled(wave(F), 1 / (2 * Math.PI * 1e8), dt, N));
    assert.ok(e < 2e-3, 'at 100 MHz: ' + e);
    const r = INST.measureOne('rise', S).v; assert.ok(Math.abs(r / 3.497e-9 - 1) < 0.01, 'a pole\'s 0.35 / 100 MHz: ' + r);
  }
  for (const F of [NEAR, APART]) {
    const dt = 1 / (N - 1), rc = f => 1 / (2 * Math.PI * f);
    bench(F, [{ ...SCOPE, c1: 'ac' }]); const a = worst(INST.trace(scopeSignals(getEl('O'))[0], 1, N).v, poled(wave(F), rc(10), dt, N, true));
    bench(F, [{ id: 'L', kind: 'lpf', order: 1, fc: 30 }, SCOPE]); const l = worst(INST.trace(scopeSignals(getEl('O'))[0], 1, N).v, poled(wave(F), rc(30), dt, N));
    assert.ok(a < 0.005, 'AC coupled: ' + a); assert.ok(l < 0.005, 'through 30 Hz: ' + l);
  }
});

test('seen in time, a clipped signal puts the part it drives where it is at that moment, and the light on a detector follows', () => {
  for (const F of [NEAR, APART]) for (const part of ['laser', 'eom']) {
    const x = wave(F), R = bench(F, [], [{ type: 'source', id: 'L', name: 'L', x: -100, y: 0, angle: 0, gauss: true, w0: 0.3, wavelength: 1064, power: 1, pol: 's', ...(part === 'laser' ? { ext: true, modk: 20 } : {}) },
      ...(part === 'eom' ? [{ type: 'eom', id: 'M', name: 'M', x: 0, y: 0, angle: 0, length: 6, emode: 'amplitude', bias: 90, beta: 0, loss: 0, vpi: 5 }] : []),
      { type: 'detector', id: 'P', name: 'P', x: 150, y: 0, angle: 180, length: 10, bandwidth: 1e6, gain: 1000, material: 'custom', resp: 1 }], [part === 'laser' ? 'L' : 'M', 0]);
    CLOCK.on = new Map(ELEC.driveAll().map(g => [g.id, null])); CLOCK.rate = 1;
    let e = 0;
    // (about an edge, a ten-thousandth of a second at a time, and over some seconds)
    try { for (let k = 0; k < 400; k++) { const t = k < 100 ? k * 1e-4 : k * 0.0371; setClockT(t); e = Math.max(e, Math.abs(ELEC.driveLevel(ELEC.driveAll()[0].to[0]) - x(t))); } } finally { CLOCK.on = null; setClockT(0); }
    assert.ok(e < 1e-6, `${part}, ${F}: ${e} V out`);
    const S = R.out.get('P#0'), y = v => (part === 'laser' ? 1 + 0.2 * v : (1 + Math.cos(Math.PI / 2 + Math.PI * v / 5)) / 2), v = INST.trace(S, 1, N).v, k = v[600] / y(x(600 / (N - 1)));
    const off = worst(v.map(q => q / k), at(t => y(x(t)), 1 / (N - 1))); assert.ok(k > 0 && off < 2e-3, `the light, ${part}, ${F}: ${off}`);
  }
});

test('a clipped signal of a long period costs a scope no more than its few tones did, on every trace', () => {
  const least = f => Math.min(...[1, 2, 3].map(() => { const t = process.cpuUsage(); f(); return process.cpuUsage(t).user / 1000; }));
  for (const F of [NEAR, NEAR.map(f => 1e6 * f)]) {
    const S = bench(F).out.get('B#1'), ms = [least(() => scopeBand(Object.assign({}, S))), least(() => INST.trace(scopeBand(S), 1 / F[0], N))];
    assert.ok(S.tones.length <= 4000 && ms[1] < 60, F + ': ' + ms + ' ms');
  }
});
