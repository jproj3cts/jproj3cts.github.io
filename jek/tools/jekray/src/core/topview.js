import { meshMark, meshOf } from './stl.js';

/* ---------- An imported body seen from above ----------
   What the bench draws for a body brought in from CAD: the drawing a draughtsman would make of it
   looking straight down. From its triangles alone (the bench keeps no CAD faces): the edges that
   make its outline or a sharp fold, less the parts of them hidden under something higher, and the
   area it covers (with its holes) to fill. Pure: no page, so it runs in Node and in a worker. */

export const TOP_CREASE = 28;        // degrees: a fold sharper than this between two faces is drawn as a line
export const TOP_GRID = 1024;        // cells along the body's longer side, for what hides what

/* T: triangles, 9 numbers each, in the body's own frame; tip and roll in degrees (as the bench
   turns it: rolled about its x, then tipped about its y). Returns, in the body's frame as seen
   from above (x along, y across, the same as its hull):
     loops   closed outlines of what it covers, anticlockwise round material and clockwise round a
             hole (so a plain non-zero fill leaves the holes open), each a Float32Array x, y, x, y…
     edges   polylines of its visible outline edges (where a face turns away from the eye)
     folds   polylines of its visible sharp folds inside the outline
     cell    the size of a cell of the hidden-line grid (what the lines' ends are good to)
     top     the height of its highest point above its own middle
     light, dark   outlines (as loops) of the parts of it in sight that face the eye, and that slope steeply away:
             filled a little lighter and darker than the rest, they give a round bar its band and a block its sides */
export function topView(T, tipDeg, rollDeg, opt) {
  opt = opt || {};
  const empty = { loops: [], edges: [], folds: [], cell: 0, top: 0, light: [], dark: [] };
  const nt = Math.floor(T.length / 9); if (!nt) return empty;
  const t = (tipDeg || 0) * Math.PI / 180, r = (rollDeg || 0) * Math.PI / 180, ct = Math.cos(t), st = Math.sin(t), cr = Math.cos(r), sr = Math.sin(r);
  const creaseCos = Math.cos((opt.crease || TOP_CREASE) * Math.PI / 180);
  // corners shared by triangles, kept once; turned as the bench turns the body; z is height, towards the eye
  const vmap = new Map(), X = [], Y = [], Z = [], I = new Int32Array(3 * nt);
  for (let j = 0; j < 3 * nt; j++) {
    const x = T[3 * j], y = T[3 * j + 1], z = T[3 * j + 2], key = x + ',' + y + ',' + z;
    let v = vmap.get(key);
    if (v === undefined) {
      v = X.length; vmap.set(key, v);
      const y1 = y * cr - z * sr, z1 = y * sr + z * cr;
      X.push(x * ct - z1 * st); Y.push(y1); Z.push(x * st + z1 * ct);
    }
    I[j] = v;
  }
  const nv = X.length;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let v = 0; v < nv; v++) { if (X[v] < x0) x0 = X[v]; if (X[v] > x1) x1 = X[v]; if (Y[v] < y0) y0 = Y[v]; if (Y[v] > y1) y1 = Y[v]; }
  const ext = Math.max(x1 - x0, y1 - y0); if (!(ext > 0)) return empty;
  const cell = ext / Math.max(16, opt.grid || TOP_GRID), gx = x0 - cell, gy = y0 - cell;
  const gw = Math.ceil((x1 - x0) / cell) + 2, gh = Math.ceil((y1 - y0) / cell) + 2;

  // the highest thing over each cell's centre: its height, and which triangle it is
  const D = new Float32Array(gw * gh).fill(-Infinity), K = new Int32Array(gw * gh).fill(-1);
  for (let k = 0; k < nt; k++) {
    const a = I[3 * k], b = I[3 * k + 1], c = I[3 * k + 2];
    const ax = X[a], ay = Y[a], bx = X[b], by = Y[b], cx = X[c], cy = Y[c];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-12 * ext * ext) continue;                 // edge-on: covers nothing
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - gx) / cell - 0.5)), i1 = Math.min(gw - 1, Math.ceil((Math.max(ax, bx, cx) - gx) / cell - 0.5));
    const j0 = Math.max(0, Math.floor((Math.min(ay, by, cy) - gy) / cell - 0.5)), j1 = Math.min(gh - 1, Math.ceil((Math.max(ay, by, cy) - gy) / cell - 0.5));
    const ia = 1 / area, za = Z[a], zb = Z[b], zc = Z[c];
    for (let j = j0; j <= j1; j++) {
      const py = gy + (j + 0.5) * cell;
      // (of the row, the cells between the triangle's sides, and one more each way: each is still asked below)
      let u0 = Infinity, u1 = -Infinity;
      const side = (px, py0, qx, qy) => {
        const lo = Math.min(py0, qy), hi = Math.max(py0, qy);
        if (py < lo - cell || py > hi + cell) return;
        if (hi - lo < cell) { u0 = Math.min(u0, px, qx); u1 = Math.max(u1, px, qx); return; }
        const x = px + (qx - px) * (Math.min(hi, Math.max(lo, py)) - py0) / (qy - py0); if (x < u0) u0 = x; if (x > u1) u1 = x;
      };
      side(ax, ay, bx, by); side(bx, by, cx, cy); side(cx, cy, ax, ay);
      const from = Math.max(i0, Math.floor((u0 - gx) / cell - 0.5) - 1), to = Math.min(i1, Math.ceil((u1 - gx) / cell - 0.5) + 1);
      for (let i = from; i <= to; i++) {
        const px = gx + (i + 0.5) * cell;
        const w1 = ((px - ax) * (cy - ay) - (py - ay) * (cx - ax)) * ia, w2 = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) * ia, w0 = 1 - w1 - w2;
        if (w0 < -1e-9 || w1 < -1e-9 || w2 < -1e-9) continue;
        const z = w0 * za + w1 * zb + w2 * zc, o = j * gw + i;
        if (z > D[o]) { D[o] = z; K[o] = k; }
      }
    }
  }

  // each edge once, with the corner opposite it in each triangle it belongs to
  const emap = new Map(), E = [];                                     // E: [a, b, c1, c2, count]
  for (let k = 0; k < nt; k++) {
    if (I[3 * k] === I[3 * k + 1] || I[3 * k + 1] === I[3 * k + 2] || I[3 * k] === I[3 * k + 2]) continue;   // a triangle closed to a line
    for (let s = 0; s < 3; s++) {
      const a = I[3 * k + s], b = I[3 * k + (s + 1) % 3], c = I[3 * k + (s + 2) % 3];
      const lo = Math.min(a, b), hi = Math.max(a, b), key = lo * nv + hi;
      const e = emap.get(key);
      if (e === undefined) { emap.set(key, E.length); E.push([lo, hi, c, -1, 1]); } else { const R = E[e]; if (R[4] === 1) R[3] = c; R[4]++; }
    }
  }
  // the ones to draw: an outline edge (its faces both on one side of it as seen, or it is the rim
  // of an open sheet), or a sharp fold; faces seen edge-on carry no line of their own
  const q = cell / 4, picked = new Map();
  for (const [a, b, c1, c2, count] of E) {
    const dx = X[b] - X[a], dy = Y[b] - Y[a], len = Math.hypot(dx, dy);
    if (len < 1e-6 * ext) continue;
    let kind, out = 0;                                                 // out: which side of it is clear of its own faces (+1 its left)
    if (count !== 2) { kind = 0; out = -Math.sign(dx * (Y[c1] - Y[a]) - dy * (X[c1] - X[a])); }
    else {
      const tol = 1e-7 * ext * len;
      const s1 = dx * (Y[c1] - Y[a]) - dy * (X[c1] - X[a]), s2 = dx * (Y[c2] - Y[a]) - dy * (X[c2] - X[a]);
      const v1 = Math.abs(s1) <= tol, v2 = Math.abs(s2) <= tol;
      if (v1 && v2) continue;
      if (v1 || v2 || s1 > 0 === s2 > 0) { kind = 0; out = -Math.sign(v1 ? s2 : s1); }
      else {
        const ez = Z[b] - Z[a];
        const p = [X[c1] - X[a], Y[c1] - Y[a], Z[c1] - Z[a]], g = [X[c2] - X[a], Y[c2] - Y[a], Z[c2] - Z[a]];
        const n1 = [dy * p[2] - ez * p[1], ez * p[0] - dx * p[2], dx * p[1] - dy * p[0]], n2 = [g[1] * ez - g[2] * dy, g[2] * dx - g[0] * ez, g[0] * dy - g[1] * dx];
        const m = Math.hypot(...n1) * Math.hypot(...n2); if (!(m > 0)) continue;
        if ((n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2]) / m >= creaseCos) continue;
        kind = 1;
      }
    }
    // two edges that fall on one line as seen (a block's top and bottom rims): the higher one
    let A = [Math.round((X[a] - gx) / q), Math.round((Y[a] - gy) / q)], B = [Math.round((X[b] - gx) / q), Math.round((Y[b] - gy) / q)];
    if (A[0] > B[0] || (A[0] === B[0] && A[1] > B[1])) [A, B] = [B, A];
    const key = ((A[0] * 8192 + A[1]) * 8192 + B[0]) * 8192 + B[1], zm = Z[a] + Z[b], had = picked.get(key);
    if (!had || zm > had.zm) picked.set(key, { a, b, kind: had ? Math.min(kind, had.kind) : kind, zm, out });
    else if (kind < had.kind) had.kind = kind;
  }

  // what of each is in sight: sampled along it against what is highest there (the triangle over the
  // cell, carried on as a plane to the sample itself, so a line lying in a sloping face is not hidden
  // by that face for want of a finer grid). For an outline edge the triangle is the one just off its
  // clear side: on the edge itself the cell may belong to the body's own surface curving up behind it.
  const eps = 3e-4 * ext, segs = [[], []];
  const low = (x, y, ox, oy) => {                                      // at (x, y), by the triangle over the cell of (x + ox, y + oy)
    const i = Math.floor((x + ox - gx) / cell), j = Math.floor((y + oy - gy) / cell);
    const k = i < 0 || j < 0 || i >= gw || j >= gh ? -1 : K[j * gw + i]; if (k < 0) return -Infinity;
    const a = I[3 * k], b = I[3 * k + 1], c = I[3 * k + 2], ax = X[a], ay = Y[a], ex = X[b] - ax, ey = Y[b] - ay, fx = X[c] - ax, fy = Y[c] - ay, ia = 1 / (ex * fy - ey * fx);
    const w1 = ((x - ax) * fy - (y - ay) * fx) * ia, w2 = (ex * (y - ay) - ey * (x - ax)) * ia, z = Z[a] + w1 * (Z[b] - Z[a]) + w2 * (Z[c] - Z[a]);
    return Math.max(Math.min(Z[a], Z[b], Z[c]), Math.min(Math.max(Z[a], Z[b], Z[c]), z));
  };
  for (const { a, b, kind, out } of picked.values()) {
    const dx = X[b] - X[a], dy = Y[b] - Y[a], dz = Z[b] - Z[a], len = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(len / (0.75 * cell)));
    const ox = -dy / len * out * 0.8 * cell, oy = dx / len * out * 0.8 * cell;
    let from = -1;
    for (let i = 0; i <= n; i++) {
      const u = (i + 0.5) / n, seen = i < n && Z[a] + u * dz >= low(X[a] + u * dx, Y[a] + u * dy, ox, oy) - eps;
      if (seen && from < 0) from = i;
      if (!seen && from >= 0) { segs[kind].push(X[a] + from / n * dx, Y[a] + from / n * dy, X[a] + i / n * dx, Y[a] + i / n * dy); from = -1; }
    }
  }
  // which way the face in sight over each cell points: towards the eye (light), steeply away (dark), or between
  const tone = new Int8Array(nt).fill(-1), toneOf = k => {
    if (tone[k] >= 0) return tone[k];
    const a = I[3 * k], b = I[3 * k + 1], c = I[3 * k + 2], ux = X[b] - X[a], uy = Y[b] - Y[a], uz = Z[b] - Z[a], vx = X[c] - X[a], vy = Y[c] - Y[a], vz = Z[c] - Z[a];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = Math.abs(ux * vy - uy * vx), up = nz / (Math.hypot(nx, ny, nz) || 1);
    return (tone[k] = up >= 0.8 ? 0 : up < 0.4 ? 2 : 1);
  };
  const inGrid = L => { const P = new Float32Array(L.length); for (let i = 0; i < L.length; i += 2) { P[i] = gx + L[i] * cell; P[i + 1] = gy + L[i + 1] * cell; } return P; };
  // (each cell looked up once for all three: 1, 2 and 3 for the ways a face can point, 0 for clear)
  const C = new Uint8Array(K.length); for (let o = 0; o < K.length; o++) { const k = K[o]; if (k >= 0) C[o] = 1 + (tone[k] >= 0 ? tone[k] : toneOf(k)); }
  const light = topLoops(gw, gh, C, 1).map(inGrid), dark = topLoops(gw, gh, C, 3).map(inGrid), loops = topLoops(gw, gh, C, 0).map(inGrid);
  let top = -Infinity; for (let v = 0; v < nv; v++) if (Z[v] > top) top = Z[v];
  return { loops, edges: topChain(segs[0], q), folds: topChain(segs[1], q), cell, top, grid: Math.max(16, opt.grid || TOP_GRID), light, dark };
}

/* segments (x0, y0, x1, y1, …) joined end to end into polylines wherever just two meet at a point */
export function topChain(S, q) {
  const n = S.length / 4, ends = new Map(), key = (x, y) => Math.round(x / q) * 4194304 + Math.round(y / q);
  const put = (k, e) => { const L = ends.get(k); if (L) L.push(e); else ends.set(k, [e]); };
  for (let s = 0; s < n; s++) { put(key(S[4 * s], S[4 * s + 1]), 2 * s); put(key(S[4 * s + 2], S[4 * s + 3]), 2 * s + 1); }
  const used = new Uint8Array(n), out = [];
  // from a segment's far end, on through each point where exactly one other segment carries on
  const walk = (e, P, push) => {
    for (;;) {
      const s = e >> 1, far = e & 1 ? 0 : 2, x = S[4 * s + far], y = S[4 * s + far + 1];
      push(P, x, y);
      const L = ends.get(key(x, y)); if (!L || L.length !== 2) return;
      const nx = L[0] >> 1 === s ? L[1] : L[0]; if (used[nx >> 1]) return;
      used[nx >> 1] = 1; e = nx;
    }
  };
  for (let s = 0; s < n; s++) {
    if (used[s]) continue;
    used[s] = 1;
    const fwd = [S[4 * s], S[4 * s + 1]], back = [];
    walk(2 * s, fwd, (P, x, y) => P.push(x, y));
    walk(2 * s + 1, back, (P, x, y) => P.unshift(x, y));
    out.push(Float32Array.from(back.concat(fwd.slice(2))));
  }
  return out;
}

/* the outlines of the cells of C that are of one kind (0: of any but clear), corners in cells, material on the left, straightened */
function topLoops(gw, gh, C, kind) {
  // (into a map with a clear cell all round it, w cells a row)
  const W = gw + 1, w = gw + 2, B = new Uint8Array(w * (gh + 2));
  let any = false;
  for (let j = 0, o = 0; j < gh; j++) for (let i = 0, q = (j + 1) * w + 1; i < gw; i++, o++, q++) if (kind ? C[o] === kind : C[o]) { B[q] = 1; any = true; }
  if (!any) return [];
  const next = new Map();                                              // corner → the corners its outline goes on to
  const put = (a, b) => { const L = next.get(a); if (L) L.push(b); else next.set(a, [b]); };
  for (let j = 0; j < gh; j++) for (let i = 0, q = (j + 1) * w + 1; i < gw; i++, q++) {
    // (on to the next covered cell of the row: most of a small part of a body is clear)
    if (!B[q]) { const at = B.indexOf(1, q), end = q - i + gw; if (at < 0 || at >= end) break; i += at - q; q = at; }
    if (B[q - 1] && B[q + 1] && B[q - w] && B[q + w]) continue;
    const c00 = j * W + i, c10 = c00 + 1, c01 = c00 + W, c11 = c01 + 1;
    if (!B[q - w]) put(c00, c10);
    if (!B[q + 1]) put(c10, c11);
    if (!B[q + w]) put(c11, c01);
    if (!B[q - 1]) put(c01, c00);
  }
  const loops = [];
  for (const [start, L] of next) {
    while (L.length) {
      const P = []; let at = start, to = L.pop();
      for (;;) {
        P.push(at % W, Math.floor(at / W));
        at = to; if (at === start) break;
        const M = next.get(at); if (!M || !M.length) break;
        to = M.pop();
      }
      let area = 0; const m = P.length / 2;
      for (let i = 0; i < m; i++) { const k = (i + 1) % m; area += P[2 * i] * P[2 * k + 1] - P[2 * k] * P[2 * i + 1]; }
      if (Math.abs(area) / 2 < 6) continue;                            // a speck
      loops.push(topStraighten(P, 0.75));
    }
  }
  return loops;
}
/* a closed staircase with the steps taken out (Douglas and Peucker, to tol cells) */
function topStraighten(P, tol) {
  const m = P.length / 2; if (m < 5) return P;
  let far = 0, fd = -1;
  for (let i = 1; i < m; i++) { const d = (P[2 * i] - P[0]) ** 2 + (P[2 * i + 1] - P[1]) ** 2; if (d > fd) { fd = d; far = i; } }
  const keep = new Uint8Array(m + 1); keep[0] = keep[far] = keep[m] = 1;
  const at = i => [P[2 * (i % m)], P[2 * (i % m) + 1]], stack = [[0, far], [far, m]];
  while (stack.length) {
    const [a, b] = stack.pop(); if (b - a < 2) continue;
    const [ax, ay] = at(a), [bx, by] = at(b), dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    let worst = -1, wd = tol;
    for (let i = a + 1; i < b; i++) { const [x, y] = at(i), d = Math.abs((x - ax) * dy - (y - ay) * dx) / len; if (d > wd) { wd = d; worst = i; } }
    if (worst >= 0) { keep[worst] = 1; stack.push([a, worst], [worst, b]); }
  }
  const out = [];
  for (let i = 0; i < m; i++) if (keep[i]) out.push(P[2 * i], P[2 * i + 1]);
  return out;
}

/* a body on the bench as seen from above, in its own frame before its facing and at its file's
   size (the bench scales it): worked out once for a shape and the way it is tipped and rolled.
   Kept by the body, its shape and its pose together, the latest TOP_KEEP of them: a sweep that tips a mirror turns
   its mount's plate through the same poses every cycle, and with one view kept a body each was worked out again at
   every frame (most of a frame's time on a bench of mounts). */
export const topViewCache = new Map();
const TOP_KEEP = 1500;
function topKept(name, key, make) {
  const k = name + '\n' + key, got = topViewCache.get(k);
  if (got) { topViewCache.delete(k); topViewCache.set(k, got); return got; }
  const view = make();
  topViewCache.set(k, view);
  if (topViewCache.size > TOP_KEEP) topViewCache.delete(topViewCache.keys().next().value);
  return view;
}
/* any body's triangles seen from above, kept under a name (a part's id) with the triangles, the tip and the roll: an
   optic's own body (core/part-solids.js), built again each time it is drawn */
export function trisTopView(name, T, tip, roll, grid) {
  const B = new Uint32Array(T.buffer, T.byteOffset, T.length); let h1 = 0x811c9dc5, h2 = 0x1b873593;
  for (let i = 0; i < B.length; i++) { h1 = Math.imul(h1 ^ B[i], 0x01000193); h2 = Math.imul(h2 + B[i], 0x5bd1e995) ^ (h2 >>> 13); }
  const key = T.length + ':' + (h1 >>> 0) + ':' + (h2 >>> 0) + '|' + (tip || 0) + '|' + (roll || 0) + '|' + (grid || 0);
  return topKept(name, key, () => topView(T, tip || 0, roll || 0, grid ? { grid } : null));
}
/* how high a body's highest point stands over the bench (mm): bodies are drawn lowest first, so one lying over
   another covers the lines of the one beneath */
export function bodyTop(el, z) {
  const M = meshOf(el); if (!M || !M.n) return z;
  // (from its corners alone: a bench just opened is put in order before any of its bodies is drawn)
  const key = viewKey(el);
  let top = topKeptAt.get(key);
  if (top === undefined) {
    const T = M.T, t = (el.tip || 0) * Math.PI / 180, r = (el.roll || 0) * Math.PI / 180, ct = Math.cos(t), st = Math.sin(t), cr = Math.cos(r), sr = Math.sin(r);
    top = -Infinity;
    for (let j = 0; j < T.length; j += 3) top = Math.max(top, T[j] * st + (T[j + 1] * sr + T[j + 2] * cr) * ct);
    topKeptAt.set(key, top);
    if (topKeptAt.size > TOP_KEEP) topKeptAt.delete(topKeptAt.keys().next().value);
  }
  return z + top * (el.scale || 1);
}
const topKeptAt = new Map(), viewKey = el => meshMark(el.mesh) + '|' + (el.tip || 0) + '|' + (el.roll || 0);
/* whether a body's view is there to be drawn, or has still to be worked out */
export const topViewMade = el => topViewCache.has('mesh\n' + viewKey(el));
/* the same worked out elsewhere (a worker, ui/parts/stl.js): what it is worked out from, and its answer kept under the key */
export const topViewAsk = el => { const M = meshOf(el); return M && M.n ? { key: viewKey(el), T: M.T, tip: el.tip || 0, roll: el.roll || 0 } : null; };
export const topViewKeep = (key, view) => { topKept('mesh', key, () => view); };
/* (an imported body's by its mesh, not the part: a copy of it is drawn with the view its original has) */
export function meshTopView(el) {
  const M = meshOf(el); if (!M || !M.n) return null;
  return topKept('mesh', viewKey(el), () => topView(M.T, el.tip || 0, el.roll || 0));
}
