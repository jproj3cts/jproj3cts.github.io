/* Cavity physics against closed forms: a loop's transverse mode spacing when a part is tipped
   (its 4x4 round trip) as when it is not (its 2x2 planes); its free spectral range from the
   group index, not the phase index; the light through a matched cavity on its lock at high finesse; J_n at large argument; an EOM's sidebands at a deep drive. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../src/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { findCavities } = await import('../../src/engines/cavity.js');
const { refIndex } = await import('../../src/core/glass.js');
const { besselJn } = await import('../../src/core/special.js');
const { eomSidebands } = await import('../../src/core/modulators.js');

const bench = elements => ({
  format: 'jekray', version: 1, name: 't', tab: 'b1', fibres: [], minPower: 0.001, maxBounces: 40,
  benches: [{ id: 'b1', name: 'Bench 1', view: { cx: 0, cy: 0, scale: 4 } }], elements,
});
const cavities = elements => { loadProject(bench(elements)); TRACE.setLastTraceKey(null); TRACE.traceScene(); return findCavities(); };
const laser = (nm, w0) => ({ id: 's', type: 'source', name: 'Laser', x: -60, y: 0, angle: 0, bench: 'b1', wavelength: nm, gauss: true, w0, z0: 0, rays: 1, power: 1, width: 1, divergence: 0, sweeps: {} });
// two mirrors R apart by 150 mm, the first tipped out of the plane by tip degrees
const twoMirror = (R, tip) => cavities([
  laser(1064, 0.3),
  { id: 'm1', type: 'mirror', name: 'M1', x: 0, y: 0, angle: 0, length: 25, R, reflect: 95, ...(tip ? { tip } : {}) },
  { id: 'm2', type: 'mirror', name: 'M2', x: 150, y: 0, angle: 180, length: 25, R, reflect: 99 },
]);

test('a tipped two-mirror cavity keeps its untipped transverse mode spacing', () => {
  for (const R of [100, 200]) {
    // g = 1 - L / R: the round trip's Gouy phase 2 acos(g), the spacing that share of an FSR
    const g = 1 - 150 / R, flat = twoMirror(R, 0)[0];
    assert.ok(flat && !flat.M4, 'untipped: the 2x2 planes');
    const want = 2 * Math.acos(g) / (2 * Math.PI);
    assert.ok(Math.abs(flat.tms.x / flat.fsr - want) < 1e-6, 'untipped R ' + R + ': ' + flat.tms.x / flat.fsr + ' for ' + want);
    for (const tip of [0.001, 0.01]) {
      const c = twoMirror(R, tip)[0];
      assert.ok(c && c.M4, 'tipped: the 4x4 round trip');
      for (const ax of ['x', 'y']) {
        assert.ok(Math.abs(c.gouy[ax] - flat.gouy[ax]) < 1e-5, `R ${R} tip ${tip} ${ax}: Gouy ${c.gouy[ax]} for ${flat.gouy[ax]}`);
        assert.ok(Math.abs(c.tms[ax] / c.fsr - want) < 1e-5, `R ${R} tip ${tip} ${ax}: ${c.tms[ax] / c.fsr} FSR for ${want}`);
      }
    }
  }
  // the symmetric g = -0.5 cavity: 2/3 of a free spectral range, not 1/3
  const c = twoMirror(100, 0.001)[0];
  assert.ok(Math.abs(c.tms.x / c.fsr - 2 / 3) < 1e-6);
});

test('a solid etalon’s free spectral range is set by its group index', () => {
  const t = 3, nm = 800, glass = 'N-SF66';
  const [c] = cavities([
    laser(nm, 0.5),
    { id: 'l', type: 'lens', name: 'Etalon', x: 0, y: 0, angle: 0, bench: 'b1', diameter: 25, gaps: [t], materials: [{ glass, abs: 0 }], sweeps: {},
      surfaces: [{ R: 200, k: 0, a2: 0, A: [], semi: null, coat: { mode: 'band', R: 95, lo: 700, hi: 900 } }, { R: -200, k: 0, a2: 0, A: [], semi: null, coat: { mode: 'band', R: 95, lo: 700, hi: 900 } }] },
    { id: 'sc', type: 'screen', name: 'Screen', x: 120, y: 0, angle: 0, bench: 'b1', length: 25, sweeps: {} },
  ]);
  assert.ok(c, 'the coated window is a cavity');
  const at = l => refIndex({ glass }, l), n = at(nm), ng = n - nm * (at(nm + 0.05) - at(nm - 0.05)) / 0.1;
  assert.ok(ng > n * 1.03, 'a dispersive glass');
  assert.ok(Math.abs(c.Lopt / c.Lg - n / ng) < 1e-6, 'Lg is the group path: ' + c.Lg / c.Lopt + ' for ' + ng / n);
  assert.ok(Math.abs(c.fsr * c.Lg * 1e-3 / 299792458 - 1) < 1e-12, 'FSR = c / Lg');
  assert.ok(Math.abs(c.fsr / (299792458 / (c.Lopt * 1e-3)) - n / ng) < 1e-6, 'below c / Lopt by n / ng');
});

// J_n(x) = (1/2pi) sum over a period of cos(n t - x sin t): the trapezoid rule is exact to
// rounding here, its integrand periodic and band-limited well inside 4096 points
const Jref = (n, x) => { const N = 4096; let s = 0; for (let i = 0; i < N; i++) { const t = 2 * Math.PI * i / N; s += Math.cos(n * t - x * Math.sin(t)); } return s / N; };

test('J_n holds at large argument and high order', () => {
  assert.ok(Math.abs(besselJn(10, 40) - 0.1193833627822610) < 1e-12, 'J10(40) ' + besselJn(10, 40));
  assert.ok(Math.abs(besselJn(0, 50) - 0.05581232766925182) < 1e-12, 'J0(50) ' + besselJn(0, 50));
  let worst = 0;
  for (let n = 0; n <= 60; n += 3) for (let x = -120; x <= 120; x += 1.37) worst = Math.max(worst, Math.abs(besselJn(n, x) - Jref(n, x)));
  assert.ok(worst < 1e-10, 'worst ' + worst);
  // deep in the tail, relative to the leading term (x/2)^n / n!
  let lead = 1; for (let k = 1; k <= 30; k++) lead *= 0.5 / k;
  assert.ok(Math.abs(besselJn(30, 1) / lead - 1) < 1 / 31 + 1e-3);
});

test('an EOM driven deep keeps its sidebands’ power', () => {
  for (const beta of [1, 40, 100]) {
    const sb = eomSidebands({ beta, emode: 'phase', loss: 0, bias: 0 });
    const P = sb.reduce((a, [, c]) => a + c[0] * c[0] + c[1] * c[1], 0);
    assert.ok(Math.abs(P - 1) < 1e-9, 'beta ' + beta + ': power ' + P);
  }
});

// A matched two-mirror cavity on its lock passes all of its light when its mirrors are alike (Airy: T1 T2 / (1 - r1 r2)^2 = 1),
// whatever its finesse. The round trip on the grid is good to a few parts in 10^7, and the build-up multiplies that:
// 0.1% is asked at a finesse of 3,140 and 0.6% at 31,414, where the resonance is a fifteenth of one sample of the scan.
test('a matched cavity on its lock passes the Airy value at a finesse of 3,000 and of 30,000', async () => {
  const PD = await import('../../src/engines/pd-cavity.js'), ST = await import('../../src/state/project.js'), { openBench } = await import('../../headless.mjs');
  const w0 = Math.sqrt(633e-6 / Math.PI * Math.sqrt(250 * 550));
  for (const [R, tol] of [[99.9, 1e-3], [99.99, 6e-3]]) {
    const B = await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, snap: 0, maxBounces: 40, minPower: 1e-16, ghosts: false, elements: [
      { type: 'source', id: 'S', name: 'Laser', x: -50, y: 0, angle: 0, wavelength: 633, width: 0.5, divergence: 0, rays: 1, gauss: true, w0, z0: 50, pol: 's', popN: 256 },
      { type: 'mirror', id: 'M1', name: 'M1', x: 0, y: 0, angle: 0, length: 25, reflect: R },
      { type: 'mirror', id: 'M2', name: 'M2', x: 250, y: 0, angle: 180, length: 25, reflect: R, R: 800 },
      { type: 'screen', id: 'T', name: 'Trans', x: 300, y: 0, angle: 180, length: 20 }] });
    B.trace();
    const c = findCavities()[0], F = Math.PI * (R / 100) ** 0.5 / (1 - R / 100);
    assert.ok(c && Math.abs(c.finesse / F - 1) < 1e-4, 'finesse ' + (c && c.finesse) + ' against ' + F);
    const T = PD.diffraction(ST.project.elements.find(e => e.name === 'Trans'));
    assert.ok(T && Math.abs(T.power - 1) < tol, 'at ' + R + '% mirrors the cavity passes ' + (T && T.power) + ' of its light, against 1 within ' + tol);
  }
});

// Two flat 90% mirrors 50 mm apart in a wide beam, a photodiode behind them: (T / (1 - R))^2 = 1 of the light on resonance,
// (T / (1 + R))^2 of it half way between two
const plates = (o = {}) => ({ format: 'jekray', version: 1, name: 't', light: o.light || { rays: false, envelope: false, field: true }, snap: 0, maxBounces: 200, minPower: o.minPower || 0.1, cavityLock: o.cavityLock || {}, fibres: [], elements: [
  { type: 'source', id: 'S', name: 'Source', x: -80, y: 0, angle: 0, wavelength: 633, gauss: true, w0: 2, z0: 0, rays: 1, width: 4, divergence: 0, pol: o.pol || 'unpolarised', power: 1 },
  { type: 'mirror', id: 'M1', name: 'M1', x: -50, y: 0, angle: 180, length: 25.4, reflect: o.R || 90 },
  { type: 'mirror', id: 'M2', name: 'M2', x: o.x || 0, y: 0, angle: 180, length: 25.4, reflect: o.R || 90 },
  { type: 'detector', id: 'D', name: 'Det', x: 30, y: 0, angle: 180, length: 10 }] });

test('the laser locked or left as built: a detector follows the choice at once', async () => {
  const { openBench } = await import('../../headless.mjs'), ST = await import('../../src/state/project.js'), { cavRunCache } = await import('../../src/engines/cavity.js');
  const { detectorReading } = await import('../../src/engines/fibre-face.js');
  const B = await openBench(plates({ cavityLock: {} }));
  B.trace();
  const det = ST.project.elements.find(e => e.name === 'Det'), id = findCavities()[0].id;
  // as the Cavity card sets it, the bench traced again only if its key says so
  const read = mode => { ST.project.cavityLock = { ...ST.project.cavityLock, [id]: mode }; cavRunCache.delete(TRACE.lastTrace); TRACE.traceScene(); return detectorReading(det).mw; };
  const lock = read('lock'), built = read('built'), again = read('lock');
  assert.ok(Math.abs(lock - 1) < 2e-3, 'locked ' + lock);
  assert.ok(built < 0.1 * lock, 'as built, off resonance: ' + built);
  assert.equal(again, lock);
});

test('the light circulating is the source’s, whatever its polarisation', async () => {
  const { openBench } = await import('../../headless.mjs'), { cavSolved, cavHolds } = await import('../../src/engines/cavity.js');
  const { popRun } = await import('../../src/engines/beam-tree.js'), { allSources } = await import('../../src/state/elements.js');
  // on the lock T / (1 - R)^2 of the source goes forward, for all of its light: its s and p halves together
  for (const pol of ['s', 'p', 'unpolarised']) {
    (await openBench(plates({ pol }))).trace();
    const c = findCavities()[0];
    popRun(TRACE.lastTrace.beams, allSources());
    const H = cavHolds(cavSolved.get(c.id), c.Lg, allSources()[0]);
    // (the loop's start is behind one mirror or the other: 10 behind the first, 9 behind the second)
    const want = c.names[0] === 'M1' ? 10 : 9;
    assert.ok(Math.abs(H.circ / want - 1) < 2e-3, pol + ': ' + H.circ + ' against ' + want);
    assert.ok(Math.abs(H.gain / 100 - 1) < 2e-3, pol + ': built up ' + H.gain);
    assert.equal(H.modes, 1);
  }
});
