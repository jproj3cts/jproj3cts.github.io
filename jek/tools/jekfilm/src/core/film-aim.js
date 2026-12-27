import { evenWeights, filmMerit, readCoat, readMerit } from '../../../shared/core/film-band.js';
import { layerOf } from '../../../shared/core/coatings.js';
import { dsFix } from '../../../shared/core/film.js';
import { andList, limitMet, makeLimits } from '../../../shared/core/film-make.js';

/* ==========================================================================
   What a search aims at. With no limit given, the lowest merit (FILM_SEARCH), as it always was. With limits given, first to meet
   them all, each over its own wavelengths and the angles judged, R and T; then a lower merit without missing one.
   One number says how far a stack has come (aim.merit with no points given), and it is what every step is kept by and what the page tells before and
   after: the merit (at most 1) of a stack that meets them all, else 1 and its largest miss in per cent of the light, by the figures
   Make it judges by; and AIM_BROKE more when it breaks a limit that the coating it started from meets, so that no such stack is ever kept in place of one that does not.
   A limit the design cannot be judged by is left out. On the way, over a thickness at a time, the search needs a slope to follow and no step: it goes by the merit plus
   AIM_PULL times the misses at the points it reads (a norm that is nearly the largest of them, but bends smoothly from one to another), each limit held in by AIM_IN of
   the room it leaves, as the points miss a little between them. Where the settled stack still misses one, the place it does is read from then on (learn).
   Most searches break nothing on that way. One that does is gone through again (film-opt.js aimOptimising) with the limits met at the start held: these have a pull of their own then, AIM_KEEP times that of the rest,
   and are held in by twice what they are still broken by besides. What breaks one all the same is taken back towards where it came from, as far as it has to be (mend).
   ========================================================================== */
export const FILM_SEARCH = { merit: filmMerit };
const AIM_PULL = 10, AIM_NORM = 8, AIM_IN = 0.01, AIM_SOFT = 0.003, AIM_LEARN = 12, AIM_CLOSE = 1e-5, AIM_BROKE = 1000, AIM_KEEP = 20;
const largest = v => Math.max(0.001, Math.ceil((v > AIM_BROKE ? v - AIM_BROKE - 1 : v - 1) * 1000 - 1e-6) / 1000).toFixed(3) + '%';
const missOf = r => (limitMet(r.design, r.op, r.value) ? 0 : Math.abs(r.design - r.value));
/* the number in words: a miss as it is, to three decimals and never less than it is, or the merit */
export const aimWords = v => (v > 1 ? 'largest miss of a limit ' + largest(v) : 'merit ' + dsFix(v, 3));
/* what a search came to, by the number it went by, before and after, and how many of the limits given are met now (rows: Make it's, of the layers it found) */
export function aimCame({ before, after }, rows) {
  rows = rows.filter(r => !r.why);
  const met = rows.filter(r => r.ok).length, of = rows.length, merits = 'Merit ' + dsFix(before, 3) + ' to ' + dsFix(after, 3), all = (of === 1 ? 'the limit' : 'all ' + of + ' limits') + ' met';
  if (!of) return merits;
  return before <= 1 ? merits + ', with ' + all : 'Largest miss of a limit ' + largest(before) + ' to ' + (after > 1 ? largest(after) + ', with ' + met + ' of ' + of + ' met' : 'none, with ' + all + ': merit ' + dsFix(after, 3));
}
/* that it did nothing, as whatever comes nearer to a limit missed breaks one that is met (rows: of the coating as it stands); '' when that is not how it ended */
export function aimStays({ before, after }, rows) {
  const met = rows.filter(r => r.ok).map(r => r.label);
  return before > 1 && !(after < before) && met.length ? 'Nothing found comes nearer without breaking ' + andList(met) + ', which ' + (met.length > 1 ? 'are' : 'is') + ' met: the coating stays as it was' : '';
}
export function filmAim(f, spec) {
  const limits = makeLimits(f, spec, f.make).filter(r => !r.why).map(r => {
    const room = r.op === 'le' ? r.value : 100 - r.value, s = r.op === 'le' ? 1 : -1;
    // (as R, or T, a share of the light: s v is to be at most `most`)
    return { key: r.key, q: r.q, s, most: s * r.value / 100 - AIM_IN * room / 100, mean: /mean/.test(r.key), on: r.on, kept: r.ok, more: 0, part: r.own || r.fixed ? null : r.key === 'refl' ? 'refl' : /pass$/.test(r.key) ? 'pass' : 'band' };
  });
  if (!limits.length) return FILM_SEARCH;
  const own = limits.filter(L => !L.part), grids = new Map(), seen = [];
  // the wavelengths read besides the band's: the ends of a limit's own, and as many between, where the band is not read there, as the band has; no more than half as many as it in all
  const extra = (nW, parts) => {
    let g = grids.get(nW);
    if (g) return g;
    const step = (spec.hi - spec.lo) / (nW - 1) || Infinity, there = parts.flatMap(p => p.band.nms), add = new Set(), room = Math.max(2 * own.length, Math.floor(nW / 2) - 2);
    for (const { on: [lo, hi] } of own) { add.add(lo); add.add(hi); }
    for (const { on: [lo, hi] } of own) { const n = Math.max(1, Math.min(Math.ceil(room / own.length), Math.ceil((hi - lo) / Math.min(step, (hi - lo) / 4 || 1)))); for (let i = 1; i < n; i++) { const nm = lo + (hi - lo) * i / n; if (add.size < room && !there.some(x => Math.abs(x - nm) < 0.6 * step)) add.add(nm); } }
    grids.set(nW, g = [...add].filter(nm => !there.includes(nm)).sort((a, b) => a - b));
    return g;
  };
  function near(layers, nW, nA) {
    const r = readCoat(layers, spec, { N: nW, A: nA - 1 }), more = own.length ? extra(nW, r.parts) : [], first = r.parts[0].band, P0 = first.pieces[0], N = P0.t.length, read = first.at;
    const T = !!P0.T, val = (q, R, t) => (q === 'R' ? R : T ? t : 1 - R);
    // [angle][wavelength] of what is read besides
    const at = more.length ? P0.t.map(t => more.map(nm => { const R = read(nm, Math.cos(P0.deg(t, nm) * Math.PI / 180)); return [R, read.T]; })) : null, single = seen.map(p => { const R = read(p.nm, Math.cos(p.deg * Math.PI / 180)); return [R, read.T]; });
    let sum = 0, kept = 0;
    for (const L of limits) {
      const miss = v => { v += L.more; if (v > 0) { if (holding && L.kept) kept += v ** AIM_NORM; else sum += v ** AIM_NORM; } };
      const parts = L.part ? r.parts.filter(p => p.key === L.part) : r.parts;
      if (L.mean) {
        // the mean at each angle read
        for (let k = 0; k < N; k++) {
          let m = 0;
          if (L.part) { const B = parts[0].band, V = B.pieces[0].v[k], U = B.pieces[0].T && B.pieces[0].T[k], w = evenWeights(V.length); for (let i = 0; i < V.length; i++) m += w[i] * val(L.q, V[i], U && U[i]); }
          else {
            const pts = []; for (const { band: B } of parts) B.nms.forEach((nm, i) => { if (nm >= L.on[0] && nm <= L.on[1]) pts.push([nm, val(L.q, B.pieces[0].v[k][i], B.pieces[0].T && B.pieces[0].T[k][i])]); });
            more.forEach((nm, i) => { if (nm >= L.on[0] && nm <= L.on[1]) pts.push([nm, val(L.q, ...at[k][i])]); }); pts.sort((a, b) => a[0] - b[0]);
            const wide = pts[pts.length - 1][0] - pts[0][0]; if (!wide) m = pts[0][1]; else for (let i = 1; i < pts.length; i++) m += (pts[i][0] - pts[i - 1][0]) * (pts[i][1] + pts[i - 1][1]) / 2 / wide;
          }
          miss(L.s * m - L.most);
        }
        continue;
      }
      for (const { band: B } of parts) for (const P of B.pieces) for (let k = 0; k < P.v.length; k++) { const V = P.v[k], U = P.T && P.T[k]; for (let i = 0; i < V.length; i++) if (L.part || B.nms[i] >= L.on[0] && B.nms[i] <= L.on[1]) miss(L.s * val(L.q, V[i], U && U[i]) - L.most); }
      if (!L.part) more.forEach((nm, i) => { if (nm >= L.on[0] && nm <= L.on[1]) for (let k = 0; k < N; k++) miss(L.s * val(L.q, ...at[k][i]) - L.most); });
      seen.forEach((p, i) => { if (p.key === L.key) miss(L.s * val(L.q, ...single[i]) - L.most); });
    }
    const pull = s => { const out = s ** (1 / AIM_NORM); return out && out * out / (out + AIM_SOFT); };
    return readMerit(r) + AIM_PULL * (pull(sum) + AIM_KEEP * pull(kept));
  }
  const rowsOf = layers => makeLimits({ ...f, layers }, spec, f.make).filter(r => !r.why);
  let holding = false;
  const held = new Map(limits.filter(L => L.kept).map(L => [L.key, L]));
  const whole = layers => { const rows = rowsOf(layers), most = Math.max(...rows.map(missOf)); return most > 0 ? 1 + most + (rows.some(r => !r.ok && held.has(r.key)) ? AIM_BROKE : 0) : filmMerit(layers, spec); };
  return {
    close: AIM_CLOSE,
    merit: (layers, s, nW, nA) => (nW ? near(layers, nW, nA) : whole(layers)),
    // from start, which breaks nothing that was met, towards out, which does: the best of the way between them by the exact figures, tried closer about it, or start itself
    mend(start, out, before, after) {
      if (after <= AIM_BROKE || before > AIM_BROKE) return null;
      const first = !holding; holding = true;
      const at = t => { const L = start.map((x, i) => layerOf(x, +(x.d + t * (out[i].d - x.d)).toFixed(3))); return { layers: L, value: whole(L), t }; };
      let best = { layers: start, value: before, t: 0 }; const take = t => { const m = at(t); if (m.value < best.value) best = m; };
      for (let k = 1; k < 8; k++) take(k / 8);
      for (let step = 1 / 16; step > 1e-3; step /= 2) { const t = best.t; take(t + step); if (best.t === t && t > 0) take(t - step); }
      return { ...best, again: first };
    },
    learn(layers) {
      const more = rowsOf(layers).filter(r => missOf(r) > 0 && r.at && r.at.nm !== undefined && !seen.some(p => p.key === r.key && Math.abs(p.nm - r.at.nm) < 1e-3 && Math.abs(p.deg - r.at.deg) < 1e-3));
      let tighter = false;
      if (holding) for (const r of rowsOf(layers)) { const L = held.get(r.key), by = missOf(r); if (L && by > 0) { L.more += 2 * by / 100; tighter = true; } }
      for (const r of more) { seen.push({ key: r.key, nm: r.at.nm, deg: r.at.deg }); if (seen.length > AIM_LEARN) seen.shift(); }
      return tighter || more.length > 0;
    },
  };
}
