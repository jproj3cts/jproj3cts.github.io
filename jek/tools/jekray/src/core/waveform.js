import { elecFft } from './fastdrive.js';
import { gainWave, tonesWave } from './wave-at.js';

/* the greatest and the least that of(x) comes to over a list, from m on. A signal can have tens of thousands of tones, more
   than a call takes arguments: Math.max(...tones) over them is an error, not a number */
export const mostIn = (L, of, m = -Infinity) => { for (const x of L) m = Math.max(m, of(x)); return m; };
export const leastIn = (L, of, m = Infinity) => { for (const x of L) m = Math.min(m, of(x)); return m; };

/* ==========================================================================
   What a signal's waveform comes to
   A signal is a DC level and tones ({ dc, tones: [{ f, re, im }] }, each Re((re + i im) e^{i 2 pi f t})). Everything that says
   how far one goes, a photodiode's Swings, an amplifier's limit, a scope's scale and its Peak to peak, asks sigRange, which
   keeps its answer by the signal, so that they agree and the work is done once.
   ========================================================================== */
/* the tones' common period: the largest f0 every tone is a whole multiple of (to a part in a million), with no more than
   hmax of its harmonics up to the highest tone; 0 when they share none so short. f0 divides the lowest tone and every
   spacing between tones, so it is the smallest of those over a whole number (2 kHz and 3 kHz: 1 kHz) */
export function commonF0(T, hmax) {
  const fs = [...new Set(T.filter(t => t.f > 0).map(t => t.f))].sort((a, b) => a - b);
  if (!fs.length) return 0;
  const top = fs[fs.length - 1];
  const b = leastIn(fs.slice(1).map((f, i) => f - fs[i]).filter(d => d > 1e-9 * top), d => d, fs[0]);
  const ok = g => fs.every(f => { const n = f / g; return Math.abs(n - Math.round(n)) <= 1e-9 * Math.max(1, n); });
  for (let k = 1; b / k >= top / hmax * (1 - 1e-9); k++) if (ok(b / k)) return b / k;
  return 0;
}
export const JOINT_NMAX = 128;
/* the one or two frequencies that every one of fs is made of, n f1 + m f2 with whole numbers up to JOINT_NMAX; null when
   there are more (all: they are to hold for these as well, fs being the strongest of thousands) */
export function clocksOf(fs, all) {
  fs = [...new Set(fs)].sort((a, b) => a - b);
  if (all) { const K = clocksOf(fs); if (K && all.every(f => clockAt(K, f))) return K; }
  if (!fs.length) return [];
  const T = L => L.map(f => ({ f })), one = commonF0(T(fs), JOINT_NMAX);
  if (one) return all ? null : [one];
  const sets = [];
  if (!all) for (const f of fs) { const s = sets.find(q => commonF0(T([...q, f]), JOINT_NMAX)); if (s) s.push(f); else sets.push([f]); }
  if (sets.length === 2) return sets.map(q => commonF0(T(q), JOINT_NMAX)).sort((a, b) => a - b);
  // (a carrier and its sidebands: the spacing, and the carrier)
  const c = [...new Set([...fs.slice(0, 6), ...fs.slice(1, 12).map((f, i) => +(f - fs[i]).toPrecision(9))])].filter(f => f > 0).sort((a, b) => a - b);
  for (const a of c) for (const b of c) if (b > a && fs.every(f => clockAt([a, b], f)) && (!all || all.every(f => clockAt([a, b], f)))) return [a, b];
  return null;
}
/* where f stands on the clocks, [n, m], or null */
export function clockAt(K, f) {
  const whole = x => Math.abs(x - Math.round(x)) <= 1e-7 * Math.max(1, Math.abs(x)) && Math.abs(x) <= JOINT_NMAX + 0.5;
  if (whole(f / K[0]) && Math.round(f / K[0])) return [Math.round(f / K[0]), 0];
  if (K.length < 2) return null;
  for (let k = 0; k <= JOINT_NMAX; k++) for (const m of k ? [k, -k] : [0]) { const n = (f - m * K[1]) / K[0]; if (Math.abs(n) <= JOINT_NMAX + 0.5 && Math.abs(n - Math.round(n)) * K[0] <= 1e-8 * f) return [Math.round(n), m]; }
  return null;
}
/* the same with any number of clocks: where f stands on them, a whole number of each (up to most), or null. left: { n }, how
   much more looking there may be */
export function placeOn(K, f, most, left) {
  const d = K.length, N = Array(d).fill(0), tol = 1e-9 * Math.max(f, ...K);
  const go = (i, r) => {
    if (left && --left.n < 0) return false;
    if (!i) { const n = Math.round(r / K[0]); N[0] = n; return Math.abs(n) <= most && Math.abs(n * K[0] - r) <= tol; }
    let rest = 0; for (let k = 0; k < i; k++) rest += most * K[k];
    const lo = Math.max(-most, Math.ceil((r - rest) / K[i])), hi = Math.min(most, Math.floor((r + rest) / K[i]));
    // (from the least of it up: the first to fit)
    const at = Math.min(hi, Math.max(lo, 0)), far = Math.max(at - lo, hi - at);
    for (let k = 0; k <= far; k++) for (const m of k ? [at + k, at - k] : [at]) { if (m < lo || m > hi) continue; N[i] = m; if (go(i - 1, r - m * K[i])) return true; }
    return false;
  };
  return go(d - 1, f) ? N : null;
}
/* the fewest frequencies these are made of, taken in turn, with whole numbers up to most of each; null past max of them */
function madeOf(fs, max, most) {
  let K = [];
  for (const f of fs) {
    if (K.length && placeOn(K, f, most)) continue;
    let g = f;
    K = K.filter(k => { const c = commonF0([{ f: k }, { f: g }], most); if (c) g = c; return !c; });
    K.push(g); K.sort((a, b) => a - b);
    if (K.length > max) return null;
  }
  return K;
}
/* have these waveforms, each given by its clocks, no moment in common: every moment of one comes round with every moment of
   the others */
export function clocksApart(Ks) {
  const all = Ks.flat();
  if (Ks.some(K => !K)) return false;
  const K = madeOf(all, all.length, all.length > 3 ? 8 : JOINT_NMAX);
  return !!K && K.length === all.length;
}
const size = t => Math.hypot(t.re, t.im), sizes = T => T.reduce((a, t) => a + size(t), 0);
/* ---------- where a waveform's ends are known ----------
   A series cut off at its 99th harmonic no longer says where a square's flat top was: it rings a tenth of its step past it.
   What made the waveform knows, so it says so (spanIs), and what only scales or shifts it carries that on (spanOn). met: the
   waveform reaches both ends; else it goes no further than them, as behind a single pole, which lags and never overshoots.
   Kept beside the signal, not in it, with its level and number of tones, so a copy changed since has none. */
const spans = new WeakMap();
export function spanIs(S, lo, hi, met = true, K = null) { spans.set(S, { lo: Math.min(lo, hi), hi: Math.max(lo, hi), met, K, dc: S.dc, n: S.tones.length }); return S; }
export function spanOf(S) { const q = spans.get(S); return q && q.dc === S.dc && q.n === S.tones.length ? q : null; }
/* ---------- a waveform kept beside its signal ----------
   A clipped signal of frequencies that share no period has more tones than are kept. Its waveform itself goes with it, at the
   lattice's moments (many-clocks.js), so that the next limit, or a curve the light follows, acts on all of it: { K, get(): the
   samples, ends(S): how far it goes }. Kept as the ends are, and carried on by the same things */
const waves = new WeakMap();
export function waveIs(S, W) { if (W) waves.set(S, { W, dc: S.dc, n: S.tones.length }); return S; }
export function waveOf(S) { const q = waves.get(S); return q && q.dc === S.dc && q.n === S.tones.length ? q.W : null; }
/* and how it was made, from which it is known at any moment (wave-at.js), kept and carried on the same way */
const recipes = new WeakMap();
export function recipeIs(S, R) { if (R) recipes.set(S, { R, dc: S.dc, n: S.tones.length }); return S; }
export function recipeOf(S) { const q = recipes.get(S); return q && q.dc === S.dc && q.n === S.tones.length ? q.R : null; }
/* the same of a signal that has none with it: its own tones, where they are all of it (not a square's cut-off series) and few */
export const recipeFrom = S => recipeOf(S) || (S.tones.length <= 400 && drawFactors(S.tones).every(g => g === 1) ? tonesWave(S) : null);
export function spanOn(from, to, k = 1, add = 0, met = true) { if (met && waveOf(from)) waveIs(to, waveOf(from).scaled(k, add)); if (met) recipeIs(to, gainWave(recipeOf(from), k, add)); const q = spanOf(from); return q ? spanIs(to, k * q.lo + add, k * q.hi + add, met && q.met, q.K) : to; }
/* a signal's clocks, those of what made it where they are known (spanIs's K) */
export const sigClocks = S => { const q = spanOf(S), T = S.tones.filter(t => !t.incoh && t.f > 0); return q && q.K ? q.K : !T.length ? [] : T.length < S.tones.length ? null : clocksFor(T) || clocks3(T); };
/* S, made of parts (signals) multiplied (mul) or added, less by: where the parts have no moment in common, every corner of their
   ranges comes, so its ends are the parts' ends together, however many there are */
export function spanMade(S, parts, mul, less = 0) {
  const Ks = parts.map(sigClocks);
  if (!clocksApart(Ks)) return S;
  let sure = true, lo = mul ? 1 : -less, hi = lo;
  for (const p of parts) {
    const R = sigRange(p);
    sure = sure && R.sure;
    if (mul) { const c = [lo * R.lo, lo * R.hi, hi * R.lo, hi * R.hi]; lo = Math.min(...c); hi = Math.max(...c); } else { lo += R.lo; hi += R.hi; }
  }
  return isFinite(lo) && isFinite(hi) ? spanIs(S, lo, hi, sure, Ks.flat()) : S;
}
/* ---------- a cut-off series ----------
   Ten harmonics or more with the last still over a thousandth of the strongest: a waveform with steps in it, whose series
   stops short. One that has died away is the waveform itself and is left as it is, however many tones it has. */
const CUT_N = 10, CUT_SIZE = 1e-3;
const cutOff = q => {                       // (q: [[harmonic, size], …])
  const top = mostIn(q, x => x[0], 0);
  if (new Set(q.map(x => x[0]).filter(Boolean)).size < CUT_N) return 0;
  let most = 0, last = 0;
  for (const [n, a] of q) { most = Math.max(most, a); if (n === top) last = Math.max(last, a); }
  return last > CUT_SIZE * most ? top : 0;
};
const lanczos = (n, top) => { const u = top ? Math.PI * n / (top + 1) : 0; return u ? Math.sin(u) / u : 1; };
/* Jackson's factors: an average over a peak that is nowhere below nothing, so the sum never passes what the waveform reaches */
const jackson = (n, top) => { if (!top || !n) return 1; const N = top + 1, a = Math.PI / N; return ((N - n) * Math.cos(a * n) + Math.sin(a * n) / Math.tan(a)) / N; };
/* each tone's factor to draw a waveform by: Lanczos's sigma factors on a cut-off series (it does not ring), 1 on any other */
export function drawFactors(T) {
  const L = T.filter(t => !t.incoh && t.f > 0), f1 = L.length >= CUT_N ? commonF0(L, 4096) || leastIn(L, t => t.f) : 0;
  const top = f1 ? cutOff(L.map(t => [Math.round(t.f / f1), size(t)])) : 0;
  return T.map(t => (top && !t.incoh ? lanczos(t.f / f1, top) : 1));
}
/* ---------- the clocks of a signal's tones ---------- */
const HMAX = 4096;
function clocksFor(T) {
  const one = commonF0(T, HMAX);
  if (one) return [one];
  // (many tones: by the strongest, so long as the rest are made of the same two)
  const few = T.length > 60 ? T.slice().sort((a, b) => size(b) - size(a)).slice(0, 60).map(t => t.f) : null;
  return few ? clocksOf(few, T.map(t => t.f)) : clocksOf(T.map(t => t.f));
}
/* three clocks, where the tones are made of three: found from the strongest, and every one of them on them; places: { K, T, at }, the tones by
   strength and where each stands */
const LOOKS = 3e7;
function clocks3(T, places) {
  if (T.length > 1.5e5) return null;
  T = T.slice().sort((a, b) => size(b) - size(a));
  let K = madeOf(T.slice(0, 60).map(t => t.f), 3, JOINT_NMAX);
  const left = { n: LOOKS }, at = [];
  for (let i = 0; K && i < T.length; i++) {
    const q = placeOn(K, T[i].f, JOINT_NMAX, left);
    if (q) { at.push([q[0], q[1] || 0, q[2] || 0]); continue; }
    // (one the strongest do not make, a quick drive's behind a slow photodiode: its clock is one of the three)
    if (left.n < 0 || K.length === 3) return null;
    K = madeOf([...K, T[i].f], 3, JOINT_NMAX); i = -1; at.length = 0;
  }
  return !K ? null : places ? { K, at, T } : K;
}
const nextPow2 = n => { let M = 1; while (M < n) M <<= 1; return M; };
/* the waveform over the clocks' cycles, A moments of the first (running fastest) by B of the second, from [[n, m, re, im], …] */
export function clockGrid(L, A, B) {
  const re = new Float64Array(A * B), im = new Float64Array(A * B), used = new Uint8Array(B);
  for (const [n, m, x, y] of L) { const b = ((m % B) + B) % B, i = b * A + (((n % A) + A) % A); re[i] += x; im[i] -= y; used[b] = 1; }
  for (let b = 0; b < B; b++) if (used[b]) elecFft(re.subarray(b * A, (b + 1) * A), im.subarray(b * A, (b + 1) * A));
  if (B > 1) {
    const u = new Float64Array(B), v = new Float64Array(B);
    for (let a = 0; a < A; a++) {
      for (let b = 0; b < B; b++) { u[b] = re[b * A + a]; v[b] = im[b * A + a]; }
      elecFft(u, v);
      for (let b = 0; b < B; b++) re[b * A + a] = u[b];
    }
  }
  return re;
}
const FINE = 8;                              // moments to the quickest tone's cycle, at the least
const onClocks = (T, K) => T.map(t => { const q = K.length > 1 ? clockAt(K, t.f) : [Math.round(t.f / K[0]), 0]; return [q[0], q[1], t.re, t.im]; });
const topOf = (L, i) => L.reduce((a, q) => Math.max(a, Math.abs(q[i])), 0);
const smoothed = (L, by) => { const c = [0, 1].map(i => cutOff(L.map(q => [Math.abs(q[i]), Math.hypot(q[2], q[3])]))); return c[0] || c[1] ? L.map(([n, m, x, y]) => { const g = by(Math.abs(n), c[0]) * by(Math.abs(m), c[1]); return [n, m, g * x, g * y]; }) : L; };
/* the least (sg -1) or most (sg 1) of the waveform about its level: the grid's highest places, each followed to its top */
const TOPS = 8;
function endOf(L, G, A, B, sg) {
  const at = (a, b) => sg * G[(b + B) % B * A + (a + A) % A], P = [];
  let most = -Infinity;
  for (let i = 0; i < G.length; i++) if (sg * G[i] > most) most = sg * G[i];
  const floor = most - 0.1 * Math.abs(most);         // (the grid is within a thirteenth of a top: FINE)
  for (let b = 0; b < B; b++) for (let a = 0; a < A; a++) {
    const v = at(a, b);
    if (v < floor || v < at(a - 1, b) || v < at(a + 1, b) || B > 1 && (v < at(a, b - 1) || v < at(a, b + 1))) continue;
    if (P.length === TOPS && v <= P[TOPS - 1][0]) continue;
    P.push([v, 2 * Math.PI * a / A, 2 * Math.PI * b / B]); P.sort((p, q) => q[0] - p[0]); P.length = Math.min(P.length, TOPS);
  }
  const da = 2 * Math.PI / A, db = 2 * Math.PI / B;
  for (let [v, x, y] of P) for (let k = 0; k < 20; k++) {
    let f = 0, fx = 0, fy = 0, xx = 0, xy = 0, yy = 0;
    for (const [n, m, re, im] of L) { const p = n * x + m * y, c = Math.cos(p), s = Math.sin(p), u = sg * (re * c - im * s), w = -sg * (re * s + im * c); f += u; fx += n * w; fy += m * w; xx -= n * n * u; xy -= n * m * u; yy -= m * m * u; }
    if (f > most) most = f;
    if (k && f <= v + 1e-15 * Math.abs(v)) break;
    v = f;
    // (Newton's step where it leads up, else up the slope, never past the next moment)
    const det = xx * yy - xy * xy;
    let sx, sy;
    if (B > 1 && xx < 0 && det > 0) { sx = -(yy * fx - xy * fy) / det; sy = -(xx * fy - xy * fx) / det; } else { sx = xx < 0 ? -fx / xx : Math.sign(fx) * da / 4; sy = yy < 0 ? -fy / yy : Math.sign(fy) * db / 4; }
    const r = Math.max(Math.abs(sx) / da, B > 1 ? Math.abs(sy) / db : 0, 1);
    x += sx / r; y += B > 1 ? sy / r : 0;
  }
  return sg * most;
}
/* the least and most of tones on three clocks, as over two: a grid of a moment of each, its highest places followed to their tops */
const GRID3 = 1 << 21;
function range3(T) {
  const q = clocks3(T, true);
  if (!q) return null;
  let L = q.T.map((t, i) => [...q.at[i], t.re, t.im]);
  const top = [0, 1, 2].map(k => mostIn(L, x => Math.abs(x[k]), 0));
  { const c = [0, 1, 2].map(k => cutOff(L.map(x => [Math.abs(x[k]), Math.hypot(x[3], x[4])]))); if (c.some(Boolean)) L = L.map(x => { let g = 1; for (let k = 0; k < 3; k++) g *= jackson(Math.abs(x[k]), c[k]); return [x[0], x[1], x[2], g * x[3], g * x[4]]; }); }
  let D = null;
  for (const fine of [FINE, FINE / 2, 2.02]) { const d = top.map(n => nextPow2(fine * Math.max(2, n))); if (d[0] * d[1] * d[2] <= GRID3) { D = d; break; } }
  if (!D) return null;
  const [A, B, C] = D, re = new Float64Array(A * B * C), im = new Float64Array(A * B * C), w = (n, N) => ((n % N) + N) % N;
  for (const [n, m, k, x, y] of L) { const i = (w(k, C) * B + w(m, B)) * A + w(n, A); re[i] += x; im[i] -= y; }
  for (let i = 0; i < B * C; i++) elecFft(re.subarray(i * A, (i + 1) * A), im.subarray(i * A, (i + 1) * A));
  const along = (N, step, starts) => { const u = new Float64Array(N), v = new Float64Array(N); for (const s of starts) { for (let b = 0; b < N; b++) { u[b] = re[s + b * step]; v[b] = im[s + b * step]; } elecFft(u, v); for (let b = 0; b < N; b++) { re[s + b * step] = u[b]; im[s + b * step] = v[b]; } } };
  along(B, A, (function* () { for (let c = 0; c < C; c++) for (let a = 0; a < A; a++) yield c * A * B + a; })());
  along(C, A * B, (function* () { for (let i = 0; i < A * B; i++) yield i; })());
  const end = sg => {
    const P = [], N = [A, B, C], S = [1, A, A * B], d = N.map(n => 2 * Math.PI / n);
    let most = -Infinity;
    for (let i = 0; i < re.length; i++) {
      const v = sg * re[i];
      if (v > most) most = v;
      if (P.length === TOPS && v <= P[TOPS - 1][0]) continue;
      const at = [i % A, Math.floor(i / A) % B, Math.floor(i / (A * B))];
      if (at.some((a, k) => sg * re[i + (a + 1 === N[k] ? 1 - N[k] : 1) * S[k]] > v || sg * re[i + (a ? -1 : N[k] - 1) * S[k]] > v)) continue;
      P.push([v, at.map((a, k) => a * d[k])]); P.sort((p, q) => q[0] - p[0]); P.length = Math.min(P.length, TOPS);
    }
    for (let [v, x] of P) for (let k = 0; k < 12; k++) {
      let f = 0; const g = [0, 0, 0], H = [0, 0, 0, 0, 0, 0];
      for (const [n, m, l, a, b] of L) {
        const p = n * x[0] + m * x[1] + l * x[2], c = Math.cos(p), s = Math.sin(p), u = sg * (a * c - b * s), z = -sg * (a * s + b * c);
        f += u; g[0] += n * z; g[1] += m * z; g[2] += l * z; H[0] -= n * n * u; H[1] -= m * m * u; H[2] -= l * l * u; H[3] -= n * m * u; H[4] -= n * l * u; H[5] -= m * l * u;
      }
      if (f > most) most = f;
      if (k && f <= v + 1e-9 * Math.abs(v)) break;
      v = f;
      // (Newton's step where it leads up, else each way's own, never past the next moment)
      const [a, b, c, h, e, q] = H, D2 = a * b - h * h, D3 = a * (b * c - q * q) - h * (h * c - q * e) + e * (h * q - b * e);
      let s;
      if (a < 0 && D2 > 0 && D3 < 0) s = [(b * c - q * q) * g[0] + (e * q - h * c) * g[1] + (h * q - b * e) * g[2], (e * q - h * c) * g[0] + (a * c - e * e) * g[1] + (h * e - a * q) * g[2], (h * q - b * e) * g[0] + (h * e - a * q) * g[1] + D2 * g[2]].map(t => -t / D3);
      else s = [a, b, c].map((z, i) => (z < 0 ? -g[i] / z / 3 : Math.sign(g[i]) * d[i] / 4));
      const r = Math.max(1, ...s.map((t, i) => Math.abs(t) / d[i]));
      x = x.map((t, i) => t + s[i] / r);
    }
    return sg * most;
  };
  return [end(-1), end(1), true];
}
/* the least and most of tones about nothing: [lo, hi, sure]. Over the cycle of the one frequency they are made of, or the two
   cycles of the two (which share no period, so every pair of moments comes sooner or later), or the three of three. Of more, in families that share
   one: no more than the families' ends together (sure: false, unless there is nothing to line up) */
function rangeOf(T, bound) {
  if (!T.length) return [0, 0, true];
  if (T.length === 1) { const a = size(T[0]); return [-a, a, true]; }
  const K = clocksFor(T);
  if (K && K.length) {
    let L = onClocks(T, K);
    // (several waveforms' steps together ring past what they reach, and the ends known are not always theirs)
    if (!bound || K.length > 1) L = smoothed(L, jackson);
    const A = nextPow2(FINE * Math.max(2, topOf(L, 0))), B = K.length > 1 ? nextPow2(FINE * Math.max(2, topOf(L, 1))) : 1, G = clockGrid(L, A, B);
    return [endOf(L, G, A, B, -1), endOf(L, G, A, B, 1), true];
  }
  const three = range3(T);
  if (three) return three;
  const a = sizes(T);
  if (T.length > 400) return [-a, a, false];
  const sets = [];
  for (const t of T) { const s = sets.find(q => commonF0([...q, t], HMAX)); if (s) s.push(t); else sets.push([t]); }
  if (sets.length < 2) return [-a, a, false];
  return sets.map(q => rangeOf(q, bound)).reduce((p, q) => [p[0] + q[0], p[1] + q[1], false], [0, 0, false]);
}
/* A signal's least, most and mean: { lo, hi, mean, sure }. sure: they are reached; false, where its tones are made of more than
   three frequencies that share no period, and these are what it cannot pass. Kept by the signal itself, its level, its tones
   and what is known of its ends */
const rangesKept = new Map(), KEPT = 80;
function keyed(S, tag, make) {
  const q = spanOf(S), T = S.tones, k = new Float64Array(5 + 3 * T.length);
  k[0] = S.rounded ? -1 - tag : tag; k[1] = S.dc; if (q) { k[2] = q.met ? 2 : 1; k[3] = q.lo; k[4] = q.hi; }
  T.forEach((t, i) => { k[5 + 3 * i] = t.incoh ? -t.f : t.f; k[6 + 3 * i] = t.re; k[7 + 3 * i] = t.im; });
  let h = 17; const w = new Int32Array(k.buffer);
  for (let i = 0; i < w.length; i++) h = Math.imul(h ^ w[i], 16777619) + (h >>> 13) | 0;
  const had = rangesKept.get(h);
  if (had && had.k.length === k.length && had.k.every((x, i) => Object.is(x, k[i]))) { rangesKept.delete(h); rangesKept.set(h, had); return had.v; }
  const v = make(q);
  rangesKept.set(h, { k, v });
  if (rangesKept.size > KEPT) rangesKept.delete(rangesKept.keys().next().value);
  return v;
}
export function sigRange(S) {
  return keyed(S, 0, q => {
    if (q && q.met) return { lo: q.lo, hi: q.hi, mean: S.dc, sure: true };
    const W = waveOf(S);
    if (W) { const [a, b] = W.ends(S); return { lo: q ? Math.max(a, q.lo) : a, hi: q ? Math.min(b, q.hi) : b, mean: S.dc, sure: true }; }
    // (a series cut off is drawn without its ringing, but where it is held between ends that are known)
    // (two lasers' beat has no steady phase: it lines up with everything)
    const beat = sizes(S.tones.filter(t => t.incoh)), [a, b, sure] = rangeOf(S.tones.filter(t => !t.incoh && t.f > 0 && size(t) > 0), S.rounded || !!q && isFinite(q.lo) && isFinite(q.hi));
    let lo = S.dc + a - beat, hi = S.dc + b + beat;
    if (q) { lo = Math.max(lo, q.lo); hi = Math.min(hi, q.hi); }
    return { lo, hi, mean: S.dc, sure };
  });
}
/* What tones too quick to draw fill, round the ones that are drawn: null where there are none, else at(t) → [least, most] of
   the waveform while a moment t goes by. quick(t): is a tone too quick. Where the quick ones go with the slow (a carrier
   whose size a slow signal sets) by the moment of the slow one's cycle; else the drawn part and the quick part's own ends */
export function sigEnvelope(S, quick) {
  const F = S.tones.filter(quick);
  if (!F.length) return null;
  const R = sigRange(S), W = S.tones.filter(t => !quick(t));
  if (!W.length) return () => [R.lo, R.hi];
  const part = keyed({ dc: S.dc, tones: [...W, ...F] }, W.length, () => {
    const T = [...W, ...F], K = T.some(t => t.incoh) ? null : clocksOf2(W, F);
    if (K) {
      let L = onClocks(T, K);
      if (L.every((q, i) => (i < W.length ? !q[1] : q[1]))) {
        L = smoothed(L, jackson);
        const A = nextPow2(FINE * Math.max(8, topOf(L, 0))), B = nextPow2(FINE * Math.max(8, topOf(L, 1)));
        if (A * B <= 1 << 21) {
          const G = clockGrid(L, A, B), lo = new Float64Array(A).fill(Infinity), hi = new Float64Array(A).fill(-Infinity);
          for (let i = 0; i < G.length; i++) { const a = i % A; if (G[i] < lo[a]) lo[a] = G[i]; if (G[i] > hi[a]) hi[a] = G[i]; }
          return { f: K[0], A, lo, hi };
        }
      }
    }
    const wave = waveOf(S);
    const [lo, hi] = [wave && !F.some(t => t.incoh) ? wave.part(F) : rangeOf(F.filter(t => !t.incoh), false), sizes(F.filter(t => t.incoh))].reduce((r, b) => [r[0] - b, r[1] + b]);
    return { lo, hi };
  });
  const in2 = (a, b) => [Math.max(R.lo, a), Math.min(R.hi, b)];
  if (part.f) return t => { const p = t * part.f, x = (p - Math.floor(p)) * part.A, i = Math.floor(x) % part.A, j = (i + 1) % part.A, u = x - Math.floor(x); return in2(S.dc + part.lo[i] * (1 - u) + part.lo[j] * u, S.dc + part.hi[i] * (1 - u) + part.hi[j] * u); };
  return (t, v) => in2(v + part.lo, v + part.hi);
}
/* the slow tones' own clock and the quick ones', where the quick are that carrier and what the slow does to it */
function clocksOf2(W, F) {
  if (W.length + F.length > 400) return null;
  const a = commonF0(W, JOINT_NMAX);
  if (!a) return null;
  const strong = F.slice().sort((p, q) => size(q) - size(p)).slice(0, 6), low = F.reduce((p, q) => (q.f < p.f ? q : p));
  for (const t of [...strong, low]) if (F.every(q => { const m = Math.round(q.f / t.f), n = (q.f - m * t.f) / a; return m && m <= JOINT_NMAX && Math.abs(n) <= JOINT_NMAX && Math.abs(n - Math.round(n)) * a <= 1e-8 * q.f; })) return [a, t.f];
  return null;
}
/* ---------- a waveform's frequency ----------
   As a bench scope counts it: how often it rises through the middle of its swing, having gone a tenth of the swing below since
   the last time. A weak slow tone under a stronger quick one does not make the wave slow. 0 with no tones */
export function sigFreq(S) {
  const T = S.tones.filter(t => !t.incoh && t.f > 0 && size(t) > 0);
  if (!T.length) return 0;
  if (T.length === 1) return T[0].f;
  return keyed(S, 0.5, () => {
    const R = sigRange(S), mid = (R.lo + R.hi) / 2 - S.dc, gap = 0.1 * (R.hi - R.lo), f0 = commonF0(T, HMAX), most = mostIn(T, size);
    const count = (v, wrap) => {              // the rises, as places along v
      const N = v.length, at = [];
      let armed = false;
      for (let i = 0, n = wrap ? 2 * N : N; i < n; i++) {
        const x = v[i % N] - mid;
        if (x < -gap) armed = true;
        else if (armed && x >= 0) { const p = v[(i - 1 + N) % N] - mid; if (!wrap || i >= N) at.push(i - 1 + (x > p ? p / (p - x) : 0)); armed = false; }
      }
      return at;
    };
    // (how many cycles, over how long: a gap of two or three where the wave was too small to count, a carrier's dip, is that many)
    const cycles = (at, round) => {
      const d = at.slice(1).map((x, i) => x - at[i]);
      if (round && at.length) d.push(at[0] + round - at[at.length - 1]);
      const m = d.slice().sort((a, b) => a - b)[d.length >> 1];
      return [d.reduce((a, x) => a + Math.max(1, Math.round(x / m)), 0), d.reduce((a, x) => a + x, 0)];
    };
    if (f0) {
      const L = smoothed(onClocks(T, [f0]), lanczos), A = nextPow2(FINE * Math.max(4, topOf(L, 0))), n = cycles(count(clockGrid(L, A, 1), true), A)[0];
      return n ? n * f0 : T.reduce((a, t) => (size(t) > size(a) ? t : a)).f;
    }
    // (no period: over a hundred cycles of the slowest tone that counts)
    const big = T.filter(t => size(t) > 0.02 * most), lo = leastIn(big, t => t.f), hi = mostIn(big, t => t.f), dt = 1 / (FINE * hi), N = Math.ceil(100 / lo / dt), strong = T.reduce((a, t) => (size(t) > size(a) ? t : a)).f;
    if (N * big.length > 2e7) return strong;
    const v = new Float64Array(N);
    for (const t of big) { const c = Math.cos(2 * Math.PI * t.f * dt), s = Math.sin(2 * Math.PI * t.f * dt); let x = t.re, y = t.im; for (let i = 0; i < N; i++) { v[i] += x; const z = x * c - y * s; y = x * s + y * c; x = z; } }
    const [n, long] = cycles(count(v, false));
    return n ? n / (long * dt) : strong;
  });
}
