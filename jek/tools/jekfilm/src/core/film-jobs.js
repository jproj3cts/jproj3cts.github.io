import { coatOptimising } from '../../../shared/core/coatdesign.js';
import { filmTolerancing } from '../../../shared/core/film-tol.js';
import { coatPoints } from '../../../shared/core/film-band.js';
import { runValues } from '../../../shared/core/film-make.js';
import { dsFix, filmSpec } from '../../../shared/core/film.js';
import { FILM_SEARCH, materialSteps, needleSteps, within } from './film-opt.js';
import { startSteps } from './film-starts.js';

/* ==========================================================================
   The work that takes its time, as steps: the thicknesses optimised, from where they stand or from several starts, layers added, materials chosen, and the tolerance run
   with what its yield is counted from. The worker (worker/main.js) goes through them, or, where none can be started, the
   page a few at a time (page/film-search.js): the same steps, so the same figures. It is asked for with the coating as
   plain data, and what the work is to go by (opts: the materials it may use); each step is how far it has come, which jobWords puts in words.
   ========================================================================== */
export function* filmJob(kind, f, opts) {
  const spec = filmSpec(f);
  if (kind === 'needle') return yield* needleSteps(f.layers, spec);
  if (kind === 'materials') return yield* materialSteps(f.layers, spec, opts || {});
  if (kind === 'starts') return yield* startSteps(f.layers, spec);
  if (kind !== 'tolerance') return yield* coatOptimising(f.layers, spec, FILM_SEARCH);
  // each run judged, as it is made, as Make it judges the design
  const N = coatPoints(f.layers, spec), all = f.tol.runs, vals = [];
  const { stacks, ...result } = yield* within(filmTolerancing(f.layers, spec, f.tol, (L, parts) => vals.push(runValues(f, spec, L, N, parts, f.make))), n => ({ runs: all, part: n / all }));
  return { result, vals };
}
const pct = v => Math.min(99, Math.floor(100 * v)) + '%';
export function jobWords(kind, s) {
  if (kind === 'tolerance') return pct(s.part) + ' of ' + s.runs + ' runs';
  if (kind === 'needle') return 'Round ' + s.round + ' of at most ' + s.of + ', ' + pct(s.part) + ' of it: ' + s.layers + ' layers, merit ' + dsFix(s.merit, 3);
  if (kind === 'materials') return (s.settling === undefined ? 'Pass ' + s.pass + ' of at most ' + s.of + ', layer ' + s.layer + ' of ' + s.layers : 'Settling the thicknesses, ' + pct(s.settling)) + ': merit ' + dsFix(s.merit, 3);
  if (kind === 'starts') return 'Start ' + s.start + ' of ' + s.of + ', ' + pct(s.part) + ' of it: merit ' + dsFix(s.merit, 3);
  return 'Round ' + s.round + ' of ' + s.of + ', ' + pct(s.part) + ' of it';
}
