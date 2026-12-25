/* A setting swept past what its part can be: the sweep's From and To come to its limit (US-173), and a scan's step where the
   part cannot be reads nothing and says why, a lens's faces crossed (US-174) among them. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();                                       // first: the page's stand-ins, then the modules in order
const SW = await import('../../src/ui/sweeps.js'), O = await import('../../src/ui/optimise.js');
const MASK = await import('../../src/core/mask.js');
const { elementSurfaces } = await import('../../src/core/stl.js');

const lens = o => ({ type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }], ...o });
const source = { type: 'source', id: 's1', name: 'S', x: -100, y: 0, angle: 0, width: 10, wavelength: 633, rays: 21 };
const open = async L => { await openBench({ format: 'jekray', version: 1, light: { rays: true, envelope: false, field: false }, elements: [source, L, { type: 'screen', id: 'sc', name: 'T', x: 40, y: 0, angle: 180, length: 40 }] }); return id => E.ST.project.elements.find(e => e.id === id); };
const crossed = async L => { const el = (await open(L))('L'); return MASK.facesCross(el, elementSurfaces(el)); };

test('a value past a setting’s limit is told from one it takes, one it rounds and an angle it brings round', async () => {
  const el = await open(lens()), L = el('L'), S = el('s1'), was = JSON.stringify([L, S]);
  assert.equal(SW.sweepLimit(L, 'gaps.0', -5), 0);
  assert.equal(SW.sweepLimit(L, 'gaps.0', 0), null);
  assert.equal(SW.sweepLimit(L, 'gaps.0', 5.4), null);
  assert.equal(SW.sweepLimit(L, 'diameter', -1), 0.1);
  assert.equal(SW.sweepLimit(S, 'wavelength', 20), 100);
  assert.equal(SW.sweepLimit(S, 'rays', 900), 501);
  assert.equal(SW.sweepLimit(S, 'rays', 12.4), null, 'rounded');
  assert.equal(SW.sweepLimit(S, 'polAngle', -30), null, 'brought round');
  for (const [p, v] of [['x', -500], ['angle', -400], ['surfaces.0.R', -30], ['surfaces.0.R', 0]]) assert.equal(SW.sweepLimit(L, p, v), null, p);
  assert.equal(JSON.stringify([L, S]), was, 'the parts as they were');
});
test('a lens whose faces cross inside its diameter is told, by its edge’s thickness', async () => {
  const sag = 51.5 - Math.sqrt(51.5 ** 2 - 12.7 ** 2);
  for (const t of [0, 0.5, 2, 3.1]) { const x = await crossed(lens({ gaps: [t] })); assert.ok(x && x[0] === 0 && Math.abs(x[1] - (t - 2 * sag)) < 1e-9, t + ' mm: ' + x); }
  for (const t of [3.2, 3.6, 5]) assert.equal(await crossed(lens({ gaps: [t] })), null, t + ' mm');
  // a biconcave lens is thinnest in its middle; a meniscus and a flat of no thickness do not cross
  assert.equal(await crossed(lens({ surfaces: [{ R: -51.5 }, { R: 51.5 }], gaps: [0.1] })), null);
  assert.equal(await crossed(lens({ surfaces: [{ R: 51.5 }, { R: 51.5 }], gaps: [0] })), null);
  // the air between two elements, and a face in pieces (a spot set in a ring), are not glass that crosses
  assert.equal(await crossed(lens({ surfaces: [{ R: null }, { R: 51.5 }, { R: -51.5 }, { R: null }], gaps: [3, 0.5, 3], materials: [{ glass: 'N-BK7' }, { glass: 'AIR' }, { glass: 'N-BK7' }] })), null);
  assert.equal(await crossed(lens({ surfaces: [{ R: null, hole: 5 }, { R: -60, semi: 5 }, { R: null }], gaps: [0, 5], materials: [{ glass: 'N-BK7' }, { glass: 'N-BK7' }] })), null);
});
test('a scan reads nothing where the lens cannot be, and says why', async () => {
  const el = await open(lens()), L = el('L');
  L.sweeps = { 'gaps.0': { min: -5, max: 5.4, freq: 0.5, phase: 0, wave: 'sine' } };
  const pts = O.scanSweep(L, 'gaps.0', el('sc'), 'rms', 53);
  assert.equal(pts.length, 53);
  for (const q of pts) {
    const at = q.v.toFixed(2) + ' mm: ' + q.why;
    if (q.v < 0) { assert.equal(q.raw, null, at); assert.match(q.why, /limited to 0 or more/, at); }
    else if (q.v < 3.18) { assert.equal(q.raw, null, at); assert.match(q.why, /faces 1 and 2 of the lens cross/, at); }
    else { assert.ok(q.raw > 0, at); assert.equal(q.why, undefined, at); }
  }
  assert.equal(L.gaps[0], 3.6, 'put back');
});

test('powers said in one sentence share a unit, and the rounding left at a dark step is 0', () => {
  // (light through crossed polarisers: 1.3666e-26 nW was said beside 1000 µW)
  assert.deepEqual(O.metricTexts('mw', [1.3666e-32, 0.9999999999]), ['0 mW', '1 mW']);
  assert.deepEqual(O.metricTexts('mw', [0.0003, 0.5]), ['0.3 \u00b5W', '500 \u00b5W']);
  assert.deepEqual(O.metricTexts('mw', [null, 0.002]), ['n/a', '2 \u00b5W']);
  assert.deepEqual(O.metricTexts('psca', [2e-9, 40]), ['2e-09 nW', '40 nW'].map(t => t.replace('e-09', 'e-9')));
  assert.equal(O.metricText('mw', 0.9999999999), '1 mW');
});
