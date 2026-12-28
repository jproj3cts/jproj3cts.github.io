import { elecFft } from './fastdrive.js';
import { JOINT_NMAX, commonF0, placeOn } from './waveform.js';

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
   signal says them. A tone far up the clocks found so far is put on them only if it is as weak as a square wave's is there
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
    if (K.length === CLOCKS_MOST) { if (on) continue; return null; }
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
  return lost(at) <= 1e-4 * all ? { K, at } : null;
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
/* the Fourier series over the clocks K of w, its values at the lattice's moments, and of a second waveform u along with it (one
   FFT does both): each { dc, tones: [[Hz, re, im], ...] }. at: where the wave's own tones stand, for how far up each clock it
   goes. least: tones over that alone; and of w only those over its rest, the size a tone has, rms, in the places no combination
   was given: what falls in with every other is as large */
export function seriesOf(w, u, K, at, least, leastU) {
  const D = K.length, M = w.length, reach = K.map((_, d) => { let m = 1; for (const n of at) if (n) m = Math.max(m, Math.abs(n[d])); return 1 << Math.max(0, Math.ceil(Math.log2(m / 4))); });
  const re = Float64Array.from(w), im = u ? Float64Array.from(u) : new Float64Array(M), C = combosOf(D, reach), n = C.b.length;
  elecFft(re, im);
  // (two real waveforms in one transform: at a place b and its opposite c, w's part is even and u's odd)
  let all = 0, had = 0;
  const wOf = b => { const c = (M - b) % M; return [(re[b] + re[c]) / M, (im[b] - im[c]) / M]; }, uOf = b => { const c = (M - b) % M; return [(im[b] + im[c]) / M, (re[c] - re[b]) / M]; };
  for (let b = 1; b < M / 2; b++) { const [x, y] = wOf(b); all += x * x + y * y; }
  const W = Array.from(C.b, b => { const q = wOf(b); had += q[0] * q[0] + q[1] * q[1]; return q; });
  const rest = Math.sqrt(Math.max(0, all - had) / Math.max(1, M / 2 - n)), A = { dc: re[0] / M, tones: [], rest }, B = u ? { dc: im[0] / M, tones: [] } : null;
  const put = (X, i, [x, y], floor) => { if (Math.hypot(x, y) <= floor) return; let f = 0; for (let d = 0; d < D; d++) f += C.n[i * D + d] * K[d]; X.tones.push(f < 0 ? [-f, x, -y] : [f, x, y]); };
  for (let i = 0; i < n; i++) { put(A, i, W[i], Math.max(least, rest)); if (B) put(B, i, uOf(C.b[i]), leastU); }
  return { w: A, u: B };
}
