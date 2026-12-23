import { faceAmps, mirrorAmps } from '../../../shared/core/face-pol.js';
import { PROTECTED } from '../../../shared/core/coatings.js';
import { absorbAt } from '../core/glass.js';
import { aimRay, lensLaunch, traceRay } from './lens-engine.js';
import { cabs2, cmul, cross3, dot3, unit3 } from '../../../shared/core/numeric.js';
import { mirrorCoatAmps } from '../core/mirror-coat.js';

/* ==========================================================================
   Polarisation through a lens design
   Each ray carries a 3 x 3 complex matrix (a polarisation ray trace): at each face, with k the ray's direction either
   side, s square to the plane of incidence and p = k x s on each side,
       P_face = τs s sᵀ + τp p' pᵀ + k' kᵀ,
   τ the face's power-normalised amplitude for s and p, the very numbers the bench's rays take (core/face-pol.js: a
   bare face by Fresnel, a thin-film stack by its characteristic matrix with its phase, a coating known by its
   reflectance passing 1 - R). A mirror reflects its reflectance, s with -√R and p with +√R here (the bench's -√R
   for both, in its parity convention). The glass between faces takes exp(-α L / 2) of the amplitude, α its absorption.
   The product over the faces, between the ray's directions in object and image space, is read as a Jones matrix
   in the bases x and y each side (the double-pole basis: the axis's x turned along the great circle to the ray): its transmission for any polarisation in, its
   diattenuation (from the eigenvalues of J†J) and its retardance (from the unitary part of its polar decomposition).
   ========================================================================== */

/* 3 x 3 complex matrices, row-major, [re, im] pairs */
const plEye = () => Array.from({ length: 9 }, (_, k) => [k % 4 === 0 ? 1 : 0, 0]);
const plMul = (A, B) => { const C = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let re = 0, im = 0; for (let k = 0; k < 3; k++) { const a = A[i * 3 + k], b = B[k * 3 + j]; re += a[0] * b[0] - a[1] * b[1]; im += a[0] * b[1] + a[1] * b[0]; } C.push([re, im]); } return C; };
const plMv = (A, v) => [0, 1, 2].map(i => { let re = 0, im = 0; for (let k = 0; k < 3; k++) { const a = A[i * 3 + k], b = v[k]; re += a[0] * b[0] - a[1] * b[1]; im += a[0] * b[1] + a[1] * b[0]; } return [re, im]; });
// the face's matrix: τs s sᵀ + τp p' pᵀ + k' kᵀ
function faceMatrix(kIn, kOut, nrm, ts, tp) {
  let s = cross3(kIn, nrm);
  if (Math.hypot(s[0], s[1], s[2]) < 1e-9) s = cross3(kIn, Math.abs(kIn[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
  s = unit3(s);
  const p = cross3(kIn, s), q = cross3(kOut, s), P = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) P.push([ts[0] * s[i] * s[j] + tp[0] * q[i] * p[j] + kOut[i] * kIn[j], ts[1] * s[i] * s[j] + tp[1] * q[i] * p[j]]);
  return P;
}
/* the polarisation trace of one ray, field th (radians), pupil point (px, py): its Jones matrix and each face's share */
export function polRay(S, P, coats, th, px, py) {
  const ab = aimRay(S, th, px, py);
  if (!ab) return null;
  const R = lensLaunch(S, th, ab[0], ab[1], new Float64Array(8)), k0 = [R[3], R[4], R[5]], rec = [];
  traceRay(S, R, 0, S.N - 1, false, rec);
  if (R[7] !== 0) return null;
  let Mx = plEye();
  const faces = [];
  for (let i = 0; i < S.N; i++) {
    const r = rec[i];
    let ts, tp, Rs, Rp;
    const c1 = Math.abs(dot3(r.kIn, r.n));
    // the face's amplitudes as the bench takes them (core/face-pol.js); this trace's p is k × s on each side, not the
    // bench's parity convention, so a reflection's p is the bench's turned over
    const c = coats && coats[i];
    // (a mirror with a coating of layers, a bench mirror's protected metal or stack: its own amplitudes, core/mirror-coat.js)
    // (a lens face with a protected metal: its layers, met from the glass when the light is in the glass)
    if (r.mirror) { const F = c && c.mode === 'stack' ? mirrorCoatAmps(c, Math.min(1, c1) || 1, S.nm, false) : c && c.mode === 'mirror' && PROTECTED[c.metal] ? faceAmps({ coat: c }, r.nIn, 1, Math.min(1, c1) || 1, S.nm) : mirrorAmps(c && c.mode === 'mirror' ? c.R / 100 : 1, false); ts = F.rs; tp = [-F.rp[0], -F.rp[1]]; Rs = Rp = cabs2(F.rs); }
    else { const F = faceAmps({ coat: c }, r.nIn, r.nOut, Math.min(1, c1), S.nm); ts = F.ts; tp = F.tp; Rs = cabs2(F.rs); Rp = cabs2(F.rp); }
    // the glass after this face, up to the next: its absorption over the ray's path in it
    let a = 1;
    if (i < S.N - 1 && P.materials[i]) { const al = absorbAt(P.materials[i], S.nm); if (al > 0) { const q = rec[i + 1].at, o = r.at; a = Math.exp(-al * Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]) / 2); } }
    Mx = plMul(faceMatrix(r.kIn, r.kOut, r.n, [ts[0] * a, ts[1] * a], [tp[0] * a, tp[1] * a]), Mx);
    faces.push({ T: (cabs2(ts) + cabs2(tp)) / 2, Ts: cabs2(ts), Tp: cabs2(tp), Rs, Rp, absorbed: 1 - a * a, mirror: r.mirror });
  }
  // each side's x and y: the axis's own (the image's, after a fold) turned along the great circle from the axis to the
  // ray (the double-pole basis: round about the axis, and an ideal lens's matrix the identity)
  const kN = rec[S.N - 1].kOut, I = S.img || { e1: [1, 0, 0], d: [0, 0, 1] };
  const basis = (k, ex, ez) => {
    const w = cross3(ez, k), c = dot3(ez, k), wx = cross3(w, ex), wwx = cross3(w, wx), f = 1 / (1 + c);
    const x = unit3([ex[0] + wx[0] + wwx[0] * f, ex[1] + wx[1] + wwx[1] * f, ex[2] + wx[2] + wwx[2] * f]);
    return [x, cross3(k, x)];
  };
  const [xi, yi] = basis(k0, [1, 0, 0], [0, 0, 1]), [xo, yo] = basis(kN, I.e1, I.d);
  const cvec = v => v.map(c => [c, 0]), cdot = (u, w) => [u[0] * w[0][0] + u[1] * w[1][0] + u[2] * w[2][0], u[0] * w[0][1] + u[1] * w[1][1] + u[2] * w[2][1]];
  const Px = plMv(Mx, cvec(xi)), Py = plMv(Mx, cvec(yi));
  const J = [cdot(xo, Px), cdot(xo, Py), cdot(yo, Px), cdot(yo, Py)];
  return { px, py, J, faces, x: R[0], y: R[1] };
}

/* what a Jones matrix does: transmission for a polarisation in (or unpolarised), diattenuation, retardance (radians) */
export function jonesFigures(J, E) {
  const [a, b, c, d] = J;
  // J†J: Hermitian [[p, q], [q*, r]]
  const p = cabs2(a) + cabs2(c), r = cabs2(b) + cabs2(d);
  const q = [a[0] * b[0] + a[1] * b[1] + c[0] * d[0] + c[1] * d[1], a[0] * b[1] - a[1] * b[0] + c[0] * d[1] - c[1] * d[0]];
  const tr = p + r, det = p * r - cabs2(q), disc = Math.sqrt(Math.max(0, tr * tr / 4 - det)), lmax = tr / 2 + disc, lmin = Math.max(0, tr / 2 - disc);
  const D = lmax + lmin > 0 ? (lmax - lmin) / (lmax + lmin) : 0;
  // the unitary part U = J H⁻¹, H = √(J†J) = (J†J + √det I) / √(tr + 2√det)
  const sd = Math.sqrt(Math.max(0, det)), k = Math.sqrt(tr + 2 * sd);
  let ret = 0;
  if (sd > 1e-30 && k > 0) {
    // H = [[h11, h12], [h12*, h22]]; H⁻¹ = [[h22, -h12], [-h12*, h11]] / det H, det H = sd (as √det(J†J))
    const h11 = (p + sd) / k, h22 = (r + sd) / k, h12 = [q[0] / k, q[1] / k], dh = h11 * h22 - cabs2(h12);
    const i11 = [h22 / dh, 0], i12 = [-h12[0] / dh, -h12[1] / dh], i21 = [-h12[0] / dh, h12[1] / dh], i22 = [h11 / dh, 0];
    const u11 = [cmul(a, i11)[0] + cmul(b, i21)[0], cmul(a, i11)[1] + cmul(b, i21)[1]], u22 = [cmul(c, i12)[0] + cmul(d, i22)[0], cmul(c, i12)[1] + cmul(d, i22)[1]];
    const trU = Math.hypot(u11[0] + u22[0], u11[1] + u22[1]);
    ret = 2 * Math.acos(Math.min(1, trU / 2));
  }
  let T = tr / 2, out = null;
  if (E) {
    const ex = [cmul(a, E[0])[0] + cmul(b, E[1])[0], cmul(a, E[0])[1] + cmul(b, E[1])[1]], ey = [cmul(c, E[0])[0] + cmul(d, E[1])[0], cmul(c, E[0])[1] + cmul(d, E[1])[1]];
    T = cabs2(ex) + cabs2(ey);
    // the polarisation out: its Stokes parameters, the ellipse's tilt and ellipticity
    const S0 = T, S1 = cabs2(ex) - cabs2(ey), S2 = 2 * (ex[0] * ey[0] + ex[1] * ey[1]), S3 = 2 * (ex[0] * ey[1] - ex[1] * ey[0]);
    out = { ex, ey, psi: 0.5 * Math.atan2(S2, S1), chi: S0 > 0 ? 0.5 * Math.asin(Math.max(-1, Math.min(1, S3 / S0))) : 0 };
  }
  return { T, D, ret, out, Tmax: lmax, Tmin: lmin };
}
export const POL_IN = {
  none: null, x: [[1, 0], [0, 0]], y: [[0, 0], [1, 0]], d45: [[Math.SQRT1_2, 0], [Math.SQRT1_2, 0]], rcp: [[Math.SQRT1_2, 0], [0, -Math.SQRT1_2]],
};
/* a field's polarisation over the pupil: an n x n grid of rays at wavelength wi, polarisation in pin (POL_IN's key);
   each ray's figures, their means over the rays that reach the image, and each face's mean share */
export function polAnalysis(A, coats, deg, wi, pin, n) {
  n = n || 21;
  const S = A.S[wi === undefined ? A.c.primary : wi], E = POL_IN[pin || 'none'] || null, th = deg * Math.PI / 180, grid = [];
  let sT = 0, sD = 0, sR = 0, cnt = 0, inside = 0;
  const faces = Array.from({ length: S.N }, () => ({ T: 0, Ts: 0, Tp: 0, absorbed: 0, R: 0 }));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const px = -1 + (2 * i + 1) / n, py = -1 + (2 * j + 1) / n;
    if (px * px + py * py > 1) { grid.push(null); continue; }
    inside++;
    const r = polRay(S, A.P, coats, th, px, py);
    if (!r) { grid.push(null); continue; }
    const f = jonesFigures(r.J, E);
    grid.push(Object.assign({ px, py }, f));
    sT += f.T; sD += f.D; sR += f.ret; cnt++;
    r.faces.forEach((q, k) => { const F = faces[k]; F.T += q.T; F.Ts += q.Ts; F.Tp += q.Tp; F.absorbed += q.absorbed; F.R += (q.Rs + q.Rp) / 2; });
  }
  faces.forEach(F => { for (const k in F) F[k] /= cnt || 1; });
  return { deg, nm: S.nm, n, grid, pin: pin || 'none', T: cnt ? sT / cnt : NaN, D: cnt ? sD / cnt : NaN, ret: cnt ? sR / cnt : NaN, reach: inside ? cnt / inside : 0, faces };
}
