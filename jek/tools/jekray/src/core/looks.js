import { coatR, mirrorR, stackAmp } from '../../../shared/core/coatings.js';
import { refIndex } from './glass.js';
import { nlcConvert } from './nlc.js';

/* ==========================================================================
   How a part looks in the 3D view, from what it is made of
   A coated face's colour is its reflectance over the visible, by the same functions the trace reflects light with
   (coatR, stackAmp, mirrorR); a metal's is its protected coating's; a doubling crystal's harmonic along its length
   is what the same crystal cut shorter would make (nlcConvert). Only a material's body colour is written down
   (BODY_LOOKS: what the stuff looks like to the eye, which the catalogue's infrared index does not say).
   ========================================================================== */
/* the eye's three colours as bands of the spectrum (centre, width, nm): the 3D view's own, as its chip sheen's */
const LOOK_BANDS = [[610, 45], [540, 40], [455, 30]];
/* a reflectance by wavelength, R(nm) from 0 to 1, as the red, green and blue it reflects */
export function spectrumRgb(R) {
  return LOOK_BANDS.map(([c, s]) => {
    let sum = 0, n = 0;
    for (let nm = 400; nm <= 700; nm += 10) { const d = (nm - c) / s, w = Math.exp(-0.5 * d * d); sum += w * Math.min(1, Math.max(0, R(nm))); n += w; }
    return sum / n;
  });
}
/* a mirror coating's metal as the colour it reflects */
export const metalRgb = metal => spectrumRgb(nm => mirrorR({ metal }, nm));
/* a coated face's reflectance seen from the air, at the cosine ci of the angle it is seen at: a layer stack by its
   layers at that angle (both polarisations, as room light is); any other coating as the trace has it, the same at
   every angle */
export function lookR(coat, mat, nm, ci) {
  const n = refIndex(mat, nm);
  if (coat && coat.mode === 'stack' && coat.layers && coat.layers.length) {
    const c = Math.min(1, Math.max(0.02, ci)), s = stackAmp(coat.layers, 1, n, c, nm, 's'), p = stackAmp(coat.layers, 1, n, c, nm, 'p');
    return 0.5 * (s[0] * s[0] + s[1] * s[1] + p[0] * p[0] + p[1] * p[1]);
  }
  return coatR(coat, 1, n, nm);
}
/* a coated face's look: its reflected colour at `steps` angles from square on (ci 1) to grazing, three numbers
   each, and whether it has a colour of its own to show (a stack or a band coating whose reflectance changes across
   the visible; a flat one, bare glass, a plain anti-reflection figure, has none) */
export function coatLook(coat, mat, steps = 8) {
  if (!coat || (coat.mode !== 'stack' && coat.mode !== 'band')) return null;
  if (coat.mode === 'stack' && !(coat.layers && coat.layers.length)) return null;
  const rgb = [];
  for (let k = 0; k < steps; k++) { const ci = 1 - k / steps; rgb.push(...spectrumRgb(nm => lookR(coat, mat, nm, ci))); }
  const hi = Math.max(...rgb), lo = Math.min(...rgb);
  return hi - lo > 0.004 ? { rgb, steps, top: hi } : null;
}
/* What a material looks like to the eye, where that is not plain clear glass. Silicon and germanium pass only the
   infrared: polished, they are grey mirrors (silicon the darker and bluer). Zinc selenide absorbs the blue and is a
   clear yellow-orange. Calcium fluoride is water-clear, without crown glass's green. */
export const BODY_LOOKS = {
  Silicon: { colour: '#565c68', metal: true },
  Germanium: { colour: '#787a7e', metal: true },
  ZnSe: { colour: '#f0a92e', opacity: 0.6 },
  CaF2: { colour: '#f1f5f6', opacity: 0.16 },
};
export const bodyLook = mat => (mat && BODY_LOOKS[mat.glass]) || null;
/* a silicon photodiode's face: its nitride anti-reflection film leaves the blue-violet it reflects most */
export const DIODE_FACE = { si: '#3a3f9e', s1223: '#3a3f9e' };
/* the visible part of a Lorentzian line (centre and full width, nm) as a colour: its red, green and blue scaled so the
   brightest is 1, and how much of it the eye sees (the brightest band's share, three times over, up to 1); null when
   none of it is visible */
export function gainGlow(centre, fwhm) {
  const rgb = spectrumRgb(nm => 1 / (1 + ((nm - centre) / (fwhm / 2)) ** 2)), top = Math.max(...rgb);
  return top < 0.02 ? null : { rgb: rgb.map(v => v / top), seen: Math.min(1, 3 * top) };
}
/* a fibre's jacket by its kind, as patch cables are sold: single-mode yellow, multimode orange, polarisation-
   maintaining blue */
export const JACKETS = { smf: '#f2c230', random: '#f2c230', mm: '#f08a24', pm: '#2f6fd0' };
/* The second harmonic along a doubling crystal, for a beam the trace noted through it (a lastTrace.nlc record):
   the watts of harmonic at n + 1 depths from the entry face to the exit, each what the crystal cut at that depth
   would give, with the same poling period and the same beam (its focus where it is). */
export function shgAlong(el, H, n = 12) {
  const out = [0];
  if (!el || !H || !H.r || !(H.r.P2 > 0)) return null;
  const L = el.nlLen, g = H.n > 1.01 ? 1 : H.r.n1;
  for (let k = 1; k <= n; k++) {
    const z = L * k / n, part = Object.assign({}, el, { nlLen: z, period: H.r.period });
    // the beam's q where it crosses the middle of the piece: (z − L) / 2 before the whole crystal's middle
    out.push(nlcConvert(part, H.P, H.nm, [H.q[0] + (z - L) / 2 / g, H.q[1]], H.n, H.cth).P2);
  }
  return out;
}
/* the finish of an opaque body (an imported STL or STEP part, a stock holder's piece) from its colour, so an imported
   mount and a stock one stand side by side as the same stuff: a near-black grey is black-anodised aluminium, a light
   grey ground steel, anything else its own colour in the same blasted, dyed finish. (White, l over 0.9, is no metal.) */
export function bodyFinish(colour) {
  const c = [1, 3, 5].map(i => parseInt(String(colour).slice(i, i + 2), 16) / 255), hi = Math.max(...c), lo = Math.min(...c), l = (hi + lo) / 2;
  if (hi - lo > 0.08) return 'dyed';
  return l < 0.25 ? 'black' : l > 0.65 && l < 0.9 ? 'steel' : 'dyed';
}
