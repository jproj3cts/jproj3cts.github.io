/* ==========================================================================
   The largest and the smallest of a coating's reading (core/film-band.js), at any wavelength of its band and any angle, the points
   read or not. A strong stack with a cavity in it lets light through, or takes it in, in lines a thousandth as wide as its points
   are apart, and those move with the angle; what is found here does not hang on a point being in one.

   R is |n / d|², T is τ / |d|², where n and d, η₀B − C and η₀B + C of the stack's matrix, are sums of waves that have gone through the
   layers and no more (core/stack-read.js at.a). So they are smooth, whatever the stack is of, absorbing or not: from points
   twelve to a turn of the fastest of those waves a curve through seven gives them between the points, and, the angles being
   Chebyshev's points, one through all of those between the angles. A line is where d comes close to nothing: a root of it beside the
   real wavelengths: x is its place and g, how far beside, its half width. That is looked for, not the dip (roots).
     At one angle (alongOne): each root, and each top of the points themselves, taken to the top beside it.
     Over the angles (alongAll): a line is followed from angle to angle by how fast it moves. Its height changes slowly along it, so the
     highest is about the angle where it is higher than at the two beside (climb); but where a line of s and one of p cross both let
     light through at once, over as little of the angle as the lines are wide: that is where their places are the same (meet). And a line can leave
     the band: the band's two ends are gone along by angle as a band is by wavelength.
   What is found this way is then read there: every figure given is a reading of the stack (exact). What is higher is said by u, from 0 to
   1: 1 − v where the smallest is looked for, else v.
   ========================================================================== */
export const CHANNELS = 9;
const FIT_PTS = 7, FIT_SIDE = 3, LINE_NEAR = 1e-3, TINY = 1e-300;
/* the powers' coefficients of the polynomial through m points (at −(m − 1) / 2 …): [power][point] */
const fits = new Map();
function fitOf(m) {
  let F = fits.get(m);
  if (F) return F;
  const at = Array.from({ length: m }, (_, i) => i - (m - 1) / 2); F = new Float64Array(m * m);
  at.forEach((a, j) => { let p = [1]; at.forEach((b, k) => { if (k !== j) { const q = new Array(p.length + 1).fill(0); p.forEach((c, i) => { q[i] -= c * b / (a - b); q[i + 1] += c / (a - b); }); p = q; } }); p.forEach((c, i) => { F[i * m + j] = c; }); });
  fits.set(m, F); return F;
}
/* a model of the nine about a place: powers of (x − at) / unit, [channel * FIT_PTS + power] */
const model = () => ({ c: new Float64Array(CHANNELS * FIT_PTS), n: 0, at: 0, unit: 1 });
/* from the points (V: nine a point, n of them) about x, on the row; w: over rows of them, each by its weight */
function fitRows(M, rows, w, n, x, chans) {
  const m = Math.min(FIT_PTS, n), i0 = Math.max(0, Math.min(n - m, Math.round(x) - FIT_SIDE)), F = fitOf(m), c = M.c;
  M.n = m; M.at = i0 + (m - 1) / 2; M.unit = 1;
  for (const ch of chans) {
    for (let p = 0; p < m; p++) c[ch * FIT_PTS + p] = 0;
    for (let j = 0; j < m; j++) {
      const o = (i0 + j) * CHANNELS + ch; let v = 0;
      if (w) for (let k = 0; k < rows.length; k++) v += w[k] * rows[k][o]; else v = rows[o];
      for (let p = 0; p < m; p++) c[ch * FIT_PTS + p] += F[p * m + j] * v;
    }
  }
  return M;
}
/* the weights of all the angles' readings at t (barycentric, at Chebyshev's points) */
export function angleWeights(T, t, w) {
  let sum = 0; const last = T.length - 1;
  for (let k = 0; k <= last; k++) { const d = t - T[k]; if (Math.abs(d) < 1e-14) { w.fill(0); w[k] = 1; return w; } sum += w[k] = (k % 2 ? -1 : 1) * (k && k < last ? 1 : 0.5) / d; }
  for (let k = 0; k <= last; k++) w[k] /= sum;
  return w;
}
/* and of its slope with t, at each of them: [k][j] */
const slopes = new Map();
function angleSlopes(T) {
  const n = T.length; let S = slopes.get(n);
  if (!S) {
    const c = k => (k % 2 ? -1 : 1) * (k && k < n - 1 ? 1 : 0.5); S = T.map((a, k) => { const r = new Float64Array(n); let s = 0; T.forEach((b, j) => { if (j !== k) s += r[j] = c(j) / c(k) / (a - b); }); r[k] = -s; return r; });
    slopes.set(n, S);
  }
  return S;
}
/* the weights at four times as many, even in the same angle */
const betweens = new Map();
function between(T) {
  const n = T.length; let F = betweens.get(n);
  if (!F) betweens.set(n, F = Array.from({ length: 4 * n - 3 }, (_, j) => angleWeights(T, (1 - Math.cos(Math.PI * j / (4 * n - 4))) / 2, new Float64Array(n))));
  return F;
}
/* the search of one band: b of film-band.js, op 'le' (the largest) or 'ge' */
export function worstBy(b, op) {
  const least = op === 'ge', q = b.q || 'R', last = b.nms.length - 1, step = last ? (b.nms[last] - b.nms[0]) / last : 0, nmAt = x => (x <= 0 ? b.nms[0] : x >= last ? b.nms[last] : b.nms[0] + x * step);
  // (lines: whether what is looked for can be in one. Where nothing is absorbed R has no peak in a line, nor T a dip)
  const lines = (q === 'R') === least || b.absorbs, pols = b.pol === 's' ? [0] : b.pol === 'p' ? [4] : [0, 4], chans = [...pols.flatMap(o => [o, o + 1, o + 2, o + 3]), 8], X = new Float64Array(CHANNELS), half = 1 / pols.length;
  let best = { v: NaN, nm: NaN, deg: NaN }, high = -Infinity;
  const valueOf = a => { let v = 0; for (const o of pols) { const D = a[o + 2] * a[o + 2] + a[o + 3] * a[o + 3] || TINY, R = (a[o] * a[o] + a[o + 1] * a[o + 1]) / D; v += q === 'R' ? R : q === 'T' ? a[8] / D : 1 - R - a[8] / D; } return v * half; };
  const up = v => (least ? 1 - v : v), take = (v, nm, deg) => { const u = up(v); if (u > high) { high = u; best = { v, nm, deg }; } return u; };
  const enough = () => high + Math.min(1e-7, 1e-4 * Math.abs(best.v) + 1e-12) + (least ? 0 : Math.min(4e-7, (1 - high) / 2));      // (nothing under this is worth the reading)
  // (a line can add next to nothing to a largest as near to all of it as this: only the tops of the points are followed then)
  const linesLeft = () => least || high < 1 - 1e-5;
  const M = model(), E = model();
  const at = (m, x) => { const z = (x - m.at) / m.unit, c = m.c, n = m.n; for (const ch of chans) { let v = 0; for (let p = ch * FIT_PTS + n - 1; p >= ch * FIT_PTS; p--) v = v * z + c[p]; X[ch] = v; } return up(valueOf(X)); };
  /* the root of d nearest x, for the polarisation whose channels begin at o, by Newton's method: { x, g }, or nothing within far of there. but:
     roots that are known already, taken out of it, for the next */
  const root = (m, o, x, far, but) => {
    const c = m.c, R = (o + 2) * FIT_PTS, I = R + FIT_PTS; let zr = (x - m.at) / m.unit, zi = 0; const r0 = zr;
    for (let k = 0; k < 12; k++) {
      let fr = 0, fi = 0, dr = 0, di = 0;
      for (let p = m.n - 1; p >= 0; p--) { const a = dr * zr - di * zi + fr; di = dr * zi + di * zr + fi; dr = a; const e = fr * zr - fi * zi + c[R + p]; fi = fr * zi + fi * zr + c[I + p]; fr = e; }
      if (but) for (const y of but) { const a = zr - (y.x - m.at) / m.unit, e = zi - y.y / m.unit, g = a * a + e * e || TINY, u = a / g, v = -e / g; dr -= fr * u - fi * v; di -= fr * v + fi * u; }
      const g = dr * dr + di * di || TINY; let sr = (fr * dr + fi * di) / g, si = (fi * dr - fr * di) / g; const s = Math.hypot(sr, si), most = 1.5 / m.unit; if (s > most) { sr *= most / s; si *= most / s; }
      zr -= sr; zi -= si;
      if (Math.abs(zr - r0) * m.unit > far || Math.abs(zi) * m.unit > 2 * far) return null;
      if (s < 1e-10 + 1e-5 * Math.abs(zi)) break;
    }
    return { x: m.at + zr * m.unit, g: Math.abs(zi) * m.unit, y: zi * m.unit, o };
  };
  /* the top of a model beside x, from h either side of it, between lo and hi: { x, u } */
  const peak = (m, x, h, lo, hi) => {
    x = Math.max(lo, Math.min(hi, x)); let u = at(m, x); const small = 1e-4 * h;
    for (let k = 0; k < 40 && h > small; k++) {
      const l = Math.max(lo, x - h), r = Math.min(hi, x + h), a = l < x ? at(m, l) : -1, c = r > x ? at(m, r) : -1;
      if (a > u && a >= c) { x = l; u = a; continue; } if (c > u) { x = r; u = c; continue; }
      if (a >= 0 && c >= 0 && x - l === h && r - x === h) { const d = a + c - 2 * u; if (d < 0) { const y = x + h * (a - c) / (2 * d), z = at(m, y); if (z > u) { u = z; x = y; } } }
      h /= 5;
    }
    return { x, u };
  };
  // (how much higher than a model has it a top can be: what the model gives up a little to either side, where the line may be instead)
  const doubt = (m, p) => Math.max(0, p.u - Math.min(at(m, p.x - 3 * LINE_NEAR), at(m, p.x + 3 * LINE_NEAR))) + 1e-6 * Math.min(1, 1e3 * p.u);
  const apart = g => Math.max(2 * LINE_NEAR, Math.min(0.2, g / 2));                             // (how far from it the first readings about a top are)
  const tellsNot = g => least && g < 10 * LINE_NEAR;                                          // (light let through in so narrow a line: the model does not tell how much)
  /* The same by readings of the stack: read(x) puts the nine in X. About x, d apart; the curve through three is taken to its top, and read there; again closer about it, until it is
     as was told. g: the line's half width, or none */
  const exact = (read, x, d, g, lo, hi, o) => {
    let got = -1, where = x, told = false;
    for (let k = 0; k < 10; k++) {
      d = Math.min(d, (hi - lo) / 2); if (!(d > 0)) return { x, u: read(x) };
      const was = got; x = Math.max(lo + d, Math.min(hi - d, x)); E.n = 3; E.at = x; E.unit = d;
      for (let j = -1; j < 2; j++) { const u = read(x + j * d); if (u > got) { got = u; where = x + j * d; } for (const ch of chans) { const p = ch * FIT_PTS; if (j < 0) E.c[p + 1] = X[ch]; else if (!j) E.c[p] = X[ch]; else { const l = E.c[p + 1], m = E.c[p], r = X[ch]; E.c[p + 1] = (r - l) / 2; E.c[p + 2] = (l + r) / 2 - m; } } }
      const z = o >= 0 ? root(E, o, x, 8 * d) : null, w = z ? Math.max(z.g, 1e-13 * last) : d / 2; if (z) g = z.g;
      const from = Math.max(lo, x - 8 * d), to = Math.min(hi, x + 8 * d), P = peak(E, z ? z.x : where, w / 2, from, to), u = read(P.x);
      if (u > got) { got = u; where = P.x; }
      if (Math.abs(u - P.u) < 1e-9 + 1e-7 * (least ? 1 - u : u) && (Math.abs(P.x - x) <= d || got - was < 1e-9)) { told = true; break; }
      if (Math.abs(P.x - x) <= 2 * d) d = Math.max(Math.min(d / 5, Math.max(Math.abs(P.x - x) / 5, 2 * w)), 1e-12); x = P.x;
    }
    // (never as was told: at a corner, where an index's table turns. Up to it step by step)
    if (!told) for (let h = 0.05, k = 0; h > 1e-7 && k < 60; k++) { const a = where, l = read(Math.max(lo, a - h)), r = read(Math.min(hi, a + h)); if (l > got) { got = l; where = Math.max(lo, a - h); } if (r > got) { got = r; where = Math.min(hi, a + h); } if (where === a) h /= 3; }
    return { x: where, u: got, g };
  };
  /* the lines of a row of n points: the roots of d beside each place where it is smaller than at the points beside */
  const roots = (V, n) => {
    const out = [];
    for (const o of pols) {
      let a = Infinity, m = V[o + 2] ** 2 + V[o + 3] ** 2; const from = out.length;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) * CHANNELS + o + 2, c = i < n - 1 ? V[j] * V[j] + V[j + 1] * V[j + 1] : Infinity;
        if (m <= a && m < c) {
          fitRows(M, V, null, n, i, [o + 2, o + 3]);
          // (two can be beside one place, where the modes of two cavities cross)
          const near = [];
          for (let j = 0; j < 3; j++) { const z = root(M, o, i, 2.5, near); if (!z || z.g > 1.5) break; near.push(z); if (z.x > -2 && z.x < n + 1 && !out.some((y, k) => k >= from && Math.abs(y.x - z.x) < 1e-3 * (y.g + z.g) + 1e-9 && Math.abs(y.g - z.g) < 1e-3 * (y.g + z.g))) out.push(z); }
        }
        a = m; m = c;
      }
    }
    return out;
  };
  const rootsAt = (P, k) => { const R = P.a.roots || (P.a.roots = []); return R[k] || (R[k] = roots(P.a[k], last + 1)); };              // (kept: the largest and the smallest both ask)
  /* One row of n points, nine each, and what reads it between them: every top that could be the highest taken to where it is */
  const alongOne = (V, n, read, zs) => {
    const list = [], end = n - 1, U = new Float64Array(n);
    for (let i = 0; i < n; i++) { for (const ch of chans) X[ch] = V[i * CHANNELS + ch]; U[i] = up(valueOf(X)); }
    for (let i = 0; i < n; i++) if ((!i || U[i] >= U[i - 1]) && (i === end || U[i] > U[i + 1])) list.push({ x: i, g: 0.5, o: -1 });
    if (lines) for (const z of zs || roots(V, n)) if (z.x > -3 * z.g - LINE_NEAR && z.x < end + 3 * z.g + LINE_NEAR) list.push({ ...z });
    for (const z of list) {
      if (tellsNot(z.g)) z.u = 1; else { fitRows(M, V, null, n, Math.max(0, Math.min(end, z.x)), chans); const p = peak(M, z.x, z.g / 2, Math.max(0, z.x - 1.5), Math.min(end, z.x + 1.5)); z.p = p.x; z.u = p.u; z.off = z.o >= 0 && Math.abs(p.x - z.x) > 1.499 ? -1 : doubt(M, p); }
    }
    for (const z of list.sort((a, c) => c.u - a.u)) if (z.u + (z.off || 0) > enough()) exact(read, Math.max(0, Math.min(end, z.p === undefined ? z.x : z.p)), apart(z.g), z.g, 0, end, least ? z.o : -1);
  };
  for (const P of b.pieces) for (let k = 0; k < P.t.length; k++) for (let i = 0; i <= last; i++) { const v = P.v[k][i]; if (Number.isNaN(v)) return { v: NaN, nm: NaN, deg: NaN }; if (up(v) > high) take(v, b.nms[i], P.deg(P.t[k], b.nms[i])); }
  if (!b.read) return best;                                                                          // (a quantity of someone's own: its points are all there is of it)
  for (const P of b.pieces) {
    const readAt = (x, t) => { const nm = nmAt(x), deg = P.deg(t, nm), v = b.at(nm, Math.cos(deg * Math.PI / 180)); X.set(b.read.a); return take(v, nm, deg); };
    if (P.t.length < 2) { if (last) alongOne(P.a[0], last + 1, x => readAt(x, P.t[0]), lines ? rootsAt(P, 0) : null); continue; }
    alongEnds(P, readAt);
    if (last) alongAll(P, readAt);
  }
  return best;
  /* the band's two ends (or its one wavelength), by angle: at points even in the angle that Chebyshev's are, four times as many as were read (past
     256 those read are close enough) */
  function alongEnds(P, readAt) {
    const A = P.t.length - 1, F = A > 256 ? null : between(P.t), n = F ? F.length : A + 1, t = j => (1 - Math.cos(Math.PI * j / (n - 1))) / 2, ends = last ? [0, last] : [0];
    for (const x of ends) {
      const V = new Float64Array(n * CHANNELS);
      for (let j = 0; j < n; j++) for (const ch of chans) { let v = 0; if (F) { const w = F[j]; for (let k = 0; k <= A; k++) v += w[k] * P.a[k][x * CHANNELS + ch]; } else v = P.a[j][x * CHANNELS + ch]; V[j * CHANNELS + ch] = v; }
      alongOne(V, n, j => readAt(x, t(j)));
    }
  }
  function alongAll(P, readAt) {
    const T = P.t, A = T.length - 1, n = last + 1, w = new Float64Array(A + 1), S = angleSlopes(T), clamp = x => Math.max(0, Math.min(last, x));
    // each angle's lines and tops, each with how fast it moves (vx, in points to the whole range of angles) and its height there
    const rows = T.map((t, k) => {
      const list = [], V = P.a[k];
      if (lines) for (const z of rootsAt(P, k)) list.push({ ...z });
      let l = -1, m = up(P.v[k][0]);
      for (let i = 0; i <= last; i++) { const r = i < last ? up(P.v[k][i + 1]) : -1; if (m >= l && m > r) list.push({ x: i, g: 0.5, o: -1 }); l = m; m = r; }
      return list;
    });
    // the line z's top at the angle t, about x: by the model where that can tell, else by readings
    const top = (z, t, x, k) => {
      if (x < -3 * z.g - 0.2 || x > last + 3 * z.g + 0.2) return null;
      // (the model holds a point or two about where it is made: made again where that leads)
      let c = clamp(x), r = null; if (k < 0) angleWeights(T, t, w);
      for (let i = 0; i < 8; i++) {
        if (k >= 0) fitRows(M, P.a[k], null, n, c, chans); else fitRows(M, P.a, w, n, c, chans);
        r = z.o >= 0 ? root(M, z.o, i ? r.x : x, 4) : { ...peak(M, c, 0.25, Math.max(0, c - 1.5), Math.min(last, c + 1.5)), g: 0.5 }; if (!r) return null;
        const y = clamp(r.x); if (Math.abs(y - c) < (z.o >= 0 ? 2 : 1.45)) break;
        c = y;
      }
      if (tellsNot(r.g)) { if (r.x < 0 || r.x > last) return null; const e = exact(y => readAt(y, t), r.x, 2 * LINE_NEAR, r.g, 0, last, z.o); return { t, x: r.x, g: r.g, p: e.x, u: e.u, read: true }; }
      const p = peak(M, r.x, r.g / 2, Math.max(0, r.x - 1.5), Math.min(last, r.x + 1.5));
      // (none by it: the slope of another, which the points have shown)
      if (z.o >= 0 && Math.abs(p.x - r.x) > 1.499) return null;
      return { t, x: z.o >= 0 ? r.x : p.x, g: r.g, p: p.x, u: p.u, off: doubt(M, p) };
    };
    const settle = p => { if (p && !p.read && p.u + p.off > enough()) exact(y => readAt(y, p.t), p.p, apart(p.g), p.g, 0, last, -1); };
    const moves = (z, k) => {
      if (z.vx !== undefined) return z.vx;
      if (z.o < 0) {
        // (a top of no line: by where it is a little further on)
        const dt = (k < A ? T[k + 1] - T[k] : T[k - 1] - T[k]) / 16, a = highAt(z, k); let x = a.p;
        fitRows(M, P.a, angleWeights(T, T[k] + dt, w), n, x, chans); x = peak(M, x, 0.25, Math.max(0, x - 1.5), Math.min(last, x + 1.5)).x;
        return (z.vx = (x - a.p) / dt);
      }
      const x = clamp(z.x), i = Math.max(0, Math.min(last - 1, Math.floor(x))), f = x - i, a = i * CHANNELS + z.o + 2; let tr = 0, ti = 0;
      for (let j = 0; j <= A; j++) { const V = P.a[j], s = S[k][j]; tr += s * (V[a] * (1 - f) + V[a + CHANNELS] * f); ti += s * (V[a + 1] * (1 - f) + V[a + 1 + CHANNELS] * f); }
      const V = P.a[k], xr = V[a + CHANNELS] - V[a], xi = V[a + 1 + CHANNELS] - V[a + 1];
      return (z.vx = -(tr * xr + ti * xi) / (xr * xr + xi * xi || TINY));
    };
    const beside = (z, k, j) => {
      if (j < 0 || j > A) return null;
      const dt = T[j] - T[k], key = j > k ? 'r' : 'l'; if (z[key] !== undefined) return z[key];
      let got = null, off = Infinity; const v = moves(z, k);
      for (const y of rows[j]) if (y.o === z.o) { const d = Math.abs(y.x - z.x - dt * (v + moves(y, j)) / 2) + 0.2 * Math.abs(y.g - z.g); if (d < off) { off = d; got = y; } }
      return (z[key] = off < 0.6 + 0.15 * Math.abs(dt * v) ? got : null);
    };
    const highAt = (z, k) => { if (z.top === undefined) z.top = top(z, T[k], z.x, k); return z.top; };
    // the highest along a line between two angles, from one between them
    const climb = (z, a, m, c) => {
      for (let i = 0; i < 24 && c.t - a.t > 1e-7; i++) {
        const dl = m.t - a.t, dr = c.t - m.t, fl = (m.u - a.u) / dl, fr = (c.u - m.u) / dr, bend = 2 * (fr - fl) / (dl + dr), g = (fl * dr + fr * dl) / (dl + dr);
        if (m.u + (i < 3 ? 1.5 : 0.5) * Math.max(m.u - a.u, m.u - c.u, 0) < enough()) return;
        let t = bend < 0 ? m.t - g / bend : m.t; if (Math.abs(t - m.t) < 0.02 * (dl + dr)) t = m.t + 0.1 * (dl > dr ? -dl : dr); t = Math.max(a.t + 0.1 * dl, Math.min(c.t - 0.1 * dr, t));
        const p = top(z, t, a.x * (t - m.t) * (t - c.t) / (dl * (dl + dr)) - m.x * (t - a.t) * (t - c.t) / (dl * dr) + c.x * (t - a.t) * (t - m.t) / (dr * (dl + dr)), -1); if (!p) { lose(z, m); return; }
        settle(p); const gain = Math.abs(p.u - m.u);
        if (p.u > m.u) { if (t < m.t) c = m; else a = m; m = p; } else if (t < m.t) a = p; else c = p;
        if (i > 2 && gain < 1e-9) return;
      }
    };
    // (a narrow line that could be the highest, not to be found where it should be: said, b.lost, as there can then be more than was found. A wide one is among the points)
    const lose = (z, p) => { if (least && z.o >= 0 && z.g < 0.25 && p.x > 1 && p.x < last - 1) b.lost = true; };
    // (where a line is half way to the next angle, by its place at both and how fast it moves at them)
    const halfway = (z, k, p, o, y, j) => (p.x + o.x) / 2 + (y ? (moves(z, k) - moves(y, j)) * (o.t - p.t) / 8 : 0);
    const all = [];
    rows.forEach((list, k) => { for (const z of list) { if (z.o >= 0 && !linesLeft()) continue; const p = highAt(z, k); if (p) { settle(p); all.push({ z, k, p }); } } });
    all.sort((a, c) => c.p.u - a.p.u);
    for (const { z, k, p } of all) {
      if (z.o >= 0 && !linesLeft()) continue;
      const l = beside(z, k, k - 1), r = beside(z, k, k + 1), L = l && highAt(l, k - 1), R = r && highAt(r, k + 1);
      if (L && L.u > p.u || R && R.u > p.u) continue;
      const low = Math.min(L ? L.u : p.u, R ? R.u : p.u), far = L && R ? p.u + 1.5 * (p.u - low) : Math.min(1, 10 * p.u);
      if (far < enough()) continue;
      // (where it is not found at the angle beside: as near to there as it is)
      const side = (j, y) => { if (y || j < 0 || j > A) return y; for (let f = 1; f > 0.1; f /= 2) { const t = T[k] + (T[j] - T[k]) * f, g = top(z, t, z.x + moves(z, k) * (t - T[k]), -1); if (g) { settle(g); return g; } } return null; };
      const a = side(k - 1, L), c = side(k + 1, R);
      if (a && c) climb(z, a, p, c); else if (c) { const m = top(z, (p.t + c.t) / 2, halfway(z, k, p, c, r, k + 1), -1); if (m) { settle(m); climb(z, p, m, c); } } else if (a) { const m = top(z, (p.t + a.t) / 2, halfway(z, k, p, a, l, k - 1), -1); if (m) { settle(m); climb(z, a, m, p); } }
    }
    // where two lines are at one place between two angles
    if (lines && (least || q !== 'R')) for (let k = 0; k < A; k++) {
      const list = rows[k].filter(z => z.o >= 0 && z.top).sort((a, c) => a.x - c.x), dt = T[k + 1] - T[k];
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], c = list[j]; if (c.x - a.x > 4) break;
        const a1 = beside(a, k, k + 1), c1 = beside(c, k, k + 1), d0 = c.x - a.x, d1 = a1 && c1 && a1 !== c1 ? c1.x - a1.x : d0 + 1.3 * dt * (moves(c, k) - moves(a, k));
        if (d0 * d1 > 0 && Math.min(d0, Math.abs(d1)) > 0.5 * (a.g + c.g)) continue;
        const far = 1.5 * (Math.max(a.top.u, a1 && a1.top ? a1.top.u : 0) + Math.max(c.top.u, c1 && c1.top ? c1.top.u : 0)); if (far < enough()) continue;
        meet(a, c, a1, c1, k, dt);
      }
    }
    function meet(a, c, a1, c1, k, dt) {
      const place = (z, z1, f) => (z1 ? z.x + (z1.x - z.x) * f + (moves(z, k) - moves(z1, k + 1)) * dt * f * (1 - f) / 2 : z.x + moves(z, k) * dt * f);
      let l = 0, r = 1, dl = c.x - a.x, dr = place(c, c1, 1) - place(a, a1, 1), f = 0, ga = a.g, gc = c.g, x = a.x, kept = null;
      for (let i = 0; i < 12; i++) {
        f = dl * dr < 0 ? Math.max(l + 0.05 * (r - l), Math.min(r - 0.05 * (r - l), l + (r - l) * dl / (dl - dr))) : (l + r) / 2;
        const t = T[k] + f * dt; fitRows(M, P.a, angleWeights(T, t, w), n, clamp((place(a, a1, f) + place(c, c1, f)) / 2), chans);
        const y = root(M, a.o, place(a, a1, f), 2), z = root(M, c.o, place(c, c1, f), 2); if (!y || !z) { lose(a, { x: place(a, a1, f) }); return; }
        const d = z.x - y.x; ga = y.g; gc = z.g; x = (y.x * gc + z.x * ga) / (ga + gc || TINY); kept = t;
        if (dl * dr >= 0) { if (Math.abs(dl) < Math.abs(dr)) { r = f; dr = d; } else { l = f; dl = d; } } else if (d * dl > 0) { l = f; dl = d; } else { r = f; dr = d; }
        if (Math.abs(d) < 0.02 * Math.min(ga, gc) || r - l < 1e-9) break;
      }
      if (x < -0.2 || x > last + 0.2) return;
      const g = Math.min(ga, gc), z = { x, g, o: ga < gc ? a.o : c.o }, m = top(z, kept, x, -1); if (!m) return; settle(m);
      // (and a little to either side, as far as they part by their own width)
      const v = Math.abs(moves(c, k) - moves(a, k)) || TINY, h = Math.min(dt / 2, (ga + gc) / v), p = [-1, 1].map(s => { const t = kept + s * h; const y = t >= 0 && t <= 1 ? top(z, t, x + moves(ga < gc ? a : c, k) * s * h, -1) : null; if (y) settle(y); return y; });
      if (p[0] && p[1]) climb(z, p[0], m, p[1]);
    }
  }
}
