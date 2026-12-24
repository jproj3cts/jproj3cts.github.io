/* The field past slits, against the Fresnel integral over the openings: every fringe as bright as it should be, near and
   far, at Normal and at Fine (SP-196: a slit had four samples at any count of points, so the light past its second dark
   fringe was folded back, and Young's seventh fringe read 0.202 of the middle one for 0.047). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();
const { popRun } = await import('../../src/engines/beam-tree.js'), { popDiffraction, popScreenPrep } = await import('../../src/engines/diffraction.js');
const LAM = 0.633e-3, W0 = 2;
/* |the integral of exp(-u²/w²) exp(iπ(x-u)²/λz) over the openings|² at each x */
const integral = (x, at, a, z) => { let re = 0, im = 0; const n = 200; for (const c of at) for (let i = 0; i < n; i++) { const u = c + a * ((i + 0.5) / n - 0.5), p = Math.PI * (x - u) ** 2 / (LAM * z), A = Math.exp(-u * u / W0 ** 2); re += A * Math.cos(p); im += A * Math.sin(p); } return re * re + im * im; };
async function past(stop, z, accuracy) {
  const B = await openBench({ format: 'jekray', version: 1, accuracy, light: { rays: false, envelope: false, field: true }, elements: [
    { type: 'source', id: 'S', name: 'S', x: -1, y: 0, angle: 0, wavelength: 633, rays: 3, width: 2, gauss: true, w0: W0, popN: accuracy === 'fine' ? 512 : 256 },
    { type: 'stop', id: 'D', name: 'D', x: 0, y: 0, angle: 0, outer: 25.4, ...stop }, { type: 'screen', id: 'C', name: 'C', x: z, y: 0, angle: 180, length: 25.4 }] });
  B.trace();
  const el = E.EL.getEl('C'), J = popScreenPrep(el), R = popRun(E.TRACE.lastTrace.beams, J.srcs, { keep: J.keep });
  return { N: E.EL.getEl('S').popN, G: R.segs.at(-1).leg.at(z), D: popDiffraction(el, R, { noStrehl: true }) };
}
for (const [accuracy, N] of [['normal', 256], ['fine', 512]]) {
  test('Young\u2019s fringes on a screen, the first nine as the integral has them: ' + accuracy, async () => {
    const at = [-0.125, 0.125], z = 500, m = LAM * z / 0.25, { D, N: n } = await past({ shape: 'double', aperture: 0.05, sep: 0.25 }, z, accuracy);
    assert.equal(n, N);
    const { x, I } = D.cutX, top = Math.max(...I), mid = integral(0, at, 0.05, z);
    for (let k = 1; k <= 9; k++) {
      let got = 0, want = 0;
      for (let i = 0; i < x.length; i++) if (Math.abs(x[i] - k * m) < 0.35) { got = Math.max(got, I[i] / top); want = Math.max(want, integral(x[i], at, 0.05, z) / mid); }
      assert.ok(Math.abs(got - want) < 1e-3, `fringe ${k}: ${got.toFixed(4)} for ${want.toFixed(4)}`);
    }
  });
  test('and the light close behind them, 10 to 40 mm on, sample by sample: ' + accuracy, async () => {
    for (const z of [10, 20, 40]) {
      const { G, N: n } = await past({ shape: 'double', aperture: 0.05, sep: 0.25 }, z, accuracy), a = [], b = [];
      for (let i = 0; i < n; i++) { const o = n / 2 * n + i; a.push(G.re[o] ** 2 + G.im[o] ** 2 + G.re2[o] ** 2 + G.im2[o] ** 2); b.push(integral((i - n / 2) * G.ax.d, [-0.125, 0.125], 0.05, z)); }
      const k = a.reduce((s, v, i) => s + v * b[i], 0) / b.reduce((s, v) => s + v * v, 0), top = k * Math.max(...b), worst = Math.max(...a.map((v, i) => Math.abs(v - k * b[i]) / top));
      assert.ok(worst < 0.05, `${z} mm on: ${worst.toFixed(3)} of the brightest out`);
    }
  });
}
test('the word that the light fills its grid, and that more points help, comes at Normal and goes at Fine', async () => {
  assert.deepEqual((await past({ shape: 'double', aperture: 0.05, sep: 0.25 }, 500, 'normal')).D.full, ['D']);
  assert.deepEqual((await past({ shape: 'double', aperture: 0.05, sep: 0.25 }, 500, 'fine')).D.full, []);
});
/* The one measure of the pattern's width was the geometric mean of its two widths, said as the width (SP-199) */
test('the width at half maximum is measured each way: behind one slit 0.886 \u03bbz/a in the plane, the laser\u2019s own out of it, and the mean of the two says so', async () => {
  const O = await import('../../src/ui/optimise.js'), a = 0.1, z = 1000;
  await past({ shape: 'slit', aperture: a }, z, 'normal');
  const el = E.EL.getEl('C'), read = k => O.metricRaw(el, k), named = k => O.METRICS.find(m => m.key === k).label;
  const x = 0.8859 * LAM * z / a, y = W0 * Math.sqrt(1 + (LAM * (z + 1) / (Math.PI * W0 ** 2)) ** 2) * Math.sqrt(2 * Math.log(2));
  assert.ok(Math.abs(read('fwhmx') / x - 1) < 0.01, `in the plane ${read('fwhmx')} for ${x}`);
  assert.ok(Math.abs(read('fwhmy') / y - 1) < 0.01, `out of it ${read('fwhmy')} for ${y}`);
  assert.ok(Math.abs(read('fwhm') / Math.sqrt(read('fwhmx') * read('fwhmy')) - 1) < 1e-9);
  assert.match(named('fwhmx'), /in the bench plane/); assert.match(named('fwhmy'), /out of the plane/); assert.match(named('fwhm'), /mean of the two/);
});
