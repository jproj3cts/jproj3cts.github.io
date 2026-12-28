/* Several drives on one bench. The light on a photodiode is a function of all of them at once, so what it should read is
   written down here from the interferometer's own closed form, or stepped: the bench traced standing at each moment. (The fibres are short and the drives slow against the light's time in them:
   what a drive quicker than that does is in physics-drive-parity.test.mjs) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const { traceScene, setLastTraceKey } = await import('../../src/engines/trace.js');
const { ELEC, elecExtra } = await import('../../src/engines/elec.js');
const { portsOf } = await import('../../src/engines/fibre.js');
const { partHeadline } = await import('../../src/ui/optimise.js');
const { hooks } = await import('../../src/core/hooks.js');

const VPI = 5, BW = 1e12, T = 2 * Math.PI;
const las = (id, o) => ({ id, type: 'fcomp', kind: 'laser', name: id, x: 0, y: 0, angle: 0, power: 1, wavelength: 1550, ...o });
const pd = id => ({ id, type: 'fcomp', kind: 'pd', name: id, x: 90, y: 0, angle: 0, bandwidth: BW, vmax: 1000 });
const eom = (id, o) => ({ id, type: 'fcomp', kind: 'eom', name: id, x: 30, y: 0, angle: 0, fm: 1000, beta: 0, bias: 90, loss: 0, emode: 'phase', vpi: VPI, ...o });
const split = (id, x) => ({ id, type: 'fcomp', kind: 'coupler', name: id, x, y: 0, angle: 0, ratio: 50, loss: 0 });
const gen = (id, f, o) => ({ id, type: 'elec', kind: 'sig', name: id, x: 0, y: 90, angle: 0, wave: 'sine', f, amp: 2, offset: 0, ...o });
const dc = (id, v) => ({ id, type: 'elec', kind: 'dc', name: id, x: 0, y: 90, angle: 0, v });
const fib = (a, pa, b, pb, len = 0.01) => ({ id: 'f' + a + pa + b + pb, a: [a, pa], b: [b, pb], len, loss: 0, conn: 'splice', ftype: 'smf' });
const port = (id, name) => { const E = getEl(id), X = elecExtra(E); return X.length ? portsOf(E).length - X.length + X.findIndex(p => p.name === name) : name; };
let k = 0, traces = 0;
hooks.jobSaid = () => { traces++; };
/* the bench with its wires ([from, output, to, input]): the signal on a photodiode */
function read(elements, fibres, wires, id = 'P') {
  const B = { format: 'jekray', version: 1, ghosts: false, maxBounces: 40, minPower: 0.0001, elements };
  loadProject({ ...B, name: 't' + k++, fibres: [] });
  loadProject({ ...B, name: 't' + k++, fibres: [...fibres, ...wires.map(([a, p, b, q]) => ({ a: [a, p], b: [b, port(b, q)], wire: true }))] });
  setLastTraceKey(null); traceScene(); traces = 0;
  return ELEC.detSignalFull(getEl(id));
}
const at = (S, f) => { if (!f) return [S.dc, 0]; const q = S.tones.find(t => Math.abs(t.f - f) < 1e-6 * f); return q ? [q.re, q.im] : [0, 0]; };
/* against y(ta, tb), the light's volts at moments ta and tb of two cycles, at n fa + m fb for every n, m up to 3 */
function against(S, y, fa, fb = 0, tol = 1e-3) {
  assert.ok(!S.refused, S.refused);
  const N = 64, Y = Array.from({ length: fb ? N : 1 }, (_, b) => Array.from({ length: N }, (_, a) => y(a / N, b / N)));
  const top = Math.max(...Y.flat().map(Math.abs));
  for (let n = 0; n <= 3; n++) for (let m = fb && n ? -3 : 0; m <= (fb ? 3 : 0); m++) {
    let re = 0, im = 0; Y.forEach((R, b) => R.forEach((v, a) => { const p = T * (n * a / N + m * b / N); re += v * Math.cos(p); im -= v * Math.sin(p); }));
    const w = (n || m ? 2 : 1) / (N * Y.length), f = n * fa + m * fb, q = at(S, Math.abs(f));
    assert.ok(Math.hypot(q[0] - w * re, q[1] - Math.sign(f || 1) * w * im) < tol * top, `at ${n} x ${fa} + ${m} x ${fb} Hz: ${q} against ${[w * re, w * im]} (${traces} traces)`);
  }
}
/* an interferometer with a phase modulator in each arm; its light at port P with phases a and b (measured standing) */
const MZ = [fib('L', 0, 'C', 0), fib('C', 2, 'M', 0), fib('M', 1, 'D', 0), fib('C', 3, 'N', 0), fib('N', 1, 'D', 1), fib('D', 2, 'P', 0), fib('D', 3, 'Q', 0)];
const mz = () => [las('L'), split('C', 10), eom('M'), eom('N', { y: 40 }), split('D', 60), pd('P'), pd('Q')];
const stand = (els, fibres, wires, id = 'P') => read([...els, ...wires.map((w, i) => dc('V' + i, w[0]))], fibres, wires.map((w, i) => ['V' + i, 0, w[1], w[2]]), id).dc;
const [y0, y90, y180] = [0, VPI / 2, VPI].map(v => stand(mz(), MZ, [[v, 'M', 'mod']])), mid = (y0 + y180) / 2, C = (y0 - y180) / 2, Sn = y90 - mid;
const mzAt = (u, v) => { const p = Math.PI * (u - v) / VPI; return mid + C * Math.cos(p) + Sn * Math.sin(p); };

test('the closed form of the interferometer is what the bench standing reads', () => {
  for (const [u, v] of [[1.3, 0], [0.4, 2.1], [-2, 1]]) assert.ok(Math.abs(stand(mz(), MZ, [[u, 'M', 'mod'], [v, 'N', 'mod']]) - mzAt(u, v)) < 1e-6 * Math.abs(mid));
});
test('two generators of one frequency a quarter cycle apart, one on each arm', () => {
  against(read([...mz(), gen('G', 1e3), gen('H', 1e3, { phase: 90, amp: 1.5 })], MZ, [['G', 0, 'M', 'mod'], ['H', 0, 'N', 'mod']]), a => mzAt(2 * Math.sin(T * a), 1.5 * Math.cos(T * a)), 1e3);
  assert.ok(traces < 200, traces + ' traces');
});
test('push and pull: an inverting amplifier on the second arm is the drive twice as large on one', () => {
  const amp = { id: 'A', type: 'elec', kind: 'amp', name: 'A', x: 0, y: 60, angle: 0, gain: -1, bw: 1e12, en: 0, vmax: 100 };
  against(read([...mz(), gen('G', 1e3, { offset: 0.7 }), amp], MZ, [['G', 0, 'M', 'mod'], ['G', 0, 'A', 0], ['A', 1, 'N', 'mod']]), a => mzAt(1.4 + 4 * Math.sin(T * a), 0), 1e3);
});
test('harmonics of one cycle, 2 kHz and 3 kHz', () => {
  against(read([...mz(), gen('G', 2e3), gen('H', 3e3)], MZ, [['G', 0, 'M', 'mod'], ['H', 0, 'N', 'mod']]), a => mzAt(2 * Math.sin(2 * T * a), 2 * Math.sin(3 * T * a)), 1e3);
});
test('two frequencies that share no period, one on each arm: their sums and differences are there', () => {
  const S = read([...mz(), gen('G', 1e3, { offset: 1 }), gen('H', 13711)], MZ, [['G', 0, 'M', 'mod'], ['H', 0, 'N', 'mod']]);
  against(S, (a, b) => mzAt(1 + 2 * Math.sin(T * a), 2 * Math.sin(T * b)), 1e3, 13711);
  assert.ok(Math.hypot(...at(S, 14711)) > 0.05 * mid, 'a sum tone'); assert.ok(traces < 1100, traces + ' traces');
});
test('one drive carrying two frequencies that share no period', () => {
  const adder = { id: 'A', type: 'elec', kind: 'sum', name: 'A', x: 0, y: 60, angle: 0, ga: 1, gb: 1 };
  against(read([...mz(), gen('G', 1e3), gen('H', 13711, { amp: 1 }), adder], MZ, [['G', 0, 'A', 0], ['H', 0, 'A', 1], ['A', 2, 'M', 'mod']]), (a, b) => mzAt(2 * Math.sin(T * a) + Math.sin(T * b), 0), 1e3, 13711);
});
test('an amplitude-modulated carrier on one arm, its modulation on the other', () => {
  const am = gen('G', 1e6, { modn: 'am', mfreq: 1e3, mdepth: 50 });
  against(read([...mz(), am, gen('H', 1e3)], MZ, [['G', 0, 'M', 'mod'], ['H', 0, 'N', 'mod']]), (a, b) => mzAt(2 * (1 + 0.5 * Math.cos(T * a)) * Math.sin(T * b), 2 * Math.sin(T * a)), 1e3, 1e6, 3e-3);
});
test('a square wave on both arms from two generators of one frequency, half a cycle apart', () => {
  const S = read([...mz(), gen('G', 1e3, { wave: 'square', amp: 1 }), gen('H', 1e3, { wave: 'square', amp: 1, phase: 180 })], MZ, [['G', 0, 'M', 'mod'], ['H', 0, 'N', 'mod']]);
  // (to the 99 harmonics a square is made of, as one drive is)
  const one = read([...mz(), gen('G', 1e3, { wave: 'square', amp: 2 })], MZ, [['G', 0, 'M', 'mod']]);
  for (const f of [0, 1e3, 2e3, 3e3, 5e3]) assert.ok(Math.hypot(at(S, f)[0] - at(one, f)[0], at(S, f)[1] - at(one, f)[1]) < 1e-3 * mid, f + ' Hz: ' + at(S, f) + ' against ' + at(one, f));
});
test('three modulators that all change each other: three phases of one frequency', () => {
  const F = [fib('L', 0, 'C', 0), fib('C', 2, 'M', 0), fib('M', 1, 'D', 0), fib('C', 3, 'N', 0), fib('N', 1, 'O', 0), fib('O', 1, 'D', 1), fib('D', 2, 'P', 0)];
  const els = [...mz().filter(e => e.id !== 'Q'), eom('O', { y: 60 })], G = [0, 120, 240].map((p, i) => gen('G' + i, 1e3, { phase: p }));
  const [z0, z90, z180] = [0, VPI / 2, VPI].map(v => stand(els, F, [[v, 'M', 'mod']])), m = (z0 + z180) / 2, y = p => m + (z0 - z180) / 2 * Math.cos(p) + (z90 - m) * Math.sin(p);
  against(read([...els, ...G], F, [['G0', 0, 'M', 'mod'], ['G1', 0, 'N', 'mod'], ['G2', 0, 'O', 'mod']]), a => { const s = p => 2 * Math.sin(T * (a + p / 360)); return y(Math.PI * (s(0) - s(120) - s(240)) / VPI); }, 1e3);
});
test('two lasers modulated apart on one photodiode add; modulators in a row multiply, as many as there are', () => {
  const F = [fib('L', 0, 'M', 0), fib('K', 0, 'N', 0), fib('M', 1, 'D', 0), fib('N', 1, 'D', 1), fib('D', 2, 'P', 0)], amp = { emode: 'amplitude' };
  const els = [las('L'), las('K', { wavelength: 1540 }), eom('M', amp), eom('N', amp), split('D', 60), pd('P')];
  const a0 = stand([...els.map(e => (e.id === 'K' ? { ...e, power: 1e-9 } : e))], F, []), b0 = stand([...els.map(e => (e.id === 'L' ? { ...e, power: 1e-9 } : e))], F, []), s0 = stand(els, F, [[1, 'M', 'mod']]);
  const sg = Math.sign(s0 - a0 - b0), y = v => 1 + sg * Math.sin(Math.PI * v / VPI), s = a => 2 * Math.sin(T * a);
  against(read([...els, gen('G', 1e3), gen('H', 13711)], F, [['G', 0, 'M', 'mod'], ['H', 0, 'N', 'mod']]), (a, b) => a0 * y(s(a)) + b0 * y(s(b)), 1e3, 13711);
  const R = [fib('L', 0, 'M', 0), fib('M', 1, 'N', 0), fib('N', 1, 'O', 0), fib('O', 1, 'P', 0)], row = [las('L'), eom('M', amp), eom('N', amp), eom('O', amp), pd('P')];
  const r0 = stand(row, R, []), S = read([...row, gen('G', 1e3), gen('H', 13711), gen('I', 21139)], R, [['G', 0, 'M', 'mod'], ['H', 0, 'N', 'mod'], ['I', 0, 'O', 'mod']]);
  assert.ok(!S.refused, S.refused); against(S, (a, b) => r0 * y(s(a)) * y(s(b)), 1e3, 13711); assert.ok(traces < 70, traces + ' traces');
});
test('three unrelated frequencies that all change each other are refused, and it says why', () => {
  const F = [fib('L', 0, 'C', 0), fib('C', 2, 'M', 0), fib('M', 1, 'D', 0), fib('C', 3, 'N', 0), fib('N', 1, 'O', 0), fib('O', 1, 'D', 1), fib('D', 2, 'P', 0)];
  const S = read([...mz().filter(e => e.id !== 'Q'), eom('O', { y: 60 }), gen('G', 1e3), gen('H', 13711), gen('I', 211390.7), { id: 'X', type: 'elec', kind: 'scope', name: 'X', x: 0, y: 0, angle: 0 }], F, [['G', 0, 'M', 'mod'], ['H', 0, 'N', 'mod'], ['I', 0, 'O', 'mod'], ['P', port('P', 'out'), 'X', 0]]);
  assert.ok(S.refused);
  // (in one line, at the top of the panel of all it reaches, with what to change; nothing of it below. Each drive by what makes it)
  const says = 'Not worked out: G, H and I (1000, 13711 and 211390.7 Hz) share no period. Give two of them a common one, or turn one off';
  assert.equal(partHeadline(getEl('P')), says); assert.equal(partHeadline(getEl('X')), says);
  const below = JSON.stringify([ELEC.moreReadout(getEl('P'), null), ELEC.readout(getEl('X'))]);
  assert.ok(!/share no period|not followed|clipped|light through them/i.test(below), below); assert.match(below, /Input ch1 is not worked out: it is not drawn/);
});
test('three generators that share no period are followed once two are given a common one, or one is off, as their line says', () => {
  const F = [fib('L', 0, 'C', 0), fib('C', 2, 'M', 0), fib('M', 1, 'D', 0), fib('C', 3, 'N', 0), fib('N', 1, 'O', 0), fib('O', 1, 'D', 1), fib('D', 2, 'P', 0)];
  const go = (h, i, o, amp = 0.5) => { const S = read([...mz().filter(e => e.id !== 'Q'), eom('O', { y: 60 }), { ...gen('G', 1000, { amp }), name: 'Generator A' }, { ...gen('H', h, { amp }), name: 'Generator B' }, { ...gen('I', i, { amp, ...o }), name: 'Generator C' }, { id: 'A', type: 'elec', kind: 'att', name: 'Attenuator', x: 0, y: 0, angle: 0, db: 0 }],
    F, [['G', 0, 'M', 'mod'], ['H', 0, 'N', 'mod'], ['I', 0, 'A', 0], ['A', 1, 'O', 'mod']]); return { S, line: partHeadline(getEl('P')) }; };
  const no = go(1414.2, 1732.05); assert.ok(no.S.refused); assert.match(no.line, /^Not worked out: Generators A, B and C \(1000, 1414\.2 and 1732\.05 Hz\) share no period/);
  for (const q of [go(1414.2, 1500), go(1414.2, 1732.05, { out: 'off' })]) { assert.ok(!q.S.refused, q.line); assert.ok(!/Not worked out/.test(q.line), q.line); }
  // (swung wide they take more settings than can be traced, which is another thing to change)
  assert.match(go(1414.2, 1500, {}, 2).line, /^Not worked out: Generators A, B and C change each other\u2019s light in more ways .* Turn one off, or make their swings smaller$/);
});
test('an interferometer driven, then a modulator after it: worked out together and multiplied', () => {
  const F = [...MZ.filter(f => f.b[0] !== 'P'), fib('D', 2, 'O', 0), fib('O', 1, 'P', 0)], els = [...mz(), eom('O', { emode: 'amplitude' })];
  const g = stand(els, F, [[1.7, 'M', 'mod']]) / mzAt(1.7, 0), sg = Math.sign(stand(els, F, [[1.7, 'M', 'mod'], [1, 'O', 'mod']]) / mzAt(1.7, 0) / g - 1);
  against(read([...els, gen('G', 1e3), gen('H', 1e3, { phase: 90 }), gen('I', 13711)], F, [['G', 0, 'M', 'mod'], ['H', 0, 'N', 'mod'], ['I', 0, 'O', 'mod']]),
    (a, b) => mzAt(2 * Math.sin(T * a), 2 * Math.cos(T * a)) * g * (1 + sg * Math.sin(Math.PI * 2 * Math.sin(T * b) / VPI)), 1e3, 13711);
});
test('noise on one arm with the other driven: its density goes by the slope of the light, through the cycle', () => {
  const nz = { id: 'Z', type: 'elec', kind: 'noise', name: 'Z', x: 0, y: 90, angle: 0, psd: 1000, bw: 1e5 }, W = [['G', 0, 'M', 'mod'], ['Z', 0, 'N', 'mod']];
  const S = read([...mz(), gen('G', 10), nz], MZ, W), bare = read([...mz(), gen('G', 10)], MZ, W.slice(0, 1));
  let s2 = 0; for (let a = 0; a < 64; a++) { const u = 2 * Math.sin(T * a / 64); s2 += ((mzAt(u, 1e-4) - mzAt(u, -1e-4)) / 2e-4) ** 2 / 64; }
  const i = 80, got = S.psd[i] - bare.psd[i], want = s2 * 1e-12;
  assert.ok(Math.abs(got / want - 1) < 0.02, got + ' against ' + want);
});
test('the drives of one bench read the same whichever is written first', () => {
  const go = L => read([...mz(), ...L], MZ, [['G', 0, 'M', 'mod'], ['H', 0, 'N', 'mod']]), g = gen('G', 1e3), h = gen('H', 13711, { amp: 1 }), A = go([g, h]), B = go([h, g]);
  for (const f of [0, 1e3, 13711, 14711, 12711]) assert.ok(Math.hypot(at(A, f)[0] - at(B, f)[0], at(A, f)[1] - at(B, f)[1]) < 1e-9 * mid);
});
/* the same in free space, in Gaussian beams: a Michelson with a mirror on a piezo in each arm, against the bench standing */
const FS = [{ id: 'L', type: 'source', name: 'L', x: -80, y: 0, angle: 0, wavelength: 633, width: 4, rays: 11, gauss: true, w0: 2, pol: 'unpolarised', power: 1 }, { id: 'B', type: 'cube', name: 'B', x: -40, y: 0, angle: 0 },
  { id: 'M', type: 'mirror', name: 'M', x: 5e-5, y: 0, angle: 180, length: 25.4, piezo: true, piezoK: 20 }, { id: 'N', type: 'mirror', name: 'N', x: -40, y: 40, angle: -90, length: 25.4, piezo: true, piezoK: 20 },
  { id: 'P', type: 'detector', name: 'P', x: -40, y: -35, angle: 90, length: 3.6, vmax: 1000, bandwidth: 1e9 }];
const fsAt = memo => (u, v) => { const q = (u - v).toFixed(9); if (!memo.has(q)) memo.set(q, stand(FS, [], [[u - v, 'M', 'piezo']])); return memo.get(q); }, fs = fsAt(new Map());
test('a Michelson in free space, a piezo in each arm: one generator on both moves nothing, two move it as the bench standing does', () => {
  assert.ok(Math.abs(stand(FS, [], [[1.5, 'M', 'piezo'], [0.5, 'N', 'piezo']]) - fs(1, 0)) < 1e-6 * fs(1, 0), 'the arms take each other away');
  const S = read([...FS, gen('G', 100)], [], [['G', 0, 'M', 'piezo'], ['G', 0, 'N', 'piezo']]);
  assert.ok(Math.abs(S.dc - fs(0, 0)) < 1e-6 * S.dc && S.tones.every(t => Math.hypot(t.re, t.im) < 1e-6 * S.dc));
  against(read([...FS, gen('G', 100), gen('H', 100, { phase: 90 })], [], [['G', 0, 'M', 'piezo'], ['H', 0, 'N', 'piezo']]), a => fs(2 * Math.sin(T * a), 2 * Math.cos(T * a)), 100);
});
test('a chopper in one arm with the other arm driven: each half of the chop has its own light', () => {
  const chop = { id: 'X', type: 'chopper', name: 'X', x: -20, y: 0, angle: 0, length: 10, f: 7, duty: 50, phase: 0 }, els = [...FS, chop];
  const S = read([...els, gen('G', 1730)], [], [['G', 0, 'N', 'piezo']]);
  // open, the interferometer's fringe; shut, what the driven arm alone sends, which its phase does not change
  const lone = stand(FS.map(e => (e.id === 'M' ? { ...e, x: 5e-5, y: 200 } : e)), [], []);
  let m0 = 0; for (let a = 0; a < 64; a++) m0 += fs(0, 2 * Math.sin(T * a / 64)) / 64;
  assert.ok(!S.refused, S.refused); assert.ok(Math.abs(S.dc - (m0 + lone) / 2) < 2e-3 * m0, S.dc + ' against ' + (m0 + lone) / 2);
  let c = 0; for (let a = 0; a < 64; a++) c += 2 * fs(0, 2 * Math.sin(T * a / 64)) * Math.sin(T * a / 64) / 64;
  assert.ok(Math.abs(Math.hypot(...at(S, 1730)) - Math.abs(c) / 2) < 3e-3 * m0); assert.ok(Math.abs(Math.hypot(...at(S, 1737)) - Math.abs(c) / Math.PI) < 5e-3 * m0);
});
