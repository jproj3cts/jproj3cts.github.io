/* How a servo's loop is stepped (engines/loop.js timeRun): the light and the drives are of one moment, so a loop that is
   stable stays so whatever its gain, one that is not swings as its own equations stepped here do, and a sampler's hold
   still delays it; what a slow drive leaves on a held light is the loop's own lag at every frequency, whatever the run's
   length. The benches of test/usersim/files: a laser of 1 mW whose power the servo holds through a modulator. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { ELEC, shownReading, solve } = await import('../../src/engines/elec.js');
const { loopOf } = await import('../../src/engines/loop.js');

const W = f => 2 * Math.PI * f;
const open = (name, set, change) => {
  const P = JSON.parse(readFileSync(new URL('../usersim/files/' + name + '.jekray', import.meta.url)));
  for (const [id, o] of Object.entries(set || {})) Object.assign(P.elements.find(e => e.id === id), o);
  if (change) change(P);
  loadProject(P); TRACE.setLastTraceKey(null); TRACE.traceScene(); solve();
  return loopOf(getEl('S'));
};
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, what + ': ' + a + ' for ' + b);

test('a proportional gain of 1 and more holds the light: the modulator off the beam, 0.4 mW at every gain', () => {
  // (the loop kp + ki / s through two poles at 100 MHz: its phase never reaches -180 degrees)
  for (const kp of [0.97, 1, 1.2, 2, 20]) {
    const L = open('power-lock', { E: { y: 62 }, S: { kp } });
    assert.ok(!L.osc && !L.notes.length, kp + ': ' + JSON.stringify([L.osc, L.notes]));
    near(shownReading(getEl('P')).mw, 0.4, 1e-6, 'the light at a gain of ' + kp); near(L.u, -0.6, 1e-6, 'the servo');
  }
  // and whatever the step
  for (const dt of [2.5e-5, 2.5e-6, 2.5e-7]) near(open('power-lock', { E: { y: 62 }, S: { kp: 1.2, dt } }).u, -0.6, 1e-6, 'in steps of ' + dt);
});

test('its way there is the loop\u2019s own: the light against the two equations it obeys', () => {
  // P = 1 + u, u = kp e + I (the poles at 100 MHz far quicker; the photodiode's own noise is in the run), I' = ki e: e = -(0.6 + I) / (1 + kp), so e(t) = e0 exp(-ki t / (1 + kp))
  for (const kp of [0.5, 1, 3]) {
    const L = open('power-lock', { E: { y: 62 }, S: { kp } });
    let worst = 0;
    L.t.forEach((t, i) => { if (t > 1e-5) worst = Math.max(worst, Math.abs(L.series.e[i] + 0.6 / (1 + kp) * Math.exp(-2000 * t / (1 + kp)))); });
    assert.ok(worst < 1e-4, 'gain ' + kp + ', off by ' + worst + ' V');
  }
});

/* The ringing bench stepped here by RK4: a Butterworth low-pass of order 3 at fc, u held to -0.6 to -0.4, the light 1 + u */
function ring(kp, fc, T) {
  const w = W(fc), h = 1 / fc / 2000, held = v => Math.min(-0.4, Math.max(-0.6, v));
  const d = ([a, b, c]) => { const u = held(-0.5 + kp * (0.5 - c)); return [w * (1 + u - a), w * b1(a, b, c), w * (b)]; };
  // (s + 1)(s^2 + s + 1): a the first pole's output, c the pair's, b its slope over w
  const b1 = (a, b, c) => a - b - c;
  let s = [1, 0, 1]; const cross = []; let lo = 9, hi = 0;
  for (let n = 0; n * h < T; n++) {
    const add = (p, q, k) => p.map((v, i) => v + k * q[i]), k1 = d(s), k2 = d(add(s, k1, h / 2)), k3 = d(add(s, k2, h / 2)), k4 = d(add(s, k3, h)), was = s[2];
    s = s.map((v, i) => v + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    if (n * h > T / 2) { if (was < 0.5 && s[2] >= 0.5) cross.push(n * h + h * (0.5 - was) / (s[2] - was)); lo = Math.min(lo, s[2]); hi = Math.max(hi, s[2]); }
  }
  return { f: (cross.length - 1) / (cross[cross.length - 1] - cross[0]), amp: (hi - lo) / 2 };
}

test('a loop past its gain margin swings as its own equations do; under it, it settles', () => {
  const L = open('power-lock-ringing'), R = ring(14, 1000, 0.05);
  assert.ok(L.osc && Math.abs(L.osc.f / R.f - 1) < 1e-3, 'at ' + (L.osc && L.osc.f) + ' for ' + R.f);
  // (the low-pass's output, which the servo reads: e = 0.5 - it)
  const E = L.series.e.slice(L.series.e.length >> 1), amp = (Math.max(...E) - Math.min(...E)) / 2;
  near(amp, R.amp, 0.005 * R.amp, 'its error\u2019s swing');
  // (a Butterworth of order 3 turns the phase through 180 degrees at sqrt 2 fc, where it passes 1/3)
  assert.ok(!open('power-lock-ringing', { S: { kp: 2.7 } }).osc && open('power-lock-ringing', { S: { kp: 3.3, tsim: 0.2 } }).osc, 'its gain margin at 3');
});

test('a sampler\u2019s hold is a delay in the loop: a gain under 1 settles, over 1 it swings at half the sample rate', () => {
  // u[k + 1] = -kp (1 + u[k] - 0.5) - 0.5: the light over its balance is turned over and multiplied by kp each sample
  const at = kp => open('power-lock-ringing', { S: { kp, sp: 0.5, voff: -0.45, tsim: 0.02 } }, P => { Object.assign(P.elements.find(e => e.id === 'F'), { kind: 'daq', name: 'DAQ', rate: 10000, bits: 24, range: 10 }); });
  const A = at(0.8), B = at(1.25);
  assert.ok(!A.osc, JSON.stringify(A.osc)); near(A.u, -0.45 - 0.05 * 0.8 / 1.8, 1e-4, 'settled');
  assert.ok(B.osc && Math.abs(B.osc.f / 5000 - 1) < 1e-3, 'swings: ' + JSON.stringify(B.osc));
});

test('a loop that swings too quickly for its steps is not solved, and says how to; over a shorter time it is', () => {
  const L = open('power-lock-ringing', { F: { fc: 1e8 } });
  assert.ok(L.refused && L.notes.some(n => /oscillate/.test(n) && /Loop solved for/.test(n)), JSON.stringify(L.notes));
  const Q = open('power-lock-ringing', { F: { fc: 1e8 }, S: { tsim: 1e-5 } });
  // (the low-pass, the photodiode's pole and the servo's, all at 100 MHz: 180 degrees where x has turned them all through it)
  let lo = 0.1, hi = 1.4; for (let k = 0; k < 60; k++) { const x = (lo + hi) / 2; if (3 * Math.atan(x) + Math.atan2(x, 1 - x * x) < Math.PI) lo = x; else hi = x; }
  assert.ok(Q.osc && Math.abs(Q.osc.f / (lo * 1e8) - 1) < 5e-3, JSON.stringify(Q.osc) + ' for ' + lo * 1e8);
});

/* What a modulator's sine leaves on the held light, its equations stepped here: P = T (1 + kp e + I), e = 0.4 - P, I' = ki e,
   T = (1 + sin(pi v / Vpi)) / 2 */
function ripple(f) {
  const kp = 1, ki = 2000, T = t => (1 + Math.sin(Math.PI * 0.5 * Math.sin(W(f) * t) / 5)) / 2;
  const light = (t, I) => { const q = T(t); return q * (1 + 0.4 * kp + I) / (1 + kp * q); }, d = (t, I) => ki * (0.4 - light(t, I));
  // (0.05 s to settle, then a cycle)
  const h = Math.min(2e-5, 1 / f / 4000), n0 = Math.ceil(0.05 / h), n = Math.round(1 / f / h), hh = 1 / f / n;
  let I = -0.2, re = 0, im = 0, min = 9, max = 0;
  for (let k = 0; k < n0 + n; k++) {
    const t = (k - n0) * hh, k1 = d(t, I), k2 = d(t + hh / 2, I + hh / 2 * k1), k3 = d(t + hh / 2, I + hh / 2 * k2), k4 = d(t + hh, I + hh * k3);
    if (k >= n0) { const p = light(t, I); re += p * Math.cos(W(f) * t); im += p * Math.sin(W(f) * t); min = Math.min(min, p); max = Math.max(max, p); }
    I += hh / 6 * (k1 + 2 * k2 + 2 * k3 + k4);
  }
  return { amp: 2 * Math.hypot(re, im) / n, min, max };
}
const tone = f => { const t = solve().out.get('P#0').tones.find(q => Math.abs(q.f / f - 1) < 1e-6); return t ? Math.hypot(t.re, t.im) : 0; };

test('a slow drive\u2019s ripple on a held light is the loop\u2019s own lag, from 0.1 to 100 Hz', () => {
  for (const f of [0.1, 0.5, 2.4, 2.6, 7, 19, 21, 100]) {
    open('power-lock', { G: { f } });
    const R = ripple(f), r = shownReading(getEl('P')), swing = R.max - R.min;
    // (the loop reads the light in straight lines between traces a sixteenth of the drive's swing apart: a few parts in 1e5 of it)
    near(tone(f), R.amp, 0.01 * R.amp + 4e-6, f + ' Hz');
    near(r.span.mw[0], R.min, 0.02 * swing + 2e-5, f + ' Hz, from'); near(r.span.mw[1], R.max, 0.02 * swing + 2e-5, f + ' Hz, to');
  }
});

test('the ripple does not depend on how long the loop is solved for', () => {
  const want = ripple(0.5).amp;
  for (const tsim of [0.01, 0.025, 0.05, 0.1, 1]) { open('power-lock', { S: { tsim } }); assert.ok(Math.abs(tone(0.5) / want - 1) < 0.01, tsim + ' s: ' + tone(0.5) + ' for ' + want); }
});
