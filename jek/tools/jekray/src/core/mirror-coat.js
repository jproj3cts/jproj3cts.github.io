import { filmAmps } from './pellicle.js';
import { faceAmps } from '../../../shared/core/face-pol.js';
import { refIndex } from './glass.js';
import { cabs2 } from '../../../shared/core/numeric.js';

/* ==========================================================================
   A mirror part's coating: its reflection and what it passes, from its layers
   A mirror (parts/mirror.js) with a coating (el.coat, a face coating as a lens face's) is that coating on a glass
   substrate, met by the same thin-film model as every other face (core/face-pol.js faceAmps): a protected metal is
   a metal film under a silica overcoat, a dielectric mirror its stack. Each polarisation has its own amplitude and
   phase, by the angle it is met at. Without a coating a mirror is the old one, set by hand: its reflectance and
   what it passes, the same at every wavelength and angle.
   The substrate is N-BK7. From behind, light crosses the substrate (its back face taken as anti-reflection coated, and
   not counted) and meets the coating from the glass; an opaque coating (a metal film) absorbs it there.
   ========================================================================== */
export const MIRROR_SUB = { glass: 'N-BK7' };
/* a mirror whose coating is traced (not an RF metal mirror, a film beam splitter or one set by hand) */
export const mirrorCoated = el => !!(el && el.coat && !el.mmw && !el.film && !el.metal);
/* its amplitudes { rs, rp, ts, tp } (tracer's convention, as faceAmps) at cosine ci (> 0), wavelength nm, from in front
   or from behind */
export function mirrorCoatAmps(coat, ci, nm, back) {
  const ns = refIndex(MIRROR_SUB, nm);
  if (!back) return faceAmps({ coat }, 1, ns, ci, nm);
  // into the glass through its back: the angle there, then the coating met from the glass
  const s = Math.sqrt(Math.max(0, 1 - ci * ci)) / ns;
  return faceAmps({ coat }, ns, 1, Math.sqrt(Math.max(0, 1 - s * s)), nm);
}
/* an opaque coating: one with a metal film in it, which passes nothing worth following */
export const coatOpaque = coat => !!(coat && ((coat.mode === 'stack' && coat.layers && coat.layers.some(L => L.metal && L.d >= 40)) || coat.mode === 'mirror'));
/* a mirror's power reflectance and transmittance square on, at nm: its coating's, or as set by hand */
export function mirrorRT(el, nm) {
  if (el.film) { const F = filmAmps(el.film, 1, nm); return { R: cabs2(F.rs), T: cabs2(F.ts) }; }
  if (!mirrorCoated(el)) { const R = Math.min(1, el.reflect / 100); return { R, T: el.transmit != null ? el.transmit / 100 : 1 - R }; }
  const F = mirrorCoatAmps(el.coat, 1, nm, false);
  return { R: (cabs2(F.rs) + cabs2(F.rp)) / 2, T: (cabs2(F.ts) + cabs2(F.tp)) / 2 };
}
