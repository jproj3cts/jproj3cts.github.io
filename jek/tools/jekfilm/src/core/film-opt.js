import { COAT_MATERIALS, filmLayerOf, hasFilm, layerOf } from '../../../shared/core/coatings.js';
import { filmMatCrystal, filmMatRange, sameFilm } from '../../../shared/core/film-index.js';
import { FILM_MATS } from '../../../shared/core/film-mats.js';
import { coatOptimising, toEnd } from '../../../shared/core/coatdesign.js';
import { filmMerit } from '../../../shared/core/film-band.js';

/* ==========================================================================
   Beyond the thicknesses: the optimiser that adds layers (needle optimisation) and the one that chooses each layer's
   material. Both work on the dielectric layers only (a metal stays as it is), on the merit core/coatdesign.js judges
   by (filmMerit), and end with the thicknesses settled by its Nelder–Mead. Each is written as steps (coatdesign.js toEnd) that say how
   far it has come; what runs them, off the page's thread, is core/film-jobs.js. They go by a merit read at fewer points,
   for speed; the merit each tells of (before, after, and as it goes) is the page's own, at all of them, and it is by that
   that a step is kept, and a search has helped or not. The two are never compared with each other.
   ========================================================================== */
/* how the thicknesses are settled here: by the page's merit, read at 25 wavelengths and three angles on the way */
export const FILM_SEARCH = { merit: filmMerit };
const sameLayers = L => L.map(x => layerOf(x, x.d));
/* a search's steps gone through inside another's, each told as say(step) */
export function* within(steps, say) { for (;;) { const s = steps.next(); if (s.done) return s.value; yield say(s.value); } }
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
  const merit = L => filmMerit(L, spec, 25, spec.theta > (spec.theta0 || 0) ? 3 : 1);
  let cur = sameLayers(layers), fCur = merit(cur), said = filmMerit(cur, spec);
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
        if (f < fCur && (!best || f < best.f)) best = { f, L };
      }
    }
    if (!best) break;
    const o = yield* within(coatOptimising(best.L, spec, { ...FILM_SEARCH, rounds: 2 }), q => say((q.round - 1 + q.part) / q.of));
    const L = withoutThin(o.layers);
    const now = filmMerit(L, spec);
    if (!(now < said * 0.999)) break;
    added += L.length - cur.length; cur = L; fCur = merit(L); said = now;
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
  const merit = L => filmMerit(L, spec, 25, spec.theta > (spec.theta0 || 0) ? 3 : 1);
  let cur = sameLayers(layers), fCur = merit(cur), said = filmMerit(cur, spec);
  const before = said;
  for (let pass = 0; pass < passes; pass++) {
    let any = false;
    for (let i = 0; i < cur.length; i++) {
      if (cur[i].metal) continue;
      let best = null;
      for (const m of mats) {
        if (sameFilm(m, cur[i])) continue;
        const L = cur.slice(); L[i] = layerOf(m, cur[i].d * cur[i].n / m.n);
        const o = yield* within(coatOptimising(L, spec, { merit: filmMerit, rounds: 1, maxIt: 40 * L.length, nW: 15 }), () => ({ pass: pass + 1, of: passes, layer: i + 1, layers: cur.length, merit: said }));
        const f = merit(o.layers);
        if (f < fCur * 0.995 && (!best || f < best.f)) best = { f, L: o.layers };
      }
      const now = best ? filmMerit(best.L, spec) : said;
      if (now < said) { cur = best.L; fCur = best.f; said = now; any = true; }
    }
    if (!any) break;
  }
  const o = yield* within(coatOptimising(cur, spec, FILM_SEARCH), q => ({ settling: (q.round - 1 + q.part) / q.of, merit: said }));
  if (o.after < said) { cur = o.layers; said = o.after; }
  return { layers: cur, before, after: said, changed: cur.filter((L, i) => !sameFilm(L, layers[i])).length };
}
