/* An instrument's POWER switch (el.off, on a benchtop case only): a generator, supply or noise source switched off puts
   out nothing, a fibre laser no light, a fibre amplifier (unpumped) passes none either way; the switch is kept in the
   file for a benchtop instrument and dropped elsewhere. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
const E = await engine();
const FIBRE = await import('../../src/engines/fibre.js');
const ELEC = await import('../../src/engines/elec.js');
const load = (elements, fibres) => { E.EL.loadProject({ format: 'jekray', version: 1, elements, fibres: fibres || [] }); return E.ST.project; };

test('a signal generator switched off: nothing reaches the scope; on, its tones do', () => {
  const run = off => {
    load([{ type: 'elec', kind: 'sig', id: 'S', name: 'Gen', x: -300, y: 0, angle: 0, wave: 'sine', f: 1000, amp: 1, off },
      { type: 'elec', kind: 'scope', id: 'O', name: 'Scope', x: 100, y: 0, angle: 0 }],
    [{ id: 'w', a: ['S', 0], b: ['O', 0], wire: true, path: [] }]);
    return ELEC.inputOf(E.ST.project.elements[1], 0);
  };
  const on = run(false), off = run(true);
  assert.ok(on.tones.length > 0, 'on: its tone arrives');
  assert.equal(off.tones.length, 0); assert.equal(off.dc, 0);
  assert.ok(off.psd.every(v => v === 0), 'off: no noise either');
});

test('a fibre laser switched off sends no light; an amplifier switched off passes none', () => {
  const fib = (a, pa, b, pb) => ({ id: 'f' + a + b, a: [a, pa], b: [b, pb], len: 1, loss: 0, conn: 'splice', ftype: 'smf' });
  const las = off => ({ id: 'L', type: 'fcomp', kind: 'laser', name: 'Laser', x: -300, y: 0, angle: 0, wavelength: 1550, power: 1, pol: 's', off });
  const amp = off => ({ id: 'A', type: 'fcomp', kind: 'amp', name: 'Amp', x: 0, y: 0, angle: 0, g0: 20, psat: 10, nf: 5, centre: 1550, bw: 40, iso: 0, off });
  const pd = { id: 'P', type: 'fcomp', kind: 'pd', name: 'P', x: 300, y: 0, angle: 0 };
  const P = (els, fs) => { load(els, fs); const net = FIBRE.fibreNetCached(); return FIBRE.netPower(net.inn.get(FIBRE.pkey('P', 0)), net.keys); };
  assert.ok(P([las(false), pd], [fib('L', 0, 'P', 0)]) > 0.5, 'on: about 1 mW arrives');
  assert.equal(P([las(true), pd], [fib('L', 0, 'P', 0)]), 0);
  const through = off => P([las(false), amp(off), pd], [fib('L', 0, 'A', 0), fib('A', 1, 'P', 0)]);
  assert.ok(through(false) > 3, 'on: amplified ' + through(false));
  assert.equal(through(true), 0, 'off: dark, no signal and no spontaneous emission');
});

test('the switch is kept for a benchtop instrument only', () => {
  const els = load([{ type: 'elec', kind: 'sig', name: 'G', x: 0, y: 0, off: true }, { type: 'fcomp', kind: 'laser', name: 'L', x: 0, y: 300, off: true },
    { type: 'elec', kind: 'amp', name: 'A', x: 0, y: 600, off: true }, { type: 'elec', kind: 'scope', name: 'O', x: 0, y: 900, off: false }]).elements;
  assert.deepEqual(els.map(e => !!e.off), [true, true, false, false]);
  assert.ok(!('off' in els[3]), 'on is the default, not written');
});
