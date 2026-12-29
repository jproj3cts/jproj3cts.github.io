import { lightIn } from '../ui/sweeps.js';
import { project, V } from '../state/project.js';
import { holderOf } from '../state/elements.js';
import { lastTrace } from '../engines/trace.js';
import { onTab } from '../state/tabs.js';
import { fmtLen } from '../core/format.js';
import { TYPE_LABEL } from '../parts/registry.js';
import { W, H, answerFirst, benchBg, figName, benchHoles, benchLight, drawnBox, niceStep, requestRender, setFigure, sx, sy, worldBox } from '../ui/render.js';
import { V3D } from '../ui/view3d.js';
import { layoutSvg, recordLayout } from './layout.js';
import { VecCtx, pdfDoc } from '../../../shared/io/pdf.js';
import { downloadFile, fitView, safeFileName, toast } from '../ui/actions.js';
import { accountGate, needMark } from '../../../shared/ui/pro.js';
import { PALETTES } from '../ui/experimental.js';
import { h } from '../../../shared/ui/dom.js';
import { track } from '../../../shared/io/usage.js';

/* ==========================================================================
   File › Export › Figure…: the bench as a figure made for where it is going.
   - Journal: white, no holes, the parts as line art (in their colours, or black lines and white fills), the light in
     its colour or black, the names in
     Helvetica all at one size in points, each clear of the parts and of the other names (render.js
     drawLabels, figure.tidy), the ports' names left out unless asked for; on a bench too crowded for that, numbers
     beside the parts and a key under the figure; 85 mm wide (a single column) or 174 mm (two), lines no thinner than
     0.5 pt, a scale bar; PDF or SVG (vector), or PNG at 600 dpi.
   - Technical drawing: an A4 or A3 sheet, the bench to a standard scale, the parts' centres dimensioned
     (along and across), numbered callouts and a parts list, and a title block.
   - Presentation: the bench as it looks, on a 16:9 or 4:3 slide.
   The bench is drawn into a VecCtx (io/layout.js) with the figure's look (render.js `figure`), cut to
   what is on it, and placed on the figure's page in points (or a slide's pixels).
   ========================================================================== */
const FIG_MM = 72 / 25.4;                                              // points in a millimetre
const FIG_FONT = 'Helvetica, Arial, sans-serif', FIG_INK = '#111', FIG_SOFT = '#5b6570';
export const FIGURE_PRESETS = [['journal', 'Journal'], ['technical', 'Technical drawing'], ['slides', 'Presentation']];
export const FIGURE_DEFAULTS = {
  journal: { width: 85, mono: false, parts: 'colour', names: 'auto', hardware: false, pt: 8, ports: false, scaleBar: true, fmt: 'pdf' },
  technical: { sheet: 'A4', mono: true, parts: 'colour', dims: true, callouts: true, hardware: false, title: '', by: '', fmt: 'pdf' },
  slides: { size: '169', fmt: 'png' },
};

/* the bench drawn once with a figure's look, the view as it stands */
function figRecord(fig) {
  setFigure(fig);
  try { return recordLayout(); } finally { setFigure(null); requestRender(); }
}
// the parts on this tab (not drawings' own nodes), each with where it is on the canvas
const figParts = () => project.elements.filter(e => onTab(e) && e.type !== 'draw' && !(e.type === 'elec' && e.kind === 'node'));
/* The parts a figure names, in the order it numbers them. A mounted optic is one part: its holder's bodies are never
   named. The rest of the hardware (imported bodies) is named only when asked for (hardware), and then last.
   The order is the light's: each part at its distance along the light from a source, by the rays as traced (a ray's
   corners lie on the parts it met) and the fibres, wires and waveguides between them; what no light reaches follows,
   left to right. */
const figHolderBody = e => e.type === 'stl' && !!e.group && !!holderOf(e);
function figNamed(hardware) {
  const all = figParts().filter(e => !figHolderBody(e)), byX = (a, b) => a.x - b.x || b.y - a.y;
  const optics = all.filter(e => e.type !== 'stl'), bodies = hardware ? all.filter(e => e.type === 'stl').sort(byX) : [];
  const boxes = optics.map(e => { const B = worldBox(e), m = 0.5; return { e, x0: B.x0 - m, x1: B.x1 + m, y0: B.y0 - m, y1: B.y1 + m }; });
  const next = new Map(), link = (a, b, d) => { if (a === b) return; let m = next.get(a); if (!m) next.set(a, m = new Map()); if (!(m.get(b) <= d)) m.set(b, d); };
  // where a ray's leg enters a part's box, as a share of the leg (null: it misses it)
  const enters = (b, x, y, dx, dy) => {
    let t0 = 0, t1 = 1;
    for (const [p, d, lo, hi] of [[x, dx, b.x0, b.x1], [y, dy, b.y0, b.y1]]) {
      if (Math.abs(d) < 1e-12) { if (p < lo || p > hi) return null; continue; }
      const u = (lo - p) / d, v = (hi - p) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    }
    return t1 >= t0 ? t0 : null;
  };
  for (const r of lastTrace.rays || []) {
    if (r.bench !== project.tab) continue;
    let was = null, d = 0;                                               // the part last met, and how far the ray has run since
    for (let i = 2; i + 1 < r.pts.length; i += 2) {
      const x = r.pts[i - 2], y = r.pts[i - 1], dx = r.pts[i] - x, dy = r.pts[i + 1] - y, L = Math.hypot(dx, dy);
      const met = boxes.map(b => ({ id: b.e.id, t: enters(b, x, y, dx, dy) })).filter(m => m.t != null).sort((a, b) => a.t - b.t);
      let t = 0;
      for (const m of met) { if (was) link(was, m.id, d + (m.t - t) * L); if (m.id !== was) { was = m.id; d = 0; t = m.t; } }
      d += (1 - t) * L;
    }
  }
  const ids = new Set(optics.map(e => e.id));
  for (const F of project.fibres || []) {
    if (!ids.has(F.a[0]) || !ids.has(F.b[0])) continue;
    const A = optics.find(e => e.id === F.a[0]), B = optics.find(e => e.id === F.b[0]), d = Math.hypot(A.x - B.x, A.y - B.y);
    link(A.id, B.id, d); link(B.id, A.id, d);
  }
  const lit = e => e.type === 'source' || (e.type === 'fcomp' && /laser|source|sld|ase/i.test(e.kind || ''));
  const dist = new Map(optics.filter(lit).map(e => [e.id, 0])), done = new Set();
  for (;;) {
    let id = null, best = Infinity;
    for (const [k, v] of dist) if (!done.has(k) && v < best) { best = v; id = k; }
    if (id == null) break;
    done.add(id);
    for (const [b, d] of next.get(id) || []) if (!(dist.get(b) <= best + d)) dist.set(b, best + d);
  }
  const reached = optics.filter(e => dist.has(e.id)).sort((a, b) => dist.get(a.id) - dist.get(b.id) || byX(a, b));
  return [...reached, ...optics.filter(e => !dist.has(e.id)).sort(byX), ...bodies];
}
// the parts of the bench a figure leaves unnamed: every holder's body, and the other hardware unless asked for
const figUnnamed = hardware => new Set(figParts().filter(e => e.type === 'stl' && (!hardware || figHolderBody(e))).map(e => e.id));
/* what the figure shows, on the canvas: every part, the fibres' routes, every word drawn; cut to the canvas */
function figBox(rec) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
  const els = project.elements.filter(onTab), ids = new Set(els.map(e => e.id));
  for (const e of els) { const B = drawnBox(e, true); add(B.x, B.y); add(B.x + B.w, B.y + B.h); }
  for (const F of project.fibres || []) if (ids.has(F.a[0]) && ids.has(F.b[0])) for (const n of F.path || []) add(sx(n.x), sy(n.y));
  for (const o of rec.ops) if (o.k === 'text') { add(o.x, o.y - o.size); add(o.x + o.w, o.y + 0.3 * o.size); }
  if (!isFinite(x0)) return { x: 0, y: 0, w: W, h: H };
  const pad = Math.max(8, 0.04 * Math.max(x1 - x0, y1 - y0));
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;                          // a name that runs past the canvas's edge is still on the figure
  return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
}
/* the bench's record put on the figure: its box at (ox, oy), s figure units to a canvas pixel; lines no
   thinner than minLw; noField: the diffracted field's glow (a coloured picture) left out, as for light in one ink */
function figPlace(dst, src, box, ox, oy, s, minLw = 0, noField = false) {
  const X = x => ox + (x - box.x) * s, Y = y => oy + (y - box.y) * s;
  const moved = segs => segs.map(g => g.length === 1 ? g : [g[0], ...g.slice(1).map((v, i) => i % 2 ? Y(v) : X(v))]);
  const clips = new Map(), clipOn = c => { if (!clips.has(c)) clips.set(c, { segs: moved(c.segs), rule: c.rule, up: c.up && clipOn(c.up) }); return clips.get(c); };
  for (const o0 of src.ops) {
    const o = o0.clip ? Object.assign({}, o0, { clip: clipOn(o0.clip) }) : o0;
    if (o.k === 'path') {
      const q = Object.assign({}, o, { segs: moved(o.segs) });
      if (o.stroke) { q.lw = Math.max(minLw, o.lw * s); q.dash = o.dash.map(v => v * s); }
      dst.ops.push(q);
    } else if (o.k === 'text') dst.ops.push(Object.assign({}, o, { x: X(o.x), y: Y(o.y), size: o.size * s, w: o.w * s }));
    else if (o.k === 'layer' && src.layer && !noField) {
      // the field's glow: the part of it in the box, at the figure's own resolution
      const r = src.layer.width / src.w, c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(box.w * r)); c.height = Math.max(1, Math.round(box.h * r));
      c.getContext('2d').drawImage(src.layer, -box.x * r, -box.y * r);
      dst.resetTransform(); dst.globalAlpha = 1; dst.globalCompositeOperation = 'source-over';
      dst.drawImage(c, X(box.x), Y(box.y), box.w * s, box.h * s);
      const L = dst.ops.find(p => p.k === 'layer'); if (L) L.blend = o.blend;
    }
  }
}
// words on the figure, in its font, at a size in its units
function figSay(g, t, x, y, o = {}) {
  g.save(); g.font = (o.bold ? '600 ' : '') + (o.size || 7) + 'px ' + FIG_FONT; g.fillStyle = o.ink || FIG_INK;
  g.textAlign = o.align || 'left'; g.textBaseline = o.base || 'alphabetic'; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.fillText(t, x, y); g.restore();
}
function figLine(g, pts, lw = 0.5, ink = FIG_INK, dash) {
  g.save(); g.strokeStyle = ink; g.lineWidth = lw; g.setLineDash(dash || []); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.lineCap = 'butt';
  g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); g.restore();
}
const figFit = (g, t, w, size) => { g.font = size + 'px ' + FIG_FONT; if (g.measureText(t).width <= w) return t; while (t.length > 1 && g.measureText(t + '…').width > w) t = t.slice(0, -1); return t + '…'; };
/* the bench recorded at the label size that comes out at pt once it is scaled to the figure: the scale
   depends on the box, the box a little on the labels, so a few rounds */
function figFitted(fig, pt, scaleOf) {
  let rec = null, box = null, s = 1;
  fig.labelPx = pt / scaleOf({ w: W * 0.8, h: H * 0.8 });
  for (let i = 0; i < 4; i++) {
    rec = figRecord(fig); box = figBox(rec); s = scaleOf(box);
    const px = pt / s;
    if (Math.abs(px / fig.labelPx - 1) < 0.03) break;
    fig.labelPx = px;
  }
  return { rec, box, s };
}

/* ---- Journal ---- */
/* The key of a numbered figure. Parts of one name share a line ("3, 5, 8 Mirror"). The columns are as wide as most
   names need (three in four of them), never the longest's: a longer name runs on to a second line and a third, and is
   cut short with "…" past that. One column narrower than `wide` when given (a key beside the bench). */
function figKey(parts, pt, wide, oneCol) {
  const meas = document.createElement('canvas').getContext('2d'), tw = (t, bold) => { meas.font = (bold ? '600 ' : '') + pt + 'px ' + FIG_FONT; return meas.measureText(t).width; };
  const by = new Map();
  parts.forEach((e, i) => { const n = figName(e) || '—'; let g = by.get(n); if (!g) by.set(n, g = { name: n, nums: [] }); g.nums.push(i + 1); });
  const items = [...by.values()].map(g => { const num = g.nums.join(', '); return { name: g.name, num, nw: tw(num, true), w: tw(g.name) }; });
  const gap = pt * 0.6, gutter = pt * 1.6, numW = Math.min(Math.max(...items.map(it => it.nw), 1), pt * 3.2);
  const full = items.map(it => Math.max(numW, it.nw) + gap + it.w).sort((a, b) => a - b);
  // (a key beside the bench is one column, as wide as its longest name where there is the room)
  const typical = full.length ? full[Math.min(full.length - 1, Math.floor(0.75 * full.length))] : 1;
  const colW = Math.min(wide, Math.max(oneCol ? full[full.length - 1] || 1 : typical, pt * 9) + gutter), fitCols = oneCol ? 1 : Math.max(1, Math.min(items.length, Math.floor(wide / colW)));
  // (no more columns than its rows fill: twelve names in rows of three are four columns across the width, not five with one empty)
  const cols = Math.ceil(items.length / Math.ceil(items.length / fitCols)), cw = oneCol ? colW : wide / cols;
  for (const it of items) {
    const room = cw - gutter - Math.max(numW, it.nw) - gap;
    if (it.w <= room) { it.lines = [it.name]; continue; }
    // on to more lines at its spaces, three at most; what still does not fit is cut short
    const words = it.name.split(' '); it.lines = [];
    while (words.length && it.lines.length < 3) {
      let a = words.length;
      if (it.lines.length < 2) while (a > 1 && tw(words.slice(0, a).join(' ')) > room) a--;
      it.lines.push(figFit(meas, words.splice(0, a).join(' '), room, pt));
    }
  }
  // down each column in turn, the columns as even as the lines allow; an entry is never split across two
  const total = items.reduce((t, it) => t + it.lines.length, 0), per = Math.ceil(total / cols);
  let c = 0, r = 0, deep = 0;
  for (const it of items) {
    if (r > 0 && r + it.lines.length > per && c < cols - 1) { c++; r = 0; }
    it.c = c; it.r = r; r += it.lines.length; deep = Math.max(deep, r);
  }
  const rowH = pt * 1.35;
  return { items, cols, cw, numW, gap, rowH, h: deep * rowH, w: oneCol ? cw : wide,
    draw(g, x0, y0) {
      for (const it of items) {
        const x = x0 + it.c * cw, y = y0 + it.r * rowH, nx = x + Math.max(numW, it.nw);
        figSay(g, it.num, nx, y, { size: pt, align: 'right', bold: true });
        it.lines.forEach((t, k) => figSay(g, t, nx + gap, y + k * rowH, { size: pt }));
      }
    } };
}
function journalFigure(o) {
  const Wpt = o.width * FIG_MM, maxH = 230 * FIG_MM, bar = o.scaleBar ? o.pt * 2.2 : 0;
  const parts = figNamed(!!o.hardware), unnamed = figUnnamed(!!o.hardware);
  const under = figKey(parts, o.pt, Wpt - 4, false), side = figKey(parts, o.pt, Wpt * 0.45, true), sideGap = o.pt * 1.5;
  // key: none, 'under' the bench or 'side' (beside it, on a bench that is taller than it is wide and so leaves the room)
  const draw = key => {
    const fig = { plain: true, bg: '#ffffff', mono: o.mono === true && '#111', noLight: o.mono === 'none', partsBw: o.parts === 'bw', font: FIG_FONT, tidy: true, ports: !!o.ports, labels: o.names === 'none' ? false : undefined, unnamed, numbers: key ? new Map(parts.map((e, i) => [e.id, i + 1])) : null };
    const below = bar + (key === 'under' ? under.h + o.pt : 0), beside = key === 'side' ? side.w + sideGap : 0;
    return Object.assign(figFitted(fig, o.pt, b => Math.min((Wpt - beside) / b.w, (maxH - below) / b.h)), { fig, key, under: below, beside });
  };
  // Auto: the names beside the parts when they sit well; numbers and a key when a name would lie on something or too many are led out
  let F = draw(o.names === 'key' ? 'under' : null);
  const how = F.fig.placed;
  if (o.names === 'auto' && parts.length > 1 && how && (how.clash > 0 || how.far > Math.max(2, 0.2 * how.n))) F = draw('under');
  if (F.key) {
    // beside the bench when that draws the bench no smaller and the key is no taller than the bench
    const G = draw('side');
    if (G.s >= F.s * 0.999 && side.h <= G.box.h * G.s) F = G;
  }
  const { rec, box, s } = F, bw = box.w * s, bh = box.h * s;
  const g = new VecCtx(Wpt, bh + F.under, { plain: true, res: 4 });
  const ox = F.key === 'side' ? Math.max(0, (Wpt - bw - F.beside) / 2) : (Wpt - bw) / 2;
  figPlace(g, rec, box, ox, 0, s, 0.5, !!o.mono);
  // under the bench (and beside it) white again: a beam running off the bench stops at its edge, clear of the scale bar and the key
  g.fillStyle = '#fff';
  if (F.under > 0) g.fillRect(0, bh, Wpt, F.under);
  if (F.key === 'side') g.fillRect(ox + bw, 0, Wpt - ox - bw, bh);
  if (o.scaleBar) {
    const mmPerPt = 1 / (V().scale * s), L = niceStep(0.18 * Wpt * mmPerPt), len = L / mmPerPt, y = bh + bar * 0.45, x = 2;
    figLine(g, [[x, y - 2.5], [x, y], [x + len, y], [x + len, y - 2.5]], 0.75);
    figSay(g, fmtLen(L), x + len + 3, y + o.pt * 0.35, { size: o.pt });
  }
  if (F.key === 'under') under.draw(g, 2, bh + bar + o.pt * 1.2);
  if (F.key === 'side') side.draw(g, ox + bw + sideGap, Math.max(o.pt * 1.2, (bh - side.h) / 2 + o.pt));
  return { g, unit: 'pt', dpi: 600, keyed: !!F.key, keySide: F.key === 'side', note: o.width + ' × ' + Math.round(g.h / FIG_MM) + ' mm, ' + (o.names === 'none' ? 'no names' : F.key ? (o.names === 'auto' ? 'too crowded for names beside the parts: numbered, with a key, in Helvetica ' : 'numbered, with a key, in Helvetica ') + o.pt + ' pt' : 'names in Helvetica ' + o.pt + ' pt') + ', lines at least 0.5 pt' };
}

/* ---- Technical drawing ---- */
const FIG_SCALES = [[5, '5:1'], [2, '2:1'], [1, '1:1'], [0.5, '1:2'], [0.4, '1:2.5'], [0.2, '1:5'], [0.1, '1:10'], [0.05, '1:20'], [0.04, '1:25'], [0.02, '1:50'], [0.01, '1:100']];
const FIG_PART_NAMES = () => Object.fromEntries(Object.keys(PALETTES).flatMap(p => PALETTES[p].map(r => [r[0], r[2] || r[1]])));
export function partKindName(e, names = FIG_PART_NAMES()) {
  const k = e.type === 'fcomp' ? e.kind : (e.type === 'elec' || e.type === 'pic') ? e.type + ':' + e.kind : null;
  return (k && names[k]) || (e.mmw && e.type === 'source' ? 'Feed horn' : '') || TYPE_LABEL[e.type] || e.type;
}
function technicalFigure(o) {
  const [SW, SH] = o.sheet === 'A3' ? [1191, 842] : [842, 595], M = 20, RC = o.sheet === 'A3' ? 320 : 250;
  const parts = figNamed(!!o.hardware);
  const callouts = o.callouts && parts.length > 0;
  // the drawing's area, less room for the callouts above and below and the dimensions below and at the right
  const A = { x: M + 12, y: M + 12, w: SW - 2 * M - RC - 30, h: SH - 2 * M - 24 };
  const top = callouts ? 26 : 0, under = (callouts ? 26 : 0) + (o.dims ? 30 : 0), right = o.dims ? 40 : 0;
  const D = { x: A.x + 4, y: A.y + top, w: A.w - right - 8, h: A.h - top - under };
  const fig = { plain: true, bg: '#ffffff', mono: o.mono && '#8a9099', partsBw: o.parts === 'bw', font: FIG_FONT, tidy: true, ports: false, labels: callouts ? false : undefined, unnamed: figUnnamed(!!o.hardware) };   // the light grey; the parts in their colours, or black and white
  const per = () => V().scale;                                        // canvas pixels a millimetre
  let ratio = FIG_SCALES[FIG_SCALES.length - 1];
  const scaleOf = b => {
    const k = Math.min(D.w / b.w, D.h / b.h) * per() / FIG_MM;            // paper mm to a bench mm, to fill the area
    ratio = FIG_SCALES.find(r => r[0] <= k * 1.0001) || [k, '1:' + (+(1 / k).toPrecision(2))];
    return ratio[0] * FIG_MM / per();
  };
  const { rec, box, s } = figFitted(fig, 7, scaleOf);
  const g = new VecCtx(SW, SH, { plain: true, res: 3 });
  const ox = D.x + (D.w - box.w * s) / 2, oy = D.y + (D.h - box.h * s) / 2;
  figPlace(g, rec, box, ox, oy, s, 0.35, !!o.mono);
  const dBot = oy + box.h * s, dRight = ox + box.w * s;            // the drawing's own edges: the callouts and dimensions kept close to it
  // the sheet round the drawing white again (a ray running off the bench stops at the drawing's edge)
  g.fillStyle = '#fff';
  for (const [x, y, w, hh] of [[0, 0, SW, A.y], [0, A.y + A.h, SW, SH - A.y - A.h], [0, 0, A.x, SH], [A.x + A.w, 0, SW - A.x - A.w, SH]]) g.fillRect(x, y, w, hh);
  const P = e => [ox + (sx(e.x) - box.x) * s, oy + (sy(e.y) - box.y) * s];
  // ---- dimensions: the parts' centres, along (below) and across (at the right), a chain of steps in mm ----
  if (o.dims && parts.length > 1) {
    const chain = (vals, along) => {
      const u = [];
      for (const v of vals.slice().sort((a, b) => a - b)) if (!u.length || v - u[u.length - 1] > 0.05) u.push(v);
      if (u.length < 2) return;
      const at = along ? Math.min(A.y + A.h - 12, dBot + (callouts ? 30 : 0) + 12) : Math.min(A.x + A.w - 14, dRight + 14);
      const pos = v => along ? ox + (sx(v) - box.x) * s : oy + (sy(v) - box.y) * s;
      // extension lines from each part's centre to the dimension line
      for (const e of parts) {
        const [px, py] = P(e), v = along ? e.x : e.y;
        if (!u.some(w => Math.abs(w - v) <= 0.05)) continue;
        if (along) figLine(g, [[px, py + 3], [px, at + 3]], 0.25, FIG_SOFT, [2, 1.5]); else figLine(g, [[px + 3, py], [at + 3, py]], 0.25, FIG_SOFT, [2, 1.5]);
      }
      for (let i = 1; i < u.length; i++) {
        const a = pos(u[i - 1]), b = pos(u[i]), d = u[i] - u[i - 1], t = String(+d.toFixed(d < 10 ? 2 : 1));
        if (along) figLine(g, [[a, at], [b, at]], 0.4); else figLine(g, [[at, a], [at, b]], 0.4);
        // arrowheads, in at each end
        const hd = Math.min(3.5, Math.abs(b - a) / 3);
        g.fillStyle = FIG_INK;
        for (const [p, dir] of [[a, Math.sign(b - a)], [b, -Math.sign(b - a)]]) {
          g.beginPath();
          if (along) { g.moveTo(p, at); g.lineTo(p + dir * hd, at - hd * 0.35); g.lineTo(p + dir * hd, at + hd * 0.35); }
          else { g.moveTo(at, p); g.lineTo(at - hd * 0.35, p + dir * hd); g.lineTo(at + hd * 0.35, p + dir * hd); }
          g.closePath(); g.fill();
        }
        g.font = '6.5px ' + FIG_FONT;
        const tw = g.measureText(t).width, room = Math.abs(b - a) > tw + 4, off = room || i % 2 ? -2 : 8;
        if (along) figSay(g, t, (a + b) / 2, at + off, { size: 6.5, align: 'center' });
        else { g.save(); g.translate(at + (room || i % 2 ? -2 : 8), (a + b) / 2); g.rotate(-Math.PI / 2); figSay(g, t, 0, 0, { size: 6.5, align: 'center' }); g.restore(); }
      }
    };
    chain(parts.map(e => e.x), true);
    chain(parts.map(e => e.y), false);
  }
  // ---- callouts: a numbered balloon for each part, in a row above (the parts in the upper half) or below ----
  if (callouts) {
    const mid = D.y + D.h / 2, R = 6, gap = 2 * R + 2;
    const rows = [[parts.filter(e => P(e)[1] < mid), Math.max(A.y + 10, oy - 14)], [parts.filter(e => P(e)[1] >= mid), Math.min(A.y + A.h - (o.dims ? 30 : 0) - 10, dBot + 14)]];
    for (const [list, y] of rows) {
      const it = list.map(e => ({ e, n: parts.indexOf(e) + 1, p: P(e), x: P(e)[0] })).sort((a, b) => a.x - b.x);
      for (let i = 0; i < it.length; i++) it[i].x = Math.max(it[i].x, A.x + R + 2, i ? it[i - 1].x + gap : -Infinity);
      for (let i = it.length - 1; i >= 0; i--) it[i].x = Math.min(it[i].x, D.x + D.w + R, i < it.length - 1 ? it[i + 1].x - gap : Infinity);
      for (const c of it) {
        const dx = c.p[0] - c.x, dy = c.p[1] - y, d = Math.hypot(dx, dy) || 1;
        figLine(g, [[c.x + dx / d * R, y + dy / d * R], c.p], 0.35);
        g.fillStyle = FIG_INK; g.beginPath(); g.arc(c.p[0], c.p[1], 0.9, 0, 2 * Math.PI); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(c.x, y, R, 0, 2 * Math.PI); g.fill();
        g.strokeStyle = FIG_INK; g.lineWidth = 0.6; g.setLineDash([]); g.stroke();
        figSay(g, String(c.n), c.x, y + 2.4, { size: 6.5, align: 'center', bold: true });
      }
    }
  }
  // ---- the frame, the parts list and the title block ----
  g.strokeStyle = FIG_INK; g.lineWidth = 0.8; g.setLineDash([]); g.strokeRect(M, M, SW - 2 * M, SH - 2 * M);
  figLine(g, [[SW - M - RC - 12, M], [SW - M - RC - 12, SH - M]], 0.5);
  const tx = SW - M - RC, bh = 92, by = SH - M - bh;
  if (callouts) {
    const cols = [['No.', 16], ['Name', RC * 0.27], ['Part', RC * 0.28], ['x (mm)', RC * 0.13], ['y (mm)', RC * 0.13], ['Angle (°)', 0]];
    cols[5][1] = RC - cols.slice(0, 5).reduce((t, c) => t + c[1], 0);
    let y = M + 8;
    figSay(g, 'Parts', tx, y + 8, { size: 9, bold: true }); y += 16;
    const row = (vals, bold) => {
      let x = tx;
      vals.forEach((v, i) => { const w = cols[i][1], num = i >= 3; figSay(g, figFit(g, v, w - 4, 6.5), num ? x + w - 3 : x + 2, y + 7.5, { size: 6.5, bold, align: num ? 'right' : 'left' }); x += w; });
      y += 10; figLine(g, [[tx, y], [tx + RC, y]], bold ? 0.5 : 0.2, bold ? FIG_INK : '#9aa3ab');
    };
    row(cols.map(c => c[0]), true);
    const names = FIG_PART_NAMES(), fits = Math.floor((by - 10 - y) / 10);
    const shown = parts.length > fits ? parts.slice(0, fits - 1) : parts;
    shown.forEach(e => row([String(parts.indexOf(e) + 1), e.name || '', partKindName(e, names), (+e.x.toFixed(2)).toString(), (+e.y.toFixed(2)).toString(), (+(e.angle || 0).toFixed(2)).toString()]));
    if (shown.length < parts.length) figSay(g, '… and ' + (parts.length - shown.length) + ' more', tx + 2, y + 8, { size: 6.5, ink: FIG_SOFT });
  }
  g.strokeStyle = FIG_INK; g.lineWidth = 0.8; g.strokeRect(tx, by, RC, bh);
  figLine(g, [[tx, by + 40], [tx + RC, by + 40]]); figLine(g, [[tx, by + 66], [tx + RC, by + 66]]);
  for (const f of [1 / 3, 2 / 3]) figLine(g, [[tx + RC * f, by + 40], [tx + RC * f, by + bh]]);
  const bench = project.benches.length > 1 ? (project.benches.find(b => b.id === project.tab) || {}).name || '' : '';
  figSay(g, figFit(g, o.title || project.name || 'Bench', RC - 16, 13), tx + 8, by + 18, { size: 13, bold: true });
  figSay(g, figFit(g, 'Optical layout' + (bench ? ', ' + bench : ''), RC - 16, 8), tx + 8, by + 32, { size: 8, ink: FIG_SOFT });
  const cell = (x, y, label, v) => { figSay(g, label, x + 5, y + 9, { size: 6, ink: FIG_SOFT }); figSay(g, figFit(g, v, RC / 3 - 10, 8), x + 5, y + 20, { size: 8 }); };
  cell(tx, by + 40, 'Scale', ratio[1]); cell(tx + RC / 3, by + 40, 'Units', 'mm, degrees'); cell(tx + 2 * RC / 3, by + 40, 'Sheet', o.sheet + ', 1 of 1');
  cell(tx, by + 66, 'Date', new Date().toISOString().slice(0, 10)); cell(tx + RC / 3, by + 66, 'Drawn by', o.by || '—'); cell(tx + 2 * RC / 3, by + 66, 'Drawn with', 'JEKray');
  return { g, unit: 'pt', dpi: 300, note: o.sheet + ' landscape, scale ' + ratio[1] + (callouts ? ', ' + parts.length + ' parts listed' : '') };
}

/* the bench's own ground under a picture of it: its colour, and its 25 mm holes as the bench draws them (big: their
   size against a screen's), the picture's box at (ox, oy), s picture pixels to a canvas pixel */
function figGround(g, SW, SH, box, ox, oy, s, big) {
  const light = benchLight();
  g.fillStyle = benchBg(); g.fillRect(0, 0, SW, SH);
  if (!benchHoles()) return;
  const k = V().scale * s, r = Math.min(light ? 3.5 : 5, Math.max(1, (light ? 2.2 : 3) * k)) * big;
  const wxOf = X => (X - ox) / s + box.x, wyOf = Y => (Y - oy) / s + box.y;           // picture to canvas pixels
  const toW = (px, py) => [V().cx + (px - W / 2) / V().scale, V().cy - (py - H / 2) / V().scale];
  const [a0, b1] = toW(wxOf(0), wyOf(0)), [a1, b0] = toW(wxOf(SW), wyOf(SH));
  g.fillStyle = light ? 'rgba(95,75,45,0.11)' : '#424d55';
  if (25 * k > 6) for (let x = Math.floor(a0 / 25) * 25; x <= a1; x += 25) for (let y = Math.floor(b0 / 25) * 25; y <= b1; y += 25) {
    g.beginPath(); g.arc(ox + (sx(x) - box.x) * s, oy + (sy(y) - box.y) * s, r, 0, 2 * Math.PI); g.fill();
  }
}
/* One frame of the bench, as it looks, at a size of its own (J.renderPNG, for frame-by-frame video): width × height
   pixels, the view { cx, cy, scale } given (scale in the frame's own pixels a mm) or the bench's own. A PNG's data URL. */
export function renderFrame(o = {}) {
  let in3d = false;
  try { in3d = V3D.active(); } catch (err) { in3d = false; }
  if (in3d) return Promise.reject(new Error('switch to the 2D view first'));
  const FW = Math.max(16, Math.min(8192, Math.round(o.width || W))), FH = Math.max(16, Math.min(8192, Math.round(o.height || H)));
  const keep = Object.assign({}, V()), k = Math.min(W / FW, H / FH), view = o.view || keep;
  let F;
  try {
    Object.assign(V(), { cx: view.cx, cy: view.cy, scale: (o.view ? view.scale : keep.scale * Math.min(FW / W, FH / H)) * k });
    const rec = figRecord({ plain: true, labels: o.labels === false ? false : undefined });
    const box = { x: W / 2 - FW * k / 2, y: H / 2 - FH * k / 2, w: FW * k, h: FH * k }, g = new VecCtx(FW, FH, { res: 1 });
    figGround(g, FW, FH, box, 0, 0, 1 / k, 1);
    figPlace(g, rec, box, 0, 0, 1 / k, 0);
    F = { g, unit: '', dpi: 72, opts: { fmt: 'png' } };
  } finally { Object.assign(V(), keep); requestRender(); }
  return figurePng(F).then(b => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = () => no(fr.error); fr.readAsDataURL(b); }));
}

/* ---- Presentation ---- */
function slidesFigure(o) {
  const [SW, SH] = o.size === '43' ? [1600, 1200] : [1920, 1080];
  const fig = { plain: true };
  const { rec, box, s } = figFitted(fig, Math.round(SH / 40), b => Math.min(SW * 0.9 / b.w, SH * 0.86 / b.h));
  const g = new VecCtx(SW, SH, { res: 1 });
  const ox = (SW - box.w * s) / 2, oy = (SH - box.h * s) / 2, light = benchLight();
  figGround(g, SW, SH, box, ox, oy, s, SH / 800);
  figPlace(g, rec, box, ox, oy, s, 1);
  figSay(g, 'Made with JEKray · jeksys.net', SW - 24, SH - 20, { size: Math.round(SH / 70), align: 'right', ink: light ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.55)' });
  return { g, unit: '', dpi: 72, note: SW + ' × ' + SH + ' pixels, the bench as it looks' };
}

/* the figure for a preset and its choices; the view framed to fit while it is drawn, then put back */
export function makeFigure(preset, o) {
  const keep = Object.assign({}, V());                                 // (in the 3D view too: a figure is the bench from above, render.js render)
  fitView(true);
  try {
    const opts = Object.assign({}, FIGURE_DEFAULTS[preset], o);
    return Object.assign(preset === 'technical' ? technicalFigure(opts) : preset === 'slides' ? slidesFigure(opts) : journalFigure(opts), { opts });
  } finally { Object.assign(V(), keep); requestRender(); }
}
export const figureSvg = (F, title) => layoutSvg(F.g, title || project.name, F.unit);
/* the figure as a picture: its SVG drawn at the dpi asked, on white (or the slide's own colour) */
function figurePng(F) {
  const k = F.dpi / 72, svg = figureSvg(F), url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  return new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = Math.round(F.g.w * k); c.height = Math.round(F.g.h * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(b => b ? ok(b) : no(new Error('the picture could not be made here')), 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('the picture could not be made here')); };
    img.src = url;
  });
}
export async function figureBlob(F) {
  const f = F.opts.fmt;
  if (f === 'svg') return new Blob([figureSvg(F)], { type: 'image/svg+xml' });
  if (f === 'pdf') return pdfDoc([F.g], project.name);
  return figurePng(F);
}
/* File › Export › Figure…'s Export */
export async function exportFigure(preset, o) {
  if (!accountGate('export a figure')) return null;
  if (!await lightIn('the figure')) return null;
  try {
    const F = makeFigure(preset, o), ext = F.opts.fmt === 'svg' ? 'svg' : F.opts.fmt === 'pdf' ? 'pdf' : 'png';
    const name = safeFileName(project.name) + ' - ' + (FIGURE_PRESETS.find(p => p[0] === preset) || [0, 'figure'])[1].toLowerCase() + '.' + ext;
    downloadFile(name, await figureBlob(F));
    track('export', 'figure.' + preset);
    toast('Saved ' + name + (project.elements.some(onTab) ? '' : '. There is nothing on the bench yet'));
    return name;
  } catch (err) { toast('The figure could not be made: ' + err.message, true); return null; }
}

/* ---- the dialog ---- */
const FIG_KEY = 'jek-rt-figure';
const FIG_FIELDS = {
  journal: [['width', 'Width', [[85, 'Single column, 85 mm'], [174, 'Double column, 174 mm']]], ['mono', 'Light', [[false, 'In its colour'], [true, 'Black'], ['none', 'Left out']]], ['parts', 'Parts', [['colour', 'In their colours'], ['bw', 'Black and white']]],
    ['names', 'Names', [['auto', 'Beside the parts, numbered if crowded'], ['beside', 'Beside the parts'], ['key', 'Numbered, with a key'], ['none', 'None']]], ['hardware', 'Hardware', [[false, 'Not named'], [true, 'Named, after the parts']]],
    ['pt', 'Size', [[6, '6 pt'], [7, '7 pt'], [8, '8 pt'], [9, '9 pt'], [10, '10 pt']]], ['ports', 'Port names', [[false, 'Left out'], [true, 'Shown']]], ['scaleBar', 'Scale bar', [[true, 'Yes'], [false, 'No']]],
    ['fmt', 'As', [['pdf', 'PDF (vector)'], ['svg', 'SVG (vector)'], ['png', 'PNG, 600 dpi']]]],
  technical: [['sheet', 'Sheet', [['A4', 'A4'], ['A3', 'A3']]], ['dims', 'Dimensions', [[true, 'Between the parts’ centres'], [false, 'None']]],
    ['callouts', 'Callouts', [[true, 'Numbered, with a parts list'], [false, 'The parts’ names']]], ['hardware', 'Hardware', [[false, 'Not listed'], [true, 'Listed, after the parts']]], ['mono', 'Light', [[true, 'Grey'], [false, 'In its colour']]], ['parts', 'Parts', [['colour', 'In their colours'], ['bw', 'Black and white']]],
    ['title', 'Title', 'text'], ['by', 'Drawn by', 'text'], ['fmt', 'As', [['pdf', 'PDF (vector)'], ['svg', 'SVG (vector)'], ['png', 'PNG, 300 dpi']]]],
  slides: [['size', 'Slide', [['169', '16:9, 1920 × 1080'], ['43', '4:3, 1600 × 1200']]], ['fmt', 'As', [['png', 'PNG'], ['svg', 'SVG (vector)'], ['pdf', 'PDF (vector)']]]],
};
let figDlg = null, figUrl = null;
const figKept = () => { try { return JSON.parse(localStorage.getItem(FIG_KEY)) || {}; } catch (err) { return {}; } };
function figState() {
  const k = figKept(), preset = FIGURE_DEFAULTS[k.preset] ? k.preset : 'journal';
  return { preset, o: Object.assign({}, FIGURE_DEFAULTS[preset], k[preset] || {}) };
}
function figKeep(st) { try { const k = figKept(); k.preset = st.preset; k[st.preset] = st.o; localStorage.setItem(FIG_KEY, JSON.stringify(k)); } catch (err) { /* this visit only */ } }
function figFill() {
  const st = figState(), opts = figDlg.querySelector('.rt-figopts'), tabs = figDlg.querySelector('.rt-figtabs');
  tabs.replaceChildren(...FIGURE_PRESETS.map(([k, label]) => h('button', { type: 'button', class: 'rt-btn' + (k === st.preset ? ' on' : ''), role: 'tab', 'aria-selected': k === st.preset ? 'true' : 'false', 'data-preset': k,
    onclick: () => { const s2 = figState(); s2.preset = k; s2.o = Object.assign({}, FIGURE_DEFAULTS[k], figKept()[k] || {}); figKeep(s2); figFill(); } }, label)));
  opts.replaceChildren();
  for (const [key, label, choices] of FIG_FIELDS[st.preset]) {
    let field;
    if (choices === 'text') {
      field = h('input', { type: 'text', value: st.o[key] || '', placeholder: key === 'title' ? project.name : 'Optional', 'data-key': key });
      field.addEventListener('change', () => { const s2 = figState(); s2.o[key] = field.value.trim(); figKeep(s2); figPreview(); });
    } else {
      field = h('select', { 'data-key': key, 'aria-label': label });
      for (const [v, t] of choices) field.append(h('option', { value: String(v), selected: String(st.o[key]) === String(v) }, t));
      field.addEventListener('change', () => {
        const s2 = figState(), v = choices.find(c => String(c[0]) === field.value)[0];
        s2.o[key] = v; figKeep(s2); figPreview();
      });
    }
    opts.append(h('label', { class: 'rt-figrow' + (Array.isArray(choices) && choices.some(c => c[1].length > 24) ? ' long' : '') }, h('span', null, label), field));
  }
  figPreview();
}
/* (the window, or the kind just chosen, painted first: a large bench's preview takes a second. The one before stays till then) */
let figAsk = 0;
function figPreview() {
  const ask = ++figAsk;
  figDlg.querySelector('.rt-fignote').textContent = 'Drawing the preview…';
  answerFirst(() => { if (ask === figAsk && figDlg.open) figDraw(); });
}
function figDraw() {
  const st = figState(), img = figDlg.querySelector('.rt-figprev img'), note = figDlg.querySelector('.rt-fignote');
  try {
    const F = makeFigure(st.preset, st.o);
    if (figUrl) URL.revokeObjectURL(figUrl);
    const svg = figureSvg(F);
    figDlg.figSvg = svg;                                             // the preview's text (the tests read it)
    figUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    img.src = figUrl; img.hidden = false;
    note.textContent = F.note + '.';
  } catch (err) { img.hidden = true; note.textContent = 'No preview: ' + err.message + '.'; }
}
export function openFigure() {
  if (!figDlg) {
    figDlg = h('dialog', { class: 'rt-dialog rt-wide rt-figure', id: 'figureDialog', 'aria-labelledby': 'figureTitle' },
      h('h2', { id: 'figureTitle' }, 'Export figure'),
      h('p', null, 'The bench as a figure for a paper, a drawing to build from, or a slide. ', h('a', { class: 'rt-link', href: '/jek/docs/jekray/figures/', target: '_blank', rel: 'noopener' }, 'What each one is')),
      h('div', { class: 'rt-figtabs', role: 'tablist', 'aria-label': 'The kind of figure' }),
      h('div', { class: 'rt-figbody' }, h('div', { class: 'rt-figopts' }),
        h('div', { class: 'rt-figside' },
          // the preview whole, as wide as its box, or at twice that (scrolled): small type can be read before it is exported
          h('div', { class: 'rt-figzoom', role: 'group', 'aria-label': 'The preview’s size' }, ...[['fit', 'Whole'], ['width', 'Full width'], ['2', '2×']].map(([k, t]) => h('button', { type: 'button', class: 'rt-btn' + (k === 'fit' ? ' on' : ''), 'data-zoom': k, 'aria-pressed': k === 'fit' ? 'true' : 'false',
            onclick: e => { figDlg.querySelector('.rt-figprev').dataset.zoom = k; for (const b of figDlg.querySelectorAll('.rt-figzoom button')) { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); } } }, t))),
          h('div', { class: 'rt-figprev', 'data-zoom': 'fit' }, h('img', { alt: 'Preview of the figure' })))),
      h('p', { class: 'note rt-fignote', 'aria-live': 'polite' }),
      h('div', { class: 'rt-actions' },
        h('button', { class: 'rt-btn', type: 'button', onclick: () => figDlg.close() }, 'Close'),
        h('button', { class: 'rt-btn primary', type: 'button', id: 'figureGo', onclick: async e => {
          const b = e.currentTarget, st = figState(); b.disabled = true;
          try { if (await exportFigure(st.preset, st.o)) figDlg.close(); } finally { b.disabled = false; }
        } }, 'Export')));
    needMark(figDlg.querySelector('#figureGo'), 'account', 'export a figure');
    document.body.append(figDlg);
  }
  figDlg.showModal();
  figFill();
}
/* the page's wiring for this module: done once, from boot.js */
export function wireFigure() {
  const b = document.getElementById('btnExportFigure');
  if (b) b.addEventListener('click', () => openFigure());
}
