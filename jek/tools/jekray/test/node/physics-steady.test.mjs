/* The steady state's readings: a photodiode whose light a drive moves reads the mean over the drive's cycle, and what it
   swings between, the same from 1 Hz to 1 GHz, by levels or by sidebands; and, with the drive played along the bench's clock,
   the moments' own readings average to it. Held against closed forms: the light through a modulator of bias angle 0 driven by
   V sin wt is (1 + cos(b sin wt)) / 2, whose mean is (1 + J0(b)) / 2, b = pi V / Vpi. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const { traceScene, setLastTraceKey } = await import('../../src/engines/trace.js');
const { shownNet, shownReading, steadyReading, elecExtra } = await import('../../src/engines/elec.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');
const { portsOf } = await import('../../src/engines/fibre.js');
const { besselJn } = await import('../../src/core/special.js');
const { CLOCK } = await import('../../src/state/clock.js');

const VPI = 5, AMP = 2, B = Math.PI * AMP / VPI, MEAN = (1 + besselJn(0, B)) / 2, LOW = (1 + Math.cos(B)) / 2;
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.max(1e-12, Math.abs(b)), what + ': ' + a + ' against ' + b);
const port = (id, name) => { const E = getEl(id), X = elecExtra(E); return portsOf(E).length - X.length + X.findIndex(p => p.name === name); };
let k = 0;
function bench(elements, fibres, to, light = { rays: false, envelope: true, field: false }) {
  const P = { format: 'jekray', version: 1, light, elements };
  loadProject({ ...structuredClone(P), name: 's' + k++, fibres });
  const wires = to.map(([a, id, name]) => ({ a: [a, 0], b: [id, port(id, name)], wire: true }));
  loadProject({ ...structuredClone(P), name: 's' + k++, fibres: [...fibres, ...wires] });
  setLastTraceKey(null); traceScene();
}
const gen = (f, o) => ({ id: 'G', type: 'elec', kind: 'sig', name: 'G', x: 0, y: 90, angle: 0, wave: 'sine', f, amp: AMP, offset: 0, ...o });
const src = o => ({ type: 'source', id: 'L', name: 'L', x: -100, y: 0, angle: 0, wavelength: 1550, power: 1, gauss: true, w0: 0.3, z0: 0, ...o });
const eom = o => ({ type: 'eom', id: 'M', name: 'M', x: 0, y: 0, angle: 0, emode: 'amplitude', bias: 0, vpi: VPI, fm: 1000, beta: 0, length: 6, ...o });
const det = o => ({ type: 'detector', id: 'P', name: 'P', x: 200, y: 0, angle: 180, length: 5, gain: 1000, bandwidth: 1e12, material: 'custom', resp: 1, vmax: 100, dark: 0, ...o });

test('a detector behind a driven modulator reads the mean and the swing, 1 Hz to 1 GHz', () => {
  for (const f of [1, 1e3, 1e6, 2e7, 1e9]) {
    bench([src(), eom(), det(), gen(f)], [], [['G', 'M', 'mod']]);
    const r = shownReading(getEl('P'));
    near(r.mw, MEAN, 1e-3, f + ' Hz, mean'); near(r.V, MEAN, 1e-3, f + ' Hz, volts');
    near(r.span.mw[0], LOW, 3e-3, f + ' Hz, least'); near(r.span.mw[1], 1, 3e-3, f + ' Hz, most');
  }
});
test('its noise is the shot noise of the mean light', () => {
  bench([src(), eom(), det({ bandwidth: 1e6, ampNoise: 0 }), gen(1e3)], [], [['G', 'M', 'mod']]);
  const r = shownReading(getEl('P')), Bn = Math.PI / 2 * 1e6, i2 = 2 * 1.602176634e-19 * MEAN * 1e-3 * Bn + 4 * 1.380649e-23 * 295 * Bn / 1000;
  near(r.noiseI, Math.sqrt(i2), 1e-3, 'noise');
});
test('nothing driven, or a steady voltage: the plain reading', () => {
  bench([src(), eom(), det()], [], []);
  assert.equal(steadyReading(getEl('P')), null);
  bench([src(), eom(), det(), { id: 'G', type: 'elec', kind: 'dc', name: 'G', x: 0, y: 90, angle: 0, v: 2 }], [], [['G', 'M', 'mod']]);
  assert.equal(steadyReading(getEl('P')), null);
  near(shownReading(getEl('P')).mw, LOW, 1e-6, 'held at 2 V');
});
test('with its drive played, the moments through a cycle average to the steady reading', () => {
  bench([src(), eom({ bias: 40 }), det(), gen(1)], [], [['G', 'M', 'mod']]);
  const want = shownReading(getEl('P')).mw, was = { ...CLOCK };
  try {
    CLOCK.on = new Map([['G', null]]); let sum = 0;
    for (let m = 0; m < 32; m++) { CLOCK.at = m / 32; traceScene(); assert.equal(steadyReading(getEl('P')), null); const r = shownReading(getEl('P')); near(r.mw, detectorReading(getEl('P')).mw, 1e-12, 'the moment'); sum += r.mw / 32; }
    near(sum, want, 1e-3, 'mean of the moments');
  } finally { Object.assign(CLOCK, was); }
});
test('a fibre photodiode the same', () => {
  const E = [{ id: 'L', type: 'fcomp', kind: 'laser', name: 'L', x: 0, y: 0, angle: 0, power: 1, wavelength: 1550 }, { id: 'M', type: 'fcomp', kind: 'eom', name: 'M', x: 30, y: 0, angle: 0, fm: 1000, beta: 0, bias: 0, loss: 0, emode: 'amplitude', vpi: VPI }, { id: 'P', type: 'fcomp', kind: 'pd', name: 'P', x: 90, y: 0, angle: 0, bandwidth: 1e12, vmax: 1000 }];
  const fib = (a, pa, b, pb) => ({ id: 'f' + a, a: [a, pa], b: [b, pb], len: 1, loss: 0, conn: 'splice', ftype: 'smf' });
  for (const f of [1, 1e3, 1e9]) { bench([...E, gen(f)], [fib('L', 0, 'M', 0), fib('M', 1, 'P', 0)], [['G', 'M', 'mod']]); const r = shownNet(getEl('P')); near(r.mw, MEAN, 2e-3, f + ' Hz'); near(r.span.mw[1], 1, 5e-3, f + ' Hz, most'); }
});
test('a QPD behind a driven modulator: its sum the mean, X where the beam is', () => {
  bench([src(), eom(), det({ qpd: true, gap: 0.05, length: 8, x: 200, y: 0.1 }), gen(1e3)], [], [['G', 'M', 'mod']]);
  const r = shownReading(getEl('P')), at = detectorReading(getEl('P'));
  near(r.qpd.sum.V / at.qpd.sum.V, MEAN, 2e-3, 'sum'); near(r.qpd.x.V / at.qpd.x.V, MEAN, 2e-3, 'X'); near(r.mw / at.mw, MEAN, 2e-3, 'power');
});
