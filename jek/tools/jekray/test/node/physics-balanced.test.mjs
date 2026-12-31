/* A balanced photodetector (core/det-pair.js): two photodiodes in one housing, each lit and read as a photodiode of its own, and
   one amplifier on the difference of their photocurrents. Checked against a pair of ordinary photodiodes in the same places,
   the fringe of an interferometer's two outputs, the shot noise of the light on both, and the rejection of what is common. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const TR = await import('../../src/engines/trace.js');
const { ELEC, elecExtra, solve } = await import('../../src/engines/elec.js');
const { loopOf } = await import('../../src/engines/loop.js');
const { portsOf, pkey } = await import('../../src/engines/fibre.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');
const { pdSignal } = await import('../../src/engines/detector.js');
let n = 0;
const open = (elements, { light = 'gauss', wires = [] } = {}) => {
  loadProject({ format: 'jekray', version: 1, name: 'b' + n++, ghosts: false, light: { rays: light === 'rays', envelope: light !== 'rays', field: light === 'field' }, elements, fibres: wires.map(([a, i, b, j]) => ({ a: [a, i], b: [b, j], wire: true })) });
  TR.setLastTraceKey(null); TR.traceScene();
};
const near = (a, b, tol, why) => assert.ok(Math.abs(a - b) <= tol * Math.max(Math.abs(b), 1e-300), (why || '') + ': ' + a + ' for ' + b);
const las = (id, y, power, o) => ({ id, type: 'source', name: id, x: -100, y, angle: 0, wavelength: 633, power, gauss: true, w0: 0.5, width: 1, ...o });
const bal = o => ({ id: 'B', type: 'detector', name: 'B', x: 100, y: 0, angle: 180, balanced: true, length: 5, sep: 30, cmrr: 300, gain: 1000, dark: 0, ...o });
// facing the light (angle 180) its left, the + diode, is at y = -15
const one = (id, y, o) => ({ id, type: 'detector', name: id, x: 100, y, angle: 180, diode: true, length: 5, dark: 0, ...o });

for (const light of ['rays', 'gauss', 'field']) test('each diode reads what a photodiode in its place does, and the output is their difference: ' + light, () => {
  // (the second beam half off its diode)
  const S = [las('L1', -15, 3), las('L2', 15 + 2.5, 2)];
  open([...S, one('P', -15), one('M', 15)], { light });
  const p = detectorReading(getEl('P')), m = detectorReading(getEl('M'));
  assert.ok(p.mw > 2.9 && m.mw > 0.5 && m.mw < 1.5, p.mw + ', ' + m.mw);
  open([...S, bal()], { light });
  const r = detectorReading(getEl('B'));
  near(r.pair[0].mw, p.mw, 1e-3, '+'); near(r.pair[1].mw, m.mw, 1e-3, '\u2212'); near(r.mw, p.mw - m.mw, 1e-3, 'difference'); near(r.mA, p.mA - m.mA, 1e-3, 'mA'); near(r.V, r.mA * 1e-3 * 1000, 1e-9, 'V');
});

test('light between the bores stops on the housing', () => {
  open([las('L1', 0, 1), bal(), { id: 'S', type: 'screen', name: 'S', x: 200, y: 0, angle: 180, length: 80 }]);
  const r = detectorReading(getEl('B')); assert.equal(r.pair[0].mw, 0); assert.equal(r.pair[1].mw, 0);
  assert.ok(!(TR.lastTrace.beams || []).some(b => b.endEl === 'S'));
});

test('light common to both is rejected by its common-mode rejection, and its shot noise is not', () => {
  const S = P => [las('L1', -15, P), las('L2', 15, P)];
  open([...S(2), bal({ cmrr: 40 })]);
  const r = detectorReading(getEl('B')), a = r.pair[0];
  assert.equal(r.mw, 0); near(r.mA, a.mA * 0.01, 1e-6, '40 dB below either');
  open([...S(2), bal({ cmrr: 300, ampNoise: 0, bandwidth: 1e6 })]);
  const q = detectorReading(getEl('B')), Bn = Math.PI / 2 * 1e6;
  near(q.noiseI, Math.sqrt(2 * 1.602176634e-19 * 2 * a.mA * 1e-3 * Bn + 4 * 1.380649e-23 * 295 * Bn / 1000), 1e-6, 'shot noise of both, one resistor\u2019s');
});

/* a Mach-Zehnder, its second output folded beside its first onto the two diodes; the second arm's mirror moved d along its normal
   changes that arm's path by sqrt 2 times d */
const BS = (id, x, y) => ({ id, type: 'cube', name: id, x, y, angle: 0, size: 10, mode: 'npbs', reflect: 50 });
const M = (id, x, y, angle, o) => ({ id, type: 'mirror', name: id, x, y, angle, length: 25, ...o });
const mz = (d, more = [], o) => { const e = d / Math.SQRT2; return [las('L', 0, 2, { x: -40, ...o }), BS('A', 0, 0), M('m1', 60, 0, 135), M('m2', e, 60 - e, -45, { piezo: true, piezoK: 20 }), BS('C', 60, 60), M('m3', 60, 90, -45),
  bal({ x: 130, y: 75, cmrr: 60, dark: 1, bandwidth: 1e5 }), ...more]; };

for (const light of ['gauss', 'field']) test('on an interferometer\u2019s two outputs the difference swings by all the light, and the light on both stays: ' + light, () => {
  // (all of it: what the cubes' four uncoated faces on either way let by, some 4% lost at each)
  const N = 8, y = [];
  let both = 0;
  for (let k = 0; k < N; k++) { open(mz(k / N * 633e-6 / Math.SQRT2), { light }); const r = detectorReading(getEl('B')); const all = r.pair[0].mw + r.pair[1].mw; if (!k) both = all; near(all, both, 1e-6, 'both'); assert.ok(all > 1.65 && all < 1.7); y.push(r.mw); }
  let c = 0, s = 0, m = 0; y.forEach((v, k) => { c += 2 * v * Math.cos(2 * Math.PI * k / N) / N; s += 2 * v * Math.sin(2 * Math.PI * k / N) / N; m += v / N; });
  near(Math.hypot(c, s), both, 2e-3, 'the fringe'); assert.ok(Math.abs(m) < 5e-3, 'about nothing: ' + m);
  y.forEach((v, k) => assert.ok(Math.abs(v - c * Math.cos(2 * Math.PI * k / N) - s * Math.sin(2 * Math.PI * k / N)) < 5e-3, 'a cosine of the path: ' + y));
});
test('in Rays, an interferometer\u2019s light on it is not read, and it says why', () => {
  open(mz(0), { light: 'rays' }); assert.match(detectorReading(getEl('B')).refused, /by 2 paths/);
});

const E = (id, kind, o) => ({ id, type: 'elec', kind, name: id, x: 0, y: 200, angle: 0, ...o });
for (const light of ['gauss', 'field']) test('its outputs are a monitor of each diode and the difference, as a drive moves the light: ' + light, () => {
  // 20 nm a volt, 0.1 V: a small swing, about 100 nm along the fringe
  open(mz(1e-4, [E('G', 'sig', { wave: 'sine', f: 50, amp: 0.1, offset: 0 })]), { light, wires: [['G', 0, 'm2', 0]] });
  const B = getEl('B'), X = elecExtra(B), n0 = portsOf(B).length - 3; assert.deepEqual(X.map(p => p.name), ['mon +', 'mon \u2212', 'out']);
  const out = [0, 1, 2].map(k => solve().out.get(pkey('B', n0 + k))), amp = S => { const t = S.tones.find(q => Math.abs(q.f - 50) < 1e-6); return [t.re, t.im]; };
  const [a, b, d] = out.map(amp), k = 1 - 1e-3, big = Math.hypot(...d);
  assert.ok(big > 1e-3 && Math.abs(a[0] * b[0] + a[1] * b[1]) > 0 && a[0] * b[0] + a[1] * b[1] < 0, 'the two swing against each other');
  for (const i of [0, 1]) assert.ok(Math.abs(d[i] - (a[i] - k * b[i])) < 2e-3 * big, 'the tone: ' + d + ' of ' + a + ' and ' + b);
  assert.ok(Math.abs(out[2].dc - (out[0].dc - k * out[1].dc)) < 2e-3 * (out[0].dc + out[1].dc), 'the level');
});
test('a servo holds an interferometer at the middle of its fringe, where the difference is nothing', () => {
  for (const P of [2, 1]) {
    open(mz(1e-4, [E('servo', 'servo', { kp: 0, ki: 3000, tsim: 0.1 })], { power: P }), { wires: [['B', 2, 'servo', 0], ['servo', 2, 'm2', 0]] });
    solve(); const L = loopOf(getEl('servo'));
    assert.equal(L.hold.ok, true, JSON.stringify(L.hold)); assert.ok(Math.abs(L.e) < 1e-3 * P, 'held at ' + L.e + ' V');
  }
});
test('beat notes opposite on the two diodes add in the difference, those alike cancel', () => {
  // (a modulator before the interferometer writes a tone on all of its light; the fringe turns none of it round)
  const mod = { id: 'EO', type: 'eom', name: 'EO', x: -20, y: 0, angle: 0, length: 10, emode: 'amplitude', bias: 90, beta: 0.2, fm: 1, loss: 0 };
  const at = d => { open([...mz(d, [mod])]); const B = getEl('B'), T = pdSignal(B).tones.find(t => Math.abs(t.f - 1e6) < 1), r = detectorReading(B), each = r.pair.map((_, k) => pdSignal(getEl('B:pd' + '+-'[k])).tones.find(t => Math.abs(t.f - 1e6) < 1)); return { T: T ? T.amp : 0, each: each.map(t => (t ? t.amp : 0)), ph: each.map(t => (t ? t.ph : 0)), r }; };
  for (const d of [0, 0.6e-4, 1.1e-4]) { const { T, each, ph, r } = at(d), [a, b] = each;
    // (with their phases: the folded output's light is 30 mm further on its way)
    assert.ok(Math.abs(T - Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(ph[0] - ph[1]))) < 1e-9 + 1e-6 * T, T + ' of ' + each); near(T / (each[0] + each[1]), Math.abs(r.mw) / (r.pair[0].mw + r.pair[1].mw), 2e-2, 'as its light is'); }
});
test('an old detector is no balanced one, and a balanced one keeps its settings through a file', () => {
  open([one('P', 0), bal({ sep: 24, cmrr: 25 })]);
  assert.ok(!('balanced' in getEl('P')) && !('sep' in getEl('P')));
  const B = getEl('B'); assert.equal(B.sep, 24); assert.equal(B.cmrr, 25); assert.ok(!B.model && !B.diode && !B.areaH);
});

test('the output driven past its limit is at its limit whichever diode has the more light, with no signal to noise', () => {
  for (const [a, b] of [[2, 0.5], [0.5, 2]]) {
    open([las('L1', -15, a), las('L2', 15, b), bal({ gain: 1e6 })]);
    const S = pdSignal(getEl('B')), r = detectorReading(getEl('B'));
    assert.ok(r.sat && Math.abs(r.V) === S.vmax && Math.abs(S.Vdc) > S.vmax, r.V + ' of ' + S.vmax);
  }
  for (const port of [0, 1]) {
    const F = { id: 'L', type: 'fcomp', kind: 'laser', name: 'L', x: -60, y: 0, wavelength: 1550, power: 2 }, D = { id: 'D', type: 'fcomp', kind: 'pd', name: 'D', x: 60, y: 0, balanced: true, gain: 1e6 };
    loadProject({ format: 'jekray', version: 1, name: 'f' + port, elements: [F, D], fibres: [{ a: ['L', 0], b: ['D', port], len: 1 }] }); TR.setLastTraceKey(null); TR.traceScene();
    const S = pdSignal(getEl('D'));
    assert.ok(Math.abs(S.Vdc) > S.vmax && S.noise.sat && S.noise.snr === null, 'light on input ' + port + ': ' + S.Vdc + ' V, ' + S.noise.snr + ' dB');
  }
});

test('its line says the difference and the output in words, and when the output is clipped', async () => {
  const { partHeadline } = await import('../../src/ui/optimise.js');
  const says = (a, b, o) => { open([las('L1', -15, a), las('L2', 15, b), bal(o)]); return partHeadline(getEl('B')); };
  assert.match(says(0.5, 0.75, {}), /^Difference \(\+ minus \u2212\) \u22120\.25 mW \u00b7 output \u22120\.\d+\sV$/);
  assert.match(says(0.5, 2, { gain: 1e6 }), / \u00b7 output \u221210\sV, clipped at its \u00b110 V limit$/);
});

test('the common-mode leak in its Readout is what the difference of the light leaves out, and none where one arm is dark', async () => {
  const { leakSaid } = await import('../../src/ui/readouts.js'), { pairLeak } = await import('../../src/core/det-pair.js');
  const at = (a, b) => { open([...(a ? [las('L1', -15, a)] : []), ...(b ? [las('L2', 15, b)] : []), bal({ cmrr: 40 })]); const r = detectorReading(getEl('B')); return { r, L: pairLeak(getEl('B'), r.pair), says: leakSaid(getEl('B'), r.pair, v => String(+v.toPrecision(4))) }; };
  const { r, L, says } = at(1, 0.98);
  near(r.mA, r.pair[0].mA - r.pair[1].mA + L.mA, 1e-9, 'the photocurrent is the difference and the leak'); near(L.mA, 0.01 * r.pair[1].mA, 1e-9, '40 dB: a hundredth');
  assert.match(says, /^0\.00\d+ mA of it, 1% of \u2212$/);
  assert.equal(at(1, 0).says, 'none: \u2212 is dark'); assert.equal(at(0, 1).says, 'none: + is dark; \u2212 reads 1% low');
  assert.equal(at(0, 0).says, 'none');
});
