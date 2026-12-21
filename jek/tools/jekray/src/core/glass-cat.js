import { CATALOG } from './glass-catalog.js';

/* ==========================================================================
   The makers' catalogues (glass-catalog.js), read: a glass's index, where its formula is fitted,
   and the search by name. Its own module so that JEKfilm takes the catalogues without the rest
   of core/glass.js.
   ========================================================================== */

/* the makers, in the catalogue's order */
export const CATALOG_MAKERS = ['Schott', 'Ohara', 'Hoya', 'CDGM', 'Sumita', 'Hikari'];
/* refractiveindex.info's formulas: 1 and 2 are Sellmeier (the resonances as wavelengths, or
   squared), 3 a polynomial in powers of the wavelength (Hoya's and Sumita's, and some of Ohara's
   and Hikari's). The formula is used as it stands at any wavelength: outside its range it is
   extrapolated, never clamped, and the panels say so (catalogRange). */
export function catalogIndex(row, um) {
  const f = row[1], c = row.slice(6), l2 = um * um;
  let n2;
  if (f === 3) { n2 = c[0]; for (let i = 1; i < c.length - 1; i += 2) n2 += c[i] * Math.pow(um, c[i + 1]); }
  else { n2 = 1 + c[0]; for (let i = 1; i < c.length - 1; i += 2) { const C = f === 1 ? c[i + 1] * c[i + 1] : c[i + 1]; n2 += c[i] * l2 / (l2 - C); } }
  return Math.sqrt(Math.max(1, n2));
}
/* where a catalogue glass's formula is fitted, in nm: [lo, hi], or null for a name not in the catalogues */
export function catalogRange(key) {
  const r = CATALOG[key];
  return r && r[5] > r[4] ? [+(r[4] * 1000).toPrecision(6), +(r[5] * 1000).toPrecision(6)] : null;
}
/* a catalogue glass's index at nm, by its key; NaN for a name not in the catalogues */
export const catalogN = (key, nm) => (CATALOG[key] ? catalogIndex(CATALOG[key], nm / 1000) : NaN);
/* the catalogue glasses whose names hold q (case, spaces, underscores and dashes aside), with their makers */
export function catalogFind(q) {
  const t = String(q || '').toUpperCase().replace(/[\s_-]+/g, ''), out = [];
  for (const k of Object.keys(CATALOG)) if (!t || k.toUpperCase().replace(/[\s_-]+/g, '').includes(t)) out.push([k, CATALOG[k][0]]);
  return out;
}
/* a catalogue glass's key from a name as typed: as it is, or with case, spaces, underscores and dashes aside; null if none */
export function catalogKey(name) {
  if (!name) return null;
  if (CATALOG[name]) return String(name);
  const t = String(name).toUpperCase().replace(/[\s_-]+/g, '');
  for (const k of Object.keys(CATALOG)) if (k.toUpperCase().replace(/[\s_-]+/g, '') === t) return k;
  return null;
}
/* a glass's range in words, to the nanometre, for a picker or a note: "365–2058 nm" */
export const rangeWords = r => (r ? Math.round(r[0]) + '\u2013' + Math.round(r[1]) + ' nm' : '');
