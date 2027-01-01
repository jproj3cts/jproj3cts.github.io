import { lightShare } from './readouts.js';
import { tightFaces } from '../core/geometry.js';
import { fmtGHz, fmtLen, fmtWl } from '../core/format.js';
import { GLASS, absorbRange, glassKey, matLabel, refIndex, glassInfo, glassSearch } from '../core/glass.js';
import { catalogRange, rangeWords } from '../../../shared/core/glass-cat.js';
import { RF_MAT } from '../core/rf.js';
import { normMat, project } from '../state/project.js';
import { PACKS } from '../state/packs.js';
import { allSources, benchNms, fieldDec, getEl, lightMode } from '../state/elements.js';
import { finerHint, steepHint } from './accuracy.js';
import { getCss, inkA, niceStep } from './render.js';
import { allSweeps, playing } from './sweeps.js';
import { pctTxt, stopSweepsFor } from './optimise.js';
import { bindSync, naming, panel, propTable, vs } from './panel.js';
import { h } from '../../../shared/ui/dom.js';
import { ELEC } from '../engines/elec.js';
import { cycleShown } from '../engines/cycle-light.js';
import { diffractionLater } from '../engines/pd-cavity.js';
import { changed, downloadFile, safeFileName, toast } from './actions.js';
import { acctMark, accountGate } from '../../../shared/ui/pro.js';
import { checkpoint } from './tabs.js';
import { ffTurn } from '../core/freeform.js';
import { leftOutWords } from './heavy.js';
import { clamp } from '../../../shared/core/limits.js';

const gaussSrcs = () => allSources().filter(s => s.gauss);

/* ---------- Zooming a panel plot ----------
   Each plot of each element keeps its own window: a zoom factor and a centre for each
   axis, the centre as a fraction of the plot's full range. Ctrl and the wheel (or a trackpad's
   pinch, the same event) zoom about the cursor (Shift: across only, Alt: up and down only); the
   wheel alone scrolls the panel, which a plot can fill. Dragging pans, a double click
   resets, and the buttons under the plot zoom one axis about the middle of the view. */
/* ---------- Axes: ticks and labels, shared by every plot ----------
   An axis is described by { kind, title, fmt }: kind 'len' (mm, shown in m, mm, µm or nm to
   suit the span), 'hz' (shown in GHz to Hz) or 'plain'; title names what is plotted, and fmt,
   if given, writes each tick's label itself. */
export const axisFont = () => '10px ' + getCss('--jek-mono');
export function axisScale(kind, a, b) {
  const m = Math.max(Math.abs(a), Math.abs(b), Math.abs(b - a));
  if (kind === 'len') return m >= 2000 ? [1e-3, 'm'] : m >= 0.5 ? [1, 'mm'] : m >= 5e-4 ? [1e3, 'µm'] : [1e6, 'nm'];
  if (kind === 'hz') return m >= 1e9 ? [1e-9, 'GHz'] : m >= 1e6 ? [1e-6, 'MHz'] : m >= 1e3 ? [1e-3, 'kHz'] : [1, 'Hz'];
  if (kind === 's') return m >= 1 ? [1, 's'] : m >= 1e-3 ? [1e3, 'ms'] : m >= 1e-6 ? [1e6, '\u00b5s'] : [1e9, 'ns'];
  return [1, ''];
}
/* round-number ticks over [a, b], about `target` of them */
function axisTicks(a, b, spec, target) {
  // (an axis ruled at a step of its own: a spectrum's decibels a division, down from its top)
  if (spec.step > 0) {
    const ticks = [], dec = Math.max(0, -Math.floor(Math.log10(spec.step) + 1e-9));
    for (let i = 0; i < 40 && spec.from - i * spec.step >= a - 1e-9 * spec.step; i++) ticks.unshift({ at: spec.from - i * spec.step, text: (spec.from - i * spec.step).toFixed(dec) });
    return { ticks, unit: '' };
  }
  const [k, unit] = axisScale(spec.kind, a, b);
  const A = a * k, B = b * k, span = B - A, ticks = [];
  // (none over a range that is rounding alone: a step that small cannot be counted by)
  if (!(span > 1e-12 * Math.max(Math.abs(A), Math.abs(B))) || !isFinite(span)) return { ticks, unit };
  // (two labels at least, whatever round numbers the range happens to miss: one alone gives no scale)
  const held = s => Math.floor(B / s + 1e-9) - Math.ceil(A / s - 1e-9) + 1;
  let step = niceStep(span / Math.max(1, target));
  for (let i = 0; i < 4 && held(step) < 2; i++) step = niceStep(step / 2.5);
  const dec = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  for (let i = Math.ceil(A / step - 1e-9); i * step <= B + step * 1e-9; i++) {
    const v = Math.abs(i) < 1e-9 ? 0 : i * step;
    ticks.push({ at: v / k, text: spec.fmt ? spec.fmt(v / k) : v.toFixed(dec) });
  }
  return { ticks, unit };
}
/* the unit an axis over [a, b] shows its lengths in, for the words under the plot */
export const axisUnit = (kind, a, b) => axisScale(kind, a, b)[1];
const axisTitle = (spec, unit) => [spec.title, unit].filter(Boolean).join(', ');
/* what an across axis takes under the plot: a row of tick labels, and its title on a row of its own */
const AXIS_FOOT = 30;
/* The plotting area inside a w x hgt canvas: room on the left for the up axis's labels,
   under it for the across axis's and its title, and above it for the up axis's title, with the top right
   corner kept clear for the button that matches plots to each other */
export function plotArea(c, w, hgt, yr, sy, opt = {}) {
  c.font = axisFont();
  // measured over the ticks drawAxes will draw (as many as the height takes; sy.own: a part of yr that alone has them)
  const t = opt.top !== undefined ? opt.top : 26, b = AXIS_FOOT;
  let lw = 0;
  for (const k of axisTicks(...(sy.own || yr), sy, Math.max(4, Math.floor((hgt - t - b) / 20))).ticks) lw = Math.max(lw, c.measureText(k.text).width);
  const l = Math.ceil(lw) + 8;
  return { l, t, w: Math.max(10, w - l - (opt.right !== undefined ? opt.right : 6)), h: Math.max(10, hgt - t - b) };
}
export function drawAxes(c, A, xr, yr, sx, sy, opt = {}) {
  c.save();
  c.font = axisFont(); c.lineWidth = 1; c.setLineDash([]);
  const ink = getCss('--jek-ink-soft'), right = A.l + A.w, bottom = A.t + A.h;
  const X = v => A.l + (v - xr[0]) / ((xr[1] - xr[0]) || 1) * A.w;
  const Y = v => bottom - (v - yr[0]) / ((yr[1] - yr[0]) || 1) * A.h;
  const tx = axisTicks(xr[0], xr[1], sx, Math.max(2, Math.floor(A.w / 60)));
  const ty = axisTicks(...(sy.own || yr), sy, Math.max(4, Math.floor(A.h / 20)));
  // faint grid at the ticks, then the axis lines and the ticks themselves
  if (!opt.noGrid) {
    c.strokeStyle = inkA(0.06); c.beginPath();
    for (const t of tx.ticks) { const p = Math.round(X(t.at)) + 0.5; if (p > A.l + 1 && p < right - 1) { c.moveTo(p, A.t); c.lineTo(p, bottom); } }
    for (const t of ty.ticks) { const p = Math.round(Y(t.at)) + 0.5; if (p > A.t + 1 && p < bottom - 1) { c.moveTo(A.l, p); c.lineTo(right, p); } }
    c.stroke();
  }
  const x0 = Math.round(A.l) - 0.5, yB = Math.round(bottom) + 0.5;
  c.strokeStyle = inkA(0.4); c.beginPath();
  c.moveTo(x0, A.t); c.lineTo(x0, yB); c.lineTo(right, yB);
  for (const t of tx.ticks) { const p = Math.round(X(t.at)) + 0.5; if (p >= A.l - 1 && p <= right + 1) { c.moveTo(p, yB); c.lineTo(p, yB + 4); } }
  for (const t of ty.ticks) { const p = Math.round(Y(t.at)) + 0.5; if (p >= A.t - 1 && p <= bottom + 1) { c.moveTo(x0, p); c.lineTo(x0 - 4, p); } }
  c.stroke();
  c.fillStyle = ink;
  // across: tick labels wherever they fit clear of each other, the title under them at the right end
  const titleX = axisTitle(sx, tx.unit);
  c.textBaseline = 'alphabetic';
  if (titleX) { c.textAlign = 'right'; c.fillText(titleX, right, yB + 26); }
  const limit = c.canvas.clientWidth || right + 6;
  let last = -Infinity; c.textAlign = 'center';
  for (const t of tx.ticks) {
    const at = X(t.at), half = c.measureText(t.text).width / 2, p = Math.max(half, Math.min(limit - half, at));    // (one at the very edge is moved in to fit)
    if (at < A.l - 1 || at > right + 1 || p - half < last + 6) continue;
    c.fillText(t.text, p, yB + 14); last = p + half;
  }
  // up: labels to the left of the axis, the title above it
  c.textAlign = 'right'; c.textBaseline = 'middle'; last = Infinity;
  for (const t of ty.ticks) {
    const p = Y(t.at);
    if (p < A.t - 1 || p > bottom + 1 || p + 5 > last - 2) continue;
    c.fillText(t.text, x0 - 5, p); last = p - 5;
  }
  const titleY = axisTitle(sy, ty.unit);
  if (titleY && A.t >= 16) {                                      // (opt.titleAt: over a key to the curves, which is over the plot)
    // clear of the top tick's label, and of the sync button in the corner: a long title shrinks, then is cut short
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const room = opt.titleRoom || (c.canvas.clientWidth || right + 6) - 30;
    let t = titleY, px = parseFloat(c.font) || 11;
    while (c.measureText(t).width > room && px > 8.5) { px -= 0.5; c.font = c.font.replace(/[\d.]+px/, px + 'px'); }
    // (its unit is kept: what is cut short is the name before it)
    const unit = (/(, [^,()]+| \([^()]*\))$/.exec(titleY) || [''])[0], end = '\u2026' + unit;
    if (c.measureText(t).width > room) { t = titleY.slice(0, titleY.length - unit.length); while (c.measureText(t + end).width > room && t.length > 4) t = t.slice(0, -1); t = t.trimEnd() + end; }
    c.fillText(t, 2, opt.titleAt || A.t - 8);
  }
  c.restore();
}

/* The key to a plot's curves, in rows between the up axis's title and the plot (over the curves it hid them): items
   { name, colour, dash, faint, or dot or ring for plotted points }. keyRows lays them out for the plot's width, before its canvas is sized for them */
const KEY_ROW = 13, KEY_TOP = 29, KEY_SWATCH = 18;
export function keyRows(c, w, items) {
  c.save(); c.font = axisFont();
  const at = []; let x = 2, row = 0;
  for (const S of items.length > 1 ? items : []) {
    const wt = KEY_SWATCH + 4 + c.measureText(S.name).width;
    if (x > 2 && x + wt > w - 4) { x = 2; row++; }
    at.push({ S, x, row }); x += wt + 10;
  }
  c.restore();
  return { at, h: at.length ? KEY_ROW * (row + 1) : 0, top: 26 + (at.length ? KEY_ROW * (row + 1) : 0), titleAt: 18 };
}
export function drawCurveKey(c, K) {
  c.save(); c.font = axisFont(); c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineWidth = 1.5;
  for (const { S, x, row } of K.at) {
    const y = KEY_TOP + KEY_ROW * row;
    c.strokeStyle = S.colour; c.setLineDash(S.dash ? [4, 3] : S.faint ? [1, 3] : []);
    c.beginPath();
    if (S.dot || S.ring) { c.arc(x + KEY_SWATCH - 5, y, S.dot ? 1.8 : 3.4, 0, 2 * Math.PI); c.fillStyle = S.colour; if (S.dot) c.fill(); else c.stroke(); } else { c.moveTo(x, y); c.lineTo(x + KEY_SWATCH, y); c.stroke(); }
    c.fillStyle = getCss('--jek-ink-soft'); c.fillText(S.name, x + KEY_SWATCH + 4, y);
  }
  c.restore();
}
/* The value at the pointer, on a line of its own under a plot: each draw leaves cv._at, the words for a point of the canvas */
export function plotReading(cv) {
  const line = h('div', { class: 'rt-lread mono', 'aria-live': 'off', 'data-at': '' }, '\u00a0');
  let at = null;
  cv._reads = () => { const t = at && cv._at && cv._at(...at) || '\u00a0'; if (line.textContent !== t) line.textContent = t; };
  cv.addEventListener('pointermove', e => { const q = cv.getBoundingClientRect(); at = [e.clientX - q.left, e.clientY - q.top]; cv._reads(); });
  cv.addEventListener('pointerleave', () => { at = null; cv._reads(); });
  return line;
}
/* the words for the plotted point nearest the pointer, within reach (px) of it: pts { px, py, say } */
export function nearestSaid(pts, x, y, reach = 16) {
  let best = null, d = reach * reach;
  for (const q of pts) { const e = (q.px - x) ** 2 + (q.py - y) ** 2; if (e < d) { d = e; best = q; } }
  return best ? best.say() : '';
}
/* a curve's height at x, between its two points either side; null off its ends */
function curveAt(xs, ys, x) {
  const n = xs.length; if (!(n > 1) || x < xs[0] || x > xs[n - 1]) return null;
  let i = 1; while (i < n - 1 && xs[i] < x) i++;
  const f = (x - xs[i - 1]) / ((xs[i] - xs[i - 1]) || 1);
  return ys[i - 1] + f * (ys[i] - ys[i - 1]);
}

/* ---------- Matching one plot's axes on the others like it ----------
   A plot's canvas carries _sync (what it shows, its zoom, how to redraw it) and, once drawn
   with data, _full: the whole range of each axis in the units its ticks show. The window of
   one plot is then copied, in those units, to every other open plot of the same kind, which
   may mean zooming a small pattern out past its own data so both show the same span. */
const SYNC_SVG = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.2 6.3A5.3 5.3 0 0 0 3.6 4.4L2.4 5.6"/><path d="M2.4 2.4v3.2h3.2"/><path d="M2.8 9.7a5.3 5.3 0 0 0 9.6 1.9l1.2-1.2"/><path d="M13.6 13.6v-3.2h-3.2"/></svg>';
const SYNC_NAMES = { 'diff-map': 'irradiance maps', 'diff-psf': 'profiles', 'diff-mtf': 'MTF plots', 'diff-ee': 'enclosed energy plots',
  'cav-scan': 'resonance scans', 'ray-power': 'ray power plots', 'ray-phase': 'phase plots',
  'ray-wave': 'wavefront plots', 'ray-fan': 'ray fans', 'ray-angle': 'arrival angle plots', 'ray-opl': 'optical path plots',
  'aber-spots': 'spot diagrams', 'aber-fan': 'ray fans across the field', 'aber-wave': 'wavefronts across the field', 'aber-curv': 'field curves', 'aber-dist': 'distortion plots', 'aber-rms': 'RMS wavefront plots' };
export function plotFrame(cv, getKey, getZ, redraw) {
  cv._sync = { getKey, getZ, redraw };
  const btn = h('button', { class: 'rt-sync', type: 'button', onclick: () => syncFrom(cv) });
  btn.hidden = true;
  btn.innerHTML = SYNC_SVG;
  cv._syncBtn = btn;
  // Freeze: the axes keep the ranges they have now, so a plot holds still while a sweep plays
  // instead of fitting itself to every step; zoom and pan still work within them
  const fz = h('button', { class: 'rt-sync rt-freeze', type: 'button' });
  fz.innerHTML = LOCK_SVG;
  const showFz = () => {
    const Z = getZ(), on = !!(Z && Z.freeze);
    fz.setAttribute('aria-pressed', on ? 'true' : 'false');
    fz.title = on ? 'Unfreeze the axes: fit them to the plot again' : 'Freeze the axes: keep this scale while sweeps play';
  };
  fz.addEventListener('click', () => {
    const Z = getZ();
    if (!Z) return;
    if (Z.freeze) delete Z.freeze;
    // with the brightness scale too, where the plot has one (a map's colours, a profile's peak)
    else if (cv._full) Z.freeze = { x: cv._full.x.slice(), y: cv._full.y.slice(), pk: cv._full.pk, top: cv._full.top };
    else return;
    showFz(); redraw();
  });
  bindSync(fz, showFz);
  cv._fzSync = showFz;                  // and after each draw: the plot may now be another view
  const box = h('div', { class: 'rt-plot' }, cv, h('div', { class: 'rt-plot-tools' }, btn, fz));
  // a plot is drawn to the width it had then; when a panel is pinned, unpinned or resized
  // that width changes, and a canvas left at the old one is stretched to fit
  let drawnW = -1;
  // (redrawn on the next frame, not inside the observer: a redraw that changes the box's size
  // there would loop the observer, which the browser reports as an error)
  new ResizeObserver(() => requestAnimationFrame(() => {
    const w = cv.clientWidth;
    if (w && Math.abs(w - drawnW) > 0.5) { drawnW = w; redraw(); }
  })).observe(box);
  return box;
}
const plotCanvases = () => [...document.querySelectorAll('.rt-panel canvas')].filter(c => c._sync && c.offsetParent !== null);
function syncFrom(cv) {
  const key = cv._sync.getKey(), F = cv._full, Z = cv._sync.getZ();
  if (!F || !Z) return;
  const [xa, xb] = zoomRange(Z, 'x', F.x[0], F.x[1]), [ya, yb] = zoomRange(Z, 'y', F.y[0], F.y[1]);
  let n = 0;
  for (const o of plotCanvases()) {
    if (o === cv || !o._full || o._sync.getKey() !== key) continue;
    const P = o._full, Zo = o._sync.getZ();
    if (!Zo) continue;
    const fit = (lo, hi, a, b, ax) => {
      if (!(hi > lo) || !(b > a)) return;
      Zo['k' + ax] = clamp((hi - lo) / (b - a), 1 / ZOOM_MAXK, ZOOM_MAXK);
      Zo['c' + ax] = ((a + b) / 2 - lo) / (hi - lo); Zo.own = true;
    };
    const Px = Zo.freeze ? Zo.freeze.x : P.x, Py = Zo.freeze ? Zo.freeze.y : P.y;
    fit(Px[0], Px[1], xa, xb, 'x'); fit(Py[0], Py[1], ya, yb, 'y');
    o._sync.redraw(); n++;
  }
  if (n) toast('Matched ' + n + ' other plot' + (n > 1 ? 's' : '') + ' to this one’s axes');
}
/* the button shows on a plot only while another open panel shows the same kind of plot */
let syncBtnsQueued = false;
export function updateSyncButtons() {
  if (syncBtnsQueued) return;
  syncBtnsQueued = true;
  requestAnimationFrame(() => {
    syncBtnsQueued = false;
    const all = plotCanvases(), count = new Map();
    for (const c of all) { const k = c._full && c._sync.getKey(); if (k) count.set(k, (count.get(k) || 0) + 1); }
    for (const c of all) {
      if (c._fzSync) c._fzSync();
      const k = c._sync.getKey(), on = !!c._full && count.get(k) > 1;
      c._syncBtn.hidden = !on;
      if (on) c._syncBtn.title = 'Match the other open ' + (SYNC_NAMES[k] || 'plots like this') + ' to this one’s axes';
    }
  });
}

const ZOOM_MAXK = 1000;
const LOCK_SVG = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor"/></svg>';
export function plotZoom(el, plot) {
  const s = vs(el), z = s.zoom || (s.zoom = {});
  return z[plot] || (z[plot] = { kx: 1, ky: 1, cx: 0.5, cy: 0.5 });
}
/* The visible part of [lo, hi] on one axis, keeping the window inside the full range */
export function zoomRange(Z, axis, lo, hi) {
  // frozen axes keep the range they had when frozen, whatever the data does now
  if (Z.freeze && Z.freeze[axis]) [lo, hi] = Z.freeze[axis];
  // below 1 the window is wider than the data (a plot matched to a bigger one): it then
  // keeps all of the data in view rather than all of the view on the data
  const k = Z['k' + axis], half = 0.5 / k;
  Z['c' + axis] = clamp(Z['c' + axis], Math.min(half, 1 - half), Math.max(half, 1 - half));
  const c = Z['c' + axis], r = hi - lo;
  return [lo + (c - half) * r, lo + (c + half) * r];
}
const zoomed = Z => Z.kx !== 1 || Z.ky !== 1;
/* Zoom one axis by f, keeping the point at fraction p of the view where it is */
function zoomAxis(Z, axis, f, p) {
  const k0 = Z['k' + axis], k1 = clamp(k0 * f, Math.min(1, k0), Math.max(ZOOM_MAXK, 20 * (Z.light || 0)));
  const at = Z['c' + axis] - 0.5 / k0 + p / k0;        // that point, as a fraction of the full range
  Z['k' + axis] = k1;
  Z['c' + axis] = at - p / k1 + 0.5 / k1;
  Z.own = true;
}
/* A map of a face opens framed on the light, when that is a small part of the face (under a quarter of it across): on the
   rectangle the field was worked out over. It keeps to the light until the view is changed by hand (Z.own); Reset goes
   back to it, Whole face shows all of the face. While sweeps play the frame only grows, to hold the light wherever they
   take it, so a spot that moves is seen to move; where the light is that small at any step, it is framed on the widest
   step's rectangle, however wide, not put back to the whole face, on which the small ones are a dot (SP-285). */
const wholeFace = Z => { Object.assign(Z, { kx: 1, ky: 1, cx: 0.5, cy: 0.5, own: true }); };
export function frameLight(Z, L, M) {
  if (Z.own || Z.freeze) return;
  let r = [M.u0, M.u1, M.v0, M.v1];
  if (!r.every(isFinite)) return;
  const across = () => 2 * L / Math.max(r[1] - r[0], r[3] - r[2]);
  Z.few = across() > 4 || playing.size > 0 && !!Z.at && !!Z.few;
  if (playing.size && Z.at) r = [Math.min(r[0], Z.at[0]), Math.max(r[1], Z.at[1]), Math.min(r[2], Z.at[2]), Math.max(r[3], Z.at[3])];
  Z.at = r;
  const k = across(), small = Z.few && k > 1;
  Object.assign(Z, small ? { kx: k, ky: k, cx: ((r[0] + r[1]) / 2 + L) / (2 * L), cy: ((r[2] + r[3]) / 2 + L) / (2 * L), light: k } : { kx: 1, ky: 1, cx: 0.5, cy: 0.5, light: 0 });
}
/* Ctrl and the wheel, drag and double click on a plot canvas, plus the buttons under it. getZ gives the
   zoom state of whatever the canvas is showing now; the drawing code leaves the plot's
   area in cv._area as { l, t, w, h } in CSS pixels. */
/* Every plot saves as a picture, and as the numbers behind it: each draw leaves them on the
   canvas (a function, so they are only worked out when asked for) */
export function plotCsv(cv, name, cols, rows) { cv._csv = { name, cols, rows }; if (cv._saveRow) cv._saveRow.hidden = false; }
function csvText(D) {
  const cell = v => typeof v === 'number' ? (isFinite(v) ? String(+v.toPrecision(10)) : '') : /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  const rows = typeof D.rows === 'function' ? D.rows() : D.rows;
  return [D.cols.map(cell).join(','), ...rows.map(r => r.map(cell).join(','))].join('\n') + '\n';
}
function savePlot(cv, kind) {
  if (!accountGate('save plots')) return;
  const D = cv._csv, base = safeFileName(project.name) + ' - ' + safeFileName(D ? D.name : 'plot');
  if (!D) { toast('That plot has nothing to save yet.', true); return; }     // (nor a picture of an empty one)
  if (kind === 'csv') {
    downloadFile(base + '.csv', new Blob([csvText(D)], { type: 'text/csv' }));
    toast('Saved ' + base + '.csv');
    return;
  }
  // on the panel's own colour: the plot itself is drawn on nothing
  const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
  const g = c.getContext('2d'); g.fillStyle = getCss('--jek-panel') || '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(cv, 0, 0);
  c.toBlob(b => { if (!b) { toast('The plot could not be saved here.', true); return; } downloadFile(base + '.png', b); toast('Saved ' + base + '.png'); }, 'image/png');
}
function plotSaveBtns(cv, more) {
  const b = (t, k, title) => h('button', { class: 'rt-zb', type: 'button', title, onclick: () => savePlot(cv, k) }, t);
  // one Free account badge for them all, the reason in each one's title (more: another save beside them, a part's Data)
  return acctMark(h('span', { class: 'rt-save' }, b('PNG', 'png', 'Save this plot as a picture'), b('CSV', 'csv', 'Save the numbers behind this plot'), more || null), 'save plots');
}
/* ...of figures with no picture: CSV alone */
export function csvSaveRow(node, title) { const r = h('div', { class: 'rt-zoom rt-saverow', hidden: '' }, acctMark(h('span', { class: 'rt-save' }, h('button', { class: 'rt-zb', type: 'button', title, onclick: () => savePlot(node, 'csv') }, 'CSV')), 'save plots')); node._saveRow = r; return r; }
export function plotSaveRow(cv, hidden, more) { const r = h('div', { class: 'rt-zoom rt-saverow' }, plotSaveBtns(cv, more)); r.hidden = !!hidden; cv._saveRow = r; return r; }
export function zoomControls(cv, getZ, redraw, yFromBase, more, beside) {       // (beside: a button that goes next to Reset)
  // curves that rise from zero stretch up and down from their baseline, wherever the cursor is
  const yAt = p => yFromBase && yFromBase() ? 0 : p;
  // (an axis that starts at 0, a radius or a frequency, keeps its 0 where the view shows it: the light is there)
  const xAt = Z => { const F = Z.freeze && Z.freeze.x || cv._full && cv._full.x; return F && F[0] === 0 && Z.cx - 0.5 / Z.kx < 1e-9 ? 0 : 0.5; };
  const area = () => cv._area || { l: 0, t: 0, w: cv.clientWidth || 1, h: cv.clientHeight || 1 };
  const tip = 'Ctrl+scroll, or pinch, to zoom about the cursor (Shift: across only, Alt: up and down only), drag to pan, double-click to reset. Scroll alone moves the panel';
  // (the plot's own tip is short: the whole of it, over a map, hid the map. It is on the row of buttons)
  cv.style.cursor = 'crosshair'; cv.title = cv._reads ? 'Ctrl+scroll to zoom, drag to pan' : tip;
  cv.addEventListener('wheel', e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const Z = getZ(); if (!Z) return;
    e.preventDefault();
    const A = area(), r = cv.getBoundingClientRect();
    const px = clamp((e.clientX - r.left - A.l) / A.w, 0, 1), py = clamp(1 - (e.clientY - r.top - A.t) / A.h, 0, 1);
    // (a pinch comes in steps of a few pixels, a wheel's of a hundred; Shift can turn either on its side)
    const by = e.deltaY || e.deltaX, f = Math.exp(-by * (e.deltaMode === 1 ? 0.05 : Math.abs(by) < 40 ? 0.01 : 0.0025));
    if (!e.altKey) zoomAxis(Z, 'x', f, px);
    if (!e.shiftKey) zoomAxis(Z, 'y', f, yAt(py));
    redraw();
  }, { passive: false });
  let drag = null;
  cv.addEventListener('pointerdown', e => {
    const Z = getZ(); if (!Z || !zoomed(Z)) return;
    drag = { x: e.clientX, y: e.clientY, cx: Z.cx, cy: Z.cy };
    cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing';
  });
  cv.addEventListener('pointermove', e => {
    if (!drag) return;
    const Z = getZ(), A = area();
    Z.cx = drag.cx - (e.clientX - drag.x) / (A.w * Z.kx);
    Z.cy = drag.cy + (e.clientY - drag.y) / (A.h * Z.ky);
    Z.own = true;
    redraw();
  });
  const end = () => { drag = null; cv.style.cursor = 'crosshair'; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  const reset = Z => { Object.assign(Z, { kx: 1, ky: 1, cx: 0.5, cy: 0.5 }); delete Z.own; delete Z.at; };
  cv.addEventListener('dblclick', () => { const Z = getZ(); if (!Z) return; reset(Z); redraw(); });
  const btn = (text, title, fn) => h('button', { class: 'rt-zb', type: 'button', title, onclick: () => { const Z = getZ(); if (Z) { fn(Z); redraw(); } } }, text);
  return h('div', { class: 'rt-zoom', title: tip },
    h('span', null, 'Across'),
    btn('\u2212', 'Zoom out across', Z => zoomAxis(Z, 'x', 1 / 1.5, xAt(Z))),
    btn('+', 'Zoom in across', Z => zoomAxis(Z, 'x', 1.5, xAt(Z))),
    h('span', null, 'Up'),
    btn('\u2212', 'Zoom out up and down', Z => zoomAxis(Z, 'y', 1 / 1.5, yAt(0.5))),
    btn('+', 'Zoom in up and down', Z => zoomAxis(Z, 'y', 1.5, yAt(0.5))),
    btn('Reset', beside ? 'Show the plot as it opened' : 'Show the whole plot', reset), beside || null,
    plotSaveBtns(cv, more));
}

const MAGMA = [[0, 0, 0, 4], [0.13, 28, 16, 68], [0.25, 79, 18, 123], [0.38, 129, 37, 129], [0.5, 181, 54, 122],
  [0.63, 229, 80, 100], [0.75, 251, 135, 97], [0.88, 254, 194, 135], [1, 252, 253, 191]];
export function magma(v) {
  v = Math.min(1, Math.max(0, v));
  let i = 1; while (i < MAGMA.length - 1 && MAGMA[i][0] < v) i++;
  const [a, ...c0] = MAGMA[i - 1], [b, ...c1] = MAGMA[i], t = (v - a) / (b - a);
  return c0.map((c, k) => Math.round(c + (c1[k] - c) * t));
}
/* the same colours over a light table (the diffracted field in 3D, ui/view3d.js): the other way round, orange to deep purple,
   deeper as there is more, as magma's brightest is a cream that a pale table hides. Its ends stop short of magma's: the
   palest still shows, the deepest is not the black of a mount. */
export const magmaPaper = v => magma(0.82 - 0.66 * Math.min(1, Math.max(0, v)));
/* A particle's scattered field (engines/scatter-field.js) is drawn in a ramp of its own, cool where the beam's field is
   magma and the light's own colours are mostly warm, so the two can be told apart where they overlap (by any eye: they
   differ in blue and in lightness, not only red against green). On the dark bench navy to blue to cyan to near white,
   brighter as there is more; on paper, the other way, pale cyan to blue to navy, deeper as there is more. */
const SCAT_RAMP_DARK = [[0, 10, 22, 70], [0.35, 26, 88, 214], [0.7, 48, 196, 236], [1, 228, 250, 255]];
const SCAT_RAMP_PAPER = [[0, 150, 214, 238], [0.4, 38, 146, 222], [0.75, 22, 78, 190], [1, 10, 30, 110]];
export function scatRamp(v, paper) {
  const M = paper ? SCAT_RAMP_PAPER : SCAT_RAMP_DARK;
  v = Math.min(1, Math.max(0, v));
  let i = 1; while (i < M.length - 1 && M[i][0] < v) i++;
  const [a, ...c0] = M[i - 1], [b, ...c1] = M[i], t = (v - a) / (b - a);
  return c0.map((c, k) => Math.round(c + (c1[k] - c) * t));
}
/* While sweeps play, a screen's irradiance keeps the brightest scale it has shown, so light
   that dims across the whole spot (a Michelson's port going dark) dims on the plot rather
   than being scaled back up to fill it, and its curves the widest axis; once they stop, each plot scales to itself again.
   The same through a drive's cycle in Live and Slow motion, paused too, by the brightest of the moments shown since the bench
   was last changed: there the figures are light, not light for each mW of the laser, whose own power a drive may move (mW).
   late: what is drawn is of the bench or moment before, and sets no scale.
   A plot asked for each step's own scale (its view's ownScale: a light too dim to see beside the sweep's brightest) has it */
export function holdScale(el, which, v, mW = 1, late = false) {
  const st = vs(el), key = playing.size ? 'sweep' : cycleShown(), k = !playing.size && mW > 0 && (which === 'map' || which === 'psf') ? mW : 1;
  if (!key) { st.hold = null; return v; }
  if (!st.hold || st.hold.key !== key) st.hold = { key };
  if (late && !playing.size) return st.ownScale || !st.hold[which] ? v : st.hold[which] / k;
  st.hold[which] = Math.max(st.hold[which] || 0, v * k);
  return st.ownScale && (which === 'map' || which === 'psf') ? v : st.hold[which] / k;
}
/* whether the irradiance is drawn against the whole sweep's peak, as it is while sweeps play unless each step's own is asked for */
const sweepTop = el => (vs(el).ownScale ? '' : playing.size > 0 ? 'the sweep\u2019s peak' : cycleShown() ? 'the cycle\u2019s peak' : '');
/* (more: another save beside its plot's PNG and CSV, the screen's Data) */
export function diffractionSection(el, more) {
  // (its views chosen as a readout tab's views are: a row of tabs, the one shown marked)
  const tabs = h('div', { class: 'rt-views' });
  const cv = h('canvas', { class: 'rt-diffcv', style: 'width:100%;display:block' });
  const scaleRow = propTable(el, [{ name: 'Map scale', choose: [['lin', 'Linear'], ['log', 'Logarithmic, 30 dB'], ['log60', 'Logarithmic, 60 dB']], get: () => el.mapScale, set: v => { el.mapScale = v; }, opts: { rebuild: false } },
    allSweeps().length || ELEC.driveAll().length ? { name: allSweeps().length ? 'Its top in a sweep' : 'Its top in a cycle', choose: [['sweep', allSweeps().length ? 'The sweep\u2019s peak' : 'The cycle\u2019s peak'], ['own', 'Each step\u2019s own']], get: () => (vs(el).ownScale ? 'own' : 'sweep'), set: v => { vs(el).ownScale = v === 'own'; }, opts: { rebuild: false },
      title: 'What the map and the profiles are drawn against while a sweep or a drive plays: the brightest the whole sweep or cycle has shown, so light that dims is seen to dim, or each step\u2019s own brightest point, so a dim step\u2019s shape is seen' } : null]);
  const box = h('div', { class: 'rt-readout rt-difffigs' });
  const views = [['map', 'Irradiance'], ['phase', 'Phase'], ['pol', 'Polarisation'], ['psf', 'Profiles'], ['mtf', 'MTF'], ['ee', 'Enclosed energy']];
  // (the two long names shown short, so the six fit a row: each keeps its words for a screen reader and in its tooltip)
  const SHORT = { Polarisation: 'Polar.', 'Enclosed energy': 'Energy' };
  for (const [key, text] of views) tabs.append(h('button', { class: 'rt-link rt-view', type: 'button', title: SHORT[text] ? text : undefined, 'data-short': SHORT[text], onclick: () => { vs(el).diffView = key; refresh(); } }, text));
  const keyBox = h('div', { class: 'rt-diffkey' }), curveKey = h('p', { class: 'note', 'data-curves': '' });
  const face = h('button', { class: 'rt-zb', type: 'button', title: 'Show all of the face, the light where it lands on it', onclick: () => { wholeFace(getZ()); redraw(); } }, 'Whole face');
  const refresh = () => {
    const pv = vs(el).diffView === 'phase' || vs(el).diffView === 'pol';
    const keyed = pv || vs(el).diffView === 'map';
    keyBox.style.display = keyed ? '' : 'none';
    face.hidden = !['map', 'phase', 'pol'].includes(vs(el).diffView);
    const { D, busy } = diffractionLater(el);
    views.forEach(([key], i) => {
      tabs.children[i].style.fontWeight = vs(el).diffView === key ? '700' : '600';
      tabs.children[i].style.textDecoration = vs(el).diffView === key ? 'underline' : 'none';
      tabs.children[i].classList.toggle('on', vs(el).diffView === key);
    });
    scaleRow.style.display = vs(el).diffView === 'map' ? '' : 'none';
    const says = D ? curveWords(D, vs(el).diffView) : '';
    curveKey.textContent = says; curveKey.hidden = !says;
    // (while a sweep or a drive plays, each field shows as it arrives: every step is a new bench, and dimmed at each the map
    // seemed to go dark and bright by itself)
    const late = busy && !playing.size && !ELEC.drivesMoving();
    cv.style.opacity = box.style.opacity = late ? '0.5' : '';
    // (nothing to draw: why, where the plot would be, and no plot or buttons for it. Its field on the way: the plot keeps its place)
    const none = !D && !busy;
    why.hidden = !none; frame.hidden = zoom.hidden = reads.hidden = none;
    if (!D) {
      keyBox.style.display = 'none';
      if (none) scaleRow.style.display = 'none';
      drawDiff(cv, null, el);
      why.textContent = !none ? '' : lightMode() !== 'field' ? 'The diffracted field is worked out in the Diffracted field light model (Settings \u203a Diffracted field). In this model the readout reads the ' + (lightMode() === 'gauss' ? 'Gaussian beams.' : 'rays.') :
        'No beam reaches the front of this screen. The field comes from Gaussian sources and from ray fans with a width or a divergence: a single ray has no aperture to diffract.';
      box.replaceChildren(...(busy ? [h('p', { class: 'note' }, 'Computing the field\u2026')] : []));
      return;
    }
    drawDiff(cv, D, el, busy);
    const two = !D.symmetric;
    const rows2 = [];
    if (keyed) keyBox.replaceChildren(...diffKey(vs(el).diffView, el, D));
    if (vs(el).diffView === 'phase') {
      rows2.push(['Phase of', D.launches > 1 ? 'the strongest beam\u2019s laser' : 'the light'], ['Along', 'its polarisation at its brightest point']);
    }
    if (D.NA) rows2.push(['Numerical aperture', (+D.NA.toPrecision(4)) + ' (f/' + (+(1 / (2 * D.NA)).toPrecision(3)) + ')']);
    // (a sweep's steps are rendered without it: worked out once the sweep is paused, engines/pd-cavity.js strehlLater)
    rows2.push(['Strehl ratio', D.strehlLeft ? (playing.size ? 'when paused' : 'working it out\u2026') : D.strehl === null ? 'n/a' : String(+D.strehl.toPrecision(4))]);
    rows2.push(['Peak irradiance', (+D.peak.toPrecision(4)) + ' /mm\u00b2 per unit power' + (D.lasers > 1 && D.laser ? ' of ' + D.laser.name : '')]);
    rows2.push(['Power arriving', lightShare(el, 100 * D.power)]);
    if (D.interference !== null) rows2.push(['Interference', (+(100 * D.interference).toPrecision(4)) + '% of the incoherent sum']);
    if (D.visibility !== null) rows2.push(['Fringe visibility', String(+D.visibility.toPrecision(3))]);
    if (D.vector) {
      rows2.push(['Vector focus at NA', String(+D.vector.NA.toPrecision(3)) + (D.vector.route.includes('traced') ? ', pupil traced' : ', pupil from the field')]);
      rows2.push(['Energy along the axis', (100 * D.vector.axialShare).toPrecision(3) + '%']);
    }
    if (D.stokes) {
      const f = v => (v >= 0 ? '+' : '\u2212') + Math.abs(v).toFixed(3);
      rows2.push(['Degree of polarisation', String(D.dop < 1e-8 ? 0 : +D.dop.toPrecision(4))]);
      rows2.push(['Stokes S1, S2, S3 / S0', f(D.stokes[1]) + ', ' + f(D.stokes[2]) + ', ' + f(D.stokes[3])]);
    }
    // (behind an edge the mean square radius has no limit: the rings' tail adds as much as the grid holds of it)
    const wName = D.wEdge ? 'Radius at 1/e\u00b2 of the peak' : 'Beam radius w';
    rows2.push(two ? [wName + ' (in, out of plane)', fmtLen(D.wx) + ', ' + fmtLen(D.wy)] : [wName, fmtLen(D.wx)]);
    if (D.airy) rows2.push(['Airy radius', fmtLen(D.airy)]);
    rows2.push(two ? ['Width at half maximum', fmtLen(D.fwhmX) + ', ' + fmtLen(D.fwhmY)] : ['Width at half maximum', D.fwhm ? fmtLen(D.fwhm) : 'n/a']);
    rows2.push(['Radius holding 80%', fmtLen(D.ee80)]);
    const f = el.mtfFreq, some = (v, n, none) => (v === null || v === undefined ? none : String(+v.toPrecision(n))), both = (a, b, n, none) => (two ? some(a, n, none) + ', ' + some(b, n, none) : some(a, n, none));
    rows2.push(['MTF at ' + (+f.toPrecision(4)) + ' lp/mm', both(D.mtfAt(f), two ? D.mtfAtY(f) : null, 3, 'beyond the curve')]);
    rows2.push(['MTF drops to 0.5 at', D.mtf50 === null && (!two || D.mtf50Y === null) ? 'beyond the curve' : both(D.mtf50, D.mtf50Y, 4, 'beyond the curve') + ' lp/mm']);
    if (D.cutoff || D.cutoffY) rows2.push(['Cut-off frequency', (D.cutoff === D.cutoffY || !two ? some(D.cutoff, 4, 'none') : both(D.cutoff, D.cutoffY, 4, 'none')) + ' lp/mm']);
    const notes = [];
    if (D.dark) notes.push('The beams that reach this screen cancel all over it, so it is dark and their light leaves by another way. The numerical aperture, Strehl ratio, widths and MTF are the strongest beam\u2019s, as it would be alone.');
    if (D.vector) notes.push('The focus is steep, so these figures come from the vector field there: the Rayleigh\u2013Sommerfeld integral from the light leaving the last surface, taken ray by ray through that surface (or from the field after a flat one), with the part of the field along the axis included. The paraxial step\u2019s quadratic is not the sphere the light converges on beyond NA 0.3 or so. The Strehl ratio is against the same pupil with its wavefront made perfect.');
    notes.push(two ? 'A 2D field, carrying its polarisation at every point: pairs of figures are in the bench plane, then out of it, and the MTF is from the line spread in each direction. S1 is the bench-plane polarisation against the out-of-plane, S2 the same at 45\u00b0, S3 the circular part, positive right-handed.'
      : 'A round field, so these are the full two-dimensional figures. Its polarisation is the same across the beam; choose \u201cAlways 2D\u201d on the source to follow polarisation point by point.');
    if (D.fan) notes.push('The source is a ray fan, taken as a uniform pupil.');
    if (D.lasers > 1 && D.laser) notes.push('Light from ' + D.lasers + ' lasers arrives here, each weighed by its power: the map and figures are per unit power of ' + D.laser.name + ' (' + (+D.laser.mW.toPrecision(4)) + ' mW), the strongest here, the others in proportion to theirs.');
    if (D.unpol) notes.push(D.unpol + ' is unpolarised: its light arrives as two halves, s and p, of half its power each, which do not interfere. The map, the peak irradiance and the power arriving count both; the profiles, widths, Strehl ratio and MTF are read from one of them.');
    if (D.moments > 1) notes.push('Drives move the light here: it is followed at ' + D.moments + ' moments through their cycle, and the map, the peak irradiance and the power arriving are their mean, added as powers. The profiles, widths, Strehl ratio and MTF are for the strongest.');
    if (D.unpol && D.arrivals > 2) notes.push('More than one beam arrives here. The map, the peak irradiance and the power arriving count them all; the profiles, widths, Strehl ratio and MTF are for the strongest.');
    if (!D.unpol && D.arrivals > 1) notes.push(D.arrivals + ' beams arrive here. ' + (D.coherent
      ? 'Those from the same launch add as fields, with their phases, so the map shows their interference' + (D.launches > 1 ? '; separate launches (another source, wavelength or an unpolarised beam\u2019s other half) add as intensities' : '') + '. The peak irradiance counts them all; the profiles, Strehl ratio and MTF are for the strongest beam alone.'
      : 'They come from separate launches, so the map adds their intensities. The peak irradiance and the power arriving count them all; the profiles, widths, Strehl ratio and MTF are for the strongest.'));
    if (D.fine) notes.push('Some fringes here are finer than three map pixels. Each pixel is the mean over its own area, so they fade to an even brightness on the map; the fringe visibility and the peak irradiance are still the fringes\u2019 own.');
    if (D.tilt > 1) notes.push('The screen is tilted ' + (+D.tilt.toPrecision(3)) + '\u00b0 to the beam: the map is the beam\u2019s cross-section projected onto it, without the extra spread along the tilt.');
    if (el.type === 'mirror') notes.push('The field is the light arriving, on the plane where it meets the mirror: before it reflects, and without the mirror\u2019s curvature.');
    else if (D.curved) notes.push('The screen\u2019s curvature is not included in the field.');
    if (D.cut) notes.push('This field leaves out ' + leftOutWords(D.cut) + ', the weakest that comes here, by more beam segments than a source\u2019s field follows.');
    if (D.coarse.length) notes.push(D.coarse.map(id => (getEl(id) || {}).name).join(', ') + ' has detail finer than three grid samples, so its diffraction here is only roughly right: ' + finerHint(gaussSrcs(), 'raise the source\u2019s grid points') + '.');
    if (D.full && D.full.length) notes.push('After ' + D.full.map(id => (getEl(id) || {}).name).join(', ') + ' the light fills its grid, and what goes past its edge is missing from the field here: ' + finerHint(gaussSrcs(), 'raise the source\u2019s grid points') + '.');
    // (beside the figures it is about, not under them)
    const steep = D.steep.length ? D.steep.map(id => (getEl(id) || {}).name).join(', ') + ': the wavefront after it turns faster than the grid can follow, so ' + (D.engine === 'round' ? 'these figures leave its aberration out and the spot reads smaller and brighter than it is. '
        : 'the light from its steepest part lands in the wrong place and these figures are only roughly right. ')
      + steepHint(D.engine === 'round', gaussSrcs(), 'Raise the source\u2019s grid points') + '.' : '';
    if (vs(el).diffView === 'phase') notes.unshift('The phase of the field across the screen, \u2212\u03c0 to \u03c0 as hue, brightness by its amplitude: taken along the polarisation of its brightest point, whose phase is zero. A beam meeting the screen at an angle shows tilt fringes; a diverging or converging one, rings of its curvature; a vortex, its turns of phase round a dark core.' + (D.launches > 1 ? ' Only the strongest laser\u2019s light has a phase here; the others add to the irradiance alone.' : ''));
    if (vs(el).diffView === 'pol') notes.unshift('The polarisation at each point: the colour is how circular it is (S3/S0: red right-handed, blue left-handed, white linear), its brightness the irradiance, and each ellipse the shape the field traces there, its long axis the direction of the polarisation (across the map is in the bench plane, p; up it, out of the plane, s). Separate lasers add as Stokes parameters, so where they overlap the light is partly polarised and the ellipses shrink by its degree of polarisation. Light less than 5% polarised has none, and is white as well.');
    if (late) notes.push('Updating\u2026');
    box.replaceChildren(...(steep ? [h('p', { class: 'note' }, steep)] : []), h('dl', null, ...rows2.flatMap(([a, b2]) => [h('dt', null, a), h('dd', null, b2)])),
      ...notes.map(t => h('p', { class: 'note' }, t)));
  };
  const getZ = () => plotZoom(el, vs(el).diffView), redraw = () => { const { D, busy } = diffractionLater(el); drawDiff(cv, D, el, busy); };
  const why = h('p', { class: 'rt-plotnone', hidden: true }), frame = plotFrame(cv, () => 'diff-' + vs(el).diffView, getZ, redraw);
  // (no zoom while nothing is drawn: the plot would come up later zoomed to where the wheel had been)
  const reads = plotReading(cv), zoom = zoomControls(cv, () => (cv._full ? getZ() : null), redraw, () => !['map', 'phase', 'pol'].includes(vs(el).diffView), more, face);
  panel.append(tabs, scaleRow, why, frame, reads, keyBox, curveKey, zoom, box);
  bindSync(cv, refresh);
}

/* light less polarised than this is drawn and named as unpolarised */
const UNPOL = 0.05;
/* the line under the curves (Profiles, MTF, Enclosed energy): which line is which way and, with more than one light
   arriving, whose curves they are and where their 0 is */
function curveWords(D, view) {
  if (view === 'pol') return D.dop !== null && D.dop < UNPOL ? 'This light is unpolarised, so no ellipses are drawn on it: white is no polarisation here.' : '';
  if (view === 'map' || view === 'phase') return '';
  const out = [], bands = (D.map.bands || []).length;
  if (!D.symmetric && view !== 'ee') out.push('Solid: in the bench plane. Dashed: out of it.');
  if (D.laser && (D.lasers > 1 || bands > 1 || D.moments > 1 || D.arrivals > (D.unpol ? 2 : 1))) {
    out.push('The strongest spot here alone: ' + D.laser.name + (D.nm > 0 ? ', ' + fmtWl(+D.nm.toFixed(2)) : '') + (view === 'mtf' ? '.' : '; 0 is ' + (D.symmetric || view === 'ee' ? 'its middle.' : 'its brightest point.')));
  }
  return out.join(' ');
}
/* phase as hue round the circle, amplitude as brightness */
function phaseRgb(ph, a) {
  const h = (ph / (2 * Math.PI) + 1) % 1, f = k => { const t = (k + h * 6) % 6; return Math.max(0, Math.min(1, Math.min(t, 4 - t))); };
  const v = Math.max(0, Math.min(1, a));
  return [f(5), f(3), f(1)].map(x => Math.round(255 * v * (0.15 + 0.85 * x)));
}
/* how circular the light is (S3/S0: -1 blue, left-handed; 0 white, linear or unpolarised; +1 red, right-handed), by its brightness */
function polRgb(c, a) {
  c = Math.max(-1, Math.min(1, c || 0)); const v = Math.max(0, Math.min(1, a));
  const rgb = c >= 0 ? [235, 235 - 175 * c, 235 - 195 * c] : [235 + 190 * c, 235 + 120 * c, 235];
  return rgb.map(x => Math.round(x * v));
}
/* the key under the phase and polarisation maps */
/* (a map's: its colours against the brightest point, in dB on a logarithmic scale) */
function diffKey(view, el, D) {
  const bar = document.createElement('canvas'); bar.width = 240; bar.height = 1;
  const g = bar.getContext('2d'), im = g.createImageData(240, 1);
  for (let i = 0; i < 240; i++) { const t = i / 239, q = view === 'map' ? magma(t) : view === 'phase' ? phaseRgb(-Math.PI + 2 * Math.PI * t, 1) : polRgb(2 * t - 1, 1); im.data.set([q[0], q[1], q[2], 255], i * 4); }
  g.putImageData(im, 0, 0);
  // (while sweeps or drives play the map's scale is the whole sweep's or cycle's, unless each step's own is asked for: holdScale)
  const dB = 10 * fieldDec(el.mapScale), top = sweepTop(el) || (playing.size || cycleShown() ? 'this step\u2019s peak' : 'the peak');
  const ticks = view === 'map' ? (dB ? [[0, '\u2212' + dB + ' dB and below'], [0.5, '\u2212' + dB / 2 + ' dB'], [1, '0 dB, ' + top]] : [[0, '0'], [0.5, 'half'], [1, top]]) : view === 'phase' ? [[0, '\u2212\u03c0'], [0.5, '0'], [1, '+\u03c0']] : [[0, 'left circular'], [0.5, D && D.dop !== null && D.dop < UNPOL ? 'unpolarised' : 'not circular'], [1, 'right circular']];
  return [bar, h('div', { class: 'tk' }, ...ticks.map(([f, t]) => h('span', { style: 'left:' + (100 * f) + '%' }, t)))];
}
/* A map's picture, a pixel a sample, kept with the map for as long as it is asked for in the same way (view, peak, decades):
   the panel is drawn again with every move of a part dragged, its map the one it had until the field's next is in, and
   colouring it again each time was most of a frame (SP-223). B: samples a side to a pixel of the picture, each its samples'
   mean, where the map has more of them than the panel has pixels: fringes finer than the panel's pixels come out even, not as
   coarser ones that are not there. (The phase is the middle sample's.) */
const mapKept = new WeakMap();
const mapOwn = P => { let k = mapKept.get(P); if (!k) mapKept.set(P, k = {}); return k; };
function mapTops(P) {
  const k = mapOwn(P);
  if (k.v !== P.v || k.i !== P.inc) { let peak = 0, inc = 0; for (let i = 0; i < P.v.length; i++) { peak = Math.max(peak, P.v[i]); inc = Math.max(inc, P.inc[i]); } Object.assign(k, { v: P.v, i: P.inc, peak, inc }); }
  return k;
}
function mapPicture(P, view, pk, dec, B = 1) {
  const k = mapOwn(P), N = P.n, M = Math.ceil(N / B), as = [view, pk, dec, B].join('|'), from = view === 'phase' ? P.ph : view === 'pol' ? P.s3 : P.v;
  if (k.img && k.as === as && k.from === from && k.of === P.v) return k.img;
  const mean = (A, i, j) => {
    if (B === 1) return A[j * N + i];
    let s = 0, n = 0;
    for (let y = j * B; y < Math.min(N, j * B + B); y++) for (let x = i * B; x < Math.min(N, i * B + B); x++) { s += A[y * N + x]; n++; }
    return s / n;
  };
  const off = document.createElement('canvas'); off.width = M; off.height = M;
  const c = off.getContext('2d'), img = c.createImageData(M, M);
  let pa = 0; if (view === 'phase' && P.pa) for (let i = 0; i < P.pa.length; i++) pa = Math.max(pa, P.pa[i]);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const q = Math.min(N - 1, j * B + (B >> 1)) * N + Math.min(N - 1, i * B + (B >> 1)), o = ((M - 1 - j) * M + i) * 4;
    let rgb;
    if (view === 'phase' && P.ph) rgb = phaseRgb(P.ph[q], Math.sqrt(P.pa[q] / (pa || 1)));
    else if (view === 'pol' && P.s3) { const v = mean(P.v, i, j); rgb = polRgb(mean(P.s3, i, j) / (v || 1), Math.sqrt(v / (pk || 1))); }
    else {
      let v = mean(P.v, i, j) / (pk || 1);
      if (dec) v = Math.max(0, 1 + Math.log10(Math.max(v, 1e-12)) / dec);
      rgb = magma(v);
    }
    img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  Object.assign(k, { img: off, as, from, of: P.v });
  return off;
}
export function drawDiff(cv, D, el, late) {
  const mW = D && D.laser ? D.laser.mW : 1;
  const dpr = cv._dpr || window.devicePixelRatio || 1, view = vs(el).diffView, Z = plotZoom(el, view);
  const w = cv.clientWidth || 280, square = ['map', 'phase', 'pol'].includes(view);
  const c = cv.getContext('2d');
  cv._full = null; cv._csv = null; cv._at = null;
  updateSyncButtons();
  const size = hgt => {
    cv.style.height = hgt + 'px';
    cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, hgt);
  };
  if (!D) { size(square ? Math.round(w) : 150); return; }
  if (square) {
    // the screen's own face: along it (in the bench plane) across, out of the plane up, both from its
    // centre, as wide as the screen is; the map of the light lies on it where the light lands, the rest
    // of the face dark. A small spot is framed (frameLight)
    const L = Math.max(el.length / 2, 1e-6), u0 = D.map.u0, u1 = D.map.u1, v0 = D.map.v0, v1 = D.map.v1;
    frameLight(Z, L, D.map);
    const [xa, xb] = zoomRange(Z, 'x', -L, L), [ya, yb] = zoomRange(Z, 'y', -L, L);
    const sx = { kind: 'len', title: 'along the screen' }, sy = { kind: 'len', title: 'out of the plane' };
    // its margin measured at about its own height, where the axis has as many labels as it will be drawn with
    const A1 = plotArea(c, w, 100, [ya, yb], sy), A0 = plotArea(c, w, Math.max(40, w - A1.l - 6) + A1.t + AXIS_FOOT, [ya, yb], sy);
    const side = Math.max(40, w - A0.l - 6), hgt = side + A0.t + AXIS_FOOT;
    size(hgt);
    const A = { l: A0.l, t: A0.t, w: side, h: side };
    cv._area = A; cv._full = { x: [-L, L], y: [-L, L] };
    const M = D.map.n;
    if (!(M >= 1 && Number.isFinite(M) && D.map.v && D.map.v.length >= M * M)) return;   // no map to draw (none is better than a page error)
    // the numbers of the map shown: its irradiance, its phase (with the irradiance along the polarisation it is taken on,
    // to weigh it by), or its Stokes parameters in the irradiance's units
    const P = D.map, [what, cols, of] = view === 'phase' && P.ph ? ['phase map', ['phase_rad', 'irradiance_along_its_polarisation'], [P.ph, P.pa]]
      : view === 'pol' && P.s3 ? ['polarisation map', ['irradiance', 'S1', 'S2', 'S3'], [P.v, P.s1, P.s2, P.s3]]
      : ['irradiance map', ['irradiance', 'incoherent'], [P.v, P.inc]];
    plotCsv(cv, el.name + ' ' + what, ['along_mm', 'out_of_plane_mm', ...cols], () => {
      const r = [];
      for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) r.push([u0 + (i + 0.5) * (u1 - u0) / M, v0 + (j + 0.5) * (v1 - v0) / M, ...of.map(a => a[j * M + i])]);
      return r;
    });
    // scaled to its own peak, but never above what the beams would give without interfering,
    // so a dark port shows dark rather than its rounding error blown up
    const { peak, inc } = mapTops(P);
    let pk = holdScale(el, 'map', Math.max(peak, 0.02 * inc), mW, late);
    if (Z.freeze && Z.freeze.pk) pk = Z.freeze.pk;
    cv._full.pk = pk;
    // the face in the window, and the map's rectangle on it, cut to the window; past the map's edges is
    // outside the field computed, drawn as its darkest colour with the map's edge dashed where it shows
    const ux = u => A.l + (u - xa) / (xb - xa) * side, vy = v => A.t + (yb - v) / (yb - ya) * side;
    const U0 = Math.max(0, (xa - u0) / (u1 - u0)), U1 = Math.min(1, (xb - u0) / (u1 - u0)), V0 = Math.max(0, (ya - v0) / (v1 - v0)), V1 = Math.min(1, (yb - v0) / (v1 - v0));
    c.fillStyle = 'rgb(' + magma(0).join(',') + ')';
    c.fillRect(A.l, A.t, side, side);
    const px = side * (u1 - u0) / ((xb - xa) * M);                // screen pixels per map sample
    c.imageSmoothingEnabled = px < 3;                              // show the samples once they are big
    const B = Math.max(1, Math.floor(1 / (px * dpr))), off = mapPicture(P, view, pk, fieldDec(el.mapScale), B), Mp = M / B;   // (picture pixels across the map)
    const mu = f => u0 + f * (u1 - u0), mv = f => v0 + f * (v1 - v0);
    if (U1 > U0 && V1 > V0) c.drawImage(off, U0 * Mp, off.height - V1 * Mp, (U1 - U0) * Mp, (V1 - V0) * Mp, ux(mu(U0)), vy(mv(V1)), ux(mu(U1)) - ux(mu(U0)), vy(mv(V0)) - vy(mv(V1)));
    if (U1 > U0 && V1 > V0 && (u0 > xa || u1 < xb || v0 > ya || v1 < yb)) {
      c.strokeStyle = 'rgba(255,255,255,0.35)'; c.setLineDash([3, 3]);
      c.strokeRect(ux(mu(U0)) + 0.5, vy(mv(V1)) + 0.5, ux(mu(U1)) - ux(mu(U0)) - 1, vy(mv(V0)) - vy(mv(V1)) - 1); c.setLineDash([]);
    }
    if (view === 'pol' && D.map.s1) {
      // an ellipse every few pixels where there is light: the shape the field traces there
      const P = D.map, step = Math.max(1, Math.round(M * Math.min(1, U1 - U0) / 14)), cell = px * step;
      c.save(); c.beginPath(); c.rect(A.l, A.t, side, side); c.clip();
      c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 1.1;
      for (let j = Math.floor(step / 2); j < M; j += step) for (let i = Math.floor(step / 2); i < M; i += step) {
        const q = j * M + i, S0 = P.v[q];
        if (!(S0 > 0.04 * pk)) continue;
        const S1 = P.s1[q], S2 = P.s2[q], S3 = P.s3[q], Sp = Math.hypot(S1, S2, S3), dop = Math.min(1, Sp / S0);
        if (dop < UNPOL) continue;                     // (what is left of an unpolarised beam's halves is no ellipse: it drew dots)
        const psi = 0.5 * Math.atan2(S2, S1), chi = 0.5 * Math.asin(clamp(S3 / (Sp || 1), -1, 1));
        const a = 0.42 * cell * dop * Math.sqrt(Math.min(1, S0 / pk) * 0.6 + 0.4), x = ux(mu((i + 0.5) / M)), y = vy(mv((j + 0.5) / M));
        c.beginPath(); c.ellipse(x, y, Math.max(0.6, a * Math.cos(chi)), Math.max(0.6, a * Math.abs(Math.sin(chi))), -psi, 0, 2 * Math.PI); c.stroke();
      }
      c.restore();
    }
    // (said on the map itself, not only in the notes at the foot of the panel: the even light seen has fringes in it)
    if (D.fine) {
      const say = ['Fringes too fine for this map:', 'each pixel shows their mean'], px = 11, lh = 14;
      c.save(); c.font = '600 ' + px + 'px ' + getCss('--jek-sans'); c.textAlign = 'left'; c.textBaseline = 'middle';
      const tw = Math.min(side, Math.max(...say.map(t => c.measureText(t).width)) + 12);
      c.fillStyle = 'rgba(0,0,0,0.72)'; c.fillRect(A.l, A.t, tw, 2 * lh + 6);
      c.fillStyle = '#ffd9a8'; say.forEach((t, i) => c.fillText(t, A.l + 6, A.t + 3 + lh * (i + 0.5), side - 12)); c.restore();
    }
    drawAxes(c, A, [xa, xb], [ya, yb], sx, sy, { noGrid: true });
    cv._at = (x, y) => {
      const u = xa + (x - A.l) / side * (xb - xa), v = yb - (y - A.t) / side * (yb - ya);
      if (x < A.l || x > A.l + side || y < A.t || y > A.t + side) return '';
      const at = fmtLen(u) + ' along, ' + fmtLen(v) + ' up: ', i = Math.floor((u - u0) / (u1 - u0) * M), j = Math.floor((v - v0) / (v1 - v0) * M);
      if (i < 0 || j < 0 || i >= M || j >= M) return at + 'outside the light';
      const q = j * M + i, share = pctTxt(peak > 0 ? 100 * P.v[q] / peak : 0) + ' of its peak';
      if (view === 'phase' && P.ph) return at + 'phase ' + (+(P.ph[q] / Math.PI).toFixed(2) || 0) + '\u03c0';
      if (view === 'pol' && P.s3) {
        const S0 = P.v[q], dop = S0 > 0 ? Math.min(1, Math.hypot(P.s1[q], P.s2[q], P.s3[q]) / S0) : 0;
        return at + (!(S0 > 0) ? 'dark' : dop < UNPOL ? 'unpolarised' : pctTxt(100 * dop) + ' polarised, S3/S0 ' + (+(P.s3[q] / S0).toFixed(2) || 0));
      }
      return at + share;
    };
    if (cv._reads) cv._reads();
    updateSyncButtons();
    return;
  }
  const series = [];
  let xs0, xs1, sx = { kind: 'len' }, top = 1, marker = null, yName = 'of the peak';
  if (view === 'mtf') {
    series.push({ x: D.freq, y: D.mtf, name: D.symmetric ? 'MTF' : 'MTF in the plane' });
    if (!D.symmetric) series.push({ x: D.freq, y: D.mtfY, dash: true, name: 'MTF out of the plane' });
    if (D.NA && D.cutoff) {                    // (the limit of an evenly lit round pupil: a Gaussian's, cut or not, is its own)
      const ana = D.freq.map(v => { const x = v / D.cutoff; return x >= 1 ? 0 : (2 / Math.PI) * (Math.acos(x) - x * Math.sqrt(1 - x * x)); });
      series.push({ x: D.freq, y: ana, faint: true, name: 'diffraction limit' });
    }
    xs0 = 0; xs1 = D.freq[D.freq.length - 1]; sx = { kind: 'plain', title: 'lp/mm' }; yName = 'MTF';
  } else if (view === 'ee') {
    series.push({ x: D.rho, y: D.ee, name: 'enclosed energy' });
    xs0 = 0; xs1 = D.rho[D.rho.length - 1]; marker = D.airy; yName = 'of the light'; sx.title = 'radius';
  } else if (D.symmetric) {
    series.push({ x: D.rho, y: D.psf, name: 'irradiance' });
    xs0 = 0; xs1 = D.rho[D.rho.length - 1]; top = Math.max(...D.psf); marker = D.airy; sx.title = 'radius';
  } else {
    series.push({ x: D.cutX.x, y: D.cutX.I, name: 'in the plane' }, { x: D.cutY.x, y: D.cutY.I, dash: true, name: 'out of the plane' });
    xs1 = D.rho[D.rho.length - 1]; xs0 = -xs1; top = Math.max(...D.cutX.I, ...D.cutY.I);
  }
  if (view !== 'mtf' && view !== 'ee') { top = holdScale(el, 'psf', top, mW, late); if (sweepTop(el)) yName = 'of ' + sweepTop(el); }
  // (and as far along: each step's curves end where its own grid does, and the axis jumped with it)
  { const r = holdScale(el, view === 'mtf' ? 'freq' : 'reach', xs1, 1, late); if (xs0 < 0) xs0 = -r; xs1 = r; }
  if (Z.freeze && Z.freeze.top) top = Z.freeze.top;
  plotCsv(cv, el.name + ' ' + ({ mtf: 'MTF', ee: 'enclosed energy' }[view] || 'profile'),
    ['series', view === 'mtf' ? 'lp_per_mm' : 'position_mm', view === 'mtf' ? 'MTF' : view === 'ee' ? 'share_of_the_light' : 'irradiance'],
    () => series.flatMap(S => Array.from(S.x, (x, i) => [S.name, x, S.y[i]])));
  // up is always a share of the full scale, so plots of different screens compare by shape
  const [xa, xb] = zoomRange(Z, 'x', xs0, xs1), [fa, fb] = zoomRange(Z, 'y', 0, 1);
  const sy = { kind: 'plain', title: yName };
  for (const S of series) S.colour = S.faint ? inkA(0.45) : getCss(S.dash ? '--jek-orange' : '--jek-cyan');
  const K = keyRows(c, w, series), hgt = 150 + K.h;
  size(hgt);
  const A = plotArea(c, w, hgt, [fa, fb], sy, { top: K.top });
  cv._area = A; cv._full = { x: [xs0, xs1], y: [0, 1], top };
  const X = v => A.l + (v - xa) / ((xb - xa) || 1) * A.w;
  const Y = v => A.t + A.h - (v / (top || 1) - fa) / ((fb - fa) || 1) * A.h;
  c.save();
  c.beginPath(); c.rect(A.l, A.t - 2, A.w + 2, A.h + 4); c.clip();
  if (marker) {
    c.strokeStyle = inkA(0.3); c.setLineDash([3, 3]); c.beginPath();
    c.moveTo(X(marker), A.t); c.lineTo(X(marker), A.t + A.h); c.stroke(); c.setLineDash([]);
  }
  for (const S of series) {
    c.strokeStyle = S.colour;
    c.lineWidth = S.faint ? 1 : 1.5;
    c.setLineDash(S.dash ? [4, 3] : S.faint ? [1, 3] : []);
    c.beginPath();
    for (let i = 0; i < S.x.length; i++) { const px = X(S.x[i]), py = Y(S.y[i]); i ? c.lineTo(px, py) : c.moveTo(px, py); }
    c.stroke();
  }
  c.restore();
  drawCurveKey(c, K);
  // (the upright line is named beside it)
  c.font = axisFont(); c.textBaseline = 'middle'; c.fillStyle = getCss('--jek-ink-soft');
  c.setLineDash([]);
  if (marker > 0 && marker > xa && marker < xb) {      // (a slit has no Airy radius)
    const t = 'Airy radius ' + fmtLen(marker), x = X(marker), left = x + 5 + c.measureText(t).width > A.l + A.w;
    c.textAlign = left ? 'right' : 'left'; c.fillText(t, x + (left ? -5 : 5), view === 'ee' ? A.t + A.h - 8 : A.t + 7);
    cv._mark = t;
  }
  drawAxes(c, A, [xa, xb], [fa, fb], sx, sy, { titleAt: K.titleAt });
  cv._at = (x, y) => {
    const v = xa + (x - A.l) / A.w * (xb - xa);
    if (x < A.l || x > A.l + A.w || y < A.t || y > A.t + A.h) return '';
    const got = series.map(S => [S.name, curveAt(S.x, S.y, v)]).filter(q => q[1] !== null);
    return (sx.kind === 'len' ? fmtLen(v) : (+v.toPrecision(4)) + ' lp/mm') + ': ' + (got.length ? got.map(([n, q]) => (series.length > 1 ? n.replace(/^MTF /, '').replace('in the plane', 'in plane').replace('out of the plane', 'out').replace('diffraction limit', 'limit') + ' ' : '') + (+(view === 'mtf' || view === 'ee' ? q : q / (top || 1)).toFixed(3))).join(', ') + (view === 'mtf' ? '' : ' ' + yName) : 'past the curves');
  };
  if (cv._reads) cv._reads();
  updateSyncButtons();
}

export function pickMaterial(v, old) {
  if (v === 'custom') return normMat({ glass: 'custom', n: +refIndex(old, 587.6).toFixed(4) });
  if (v.startsWith('lib:')) return normMat(project.library[+v.slice(4)]);
  // a pack's glass: its data written into the part, which then needs nothing from the pack
  if (v.startsWith('pack:')) { const m = /^pack:(.+):(\d+)$/.exec(v), pk = m && PACKS.list.find(p => p.id === m[1]), g = pk && pk.glasses[+m[2]]; if (g) return normMat(g); }
  return v === old.glass ? old : normMat({ glass: v });
}

export let materialWanted = null;
export function setMaterialWanted(v) { return (materialWanted = v); }
/* the glass search: a name typed, the matches listed with their makers, one chosen */
let glassWanted = null, glassWired = false;
export function askForGlass(apply) {
  glassWanted = apply;
  const dlg = document.getElementById('glassDialog'), q = document.getElementById('glassSearch'), list = document.getElementById('glassList'), note = document.getElementById('glassNote');
  const fill = () => {
    const hits = glassSearch(q.value).slice(0, 400);
    list.replaceChildren(...hits.map(([k, maker]) => h('option', { value: k }, k + ' \u2014 ' + glassFacts(k, maker))));
    if (hits.length) list.selectedIndex = 0;
    note.textContent = hits.length ? hits.length + (hits.length === 400 ? '+' : '') + ' glasses match' : 'No glass of that name. Import a material from refractiveindex.info instead, or set a constant index.';
  };
  if (!glassWired) {
    glassWired = true;
    q.addEventListener('input', fill);
    document.getElementById('glassCancel').addEventListener('click', () => dlg.close());
    const use = () => { const k = list.value; if (!k) return; dlg.close(); const fn = glassWanted; glassWanted = null; if (fn) naming(() => fn(k)); };
    document.getElementById('glassUse').addEventListener('click', use);
    list.addEventListener('dblclick', use);
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); use(); } });
  }
  q.value = ''; fill();
  dlg.showModal(); q.focus();
}
/* a glass in a picker: its maker, nd and Vd, and the range its formula is fitted over */
export function glassFacts(k, maker) {
  const I = glassInfo(k), r = catalogRange(k);
  return (maker || (I && I.maker) || '') + (I && I.nd ? ', nd ' + (+I.nd.toFixed(4)) + (I.vd ? ', Vd ' + (+I.vd.toFixed(1)) : '') : '') + (r ? ', ' + rangeWords(r) : '');
}
/* what a catalogue glass is: its maker, nd and Vd, for a note under the material */
export function glassNote(m) {
  const k = glassKey(m && m.glass), I = k && glassInfo(k), t = k && absorbRange({ glass: k });
  if (!I || !(I.nd > 1)) return null;
  return h('p', { class: 'rt-hint wide', style: 'margin:0.1rem 0 0' }, I.maker + (I.maker === 'built in' ? '' : '\u2019s') + ' ' + k + ': nd ' + (+I.nd.toFixed(4)) + (I.vd > 0 ? ', Vd ' + (+I.vd.toFixed(1)) : '') + (I.lo ? ', fitted over ' + (+(I.lo * 1000).toFixed(0)) + '\u2013' + (+(I.hi * 1000).toFixed(0)) + ' nm' : '') + (t ? ', absorption held over ' + rangeWords(t) : ', no absorption held'));
}
export function askForMaterial(apply) {
  materialWanted = apply;
  document.getElementById('matNote').textContent = '';
  document.getElementById('matDialog').showModal();
}

/* a material menu: an optical part's glasses, or an RF lens's dielectrics (each kept to its own) */
/* a glass the tracer does not know, with no index given for it: it traces as n = 1.5, which the
   panel says plainly (an imported part's glass from another catalogue, often) */
export const unknownGlass = m => !!m && !m.table && !m.nlc && m.glass !== 'AIR' && m.glass !== 'custom' &&
  !glassKey(m.glass) && !RF_MAT[m.glass] && !isFinite(m.nd);
export const unknownGlassNote = m => h('p', { class: 'rt-glasswarn wide' }, m.glass + ' is not in the glass catalogue and no index came with it, so it traces as n = 1.5. Choose it, or its equivalent, under Material, or set a constant index.');
/* everything a part's import assumed, any glass it has that traces as n = 1.5, and any face too tight to reach its edge */
export function partAssumptions(el) {
  const out = [...(el.assumed || [])];
  const mats = el.type === 'lens' ? el.materials || [] : el.material && typeof el.material === 'object' ? [el.material] : [];   // (a detector's material is a name, not a glass)
  for (const m of mats) if (unknownGlass(m)) out.push(m.glass + ' is not in the glass catalogue and no index came with it, so it traces as n = 1.5: choose it under Material.');
  return [...new Set(out)].concat(tightFaces(el));
}
/* the red box at the top of its panel */
export function assumedBox(el) {
  const list = partAssumptions(el);
  if (!list.length) return null;
  const box = h('div', { class: 'rt-assumed', role: 'note' },
    h('strong', null, list.length > tightFaces(el).length ? 'Imported with assumptions' : 'A face that cannot be made'),
    h('ul', null, ...list.map(t => h('li', null, t))));
  if (el.assumed && el.assumed.length) box.append(h('button', { type: 'button', class: 'rt-link', title: 'Clear the import\u2019s notes once you have checked them (a glass with no index stays flagged until it is chosen)',
    onclick: () => { checkpoint(); delete el.assumed; changed(true); } }, 'Dismiss'));
  return box;
}
export function materialOptions(mat, rf) {
  // the RF dielectrics: by their index at the bench's frequency, when it is an RF bench
  const nm = benchNms()[0], at = nm > 1e5 ? ' at ' + fmtGHz(nm) : ' (RF)';
  const rfOpts = Object.entries(RF_MAT).map(([k, v]) => [k, v.name + ', n = ' + v.n + at + (v.print ? ' (typical)' : '')]);
  if (rf) {
    const opts = rfOpts.slice();
    if (!RF_MAT[mat.glass] && mat.glass !== 'custom') opts.unshift([mat.glass, matLabel(mat) + ' (not an RF dielectric)']);
    opts.push(['custom', 'Constant index']);
    return opts;
  }
  const opts = Object.keys(GLASS).map(k => [k, k]);
  const ck = glassKey(mat.glass);
  if (ck && !GLASS[ck]) { const I = glassInfo(ck), r = catalogRange(ck); opts.unshift([ck, ck + (I ? ' (' + I.maker + (r ? ', ' + rangeWords(r) : '') + ')' : '')]); }
  for (const [i, m] of (project.library || []).entries()) opts.push(['lib:' + i, m.glass + ' (imported)']);
  for (const pk of PACKS.list) pk.glasses.forEach((m, i) => opts.push(['pack:' + pk.id + ':' + i, m.glass + ' (' + pk.name + ')']));
  if (RF_MAT[mat.glass]) opts.push(rfOpts.find(o => o[0] === mat.glass));
  const known = glassKey(mat.glass) || RF_MAT[mat.glass];
  if (!known && !mat.table && mat.glass !== 'custom' && mat.glass !== 'AIR') opts.unshift([mat.glass, mat.glass + (isFinite(mat.nd) ? ' (from file)' : ' (unknown: n = 1.5)')]);
  if (mat.table) opts.unshift([mat.glass, mat.glass + ' (measured data)']);
  opts.push(['AIR', 'Air gap'], ['custom', 'Constant index'], ['search', 'Search the glass catalogues\u2026'], ['import', 'Import a material\u2026']);
  return opts;
}

/* Numbers from refractiveindex.info: a CSV or a pasted block of wavelength and index,
   optionally followed by a second block of the absorption index k. */
export function parseNK(text) {
  const wl = [], n = [], kk = [];
  let section = 'n';
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^wl\s*[,;\t]\s*k/i.test(line)) { section = 'k'; continue; }
    if (/^wl\s*[,;\t]\s*n/i.test(line) || /^[a-z]/i.test(line)) { if (/^wl/i.test(line)) { section = 'n'; continue; } continue; }
    const parts = line.split(/[,;\t\s]+/).map(Number).filter(v => isFinite(v));
    if (parts.length < 2) continue;
    if (section === 'n') { wl.push(parts[0]); n.push(parts[1]); if (parts.length > 2) kk.push(parts[2]); }
    else {
      // a k block: match it onto the wavelengths already read where we can
      const i = wl.indexOf(parts[0]);
      if (i >= 0) { while (kk.length < i) kk.push(0); kk[i] = parts[1]; }
    }
  }
  if (wl.length < 2) throw new Error('No wavelength and index pairs were found. Expect two columns: wavelength in micrometres, then index.');
  // sort and tidy
  const order = wl.map((v, i) => i).sort((a, b) => wl[a] - wl[b]);
  const table = { wl: order.map(i => wl[i]), n: order.map(i => n[i]), k: kk.length ? order.map(i => kk[i] || 0) : [] };
  if (table.n.some(v => !isFinite(v) || v <= 0)) throw new Error('Some index values could not be read.');
  return table;
}

export function removeSweeps(el, prefix) {
  stopSweepsFor(el, prefix);
  if (el.sweeps) for (const k of Object.keys(el.sweeps)) if (k.startsWith(prefix)) delete el.sweeps[k];
}

export function flipLens(el) {
  // surface-specific sweeps don't survive the reversal
  for (const pre of ['surfaces.', 'gaps.', 'materials.']) removeSweeps(el, pre);
  // (a freeform's terms turned over with it, y and the sag both; a diffractive phase and a coating the same either way)
  el.surfaces = el.surfaces.slice().reverse().map(s => ({
    R: s.R === null ? null : -s.R, k: s.k, a2: -s.a2, A: s.A.map(v => -v),
    odd: s.odd ? s.odd.map(v => -v) : undefined, semi: s.semi,
    ...(s.F ? { F: ffTurn(s.F, -1, -1) } : {}), ...(s.ph ? { ph: s.ph.slice() } : {}), ...(s.coat ? { coat: s.coat } : {}),
    ...(s.hole ? { hole: s.hole } : {}), ...(s.fresnel ? { fresnel: s.fresnel } : {}), ...(s.forCoat ? { forCoat: s.forCoat } : {}),
  }));
  el.gaps = el.gaps.slice().reverse();
  el.materials = el.materials.slice().reverse();
}

/* A chart is drawn once its card is on the page, as it takes its size from there: at the next frame, or at once when
   whoever put the cards in says they are all there (drawLaid). Left to the next frame a canvas stands at the browser's own
   size for a moment, and all below it jumps: seen at each redraw while a design is optimised. */
let laidQueue = [];
export function whenLaid(draw) {
  const one = { draw };
  laidQueue.push(one);
  requestAnimationFrame(() => { laidQueue = laidQueue.filter(q => q !== one); runLaid(one); });
}
function runLaid(one) { const f = one.draw; one.draw = null; if (f) f(); }
export function drawLaid() { const all = laidQueue; laidQueue = []; for (const one of all) { try { runLaid(one); } catch (e) { setTimeout(() => { throw e; }, 0); } } }
