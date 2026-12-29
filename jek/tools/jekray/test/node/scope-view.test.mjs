/* What the oscilloscope draws and measures (ui/instruments.js): never past where the signal goes, whatever is too quick to draw;
   on any span; its frequency the wave's; which way it is seen by all its channels; one moment at one place on its axis. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';

const E = await engine(), ELEC = await import('../../src/engines/elec.js'), { INST } = await import('../../src/ui/instruments.js');
const { CLOCK, setClockT } = await import('../../src/state/clock.js'), { playing } = await import('../../src/ui/sweeps.js');
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, (what || '') + ': ' + a + ', not ' + b);
const gen = (id, o) => ({ type: 'elec', kind: 'sig', id, name: id, x: -400, y: 0, angle: 0, wave: 'sine', f: 1000, amp: 1, ...o });
const wire = (a, b, i = 0, j = 0) => ({ id: a + i + b + j, a: [a, i], b: [b, j], wire: true, path: [] });
const SC = { type: 'elec', kind: 'scope', id: 'O', name: 'O', x: 0, y: 0, angle: 0 };
const load = (elements, fibres) => { E.EL.loadProject({ format: 'jekray', version: 1, elements, fibres }); E.TRACE.traceScene(); return E.ST.project.elements; };
const on = (o, more) => { load([gen('G', o), SC, ...(more || [])], [wire('G', 'O')]); return ELEC.inputOf(E.ST.project.elements.find(e => e.id === 'O'), 0); };
const c = (f, a, p = 0) => ({ f, re: a * Math.cos(p), im: a * Math.sin(p) }), sig = (dc, ...tones) => ({ dc, tones, unit: 'V', psd: null });
const all = T => [Math.min(...(T.lo || T.v)), Math.max(...(T.hi || T.v))];
/* seen in Live (rate 1) or Slow motion at time t */
const seen = (t, rate, f) => { CLOCK.on = new Map(ELEC.ELEC.driveAll().map(g => [g.id, null])); if (!CLOCK.on.size) CLOCK.on.set('G', null); CLOCK.rate = rate; CLOCK.slow = rate !== 1; setClockT(t / rate); try { return f(); } finally { CLOCK.on = null; CLOCK.rate = 1; CLOCK.slow = false; setClockT(0); } };
on({});
/* a canvas that keeps the words and the round dots drawn on it */
function board() {
  const said = [], dots = [], c = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'measureText' ? t => ({ width: 6 * String(t).length }) : k === 'fillText' ? (t, x, y) => said.push([String(t), x, y]) : k === 'arc' ? (x, y, r) => dots.push([x, y, r]) : () => ({ addColorStop() {} })), set: (o, k, v) => { o[k] = v; return true; } });
  return { said, dots, cv: { clientWidth: 420, style: {}, isConnected: true, getContext: () => c, dataset: {}, parentNode: null } };
}
globalThis.window = globalThis.window || { devicePixelRatio: 1 };
const drawn = (chans, st) => { const b = board(); b.tr = INST.scope(b.cv, chans.map((S, i) => ({ S, key: 'k' + i + Math.random(), name: 'ch' + (i + 1) })), st, 't', null); return b; };

test('a square wave is drawn, and measured, between its two levels at any span (TB-31, TB-32)', () => {
  const S = on({ wave: 'square', f: 500, amp: 1.0155, offset: 1.0155 });
  for (const span of [4e-3, 0.02, 0.5, 10]) { const [lo, hi] = all(INST.trace(S, span, 1200)); assert.ok(lo >= -1e-9 && hi <= 2.031 + 1e-9, span + ' s: ' + lo + ' to ' + hi); near(lo, 0, 0.02, span + ' s'); near(hi, 2.031, 0.02, span + ' s'); }
  const M = INST.measure(S); near(M.vpp, 2.031, 1e-3, 'Peak to peak'); near(M.min, 0, 1e-3); near(M.max, 2.031, 1e-3); near(M.f, 500, 1e-6);
  near(INST.measureOne('duty', S).v, 50, 0.1, 'duty');
});

test('a fast sine keeps its size, however many tones are beside it (TB-33)', () => {
  // 20 MHz and its harmonics to the fourth, and four slow tones about each: drawn over a few cycles, the sum of them all
  const T = []; for (let n = 1; n <= 4; n++) for (const d of [-1, 0, 1]) T.push(c(n * 2e7 + d, [0.02, 0.006, 0.002, 0.001][n - 1] * (d ? 0.2 : 1), n));
  const S = sig(0.1, ...T), want = Array.from({ length: 4001 }, (_, k) => { const t = k / 4000 * 1.5e-7; return 0.1 + T.reduce((a, q) => a + q.re * Math.cos(2 * Math.PI * q.f * t) - q.im * Math.sin(2 * Math.PI * q.f * t), 0); });
  const tr = INST.trace(S, 1.5e-7, 4001); let most = 0;
  tr.v.forEach((v, k) => { most = Math.max(most, Math.abs(v - want[k])); });
  assert.ok(most < 1e-9, 'off by ' + most);
});

test('a 2 GHz sine and a photodiode’s light at it are drawn, with a noise that is a number (TB-29)', () => {
  const S = on({ f: 2e9, amp: 2 }), N = { ...S, psd: new Float64Array(S.psd.length).fill(1e-16) };
  for (const span of [1.5e-9, 1e-8, 2e-8]) { const T = INST.trace(N, span, 1200); assert.ok(isFinite(T.sd), span + ' s: ' + T.sd); near(all(T)[1], 2, 0.01); }
  // over 20 ns, its noise from 50 MHz up through its one pole at 100 MHz: 1e-16 × 100 MHz × (π/2 less atan ½, and less the last of it past 10 GHz)
  const sd = Math.sqrt(1e-16 * 1e8 * (Math.atan(100) - Math.atan(0.5)));
  near(INST.trace(ELEC.scopeBand(N), 2e-8, 1200).sd, sd, 0.01 * sd, 'over 20 ns');
  assert.ok(drawn([N, S], { mode: 'normal', span: 0 }).tr.every(T => T.range.every(isFinite)));
});

test('Frequency is the wave’s, and the period and duty go by it (TB-34)', () => {
  // a fringe at its top moved by 1 Hz, a hair off it: 2 Hz, with a weak 1 Hz
  const S = sig(0.5, c(1, 0.004), c(2, 0.3), c(4, 0.03));
  near(INST.measure(S).f, 2, 1e-9); near(INST.measureOne('freq', S).v, 2, 1e-9); near(INST.measureOne('per', S).v, 0.5, 1e-9);
});

test('it rolls if anything on either channel is seen to move, and a channel of noise alone says so (TB-28)', () => {
  const dark = sig(0), slow = sig(0, c(1, 1)), six = sig(0.5, c(6, 0.2)), three = sig(0, c(3, 1));
  dark.psd = new Float64Array(on({}).psd.length).fill(1e-14);
  seen(0.4, 1, () => {
    assert.ok(INST.viewOf('normal', [dark, slow], 3).roll, 'a dark photodiode beside a 1 Hz generator');
    assert.ok(INST.viewOf('normal', [six, three], 3).roll, 'light at 6 Hz beside a 3 Hz generator');
    assert.ok(!INST.viewOf('normal', [six, null], 3).roll);
    const b = drawn([dark, slow], { mode: 'normal', span: 3 });
    assert.ok(b.tr.every(T => T.rows)); near(Math.max(...b.tr[1].rows.map(r => r[1])), 1, 1e-3);
    assert.ok(b.said.some(q => /noise alone/.test(q[0])), JSON.stringify(b.said.map(q => q[0])));
  });
  // auto's span goes by a channel that has something on it
  near(INST.viewOf('normal', [dark, sig(0, c(1000, 1))], 0).span, 3e-3, 2.1e-3);
});

test('the dots of one moment stand at one time on the axis (TB-7)', () => {
  const light = sig(0.8, c(2, 0.17)), volts = sig(0, c(1, 2));
  for (const t of [0.1, 0.6, 1.3, 1.9]) seen(t, 0.25, () => {
    const b = drawn([light, volts], { mode: 'hold', span: 3 }), D = b.dots.filter(q => q[2] === 4);
    assert.equal(D.length, 2, 'a dot a channel'); near(D[0][0], D[1][0], 1e-9, 'at ' + t); near(b.tr[0].dot, t % 1, 1e-9);
  });
});

test('with a sweep and a slow drive both playing the drive’s wave is drawn, as large as each step made it (TB-27)', () => {
  const chans = k => [{ S: sig(0, c(1, 1 + k)), key: 'both', name: 'ch1' }], st = { mode: 'normal', span: 0 };
  playing.set('X|x', { id: 'X', path: 'x' });
  try {
    let T; for (let i = 0; i <= 60; i++) seen(i / 20, 1, () => { T = INST.scope(board().cv, chans(i / 60), st, 't', null)[0]; });
    assert.ok(T.rows[0].length === 5 && T.rows.length === 1200, 'the wave, not a dot a step');
    // over the last three seconds each crest is as high as the sweep had it then
    const span = T.rows[T.rows.length - 1][0], at = t => T.rows.reduce((a, r) => (Math.abs(3 - span + r[0] - t) < Math.abs(3 - span + a[0] - t) ? r : a))[1];
    for (const t of [1, 2, 3]) if (t >= 3 - span) near(at(t), 1 + t / 3, 0.03, 'the crest at ' + t + ' s');
    near(at(2.5), -(1 + 2.5 / 3), 0.03, 'the trough at 2.5 s');
  } finally { playing.clear(); }
});

test('what is said beside the scope is true in every view (TB-8)', () => {
  on({ f: 1 });
  const el = E.ST.project.elements.find(e => e.id === 'O'), words = () => { const R = ELEC.ELEC.readout(el); return JSON.stringify(R); };
  const said = words(); assert.doesNotMatch(said, /in steady state/); assert.match(said, /settled waveform/);
});

test('a sweep’s record names every line it draws, however many there are (TB-27)', () => {
  const T = m => [1, 2, 3, 4].map(n => c(m * n * 1e6, 1 / n));
  playing.set('X|x', { id: 'X', path: 'x' });
  try {
    const b = seen(1, 1, () => drawn([sig(0.5, ...T(1)), sig(0.2, ...T(1.1))], { mode: 'roll', span: 4 })), names = b.said.filter(q => /amplitude$|level$/.test(q[0]));
    assert.equal(names.length, 10, JSON.stringify(names.map(q => q[0]))); assert.ok(names.every(q => q[1] + 6 * q[0].length <= 420), 'all on the plot');
  } finally { playing.clear(); }
});

/* a canvas that keeps what is drawn on it: each line's strength, colour and moments across, and the words */
function paper() {
  const ops = { lines: [], words: [] }; let pts = [];
  const c = new Proxy({ globalAlpha: 1 }, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? t => ({ width: 5 * String(t).length }) : k === 'beginPath' ? () => { pts = []; } : k === 'moveTo' || k === 'lineTo' ? (x, y) => pts.push([x, y]) : k === 'stroke' ? () => ops.lines.push({ a: o.globalAlpha, col: o.strokeStyle, pts }) : k === 'fillText' ? t => ops.words.push(String(t)) : () => ({ addColorStop() {} }), set: (o, k, v) => { o[k] = v; return true; } });
  return { ops, cv: { clientWidth: 400, style: {}, isConnected: true, classList: { toggle() {}, remove() {}, add() {} }, getContext: () => c, addEventListener() {}, setAttribute() {}, dataset: {} } };
}
test('a scope that runs draws the moments of a loop not solved yet dimmer, and says what they are (TB-5)', async () => {
  const { CLOCK } = await import('../../src/state/clock.js'), { zero } = ELEC.ELEC_IN, was = { ...CLOCK }, wd = globalThis.window, gs = globalThis.getComputedStyle;
  globalThis.window = globalThis.window || { devicePixelRatio: 1 };
  const S = dc => Object.assign(zero('V'), { dc, psd: null, tones: [{ f: 1, re: 0, im: 0.1 }] });
  try {
    CLOCK.live = true; CLOCK.on = null; CLOCK.rate = 1; let P;
    for (let k = 0; k <= 60; k++) { CLOCK.at = 0.05 * k; P = paper(); const late = k >= 20 && k < 40; INST.scope(P.cv, [{ S: S(late ? 1.3 : 1), key: 'late-test', name: 'ch1', late }], { mode: 'roll', span: 3 }, 'O'); }
    const L = P.ops.lines.filter(q => q.col === '#db3550' && q.pts.length > 20).map(q => ({ a: q.a, x0: q.pts[0][0], x1: q.pts[q.pts.length - 1][0] })), all = L[L.length - 1].x1 - L[0].x0;
    assert.deepEqual(L.map(q => q.a < 1), [false, true, false], JSON.stringify(L));
    assert.ok(Math.abs((L[1].x1 - L[1].x0) / all - 1 / 3) < 0.03 && Math.abs((L[1].x0 - L[0].x0) / all - 1 / 3) < 0.03, 'the third of it that was late: ' + JSON.stringify(L));
    assert.ok(P.ops.words.some(t => /being worked out/.test(t)), P.ops.words.join(' | '));
  } finally { Object.assign(CLOCK, was); if (!wd) delete globalThis.window; }
});

test('two channels each on a scale of its own are drawn one above the other, and two alike too (TB-43)', () => {
  // where on the screen each trace goes: 0 its foot, 1 its head
  const at = T => { const [a, b] = T.range, v = Array.from(T.v); return [Math.min(...v), Math.max(...v)].map(q => (q - a) / (b - a)); };
  const S1 = sig(0, c(1000, 1)), S2 = sig(0.02, c(1000, 0.01));
  for (const two of [[S1, S2], [S1, S1], [sig(0.3), sig(0.3)]]) {
    const [p, q] = drawn(two, { mode: 'normal', span: 0 }).tr.map(at);
    assert.ok(p[0] > 0.5 && p[1] < 1 && q[1] < 0.5 && q[0] > 0, JSON.stringify([p, q]));
  }
  // the second's ticks are its own half's, as close as on the whole height: 0.01 to 0.03 V in steps of 5 mV, none beside the first's trace
  const ticks = drawn([S1, S2], { mode: 'normal', span: 0 }).said.filter(q => q[1] > 330 && / ?m?V$/.test(q[0]) && !/^ch2/.test(q[0]));
  assert.deepEqual(ticks.map(q => q[0]), ['10 mV', '15 mV', '20 mV', '25 mV', '30 mV']); for (let i = 1; i < ticks.length; i++) assert.ok(ticks[i - 1][2] - ticks[i][2] >= 10, 'room between them');
  // the first's are in the upper half, none beside the second's trace
  const own = drawn([S1, S2], { mode: 'normal', span: 0 }).said.filter(q => q[1] < 60 && / ?m?V$/.test(q[0]) && !/^ch1/.test(q[0])); assert.ok(own.length >= 3 && own.every(q => Math.abs(parseFloat(q[0].replace('\u2212', '-')) * (/mV/.test(q[0]) ? 1e-3 : 1)) <= 1.1 && q[2] < ticks[4][2] + 1), JSON.stringify(own));
  // of a size and apart: one scale, as ever; a scale set by hand is kept
  const one = drawn([S1, sig(0.5, c(1000, 0.9, 1))], { mode: 'normal', span: 0 }).tr; assert.deepEqual(one[0].range, one[1].range);
  assert.deepEqual(drawn([S1, S2], { mode: 'normal', span: 0, ch: [{ vdiv: 1, off: 0 }, { vdiv: 0.01, off: 0 }] }).tr.map(T => T.range), [[-4, 4], [-0.04, 0.04]]);
  assert.deepEqual(drawn([S1], { mode: 'normal', span: 0 }).tr[0].range.length, 2);
});

test('Display on XY draws the second channel against the first (TB-21)', () => {
  // a quarter of a cycle apart: a circle, whatever the time span, and for a pair too quick for it
  for (const [f, span] of [[1000, 2e-3], [1e6, 0.01]]) {
    const b = drawn([sig(0, c(f, 1)), sig(0, c(f, 1, -Math.PI / 2))], { mode: 'normal', xy: true, span }), [x, y] = b.tr.xy;
    assert.ok(x.length > 1000); x.forEach((q, k) => near(Math.hypot(q, y[k]), 1, 2e-3, f + ' Hz')); near(Math.max(...x), 1, 1e-3); near(Math.min(...y), -1, 1e-3);
    assert.ok(b.said.some(q => /^ch1, V/.test(q[0])) && b.said.some(q => /^ch2, V/.test(q[0])) && !b.said.some(q => /time/.test(q[0])), JSON.stringify(b.said.map(q => q[0])));
  }
  // while the bench moves: a dot where it stands
  const S = [sig(0, c(1, 1)), sig(0, c(1, 1, -Math.PI / 2))];
  seen(0.25, 1, () => { const b = drawn(S, { mode: 'normal', xy: true, span: 0 }), [x, y] = b.tr.xy; assert.equal(b.dots.length, 1); near(x.at(-1), 0, 1e-6); near(y.at(-1), 1, 1e-6); });
  assert.ok(drawn([S[0], null], { mode: 'normal', xy: true, span: 0 }).said.some(q => /both channels/.test(q[0])));
});

test('a math trace is drawn on a scale that is there to read it by: a channel\u2019s, widened to hold it, or its own ends said', () => {
  const S1 = sig(0, c(1000, 1)), S2 = sig(0, c(1500, 0.01)), sum = sig(0, c(1000, 1), c(1500, 0.01)), big = sig(3, c(1000, 1)), sq = Object.assign(sig(0, c(500, 0.005), c(2500, 0.005)), { unit: 'V\u00b2' });
  const inside = T => Math.min(...T.v) >= T.range[0] && Math.max(...T.v) <= T.range[1];
  // 1 V and 10 mV: with the first, in its half, and none of it below that
  const A = drawn([S1, S2, sum], { mode: 'normal', span: 0 }); assert.deepEqual(A.tr[2].range, A.tr[0].range); assert.ok(A.tr.every(inside));
  const foot = (Math.min(...A.tr[2].v) - A.tr[2].range[0]) / (A.tr[2].range[1] - A.tr[2].range[0]); assert.ok(foot > 0.5, 'its foot at ' + foot); assert.ok(A.said.some(q => /^ch1, math V/.test(q[0])), JSON.stringify(A.said.map(q => q[0])));
  // with the larger, where that is the second; and the scale both channels share is widened to it
  const B = drawn([S2, S1, sum], { mode: 'normal', span: 0 }); assert.deepEqual(B.tr[2].range, B.tr[1].range); assert.ok(B.said.some(q => /^ch2, math on their own scale/.test(q[0])));
  const C = drawn([S1, sig(0.5, c(1000, 0.9, 1)), big], { mode: 'normal', span: 0 }); assert.deepEqual(C.tr[2].range, C.tr[0].range); assert.deepEqual(C.tr[1].range, C.tr[0].range); assert.ok(C.tr.every(inside));
  // a product is in V²: its own ends said
  const D = drawn([S1, S2, sq], { mode: 'normal', span: 0 }); assert.ok(inside(D.tr[2])); assert.ok(D.said.some(q => /^math \u2212([\d.]+) to \1 mV\u00b2$/.test(q[0])), JSON.stringify(D.said.map(q => q[0])));
  assert.ok(!drawn([S1, S2], { mode: 'normal', span: 0 }).said.some(q => /math/.test(q[0])));
});
