/* The instruments' further front settings, as physics: a scope's coupling, bandwidth limit, averaging and math trace; a
   lock-in's current input, A − B, sensitivity and internal oscillator; a generator's output keys, noise, AM and FM; a
   DC supply's and noise source's output keys; a spectrum analyser's attenuator and noise floor (engines/elec.js); a fibre
   amplifier's ACC, APC and AGC (engines/fibre.js). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
const E = await engine();
const ELEC = await import('../../src/engines/elec.js');
const FIBRE = await import('../../src/engines/fibre.js');
const { besselJn } = await import('../../src/core/special.js');
const load = (elements, fibres) => { E.EL.loadProject({ format: 'jekray', version: 1, elements, fibres: fibres || [] }); return E.ST.project.elements; };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, (what || '') + ': ' + a + ' vs ' + b);
const sig = o => Object.assign({ type: 'elec', kind: 'sig', id: 'S', name: 'G', x: -400, y: 0, angle: 0, wave: 'sine', f: 1000, amp: 1 }, o);
const sig2 = o => sig(Object.assign({ id: 'T', name: 'G2', y: 400 }, o));
const scope = o => Object.assign({ type: 'elec', kind: 'scope', id: 'O', name: 'O', x: 0, y: 0, angle: 0 }, o);
const lockin = o => Object.assign({ type: 'elec', kind: 'lockin', id: 'L', name: 'L', x: 400, y: 0, angle: 0, tau: 1 }, o);
const wired = (a, b, i = 0, j = 0) => ({ id: 'w' + a + i + b + j, a: [a, i], b: [b, j], wire: true, path: [] });
const amp = S => S.tones.length ? Math.hypot(S.tones[0].re, S.tones[0].im) : 0;
const toneAt = (S, f) => { const t = S.tones.find(q => Math.abs(q.f - f) <= 1e-9 * f); return t ? Math.hypot(t.re, t.im) : 0; };
const el = id => E.ST.project.elements.find(e => e.id === id);
// (what the scope's own bandwidth, one pole at 100 MHz, leaves of a tone at f)
const band = f => 1 / Math.hypot(1, f / 1e8);

test('a scope channel’s AC coupling is a 10 Hz high-pass; GND reads nothing', () => {
  const at = (c, f) => { load([sig({ f, offset: 0.5 }), scope({ c1: c })], [wired('S', 'O')]); return ELEC.scopeSignals(el('O'))[0]; };
  const dc = at('dc', 10), ac = at('ac', 10);
  near(ac.dc, 0, 1e-12, 'its level kept out'); near(dc.dc, 0.5, 1e-12, 'DC keeps it');
  near(amp(ac) / amp(dc), 1 / Math.SQRT2, 1e-9, 'at the corner');
  near(amp(at('ac', 1000)), 1 / Math.sqrt(1 + 1e-4), 1e-9, 'a decade and more above it');
  const g = at('gnd', 1000); assert.equal(g.dc, 0); assert.equal(g.tones.length, 0);
});

test('its bandwidth limit: one pole at 20 MHz', () => {
  load([sig({ f: 2e7 }), scope({ bwl: 'on' })], [wired('S', 'O')]);
  near(amp(ELEC.scopeSignals(el('O'))[0]), 1 / Math.SQRT2, 1e-9);
});

test('averaging N sweeps: the tones stay, the noise’s power falls N times', () => {
  const N = { type: 'elec', kind: 'noise', id: 'N', name: 'N', x: -400, y: 400, angle: 0, psd: 100, bw: 1e6 };
  load([sig(), N, scope({ avg: 16 })], [wired('S', 'O'), wired('N', 'O', 0, 1)]);
  const [a, n] = ELEC.scopeSignals(el('O')), raw = ELEC.inputOf(el('O'), 1);
  near(amp(a), band(1000), 1e-12);
  near(ELEC.elecNoiseRms(n, 1, 1e6), ELEC.elecNoiseRms(ELEC.scopeBand(raw), 1, 1e6) / 4, 1e-15, 'sigma over sqrt 16');
});

test('its math trace: the two channels added, taken one from the other, or multiplied', () => {
  const run = math => { load([sig({ amp: 1 }), sig2({ amp: 0.5, wave: 'sine' }), scope({ math })], [wired('S', 'O'), wired('T', 'O', 0, 1)]); return ELEC.scopeSignals(el('O'))[2]; };
  near(amp(run('add')), 1.5 * band(1000), 1e-12); near(amp(run('sub')), 0.5 * band(1000), 1e-12);
  const m = run('mul');
  near(m.dc, 0.25 * band(1000) ** 2, 1e-12, 'sin times sin: half the product as a level'); near(toneAt(m, 2000), 0.25 * band(1000) ** 2, 1e-12, 'and at twice the frequency');
  assert.equal(m.unit, 'V²');
  assert.equal(run('off'), null);
});

test('a generator’s OUTPUT and SYNC keys; a supply’s and noise source’s OUTPUT', () => {
  load([sig({ out: 'off' }), scope()], [wired('S', 'O'), wired('S', 'O', 1, 1)]);
  assert.equal(ELEC.inputOf(el('O'), 0).tones.length, 0); assert.ok(ELEC.inputOf(el('O'), 1).tones.length > 0, 'sync still on');
  load([sig({ outsync: 'off' }), scope()], [wired('S', 'O'), wired('S', 'O', 1, 1)]);
  assert.ok(amp(ELEC.inputOf(el('O'), 0)) > 0); assert.equal(ELEC.inputOf(el('O'), 1).dc, 0);
  load([{ type: 'elec', kind: 'dc', id: 'D', name: 'D', x: -400, y: 0, angle: 0, v: 3, out: 'off' }, scope()], [wired('D', 'O')]);
  assert.equal(ELEC.inputOf(el('O'), 0).dc, 0);
  load([{ type: 'elec', kind: 'noise', id: 'N', name: 'N', x: -400, y: 0, angle: 0, out: 'off' }, scope()], [wired('N', 'O')]);
  assert.equal(ELEC.elecNoiseRms(ELEC.inputOf(el('O'), 0), 1, 1e7), 0);
});

test('its noise waveform: white over its bandwidth, a standard deviation a third of its amplitude', () => {
  load([sig({ wave: 'noise', amp: 0.6, nbw: 1e5, offset: 0.1 }), scope()], [wired('S', 'O')]);
  const S = ELEC.inputOf(el('O'), 0);
  near(ELEC.elecNoiseRms(S, 0.01, 1e5), 0.2, 2e-3); near(S.dc, 0.1, 1e-12); assert.equal(S.tones.length, 0);
  assert.ok(ELEC.elecNoiseRms(S, 2e5, 1e7) < 1e-9, 'nothing above it');
});

test('AM: the carrier, and half the depth either side; FM: Bessel sidebands', () => {
  load([sig({ modn: 'am', mfreq: 100, mdepth: 50 }), scope()], [wired('S', 'O')]);
  let S = ELEC.inputOf(el('O'), 0);
  near(toneAt(S, 1000), 1, 1e-12); near(toneAt(S, 1100), 0.25, 1e-12); near(toneAt(S, 900), 0.25, 1e-12);
  load([sig({ modn: 'fm', mfreq: 100, mdev: 240 }), scope()], [wired('S', 'O')]);
  S = ELEC.inputOf(el('O'), 0);
  const be = 2.4;
  near(toneAt(S, 1000), Math.abs(besselJn(0, be)), 1e-9, 'J0'); near(toneAt(S, 1100), Math.abs(besselJn(1, be)), 1e-9, 'J1'); near(toneAt(S, 1300), Math.abs(besselJn(3, be)), 1e-9, 'J3');
  near(S.tones.reduce((a, t) => a + t.re * t.re + t.im * t.im, 0), 1, 1e-6, 'its power is the carrier’s');
});

test('a lock-in’s A − B, and its current input', () => {
  load([sig(), sig2({ amp: 0.4 }), lockin({ input: 'amb' })], [wired('S', 'L'), wired('S', 'L', 1, 1), wired('T', 'L', 0, 4)]);
  near(ELEC.solve().lock.get('L').X, 0.6 / Math.SQRT2, 1e-9, 'A − B');
  const I = (input, f) => { load([sig({ f, amp: 1e-6 }), lockin({ input })], [wired('S', 'L'), wired('S', 'L', 1, 1)]); return ELEC.solve().lock.get('L'); };
  const lo = I('i6', 100);
  near(lo.R, 1e-6 / Math.SQRT2, 1e-9, 'a current read in amps'); assert.equal(lo.unit, 'A');
  near(I('i6', 7e4).R / lo.R, 1 / Math.SQRT2, 1e-3, 'its 1 MΩ stage’s bandwidth');
  near(I('i6', 100).sigma / I('i8', 100).sigma, 10, 0.05, 'ten times the current noise at 1 MΩ');
  assert.equal(I('i8', 100).over, true, 'a microamp overloads its 100 MΩ stage'); assert.equal(lo.over, false);
});

test('its sensitivity: 10 V on its outputs at full scale, and past it an overload', () => {
  const run = sens => { load([sig({ amp: 0.1 }), lockin({ sens }), scope({ x: 800 })], [wired('S', 'L'), wired('S', 'L', 1, 1), wired('L', 'O', 2, 0)]); return [ELEC.inputOf(el('O'), 0).dc, ELEC.solve().lock.get('L')]; };
  const [x0] = run(0), [x1, L1] = run(0.1), [, L2] = run(0.05);
  near(x0, 0.1 / Math.SQRT2, 1e-9, 'none set: the output carries X');
  near(x1, 10 * 0.1 / Math.SQRT2 / 0.1, 1e-9, 'X over the sensitivity, times 10 V'); assert.equal(L1.over, false);
  assert.equal(L2.over, true);
});

test('its internal oscillator: the reference, and its SINE OUT', () => {
  // SINE OUT round into its own input: no loop, X the sine's rms at zero phase
  load([lockin({ refsrc: 'int', fint: 2000, samp: 0.5 }), scope()], [wired('L', 'L', 5, 0), wired('L', 'O', 5, 0)]);
  const L = ELEC.solve().lock.get('L');
  assert.ok(L.ok); near(L.fref, 2000, 1e-9); near(L.X, 0.5, 1e-9, 'X'); near(L.Y, 0, 1e-9, 'Y');
  near(amp(ELEC.inputOf(el('O'), 0)), 0.5 * Math.SQRT2, 1e-12, 'its SINE OUT');
  assert.ok(!(ELEC.solve().warn.get('L') || []).some(w => /loop/.test(w)));
  // on an external reference, a sine locked to it
  load([sig({ f: 3000 }), lockin({ samp: 1 }), scope()], [wired('S', 'L', 1, 1), wired('L', 'O', 5, 0)]);
  const so = ELEC.inputOf(el('O'), 0);
  near(so.tones[0].f, 3000, 1e-9); near(amp(so), Math.SQRT2, 1e-12);
});

test('a spectrum analyser’s attenuator: auto keeps its mixer low; its floor rises with it; overload past its rating', () => {
  const run = (a, v) => { load([sig({ amp: v }), { type: 'elec', kind: 'spec', id: 'P', name: 'P', x: 0, y: 0, angle: 0, atten: a }], [wired('S', 'P')]); return ELEC.specSignal(el('P')); };
  assert.equal(run('auto', 1).atten, 20); assert.equal(run('auto', 0.05).atten, 0);
  const a0 = run(0, 0.05), a20 = run(20, 0.05);
  near(a20.S.psd[100] / a0.S.psd[100], 100, 1e-9, '20 dB more noise floor');
  near(a0.S.psd[100], ELEC.SPEC_DANL, 1e-25, '-150 dBm/Hz in 50 ohms');
  assert.equal(run(0, 1).over, true); assert.equal(run(20, 1).over, false);
});

test('a fibre amplifier’s control: ACC as its pump sets it, APC holding its output, AGC its gain', () => {
  const fib = (a, pa, b, pb) => ({ id: 'f' + a + b, a: [a, pa], b: [b, pb], len: 1, loss: 0, conn: 'splice', ftype: 'smf' });
  const las = { id: 'L', type: 'fcomp', kind: 'laser', name: 'Laser', x: -300, y: 0, angle: 0, wavelength: 1550, power: 0.1, pol: 's' };
  const A = o => Object.assign({ id: 'A', type: 'fcomp', kind: 'amp', name: 'Amp', x: 0, y: 0, angle: 0, g0: 30, psat: 20, nf: 5, centre: 1550, bw: 40, iso: 0 }, o);
  const pd = { id: 'P', type: 'fcomp', kind: 'pd', name: 'P', x: 300, y: 0, angle: 0 };
  const P = o => { load([las, A(o), pd], [fib('L', 0, 'A', 0), fib('A', 1, 'P', 0)]); const net = FIBRE.fibreNetCached(); return FIBRE.netPower(net.inn.get(FIBRE.pkey('P', 0)), net.keys); };
  const acc = P({});
  assert.ok(acc > 20, String(acc));
  near(P({ mode: 'apc', pset: 10 }), 10, 0.3, 'APC: 10 dBm out');
  near(P({ mode: 'agc', gset: 15 }), 0.1 * Math.pow(10, 1.5), 0.2, 'AGC: 15 dB of gain');
  near(P({ mode: 'apc', pset: 30 }), acc, 1e-6, 'past what its full pump gives: as ACC');
});

test('the new settings in the file: defaults where not set, kept as set', () => {
  const els = load([sig({ modn: 'fm', out: 'off' }), scope({ c1: 'ac', avg: 64, math: 'mul', hpos: 2e-4 }), lockin({ input: 'i8', refsrc: 'int', sens: 0.01 }),
    { type: 'elec', kind: 'spec', id: 'P', name: 'P', x: 0, y: 600, atten: 30 }, { type: 'fcomp', kind: 'amp', id: 'A', name: 'A', x: 0, y: 900, mode: 'apc' }, sig2({ wave: 'bogus', avg: 3 })]);
  assert.deepEqual([els[0].modn, els[0].out, els[0].outsync], ['fm', 'off', 'on']);
  assert.deepEqual([els[1].c1, els[1].c2, els[1].avg, els[1].math, els[1].bwl], ['ac', 'dc', 64, 'mul', 'off']);
  assert.deepEqual([els[1].tsrc, els[1].hpos], ['ch1', 2e-4]);
  assert.deepEqual([els[1].tmode, els[1].s1, els[1].s2, els[1].inv1, els[1].xy, els[1].cur, els[1].m1, els[1].fftsrc], ['auto', 'on', 'on', 'off', 'yt', 'off', 'off', 'ch1']);
  assert.deepEqual([els[2].input, els[2].refsrc, els[2].sens, els[2].fint], ['i8', 'int', 0.01, 1000]);
  assert.equal(els[3].atten, 30); assert.equal(els[4].mode, 'apc');
  assert.equal(els[5].wave, 'sine');
});

test('a scope’s probe compensation output: a 1 kHz square from 0 to 3 V; its external trigger input; a channel inverted', () => {
  load([scope({ inv1: 'on' }), sig({ offset: 0.25 })], [wired('O', 'O', 3, 2), wired('S', 'O')]);
  assert.deepEqual(ELEC.elecPortNames(ELEC.ELEC_KINDS.scope), ['ch1', 'ch2', 'ext trig', 'probe comp']);
  const X = ELEC.scopeExt(el('O'));
  near(X.dc, 1.5, 1e-12, 'its level'); near(toneAt(X, 1000), 4 / Math.PI * 1.5, 1e-9, 'its fundamental'); near(toneAt(X, 3000), 4 / (3 * Math.PI) * 1.5, 1e-9, 'its third');
  assert.equal(toneAt(X, 2000), 0, 'no even harmonics');
  const [c1] = ELEC.scopeSignals(el('O'));
  near(c1.dc, -0.25, 1e-12, 'inverted: its level'); near(c1.tones[0].im, band(1000) ** 2, 1e-12, 'and its sine');
});
