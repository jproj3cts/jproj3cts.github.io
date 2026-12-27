/* What a servo leaves of a disturbance on the light it holds: 1 / (1 + L) of it at every frequency, whatever makes the
   disturbance (engines/loop.js: a modulator's own drive, whose light beats on the photodiode, a generator on a modulator, a
   chopper, a laser's power input) and however long the loop is solved for. Below its unity gain the servo takes the
   disturbance out, near it it still takes some, turned in phase, and far above it the light is as with no servo. Two
   disturbances at one frequency add with their phases. The light is checked against its own equations stepped here by RK4: a
   laser of 1 mW through the servo's modulator (V_pi of 5 V, at half its light), then the disturbance; u' = ki (P - setpoint). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { shownReading, solve } = await import('../../src/engines/elec.js');
const { loopOf } = await import('../../src/engines/loop.js');
const { CLOCK } = await import('../../src/state/clock.js');

const W = f => 2 * Math.PI * f, KI = 1e5, SP = 0.2, B = 0.1, VPI = 5;
const laser = (id, y, o) => Object.assign({ id, type: 'source', name: 'Laser ' + id, x: -50, y, angle: 0, wavelength: 1064, width: 0.5, rays: 1, gauss: true, w0: 0.3, z0: 50, power: 1, ext: true, modk: 100, pol: 's' }, o);
const mod = (id, x, o) => Object.assign({ id, type: 'eom', name: 'EOM ' + id, x, y: 0, angle: 0, length: 3, emode: 'amplitude', vpi: VPI, bias: 90, beta: 0, fm: 1, ext: true }, o);
const gen = (f, amp, phase) => ({ id: 'G', type: 'elec', kind: 'sig', name: 'G', x: 0, y: 100, angle: 0, wave: 'sine', f, amp, phase: phase || 0 });
/* the bench: P's signal, with the servo's loop closed or open; more: what disturbs the light, and its wires; into: what the
   photodiode is wired to, the servo unless said */
const bench = (more, wires, servo, into) => {
  CLOCK.live = false; CLOCK.at = null;
  const S = Object.assign({ id: 'S', type: 'elec', kind: 'servo', name: 'Servo', x: 0, y: 60, angle: 0, sign: 1, sp: SP, kp: 0, ki: KI, ilim: 10, voff: 0, bw: 1e9, tsim: 0.01, lock: 'on' }, servo);
  const P = { id: 'P', type: 'detector', name: 'PD', x: 50, y: 0, angle: 180, length: 12, material: 'custom', resp: 1, gain: 1000, bandwidth: 1e9 };
  const elements = [laser('L', 0), mod('E', 0), P, S].filter(e => !more.some(q => q.id === e.id)).concat(more);
  loadProject({ format: 'jekray', version: 1, name: 't', ghosts: false, light: { rays: false, envelope: true, field: false }, elements,
    fibres: [['P', 0, into || 'S', 0], ['S', 2, 'E', 0], ...wires].map(([a, pa, b, pb]) => ({ a: [a, pa], b: [b, pb], wire: true })) });
  TRACE.setLastTraceKey(null); TRACE.traceScene();
  return solve().out.get('P#0');
};
const toneAt = (S, f) => S.tones.filter(q => Math.abs(q.f / f - 1) < 1e-4).reduce((a, q) => [a[0] + q.re, a[1] + q.im], [0, 0]), size = c => Math.hypot(...c);
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, what + ': ' + a + ' for ' + b);
// the light the modulators pass, at a phase past the middle of their fringe: a volt more, less light
const pass = ph => (1 - Math.sin(ph)) / 2;
/* the light P(t, u) with the servo's integral stepped, over a cycle once it has settled: its tone at f, and its mean */
function stepped(P, f) {
  const n = Math.max(1000, Math.ceil(KI * 5 / f)), h = 1 / f / n, d = (t, u) => KI * (P(t, u) - SP), pre = Math.ceil(0.002 * f) * n;
  let u = 0, re = 0, im = 0, dc = 0;
  for (let k = -pre; k < n; k++) {
    const t = k * h, p = P(t, u);
    if (k >= 0) { re += 2 * p * Math.cos(W(f) * t) / n; im -= 2 * p * Math.sin(W(f) * t) / n; dc += p / n; }
    const a = d(t, u), b = d(t + h / 2, u + h / 2 * a), c = d(t + h / 2, u + h / 2 * b), e = d(t + h, u + h * c);
    u += h / 6 * (a + 2 * b + 2 * c + e);
  }
  return { tone: [re, im], dc };
}
/* a disturbance's bench at f: { more, wires }, and the light it leaves, by the laws of what makes it. A modulator's own
   drive is a sine, of the other sign than volts on its input */
const KINDS = {
  'a modulator\u2019s own drive': f => ({ more: [mod('M', 20, { beta: B, fm: f / 1e6 })], wires: [], by: t => pass(-B * Math.sin(W(f) * t)) }),
  'a generator on a modulator': f => ({ more: [mod('M', 20), gen(f, B * VPI / Math.PI)], wires: [['G', 0, 'M', 0]], by: t => pass(B * Math.sin(W(f) * t)) }),
  'a generator on the laser\u2019s power': f => ({ more: [gen(f, B)], wires: [['G', 0, 'L', 0]], by: t => 1 + B * Math.sin(W(f) * t) }),
};
// (the loop's gain: ki times the light a volt on the servo's modulator moves, over 2 pi f. It is under 1 past 2.4 or 4.6 kHz)
const DEEP = [100, 1000], ROUND = [2500, 4600, 10000], ABOVE = [30000, 100000];

for (const [what, of] of Object.entries(KINDS)) test('the light a servo leaves of ' + what + ': 1 / (1 + L) of it, from 100 Hz to 100 kHz', () => {
  for (const f of [...DEEP, ...ROUND, ...ABOVE]) {
    const { more, wires, by } = of(f), open = size(toneAt(bench(more, wires, { lock: 'off' }), f)), shut = bench(more, wires), L = loopOf(getEl('S'));
    const u = solve().out.get('S#2').dc, k = by(0), want = stepped((t, v) => pass(Math.PI * v / VPI) * by(t), f), got = toneAt(shut, f);
    assert.ok(!L.osc && !L.notes.length, f + ' Hz: ' + JSON.stringify([L.osc, L.notes]));
    // (one tone there, the disturbance and the servo's answer added up)
    assert.equal(shut.tones.filter(q => Math.abs(q.f / f - 1) < 1e-3).length, 1, f + ' Hz: one tone');
    near(size(got.map((v, i) => v - want.tone[i])), 0, 0.01 * size(want.tone) + 1.5e-4, f + ' Hz, its tone, in size and phase');
    near(shut.dc, SP, 2e-4, f + ' Hz, the mean');
    // the same by the loop's sensitivity, for a small swing: the open light's (the servo at 0 V) at the light held
    const g = KI * k * Math.PI / VPI / 2 * Math.cos(Math.PI * u / VPI), s = 1 / Math.hypot(1, g / W(f));
    near(size(got), open * SP / (pass(0) * k) * s, 0.03 * open * s + 2e-4, f + ' Hz, by the loop\u2019s gain');
    if (ABOVE.includes(f)) near(size(got) / (open * SP / (pass(0) * k)), 1, 0.02, f + ' Hz, as with no servo');
  }
});

test('the servo on the modulator that has its own drive: one light, held', () => {
  for (const f of [1000, 10000]) {
    const S = bench([mod('E', 0, { beta: B, fm: f / 1e6 })], []), want = stepped((t, v) => pass(Math.PI * v / VPI - B * Math.sin(W(f) * t)), f);
    near(size(toneAt(S, f).map((v, i) => v - want.tone[i])), 0, 0.01 * size(want.tone) + 1.5e-4, f + ' Hz'); near(S.dc, SP, 2e-4, 'the mean');
    const [lo, hi] = shownReading(getEl('P')).span.mw;
    near((hi - lo) / 2, size(want.tone), 0.03 * size(want.tone) + 3e-4, f + ' Hz, what the panel says it swings by');
  }
});

test('a chopper\u2019s light beside the held beam: each harmonic by the loop\u2019s gain there', () => {
  const chop = f => [laser('L2', 3, { power: 0.02 }), { id: 'C', type: 'chopper', name: 'Chopper', x: 0, y: 3, angle: 0, length: 3, f, duty: 50, phase: 0 }];
  for (const f of [100, 1000, 3000, 10000, 40000]) {
    const O = bench(chop(f), [], { lock: 'off' }), S = bench(chop(f), []), g = KI * Math.PI / VPI / 2 * Math.cos(Math.PI * solve().out.get('S#2').dc / VPI);
    for (const k of [1, 3, 5]) {
      const [a, b] = toneAt(O, k * f), x = g / W(k * f), d = 1 + x * x, want = [(a - b * x) / d, (a * x + b) / d];
      near(size(toneAt(S, k * f).map((v, i) => v - want[i])), 0, 0.01 * size(want) + 7e-5, k * f + ' Hz');
    }
    near(S.dc, SP, 1e-4, 'the mean');
  }
});

test('two disturbances at one frequency: together, against each other and a quarter turn apart', () => {
  for (const f of [1000, 10000]) for (const ph of [0, 90, 180]) {
    // (a modulator's own drive and a generator on its input)
    const S = bench([mod('M', 20, { beta: B, fm: f / 1e6 }), gen(f, B * VPI / Math.PI, ph)], [['G', 0, 'M', 0]]);
    const want = stepped((t, v) => pass(Math.PI * v / VPI) * pass(B * (Math.sin(W(f) * t + ph * Math.PI / 180) - Math.sin(W(f) * t))), f);
    near(size(toneAt(S, f).map((v, i) => v - want.tone[i])), 0, 0.01 * size(want.tone) + 2e-4, f + ' Hz, ' + ph + ' degrees');
    // two modulators, each its own way: the generator's and the first's own
    if (f > 1000) continue;
    const T = bench([mod('M', 20, { beta: B, fm: f / 1e6 }), mod('N', 30), gen(f, B * VPI / Math.PI, ph)], [['G', 0, 'N', 0]]);
    const two = stepped((t, v) => pass(Math.PI * v / VPI) * pass(-B * Math.sin(W(f) * t)) * pass(B * Math.sin(W(f) * t + ph * Math.PI / 180)), f);
    near(size(toneAt(T, f)), size(two.tone), 0.02 * size(two.tone) + 2e-4, f + ' Hz, two modulators, ' + ph + ' degrees');
  }
});

test('near its unity gain with a lag in the loop a servo makes the swing larger, and by as much as it does', () => {
  // (a low-pass of order 1 at 2 kHz before the servo: L = g / (i w (1 + i f / 2000)))
  const F = { id: 'F', type: 'elec', kind: 'lpf', name: 'F', x: 0, y: 30, angle: 0, fc: 2000, order: 1 };
  const at = (f, lock) => size(toneAt(bench([mod('M', 20, { beta: 0.02, fm: f / 1e6 }), F], [['F', 1, 'S', 0]], { lock }, 'F'), f));
  let most = 0;
  for (const f of [300, 1500, 2500, 4000, 40000]) {
    const open = at(f, 'off'), shut = at(f, 'on'), g = KI * Math.PI / VPI / 4 * Math.cos(Math.PI * solve().out.get('S#2').dc / VPI), x = f / 2000;
    const l = [-g / W(f) * x / (1 + x * x), -g / W(f) / (1 + x * x)], s = 1 / Math.hypot(1 + l[0], l[1]);
    near(shut / (open * SP / 0.25), s, 0.02 * s + 0.01, f + ' Hz'); most = Math.max(most, shut / (open * SP / 0.25));
  }
  assert.ok(most > 1.15, 'its bump: ' + most);
});

test('however long the loop is solved for: a drive quicker than its steps is followed all the same', () => {
  for (const tsim of [0.002, 0.2]) for (const what of Object.keys(KINDS)) {
    const f = 10000, { more, wires, by } = KINDS[what](f), S = bench(more, wires, { tsim }), want = stepped((t, v) => pass(Math.PI * v / VPI) * by(t), f);
    near(size(toneAt(S, f).map((v, i) => v - want.tone[i])), 0, 0.015 * size(want.tone), tsim + ' s, ' + what);
    assert.deepEqual(loopOf(getEl('S')).notes, []);
  }
});

test('a disturbance as large as the light: solved in the traces a loop has, with nothing to say', () => {
  for (const f of [1000, 10000]) {
    const S = bench([mod('M', 20), gen(f, 1.5)], [['G', 0, 'M', 0]], { sp: 0.05 }), L = loopOf(getEl('S'));
    assert.deepEqual([L.osc, L.notes], [null, []], f + ' Hz'); near(S.dc, 0.05, 2.5e-4, f + ' Hz, the mean');
  }
});

test('a modulator\u2019s own slow drive in Live: the photodiode\u2019s light held at every moment', () => {
  bench([mod('M', 20, { beta: B, fm: 5e-7 })], []);
  CLOCK.live = true;
  for (const T of [0, 0.5, 1, 1.5]) { CLOCK.at = T; TRACE.traceScene(); near(shownReading(getEl('P')).mw, SP, 1e-3, T + ' s'); }
  CLOCK.live = false; CLOCK.at = null;
});
