import { randn, seededRng } from './numeric.js';
import { COAT_POINTS, coatCurve, coatMerit, coatNs, coatSides, stackR, toEnd } from './coatdesign.js';

/* ==========================================================================
   Tolerancing: how a coating fares as made. Each run gives every layer a thickness error drawn from a normal
   distribution, σ as a share of the layer (kind 'rel', σ in %) or in nanometres (kind 'abs'), the same seed giving the
   same runs; the curve square on (at the smallest angle judged) and the merit of each run are kept, the
   merit judged at the same wavelengths and angles as the design's own, so at σ 0 they are one figure. Returned: the
   nominal curve, the 5th, 50th and 95th percentiles at each wavelength, and the merit and the band's mean and largest
   reflectance as nominal, median and 90th percentile; the figures the coating is judged by (rows, by its target: an AR's
   mean and largest R, a mirror's mean and smallest, a splitter's smallest and largest, an edge's smallest on the side it
   reflects and largest on the side it passes), each with the value nine runs in ten do as well as or better than; and
   each run's stack (stacks), for the yield (core/film-make.js).
   ========================================================================== */
export const TOL_DEFAULT = { kind: 'rel', sigma: 1, runs: 200, seed: 1 };
export function normFilmTol(t) {
  t = t && typeof t === 'object' ? t : {};
  const num = (v, lo, hi, d) => (isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : d);
  return { kind: t.kind === 'abs' ? 'abs' : 'rel', sigma: num(t.sigma, 0, 50, 1), runs: Math.round(num(t.runs, 10, 2000, 200)), seed: Math.round(num(t.seed, 1, 1e9, 1)) };
}
const tolPct = (sorted, p) => { if (!sorted.length) return NaN; const x = (sorted.length - 1) * p, i = Math.floor(x), f = x - i; return sorted[i] + (sorted[Math.min(sorted.length - 1, i + 1)] - sorted[i]) * f; };
/* the value nine runs in ten do as well as or better than: better is less for op 'le', more for 'ge' */
export function nineInTen(vals, op) {
  const s = vals.slice().sort((a, b) => (op === 'le' ? a - b : b - a));
  return s.length ? s[Math.ceil(9 * s.length / 10) - 1] : NaN;
}
/* the figures of a coating's reflectance across the band at the smallest angle that it is judged by: [{ key, label, op,
   of(R, layers) }], R the curve at nms, as Make it's limits name them; an edge's two sides each to its own ends, which
   seldom fall on a point of the curve (coatSides), a side outside the band without a figure */
export function tolFigures(spec, nms) {
  const least = R => Math.min(...R), most = R => Math.max(...R), mean = { key: 'mean', label: 'R mean', of: R => R.reduce((a, r) => a + r, 0) / R.length };
  const min = { key: 'min', label: 'R min', op: 'ge', of: least }, max = { key: 'max', label: 'R max', op: 'le', of: most };
  if (spec.target === 'hr') return [{ ...mean, op: 'ge' }, min];
  if (spec.target === 'split') return [min, max];
  if (spec.target !== 'edge') return [{ ...mean, op: 'le' }, max];
  const side = coatSides(spec), ci = Math.cos((spec.theta0 || 0) * Math.PI / 180);
  const on = r => (R, layers) => R.filter((v, i) => nms[i] >= r[0] && nms[i] <= r[1]).concat(r.map(nm => stackR(layers, spec.n0, coatNs(spec, nm), ci, nm, spec.pol)));
  return [{ key: 'refl', label: 'R min, reflected side', op: 'ge', has: side.refl, of: (at => (R, L) => least(at(R, L)))(on(side.refl)) },
    { key: 'pass', label: 'R max, passed side', op: 'le', has: side.pass, of: (at => (R, L) => most(at(R, L)))(on(side.pass)) }].filter(f => f.has);
}
export const filmTolerance = (layers, spec, tol) => toEnd(filmTolerancing(layers, spec, tol));
/* its steps, one a run: how many are made */
export function* filmTolerancing(layers, spec, tol) {
  const T = normFilmTol(tol), rnd = seededRng(T.seed), N = COAT_POINTS, a0 = spec.theta0 || 0;
  const stat = R => { let m = 0, w = 0; for (const r of R) { m += r; w = Math.max(w, r); } return [m / R.length, w]; };
  const nom = coatCurve(layers, spec, a0, N), nomMerit = coatMerit(layers, spec), [nomMean, nomWorst] = stat(nom.R);
  const cols = nom.nms.map(() => []), merits = [], means = [], worsts = [], stacks = [];
  const figs = tolFigures(spec, nom.nms), got = figs.map(() => []);
  for (let r = 0; r < T.runs; r++) {
    const L = layers.map(x => ({ ...x, d: Math.max(0, T.kind === 'rel' ? x.d * (1 + T.sigma / 100 * randn(rnd)) : x.d + T.sigma * randn(rnd)) }));
    stacks.push(L);
    const c = coatCurve(L, spec, a0, N);
    c.R.forEach((v, i) => cols[i].push(v));
    const [m, w] = stat(c.R);
    figs.forEach((f, i) => got[i].push(f.of(c.R, L)));
    means.push(m); worsts.push(w); merits.push(coatMerit(L, spec));
    yield r + 1;
  }
  for (const c of cols) c.sort((a, b) => a - b);
  for (const a of [merits, means, worsts]) a.sort((x, y) => x - y);
  const rows = [{ key: 'merit', label: 'Merit', op: 'le', nominal: nomMerit, median: tolPct(merits, 0.5), nine: nineInTen(merits, 'le') },
    ...figs.map((f, i) => ({ key: f.key, label: f.label, op: f.op, nominal: f.of(nom.R, layers), median: tolPct(got[i].slice().sort((a, b) => a - b), 0.5), nine: nineInTen(got[i], f.op) }))];
  const three = (nominal, s) => ({ nominal, median: tolPct(s, 0.5), p90: tolPct(s, 0.9) });
  return { tol: T, nms: nom.nms, nominal: nom.R, p5: cols.map(c => tolPct(c, 0.05)), p50: cols.map(c => tolPct(c, 0.5)), p95: cols.map(c => tolPct(c, 0.95)),
    merit: three(nomMerit, merits), mean: three(nomMean, means), worst: three(nomWorst, worsts), rows, stacks };
}
