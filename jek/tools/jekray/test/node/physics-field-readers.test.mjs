/* A fibre tip, a receiving horn and a spectrometer read from the diffracted field: the field propagated to the face,
   overlapped with the tip's or horn's mode or taken over the slit. A clean beam reads as the Gaussian beams read it and
   as the closed forms give; a hard aperture before the face costs what the direct integral says. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';

const wf = (() => { const a = 2.2, V = 2 * Math.PI * a * 0.12 / 1.55; return 1e-3 * a * (0.65 + 1.619 * V ** -1.5 + 2.879 * V ** -6); })();
const wc = 1550e-6 * 11 / (Math.PI * wf);                   // the collimator's own beam, mm
const light = m => ({ rays: false, envelope: m === 'gauss', field: m === 'field' });
const src = (w0, o = {}) => Object.assign({ type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, wavelength: 1550, gauss: true, w0, z0: 100, rays: 1, width: 2 * w0, power: 1 }, o);
async function read(model, elements, id, fn) {
  await openBench({ format: 'jekray', version: 1, light: light(model), elements });
  const E = await engine();
  E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
  const el = E.ST.project.elements.find(e => e.id === id);
  assert.equal(E.FF.notRead(el), '', model + ': read');
  return fn(E, el);
}
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, what + ': ' + a + ' against ' + b);

test('a collimator in the diffracted field: matched, mismatched, offset and tilted as the Gaussian overlap gives', async () => {
  const tip = { type: 'fibre', id: 'C', name: 'C', x: 0, y: 0, angle: 180, coll: 11, length: 6 };
  const eff = (m, w0, o) => read(m, [src(w0, o), tip], 'C', (E, el) => E.FF.fibreCoupling(el).eff);
  const th = 0.01 * Math.PI / 180;
  const cases = [[wc, {}, 1], [0.3, {}, (2 * 0.3 * wc / (0.09 + wc * wc)) ** 2], [wc, { y: 0.3 }, Math.exp(-0.09 / (wc * wc))],
    [wc, { angle: 0.01 }, Math.exp(-((Math.PI * wc * th / 1550e-6) ** 2)) * Math.exp(-((100 * th / wc) ** 2))]];
  for (const [w0, o, want] of cases) {
    const F = await eff('field', w0, o), G = await eff('gauss', w0, o);
    near(F, want, 2e-3, 'field ' + JSON.stringify([w0, o]));
    near(F, G, 2e-3, 'field against beams ' + JSON.stringify([w0, o]));
  }
});

test('an iris before the tip: the field takes in the clipped Gaussian\u2019s overlap, and counts only the light through it as arriving', async () => {
  const a = 0.5, want = (1 - Math.exp(-2 * a * a / (wc * wc))) ** 2;
  const r = await read('field', [src(wc), { type: 'stop', id: 'I', name: 'I', x: -1, y: 0, angle: 0, aperture: 2 * a, outer: 25 },
    { type: 'fibre', id: 'C', name: 'C', x: 0, y: 0, angle: 180, coll: 11, length: 6 }], 'C', (E, el) => E.FF.fibreCoupling(el));
  near(r.mw, want, 0.01, 'into the fibre');
  near(r.inMw, 1 - Math.exp(-2 * a * a / (wc * wc)), 0.01, 'arriving');
});

test('a multimode tip from the field reads as the beams do for a clean beam', async () => {
  for (const [w0, core, na] of [[0.03, 50, 0.22], [0.005, 50, 0.1], [0.05, 200, 0.22]]) {
    const els = [src(w0), { type: 'fibre', id: 'C', name: 'C', x: 0, y: 0, angle: 180, mm: true, core, na, length: 6 }];
    const F = await read('field', els, 'C', (E, el) => E.FF.fibreCoupling(el).eff), G = await read('gauss', els, 'C', (E, el) => E.FF.fibreCoupling(el).eff);
    near(F, G, 0.005, 'multimode ' + [w0, core, na]);
  }
});

test('a receiving horn from the field: on axis, far and offset as the beams give it', async () => {
  const els = (d, dy) => [{ type: 'source', id: 'H', name: 'Horn', x: 0, y: 0, angle: 0, rays: 3, mmw: { kind: 'corrugated', ghz: 150, dbm: 0, a: 7.5, L: 60 } },
    { type: 'detector', id: 'R', name: 'Rx', x: d, y: dy, angle: 180, material: 'custom', resp: 0.5, gain: 1e4, mmw: { kind: 'corrugated', a: 7.5, L: 60, rx: 'direct', rv: 1000, nep: 10, vbw: 1 } }];
  for (const [d, dy] of [[50, 0], [200, 0], [200, 3]]) {
    const F = await read('field', els(d, dy), 'R', (E, el) => E.FF.rfCoupling(el).eff), G = await read('gauss', els(d, dy), 'R', (E, el) => E.FF.rfCoupling(el).eff);
    near(F, G, 0.01 * G + 1e-4, 'horn ' + [d, dy]);
  }
});

test('a spectrometer takes a laser\u2019s field over its slit: the erf of a waist on it, the line where it was', async () => {
  const erf = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); return Math.sign(x) * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); };
  for (const slit of [25, 10, 5]) {
    const els = [src(0.02, { wavelength: 632.8 }), { type: 'spectrometer', id: 'P', name: 'P', x: 0, y: 0, angle: 180, slit }];
    const F = await read('field', els, 'P', (E, el) => E.SPEC.specReading(el)), G = await read('gauss', els, 'P', (E, el) => E.SPEC.specReading(el));
    near(F.mw, erf(Math.SQRT2 * slit / 2000 / 0.02), 2e-3, 'through a ' + slit + ' \u00b5m slit');
    near(F.peak, 632.8, 1e-3, 'peak'); near(F.fwhm, G.fwhm, 1e-3, 'width');
  }
});

test('rays still refuse a tip and a horn, saying which models read them', async () => {
  await openBench({ format: 'jekray', version: 1, light: { rays: true, envelope: false, field: false }, elements: [src(wc), { type: 'fibre', id: 'C', name: 'C', x: 0, y: 0, angle: 180, coll: 11, length: 6 }] });
  const E = await engine();
  E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
  assert.match(E.FF.notRead(E.ST.project.elements.find(e => e.id === 'C')), /Gaussian beams or the diffracted field/);
});
