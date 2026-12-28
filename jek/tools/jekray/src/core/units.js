/* ---------- A number typed with its unit ----------
   "50 MHz", "20k", "1.5G" or "300 mV" in a number box whose own unit is known: the number that box takes. The rest of the
   entry is read first as a unit of the box's own kind (in a box in mm, "5 m" is metres), and only then as a prefix alone
   ("300 m" in a box in V is millivolts). What does not fit is refused with why, never guessed at. */
const UNIT_PREFIX = { f: 1e-15, p: 1e-12, n: 1e-9, '\u00b5': 1e-6, m: 1e-3, '': 1, k: 1e3, M: 1e6, G: 1e9, T: 1e12 };
// each unit that takes a prefix, and those of a kind that are not its powers of ten
const UNIT_PLAIN = ['m', 'Hz', 's', 'V', 'A', 'W', '\u03a9', 'F', 'H', 'K', 'J', 'eV', 'T', 'Pa', 'bar', 'g', 'rad', 'N', 'C'];
const UNIT_OTHER = { cm: ['m', 0.01], in: ['m', 0.0254], '\u00c5': ['m', 1e-10], min: ['s', 60], h: ['s', 3600], '\u00b0': ['rad', Math.PI / 180], 'm\u00b0': ['rad', Math.PI / 180e3], G: ['T', 1e-4] };
const UNIT_SAME = { deg: '\u00b0', degrees: '\u00b0', '\u00ba': '\u00b0', mdeg: 'm\u00b0', ohm: '\u03a9', ohms: '\u03a9', hz: 'Hz', khz: 'kHz', ghz: 'GHz', thz: 'THz', KHz: 'kHz', KHZ: 'kHz', HZ: 'Hz', MHZ: 'MHz', GHZ: 'GHz', Ghz: 'GHz', Mhz: 'MHz', Khz: 'kHz', sec: 's', v: 'V', mv: 'mV', w: 'W', mw: 'mW', NM: 'nm', MM: 'mm', kohm: 'k\u03a9' };
const tidyUnit = u => { u = u.trim().replace(/[\u03bc]|^u(?=[A-Za-z\u03a9])/g, '\u00b5').replace(/\^2/g, '\u00b2').replace(/\^3/g, '\u00b3').replace(/\s*\/\s*/g, '/').replace(/sqrt\(?Hz\)?|rtHz/, '\u221aHz'); return UNIT_SAME[u] || u; };
/* a unit as { of: what it measures, k: how many of its base it is }; null for one not known here. One over another
   ("nV/\u221aHz") and a power ("mm\u00b2") are read by their first part */
function unitOf(u) {
  const m = /^([^/\u00b2\u00b3]+)([\u00b2\u00b3]?)(\/.*)?$/.exec(u);
  if (!m) return null;
  const pow = m[2] === '\u00b2' ? 2 : m[2] === '\u00b3' ? 3 : 1, rest = (m[2] || '') + (m[3] || ''), is = (of, k) => ({ of: of + rest, k: k ** pow });
  if (UNIT_OTHER[m[1]]) return is(...UNIT_OTHER[m[1]]);
  for (const b of UNIT_PLAIN) if (m[1].endsWith(b)) { const p = m[1].slice(0, -b.length); if (p in UNIT_PREFIX) return is(b, UNIT_PREFIX[p]); }
  return null;
}
/* the unit in a setting's label: "Radius (mm)", "Time span (s; 0: auto)"; '' for none that can be typed */
export function labelUnit(label) {
  for (const m of [...String(label || '').matchAll(/\(([^()]*(?:\([^()]*\))?[^()]*)\)/g)].reverse()) { const u = tidyUnit(m[1].split(/[;,]/)[0]); if (u === '%' || u === 'dB' || u === 'dBm' || u === '\u00b0C' || unitOf(u)) return u; }
  return '';
}
const QUANTITY = /^([+\-\u2212]?(?:\d+\.?\d*|\.\d+)(?:[eE][+\-]?\d+)?)\s*([^\d\s.,+\-\u2212][^,]*)$/;
const unitKnown = u => u === '%' || u === 'dB' || u === 'dBm' || u === '\u00b0C' || !!unitOf(u);
/* text read as a number and a unit, for a box in `unit` ('' for one with none): { v }, { why }, or null where it is not
   one (a word, a comma) */
export function readQuantity(text, unit) {
  const m = QUANTITY.exec(text.trim());
  if (!m) return null;
  const n = Number(m[1].replace('\u2212', '-')), raw = m[2].trim(), u = tidyUnit(raw), own = unit ? unitOf(unit) : null, as = k => ({ v: +(n * k).toPrecision(12) });
  if (unit && u === unit) return as(1);
  if (/^mhz$/.test(raw)) return { why: 'Write MHz (mega) or mHz (milli)' };
  const typed = unitOf(u);
  if (typed && own && typed.of === own.of) return as(typed.k / own.k);
  // (a prefix alone, of the box's own unit; k, M and G of a length say too little: in mm or in m?)
  const p = raw === 'K' ? 'k' : /^[u\u03bc]$/.test(raw) ? '\u00b5' : raw;
  if (p && p in UNIT_PREFIX) {
    if (own && own.of === 'm' && UNIT_PREFIX[p] > 1) return { why: 'Give the unit too, as in 2 mm' };
    if (own || !unit) return as(UNIT_PREFIX[p] / (own ? own.k : 1));
  }
  if (!unitKnown(u)) return null;
  return { why: unit ? raw + ' does not fit: this is in ' + unit : 'This has no unit: type the number alone' };
}
/* a value stepped by hand (Alt with the up or down arrow): by one in its second figure, 50 to 51, 0.5 to 0.51, 1200 to 1300 */
export function stepped(v, up) {
  if (!v || !isFinite(v)) return up ? 1 : -1;
  const a = Math.abs(v), out = up === v > 0, p = Math.floor(Math.log10(a) + 1e-9), at = Math.abs(a / 10 ** p - 1) < 1e-9;
  const s = 10 ** (p - (at && !out ? 2 : 1));                    // (down from 10: 9.9)
  return +((Math.round(v / s) + (up ? 1 : -1)) * s).toPrecision(12);
}
