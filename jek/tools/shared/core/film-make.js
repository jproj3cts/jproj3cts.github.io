import { hasFilm } from './coatings.js';
import { COAT_POINTS, coatKnown, coatNs, coatSides, coatWant, stackR, toEnd } from './coatdesign.js';
import { bandAs, bandGrid, bandMeanWorst, bandWorst, readCoat } from './film-band.js';
import { nineInTen } from './film-tol.js';
import { stackT } from './face-pol.js';
import { cabs2 } from './numeric.js';

/* ==========================================================================
   What a coater needs: the specification of the coating and the substrate it is on, kept with the coating (make), and
   the performance it is accepted against (nothing of the part beyond its substrate: that is the part's drawing's). The limits follow the coating's target, each with the value the design gives over the band and
   the angles judged, for the polarisation chosen, so a requirement the design itself misses shows before it is sent:
     ar      R mean ≤, R max ≤, T mean ≥            hr     R min ≥, R mean ≥
     split   R ≥ R − tol, R ≤ R + tol, T min ≥     edge   R ≥ on the reflected side; R ≤ and T ≥ on the passed side
   (the edge ± 2% left out). T is what one coated surface passes into the substrate (stackT, absorption counted).
   A mean is over its wavelengths at the worst of the angles judged (film-band.js bandMeanWorst), never over the angles as well.
   The limits are those a person gave. Any other is a suggestion (auto), from the design with a margin (a splitter's T min follows its
   limit on R max and what the stack absorbs, so that the two ask for one thing): it is offered, and is asked of nobody until it is taken.
   Each may be for wavelengths of its own, and some are suggested only when asked for: T min of an
   anti-reflection coating, and R at λ₀ (over the angles judged). In the file (make), all optional: limits { key: % } those
   given; bands { key: [from, to] nm } the wavelengths of those that have their own; use { key: false } one not suggested, { key:
   true } one suggested that would not be (both from files of before suggestions were that).
   ========================================================================== */
export const MAKE_DURABILITY = {
  'mil-48497': 'MIL-C-48497A: moderate abrasion, adhesion, humidity',
  'mil-675': 'MIL-C-675C: severe abrasion, adhesion, humidity, salt',
  'iso-9211': 'ISO 9211-4: the tests named with the order',
  maker: 'The maker’s own standard coating durability',
};
const mnum = (v, lo, hi, d) => (v === null || v === undefined || v === '' || !isFinite(+v) ? d : Math.min(hi, Math.max(lo, +v)));
/* the least and the most a splitter's tolerance can be, in % */
export const SPLIT_WITHIN = [0.1, 50];
/* a number without what rounding left on its end (5.6000000000000005, kept so in a file) */
const noNoise = v => +(+v).toPrecision(12);
/* a wavelength or an angle as it is written: to ten figures */
export const specNum = v => String(+(+v).toPrecision(10));
export function normMake(m) {
  m = m && typeof m === 'object' ? m : {};
  const all = (o, take) => { const out = {}; for (const [k, v] of Object.entries(o && typeof o === 'object' ? o : {})) if (/^[a-z]{2,8}$/.test(k)) { const t = take(v); if (t !== undefined) out[k] = t; } return out; };
  const limits = all(m.limits, v => (v !== null && v !== '' && isFinite(+v) ? noNoise(Math.min(100, Math.max(0, +v))) : undefined));
  const nm = v => noNoise(Math.min(20000, Math.max(100, +v)));
  const bands = all(m.bands, v => (Array.isArray(v) && v.length === 2 && v.every(x => x !== null && x !== '' && isFinite(+x)) ? [nm(Math.min(v[0], v[1])), nm(Math.max(v[0], v[1]))] : undefined));
  const use = all(m.use, v => (typeof v === 'boolean' ? v : undefined));
  return { durability: MAKE_DURABILITY[m.durability] ? m.durability : 'mil-48497', witness: m.witness !== false, splitTol: noNoise(mnum(m.splitTol, ...SPLIT_WITHIN, 3)), limits,
    ...(Object.keys(bands).length ? { bands } : {}), ...(Object.keys(use).length ? { use } : {}) };
}
/* a limit given (v in %, or undefined: given no more), its wavelengths ([from, to], or null: the band's again), rows of suggestions taken as
   one's own, one given no more nor its wavelengths, and a splitter's reflectance wanted and its tolerance, which the limits on R that are just those
   go with, in a coating's make */
export function setLimit(m, key, v) {
  if (v === undefined) { delete m.limits[key]; return; }
  m.limits[key] = Math.min(100, Math.max(0, v));
  if (m.use && m.use[key] === false) delete m.use[key];
}
export function setLimitBand(m, key, on) { m.bands = { ...m.bands }; if (on) m.bands[key] = on; else delete m.bands[key]; }
export function takeLimits(m, rows) { for (const r of rows) if (isFinite(r.value)) setLimit(m, r.key, r.value); }
export function dropLimit(m, key) { delete m.limits[key]; setLimitBand(m, key, null); if (m.use) delete m.use[key]; }
export function wantSplit(f, R, tol) {
  const m = f.make, was = f.spec.R;
  for (const [key, s] of [['min', -1], ['max', 1]]) if (m.limits[key] !== undefined && Math.abs(m.limits[key] - pctIn(was + s * m.splitTol, 6)) < 1e-9) m.limits[key] = pctIn(R + s * tol, 6);
  f.spec.R = R; m.splitTol = tol;
}
/* one coated surface's transmittance into the substrate at nm and cosine ci, for the polarisation judged (or pol): the
   layers in the order the light meets them whichever medium is the denser, as stackR takes them (a face's faceAmps turns
   them round for light from the glass, its layers being listed from the air). The field's |t|² times n cos θ beyond over
   n cos θ before; past the critical angle nothing */
export function surfaceT(layers, spec, ci, nm, pol = spec.pol) {
  const n0 = spec.n0, ns = coatNs(spec, nm), k = 1 - (n0 / ns) * (n0 / ns) * (1 - ci * ci);
  if (k <= 0) return 0;
  const norm = ns * Math.sqrt(k) / (n0 * ci), T = q => cabs2(stackT(layers, n0, ns, ci, nm, q)) * norm;
  return ci === 1 && hasFilm(layers) ? T('s') : pol === 's' || pol === 'p' ? T(pol) : (T('s') + T('p')) / 2;
}
/* a default limit: the design's value with its margin, rounded outwards to two figures (a R at most) or down to a tenth
   (a T or R at least), between nothing and all of it; written with its own decimals and no more (what is left of a power
   of ten times a whole number is 0.0024999999999999996). Not a number stays so: there is no limit to give */
const pctIn = (v, dp) => +Math.min(100, Math.max(0, v)).toFixed(dp);
const up = v => { if (Number.isNaN(v)) return NaN; if (!(v > 1e-9)) return 0.01; const e = Math.floor(Math.log10(v)) - 1; return pctIn(e < 0 ? Math.ceil(v * Math.pow(10, -e) - 1e-9) / Math.pow(10, -e) : Math.ceil(v), Math.max(0, -e)); };
const down = v => pctIn(Math.floor(v * 10 + 1e-6) / 10, 1);
/* whether a figure is on the right side of its limit (or on it, but for rounding) */
export const limitMet = (v, op, limit) => (op === 'le' ? v <= limit + 1e-9 : v >= limit - 1e-9);
/* a range of wavelengths in words, or the one */
export const rangeText = r => (r[1] > r[0] ? specNum(r[0]) + '–' + specNum(r[1]) + ' nm' : specNum(r[0]) + ' nm');
/* The requirement rows for the coating: [{ key, q ('R' | 'T'), label, op ('le' | 'ge'), value, auto (not set by hand), design, at ({ nm, deg } where the design gives that; a mean's { deg } alone),
   ok, where, on: [from, to] nm, base (its wavelengths when it has none of its own), own, used }]. allLimits gives every
   one that there could be, used (given or suggested) or not; makeLimits those given, which the coating is accepted against; suggestedLimits the suggestions beside them. reading: what has been read of it
   already (film-band.js readCoat). Where the substrate has no index somewhere in the band or at λ₀ there is nothing the
   design gives, nothing to suggest, and none met. why: '' of a limit the design can be judged by, else why it cannot be, in words: the substrate has no index
   somewhere over its wavelengths, so there is no figure (design is not a number) and it is neither met nor missed */
export const makeLimits = (f, spec, make, reading) => allLimits(f, spec, make, reading).filter(r => !r.auto);
export const suggestedLimits = (f, spec, make, reading) => allLimits(f, spec, make, reading).filter(r => r.auto && r.used);
/* why there is no figure over nms, the wavelengths of on, in words: '' when the substrate has an index at each */
function noIndex(f, spec, nms, on) {
  const none = nms.filter(nm => !isFinite(coatNs(spec, nm))).length, glass = f.spec && f.spec.sub && f.spec.sub.glass;
  return none ? (glass || 'the substrate') + (spec.opaque ? ' is not transparent at ' : ' has no index at ') + (none < nms.length ? 'some of ' : '') + rangeText(on) : '';
}
/* the rows the design cannot be judged by, in words: 'R max cannot be judged: N-BK7 has no index at 8500–10000 nm'; '' when there is none */
export function unjudgedWords(rows) {
  const of = new Map(); for (const r of rows) if (r.why) of.set(r.why, [...(of.get(r.why) || []), r.label]);
  return [...of].map(([why, labels]) => andList(labels) + ' cannot be judged: ' + why).join('; ');
}
export function allLimits(f, spec, make, reading = readCoat(f.layers, spec)) {
  const pc = v => 100 * v, set = (make && make.limits) || {}, bands = (make && make.bands) || {}, use = (make && make.use) || {}, known = coatKnown(spec), whole = [spec.lo, spec.hi];
  // a quantity over the band, a part of it (part: an edge's side), or wavelengths of a limit's own (own), wherever they are; T is what R
  // leaves where no layer absorbs over them
  const read = (q, part = 'band', own) => { const b = own ? reading.over(own) : reading.parts.find(p => p.key === part).band, as = b.as || (b.as = {}); return as[q] || (as[q] = bandAs(b, q)); };
  // (each gives the figure in %, and where it is: { nm, deg })
  const most = b => { const w = bandWorst(b, 'le'); return [pc(w.v), w]; }, least = b => { const w = b.whole ? bandWorst(b.whole, 'le') : bandWorst(b, 'ge'); return [pc(b.whole ? 1 - w.v : w.v), w]; }, mean = op => b => { const w = b.whole ? bandMeanWorst(b.whole, op === 'le' ? 'ge' : 'le') : bandMeanWorst(b, op); return [pc(b.whole ? 1 - w.v : w.v), { deg: w.deg }]; };
  const none = known ? '' : isFinite(spec.ns) ? noIndex(f, spec, Array.from({ length: COAT_POINTS }, (_, i) => spec.lo + (spec.hi - spec.lo) * i / (COAT_POINTS - 1)), whole) : noIndex(f, spec, [spec.design], [spec.design, spec.design]);
  const rows = [], got = key => rows.find(r => r.key === key);
  /* o.on: its wavelengths, the band's unless given (part: which side of an edge they are); more: there only when asked for; fixed: at λ₀, which it keeps */
  // (by: what a suggestion is, for suggestWords: the reflectance 'wanted' of a splitter with its tolerance, what the limit on R max 'leaves', or, else, the design's)
  const row = (key, label, op, of, dflt, o = {}) => {
    const w = !o.fixed && bands[key], base = o.on || whole;
    if (!w && o.on === null) return;
    const why = w && known ? noIndex(f, spec, reading.over(w).nms, w) : none, [design, at] = why ? [NaN, null] : of(read(label[0], o.part, w || (o.fixed ? o.on : null)));
    const value = set[key] !== undefined ? set[key] : known ? dflt(design, w) : NaN;
    rows.push({ key, q: label[0], label, op, value, auto: set[key] === undefined, design, at, why, ok: limitMet(design, op, value), where: rangeText(w || base), on: w || base, base, own: !!w, fixed: !!o.fixed, by: o.by || 'design', used: set[key] !== undefined || (o.more ? use[key] === true : use[key] !== false) });
  };
  const at0 = { on: [spec.design, spec.design], fixed: true, more: true }, tol = (make && make.splitTol) || 3;
  const some = v => up(v * 1.5), nearly = v => Math.min(99.9, down(v - 0.1)), tLess = v => down(v - 0.5);
  if (spec.target === 'ar') {
    row('max', 'R max', 'le', most, v => up(v * 1.3));
    // (no looser on the mean than on the largest, over the same wavelengths: 22 for the one and 21 for the other says two things)
    const max = got('max'); row('mean', 'R mean', 'le', mean('le'), (v, w) => (max.used && !max.own && !w ? Math.min(some(v), Math.max(max.value, up(v))) : some(v)));
    rows.reverse();
    row('tmean', 'T mean', 'ge', mean('ge'), tLess); row('tmin', 'T min', 'ge', least, tLess, { more: true }); row('lam', 'R at λ₀', 'le', most, some, at0);
  } else if (spec.target === 'hr') {
    row('min', 'R min', 'ge', least, v => Math.min(99.9, down(v - 0.2))); row('mean', 'R mean', 'ge', mean('ge'), nearly); row('lam', 'R at λ₀', 'ge', least, nearly, at0);
  } else if (spec.target === 'split') {
    const by = { by: 'wanted' }; row('min', 'R min', 'ge', least, () => pctIn(spec.R - tol, 6), by); row('max', 'R max', 'le', most, () => pctIn(spec.R + tol, 6), by);
    // what is let through when as much is reflected as may be (the limit above, set or not), less the most the stack absorbs
    row('tmin', 'T min', 'ge', least, (v, w) => {
      const max = got('max'); if (!max.used || Number.isNaN(v)) return tLess(v);
      const T = read('T', undefined, w), lost = T.whole ? 0 : most(read('A', undefined, w))[0], left = 100 - max.value - lost;
      return lost > 1e-7 ? down(left) : pctIn(100 - max.value, 6);
    }, { by: got('max').used ? 'leaves' : 'design' });
    row('lamlo', 'R at λ₀, least', 'ge', least, () => pctIn(spec.R - tol, 6), { ...at0, ...by }); row('lamhi', 'R at λ₀, most', 'le', most, () => pctIn(spec.R + tol, 6), { ...at0, ...by });
  } else if (spec.target === 'edge') {
    // each side as far as the band goes, judged over the wavelengths it names
    const { refl, pass } = coatSides(spec), high = v => Math.min(90, down(v - 1)), low = v => Math.max(5, up(v * 1.2)), up1 = coatWant(spec, spec.design) === 1;
    row('refl', 'R min, reflected side', 'ge', least, high, { on: refl, part: 'refl' });
    row('pass', 'R max, passed side', 'le', most, low, { on: pass, part: 'pass' }); row('tpass', 'T min, passed side', 'ge', least, high, { on: pass, part: 'pass' });
    row('lam', 'R at λ₀', up1 ? 'ge' : 'le', up1 ? least : most, up1 ? high : low, at0);
  }
  return rows;
}
/* which angle each mean among the limits is at, where there is more than one: 'R mean is at 30° and T mean at 0°, the worst angle for each'; '' when there is none */
export function meanAngles(rows, spec) {
  const means = spec.theta > spec.theta0 ? rows.filter(r => r.at && r.at.nm === undefined) : [];
  return means.length ? andList(means.map((r, i) => r.label + (i ? ' at ' : ' is at ') + specNum(+r.at.deg.toFixed(2)) + '°')) + ', the worst angle' + (means.length > 1 ? ' for each' : '') : '';
}
/* names in a row: a, b and c */
export const andList = a => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '');
/* where the suggested limits (rows) come from, in words: '' when there is none */
export function suggestWords(rows, spec, make) {
  const of = by => rows.filter(r => r.auto && r.by === by).map(r => r.label), list = andList, out = [], wanted = of('wanted'), leaves = of('leaves'), design = of('design');
  if (!wanted.length && !leaves.length) return design.length ? 'what the design does, with a margin' : '';
  if (wanted.length) out.push(list(wanted) + (wanted.length > 1 ? ' are' : ' is') + ' the reflectance wanted, ' + specNum(spec.R) + '% ± ' + specNum((make && make.splitTol) || 3) + '%');
  if (leaves.length) out.push(list(leaves) + ' is what the limit on R max leaves');
  if (design.length) out.push(list(design) + (design.length > 1 ? ' are' : ' is') + ' what the design does, with a margin');
  return out.join('; ');
}
/* an edge's side that the band has nothing of beyond the ± 2% left out, so that there is no limit on it: said in words */
export function noSide(spec) {
  const s = spec.target === 'edge' ? coatSides(spec) : null, none = s ? ['reflected', 'passed'].filter((w, i) => !(i ? s.pass : s.refl)) : [];
  return none.length ? 'No limit on the ' + none.join(' or the ') + ' side: the band, ' + specNum(spec.lo) + '–' + specNum(spec.hi) + ' nm, has nothing of it beyond the edge’s own ± 2% (' + specNum(0.98 * spec.edge) + '–' + specNum(1.02 * spec.edge) + ' nm), which is left out.' : '';
}
/* a figure beside its limit, rounded so that it never reads better than it is: up where it should be small (op 'le'),
   down where it should be large, to dp decimals, or to three figures below 10^(1-dp) as core/film.js dsFix writes it */
const limDp = (v, dp) => (v === 0 || Math.abs(v) >= Math.pow(10, 1 - dp) ? dp : 2 - Math.floor(Math.log10(Math.abs(v))));
export function roundWorse(v, op, dp = 3) {
  if (!isFinite(v)) return v;
  const n = limDp(v, dp), k = Math.pow(10, n), w = v * k;
  return n > 100 ? v : +((op === 'le' ? Math.ceil(w - 1e-6) : Math.floor(w + 1e-6)) / k).toFixed(n);
}
/* v beside its limit: v (the limit itself where they differ by rounding noise alone) and the decimals, dp or more, at
   which it reads on the side of the limit that it is on: 99.99999996 beside a least of 99.9995 is not 99.999, nor is
   5.6004 beside a most of 5.6 written 5.600. round: how it is to be rounded (for the worse unless said) */
export function besideLimit(v, op, limit, round = roundWorse, dp = 3) {
  if (!isFinite(v) || !Number.isFinite(limit)) return { v, dp };
  const in1 = x => (op === 'le' ? x <= limit : x >= limit), met = limitMet(v, op, limit);
  if (met && !in1(v)) v = limit;
  for (let n = dp; n <= 12; n++) if (in1(round(v, op, n)) === met) return { v, dp: n };
  return { v, dp: 12 };
}
export const roundNear = (v, op, dp = 3) => +(+v).toFixed(limDp(v, dp));
/* it in plain decimals (0.00774), as Make it and the specification print it, rounded for the worse and never reading on
   the wrong side of its limit, when given; no number: a dash. nearText: rounded to the nearest */
const plainText = (v, op, limit, round) => { const b = besideLimit(v, op, limit, round), r = round(b.v, op, b.dp); return !isFinite(r) ? '—' : r !== 0 && Math.abs(r) < 1e-6 ? r.toExponential(2) : r.toFixed(limDp(r, b.dp)); };
export const limText = (v, op, limit) => plainText(v, op, limit, roundWorse);
export const nearText = (v, op, limit) => (isFinite(v) && v < 1e-6 && v !== 0 ? (+v).toExponential(2) : plainText(v, op, limit, roundNear));
/* the yield: how many of the tolerance runs' stacks meet every limit of Make it, and each limit alone. The limits are
   the coating's own, those given, held fixed while each run is judged (without one there is nothing to judge by: no rows):
   { runs, pass (all limits that can be judged; none, when none can), rows: [{ key, label, op, value, nominal, pass, p10 (the value nine runs in ten do as well as or better than, nineInTen), why (it cannot be judged) }] } */
export const filmYield = (stacks, f, spec, make) => filmYieldOf(toEnd(yieldValues(stacks || [], f, spec, make)), f, spec, make);
/* what one run's stack gives for each limit there could be, used or not, over the wavelengths each has (reading: what has been read of it already, film-band.js readCoat) */
export const runValues = (f, spec, L, reading, make) => allLimits({ ...f, layers: L }, spec, make && make.bands ? { bands: make.bands } : null, reading).map(r => r.design);
/* what each run gives for each of the limits, whatever they are set to, in their order: [run][limit]; a step a run */
export function* yieldValues(stacks, f, spec, make) {
  const out = [], grid = bandGrid(f.layers, spec);        // (each run read where the design is)
  for (const L of stacks) { out.push(runValues(f, spec, L, readCoat(L, spec, grid), make)); yield out.length; }
  return out;
}
/* those values counted against the limits as they stand (quick, so done again whenever a limit is changed) */
export function filmYieldOf(vals, f, spec, make) {
  // (i: where its values are among a run's)
  const lims = allLimits(f, spec, make).map((r, i) => ({ r, i })).filter(q => !q.r.auto);
  const can = lims.filter(q => !q.r.why);
  return { runs: vals.length, pass: vals.filter(v => can.length && can.every(({ r, i }) => limitMet(v[i], r.op, r.value))).length,
    rows: lims.map(({ r, i }) => ({ key: r.key, label: r.label, op: r.op, value: r.value, own: r.own, where: r.where, why: r.why, nominal: r.design, pass: vals.filter(v => limitMet(v[i], r.op, r.value)).length, p10: nineInTen(vals.map(v => v[i]), r.op) })) };
}
/* k of n runs in per cent, in plain decimals: to a tenth, and to a hundredth under 1% or where a tenth would say all */
export const runsShare = (k, n) => (n ? (100 * k / n).toFixed(k && k < n && (k < 0.01 * n || k >= 0.9995 * n) ? 2 : 1) : '—');
/* a splitter judged on the mean of s and p at an angle, where the two are far apart: what the design reflects of each at
   λ₀, at the angles judged. In words; nothing for any other coating */
export function splitPols(f, spec) {
  if (spec.target !== 'split' || spec.pol !== 'avg' || !(spec.theta > 0) || !coatKnown(spec)) return '';
  const at = d => { const c = Math.cos(d * Math.PI / 180), R = p => (100 * stackR(f.layers, spec.n0, spec.ns, c, spec.design, p)).toFixed(1); return R('s') + '% of s and ' + R('p') + '% of p at ' + specNum(d) + '°'; };
  return [...new Set([spec.theta0, spec.theta])].filter(d => d > 0).map(at).join(', ') + ', at ' + specNum(spec.design) + ' nm';
}
/* what so many runs can tell of the yield: from where to where, in per cent, it is to be expected 19 times in 20 when k of n
   passed (Wilson's interval, good for few runs and near none or all) */
export function runsRange(k, n) {
  const z = 1.96, p = k / n, m = 1 + z * z / n, c = (p + z * z / (2 * n)) / m, w = z / m * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [Math.max(0, k ? c - w : 0), Math.min(1, k < n ? c + w : 1)].map(v => (100 * v).toFixed(1));
}
export const runsKnown = (k, n) => { const [a, b] = runsRange(k, n); return 'From ' + n + ' runs the yield is known to be between ' + a + '% and ' + b + '%, 19 times in 20.'; };
/* the medium the light comes from, in words: air, or its index and that it is not air */
export const mediumText = n0 => (Math.abs(n0 - 1) < 5e-4 ? 'air' : 'a medium of n = ' + specNum(n0) + ', not air');
/* the coating as a note for the part's optical drawing, in the manner of ISO 10110-9 (the coating marked on its
   surface by λ in a circle, its requirements by ρ(λ) for reflectance and τ(λ) for transmittance): one
   line a requirement (with none given, that there is none), then the durability with its class of abrasion, ISO 9211 named only where the durability is to it. Its first line says what the light comes from, as every requirement is for that. The standard's own text was not to hand: check the layout against it. */
export function drawingNote(f, spec, make) {
  const rows = makeLimits(f, spec, make), pol = { avg: 'mean of s and p', s: 's', p: 'p' }[spec.pol];
  const aoi = spec.theta > spec.theta0 ? specNum(spec.theta0) + '°–' + specNum(spec.theta) + '°' : specNum(spec.theta0) + '°';
  const lines = rows.map(r => {
    const [q, kind] = r.label.split(' '), sym = q === 'T' ? 'τ(λ)' : 'ρ(λ)', range = r.where.includes('–') ? r.where.replace(/^([\d.]+)–([\d.]+) nm$/, '$1 nm ≤ λ ≤ $2 nm') : 'λ = ' + r.where;
    return (kind === 'mean' ? 'mean ' : '') + sym + ' ' + (r.op === 'le' ? '≤' : '≥') + ' ' + (isFinite(r.value) ? r.value : '—') + ' %, ' + range + ', AOI ' + aoi + (kind === 'mean' && spec.theta > spec.theta0 ? ', at each angle' : '') + ', ' + pol + (q === 'T' ? ', into the substrate' : '') + (r.why ? ' (the design cannot be judged by it)' : '');
  });
  const dur = (make && make.durability) || 'mil-48497', both = splitPols(f, spec);
  return ['Coating (λ in a circle on the surface)' + (dur === 'iso-9211' ? ', to ISO 9211' : '') + ', light from ' + mediumText(spec.n0).replace('a medium of ', '') + ':', ...(lines.length ? lines : ['no limits ordered on ρ(λ) or τ(λ)']), ...(both ? ['Design reflects ' + both] : []), 'Durability: ' + MAKE_DURABILITY[dur].replace(/: (.*)$/, ' ($1)')];
}
