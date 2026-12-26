/* One modulation, told three ways: the setting stepped through a cycle (as a sweep plays it), a generator on the drive
   input, and the modulator's own built-in drive. They are one physical thing, so a photodiode must read the same DC and
   harmonics from each, at any speed. Where they agree is held here. Where they do not yet is written down as `todo`, with
   the true answer: a phase modulator driven fast by a wire makes no sidebands, so a delay after it turns none of its phase
   into power; and two parts driven together are worked out one at a time and multiplied, which is wrong where their
   light interferes, at any speed. (PLANS.md, "Modulation: one system"; each becomes a plain test as it is put right.) */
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
test('a phase modulator before a 1 m delay, driven at 20 MHz, reads the same by a generator as by its own drive', { todo: 'a drive on a wire makes no sidebands (step 3)' }, () => {
  same(read([...late({}), gen(2e7)], LATE, [['M', 'mod']], 2e7), read(late({ fm: 20, beta: BETA }), LATE, [], 2e7), 'at 20 MHz');
});

const BOTH = [fib('L', 0, 'C', 0), fib('C', 2, 'M', 0), fib('M', 1, 'D', 0), fib('C', 3, 'N', 0), fib('N', 1, 'D', 1), fib('D', 2, 'P', 0), fib('D', 3, 'Q', 0)];
const both = () => [las(), split('C', 10), eom('M', { emode: 'phase' }), eom('N', { emode: 'phase', y: 40 }), split('D', 60), pd('P'), pd('Q')];
test('two amplitude modulators in a row on one generator read as the two stepped together', () => {
  const F = [fib('L', 0, 'M', 0), fib('M', 1, 'N', 0), fib('N', 1, 'P', 0)], E = v => [las(), eom('M', { bias: 90 + 180 * v / VPI }), eom('N', { bias: 90 + 180 * v / VPI }), pd('P')];
  same(read([...E(0), gen(1e3)], F, [['M', 'mod'], ['N', 'mod']], 1e3), stepped(E, F), 'at 1 kHz');
});
test('one generator on both arms of an interferometer moves nothing: the arms keep step', { todo: 'drives are worked out one at a time and multiplied (step 4)' }, () => {
  for (const id of ['P', 'Q']) {
    const still = read(both(), BOTH, [], 0, id)[0], S = read([...both(), gen(1e3)], BOTH, [['M', 'mod'], ['N', 'mod']], 1e3, id);
    S.forEach((v, i) => assert.ok(Math.abs(v - (i ? 0 : still)) < 0.02, id + ', harmonic ' + i + ': ' + S.map(x => x.toPrecision(4)) + ' V, standing ' + still.toPrecision(4) + ' V'));
  }
});
