import { bxWallOpen } from './boxes.js';
import { STL_KEEP } from '../../../shared/core/limits.js';
import { ffList } from './freeform.js';
import { CRYSTALS, bireMat } from './crystals.js';
import { deg, num } from './maths.js';
import { faceSurf, lensSurfaces, makeSurf, polySurfaces } from './geometry.js';
import { maskFns, stopMargin, stopReach } from './mask.js';
import { grinSlab } from './grin.js';
import { grH } from './gradient.js';
import { isHoused, rotatorOD } from './rotator-housing.js';
import { zOf } from '../engines/trace.js';
import { ELEC } from '../engines/elec.js';

/* ---------- STL objects ----------
   A mesh brought in from a .stl file (a mount, a housing, a baffle, anything from CAD): an
   opaque object, a beam block of any shape. Its triangles are kept with the bench, centred on
   their bounding box, in the file's own units (scale: mm per unit); a ray is met against them
   exactly, in the object's own frame (its facing, tip and roll, as any part), through a
   bounding-volume tree, and stops where it lands. */
const STL_MAX_TRIS = 200000;
export const STL_UNITS = { mm: 1, cm: 10, m: 1000, in: 25.4 };
/* the triangles of a .stl file, binary or text, as one Float32Array of 9 numbers each */
export function parseSTL(src) {
  let bytes = null, text = null;
  if (typeof src === 'string') text = src;
  else { bytes = src instanceof Uint8Array ? src : new Uint8Array(src); }
  if (bytes) {
    const n = bytes.length >= 84 ? new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(80, true) : -1;
    const head = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 1024)));
    // a binary file is exactly as long as its count says; a text one starts "solid" and has facets
    if (!(n >= 0 && bytes.length === 84 + 50 * n) && /^\s*solid/.test(head) && /facet/.test(new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 65536))))) text = new TextDecoder().decode(bytes);
    else {
      if (!(n > 0 && bytes.length >= 84 + 50 * n)) throw new Error('This is not an STL file: its triangle count does not match its length.');
      if (n > STL_MAX_TRIS) throw new Error('The STL file has ' + n + ' triangles; up to ' + STL_MAX_TRIS + ' can be brought in. Export it more coarsely.');
      const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), T = new Float32Array(9 * n);
      for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) T[9 * i + k] = dv.getFloat32(84 + 50 * i + 12 + 4 * k, true);
      return T;
    }
  }
  const out = [], re = /vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/g;
  let m;
  while ((m = re.exec(text))) { out.push(+m[1], +m[2], +m[3]); if (out.length > 9 * STL_MAX_TRIS) throw new Error('The STL file has more than ' + STL_MAX_TRIS + ' triangles. Export it more coarsely.'); }
  if (!out.length || out.length % 9) throw new Error('No triangles found in the STL file.');
  return new Float32Array(out);
}
const b64OfBytes = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const bytesOfB64 = b => { const s = atob(b), u8 = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i); return u8; };
/* The mesh as kept with the bench: centred on its bounding box, its size, in file units. Kept
   compact, so a bench with a CAD part in it still fits the cloud's 10 MB and a part My parts'
   256 KB: corners shared by triangles are kept once (welded), each coordinate a 16-bit step
   across the object's size (a 65535th of it: 1.5 µm on a 100 mm part), and the triangles as
   indices into them ('q16'). A mesh of more than `budget` triangles is simplified first, by
   merging the corners in each cell of a grid made coarser until it fits; an STL object only
   stops light, so its outline is what matters, and the grid is as fine as the budget allows. */
export function meshEncode(T, file, budget) {
  budget = budget || STL_KEEP;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < T.length; i++) { const k = i % 3; if (!isFinite(T[i])) throw new Error('The STL file has a vertex that is not a number.'); if (T[i] < lo[k]) lo[k] = T[i]; if (T[i] > hi[k]) hi[k] = T[i]; }
  const size = hi.map((v, k) => +(v - lo[k]).toPrecision(9)), S = size.map(v => v > 0 ? v : 1e-9), n0 = T.length / 9;
  const Q = new Uint16Array(T.length);
  for (let i = 0; i < T.length; i++) { const k = i % 3; Q[i] = Math.round((T[i] - lo[k]) / S[k] * 65535); }
  // weld, on a grid of g cells a side (65536: every distinct step), dropping triangles that collapse
  const weld = g => {
    const sh = 65536 / g, map = new Map(), sum = [], tris = [], seen = new Set();
    const vid = o => {
      const a = Math.floor(Q[o] / sh), b = Math.floor(Q[o + 1] / sh), c = Math.floor(Q[o + 2] / sh), key = (a * g + b) * g + c;
      let v = map.get(key);
      if (v === undefined) { v = sum.length / 4; map.set(key, v); sum.push(0, 0, 0, 0); }
      sum[4 * v] += Q[o]; sum[4 * v + 1] += Q[o + 1]; sum[4 * v + 2] += Q[o + 2]; sum[4 * v + 3]++;
      return v;
    };
    for (let t = 0; t < n0; t++) {
      const A = vid(9 * t), B = vid(9 * t + 3), C = vid(9 * t + 6);
      if (A === B || B === C || A === C) continue;
      const k = [A, B, C].sort((x, y) => x - y).join(',');
      if (seen.has(k)) continue;
      seen.add(k); tris.push(A, B, C);
    }
    const nv = sum.length / 4, V = new Uint16Array(3 * nv);
    for (let v = 0; v < nv; v++) for (let k = 0; k < 3; k++) V[3 * v + k] = Math.round(sum[4 * v + k] / sum[4 * v + 3]);
    return { V, I: tris, nv, n: tris.length / 3 };
  };
  let g = 65536, W = weld(g);
  // the triangles left go roughly as the square of the cells a side: aim for the budget, then close in
  if (W.n > budget) { const ext = Math.max(...S), mean = Math.sqrt(2 * (S[0] * S[1] + S[1] * S[2] + S[0] * S[2]) / Math.max(1, W.n)); g = Math.max(8, Math.min(4096, Math.floor(ext / mean * Math.sqrt(budget / W.n) * 1.4))); W = weld(g); }
  while (W.n > budget && g > 8) { g = Math.max(8, Math.floor(g * Math.min(0.9, Math.sqrt(budget / W.n)))); W = weld(g); }
  const ib = W.nv <= 65536 ? 2 : 4, vb = 6 * W.nv, off = vb + (vb % 4 ? 4 - vb % 4 : 0);
  const buf = new ArrayBuffer(off + ib * W.I.length);
  new Uint16Array(buf, 0, 3 * W.nv).set(W.V);
  (ib === 2 ? new Uint16Array(buf, off, W.I.length) : new Uint32Array(buf, off, W.I.length)).set(W.I);
  return Object.assign({ enc: 'q16', data: b64OfBytes(new Uint8Array(buf)), n: W.n, nv: W.nv, size, file: file || '' },
    W.n < n0 && g < 65536 ? { orig: n0, cell: +(Math.max(...S) / g).toPrecision(3) } : {});
}
/* a mesh as read from a file: the compact form kept as it is; one saved before it (plain
   float32 triangles) made compact as it comes in, so the bench is small when saved again */
export function stlMeshNorm(M) {
  const base = { data: M.data, n: Math.max(0, num(M.n, 0) | 0), size: Array.isArray(M.size) && M.size.length === 3 ? M.size.map(v => Math.max(0, num(v, 0))) : null, file: String(M.file || '').slice(0, 160) };
  if (M.enc === 'q16') return Object.assign(base, { enc: 'q16', nv: Math.max(0, num(M.nv, 0) | 0) },
    M.orig > 0 ? { orig: Math.max(0, num(M.orig, 0) | 0), cell: Math.max(0, num(M.cell, 0)) } : {});
  try { const T = meshTris(base); if (T.length >= 9) return meshEncode(T, base.file); } catch (err) { /* kept as it was */ }
  return base;
}
/* A mesh's mark: a short text that stands for its triangles wherever only "the same mesh or another" is asked (the key a
   trace is kept under, an undo step), so a housing's megabyte of text is not copied each time. Worked out once for a mesh
   as it stands: its length and two hashes of all of it. */
const MESH_MARKS = new WeakMap();
export function meshMark(M) {
  if (!M || typeof M.data !== 'string') return '';
  // (a mesh's vertices are kept as fractions of its size: the same text at another size is another shape)
  const size = ':' + (M.size ? M.size.join(',') : '');
  const c = MESH_MARKS.get(M);
  if (c && c.data === M.data && c.size === size) return c.mark;
  const d = M.data; let h1 = 0x811c9dc5, h2 = 0x1b873593;
  for (let i = 0; i < d.length; i++) { const ch = d.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 0x01000193); h2 = Math.imul(h2 + ch, 0x5bd1e995) ^ (h2 >>> 13); }
  const mark = 'mesh:' + d.length + ':' + (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36) + ':' + (M.enc || '') + ':' + (M.n || 0) + size;
  MESH_MARKS.set(M, { data: d, size, mark });
  return mark;
}
/* the triangles of a mesh as kept, 9 numbers each, centred */
export function meshTris(M) {
  const u8 = bytesOfB64(M.data);
  if (M.enc !== 'q16') return new Float32Array(u8.buffer, 0, Math.floor(u8.length / 4));
  const nv = M.nv | 0, n = M.n | 0, vb = 6 * nv, off = vb + (vb % 4 ? 4 - vb % 4 : 0), ib = nv <= 65536 ? 2 : 4;
  if (u8.length < off + ib * 3 * n) return new Float32Array(0);
  const V = new Uint16Array(u8.buffer, 0, 3 * nv), I = ib === 2 ? new Uint16Array(u8.buffer, off, 3 * n) : new Uint32Array(u8.buffer, off, 3 * n);
  const S = (M.size || [0, 0, 0]).map(v => v > 0 ? v : 1e-9), T = new Float32Array(9 * n);
  for (let j = 0; j < 3 * n; j++) { const v = I[j]; if (v >= nv) return new Float32Array(0); for (let k = 0; k < 3; k++) T[3 * j + k] = V[3 * v + k] / 65535 * S[k] - S[k] / 2; }
  return T;
}
/* its triangles and their bounding-volume tree, worked out once a mesh: a copy of a part has the original's */
export const meshCache = new Map();
export function meshOf(el) {
  const M = el.mesh; if (!M || !M.data) return null;
  const size = M.size ? M.size.join(',') : '', hit = meshCache.get(el.id); if (hit && hit.data === M.data && hit.size === size) return hit;
  for (const o of meshCache.values()) if (o.size === size && o.data === M.data) { meshCache.set(el.id, o); return o; }
  const T = meshTris(M), n = Math.floor(T.length / 9);
  // the tree: nodes [lo xyz, hi xyz, first, count (leaf) or -1, left, right], triangles sorted into place
  const idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i;
  const cen = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) cen[3 * i + k] = (T[9 * i + k] + T[9 * i + 3 + k] + T[9 * i + 6 + k]) / 3;
  const nodes = [];
  const build = (a, b) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let j = a; j < b; j++) { const t = idx[j]; for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) { const x = T[9 * t + 3 * v + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; } }
    const me = nodes.length; nodes.push({ lo, hi, a, b, l: -1, r: -1 });
    if (b - a <= 6) return me;
    const ax = [0, 1, 2].reduce((p, k) => hi[k] - lo[k] > hi[p] - lo[p] ? k : p, 0);
    const part = Array.from(idx.subarray(a, b)).sort((u, v) => cen[3 * u + ax] - cen[3 * v + ax]);
    idx.set(part, a);
    const mid = (a + b) >> 1;
    nodes[me].l = build(a, mid); nodes[me].r = build(mid, b);
    return me;
  };
  if (n) build(0, n);
  const out = { data: M.data, size, T, n, idx, nodes };
  meshCache.set(el.id, out);
  return out;
}
/* What an opaque object takes of a beam: its triangles carried along the beam's way (the unit d, in 3D) onto the upright
   plane through P (x, y, height) square to the beam's way in the bench plane, where u runs across the beam (to the left
   of its way) and v is the height above P. Laid on a grid of n by n over ±L: at each point, how far along d from that
   plane the light there first meets the object, past from (a beam that sets out beside the object, or inside it, meets
   only what is ahead of it), or Infinity where it meets none. Null when none of the grid does. */
export function meshDepth(el, P, d, L, n, from = -Infinity) {
  const M = meshOf(el); if (!M || !M.n) return null;
  const h = Math.hypot(d[0], d[1]); if (h < 1e-6) return null;
  const a = el.angle * deg, ca = Math.cos(a), sa = Math.sin(a), t = (el.tip || 0) * deg, ct = Math.cos(t), st = Math.sin(t), r = (el.roll || 0) * deg, cr = Math.cos(r), sr = Math.sin(r);
  const sc = el.scale || 1, z0 = zOf(el) - P[2], nx = d[0] / h, ny = d[1] / h, ax = -ny, ay = nx, dn = d[0] * nx + d[1] * ny;
  // each corner of the object (its own frame) to where it falls on the plane, in pixels, and how far along: rolled,
  // tipped, then turned onto the bench (meshRay's frame, the other way), then along d to the plane
  const px = 2 * L / n, Z = new Float32Array(n * n).fill(Infinity), T = M.T, nv = 3 * M.n, G = new Float64Array(3 * nv);
  for (let q = 0; q < nv; q++) {
    let x = T[3 * q] * sc, y = T[3 * q + 1] * sc, z = T[3 * q + 2] * sc;
    const y1 = y * cr - z * sr, z1 = y * sr + z * cr, x2 = x * ct - z1 * st, z2 = x * st + z1 * ct + z0;
    const X = el.x + x2 * ca - y1 * sa - P[0], Y = el.y + x2 * sa + y1 * ca - P[1], s = (X * nx + Y * ny) / dn;
    G[3 * q] = ((X - d[0] * s) * ax + (Y - d[1] * s) * ay + L) / px - 0.5;
    G[3 * q + 1] = (z2 - d[2] * s + L) / px - 0.5;
    G[3 * q + 2] = s;
  }
  let any = false;
  for (let j = 0; j < M.n; j++) {
    // the pixels whose centres the triangle covers (edges taken either way round; a triangle seen edge-on covers none,
    // and its neighbours cover what it would)
    const o = 9 * j, ax0 = G[o], ay0 = G[o + 1], as = G[o + 2], bx = G[o + 3], by = G[o + 4], bs = G[o + 5], cx = G[o + 6], cy = G[o + 7], cs = G[o + 8];
    if (as <= from && bs <= from && cs <= from) continue;
    const i0 = Math.max(0, Math.ceil(Math.min(ax0, bx, cx))), i1 = Math.min(n - 1, Math.floor(Math.max(ax0, bx, cx)));
    const k0 = Math.max(0, Math.ceil(Math.min(ay0, by, cy))), k1 = Math.min(n - 1, Math.floor(Math.max(ay0, by, cy)));
    if (i0 > i1 || k0 > k1) continue;
    const ar = (bx - ax0) * (cy - ay0) - (by - ay0) * (cx - ax0);
    if (Math.abs(ar) < 1e-12) continue;
    const sg = ar > 0 ? 1 : -1, aa = Math.abs(ar), sLo = Math.min(as, bs, cs), sHi = Math.max(as, bs, cs);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const wc = sg * ((bx - ax0) * (k - ay0) - (by - ay0) * (i - ax0)); if (wc < 0) continue;
      const wa = sg * ((cx - bx) * (k - by) - (cy - by) * (i - bx)); if (wa < 0) continue;
      const wb = sg * ((ax0 - cx) * (k - cy) - (ay0 - cy) * (i - cx)); if (wb < 0) continue;
      const s = Math.min(sHi, Math.max(sLo, (wa * as + wb * bs + wc * cs) / aa));
      if (s > from && s < Z[k * n + i]) { Z[k * n + i] = s; any = true; }
    }
  }
  return any ? { Z, n, px, L } : null;
}
/* Whether any of the object comes within rho of a beam's axis, as meshDepth lays it on the plane through P: asked of the
   tree of boxes, which holds a mount well clear of the light without a map of it. */
export function meshNear(el, P, d, rho) {
  const M = meshOf(el); if (!M || !M.n) return false;
  const h = Math.hypot(d[0], d[1]); if (h < 1e-6) return false;
  const a = el.angle * deg, ca = Math.cos(a), sa = Math.sin(a), t = (el.tip || 0) * deg, ct = Math.cos(t), st = Math.sin(t), r = (el.roll || 0) * deg, cr = Math.cos(r), sr = Math.sin(r);
  const sc = el.scale || 1, z0 = zOf(el) - P[2], nx = d[0] / h, ny = d[1] / h, dn = d[0] * nx + d[1] * ny;
  // where a point of the object falls (meshDepth's u and v): straight in its place, so a number and three slopes each
  const at = (x0, y0, z) => {
    const x = x0 * sc, y = y0 * sc, w = z * sc, y1 = y * cr - w * sr, z1 = y * sr + w * cr, x2 = x * ct - z1 * st, z2 = x * st + z1 * ct + z0;
    const X = el.x + x2 * ca - y1 * sa - P[0], Y = el.y + x2 * sa + y1 * ca - P[1], s = (X * nx + Y * ny) / dn;
    return [-(X - d[0] * s) * ny + (Y - d[1] * s) * nx, z2 - d[2] * s];
  };
  const [u0, v0] = at(0, 0, 0), A = [at(1, 0, 0), at(0, 1, 0), at(0, 0, 1)], U = A.map(q => q[0] - u0), V = A.map(q => q[1] - v0), r2 = rho * rho, T = M.T;
  const u = o => u0 + U[0] * T[o] + U[1] * T[o + 1] + U[2] * T[o + 2], v = o => v0 + V[0] * T[o] + V[1] * T[o + 1] + V[2] * T[o + 2];
  // how near the axis the side from (ax, ay) to (bx, by) comes, squared
  const side = (ax, ay, bx, by) => { const ex = bx - ax, ey = by - ay, l = ex * ex + ey * ey, k = l > 0 ? Math.min(1, Math.max(0, -(ax * ex + ay * ey) / l)) : 0; return (ax + k * ex) ** 2 + (ay + k * ey) ** 2; };
  const stack = [0];
  while (stack.length) {
    const N = M.nodes[stack.pop()];
    let cu = u0, cv = v0, hu = 0, hv = 0;
    for (let k = 0; k < 3; k++) { const c = (N.lo[k] + N.hi[k]) / 2, e = (N.hi[k] - N.lo[k]) / 2; cu += U[k] * c; cv += V[k] * c; hu += Math.abs(U[k]) * e; hv += Math.abs(V[k]) * e; }
    if (Math.max(0, Math.abs(cu) - hu) ** 2 + Math.max(0, Math.abs(cv) - hv) ** 2 > r2) continue;
    if (N.l >= 0) { stack.push(N.l, N.r); continue; }
    for (let j = N.a; j < N.b; j++) {
      const o = 9 * M.idx[j], ax = u(o), ay = v(o), bx = u(o + 3), by = v(o + 3), cx = u(o + 6), cy = v(o + 6);
      if (side(ax, ay, bx, by) <= r2 || side(bx, by, cx, cy) <= r2 || side(cx, cy, ax, ay) <= r2) return true;
      const p = ax * by - ay * bx, q = bx * cy - by * cx, w = cx * ay - cy * ax;
      if ((p > 0 && q > 0 && w > 0) || (p < 0 && q < 0 && w < 0)) return true;      // (the axis goes through it)
    }
  }
  return false;
}
/* The same asked of a line of light again: a bench's mounts stand still while its light is traced at every level of a drive,
   and a cavity's light goes the same way at every pass. Kept for each object where it stands, for each line, are the widest
   beam found clear of it and the narrowest found not: whatever is clear of the one is clear of any narrower. */
const clearKept = new Map(), CLEAR_LINES = 512;
export function meshClears(el, P, d, rho) {
  const M = meshOf(el), z = zOf(el), an = el.angle, tip = el.tip || 0, roll = el.roll || 0, sc = el.scale || 1;
  let K = clearKept.get(el.id);
  if (!K || K.M !== M || K.x !== el.x || K.y !== el.y || K.z !== z || K.an !== an || K.tip !== tip || K.roll !== roll || K.sc !== sc) {
    if (clearKept.size > 400) clearKept.clear();
    clearKept.set(el.id, K = { M, x: el.x, y: el.y, z, an, tip, roll, sc, lines: new Map() });
  }
  // (found by a number made of the six, and only those very six taken for the same)
  const h = P[0] * 1.37 + P[1] * 2.71 + P[2] * 3.19 + d[0] * 641.3 + d[1] * 977.7 + d[2] * 1361.9;
  let L = K.lines.get(h);
  if (!L || L.a !== P[0] || L.b !== P[1] || L.c !== P[2] || L.d !== d[0] || L.e !== d[1] || L.f !== d[2]) {
    if (K.lines.size >= CLEAR_LINES) K.lines.clear();
    K.lines.set(h, L = { a: P[0], b: P[1], c: P[2], d: d[0], e: d[1], f: d[2], clear: -1, near: Infinity });
  }
  if (rho <= L.clear) return true;
  if (rho >= L.near) return false;
  if (meshNear(el, P, d, rho)) { L.near = rho; return false; }
  L.clear = rho; return true;
}
// the light of a Gaussian beam further out than this many of its radii is under a million-millionth: exp(-2 x^2) = 1e-12, and a little over
export const CLEAR_OF = 3.8;
/* The planes a solid cuts a beam at. Light meets it at the depth its surface has there, so the beam, which is one ray and a
   width, is cut in a few planes, from the first point of the solid in it to the last, at each of all the light the solid
   has met by then: a face square to the beam is one plane, a slope or a ball several. They stand where equal shares of the
   light it takes have been met, at most SOLID_CUTS of them, and never closer than light needs to spread by a fiftieth of
   the beam's width (sqrt(lam s) = w / 50), below which one plane does for both. w: the beam's radius a depth along.
   { ends: the planes' depths from P, last: that of all of it, on: how far past that what stands deeper is told with it, before(s): the deepest of the light met short of depth s, of
   at least a ten-thousandth of the beam since since(null: none) }. Null when the solid takes none of the beam */
export const SOLID_CUTS = 8;
const cutsKept = new Map();
export function meshCuts(el, P, d, L, w, lam, from) {
  const M = meshOf(el); if (!M) return null;
  const R = Math.hypot(...meshSize(el)) / 2;
  // (clear of the light: none of it, below, said without a map. Within R the beam is nowhere wider than at an end)
  if (meshClears(el, P, d, CLEAR_OF * Math.max(w(-R), w(0), w(R)))) return null;
  const key = [placeKey(el, M), ...P, ...d, L, w(-R), w(0), w(R), lam, from].map(v => typeof v === 'number' ? +v.toPrecision(9) : v).join();
  if (cutsKept.has(key)) return cutsKept.get(key);
  const D = meshDepth(el, P, d, L, 256, from);
  let out = null;
  if (D) {
    const { Z, n, px } = D, H = [];
    let W = 0;
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
      const s = Z[k * n + i]; if (s === Infinity) continue;
      const x = (i + 0.5) * px - L, y = (k + 0.5) * px - L, ws = w(s), g = Math.exp(-2 * (x * x + y * y) / (ws * ws)) * px * px / (Math.PI / 2 * ws * ws);
      if (g > 1e-15) { H.push([s, g]); W += g; }
    }
    // (a mount well clear of the beam stands in the far tail of its Gaussian: under a million-millionth of the light, none)
    if (W < 1e-12) H.length = 0;
    H.sort((a, b) => a[0] - b[0]);
    // (what lies deeper than all but a millionth of the beam is met with the last of it)
    let run = 0, m = H.length;
    while (m > 1 && (run += H[m - 1][1]) < Math.min(1e-6, 1e-3 * W)) m--;
    if (m) {
      // (but not where the beam is wider at that plane than where the rest stands, as an arm over a focus: it would take there
      // light that goes clear of it)
      const wl = w(H[m - 1][0]), one = Math.max(1e-6, wl * wl / (2500 * lam)); let deep = 0;
      for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) if (Z[k * n + i] !== Infinity && Z[k * n + i] > H[m - 1][0] + one) { const x = (i + 0.5) * px - L, y = (k + 0.5) * px - L; deep += Math.exp(-2 * (x * x + y * y) / (wl * wl)); }
      const on = deep * px * px / (Math.PI / 2 * wl * wl) < 1e-5 ? 1e9 : one;
      const last = H[m - 1][0], ends = [], ws = w((H[0][0] + last) / 2), apart = Math.max(1e-6, ws * ws / (2500 * lam)), K = Math.min(SOLID_CUTS, Math.max(1, Math.ceil((last - H[0][0]) / apart)));
      const cum = new Float64Array(m); let c = 0;
      for (let i = 0; i < m; i++) cum[i] = c += H[i][1];
      for (let q = 1, i = 0; q <= K; q++) { while (i < m - 1 && cum[i] < q / K * c - 1e-12) i++; ends.push(q === K ? last : H[i][0]); }
      for (let i = ends.length - 2; i >= 0; i--) if (ends[i + 1] - ends[i] < apart) ends.splice(i, 1);
      const upTo = s => { let a = 0, b = m; while (a < b) { const q = (a + b) >> 1; if (H[q][0] < s) a = q + 1; else b = q; } return a; };
      out = { ends, last, on, before: (s, since) => { const i = upTo(s), j = upTo(since + 1e-9); return i > j && cum[i - 1] - (j ? cum[j - 1] : 0) > 1e-4 ? H[i - 1][0] : null; } };
    }
  }
  if (cutsKept.size > 256) cutsKept.delete(cutsKept.keys().next().value);
  cutsKept.set(key, out);
  return out;
}
// an object as it stands, for what is kept of it (its shape and place, not its id: two alike in one place are one)
const placeKey = (el, M) => [meshMark(el.mesh), M.size, el.x, el.y, zOf(el), el.angle, el.tip, el.roll, el.scale].map(v => typeof v === 'number' ? +v.toPrecision(9) : v).join();
// a square grid of n by n over ±L read between its pixels' centres (a distance is near enough straight between them)
const gridBetween = (G, n, p, L, u, v) => {
  const fi = Math.min(n - 1, Math.max(0, (u + L) / p - 0.5)), fk = Math.min(n - 1, Math.max(0, (v + L) / p - 0.5));
  const i = Math.min(n - 2, Math.floor(fi)), k = Math.min(n - 2, Math.floor(fk)), x = fi - i, y = fk - k;
  return (G[k * n + i] * (1 - x) + G[k * n + i + 1] * x) * (1 - y) + (G[(k + 1) * n + i] * (1 - x) + G[(k + 1) * n + i + 1] * x) * y;
};
/* a shadow's margin from the grid it is kept as ({ m, N, L }: how it is sent with a trace, surfsNoted) */
export const shadowOn = G => { const { m, N, L } = G, pc = 2 * L / N, margin = (u, v) => gridBetween(m, N, pc, L, u, v); margin.grid = G; return margin; };
/* An opaque object's shadow on a beam at the plane through P: what it has met of the light by then (meshDepth, past from),
   kept as the signed distance to the shadow's edge (positive in the light, in mm), as a stop's edge is told to the beam and
   the field: (u, v) => margin, on a grid N by N over ±L. Null when the shadow misses the square. */
const shadowKept = new Map();
export function meshShadow(el, P, d, L, from, upTo = Infinity, N = 256) {
  const M = meshOf(el); if (!M || !M.n) return null;
  const key = [placeKey(el, M), ...P, ...d, L, N, from, upTo].map(v => typeof v === 'number' ? +v.toPrecision(9) : v).join(',');
  if (shadowKept.has(key)) return shadowKept.get(key);
  // (laid on a grid twice as fine as the one kept, so the edge's place is good to a quarter of a kept pixel)
  const NF = 2 * N, px = 2 * L / NF, D = meshDepth(el, P, d, L, NF, from), dark = new Uint8Array(NF * NF);
  let any = false;
  if (D) for (let o = 0; o < NF * NF; o++) if (D.Z[o] <= upTo) { dark[o] = 1; any = true; }
  if (!any) { shadowKept.set(key, null); return null; }
  // the squared distance (in pixels) from each pixel to the nearest of the other kind (Felzenszwalb and Huttenlocher's exact
  // transform): along each row by going over it both ways, kept turned on its side so that the columns are then read straight
  // through, each the lowest of the parabolas standing on its pixels
  const edt = want => {
    const INF = 1e20, d = new Float64Array(NF * NF), f = new Float64Array(NF * NF), v = new Int32Array(NF), z = new Float64Array(NF + 1);
    for (let k = 0; k < NF; k++) {
      const o = k * NF;
      let far = INF;
      for (let q = 0; q < NF; q++) { far = dark[o + q] === want ? 0 : far + 1; d[q * NF + k] = far; }
      far = INF;
      for (let q = NF - 1; q >= 0; q--) { far = dark[o + q] === want ? 0 : far + 1; const at = q * NF + k; if (far < d[at]) d[at] = far; }
    }
    for (let i = 0; i < NF; i++) {
      const o = i * NF;
      let k = -1, some = false;
      for (let q = 0; q < NF; q++) {
        const e = d[o + q]; if (e >= INF) continue;
        const h = d[o + q] = e * e; if (h) some = true;
        if (k < 0) { k = 0; v[0] = q; z[0] = -INF; z[1] = INF; continue; }
        const top = h + q * q;
        let r = v[k], s = (top - (d[o + r] + r * r)) / (2 * (q - r));
        while (s <= z[k]) { k--; r = v[k]; s = (top - (d[o + r] + r * r)) / (2 * (q - r)); }
        k++; v[k] = q; z[k] = s; z[k + 1] = INF;
      }
      if (k < 0) { for (let q = 0; q < NF; q++) f[q * NF + i] = INF; continue; }
      if (!some && k === NF - 1) continue;                 // (all of the kind wanted: none of them any way off)
      k = 0;
      for (let q = 0; q < NF; q++) { while (z[k + 1] < q) k++; const r = v[k]; f[q * NF + i] = (q - r) * (q - r) + d[o + r]; }
    }
    return f;
  };
  const toDark = edt(1), toLight = edt(0), mf = new Float64Array(NF * NF);
  // (half a pixel back: the edge lies between a pixel and its neighbour of the other kind)
  for (let o = 0; o < NF * NF; o++) mf[o] = dark[o] ? -(Math.sqrt(toLight[o]) - 0.5) * px : (Math.sqrt(toDark[o]) - 0.5) * px;
  // kept on the coarser grid, read the same way
  const pc = 2 * L / N, m = new Float32Array(N * N);
  for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) m[k * N + i] = gridBetween(mf, NF, px, L, (i + 0.5) * pc - L, (k + 0.5) * pc - L);
  const margin = shadowOn({ m, N, L });
  if (shadowKept.size > 256) shadowKept.delete(shadowKept.keys().next().value);
  shadowKept.set(key, margin);
  return margin;
}
/* where a ray (from o, along the unit d, in the bench: x, y, height) first meets the object, or
   null: taken into its own frame, as the 3D view draws it (yaw, then tip, then roll) */
export function meshRay(el, o, d, tmin, info) {
  const M = meshOf(el); if (!M || !M.n) return null;
  const a = el.angle * deg, ca = Math.cos(a), sa = Math.sin(a), t = (el.tip || 0) * deg, ct = Math.cos(t), st = Math.sin(t), r = (el.roll || 0) * deg, cr = Math.cos(r), sr = Math.sin(r);
  const sc = el.scale || 1;
  const into = (x, y, z) => {
    let u = x * ca + y * sa, v = -x * sa + y * ca;                  // un-yawed
    [u, z] = [u * ct + z * st, -u * st + z * ct];                   // un-tipped
    [v, z] = [v * cr + z * sr, -v * sr + z * cr];                   // un-rolled
    return [u / sc, v / sc, z / sc];
  };
  const O = into(o[0] - el.x, o[1] - el.y, o[2] - zOf(el)), D = into(d[0], d[1], d[2]);
  const inv = D.map(v => 1 / (v || 1e-30)), T = M.T, nodes = M.nodes;
  let best = Infinity;
  const stack = [0];
  while (stack.length) {
    const N = nodes[stack.pop()];
    // the slab test against the node's box
    let t0 = tmin / sc, t1 = best;
    for (let k = 0; k < 3; k++) { let ta = (N.lo[k] - O[k]) * inv[k], tb = (N.hi[k] - O[k]) * inv[k]; if (ta > tb) [ta, tb] = [tb, ta]; if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) break; }
    if (t0 > t1) continue;
    if (N.l >= 0) { stack.push(N.l, N.r); continue; }
    for (let j = N.a; j < N.b; j++) {
      // Moller and Trumbore
      const i = 9 * M.idx[j], e1 = [T[i + 3] - T[i], T[i + 4] - T[i + 1], T[i + 5] - T[i + 2]], e2 = [T[i + 6] - T[i], T[i + 7] - T[i + 1], T[i + 8] - T[i + 2]];
      const pv = [D[1] * e2[2] - D[2] * e2[1], D[2] * e2[0] - D[0] * e2[2], D[0] * e2[1] - D[1] * e2[0]], det = e1[0] * pv[0] + e1[1] * pv[1] + e1[2] * pv[2];
      if (Math.abs(det) < 1e-20) continue;
      const id = 1 / det, tv = [O[0] - T[i], O[1] - T[i + 1], O[2] - T[i + 2]], u = (tv[0] * pv[0] + tv[1] * pv[1] + tv[2] * pv[2]) * id;
      if (u < 0 || u > 1) continue;
      const qv = [tv[1] * e1[2] - tv[2] * e1[1], tv[2] * e1[0] - tv[0] * e1[2], tv[0] * e1[1] - tv[1] * e1[0]], v = (D[0] * qv[0] + D[1] * qv[1] + D[2] * qv[2]) * id;
      if (v < 0 || u + v > 1) continue;
      const tt = (e2[0] * qv[0] + e2[1] * qv[1] + e2[2] * qv[2]) * id;
      if (tt > tmin / sc && tt < best) { best = tt; if (info) info.j = i; }
    }
  }
  if (best === Infinity) return null;
  if (info) {
    // the face met: its normal by its winding (outward, as an STL's faces are wound), out of the object's frame (rolled,
    // then tipped: the part's frame on the bench, turned by its angle only), and its plane's distance from the part's
    // centre along it
    const i = info.j, e1 = [T[i + 3] - T[i], T[i + 4] - T[i + 1], T[i + 5] - T[i + 2]], e2 = [T[i + 6] - T[i], T[i + 7] - T[i + 1], T[i + 8] - T[i + 2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const ln = Math.hypot(n[0], n[1], n[2]) || 1; n = n.map(v => v / ln * Math.sign(sc));
    let [u, v, z] = n; [v, z] = [v * cr - z * sr, v * sr + z * cr]; [u, z] = [u * ct - z * st, u * st + z * ct];
    info.n = [u, v, z];
    const P = [O[0] + D[0] * best, O[1] + D[1] * best, O[2] + D[2] * best].map(q => q * sc);
    let [pu, pv, pz] = P; [pv, pz] = [pv * cr - pz * sr, pv * sr + pz * cr]; [pu, pz] = [pu * ct - pz * st, pu * st + pz * ct];
    info.z0 = u * pu + v * pv + z * pz;
  }
  return best * sc;
}
/* Where the lines of a beam run into an opaque object: beside its axis (from o, along the unit d) by u in the plane of the
   axis and n, how far along each first meets the object and where it is last clear of it again, over u from -R to R. Taken
   finer where the object's outline turns or ends, to a thousandth of R. Runs of [u, in, out], one for each stretch of
   lines that meet it. least: how far back along the axis the light set out (what is behind that is not met) */
const acrossKept = new Map(), ACROSS_KEEP = 600;
export function meshAcross(el, o, d, n, R, least = -Infinity) {
  // (kept by the object as it stands and the very beam: a bench traced again has most of its beams where they were)
  const M = meshOf(el); if (!M) return acrossRuns(el, o, d, n, R, least);
  const key = [placeKey(el, M), ...o, ...d, ...n, R, least].join(), had = acrossKept.get(key);
  if (had) { acrossKept.delete(key); acrossKept.set(key, had); return had; }
  const runs = acrossRuns(el, o, d, n, R, least);
  acrossKept.set(key, runs);
  if (acrossKept.size > ACROSS_KEEP) acrossKept.delete(acrossKept.keys().next().value);
  return runs;
}
function acrossRuns(el, o, d, n, R, least) {
  const Rb = Math.hypot(...meshSize(el)) / 2, C = [el.x - o[0], el.y - o[1], zOf(el) - o[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const tc = dot(C, d), uc = dot(C, n), a = Math.max(tc - Rb - 1, least), b = tc + Rb + 1, lo = Math.max(-R, uc - Rb - 0.01), hi = Math.min(R, uc + Rb + 0.01);
  if (!(hi > lo) || !(b > a)) return [];
  const at = (u, t) => [0, 1, 2].map(k => o[k] + n[k] * u + d[k] * t), back = d.map(v => -v);
  const line = u => { const i = meshRay(el, at(u, a), d, 1e-6); if (i === null) return [u, null, null]; const j = meshRay(el, at(u, b), back, 1e-6); return [u, a + i, j === null ? b : b - j]; };
  const tol = 1e-3 * R, N = 48, L = [line(lo)];
  const fill = (p, q, deep) => {
    const m = line((p[0] + q[0]) / 2), none = (p[1] === null) + (q[1] === null) + (m[1] === null);
    const bent = none ? none < 3 : Math.abs(m[1] - (p[1] + q[1]) / 2) > tol || Math.abs(m[2] - (p[2] + q[2]) / 2) > tol;
    if (bent && deep) { fill(p, m, deep - 1); L.push(m); fill(m, q, deep - 1); }
  };
  for (let i = 1; i <= N; i++) { const p = L[L.length - 1], q = line(lo + (hi - lo) * i / N); fill(p, q, 9); L.push(q); }
  const runs = []; let run = null;
  for (const q of L) if (q[1] === null) run = null; else { if (!run) runs.push(run = []); run.push(q); }
  return runs.filter(r => r.length > 1);
}
/* the face of a clear object a ray has just met (meshRay's info): a flat surface of its glass with its own place and tilt,
   met as a corner cube's faces are (retroSurfaces): its normal turned in the plane (lf.a) and tipped out of it (ownTip),
   its plane info.z0 along that normal from the part's centre. The glass is in front (behind the outward normal), the
   bench's air behind; unbounded, as the ray met it inside the triangle */
export function meshFace(el, info, semi) {
  const n = info.n, fa = Math.asin(Math.max(-1, Math.min(1, n[1]))), ft = Math.atan2(n[2], n[0]);
  return makeSurf(el, info.z0, 0, 0, 0, [], semi, { kind: 'refract', front: el.material, back: { glass: 'AIR' }, coat: { mode: 'bare' }, lf: { x: 0, y: 0, a: fa }, ownTip: ft, meshFace: true });
}
/* its outline on the bench, seen from above, in its own frame before its facing: the convex
   hull of its vertices, tipped and rolled (for drawing, picking and its size) */
export const meshHullCache = new Map();
export function meshHull(el) {
  const M = meshOf(el); if (!M) return [[-5, -5], [5, -5], [5, 5], [-5, 5]];
  const key = M.data.length + '|' + M.data.slice(0, 64) + '|' + M.size + '|' + (el.tip || 0) + '|' + (el.roll || 0) + '|' + (el.scale || 1);
  const got = meshHullCache.get(el.id); if (got && got.key === key) return got.hull;
  const t = (el.tip || 0) * deg, r = (el.roll || 0) * deg, ct = Math.cos(t), st = Math.sin(t), cr = Math.cos(r), sr = Math.sin(r), sc = el.scale || 1, P = [];
  // (every vertex of a big mesh is more than an outline needs: a few thousand do)
  const step = Math.max(1, Math.floor(M.T.length / 3 / 6000));
  for (let i = 0; i < M.T.length; i += 3 * step) {
    const x = M.T[i] * sc, y0 = M.T[i + 1] * sc, z0 = M.T[i + 2] * sc;
    const y = y0 * cr - z0 * sr, z1 = y0 * sr + z0 * cr;       // rolled
    P.push([x * ct - z1 * st, y]);                               // tipped (its height dropped)
  }
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], hi = [];
  for (const q of P) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  const hull = lo.slice(0, -1).concat(hi.slice(0, -1));
  meshHullCache.set(el.id, { key, hull });
  return hull;
}
/* the object's own height, top and bottom about its centre, as placed (for the 3D view's table) */
export function meshSize(el) { const z = el.mesh && el.mesh.size; return z ? z.map(v => v * (el.scale || 1)) : [10, 10, 10]; }

/* A crystal's outline and the regions inside it, in its local frame, beam along +x */
export function crystalGeom(el) {
  const a = el.size / 2, air = { glass: 'AIR' };
  if (el.shape === 'wollaston') {
    // two wedges on the diagonal: the first with its axis across the beam in the bench plane
    // (p extraordinary), the second with it out of the plane (s extraordinary)
    const L = el.size * Math.tan(el.wedge * deg), l = L / 2;
    const A = bireMat(el.crystal, 'p'), B = bireMat(el.crystal, 's');
    const dl = Math.hypot(2 * l, 2 * a), nx = 2 * a / dl, ny = -2 * l / dl;     // from A (upper left) into B
    return { outline: [[-l, -a], [l, -a], [l, a], [-l, a]], cut: [[-l, -a], [l, a]], faces: [
      [-l, a, -l, -a, -1, 0, A, air], [-l, -a, l, -a, 0, -1, B, air], [l, -a, l, a, 1, 0, B, air], [l, a, -l, a, 0, 1, A, air],
      [-l, -a, l, a, nx, ny, A, B]] };
  }
  if (el.shape === 'glan') {
    // an air gap tilted between the two critical angles: the higher index reflects, the
    // lower one passes; both halves have the optic axis across the beam in the bench plane
    const C = CRYSTALS[el.crystal], um = 0.633, nHi = Math.max(C.o(um), C.e(um)), nLo = Math.min(C.o(um), C.e(um));
    const b = 0.5 * (Math.asin(1 / nHi) + Math.asin(1 / nLo)), g = 0.005;
    const l = a * Math.tan(b) + 0.15 * a, M = bireMat(el.crystal, 'p');
    const nx = Math.cos(b), ny = Math.sin(b), tx = -ny, ty = nx, h = a / Math.cos(b);
    const line = off => [off * nx - h * tx, off * ny - h * ty, off * nx + h * tx, off * ny + h * ty];
    return { outline: [[-l, -a], [l, -a], [l, a], [-l, a]], gap: [line(-g), line(g)], faces: [
      [-l, a, -l, -a, -1, 0, M, air], [-l, -a, l, -a, 0, -1, M, air], [l, -a, l, a, 1, 0, M, air], [l, a, -l, a, 0, 1, M, air],
      [...line(-g), nx, ny, M, air], [...line(g), nx, ny, air, M]] };
  }
  // a beam displacer: its optic axis tilted in the bench plane, so p walks off sideways
  const l = el.length / 2, M = bireMat(el.crystal, 'p', el.axisAngle);
  return { outline: [[-l, -a], [l, -a], [l, a], [-l, a]], faces: [
    [-l, a, -l, -a, -1, 0, M, air], [-l, -a, l, -a, 0, -1, M, air], [l, -a, l, a, 1, 0, M, air], [l, a, -l, a, 0, 1, M, air]] };
}
function crystalSurfaces(el) {
  return crystalGeom(el).faces.map(f => faceSurf(el, ...f));
}

/* A corner cube: three flat mirrors square to one another, meeting at a corner behind the middle of a round opening of
   the part's width, the corner as deep as a cube corner's is under the circle its three faces just reach (width/√2).
   In the cube's own frame (x out along its axis, towards the light) the faces' normals stand 54.7° from the axis, 120°
   apart round it, the first leaning straight up. Each face is a surface with its own place and tilt: its normal, with
   the part's tip and roll already in it, is given as a turn in the plane (lf.a) and a tip out of it (ownTip), which the
   tracer meets as it meets any tipped face; its plane passes through the corner (z, along its normal). A face ends
   where it meets the other two, at the opening's plane and at the cylinder behind the opening (clip). */
function retroSurfaces(el) {
  const a = el.length / 2, D = a * Math.SQRT2, tp = (el.tip || 0) * deg, rl = (el.roll || 0) * deg;
  const ct = Math.cos(tp), st = Math.sin(tp), cr = Math.cos(rl), sr = Math.sin(rl);
  // from the cube's own frame into the part's frame on the bench (turned by its angle only): rolled, then tipped
  const out = ([x, y, z]) => { [y, z] = [y * cr - z * sr, y * sr + z * cr]; return [x * ct - z * st, y, x * st + z * ct]; };
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const axis = out([1, 0, 0]), apex = out([-D, 0, 0]);
  const N = [0, 1, 2].map(i => { const f = Math.PI / 2 + 2 * Math.PI * i / 3; return out([1 / Math.sqrt(3), Math.sqrt(2 / 3) * Math.cos(f), Math.sqrt(2 / 3) * Math.sin(f)]); });
  return N.map((n, i) => {
    const fa = Math.asin(Math.max(-1, Math.min(1, n[1]))), ft = Math.atan2(n[2], n[0]), ca = Math.cos(fa), sa = Math.sin(fa), c = Math.cos(ft), s = Math.sin(ft), z0 = dot(n, apex);
    const others = N.filter((_, j) => j !== i);
    // a point of the face (y across it, z up it, in its own frame) in the part's frame, and whether the face is there
    const clip = (y, z) => {
      const X = z0 * ca - y * sa, Y = z0 * sa + y * ca, p = [X * c - z * s, Y, X * s + z * c], ax = dot(p, axis);
      if (ax > 1e-9) return false;
      const r = [p[0] - ax * axis[0], p[1] - ax * axis[1], p[2] - ax * axis[2]];
      if (Math.hypot(r[0], r[1], r[2]) > a * (1 + 1e-9)) return false;
      const q = [p[0] - apex[0], p[1] - apex[1], p[2] - apex[2]];
      return others.every(m => dot(q, m) >= -1e-9);
    };
    return makeSurf(el, z0, 0, 0, 0, [], a, { kind: 'mirror', lf: { x: 0, y: 0, a: fa }, ownTip: ft, clip, retro: D });
  });
}
export function elementSurfaces(el) {
  // an imported object: opaque, or (with a material) clear, its faces refracting as any glass's (meshFace)
  if (el.type === 'stl') return [makeSurf(el, 0, 0, 0, 0, [], 1, { kind: el.material ? 'refract' : 'absorb', mesh: true })];
  // a source's own light leaves its aperture; light coming the other way (a return beam, another
  // laser's) goes in through it and is lost inside (a horn is open: it receives; a seed of no
  // width, a test's probe inside a cavity, takes nothing in)
  if (el.type === 'source') return el.mmw && !el.mmw.part || !(el.width > 0) ? [] : [makeSurf(el, -0.5, 0, 0, 0, [], el.width / 2 + 0.5, { kind: 'absorb' })];
  if (el.type === 'cube' || el.type === 'prism') return polySurfaces(el);
  if (el.type === 'crystal') return crystalSurfaces(el);
  if (el.type === 'grating' || el.type === 'aom') return [makeSurf(el, 0, 0, 0, 0, [], el.length / 2, { kind: 'grating' })];
  if (el.type === 'eom') return [makeSurf(el, 0, 0, 0, 0, [], el.length / 2, { kind: 'eom' })];
  // (a rectangular active area: how far inside its edge a point is, for a beam it takes part of)
  if (el.type === 'detector' && el.areaH > 0) { const A = el.length / 2, B = el.areaH / 2; return [makeSurf(el, 0, 0, 0, 0, [], A, { kind: 'screen', maskMargin: (u, v) => Math.min(A - Math.abs(u), B - Math.abs(v)) })]; }
  if (el.type === 'fibre' || el.type === 'detector' || el.type === 'spectrometer' || el.type === 'ccd') return [makeSurf(el, 0, 0, 0, 0, [], el.length / 2, { kind: 'screen' })];
  // (a rotator's crystal fills its housing's bore: the housing, a solid of its own in the trace, is what stops the light outside it)
  if (isHoused(el)) return [makeSurf(el, 0, 0, 0, 0, [], rotatorOD(el) / 2, { kind: 'jones' })];
  if (el.type === 'filter') return [makeSurf(el, 0, 0, 0, 0, [], el.length / 2, { kind: 'filter' })];
  if (el.type === 'gain') return [makeSurf(el, 0, 0, 0, 0, [], el.length / 2, { kind: 'gain' })];
  if (el.type === 'cell') return [makeSurf(el, 0, 0, 0, 0, [], el.length / 2, { kind: 'cell' })];
  if (el.type === 'nlc') {
    // a block of the crystal: its two faces, and the plane in its middle where the harmonic is
    // worked out. The crystal's index (along its z axis, which the converting light sees) sets
    // where a beam focuses inside and what its faces reflect; they are anti-reflection coated
    // unless set bare
    const L = el.nlLen / 2, a = el.length / 2, mat = { glass: 'nlc:' + el.material + ':' + el.temp, nlc: el.material, temp: el.temp }, air = { glass: 'AIR' };
    const coat = el.faces === 'bare' ? { mode: 'bare' } : { mode: 'custom', R: 0.1 };
    const face = x => makeSurf(el, 0, 0, 0, 0, [], a, { kind: 'refract', coat, front: mat, back: air, lf: { x, y: 0, a: x > 0 ? 0 : Math.PI } });
    return [face(-L), makeSurf(el, 0, 0, 0, 0, [], a, { kind: 'nlc' }), face(L)];
  }
  if (el.type === 'link') return [makeSurf(el, 0, 0, 0, 0, [], el.length / 2, { kind: 'link' })];
  if (el.type === 'chopper') return ELEC.chopSurfaces(el);                                    // ELEC hook: shut, a beam block
  if (el.type === 'stop') {
    // a box's wall (core/boxes.js bxWallParts): the whole plate, open at its holes
    if (el.wall) return [makeSurf(el, 0, 0, 0, 0, [], el.wall.len / 2, { kind: 'absorb', open: (u, v) => bxWallOpen(el, u, v) })];
    // the whole plate (a beam block's disc, wherever its offset puts it), open where the stop is: a ray at a height meets
    // the round hole, or the slit of its height, that a beam and the field do (stopMargin). A ray on the very edge passes, as one on a
    // lens's rim does: an iris as wide as the fan stops none of it, and one shut stops it all. Of a row of slits each has
    // one of its edges, not both, or a fan whose rays fall on them would give every slit a ray too many
    const row = el.shape === 'double' || el.shape === 'comb', open = stopMargin(el), edge = !row && (el.aperture > 0 || el.shape === 'knife') ? -1e-9 : 0, by = row ? 1e-9 : 0;
    return [makeSurf(el, 0, 0, 0, 0, [], stopReach(el), { kind: 'absorb', open: (u, v) => open(u + by, v) > edge })];
  }
  if (el.type === 'lens') return lensSurfaces(el);
  if (el.type === 'mirror') {
    if (el.retro) return retroSurfaces(el);
    const c = el.R ? 1 / el.R : 0;
    // an elliptical outline (its height not its width): zr its half-height out of the plane, and its rim as the beam and
    // the field meet it (maskMargin: how far inside the edge a point is, along the line from the middle)
    const a = el.length / 2, zr = el.height > 0 && Math.abs(el.height - el.length) > 1e-9 ? el.height / 2 : 0;
    const rim = zr ? (u, v) => { const r = Math.hypot(u, v); if (r < 1e-12) return Math.min(a, zr); const q = Math.hypot(u / a, v / zr); return r / q - r; } : null;
    return [makeSurf(el, 0, c, el.k || 0, 0, el.A ? el.A.slice() : [], a, { kind: 'mirror', y0: el.offset || 0, FL: ffList(el.F), ...(el.hole > 0 ? { hole: el.hole / 2 } : {}), ...(zr ? { zr, maskMargin: rim } : {}) })];
  }
  if (el.type === 'screen') {
    const c = el.R ? 1 / el.R : 0;      // a curved screen: a retina, a film plane on a curve
    return [makeSurf(el, 0, c, 0, 0, [], el.length / 2, { kind: 'screen' })];
  }
  if (el.type === 'polariser' && el.grid) return [makeSurf(el, 0, 0, 0, 0, [], el.length / 2, { kind: 'grid' })];   // a wire grid reflects what it stops
  if (el.type === 'waveplate' || el.type === 'polariser') return [makeSurf(el, 0, 0, 0, 0, [], el.length / 2, { kind: 'jones' })];
  if (el.type === 'mask' && el.grin) {
    // a graded-index RF disc: a slab of its plastic graded from the axis between two flat faces (core/grin.js
    // grinSlab), as the RF designer and the lens engine take it; each face's matching layer at the radius met.
    // One that cannot be made stays a plate that passes everything
    const G = grinSlab(el.grin, el.length, el.nAs);
    if (G) {
      const a = el.length / 2, air = { glass: 'AIR' }, mat = { glass: el.grin.mat, dn: G.dn, grad: G.grad, gh: grH(el.length) };
      return [0, 1].map(i => makeSurf(el, (i ? 1 : -1) * G.T / 2, 0, 0, 0, [], a, { kind: 'refract', coat: null, coatAt: G.coat, grin: G, front: i ? mat : air, back: i ? air : mat }));
    }
  }
  if (el.type === 'mask') {
    const s = makeSurf(el, 0, 0, 0, 0, [], el.length / 2, { kind: 'mask' });
    s.maskFn = maskFns(el).fn;
    return [s];
  }
  return [];
}


