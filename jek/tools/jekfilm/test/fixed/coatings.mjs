/* The stack model as it was while every film had one index at every wavelength (core/coatings.js at 254e5921), kept to hold
   what is made of fixed indices and metals to its old figures, to the last bit (../node/physics-films.test.mjs). Not to be edited. */
import { metalNK } from '../../../shared/core/metals.js';

/* A layer's characteristic matrix, [[C, i X], [i Y, C]] with C, X and Y real, for index n and thickness d (nm) at
   nm, n0 sin(theta0) = sin0 given: [cos d, sin d / eta, eta sin d] where the wave runs through it; beyond its critical
   angle its cosine is imaginary (the wave evanescent), d = i b and eta imaginary, and the matrix [cosh b, ±sinh b / |eta|,
   ∓|eta| sinh b] (the same on either branch of the cosine) */
export function filmLayer(n, d, sin0, nm, pol) {
  const q = 1 - (sin0 / n) * (sin0 / n);
  if (q >= 0) {
    const ct = Math.sqrt(Math.max(1e-12, q)), e = pol === 's' ? n * ct : n / ct;
    const ph = 2 * Math.PI * n * d * ct / nm, sn = Math.sin(ph);           // layer thickness in nm, like the wavelength
    return [Math.cos(ph), sn / e, e * sn];
  }
  const b = Math.sqrt(-q), sh = Math.sinh(2 * Math.PI * n * d * b / nm), g = pol === 's' ? n * b : n / b;
  return [Math.cosh(2 * Math.PI * n * d * b / nm), pol === 's' ? sh / g : -sh / g, pol === 's' ? -g * sh : g * sh];
}
/* a medium's tilted admittance, [re, im], and its cosine of angle: real where the wave runs in it, else imaginary on
   the branch whose field decays away from the stack (the matrix's convention, e^{-ikz}: cos = -i |cos|) */
export function filmAdmit(n, sin0, pol) {
  const q = 1 - (sin0 / n) * (sin0 / n);
  if (q >= 0) { const ct = Math.sqrt(Math.max(1e-12, q)); return [pol === 's' ? n * ct : n / ct, 0, ct, 0]; }
  const b = Math.sqrt(-q);
  return pol === 's' ? [0, -n * b, 0, -b] : [0, n / b, 0, -b];
}
/* An absorbing layer's matrix (a metal: index N = n − ik, the matrix's e^{-ikz} convention), complex throughout:
   cos θ = √(1 − (sin0/N)²) on the branch whose wave decays into the layer, η = N cos θ (s) or N / cos θ (p), δ = 2π N d
   cos θ / λ, and the matrix [[cos δ, i sin δ / η], [i η sin δ, cos δ]]: four [re, im] */
const fcx = { mul: (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], div: (a, b) => { const d = b[0] * b[0] + b[1] * b[1] || 1e-300; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; },
  sqrt: a => { const r = Math.hypot(a[0], a[1]), re = Math.sqrt(Math.max(0, (r + a[0]) / 2)), im = Math.sqrt(Math.max(0, (r - a[0]) / 2)); return [re, a[1] < 0 ? -im : im]; },
  cos: a => [Math.cos(a[0]) * Math.cosh(a[1]), -Math.sin(a[0]) * Math.sinh(a[1])], sin: a => [Math.sin(a[0]) * Math.cosh(a[1]), Math.cos(a[0]) * Math.sinh(a[1])] };
export function filmLayerC(N, d, sin0, nm, pol) {
  const s = fcx.div([sin0, 0], N), s2 = fcx.mul(s, s);
  let c = fcx.sqrt([1 - s2[0], -s2[1]]);
  if (c[1] > 0) c = [-c[0], -c[1]];                                   // the decaying branch: Im(N cos θ) ≤ 0
  const eta = pol === 's' ? fcx.mul(N, c) : fcx.div(N, c);
  const k2 = 2 * Math.PI * d / nm, dl = fcx.mul(fcx.mul(N, c), [k2, 0]);
  const C = fcx.cos(dl), S = fcx.sin(dl), iS = [-S[1], S[0]];
  return [C, fcx.div(iS, eta), fcx.mul(iS, eta), C];
}
/* the stack's matrix times [1, eta_s]: [B, C], each [re, im], and the two media's admittances. A layer of a metal
   (L.metal, its index from core/metals.js at this wavelength) absorbs; any other is lossless, index L.n */
export function filmBC(layers, n0, ns, ci, nmWave, pol) {
  const sin0 = Math.sqrt(Math.max(0, 1 - ci * ci)) * n0;   // n0 sin(theta0), invariant
  let m11r = 1, m11i = 0, m12r = 0, m12i = 0, m21r = 0, m21i = 0, m22r = 1, m22i = 0;
  for (const L of layers) {
    if (L.metal) {
      // times the absorbing layer's complex matrix
      const nk = metalNK(L.metal, nmWave), [a, b, c2, e] = filmLayerC([nk[0], -nk[1]], L.d, sin0, nmWave, pol);
      const M11 = [m11r, m11i], M12 = [m12r, m12i], M21 = [m21r, m21i], M22 = [m22r, m22i];
      const n11 = fcx.mul(M11, a), n11b = fcx.mul(M12, c2), n12 = fcx.mul(M11, b), n12b = fcx.mul(M12, e);
      const n21 = fcx.mul(M21, a), n21b = fcx.mul(M22, c2), n22 = fcx.mul(M21, b), n22b = fcx.mul(M22, e);
      m11r = n11[0] + n11b[0]; m11i = n11[1] + n11b[1]; m12r = n12[0] + n12b[0]; m12i = n12[1] + n12b[1];
      m21r = n21[0] + n21b[0]; m21i = n21[1] + n21b[1]; m22r = n22[0] + n22b[0]; m22i = n22[1] + n22b[1];
      continue;
    }
    // times the layer's [[c, i x], [i y, c]]
    const [c, x, y] = filmLayer(L.n, L.d, sin0, nmWave, pol);
    const n11r = m11r * c - m12i * y, n11i = m11i * c + m12r * y;
    const n12r = -m11i * x + m12r * c, n12i = m11r * x + m12i * c;
    const n21r = m21r * c - m22i * y, n21i = m21i * c + m22r * y;
    const n22r = -m21i * x + m22r * c, n22i = m21r * x + m22i * c;
    m11r = n11r; m11i = n11i; m12r = n12r; m12i = n12i; m21r = n21r; m21i = n21i; m22r = n22r; m22i = n22i;
  }
  const es = filmAdmit(ns, sin0, pol), e0 = filmAdmit(n0, sin0, pol);
  const Br = m11r + m12r * es[0] - m12i * es[1], Bi = m11i + m12i * es[0] + m12r * es[1];
  const Cr = m21r + m22r * es[0] - m22i * es[1], Ci = m21i + m22i * es[0] + m22r * es[1];
  return { Br, Bi, Cr, Ci, e0: e0[0], es };
}
/* Complex amplitude reflection of a stack, for one polarisation.
   n0 is the medium the ray is in (the wave running in it), ns the one beyond, ci the cosine of incidence. */
export function stackAmp(layers, n0, ns, ci, nmWave, pol) {
  const { Br, Bi, Cr, Ci, e0 } = filmBC(layers, n0, ns, ci, nmWave, pol);
  const numR = e0 * Br - Cr, numI = e0 * Bi - Ci;
  const denR = e0 * Br + Cr, denI = e0 * Bi + Ci;
  const dd = denR * denR + denI * denI;
  if (!dd) return [0, 0];
  return [(numR * denR + numI * denI) / dd, (numI * denR - numR * denI) / dd];
}
