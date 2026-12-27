/* ---------- a drive too quick to follow level by level ----------
   A part whose drive moves while light crosses the bench writes that drive on the light: what it does to the field,
   t(v), goes round with the drive, and a field multiplied by t(v(t)) is the light at its own frequency and at every
   combination of the drive's. Those sidebands are t(v(t))'s Fourier series, so they come from the part's own law
   and nothing else (engines/elec.js says when a drive is taken so, fastPlan).
   A quick drive F: { K: its one or two frequencies (Hz), M: the moments of each one's cycle, v: its volts about its level
   there (the first frequency's moments running fastest) }. It is plain data: a level sent to a worker carries it. */
export const SB_MAX = 64;                     // the most sidebands a part writes, the strongest
const SB_FAINT = 1e-16;                       // a share of the power below which one is the arithmetic's own noise
export const mHz = f => Math.round(f * 1e3) / 1e3;       // offsets to a millihertz, so light back at one offset by two ways is at one offset

export function elecFft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const p = i + k, q = p + len / 2, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr;
        re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
/* the Fourier series of moments re + i im over F's cycles, in place, each divided by their number */
function overF(F, re, im) {
  const M = F.M, two = F.K.length > 1, a = new Float64Array(M), b = new Float64Array(M);
  for (let r = 0; r < re.length; r += M) { const x = re.subarray(r, r + M), y = im.subarray(r, r + M); elecFft(x, y); }
  if (two) for (let c = 0; c < M; c++) {
    for (let r = 0; r < M; r++) { a[r] = re[r * M + c]; b[r] = im[r * M + c]; }
    elecFft(a, b);
    for (let r = 0; r < M; r++) { re[r * M + c] = a[r]; im[r * M + c] = b[r]; }
  }
  for (let i = 0; i < re.length; i++) { re[i] /= re.length; im[i] /= re.length; }
}
/* the frequency of the series' term i */
const termHz = (F, i) => { const M = F.M, w = k => (k < M / 2 ? k : k - M), n = w(i % M), m = w(Math.floor(i / M)); return n * F.K[0] + (F.K.length > 1 ? m * F.K[1] : 0); };
/* what a law t(volts about the level, i) -> [re, im] writes on the light: [[offset Hz, [re, im]]] */
export function combOf(F, law) {
  const N = F.v.length, re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) { const c = law(F.v[i], i); re[i] = c[0]; im[i] = c[1]; }
  overF(F, re, im);
  let tot = 0;
  for (let i = 0; i < N; i++) tot += re[i] * re[i] + im[i] * im[i];
  const out = [];
  for (let i = 0; i < N; i++) if (re[i] * re[i] + im[i] * im[i] > SB_FAINT * tot) out.push([mHz(termHz(F, i)), [re[i], im[i]]]);
  return mergeComb(out);
}
function mergeComb(L) {
  const at = new Map();
  for (const [f, c] of L) { const q = at.get(f); if (q) { q[0] += c[0]; q[1] += c[1]; } else at.set(f, c.slice()); }
  return [...at];
}
/* one after another on the light: every pair of their sidebands */
export const combTimes = (A, B) => mergeComb(A.flatMap(([f, a]) => B.map(([g, b]) => [mHz(f + g), [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]])));
/* the SB_MAX strongest, strongest first; lost: the share of the power in the rest */
export function strongest(L) {
  const p = c => c[0] * c[0] + c[1] * c[1], all = L.slice().sort((a, b) => p(b[1]) - p(a[1])), tot = all.reduce((a, q) => a + p(q[1]), 0);
  const kept = all.filter(q => p(q[1]) > SB_FAINT * tot).slice(0, SB_MAX);
  kept.lost = tot > 0 ? Math.max(0, 1 - kept.reduce((a, q) => a + p(q[1]), 0) / tot) : 0;
  return kept;
}
/* the running integral of the drive over time (volt seconds, of no mean), moment by moment: what a frequency's drive turns
   the light's phase by */
export function driveIntegral(F) {
  const N = F.v.length, re = Float64Array.from(F.v), im = new Float64Array(N);
  overF(F, re, im);
  for (let i = 0; i < N; i++) {
    const w = 2 * Math.PI * termHz(F, i), a = re[i], b = im[i];
    if (Math.abs(w) < 1e-9 || i % F.M === F.M / 2 || Math.floor(i / F.M) === F.M / 2) { re[i] = im[i] = 0; } else { re[i] = b / w; im[i] = -a / w; }
  }
  // (back to moments: the series of the conjugate, conjugated)
  for (let i = 0; i < N; i++) im[i] = -im[i];
  overF(F, re, im);
  return re.map(x => x * N);
}
export const driveMean = (F, law) => { let a = 0; for (const v of F.v) a += law(v); return a / F.v.length; };
/* A part's sidebands kept with its drive, by what else they hang on (a trace asks for them at every ray); the largest share
   any of them left out, for whoever says so */
const combs = new WeakMap();
export function combKept(F, key, make) {
  let K = combs.get(F);
  if (!K) combs.set(F, K = { by: new Map(), lost: 0 });
  if (!K.by.has(key)) { if (K.by.size > 600) K.by.clear(); const L = make(); K.by.set(key, L); K.lost = Math.max(K.lost, L.lost || 0); }
  return K.by.get(key);
}
/* a part that writes more than its comb (a chip light goes round in) says itself what is left out */
export const combLose = (F, share) => { const K = combs.get(F); if (K) K.lost = Math.max(K.lost, share); };
export const combLost = F => (combs.get(F) ? combs.get(F).lost : 0);
