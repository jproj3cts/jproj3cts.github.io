import { h } from '../../../shared/ui/dom.js';

/* ==========================================================================
   A line plot, drawn as SVG in the page's own colours (so it follows the theme with no redraw): axes with round
   ticks, the series with a key, and a readout of each series at its point nearest the pointer, where the cursor stands
   (the x read and the values are the same point's, as worked out: nothing between two points is guessed). o = { label, xTitle, yTitle, xr, yr,
   series: [{ label, cls, xs, ys, dash }], H, marks: [x…] }. The series' colours are classes (.s0…, .tgt) in style.css.
   ========================================================================== */
const SVGNS = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs, ...kids) => { const n = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined) n.setAttribute(k, v); for (const k of kids) n.append(k); return n; };
/* round ticks across [a, b], about n of them */
export function niceTicks(a, b, n = 5) {
  if (!(b > a)) return [a];
  const raw = (b - a) / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
  const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag, out = [];
  for (let v = Math.ceil(a / step - 1e-9) * step; v <= b + 1e-9 * step; v += step) out.push(+v.toPrecision(12));
  return out;
}
/* the marks as written: as many figures as tell each from the next (at least six where they are plain), as a power of ten
   only from a million up or under a thousandth */
export function tickTexts(ts) {
  const step = Math.min(...ts.slice(1).map((v, i) => v - ts[i])), top = Math.max(...ts.map(Math.abs));
  const figs = v => (isFinite(step) && v ? Math.min(12, Math.max(1, Math.floor(Math.log10(Math.abs(v)) + 1e-9) - Math.floor(Math.log10(step) + 1e-9) + 1)) : 6);
  return ts.map(v => (v !== 0 && (top >= 1e6 || Math.abs(v) < 1e-3) ? v.toExponential(Math.max(1, figs(v) - 1)) : String(+v.toPrecision(Math.max(6, figs(v))))));
}
export function linePlotSvg(parent, o) {
  const W = 520, H = o.H || 250, L = 46, R = 18, T = 10, B = 34;
  const xs = o.series.flatMap(s => s.xs), ys = o.series.flatMap(s => s.ys).filter(isFinite);
  const one = !o.xr && Math.min(...xs) === Math.max(...xs), xr = o.xr || (one ? [xs[0] * 0.995, xs[0] * 1.005 || 1] : [Math.min(...xs), Math.max(...xs)]), yr = o.yr || [Math.min(0, ...ys), Math.max(...ys) || 1];
  const X = v => L + (W - L - R) * (v - xr[0]) / ((xr[1] - xr[0]) || 1), Y = v => H - B - (H - B - T) * (v - yr[0]) / ((yr[1] - yr[0]) || 1);
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'film-plot', role: 'img', 'aria-label': o.label, preserveAspectRatio: 'none', style: H !== 250 ? `aspect-ratio: ${W} / ${H}` : null });
  const grid = sv('g', { class: 'grid' }), axes = sv('g', { class: 'axes' });
  const tx = niceTicks(xr[0], xr[1], 6), ty = niceTicks(yr[0], yr[1], 4), sx = tickTexts(tx), sy = tickTexts(ty);
  // (a mark at the plot's end stands in from it by as much as its writing would run off: 6.2 a letter)
  for (const [i, t] of tx.entries()) { grid.append(sv('line', { x1: X(t), x2: X(t), y1: T, y2: H - B })); axes.append(sv('text', { x: Math.max(1 + 3.1 * sx[i].length, Math.min(W - 1 - 3.1 * sx[i].length, X(t))), y: H - B + 14, 'text-anchor': 'middle' }, sx[i])); }
  for (const [i, t] of ty.entries()) { grid.append(sv('line', { x1: L, x2: W - R, y1: Y(t), y2: Y(t) })); axes.append(sv('text', { x: L - 5, y: Y(t) + 3.5, 'text-anchor': 'end' }, sy[i])); }
  axes.append(sv('rect', { x: L, y: T, width: W - L - R, height: H - B - T, class: 'frame' }),
    sv('text', { x: (L + W - R) / 2, y: H - 4, 'text-anchor': 'middle', class: 'title' }, o.xTitle || ''),
    sv('text', { x: 11, y: (T + H - B) / 2, 'text-anchor': 'middle', class: 'title', transform: `rotate(-90 11 ${(T + H - B) / 2})` }, o.yTitle || ''));
  // marks: upright lines at given x (the interfaces of a stack), drawn with the grid
  for (const m of o.marks || []) if (m >= xr[0] && m <= xr[1]) grid.append(sv('line', { x1: X(m), x2: X(m), y1: T, y2: H - B, class: 'mark' }));
  svg.append(grid, axes, sv('defs', null, sv('clipPath', { id: 'clip' + o.id }, sv('rect', { x: L, y: T, width: W - L - R, height: H - B - T }))));
  const lines = sv('g', { 'clip-path': `url(#clip${o.id})` });
  for (const s of o.series) {
    let d = '', on = false;   // (a value missing breaks the line)
    s.xs.forEach((x, i) => { const y = s.ys[i], was = on; on = isFinite(y); if (on) d += (was ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(Math.min(yr[1] * 2, y)).toFixed(1); });
    // (one point alone: a short stroke at it)
    if (s.xs.length === 1 && on) { const y = Y(Math.min(yr[1] * 2, s.ys[0])).toFixed(1), w = s.dash ? 14 : 6; d = 'M' + (X(s.xs[0]) - w).toFixed(1) + ' ' + y + 'L' + (X(s.xs[0]) + w).toFixed(1) + ' ' + y; }
    lines.append(sv('path', { d, class: 'line ' + (s.cls || ''), 'stroke-dasharray': s.dash ? '5 4' : null }));
  }
  const cursor = sv('line', { class: 'cursor', y1: T, y2: H - B, visibility: 'hidden' });
  svg.append(lines, cursor);
  const read = h('div', { class: 'film-read mono', 'aria-live': 'off' }, ' ');
  const key = h('div', { class: 'film-key' }, ...o.series.filter(s => s.label).map(s => h('span', { class: s.cls || '' }, h('i', { class: s.dash ? 'dash' : null }), s.label)));
  svg.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect(), x = xr[0] + ((e.clientX - r.left) * W / r.width - L) / (W - L - R) * (xr[1] - xr[0]);
    if (x < xr[0] || x > xr[1]) { cursor.setAttribute('visibility', 'hidden'); return; }
    const near = (s, to) => { let best = 0; s.xs.forEach((v, i) => { if (Math.abs(v - to) < Math.abs(s.xs[best] - to)) best = i; }); return best; };
    const lead = o.series.find(s => !s.dash) || o.series[0], xp = lead.xs[near(lead, x)], at = s => s.ys[near(s, xp)];
    cursor.setAttribute('x1', X(xp)); cursor.setAttribute('x2', X(xp)); cursor.setAttribute('visibility', 'visible');
    read.textContent = (o.xName || 'x') + ' ' + (+xp.toPrecision(6)) + ': ' + o.series.filter(s => !s.dash).map(s => s.label + ' ' + (isFinite(at(s)) ? +at(s).toPrecision(3) + (o.yUnit || '') : '—')).join(', ');
  });
  svg.addEventListener('pointerleave', () => { cursor.setAttribute('visibility', 'hidden'); read.textContent = ' '; });
  parent.append(h('figure', { class: 'film-fig' }, h('figcaption', null, o.label), svg, key, read));
  return svg;
}
