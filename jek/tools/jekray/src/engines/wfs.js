import { refIndex } from '../core/glass.js';
import { tileGrad, tileSag } from '../core/lenslets.js';
import { solveLinear } from '../../../shared/core/numeric.js';
import { zernike } from './lens-analysis.js';
import { fft } from './field2d.js';
import { fieldWasm } from './field-wasm.js';
import { arrivalField, arrivalWindow, faceArrivals, groupsOf } from './fibre-face.js';

/* ==========================================================================
   A wavefront sensor (Shack-Hartmann): a plate of lenslets on square cells in front of a sensor's pixels (parts/ccd.js, el.arr).
   Its light. The field on its front (the Gaussian beams' own, or the diffracted field, as a photodetector takes them) gets the path
   the lenslets' glass gives it (the face's true height, core/lenslets.js) and is carried on to the pixels as the plane waves it is made
   of, so a spot has the shape its square lenslet diffracts it to and neighbours' tails interfere. A ray is refracted at the lenslet it meets
   and at the plate's back. Nothing here knows where a spot should be.
   Its reading. From the counts alone, as a real one's software has them: each lenslet's spot is the centroid of the counts in
   its own cell, its slope is how far that stands from the lenslet's own middle over the distance to the pixels, and the
   wavefront is the sum of Zernike polynomials whose mean slopes over the cells fit those best.
   ========================================================================== */
const ARR_GLASS = { glass: 'Fused silica' };
export const arrIndex = nm => refIndex(ARR_GLASS, nm);
/* the lenslets' focal length, and how far the pixels are from them as the light goes (the plate's thickness over its index, and the gap), mm */
export const arrFocal = (A, nm) => A.R / (arrIndex(nm) - 1);
export const arrDistance = (A, nm) => A.t / arrIndex(nm) + A.gap;
/* the lenslets over the pixels: how many columns and rows either side of the middle one */
export const arrCells = (A, G) => ({ nu: Math.max(0, Math.floor(G.nx * G.px / 2 / A.pitch - 0.5 + 1e-9)), nv: Math.max(0, Math.floor(G.ny * G.py / 2 / A.pitch - 0.5 + 1e-9)) });
const tileOfArr = A => ({ p: A.pitch, c: 1 / A.R, k: A.k });

/* the first Zernike term left when nothing, the tilt, or the tilt and the curve are taken off */
export const WFS_OFF = { none: 2, tilt: 4, focus: 5 };
const RIM = 2;                                     // the plate's lenslets past those over the pixels: their light spreads onto the outer spots
const FAINT = 3e-5;                                // light under this of the brightest's is not followed
const LAG = 6;                                     // points of the coarse grid each fine one is read from, along each axis
// a grid transformed in place, rows then columns; only rows j0 to j1 hold anything on the way in
function wfsTurn(re, im, N, sign, j0 = 0, j1 = N) {
  const WK = fieldWasm(), one = (a, b) => { if (WK) WK.fft(a, b, sign, false); else fft(a, b, sign); };
  for (let j = j0; j < j1; j++) one(re.subarray(j * N, j * N + N), im.subarray(j * N, j * N + N));
  const B = 16, a = Array.from({ length: B }, () => new Float64Array(N)), b = Array.from({ length: B }, () => new Float64Array(N));
  for (let i = 0; i < N; i += B) {
    for (let j = 0, o = i; j < N; j++, o += N) for (let q = 0; q < B; q++) { a[q][j] = re[o + q]; b[q][j] = im[o + q]; }
    for (let q = 0; q < B; q++) one(a[q], b[q]);
    for (let j = 0, o = i; j < N; j++, o += N) for (let q = 0; q < B; q++) { re[o + q] = a[q][j]; im[o + q] = b[q][j]; }
  }
}
/* The way to the pixels on an N by N grid of step h: exp(-i d (kz - k)), kz each plane wave's own along the axis; nothing where it
   does not travel. The same either side of the middle and with its axes changed over, so an eighth of it is worked out;
   the last one is kept, for the other polarisation and the next step of a sweep */
let wayKept = null;
function wayTurns(N, lam, h, d) {
  const key = [N, lam, h, d].join();
  if (wayKept && wayKept.key === key) return wayKept;
  const m = N / 2 + 1, k = 2 * Math.PI / lam, c = new Float64Array(m * m), z = new Float64Array(m * m), f1 = Float64Array.from({ length: m }, (_, i) => (i * lam / (N * h)) ** 2);
  for (let j = 0; j < m; j++) for (let i = 0; i <= j; i++) {
    const r = f1[i] + f1[j];
    if (r >= 1) continue;
    const f = k * d * r / (1 + Math.sqrt(1 - r));
    c[j * m + i] = c[i * m + j] = Math.cos(f); z[j * m + i] = z[i * m + j] = Math.sin(f);
  }
  return (wayKept = { key, c, z });
}
/* What the lenslets' glass turns the light by at each lit sample (i0 to i1 across, j0 to j1 up): kept as the way is. on: the
   grid's own places, (iu, iv) where on them it begins */
let lensKept = null;
function lensTurns(T, kn, uOf, vOf, i0, i1, j0, j1, on, iu, iv) {
  const key = [T.p, T.c, T.k, kn, on, iu + i0, iv + j0, i1 - i0, j1 - j0].join('|');
  if (lensKept && lensKept.key === key) return lensKept;
  const w = i1 - i0, c = new Float64Array(w * (j1 - j0)), z = new Float64Array(w * (j1 - j0));
  for (let j = j0, o = 0; j < j1; j++) { const v = vOf(j); for (let i = i0; i < i1; i++, o++) { const f = kn * tileSag(T, uOf(i), v); c[o] = Math.cos(f); z[o] = Math.sin(f); } }
  return (lensKept = { key, c, z });
}
/* the beams' light on the pixels: G the pixels (ccdGrid), band(nm) the watts on each to add to. One grid over the lit part of
   the face, its samples the pixels' own middles (or finer, so that a lenslet's light is followed two lenslets to either side),
   so the light on it adds up to the light sent on; the way to the pixels taken as plane waves, each its own phase over the distance */
export function wfsField(el, G, band) {
  const A = el.arr, T = tileOfArr(A), { nu, nv } = arrCells(A, G), p = A.pitch, eU = (nu + 0.5 + RIM) * p, eV = (nv + 0.5 + RIM) * p;
  for (const g of groupsOf(faceArrivals(el))) {
    if (!g.length) continue;
    const nm = g[0].nm || g[0].b.nm, lam = nm * 1e-6, k = 2 * Math.PI / lam, n = arrIndex(nm), d = arrDistance(A, nm);
    // the narrowest beam's width, and the light on a grid of its own, a twelfth of a lenslet at most
    let w = Infinity; for (const q of g) { const Q = arrivalWindow([q], Infinity); w = Math.min(w, (Q[1] - Q[0]) / 8, (Q[3] - Q[2]) / 8); }
    const W = arrivalWindow(g, Infinity), a0 = Math.max(W[0], -eU), a1 = Math.min(W[1], eU), b0 = Math.max(W[2], -eV), b1 = Math.min(W[3], eV);
    if (!(a1 > a0) || !(b1 > b0)) continue;
    const H = Math.max(Math.min(p / 12, w / 5), Math.max(a1 - a0, b1 - b0) / 1200), cu = Math.ceil((a1 - a0) / H) + LAG + 1, cv = Math.ceil((b1 - b0) / H) + LAG + 1, o0 = a0 - (LAG / 2) * H, p0 = b0 - (LAG / 2) * H;
    const E = [0, 1, 2, 3].map(() => new Float64Array(cu * cv)), S = [0, 0];
    let top = 0, r0 = cv, r1 = -1, c0 = cu, c1 = -1;
    for (let j = 0, o = 0; j < cv; j++) for (let i = 0; i < cu; i++, o++) {
      let a = 0, b = 0, c = 0, e = 0;
      for (const q of g) { const F = arrivalField(q, o0 + i * H, p0 + j * H); a += F[0]; b += F[1]; c += F[2]; e += F[3]; }
      E[0][o] = a; E[1][o] = b; E[2][o] = c; E[3][o] = e;
      const s = a * a + b * b, t = c * c + e * e; S[0] += s; S[1] += t; if (s + t > top) top = s + t;
    }
    if (!(top > 0)) continue;
    for (let j = 0, o = 0; j < cv; j++) for (let i = 0; i < cu; i++, o++) if (E[0][o] ** 2 + E[1][o] ** 2 + E[2][o] ** 2 + E[3][o] ** 2 > FAINT * top) { r0 = Math.min(r0, j); r1 = Math.max(r1, j); c0 = Math.min(c0, i); c1 = Math.max(c1, i); }
    const u0 = Math.max(a0, o0 + (c0 - 1) * H), u1 = Math.min(a1, o0 + (c1 + 1) * H), v0 = Math.max(b0, p0 + (r0 - 1) * H), v1 = Math.min(b1, p0 + (r1 + 1) * H);
    // the fine grid: q samples to a pixel, N a side, with a lenslet and a half's room all round
    let q = Math.max(1, Math.ceil(G.px / Math.min(lam * d / (4 * p), p / 16) - 0.05)), N = 64;
    const need = () => (Math.max(u1 - u0, v1 - v0) + 3 * p) / (G.px / q);
    while (q > 1 && need() > 4096) q--;
    while (N < need() && N < 8192) N *= 2;
    const h = G.px / q, iu = Math.round((u0 + u1) / 2 / h) - N / 2, iv = Math.round((v0 + v1) / 2 / h) - N / 2;         // (sample i across is at (iu + i + 1/2 - shift) h, on the pixels' own places)
    const su = (G.nx * q % 2) / 2, sv = (G.ny * q % 2) / 2, uOf = i => (iu + i + 0.5 - su) * h, vOf = j => (iv + j + 0.5 - sv) * h;
    // (each fine sample's first coarse point and its weights, laid in a row; -1 where there is no light)
    const near = (at, x0, x1, e0) => { const I = new Int32Array(N).fill(-1), C = new Float64Array(LAG * N); let i0 = N, i1 = 0;
      for (let q1 = 0; q1 < N; q1++) { const x = at(q1); if (!(x >= x0 && x <= x1)) continue; const f = (x - e0) / H, i = Math.floor(f) - LAG / 2 + 1; for (let a = 0; a < LAG; a++) { let l = 1; for (let b = 0; b < LAG; b++) if (b !== a) l *= (f - i - b) / (a - b); C[LAG * q1 + a] = l; } I[q1] = i; i0 = Math.min(i0, q1); i1 = q1 + 1; }
      return { I, C, i0, i1 }; };
    const X = near(uOf, u0, u1, o0), Y = near(vOf, v0, v1, p0), j0 = Y.i0, j1 = Y.i1, i0 = X.i0, i1 = X.i1, B = band(nm), scale = (g[0].b.lmw || 0) * 1e-3 * h * h * (G.ax * G.ay) / (G.px * G.py);
    if (j0 >= j1 || i0 >= i1) continue;
    const M = lensTurns(T, k * (n - 1), uOf, vOf, i0, i1, j0, j1, [G.px, q, su, sv].join(), iu, iv), W1 = wayTurns(N, lam, h, d), half = N / 2;
    // which pixel each sample is on
    const PX = Int32Array.from({ length: N }, (_, i) => { const x = Math.floor((iu + i - su + G.nx * q / 2 + 1e-6) / q); return x >= 0 && x < G.nx ? x : -1; });
    for (let s = 0; s < 2; s++) {
      if (!(S[s] > 1e-12 * (S[0] + S[1]))) continue;
      const re = new Float64Array(N * N), im = new Float64Array(N * N), Er = E[2 * s], Ei = E[2 * s + 1], lr = new Float64Array(cu), li = new Float64Array(cu);
      for (let j = j0; j < j1; j++) {
        if (Y.I[j] < 0) continue;
        lr.fill(0); li.fill(0);
        for (let a = 0; a < LAG; a++) { const r = Math.min(cv - 1, Math.max(0, Y.I[j] + a)) * cu, c = Y.C[LAG * j + a]; for (let i = 0; i < cu; i++) { lr[i] += c * Er[r + i]; li[i] += c * Ei[r + i]; } }
        for (let i = i0, o = j * N + i0, m0 = (j - j0) * (i1 - i0); i < i1; i++, o++, m0++) {
          const x = X.I[i]; if (x < 0) continue;
          let a = 0, b = 0;
          for (let e = 0, l = LAG * i; e < LAG; e++, l++) { const m = Math.min(cu - 1, Math.max(0, x + e)), w1 = X.C[l]; a += w1 * lr[m]; b += w1 * li[m]; }
          const c = M.c[m0], z = M.z[m0];
          re[o] = a * c - b * z; im[o] = a * z + b * c;
        }
      }
      wfsTurn(re, im, N, -1, j0, j1);
      for (let j = 0, o = 0; j < N; j++) {
        const jj = (j <= half ? j : N - j) * (half + 1);
        for (let i = 0; i < N; i++, o++) {
          const t = jj + (i <= half ? i : N - i), c = W1.c[t], z = W1.z[t], a = re[o], b = im[o];
          re[o] = a * c - b * z; im[o] = a * z + b * c;
        }
      }
      wfsTurn(re, im, N, 1);
      const c = scale / (N * N) ** 2;
      for (let j = 0; j < N; j++) {
        const y = G.ny - 1 - Math.floor((iv + j - sv + G.ny * q / 2 + 1e-6) / q);
        if (y < 0 || y >= G.ny) continue;
        for (let i = 0, o = j * N; i < N; i++, o++) if (PX[i] >= 0) B[y * G.nx + PX[i]] += c * (re[o] * re[o] + im[o] * im[o]);
      }
    }
  }
}
/* where a ray at (u, v) on the front, along (du, dv) a unit vector's parts across and up, lands on the pixels: null where it does not */
export function wfsRay(A, u, v, du, dv, nm) {
  const T = tileOfArr(A), n = arrIndex(nm);
  let w = Math.sqrt(Math.max(0, 1 - du * du - dv * dv)), t = 0;
  if (!(w > 0)) return null;
  for (let i = 0; i < 30; i++) { const s = tileSag(T, u + t * du, v + t * dv) / w; if (Math.abs(s - t) < 1e-13) break; t = s; }
  u += t * du; v += t * dv;
  const [gu, gv] = tileGrad(T, u, v), l = Math.hypot(1, gu, gv), N = [-gu / l, -gv / l, 1 / l], c = du * N[0] + dv * N[1] + w * N[2], e = 1 / n, m = Math.sqrt(1 - e * e * (1 - c * c)) - e * c;
  du = e * du + m * N[0]; dv = e * dv + m * N[1]; const z = e * w + m * N[2], a = (A.t - tileSag(T, u, v)) / z;
  u += a * du; v += a * dv; du *= n; dv *= n; w = 1 - du * du - dv * dv;
  return w > 0 ? [u + A.gap * du / Math.sqrt(w), v + A.gap * dv / Math.sqrt(w)] : null;
}

/* What the counts say. C: the exposure (engines/ccd.js), G its pixels. Each lenslet's spot from its own cell's counts, above
   the offset and the cut (a share of the brightest pixel in the cell, which leaves out its neighbours' tails and the noise).
   { spots: [{ i, j, u, v, du, dv, share }], d, fit }, places and shifts in mm */
export function wfsSpots(el, C, G, nm) {
  const A = el.arr, { nu, nv } = arrCells(A, G), p = A.pitch, spots = [], off = C.S.offset, floor = 3 * Math.sqrt(C.S.read * C.S.read + C.S.dark * C.S.exposure) / C.gain;
  let most = 0;
  const col = u => Math.max(0, Math.min(G.nx, Math.round(u / G.px + G.nx / 2))), row = v => Math.max(0, Math.min(G.ny, Math.round(G.ny / 2 - v / G.py)));
  for (let j = nv; j >= -nv; j--) for (let i = -nu; i <= nu; i++) {
    const a = col((i - 0.5) * p), b = col((i + 0.5) * p), c = row((j + 0.5) * p), e = row((j - 0.5) * p);
    let top = 0, s = 0, su = 0, sv = 0, all = 0;
    for (let y = c; y < e; y++) for (let x = a; x < b; x++) { const q = C.counts[y * G.nx + x] - off; if (q > top) top = q; }
    if (!(top > (el.noise ? floor : 0))) continue;
    const cut = Math.max(el.noise ? floor : 0, A.cut / 100 * top);
    for (let y = c; y < e; y++) for (let x = a; x < b; x++) { const q = C.counts[y * G.nx + x] - off; if (q <= 0) continue; if (q > floor || !el.noise) all += q; const r = q - cut; if (r > 0) { s += r; su += r * G.u(x); sv += r * G.v(y); } }
    if (!(s > 0)) continue;
    most = Math.max(most, all);
    spots.push({ i, j, u: su / s, v: sv / s, du: su / s - i * p, dv: sv / s - j * p, light: all });
  }
  const lit = spots.filter(s => s.light >= A.least / 100 * most);
  for (const s of lit) s.share = s.light / most;
  return { spots: lit, d: arrDistance(A, nm), p };
}
/* the wavefront's height at a place on the face, from the Zernike term from on (WFS_OFF), by what its fit found */
export const wfsHeight = F => (u, v, from = 2) => { const x = (u - F.cu) / F.a, y = (v - F.cv) / F.a; let w = 0; for (let q = from - 2; q < F.coef.length; q++) w += F.coef[q] * zernike(q + 2, Math.hypot(x, y), Math.atan2(y, x)); return w; };
/* The wavefront those slopes belong to: its height ahead of flat along the light's way, mm, so light runs down its slope.
   A sum of n Zernike polynomials (Fringe order, from the tilts on) over the circle round the spots (or the pupil set,
   about the sensor's middle), each one's mean slope over a lenslet's cell being its rise from side to side; least squares.
   Spots in one row only (a fan of rays in the bench's plane) say nothing of up and down: a tilt and a curve along it, no more */
export function wfsFit(el, R) {
  const { spots, d, p } = R, A = el.arr, m = spots.length;
  if (m < 2) return null;
  const rows = new Set(spots.map(s => s.j)), cols = new Set(spots.map(s => s.i));
  if (rows.size < 3 || cols.size < 3) {
    if (cols.size < 2) return null;
    let s0 = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (const s of spots) { const x = s.i * p, y = -s.du / d; s0++; sx += x; sy += y; sxx += x * x; sxy += x * y; }
    const c = (s0 * sxy - sx * sy) / (s0 * sxx - sx * sx);
    return { line: true, tiltU: -sy / s0, tiltV: null, curv: c };
  }
  const set = A.pupil > 0, light = s => Math.max(0, s.share - A.least / 100), all = spots.reduce((a, s) => a + light(s), 0);
  // (the pupil's middle is the light's own, each spot counting by its light above the faintest kept: a spot at that edge that
  // comes or goes with the noise then moves nothing. One counted as much as the rest moved the middle, and a curve read as a tilt)
  const mid = k => (set ? 0 : spots.reduce((a, s) => a + (all > 0 ? light(s) / all : 1 / m) * s[k] * p, 0)), cu = mid('i'), cv = mid('j');
  const a = set ? A.pupil / 2 : Math.max(...spots.map(s => Math.hypot(s.i * p - cu, s.j * p - cv))) + p / 2;
  const on = set ? spots.filter(s => Math.hypot(s.i * p, s.j * p) <= a) : spots, n = Math.min(A.terms, on.length - 1, 15);
  if (n < 2) return null;
  const Z = (j, x, y) => zernike(j, Math.hypot(x, y), Math.atan2(y, x)), wt = [5 / 18, 8 / 18, 5 / 18];
  // (three points up each side, Gauss's)
  const gs = [-1, 0, 1].map(q => q * Math.sqrt(0.15) * p / a);
  const N = Array.from({ length: n }, () => new Array(n).fill(0)), B = new Array(n).fill(0), J = on.map(s => {
    const x = (s.i * p - cu) / a, y = (s.j * p - cv) / a, h = p / a / 2, gu = [], gv = [];
    for (let q = 0; q < n; q++) { let r = 0, t = 0; for (let e = 0; e < 3; e++) { r += wt[e] * (Z(q + 2, x + h, y + gs[e]) - Z(q + 2, x - h, y + gs[e])); t += wt[e] * (Z(q + 2, x + gs[e], y + h) - Z(q + 2, x + gs[e], y - h)); } gu.push(r / p); gv.push(t / p); }
    return { s, gu, gv };
  });
  for (const { s, gu, gv } of J) for (let q = 0; q < n; q++) { B[q] += -gu[q] * s.du / d - gv[q] * s.dv / d; for (let e = 0; e < n; e++) N[q][e] += gu[q] * gu[e] + gv[q] * gv[e]; }
  const c = solveLinear(N, B);
  if (!c || c.some(v => !isFinite(v))) return null;
  // what the polynomials leave of the slopes, rms, rad
  let res = 0; for (const { s, gu, gv } of J) { let x = s.du / d, y = s.dv / d; for (let q = 0; q < n; q++) { x += gu[q] * c[q]; y += gv[q] * c[q]; } res += x * x + y * y; }
  const height = wfsHeight({ cu, cv, a, coef: c });
  // rms and peak to valley over the pupil, what the panel takes off (its tilt, or its tilt and curve) taken off
  const from0 = WFS_OFF[A.off] || 4;
  let s1 = 0, s2 = 0, lo = Infinity, hi = -Infinity, k = 0;
  for (let i = 0; i < 65; i++) for (let j = 0; j < 65; j++) { const x = (i / 32 - 1) * a, y = (j / 32 - 1) * a; if (x * x + y * y > a * a) continue; const w = height(cu + x, cv + y, from0); s1 += w; s2 += w * w; k++; lo = Math.min(lo, w); hi = Math.max(hi, w); }
  return { cu, cv, a, coef: c, tiltU: -c[0] / a, tiltV: -c[1] / a, curv: n > 2 ? 4 * c[2] / (a * a) : 0, rms: Math.sqrt(Math.max(0, s2 / k - (s1 / k) ** 2)), pv: hi - lo, left: Math.sqrt(res / (2 * on.length)), height, used: on.length };
}
/* the steepest slope it can follow: a spot at the edge of its own cell by its half width, rad */
export const wfsMost = (A, nm) => Math.max(0, A.pitch / 2 - nm * 1e-6 * arrDistance(A, nm) / A.pitch) / arrDistance(A, nm);
