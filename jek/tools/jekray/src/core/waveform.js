import { elecFft } from './fastdrive.js';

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
const size = t => Math.hypot(t.re, t.im), sizes = T => T.reduce((a, t) => a + size(t), 0);
/* ---------- where a waveform's ends are known ----------
   A series cut off at its 99th harmonic no longer says where a square's flat top was: it rings a tenth of its step past it.
   What made the waveform knows, so it says so (spanIs), and what only scales or shifts it carries that on (spanOn). met: the
   waveform reaches both ends; else it goes no further than them, as behind a single pole, which lags and never overshoots.
   Kept beside the signal, not in it, with its level and number of tones, so a copy changed since has none. */
const spans = new WeakMap();
export function spanIs(S, lo, hi, met = true) { spans.set(S, { lo: Math.min(lo, hi), hi: Math.max(lo, hi), met, dc: S.dc, n: S.tones.length }); return S; }
export function spanOf(S) { const q = spans.get(S); return q && q.dc === S.dc && q.n === S.tones.length ? q : null; }
export function spanOn(from, to, k = 1, add = 0, met = true) { const q = spanOf(from); return q ? spanIs(to, k * q.lo + add, k * q.hi + add, met && q.met) : to; }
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
/* the least and most of tones about nothing: [lo, hi, sure]. Over the cycle of the one frequency they are made of, or the two
   cycles of the two (which share no period, so every pair of moments comes sooner or later). Of more, in families that share
   one: no more than the families' ends together (sure: false, unless there is nothing to line up) */
function rangeOf(T, bound) {
  if (!T.length) return [0, 0, true];
  if (T.length === 1) { const a = size(T[0]); return [-a, a, true]; }
  const K = clocksFor(T);
  if (K && K.length) {
    let L = onClocks(T, K);
    if (!bound) L = smoothed(L, jackson);
    const A = nextPow2(FINE * Math.max(2, topOf(L, 0))), B = K.length > 1 ? nextPow2(FINE * Math.max(2, topOf(L, 1))) : 1, G = clockGrid(L, A, B);
    return [endOf(L, G, A, B, -1), endOf(L, G, A, B, 1), true];
  }
  const a = sizes(T);
  if (T.length > 400) return [-a, a, false];
  const sets = [];
  for (const t of T) { const s = sets.find(q => commonF0([...q, t], HMAX)); if (s) s.push(t); else sets.push([t]); }
  if (sets.length < 2) return [-a, a, false];
  return sets.map(q => rangeOf(q, bound)).reduce((p, q) => [p[0] + q[0], p[1] + q[1], false], [0, 0, false]);
}
/* A signal's least, most and mean: { lo, hi, mean, sure }. sure: they are reached; false, where its tones are made of more than
   two frequencies that share no period, and these are what it cannot pass. Kept by the signal itself, its level, its tones
   and what is known of its ends */
const rangesKept = new Map(), KEPT = 80;
function keyed(S, tag, make) {
  const q = spanOf(S), T = S.tones, k = new Float64Array(5 + 3 * T.length);
  k[0] = tag; k[1] = S.dc; if (q) { k[2] = q.met ? 2 : 1; k[3] = q.lo; k[4] = q.hi; }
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
    // (two lasers' beat has no steady phase: it lines up with everything)
    const beat = sizes(S.tones.filter(t => t.incoh)), [a, b, sure] = rangeOf(S.tones.filter(t => !t.incoh && t.f > 0 && size(t) > 0), !!q);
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
    const [lo, hi] = [rangeOf(F.filter(t => !t.incoh), false), sizes(F.filter(t => t.incoh))].reduce((r, b) => [r[0] - b, r[1] + b]);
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
