/* ---------- Many beams on one face ----------
   A cavity sends a face hundreds of passes, each cut to its own shape, and those cut alike add as fields on one grid
   (engines/fibre-face.js gaussScreen and detectorReading). What is the same all along a row or a column of that grid is
   worked out once for it here, each pass only where it lands, and the cells its cuts' edges cross told from those all lit
   or all dark. Nothing is left out and the grid is the one it was: the sums are the same to rounding. */

/* a cut that is a round edge or several (a mirror's rim, an iris, what went past a part): each { p, q, r2, out }, the point
   (u, v) of the face standing at p[0] + p[1] u + p[2] v and q[0] + q[1] u + q[2] v from the edge's middle, lit within the
   radius, or (out) beyond it. The test of whether a point is lit, with the edges it is made of on it (rounds) */
export function roundCut(rounds) {
  const n = rounds.length, K = new Float64Array(8 * n);
  rounds.forEach((d, i) => K.set([...d.p, ...d.q, d.r2, d.out ? 1 : 0], 8 * i));
  const lit = (u, v) => {
    for (let o = 0; o < 8 * n; o += 8) {
      const x = K[o] + K[o + 1] * u + K[o + 2] * v, y = K[o + 3] + K[o + 4] * u + K[o + 5] * v, r2 = x * x + y * y;
      if (K[o + 7] ? !(r2 > K[o + 6]) : !(r2 < K[o + 6])) return false;
    }
    return true;
  };
  lit.rounds = rounds;
  return lit;
}
/* what several cuts leave lit together (those given; none: all of it) */
export function cutBoth(...cuts) {
  const on = cuts.filter(Boolean);
  if (on.length === 1) return on[0];
  return on.every(f => f.rounds) ? roundCut(on.flatMap(f => f.rounds)) : (u, v) => on.every(f => f(u, v));
}
/* the cells (faceCells) one way that a window from a to b reaches: [the first, one past the last] */
export function cellsIn(C, a, b) {
  let i = 0, j = C.length;
  while (i < j && C[i].x + C[i].d / 2 <= a) i++;
  while (j > i && C[j - 1].x - C[j - 1].d / 2 >= b) j--;
  return [i, j];
}
/* which of the points (u, vs[j]) round cuts leave lit (now[j], 1 or 0): each edge is met at two places on the way up at most */
function roundColumn(rounds, u, vs, now) {
  const n = vs.length, from = v => { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (vs[m] < v) a = m + 1; else b = m; } return a; };
  now.fill(1);
  for (const { p, q, r2, out } of rounds) {
    const X = p[0] + p[1] * u, Y = q[0] + q[1] * u, A = p[2] * p[2] + q[2] * q[2], B = X * p[2] + Y * q[2], C = X * X + Y * Y - r2, D = B * B - A * C;
    let a = 0, b = 0;                                            // (the points within the radius: from a, short of b)
    if (D > 0 && A > 0) { const s = Math.sqrt(D); a = from((-B - s) / A); b = Math.max(a, from((-B + s) / A)); }
    if (out) now.fill(0, a, b); else { now.fill(0, 0, a); now.fill(0, b); }
  }
}
/* which of the cells U[i0..i1) by V[j0..j1) a cut leaves lit: a number a cell, V's running fastest: 0 all dark, 1 all lit, 2 its
   edge crosses it. Told by the cell's corners, as cellShare tells it, each corner shared by the cells that meet there */
export function cellsLit(cut, U, V, [i0, i1], [j0, j1]) {
  const nu = i1 - i0, nv = j1 - j0, out = new Uint8Array(nu * nv);
  if (!cut) return out.fill(1);
  if (!nu || !nv) return out;
  const at = (C, i, z) => (i < z ? C[i].x - C[i].d / 2 : C[z - 1].x + C[z - 1].d / 2), vs = Float64Array.from({ length: nv + 1 }, (_, j) => at(V, j0 + j, j1));
  let was = new Uint8Array(nv + 1), now = new Uint8Array(nv + 1);
  for (let i = 0; i <= nu; i++) {
    const u = at(U, i0 + i, i1);
    if (cut.rounds) roundColumn(cut.rounds, u, vs, now); else for (let j = 0; j <= nv; j++) now[j] = cut(u, vs[j]) ? 1 : 0;
    if (i) for (let j = 0, o = (i - 1) * nv; j < nv; j++) { const n = was[j] + was[j + 1] + now[j] + now[j + 1]; out[o + j] = n === 4 ? 1 : n ? 2 : 0; }
    [was, now] = [now, was];
  }
  return out;
}
/* cellShare's own answer for a cell (its middle, half its width each way) that one bent edge of round cuts crosses, as nearly
   every cell on an edge is: where the edge meets the cell's sides in closed form. -1 for a cell it is not so of (a corner of
   two edges, one that bends too much to be taken straight), which cellShare splits */
const PX = new Float64Array(6), PY = new Float64Array(6);
export function roundShare(cut, u, v, hu, hv) {
  const rounds = cut.rounds;
  let n = 0, m = 0, x0 = 0, y0 = 0, x1 = 0, y1 = 0, ax = u - hu, ay = v - hv, la = cut(ax, ay);
  const first = la;
  for (let i = 0; i < 4; i++) {
    const bx = i < 2 ? u + hu : u - hu, by = i === 0 || i === 3 ? v - hv : v + hv, lb = i === 3 ? first : cut(bx, by);
    if (la) { PX[n] = ax; PY[n++] = ay; }
    if (la !== lb) {
      if (m === 2) return -1;
      // (from the lit end: the first of the edges met on the way to the dark one)
      const sx = la ? ax : bx, sy = la ? ay : by, wx = (la ? bx : ax) - sx, wy = (la ? by : ay) - sy;
      let t = 1;
      for (let q = 0; q < rounds.length; q++) {
        const { p, q: r, r2 } = rounds[q], X = p[0] + p[1] * sx + p[2] * sy, Y = r[0] + r[1] * sx + r[2] * sy, dX = p[1] * wx + p[2] * wy, dY = r[1] * wx + r[2] * wy;
        const A = dX * dX + dY * dY, B = X * dX + Y * dY, C = X * X + Y * Y - r2, D = B * B - A * C;
        if (!(D >= 0) || !A) continue;
        const h = B + (B < 0 ? -1 : 1) * Math.sqrt(D), t1 = -h / A, t2 = h ? -C / h : 0;
        if (t1 > 0 && t1 < t) t = t1;
        if (t2 > 0 && t2 < t) t = t2;
      }
      const x = sx + wx * t, y = sy + wy * t;
      if (m++) { x1 = x; y1 = y; } else { x0 = x; y0 = y; }
      PX[n] = x; PY[n++] = y;
    }
    ax = bx; ay = by; la = lb;
  }
  if (!m) return n ? 1 : 0;
  // (straight between its two crossings where the light changes across the chord's middle, as cellShare asks)
  const nx = y0 - y1, ny = x1 - x0, l = Math.sqrt(nx * nx + ny * ny) || 1, e = 1e-3 * (hu > hv ? hu : hv) / l, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  if (cut(mx + nx * e, my + ny * e) === cut(mx - nx * e, my - ny * e)) return -1;
  let a = 0;
  for (let i = 0; i < n; i++) { const j = i + 1 < n ? i + 1 : 0; a += PX[i] * PY[j] - PX[j] * PY[i]; }
  a = Math.abs(a) / (8 * hu * hv);
  return a > 1 ? 1 : a;
}
/* one polarisation of a pass's field (F0, F1, re and im, at a column's cells) added where lit to the sum so far (S0, S1, from
   place o), with its power (ii) and what it makes with those before it (xr + i xi) */
export function addField(F0, F1, share, S0, S1, xr, xi, ii, o) {
  for (let q = 0; q < share.length; q++, o++) {
    const c = share[q];
    if (!c) continue;
    const a = F0[q] * c, b = F1[q] * c, s = S0[o], t = S1[o];
    xr[o] += s * a + t * b; xi[o] += t * a - s * b; ii[o] += a * a + b * b;
    S0[o] = s + a; S1[o] = t + b;
  }
}
/* the same, summed alone, at the cells all lit (lit 1, from place n0) */
export function addWhole(F0, F1, lit, n0, n, S0, S1, o) {
  for (let q = 0; q < n; q++) if (lit[n0 + q] === 1) { S0[o + q] += F0[q]; S1[o + q] += F1[q]; }
}
/* ---------- One way in, many lights ----------
   A modulator's sidebands, and the same light at another moment of a drive, come to a face by the same way: the same shape on
   it, each with its own phase and polarisation. An arrival's field (arrivalField) is that shape times e^{-ik opl} times its
   Jones vector conjugated, so what a face adds up of many arrivals is worked out for each shape once, and each light's
   part in it is four numbers. Nothing is left out: the sums are the same to rounding.
   feetOf: { feet: the shapes, as arrivals of unit amplitude with no phase of their own; keys: what each is known by; at: the
   shape of each arrival; co: each one's four numbers [s re, s im, p re, p im] }; null where an arrival has no such shape (the
   diffracted field's own, whose polarisation changes across it) */
let ownFoot = 0;
export function feetOf(arr) {
  const by = new Map(), feet = [], keys = [], at = [], co = [];
  for (const A of arr) {
    if (A.fieldAt) return null;
    // (a mask, or a cut that is not made of round edges, is a function made for this arrival: a shape of its own)
    const own = A.amp || A.cut && !A.cut.rounds, M = A.QM;
    const key = own ? '#' + ++ownFoot : JSON.stringify([A.lam0, A.u0, A.v0 || 0, A.ldx, A.ldy, A.vs || 0, A.qx, A.qy, A.Q || 0, M ? [M.Q, M.th, M.psi, M.comps] : 0, A.comps || 0, A.win || 0, A.cutBox || 0, A.cut ? [A.cutPx, A.cut.rounds] : 0]);
    let i = by.get(key);
    if (i === undefined) { by.set(key, i = feet.length); keys.push(key); feet.push(Object.assign({}, A, { J: [1, 0, 0, 0], opl: 0 })); }
    const ph = -2 * Math.PI / A.lam0 * A.opl, c = Math.cos(ph), d = Math.sin(ph), J = A.J;
    at.push(i); co.push([c * J[0] + d * J[1], d * J[0] - c * J[1], c * J[2] + d * J[3], d * J[2] - c * J[3]]);
  }
  return { feet, keys, at, co };
}
/* what is worked out for shapes, kept from one trace to the next (the oldest let go of first); not for a shape of its own */
const FEET_KEPT = new Map(), FEET_MOST = 600;
export function footKept(key, make) {
  if (key.includes('#')) return make();
  let v = FEET_KEPT.get(key);
  if (v) FEET_KEPT.delete(key); else v = make();
  FEET_KEPT.set(key, v);
  if (FEET_KEPT.size > FEET_MOST) FEET_KEPT.delete(FEET_KEPT.keys().next().value);
  return v;
}
export const footHas = key => FEET_KEPT.has(key);
/* the numbers of all the arrivals of each shape added: a Map, shape -> [s re, s im, p re, p im] */
export function footAdd(F, members) {
  const m = new Map();
  for (const i of members) { const c = F.co[i], t = m.get(F.at[i]); if (t) for (let q = 0; q < 4; q++) t[q] += c[q]; else m.set(F.at[i], c.slice()); }
  return m;
}
