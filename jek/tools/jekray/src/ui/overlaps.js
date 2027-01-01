import { clamp } from '../../../shared/core/limits.js';
import { deg } from '../core/maths.js';
import { frame, toLocal, toWorld } from '../core/mask.js';
import { posePos, poseRot } from '../core/mates.js';
import { lensStacks, lensSurfaces } from '../core/geometry.js';
import { zOf } from '../engines/trace.js';
import { midDrag } from '../page/workers.js';
import { project } from '../state/project.js';
import { onTab } from '../state/tabs.js';
import { groupOf } from './drawings.js';
import { bodyOutline, halfSize } from './render.js';
import { inPolygon } from './pointer.js';
import { playing } from './sweeps.js';

/* Solid parts standing in the same place, said in the Bench panel: the bodies as drawn from above, at the heights they
   stand at. Parts of one group (a cemented assembly, a part and its holder, mated parts) are meant to touch or sit in one
   another, as are a box and its parts; a drawing, a link, a particle, an imported body (its hollows are not known) and
   the fibre, circuit and chip parts are not solids standing in the light. */
const SOLID = new Set(['block', 'source', 'lens', 'mirror', 'cube', 'prism', 'crystal', 'cell', 'nlc', 'gain', 'grating', 'filter', 'waveplate', 'polariser', 'faraday', 'isolator', 'aom', 'eom', 'detector', 'ccd', 'spectrometer', 'chopper']);
const TOUCH = 1e-6;                      // mm: faces that touch, to rounding, are not an overlap
const NEAR = 0.05;                       // mm: how far off its curved edges' samples a body may reach
/* a part's body: its edges as curves (t from 0 to 1, a point on the bench each), and how deep in it a point stands
   (mm, negative outside). A lens's faces are their own curves, so a bulge beside a hollow is no overlap and two faces
   laid against each other touch; the rest is its outline's straight sides. */
function solidBody(el) {
  const f = frame(el), S = el.type === 'lens' ? lensStacks(lensSurfaces(el)) : [];
  let edges, deep, side = null, n = 2;
  if (S.length > 1) {
    const A = S[0], B = S[S.length - 1], at = (st, y) => { const v = st.sag(clamp(y, -st.semi, st.semi)); return st.z + (isFinite(v) ? v : 0); };
    const rim = s => { const p = [at(A, s * A.semi), s * A.semi], q = [at(B, s * B.semi), s * B.semi]; return t => [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]; };
    const face = st => t => { const y = st.semi * (2 * t - 1); return [at(st, y), y]; };
    edges = [face(A), rim(1), face(B), rim(-1)]; n = 16;
    side = [A, B].map(st => ({ semi: st.semi, at: y => at(st, y) }));
    // (its rim runs straight from one face's edge to the other's)
    deep = (u, v) => { const a = at(A, v), b = at(B, v), r = Math.abs(v), k = clamp((u - a) / (b - a || 1), 0, 1); return Math.min(u - a, b - u, A.semi + k * (B.semi - A.semi) - r); };
  } else {
    const P = bodyOutline(el), us = P.map(p => p[0]), vs = P.map(p => p[1]);
    if (Math.max(...us) - Math.min(...us) < 0.08) return null;                          // (a face alone: nothing to overlap with)
    edges = P.map((p, i) => { const q = P[(i + 1) % P.length]; return t => [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]; });
    deep = (u, v) => {
      let d = Infinity;
      for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], ex = q[0] - p[0], ey = q[1] - p[1], k = clamp(((u - p[0]) * ex + (v - p[1]) * ey) / (ex * ex + ey * ey || 1), 0, 1); d = Math.min(d, Math.hypot(u - p[0] - k * ex, v - p[1] - k * ey)); }
      return inPolygon(P, u, v, 0) ? d : -d;
    };
  }
  const out = edges.map(e => t => toWorld(f, ...e(t))), Q = out.flatMap(e => Array.from({ length: n + 1 }, (_, i) => e(i / n)));
  const xs = Q.map(p => p[0]), ys = Q.map(p => p[1]), by = NEAR + halfSize(el) * Math.abs(Math.sin((el.tip || 0) * deg));
  const x0 = Math.min(...xs) - by, x1 = Math.max(...xs) + by, y0 = Math.min(...ys) - by, y1 = Math.max(...ys) + by;
  return { el, edges: out, deep: (x, y) => deep(...toLocal(f, x, y)), x0, x1, y0, y1, z: zOf(el), r: halfSize(el) - 0.02, round: side && !el.cyl ? { side, deep, p: posePos(el), M: poseRot(el), tip: !!el.tip } : null };
}
/* the greatest of g over [a, b], where it rises to one and falls again (golden section) */
function peakOf(g, a, b) {
  const k = (Math.sqrt(5) - 1) / 2;
  let c = b - k * (b - a), d = a + k * (b - a), gc = g(c), gd = g(d);
  for (let i = 0; i < 44; i++) { if (gc > gd) { b = d; d = c; gd = gc; c = b - k * (b - a); gc = g(c); } else { a = c; c = d; gc = gd; d = a + k * (b - a); gd = g(d); } }
  return gc > gd ? [c, gc] : [d, gd];
}
/* whether an edge of A runs inside B */
function runsIn(A, B) {
  for (const e of A.edges) {
    const g = t => B.deep(...e(t)), n = 16;
    let best = 0, most = -Infinity;
    for (let i = 0; i <= n; i++) { const v = g(i / n); if (v > TOUCH) return true; if (v > most) { most = v; best = i / n; } }
    if (peakOf(g, Math.max(0, best - 1 / n), Math.min(1, best + 1 / n))[1] > TOUCH) return true;
  }
  return false;
}
/* two round lenses one higher than the other, or tipped, stand and meet off the bench plane: the faces of A over their
   whole discs, and its rim, against B's body */
function bulgesIn(A, B) {
  const a = A.round, b = B.round;
  const inB = (u, v, w) => {
    const P = [0, 1, 2].map(i => a.p[i] - b.p[i] + a.M[i][0] * u + a.M[i][1] * v + a.M[i][2] * w), l = [0, 1, 2].map(j => b.M[0][j] * P[0] + b.M[1][j] * P[1] + b.M[2][j] * P[2]);
    return b.deep(l[0], Math.hypot(l[1], l[2]));
  };
  const [p, q] = a.side, up = p.at(p.semi), uq = q.at(q.semi);
  for (let i = 0; i < 32; i++) for (let k = 0; k <= 8; k++) { const r = p.semi + k / 8 * (q.semi - p.semi), f = i * Math.PI / 16; if (inB(up + k / 8 * (uq - up), r * Math.cos(f), r * Math.sin(f)) > TOUCH) return true; }
  for (const s of a.side) {
    const g = (v, w) => { const r = Math.hypot(v, w); return r > s.semi ? -Infinity : inB(s.at(r), v, w); };
    const n = 8, h = s.semi / n;
    let v = 0, w = 0, most = -Infinity;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const q = g(i * h, j * h); if (q > TOUCH) return true; if (q > most) { most = q; v = i * h; w = j * h; } }
    for (let i = 0; i < 6; i++) { v = peakOf(t => g(t, w), v - h, v + h)[0]; const q = peakOf(t => g(v, t), w - h, w + h); w = q[0]; if (q[1] > TOUCH) return true; }
  }
  return false;
}
const middleIn = (A, B) => { const Q = A.edges.map(e => e(0.5)), m = i => Q.reduce((t, p) => t + p[i], 0) / Q.length; return A.deep(m(0), m(1)) > TOUCH && B.deep(m(0), m(1)) > TOUCH; };   // (two alike in one place)
const bodiesMeet = (A, B) => (A.round && B.round && (A.z !== B.z || A.round.tip || B.round.tip)
  ? bulgesIn(A, B) || bulgesIn(B, A) : runsIn(A, B) || runsIn(B, A) || middleIn(A, B));
let overlapWas = [];
export function overlapping() {
  // (while a sweep plays or a part is held, as it last stood: said again when it stops)
  if (playing.size || midDrag()) return overlapWas.filter(p => p.every(e => project.elements.includes(e) && onTab(e)));
  const L = project.elements.filter(e => onTab(e) && SOLID.has(e.type)).map(solidBody).filter(Boolean).sort((a, b) => a.x0 - b.x0), out = [];
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length && L[j].x0 < L[i].x1; j++) {
    const A = L[i], B = L[j];
    if (A.y0 >= B.y1 || B.y0 >= A.y1 || Math.abs(A.z - B.z) >= A.r + B.r || groupOf(A.el).includes(B.el) || (A.el.type === 'source' && B.el.type === 'source' && !A.el.gauss && !B.el.gauss && !A.el.lamp && !B.el.lamp)) continue;       // (two bundles of rays, as a lens's fields are: no housings)
    if (bodiesMeet(A, B)) out.push([A.el, B.el]);
  }
  const at = new Map(project.elements.map((e, i) => [e, i]));                  // (each pair in the bench's own order)
  return (overlapWas = out.map(p => p.sort((a, b) => at.get(a) - at.get(b))));
}
/* the first pair standing in the same place now that did not at first (was: overlapping's pairs then), named; '' for none:
   a study's step no bench could be set to */
export function nowMeet(was) {
  const p = overlapping().find(([a, b]) => !was.some(q => q[0] === a && q[1] === b));
  return p ? p[0].name + ' and ' + p[1].name : '';
}
export function overlapRows() {
  const O = overlapping(); if (!O.length) return [];
  return [['Parts overlapping', O.slice(0, 3).map(([a, b]) => a.name + ' and ' + b.name).join('; ') + (O.length > 3 ? '; and ' + (O.length - 3) + ' more' : '')]];
}
/* the names of the parts one part stands in, for its own panel */
export const overlapsOf = el => (SOLID.has(el.type) ? overlapping().filter(p => p.includes(el)).map(([a, b]) => (a === el ? b : a).name) : []);
