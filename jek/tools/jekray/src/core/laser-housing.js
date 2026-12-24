import { clamp } from '../../../shared/core/limits.js';
import { num } from './maths.js';

/* A laser's housing, for a source whose Body is one: a compact laser head (a finned block), a tunable diode laser (a
   wide box, its cover on a base plate) or a HeNe tube (a long cylinder in two ring mounts), each at its own size, its
   beam leaving through the front at its own height, standing on pedestal posts on the table. Generic shapes of the
   usual sizes, nobody's product. One set of closed solids is the whole of it: the bench draws them from above
   (core/part-solids.js), the 3D view shows them, and the trace meets them as it meets any opaque body, light sent
   back into the aperture included (it goes no further: what it would do to the laser is not worked out).
   In the source's own frame, mm: x along the beam from where the light leaves (0), y across, z up from the beam. */
export const LASER_BODIES = {
  head: { bodyL: 120, bodyW: 60, bodyH: 50, bodyB: 25, bodyColour: '#2b3338' },
  tunable: { bodyL: 240, bodyW: 90, bodyH: 90, bodyB: 50, bodyColour: '#3d6485' },
  hene: { bodyL: 300, bodyW: 45, bodyColour: '#2b3338', bodyWarn: true },
};
const LASER_KEYS = ['bodyL', 'bodyW', 'bodyH', 'bodyB', 'bodyColour', 'bodyText', 'bodyWarn'];
export const laserHoused = el => !!el && el.type === 'source' && !el.lamp && !el.mmw && Object.hasOwn(LASER_BODIES, el.body || '');
/* the housing's settings as kept: a size left out is its kind's own; the beam leaves between its underside and its top */
export function laserNorm(e) {
  const D = Object.hasOwn(LASER_BODIES, e.body || '') ? LASER_BODIES[e.body] : null; if (!D) return {};
  const size = k => clamp(num(e[k], D[k]), 5, 3000), H = D.bodyH ? size('bodyH') : 0;
  return { body: e.body, bodyL: Math.max(30, size('bodyL')), bodyW: size('bodyW'), ...(H ? { bodyH: H, bodyB: clamp(num(e.bodyB, Math.min(D.bodyB, H)), 0, H) } : {}),
    bodyColour: /^#[0-9a-f]{6}$/i.test(e.bodyColour) ? e.bodyColour : D.bodyColour, bodyWarn: typeof e.bodyWarn === 'boolean' ? e.bodyWarn : !!D.bodyWarn,
    ...(typeof e.bodyText === 'string' && e.bodyText ? { bodyText: e.bodyText.slice(0, 40) } : {}) };
}
/* a source given another body: a housing at its kind's usual size (its lettering kept), or none of a housing's settings */
export function laserSet(el, body) {
  const text = el.bodyText; for (const k of LASER_KEYS) delete el[k];
  if (body === 'module') delete el.body; else el.body = body;
  if (laserHoused(el)) Object.assign(el, LASER_BODIES[body], text ? { bodyText: text } : {});
}
/* lettering that shows on a housing of this colour: white on a dark one, dark on a light one */
export const letteringInk = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? '#20262b' : '#f2f4f5'; };
/* what is on its top, along it: its warning label (its middle, its length along the laser and its width) towards the
   front, and its lettering in the length left (its middle, the letters' size, the length it may fill). On a HeNe's tube
   they go between the two ring mounts. */
export function laserLabels(el) {
  const L = el.bodyL, W = el.bodyW, hene = el.body === 'hene', a = hene ? -0.22 * L - 9 : -0.08 * L, b = hene ? -0.78 * L + 9 : -0.92 * L;
  const len = Math.max(0, Math.min((hene ? 0.95 : 0.6) * W, 0.4 * (a - b))), warn = el.bodyWarn && len > 1 ? { x: a - len / 2, len, wid: len * 0.62 } : null;
  const a1 = warn ? a - len - 0.05 * (a - b) : a, n = (el.bodyText || '').length, room = a1 - b;
  return { warn, text: n && room > 1 ? { x: (a1 + b) / 2, size: Math.min(0.24 * W, room / (0.62 * Math.max(2, n))), len: room } : null };
}
/* a laser's yellow warning label, drawn in a w by h box about (0, 0): the triangle with the laser's burst (ISO 7010's
   W004) over its words. (y down; ctx: a canvas's) */
export function paintLaserWarning(g, w, h) {
  const Y = '#ffd200', K = '#111111', u = h / 100, poly = P => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x * u, y * u) : g.moveTo(x * u, y * u))); g.closePath(); };
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.setLineDash([]);
  g.fillStyle = K; g.fillRect(-w / 2, -h / 2, w, h); g.fillStyle = Y; g.fillRect(-w / 2 + 3 * u, -h / 2 + 3 * u, w - 6 * u, h - 6 * u);
  poly([[0, -39], [34, 18], [-34, 18]]); g.fillStyle = Y; g.fill(); g.strokeStyle = K; g.lineWidth = 6 * u; g.stroke();
  const cy = 0; g.lineWidth = 1.6 * u; g.beginPath();
  for (let i = 0; i < 16; i++) { const t = Math.PI * i / 8, r = i % 2 ? 8 : 12; g.moveTo(0, cy * u); g.lineTo(r * Math.cos(t) * u, (cy + r * Math.sin(t)) * u); }
  g.moveTo(0, cy * u); g.lineTo(21 * u, cy * u); g.stroke();
  g.beginPath(); g.arc(0, cy * u, 4 * u, 0, 2 * Math.PI); g.fillStyle = K; g.fill();
  g.font = '700 ' + (15 * u).toFixed(2) + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('LASER RADIATION', 0, 36 * u, w - 14 * u);
  g.restore();
}
/* how far its underside is below the beam, how far its top is above it */
export const laserUnder = el => (el.body === 'hene' ? el.bodyW / 2 + 7 : el.bodyB);
export const laserTop = el => (el.body === 'hene' ? el.bodyW / 2 : el.bodyH - el.bodyB);

// a convex outline [[a, b], ...], counter-clockwise, made solid from lo to hi along x (a: y, b: z) or z (a: x, b: y)
function lhSolid(P, lo, hi, up) {
  const T = [], n = P.length, at = up ? (p, t) => [p[0], p[1], t] : (p, t) => [t, p[0], p[1]];
  for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; T.push(...at(p, lo), ...at(q, lo), ...at(q, hi), ...at(p, lo), ...at(q, hi), ...at(p, hi)); }
  for (let i = 1; i < n - 1; i++) T.push(...at(P[0], hi), ...at(P[i], hi), ...at(P[i + 1], hi), ...at(P[0], lo), ...at(P[i + 1], lo), ...at(P[i], lo));
  return T;
}
const lhCircle = (a, b, r, n = 64) => Array.from({ length: n }, (_, i) => [a + r * Math.cos(2 * Math.PI * i / n), b + r * Math.sin(2 * Math.PI * i / n)]);
function lhRect(a0, a1, b0, b1, r = 0) {
  r = Math.min(r, (a1 - a0) / 2.01, (b1 - b0) / 2.01);
  if (!(r > 0)) return [[a0, b0], [a1, b0], [a1, b1], [a0, b1]];
  const out = [];
  [[a1 - r, b0 + r, -90], [a1 - r, b1 - r, 0], [a0 + r, b1 - r, 90], [a0 + r, b0 + r, 180]].forEach(([a, b, d]) => { for (let k = 0; k <= 6; k++) { const t = (d + 15 * k) * Math.PI / 180; out.push([a + r * Math.cos(t), b + r * Math.sin(t)]); } });
  return out;
}
/* its cable: a hexagonal gland at the back, z above the beam, and the lead out of it, bent over to run straight down to
   the housing's underside (laserStand takes it on to the table). lhLead: the lead's radius, and where its straight run is */
const lhGland = el => {
  const lo = -laserUnder(el), hi = laserTop(el), hene = el.body === 'hene', tun = el.body === 'tunable';
  const z = hene ? 0 : tun ? lo + 0.6 * (hi - lo) : (lo + hi) / 2, r = Math.max(0.5, Math.min(6, el.bodyW / 6, (hi - lo) / 8));
  return { z, r };
};
function lhLead(el) {
  const { z, r } = lhGland(el), lo = -laserUnder(el), rc = 0.55 * r, B = Math.min(5 * rc, 0.9 * (z - lo)), x0 = -el.bodyL - 2.4 * r;
  return { z, r, rc, B, x0, x: x0 - B, lo };
}
function lhCable(el) {
  const { z, r, rc, B, x0, x, lo } = lhLead(el), n = 24, m = 12, rings = [];
  const ring = (cx, cz, t) => Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n, u = rc * Math.cos(a), v = rc * Math.sin(a); return [cx - v * Math.sin(t), u, cz + v * Math.cos(t)]; });
  for (let i = 0; i <= m; i++) { const t = Math.PI / 2 * i / m; rings.push(ring(x0 - B * Math.sin(t), z - B * (1 - Math.cos(t)), t)); }
  if (z - B > lo + 1e-3) rings.push(ring(x, lo, Math.PI / 2));
  const T = [];
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = rings[k][i], b = rings[k][j], c = rings[k + 1][j], d = rings[k + 1][i]; T.push(...a, ...c, ...b, ...a, ...d, ...c); }
  const A = rings[0], Z = rings[rings.length - 1];
  for (let i = 1; i < n - 1; i++) T.push(...A[0], ...A[i], ...A[i + 1], ...Z[0], ...Z[i + 1], ...Z[i]);
  const nut = lhSolid(lhCircle(0, z, r, 6), -el.bodyL - 1.2 * r, -el.bodyL), cap = lhSolid(lhCircle(0, z, 0.78 * r, 32), x0, -el.bodyL - 1.2 * r);
  return { nut, cap, lead: T };
}
const LH_BLACK = '#2b3338', LH_STEEL = '#b9c0c6', LH_FACE = -0.3;       // (its front face, just behind where the light leaves)
/* where the HeNe's two ring mounts stand along it */
const lhRings = el => [-0.22 * el.bodyL, -0.78 * el.bodyL];
/* the housing's pieces, each { T: triangles, c: colour } */
export function laserPieces(el) {
  const L = el.bodyL, W = el.bodyW, w = W / 2, c = el.bodyColour, out = [], add = (colour, ...Ts) => out.push({ T: Float32Array.from(Ts.flat()), c: colour });
  const lo = -laserUnder(el), hi = laserTop(el), e = Math.min(4, L / 12);
  // the aperture's ring, as wide as the beam asks and no wider than the face
  const ra = Math.max(1, Math.min((el.width || 0) / 2 + 3, w - 0.5, el.body === 'hene' ? w : Math.max(1, Math.min(hi, -lo) - 0.5)));
  const ring = x => add(LH_STEEL, lhSolid(lhCircle(0, 0, ra), x, LH_FACE));
  const cab = lhCable(el); add(LH_STEEL, cab.nut); add(LH_BLACK, cab.cap); add(LH_BLACK, cab.lead);
  if (el.body === 'hene') {
    const R = w + 5;
    add(c, lhSolid(lhCircle(0, 0, 0.94 * w, 96), -L + e, -e));
    add(LH_BLACK, lhSolid(lhCircle(0, 0, w, 96), -3 * e, -1.5), lhSolid(lhCircle(0, 0, w, 96), -L, -L + 3 * e));
    ring(-1.5);
    // each ring mount: round above, down to a flat foot, its locking screw on top
    const arc = Array.from({ length: 49 }, (_, i) => [R * Math.cos(Math.PI * i / 48), R * Math.sin(Math.PI * i / 48)]);
    for (const x of lhRings(el)) add(LH_BLACK, lhSolid([[R, lo], ...arc, [-R, lo]], x - 6, x + 6));
    for (const x of lhRings(el)) add(LH_STEEL, lhSolid(lhCircle(x, 0, 3.5, 32), R - 0.5, R + 6, true));
    return out;
  }
  if (el.body === 'head') {
    // a block with cooling fins along its two sides, a plate on its front
    const f = Math.min(5, w / 5), H = hi - lo, n = Math.max(3, Math.round(H / 7)), p = H / n;
    const T = [lhSolid(lhRect(-w + f, w - f, lo, hi, 1.5), -L, -e)];
    for (let i = 0; i < n; i++) T.push(lhSolid(lhRect(-w, w, lo + (i + 0.5) * p - 0.22 * p, lo + (i + 0.5) * p + 0.22 * p), -L + 2, -e));
    add(c, ...T);
    add(LH_BLACK, lhSolid(lhRect(-w, w, lo, hi, 2), -e, -1.5));
    ring(-1.5);
    return out;
  }
  // a tunable diode laser: a base plate, the cover over it with its four screws, front and back plates, and its plugs behind
  const H = hi - lo, b = lo + Math.min(14, 0.16 * H), g = Math.min(2, w / 10), q = Math.min(8, w / 5, L / 10);
  add(LH_BLACK, lhSolid(lhRect(-w, w, lo, b, 1), -L, -1.5), lhSolid(lhRect(-w + g / 2, w - g / 2, b, hi - g / 2, 4), -e, -1.5), lhSolid(lhRect(-w + g / 2, w - g / 2, b, hi - g / 2, 4), -L, -L + e),
    lhSolid(lhRect(-0.62 * w, -0.08 * w, b + 0.2 * H, b + 0.34 * H, 1), -L - 7, -L), lhSolid(lhRect(0.08 * w, 0.62 * w, b + 0.2 * H, b + 0.34 * H, 1), -L - 7, -L));
  add(c, lhSolid(lhRect(-w, w, b + 0.6, hi, 5), -L + e, -e));
  add(LH_STEEL, ...[-e - q, -L + e + q].flatMap(x => [-w + q, w - q].map(y => lhSolid(lhCircle(x, y, 2.4, 24), hi - 0.3, hi + 0.8, true))));
  ring(-1.5);
  return out;
}
/* the pedestal posts it stands on, and its cable beside them, as pieces, from the table to its underside, for a beam z above the table; null when it is on the
   table already (or its beam too low for it), and for one tipped or rolled, held some other way */
export function laserStand(el, z) {
  const h = z - laserUnder(el); if (!(h > 1) || el.tip || el.roll) return null;
  const L = el.bodyL, w = el.bodyW / 2, r = Math.min(12.5, el.bodyW / 3, L / 10), f = r + 3.4, T = [];
  const at = el.body === 'hene' ? lhRings(el).map(x => [x, 0]) : [-Math.max(f + 1, 0.14 * L), -L + Math.max(f + 1, 0.14 * L)].flatMap(x => (w > 2.2 * f ? [[x, -w + f], [x, w - f]] : [[x, 0]]));
  for (const [x, y] of at) { T.push(...lhSolid(lhCircle(x, y, r), -z, h - z, true)); if (h > 15) T.push(...lhSolid(lhCircle(x, y, f), -z, 5 - z, true)); }
  const c = lhLead(el);
  return [{ T: Float32Array.from(T), c: LH_STEEL }, { T: Float32Array.from(lhSolid(lhCircle(c.x, 0, c.rc, 24), -z, h - z, true)), c: LH_BLACK }];
}
