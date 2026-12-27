import { COAT_MATERIALS, coatPreset, layerN, normLayerMat, qwot, withFilms } from './coatings.js';
import { filmMatCrystal, filmMatName, filmMatRange, filmMatSource, isFilmMat } from './film-index.js';
import { coatAngles, coatCurve, coatKnown, coatSpec, coatToStack, coatWant, stackR } from './coatdesign.js';
import { BAND_MOST, bandAs, bandWorst, coatPoints, dipWidth, FRINGE_STEPS, fringesAcross, READ_MOST, readCoat, reflectAt } from './film-band.js';
import { METAL_NAMES, METAL_NK, metalRange, metalSource } from './metals.js';
import { CATALOG } from './glass-catalog.js';
import { catalogIndex, catalogN, catalogRange, glassAlpha, rangeWords, transRange } from './glass-cat.js';
import { normFilmTol } from './film-tol.js';
import { makeLimits, normMake, specNum, surfaceT } from './film-make.js';

/* ==========================================================================
   A coating, as JEKfilm keeps it: a .jekfilm file, one design to a file.
     { format: 'jekfilm', version: 1, name,
       spec: { target, sub: { glass } | { n }, n0, lo, hi, design, angles: 'upto' | 'band', theta0, theta, pol, R, edge, passBelow },
       layers: [{ n, d, mat }],    // from the outside in; d in nm; mat, if any, the film it is of: a published one by its
                                   // name, or a table { name, nm, n, k }, and then n is its index at the design wavelength
                                   // (core/film-index.js). Without it the layer's index is n at every wavelength
       madeFor }                   // the λ₀ the layers were made for, nm, when spec.design is no longer that
   What the stack is for and what it is judged in (the spec) travels with the layers, so a coating opened again is
   judged as it was designed. The physics is JEKray's, shared as it is (core/coatings.js for the stack,
   core/coatdesign.js for the targets, the merit and the optimiser), so what is designed here is what JEKray traces.
   normFilm takes anything and gives a coating that opens: there are no format migrations, an old file gets defaults.
   ========================================================================== */
export const FILM_FORMAT = 'jekfilm';
export const FILM_VERSION = 1;
export const FILM_STORE_KEY = 'jek-film-v1';
/* what a coating can be for: JEKray's targets but RF's matching layer (the RF designer keeps that) */
export const FILM_TARGETS = { ar: 'Anti-reflection', hr: 'High reflector', split: 'Beam splitter', edge: 'Dichroic edge' };
/* the substrates listed first, with their dispersion: JEKray's Sellmeier coefficients (core/glass.js GLASS, B1..B3
   then C1..C3 in µm²; B270 a Cauchy fit), copied as JEKfilm does not load the rest of core/glass.js; a test checks
   they are JEKray's own. Any glass of the makers' catalogues (core/glass-catalog.js) is a substrate too. */
export const FILM_GLASSES = {
  'N-BK7': [1.03961212, 0.231792344, 1.01046945, 0.00600069867, 0.0200179144, 103.560653],
  'Fused silica': [0.6961663, 0.4079426, 0.8974794, 0.00467914826, 0.0135120631, 97.9340025],
  'B270': { cauchy: [2.279137203, 0.013667078, 8.4343511e-5] },
  'N-SF11': [1.73759695, 0.313747346, 1.89878101, 0.013188707, 0.0623068142, 155.23629],
  'N-SF6': [1.77931763, 0.338149866, 2.08734474, 0.0133714182, 0.0617533621, 174.01759],
  'N-LAK22': [1.14229781, 0.535138441, 1.04088385, 0.00585778594, 0.0198546147, 100.834017],
  'F2': [1.34533359, 0.209073176, 0.937357162, 0.00997743871, 0.0470450767, 111.886764],
  'CaF2': [0.5675888, 0.4710914, 3.8484723, 0.00252643, 0.0100783, 1200.556],
  'MgF2': [0.48755108, 0.39875031, 2.3120353, 0.001882178, 0.008951888, 566.13559],
  'Sapphire': [1.4313493, 0.65054713, 5.3414021, 0.0052799261, 0.0142382647, 325.017834],
  'ZnSe': [4.45813734, 0.467216334, 2.8956629, 0.0403446215, 0.153171194, 2221.82944],
  'Silicon': [10.6684293, 0.0030434748, 1.54133408, 0.0909120621, 1.28765977, 1218816],
  'Germanium': [0.4886331, 14.5142535, 0.0091224, 1.393959, 0.1626427, 752.19],
};
/* a glass's index at nm, as JEKray's core/glass.js works it out */
export function filmGlassIndex(name, nm) {
  const c = FILM_GLASSES[name];
  if (!c) return CATALOG[name] ? catalogN(name, nm) : 1.5;
  const um = nm / 1000, l2 = um * um;
  if (c.cauchy) { const a = c.cauchy; return Math.sqrt(a[0] + a[1] / l2 + a[2] / (l2 * l2)); }
  let n2 = 1;
  for (let i = 0; i < 3; i++) n2 += c[i] * l2 / (l2 - c[3 + i]);
  return Math.sqrt(n2);
}
/* the substrate's index at nm: a glass of the list, or an index of the person's own */
export const subIndex = (sub, nm) => (sub && sub.glass ? filmGlassIndex(sub.glass, nm) : sub && isFinite(sub.n) ? +sub.n : 1.5);
/* where the infrared materials let light through (nm): outside it their Sellmeier fit means nothing, or fails */
export const FILM_CLEAR = { Germanium: [1800, 23000], Silicon: [1200, 14000], ZnSe: [550, 18000] };
/* a catalogue substrate's range ([lo, hi] nm) when some of lo..hi lies outside the range its formula is fitted over
   (its index there extrapolated, not clamped); null when the band is inside it, or the substrate has no catalogue range */
export const subOutOfRange = (sub, lo, hi) => { const r = sub && sub.glass ? catalogRange(sub.glass) : null; return r && (lo < r[0] || hi > r[1]) ? r : null; };
/* what the substrate itself takes at nm, by its maker's transmission table (core/glass-cat.js): the share of the light
   lost in 10 mm of it, or null where none is held; and the wavelengths that table runs over, null for no table. The
   coating's own figures are one face's, into the substrate, so none of them counts it. */
export const subAbsorbed = (sub, nm) => { const a = sub && sub.glass ? glassAlpha(sub.glass, nm) : null; return a === null ? null : -Math.expm1(-10 * a); };
export const subTransRange = sub => (sub && sub.glass ? transRange(sub.glass) : null);
/* whether the substrate is clear at nm, so its index there means something */
export const subClear = (sub, nm) => { const r = sub && sub.glass && FILM_CLEAR[sub.glass]; return isFinite(subIndex(sub, nm)) && (!r || (nm >= r[0] && nm <= r[1])); };

const fnum = (v, lo, hi, d) => (v === null || v === undefined || v === '' || !isFinite(+v) ? d : Math.min(hi, Math.max(lo, +v)));
/* the least and the most each number of a coating can be: what a box of the page takes, and what is put right in a file */
export const FILM_WITHIN = { nm: [100, 20000], n: [1, 10], deg: [0, 89], pct: [0, 100], d: [0.01, 1e6] };
const filmIn = (v, k, d) => fnum(v, ...FILM_WITHIN[k], d);
/* a coating that opens, from whatever was given */
export function normFilm(d) {
  d = d && typeof d === 'object' ? d : {};
  const s = d.spec && typeof d.spec === 'object' ? d.spec : {};
  const target = FILM_TARGETS[s.target] ? s.target : 'ar';
  const lo = filmIn(s.lo, 'nm', 450), hi = Math.max(lo, filmIn(s.hi, 'nm', 650));
  const sub = s.sub && typeof s.sub === 'object' && (FILM_GLASSES[s.sub.glass] || CATALOG[s.sub.glass]) ? { glass: s.sub.glass }
    : s.sub && typeof s.sub === 'object' && isFinite(+s.sub.n) ? { n: filmIn(s.sub.n, 'n', 1.5) } : { glass: 'N-BK7' };
  const design = filmIn(s.design, 'nm', Math.round((lo + hi) / 2));
  // the angles judged: from square on up to theta, or a band of them, theta0 to theta
  const theta = filmIn(s.theta, 'deg', 0), angles = s.angles === 'band' ? 'band' : 'upto';
  const spec = { target, sub, n0: filmIn(s.n0, 'n', 1), lo, hi, design, angles, theta0: angles === 'band' ? Math.min(theta, filmIn(s.theta0, 'deg', 0)) : 0, theta, pol: ['s', 'p'].includes(s.pol) ? s.pol : 'avg',
    R: filmIn(s.R, 'pct', 50), edge: filmIn(s.edge, 'nm', design), passBelow: s.passBelow !== false };
  const layers = (Array.isArray(d.layers) ? d.layers : []).slice(0, 200).filter(L => L && typeof L === 'object')
    .map(L => normLayerMat({ n: filmIn(L.n, 'n', 1.38), d: fnum(L.d, 0, 1e6, 100), ...(METAL_NK[L.metal] ? { metal: L.metal } : {}) }, L, design));
  // (kept while λ₀ is not the one the layers were made for, a metal's thickness being for none)
  const madeFor = filmIn(d.madeFor, 'nm', 0);
  return { format: FILM_FORMAT, version: FILM_VERSION, name: String(d.name || 'Untitled coating').slice(0, 120), spec, layers, tol: normFilmTol(d.tol), make: normMake(d.make), ...(madeFor && madeFor !== design && layers.some(L => !L.metal) ? { madeFor } : {}) };
}
/* a new coating: a single MgF2 layer on N-BK7, anti-reflection over the visible */
export function newFilm(name) {
  return normFilm({ name: name || 'Untitled coating', spec: { target: 'ar', lo: 450, hi: 650, design: 550 }, layers: withFilms(coatPreset('mgf2', 550), 550) });
}
/* the substrate's index at nm where it has one, else not a number: past a glass's own resonances its formula gives none
   (n squared under 0), or one no material has (over 20, beside a resonance); and where an infrared material is opaque
   (FILM_CLEAR) what its formula gives is no index of it, and no light gets into it to judge a coating by */
export function subIndexOr(sub, nm) {
  if (!subClear(sub, nm)) return NaN;
  const row = sub && sub.glass && !FILM_GLASSES[sub.glass] ? CATALOG[sub.glass] : null, n = row ? catalogIndex(row, nm / 1000, true) : subIndex(sub, nm);
  return n >= 1 && n <= 20 ? n : NaN;
}
/* the spec as JEKray's coat designer takes it (core/coatdesign.js coatSpec): ns the substrate's index at the design
   wavelength and, for a glass, nsAt its index at any, each wavelength's worked out once (the optimiser asks for the
   same few thousands of times). Where the glass has no index neither has the spec, and no figure comes of it */
export function filmSpec(f) {
  const s = f.spec, known = new Map();
  const nsAt = nm => { let n = known.get(nm); if (n === undefined) known.set(nm, n = subIndexOr(s.sub, nm)); return n; };
  const out = coatSpec({ target: s.target, n0: s.n0, ns: s.sub.glass ? undefined : s.sub.n, ...(s.sub.glass ? { nsAt } : {}), lo: s.lo, hi: s.hi, theta0: s.theta0, theta: s.theta, pol: s.pol, design: s.design, R: s.R, edge: s.edge, passBelow: s.passBelow });
  if (s.sub.glass) out.ns = nsAt(s.design);
  if (FILM_CLEAR[s.sub.glass]) out.opaque = true;          // (where it has no index here, it is that no light gets into it)
  return out;
}
/* whether the substrate has an index at λ₀ and at every wavelength the band's figures are read at: without it there are no
   figures, no limit is met, and nothing is optimised, toleranced or sent to a maker */
export const specKnown = spec => coatKnown(spec);
/* why the substrate has no index to go by at nm: opaque there, or its formula gives none */
export const subNoIndex = (sub, nm) => (sub && FILM_CLEAR[sub.glass] && !subClear(sub, nm) ? 'not transparent at ' : 'no index at ') + specNum(nm) + ' nm';
/* why a coating has no figures (specKnown), in words; nothing when it has them */
export function noFigures(f, spec) {
  const s = f.spec, r = FILM_CLEAR[s.sub.glass];
  if (specKnown(spec)) return '';
  if (r && !subClear(s.sub, s.design)) return s.sub.glass + ' is not transparent at ' + specNum(s.design) + ' nm (it is over ' + rangeWords(r) + ')';
  if (r && !(subClear(s.sub, s.lo) && subClear(s.sub, s.hi))) return s.sub.glass + ' is transparent over ' + rangeWords(r) + ' only, and the band runs ' + specNum(s.lo) + '\u2013' + specNum(s.hi) + ' nm';
  return s.sub.glass + '\u2019s formula gives no index at some of these wavelengths';
}
/* a mirror so strong that light gets through it in lines far narrower than the points of its band are apart (a hundredth, a cavity of
   a hundred layers), or in one that was lost on its way from angle to angle (film-worst.js): the deepest that was found, and that there can be others; nothing when its lines are wider */
function narrowLine(f, spec) {
  if (spec.target === 'ar' || !(spec.hi > spec.lo) || !specKnown(spec)) return '';
  for (const { want, band } of readCoat(f.layers, spec).parts) {
    const w = want ? bandWorst(band, 'ge') : null, step = band.nms[1] - band.nms[0], wide = w ? dipWidth(band) : Infinity;
    if (wide < step / 100) return 'R falls to ' + (100 * w.v).toFixed(2) + '% at ' + specNum(+w.nm.toFixed(4)) + ' nm in a line ' + +wide.toPrecision(2) + ' nm wide, and the band is read every ' + +step.toPrecision(2) + ' nm. Lines as narrow as that can be missed, and there can be a deeper one.';
    if (w && band.lost && w.v > 1e-4) return 'R falls to ' + (100 * w.v).toFixed(2) + '% at ' + specNum(+w.nm.toFixed(4)) + ' nm. The band is read every ' + +step.toPrecision(2) + ' nm, light gets through this coating in lines narrower than that, and there can be a deeper one.';
  }
  return '';
}
/* a layer, or a whole stack, so thick that its fringes are too close for the points: for the curve's, three to a fringe (the most it is
   drawn at), or for the figures' too, which are read closer (film-band.js). In words; nothing when there is none */
export function thickFringes(f, spec) {
  const least = FRINGE_STEPS - 1, curve = 120 * BAND_MOST, read = 120 * READ_MOST, k = f.layers.findIndex(L => fringesAcross([L], spec) * 3 > curve), missed = fringesAcross(f.layers, spec) * least > read;
  if (k < 0 && !missed) return narrowLine(f, spec);
  const nm = v => +v.toPrecision(2) + ' nm', every = steps => nm((spec.hi - spec.lo) / steps), L = f.layers[k];
  const apart = nm((spec.hi - spec.lo) / fringesAcross(k < 0 ? f.layers : [L], spec));
  return (k < 0 ? 'The layers are ' + specNum(+f.layers.reduce((a, x) => a + x.d, 0).toFixed(0)) + ' nm thick in all. Their fringes are ' : 'Layer ' + (k + 1) + ' is ' + specNum(L.d) + ' nm thick. Its fringes are ') + apart + ' apart and '
    + (missed ? 'the band is read every ' + every(read) + ', so the curve and the figures can miss them.' : 'the curve is drawn every ' + every(curve) + ', so it can miss them. The figures are read closer, and do not.');
}
/* a substrate in words: its glass, or its index */
export const subLabelOf = sub => (sub && sub.glass ? sub.glass : 'n ' + (+(sub && sub.n) || 1.5));
/* a layer's material as a maker reads it: MgF2, Ta2O5…, a metal by name, or an index of one's own (own: what goes before it) */
export const layerMaterial = (L, own = '') => (L.metal ? METAL_NAMES[L.metal] + ' (' + L.metal + ')' : L.mat ? filmMatName(L.mat) : ((COAT_MATERIALS.find(m => Math.abs(+m[0] - L.n) < 1e-9) || [0, own + 'n = ' + L.n])[1]).replace(/ \([\d.]+\)$/, ''));
/* what is to be said of the layers' indices, over the light they are read at (at: [{ word, lo, hi }], nm; coatedAt, a design's own):
   { beyond: a line for each film or metal whose table does not reach, sources: a line for each, where its figures are from (own: those of
   the films whose table is one's own, apart), fixed: which layers have one index at every wavelength ('' when none has) }. limits: Make it's
   rows, those with wavelengths of their own beyond the band looked at too */
export const coatedAt = (spec, word = 'λ₀', limits = []) => [{ word, lo: spec.design, hi: spec.design }, { word: 'the band', lo: spec.lo, hi: spec.hi },
  ...limits.filter(r => r.own && (r.on[0] < spec.lo || r.on[1] > spec.hi)).map(r => ({ word: 'the limit on ' + r.label, lo: r.on[0], hi: r.on[1] }))];
export function indexNotes(layers, at) {
  const mats = [...new Map(layers.filter(L => L.mat || L.metal).map(L => { const m = L.metal ? { metal: L.metal } : L.mat; return [JSON.stringify(m), m]; })).values()], nameOf = m => (m.metal ? METAL_NAMES[m.metal] : filmMatName(m));
  const beyond = mats.map(m => {
    const r = m.metal ? metalRange(m.metal) : filmMatRange(m), out = at.filter(a => a.lo < r[0] || a.hi > r[1]), one = out.length === 1 && out[0].lo === out[0].hi;
    return !out.length ? '' : nameOf(m) + '\u2019s index is measured over ' + rangeWords(r) + '. ' + out.map(a => a.word + ', ' + (a.lo === a.hi ? '' : specNum(a.lo) + '\u2013') + specNum(a.hi) + ' nm,').join(' and ').replace(/^[a-z]/, c => c.toUpperCase()) + (one ? ' is' : out.length > 1 ? ' run' : ' runs') + ' beyond it, where its end value is held.';
  }).filter(Boolean);
  const says = m => nameOf(m) + ': ' + (m.metal ? metalSource(m.metal) : filmMatSource(m) + (filmMatCrystal(m) ? ' No measurement of a deposited film is held, and a film\u2019s index can be some way from a crystal\u2019s.' : ''));
  const isOwn = m => !m.metal && !isFilmMat(m), sources = mats.map(says);
  const names = [...new Set(layers.filter(L => !L.mat && !L.metal).map(fixedName))];
  return { beyond, sources, own: mats.filter(isOwn), published: mats.filter(m => !isOwn(m)).map(says), fixed: names.length ? 'Fixed index, the same at every wavelength: ' + names.join(', ') + '.' : '' };
}
/* a layer of one index, with it: SiO2 (1.46), n = 1.52 */
export const fixedName = L => (COAT_MATERIALS.find(m => Math.abs(+m[0] - L.n) < 1e-9) || [0, 'n = ' + +(+L.n).toPrecision(5)])[1];
/* the presets: a starting stack for the design wavelength */
export const FILM_PRESETS = [['mgf2', 'MgF2 single layer'], ['vcoat', 'Two-layer V-coat'], ['bb3', 'Three-layer broadband AR'], ['bs5050', 'Three-layer 50:50 splitter'], ['hr', 'HR stack, 6 pairs'],
  ['agp', 'Protected silver'], ['alp', 'Protected aluminium'], ['ale', 'Enhanced aluminium'], ['au', 'Gold']];
/* what each is for: the target it sets */
export const PRESET_TARGET = { mgf2: 'ar', vcoat: 'ar', bb3: 'ar', bs5050: 'split', hr: 'hr', agp: 'hr', alp: 'hr', ale: 'hr', au: 'hr' };
/* A V-coat: a layer of each of two films, in the order and the thicknesses that bring R at the design wavelength to nothing,
   at the angle and in the polarisation judged (square on, or the middle of a band of angles), found in the stack model: R
   over every pair of thicknesses up to a half wave each (after which it repeats), then down to the bottom of each dip.
   Of the pairs that reach nothing the thinner, which keeps low over more of the band; where none does, the one that
   reflects least. films: two layers, of any thickness, as they are to be kept. Gives { layers, R, deg } */
export const V_ZERO = 1e-9;
export function vCoat(spec, films) {
  const nm = spec.design, deg = spec.theta0 > 0 ? (spec.theta0 + spec.theta) / 2 : 0, ci = Math.cos(deg * Math.PI / 180), M = 48;
  const quarter = L => ({ ...L, d: qwot(layerN(L, nm), nm) });
  if (!isFinite(spec.ns)) return { layers: films.map(quarter), R: NaN, deg };
  const got = [];
  for (const pair of [films, [films[1], films[0]]]) {
    const half = pair.map(L => { const n = layerN(L, nm), s = spec.n0 / n * Math.sqrt(1 - ci * ci); return nm / (2 * n * Math.sqrt(Math.max(0.05, 1 - s * s))); });
    const stack = x => pair.map((L, i) => ({ ...L, d: half[i] * x[i] })), R = x => stackR(stack(x), spec.n0, spec.ns, ci, nm, spec.pol);
    const G = Array.from({ length: M * M }, (_, k) => R([(1 + Math.floor(k / M)) / M, (1 + k % M) / M])), at = (i, j) => G[((i + M) % M) * M + (j + M) % M];
    const round = [-1, 0, 1].flatMap(a => [-1, 0, 1].map(b => [a, b])).filter(([a, b]) => a || b);
    for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) {
      if (round.some(([a, b]) => at(i + a, j + b) < at(i, j))) continue;
      // (Newton's way down, its slopes from R a little to each side; a step that does not go down is halved)
      let x = [(1 + i) / M, (1 + j) / M], f = at(i, j);
      for (let k = 0, e = 1e-4; k < 30 && f > 1e-15; k++) {
        const r = (a, b) => R([x[0] + a * e, x[1] + b * e]), [u, d, w, v] = [r(1, 0), r(-1, 0), r(0, 1), r(0, -1)];
        const g = [(u - d) / 2, (w - v) / 2], A = u + d - 2 * f, B = w + v - 2 * f, C = (r(1, 1) + r(-1, -1) - r(1, -1) - r(-1, 1)) / 4, D = A * B - C * C;
        const go = D > 0 && A > 0 ? [-(B * g[0] - C * g[1]) / D * e, -(A * g[1] - C * g[0]) / D * e] : [-g[0] / (Math.hypot(...g) || 1) / M, -g[1] / (Math.hypot(...g) || 1) / M];
        let t = 1, y = x, fy = Infinity;
        for (; t > 1e-6 && fy >= f; t /= 2) { y = x.map((q, n) => Math.min(1, Math.max(0.01, q + t * go[n]))); fy = R(y); }
        if (!(fy < f)) break;
        x = y; f = fy;
      }
      const layers = stack(x);
      got.push({ layers, R: f, deg, nm: layers[0].d + layers[1].d });
    }
  }
  const none = got.filter(g => g.R < V_ZERO).sort((a, b) => a.nm - b.nm)[0] || got.reduce((a, b) => (b.R < a.R ? b : a));
  return { layers: none.layers, R: none.R, deg };
}
/* the two films a V-coat is made of, SiO2 and Ta2O5, as published (their fixed indices where no table reaches λ₀) */
export const vCoatFor = spec => vCoat(spec, withFilms([{ n: 1.46, d: 1 }, { n: 2.10, d: 1 }], spec.design));
/* the indices are the list's fixed ones, for withFilms to make films of; but with spec, what the coating is judged in
   (filmSpec), the V-coat is worked out for that, of the films themselves */
export function filmPreset(kind, design, spec) {
  const q = n => ({ n, d: qwot(n, design) });
  // metal mirrors, outside in: a half-wave overcoat (absent at the design wavelength) on 150 nm of silver or 100 nm of
  // aluminium; an aluminium mirror enhanced by a quarter-wave pair of high index on low; bare gold
  if (kind === 'agp') return [{ n: 1.46, d: 2 * qwot(1.46, design) }, { n: 1, d: 150, metal: 'Ag' }];
  if (kind === 'alp') return [{ n: 1.46, d: 2 * qwot(1.46, design) }, { n: 1, d: 100, metal: 'Al' }];
  if (kind === 'ale') return [q(2.10), q(1.46), { n: 1, d: 100, metal: 'Al' }];
  if (kind === 'au') return [{ n: 1, d: 150, metal: 'Au' }];
  // a quarter, a half and a quarter wave: the half wave, absent at the design wavelength, is what widens the band
  if (kind === 'vcoat') return (spec ? vCoatFor(spec) : vCoat(coatSpec({ lo: design, hi: design, design }), [{ n: 1.46 }, { n: 2.10 }])).layers;
  if (kind === 'bb3') return [{ n: 1.38, d: qwot(1.38, design) }, { n: 2.10, d: 2 * qwot(2.10, design) }, { n: 1.63, d: qwot(1.63, design) }];
  return coatPreset(kind, design);
}
/* the coating as a JEKray face takes it (state/project.js normCoat, mode 'stack'), named */
export const filmToCoat = f => coatToStack(f.layers, filmSpec(f), f.name);
/* a small figure as three significant figures times a power of ten (1.93×10⁻⁶), so it is no longer than the rest */
const FILM_SUPER = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
export const dsSci = v => { const [m, e] = v.toExponential(2).split('e'); return m + '×10' + String(+e).replace(/./g, c => FILM_SUPER[c] || c); };
/* a figure to dp decimals, or, below 10^(1-dp) (where those decimals would keep fewer than two figures), as above */
export const dsFix = (v, dp) => (!isFinite(v) ? '—' : v === 0 || Math.abs(v) >= Math.pow(10, 1 - dp) ? v.toFixed(dp) : dsSci(v));
/* the file's text */
export const filmText = f => JSON.stringify(normFilm(f), null, 2);
/* the curves drawn: square on and at the largest angle against wavelength, the target; s and p against the angle. As they are drawn, printed and
   written to a file, tops names the quantity ('R', 'T' or 'A') whose largest and smallest over the band (film-band.js), at each of the two angles, are
   points of them besides the evenly spaced ones: a line narrower than the points are apart is there, as far as the figures say.
   A band of one wavelength is one point. Drawn, they go on past the band to the wavelengths of a limit that has its own beyond it (own: from and
   to, nm, else null), with that limit's own worst among the points; there is no target there */
export function filmCurves(f, tops) {
  const spec = filmSpec(f), c0 = coatCurve(f.layers, spec, spec.theta0, coatPoints(f.layers, spec)), ct = spec.theta > spec.theta0 ? coatCurve(f.layers, spec, spec.theta, c0.nms.length) : null, A = coatAngles(f.layers, spec);
  let { nms, R: R0 } = c0, Rt = ct ? ct.R : null;
  if (tops && !(spec.hi > spec.lo)) { nms = nms.slice(0, 1); R0 = R0.slice(0, 1); Rt = Rt && Rt.slice(0, 1); }
  else if (tops && specKnown(spec)) {
    const reading = readCoat(f.layers, spec), at = reflectAt(f.layers, spec), ci = d => Math.cos(d * Math.PI / 180), there = new Set(nms);
    for (const d of ct ? [spec.theta0, spec.theta] : [spec.theta0]) for (const op of ['le', 'ge']) there.add(bandWorst(bandAs(reading.at(d), tops), op).nm);
    const was = new Map(nms.map((nm, i) => [nm, i])), all = [...there].filter(isFinite).sort((a, b) => a - b), take = (R, d) => all.map(nm => (was.has(nm) ? R[was.get(nm)] : at(nm, ci(d))));
    R0 = take(R0, spec.theta0); Rt = Rt && take(Rt, spec.theta); nms = all;
  }
  const own = tops && f.make && f.make.bands && specKnown(spec) ? makeLimits(f, spec, f.make).filter(r => r.own && !r.why && (r.on[0] < spec.lo || r.on[1] > spec.hi)) : [];
  if (own.length) {
    const reading = readCoat(f.layers, spec), at = reflectAt(f.layers, spec), curve = (list, d) => list.map(nm => at(nm, Math.cos(d * Math.PI / 180)));
    const past = (lo, hi) => {
      if (!(hi > lo)) return [];
      const n = coatPoints(f.layers, { ...spec, lo, hi }), all = new Set(Array.from({ length: n }, (_, i) => (i === n - 1 ? hi : lo + (hi - lo) * i / (n - 1))));
      for (const r of own) { all.add(r.on[0]); all.add(r.on[1]); for (const op of ['le', 'ge']) all.add(bandWorst(bandAs(reading.over(r.on), tops), op).nm); }
      return [...all].filter(nm => nm >= lo && nm <= hi && (nm < spec.lo || nm > spec.hi)).sort((a, b) => a - b);
    };
    const under = past(Math.min(...own.map(r => r.on[0])), spec.lo), over = past(spec.hi, Math.max(...own.map(r => r.on[1])));
    R0 = [...curve(under, spec.theta0), ...R0, ...curve(over, spec.theta0)]; Rt = Rt && [...curve(under, spec.theta), ...Rt, ...curve(over, spec.theta)];
    nms = [...under, ...nms, ...over];
  }
  return { spec, nms, R0, Rt, want: nms.map(nm => (nm < spec.lo || nm > spec.hi ? NaN : coatWant(spec, nm))), own: own.length ? [nms[0], nms[nms.length - 1]] : null, A };
}
/* the curves as the quantity shown: R as drawn, T worked out at the same points, A what is left */
export function filmCurvesQ(f, q) {
  const C = filmCurves(f, q || 'R'), spec = C.spec, ciOf = d => Math.cos(d * Math.PI / 180);
  if (q === 'R' || !q) return { ...C, q: 'R' };
  const a0 = spec.theta0 || 0, tBand = d => C.nms.map(nm => surfaceT(f.layers, spec, ciOf(d), nm));
  const T0 = tBand(a0), Tt = C.Rt ? tBand(spec.theta) : null;
  const Ts = C.A.degs.map(d => surfaceT(f.layers, spec, ciOf(d), spec.design, 's')), Tp = C.A.degs.map(d => surfaceT(f.layers, spec, ciOf(d), spec.design, 'p'));
  if (q === 'T') return { ...C, q, R0: T0, Rt: Tt, want: C.want.map(v => 1 - v), A: { degs: C.A.degs, s: Ts, p: Tp } };
  // A is what is left: rounding leaves ~1e-16 for a lossless stack, which is nothing
  const left = (R, T) => R.map((r, i) => { const a = 1 - r - T[i]; return a < 1e-9 ? 0 : a; });
  return { ...C, q, R0: left(C.R0, T0), Rt: Tt ? left(C.Rt, Tt) : null, want: null, A: { degs: C.A.degs, s: left(C.A.s, Ts), p: left(C.A.p, Tp) } };
}
