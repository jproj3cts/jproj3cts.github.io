/* An amplified Photodetector's housing (core/det-housing.js) as the trace meets it: light on the diode is read, light
   that misses its bore stops on the housing's front, and a bare Photodiode (no housing) lets it by. (The field through the
   bore, which stands above the plate's middle, is read by the PDH example's photodiode in demos.test.mjs.) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench } from '../../headless.mjs';
import { DET_HOUSING, detHousingParts } from '../../src/core/det-housing.js';

const bench = (dy, diode) => ({ format: 'jekray', version: 1, elements: [
  { type: 'source', id: 'S', name: 'Laser', x: -100, y: dy, angle: 0, wavelength: 633, power: 1, width: 0.5, divergence: 0, rays: 5 },
  { type: 'detector', id: 'D', name: 'Det', x: 0, y: 0, angle: 180, ...(diode ? { diode: true } : {}) },
  { type: 'screen', id: 'C', name: 'Behind', x: 60, y: 0, angle: 180, length: 100 }] });

test('light on the diode is read; light beside it stops on the housing, unless the diode is bare', async () => {
  const on = await openBench(bench(0, false));
  assert.ok(on.detector('Det').mw > 0.5, 'read');
  const off = await openBench(bench(18, false));
  assert.ok(!(off.detector('Det').mw > 1e-9), 'missed the diode');
  assert.equal((off.screen('Behind') || {}).count || 0, 0, 'stopped on the housing');
  const bare = await openBench(bench(18, true));
  assert.ok(((bare.screen('Behind') || {}).count || 0) > 0, 'a bare photodiode lets it by');
  // and past the housing's side, by it
  const by = await openBench(bench(DET_HOUSING.w / 2 + 5, false));
  assert.ok(((by.screen('Behind') || {}).count || 0) > 0, 'beside the housing');
});

test('the housing is seven plates round the diode, the front open at its bore', () => {
  const P = detHousingParts({ elements: [{ type: 'detector', id: 'D', name: 'D', x: 0, y: 0, angle: 0, length: 3.6 }, { type: 'detector', id: 'E', x: 0, y: 0, angle: 0, length: 3.6, diode: true }] });
  assert.equal(P.length, 7);
  assert.deepEqual(P[0].wall.holes, [[0, 0, DET_HOUSING.bore]]);
  assert.equal(P[0].z, 75);   // (centred on the bore)
  assert.ok(P.slice(1).every(p => !p.wall.holes.length));
});

test('through the bore: a housed detector reads as a bare one behind an iris of the bore', async () => {
  const pd = (v) => ({ format: 'jekray', version: 1, elements: [
    { type: 'source', id: 'S', name: 'Laser', x: -100, y: 0, angle: 0, wavelength: 633, power: 1, width: 1, divergence: 0, popModel: '2d' },
    ...(v === 'iris' ? [{ type: 'stop', id: 'I', name: 'I', x: -DET_HOUSING.front, y: 0, angle: 0, aperture: 2 * DET_HOUSING.bore, outer: 50 }] : []),
    { type: 'detector', id: 'D', name: 'Det', x: 0, y: 0, angle: 180, length: 3, ...(v !== 'housed' ? { diode: true } : {}) }] });
  const got = {};
  for (const v of ['housed', 'iris']) {
    const B = await openBench(pd(v));
    got[v] = B.detector('Det').mw;
  }
  assert.ok(got.housed > 0.5, 'read: ' + got.housed);
  assert.ok(Math.abs(got.housed - got.iris) < 1e-3 * got.iris, JSON.stringify(got));
});
