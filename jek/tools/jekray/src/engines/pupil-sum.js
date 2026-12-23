import { clamp } from '../../../shared/core/limits.js';
import { vfAt } from './vector-focus.js';

/* ---------- A steep focus's light away from the focus ----------
   The vector field of a pupil (vfPupil, vfAt: the Rayleigh-Sommerfeld sum) at a point C that may be far from the focus, and
   the plane waves it is made of there. vfPupil's own grid, 64 or 96 samples across, is enough near the focus. Away from it
   the phase of the terms, -k (r - rho) (r to C, rho to the focus), goes round more and more from one sample to the next;
   once it goes round once the sum comes back to full strength, a copy of the focus that is not there. So here the pupil is
   sampled as finely as that phase asks, wherever its light can reach C:

   - The light leaving the pupil is smooth (its converging sphere is off): it is taken once, on radii out to the opening's
     rim and angles round it, by the same trace as vfPupil's, and interpolated between them.
   - Where the phase G = |grad| turns over and over, away from the place where it stands still and from the rim, neighbouring
     parts cancel. They are left out through a smooth window w of the phase's distance from where it stands still,
     G^2 / 2 kappa (kappa its curvature): w is 1 up to PS_IN radians and 0 past PS_OUT, so that what is left out adds up to
     nothing and nothing jumps as C moves. Close to the focus the window is 1 all over, and this is the plain sum.
   - What the rim cuts off is then the integral round it, (1 - w) A' e^{i phi} (grad phi . n) / (i G^2), by Gauss's theorem
     twice over: A' = A + i div(A grad phi / G^2), the window's slope in A with it.

   Each part of the pupil is a plane wave at C, of its own direction. They are gathered onto an even grid of directions,
   fine enough for a particle of the size given: a wave between the grid's directions is shared among the 64 about it
   (PS_ORD each way), as exp(i k d . x) is interpolated between them to 1e-3 or so within the particle.

   Near the focus, where nothing is left out, the sum is one over whole rings (Gauss and Legendre's radii, even angles), which
   converges at once when the points are enough for the phase; and there are few enough of them to be the waves themselves. */
const PS_IN = 20, PS_OUT = 60, PS_ORD = 8, PS_STEP = 1.6, PS_NQ = 10, PS_SPAN = 11, PS_REACH = 4.6;
const PS_TOP = 4e6, PS_RINGS = 12000;    // points in a sum at the most, and in one over whole rings
/* the window: 1 below PS_IN, 0 past PS_OUT, a Gaussian's integral between */
function psWindow(tau) {
  if (tau <= PS_IN) return 1;
  if (tau >= PS_OUT) return 0;
  const x = 3 * (2 * (tau - PS_IN) / (PS_OUT - PS_IN) - 1), t = 1 / (1 + 0.3275911 * Math.abs(x));
  const e = 0.5 * t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);     // erfc / 2 (Abramowitz and Stegun 7.1.26)
  return x >= 0 ? e : 1 - e;
}
/* the weights that interpolate at x (in steps from the first) among n even samples */
function psLagrange(x, n, out) {
  for (let j = 0; j < n; j++) { let l = 1; for (let m = 0; m < n; m++) if (m !== j) l *= (x - m) / (j - m); out[j] = l; }
}
/* the weights that share a wave at x among the PS_ORD directions about it: a sinc under Kaiser's window, which is flat up to
   PS_STEP radians a step; together 1, so the field at the particle's middle is exact */
const besI0 = x => { let s = 1, t = 1; for (let m = 1; m < 40; m++) { t *= (x / (2 * m)) ** 2; s += t; if (t < 1e-12 * s) break; } return s; };
function psShare(x, out) {
  const H = PS_ORD / 2, b = H * (Math.PI - PS_STEP);
  let s = 0;
  for (let j = 0; j < PS_ORD; j++) { const v = x - j, w = 1 - (v / H) ** 2; s += out[j] = w > 0 ? (Math.abs(v) < 1e-9 ? 1 : Math.sin(Math.PI * v) / (Math.PI * v)) * besI0(b * Math.sqrt(w)) : 0; }
  for (let j = 0; j < PS_ORD; j++) out[j] /= s;
}
// Gauss and Legendre's n points on [0, 1], kept
const psGauss = new Map();
function gauss01(n) {
  let G = psGauss.get(n);
  if (G) return G;
  G = { x: [], w: [] };
  for (let i = 0; i < n; i++) {
    let x = Math.cos(Math.PI * (i + 0.75) / (n + 0.5)), d = 1;
    for (let it = 0; it < 20; it++) { let a = 1, b = x; for (let m = 2; m <= n; m++) [a, b] = [b, ((2 * m - 1) * x * b - (m - 1) * a) / m]; d = n * (x * b - a) / (x * x - 1); const e = b / d; x -= e; if (Math.abs(e) < 1e-15) break; }
    G.x.push(0.5 - 0.5 * x); G.w.push(1 / ((1 - x * x) * d * d));
  }
  psGauss.set(n, G);
  return G;
}
/* The pupil on radii t (0 to 1 of the way to the rim, PS_CH numbers each) and angles, or null where it is not one smooth patch
   inside one smooth rim (a stop in its middle, corners, a step across it): then nothing here holds. Kept with the pupil. */
// X, Y, the exit's area per the entrance's, U (6), and over X and Y the gradient of U's own phase and of ln |U| and the phase's
// second derivatives (XX, XY, YY)
const PS_CH = 16;
function pupilPolar(P) {
  if (P._polar !== undefined) return P._polar;
  // (more radii for a pupil whose own phase, an aberration's, goes round more: up to about 300 radians from the middle out)
  let G = null;
  for (const NT of [40, 80, 160]) { G = polarOf(P, NT); if (!G || G.ok) break; }
  Object.defineProperty(P, '_polar', { value: G && G.ok ? G : null, enumerable: false, configurable: true });
  return P._polar;
}
function polarOf(P, NT) {
  const S = P.src;
  if (!S) return null;
  const NF = 96, cs = [], sn = [];
  for (let f = 0; f < NF; f++) { cs.push(Math.cos(2 * Math.PI * f / NF)); sn.push(Math.sin(2 * Math.PI * f / NF)); }
  if (!S.at(S.cx, S.cy)) return null;
  const lim = f => { let R = Math.min(PS_REACH / Math.hypot(cs[f] / S.wx, sn[f] / S.wy), S.er - Math.hypot(S.cx, S.cy)); if (Math.abs(cs[f]) > 1e-9) R = Math.min(R, (S.ex - Math.abs(S.cx)) / Math.abs(cs[f])); if (Math.abs(sn[f]) > 1e-9) R = Math.min(R, (S.ey - Math.abs(S.cy)) / Math.abs(sn[f])); return R; };
  const rim = f => {
    const R = lim(f), on = r => !!S.at(S.cx + r * cs[f], S.cy + r * sn[f]);
    if (on(R)) return null;
    let a = 0, b = R; for (let i = 0; i < 44; i++) { const m = 0.5 * (a + b); if (on(m)) a = m; else b = m; }
    return a;
  };
  const rims = cs.map((_, f) => rim(f));
  let RR;
  if (rims.every(r => r !== null)) RR = rims;
  else {
    // no rim, or one the light hardly reaches on one side: the light within what is clear all round
    let u = 1; rims.forEach((r, f) => { if (r !== null) u = Math.min(u, r / lim(f)); });
    if (u * PS_REACH < 3.4) return null;
    const R0 = PS_REACH * u * (1 - 1e-9), r0 = S.er - Math.hypot(S.cx, S.cy), ex = Math.min(R0 * S.wx, S.ex - Math.abs(S.cx), r0), ey = Math.min(R0 * S.wy, S.ey - Math.abs(S.cy), r0);
    if (Math.min(ex / S.wx, ey / S.wy) < 3) return null;
    RR = cs.map((c, f) => 1 / Math.hypot(c / ex, sn[f] / ey));
  }
  // radii: Chebyshev's, the rim one of them and the middle not
  const T = [], B = []; for (let j = 0; j < NT; j++) T.push(0.5 + 0.5 * Math.cos(2 * Math.PI * j / (2 * NT - 1)));
  for (let j = 0; j < NT; j++) { let b = 1; for (let m = 0; m < NT; m++) if (m !== j) b *= 4 * (T[j] - T[m]); B.push(1 / b); }
  const V = new Float64Array(NT * NF * PS_CH);
  let top = 0;
  for (let j = 0; j < NT; j++) for (let f = 0; f < NF; f++) {
    const q = S.at(S.cx + T[j] * RR[f] * cs[f], S.cy + T[j] * RR[f] * sn[f]);
    if (!q) return null;
    const o = (j * NF + f) * PS_CH;
    for (let c = 0; c < 9; c++) V[o + c] = q[c];
    let I = 0; for (let c = 3; c < 9; c++) I += q[c] * q[c];
    top = Math.max(top, I);
  }
  // derivatives: along t by the radii's polynomial, round by the angles' Fourier series
  const DT = new Float64Array(NT * NT), DF = new Float64Array(NF);
  for (let i = 0; i < NT; i++) { let s = 0; for (let j = 0; j < NT; j++) if (j !== i) { const d = B[j] / B[i] / (T[i] - T[j]); DT[i * NT + j] = d; s -= d; } DT[i * NT + i] = s; }
  for (let m = 1; m < NF; m++) DF[m] = 0.5 * (m % 2 ? -1 : 1) / Math.tan(Math.PI * m / NF);
  const dOf = (j, f, c) => { let a = 0, b = 0; for (let m = 0; m < NT; m++) a += DT[j * NT + m] * V[(m * NF + f) * PS_CH + c]; for (let m = 0; m < NF; m++) if (m !== f) b += DF[(f - m + NF) % NF] * V[(j * NF + m) * PS_CH + c]; return [a, b]; };
  const G = { NT, NF, T, B, V, RR, rimN: new Float64Array(2 * NF), top };
  const Mx = [];
  for (let j = 0; j < NT; j++) for (let f = 0; f < NF; f++) {
    const o = (j * NF + f) * PS_CH, X = dOf(j, f, 0), Y = dOf(j, f, 1);
    let I = 0, gt = 0, gf = 0, lt = 0, lf = 0;
    for (let c = 3; c < 9; c += 2) {
      const a = V[o + c], b = V[o + c + 1], A = dOf(j, f, c), D = dOf(j, f, c + 1);
      I += a * a + b * b; gt += a * D[0] - b * A[0]; gf += a * D[1] - b * A[1]; lt += a * A[0] + b * D[0]; lf += a * A[1] + b * D[1];
    }
    I += 1e-8 * top; gt /= I; gf /= I; lt /= I; lf /= I;
    const det = X[0] * Y[1] - X[1] * Y[0];
    V[o + 9] = (gt * Y[1] - gf * Y[0]) / det; V[o + 10] = (gf * X[0] - gt * X[1]) / det;
    V[o + 11] = (lt * Y[1] - lf * Y[0]) / det; V[o + 12] = (lf * X[0] - lt * X[1]) / det;
    if (j === 0) { G.rimN[2 * f] = Math.sign(det) * Y[1]; G.rimN[2 * f + 1] = -Math.sign(det) * X[1]; }
    if (j === 0) Mx.push(I);
  }
  G.rimTop = Math.sqrt(Math.max(...Mx) / top);
  // held against the pupil's own samples: a step in the light, a hole or a corner of the opening shows here
  const row = new Float64Array(PS_CH);
  let bad = 0, all = 0;
  for (let o = 0; o < P.n; o += 5) {
    const x = P.x0[o] - S.cx, y = P.y0[o] - S.cy, ph = Math.atan2(y, x), t = Math.hypot(x, y) / polarRim(G, ph);
    if (!(t < 1)) continue;
    polarAt(G, t, ph, row);
    // (each part's light, its field times the root of the area it fills)
    const w1 = Math.sqrt(row[2]), w0 = Math.sqrt(P.W[o] / P.dA);
    for (let c = 0; c < 6; c++) { bad += (row[3 + c] * w1 - P.U[c][o] * w0) ** 2; all += (P.U[c][o] * w0) ** 2; }
  }
  // (and the rim itself: every one of the samples' places inside it is lit)
  G.ok = bad < 1e-6 * all && !S.dark.some(([x, y]) => Math.hypot(x - S.cx, y - S.cy) < 0.999 * polarRim(G, Math.atan2(y - S.cy, x - S.cx)));
  if (G.ok) ownBend(G, dOf);
  return G;
}
/* the second derivatives of the light's own phase, from its gradient's */
function ownBend(G, dOf) {
  const { NT, NF, V } = G;
  for (let j = 0; j < NT; j++) for (let f = 0; f < NF; f++) {
    const o = (j * NF + f) * PS_CH, X = dOf(j, f, 0), Y = dOf(j, f, 1), gx = dOf(j, f, 9), gy = dOf(j, f, 10), det = X[0] * Y[1] - X[1] * Y[0];
    V[o + 13] = (gx[0] * Y[1] - gx[1] * Y[0]) / det;
    V[o + 14] = 0.5 * ((gx[1] * X[0] - gx[0] * X[1]) + (gy[0] * Y[1] - gy[1] * Y[0])) / det;
    V[o + 15] = (gy[1] * X[0] - gy[0] * X[1]) / det;
  }
}
function polarFoot(NF, ph, w) {
  const u = ((ph / (2 * Math.PI)) % 1 + 1) % 1 * NF, i = Math.floor(u) - 3;
  psLagrange(u - i, 8, w);
  return i + NF;
}
function polarRim(G, ph) { const w = [], i = polarFoot(G.NF, ph, w); let R = 0; for (let j = 0; j < 8; j++) R += w[j] * G.RR[(i + j) % G.NF]; return R; }
/* the pupil at radius t for every angle kept: NF rows of PS_CH */
function polarRing(G, t) {
  const { NT, NF, T, B, V } = G, out = new Float64Array(NF * PS_CH), hit = T.findIndex(v => v === t);
  if (hit >= 0) { out.set(V.subarray(hit * NF * PS_CH, (hit + 1) * NF * PS_CH)); return out; }
  let s = 0;
  for (let j = 0; j < NT; j++) { const l = B[j] / (t - T[j]), o = j * NF * PS_CH; s += l; for (let i = 0; i < out.length; i++) out[i] += l * V[o + i]; }
  for (let i = 0; i < out.length; i++) out[i] /= s;
  return out;
}
function ringAt(ring, NF, i, w, out) {
  out.fill(0);
  for (let j = 0; j < 8; j++) { const b = ((i + j) % NF) * PS_CH, l = w[j]; for (let c = 0; c < PS_CH; c++) out[c] += l * ring[b + c]; }
}
function polarAt(G, t, ph, out) { const w = [], i = polarFoot(G.NF, ph, w); ringAt(polarRing(G, t), G.NF, i, w, out); }

/* How far the phase of the pupil's own samples goes from one to the next at C (px, py across, pz along, mm) and over a particle
   of radius a about it, radians: [at C, over the particle]. Past half a turn the sum over them is not the field. */
export function pupilStep(P, px, py, pz, a = 0) {
  let g = 0, r0 = Infinity, top = 0;
  const d = P.pitch, n = P.n;
  for (let o = 0; o < n; o += 3) top = Math.max(top, P.U[0][o] ** 2 + P.U[1][o] ** 2 + P.U[2][o] ** 2 + P.U[3][o] ** 2);
  for (let o = 0; o < n; o += 3) {
    if (P.U[0][o] ** 2 + P.U[1][o] ** 2 + P.U[2][o] ** 2 + P.U[3][o] ** 2 < 1e-5 * top) continue;
    const X = P.X[o], Y = P.Y[o], ux = X - px, uy = Y - py, r = Math.sqrt(ux * ux + uy * uy + pz * pz);
    g = Math.max(g, Math.abs(ux / r - X / P.RHO[o]), Math.abs(uy / r - Y / P.RHO[o])); r0 = Math.min(r0, r);
  }
  return [P.k * g * d, P.k * a * d / r0];
}
/* A grid of directions that holds the angles A (angleOf's), fine enough for a particle k times whose radius (and its margin) is
   kEff; a plane wave shared among its directions; and those that got any, as waves */
function waveGrid(A, kEff) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of A) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const D = Math.min(0.1, PS_STEP / Math.max(kEff, 1e-9)), m = PS_ORD + 0.05 * Math.max(x1 - x0, y1 - y0) / D, nx = Math.ceil((x1 - x0) / D + 2 * m), ny = Math.ceil((y1 - y0) / D + 2 * m);
  return { D, x0: x0 - m * D, y0: y0 - m * D, nx, ny, E: new Float64Array(6 * nx * ny), wx: new Float64Array(PS_ORD), wy: new Float64Array(PS_ORD) };
}
function waveShare(lat, [x, y], e) {
  const u = (x - lat.x0) / lat.D, v = (y - lat.y0) / lat.D, i = clamp(Math.floor(u) - PS_ORD / 2 + 1, 0, lat.nx - PS_ORD), j = clamp(Math.floor(v) - PS_ORD / 2 + 1, 0, lat.ny - PS_ORD), E = lat.E;
  psShare(u - i, lat.wx); psShare(v - j, lat.wy);
  for (let m = 0; m < PS_ORD; m++) for (let n = 0; n < PS_ORD; n++) { const l = lat.wy[m] * lat.wx[n], o = 6 * ((j + m) * lat.nx + i + n); for (let c = 0; c < 6; c++) E[o + c] += l * e[c]; }
}
function wavesOf(lat, turn) {
  const d = [], E = [];
  for (let j = 0; j < lat.ny; j++) for (let i = 0; i < lat.nx; i++) {
    const e = Array.from(lat.E.subarray(6 * (j * lat.nx + i), 6 * (j * lat.nx + i) + 6));
    if (!e.some(v => v !== 0)) continue;
    if (turn) turn(e);
    const x = lat.x0 + i * lat.D, y = lat.y0 + j * lat.D, th = Math.hypot(x, y), s = th > 0 ? Math.sin(th) / th : 1;
    d.push([x * s, y * s, Math.cos(th)]); E.push(e);
  }
  return { n: d.length, d, E };
}
/* the samples Q's waves at C, gathered onto such a grid: for more of them than it has directions */
function samplesGathered(Q, px, py, pz, a) {
  const ka = Q.k * a, A = [], e = [0, 0, 0, 0, 0, 0];
  for (let o = 0; o < Q.n; o++) A.push(angleOf(px - Q.X[o], py - Q.Y[o], pz));
  const lat = waveGrid(A, ka > 0 ? ka + 4 * Math.cbrt(ka) : 0);
  for (let o = 0; o < Q.n; o++) {
    const w1 = { X: Q.X.subarray(o, o + 1), Y: Q.Y.subarray(o, o + 1), W: Q.W.subarray(o, o + 1), RHO: Q.RHO.subarray(o, o + 1), U: Q.U.map(u => u.subarray(o, o + 1)), n: 1, k: Q.k, lamM: Q.lamM, Rf: Q.Rf };
    const t = vfAt(w1, px, py, pz);
    waveShare(lat, A[o], t); for (let c = 0; c < 6; c++) e[c] += t[c];
  }
  return { e, count: Q.n, ...wavesOf(lat) };
}
/* The field at C, as vfAt gives it, and with want.waves the plane waves it is made of over a particle of radius want.a (mm)
   there: { e, count, n, d, E }, in the beam's frame, count the points it took; null where the pupil is not one smooth patch,
   or it would take too long. */
export function pupilSum(P, px, py, pz, want = {}) {
  const G = pupilPolar(P);
  if (!G || !(pz > 0)) return null;
  const { NF } = G, { k, lamM, Rf } = P, ka = want.waves ? k * (want.a || 0) : 0, kEff = ka > 0 ? ka + 4 * Math.cbrt(ka) : 0;
  const row = new Float64Array(PS_CH), wf = new Float64Array(8), e = [0, 0, 0, 0, 0, 0];
  const size = Math.min(P.src.wx, P.src.wy);           // over which the light on the pupil changes
  // the phase at a point of the pupil: [value, its gradient (2), its size less what the particle's own reach takes, its curvature]
  const ph = [0, 0, 0, 0, 0, 0, 0];
  const phase = q => {
    const X = q[0], Y = q[1], ux = X - px, uy = Y - py, r2 = ux * ux + uy * uy + pz * pz, r = Math.sqrt(r2), rho = Math.sqrt(X * X + Y * Y + Rf * Rf);
    const a = ux / r, b = uy / r, c = X / rho, d = Y / rho, gx = -k * (a - c) + q[9], gy = -k * (b - d) + q[10];
    const h11 = q[13] - k * ((1 - a * a) / r - (1 - c * c) / rho), h12 = q[14] - k * (-a * b / r + c * d / rho), h22 = q[15] - k * ((1 - b * b) / r - (1 - d * d) / rho);
    ph[0] = -k * (r - rho); ph[1] = gx; ph[2] = gy; ph[3] = Math.max(0, Math.sqrt(gx * gx + gy * gy) - kEff / r); ph[4] = Math.sqrt(h11 * h11 + 2 * h12 * h12 + h22 * h22); ph[5] = r;
    // (-i A' / A's part past 1: div(A grad phi / G^2) / A, the light's own fall and the wavelets' with it)
    const G2 = gx * gx + gy * gy;
    ph[6] = ((q[11] - 2 * a / r) * gx + (q[12] - 2 * b / r) * gy + h11 + h22 - 2 * (gx * gx * h11 + 2 * gx * gy * h12 + gy * gy * h22) / G2) / G2;
    return ph;
  };
  const tauOf = (g, h) => g * g / (2 * h + 5 * g / size);
  // the grid of directions: an angle from the axis and round it, as the two numbers angle cos, angle sin
  let lat = null, raw = null;
  const lattice = () => {
    const A = [];
    for (let j = 0; j < G.NT; j += 3) for (let f = 0; f < NF; f += 2) { const o = (j * NF + f) * PS_CH; A.push(angleOf(px - G.V[o], py - G.V[o + 1], pz)); }
    lat = waveGrid(A, kEff);
  };
  // one part of the pupil, weighed: q its light, amp its area and weight, p its phase
  const add = (q, r, p, amp) => {
    const w = amp * pz / (r * r) / lamM, c = Math.cos(p) * w, s = Math.sin(p) * w;
    const a0 = q[3] * c - q[4] * s, a1 = q[3] * s + q[4] * c, a2 = q[5] * c - q[6] * s, a3 = q[5] * s + q[6] * c, a4 = q[7] * c - q[8] * s, a5 = q[7] * s + q[8] * c;
    e[0] += a0; e[1] += a1; e[2] += a2; e[3] += a3; e[4] += a4; e[5] += a5;
    if (raw) { const x = px - q[0], y = py - q[1]; raw.d.push([x / r, y / r, pz / r]); raw.E.push([a0, a1, a2, a3, a4, a5]); }
    if (!lat) return;
    waveShare(lat, angleOf(px - q[0], py - q[1], pz), [a0, a1, a2, a3, a4, a5]);
  };
  // ---- the pupil itself, a patch at a time, halved until the phase goes no more than PS_SPAN radians across one
  const rings = new Map(), ring = t => { let R = rings.get(t); if (!R) { if (rings.size > 4000) rings.clear(); rings.set(t, R = polarRing(G, t)); } return R; };
  let count = 0;
  const { x: px10, w: pw10 } = gauss01(PS_NQ);
  const patch = (t0, t1, f0, f1, depth) => {
    // the phase's reach over it, from nine points
    let gt = 0, gf = 0, tau = Infinity, big = 0;
    const tm = 0.5 * (t0 + t1), fm = 0.5 * (f0 + f1), pts = [];
    for (const t of [t0, tm, t1]) for (const f of [f0, fm, f1]) { const i = polarFoot(NF, f, wf); ringAt(ring(t), NF, i, wf, row); phase(row); pts.push([row[0], row[1], ph[1], ph[2], ph[3], ph[4], ph[5]]); }
    const X = (a, b, m) => Math.abs((pts[b][0] - pts[a][0]) * pts[m][2] + (pts[b][1] - pts[a][1]) * pts[m][3]) + (Math.hypot(pts[b][0] - pts[a][0], pts[b][1] - pts[a][1])) * kEff / pts[m][6];
    for (let a = 0; a < 3; a++) for (const m of [0, 1, 2]) { gt = Math.max(gt, X(a, 6 + a, 3 * m + a)); gf = Math.max(gf, X(3 * a, 3 * a + 2, 3 * a + m)); }
    // the least the phase turns in it: from the middle's, less what its curvature can take off on the way to a corner
    const half = Math.max(...pts.map(p => Math.hypot(p[0] - pts[4][0], p[1] - pts[4][1]))), h = 1.5 * Math.max(...pts.map(p => p[5]));
    big = Math.max(0, pts[4][4] - 1.2 * h * half); tau = tauOf(big, h);
    if (tau >= PS_OUT) return;
    const st = gt > PS_SPAN || t1 - t0 > 0.13, sf = gf > PS_SPAN || f1 - f0 > 0.4;
    if ((st || sf) && depth < 30) {
      const ts = st ? [t0, tm, t1] : [t0, t1], fs = sf ? [f0, fm, f1] : [f0, f1];
      for (let a = 0; a + 1 < ts.length; a++) for (let b = 0; b + 1 < fs.length; b++) patch(ts[a], ts[a + 1], fs[b], fs[b + 1], depth + 1);
      return;
    }
    count += PS_NQ * PS_NQ;
    if (count > PS_TOP) return;
    for (let b = 0; b < PS_NQ; b++) {
      const f = f0 + px10[b] * (f1 - f0), i = polarFoot(NF, f, wf), R2 = polarRim(G, f) ** 2 * pw10[b] * (f1 - f0) * (t1 - t0);
      for (let a = 0; a < PS_NQ; a++) {
        const t = t0 + px10[a] * (t1 - t0);
        ringAt(ring(t), NF, i, wf, row); phase(row);
        const w = psWindow(tauOf(ph[3], ph[4]));
        if (w > 0) add(row, ph[5], ph[0], w * R2 * t * pw10[a] * row[2]);
      }
    }
  };
  // near the focus: how far the phase goes along a radius and round a ring, and the points that takes
  let St = 0, Sf = 0, whole = true;
  for (let j = 0; j < G.NT; j++) for (let f = 0; f < NF; f += 2) {
    const o = j * NF + f, V = G.V;
    for (let c = 0; c < PS_CH; c++) row[c] = V[o * PS_CH + c];
    phase(row);
    if (tauOf(ph[3], ph[4]) > PS_IN) whole = false;
    const X = row[0], Y = row[1], q = (j * NF + (f + 1) % NF) * PS_CH, h = 2 * Math.PI / NF, xf = (V[q] - X) / h, yf = (V[q + 1] - Y) / h, g = kEff / ph[5], t = Math.max(G.T[j], 0.05);
    St = Math.max(St, (Math.abs(ph[1] * X + ph[2] * Y) + g * Math.hypot(X, Y)) / t); Sf = Math.max(Sf, Math.abs(ph[1] * xf + ph[2] * yf) + g * Math.hypot(xf, yf));
  }
  const nt = Math.ceil((St / 2 + 24) / 4) * 4, nf = Math.ceil((Sf + 3 * Math.cbrt(Sf) + 20) / 8) * 8;
  if (whole && nt <= 160 && nt * nf <= PS_RINGS) {
    // (the waves themselves, unless the grid of directions holds fewer)
    if (want.waves) { lattice(); if (nt * nf <= Math.max(1500, lat.nx * lat.ny)) { lat = null; raw = { d: [], E: [] }; } }
    const Q = gauss01(nt), h = 2 * Math.PI / nf, foot = [];
    for (let m = 0; m < nf; m++) { const w = []; foot.push([polarFoot(NF, m * h, w), w, polarRim(G, m * h) ** 2 * h]); }
    for (let a = 0; a < nt; a++) { const R = polarRing(G, Q.x[a]); for (const [i, w, A] of foot) { ringAt(R, NF, i, w, row); phase(row); add(row, ph[5], ph[0], A * Q.w[a] * Q.x[a] * row[2]); } }
    count = nt * nf;
  } else { if (want.waves) lattice(); patch(0, 1, 0, 2 * Math.PI, 0); }
  if (count > PS_TOP) return null;
  // ---- its rim, where the window has left some of it out
  if (!whole && G.rimTop > 1e-6) {
    const R1 = ring(1);
    let g = 0; for (let f = 0; f < NF; f++) { ringAt(R1, NF, f, [1, 0, 0, 0, 0, 0, 0, 0], row); phase(row); g = Math.max(g, (Math.hypot(ph[1], ph[2]) + kEff / ph[5]) * Math.hypot(G.rimN[2 * f], G.rimN[2 * f + 1])); }
    const N = Math.max(4 * NF, Math.ceil(2.6 * g)), h = 2 * Math.PI / N;
    if (N > PS_TOP) return null;
    count += N;
    for (let m = 0; m < N; m++) {
      const i = polarFoot(NF, m * h, wf);
      ringAt(R1, NF, i, wf, row); phase(row);
      const w = psWindow(tauOf(ph[3], ph[4]));
      if (w >= 1) continue;
      let nx = 0, ny = 0; for (let j = 0; j < 8; j++) { const o = 2 * ((i + j) % NF); nx += wf[j] * G.rimN[o]; ny += wf[j] * G.rimN[o + 1]; }
      // (the window's own slope along the phase's gradient, from either side)
      const G2 = ph[1] * ph[1] + ph[2] * ph[2], g1 = Math.sqrt(G2), r = ph[5], p = ph[0], c = (1 - w) * h * (ph[1] * nx + ph[2] * ny) / G2;
      let im = c * ph[6];
      if (w > 0) {
        const X = row[0], Y = row[1], st = 1e-4 * size, ax = ph[1] / g1 * st, ay = ph[2] / g1 * st;
        row[0] = X + ax; row[1] = Y + ay; phase(row); const w1 = psWindow(tauOf(ph[3], ph[4]));
        row[0] = X - ax; row[1] = Y - ay; phase(row); const w2 = psWindow(tauOf(ph[3], ph[4]));
        row[0] = X; row[1] = Y;
        im -= c / (1 - w) * (w1 - w2) / (2 * st * g1);
      }
      if (c !== 0 || im !== 0) add(row, r, p - Math.PI / 2 + Math.atan2(im, c), Math.hypot(c, im));
    }
  }
  // i and the phase of the sphere's own path, e^{-ik Rf}, as vfAt
  const c0 = Math.cos(Math.PI / 2 - k * Rf), s0 = Math.sin(Math.PI / 2 - k * Rf), turn = (A, o) => { for (let m = 0; m < 6; m += 2) { const a = A[o + m], b = A[o + m + 1]; A[o + m] = a * c0 - b * s0; A[o + m + 1] = a * s0 + b * c0; } };
  turn(e, 0);
  const out = { e, count };
  if (raw) { raw.E.forEach(E => turn(E, 0)); Object.assign(out, { n: raw.d.length, d: raw.d, E: raw.E }); }
  if (lat) Object.assign(out, wavesOf(lat, E => turn(E, 0)));
  return out;
}
/* The same pupil's samples M across, for one that is not a smooth patch: kept with it, the last few */
function pupilFine(P, M) {
  if (!P._fine) Object.defineProperty(P, '_fine', { value: new Map(), enumerable: false });
  let Q = P._fine.get(M);
  if (Q) return Q;
  const { hx, hy, at } = P.src, dA = (2 * hx / M) * (2 * hy / M), L = [];
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const q = at(-hx + (i + 0.5) * 2 * hx / M, -hy + (j + 0.5) * 2 * hy / M, true); if (q) L.push(q); }
  const col = f => Float64Array.from(L, f);
  Q = Object.assign({}, P, { X: col(q => q[0]), Y: col(q => q[1]), W: col(q => q[2] * dA), U: [3, 4, 5, 6, 7, 8].map(c => col(q => q[c])), RHO: col(q => Math.sqrt(q[0] * q[0] + q[1] * q[1] + P.Rf * P.Rf)), n: L.length, pitch: P.pitch * P.M / M, dA, M });
  if (P._fine.size > 2) P._fine.clear();
  P._fine.set(M, Q);
  return Q;
}
/* How to take the light of a pupil at C, for a particle of radius a there (mm), with the plane waves it is made of or the field
   alone: { grids: [[samples, share]…], sum, b, coarse }. Its own samples where they follow the phase, both at C and across
   the particle; for a wider particle more of them; and pupilSum's (share b, the grids' 1 - b) where C is so far from the
   focus that they do not. Each shades into the next over the steps in PS_NEAR and PS_BODY, so nothing jumps. Where the pupil
   is no smooth patch it is samples throughout, and coarse says that even PS_FINE across do not follow the phase. */
const PS_NEAR = [0.25, 0.75], PS_BODY = [3.6, 4.4], PS_FINE = 384;
const psShade = (v, [a, b]) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
export function pupilTake(P, px, py, pz, a, waves) {
  const [s, w] = pupilStep(P, px, py, pz, a), b = psShade(s, PS_NEAR), more = f => { const M = Math.ceil(P.M * f / 32) * 32; return M > P.M ? pupilFine(P, Math.min(PS_FINE, M)) : P; };
  const sum = b > 0 ? pupilSum(P, px, py, pz, { waves, a }) : null;
  if (b > 0 && !sum) {
    const f = Math.max(s / PS_NEAR[1], w / PS_BODY[0]), Q = more(f), coarse = f * P.M > PS_FINE;
    return waves && Q.n > 4000 ? { grids: [], sum: samplesGathered(Q, px, py, pz, a), b: 1, coarse } : { grids: [[Q, 1]], sum: null, b: 0, coarse };
  }
  const v = psShade(w, PS_BODY), grids = [];
  if (b < 1) { if (v < 1) grids.push([P, (1 - b) * (1 - v)]); if (v > 0) grids.push([more(w / PS_BODY[0]), (1 - b) * v]); }
  return { grids, sum, b, coarse: b < 1 && w / PS_BODY[0] * P.M > PS_FINE };
}
/* vfAt, at any distance from the focus */
export function vfFar(P, px, py, pz) {
  const T = pupilTake(P, px, py, pz, 0, false), e = [0, 0, 0, 0, 0, 0];
  if (T.sum) T.sum.e.forEach((v, i) => { e[i] += T.b * v; });
  for (const [Q, share] of T.grids) vfAt(Q, px, py, pz).forEach((v, i) => { e[i] += share * v; });
  return e;
}
/* a direction (unnormalised, its z up) as its angle from z along x and along y */
function angleOf(x, y, z) { const s = Math.hypot(x, y), t = s > 0 ? Math.atan2(s, z) / s : 1 / z; return [x * t, y * t]; }
