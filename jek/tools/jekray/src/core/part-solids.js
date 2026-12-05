import { rawSag } from './geometry.js';
import { ffSag } from './freeform.js';

/* ---------- Optics as solid bodies ----------
   A part's body as triangles in its own frame (x along its normal, y across the bench, z up), for drawing it on the
   bench as it is seen from above (core/topview.js): the same body the 3D view shows. The light never meets these
   triangles; it meets the part's surfaces (core/stl.js elementSurfaces). Pure: no page. */

/* a surface's depth at a point of its face (y across, z up), its freeform terms and off-axis cut included */
export const solidSag = s => (y, z) => (s.z || 0) + rawSag(s, Math.hypot(y + (s.y0 || 0), z)) - (s.y0 ? s.sag0 : 0) + (s.FL ? ffSag(s.FL, z, y + (s.y0 || 0)) - (s.y0 ? ffSag(s.FL, 0, s.y0) : 0) : 0);

/* how thick a mirror's body is drawn for its width (the 3D view's too): a quarter of it, 2 to 10 mm */
export const mirrorThick = L => Math.max(2, Math.min(10, L * 0.25));

/* A plate with a shaped face: x = sag(y, z) over a disc of half-width a (up: an ellipse's half-height over its
   half-width; square: a square; hole: the radius of a hole through its middle), closed by a flat back at x = back.
   Returns its triangles, 9 numbers each: { T: all of it, F: the face alone } */
export function sagSolidTris(sag, a, back, opt) {
  opt = opt || {};
  const nr = 8, nt = 64, up = opt.up || 1, r0 = Math.min(0.98, Math.max(0, (opt.hole || 0) / a));
  const at = (r, j) => {
    const th = 2 * Math.PI * (j % nt) / nt; let c = Math.cos(th), s = Math.sin(th);
    if (opt.square) { const m = Math.max(Math.abs(c), Math.abs(s)); c /= m; s /= m; }
    return [r * a * c, r * a * s * up];
  };
  const F = [], R = [];
  const face = (i, j) => { const [y, z] = at(r0 + (1 - r0) * i / nr, j); return [sag(y, z), y, z]; };
  const rear = (i, j) => { const [y, z] = at(i ? 1 : r0, j); return [back, y, z]; };
  const quad = (out, p, q, r, s) => out.push(...p, ...q, ...r, ...p, ...r, ...s);
  for (let j = 0; j < nt; j++) {
    for (let i = 0; i < nr; i++) quad(F, face(i, j), face(i + 1, j), face(i + 1, j + 1), face(i, j + 1));
    quad(R, rear(0, j), rear(0, j + 1), rear(1, j + 1), rear(1, j));                // the back
    quad(R, face(nr, j), rear(1, j), rear(1, j + 1), face(nr, j + 1));              // the rim
    if (r0 > 0) quad(R, face(0, j), face(0, j + 1), rear(0, j + 1), rear(0, j));    // the wall of the hole
  }
  return { T: Float32Array.from(F.concat(R)), F: Float32Array.from(F) };
}

/* a mirror's body: its face as the light meets it (s, its surface), its glass behind */
export function mirrorSolid(el, s) {
  const sg = solidSag(s);
  let lo = sg(0, 0); for (let j = 0; j < 32; j++) lo = Math.min(lo, sg(s.semi * Math.cos(j * Math.PI / 16), s.semi * Math.sin(j * Math.PI / 16)));
  return Object.assign(sagSolidTris(sg, s.semi, lo - mirrorThick(el.length), { up: s.zr > 0 ? s.zr / s.semi : 1, hole: s.hole || 0 }), { back: lo - mirrorThick(el.length) });
}
