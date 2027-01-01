import { beatMm, meanTurn, shownBeams, turnAt } from './travel.js';
import { BEAM_Z, mkCanvas } from '../core/constants.js';
import { clamp } from '../../../shared/core/limits.js';
import { accN } from '../state/accuracy.js';
import { splitRoot } from '../core/coherence.js';
import { C_MM } from '../core/modulators.js';
import { deg } from '../core/maths.js';
import { project } from '../state/project.js';
import { allSources, beamOn, fieldDec, lightOf } from '../state/elements.js';
import { sourceMw } from './trace.js';
import { interpL, popInside, popRadii, popStats, qdht } from './field.js';
import { field2Between, field2I, field2Propagate, field2Slope, fieldComps, popStats2 } from './field2d.js';
import { POP_ROWS, POP_SLICES, popGroupAhead, popGroupCut, popJ, popKeyOf, popRun, segW } from './beam-tree.js';
import { closeupAt, closeupImage, closeupPrep } from './closeup.js';
import { trapLegPart } from './diffraction.js';

/* ---------- The diffracted field in 3D ----------
   Each segment's field as a volume for the 3D view: cuts across the beam along it, close
   together near a waist (evenly in asinh of the distance from it over the Rayleigh range) and
   no further apart than 10 mm, or a twelfth of the segment (20 mm for a 2D field). A round beam's cut is its radial profile; a
   2D one's a square map across it (in the bench plane, then up out of it). In W/mm², from the
   field's irradiance per unit power and its laser's power. Each cut reaches out to where the
   light has fallen 60 dB below its peak there (50 dB for a map), a profile sampled on a square
   root of the radius so a focus's core keeps its detail, a map's points packed towards the
   axis as each cut asks (volFit). Beams add as intensities here; the screens and the close-up add those of one launch
   as fields. */
const VOL_M = 96, VOL_M2 = 41, VOL_CUTS = 40, VOL_CUTS2 = 24, VOL_BEATS = 128;
const SLIT_MAX = 512;          // the most samples a side a cut behind a slit is put on
/* a 2D field on a coarser grid for the 3D view's maps, which are 41 samples across (one on the axis): every k-th
   sample, k a power of two leaving at least 64, so long as the field's phase (its pilot taken off)
   turns less than 0.8 rad between the new samples; a field with finer detail keeps its grid */
function volDecimate(F) {
  const N = F.N, g = Math.max(field2Slope(F, 'x') * F.ax.d, field2Slope(F, 'y') * F.ay.d);
  let k = 1;
  while (N / (2 * k) >= 64 && g * 2 * k <= 0.8) k *= 2;
  if (k === 1) return F;
  const n = N / k, out = Object.assign({}, F, { N: n, ax: Object.assign({}, F.ax, { d: F.ax.d * k }), ay: Object.assign({}, F.ay, { d: F.ay.d * k }) });
  for (const [kr, ki] of fieldComps(F)) {
    const R = new Float64Array(n * n), I = new Float64Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * k * N + i * k; R[j * n + i] = F[kr][o]; I[j * n + i] = F[ki][o]; }
    out[kr] = R; out[ki] = I;
  }
  return out;
}
function volLegBase(leg) { const p = Object.getPrototypeOf(leg); return p && Object.prototype.hasOwnProperty.call(p, 'cutC') ? p : leg; }
/* A segment's field at a point (px across in the bench plane, py up out of it) of one exact cut
   G of it, its leg's field at that distance, as [p re, p im, s re, s im]: a 2D map interpolated, a
   round field read between its radial samples, each with its reference sphere and the launch's
   polarisation. (Cuts a fiftieth of a Rayleigh range apart, interpolated between, would miss the
   near field of a beam clipped by a rim, which ripples along the beam on a far finer scale.) */
const volRadii = new WeakMap();
const volRadiiOf = G => { let x = volRadii.get(G); if (!x) { x = popRadii(qdht(G.re.length), G.R); volRadii.set(G, x); } return x; };
function volCutAt(L, G, px, py, J) {
  const k = L.k;
  let s, p;
  if (L.two) {
    const refX = popInside(G.ax.z, G.ax.zR) ? 0 : -k / (2 * G.ax.z), refY = popInside(G.ay.z, G.ay.zR) ? 0 : -k / (2 * G.ay.z);
    const ph = refX * px * px + refY * py * py, c = Math.cos(ph), sn = Math.sin(ph), rot = v => [v[0] * c - v[1] * sn, v[0] * sn + v[1] * c];
    const a = interpL(G, px, py);
    if (G.re2) { s = rot(a); const q = interpL(G, px, py, G.re2, G.im2); p = rot([(L.par ? -1 : 1) * q[0], (L.par ? -1 : 1) * q[1]]); }
    else { const v = rot(a); s = [v[0] * J[0] - v[1] * J[1], v[0] * J[1] + v[1] * J[0]]; p = [v[0] * J[2] - v[1] * J[3], v[0] * J[3] + v[1] * J[2]]; }
  } else {
    const x = volRadiiOf(G), n = x.length, r = Math.hypot(px, py);
    let vr = 0, vi = 0;
    if (r <= x[0]) { vr = G.re[0]; vi = G.im[0]; }
    else if (r < x[n - 1]) {
      let lo = 0, hi = n - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (x[m] <= r) lo = m; else hi = m; }
      const f = (r - x[lo]) / (x[hi] - x[lo]);
      vr = G.re[lo] + (G.re[hi] - G.re[lo]) * f; vi = G.im[lo] + (G.im[hi] - G.im[lo]) * f;
    }
    const bph = (G.sphere ? -k / (2 * G.z) : 0) * r * r, cb = Math.cos(bph), sb = Math.sin(bph), v0 = vr * cb - vi * sb, v1 = vr * sb + vi * cb;
    s = [v0 * J[0] - v1 * J[1], v0 * J[1] + v1 * J[0]]; p = [v0 * J[2] - v1 * J[3], v0 * J[3] + v1 * J[2]];
  }
  return [p[0], p[1], s[0], s[1]];
}
/* the share of its laser's power a segment's field is per unit of, in W (its line's, of a laser of several): a round field
   has unit power, or what a cavity builds it up to, and the segment's Jones vector carries its launch's share and every
   reflection, transmission and loss on its way, so a 5 % leak through a mirror is 5 % here too; a 2D field holds all of
   that itself (segW) */
const volPw = sg => Math.max(0, (sg.b && sg.b.lmw !== undefined ? sg.b.lmw : sourceMw(splitRoot(sg.src))) || 0) * 1e-3 * (sg.b && sg.b.J ? segW(sg) : (sg.root || 1));
/* Beams of one launch that run the same way through the same space interfere, and fringes
   across them are on a scale the 3D view can show: each such segment's mates, the others of its
   launch on the bench plane running within 6 degrees of it, side by side within a few beam
   widths, over a stretch of its length. (Beams crossing at an angle or running opposite ways
   make fringes far finer than the view; they add as intensities.) */
/* a segment's power as it starts: its launch's share of its laser times the power its field carries */
const volSegPower = sg => {
  if (sg._pw === undefined) { let f = 1; try { f = (sg.eng === '2d' ? popStats2(sg.F0) : popStats(sg.F0)).power; } catch (err) { /* unknown: as launched */ } sg._pw = volPw(sg) * (f > 0 ? f : 0); }
  return sg._pw;
};
export function volPartners(segs, tab) {
  const flat = sg => { const b = sg.b; return b && (!tab || b.bench === tab) && b.len > 0 && !(b.len3 > 0 && Math.abs(b.len3 - b.len) > 1e-9) && !(b.d3 && Math.abs(b.d3[2]) > 1e-9); };
  const byL = new Map();
  for (const sg of segs) if (flat(sg)) { if (!byL.has(sg.coh)) byL.set(sg.coh, []); byL.get(sg.coh).push(sg); }
  const out = new Map(), wAt = (sg, t) => { try { return volLegBase(sg.leg).cutC(clamp(t, 0, sg.b.len)).w || 0; } catch (err) { return 0; } };
  for (const L of byL.values()) for (const a of L) for (const c of L) {
    if (a === c) continue;
    const A = a.b, C = c.b;
    if (A.dx * C.dx + A.dy * C.dy < Math.cos(6 * deg) || Math.abs((A.z0 ?? BEAM_Z) - (C.z0 ?? BEAM_Z)) > 1e-6) continue;
    // a ghost of a ten-thousandth the power makes fringes of 2% at most: not worth a map, whose
    // coarse grid (as wide as the wider beam) would blur a tight focus of the stronger one
    const wa = volSegPower(a), wc = volSegPower(c);
    // (the sidebands of one light on one line are that light, however weak: they beat with the rest by their amplitude)
    if (Math.min(wa, wc) < 1e-4 * Math.max(wa, wc) && !((A.fo || C.fo) && (A.fo || 0) !== (C.fo || 0) && volOneLine(A, C))) continue;
    // where c runs alongside a: its ends on a's axis
    const t0 = (C.x0 - A.x0) * A.dx + (C.y0 - A.y0) * A.dy, t1 = t0 + C.len * (C.dx * A.dx + C.dy * A.dy), lo = Math.max(0, Math.min(t0, t1)), hi = Math.min(A.len, Math.max(t0, t1));
    if (!(hi > lo)) continue;
    const tm = 0.5 * (lo + hi), xm = (C.x0 + C.dx * (tm - t0) - (A.x0 + A.dx * tm)) * -A.dy + (C.y0 + C.dy * (tm - t0) - (A.y0 + A.dy * tm)) * A.dx;
    if (Math.abs(xm) > 3 * (wAt(a, tm) + wAt(c, tm - t0)) + 1e-9) continue;
    if (!out.has(a)) out.set(a, []);
    out.get(a).push(c);
  }
  return out;
}
/* How a segment is mapped with its mates (volPartners): { cohs, coh, beat: how far apart the beats along it stand, mm (0: none),
   one: the segments whose light is one field at several offsets, a round profile whose power runs in beats; told: another
   segment on the same line, of the same mates, has the map of them all } */
const volOneLine = (a, c) => Math.abs(a.x0 - c.x0) + Math.abs(a.y0 - c.y0) + Math.abs(a.len - c.len) < 1e-6 && Math.abs(a.dx - c.dx) + Math.abs(a.dy - c.dy) < 1e-9;
function volOneField(p, q) {
  const F = p.F0, G = q.F0;
  if (p.eng === '2d' || q.eng === '2d' || !F || !G || !F.re || !G.re || F.re.length !== G.re.length || Math.abs(F.R / G.R - 1) > 1e-6) return false;
  let t = 0, d = 0;
  for (let i = 0; i < F.re.length; i++) { t += F.re[i] ** 2 + F.im[i] ** 2; d += (F.re[i] - G.re[i]) ** 2 + (F.im[i] - G.im[i]) ** 2; }
  return d < 1e-6 * t;
}
function volWith(sg, mates) {
  const cohs = mates.get(sg) || [], all = [sg, ...cohs];
  if (!cohs.length) return { cohs, coh: false, beat: 0, one: null, told: false };
  const line = cohs.every(m => volOneLine(sg.b, m.b) && (mates.get(m) || []).length === cohs.length && mates.get(m).every(q => all.includes(q)));
  const beat = beatMm(all.map(m => m.b)), one = line && beat && cohs.every(m => volOneField(sg, m)) ? all : null;
  return { cohs, coh: !one, beat, one, told: line && cohs.some(m => m.i < sg.i) };
}
/* the power (W) of such a field at each cut, over the length it stands for */
function beatPower(all, ts) {
  const A = all.map(({ b }, k) => { const J = popJ(b), n = Math.hypot(...J) || 1, a = Math.sqrt(volPw(all[k])) / n; return { b, J: J.map(v => v * a) }; }), b0 = A[0].b, per = (b0.ng || b0.n) / C_MM;
  return Float64Array.from(ts, (t, j) => {
    const h = 0.5 * ((ts[j + 1] ?? t) - (ts[j - 1] ?? t)); let p = 0;
    for (const x of A) for (const y of A) {
      const a = turnAt(y.b, t) - turnAt(x.b, t), P = x.J, Q = y.J, re = P[0] * Q[0] + P[1] * Q[1] + P[2] * Q[2] + P[3] * Q[3], im = P[0] * Q[1] - P[1] * Q[0] + P[2] * Q[3] - P[3] * Q[2];
      p += meanTurn(((y.b.turns || 0) - (x.b.turns || 0)) * h * per) * (re * Math.cos(a) - im * Math.sin(a));
    }
    return Math.max(0, p);
  });
}
/* the board as the light meets it: the board cut to the box the beams span (each to 2 m, as volCuts cuts them). A volume
   is kept under it, so a part moved where no light goes, which only makes the board bigger, leaves every volume worked
   out for a sweep as it was (cutting a beam to the board is cutting it to this box, which holds all of it) */
export function volLightBox(bb, beams, srcs) {
  if (!bb) return bb;
  const ids = new Set(srcs.map(e => e.id));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of beams || []) {
    if (!ids.has(b.src)) continue;
    const L3 = b.len3 || b.len;
    if (!(L3 > 0)) continue;
    const d = b.d3 || [b.dx, b.dy, b.uz || 0], dl = Math.hypot(d[0], d[1], d[2]) || 1, t = Math.min(L3, 2000);
    for (const [x, y] of [[b.x0, b.y0], [b.x0 + d[0] / dl * t, b.y0 + d[1] / dl * t]]) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (!(x1 >= x0 && y1 >= y0)) return bb;
  return [Math.max(bb[0], Math.floor(x0) - 1), Math.max(bb[1], Math.floor(y0) - 1), Math.min(bb[2], Math.ceil(x1) + 1), Math.min(bb[3], Math.ceil(y1) + 1)];
}
/* Where a map's points stand across a cut that reaches out to R: evenly (k = 0), or packed towards the axis as
   sinh(k s) / sinh(k) runs, s from -1 to 1, so a focus a thousandth of the reach across has points in it while the stray
   light round it keeps its own */
const VOL_PACKS = [0, 2, 4, 6, 8, 10, 12], VOL_PACKS2 = [...VOL_PACKS, 1, 3, 5, 7, 9, 11];
const volAxis = (M, R, k) => Float64Array.from({ length: M }, (_, i) => { const s = 2 * i / (M - 1) - 1; return R * (k > 0 ? Math.sinh(k * s) / Math.sinh(k) : s); });
// how far apart they stand at the axis (a spot no wider than that cannot be held: P² / π Q is the square of a round beam's radius)
const volNear = (M, R, k) => 2 * R / (M - 1) * (k > 0 ? k / Math.sinh(k) : 1);
/* the length each point stands for, the map read by straight lines between its points */
const volLens = x => x.map((_, i) => 0.5 * (x[Math.min(x.length - 1, i + 1)] - x[Math.max(0, i - 1)]));
/* How well a square grid of points (n a side; X, their places; or N samples d apart, those within reach of the map alone)
   holds the light: its power, and the integral of its irradiance squared, which falls short where the points straddle a
   spot and runs over where one stands on it. Both of the surface that straight lines between the points draw */
function volHeld(I, n, hx, hy, [i0, i1] = [0, n - 1], [j0, j1] = [0, n - 1]) {
  let p = 0, q = 0;
  for (let j = j0; j < j1; j++) {
    let a = I[j * n + i0], c = I[j * n + n + i0], pr = 0, qr = 0;
    for (let i = i0; i < i1; i++) {
      const b = I[j * n + i + 1], d = I[j * n + n + i + 1], s = a + b + c + d;
      if (s > 0) { pr += hx[i] * s; qr += hx[i] * (s * s + 3 * (a * a + b * b + c * c + d * d) + 2 * (a * b + c * d + a * c + b * d)); }
      a = b; c = d;
    }
    p += hy[j] * pr / 4; q += hy[j] * qr / 36;
  }
  return [p, q];
}
const volMapHeld = (I, X) => { const h = new Float64Array(X.length - 1); for (let i = 0; i < h.length; i++) h[i] = X[i + 1] - X[i]; return volHeld(I, X.length, h, h); };
const volOwnHeld = (G, N, dx, dy, R, off) => {
  const in1 = (d, o) => [Math.max(0, Math.ceil((-R - o) / d + N / 2)), Math.min(N - 1, Math.floor((R - o) / d + N / 2))];
  return volHeld(G, N, new Float64Array(N).fill(dx), new Float64Array(N).fill(dy), in1(dx, off), in1(dy, 0));
};
/* a field's irradiance (N samples across, dx and dy apart, the axis on N / 2) read at a map's points by straight lines */
function volRead(G, N, dx, dy, X, off, out) {
  const M = X.length;
  for (let q = 0; q < M; q++) for (let p = 0; p < M; p++) {
    const fx = (X[p] - off) / dx + N / 2, fy = X[q] / dy + N / 2, ix = Math.floor(fx), iy = Math.floor(fy);
    let val = 0;
    if (ix >= 0 && iy >= 0 && ix < N - 1 && iy < N - 1) {
      const ax = fx - ix, ay = fy - iy, o = iy * N + ix;
      val = (G[o] * (1 - ax) + G[o + 1] * ax) * (1 - ay) + (G[o + N] * (1 - ax) + G[o + N + 1] * ax) * ay;
    }
    out[q * M + p] = val;
  }
  return out;
}
/* the same as each point's mean over the light nearest it (weighted by how far each point's straight line reaches), so
   light finer than the points is smoothed over them and the map's power is still the field's own */
function volMean(G, N, dx, dy, X, A) {
  const M = X.length, T = new Float64Array(M * N), out = new Float64Array(M * M);
  // the stretches between neighbouring points and samples, where both run straight (three points of Simpson's rule are
  // exact there): each gives a point m and the next a share of the samples i and the next, four numbers
  const weights = d => {
    const at = [], ws = [];
    let m = 0, i = Math.max(0, Math.floor(X[0] / d + N / 2)), lo = Math.max(X[0], (i - N / 2) * d);
    while (m < M - 1 && i < N - 1) {
      const xe = X[m + 1], se = (i + 1 - N / 2) * d, hi = Math.min(xe, se), h = hi - lo;
      if (h > 0) {
        const t0 = (lo - X[m]) / (xe - X[m]), t1 = (hi - X[m]) / (xe - X[m]), f0 = lo / d + N / 2 - i, f1 = hi / d + N / 2 - i;
        const tf = h * (2 * (t0 * f0 + t1 * f1) + t0 * f1 + t1 * f0) / 6, t = h * (t0 + t1) / 2, f = h * (f0 + f1) / 2;
        at.push(m, i); ws.push((h - t - f + tf) / A[m], (f - tf) / A[m], (t - tf) / A[m + 1], tf / A[m + 1]);
        lo = hi;
      }
      if (xe <= se) m++; if (se <= xe) i++;
    }
    return [Int32Array.from(at), Float64Array.from(ws)];
  };
  const [ax, wx] = weights(dx), [ay, wy] = weights(dy), nx = ax.length / 2, ny = ay.length / 2;
  for (let j = 0; j < N; j++) for (let n = 0; n < nx; n++) {
    const o = j * M + ax[2 * n], g = j * N + ax[2 * n + 1], a = G[g], b = G[g + 1];
    T[o] += wx[4 * n] * a + wx[4 * n + 1] * b; T[o + 1] += wx[4 * n + 2] * a + wx[4 * n + 3] * b;
  }
  for (let n = 0; n < ny; n++) {
    const o = ay[2 * n] * M, g = ay[2 * n + 1] * M, w0 = wy[4 * n], w1 = wy[4 * n + 1], w2 = wy[4 * n + 2], w3 = wy[4 * n + 3];
    for (let p = 0; p < M; p++) { const a = T[g + p], b = T[g + M + p]; out[o + p] += w0 * a + w1 * b; out[o + M + p] += w2 * a + w3 * b; }
  }
  return out;
}
/* A cut's irradiance on a map: at the points themselves where they hold its power to 2% and its peaks to 5%, packed no more
   than that asks; where no packing does (many spots, or fringes finer than the points), the mean about each, packed as keeps most */
function volFit(G, N, dx, dy, M, R) {
  const [P, Q] = volOwnHeld(G, N, dx, dy, R, 0), out = new Float64Array(M * M);
  for (const k of VOL_PACKS) {
    if (volNear(M, R, k) >= Math.sqrt(P * P / (Math.PI * Q))) continue;
    const X = volAxis(M, R, k), h = volMapHeld(volRead(G, N, dx, dy, X, 0, out), X);
    if (Math.abs(h[0] - P) <= 0.02 * P && Math.abs(h[1] - Q) <= 0.05 * Q) return { k, I: out };
  }
  let best = null;
  for (const k of VOL_PACKS) { const X = volAxis(M, R, k), I = volMean(G, N, dx, dy, X, volLens(X)), q = volMapHeld(I, X)[1]; if (best && q <= 1.02 * best.q) break; best = { k, I, q }; }
  return best;
}
/* How far from its axis a beam's light reaches at a cut: to where it has fallen 50 dB below its peak there */
function volReach(G, two) {
  let top = 0, ex = 0;
  if (!two) {
    const x = volRadiiOf(G), n = x.length, v = i => G.re[i] ** 2 + G.im[i] ** 2;
    for (let i = 0; i < n; i++) top = Math.max(top, v(i));
    for (let i = n - 1; i >= 0; i--) if (v(i) > 1e-5 * top) return 1.05 * x[Math.min(n - 1, i + 1)];
    return 0;
  }
  const N = G.N, dx = G.ax.d, dy = G.ay.d;
  for (let o = 0; o < N * N; o++) { const v = field2I(G, o); if (v > top) top = v; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const e = Math.max(Math.abs(i - N / 2) * dx, Math.abs(j - N / 2) * dy); if (e > ex && field2I(G, j * N + i) > 1e-5 * top) ex = e; }
  return 1.05 * ex + Math.max(dx, dy);
}
/* The packing for a map of beams that interfere, from each one's own light at its own place across the cut (spots: its
   field there and how far off its axis is): the least that holds the power and peaks of every one, or that
   holds them best, and what each one's amplitude is to be scaled by there, where a point stands on light finer than the points and
   would carry more than its power */
function volPackOf(spots, M, R) {
  const read = spots.map(({ G, two, off, main }) => {
    if (two) {
      const N = G.N, dx = G.ax.d, dy = G.ay.d, V = new Float64Array(N * N);
      for (let o = 0; o < N * N; o++) V[o] = field2I(G, o);
      const [P, Q] = volOwnHeld(V, N, dx, dy, R, off);
      return { P, Q, main, on: (X, out) => volRead(V, N, dx, dy, X, off, out) };
    }
    const x = volRadiiOf(G), nr = x.length, V = Float64Array.from({ length: nr }, (_, i) => G.re[i] ** 2 + G.im[i] ** 2); let P = 0, Q = 0;
    for (let i = 0; i < nr - 1 && x[i + 1] <= R; i++) { const a = Math.PI * (x[i + 1] ** 2 - (i ? x[i] ** 2 : 0)) / 2; P += a * (V[i] + V[i + 1]); Q += a * (V[i] ** 2 + V[i + 1] ** 2); }
    return { P, Q, main, on: (X, out) => {
      // (the points stand alike either side of the axis: a half, or a quarter, is read and the rest is its mirror)
      for (let q = 0; 2 * q < M; q++) for (let p = 0; p < M; p++) {
        if (off === 0 && 2 * p >= M) { out[q * M + p] = out[(M - 1 - q) * M + p] = out[q * M + M - 1 - p]; continue; }
        const r = Math.hypot(X[p] - off, X[q]); let lo = 0, hi = nr - 1, v = 0;
        if (r <= x[0]) v = V[0];
        else if (r < x[nr - 1]) { while (hi - lo > 1) { const m = (lo + hi) >> 1; if (x[m] <= r) lo = m; else hi = m; } v = V[lo] + (V[hi] - V[lo]) * (r - x[lo]) / (x[hi] - x[lo]); }
        out[q * M + p] = out[(M - 1 - q) * M + p] = v;
      }
      return out;
    } };
  });
  const out = new Float64Array(M * M); let best = 0, least = Infinity;
  const lit = read.filter(m => m.P > 0 && m.main), thin = lit.length ? Math.min(...lit.map(({ P, Q }) => P * P / (Math.PI * Q))) : 0;
  for (const k of VOL_PACKS2) {
    if (volNear(M, R, k) >= 0.6 * Math.sqrt(thin) && k < 12) continue;          // (too far apart for the narrowest: a point or more within its radius each way, since its fringes with the rest are as fine as it is)
    const X = volAxis(M, R, k); let off = 0, all = true;
    for (const { P, Q, on } of lit) {
      const h = volMapHeld(on(X, out), X), dp = Math.abs(h[0] / P - 1), dq = Math.abs(h[1] / Q - 1);
      if (dp > 0.02 || dq > 0.05) all = false;
      off += dp + dq;
    }
    if (all) { best = k; break; }
    if (off < least) { least = off; best = k; }
  }
  const X = volAxis(M, R, best);
  return { k: best, amp: read.map(({ P, on }) => { const p = P > 0 ? volMapHeld(on(X, out), X)[0] : 0; return p > 0 && Math.abs(p / P - 1) > 0.02 ? Math.min(1, Math.sqrt(P / p)) : 1; }) };
}
/* where a segment's volume is cut across it: its direction, height, and the distances along it,
   or null for none (no length, or off the board) */
function volCuts(sg, bb, two, coh, beat) {
  const b = sg.b, L3 = b.len3 || b.len;
  if (!(L3 > 0)) return null;
  const d = b.d3 || [b.dx, b.dy, b.uz || 0], dl = Math.hypot(d[0], d[1], d[2]), e = d.map(v => v / dl);
  const z0 = b.z0 !== undefined ? b.z0 : BEAM_Z;
  // cut to the board (light off the table goes on, on the 2D bench), and to 2 m at most
  let ta = 0, tb = Math.min(L3, 2000);
  if (bb) for (const [p, q] of [[-e[0], b.x0 - bb[0]], [e[0], bb[2] - b.x0], [-e[1], b.y0 - bb[1]], [e[1], bb[3] - b.y0]]) {
    if (Math.abs(p) < 1e-12) { if (q < 0) tb = -1; continue; }
    const r = q / p;
    if (p < 0) ta = Math.max(ta, r); else tb = Math.min(tb, r);
  }
  if (!(tb > ta)) return null;
  const leg = volLegBase(sg.leg), F0 = sg.F0 || leg.field || {};
  const A = two ? (F0.ax && F0.ay && F0.ax.zR <= F0.ay.zR ? F0.ax : F0.ay) : F0;
  const zR = A && A.zR > 0 ? A.zR : (tb - ta), tw = A && isFinite(A.z) ? -A.z : (ta + tb) / 2;
  // where to cut: dense through the waist (three to each unit of asinh), and every 10 mm along
  // (20 mm for a 2D map, each of which is a whole propagation; 5 mm for beams that interfere, whose
  // fringes change along the way as their wavefronts' curvatures part, in blocks between cuts far apart)
  const ua = Math.asinh((ta - tw) / zR), ub = Math.asinh((tb - tw) / zR), set = new Set();
  const nw = clamp(Math.ceil(3 * (ub - ua)) + 1, 2, (two ? VOL_CUTS2 : VOL_CUTS) - 12), nu = clamp(Math.ceil((tb - ta) / (coh ? 5 : two ? 20 : 10)), 1, 12);
  for (let k = 0; k < nw; k++) set.add(+(tw + zR * Math.sinh(ua + (ub - ua) * k / (nw - 1))).toFixed(6));
  for (let k = 0; k <= nu; k++) set.add(+(ta + (tb - ta) * k / nu).toFixed(6));
  // (and eight to each beat of a quick drive's light seen running along it)
  const nb = beat > 0 ? Math.min(VOL_BEATS, Math.ceil(8 * (tb - ta) / beat)) : 0;
  for (let k = 0; k <= nb && nb; k++) set.add(+(ta + (tb - ta) * k / nb).toFixed(6));
  // (the cuts are rounded to a nanometre, so one placed at an end can round past it: kept, at the end)
  return { e, z0, ts: Float32Array.from([...set].filter(t => t >= ta - 1e-6 && t <= tb + 1e-6).map(t => clamp(t, ta, tb)).sort((x, y) => x - y)) };
}
/* Each segment's volume, of those on the tab (only: the segments, by index, to work out, or a
   Map of them to the ranges of their cuts, [[j0, j1], ...], a share of a pooled job: the rest of
   their cuts are left empty, for volStitch to fill from the other shares) */
export function volData(segs, tab, bb, only) {
  const out = [], mates = volPartners(segs, tab);
  for (const sg of segs) {
    const b = sg.b;
    if (!b || (tab && b.bench !== tab) || (only && !only.has(sg.i))) continue;
    const W = volWith(sg, mates);
    if (W.told) continue;
    const leg = volLegBase(sg.leg), F0 = sg.F0 || leg.field || {}, { cohs, coh, one } = W;
    // a segment whose light interferes with its mates' is a map of their fields added, whatever its engine
    const two = sg.eng === '2d' || coh, Fd = sg.eng === '2d' && !coh ? volDecimate(leg.field || F0) : null;
    const C = volCuts(sg, bb, two, coh, W.beat);
    if (!C) continue;
    const { e, z0, ts } = C, ranges = only instanceof Map ? only.get(sg.i) : null;
    // the launch's share of its laser (half each for an unpolarised one's two halves)
    const Pw = volPw(sg), PwAt = one ? beatPower(one, ts) : null, M = two ? accN(VOL_M2, 11, 81, 'vol') : accN(VOL_M, 24, 192, 'vol');     // (at the bench's accuracy)
    const I = new Float32Array(ts.length * (two ? M * M : M)), rmax = new Float32Array(ts.length), pack = new Float32Array(ts.length);
    let pk = 0;
    // the fields of a segment and its mates at a point on the bench (x, y) at height z0 + v
    // (each with its launch's polarisation as a direction only: its amplitude is in the field, and its power in Pw)
    const members = coh ? [sg, ...cohs].map(m => { const L = trapLegPart(m, [m.b.x0, m.b.y0]), Jn = Math.hypot(...L.J) || 1; return { m, L, a: Math.sqrt(volPw(m)), J: L.J.map(v => v / Jn), turns: !!m.b.turns }; }) : null;
    const nX = -b.dy, nY = b.dx;
    ts.forEach((t, j) => {
      if (ranges && !ranges.some(([j0, j1]) => j >= j0 && j < j1)) return;
      if (coh) {
        const X = b.x0 + b.dx * t, Y = b.y0 + b.dy * t;
        // each member's field cut exactly where this cut crosses its axis; across the cut, the
        // fast phase of the small way along it a point is from there (a mate at an angle's tilt fringes)
        const here = members.map(mb => { const m = mb.m, pr = (X - m.b.x0) * m.b.dx + (Y - m.b.y0) * m.b.dy, pzc = clamp(pr, 0, m.b.len); return Object.assign({ pr, pzc, G: m.leg.at(pzc) }, mb); });
        // reach: out to where each member's light ends about its axis, as seen from this one's
        // (sized to the beams that matter: a ghost of a few percent adds fringes within the strong
        // beam, and its own faint spread beyond it is left out)
        let R = 0;
        const top = Math.max(...members.map(({ m }) => volSegPower(m))), spots = [];
        for (const h of here) {
          const { m, L, G, pr, pzc } = h, main = volSegPower(m) >= 0.05 * top;
          // (a cut at an end, its place rounded to single precision, still counts as on the segment)
          if (pr < -1e-3 || pr > m.b.len + 1e-3) continue;
          const off = (m.b.x0 + m.b.dx * pzc - X) * nX + (m.b.y0 + m.b.dy * pzc - Y) * nY;
          if (main) R = Math.max(R, Math.abs(off) + volReach(G, L.two));
          spots.push({ h, G, two: L.two, off, main });
        }
        R = Math.max(R, 1e-6); rmax[j] = R;
        // Fringes the grid can show: between beams running the same way, no finer than a few of its cells
        // across. Beams crossing at an angle, or running against each other, make fringes of a fraction
        // of a micron (across the beam, or along it, between the cuts): no grid resolves them, sampled
        // they alias into blocks, and the eye sees their mean. Each such group's fields add; the groups'
        // irradiances add.
        const fit = volPackOf(spots, M, R), k = pack[j] = fit.k, axis = volAxis(M, R, k);
        const amp = here.map(h => { const n = spots.findIndex(q => q.h === h); return n < 0 ? 1 : fit.amp[n]; });
        const cell = axis[M - 1] - axis[M - 2], grp = [], lead = [];
        for (const h of here) {
          const d = [h.m.b.dx, h.m.b.dy], lam = 2 * Math.PI / (h.L.k || 1e4);
          let g = lead.findIndex(D => { const c = D[0] * d[0] + D[1] * d[1], sn = Math.abs(D[0] * d[1] - D[1] * d[0]); return c > 0 && lam > 4 * cell * sn; });
          if (g < 0) { g = lead.length; lead.push(d); }
          grp.push(g);
        }
        const accs = lead.map(() => [0, 0, 0, 0]);
        // (amp: each member's amplitude as the points are to carry it, or none for the field as it is)
        const sum = (u, v, amp) => {
          const wx = X + nX * u, wy = Y + nY * u;
          for (const A of accs) A.fill(0);
          for (let hi = 0; hi < here.length; hi++) {
            const { m, L, G, pr, pzc, J } = here[hi], a = amp ? here[hi].a * amp[hi] : here[hi].a, acc = accs[grp[hi]];
            const rx = wx - m.b.x0, ry = wy - m.b.y0, pz0 = rx * m.b.dx + ry * m.b.dy;
            // a mate from its start (a micron back, for rounding) to its end; but where it ends and this one runs on,
            // or starts where this one ends, the light has passed from one to the other (and would be counted
            // twice). A segment's own, all of it
            // (whether a mate has ended or not begun is judged where this cut crosses its axis, not point by point:
            // across a cut a mate at a slight angle is a few microns further along at one side than the other)
            if (m !== sg && (pr < -1e-3 || pr > m.b.len + 1e-3 || (pr > m.b.len - 1e-3 && t < b.len - 1e-3) || (pr < 1e-3 && t > 1e-3))) continue;
            const f = volCutAt(L, G, -rx * m.b.dy + ry * m.b.dx, v, J), ph = -L.k * (clamp(pz0, 0, m.b.len) - pzc) + (here[hi].turns ? turnAt(m.b, pzc) : 0), c = Math.cos(ph), sn = Math.sin(ph);
            acc[0] += a * (f[0] * c - f[1] * sn); acc[1] += a * (f[0] * sn + f[1] * c);
            acc[2] += a * (f[2] * c - f[3] * sn); acc[3] += a * (f[2] * sn + f[3] * c);
          }
          let val = 0; for (const acc of accs) val += acc[0] * acc[0] + acc[1] * acc[1] + acc[2] * acc[2] + acc[3] * acc[3];
          return val;
        };
        let most = 0, mu = 0, mv = 0;
        for (let q = 0; q < M; q++) for (let p2 = 0; p2 < M; p2++) { const val = I[(j * M + q) * M + p2] = sum(axis[p2], axis[q], amp); if (val > most) { most = val; mu = axis[p2]; mv = axis[q]; } }
        pk = Math.max(pk, most, sum(mu, mv, null));          // (the brightest is the field's own)
        return;
      }
      if (!two) {
        const c = leg.cutC(t), x = c.x, n = x.length;
        let top = 0; for (let i = 0; i < n; i++) top = Math.max(top, c.re[i] ** 2 + c.im[i] ** 2);
        let edge = 0; for (let i = 0; i < n; i++) if (c.re[i] ** 2 + c.im[i] ** 2 > 1e-6 * top) edge = i;
        const R = Math.min(c.half, Math.max(x[Math.min(n - 1, edge + 1)], 1e-6) * 1.05);
        rmax[j] = R;
        let i0 = 0;
        for (let m = 0; m < M; m++) {
          const r = R * (m / (M - 1)) ** 2;
          while (i0 < n - 2 && x[i0 + 1] < r) i0++;
          let v;
          if (r <= x[0]) v = c.re[0] ** 2 + c.im[0] ** 2;
          else if (r >= x[n - 1]) v = 0;
          else { const f = (r - x[i0]) / (x[i0 + 1] - x[i0]), a = c.re[i0] ** 2 + c.im[i0] ** 2, bq = c.re[i0 + 1] ** 2 + c.im[i0 + 1] ** 2; v = a + (bq - a) * f; }
          v *= PwAt ? PwAt[j] : Pw; I[j * M + m] = v; if (v > pk) pk = v;
        }
        return;
      }
      let F = field2Propagate(Fd, t), N = F.N, dx = F.ax.d, dy = F.ay.d, G = new Float64Array(N * N);
      let top = 0; for (let o = 0; o < N * N; o++) { G[o] = field2I(F, o); if (G[o] > top) top = G[o]; }
      let ex = 0;
      for (let jj = 0; jj < N; jj++) for (let i = 0; i < N; i++) if (G[jj * N + i] > 1e-5 * top) ex = Math.max(ex, Math.abs(i - N / 2) * dx, Math.abs(jj - N / 2) * dy);
      const R = Math.max(1e-6, ex * 1.05 + Math.max(dx, dy));
      rmax[j] = R;
      // (behind a slit, on samples put between the field's own: a straight line from one to the next is not its light)
      const fine = field2Between(F, R, R, SLIT_MAX);
      if (fine !== F) { F = fine; N = F.N; dx = F.ax.d; dy = F.ay.d; G = new Float64Array(N * N); for (let o = 0; o < N * N; o++) { G[o] = field2I(F, o); if (G[o] > top) top = G[o]; } }
      const fit = volFit(G, N, dx, dy, M, R);
      pack[j] = fit.k;
      for (let q = 0; q < M * M; q++) { const val = fit.I[q] * Pw; I[j * M * M + q] = val; }
      pk = Math.max(pk, top * Pw);          // (the brightest is the field's own: a mean about each point is a little under it)
    });
    if (!(pk > 0) && !ranges) continue;          // (a share's dark cuts still go back, to be stitched)
    const hl = Math.hypot(e[0], e[1]), n = hl > 1e-9 ? [-e[1] / hl, e[0] / hl] : [-b.dy, b.dx];
    // (rgb: its beam's colour, 0 to 1, for the 3D view's true-colour field; cw: the power it stands for when segments are added)
    out.push({ i: sg.i, two, coh, launch: sg.coh, M, ts, rmax, pack, I, peak: pk, ta: ts[0], tb: ts[ts.length - 1], o: [b.x0, b.y0, z0], e, n, rgb: volRgb(b.colour), cw: volSegPower(sg), ...(ranges ? { ranges } : {}) });
  }
  return ranges0(only) ? { segs: out, peak: 0 } : volMerge(out);
}
const ranges0 = only => only instanceof Map;
/* a pooled job's shares put back together: each segment's cuts from whichever share worked them out */
export function volStitch(list) {
  const by = new Map(), out = [];
  for (const v of list) {
    if (!v.ranges) { out.push(v); continue; }
    const w = by.get(v.i);
    if (!w) { by.set(v.i, v); out.push(v); continue; }
    const per = v.two ? v.M * v.M : v.M;
    for (const [j0, j1] of v.ranges) {
      for (let j = j0; j < j1; j++) { w.rmax[j] = v.rmax[j]; if (v.pack) w.pack[j] = v.pack[j]; }
      w.I.set(v.I.subarray(j0 * per, j1 * per), j0 * per);
    }
    w.peak = Math.max(w.peak, v.peak);
  }
  for (const v of out) delete v.ranges;
  return out;
}
/* the irradiance the 3D colours run up to: the brightest but for the brightest 3% of the light's
   length, so a fibre's face or a tight focus (micrometres long, and orders of magnitude brighter)
   shows in the top colour rather than leaving the rest of the beam at the bottom of the scale */
export function volDisp(V) {
  if (V.disp) return V.disp;
  const pts = [];
  for (const s of V.segs) {
    const per = s.two ? s.M * s.M : s.M, n = s.ts.length;
    for (let j = 0; j < n; j++) {
      let m = 0; for (let q = j * per; q < (j + 1) * per; q++) if (s.I[q] > m) m = s.I[q];
      const w = 0.5 * ((s.ts[Math.min(n - 1, j + 1)] - s.ts[j]) + (s.ts[j] - s.ts[Math.max(0, j - 1)]));
      if (m > 0 && w > 0) pts.push([m, w]);
    }
  }
  pts.sort((a, b) => b[0] - a[0]);
  const tot = pts.reduce((a, p) => a + p[1], 0);
  let acc = 0, d = V.peak;
  for (const [m, w] of pts) { acc += w; if (acc >= 0.03 * tot) { d = m; break; } }
  return (V.disp = Math.min(V.peak, Math.max(d, V.peak * 1e-9)));
}
/* a beam's colour as r, g, b from 0 to 1 (white for none) */
export function volRgb(col) {
  const m = typeof col === 'string' && /^#([0-9a-f]{6})$/i.exec(col);
  return m ? [parseInt(m[1].slice(0, 2), 16) / 255, parseInt(m[1].slice(2, 4), 16) / 255, parseInt(m[1].slice(4, 6), 16) / 255] : [1, 1, 1];
}
/* Volumes of light running the same way along the same line, cut the same: an unpolarised beam's
   halves (two launches), added as the separate light they are; mates of one launch, each holding
   the same summed field of them all, kept once */
export function volMerge(list) {
  const out = [], byK = new Map();
  let peak = 0;
  // Worker shares arrive in a different order from a single run. Use the same representative
  // and Float32 addition order for both, independent of which worker received each cut.
  for (const v of list.slice().sort((a, b) => a.i - b.i)) {
    if (!(v.peak > 0)) continue;
    const k = [v.two, v.M, ...v.o, ...v.e, ...v.ts, ...v.rmax, ...(v.pack || [])].map(q => typeof q === 'number' ? q.toPrecision(7) : q).join(), group = byK.get(k);
    if (group) {
      // Each coherent map already includes all of its launch's partners. The first
      // beam on this grid may belong to a different launch or be incoherent.
      if (v.coh) {
        if (group.launches.has(v.launch)) continue;
        group.launches.add(v.launch);
      }
      const same = group.sum;
      // (how far the brightest of each is over its map's own points, kept for the two added)
      let m = 0, a = 0, b = 0;
      for (let q = 0; q < v.I.length; q++) { a = Math.max(a, same.I[q]); b = Math.max(b, v.I[q]); same.I[q] += v.I[q]; if (same.I[q] > m) m = same.I[q]; }
      same.peak = m * Math.max(1, a > 0 ? same.peak / a : 1, b > 0 ? v.peak / b : 1); peak = Math.max(peak, same.peak);
      // (the colour of the two together: each by its power, so white light before a prism is the sum of its lines)
      if (same.rgb && v.rgb) { const a = same.cw || 0, b2 = v.cw || 0, t = a + b2 || 1; same.rgb = same.rgb.map((c, k) => (c * a + v.rgb[k] * b2) / t); same.cw = a + b2; }
      continue;
    }
    byK.set(k, { sum: v, launches: new Set(v.coh ? [v.launch] : []) }); out.push(v); peak = Math.max(peak, v.peak);
  }
  return { segs: out, peak };
}
/* the segments of a tab shared among n workers, the heaviest first to whichever has least so far:
   a map (a 2D field, or light that interferes) counts twenty round profiles */
export function volShare(segs, tab, n, bb, mates = volPartners(segs, tab)) {
  const load = new Array(n).fill(0), parts = Array.from({ length: n }, () => new Map());
  // a segment's cuts, in runs: a heavy one (its cuts maps) split so no share waits on it alone
  const chunks = [];
  for (const sg of segs) {
    if (!sg.b || (tab && sg.b.bench !== tab)) continue;
    const W = volWith(sg, mates);
    if (W.told) continue;
    const two = sg.eng === '2d' || W.coh, C = volCuts(sg, bb, two, W.coh, W.beat);
    if (!C) continue;
    const nc = C.ts.length, per = two ? 20 : 1, k = two ? Math.min(n, nc) : 1, step = Math.ceil(nc / k);
    for (let j0 = 0; j0 < nc; j0 += step) chunks.push({ i: sg.i, r: [j0, Math.min(nc, j0 + step)], c: per * (Math.min(nc, j0 + step) - j0) });
  }
  chunks.sort((a, b) => b.c - a.c || a.i - b.i || a.r[0] - b.r[0]);
  for (const q of chunks) {
    let k = 0; for (let j = 1; j < n; j++) if (load[j] < load[k]) k = j;
    load[k] += q.c;
    if (!parts[k].has(q.i)) parts[k].set(q.i, []);
    parts[k].get(q.i).push(q.r);
  }
  return parts;
}
/* The same as a worker works it out and sends it: each share's segments with their runs of cuts, and all the segments that share
   needs, those its own interfere with too. (Which run beside which takes each one's field at a distance or two: 0.7 s for the
   laser lock's, a freeze in the middle of a turn while the page did it) */
export function volPlan(segs, tab, n, bb) {
  const mates = volPartners(segs, tab);
  return volShare(segs, tab, n, bb, mates).map(share => {
    const need = new Set(share.keys());
    for (const sg of segs) if (share.has(sg.i)) for (const m of mates.get(sg) || []) need.add(m.i);
    return { only: [...share.entries()], need: [...need] };
  });
}
/* Along a line of sight through a volume segment (origin ro, unit direction rd, in its frame: x across, y
   up, z along), as the 3D view's shader marches it: the irradiance added up along it (W/mm²·mm = W/mm,
   what its colour shows: side-on through a round beam's middle, its power per mm across it), and the
   brightest irradiance it meets (W/mm²) and how far along. Each step's irradiance is taken at its
   middle. lim, if given, is the box and the two surfaces the segment runs between, as the shader has
   them: { za, zb, pl: [[nx, ny, nz, w], …] } (a point is in where n·p + w ≥ 0) */
export function volRay(s, ro, rd, lim) {
  const nc = s.ts.length, M = s.M, Rm = Math.max(...s.rmax), za = lim ? lim.za : s.ta, zb = lim ? lim.zb : s.tb;
  let sN = 0, sF = Infinity;
  for (const [o, d, lo, hi] of [[ro[0], rd[0], -Rm, Rm], [ro[1], rd[1], -Rm, Rm], [ro[2], rd[2], za, zb]]) {
    if (Math.abs(d) < 1e-12) { if (o < lo || o > hi) return null; continue; }
    const a = (lo - o) / d, b = (hi - o) / d;
    sN = Math.max(sN, Math.min(a, b)); sF = Math.min(sF, Math.max(a, b));
  }
  for (const P of (lim && lim.pl) || []) {
    const dn = P[0] * rd[0] + P[1] * rd[1] + P[2] * rd[2];
    if (Math.abs(dn) < 1e-12) continue;
    const tc = -(P[0] * ro[0] + P[1] * ro[1] + P[2] * ro[2] + P[3]) / dn;
    if (dn > 0) sN = Math.max(sN, tc); else sF = Math.min(sF, tc);
  }
  if (!(sF > sN)) return null;
  const side = Math.sqrt(Math.max(1 - rd[2] * rd[2], 1e-6)), along = Math.max(Math.abs(rd[2]), 1e-6), minStep = (sF - sN) / 4000;
  // the cuts either side of t, how far between them, the larger reach and their gap
  const cut = t => {
    t = clamp(t, s.ta, s.tb);
    let lo = 0, hi = nc - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s.ts[m] <= t) lo = m; else hi = m; }
    return { lo, hi, f: s.ts[hi] > s.ts[lo] ? clamp((t - s.ts[lo]) / (s.ts[hi] - s.ts[lo]), 0, 1) : 0, rm: Math.max(s.rmax[lo], s.rmax[hi]), gap: Math.max(s.ts[hi] - s.ts[lo], 1e-6) };
  };
  // how a map's points stand across cut j: a place across it (a share of its reach) as a share of its points, and how
  // much closer together they are there than spread evenly
  const pk = j => (s.two && s.pack ? s.pack[j] : 0), warp = (u, k) => k > 0 ? Math.asinh(u * Math.sinh(k)) / k : u;
  const near = (q, k) => k > 0 ? k * Math.hypot(1 / Math.sinh(k), q) : 1;
  const at1 = (j, x, y) => {
    const rj = s.rmax[j], qj = s.two ? Math.max(Math.abs(x), Math.abs(y)) / rj : Math.hypot(x, y) / rj;
    if (qj > 1) return 0;
    if (!s.two) { const g = Math.sqrt(qj) * (M - 1), i = Math.min(M - 2, Math.floor(g)), a = g - i; return s.I[j * M + i] * (1 - a) + s.I[j * M + i + 1] * a; }
    const gx = (warp(x / rj, pk(j)) * 0.5 + 0.5) * (M - 1), gy = (warp(y / rj, pk(j)) * 0.5 + 0.5) * (M - 1), i = Math.min(M - 2, Math.floor(gx)), k = Math.min(M - 2, Math.floor(gy)), a = gx - i, b = gy - k, o = (j * M + k) * M + i;
    return (s.I[o] * (1 - a) + s.I[o + 1] * a) * (1 - b) + (s.I[o + M] * (1 - a) + s.I[o + M + 1] * a) * b;
  };
  const Iat = p => { const c = cut(p[2]); return at1(c.lo, p[0], p[1]) * (1 - c.f) + at1(c.hi, p[0], p[1]) * c.f; };
  let best = 0, at = null, L = 0;
  for (let sp = sN, it = 0; sp < sF && it < 4000; it++) {
    const x = ro[0] + rd[0] * sp, y = ro[1] + rd[1] * sp, c = cut(ro[2] + rd[2] * sp);
    const q = s.two ? Math.max(Math.abs(x), Math.abs(y)) / c.rm : Math.hypot(x, y) / c.rm;
    if (q > 1) { sp += Math.max(Math.min((q - 1) * c.rm * 0.6 / side, c.gap / along), minStep); continue; }
    const kk = Math.max(pk(c.lo), pk(c.hi)), ds = Math.min(Math.max(Math.max(Math.min(s.rmax[c.lo], s.rmax[c.hi]), 0.25 * c.rm) * Math.min(1, near(q, kk)) * 0.06 / side, kk > 0 ? 0.01 * minStep : minStep), c.gap * 0.25 / along, sF - sp);
    const m = sp + ds / 2, v = Iat([ro[0] + rd[0] * m, ro[1] + rd[1] * m, ro[2] + rd[2] * m]);
    L += v * ds;
    if (v > best) { best = v; at = m; }
    sp += ds;
  }
  return best > 0 ? { I: best, s: at, L } : null;
}
/* the light added up along a line of sight that the 3D colours run up to (W/mm): each cut's, seen
   side-on through the beam's axis (the most that comes of one beam but along it), the brightest but for
   the brightest 3% of the light's length, as volDisp does for irradiance */
export function volDispLine(V) {
  if (V.dispL) return V.dispL;
  const pts = [];
  for (const s of V.segs) {
    const M = s.M, n = s.ts.length;
    for (let j = 0; j < n; j++) {
      const rm = s.rmax[j];
      let m = 0;
      if (!s.two) {
        // the profile at r = (i/(M − 1))² rm, both sides of the axis
        for (let i = 0; i < M - 1; i++) { const r0 = (i / (M - 1)) ** 2 * rm, r1 = ((i + 1) / (M - 1)) ** 2 * rm; m += (s.I[j * M + i] + s.I[j * M + i + 1]) * (r1 - r0); }
      } else {
        // across the map's middle, row and column, the larger
        const c = (M - 1) / 2, k0 = Math.floor(c), k1 = Math.ceil(c), L = volLens(volAxis(M, rm, s.pack ? s.pack[j] : 0));
        let a = 0, b = 0;
        for (let i = 0; i < M; i++) {
          const h = L[i];
          a += h * 0.5 * (s.I[(j * M + k0) * M + i] + s.I[(j * M + k1) * M + i]);
          b += h * 0.5 * (s.I[(j * M + i) * M + k0] + s.I[(j * M + i) * M + k1]);
        }
        m = Math.max(a, b);
      }
      const w = 0.5 * ((s.ts[Math.min(n - 1, j + 1)] - s.ts[j]) + (s.ts[j] - s.ts[Math.max(0, j - 1)]));
      if (m > 0 && w > 0) pts.push([m, w]);
    }
  }
  if (!pts.length) return (V.dispL = 0);
  pts.sort((a, b) => b[0] - a[0]);
  const tot = pts.reduce((a, p) => a + p[1], 0);
  let acc = 0, d = pts[0][0];
  for (const [m, w] of pts) { acc += w; if (acc >= 0.03 * tot) { d = m; break; } }
  return (V.dispL = Math.max(d, pts[0][0] * 1e-9));
}

/* The field at one world point, for the checks: every Gaussian source's tree, as the
   close-up would show it */
const fieldPointCache = { key: '', R: null };
export function fieldAtPoint(X, Y) {
  const srcs = allSources().filter(beamOn);
  const key = popKeyOf(shownBeams(), srcs);
  if (fieldPointCache.key !== key) { fieldPointCache.key = key; fieldPointCache.R = popRun(shownBeams(), srcs); }
  const parts = closeupPrep(fieldPointCache.R.segs, X, Y, 1e-3);
  return closeupAt(parts, X, Y);
}
/* The close-up's caption numbers for a square view span mm across, centred on (X, Y) */
export function closeupInfoAt(X, Y, span) {
  const srcs = allSources().filter(beamOn);
  const key = popKeyOf(shownBeams(), srcs);
  if (fieldPointCache.key !== key) { fieldPointCache.key = key; fieldPointCache.R = popRun(shownBeams(), srcs); }
  return closeupImage(fieldPointCache.R.segs, { cx: X, cy: Y, s: 240 / span, W: 240, H: 240, tab: project.tab }, 2, false).info;
}
/* Intensities along a line, prepared once for the whole of it */
export function fieldAlongLine(x0, y0, x1, y1, n) {
  const srcs = allSources().filter(beamOn);
  const key = popKeyOf(shownBeams(), srcs);
  if (fieldPointCache.key !== key) { fieldPointCache.key = key; fieldPointCache.R = popRun(shownBeams(), srcs); }
  const parts = closeupPrep(fieldPointCache.R.segs, 0.5 * (x0 + x1), 0.5 * (y0 + y1), 0.5 * Math.hypot(x1 - x0, y1 - y0) + 1e-4);
  const out = [];
  for (let i = 0; i <= n; i++) out.push(closeupAt(parts, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n).I);
  return out;
}

/* Where to cut a segment into slices: evenly along it, and evenly in Gouy phase so a
   focus gets as many slices as the long legs either side of it */
export function popTimes(F0, len, n) {
  const ts = [];
  const nu = Math.max(2, Math.round(n / 2)), ng = Math.max(2, n - nu);
  for (let k = 0; k <= nu; k++) ts.push(k === nu ? len : len * k / nu);      // (len * nu / nu can come a hair past len, and the end was dropped)
  const a0 = Math.atan(F0.z / F0.zR), a1 = Math.atan((F0.z + len) / F0.zR);
  for (let k = 1; k < ng; k++) ts.push(F0.zR * Math.tan(a0 + (a1 - a0) * k / ng) - F0.z);
  // the waist itself, where the width turns round
  if (-F0.z > 0 && -F0.z < len) ts.push(-F0.z);
  ts.sort((a, b) => a - b);
  // samples closer than this are one: a part of the length, or of the Rayleigh range when that is
  // shorter (a long leg from a tight focus keeps the samples that show its first few microns)
  const gap = Math.min(len * 1e-4, 0.05 * Math.max(1e-12, F0.zR));
  const base = ts.filter((t, i) => t >= 0 && t <= len && (i === 0 || t - ts[i - 1] > gap));
  // Between those, the width may still change a long way: past a tight focus the Gouy samples
  // all fall within a few Rayleigh ranges and the even ones are far apart, so the cone just
  // before and after the waist was drawn as one thin slice then a sudden full one. Extra
  // samples go in wherever the width would change by more than WSTEP, spaced evenly in its
  // logarithm on the same side of the waist, as a spreading beam's width grows.
  const WSTEP = 1.15, EXTRA = 96, zR = Math.max(1e-12, F0.zR);
  const wOf = t => Math.sqrt(1 + ((F0.z + t) / zR) ** 2);
  const out = [base[0]];
  let extra = 0;
  for (let i = 1; i < base.length; i++) {
    const a = base[i - 1], b = base[i], ua = (F0.z + a) / zR, ub = (F0.z + b) / zR;
    const r = wOf(b) / wOf(a), ratio = r > 1 ? r : 1 / r;
    if (ratio > WSTEP && ua * ub > 0 && extra < EXTRA) {
      const m = Math.min(EXTRA - extra, Math.ceil(Math.log(ratio) / Math.log(WSTEP)) - 1);
      // evenly in log width: w = sqrt(1 + u^2), so u steps geometrically in sqrt(w^2 - 1)
      const la = Math.log(wOf(a)), lb = Math.log(wOf(b)), sg = Math.sign(ua);
      for (let k = 1; k <= m; k++) {
        const w = Math.exp(la + (lb - la) * k / (m + 1)), u = sg * Math.sqrt(Math.max(0, w * w - 1));
        const t = u * zR - F0.z;
        if (t > out[out.length - 1] && t < b) out.push(t);
      }
      extra += m;
    }
    out.push(b);
  }
  return out;
}

/* a beam's drawn slices as an image at an intensity scale: lin holds each column's rows (linear), gs each column's gain, dec the
   decades shown (0: linear). Each column three pixels wide, drawn from its middle one, so smoothing never reaches into
   the next column and the seams between them do not show. On a logarithmic scale the light a beam carries is on that scale
   too, as its profile is: pw is each column's share of it, with no floor under it, and bright the beam's own (a reflection
   22 dB down is drawn at 63% on 60 dB; its strength was laid over the picture as it is, and it stayed as dark as on the
   linear scale). A beam below the scale keeps a trace, as on the linear one */
export function popSliceImage(lin, gs, rgb, dec, pw = gs, bright = 1) {
  const nc = gs.length, img = new ImageData(3 * nc, POP_ROWS), [cr, cg, cb] = rgb, on = v => (v > 0 ? 1 + Math.log10(Math.max(v, 1e-12)) / dec : 0);
  for (let c = 0; c < nc; c++) {
    const g = dec ? 1 : gs[c], down = dec ? 1 - on(pw[c] * bright) : 0;
    for (let row = 0; row < POP_ROWS; row++) {
      const v = lin[c * POP_ROWS + row], q = dec ? Math.max(0, on(v)) : v, a = dec ? Math.max(q - down, 0.04 * q) : v;
      for (let k = 0; k < 3; k++) {
        const o = (row * 3 * nc + 3 * c + k) * 4;
        img.data[o] = cr; img.data[o + 1] = cg; img.data[o + 2] = cb;
        img.data[o + 3] = Math.round(255 * a * g);
      }
    }
  }
  const cv = mkCanvas(3 * nc, POP_ROWS);
  cv.getContext('2d').putImageData(img, 0, 0);
  return cv;
}
/* A group's drawing from its slices (the columns lin, their gains gs, where along ts and how wide Ys): the image at the
   bench's intensity scale in the beam's colour, and how bright the whole is. Slices kept from an earlier run of the same
   light (popSliceCache in beam-tree.js) are drawn by this alone. */
/* (top: the most light on any slice, its irradiance by the square of how wide it is drawn: next to nothing where the bench
   plane is a dark line of the beam, whose slices are rounding alone) */
export function popSliceDraw(item, ts, Ys, lin, gs, Yi, top, pw) {
  const sg = item.lead, grouped = item.members.length > 1;
  const probe = mkCanvas(1, 1).getContext('2d');
  probe.fillStyle = sg.b.colour;
  const hex = probe.fillStyle;                    // the browser hands back #rrggbb
  const rgb = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)], log = fieldDec(lightOf().scale);
  const bright = grouped ? 1 : Math.min(1, (sg.b.w || 1) * (sg.boost || 1)), cv = popSliceImage(lin, gs, rgb, log, pw, bright);
  // each branch as bright as the power it carries, so round trips fade as they leak
  // a lone branch as bright as the power it carries; a group column by column, from
  // the power its fields add up to, so a dark port is dark
  // as bright as the light it carries: one pass's share, times what a cavity built it up by
  sg.draw = { ts, Ys, Yi: Yi || Ys.map(Y => 0.5 * Y), cv, lin, gs, pw: pw || gs, bright, rgb, dec: log, top, alpha: Math.max(0.04, bright), members: item.members.length };
}
/* where a group (or a lone segment) is sliced along its lead */
/* One segment's drawing from several moments': each column the sum of theirs, each with its own strength, over the widest of
   them; the rest are drawn no more */
export function popSlicesMean(G) {
  const D0 = G[0].draw, n = D0.ts.length, R = POP_ROWS, bright = G.map(sg => (sg.draw.members > 1 ? 1 : (sg.b.w || 1) * (sg.boost || 1)));
  // (row r of a column and where it is across it, both ways: the middle half of the rows over -Yi to Yi)
  const yOf = (u, Y, Yi) => { const v = Math.abs(u); return Math.sign(u) * (v <= 0.5 ? 2 * v * Yi : Yi + (2 * v - 1) * (Y - Yi)); };
  const uOf = (y, Y, Yi) => { const v = Math.abs(y); return Math.sign(y) * (v <= Yi ? 0.5 * v / Yi : 0.5 + 0.5 * (v - Yi) / Math.max(1e-300, Y - Yi)); };
  const lin = new Float32Array(D0.lin.length), gs = new Float32Array(n), pw = new Float32Array(n), Ys = [], Yis = [];
  for (let c = 0; c < n; c++) {
    let q = 0; G.forEach((sg, k) => { if (sg.draw.Ys[c] > G[q].draw.Ys[c]) q = k; });
    const Y = G[q].draw.Ys[c], Yi = Math.min(...G.map(sg => sg.draw.Yi[c]), 0.5 * Y); Ys.push(Y); Yis.push(Yi);
    let top = 0;
    for (let r = 0; r < R; r++) {
      const y = yOf((r + 0.5) / R * 2 - 1, Y, Yi); let v = 0;
      G.forEach((sg, k) => {
        const D = sg.draw, Yk = D.Ys[c]; if (Math.abs(y) > Yk) return;
        const p = clamp((uOf(y, Yk, D.Yi[c]) + 1) / 2 * R - 0.5, 0, R - 1), a = Math.floor(p), b = Math.min(R - 1, a + 1);
        v += bright[k] * D.gs[c] * (D.lin[c * R + a] + (D.lin[c * R + b] - D.lin[c * R + a]) * (p - a));
      });
      lin[c * R + r] = v; if (v > top) top = v;
    }
    gs[c] = clamp(top, 0.04, 1); pw[c] = Math.min(1, G.reduce((q, sg, k) => q + bright[k] * sg.draw.pw[c], 0), top);
    if (top > 0) for (let r = 0; r < R; r++) lin[c * R + r] /= top;
  }
  G[0].draw = Object.assign({}, D0, { Ys, Yi: Yis, lin, gs, pw, bright: 1, cv: popSliceImage(lin, gs, D0.rgb, D0.dec, pw), alpha: 1 });
  for (const sg of G.slice(1)) sg.draw = null;
}
function popSliceTimes(item, per, per2) {
    const sg = item.lead, grouped = item.members.length > 1;
    const Fp = sg.eng === '2d' ? { z: sg.F0.ax.z, zR: sg.F0.ax.zR } : sg.F0;
    let ts = popTimes(Fp, sg.b.len, sg.eng === '2d' ? per2 : per);
    // a group is sliced where each of its members would be, not only where its lead would: a short leg that runs
    // inside a long one (a telescope's light inside its glass, beside what went round the rim) has its focus and its
    // turns between the long one's few slices
    if (grouped) {
      const L = sg.b, more = [];
      for (const m of item.members) {
        if (m === sg) continue;
        const b = m.b, along = (b.x0 - L.x0) * L.dx + (b.y0 - L.y0) * L.dy, Fm = m.eng === '2d' ? { z: m.F0.ax.z, zR: m.F0.ax.zR } : m.F0;
        for (const t of popTimes(Fm, b.len, m.eng === '2d' ? per2 : per)) { const u = along + t * (b.dx * L.dx + b.dy * L.dy); if (u >= 0 && u <= L.len) more.push(u); }
      }
      if (more.length) ts = ts.concat(more).sort((a, b) => a - b).filter((t, i, A) => i === 0 || t - A[i - 1] > 1e-9 * Math.max(1, L.len));
    }
    // (and eight to each beat of a quick drive's light seen running along it)
    const beat = grouped ? beatMm(item.members.map(m => m.b)) : 0;
    if (beat) { const L = sg.b.len, n = Math.min(400, Math.ceil(8 * L / beat)); ts = [...ts, ...Array.from({ length: n - 1 }, (_, k) => L * (k + 1) / n)].sort((a, b) => a - b).filter((t, i, A) => i === 0 || t - A[i - 1] > 1e-9 * Math.max(1, L)); }
    return ts;
}
// (a 2D leg works out the sums behind all its cuts together: see popLeg2's cutAhead)
function sliceAhead(item, ts) { if (item.members.length > 1) popGroupAhead(item, ts); else if (item.lead.leg.cutAhead) item.lead.leg.cutAhead(ts); }
/* The cuts popSlices will ask of these groups, asked of their legs first: for fields on the card, whose cuts are all
   read back together before any is drawn */
export function popSlicesAhead(items, perIn) {
  const per = perIn || clamp(Math.floor(POP_SLICES / Math.max(1, items.length)), 6, 48);
  for (const item of items) sliceAhead(item, popSliceTimes(item, per, Math.min(per, 32)));
}
export function popSlices(items, perIn) {
  const per = perIn || clamp(Math.floor(POP_SLICES / Math.max(1, items.length)), 6, 48);
  const per2 = Math.min(per, 32);
  const SUB = 4;                                   // drawn columns per slice gap
  for (const item of items) {
    const sg = item.lead, grouped = item.members.length > 1;
    const ts = popSliceTimes(item, per, per2);
    // each slice as a column of normalised values over y / Y, where Y is its drawn half-width;
    // a round field is a radial profile, a 2D one the cut through the bench plane
    const cols = [], Ys = [], gains = [], cuts = [], inners = [];
    sliceAhead(item, ts);
    for (const t of ts) {
      const { x, I, sym, w, half, gain, inner, dys, top, between } = grouped ? popGroupCut(item, t) : sg.leg.cut(t);
      inners.push(inner || 0);
      gains.push(grouped ? gain : 1);
      const n = x.length;
      let Imax = 0, tot = 0;
      const wt = i => sym ? I[i] * x[i] : dys ? I[i] * dys[i] : I[i];          // area of a ring, or length of a sample
      for (let i = 0; i < n; i++) { if (I[i] > Imax) Imax = I[i]; tot += wt(i); }
      // half-width to draw: out to where 99.5% of the power is, with a margin, found
      // between samples so the drawn outline moves smoothly along the beam
      let X99 = half;
      if (sym) {
        let acc = 0;
        for (let i = 0; i < n; i++) {
          const a = acc + wt(i);
          if (a >= 0.995 * tot) { const f = (0.995 * tot - acc) / (wt(i) || 1); X99 = (i ? x[i - 1] : 0) + f * (x[i] - (i ? x[i - 1] : 0)); break; }
          acc = a;
        }
      } else if (dys) {
        // (samples not evenly spaced: each side's cells outward from the middle, to the outer edge of the pair that fills it)
        const c = n / 2;
        let acc = 0;
        for (let m = 0; m < c; m++) {
          const add = wt(c - 1 - m) + wt(c + m);
          if (acc + add >= 0.995 * tot) { const e0 = x[c + m] - 0.5 * dys[c + m]; X99 = e0 + (0.995 * tot - acc) / (add || 1) * dys[c + m]; break; }
          acc += add;
        }
      } else {
        const c = n / 2;
        let acc = I[c];
        for (let m = 1; m < c; m++) {
          const add = I[c - m] + I[c + m];
          if (acc + add >= 0.995 * tot) { X99 = (m - 1 + (0.995 * tot - acc) / (add || 1)) * (x[1] - x[0]); break; }
          acc += add;
        }
      }
      Ys.push(Math.min(half, 1.3 * Math.max(X99, w)));
      cuts.push({ x, I, sym, n, between, Imax: grouped ? top : Imax });       // (a group's: of the light that carries it, see popGroupCut)
    }
    // The drawn width, steadied along the beam: each slice as wide as the widest of its near
    // neighbours. Light that fills its own grid (what went round a lens) is drawn to the grid's
    // edge, and the grid's size steps along the beam: the outline stepped with it.
    const Yraw = Ys.slice(), Yis = [];
    for (let c = 0; c < Ys.length; c++) for (let d = -2; d <= 2; d++) { const k = c + d; if (k >= 0 && k < Yraw.length) Ys[c] = Math.max(Ys[c], Yraw[k]); }
    for (let c = 0; c < cuts.length; c++) {
      const { x, I, sym, n, between, Imax } = cuts[c], Y = Ys[c];
      // the middle half of the rows covers -Yi to Yi and a quarter each side the rest: even rows (Yi half of Y) unless
      // the cut found a member much narrower than the slice (popGroupCut's Yin), which then has half the rows
      const Yi = inners[c] > 0 && inners[c] < 0.5 * Y ? inners[c] : 0.5 * Y, even = Yi === 0.5 * Y;
      Yis.push(Yi);
      const col = new Float32Array(POP_ROWS);
      for (let row = 0; row < POP_ROWS; row++) {
        // rows run from -Y (the right of the beam) to +Y (its left)
        const u = (row + 0.5) / POP_ROWS * 2 - 1, ua = Math.abs(u);
        const yy = even ? u * Y : Math.sign(u) * (ua <= 0.5 ? 2 * ua * Yi : Yi + (2 * ua - 1) * (Y - Yi));
        const y = sym ? Math.abs(yy) : yy, hw = even ? Y / POP_ROWS : (ua <= 0.5 ? 2 * Yi : 2 * (Y - Yi)) / POP_ROWS;
        let v = 0;
        if (y <= x[0]) v = sym ? I[0] : 0;
        else if (y < x[n - 1]) {
          let lo = 0, hi = n - 1;
          while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (x[mid] <= y) lo = mid; else hi = mid; }
          // several samples to the row (fringes finer than it): their mean, as the eye would see them;
          // else the field between the two nearest
          let i0 = lo, i1 = hi;
          while (i0 > 0 && x[i0 - 1] >= y - hw) i0--;
          while (i1 < n - 1 && x[i1 + 1] <= y + hw) i1++;
          if (between && i1 - i0 >= 3) {
            // (a slit's pattern, read between its samples: rows an even share of them wide, whose edges fall on samples
            // time and again. Each counts by how much of it is in the row, not in or out by the last bit)
            const dx = x[1] - x[0];
            let a = 0, b = 0;
            for (let i = Math.max(0, i0 - 1); i <= Math.min(n - 1, i1 + 1); i++) { const s = clamp((Math.min(x[i] + dx / 2, y + hw) - Math.max(x[i] - dx / 2, y - hw)) / dx, 0, 1); a += s * I[i]; b += s; }
            v = a / b;
          } else if (i1 - i0 >= 3) { let a = 0; for (let i = i0; i <= i1; i++) a += I[i]; v = a / (i1 - i0 + 1); }
          else v = I[lo] + (I[hi] - I[lo]) * (y - x[lo]) / (x[hi] - x[lo]);
        }
        v = Imax > 0 ? Math.min(1, v / Imax) : 0;
        // the outer fifth fades to nothing, so light that reaches the edge of what is drawn ends softly
        const au = Math.abs(u);
        if (au > 0.8) v *= 0.5 * (1 + Math.cos(Math.PI * (au - 0.8) / 0.2));
        col[row] = v;
      }
      cols.push(col);
    }
    // blend between slices in normalised radius, so the drawn width changes smoothly
    const dts = [], dYs = [], dcols = [], dgs = [], dYi = [];
    for (let c = 0; c < ts.length; c++) {
      const k = c < ts.length - 1 ? SUB : 1;
      for (let s = 0; s < k; s++) {
        const u = s / SUB, c2 = Math.min(c + 1, ts.length - 1);
        dts.push(ts[c] + (ts[c2] - ts[c]) * u);
        dYs.push(Ys[c] + (Ys[c2] - Ys[c]) * u);
        dYi.push(Yis[c] + (Yis[c2] - Yis[c]) * u);
        dgs.push(gains[c] + (gains[c2] - gains[c]) * u);
        const col = new Float32Array(POP_ROWS);
        for (let row = 0; row < POP_ROWS; row++) col[row] = cols[c][row] * (1 - u) + cols[c2][row] * u;
        dcols.push(col);
      }
    }
    // kept linear, as the light is: the intensity scale (Display › Field intensity) is how it is drawn (popSliceImage), so
    // a change of scale draws the same field again and every frame a sweep rendered still holds
    const lin = new Float32Array(dts.length * POP_ROWS), gs = new Float32Array(dts.length), pw = Float32Array.from(dgs, g => clamp(g, 0, 1));
    dcols.forEach((col, c) => { gs[c] = clamp(dgs[c], 0.03, 1); lin.set(col, c * POP_ROWS); });
    popSliceDraw(item, dts, dYs, lin, gs, dYi, cuts.reduce((a, c, k) => Math.max(a, c.Imax * Ys[k] * Ys[k]), 0), pw);
  }
}

