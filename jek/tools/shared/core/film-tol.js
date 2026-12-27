import { randn, seededRng } from './numeric.js';
import { coatSides, toEnd } from './coatdesign.js';
import { bandAs, bandGrid, bandMean, bandMeanWorst, bandRow, bandWorst, readCoat, readMerit } from './film-band.js';

/* ==========================================================================
   Tolerancing: how a coating fares as made. Each run gives every layer a thickness error drawn from a normal
   distribution, σ as a share of the layer (kind 'rel', σ in %) or in nanometres (kind 'abs'), the same seed giving the
   same runs; the curve square on (at the smallest angle judged) and the merit of each run are kept, the
   merit judged at the same wavelengths and angles as the design's own, so at σ 0 they are one figure. Returned: the
   nominal curve (at the wavelengths the design is read at: film-band.js), the 5th, 50th and 95th percentiles at each wavelength, and the merit and the band's mean and largest
   reflectance as nominal, median and 90th percentile; the nominal curve as it is drawn, with its largest and smallest in it (line); the figures the coating is judged by (rows, by its target: an AR's
   mean and largest R, a mirror's mean and smallest, a splitter's smallest and largest and the least it lets through (T min), an edge's smallest on the side it
   reflects and largest on the side it passes), each over the angles judged as well, as Make it's limits are (a mean at the worst of them), with the value nine runs in ten do as well as or better than; and
   each run's stack (stacks), for the yield (core/film-make.js).
   ========================================================================== */
export const TOL_DEFAULT = { kind: 'rel', sigma: 1, runs: 200, seed: 1 };
/* the least and the most σ and the runs can be */
export const TOL_WITHIN = { sigma: [0, 50], runs: [10, 2000] };
export function normFilmTol(t) {
  t = t && typeof t === 'object' ? t : {};
  const num = (v, lo, hi, d) => (isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : d);
  return { kind: t.kind === 'abs' ? 'abs' : 'rel', sigma: num(t.sigma, ...TOL_WITHIN.sigma, 1), runs: Math.round(num(t.runs, ...TOL_WITHIN.runs, 200)), seed: Math.round(num(t.seed, 1, 1e9, 1)) };
}
const tolPct = (sorted, p) => { if (!sorted.length) return NaN; const x = (sorted.length - 1) * p, i = Math.floor(x), f = x - i; return sorted[i] + (sorted[Math.min(sorted.length - 1, i + 1)] - sorted[i]) * f; };
/* the value nine runs in ten do as well as or better than: better is less for op 'le', more for 'ge' */
export function nineInTen(vals, op) {
  const s = vals.slice().sort((a, b) => (op === 'le' ? a - b : b - a));
  return s.length ? s[Math.ceil(9 * s.length / 10) - 1] : NaN;
}
/* the figures of a coating's reflectance across the band and the angles judged that it is judged by: [{ key, label, op,
   on, of(band) }], band the reflectance read over on, as Make it's limits name them and take them; an edge's two sides each to its
   own ends (coatSides), a side outside the band without a figure */
export function tolFigures(spec) {
  const worst = op => b => bandWorst(b, op).v, mean = op => ({ key: 'mean', label: 'R mean', op, of: b => bandMeanWorst(b, op).v });
  const min = { key: 'min', label: 'R min', op: 'ge', of: worst('ge') }, max = { key: 'max', label: 'R max', op: 'le', of: worst('le') };
  if (spec.target === 'hr') return [mean('ge'), min];
  // (what is let through too, which a splitter is judged by as much: what R leaves, unless a layer absorbs)
  if (spec.target === 'split') return [min, max, { key: 'tmin', label: 'T min', op: 'ge', of: b => { const T = bandAs(b, 'T'); return T.whole ? 1 - bandWorst(b, 'le').v : bandWorst(T, 'ge').v; } }];
  if (spec.target !== 'edge') return [mean('le'), max];
  const side = coatSides(spec);
  return [{ key: 'refl', label: 'R min, reflected side', op: 'ge', on: side.refl, of: worst('ge') }, { key: 'pass', label: 'R max, passed side', op: 'le', on: side.pass, of: worst('le') }].filter(f => f.on);
}
export const filmTolerance = (layers, spec, tol) => toEnd(filmTolerancing(layers, spec, tol));
/* its steps, one a run: how many are made. each(L, reading), when given, is told of each run's stack and what was read of it
   (film-band.js readCoat), so that the yield need not read it again */
export function* filmTolerancing(layers, spec, tol, each) {
  const T = normFilmTol(tol), rnd = seededRng(T.seed), grid = bandGrid(layers, spec), a0 = spec.theta0 || 0, figs = tolFigures(spec);
  const read = L => {
    // (what the merit is taken over has the smallest angle in it)
    const all = readCoat(L, spec, grid), c = all.at(a0);
    return { all, R: bandRow(c), nms: c.nms, mean: bandMean(c), worst: bandWorst(c, 'le').v, merit: readMerit(all), figs: figs.map(f => f.of((all.parts.find(p => p.key === f.key) || all.parts[0]).band)) };
  };
  const nom = read(layers), nomMerit = nom.merit, nomMean = nom.mean, nomWorst = nom.worst;
  // (the nominal curve as it is drawn: its largest and smallest in it, whichever wavelength they are at)
  const drawn = new Map(nom.nms.map((nm, i) => [nm, nom.R[i]])); for (const op of ['le', 'ge']) { const w = bandWorst(nom.all.at(a0), op); if (isFinite(w.nm)) drawn.set(w.nm, w.v); }
  const line = [...drawn].sort((a, b) => a[0] - b[0]);
  const cols = nom.nms.map(() => []), merits = [], means = [], worsts = [], stacks = [], got = figs.map(() => []);
  for (let r = 0; r < T.runs; r++) {
    const L = layers.map(x => ({ ...x, d: Math.max(0, T.kind === 'rel' ? x.d * (1 + T.sigma / 100 * randn(rnd)) : x.d + T.sigma * randn(rnd)) }));
    stacks.push(L);
    const c = read(L);
    if (each) each(L, c.all);
    c.R.forEach((v, i) => cols[i].push(v));
    c.figs.forEach((v, i) => got[i].push(v));
    means.push(c.mean); worsts.push(c.worst); merits.push(c.merit);
    yield r + 1;
  }
  for (const c of cols) c.sort((a, b) => a - b);
  for (const a of [merits, means, worsts]) a.sort((x, y) => x - y);
  const rows = [{ key: 'merit', label: 'Merit', op: 'le', nominal: nomMerit, median: tolPct(merits, 0.5), nine: nineInTen(merits, 'le') },
    ...figs.map((f, i) => ({ key: f.key, label: f.label, op: f.op, nominal: nom.figs[i], median: tolPct(got[i].slice().sort((a, b) => a - b), 0.5), nine: nineInTen(got[i], f.op) }))];
  const three = (nominal, s) => ({ nominal, median: tolPct(s, 0.5), p90: tolPct(s, 0.9) });
  return { tol: T, nms: nom.nms, nominal: nom.R, line: { nms: line.map(p => p[0]), R: line.map(p => p[1]) }, p5: cols.map(c => tolPct(c, 0.05)), p50: cols.map(c => tolPct(c, 0.5)), p95: cols.map(c => tolPct(c, 0.95)),
    merit: three(nomMerit, merits), mean: three(nomMean, means), worst: three(nomWorst, worsts), rows, stacks };
}
