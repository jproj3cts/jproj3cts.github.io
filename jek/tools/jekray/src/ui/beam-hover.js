import { beamAt, m2Env } from '../core/beams-hom.js';
import { fmtLen } from '../core/format.js';
import { shownLight } from '../engines/steady.js';
import { getEl, lightMode } from '../state/elements.js';
import { V, project } from '../state/project.js';
import { otherHalves, wx, wy } from './render.js';

/* Pointing at a beam in Gaussian beams says its radius there and its waist. Read from the beams already traced: no light
   is worked out for it. */
/* the beam under a point of the canvas: the narrowest the point is within (a pixel or few either side of a thin one) */
export function beamUnder(px, py) {
  if (lightMode() !== 'gauss') return null;
  const x = wx(px), y = wy(py), tol = 5 / V().scale;
  let best = null;
  const lit = shownLight().beams || [], otherHalf = otherHalves(lit);
  for (const b of lit) {
    if (b.fan || b.bench !== project.tab || !(b.len > 0) || otherHalf(b)) continue;
    const t = (x - b.x0) * b.dx + (y - b.y0) * b.dy; if (t < 0 || t > b.len) continue;
    const off = Math.abs((y - b.y0) * b.dx - (x - b.x0) * b.dy), B = beamAt(b.qr + t, b.qi, b.n, b.nm, m2Env(getEl(b.src)));
    if (!B || !(B.w > 0) || off > Math.max(tol, B.w) || off < (b.hole || 0) || (best && best.w <= B.w)) continue;
    best = { w: B.w, w0: B.w0, ahead: B.waistDist, past: B.waistDist > b.len - t || -B.waistDist > t, ends: !!b.endEl };
  }
  return best;
}
export function beamWords(q) {
  const d = q.ahead, at = !isFinite(d) || Math.abs(d) < 1e-6 * Math.max(1, q.w) ? 'here' : fmtLen(Math.abs(d)) + (d > 0 ? ' ahead' : ' back');
  // (a waist the beam never comes to: another part is in the way first, or it left one already on its way out)
  return ['Radius ' + fmtLen(q.w) + ' (1/e\u00b2)', 'Waist ' + fmtLen(q.w0) + ', ' + at + (at !== 'here' && q.past && (d < 0 || q.ends) ? ', beyond the part ' + (d > 0 ? 'ahead' : 'behind') : '')];
}
export function beamHover(px, py) {
  const n = document.getElementById('beamTip'), q = px === null ? null : beamUnder(px, py);
  if (!n) return;
  n.hidden = !q;
  if (!q) return;
  const W = beamWords(q); n.replaceChildren(W[0], document.createElement('br'), W[1]);
  // beside the pointer, on the side with room for it
  const S = n.parentElement.getBoundingClientRect(), w = n.offsetWidth, h = n.offsetHeight, C = document.getElementById('bench').getBoundingClientRect(), X = px + C.left - S.left, Y = py + C.top - S.top;
  n.style.left = Math.max(4, X + 16 + w > S.width - 4 ? X - 14 - w : X + 16) + 'px';
  n.style.top = Math.max(4, Y + 18 + h > S.height - 4 ? Y - 12 - h : Y + 18) + 'px';
}
