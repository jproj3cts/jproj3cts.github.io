import { FILM_MATS } from './film-mats.js';

/* ==========================================================================
   A film's index at a wavelength
   A layer of a stack may say what it is made of (layer.mat): the name of a published film (core/film-mats.js), or a
   table of one's own, { name, nm, n, k } (k null for none). Its index n and absorption k are then read from that table
   at each wavelength: straight lines between the points, and beyond the table its end value, as the metals' are
   (core/metals.js); the page and the specification say when a coating reaches beyond (filmMatRange). A layer without
   mat has the one index, n, at every wavelength. core/coatings.js layerN is what the stack model asks.
   ========================================================================== */
const published = {}, ownRead = new WeakMap(), ownKept = new Map();
export const isFilmMat = m => typeof m === 'string' && Object.hasOwn(FILM_MATS, m);
const reads = t => ({ t, at: NaN, N: 1, K: 0, sin0: NaN, runs: false, ns: 0, np: 0, w: new Float64Array(4), wp: new Float64Array(4) });
/* what a material was last read at: { at (nm), N, K }, and what the stack works out from it once for all its layers
   (coatings.js). Read again only at another wavelength: a stack asks for the same few layer after layer */
export function filmAt(mat, nm) {
  let R;
  if (typeof mat === 'string') { R = published[mat]; if (!R) { if (!isFilmMat(mat)) return null; R = published[mat] = reads(FILM_MATS[mat]); } }
  else { R = ownRead.get(mat); if (!R) ownRead.set(mat, R = reads(mat)); }
  if (R.at === nm) return R;
  const { nm: x, n, k } = R.t, end = x.length - 1;
  let i = 0, u = 0;
  if (nm >= x[end]) { i = end - 1; u = 1; }
  else if (nm > x[0]) { let j = end; while (j - i > 1) { const m = (i + j) >> 1; if (x[m] <= nm) i = m; else j = m; } u = (nm - x[i]) / (x[j] - x[i]); }
  R.N = n[i] + (n[i + 1] - n[i]) * u; R.K = k ? k[i] + (k[i + 1] - k[i]) * u : 0;
  R.at = nm; R.sin0 = NaN;
  return R;
}
/* a table of one's own, tidied: at least two wavelengths (nm), in order, each once, up to MAT_ROWS; null for what is no
   table. The same table is the same object wherever it is met, so two layers of it are seen to be one material */
export const MAT_ROWS = 400;
export function normFilmMat(m) {
  if (isFilmMat(m)) return m;
  if (!m || typeof m !== 'object' || !Array.isArray(m.nm) || !Array.isArray(m.n)) return null;
  const rows = m.nm.map((v, i) => [+v, +m.n[i], Array.isArray(m.k) ? +m.k[i] || 0 : 0]).filter(r => r[0] >= 10 && r[0] <= 1e6 && r[1] >= 0.05 && r[1] <= 10 && r[2] >= 0 && r[2] <= 20)
    .sort((a, b) => a[0] - b[0]).filter((r, i, all) => !i || r[0] > all[i - 1][0]).slice(0, MAT_ROWS);
  if (rows.length < 2) return null;
  const out = { name: String(m.name || 'My film').slice(0, 40), nm: rows.map(r => r[0]), n: rows.map(r => r[1]), k: rows.some(r => r[2] > 0) ? rows.map(r => r[2]) : null };
  const key = JSON.stringify(out);
  if (!ownKept.has(key)) { if (ownKept.size > 200) ownKept.clear(); ownKept.set(key, Object.freeze(out)); }
  return ownKept.get(key);
}
/* a table from pasted text or a CSV: a line a wavelength, its n and, if there is one, its k, between commas, semicolons,
   tabs or spaces; lines without numbers (a heading) passed over. Wavelengths all under 30 are micrometres. { mat } or
   { why } */
export function readMatText(text, name) {
  const rows = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean)
    .map(l => (/[;\t]/.test(l) ? l.split(/\s*[;\t]\s*/).map(v => v.replace(/^(-?\d+),(\d+)$/, '$1.$2')) : l.split(/[\s,]+/)).filter(v => v !== '').map(Number)).filter(r => r.length >= 2 && r.every(isFinite));
  if (rows.length < 2) return { why: 'No table there: give a line for each wavelength (nm), its n and, if you have it, its k' };
  if (rows.length > MAT_ROWS) return { why: 'That table has ' + rows.length + ' wavelengths; up to ' + MAT_ROWS + ' are kept. Give fewer' };
  const um = rows.every(r => r[0] < 30) ? 1000 : 1, bad = rows.find(r => !(r[0] * um >= 10 && r[0] * um <= 1e6 && r[1] >= 0.05 && r[1] <= 10 && !(r[2] < 0) && !(r[2] > 20)));
  if (bad) return { why: 'The line ' + bad.join(', ') + ' is not a wavelength, an index from 0.05 to 10 and a k from 0 to 20' };
  if (new Set(rows.map(r => r[0])).size < rows.length) return { why: 'A wavelength is given twice there' };
  return { mat: normFilmMat({ name, nm: rows.map(r => +(r[0] * um).toPrecision(9)), n: rows.map(r => r[1]), k: rows.map(r => r[2] || 0) }) };
}
/* whether it absorbs anywhere from lo to hi (nm) */
export function filmMatAbsorbs(m, lo, hi) {
  const t = typeof m === 'string' ? FILM_MATS[m] : m;
  return !!t && !!t.k && (filmAt(m, lo).K > 0 || filmAt(m, hi).K > 0 || t.k.some((k, i) => k > 0 && t.nm[i] > lo && t.nm[i] < hi));
}
/* where its figures are from, in words: the paper, how the film was made and the wavelengths; one's own table says so */
export function filmMatSource(m) {
  const t = FILM_MATS[m], r = filmMatRange(m).map(v => Math.round(v)).join('\u2013') + ' nm';
  return t ? t.ref + (t.crystal ? '. This is ' : '. The film was ') + t.made + '. ' + r + '.' : 'a table of your own, ' + r + '.';
}
export const filmMatCrystal = m => isFilmMat(m) && !!FILM_MATS[m].crystal;
export const filmMatName = m => (typeof m === 'string' ? m : m.name);
/* the wavelengths a film's table runs over, [lo, hi] nm */
export const filmMatRange = m => { const t = typeof m === 'string' ? FILM_MATS[m] : m; return [t.nm[0], t.nm[t.nm.length - 1]]; };
/* two layers of one material, metals by name, films by what they are made of, the rest by their index */
const matText = m => (m && typeof m === 'object' ? JSON.stringify(m) : m);
export const sameFilm = (a, b) => (a.metal || b.metal ? a.metal === b.metal : a.mat || b.mat ? a.mat === b.mat || matText(a.mat) === matText(b.mat) : a.n === b.n);
