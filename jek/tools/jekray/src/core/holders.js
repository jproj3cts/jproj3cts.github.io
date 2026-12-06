import { elementSurfaces, meshEncode } from './stl.js';
import { boxTris, latheTris, mirrorSolid, partSolids } from './part-solids.js';

/* A stock holder: the hardware that stands an optic at its height, made to the optic's own size instead of read from
   a file. A round optic sits in a ring on a post; a block of glass (a cube, a prism, a crystal) on a platform on a
   post. Each piece is an opaque body as an imported one is (parts/stl.js, with `stock` saying what it is a piece of):
   the light that meets it stops there, the bench draws it from above, the 3D view shows it. Nothing of it is in the
   tracer. The sizes are those of common 1/2 inch post hardware, in mm. */
const ROUND = new Set(['lens', 'mirror', 'waveplate', 'polariser', 'filter', 'mask', 'gain']);
const BLOCK = new Set(['cube', 'prism', 'crystal', 'grating', 'nlc']);
const POST_R = 6.35, HOLD_R = 12.7, BASE = [25, 50, 6];
const BLACK = '#2b3338', STEEL = '#b9c0c6';
export const HOLDER_KINDS = { ring: 'Ring mount on a post', platform: 'Platform on a post' };

/* the stock holder that suits a part ('ring', 'platform'), or null: none is offered for it */
export function holderKind(el) {
  if (!el) return null;
  if (ROUND.has(el.type)) return (el.type === 'lens' && el.cyl) || (el.type === 'mirror' && (el.retro || el.film)) ? null : 'ring';
  return BLOCK.has(el.type) ? 'platform' : null;
}
/* the optic's own body (the one the 3D view shows), as lists of triangles in its frame: x the way it faces, y across
   the bench, z up from its middle */
function opticTris(el) {
  if (el.type === 'mirror') { const [s] = elementSurfaces(el); return s ? [mirrorSolid(el, s).T] : null; }
  const P = partSolids(el);
  return P ? P.map(p => p.T) : null;
}
/* a round bar standing up (along z, from z0 to z1), radius r, at x, y */
function standTris(x, y, r, z0, z1, n = 32) {
  const T = latheTris([[z0, 0], [z0, r], [z1, r], [z1, 0]], n);
  for (let i = 0; i < T.length; i += 3) { const a = T[i], b = T[i + 1], c = T[i + 2]; T[i] = x + b; T[i + 1] = y + c; T[i + 2] = a; }
  return T;
}
const join = list => { const T = new Float32Array(list.reduce((n, t) => n + t.length, 0)); let o = 0; for (const t of list) { T.set(t, o); o += t.length; } return T; };

/* The pieces of the stock holder for an optic standing zc above the breadboard: each { piece, name, colour, T } with
   T its triangles in the optic's frame. null when the part takes none, or sits too low for one. */
export function holderPieces(el, zc) {
  const kind = holderKind(el), tris = kind && opticTris(el);
  if (!tris) return null;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, r = 0;
  for (const T of tris) for (let i = 0; i < T.length; i += 3) {
    if (T[i] < x0) x0 = T[i]; if (T[i] > x1) x1 = T[i]; if (T[i + 1] < y0) y0 = T[i + 1]; if (T[i + 1] > y1) y1 = T[i + 1]; if (T[i + 2] < z0) z0 = T[i + 2];
    r = Math.max(r, Math.hypot(T[i + 1], T[i + 2]));
  }
  if (!(r > 0) || !isFinite(x0)) return null;
  const out = [];
  let px, under;                                          // where the post stands along x, and the height its top reaches (from the optic's middle)
  if (kind === 'ring') {
    // the optic's rim: where its edge begins and ends along x
    let e0 = Infinity, e1 = -Infinity;
    for (const T of tris) for (let i = 0; i < T.length; i += 3) if (Math.hypot(T[i + 1], T[i + 2]) >= 0.97 * r) { if (T[i] < e0) e0 = T[i]; if (T[i] > e1) e1 = T[i]; }
    // a mirror's face stands proud of its ring; anything else is held about its rim, the ring a little past it each side
    let a, b;
    if (el.type === 'mirror') { a = x0 - 1; b = Math.max(a + 3, e1 - 1); }
    else { const t = Math.max(8, e1 - e0 + 3), m = (e0 + e1) / 2; a = m - t / 2; b = m + t / 2; }
    const R = r + Math.max(4, Math.min(8, 0.3 * r));
    out.push({ piece: 'mount', name: 'ring', colour: BLACK, T: latheTris([[a, r], [a, R], [b, R], [b, r], [a, r]], 48) });
    px = (a + b) / 2; under = -R;
  } else {
    const m = 3, t = 4;
    out.push({ piece: 'mount', name: 'platform', colour: BLACK, T: boxTris(x0 - m, x1 + m, y0 - m, y1 + m, z0 - t, z0) });
    px = (x0 + x1) / 2; under = z0 - t;
  }
  const top = zc + under;                                 // the post's top, above the breadboard
  if (!(top > BASE[2] + 2)) return out.length && top >= 0 ? out : null;
  const py = kind === 'ring' ? 0 : (y0 + y1) / 2, hold = Math.min(top - 2, Math.max(BASE[2] + 4, 0.6 * top));
  out.push({ piece: 'post', name: 'post', colour: STEEL, T: standTris(px, py, POST_R, hold - zc, under) });
  out.push({ piece: 'base', name: 'post holder', colour: BLACK, T: join([
    standTris(px, py, HOLD_R, BASE[2] - zc, hold - zc),
    boxTris(px - BASE[0] / 2, px + BASE[0] / 2, py - BASE[1] / 2, py + BASE[1] / 2, -zc, BASE[2] - zc)]) });
  return out;
}
/* What a stock holder was made for: the optic as it stood, but for where and which way (its holder follows those as
   any holder does). A holder whose key no longer matches its optic is made again (state/elements.js applyHolders). */
const KEY_SKIP = new Set(['x', 'y', 'angle', 'name', 'label', 'sweeps', 'z', 'id', 'group', 'locked', 'bench', 'lineColour', 'fillColour', 'hide3d', 'coat', 'coats']);
export function holderKey(el, zc) {
  // (its settings in a fixed order: a part read from a file keeps them in another than one changed on the page)
  const top = {}; for (const k of Object.keys(el).sort()) if (!KEY_SKIP.has(k)) top[k] = el[k];
  let h = 0x811c9dc5; const s = JSON.stringify(top) + '|' + zc;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36) + s.length.toString(36);
}
/* The bodies of the stock holder for an optic, as parts to put on the bench (plain objects for normElement): each an
   `stl` with its mesh, where it stands for the optic where it is, and `stock` { kind, piece, key }. */
export function holderBodies(el, zc) {
  const P = holderPieces(el, zc); if (!P) return null;
  const kind = holderKind(el), key = holderKey(el, zc), a = (el.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return P.map(p => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.T.length; i++) { const k = i % 3; if (p.T[i] < lo[k]) lo[k] = p.T[i]; if (p.T[i] > hi[k]) hi[k] = p.T[i]; }
    const m = lo.map((v, k) => (v + hi[k]) / 2);
    return { type: 'stl', name: el.name + ' ' + p.name, x: +(el.x + m[0] * c - m[1] * s).toFixed(9), y: +(el.y + m[0] * s + m[1] * c).toFixed(9), angle: el.angle || 0,
      z: +(zc + m[2]).toFixed(6), units: 'mm', colour: p.colour, mesh: meshEncode(p.T, 'a stock ' + p.name), stock: { kind, piece: p.piece, key } };
  });
}
