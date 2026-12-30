/* A servo round a loop through the light (engines/loop.js), against the loop's own transfer functions: a PI loop's
   gain is C P and its step the closed loop integrated here; a disturbance on the drive is cut by |1 / (1 + L)|; a
   loop past its gain margin oscillates near f180, and not below it; white noise on the drive, solved in time,
   has the spectrum the loop gain gives it; the grid the light is read on splits where a laser goes dark; a cavity
   held on its resonance by the tracer is refused, as is a loop on a photodiode the light model does not read or on a
   signal refused upstream; a mirror's piezo moves it along its normal; standing alone, it clips or refuses as any block. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { solve, ELEC_IN } = await import('../../src/engines/elec.js');
const { loopOf, loopRun } = await import('../../src/engines/loop.js');
const { setLightMode } = await import('../../src/state/elements.js');
const PROJ = await import('../../src/state/project.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');
const { readFileSync } = await import('node:fs');

const W = f => 2 * Math.PI * f;
const laser = { id: 'L', type: 'source', name: 'Laser', x: -50, y: 0, angle: 0, wavelength: 1064, width: 0.5, rays: 1, gauss: true, w0: 0.3, z0: 50, power: 1, ext: true, modk: 100 };
const pd = bw => ({ id: 'P', type: 'detector', name: 'PD', x: 50, y: 0, angle: 180, length: 10, material: 'custom', resp: 1, gain: 1000, bandwidth: bw });
const run = (elements, fibres, extra) => {
  loadProject(Object.assign({ format: 'jekray', version: 1, name: 't', ghosts: false, maxBounces: 40, minPower: 0.001, elements, fibres }, extra || {}));
  TRACE.setLastTraceKey(null); TRACE.traceScene(); solve();
  return loopOf(getEl('S'));
};
const servo = o => Object.assign({ id: 'S', type: 'elec', kind: 'servo', name: 'Servo', x: 0, y: 60, angle: 0, sign: -1, sp: 0.5, ilim: 10, bw: 1e8 }, o);
// the plant: 1 V/V (1 mW, 100% a volt, 1 A/W, 1000 V/A) through the photodiode's pole at fp
const piLoop = (kp, ki, f, fp) => { const s = [0, W(f)], C = [kp, -ki / W(f)], P = [1 / (1 + (f / fp) ** 2), -(f / fp) / (1 + (f / fp) ** 2)]; return [C[0] * P[0] - C[1] * P[1], C[0] * P[1] + C[1] * P[0], s]; };
// the closed loop in time by RK4: y' = wp (1 + u - y), e = 0.5 - y, u = kp e + ki int e
function piStep(kp, ki, fp, T, h = 2e-8) {
  const wp = W(fp), out = []; let y = 1, I = 0;
  const der = (y, I) => { const e = 0.5 - y, u = kp * e + ki * I; return [wp * (1 + u - y), e]; };
  for (let n = 0; n * h <= T + 1e-15; n++) {
    out.push(0.5 - y);
    const [a1, b1] = der(y, I), [a2, b2] = der(y + h / 2 * a1, I + h / 2 * b1), [a3, b3] = der(y + h / 2 * a2, I + h / 2 * b2), [a4, b4] = der(y + h * a3, I + h * b3);
    y += h / 6 * (a1 + 2 * a2 + 2 * a3 + a4); I += h / 6 * (b1 + 2 * b2 + 2 * b3 + b4);
  }
  return t => out[Math.min(out.length - 1, Math.round(t / h))];
}
const wires = (...w) => w.map(([a, pa, b, pb]) => ({ a: [a, pa], b: [b, pb] }));

test('a PI loop: its gain is C P, its step the closed loop integrated', () => {
  for (const [kp, ki] of [[1, 2000], [0.2, 20000]]) {
    const L = run([laser, pd(1000), servo({ kp, ki, tsim: 0.01 })], wires(['P', 0, 'S', 0], ['S', 2, 'L', 0]));
    assert.ok(L && !L.notes.length, JSON.stringify(L && L.notes));
    for (const f of [10, 300, 1000, 1e4]) {
      const i = L.f.findIndex(x => x >= f), [re, im] = piLoop(kp, ki, L.f[i], 1000);
      // (the servo's own output pole at 100 MHz turns the phase by f / 1e8 at most)
      assert.ok(Math.hypot(L.Lre[i] - re, L.Lim[i] - im) <= 2e-3 * Math.hypot(re, im), kp + '/' + ki + ' at ' + L.f[i] + ': ' + [L.Lre[i], L.Lim[i]] + ' for ' + [re, im]);
    }
    const ref = piStep(kp, ki, 1000, 0.01);
    let worst = 0;
    L.t.forEach((t, i) => { worst = Math.max(worst, Math.abs(L.series.e[i] - ref(t))); });
    // the lighter-damped loop swings the laser down to a twentieth of its power: the grid splits there
    assert.ok(worst < (kp === 1 ? 1e-3 : 3e-3), kp + '/' + ki + ': ' + worst);
    // (the integrator is still closing in at 10 ms: the RK4 run above ends as near)
    assert.ok(Math.abs(L.e) < 1e-4 && Math.abs(L.u + 0.5) < 1e-4 && Math.abs(L.e - ref(L.t[L.t.length - 1])) < 1e-5, 'ends at the setpoint: ' + [L.e, L.u]);
  }
});

test('a loop through a cavity is solved in the diffracted field alone: the PDH example in Gaussian beams is refused, and locks in the field', () => {
  const pdh = () => JSON.parse(readFileSync(new URL('../../../demos/pdh-lock.jekray', import.meta.url)));
  loadProject(pdh()); setLightMode('gauss'); TRACE.setLastTraceKey(null); TRACE.traceScene();
  const R = solve(), S = PROJ.project.elements.find(e => e.kind === 'servo'), L = loopOf(S), laserId = PROJ.project.elements.find(e => e.type === 'source').id;
  assert.ok(L && L.refused && L.notes.some(n => /cavity/.test(n) && /diffracted field/.test(n) && /Gaussian beams/.test(n)), JSON.stringify(L && L.notes));
  assert.ok(R.out.get(S.id + '#2').refused, 'its output not worked out');
  assert.ok((R.warn.get(laserId) || []).some(n => /at rest/.test(n)), 'the laser at rest: ' + JSON.stringify(R.warn.get(laserId)));
  // the diffracted field: the loop's own solve pulls the laser onto the line (as the validation's servo-pdh checks it)
  loadProject(pdh()); setLightMode('field'); TRACE.setLastTraceKey(null); TRACE.traceScene();
  const F = loopRun().servos[S.id];
  assert.ok(!F.refused && F.fu > 8000 && F.fu < 10500 && !F.notes.length, JSON.stringify([F.fu, F.notes]));
});

test('a servo of the wrong sign runs to its rail, where its loop is open, and says to change its sign', () => {
  // (kp 3: its gain round the loop, off the rail, is -3)
  const L = run([laser, pd(1000), servo({ sign: 1, kp: 3, ki: 2000, tsim: 0.01 })], wires(['P', 0, 'S', 0], ['S', 2, 'L', 0]));
  assert.ok(L && Math.abs(L.u - 10) < 1e-9, 'at its rail: ' + (L && L.u));
  // (held at its rail it passes nothing on about there: no unity gain, no margins)
  assert.ok(!(L.fu > 0) && L.Lre.every(v => v === 0), 'loop open at the rail');
  assert.ok(L.notes.some(n => /end of its range/.test(n)) && L.notes.some(n => /change its Sign/.test(n)), JSON.stringify(L.notes));
});

test('a disturbance on the drive is cut by |1 / (1 + L)|', () => {
  const swing = lock => {
    const L = run([laser, pd(1000), servo({ kp: 1, ki: 2000, tsim: 0.05, lock }), { id: 'G', type: 'elec', kind: 'sig', name: 'G', x: 0, y: 100, angle: 0, wave: 'sine', f: 200, amp: 0.05 },
      { id: 'M', type: 'elec', kind: 'sum', name: 'M', x: -30, y: 80, angle: 0 }], wires(['P', 0, 'S', 0], ['S', 2, 'M', 0], ['G', 0, 'M', 1], ['M', 2, 'L', 0]));
    const w = W(200), t1 = L.t[L.t.length - 1]; let c = 0, s = 0, n = 0, m = 0;
    L.t.forEach((t, i) => { if (t >= t1 - 0.02) { m += L.series.e[i]; n++; } }); m /= n;
    L.t.forEach((t, i) => { if (t >= t1 - 0.02) { c += (L.series.e[i] - m) * Math.cos(w * t); s += (L.series.e[i] - m) * Math.sin(w * t); } });
    return 2 * Math.hypot(c, s) / n;
  };
  const [re, im] = piLoop(1, 2000, 200, 1000), S = 1 / Math.hypot(1 + re, im), P = 1 / Math.hypot(1, 200 / 1000);
  const open = swing('off'), closed = swing('on');
  assert.ok(Math.abs(open / (0.05 * P) - 1) < 0.01, 'open: ' + open + ' for ' + 0.05 * P);
  assert.ok(Math.abs(closed / open / S - 1) < 0.01, 'cut by ' + closed / open + ' for ' + S);
});

test('past its gain margin a loop oscillates near f180; below it, it settles', () => {
  const lpf = { id: 'F', type: 'elec', kind: 'lpf', name: 'F', x: 0, y: 30, angle: 0, fc: 1000, order: 2 };
  // a pole at 1 kHz and a 1 kHz Butterworth pair: the phase -180 degrees where atan x + atan2(sqrt2 x, 1 - x^2) = pi
  let lo = 1, hi = 3; for (let k = 0; k < 60; k++) { const x = (lo + hi) / 2, ph = Math.atan(x) + Math.atan2(Math.SQRT2 * x, 1 - x * x); if (ph < Math.PI) lo = x; else hi = x; }
  const x = (lo + hi) / 2, f180 = 1000 * x, kc = Math.sqrt(1 + x * x) * Math.sqrt(1 + x ** 4);
  const at = kp => run([laser, pd(1000), lpf, servo({ kp, ki: 0, voff: -0.5, vmin: -0.6, vmax: -0.4, tsim: 0.02 })], wires(['P', 0, 'F', 0], ['F', 1, 'S', 0], ['S', 2, 'L', 0]));
  const A = at(2 * kc);
  assert.ok(Math.abs(A.f180 / f180 - 1) < 0.003 && Math.abs(A.gm * 2 * kc / kc - 1) < 0.01, 'f180 ' + A.f180 + ' for ' + f180 + ', gm ' + A.gm);
  assert.ok(A.osc && Math.abs(A.osc.f / f180 - 1) < 0.015 && Math.abs(A.osc.amp - 0.1) < 0.002, JSON.stringify(A.osc));
  const B = at(0.8 * kc);
  assert.ok(!B.osc && B.pm > 0, 'settles: ' + JSON.stringify([B.osc, B.pm]));
});

test('white noise on the drive: the run in time has the spectrum the loop gain gives it', () => {
  const L = run([laser, pd(1000), servo({ kp: 1, ki: 2000, tsim: 0.2 }), { id: 'N', type: 'elec', kind: 'noise', name: 'N', x: 0, y: 100, angle: 0, psd: 1e6, bw: 2000 },
    { id: 'M', type: 'elec', kind: 'sum', name: 'M', x: -30, y: 80, angle: 0 }], wires(['P', 0, 'S', 0], ['S', 2, 'M', 0], ['N', 0, 'M', 1], ['M', 2, 'L', 0]));
  // the error: e = -P / (1 + L) n, n white at 1 mV/sqrt(Hz) to 2 kHz
  let want = 0, got = 0;
  for (let f = 0.5; f <= 2000; f += 0.5) { const [re, im] = piLoop(1, 2000, f, 1000), P2 = 1 / (1 + (f / 1000) ** 2); want += 1e-6 * P2 / ((1 + re) ** 2 + im ** 2) * 0.5; }
  for (let i = 1; i < L.f.length; i++) got += 0.5 * (L.psdE[i] + L.psdE[i - 1]) * (L.f[i] - L.f[i - 1]);
  assert.ok(Math.abs(Math.sqrt(got / want) - 1) < 0.03, 'from the loop gain: ' + Math.sqrt(got) + ' for ' + Math.sqrt(want));
  const E = L.series.e.slice(L.series.e.length >> 1), m = E.reduce((a, b) => a + b, 0) / E.length, sd = Math.sqrt(E.reduce((a, b) => a + (b - m) ** 2, 0) / E.length);
  // (0.1 s of noise 2 kHz wide: some 400 independent frequencies, its rms known to about 4%)
  assert.ok(Math.abs(sd / Math.sqrt(want) - 1) < 0.12, 'in time: ' + sd + ' for ' + Math.sqrt(want));
});

test('a cavity held on its resonance by the tracer has nothing to lock to', () => {
  const L = run([
    { id: 'L', type: 'source', name: 'Laser', x: -80, y: 0, angle: 0, wavelength: 1064, width: 0.5, rays: 1, gauss: true, w0: 0.290988, z0: 80, pol: 's', power: 1, ext: true, fmk: 0.001 },
    { id: 'M1', type: 'mirror', name: 'M1', x: 0, y: 0, angle: 0, length: 25, reflect: 99 },
    { id: 'M2', type: 'mirror', name: 'M2', x: 250, y: 0, angle: 180, length: 25, reflect: 99.9, R: 500 },
    { id: 'P', type: 'detector', name: 'PD', x: 300, y: 0, angle: 180, length: 10, material: 'custom', resp: 1, gain: 1000, bandwidth: 1e6 },
    servo({ sign: 1, sp: 0.1, kp: 0, ki: 1e4, tsim: 1e-3 })], wires(['P', 0, 'S', 0], ['S', 2, 'L', 1]), { minPower: 1e-6, light: { field: true } });
  assert.ok(L && L.notes.some(n => /As built/.test(n)) && L.evals === 0, JSON.stringify(L && L.notes));
  // (and its output is not worked out: never left at its offset as if the loop ended there)
  assert.ok(solve().out.get('S#2').refused, 'refused');
});

test('a loop is not closed on a reading the light model does not give, nor on a signal refused upstream', () => {
  // the cavity's light in Rays: one laser's light on the photodiode by many paths, whose fringe rays cannot give
  const cav = [
    { id: 'L', type: 'source', name: 'Laser', x: -80, y: 0, angle: 0, wavelength: 1064, width: 0.5, rays: 1, gauss: true, w0: 0.290988, z0: 80, pol: 's', power: 1, ext: true, fmk: 0.001 },
    { id: 'M1', type: 'mirror', name: 'M1', x: 0, y: 0, angle: 0, length: 25, reflect: 99 },
    { id: 'M2', type: 'mirror', name: 'M2', x: 250, y: 0, angle: 180, length: 25, reflect: 99.9, R: 500 },
    { id: 'P', type: 'detector', name: 'PD', x: 300, y: 0, angle: 180, length: 10, material: 'custom', resp: 1, gain: 1000, bandwidth: 1e6 },
    servo({ sign: 1, sp: 0.1, kp: 0, ki: 1e4, tsim: 1e-3 })];
  const A = run(cav, wires(['P', 0, 'S', 0], ['S', 2, 'L', 1]), { minPower: 1e-6, light: { rays: true, envelope: false, field: false } });
  assert.ok(A && A.notes.some(n => /light model/.test(n) && /not solved/.test(n)) && !A.series, JSON.stringify(A && A.notes));
  const R = solve();
  assert.ok(R.out.get('S#2').refused, 'its output refused');
  // the PI loop with its setpoint from a comparator given two tones too far apart to follow
  const gens = [{ id: 'G0', type: 'elec', kind: 'sig', name: 'G0', x: 0, y: 100, angle: 0, wave: 'sine', f: 1000, amp: 6 }, { id: 'G1', type: 'elec', kind: 'sig', name: 'G1', x: 0, y: 140, angle: 0, wave: 'sine', f: 2e7, amp: 6 },
    { id: 'M', type: 'elec', kind: 'sum', name: 'M', x: 30, y: 120, angle: 0 }, { id: 'A', type: 'elec', kind: 'comp', name: 'Comp', x: 60, y: 120, angle: 0, thr: 0, vhi: 1, vlo: 0 }];
  const B = run([laser, pd(1000), servo({ kp: 1, ki: 2000, tsim: 0.01 }), ...gens],
    wires(['P', 0, 'S', 0], ['S', 2, 'L', 0], ['G0', 0, 'M', 0], ['G1', 0, 'M', 1], ['M', 2, 'A', 0], ['A', 1, 'S', 1]));
  assert.ok(B && B.notes.some(n => /Comp/.test(n) && /not solved/.test(n)), JSON.stringify(B && B.notes));
  assert.ok(solve().out.get('S#2').refused, 'its output refused');
});

test('a mirror on a piezo moves along its normal by its nm a volt', () => {
  const el = { type: 'mirror', x: 10, y: 5, angle: 30, piezo: true, piezoK: 20 };
  ELEC_IN.applyDrive(el, 2.5, 'piezo');
  const d = 20 * 2.5 * 1e-6, a = 30 * Math.PI / 180;
  assert.ok(Math.abs(el.x - (10 + d * Math.cos(a))) < 1e-12 && Math.abs(el.y - (5 + d * Math.sin(a))) < 1e-12, el.x + ', ' + el.y);
});

test('the loop\u2019s analysis keeps a slow offset beside a fast tone apart from it', () => {
  // a 20 MHz carrier and its sideband 0.01 Hz away, mixed with a 20 MHz local oscillator: the steady solve takes a beat a
  // part in a billion from its carrier as DC (rounding), the loop's linear analysis must keep it at 0.01 Hz
  const A = ELEC_IN.zero('V'), B = ELEC_IN.zero('V');
  A.tones.push({ f: 2e7 + 0.01, re: 1, im: 0 }); B.tones.push({ f: 2e7, re: 1, im: 0 });
  const rounded = ELEC_IN.mixer(A, B, 1);
  assert.ok(Math.abs(rounded.dc - 0.5) < 1e-12, 'rounded: ' + rounded.dc);
  ELEC_IN.exactTones(true);
  let exact; try { exact = ELEC_IN.mixer(A, B, 1); } finally { ELEC_IN.exactTones(false); }
  const t = exact.tones.find(q => Math.abs(q.f - 0.01) < 1e-6);
  assert.ok(exact.dc === 0 && t && Math.abs(t.re - 0.5) < 1e-12, JSON.stringify(exact));
});

/* ---------- a servo standing alone: driven by a generator, read on its output ---------- */
const alone = (gens, sv) => {
  loadProject({ format: 'jekray', version: 1, name: 't', elements: [...gens.map((g, i) => Object.assign({ id: 'G' + i, type: 'elec', kind: 'sig', name: 'G' + i, x: 0, y: 40 * i, angle: 0, wave: 'sine' }, g)),
    { id: 'M', type: 'elec', kind: 'sum', name: 'M', x: 30, y: 0, angle: 0 },
    Object.assign({ id: 'S', type: 'elec', kind: 'servo', name: 'Servo', x: 50, y: 0, angle: 0, sign: 1, sp: 0, ilim: 10, vmin: -10, vmax: 10, bw: 1e12 }, sv)],
    fibres: [{ a: ['G0', 0], b: ['M', 0] }, ...(gens[1] ? [{ a: ['G1', 0], b: ['M', 1] }] : []), { a: ['M', 2], b: ['S', 0] }] });
  const t0 = process.cpuUsage(), R = solve(), t1 = process.cpuUsage(t0), ms = (t1.user + t1.system) / 1000, o = R.out.get('S#2');
  return { o, ms, notes: R.warn.get('S') || [], at: f => { const t = o.tones.find(q => Math.abs(q.f - f) < 1e-6); return t ? [t.re, t.im] : [0, 0]; } };
};
// the same servo stepped finely from rest for 40 periods of T: the last period's DC and its harmonic at f
function bruteServo(e, sv, I0, T) {
  const n = 40000, dt = T / n, keep = []; let I = I0;
  for (let k = 0; k < 40 * n; k++) { const t = k * dt, x = sv.sign * (e(t) - (sv.sp || 0)), u = clamp(sv.voff + sv.kp * x + I, -10, 10);
    if (k >= 39 * n) keep.push([t, u]); I = clamp(I + sv.ki * x * dt, -10, 10); }
  return { dc: keep.reduce((a, q) => a + q[1], 0) / n, at: f => { let c = 0, s = 0; for (const [t, u] of keep) { c += u * Math.cos(W(f) * t); s += u * Math.sin(W(f) * t); } return [2 * c / n, -2 * s / n]; } };
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const near = (a, b, tol, what) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol, what + ': ' + a + ' for ' + b);

test('a servo alone, inside its range: a sine through kp + ki / s, its sign once', () => {
  // 1 V sine (c = -i) at 1 kHz, kp 1, ki 1000 /s: (1 + 1000 / (i w)) (-i) = -1000 / w - i
  const A = alone([{ f: 1000, amp: 1 }], { kp: 1, ki: 1000, voff: 0 });
  near(A.at(1000), [-1000 / W(1000), -1], 1e-6, 'integrated');
  assert.ok(Math.abs(A.o.dc) < 1e-12 && !A.notes.length, JSON.stringify([A.o.dc, A.notes]));
  const B = alone([{ f: 1000, amp: 1 }], { kp: 1, ki: 1000, voff: 0, sign: -1 });
  near(B.at(1000), [1000 / W(1000), 1], 1e-6, 'its sign');
});

test('a servo alone, past its range: stepped in time, its waveform as a brute-force run has it', () => {
  const cases = [
    // a sine on a 0.2 V offset: the integrator at its limit, the output riding on its 10 V rail
    { gens: [{ f: 1000, amp: 1, offset: 0.2 }], sv: { kp: 1, ki: 1000, voff: 0, sign: 1 }, e: t => 0.2 + Math.sin(W(1000) * t), I0: 10, T: 1e-3, fs: [1000, 3000] },
    // 8 V through kp 2: clipped at +-10 V, its odd harmonics
    { gens: [{ f: 1000, amp: 8 }], sv: { kp: 2, ki: 0, voff: 0, sign: 1 }, e: t => 8 * Math.sin(W(1000) * t), I0: 0, T: 1e-3, fs: [1000, 3000, 5000] },
    // the integrator's own swing past its limit
    { gens: [{ f: 1000, amp: 1 }], sv: { kp: 1, ki: 1e5, voff: 0, sign: 1 }, e: t => Math.sin(W(1000) * t), I0: -10, T: 1e-3, fs: [1000, 3000] },
    // two tones clipped: their intermodulation at 500 Hz and 2 kHz
    { gens: [{ f: 1000, amp: 6 }, { f: 1500, amp: 6 }], sv: { kp: 1, ki: 0, voff: 0, sign: 1 }, e: t => 6 * Math.sin(W(1000) * t) + 6 * Math.sin(W(1500) * t), I0: 0, T: 2e-3, fs: [500, 1000, 1500, 2000] },
  ];
  for (const C of cases) {
    const A = alone(C.gens, C.sv), B = bruteServo(C.e, C.sv, C.I0, C.T);
    assert.ok(Math.abs(A.o.dc - B.dc) < 2e-3, 'dc ' + A.o.dc + ' for ' + B.dc);
    for (const f of C.fs) near(A.at(f), B.at(f), 2e-3, JSON.stringify(C.gens) + ' at ' + f + ' Hz');
    assert.ok(A.notes.some(n => /end of its range/.test(n)), JSON.stringify(A.notes));
    // fast enough to follow a knob: some milliseconds, the best of five more (the first compiles the code, and the
    // compiler's and the garbage collector's own time falls on any of them)
    const ms = Math.min(A.ms, ...[1, 2, 3, 4, 5].map(i => alone(C.gens, Object.assign({}, C.sv, { voff: i * 1e-9 })).ms));
    assert.ok(ms < 50, ms + ' ms');
  }
});

test('a servo alone with tones too far apart to step through: its output held as any block holds them, its integrator refused', () => {
  // its output past its range: its fundamentals and a product, against the mean over both the tones' phases
  const A = alone([{ f: 1000, amp: 6 }, { f: 2e7, amp: 6 }], { kp: 1, ki: 0, voff: 0 });
  assert.ok(!A.o.refused && A.notes.some(n => /held at the end of its range/.test(n)), JSON.stringify([A.o.refused, A.notes]));
  const n = 1024;
  for (const [a, b] of [[1, 0], [0, 1], [2, 1], [-2, 1]]) {
    let c = 0, s = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const p = 2 * Math.PI * (i + 0.5) / n, q = 2 * Math.PI * (j + 0.5) / n, v = clamp(6 * Math.sin(p) + 6 * Math.sin(q), -10, 10); c += v * Math.cos(a * p + b * q); s -= v * Math.sin(a * p + b * q); }
    near(A.at(a * 1000 + b * 2e7), [2 * c / n / n, 2 * s / n / n], 3e-4, 'product ' + [a, b]);
  }
  // its integrator past its limit
  const B = alone([{ f: 1000, amp: 1 }, { f: 2e7, amp: 0.1 }], { kp: 0.1, ki: 1e5, voff: 0 });
  assert.ok(B.o.refused && B.notes.some(n => /integrator/.test(n) && /too far apart/.test(n)), JSON.stringify([B.o.refused, B.notes]));
  // inside its range they are linear, and worked out
  const C = alone([{ f: 1000, amp: 1 }, { f: 2e7, amp: 1 }], { kp: 1, ki: 0, voff: 0 });
  assert.ok(!C.o.refused && !C.notes.length, JSON.stringify(C.notes));
  near(C.at(1000), [0, -1], 1e-6, 'linear');
  // and a block fed by one whose integrator is refused is refused too
  loadProject({ format: 'jekray', version: 1, name: 't', elements: [
    { id: 'G0', type: 'elec', kind: 'sig', name: 'G0', x: 0, y: 0, angle: 0, wave: 'sine', f: 1000, amp: 1 }, { id: 'G1', type: 'elec', kind: 'sig', name: 'G1', x: 0, y: 40, angle: 0, wave: 'sine', f: 2e7, amp: 0.1 },
    { id: 'M', type: 'elec', kind: 'sum', name: 'M', x: 30, y: 0, angle: 0 },
    { id: 'S', type: 'elec', kind: 'servo', name: 'Servo', x: 50, y: 0, angle: 0, sign: 1, sp: 0, kp: 0.1, ki: 1e5, ilim: 10, vmin: -10, vmax: 10, bw: 1e12 },
    { id: 'F', type: 'elec', kind: 'lpf', name: 'F', x: 80, y: 0, angle: 0, fc: 100, order: 1 }],
    fibres: [{ a: ['G0', 0], b: ['M', 0] }, { a: ['G1', 0], b: ['M', 1] }, { a: ['M', 2], b: ['S', 0] }, { a: ['S', 2], b: ['F', 0] }] });
  const R = solve();
  assert.ok(R.out.get('F#1').refused && R.warn.get('F').some(n => /not worked out/.test(n)), JSON.stringify(R.warn.get('F')));
});

test('a servo alone near its rail with noise: held there as an amplifier is (Gaussian noise, its mean and rms)', () => {
  // the same signal into a servo of kp 1 and into an amplifier of gain 1, both held to +-10 V
  const mk = (kind, o) => Object.assign({ id: 'X', type: 'elec', kind, name: 'X', x: 50, y: 0, angle: 0 }, o);
  const one = X => {
    loadProject({ format: 'jekray', version: 1, name: 't', elements: [
      { id: 'D', type: 'elec', kind: 'dc', name: 'D', x: 0, y: 0, angle: 0, v: 9.98 }, { id: 'N', type: 'elec', kind: 'noise', name: 'N', x: 0, y: 40, angle: 0, psd: 1e5, bw: 1e5 },
      { id: 'M', type: 'elec', kind: 'sum', name: 'M', x: 30, y: 0, angle: 0 }, X],
      fibres: [{ a: ['D', 0], b: ['M', 0] }, { a: ['N', 0], b: ['M', 1] }, { a: ['M', 2], b: ['X', 0] }] });
    const R = solve(), S = R.out.get(X.kind === 'servo' ? 'X#2' : 'X#1');
    return { S, rms: ELEC_IN.FG.reduce((a, f, i, F) => i ? a + 0.5 * (S.psd[i] + S.psd[i - 1]) * (f - F[i - 1]) : a, 0) ** 0.5, notes: R.warn.get('X') || [] };
  };
  const A = one(mk('servo', { sign: 1, sp: 0, kp: 1, ki: 0, ilim: 10, vmin: -10, vmax: 10, bw: 1e12 })), B = one(mk('amp', { gain: 1, bw: 1e12, vmax: 10, en: 0 }));
  // (31.6 mV rms of noise 20 mV below the rail: much of it clipped)
  assert.ok(A.S.dc < 9.98 && A.rms < 0.0316 && Math.abs(A.S.dc - B.S.dc) < 1e-9 && Math.abs(A.rms - B.rms) < 1e-6 * B.rms, [A.S.dc, B.S.dc, A.rms, B.rms].join(' '));
  assert.ok(A.notes.some(n => /held to its range/.test(n)), JSON.stringify(A.notes));
});

test('a loop solved in time is said to hold its cavity only where it does: the PDH example, and with its end mirror 0.23 \u00b5m on', async () => {
  const { ELEC } = await import('../../src/engines/elec.js');
  for (const [dx, want] of [[0, /^Locked$/], [2.332e-4, /^Not locked: cavity off by 26\d(\.\d+)? MHz$/]]) {
    const b = JSON.parse(readFileSync(new URL('../../../demos/pdh-lock.jekray', import.meta.url)));
    b.elements.find(e => e.name === 'End mirror').x += dx;
    loadProject(b); setLightMode('field'); TRACE.setLastTraceKey(null); TRACE.traceScene();
    const rows = Object.fromEntries(ELEC.readout(PROJ.project.elements.find(e => e.kind === 'servo'))[0]);
    assert.equal(rows.Loop, 'Solved in time');
    assert.match(String(rows.Lock), want);
  }
});

test('an interferometer locked on a fringe ends on its set point, wherever the other mirror stands', () => {
  // a Michelson, one arm's mirror on a piezo, held at 1.2864 V while the other's is moved 7 nm at a time. The light traced
  // where the servo leaves the piezo is the set point: the map's straight lines used to leave it up to 0.3 mV off
  const els = [
    { id: 'L', type: 'source', name: 'Laser', x: -80, y: 0, angle: 0, wavelength: 633, width: 4, rays: 11, gauss: true, w0: 2, pol: 'unpolarised', power: 1 },
    { id: 'B', type: 'cube', name: 'Cube', x: -40, y: 0, angle: 0 },
    { id: 'M', type: 'mirror', name: 'Far mirror', x: 5e-5, y: 0, angle: 180, length: 25.4 },
    { id: 'Z', type: 'mirror', name: 'Piezo mirror', x: -40, y: 40, angle: -90, length: 25.4, piezo: true, piezoK: 20 },
    { id: 'P', type: 'detector', name: 'PD', x: -40, y: -35, angle: 90, length: 3.6, material: 'si', gain: 10000 },
    { id: 'S', type: 'elec', kind: 'servo', name: 'Servo', x: 150, y: -30, angle: 0, sp: 0, kp: 1, ki: 10000, tsim: 0.01 },
    { id: 'D', type: 'elec', kind: 'dc', name: 'Set point', x: 11, y: -240, angle: 0, v: 1.2864 }];
  run(els, wires(['P', 0, 'S', 0], ['D', 0, 'S', 1], ['S', 2, 'Z', 0]), { light: { rays: false, envelope: true, field: false } });
  const off = [], u = [];
  for (let i = 0; i <= 10; i++) {
    getEl('M').x = 5e-5 + i * 7e-6;
    TRACE.setLastTraceKey(null); TRACE.traceScene();
    const R = loopRun(), Q = R.servos.S;
    assert.ok(!Q.notes.length && !Q.osc, JSON.stringify(Q.notes));
    off.push(1e3 * (R.dets.P.V - 1.2864)); u.push(Q.u);
  }
  assert.ok(Math.max(...off.map(Math.abs)) < 0.02, 'off its set point, mV: ' + off.map(v => v.toFixed(4)));
  // (and the piezo, at 20 nm a volt, has gone the 7 nm the far mirror did, each time)
  for (let i = 1; i < u.length; i++) assert.ok(Math.abs(Math.abs(u[i] - u[i - 1]) * 20 - 7) < 0.002, i + ': ' + (u[i] - u[i - 1]) * 20 + ' nm');
});

/* a power held by a liquid crystal: the laser through a retarder at 45 degrees between crossed polarisers, a servo on the
   photodiode behind them driving the retarder's voltage */
test('a servo holds a power steady with a waveplate set by its output', () => {
  const pol = (id, x, axis) => ({ id, type: 'polariser', name: id, x, y: 0, angle: 0, length: 25, axis });
  const at = (power, v) => {
    loadProject({ format: 'jekray', version: 1, name: 'lc', ghosts: false, light: { rays: false, envelope: true, field: false }, elements: [
      { id: 'L', type: 'source', name: 'L', x: -100, y: 0, angle: 0, wavelength: 633, power, pol: 'p', gauss: true, w0: 0.5, width: 2 }, pol('A', -60, 0),
      { id: 'W', type: 'waveplate', name: 'W', x: -30, y: 0, angle: 0, length: 25, retard: 0.25, axis: 45, driven: true, retK: -0.02, retBw: 100 }, pol('B', 0, 90),
      { id: 'pd', type: 'detector', name: 'PD', x: 60, y: 0, angle: 180, length: 10, gain: 10000 },
      { id: 'servo', type: 'elec', kind: 'servo', name: 'Servo', x: 0, y: 200, angle: 0, kp: 0, ki: 200, tsim: 0.3 }, { id: 'dc', type: 'elec', kind: 'dc', name: 'DC', x: 0, y: 150, angle: 0, v }],
      fibres: [['pd', 0, 'servo', 0], ['dc', 0, 'servo', 1], ['servo', 2, 'W', 0]].map(([a, i, b, j]) => ({ a: [a, i], b: [b, j], wire: true })) });
    TRACE.setLastTraceKey(null); TRACE.traceScene(); solve();
    return { L: loopOf(getEl('servo')), mw: detectorReading(getEl('pd')).mw };
  };
  const A = at(1, 1), B = at(1.3, 1);
  assert.equal(A.L.hold.ok, true, JSON.stringify(A.L.hold)); assert.equal(B.L.hold.ok, true);
  assert.ok(Math.abs(A.mw / B.mw - 1) < 1e-3, 'the same light out for 30% more in: ' + A.mw + ', ' + B.mw);
  assert.ok(Math.abs(A.L.u - B.L.u) > 0.5, 'by another voltage: ' + A.L.u + ', ' + B.L.u);
});
