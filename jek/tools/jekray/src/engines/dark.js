import { DET_HOUSING, detHoused } from '../core/det-housing.js';
import { allParts, deg, project } from '../state/project.js';
import { VSRC } from '../state/elements.js';
import { lastTrace, zOf } from './trace.js';

/* ---------- Why a part is dark ----------
   In words, for the line under its name and the Bench panel (ui/optimise.js, ui/readouts.js), from what is on the
   bench and the last trace; '' when none of these is why. */
/* nothing on the bench sends light: no source, or every one at 0 mW (a fibre laser, an amplifier or a chip may send some) */
export function noSource() {
  const src = project.elements.filter(e => e.type === 'source');
  if (VSRC.size || project.elements.some(e => e.type === 'pic' || (e.type === 'fcomp' && (e.kind === 'laser' || e.kind === 'amp')))) return '';
  if (!src.length) return allParts().some(e => e.type === 'source') ? 'the source is suppressed' : 'there is no source on the bench';
  return src.some(e => e.power === undefined || e.power > 0) ? '' : src.length > 1 ? 'every source is at 0 mW' : 'the source is at 0 mW';
}
/* how light passes a flat face it is not read on: 'back', from behind; 'edge', along it; '' neither. Each straight
   stretch of the light within the face's half width of its centre counts, as turned round, or square on, the face would
   have met it; one that ends on the detector's own housing is taken on to the diode inside */
export function missedSide(el) {
  const T = lastTrace, r = el.length / 2, nx = Math.cos(el.angle * deg), ny = Math.sin(el.angle * deg), z = zOf(el), reach = detHoused(el) ? DET_HOUSING.d + 1 : 0;
  let edge = false;
  if (!T || !(r > 0)) return '';
  // (from x, y at height h, along dx, dy rising uz a mm, for len mm)
  const fromBack = (x, y, dx, dy, len, h, uz) => {
    const t = Math.max(0, Math.min(len, (el.x - x) * dx + (el.y - y) * dy)), c = dx * nx + dy * ny;
    if (c < -0.1 || Math.hypot(x + t * dx - el.x, y + t * dy - el.y) > r || Math.abs(h + uz * t - z) > r) return false;
    if (c <= 0.1) { edge = true; return false; }
    return true;
  };
  for (const b of T.beams || []) {
    if (b.bench !== el.bench || b.fan || !(b.w > 1e-3)) continue;
    const own = typeof b.endEl === 'string' && b.endEl.startsWith(el.id + ':housing');
    if (fromBack(b.x0, b.y0, b.dx, b.dy, (Number.isFinite(b.len) ? b.len : 1e6) + (own ? reach : 0), b.z0 === undefined ? z : b.z0, b.uz || 0)) return 'back';
  }
  for (const R of T.rays || []) {
    if (R.bench !== el.bench) continue;
    const p = R.pts, n = p.length >> 1;
    for (let i = 0; i + 1 < n; i++) {
      const dx = p[2 * i + 2] - p[2 * i], dy = p[2 * i + 3] - p[2 * i + 1], L = Math.hypot(dx, dy);
      if (!(L > 0)) continue;
      const h0 = R.zs ? R.zs[i] : z, h1 = R.zs ? R.zs[i + 1] : z;
      if (fromBack(p[2 * i], p[2 * i + 1], dx / L, dy / L, L + (i + 2 === n ? reach : 0), h0, (h1 - h0) / L)) return 'back';
    }
  }
  return edge ? 'edge' : '';
}
/* the line for a part that reads nothing */
export function darkLine(el) {
  const s = noSource();
  if (s) return 'No light: ' + s;
  if (el.type !== 'screen' && el.type !== 'detector' && el.type !== 'ccd') return '';
  const m = missedSide(el);
  return m === 'back' ? 'The light meets its back: right-click it \u203a Turn round' : m === 'edge' ? 'The light meets it edge-on: turn it to face the light' : '';
}
