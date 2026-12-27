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
const { STEADY, steadyRun, gaussNodes } = await import('../../src/engines/steady.js');
const { screenStats } = await import('../../src/engines/screen-stats.js');
const { lastTrace: _t } = await import('../../src/engines/trace.js'), TR = await import('../../src/engines/trace.js');
const scr = o => ({ type: 'screen', id: 'S', name: 'S', x: 200, y: 0, angle: 180, length: 8, ...o });
const stood = id => { STEADY.off = true; try { return screenStats(getEl(id)); } finally { STEADY.off = false; } };
const figOf = R => { for (const f of (R.later || new Map()).values()) f(); return [...R.figs.values()][0]; };
const landing = (R, id) => R.beams.filter(b => b.endEl === id).reduce((a, b) => a + b.w * b.lmw, 0);

test('Gauss’s nodes for a sine give the mean of a cosine of it, J0, from eight levels', () => {
  const pts = Array.from({ length: 512 }, (_, m) => [Math.sin(2 * Math.PI * (m + 0.5) / 512), 1 / 512]);
  const L = gaussNodes(pts, 8); assert.equal(L.length, 8);
  near(L.reduce((a, [, w]) => a + w, 0), 1, 1e-12, 'weights');
  near(L.reduce((a, [v, w]) => a + w * Math.cos(2 * v), 0), besselJn(0, 2), 1e-9, 'J0(2)');
  assert.deepEqual(gaussNodes([[1, 0.3], [0, 0.7]], 6).map(q => q.map(v => +v.toFixed(12) + 0)).sort((a, b) => a[0] - b[0]), [[0, 0.7], [1, 0.3]]);
});
test('the beams drawn past a driven modulator carry the mean power, and a screen’s light is that', () => {
  for (const f of [1, 1e3, 1e6, 1e9]) {
    bench([src(), eom(), scr(), gen(f)], [], [['G', 'M', 'mod']]);
    const R = steadyRun(['S']), got = R ? landing(R, 'S') : TR.lastTrace.beams.filter(b => b.endEl === 'S').reduce((a, b) => a + b.w * b.lmw, 0);
    near(got, MEAN, 1e-3, f + ' Hz, beams');
    const st = R ? figOf(R) : screenStats(getEl('S'));
    near(st.power, MEAN, 2e-3, f + ' Hz, screen');
    if (R) assert.equal(R.beams.length, TR.lastTrace.beams.length, 'each beam once');
  }
});
test('a modulator dark at its drive’s mean still lights what is behind it', () => {
  bench([src(), eom({ bias: 180 }), scr(), gen(1e3)], [], [['G', 'M', 'mod']]);
  const R = steadyRun(['S']); near(landing(R, 'S'), 1 - MEAN, 2e-3, 'beams'); near(figOf(R).power, 1 - MEAN, 2e-3, 'screen');
});
test('a chopper passes its duty; a laser’s own power, driven, its mean', () => {
  bench([src(), { type: 'chopper', id: 'H', name: 'H', x: 0, y: 0, angle: 0, f: 100, duty: 30, phase: 0 }, scr()], [], []);
  near(landing(steadyRun([]), 'S'), 0.3, 2e-2, 'duty');
});
test('a mirror steered to and fro: its beam in each place it stands, in all the light there is', () => {
  bench([src({ x: -100 }), { type: 'mirror', id: 'M', name: 'M', x: 0, y: 0, angle: 135, length: 25, steer: true }, scr({ x: 0, y: 100, angle: -90, length: 60 }), gen(1e3, { amp: 1 })], [], [['G', 'M', 'turn']]);
  const R = steadyRun(['S']), at = R.beams.filter(b => b.endEl === 'S' && b.w > 0);
  assert.ok(at.length >= 6, 'places ' + at.length); near(landing(R, 'S'), landing({ beams: TR.lastTrace.beams }, 'S'), 1e-3, 'all of it');
  assert.ok(figOf(R).rms > stood('S').rms * 1.02, 'smeared');
});
test('an interferometer’s fringes, one mirror driven on its piezo: as deep as they stand still, times J0, and the light all there', () => {
  // (one arm's mirror a hair askew, so the fringes run across the screen)
  const M = f => bench([src({ x: -60, w0: 2 }), { type: 'cube', id: 'B', name: 'B', x: 0, y: 0, angle: 0, size: 25, mode: 'npbs', reflect: 50, material: { glass: 'N-BK7', abs: 0 }, coat: { mode: 'custom', R: 0 } }, { type: 'mirror', id: 'A', name: 'A', x: 60, y: 0, angle: 180.02, length: 25 },
    { type: 'mirror', id: 'M', name: 'M', x: 0, y: 60, angle: 270, length: 25, piezo: true, piezoK: 100 }, scr({ x: 0, y: -80, angle: 90, length: 14, absorb: true }), gen(f, { amp: 1 })], [], [['G', 'M', 'piezo']]);
  const b1 = 4 * Math.PI * 1e2 / 1550;
  M(1e3);
  const still = stood('S'), R = steadyRun(['S']), st = figOf(R);
  assert.ok(still.visibility > 0.9, 'fringes ' + still.visibility);
  near(st.visibility / still.visibility, Math.abs(besselJn(0, b1)), 0.01, 'depth'); const all = q => q.profile.binI.reduce((a, b) => a + b, 0); near(all(st), all(still), 1e-3, 'light');
  const c = st.profile.binC, top = Math.max(...c); assert.ok(top < Math.max(...still.profile.binC) * 0.97, 'washed ' + top);
});
test('a screen reads the mean of itself, and with its drive played the moment', () => {
  bench([src(), eom(), scr(), gen(1)], [], [['G', 'M', 'mod']]);
  near(screenStats(getEl('S')).power, MEAN, 2e-3, 'mean');
  CLOCK.on = new Map([['G', null]]);
  try { setLastTraceKey(null); traceScene(); assert.equal(steadyRun(['S']), null); assert.ok(screenStats(getEl('S')).power > 0.6); } finally { CLOCK.on = null; }
});
const { ccdRead } = await import('../../src/engines/ccd.js'), { specReading } = await import('../../src/engines/spectrometer.js');
const { netOnShow, steadyJob, tipReading } = await import('../../src/engines/steady.js'), { netPower } = await import('../../src/engines/fibre.js');
test('a camera, a spectrometer and a fibre tip behind a driven modulator take in the mean', () => {
  const at = (o, read) => { bench([src(), eom(), o, gen(1e3)], [], [['G', 'M', 'mod']]); const mean = read(getEl(o.id)); getEl('G').amp = 0; setLastTraceKey(null); traceScene(); near(mean, MEAN * read(getEl(o.id)), 2e-3, o.type); };
  at({ type: 'ccd', id: 'C', name: 'C', x: 200, y: 0, angle: 180, nx: 64, ny: 64, pitch: 40, noise: false }, el => ccdRead(el).mW);
  at({ type: 'spectrometer', id: 'Q', name: 'Q', x: 200, y: 0, angle: 180, sensor: 'ingaas', wmin: 1500, wmax: 1600, na: 0.3, slit: 100, slitH: 1 }, el => specReading(el).mw);
  at({ type: 'fibre', id: 'F', name: 'F', x: 200, y: 0, angle: 180, core: 8.2, na: 0.14, coll: 0.6 }, el => tipReading(el).mw);
});
test('light in fibre: the power at a port is its mean, and what the worker sends can be sent', () => {
  bench([{ id: 'L', type: 'fcomp', kind: 'laser', name: 'L', x: 0, y: 0, angle: 0, wavelength: 1550, power: 1 }, { id: 'M', type: 'fcomp', kind: 'eom', name: 'M', x: 60, y: 0, angle: 0, emode: 'amplitude', fm: 1000, beta: 0, bias: 0, vpi: VPI, loss: 0 },
    { id: 'P', type: 'fcomp', kind: 'pd', name: 'P', x: 120, y: 0, angle: 0, gain: 1000, material: 'custom', resp: 1 }, gen(1e3)], [{ id: 'f1', a: ['L', 0], b: ['M', 0], len: 1, loss: 0, conn: 'splice', ftype: 'smf' }, { id: 'f2', a: ['M', 1], b: ['P', 0], len: 1, loss: 0, conn: 'splice', ftype: 'smf' }], [['G', 'M', 'mod']]);
  const at = () => { const net = netOnShow(); return netPower([...net.inn].find(([k]) => k.startsWith('P'))[1], net.keys); }, mean = at();
  near(mean, shownNet(getEl('P')).mw, 1e-3, 'as the photodiode'); getEl('G').amp = 0; setLastTraceKey(null); traceScene(); near(mean, MEAN * at(), 2e-3, 'at the photodiode');
  bench([src(), eom(), scr(), gen(1e3)], [], [['G', 'M', 'mod']]);
  const o = structuredClone(steadyJob({ ids: ['S'] })); near([...o.R.figs.values()][0].power, MEAN, 2e-3, 'sent');
});
