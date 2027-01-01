import { sagR2 } from './sag.js';

/* ---------- A face of lenslets ----------
   A microlens array's face: the same small lens over and over, side by side on square cells a pitch apart with no gap
   between them, one of them on the face's middle. A surface carries it as its tile { p, c, k }: the pitch (mm) and each
   lenslet's own curvature and conic, about its own middle. Neighbours meet at the same height along the edge they share,
   so the face is one unbroken sheet with a crease there. Rays, the field and the 3D view all take the face from here. */
export const LENSLET_MIN = 0.02;                                       // mm: the finest pitch
const cellOff = (T, y) => y - T.p * Math.round(y / T.p);
// which lenslet a point is on: its column and row from the middle one
export const lensletAt = (T, y) => Math.round(y / T.p);
export function tileSag(T, y, h) { const u = cellOff(T, y), v = cellOff(T, h); return sagR2(T.c, T.k, 0, [], null, u * u + v * v, true); }
/* its slopes, across and up */
export function tileGrad(T, y, h) {
  const u = cellOff(T, y), v = cellOff(T, h), g = T.c / Math.sqrt(Math.max(1e-12, 1 - (1 + T.k) * T.c * T.c * (u * u + v * v)));
  return [g * u, g * v];
}
// how deep the corners of a cell lie, and the steepest slope, which is there
export const tileDepth = T => tileSag(T, T.p / 2, T.p / 2);
export const tileSteep = T => Math.hypot(...tileGrad(T, T.p / 2 * (1 - 1e-9), T.p / 2 * (1 - 1e-9)));
/* its curvature in the bench plane where a beam meets it */
export function tileCurv(T, y) { const u = cellOff(T, y), g = tileGrad(T, u, 0)[0], q = Math.max(1e-12, 1 - (1 + T.k) * T.c * T.c * u * u); return T.c / (q * Math.sqrt(q)) / Math.pow(1 + g * g, 1.5); }
/* the lenslets of a part (el.lenslets: pitch, R, k), as the face's tile; dir -1 where the face's own +x runs out of the glass */
export const tileOf = (L, dir) => (L && L.R ? { p: L.pitch, c: dir / L.R, k: L.k || 0 } : null);
/* the tightest radius that reaches a cell's corners, and the thinnest plate that holds lenslets that deep, with why */
export const lensletTightest = (p, k) => p * Math.SQRT1_2 * Math.sqrt(Math.max(0, 1 + k)) * 1.02;
export function lensletWhy(L, what, v) {
  const f = x => String(+x.toPrecision(4));
  if (what === 'R') return !v ? 'A lenslet needs a radius: ' + f(L.R) + ' mm kept' : Math.abs(v) < lensletTightest(L.pitch, L.k) ? 'Limited to ' + f(L.R) + ' mm, the tightest that reaches the corners of a ' + f(L.pitch) + ' mm cell' : '';
  const deep = Math.abs(tileDepth(tileOf(L, 1)));
  return v < 1.2 * deep ? 'Limited to ' + f(1.2 * deep) + ' mm: the lenslets are ' + f(deep) + ' mm deep at their corners, and the plate is at least 1.2 times that' : '';
}
/* what the file keeps: a pitch, and a radius no tighter than reaches a cell's corners (R: over 0 a bump, under it a dimple) */
export function normLenslets(L) {
  if (!L || typeof L !== 'object') return undefined;
  const p = Math.max(LENSLET_MIN, Math.min(50, isFinite(L.pitch) ? +L.pitch : 0.3)), k = isFinite(L.k) ? Math.max(-100, Math.min(100, +L.k)) : 0;
  const least = lensletTightest(p, k), R = isFinite(L.R) && +L.R ? +L.R : 7;
  return { pitch: p, R: Math.sign(R) * Math.max(least, Math.abs(R)), k };
}
