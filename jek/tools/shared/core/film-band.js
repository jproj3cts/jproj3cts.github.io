import { COAT_POINTS, coatNs, coatSides, coatWant, stackR } from './coatdesign.js';

/* ==========================================================================
   The figures of a coating over its band and its angles, as the Coating designer gives them everywhere: its merit, its
   means, and the points they are read at. (JEKray's RF designer and lens workspace have coatdesign.js's own, as they were.)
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
/* The merit the Coating designer judges by and shows: coatMerit's mean square of R − target, taken by evenMean at the points
   its table and its limits are read at. An edge is taken side by side, each to its own ends (coatSides) in steps no longer than
   the band's. */
export function filmMerit(layers, spec, nW = COAT_POINTS, nA = 5) {
  const a0 = spec.theta0 || 0, sides = [];
  if (spec.target === 'edge') { const { refl, pass } = coatSides(spec); if (refl) sides.push([refl, 1]); if (pass) sides.push([pass, 0]); }
  else sides.push([[spec.lo, spec.hi], coatWant(spec, spec.lo)]);
  const step = (spec.hi - spec.lo) / (nW - 1), wA = evenWeights(spec.theta > a0 ? nA : 1), cis = wA.map((w, j) => Math.cos((a0 + (spec.theta - a0) * (wA.length > 1 ? j / (wA.length - 1) : 0)) * Math.PI / 180));
  let sum = 0, all = 0;
  for (const [[lo, hi], want] of sides) {
    const width = hi - lo || 1, w = evenWeights(hi > lo ? 2 * Math.max(1, Math.ceil(width / step / 2 - 1e-6)) + 1 : 1);
    all += width;
    for (let i = 0; i < w.length; i++) {
      const nm = w.length > 1 ? lo + (hi - lo) * i / (w.length - 1) : lo, ns = coatNs(spec, nm);
      for (let j = 0; j < cis.length; j++) { const e = stackR(layers, spec.n0, ns, cis[j], nm, spec.pol) - want; sum += width * w[i] * wA[j] * e * e; }
    }
  }
  return all ? sum / all : 0;
}
