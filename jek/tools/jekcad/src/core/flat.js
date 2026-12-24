/* ==========================================================================
   A flat face filled with triangles from its outline: the outside loop and its holes, as points of the face's plane.
   The kernel's own mesher takes most of a rebuild's drawing time over a plate with many holes, and all of it goes on
   the two flat faces, where any triangles that fill the outline look the same. Each hole is joined to the outside by
   a cut to a corner it can see, and the one outline left is clipped corner by corner (ear clipping), the corners
   that could lie in a triangle found from a grid. Null where the outline is not a plain one (loops that touch or
   cross): the kernel meshes that face itself.
   ========================================================================== */
const flArea2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const flSame = (a, b) => a[0] === b[0] && a[1] === b[1];
/* in the triangle a b c (anticlockwise), its sides included */
const flIn = (a, b, c, p) => flArea2(a, b, p) >= 0 && flArea2(b, c, p) >= 0 && flArea2(c, a, p) >= 0;
export function ringArea(r) { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; }
/* polylines (their ends within tol of each other) end to end as closed loops, each without its last point again;
   null if any is left over or more than two meet at a place */
export function loopsOf(lines, tol) {
  const near = (p, q) => Math.abs(p[0] - q[0]) <= tol && Math.abs(p[1] - q[1]) <= tol && Math.abs((p[2] || 0) - (q[2] || 0)) <= tol;
  const left = lines.filter(l => l.length > 1), out = [];
  while (left.length) {
    const loop = left.pop().slice(), start = loop[0];
    for (;;) {
      const end = loop[loop.length - 1], next = left.filter(l => near(l[0], end) || near(l[l.length - 1], end));
      if (near(start, end) && loop.length > 2) { if (next.length) return null; loop.pop(); break; }
      if (next.length !== 1) return null;
      const l = next[0]; left.splice(left.indexOf(l), 1);
      const on = near(l[0], end) ? l : l.slice().reverse();
      for (let i = 1; i < on.length; i++) loop.push(on[i]);
    }
    if (loop.length < 3) return null;
    out.push(loop);
  }
  return out;
}
/* rings: loops of [x, y] in any order and either way round. The triangles, anticlockwise, as places in the rings'
   points one after another */
export function fillFlat(rings) {
  if (!rings.length) return null;
  const pts = [], loops = [];
  for (const r of rings) { const at = pts.length; for (const p of r) pts.push(p); loops.push({ ids: r.map((p, i) => at + i), area: ringArea(r) }); }
  loops.sort((a, b) => Math.abs(b.area) - Math.abs(a.area));
  if (!(Math.abs(loops[0].area) > 0)) return null;
  loops.forEach((l, k) => { if ((l.area > 0) !== (k === 0)) l.ids.reverse(); });
  // the outline as a ring of nodes: i the point, p and n the nodes before and after
  const link = ids => { let first = null, last = null; for (const i of ids) { const nd = { i, p: last, n: null }; if (last) last.n = nd; else first = nd; last = nd; } last.n = first; first.p = last; return first; };
  const P = nd => pts[nd.i];
  const outer = link(loops[0].ids);
  const holes = loops.slice(1).map(l => { let nd = link(l.ids), best = nd, q = nd; do { if (P(q)[0] < P(best)[0] || (P(q)[0] === P(best)[0] && P(q)[1] < P(best)[1])) best = q; q = q.n; } while (q !== nd); return best; });
  holes.sort((a, b) => P(a)[0] - P(b)[0]);
  let n = loops[0].ids.length;
  for (const hole of holes) {
    const bridge = flBridge(outer, P(hole), P);
    if (!bridge) return null;
    // bridge → hole … round it … hole again → bridge again → on
    const h2 = { i: hole.i, p: hole.p, n: null }, b2 = { i: bridge.i, p: h2, n: bridge.n };
    hole.p.n = h2; h2.n = b2; bridge.n.p = b2; bridge.n = hole; hole.p = bridge;
  }
  n = pts.length + 2 * holes.length;
  return flClip(outer, n, pts);
}
/* the corner of the outline a hole's leftmost point h is joined to: the side met going left from h, its nearer end,
   or a corner nearer still that would stand in the way */
function flBridge(outer, h, P) {
  let q = outer, best = null, qx = -Infinity;
  do {
    const a = P(q), b = P(q.n);
    if (h[1] <= a[1] && h[1] >= b[1] && a[1] !== b[1]) {
      const x = a[0] + (h[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1]);
      if (x <= h[0] && x > qx) { qx = x; best = a[0] < b[0] ? q : q.n; if (x === h[0]) return null; }
    }
    q = q.n;
  } while (q !== outer);
  if (!best) return null;
  const m = P(best), up = h[1] >= m[1], tri = up ? [[qx, h[1]], m, h] : [h, m, [qx, h[1]]], stop = best;
  let slope = Infinity;
  q = best;
  do {
    const p = P(q);
    if (h[0] > p[0] && p[0] >= m[0] && flIn(tri[0], tri[1], tri[2], p)) {
      const t = Math.abs(h[1] - p[1]) / (h[0] - p[0]);
      if (flSees(q, h, P) && (t < slope || (t === slope && p[0] > P(best)[0]))) { best = q; slope = t; }
    }
    q = q.n;
  } while (q !== stop);
  return best;
}
/* does a line from node q to the point h start inside the outline */
function flSees(q, h, P) {
  const a = P(q.p), b = P(q), c = P(q.n);
  return flArea2(a, b, c) > 0 ? flArea2(b, c, h) >= 0 && flArea2(a, b, h) >= 0 : flArea2(b, c, h) > 0 || flArea2(a, b, h) > 0;
}
function flClip(start, n, pts) {
  const P = nd => pts[nd.i], out = [];
  // the corners that turn inwards, by the squares of a grid: only they can stand in a triangle to be clipped
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  const G = Math.max(1, Math.min(200, Math.round(Math.sqrt(n / 2)))), sx = G / ((x1 - x0) || 1), sy = G / ((y1 - y0) || 1);
  const gx = x => Math.min(G - 1, Math.floor((x - x0) * sx)), gy = y => Math.min(G - 1, Math.floor((y - y0) * sy));
  const grid = Array.from({ length: G * G }, () => []);
  const inward = nd => flArea2(P(nd.p), P(nd), P(nd.n)) <= 0;
  { let q = start; do { if (inward(q)) { const p = P(q); grid[gy(p[1]) * G + gx(p[0])].push(q); } q = q.n; } while (q !== start); }
  const clear = nd => {
    const a = P(nd.p), b = P(nd), c = P(nd.n);
    const i0 = gx(Math.min(a[0], b[0], c[0])), i1 = gx(Math.max(a[0], b[0], c[0])), j0 = gy(Math.min(a[1], b[1], c[1])), j1 = gy(Math.max(a[1], b[1], c[1]));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const L = grid[j * G + i];
      for (let k = L.length - 1; k >= 0; k--) {
        const q = L[k];
        if (q.gone || !inward(q)) { L[k] = L[L.length - 1]; L.pop(); continue; }
        const p = P(q);
        if (q !== nd.p && q !== nd.n && !flSame(p, a) && !flSame(p, b) && !flSame(p, c) && flIn(a, b, c, p)) return false;
      }
    }
    return true;
  };
  // a corner on the straight between its neighbours is left for a triangle to take, or a crack would show beside it;
  // it goes only where the outline turns back on itself there, or where nothing else is left to clip
  const spike = nd => { const a = P(nd.p), b = P(nd), c = P(nd.n); return (a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1]) >= 0; };
  let nd = start, idle = 0;
  while (n > 3) {
    const t = flArea2(P(nd.p), P(nd), P(nd.n));
    if ((t === 0 && (idle > n || spike(nd))) || (t > 0 && clear(nd))) {
      if (t > 0) out.push(nd.p.i, nd.i, nd.n.i);
      nd.gone = true; nd.p.n = nd.n; nd.n.p = nd.p; n--; idle = 0;
      nd = nd.n.n;
    } else { nd = nd.n; if (++idle > 2 * n + 1) return null; }
  }
  const t = flArea2(P(nd.p), P(nd), P(nd.n));
  if (t < 0) return null;
  if (t > 0) out.push(nd.p.i, nd.i, nd.n.i);
  return out;
}
