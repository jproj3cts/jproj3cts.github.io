import { wasmSpare } from '../engines/field-wasm.js';

/* ==========================================================================
   The discrete dipole approximation: a particle of any shape as point dipoles on a cubic
   lattice, each polarised by the incident field and by every other dipole's field
   (Purcell and Pennypacker 1973; Draine, Astrophys. J. 333, 848 (1988)).
   Fields go as exp(-i w t); lengths in metres; k is the wave number in the medium and
   m = n + i kappa the particle's index relative to it. Units are the Gaussian ones the
   method is written in: a dipole p = alpha E with alpha a volume, its field
     E(r) = e^{ikr}/r [ k^2 (r^ x p) x r^ + (1 - ikr)/r^2 (3 r^ (r^.p) - p) ],
   so with E in V/m a far field is F e^{ikr}/r with F = k^2 (1 - r^r^) sum p_j e^{-ik r^.r_j}
   in volts, and cross-sections come out in m^2 whatever the unit of E.
   The polarisability is the lattice dispersion relation's (Draine and Goodman, Astrophys. J.
   405, 685 (1993)): the Clausius-Mossotti value corrected to order (kd)^2 so that an infinite
   lattice of these dipoles carries a wave of the material's own index, with the radiative
   reaction -(2/3) i (kd)^3. The equations (1/alpha) p_j - sum_{k != j} G_jk p_k = E_inc,j
   are solved by BiCGStab; the product is the direct one, O(N^2), each pair's tensor read from
   a table by the pair's lattice offset, or a convolution by FFT (ddaConv); both also in the
   WebAssembly kernels, which run where they are in.
   Pure: nothing of the bench here.
   ========================================================================== */

/* a shape's volume (m^3): D its diameter, L its whole length along its axis (a sphere has only D) */
export function ddaVolume(shape, D, L) {
  if (shape === 'cylinder') return Math.PI / 4 * D * D * L;
  if (shape === 'capsule') { const c = Math.max(0, L - D); return Math.PI / 4 * D * D * c + Math.PI / 6 * D * D * D; }
  if (shape === 'spheroid') return Math.PI / 6 * D * D * L;
  return Math.PI / 6 * D * D * D;
}
/* whether a point of the body frame (z along the axis, the origin at the centre) is inside */
export function ddaInside(shape, D, L, x, y, z) {
  const a = D / 2, r2 = x * x + y * y;
  if (shape === 'cylinder') return r2 <= a * a && Math.abs(z) <= L / 2;
  if (shape === 'capsule') { const c = Math.max(0, L - D) / 2, dz = Math.max(0, Math.abs(z) - c); return r2 + dz * dz <= a * a; }
  if (shape === 'spheroid') return r2 / (a * a) + z * z / (L * L / 4) <= 1;
  return r2 + z * z <= a * a;
}
/* The lattice. The spacing asked for is d; the sites inside the shape are kept, and the
   spacing then set so that N d^3 is the shape's true volume (the shape's outline is the
   lattice's, a little jagged; its volume is exact). Returns { N, d, nx, ny, nz, ix, iy, iz }
   with the sites' whole-number places, and x, y, z their body-frame positions (m). */
export function ddaLattice(shape, D, L, d0) {
  const Lz = shape === 'sphere' ? D : L;
  const nx = Math.max(1, Math.round(D / d0)), nz = Math.max(1, Math.round(Lz / d0));
  // the lattice is centred on the body: sites at (i + 1/2 - n/2) d, d fitted to each extent
  const dx = D / nx, dz = Lz / nz, ix = [], iy = [], iz = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < nx; j++) for (let i = 0; i < nx; i++) {
    const x = (i + 0.5 - nx / 2) * dx, y = (j + 0.5 - nx / 2) * dx, z = (k + 0.5 - nz / 2) * dz;
    // (dx and dz differ by a rounding only: the test is made on the shape as drawn, the lattice then made cubic)
    if (ddaInside(shape, D, Lz, x, y, z)) { ix.push(i); iy.push(j); iz.push(k); }
  }
  const N = ix.length;
  if (!N) return { N: 1, d: Math.cbrt(ddaVolume(shape, D, Lz)), nx: 1, ny: 1, nz: 1, ix: Int32Array.of(0), iy: Int32Array.of(0), iz: Int32Array.of(0), x: Float64Array.of(0), y: Float64Array.of(0), z: Float64Array.of(0) };
  const d = Math.cbrt(ddaVolume(shape, D, Lz) / N);
  const X = new Float64Array(N), Y = new Float64Array(N), Z = new Float64Array(N);
  for (let q = 0; q < N; q++) { X[q] = (ix[q] + 0.5 - nx / 2) * d; Y[q] = (iy[q] + 0.5 - nx / 2) * d; Z[q] = (iz[q] + 0.5 - nz / 2) * d; }
  return { N, d, nx, ny: nx, nz, ix: Int32Array.from(ix), iy: Int32Array.from(iy), iz: Int32Array.from(iz), x: X, y: Y, z: Z };
}
/* The spacing for a run: |m| k d <= 0.5 (the phase across a cell, inside the material), and
   at least `across` dipoles over the smallest dimension so that its outline is drawn; no
   more than nMax dipoles, the spacing opened out to hold that. Returns the lattice with
   mkd, across (as made), coarse (|m| k d above 0.5, or fewer than 6 across) and capped. */
export function ddaPlan(shape, D, L, k, mAbs, opts) {
  const o = opts || {}, across = o.across || 12, nMax = o.nMax || 12000;
  const small = Math.min(D, shape === 'sphere' ? D : L), V = ddaVolume(shape, D, shape === 'sphere' ? D : L);
  let d = Math.min(0.5 / (mAbs * k), small / across), capped = false;
  if (V / (d * d * d) > nMax) { d = Math.cbrt(V / nMax); capped = true; }
  let lat = ddaLattice(shape, D, L, d);
  // (rounding the extents to whole cells can overshoot the cap a little: open out once more)
  for (let it = 0; it < 4 && lat.N > nMax * 1.05; it++) { d *= Math.cbrt(lat.N / nMax) * 1.01; lat = ddaLattice(shape, D, L, d); capped = true; }
  const mkd = mAbs * k * lat.d, got = small / lat.d;
  return Object.assign(lat, { mkd, across: got, capped, coarse: mkd > 0.5 + 1e-9 || got < 5.5 });
}
/* The polarisability of one cell, [re, im] (m^3). how: 'ldr' the lattice dispersion relation
   (dir the light's direction and pol its polarisation, unit vectors of the body frame; pol
   may be complex, [xr, xi, yr, yi, zr, zi]), 'cm' Clausius-Mossotti with the radiative
   reaction alone */
export function ddaAlpha(mr, mi, k, d, how, dir, pol) {
  const er = mr * mr - mi * mi, ei = 2 * mr * mi;                       // eps = m^2
  // (eps - 1) / (eps + 2)
  const nr = er - 1, ni = ei, dr = er + 2, di = ei, d2 = dr * dr + di * di;
  const cr = (nr * dr + ni * di) / d2, ci = (ni * dr - nr * di) / d2;
  const f = 3 * d * d * d / (4 * Math.PI), a0r = f * cr, a0i = f * ci;
  const kd = k * d;
  let qr = 0, qi = -(2 / 3) * kd * kd * kd;                              // the bracket's correction
  if (how !== 'cm') {
    let S = 0;
    if (dir && pol) for (let c = 0; c < 3; c++) S += dir[c] * dir[c] * (pol.length === 6 ? pol[2 * c] * pol[2 * c] + pol[2 * c + 1] * pol[2 * c + 1] : pol[c] * pol[c]);
    const b1 = -1.8915316, b2 = 0.1648469, b3 = -1.7700004;
    qr += (b1 + er * (b2 + b3 * S)) * kd * kd; qi += ei * (b2 + b3 * S) * kd * kd;
  }
  // alpha = a0 / (1 + (a0 / d^3) q)
  const sr = a0r / (d * d * d), si = a0i / (d * d * d);
  const br = 1 + sr * qr - si * qi, bi = sr * qi + si * qr, b2n = br * br + bi * bi;
  return [(a0r * br + a0i * bi) / b2n, (a0i * br - a0r * bi) / b2n];
}
/* every pair's tensor by lattice offset: 12 numbers an offset (xx, xy, xz, yy, yz, zz, each
   re and im), the offset (a, b, c) at ((c + nz - 1) sy + (b + ny - 1)) sx + (a + nx - 1) */
/* (kept: a particle turned, or lit another way, has the same lattice and the same table; the last few are held) */
const DDA_TABLES = new Map();
function ddaTable(lat, k) {
  const key = [lat.nx, lat.ny, lat.nz, lat.d, k].join(), was = DDA_TABLES.get(key);
  if (was) return was;
  const made = ddaTableMake(lat, k);
  DDA_TABLES.set(key, made);
  while (DDA_TABLES.size > 3) DDA_TABLES.delete(DDA_TABLES.keys().next().value);
  return made;
}
function ddaTableMake(lat, k) {
  const { nx, ny, nz, d } = lat, sx = 2 * nx - 1, sy = 2 * ny - 1, sz = 2 * nz - 1;
  const T = new Float64Array(12 * sx * sy * sz);
  let o = 0;
  for (let c = 1 - nz; c < nz; c++) for (let b = 1 - ny; b < ny; b++) for (let a = 1 - nx; a < nx; a++, o += 12) {
    if (!a && !b && !c) continue;
    const x = a * d, y = b * d, z = c * d, r = Math.sqrt(x * x + y * y + z * z), ux = x / r, uy = y / r, uz = z / r;
    const kr = k * r, er = Math.cos(kr) / r, ei = Math.sin(kr) / r;
    // e^{ikr}/r [ A (1 - uu) + B (3 uu - 1) ],  A = k^2,  B = (1 - ikr) / r^2
    const A = k * k, Br = 1 / (r * r), Bi = -kr / (r * r);
    const put = (q, uu, same) => {
      const tr = (same ? A * (1 - uu) : -A * uu) + Br * (3 * uu - (same ? 1 : 0)), ti = Bi * (3 * uu - (same ? 1 : 0));
      T[o + 2 * q] = er * tr - ei * ti; T[o + 2 * q + 1] = er * ti + ei * tr;
    };
    put(0, ux * ux, true); put(1, ux * uy, false); put(2, ux * uz, false); put(3, uy * uy, true); put(4, uy * uz, false); put(5, uz * uz, true);
  }
  return { T, sx, sy, sz };
}
/* A solver for one lattice: { lat, solve*(E, opts), apply(p, out) }.
   solve is a generator (so a long run can report and be stopped between steps): it yields
   { iter, resid } each iteration and returns { p, iters, resid, converged }. E and p are
   Float64Array(6 N): each dipole's x, y, z, re then im, in the body frame. */
/* ---------- The dipoles' sum as a convolution ----------
   sum_q G(r_j - r_q) p_q is a convolution over the lattice's box: the table's six tensor components laid on a box at
   least twice the lattice each way (a power of two), Fourier transformed once (kept with the table), and each sum is then
   three transforms in, a product, and three back: N log N where the direct sum is N^2. The same sum to rounding. */
function fftLine(re, im, n, cos, sin, rev) {
  for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, step = n / size;
    for (let s = 0; s < n; s += size) for (let m = 0; m < half; m++) {
      const wr = cos[m * step], wi = sin[m * step], a = s + m, b = a + half;
      const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
      re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
    }
  }
}
function fftPlan(n, inv) {
  const cos = new Float64Array(n / 2 || 1), sin = new Float64Array(n / 2 || 1), rev = new Int32Array(n), bits = Math.round(Math.log2(n));
  for (let m = 0; m < n / 2; m++) { const a = (inv ? 2 : -2) * Math.PI * m / n; cos[m] = Math.cos(a); sin[m] = Math.sin(a); }
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  return { n, cos, sin, rev, lr: new Float64Array(n), li: new Float64Array(n) };
}
/* a 3D transform in place of a box (Mx, My, Mz; x fastest), re and im apart */
function fft3(re, im, P, inv) {
  const [px, py, pz] = inv ? P.inv : P.fwd, Mx = px.n, My = py.n, Mz = pz.n;
  const pass = (pl, count, at, stride) => {
    const { lr, li, n } = pl;
    for (let c = 0; c < count; c++) {
      const o = at(c);
      for (let i = 0; i < n; i++) { lr[i] = re[o + i * stride]; li[i] = im[o + i * stride]; }
      fftLine(lr, li, n, pl.cos, pl.sin, pl.rev);
      for (let i = 0; i < n; i++) { re[o + i * stride] = lr[i]; im[o + i * stride] = li[i]; }
    }
  };
  pass(px, My * Mz, c => c * Mx, 1);
  pass(py, Mx * Mz, c => (c % Mx) + Math.floor(c / Mx) * Mx * My, Mx);
  pass(pz, Mx * My, c => c, Mx * My);
}
const pow2 = n => { let m = 1; while (m < n) m <<= 1; return m; };
/* ---------- The sums in WebAssembly ----------
   The same sums in Rust (wasm/src/lib.rs: dda_fft3, dda_conv, dda_direct), each operation in the JavaScript's order, so
   the dipoles come out the same to the last bit. The boxes stay in the module's memory from one product to the next
   (a second copy of the module, with memory of its own: wasmSpare), laid out for one lattice at a time: another
   lattice's product lays it out again. Where the module is not in, or has no room, the JavaScript below runs. */
const DDA_W = { owner: null, L: null };
/* (tests) which of the sums the module has been given */
const DDA_WAYS = new Set();
export const ddaWasmWays = () => DDA_WAYS;
function ddaLay(W, owner, bytes) {
  // the memory laid out for this owner: each of `bytes` (a name to a byte count) given its place, or null if there is no room
  if (DDA_W.owner === owner) return DDA_W.L;
  DDA_W.owner = null;
  W.X.mem_reset(W.base);
  const L = {};
  for (const [name, n] of Object.entries(bytes)) { L[name] = W.X.mem_alloc(n); if (!L[name]) return null; }
  DDA_W.owner = owner; DDA_W.L = L; L.fresh = true;
  return L;
}
function ddaConvW(W, lat, tab) {
  const { nx, ny, nz } = lat, Mx = pow2(2 * nx - 1), My = pow2(2 * ny - 1), Mz = pow2(2 * nz - 1), M = Mx * My * Mz, N = lat.N, owner = {};
  const Mm = Math.max(Mx, My, Mz), X = W.X;
  if (Mm < 2) return null;
  const lay = () => {
    const L = ddaLay(W, owner, { p: 48 * N, out: 48 * N, at: 4 * N, fwd: 16 * 9, inv: 16 * 9, tabs: 6 * (8 * Mm + 4 * Mm), K: 96 * M, X: 48 * M, Y: 16 * M });
    if (!L || !L.fresh) return L;
    L.fresh = false;
    const buf = W.mem.buffer, f64 = (q, n) => new Float64Array(buf, q, n), i32 = (q, n) => new Int32Array(buf, q, n), u32 = (q, n) => new Uint32Array(buf, q, n);
    // the six plans (each way, each axis), as fftPlan makes them
    let o = L.tabs;
    [[L.fwd, false], [L.inv, true]].forEach(([at, inv]) => [Mx, My, Mz].forEach((n, a) => {
      const P = fftPlan(n, inv), h = n / 2 || 1;
      f64(o, h).set(P.cos); f64(o + 8 * Mm / 2, h).set(P.sin); i32(o + 8 * Mm, n).set(P.rev);
      u32(at + 12 * a, 3).set([o, o + 8 * Mm / 2, o + 8 * Mm]);
      o += 12 * Mm;
    }));
    const A = i32(L.at, N);
    for (let j = 0; j < N; j++) A[j] = lat.ix[j] + Mx * (lat.iy[j] + My * lat.iz[j]);
    // the tensor's six components on the box, transformed
    for (let t = 0; t < 6; t++) {
      const re = f64(L.K + 16 * M * t, M), im = f64(L.K + 16 * M * t + 8 * M, M);
      re.fill(0); im.fill(0);
      for (let c = 1 - nz; c < nz; c++) for (let b = 1 - ny; b < ny; b++) for (let a = 1 - nx; a < nx; a++) {
        if (!a && !b && !c) continue;
        const q = 12 * (((c + nz - 1) * tab.sy + (b + ny - 1)) * tab.sx + (a + nx - 1)), g = ((a + Mx) % Mx) + Mx * (((b + My) % My) + My * ((c + Mz) % Mz));
        re[g] = tab.T[q + 2 * t]; im[g] = tab.T[q + 2 * t + 1];
      }
      X.dda_fft3(L.K + 16 * M * t, L.K + 16 * M * t + 8 * M, Mx, My, Mz, L.fwd);
    }
    return L;
  };
  if (!lay()) return null;
  return (p, out) => {
    const L = lay();
    if (!L) return null;
    new Float64Array(W.mem.buffer, L.p, 6 * N).set(p);
    X.dda_conv(L.p, L.out, N, L.at, Mx, My, Mz, L.K, L.X, L.Y, L.fwd, L.inv);
    DDA_WAYS.add('convolution');
    out.set(new Float64Array(W.mem.buffer, L.out, 6 * N));
    return out;
  };
}
function ddaDirectW(W, lat, tab, lin, c0, ir, ii) {
  const N = lat.N, owner = {}, T = tab.T;
  const lay = () => {
    const L = ddaLay(W, owner, { p: 48 * N, out: 48 * N, lin: 4 * N, T: 8 * T.length });
    if (!L || !L.fresh) return L;
    L.fresh = false;
    new Float64Array(W.mem.buffer, L.T, T.length).set(T); new Int32Array(W.mem.buffer, L.lin, N).set(lin);
    return L;
  };
  if (!lay()) return null;
  return (p, out) => {
    const L = lay();
    if (!L) return null;
    new Float64Array(W.mem.buffer, L.p, 6 * N).set(p);
    W.X.dda_direct(L.T, L.lin, c0, N, L.p, L.out, ir, ii);
    DDA_WAYS.add('direct sum');
    out.set(new Float64Array(W.mem.buffer, L.out, 6 * N));
    return out;
  };
}
function ddaConv(lat, tab) {
  const { nx, ny, nz } = lat, Mx = pow2(2 * nx - 1), My = pow2(2 * ny - 1), Mz = pow2(2 * nz - 1), M = Mx * My * Mz, N = lat.N;
  if (!tab.K) {
    const P = { fwd: [fftPlan(Mx), fftPlan(My), fftPlan(Mz)], inv: [fftPlan(Mx, true), fftPlan(My, true), fftPlan(Mz, true)] };
    const K = [];
    for (let t = 0; t < 6; t++) {
      const re = new Float64Array(M), im = new Float64Array(M);
      for (let c = 1 - nz; c < nz; c++) for (let b = 1 - ny; b < ny; b++) for (let a = 1 - nx; a < nx; a++) {
        if (!a && !b && !c) continue;
        const o = 12 * (((c + nz - 1) * tab.sy + (b + ny - 1)) * tab.sx + (a + nx - 1)), g = ((a + Mx) % Mx) + Mx * (((b + My) % My) + My * ((c + Mz) % Mz));
        re[g] = tab.T[o + 2 * t]; im[g] = tab.T[o + 2 * t + 1];
      }
      fft3(re, im, P);
      K.push([re, im]);
    }
    tab.K = { K, P, M };
  }
  const { K, P } = tab.K, at = new Int32Array(N);
  for (let j = 0; j < N; j++) at[j] = lat.ix[j] + Mx * (lat.iy[j] + My * lat.iz[j]);
  const X = [0, 1, 2].map(() => [new Float64Array(M), new Float64Array(M)]), Y = [0, 1, 2].map(() => [new Float64Array(M), new Float64Array(M)]);
  // the tensor's component for (row, column): xx xy xz / yx yy yz / zx zy zz
  const comp = [[0, 1, 2], [1, 3, 4], [2, 4, 5]];
  return (p, out) => {
    for (let c = 0; c < 3; c++) {
      const [re, im] = X[c]; re.fill(0); im.fill(0);
      for (let j = 0; j < N; j++) { re[at[j]] = p[6 * j + 2 * c]; im[at[j]] = p[6 * j + 2 * c + 1]; }
      fft3(re, im, P);
    }
    const [x0r, x0i] = X[0], [x1r, x1i] = X[1], [x2r, x2i] = X[2];
    for (let r = 0; r < 3; r++) {
      const [yr, yi] = Y[r], [ar, ai] = K[comp[r][0]], [br, bi] = K[comp[r][1]], [cr, ci] = K[comp[r][2]];
      for (let g = 0; g < M; g++) {
        yr[g] = ar[g] * x0r[g] - ai[g] * x0i[g] + br[g] * x1r[g] - bi[g] * x1i[g] + cr[g] * x2r[g] - ci[g] * x2i[g];
        yi[g] = ar[g] * x0i[g] + ai[g] * x0r[g] + br[g] * x1i[g] + bi[g] * x1r[g] + cr[g] * x2i[g] + ci[g] * x2r[g];
      }
      fft3(yr, yi, P, true);
      for (let j = 0; j < N; j++) { out[6 * j + 2 * r] = yr[at[j]] / M; out[6 * j + 2 * r + 1] = yi[at[j]] / M; }
    }
    return out;
  };
}
export const DDA_FFT_N = 400;            // dipoles from which the sum is taken as a convolution by FFT (ddaConv)
export function ddaSolver(lat, k, alpha, opts) {
  const N = lat.N, tab = ddaTable(lat, k), { T, sx, sy } = tab;
  const lin = new Int32Array(N), c0 = ((lat.nz - 1) * sy + (lat.ny - 1)) * sx + (lat.nx - 1);
  for (let j = 0; j < N; j++) lin[j] = (lat.iz[j] * sy + lat.iy[j]) * sx + lat.ix[j];
  const a2 = alpha[0] * alpha[0] + alpha[1] * alpha[1], ir = alpha[0] / a2, ii = -alpha[1] / a2;     // 1 / alpha
  // (by FFT where it is the quicker: the direct sum costs about N^2 pairs, the convolution about 32 of them a point of its box)
  const box = pow2(2 * lat.nx - 1) * pow2(2 * lat.ny - 1) * pow2(2 * lat.nz - 1), fftFrom = opts && opts.fftFrom;
  const byFft = fftFrom ? N >= fftFrom : N >= DDA_FFT_N && N * N > 32 * box;
  // (in the WebAssembly kernels where they are in, and for as long as they have room: the JavaScript's own is made
  // only when it is first wanted)
  const W = opts && opts.noWasm ? null : wasmSpare();
  let convW = byFft && W ? ddaConvW(W, lat, tab) : null, convJ = null, directW = !byFft && W ? ddaDirectW(W, lat, tab, lin, c0, ir, ii) : null;
  const conv = byFft ? (p, out) => {
    if (convW) { if (convW(p, out)) return out; convW = null; }
    return (convJ || (convJ = ddaConv(lat, tab)))(p, out);
  } : null;
  // out = (1/alpha) p - sum G p
  const apply = conv ? (p, out) => {
    conv(p, out);
    for (let q = 0; q < 6 * N; q += 2) { const pr = p[q], pi = p[q + 1]; out[q] = ir * pr - ii * pi - out[q]; out[q + 1] = ir * pi + ii * pr - out[q + 1]; }
    return out;
  } : (p, out) => {
    if (directW) { if (directW(p, out)) return out; directW = null; }
    for (let j = 0; j < N; j++) {
      const lj = lin[j] + c0;
      let xr = 0, xi = 0, yr = 0, yi = 0, zr = 0, zi = 0;
      for (let q = 0; q < N; q++) {
        if (q === j) continue;
        const o = 12 * (lj - lin[q]), b = 6 * q;
        const pxr = p[b], pxi = p[b + 1], pyr = p[b + 2], pyi = p[b + 3], pzr = p[b + 4], pzi = p[b + 5];
        const g0 = T[o], g1 = T[o + 1], g2 = T[o + 2], g3 = T[o + 3], g4 = T[o + 4], g5 = T[o + 5], g6 = T[o + 6], g7 = T[o + 7], g8 = T[o + 8], g9 = T[o + 9], g10 = T[o + 10], g11 = T[o + 11];
        xr += g0 * pxr - g1 * pxi + g2 * pyr - g3 * pyi + g4 * pzr - g5 * pzi;
        xi += g0 * pxi + g1 * pxr + g2 * pyi + g3 * pyr + g4 * pzi + g5 * pzr;
        yr += g2 * pxr - g3 * pxi + g6 * pyr - g7 * pyi + g8 * pzr - g9 * pzi;
        yi += g2 * pxi + g3 * pxr + g6 * pyi + g7 * pyr + g8 * pzi + g9 * pzr;
        zr += g4 * pxr - g5 * pxi + g8 * pyr - g9 * pyi + g10 * pzr - g11 * pzi;
        zi += g4 * pxi + g5 * pxr + g8 * pyi + g9 * pyr + g10 * pzi + g11 * pzr;
      }
      const b = 6 * j;
      out[b] = ir * p[b] - ii * p[b + 1] - xr; out[b + 1] = ir * p[b + 1] + ii * p[b] - xi;
      out[b + 2] = ir * p[b + 2] - ii * p[b + 3] - yr; out[b + 3] = ir * p[b + 3] + ii * p[b + 2] - yi;
      out[b + 4] = ir * p[b + 4] - ii * p[b + 5] - zr; out[b + 5] = ir * p[b + 5] + ii * p[b + 4] - zi;
    }
    return out;
  };
  // <a, b> = sum conj(a) b
  const dot = (a, b) => { let r = 0, i = 0; for (let q = 0; q < a.length; q += 2) { r += a[q] * b[q] + a[q + 1] * b[q + 1]; i += a[q] * b[q + 1] - a[q + 1] * b[q]; } return [r, i]; };
  const nrm = a => { let s = 0; for (let q = 0; q < a.length; q++) s += a[q] * a[q]; return Math.sqrt(s); };
  const axpy = (y, a, x) => { for (let q = 0; q < y.length; q += 2) { y[q] += a[0] * x[q] - a[1] * x[q + 1]; y[q + 1] += a[0] * x[q + 1] + a[1] * x[q]; } };
  const div = (a, b) => { const d = b[0] * b[0] + b[1] * b[1] || 1e-300; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
  const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  function* solveGen(E, opts) {
    const tol = (opts && opts.tol) || 1e-5, maxIter = (opts && opts.maxIter) || 400, M = 6 * N;
    const x = new Float64Array(M), r = Float64Array.from(E), bn = nrm(E) || 1;
    // start from a given answer (opts.x0: the last one, when the field has changed a little), or from each dipole alone in the
    // field: p = alpha E
    if (opts && opts.x0 && opts.x0.length === M) x.set(opts.x0);
    else for (let q = 0; q < M; q += 2) { x[q] = alpha[0] * E[q] - alpha[1] * E[q + 1]; x[q + 1] = alpha[0] * E[q + 1] + alpha[1] * E[q]; }
    const t = new Float64Array(M);
    apply(x, t);
    for (let q = 0; q < M; q++) r[q] = E[q] - t[q];
    const r0 = Float64Array.from(r), pv = new Float64Array(M), v = new Float64Array(M), s = new Float64Array(M);
    let rho = [1, 0], al = [1, 0], om = [1, 0], resid = nrm(r) / bn, iter = 0;
    while (resid > tol && iter < maxIter) {
      iter++;
      const rho1 = dot(r0, r);
      if (rho1[0] * rho1[0] + rho1[1] * rho1[1] < 1e-300) break;
      const beta = mul(div(rho1, rho), div(al, om));
      // pv = r + beta (pv - om v)
      for (let q = 0; q < M; q += 2) {
        const ar = pv[q] - (om[0] * v[q] - om[1] * v[q + 1]), ai = pv[q + 1] - (om[0] * v[q + 1] + om[1] * v[q]);
        pv[q] = r[q] + beta[0] * ar - beta[1] * ai; pv[q + 1] = r[q + 1] + beta[0] * ai + beta[1] * ar;
      }
      apply(pv, v);
      al = div(rho1, dot(r0, v));
      s.set(r); axpy(s, [-al[0], -al[1]], v);
      if (nrm(s) / bn <= tol) { axpy(x, al, pv); r.set(s); resid = nrm(r) / bn; yield { iter, resid }; break; }
      apply(s, t);
      const tt = dot(t, t);
      om = div(dot(t, s), tt);
      axpy(x, al, pv); axpy(x, om, s);
      r.set(s); axpy(r, [-om[0], -om[1]], t);
      rho = rho1;
      resid = nrm(r) / bn;
      yield { iter, resid };
    }
    return { p: x, iters: iter, resid, converged: resid <= tol };
  }
  return { lat, k, alpha, apply, solve: solveGen };
}
/* run a solve to its end without stopping */
export function ddaSolveNow(S, E, opts) {
  const g = S.solve(E, opts);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}
/* A plane wave on the lattice: E(r) = e0 e^{ik dir.r}, e0 = [xr, xi, yr, yi, zr, zi] */
export function ddaPlaneWave(lat, k, dir, e0) {
  const E = new Float64Array(6 * lat.N);
  for (let j = 0; j < lat.N; j++) {
    const ph = k * (dir[0] * lat.x[j] + dir[1] * lat.y[j] + dir[2] * lat.z[j]), c = Math.cos(ph), s = Math.sin(ph);
    for (let q = 0; q < 3; q++) { E[6 * j + 2 * q] = e0[2 * q] * c - e0[2 * q + 1] * s; E[6 * j + 2 * q + 1] = e0[2 * q] * s + e0[2 * q + 1] * c; }
  }
  return E;
}
/* The far field's amplitude F (volts for E in V/m) in each direction: dirs = Float64Array(3 n)
   of unit vectors (body frame), out Float64Array(6 n) */
export function ddaFar(lat, k, p, dirs, out) {
  const n = dirs.length / 3, F = out || new Float64Array(6 * n), N = lat.N, k2 = k * k;
  // (the lattice is a grid: each dipole's phase the product of three, one along each axis, worked out once a direction)
  const grid = lat.ix && lat.nx, nx = lat.nx, ny = lat.ny, nz = lat.nz, d = lat.d;
  const ax = grid ? new Float64Array(2 * nx) : null, ay = grid ? new Float64Array(2 * ny) : null, az = grid ? new Float64Array(2 * nz) : null;
  // (positions as ddaLattice puts them: x and y about nx / 2, z about nz / 2)
  const along = (t, m, u, c0) => { for (let a = 0; a < m; a++) { const ph = -k * u * ((a + 0.5 - c0 / 2) * d); t[2 * a] = Math.cos(ph); t[2 * a + 1] = Math.sin(ph); } };
  // (in the WebAssembly kernels where they are in: every direction's three tables made here, as below, and the sums
  // over the dipoles taken there, in the same order)
  const W = grid ? wasmSpare() : null;
  if (W && n) {
    const X = W.X, mark = X.mem_mark(), per = 2 * (nx + ny + nz);
    const at = [48 * N, 4 * N, 4 * N, 4 * N, 8 * per * n, 24 * n, 48 * n].map(b => X.mem_alloc(b));
    if (at.every(q => q)) {
      const buf = W.mem.buffer, T = new Float64Array(buf, at[4], per * n);
      new Float64Array(buf, at[0], 6 * N).set(p.subarray ? p.subarray(0, 6 * N) : p);
      new Int32Array(buf, at[1], N).set(lat.ix); new Int32Array(buf, at[2], N).set(lat.iy); new Int32Array(buf, at[3], N).set(lat.iz);
      new Float64Array(buf, at[5], 3 * n).set(dirs);
      for (let i = 0; i < n; i++) {
        along(ax, nx, dirs[3 * i], nx); along(ay, ny, dirs[3 * i + 1], nx); along(az, nz, dirs[3 * i + 2], nz);
        T.set(ax, i * per); T.set(ay, i * per + 2 * nx); T.set(az, i * per + 2 * nx + 2 * ny);
      }
      X.dda_far(at[0], at[1], at[2], at[3], N, at[4], n, nx, ny, nz, at[5], k2, at[6]);
      F.set(new Float64Array(W.mem.buffer, at[6], 6 * n));
      X.mem_reset(mark);
      DDA_WAYS.add('far field');
      return F;
    }
    X.mem_reset(mark);
  }
  for (let i = 0; i < n; i++) {
    const ux = dirs[3 * i], uy = dirs[3 * i + 1], uz = dirs[3 * i + 2];
    let xr = 0, xi = 0, yr = 0, yi = 0, zr = 0, zi = 0;
    if (grid) {
      along(ax, nx, ux, nx); along(ay, ny, uy, nx); along(az, nz, uz, nz);
      for (let j = 0; j < N; j++) {
        const a = 2 * lat.ix[j], bb = 2 * lat.iy[j], cc = 2 * lat.iz[j];
        const pr = ax[a] * ay[bb] - ax[a + 1] * ay[bb + 1], pi = ax[a] * ay[bb + 1] + ax[a + 1] * ay[bb];
        const c = pr * az[cc] - pi * az[cc + 1], s = pr * az[cc + 1] + pi * az[cc], b = 6 * j;
        xr += p[b] * c - p[b + 1] * s; xi += p[b] * s + p[b + 1] * c;
        yr += p[b + 2] * c - p[b + 3] * s; yi += p[b + 2] * s + p[b + 3] * c;
        zr += p[b + 4] * c - p[b + 5] * s; zi += p[b + 4] * s + p[b + 5] * c;
      }
    } else for (let j = 0; j < N; j++) {
      const ph = -k * (ux * lat.x[j] + uy * lat.y[j] + uz * lat.z[j]), c = Math.cos(ph), s = Math.sin(ph), b = 6 * j;
      xr += p[b] * c - p[b + 1] * s; xi += p[b] * s + p[b + 1] * c;
      yr += p[b + 2] * c - p[b + 3] * s; yi += p[b + 2] * s + p[b + 3] * c;
      zr += p[b + 4] * c - p[b + 5] * s; zi += p[b + 4] * s + p[b + 5] * c;
    }
    const dr = ux * xr + uy * yr + uz * zr, di = ux * xi + uy * yi + uz * zi;
    F[6 * i] = k2 * (xr - ux * dr); F[6 * i + 1] = k2 * (xi - ux * di);
    F[6 * i + 2] = k2 * (yr - uy * dr); F[6 * i + 3] = k2 * (yi - uy * di);
    F[6 * i + 4] = k2 * (zr - uz * dr); F[6 * i + 5] = k2 * (zi - uz * di);
  }
  return F;
}
/* What the dipoles take from the light and what they absorb, as areas times |E|^2 (divide by
   the incident |E0|^2 for cross-sections; times 1 / (2 Z) for powers):
     ext = 4 pi k sum Im(conj(E_inc) . p),  abs = 4 pi k sum |p|^2 (-Im(1/alpha) - (2/3) k^3) */
export function ddaExtAbs(k, alpha, E, p) {
  let ext = 0, p2 = 0;
  for (let q = 0; q < p.length; q += 2) { ext += E[q] * p[q + 1] - E[q + 1] * p[q]; p2 += p[q] * p[q] + p[q + 1] * p[q + 1]; }
  const a2 = alpha[0] * alpha[0] + alpha[1] * alpha[1], imInv = -alpha[1] / a2;
  return { ext: 4 * Math.PI * k * ext, abs: 4 * Math.PI * k * p2 * (-imInv - (2 / 3) * k * k * k) };
}
