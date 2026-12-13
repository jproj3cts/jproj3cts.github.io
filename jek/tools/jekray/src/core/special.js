/* ==========================================================================
   Special functions, written once: Bessel functions of the first kind. The diffracted field, the horns, the
   modulators' sidebands and the antenna patterns all take them from here.
   ========================================================================== */

/* J0 and J1 to about 1e-12: power series below 12, Hankel asymptotics above */
export function besselJ01(x) {
  const ax = Math.abs(x);
  if (ax < 12) {
    const q = -0.25 * ax * ax;
    let t0 = 1, s0 = 1, t1 = 0.5 * ax, s1 = t1;
    for (let k = 1; k < 60; k++) {
      t0 *= q / (k * k); s0 += t0;
      t1 *= q / (k * (k + 1)); s1 += t1;
      if (Math.abs(t0) < 1e-17 * Math.abs(s0) && Math.abs(t1) < 1e-17 * (Math.abs(s1) + 1e-300)) break;
    }
    return [s0, x < 0 ? -s1 : s1];
  }
  // P and Q for orders 0 and 1, summed until the terms stop shrinking
  const z8 = 8 * ax;
  const pq = mu => {
    let P = 1, Q = 0, term = 1, k = 1;
    for (; k < 40; k++) {
      term *= (mu - (2 * k - 1) ** 2) / (k * z8);
      const next = Math.abs(term);
      if (k % 2) Q += term * (k % 4 === 1 ? 1 : -1);
      else P += term * (k % 4 === 2 ? -1 : 1);
      if (next < 1e-17) break;
      if (k > 2 && next > Math.abs(term / ((mu - (2 * k - 1) ** 2) / (k * z8)))) break;
    }
    return [P, Q];
  };
  const [P0, Q0] = pq(0), [P1, Q1] = pq(4);
  const a = Math.sqrt(2 / (Math.PI * ax));
  const c0 = ax - Math.PI / 4, c1 = ax - 3 * Math.PI / 4;
  const J0 = a * (P0 * Math.cos(c0) - Q0 * Math.sin(c0));
  const J1 = a * (P1 * Math.cos(c1) - Q1 * Math.sin(c1));
  return [J0, x < 0 ? -J1 : J1];
}

/* J0 alone, the same number as besselJ01(x)[0] to the last bit (the same sums in the same order, stopped by the same
   rule), without J1's asymptotic sum or the pair: the field's series and the patterns ask for J0 by the million */
export function besselJ0(x) {
  const ax = Math.abs(x);
  if (ax < 12) {
    const q = -0.25 * ax * ax;
    let t0 = 1, s0 = 1, t1 = 0.5 * ax, s1 = t1;
    for (let k = 1; k < 60; k++) {
      t0 *= q / (k * k); s0 += t0;
      t1 *= q / (k * (k + 1)); s1 += t1;       // J1's terms still decide where the sum stops
      if (Math.abs(t0) < 1e-17 * Math.abs(s0) && Math.abs(t1) < 1e-17 * (Math.abs(s1) + 1e-300)) break;
    }
    return s0;
  }
  const z8 = 8 * ax;
  let P = 1, Q = 0, term = 1;
  for (let k = 1; k < 40; k++) {
    const f = (0 - (2 * k - 1) ** 2) / (k * z8);
    term *= f;
    const next = Math.abs(term);
    if (k % 2) Q += term * (k % 4 === 1 ? 1 : -1);
    else P += term * (k % 4 === 2 ? -1 : 1);
    if (next < 1e-17) break;
    if (k > 2 && next > Math.abs(term / f)) break;
  }
  const c0 = ax - Math.PI / 4;
  return Math.sqrt(2 / (Math.PI * ax)) * (P * Math.cos(c0) - Q * Math.sin(c0));
}

/* The first n positive zeros of J0: McMahon's expansion polished by Newton */
export function besselZerosJ0(n) {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const b = (i + 0.75) * Math.PI, b8 = 8 * b;
    let x = b + 1 / b8 - 124 / (3 * b8 ** 3) + 120928 / (15 * b8 ** 5);
    for (let it = 0; it < 6; it++) {
      const [j0, j1] = besselJ01(x);
      const dx = j0 / j1;                  // J0' = -J1, so Newton adds J0/J1
      x += dx;
      if (Math.abs(dx) < 1e-14 * x) break;
    }
    out[i] = x;
  }
  return out;
}


/* J_n(x) for integer n, to about 1e-11 for x to a few hundred and n to a few hundred: up from
   J0 and J1 by the recurrence J_{k+1} = (2k / x) J_k - J_{k-1} where n < |x| (stable going up
   there), and below it by Miller's: down from far above both n and x, where J_k dies away, and
   scaled to J0 or J1 (whichever is the larger, the two never both small). A power series, as
   this was, cancels away at large x: J10(40) came out 0.0918 for 0.1194 and J0(50) 655. */
export function besselJn(n, x) {
  if (n < 0) return (n % 2 ? -1 : 1) * besselJn(-n, x);
  if (x < 0) return (n % 2 ? -1 : 1) * besselJn(n, -x);
  if (x === 0) return n === 0 ? 1 : 0;
  const [j0, j1] = besselJ01(x);
  if (n === 0) return j0;
  if (n === 1) return j1;
  if (x > n) {
    let a = j0, b = j1;
    for (let k = 1; k < n; k++) { const c = 2 * k / x * b - a; a = b; b = c; }
    return b;
  }
  // from an even order well past n and x, so the terms there are negligible against those wanted
  const top = Math.max(n, x), m = 2 * Math.ceil((top + 20 + 4 * Math.sqrt(top)) / 2);
  let hi = 0, lo = 1e-300, want = 0, at0 = 0, at1 = 0;
  for (let k = m; k > 0; k--) {
    const c = 2 * k / x * lo - hi; hi = lo; lo = c;        // lo is now J_{k-1}, hi J_k (unscaled)
    if (Math.abs(lo) > 1e250) { lo *= 1e-250; hi *= 1e-250; want *= 1e-250; }
    if (k - 1 === n) want = lo;
    if (k === 1) { at0 = lo; at1 = hi; }
  }
  return Math.abs(j0) >= Math.abs(j1) ? want * j0 / at0 : want * j1 / at1;
}

/* ---------- A sine and cosine together ----------
   sinCosTo(x, o) puts sin x in o[0] and cos x in o[1]: one reduction of the angle to within a quarter turn for both,
   then each from its polynomial (the kernels and the two-part pi / 2 of fdlibm, Sun Microsystems 1993: within a unit
   in the last place of the true values). Written in plain double arithmetic with every step in a fixed order, so the
   field's WebAssembly kernels (wasm/src/lib.rs, sin_cos) run the very same steps and give the very same bits, which
   the browser's own Math.sin and Math.cos, different from one browser to the next, could not promise them. An angle of
   a million radians or more (the reduction is exact below 2^20 quarter turns), or none at all, goes to Math. */
const SC_TOINT = 6755399441055744, SC_INVPIO2 = 6.36619772367581382433e-01, SC_PIO2_1 = 1.57079632673412561417e+00, SC_PIO2_2 = 6.07710050630396597660e-11, SC_PIO2_2T = 2.02226624879595063154e-21;
const SC_S1 = -1.66666666666666324348e-01, SC_S2 = 8.33333333332248946124e-03, SC_S3 = -1.98412698298579493134e-04, SC_S4 = 2.75573137070700676789e-06, SC_S5 = -2.50507602534068634195e-08, SC_S6 = 1.58969099521155010221e-10;
const SC_C1 = 4.16666666666666019037e-02, SC_C2 = -1.38888888888741095749e-03, SC_C3 = 2.48015872894767294178e-05, SC_C4 = -2.75573143513906633035e-07, SC_C5 = 2.08757232129817482790e-09, SC_C6 = -1.13596475577881948265e-11;
export function sinCosTo(x, o) {
  if (!(x < 1e6 && x > -1e6)) { o[0] = Math.sin(x); o[1] = Math.cos(x); return o; }
  const f = (x * SC_INVPIO2 + SC_TOINT) - SC_TOINT, t = x - f * SC_PIO2_1, w0 = f * SC_PIO2_2, r = t - w0, w = f * SC_PIO2_2T - ((t - r) - w0), y0 = r - w, y1 = (r - y0) - w;
  const z = y0 * y0, zz = z * z, rs = SC_S2 + z * (SC_S3 + z * SC_S4) + z * zz * (SC_S5 + z * SC_S6), v = z * y0;
  const ks = y0 - ((z * (0.5 * y1 - v * rs) - y1) - v * SC_S1);
  const rc = z * (SC_C1 + z * (SC_C2 + z * SC_C3)) + zz * zz * (SC_C4 + z * (SC_C5 + z * SC_C6)), hz = 0.5 * z, wc = 1 - hz;
  const kc = wc + (((1 - wc) - hz) + (z * rc - y0 * y1));
  const q = f & 3;
  if (q === 0) { o[0] = ks; o[1] = kc; } else if (q === 1) { o[0] = kc; o[1] = -ks; } else if (q === 2) { o[0] = -ks; o[1] = -kc; } else { o[0] = -kc; o[1] = ks; }
  return o;
}
/* The phase factors of b x^2 along one axis of a grid of n samples a distance d apart, centred: [cosines, sines].
   A phase that is a sum of an x part and a y part has, at every sample, the product of its two axes' factors: two
   tables of n in place of a cosine and a sine at each of n^2 samples. */
export function quadFactors(n, b, d) {
  const c = new Float64Array(n), s = new Float64Array(n), o = [0, 0];
  for (let i = 0; i < n; i++) { const x = (i - n / 2) * d; sinCosTo(b * x * x, o); s[i] = o[0]; c[i] = o[1]; }
  return [c, s];
}
