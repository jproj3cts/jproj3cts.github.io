import { frame, toWorld } from '../core/mask.js';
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
const SOLID = new Set(['source', 'lens', 'mirror', 'cube', 'prism', 'crystal', 'cell', 'nlc', 'gain', 'grating', 'filter', 'waveplate', 'polariser', 'faraday', 'isolator', 'aom', 'eom', 'detector', 'ccd', 'spectrometer', 'chopper']);
const GIVE = 0.02;                       // mm: faces that touch are not an overlap
function solidOutline(el) {
  let P = null;
  if (el.type === 'lens') {              // its faces' own curves: a bulge beside a hollow is no overlap
    const S = lensStacks(lensSurfaces(el));
    if (S.length > 1) {
      const side = (st, rev) => { const Q = []; for (let i = 0; i <= 16; i++) { const y = st.semi * (i / 8 - 1), v = st.sag(y); Q.push([st.z + (isFinite(v) ? v : 0), y]); } return rev ? Q.reverse() : Q; };
      P = side(S[0]).concat(side(S[S.length - 1], true));
    }
  }
  if (!P) P = bodyOutline(el);
  const us = P.map(p => p[0]), vs2 = P.map(p => p[1]), mid = a => (Math.min(...a) + Math.max(...a)) / 2, cu = mid(us), cv = mid(vs2);
  if (Math.max(...us) - Math.min(...us) < 4 * GIVE) return null;                       // (a face alone: nothing to overlap with)
  const f = frame(el), pull = (v, c) => (Math.abs(v - c) <= GIVE ? c : v - Math.sign(v - c) * GIVE);
  const Q = P.map(([u, v]) => toWorld(f, pull(u, cu), pull(v, cv))), xs = Q.map(p => p[0]), ys = Q.map(p => p[1]);
  return { el, Q, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), z: zOf(el), r: halfSize(el) - GIVE };
}
const turnOf = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function polysMeet(P, Q) {
  for (let i = 0; i < P.length; i++) for (let j = 0; j < Q.length; j++) {
    const a = P[i], b = P[(i + 1) % P.length], c = Q[j], d = Q[(j + 1) % Q.length];
    if (turnOf(a, b, c) * turnOf(a, b, d) < 0 && turnOf(c, d, a) * turnOf(c, d, b) < 0) return true;
  }
  return inPolygon(P, ...Q[0], 0) || inPolygon(Q, ...P[0], 0);
}
let overlapWas = [];
export function overlapping() {
  // (while a sweep plays or a part is held, as it last stood: said again when it stops)
  if (playing.size || midDrag()) return overlapWas.filter(p => p.every(e => project.elements.includes(e) && onTab(e)));
  const L = project.elements.filter(e => onTab(e) && SOLID.has(e.type)).map(solidOutline).filter(Boolean).sort((a, b) => a.x0 - b.x0), out = [];
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length && L[j].x0 < L[i].x1; j++) {
    const A = L[i], B = L[j];
    if (A.y0 >= B.y1 || B.y0 >= A.y1 || Math.abs(A.z - B.z) >= A.r + B.r || groupOf(A.el).includes(B.el)) continue;
    if (polysMeet(A.Q, B.Q)) out.push([A.el, B.el]);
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
