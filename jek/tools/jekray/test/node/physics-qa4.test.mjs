// Figures the fourth QA campaign's visits found wrong, each against its closed form
import test from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';

const E = { ...await engine(), STATS: await import('../../src/engines/screen-stats.js'), ELEC: await import('../../src/engines/elec.js'), ST: await import('../../src/state/project.js') };
const open = async (els, more = {}) => { const B = await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, elements: els, ...more }); B.trace(); return B; };
const las = o => ({ id: 'L', type: 'source', name: 'L', x: -60, y: 0, angle: 0, wavelength: 633, power: 1, gauss: true, w0: 2, width: 4, pol: 's', ...o });
const part = (kind, o) => ({ ...E.EL.makeElement(kind, 0, 0), ...o });
const on = id => E.FF.detectorReading(E.EL.getEl(id));

test('a wide Gaussian beam keeps its power through a microlens array: the lenslets’ curves average out both ways', async () => {
  await open([las()]);
  for (const x of [20, 100, 300]) {
    const pd = { id: 'D', type: 'detector', name: 'D', x, y: 0, angle: 180, length: 2, shape: 'round' };
    await open([las(), pd]); const bare = on('D').mw;
    await open([las(), part('mla', { id: 'M', x: 0, y: 0 }), pd]); const got = on('D').mw;
    assert.ok(Math.abs(got / bare - 1) < 0.05, x + ' mm: ' + got + ' against ' + bare);
  }
});
test('a screen behind an array in Gaussian beams says the spots are not in its figures, and calls nothing aberration', async () => {
  const { partHeadline } = await import('../../src/ui/optimise.js');
  await open([las(), part('mla', { id: 'M', name: 'Array', x: 0, y: 0 }), { id: 'T', type: 'screen', name: 'T', x: 15, y: 0, angle: 180, length: 25 }]);
  const s = partHeadline(E.EL.getEl('T')); assert.match(s, /without the spots of Array/); assert.doesNotMatch(s, /aberration/);
});
test('an array’s working f/number is a lenslet’s, its focal length over its pitch', async () => {
  await open([las()]);
  const M = part('mla', { id: 'M', x: 0, y: 0 }), p = M.lenslets.pitch;
  for (const y of [0, 0.07]) {
    await open([las(), { ...M, y }]);
    const S = E.TRACE.lastTrace.systems[E.ST.project.tab];
    assert.ok(Math.abs(S.fnum / (S.efl / p) - 1) < 1e-3, S.fnum + ' against ' + S.efl / p);
  }
});
test('a screen’s beam figures are the strongest beam’s, not a ghost’s that is traced to it first', async () => {
  const w = {};
  for (const ghosts of [false, true]) {
    await open([las({ w0: 0.5, width: 1, pol: 's' }), part('sampler', { id: 'S', x: 0, y: 0 }), { id: 'T', type: 'screen', name: 'T', x: 0, y: 50, angle: -90, length: 25 }], { ghosts });
    const B = E.STATS.screenStats(E.EL.getEl('T')).beam;
    w[ghosts] = B.w; assert.equal(!!B.strongest, ghosts);
  }
  assert.ok(Math.abs(w.true / w.false - 1) < 1e-9, JSON.stringify(w));
});
test('behind crossed polarisers there is no light, not the rounding of the sums', async () => {
  const pol = (id, x, axis) => ({ id, type: 'polariser', name: id, x, y: 0, angle: 0, length: 25, axis });
  await open([las({ w0: 0.4, width: 0.8, pol: 'linear', polAngle: 37 }), pol('A', -40, 0), pol('B', -20, 90), { id: 'D', type: 'detector', name: 'D', x: 40, y: 0, angle: 180, length: 20 }]);
  assert.equal(on('D').mw, 0); assert.equal(on('D').V, 0);
});
test('a servo’s error is the light’s own distance from its setpoint on the bench', async () => {
  const pol = (id, x, axis) => ({ id, type: 'polariser', name: id, x, y: 0, angle: 0, length: 25, axis });
  for (const sp of [0.67687, 1.5]) {
    await open([las({ x: -100, w0: 0.4, width: 0.8, pol: 'p' }), pol('A', -70, 0), { id: 'W', type: 'waveplate', name: 'W', x: -30, y: 0, angle: 0, length: 25, retard: 0.25, axis: 45, driven: true, retK: 0.1 }, pol('B', 0, 90),
      { id: 'D', type: 'detector', name: 'D', x: 60, y: 0, angle: 180, model: 'pdva-si' },
      { id: 'V', type: 'elec', kind: 'servo', name: 'V', x: 0, y: 80, angle: 0, sign: -1, sp, kp: 1, ki: 1e4, ilim: 10, voff: 0, bw: 1e6, tsim: 0.01, lock: 'on', vmin: -10, vmax: 10 }],
    { fibres: [{ a: ['D', 0], b: ['V', 0] }, { a: ['V', 2], b: ['W', 0] }] });
    E.ELEC.solve();
    const V = E.ELEC.loopReading(E.EL.getEl('D')).V;
    assert.ok(Math.abs(V - sp) < 1e-5 * sp, sp + ': ' + (V - sp));
  }
});

test('a laser that has spread on its way to a lens: the working f/number is its own cone past the lens, not its waist over the focal length', async () => {
  const lens = { type: 'lens', id: 'G', name: 'G', x: 0, y: 0, angle: 0, gaps: [4], diameter: 25.4, surfaces: [{ R: 206 }, { R: -206 }], materials: [{ glass: 'N-BK7' }] };
  const at = async w0 => { await open([las({ x: -400, w0, z0: 0, width: 2 * w0 }), lens]); return Object.values(E.TRACE.lastTrace.systems)[0]; };
  // imaged one to one by twice the focal length each way: the cone comes in as it went out, lambda / (pi w0)
  const S = await at(0.01), NA = 633e-6 / (Math.PI * 0.01);
  assert.ok(Math.abs(S.na / NA - 1) < 0.03, S.na + ' against ' + NA); assert.ok(S.fan);
  // a smaller waist overfills the lens, which then sets it: its half width over the image distance
  const F = await at(0.005); assert.ok(Math.abs(F.na / (12.7 / 402) - 1) < 0.02, 'filled: ' + F.na);
  // a wide beam is as it was: its width over the focal length
  const W = await at(2); assert.ok(Math.abs(W.fnum / (W.efl / 4) - 1) < 1e-9);
});
test('a waveplate’s phase delay with its signal is what it rests at and the volts times its change per volt', async () => {
  await open([las(), { id: 'W', type: 'waveplate', name: 'W', x: 0, y: 0, angle: 0, retard: 0.25, driven: true, retK: 0.1 }, { id: 'V', type: 'elec', kind: 'dc', name: 'V', x: 0, y: -80, angle: 0, v: 2.5 }],
    { fibres: [{ a: ['V', 0], b: ['W', 0], wire: true }] });
  const n = E.EL.getEl('W'); E.ELEC.solve();
  assert.ok(Math.abs(E.ELEC.ELEC.retardNow(n) - 0.5) < 1e-9, String(E.ELEC.ELEC.retardNow(n))); assert.equal(n.retard, 0.25);
});
test('a design’s fields side by side are not said to overlap; two lasers in one place are', async () => {
  const V = await import('../../src/ui/overlaps.js');
  const s = (id, y, o) => ({ id, type: 'source', name: id, x: -60, y, angle: 0, wavelength: 588, width: 10, rays: 9, power: 1, ...o });
  await open([s('A', 0, {}), s('B', 1, { angle: 5 })]); assert.equal(V.overlapping().length, 0);
  await open([s('A', 0, { gauss: true, w0: 2 }), s('B', 1, { gauss: true, w0: 2 })]); assert.equal(V.overlapping().length, 1);
});

test('light that has gone past one small lens goes past the next one it misses too, and no more than all of it is said to land there', async () => {
  // a beam of 4 mm on two discs of 10 mm one behind the other, off its axis: above them, only what neither meets
  const L = (id, x, y) => ({ id, type: 'lens', name: id, x, y, angle: 0, diameter: 10, surfaces: [{ R: 100 }, { R: null }], gaps: [2], materials: [{ glass: 'custom', n: 1.5 }], coat: { mode: 'custom', R: 0 } });
  for (const y of [-3, -4]) {
    // by hand: the share of the beam between the discs' top edge and a strip 0.05 to 5.95 mm above it, over the strip's width; the disc's shadow leaves its corners
    const inStrip = far => { let s = 0; for (let v = -16; v < 16; v += 0.02) for (let w = -16; w < 16; w += 0.02) if (Math.abs(v - (y + 8)) < 2.95 && (far ? true : Math.abs(w) < 2.95)) s += Math.exp(-2 * (v * v + w * w) / 16) * 4e-4; return s * 2 / (Math.PI * 16); };
    await open([las({ w0: 4, width: 12 }), L('A', 0, y), L('B', 20, y), { id: 'T', type: 'screen', name: 'T', x: 60, y: y + 8, angle: 180, length: 5.9 }]);
    const got = E.STATS.screenStats(E.EL.getEl('T')).power, lo = inStrip(false), hi = inStrip(true);
    assert.ok(got > 0.95 * lo && got < 1.05 * hi, 'lenses at ' + y + ': ' + got + ' between ' + lo + ' and ' + hi);
    assert.ok(Object.values(E.TRACE.lastTrace.caught || {}).every(v => v <= 1));
  }
});
