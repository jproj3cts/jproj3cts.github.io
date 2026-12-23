/* What the panels say of light in fibre and on a chip, and the figures the studies and the data export take from it: a
   chip's lines against the couplers' own band (US-236), and the photodiodes that read a fibre network (US-234). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench } from '../../headless.mjs';

const { ST } = await (await import('../../headless.mjs')).engine();
const { PIC } = await import('../../src/engines/pic.js');
const { netPdReading } = await import('../../src/engines/detector.js');
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' ' + a + ' vs ' + b);
const PJ = els => ({ format: 'jekray', version: 1, ...els });
const gc = (id, x, o) => ({ type: 'pic', kind: 'gc', id, name: id, x, y: 0, ...o });
const wg = (a, b) => ({ a, b, wg: { len: 100 } });

/* a laser through a grating coupler, a ring and another coupler, to a fibre photodetector */
const ringBench = (ring = {}, pd = {}) => PJ({
  elements: [{ type: 'fcomp', kind: 'laser', id: 'L', name: 'L', x: -60, y: 0, wavelength: 1545, power: 2 }, gc('G1', -30, { angle: 180 }),
    { type: 'pic', kind: 'ring', id: 'R', name: 'R', x: 0, y: 0, radius: 10, ...ring }, gc('G2', 30), { type: 'fcomp', kind: 'pd', id: 'D', name: 'PD', x: 60, y: 0, ...pd }],
  fibres: [{ a: ['L', 0], b: ['G1', 1], len: 1 }, wg(['G1', 0], ['R', 0]), wg(['R', 1], ['G2', 0]), { a: ['G2', 1], b: ['D', 0], len: 1 }] });

test('a ring between two grating couplers: its dips and their spacing at every span, not the couplers’ band', async () => {
  await openBench(ringBench());
  for (const span of [20, 25, 40, 60]) {
    const L = PIC.api.lines('G1', 1, 'G2', 1, 1550 - span / 2, 1550 + span / 2, 2401), at = L.list.map(q => q.at), msg = span + ' nm: ' + at.map(v => v.toFixed(2)) + ' ' + L.fsr;
    assert.equal(L.dips, true, msg);
    // resonances of a ring of 62.83 um, n_eff 2.44 and n_g 4.2 at 1550 nm: a whole number of waves round, n(lam) = 2.44 + (2.44 - 4.2) (lam - 1550) / 1550
    const C = 2 * Math.PI * 10e3, turns = v => (2.44 + (2.44 - 4.2) * (v - 1550) / 1550) * C / v;
    for (const v of at) near(turns(v), Math.round(turns(v)), 1e-4, msg);
    assert.equal(at.length, Math.floor(turns(1550 - span / 2)) - Math.ceil(turns(1550 + span / 2)) + 1, 'every resonance in it, once: ' + msg);
    near(L.fsr, 1550 ** 2 / (4.2 * C), 0.15, msg);
    // T is what gets through, the couplers' loss in it
    near(L.list[0].T, Math.hypot(...PIC.api.response('G1', 1, 'G2', 1, [at[0]])[0]) ** 2, 1e-9, 'T');
  }
});
test('a coupler’s band alone has no line, and two rings’ lines are given no one spacing', async () => {
  await openBench(PJ({ elements: [gc('G1', -30, { angle: 180 }), gc('G2', 30)], fibres: [wg(['G1', 0], ['G2', 0])] }));
  assert.equal(PIC.api.lines('G1', 1, 'G2', 1, 1530, 1570, 1201).list.length, 0);
  await openBench(PJ({ elements: [gc('G1', -30, { angle: 180 }), { type: 'pic', kind: 'ring', id: 'R', name: 'R', x: -10, y: 0, radius: 10 }, { type: 'pic', kind: 'ring', id: 'Q', name: 'Q', x: 10, y: 0, radius: 13 }, gc('G2', 30)],
    fibres: [wg(['G1', 0], ['R', 0]), wg(['R', 1], ['Q', 0]), wg(['Q', 1], ['G2', 0])] }));
  const L = PIC.api.lines('G1', 1, 'G2', 1, 1535, 1565, 2401);
  assert.ok(L.dips && L.list.length > 5); assert.equal(L.fsr, null);
});

const METRICS = await import('../../src/ui/optimise.js');
test('a fibre photodetector and an on-chip photodiode are measured and exported as their panels read them', async () => {
  const chipPd = ringBench({}); chipPd.elements[4] = { type: 'pic', kind: 'pd', id: 'D', name: 'PD', x: 60, y: 0 }; chipPd.elements.splice(3, 1);
  chipPd.fibres = [chipPd.fibres[0], chipPd.fibres[1], wg(['R', 1], ['D', 0])];
  for (const B0 of [ringBench(), ringBench({}, { balanced: true }), ringBench({}, { diode: true }), chipPd]) {
    const B = await openBench(B0); B.trace();
    const el = ST.project.elements.find(e => e.name === 'PD'), r = netPdReading(el);
    assert.ok(r.mw > 0.05, 'light on it');
    if (el.type === 'pic') near(r.mA, r.mw * el.resp, 1e-12); if (!el.diode) near(r.V, r.mA * 1e-3 * el.gain, 1e-12);
    assert.deepEqual(METRICS.measurable().map(e => e.name), ['PD']);
    const of = k => METRICS.metricRaw(el, k);
    assert.deepEqual([of('nmw'), of('nma'), of('nvolt')], [r.mw, r.mA, r.V]);
    const T = B.data(['readouts']).find(i => i.name === 'readouts'), c = n => T.cols.find(q => q.name === n).values, at = what => { const i = c('reading').indexOf(what); return i < 0 ? null : c('value')[i]; };
    assert.equal(at('Power'), r.mw); assert.equal(at('Photocurrent'), r.mA); assert.equal(at('Output'), r.V);
  }
});
test('a share far under anything measured is not written out (US-196)', async () => {
  const { pctThrough, pctTxt } = await import('../../src/ui/optimise.js');
  assert.equal(pctThrough(3.971e-49), 'under 1e-10%'); assert.equal(pctThrough(0), '0.000%'); assert.equal(pctThrough(1e-6), '0.000001000%'); assert.equal(pctThrough(99.5), '99.50%');
  assert.equal(pctTxt(3.749e-31), '0%'); assert.equal(pctTxt(0.001234), '0.001234%');
});
