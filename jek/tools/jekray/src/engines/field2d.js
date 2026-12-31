import { JONES_TYPES, linesPerMm } from '../core/modulators.js';
import { hermite } from '../core/pulses.js';
import { sinCosTo } from '../core/special.js';
import { MASK_EDGE_SHARE, maskFootprint, maskFootprintRow, maskJumps, maskBar, maskOpenings, maskResets, maskRows, stopBlades } from '../core/mask.js';
import { SPREAD_M2, popInside, popInvR, popPhiExact, popPhiPar, popW } from './field.js';
import { jonesOf, polCoeff, polMatrixTo, polUnitTo } from './polarisation.js';
import { beamAxes, popScreen } from './phase-screen.js';
import { zOf } from './trace.js';
import { popClear, popRimOff } from './beam-tree.js';
import { fieldWasm } from './field-wasm.js';
import { fieldGpu, gpuAt, gpuCutsAsk, gpuDown, gpuPropagate, gpuScale, gpuSlopes, gpuStats, gpuSums, gpuSurface, gpuUp } from './field-gpu.js';

/* ---------- The separable two-dimensional field ----------
   The Fresnel kernel is a product of an x part and a y part, so each axis keeps its own
   pilot (and so its own waist, grid spacing and choice of near- or far-field step): an
   astigmatic beam focuses in x and y at different places without the grid blowing up.
   Free space is paraxial here; the round engine keeps the exact angular spectrum. */
const fftTables = new Map();
function fftTable(n) {
  if (fftTables.has(n)) return fftTables.get(n);
  const c = new Float64Array(n / 2), s = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(2 * Math.PI * i / n); s[i] = Math.sin(2 * Math.PI * i / n); }
  const rev = new Uint32Array(n);
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; rev[i] = j; }
  const T = { c, s, rev };
  fftTables.set(n, T);
  return T;
}
/* In place, unnormalised; sign +1 is the e^{+2 pi i mn/N} direction */
export function fft(re, im, sign) {
  const n = re.length, { c, s, rev } = fftTable(n);
  for (let i = 1; i < n; i++) { const j = rev[i]; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, step = n / len;
    // each twiddle once a stage, then every butterfly that uses it
    for (let k = 0; k < half; k++) {
      const wr = c[k * step], wi = sign * s[k * step];
      for (let a = k; a < n; a += len) {
        const b = a + half;
        const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  }
}
/* Centred DFT, X_m = sum_n x_n e^{sign 2 pi i (m - N/2)(n - N/2)/N}, for N a multiple of 4 */
export function cdft(re, im, sign) {
  const n = re.length;
  for (let i = 1; i < n; i += 2) { re[i] = -re[i]; im[i] = -im[i]; }
  fft(re, im, sign);
  for (let i = 1; i < n; i += 2) { re[i] = -re[i]; im[i] = -im[i]; }
}
export const cmulPhase = (re, im, i, ph, a) => {
  const c = Math.cos(ph) * a, s = Math.sin(ph) * a, x = re[i] * c - im[i] * s;
  im[i] = re[i] * s + im[i] * c; re[i] = x;
};
/* sqrt(i / (lam d)), the one-axis share of the Fresnel prefactor */
const fresnelPre = (lam, d) => [d > 0 ? Math.PI / 4 : -Math.PI / 4, 1 / Math.sqrt(lam * Math.abs(d))];

/* One axis of a line, as a plan: what is done to every line alike (transforms, reversals, and
   phase factors, each sample's cos and sin times its amplitude, worked out once), and the new
   state. A field's step moves all N of its lines the same way, so the factors are worked out
   once a step rather than once a line. st = { d: spacing, z: past the waist, zR }. */
function planMul(n, phAt, ampAt, c0, qa) {
  // (the factors worked out when first asked for; c0 + qa (m - n/2)^2 is the same phase, for the graphics card's own
  // working of it: see gpuCutsAsk)
  let c = null, s = null;
  const fill = () => {
    c = new Float64Array(n); s = new Float64Array(n);
    for (let m = 0; m < n; m++) { const ph = phAt(m), a = ampAt; c[m] = Math.cos(ph) * a; s[m] = Math.sin(ph) * a; }
  };
  return { op: 'mul', amp: ampAt, c0, qa, get c() { if (!c) fill(); return c; }, get s() { if (!s) fill(); return s; } };
}
function axisASPlan(ops, n, st, dist, lam) {
  ops.push({ op: 'dft', sign: -1 });
  const df = 1 / (n * st.d);
  ops.push(planMul(n, m => { const fm = (m - n / 2) * df; return Math.PI * lam * dist * fm * fm; }, 1 / n, 0, Math.PI * lam * dist * df * df));
  ops.push({ op: 'dft', sign: 1 });
  return { d: st.d, z: st.z + dist, zR: st.zR };
}
function axisToWaistPlan(ops, n, st, lam, k) {          // sphere at z, to the waist plane
  const d = -st.z;
  ops.push({ op: 'dft', sign: 1 });
  if (d < 0) ops.push({ op: 'rev' });
  const dW = lam * Math.abs(d) / (n * st.d);
  const [p0, a0] = fresnelPre(lam, d);
  ops.push(planMul(n, m => { const r = (m - n / 2) * dW; return p0 - k * r * r / (2 * d); }, a0 * st.d, p0, -k * dW * dW / (2 * d)));
  return { d: dW, z: 0, zR: st.zR };
}
function axisFromWaistPlan(ops, n, st, z2, lam, k) {    // waist plane, to a sphere at z2
  ops.push(planMul(n, i => { const x = (i - n / 2) * st.d; return -k * x * x / (2 * z2); }, 1, 0, -k * st.d * st.d / (2 * z2)));
  ops.push({ op: 'dft', sign: 1 });
  if (z2 < 0) ops.push({ op: 'rev' });
  const [p0, a0] = fresnelPre(lam, z2);
  ops.push(planMul(n, () => p0, a0 * st.d, p0, 0));
  return { d: lam * Math.abs(z2) / (n * st.d), z: z2, zR: st.zR };
}
function reverseLine(re, im) {
  const n = re.length;
  for (let m = 1; m < n / 2; m++) {
    const a = m, b = n - m;
    let t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t;
  }
}
/* A line fresh from an edge, whose samples were chosen to hold the edge's light as far as the next
   surface (st.as, see popSurface2), goes there on those samples, whatever its pilot says of near
   and far: a far-field step's grid is as wide as the angles the samples carry and no wider, so
   the light an edge off to one side sends out at the steepest of them would land past its end. */
const axisHeld = (st, t) => st.as > 0 && t > 0 && t <= st.as * (1 + 1e-12) && popInside(st.z, st.zR);
/* Moving a line a distance t along the beam, steps chosen from its own pilot: { ops, st } (st.sub, how finely the line
   is to be read between its samples, goes with it: see SLIT_SUB) */
function axisPlan(n, st, t, lam, k) {
  const P = axisSteps(n, st, t, lam, k);
  if (st.sub) P.st.sub = st.sub;
  return P;
}
function axisSteps(n, st, t, lam, k) {
  const ops = [], z2 = st.z + t;
  const in1 = popInside(st.z, st.zR), in2 = popInside(z2, st.zR);
  if (in1 && in2) return { ops, st: axisASPlan(ops, n, st, t, lam) };
  if (axisHeld(st, t)) {
    // past the pilot's near field the line is kept against its reference sphere: taken off here
    const S = axisASPlan(ops, n, st, t, lam);
    ops.push(planMul(n, i => { const x = (i - n / 2) * S.d; return k * x * x / (2 * z2); }, 1, 0, k * S.d * S.d / (2 * z2)));
    return { ops, st: S };
  }
  const W = in1 ? axisASPlan(ops, n, st, -st.z, lam) : axisToWaistPlan(ops, n, st, lam, k);
  return { ops, st: in2 ? axisASPlan(ops, n, W, z2, lam) : axisFromWaistPlan(ops, n, W, z2, lam, k) };
}
function axisApply(ops, re, im) {
  const n = re.length;
  for (const P of ops) {
    if (P.op === 'dft') cdft(re, im, P.sign);
    else if (P.op === 'rev') reverseLine(re, im);
    else { const c = P.c, s = P.s; for (let i = 0; i < n; i++) { const x = re[i] * c[i] - im[i] * s[i]; im[i] = re[i] * s[i] + im[i] * c[i]; re[i] = x; } }
  }
}
/* Move one line a distance t along the beam. Returns the new state. */
function axisRoute(re, im, st, t, lam, k) {
  const P = axisPlan(re.length, st, t, lam, k);
  axisApply(P.ops, re, im);
  return P.st;
}
/* An N x N array turned about its diagonal, into a new one, in 32 x 32 blocks */
function transposeSq(A, N) {
  const B = new Float64Array(N * N), T = 32;
  for (let j0 = 0; j0 < N; j0 += T) for (let i0 = 0; i0 < N; i0 += T) {
    const j1 = Math.min(N, j0 + T), i1 = Math.min(N, i0 + T);
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) B[i * N + j] = A[j * N + i];
  }
  return B;
}
/* The same along every row (x) or every column (y) of a field */
/* A 2D field is a vector: re, im hold its s component (out of the bench plane), re2, im2 its
   p component (in the plane, along the beam's own normal, in the parity convention, the
   same basis as the tracer's Jones vectors). Paraxial free space moves each alike. */
export const fieldComps = F => F.re2 ? [['re', 'im'], ['re2', 'im2']] : [['re', 'im']];
function field2Axis(F, axis, t) {
  const N = F.N, lam = F.lam0 / F.n, k = 2 * Math.PI * F.n / F.lam0;
  const out = Object.assign({}, F);
  // the same steps for every line: planned once
  const P = axisPlan(N, axis === 'x' ? F.ax : F.ay, t, lam, k), st = P.st;
  // (a field on the card: the one axis's plan as a step of its own)
  if (F.g) { out.g = gpuPropagate(F.g, N, axis === 'x' ? P.ops : [], axis === 'x' ? [] : P.ops, 1, 0); out.ax = axis === 'x' ? st : F.ax; out.ay = axis === 'y' ? st : F.ay; return out; }
  const WK = fieldWasm();
  for (const [kr, ki] of fieldComps(F)) {
    // (the same steps along every line, in the WebAssembly kernels where they are in: field-wasm.js)
    if (WK) { const o = WK.axis(F[kr], F[ki], N, axis !== 'x', P.ops); out[kr] = o[0]; out[ki] = o[1]; continue; }
    // rows lie in one piece and are moved where they are; columns are first turned into rows
    // (and back after), a block at a time, rather than gathered one by one across the field
    const re = axis === 'x' ? new Float64Array(F[kr]) : transposeSq(F[kr], N), im = axis === 'x' ? new Float64Array(F[ki]) : transposeSq(F[ki], N);
    for (let j = 0; j < N; j++) axisApply(P.ops, re.subarray(j * N, j * N + N), im.subarray(j * N, j * N + N));
    out[kr] = axis === 'x' ? re : transposeSq(re, N); out[ki] = axis === 'x' ? im : transposeSq(im, N);
  }
  out.ax = axis === 'x' ? st : F.ax; out.ay = axis === 'y' ? st : F.ay;
  return out;
}
export function field2Propagate(F, t) {
  if (t === 0) return F;
  // e^{-ikt}, shared by both axes and both components
  const ph = -2 * Math.PI * F.n / F.lam0 * t, c = Math.cos(ph), s = Math.sin(ph);
  // (in the WebAssembly kernels the whole step is one call a component: both axes' plans and the phase, the arrays
  // copied in once and out once; the steps and their order are those below)
  const WK = F.g ? null : fieldWasm();
  if (WK || F.g) {
    const N = F.N, lam = F.lam0 / F.n, k = 2 * Math.PI * F.n / F.lam0, Px = axisPlan(N, F.ax, t, lam, k), Py = axisPlan(N, F.ay, t, lam, k);
    const out = Object.assign({}, F);
    // (a field on the card stays there: field-gpu.js)
    if (F.g) { out.g = gpuPropagate(F.g, N, Px.ops, Py.ops, c, s); out.ax = Px.st; out.ay = Py.st; return out; }
    for (const [kr, ki] of fieldComps(F)) { const o = WK.propagate(F[kr], F[ki], N, Px.ops, Py.ops, c, s); out[kr] = o[0]; out[ki] = o[1]; }
    out.ax = Px.st; out.ay = Py.st;
    return out;
  }
  const G = field2Axis(field2Axis(F, 'x', t), 'y', t);
  for (const [kr, ki] of fieldComps(G)) {
    const R = G[kr], I = G[ki];
    for (let i = 0; i < R.length; i++) { const x = R[i] * c - I[i] * s; I[i] = R[i] * s + I[i] * c; R[i] = x; }
  }
  return G;
}
/* The steepest phase slope (rad/mm) a 2D field already carries along one axis, where it has
   light: a new grid must sample it as well as whatever the next surface adds */
let slopeKept = null;                      // the other axis's answer from the kernels' one pass, for the call that follows
export function field2Slope(F, axis) {
  const N = F.N, d = axis === 'x' ? F.ax.d : F.ay.d;
  // (in the WebAssembly kernels both axes are one pass over the field: the axis not asked for is kept for the next
  // call, which is nearly always for it, and handed over once)
  const WK = fieldWasm();
  if (WK) {
    const K = slopeKept;
    slopeKept = null;
    if (K && K.re === F.re && K.im === F.im && K.re2 === F.re2 && K.axis === axis && K.d === d) return K.g;
    const g = WK.slopes(F), other = axis === 'x' ? 'y' : 'x';
    slopeKept = { re: F.re, im: F.im, re2: F.re2, axis: other, d: other === 'x' ? F.ax.d : F.ay.d, g: g[other === 'x' ? 0 : 1] };
    return g[axis === 'x' ? 0 : 1];
  }
  let pk = 0; for (let i = 0; i < N * N; i++) pk = Math.max(pk, field2I(F, i));
  const floor = 1e-8 * pk;
  // A slope the grid must follow runs on over neighbouring steps; one lone big step is a
  // vortex's core, where the light is nothing, so each counts only as much as the step after it
  let g = 0;
  for (const [kr, ki] of fieldComps(F)) {
    const R = F[kr], I = F[ki];
    for (let j = 0; j < N - 1; j++) {
      let last = -1;
      for (let i = 0; i < N - 1; i++) {
        // along x, step i of row j; along y, step j of column i (so neighbours run along the axis)
        const o = axis === 'x' ? j * N + i : i * N + j, o2 = axis === 'x' ? o + 1 : o + N;
        const a = R[o] * R[o] + I[o] * I[o], b = R[o2] * R[o2] + I[o2] * I[o2];
        if (a < floor || b < floor) { last = -1; continue; }
        // the phase step between neighbours, arg(u2 conj u1)
        const cr = I[o2] * R[o] - R[o2] * I[o], dt = R[o2] * R[o] + I[o2] * I[o];
        // (A step that cannot raise the answer is not worked out: an angle is no more than its tangent, so where
        // that, with a margin for rounding, is no steeper than the steepest found so far, neither this pair nor the
        // next with it (the lesser of the two counts) can be. The bound stands in as the step for the next.)
        const ub = dt > 0 ? Math.abs(cr) / dt * 1.000001 : Infinity;
        if (ub / d <= g) { last = ub; continue; }
        const dph = Math.abs(Math.atan2(cr, dt));
        if (last >= 0) g = Math.max(g, Math.min(dph, last) / d);
        last = dph;
      }
    }
  }
  return g;
}
/* Intensity of a 2D field at a grid index, both components */
export const field2I = (F, o) => F.re[o] ** 2 + F.im[o] ** 2 + (F.re2 ? F.re2[o] ** 2 + F.im2[o] ** 2 : 0);
/* The light summed over each line across an axis ('x': over the rows), at twice the field's samples along it (2N, half
   as far apart): each row's field between its samples by its spectrum, then its irradiance. The irradiance of a field
   turns up to twice as fast as the field, so its own samples do not hold all of it; these do. */
export function field2Line2(F, axis) {
  const N = F.N, out = new Float64Array(2 * N), a = new Float64Array(N), b = new Float64Array(N), A = new Float64Array(2 * N), B = new Float64Array(2 * N);
  for (const [kr, ki] of fieldComps(F)) {
    const R = F[kr], I = F[ki];
    for (let j = 0; j < N; j++) {
      let lit = false;
      for (let i = 0; i < N; i++) { const o = axis === 'x' ? j * N + i : i * N + j; a[i] = R[o]; b[i] = I[o]; if (a[i] !== 0 || b[i] !== 0) lit = true; }
      if (!lit) continue;
      cdft(a, b, -1);
      A.fill(0); B.fill(0); A.set(a, N / 2); B.set(b, N / 2);
      cdft(A, B, 1);
      for (let i = 0; i < 2 * N; i++) out[i] += A[i] * A[i] + B[i] * B[i];
    }
  }
  return out;
}
/* A slit's pattern on its samples. The finer the grid a slit is cut on, the wider the pattern comes out and the further
   apart its samples: as few as four to a fringe behind a row of slits, up to eight times as far apart as a quarter of a
   slit a sample gave. Nothing is lost by it, since the pattern comes from openings less than half as wide as their grid
   and turns too slowly to do anything between its samples that they do not say; but a straight line from one to the next
   is not it. So the field past a slit is read at SLIT_SUB samples to each along the axis the slit was cut on (sub, on
   the axis), worked out from the spectrum they hold: never further apart than the coarser grid's, and thirty or more to
   the finest fringe. */
const SLIT_SUB = 8;
/* and the light past a face of lenslets (core/lenslets.js) at LETS_SUB, along both */
export const LETS_SUB = 4;
/* A line of n samples at s samples to each, by its spectrum. The transform's end frequency goes half to each side. */
export function lineBetween(re, im, s) {
  const n = re.length, m = n * s, WK = fieldWasm(), a = Float64Array.from(re), b = Float64Array.from(im), p = new Float64Array(m), q = new Float64Array(m);
  const turn = (x, y, sign) => { if (WK) WK.fft(x, y, sign, true); else cdft(x, y, sign); };
  turn(a, b, -1);
  const o = (m - n) / 2;
  for (let i = 1; i < n; i++) { p[o + i] = a[i] / n; q[o + i] = b[i] / n; }
  p[o] = p[o + n] = a[0] / (2 * n); q[o] = q[o + n] = b[0] / (2 * n);
  turn(p, q, 1);
  return [p, q];
}
/* A field whose samples are to be read between (sub on either axis, see SLIT_SUB), on samples as close as that: square,
   about its own centre, out to X and Y from it and no further, on at most most samples a side (its own count, where that is
   more), fewer to a sample until it is. Any other field as it is. Each new sample comes from the twelve about it along each
   axis, by the polynomial through them, at a tenth of the spectrum's work: the same to a millionth of the brightest light,
   but close behind the slit, where the light from its edges still fills the grid, to a few hundredths. lit: how far from the
   middle the field's own plane goes on it (dark past that). */
const BETWEEN = 6;
// (a line with nothing on it over this is left dark: a thousandth of what a surface takes for dark, DARK_SAMPLE)
function darkUnder(F) {
  let m = 0;
  for (const kc of fieldComps(F).flat()) { const A = F[kc]; for (let i = 0; i < A.length; i++) { const v = A[i] < 0 ? -A[i] : A[i]; if (v > m) m = v; } }
  return 3e-10 * m;
}
const betweenWeights = s => Array.from({ length: s }, (_, q) => Float64Array.from({ length: 2 * BETWEEN }, (_, a) => {
  const j = a + 1 - BETWEEN;
  let l = 1;
  for (let m = 1 - BETWEEN; m <= BETWEEN; m++) if (m !== j) l *= (q / s - m) / (j - m);
  return l;
}));
export function field2Between(F, X, Y, most) {
  const N = F.N, cx = F.ax.sub || 1, cy = F.ay.sub || 1, T = 2 * BETWEEN;
  if (cx === 1 && cy === 1) return F;
  // (samples from the middle to the edge of what is asked for, two to spare for reading between them)
  const reach = (R, d) => Math.min(N / 2, Math.ceil(R / d) + 2);
  const rx = reach(X, F.ax.d), ry = reach(Y, F.ay.d), top = Math.max(N, most || 0);
  let sx = cx, sy = cy;
  while (sx > 1 && 2 * rx * sx > top) sx /= 2;
  while (sy > 1 && 2 * ry * sy > top) sy /= 2;
  const s = Math.max(sx, sy), M = 2 * s * Math.ceil(Math.max(rx * sx, ry * sy) / s), nx = Math.min(N / 2, M / (2 * sx)), ny = Math.min(N / 2, M / (2 * sy)), hx = nx * sx, hy = ny * sy;
  const out = Object.assign({}, F, { N: M, ax: Object.assign({}, F.ax, { d: F.ax.d / sx }), ay: Object.assign({}, F.ay, { d: F.ay.d / sy }), lit: [hx, hy] });
  delete out.ax.sub; delete out.ay.sub;
  const wx = betweenWeights(sx), wy = betweenWeights(sy), ro = M / 2 - hx, w = 2 * hx;
  // (the rows wanted, and the six either side that the columns between them are filled in from)
  const j0 = N / 2 - ny, pad = sy > 1 ? BETWEEN : 0, rows = 2 * ny + 2 * pad, line = new Float64Array(N + T);
  const least = darkUnder(F);
  let dark = null;
  for (const kc of fieldComps(F).flat()) {
    const A = F[kc];
    if (!A.some(v => v !== 0)) { out[kc] = dark || (dark = new Float64Array(M * M)); continue; }     // (a polarisation with no light in it)
    const B = out[kc] = new Float64Array(M * M);
    const P = sy > 1 ? new Float64Array(rows * w) : B, at = sy > 1 ? j => j * w : j => (M / 2 - hy + j) * M + ro;
    for (let j = 0; j < rows; j++) {
      const r = j0 - pad + j, o = at(j);
      if (r < 0 || r >= N) continue;
      // (what is as good as nothing is nothing: numbers near the smallest there are take a hundred times as long to add)
      let any = false;
      for (let i = 0, e = r * N; i < N; i++, e++) { const v = A[e]; if (v > 1e-60 || v < -1e-60) { line[BETWEEN + i] = v; if (v > least || v < -least) any = true; } else line[BETWEEN + i] = 0; }
      if (!any) continue;
      for (let q = 0; q < sx; q++) {
        const W = wx[q];
        for (let i = 0, c = BETWEEN + N / 2 - nx; i < 2 * nx; i++, c++) {
          let v = 0;
          if (q) for (let k = 0, e = c + 1 - BETWEEN; k < T; k++) v += W[k] * line[e + k]; else v = line[c];
          P[o + i * sx + q] = v;
        }
      }
    }
    if (sy > 1) for (let j = 0; j < 2 * hy; j++) {
      const q = j % sy, W = wy[q], r = (j - q) / sy + pad, o = (M / 2 - hy + j) * M + ro;
      if (!q) { B.set(P.subarray(r * w, r * w + w), o); continue; }
      for (let k = 0; k < T; k++) { const e = r + 1 - BETWEEN + k, W1 = W[k]; if (e < rows) for (let i = 0, f = e * w; i < w; i++) B[o + i] += W1 * P[f + i]; }
    }
  }
  return out;
}
/* A slit's pattern on samples dx and dy apart, about the same centre and as many: where a surface's own samples, brought back
   to the light coming in, fall on it. The surface step then finds a sample of the field at every place it reads. Read there
   by the curve through the four samples about each place, as it reads a field whose samples are close, half a per cent of
   the light past a row of slits was lost: that from the outermost, which turns the most from one sample to the next. An
   axis no slit was cut on is left as it is. */
function field2At(F, dx, dy) {
  const N = F.N, T = 2 * BETWEEN, H = N / 2, out = Object.assign({}, F, { ax: F.ax.sub ? Object.assign({}, F.ax, { d: dx }) : F.ax, ay: F.ay.sub ? Object.assign({}, F.ay, { d: dy }) : F.ay });
  // (for each new sample: the first of the twelve and what each is worth; none where the surface step itself
  // would read nothing, past the grid's last sample but one)
  const places = d => {
    const at = new Int32Array(N), w = new Float64Array(N * T);
    for (let i = 0; i < N; i++) {
      const u = H + (i - H) * d, f = Math.floor(u), t = u - f;
      if (!(f >= 1 && f <= N - 3)) { at[i] = -N; continue; }
      at[i] = f + 1 - BETWEEN;
      for (let a = 0; a < T; a++) { let l = 1; for (let m = 0; m < T; m++) if (m !== a) l *= (t + BETWEEN - 1 - m) / (a - m); w[i * T + a] = l; }
    }
    return { at, w };
  };
  const X = F.ax.sub ? places(dx / F.ax.d) : null, Y = F.ay.sub ? places(dy / F.ay.d) : null, line = new Float64Array(N + 2 * T);
  if (F.g) {
    // (on the card: the same twelve and their weights)
    const tab = P => { const t = new Float32Array(N * (T + 1)); for (let i = 0; i < N; i++) { t[i * (T + 1)] = P.at[i]; t.set(P.w.subarray(i * T, i * T + T), i * (T + 1) + 1); } return t; };
    if (X) out.g = gpuAt(out.g, N, 0, tab(X));
    if (Y) out.g = gpuAt(out.g, N, 1, tab(Y));
    return out;
  }
  const least = darkUnder(F);
  for (const kc of fieldComps(F).flat()) {
    let A = F[kc];
    if (!A.some(v => v !== 0)) continue;                       // (a polarisation with no light in it)
    if (X) {
      const B = new Float64Array(N * N), w = X.w;
      for (let j = 0; j < N; j++) {
        // (what is as good as nothing is nothing: see field2Between)
        let any = false;
        for (let i = 0, e = j * N; i < N; i++, e++) { const v = A[e]; if (v > 1e-60 || v < -1e-60) { line[T + i] = v; if (v > least || v < -least) any = true; } else line[T + i] = 0; }
        if (!any) continue;
        // (past an end of the grid comes the other end, as in the step that made the pattern)
        for (let i = 0; i < T; i++) { line[i] = line[N + i]; line[N + T + i] = line[T + i]; }
        for (let i = 0; i < N; i++) {
          const a = X.at[i] + T;
          if (a < 0) continue;
          const e = i * T;
          // (the twelve written out: a loop over them takes three times as long)
          B[j * N + i] = w[e] * line[a] + w[e + 1] * line[a + 1] + w[e + 2] * line[a + 2] + w[e + 3] * line[a + 3] + w[e + 4] * line[a + 4] + w[e + 5] * line[a + 5]
            + w[e + 6] * line[a + 6] + w[e + 7] * line[a + 7] + w[e + 8] * line[a + 8] + w[e + 9] * line[a + 9] + w[e + 10] * line[a + 10] + w[e + 11] * line[a + 11];
        }
      }
      A = B;
    }
    if (Y) {
      const B = new Float64Array(N * N);
      for (let j = 0; j < N; j++) for (let q = 0; q < T; q++) {
        const r = (Y.at[j] + q + N) % N, W = Y.w[j * T + q];
        if (Y.at[j] === -N || W === 0) continue;
        for (let i = 0, o = j * N, e = r * N; i < N; i++) B[o + i] += W * A[e + i];
      }
      A = B;
    }
    out[kc] = A;
  }
  return out;
}
/* A square piece of a field at twice its samples along both axes, n fine samples a side about (xc, yc), from the field's own
   Fourier series: what is read between the samples there is then the light itself, though what reads it (a fibre's mode, on
   a focus) is hardly wider than they are apart. Dark past the field's own edges. Read with interpL about (xc, yc). */
export function field2Piece(F, xc, yc, n) {
  const N = F.N, dx = F.ax.d / 2, dy = F.ay.d / 2, P = Object.assign({}, F, { N: n, ax: Object.assign({}, F.ax, { d: dx }), ay: Object.assign({}, F.ay, { d: dy }) });
  // each fine sample's share of every sample along the axis: the series of N terms of a line that is 1 there and 0 at the rest
  const shares = (c, d, D) => {
    const W = new Float64Array(n * N);
    for (let q = 0; q < n; q++) {
      const at = (c + (q - n / 2) * d) / D + N / 2;
      if (at < 0 || at > N - 1) continue;
      for (let i = 0; i < N; i++) { const t = at - i; W[q * N + i] = Math.abs(t) < 1e-9 ? 1 : Math.sin(Math.PI * t) / (N * Math.tan(Math.PI * t / N)); }
    }
    return W;
  };
  const X = shares(xc, dx, F.ax.d), Y = shares(yc, dy, F.ay.d);
  for (const k of fieldComps(F).flat()) {
    const A = F[k], T = new Float64Array(n * N), O = new Float64Array(n * n);
    for (let j = 0; j < N; j++) for (let q = 0; q < n; q++) { let v = 0; for (let i = 0; i < N; i++) v += X[q * N + i] * A[j * N + i]; T[q * N + j] = v; }
    for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) { let v = 0; for (let j = 0; j < N; j++) v += Y[r * N + j] * T[q * N + j]; O[r * n + q] = v; }
    P[k] = O;
  }
  return P;
}
/* A scalar field made a vector: its profile times a Jones vector [sr, si, pr, pi] from the
   tracer, conjugated into the field's e^{-ikz} convention */
export function field2Vector(F, J) {
  const n = F.re.length, re = new Float64Array(n), im = new Float64Array(n), re2 = new Float64Array(n), im2 = new Float64Array(n);
  const [sr, si, pr, pi] = [J[0], -J[1], J[2], -J[3]];
  for (let i = 0; i < n; i++) {
    const a = F.re[i], b = F.im[i];
    re[i] = a * sr - b * si; im[i] = a * si + b * sr; re2[i] = a * pr - b * pi; im2[i] = a * pi + b * pr;
  }
  return Object.assign({}, F, { re, im, re2, im2 });
}

/* Power and moments on the grid */
export function popStats2(F) {
  const N = F.N, dx = F.ax.d, dy = F.ay.d;
  let p = 0, mx = 0, my = 0, mxx = 0, myy = 0, peak = 0, ps = 0;
  const WK = fieldWasm();
  if (WK) [p, mx, my, mxx, myy, peak, ps] = WK.stats(F);
  else for (let j = 0; j < N; j++) {
    const y = (j - N / 2) * dy;
    for (let i = 0; i < N; i++) {
      const o = j * N + i, I = field2I(F, o), x = (i - N / 2) * dx;
      p += I; mx += I * x; my += I * y; mxx += I * x * x; myy += I * y * y;
      if (I > peak) peak = I;
    }
  }
  const c = (N / 2) * N + N / 2;
  if (F.re2 && !WK) for (let i = 0; i < N * N; i++) ps += F.re[i] ** 2 + F.im[i] ** 2;
  return statsFrom(F, p, mx, my, mxx, myy, peak, ps, field2I(F, c));
}
function statsFrom(F, p, mx, my, mxx, myy, peak, ps, axis) {
  const N = F.N, dx = F.ax.d, dy = F.ay.d, vec = !!(F.re2 || F.g);
  const cx = mx / (p || 1), cy = my / (p || 1);
  const wx = 2 * Math.sqrt(Math.max(0, mxx / (p || 1) - cx * cx)), wy = 2 * Math.sqrt(Math.max(0, myy / (p || 1) - cy * cy));
  return { power: p * dx * dy, w: wx, wx, wy, cx, cy, peak, axis, R: N / 2 * dx,
    powerS: vec ? ps * dx * dy : null, powerP: vec ? (p - ps) * dx * dy : null };
}
/* A field on the card: its statistics and its steepest slopes, asked for together and read back once (a generator:
   it yields the read). Kept with the field, which the card never changes. */
export function* cardPre(F) {
  if (F.gpre) return F.gpre;
  const st = gpuStats(F.g, F.N, F.ax.d, F.ay.d), [sx, sy] = gpuSlopes(F.g, F.N, st);
  const at = yield gpuSums(F.N), a = at(st);
  const pre = { S: statsFrom(F, a[0], a[1], a[2], a[3], a[4], a[7], a[5], NaN), gx: at(sx)[7] / F.ax.d, gy: at(sy)[7] / F.ay.d };
  Object.defineProperty(F, 'gpre', { value: pre, enumerable: false, writable: true });
  return pre;
}
/* the coefficients a face's coating gives by the cosine of the angle at it, as the card reads them: 2049 by 4, kept
   with the tracer's event */
const cardCoefs = new WeakMap();
function cardCoef(ev, coef, cc) {
  let T = cardCoefs.get(ev);
  if (!T) {
    // By cosine, but not evenly: leaving glass, the coefficients turn a corner at the critical angle (cosine cc) and
    // run as the square root of the distance from it on both sides, which no even table follows. So the table is even
    // in that square root, 1024 steps from grazing up to the corner and 1024 on to normal incidence, the corner an
    // entry of its own (the shader reads it the same way). With no critical angle the corner is grazing itself.
    // (at grazing the coefficients have no value: that entry is taken a little way in)
    T = new Float64Array(4 * 2049);
    const u0 = Math.sqrt(cc), u1 = Math.sqrt(1 - cc);
    for (let i = 0; i <= 2048; i++) {
      const u = i < 1024 ? u0 * (1 - i / 1024) : u1 * (i - 1024) / 1024, c = i < 1024 ? cc - u * u : cc + u * u;
      T.set(coef(Math.min(1, Math.max(c, 0.25 / 2048)), 0, 0), 4 * i);
    }
    for (let i = 0; i < T.length; i++) if (!(T[i] - T[i] === 0)) T[i] = 0;
    cardCoefs.set(ev, T);
  }
  return T;
}
/* the cosine of the critical angle for light going from index n1 to n2 (0: there is none) */
const cardCrit = (n1, n2) => n1 > n2 && n2 > 0 ? Math.sqrt(1 - (n2 / n1) * (n2 / n1)) : 0;

/* (a Gaussian beam's axes: each mode's amplitude along x and y, and the phase's factors) */
function gaussSetup(N, qx, qy, n, lam0, comps) {
  const k = 2 * Math.PI * n / lam0, lam = lam0 / n, G = Math.sqrt(Math.PI * N);
  const ax = { d: G * popW(qx[0], qx[1], lam) / N, z: qx[0], zR: qx[1] };
  const ay = { d: G * popW(qy[0], qy[1], lam) / N, z: qy[0], zR: qy[1] };
  // the Hermite-Gauss modes to add, [m, n, re, im] (a plain Gaussian when none are given);
  // modes of one order share a Gouy phase where qx = qy, as at a launch, so none is needed
  const cs = comps && comps.length ? comps : [[0, 0, 1, 0]];
  const part = (q, st, ord) => {      // one axis of exp(-ik x^2 / 2q), with its reference taken out
    const den = q[0] * q[0] + q[1] * q[1], ir = q[0] / den, ii = -q[1] / den;
    const sph = !popInside(q[0], q[1]);
    const ph = new Float64Array(N), a = new Map();
    // a Hermite-Gauss mode of order m along this axis, each of one norm
    const wq = popW(q[0], q[1], lam);
    for (const m of ord) {
      let f = 1; for (let i = 2; i <= m; i++) f *= i;
      const nm = Math.sqrt(Math.pow(2, m) * f), am = new Float64Array(N);
      for (let i = 0; i < N; i++) { const x = (i - N / 2) * st.d; am[i] = Math.exp(0.5 * k * x * x * ii) * (m ? hermite(m, Math.SQRT2 * x / wq) / nm : 1); }
      a.set(m, am);
    }
    for (let i = 0; i < N; i++) { const x = (i - N / 2) * st.d, x2 = x * x; ph[i] = -0.5 * k * x2 * ir + (sph ? k * x2 / (2 * q[0]) : 0); }
    return [a, ph];
  };
  const [axA, axP] = part(qx, ax, new Set(cs.map(c => c[0]))), [ayA, ayP] = part(qy, ay, new Set(cs.map(c => c[1])));
  const facs = P => { const c = new Float64Array(N), sn = new Float64Array(N), o = [0, 0]; for (let i = 0; i < N; i++) { sinCosTo(P[i], o); sn[i] = o[0]; c[i] = o[1]; } return [c, sn]; };
  const [axC, axS] = facs(axP), [ayC, ayS] = facs(ayP);
  return { ax, ay, cs, axA, ayA, axC, axS, ayC, ayS };
}
/* A Gaussian beam: qx and qy are the complex beam parameters in the two planes */
export function popGaussian2(N, qx, qy, n, lam0, power, comps) {
  const { ax, ay, cs, axA, ayA, axC, axS, ayC, ayS } = gaussSetup(N, qx, qy, n, lam0, comps);
  const re = new Float64Array(N * N), im = new Float64Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let ar = 0, ai = 0;
    for (const [m, n2, cr, ci] of cs) { const v = axA.get(m)[i] * ayA.get(n2)[j]; ar += v * cr; ai += v * ci; }
    // (the phase is an x part and a y part: the sample's factor is the product of its two axes')
    const o = j * N + i, c = axC[i] * ayC[j] - axS[i] * ayS[j], sn = axS[i] * ayC[j] + axC[i] * ayS[j];
    re[o] = ar * c - ai * sn; im[o] = ar * sn + ai * c;
  }
  const F = { N, re, im, ax, ay, n, lam0 };
  const s = Math.sqrt((power === undefined ? 1 : power) / popStats2(F).power);
  for (let i = 0; i < N * N; i++) { re[i] *= s; im[i] *= s; }
  return F;
}
/* The same beam made a vector (field2Vector) as its axes alone, for the card to make (gpuLaunch): each axis's factor
   for each mode along it, [re, im] a sample, and each term's two factors and its coefficients in s and p, the power
   set from the axes' sums (the phase being the same for every mode, the modes' overlaps are of their amplitudes) */
export function popGaussAxes(N, qx, qy, n, lam0, power, comps, J) {
  const { ax, ay, cs, axA, ayA, axC, axS, ayC, ayS } = gaussSetup(N, qx, qy, n, lam0, comps);
  const ms = [...axA.keys()], ns = [...ayA.keys()];
  const cx = (A, C, S) => { const o = new Float64Array(2 * N); for (let i = 0; i < N; i++) { o[2 * i] = A[i] * C[i]; o[2 * i + 1] = A[i] * S[i]; } return o; };
  const gram = (A, a, b) => { let t = 0; const u = A.get(a), v = A.get(b); for (let i = 0; i < N; i++) t += u[i] * v[i]; return t; };
  let p = 0;
  for (const [m, n2, cr, ci] of cs) for (const [m2, n3, cr2, ci2] of cs) p += (cr * cr2 + ci * ci2) * gram(axA, m, m2) * gram(ayA, n2, n3);
  const s = Math.sqrt((power === undefined ? 1 : power) / (p * ax.d * ay.d));
  const [sr, si, pr, pi] = [J[0], -J[1], J[2], -J[3]];
  const terms = cs.map(([m, n2, cr, ci]) => {
    const a = s * cr, b = s * ci;
    return [ms.indexOf(m), ns.indexOf(n2), a * sr - b * si, a * si + b * sr, a * pr - b * pi, a * pi + b * pr];
  });
  return { N, ax, ay, n, lam0, X: ms.map(m => cx(axA.get(m), axC, axS)), Y: ns.map(m => cx(ayA.get(m), ayC, ayS)), terms };
}

/* One segment of free space: whole fields for the next surface, and fast in-plane cuts
   for the bench. A cut needs only the y = 0 row, so the y step collapses to one weighted
   sum over each column and then only a single line goes through the x step. */
export function popLeg2(F0) {
  const N = F0.N, lam = F0.lam0 / F0.n, k = 2 * Math.PI * F0.n / F0.lam0;
  let Wy = null;
  const yWaist = () => Wy || (Wy = field2Axis(F0, 'y', -F0.ay.z));
  const rowAS = (st, dist) => {
    const hr = new Float64Array(N), hi = new Float64Array(N), df = 1 / (N * st.d);
    for (let m = 0; m < N; m++) { const fm = (m - N / 2) * df, ph = Math.PI * lam * dist * fm * fm; hr[m] = Math.cos(ph) / N; hi[m] = Math.sin(ph) / N; }
    cdft(hr, hi, -1);
    return [hr, hi];
  };
  const rowWTS = (st, z2) => {
    const hr = new Float64Array(N), hi = new Float64Array(N), [p0, a0] = fresnelPre(lam, z2);
    for (let n = 0; n < N; n++) { const y = (n - N / 2) * st.d, ph = p0 - k * y * y / (2 * z2); hr[n] = a0 * st.d * Math.cos(ph); hi[n] = a0 * st.d * Math.sin(ph); }
    return [hr, hi];
  };
  // a cut's sum over the rows: of which field (as it is, or taken to its y waist), under which weights
  const weights = t => {
    const z1 = F0.ay.z, z2 = z1 + t;
    // (held on its own samples from an edge: the row y = 0 has no reference sphere to take off)
    if ((popInside(z1, F0.ay.zR) && popInside(z2, F0.ay.zR)) || axisHeld(F0.ay, t)) return { base: F0, h: rowAS(F0.ay, t) };
    const base = yWaist();
    return { base, h: popInside(z2, F0.ay.zR) ? rowAS(base.ay, z2) : rowWTS(base.ay, z2) };
  };
  const ahead = new Map();
  return {
    field: F0,
    at: t => field2Propagate(F0, t),
    stats: t => popStats2(field2Propagate(F0, t)),
    cut(t) {
      const c = this.cutC(t), I = new Float64Array(c.x.length);
      for (let i = 0; i < I.length; i++) I[i] = c.re[i] ** 2 + c.im[i] ** 2 + (c.re2 ? c.re2[i] ** 2 + c.im2[i] ** 2 : 0);
      return { x: c.x, I, sym: false, w: c.w, half: c.half, between: c.between };
    },
    /* Cuts about to be asked for, their sums over the rows worked out together in the WebAssembly kernels: the field
       is gone over once for all of them, not once a cut. Each is handed to the cutC that asks for it, once. */
    cutAhead(ts) {
      const WK = F0.g ? null : fieldWasm();
      if (!WK && !F0.g) return;
      const by = new Map();
      for (const t of ts) {
        if (ahead.has(t)) continue;
        const w = weights(t);
        w.t = t;
        ahead.set(t, w);
        if (!by.has(w.base)) by.set(w.base, []);
        by.get(w.base).push(w);
      }
      for (const [base, ws] of by) {
        // (on the card: asked for, and handed over when the run reads its cuts, before any is drawn)
        if (base.g) {
          // (each line moved on along the beam on the card too, by the plan the processor would follow: its state kept)
          const plans = ws.map(w => { const P = axisPlan(N, F0.ax, w.t, lam, k); w.st = P.st; return { ops: P.ops, ph: -k * w.t }; });
          const planned = gpuCutsAsk(base.g, N, ws.map(w => w.h), (q, c, line) => { if (c) ws[q].g2 = line; else ws[q].g = line; }, plans);
          for (const w of ws) w.planned = planned;
          continue;
        }
        const hs = ws.map(w => w.h), g = WK.cuts(base.re, base.im, N, hs), g2 = base.re2 ? WK.cuts(base.re2, base.im2, N, hs) : null;
        ws.forEach((w, q) => { w.g = g[q]; w.g2 = g2 && g2[q]; });
      }
    },
    cutC(t) {
      let pre = ahead.get(t);
      // (the card's cuts are kept for whoever asks again, each handed a copy: a cut cannot be made afresh here)
      if (pre && F0.g) pre = Object.assign({}, pre, { g: pre.g && pre.g.map(A => A.slice()), g2: pre.g2 && pre.g2.map(A => A.slice()) });
      else if (pre) ahead.delete(t);
      const { base, h } = pre || weights(t);
      const line = (RE, IM, got) => {
        const gr = got ? got[0] : new Float64Array(N), gi = got ? got[1] : new Float64Array(N);
        if (!got) for (let j = 0; j < N; j++) {
          const a = h[0][j], b = h[1][j];
          if (a === 0 && b === 0) continue;
          const row = j * N;
          for (let i = 0; i < N; i++) {
            const ur = RE[row + i], ui = IM[row + i];
            gr[i] += a * ur - b * ui; gi[i] += a * ui + b * ur;
          }
        }
        // (a line the card has moved on already, its phase on it)
        if (got && pre.planned) return [gr, gi, pre.st];
        const st = axisRoute(gr, gi, F0.ax, t, lam, k);
        // the phase this far along that the full 2D step would add: e^{-ikt}
        const ph = -k * t, c0 = Math.cos(ph), s0 = Math.sin(ph);
        for (let i = 0; i < N; i++) { const a = gr[i] * c0 - gi[i] * s0; gi[i] = gr[i] * s0 + gi[i] * c0; gr[i] = a; }
        return [gr, gi, st];
      };
      if (base.g && !(pre && pre.g)) throw new Error('JEKray card: a cut not asked for ahead');
      let [gr, gi, st] = line(base.re, base.im, pre && pre.g);
      // (read between its samples where a slit's pattern is on them: see SLIT_SUB)
      const s = st.sub || 1, n = N * s, x = new Float64Array(n);
      if (s > 1) [gr, gi] = lineBetween(gr, gi, s);
      for (let i = 0; i < n; i++) x[i] = (i - n / 2) * st.d / s;
      const out = { x, re: gr, im: gi, sym: false, b: popInside(st.z, st.zR) ? 0 : -k / (2 * st.z),
        w: popW(st.z, st.zR, lam), half: N / 2 * st.d, k, between: s > 1 };
      if (base.re2 || base.g) { let [p2r, p2i] = line(base.re2, base.im2, pre && pre.g2); if (s > 1) [p2r, p2i] = lineBetween(p2r, p2i, s); out.re2 = p2r; out.im2 = p2i; }
      return out;
    },
  };
}

/* Catmull-Rom in both directions; zero off the grid */
export function interp2(F, x, y, RE, IM) {
  interp2s(F, x, y, RE, IM);
  return [I2R, I2I];
}
/* The same, leaving its result in I2R, I2I rather than a new array: the 2D surface step calls
   it for every sample (several times over where it follows the light's direction), and the
   small arrays were a good part of its time */
let I2R = 0, I2I = 0, I2R2 = 0, I2I2 = 0;
/* Both components of a polarised field at one point, into I2R, I2I and I2R2, I2I2: the weights worked out once for
   the two, each component's sum the one interp2s makes of it */
function interp2v(F, x, y) {
  const N = F.N, fx = x / F.ax.d + N / 2, fy = y / F.ay.d + N / 2;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  if (ix < 1 || iy < 1 || ix > N - 3 || iy > N - 3) { I2R = 0; I2I = 0; I2R2 = 0; I2I2 = 0; return; }
  const RE = F.re, IM = F.im, RE2 = F.re2, IM2 = F.im2;
  const tx = fx - ix, ty = fy - iy;
  const x0 = ((-tx + 2) * tx - 1) * tx / 2, x1 = (((3 * tx - 5) * tx) * tx + 2) / 2, x2 = ((-3 * tx + 4) * tx + 1) * tx / 2, x3 = ((tx - 1) * tx * tx) / 2;
  const y0 = ((-ty + 2) * ty - 1) * ty / 2, y1 = (((3 * ty - 5) * ty) * ty + 2) / 2, y2 = ((-3 * ty + 4) * ty + 1) * ty / 2, y3 = ((ty - 1) * ty * ty) / 2;
  let r = 0, i = 0, r2 = 0, i2 = 0, o = (iy - 1) * N + ix - 1;
  for (let b = 0; b < 4; b++, o += N) {
    let rr = 0, ri = 0, qr = 0, qi = 0;
    rr += x0 * RE[o]; ri += x0 * IM[o]; qr += x0 * RE2[o]; qi += x0 * IM2[o];
    rr += x1 * RE[o + 1]; ri += x1 * IM[o + 1]; qr += x1 * RE2[o + 1]; qi += x1 * IM2[o + 1];
    rr += x2 * RE[o + 2]; ri += x2 * IM[o + 2]; qr += x2 * RE2[o + 2]; qi += x2 * IM2[o + 2];
    rr += x3 * RE[o + 3]; ri += x3 * IM[o + 3]; qr += x3 * RE2[o + 3]; qi += x3 * IM2[o + 3];
    const wb = b === 0 ? y0 : b === 1 ? y1 : b === 2 ? y2 : y3;
    r += wb * rr; i += wb * ri; r2 += wb * qr; i2 += wb * qi;
  }
  I2R = r; I2I = i; I2R2 = r2; I2I2 = i2;
}
/* The same and its slopes along x and y (per mm), into I2DX and I2DY as [s re, s im, p re, p im]: the interpolant's own
   derivative, from the same sixteen samples in the same pass (the value is interp2v's to the last bit). The surface step
   follows a polarised sample's own direction by the slope of its phase, which was four more readings either side. */
const I2DX = new Float64Array(4), I2DY = new Float64Array(4);
function interp2g(F, x, y) {
  const N = F.N, fx = x / F.ax.d + N / 2, fy = y / F.ay.d + N / 2;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  if (ix < 1 || iy < 1 || ix > N - 3 || iy > N - 3) { I2R = 0; I2I = 0; I2R2 = 0; I2I2 = 0; I2DX.fill(0); I2DY.fill(0); return; }
  const RE = F.re, IM = F.im, RE2 = F.re2, IM2 = F.im2;
  const tx = fx - ix, ty = fy - iy;
  const x0 = ((-tx + 2) * tx - 1) * tx / 2, x1 = (((3 * tx - 5) * tx) * tx + 2) / 2, x2 = ((-3 * tx + 4) * tx + 1) * tx / 2, x3 = ((tx - 1) * tx * tx) / 2;
  const y0 = ((-ty + 2) * ty - 1) * ty / 2, y1 = (((3 * ty - 5) * ty) * ty + 2) / 2, y2 = ((-3 * ty + 4) * ty + 1) * ty / 2, y3 = ((ty - 1) * ty * ty) / 2;
  // each weight's own slope across its cell
  const u0 = ((-3 * tx + 4) * tx - 1) / 2, u1 = (9 * tx - 10) * tx / 2, u2 = ((-9 * tx + 8) * tx + 1) / 2, u3 = (3 * tx - 2) * tx / 2;
  const v0 = ((-3 * ty + 4) * ty - 1) / 2, v1 = (9 * ty - 10) * ty / 2, v2 = ((-9 * ty + 8) * ty + 1) / 2, v3 = (3 * ty - 2) * ty / 2;
  let r = 0, i = 0, r2 = 0, i2 = 0, o = (iy - 1) * N + ix - 1;
  let ar = 0, ai = 0, ar2 = 0, ai2 = 0, br = 0, bi = 0, br2 = 0, bi2 = 0;
  for (let b = 0; b < 4; b++, o += N) {
    const f0 = RE[o], f1 = RE[o + 1], f2 = RE[o + 2], f3 = RE[o + 3], g0 = IM[o], g1 = IM[o + 1], g2 = IM[o + 2], g3 = IM[o + 3];
    const p0 = RE2[o], p1 = RE2[o + 1], p2 = RE2[o + 2], p3 = RE2[o + 3], q0 = IM2[o], q1 = IM2[o + 1], q2 = IM2[o + 2], q3 = IM2[o + 3];
    let rr = 0, ri = 0, qr = 0, qi = 0;
    rr += x0 * f0; ri += x0 * g0; qr += x0 * p0; qi += x0 * q0;
    rr += x1 * f1; ri += x1 * g1; qr += x1 * p1; qi += x1 * q1;
    rr += x2 * f2; ri += x2 * g2; qr += x2 * p2; qi += x2 * q2;
    rr += x3 * f3; ri += x3 * g3; qr += x3 * p3; qi += x3 * q3;
    const wb = b === 0 ? y0 : b === 1 ? y1 : b === 2 ? y2 : y3, vb = b === 0 ? v0 : b === 1 ? v1 : b === 2 ? v2 : v3;
    r += wb * rr; i += wb * ri; r2 += wb * qr; i2 += wb * qi;
    br += vb * rr; bi += vb * ri; br2 += vb * qr; bi2 += vb * qi;
    ar += wb * (u0 * f0 + u1 * f1 + u2 * f2 + u3 * f3); ai += wb * (u0 * g0 + u1 * g1 + u2 * g2 + u3 * g3);
    ar2 += wb * (u0 * p0 + u1 * p1 + u2 * p2 + u3 * p3); ai2 += wb * (u0 * q0 + u1 * q1 + u2 * q2 + u3 * q3);
  }
  I2R = r; I2I = i; I2R2 = r2; I2I2 = i2;
  const dx = F.ax.d, dy = F.ay.d;
  I2DX[0] = ar / dx; I2DX[1] = ai / dx; I2DX[2] = ar2 / dx; I2DX[3] = ai2 / dx;
  I2DY[0] = br / dy; I2DY[1] = bi / dy; I2DY[2] = br2 / dy; I2DY[3] = bi2 / dy;
}
export function interp2Grad(F, x, y) { interp2g(F, x, y); return { v: [I2R, I2I, I2R2, I2I2], dx: Array.from(I2DX), dy: Array.from(I2DY) }; }
export function interp2Both(F, x, y) { interp2v(F, x, y); return [I2R, I2I, I2R2, I2I2]; }
function interp2s(F, x, y, RE, IM) {
  RE = RE || F.re; IM = IM || F.im;
  const N = F.N, fx = x / F.ax.d + N / 2, fy = y / F.ay.d + N / 2;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  if (ix < 1 || iy < 1 || ix > N - 3 || iy > N - 3) { I2R = 0; I2I = 0; return; }
  const tx = fx - ix, ty = fy - iy;
  const x0 = ((-tx + 2) * tx - 1) * tx / 2, x1 = (((3 * tx - 5) * tx) * tx + 2) / 2, x2 = ((-3 * tx + 4) * tx + 1) * tx / 2, x3 = ((tx - 1) * tx * tx) / 2;
  const y0 = ((-ty + 2) * ty - 1) * ty / 2, y1 = (((3 * ty - 5) * ty) * ty + 2) / 2, y2 = ((-3 * ty + 4) * ty + 1) * ty / 2, y3 = ((ty - 1) * ty * ty) / 2;
  let r = 0, i = 0, o = (iy - 1) * N + ix - 1;
  for (let b = 0; b < 4; b++, o += N) {
    let rr = 0, ri = 0;
    rr += x0 * RE[o]; ri += x0 * IM[o];
    rr += x1 * RE[o + 1]; ri += x1 * IM[o + 1];
    rr += x2 * RE[o + 2]; ri += x2 * IM[o + 2];
    rr += x3 * RE[o + 3]; ri += x3 * IM[o + 3];
    const wb = b === 0 ? y0 : b === 1 ? y1 : b === 2 ? y2 : y3;
    r += wb * rr; i += wb * ri;
  }
  I2R = r; I2I = i;
}

/* ---------- A hard edge on a grid ----------
   Behind an opaque edge the field stops dead, and no grid of samples can hold a step: the light an
   edge sends out reaches every angle, and the samples carry only those below lambda / 2d. What a
   grid can hold exactly is the step with everything past that angle taken off, its ideal low-pass
   (1/2 + Si(pi t) / pi at t samples from the edge), which overshoots and rings either side, as the
   true field does once it has gone far enough for its fringes to be a sample wide. With it the
   light the grid carries (the central lobe of a slit's pattern, the fringes behind a straight edge
   out to the grid's reach) has its true amplitude.
   The light the edge sends past the grid's reach is then missing, a tenth of a sample's worth of
   irradiance along the edge (d / pi^2 of it), and the field's power short of the open area's by
   that. It is put back near where sampling would fold it, at the top of the grid's reach and
   nowhere else: a ripple across the edge, cos(pi EDGE_NU t), under a smooth envelope EDGE_J
   samples wide either side (cos^4), whose light is all within 3/EDGE_J of EDGE_NU of the reach
   (9/16 to 15/16 of it), none at the angles below, and none at the very limit (the envelope's
   spectrum has a zero there, and one at no angle at all), where it would sit on a grid's last sample. Its size is the one that brings the power to the open area's (see
   where it is solved, in popSurface2).
   (Passing each sample its share of open area instead, as this did, is a box filter one sample
   wide: it rolls the edge's light off from well inside the grid's reach, sinc(f d), folds what is
   past the reach back over all of it, and loses power that was put back by scaling the whole
   field up, 12% in irradiance for a slit four samples wide. The fringes behind a straight edge
   lost contrast, and an N-slit pattern's peak read 12% high and its envelope narrow.)
   The ringing is tapered to nothing over EDGE_K samples (the kernel is sinc times a Hann window
   that long), and the cut-off set at EDGE_FC of the reach, so that it is whole to 1 - 4/EDGE_K
   of the reach and gone by the limit: light at the limit itself is what a near-field step
   scatters across the whole grid. The taper also keeps a far edge from rippling a beam it
   barely touches. edgeStep(t) is that step, t in samples, from a table;
   edgeRipple(t) the envelope. */
const EDGE_K = 16, EDGE_FC = 1 - 2 / EDGE_K, EDGE_SUB = 128, EDGE_J = 16, EDGE_NU = 0.75;
let edgeTab = null;
function edgeStep(t) {
  if (t <= -EDGE_K) return 0;
  if (t >= EDGE_K) return 1;
  if (!edgeTab) {
    // the kernel integrated by Simpson's rule, two half-steps to a table step
    const n = 2 * EDGE_K * EDGE_SUB, T = new Float64Array(n + 1), hk = x => { const a = Math.PI * x, b = a * EDGE_FC; return (x === 0 ? 1 : Math.sin(b) / b) * Math.cos(0.5 * a / EDGE_K) ** 2; };
    const h = 1 / EDGE_SUB;
    for (let i = 1; i <= n; i++) { const x0 = -EDGE_K + (i - 1) * h; T[i] = T[i - 1] + h / 6 * (hk(x0) + 4 * hk(x0 + h / 2) + hk(x0 + h)); }
    for (let i = 0; i <= n; i++) T[i] /= T[n];
    edgeTab = T;
  }
  const f = (t + EDGE_K) * EDGE_SUB, i = Math.min(Math.floor(f), edgeTab.length - 2), q = f - i;
  return edgeTab[i] + q * (edgeTab[i + 1] - edgeTab[i]);
}
const edgeRipple = t => { if (t <= -EDGE_J || t >= EDGE_J) return 0; const c = Math.cos(0.5 * Math.PI * t / EDGE_J), c2 = c * c; return c2 * c2 * Math.cos(Math.PI * EDGE_NU * t); };
/* How much of its grid a field fills: the larger of the share of its width and the share of its band (the detail its
   samples can carry) that hold all but a thousandth of the light, either way across. A clean beam fills an eighth
   to a fifth of both. Past FILL_FULL the light is too close to the edge of what the samples hold: against the same
   bench on 1024 points, the examples' fields from such a leg on are 3% to 6% out, those under it within about 1%. */
export const FILL_FULL = 0.8;
/* Past a slit's edges (slit) the light always runs out to the end of its band, thinner as it goes: the samples carry the
   edges as they are over the inner SLIT_BAND of it, and there the fringes are right to a ten-thousandth of the brightest.
   What lies further out is where a finer grid would put less, so it is that light which is weighed: past two hundredths of
   the whole, the field is as good as full. */
const SLIT_BAND = 0.6;
const fillHold = (m, slit) => slit ? FILL_FULL / SLIT_BAND * fillShare(m, 0.98) : fillShare(m, 0.999);
function fillShare(m, part) {
  const n = m.length, c = n / 2;
  let tot = 0;
  for (let i = 0; i < n; i++) tot += m[i];
  if (!(tot > 0)) return 0;
  let acc = m[c], k = 0;
  while (acc < part * tot && k < c - 1) { k++; acc += m[c - k] + (c + k < n ? m[c + k] : 0); }
  return (2 * k + 1) / n;
}
export function field2Fill(F, slit) {
  const N = F.N, mx = new Float64Array(N), my = new Float64Array(N), sx = new Float64Array(N), sy = new Float64Array(N), a = new Float64Array(N), b = new Float64Array(N);
  // (the band from 64 rows and 64 columns spread over the grid: the light's spectrum is no different on the rows between)
  const hop = Math.max(1, N >> 6);
  const WK = fieldWasm();
  for (const [kr, ki] of fieldComps(F)) {
    const R = F[kr], I = F[ki];
    if (WK) { WK.fillSums(R, I, N, hop, mx, my, sx, sy); continue; }
    for (let o = 0; o < N * N; o++) { const p = R[o] * R[o] + I[o] * I[o]; mx[o % N] += p; my[(o / N) | 0] += p; }
    for (let j = hop >> 1; j < N; j += hop) {
      // (the sign that puts the zero frequency in the middle of the transform)
      for (let i = 0; i < N; i++) { const g = i & 1 ? -1 : 1, o = j * N + i; a[i] = R[o] * g; b[i] = I[o] * g; }
      fft(a, b, -1);
      for (let i = 0; i < N; i++) sx[i] += a[i] * a[i] + b[i] * b[i];
    }
    for (let i = hop >> 1; i < N; i += hop) {
      for (let j = 0; j < N; j++) { const g = j & 1 ? -1 : 1, o = j * N + i; a[j] = R[o] * g; b[j] = I[o] * g; }
      fft(a, b, -1);
      for (let j = 0; j < N; j++) sy[j] += a[j] * a[j] + b[j] * b[j];
    }
  }
  return fillFrom([mx, my, sx, sy], slit);
}
/* the same figure from those four sums worked out elsewhere (on the card: gpuFillAsk) */
export const fillFrom = (ms, slit) => Math.max(...ms.map(m => fillHold(m, slit)));
/* A sample this far under the brightest (in irradiance: a hundred-millionth of its amplitude) is dark: a surface does
   nothing to it. The fields come out within 2 parts in 100 000 of every sample worked. */
const DARK_SAMPLE = 1e-16;
/* Light a phase mask sends to the outer fifth of what the samples can carry: more than this share is flagged */
const SPREAD_EDGE = 0.02;
/* An object's shadow that none of the light comes near (a mount's platform under a beam, its post beside one): the shadow's
   edge is further from the axis than any light on the grid, but for a million-millionth of it. The field goes by it as it
   is, laid on no new grid, which would lose the faint light at the sides (the ring that goes past a lens) for nothing. */
const SHADOW_LIT = 1e-12;
export function shadowClear(F, ev) {
  if (!ev || !ev.surf || !ev.surf.shadowOf || !ev.surf.maskMargin || !F.ax || ev.n2 !== F.n) return false;
  const m = ev.surf.maskMargin(isFinite(ev.ly) ? ev.ly : 0, ev.hz !== undefined ? ev.hz - zOf(ev.surf.el) : 0), N = F.N;
  if (!(m > 0)) return false;
  if (Math.hypot(F.ax.d, F.ay.d) * N / 2 < m) return true;
  if (F.g) return false;                       // (on the card: only by the size of its grid)
  let all = 0, past = 0;
  for (const [kr, ki] of fieldComps(F)) {
    const R = F[kr], I = F[ki];
    for (let j = 0, o = 0; j < N; j++) {
      const y = (j - N / 2) * F.ay.d, x2 = m * m - y * y;
      for (let i = 0; i < N; i++, o++) { const p = R[o] * R[o] + I[o] * I[o], x = (i - N / 2) * F.ax.d; all += p; if (x * x >= x2) past += p; }
    }
  }
  return past <= SHADOW_LIT * all;
}
/* Through one surface. The pilot in each plane goes through the ABCD the traced
   quadratic implies (in the bench plane this is the tracer's own; out of it, it is
   the only way to know); the traced phase less that quadratic is the aberration,
   sampled on the new grid. */
const surfSC = [0, 0];                       // (sinCosTo's answer, for the surface loop)
export function popSurface2(F, ev, gain, paraxial, tNext, pol) {
  const g = popSurface2Gen(F, ev, gain, paraxial, tNext, pol);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}
/* The same as a generator, for a field on the card (F.g): it yields each read-back's promise and is handed what was
   read. A field in arrays yields nothing. What the card has no pass for (a mask, a stop, an outline, a face traced by
   the page, a pilot refitted behind an edge) is brought back, done here and put on the card again. */
export function* popSurface2Gen(F, ev, gain, paraxial, tNext, pol) {
  const N = F.N, lam0 = F.lam0, G = Math.sqrt(Math.PI * N);
  // a field on the card: its statistics and slopes read back once
  const wasCard = !!F.g, pre = wasCard ? yield* cardPre(F) : null;
  let card = wasCard, kPend = 1, kTurn = null, cardS = null, sl = pre;
  // the incoming field's statistics, wanted several times over: it is only read here
  let statsF = pre ? pre.S : null;
  const statsIn = () => statsF || (statsF = popStats2(F));
  const n1 = F.n, n2 = ev.n2, k0 = 2 * Math.PI / lam0, k1 = k0 * n1, k2 = k0 * n2;
  const lam1 = lam0 / n1, lam2 = lam0 / n2;
  let qx = [F.ax.z, F.ax.zR], qy = [F.ay.z, F.ay.zR];
  const inv = q => q[0] / (q[0] * q[0] + q[1] * q[1]);
  let wix = popW(qx[0], qx[1], lam1), wiy = popW(qy[0], qy[1], lam1);
  let tr = ev.surf ? popScreen(ev, inv(qx), inv(qy), lam0) : null;
  // A surface that turns the image a quarter (a periscope that turns the beam): the beam's
  // across goes up and its up across. The field is turned with it first, its grid transposed and
  // its pilots swapped, so that what is left maps across to across and up to up
  let swapped = false;
  if (tr && (ev.din3 || ev.dout3 || (ev.surf && ev.surf.tilt))) {
    const h0 = 1e-3 * Math.min(wix, wiy, Math.max(popClear(ev), 1e-6)), px = tr(h0, 0), mx = tr(-h0, 0), py = tr(0, h0), my = tr(0, -h0);
    if (px[4] && mx[4] && py[4] && my[4]) {
      const a = Math.abs(px[1] - mx[1]) + Math.abs(py[2] - my[2]), b = Math.abs(py[1] - my[1]) + Math.abs(px[2] - mx[2]);
      if (b > a) {
        if (card) { F = yield gpuDown(F); card = false; statsF = null; sl = null; }
        const T = A => { if (!A) return A; const o = new Float64Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) o[i * N + j] = A[j * N + i]; return o; };
        F = Object.assign(Object.create(Object.getPrototypeOf(F)), F, { re: T(F.re), im: T(F.im), re2: T(F.re2), im2: T(F.im2), ax: F.ay, ay: F.ax });
        [qx, qy] = [qy, qx]; [wix, wiy] = [wiy, wix];
        const t0 = tr; tr = (x, y) => t0(y, x); swapped = true;
      }
    }
  }
  const edgeFn = ev.surf ? (ev.surf.maskMargin || ((u, v) => ev.surf.semi - Math.hypot(u, v))) : null;
  const maskFn = ev.surf && ev.surf.maskFn;
  // a face whose coating changes across it (a graded disc's matching layer): the scalar field takes each sample's own
  // transmission against the beam's ray's, which the beam's power already carries (the polarised field has it per sample)
  const coatAt = !F.re2 && ev.surf && ev.surf.coatAt && ev.mode === 'T' ? polCoeff(ev, lam0 * 1e6) : null;
  const coatRef = coatAt ? Math.hypot(...coatAt(ev.cth, isFinite(ev.ly) ? ev.ly : 0, 0).slice(0, 2)) || 1 : 1;
  // the local quadratic and magnification, from four rays close in
  const hh = 1e-3 * Math.min(wix, wiy, Math.max(popClear(ev), 1e-6));
  let bx = 0, by = 0, Ax = 1, Ay = 1, Ai = null;
  if (tr) {
    const px = tr(hh, 0), mx = tr(-hh, 0), py = tr(0, hh), my = tr(0, -hh);
    Ax = (px[1] - mx[1]) / (2 * hh); Ay = (py[2] - my[2]) / (2 * hh);
    // what is left of a turn of the image (a Dove prism rolled): where each output sample comes
    // from, by the whole 2x2 map, not each axis on its own
    const Axy = (py[1] - my[1]) / (2 * hh), Ayx = (px[2] - mx[2]) / (2 * hh);
    if (Math.abs(Axy) + Math.abs(Ayx) > 1e-9 * (Math.abs(Ax) + Math.abs(Ay))) { const det = Ax * Ay - Axy * Ayx; Ai = [Ay / det, -Axy / det, -Ayx / det, Ax / det]; }
    if (ev.surf && ev.mode !== 'P' && !(ev.surf.odd && ev.surf.odd[0])) {
      // a jump in path across the tiny step is an edge in the phase (a mask's step, a
      // vortex's cut), not a curvature: only a smooth path gives the pilot a lens. Nor is
      // an axicon's tip: its cone goes in whole as the aberration.
      const jump = u => Math.abs(u) > 0.05 * lam0;
      if (!jump(px[0] + mx[0]) && !jump(px[0] - mx[0])) bx = -k0 * (px[0] + mx[0]) / (2 * hh * hh);
      if (!jump(py[0] + my[0]) && !jump(py[0] - my[0])) by = -k0 * (py[0] + my[0]) / (2 * hh * hh);
      // a mask finer than the beam (a grating, a diffuser): the lens it makes of the whole beam is
      // the trend of its slope across the beam, not its curvature where the ray crosses one line
      // of it (see maskBeamFit, by which the tracer set the beam's way on)
      if (ev.mfit) { bx = -k0 * lam0 * ev.mfit.cu / (2 * ev.cth * ev.cth); by = -k0 * lam0 * ev.mfit.cv / 2; }
    }
  }
  const aAx = Math.abs(Ax) || 1, aAy = Math.abs(Ay) || 1;
  // a thin element: q' = A q / (C q + D), D = (n1/n2)/A, C from the phase -k2 C A x^2 / 2
  const through = (q, A, b) => {
    const C = -2 * b / (k2 * A), D = n1 / (n2 * A);
    const dr = C * q[0] + D, di = C * q[1], nr = A * q[0], ni = A * q[1], den = dr * dr + di * di;
    return [(nr * dr + ni * di) / den, (ni * dr - nr * di) / den];
  };
  let qxo = through(qx, aAx, bx), qyo = through(qy, aAy, by);
  // (what those did, for whoever follows an opening's edge through the surface: opensOn in beam-tree.js)
  const abcd = { x: [aAx, -2 * bx / (k2 * aAx), n1 / (n2 * aAx)], y: [aAy, -2 * by / (k2 * aAy), n1 / (n2 * aAy)], swapped };
  const iRxi = popInvR(qx), iRyi = popInvR(qy), iRxo = popInvR(qxo), iRyo = popInvR(qyo);
  const traced = ev.surf && ev.mode !== 'P' && !paraxial;
  // a grid for what comes out: the pilot's width, or less if the aperture will cut it
  const a = popClear(ev);
  let wxo = Math.max(1e-9, Math.min(popW(qxo[0], qxo[1], lam2), aAx * a));
  // (slits that run the whole way up cut nothing out of the plane: there the light keeps its own
  // width, and a grid sized to the slit's width would cut the beam's wings, 1% of its amplitude,
  // off the top and bottom)
  const longSlit = ev.mask && ev.mask.slits && !(ev.mask.h > 0);
  const wyo = Math.max(1e-9, Math.min(popW(qyo[0], qyo[1], lam2), longSlit ? Infinity : aAy * a));
  // An opening off to one side must still fit on the grid, which stays on the reference ray;
  // so must light that arrives off to one side, where it lands after this surface
  if (ev.mask && ev.mask.shape !== 'knife' && ev.mask.shape !== 'disc')
    wxo = Math.max(wxo, 2.4 * (Math.abs(ev.ly - ev.mask.o) + (ev.mask.ext || ev.mask.a)) * ev.cth * aAx / Math.sqrt(Math.PI * N));
  let wyo2 = wyo;
  {
    const Sin = pol && pol.fixed ? { power: 0 } : statsIn(), G2 = Math.sqrt(Math.PI * N);   // a replayed grid needs none of this
    if (Sin.power > 0) {
      wxo = Math.max(wxo, 2.4 * (Math.abs(Sin.cx) * aAx + 1.5 * Sin.wx * aAx) / G2);
      wyo2 = Math.max(wyo, 2.4 * (Math.abs(Sin.cy) * aAy + 1.5 * Sin.wy * aAy) / G2);
    }
  }
  // the aberration at an input point: traced phase plus the incoming wave, less the
  // outgoing reference at the ray's true landing point; smooth wherever it is sampled
  const abAt = (x, y, r) => -k0 * r[0] - bx * x * x - by * y * y
    + popPhiExact(k1, iRxi, iRyi, x, y) - popPhiPar(k1, iRxi, iRyi, x, y)
    - popPhiExact(k2, iRxo, iRyo, r[1], r[2]) + popPhiPar(k2, iRxo, iRyo, Ax * x, Ay * y);
  // A grid fine enough for the aberration's steepest slope g needs L < N pi / 2g; the
  // same limit makes the far-field grid wide enough for the blur it causes
  // (a face with a power of its own at an angle to the grid, a rolled cylinder's, bends the light by x y too, whose slope is
  // nothing along either axis and grows off it)
  let bxy = 0;
  if (tr && traced && !maskFn) {
    const c = [[hh, hh], [-hh, -hh], [hh, -hh], [-hh, hh]].map(([x, y]) => { const q = tr(x, y); return q[4] ? abAt(x, y, q) : NaN; }), m = Math.abs(c[0] + c[1] - c[2] - c[3]) / (4 * hh * hh);
    if (m * wix * wiy > 0.1) bxy = m;
  }
  const slope = (w, alongX) => {
    if (!traced) return 0;
    let g = 0, prev = null;
    for (let i = 0; i <= 40; i++) {
      const u = (i / 20 - 1) * 2.5 * w, r = alongX ? tr(u, 0) : tr(0, u);
      if (!r[4] || r[3] < 0) { prev = null; continue; }
      let v = alongX ? abAt(u, 0, r) : abAt(0, u, r);
      // a mask's whole-wave resets are no slope (its delay, d waves, is a phase of -2 pi d)
      if (prev !== null && maskFn) v = prev[1] + (v - prev[1]) + 2 * Math.PI * maskResets(maskFn, prev[2], prev[3], r[6], r[7], lam0);
      if (prev !== null) g = Math.max(g, Math.abs(v - prev[1]) / Math.abs(u - prev[0]));
      prev = [u, v, r[6], r[7]];
    }
    return g + bxy * 2.5 * (alongX ? wiy : wix);
  };
  // what the surface adds, and what the light already carries (a field leaving an aberrating
  // lens arrives at the next surface with its phase already steep, whatever that surface adds)
  const replay = !!(pol && pol.fixed);
  // A mask finer than the beam is finer than the 41 points above too. Its slope is known from the
  // fit made of it across the beam (maskBeamFit): the steepest it has, 2 pi su, and since light a
  // phase that swings sends out reaches past its steepest slope by a few times the rate it swings
  // at (a sinusoidal phase grating's orders past beta by Carson's rule and its tail), half of
  // that slope and four times the rate, whichever asks for more.
  const mf2 = ev.mfit && traced ? ev.mfit : null;
  const maskG = (g, su, ku, c) => mf2 ? Math.max(g, 2 * Math.PI * su / c, (2 * Math.PI * su + 4 * ku) / (2 * c)) : g;
  const ownX = replay ? 0 : maskG(slope(wix, true), mf2 && mf2.su, mf2 && mf2.ku, ev.cth) / aAx, ownY = replay ? 0 : maskG(slope(wiy, false), mf2 && mf2.sv, mf2 && mf2.kv, 1) / aAy;
  const gx = replay ? 0 : ownX + (sl ? sl.gx : field2Slope(F, 'x')) / aAx, gy = replay ? 0 : ownY + (sl ? sl.gy : field2Slope(F, 'y')) / aAy;
  let steep = 0;
  // (said of the surface whose own slope is too steep for the grid, not of what the light brings: a clipped edge's
  // fringes, met down to a hundred-millionth of the brightest light, are as steep as any grid, and hold none to speak of)
  const span = (w, g, own, hold, sub) => {
    let L = G * w;
    if (g > 0) L = Math.min(L, N * Math.PI / (2 * g));
    // (as wide as the light, short of where the slope the surface itself adds would outrun the samples; a slit's pattern,
    // read between its samples, all of it)
    const held = own > 0 && !sub ? Math.min(hold, N * Math.PI / (2 * own)) : hold;
    if (held > L) L = held;
    if (L < 5 * w) { if (own > 0 && N * Math.PI / (2 * own) < 5 * w) steep = 1; L = 5 * w; }
    return L;
  };
  // The slope the light comes with is sampled as finely as the grid it came on, so the new grid is never made narrower than
  // the light (or that grid) for the sake of the faint fringes of an edge met before, which would lose the light off its
  // sides (the ring that goes past a lens, on its way through the next). Only what the surface adds of its own can ask for
  // that, and not of a slit's pattern, whose light is all an edge's
  const SinH = !replay ? statsIn() : null;
  const holdOf = (c, w, A, d) => SinH && SinH.power > 0 ? Math.min(N * d, 2.4 * (Math.abs(c) + 1.5 * w) * A) : 0;
  const ax = { d: span(wxo, gx, ownX, holdOf(SinH && SinH.cx, SinH && SinH.wx, aAx, F.ax.d), F.ax.sub) / N, z: qxo[0], zR: qxo[1] };
  const ay = { d: span(wyo2, gy, ownY, holdOf(SinH && SinH.cy, SinH && SinH.wy, aAy, F.ay.d), F.ay.sub) / N, z: qyo[0], zR: qyo[1] };
  // An object's shadow whose edge is three widths off the beam or more takes only the faint light out there: the field stays on
  // the samples it is on, neither read between them nor laid on a grid of the beam's own width, which would lose the ring
  // that goes past a lens
  const farShadow = !replay && ev.surf && ev.surf.shadowOf && !swapped && ev.surf.maskMargin(isFinite(ev.ly) ? ev.ly : 0, ev.hz !== undefined ? ev.hz - zOf(ev.surf.el) : 0) >= 3 * Math.max(wix, wiy, statsIn().wx, statsIn().wy);
  if (farShadow) { ax.d = F.ax.d; ay.d = F.ay.d; }
  // (and it is read between its samples past this surface too: a lens leaves as few of them to a fringe as the slit did)
  // (nor does a face of lenslets: each sends its piece out at slopes as steep as the samples carry, all over the beam)
  if (ev.mfit && ev.surf.tile) ax.sub = ay.sub = LETS_SUB;
  else {
    if (F.ax.sub || Ai && F.ay.sub) ax.sub = F.ax.sub || F.ay.sub;
    if (F.ay.sub || Ai && F.ax.sub) ay.sub = F.ay.sub || F.ax.sub;
  }
  // An edge that cuts the beam sends out fringes: the first is sqrt(lam t) wide at the next
  // surface, t on, and the later ones finer. The guard band that keeps a clean beam well
  // sampled near and far leaves too few samples inside the beam for them, so here the
  // sampling is chosen for that distance instead: sqrt(N) across the first fringe (which is as
  // fine there as a far-field step would make it; eight at the least), as far as a grid that
  // still holds the beam and the light the edge sends out over t allows.
  if (!replay && tNext > 0 && isFinite(tNext)) {
    const Sin = statsIn(), lam2 = lam0 / n2;
    let ex = false, ey = false;
    if (ev.mask) {
      const M = ev.mask, off = Math.abs(ev.ly - M.o);
      const near = M.shape === 'knife' ? off < 3 * wix : M.shape === 'disc' ? off - M.a < 3 * wix : true;
      if (near) { ex = true; ey = M.shape !== 'knife' && (!M.slits || M.h > 0); }
    } else if (ev.surf && ev.surf.shadowOf) ex = ey = !farShadow;        // an object's shadow: an edge across the beam
    else if (maskFn) {
      ex = maskJumps(maskFn, ev.ly, 0, 3 * wix / ev.cth, 0, lam0);
      ey = maskJumps(maskFn, ev.ly, 0, 0, 3 * wiy, lam0);
    } else if (ev.surf && ev.surf.onFace ? Math.abs(ev.surf.maskMargin(ev.ly, ev.hz !== undefined ? ev.hz - zOf(ev.surf.el) : 0)) * ev.cth < 2.5 * Math.min(wix, wiy) : popRimOff(ev) < 2.5 * Math.min(wix, wiy)) ex = ey = true;     // a rim that clips
    const fine = (st, w, c, has) => {
      if (!has) return;
      const C = Math.abs(c) + 3.5 * w;
      // N d / 2 >= C + lam t / (2 d), the edge's light out to the steepest angle the samples
      // carry: the smallest d that still holds it all
      const dHold = (C + Math.sqrt(C * C + N * lam2 * tNext)) / N;
      const d = Math.max(Math.sqrt(lam2 * tNext) / Math.max(8, Math.sqrt(N)), dHold);
      if (d < st.d) st.d = d;
      st.holdC = C;
    };
    fine(ax, Sin.wx * aAx, Sin.cx * aAx, ex);
    fine(ay, Sin.wy * aAy, Sin.cy * aAy, ey);
  }
  // A mask's smallest feature must be resolved: a disc, which leaves the beam its full size,
  // pulls the sampling in to a quarter of its diameter, as far as a grid that still spans the
  // beam allows. Whatever is still finer than three samples is flagged, not quietly smeared.
  let coarse = 0;
  if (!replay && ev.mask && ev.mask.shape !== 'knife') {
    const M = ev.mask, feat = 2 * M.a;
    if (M.shape === 'disc' || M.slits) {
      // a disc, or a slit along the bench: the samples pulled in to a quarter of the feature
      // (a slit only across itself, it runs the other way) while the grid still spans the beam
      const Sin = statsIn();
      // past a slit only its openings carry light, so the grid need span those, not the beam
      const spanX = M.slits ? 6 * (Math.abs(ev.ly - M.o) + (M.ext || M.a)) * ev.cth * aAx : 6 * Sin.wx * aAx + 2 * Math.abs(Sin.cx) * aAx, spanY = 6 * Sin.wy * aAy + 2 * Math.abs(Sin.cy) * aAy;
      ax.d = Math.min(ax.d, Math.max(feat * ev.cth * aAx / 4, spanX / N));
      if (M.shape === 'disc' || M.h > 0) ay.d = Math.min(ay.d, Math.max((M.h > 0 ? 2 * M.h : feat) * aAy / 4, spanY / N));
      // Samples d apart carry a slit's light out to lambda t / 2d either side, and what goes further is folded back over
      // the fringes: at a quarter of a slit that is inside its second dark fringe, and the seventh fringe of two slits
      // read four times too bright on any count of points. So a slit has eight samples or more where a grid a
      // quarter wider than its openings need has them to give, and up to 32 while it is half as wide again (which leaves
      // the narrowest fringe they make the samples to be read between).
      if (M.slits) {
        const across = (f, s) => Math.max(f / 32, Math.min(1.5 * s, Math.max(f / 8, 1.25 * s)));
        // (the finer the samples here, the further apart the pattern's: it is read between them)
        const finer = (st, d) => { if (d < st.d) { st.d = d; st.sub = SLIT_SUB; } };
        finer(ax, across(feat * ev.cth * aAx, spanX / N));
        if (M.h > 0) finer(ay, across(2 * M.h * aAy, 6 * M.h * aAy / N));
      }
    }
    if (feat * ev.cth * aAx < 3 * ax.d || (!M.slits || M.h > 0) && (M.slits ? 2 * M.h : feat) * aAy < 3 * ay.d) coarse = 1;
    // behind a disc, Poisson's spot at the next surface, 0.38 lambda t / a in radius: narrower
    // than three samples and its height is wrong (the round field carries the disc's light on
    // a grid of its own and gets it right; this one does not)
    if (M.shape === 'disc' && tNext > 0 && isFinite(tNext) && 0.38 * (F.lam0 / ev.n2) * tNext / (M.a * Math.min(aAx, aAy)) < 3 * Math.max(ax.d, ay.d)) coarse = 1;
  }
  // A face of lenslets: sixteen samples or more across each, and eight to a turn of the steepest slope they give, as far as a
  // grid that still spans the beam allows
  if (!replay && ev.mfit && ev.surf.tile) {
    const Sin = statsIn();
    for (const [st, w, c, k] of [[ax, Sin.wx, Sin.cx, ev.cth * aAx], [ay, Sin.wy, Sin.cy, aAy]]) {
      st.d = Math.min(st.d, Math.max(Math.min(st.d / 2, ev.surf.tile.p * k / 16), (6 * w + 2 * Math.abs(c)) * k / ev.cth / N));
      if (ev.surf.tile.p * k < 6 * st.d) coarse = 1;
    }
  }
  // and a mask's openings, where they are all it lets through, as a slit's: finer, 64 samples across, since a sample its
  // edge crosses keeps the power but not the amplitude of what passes, which makes the slit look wider by part of a sample
  if (!replay && maskFn && !swapped) {
    const Sin = statsIn();
    for (const [st, w, c, du, dv, k] of [[ax, Sin.wx, Sin.cx, 1, 0, ev.cth * aAx], [ay, Sin.wy, Sin.cy, 0, 1, aAy]]) {
      const reach = (3 * w + Math.abs(c)) / (du ? ev.cth : 1), o = maskOpenings(maskFn, ev.ly, 0, du * reach, dv * reach, lam0);
      if (!o) {
        // (a wire or a hair, the beam going by on both sides: its own light is a slit's of its width, out to far beyond the
        // beam's, and is carried as a slit's is, on a grid no wider than the beam needs and read between its samples)
        const f = maskBar(maskFn, ev.ly, 0, du * reach, dv * reach, lam0) * k, s = (6 * w + 2 * Math.abs(c)) * k / (du ? ev.cth : 1) / N;
        const d = f > 0 ? Math.max(f / 32, Math.min(1.5 * s, Math.max(f / 8, 1.25 * s))) : Infinity;
        if (d < st.d) { st.d = d; st.sub = SLIT_SUB; }
        if (f > 0 && f < 3 * st.d) coarse = 1;
        continue;
      }
      st.d = Math.min(st.d, Math.max(o[0] * k / 64, 6 * o[1] * k / N));
      if (o[0] * k < 3 * st.d) coarse = 1;
    }
  }
  const sphXi = !popInside(qx[0], qx[1]), sphYi = !popInside(qy[0], qy[1]);
  const sphXo = !popInside(qxo[0], qxo[1]), sphYo = !popInside(qyo[0], qyo[1]);
  const cx = bx + (sphXi ? -k1 / (2 * qx[0]) : 0) - (sphXo ? -k2 * Ax * Ax / (2 * qxo[0]) : 0);
  const cy = by + (sphYi ? -k1 / (2 * qy[0]) : 0) - (sphYo ? -k2 * Ay * Ay / (2 * qyo[0]) : 0);
  // a round trip of a cavity replays the first pass's grid, so every pass lands on one grid
  // and the round trip stays one linear operator
  const fixed = pol && pol.fixed;
  if (fixed) { ax.d = fixed.axd; ay.d = fixed.ayd; ax.sub = fixed.subx; ay.sub = fixed.suby; }
  // An axis an edge cuts, whose samples as they now stand hold the edge's light to the next
  // surface and follow the near-field step's phase there (N d^2 >= lambda t): it goes there on
  // them (see axisHeld), if it starts in its pilot's near field
  const heldTo = st => { const C = st.holdC; delete st.holdC; return C !== undefined && N * st.d * st.d >= lam2 * tNext * (1 - 1e-9) && N * st.d / 2 >= (C + lam2 * tNext / (2 * st.d)) * (1 - 1e-9); };
  const asX = fixed ? !!fixed.asx : heldTo(ax), asY = fixed ? !!fixed.asy : heldTo(ay);
  const vec = !!(F.re2 || F.g);
  let re = null, im = null, re2 = null, im2 = null;
  const arrays = () => { re = new Float64Array(N * N); im = new Float64Array(N * N); re2 = vec ? new Float64Array(N * N) : null; im2 = vec ? new Float64Array(N * N) : null; };
  if (!card) arrays();
  const pix = Math.max(ax.d / aAx, ay.d / aAy);
  // (by the area of the whole map where the face shears the beam as well, as one tipped and turned does)
  const g = Math.sqrt(Ai ? Math.abs(Ai[0] * Ai[3] - Ai[1] * Ai[2]) : 1 / (aAx * aAy));
  // Polarisation, sample by sample: the beam's frame either side (p along its in-plane
  // normal, with the parity sign), the surface's coefficients, or an element's Jones matrix
  let coef = null, jonesM = null, eIn = null, eOut = null;
  const pmS = new Float64Array(8);
  if (vec) {
    const dI = ev.dIn, dO = ev.dOut || ev.dIn, si = pol && pol.parIn ? 1 : -1, so = pol && pol.parOut ? 1 : -1;
    eIn = { sg: si, v: [-dI[1] * si, dI[0] * si, 0] }; eOut = { sg: so, v: [-dO[1] * so, dO[0] * so, 0] };
    // out of the plane: the beam's own axes either side (see beamAxes), p across it, s up it
    const ax3 = (d, sg) => { const l = Math.hypot(d[0], d[1], d[2]), u = [d[0] / l, d[1] / l, d[2] / l], [x, y] = beamAxes(u); return { sg, v: x.map(c => c * sg), u: y, d: u }; };
    if (ev.din3 && ev.din3[2]) eIn = ax3(ev.din3, si);
    if (ev.dout3 && ev.dout3[2]) eOut = ax3(ev.dout3, so);
    const el = ev.surf && ev.surf.el;
    if (ev.mode === 'P' && el && (JONES_TYPES.has(el.type) || ev.jm)) {
      const Jm = ev.jm || jonesOf(el), cj = v => [v[0], -v[1]];
      jonesM = Float64Array.from([cj(Jm[1][1]), cj(Jm[1][0]), cj(Jm[0][1]), cj(Jm[0][0])].flat());   // [ss, sp, ps, pp], each re, im
    } else coef = polCoeff(ev, lam0 * 1e6);
  }
  // the beam's axes in 3D where it rises (see beamAxes), for each sample's own way in
  const G3 = ev.din3 && (ev.din3[2] || swapped) ? (() => { const d = ev.din3, l = Math.hypot(d[0], d[1], d[2]), c = [d[0] / l, d[1] / l, d[2] / l], [ex, ey] = beamAxes(c); return { c, ex, ey }; })() : null;
  // phase that turns too fast only matters where there is light
  let peakIn = 0;
  if (!(pol && pol.fixed && pol.fixed.cache)) peakIn = statsIn().peak;     // (the brightest sample, which the statistics already hold)
  const darkIn = DARK_SAMPLE * peakIn;
  // a mask whose formula jumps inside a sample passes the sample's mean transmission; with its
  // amplitude at that mean its power would fall short, so the whole is rescaled to the mean power
  // (pArea against pAmp, both by the open area: what the edges and masks let through)
  let pArea = 0, pAmp = 0, pU = 0, pF = 0, pFe = 0;
  // The stop's own edges, where it is one (see edgeStep): a slit family's openings along it,
  // every edge of them, since a slit a few samples wide is as much its far edge as its near one.
  // Each leaves the step in eM and the ripple in eQ.
  const SM = ev.mask && edgeFn ? ev.mask : null, puS = ax.d / (aAx * ev.cth), pvS = ay.d / aAy, pxS = Math.max(puS, pvS);
  let slitOpen = null, eM = 1, eQ = 0;
  if (SM && SM.slits && ev.surf.el) { const bl = stopBlades(ev.surf.el); slitOpen = []; for (let i = 0; i + 1 < bl.length; i++) slitOpen.push(bl[i][1], bl[i + 1][0]); }
  // a round edge of radius R about (o, 0): the near side and the far one, along the line through its centre
  const roundEdge = (u, v, R, o) => {
    const du = u - o, rho = Math.hypot(du, v), au = Math.abs(du) * puS, av = Math.abs(v) * pvS, dE = rho > 0 ? Math.max(au, av) / rho : pxS;
    eM = edgeStep((R - rho) / dE) + edgeStep((R + rho) / dE) - 1;
    // (the ripple by the sample's size summed along the normal, not its larger part: on a diagonal
    // that is root 2 coarser, which keeps the ripple off the corner of what the samples carry)
    eQ = edgeRipple((R - rho) / (rho > 0 ? (au + av) / rho : pxS));
  };
  // (the slits' transmission depends on u alone: worked out once for each u, which a flat stop met square repeats down every column)
  const slitU = new Float64Array(N).fill(NaN), slitM = new Float64Array(N), slitQ = new Float64Array(N);
  const slitsAt = (u, i) => {
    if (slitU[i] !== u) {
      let m = 0, q = 0;
      for (let k = 0; k < slitOpen.length; k++) { const t = (u - slitOpen[k]) / puS; m += k & 1 ? -edgeStep(t) : edgeStep(t); q += edgeRipple(t); }
      slitU[i] = u; slitM[i] = m; slitQ[i] = q;
    }
    eM = slitM[i]; eQ = slitQ[i];
  };
  const edgeAt = (r, i) => {
    const u = r[6], v = r[7];
    if (SM) {
      if (SM.shape === 'disc') { roundEdge(u, v, SM.a, SM.o); eM = 1 - eM; return; }
      if (slitOpen) {
        slitsAt(u, i);
        if (SM.h > 0) { const t1 = (v + SM.h) / pvS, t2 = (v - SM.h) / pvS, mv = edgeStep(t1) - edgeStep(t2); eQ = eQ * mv + eM * (edgeRipple(t1) + edgeRipple(t2)); eM *= mv; }
      } else if (SM.shape === 'knife') { const t = -SM.side * (u - SM.o) / puS; eM = edgeStep(t); eQ = edgeRipple(t); }
      else roundEdge(u, v - (SM.ov || 0), SM.a, SM.o);
      // and the light that passes outside the plate
      if (Math.hypot(u, v) > SM.b - EDGE_K * pxS) { const open = eM, q = eQ; roundEdge(u, v, SM.b, 0); const past = 1 - eM; eM = open + past - open * past; eQ += q; }
      return;
    }
    if (!ev.surf.maskMargin) { if (isFinite(ev.surf.semi)) roundEdge(u, v, ev.surf.semi, 0); else { eM = 1; eQ = 0; } return; }          // a part's rim
    // any other edge (a zone's, the cut where a beam passes a rim): the nearest alone, by its distance and its normal
    const s0 = r[3];
    if (Math.abs(s0) >= EDGE_K * pxS) { eM = s0 > 0 ? 1 : 0; eQ = 0; return; }
    const e = 1e-4, gu = Math.abs(edgeFn(u + e, v) - edgeFn(u - e, v)) / (2 * e) * puS, gv = Math.abs(edgeFn(u, v + e) - edgeFn(u, v - e)) / (2 * e) * pvS, t = s0 / Math.max(1e-12, gu, gv);
    eM = edgeStep(t); eQ = edgeRipple(s0 / Math.max(1e-12, gu + gv));
  };
  // each sample's step and ripple, kept until the ripple's size is known (only where there is an edge)
  let EM = null, EQ = null, eA = 0, eB = 0, eC = 0;
  // A cavity's later round trips reuse what the first fixed pass worked out for each sample
  // (where it reads the incoming field, its phase and amplitude, its polarisation matrix),
  // so they cost an interpolation and a multiply, not a ray trace, per sample
  const cache = fixed ? fixed.cache : null, record = fixed && !cache ? { ok: new Uint8Array(N * N), c: new Float64Array(2 * N * N), pm: vec ? new Float64Array(8 * N * N) : null, has: new Uint8Array(N * N) } : null;
  // a polarised field at a surface with its own coefficients: each sample's slope is wanted with it
  const grad = vec && !!coef && !!tr;
  // (a mask's edge check, a row at a time: what each sample's neighbours read of the formula, see maskFootprintRow)
  const maskS = maskFn ? maskRows(N) : null;
  // (a surface the light only passes, s and p whole and the ray straight on: its matrix the short way, see polUnitTo)
  const unitPol = grad && coef.unit && ev.mode !== 'R' && !(ev.mode === 'T' && ev.surf && ev.surf.kind === 'refract' && n1 !== n2) && !(ev.surf && ev.surf.kind === 'grating') && eIn.sg === eOut.sg;
  // (the beam's own axis in, the same for every sample: taken out of the loop)
  const cInV = eIn && eIn.d ? eIn.d : [ev.dIn ? ev.dIn[0] : 0, ev.dIn ? ev.dIn[1] : 0, 0], cIn0 = cInV[0], cIn1 = cInV[1], cIn2 = cInV[2];
  // (a slit's pattern is read at the new samples' own places by twelve of its own, not by the loop's four: see field2At)
  if (!Ai && (F.ax.sub || F.ay.sub)) { statsIn(); F = field2At(F, ax.d / aAx, ay.d / aAy); }
  // The loop over samples, compiled (wasm/src/lib.rs surface_loop), for a polarised field at every surface the beam tree
  // carries it through (pol.compiled: a cavity's own passes, replayed or not, stay with the loop below, as does a
  // field turned a quarter and one that is not polarised). The same sums in the same order as the loop below. What only the page has is called back: a mask's formula, a coating's
  // coefficients, an outline that is not a circle, the browser's own cos, sin and hypot, and, for a face the compiled
  // loop has no ray for (stepped, diffractive, tipped or rolled), the trace itself. So the
  // numbers are this loop's.
  const TG = tr && !swapped && tr.geo && tr.geo.cyl >= 0 && (!maskFn || tr.geo.fn === maskFn) ? tr.geo : null;
  const WKS = tr && !(ev.mask && ev.mask.ov) && pol && pol.compiled && !swapped && !record && !cache && vec && (coef || jonesM) ? fieldWasm() : null;
  let wasmDone = false;
  // what the card has a pass for: a face with numbers for its ray, no mask, stop or outline, one coating all over
  const cardLoop = card && !!(WKS && WKS.surfaceLoop) && !!TG && !maskFn && !SM && !TG.margin && !(ev.surf && ev.surf.coatAt) && !!fieldGpu();
  if (card && !cardLoop) { F = yield gpuDown(F); card = false; arrays(); }
  if (WKS && WKS.surfaceLoop) {
    edgeStep(0);
    const Z3 = [0, 0, 0], eI = eIn, eO = eOut;
    // (a face with no numbers for its ray: the page's trace, and nothing of the ray's here)
    const T = TG || { H: Z3, di: Z3, dO: Z3, invRx: 0, invRy: 0, ox: 0, oy: 0, c: 1, s: 0, z: 0, zel: 0, n1: 1, n2: 1, D0: 0, y0: 0, sag0: 0, semi: ev.surf.semi, three: false, bend: 0, flat: true, cyl: 0,
      margin: ev.surf.maskMargin || null, sagS: new Float64Array(26), sagC: new Float64Array(26), gk: 0, gsign: 1, rk: null };
    const P = new Float64Array(186), ui = eI.u || [0, 0, 1], uo = eO.u || [0, 0, 1], cI = eI.d || [ev.dIn ? ev.dIn[0] : 0, ev.dIn ? ev.dIn[1] : 0, 0];
    const xi = T.exi || Z3, yi = T.eyi || Z3, xo = T.exo || Z3, yo = T.eyo || Z3;
    // a grating treats s and p alike and each keeps its own axis (see the loop below): one matrix for every sample
    const gratP = coef && ev.surf.kind === 'grating' ? (cc => [cc[0], -cc[1], 0, 0, 0, 0, cc[2], -cc[3]])(coef(1)) : null;
    const constA = maskFn && maskFn.amp && maskFn.constA != null ? maskFn.constA : NaN, constD = maskFn && maskFn.delay && maskFn.constD != null ? maskFn.constD : NaN;
    const refr = ev.mode === 'T' && ev.surf.kind === 'refract' && n1 !== n2;
    const [gX, gY] = G3 ? (swapped ? [G3.ey, G3.ex] : [G3.ex, G3.ey]) : [[0, 0, 0], [0, 0, 0]], gC = G3 ? G3.c : [0, 0, 0];
    P.set([F.ax.d, F.ay.d, ax.d, ay.d, Ax, Ay, darkIn, peakIn,
      T.H[0], T.H[1], T.H[2], T.di[0], T.di[1], T.di[2], T.dO[0], T.dO[1], T.dO[2],
      xi[0], xi[1], xi[2], yi[0], yi[1], yi[2], xo[0], xo[1], xo[2], yo[0], yo[1], yo[2],
      T.invRx, T.invRy, T.ox, T.oy, T.c, T.s, T.z, T.zel,
      T.n1, T.n2, T.D0, T.y0, T.sag0,
      lam0, T.semi, pix, ev.cth, aAx, aAy, k0, k1, k2,
      bx, by, iRxi, iRyi, iRxo, iRyo, cx, cy, g,
      sphXi ? 1 : 0, qx[0], sphYi ? 1 : 0, qy[0],
      eI.v[0], eI.v[1], eI.v[2], ui[0], ui[1], ui[2], eO.v[0], eO.v[1], eO.v[2], uo[0], uo[1], uo[2],
      cI[0], cI[1], cI[2], eI.sg, eO.sg,
      constA, constD, isFinite(T.semi) ? 1 : 0,
      T.three ? 1 : 0, T.bend, T.flat ? 1 : 0, T.cyl, maskFn ? 1 : 0, T.margin ? 1 : 0, traced ? 1 : 0, jonesM || gratP ? 2 : unitPol ? 0 : 1, Ai ? 1 : 0,
      Ai ? Ai[0] : 0, Ai ? Ai[1] : 0, Ai ? Ai[2] : 0, Ai ? Ai[3] : 0,
      G3 ? 1 : 0, gC[0], gC[1], gC[2], gX[0], gX[1], gX[2], gY[0], gY[1], gY[2],
      ev.mode === 'R' ? 1 : 0, refr ? 1 : 0, n1, n2]);
    if (jonesM || gratP) P.set(jonesM && !coef ? jonesM : gratP || jonesM, 111);
    P[119] = swapped ? 1 : 0;
    P.set(T.sagS, 120); P.set(T.sagC, 146);
    const slits = SM && SM.slits && slitOpen ? slitOpen : null;
    P.set([TG ? 0 : 1, T.gk, T.gsign, T.rk != null ? 1 : 0, T.rk || 0,
      SM ? 1 : 0, SM ? (SM.shape === 'disc' ? 1 : SM.shape === 'knife' ? 2 : 0) : 0, SM ? SM.a : 0, SM ? SM.o : 0, SM && isFinite(SM.b) ? SM.b : NaN, SM && SM.h > 0 ? SM.h : 0, SM ? SM.side : 0, slits ? slits.length : -1], 172);
    const pair = maskFn && !(maskFn.amp && maskFn.delay);
    if (card) {
      const Rc = gpuSurface(F.g, N, P, edgeTab, P[91] === 1 && coef ? cardCoef(ev, coef, cardCrit(P[109], P[110])) : null, P[83] === 1, cardCrit(P[109], P[110]));
      const so = gpuStats(Rc.g, N, ax.d, ay.d), at = yield gpuSums(N), sm = at(Rc.sums), a = at(so);
      [pU, pArea, pAmp, eA, eB, eC] = sm;
      if (sm[6]) steep = 1;
      cardS = [Rc.g, a];
    } else {
    const R = WKS.surfaceLoop(P, F, edgeTab, {
      amp: !maskFn ? null : pair ? (u, v) => maskFn(u, v, lam0)[0] : (u, v) => maskFn.amp(u, v, lam0),
      delay: !maskFn ? null : pair ? (u, v) => maskFn(u, v, lam0)[1] : (u, v) => maskFn.delay(u, v, lam0),
      foot: (u, v, du, dv) => maskFootprint(maskFn, u, v, du, dv, lam0, false),
      resets: (u0, v0, u1, v1) => maskResets(maskFn, u0, v0, u1, v1, lam0),
      edge: T.margin || edgeFn, coef, trace: tr, slits }, [re, im, re2, im2]);
    EM = R.EM; EQ = R.EQ;
    [pU, pF, pFe, pArea, pAmp, eA, eB, eC] = R.sums;
    if (R.sums[8]) steep = 1;
    }
    wasmDone = true;
  }
  if (wasmDone) { /* the samples are done */ } else if (cache) {
    for (let j = 0; j < N; j++) {
      let y = (j - N / 2) * ay.d / Ay;
      for (let i = 0; i < N; i++) {
        const o = j * N + i; if (!cache.ok[o]) continue;
        let x = (i - N / 2) * ax.d / Ax;
        if (Ai) { const xo = (i - N / 2) * ax.d, yo = (j - N / 2) * ay.d; x = Ai[0] * xo + Ai[1] * yo; y = Ai[2] * xo + Ai[3] * yo; }
        if (vec) interp2v(F, x, y); else interp2s(F, x, y);
        const ur = I2R, ui = I2I, c = cache.c[2 * o], s = cache.c[2 * o + 1];
        const sR = ur * c - ui * s, sI = ur * s + ui * c;
        if (!vec) { re[o] = sR; im[o] = sI; continue; }
        const vr = I2R2, vi = I2I2, pR = vr * c - vi * s, pI = vr * s + vi * c;
        if (!cache.has[o]) { re[o] = sR; im[o] = sI; re2[o] = pR; im2[o] = pI; continue; }
        const q = cache.pm, b = 8 * o;
        re[o] = q[b] * sR - q[b + 1] * sI + q[b + 2] * pR - q[b + 3] * pI; im[o] = q[b] * sI + q[b + 1] * sR + q[b + 2] * pI + q[b + 3] * pR;
        re2[o] = q[b + 4] * sR - q[b + 5] * sI + q[b + 6] * pR - q[b + 7] * pI; im2[o] = q[b + 4] * sI + q[b + 5] * sR + q[b + 6] * pI + q[b + 7] * pR;
      }
    }
  } else {
  for (let j = 0; j < N; j++) {
    const y0j = (j - N / 2) * ay.d / Ay;
    let prev = null, prevEdge = false, prevUV = null, prevBig = false;
    for (let i = 0; i < N; i++) {
      let x = (i - N / 2) * ax.d / Ax, y = y0j;
      if (Ai) { const xo = (i - N / 2) * ax.d, yo = (j - N / 2) * ay.d; x = Ai[0] * xo + Ai[1] * yo; y = Ai[2] * xo + Ai[3] * yo; }
      let edgeHere = false, curUV = null;
      if (grad) interp2g(F, x, y); else if (vec) interp2v(F, x, y); else interp2s(F, x, y);
      const ur = I2R, ui = I2I;
      let vr = 0, vi = 0;
      if (vec) { vr = I2R2; vi = I2I2; }
      // (nor is anything worked out for a sample with no light to speak of, under DARK_SAMPLE of the brightest sample's: its
      // ray, its mask and its polarisation would be the cost of every lit one's, for light that is not there. A cavity's
      // first pass keeps every sample, for the passes that replay it.)
      if (!record && ur * ur + ui * ui + vr * vr + vi * vi <= darkIn) { prev = null; continue; }
      pU += ur * ur + ui * ui + vr * vr + vi * vi;
      let m = 1, me = 1, ab = 0, fr = 1, fi = 0, PM = jonesM;
      if (tr) {
        const r = tr(x, y);
        if (vec && coef && r[4]) {
          // The light's own direction here, from the slope of its phase (the reference and what
          // the field adds to it), rather than the pilot's normal along which the trace was
          // launched: they part where the beam is aberrated, and polarisation turns with the ray.
          let d0 = r[8], d1 = r[9], d2 = r[10], e0 = r[14], e1 = r[15], e2 = r[16];
          const U0 = ur * ur + ui * ui + vr * vr + vi * vi;
          if (U0 > 1e-12 * peakIn) {
            // Im(conj(u) du) / |u|^2 over both components, du the field's slope here (read with it, see interp2g)
            const gx = (ur * I2DX[1] - ui * I2DX[0] + vr * I2DX[3] - vi * I2DX[2]) / U0 + (sphXi ? -k1 * x / qx[0] : 0);
            const gy = (ur * I2DY[1] - ui * I2DY[0] + vr * I2DY[3] - vi * I2DY[2]) / U0 + (sphYi ? -k1 * y / qy[0] : 0);
            const tx = -gx / k1, ty = -gy / k1;
            if (G3) {
              // the grid's axes in 3D: the beam's own (turned a quarter if the field was)
              const [gX, gY] = swapped ? [G3.ey, G3.ex] : [G3.ex, G3.ey];
              d0 = G3.c[0] + tx * gX[0] + ty * gY[0]; d1 = G3.c[1] + tx * gX[1] + ty * gY[1]; d2 = G3.c[2] + tx * gX[2] + ty * gY[2];
            } else { const c00 = ev.dIn[0], c01 = ev.dIn[1], ex00 = -ev.dIn[1], ex01 = ev.dIn[0]; d0 = c00 + tx * ex00; d1 = c01 + tx * ex01; d2 = ty; }
            const L = Math.hypot(d0, d1, d2); d0 = d0 / L; d1 = d1 / L; d2 = d2 / L;
            let N0 = r[11], N1 = r[12], N2 = r[13];
            let c = -(d0 * N0 + d1 * N1 + d2 * N2);
            if (c < 0) { N0 = -N0; N1 = -N1; N2 = -N2; c = -c; }
            if (ev.surf && ev.surf.kind === 'grating') {
              // the grating equation along the surface in the bench plane, as the tracer does
              const f = ev.surf.f, tY00 = -f.s, tY01 = f.c, nn0 = f.c, nn1 = f.s;
              const dn = d0 * nn0 + d1 * nn1;
              const tY = d0 * tY00 + d1 * tY01 + (ev.order || 0) * lam0 * linesPerMm(ev.surf.el) / n1, tZ = d2;
              const dN = (ev.mode === 'R' ? -1 : 1) * (dn < 0 ? -1 : 1) * Math.sqrt(Math.max(0, 1 - tY * tY - tZ * tZ));
              e0 = dN * nn0 + tY * tY00; e1 = dN * nn1 + tY * tY01; e2 = tZ;
            } else if (ev.mode === 'R') { e0 = d0 + 2 * c * N0; e1 = d1 + 2 * c * N1; e2 = d2 + 2 * c * N2; }
            else if (ev.mode === 'T' && ev.surf && ev.surf.kind === 'refract' && n1 !== n2) {
              const eta = n1 / n2, kk = 1 - eta * eta * (1 - c * c), m2 = eta * c - Math.sqrt(Math.max(0, kk));
              e0 = eta * d0 + m2 * N0; e1 = eta * d1 + m2 * N1; e2 = eta * d2 + m2 * N2;
            } else { e0 = d0; e1 = d1; e2 = d2; }
          }
          if (ev.surf && ev.surf.kind === 'grating') {
            // the grooves run out of the plane and this grating treats s and p alike, so each
            // keeps its own axis; a ray's plane of incidence is no guide once the grating has
            // turned it in the bench plane
            const cc = coef(1);
            pmS[0] = cc[0]; pmS[1] = -cc[1]; pmS[2] = 0; pmS[3] = 0; pmS[4] = 0; pmS[5] = 0; pmS[6] = cc[2]; pmS[7] = -cc[3];
          } else if (unitPol) polUnitTo(pmS, d0, d1, d2, eIn, eOut, cIn0, cIn1, cIn2);
          else polMatrixTo(pmS, coef, d0, d1, d2, r[11], r[12], r[13], e0, e1, e2, eIn, eOut, cIn0, cIn1, cIn2, r[6], r[7]);
          PM = pmS;
        }
        if (!r[4]) { prev = null; continue; }
        // The share of the sample on the open side, which is what the power is held to: for a
        // straight edge that share ramps across the pixel's own size in the direction the edge
        // cuts, |dm/du| du + |dm/dv| dv, not across the coarser of the two spacings.
        let ramp = pix;
        if (edgeFn && Math.abs(r[3]) < 2 * pix) {
          const e = 1e-4, pu = ax.d / (aAx * ev.cth), pv = ay.d / aAy;
          const gu = (edgeFn(r[6] + e, r[7]) - edgeFn(r[6] - e, r[7])) / (2 * e), gv = (edgeFn(r[6], r[7] + e) - edgeFn(r[6], r[7] - e)) / (2 * e);
          ramp = Math.max(1e-12, Math.abs(gu) * pu + Math.abs(gv) * pv);
        }
        const cov = Math.min(1, Math.max(0, 0.5 + r[3] / ramp));
        // and the edge as the samples can carry it (see edgeStep): the step, and the ripple's envelope
        if (edgeFn) edgeAt(r, i); else { eM = cov; eQ = 0; }
        // the transmission here: a mask's amplitude (its delay is already in the traced
        // path), or, where its formula jumps inside the sample, the mean over the sample
        fr = r[5]; fi = 0;
        if (coatAt && r[4]) { const c = coatAt(ev.cth, r[6], r[7]), g = Math.hypot(c[0], c[1]) / coatRef; fr *= g; }
        let T2 = fr * fr;
        if (maskFn) {
          const fp = maskFootprintRow(maskS, i, maskFn, r[6], r[7], ax.d / (aAx * ev.cth), ay.d / aAy, lam0, r[5], r[17]);
          if (fp) {
            sinCosTo(2 * Math.PI * r[17], surfSC);
            const c0 = surfSC[1], s0 = surfSC[0];
            fr = fp[0] * c0 - fp[1] * s0; fi = fp[0] * s0 + fp[1] * c0; T2 = fp[2];
            if (!traced) { fr = Math.hypot(fr, fi); fi = 0; }
          }
          const U0 = (ur * ur + ui * ui + vr * vr + vi * vi) * cov * T2;
          pF += U0; if (fp) pFe += U0;
          edgeHere = !!fp;
        }
        me = eM;
        if ((eM === 0 && eQ === 0 && cov === 0) || (fr === 0 && fi === 0)) { prev = null; continue; }
        const U = ur * ur + ui * ui + vr * vr + vi * vi, Uf = U * (fr * fr + fi * fi);
        pArea += U * T2 * cov; pAmp += Uf * cov;
        if (eM !== 1 || eQ !== 0) {
          if (!EM) { EM = new Float64Array(N * N).fill(1); EQ = new Float64Array(N * N); }
          EM[j * N + i] = eM; EQ[j * N + i] = eQ;
        }
        eA += Uf * eQ * eQ; eB += Uf * eM * eQ; eC += Uf * (eM * eM - cov);
        m = 1;
        if (traced) { ab = abAt(x, y, r); curUV = [r[6], r[7]]; }
      }
      // how fast the sampled phase turns from one sample to the next (a mask's step, which
      // its footprint average already handles, is not a slope; nor is a whole-wave reset, nor
      // one lone jump, which is a vortex's core: a slope the grid cannot follow runs on)
      const big = prev !== null && !edgeHere && !prevEdge && Math.abs(ab - prev) > 2 && !(maskFn && prevUV && curUV && Math.abs(ab - prev + 2 * Math.PI * maskResets(maskFn, prevUV[0], prevUV[1], curUV[0], curUV[1], lam0)) <= 2) && ur * ur + ui * ui + vr * vr + vi * vi > 1e-6 * peakIn && me > 0.01;
      if (big && prevBig) steep = 1;
      prevBig = big;
      prev = ab; prevEdge = edgeHere; prevUV = curUV;
      const ph = ab + cx * x * x + cy * y * y, amp = m * g, o = j * N + i;
      // (the sample's phase factor: sinCosTo's sine and cosine, the same steps as the compiled loop's)
      sinCosTo(ph, surfSC);
      const c0 = surfSC[1] * amp, s0 = surfSC[0] * amp;
      const c = c0 * fr - s0 * fi, s = c0 * fi + s0 * fr;
      if (record) {
        record.ok[o] = 1; record.c[2 * o] = c; record.c[2 * o + 1] = s;
        if (vec && PM) { record.has[o] = 1; record.pm.set(PM, 8 * o); }
      }
      const sR = ur * c - ui * s, sI = ur * s + ui * c;
      if (!vec) { re[o] = sR; im[o] = sI; continue; }
      const pR = vr * c - vi * s, pI = vr * s + vi * c;
      if (!PM) { re[o] = sR; im[o] = sI; re2[o] = pR; im2[o] = pI; continue; }
      const q = PM;                                    // [ss, sp, ps, pp], each re, im
      re[o] = q[0] * sR - q[1] * sI + q[2] * pR - q[3] * pI; im[o] = q[0] * sI + q[1] * sR + q[2] * pI + q[3] * pR;
      re2[o] = q[4] * sR - q[5] * sI + q[6] * pR - q[7] * pI; im2[o] = q[4] * sI + q[5] * sR + q[6] * pI + q[7] * pR;
    }
  }
  }
  const out = card ? { N, ax, ay, n: n2, lam0, g: cardS[0] } : { N, re, im, ax, ay, n: n2, lam0 };
  if (vec && !card) { out.re2 = re2; out.im2 = im2; }
  // (most rows of a grid hold no light: a row of zeros times a finite number is itself, and is passed over)
  // (c, q: a turn as well, by cos and sin)
  const scaleAll = (f, c = 1, q = 0) => {
    // (on the card: the factors gathered, and put on in one pass at the end)
    if (card) { kPend *= f; if (c !== 1 || q) kTurn = [c, q]; return; }
    const skip = f - f === 0;
    for (const [kr, ki] of fieldComps(out)) {
      const R = out[kr], I = out[ki];
      for (let j = 0; j < N; j++) {
        const a = j * N, b = a + N;
        let i = a;
        if (skip) while (i < b && R[i] === 0 && I[i] === 0) i++;
        if (c === 1 && !q) for (; i < b; i++) { R[i] *= f; I[i] *= f; }
        else for (; i < b; i++) { const r = R[i], m = I[i]; R[i] = f * (r * c - m * q); I[i] = f * (r * q + m * c); }
      }
    }
  };
  // The edges: each sample takes the step and so much of the ripple as brings the power to the open
  // area's, sum W (m + a q)^2 = sum W cov, W the light on the sample: a quadratic in a, of whose
  // roots the smaller is taken (with no root, the nearest it can come). A cavity's later passes
  // replay what the first worked out, sample by sample.
  if (EM) {
    const disc = eB * eB - eA * eC, al = eA > 0 ? (disc > 0 ? (eB >= 0 ? -eB + Math.sqrt(disc) : -eB - Math.sqrt(disc)) : -eB) / eA : 0;
    for (const [kr, ki] of fieldComps(out)) { const R = out[kr], I = out[ki]; for (let o = 0; o < N * N; o++) { const f = EM[o] + al * EQ[o]; if (f !== 1) { R[o] *= f; I[o] *= f; } } }
    if (record) for (let o = 0; o < N * N; o++) { const f = EM[o] + al * EQ[o]; if (f !== 1) { record.c[2 * o] *= f; record.c[2 * o + 1] *= f; } }
  }
  const areaScale = fixed ? fixed.areaScale : (pAmp > 0 && pArea > pAmp ? Math.sqrt(pArea / pAmp) : 1);
  if (areaScale !== 1) scaleAll(areaScale);
  // cut or not by what the edges and masks let through, not by how much a partial reflector
  // sends this way: the area-weighted power of the light that got past, against what came in
  const pIn = statsIn().power, S = card ? (a => statsFrom(out, a[0], a[1], a[2], a[3], a[4], a[7], a[5], NaN))(cardS[1]) : popStats2(out);
  const clipped = fixed ? fixed.clipped : pArea * g * g * ax.d * ay.d < pIn * (1 - 1e-4);
  let nxD = null, nyD = null;
  // A surface that cuts nothing loses nothing to its grid: what resampling the input onto
  // the new grid gains or loses is interpolation, and comes back out (see the round step)
  const isPol = ev.surf && ev.surf.el && (ev.surf.el.type === 'polariser' || ev.surf.el.type === 'isolator');
  const resScale = fixed ? fixed.resScale || 1 : (!clipped && ev.mode !== 'M' && !isPol && pU > 0 ? Math.sqrt(pIn / (pU * g * g * ax.d * ay.d)) : 1);
  if (resScale !== 1) scaleAll(resScale);
  // a width is never less than one sample's own, d / sqrt 12 as a deviation: all the light on one line of samples has no
  // width between them, but it fills that line
  const wOf = (w, d) => Math.max(w, d / Math.sqrt(3));
  // each axis's M^2 from the light's own spectrum (see the refit below)
  const M2 = axis => {
    const q = axis === 'x' ? qxo : qyo, st = axis === 'x' ? ax : ay, sph = !popInside(q[0], q[1]);
    const b = 0.5 * k2 * (popInvR(q) - (sph ? 1 / q[0] : 0));
    const lr = new Float64Array(N), li = new Float64Array(N), P = new Float64Array(N);
    const WK = fieldWasm(), fc = WK ? new Float64Array(N) : null, fs = WK ? new Float64Array(N) : null;
    // (the phase factor is one number for each sample along the line, whichever line: worked out once for the kernels)
    if (WK) for (let i = 0; i < N; i++) { const x = (i - N / 2) * st.d, ph = b * x * x; fc[i] = Math.cos(ph); fs[i] = Math.sin(ph); }
    for (const [kr, ki] of fieldComps(out)) {
      const R = out[kr], I = out[ki];
      if (WK) { WK.specPower(R, I, N, axis !== 'x', fc, fs, P); continue; }
      for (let j = 0; j < N; j++) {
        for (let i = 0; i < N; i++) {
          const o = axis === 'x' ? j * N + i : i * N + j, x = (i - N / 2) * st.d, ph = b * x * x, c = Math.cos(ph), s = Math.sin(ph);
          lr[i] = R[o] * c - I[o] * s; li[i] = R[o] * s + I[o] * c;
        }
        cdft(lr, li, -1);
        for (let m = 0; m < N; m++) P[m] += lr[m] * lr[m] + li[m] * li[m];
      }
    }
    let s0 = 0, s1 = 0, s2 = 0, se = 0;
    for (let m = 0; m < N; m++) { const f = (m - N / 2) / (N * st.d); s0 += P[m]; s1 += P[m] * f; s2 += P[m] * f * f; if (Math.abs(m - N / 2) > 0.4 * N) se += P[m]; }
    const sf = Math.sqrt(Math.max(0, s2 / s0 - (s1 / s0) ** 2)), sx = 0.5 * (axis === 'x' ? wOf(S.wx, ax.d) : wOf(S.wy, ay.d));
    // (and for the light a mask spreads: its spread in spatial frequency, and the share of it in the
    // outer fifth of what the samples can carry)
    spec[axis] = { sf, edge: se / s0 };
    return Math.max(1, 4 * Math.PI * sx * sf);
  };
  const spec = {};
  // A mask that cuts nothing can still spread the light: a phase grating sends it into orders, a
  // diffuser into a cone. The pilot went through the mask as through a lens and knows nothing of
  // that, so a near-field grid would never grow and the orders would run off its sides and come
  // back in at the other. So behind a phase mask the light's M^2 is measured too, and where it
  // spreads faster than the pilot would (whose own M^2, by the light's width here, is
  // pi w^2 Im(-1/q) / lambda), the pilot is refitted exactly as behind an edge.
  let mxS = 0, myS = 0, spread = false;
  if (!fixed && !clipped && (maskFn || ev.mfit) && traced && S.power > 0) {
    const own = (q, w) => Math.max(1, Math.PI * w * w * q[1] / ((q[0] * q[0] + q[1] * q[1]) * lam2));
    mxS = M2('x'); myS = M2('y');
    spread = mxS > SPREAD_M2 * own(qxo, S.wx) || myS > SPREAD_M2 * own(qyo, S.wy);
    // light at the edge of what the samples can carry: the mask sends some further out than
    // that, which comes back in as light at the wrong angle
    if (spec.x.edge > SPREAD_EDGE || spec.y.edge > SPREAD_EDGE) steep = 1;
  }
  // (nothing got through: there is no light to fit one to, and it stays as it was)
  const refitted = fixed ? (fixed.refit !== undefined ? fixed.refit : fixed.clipped) : clipped && S.power > 0 || spread;
  if (refitted && card) {
    // (the card has no pass for the refit: the field is brought back, with the factors it was owed)
    const L = yield gpuDown(out), k = kPend;
    out.re = L.re; out.im = L.im; out.re2 = L.re2; out.im2 = L.im2; delete out.g;
    card = false; kPend = 1;
    if (k !== 1) scaleAll(k);
  }
  if (refitted) {
    // refit each pilot to what got through: curvature kept, width from the second moment.
    // Widths about the light's own centre: the pilot decides how fast the light spreads,
    // and so when to switch to the far-field step. (Measured about the axis instead, a narrow
    // slit off to one side looks like a wide slow beam, the near-field grid never grows, and
    // its light wraps round the grid's edges.) Reaching light off to one side is the grid's
    // job, below and at the next surface, not the pilot's.
    // The pilot must also spread as fast as the light does. A width alone cannot tell a
    // clean beam from light with fine structure inside it (two narrow slits far apart, a
    // comb): their width is set by the whole pattern, their spread by its finest part. So
    // each axis also gets the light's angular width, from its spectrum with the pilot's own
    // curvature taken off, and the pilot becomes an embedded Gaussian with that M^2: its
    // Rayleigh range is divided by M^2, and the switch to the far-field step comes as soon
    // as the light really spreads.
    const mx2 = fixed ? 1 : mxS || M2('x'), my2 = fixed ? 1 : myS || M2('y');
    const refitM = (q, w, m2) => {
      const den = q[0] * q[0] + q[1] * q[1], ir = q[0] / den, ii = -m2 * lam2 / (Math.PI * w * w), d2 = ir * ir + ii * ii;
      return [ir / d2, -ii / d2];
    };
    const nx = fixed ? fixed.nx : refitM(qxo, wOf(S.wx, ax.d), mx2), ny = fixed ? fixed.ny : refitM(qyo, wOf(S.wy, ay.d), my2);
    nxD = nx; nyD = ny;
    // the residual is held against the old references; swap them for the new ones
    const ref = (q, x) => popInside(q[0], q[1]) ? 0 : -k2 * x * x / (2 * q[0]);
    for (const [kr, ki] of fieldComps(out)) {
      const R = out[kr], I = out[ki];
      for (let j = 0; j < N; j++) {
        const yy = (j - N / 2) * ay.d, py0 = ref(qyo, yy) - ref(ny, yy);
        for (let i = 0; i < N; i++) {
          const o = j * N + i;
          if (R[o] === 0 && I[o] === 0) continue;
          const xx = (i - N / 2) * ax.d;
          cmulPhase(R, I, o, ref(qxo, xx) - ref(nx, xx) + py0, 1);
        }
      }
    }
    qxo = nx; qyo = ny;
    ax.z = nx[0]; ax.zR = nx[1]; ay.z = ny[0]; ay.zR = ny[1];
    // Light a mask spreads must still be on the grid at the next surface. A far-field step's grid
    // grows with the light; a near-field step keeps this one, and the light walks across it by its
    // angle times the distance: where three standard deviations of that leave it, say so.
    if (spread && tNext > 0 && isFinite(tNext)) for (const [st, c, w, sp] of [[ax, S.cx, S.wx, spec.x], [ay, S.cy, S.wy, spec.y]])
      if (popInside(st.z, st.zR) && popInside(st.z + tNext, st.zR) && Math.abs(c) + 1.5 * w + 3 * lam2 * sp.sf * tNext > N * st.d / 2) steep = 1;
  }
  if (asX && popInside(ax.z, ax.zR)) ax.as = tNext;
  if (asY && popInside(ay.z, ay.zR)) ay.as = tNext;
  const gs = Math.sqrt(gain === undefined ? 1 : gain);
  if (gs !== 1) scaleAll(gs);
  // The field's centre against the tracer's Jones vector for this branch: the same
  // coefficients give the same direction (polErr checks it), and what the tracer adds on top,
  // absorption in the glass since the last surface, comes in as a scale
  let polErr = 0;
  if (vec && pol && pol.Jin && pol.Jout) {
    const J = pol.Jin, cm = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
    let ps, pp;
    if (jonesM) {
      const Jm = ev.jm || jonesOf(ev.surf.el);
      pp = [cm(Jm[0][0], [J[2], J[3]])[0] + cm(Jm[0][1], [J[0], J[1]])[0], cm(Jm[0][0], [J[2], J[3]])[1] + cm(Jm[0][1], [J[0], J[1]])[1]];
      ps = [cm(Jm[1][0], [J[2], J[3]])[0] + cm(Jm[1][1], [J[0], J[1]])[0], cm(Jm[1][0], [J[2], J[3]])[1] + cm(Jm[1][1], [J[0], J[1]])[1]];
    } else if (coef) {
      // (a face met out of the bench's plane, tipped or by a beam that rises: its plane of incidence is turned from the
      // beam's own axes, so s and p mix there as at every sample, by the ray down the beam's middle)
      const r = tr && ev.surf && ev.surf.kind !== 'grating' ? tr(0, 0) : null;
      if (r && r[4] && Math.hypot(r[9] * r[13] - r[10] * r[12], r[10] * r[11] - r[8] * r[13]) > 1e-9) {
        const M = new Float64Array(8), at = (a, b) => [M[a] * J[0] + M[a + 1] * J[1] + M[b] * J[2] + M[b + 1] * J[3], M[a] * J[1] - M[a + 1] * J[0] + M[b] * J[3] - M[b + 1] * J[2]];
        polMatrixTo(M, coef, r[8], r[9], r[10], r[11], r[12], r[13], r[14], r[15], r[16], eIn, eOut, cIn0, cIn1, cIn2, r[6], r[7]);
        ps = at(0, 2); pp = at(4, 6);
      } else {
        const c = coef(ev.cth);
        ps = cm([c[0], c[1]], [J[0], J[1]]); pp = cm([c[2], c[3]], [J[2], J[3]]);
      }
    } else { ps = [J[0], J[1]]; pp = [J[2], J[3]]; }
    const nP = Math.hypot(ps[0], ps[1], pp[0], pp[1]), Jo = pol.Jout, nO = Math.hypot(...Jo), nI = Math.hypot(...J);
    // only where the centre carries light: where both are nothing (p light at a polariser set
    // for s) their ratio is rounding, and the field's light is all off the centre anyway
    if (nP > 1e-6 * nI && nO > 1e-6 * nI) {
      // (and, on light a modulator has shifted, the turn it and the way since put on the branch: pol.turn, conjugated as the
      // field is)
      let c = 1, q = 0;
      if (pol.turn) {
        c = ps[0] * Jo[0] + ps[1] * Jo[1] + pp[0] * Jo[2] + pp[1] * Jo[3]; q = ps[0] * Jo[1] - ps[1] * Jo[0] + pp[0] * Jo[3] - pp[1] * Jo[2];
        const h = Math.hypot(c, q) || 1; c /= h; q /= h;
      }
      scaleAll(nO / nP, c, -q);
      const off = (a, b) => Math.hypot((a[0] * c - a[1] * q) / nP - b[0] / nO, (a[0] * q + a[1] * c) / nP - b[1] / nO);
      polErr = Math.hypot(off(ps, [Jo[0], Jo[1]]), off(pp, [Jo[2], Jo[3]]));
    }
  }
  if (record) fixed.cache = record;
  if (!replay && pF > 0 && pFe > MASK_EDGE_SHARE * pF) coarse = 1;
  if (card && (kPend !== 1 || kTurn)) gpuScale(out.g, N, kPend, kTurn);
  if (wasCard && !card) return { field: gpuUp(out), clipped, steep, coarse, polErr, abcd, decision: null };
  return { field: out, clipped, steep, coarse, polErr, abcd, decision: { axd: ax.d, ayd: ay.d, asx: asX, asy: asY, subx: ax.sub, suby: ay.sub, clipped, refit: refitted, nx: nxD, ny: nyD, areaScale, resScale } };
}

