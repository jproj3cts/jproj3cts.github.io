import { h } from '../../../shared/ui/dom.js';

/* ==========================================================================
   A line plot, drawn as SVG in the page's own colours (so it follows the theme with no redraw): axes with round
   ticks, both ends of the x axis marked, the y axis run on to its next mark, the series with a key, and a readout of each
   series at its point nearest the pointer, where the cursor stands (the x read and the values are the same point's, as worked
   out: nothing between two points is guessed). o = { label, xTitle, yTitle, xr, yr, series: [{ label, cls, xs, ys, kind }], H,
   marks: [x…], zones: [{ on: [from, to], cls, label }] shaded behind, roundX: round ticks alone along x, also: words for the key's end }. A series' kind: none a full line, 'long' long dashes, 'dash' and 'dot' what is
   only there to compare with, and not read out. Its colour is its class (style.css), one colour one thing on every plot:
   mean the mean of s and p (or the light square on), s and p those; tgt what is wanted, bare the bare surface.
   The drawing is made for the size it has on the page and made again when that changes (its units are the page's pixels),
   so its writing is of one size whatever the window.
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
/* the marks of an axis w pixels long: both its ends, and as many round ones between as have room for their writing; round: the round ones
   alone, for an axis whose end is nothing in itself */
const PLOT_CH = 7.3, PLOT_R = 10, TICK_GAP = 9;        // (a figure's width in the plots' own letters; the room right of a plot, and between two figures under it)
export function axisMarks(a, b, w, round) {
  const marksOf = n => {
    const ts = round ? niceTicks(a, b, n) : [...new Set([a, ...niceTicks(a, b, n), b])], all = tickTexts(ts), top = round ? Infinity : ts.length - 1;
    const marks = ts.map((t, i) => ({ t, s: all[i], end: !i || i === top, x: w * (t - a) / ((b - a) || 1), half: PLOT_CH * all[i].length / 2 }));
    const clear = (p, q) => p.x + p.half + TICK_GAP <= q.x - q.half;
    if (round) return { kept: marks, fits: marks.every((m, i) => !i || clear(marks[i - 1], m)), even: true };
    const last = marks[top], from = Math.min(last.x - last.half, w + PLOT_R - 1 - 2 * last.half);
    const kept = marks.filter(m => m.end || (clear(marks[0], m) && m.x + m.half + TICK_GAP <= from));
    return { kept, fits: kept.every((m, i) => !i || m.end || clear(kept[i - 1], m)), even: kept.length === marks.length && niceTicks(a, b, n).length === marks.length };
  };
  const ways = [7, 6, 5, 4, 3, 2].map(marksOf), good = ways.filter(q => q.fits);
  // (one whose round marks take in both ends before one with a gap beside them)
  return (good.find(q => q.even && q.kept.length > 4) || good[0] || ways[5]).kept;
}
/* a range run out to round marks: down to one under a, up to one over b, and no further than lo and hi */
export function roundRange(a, b, lo = 0, hi = 100) {
  const ts = niceTicks(a, b, 4), step = ts.length > 1 ? ts[1] - ts[0] : 0;
  if (!step) return [a, b];
  return [Math.max(lo, +(Math.floor(a / step + 1e-9) * step).toPrecision(12)), Math.min(hi, +(Math.ceil(b / step - 1e-9) * step).toPrecision(12))];
}
/* a value as read: to three figures, or, near 100, to as many as tell what is left of it (99.982) */
export const readText = v => String(v > 90 && v < 100 ? +v.toFixed(Math.min(6, Math.max(1, 1 - Math.floor(Math.log10(100 - v))))) : +v.toPrecision(3));
export function linePlotSvg(parent, o) {
  const xs = o.series.flatMap(s => s.xs), ys = o.series.flatMap(s => s.ys).filter(isFinite), aside = s => s.kind === 'dash' || s.kind === 'dot';
  const one = !o.xr && Math.min(...xs) === Math.max(...xs), xr = o.xr || (one ? [xs[0] * 0.995, xs[0] * 1.005 || 1] : [Math.min(...xs), Math.max(...xs)]), yr = o.yr || [Math.min(0, ...ys), Math.max(...ys) || 1], H0 = o.H || 250;
  const svg = sv('svg', { class: 'film-plot', role: 'img', 'aria-label': o.label, preserveAspectRatio: 'none', style: H0 !== 250 ? `aspect-ratio: 520 / ${H0}` : null });
  const ty = niceTicks(yr[0], yr[1], 4), sy = tickTexts(ty), L = 30 + PLOT_CH * Math.max(...sy.map(t => t.length)), R = PLOT_R, T = 10, B = 42;
  let W = 0, H = 0, cursor = null;
  const X = v => L + (W - L - R) * (v - xr[0]) / ((xr[1] - xr[0]) || 1), Y = v => H - B - (H - B - T) * (v - yr[0]) / ((yr[1] - yr[0]) || 1);
  function draw(w, h0) {
    W = w; H = h0;
    const grid = sv('g', { class: 'grid' }), back = sv('g', { class: 'zones' }), axes = sv('g', { class: 'axes' });
    for (const { t, s, half } of axisMarks(xr[0], xr[1], W - L - R, o.roundX)) {
      grid.append(sv('line', { x1: X(t), x2: X(t), y1: T, y2: H - B })); axes.append(sv('text', { x: Math.max(1 + half, Math.min(W - 1 - half, X(t))), y: H - B + 16, 'text-anchor': 'middle' }, s));
    }
    for (const [i, t] of ty.entries()) { grid.append(sv('line', { x1: L, x2: W - R, y1: Y(t), y2: Y(t) })); axes.append(sv('text', { x: L - 6, y: Y(t) + 4, 'text-anchor': 'end' }, sy[i])); }
    axes.append(sv('rect', { x: L, y: T, width: W - L - R, height: H - B - T, class: 'frame' }),
      sv('text', { x: (L + W - R) / 2, y: H - 5, 'text-anchor': 'middle', class: 'title' }, o.xTitle || ''),
      sv('text', { x: 13, y: (T + H - B) / 2, 'text-anchor': 'middle', class: 'title', transform: `rotate(-90 13 ${(T + H - B) / 2})` }, o.yTitle || ''));
    // zones: what the plot runs through (the layers of a stack), shaded, named where the name fits
    for (const z of o.zones || []) {
      const x = X(z.on[0]), w = X(z.on[1]) - x;
      back.append(sv('rect', { x, y: T, width: Math.max(0, w), height: H - B - T, class: z.cls }));
      if (w > 6.6 * z.label.length + 6) back.append(sv('text', { x: x + w / 2, y: T + 13, 'text-anchor': 'middle' }, z.label));
    }
    // marks: upright lines at given x (the interfaces of a stack), drawn with the grid
    for (const m of o.marks || []) if (m >= xr[0] && m <= xr[1]) grid.append(sv('line', { x1: X(m), x2: X(m), y1: T, y2: H - B, class: 'mark' }));
    const lines = sv('g', { 'clip-path': `url(#clip${o.id})` });
    for (const s of o.series) {
      let d = '', on = false;   // (a value missing breaks the line)
      s.xs.forEach((x, i) => { const y = s.ys[i], was = on; on = isFinite(y); if (on) d += (was ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(Math.min(yr[1] * 2, y)).toFixed(1); });
      // (one point alone: a short stroke at it)
      if (on && s.xs.every(x => x === s.xs[0])) { const y = Y(Math.min(yr[1] * 2, s.ys[0])).toFixed(1), w = s.kind ? 14 : 6; d = 'M' + (X(s.xs[0]) - w).toFixed(1) + ' ' + y + 'L' + (X(s.xs[0]) + w).toFixed(1) + ' ' + y; }
      lines.append(sv('path', { d, class: 'line ' + (s.cls || ''), 'stroke-dasharray': { dash: '5 4', long: '11 5', dot: '1.5 4' }[s.kind] }));
    }
    cursor = sv('line', { class: 'cursor', y1: T, y2: H - B, visibility: 'hidden' });
    if (svg.firstChild) svg.replaceChildren();
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.append(back, grid, axes, sv('defs', null, sv('clipPath', { id: 'clip' + o.id }, sv('rect', { x: L, y: T - 1, width: W - L - R, height: H - B - T + 2 }))), lines, cursor);
  }
  draw(520, H0);
  const read = h('div', { class: 'film-read mono', 'aria-live': 'off' }, ' ');
  const key = h('div', { class: 'film-key' }, ...o.series.filter(s => s.label).map(s => h('span', { class: s.cls || '' }, h('i', { class: s.kind || null }), s.label)), ...[...new Map((o.zones || []).map(z => [z.label, z])).values()].map(z => h('span', { class: 'film-zone' }, h('i', { class: z.cls }), z.label)), o.also ? h('span', null, o.also) : null);
  svg.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect(), x = xr[0] + ((e.clientX - r.left) * W / r.width - L) / (W - L - R) * (xr[1] - xr[0]);
    if (x < xr[0] || x > xr[1]) { cursor.setAttribute('visibility', 'hidden'); return; }
    const near = (s, to) => { let best = 0; s.xs.forEach((v, i) => { if (Math.abs(v - to) < Math.abs(s.xs[best] - to)) best = i; }); return best; };
    const lead = o.series.find(s => !aside(s)) || o.series[0], xp = lead.xs[near(lead, x)], at = s => s.ys[near(s, xp)];
    cursor.setAttribute('x1', X(xp)); cursor.setAttribute('x2', X(xp)); cursor.setAttribute('visibility', 'visible');
    read.textContent = (+xp.toPrecision(6)) + (o.xName === '°' ? '' : ' ') + (o.xName || '') + ': ' + o.series.filter(s => !aside(s)).map(s => s.label + ' ' + (isFinite(at(s)) ? readText(at(s)) + (o.yUnit || '') : '—')).join(', ');
  });
  svg.addEventListener('pointerleave', () => { cursor.setAttribute('visibility', 'hidden'); read.textContent = ' '; });
  parent.append(h('figure', { class: 'film-fig' }, h('figcaption', null, o.label), svg, key, read));
  if (typeof ResizeObserver === 'function') {
    const seen = new ResizeObserver(() => { const r = svg.getBoundingClientRect(); if (!svg.isConnected) seen.disconnect(); else if (r.width > 60 && r.height > 60 && (Math.abs(r.width - W) > 0.5 || Math.abs(r.height - H) > 0.5)) draw(r.width, r.height); });
    seen.observe(svg);
  }
  return svg;
}
