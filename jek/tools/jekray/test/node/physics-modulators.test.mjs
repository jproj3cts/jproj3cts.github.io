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
  E.EL.loadProject({ format: 'jekray', version: 1, name: 'line', maxBounces: 40, minPower: 1e-4, light: { rays: false, envelope: true, field: false }, elements: [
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
  // (the choppers open, the modulator lets (1 + sin β) / 2 through at the most)
  const R = sigRange(S); near(R.lo, 0, 1e-12, 'its least'); near(R.hi, (1 + Math.sin(1.08)) / 2, 1e-4, 'its most'); assert.ok(R.sure);
});
test('the greatest and least of a list longer than a call takes arguments', () => {
  const L = Array.from({ length: 4e5 }, (_, i) => Math.sin(i));
  assert.throws(() => Math.max(...L), RangeError);
  near(mostIn(L, q => q), 1, 1e-6, 'most'); near(leastIn(L, q => q), -1, 1e-6, 'least'); assert.equal(mostIn([], q => q, 0), 0);
});

/* three modulators in a row are split by each: the mean an eighth, a tone of one a quarter of its J1, a tone of two (at their
   sum and their difference) half of J1 J1 / 2, and one of all three J1 J1 J1 / 4 */
function three(S, [a, b, c], beta) {
  const j = J1(beta);
  assert.ok(!S.refused && !S.pending, S.refused);
  near(S.dc, 1 / 8, 1e-4, 'mean');
  for (const f of [a, b, c]) near(amp(S, f), j / 4, 1e-4, 'at ' + f + ' Hz');
  for (const [p, q] of [[a, b], [a, c], [b, c]]) for (const f of [q + p, q - p]) near(amp(S, f), j * j / 4, 1e-4, 'at ' + f + ' Hz');
  for (const f of [c + b + a, c + b - a, c - b + a, c - b - a]) near(amp(S, f), j ** 3 / 4, 1e-4, 'at ' + f + ' Hz');
}
const F3 = [1, 1000, 30e6], orders = [[0, 1, 2], [2, 0, 1], [0, 2, 1], [2, 1, 0]];
test('three modulators in one beam, each on its own drive, in any order (TB-48)', () => {
  for (const o of orders.slice(0, 3)) three(through(o.map(i => eom('M' + i, F3[i], 0.6))), F3, 0.6);
});
test('three modulators in one beam, each on a generator (TB-48)', () => {
  for (const o of orders.slice(0, 2)) {
    const M = o.map(i => ({ ...eom('M' + i, 0, 0), fm: 0 })), G = F3.map((f, i) => ({ id: 'G' + i, type: 'elec', kind: 'sig', name: 'G' + i, x: 40 * i, y: 130, angle: 0, wave: 'sine', f, amp: 5 * 0.6 / Math.PI }));
    three(through(M, G, F3.map((_, i) => ({ a: ['G' + i, 0], b: ['M' + i, 0], wire: true }))), F3, 0.6);
  }
});
test('light caught to and fro through one modulator is split by its first two passes, not without end', () => {
  const T0 = performance.now(), M = (id, x, refl) => ({ id, type: 'mirror', name: id, x, y: 0, angle: 0, length: 10, R: 0, reflect: refl });
  through([{ ...eom('M', 30e6, 0.6), emode: 'phase' }], [M('A', -30, 70), M('B', 30, 70)]);
  const B = E.TRACE.lastTrace.beams, n = {}; for (const b of B) n[Math.round((b.fo || 0) / 30e6)] = 1;
  // (a pass makes seven orders either side at this depth, so two make no more than fourteen; the count is a guard on cost: about 5800 with the weak sidebands kept, TB-12)
  const top = Math.max(...Object.keys(n).map(Number));
  assert.ok(top > 4 && top <= 14 && B.length > 200 && B.length < 8000, B.length + ' beams, to order ' + top); assert.ok(performance.now() - T0 < 20000);
});
test('light worked out in the worker goes no lower than nothing, as on the page', async () => {
  const { opticalJob, opticalLanded } = await import('../../src/engines/elec.js');
  through([chop('A', 1), chop('B', 1000), eom('M', 30e6, 1.08)]);
  const ask = { drives: [{ id: 'A', port: 'chop' }, { id: 'B', port: 'chop' }], dets: [{ id: 'P' }] }, o = structuredClone(opticalJob(ask)), P = [...opticalLanded(o).P.values()][0];
  near(P.dc, 1 / 8, 1e-5, 'mean'); assert.ok(sigRange(P).lo >= -1e-12, 'least ' + sigRange(P).lo);
});
