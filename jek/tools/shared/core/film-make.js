import { COAT_POINTS, coatKnown, coatNs, coatSides, stackR, toEnd } from './coatdesign.js';
import { evenMean } from './film-band.js';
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
   A limit not set by hand takes a default from the design with a margin; a splitter's T min follows its limit on R max and
   what the stack absorbs, so that the two ask for one thing. One set by hand is kept.
   ========================================================================== */
export const MAKE_DURABILITY = {
  'mil-48497': 'MIL-C-48497A: moderate abrasion, adhesion, humidity',
  'mil-675': 'MIL-C-675C: severe abrasion, adhesion, humidity, salt',
  'iso-9211': 'ISO 9211-4: the tests named with the order',
  maker: 'The maker’s own standard coating durability',
};
const mnum = (v, lo, hi, d) => (v === null || v === undefined || v === '' || !isFinite(+v) ? d : Math.min(hi, Math.max(lo, +v)));
/* a number without what rounding left on its end (5.6000000000000005, kept so in a file) */
const noNoise = v => +(+v).toPrecision(12);
/* a wavelength or an angle as it is written: to ten figures */
export const specNum = v => String(+(+v).toPrecision(10));
export function normMake(m) {
  m = m && typeof m === 'object' ? m : {};
  const lim = m.limits && typeof m.limits === 'object' ? m.limits : {}, limits = {};
  for (const [k, v] of Object.entries(lim)) if (/^[a-z]{2,8}$/.test(k) && v !== null && v !== '' && isFinite(+v)) limits[k] = noNoise(Math.min(100, Math.max(0, +v)));
  return { durability: MAKE_DURABILITY[m.durability] ? m.durability : 'mil-48497', witness: m.witness !== false, splitTol: noNoise(mnum(m.splitTol, 0.1, 50, 3)), limits };
}
/* one coated surface's transmittance into the substrate at nm and cosine ci, for the polarisation judged (or pol): the
   layers in the order the light meets them whichever medium is the denser, as stackR takes them (a face's faceAmps turns
   them round for light from the glass, its layers being listed from the air). The field's |t|² times n cos θ beyond over
   n cos θ before; past the critical angle nothing */
export function surfaceT(layers, spec, ci, nm, pol = spec.pol) {
  const n0 = spec.n0, ns = coatNs(spec, nm), k = 1 - (n0 / ns) * (n0 / ns) * (1 - ci * ci);
  if (k <= 0) return 0;
  const norm = ns * Math.sqrt(k) / (n0 * ci), T = q => cabs2(stackT(layers, n0, ns, ci, nm, q)) * norm;
  return pol === 's' || pol === 'p' ? T(pol) : (T('s') + T('p')) / 2;
}
/* the reflectance (or, kind 'T', the transmittance) over the band and the angles judged, five angles across them; over
   the part of the band named (on, [from, to] nm) to its very ends, which seldom fall on one of the band's points */
function sampleR(layers, spec, on, kind) {
  const out = [], nA = spec.theta > spec.theta0 ? 5 : 1, nms = on ? on.slice() : [];
  for (let i = 0; i < COAT_POINTS; i++) { const nm = spec.lo + (spec.hi - spec.lo) * i / (COAT_POINTS - 1); if (!on || (nm > on[0] && nm < on[1])) nms.push(nm); }
  for (const nm of nms) {
    for (let j = 0; j < nA; j++) {
      const a = spec.theta0 + (spec.theta - spec.theta0) * (nA > 1 ? j / (nA - 1) : 0), ci = Math.cos(a * Math.PI / 180);
      out.push(kind === 'T' ? surfaceT(layers, spec, ci, nm) : stackR(layers, spec.n0, coatNs(spec, nm), ci, nm, spec.pol));
    }
  }
  return out;
}
/* a default limit: the design's value with its margin, rounded outwards to two figures (a R at most) or down to a tenth
   (a T or R at least), between nothing and all of it; written with its own decimals and no more (what is left of a power
   of ten times a whole number is 0.0024999999999999996). Not a number stays so: there is no limit to give */
const pctIn = (v, dp) => +Math.min(100, Math.max(0, v)).toFixed(dp);
const up = v => { if (Number.isNaN(v)) return NaN; if (!(v > 1e-9)) return 0.01; const e = Math.floor(Math.log10(v)) - 1; return pctIn(e < 0 ? Math.ceil(v * Math.pow(10, -e) - 1e-9) / Math.pow(10, -e) : Math.ceil(v), Math.max(0, -e)); };
const down = v => pctIn(Math.floor(v * 10 + 1e-6) / 10, 1);
/* the mean over the band and the angles of what sampleR gives (wavelength by wavelength, each with its angles) */
const mean = (a, spec) => { const nA = spec.theta > spec.theta0 ? 5 : 1, by = []; for (let i = 0; i < a.length; i += nA) by.push(evenMean(a.slice(i, i + nA))); return evenMean(by); };
/* whether a figure is on the right side of its limit (or on it, but for rounding) */
const limitMet = (v, op, limit) => (op === 'le' ? v <= limit + 1e-9 : v >= limit - 1e-9);
/* (no index of the substrate somewhere in the band or at λ₀: nothing the design gives, no default, and no limit met)
   the requirement rows for the coating: [{ key, q ('R' | 'T'), label, op ('le' | 'ge'), value, auto, design, ok, where, on: [from, to] nm }] */
export function makeLimits(f, spec, make) {
  const L = f.layers, pc = v => 100 * v, set = (make && make.limits) || {};
  const rows = [], known = coatKnown(spec);
  const row = (key, label, op, design, dflt, where, on = [spec.lo, spec.hi]) => {
    if (!known) design = dflt = NaN;
    const value = set[key] !== undefined ? set[key] : dflt;
    rows.push({ key, q: label[0], label, op, value, auto: set[key] === undefined, design, ok: limitMet(design, op, value), where, on });
  };
  const band = specNum(spec.lo) + '–' + specNum(spec.hi) + ' nm';
  if (spec.target === 'ar' || spec.target === 'hr') {
    const R = sampleR(L, spec).map(pc), m = mean(R, spec), mx = Math.max(...R), mn = Math.min(...R);
    if (spec.target === 'ar') {
      // (no looser on the mean than on the largest: 22 for the one and 21 for the other says two things)
      const max = set.max !== undefined ? set.max : up(mx * 1.3);
      row('mean', 'R mean', 'le', m, Math.min(up(m * 1.5), Math.max(max, up(m))), band); row('max', 'R max', 'le', mx, up(mx * 1.3), band);
      const T = mean(sampleR(L, spec, null, 'T').map(pc), spec); row('tmean', 'T mean', 'ge', T, down(T - 0.5), band);
    }
    else { row('min', 'R min', 'ge', mn, Math.min(99.9, down(mn - 0.2)), band); row('mean', 'R mean', 'ge', m, Math.min(99.9, down(m - 0.1)), band); }
  } else if (spec.target === 'split') {
    const R = sampleR(L, spec).map(pc), tol = (make && make.splitTol) || 3;
    row('min', 'R min', 'ge', Math.min(...R), pctIn(spec.R - tol, 6), band); row('max', 'R max', 'le', Math.max(...R), pctIn(spec.R + tol, 6), band);
    // what is let through when as much is reflected as may be (the limit above, set or not), less the most the stack absorbs
    const T = sampleR(L, spec, null, 'T').map(pc), lost = Math.max(...T.map((t, i) => 100 - R[i] - t)), left = 100 - rows[1].value - lost;
    row('tmin', 'T min', 'ge', Math.min(...T), lost > 1e-7 ? down(left) : pctIn(100 - rows[1].value, 6), band);
  } else if (spec.target === 'edge') {
    // each side as far as the band goes, judged over the wavelengths it names
    const { refl, pass } = coatSides(spec), words = r => specNum(r[0]) + '–' + specNum(r[1]) + ' nm';
    if (refl) { const R = Math.min(...sampleR(L, spec, refl).map(pc)); row('refl', 'R min, reflected side', 'ge', R, Math.min(90, down(R - 1)), words(refl), refl); }
    if (pass) {
      const R = Math.max(...sampleR(L, spec, pass).map(pc)), T = Math.min(...sampleR(L, spec, pass, 'T').map(pc));
      row('pass', 'R max, passed side', 'le', R, Math.max(5, up(R * 1.2)), words(pass), pass);
      row('tpass', 'T min, passed side', 'ge', T, Math.min(90, down(T - 1)), words(pass), pass);
    }
  }
  return rows;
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
   the coating's own (the values set, or the defaults from the nominal design), held fixed while each run is judged:
   { runs, pass (all limits), rows: [{ key, label, op, value, nominal, pass, p10 (the value nine runs in ten do as well as or better than, nineInTen) }] } */
export const filmYield = (stacks, f, spec, make) => filmYieldOf(toEnd(yieldValues(stacks || [], f, spec)), f, spec, make);
/* what each run gives for each of the limits, whatever they are set to, in their order: [run][limit]; a step a run */
export function* yieldValues(stacks, f, spec) {
  const out = [];
  for (const L of stacks) { out.push(makeLimits({ ...f, layers: L }, spec).map(r => r.design)); yield out.length; }
  return out;
}
/* those values counted against the limits as they stand (quick, so done again whenever a limit is changed) */
export function filmYieldOf(vals, f, spec, make) {
  const lims = makeLimits(f, spec, make);
  return { runs: vals.length, pass: vals.filter(v => lims.every((r, i) => limitMet(v[i], r.op, r.value))).length,
    rows: lims.map((r, i) => ({ key: r.key, label: r.label, op: r.op, value: r.value, where: r.where, nominal: r.design, pass: vals.filter(v => limitMet(v[i], r.op, r.value)).length, p10: nineInTen(vals.map(v => v[i]), r.op) })) };
}
/* k of n runs in per cent, in plain decimals: to a tenth, and to a hundredth under 1% or where a tenth would say all */
export const runsShare = (k, n) => (n ? (100 * k / n).toFixed(k && k < n && (k < 0.01 * n || k >= 0.9995 * n) ? 2 : 1) : '—');
/* the medium the light comes from, in words: air, or its index and that it is not air */
export const mediumText = n0 => (Math.abs(n0 - 1) < 5e-4 ? 'air' : 'a medium of n = ' + specNum(n0) + ', not air');
/* the coating as a note for the part's optical drawing, in the manner of ISO 10110-9 (the coating marked on its
   surface by λ in a circle, its requirements by ρ(λ) for reflectance and τ(λ) for transmittance, to ISO 9211): one
   line a requirement, then the durability. Its first line says what the light comes from, as every requirement is for that. The standard's own text was not to hand: check the layout against it. */
export function drawingNote(f, spec, make) {
  const rows = makeLimits(f, spec, make), pol = { avg: 'mean of s and p', s: 's', p: 'p' }[spec.pol];
  const aoi = spec.theta > spec.theta0 ? specNum(spec.theta0) + '°–' + specNum(spec.theta) + '°' : specNum(spec.theta0) + '°';
  const lines = rows.map(r => {
    const [q, kind] = r.label.split(' '), sym = q === 'T' ? 'τ(λ)' : 'ρ(λ)', range = r.where.replace(/^([\d.]+)–([\d.]+) nm$/, '$1 nm ≤ λ ≤ $2 nm');
    return (kind === 'mean' ? 'mean ' : '') + sym + ' ' + (r.op === 'le' ? '≤' : '≥') + ' ' + (isFinite(r.value) ? r.value : '—') + ' %, ' + range + ', AOI ' + aoi + ', ' + pol;
  });
  return ['Coating (λ in a circle on the surface), to ISO 9211, light from ' + mediumText(spec.n0).replace('a medium of ', '') + ':', ...lines, 'Durability: ' + MAKE_DURABILITY[(make && make.durability) || 'mil-48497'].split(':')[0]];
}
