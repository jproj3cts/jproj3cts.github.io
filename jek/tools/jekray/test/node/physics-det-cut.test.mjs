/* A detector smaller than a Gaussian beam reads the share of it that lands on its face, once: the beam's cuts on its way
   (its housing's bore, an iris, a part's rim) are masks on its field, not also a share of its power (RB-35) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const STATE = await import('../../src/state/project.js');
const { loadProject } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' ' + a + ' vs ' + b);
function read(els) { loadProject({ format: 'jekray', version: 1, elements: els, fibres: [] }); TRACE.setLastTraceKey(null); TRACE.traceScene(); return detectorReading(STATE.project.elements.find(e => e.id === 'D')).mw; }
const beam = w0 => ({ type: 'source', id: 'S', name: 'S', x: 0, y: 0, angle: 0, gauss: true, w0, width: 2 * w0, wavelength: 1070, power: 1000, pattern: 'hex', rays: 15 });
const det = { type: 'detector', id: 'D', name: 'D', x: 1000, y: 0, angle: 180, length: 23 };
const share = w0 => { const zR = Math.PI * w0 * w0 / 1070e-6, w = w0 * Math.sqrt(1 + (1000 / zR) ** 2); return 1000 * (1 - Math.exp(-2 * 11.5 ** 2 / (w * w))); };

test('a detector smaller than the beam reads the power inside its disc, with or without an iris of its size in front', () => {
  for (const w0 of [10, 15, 30, 60, 150]) {
    const want = share(w0), bare = read([beam(w0), det]);
    near(bare, want, 0.003 * want, 'w0 ' + w0);
    const iris = read([beam(w0), det, { type: 'stop', id: 'I', name: 'I', x: 990, y: 0, angle: 0, length: 60, aperture: 23 }]);
    near(iris, bare, 1e-9 * want, 'behind an iris of its size, w0 ' + w0);
  }
});

test('an iris narrower than the detector cuts the light to its own share', () => {
  // a 10 mm iris 10 mm in front: the diode (23 mm) reads the power inside 10 mm, not the iris's share of the 23 mm disc's
  const w0 = 30, zR = Math.PI * w0 * w0 / 1070e-6, w = w0 * Math.sqrt(1 + (990 / zR) ** 2), want = 1000 * (1 - Math.exp(-2 * 25 / (w * w)));
  near(read([beam(w0), det, { type: 'stop', id: 'I', name: 'I', x: 990, y: 0, angle: 0, length: 60, aperture: 10 }]), want, 0.01 * want);
});

test('a beam cut by a part\u2019s rim (a window narrower than the beam) lands on a diode behind it cut to the window', () => {
  // a 12.7 mm window square in a 30 mm beam, the diode (23 mm) just behind: it reads the light through the window's disc,
  // less its two faces' reflections, and the ring round it that went past the window
  const w0 = 30, zR = Math.PI * w0 * w0 / 1070e-6, w = w0 * Math.sqrt(1 + (995 / zR) ** 2);
  const got = read([beam(w0), det, { type: 'lens', id: 'W', name: 'W', x: 995, y: 0, angle: 0, R1: 0, R2: 0, thickness: 2, diameter: 12.7, material: { glass: 'N-BK7' } }]);
  const n = 1.5066, R = ((n - 1) / (n + 1)) ** 2, P = r => 1000 * (1 - Math.exp(-2 * r * r / (w * w)));
  const want = P(6.35) * (1 - R) ** 2 + P(11.5) - P(6.35);
  near(got, want, 0.01 * want);
  assert.ok(Math.abs(got - P(11.5)) > 0.3 * (P(6.35) * (1 - (1 - R) ** 2)), 'the window\u2019s reflections are seen in it');
});
