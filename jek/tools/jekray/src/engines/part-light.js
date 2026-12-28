import { project } from '../state/project.js';
import { lastTrace, sourceLines } from './trace.js';

/* the wavelengths whose light reaches a part (from the last trace); none reaching it, the bench's sources', and
   whether any reaches it */
const lasersBy = el => { const all = project.elements.filter(e => e.type === 'source'), here = all.filter(e => e.bench === el.bench); return here.length ? here : all; };      // (its own tab's, where it has any)
export function partNms(el) {
  const hit = lastTrace.touched && lastTrace.touched[el.id] ? [...lastTrace.touched[el.id]].map(v => +v.toFixed(2)).sort((a, b) => a - b) : [];
  const wls = hit.length ? [...new Set(hit)] : [...new Set(lasersBy(el)
    .flatMap(e => sourceLines(e)).map(v => +v.toFixed(2)))];
  if (!wls.length) wls.push(587.6);
  return { wls, lit: hit.length > 0 };
}
/* the one a figure of the part is given at (a lens's focal length): of the light that reaches it, the bench's first
   source's if its is there, or the shortest; with no light on it, the first source's */
export function partNm(el) {
  const { wls, lit } = partNms(el), at = lasersBy(el).map(e => e.wavelength);
  return lit ? at.find(v => wls.includes(+v.toFixed(2))) ?? wls[0] : at[0] ?? 587.6;
}
