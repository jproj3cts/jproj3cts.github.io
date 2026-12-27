/* Several modulators and choppers one after another in one beam, each at its own frequency. What is on the photodiode is the
   product of what each lets through, against its closed form: an amplitude modulator at a bias of 90° lets
   (1 − sin(β sin Ωt)) / 2 through, whose mean is a half and whose tone at Ω is J1(β); a chopper open for a share D of each
   cycle has a mean of D and a tone of 2 sin(nπD) / nπ at its nth harmonic. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';

const E = await engine(), { ELEC } = await import('../../src/engines/elec.js');
const { mostIn, leastIn, sigRange } = await import('../../src/core/waveform.js');
const J1 = x => { let s = 0; for (let i = 0; i < 2000; i++) { const a = Math.PI * (i + 0.5) / 2000; s += Math.cos(a - x * Math.sin(a)) / 2000; } return s; };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, what + ': ' + a + ', not ' + b);
/* a 1 mW beam through these parts to a photodiode of 1 A/W and 1 V/mA (so its volts are the milliwatts on it) */
function through(parts, extra = [], wires = []) {
  const x = i => 40 * i, line = parts.map((p, i) => ({ x: x(i), y: 0, angle: 0, length: 10, name: p.id, ...p }));
  E.EL.loadProject({ format: 'jekray', version: 1, name: 'line', maxBounces: 40, light: { rays: false, envelope: true, field: false }, elements: [
    { id: 'L', type: 'source', name: 'Laser', x: -100, y: 0, angle: 0, wavelength: 1064, width: 0.5, rays: 1, gauss: true, w0: 0.3, z0: 100, power: 1, pol: 's' }, ...line,
    { id: 'P', type: 'detector', name: 'Photodiode', x: x(parts.length) + 60, y: 0, angle: 180, length: 10, material: 'custom', resp: 1, gain: 1000, bandwidth: 1e12, vmax: 1000 }, ...extra], fibres: wires });
  E.TRACE.traceScene();
  return ELEC.detSignalFull(E.ST.project.elements.find(e => e.id === 'P'));
}
const amp = (S, f) => { const t = S.tones.find(q => Math.abs(q.f - f) < 1e-3); return t ? Math.hypot(t.re, t.im) : 0; };
const eom = (id, fm, beta) => ({ id, type: 'eom', emode: 'amplitude', vpi: 5, bias: 90, fm: fm / 1e6, beta }), chop = (id, f) => ({ id, type: 'chopper', f, duty: 50, phase: 0 });

test('two choppers and a modulator: tens of thousands of tones, and every one of them right (TB-46)', () => {
  const S = through([chop('A', 1), chop('B', 1000), eom('M', 30e6, 1.08)]), j = J1(1.08), s = n => Math.sin(n * Math.PI / 2) / (n * Math.PI);
  assert.ok(!S.refused && !S.pending, S.refused);
  near(S.dc, 1 / 8, 1e-5, 'mean');
  near(amp(S, 30e6), j / 4, 1e-5, 'at 30 MHz');
  near(amp(S, 1), 2 * s(1) / 4, 1e-5, 'at 1 Hz'); near(amp(S, 1000), 2 * s(1) / 4, 1e-5, 'at 1 kHz');
  for (const [f, w] of [[1000, s(1) / 2], [3000, Math.abs(s(3)) / 2], [1, s(1) / 2], [1001, s(1) ** 2], [999, s(1) ** 2]]) for (const g of [30e6 + f, 30e6 - f]) near(amp(S, g), j * w, 1e-5, 'at ' + g + ' Hz');
  assert.ok(sigRange(S).lo >= -1e-12 && !(sigRange(S).hi < 1), 'its range holds the light’s, nothing to 1 mW: ' + JSON.stringify(sigRange(S)));
});
test('the greatest and least of a list longer than a call takes arguments', () => {
  const L = Array.from({ length: 4e5 }, (_, i) => Math.sin(i));
  assert.throws(() => Math.max(...L), RangeError);
  near(mostIn(L, q => q), 1, 1e-6, 'most'); near(leastIn(L, q => q), -1, 1e-6, 'least'); assert.equal(mostIn([], q => q, 0), 0);
});
