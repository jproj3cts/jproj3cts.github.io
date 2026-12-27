/* The bench seen moving, Live or in Slow motion (state/clock.js): one clock for its light, its detectors and its scopes, however
   fast the drive. Held against the closed form: past a modulator of bias angle 0 driven by v(t), s away, the light is
   (1 + cos(pi v(t - s / c) / Vpi)) / 2, a wave going down the beam. */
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
const { shownLight } = await import('../../src/engines/steady.js');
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

const { screenStats } = await import('../../src/engines/screen-stats.js');
const { popRun, popGroups, popGroupCut, popSources } = await import('../../src/engines/beam-tree.js');
const { diffraction } = await import('../../src/engines/pd-cavity.js');
const { volData } = await import('../../src/engines/volume.js');
const { shownBeams } = await import('../../src/engines/travel.js');
const C = 299792458e3;
const slowly = (f, cyc, fn) => { const was = { ...CLOCK }; try { Object.assign(CLOCK, { on: new Map([['G', null]]), slow: true, rate: 1 / (4 * f) }); for (const c of cyc) { CLOCK.at = 4 * c; traceScene(); fn(c / f, c); } } finally { Object.assign(CLOCK, was); } };
const law = v => (1 + Math.cos(Math.PI * v / VPI)) / 2;
/* one half of the unpolarised laser's light past the modulator, its power as a share of the half's */
const past = () => shownLight().beams.filter(b => b.pol && b.x0 > -1e-6 && b.dx > 0.999 && b.len > 1).map(b => ({ x0: b.x0, len: b.len, w: 2 * b.w }));
const CYC = Array.from({ length: 8 }, (_, i) => i / 8 + 0.03);

test('a detector in slow motion reads the light that left the modulator its way ago, at any speed', () => {
  for (const f of [1, 1e3, 1e6, 2e7, 1e9]) {
    bench([src(), eom(), det(), gen(f)], [], [['G', 'M', 'mod']]);
    // (the way from the modulator's middle, within its own half length and the detector's window)
    let sum = 0, off = 0;
    slowly(f, CYC, (T, c) => { const mw = shownReading(getEl('P')).mw; sum += mw; off = Math.max(off, Math.abs(mw - law(AMP * Math.sin(2 * Math.PI * f * (T - 200 / C))))); });
    assert.ok(off < (f > 1e8 ? 0.05 : 2e-3), f + ' Hz, off by ' + off);
    near(sum / CYC.length, MEAN, 2e-3, f + ' Hz, mean of the moments');
  }
});
test('a gigahertz drive is a wave going down the beam, ending at what the detector reads', () => {
  const f = 3e9;
  bench([src(), eom(), det(), gen(f)], [], [['G', 'M', 'mod']]);
  slowly(f, CYC, T => {
    const L = past(), mw = shownReading(getEl('P')).mw;
    assert.ok(L.length >= 16, L.length + ' pieces');
    let off = 0;
    for (const b of L) off = Math.max(off, Math.abs(b.w - law(AMP * Math.sin(2 * Math.PI * f * (T - (b.x0 + b.len / 2) / C)))));
    assert.ok(off < 5e-3, 'the wave, off by ' + off);
    // (the last piece's middle, short of the detector by half its length)
    assert.ok(Math.abs(L.at(-1).w - mw) < 0.25);
    // (end to end, no gap and no overlap)
    for (let i = 1; i < L.length; i++) near(L[i].x0, L[i - 1].x0 + L[i - 1].len, 1e-9, 'joined');
  });
});
test('a drive whose wave is long against the bench dims the whole beam together, and one too quick to see leaves it at its mean', () => {
  bench([src(), eom(), det(), gen(2e7)], [], [['G', 'M', 'mod']]);
  slowly(2e7, CYC, T => { const L = past(); assert.equal(L.length, 1); near(L[0].w, law(AMP * Math.sin(2 * Math.PI * 2e7 * (T - 100 / C))), 0.02, 'the beam'); });
  const was = { ...CLOCK };
  try {
    Object.assign(CLOCK, { on: new Map([['G', null]]), rate: 1, at: 0.3 }); traceScene();
    near(past().reduce((a, b) => a + b.w, 0), MEAN, 2e-3, 'Live, 20 MHz: its mean');
    near(shownReading(getEl('P')).mw, MEAN, 2e-3, 'and on the detector');
  } finally { Object.assign(CLOCK, was); }
});
test('two drives: slow motion follows one, the quicker other at its mean', () => {
  bench([src(), eom(), eom({ id: 'M2', name: 'M2', x: 50 }), det(), gen(1e6), gen(1e9, { id: 'H', name: 'H' })], [], [['G', 'M', 'mod'], ['H', 'M2', 'mod']]);
  slowly(1e6, CYC, T => {
    near(shownReading(getEl('P')).mw, MEAN * law(AMP * Math.sin(2 * Math.PI * 1e6 * (T - 200 / C))), 0.01, 'the detector');
  });
});
const wall = o => ({ type: 'screen', id: 'W', name: 'W', x: 200, y: 0, angle: 180, length: 10, absorb: true, ...o });
const FIELD = { rays: false, envelope: false, field: true };
for (const [name, light, read] of [['Gaussian beams', undefined, () => screenStats(getEl('W')).power], ['the diffracted field', FIELD, () => diffraction(getEl('W')).power]]) test('a screen shows the same moment: ' + name, () => {
  const f = 1e9;
  bench([src({ pol: 's' }), eom(), wall(), gen(f)], [], [['G', 'M', 'mod']], light);
  let k0 = 0;
  slowly(f, [0], () => { k0 = read() / law(AMP * Math.sin(2 * Math.PI * f * (0 - 200 / C))); });
  slowly(f, CYC, T => { const p = read(), want = k0 * law(AMP * Math.sin(2 * Math.PI * f * (T - 200 / C))); assert.ok(Math.abs(p - want) < 0.01 * k0, name + ', ' + p + ' against ' + want); });
});
test('the diffracted field is the same wave down the beam', () => {
  const f = 3e9;
  bench([src({ pol: 's' }), eom(), wall(), gen(f)], [], [['G', 'M', 'mod']], FIELD);
  slowly(f, CYC.slice(0, 3), T => {
    const G = popGroups(popRun(shownBeams(), popSources(), {}).segs).filter(g => g.lead.b.x0 > -1e-6);
    assert.equal(G.length, 1, 'its sidebands drawn as one light');
    for (const x of [10, 60, 110, 190]) near(popGroupCut(G[0], x).gain, law(AMP * Math.sin(2 * Math.PI * f * (T - x / C))), 0.02, 'at ' + x + ' mm');
  });
});
test('the diffracted field in Steady state is the mean over the drive, slow or quick, and a source left alone is there once', () => {
  const MEAN = (1 + besselJn(0, Math.PI * AMP / VPI)) / 2, still = { type: 'source', id: 'L2', name: 'L2', x: -100, y: 40, angle: 0, wavelength: 1064, pol: 's', power: 1, gauss: true, w0: 0.3, z0: 0 };
  const read = () => diffraction(getEl('W')).power;
  bench([src({ pol: 's' }), eom(), wall(), gen(1e3, { amp: 0 })], [], [['G', 'M', 'mod']], FIELD);
  const full = read();
  for (const f of [1, 1e3, 1e9]) {
    bench([src({ pol: 's' }), eom(), wall(), gen(f)], [], [['G', 'M', 'mod']], FIELD);
    near(read() / full, MEAN, 3e-3, f + ' Hz');
  }
  bench([src({ pol: 's' }), eom(), wall(), gen(1e3), still, wall({ id: 'W2', name: 'W2', y: 40 })], [], [['G', 'M', 'mod']], FIELD);
  const R = popRun(shownBeams(), popSources(), {});
  assert.equal(R.segs.filter(g => g.src.id === 'L2').length, 1);
  const after = R.segs.filter(g => g.src.id === 'L' && g.b.x0 > -1e-6);
  assert.ok(after.length > 5, 'a segment for each moment: ' + after.length);
  near(after.reduce((a, g) => a + g.b.w, 0), MEAN, 3e-3, 'their light');
});
test('an interferometer in the diffracted field: a slow piezo washes its fringes by J0, none of its moments beating with another', () => {
  const at = f => bench([src({ x: -60, w0: 2, pol: 's' }), { type: 'cube', id: 'B', name: 'B', x: 0, y: 0, angle: 0, size: 25, mode: 'npbs', reflect: 50, material: { glass: 'N-BK7', abs: 0 }, coat: { mode: 'custom', R: 0 } }, { type: 'mirror', id: 'M1', name: 'M1', x: 80, y: 0, angle: 180.02, length: 25 },
    { type: 'mirror', id: 'M', name: 'M', x: 0, y: 60, angle: 270, length: 25, piezo: true, piezoK: 100 }, wall({ x: 0, y: -80, angle: 90, length: 14 }), gen(1e3, { amp: f })], [], [['G', 'M', 'piezo']], FIELD);
  at(0); const a = diffraction(getEl('W')); at(1); const b = diffraction(getEl('W'));
  near(b.power, a.power, 5e-3, 'light');
  assert.ok(b.peak < 0.97 * a.peak, 'washed: ' + b.peak + ' of ' + a.peak);
});
test('the 3D light runs the same wave, through the aperture and round it', () => {
  const f = 3e9;
  for (const w0 of [0.3, 3]) {
    bench([src({ pol: 's', w0 }), eom(), wall({ x: 300 }), gen(f)], [], [['G', 'M', 'mod']], FIELD);
    slowly(f, CYC.slice(0, 2), T => {
      const V = volData(popRun(shownBeams(), popSources(), {}).segs, null, null).segs.filter(v => v.o[0] > -1e-6);
      assert.equal(V.length, 1, 'one light, w0 ' + w0);
      const v = V[0], M = v.M, ts = [...v.ts], past = ts.filter(t => t > 20).length;
      assert.ok(past >= 40, past + ' cuts');
      // each cut's power, of a round profile (its points at R (m / (M - 1))^2) or a map
      const P = ts.map((t, j) => {
        let a = 0;
        if (!v.two) { const r = m => v.rmax[j] * (m / (M - 1)) ** 2; for (let m = 1; m < M; m++) a += Math.PI * (r(m) ** 2 - r(m - 1) ** 2) * 0.5 * (v.I[j * M + m] + v.I[j * M + m - 1]); return a; }
        // (a map's points stand at sinh(k s) / sinh(k) of its reach, evenly for k = 0)
        const k = v.pack[j], cell = q => { const s = 2 * q / (M - 1) - 1; return v.rmax[j] * 2 / (M - 1) * (k > 0 ? k * Math.cosh(k * s) / Math.sinh(k) : 1); };
        for (let q = 0; q < M; q++) for (let p = 0; p < M; p++) a += v.I[(j * M + q) * M + p] * cell(q) * cell(p);
        return a;
      });
      const cut = w0 < 1 ? 1 : 1 - Math.exp(-2);          // (the share through a 3 mm radius, the rest round it unmoved)
      const want = t => 1 - cut + cut * law(AMP * Math.sin(2 * Math.PI * f * (T - t / C))), r = ts.map((t, j) => [t, P[j] / want(t)]).filter(([t]) => t > 20), mid = r.reduce((a, [, x]) => a + x, 0) / r.length;
      for (const [t, x] of r) near(x, mid, 0.03, 'w0 ' + w0 + ', at ' + t);
    });
  }
  bench([src({ pol: 's', w0: 3 }), eom(), wall({ x: 300 }), gen(f)], [], [['G', 'M', 'mod']]);
  slowly(f, CYC.slice(0, 3), () => { const w = shownLight().beams.filter(b => b.x0 > -1e-6).map(b => b.w); assert.ok(Math.max(...w) < 1.001, 'never more than went in: ' + Math.max(...w)); });
});
