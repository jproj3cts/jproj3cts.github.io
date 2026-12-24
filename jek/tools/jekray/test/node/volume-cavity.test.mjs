/* The diffracted field in 3D inside a cavity and past it: a segment's field already holds the build-up, so its power is not
   multiplied by it again (SP-118: the Pound-Drever-Hall example read 2.17 MW/cm² where 65.6 W/cm² runs each way) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';

const E = await engine(), BT = await import('../../src/engines/beam-tree.js'), VOL = await import('../../src/engines/volume.js');
const near = (a, b, rel, msg) => assert.ok(Math.abs(a - b) <= rel * Math.abs(b), msg + ': ' + a + ' vs ' + b);
// a flat input coupler and a curved end mirror, lit on resonance by the mode's own beam
const L = 250, R2 = 500, lam = 1064e-6, r1 = 0.99, r2 = 0.999, w0 = Math.sqrt(lam / Math.PI * Math.sqrt(L * (R2 - L)));
const bench = popModel => ({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, fibres: [], elements: [
  { type: 'source', id: 'S', name: 'S', x: -50, y: 0, angle: 0, wavelength: 1064, power: 1, w0, z0: 50, gauss: true, popModel },
  { type: 'mirror', id: 'A', name: 'A', x: 0, y: 0, angle: 0, reflect: 100 * r1 },
  { type: 'mirror', id: 'B', name: 'B', x: L, y: 0, angle: 180, reflect: 100 * r2, R: R2 },
  { type: 'detector', id: 'D', name: 'D', x: 300, y: 0, angle: 180, length: 30 }] });
// the power through a cut of a volume, mW
const through = (s, j) => {
  const M = s.M, r = s.rmax[j]; let p = 0;
  if (s.two) { const h = 2 * r / (M - 1); for (let q = 0; q < M * M; q++) p += s.I[j * M * M + q] * h * h; }
  else for (let i = 0; i < M - 1; i++) p += 0.5 * (s.I[j * M + i] + s.I[j * M + i + 1]) * Math.PI * (((i + 1) / (M - 1)) ** 4 - (i / (M - 1)) ** 4) * r * r;
  return 1e3 * p;
};
for (const model of ['round', '2d']) test('a cavity\u2019s light in 3D is its build-up times the light let in, once (' + model + ')', async () => {
  const B = await openBench(bench(model)); B.trace();
  const srcs = E.EL.allSources(), R = BT.popRun(E.TRACE.lastTrace.beams, srcs), V = VOL.volData(R.segs, E.ST.project.tab, null);
  const P = (1 - r1) / (1 - Math.sqrt(r1 * r2)) ** 2;               // mW each way, on resonance
  // (the first pass, a thirty-thousandth of it, is a segment of its own; so may be the part of the light its line's width leaves incoherent)
  const at = (x, dx) => V.segs.filter(s => Math.abs(s.o[0] - x) < 1 && s.e[0] * dx > 0.9 && E.TRACE.lastTrace.beams[s.i].len > 200 && through(s, 0) > 1), there = at(0, 1), back = at(L, -1);
  assert.ok(there.length && back.length, 'the light each way: ' + there.length + ', ' + back.length);
  near(there.reduce((a, s) => a + s.peak, 0) * 100, 0.2 * P / (Math.PI * w0 * w0), 0.03, 'peak at the flat mirror, W/cm²');
  for (const [way, want] of [[there, P], [back, P * r2]]) for (const f of [0, 0.5, 1]) near(way.reduce((a, s) => a + through(s, Math.round(f * (s.ts.length - 1))), 0), want, 0.03, 'mW through the cut ' + f + ' of the way along');
  // what leaks out of the end mirror is what a detector there reads
  const out = V.segs.filter(s => s.o[0] > L - 1 && s.e[0] > 0.9);
  near(out.reduce((a, s) => a + through(s, 0), 0), P * (1 - r2), 0.03, 'mW past the end mirror');
  near(B.detector('D').mw, P * (1 - r2), 0.03, 'the detector there');
});

test('past a splitter each way\u2019s light in 3D is its share of the laser, on both field engines', async () => {
  for (const popModel of ['round', '2d']) for (const angle of [0, 45]) {
    const B = await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, fibres: [], elements: [
      { type: 'source', id: 'S', name: 'S', x: -50, y: 0, angle: 0, wavelength: 1064, power: 1, w0: 0.5, z0: 50, gauss: true, popModel, pol: 'linear', polAngle: angle },
      { type: 'cube', id: 'P', name: 'P', x: 0, y: 0, angle: 0, size: 20, mode: 'npbs', reflect: 30, coat: { mode: 'custom', R: 0 } }, { type: 'detector', id: 'D', name: 'D', x: 100, y: 0, angle: 180, length: 30 }] });
    B.trace();
    const R = BT.popRun(E.TRACE.lastTrace.beams, E.EL.allSources()), V = VOL.volData(R.segs, E.ST.project.tab, null), last = V.segs.find(s => s.e[0] > 0.9 && s.tb > 60 && s.o[0] > 5);
    near(through(last, 0), B.detector('D').mw, 0.03, popModel + ', polarised at ' + angle + ': mW in 3D against the detector');
  }
});
