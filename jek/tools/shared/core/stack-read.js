import { METAL_W, absorbTilt, filmBC, hasFilm, layerK, layerN } from './coatings.js';

/* ==========================================================================
   One stack read at many wavelengths and angles, for the figures of a coating (core/film-band.js), which take thousands
   of readings of it, and a tolerance run's, which take them of thousands of stacks. The model is core/coatings.js's, step for
   step, so that every reading is stackR's to twelve figures and more (shared/test/film-band.test.mjs): what is saved is only what
   is the same from one reading, or one layer, to the next, and the time a browser takes over a sine and a cosine, most of
   what a reading is, which are worked out together here (sinCos). A stack of no metal has matrices [[C, iX], [iY, C]] with C, X and Y
   real, and so has their product: four real numbers for each polarisation, where filmBC carries eight; a layer's phase is
   one for s and p; and the layers of one material share their index, angle and admittances. A stack with a film in it (its index and
   absorption by wavelength) is taken as filmBCof takes it, from the substrate outwards (filmReader).
   stackReader(layers, spec, nsAt) gives at(nm, ci), the reflectance (0 to 1) for the polarisation judged, not a number
   where the substrate has no index; and, after it, at.T, the transmittance into the substrate at the same place, and
   where the mean of s and p is judged, each one's own: at.s, at.p, at.Ts, at.Tp. And at.a, what they are made of, nine numbers: n and d
   of s, r = n / d (n = η₀B − C, d = η₀B + C, a real and an imaginary part each), of p the same, each times the cosines on either side, so that
   nothing in them grows without end at grazing light; and τ, T = τ / |d|² for either.
   ========================================================================== */
/* the sine and the cosine of x together, into out: the nearest quarter turn taken off, in two parts so that nothing is lost, and the series for each over
   the eighth of a turn left either way (fdlibm's coefficients): each within 1 in 10^16 or so. Past 10^5 the built-in ones */
export function sinCos(x, out) {
  if (!(x < 1e5 && x > -1e5)) { out[0] = Math.sin(x); out[1] = Math.cos(x); return; }
  const k = Math.floor(x * 0.6366197723675814 + 0.5), y = (x - k * 1.57079632673412561417) - k * 6.07710050650619224932e-11, z = y * y;
  const s = y + y * z * (-1.66666666666666324348e-1 + z * (8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)))));
  const h = 0.5 * z, u = 1 - h, c = u + ((1 - u - h) + z * z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 - z * 1.13596475577881948265e-11))))));
  const q = k & 3;
  if (q === 0) { out[0] = s; out[1] = c; } else if (q === 1) { out[0] = c; out[1] = -s; } else if (q === 2) { out[0] = -s; out[1] = -c; } else { out[0] = -c; out[1] = s; }
}
export function stackReader(layers, spec, nsAt) {
  const { n0, pol } = spec, s = pol !== 'p', p = pol !== 's', both = s && p, end = powerOf(), sc = new Float64Array(2);
  if (hasFilm(layers)) return filmReader(layers, spec, nsAt, end);
  if (layers.some(L => L.metal)) {
    const at = (nm, ci) => {
      const ns = nsAt(nm);
      if (Number.isNaN(ns)) return (at.T = NaN);
      let R = 0, T = 0;
      for (const q of both ? ['s', 'p'] : [pol]) {
        const { Br, Bi, Cr, Ci, e0, es } = filmBC(layers, n0, ns, ci, nm, q);
        const c0 = Math.sqrt(Math.max(1e-12, 1 - (1 - ci * ci))), cs = Math.hypot(es[2], es[3]), Rq = end.power(Br, Bi, Cr, Ci, e0, at.a, q === 's' ? 0 : 4, q === 's' ? 1 : c0 * cs), Tq = end.dd ? 4 * e0 * es[0] / end.dd : 0;
        R += Rq; T += Tq; at[q] = Rq; at['T' + q] = Tq; at.a[8] = es[2] ? 4 * n0 * ns * c0 * es[2] : 0;
      }
      at.T = both ? T / 2 : T;
      return both ? R / 2 : R;
    };
    at.T = at.s = at.p = at.Ts = at.Tp = 0; at.a = new Float64Array(9);
    return at;
  }
  // the materials, once each, and every layer's by its number
  const mats = [], names = new Map(), n = layers.length, of = new Int32Array(n), d = new Float64Array(n);
  layers.forEach((L, j) => { const k = L.n + '|' + (L.mat || ''); if (!names.has(k)) { names.set(k, mats.length); mats.push(L); } of[j] = names.get(k); d[j] = L.d; });
  const m = mats.length, N = new Float64Array(m), K = new Float64Array(m), Ct = new Float64Array(m), Es = new Float64Array(m), Ep = new Float64Array(m);
  let last = NaN, ns = NaN; const a = new Float64Array(9);
  const at = (nm, ci) => {
    if (nm !== last) { last = nm; ns = nsAt(nm); for (let k = 0; k < m; k++) { N[k] = layerN(mats[k], nm); K[k] = 2 * Math.PI * N[k]; } }
    if (Number.isNaN(ns)) return (at.T = NaN);
    const sin0 = Math.sqrt(Math.max(0, 1 - ci * ci)) * n0;
    for (let k = 0; k < m; k++) {
      const q = 1 - (sin0 / N[k]) * (sin0 / N[k]);
      if (q >= 0) { const c = Math.sqrt(Math.max(1e-12, q)); Ct[k] = c; Es[k] = N[k] * c; Ep[k] = N[k] / c; }
      else { const b = Math.sqrt(-q); Ct[k] = -b; Es[k] = N[k] * b; Ep[k] = N[k] / b; }              // (past its critical angle: said by the sign)
    }
    let a11 = 1, a12 = 0, a21 = 0, a22 = 1, b11 = 1, b12 = 0, b21 = 0, b22 = 1;
    for (let j = 0; j < n; j++) {
      const k = of[j], ct = Ct[k];
      let c, xs, ys, xp, yp;
      if (ct > 0) { sinCos(K[k] * d[j] * ct / nm, sc); const sn = sc[0]; c = sc[1]; xs = sn / Es[k]; ys = Es[k] * sn; xp = sn / Ep[k]; yp = Ep[k] * sn; }
      else { const ph = K[k] * d[j] * -ct / nm, sh = Math.sinh(ph); c = Math.cosh(ph); xs = sh / Es[k]; ys = -Es[k] * sh; xp = -sh / Ep[k]; yp = Ep[k] * sh; }
      if (s) { const t = a11 * c - a12 * ys, u = a21 * c + a22 * ys; a12 = a11 * xs + a12 * c; a22 = -a21 * xs + a22 * c; a11 = t; a21 = u; }
      if (p) { const t = b11 * c - b12 * yp, u = b21 * c + b22 * yp; b12 = b11 * xp + b12 * c; b22 = -b21 * xp + b22 * c; b11 = t; b21 = u; }
    }
    // the two media (filmAdmit): beyond the substrate's critical angle its admittance is imaginary
    const q = 1 - (sin0 / ns) * (sin0 / ns), q0 = 1 - (sin0 / n0) * (sin0 / n0), c0 = Math.sqrt(Math.max(1e-12, q0));
    const cs = q >= 0 ? Math.sqrt(Math.max(1e-12, q)) : Math.sqrt(-q);
    let R = 0;
    if (s) R = at.s = q >= 0 ? end.power(a11, a12 * (ns * cs), a22 * (ns * cs), a21, n0 * c0, a, 0, 1) : end.power(a11 - a12 * (-ns * cs), 0, 0, a21 + a22 * (-ns * cs), n0 * c0, a, 0, 1);
    if (p) R += at.p = q >= 0 ? end.power(b11, b12 * (ns / cs), b22 * (ns / cs), b21, n0 / c0, a, 4, c0 * cs) : end.power(b11 - b12 * (ns / cs), 0, 0, b21 + b22 * (ns / cs), n0 / c0, a, 4, c0 * cs);
    if (both) R /= 2;
    a[8] = q >= 0 ? 4 * n0 * ns * c0 * cs : 0;
    at.T = 1 - R;
    return R;
  };
  at.T = at.s = at.p = at.Ts = at.Tp = 0; at.a = a;
  return at;
}
/* the same of a stack with a film in it. A layer's kind at a wavelength and an angle: 0 a plain index, 1 a film that absorbs nothing there,
   2 either past its critical angle, 3 a film that absorbs, 4 a metal */
function filmReader(layers, { n0, pol }, nsAt, end) {
  const mats = [], names = new Map(), n = layers.length, of = new Int32Array(n), d = new Float64Array(n);
  layers.forEach((L, j) => { const k = L.metal ? 'metal ' + L.metal : L.mat || L.n; if (!names.has(k)) { names.set(k, mats.length); mats.push(L); } of[j] = names.get(k); d[j] = L.d; });
  const m = mats.length, kind = new Int8Array(m), N = new Float64Array(m), Kn = new Float64Array(m), Ct = new Float64Array(m), Es = new Float64Array(m), Ep = new Float64Array(m), w = new Float64Array(4), W = new Float64Array(6 * m);
  const s = pol !== 'p', p = pol !== 's', TWO = 2 * Math.PI, sc = new Float64Array(2);
  let last = NaN, ns = NaN; const a = new Float64Array(9);
  const at = (nm, ci) => {
    if (nm !== last) { last = nm; ns = nsAt(nm); for (let k = 0; k < m; k++) { N[k] = layerN(mats[k], nm); Kn[k] = layerK(mats[k], nm); } }
    if (Number.isNaN(ns)) return (at.T = at.s = at.p = at.Ts = at.Tp = NaN);
    const sin0 = Math.sqrt(Math.max(0, 1 - ci * ci)) * n0, square = ci === 1, doS = s || square, doP = p && !square;
    for (let k = 0; k < m; k++) {
      const L = mats[k], nr = N[k];
      if (L.metal || L.mat && Kn[k] > 0) {
        const t = L.metal ? METAL_W : w, o = 6 * k; kind[k] = L.metal ? 4 : 3;
        absorbTilt(t, nr, -Kn[k], sin0, 's'); W[o] = t[0]; W[o + 1] = t[1]; W[o + 2] = t[2]; W[o + 3] = t[3];
        if (doP) { absorbTilt(t, nr, -Kn[k], sin0, 'p'); W[o + 4] = t[2]; W[o + 5] = t[3]; }
        continue;
      }
      const q = 1 - (sin0 / nr) * (sin0 / nr);
      if (q >= 0) { const c = Math.sqrt(Math.max(1e-12, q)); kind[k] = L.mat ? 1 : 0; Ct[k] = c; Es[k] = nr * c; Ep[k] = nr / c; }
      else { const b = Math.sqrt(-q); kind[k] = 2; Ct[k] = b; Es[k] = nr * b; Ep[k] = nr / b; }
    }
    const q = 1 - (sin0 / ns) * (sin0 / ns), c0 = Math.sqrt(Math.max(1e-12, 1 - (sin0 / n0) * (sin0 / n0))), cs = q >= 0 ? Math.sqrt(Math.max(1e-12, q)) : Math.sqrt(-q);
    const ss = q >= 0 ? ns * cs : 0, si = q >= 0 ? 0 : -ns * cs, ps = q >= 0 ? ns / cs : 0, pi = q >= 0 ? 0 : ns / cs;
    let Br = 1, Bi = 0, Cr = ss, Ci = si, br = 1, bi = 0, cr = ps, ci2 = pi;
    for (let j = n - 1; j >= 0; j--) {
      const k = of[j], kd = kind[k];
      if (kd > 2) {
        const o = 6 * k, k2 = TWO * d[j] / nm, dr = W[o] * k2, di = W[o + 1] * k2, sn = (sinCos(dr, sc), sc[0]), c = sc[1], b2 = di * di, faint = b2 < 1e-4 && kd === 3;
        const ch = faint ? 1 + b2 / 2 * (1 + b2 / 12 * (1 + b2 / 30)) : Math.cosh(di), sh = faint ? di * (1 + b2 / 6 * (1 + b2 / 20 * (1 + b2 / 42))) : Math.sinh(di);
        const a = c * ch, b = -sn * sh, ir = -(c * sh), ii = sn * ch;
        if (doS) {
          const er = W[o + 2], ei = W[o + 3], g = er * er + ei * ei || 1e-300, xr = (ir * er + ii * ei) / g, xi = (ii * er - ir * ei) / g, yr = ir * er - ii * ei, yi = ir * ei + ii * er;
          const tr = a * Br - b * Bi + xr * Cr - xi * Ci, ti = a * Bi + b * Br + xr * Ci + xi * Cr, ur = yr * Br - yi * Bi + a * Cr - b * Ci; Ci = yr * Bi + yi * Br + a * Ci + b * Cr; Cr = ur; Br = tr; Bi = ti;
        }
        if (doP) {
          const er = W[o + 4], ei = W[o + 5], g = er * er + ei * ei || 1e-300, xr = (ir * er + ii * ei) / g, xi = (ii * er - ir * ei) / g, yr = ir * er - ii * ei, yi = ir * ei + ii * er;
          const tr = a * br - b * bi + xr * cr - xi * ci2, ti = a * bi + b * br + xr * ci2 + xi * cr, ur = yr * br - yi * bi + a * cr - b * ci2; ci2 = yr * bi + yi * br + a * ci2 + b * cr; cr = ur; br = tr; bi = ti;
        }
        continue;
      }
      let c, xs, ys, xp, yp;
      if (kd < 2) { const ph = kd ? TWO * Es[k] * d[j] / nm : TWO * N[k] * d[j] * Ct[k] / nm, sn = (sinCos(ph, sc), sc[0]); c = sc[1]; xs = sn / Es[k]; ys = Es[k] * sn; xp = sn / Ep[k]; yp = Ep[k] * sn; }
      else { const ph = TWO * N[k] * d[j] * Ct[k] / nm, sh = Math.sinh(ph); c = Math.cosh(ph); xs = sh / Es[k]; ys = -Es[k] * sh; xp = -sh / Ep[k]; yp = Ep[k] * sh; }
      if (doS) { const t = c * Br - xs * Ci, u = c * Bi + xs * Cr, v = c * Cr - ys * Bi; Ci = c * Ci + ys * Br; Cr = v; Br = t; Bi = u; }
      if (doP) { const t = c * br - xp * ci2, u = c * bi + xp * cr, v = c * cr - yp * bi; ci2 = c * ci2 + yp * br; cr = v; br = t; bi = u; }
    }
    if (doS) { at.s = end.power(Br, Bi, Cr, Ci, n0 * c0, a, 0, 1); at.Ts = end.dd ? 4 * (n0 * c0) * ss / end.dd : 0; }
    if (doP) { at.p = end.power(br, bi, cr, ci2, n0 / c0, a, 4, c0 * cs); at.Tp = end.dd ? 4 * (n0 / c0) * ps / end.dd : 0; }
    else if (square) { at.p = at.s; at.Tp = at.Ts; a[4] = a[0]; a[5] = a[1]; a[6] = a[2]; a[7] = a[3]; }
    a[8] = q >= 0 ? 4 * n0 * ns * c0 * cs : 0;
    const both = doS && doP; at.T = both ? (at.Ts + at.Tp) / 2 : doS ? at.Ts : at.Tp;
    return both ? (at.s + at.p) / 2 : doS ? at.s : at.p;
  };
  at.T = at.s = at.p = at.Ts = at.Tp = 0; at.a = a;
  return at;
}
/* |r|² from [B, C] and the first medium's admittance, as stackAmp and cabs2 have it; dd is what T is over. n and d go into w, from o on, times k */
function powerOf() {
  const out = { dd: 0, power(Br, Bi, Cr, Ci, e0, w, o, k) {
    const a = e0 * Br - Cr, b = e0 * Bi - Ci, c = e0 * Br + Cr, d = e0 * Bi + Ci, dd = out.dd = c * c + d * d;
    w[o] = a * k; w[o + 1] = b * k; w[o + 2] = c * k; w[o + 3] = d * k;
    if (!dd) return 0;
    const re = (a * c + b * d) / dd, im = (b * c - a * d) / dd;
    return re * re + im * im;
  } };
  return out;
}
