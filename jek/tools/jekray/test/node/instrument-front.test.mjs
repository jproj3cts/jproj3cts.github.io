/* What an instrument's front sets, as physics: a scope's trigger and measurements (ui/instruments.js), a lock-in's AC
   coupling and overload (engines/elec.js), a fibre laser's and amplifier's interlock (engines/fibre.js fcLive), and the
   settings each keeps in the file. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
const E = await engine();
const ELEC = await import('../../src/engines/elec.js');
const FIBRE = await import('../../src/engines/fibre.js');
const { INST } = await import('../../src/ui/instruments.js');
const load = (elements, fibres) => { E.EL.loadProject({ format: 'jekray', version: 1, elements, fibres: fibres || [] }); return E.ST.project.elements; };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, (what || '') + ': ' + a + ' vs ' + b);
const sig = o => Object.assign({ type: 'elec', kind: 'sig', id: 'S', name: 'G', x: -400, y: 0, angle: 0, wave: 'sine', f: 1000, amp: 1 }, o);
const wired = (a, b, i = 0, j = 0) => ({ id: 'w' + a + i + b + j, a: [a, i], b: [b, j], wire: true, path: [] });

test('a triggered scope starts its trace where the signal crosses the level the way asked', () => {
  load([sig({ amp: 1, phase: 0 }), { type: 'elec', kind: 'scope', id: 'O', name: 'O', x: 0, y: 0, angle: 0 }], [wired('S', 'O')]);
  const S = ELEC.inputOf(E.ST.project.elements[1], 0);
  // a sine of 1 V peak at 1 kHz: it rises through 0.5 V at t = 1/12 ms (30°), falls through it at 5/12 ms (150°)
  const r = INST.trigAt(S, 'rise', 0.5), f = INST.trigAt(S, 'fall', 0.5);
  assert.ok(r.ok && f.ok);
  near(r.t0, 1e-3 / 12, 2e-6, 'rising'); near(f.t0, 5e-3 / 12, 2e-6, 'falling');
  const T = INST.trace(S, 1e-3, 1001, r.t0);
  near(T.v[0], 0.5, 5e-3, 'the trace starts at the level'); assert.ok(T.v[5] > T.v[0], 'and rises from it');
  // a level it never reaches, or free running: from t = 0
  assert.deepEqual(INST.trigAt(S, 'rise', 2), { t0: 0, ok: false });
  assert.equal(INST.trigAt(S, 'free', 0).t0, 0);
});

test('MEASURE: a channel’s frequency, peak to peak and rms', () => {
  load([sig({ amp: 1.5, offset: 0.2 }), { type: 'elec', kind: 'scope', id: 'O', name: 'O', x: 0, y: 0, angle: 0 }], [wired('S', 'O')]);
  const M = INST.measure(ELEC.inputOf(E.ST.project.elements[1], 0));
  near(M.f, 1000, 1e-9, 'f'); near(M.vpp, 3, 1e-3, 'Vpp'); near(M.mean, 0.2, 1e-12, 'mean');
  near(M.rms, Math.sqrt(0.04 + 1.5 * 1.5 / 2), 1e-6, 'rms');
});

test('a lock-in’s AC coupling: a first-order high-pass at 0.16 Hz before its mixers', () => {
  const R = (couple, f) => {
    load([sig({ f, amp: 1 }), { type: 'elec', kind: 'lockin', id: 'L', name: 'L', x: 400, y: 0, angle: 0, tau: 100, couple }], [wired('S', 'L'), wired('S', 'L', 1, 1)]);
    return ELEC.solve().lock.get('L');
  };
  for (const f of [0.1, 1, 100]) {
    const x = f / ELEC.LOCKIN_AC_FC;
    near(R('ac', f).R / R('dc', f).R, x / Math.sqrt(1 + x * x), 1e-6, 'at ' + f + ' Hz');
  }
});

test('a lock-in’s overload: the input’s peak, from its waveform, against 1 V rms full scale', () => {
  const R = o => { load([sig(o), { type: 'elec', kind: 'lockin', id: 'L', name: 'L', x: 400, y: 0, angle: 0 }], [wired('S', 'L'), wired('S', 'L', 1, 1)]); return ELEC.solve().lock.get('L'); };
  near(R({ amp: 1 }).peak, 1, 1e-3, 'a sine'); assert.equal(R({ amp: 1 }).over, false);
  assert.equal(R({ amp: 1.5 }).over, true);
  // a square of 1.3 V: its peak is 1.3 V (and a little for the edges' smoothing), not the sum of its harmonics' swings
  const q = R({ wave: 'square', amp: 1.3 });
  assert.ok(q.peak < 1.4 && q.peak >= 1.3, String(q.peak)); assert.equal(q.over, false);
  near(R({ amp: 1, offset: 0.3 }).peak, 1.3, 1e-3, 'with an offset');
});

test('a fibre laser emits, and an amplifier pumps, only with its key turned on and its emission enabled', () => {
  const fib = (a, pa, b, pb) => ({ id: 'f' + a + b, a: [a, pa], b: [b, pb], len: 1, loss: 0, conn: 'splice', ftype: 'smf' });
  const las = o => Object.assign({ id: 'L', type: 'fcomp', kind: 'laser', name: 'Laser', x: -300, y: 0, angle: 0, wavelength: 1550, power: 1, pol: 's' }, o);
  const amp = o => Object.assign({ id: 'A', type: 'fcomp', kind: 'amp', name: 'Amp', x: 0, y: 0, angle: 0, g0: 20, psat: 10, nf: 5, centre: 1550, bw: 40, iso: 0 }, o);
  const pd = { id: 'P', type: 'fcomp', kind: 'pd', name: 'P', x: 300, y: 0, angle: 0 };
  const P = (els, fs) => { load(els, fs); const net = FIBRE.fibreNetCached(); return FIBRE.netPower(net.inn.get(FIBRE.pkey('P', 0)), net.keys); };
  assert.ok(P([las(), pd], [fib('L', 0, 'P', 0)]) > 0.5);
  assert.equal(P([las({ keyOff: true }), pd], [fib('L', 0, 'P', 0)]), 0);
  assert.equal(P([las({ disabled: true }), pd], [fib('L', 0, 'P', 0)]), 0);
  assert.equal(P([las(), amp({ disabled: true }), pd], [fib('L', 0, 'A', 0), fib('A', 1, 'P', 0)]), 0);
  assert.ok(P([las(), amp(), pd], [fib('L', 0, 'A', 0), fib('A', 1, 'P', 0)]) > 3);
});

test('the fronts’ settings in the file: kept as set, defaults where not', () => {
  const els = load([{ type: 'fcomp', kind: 'laser', name: 'L', x: 0, y: 0, keyOff: true, disabled: true }, { type: 'fcomp', kind: 'osa', name: 'O', x: 0, y: 300, mkr: 'peak' },
    { type: 'fcomp', kind: 'coupler', name: 'C', x: 0, y: 600, keyOff: true }, { type: 'elec', kind: 'scope', name: 'S', x: 0, y: 900 }, { type: 'elec', kind: 'lockin', name: 'K', x: 0, y: 1200, couple: 'ac' }]);
  assert.equal(els[0].keyOff, true); assert.equal(els[0].disabled, true);
  assert.equal(els[1].mkr, 'peak'); assert.ok(!('keyOff' in els[2]), 'only on a benchtop laser or amplifier');
  assert.deepEqual([els[3].trig, els[3].tlev, els[3].meas], ['free', 0, 'off']);
  assert.equal(els[4].couple, 'ac');
});
