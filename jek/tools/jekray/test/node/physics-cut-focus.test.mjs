/* Physics regressions: a Gaussian beam cut by a hard stop and brought to a focus (US-220 to US-222, US-229), its screen's figures
   against the closed form: the stop's own field carried on in one quadratic step, by the bench's A and B from the stop to
   the screen. The irradiance is its Hankel transform; the MTF is that field's overlap with itself slid across, so it ends
   at 2a / (lambda B); the Strehl ratio is the peak against the most any extra curvature at the last surface would give. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();                                       // first: the page's stand-ins, then the modules in order
const { popScreenPrep, popDiffraction, diffFns } = await import('../../src/engines/diffraction.js');
const { popRun } = await import('../../src/engines/beam-tree.js');
const { besselJ0 } = await import('../../src/core/special.js');

const LAM = 632.8e-6, W0 = 2, XS = 50, XL = 100, T = 3, N_BK7 = 1.51509;
async function read(elements) {
  const B = await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, elements });
  B.trace();
  const el = E.ST.project.elements.find(e => e.id === 'sc'), job = popScreenPrep(el);
  return popDiffraction(el, popRun(E.TRACE.lastTrace.beams, job.srcs, { keep: job.keep }));
}
const src = o => ({ type: 'source', id: 's', x: 0, y: 0, angle: 0, wavelength: 632.8, gauss: true, w0: W0, ...o });
const stop = (d, o) => ({ type: 'stop', id: 'st', x: XS, y: 0, angle: 0, aperture: d, ...o });
const lens = { type: 'lens', id: 'l', x: XL, y: 0, angle: 0, thickness: T, surfaces: [{ R: 206, coat: { mode: 'bare' } }, { R: -206, coat: { mode: 'bare' } }], materials: [{ glass: 'N-BK7' }] };
const screen = x => ({ type: 'screen', id: 'sc', x, y: 0, angle: 180, mtfFreq: 50 });
const bench = ({ d, x = 300.61, stopIs, ...o }) => read([src(o), stop(d, stopIs), lens, screen(x)]);

// the bench's own A, B from the stop to the lens's last face, by its faces and gaps, and on to a screen L beyond with a curvature P more
const mul = (m, [a, b, c, d]) => [m[0] * a + m[1] * c, m[0] * b + m[1] * d, m[2] * a + m[3] * c, m[2] * b + m[3] * d];
const gap = t => [1, t, 0, 1], power = p => [1, 0, -p, 1], F = (N_BK7 - 1) / 206;
const LAST = mul(power(F), mul(gap(T / N_BK7), mul(power(F), gap(XL - T / 2 - XS))));
const toScreen = (x, P = 0) => mul(gap(x - XL - T / 2), mul(power(P), LAST));
function theory(d, x) {
  const a = d / 2, n = 500, r = Array.from({ length: n }, (_, i) => (i + 0.5) * a / n), M = toScreen(x), lb = LAM * M[1];
  const I = (rho, [A, B]) => {
    let c = 0, s = 0;
    for (const q of r) { const g = Math.exp(-q * q / (W0 * W0)) * q * besselJ0(2 * Math.PI * q * rho / (LAM * B)), p = Math.PI * A * q * q / (LAM * B); c += g * Math.cos(p); s += g * Math.sin(p); }
    return (c * c + s * s) * (2 * Math.PI * a / n / (LAM * B)) ** 2;
  };
  let ideal = 0, peak = 0;
  for (let i = -1500; i <= 1500; i++) { const Q = toScreen(x, i * 1e-5); if (Math.abs(Q[1]) > 60) ideal = Math.max(ideal, I(0, Q)); }
  const at = rho => I(rho, M), step = 0.02 * lb / d;
  for (let i = 0; i < 200; i++) peak = Math.max(peak, at(i * step));
  let k = 0; for (let i = 0; i < 400; i++) if (at(i * step) >= peak * Math.exp(-2)) k = i;
  let lo = k * step, hi = lo + step; for (let i = 0; i < 30; i++) { const m = 0.5 * (lo + hi); if (at(m) >= peak * Math.exp(-2)) lo = m; else hi = m; }
  const m = 240, h = d / m;
  const over = nu => {
    const s = lb * nu; let c = 0, q = 0;
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
      const X = (i + 0.5) * h - a, Y = (j + 0.5) * h - a, p = X + s / 2, t = X - s / 2;
      if (p * p + Y * Y < a * a && t * t + Y * Y < a * a) { const g = Math.exp(-(p * p + t * t + 2 * Y * Y) / (W0 * W0)), f = 2 * Math.PI * M[0] * X * s / lb; c += g * Math.cos(f); q += g * Math.sin(f); }
    }
    return Math.hypot(c, q);
  };
  const all = over(0);
  return { strehl: peak / ideal, w: lo, cutoff: d / Math.abs(lb), mtf: nu => over(nu) / all };
}
const close = (a, b, tol, what) => assert.ok(Math.abs(a / b - 1) < tol, `${what}: ${a} against ${b}`);
const GRIDS = [{ popN: 256 }, { popN: 1024 }, { popN: 256, popModel: '2d' }, { popN: 512, popModel: '2d' }];
const name = (d, x, g) => `${d} mm stop, screen at ${x}, ${g.popModel || 'round'} ${g.popN}`;

// (within 0.02: 256 samples round the edge of the opening a little, which lifts the curve near no frequency at all)
test('a stopped Gaussian beam\'s MTF is its pupil\'s overlap with itself: the same cut-off at every accuracy, and nothing past it', async () => {
  // (the even pupil's own: 0.404 of the way to the cut-off, 7.9 lp/mm here, for the 1 mm stop of the visit)
  for (const [d, x] of [[1, 300.61], [2, 300.61], [4, 300.61], [6, 300.61], [1, 280], [2, 280]]) {
    const want = theory(d, x);
    for (const g of d === 1 ? GRIDS : GRIDS.slice(0, 3).concat(d === 4 ? [GRIDS[3]] : [])) {
      const D = await bench({ d, x, ...g }), what = name(d, x, g);
      close(D.cutoff, want.cutoff, 0.003, what + ': cut-off');
      assert.equal(D.mtfAt(want.cutoff * 1.01), 0, what); assert.equal(D.mtfAt(1000), 0, what);
      for (const q of [0.1, 0.25, 0.5, 0.75, 0.9]) assert.ok(Math.abs(D.mtfAt(q * want.cutoff) - want.mtf(q * want.cutoff)) < 0.02, `${what}, ${q} of the cut-off: ${D.mtfAt(q * want.cutoff)} against ${want.mtf(q * want.cutoff)}`);
      assert.ok(Math.abs(want.mtf(D.mtf50) - 0.5) < 0.015, `${what}: falls to a half at ${D.mtf50}, where it is ${want.mtf(D.mtf50)}`);
    }
  }
});
test('its Strehl ratio is at most 1 and the same to a percent on every grid, round and 2D', async () => {
  for (const [d, x] of [[1, 300.61], [2, 300.61], [4, 300.61], [1, 280], [2, 280]]) {
    const want = theory(d, x).strehl;
    for (const g of d === 1 && x > 300 ? [...GRIDS, { popN: 1024, popModel: '2d' }] : GRIDS.slice(0, 3)) {
      const D = await bench({ d, x, ...g });
      assert.ok(D.strehl <= 1, `${name(d, x, g)}: ${D.strehl}`); close(D.strehl, want, 0.01, name(d, x, g) + ': Strehl');
    }
  }
  // an evenly lit beam 1 mm wide with the screen beyond its focus read 1.05
  for (const g of GRIDS) for (const x of [150, 151, 153, 156]) {
    const D = await read([src({ gauss: false, width: 1, softAuto: false, soft: 0, ...g }), { type: 'lens', id: 'l', x: 100, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] }, screen(x)]);
    assert.ok(D.strehl > 0.5 && D.strehl <= 1, `an even 1 mm beam, screen at ${x}, ${g.popModel || 'round'} ${g.popN}: ${D.strehl}`);
  }
});
test('its radius is where it falls to 1/e^2 of the peak, the same on every grid, and a Gaussian\'s own radius is unchanged', async () => {
  for (const [d, x] of [[1, 300.61], [2, 300.61], [4, 300.61], [1, 280]]) {
    const want = theory(d, x).w;
    for (const g of GRIDS.slice(0, d === 1 ? 4 : 3)) { const D = await bench({ d, x, ...g }); assert.equal(D.wEdge, true); close(D.wx, want, 0.01, name(d, x, g)); close(D.wy, want, 0.01, name(d, x, g)); }
  }
  for (const g of GRIDS.slice(0, 3)) {
    const D = await read([src(g), lens, screen(300.61)]);
    assert.equal(D.wEdge, false); assert.equal(D.cutoff, null);
    close(D.wx, 0.0204, 0.02, 'uncut'); assert.equal(D.mtfAt(1000), 0);
    close(D.mtfAt(20), Math.exp(-0.5 * (Math.PI * D.wx * 20) ** 2), 0.01, 'a Gaussian\'s MTF');
  }
});
test('a slit cuts off one way only, and a stop decides a ray fan\'s aperture however few rays pass it', async () => {
  const s = await bench({ d: 1, stopIs: { shape: 'slit', height: 0 }, popN: 256 }), t = await bench({ d: 1, stopIs: { shape: 'slit', height: 0.5 }, popN: 256 });
  const cut = theory(1, 300.61).cutoff;
  close(s.cutoff, cut, 0.003, 'across the slit'); assert.equal(s.cutoffY, null);
  close(t.cutoff, cut, 0.003, 'across it'); close(t.cutoffY, cut / 2, 0.003, 'up it'); assert.equal(t.mtfAtY(0.51 * cut), 0);
  for (const rays of [5, 41]) close((await bench({ d: 1, gauss: false, width: 4, rays, popN: 256 })).cutoff, cut, 0.01, rays + ' rays');
});
test('a cone well inside a lens keeps its own aperture: the lens\'s rim, far outside the light, sets nothing', async () => {
  for (const g of [{ popN: 256 }, { popN: 256, popModel: '2d' }]) {
    const lens50 = { type: 'lens', id: 'l', x: 100, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [5], materials: [{ glass: 'N-BK7' }] };
    const D = await read([src({ gauss: false, width: 0, divergence: 1.2, rays: 41, ...g }), lens50, screen(199)]);
    // (the source 100 mm out images about 1:1: the cone out is near the cone in, 0.6 degrees either side, and nowhere near the rim's 0.13)
    assert.ok(D.NA > 0.0095 && D.NA < 0.0115, 'NA ' + D.NA);
    close(D.cutoff, 2 * D.NA / LAM, 1e-6, 'cut-off'); close(D.cutoffY, 2 * D.NA / LAM, 1e-6, 'and up');
  }
});
test('an evenly lit stop sets its own NA, Airy radius and cut-off, whatever the beam\'s width and rays (US-229)', async () => {
  // (a 1 mm stop at a thin lens of f 200: NA a/f, first zero 0.61 lambda/NA, cut-off 2 NA/lambda)
  const f = 200, thin = { type: 'lens', id: 'l', x: 100, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 2 * f * (N_BK7 - 1) }, { R: -2 * f * (N_BK7 - 1) }], gaps: [0.01], materials: [{ glass: 'N-BK7' }] };
  for (const g of [{ popN: 256 }, { popN: 256, popModel: '2d' }]) for (const width of [1.5, 3.2, 4, 4.9, 8]) for (const rays of width === 4 ? [5, 11, 17] : [11]) {
    const D = await read([src({ gauss: false, width, pattern: 'hex', rays, ...g }), stop(1, { x: 99 }), thin, screen(100 + f)]), what = `${width} mm wide, ${rays} rays across, ${g.popModel || 'round'}`;
    close(D.NA, 0.0025, 0.01, what + ': NA'); close(D.airy, 0.1544, 0.01, what + ': Airy radius');
    close(D.cutoff, 7.9, 0.01, what + ': cut-off'); close(D.cutoffY, 7.9, 0.01, what + ': cut-off up');
    if (g.popModel) continue;                              // (its rings, averaged off a square grid, are too coarse to read a zero from)
    let zero = NaN; for (let i = D.rho.findIndex(r => r > 0.08); i < D.psf.length - 1; i++) if (D.psf[i] < D.psf[i - 1] && D.psf[i] <= D.psf[i + 1]) { zero = D.rho[i]; break; }
    close(zero, 0.1544, 0.03, what + ': the first zero drawn');
  }
});
test('the figures say so where the curve was still up when the samples gave out', () => {
  const D = diffFns({ freq: [0, 1, 2], mtf: [1, 0.8, 0.6], mtfY: [1, 0.8, 0.6], cutoff: null, cutoffY: null, mtfOpen: true });
  assert.equal(D.mtfAt(3), null); assert.ok(Math.abs(D.mtfAt(1.5) - 0.7) < 1e-12);
});
