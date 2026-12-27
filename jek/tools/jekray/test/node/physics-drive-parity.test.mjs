/* One modulation, told three ways: the setting stepped through a cycle (as a sweep plays it), a generator on the drive
   input, and the modulator's own built-in drive. They are one physical thing, so a photodiode must read the same DC and
   harmonics from each, at any speed: a drive slow against the light's time across the bench is followed by levels, a quick
   one written on the light as sidebands (core/fastdrive.js), and the two must agree where they meet. What a delay, an AOM's
   sound and a ring do to a quick drive is held against closed forms and a sum in time worked out here. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const { traceScene, setLastTraceKey } = await import('../../src/engines/trace.js'), Trace = await import('../../src/engines/trace.js');
const { ELEC, elecExtra } = await import('../../src/engines/elec.js');
const { portsOf } = await import('../../src/engines/fibre.js');

const VPI = 5, AMP = 2, BETA = Math.PI * AMP / VPI, BW = 1e12;
const las = o => ({ id: 'L', type: 'fcomp', kind: 'laser', name: 'L', x: 0, y: 0, angle: 0, power: 1, wavelength: 1550, ...o });
const pd = id => ({ id, type: 'fcomp', kind: 'pd', name: id, x: 90, y: 0, angle: 0, bandwidth: BW, vmax: 1000 });
const eom = (id, o) => ({ id, type: 'fcomp', kind: 'eom', name: id, x: 30, y: 0, angle: 0, fm: 1000, beta: 0, bias: 90, loss: 0, emode: 'amplitude', vpi: VPI, ...o });
const split = (id, x) => ({ id, type: 'fcomp', kind: 'coupler', name: id, x, y: 0, angle: 0, ratio: 50, loss: 0 });
const gen = f => ({ id: 'G', type: 'elec', kind: 'sig', name: 'G', x: 0, y: 90, angle: 0, wave: 'sine', f, amp: AMP, offset: 0 });
const fib = (a, pa, b, pb, len = 1) => ({ id: 'f' + a + pa + b + pb, a: [a, pa], b: [b, pb], len, loss: 0, conn: 'splice', ftype: 'smf' });
const port = (id, name) => { const E = getEl(id), X = elecExtra(E); return portsOf(E).length - X.length + X.findIndex(p => p.name === name); };
let k = 0;
/* the bench loaded, G wired to each part of `to` ([id, input]); a photodiode's DC and its amplitude at f, 2f and 3f, V */
function read(elements, fibres, to = [], f = 0, id = 'P') {
  const B = { format: 'jekray', version: 1, ghosts: false, maxBounces: 40, minPower: 0.0001, elements };
  loadProject({ ...B, name: 'p' + k++, fibres: [] });
  loadProject({ ...B, name: 'p' + k++, fibres: [...fibres, ...to.map(([p, name]) => ({ a: ['G', 0], b: [p, port(p, name)], wire: true }))] });
  setLastTraceKey(null); traceScene();
  const S = ELEC.detSignalFull(getEl(id));
  assert.ok(!S.refused, S.refused);
  const at = q => { const t = S.tones.filter(t => Math.abs(t.f - q) < 1e-6 * q); return Math.hypot(t.reduce((a, x) => a + x.re, 0), t.reduce((a, x) => a + x.im, 0)); };
  return f ? [S.dc, at(f), at(2 * f), at(3 * f)] : [S.dc];
}
/* the same from the setting stepped through one cycle of the drive: build(v) is the bench with the drive standing at v */
function stepped(build, fibres, M = 64) {
  const y = Array.from({ length: M }, (_, m) => read(build(AMP * Math.sin(2 * Math.PI * m / M)), fibres)[0]);
  return [0, 1, 2, 3].map(h => { let c = 0, s = 0; y.forEach((v, m) => { const a = 2 * Math.PI * h * m / M; c += v * Math.cos(a); s += v * Math.sin(a); }); return (h ? 2 : 1) * Math.hypot(c, s) / M; });
}
const same = (a, b, what, tol = 2e-3) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= tol * b[0], what + ', harmonic ' + i + ': ' + a.map(x => x.toPrecision(5)) + ' against ' + b.map(x => x.toPrecision(5))));

const LINE = [fib('L', 0, 'M', 0), fib('M', 1, 'P', 0)];
test('an amplitude modulator stepped, driven by a generator and by its own drive reads the same, 1 Hz to 1 GHz', () => {
  const S = stepped(v => [las(), eom('M', { bias: 90 + 180 * v / VPI }), pd('P')], LINE);
  for (const f of [1, 1e3, 2e7, 1e9]) same(read([las(), eom('M'), pd('P'), gen(f)], LINE, [['M', 'mod']], f), S, 'generator at ' + f + ' Hz');
  for (const f of [1e3, 2e7, 1e9]) same(read([las(), eom('M', { fm: f / 1e6, beta: BETA }), pd('P')], LINE, [], f), S, 'its own drive at ' + f + ' Hz');
});

const ARM = [fib('L', 0, 'C', 0), fib('C', 2, 'M', 0), fib('M', 1, 'D', 0), fib('C', 3, 'D', 1), fib('D', 2, 'P', 0), fib('D', 3, 'Q', 0)];
test('a phase modulator in one arm of an interferometer: a generator and its own drive read the same, 1 kHz to 1 GHz', () => {
  const E = o => [las(), split('C', 10), eom('M', { emode: 'phase', ...o }), split('D', 60), pd('P'), pd('Q')];
  for (const f of [1e3, 2e7, 1e9]) same(read([...E({}), gen(f)], ARM, [['M', 'mod']], f), read(E({ fm: f / 1e6, beta: BETA }), ARM, [], f), 'at ' + f + ' Hz');
});

/* a phase modulator, then an interferometer whose arms differ by a metre (4.8 ns): phase is turned into power where the
   drive moves within that time, by 2 beta sin(pi f tau) at the fringe's side */
const LATE = [fib('L', 0, 'M', 0), fib('M', 1, 'C', 0), fib('C', 2, 'D', 0, 2), fib('C', 3, 'D', 1, 1), fib('D', 2, 'P', 0)];
const late = o => [las(), eom('M', { emode: 'phase', ...o }), split('C', 40), split('D', 60), pd('P')];
test('a phase modulator before a 1 m delay, driven slowly, puts nothing on the power by either drive', () => {
  same(read([...late({}), gen(1e3)], LATE, [['M', 'mod']], 1e3), read(late({ fm: 1e-3, beta: BETA }), LATE, [], 1e3), 'at 1 kHz');
});
test('a phase modulator before a 1 m delay, driven at 20 MHz, reads the same by a generator as by its own drive', () => {
  same(read([...late({}), gen(2e7)], LATE, [['M', 'mod']], 2e7), read(late({ fm: 20, beta: BETA }), LATE, [], 2e7), 'at 20 MHz');
});

const BOTH = [fib('L', 0, 'C', 0), fib('C', 2, 'M', 0), fib('M', 1, 'D', 0), fib('C', 3, 'N', 0), fib('N', 1, 'D', 1), fib('D', 2, 'P', 0), fib('D', 3, 'Q', 0)];
const both = () => [las(), split('C', 10), eom('M', { emode: 'phase' }), eom('N', { emode: 'phase', y: 40 }), split('D', 60), pd('P'), pd('Q')];
test('two amplitude modulators in a row on one generator read as the two stepped together', () => {
  const F = [fib('L', 0, 'M', 0), fib('M', 1, 'N', 0), fib('N', 1, 'P', 0)], E = v => [las(), eom('M', { bias: 90 + 180 * v / VPI }), eom('N', { bias: 90 + 180 * v / VPI }), pd('P')];
  same(read([...E(0), gen(1e3)], F, [['M', 'mod'], ['N', 'mod']], 1e3), stepped(E, F), 'at 1 kHz');
});
test('one generator on both arms of an interferometer moves nothing: the arms keep step', () => {
  for (const id of ['P', 'Q']) {
    const still = read(both(), BOTH, [], 0, id)[0], S = read([...both(), gen(1e3)], BOTH, [['M', 'mod'], ['N', 'mod']], 1e3, id);
    S.forEach((v, i) => assert.ok(Math.abs(v - (i ? 0 : still)) < 0.02, id + ', harmonic ' + i + ': ' + S.map(x => x.toPrecision(4)) + ' V, standing ' + still.toPrecision(4) + ' V'));
  }
});

/* ---------- quick drives ---------- */
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, what + ': ' + a + ' against ' + b);
const signal = id => ELEC.detSignalFull(getEl(id)), at = (S, f) => { const t = S.tones.filter(t => Math.abs(t.f - f) < 1e-6 * f); return [t.reduce((a, x) => a + x.re, 0), t.reduce((a, x) => a + x.im, 0)]; };
const BASE = { format: 'jekray', version: 1, ghosts: false, maxBounces: 40, minPower: 0.0001 };
function put(elements, fibres, wires, extra) {
  loadProject({ ...BASE, ...extra, name: 'q' + k++, elements, fibres: [] });
  loadProject({ ...BASE, ...extra, name: 'q' + k++, elements, fibres: [...fibres, ...wires.map(([g, p, name]) => ({ a: [g, 0], b: [p, port(p, name)], wire: true }))] });
  setLastTraceKey(null); traceScene();
}
const notes = id => JSON.stringify(ELEC.moreReadout(getEl(id), null));
test('levels and sidebands agree where one takes over from the other: a laser, a stretcher, an AOM, each side of it', () => {
  const benches = [
    [[las({ ext: true }), pd('P')], [fib('L', 0, 'P', 0, 3)], ['L', 'mod'], { amp: 0.5 }],
    [[las(), split('C', 10), { id: 'M', type: 'fcomp', kind: 'stretch', name: 'M', x: 30, y: 0, angle: 0, vpi: 5, phase: 90 }, split('D', 60), pd('P'), pd('Q')], ARM, ['M', 'drive'], {}],
    [[las(), { id: 'M', type: 'fcomp', kind: 'aom', name: 'M', x: 30, y: 0, angle: 0, vsat: 5 }, pd('P')], [fib('L', 0, 'M', 0), fib('M', 1, 'P', 0)], ['M', 'rf'], { offset: 2.5, amp: 1 }]];
  for (const [els, F, to, o] of benches) {
    const [slow, quick] = [5e3, 5e4].map(f => { put([...els, { ...gen(f), ...o }], F, [['G', ...to]]); const S = signal('P'); assert.ok(!S.refused, S.refused); return [!!Trace.lastTrace.quick, S.dc, ...[1, 2, 3].map(h => Math.hypot(...at(S, h * f)))]; });
    assert.deepEqual([slow[0], quick[0]], [false, true], to[0] + ': which way each is followed');
    assert.ok(slow[2] > 0.05 * slow[1], 'a signal'); same(quick.slice(1), slow.slice(1), els[1].kind);
  }
});
test('a laser\u2019s power through a fibre arrives late by its group delay', () => {
  const ph = len => { put([las({ ext: true }), pd('P'), { ...gen(2e7), amp: 0.3 }], [fib('L', 0, 'P', 0, len)], [['G', 'L', 'mod']]); return Math.atan2(...at(signal('P'), 2e7).reverse()); };
  const d = ph(1) - ph(3), want = 2 * Math.PI * 2e7 * 2 * 1.4682 / 299792458;
  near(((d % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), want, 0.01 * want, 'two metres of fibre');
});
test('a slow amplitude drive and a quick phase drive together: the beat follows the slow one, as with the modulator\u2019s own', () => {
  const F = [fib('L', 0, 'A', 0), fib('A', 1, 'M', 0), ...LATE.slice(1)], els = o => [las(), eom('A', { x: 15 }), ...late(o).slice(1), { ...gen(20), id: 'H', name: 'H', amp: 1 }];
  put([...els({}), gen(2e7)], F, [['H', 'A', 'mod'], ['G', 'M', 'mod']]); const W = signal('P');
  put(els({ fm: 20, beta: BETA }), F, [['H', 'A', 'mod']]); const O = signal('P');
  assert.ok(!W.refused, W.refused); assert.ok(Math.hypot(...at(W, 2e7 + 20)) > 0.01 * W.dc, 'sidebands of the beat');
  for (const f of [20, 2e7, 2e7 + 20, 2e7 - 20, 4e7]) near(Math.hypot(...at(W, f)), Math.hypot(...at(O, f)), 1e-3 * O.dc, f + ' Hz');
});
test('a quick square wave goes whole, and what cannot be written is said: by levels where that does, else not worked out', () => {
  const S = read([las(), eom('M'), pd('P'), { ...gen(2e7), wave: 'square', amp: 1 }], LINE, [['M', 'mod']], 2e7), T1 = read([las(), eom('M'), pd('P'), { ...gen(1e3), wave: 'square', amp: 1 }], LINE, [['M', 'mod']], 1e3);
  same(S, T1, 'a square wave', 5e-3);
  // a laser's frequency swung by 200 GHz before a long delay: thousands of sidebands
  const L2 = [fib('L', 0, 'C', 0), fib('C', 2, 'D', 0, 20), fib('C', 3, 'D', 1, 1), fib('D', 2, 'P', 0)], f = v => [las({ ext: true, fmk: 100 }), split('C', 40), split('D', 60), pd('P'), gen(v), { id: 'X', type: 'elec', kind: 'scope', name: 'X', x: 0, y: 0, angle: 0 }];
  put(f(1e6), [...L2, { a: ['P', 1], b: ['X', 0], wire: true }], [['G', 'L', 'fm']]); assert.ok(signal('P').refused); assert.match(notes('P'), /more than 64 sidebands/);
});
/* free space: two paths a metre apart, in Gaussian beams and in the diffracted field */
const FSRC = { id: 'S', type: 'source', name: 'S', x: -200, y: 0, angle: 0, wavelength: 633, power: 1, gauss: true, w0: 0.5, z0: 0, width: 1, rays: 5, pol: 's' };
const fdet = (x, y, angle) => ({ id: 'P', type: 'detector', name: 'P', x, y, angle, length: 10, gain: 1e4, bandwidth: BW, vmax: 1000 });
const mich = [{ id: 'B', type: 'cube', name: 'B', x: 0, y: 0, angle: 0, size: 12.7, mode: 'npbs', reflect: 50, material: { glass: 'N-BK7' }, coat: { mode: 'custom', R: 0 } },
  { id: 'M1', type: 'mirror', name: 'M1', x: 50, y: 0, angle: 180, length: 25, reflect: 100 }, { id: 'M2', type: 'mirror', name: 'M2', x: 0, y: 550.00004, angle: -90, length: 25, reflect: 100 }, fdet(0, -45, 90)];
const light = field => ({ light: { rays: false, envelope: true, field } });
const fpm = o => ({ id: 'M', type: 'eom', name: 'M', x: -50, y: 0, angle: 0, length: 20, fm: 0, beta: 0, emode: 'phase', bias: 90, vpi: VPI, loss: 0, ...o });
test('a phase modulator before a Michelson of unequal arms: generator, own drive and the delay\u2019s closed form, in both light models', () => {
  const f = 2e7, x = 2 * BETA * Math.sin(Math.PI * f * 1000 / 299792458000);
  for (const field of [false, true]) {
    put([FSRC, fpm(), ...mich, gen(f)], [], [['G', 'M', 'mod']], light(field)); const W = signal('P');
    put([FSRC, fpm({ fm: 20, beta: BETA }), ...mich], [], [], light(field)); const O = signal('P');
    assert.ok(!W.refused, W.refused);
    for (const h of [1, 2, 3]) near(Math.hypot(...at(W, h * f)), Math.hypot(...at(O, h * f)), 1e-3 * O.dc, (field ? 'field' : 'beams') + ', harmonic ' + h);
    // P = A + B cos(phi + x sin): the third harmonic against the first is J3(x) / J1(x)
    const J = n => { let a = 0; for (let i = 0; i < 400; i++) a += Math.cos(n * Math.PI * (i + 0.5) / 400 - x * Math.sin(Math.PI * (i + 0.5) / 400)) / 400; return a; };
    near(Math.hypot(...at(O, 3 * f)) / Math.hypot(...at(O, f)), J(3) / J(1), 2e-3, 'J3 against J1');
  }
});
test('a slow phase modulation in the diffracted field puts nothing on the power', () => {
  put([{ ...FSRC, pol: 'unpolarised' }, fpm({ fm: 0.001, beta: BETA }), ...mich], [], [], light(true)); const S = signal('P');
  for (const h of [1, 2, 3, 4, 6]) assert.ok(Math.hypot(...at(S, h * 1e3)) < 5e-4 * S.dc, 'harmonic ' + h + ': ' + at(S, h * 1e3) + ' of ' + S.dc);
});
test('an AOM\u2019s modulation falls as the sound takes longer to cross the beam', () => {
  const v = 4200, w = 0.5, A = { id: 'A', type: 'aom', name: 'A', x: -50, y: 0, angle: 0, length: 10, rf: 80, v, eff: 80, order: 1, vsat: 5 }, y = 250 * 633e-6 * 80e6 / (v * 1e3);
  const amp = f => { put([FSRC, A, { ...fdet(200, y, 180), length: 3 }, { ...gen(f), offset: 2.5, amp: 0.5 }], [], [['G', 'A', 'rf']], light(false)); const S = signal('P'); assert.ok(!S.refused, S.refused); return Math.hypot(...at(S, f)); };
  const a0 = amp(1e3); assert.ok(a0 > 0.01);
  for (const f of [1e6, 3e6]) near(amp(f) / a0, Math.exp(-((2 * Math.PI * f * w / (v * 1e3)) ** 2) / 8), 5e-3, f + ' Hz');
});
/* a chip's ring with a phase shifter in it: what comes out through time is a sum over the round trips, each with the phase
   the shifter had when the light passed it */
test('a phase shifter in a ring on a chip, 1 MHz to 70 GHz, against the ring summed in time', () => {
  const part = (id, kind, x, o) => ({ id, type: 'pic', kind, name: id, x, y: 0, angle: 0, ...o }), guide = (a, pa, b, pb, len) => ({ a: [a, pa], b: [b, pb], wg: { preset: 'custom', len, neff: 2.4, ng: 4.2, loss: 2.2 } });
  const open = { peak: 0, bw: 1e5 }, LP = 1000, kap = 0.05, A = 10 ** (-0.22 / 20), t = Math.sqrt(1 - kap), tau = LP * 1e-3 * 4.2 / 299792458000, phi = 218 + (LP * 2.4 / 1.55 % 1) * 360, amp = 0.5;
  const F = [fib('L', 0, 'I', 1), guide('I', 0, 'C', 0, 0), guide('C', 2, 'O', 0, 0), guide('C', 3, 'M', 0, 0), guide('M', 1, 'C', 1, LP - 100), fib('O', 1, 'P', 0)];
  const els = [las(), part('I', 'gc', 40, { ...open, angle: 180 }), part('C', 'dc', 80, { kappa: 100 * kap }), part('M', 'ps', 80, { len: 100, phase: 218, wg: 'custom', neff: 2.4, ng: 4.2, loss: 2.2, vpi: VPI }), part('O', 'gc', 120, open), { ...pd('P'), bandwidth: 1e15 }];
  for (const f of [1e6, 1e9, 1e10, 7e10]) {
    put([...els, { ...gen(f), amp }], F, [['G', 'M', 'drive']]); const S = signal('P'), N = 256, y = []; assert.ok(!S.refused, S.refused);
    for (let m = 0; m < N; m++) {
      let re = 0, im = 0, a = A, b = 0;
      for (let q = 1; q < 400; q++) { const p = -(phi * Math.PI / 180 + Math.PI * amp * Math.sin(2 * Math.PI * (m / N - f * q * tau)) / VPI), c = Math.cos(p), s = Math.sin(p); [a, b] = [a * c - b * s, a * s + b * c]; re += a; im += b; a *= t * A; b *= t * A; }
      y.push((t - kap * re) ** 2 + (kap * im) ** 2);
    }
    const H = h => { let c = 0, s = 0; y.forEach((v, m) => { c += v * Math.cos(2 * Math.PI * h * m / N); s += v * Math.sin(2 * Math.PI * h * m / N); }); return (h ? 2 : 1) * Math.hypot(c, s) / N; };
    const g = S.dc / H(0); near(g, 10, 0.01, 'the light on the diode at ' + f + ' Hz');
    for (const h of [1, 2, 3]) near(Math.hypot(...at(S, h * f)) / g, H(h), 1e-3, f + ' Hz, harmonic ' + h);
  }
});
