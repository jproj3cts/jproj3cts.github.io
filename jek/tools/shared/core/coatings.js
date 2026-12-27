import { metalNK } from './metals.js';
import { FILM_MATS } from './film-mats.js';
import { filmAt, filmMatAbsorbs, filmMatCrystal, filmMatName, filmMatRange, isFilmMat, normFilmMat, sameFilm } from './film-index.js';

/* ---------- Thin-film stacks ----------
   Characteristic matrix method: each layer contributes a 2x2 matrix in its tilted
   admittance, and the stack gives the complex amplitude reflection for s and p. */
export const COAT_MATERIALS = [
  ['1.38', 'MgF2 (1.38)'], ['1.46', 'SiO2 (1.46)'], ['1.63', 'Al2O3 (1.63)'],
  ['1.70', 'Mid index (1.70)'], ['2.05', 'ZrO2 (2.05)'], ['2.10', 'Ta2O5 (2.10)'], ['2.30', 'TiO2 (2.30)'],
];
export function qwot(n, design) { return design / (4 * n); }
/* A layer's index at nm, and its absorption (N = n − ik): the one way the model asks. A metal's from its table, a film's
   (L.mat) from its own (core/film-index.js), and any other layer's L.n, the same at every wavelength */
export function layerN(L, nm) {
  if (L.metal) return metalNK(L.metal, nm)[0];
  const R = L.mat ? filmAt(L.mat, nm) : null;
  return R ? R.N : L.n;
}
export function layerK(L, nm) {
  if (L.metal) return metalNK(L.metal, nm)[1];
  const R = L.mat ? filmAt(L.mat, nm) : null;
  return R ? R.K : 0;
}
/* whether a layer absorbs anywhere from lo to hi nm */
export const layerAbsorbs = (L, lo, hi) => !!L.metal || (!!L.mat && filmMatAbsorbs(L.mat, lo, hi));
/* whether a stack has a film in it, read at its own index by wavelength */
export function hasFilm(layers) { for (let i = 0; i < layers.length; i++) if (layers[i].mat && !layers[i].metal) return true; return false; }
/* a layer as it is kept, d nm of what L is: its index n (a film's at the design wavelength, for a page that does not know
   films), and its metal or its film */
export const layerOf = (L, d) => ({ n: L.n, d, ...(L.metal ? { metal: L.metal } : {}), ...(L.mat ? { mat: L.mat } : {}) });
/* d nm of a film (its name, or a table of one's own) in a coating designed at design; no d: a quarter wave there */
export function filmLayerOf(mat, design, d) {
  const n = +layerN({ n: 1, mat }, design).toPrecision(10);
  return { n, d: d === undefined ? qwot(n, design) : d, mat };
}
/* a layer read from a file: its film kept if there is one of that name (or it is a table), with its index at the design
   wavelength; a layer without one untouched */
export function normLayerMat(L, src, design) {
  const mat = !L.metal && src && src.mat ? normFilmMat(src.mat) : null;
  return mat ? filmLayerOf(mat, design, L.d) : L;
}
/* What a dielectric layer can be chosen to be, for a list: [value, words]. The published films first (not at radio
   wavelengths, past every table; nor a crystal's, which no deposited film is, unless the layer is of it already, in a file
   that names it), then the tables of one's own in the stack, then the fixed indices; and what it is now
   (layerChoice). chosenLayer: the layer once a value is chosen, as thick as it was (from a metal, a quarter wave) */
export function layerChoices(L, layers, design) {
  const own = ownMats(layers), k = L.metal || L.mat || COAT_MATERIALS.some(m => Math.abs(+m[0] - L.n) < 1e-9);
  return [...(design > 1e5 ? [] : Object.keys(FILM_MATS)).filter(m => !filmMatCrystal(m) || L.mat === m).map(m => ['mat:' + m, m + (filmMatCrystal(m) ? ', a crystal\u2019s n(\u03bb)' : ', published n(\u03bb)')]),
    ...own.map((m, i) => ['own:' + i, filmMatName(m) + ', my own n(\u03bb)']),
    ...COAT_MATERIALS.map(([v, t]) => [String(+v), t.replace(/ \(([\d.]+)\)$/, ', fixed index $1').replace('index, fixed index', 'index, fixed')]), ...(k ? [] : [[String(+L.n), 'n = ' + +(+L.n).toPrecision(5) + ', fixed index']])];
}
const ownMats = layers => layers.filter((x, i) => x.mat && !isFilmMat(x.mat) && layers.findIndex(y => y.mat && sameFilm(x, y)) === i).map(x => x.mat);
export const layerChoice = (L, layers) => (L.metal ? 'metal:' + L.metal : !L.mat ? String(+L.n) : isFilmMat(L.mat) ? 'mat:' + L.mat : 'own:' + ownMats(layers).findIndex(m => sameFilm({ mat: m }, L)));
export function chosenLayer(L, value, layers, design) {
  const mat = value.startsWith('mat:') ? value.slice(4) : value.startsWith('own:') ? ownMats(layers)[+value.slice(4)] : null, d = L.metal ? undefined : L.d;
  return mat ? filmLayerOf(mat, design, d) : { n: +value, d: d === undefined ? qwot(+value, design) : d };
}
/* The films of the list, each beside its fixed index above. withFilms: a stack of those fixed indices as the published
   films they are named for, each as thick in waves at the design wavelength (so a quarter wave stays one). ZrO2 stays
   as it is, there being no published film of it (its table is a crystal's), and so does an index that is no film's;
   and, where the design wavelength is outside a film's table (radio frequencies), that one */
export const FILM_OF = { 1.38: 'MgF2', 1.46: 'SiO2', 1.63: 'Al2O3', 2.10: 'Ta2O5', 2.30: 'TiO2' };
export const publishedFor = (L, design) => {
  const m = L.metal || L.mat ? null : FILM_OF[+L.n], r = m && isFilmMat(m) ? filmMatRange(m) : null;
  return r && design >= r[0] && design <= r[1] ? m : null;
};
export const withFilms = (layers, design) => layers.map(L => { const m = publishedFor(L, design), F = m && filmLayerOf(m, design); return F ? { ...F, d: L.d * L.n / F.n } : L; });
export function coatPreset(kind, design) {
  const q = n => ({ n, d: qwot(n, design) });
  if (kind === 'mgf2') return [q(1.38)];
  if (kind === 'vcoat') return [q(1.38), q(1.70)];        // low index outermost
  if (kind === 'bs5050') return [q(2.10), q(1.46), q(2.10)];
  if (kind === 'hr') {
    const out = [];
    for (let i = 0; i < 6; i++) { out.push(q(2.10), q(1.46)); }
    out.push(q(2.10));
    return out;
  }
  return [];
}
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
/* An absorbing layer's matrix (a metal, or a film with a k: index N = nr + i ni, ni = −k, the matrix's e^{-ikz} convention), complex throughout:
   cos θ = √(1 − (sin0/N)²) on the branch whose wave decays into the layer, η = N cos θ (s) or N / cos θ (p), δ = 2π N d
   cos θ / λ, and the matrix [[cos δ, i sin δ / η], [i η sin δ, cos δ]], written into the eight numbers of FLM. What does
   not turn on the thickness, N cos θ and η, goes in w, kept for a film from layer to layer (R: core/film-index.js filmAt) */
const FLM = new Float64Array(8);
export const METAL_W = new Float64Array(4);
export function absorbTilt(w, nr, ni, sin0, pol) {
  const m = nr * nr + ni * ni || 1e-300, sr = sin0 * nr / m, si = -(sin0 * ni) / m;       // sin0 / N
  const qr = 1 - (sr * sr - si * si), qi = -(sr * si + si * sr), r = Math.hypot(qr, qi);
  let cr = Math.sqrt(Math.max(0, (r + qr) / 2)), ci = Math.sqrt(Math.max(0, (r - qr) / 2));
  // (a film's k is often a millionth: the difference of two near-equal numbers would keep four figures of it)
  if (w !== METAL_W && qr > 0) ci = Math.abs(qi) / (2 * cr);
  if (qi < 0) ci = -ci;
  if (ci > 0) { cr = -cr; ci = -ci; }                                 // the decaying branch: Im(N cos θ) ≤ 0
  w[0] = nr * cr - ni * ci; w[1] = nr * ci + ni * cr;
  if (pol === 's') { w[2] = w[0]; w[3] = w[1]; }
  else { const q = cr * cr + ci * ci || 1e-300; w[2] = (nr * cr + ni * ci) / q; w[3] = (ni * cr - nr * ci) / q; }
}
/* the same for a film at the wavelength it was last read at, s and p together (a stack is asked for one after the other):
   with no k, and the wave running in it, real (R.runs), N cos θ and p's η */
function filmTilt(R, sin0) {
  const n = R.N, q = 1 - (sin0 / n) * (sin0 / n);
  R.sin0 = sin0; R.runs = !(R.K > 0) && q >= 0;
  if (R.runs) { const ct = Math.sqrt(Math.max(1e-12, q)); R.ns = n * ct; R.np = n / ct; }
  else if (R.K > 0) { absorbTilt(R.w, n, -R.K, sin0, 's'); absorbTilt(R.wp, n, -R.K, sin0, 'p'); }
}
function absorbLayer(w, d, nm) {
  const k2 = 2 * Math.PI * d / nm, dr = w[0] * k2, di = w[1] * k2, er = w[2], ei = w[3];
  const c = Math.cos(dr), s = Math.sin(dr), b2 = di * di;
  // (a thin or faint layer's by their series, to the last figure)
  const faint = b2 < 1e-4 && w !== METAL_W, ch = faint ? 1 + b2 / 2 * (1 + b2 / 12 * (1 + b2 / 30)) : Math.cosh(di), sh = faint ? di * (1 + b2 / 6 * (1 + b2 / 20 * (1 + b2 / 42))) : Math.sinh(di);
  const Cr = c * ch, Ci = -s * sh, ir = -(c * sh), ii = s * ch, q = er * er + ei * ei || 1e-300;      // cos δ, i sin δ
  FLM[0] = Cr; FLM[1] = Ci; FLM[2] = (ir * er + ii * ei) / q; FLM[3] = (ii * er - ir * ei) / q;
  FLM[4] = ir * er - ii * ei; FLM[5] = ir * ei + ii * er; FLM[6] = Cr; FLM[7] = Ci;
}
/* the same as four [re, im], N = [nr, ni] */
export function filmLayerC(N, d, sin0, nm, pol) {
  absorbTilt(METAL_W, N[0], N[1], sin0, pol); absorbLayer(METAL_W, d, nm);
  return [[FLM[0], FLM[1]], [FLM[2], FLM[3]], [FLM[4], FLM[5]], [FLM[6], FLM[7]]];
}
/* the stack's matrix times [1, eta_s]: [B, C], each [re, im], and the two media's admittances. A layer of a metal
   (L.metal, its index from core/metals.js at this wavelength) absorbs, and so does a film with a k there (L.mat:
   filmBCof); any other is lossless, its index L.n */
export function filmBC(layers, n0, ns, ci, nmWave, pol) {
  const sin0 = Math.sqrt(Math.max(0, 1 - ci * ci)) * n0;   // n0 sin(theta0), invariant
  if (hasFilm(layers)) return filmBCof(layers, n0, ns, sin0, nmWave, pol);
  let m11r = 1, m11i = 0, m12r = 0, m12i = 0, m21r = 0, m21i = 0, m22r = 1, m22i = 0;
  for (const L of layers) {
    if (L.metal) {
      // times the absorbing layer's complex matrix
      const nk = metalNK(L.metal, nmWave);
      absorbTilt(METAL_W, nk[0], -nk[1], sin0, pol); absorbLayer(METAL_W, L.d, nmWave);
      const ar = FLM[0], ai = FLM[1], br = FLM[2], bi = FLM[3], cr = FLM[4], c1 = FLM[5], er = FLM[6], ei = FLM[7];
      const x11r = (m11r * ar - m11i * ai) + (m12r * cr - m12i * c1), x11i = (m11r * ai + m11i * ar) + (m12r * c1 + m12i * cr);
      const x12r = (m11r * br - m11i * bi) + (m12r * er - m12i * ei), x12i = (m11r * bi + m11i * br) + (m12r * ei + m12i * er);
      const x21r = (m21r * ar - m21i * ai) + (m22r * cr - m22i * c1), x21i = (m21r * ai + m21i * ar) + (m22r * c1 + m22i * cr);
      const x22r = (m21r * br - m21i * bi) + (m22r * er - m22i * ei), x22i = (m21r * bi + m21i * br) + (m22r * ei + m22i * er);
      m11r = x11r; m11i = x11i; m12r = x12r; m12i = x12i; m21r = x21r; m21i = x21i; m22r = x22r; m22i = x22i;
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
/* the same for a stack with a film in it, read at its own index here: the same matrices, taken from the substrate outwards
   onto [1, eta_s], which is half the work of multiplying them together first (a stack without one is still taken as it
   always was, to the last figure) */
function filmBCof(layers, n0, ns, sin0, nm, pol) {
  const es = filmAdmit(ns, sin0, pol), e0 = filmAdmit(n0, sin0, pol);
  let Br = 1, Bi = 0, Cr = es[0], Ci = es[1];
  for (let i = layers.length - 1; i >= 0; i--) {
    const L = layers[i], R = L.mat && !L.metal ? filmAt(L.mat, nm) : null;
    if (R && R.sin0 !== sin0) filmTilt(R, sin0);
    if (L.metal || (R && R.K > 0)) {
      if (R) absorbLayer(pol === 's' ? R.w : R.wp, L.d, nm);
      else { const nk = metalNK(L.metal, nm); absorbTilt(METAL_W, nk[0], -nk[1], sin0, pol); absorbLayer(METAL_W, L.d, nm); }
      const a = FLM[0], b = FLM[1], xr = FLM[2], xi = FLM[3], yr = FLM[4], yi = FLM[5];
      const br = a * Br - b * Bi + xr * Cr - xi * Ci, bi = a * Bi + b * Br + xr * Ci + xi * Cr;
      const cr = yr * Br - yi * Bi + a * Cr - b * Ci;
      Ci = yr * Bi + yi * Br + a * Ci + b * Cr; Cr = cr; Br = br; Bi = bi;
      continue;
    }
    let c, x, y;
    if (R && R.runs) { const ph = 2 * Math.PI * R.ns * L.d / nm, sn = Math.sin(ph), e = pol === 's' ? R.ns : R.np; c = Math.cos(ph); x = sn / e; y = e * sn; }
    else [c, x, y] = filmLayer(R ? R.N : L.n, L.d, sin0, nm, pol);
    const br = c * Br - x * Ci, bi = c * Bi + x * Cr, cr = c * Cr - y * Bi;
    Ci = c * Ci + y * Br; Cr = cr; Br = br; Bi = bi;
  }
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
/* ---------- Mirror coatings ----------
   A mirror-coated face reflects and passes nothing (the rest absorbed): an ideal mirror reflects all of it, a metal
   is the protected metal below, its reflectance and phase from its layers (core/face-pol.js faceAmps, met from the
   side the light comes from). */
/* Protected metal mirrors, as sold: a metal film thick enough to pass nothing (150 nm) under a silica overcoat half a
   wave thick at 550 nm, the usual design (at its half wave the overcoat leaves the metal's own reflectance; away from it
   it takes a little, more in the blue). Makers do not publish their overcoats, so this one is a typical design, not a
   particular product's. Listed from the outside in, as a stack's layers are. */
export const PROTECTED = { Ag: 'Protected silver', Al: 'Protected aluminium', Au: 'Protected gold' };
export const protectedCoat = metal => ({ mode: 'stack', design: 550, label: PROTECTED[metal], layers: [{ n: 1.46, d: +(550 / 2 / 1.46).toFixed(1) }, { metal, d: 150 }] });
export const MIRROR_METALS = { ideal: 'Ideal (100%)', Ag: 'Protected silver', Al: 'Protected aluminium', Au: 'Protected gold' };
/* a mirror coating's reflectance square on, from the air: its protected metal's layers (on glass, which the opaque
   metal hides); an ideal one 1 */
export function mirrorR(coat, nm) {
  if (!coat || !PROTECTED[coat.metal]) return 1;
  const a = stackAmp(protectedCoat(coat.metal).layers, 1, 1.52, 1, nm, 's');
  return a[0] * a[0] + a[1] * a[1];
}
/* a surface's reflectance square to it (0 to 1), light going from index n1 into n2 at nm, its coating as the
   bench traces it: bare glass by Fresnel, a stack by its layers (met in reverse from the glass side), a band
   coating its R inside its band and bare outside, any other its R */
export function coatR(coat, n1, n2, nm) {
  const bare = ((n1 - n2) / (n1 + n2)) ** 2;
  if (!coat || coat.mode === 'bare') return bare;
  if (coat.mode === 'mirror') return mirrorR(coat, nm);
  if (coat.mode === 'band') return nm >= coat.lo && nm <= coat.hi ? coat.R / 100 : bare;
  if (coat.mode === 'stack') {
    if (!coat.layers || !coat.layers.length) return bare;
    const r = stackAmp(n1 > n2 ? coat.layers.slice().reverse() : coat.layers, n1, n2, 1, nm, 's');
    return r[0] * r[0] + r[1] * r[1];
  }
  return (coat.R || 0) / 100;
}
