/* A CCD sensor on a bench against what the light must put on it: all of a beam's power on its pixels, a fill factor's
   share of it, a Gaussian beam's own width across the pixels, two beams' fringes at the pitch their angle sets, each
   wavelength read by its own quantum efficiency, a ray's power in the pixel it lands on, and a line sensor's one row. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
const E = await engine();
const { ccdRead, ccdBands, ccdSensorOf } = await import('../../src/engines/ccd.js');
const { diffraction, popScreenCache } = await import('../../src/engines/pd-cavity.js');
const { ccdPhotons, ccdCurve } = await import('../../src/core/ccd.js');
const { SPEC_SENSORS } = await import('../../src/parts/spectrometer.js');

// the light model the benches are read in: the diffracted field, or with Gaussian beams when physics-ccd-gauss runs this file
const MODE = globalThis.JEK_CCD_MODE || 'field';
const bench = elements => ({ format: 'jekray', version: 1, light: { rays: false, envelope: MODE === 'gauss', field: MODE === 'field' }, name: 'ccd', maxBounces: 40, minPower: 1e-6, ghosts: false, elements });
const laser = o => Object.assign({ type: 'source', name: 'Laser', x: -50, y: 0, angle: 0, wavelength: 633, width: 1, gauss: true, w0: 0.5, z0: 50, pol: 's', rays: 1, power: 2 }, o);
const ccd = o => Object.assign({ type: 'ccd', name: 'C', x: 50, y: 0, angle: 180, nx: 400, ny: 400, pitch: 10, exposure: 1e-6, noise: false }, o);
function run(elements) {
  E.EL.loadProject(bench(elements)); E.TRACE.setLastTraceKey(null); E.TRACE.traceScene(); popScreenCache.clear();
  return E.ST.project.elements.find(e => e.type === 'ccd');
}
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, what + ': ' + a + ' against ' + b);
const SI = SPEC_SENSORS.si.wl.map((w, i) => [w, SPEC_SENSORS.si.qe[i]]);

test('a beam that fits on the sensor puts all its power on the pixels; a fill factor keeps its share', () => {
  near(ccdRead(run([laser(), ccd()])).mW, 2, 2e-3, 'mW on the pixels');
  near(ccdRead(run([laser(), ccd({ fill: 25 })])).mW, 0.5, 5e-4, 'a quarter of each pixel sensitive');
  // a sensor smaller than the beam takes what lands on it: a strip 1 mm wide across a beam of radius 1 mm at its middle
  const w = 0.5 * Math.sqrt(1 + (100 / (Math.PI * 0.25 / 633e-6)) ** 2);
  const erf = x => { const t = 1 / (1 + 0.3275911 * x), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return y; };
  near(ccdRead(run([laser(), ccd({ nx: 20, ny: 400, pitch: 10 })])).mW, 2 * erf(Math.SQRT2 * 0.1 / w), 2e-3, 'the strip’s share');
});

test('the electrons are the photons in the light, at the sensor’s quantum efficiency for its wavelength', () => {
  const c = run([laser(), ccd({ exposure: 1e-3 })]), r = ccdRead(c);
  near(r.electrons / (r.mW * 1e-3 * 1e-6 * ccdPhotons(633) * ccdCurve(SI, 633)), 1, 1e-9, 'electrons over photons times QE');
  const f = ccdRead(run([laser(), ccd({ exposure: 1e-3, sensor: 'flat', qe: 40 })]));
  near(f.electrons / (f.mW * 1e-3 * 1e-6 * ccdPhotons(633) * 0.4), 1, 1e-9, 'a flat 40%');
});

test('a Gaussian beam’s width across the pixels is its own: the second moment of the mean frame is w/2 each way', () => {
  const c = run([laser(), ccd({ nx: 600, ny: 600, pitch: 8 })]), r = ccdRead(c), px = 0.008;
  const w = 0.5 * Math.sqrt(1 + (100 / (Math.PI * 0.25 / 633e-6)) ** 2);
  let s = 0, sx = 0, sy = 0, sxx = 0, syy = 0;
  for (let j = 0; j < r.ny; j++) for (let i = 0; i < r.nx; i++) { const m = r.mu[j * r.nx + i], x = (i + 0.5 - r.nx / 2) * px, y = (r.ny / 2 - j - 0.5) * px; s += m; sx += m * x; sy += m * y; sxx += m * x * x; syy += m * y * y; }
  near(sx / s, 0, 2e-3, 'centred along'); near(sy / s, 0, 2e-3, 'centred up');
  near(Math.sqrt(sxx / s - (sx / s) ** 2), w / 2, 0.02 * w, 'spread along'); near(Math.sqrt(syy / s - (sy / s) ** 2), w / 2, 0.02 * w, 'spread up');
  assert.deepEqual(r.peakAt.map(v => Math.abs(v - 299.5) <= 2), [true, true], 'brightest at the middle: ' + r.peakAt);
});

test('a beam off the bench plane lands on the rows above: row 0 is the top', () => {
  const c = run([laser({ z: 76 }), ccd({ z: 75 })]), r = ccdRead(c);
  near(r.peakAt[1], 200 - 100, 1.5, 'one millimetre up is a hundred rows towards row 0');
});

test('two beams of one laser crossing on the sensor: fringes at the wavelength over the angle between them', () => {
  // a splitter and a mirror bring two arms to the sensor 2 mrad apart
  const th = 2e-3, c = run([laser({ w0: 1, z0: 0, x: -100 }),
    { type: 'cube', name: 'BS', x: -60, y: 0, angle: 0, size: 10, kind: 'bs', R: 50 },
    { type: 'mirror', name: 'M1', x: -60, y: 40, angle: -90 + th / 2 * 180 / Math.PI, length: 20 },
    { type: 'mirror', name: 'M2', x: -20, y: 0, angle: 180, length: 20 },
    ccd({ x: -60, y: -40, angle: 90, nx: 512, ny: 64, pitch: 5 })]);
  if (MODE === 'field') { const D = diffraction(c); assert.ok(D && D.arrivals >= 2, 'both arms arrive: ' + (D && D.arrivals)); }
  const r = ccdRead(c), row = Array.from(r.mu.subarray(32 * r.nx, 33 * r.nx));
  // the fringe period from the row's strongest Fourier component (away from zero)
  let best = 0, at = 0;
  for (let k = 2; k < 200; k++) { let re = 0, im = 0; for (let i = 0; i < r.nx; i++) { re += row[i] * Math.cos(2 * Math.PI * k * i / r.nx); im += row[i] * Math.sin(2 * Math.PI * k * i / r.nx); } const m = re * re + im * im; if (m > best) { best = m; at = k; } }
  const period = r.nx * 0.005 / at, want = 633e-6 / Math.sin(th);
  near(period, want, 0.06 * want, 'fringe period, mm');
});

test('two lasers of two colours: each is read by its own quantum efficiency, and a colour mosaic sorts them', () => {
  const els = [laser({ power: 1 }), laser({ name: 'Green', wavelength: 532, power: 3, y: 0.3 }), ccd({ exposure: 1e-3 })];
  const c = run(els), B = ccdBands(c, diffraction(c));
  const P = Object.fromEntries(B.map(b => [b.nm, b.W.reduce((s, v) => s + v, 0) * 1e3]));
  near(P[633], 1, 2e-3, 'the red laser’s mW'); near(P[532], 3, 6e-3, 'the green laser’s mW');
  const r = ccdRead(c), want = 1e-6 * (P[633] * 1e-3 * ccdPhotons(633) * ccdCurve(SI, 633) + P[532] * 1e-3 * ccdPhotons(532) * ccdCurve(SI, 532));
  near(r.electrons / want, 1, 1e-9, 'electrons, the two added');
  // behind a mosaic the green pixels hold most of the green laser's light and little of the red's
  const m = run([laser({ wavelength: 532 }), ccd({ exposure: 1e-3, bayer: 'RGGB' })]), q = ccdRead(m), i = q.peakAt[0] & ~1, j = q.peakAt[1] & ~1;
  const at = (a, b) => q.mu[(j + b) * q.nx + i + a];
  assert.ok(at(1, 0) > 3 * at(0, 0) && at(0, 1) > 3 * at(1, 1), 'green pixels lit, red and blue dim: ' + [at(0, 0), at(1, 0), at(0, 1), at(1, 1)].map(v => v.toPrecision(3)));
  const S = ccdSensorOf(m);
  near(ccdCurve(S.qeRGB[1], 540), ccdCurve(SI, 540) * 0.9, 1e-9, 'a filter at its centre: its peak transmission over the sensor’s own curve');
});

test('a lamp has no field on the sensor: its rays arrive one by one, each with its share of the lamp’s power in the pixel it lands on', () => {
  // 501 rays all round: 1.254 mm apart on a sensor 100 mm away, so three land on its 4 mm
  const c = run([{ type: 'source', name: 'Lamp', x: -50, y: 0, angle: 0, lamp: true, wavelength: 633, rays: 501, power: 1 }, ccd({ nx: 400, ny: 1, pitch: 10, line: true, pixH: 200 })]), r = ccdRead(c);
  assert.equal(diffraction(c), null, 'no field');
  near(r.mW, 3 / 501, 1e-12, 'three rays of 501');
  const lit = []; r.mu.forEach((v, i) => { if (v > 0) lit.push(i); });
  const step = 100 * Math.tan(2 * Math.PI / 501) / 0.01;
  assert.deepEqual(lit, [Math.floor(200 - step), 200, Math.floor(200 + step)], 'the pixels lit: ' + lit);
});

test('a beam drawn as rays is still read as its field, once: a top-hat beam’s power, not its rays’ on top', { skip: MODE !== 'field' && 'a top-hat beam has a field only in the diffracted field' }, () => {
  const c = run([{ type: 'source', name: 'Fan', x: -50, y: 0, angle: 0, wavelength: 633, width: 2, rays: 5, power: 1 }, ccd({ nx: 400, ny: 400, pitch: 10 })]), r = ccdRead(c);
  near(r.mW, 1, 0.01, 'mW on the pixels');
  let lit = 0; r.mu.forEach(v => { if (v > 0.01 * r.peak) lit++; });
  assert.ok(lit > 20000, 'the pixels across the beam are lit, not five: ' + lit);
});

test('a line sensor is one row of tall pixels, its width its pixels’ own; a changed pixel count moves its face', () => {
  const c = run([laser(), ccd({ line: true, nx: 2048, pitch: 14, pixH: 200 })]);
  assert.equal(ccdRead(c).ny, 1); near(c.length, 2048 * 0.014, 1e-12, 'width');
  E.PRM.setParam(c, 'nx', 1000); near(c.length, 14, 1e-12, 'width after');
  E.PRM.setParam(c, 'nx', 1e9); assert.equal(c.nx, 8192, 'held to what a sensor may have');
  // a tall pixel gathers the beam's height: about erf's share of a 0.2 mm strip through a beam of radius w
  const d = run([laser(), ccd({ line: true, nx: 2048, pitch: 14, pixH: 2000 })]);
  near(ccdRead(d).mW, 2, 4e-3, 'pixels 2 mm tall take the whole beam');
});
