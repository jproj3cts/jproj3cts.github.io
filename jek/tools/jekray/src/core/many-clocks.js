import { elecFft } from './fastdrive.js';
import { JOINT_NMAX, commonF0, placeOn, waveOf } from './waveform.js';

/* ==========================================================================
   A waveform of several frequencies that share no period
   Its tones are at whole combinations n1 f1 + n2 f2 + ... of a few frequencies, its clocks. As none is a multiple of another
   every set of moments of their cycles comes round, so what a part that is not linear makes of it is a Fourier series over
   all the clocks' phases at once: c(n1, n2, ...) is the mean over them of the output times e^{-i (n1 p1 + n2 p2 + ...)}.
   That mean is taken over a lattice of M sets of phases, p = 2 pi g m / M for m = 0 to M - 1, g whole numbers (a good lattice
   rule for multiple integrals, Korobov's). Along it the waveform is one of period M, so one FFT gives every coefficient, the
   one of n at n . g (mod M), in a time that does not grow with the number of clocks. What is wrong with each is the
   coefficients that fall in one place with it. g is chosen by the spectral test, so that the first of those is as far off as
   it can be: 55 orders from it with three clocks, 24 with four and 13 with five. How large those are is seen in each answer
   itself, in the places that no low combination has (seriesOf's rest).
   What is made so carries its samples there with it (waveMake), all it has and not only the tones that are kept of it.
   ========================================================================== */
export const CLOCKS_MOST = 5;
/* by the number of clocks: M and g */
const LATTICE = {
  1: [1 << 16, [1]],
  2: [1 << 17, [1, 81541]],
  3: [1 << 17, [1, 30481, 53025]],
  4: [1 << 18, [1, 64029, 190453, 9253]],
  5: [1 << 18, [1, 175685, 122521, 195901, 243569]],
};
const ampOf = t => Math.hypot(t.re, t.im), mod = (n, M) => ((n % M) + M) % M;
/* the places of a list's numbers from the least up: each number's place carried beside it, in one sort of plain numbers */
function inOrderOf(L) {
  const at = new Map(), S = Float64Array.from(L).sort(), out = new Int32Array(L.length);
  L.forEach((x, i) => { const q = at.get(x); if (q) q.push(i); else at.set(x, [i]); });
  for (let i = 0; i < S.length;) for (const q of at.get(S[i])) out[i++] = q;
  return out;
}
/* every whole combination of the clocks K whose numbers multiply to no more than so many (a product of square waves has its
   strongest tones there), and every harmonic of each, by frequency, to look a tone's up in. The last few are kept: a bench asks for the same ones */
const PLACES = [0, JOINT_NMAX, JOINT_NMAX * JOINT_NMAX, 128, 64, 32], tables = [];
function tableOf(K) {
  const key = K.join(), had = tables.find(t => t.key === key);
  if (had) return had;
  const D = K.length, L = [], N = [], n = Array(D).fill(0);
  // (left: what the rest may multiply to, null before the first of them that is not 0, which may go all the way up)
  const go = (i, left, f) => {
    if (i === D) { if (f > 0) { L.push(f); N.push(...n); } return; }
    for (let k = 0; k <= Math.min(left === null ? JOINT_NMAX : left, JOINT_NMAX); k++) for (const s of k ? [k, -k] : [0]) { n[i] = s; go(i + 1, k ? Math.floor((left === null ? PLACES[D] : left) / k) : left, f + s * K[i]); }
    n[i] = 0;
  };
  go(0, null, 0);
  const by = inOrderOf(L), T = { key, D, f: Float64Array.from(by, i => L[i]), n: Int16Array.from({ length: N.length }, (_, q) => N[D * by[Math.floor(q / D)] + q % D]), top: Math.max(...K) };
  tables.unshift(T); tables.length = Math.min(tables.length, 6);
  return T;
}
/* where f stands on the clocks: the lowest of the combinations at it, or null */
function lookUp(T, f) {
  const tol = 1e-9 * f + 1e-13 * T.top;
  let a = 0, b = T.f.length;
  while (a < b) { const m = (a + b) >> 1; if (T.f[m] < f - tol) a = m + 1; else b = m; }
  let best = -1, least = Infinity;
  for (; a < T.f.length && T.f[a] <= f + tol; a++) { let o = 0; for (let d = 0; d < T.D; d++) o += Math.abs(T.n[a * T.D + d]); if (o < least) { least = o; best = a; } }
  return best < 0 ? null : Array.from(T.n.subarray(best * T.D, (best + 1) * T.D));
}
/* the clocks of the lattice of frequencies that K and f make together, where m f = n . K: K's own steps and f, in whole mths
   of K, brought to as many rows as K has by taking one from another */
function finer(K, n, m) {
  const D = K.length, rows = [...K.map((_, i) => K.map((__, j) => (i === j ? m : 0))), n.slice()];
  for (let c = 0; c < D; c++) for (;;) {
    const on = rows.slice(c).filter(r => r[c]).sort((p, q) => Math.abs(p[c]) - Math.abs(q[c]));
    const at = rows.indexOf(on[0]); [rows[c], rows[at]] = [rows[at], rows[c]];
    if (on.length < 2) break;
    for (const r of on.slice(1)) { const k = Math.round(r[c] / on[0][c]); for (let j = 0; j < D; j++) r[j] -= k * on[0][j]; }
  }
  return rows.slice(0, D).map(r => Math.abs(r.reduce((a, x, j) => a + x * K[j], 0) / m)).filter(f => f > 0);
}
/* The clocks a signal's tones are made of, CLOCKS_MOST at the most (null past that), found from the strongest down: { K, at:
   where each of the tones T stands on them, null for one too weak to say which it is }. known: the clocks, where what made the
   signal says them. unplaced: true where they are few enough but some of the tones could not be put on them. A tone far up the clocks found so far is put on them only if it is as weak as a square wave's is there
   (1 / its number): a strong one is given a clock of its own, as on them its own low harmonics would use the lattice up. The
   series is as true of clocks that do share a period: it holds at every set of phases, so at the ones they go through, and its
   products that fall at one frequency add */
export function manyClocks(T, known) {
  const by = T.map((t, i) => i).filter(i => T[i].f > 0 && ampOf(T[i]) > 0).sort((a, b) => ampOf(T[b]) - ampOf(T[a]));
  const place = K => { const B = tableOf(K), left = { n: 3e6 }; return T.map(t => (t.f > 0 ? lookUp(B, t.f) || (left.n > 0 ? placeOn(K, t.f, JOINT_NMAX, left) : null) : null)); };
  const all = by.reduce((a, i) => a + ampOf(T[i]) ** 2, 0), lost = at => by.reduce((a, i) => a + (at[i] ? 0 : ampOf(T[i]) ** 2), 0);
  if (known && known.length && known.length <= CLOCKS_MOST) { const at = place(known); if (lost(at) <= 1e-6 * all) return { K: known, at }; }
  const top = by.length ? ampOf(T[by[0]]) : 0, look = { n: 1e6 };
  let K = [], rest = all;
  for (const i of by) {
    // (the last millionth of the power is not looked at for a clock of its own)
    if (rest <= 1e-6 * all) break;
    const f = T[i].f, a = ampOf(T[i]); rest -= a ** 2;
    const far = n => { const o = Math.max(...n.map(Math.abs)); return o > 8 && a * o > 4 * top; };
    const on = K.length ? lookUp(tableOf(K), f) || (4 * a < top && look.n > 0 ? placeOn(K, f, JOINT_NMAX, look) : null) : null;
    if (on && !far(on)) continue;
    let made = false;
    for (const k of on ? [] : K) {
      const g = commonF0([{ f: k }, { f }], JOINT_NMAX);
      if (!g || Math.round(k / g) > 8 || far([Math.round(f / g)])) continue;
      K = K.map(q => (q === k ? g : q)); made = true; break;
    }
    for (let m = 2; !on && !made && K.length > 1 && m <= 6; m++) { const n = lookUp(tableOf(K), m * f); if (n && n.every(x => Math.abs(x) <= 8)) { K = finer(K, n, m); made = true; } }
    if (made) { K.sort((x, y) => x - y); continue; }
    // (of a signal of thousands of tones, products of products, it cannot be said that they are more)
    if (K.length === CLOCKS_MOST) { if (on) continue; return T.length > 400 ? { unplaced: true } : null; }
    K = [...K, f].sort((x, y) => x - y);
  }
  if (!K.length) return null;
  // the clocks the tones stand nearest to nothing on: one put for its sum or difference with another where that brings them down
  const some = by.slice(0, 100).map(i => [ampOf(T[i]), lookUp(tableOf(K), T[i].f)]).filter(q => q[1]).map(([w, n]) => [w, n.slice()]);
  for (let more = true, turn = 0; more && turn < 50; turn++) {
    more = false;
    for (let i = 0; i < K.length; i++) for (let j = 0; j < K.length; j++) for (const s of i === j ? [] : [1, -1]) {
      const f = K[i] + s * K[j];
      if (!(Math.abs(f) > 1e-9 * K[j])) continue;
      const gain = some.reduce((a, [w, n]) => a + w * (Math.abs(n[j]) - Math.abs(n[j] - s * n[i])), 0);
      if (gain > 1e-9 * some.reduce((a, q) => a + q[0], 0)) { for (const [, n] of some) { n[j] -= s * n[i]; if (f < 0) n[i] = -n[i]; } K = K.map((k, q) => (q === i ? Math.abs(f) : k)); more = true; }
    }
  }
  const at = place(K);
  return lost(at) <= 1e-4 * all ? { K, at } : { unplaced: true };
}
/* the waveform (about its level) at the lattice's M sets of moments, of the tones T that stand at `at` on D clocks */
export function overMany(T, at, D) {
  const [M, g] = LATTICE[D], re = new Float64Array(M), im = new Float64Array(M);
  T.forEach((t, i) => { if (!at[i]) return; let b = 0; for (let d = 0; d < D; d++) b += at[i][d] * g[d]; b = mod(b, M); re[b] += t.re; im[b] -= t.im; });
  elecFft(re, im);
  return re;
}
/* which combination each place of the series is, the nearest to nothing at it, the clocks measured by how far up each the wave
   goes (reach, in powers of two): { n: D whole numbers a combination, b: the places } */
const COMBOS = 40000, sets = new Map();
function combosOf(D, reach) {
  const key = D + '|' + reach.join(), had = sets.get(key);
  if (had) return had;
  const [M, g] = LATTICE[D], ball = [0, 2, Math.PI, 4.189, 4.935, 5.264][D], R = Math.min(M / 4 / Math.max(...reach), Math.pow(2 * COMBOS / ball / reach.reduce((a, x) => a * x, 1), 1 / D)), L = [], B = [], N = [], n = Array(D).fill(0);
  const go = (i, s, b, on) => {
    if (i === D) { if (on) { L.push(s); B.push(mod(b, M)); N.push(...n); } return; }
    // (one of each and its opposite: the first of its numbers that is not 0 is above it)
    const top = Math.floor(reach[i] * Math.sqrt(Math.max(0, R * R - s)));
    for (let k = on ? -top : 0; k <= top; k++) { n[i] = k; go(i + 1, s + (k / reach[i]) ** 2, b + k * g[i], on || k > 0); }
    n[i] = 0;
  };
  go(0, 0, 0, false);
  const used = new Uint8Array(M); used[0] = 1;
  const own = inOrderOf(L).filter(i => { const b = B[i]; if (used[b]) return false; used[b] = used[mod(-b, M)] = 1; return true; });
  const out = { n: Int16Array.from({ length: own.length * D }, (_, q) => N[D * own[Math.floor(q / D)] + q % D]), b: Int32Array.from(own, i => B[i]) };
  sets.set(key, out); if (sets.size > 4) sets.delete(sets.keys().next().value);
  return out;
}
/* how far up each clock the tones that stand at `at` go, in powers of two */
export const clocksReach = (K, at) => K.map((_, d) => { let m = 1; for (const n of at) if (n) m = Math.max(m, Math.abs(n[d])); return 1 << Math.max(0, Math.ceil(Math.log2(m / 4))); });
export const placeIn = (n, D) => { const [M, g] = LATTICE[D]; let b = 0; for (let d = 0; d < D; d++) b += n[d] * g[d]; return mod(b, M); };
/* the Fourier series over the clocks K of w, its values at the lattice's moments, and of a second waveform u along with it (one
   FFT does both): each { dc, tones: [{ f, re, im, b: its place, n: its combination }, ...] }, the strongest MANY_MOST. least: tones
   over that alone; and of w only those over its rest, the size a tone has, rms, in the places no combination was given: what
   falls in with every other is as large */
const MANY_MOST = 4000;
export function seriesOf(w, u, K, reach, least, leastU) {
  const D = K.length, M = w.length, re = Float64Array.from(w), im = u ? Float64Array.from(u) : new Float64Array(M), C = combosOf(D, reach), n = C.b.length;
  elecFft(re, im);
  // (two real waveforms in one transform: at a place b and its opposite c, w's part is even and u's odd)
  const wOf = b => { const c = (M - b) % M; return [(re[b] + re[c]) / M, (im[b] - im[c]) / M]; }, uOf = b => { const c = (M - b) % M; return [(im[b] + im[c]) / M, (re[c] - re[b]) / M]; };
  const pick = (dc, of, floor, X) => {
    const Z = new Float64Array(n), top = Math.max(...K);
    for (let i = 0; i < n; i++) { const [x, y] = of(C.b[i]); Z[i] = x * x + y * y; }
    floor = floor(Z);
    const cut = Math.max(floor * floor, n > MANY_MOST ? Z.slice().sort()[n - MANY_MOST - 1] : 0);
    for (let i = 0; i < n; i++) {
      if (!(Z[i] > cut)) continue;
      const m = Array.from(C.n.subarray(i * D, (i + 1) * D)); let f = 0; for (let d = 0; d < D; d++) f += m[d] * K[d];
      const [x, y] = of(C.b[i]);
      // (clocks that do share a period have a combination that stands still)
      if (Math.abs(f) <= 1e-12 * top) X.dc += x; else if (f > 0) X.tones.push({ f, re: x, im: y, b: C.b[i], n: m }); else X.tones.push({ f: -f, re: x, im: -y, b: M - C.b[i], n: m.map(k => -k) });
    }
    X.dc += dc;
    return X;
  };
  const A = pick(re[0] / M, wOf, Z => {
    let all = 0, had = 0; for (let b = 1; b < M / 2; b++) { const [x, y] = wOf(b); all += x * x + y * y; } for (const z of Z) had += z;
    return Math.max(least, Math.sqrt(Math.max(0, all - had) / Math.max(1, M / 2 - n)));
  }, { dc: 0, tones: [] });
  return { w: A, u: u ? pick(im[0] / M, uOf, () => leastU, { dc: 0, tones: [] }) : null };
}
/* tones of a series (seriesOf) at one frequency put together: those of clocks that do share a period, which their rounding alone
   keeps apart. Two a part in a billion apart (a carrier with a slow tone) are two */
export function togetherAt(T) {
  const m = new Map();
  for (const t of T) { const k = t.f.toPrecision(13), q = m.get(k); if (q) { q.re += t.re; q.im += t.im; } else m.set(k, t); }
  return [...m.values()];
}
/* ---------- a signal's waveform at the lattice's moments ----------
   get(): its samples (its level in them); on: each tone's combination by its frequency; ends(S): the least and the most of it, the
   samples' own, each of the few highest followed to its top along S's tones */
export function waveMake(K, reach, get, on) {
  let kept = null, ends = null;
  const W = { K, reach, on, get: () => kept || (kept = get()) };
  W.scaled = (k, add) => {
    if (k === 1 && !add) return W;
    const V = waveMake(K, reach, () => W.get().map(v => k * v + add), on);
    V.ends = S => { const [a, b] = W.ends(ends ? null : { dc: (S.dc - add) / k, tones: S.tones.map(t => ({ f: t.f, re: t.re / k, im: t.im / k })) }).map(v => k * v + add); return [Math.min(a, b), Math.max(a, b)]; };
    if (!k) V.ends = () => [add, add];
    return V;
  };
  // (what some of its tones come to by themselves)
  W.part = T => { const at = T.map(t => on.get(t.f)), S = { dc: 0, tones: T.filter((_, i) => at[i]) }; return endsOf(waveMake(K, reach, () => overMany(T, at, K.length), on), S); };
  W.ends = S => ends || (ends = endsOf(W, S));
  return W;
}
function endsOf(W, S) {
  const w = W.get(), D = W.K.length, [M, g] = LATTICE[D], L = S.tones.map(t => [W.on.get(t.f), t.re, t.im]).filter(q => q[0]);
  return [-1, 1].map(sg => {
    const P = []; let most = -Infinity;
    for (let m = 0; m < M; m++) { const v = sg * w[m]; if (v > most) most = v; if (P.length < 4 || v > P[P.length - 1][0]) { P.push([v, m]); P.sort((p, q) => q[0] - p[0]); P.length = Math.min(P.length, 4); } }
    for (const [v0, m] of P) {
      const x = g.map(q => 2 * Math.PI * (q * m % M) / M);
      let v = v0 - sg * S.dc;
      for (let k = 0; k < 8; k++) {
        let f = 0; const G = new Float64Array(D), H = new Float64Array(D);
        for (const [n, a, b] of L) { let p = 0; for (let d = 0; d < D; d++) p += n[d] * x[d]; const c = Math.cos(p), s = Math.sin(p), u = sg * (a * c - b * s), z = -sg * (a * s + b * c); f += u; for (let d = 0; d < D; d++) { G[d] += n[d] * z; H[d] -= n[d] * n[d] * u; } }
        if (f + sg * S.dc > most) most = f + sg * S.dc;
        if (k && f <= v + 1e-7 * Math.abs(v)) break;
        v = f;
        for (let d = 0; d < D; d++) { const far = Math.PI / Math.pow(M, 1 / D) / W.reach[d]; x[d] += Math.max(-far, Math.min(far, H[d] < 0 ? -G[d] / H[d] / (k ? D : 1) : Math.sign(G[d]) * far / 2)); }
      }
    }
    return sg * most;
  });
}
/* the waveform of the tones of S, found from them, or { many: true } (more clocks than are followed), or { unplaced: true } */
export function waveFrom(S, known) {
  const C = manyClocks(S.tones, known);
  if (!C || C.unplaced) return C || { many: true };
  const on = new Map(); S.tones.forEach((t, i) => { if (C.at[i]) on.set(t.f, C.at[i]); });
  return Object.assign(waveMake(C.K, clocksReach(C.K, C.at), () => { const x = overMany(S.tones, C.at, C.K.length); for (let i = 0; i < x.length; i++) x[i] += S.dc; return x; }, on), { at: C.at });
}
/* the same through a response H(f) = [re, im]: each combination by its own; what is in the places none was given, some
   thousandths of it, by what the rest is on the whole */
export function waveThrough(W, H, S) {
  return waveMake(W.K, W.reach, () => {
    const w = W.get(), h0 = H(0), all = S.tones.reduce((a, t) => a + ampOf(t), 0);
    if (S.tones.reduce((a, t) => { const h = H(t.f); return a + ampOf(t) * Math.hypot(h[0] - h0[0], h[1] - h0[1]); }, 0) <= 1e-6 * all * Math.abs(h0[0])) return w.map(v => h0[0] * v);
    const D = W.K.length, M = w.length, C = combosOf(D, W.reach), re = Float64Array.from(w), im = new Float64Array(M), done = new Uint8Array(M);
    elecFft(re, im);
    let p = 0, a = 0;
    for (let i = 0; i < C.b.length; i++) {
      const b = C.b[i]; let f = 0; for (let d = 0; d < D; d++) f += C.n[i * D + d] * W.K[d];
      const h = H(Math.abs(f)), y = f < 0 ? -h[1] : h[1], x = re[b] * h[0] - im[b] * y, z = re[b] * y + im[b] * h[0], e = re[b] ** 2 + im[b] ** 2;
      p += e; a += e * Math.hypot(h[0], h[1]);
      re[b] = x; im[b] = z; re[M - b] = x; im[M - b] = -z; done[b] = done[M - b] = 1;
    }
    const r = p ? a / p : 0;
    re[0] *= h0[0]; im[0] = 0;
    for (let b = 1; b < M; b++) if (!done[b]) { re[b] *= r; im[b] *= r; }
    // (back again: the transform of its opposite)
    for (let b = 0; b < M; b++) im[b] = -im[b];
    elecFft(re, im);
    return Float32Array.from(re, v => v / M);
  }, W.on);
}
/* what op makes, moment by moment, of the signals A and B, one of which at the least has its waveform: on the same clocks from
   the samples of both, else on the clocks of the two together, each from its tones; null where those are too many. add: the tones
   of the two are its own, else (multiplied) their sums and differences */
export function waveJoin(A, B, op, add) {
  const own = [A, B].map(S => waveOf(S) || (S.tones.length <= 400 ? waveFrom(S) : null)), D0 = [0, 1].map(i => (own[i] && own[i].get ? own[i] : null));
  if (!D0[0] || !D0[1]) return null;
  let [X, Y] = D0;
  // (tones of one that are products of the other's clocks: on those)
  const onto = (V, S, U) => { const T = tableOf(U.K), on = new Map(); for (const t of S.tones) { const n = lookUp(T, t.f); if (!n) return V; on.set(t.f, n); } return waveMake(U.K, U.reach, () => { const x = overMany(S.tones, S.tones.map(t => on.get(t.f)), U.K.length); for (let i = 0; i < x.length; i++) x[i] += S.dc; return x; }, on); };
  const as = (V, U) => V.K.join() === U.K.join();
  if (!as(X, Y) && B.tones.length <= 400) Y = onto(Y, B, X);
  if (!as(X, Y) && A.tones.length <= 400) X = onto(X, A, Y);
  const same = as(X, Y), K = same ? X.K : [...X.K, ...Y.K.filter(k => !X.K.some(q => Math.abs(q - k) <= 1e-12 * k))];
  if (K.length > CLOCKS_MOST) return null;
  const put = V => { const to = V.K.map(k => K.findIndex(q => Math.abs(q - k) <= 1e-12 * k)), on = new Map(); for (const [f, n] of V.on) { const m = Array(K.length).fill(0); n.forEach((x, d) => { m[to[d]] = x; }); on.set(f, m); } return { on, reach: K.map((_, d) => { const i = to.indexOf(d); return i < 0 ? 1 : V.reach[i]; }) }; };
  const P = put(X), Q = put(Y), on = new Map(add ? [...Q.on, ...P.on] : []);
  if (!add) {
    for (const [f, n] of [...P.on, ...Q.on]) on.set(f, n);
    if (P.on.size * Q.on.size <= 1e5) for (const [f, n] of P.on) for (const [g, m] of Q.on) { on.set(f + g, n.map((x, d) => x + m[d])); on.set(Math.abs(f - g), n.map((x, d) => (f > g ? x - m[d] : m[d] - x))); }
  }
  const drawn = (S, on) => { const x = overMany(S.tones, S.tones.map(t => on.get(t.f)), K.length); for (let i = 0; i < x.length; i++) x[i] += S.dc; return x; };
  return waveMake(K, P.reach.map((r, d) => Math.max(r, Q.reach[d])), () => { const x = same ? X.get() : drawn(A, P.on), y = same ? Y.get() : drawn(B, Q.on); return x.map((v, i) => op(v, y[i])); }, on);
}
/* a waveform as it is sent to a worker or back, and taken up there */
export const wavePack = W => W && { K: W.K, reach: W.reach, w: W.get(), on: [...W.on] };
export const waveUnpack = P => P && waveMake(P.K, P.reach, () => P.w, new Map(P.on));
