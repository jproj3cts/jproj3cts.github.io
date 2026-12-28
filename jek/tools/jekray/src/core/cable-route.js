/* ==========================================================================
   The way a cable or fibre goes when nobody has routed it by hand
   Its own curve from port to port (cubic segments, as fibreSegs in ui/render.js makes them) is kept where it is clear of
   the parts. Where it runs through one, it is laid round them: straight out of each port, then the shortest way past the
   parts' corners, kept a finger's width off them, each turn a round bend. It is a drawing only: a fibre's length, loss
   and bends are its own settings, and nothing worked out reads its route.
   A part here is its footprint on the bench, a rectangle turned as the part is: { x, y, c, s, hx, hy }, its middle, the
   cosine and sine of its angle, and its half-sizes. All in mm.
   ========================================================================== */
const CABLE_GAPS = [10, 6, 3.5];                 // how far a route keeps off the parts: the first of these that finds a way
const CABLE_CLEAR = 1.5, CABLE_BENDS = 45, CABLE_LOOP = 32;       // the nearest a curve may come (a cable's half thickness), the most of a run a bend takes up, and how wide a loop back is
/* a footprint from an outline in a part's own frame ([u, v] points), the part at x, y turned by a (radians) */
export function cableFoot(outline, x, y, a) {
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [u, v] of outline) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  if (!(u1 >= u0 && v1 >= v0) || !isFinite(u1 - u0 + v1 - v0)) return null;
  const c = Math.cos(a), s = Math.sin(a), u = (u0 + u1) / 2, v = (v0 + v1) / 2;
  return { x: x + u * c - v * s, y: y + u * s + v * c, c, s, hx: (u1 - u0) / 2, hy: (v1 - v0) / 2 };
}
/* how far a point is outside a footprint (across its nearer side; under 0 inside it) */
const footOff = (o, p) => { const dx = p[0] - o.x, dy = p[1] - o.y; return Math.max(Math.abs(dx * o.c + dy * o.s) - o.hx, Math.abs(dy * o.c - dx * o.s) - o.hy); };
export const cableOver = (o, p) => footOff(o, p) < 0;
/* does the straight run p to q pass within m of a footprint? */
function footCut(o, p, q, m) {
  const r = o.hx + o.hy + m;                     // (most are nowhere near)
  if ((p[0] < o.x - r && q[0] < o.x - r) || (p[0] > o.x + r && q[0] > o.x + r) || (p[1] < o.y - r && q[1] < o.y - r) || (p[1] > o.y + r && q[1] > o.y + r)) return false;
  const px = (p[0] - o.x) * o.c + (p[1] - o.y) * o.s, py = (p[1] - o.y) * o.c - (p[0] - o.x) * o.s;
  const dx = (q[0] - p[0]) * o.c + (q[1] - p[1]) * o.s, dy = (q[1] - p[1]) * o.c - (q[0] - p[0]) * o.s;
  let t0 = 0, t1 = 1;
  for (const [a, d, h] of [[px, dx, o.hx + m], [py, dy, o.hy + m]]) {
    if (h <= 0) return false;
    if (Math.abs(d) < 1e-12) { if (Math.abs(a) >= h) return false; continue; }
    const u = (-h - a) / d, v = (h - a) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    if (t0 >= t1 - 1e-12) return false;
  }
  return true;
}
const cubicAt = (C, t) => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return [a * C[0][0] + b * C[1][0] + c * C[2][0] + d * C[3][0], a * C[0][1] + b * C[1][1] + c * C[2][1] + d * C[3][1]]; };
function cablePoints(segs, n) {
  const P = [segs[0][0]];
  for (const C of segs) for (let i = 1; i <= n; i++) P.push(cubicAt(C, i / n));
  return P;
}
/* the parts a curve runs through. A part its own end stands on or in (a jack on a housing's top, a mount's base under a
   detector) is left once without counting, and counts if the curve comes back over it */
export function cableHits(segs, feet) {
  const P = cablePoints(segs, 24), hits = [], n = P.length;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  for (const o of feet) {
    const r = Math.hypot(o.hx, o.hy) + CABLE_CLEAR;
    if (o.x + r < x0 || o.x - r > x1 || o.y + r < y0 || o.y - r > y1) continue;
    const a = footOff(o, P[0]), b = footOff(o, P[n - 1]), m = Math.min(CABLE_CLEAR, a - 0.5, b - 0.5);
    let i = 0, j = n - 1;
    if (a < -0.5) while (i < j && footOff(o, P[i]) < CABLE_CLEAR) i++;
    if (b < -0.5) while (j > i && footOff(o, P[j]) < CABLE_CLEAR) j--;
    const keep = a < -0.5 || b < -0.5 ? 0 : m;
    for (let k = i; k < j; k++) if (footCut(o, P[k], P[k + 1], keep)) { hits.push(o); break; }
  }
  return hits;
}
/* straight out of a port: the point at its lead's end, further where it must first clear a part it stands on, nearer
   where another part faces it */
function leadEnd(port, lead, feet) {
  const l = Math.hypot(port.dx || 0, port.dy || 0), p = [port.x, port.y];
  if (l < 1e-9) return p;
  const d = [port.dx / l, port.dy / l], at = t => [p[0] + d[0] * t, p[1] + d[1] * t];
  let far = lead;
  for (const o of feet) if (footOff(o, p) < -0.5) { let t = 0; while (t < 150 && footOff(o, at(t)) < 0) t += 1; if (t < 150) far = Math.max(far, t + 6); }
  for (const o of feet) {
    if (footOff(o, p) < 1 || !footCut(o, p, at(far + 4), 0)) continue;
    let t = 0; while (t < far && footOff(o, at(t)) > 4) t += 0.5;
    far = Math.min(far, t);
  }
  return at(Math.max(1, far));
}
/* the shortest way from a to b past the corners of the parts in its way, turning little. What it returns keeps what has been worked out
   as parts are found to be in the way and added (add): each part's corners, and which runs between two points are clear of
   how many of the parts, so a look again tests only the new ones. way(): points, or null */
function waysPast(a, b, da, db, gap) {
  const Q = [a, b], act = [], runs = new Map(), shut = [], N = 4096;
  const inside = p => act.some(o => footOff(o, p) < gap.get(o) - 1e-6);
  const put = p => { Q.push(p); shut.push(false); };
  shut.push(false, false);
  // (a step to either side of each lead's end, for a cable that must head back the way it came: a loop, not a kink)
  for (const [e, d] of [[a, da], [b, db]]) if (d) for (const k of [CABLE_LOOP, -CABLE_LOOP]) put([e[0] - d[1] * k, e[1] + d[0] * k]);
  const add = more => {
    for (const o of more) {
      act.push(o);
      const m = gap.get(o) + 1e-3;
      for (const [i, j] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) { const u = i * (o.hx + m), v = j * (o.hy + m); put([o.x + u * o.c - v * o.s, o.y + u * o.s + v * o.c]); }
    }
    for (let k = 2; k < Q.length; k++) if (!shut[k]) shut[k] = inside(Q[k]);
  };
  const clear = (i, j) => {
    const k = i < j ? i * N + j : j * N + i; let c = runs.get(k) || 0;
    if (c < 0) return false;
    for (; c < act.length; c++) if (footCut(act[c], Q[i], Q[j], gap.get(act[c]) - 1e-6)) { runs.set(k, -1); return false; }
    runs.set(k, c); return true;
  };
  const way = () => {
    const n = Q.length, cost = new Array(n).fill(Infinity), from = new Array(n).fill(-1), done = shut.slice(), left = Q.map(p => Math.hypot(p[0] - b[0], p[1] - b[1]));
    cost[0] = 0;
    for (;;) {
      let i = -1; for (let k = 0; k < n; k++) if (!done[k] && cost[k] < Infinity && (i < 0 || cost[k] + left[k] < cost[i] + left[i])) i = k;
      if (i < 0) return null;
      if (i === 1) break;
      done[i] = true;
      const [x, y] = Q[i], f = from[i], l0 = i ? Math.hypot(x - Q[f][0], y - Q[f][1]) || 1 : 1, cx = i ? (x - Q[f][0]) / l0 : da ? da[0] : 0, cy = i ? (y - Q[f][1]) / l0 : da ? da[1] : 0, turns = i || da;
      for (let j = 1; j < n; j++) {
        if (done[j]) continue;
        const dx = Q[j][0] - x, dy = Q[j][1] - y, l = Math.hypot(dx, dy) || 1;
        // (what a turn is worth in mm of cable: 2 for 45°, 20 for a right angle, 80 for straight back)
        let c = cost[i] + l; if (c >= cost[j]) continue;
        if (turns) c += 20 * (1 - (cx * dx + cy * dy) / l) ** 2;
        if (j === 1 && db) c += 20 * (1 + (db[0] * dx + db[1] * dy) / l) ** 2;
        if (c < cost[j] && clear(i, j)) { cost[j] = c; from[j] = i; }
      }
    }
    const P = []; for (let i = 1; i >= 0; i = from[i]) P.unshift(Q[i]);
    return P;
  };
  return { add, way, act };
}
/* a run of points as cubic segments: straight runs, each corner a round bend as wide as its runs and the parts leave room for */
function roundedRun(P, lead, act, gap) {
  const V = P.filter((p, i) => !i || Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) > 1e-6), n = V.length;
  const len = i => Math.hypot(V[i + 1][0] - V[i][0], V[i + 1][1] - V[i][1]);
  const line = (a, b) => [a, [a[0] + (b[0] - a[0]) / 3, a[1] + (b[1] - a[1]) / 3], [a[0] + 2 * (b[0] - a[0]) / 3, a[1] + 2 * (b[1] - a[1]) / 3], b];
  const segs = []; let at = V[0];
  for (let i = 1; i < n - 1; i++) {
    const la = len(i - 1), lb = len(i), d = [(V[i][0] - V[i - 1][0]) / la, (V[i][1] - V[i - 1][1]) / la], e = [(V[i + 1][0] - V[i][0]) / lb, (V[i + 1][1] - V[i][1]) / lb];
    const th = Math.acos(Math.max(-1, Math.min(1, d[0] * e[0] + d[1] * e[1])));
    if (th < 1e-3) continue;
    // (the straight run out of a port keeps its lead; the runs between share theirs between their two bends)
    let t = Math.min(i === 1 ? Math.max(la - lead[0], la * 0.3) : la / 2, i === n - 2 ? Math.max(lb - lead[1], lb * 0.3) : lb / 2, CABLE_BENDS), C = null;
    for (let k = 0; k < 7; k++, t *= 0.7) {
      const a = [V[i][0] - d[0] * t, V[i][1] - d[1] * t], b = [V[i][0] + e[0] * t, V[i][1] + e[1] * t], q = 4 / 3 * Math.tan(th / 4) * t / Math.tan(th / 2) || t * 0.55, w = Math.min(q, t);
      C = [a, [a[0] + d[0] * w, a[1] + d[1] * w], [b[0] - e[0] * w, b[1] - e[1] * w], b];
      const S = cablePoints([C], 12);
      if (act.every(o => { const m = Math.min(gap.get(o), 3) - 1e-3; return S.every((p, j) => !j || !footCut(o, S[j - 1], p, m)); })) break;
    }
    if (Math.hypot(C[0][0] - at[0], C[0][1] - at[1]) > 0.05) segs.push(line(at, C[0])); else C[0] = at;
    segs.push(C); at = C[3];
  }
  segs.push(line(at, V[n - 1]));
  return segs;
}
/* a way round the parts from port a to port b (each { x, y, dx, dy }, the way it points; 0, 0 for a joint's), leaving each
   straight for its lead (mm); wide: how much further off the parts than usual, so cables that go the same way lie side by
   side. Cubic segments, or null where there is none (a port shut in, or a way round many times as long); with them what
   cableMinds needs */
export function cableRound(a, b, feet, { lead = [10, 10], wide = 0 } = {}) {
  const A = leadEnd(a, lead[0] + 14, feet), B = leadEnd(b, lead[1] + 14, feet), one = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return l > 1e-9 ? [(q[0] - p[0]) / l, (q[1] - p[1]) / l] : null; };
  const pa = [a.x, a.y], pb = [b.x, b.y], da = one(pa, A), db = one(pb, B), most = 4 * Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) + 900;
  const past = new Set();
  for (const g of CABLE_GAPS) {
    // (a part nearer a lead's end than that is kept off by as much as it leaves; one the end is on cannot be)
    const gap = new Map(); for (const o of feet) { const m = Math.min(g + wide, footOff(o, A) - 0.01, footOff(o, B) - 0.01); if (m > 0) gap.set(o, m); }
    const all = [...gap.keys()], W = waysPast(A, B, da, db, gap);
    for (let k = 0; k < 40; k++) {
      const way = W.way();
      if (!way) break;
      const more = all.filter(o => !W.act.includes(o) && way.some((p, i) => i && footCut(o, way[i - 1], p, gap.get(o) - 1e-6)));
      if (more.length) { for (const o of more) past.add(o); W.add(more); continue; }
      const P = [...(da ? [pa] : []), ...way, ...(db ? [pb] : [])];
      if (P.reduce((l, p, i) => l + (i ? Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0), 0) > most) return null;
      const segs = roundedRun(P, lead, all, gap);
      if (!cableHits(segs, feet).length) return Object.assign(segs, { run: P, past, off: g + wide + 4 });
      break;
    }
  }
  return null;
}
/* the parts a way round depends on: those it was laid past, and any that stand by it. While these are the same (with its
   ends) so is the way, whatever moves elsewhere. was: the ones it was laid past, by their keys (o.k) */
export const cableMinds = (way, feet, was) => feet.filter(o => was.has(o.k) || way.run.some((p, i) => i && footCut(o, way.run[i - 1], p, way.off))).map(o => o.k).join(';');
/* a route as the nodes and handles a hand-made one has (a fibre's path, ta and tb), so it can be pulled about from there */
export function cableNodes(segs) {
  const n = segs.length, off = (p, q) => [q[0] - p[0], q[1] - p[1]];
  return { path: segs.slice(1).map((C, i) => ({ x: C[0][0], y: C[0][1], h1: off(C[0], segs[i][2]), h2: off(C[0], C[1]) })),
    ta: Math.hypot(...off(segs[0][0], segs[0][1])), tb: Math.hypot(...off(segs[n - 1][3], segs[n - 1][2])) };
}
/* where a reel of fibre, radius R, lies on the table: on its fibre's run ([x, y] points) where that is clearest of the parts
   and the other reels ({ x, y, r }), or, where the run has no room for it, the nearest spot that has. { x, y, k }: its
   middle, and the point of the run nearest it */
const REEL_GAP = 12, REEL_FAR = 500;             // the room kept round a reel, and how far off its run it may lie
const footAway = (o, x, y) => { const dx = x - o.x, dy = y - o.y, u = Math.abs(dx * o.c + dy * o.s) - o.hx, v = Math.abs(dy * o.c - dx * o.s) - o.hy; return u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v); };
export function reelSpot(run, R, feet, reels = []) {
  const S = [0]; for (let i = 1; i < run.length; i++) S.push(S[i - 1] + Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]));
  const tot = S[S.length - 1], room = (x, y) => {
    let c = Infinity;
    for (const o of feet) c = Math.min(c, footAway(o, x, y) - R);
    for (const q of reels) c = Math.min(c, Math.hypot(x - q.x, y - q.y) - q.r - R);
    return c;
  };
  let best = null;
  for (let i = 0; i <= 60; i++) {
    const s = tot * (1 / 6 + i / 90); let k = 1; while (k < S.length - 1 && S[k] < s) k++;
    const t = (s - S[k - 1]) / ((S[k] - S[k - 1]) || 1), x = run[k - 1][0] + t * (run[k][0] - run[k - 1][0]), y = run[k - 1][1] + t * (run[k][1] - run[k - 1][1]);
    const c = room(x, y);
    if (!best || c > best.c || (i === 30 && c >= best.c))      // (the middle, all else the same)
      best = { x, y, k, c };
  }
  if (best.c >= REEL_GAP) return best;
  for (let r = 5; r <= REEL_FAR; r += 5) {
    const n = Math.max(16, Math.round(r * 2 * Math.PI / 10)); let at = null;
    for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n, x = best.x + r * Math.cos(a), y = best.y + r * Math.sin(a), c = room(x, y); if (c >= REEL_GAP && (!at || c > at.c)) at = { x, y, k: best.k, c }; }
    if (at) return at;
  }
  return best;
}
/* the run drawn over to a reel that lies off it: moved the whole way where the reel is, less and less towards its ends */
export function runToReel(run, at) {
  const S = [0]; for (let i = 1; i < run.length; i++) S.push(S[i - 1] + Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]));
  const a = run[at.k - 1], b = run[at.k], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = Math.min(1, Math.max(0, ((at.x - a[0]) * (b[0] - a[0]) + (at.y - a[1]) * (b[1] - a[1])) / (l * l)));
  const s0 = S[at.k - 1] + t * l, on = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], dx = at.x - on[0], dy = at.y - on[1], tot = S[S.length - 1];
  if (Math.hypot(dx, dy) < 1e-6) return run;
  return run.map((p, i) => { const u = S[i] <= s0 ? S[i] / (s0 || 1) : (tot - S[i]) / ((tot - s0) || 1), w = u * u * (3 - 2 * u); return [p[0] + dx * w, p[1] + dy * w]; });
}
