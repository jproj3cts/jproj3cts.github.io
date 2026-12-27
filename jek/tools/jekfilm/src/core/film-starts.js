import { randn, seededRng } from '../../../shared/core/numeric.js';
import { coatOptimising, toEnd } from '../../../shared/core/coatdesign.js';
import { FILM_SEARCH, within } from './film-opt.js';
import { quarterOf } from './layer-edit.js';

/* ==========================================================================
   The thicknesses sought from several starts. Optimise thicknesses goes downhill from where they stand and stops at the first
   bottom it finds; here that is done first, exactly as it does it, and then again from other starts, by turns thicknesses
   drawn afresh (each dielectric layer up to two quarter waves and a bit) and the best so far shaken (each layer by about a
   third), the best of them kept and settled once more. Judged by the merit the page shows, so the end is never worse than
   what Optimise comes to, nor than the start. The draws are seeded: the same coating comes to the same answer. A step:
   { start, of, part (of that start), merit (the best so far) }. from: the start that did best (1: where they stood).
   ========================================================================== */
/* (a long stack takes its time over each) */
export const startsOf = layers => (layers.length > 12 ? 12 : 24);
export const filmStarts = (layers, spec, opts) => toEnd(startSteps(layers, spec, opts));
export function* startSteps(layers, spec, opts = {}) {
  const of = opts.starts || startsOf(layers), rnd = seededRng(opts.seed || 1), nm = spec.design;
  let merit = FILM_SEARCH.merit(layers, spec), from = 1;
  const before = merit, go = (L, k, o) => within(coatOptimising(L, spec, { ...FILM_SEARCH, ...o }), q => ({ start: k, of, part: (q.round - 1 + q.part) / q.of, merit }));
  let best = yield* go(layers, 1);
  merit = best.after;
  for (let k = 2; k <= of; k++) {
    // (a metal's thickness is left to the settling)
    const L = (k % 2 ? best.layers : layers).map(x => (x.metal ? { ...x } : { ...x, d: k % 2 ? x.d * Math.max(0.1, 1 + 0.35 * randn(rnd)) : quarterOf(x, nm) * (0.1 + 2.1 * rnd()) }));
    const o = yield* go(L, k, { rounds: 2 });
    if (o.after < merit) { best = o; merit = o.after; from = k; }
  }
  if (from > 1) { const o = yield* go(best.layers, of); if (o.after < merit) { best = o; merit = o.after; } }
  return merit < before ? { layers: best.layers, before, after: merit, starts: of, from } : { layers, before, after: before, starts: of, from: 1 };
}
