import { layerN } from './coatings.js';
import { COAT_POINTS, coatNs, coatSides, coatWant, stackR } from './coatdesign.js';

/* ==========================================================================
   The figures of a coating over its band and its angles, as the Coating designer gives them everywhere: its merit, its
   means, its largest and smallest, and the points they are read at. (JEKray's RF designer and lens workspace have coatdesign.js's own, as they were.)
   ========================================================================== */
/* A mean over a band, or over a range of angles, from points evenly spaced from end to end: Simpson's rule, the weights of n
   points (odd, or one), 1 4 2 4 … 4 1, coming to 1. Each end stands for the half step inside it alone, so at the weight of
   the others (a plain average) the ends count twice, and it is at a band's ends that most coatings are worst: a mirror of ten
   layers over 450–650 nm came to 0.115 where the integral is 0.104. Simpson's rather than the trapezoid's as the angles are
   five, and a reflectance curves between them */
const simpsons = new Map();
export function evenWeights(n) {
  let w = simpsons.get(n);
  if (!w) simpsons.set(n, w = Array.from({ length: n }, (_, i) => (n === 1 ? 1 : (i === 0 || i === n - 1 ? 1 : i % 2 ? 4 : 2) / (3 * (n - 1)))));
  return w;
}
export function evenMean(vals) { const w = evenWeights(vals.length); let s = 0; for (let i = 0; i < vals.length; i++) s += w[i] * vals[i]; return s; }
/* How many points the band is read at for a stack: 121, or up to four times as many steps where its fringes ask for it. The
   closest fringes a stack can have, at the band's short end, are lo² / 2nd apart, nd its whole optical thickness; six
   steps to one of them, and bandWorst looks between. A stack too thick for 481 is said to be (film.js thickFringes) */
export const FRINGE_STEPS = 6, BAND_MOST = 4;
export const fringesAcross = (layers, spec) => (spec.hi - spec.lo) * 2 * layers.reduce((a, L) => a + (L.metal ? 0 : layerN(L, spec.lo) * L.d), 0) / (spec.lo * spec.lo);
export function coatPoints(layers, spec) {
  const need = fringesAcross(layers, spec) * FRINGE_STEPS / (COAT_POINTS - 1);
  return 1 + (COAT_POINTS - 1) * ([1, 1.5, 2, 3].find(k => need <= k) || BAND_MOST);
}
/* the angles judged, five across them, or the one */
export const bandAngles = spec => { const a0 = spec.theta0 || 0; return spec.theta > a0 ? [0, 1, 2, 3, 4].map(j => a0 + (spec.theta - a0) * j / 4) : [a0]; };
const cosDeg = d => Math.cos(d * Math.PI / 180);
/* a quantity, at(nm, cosine), read over the band at the angles given: { nms, degs, v: [angle][wavelength], at }. N: the
   points across the whole band; on, a part of it ([from, to] nm), to its very ends in steps no longer than the band's */
export function bandOf(at, spec, degs, N, on) {
  const [lo, hi] = on || [spec.lo, spec.hi], step = (spec.hi - spec.lo) / (N - 1);
  const n = !(hi > lo) ? 1 : on ? 2 * Math.max(1, Math.ceil((hi - lo) / step / 2 - 1e-6)) + 1 : N;
  const nms = Array.from({ length: n }, (_, i) => (n > 1 ? lo + (hi - lo) * i / (n - 1) : lo));
  return { nms, degs, at, v: degs.map(d => { const ci = cosDeg(d); return nms.map(nm => at(nm, ci)); }) };
}
/* it at its smallest angle alone */
export const bandFirst = b => ({ nms: b.nms, degs: b.degs.slice(0, 1), at: b.at, v: b.v.slice(0, 1) });
/* its mean over the wavelengths and the angles */
export const bandMean = b => evenMean(b.v.map(evenMean));
/* its largest (op 'le': the one that is to be at most so much) or its smallest ('ge'), and where: { v, nm, deg }. Between the
   points too: round the four that promise most, by the curve through each and its neighbours, the top is sought by halving
   the span about it (golden section), as a dip can be narrower than the points are apart. (Found once for a band) */
export const bandWorst = (b, op) => { const k = op === 'le' ? 'most' : 'least'; return b[k] || (b[k] = worstOf(b, op)); };
function worstOf(b, op) {
  const s = op === 'le' ? 1 : -1, tops = [];
  let best = { v: NaN, nm: NaN, deg: NaN }, top = -Infinity;
  const take = (v, nm, deg) => { if (Number.isNaN(v)) { top = NaN; best = { v: NaN, nm: NaN, deg: NaN }; } else if (s * v > top) { top = s * v; best = { v, nm, deg }; } };
  b.v.forEach((V, j) => {
    for (let i = 0; i < V.length; i++) {
      take(V[i], b.nms[i], b.degs[j]);
      if (!i || i === V.length - 1) continue;
      const l = s * V[i - 1], m = s * V[i], r = s * V[i + 1], bend = 2 * m - l - r;
      if (m >= l && m >= r && bend > 1e-12) tops.push({ i, j, est: m + (r - l) * (r - l) / (8 * bend) });
    }
  });
  if (Number.isNaN(top)) return best;
  const G = (Math.sqrt(5) - 1) / 2;
  for (const { i, j } of tops.sort((x, y) => y.est - x.est).slice(0, 4)) {
    const ci = cosDeg(b.degs[j]), f = nm => s * b.at(nm, ci);
    let lo = b.nms[i - 1], hi = b.nms[i + 1], x1 = hi - G * (hi - lo), x2 = lo + G * (hi - lo), f1 = f(x1), f2 = f(x2);
    for (let k = 0; k < 9; k++) {
      if (f1 > f2) { hi = x2; x2 = x1; f2 = f1; x1 = hi - G * (hi - lo); f1 = f(x1); }
      else { lo = x1; x1 = x2; f1 = f2; x2 = lo + G * (hi - lo); f2 = f(x2); }
    }
    take(s * f1, x1, b.degs[j]); take(s * f2, x2, b.degs[j]);
    // (and the top of the curve through the last three)
    const x3 = f1 > f2 ? lo : hi, f3 = f(x3), p = (x2 - x1) * (f2 - f3), r = (x2 - x3) * (f2 - f1), at = x2 - ((x2 - x1) * p - (x2 - x3) * r) / (2 * (p - r));
    if (at > lo && at < hi) take(s * f(at), at, b.degs[j]);
  }
  return best;
}
/* the reflectance of a stack, as bandOf reads it */
export const reflectAt = (layers, spec) => (nm, ci) => stackR(layers, spec.n0, coatNs(spec, nm), ci, nm, spec.pol);
/* the reflectance furthest from what is wanted, over the band and the angles judged, and where: { v, nm, deg, op, what }. op:
   which side of the target it is on ('le': too much) */
export function judgedWorst(layers, spec) {
  let worst = null;
  for (const { want, band } of judgedBands(reflectAt(layers, spec), spec, bandAngles(spec), coatPoints(layers, spec)))
    for (const op of want === 0 ? ['le'] : want === 1 ? ['ge'] : ['le', 'ge']) { const w = bandWorst(band, op), off = Math.abs(w.v - want); if (!worst || off > worst.off) worst = { ...w, op, off }; }
  const what = { ar: 'largest R', hr: 'smallest R', split: 'R furthest from ' + spec.R + '%' }[spec.target] || 'R furthest from its target';
  return worst && { ...worst, what };
}
/* The merit the Coating designer judges by and shows: coatMerit's mean square of R − target, taken by evenMean at the points
   its table and its limits are read at. An edge is taken side by side, each to its own ends (coatSides) */
export function filmMerit(layers, spec, nW, nA = 5) {
  const a0 = spec.theta0 || 0, degs = nA === 5 || !(spec.theta > a0) ? bandAngles(spec) : Array.from({ length: nA }, (_, j) => a0 + (nA > 1 ? (spec.theta - a0) * j / (nA - 1) : 0));
  return meritOf(judgedBands(reflectAt(layers, spec), spec, degs, nW || coatPoints(layers, spec)));
}
/* the reflectance over what is judged, the band or an edge's two sides: [{ key, on, want, band }]; and the merit of it */
export function judgedBands(at, spec, degs, N) {
  if (spec.target !== 'edge') return [{ key: 'band', on: null, want: coatWant(spec, spec.lo), band: bandOf(at, spec, degs, N) }];
  const s = coatSides(spec);
  return [['refl', 1], ['pass', 0]].filter(([k]) => s[k]).map(([key, want]) => ({ key, on: s[key], want, band: bandOf(at, spec, degs, N, s[key]) }));
}
export function meritOf(parts) {
  let sum = 0, all = 0;
  for (const { on, want, band } of parts) {
    const width = on ? on[1] - on[0] || 1 : 1;
    all += width; sum += width * evenMean(band.v.map(V => evenMean(V.map(r => (r - want) ** 2))));
  }
  return all ? sum / all : 0;
}
