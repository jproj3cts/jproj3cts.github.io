import { MAT_ROWS, normFilmMat } from '../../../shared/core/film-index.js';
import { typedNumber } from './typed.js';

/* ==========================================================================
   A film's table as people have it: pasted, or read from a CSV. A line a wavelength: the wavelength, its n and, if there is
   one, its k. The numbers are read as those typed in a box (core/typed.js), so 2,15 is 2.15 where the columns are apart by a
   semicolon, a tab or spaces. Between commas, 400,2,15 is n 2 and k 15 or n 2.15: such a table is refused, unless a
   point somewhere in it, and as many columns in every line, show that its commas are between them. 1,064 is by the other numbers of the table, and
   an index or a k, which are never in thousands, are the decimal. Wavelengths all under 30 are micrometres.
   Gives { mat, left }, left the lines not read ([{ line (from 1), text }], a heading among them), or { why }.
   ========================================================================== */
const COMMA_3 = /^[+-]?[1-9]\d{0,2},\d{3}$/, FIGURES = /^[\d.,;+\-\u2212\seE]+$/;
/* a line's cells and what is between them */
function cellsOf(t) {
  const by = /[;\t]/.test(t) ? ';' : !t.includes(',') || (/\s/.test(t) && !/,\s|\s,/.test(t)) ? ' ' : ',';
  const cells = t.split(by === ';' ? /[;\t]/ : by === ' ' ? /\s+/ : ',').map(c => c.trim());
  while (cells.length > 2 && cells.at(-1) === '') cells.pop();
  return { by, cells };
}
export function readMatText(text, name) {
  const lines = String(text || '').split(/\r\n|\r|\n/).map((t, i) => ({ line: i + 1, text: t.trim() })).filter(l => l.text).map(l => ({ ...l, ...cellsOf(l.text) }));
  const figures = lines.filter(l => FIGURES.test(l.text)), points = figures.some(l => l.text.includes('.')), said = l => 'line ' + l.line + ', “' + l.text.slice(0, 40) + '”,';
  const commas = figures.some(l => l.by !== ',' && l.cells.some(c => c.includes(',') && !COMMA_3.test(c))), least = Math.min(...figures.filter(l => l.by === ',').map(l => l.cells.length));
  const unsure = figures.find(l => l.by === ',' && l.cells.length > 2 && !l.text.includes('.') && (!points || l.cells.length > least));
  if (unsure) return { why: 'In ' + said(unsure) + ' a comma could be between two columns or be a decimal comma. Put a semicolon, a tab or a space between the columns' };
  // (one cell: a comma before three digits is the decimal of an n or a k, and of a wavelength where the table's others show it)
  const read = (c, col) => typedNumber(!COMMA_3.test(c) ? c : col || (commas && !points) ? c.replace(',', '.') : points && !commas ? c.replace(',', '') : c, col ? '' : 'nm');
  const rows = [], left = [];
  for (const l of lines) {
    const got = l.cells.map(read);
    if (got.length > 1 && got.every(g => !g.why)) {
      if (got.length > 3) return { why: 'In ' + said(l) + ' there are ' + got.length + ' numbers: give the wavelength, n and, if you have it, k' };
      rows.push({ ...l, r: got.map(g => g.v) });
    } else {
      if (COMMA_3.test(l.cells[0]) && got[0].why && got.slice(1).some(g => !g.why)) return { why: 'In ' + said(l) + ' ' + got[0].why.replace('type it', 'give it') };
      left.push({ line: l.line, text: l.text });
    }
  }
  if (rows.length < 2) return { why: 'No table there: give a line for each wavelength (nm), its n and, if you have it, its k' + (left.some(l => /^\d/.test(l.text)) ? '. ' + leftWords(left) : '') };
  if (rows.length > MAT_ROWS) return { why: 'That table has ' + rows.length + ' wavelengths; up to ' + MAT_ROWS + ' are kept. Give fewer' };
  const um = rows.every(({ r }) => r[0] < 30) ? 1000 : 1, bad = rows.find(({ r }) => !(r[0] * um >= 10 && r[0] * um <= 1e6 && r[1] >= 0.05 && r[1] <= 10 && !(r[2] < 0) && !(r[2] > 20)));
  if (bad) return { why: said(bad).replace(/^l/, 'L') + ' is not a wavelength, an index from 0.05 to 10 and a k from 0 to 20' };
  const twice = rows.find((q, i) => rows.findIndex(o => o.r[0] === q.r[0]) < i);
  if (twice) return { why: 'A wavelength is given twice there: ' + said(rows.find(o => o.r[0] === twice.r[0])).replace(/,$/, '') + ' and ' + said(twice).replace(/,$/, '') };
  return { mat: normFilmMat({ name, nm: rows.map(({ r }) => +(r[0] * um).toPrecision(9)), n: rows.map(({ r }) => r[1]), k: rows.map(({ r }) => r[2] || 0) }), left };
}
/* the lines not read, by their numbers and what is on them */
export function leftWords(left) {
  const some = left.slice(0, 3).map(l => l.line + ' (“' + l.text.slice(0, 40) + (l.text.length > 40 ? '…' : '') + '”)'), more = left.length - some.length;
  return left.length ? (left.length > 1 ? 'Lines ' : 'Line ') + (more ? some.join(', ') + ' and ' + more + ' more' : some.join(', ').replace(/, (?=\d+ \(“[^”]*”\)$)/, ' and ')) + (left.length > 1 ? ' were' : ' was') + ' left out' : '';
}
