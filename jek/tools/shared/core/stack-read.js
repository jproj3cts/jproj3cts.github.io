import { filmBC, layerN } from './coatings.js';

/* ==========================================================================
   One stack read at many wavelengths and angles, for the figures of a coating (core/film-band.js), which take thousands
   of readings of it, and a tolerance run's, which take them of thousands of stacks. The model is core/coatings.js's, step for
   step, so that every reading is stackR's to the last bit (shared/test/film-band.test.mjs): what is saved is only what
   is the same from one reading, or one layer, to the next. A stack of no metal has matrices [[C, iX], [iY, C]] with C, X and Y
   real, and so has their product: four real numbers for each polarisation, where filmBC carries eight; a layer's phase is
   one for s and p; and the layers of one material share their index, angle and admittances.
   stackReader(layers, spec, nsAt) gives at(nm, ci), the reflectance (0 to 1) for the polarisation judged, not a number
   where the substrate has no index; and, after it, at.T, the transmittance into the substrate at the same place, and
   where the mean of s and p is judged, each one's own: at.s, at.p, at.Ts, at.Tp.
   ========================================================================== */
export function stackReader(layers, spec, nsAt) {
  const { n0, pol } = spec, s = pol !== 'p', p = pol !== 's', both = s && p, end = powerOf();
  if (layers.some(L => L.metal)) {
    const at = (nm, ci) => {
      const ns = nsAt(nm);
      if (Number.isNaN(ns)) return (at.T = NaN);
      let R = 0, T = 0;
      for (const q of both ? ['s', 'p'] : [pol]) {
        const { Br, Bi, Cr, Ci, e0, es } = filmBC(layers, n0, ns, ci, nm, q);
        const Rq = end.power(Br, Bi, Cr, Ci, e0), Tq = end.dd ? 4 * e0 * es[0] / end.dd : 0;
        R += Rq; T += Tq; at[q] = Rq; at['T' + q] = Tq;
      }
      at.T = both ? T / 2 : T;
      return both ? R / 2 : R;
    };
    at.T = at.s = at.p = at.Ts = at.Tp = 0;
    return at;
  }
  // the materials, once each, and every layer's by its number
  const mats = [], names = new Map(), n = layers.length, of = new Int32Array(n), d = new Float64Array(n);
  layers.forEach((L, j) => { const k = L.n + '|' + (L.mat || ''); if (!names.has(k)) { names.set(k, mats.length); mats.push(L); } of[j] = names.get(k); d[j] = L.d; });
  const m = mats.length, N = new Float64Array(m), K = new Float64Array(m), Ct = new Float64Array(m), Es = new Float64Array(m), Ep = new Float64Array(m);
  let last = NaN, ns = NaN;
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
      if (ct > 0) { const ph = K[k] * d[j] * ct / nm, sn = Math.sin(ph); c = Math.cos(ph); xs = sn / Es[k]; ys = Es[k] * sn; xp = sn / Ep[k]; yp = Ep[k] * sn; }
      else { const ph = K[k] * d[j] * -ct / nm, sh = Math.sinh(ph); c = Math.cosh(ph); xs = sh / Es[k]; ys = -Es[k] * sh; xp = -sh / Ep[k]; yp = Ep[k] * sh; }
      if (s) { const t = a11 * c - a12 * ys, u = a21 * c + a22 * ys; a12 = a11 * xs + a12 * c; a22 = -a21 * xs + a22 * c; a11 = t; a21 = u; }
      if (p) { const t = b11 * c - b12 * yp, u = b21 * c + b22 * yp; b12 = b11 * xp + b12 * c; b22 = -b21 * xp + b22 * c; b11 = t; b21 = u; }
    }
    // the two media (filmAdmit): beyond the substrate's critical angle its admittance is imaginary
    const q = 1 - (sin0 / ns) * (sin0 / ns), q0 = 1 - (sin0 / n0) * (sin0 / n0), c0 = Math.sqrt(Math.max(1e-12, q0));
    const cs = q >= 0 ? Math.sqrt(Math.max(1e-12, q)) : Math.sqrt(-q);
    let R = 0;
    if (s) R = at.s = q >= 0 ? end.power(a11, a12 * (ns * cs), a22 * (ns * cs), a21, n0 * c0) : end.power(a11 - a12 * (-ns * cs), 0, 0, a21 + a22 * (-ns * cs), n0 * c0);
    if (p) R += at.p = q >= 0 ? end.power(b11, b12 * (ns / cs), b22 * (ns / cs), b21, n0 / c0) : end.power(b11 - b12 * (ns / cs), 0, 0, b21 + b22 * (ns / cs), n0 / c0);
    if (both) R /= 2;
    at.T = 1 - R;
    return R;
  };
  at.T = at.s = at.p = at.Ts = at.Tp = 0;
  return at;
}
/* |r|² from [B, C] and the first medium's admittance, as stackAmp and cabs2 have it; dd is what T is over */
function powerOf() {
  const out = { dd: 0, power(Br, Bi, Cr, Ci, e0) {
    const a = e0 * Br - Cr, b = e0 * Bi - Ci, c = e0 * Br + Cr, d = e0 * Bi + Ci, dd = out.dd = c * c + d * d;
    if (!dd) return 0;
    const re = (a * c + b * d) / dd, im = (b * c - a * d) / dd;
    return re * re + im * im;
  } };
  return out;
}
