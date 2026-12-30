import { toWorld } from '../core/mask.js';
import { dot3 } from '../../../shared/core/numeric.js';
import { PARTS } from '../parts/registry.js';

/* ---------- What is left of a Gaussian beam that parts have cut ----------
   A part that takes some of a beam leaves the rest of its cross-section lit and a part of it dark, and what the beam meets
   next meets only the light there is. Each cut a branch has taken is kept with it (its shade): how far inside the light a
   point of the cross-section is (a distance, below 0 in the dark), or what a graded mask let through there, both in beam
   radii, so a cut is carried along the beam as the Gaussian itself is, turned over past a focus, and is turned
   and mirrored with the beam at each part. It is the geometric shadow, without the spread the cut gives the light, which
   the diffracted field alone has. Points are (x, y): across the beam, to the left of its way, and up, square to it. */
const SHADE_MAX = 12, REACH = 2.6;      // the cuts a branch remembers (the oldest go first); how far out a beam is looked at, in radii
// a beam's way (a unit vector) with its left and its up; null for one that goes straight up
export function wayAxes(dx, dy, uz) {
  const h = Math.hypot(dx, dy), z = uz || 0;
  return h < 1e-6 ? null : { d: [dx, dy, z], L: [-dy / h, dx / h, 0], U: [-z * dx / h, -z * dy / h, h], h };
}
/* where a point of the cross-section after a part was before it, as the four terms of a 2 x 2 matrix: the beam turned from
   way a to way b, mirrored or not. (In radii: a face met at a slant stretches the beam and its cuts alike.) */
export function beamTurn(a, b, mirrored) {
  const A = wayAxes(...a), B = wayAxes(...b);
  if (!A || !B) return null;
  let back;
  if (mirrored) {
    const n = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...n);
    if (l < 1e-9) return [-1, 0, 0, 1];
    back = v => { const q = 2 * dot3(v, n) / (l * l); return [v[0] - q * n[0], v[1] - q * n[1], v[2] - q * n[2]]; };
  } else {
    // the least turn that takes b back to a
    const c = dot3(a, b), k = [b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]];
    if (1 + c < 1e-9) return [-1, 0, 0, 1];
    back = v => { const q = dot3(k, v) / (1 + c); return [0, 1, 2].map(i => c * v[i] + k[(i + 1) % 3] * v[(i + 2) % 3] - k[(i + 2) % 3] * v[(i + 1) % 3] + q * k[i]); };
  }
  const l = back(B.L), u = back(B.U);
  return [dot3(l, A.L), dot3(u, A.L), dot3(l, A.U), dot3(u, A.U)];
}
const turnBy = (T, M) => [T[0] * M[0] + T[1] * M[2], T[0] * M[1] + T[1] * M[3], T[2] * M[0] + T[3] * M[2], T[2] * M[1] + T[3] * M[3]];
const turnedThen = (T, f) => (x, y) => f(T[0] * x + T[1] * y, T[2] * x + T[3] * y);
/* a shade: its cuts, each { lit(x, y) or amp(x, y), T }, the way and the count of reflections it was last told for, and S, the
   share of the whole Gaussian its cuts leave (null: not worked out). A cut names what made it (of) and a point of the beam's axis there (at) */
export const shadeWith = (sh, cut, way, par, S) => ({ cuts: [...(sh ? sh.cuts : []).slice(1 - SHADE_MAX), { T: [1, 0, 0, 1], d: way, ...cut }], way, par, S: sh && sh.cuts.length >= SHADE_MAX ? null : S ?? null });
/* A beam that comes round a loop, a cavity's, to what cut it before (of) going the same way has filled out again on its way
   round, as a cavity's mode does: that cut and those before it are let go, and it is cut there anew each time round. The
   same way along the same line (P: a point of it), to half the beam's radius w: light going to and fro in a slab meets its
   faces again and again, each time further along */
export function shadeAgain(sh, is, way, P, w) {
  if (!sh) return sh;
  for (let i = sh.cuts.length - 1; i >= 0; i--) if (is(sh.cuts[i].of) && sameLine(sh.cuts[i].d, sh.cuts[i].at, way, P, w)) return i === sh.cuts.length - 1 ? null : { ...sh, cuts: sh.cuts.slice(i + 1), S: null };
  return sh;
}
export function sameLine(d, at, way, P, w) {
  const l = Math.hypot(...way), v = [P[0] - at[0], P[1] - at[1], P[2] - at[2]], a = dot3(v, way) / l;
  return dot3(d, way) > (1 - 1e-4) * l * Math.hypot(...d) && dot3(v, v) - a * a < 0.25 * w * w;
}
// the shade of a beam whose way is now this one, having been mirrored if par has changed; null where it cannot be told
export function shadeOn(sh, way, par) {
  const w = sh.way;
  if (par === sh.par && w[0] === way[0] && w[1] === way[1] && w[2] === way[2]) return sh;
  const M = beamTurn(w, way, par !== sh.par);
  return M && { ...sh, cuts: sh.cuts.map(c => ({ ...c, T: turnBy(c.T, M) })), way, par };
}
/* a leg of the way, its beam parameter's real part from q0 to q1 (mm, over qi): what a cut left dark is turned over, left for
   right and top for bottom, once the beam's Gouy phase since the cut (g) is past a quarter turn, as light brought to a focus
   is behind it (light that keeps its width through a waist is not). up: the same for the beam's height, [from, to, qi], where
   it is not its width's: a cylinder's focus turns a shadow over one way only */
export function shadeLeg(sh, q0, q1, qi, up) {
  const dg = Math.atan(q1 / qi) - Math.atan(q0 / qi), du = up ? Math.atan(up[1] / up[2]) - Math.atan(up[0] / up[2]) : dg;
  if (!sh.cuts.length || !dg && !du) return sh;
  let n = 0;
  const cuts = sh.cuts.map(c => {
    const g = (c.g || 0) + dg, h = (c.h || 0) + du, x = Math.cos(g) * Math.cos(c.g || 0) < 0 ? -1 : 1, y = Math.cos(h) * Math.cos(c.h || 0) < 0 ? -1 : 1;
    if (x < 0 || y < 0) n++;
    return { ...c, g, h, T: x < 0 || y < 0 ? [c.T[0] * x, c.T[1] * y, c.T[2] * x, c.T[3] * y] : c.T };
  });
  return { ...sh, cuts, S: n && n < cuts.length ? null : sh.S };
}
export const shadeS = sh => (!sh ? 1 : sh.S ?? (sh.S = litShare(sh)));
/* The share of a whole Gaussian beam that is lit after a shade's cuts and one more (cut: { lit } or { amp }, mid: where a
   mask's middle is on the beam). Hard edges alone: hardShare. With a graded mask among them, a lattice of points over the
   box what the hard edges leave lies in, and finer ones about the middle of the mask, where small openings are drawn. */
export function litShare(sh, cut, mid, tol) {
  const lit = [], amp = [];
  for (const c of [...(sh ? sh.cuts : []), ...(cut ? [cut] : [])]) (c.amp ? amp : lit).push(c.T ? turnedThen(c.T, c.amp || c.lit) : c.amp || c.lit);
  // (floor: once a point is this far into the dark, how much further is nobody's concern)
  const edge = (x, y, floor = -Infinity) => { let d = Infinity; for (let i = 0; i < lit.length && d > floor; i++) { const v = lit[i](x, y); if (!(v >= d)) d = v - v === 0 ? v : v > 0 ? d : -Infinity; } return d; };
  const hard = lit.length ? hardShare(edge, tol) : [1, -REACH, REACH, -REACH, REACH];
  if (!amp.length || !(hard[0] > 0)) return hard[0];
  // (a hard edge that takes nothing more than those before it: the share is what it was)
  if (cut && !cut.amp && sh.S !== null && hard[0] === litShare({ cuts: sh.cuts.filter(c => !c.amp) })) return sh.S;
  let sum = 0;
  const [, x0, x1, y0, y1] = hard, [cx, cy] = mid || [0, 0], near = cx > x0 && cx < x1 && cy > y0 && cy < y1;
  const lattice = (n, G, X, Y, U, V, h) => { for (let i = 0; i < n; i++) {
    const x = X + 2 * U * ((i + 0.5) / n - 0.5), y = Y + 2 * V * (((i * G % n) + 0.5) / n - 0.5);
    if (Math.abs(x - cx) < h && Math.abs(y - cy) < h || x < x0 || x > x1 || y < y0 || y > y1 || edge(x, y) < 0) continue;
    let p = Math.exp(-2 * (x * x + y * y)) * 4 * U * V / n;
    for (const f of amp) { const a = f(x, y); p *= a * a; }
    sum += p;
  } };
  const U = (x1 - x0) / 2, V = (y1 - y0) / 2;
  let H = near ? Math.min(U, V) / 4 : 0;
  lattice(28657, 17711, x0 + U, y0 + V, U, V, H);
  if (near) for (let k = 0; k < 6; k++, H /= 4) lattice(10946, 6765, cx, cy, H, H, k < 5 ? H / 4 : 0);
  return sum / (Math.PI / 2);
}
/* the share of a whole Gaussian where edge(x, y), how far inside the light a point is, is above 0, and the box it lies in:
   squares split until it is told, as a stop's own share is (openShare in trace.js), one further from every edge than its
   corners being all lit or all dark. Told to a thousandth of itself, or (tol) to so much of the whole beam. The first squares
   are large, so what is plainly lit or dark is told in a few (by half as much again, a slanted cut's distance being near
   enough true and no more); from HARD_CELLS across they are small enough for the Gaussian's mean by its bend */
const HARD_CELLS = 32, HARD_FIRST = 4, bigCells = new Map();
const erfIn = (a, b) => { const n = 64, h = (b - a) / n; let q = 0; for (let i = 0; i <= n; i++) { const x = a + i * h; q += (i && i < n ? (i % 2 ? 4 : 2) : 1) * Math.exp(-2 * x * x); } return q * h / 3; };
function bigCell(x, y, half) {                    // the Gaussian over one of the large squares, exactly: one across times one up
  const n = Math.round(REACH / half);
  if (!bigCells.has(n)) bigCells.set(n, Array.from({ length: n }, (_, i) => erfIn(-REACH + 2 * i * half, -REACH + 2 * (i + 1) * half)));
  const A = bigCells.get(n), at = v => A[Math.round(((v + REACH) / half - 1) / 2)];
  return at(x) * at(y);
}
const gaussCell = (x, y, half) => { const r2 = x * x + y * y; return Math.exp(-2 * r2) * 4 * half * half * (1 + half * half * (8 * r2 - 4) / 3); };      // (the Gaussian's mean over the square, its bend counted)
function hardShare(edge, tol = 0) {
  let half = REACH / HARD_FIRST, cells = [], sum = 0, was = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < HARD_FIRST; i++) for (let j = 0; j < HARD_FIRST; j++) cells.push(-REACH + (2 * i + 1) * half, -REACH + (2 * j + 1) * half);
  const took = (x, y, h) => { if (x - h < x0) x0 = x - h; if (x + h > x1) x1 = x + h; if (y - h < y0) y0 = y - h; if (y + h > y1) y1 = y + h; };
  for (let lev = -Math.log2(HARD_CELLS / HARD_FIRST); ; lev++) {
    const big = lev < 0, reach = half * Math.SQRT2 * (big ? 1.5 : 1), next = [], dist = [];
    let left = 0, part = 0;
    for (let i = 0; i < cells.length; i += 2) {
      const x = cells[i], y = cells[i + 1], d = edge(x, y, -reach);
      if (d <= -reach) continue;
      const p = big ? bigCell(x, y, half) : gaussCell(x, y, half);
      if (d >= reach) { sum += p; took(x, y, half); continue; }
      next.push(x, y); dist.push(d); left += p; part += p * Math.max(0, Math.min(1, 0.5 + d / (2 * half)));
    }
    if (!next.length || lev > 1 && (left < 0.3 * (sum + part) && Math.abs(sum + part - was) < 1e-3 * (sum + part) || left < tol || Math.abs(sum + part - was) < tol && left < 0.05 || next.length > 40000) || lev > 24) {
      for (let i = 0; i < dist.length; i++) if (dist[i] > -half) took(next[2 * i], next[2 * i + 1], half);
      sum += part; break;
    }
    was = sum + part; half /= 2; cells = [];
    for (let i = 0; i < next.length; i += 2) { const x = next[i], y = next[i + 1]; cells.push(x - half, y - half, x + half, y - half, x - half, y + half, x + half, y + half); }
  }
  const S = sum / (Math.PI / 2);
  return [S > 1 - 1e-6 ? 1 : S, x0, x1, y0, y1];
}

/* ---------- A beam at a part made of several faces ----------
   A prism, a cube, a crystal, a corner cube: light meets the face it comes to first, and no face goes on past its own edges
   into empty space. So the faces are carried along the beam onto its cross-section, each lit where the light comes to
   it before any other of the part's, and the beam is split between those it lands on and what goes by them all. The same
   inside the glass, from the face the light has just left: a beam at an edge leaves by the two faces that meet there. */
// a point of a face (x along its normal, u across it, v up it, in its own frame) on the bench
function facetPoint(s, x, u, v, z0) {
  if (!s.tilt) return [...toWorld(s.f, x, u), z0 + v];
  const L = s.lf || { x: 0, y: 0, a: 0 }, c = Math.cos(L.a), n = Math.sin(L.a), X = L.x + x * c - u * n, Y = L.y + x * n + u * c;
  const cr = Math.cos(s.roll || 0), sr = Math.sin(s.roll || 0), y = Y * cr - v * sr, z = Y * sr + v * cr, ct = Math.cos(s.tip), st = Math.sin(s.tip);
  return [...toWorld(s.ef, X * ct - z * st, y), z0 + X * st + z * ct];
}
// a corner cube's face: from the corner out between the two edges it shares, to the rim (its clip)
function retroCorners(s, all, z0, O, eu, ev) {
  const el = s.el, tp = (el.tip || 0) * Math.PI / 180, D = s.retro, A = [...toWorld(s.ef, -D * Math.cos(tp), 0), z0 - D * Math.sin(tp)];
  const rel = [A[0] - O[0], A[1] - O[1], A[2] - O[2]], a = [dot3(rel, eu), dot3(rel, ev)], ax = [el.x - A[0], el.y - A[1], z0 - A[2]], n = s.facet.n, out = [a];
  const E = all.filter(q => q !== s).map(q => { const m = q.facet.n, e = [n[1] * m[2] - n[2] * m[1], n[2] * m[0] - n[0] * m[2], n[0] * m[1] - n[1] * m[0]], g = Math.sign(dot3(e, ax)); return [g * dot3(e, eu), g * dot3(e, ev)]; });
  for (let i = 0; i <= 64; i++) {
    const t = (1e-6 + (1 - 2e-6) * i / 64) * Math.PI / 2, c = Math.cos(t), q = Math.sin(t), y = c * E[0][0] + q * E[1][0], z = c * E[0][1] + q * E[1][1];
    let lo = 0, hi = 3 * D;
    for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (s.clip(a[0] + m * y, a[1] + m * z)) lo = m; else hi = m; }
    out.push([a[0] + lo * y, a[1] + lo * z]);
  }
  return out;
}
/* a part's faces (its surfaces ss, placed) as flat plates on the bench: each surface's facet { s, O a point of it, n its normal,
   eu and ev across and up it, P its corners }, and the body they make: { el, faces, convex, C, r (a ball round it) }. Null for a
   part that is not made so */
export function facetBody(el, ss, z0) {
  if (!(el.type === 'cube' || el.type === 'prism' || el.type === 'crystal' || (el.type === 'mirror' && el.retro))) return null;
  const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  for (const s of ss) {
    const O = facetPoint(s, s.z, 0, 0, z0);
    Object.defineProperty(s, 'facet', { value: { s, O, n: minus(facetPoint(s, s.z + 1, 0, 0, z0), O), eu: minus(facetPoint(s, s.z, 1, 0, z0), O), ev: minus(facetPoint(s, s.z, 0, 1, z0), O) }, enumerable: false, configurable: true });
  }
  const all = [], P0 = PARTS[el.type];
  for (const s of ss) {
    const F = s.facet, h = P0.zHalf ? P0.zHalf(el) : s.semi;
    const at = s.retro ? retroCorners(s, ss, z0, F.O, F.eu, F.ev) : [[-s.semi, -h], [s.semi, -h], [s.semi, h], [-s.semi, h]];
    F.P = at.map(([u, v]) => [0, 1, 2].map(k => F.O[k] + u * F.eu[k] + v * F.ev[k]));
    all.push(...F.P);
  }
  const C = [0, 1, 2].map(k => (Math.min(...all.map(p => p[k])) + Math.max(...all.map(p => p[k]))) / 2);
  // (outer: a face none of the part stands out past. Glass is convex where every face to the air is one, but for a gap in it)
  for (const s of ss) s.facet.outer = el.type !== 'mirror' && all.every(p => dot3(minus(p, s.facet.O), s.facet.n) < 1e-6);
  const convex = el.type !== 'mirror' && ss.every(s => s.facet.outer || !s.back || s.back.glass !== 'AIR' || el.shape === 'glan');
  return { el, faces: ss.map(s => s.facet), convex, C, r: Math.max(...all.map(p => Math.hypot(...minus(p, C)))) };
}
/* A region of a plane: { in: sides, out: [sides, ...] }, each side [a, b, c], a x + b y + c the distance inside it. In all of
   `in`, and in none of the convex pieces of `out`. How far inside it a point is */
export function regionAt(R, x, y) {
  let m = Infinity;
  const I = R.in, O = R.out;
  for (let i = 0; i < I.length; i++) { const s = I[i], d = s[0] * x + s[1] * y + s[2]; if (d < m) m = d; }
  for (let k = 0; k < O.length; k++) {
    const H = O[k]; let o = Infinity;
    for (let i = 0; i < H.length && -o < m; i++) { const s = H[i], d = s[0] * x + s[1] * y + s[2]; if (d < o) o = d; }      // (a piece further off than the nearest so far is passed over)
    if (-o < m) m = -o;
  }
  return m;
}
// the sides of a convex outline (its corners in order), and of the outline round any points
function sidesOf(Q) {
  let A = 0; Q.forEach((p, i) => { const q = Q[(i + 1) % Q.length]; A += p[0] * q[1] - q[0] * p[1]; });
  const out = [];
  Q.forEach((p, i) => { const q = Q[(i + 1) % Q.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-9) return; const a = Math.sign(A) * (p[1] - q[1]) / l, b = Math.sign(A) * (q[0] - p[0]) / l; out.push([a, b, -(a * p[0] + b * p[1])]); });
  return Math.abs(A) > 1e-12 ? out : null;
}
function hullOf(P) {
  const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), S = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), H = [];
  for (const L of [S, S.slice().reverse()]) { const n = H.length; for (const q of L) { while (H.length >= n + 2 && turn(H[H.length - 2], H[H.length - 1], q) <= 1e-12) H.pop(); H.push(q); } H.pop(); }
  return H;
}
// where one linear function of the cross-section is above 0: a side of its own, or everywhere or nowhere
const above = (a, b, c) => { const l = Math.hypot(a, b); return l > 1e-9 ? [a / l, b / l, c / l] : [0, 0, c > 0 ? 1e9 : -1e9]; };
/* The share of a beam in a region R (regionAt), after a shade's cuts. A beam not cut before it asks for the same few regions
   over and over (the branches between the faces of two cubes, each as wide as the last): their answers are kept, by every
   number that goes into them */
const REGIONS_KEPT = 4096, regionShares = new Map();
function regionShare(shade, R, tol) {
  const cut = { lit: (x, y) => regionAt(R, x, y) };
  if (shade && shade.cuts.length) return litShare(shade, cut, null, tol);
  const key = R.in.join() + '|' + R.out.map(H => H.join()).join(';') + '|' + tol;
  let S = regionShares.get(key);
  if (S === undefined) {
    if (regionShares.size >= REGIONS_KEPT) regionShares.clear();
    regionShares.set(key, S = litShare(shade, cut, null, tol));
  }
  return S;
}
/* The stretch of a beam's way, [from, to] along its axis from P, over which a body with a face at a slant to it stands: on an
   upright plane there part of the beam would be through the slanted face and part not yet, so nothing else is to cut the
   beam on such a plane (a mount's shadow is taken before the body, and after it). Null: no such face, or the beam goes by. */
export function facetsLean(B, P, X, w) {
  const rel = [B.C[0] - P[0], B.C[1] - P[1], B.C[2] - P[2]];
  if (Math.hypot(dot3(rel, X.L), dot3(rel, X.U)) > B.r + REACH * w) return null;
  if (!B.faces.some(f => { const c = Math.abs(dot3(f.n, X.d)); return c > 1e-6 && c < 1 - 1e-9; })) return null;
  let a = Infinity, b = -Infinity;
  for (const f of B.faces) for (const p of f.P) { const s = (p[0] - P[0]) * X.d[0] + (p[1] - P[1]) * X.d[1] + (p[2] - P[2]) * X.d[2]; if (s < a) a = s; if (s > b) b = s; }
  return [a, b];
}
/* Where a beam of radius w (up times that up it, the points of its cross-section told in its radii each way) that sets out from P on its way (axes X) lands on a body: from, the face plane it sets out from
   (null: across the beam at P), shade, its cuts. Null where all of it goes by; { whole: true, t } where it is all on the
   face its own axis meets (or next to all: less than a branch is followed for goes elsewhere); else { faces: [{ f, share, R, t }],
   past, pastR, t }, each face's share of the light, its region (in radii) and how far on along the axis its plane is, t the nearest
   lit face's middle */
export function facetsMet(B, P, X, w, from, shade, up = 1) {
  const rel = [B.C[0] - P[0], B.C[1] - P[1], B.C[2] - P[2]], s0 = dot3(rel, X.d);
  // (light inside it, or just off it: its axis may be anywhere. It may have met something else in there last)
  const own = from ? from.s.el === B.el : B.convex && B.faces.every(f => !f.outer || dot3([P[0] - f.O[0], P[1] - f.O[1], P[2] - f.O[2]], f.n) < -1e-6);
  if ((!own && (s0 < -B.r || Math.hypot(dot3(rel, X.L), dot3(rel, X.U)) > B.r + REACH * w * Math.max(1, up))) || (own && from && B.convex && from.outer && dot3(X.d, from.n) > 0)) return null;
  // how far on a face's plane is from (x, y) of the cross-section, linear in both, all in radii
  const plane = f => { const c = dot3(f.n, X.d); return Math.abs(c) < 1e-9 ? null : [-dot3(f.n, X.L) / c, -dot3(f.n, X.U) / c * up, dot3([f.O[0] - P[0], f.O[1] - P[1], f.O[2] - P[2]], f.n) / c / w]; };
  const t0 = (from && plane(from)) || [0, 0, -1e-6 / w], met = [];
  for (const f of B.faces) {
    if (f === from) continue;
    const t = plane(f), Q = t && f.P.map(p => { const q = [p[0] - P[0], p[1] - P[1], p[2] - P[2]]; return [dot3(q, X.L) / w, dot3(q, X.U) / w / up]; }), H = Q && sidesOf(Q);
    if (!H) continue;                                                    // (edge-on: it takes nothing)
    const on = q => (t[0] - t0[0]) * q[0] + (t[1] - t0[1]) * q[1] + t[2] - t0[2];
    if (!Q.some(q => on(q) > 1e-9)) continue;                            // behind where the light sets out
    if (!Q.every(q => on(q) > -1e-9)) H.push(above(t[0] - t0[0], t[1] - t0[1], t[2] - t0[2]));
    met.push({ f, t, Q, H });
  }
  if (!met.length) return null;
  // each face less what comes to another first
  for (const a of met) {
    const out = [];
    for (const b of met) {
      if (b === a) continue;
      const before = q => (a.t[0] - b.t[0]) * q[0] + (a.t[1] - b.t[1]) * q[1] + a.t[2] - b.t[2];
      if (!a.Q.some(q => before(q) > 1e-6) || !b.Q.some(q => before(q) > 1e-6)) continue;
      out.push(b.Q.every(q => before(q) > -1e-6) ? b.H : [...b.H, above(a.t[0] - b.t[0], a.t[1] - b.t[1], a.t[2] - b.t[2])]);
    }
    a.R = { in: a.H, out };
    if (regionAt(a.R, 0, 0) >= (shade ? REACH : 1.6)) return { whole: true, t: Math.max(0, a.t[2] * w) };
  }
  if (met.every(a => regionAt(a.R, 0, 0) <= -REACH)) { const all = regionAt({ in: [], out: met.map(a => a.H) }, 0, 0); if (all >= REACH) return null; }
  shade = shadeAgain(shade, of => (own ? from && of !== from.s && met.some(a => a.f.s === of) : of === B.el.id || B.faces.some(f => f.s === of)), X.d, P, w);
  // (each share told to 1e-4 of the light: one of less than a hundredth is not followed)
  const S0 = shadeS(shade), tol = 1e-4 * S0, pastR = { in: [], out: B.convex ? [sidesOf(hullOf(met.flatMap(a => a.Q)))] : met.map(a => a.H) };
  const faces = met.map(({ f, t, Q, R }) => ({ f, R, t: t[2] * w, at: Math.max(t[2] - 1.5 * Math.hypot(t[0], t[1]), Math.min(...Q.map(q => t[0] * q[0] + t[1] * q[1] + t[2]))) * w, S: regionAt(R, 0, 0) <= -REACH ? 0 : regionShare(shade, R, tol) })).filter(a => a.S > 0);
  const Sp = own && B.convex ? 0 : regionShare(shade, pastR, tol), all = faces.reduce((a, q) => a + q.S, Sp);
  // (light inside glass that comes to none of its faces, a focused beam's as wide as they are, ends on its top, its bottom or
  // a side its axis runs along: lost)
  const sum = own && B.convex && all < 0.995 * S0 ? S0 : all;
  if (!(sum > 0) || !(S0 > 0) || !faces.length) return null;
  for (const a of faces) a.share = a.S / sum;
  return { faces, up, shade, past: Sp / sum, lost: 1 - all / sum, pastR, t: Math.max(0, Math.min(...faces.map(a => a.at))) };
}
// a region of the cross-section (in radii) told on a facet's own face, across and up it in mm
export function regionOnFace(R, f, P, X, w, up = 1) {
  const q = [f.O[0] - P[0], f.O[1] - P[1], f.O[2] - P[2]], x0 = dot3(q, X.L) / w, y0 = dot3(q, X.U) / w / up, xu = dot3(f.eu, X.L) / w, xv = dot3(f.ev, X.L) / w, yu = dot3(f.eu, X.U) / w / up, yv = dot3(f.ev, X.U) / w / up;
  const on = H => H.map(([a, b, c]) => above(a * xu + b * yu, a * xv + b * yv, a * x0 + b * y0 + c));
  return { in: on(R.in), out: R.out.map(on) };
}
// and on the upright plane across the beam at P, across and up it in mm
export function regionUpright(R, X, w, up = 1) {
  const on = H => H.map(([a, b, c]) => above(a, b * X.h / up, c * w));
  return { in: on(R.in), out: R.out.map(on) };
}
