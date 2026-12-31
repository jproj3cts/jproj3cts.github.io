import { C_NM_GHZ } from './rf.js';



export const fmtGHz = nm => { const f = C_NM_GHZ / nm; return f >= 1000 ? +(f / 1000).toPrecision(4) + ' THz' : +f.toPrecision(4) + ' GHz'; };

/* a wavelength as a readout says it: in nm, or for an RF beam as its frequency */
export const fmtWl = nm => nm > 1e5 ? fmtGHz(nm) : nm + ' nm';

export const fmtDbm = mw => mw > 0 ? (10 * Math.log10(mw)).toFixed(2) + ' dBm' : '\u2212\u221e dBm';

export const fmtTime = t => t >= 60 ? (+(t / 60).toPrecision(3)) + ' min' : t >= 1 ? (+t.toPrecision(3)) + ' s' : t >= 1e-3 ? (+(t * 1e3).toPrecision(3)) + ' ms' : t >= 1e-6 ? (+(t * 1e6).toPrecision(3)) + ' µs' : (+(t * 1e9).toPrecision(3)) + ' ns';

/* a figure to p significant figures, a dash where there is none (the analyses' tables) */
export const fmtSig = (v, p = 4) => v === null || v === undefined || !isFinite(v) ? '\u2014' : String(+(+v).toPrecision(p));
/* the same for a workspace's fields: blank where there is none, ∞ for an infinite one, and 0 under a floor */
export const fmtWs = (v, p = 6, zero = 0) => v === null || v === undefined ? '' : !isFinite(v) ? '\u221e' : Math.abs(v) < zero ? '0' : String(+(+v).toPrecision(p));

/* n places after the point, and a rounding's worth below 0 is 0: never -0.00 */
export const fmtFixed = (v, n) => (+v).toFixed(n).replace(/^-(?=0\.?0*$)/, '');

export function fmtNum(v) {
  if (v === null || v === undefined || !isFinite(v)) return '';
  // (a number typed with more figures than eight is shown as typed; one worked out, which runs on to the last bit, to eight)
  const s = +(+v).toPrecision(12);
  return String(Math.abs(s - v) <= 1e-15 * Math.abs(v) ? s : +(+v).toPrecision(8));
}
/* ...in a box, or beside one, a few characters wide: one under 1e-4 by its power of ten, as its noughts would be all that shows */
export const fmtBox = v => (v && Math.abs(v) < 1e-4 ? (+fmtNum(v)).toExponential() : fmtNum(v));
/* a value that moves in steps, to 5 figures or as many more as tell one step from the next */
export function fmtStep(v, step) {
  const s = Math.abs(step), top = Math.max(Math.abs(v), s), more = s > 0 && isFinite(s) ? Math.floor(Math.log10(top)) - Math.floor(Math.log10(s)) + 1 : 0;
  return String(+(+v).toPrecision(Math.min(15, Math.max(5, more))));
}

export function fmtFreq(hz) {
  if (!isFinite(hz)) return '∞';
  if (hz >= 1e9) return (+(hz / 1e9).toPrecision(4)) + ' GHz';
  if (hz >= 1e6) return (+(hz / 1e6).toPrecision(4)) + ' MHz';
  return (+(hz / 1e3).toPrecision(4)) + ' kHz';
}

/* lengths said beside one another: each in the unit fmtLen gives the largest of them (top) */
export function fmtLenAs(top) {
  const [k, u] = [[1e-3, 'm'], [1, 'mm'], [1e3, 'µm'], [1e6, 'nm']].find(q => fmtLen(top).endsWith(' ' + q[1])) || [1, 'mm'];
  return mm => (Math.abs(mm) < 1e-9 ? 0 : +(mm * k).toPrecision(4)) + ' ' + u;
}
export function fmtLen(mm) {
  if (!isFinite(mm)) return '∞';
  const a = Math.abs(mm);
  if (a < 1e-9) return '0 mm';
  if (a >= 1000) return (mm / 1000).toPrecision(4) + ' m';
  if (a >= 1 || a === 0) return (+mm.toPrecision(5)) + ' mm';
  if (a < 1e-3) return (+(mm * 1e6).toPrecision(4)) + ' nm';
  return (+(mm * 1000).toPrecision(4)) + ' µm';
}

export const fmtFs = v => { const a = Math.abs(v); return a >= 1e6 ? +(v / 1e6).toPrecision(4) + ' ns' : a >= 1e3 ? +(v / 1e3).toPrecision(4) + ' ps' : +v.toPrecision(4) + ' fs'; };

export const fmtFs2 = v => { const a = Math.abs(v); return a >= 1e6 ? +(v / 1e6).toPrecision(4) + ' ps²' : Math.abs(v) < 0.05 ? '0 fs²' : +v.toPrecision(4) + ' fs²'; };

export const fmtFs3 = v => { const a = Math.abs(v); return a >= 1e9 ? +(v / 1e9).toPrecision(4) + ' ps³' : Math.abs(v) < 0.5 ? '0 fs³' : +v.toPrecision(4) + ' fs³'; };

export const fmtW = v => v >= 1e6 ? +(v / 1e6).toPrecision(4) + ' MW' : v >= 1e3 ? +(v / 1e3).toPrecision(4) + ' kW' : v >= 1 ? +v.toPrecision(4) + ' W' : +(v * 1e3).toPrecision(4) + ' mW';

export const fmtJ = v => v >= 1e-6 ? +(v * 1e6).toPrecision(4) + ' µJ' : v >= 1e-9 ? +(v * 1e9).toPrecision(4) + ' nJ' : +(v * 1e12).toPrecision(4) + ' pJ';

export const fmtMw = v => {
  const a = Math.abs(v), [k, u] = a === 0 || !(a < 0.01) ? [1, 'mW'] : a >= 1e-5 ? [1e3, '\u00b5W'] : a >= 1e-8 ? [1e6, 'nW'] : [1e9, 'pW'];
  return (+(v * k).toPrecision(4)) + ' ' + u;
};

/* ---------- Cavities in the panels ----------
   Every cavity found shows as a card: in the bench overview, and in the panel of each
   element on its loop (so it pins like any panel) */
export const fmtHz = (v, more = 0) => { const a = Math.abs(v); return a >= 1e9 ? +(v / 1e9).toPrecision(4 + more) + ' GHz' : a >= 1e6 ? +(v / 1e6).toPrecision(4 + more) + ' MHz' : a >= 1e3 ? +(v / 1e3).toPrecision(4 + more) + ' kHz' : +v.toPrecision(3 + more) + ' Hz'; };
/* one of a list of frequencies, to as many figures as tell it from the rest: a 20 MHz tone and its neighbours a hertz away */
export const fmtHzApart = (f, all) => { let k = 0; while (k < 12 && all.some(g => g !== f && fmtHz(g, k) === fmtHz(f, k))) k++; return fmtHz(f, k); };

/* an irradiance in W/mm², as W/cm² with a prefix */
export function fmtIrr(v) {
  const w = v * 100;
  if (!(w > 0)) return '0 W/cm²';
  const [k, u] = w >= 1e6 ? [1e6, 'MW'] : w >= 1e3 ? [1e3, 'kW'] : w >= 1 ? [1, 'W'] : w >= 1e-3 ? [1e-3, 'mW'] : w >= 1e-6 ? [1e-6, 'µW'] : [1e-9, 'nW'];
  return (+(w / k).toPrecision(3)) + ' ' + u + '/cm²';
}

/* light added up along a line of sight, v in W/mm (irradiance times length): side-on through a beam, its power per mm across it */
export function fmtLine(v) {
  if (!(v > 0)) return '0 W/mm';
  const [k, u] = v >= 1e3 ? [1e3, 'kW'] : v >= 1 ? [1, 'W'] : v >= 1e-3 ? [1e-3, 'mW'] : v >= 1e-6 ? [1e-6, 'µW'] : v >= 1e-9 ? [1e-9, 'nW'] : [1e-12, 'pW'];
  return (+(v / k).toPrecision(3)) + ' ' + u + '/mm';
}

export const packText = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : '';

/* a number as typed or pasted: a decimal comma, commas between thousands (before a point), a typeset minus, its unit after it in
   mm, nm or degrees; null for anything else, so words or another unit are never read as a number */
export function typedNumber(text) {
  let t = String(text).trim().replace(/[\u2212\u2013]/g, '-').replace(/[\u00a0\u202f\u2009]/g, '').replace(/\s*(mm|nm|\u00b0|deg)$/i, '');
  t = /,.*\./.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t) && isFinite(+t) ? +t : null;
}
