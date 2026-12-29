/* ==========================================================================
   A signal's waveform at any moment
   Of a signal of several frequencies that share no period only so many tones are kept, and a hard limit's edges are the sum of
   far more. So a signal that was held at a limit carries with it how it was made (recipeIs), as numbers alone (a worker can be
   sent it): the tones it began as, and what each part on the way did to them. waveAt follows that from the start at each moment it is asked
   for, so an edge is as steep as the parts make it. A recipe is one of
     { op: 'tones', dc, f, re, im }           a level and tones
     { op: 'gain', of, k, add }               another's, k times it and add
     { op: 'held', of, lo, hi, sd }           held between two ends, averaged over its noise there (rms sd)
     { op: 'curve', of, x0, h, y }            read on a curve, y at steps of h from x0
     { op: 'sum', a, b, ga, gb } and { op: 'by', a, b, k }     two added, or multiplied
     { op: 'through', of, k, add, f, re, im } through a response: its gain k for what is too weak to be kept as a tone, and what each
                                              kept tone gets that differs from that
     { op: 'pole', of, k, B }                 through one pole at B, of gain k
   and top the quickest frequency in it, before any limit made more.
   ========================================================================== */
/* the standard normal distribution: its running sum (Abramowitz and Stegun 7.1.26) and its density */
export function stdPhi(x) {
  const z = Math.abs(x) / Math.SQRT2, t = 1 / (1 + 0.3275911 * z);
  const e = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z * z);
  return x >= 0 ? 0.5 * (1 + e) : 0.5 * (1 - e);
}
export const stdPdf = x => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
/* the mean and variance of X held between lo and hi, X Gaussian (mean m, rms s): exact */
export function clampMoments(m, s, lo, hi) {
  if (!(s > 0)) return { mean: Math.max(lo, Math.min(hi, m)), varc: 0, gain: m > lo && m < hi ? 1 : 0 };
  const al = (lo - m) / s, be = (hi - m) / s, Pa = stdPhi(al), Pb = stdPhi(be), pa = stdPdf(al), pb = stdPdf(be);
  const mean = lo * Pa + hi * (1 - Pb) + m * (Pb - Pa) + s * (pa - pb);
  const m2 = lo * lo * Pa + hi * hi * (1 - Pb) + (m * m + s * s) * (Pb - Pa) + 2 * m * s * (pa - pb) + s * s * (al * pa - be * pb);
  return { mean, varc: Math.max(0, m2 - mean * mean), gain: Pb - Pa };
}
const wideOf = (T, of) => Float64Array.from(T, of);
/* the recipe of a signal's own tones; none where one of them has no steady phase (two lasers beating). (recipeFrom in
   core/waveform.js, which knows a cut-off series, asks for it) */
export function tonesWave(S) {
  if (S.tones.some(t => t.incoh)) return null;
  return { op: 'tones', dc: S.dc, f: wideOf(S.tones, t => t.f), re: wideOf(S.tones, t => t.re), im: wideOf(S.tones, t => t.im), top: S.tones.reduce((a, t) => Math.max(a, t.f), 0) };
}
export const gainWave = (R, k, add) => R && (k === 1 && !add ? R : R.op === 'gain' ? { ...R, k: k * R.k, add: k * R.add + add } : { op: 'gain', of: R, k, add, top: R.top });
export const heldWave = (R, lo, hi, sd) => R && { op: 'held', of: R, lo, hi, sd, top: R.top };
/* on the curve P, over the values from lo to hi that it is asked for */
export function curveWave(R, P, lo, hi) {
  if (!R) return null;
  const n = 4096, h = (hi - lo) / n || 1;
  return { op: 'curve', of: R, x0: lo, h, y: Float64Array.from({ length: n + 1 }, (_, i) => P(lo + i * h)), top: R.top };
}
export const sumWave = (a, b, ga, gb) => a && b && { op: 'sum', a, b, ga, gb, top: Math.max(a.top, b.top) };
export const byWave = (a, b, k) => a && b && { op: 'by', a, b, k, top: a.top + b.top };
/* through a response H(f) = [re, im], S the signal R is of. Each tone that S has gets its own; what is left out of them is as weak as
   the weakest and as far up, and H there is taken as h + q / (1 + i f / B), which any filter comes to far from its corners (and a
   first-order one is) */
export function throughWave(R, H, S) {
  if (!R) return null;
  const T = S.tones, h0 = H(0)[0], amp = t => Math.hypot(t.re, t.im), all = T.reduce((a, t) => a + amp(t), 0);
  const weak = R.op === 'tones' ? [] : T.slice().sort((a, b) => amp(a) - amp(b)).slice(0, Math.ceil(T.length / 4));
  const { h, q, B } = R.op === 'tones' ? { h: 0, q: 0, B: 1 } : likeOnePole(weak.map(t => t.f), H, tonesIn(R) <= POLE_TONES);
  const D = T.map(t => { const [x, y] = H(t.f), u = t.f / B, d = 1 + u * u, a = x - h - q / d, b = y + q * u / d; return { f: t.f, re: a * t.re - b * t.im, im: a * t.im + b * t.re }; });
  if (R.op === 'tones') return { op: 'tones', dc: h0 * S.dc, f: wideOf(D, t => t.f), re: wideOf(D, t => t.re), im: wideOf(D, t => t.im), top: R.top };
  const add = (h0 - h - q) * S.dc, size = D.reduce((a, t) => a + amp(t), 0), some = size > 1e-6 * all * (Math.abs(h) + Math.abs(q)), on = some ? D.filter(t => amp(t) > 1e-6 * size) : [];
  const of = q ? sumWave(R, { op: 'pole', of: R, k: 1, B, top: R.top }, h, q) : R, k = q ? 1 : h;
  return some ? { op: 'through', of, k, add, f: wideOf(on, t => t.f), re: wideOf(on, t => t.re), im: wideOf(on, t => t.im), top: R.top } : gainWave(of, k, add);
}
/* the h, q and B that H is nearest to over the frequencies F, or (pole false) h alone; the pole left out where it does nothing there */
function likeOnePole(F, H, pole) {
  if (!F.length) return { h: 0, q: 0, B: 1 };
  const step = Math.max(1, Math.floor(F.length / 100)), P = F.filter((_, i) => i % step === 0).map(f => [f, ...H(f)]), n = P.length, h = P.reduce((a, p) => a + p[1], 0) / n;
  const off = (h, q, B) => P.reduce((a, [f, x, y]) => { const u = f / B, d = 1 + u * u; return a + (x - h - q / d) ** 2 + (y + q * u / d) ** 2; }, 0), bare = off(h, 0, 1);
  if (!pole || bare <= 1e-12 * n * h * h) return { h, q: 0, B: 1 };
  // (for each B the best h and q are a straight-line fit)
  const fit = lb => {
    const B = Math.exp(lb); let g = 0, gg = 0, x1 = 0, gx = 0;
    for (const [f, x, y] of P) { const u = f / B, d = 1 + u * u; g += 1 / d; gg += 1 / d; x1 += x; gx += (x - y * u) / d; }
    const D = n * gg - g * g, q = D > 1e-12 * n * gg ? (n * gx - g * x1) / D : gx / gg, h = (x1 - q * g) / n;
    return { h, q, B, off: off(h, q, B) };
  };
  const mid = Math.log(P.reduce((a, p) => a + p[0], 0) / n), G = Array.from({ length: 41 }, (_, i) => fit(mid - 10 + 0.4 * i)), i = G.reduce((b, g, k) => (g.off < G[b].off ? k : b), 0);
  let a = mid - 10 + 0.4 * (i - 1), b = a + 0.8;
  for (let k = 0; k < 50; k++) { const c = a + (b - a) * 0.382, d = a + (b - a) * 0.618; if (fit(c).off < fit(d).off) b = d; else a = c; }
  const best = [fit((a + b) / 2), G[i]].sort((x, y) => x.off - y.off)[0];
  return best.off < 0.25 * bare ? best : { h, q: 0, B: 1 };
}
/* through one pole at B of gain k: worked out through time, but where it takes nothing to speak of (H, its response, says) or there
   are many tones to go through each time, by its response */
const POLE_TONES = 24, tonesIn = R => (R.op === 'tones' ? R.f.length : R.a ? tonesIn(R.a) + tonesIn(R.b) : tonesIn(R.of) + (R.op === 'through' ? R.f.length : 0));
export function poleWave(R, k, B, H, S) {
  if (!R || R.op === 'tones') return throughWave(R, H, S);
  if (S.tones.reduce((a, t) => a + Math.hypot(t.re, t.im) * Math.min(1, t.f / B), 0) <= 1e-6 * S.tones.reduce((a, t) => a + Math.hypot(t.re, t.im), 0)) return gainWave(R, k, 0);
  return tonesIn(R) <= POLE_TONES ? { op: 'pole', of: R, k, B, top: R.top } : throughWave(R, H, S);
}
/* what comes out of one pole: y = integral of x(t - s) e^{-s / tau} ds / tau, x straight between steps of tau / fine, begun long enough
   before for where it began not to matter. For moments so far apart that nobody could see the pole between them, x later by tau */
function poleAt(R, t0, dt, N, fine) {
  const tau = 1 / (2 * Math.PI * R.B), most = Math.max(1, Math.floor(POLE_STEPS / N)), m = Math.min(most, Math.max(1, Math.ceil(dt * fine / tau))), h = dt > 0 ? dt / m : tau / fine;
  if (dt > 20 * tau || h > tau / 2) { const v = waveAt(R.of, t0 - tau, dt, N, fine); for (let i = 0; i < N; i++) v[i] *= R.k; return v; }
  // (before t0 in steps of the pole's own time, from t0 on in those of the moments asked for)
  const step = h => { const u = h / tau, a = Math.exp(-u), q = u > 1e-4 ? (1 - a) / u : 1 - u / 2 + u * u / 6; return [a, q - a, 1 - q]; };
  const W = 64 * fine, w0 = 16 * tau / W, x0 = waveAt(R.of, t0 - 16 * tau, w0, W + 1, fine), v = new Float64Array(N);
  let [a, b0, b1] = step(w0), y = x0[0];
  for (let i = 1; i <= W; i++) y = a * y + b0 * x0[i - 1] + b1 * x0[i];
  v[0] = R.k * y;
  if (N === 1) return v;
  const x = waveAt(R.of, t0, h, (N - 1) * m + 1, fine);
  [a, b0, b1] = step(h);
  for (let j = 1, i = 0; j < N; j++) { for (let s = 0; s < m; s++) { i++; y = a * y + b0 * x[i - 1] + b1 * x[i]; } v[j] = R.k * y; }
  return v;
}
const POLE_STEPS = 2e6;
/* the tones of R added to v at its moments: each turned on by the same step from one to the next */
function addTones(v, R, t0, dt) {
  const N = v.length;
  for (let j = 0; j < R.f.length; j++) {
    const w = 2 * Math.PI * R.f[j], c = Math.cos(w * dt), s = Math.sin(w * dt), p = Math.cos(w * t0), q = Math.sin(w * t0);
    let x = R.re[j] * p - R.im[j] * q, y = R.re[j] * q + R.im[j] * p;
    for (let i = 0; i < N; i++) { v[i] += x; const z = x * c - y * s; y = x * s + y * c; x = z; }
  }
  return v;
}
/* the waveform of the recipe R at N moments dt apart from t0; fine: the steps a pole's time is taken in */
export function waveAt(R, t0, dt, N, fine = 32) {
  if (R.op === 'pole') return poleAt(R, t0, dt, N, fine);
  if (R.op === 'tones') return addTones(new Float64Array(N).fill(R.dc), R, t0, dt);
  if (R.op === 'sum' || R.op === 'by') {
    const v = waveAt(R.a, t0, dt, N, fine), u = waveAt(R.b, t0, dt, N, fine), sum = R.op === 'sum';
    for (let i = 0; i < N; i++) v[i] = sum ? R.ga * v[i] + R.gb * u[i] : R.k * v[i] * u[i];
    return v;
  }
  const v = waveAt(R.of, t0, dt, N, fine);
  if (R.op === 'held') {
    const { lo, hi, sd } = R;
    for (let i = 0; i < N; i++) v[i] = sd > 0 && (Math.abs(v[i] - lo) < 8 * sd || Math.abs(v[i] - hi) < 8 * sd) ? clampMoments(v[i], sd, lo, hi).mean : Math.max(lo, Math.min(hi, v[i]));
  } else if (R.op === 'curve') {
    const n = R.y.length - 1;
    for (let i = 0; i < N; i++) { const u = Math.max(0, Math.min(n, (v[i] - R.x0) / R.h)), m = Math.min(n - 1, Math.floor(u)); v[i] = R.y[m] + (u - m) * (R.y[m + 1] - R.y[m]); }
  } else {
    for (let i = 0; i < N; i++) v[i] = R.k * v[i] + R.add;
    if (R.op === 'through') addTones(v, R, t0, dt);
  }
  return v;
}
