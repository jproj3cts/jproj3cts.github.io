/* ==========================================================================
   Which of many things a ray can meet at all: each held as a circle on the bench that everything of it lies inside,
   whatever its height, and a ray as its line seen from above. What a query leaves out the ray cannot meet; what it gives
   (in the order the things were listed, so that ties fall as they would) is then met exactly by whoever asked.
   Up to a few dozen circles are gone through one by one; more are sorted by where they stand, halves of halves, and only
   the halves the line crosses are opened.
   ========================================================================== */
const REACH_LEAF = 8, REACH_FEW = 48;

/* circles: [x, y, radius] each (a radius may be Infinity: always given) */
export function reachIndex(circles) {
  const n = circles.length, cx = new Float64Array(n), cy = new Float64Array(n), cr = new Float64Array(n), always = [], some = [];
  circles.forEach(([x, y, r], i) => {
    // (a hair over, so that rounding never leaves out what is met at the very edge)
    cx[i] = x; cy[i] = y; cr[i] = r * (1 + 1e-9) + 1e-3;
    (Number.isFinite(x + y + r) ? some : always).push(i);
  });
  const G = { n, cx, cy, cr, out: new Int32Array(n), count: 0, tree: null, always, order: null };
  if (some.length > REACH_FEW) {
    // the tree, flat: a node's box, then where its two halves are, or the run of circles it holds
    const order = Int32Array.from(some), tree = [];
    const build = (a, b) => {
      const at = tree.length;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let k = a; k < b; k++) { const i = order[k]; x0 = Math.min(x0, cx[i] - cr[i]); x1 = Math.max(x1, cx[i] + cr[i]); y0 = Math.min(y0, cy[i] - cr[i]); y1 = Math.max(y1, cy[i] + cr[i]); }
      tree.push(x0, y0, x1, y1, a, b, -1);
      if (b - a > REACH_LEAF) {
        const by = x1 - x0 > y1 - y0 ? cx : cy;
        order.subarray(a, b).sort((i, j) => by[i] - by[j] || i - j);
        const m = (a + b) >> 1;
        build(a, m);                                    // (its first half stands right after it)
        tree[at + 6] = build(m, b);
      }
      return at;
    };
    build(0, order.length);
    G.tree = Float64Array.from(tree); G.order = order;
  }
  return G;
}
const reachStack = new Int32Array(256);
/* Those a ray from (px, py) along (dx, dy) can meet, ahead of it: their numbers in G.out, G.count of them, in order.
   (dx, dy) is the ray's direction as seen from above, of any length: a ray straight up has none, and meets what it
   stands in. */
export function reachAlong(G, px, py, dx, dy) {
  const { cx, cy, cr, out } = G, h2 = dx * dx + dy * dy, h = Math.sqrt(h2);
  let n = 0;
  const take = i => {
    const ex = cx[i] - px, ey = cy[i] - py, r = cr[i];
    if (h2 < 1e-24) { if (ex * ex + ey * ey <= r * r || h2 > 0) out[n++] = i; return; }
    const q = ex * dy - ey * dx;
    if (q * q > r * r * h2 || ex * dx + ey * dy < -r * h) return;
    out[n++] = i;
  };
  if (!G.tree) { for (let i = 0; i < G.n; i++) if (Number.isFinite(cr[i])) take(i); else out[n++] = i; G.count = n; return G; }
  const T = G.tree, order = G.order, S = reachStack, flat = h2 < 1e-24;
  let top = 0;
  S[top++] = 0;
  while (top) {
    const k = S[--top];
    if (!flat) {
      // the line against the node's box: the box's own circle is no closer than its middle's distance off the line
      const mx = (T[k] + T[k + 2]) / 2 - px, my = (T[k + 1] + T[k + 3]) / 2 - py, wx = (T[k + 2] - T[k]) / 2, wy = (T[k + 3] - T[k + 1]) / 2;
      const reach = wx * Math.abs(dy) + wy * Math.abs(dx), q = mx * dy - my * dx;
      if (Math.abs(q) > reach * (1 + 1e-12) + 1e-12) continue;
      if (mx * dx + my * dy < -(wx * Math.abs(dx) + wy * Math.abs(dy)) * (1 + 1e-12) - 1e-12) continue;
    }
    if (T[k + 6] < 0) { for (let j = T[k + 4]; j < T[k + 5]; j++) take(order[j]); continue; }
    S[top++] = k + 7; S[top++] = T[k + 6];
  }
  for (const i of G.always) out[n++] = i;
  // (back in the order they were listed)
  for (let a = 1; a < n; a++) { const v = out[a]; let b = a - 1; while (b >= 0 && out[b] > v) { out[b + 1] = out[b]; b--; } out[b + 1] = v; }
  G.count = n;
  return G;
}
