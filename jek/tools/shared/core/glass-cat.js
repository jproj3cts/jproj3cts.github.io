import { CATALOG } from './glass-catalog.js';
import { TRANS, TRANS_MM, TRANS_WL } from './glass-trans.js';

/* ==========================================================================
   The makers' catalogues (glass-catalog.js, glass-trans.js), read: a glass's index, where its
   formula is fitted, what it absorbs, and the search by name. Its own module so that JEKfilm takes the catalogues without the rest
   of core/glass.js.
   ========================================================================== */

/* the makers, in the catalogue's order */
export const CATALOG_MAKERS = ['Schott', 'Ohara', 'Hoya', 'CDGM', 'Sumita', 'Hikari'];
/* refractiveindex.info's formulas: 1 and 2 are Sellmeier (the resonances as wavelengths, or
   squared), 3 a polynomial in powers of the wavelength (Hoya's and Sumita's, and some of Ohara's
   and Hikari's). The formula is used as it stands at any wavelength: outside its range it is
   extrapolated, never clamped, and the panels say so (catalogRange). Where that gives no index at all (n squared under
   0, past one of the glass's own resonances) it is 1, or with bare, not a number. */
export function catalogIndex(row, um, bare) {
  const f = row[1], c = row.slice(6), l2 = um * um;
  let n2;
  if (f === 3) { n2 = c[0]; for (let i = 1; i < c.length - 1; i += 2) n2 += c[i] * Math.pow(um, c[i + 1]); }
  else { n2 = 1 + c[0]; for (let i = 1; i < c.length - 1; i += 2) { const C = f === 1 ? c[i + 1] * c[i + 1] : c[i + 1]; n2 += c[i] * l2 / (l2 - C); } }
  return Math.sqrt(bare && !(n2 > 0) ? NaN : Math.max(1, n2));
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

/* ---------- What a glass absorbs ----------
   A maker prints a glass's internal transmittance T at a thickness d: what is left of the light after d mm of the glass,
   its faces' reflections not counted. By Beer and Lambert's law that is one coefficient at each wavelength,
   alpha = -ln(T) / d per mm, whatever the thickness it was printed at. Between two wavelengths ln(alpha) runs straight:
   a glass's edges rise as exponentials, and left out one at a time, the tables' own values come back closest that way
   (against a straight alpha or a straight T). Where one of the two is printed as no loss, alpha runs straight.
   Before the table's first wavelength and past its last there is no value. */
const transRead = new Map();
function transTable(key) {
  if (transRead.has(key)) return transRead.get(key);
  let t = null;
  if (Object.hasOwn(TRANS, key)) {
    const [s, ...own] = TRANS[key].split(' '), dig = c => { const x = c.charCodeAt(0); return x < 58 ? x - 48 : x < 91 ? x - 55 : x - 61; }, two = i => 62 * dig(s[2 * i]) + dig(s[2 * i + 1]);
    const wl = TRANS_WL[two(0)].split(' ').map(Number);
    let q = 0;
    t = { wl, a: wl.map((nm, i) => { const v = two(i + 1); return v === 3843 ? 4e6 * Math.PI * own[q++] / nm : -Math.log(1 - (v % 1000) / 1000) / TRANS_MM[Math.floor(v / 1000)]; }) };
  }
  transRead.set(key, t);
  return t;
}
/* the wavelengths a glass's transmission table runs over, in nm: [lo, hi], or null for a glass with none */
export function transRange(key) { const t = transTable(key); return t ? [t.wl[0], t.wl[t.wl.length - 1]] : null; }
/* the share of the light's power a glass absorbs per mm at nm; null where its maker's table holds none */
export function glassAlpha(key, nm) {
  const t = transTable(key);
  if (!t) return null;
  const { wl, a } = t, n = wl.length - 1;
  if (!(nm >= wl[0] * (1 - 1e-9) && nm <= wl[n] * (1 + 1e-9))) return null;
  let lo = 0, hi = n;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (wl[m] <= nm) lo = m; else hi = m; }
  if (!n) return a[0];
  const u = Math.min(1, Math.max(0, (nm - wl[lo]) / (wl[hi] - wl[lo])));
  return a[lo] > 0 && a[hi] > 0 ? a[lo] * Math.pow(a[hi] / a[lo], u) : a[lo] + u * (a[hi] - a[lo]);
}
