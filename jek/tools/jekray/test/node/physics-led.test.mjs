/* An LED: a flat square chip that glows evenly, its band carried as wavelengths. What the trace makes of it against the
   closed forms of a Lambertian face: the cosine to its sides, sin² through a cone, an image the chip's size times the
   magnification, a band spread by a grating as wide as its bandwidth says */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const STATE = await import('../../src/state/project.js');
const { loadProject, lampRaysOf, makeElement, normElement } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { detectorReading, notRead } = await import('../../src/engines/fibre-face.js');
const { specLines, specTrace } = await import('../../src/engines/spectrometer.js');
const { LED_LINES, ledLines } = await import('../../src/core/led-chip.js');

const byId = id => STATE.project.elements.find(e => e.id === id);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' ' + a + ' vs ' + b);
function run(elements, more) { loadProject({ format: 'jekray', version: 1, elements, fibres: [], ...more }); TRACE.setLastTraceKey(null); TRACE.traceScene(); return TRACE.lastTrace; }
const led = o => ({ type: 'source', lamp: true, lampShape: 'chip', id: 'L', name: 'LED', x: 0, y: 0, angle: 0, wavelength: 625, power: 10, rays: 1001, ...o });
const deg = Math.PI / 180;

test('its band: wavelengths whose shares of the power have the centre and the width set, drawn together as the Gaussian', () => {
  const L = ledLines({ wavelength: 625, bw: 20 }), P = L.reduce((t, l) => t + l.p, 0), sg = 20 / 2.3548;
  near(P, LED_LINES, 1e-9, 'their shares are 1 on average');
  near(L.reduce((t, l) => t + l.p * l.nm, 0) / P, 625, 1e-9, 'centre');
  const at = x => L.reduce((t, l) => { const s = l.w / 2.3548; return t + l.p / P * Math.exp(-((x - l.nm) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI)); }, 0);
  for (let d = -16; d <= 16; d += 1) near(at(625 + d), Math.exp(-d * d / (2 * sg * sg)) / (sg * Math.sqrt(2 * Math.PI)), 0.0006, 'at ' + d + ' nm');
});

test('all its light goes out in front, and dims as the cosine to its sides', () => {
  // small detectors round it at one distance, each facing it: cos(theta) A / (pi R²) of the power
  const R = 100, w = 24, at = t => ({ type: 'detector', id: 'D' + t, name: 'D' + t, x: R * Math.cos(t * deg), y: R * Math.sin(t * deg), angle: t + 180, length: w });
  for (const t of [0, 30, 60]) {
    run([led(), at(t)]);
    const r = w / 2, want = 10 * Math.cos(t * deg) * r * r / (R * R + r * r);
    near(detectorReading(byId('D' + t)).mw, want, 0.14 * want, t + '°');
  }
  run([led()]);
  const rays = lampRaysOf(byId('L'));
  assert.equal(rays.length, 1001);
  assert.ok(rays.every(q => Math.cos(q[3]) * Math.cos(q[4]) > 0), 'none behind it');
  near(rays.reduce((s, q) => s + Math.cos(q[3]) * Math.cos(q[4]), 0) / 1001, 2 / 3, 1e-3, 'the mean cosine of a Lambertian face');
  for (const k of [1, 2]) near(Math.max(...rays.map(q => Math.abs(q[k] - (k === 2 ? 75 : 0)))), 0.5, 0.01, 'from all over a 1 mm chip');
});

test('a detector close in front takes all of it: nothing lost or counted twice over its wavelengths, in any light model', () => {
  for (const light of ['rays', 'gauss', 'field']) {
    run([led({ lampCone: 60 }), { type: 'detector', id: 'D', name: 'D', x: 10, y: 0, angle: 180, length: 30 }], { light });
    near(detectorReading(byId('D')).mw, 10 * Math.sin(30 * deg) ** 2, 1e-6, light + ': sin² of the opening\u2019s half-angle');
  }
  assert.equal(TRACE.lastTrace.emitted, 1001 * LED_LINES);
});

test('a lens images the chip at its size times the magnification: it cannot be brought to a point', () => {
  // f = 50 at 2f on a narrow cone (no aberration to speak of): an image as big as the chip
  const ideal = { type: 'mask', id: 'M', name: 'Ideal lens', x: 100, y: 0, angle: 0, length: 40, amp: '1', delay: '-(sqrt(r^2+50^2)-50)/lambda', preset: 'custom' };
  for (const [D, xi, m] of [[1, 200, 1], [2, 200, 1]]) {
    run([led({ lampCone: 6, lampD: D }), ideal, { type: 'screen', id: 'S', name: 'S', x: xi, y: 0, angle: 180, length: 30 }]);
    const hits = TRACE.lastTrace.screens.S.filter(t => !t.chief);
    assert.ok(hits.length > 1000);
    const ys = hits.map(t => t.y), rms = Math.sqrt(ys.reduce((s, y) => s + y * y, 0) / ys.length);
    near(rms, m * D / Math.sqrt(12), 0.06 * D, 'the image of a ' + D + ' mm chip, rms');
  }
});

test('a grating spreads its band: the spot is as wide as the bandwidth times the dispersion', () => {
  // (a tiny chip and a pinhole cone, so what widens the first order is its colours): x = L tan(beta), sin beta = lambda / d
  const spread = bw => {
    run([led({ lampD: 0.01, lampCone: 0.1, bw }), { type: 'grating', id: 'G', name: 'G', x: 50, y: 0, angle: 180, lpmm: 300, length: 25 }, { type: 'screen', id: 'S', name: 'S', x: -50, y: 0, angle: 0, length: 80 }]);
    const by = new Map(); for (const t of TRACE.lastTrace.screens.S.filter(q => !q.chief && q.path === 'g1.0')) { const b = by.get(t.nm) || [0, 0]; b[0] += t.w * t.y; b[1] += t.w; by.set(t.nm, b); }
    const P = [...by.entries()].map(([nm, b]) => [nm, b[0] / b[1]]).sort((a, b) => a[0] - b[0]);
    return P;
  };
  for (const bw of [20, 5]) {
    const P = spread(bw);
    assert.equal(P.length, LED_LINES);
    for (const [nm, y] of P) near(Math.abs(y), 100 * Math.tan(Math.asin(nm * 300e-6)), 0.05, nm + ' nm');
    // (its spread weighed by power, with each line's own width: the band's standard deviation times the dispersion)
    const L = ledLines({ wavelength: 625, bw }), at = nm => 100 * Math.tan(Math.asin(nm * 300e-6)), W = L.reduce((t, l) => t + l.p, 0), disp = (at(626) - at(624)) / 2;
    const m = L.reduce((t, l, i) => t + l.p * Math.abs(P[i][1]), 0) / W, v = L.reduce((t, l, i) => t + l.p * ((Math.abs(P[i][1]) - m) ** 2 + (disp * l.w / 2.3548) ** 2), 0) / W;
    near(2.3548 * Math.sqrt(v), bw * disp, 0.02 * bw * disp, bw + ' nm spread out');
  }
});

test('a spectrometer draws the bandwidth set, once', () => {
  run([led({ lampCone: 20 }), { type: 'spectrometer', id: 'P', name: 'P', x: 5, y: 0, angle: 180, wmin: 560, wmax: 690, slit: 3000, slitH: 5, pitch: 1, na: 0.9 }]);
  const el = byId('P'), L = specLines(el);
  assert.equal(L.lines.length, LED_LINES);
  const sum = L.lines.reduce((s, l) => s + l.mw, 0), mean = L.lines.reduce((s, l) => s + l.mw * l.nm, 0) / sum;
  const v = L.lines.reduce((s, l) => s + l.mw * ((l.nm - mean) ** 2 + (l.w / 2.3548) ** 2), 0) / sum;
  near(mean, 625, 0.05); near(2.3548 * Math.sqrt(v), 20, 0.3, 'its lines with their own widths, FWHM');
  assert.ok(specTrace(el));
});

test('its package stops light sent back to it', () => {
  const T = run([led({ lampCone: 10, rays: 200 }), { type: 'mirror', id: 'M', name: 'M', x: 30, y: 0, angle: 180, length: 60 }]);
  const back = Object.entries(T.tally[byId('L').bench].ends).find(([id]) => id === 'L');
  assert.ok(back && back[1] > 0, 'light ends on the LED');
});

test('two paths add as powers, and within its coherence length it says they would interfere', () => {
  // a Michelson: one mirror moved by less than the coherence length (19.5 µm of path), then by far more
  const bench = d => [led({ lampCone: 4, rays: 50 }), { type: 'cube', id: 'C', name: 'C', x: 40, y: 0, angle: 0, size: 25.4, reflect: 50 },
    { type: 'mirror', id: 'A', name: 'A', x: 100 + d, y: 0, angle: 180, length: 25 }, { type: 'mirror', id: 'B', name: 'B', x: 40, y: 60, angle: -90, length: 25 },
    { type: 'detector', id: 'D', name: 'D', x: 40, y: -60, angle: 90, length: 25 }];
  for (const light of ['rays', 'gauss']) {
    run(bench(0.004), { light }); assert.match(notRead(byId('D')), /coherence length/, light);
    run(bench(0.5), { light }); assert.equal(notRead(byId('D')), '', light); assert.ok(detectorReading(byId('D')).mw > 0);
  }
});

test('its kinds: what each picker entry makes and what each is called, and files from before left as they were', () => {
  const label = el => STATE.typeLabel(el);
  const cw = makeElement('source', 0, 0), pulsed = makeElement('pulsed', 0, 0), L = makeElement('ledchip', 0, 0);
  assert.equal(label(cw), 'CW laser'); assert.equal(cw.tau, 0);
  assert.equal(label(pulsed), 'Pulsed laser'); assert.deepEqual([pulsed.wavelength, pulsed.tau, pulsed.pshape, pulsed.rep], [800, 100, 'sech2', 80]);
  assert.equal(label(L), 'LED'); assert.deepEqual([L.lampD, L.bw, L.wavelength], [1, 20, 625]);
  assert.deepEqual(normElement(JSON.parse(JSON.stringify(L))), L, 'an LED is stable under norm');
  // a source saved with a pulse is a pulsed laser; one with no beam of its own, a source; a lamp, a lamp
  assert.equal(label(normElement({ type: 'source', tau: 50, gauss: true })), 'Pulsed laser');
  assert.equal(label(normElement({ type: 'source' })), 'Source');
  const lamp = normElement({ type: 'lamp', lampD: 1, lampShape: 'sphere' }); assert.equal(label(lamp), 'Lamp'); assert.equal(lamp.bw, 40); assert.equal(lamp.cmode, 'single');
  // a copy split from a pulsed laser is called as it is
  run([{ type: 'source', id: 'A', name: 'A', tau: 100, gauss: true }, { type: 'source', id: 'B', name: 'B', gauss: true, splitFrom: 'A' }]);
  assert.equal(label(byId('B')), 'Pulsed laser');
});
