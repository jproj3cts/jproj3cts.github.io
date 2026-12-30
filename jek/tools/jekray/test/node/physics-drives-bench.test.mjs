/* A part with a signal on a drive input stands on the bench where that signal puts it, by the same law the electronics
   read it by: at the signal's mean until its drive plays, then as it stands at the clock's time. So the bench's own light,
   traced at each moment of a slow drive's cycle, is the photodiode's signal, whose harmonics the electronics work out. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const TR = await import('../../src/engines/trace.js');
const EL = await import('../../src/engines/elec.js'), { ELEC, elecExtra } = EL;
const { fibreNetCached, portsOf } = await import('../../src/engines/fibre.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');
const { CLOCK, setClockT } = await import('../../src/state/clock.js');

const { pdNetMw } = await import('../../src/engines/detector.js');
let n = 0;
const port = (id, name) => { const E = getEl(id), X = elecExtra(E); return portsOf(E).length - X.length + X.findIndex(p => p.name === name); };
function load(elements, fibres = [], wires = [], more = {}) {
  const B = { format: 'jekray', version: 1, ghosts: false, maxBounces: 40, minPower: 0.0001, ...more, elements };
  loadProject({ ...B, name: 'd' + n++, fibres: [] });
  loadProject({ ...B, name: 'd' + n++, fibres: [...fibres, ...wires.map(([a, p, b, name]) => ({ a: [a, p], b: [b, port(b, name)], wire: true }))] });
  TR.setLastTraceKey(null); TR.traceScene();
}
const mw = id => { TR.traceScene(); const E = getEl(id); return E.type === 'fcomp' ? pdNetMw(E) : detectorReading(E).mw; };
const at = (t, f) => { CLOCK.live = true; setClockT(t); try { return f(); } finally { CLOCK.live = false; setClockT(0); } };
const gen = (f, o) => ({ id: 'G', type: 'elec', kind: 'sig', name: 'G', x: 0, y: 90, angle: 0, wave: 'sine', f, amp: 1, offset: 0, ...o });
const fib = (a, pa, b, pb, len = 1) => ({ id: 'f' + a + pa + b + pb, a: [a, pa], b: [b, pb], len, loss: 0, conn: 'splice', ftype: 'smf' });
const fc = (id, kind, x, o) => ({ id, type: 'fcomp', kind, name: id, x, y: 0, angle: 0, ...o });
const pd = (id = 'P', x = 90) => fc(id, 'pd', x, { bandwidth: 1e12, vmax: 1000 });
const las = o => fc('L', 'laser', 0, { power: 1, wavelength: 1550, ...o });
const src = o => ({ id: 'L', type: 'source', name: 'L', x: 0, y: 0, angle: 0, width: 1, rays: 5, power: 2, wavelength: 633, ...o });
const det = { id: 'P', type: 'detector', name: 'P', x: 200, y: 0, angle: 180, length: 25, vmax: 1000, bandwidth: 1e9 };
const ARM = [fib('L', 0, 'C', 0), fib('C', 2, 'M', 0), fib('M', 1, 'D', 0), fib('C', 3, 'D', 1), fib('D', 2, 'P', 0)];
const arm = M => [las(), fc('C', 'coupler', 10, { ratio: 50, loss: 0 }), M, fc('D', 'coupler', 60, { ratio: 50, loss: 0 }), pd()];

const POL = (id, x, axis) => ({ id, type: 'polariser', name: id, x, y: 0, angle: 0, length: 25, axis });
const LC = o => ({ id: 'M', type: 'waveplate', name: 'M', x: 70, y: 0, angle: 0, length: 25, axis: 45, driven: true, retK: 0.1, ...o });

const CASES = {
  'a fibre laser’s power': [[las({ ext: true, modk: 40 }), pd()], [fib('L', 0, 'P', 0)], ['L', 'mod']],
  'a fibre amplitude modulator': [[las(), fc('M', 'eom', 30, { emode: 'amplitude', bias: 90, beta: 0, loss: 0, vpi: 5 }), pd()], [fib('L', 0, 'M', 0), fib('M', 1, 'P', 0)], ['M', 'mod']],
  'a fibre phase modulator in an interferometer': [arm(fc('M', 'eom', 30, { emode: 'phase', beta: 0, loss: 0, vpi: 5 })), ARM, ['M', 'mod']],
  'a fibre stretcher in an interferometer': [arm(fc('M', 'stretch', 30, { phase: 0, loss: 0, vpi: 5 })), ARM, ['M', 'drive']],
  'a fibre acousto-optic modulator': [[las(), fc('M', 'aom', 30, { rf: 80, order: 1, loss: 0, vsat: 2 }), pd()], [fib('L', 0, 'M', 0), fib('M', 1, 'P', 0)], ['M', 'rf']],
  'a free-space laser’s power': [[src({ ext: true, modk: 40 }), det], [], ['L', 'mod']],
  'a free-space amplitude modulator': [[src(), { id: 'M', type: 'eom', name: 'M', x: 60, y: 0, angle: 0, length: 20, emode: 'amplitude', bias: 90, beta: 0, loss: 0, vpi: 5 }, det], [], ['M', 'mod']],
  'a waveplate between crossed polarisers': [[src({ pol: 'p' }), POL('A', 40, 0), LC({ retard: 0.25 }), POL('B', 100, 90), det], [], ['M', 'retard']],
};
for (const [what, [els, fibres, to]] of Object.entries(CASES)) test('the bench follows a slow drive as the electronics do: ' + what, () => {
  const rest = JSON.stringify(els.map(e => e.id)), wires = [['G', 0, ...to]];
  load([...els, gen(1, { offset: 0.3 })], fibres, wires);
  const was = JSON.stringify(getEl(to[0])), M = 16;
  const y = Array.from({ length: M }, (_, m) => at(m / M, () => mw('P')));
  assert.equal(JSON.stringify(getEl(to[0])), was, 'the part itself is as it was set');
  assert.ok(Math.max(...y) - Math.min(...y) > 0.02 * Math.max(...y), 'it moves: ' + y);
  // the electronics' own account of the same light, a photodiode's volts over its responsivity and gain
  const S = ELEC.detSignalFull(getEl('P')), amp = h => { let c = 0, s = 0; y.forEach((v, m) => { const a = 2 * Math.PI * h * m / M; c += v * Math.cos(a); s += v * Math.sin(a); }); return (h ? 2 : 1) * Math.hypot(c, s) / M; };
  const T = h => S.tones.filter(t => Math.abs(t.f - h) < 1e-6).reduce((a, t) => a + Math.hypot(t.re, t.im), 0), k = S.dc / amp(0);
  for (const h of [1, 2]) assert.ok(Math.abs(k * amp(h) - T(h)) < 3e-3 * S.dc, what + ', harmonic ' + h + ': bench ' + k * amp(h) + ', electronics ' + T(h));
  // at its mean with nothing playing, and from a quick drive whatever the clock
  const mean = mw('P');
  load([...els, gen(1000, { offset: 0.3 })], fibres, wires);
  assert.ok(Math.abs(mw('P') - mean) < 1e-9 && Math.abs(at(0.31, () => mw('P')) - mean) < 1e-9, rest);
});

test('a slow chopper opens and shuts on the bench, open where it rests', () => {
  load([src(), { id: 'H', type: 'chopper', name: 'H', x: 60, y: 0, angle: 0, length: 30, f: 1, duty: 25, phase: 0 }, det]);
  const open = mw('P');
  assert.ok(open > 1.9);
  const y = [0.1, 0.2, 0.3, 0.6, 0.9, 1.1].map(t => at(t, () => mw('P') > 0));
  assert.deepEqual(y, [true, true, false, false, false, true]);
});

test('an acousto-optic modulator with 0 V on its RF sends nothing into its order; with no wire, what it is set to', () => {
  const M = { id: 'M', type: 'aom', name: 'M', x: 60, y: 0, angle: 0, length: 20, rf: 80, v: 4200, eff: 80, order: 1, vsat: 1 }, els = [src(), M, { id: 'V', type: 'elec', kind: 'dc', name: 'V', x: 0, y: 90, v: 0 }];
  const shares = () => { TR.traceScene(); const by = {}; for (const r of TR.lastTrace.rays) if (r.ev) by[r.ev] = r.w; return Object.values(by).sort(); };
  load(els); const free = shares();
  assert.equal(free.length, 2); assert.ok(Math.abs(free[1] / free[0] - 4) < 1e-6, 'unwired: 80% diffracted: ' + free);
  load(els, [], [['V', 0, 'M', 'rf']]);
  assert.equal(shares().length, 1, 'all of it straight on: ' + shares());
});

test('a driven laser: what reads its power after the trace has the driven power, and its split copies go with it', () => {
  load([src({ ext: true, modk: 100 }), { ...src(), id: 'S2', name: 'S2', y: 60, power: 1, splitFrom: 'L' }, det, { ...det, id: 'Q', name: 'Q', y: 60 }, { id: 'V', type: 'elec', kind: 'dc', name: 'V', x: 0, y: 90, v: -0.5 }], [], [['V', 0, 'L', 'mod']]);
  assert.equal(getEl('L').power, 2); assert.equal(TR.sourceMw(getEl('L')), 1);
  assert.ok(Math.abs(mw('P') - 1) < 1e-9, 'the laser: ' + mw('P'));
  if (getEl('S2').splitFrom === 'L') assert.ok(Math.abs(mw('Q') - 0.5) < 1e-9, 'its copy: ' + mw('Q'));
  else assert.fail('no split copy on the bench');
  assert.equal(getEl('S2').power, 1);
  const c = TR.traceCount; TR.traceScene(); assert.equal(TR.traceCount, c, 'traced once, not again at every look');
});

test('the fibre network asked for after the trace has its parts as driven', () => {
  const [els, fibres, to] = CASES['a fibre amplitude modulator'];
  load([...els, { id: 'V', type: 'elec', kind: 'dc', name: 'V', x: 0, y: 90, v: 2.5 }], fibres, [['V', 0, ...to]]);
  assert.ok(mw('P') < 1e-6, 'at V_pi / 2 from half way it is dark: ' + mw('P'));
  const N = fibreNetCached(); assert.equal(N, fibreNetCached());
  assert.ok([...N.pd.values()].every(v => !(pdNetMw(getEl('P')) > 1e-6)));
});

test('weak light crossing the power floor as a drive moves is followed, not lost', () => {
  const els = [las(), fc('M', 'eom', 30, { emode: 'amplitude', bias: 180, beta: 0.4, fm: 10, loss: 0, vpi: 5 }), pd()], F = [fib('L', 0, 'M', 0), fib('M', 1, 'P', 0)];
  const read = minPower => { load([...els, gen(1, { amp: 0.8 })], F, [['G', 0, 'M', 'mod']], { minPower }); return ELEC.detSignalFull(getEl('P')); };
  const fine = read(1e-5), S = read(2);
  assert.ok(!S.refused, 'it gives a signal: ' + S.refused);
  assert.ok(Math.abs(S.dc - fine.dc) < 1e-3 * Math.abs(fine.dc) + 1e-9, 'the same as with a low floor: ' + S.dc + ' against ' + fine.dc);
});

/* what the scope shows is the drive's, so it is the same at rest, playing or paused, whenever it is worked out */
test('a photodetector\u2019s output does not depend on the moment the drive is shown at', () => {
  const two = [src({ ext: true, modk: 100 }), { ...src({ power: 1, wavelength: 1064 }), id: 'S2', name: 'S2', y: 3 }, { ...det, length: 40 }];
  for (const [els, fibres, to] of [[two, [], ['L', 'mod']], CASES['a fibre acousto-optic modulator']]) {
    const S = t => { load([...els, gen(1, { offset: 0.2 })], fibres, [['G', 0, ...to]]); const q = ELEC.detSignalFull(getEl('P')); return [q.dc, ...q.tones.flatMap(x => [x.re, x.im]), Math.sqrt(q.psd[40])]; };
    const rest = S();
    for (const t of [0.1, 0.45, 0.75]) at(t, S).forEach((v, i) => assert.ok(Math.abs(v - rest[i]) <= 1e-9 * Math.abs(rest[0]), 'at ' + t + ' s, ' + i + ': ' + v + ' against ' + rest[i]));
  }
});

/* a waveplate set by a signal (a liquid crystal retarder): between crossed polarisers with its axis at 45 degrees it passes
   sin^2(pi (G0 + k v)), Malus's law for a retarder, in every light model; in a file without the setting it takes no signal */
for (const light of ['rays', 'beam', 'field']) test('a voltage on a waveplate is a variable attenuator between crossed polarisers: ' + light, () => {
  const more = light === 'rays' ? { light: 'rays' } : { light };
  const S0 = light === 'rays' ? {} : { beam: 'gaussian', w0: 1, rays: 1 };
  const lit = v => { load([src({ pol: 'p', ...S0 }), POL('A', 40, 0), LC({ retard: 0.1, retK: 0.05 }), POL('B', 100, 90), { id: 'V', type: 'elec', kind: 'dc', name: 'V', x: 0, y: 90, v }, det], [], [['V', 0, 'M', 'retard']], more); return mw('P'); };
  const full = lit(8);                                                          // half a wave: all of it
  assert.ok(full > 1.5, 'the light gets there: ' + full);
  for (const v of [-2, 0, 2, 3, 5]) { const T = Math.sin(Math.PI * (0.1 + 0.05 * v)) ** 2, m = lit(v); assert.ok(Math.abs(m / full - T) < 1e-3, v + ' V: ' + m / full + ' of it, for ' + T); }
});
test('a liquid crystal follows its voltage no faster than its bandwidth', () => {
  const seen = f => { load([src({ pol: 'p' }), POL('A', 40, 0), LC({ retard: 0.25, retK: 0.01, retBw: 100 }), POL('B', 100, 90), gen(f, {}), det], [], [['G', 0, 'M', 'retard']]);
    const S = ELEC.detSignalFull(getEl('P')); return S.tones.filter(t => Math.abs(t.f - f) < 1e-6).reduce((a, t) => a + Math.hypot(t.re, t.im), 0) / S.dc; };
  const slow = seen(1);
  assert.ok(Math.abs(slow / (Math.PI * 0.02) - 1) < 5e-3, 'a small swing about half the light: 2 pi k v of it, ' + slow);
  for (const f of [100, 1000]) assert.ok(Math.abs(seen(f) / slow - 1 / Math.hypot(1, f / 100)) < 3e-3, f + ' Hz: ' + seen(f) / slow);
});
test('a waveplate set by hand has no input, and keeps none of the settings of one', () => {
  load([src(), { id: 'W', type: 'waveplate', name: 'W', x: 70, y: 0, angle: 0, length: 25, retard: 0.5, axis: 45 }, det]);
  const W = getEl('W');
  assert.equal(elecExtra(W).length, 0); assert.ok(!('driven' in W) && !('retK' in W) && !('retBw' in W));
});
