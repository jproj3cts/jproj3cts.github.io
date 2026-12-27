import { hasFilm, layerN, qwot, withFilms } from '../../../shared/core/coatings.js';
import { sameFilm } from '../../../shared/core/film-index.js';

/* ==========================================================================
   Changes to a stack made by hand, on the layers alone: one put in, some moved, some repeated, one made of another
   material. A layer is carried whole, whatever it is of (its index, its metal, its material). Each gives the new layers,
   and where the ones it was asked about are in them ({ layers, a, b }); the page puts them in (ui/designer.js).
   ========================================================================== */
export const FILM_LAYERS_MAX = 200;                    // (as many as a file keeps: shared/core/film.js normFilm)
/* a quarter wave of a layer at nm, in nm of thickness; and whether it is one, to the three decimals the table shows */
export const quarterOf = (L, nm) => qwot(layerN(L, nm), nm);
export const isQuarter = (L, nm) => !L.metal && Math.abs(L.d / quarterOf(L, nm) - 1) < 5e-4;
/* the layer made of m ({ n, mat } or { metal }): a quarter wave at nm stays one, a metal turned into a dielectric is made
   one, a dielectric turned into a metal is 100 nm of it; any other keeps its nanometres */
export function ofMaterial(L, m, nm) {
  if (m.metal) return { n: L.n, d: L.metal ? L.d : 100, metal: m.metal };
  const out = { ...m, d: L.d };
  if (L.metal || isQuarter(L, nm)) out.d = quarterOf(out, nm);
  return out;
}
/* a quarter wave put in before layer at (at = as many as there are: next to the substrate), of a material that neither of its
   neighbours is: the stack's own first, then SiO2, Ta2O5 and MgF2, the published films, or in a coating of fixed indices alone
   those of the list */
export function insertLayer(layers, at, nm) {
  const beside = [layers[at - 1], layers[at]].filter(Boolean), own = layers.filter(L => !L.metal), low = [1.46, 2.10, 1.38].map(n => ({ n, d: 1 })), all = [...own, ...(own.length && !hasFilm(own) ? low : withFilms(low, nm))];
  const L = { ...all.find(m => !beside.some(b => sameFilm(b, m))) };
  L.d = quarterOf(L, nm);
  return { layers: [...layers.slice(0, at), L, ...layers.slice(at)], a: at, b: at };
}
/* layers a to b moved to stand before the one that is now at to */
export function moveLayers(layers, a, b, to) {
  const some = layers.slice(a, b + 1), rest = [...layers.slice(0, a), ...layers.slice(b + 1)], at = to > b ? to - some.length : Math.min(to, a);
  return { layers: [...rest.slice(0, at), ...some, ...rest.slice(at)], a: at, b: at + some.length - 1 };
}
/* layers a to b standing times in all, one after another */
export function repeatLayers(layers, a, b, times) {
  const more = Array.from({ length: times }, () => layers.slice(a, b + 1).map(L => ({ ...L }))).flat();
  return { layers: [...layers.slice(0, a), ...more, ...layers.slice(b + 1)], a, b };
}
/* the layers of a stack made for λ₀ from (nm), as many waves thick at to as they were there: each thickness times to/from,
   and by its index there over its index here. A metal, which is not counted in waves, stays as it is */
export const rescaled = (layers, from, to) => layers.map(L => (L.metal ? { ...L } : { ...L, d: L.d * (to / from) * (layerN(L, from) / layerN(L, to)) }));
