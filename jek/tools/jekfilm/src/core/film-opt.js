import { COAT_MATERIALS, filmLayerOf, hasFilm, layerOf } from '../../../shared/core/coatings.js';
import { filmMatCrystal, filmMatRange, sameFilm } from '../../../shared/core/film-index.js';
import { FILM_MATS } from '../../../shared/core/film-mats.js';
import { coatOptimising, toEnd } from '../../../shared/core/coatdesign.js';
import { FILM_SEARCH } from './film-aim.js';

/* ==========================================================================
   Beyond the thicknesses: the optimiser that adds layers (needle optimisation) and the one that chooses each layer's
   material. Both work on the dielectric layers only (a metal stays as it is), on what the search aims at
   (opts.aim, core/film-aim.js: the merit, unless there are limits given), and end with the thicknesses settled by its Nelder–Mead. Each is written as steps (coatdesign.js toEnd) that say how
   far it has come; what runs them, off the page's thread, is core/film-jobs.js. They go by a merit read at fewer points,
   for speed; the merit each tells of (before, after, and as it goes) is the page's own, at all of them, and it is by that
   that a step is kept, and a search has helped or not. The two are never compared with each other.
   ========================================================================== */
const sameLayers = L => L.map(x => layerOf(x, x.d));
/* a search's steps gone through inside another's, each told as say(step) */
export function* within(steps, say) { for (;;) { const s = steps.next(); if (s.done) return s.value; yield say(s.value); } }
/* the thicknesses settled (coatOptimising) by what is aimed at: again, with what was met held, when that was broken on the way, and the better of the two */
export function* aimOptimising(layers, spec, aim) {
  const o = yield* coatOptimising(layers, spec, aim);
  if (!o.again) return o;
  const more = coatOptimising(layers, spec, aim);
  for (;;) { const s = more.next(); if (s.done) return { ...(s.value.after < o.after ? s.value : o), evals: o.evals + s.value.evals }; yield { ...s.value, round: s.value.of + s.value.round, of: 2 * s.value.of }; }
}
/* A material here is what a layer is of: { n, mat }, mat a film (core/film-index.js), or an index alone. Coatings of fixed
   indices are searched among fixed indices, as they always were; one with a film in it, among the published films
   whose tables cover the band and λ₀ (a crystal's is no film's, and is left out) */
const ofMat = m => (typeof m === 'number' ? { n: m } : m);
export function filmsFor(spec) {
  return Object.keys(FILM_MATS).filter(m => { const r = filmMatRange(m); return !filmMatCrystal(m) && r[0] <= Math.min(spec.lo, spec.design) && r[1] >= Math.max(spec.hi, spec.design); }).map(m => layerOf(filmLayerOf(m, spec.design), 0));
}
/* what a needle may be made of: the dielectrics in the stack, or a low and a high pair if it has fewer than two */
export function needleMaterials(layers, spec) {
  if (hasFilm(layers)) {
    const own = layers.filter((L, i) => !L.metal && layers.findIndex(x => !x.metal && sameFilm(x, L)) === i), more = own.length < 2 ? ['SiO2', 'Ta2O5'].map(m => filmLayerOf(m, spec.design)).filter(m => !own.some(o => sameFilm(o, m))) : [];
    return [...own, ...more];
  }
  const ns = [...new Set(layers.filter(L => !L.metal).map(L => +L.n))];
  return ns.length >= 2 ? ns : [...new Set(ns.concat([1.46, 2.10]))];
}
/* under this, in nm, a layer is too thin to be made: those a search leaves are taken out, and the same material on either side of one joined */
export const FILM_THIN = 1;
export function withoutThin(layers) {
  const L = layers.filter(x => x.metal || x.d >= FILM_THIN);
  for (let k = L.length - 1; k > 0; k--) if (!L[k].metal && sameFilm(L[k], L[k - 1])) { L[k - 1] = layerOf(L[k], L[k - 1].d + L[k].d); L.splice(k, 1); }
  return L;
}
/* Needle optimisation: at each round, a thin layer (2 nm) of each material is tried at every place in the stack (at
   each layer's boundary and inside each dielectric layer, splitting it in three), the one that lowers the merit most is
   put in, the thicknesses are optimised, and layers thinner than 1 nm are taken out (their neighbours joined where they
   are the same material). It ends when no needle helps, at maxLayers, or after rounds. A step: { round, of, part (of the
   round), layers, merit } as they stand. */
export const filmNeedle = (layers, spec, opts) => toEnd(needleSteps(layers, spec, opts));
export function* needleSteps(layers, spec, opts = {}) {
  const mats = (opts.materials || needleMaterials(layers, spec)).map(ofMat), maxLayers = opts.maxLayers || Math.max(layers.length + 10, 12), rounds = opts.rounds || 8;
  const aim = opts.aim || FILM_SEARCH, merit = L => aim.merit(L, spec, 25, spec.theta > (spec.theta0 || 0) ? 3 : 1);
  let cur = sameLayers(layers), fCur = merit(cur), said = aim.merit(cur, spec);
  const before = said;
  let added = 0;
  for (let r = 0; r < rounds && cur.length + 1 <= maxLayers; r++) {
    let best = null;
    const say = part => ({ round: r + 1, of: rounds, part, layers: cur.length, merit: said });
    for (let i = 0; i <= cur.length; i++) {
      yield say(0);
      // at the boundary before layer i (i = cur.length: next to the substrate), and in the middle of layer i
      const places = [{ at: i, split: false }];
      if (i < cur.length && !cur[i].metal && cur[i].d > 6 && cur.length + 2 <= maxLayers) places.push({ at: i, split: true });
      for (const pl of places) for (const m of mats) {
        if (!pl.split && ((cur[pl.at - 1] && sameFilm(cur[pl.at - 1], m)) || (cur[pl.at] && sameFilm(cur[pl.at], m)))) continue;
        if (pl.split && sameFilm(cur[pl.at], m)) continue;
        const L = cur.slice(), needle = layerOf(m, 2);
        if (pl.split) { const h = cur[pl.at]; L.splice(pl.at, 1, layerOf(h, h.d / 2), needle, layerOf(h, h.d / 2)); }
        else L.splice(pl.at, 0, needle);
        const f = merit(L);
        // (at a stack held between limits no thin layer helps before the rest have moved: the best is tried whether it does or not)
        if ((f < fCur || said > 1) && (!best || f < best.f)) best = { f, L };
      }
    }
    if (!best) break;
    const o = yield* within(aimOptimising(best.L, spec, { ...aim, rounds: 2 }), q => say((q.round - 1 + q.part) / q.of));
    const L = withoutThin(o.layers);
    const now = aim.merit(L, spec);
    if (!(now < said * 0.999)) break;
    added += L.length - cur.length; cur = L; fCur = merit(L); said = now;
  }
  // (limits still missed: the thicknesses alone may come nearer.
  // One that comes out too thin to make is taken out, and the rest settled without it; the whole is kept only when it is still the nearer)
  if (said > 1) for (let L = cur, k = 0; k < 4; k++) {
    const o = yield* within(aimOptimising(L, spec, aim), q => ({ round: rounds, of: rounds, part: (q.round - 1 + q.part) / q.of, layers: L.length, merit: said })), clean = withoutThin(o.layers), v = clean.length < o.layers.length ? aim.merit(clean, spec) : o.after;
    if (v < said) { added += clean.length - cur.length; cur = clean; said = v; }
    if (clean.length === o.layers.length || !clean.some(x => !x.metal)) break;
    L = clean;
  }
  return { layers: cur, before, after: said, added };
}
/* The materials chosen: each dielectric layer tried as each material of the list, keeping its optical thickness (so a
   quarter wave stays a quarter wave), the change that lowers the merit most kept, layer by layer, for a few passes;
   then the thicknesses optimised. A step: { pass, of, layer, layers, merit }, then { settling: how much } of the last.
   changed: how many layers are of another material than they were. */
export const filmMaterials = (layers, spec, opts) => toEnd(materialSteps(layers, spec, opts));
export function* materialSteps(layers, spec, opts = {}) {
  const mats = (opts.materials || (hasFilm(layers) ? filmsFor(spec) : COAT_MATERIALS.map(m => +m[0]))).map(ofMat), passes = opts.passes || 3;
  // With limits given and one missed, the first pass goes by the merit alone, which is a smoother way to the materials that do well, and the rest by the
  // limits; the best on the way by what is aimed at is what counts. (quick: each try told by the points of the search alone, as reading a limit's own
  // wavelengths out takes longer than the try)
  const aim = opts.aim || FILM_SEARCH, limits = aim !== FILM_SEARCH, quick = limits ? { ...aim, merit: (L, s, nW = 25, nA = 3) => aim.merit(L, s, nW, nA) } : aim, nA = spec.theta > (spec.theta0 || 0) ? 3 : 1;
  const before = aim.merit(sameLayers(layers), spec), first = limits && before > 1;
  let cur = sameLayers(layers), top = { L: cur, v: before }, said = before, fCur = 0;
  for (let pass = 0; pass < passes; pass++) {
    const by = first && !pass ? FILM_SEARCH : aim, near = first && !pass ? FILM_SEARCH : quick, merit = L => by.merit(L, spec, 25, nA);
    if (!pass || first && pass === 1) { fCur = merit(cur); said = by.merit(cur, spec); }
    let any = false;
    for (let i = 0; i < cur.length; i++) {
      if (cur[i].metal) continue;
      let best = null;
      for (const m of mats) {
        if (sameFilm(m, cur[i])) continue;
        const L = cur.slice(); L[i] = layerOf(m, cur[i].d * cur[i].n / m.n);
        const o = yield* within(coatOptimising(L, spec, { ...near, rounds: 1, maxIt: 40 * L.length, nW: 15 }), () => ({ pass: pass + 1, of: passes, layer: i + 1, layers: cur.length, merit: said }));
        const f = merit(o.layers);
        if (f < fCur * 0.995 && (!best || f < best.f)) best = { f, L: o.layers };
      }
      const now = best ? by.merit(best.L, spec) : said;
      if (now < said) { cur = best.L; fCur = best.f; said = now; any = true; }
    }
    if (limits) { const v = by === aim ? said : aim.merit(cur, spec); if (v < top.v) top = { L: cur, v }; }
    if (!any && by === aim) break;
  }
  if (limits) { cur = top.L; said = top.v; }
  const o = yield* within(aimOptimising(cur, spec, aim), q => ({ settling: (q.round - 1 + q.part) / q.of, merit: said }));
  if (o.after < said) { cur = o.layers; said = o.after; }
  return { layers: cur, before, after: said, changed: cur.filter((L, i) => !sameFilm(L, layers[i])).length };
}
