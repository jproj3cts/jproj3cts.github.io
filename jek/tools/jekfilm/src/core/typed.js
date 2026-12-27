/* ==========================================================================
   A number as people type it: with a decimal point or a decimal comma (183,5), its thousands apart (1 000, thin and
   no-break spaces too, or 1,064.5), a minus of either kind, and its unit after it (1.064 µm in a box of nm is 1064).
   A single comma before three digits is not guessed at: 1,064 is 1064 to one person and 1.064 to another.
   unit: the box's own ('nm', '%', '°', 'runs', or '' for a plain number). Gives { v }, or { why } it was not taken.
   ========================================================================== */
const LENGTHS = { nm: 1, 'µm': 1000, um: 1000, micron: 1000, microns: 1000, mm: 1e6, 'å': 0.1 };
const TYPED_UNITS = { nm: LENGTHS, '%': { '%': 1, percent: 1 }, '°': { '°': 1, deg: 1, degree: 1, degrees: 1 }, runs: { run: 1, runs: 1 } };
/* whether a text, pasted from a column or a row of cells, holds more than one of them: a tab or a new line with something on either side */
export const severalNumbers = text => /\S[^\S\t\r\n]*[\t\r\n\v\f\u2028\u2029]\s*\S/.test(String(text));
export function typedNumber(text, unit = '') {
  if (severalNumbers(text)) return { why: '“' + String(text).trim().split(/\s*[\t\r\n\v\f\u2028\u2029]\s*/).slice(0, 3).join(' | ') + '” is more than one number: put in one at a time' };
  const t = String(text).normalize('NFC').replace(/[−–]/g, '-').replace(/\u03bc/g, 'µ').replace(/[\s\u2000-\u200b\u202f\u2060]+/g, ' ').trim();
  if (t === '') return { why: 'the box was empty' };
  const m = /^([+-]? ?[\d., ]*\d[.,]?(?:e[+-]?\d+)?) ?(.*)$/i.exec(t), said = '“' + t + '” ';
  if (!m) return { why: said + 'is not a number' };
  let n = m[1].replace(/^([+-]) /, '$1'), scale = 1;
  const after = m[2].toLowerCase();
  if (after) {
    scale = (TYPED_UNITS[unit] || {})[after];
    if (!scale) return { why: said + (/^[a-zµå°%]+$/.test(after) && !/^e/.test(after) ? unit ? 'is not in ' + unit : 'is not a plain number' : 'is not a number') };
  }
  if (/^[+-]?\d{1,3}( \d{3})+(?![\d ])/.test(n)) n = n.replace(/ /g, '');
  if (/^[+-]?[1-9]\d{0,2},\d{3}$/.test(n)) return { why: said + 'could be ' + n.replace(',', '') + ' or ' + n.replace(',', '.') + ', so type it without the comma' };
  if (/^[+-]?\d{1,3}(,\d{3})+\.\d*$/.test(n) || /^[+-]?\d{1,3}(,\d{3}){2,}$/.test(n)) n = n.replace(/,/g, '');
  else if (/^[+-]?\d{1,3}(\.\d{3})+,\d*$/.test(n)) n = n.replace(/\./g, '').replace(',', '.');
  else if (!n.includes('.')) n = n.replace(',', '.');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(n) || !isFinite(+n)) return { why: said + 'is not a number' };
  return { v: scale === 1 ? +n : +(+n * scale).toPrecision(12) };
}
/* a figure with its unit: 550 nm, 45°, 5% */
export const withUnit = (v, unit) => +(+v).toPrecision(9) + (!unit || unit === '%' || unit === '°' ? '' : ' ') + (unit || '');
/* why a number typed (v, as text) cannot be what the box is for, in words; nothing when it can. within: [the least, the most] it can be;
   whole: a number of things. The least is said rounded up and the most down, so that what is said would be taken */
export function typedOutside(text, v, within = [], unit = '', whole = unit === 'runs') {
  const [least = -Infinity, most = Infinity] = within, said = '“' + String(text).trim() + '” ', near = (x, way) => { if (String(+x.toPrecision(4)) === String(x)) return x; const k = 10 ** (2 - Math.floor(Math.log10(Math.abs(x)))); return way(x * k) / k; };
  if (v < least) return said + 'is too small: the least is ' + withUnit(near(least, Math.ceil), unit);
  if (v > most) return said + 'is too large: the most is ' + withUnit(near(most, Math.floor), unit);
  return whole && v !== Math.round(v) ? said + 'is not a whole number' : '';
}
