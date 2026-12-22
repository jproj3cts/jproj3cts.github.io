/* The quadrant photodiode (QPD): four quarters with a gap between them, each its own amplifier, X, Y and the sum out
   (parts/detector.js qpd, engines/fibre-face.js qpdReading). Checked against a Gaussian beam's share on each side of a gap,
   ½ erfc, and through its outputs into the electronics. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const TRACE = await import('../../src/engines/trace.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');
const { responsivity } = await import('../../src/core/rf.js');
const ELEC = await import('../../src/engines/elec.js');
const { portsOf } = await import('../../src/engines/fibre.js');

const load = (elements, fibres = []) => { loadProject({ format: 'jekray', version: 1, name: 'qpd', elements, fibres, minPower: 1e-6 }); TRACE.setLastTraceKey(null); TRACE.traceScene(); return TRACE.lastTrace; };
const byId = id => ST.project.elements.find(e => e.id === id);
// erfc (Abramowitz and Stegun 7.1.26)
const erfc = x => { const s = x < 0 ? -1 : 1, z = Math.abs(x), t = 1 / (1 + 0.3275911 * z), y = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z * z); return s > 0 ? y : 2 - y; };
const W0 = 0.5, NM = 633, L = 40;
const bench = (dy, dz, gap, more = []) => [
  { type: 'source', id: 'S', name: 'Laser', x: -L, y: dy, z: 75 + dz, angle: 0, wavelength: NM, width: 0.5, rays: 5, gauss: true, w0: W0, power: 1 },
  { type: 'detector', id: 'Q', name: 'QPD', qpd: true, x: 0, y: 0, angle: 180, length: 10, gap }, ...more];

test('a QPD reads a beam’s place as the share of a Gaussian on each side of its gap', () => {
  const zR = Math.PI * W0 * W0 / (NM * 1e-6), w = W0 * Math.sqrt(1 + (L / zR) ** 2), R = responsivity({ material: 'si' }, NM);
  const side = (d, g) => [0.5 * erfc(Math.SQRT2 * (g / 2 - d) / w), 0.5 * erfc(Math.SQRT2 * (g / 2 + d) / w)];   // [plus, minus]
  for (const [dy, dz, g] of [[0, 0, 0.1], [0.2, 0, 0.1], [-0.3, 0.15, 0.05], [0.1, -0.25, 0]]) {
    load(bench(dy, dz, g));
    const Q = detectorReading(byId('Q')).qpd, P = detectorReading(byId('Q')).mw;
    // (right as you look at its face from the light: the QPD faces back along x, so its right is the bench's -y)
    const [r, l] = side(-dy, g), [t, b] = side(dz, g);
    const want = { x: P * (r - l) * (t + b), y: P * (t - b) * (r + l), sum: P * (r + l) * (t + b) };
    for (const ch of ['x', 'y', 'sum']) {
      assert.ok(Math.abs(Q[ch].mw - want[ch]) < 2e-3 * P, `${ch} at (${dy}, ${dz}), gap ${g}: ${Q[ch].mw.toFixed(5)} mW, ½ erfc gives ${want[ch].toFixed(5)}`);
      assert.ok(Math.abs(Q[ch].V - Q[ch].mw * 1e-3 * R * 1e4) < 1e-6, `${ch}: its output is the gain times its photocurrent`);
    }
  }
});

test('a QPD’s outputs carry X, Y and the sum to the electronics, each with all four quarters’ noise', () => {
  const wired = (a, i, b, j) => ({ id: 'w' + a + i + b + j, a: [a, i], b: [b, j], wire: true, path: [] });
  const O = { type: 'elec', kind: 'scope', id: 'O', name: 'Oscilloscope', x: 300, y: 300, angle: 0 };
  load(bench(0.2, -0.1, 0.1, [O]));
  const n = portsOf(byId('Q')).length;
  assert.deepEqual(portsOf(byId('Q')).slice(n - 3).map(p => p.name), ['x', 'y', 'sum'], 'three outputs: x, y and the sum');
  const Q = detectorReading(byId('Q')).qpd;
  for (const [k, ch] of [[0, 'x'], [1, 'y'], [2, 'sum']]) {
    ST.project.fibres = [wired('Q', n - 3 + k, 'O', 0)];
    TRACE.setLastTraceKey(null); TRACE.traceScene();
    const S = ELEC.inputOf(byId('O'), 0);
    assert.ok(Math.abs(S.dc - Q[ch].V) < 1e-9 + 1e-6 * Math.abs(Q[ch].V), `${ch} out: ${S.dc} V, as the reading's ${Q[ch].V} V`);
  }
  // shot noise: the sum's current on all four quarters, for X as for the sum
  assert.ok(Q.noiseV > 0, 'noise on each output');
});

test('a photodiode split in four from before there was a QPD opens as a QPD; the photodiode no longer splits', () => {
  load([{ type: 'detector', id: 'D', name: 'D', x: 0, y: 0, angle: 180, length: 8, diode: true, quad: true }]);
  const D = byId('D');
  assert.ok(D.qpd && !D.quad && !D.diode && D.gap === 0.1, 'a QPD, amplified, its gap the default');
  load([{ type: 'detector', id: 'D', name: 'D', x: 0, y: 0, angle: 180, length: 8 }]);
  const r = detectorReading(byId('D'));
  assert.ok(!r.qpd && r.X === undefined && r.Y === undefined, 'a photodetector reads no halves');
});
