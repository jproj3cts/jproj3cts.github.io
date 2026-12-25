import { appHooks } from '../../../shared/core/app-hooks.js';
import { h } from '../../../shared/ui/dom.js';
import { asmLeaves, edgeConnector, placed, turned3 } from '../core/assembly.js';
import { hiddenKnown, hiddenMany, SHEETS, VIEW_DIRS, allTidy, dimGeom, drawSheet, drawnPoints, drawnSteps, dxfOfSheets, frameOf, framePoint, kernelViews, layoutOf, newSheet, nextLetter, overallSizes, pdfOfSheets, scaleText, sheetOf, sizesGiven, stepOff } from '../core/drawing.js';
import { partLook } from '../core/doc.js';
import { sketchId } from '../core/sketch.js';
import { kernelAsk } from '../page/kernel.js';
import { app, askFirst, changed, checkpoint, editGate, emit, on, toast, toastOff } from './app.js';
import { bomOf, studioMesh, studioParts } from './assembly.js';
import { V } from './view3d.js';

/* ==========================================================================
   A Drawing tab: a Part Studio's parts, or an Assembly, as views on a sheet with dimensions and a title block. The
   kernel projects each view with its hidden lines taken out (a section's cut first, its cut faces returned to be
   hatched), kept here until the model or the views change; a detail is drawn from its parent's lines. The sheet is
   drawn on the view's overlay canvas, and written as a PDF or a DXF from the same drawing. A dimension holds to
   corners and round edges of the model by the kernel's references, so it follows the model when it changes; also to
   a round edge's centre, and to a corner a section's cut makes (both by their edge: at, core/drawing.js normEnd).
   Tools: Dimension (two corners or centres and a place; a circle for its diameter, an arc for its radius, a tapped hole for
   its thread), Angle (two straight lines and a place), Section (a line across a view, upright
   or level as chosen on the sheet), Detail (a circle on a view),
   Note (text, with a leader to a corner or a round edge if the first click is on one), Balloon (a part's item in
   the bill of materials, on a leader to it). A click holds only to what is drawn (drwShown), and says so when what is
   under it cannot be held to. A drawing has sheets (core/drawing.js: the one open is read and
   written through the drawing); a dimension can carry a tolerance. The PDF has a page for each sheet.
   ========================================================================== */
export const DR = { tool: 'select', data: null, key: '', located: {}, snaps: [], shown: new Map(), threads: [], pick: null, pick2: null, lines: [], hover: null, sel: null, cam: null, camOf: '', later: false, down: false, drag: null, mouse: null, drawn: null, detailC: null, way: 'v', material: '', listAsk: false, bom: [], balloonNo: {}, noteTip: null };
const drwTab = id => app.file.tabs.find(t => t.id === id);
/* what the drawing is of, as the kernel is asked: each part with its place */
async function drwItems(D) {
  const src = drwTab(D.of);
  if (!src) return [];
  if (src.kind === 'studio') {
    const parts = await studioParts(src);
    if (!parts) return null;
    return parts.filter((p, i) => !partLook(src, p.id, i).hidden && (!D.part || p.id === D.part)).map(p => ({ doc: src, part: p.id, id: p.id, p: [0, 0, 0], q: [0, 0, 0, 1] }));
  }
  // (an assembly: every part it shows, through its sub-assemblies)
  const out = [];
  for (const L of asmLeaves(src, drwTab)) {
    if (L.hidden) continue;
    const t = drwTab(L.studio);
    if (!t || !(await studioParts(t))) continue;
    out.push({ doc: t, part: L.part, id: L.id, inst: L.id, p: L.p, q: L.q });
  }
  return out;
}
const dcr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/* the thread on a round edge, if it is the rim of a threaded face: its label */
function threadAt(g) {
  if (!g || !g.c || !g.n) return null;
  for (const t of DR.threads) {
    const cr = dcr(t.dir, g.n), d = [g.c[0] - t.from[0], g.c[1] - t.from[1], g.c[2] - t.from[2]], off = dcr(d, t.dir);
    if (Math.hypot(...cr) < 1e-4 && Math.hypot(...off) < 1e-4 && Math.abs(g.r - t.r) < 1e-4) return t.label;
  }
  return null;
}
/* the drawing made: its views from the kernel (when what they show has changed), what its dimensions hold to found
   on the model, and the corners and round edges a new dimension can be put on */
export async function drwRegen() {
  const D = app.drw;
  if (!D) return null;
  app.busy = true; emit('busy');
  try {
    const items = await drwItems(D);
    if (!items || app.drw !== D) return null;
    const kv = kernelViews(D), key = JSON.stringify([items.map(i => [JSON.stringify(i.doc), i.part, i.p, i.q]), kv]);
    if (key !== DR.key) {
      const got = await kernelAsk('drawing', { items, views: kv }, 'regen');
      if (!got) return null;
      if (app.drw !== D) return null;
      DR.data = { views: Object.fromEntries(got.map(g => [g.id, g])) }; DR.key = key;
    }
    DR.items = items;
    // the corners and round edges of every part, and its threads, where the drawing has them
    DR.snaps = []; DR.threads = []; DR.shown.clear();
    for (const it of items) {
      const M = studioMesh(it.doc.id, it.part);
      if (!M) continue;
      for (let i = 0; i < M.verts.length / 3; i++) DR.snaps.push({ kind: 'vertex', item: it, index: i, w: placed(it, [M.verts[3 * i], M.verts[3 * i + 1], M.verts[3 * i + 2]]) });
      for (let j = 0; j < M.edgeGroups.length / 2; j++) {
        if (!M.edgeKinds || M.edgeKinds[j] !== 'circle') continue;
        const c = edgeConnector(M, j);
        if (!c || !c.round) continue;
        const k0 = M.edgeGroups[2 * j] * 6, k1 = (M.edgeGroups[2 * j] + M.edgeGroups[2 * j + 1] - 1) * 6 + 3, r = Math.hypot(M.seg[k0] - c.o[0], M.seg[k0 + 1] - c.o[1], M.seg[k0 + 2] - c.o[2]);
        const full = Math.hypot(M.seg[k0] - M.seg[k1], M.seg[k0 + 1] - M.seg[k1 + 1], M.seg[k0 + 2] - M.seg[k1 + 2]) < 1e-6;
        const pts = []; for (let k = k0; k <= k1; k += 6) pts.push(placed(it, [M.seg[k], M.seg[k + 1], M.seg[k + 2]])); pts.push(placed(it, [M.seg[k1], M.seg[k1 + 1], M.seg[k1 + 2]]));
        DR.snaps.push({ kind: 'edge', item: it, index: j, w: placed(it, c.o), n: turned3(it, c.z), r, full, pts });
      }
      for (const t of M.threads || []) DR.threads.push(Object.assign({}, t, { from: placed(it, t.from), dir: turned3(it, t.dir) }));
    }
    // what each dimension, note and balloon holds to; the bill of materials, and each balloon's item in it
    const m = await sheetMarks(D, items);
    if (app.drw !== D) return null;
    Object.assign(DR, m);
    if (DR.data) DR.data.bomRows = DR.bom;               // (used while the sheet shows them)
    app.result = { features: [], parts: [], frames: {}, vars: {}, errors: [], drw: true };
    app.sel = [];
    app.error = null; app.regenCount++;
    if (!DR.cam) fitSheet();
    emit('model', app.result);
    renderDrw();
    if (DR.listAsk) listOver(D);
    return app.result;
  } catch (err) { app.error = err.message; toast('The drawing could not be made: ' + err.message, true); return null; } finally { app.busy = false; emit('busy'); }
}
/* what a sheet's dimensions, notes and balloons hold to, found on the model; the bill of materials of the parts
   shown, each balloon's item number in it */
async function sheetMarks(D, items) {
  const reqs = [], slots = [], marks = [...D.dims, ...(D.notes || []).filter(n => n.a), ...(D.balloons || [])];
  const itemOf = r => items.find(x => (r.inst ? x.inst === r.inst : x.part === r.ref.part));
  for (const d of marks) for (const k of ['a', 'b', 'c', 'd']) {
    if (!d[k]) continue;
    const it = itemOf(d[k]);
    if (!it) continue;
    const F = (d[k].at === 'cut' || d[k].at === 'rim') && frameOf(D, D.views.find(v => v.id === d.view));
    reqs.push(Object.assign({ doc: it.doc, part: it.part, p: it.p, q: it.q, ref: d[k].ref }, d[k].at ? { at: d[k].at } : {}, F ? { cut: F.cut, eye: F.n, side: d[k].side } : {})); slots.push([d.id, k]);
  }
  const located = {};
  if (reqs.length) { const got = await kernelAsk('drawLocate', { reqs }); got.forEach((g, i) => { const [id, k] = slots[i]; (located[id] || (located[id] = {}))[k] = g; }); }
  // (a diameter on a tapped hole reads as its thread)
  for (const d of D.dims) if (d.t === 'dia' && located[d.id] && located[d.id].a) { const lab = threadAt(located[d.id].a); if (lab) located[d.id].a = Object.assign({}, located[d.id].a, { label: lab }); }
  const bom = bomOf(items), balloonNo = {};
  for (const b of D.balloons || []) { const it = itemOf(b.a), row = it && bom.find(r => r.key === it.doc.id + '|' + it.part); if (row) balloonNo[b.id] = row.item; }
  return { located, bom, balloonNo, material: bom.length && bom.every(b => b.material === bom[0].material) ? bom[0].material : '' };
}
/* the parts list just put on the sheet: which views it lies on all the same (put there by hand, or too large at a scale
   that was chosen) */
function listOver(D) {
  DR.listAsk = false;
  if (!D.tidy || !D.bom || !DR.bom.length) return;
  const L = layoutOf(D, DR.data), on2 = L.views.filter(v => v.box && v.at[0] + v.w * v.s / 2 > L.foot[0] && v.at[1] + v.h * v.s / 2 > L.foot[1]);
  if (on2.length) toast('The parts list lies on the ' + on2.map(v => vnameOf(v).toLowerCase()).join(' and the ') + ' view: drag the view away, or choose a smaller scale');
}
/* ---------- the sheet on the screen ---------- */
/* the sheet the page is on, and its size: what the zoom belongs to */
const drwPaper = () => { const D = app.drw; return D ? D.id + '|' + D.sheets[D.at].id + '|' + D.sheet : ''; };
export function fitSheet() {
  const D = app.drw; if (!D) return;
  const [W, H] = SHEETS[D.sheet], z = Math.min((V.w - 40) / W, (V.h - 70) / H);
  DR.cam = { z: Math.max(0.2, z), x: (V.w - W * z) / 2, y: (V.h - 30 - H * z) / 2 + 4 }; DR.camOf = drwPaper();
  // (fitted, to a stage this size: fitted again when that changes, until it is panned or zoomed)
  DR.fitted = [V.w, V.h].join();
}
const drwScr = p => [DR.cam.x + p[0] * DR.cam.z, DR.cam.y + p[1] * DR.cam.z];
const drwMm = (sx, sy) => [(sx - DR.cam.x) / DR.cam.z, (sy - DR.cam.y) / DR.cam.z];
const drwToday = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const drwSource = D => { const t = drwTab(D.of); return t ? t.name : ''; };
const drwOpts = D => ({ located: DR.located, date: drwToday(), source: drwSource(D), picked: DR.sel, bom: DR.bom, balloonNo: DR.balloonNo, material: DR.material, sheetNo: [D.at + 1, D.sheets.length] });
const vnameOf = v => (v.dir === 'section' ? 'Section ' + v.label + '-' + v.label : v.dir === 'detail' ? 'Detail ' + v.label : VIEW_DIRS[v.dir].name);
/* a view's own coordinates of a point on the sheet */
const sheetToView = (v, q) => [v.c[0] + (q[0] - v.at[0]) / v.s, v.c[1] - (q[1] - v.at[1]) / v.s];
/* what each dimension read when it was last on the sheet, for the list to name it by once what it held to has gone; and
   those that go are told of once, as they go */
const dimWas = new Map();                           // a dimension's id: { text, told }
const dimSays = (d, g) => (g.g.label || g.g.text) + (d.t === 'ang' || /^M/.test(g.g.text) || d.tol ? '' : ' mm');
function lostSaid(D) {
  if (!DR.data || !D.views.every(v => DR.data.views[v.id])) return;
  const gone = [];
  for (const d of D.dims) {
    const g = DR.drawn.dims.find(x => x.id === d.id), had = dimWas.get(d.id);
    if (g) dimWas.set(d.id, { text: dimSays(d, g) }); else if (had && !had.told) { had.told = true; gone.push(had.text); }
  }
  if (gone.length) { toast((gone.length === 1 ? 'A dimension has' : gone.length + ' dimensions have') + ' lost what ' + (gone.length === 1 ? 'it' : 'they') + ' measured on the model: ' + gone.slice(0, 6).join(', ') + (gone.length > 6 ? '…' : '') + '. ' + (gone.length === 1 ? 'It is' : 'They are') + ' off the sheet, and grey in the list of dimensions', true); DR.later = true; drwPanelLater(); }
}
/* the hidden lines of a sheet with very many, worked out in the worker (the PDF and the DXF wait for them; the sheet on
   the page is drawn without them until they come) */
async function hiddenAsk(D, data) {
  const views = hiddenMany(D, data);
  if (!views.length) return;
  let out = null;
  const slow = setTimeout(() => toast('Working out the hidden lines…'), 600);
  try { out = await kernelAsk('hiddenAlone', { views: views.map(dv => ({ vis: (dv.vis || []).concat(dv.cut || []), hid: dv.hid })) }); } catch (err) { /* drawn as they are */ }
  clearTimeout(slow);
  views.forEach((dv, i) => hiddenKnown(dv, out ? out[i] : dv.hid));
  V.dirty = true;
}
/* (the page may have asked already, as it drew the sheet) */
let hiddenWait = Promise.resolve();
const hiddenDone = (D, data) => (hiddenWait = Promise.all([hiddenWait, hiddenAsk(D, data)]));
const DRW_TEXT_MIN = 3;                              // px
export function drawDrw(c) {
  const D = app.drw; if (!D) return;
  if (!DR.cam || (DR.fitted && DR.fitted !== [V.w, V.h].join())) fitSheet();
  const [W, H] = SHEETS[D.sheet], z = DR.cam.z, X = v => DR.cam.x + v * z, Y = v => DR.cam.y + v * z;
  c.save();
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(X(0) + 4, Y(0) + 4, W * z, H * z);
  c.fillStyle = '#fdfdfb'; c.fillRect(X(0), Y(0), W * z, H * z);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const ink = '#141414', hot = '#d2691e', blue = '#3b82d6';
  const pen = {
    line(x1, y1, x2, y2, w, dash, on2) { c.beginPath(); c.setLineDash(dash ? dash.map(v => v * z) : []); c.lineWidth = Math.max(0.6, (w || 0.2) * z); c.strokeStyle = on2 ? hot : ink; c.moveTo(X(x1), Y(y1)); c.lineTo(X(x2), Y(y2)); c.stroke(); },
    poly(run, w, dash) { if (run.length < 4) return; c.beginPath(); c.setLineDash(dash ? dash.map(v => v * z) : []); c.lineWidth = Math.max(0.6, (w || 0.2) * z); c.strokeStyle = ink; c.moveTo(X(run[0]), Y(run[1])); for (let i = 2; i + 1 < run.length; i += 2) c.lineTo(X(run[i]), Y(run[i + 1])); c.stroke(); },
    fill(p, on2) { c.beginPath(); c.moveTo(X(p[0]), Y(p[1])); for (let i = 2; i + 1 < p.length; i += 2) c.lineTo(X(p[i]), Y(p[i + 1])); c.closePath(); c.fillStyle = on2 ? hot : ink; c.fill(); },
    // (at its true size; too small to be read, it is left out, not drawn larger over what is beside it)
    text(x, y, str, size, align, bold, on2) { if (size * z < DRW_TEXT_MIN) return; c.font = (bold ? '700 ' : '') + size * z + 'px Helvetica, Arial, sans-serif'; c.textAlign = align === 'c' ? 'center' : align === 'r' ? 'right' : 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = on2 ? hot : ink; c.fillText(str, X(x), Y(y)); },
  };
  hiddenDone(D, DR.data);
  DR.drawn = drawSheet(pen, D, DR.data, drwOpts(D));
  lostSaid(D);
  c.setLineDash([]);
  const L = DR.drawn.layout;
  const mark = (s, col) => { const v = L.views.find(x => x.id === s.view); if (!v) return; const p = drwScr(L.toSheet(v, framePoint(v.F, s.w))); c.beginPath(); if (s.kind === 'edge' && !s.at) for (const g of s.steps) { const a = drwScr(L.toSheet(v, [g[0], g[1]])), b = drwScr(L.toSheet(v, [g[2], g[3]])); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); } else c.rect(p[0] - 4, p[1] - 4, 8, 8); c.strokeStyle = col; c.lineWidth = 2; c.stroke(); };
  const seg = (l, col) => { c.beginPath(); c.moveTo(X(l[0]), Y(l[1])); c.lineTo(X(l[2]), Y(l[3])); c.strokeStyle = col; c.lineWidth = 3; c.stroke(); };
  if (DR.tool === 'balloon' || DR.tool === 'note') { if (DR.hover) mark(DR.hover, blue); if (DR.noteTip) mark(DR.noteTip, hot); }
  if (DR.tool === 'dim') { if (DR.hover) mark(DR.hover, blue); if (DR.pick) mark(DR.pick, hot); if (DR.pick2) mark(DR.pick2, hot); }
  if (DR.tool === 'dim' && DR.pick && DR.pick2 && DR.mouse) {
    const d = drwPlacing(DR.mouse), g = d && dimGeom(L, d, { a: { pt: DR.pick.w }, b: { pt: DR.pick2.w } });
    if (g) { c.strokeStyle = hot; c.fillStyle = hot; c.lineWidth = 1; for (const l of g.lines) { c.beginPath(); c.moveTo(X(l[0]), Y(l[1])); c.lineTo(X(l[2]), Y(l[3])); c.stroke(); } if (3 * z >= DRW_TEXT_MIN) { c.font = 3 * z + 'px Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.fillText(g.text, X(g.at[0]), Y(g.at[1] + 1.1)); } }
  }
  if (DR.tool === 'ang') { if (DR.hover && DR.hover.line) seg(DR.hover.line, blue); for (const l of DR.lines) seg(l.line, hot); }
  // a section's line, or a detail's circle, as it would go
  if ((DR.tool === 'section' || DR.tool === 'detail') && DR.mouse) {
    const q = drwMm(DR.mouse.sx, DR.mouse.sy), v = DR.detailC ? L.views.find(x => x.id === DR.detailC.view) : drwViewAt(DR.mouse.sx, DR.mouse.sy, DR.tool === 'section');
    c.setLineDash([8, 3, 2, 3]); c.strokeStyle = hot; c.lineWidth = 1.5;
    if (v && DR.tool === 'section') { const lv = secLevel(DR.mouse.shift), sq = drwSectionSnap(v, q, lv), ext = 6, hw = v.w * v.s / 2 + ext, hh = v.h * v.s / 2 + ext; c.beginPath(); c.moveTo(X(lv ? v.at[0] - hw : sq[0]), Y(lv ? sq[1] : v.at[1] - hh)); c.lineTo(X(lv ? v.at[0] + hw : sq[0]), Y(lv ? sq[1] : v.at[1] + hh)); c.stroke(); }
    if (v && DR.tool === 'detail' && DR.detailC) { const C = DR.detailC.sheet; c.beginPath(); c.arc(X(C[0]), Y(C[1]), Math.hypot(q[0] - C[0], q[1] - C[1]) * z, 0, 2 * Math.PI); c.stroke(); }
    c.setLineDash([]);
  }
  // a view being dragged that is held in line with another: the line, through both
  const dv = DR.drag && DR.drag.kind === 'view' && DR.drag.moved && L.views.find(x => x.id === DR.drag.id), of = dv && dv.line && L.views.find(x => x.id === dv.line.of);
  if (of && !D.views.find(x => x.id === dv.id).free) {
    const k = dv.line.k, h2 = v => (k ? v.w : v.h) * v.s / 2, y = (k ? Y : X)(of.at[k]), ends = [...[of, dv].flatMap(v => [v.at[1 - k] - h2(v), v.at[1 - k] + h2(v)])], a = (k ? X : Y)(Math.min(...ends) - 6), b = (k ? X : Y)(Math.max(...ends) + 6);
    c.setLineDash([5, 4]); c.strokeStyle = blue; c.lineWidth = 1; c.beginPath(); if (k) { c.moveTo(a, y); c.lineTo(b, y); } else { c.moveTo(y, a); c.lineTo(y, b); } c.stroke(); c.setLineDash([]);
  }
  c.restore();
  drwHintShown();
}
/* what the tool chosen asks for next, in the hint line */
export function drwHint() {
  const two = DR.pick && DR.pick2, g = DR.drag, D = app.drw, L = DR.drawn && DR.drawn.layout, dv = g && g.kind === 'view' && g.moved && L && L.views.find(v => v.id === g.id);
  if (dv && dv.line) return D.views.find(v => v.id === dv.id).free ? 'Out of line with the ' + vnameOf(L.views.find(v => v.id === dv.line.of)).toLowerCase() + ' view · Let go of Shift to put it back in line' : 'Stays in line with the ' + vnameOf(L.views.find(v => v.id === dv.line.of)).toLowerCase() + ' view · Hold Shift to put it anywhere';
  return { dim: two ? 'Dimension: click where it goes. Above or below measures across, beside measures up; hold Shift to measure along' : DR.pick ? 'Dimension: click the second corner or centre, in the same view · Esc: start again' : 'Dimension: click two corners or centres of a view, then where it goes; or a circle for its diameter, an arc for its radius',
    ang: DR.lines.length === 2 ? 'Angle: click where it goes' : DR.lines.length ? 'Angle: click the second straight line, in the same view · Esc: start again' : 'Angle: click two straight lines of a view, then where it goes',
    note: DR.noteTip ? 'Note: click where its text goes' : 'Note: click where the text goes; for a leader, click a corner or a round edge first',
    balloon: 'Balloon: click a corner or a round edge of a part, in any view',
    section: 'Section: click in a view where the ' + (DR.way === 'h' ? 'level' : 'upright') + ' cut goes · Shift: ' + (DR.way === 'h' ? 'upright' : 'level'),
    detail: DR.detailC ? 'Detail: click how far round it goes' : 'Detail: click the middle of what to enlarge' }[DR.tool] || 'Drag a view, a dimension or a note to move it · Right-drag or middle-drag: pan · Wheel: zoom · F: fit the sheet';
}
function drwHintShown() { const el = document.getElementById('hint'), t = drwHint(); if (el && app.drw && el.textContent !== t) el.textContent = t; }
/* what of the model a view shows, for a click to hold to: the corners that are drawn as points (not a round edge's seam,
   nor a place where a line only carries on), each round edge's steps that are drawn, the corners a section's cut
   makes, the centres of the round edges seen end on (marked: the centre mark is drawn, or the whole circle; one of
   each, of the edge nearest the eye, the smallest of those), and the points drawn and marks that nothing can be held to
   at (loose, unheld: where an outline ends, say). In a section, only what is left after the cut; in a
   detail, only what is inside its circle. Kept until the model or the view changes. */
function drwShown(v) {
  const D = app.drw, Dv = D.views.find(x => x.id === v.id), key = JSON.stringify([v.id, D.hidden, v.F, Dv && Dv.c, Dv && Dv.r]);
  if (DR.shown.has(key)) return DR.shown.get(key);
  const dv = DR.drawn.layout.data.views[v.id], out = { points: [], cuts: [], edges: [], centres: [], loose: [], unheld: [] };
  if (!dv) return out;
  const runs = D.hidden ? dv.vis.concat(dv.hid) : dv.vis, drawn = drawnPoints(runs), held = new Set(), n = v.F.n, cut = v.F.cut;
  const cell = q => Math.round(q[0] / 0.01) + ',' + Math.round(q[1] / 0.01), at = new Map();
  const pointAt = q => [...at.get(cell(q)) || []].find(k => Math.hypot(drawn[k][0] - q[0], drawn[k][1] - q[1]) < 2e-3), detail = Dv && Dv.dir === 'detail' ? Dv : null;
  const marks = D.marks ? dv.circles || [] : [], sameAt = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3, depth = s => s.w[0] * n[0] + s.w[1] * n[1] + s.w[2] * n[2], rounds = [];
  drawn.forEach((p, i) => { for (const a of [-0.003, 0.003]) for (const b of [-0.003, 0.003]) { const k = cell([p[0] + a, p[1] + b]); if (!at.has(k)) at.set(k, new Set()); at.get(k).add(i); } });
  for (const s of DR.snaps) {
    if (cut && (s.w[0] - cut.o[0]) * cut.n[0] + (s.w[1] - cut.o[1]) * cut.n[1] + (s.w[2] - cut.o[2]) * cut.n[2] > 1e-6) continue;
    const q = framePoint(v.F, s.w);
    if (detail && Math.hypot(q[0] - detail.c[0], q[1] - detail.c[1]) > detail.r) continue;
    if (s.kind === 'vertex') { const i = pointAt(q); if (i !== undefined) { held.add(i); out.points.push({ s, q }); } continue; }
    const steps = drawnSteps(s.pts.map(p => framePoint(v.F, p)), runs, 1e-3 * s.r + 1e-4), facing = Math.abs(Math.abs(s.n[0] * n[0] + s.n[1] * n[1] + s.n[2] * n[2]) - 1) < 1e-6;
    if (facing) { const mark = s.full && marks.some(m => sameAt(m.c, q)); if (mark || steps.length) rounds.push({ s, q, marked: mark || (s.full && steps.length > 0), seen: steps.length > 0, d: depth(s) }); }
    if (steps.length) out.edges.push({ s, steps, facing });
  }
  rounds.sort((a, b) => b.marked - a.marked || b.seen - a.seen || (Math.abs(a.d - b.d) > 1e-6 ? b.d - a.d : a.s.r - b.s.r));
  for (const x of rounds) if (!out.centres.some(o => sameAt(o.q, x.q))) out.centres.push({ s: Object.assign({}, x.s, { at: 'centre' }), q: x.q, marked: x.marked });
  out.unheld = marks.map(m => m.c).filter(c => !out.centres.some(o => sameAt(o.q, c)));
  for (const k of dv.corners || []) {
    const q = framePoint(v.F, k.w), i = pointAt(q);
    if (i === undefined || !DR.items[k.i] || (detail && Math.hypot(q[0] - detail.c[0], q[1] - detail.c[1]) > detail.r)) continue;
    held.add(i); out.cuts.push({ s: Object.assign({ kind: 'edge', at: 'cut', item: DR.items[k.i], ref: k.ref, w: k.w }, k.side ? { side: k.side } : {}), q });
  }
  out.loose = drawn.filter((p, i) => !held.has(i));
  DR.shown.set(key, out);
  return out;
}
/* what a click at a screen point would hold to: a corner of a view, or a round edge by what is drawn of it (for a
   dimension one seen end on, for a note or a balloon any, in the isometric view too). A corner goes before the round
   edge that ends at it. For a dimension also a corner the cut makes, and a round edge's centre: one with a centre mark
   if it is nearest, one that is not drawn (a fillet's) only where there is nothing else. no: nearest is something that cannot be held to, and what it is ('centre', 'cut', 'end') */
function drwSnap(sx, sy) {
  const L = DR.drawn && DR.drawn.layout; if (!L || !L.data) return null;
  const lead = DR.tool === 'note' || DR.tool === 'balloon';
  let corner = null, edge = null, no = null, centre = null, bare = null, cd = 10, ed = 7, nd = 10, md = 10, bd = 10;
  for (const v of L.views) {
    if (!v.box || (v.dir === 'iso' && !lead)) continue;
    if (Math.abs(sx - drwScr(v.at)[0]) > v.w * v.s * DR.cam.z / 2 + 20 || Math.abs(sy - drwScr(v.at)[1]) > v.h * v.s * DR.cam.z / 2 + 20) continue;
    const S = drwShown(v), off = q => { const p = drwScr(L.toSheet(v, q)); return Math.hypot(p[0] - sx, p[1] - sy); }, m = sheetToView(v, drwMm(sx, sy)), k = v.s * DR.cam.z;
    for (const x of S.points) { const d = off(x.q); if (d < cd) { cd = d; corner = Object.assign({}, x.s, { view: v.id }); } }
    for (const x of S.edges) { if (!lead && !x.facing) continue; for (const g of x.steps) { const d = stepOff(m, ...g) * k; if (d < ed) { ed = d; edge = Object.assign({}, x.s, { view: v.id, steps: x.steps }); } } }
    if (lead) continue;
    // (where a corner of the part stands behind one the cut makes, the cut's is the one that is drawn)
    for (const x of S.cuts) { const d = off(x.q); if (d < 10 && d < cd + 0.05) { cd = d; corner = Object.assign({}, x.s, { view: v.id }); } }
    for (const x of S.centres) { const d = off(x.q); if (x.marked && d < md) { md = d; centre = Object.assign({}, x.s, { view: v.id }); } else if (!x.marked && d < bd) { bd = d; bare = Object.assign({}, x.s, { view: v.id }); } }
    for (const q of S.unheld) { const d = off(q); if (d < nd) { nd = d; no = 'centre'; } }
    for (const q of S.loose) { const d = off(q); if (d < nd) { nd = d; no = v.F.cut ? 'cut' : 'end'; } }
  }
  if (centre && md < cd && (DR.pick || md < ed) && !(no && nd < md)) return centre;
  const best = corner && (!edge || DR.pick || cd < ed + 4) ? corner : edge;
  if (no && (!best || (best === corner ? nd < cd : no === 'centre' && nd < ed))) return { no };
  return best || bare;
}
const DRW_NO = { centre: 'That is the centre of a circle only the cut makes, and a dimension cannot be held to it. Click a corner of the part itself, or dimension it in another view.', cut: 'That corner is made by the cut, and a dimension cannot be held to it. Click a corner of the part itself, or dimension it in another view.', end: 'That is only where a line ends on the paper, not a corner of the part: a dimension cannot be held to it.' };
/* the straight line of a view nearest a screen point, with the corners at its ends (for an angle) */
function drwLineAt(sx, sy) {
  const L = DR.drawn && DR.drawn.layout; if (!L) return null;
  const dat = L.data && L.data.views;
  let best = null, bd = 7;
  for (const v of L.views) {
    if (!v.box || v.dir === 'iso' || !dat || !dat[v.id]) continue;
    for (const r of dat[v.id].vis) {
      if (r.length !== 4) continue;
      const A = drwScr(L.toSheet(v, [r[0], r[1]])), B = drwScr(L.toSheet(v, [r[2], r[3]])), dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy;
      if (L2 < 4) continue;
      const t = Math.max(0, Math.min(1, ((sx - A[0]) * dx + (sy - A[1]) * dy) / L2)), d = Math.hypot(A[0] + dx * t - sx, A[1] + dy * t - sy);
      if (d < bd) { bd = d; best = { view: v.id, ends: [[r[0], r[1]], [r[2], r[3]]], line: [...L.toSheet(v, [r[0], r[1]]), ...L.toSheet(v, [r[2], r[3]])] }; }
    }
  }
  if (!best) return null;
  // its ends as corners of the model (so the angle follows the model)
  const v = L.views.find(x => x.id === best.view), cornerAt = q => { let s0 = null, d0 = 1e-3; for (const x of drwShown(v).cuts) if (Math.hypot(x.q[0] - q[0], x.q[1] - q[1]) < d0) return Object.assign({ view: v.id }, x.s); for (const s of DR.snaps) if (s.kind === 'vertex') { const p = framePoint(v.F, s.w), d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < d0) { d0 = d; s0 = Object.assign({ view: v.id }, s); } } return s0 || rimAt(v, q); };
  best.corners = best.ends.map(cornerAt);
  return best;
}
/* the round edge seen from the side whose end is at a point of a view (where a cone's or a cylinder's outline ends), the
   nearest to the eye: held to by its two faces, and which of its two ends it is, in the part's own directions */
function rimAt(v, q) {
  const n = v.F.n, cut = v.F.cut, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  let best = null, near = -Infinity;
  for (const s of DR.snaps) {
    if (s.kind !== 'edge' || Math.abs(dot(s.n, n)) > 1e-6) continue;
    const way = dcr(s.n, n);
    for (const sg of [1, -1]) {
      const side = way.map(x => sg * x), w = s.w.map((x, i) => x + s.r * side[i]), p = framePoint(v.F, w);
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3 || dot(w, n) < near + 1e-6) continue;
      if (cut && dot(w, cut.n) - dot(cut.o, cut.n) > 1e-6) continue;
      // (part of a circle may stop short of there)
      if (!s.full && !s.pts.some((a, i) => i && dist3(a, w) + dist3(s.pts[i - 1], w) <= 1.01 * dist3(a, s.pts[i - 1]))) continue;
      const [x, y, z, t] = s.item.q;
      near = dot(w, n); best = Object.assign({}, s, { view: v.id, at: 'rim', w, side: turned3({ q: [-x, -y, -z, t] }, side) });
    }
  }
  return best;
}
/* whether a section's cut goes level (across the view): as chosen on the sheet, and the other way with Shift */
const secLevel = shift => (DR.way === 'h') !== !!shift;
/* the choice, on the sheet while the Section tool is on */
function secChoice() {
  const old = document.getElementById('drwWay');
  if (DR.tool !== 'section' || !app.drw) { if (old) old.remove(); return; }
  const way = (k, label, tip) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(DR.way === k), class: DR.way === k ? 'on' : '', 'data-way': k, title: tip, onclick: () => { DR.way = k; secChoice(); emit('view'); } }, h('span', { class: 'cad-wayline ' + k, 'aria-hidden': 'true' }), label);
  const box = h('div', { class: 'cad-secway', id: 'drwWay' }, h('span', null, 'Cut line'), h('div', { class: 'cad-seg', role: 'radiogroup', 'aria-label': 'Which way the section cuts' }, way('v', 'Upright', 'The cut goes up the view'), way('h', 'Level', 'The cut goes across the view')));
  if (old) old.replaceWith(box); else document.getElementById('stage').append(box);
}
/* where a section line through a point of a view goes: up the view (Shift: across it), held to a hole's centre or a
   corner within a few pixels */
function drwSectionSnap(v, q, across) {
  const p = sheetToView(v, q), tol = 6 / (DR.cam.z * v.s), k = across ? 1 : 0;
  let pos = p[k], bd = tol;
  // a hole's or a round edge's centre first (seen end on or from the side), then a corner
  for (const s of DR.snaps) if (s.kind === 'edge') { const w = framePoint(v.F, s.w)[k], d = Math.abs(w - p[k]); if (d < bd) { bd = d; pos = w; } }
  if (bd === tol) for (const s of DR.snaps) if (s.kind === 'vertex') { const w = framePoint(v.F, s.w)[k], d = Math.abs(w - p[k]); if (d < bd) { bd = d; pos = w; } }
  const pv = across ? [p[0], pos] : [pos, p[1]];
  return DR.drawn.layout.toSheet(v, pv).concat([pos]);
}
/* the dimension two picked corners would make, placed where the pointer is: across if the pointer is above or below
   them, up if it is beside them, along them with Shift */
function drwPlacing(m) {
  const L = DR.drawn.layout, v = L.views.find(x => x.id === DR.pick.view); if (!v) return null;
  const P = L.toSheet(v, framePoint(v.F, DR.pick.w)), Q = L.toSheet(v, framePoint(v.F, DR.pick2.w)), mid = [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2], q = drwMm(m.sx, m.sy);
  const dx = Math.abs(Q[0] - P[0]), dy = Math.abs(Q[1] - P[1]);
  let dir = m.shift ? 'a' : Math.abs(q[1] - mid[1]) >= Math.abs(q[0] - mid[0]) ? 'h' : 'v';
  if (dir === 'h' && dx < 1e-6) dir = 'v'; if (dir === 'v' && dy < 1e-6) dir = 'h';
  let off;
  if (dir === 'h') off = q[1] - mid[1]; else if (dir === 'v') off = q[0] - mid[0];
  else { const len = Math.hypot(Q[0] - P[0], Q[1] - P[1]) || 1, n = [-(Q[1] - P[1]) / len, (Q[0] - P[0]) / len]; off = (q[0] - P[0]) * n[0] + (q[1] - P[1]) * n[1]; }
  return { id: 'new', view: v.id, t: 'lin', dir, off };
}
async function drwRefs(snaps) {
  // (a corner the cut makes came with its ref, from the kernel's own finding of it)
  const ask = snaps.filter(s => !s.ref), got = ask.length ? await kernelAsk('drawLocate', { reqs: ask.map(s => Object.assign({ doc: s.item.doc, part: s.item.part, p: s.item.p, q: s.item.q, pick: { part: s.item.part, kind: s.kind, index: s.index } }, s.at ? { at: s.at } : {})) }) : [];
  return snaps.map(s => { const ref = s.ref || (got[ask.indexOf(s)] || {}).ref; return ref ? Object.assign({ ref }, s.item.inst ? { inst: s.item.inst } : {}, s.at ? { at: s.at } : {}, s.side ? { side: s.side } : {}) : null; });
}
/* a note or a balloon under the pointer */
const drwMarkAt = (sx, sy) => { const q = drwMm(sx, sy), inn = h2 => q[0] >= h2[0] && q[0] <= h2[2] && q[1] >= h2[1] && q[1] <= h2[3], d = DR.drawn; if (!d) return null; const b = (d.balloons || []).find(x => inn(x.hit)); if (b) return { kind: 'balloon', id: b.id }; const n = (d.notes || []).find(x => inn(x.hit)); return n ? { kind: 'note', id: n.id } : null; };
const drwDimAt = (sx, sy) => { const q = drwMm(sx, sy); return ((DR.drawn && DR.drawn.dims) || []).find(d => q[0] >= d.g.hit[0] && q[0] <= d.g.hit[2] && q[1] >= d.g.hit[1] && q[1] <= d.g.hit[3]) || null; };
function drwViewAt(sx, sy, principalOnly) {
  const L = DR.drawn && DR.drawn.layout, q = drwMm(sx, sy);
  return L ? L.views.find(v => v.box && (!principalOnly || (VIEW_DIRS[v.dir] && v.dir !== 'iso')) && Math.abs(q[0] - v.at[0]) <= v.w * v.s / 2 + 2 && Math.abs(q[1] - v.at[1]) <= v.h * v.s / 2 + 2) : null;
}
/* ---------- the pointer on the sheet ---------- */
export function drwDown(e, sx, sy) {
  const D = app.drw; if (!D || !DR.cam) return;
  if (e.button === 1 || e.button === 2) { DR.drag = { kind: 'pan', x: sx, y: sy }; return; }
  if (DR.tool !== 'select') return;                    // (the tools act on the click's release)
  const mk = drwMarkAt(sx, sy), d = mk ? null : drwDimAt(sx, sy), v = d || mk ? null : drwViewAt(sx, sy);
  DR.sel = mk ? mk.id : d ? d.id : null;
  if (mk) DR.drag = { kind: mk.kind, id: mk.id, x: sx, y: sy, moved: false };
  else if (d) DR.drag = { kind: 'dim', id: d.id, x: sx, y: sy, moved: false };
  else if (v) DR.drag = { kind: 'view', id: v.id, x: sx, y: sy, moved: false, at: v.at.slice(), had: D.views.find(x => x.id === v.id).at };
  emit('view'); renderDrw();
}
export function drwMove(e, sx, sy) {
  const D = app.drw; if (!D || !DR.cam) return;
  DR.mouse = { sx, sy, shift: e.shiftKey };
  const g = DR.drag;
  if (g && g.kind === 'pan') { DR.fitted = ''; DR.cam.x += sx - g.x; DR.cam.y += sy - g.y; g.x = sx; g.y = sy; emit('view'); return; }
  if (g && (g.kind === 'dim' || g.kind === 'view' || g.kind === 'note' || g.kind === 'balloon')) {
    const dx = (sx - g.x) / DR.cam.z, dy = (sy - g.y) / DR.cam.z;
    if (!g.moved) { if (Math.hypot(sx - g.x, sy - g.y) < 4) return; if (!editGate()) { DR.drag = null; return; } checkpoint(); g.moved = true; }
    if (g.kind === 'note' || g.kind === 'balloon') { const o = (g.kind === 'note' ? D.notes : D.balloons).find(x => x.id === g.id); if (o) { if (g.kind === 'note') o.at = [o.at[0] + dx, o.at[1] + dy]; else o.off = [o.off[0] + dx, o.off[1] + dy]; } g.x = sx; g.y = sy; emit('view'); return; }
    if (g.kind === 'view') { const v = D.views.find(x => x.id === g.id); v.at = [g.at[0] + dx, g.at[1] + dy]; if (D.tidy) { if (e.shiftKey) v.free = true; else delete v.free; } }
    else {
      const d = D.dims.find(x => x.id === g.id), geo = DR.drawn.dims.find(x => x.id === g.id);
      if (d && geo) {
        if (d.t === 'dia' || d.t === 'rad') { const q = drwMm(sx, sy), C = geo.g.centre; d.ang = Math.atan2(-(q[1] - C[1]), q[0] - C[0]) * 180 / Math.PI; d.off = Math.max(4, Math.hypot(q[0] - C[0], q[1] - C[1]) - geo.g.r); }
        else if (d.t === 'ang') { const q = drwMm(sx, sy); d.off = Math.max(4, Math.hypot(q[0] - geo.g.X[0], q[1] - geo.g.X[1])); }
        else { const dir = d.t === 'ext' ? (d.axis === 'x' ? 'h' : 'v') : d.dir; if (dir === 'h') d.off += dy; else if (dir === 'v') d.off += dx; else { const P = geo.g.P, Q = geo.g.Q, len = Math.hypot(Q[0] - P[0], Q[1] - P[1]) || 1; d.off += dx * (-(Q[1] - P[1]) / len) + dy * ((Q[0] - P[0]) / len); } g.x = sx; g.y = sy; }
      }
    }
    emit('view'); return;
  }
  if (DR.tool === 'dim' || DR.tool === 'balloon' || (DR.tool === 'note' && !DR.noteTip)) { const s = DR.tool === 'dim' && DR.pick && DR.pick2 ? null : drwSnap(sx, sy); DR.hover = s && !s.no && !(DR.tool === 'dim' && DR.pick && s.kind === 'edge' && !s.at) ? s : null; emit('view'); }
  else if (DR.tool === 'ang') { DR.hover = DR.lines.length < 2 ? drwLineAt(sx, sy) : null; emit('view'); }
  else if (DR.tool === 'section' || DR.tool === 'detail') emit('view');
}
export async function drwUp(e, sx, sy) {
  const D = app.drw, g = DR.drag; DR.drag = null;
  if (!D) return;
  if (g && g.kind === 'view' && g.moved && D.tidy) {
    // (kept where it stands, in line; one that could not go that way is as it was, and no step for Undo)
    const v = D.views.find(x => x.id === g.id), at = layoutOf(D, DR.data).views.find(x => x.id === g.id).at.map(x => +x.toFixed(3));
    if (!v.free && Math.hypot(at[0] - g.at[0], at[1] - g.at[1]) < 0.01) { if (g.had) v.at = g.had; else delete v.at; app.history.pop(); emit('history'); emit('view'); return; }
    v.at = at;
  }
  if (g && g.kind !== 'pan' && g.moved) { changed(); return; }
  if (g) return;
  if (e.button !== 0) return;
  const L = DR.drawn && DR.drawn.layout;
  if (DR.tool === 'note') {
    // a first click on a corner or a round edge: the leader's point, then a second where the text goes; elsewhere,
    // the text there with no leader
    const q = drwMm(sx, sy);
    if (!DR.noteTip) {
      const sn = drwSnap(sx, sy);
      if (sn) { DR.noteTip = sn; toast('Now click where the note’s text goes'); emit('view'); return; }
    }
    if (!editGate()) { DR.noteTip = null; return; }
    const text = await askNote(''), tip = DR.noteTip; DR.noteTip = null;
    if (text === null || !text.trim() || app.drw !== D) { emit('view'); return; }
    const refs = tip ? await drwRefs([tip]) : [null];
    checkpoint();
    D.notes.push(Object.assign({ id: sketchId('n'), text: text.slice(0, 400), at: q.map(v => +v.toFixed(3)) }, tip && refs[0] ? { view: tip.view, a: refs[0] } : {}));
    changed(); return;
  }
  if (DR.tool === 'balloon') {
    const sn = drwSnap(sx, sy);
    if (!sn) { toast('Click a corner or a round edge of a part in a view: its balloon gives its item in the bill of materials'); return; }
    if (!editGate()) return;
    const refs = await drwRefs([sn]);
    if (!refs[0]) { toast('That part could not be held to', true); return; }
    checkpoint();
    D.balloons.push({ id: sketchId('b'), view: sn.view, a: refs[0], off: [12, -12] });
    if (!D.bom) { D.bom = DR.listAsk = true; toast('The bill of materials is shown on this sheet: untick it in the panel to take it off'); }
    changed(); return;
  }
  if (DR.tool === 'section') {
    const v = drwViewAt(sx, sy, true);
    if (!v) { toast('Click in the front, top or right view (or another square-on view) where the section cuts it'); return; }
    if (!editGate()) return;
    const lv = secLevel(e.shiftKey), sq = drwSectionSnap(v, drwMm(sx, sy), lv);
    checkpoint();
    D.views.push({ id: sketchId('v'), dir: 'section', of: v.id, axis: lv ? 'h' : 'v', pos: +sq[2].toFixed(6), label: nextLetter(D) });
    setDrwTool('select'); DR.key = ''; changed(); return;
  }
  if (DR.tool === 'detail') {
    const q = drwMm(sx, sy);
    if (!DR.detailC) { const v = drwViewAt(sx, sy); if (!v || v.dir === 'detail') { toast('Click in a view where the detail’s middle goes'); return; } DR.detailC = { view: v.id, sheet: q }; emit('view'); return; }
    const v = L.views.find(x => x.id === DR.detailC.view), C = sheetToView(v, DR.detailC.sheet), r = Math.hypot(q[0] - DR.detailC.sheet[0], q[1] - DR.detailC.sheet[1]) / v.s;
    DR.detailC = null;
    if (!(r > 0.05) || !editGate()) { emit('view'); return; }
    checkpoint();
    D.views.push({ id: sketchId('v'), dir: 'detail', of: v.id, c: C.map(x => +x.toFixed(6)), r: +r.toFixed(6), k: 2, label: nextLetter(D) });
    setDrwTool('select'); changed(); return;
  }
  if (DR.tool === 'ang') {
    if (DR.lines.length < 2) {
      const l = drwLineAt(sx, sy);
      if (!l) { toast('Click a straight line of a view'); return; }
      if (!l.corners[0] || !l.corners[1]) { toast('That line does not end at corners of the model: choose one that does'); return; }
      if (DR.lines.length && l.view !== DR.lines[0].view) { toast('Both lines are in one view'); return; }
      DR.lines.push(l); emit('view'); return;
    }
    if (!editGate()) return;
    const refs = await drwRefs([...DR.lines[0].corners, ...DR.lines[1].corners]);
    if (refs.some(r => !r)) { toast('Those lines could not be held to', true); DR.lines = []; emit('view'); return; }
    const dim = { id: sketchId('q'), view: DR.lines[0].view, t: 'ang', off: 15, a: refs[0], b: refs[1], c: refs[2], d: refs[3] };
    const got = { a: { pt: DR.lines[0].corners[0].w }, b: { pt: DR.lines[0].corners[1].w }, c: { pt: DR.lines[1].corners[0].w }, d: { pt: DR.lines[1].corners[1].w } }, g0 = dimGeom(L, dim, got);
    if (!g0) { toast('The two lines are parallel: there is no angle between them', true); DR.lines = []; emit('view'); return; }
    const q = drwMm(sx, sy); dim.off = Math.max(4, Math.hypot(q[0] - g0.X[0], q[1] - g0.X[1]));
    checkpoint(); D.dims.push(dim); DR.lines = []; changed(); return;
  }
  if (DR.tool !== 'dim') return;
  if (DR.pick && DR.pick2) {
    // the third click places it
    const d = drwPlacing({ sx, sy, shift: e.shiftKey });
    if (!d || !editGate()) return;
    const refs = await drwRefs([DR.pick, DR.pick2]);
    if (!refs[0] || !refs[1]) { toast('Those corners could not be held to', true); DR.pick = DR.pick2 = null; emit('view'); return; }
    checkpoint();
    D.dims.push({ id: sketchId('q'), view: d.view, t: 'lin', dir: d.dir, off: d.off, a: refs[0], b: refs[1] });
    DR.pick = DR.pick2 = null; changed(); return;
  }
  const s = drwSnap(sx, sy);
  if (s && s.no) { toast(DRW_NO[s.no]); return; }
  if (!s) { toast(DR.pick ? 'Click a second corner or centre in the same view, or Esc to start again' : 'Click a corner or a centre of a view, then another, then where the dimension goes; or click a circle for its diameter, an arc for its radius'); return; }
  if (s.kind === 'edge' && !s.at && !DR.pick) {
    if (!editGate()) return;
    const refs = await drwRefs([s]);
    if (!refs[0]) { toast('That circle could not be held to', true); return; }
    const v = L.views.find(x => x.id === s.view), C = L.toSheet(v, framePoint(v.F, s.w)), q = drwMm(sx, sy);
    checkpoint();
    D.dims.push({ id: sketchId('q'), view: s.view, t: s.full ? 'dia' : 'rad', ang: Math.atan2(-(q[1] - C[1]), q[0] - C[0]) * 180 / Math.PI, off: 8, a: refs[0] });
    changed(); return;
  }
  if (s.kind !== 'vertex' && !s.at) { toast('A length goes from corner to corner, or to a centre: click a second one, or Esc to start again'); return; }
  if (!DR.pick) DR.pick = s;
  else if (s.view !== DR.pick.view) toast('Both ends are in one view');
  else {
    // (two of them one behind the other in this view have no length between them here)
    const F = L.views.find(x => x.id === s.view).F, a = framePoint(F, s.w), c = framePoint(F, DR.pick.w);
    if (Math.hypot(a[0] - c[0], a[1] - c[1]) > 1e-6) DR.pick2 = s;
  }
  emit('view');
}
export function drwWheel(sx, sy, f) { if (!DR.cam) return; DR.fitted = ''; const z = Math.max(0.3, Math.min(40, DR.cam.z / f)), q = drwMm(sx, sy); DR.cam.z = z; DR.cam.x = sx - q[0] * z; DR.cam.y = sy - q[1] * z; emit('view'); }
export function drwKey(k) {
  const D = app.drw; if (!D) return false;
  if (k === 'escape') { if (DR.pick || DR.pick2 || DR.lines.length || DR.detailC || DR.noteTip) { DR.pick = DR.pick2 = DR.detailC = DR.noteTip = null; DR.lines = []; } else if (DR.tool !== 'select') setDrwTool('select'); else DR.sel = null; emit('view'); renderDrw(); return true; }
  if ((k === 'delete' || k === 'backspace') && DR.sel) { deleteDim(DR.sel); return true; }
  if (k === 'd') { setDrwTool('dim'); return true; }
  if (k === 'f') { fitSheet(); emit('view'); return true; }
  return false;
}
const SEC_SAYS = 'Click in a view where the section cuts it. Shift: the other way';
const DRW_ACTS = ['overall', 'fit', 'pdf', 'dxf'];             // (the bar's buttons that do something at once)
export function setDrwTool(t) { DR.tool = t; DR.pick = DR.pick2 = DR.hover = DR.detailC = DR.noteTip = null; DR.lines = []; for (const b of document.querySelectorAll('#drwBar [data-drw]')) { b.classList.toggle('on', b.dataset.drw === t); if (!DRW_ACTS.includes(b.dataset.drw)) b.setAttribute('aria-pressed', String(b.dataset.drw === t)); } secChoice(); if (t === 'section') toast(SEC_SAYS); else toastOff(SEC_SAYS); emit('view'); }
/* a dimension, a note or a balloon taken off the sheet */
export function deleteDim(id) { const D = app.drw; if (!D || !editGate()) return; checkpoint(); D.dims = D.dims.filter(d => d.id !== id); D.notes = D.notes.filter(d => d.id !== id); D.balloons = D.balloons.filter(d => d.id !== id); if (DR.sel === id) DR.sel = null; changed(); }
/* a note's words, typed in the page's own window (Return starts a new line): the text, or null if it was left */
let noteSaid = null;
function askNote(text) {
  const d = document.getElementById('noteDialog'), t = document.getElementById('noteText');
  t.value = text; d.returnValue = '';
  document.getElementById('noteOk').textContent = text ? 'Change' : 'Put it on the sheet';
  d.showModal(); t.focus(); t.setSelectionRange(text.length, text.length);
  return new Promise(res => { noteSaid = res; });
}
function wireNote() {
  const d = document.getElementById('noteDialog');
  document.getElementById('noteOk').addEventListener('click', () => d.close('ok'));
  document.getElementById('noteCancel').addEventListener('click', () => d.close(''));
  document.getElementById('noteText').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); d.close('ok'); } });
  d.addEventListener('close', () => { const said = noteSaid; noteSaid = null; if (said) said(d.returnValue === 'ok' ? document.getElementById('noteText').value.trimEnd() : null); });
}
/* a note's text changed (asked for); empty takes it away */
export async function editNote(id, text) {
  const D = app.drw, n = D && D.notes.find(x => x.id === id);
  if (!n || !editGate()) return false;
  const t = text !== undefined ? text : await askNote(n.text);
  if (t === null || t === n.text || app.drw !== D) return false;
  checkpoint();
  if (!String(t).trim()) D.notes = D.notes.filter(x => x.id !== id); else n.text = String(t).slice(0, 400);
  changed();
  return true;
}
/* a dimension's tolerance and the text before and after it */
export function setTol(id, tol, pre, suf) {
  const D = app.drw, d = D && D.dims.find(x => x.id === id);
  if (!d) return false;
  const was = JSON.stringify(d), now = tolSet(JSON.parse(was), tol, pre, suf);
  if (JSON.stringify(now) === was) return true;            // (nothing in it changed: no step for Undo)
  if (!editGate()) return false;
  checkpoint();
  tolSet(d, tol, pre, suf);
  changed();
  return true;
}
function tolSet(d, tol, pre, suf) {
  if (tol && tol.k) d.tol = tol.k === 'fit' ? { k: 'fit', fit: String(tol.fit || '').trim().slice(0, 12) } : { k: tol.k, p: Math.abs(+tol.p || 0), m: Math.abs(+(tol.k === 'sym' ? tol.p : tol.m) || 0) }; else delete d.tol;
  if (d.tol && d.tol.k === 'fit' && !d.tol.fit) delete d.tol;
  if (pre !== undefined) { if (String(pre).trim()) d.pre = String(pre).trim().slice(0, 24); else delete d.pre; }
  if (suf !== undefined) { if (String(suf).trim()) d.suf = String(suf).trim().slice(0, 24); else delete d.suf; }
  return d;
}
/* a view taken off the sheet: with its sections and details, and the dimensions on any of them */
export function removeView(id) {
  const D = app.drw; if (!D) return;
  const gone = new Set([id]);
  for (let k = 0; k < 3; k++) for (const v of D.views) if (gone.has(v.of)) gone.add(v.id);
  D.views = D.views.filter(v => !gone.has(v.id)); D.dims = D.dims.filter(d => !gone.has(d.view));
}
/* the model's overall sizes, each once on the sheet: on the front view what it shows, the rest on the top or the right one */
export function addOverall() {
  const D = app.drw; if (!D || !DR.drawn || !editGate()) return;
  const vs = DR.drawn.layout.views, add = overallSizes(vs, sizesGiven(D, vs, DR.drawn.dims));
  if (!add.length) { toast(overallSizes(vs).length ? 'The overall sizes are on the sheet already' : 'Overall sizes go on a front, top or side view: tick one under Views'); return; }
  checkpoint();
  for (const x of add) D.dims.push({ id: sketchId('q'), view: x.view, t: 'ext', axis: x.axis, off: x.axis === 'x' ? 10 : -10 });
  changed();
}
/* ---------- the drawing's side panel ---------- */
const drwTyping = box => { const a = document.activeElement; return !!a && a.tagName === 'INPUT' && a.type === 'text' && box.contains(a); };
const drwPanelLater = () => setTimeout(() => { if (DR.later) renderDrw(); }, 0);
/* a note's row clicked: marked at once, the panel made again once a second click would no longer make a double-click (a
   dimension's tolerance, above the notes, goes then, and the row was moved from under the pointer by it) */
let noteTimer = 0;
function notePicked(id) {
  DR.sel = id; emit('view');
  for (const li of document.querySelectorAll('#drwSide li[data-note], #drwSide li[data-dim]')) li.classList.toggle('picked', li.dataset.note === id);
  clearTimeout(noteTimer); noteTimer = setTimeout(renderDrw, 600);
}
const DIM_KIND = { lin: '', ext: ', overall', dia: '', rad: '', ang: '' };
export function renderDrw() {
  const D = app.drw, box = document.getElementById('drwSide');
  if (!D || !box) return;
  // (a box being typed in, or the button being pressed, is not taken from under the person: made again once they are done)
  if (DR.panelOf === D && (DR.down || drwTyping(box))) { DR.later = true; return; }
  const had = box.contains(document.activeElement) ? document.activeElement : null, side = box.closest('.cad-side'), top = side ? side.scrollTop : 0;
  DR.later = false; DR.panelOf = D;
  const set = (fn, quiet) => { if (!editGate()) { renderDrw(); return; } checkpoint(); fn(); if (!quiet) { DR.key = ''; } changed(); };
  const sel = (id, label, options, value, onPick) => h('div', { class: 'cad-frow' }, h('label', { for: id }, label), h('select', { id, onchange: e => onPick(e.target.value) }, ...options.map(([v, t]) => h('option', Object.assign({ value: v }, String(v) === String(value) ? { selected: '' } : {}), t))));
  const txt = (key, label, from) => h('div', { class: 'cad-frow' }, h('label', { for: 'drw-' + key }, label), h('input', { type: 'text', placeholder: from || '', title: from ? 'From the part: type here to say something else' : '', id: 'drw-' + key, value: (D.title && D.title[key]) || '', spellcheck: 'false', maxlength: '120', onkeydown: e => e.stopPropagation(), onchange: e => set(() => { D.title = Object.assign({}, D.title); if (e.target.value.trim()) D.title[key] = e.target.value.trim(); else delete D.title[key]; }, true) }));
  const check = (id, label, on2, fn) => h('label', { class: 'cad-check' }, h('input', Object.assign({ type: 'checkbox', id, onchange: e => set(() => fn(e.target.checked), true) }, on2 ? { checked: '' } : {})), ' ' + label);
  const src = drwTab(D.of), sources = app.file.tabs.filter(t => t.kind !== 'drawing').map(t => [t.id, (t.kind === 'assembly' ? 'Assembly: ' : 'Part Studio: ') + t.name]);
  const parts = src && src.kind === 'studio' ? ((DR.partsOf && DR.partsOf.id === src.id ? DR.partsOf.list : []) || []) : [];
  const L = DR.drawn && DR.drawn.layout;
  const vname = vnameOf;
  const derived = D.views.filter(v => v.dir === 'section' || v.dir === 'detail');
  const sheetRow = h('div', { class: 'cad-frow cad-sheets' }, h('label', { for: 'drw-at' }, 'Sheet'),
    h('select', { id: 'drw-at', onchange: e => setSheet(+e.target.value) }, ...D.sheets.map((sh, k) => h('option', Object.assign({ value: k }, k === D.at ? { selected: '' } : {}), (k + 1) + '. ' + sh.name))),
    h('button', { type: 'button', class: 'cad-eye', id: 'drwSheetAdd', title: 'Add a sheet', 'aria-label': 'Add a sheet', 'data-icon': 'new', onclick: () => addSheet() }),
    h('button', { type: 'button', class: 'cad-eye', id: 'drwSheetName', title: 'Rename this sheet', 'aria-label': 'Rename this sheet', 'data-icon': 'pencil', onclick: () => { const v = prompt('Name of this sheet', D.sheets[D.at].name); if (v && v.trim()) set(() => { D.sheets[D.at].name = v.trim().slice(0, 60); }, true); } }),
    // (always there, so that no other button comes to stand where it was)
    h('button', Object.assign({ type: 'button', class: 'cad-eye', id: 'drwSheetDel', title: D.sheets.length > 1 ? 'Delete this sheet' : 'A drawing keeps at least one sheet', 'aria-label': 'Delete this sheet', 'data-icon': 'trash', onclick: () => deleteSheet() }, D.sheets.length > 1 ? {} : { disabled: '' })));
  // the dimension chosen: its tolerance, and text before and after it
  const dsel = D.dims.find(d => d.id === DR.sel), T = dsel && dsel.tol;
  const tolBox = dsel ? (() => {
    const kind = h('select', { id: 'drw-tolk', 'aria-label': 'Kind of tolerance', onchange: e => kindPicked(e.target.value) }, ...[['', 'None'], ['sym', '± one value'], ['dev', '+ and − values'], ['lim', 'Limits'], ['fit', 'Fit (as H7)']].map(([v, t]) => h('option', Object.assign({ value: v }, (T ? T.k : '') === v ? { selected: '' } : {}), t)));
    const inp = (id, label, val) => h('div', { class: 'cad-frow' }, h('label', { for: id }, label), h('input', { type: 'text', id, value: val === undefined || val === null ? '' : String(val), spellcheck: 'false', maxlength: '24', onkeydown: e => { e.stopPropagation(); if (e.key === 'Enter') apply(); }, onchange: () => apply() }));
    // (taken up on Return or on leaving a box, as well as by Apply; a value typed with None chosen says which kind it is)
    const g = id => document.getElementById(id).value.trim();
    const apply = () => {
      const p = g('drw-tolp'), m = g('drw-tolm'), fit = g('drw-tolf');
      if ([p, m].some(x => x && !Number.isFinite(+x))) { toast('A tolerance is a number of millimetres (or of degrees, on an angle), as 0.1', true); return; }
      let k = g('drw-tolk');
      if (!k && (+p || +m || fit)) { k = +m ? 'dev' : +p ? 'sym' : 'fit'; document.getElementById('drw-tolk').value = k; }
      setTol(dsel.id, k ? { k, p, m, fit } : null, g('drw-pre'), g('drw-suf'));
    };
    const kindPicked = k => {
      if (!k) { for (const id of ['drw-tolp', 'drw-tolm', 'drw-tolf']) document.getElementById(id).value = ''; apply(); return; }
      const want = k === 'fit' ? 'drw-tolf' : 'drw-tolp';
      if (g(want) || (k !== 'sym' && k !== 'fit' && g('drw-tolm'))) apply(); else document.getElementById(want).focus();
    };
    return [h('h2', { class: 'cad-shead' }, 'The dimension chosen'), h('div', { class: 'cad-frow' }, h('label', { for: 'drw-tolk' }, 'Tolerance'), kind),
      inp('drw-tolp', 'Plus (or ±)', T && T.k !== 'fit' ? T.p : ''), inp('drw-tolm', 'Minus', T && T.k !== 'fit' ? T.m : ''), inp('drw-tolf', 'Fit', T && T.k === 'fit' ? T.fit : ''),
      inp('drw-pre', 'Before it', dsel.pre || ''), inp('drw-suf', 'After it', dsel.suf || ''),
      h('div', { class: 'rt-actions' }, h('button', { type: 'button', class: 'rt-btn primary', id: 'drwTolApply', onclick: apply }, 'Apply'))];
  })() : [];
  const noteRows = D.notes.length ? h('ul', { class: 'cad-plist', id: 'drwNotes' }, ...D.notes.map(n => h('li', { class: 'cad-irow' + (DR.sel === n.id ? ' picked' : ''), 'data-note': n.id, title: 'Click to select; double-click to change; drag it on the sheet to move it', onclick: e => { if (e.target.closest('button')) return; notePicked(n.id); }, ondblclick: () => editNote(n.id) },
    h('span', { class: 'nm' }, n.text.split('\n')[0].slice(0, 40) + (n.a ? ' ↙' : '')), h('button', { type: 'button', class: 'cad-eye', title: 'Delete this note', 'aria-label': 'Delete this note', 'data-icon': 'trash', onclick: () => deleteDim(n.id) })))) : h('p', { class: 'cad-empty' }, 'Note puts text on the sheet: click a corner or a round edge first for a leader to it.');
  const rows = [sheetRow, h('h2', { class: 'cad-shead' }, 'This drawing'),
    sel('drw-of', 'Of', sources, D.of, v => set(() => { D.of = v; D.part = null; for (const sh of D.sheets) { sh.dims = sh.dims.filter(d => d.t === 'ext'); sh.balloons = []; sh.notes = sh.notes.map(n => { const { view, a, ...rest } = n; void view; void a; return rest; }); } })),
    src && src.kind === 'studio' ? sel('drw-part', 'Part', [['', 'All its parts'], ...parts], D.part || '', v => set(() => { D.part = v || null; for (const sh of D.sheets) { sh.dims = sh.dims.filter(d => d.t === 'ext' || !v || d.a.ref.part === v); sh.balloons = sh.balloons.filter(b => !v || b.a.ref.part === v); } })) : null,
    sel('drw-sheet', 'Sheet', Object.keys(SHEETS).map(k => [k, k + ' (' + SHEETS[k][0] + ' × ' + SHEETS[k][1] + ' mm)']), D.sheet, v => set(() => { D.sheet = v; for (const x of D.views) { delete x.at; delete x.free; } DR.cam = null; }, true)),
    sel('drw-scale', 'Scale', [[0, 'To fit' + (L && !D.scale ? ' (' + scaleText(L.s) + ')' : '')], ...[10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02].map(k => [k, scaleText(k)])], D.scale || 0, v => set(() => { D.scale = +v || 0; for (const x of D.views) { delete x.at; delete x.free; } }, true)),
    check('drw-hidden', 'Show hidden lines, dashed', D.hidden, v => { D.hidden = v; }),
    check('drw-marks', 'Centre marks on holes and round edges', D.marks, v => { D.marks = v; }),
    check('drw-bom', 'Bill of materials on this sheet', D.bom, v => { D.bom = v; DR.listAsk = v; if (!D.tidy) for (const x of D.views) delete x.at; }),
    h('h2', { class: 'cad-shead' }, 'Views'),
    h('div', { class: 'cad-drwviews' }, ...Object.keys(VIEW_DIRS).map(k => h('label', { class: 'cad-check' }, h('input', Object.assign({ type: 'checkbox', 'data-view': k, onchange: e => set(() => { if (e.target.checked) D.views.push({ id: sketchId('v'), dir: k }); else for (const v of D.views.filter(x => x.dir === k)) removeView(v.id); for (const x of D.views) if (VIEW_DIRS[x.dir]) { delete x.at; delete x.free; } }) }, D.views.some(v => v.dir === k) ? { checked: '' } : {})), ' ' + VIEW_DIRS[k].name))),
    derived.length ? h('ul', { class: 'cad-plist', id: 'drwDerived' }, ...derived.map(v => { const P = D.views.find(x => x.id === v.of); return h('li', { class: 'cad-irow', 'data-dview': v.id },
      h('span', { class: 'nm' }, vname(v) + ' · of the ' + (P ? vname(P).toLowerCase() : '?') + ' view'),
      v.dir === 'section' ? h('button', { type: 'button', class: 'cad-eye', title: 'Look from the other side', 'aria-label': 'Flip ' + vname(v), 'data-icon': 'flip', onclick: () => set(() => { if (v.flip) delete v.flip; else v.flip = true; }) }) : null,
      v.dir === 'detail' ? h('select', { class: 'cad-dk', 'aria-label': 'Scale of ' + vname(v) + ' against the sheet', onchange: e => set(() => { v.k = +e.target.value; delete v.at; }, true) }, ...[1.5, 2, 3, 4, 5, 10].map(k => h('option', Object.assign({ value: k }, k === v.k ? { selected: '' } : {}), '×' + k))) : null,
      h('button', { type: 'button', class: 'cad-eye', title: 'Take ' + vname(v) + ' off the sheet', 'aria-label': 'Delete ' + vname(v), 'data-icon': 'trash', onclick: () => set(() => removeView(v.id)) })); })) : h('p', { class: 'cad-empty' }, 'Section cuts a view along a line; Detail draws a circle of a view larger.'),
    h('h2', { class: 'cad-shead' }, 'Title block'), txt('title', 'Title'), txt('by', 'Drawn by'), txt('material', 'Material', allTidy(D) ? DR.material : ''), txt('number', 'Drawing no.'), txt('note', 'Note'),
    h('h2', { class: 'cad-shead' }, 'Dimensions (' + (n => D.dims.length - n + (n ? ', and ' + n + ' lost' : ''))(DR.drawn && DR.data ? D.dims.filter(d => !DR.drawn.dims.some(x => x.id === d.id)).length : 0) + ')'),
    D.dims.length ? h('ul', { class: 'cad-plist', id: 'drwDims' }, ...D.dims.map(d => { const g = DR.drawn && DR.drawn.dims.find(x => x.id === d.id), v = D.views.find(x => x.id === d.view); return h('li', { class: 'cad-irow' + (DR.sel === d.id ? ' picked' : '') + (g ? '' : ' hid'), 'data-dim': d.id, title: g ? 'Click to select; drag it on the sheet to move it' : 'What this held to is no longer on the model', onclick: e => { if (e.target.closest('button')) return; DR.sel = d.id; emit('view'); renderDrw(); } },
      h('span', { class: 'nm' }, (g ? dimSays(d, g) : 'lost' + (dimWas.has(d.id) ? ' (was ' + dimWas.get(d.id).text + ')' : '')) + ' · ' + (v ? vname(v) : '?') + DIM_KIND[d.t]), h('button', { type: 'button', class: 'cad-eye', title: 'Delete this dimension', 'aria-label': 'Delete this dimension', 'data-icon': 'trash', onclick: () => deleteDim(d.id) })); }))
      : h('p', { class: 'cad-empty' }, 'None yet. Click Dimension, then two corners or centres of a view and where it goes, or a circle or an arc. Overall sizes adds each view’s width and height.'),
    ...tolBox,
    h('h2', { class: 'cad-shead' }, 'Notes (' + D.notes.length + ')'), noteRows,
    D.balloons.length ? h('p', { class: 'rt-subsmall' }, D.balloons.length + (D.balloons.length === 1 ? ' balloon' : ' balloons') + ' on this sheet: drag one to move it, select it and press Delete to take it off.') : null];
  box.replaceChildren(...rows.filter(Boolean));
  if (had) { const same = had.id ? document.getElementById(had.id) : had.dataset.view ? box.querySelector('[data-view="' + had.dataset.view + '"]') : null; if (same) same.focus({ preventScroll: true }); }
  if (side) side.scrollTop = top;
  emit('icons', box);
}
/* the sheet as a PDF's or a DXF's bytes and its name (io/files.js makes the file, behind its gate) */
/* every sheet as it is written: the one open as it is shown, each other one's views and marks made for it */
async function drwPages() {
  const D = app.drw;
  if (!D || !DR.data) return null;
  const items = await drwItems(D), pages = [];
  if (!items) return null;
  for (let k = 0; k < D.sheets.length; k++) {
    const Dk = sheetOf(D, k);
    if (k === D.at) { await hiddenDone(D, DR.data); pages.push({ D: Dk, data: DR.data, opts: Object.assign(drwOpts(D), { picked: null }) }); continue; }
    const got = await kernelAsk('drawing', { items, views: kernelViews(Dk) });
    const data = { views: Object.fromEntries((got || []).map(g => [g.id, g])) }, m = await sheetMarks(Dk, items);
    if (Dk.bom) data.bomRows = m.bom;
    await hiddenAsk(Dk, data);
    pages.push({ D: Dk, data, opts: { located: m.located, date: drwToday(), source: drwSource(D), bom: m.bom, balloonNo: m.balloonNo, material: m.material, sheetNo: [k + 1, D.sheets.length] } });
  }
  return app.drw === D ? pages : null;
}
export async function drwPdf() { const D = app.drw, pages = await drwPages(); return pages ? { name: D.name, bytes: pdfOfSheets(pages), sheets: pages.length } : null; }
export async function drwDxf() { const D = app.drw, pages = await drwPages(); return pages ? { name: D.name, bytes: dxfOfSheets(pages), sheets: pages.length } : null; }
/* ---------- sheets ---------- */
export function setSheet(k) {
  const D = app.drw;
  if (!D || k === D.at || k < 0 || k >= D.sheets.length) return false;
  D.at = k; DR.key = ''; DR.cam = null; DR.sel = null; DR.data = null; setDrwTool('select');
  changed();
  return true;
}
export function addSheet() {
  const D = app.drw; if (!D || !editGate()) return null;
  if (D.sheets.length >= 20) { toast('A drawing has 20 sheets at most'); return null; }
  checkpoint();
  D.sheets.push(newSheet(D, D.sheets.length));
  D.at = D.sheets.length - 1; DR.key = ''; DR.cam = null; DR.sel = null; DR.data = null;
  changed();
  return D.at;
}
export async function deleteSheet() {
  const D = app.drw; if (!D || !editGate()) return false;
  if (D.sheets.length < 2) { toast('A drawing keeps at least one sheet'); return false; }
  const sh = D.sheets[D.at];
  if (!await askFirst('Delete “' + sh.name + '”?', 'Everything on it goes too. Undo brings it back.', 'Delete') || app.drw !== D || D.sheets[D.at] !== sh) return false;
  checkpoint();
  D.sheets.splice(D.at, 1); D.at = Math.max(0, D.at - 1); DR.key = ''; DR.cam = null; DR.sel = null; DR.data = null;
  changed();
  return true;
}
export function wireDrawing() {
  appHooks.cadDrwRegen = drwRegen;
  appHooks.cadSheet = c => drawDrw(c);
  on('tab', () => {
    // (Undo and Redo on the sheet that is open: its zoom, its tool and what is chosen stay; what was half made goes)
    const stay = !!app.drw && !!DR.cam && DR.camOf === drwPaper(), tool = stay ? DR.tool : 'select';
    if (!stay) { DR.cam = null; DR.sel = null; }
    else if (![...app.drw.dims, ...app.drw.notes, ...app.drw.balloons].some(x => x.id === DR.sel)) DR.sel = null;
    DR.pick = DR.pick2 = DR.detailC = DR.noteTip = DR.hover = null; DR.lines = []; DR.tool = tool;
    secChoice();
    if (!app.drw) return;
    DR.key = '';
    if (!stay) setDrwTool('select');
  });
  on('model', () => { if (app.drw) { const src = drwTab(app.drw.of); if (src && src.kind === 'studio') studioParts(src).then(ps => { if (!ps) return; const list = ps.map((p, i) => [p.id, partLook(src, p.id, i).name]); if (!DR.partsOf || DR.partsOf.id !== src.id || JSON.stringify(DR.partsOf.list) !== JSON.stringify(list)) { DR.partsOf = { id: src.id, list }; renderDrw(); } }); } });
  wireNote();
  // (Shift pressed or let go with the pointer still: the line of a section, or a dimension, as it would go now)
  for (const ev of ['keydown', 'keyup']) window.addEventListener(ev, e => { if (e.key === 'Shift' && app.drw && DR.mouse) { DR.mouse.shift = ev === 'keydown'; emit('view'); } });
  // (the panel left as it is while something in it is typed in or pressed, and made again after: renderDrw)
  const box = document.getElementById('drwSide');
  box.addEventListener('focusout', drwPanelLater);
  box.addEventListener('pointerdown', () => { DR.down = true; });
  for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, () => { if (DR.down) { DR.down = false; drwPanelLater(); } });
  const bar = document.getElementById('drwBar');
  if (bar) bar.addEventListener('click', e => { const b = e.target.closest('[data-drw]'); if (!b) return; const k = b.dataset.drw; if (k === 'overall') addOverall(); else if (k === 'fit') { fitSheet(); emit('view'); } else if (k === 'pdf') { if (appHooks.cadExportPdf) appHooks.cadExportPdf(); } else if (k === 'dxf') { if (appHooks.cadExportDxf) appHooks.cadExportDxf(); } else setDrwTool(k); });
}
