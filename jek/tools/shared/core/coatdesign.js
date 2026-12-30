import { hasFilm, layerOf, normLayerMat, qwot, stackAmp } from './coatings.js';
import { METAL_NK } from './metals.js';
import { cabs2 } from './numeric.js';

/* ==========================================================================
   Designing a thin-film coating
   A stack of layers (index n, thickness d in nm, listed from the outside in) on a substrate, judged against what it is
   for: an anti-reflection coating (nothing reflected over a band of wavelengths and a range of angles), a high reflector,
   a beam splitter of a chosen reflectance, a dichroic edge (reflecting one side of a wavelength, passing the other), or an
   RF matching layer (a lens face passing everything at its frequency). Its reflectance comes from the one stack model the
   bench, the lens designer and the RF designer trace with (core/coatings.js stackAmp), so what is designed here is what
   is traced. The merit is the mean square of the reflectance against its target over the band and the angles, each
   polarisation as asked; the thicknesses are searched by Nelder–Mead from where they stand.
   ========================================================================== */
export const COAT_TARGETS = { ar: 'Anti-reflection', hr: 'High reflector', split: 'Beam splitter', edge: 'Dichroic edge', rf: 'Matching layer (RF)' };
const clampN = (v, lo, hi, d) => (isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
/* the specification, normalised: the medium's index n0, the substrate's ns, the band lo to hi (nm), the angles theta0
   (0 unless given: JEKfilm's band of angles) to theta (degrees), the polarisation judged ('avg' of s and p, 's' or 'p'), the design wavelength (nm; the band's middle
   when left out), and for a splitter its reflectance (%), for an edge the wavelength it turns at and which side passes.
   A substrate with dispersion gives nsAt too, its index at any nm (JEKfilm's glasses, core/film.js filmSpec): every
   figure over the band then takes it there, and ns is its value at the design wavelength */
export function coatSpec(o) {
  o = o || {};
  const target = COAT_TARGETS[o.target] ? o.target : 'ar';
  const lo = clampN(o.lo, 100, 1e9, target === 'rf' ? 11.5e6 : 450), hi = Math.max(lo, clampN(o.hi, 100, 1e9, target === 'rf' ? 13.5e6 : 650));
  const theta = clampN(o.theta, 0, 89, 0);
  return { ...(typeof o.nsAt === 'function' ? { nsAt: o.nsAt } : {}), target, n0: clampN(o.n0, 1, 20, 1), ns: clampN(o.ns, 1, 20, 1.5168), lo, hi, theta, theta0: Math.min(theta, clampN(o.theta0, 0, 89, 0)), pol: ['s', 'p'].includes(o.pol) ? o.pol : 'avg',
    design: clampN(o.design, 100, 1e9, (lo + hi) / 2), R: clampN(o.R, 0, 100, 50), edge: clampN(o.edge, 100, 1e9, (lo + hi) / 2), passBelow: o.passBelow !== false };
}
/* the substrate's index at nm */
export const coatNs = (spec, nm) => (spec.nsAt ? spec.nsAt(nm) : spec.ns);
/* the stack's power reflectance from n0 into ns at cosine ci and wavelength nm, for the polarisation asked; not a
   number where the substrate has no index (stackAmp gives 0 there, as for a stack that divides by nothing) */
export function stackR(layers, n0, ns, ci, nm, pol) {
  if (Number.isNaN(ns)) return NaN;
  const r = p => cabs2(stackAmp(layers, n0, ns, ci, nm, p));
  // (square on s and p are one, so a stack of films, which are slower to read, is gone through once)
  return pol === 's' || (ci === 1 && hasFilm(layers)) ? r('s') : pol === 'p' ? r('p') : (r('s') + r('p')) / 2;
}
/* what the reflectance should be at nm, for the target */
export function coatWant(spec, nm) {
  switch (spec.target) {
    case 'hr': return 1;
    case 'split': return spec.R / 100;
    case 'edge': return (nm < spec.edge) === spec.passBelow ? 0 : 1;
    default: return 0;
  }
}
/* an edge's two sides within the band, its own wavelength ± 2% left out: from where to where the reflected one runs, and
   the passed one ([from, to] nm, to a tenth of one at the edge), null for a side of which the band has nothing, or not a tenth */
export function coatSides(spec) {
  const lo = 0.98 * spec.edge, hi = 1.02 * spec.edge, { min, max, floor, ceil } = Math;
  const lo1 = floor(lo * 10 + 1e-6) / 10, hi1 = ceil(hi * 10 - 1e-6) / 10;
  const under = spec.lo < lo1 ? [spec.lo, min(spec.hi, lo1)] : null, over = spec.hi > hi1 ? [max(spec.lo, hi1), spec.hi] : null;
  return spec.passBelow ? { refl: over, pass: under } : { refl: under, pass: over };
}
/* the sample points the stack is judged at: wavelengths across the band and angles from theta0 to theta */
function samples(spec, nW, nA) {
  const nms = [], cis = [];
  for (let i = 0; i < nW; i++) nms.push(spec.lo + (spec.hi - spec.lo) * (nW > 1 ? i / (nW - 1) : 0.5));
  const a0 = spec.theta0 || 0;
  for (let j = 0; j < nA; j++) cis.push(Math.cos((a0 + (spec.theta - a0) * (nA > 1 ? j / (nA - 1) : 0)) * Math.PI / 180));
  return { nms, cis };
}
/* the merit: the mean square of R − target over the band and the angles (an edge's own wavelength ± 2% left out, as no
   stack turns in no width) */
export function coatMerit(layers, spec, nW = 41, nA = 5) {
  const { nms, cis } = samples(spec, nW, spec.theta > (spec.theta0 || 0) ? nA : 1);
  let sum = 0, cnt = 0;
  for (const nm of nms) {
    if (spec.target === 'edge' && Math.abs(nm - spec.edge) < 0.02 * spec.edge) continue;
    const want = coatWant(spec, nm), ns = coatNs(spec, nm);
    for (const ci of cis) { const e = stackR(layers, spec.n0, ns, ci, nm, spec.pol) - want; sum += e * e; cnt++; }
  }
  return cnt ? sum / cnt : 0;
}
/* the wavelengths across the band that every figure and curve of a coating is read at (its mean, largest and least, the
   limits of JEKfilm's Make it, its tolerance runs), so one figure is the same wherever it is shown */
export const COAT_POINTS = 121;
/* whether the substrate has an index at λ₀ and at every wavelength the band's figures are read at */
export const coatKnown = spec => { for (let i = 0; i < COAT_POINTS; i++) if (!isFinite(coatNs(spec, spec.lo + (spec.hi - spec.lo) * i / (COAT_POINTS - 1)))) return false; return isFinite(spec.ns); };
/* the reflectance across the band at an angle (degrees), N points: { nms, R } */
export function coatCurve(layers, spec, deg, N = COAT_POINTS) {
  const ci = Math.cos((deg || 0) * Math.PI / 180), nms = [], R = [];
  for (let i = 0; i < N; i++) { const nm = spec.lo + (spec.hi - spec.lo) * i / (N - 1); nms.push(nm); R.push(stackR(layers, spec.n0, coatNs(spec, nm), ci, nm, spec.pol)); }
  return { nms, R };
}
/* the reflectance against the angle at the design wavelength, s and p: { degs, s, p } */
export function coatAngles(layers, spec, N = 91) {
  const degs = [], s = [], p = [];
  for (let i = 0; i < N; i++) { const d = 89 * i / (N - 1), ci = Math.cos(d * Math.PI / 180); degs.push(d); s.push(stackR(layers, spec.n0, spec.ns, ci, spec.design, 's')); p.push(stackR(layers, spec.n0, spec.ns, ci, spec.design, 'p')); }
  return { degs, s, p };
}
/* the figures a designer reads: the mean and worst reflectance over the band at the smallest angle (square on unless
   theta0 is given) and at the largest, the reflectance at the design wavelength at the smallest angle, and the merit */
export function coatSummary(layers, spec) {
  const at = deg => { const c = coatCurve(layers, spec, deg); let m = 0, w = 0; for (const r of c.R) { m += r; w = Math.max(w, r); } return { mean: m / c.R.length, worst: w }; };
  const a0 = spec.theta0 || 0, c0 = at(a0), ct = spec.theta > a0 ? at(spec.theta) : c0;
  return { mean: c0.mean, worst: c0.worst, meanAt: ct.mean, worstAt: ct.worst, design: stackR(layers, spec.n0, spec.ns, Math.cos(a0 * Math.PI / 180), spec.design, spec.pol), merit: coatMerit(layers, spec), bare: ((spec.n0 - spec.ns) / (spec.n0 + spec.ns)) ** 2 };
}
/* Work that takes its time is written as steps (a generator, saying how far it has come at each): run a few at a time
   it leaves the page free, or can be told of and stopped; toEnd runs it through at once */
export function toEnd(steps) { for (;;) { const s = steps.next(); if (s.done) return s.value; } }
/* ---------- Optimising the thicknesses ----------
   Nelder–Mead on the layers' thicknesses (each held between a hundredth of a quarter wave and four waves of optical
   thickness at the design wavelength), from where they stand, with restarts. Returns the layers as improved, and the
   merit before and after; the indices are left as they are (choose them, then let the thicknesses settle). opts.merit: what
   it is judged by, coatMerit unless given (the Coating designer's filmMerit); opts.learn(layers), told of the best at the end of a round, says whether the
   merit has changed for it; opts.mend(start, out, before, after), { layers, value, again }, a stack to have in place of the one come to (again: said of the result); opts.close, the share of the merit within which a simplex is done (else as near as numbers go). Its steps
   (coatOptimising) each say { round, of, part: how much of the round's tries at most are made }. */
export const coatOptimise = (layers, spec, opts) => toEnd(coatOptimising(layers, spec, opts));
export function* coatOptimising(layers, spec, opts) {
  opts = opts || {};
  const n = layers.length, merit = opts.merit || coatMerit;
  if (!n) return { layers: [], before: merit(layers, spec), after: merit(layers, spec), evals: 0 };
  // each thickness's scale: a quarter wave at the design wavelength, or for a metal 20 nm (its quarter wave would be
  // microns of an opaque film): held between a hundredth and sixteen times it
  const scale = L => (L.metal ? 20 : qwot(L.n, spec.design));
  const lo = layers.map(L => 0.01 * scale(L)), hi = layers.map(L => 16 * scale(L));
  const clampD = x => x.map((v, i) => Math.min(hi[i], Math.max(lo[i], v)));
  let evals = 0;
  const f = x => { evals++; return merit(layers.map((L, i) => layerOf(L, x[i])), spec, opts.nW || 25, opts.nA || 3); };
  // a thickness not given (blank, or not a number) starts at a quarter wave
  let best = clampD(layers.map(L => (isFinite(L.d) ? L.d : scale(L)))), fBest = f(best);
  const rounds = opts.rounds || 3, maxIt = opts.maxIt || 150 * n, close = opts.close || 0;
  for (let round = 0; round < rounds; round++) {
    // the simplex: the best so far and one point per thickness, stepped by a tenth of a quarter wave (more each restart)
    const step = (0.3 + 0.3 * round);
    let S = [best].concat(best.map((_, i) => { const x = best.slice(); x[i] = Math.min(hi[i], x[i] + step * scale(layers[i])); return clampD(x); }));
    let F = S.map(f);
    for (let it = 0; it < maxIt; it++) {
      yield { round: round + 1, of: rounds, part: it / maxIt };
      const ord = F.map((v, i) => i).sort((a, b) => F[a] - F[b]);
      S = ord.map(i => S[i]); F = ord.map(i => F[i]);
      if (F[n] - F[0] < 1e-12 * (1 + F[0]) + close * F[0]) break;
      const c = new Array(n).fill(0);
      for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) c[k] += S[i][k] / n;
      const xr = clampD(c.map((v, k) => v + (v - S[n][k]))), fr = f(xr);
      if (fr < F[0]) {
        const xe = clampD(c.map((v, k) => v + 2 * (v - S[n][k]))), fe = f(xe);
        if (fe < fr) { S[n] = xe; F[n] = fe; } else { S[n] = xr; F[n] = fr; }
      } else if (fr < F[n - 1]) { S[n] = xr; F[n] = fr; }
      else {
        const xc = clampD(c.map((v, k) => v + 0.5 * (S[n][k] - v))), fc = f(xc);
        if (fc < F[n]) { S[n] = xc; F[n] = fc; }
        else for (let i = 1; i <= n; i++) { S[i] = clampD(S[i].map((v, k) => S[0][k] + 0.5 * (v - S[0][k]))); F[i] = f(S[i]); }
      }
    }
    const i0 = F.indexOf(Math.min(...F));
    if (F[i0] < fBest) { fBest = F[i0]; best = S[i0]; }
    // (more to go by from here on: the best is measured again by it)
    if (opts.learn && round < rounds - 1 && opts.learn(layers.map((L, i) => layerOf(L, best[i])))) fBest = f(best);
  }
  // before and after on the one sampling the designer reports (the search's is coarser); never a stack worse than the start
  const start = layers.map(L => layerOf(L, isFinite(L.d) ? L.d : +scale(L).toFixed(3))), before = merit(start, spec);
  let again = false, out = layers.map((L, i) => layerOf(L, +best[i].toFixed(3))), after = merit(out, spec);
  if (opts.mend) { const m = opts.mend(start, out, before, after); if (m) { out = m.layers; after = m.value; again = m.again; } }
  return after <= before ? { layers: out, before, after, evals, ...(again ? { again } : {}) } : { layers: start, before, after: before, evals, ...(again ? { again } : {}) };
}
/* a JEKfilm coating (a .jekfilm's data) as a face's coating: its stack at its design wavelength, named; src, when
   given ({ id, v }: the cloud coating and its version), links the face to it. The substrate and the angles judged are
   the design's; the face keeps its own glass. turned: it was designed for light leaving the denser side (n0 above the
   substrate's index), and a face lists its layers from the thinner side, so they are turned round. */
export function coatFromFilm(d, src, turned) {
  d = d && typeof d === 'object' ? d : {};
  const spec = d.spec && typeof d.spec === 'object' ? d.spec : {};
  const design = clampN(spec.design, 100, 1e9, 550), layers = (Array.isArray(d.layers) ? d.layers : []).filter(L => L && isFinite(+L.n) && isFinite(+L.d)).slice(0, 200).map(L => normLayerMat({ n: Math.max(1, +L.n), d: Math.max(0, +L.d), ...(METAL_NK[L.metal] ? { metal: L.metal } : {}) }, L, design));
  return { mode: 'stack', design, layers: turned ? layers.reverse() : layers, ...(turned ? { turned: true } : {}), label: String(d.name || 'Coating').slice(0, 120), ...(src && src.id ? { src: { id: String(src.id), v: +src.v || 1 } } : {}) };
}
/* a JEKfilm coating designed on another glass than this face's: both indices at its design wavelength and what that
   costs, R square on as designed and on this face, from the thinner side (nThin: air unless given, a cemented face's
   thinner glass; the design's is sub.from). Shown when either side differs by more than 0.005 */
export function filmSubCost(coat, nFace, nThin = 1) {
  if (!coat || !coat.sub || !isFinite(nFace) || !isFinite(nThin)) return null;
  const from = coat.sub.from || 1;
  if (Math.abs(nFace - coat.sub.n) <= 0.005 && Math.abs(nThin - from) <= 0.005) return null;
  const R = (n0, ns) => cabs2(stackAmp(coat.layers, n0, ns, 1, coat.design, 's'));
  return { design: R(from, coat.sub.n), here: R(nThin, nFace) };
}
/* the stack as a part's coating (state/project.js normCoat takes it): a single RF matching layer keeps the label the
   quote and the manufacturable check look for */
export function coatToStack(layers, spec, label) {
  const one = layers.length === 1 && spec.target === 'rf';
  return { mode: 'stack', design: spec.target === 'rf' ? Math.round(spec.design) : +(+spec.design).toFixed(4), layers: layers.map(L => layerOf({ ...L, n: +L.n }, +L.d)), ...(one ? { label: 'Matching layer' } : label ? { label: String(label).slice(0, 120) } : {}) };
}
