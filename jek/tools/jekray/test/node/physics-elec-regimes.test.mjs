/* The circuits past their small-signal regime, against brute force worked out here: a waveform sampled finely through
   its period, averaged over Gaussian noise on a dense grid, and its harmonics summed out. An amplifier past its limit
   clips a sine to the closed form; tones and noise clipped together, noise alone through a clamp, a comparator and a
   custom limiter give the brute mean, harmonics and rms; a comparator's edges blurred or jittered by noise; tones that
   share a period only by their spacing (2 and 3 kHz) are followed through it; tones that share none through an amplifier
   give their products (physics-clip-many has them), through a comparator are refused, and so is every block after it; a drive's table of the light follows an EOM driven past several Vpi, a laser
   clamped at zero by two tones, and an EOM driven with large noise. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const EL = await import('../../src/engines/elec.js');
const FI = await import('../../src/engines/fibre.js');
const { solve, elecNoiseRms, scopeSignals } = EL;

let n = 0;
const net = (els, wires) => {
  loadProject({ format: 'jekray', version: 1, name: 'r' + (n++), elements: els.map((e, i) => Object.assign({ type: 'elec', name: e.id, x: i * 40, y: 0, angle: 0 }, e)),
    fibres: wires.map(([a, pa, b, pb]) => ({ a: [a, pa], b: [b, pb], wire: true })) });
  return solve();
};
const sig = (id, f, amp, o) => Object.assign({ id, kind: 'sig', wave: 'sine', f, amp, offset: 0 }, o);
// a sine (and a second tone, and noise) summed into block B, whose output is B#1
const into = (blk, tones, psd) => {
  const els = [], w = [];
  tones.forEach(([f, a], i) => els.push(sig('G' + i, f, a)));
  if (psd) els.push({ id: 'N', kind: 'noise', psd, bw: 1e5 });
  const srcs = els.map(e => e.id);
  if (srcs.length === 1) w.push([srcs[0], 0, 'B', 0]);
  else { els.push({ id: 'S', kind: 'sum', ga: 1, gb: 1 }); w.push([srcs[0], 0, 'S', 0], [srcs[1], 0, 'S', 1], ['S', 2, 'B', 0]); }
  els.push(Object.assign({ id: 'B' }, blk), { id: 'F', kind: 'lpf', fc: 10, order: 1 });
  w.push(['B', 1, 'F', 0]);
  return net(els, w);
};
const amp = (S, f) => { const t = S.tones.find(t => Math.abs(t.f - f) < 1e-6 * f); return t ? Math.hypot(t.re, t.im) : 0; };
const rms = S => elecNoiseRms(S, 0.01, 1e10);
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), what + ': ' + a + ' against ' + b);

/* brute force: v(th) over one period (sines of the given harmonics of f0, amplitudes, all from zero phase), f applied
   after Gaussian noise of rms s, averaged on 1601 points over +-8 s; returns the DC, each harmonic's amplitude, and the
   noise's rms (the mean over the period of the variance) */
function brute(f, parts, s, M = 4096) {
  const K = s > 0 ? 1601 : 1, x = [], w = [];
  for (let k = 0; k < K; k++) { const z = K > 1 ? -8 + 16 * k / (K - 1) : 0; x.push(z * s); w.push(K > 1 ? Math.exp(-z * z / 2) : 1); }
  const W = w.reduce((a, b) => a + b, 0);
  const m = new Float64Array(M); let vc = 0;
  for (let i = 0; i < M; i++) {
    const th = 2 * Math.PI * i / M; let v = 0;
    for (const [h, a] of parts) v += a * Math.sin(h * th);
    let a1 = 0, a2 = 0;
    for (let k = 0; k < K; k++) { const y = f(v + x[k]); a1 += w[k] * y; a2 += w[k] * y * y; }
    m[i] = a1 / W; vc += (a2 / W - (a1 / W) ** 2) / M;
  }
  const H = h => { let re = 0, im = 0; for (let i = 0; i < M; i++) { const a = 2 * Math.PI * h * i / M; re += m[i] * Math.cos(a); im += m[i] * Math.sin(a); } return 2 * Math.hypot(re, im) / M; };
  return { dc: m.reduce((a, b) => a + b, 0) / M, H, rms: Math.sqrt(vc) };
}
const clampF = (lo, hi) => v => Math.min(hi, Math.max(lo, v));
const lim = { kind: 'custom', customDC: { input: 'V', output: 'V', body: 'let y = min(1, max(-1, voltageV));', returnName: 'y' } };

test('an amplifier past its limit clips a sine: its fundamental and third harmonic as a clipped sine has them, and it says so', () => {
  const t0 = performance.now(), R = into({ kind: 'amp', gain: 20, vmax: 10, en: 0, bw: 1e9 }, [[1000, 1]]);
  const ms = performance.now() - t0, S = R.out.get('B#1');
  // A = 20 V held at 10: h1 = (2A/pi)(asin r + r sqrt(1 - r^2)), r = 10/20
  const r = 0.5, A = 20, h1 = 2 * A / Math.PI * (Math.asin(r) + r * Math.sqrt(1 - r * r));
  near(amp(S, 1000), h1, 2e-4, 'h1');
  near(amp(S, 3000), brute(clampF(-10, 10), [[1, 20]], 0).H(3), 2e-4, 'h3');
  assert.ok((R.warn.get('B') || []).some(m => /held at the end of its range/.test(m)), 'says it clips');
  assert.ok(ms < 200, 'quick: ' + ms + ' ms');
});

test('tones and noise clipped together, and noise alone clipped, against the waveform averaged over the noise', () => {
  const B = { kind: 'amp', gain: 1, vmax: 1, en: 0, bw: 1e9 };
  let R = into(B, [[1000, 2]], 1e5), S = R.out.get('B#1'), sd = rms(R.out.get('N#0'));
  let ref = brute(clampF(-1, 1), [[1, 2]], sd);
  near(amp(S, 1000), ref.H(1), 1e-4, 'h1'); near(amp(S, 3000), ref.H(3), 1e-3, 'h3'); near(rms(S), ref.rms, 0.01, 'noise rms');
  // noise alone, 1 V rms on a 1 V rail
  R = net([{ id: 'N', kind: 'noise', psd: 1e6, bw: 1e6 }, Object.assign({ id: 'B' }, B)], [['N', 0, 'B', 0]]);
  S = R.out.get('B#1'); sd = rms(R.out.get('N#0'));
  ref = brute(clampF(-1, 1), [], sd, 1);
  near(S.dc, 0, 1e-9, 'mean'); near(rms(S), ref.rms, 2e-3, 'rms');
  // a small noise near the rail is counted: a sine 0.99 V with 10 mV of noise is clipped, with 30 uV it is not
  R = into(B, [[1000, 0.99]], 3e4); assert.ok((R.warn.get('B') || []).some(m => /noise/.test(m)), 'noise near the rail counted');
  R = into(B, [[1000, 0.99]], 100); assert.deepEqual(R.warn.get('B') || [], []);
});

test('a comparator and a custom limiter on noise and tones, against the brute average', () => {
  const comp = { kind: 'comp', thr: 0.3, vhi: 5, vlo: 0 }, step = v => v > 0.3 ? 5 : 0;
  // noise alone: half the time above a threshold at its mean, so 2.5 V mean and 2.5 V rms
  let R = net([{ id: 'N', kind: 'noise', psd: 1e6, bw: 1e6 }, { id: 'B', kind: 'comp', thr: 0, vhi: 5, vlo: 0 }], [['N', 0, 'B', 0]]);
  near(R.out.get('B#1').dc, 2.5, 1e-6, 'mean'); near(rms(R.out.get('B#1')), 2.5, 1e-6, 'rms');
  for (const [psd, what] of [[6e5, 'edges blurred'], [3e3, 'edges jittered']]) {
    R = into(comp, [[1000, 1.5]], psd);
    const S = R.out.get('B#1'), ref = brute(step, [[1, 1.5]], rms(R.out.get('S#2')), 8192);
    near(S.dc, ref.dc, 2e-4, what + ' dc'); for (const h of [1, 2, 3]) near(amp(S, 1000 * h), ref.H(h), 2e-3, what + ' h' + h);
    near(rms(S), ref.rms, 0.01, what + ' rms');
  }
  R = into(lim, [[1000, 1.5]], 1e6);
  const S = R.out.get('B#1'), ref = brute(clampF(-1, 1), [[1, 1.5]], rms(R.out.get('S#2')));
  near(amp(S, 1000), ref.H(1), 1e-4, 'limiter h1'); near(amp(S, 3000), ref.H(3), 1e-3, 'limiter h3'); near(rms(S), ref.rms, 0.01, 'limiter rms');
});

test('tones that share a period by their spacing are followed through it; through a comparator, tones too far apart are refused, and so is every block after it', () => {
  // 2 kHz and 3 kHz: a period of 1 ms
  let R = into({ kind: 'comp', thr: 0, vhi: 5, vlo: 0 }, [[2000, 1], [3000, 0.8]]);
  const ref = brute(v => v > 0 ? 5 : 0, [[2, 1], [3, 0.8]], 0, 16384);
  for (const h of [1, 2, 3, 4]) near(amp(R.out.get('B#1'), 1000 * h), ref.H(h), 2e-3, 'comparator h' + h);
  assert.deepEqual(R.warn.get('B') || [], []);
  // 1 kHz and 1.4142 kHz clipped by an amplifier: their products, against the mean over both their phases
  const A = [[1000, 1], [1414.2135623, 1]], n = 1024;
  R = into({ kind: 'amp', gain: 1, vmax: 1, en: 0, bw: 1e9 }, A);
  for (const [a, b] of [[1, 0], [0, 1], [2, -1], [1, 2], [3, 0]]) {
    let c = 0, s = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const p = 2 * Math.PI * (i + 0.5) / n, q = 2 * Math.PI * (j + 0.5) / n, v = clampF(-1, 1)(Math.sin(p) + Math.sin(q)); c += v * Math.cos(a * p + b * q); s += v * Math.sin(a * p + b * q); }
    near(amp(R.out.get('B#1'), Math.abs(a * A[0][0] + b * A[1][0])), 2 * Math.hypot(c, s) / n / n, 3e-5, 'product ' + [a, b]);
  }
  assert.ok(!R.out.get('F#1').refused, 'and goes on to the filter');
  // through a comparator: not worked out, said so, and the filter after it is refused too
  R = into({ kind: 'comp', thr: 0, vhi: 5, vlo: 0 }, A);
  assert.ok(R.out.get('B#1').refused && R.out.get('F#1').refused, 'refused downstream');
  assert.ok((R.warn.get('B') || []).some(m => /too far apart/.test(m)) && (R.warn.get('F') || []).some(m => /not worked out/.test(m)));
  // unclipped, the same tones pass as they are
  R = into({ kind: 'amp', gain: 1, vmax: 1, en: 0, bw: 1e9 }, [[1000, 0.4], [1414.2135623, 0.4]]);
  assert.ok(!R.out.get('B#1').refused); near(amp(R.out.get('B#1'), 1000), 0.4, 1e-6, 'unclipped');
  // a scope on a refused signal draws nothing on that channel
  loadProject({ format: 'jekray', version: 1, name: 'sc', elements: [sig('G0', 1000, 1), sig('G1', 1414.2135623, 1), { id: 'S', type: 'elec', kind: 'sum', name: 'S', x: 0, y: 0, angle: 0, ga: 1, gb: 1 },
    { id: 'B', type: 'elec', kind: 'comp', name: 'B', x: 40, y: 0, angle: 0, thr: 0, vhi: 5, vlo: 0 }, { id: 'C', type: 'elec', kind: 'scope', name: 'C', x: 80, y: 0, angle: 0 }].map(e => Object.assign({ type: 'elec', name: e.id, x: 0, y: 0, angle: 0 }, e)),
  fibres: [[['G0', 0], ['S', 0]], [['G1', 0], ['S', 1]], [['S', 2], ['B', 0]], [['B', 1], ['C', 0]]].map(([a, b]) => ({ a, b, wire: true })) });
  solve();
  assert.equal(scopeSignals(getEl('C'))[0], null);
  assert.ok((solve().warn.get('C') || []).some(m => /not drawn/.test(m)));
});

// the light through time
const port = (id, name) => { const E = getEl(id), X = EL.elecExtra(E), b = FI.portsOf(E).length - X.length; return b + X.findIndex(p => p.name === name); };
const fib = (a, pa, b, pb) => ({ id: 'f' + a + b, a: [a, pa], b: [b, pb], len: 1, loss: 0, conn: 'splice', ftype: 'smf' });
function bench(mid, drive, wires) {
  const las = { id: 'L', type: 'fcomp', kind: 'laser', name: 'Laser', x: -30, y: 0, angle: 0, wavelength: 1550, power: 1, pol: 's', ext: true, modk: 100 };
  const pd = { id: 'P', type: 'fcomp', kind: 'pd', name: 'P', x: 60, y: 0, angle: 0, vmax: 1000 };
  const els = [las, ...(mid ? [mid] : []), pd, ...drive.map(e => Object.assign({ type: 'elec', name: e.id, x: 0, y: 60, angle: 0 }, e))];
  const fibres = mid ? [fib('L', 0, 'M', 0), fib('M', 1, 'P', 0)] : [fib('L', 0, 'P', 0)];
  loadProject({ format: 'jekray', version: 1, name: 'b' + (n++), ghosts: false, maxBounces: 40, minPower: 0.001, elements: els, fibres: [] });
  loadProject({ format: 'jekray', version: 1, name: 'b' + (n++), ghosts: false, maxBounces: 40, minPower: 0.001, elements: els,
    fibres: fibres.concat(wires.map(([a, pa, b, pb]) => ({ a: [a, typeof pa === 'string' ? port(a, pa) : pa], b: [b, typeof pb === 'string' ? port(b, pb) : pb], wire: true }))) });
  TRACE.setLastTraceKey(null); TRACE.traceScene();
  const R = solve();
  return { S: R.out.get('P#' + port('P', 'out')), R };
}
const eom = { id: 'M', type: 'fcomp', kind: 'eom', name: 'M', x: 20, y: 0, angle: 0, fm: 1000, beta: 0, bias: 90, loss: 0, emode: 'amplitude', vpi: 1 };

test('a drive\u2019s table of the light follows an EOM driven past several V\u03c0, and a laser clamped at zero by two tones', () => {
  const P0 = bench(eom, [sig('G', 1000, 0)], [['G', 0, 'M', 'mod']]).S.dc;
  for (const a of [3, 6]) {
    const t0 = performance.now(), { S } = bench(eom, [sig('G', 1000, a)], [['G', 0, 'M', 'mod']]), ms = performance.now() - t0;
    const ref = brute(v => P0 * (1 - Math.sin(Math.PI * v)), [[1, a]], 0, 8192);
    for (const h of [1, 3, 5, 7]) near(amp(S, 1000 * h), ref.H(h), 2e-4 * P0, a + ' Vpi h' + h);
    assert.ok(ms < 3000, a + ' Vpi in ' + ms + ' ms');
  }
  // a laser 100%/V driven by 0.8 V at 2 kHz and 3 kHz: its light held at zero where the drive goes below -1 V
  const L0 = bench(null, [sig('G', 1000, 0)], [['G', 0, 'L', 'mod']]).S.dc;
  const { S } = bench(null, [sig('G', 2000, 0.8), sig('H', 3000, 0.8), { id: 'S', kind: 'sum', ga: 1, gb: 1 }], [['G', 0, 'S', 0], ['H', 0, 'S', 1], ['S', 2, 'L', 'mod']]);
  const ref = brute(v => L0 * Math.max(0, 1 + v), [[2, 0.8], [3, 0.8]], 0, 8192);
  near(S.dc, ref.dc, 2e-4, 'laser dc'); for (const h of [1, 2, 3, 4]) near(amp(S, 1000 * h), ref.H(h), 2e-4 * L0, 'laser h' + h);
});

test('noise on a drive: large noise bends the light\u2019s curve under it, and is averaged over; small noise is moved by the slope through the period', () => {
  const P0 = bench(eom, [sig('G', 1000, 0)], [['G', 0, 'M', 'mod']]).S.dc;
  for (const want of [0.3, 0.01]) {
    const { S, R } = bench(eom, [sig('G', 1000, 0.3), { id: 'N', kind: 'noise', psd: want / 0.3235 * 1e6, bw: 1e5 }, { id: 'S', kind: 'sum', ga: 1, gb: 1 }],
      [['G', 0, 'S', 0], ['N', 0, 'S', 1], ['S', 2, 'M', 'mod']]);
    const sd = rms(R.out.get('S#2')), ref = brute(v => P0 * (1 - Math.sin(Math.PI * v)), [[1, 0.3]], sd);
    near(amp(S, 1000), ref.H(1), 2e-4 * P0, want + ' V h1'); near(amp(S, 3000), ref.H(3), 2e-4 * P0, want + ' V h3');
    near(rms(S), ref.rms, 0.005, want + ' V rms');
  }
  // noise alone on a laser clamped at zero: its mean and rms over the noise
  const L0 = bench(null, [sig('G', 1000, 0)], [['G', 0, 'L', 'mod']]).S.dc;
  const { S, R } = bench(null, [{ id: 'N', kind: 'noise', psd: 1e6, bw: 1e6 }], [['N', 0, 'L', 'mod']]);
  const ref = brute(v => L0 * Math.max(0, 1 + v), [], rms(R.out.get('N#0')), 1);
  near(S.dc, ref.dc, 1e-3, 'laser on noise, mean'); near(rms(S), ref.rms, 2e-3, 'laser on noise, rms');
});

// US-241: 1 kHz into a 1 kHz corner read "phase -135°", that of a cosine, where the question is what the filter did to it
test('a filter gives its gain and phase from its input at each tone', () => {
  const rows = (blk, f) => { net([sig('G', f, 2), Object.assign({ id: 'B' }, blk)], [['G', 0, 'B', 0]]); return Object.fromEntries(EL.ELEC.readout(getEl('B'))[0]); };
  const r = rows({ kind: 'lpf', fc: 1000, order: 1 }, 1000);
  assert.equal(r['1 kHz, gain from its input'], '0.7071 (-3.01 dB)'); assert.equal(r['1 kHz, phase from its input'], '-45°'); assert.equal(r['1 kHz, phase'], '-135°');
  for (const [blk, f, H] of [[{ kind: 'lpf', fc: 100, order: 1 }, 1000, [1 / Math.hypot(1, 10), -Math.atan(10)]], [{ kind: 'hpf', fc: 1000, order: 1 }, 250, [0.25 / Math.hypot(1, 0.25), Math.PI / 2 - Math.atan(0.25)]],
    [{ kind: 'bpf', f0: 1000, bw: 100, order: 1 }, 1000, [1, 0]]]) {
    const q = rows(blk, f), at = k => parseFloat(Object.entries(q).find(([n]) => n.endsWith(k))[1]);
    near(at('gain from its input'), H[0], 1e-3, blk.kind); near(at('phase from its input'), H[1] * 180 / Math.PI, 2e-3, blk.kind);
  }
  assert.ok(!Object.keys(rows({ kind: 'amp', gain: 2 }, 1000)).some(k => /from its input/.test(k)), 'a filter only');
});
