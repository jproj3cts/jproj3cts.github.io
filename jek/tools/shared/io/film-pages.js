import { layerK, layerN, qwot } from '../core/coatings.js';
import { FILM_TARGETS, coatedAt, filmCurvesQ, filmSpec, indexNotes, layerMaterial, noFigures, subLabelOf, subNoIndex, thickFringes } from '../core/film.js';
import { MAKE_DURABILITY, drawingNote, limText, makeLimits, meanAngles, mediumText, noSide, runsKnown, runsShare, specNum, splitPols, suggestedLimits, unjudgedWords } from '../core/film-make.js';

/* ==========================================================================
   The coating specification: what a coater needs, the coating and the substrate it is on and no more, as a PDF of A4
   pages, two for a short stack and as many as its layers need for a long one. The app supplies the drawing context. Page 1 is the order: the coating and its substrate, the performance it is
   accepted against, reflectance and transmittance (with the design's own value beside each limit), durability, how it
   is checked, and the note for the part's drawing. With no limit given nothing is ordered of its performance: the page says so, and has what the
   design gives, for information. The design behind it follows from page 2: the layers (material, index, physical and optical thickness),
   the reflectance across the band and against the angle, the transmittance too where a limit on it is ordered, and the tolerance run when there is one for this design.
   The pages alone, from the coating and what is given with it (o: date, tol a tolerance run, yield its yield), so JEKray
   builds the same pages for a coated lens face (Make the part). Saving them is JEKfilm's io/film-spec.js.
   ========================================================================== */
/* whether a limit, or a figure, is on a mean */
const isMean = r => /mean/.test(r.key);
const FP_W = 595, FP_H = 842, FP_M = 48, FP_INK = '#1a1a1a', FP_SOFT = '#666', FP_RULE = '#cfcfcf';
function stext(g, t, x, y, o) {
  o = o || {};
  g.font = (o.bold ? '600 ' : '') + (o.size || 9) + 'px ' + (o.mono ? 'Courier, monospace' : 'Helvetica, Arial, sans-serif');
  g.fillStyle = o.ink || FP_INK; g.textAlign = o.align || 'left'; g.textBaseline = 'alphabetic';
  g.fillText(String(t), x, y);
}
/* how wide a line of writing is, from the standard fonts' own widths (Helvetica's by kind of letter, a little over; every
   letter of Courier is 0.6 of its size): the pages are laid out without a canvas to measure on */
const FP_WIDE = [[/[ \u00a0.,:;'|!ijlI()[\]·/]/, 0.34], [/[frt-]/, 0.36], [/[α-ω≤≥]/, 0.61], [/[mM%]/, 0.89], [/[wW]/, 0.95], [/[ABCDEFGHKNOPQRSTUVXYZ&]/, 0.78], [/[ -?[-~–°“”‘’]/, 0.6]];
// (Greek letters and ≤ are the Symbol font's: io/pdf.js)
const swide = (t, o) => { t = String(t); return (o.size || 9) * (o.bold ? 1.04 : 1) * (o.mono ? 0.6 * t.length : [...t].reduce((w, c) => w + (FP_WIDE.find(q => q[0].test(c)) || [0, 1.02])[1], 0)); };
/* t on as many lines as it takes to keep within w, a word longer than a line broken where it must be, and ≤ or ≥ kept with what follows it */
function sfit(t, w, o) {
  const out = []; let line = '';
  for (let word of String(t).replace(/([≤≥]) /g, '$1\u00a0').split(' ')) {
    if (line && swide(line + ' ' + word, o) <= w) { line += ' ' + word; continue; }
    if (line) out.push(line);
    while (swide(word, o) > w && word.length > 1) { let n = 1; while (swide(word.slice(0, n + 1), o) <= w) n++; out.push(word.slice(0, n)); word = word.slice(n); }
    line = word;
  }
  out.push(line);
  return out.map(l => l.replace(/\u00a0/g, ' '));
}
const swrap = (t, n) => sfit(t, 0.6 * n, { size: 1, mono: true });
/* the pages as they are laid out: g the one being drawn on, y where its next line goes; what does not fit above the
   footer goes on a page more, under the same title (sroom). The footers are written last, when the count is known */
const FP_FOOT = 796;
function spage(pg, title, more) {
  const g = pg.g = new pg.Context(FP_W, FP_H, { plain: true, symbols: true });
  pg.all.push(g); pg.y = 108; pg.title = title;
  g.fillStyle = '#fff'; g.fillRect(0, 0, FP_W, FP_H);
  stext(g, title + (more ? ', continued' : ''), FP_M, 56, { size: 16, bold: true });
  // (a long name smaller, on two lines; what is still over is cut, and said to be)
  if (swide(pg.name, { size: 10 }) <= FP_W - 2 * FP_M) stext(g, pg.name, FP_M, 74, { size: 10, ink: FP_SOFT });
  else { const L = sfit(pg.name, FP_W - 2 * FP_M - 8, { size: 8 }); L.slice(0, 2).forEach((t, k) => stext(g, t + (k && L.length > 2 ? '…' : ''), FP_M, 69 + 9.5 * k, { size: 8, ink: FP_SOFT })); }
  stext(g, pg.date, FP_W - FP_M, 56, { size: 8.5, ink: FP_SOFT, align: 'right' });
  g.strokeStyle = FP_INK; g.lineWidth = 0.8; g.beginPath(); g.moveTo(FP_M, 84); g.lineTo(FP_W - FP_M, 84); g.stroke();
}
function sfeet(pg) {
  pg.all.forEach((g, i) => {
    stext(g, 'Designed in the JEKray Coating designer (jeksys.net). Theoretical performance from the thin-film model and the indices listed.', FP_M, FP_H - 30, { size: 7, ink: FP_SOFT });
    stext(g, 'Page ' + (i + 1) + ' of ' + pg.all.length, FP_W - FP_M, FP_H - 30, { size: 7, ink: FP_SOFT, align: 'right' });
  });
  return pg.all;
}
/* room for h more below y, on this page or a new one; whether it is a new one */
function sroom(pg, h) { if (pg.y + h <= FP_FOOT) return false; spage(pg, pg.title, true); return true; }
/* a heading, kept with the first of what is under it (keep) */
const shead = (pg, t, keep = 40) => { sroom(pg, 24 + keep); pg.y += 8; stext(pg.g, t, FP_M, pg.y, { size: 11, bold: true }); pg.y += 16; };
const spara = (pg, t) => { for (const ln of swrap(t, 104)) { sroom(pg, 0); stext(pg.g, ln, FP_M, pg.y, { size: 8.5 }); pg.y += 12; } };
/* a table: cols [{ label, w, align, mono }], rows of strings */
function stable(pg, cols, rows) {
  let x = FP_M; const xs = cols.map(c => { const a = x; x += c.w; return a; });
  // (a cell as many lines as it needs within its column, the row as tall as its tallest)
  const look = (c, head) => ({ size: head ? 7.5 : 8.5, ink: head ? FP_SOFT : FP_INK, bold: head, mono: !head && c.mono, align: c.align === 'right' ? 'right' : 'left' });
  const cells = (r, head) => cols.map((c, i) => sfit(r[i], c.w - 4, look(c, head)));
  const put = (L, head) => { L.forEach((ls, i) => ls.forEach((t, k) => stext(pg.g, t, cols[i].align === 'right' ? xs[i] + cols[i].w - 4 : xs[i], pg.y + 10 * k, look(cols[i], head)))); pg.y += 10 * (Math.max(...L.map(l => l.length)) - 1); };
  const rule = (ink, w) => { const g = pg.g; pg.y += 4; g.strokeStyle = ink; g.lineWidth = w; g.beginPath(); g.moveTo(FP_M, pg.y); g.lineTo(x, pg.y); g.stroke(); pg.y += 11; };
  const head = () => { put(cells(cols.map(c => c.label), true), true); rule(FP_INK, 0.6); };
  // (its headings again on a new page, and its last two rows together: a total is not left alone)
  sroom(pg, 34); head();
  rows.forEach((r, k) => { const L = cells(r, false), tall = 10 * (Math.max(...L.map(l => l.length)) - 1); if (sroom(pg, tall + (k === rows.length - 2 ? 19 : 4))) head(); put(L, false); rule(FP_RULE, 0.35); });
  pg.y += 4;
}
/* a plot: series [{ xs, ys, ink, dash (true: what is only there to compare with; 'long': the larger angle) }], axes ranges, titles. One colour is one
   thing on every plot, as on the page: black the light square on or the mean of s and p, blue s, orange p, grey the limits */
const FP_POL = { avg: FP_INK, s: '#0077a8', p: '#d9531e' }, sdash = s => (s.dash === 'long' ? [6, 2.5] : s.dash ? [3, 2] : []);
function splot(pg, x0, w, h, o) {
  const g = pg.g, y0 = pg.y + 8, L = 34, B = 26, X = v => x0 + L + (w - L - 8) * (v - o.xr[0]) / ((o.xr[1] - o.xr[0]) || 1), Y = v => y0 + h - B - (h - B - 6) * (v - o.yr[0]) / ((o.yr[1] - o.yr[0]) || 1);
  stext(g, o.title, x0, y0 - 14, { size: 8.5, bold: true });
  const ticks = (a, b, n) => { const raw = (b - a) / n, mag = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw / mag, st = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag, out = []; for (let v = Math.ceil(a / st - 1e-9) * st; v <= b + 1e-9 * st; v += st) out.push(+v.toPrecision(10)); return out; };
  g.lineWidth = 0.3; g.strokeStyle = FP_RULE;
  for (const t of ticks(o.xr[0], o.xr[1], 5)) { g.beginPath(); g.moveTo(X(t), y0 + 6); g.lineTo(X(t), y0 + h - B); g.stroke(); stext(g, String(t), X(t), y0 + h - B + 10, { size: 7, ink: FP_SOFT, align: 'center' }); }
  for (const t of ticks(o.yr[0], o.yr[1], 4)) { g.beginPath(); g.moveTo(x0 + L, Y(t)); g.lineTo(x0 + w - 8, Y(t)); g.stroke(); stext(g, String(t), x0 + L - 4, Y(t) + 2.5, { size: 7, ink: FP_SOFT, align: 'right' }); }
  stext(g, o.xTitle, x0 + L + (w - L - 8) / 2, y0 + h - 4, { size: 7.5, ink: FP_SOFT, align: 'center' });
  stext(g, o.yTitle, x0, y0 - 1, { size: 7.5, ink: FP_SOFT });
  for (const s of o.series) {
    g.strokeStyle = s.ink; g.lineWidth = s.dash === true ? 0.7 : 1.2; g.setLineDash(sdash(s)); g.beginPath();
    let on = false;   // (a value missing breaks the line)
    if (s.xs.length === 1 && isFinite(s.ys[0])) { const yv = Y(Math.max(o.yr[0], Math.min(o.yr[1], s.ys[0]))); g.moveTo(X(s.xs[0]) - 5, yv); g.lineTo(X(s.xs[0]) + 5, yv); }      // (one point: a short stroke at it)
    else s.xs.forEach((xv, i) => { const was = on, yv = Math.max(o.yr[0], Math.min(o.yr[1], s.ys[i])); on = isFinite(yv); if (!on) return; if (was) g.lineTo(X(xv), Y(yv)); else g.moveTo(X(xv), Y(yv)); });
    g.stroke(); g.setLineDash([]);
  }
  let kx = x0 + L;
  for (const s of o.series.filter(q => q.label)) { g.strokeStyle = s.ink; g.lineWidth = 1.2; g.setLineDash(sdash(s)); g.beginPath(); g.moveTo(kx, y0 + h + 8); g.lineTo(kx + 12, y0 + h + 8); g.stroke(); g.setLineDash([]); stext(g, s.label, kx + 16, y0 + h + 10.5, { size: 7.5, ink: FP_SOFT }); kx += 22 + s.label.length * 4.2; }
}
/* a film's index as whoever designed the coating gave it, its table printed, three lines abreast; a long one is said to be in the coating's file */
const FP_TABLE = 90;
function sownTable(pg, m) {
  const n = m.nm.length, says = m.name + ': its index is the designer’s own, given at ' + n + ' wavelengths, ' + specNum(m.nm[0]) + '–' + specNum(m.nm[n - 1]) + ' nm. Between them it runs straight.';
  if (n > FP_TABLE) { spara(pg, says + ' The table is too long for this page: it is in the coating’s own file (.coat), which goes with this specification.'); return; }
  spara(pg, says); sroom(pg, 50); pg.y += 4;
  const deep = Math.ceil(n / 3), cell = i => (i < n ? [specNum(m.nm[i]), String(+m.n[i].toPrecision(6)), m.k ? String(+m.k[i].toPrecision(4)) : '0'] : ['', '', '']), num = { align: 'right', mono: true };
  stable(pg, [0, 1, 2].flatMap(() => [{ label: 'nm', w: 55, ...num }, { label: 'n', w: 55, ...num }, { label: 'k', w: 56, ...num }]).slice(0, 3 * Math.min(3, n)), Array.from({ length: deep }, (_, i) => [0, 1, 2].flatMap(c => cell(i + c * deep)).slice(0, 3 * Math.min(3, n))));
}
/* the pages, as drawing records for the app’s PDF writer. Page 1 names the pages the design and its curves are on, which
   is known once they are laid out: laid out again until what it names is where they are */
export function filmSpecRecs(PageContext, f, o) {
  let at = { design: 2, curves: 2, T: 2 }, pg = null;
  for (let k = 0; k < 4; k++) {
    pg = specPages(PageContext, f, o, at);
    if (pg.at.design === at.design && pg.at.curves === at.curves && pg.at.T === at.T) break;
    at = pg.at;
  }
  return sfeet(pg);
}
function specPages(PageContext, f, o, named) {
  o = o || {};
  const N = specNum;
  const s = filmSpec(f), M = f.make, pg = { Context: PageContext, name: f.name, date: o.date || new Date().toISOString().slice(0, 10), all: [], g: null, y: 0, title: '', at: {} };
  const angles = s.theta > s.theta0 ? N(s.theta0) + '–' + N(s.theta) + '°' : N(s.theta0) + '°', pol = { avg: 'mean of s and p', s: 's', p: 'p' }[s.pol];
  const air = mediumText(s.n0) === 'air';
  // page 1: the order
  spage(pg, 'Coating specification');
  shead(pg, 'Coating and substrate');
  stable(pg, [{ label: 'Item', w: 170 }, { label: 'Requirement', w: 329 }], [
    ['Coating', FILM_TARGETS[s.target] + ', ' + f.layers.length + (f.layers.length === 1 ? ' layer' : ' layers') + ' (design on page ' + named.design + ')'],
    ['Substrate', subLabelOf(f.spec.sub) + (isFinite(s.ns) ? ', n = ' + s.ns.toFixed(4) + ' at ' + N(s.design) + ' nm' + (s.nsAt && s.hi > s.lo && isFinite(s.nsAt(s.lo)) && isFinite(s.nsAt(s.hi)) ? ', ' + s.nsAt(s.lo).toFixed(4) + ' to ' + s.nsAt(s.hi).toFixed(4) + ' over ' + N(s.lo) + '–' + N(s.hi) + ' nm' : '') : ', ' + subNoIndex(f.spec.sub, s.design))], ['Materials', [...new Set(f.layers.map(L => layerMaterial(L)))].join(', ') || 'None: the bare substrate'], ['Incident medium', mediumText(s.n0).replace(/^a/, 'A') + (air ? ' (n = ' + N(s.n0) + ')' : '')]]);
  const rows = makeLimits(f, s, M), gives = rows.length ? rows : suggestedLimits(f, s, M), none = noFigures(f, s), judged = 'One coated surface at ' + angles + ' angle of incidence, ' + pol + ' polarisation: its reflectance R, and its transmittance T into the substrate.';
  shead(pg, rows.length ? 'Performance' : 'What the design gives');
  spara(pg, judged + (rows.length ? ' The coating is accepted when each limit below is met over its wavelengths' + (s.theta > s.theta0 ? ' at every angle' + (rows.some(isMean) ? ', a mean being over the wavelengths at one angle.' : '.') : '.')
    : ' No limits on its performance are ordered. These are the design’s own figures, for information, and no conditions of acceptance.'));
  if (none) spara(pg, none + ': the design has no figures' + (rows.length ? ', and meets no limit.' : '.'));
  else if (unjudgedWords(rows)) spara(pg, 'The design cannot be judged by every limit. ' + unjudgedWords(rows) + '.');
  pg.y += 4;
  const isJudged = r => !r.why, said = r => r.label.replace(' at λ₀', '') + ' (%)';
  if (rows.length) stable(pg, [{ label: 'Quantity', w: 134 }, { label: 'Wavelengths', w: 120 }, { label: 'Limit', w: 90, align: 'right', mono: true }, { label: 'Design gives', w: 90, align: 'right', mono: true }, { label: '', w: 65 }],
    rows.map(r => [said(r), r.where, (r.op === 'le' ? '≤ ' : '≥ ') + (isFinite(r.value) ? r.value : '—'), r.why ? '' : limText(r.design, r.op, r.value), r.why ? 'cannot be judged' : r.ok ? 'met' : 'NOT MET']));
  else if (gives.length) stable(pg, [{ label: 'Quantity', w: 134 }, { label: 'Wavelengths', w: 120 }, { label: 'Design gives', w: 90, align: 'right', mono: true }], gives.map(r => [said(r), r.where, limText(r.design, r.op)]));
  if (meanAngles(gives, s)) spara(pg, 'The design’s ' + meanAngles(gives, s) + '.');
  if (splitPols(f, s)) spara(pg, (rows.length ? 'The limits are' : 'These are') + ' on the mean of s and p, which differ at an angle: the design reflects ' + splitPols(f, s) + '.');
  if (noSide(s)) spara(pg, noSide(s));
  if (thickFringes(f, s)) spara(pg, thickFringes(f, s));
  shead(pg, 'Durability');
  spara(pg, MAKE_DURABILITY[M.durability] + '.');
  shead(pg, 'Verification');
  const from = Math.min(s.lo, ...rows.filter(isJudged).map(r => r.on[0])), to = Math.max(s.hi, ...rows.filter(isJudged).map(r => r.on[1]));      // (a limit's own wavelengths too, where there is a curve to compare with)
  const T = rows.some(r => r.q === 'T'), light = !(s.theta > 0) ? '' : s.pol === 'avg' ? ', in s and in p, their mean to be compared with the ' + (rows.length ? 'limits' : 'design') + ',' : ', in ' + s.pol + '-polarised light';
  spara(pg, M.witness ? 'Measure the reflectance' + (T ? ' and the transmittance' : '') + ' of a witness sample from the same run over ' + N(from) + '–' + N(to) + ' nm at ' + (s.theta > s.theta0 ? N(s.theta0) + '° and ' + N(s.theta) + '°' : N(s.theta0) + '°') + light + (air ? (light.endsWith(',') ? ' in air,' : ', in air,') : (light.endsWith(',') ? '' : ',') + ' with its coated face in the incident medium (n = ' + N(s.n0) + '), not in air, where the same coating reflects differently,') + ' and send the measured curve' + (T ? 's' : '') + ' with the parts. The design curves to compare it with' + (air ? '' : ', for light from that medium,') + ' are on page ' + named.curves + (T && named.T !== named.curves ? ', those of T on page ' + named.T : '') + '.' : 'No witness sample is asked for. The maker’s standard checks of the run apply.');
  if (T) spara(pg, 'T is into the substrate. A reading taken through a whole sample also has in it the reflection at the back face and what the glass absorbs: take both out before comparing it with the limits on T.');
  shead(pg, 'Drawing note');
  for (const line of drawingNote(f, s, M)) sfit(line, FP_W - 2 * FP_M - 10, { size: 8.5, mono: true }).forEach((ln, k) => { sroom(pg, 0); stext(pg.g, ln, FP_M + (k ? 10 : 0), pg.y, { size: 8.5, mono: true }); pg.y += 12; });
  // from page 2: the design
  spage(pg, 'Coating design'); pg.at.design = pg.all.length;
  shead(pg, 'Layers, from the incident medium to the substrate');
  const total = f.layers.reduce((a, L) => a + L.d, 0);
  stable(pg, [{ label: 'Layer', w: 40, align: 'right' }, { label: 'Material', w: 130 }, { label: 'n at ' + N(s.design) + ' nm', w: 90, align: 'right', mono: true }, { label: 'k', w: 60, align: 'right', mono: true }, { label: 'Thickness (nm)', w: 90, align: 'right', mono: true }, { label: 'QWOT', w: 80, align: 'right', mono: true }],
    f.layers.map((L, i) => { const nk = [layerN(L, s.design), layerK(L, s.design)]; return [String(i + 1), layerMaterial(L), nk[0].toFixed(3), nk[1] > 0 && nk[1] < 0.0005 ? nk[1].toExponential(0) : nk[1].toFixed(3), L.d.toFixed(2), L.metal ? '-' : (L.d / qwot(nk[0], s.design)).toFixed(3)]; }).concat([['', 'Total', '', '', total.toFixed(2), '']]));
  // the indices: whose figures, which are the same at every wavelength, and which films' tables the band is beyond
  const X = indexNotes(f.layers, coatedAt(s, 'the design wavelength', rows));
  if (X.published.length) spara(pg, 'Index and absorption by wavelength, as published. ' + X.published.join(' ') + ' Your own films will differ: work to yours.');
  if (X.fixed) spara(pg, X.fixed);
  for (const t of X.beyond) spara(pg, t);
  for (const m of X.own) sownTable(pg, m);
  // the curves: R, and T under it where a limit on T was given
  pg.y += 12;
  sroom(pg, 212); pg.at.curves = pg.at.T = pg.all.length;
  for (const [q, name] of T ? [['R', 'Reflectance'], ['T', 'Transmittance']] : [['R', 'Reflectance']]) {
    const C = filmCurvesQ(f, q);
    if (q === 'T') { pg.y += 4; sroom(pg, 212); pg.at.T = pg.all.length; }
    // (a band of one wavelength: its point, with a little on either side of it for the limits)
    // (past the band as far as a limit with wavelengths of its own goes; what is judged there and over the band sets the scale)
    const over = C.own || (s.hi > s.lo ? [s.lo, s.hi] : [s.lo * 0.995, s.lo * 1.005]), what = d => q + (d > 0 && s.pol !== 'avg' ? s.pol : '') + ' at ' + N(d) + '°', ink = d => FP_POL[d > 0 ? s.pol : 'avg'];
    const judged = C.nms.map(nm => nm >= s.lo && nm <= s.hi || rows.some(r => !r.why && nm >= r.on[0] && nm <= r.on[1])), of = x => x.ys.filter((v, i) => isFinite(v) && (x.xs !== C.nms || judged[i]));
    const series = [{ label: what(s.theta0), ink: ink(s.theta0), xs: C.nms, ys: C.R0.map(v => 100 * v) }];
    if (C.Rt) series.push({ label: what(s.theta), ink: ink(s.theta), dash: 'long', xs: C.nms, ys: C.Rt.map(v => 100 * v) });
    // (a limit on the largest or the least is a line that no point may cross; one on the mean is no such line, and is on page 1)
    //  Each over its own wavelengths, as far as the plot goes; at one wavelength, a short line there
    const near = (over[1] - over[0]) / 100, seen = r => (s.hi === s.lo && !r.own ? over : r.on[1] > r.on[0] ? r.on : [r.on[0] - near, r.on[0] + near]).map(v => Math.min(over[1], Math.max(over[0], v)));
    const lines = rows.filter(r => r.q === q && !r.why && !isMean(r)).map(r => ({ r, xs: seen(r) })).filter(x => x.xs[1] > x.xs[0]);
    for (const [i, { r, xs }] of lines.entries()) series.push({ label: i ? '' : lines.length > 1 ? 'limits' : r.label.replace('λ₀', N(s.design) + ' nm') + ' limit', ink: '#888', dash: true, xs, ys: [r.value, r.value] });
    const all = series.flatMap(of), top = q === 'T' && Math.max(...all) > 20 ? 100 : Math.min(100, Math.max(0.005, 1.15 * Math.max(...all)));
    splot(pg, FP_M, 240, 190, { title: name + ' against wavelength', xTitle: 'wavelength (nm)', yTitle: q + ' (%)', xr: over, yr: [(q === 'T' ? Math.min(...all) > 80 : s.target === 'hr') ? Math.max(0, Math.floor(Math.min(100, ...all) - 1)) : 0, top], series });
    splot(pg, FP_M + 259, 240, 190, { title: name + ' against angle at ' + N(s.design) + ' nm', xTitle: 'angle of incidence (deg)', yTitle: q + ' (%)', xr: [0, 89], yr: [0, 100],
      series: [{ label: q + 's', ink: FP_POL.s, xs: C.A.degs, ys: C.A.s.map(v => 100 * v) }, { label: q + 'p', ink: FP_POL.p, xs: C.A.degs, ys: C.A.p.map(v => 100 * v) }] });
    pg.y += 222;
  }
  const run = none ? null : o.tol || null;
  if (run) {
    shead(pg, 'Tolerance', 130);
    spara(pg, 'Each layer’s thickness off by a normal error of σ = ' + run.tol.sigma + (run.tol.kind === 'rel' ? '% of the layer' : ' nm') + ', σ being how far a layer is typically off (two in three are within it), over ' + run.tol.runs + ' runs, judged at ' + angles + ' as the ' + (rows.length ? 'limits' : 'figures') + ' on page 1 are' + (s.theta > s.theta0 && run.rows.some(isMean) ? ', a mean at its worst angle' : '') + '. 9 runs in 10: the value nine runs in ten do as well as or better than.');
    pg.y += 4;
    stable(pg, [{ label: '', w: 140 }, { label: 'Nominal', w: 110, align: 'right', mono: true }, { label: 'Median', w: 110, align: 'right', mono: true }, { label: '9 runs in 10', w: 110, align: 'right', mono: true }],
      run.rows.filter(r => r.key !== 'merit').map(r => { const l = (rows.find(q => q.key === r.key && !q.own) || {}).value; return [r.label + ' (%)', limText(100 * r.nominal, r.op, l), limText(100 * r.median, r.op, l), limText(100 * r.nine, r.op, l)]; }));
    // the yield against page 1's limits: of the same runs (only when the run is this coating's own, as in the page)
    const Y = o.yield || null;
    if (Y && Y.runs && Y.rows.some(isJudged)) { pg.y += 6; spara(pg, 'Yield: ' + runsShare(Y.pass, Y.runs) + '% of the runs (' + Y.pass + ' of ' + Y.runs + ') meet every limit on page 1' + (Y.rows.every(isJudged) ? '' : ' that can be judged') + '. ' + runsKnown(Y.pass, Y.runs)); }
  }
  return pg;
}
