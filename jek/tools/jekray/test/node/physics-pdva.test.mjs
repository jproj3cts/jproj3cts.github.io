/* A rectangular active area, and the PDVA-Si photodetector (core/pd-model.js, core/det-housing.js): what it reads against
   closed forms, its housing in the trace, its gains and its output into a load. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench } from '../../headless.mjs';
import { PDVA, pdvaGain, pdvaPlace } from '../../src/core/pd-model.js';
import { detBox, detHousingParts } from '../../src/core/det-housing.js';
import { PARTS } from '../../src/parts/registry.js';
const DETECTOR = PARTS.detector;

const erf = x => { const n = 4000, h = x / n; let s = 0; for (let i = 0; i < n; i++) s += Math.exp(-(((i + 0.5) * h) ** 2)); return 2 / Math.sqrt(Math.PI) * s * h; };
// the share of a Gaussian beam (1/e² radius w, its middle off by y) between -a and a
const share = (w, y, a) => (erf(Math.SQRT2 * (a - y) / w) + erf(Math.SQRT2 * (a + y) / w)) / 2;
const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol * Math.abs(want), what + ': ' + got + ' for ' + want);
const src = o => ({ type: 'source', id: 'S', name: 'Laser', x: -60, y: 0, z: 75, angle: 0, wavelength: 660, power: 1, gauss: true, w0: 2, z0: 0, width: 4, ...o });
const bench = (light, ...E) => ({ format: 'jekray', version: 1, light: { rays: light === 'rays', envelope: light === 'gauss', field: light === 'field' }, elements: E });

for (const light of ['gauss', 'field']) test('a rectangle takes the light on it, across and up on their own (' + light + ')', async () => {
  const w = 2 * Math.hypot(1, 60 * 660e-6 / (Math.PI * 4));
  for (const [dy, dz, W, H] of [[0, 0, 2.4, 2.8], [0.7, 0, 2.4, 2.8], [0.4, -0.9, 3, 1]]) {
    const B = await openBench(bench(light, src({ y: dy, z: 75 + dz }), { type: 'detector', id: 'D', name: 'D', diode: true, x: 0, y: 0, angle: 180, length: W, areaH: H }));
    near(B.detector('D').mw, share(w, dy, W / 2) * share(w, dz, H / 2), light === 'field' ? 2e-3 : 2e-4, [dy, dz, W, H].join());
  }
  // turned 60 degrees to the light: its width is met foreshortened, its height is not
  const T = await openBench(bench(light, src({}), { type: 'detector', id: 'D', name: 'D', diode: true, x: 0, y: 0, angle: 120, length: 2.4, areaH: 2.8 }));
  near(T.detector('D').mw, share(w, 0, 0.6) * share(w, 0, 1.4), light === 'field' ? 2e-3 : 2e-4, 'turned');
});
test('a beam whose middle misses the diode is read once: what of it lands (round too)', async () => {
  // the share of a w = 2 mm beam on a disc of radius 0.5 mm whose middle is 0.9 mm off, added up over it
  let want = 0; const n = 400; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const u = (i + 0.5) / n - 0.5, v = (j + 0.5) / n - 0.5; if (u * u + v * v <= 0.25) want += 2 / (4 * Math.PI) * Math.exp(-((u - 0.9) ** 2 + v * v) / 2) / n / n; }
  for (const light of ['gauss', 'field']) for (const [y, z] of [[0.9, 75], [0, 75.9]]) {
    const B = await openBench(bench(light, src({ y, z }), { type: 'detector', id: 'D', name: 'D', diode: true, x: 0, y: 0, angle: 180, length: 1 }));
    near(B.detector('D').mw, want, light === 'field' ? 4e-3 : 5e-4, light + ' ' + y);
  }
});
test('rays off a rectangle, above or beside it, are not read', async () => {
  const at = async (dy, dz) => (await openBench(bench('rays', src({ y: dy, z: 75 + dz, width: 0.2, rays: 5 }), { type: 'detector', id: 'D', name: 'D', diode: true, x: 0, y: 0, angle: 180, length: 4, areaH: 1 }))).detector('D').mw;
  assert.ok(await at(1.5, 0) > 0.9); assert.ok(!(await at(0, 0.8) > 0)); assert.ok(!(await at(2.4, 0) > 0));
});
const pdva = o => ({ type: 'detector', id: 'D', name: 'D', model: 'pdva-si', x: 0, y: 0, angle: 180, ...o });
test('a new photodetector is a PDVA-Si; a file\u2019s with no model stays general', async () => {
  const m = DETECTOR.make(0, 0, 'detector'); assert.equal(m.model, 'pdva-si');
  const N = DETECTOR.norm(m, {}); assert.deepEqual([N.length, N.areaH, N.gain, N.vmax, N.material], [2.4, 2.8, 4750, 3.3, 's1223']);
  const K = DETECTOR.norm({ ...m, up: 'knob', gain: 1e5 }, {}); assert.deepEqual([K.length, K.areaH, K.gain], [2.8, 2.4, 150000]);
  const old = DETECTOR.norm({ type: 'detector' }, {}); assert.deepEqual([old.model, old.length, old.areaH, old.gain, old.vmax, old.material], [undefined, 3.6, undefined, 1e4, 10, 'si']);
  assert.equal(DETECTOR.norm({ ...m, diode: true }, {}).model, undefined);
  assert.equal(PDVA.gains.length, 8); assert.equal(pdvaGain(1), 1500); assert.equal(pdvaGain(1e9), 4.75e6);
});
test('its volts: the light, the S1223\u2019s response and the knob; half into 50 ohms; no more than 3.3 V', async () => {
  const V = async o => (await openBench(bench('gauss', src({ w0: 0.3, width: 0.6 }), pdva(o)))).detector('D');
  const r = await V({ gain: 1500 }); assert.ok(r.mw > 0.999, 'all of it lands: ' + r.mw);
  near(r.V, r.mw * 1e-3 * 0.45 * 1500, 1e-6, 'at 0 dB');
  near((await V({ gain: 4750 })).V, r.mw * 1e-3 * 0.45 * 4750, 1e-6, 'at 10 dB');
  near((await V({ gain: 4750, load: 50 })).V, r.V * 4750 / 1500 / 2, 1e-6, 'into 50 ohms');
  assert.equal((await V({ gain: 150000 })).V, 3.3); assert.equal((await V({ gain: 150000, load: 50 })).V, 1.65);
});
for (const up of [undefined, 'knob']) test('its housing stops what misses the window, and stands ' + (up ? 'knob' : 'connectors') + ' up', async () => {
  const B = detBox({ type: 'detector', model: 'pdva-si', up });
  assert.deepEqual([B.x1 - B.x0, B.y1 - B.y0, B.z1 - B.z0].map(v => +v.toFixed(2)), up ? [20.6, 52.77, 35] : [20.6, 35, 52.77]);
  const go = async (dy, dz) => { const b = await openBench(bench('rays', src({ y: dy, z: 75 + dz, width: 0.1, rays: 3 }), pdva({ up }), { type: 'screen', id: 'C', name: 'C', x: 60, y: 0, angle: 180, length: 200 })); return [b.detector('D').mw > 0, ((b.screen('C') || {}).count || 0) > 0]; };
  assert.deepEqual(await go(0, 0), [true, false], 'the chip');
  assert.deepEqual(await go(0, 2), [false, false], 'inside the window, off the chip');
  assert.deepEqual(await go(5, 0), [false, false], 'the front');
  assert.deepEqual(await go(-(B.y0 + 1), 0), [false, false], 'its body, to its side');   // (the bench turned: it faces -x)
  assert.deepEqual(await go(-(B.y0 - 1), 0), [false, true], 'by its side');
  assert.deepEqual(await go(0, B.z1 - 1), [false, false], 'its body, high up');
  assert.deepEqual(await go(0, B.z1 + 1), [false, true], 'over it');
  assert.deepEqual(await go(0, B.z0 - 1), [false, true], 'under it');
});
test('no light reaches the chip from the side, between the front ring and the body', async () => {
  const b = await openBench(bench('rays', src({ x: 0.4, y: -60, angle: 90, width: 0.1, rays: 3 }), pdva({}), { type: 'screen', id: 'C', name: 'C', x: 0, y: 60, angle: -90, length: 100 }));
  assert.ok(!(b.detector('D').mw > 0)); assert.ok(!((b.screen('C') || {}).count > 0), 'the ring\u2019s rim stops it');
});
test('the plates round a housing lie where its box is, its top and bottom too', () => {
  for (const el of [{ type: 'detector', length: 3.6 }, { type: 'detector', model: 'pdva-si', length: 2.4, areaH: 2.8 }, { type: 'detector', model: 'pdva-si', up: 'knob', length: 2.8, areaH: 2.4 }]) {
    const B = detBox(el), flat = detHousingParts({ elements: [{ ...el, id: 'D', x: 0, y: 0, z: 0, angle: 0 }] }).filter(p => p.tip === 90 && p.wall.len > 30);
    assert.equal(flat.length, 2);
    // (a plate lying flat: its length across the detector, its height along it)
    for (const p of flat) { const deep = el.model ? PDVA.face - PDVA.back : B.x1 - B.x0; near(p.wall.len, B.y1 - B.y0, 1e-9, 'across'); near(p.outer, deep, 1e-9, 'deep'); }
  }
});
test('its frames turn without a mirror image: the knob and the connectors where the housing has them', () => {
  assert.deepEqual(pdvaPlace({}, 9.7, 0, 3), [0, 0, 0]); assert.deepEqual(pdvaPlace({ up: 'knob' }, 9.7, 0, 3), [0, 0, 0]);
  assert.ok(pdvaPlace({}, -27.57, 0, 0)[2] > 37); assert.ok(pdvaPlace({ up: 'knob' }, 9.7, 18, 0)[2] > 17);
});
