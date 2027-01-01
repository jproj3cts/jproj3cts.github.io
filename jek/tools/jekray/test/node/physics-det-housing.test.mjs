/* An amplified Photodetector's housing (core/det-housing.js) as the trace meets it: light on the diode is read, light
   that misses its bore stops on the housing's front, and a bare Photodiode (no housing) lets it by. (The field through the
   bore, which stands above the plate's middle, is read by the PDH example's photodiode in demos.test.mjs.) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine, openBench } from '../../headless.mjs';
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

/* What of the light arriving misses the chip, against the closed form: a Gaussian beam's power past a rectangle's sides, or past a
   disc's rim */
const erf = x => { let s = 0; const n = 2000, h = x / n; for (let i = 0; i < n; i++) s += Math.exp(-(((i + 0.5) * h) ** 2)); return 2 / Math.sqrt(Math.PI) * s * h; };
const laser = (o = {}) => ({ id: 'S', type: 'source', name: 'S', x: -100, y: 0, angle: 0, wavelength: 633, power: 1, w0: 2, gauss: true, ...o });
const pd = o => ({ id: 'D', type: 'detector', name: 'D', x: 0, y: 0, angle: 180, ...o });
async function missed(elements, light) {
  const { chipMissed } = await import('../../src/engines/fibre-face.js'), E = await engine(), B = await openBench({ format: 'jekray', version: 1, ghosts: false, elements });
  E.EL.setLightMode(light);
  B.trace();
  const q = chipMissed(E.ST.project.elements.find(e => e.id === 'D'));
  E.EL.setLightMode('gauss');
  return q;
}

test('the share of the light arriving that misses the chip is a Gaussian beam\u2019s past its edges', async () => {
  const chip = 1 - erf(Math.SQRT2 * 1.2 / 2) * erf(Math.SQRT2 * 1.4 / 2), disc = Math.exp(-2 * 1.8 ** 2 / 4);
  for (const light of ['gauss', 'field']) {
    const near = async (els, want) => { const q = await missed(els, light); assert.ok(Math.abs(q - want) < 3e-3, light + ': ' + q + ', not ' + want); };
    await near([laser(), pd({ model: 'pdva-si' })], chip);
    await near([laser(), pd({ length: 3.6 })], disc);
    await near([laser(), pd({ length: 3.6, diode: true })], disc);            // (a bare photodiode: what goes by it)
    await near([laser({ w0: 0.3 }), pd({ model: 'pdva-si' })], 0);
    await near([laser(), laser({ id: 'S2', y: 15 }), pd({ model: 'pdva-si' })], (1 + chip) / 2);   // (a second beam, onto the housing)
    await near([laser({ w0: 0.3, y: 15 }), pd({ model: 'pdva-si' })], 1);
  }
  assert.equal(await missed([pd({ model: 'pdva-si' })], 'gauss'), null, 'no light, no share');
});

test('a dark fringe on the chip is not light that misses it', async () => {
  const bs = (id, x, y) => ({ id, type: 'cube', name: id, x, y, angle: 0, size: 25, mode: 'npbs', reflect: 50 }), m = (id, x, y, angle) => ({ id, type: 'mirror', name: id, x, y, angle, length: 25 });
  const got = [];
  for (const e of [0, 633e-6 / 4 / Math.SQRT2, 633e-6 / 2 / Math.SQRT2])
    got.push(await missed([laser({ x: -60 }), bs('A', 0, 0), m('m1', 60, 0, 135), m('m2', e, 60 - e, -45), bs('C', 60, 60), pd({ x: 100, y: 60, model: 'pdva-si' })], 'gauss'));
  assert.ok(got.every(q => Math.abs(q - got[0]) < 1e-3 && q > 0.3 && q < 0.4), got.join(', '));
});

test('light by way of a cavity has no such share: its power is not the sum of the passes traced', async () => {
  const m = (id, x) => ({ id, type: 'mirror', name: id, x, y: 0, angle: 180, length: 25, reflect: 90 });
  assert.equal(await missed([laser({ w0: 1 }), m('P', -50), m('Q', -20), pd({ model: 'pdva-si' })], 'gauss'), null);
});
