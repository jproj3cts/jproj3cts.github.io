/* The diffracted field in 3D holds the light's own power: across each cut of each beam, its irradiance added up is the
   power that is there, worked out by hand. The field already carries a cavity's build-up, and a 2D field its amplitude:
   either counted again made a Fabry-Perot thirty thousand times too bright, and an unpolarised beam half as bright (SP-274). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openBench, engine } from '../../headless.mjs';

const E = await engine(), BT = await import('../../src/engines/beam-tree.js'), VOL = await import('../../src/engines/volume.js');
/* mW across the middle cut of each segment's volume */
async function cuts(bench) {
  const B = await openBench({ format: 'jekray', version: 1, ...bench, light: { rays: false, envelope: false, field: true } });
  B.trace();
  const segs = BT.popRun(E.TRACE.lastTrace.beams, BT.popSources(), {}).segs, V = VOL.volData(segs, null, [-2000, -2000, 2000, 2000]);
  return { V, list: V.segs.map(s => {
    const M = s.M, j = s.ts.length >> 1, rm = s.rmax[j];
    let P = 0;
    if (s.two) {
      // (a map's points packed towards the axis as the cut asks: volAxis)
      const k = s.pack[j], X = Array.from({ length: M }, (_, i) => { const x = 2 * i / (M - 1) - 1; return rm * (k > 0 ? Math.sinh(k * x) / Math.sinh(k) : x); }), w = X.map((_, i) => 0.5 * (X[Math.min(M - 1, i + 1)] - X[Math.max(0, i - 1)]));
      for (let q = 0; q < M * M; q++) P += s.I[j * M * M + q] * w[Math.floor(q / M)] * w[q % M];
    }
    else for (let i = 0; i < M - 1; i++) { const a = (i / (M - 1)) ** 2 * rm, b = ((i + 1) / (M - 1)) ** 2 * rm; P += (s.I[j * M + i] + s.I[j * M + i + 1]) / 2 * Math.PI * (b * b - a * a); }
    const b = segs.find(q => q.i === s.i).b;
    return { x: b.x0, dx: Math.round(b.dx), end: b.endEl, mW: P * 1e3 };
  }) };
}
const near = (got, want, tol, what) => assert.ok(Math.abs(got / want - 1) < tol, `${what}: ${got} mW, by hand ${want}`);
const laser = o => ({ type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 633, gauss: true, w0: 1, width: 2, rays: 1, power: 1, ...o });
const screen = { type: 'screen', id: 'D', name: 'D', x: 60, y: 0, angle: 180, length: 20 };

test('a Fabry-Perot: the light inside, through and back', async () => {
  const { list } = await cuts(JSON.parse(readFileSync(new URL('../../../demos/fabry-perot.jekray', import.meta.url))));
  // The laser's waist (0.3 mm) on the cavity's (0.2244 mm, a flat and an R = 500 mm mirror 250 mm apart): of its radial modes the even
  // ones resonate together (each is a quarter turn a pass behind the one before), 1/(1 + r^2) of the light, r = (w^2 - c^2)/(w^2 + c^2)
  const c2 = 633e-6 * 250 / Math.PI, r = (0.09 - c2) / (0.09 + c2), even = 1 / (1 + r * r), T1 = 0.01, T2 = 0.001;
  const on = even * T1 / (1 - Math.sqrt((1 - T1) * (1 - T2))) ** 2;
  const most = (x, dx) => Math.max(...list.filter(s => s.x === x && s.dx === dx).map(s => s.mW));
  near(most(0, 1), on, 0.02, 'on its way out to the end mirror');
  near(most(250, -1), on * (1 - T2), 0.02, 'on its way back');
  near(most(250, 1), on * T2, 0.02, 'through the end mirror');
  near(most(0, -1), 1 - on * T2, 0.02, 'back from the input coupler');
});

test('a beam through a slit: unpolarised, in the 2D field', async () => {
  const { list } = await cuts({ elements: [laser({ rays: 7, pol: 'none' }), { type: 'stop', id: 'I', name: 'I', x: -20, y: 0, angle: 0, shape: 'slit', aperture: 1 }, screen] });
  near(list.filter(s => s.x === -60).reduce((a, s) => a + s.mW, 0), 1, 0.01, 'before it');
  near(list.filter(s => s.x === -20).reduce((a, s) => a + s.mW, 0), 0.6827, 0.03, 'after it, erf(1/sqrt 2)');
});

test('a plain beam and its return at a slant', async () => {
  for (const pol of ['s', 'none']) {
    const { list } = await cuts({ elements: [laser({ pol }), { type: 'mirror', id: 'M', name: 'M', x: 0, y: 0, angle: 135, length: 25, reflect: 60 }, { ...screen, x: 0, y: 60, angle: -90 }] });
    near(list.filter(s => s.x === -60).reduce((a, s) => a + s.mW, 0), 1, 0.01, pol + ', before the mirror');
    near(Math.max(...list.filter(s => s.x !== -60 && !s.dx).map(s => s.mW)), 0.6, 0.01, pol + ', after it');
  }
});

test('a slit before a Michelson: what the light that interferes holds', async () => {
  const J = JSON.parse(readFileSync(new URL('../../../demos/michelson.jekray', import.meta.url)));
  J.elements.push({ type: 'stop', id: 'I', name: 'slit', x: -45, y: 0, angle: 0, shape: 'slit', aperture: 0.3 });
  const { list } = await cuts(J), w = J.elements.find(e => e.type === 'source').w0, erf = 2 / Math.sqrt(Math.PI) * [...Array(1000)].reduce((a, _, i) => a + Math.exp(-(((i + 0.5) / 1000 * 0.15 * Math.SQRT2 / w) ** 2)) / 1000, 0) * 0.15 * Math.SQRT2 / w;
  near(list.find(s => s.x === -45 && s.dx === 1).mW, erf, 0.02, 'past the slit');
  // equal arms: all of it to the screen, less the faces' few thousandths and the slit's pattern past the cube's edges, 6.35 mm
  // either side, on its last way through: of sinc^2 beyond m of its zeros, 1 / (pi^2 m)
  const at = n => J.elements.find(e => e.name === n), arm = Math.abs(at('Moving mirror').x - at('50/50 cube').x), m = 6.35 * 0.3 / (633e-6 * (45 + 2 * arm + 6.35));
  near(Math.max(...list.filter(s => s.dx === 0 && s.end === 'er75ll60').map(s => s.mW)), erf * (1 - 1 / (Math.PI ** 2 * m)), 0.03, 'both arms together on the screen');
});
