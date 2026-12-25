/* The field past slits, against the Fresnel integral over the openings: every fringe as bright as it should be, near and
   far, at Normal and at Fine (SP-196: a slit had four samples at any count of points, so the light past its second dark
   fringe was folded back, and Young's seventh fringe read 0.202 of the middle one for 0.047); and between its samples
   (SP-243, below), and behind a lens (SP-244, at the end). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();
const { popRun } = await import('../../src/engines/beam-tree.js'), { popDiffraction, popScreenPrep } = await import('../../src/engines/diffraction.js');
const LAM = 0.633e-3, W0 = 2;
/* |the integral of exp(-u²/w²) exp(iπ(x-u)²/λz) over the openings|² at each x */
const integral = (x, at, a, z) => { let re = 0, im = 0; const n = 200; for (const c of at) for (let i = 0; i < n; i++) { const u = c + a * ((i + 0.5) / n - 0.5), p = Math.PI * (x - u) ** 2 / (LAM * z), A = Math.exp(-u * u / W0 ** 2); re += A * Math.cos(p); im += A * Math.sin(p); } return re * re + im * im; };
async function past(stop, z, accuracy, lens) {
  const B = await openBench({ format: 'jekray', version: 1, accuracy, light: { rays: false, envelope: false, field: true }, elements: [
    { type: 'source', id: 'S', name: 'S', x: -1, y: 0, angle: 0, wavelength: 633, rays: 3, width: 2, gauss: true, w0: W0, popN: accuracy === 'fine' ? 512 : 256 },
    { type: 'stop', id: 'D', name: 'D', x: 0, y: 0, angle: 0, outer: 25.4, ...stop }, ...(lens ? [lens] : []), { type: 'screen', id: 'C', name: 'C', x: z, y: 0, angle: 180, length: 25.4 }] });
  B.trace();
  const el = E.EL.getEl('C'), J = popScreenPrep(el), R = popRun(E.TRACE.lastTrace.beams, J.srcs, { keep: J.keep }), { leg, b } = R.segs.at(-1);
  return { N: E.EL.getEl('S').popN, leg, len: b.len, G: leg.at(b.len), D: popDiffraction(el, R, { noStrehl: true }) };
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

/* ---------- Read between its samples (SP-243) ----------
   With a slit cut on eight samples or more, at the same count of points, a pattern's own samples are further apart: behind
   the comb below 0.375 mm for 0.198, and a straight line from one to the next put its first order at 6.375 mm. */
const COMB = { shape: 'comb', aperture: 0.1, pitch: 0.2, count: 5 }, COMB_AT = [-0.4, -0.2, 0, 0.2, 0.4];
const line = (x, I) => X => { const i = Math.min(x.length - 2, Math.max(0, Math.floor((X - x[0]) / (x[1] - x[0])))); return I[i] + (I[i + 1] - I[i]) * (X - x[i]) / (x[i + 1] - x[i]); };
const topOf = (f, a, b) => { let v = 0, at = 0; for (let X = a; X <= b; X += 0.0025) { const q = f(X); if (q > v) { v = q; at = X; } } return at; };
/* the worst difference from the integral over |x| < R, as a share of the brightest, one scale for the two */
const worst = (f, want, R) => {
  let a = 0, b = 0, top = 0, e = 0; const pts = Array.from({ length: 1201 }, (_, i) => { const X = R * (i / 600 - 1), p = [f(X), want(X)]; a += p[0] * p[1]; b += p[1] ** 2; top = Math.max(top, p[1]); return p; });
  for (const [g, w] of pts) e = Math.max(e, Math.abs(g / (a / b) - w) / top);
  return e;
};
test('a comb\u2019s first order is where the sum over its slits puts it, short of \u03bbz/p', async () => {
  const want = topOf(X => integral(X, COMB_AT, 0.1, 2000), 5.8, 6.8);
  assert.ok(Math.abs(want - 6.2575) < 0.003, 'the sum: ' + want);
  for (const accuracy of ['normal', 'fine']) {
    const { leg, D } = await past(COMB, 2000, accuracy), P = leg.cut(2000);
    for (const [what, f] of [['profile', line(P.x, P.I)], ['screen\u2019s cut', line(D.cutX.x, D.cutX.I)]]) { const got = topOf(f, 5.8, 6.8); assert.ok(Math.abs(got / want - 1) < 0.005, `${accuracy}, the ${what}: ${got} for ${want}`); }
  }
});
for (const [name, stop, at, a] of [['two slits', { shape: 'double', aperture: 0.05, sep: 0.25 }, [-0.125, 0.125], 0.05], ['a comb', COMB, COMB_AT, 0.1]]) {
  test(name + ': the profile, the screen\u2019s cut and its map between the samples, as the integral has them', async () => {
    for (const accuracy of ['normal', 'fine']) for (const z of [500, 2000]) {
      const { leg, D } = await past(stop, z, accuracy), P = leg.cut(z), want = X => integral(X, at, a, z), R = 2 * LAM * z / a, m = D.map, px = (m.u1 - m.u0) / m.n;
      for (const [what, f] of [['profile', line(P.x, P.I)], ['cut', line(D.cutX.x, D.cutX.I)]]) { const e = worst(f, want, Math.min(R, D.cutX.x.at(-1))); assert.ok(e < 3e-3, `${accuracy}, ${z} mm, ${what}: ${e.toFixed(4)}`); }
      // the map's row through the middle, each pixel the light's mean over its own area, as the integral's is taken (SP-31)
      const mean = X => { let q = 0; for (let k = 0; k < 9; k++) q += want(X + ((k + 0.5) / 9 - 0.5) * px); return q / 9; };
      const mid = m.v.subarray(m.n / 2 * m.n, m.n / 2 * m.n + m.n); let s = 0, t = 0, top = 0, e = 0;
      const w = Array.from(mid, (_, i) => mean(m.u0 + (i + 0.5) * px));
      mid.forEach((v, i) => { s += v * w[i]; t += w[i] ** 2; top = Math.max(top, w[i]); });
      mid.forEach((v, i) => { e = Math.max(e, Math.abs(v / (s / t) - w[i]) / top); });
      assert.ok(e < 0.01, `${accuracy}, ${z} mm, map: ${e.toFixed(4)}`);
    }
  });
}
test('nothing shown is laid out more coarsely than with a quarter of a slit to a sample', async () => {
  for (const [accuracy, N] of [['normal', 256], ['fine', 512]]) for (const [stop, a, z] of [[{ shape: 'slit', aperture: 0.1 }, 0.1, 2000], [{ shape: 'double', aperture: 0.05, sep: 0.25 }, 0.05, 500], [COMB, 0.1, 2000]]) {
    // (its pattern's samples, z on; half as wide as its map, 128 across at Normal and 256 at Fine; its rings, 512; its cuts, by the
    // hundred to its finest fringe, so that a straight line from point to point is the pattern)
    const was = LAM * z / (N * a / 4), half = Math.min(N / 2 * was, 128 * LAM * z / (256 * a / 4)), { leg, D } = await past(stop, z, accuracy), P = leg.cut(z), fringe = LAM * z / (stop.sep + a || (stop.count - 1) * stop.pitch + a || a), what = `${accuracy}, ${stop.shape}: `;
    assert.ok(P.x[1] - P.x[0] <= was * 1.0001, what + 'the profile');
    assert.ok(D.cutX.x[1] - D.cutX.x[0] <= Math.min(was / 4, fringe / 100), what + 'the cut');
    assert.ok((D.map.u1 - D.map.u0) / D.map.n <= 2 * half / (N / 2), what + 'the map');
    assert.ok(D.rho[1] <= half / 511 * 1.0001, what + 'the rings: ' + D.rho[1] + ' for ' + half / 511);
  }
});
test('a slit\u2019s light on samples put between its own is the field\u2019s, across it and up it, and its figures the pattern\u2019s', async () => {
  const { field2Between } = await import('../../src/engines/field2d.js'), { field2LineAt } = await import('../../src/engines/field.js');
  const { G, D } = await past({ shape: 'slit', aperture: 0.1, height: 0.4 }, 2000, 'normal');
  assert.deepEqual([G.ax.sub, G.ay.sub], [8, 8]);
  // (a reach each way whose counts of samples do not divide alike)
  for (const [X, Y] of [[40, 11], [9, 33]]) {
    const g = field2Between(G, X, Y, 700), M = g.N, kx = G.ax.d / g.ax.d, ky = G.ay.d / g.ay.d, I = o => g.re[o] ** 2 + g.im[o] ** 2 + g.re2[o] ** 2 + g.im2[o] ** 2;
    let top = 0, e = 0; for (let o = 0; o < M * M; o++) { assert.ok(Number.isFinite(I(o))); top = Math.max(top, I(o)); }
    for (const j of [0, 3, ky + 1]) { const L = field2LineAt(G, 'x', G.N / 2 + j / ky); for (let i = -g.lit[0]; i < g.lit[0]; i += 5) e = Math.max(e, Math.abs(I((M / 2 + j) * M + M / 2 + i) - L(G.N / 2 + i / kx)) / top); }
    assert.ok(e < 1e-5, 'worst ' + e);
  }
  // the light within a circle, against the pattern's own: sinc² each way (the beam 2 mm, the slit small in it)
  const s2 = q => (q === 0 ? 1 : (Math.sin(Math.PI * q) / (Math.PI * q)) ** 2), fx = 0.1 / (LAM * 2000), wide = 0.4;
  const up = y => { let re = 0, im = 0; for (let i = 0; i < 200; i++) { const v = wide * ((i + 0.5) / 200 - 0.5), p = Math.PI * (y - v) ** 2 / (LAM * 2000), A = Math.exp(-v * v / W0 ** 2); re += A * Math.cos(p); im += A * Math.sin(p); } return re * re + im * im; };
  const h = 0.05, col = Array.from({ length: 2400 }, (_, j) => up((j - 1200) * h)), all = col.reduce((a, b) => a + b, 0) * h / fx;
  let acc = 0, r = 0; const rings = new Float64Array(400);
  for (let j = 0; j < 2400; j++) for (let i = -400; i <= 400; i++) { const q = Math.hypot(i * h, (j - 1200) * h) / h; if (q < 399) { rings[Math.round(q)] += col[j] * s2(i * h * fx) * h * h; } }
  while (acc < 0.5 * all) acc += rings[r++];
  assert.ok(Math.abs(D.ee50 - (r - 0.5) * h) < 0.06, `half the light within ${D.ee50} for ${(r - 0.5) * h}`);
});

/* ---------- Behind a lens (SP-244) ----------
   Past the slits the light meets a real biconvex lens (f = 200 mm, coated to nothing) and goes on to a screen 250 mm from
   its middle. The integral: from each point of each slit a ray to every height through the two spheres (refracted by Snell's
   law), its path and how the rays spread giving the field on the lens's back plane; from there Huygens' sum to the screen.
   Up the page the light is the beam, taken through the lens by its matrices. */
function behindLens(centres, a, d, z2) {
  const k = 2 * Math.PI / LAM, L2 = 0.633 ** 2, R = 206, t = 4, semi = 12.5;
  const n = Math.sqrt(1 + 1.03961212 * L2 / (L2 - 0.00600069867) + 0.231792344 * L2 / (L2 - 0.0200179144) + 1.01046945 * L2 / (L2 - 103.560653));     // N-BK7
  const sphere = (x, z, p, q, zv, r) => { const oz = z - zv - r, b = x * p + oz * q, s = -b - Math.sign(r) * Math.sqrt(b * b - x * x - oz * oz + r * r); return [x + s * p, z + s * q, s, (x + s * p) / r, (oz + s * q) / r]; };
  const bend = (p, q, nx, nz, e) => { let c = -(p * nx + q * nz); if (c < 0) { nx = -nx; nz = -nz; c = -c; } const m = e * c - Math.sqrt(1 - e * e * (1 - c * c)); return [e * p + m * nx, e * q + m * nz]; };
  const ray = (u, th) => {
    const A = sphere(u, 0, Math.sin(th), Math.cos(th), d, R), g = bend(Math.sin(th), Math.cos(th), A[3], A[4], 1 / n), B = sphere(A[0], A[1], g[0], g[1], d + t, -R), w = bend(g[0], g[1], B[3], B[4], n), s = (d + t - B[1]) / w[1];
    return [B[0] + s * w[0], A[2] + n * B[2] + s];
  };
  const h = 0.004, M = Math.floor(semi / h), re = new Float64Array(2 * M + 1), im = new Float64Array(2 * M + 1), nu = 64, K = 400, one = Math.sqrt(2 / Math.PI) / W0;
  let P = 0, Pl = 0;
  for (const c of centres) for (let i = 0; i < nu; i++) {
    const u = c + a * ((i + 0.5) / nu - 0.5), A = Math.exp(-((u / W0) ** 2)) * a / nu, tm = (1.12 * semi + 1) / d, rays = Array.from({ length: K + 1 }, (_, j) => ray(u, tm * (2 * j / K - 1)));
    P += A * A / (a / nu);
    for (let m = -M, j = 1; m <= M; m++) {
      const X = m * h; while (j < K - 2 && rays[j + 1][0] < X) j++;
      let O = 0; for (let e = -1; e < 3; e++) { let l = 1; for (let f = -1; f < 3; f++) if (f !== e) l *= (X - rays[j + f][0]) / (rays[j + e][0] - rays[j + f][0]); O += l * rays[j + e][1]; }
      const g = A * Math.sqrt(6 * tm / K / (rays[j + 2][0] - rays[j - 1][0]) / LAM), ph = k * (O - d - n * t);
      re[m + M] += g * Math.cos(ph); im[m + M] += g * Math.sin(ph);
    }
  }
  for (let m = 0; m <= 2 * M; m++) Pl += (re[m] ** 2 + im[m] ** 2) * h;
  let q = [d, Math.PI * W0 * W0 / LAM];
  const thin = (C, D) => { const e = [C * q[0] + D, C * q[1]], s = e[0] ** 2 + e[1] ** 2; q = [(q[0] * e[0] + q[1] * e[1]) / s, (q[1] * e[0] - q[0] * e[1]) / s]; };
  thin(-(n - 1) / (n * R), 1 / n); q[0] += t; thin(-(n - 1) / R, n); q[0] += z2;
  const up = Math.sqrt(2 / Math.PI) / Math.sqrt(LAM * (q[0] ** 2 + q[1] ** 2) / (Math.PI * q[1]));
  return { power: Pl * one, I: X => { let r = 0, i = 0; for (let m = 0; m <= 2 * M; m++) { const D = X - (m - M) * h, s = k * D * D / (z2 + Math.sqrt(z2 * z2 + D * D)), c = Math.cos(s), v = Math.sin(s); r += re[m] * c - im[m] * v; i += re[m] * v + im[m] * c; } return (r * r + i * i) * h * h / (LAM * z2) * one * up; } };
}
// Each bench: how far off the power and the peak may be, %, and the profile, a share of its brightest. Before SP-196 the comb's
// were 5.06, 2.46, 0.196 / 4.35, 0.07, 0.061 / 1.86, 0.15, 0.031; one slit's 0.57, 0.05, 0.178 / 3.37, 0.45, 0.156; two slits'
// 1.34, 0.17, 0.053 / 3.14, 0.17, 0.033 / 4.09, 0.16, 0.045
for (const [name, stop, at, a, benches] of [
  ['a comb', COMB, COMB_AT, 0.1, [[150, 0.7, 0.2, 0.002], [300, 1.8, 0.12, 0.02], [400, 1.95, 0.15, 0.0305]]],
  ['one slit', { shape: 'slit', aperture: 0.1 }, [0], 0.1, [[150, 0.5, 0.1, 0.001], [700, 0.3, 0.45, 0.004]]],
  ['two slits', { shape: 'double', aperture: 0.05, sep: 0.25 }, [-0.125, 0.125], 0.05, [[150, 1.45, 0.1, 0.003], [300, 1.1, 0.13, 0.002], [400, 0.8, 0.13, 0.002]]]])
  test(name + ' seen through a lens: the power, the peak and the profile are the integral\u2019s, the lens at ' + benches.map(b => b[0]).join(', ') + ' mm', async () => {
    for (const [d, dP, dPk, dI] of benches) {
      const T = behindLens(at, a, d - 2, 248), kept = new Map(), want = X => { const q = Math.round(Math.abs(X) * 1e4); if (!kept.has(q)) kept.set(q, T.I(q / 1e4)); return kept.get(q); };
      const { leg, D, len } = await past(stop, d + 250, 'normal', { type: 'lens', id: 'L', name: 'L', x: d, y: 0, angle: 0, diameter: 25, surfaces: [{ R: 206, coat: { mode: 'custom', R: 0 } }, { R: -206, coat: { mode: 'custom', R: 0 } }], gaps: [4], materials: [{ glass: 'N-BK7' }] });
      let top = 0; for (let X = 0; X <= 3; X += 0.01) top = Math.max(top, want(X));
      const P = leg.cut(len), f = line(P.x, P.I); let s = 0, t = 0, e = 0;
      for (let i = -120; i <= 120; i++) { const X = i / 100; s += f(X) * want(X); t += want(X) ** 2; }
      for (let i = -120; i <= 120; i++) e = Math.max(e, Math.abs(f(i / 100) * t / s - want(i / 100)) / top);
      const got = [100 * (D.power / T.power - 1), 100 * (D.peak / top - 1), e];
      assert.ok(Math.abs(got[0]) < dP && Math.abs(got[1]) < dPk && e < dI, `lens at ${d}: power ${got[0].toFixed(2)}%, peak ${got[1].toFixed(2)}%, profile ${e.toFixed(4)}`);
    }
  });
