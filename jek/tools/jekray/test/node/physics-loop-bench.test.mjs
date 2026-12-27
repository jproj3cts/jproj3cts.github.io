/* A servo's loop on the bench as it is drawn and read (engines/loop.js, engines/elec.js): its drives stand where the loop
   leaves them and its photodiode has the one reading; what the bench's other drives do goes through the loop (a modulator
   levelled out, by |1 / (1 + L)| where it is quick and wholly where it is slow); a loop that oscillates is read over its
   swing; a drive that has nothing to do with the loop is what it is without one; in slow motion and Live the bench follows
   the same signals, and its lock can be played. A laser of 1 mW, its power input the loop's, through a modulator onto a photodiode of 1 V a mW. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { ELEC, scopeRun, shownReading, signalOf, solve } = await import('../../src/engines/elec.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');
const { lockNow, lockRun, loopOf, loopSent, loopTold } = await import('../../src/engines/loop.js');
const { CLOCK, LOCK_ID, LOCK_ROUND, LOCK_SHOW, setClockT, viewTime } = await import('../../src/state/clock.js');
const { shownLight } = await import('../../src/engines/steady.js');

const W = f => 2 * Math.PI * f;
const wires = (...w) => w.map(([a, pa, b, pb]) => ({ a: [a, pa], b: [b, pb], wire: true }));
const laser = (id, y, o) => Object.assign({ id, type: 'source', name: 'Laser ' + id, x: -50, y, angle: 0, wavelength: 1064, width: 0.5, rays: 1, gauss: true, w0: 0.3, z0: 50, power: 1, ext: true, modk: 100, pol: 's' }, o);
const pd = (id, y, bw) => ({ id, type: 'detector', name: 'PD ' + id, x: 50, y, angle: 180, length: 10, material: 'custom', resp: 1, gain: 1000, bandwidth: bw });
const servo = o => Object.assign({ id: 'S', type: 'elec', kind: 'servo', name: 'Servo', x: 0, y: 60, angle: 0, sign: -1, sp: 0.4, ilim: 10, bw: 1e8, kp: 1, ki: 2000, tsim: 0.02 }, o);
const mod = (id, y) => ({ id, type: 'eom', name: 'EOM ' + id, x: 0, y, angle: 0, length: 10, emode: 'amplitude', vpi: 5, bias: 90, beta: 0, ext: true });
const gen = (id, f, amp, o) => Object.assign({ id, type: 'elec', kind: 'sig', name: id, x: 0, y: 100, angle: 0, wave: 'sine', f, amp }, o);
const run = (elements, fibres) => { CLOCK.live = false; CLOCK.at = null; CLOCK.on = null; loadProject({ format: 'jekray', version: 1, name: 't', ghosts: false, light: { rays: false, envelope: true, field: false }, elements, fibres }); TRACE.setLastTraceKey(null); TRACE.traceScene(); solve(); };
const loop = [['P', 0, 'S', 0], ['S', 2, 'L', 0]];
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, what + ': ' + a + ' for ' + b);

test('the bench stands where the loop ends: the laser as drawn, and one reading on the photodiode', () => {
  run([laser('L', 0), pd('P', 0, 1000), servo({ tsim: 0.05 })], wires(...loop));
  assert.ok(Math.abs(loopOf(getEl('S')).e) < 1e-6);
  near(detectorReading(getEl('P')).mw, 0.4, 1e-5, 'the light as traced');
  near(shownReading(getEl('P')).V, 0.4, 1e-5, 'its reading');
  assert.equal(getEl('L').power, 1, 'the setting is kept');
  near(TRACE.lastTrace.srcMw.L, 0.4, 1e-5, 'the laser');
  // (the lock open: at its offset, as the amplifier's output is there whatever the loop does)
  run([laser('L', 0), pd('P', 0, 1000), servo({ lock: 'off', voff: -0.25 })], wires(...loop));
  near(shownReading(getEl('P')).mw, 0.75, 1e-9, 'unlocked');
});

test('a modulator the loop levels out: by |1 / (1 + L)| at 200 Hz, wholly at 0.5 Hz, where the servo has its inverse', () => {
  const bench = (f, lock) => run([laser('L', 0), mod('E', 0), pd('P', 0, 1000), servo({ lock, tsim: 0.05 }), gen('G', f, 0.5)], wires(...loop, ['G', 0, 'E', 0]));
  const tone = (S, f) => { const t = S.tones.find(q => Math.abs(q.f - f) < 1e-6 * f); return t ? Math.hypot(t.re, t.im) : 0; };
  // open: the modulator's own swing on the light, about its mean (the servo at its offset of nothing)
  bench(200, 'off');
  const open = tone(signalOfPd(), 200), mean = signalOfPd().dc;
  bench(200, 'on');
  const shut = signalOfPd(), g = 0.4;
  // the loop's gain: the light a volt on the laser gives through the modulator, times the photodiode's pole and the servo
  const [re, im] = (() => { const w = W(200), C = [1, -2000 / w], x = 200 / 1000, P = [mean / (1 + x * x), -mean * x / (1 + x * x)]; return [C[0] * P[0] - C[1] * P[1], C[0] * P[1] + C[1] * P[0]]; })();
  // (the light is the laser's times the modulator's: the swing is scaled by the laser's mean with the loop closed)
  const want = open * (g / mean) / Math.hypot(1 + re, im);
  near(shut.dc, 0.4, 1e-3, 'held on average');
  assert.ok(Math.abs(tone(shut, 200) / want - 1) < 0.03, 'its swing ' + tone(shut, 200) + ' for ' + want + ', open ' + open);
  bench(0.5, 'off');
  const T = Array.from({ length: 64 }, (_, k) => signalAtTime(signalOfPd(), k / 32));
  bench(0.5, 'on');
  const S = signalOf(getEl('S'), 0), r = shownReading(getEl('P'));
  assert.ok(tone(signalOfPd(), 0.5) < 1e-3, 'level: ' + tone(signalOfPd(), 0.5));
  near(r.mw, 0.4, 1e-3, 'its mean'); assert.ok(r.span.mw[1] - r.span.mw[0] < 4e-3, 'its swing: ' + r.span.mw);
  const off = Math.max(...T.map((v, k) => Math.abs(signalAtTime(S, k / 32) - (0.4 / v - 1))));
  assert.ok(off < 5e-3, 'the servo has the modulator\u2019s inverse, to ' + off);
  // and the bench seen moving, Live, half a turn on: the laser brighter where the modulator is darker, the light held
  CLOCK.live = true; CLOCK.at = 0.5; TRACE.traceScene();
  near(TRACE.lastTrace.srcMw.L, 0.4 / T[16], 5e-3, 'the laser then'); near(detectorReading(getEl('P')).mw, 0.4, 3e-3, 'the light then');
  CLOCK.live = false; CLOCK.at = null;
});
const signalOfPd = () => solve().out.get('P#0');
const signalAtTime = (S, t) => S.dc + S.tones.reduce((a, q) => a + q.re * Math.cos(W(q.f) * t) - q.im * Math.sin(W(q.f) * t), 0);

test('a loop that oscillates: the photodiode\u2019s mean and swing, and the beam drawn at its mean', () => {
  const lpf = { id: 'F', type: 'elec', kind: 'lpf', name: 'F', x: 0, y: 30, angle: 0, fc: 1000, order: 2 };
  run([laser('L', 0), pd('P', 0, 1000), lpf, servo({ sp: 0.5, kp: 14, ki: 0, voff: -0.5, vmin: -0.6, vmax: -0.4 })], wires(['P', 0, 'F', 0], ['F', 1, 'S', 0], ['S', 2, 'L', 0]));
  const L = loopOf(getEl('S')), r = shownReading(getEl('P')), S = signalOf(getEl('S'), 0);
  assert.ok(L.osc && L.tones.length, JSON.stringify(L.osc));
  // its output goes rail to rail: the light on the photodiode 0.4 to 0.6 mW
  near(r.mw, 0.5, 2e-3, 'its mean');
  assert.ok(Math.abs(r.span.mw[0] - 0.4) < 6e-3 && Math.abs(r.span.mw[1] - 0.6) < 6e-3, 'its swing: ' + r.span.mw);
  assert.ok(Math.abs(S.tones[0].f / L.osc.f - 1) < 1e-9);
  near(shownLight().beams.filter(b => b.src === 'L').reduce((a, b) => Math.max(a, b.w * (b.lmw || 1)), 0), 0.5, 5e-3, 'the beam as drawn');
  // a drive as any other: named by the servo, for Slow motion to follow
  const g = ELEC.driveAll().find(q => q.id === 'S');
  assert.ok(g && Math.abs(g.f / L.osc.f - 1) < 1e-9, JSON.stringify(ELEC.driveAll().map(q => [q.id, q.f])));
});

test('a drive with nothing to do with the loop is what it is without one', () => {
  const own = [laser('L2', 40), mod('E2', 40), pd('P2', 40, 1e6), gen('G2', 5000, 2)], w = ['G2', 0, 'E2', 0];
  run(own, wires(w));
  const a = shownReading(getEl('P2'));
  run([laser('L', 0), pd('P', 0, 1000), servo({ tsim: 0.05 }), ...own], wires(...loop, w));
  const b = shownReading(getEl('P2'));
  assert.ok(a.steady && b.steady);
  near(b.mw, a.mw, 1e-6, 'its mean'); near(b.span.mw[0], a.span.mw[0], 1e-6, 'from'); near(b.span.mw[1], a.span.mw[1], 1e-6, 'to');
  near(shownReading(getEl('P')).mw, 0.4, 1e-5, 'and the loop holds');
  // a quick one is written on its light as sidebands there too
  getEl('G2').f = 2e8; TRACE.traceScene();
  assert.ok(TRACE.lastTrace.quick > 0, 'sidebands beside a loop');
});

test('the lock played: the bench goes through the run the loop was solved over, the scope with it, and a worker is told the moment', () => {
  const scope = { id: 'O', type: 'elec', kind: 'scope', name: 'Scope', x: 60, y: 120, angle: 0 };
  run([laser('L', 0), pd('P', 0, 1000), servo({ kp: 0.5, ki: 600, ton: 0.002 }), scope], wires(...loop, ['P', 0, 'O', 0], ['S', 2, 'O', 1]));
  const lock = lockRun(), Q = loopOf(getEl('S')), x = Q.acts[0].x, near1 = T => { const k = Math.round(T / Q.t[Q.t.length - 1] * (Q.t.length - 1)); return x[k]; };
  assert.equal(lock.id, LOCK_ID); near(lock.run, 0.02, 1e-4, 'its length');
  try {
    CLOCK.on = new Map([[LOCK_ID, null]]); CLOCK.slow = true; CLOCK.follow = LOCK_ID; CLOCK.run = lock.run; CLOCK.rate = lock.run / LOCK_SHOW;
    let was = Infinity;
    for (const s of [0.4, 1, 2, 4, 8, 9.5]) {
      setClockT(s + LOCK_SHOW * LOCK_ROUND);        // (the second time round)
      TRACE.traceScene();
      const T = Math.min(lock.run, s * CLOCK.rate), mw = detectorReading(getEl('P')).mw;
      near(viewTime(), T, 1e-9, 'the run\u2019s time');
      near(mw, 1 + near1(T), 2e-3, 'the light at ' + s + ' s');
      assert.ok(mw <= was + 1e-6, 'on its way down'); was = mw;
      near(shownReading(getEl('P')).mw, mw, 1e-9, 'its reading is the moment\u2019s');
      const R = scopeRun(getEl('O'));
      near(R.T, T, 1e-9, 'the scope\u2019s time'); assert.equal(R.ch[0].v.length, R.t.length);
      const k = Math.round(T / R.t[R.t.length - 1] * (R.t.length - 1));
      near(R.ch[1].v[k], near1(T), 1e-3, 'its second channel is the servo\u2019s output');
    }
    near(was, 0.4, 1e-3, 'held at the end');
    // the bench as a worker has it: the same light, from the levels it is told
    setClockT(1); TRACE.traceScene();
    const mw = detectorReading(getEl('P')).mw, sent = JSON.parse(JSON.stringify(loopSent()));
    CLOCK.on = null; CLOCK.run = null; loopTold(sent); TRACE.setLastTraceKey(null); TRACE.traceScene();
    near(detectorReading(getEl('P')).mw, mw, 1e-9, 'a worker\u2019s');
    loopTold(null);
    // and with sweeps, or in the steady state, the end again
    TRACE.setLastTraceKey(null); TRACE.traceScene();
    assert.equal(lockNow(), null); near(detectorReading(getEl('P')).mw, 0.4, 1e-3, 'let go');
  } finally { CLOCK.on = null; CLOCK.run = null; CLOCK.slow = false; CLOCK.follow = null; CLOCK.rate = 1; setClockT(0); loopTold(null); }
});

test('one bench, one run: opened again, its loop ends where it did to the last digit, its noise the same', () => {
  const els = [laser('L', 0), pd('P', 0, 1000), servo({ kp: 0.5, ki: 600, ton: 0.002 })], end = () => { const Q = loopOf(getEl('S')); return [Q.u, ...Q.acts[0].x]; };
  run(els, wires(...loop)); const first = end();
  run(els, wires(...loop)); assert.deepEqual(end(), first);
});

test('a loop solved where the bench is asked for its key leaves the light on show as it was', () => {
  run([laser('L', 0), pd('P', 0, 1000), servo({ kp: 0.5, ki: 600, ton: 0.002 })], wires(...loop));
  const T = TRACE.lastTrace, K = TRACE.lastTraceKey;
  getEl('P').x += 0.5;                                  // (another bench: its loop is not solved yet)
  assert.notEqual(TRACE.traceKeyNow(), K);
  assert.equal(TRACE.lastTrace, T); assert.equal(TRACE.lastTraceKey, K);
});
