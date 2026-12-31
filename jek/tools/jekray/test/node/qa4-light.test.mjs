/* What QA campaign 4's last reports found (test/usersim/NEW-BUGS.md, NB-39 on): how light is drawn, what a study says of its
   trials, a search in a valley, and a sensor whose field is too coarse */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();
const { drawnRays, rayTops } = await import('../../src/ui/render.js');
const { trialsWorst, optimiseMany } = await import('../../src/ui/optimise.js');
const { faceDoubt, faceFull } = await import('../../src/ui/heavy.js');
const { popRun, popSources, runSaid } = await import('../../src/engines/beam-tree.js');

test('an unpolarised ray is drawn once where its halves run together, and never brighter for having lost light', async () => {
  const B = await openBench({ format: 'jekray', version: 1, light: { rays: true, envelope: false, field: false }, elements: [
    { id: 'S', type: 'source', name: 'S', x: -60, y: 0, angle: 0, wavelength: 633, power: 1, width: 4, rays: 5, pol: 'unpolarised' },
    { id: 'G', type: 'lens', name: 'G', x: 0, y: 0, angle: 45, diameter: 25, surfaces: [{ R: null }, { R: null }], gaps: [1], materials: [{ glass: 'custom', n: 1.5 }] },
    { id: 'D', type: 'screen', name: 'D', x: 60, y: 0, angle: 180, length: 20 }] });
  B.trace();
  const all = E.TRACE.lastTrace.rays, one = drawnRays(all), tops = rayTops(one, all[0].bench);
  assert.equal(one.length, all.length / 2);
  assert.ok(Math.abs(one.reduce((a, r) => a + r.w, 0) - all.reduce((a, r) => a + r.w, 0)) < 1e-12, 'all of its light');
  for (const r of one) { const s = r.w / tops.get(r.src); if (!r.ev) assert.ok(Math.abs(s - 1) < 1e-12); else assert.ok(s < 1, r.ev + ' ' + s); assert.ok(all.includes(r.of)); }
  assert.equal(drawnRays(all), one, 'kept for the list');
  // (a polarised source's rays are as they were)
  E.EL.getEl('S').pol = 's'; E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
  assert.equal(drawnRays(E.TRACE.lastTrace.rays), E.TRACE.lastTrace.rays);
});
test('and past a pellicle too, whose film leaves pieces of no length on its face', async () => {
  const B = await openBench({ format: 'jekray', version: 1, light: { rays: true, envelope: false, field: false }, elements: [
    { id: 'S', type: 'source', name: 'S', x: -60, y: 0, angle: 0, wavelength: 633, power: 1, width: 4, rays: 1, pol: 'unpolarised' },
    { id: 'P', type: 'mirror', name: 'P', x: 0, y: 0, angle: 135, length: 25.4, film: { um: 2, n: 1.5 } }] });
  B.trace();
  const on = drawnRays(E.TRACE.lastTrace.rays).filter(r => Math.hypot(r.pts[2] - r.pts[0], r.pts[3] - r.pts[1]) > 1), past = on.filter(r => r.pts[0] > -1 && r.pts[2] > 1);
  assert.equal(on.length, 3, 'in, on and off the film: one line each'); assert.equal(past.length, 1);
  assert.ok(past[0].w < 0.9 && past[0].w > 0.8, 'fainter than what went in: ' + past[0].w);
});
test('a tolerance study\u2019s 90% and worst trial are on the side that is bad for the reading', () => {
  const up = Array.from({ length: 100 }, (_, i) => i + 1);
  assert.deepEqual(trialsWorst(up, 50, { goals: ['max'] }), { most: 11, says: ', 90% at least ', worst: 1 });
  assert.deepEqual(trialsWorst(up, 50, { goals: ['min'] }), { most: 91, says: ', 90% at most ', worst: 100 });
  // a place spread evenly 1 either side of nominal, and one trial far off below it: 90% keep within 0.9, the worst is the far one
  const both = [-5, ...Array.from({ length: 199 }, (_, i) => (i - 99) / 99)], r = trialsWorst(both, 0, { goals: ['match', 'min'], absolute: true });
  assert.ok(Math.abs(r.most - 0.9) < 0.02, 'both sides counted: ' + r.most); assert.equal(r.worst, -5);
});
test('a search in a slanted valley with noise in it does not say it has settled part way along', async () => {
  // a beam through two lenses to a wavefront sensor with its noise on: its RMS along the second's place and curve
  const lens = (id, x) => ({ id, type: 'lens', name: id, x, y: 0, angle: 0, diameter: 12, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3], materials: [{ glass: 'custom', n: 1.515 }], coat: { mode: 'custom', R: 0 } });
  const go = async seed => {
    await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, elements: [
      { id: 'S', type: 'source', name: 'S', x: -160, y: 0, angle: 0, wavelength: 633, power: 1, gauss: true, w0: 0.6, width: 2, rays: 9, pol: 's' }, lens('A', -100),
      { ...lens('B', 2), sweeps: { x: { min: -15, max: 15, freq: 1 }, 'surfaces.1.R': { min: -77, max: -26, freq: 1 } } },
      { id: 'W', type: 'ccd', name: 'W', x: 40, y: 0, angle: 180, noise: true, nx: 200, ny: 200, arr: {} }] });
    const L = E.EL.getEl('B');
    return optimiseMany([[L, 'x'], [L, 'surfaces.1.R']], [{ target: E.EL.getEl('W'), key: 'wrms', goal: 'min', weight: 1 }], { seed });
  };
  const said = [await go(1), await go(2)], best = Math.min(...said.map(r => r.bestMerit));
  for (const r of said) assert.ok(!r.settled || r.bestMerit <= best * 1.02, 'settled at ' + r.bestMerit + ', where ' + best + ' was to be had');
});
test('a reading of a field too coarse to follow the light says so, and names the part', async () => {
  const bench = pitch => ({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, elements: [
    { id: 'L', type: 'source', name: 'L', x: -100, y: 0, angle: 0, wavelength: 633, power: 1, gauss: true, w0: 2, width: 6, rays: 21, pol: 's', popN: 256 },
    ...(pitch ? [{ id: 'M', type: 'prism', name: 'Array', x: -40, y: 0, angle: 180, shape: 'window', size: 12, thickness: 1.2, material: { glass: 'Fused silica' }, coat: { mode: 'ar', R: 0 }, lenslets: { pitch, R: 7, k: 0 } }] : []),
    { id: 'W', type: 'ccd', name: 'W', x: 0, y: 0, angle: 180, noise: false, arr: {} }] });
  const said = async p => { const B = await openBench(bench(p)); B.trace(); return faceDoubt(E.EL.getEl('W'), runSaid(popRun(E.TRACE.lastTrace.beams, popSources()))); };
  assert.equal(await said(0), '');
  assert.match(await said(0.3), /too coarse for the light after Array, so this reading may be off/);
  // (light past the edge of its grid is no coarse grid: said apart, and more points are not asked for)
  const run = k => ({ notes: { [k]: new Set(['M']) } }), W = E.EL.getEl('W');
  assert.equal(faceDoubt(W, run('full')), ''); assert.match(faceFull(W, run('full')), /^After Array the faint edge .* narrower beam/); assert.equal(faceFull(W, run('steep')), '');
});
test('a sampler\u2019s wedge is what its glass allows, a sensor\u2019s plate as thick as its lenslets, and a lenslet\u2019s radius held to the true least', async () => {
  const { setParam } = await import('../../src/state/params.js'), { wedgeHeld } = await import('../../src/parts/prism.js'), { polyVerts } = await import('../../src/core/geometry.js');
  await openBench({ format: 'jekray', version: 1, elements: [
    { id: 'P', type: 'prism', name: 'P', x: 0, y: 0, angle: 0, shape: 'window', sampler: true, size: 25.4, thickness: 5, wedge: 0.5, material: { glass: 'Fused silica' }, coat: { mode: 'bare' } },
    { id: 'M', type: 'prism', name: 'M', x: 40, y: 0, angle: 0, shape: 'window', size: 12, thickness: 3, material: { glass: 'Fused silica' }, coat: { mode: 'ar', R: 0 }, lenslets: { pitch: 5, R: 7, k: 0 } },
    { id: 'W', type: 'ccd', name: 'W', x: 80, y: 0, angle: 180, arr: {} }] });
  const [P, M, W] = ['P', 'M', 'W'].map(E.EL.getEl), near = (a, b, m) => assert.ok(Math.abs(a / b - 1) < 0.01, m + ': ' + a + ', by hand ' + b);
  setParam(P, 'wedge', 20); setParam(P, 'thickness', 1);
  near(P.wedge, Math.atan(1.8 / 25.4) * 180 / Math.PI, 'the wedge of a thin plate');
  // (and the glass drawn and traced is that wedge)
  const V = polyVerts(P); near(Math.atan((V[0][0] - V[3][0]) / 25.4) * 180 / Math.PI, P.wedge, 'the drawn one');
  setParam(P, 'thickness', 5); assert.ok(P.wedge <= 20 && wedgeHeld({ thickness: 5, size: 25.4, wedge: 60 }) < 20);
  setParam(M, 'lenslets.R', 0); near(M.lenslets.R, 5 / Math.SQRT2 * 1.02, 'the tightest radius over a 5 mm cell');
  // a sensor's: pitch 3, radius 2.3: 1.41 mm deep at a corner
  setParam(W, 'arr.R', 2.3); setParam(W, 'arr.pitch', 3); setParam(W, 'arr.t', 0);
  const R = W.arr.R, h = 1.5 * Math.SQRT2; assert.ok(W.arr.t >= R - Math.sqrt(R * R - h * h), 'plate ' + W.arr.t + ' over lenslets ' + (R - Math.sqrt(R * R - h * h)));
  setParam(P, 'size', 1e9); assert.equal(P.size, 1e4);
});
