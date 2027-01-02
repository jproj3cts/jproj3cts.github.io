import { appHooks } from '../../../shared/core/app-hooks.js';
import { STD_PLANES, appliedCount, partLook } from '../core/doc.js';
import { addCons, addsNothing, clashWith, curveIsClosed, definedEnts, definedKnown, dimDir, dimMeasure, dragSketch, endNear, inside, entKeys, hpt, lineDir, sketchId, solveDim, solveSketch, tiedTo } from '../core/sketch.js';
import { alignedRectEnts, arc3, arcSweep, carryRegions, defaultRegionPts, centreArc, chamferCorner, circularPattern, distToEnt, dropEnts, entCross, dxfEnts, entOutline, extendEnt, filletCorner, imageCorners, linearPattern, mirrorEnts, offsetEnts, polygonEnts, rectEnts, regionAt, regionsOf, sideSilhouette, slotEnts, splitEnt, tangentArc, textFonts, textRings, transformEnts, trimEnt, withCorners } from '../core/sketch-tools.js';
import { evalExpr, fmtNum, typedExpr } from '../core/units.js';
import { toWorld } from '../engines/kernel.js';
import { CAD_ICONS, app, bindTab, closeMenus, changed, checkpoint, editGate, emit, isDark, on, regenDone, regenNow, stepBack, toast, toastOff } from './app.js';
import { rowMenu } from './panel.js';
import { V, animateTo, behindFace, cornerView, editedEdges, fit, normalTo, pickAt, project, pxToMm, qrot, rayAt, rayPlane, redraw, viewNow } from './view3d.js';
import { kernelAsk } from '../page/kernel.js';
import { h } from '../../../shared/ui/dom.js';
import { chooseFile } from '../../../shared/io/my-files.js';

/* ==========================================================================
   The sketcher, and the overlay it shares with the model view: the standard and datum planes, every visible
   sketch (its regions lit when they can be chosen), and the sketch being edited, all drawn on a 2D canvas over the
   3D view through the view's camera.
   Editing a sketch: the view turns normal to its plane; the tools draw lines (chained), rectangles (corner or
   centre), circles, arcs (three-point or tangent), slots, polygons and points, inferring constraints as they go
   (coincident, on a curve, a line's middle, horizontal, vertical, tangent, perpendicular: shown as glyphs by the
   pointer). Constraints are added to what is selected from the bar; the dimension tool measures a line, the
   distance between points, a point from a line, a radius or diameter, or an angle, and takes a value or an
   expression typed in place. Free shapes are blue, fully defined ones white (black in the light theme), and the hint
   line says in words which the sketch is. Dragging a point or a shape solves
   the sketch as it moves. Trim, fillet, offset, mirror, Use (model edges projected) and construction too.
   The model is inferred from as well: a point drawn on one of its corners or edges is held there (the corner or
   edge comes into the sketch as a fixed construction shape, as Use would bring it). While a shape is drawn its
   size shows by the pointer, and a size typed then makes it that size (TYPED: which sizes each tool takes); a number
   typed straight after a line, circle or arc dimensions it.
   ========================================================================== */
export const SK = { tool: 'select', draft: null, sel: [], hover: null, uv: null, snap: null, constr: false, undo: [], redoStack: [], clip: null, defined: new Set(), drag: null, box: null, polySides: 6, filletR: '2', chamferD: '2', offsetD: '2', dimInput: null, model: null, last: [], lineK: false, variant: {} };
const SNAP_PX = 10, ON_PX = 8;
/* how far off, on the screen, a point may be for the pointer to be held level with it or straight above it: about as far
   as the eye still sees two points as in line without a ruler. The origin is held to from anywhere: level with it, or
   straight above it, is on the sketch's own axes, which shapes are set out about however big they are */
const TIE_PX = 150;
/* ---------- the sketch being edited ---------- */
const S = () => app.sketch;
const ents = () => S().f.ents;
const entById = id => ents().find(e => e.id === id);
export const toScreen = uv => project(toWorld(S().F, uv));
const uvAt = (sx, sy) => rayPlane(rayAt(sx, sy), S().F);
/* ---------- starting and ending ---------- */
/* f: the sketch; left: one that was cancelled, taken up again with its own undo and redo */
export async function startSketch(f, at, isNew, left) {
  app.sel = []; app.hover = null; emit('sel');
  app.sketch = { f: JSON.parse(JSON.stringify(f)), at, isNew, F: null, orig: left ? left.orig : JSON.stringify(f) };
  // (a sketch with shapes in it is opened to be looked at and changed: a careless click there draws nothing)
  Object.assign(SK, { tool: f.ents.length ? 'select' : 'line', draft: null, sel: [], hover: null, undo: left ? left.undo : [], redoStack: left ? left.redo : [], redoWas: [], onLabel: null, constr: false, drag: null, box: null, model: null, last: [], dimPick: null, dimTwo: null, dropOn: null, lineK: false });
  // the plane's frame: a standard plane's at once; a face's or a datum plane's from the kernel
  let F = f.plane && f.plane.std ? STD_PLANES[f.plane.std] : null;
  const out = await regenNow();
  if (!F) F = out && out.preview && out.preview.frame;
  if (!F) { const why = out && out.preview && out.preview.rep && out.preview.rep.error; toast('The sketch’s plane is not there' + (why ? ': ' + why : ''), true); app.sketch = null; emit('sketch'); regenNow(); return false; }
  app.sketch.F = F;
  // (how the view stood, put back if the sketch is cancelled)
  app.sketch.view = viewNow();
  normalTo(F);
  resolve();
  emit('sketch');
  sketchBar();
  // (which plane or face it took, where one lies over another)
  if (isNew && !left) toast('Sketching on ' + planeWords(f.plane));
  return true;
}
/* a plane or a flat face of the model, as chosen for a feature, in words */
export function planeWords(ref) {
  if (ref.std) return 'the ' + STD_PLANES[ref.std].name + ' plane';
  if (ref.feature) { const f = app.doc.features.find(x => x.id === ref.feature); return f ? f.name : 'a plane that is not there'; }
  const ps = app.result ? app.result.parts : [], i = ps.findIndex(p => p.id === ref.part);
  return 'a face' + (i >= 0 ? ' of ' + partLook(app.doc, ref.part, i).name : '');
}
/* the holes of the face sketched on that lie inside what was drawn (round edges of the model in the sketch's
   plane, wholly inside a region and touching no shape): brought into the sketch as Use would bring them, so the
   region round each is its own and an extrude of the shape leaves the holes open */
function useHoles() {
  const f = S().f, M = modelGeom(), own = f.ents.filter(e => !e.k && e.t !== 'point');
  if (!own.length) return 0;
  const R = regionsOf(f.ents);
  let n = 0;
  for (const g of M.edges) {
    if (g.t !== 'circle' || g.off > 1e-6 || !regionAt(R, g.c)) continue;
    if (f.ents.some(e => e.t === 'circle' && Math.hypot(e.c[0] - g.c[0], e.c[1] - g.c[1]) < 1e-6 && Math.abs(e.r - g.r) < 1e-6)) continue;
    // clear of every shape drawn: the whole circle inside one region
    if (own.some(e => distToEnt(e, g.c) <= g.r + 1e-9)) continue;
    refEnt(g, true); n++;
  }
  return n;
}
export function finishSketch() {
  const s = S();
  if (!s) return;
  const lost = cancelDraft(), holes = s.f.plane && s.f.plane.kind === 'face' ? useHoles() : 0;
  srcsBack(s.f);
  // (nothing drawn or changed by hand: no step to undo. A variable changed since is taken up without one, as the solids take it)
  const was = s.isNew ? null : app.doc.features[s.at], same = !!was && !holes && sameNumbers(was, s.f), step = !was || !!holes || (SK.undo.length > 0 && !same);
  toast(s.f.name + ' finished' + (same ? ': nothing in it was changed' : '') + (lost ? '. ' + lost : '') + (!holes ? '' : '. ' + (holes === 1 ? 'A hole of the face is' : holes + ' holes of the face are') + ' inside what you drew: brought into the sketch, so an extrude leaves ' + (holes === 1 ? 'it' : 'them') + ' open (delete ' + (holes === 1 ? 'it' : 'them') + ' from the sketch to fill ' + (holes === 1 ? 'it' : 'them') + ')'));
  viewBack(s);
  if (same) { app.sketch = null; emit('sketch'); sketchBar(); regenNow(); return; }
  if (step) checkpoint();
  if (s.isNew) app.doc.features.splice(s.at, 0, s.f);
  else { carryRegions(app.doc, s.f.id, app.doc.features[s.at].ents, s.f.ents); app.doc.features[s.at] = s.f; }
  if (app.doc.rollback !== null && s.isNew) app.doc.rollback = Math.min(app.doc.features.length, app.doc.rollback + 1);
  if (app.doc.rollback !== null && app.doc.rollback >= app.doc.features.length) app.doc.rollback = null;
  app.sketch = null;
  emit('sketch'); sketchBar();
  changed();
}
/* Finish puts the view back as it stood before the sketch was opened, so that what is made of it next shows its depth. A
   view turned away from the sketch by hand is left. The first sketch of a document, drawn from a view that was flat on
   its plane, ends in a view from a corner; a new sketch too big for the view it goes back to is fitted in it */
function viewBack(s) {
  const was = s.view, n = s.F.n, square = q => { const z = qrot(q, [0, 0, 1]); return Math.abs(z[0] * n[0] + z[1] * n[1] + z[2] * n[2]) > 1 - 1e-6; };
  if (!was || !square(viewNow().q)) return;
  if (s.isNew && square(was.q) && !(app.result && app.result.parts.length)) { fit(false, cornerView(n)); return; }
  const x = qrot(was.q, [1, 0, 0]), y = qrot(was.q, [0, 1, 0]), off = (p, a) => Math.abs((p[0] - was.target[0]) * a[0] + (p[1] - was.target[1]) * a[1] + (p[2] - was.target[2]) * a[2]);
  if (s.isNew && s.f.ents.some(e => entOutline(e, 24).some(uv => { const p = toWorld(s.F, uv); return off(p, y) > was.hh || off(p, x) > was.hh * V.w / Math.max(1, V.h); }))) fit(false, was.q);
  else animateTo(was.q, was.target, was.hh);
}
export function cancelSketch() {
  const s = S();
  if (!s) return;
  if (s.view) animateTo(s.view.q, s.view.target, s.view.hh);
  if (SK.dimInput) dimInputClose(true);
  cancelDraft();
  // what was changed in it is one step of the Part Studio's undo: taken back, the sketch is open again as it was left
  if (SK.undo.length) {
    const left = { orig: s.orig, undo: SK.undo, redo: SK.redoStack }, text = JSON.stringify(s.f), tab = app.file.active;
    stepBack(() => {
      if (app.editing && appHooks.cadCloseDialog) appHooks.cadCloseDialog();
      if (app.file.active !== tab && app.file.tabs.some(t => t.id === tab)) { app.file.active = tab; bindTab(); emit('tab'); }
      startSketch(JSON.parse(text), s.at, s.isNew, left);
    }, 'cancel ' + s.f.name);
    toast(s.isNew ? s.f.name + ' is cancelled. Undo (Ctrl+Z) brings it back' : s.f.name + ' is as it was before you opened it. Undo (Ctrl+Z) brings back what you changed');
  }
  app.sketch = null;
  emit('sketch'); sketchBar();
  regenNow();
}
/* the dimensions that use the Variables table given its values as they are now; true if any changed */
function takeVars(f) {
  const vars = app.result && app.result.vars;
  let any = false;
  if (vars) for (const d of f.dims) {
    if (typeof d.x !== 'string' || !d.x.includes('#')) continue;
    try { const v = evalExpr(d.x, vars, d.t === 'ang' ? 'ang' : 'len'), w = d.t === 'ang' ? v : Math.abs(v); if (Math.abs(w - d.v) > 1e-12) { d.v = w; any = true; } } catch (err) { /* a variable gone: its last value stays (the feature list says why) */ }
  }
  return any;
}
/* the sketch solved again, and which shapes are fully defined */
export function resolve() {
  const f = S().f;
  SK.lit = null;
  srcsBack(f);
  takeVars(f);
  solveSketch(f.ents, f.cons, f.dims, null, { iters: 80 });
  // (what was said of a dimension goes when it does: undone, or deleted)
  if (SK.dimSaid && !f.dims.some(x => x.id === SK.dimSaid.id)) { toastOff(SK.dimSaid.text); SK.dimSaid = null; }
  SK.defined = definedEnts(f.ents, f.cons, f.dims);
  // a chain of lines carries on from where its last line ends now (a dimension typed may have moved it)
  const d = SK.draft;
  if (d && d.chainFrom && entById(d.chainFrom.e)) { const q = hpt(new Map(f.ents.map(e => [e.id, e])), d.chainFrom).slice(); d.pts = [q]; d.snaps = [{ p: q }]; }
  redraw(); drawOverlay(); sketchHint();
}
/* a tool is part-way: its next step shows even to someone who has closed the hint line (ui/boot.js) */
export const partWay = () => !!(SK.draft || SK.dimPick || SK.dimInput);
/* the hint line in a sketch: what the mouse does with the tool in hand, and whether anything can still move */
function sketchHint() {
  const el = document.getElementById('hint');
  if (!el || !S()) return;
  const n = ents().length, free = ents().filter(e => !SK.defined.has(e.id)).length;
  const state = !n ? '' : !definedKnown(ents(), S().f.cons, S().f.dims) ? 'Too many shapes to work out whether the sketch is fully defined · ' : free ? 'Not fully defined: blue can still move · ' : 'Fully defined: nothing in it can move · ';
  const says = SK.tool === 'line' && SK.lineK ? TOOL_SAYS.cline : TOOL_SAYS[SK.tool];
  const many = SK.sel.length;
  el.textContent = SK.tool === 'select' ? (many && SK.selDone ? 'Done. The next click chooses afresh · Shift+click: add to what is chosen · Right-click: menu · Delete: remove' : many ? many + ' chosen: click more to add them, one again to let it go, or nothing to let all go · Right-click: menu · Delete: remove' : state + 'Click: choose, each click one more · Drag: move what is blue · Right-click: menu · D: dimension · Double-click a dimension to change it')
    : SK.tool === 'dim' && (SK.dimPick || SK.dimInput) ? dimStepSays()
    : state + (says ? says + ' · ' : '') + (TOOL_STEPS[SK.tool] ? (TYPED[SK.tool] ? 'Type a size as you go (Enter) · ' : '') + 'Shift: nothing inferred · Right-click or Esc: stop · D: dimension'
      : 'Right-click or Esc: back to Select · Double-click a dimension to change it');
}
/* what each tool wants clicked, for the hint */
const TOOL_SAYS = {
  dim: 'Click a circle or an arc for its size, a line for its length, or two things for what is between them; then click where the value goes, and type it',
  line: 'Click each corner in turn', cline: 'Click the two ends of the centre line', mline: 'Click its middle, then an end',
  rect: 'Click a corner, then the opposite one', crect: 'Click its centre, then a corner', arect: 'Click the two ends of a side, then how far across', slot: 'Click the middles of its two round ends, then how wide',
  circle: 'Click its centre, then a point on it', circle3: 'Click three points on it', ellipse: 'Click its centre, the end of one half-width, then the other',
  arc3: 'Click its two ends, then a point on it', tarc: 'Click the end of a line or an arc, then where the arc ends', carc: 'Click its centre, its start, then its end',
  polygon: 'Click its centre, then a corner', cpolygon: 'Click its centre, then the middle of a side', spline: 'Click the points it goes through; right-click or Enter ends it', bezier: 'Click its start, the points that steer it, then its end; right-click or Enter ends it',
  conic: 'Click its two ends, then the point that steers it', point: 'Click where each point goes', text: 'Click where the text starts',
  use: 'Click an edge of the model to bring it into the sketch', usex: 'Click a part that the sketch’s plane cuts through: its outline there comes in', silh: 'Click a curved face of the model: its outline comes in', pierce: 'Click an edge of the model that goes through the sketch’s plane: a point comes in there',
  trim: 'Click the piece of a shape to take away', extend: 'Click a line near the end to carry on', split: 'Click a line or an arc where to cut it in two',
  fillet: 'Click a corner where two lines meet (the radius is on the bar above)', chamfer: 'Click a corner where two lines meet (the distance is on the bar above)',
  mirror: 'Click the shapes to mirror, then the panel’s Mirror line box, then the line', lpat: 'Click the shapes to copy, or drag a box round them, and type the steps in the panel', cpat: 'Click the shapes to copy, or drag a box round them, and type what they go round in the panel', transform: 'Click the shapes to move, or drag a box round them, and type how far in the panel',
};
/* ---------- the sketch's own undo and redo: the shapes, constraints and dimensions before each change ---------- */
const stateNow = () => JSON.stringify({ ents: ents(), cons: S().f.cons, dims: S().f.dims });
function keep() { SK.undo.push(stateNow()); if (SK.undo.length > 200) SK.undo.shift(); SK.redoWas = SK.redoStack.splice(0); emit('history'); }
/* the last keep() taken back, when nothing came of the change (what could be redone still can be) */
function unkeep() { SK.undo.pop(); SK.redoStack.push(...(SK.redoWas || []).splice(0)); emit('history'); }
/* the last keep() taken back, and the sketch with it */
function dropStep() { if (SK.undo.length) Object.assign(S().f, JSON.parse(SK.undo[SK.undo.length - 1])); unkeep(); }
/* two states of a sketch the same but for the solver's last figures */
function sameNumbers(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-5;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return a === b;
  const k = Object.keys(a);
  return k.length === Object.keys(b).length && k.every(x => sameNumbers(a[x], b[x]));
}
function sketchStep(from, onto) {
  // a dimension whose value is still being asked for is the last thing done: it goes
  if (SK.dimInput && SK.dimInput.isNew && from === SK.undo) { dimInputClose(true); return true; }
  dimInputClose(!!SK.dimInput && SK.dimInput.isNew); typeClose();
  if (!from.length) return false;
  onto.push(stateNow());
  Object.assign(S().f, JSON.parse(from.pop()));
  SK.sel = []; SK.last = []; dimDrop();
  // (what is being drawn stays, unless it starts from something no longer there)
  const has = id => !id || id === 'origin' || !!entById(id), d = SK.draft;
  if (d && !(has(d.chainFrom && d.chainFrom.e) && d.snaps.every(x => has(x.ref && x.ref.e) && has(x.on) && (x.ix || []).every(o => has(o.e))))) SK.draft = null;
  if (SK.mirror && !has(SK.mirror.line)) SK.mirror.line = null;
  resolve(); mirrorPanel(); emit('history');
  return true;
}
export function sketchUndo() { return sketchStep(SK.undo, SK.redoStack); }
export function sketchRedo() { return sketchStep(SK.redoStack, SK.undo); }
/* ---------- inference: what the pointer is near ---------- */
function snapPoints() {
  const out = [{ r: { e: 'origin' }, p: [0, 0] }];
  for (const e of ents()) {
    for (const k of entKeys(e)) out.push({ r: { e: e.id, k }, p: hpt(new Map([[e.id, e]]), { e: e.id, k }) });
    if (e.t === 'line') out.push({ r: { e: e.id, k: 'm' }, p: [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2], mid: true });
  }
  return out;
}
/* ---------- the model, as the sketch sees it: its corners and edges flattened onto the sketch's plane ---------- */
function edgeShape(P) {
  const pts = [];
  for (const q of P) if (!pts.length || Math.hypot(q[0] - pts[pts.length - 1][0], q[1] - pts[pts.length - 1][1]) > 1e-7) pts.push(q);
  if (pts.length < 2) return null;                       // an edge seen end on
  const a = pts[0], b = pts[pts.length - 1], closed = Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6, n = pts.length;
  let size = 0; for (const q of pts) size = Math.max(size, Math.hypot(q[0] - a[0], q[1] - a[1]));
  if (size < 1e-6) return null;
  if (!closed) { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L > 1e-6 && pts.every(q => Math.abs((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / L < 1e-6 * Math.max(1, L))) return { t: 'line', a, b }; }
  if (n >= 4) {
    // a circle through three of its points, if every point is on it
    const p = a, q = pts[closed ? Math.floor(n / 3) : Math.floor(n / 2)], r = closed ? pts[Math.floor(2 * n / 3)] : b;
    const D = 2 * (p[0] * (q[1] - r[1]) + q[0] * (r[1] - p[1]) + r[0] * (p[1] - q[1]));
    if (Math.abs(D) > 1e-9) {
      const pp = p[0] * p[0] + p[1] * p[1], qq = q[0] * q[0] + q[1] * q[1], rr = r[0] * r[0] + r[1] * r[1];
      const c = [(pp * (q[1] - r[1]) + qq * (r[1] - p[1]) + rr * (p[1] - q[1])) / D, (pp * (r[0] - q[0]) + qq * (p[0] - r[0]) + rr * (q[0] - p[0])) / D], R = Math.hypot(p[0] - c[0], p[1] - c[1]);
      if (pts.every(z => Math.abs(Math.hypot(z[0] - c[0], z[1] - c[1]) - R) < 1e-5 * Math.max(1, R))) {
        if (closed) return { t: 'circle', c, r: R };
        const ang = z => Math.atan2(z[1] - c[1], z[0] - c[0]) * 180 / Math.PI, m360 = v => ((v % 360) + 360) % 360;
        let a0 = ang(a), a1 = ang(b);
        if (m360(ang(q) - a0) > m360(a1 - a0)) [a0, a1] = [a1, a0];
        return { t: 'arc', c, r: R, a0, a1 };
      }
    }
  }
  return { t: 'poly', pts };
}
export function modelGeom() {
  const s = S();
  if (!s || !s.F) return { pts: [], edges: [] };
  if (SK.model && SK.model.n === app.regenCount && SK.model.parts === V.parts.size) return SK.model;
  const F = s.F, to = (A, i) => { const d = [A[i] - F.o[0], A[i + 1] - F.o[1], A[i + 2] - F.o[2]]; return [d[0] * F.x[0] + d[1] * F.x[1] + d[2] * F.x[2], d[0] * F.y[0] + d[1] * F.y[1] + d[2] * F.y[2]]; };
  const pts = [], edges = [], seen = new Set(), offPlane = (A, i) => Math.abs((A[i] - F.o[0]) * F.n[0] + (A[i + 1] - F.o[1]) * F.n[1] + (A[i + 2] - F.o[2]) * F.n[2]);
  for (const o of V.parts.values()) {
    const p = o.userData.p;
    for (let i = 0; i < p.verts.length; i += 3) { const q = to(p.verts, i), key = q.map(v => v.toFixed(5)).join(','); if (!seen.has(key)) { seen.add(key); q.from = { part: p.id, kind: 'vertex', index: i / 3 }; pts.push(q); } }
    for (let j = 0; j < p.edgeGroups.length / 2; j++) {
      const a = p.edgeGroups[2 * j], n = p.edgeGroups[2 * j + 1], P = [];
      let off = 0;
      for (let k = a; k < a + n; k++) { if (k === a) P.push(to(p.seg, 6 * k)); P.push(to(p.seg, 6 * k + 3)); off = Math.max(off, offPlane(p.seg, 6 * k), offPlane(p.seg, 6 * k + 3)); }
      const g = edgeShape(P);
      if (g) { g.from = { part: p.id, kind: 'edge', index: j }; g.off = off; edges.push(g); }
    }
  }
  return (SK.model = { n: app.regenCount, parts: V.parts.size, pts, edges });
}
/* the crossing of two shapes nearest a screen point, within max pixels: the shapes near the pointer (the sketch's own,
   and the model's edges), each pair crossed. { p, on: [two of { e } (a shape of the sketch) or { g } (a model edge)] } */
function crossAt(uv, sx, sy, skip, M, max) {
  const reach = (max + 2) * pxToMm(1), near = [];
  for (const e of ents()) { if (skip.has(e.id) || e.t === 'point' || e.t === 'text' || e.t === 'image') continue; if (distToEnt(e, uv) < reach) near.push({ s: e, on: { e: e.id } }); }
  for (const g of M.edges) {
    if (nearOnEdge(g, uv).d >= reach) continue;
    if (g.t === 'poly') { for (let i = 1; i < g.pts.length; i++) near.push({ s: { t: 'line', a: g.pts[i - 1], b: g.pts[i] }, on: { poly: true } }); }
    else near.push({ s: g, on: { g } });
  }
  let best = null, bd = max;
  for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
    if (near[i].on.poly && near[j].on.poly) continue;
    let ps = [];
    try { ps = entCross(near[i].s, near[j].s); } catch (err) { ps = []; }
    for (const p of ps) { const s = toScreen(p), d = Math.hypot(s[0] - sx, s[1] - sy); if (d < bd) { bd = d; best = { p: p.slice(), on: [near[i].on, near[j].on] }; } }
  }
  return best;
}
/* the nearest point of a model edge to q, and how far it is */
function nearOnEdge(g, q) {
  const onSeg = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2)); return [a[0] + dx * t, a[1] + dy * t]; };
  let p;
  if (g.t === 'line') p = onSeg(g.a, g.b);
  else if (g.t === 'poly') { let bd = Infinity; for (let i = 1; i < g.pts.length; i++) { const z = onSeg(g.pts[i - 1], g.pts[i]), d = Math.hypot(z[0] - q[0], z[1] - q[1]); if (d < bd) { bd = d; p = z; } } }
  else {
    const a = Math.atan2(q[1] - g.c[1], q[0] - g.c[0]);
    p = [g.c[0] + g.r * Math.cos(a), g.c[1] + g.r * Math.sin(a)];
    if (g.t === 'arc' && distToEnt(g, p) > 1e-6) { const e0 = [g.c[0] + g.r * Math.cos(g.a0 * Math.PI / 180), g.c[1] + g.r * Math.sin(g.a0 * Math.PI / 180)], e1 = [g.c[0] + g.r * Math.cos(g.a1 * Math.PI / 180), g.c[1] + g.r * Math.sin(g.a1 * Math.PI / 180)]; p = Math.hypot(e0[0] - q[0], e0[1] - q[1]) < Math.hypot(e1[0] - q[0], e1[1] - q[1]) ? e0 : e1; }
  }
  return { p, d: Math.hypot(p[0] - q[0], p[1] - q[1]) };
}
/* the kernel's names for the edges and corners brought in, by the shape: they come a moment after the shape does, so a
   state kept for Undo in between has none, and srcsBack gives them back to it */
const SRCS = new Map(), srcsBack = f => { for (const e of f.ents) if (e.ref && !e.src && SRCS.has(e.id)) e.src = JSON.parse(JSON.stringify(SRCS.get(e.id))); };
/* which edge or corner of the model a shape of a sketch is, asked of the kernel, so the sketch follows it when the model changes */
function askSrc(sketch, id, from) {
  kernelAsk('refs', { picks: [from] }).then(rs => {
    const r = rs && rs[0];
    if (!r || !(r.kind === 'edge' || (r.kind === 'vertex' && r.faces && r.faces.length))) return;
    const src = { kind: r.kind, part: r.part, faces: r.faces, pt: r.pt }, sk = S() && S().f.id === sketch ? S().f : app.doc.features.find(x => x.id === sketch), en = sk && sk.ents.find(x => x.id === id);
    SRCS.set(id, src);
    if (en) en.src = src;
  }).catch(() => {});
}
/* a corner or an edge of the model brought into the sketch to be held to: a fixed construction shape, made once */
function refEnt(g, solid) {
  const f = S().f, near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;
  const same = e => e.ref && e.t === g.t && (g.t === 'point' ? near(e.c, g.c) : g.t === 'line' ? (near(e.a, g.a) && near(e.b, g.b)) || (near(e.a, g.b) && near(e.b, g.a)) : near(e.c, g.c) && Math.abs(e.r - g.r) < 1e-6 && (g.t === 'circle' || (Math.abs(e.a0 - g.a0) < 1e-6 && Math.abs(e.a1 - g.a1) < 1e-6)));
  const had = f.ents.find(same);
  // (one from before that does not know which edge it is, in a file saved so: it is where the edge is, so it can be told)
  if (had) { if (!had.src && g.from) askSrc(f.id, had.id, g.from); return had.id; }
  const e = JSON.parse(JSON.stringify(g));
  delete e.from; delete e.off;
  e.id = sketchId(e.t[0]); e.ref = true; if (!solid) e.k = true;
  if (g.from) askSrc(f.id, e.id, g.from);
  f.ents.push(e);
  const Em = new Map([[e.id, e]]);
  for (const k of entKeys(e)) f.cons.push({ id: sketchId('c'), t: 'fix', r: [{ e: e.id, k }], at: hpt(Em, { e: e.id, k }).slice() });
  if (e.t === 'circle' || e.t === 'arc') f.dims.push({ id: sketchId('d'), t: 'rad', r: [{ e: e.id }], v: e.r, x: fmtNum(e.r, 6) });
  return e.id;
}
/* the point the pointer gives, with the constraints it implies: from is where the shape being drawn starts */
function snap(sx, sy, from, skipIds) {
  const uv = uvAt(sx, sy);
  if (!uv) return null;
  if (SK.free) return { p: uv, ref: null };            // Shift held: the point is where the pointer is, nothing inferred
  const skip = new Set(skipIds || []);
  let best = null, bd = SNAP_PX;
  for (const c of snapPoints()) { if (skip.has(c.r.e)) continue; const s = toScreen(c.p), d = Math.hypot(s[0] - sx, s[1] - sy); if (d < bd) { bd = d; best = c; } }
  // (a line that ends on a point dead level with, or straight above, where it began is horizontal or vertical too)
  const hvOf = q => (from && Math.abs(q[1] - from[1]) < 1e-6 && Math.abs(q[0] - from[0]) > 1e-6 ? 'horizontal' : from && Math.abs(q[0] - from[0]) < 1e-6 && Math.abs(q[1] - from[1]) > 1e-6 ? 'vertical' : null);
  // (and one that is so but for a pixel or two looks it: it is made so, by tieNear)
  const nearly = o => {
    if (o.hv || !from) return o;
    const a = toScreen(from), q = toScreen(o.p), dx = Math.abs(q[0] - a[0]), dy = Math.abs(q[1] - a[1]), off = Math.min(dx, dy), along = Math.max(dx, dy);
    if (off <= 2 && off < along / 20) o.nearly = dy < dx ? 'horizontal' : 'vertical';
    return o;
  };
  if (best) return nearly({ p: best.p.slice(), ref: best.r, glyph: best.mid ? 'midpoint' : '●', kind: best.mid ? 'midpoint' : 'coincident', hv: hvOf(best.p) });
  // a corner of the model
  const M = modelGeom();
  let mp = null;
  for (const q of M.pts) { const s = toScreen(q), d = Math.hypot(s[0] - sx, s[1] - sy); if (d < bd) { bd = d; mp = q; } }
  if (mp) return nearly({ p: mp.slice(), ref: null, mref: { t: 'point', c: mp.slice(), from: mp.from }, glyph: '●', kind: 'coincident', hv: hvOf(mp) });
  // where two shapes cross (of the sketch, or edges of the model in its plane, or one of each)
  const ix = crossAt(uv, sx, sy, skip, M, bd);
  if (ix) return nearly({ p: ix.p, ref: null, ix: ix.on, glyph: '✕', kind: 'intersection', hv: hvOf(ix.p) });
  // the middle of a straight edge of the model, or the centre of a round one
  let mm = null;
  for (const g of M.edges) { const q = g.t === 'line' ? [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2] : g.t === 'circle' || g.t === 'arc' ? g.c : null; if (!q) continue; const s = toScreen(q), d = Math.hypot(s[0] - sx, s[1] - sy); if (d < bd) { bd = d; mm = { g, q }; } }
  if (mm) return nearly(Object.assign({ p: mm.q.slice(), ref: null, hv: hvOf(mm.q) }, mm.g.t === 'line' ? { mmid: mm.g, glyph: 'midpoint', kind: 'midpoint' } : { mcen: mm.g, glyph: 'concentric', kind: 'coincident' }));
  let onEnt = null, od = ON_PX;
  for (const e of ents()) { if (skip.has(e.id) || e.t === 'point' || e.t === 'text' || e.t === 'image') continue; const d = distToEnt(e, uv) / pxToMm(1); if (d < od) { od = d; onEnt = e; } }
  const out = { p: uv, ref: null };
  if (onEnt) {
    // onto the curve
    const E1 = onEnt;
    if (E1.t === 'line') { const d = lineDir(E1), L2 = d[0] * d[0] + d[1] * d[1] || 1, t = ((uv[0] - E1.a[0]) * d[0] + (uv[1] - E1.a[1]) * d[1]) / L2; out.p = [E1.a[0] + d[0] * t, E1.a[1] + d[1] * t]; }
    else if (E1.t === 'ellipse' || E1.t === 'spline') { let bd2 = Infinity; for (const q of entOutline(E1, 1)) { const d = Math.hypot(q[0] - uv[0], q[1] - uv[1]); if (d < bd2) { bd2 = d; out.p = q.slice(); } } }
    else { const a = Math.atan2(uv[1] - E1.c[1], uv[0] - E1.c[0]); out.p = [E1.c[0] + E1.r * Math.cos(a), E1.c[1] + E1.r * Math.sin(a)]; }
    out.on = E1.id; out.glyph = 'oncurve'; out.kind = 'oncurve';
  } else {
    // an edge of the model
    let me = null, md = ON_PX * pxToMm(1);
    for (const g of M.edges) { const r = nearOnEdge(g, uv); if (r.d < md) { md = r.d; me = { g, p: r.p }; } }
    if (me) { out.p = me.p; out.mon = me.g; out.glyph = 'oncurve'; out.kind = 'oncurve'; }
  }
  // a line that comes to a circle or an arc nearly touching it: ended where it touches, and held tangent
  const round = out.on ? entById(out.on) : out.mon;
  if (from && round && (round.t === 'circle' || round.t === 'arc')) {
    const dx = from[0] - round.c[0], dy = from[1] - round.c[1], dd = Math.hypot(dx, dy);
    if (dd > round.r * 1.0001) {
      const base = Math.atan2(dy, dx), al = Math.acos(round.r / dd);
      let tp = null, td = 10 * pxToMm(1);
      for (const sg of [1, -1]) { const q = [round.c[0] + round.r * Math.cos(base + sg * al), round.c[1] + round.r * Math.sin(base + sg * al)], d = Math.hypot(q[0] - uv[0], q[1] - uv[1]); if (d < td && (round.t === 'circle' || distToEnt(round, q) < 1e-6)) { td = d; tp = q; } }
      if (tp) { out.p = tp; out.tan = true; out.glyph = 'tangent'; return out; }
    }
  }
  if (from) {
    const fs = toScreen(from), ps = toScreen(out.p);
    if (Math.abs(ps[1] - fs[1]) < 6 && Math.abs(ps[0] - fs[0]) > 4) { out.p = [out.p[0], from[1]]; out.hv = 'horizontal'; out.glyph = 'horizontal'; }
    else if (Math.abs(ps[0] - fs[0]) < 6 && Math.abs(ps[1] - fs[1]) > 4) { out.p = [from[0], out.p[1]]; out.hv = 'vertical'; out.glyph = 'vertical'; }
  }
  // level with, or straight above or below, a point already there (the origin among them): held so, one each way
  if (!out.on && !out.mon) {
    const ps = toScreen(out.p), al = [];
    for (const [t, i] of [['horizontal', 1], ['vertical', 0]]) {
      if (out.hv === t) continue;
      let pick = null, pd = Infinity;
      for (const c of snapPoints()) {
        if (c.mid || skip.has(c.r.e) || (from && Math.hypot(c.p[0] - from[0], c.p[1] - from[1]) < 1e-9)) continue;
        const z = toScreen(c.p), off = Math.abs(ps[i] - z[i]), along = Math.abs(ps[1 - i] - z[1 - i]);
        if (off < 5 && along > 12 && (along < TIE_PX || c.r.e === 'origin') && along < pd) { pd = along; pick = c; }
      }
      if (pick) { al.push({ t, ref: pick.r, p: pick.p.slice() }); out.p = i ? [out.p[0], pick.p[1]] : [pick.p[0], out.p[1]]; }
    }
    if (al.length) { out.al = al; if (!out.glyph) out.glyph = al[0].t === 'horizontal' ? 'horizontal' : 'vertical'; }
  }
  return out;
}
/* the point the pointer gives the tool in hand. The end of an arc about its centre is on the arc's circle, wherever the
   pointer is: level with a point, or straight above one, it is where the circle passes there (so that nothing else has to
   give way), and where the circle does not, or only well round from the pointer, it is not held so */
function toolSnap(sx, sy) {
  const d = SK.draft, sn = snap(sx, sy, d && d.pts.length && FROM_TOOLS[SK.tool] && (SK.tool !== 'slot' || d.pts.length === 1) ? d.pts[d.pts.length - 1] : null);
  if (!sn || !sn.al || SK.tool !== 'carc' || !d || d.pts.length !== 2) return sn;
  const [c, q] = d.pts, r = Math.hypot(q[0] - c[0], q[1] - c[1]), uv = uvAt(sx, sy), way = Math.atan2(uv[1] - c[1], uv[0] - c[0]);
  let best = null, bd = Math.PI / 6;
  for (const a of sn.al) {
    const i = a.t === 'horizontal' ? 1 : 0, u = a.p[i] - c[i], w = Math.sqrt(r * r - u * u);
    if (!(w > 0)) continue;
    for (const s of [w, -w]) { const p = i ? [c[0] + s, a.p[1]] : [a.p[0], c[1] + s], t = Math.abs(((Math.atan2(p[1] - c[1], p[0] - c[0]) - way) * 180 / Math.PI + 540) % 360 - 180) * Math.PI / 180; if (t < bd) { bd = t; best = { p, a }; } }
  }
  return best ? Object.assign(sn, { p: best.p, al: [best.a], glyph: best.a.t }) : { p: uv, ref: null };
}
const mkCon = (t, ...r) => ({ id: sketchId('c'), t, r });
/* the constraints a snapped point brings to a shape's point (e, k) */
function snapCons(sn, e, k) {
  if (!sn) return [];
  // (a crossing: on both shapes; a model edge brought into the sketch to be held to)
  if (sn.ix) return sn.ix.filter(o => !o.poly).map(o => mkCon('oncurve', { e, k }, { e: o.e || refEnt(o.g) }));
  if (sn.ref) return [sn.kind === 'midpoint' ? mkCon('midpoint', { e, k }, { e: sn.ref.e }) : mkCon('coincident', { e, k }, sn.ref)];
  if (sn.on) return [mkCon('oncurve', { e, k }, { e: sn.on })];
  if (sn.mref) return [mkCon('coincident', { e, k }, { e: refEnt(sn.mref), k: 'c' })];
  if (sn.mmid) return [mkCon('midpoint', { e, k }, { e: refEnt(sn.mmid) })];
  if (sn.mcen) return [mkCon('coincident', { e, k }, { e: refEnt(sn.mcen), k: 'c' })];
  if (sn.mon && sn.mon.t !== 'poly') return [mkCon('oncurve', { e, k }, { e: refEnt(sn.mon) })];
  return (sn.al || []).map(a => mkCon(a.t, { e, k }, a.ref));
}
/* ---------- drawing tools ---------- */
const TOOL_STEPS = { line: 2, mline: 2, rect: 2, crect: 2, arect: 3, circle: 2, circle3: 3, ellipse: 3, arc3: 3, tarc: 2, carc: 3, slot: 3, polygon: 2, cpolygon: 2, point: 1, text: 1, conic: 3, spline: Infinity, bezier: Infinity };
/* the tools whose second point is inferred level with, or straight above, their first */
const FROM_TOOLS = { line: 1, mline: 1, rect: 1, polygon: 1, cpolygon: 1, slot: 1 };
/* the tools that work on what is selected, through a small panel: the shapes clicked into it, its numbers typed, then applied */
const PANEL_TOOLS = { mirror: 'Mirror', lpat: 'Linear pattern', cpat: 'Circular pattern', transform: 'Transform' };
export function setTool(t) {
  const lost = cancelDraft();
  if (lost) toast(lost);
  if (t === 'construct') { toggleConstruction(); return; }
  if (t === 'use' && app.sel.length) { useEdges(app.sel.filter(s => s.kind === 'edge' || s.kind === 'face')); }
  if (t === 'offset' || t === 'mirror') {
    const picked = SK.sel.filter(x => x.t === 'ent').map(x => x.id);
    if (t === 'offset') {
      // the segments chosen: the distance asked for beside them, the copy shown as it is typed; none chosen: each click
      // on a segment takes it or leaves it, and the box comes with the first
      SK.sel = SK.sel.filter(x => x.t === 'ent' && offsetable(x.id));
      SK.tool = 'offset'; SK.draft = null; sketchBar();
      if (SK.sel.length) offsetBox(); else toast('Click the segments to offset (click one again to leave it out), then type the distance');
      drawOverlay();
      return;
    }
    // Mirror has a small panel: the shapes to mirror (what is selected to begin with), then the line to mirror them in
    SK.sel = SK.sel.filter(x => x.t === 'ent');
    SK.mirror = { line: null, field: 'shapes' };
  }
  if (t === 'lpat' || t === 'cpat' || t === 'transform') { SK.sel = SK.sel.filter(x => x.t === 'ent'); SK.mirror = { line: null, field: 'shapes', v: { dx: '10', dy: '0', count: t === 'cpat' ? '6' : '3', ax: '0', ay: '0', angle: '360', rot: '0', scale: '1' } }; }
  if (t === 'dxf') { dxfOpen(); return; }
  if (t === 'image') { imageOpen(); return; }
  // a centre line is the line tool drawing construction lines
  SK.lineK = t === 'cline';
  if (t === 'cline') t = 'line';
  // (what was chosen is for Select and the panels: left there, the next click in Select would add to it)
  if (t !== 'select' && !PANEL_TOOLS[t]) SK.sel = [];
  SK.tool = t; SK.draft = null; SK.lit = null;
  for (const g of SK_GROUPS) if (g.includes(SK.lineK ? 'cline' : t)) SK.variant[g[0]] = SK.lineK ? 'cline' : t;
  sketchBar(); drawOverlay();
}
function cancelDraft() { offsetClose(); SK.draft = null; SK.snap = null; dimDrop(); const lost = dimInputLeave(); typeClose(); return lost; }
/* a value typed in the sketch: a length (or an angle), with the variables */
const typedLen = (txt, kind) => typedExpr(txt, app.result ? app.result.vars : {}, kind || 'len');
/* a value refused, said in red; and that taken down once one is taken */
let badSaid = null;
function sayBad(words) { badSaid = words; toast(words, true); }
function badOff() { if (badSaid) toastOff(badSaid); badSaid = null; }
function addEnts(es, cs) {
  for (const e of es) if (SK.constr && e.t !== 'point') e.k = true;
  S().f.ents.push(...es); S().f.cons.push(...(cs || []));
}
/* the way a line or an arc runs on from one of its ends (k) */
function endDir(e, k) {
  if (e.t === 'line') { const dd = lineDir(e); return k === 'b' ? dd : [-dd[0], -dd[1]]; }
  const ang = (k === 'p1' ? e.a0 + arcSweep(e) : e.a0) * Math.PI / 180;
  return k === 'p1' ? [-Math.sin(ang), Math.cos(ang)] : [Math.sin(ang), -Math.cos(ang)];
}
/* a line that ends on something already there, upright or level but for a pixel or two: made so, by what is free to give
   (a sketch closed on its start, whose last edge would else lean when a size is changed). Where nothing is, it is said */
function tieNear(sn, e) {
  if (!sn.nearly) return;
  if (!addCons(S().f, [mkCon(sn.nearly, { e: e.id })]).ok) toast('The line is not quite ' + (sn.nearly === 'vertical' ? 'upright' : 'level') + ', and what it joins cannot move to make it so');
}
function toolClick(sx, sy, forced) {
  const t = SK.tool, d = SK.draft, from = d && d.pts.length ? d.pts[d.pts.length - 1] : null;
  const sn = forced || toolSnap(sx, sy);
  if (!sn) return;
  // (the last point clicked again, as a double-click does, is no new one; nor has a rectangle a side of no length)
  if (from && !forced && Math.hypot(sn.p[0] - from[0], sn.p[1] - from[1]) < pxToMm(2)) return;
  if ((t === 'rect' || t === 'crect') && from && !forced && Math.min(Math.abs(sn.p[0] - from[0]), Math.abs(sn.p[1] - from[1])) < pxToMm(2)) { toast('A rectangle needs a width and a height: click further ' + (Math.abs(sn.p[0] - from[0]) < pxToMm(2) ? 'across' : 'up or down')); return; }
  if ((t === 'spline' || t === 'bezier') && d && d.pts.length) {
    // a point on the last one again adds nothing; on the first, with three or more, the spline closes
    const firstP = d.pts[0];
    if (t === 'spline' && d.pts.length >= 3 && Math.hypot(sn.p[0] - firstP[0], sn.p[1] - firstP[1]) < pxToMm(6)) { splineCommit(true); return; }
  }
  const pts = d ? d.pts.concat([sn.p]) : [sn.p], snaps = d ? d.snaps.concat([sn]) : [sn];
  // (sizes typed for it so far: made its dimensions once it is drawn)
  const sizes = (d && d.sizes || []).concat(forced && forced.sizes || []);
  if (pts.length < TOOL_STEPS[t]) { SK.draft = { pts, snaps, sizes, click: d ? d.click : SK.clicks }; SK.last = []; drawOverlay(); return; }
  const [p0, p1, p2] = pts;
  if (t === 'point' && ents().some(e => e.t === 'point' && !e.k && Math.hypot(e.c[0] - p0[0], e.c[1] - p0[1]) < 1e-6)) { toast('There is a point here already'); return; }
  keep();
  SK.last = [];
  const n0 = ents().length;
  if (t === 'point') { const e = { id: sketchId('p'), t: 'point', c: p0 }; addEnts([e], snapCons(snaps[0], e.id, 'c')); }
  else if (t === 'line') {
    const e = Object.assign({ id: sketchId('l'), t: 'line', a: p0, b: p1 }, SK.lineK ? { k: true } : {}), cs = [...(d && d.chainFrom ? [mkCon('coincident', { e: e.id, k: 'a' }, d.chainFrom)] : snapCons(snaps[0], e.id, 'a')), ...snapCons(snaps[1], e.id, 'b')];
    if (snaps[1].hv) cs.push(mkCon(snaps[1].hv, { e: e.id }));
    if (snaps[1].tan) cs.push(mkCon('tangent', { e: e.id }, { e: snaps[1].on || refEnt(snaps[1].mon) }));
    // (nothing is inferred that was not shown by the pointer as it was drawn)
    addEnts([e], cs); SK.last = [e.id];
    // chained: the next line starts here, unless this one closed the chain on a point already there, or is a centre line
    // (only there: a line that lands on some other point carries on, as a profile often runs through points already drawn)
    const first = d && d.first ? d.first : p0, closed = Math.hypot(p1[0] - first[0], p1[1] - first[1]) < 1e-9;
    SK.draft = closed || SK.lineK ? null : { pts: [p1], snaps: [{ p: p1 }], chainFrom: { e: e.id, k: 'b' }, prev: e.id, first };
    typedDims(t, sizes, n0); tieNear(snaps[1], e); resolve(); clearNew(); return;
  }
  else if (t === 'mline') {
    // a line from its middle: the first click is the middle (held there), the second an end
    if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < pxToMm(2)) { unkeep(); return; }
    const e = { id: sketchId('l'), t: 'line', a: [2 * p0[0] - p1[0], 2 * p0[1] - p1[1]], b: p1 }, s0 = snaps[0], cs = snapCons(snaps[1], e.id, 'b');
    if (s0.ref && s0.kind !== 'midpoint') cs.push(mkCon('midpoint', s0.ref, { e: e.id }));
    else if (s0.mref) cs.push(mkCon('midpoint', { e: refEnt(s0.mref), k: 'c' }, { e: e.id }));
    else if (s0.mcen) cs.push(mkCon('midpoint', { e: refEnt(s0.mcen), k: 'c' }, { e: e.id }));
    if (snaps[1].hv) cs.push(mkCon(snaps[1].hv, { e: e.id }));
    addEnts([e], cs); tieNear(snaps[1], e); SK.last = [e.id];
  }
  else if (t === 'circle3') {
    const a = arc3(p0, p1, p2); if (!a) { toast('The three points are in a line: no circle', true); SK.draft = null; unkeep(); return; }
    const e = { id: sketchId('c'), t: 'circle', c: a.c, r: a.r };
    // a point already in the sketch that it was drawn through stays on it
    addEnts([e], snaps.filter(x => x.ref && x.kind === 'coincident' && x.ref.e !== 'origin').map(x => mkCon('oncurve', x.ref, { e: e.id }))); SK.last = [e.id];
  }
  else if (t === 'rect' || t === 'crect') { const r = rectEnts(p0, p1, t === 'crect'); addEnts(r.ents, r.cons.concat(snapCons(snaps[0], t === 'crect' ? r.ents[5].id : r.ents[0].id, t === 'crect' ? 'c' : 'a'), snapCons(snaps[1], r.ents[2].id, 'a'))); SK.last = [r.ents[0].id, r.ents[1].id]; }
  else if (t === 'circle') { const e = { id: sketchId('c'), t: 'circle', c: p0, r: Math.max(pxToMm(2), Math.hypot(p1[0] - p0[0], p1[1] - p0[1])) }; addEnts([e], snapCons(snaps[0], e.id, 'c')); SK.last = [e.id]; }
  else if (t === 'arc3') {
    const a = arc3(p0, p1, p2); if (!a) { toast('The three points are in a line: no arc', true); SK.draft = null; unkeep(); return; }
    const e = { id: sketchId('a'), t: 'arc', c: a.c, r: a.r, a0: a.a0, a1: a.a1 };
    addEnts([e], [...snapCons(snaps[0], e.id, a.rev ? 'p1' : 'p0'), ...snapCons(snaps[1], e.id, a.rev ? 'p0' : 'p1')]); SK.last = [e.id];
  } else if (t === 'tarc') {
    // from the end of a line or arc, along it
    const r0 = snaps[0].ref, E0 = r0 && entById(r0.e);
    if (!E0 || !(E0.t === 'line' || E0.t === 'arc') || !/^(a|b|p0|p1)$/.test(r0.k)) { toast('A tangent arc starts at the end of a line or an arc', true); SK.draft = null; unkeep(); return; }
    const a = tangentArc(p0, endDir(E0, r0.k), p1); if (!a) { toast('That end is straight on: draw a line instead', true); SK.draft = null; unkeep(); return; }
    const e = { id: sketchId('a'), t: 'arc', c: a.c, r: a.r, a0: a.a0, a1: a.a1 }, start = a.rev ? 'p1' : 'p0', end = a.rev ? 'p0' : 'p1';
    addEnts([e], [mkCon('coincident', { e: e.id, k: start }, r0), { id: sketchId('c'), t: 'tangent', r: [{ e: E0.id }, { e: e.id }], at: start }, ...snapCons(snaps[1], e.id, end)]); SK.last = [e.id];
  } else if (t === 'slot') { const r = slotEnts(p0, p1, Math.max(pxToMm(2), Math.abs(distToEnt({ t: 'line', a: p0, b: p1 }, p2)))); // (its two centres held to what they were clicked on: a slot drawn from a hole's centre, or from another slot's end, stays on it)
    const kl = r.ents.find(e => e.k && e.t === 'line'); addEnts(r.ents, r.cons.concat(kl ? [...snapCons(snaps[0], kl.id, 'a'), ...snapCons(snaps[1], kl.id, 'b'), ...(snaps[1].hv && (!snaps[1].kind || snaps[1].on || snaps[1].mon) ? [mkCon(snaps[1].hv, { e: kl.id })] : [])] : [])); }
  else if (t === 'arect') { if (Math.abs(distToEnt({ t: 'line', a: p0, b: p1 }, p2)) < pxToMm(2)) { unkeep(); return; } const r = alignedRectEnts(p0, p1, p2); addEnts(r.ents, r.cons.concat(snapCons(snaps[0], r.ents[0].id, 'a'), snapCons(snaps[1], r.ents[0].id, 'b'))); SK.last = [r.ents[0].id, r.ents[1].id]; }
  else if (t === 'ellipse') {
    // its centre, the end of one half-width (which turns it), then a point for the other half-width
    const rx = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), rot = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180 / Math.PI, ry = Math.max(pxToMm(2), distToEnt({ t: 'line', a: [p0[0] - (p1[0] - p0[0]) * 1e3, p0[1] - (p1[1] - p0[1]) * 1e3], b: [p0[0] + (p1[0] - p0[0]) * 1e3, p0[1] + (p1[1] - p0[1]) * 1e3] }, p2));
    if (rx < pxToMm(2)) { unkeep(); SK.draft = null; return; }
    const e = { id: sketchId('e'), t: 'ellipse', c: p0, rx, ry, rot };
    addEnts([e], [...snapCons(snaps[0], e.id, 'c'), ...snapCons(snaps[1], e.id, 'pa'), ...(snaps[1].hv ? [mkCon(snaps[1].hv, { e: e.id, k: 'c' }, { e: e.id, k: 'pa' })] : [])]);
  }
  else if (t === 'carc') {
    // its centre, where it starts, then where it ends: the short way round from the one to the other
    const cw = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]) < 0, a = centreArc(p0, p1, p2, cw);
    if (!a) { unkeep(); SK.draft = null; return; }
    const e = { id: sketchId('a'), t: 'arc', c: a.c, r: a.r, a0: a.a0, a1: a.a1 };
    addEnts([e], [...snapCons(snaps[0], e.id, 'c'), ...snapCons(snaps[1], e.id, a.rev ? 'p1' : 'p0'), ...snapCons(snaps[2], e.id, a.rev ? 'p0' : 'p1')]); SK.last = [e.id];
  }
  else if (t === 'text') {
    // a text is put down where it is clicked (the start of its baseline), then its words and its height are typed
    const e = { id: sketchId('t'), t: 'text', c: p0, s: 'Text', h: Math.max(1, +pxToMm(30).toPrecision(1)), rot: 0 };
    S().f.ents.push(e); S().f.cons.push(...snapCons(snaps[0], e.id, 'c'));
    SK.draft = null; resolve(); setTool('select'); entEdit(e.id, true); return;
  }
  else if (t === 'conic') {
    // its two ends, then the point that steers it (it leaves each end towards that point)
    const e = { id: sketchId('s'), t: 'spline', pts: [p0, p2, p1], cn: 0.5 };
    addEnts([e], [...snapCons(snaps[0], e.id, 'q0'), ...snapCons(snaps[1], e.id, 'q2')]); SK.last = [e.id];
  }
  else if (t === 'cpolygon') { const r = polygonEnts(p0, p1, SK.polySides, true); const cid = r.ents[r.ents.length - 1].id; addEnts(r.ents, r.cons.concat(snapCons(snaps[0], cid, 'c'))); SK.last = [cid]; }
  else if (t === 'polygon') { const r = polygonEnts(p0, p1, SK.polySides); const cid = r.ents[r.ents.length - 1].id; addEnts(r.ents, r.cons.concat(snapCons(snaps[0], cid, 'c'), snaps[1].hv ? [mkCon(snaps[1].hv, { e: cid, k: 'c' }, { e: r.ents[0].id, k: 'a' })] : [])); SK.last = [cid]; }
  SK.draft = null;
  typedDims(t, sizes, n0);
  resolve(); clearNew();
}
/* the shape being drawn, as it would be made now */
function draftShapes() {
  const d = SK.draft, sn = SK.snap;
  if (!d || !sn) return [];
  const pts = d.pts.concat([sn.p]), [p0, p1, p2] = pts, t = SK.tool;
  if (t === 'line') return [{ t: 'line', a: p0, b: p1, k: SK.lineK }];
  if (t === 'mline') return [{ t: 'line', a: [2 * p0[0] - p1[0], 2 * p0[1] - p1[1]], b: p1 }];
  if (t === 'circle3') { if (!p2) return [{ t: 'line', a: p0, b: p1, k: true }]; const a = arc3(p0, p1, p2); return a ? [{ t: 'circle', c: a.c, r: a.r }] : []; }
  if (t === 'rect' || t === 'crect') return rectEnts(p0, p1, t === 'crect').ents;
  if (t === 'circle') return [{ t: 'circle', c: p0, r: Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) }];
  if (t === 'arc3') { if (!p2) return [{ t: 'line', a: p0, b: p1, k: true }]; const a = arc3(p0, p1, p2); return a ? [{ t: 'arc', ...a }] : []; }
  if (t === 'tarc') { const r0 = d.snaps[0].ref, E0 = r0 && entById(r0.e); if (!E0 || E0.t !== 'line') return [{ t: 'line', a: p0, b: p1, k: true }]; const dd = lineDir(E0), a = tangentArc(p0, r0.k === 'b' ? dd : [-dd[0], -dd[1]], p1); return a ? [{ t: 'arc', ...a }] : []; }
  if (t === 'slot') { if (!p2) return [{ t: 'line', a: p0, b: p1, k: true }]; return slotEnts(p0, p1, Math.max(1e-3, distToEnt({ t: 'line', a: p0, b: p1 }, p2))).ents; }
  if (t === 'polygon' || t === 'cpolygon') return polygonEnts(p0, p1, SK.polySides, t === 'cpolygon').ents;
  if (t === 'conic') return p2 ? [{ t: 'spline', pts: [p0, p2, p1], cn: 0.5 }, { t: 'line', a: p0, b: p2, k: true }, { t: 'line', a: p2, b: p1, k: true }] : [{ t: 'line', a: p0, b: p1, k: true }];
  if (t === 'arect') return p2 ? alignedRectEnts(p0, p1, p2).ents : [{ t: 'line', a: p0, b: p1 }];
  if (t === 'ellipse') { if (!p2) return [{ t: 'line', a: p0, b: p1, k: true }]; const rx = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), L = { t: 'line', a: [p0[0] - (p1[0] - p0[0]) * 1e3, p0[1] - (p1[1] - p0[1]) * 1e3], b: [p0[0] + (p1[0] - p0[0]) * 1e3, p0[1] + (p1[1] - p0[1]) * 1e3] }; return rx > 0 ? [{ t: 'ellipse', c: p0, rx, ry: Math.max(1e-3, distToEnt(L, p2)), rot: Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180 / Math.PI }] : []; }
  if (t === 'carc') { if (!p2) return [{ t: 'line', a: p0, b: p1, k: true }]; const a = centreArc(p0, p1, p2, (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]) < 0); return a ? [{ t: 'arc', c: a.c, r: a.r, a0: a.a0, a1: a.a1 }] : []; }
  if (t === 'spline' || t === 'bezier') return pts.length >= 2 ? [Object.assign({ t: 'spline', pts }, t === 'bezier' ? { cv: true } : {})].concat(t === 'bezier' ? pts.slice(1).map((q, i) => ({ t: 'line', a: pts[i], b: q, k: true })) : []) : [];
  return [];
}
/* a spline being drawn, made of the points clicked so far (two or more): through them, or, a Bézier curve, steered by them */
function splineCommit(closed) {
  const d = SK.draft, t = SK.tool;
  if (!d || d.pts.length < 2 || (t !== 'spline' && t !== 'bezier')) { cancelDraft(); drawOverlay(); return false; }
  keep();
  const e = Object.assign({ id: sketchId('s'), t: 'spline', pts: d.pts.map(q => q.slice()) }, t === 'bezier' ? { cv: true } : {}, closed ? { closed: true } : {});
  addEnts([e], d.snaps.flatMap((sn, i) => (t === 'bezier' && i > 0 && i < d.pts.length - 1 ? [] : snapCons(sn, e.id, 'q' + i))));
  SK.draft = null; SK.snap = null;
  resolve();
  return true;
}
/* a DXF drawing's shapes brought into the sketch, where the file puts them */
function dxfOpen() {
  chooseFile({ kinds: ['dxf'], title: 'A DXF drawing for the sketch' }).then(async got => {
    const fl = got && got.file; if (!fl || !S()) return;
    let es; try { es = dxfEnts(await fl.text()); } catch (err) { toast('That DXF could not be read: ' + err.message, true); return; }
    if (!es.length) { toast('No lines, circles, arcs, splines, polylines or text found in ' + fl.name + ' (dimensions and pictures in it are not read)', true); return; }
    keep(); S().f.ents.push(...es.slice(0, 3000)); SK.sel = es.slice(0, 3000).map(e => ({ t: 'ent', id: e.id })); resolve();
    toast('Brought in ' + Math.min(es.length, 3000) + ' shape' + (es.length === 1 ? '' : 's') + ' from ' + fl.name + ', selected: drag them, or Transform them, into place');
  });
  SK.tool = 'select'; sketchBar();
}
/* where a part cuts the sketch's plane, brought in as fixed shapes */
async function useSection(pick) {
  const out = await kernelAsk('section', { picks: [pick], frame: S().F });
  if (!out || !out.length) { toast('That part does not cross the sketch’s plane', true); return; }
  keep();
  for (const e of out) { e.id = sketchId(e.t[0]); e.ref = true; S().f.ents.push(e); for (const k of entKeys(e)) S().f.cons.push({ id: sketchId('c'), t: 'fix', r: [{ e: e.id, k }], at: hpt(new Map([[e.id, e]]), { e: e.id, k }).slice() }); if (e.t !== 'line') S().f.dims.push({ id: sketchId('d'), t: 'rad', r: [{ e: e.id }], v: e.r, x: fmtNum(e.r, 6) }); }
  resolve(); clearNew();
  toast('Brought in ' + out.length + ' shape' + (out.length === 1 ? '' : 's') + ' where the part cuts the sketch’s plane');
}
/* shapes brought in from the model, held where they are (ref: drawn as the model's; fixed at each of their points) */
function bringIn(out) {
  keep();
  for (const e of out) {
    e.id = sketchId(e.t[0]); e.ref = true;
    S().f.ents.push(e);
    for (const k of entKeys(e)) S().f.cons.push({ id: sketchId('c'), t: 'fix', r: [{ e: e.id, k }], at: hpt(new Map([[e.id, e]]), { e: e.id, k }).slice() });
    if (e.t === 'circle' || e.t === 'arc') S().f.dims.push({ id: sketchId('d'), t: 'rad', r: [{ e: e.id }], v: e.r, x: fmtNum(e.r, 6) });
  }
  resolve(); clearNew();
}
/* Pierce: the point where an edge of the model goes through the sketch's plane; it follows the edge */
async function usePierce(pick) {
  const out = await kernelAsk('pierce', { picks: [pick], frame: S().F });
  if (!out || !out.length) { toast('That edge does not go through the sketch’s plane (one that lies in it is brought in with Use)', true); return; }
  bringIn(out);
  toast(out.length === 1 ? 'A point where the edge goes through the plane: it follows the edge' : out.length + ' points where the edge goes through the plane');
}
/* Silhouette: a curved face's outline as the sketch's plane sees it */
async function useSilhouette(pick) {
  const o = V.parts.get(pick.part), M = o && o.userData.p;
  const got = M ? sideSilhouette(M, pick.index, S().F) : [], out = got.map(x => x.e);
  if (!out.length) { toast(M && M.faceKinds[pick.index] === 'plane' ? 'That face is flat, so it has no silhouette: its edges are brought in with Use' : 'That face has no silhouette seen square on to this sketch: its edges are brought in with Use', true); return; }
  // (each shape remembers its face, so the kernel finds the silhouette again when the model changes)
  try { const rs = await kernelAsk('refs', { picks: got.map(x => ({ part: pick.part, kind: 'face', index: x.face })) }); rs.forEach((r, i) => { if (r && r.names) out[i].src = { kind: 'silh', part: r.part, names: r.names, pt: r.pt }; }); } catch (err) { /* brought in fixed, without a face to follow */ }
  bringIn(out);
  toast('Brought in the face’s silhouette as ' + out.length + ' shape' + (out.length === 1 ? ': it' : 's: they') + (out[0].src ? ' follow' + (out.length === 1 ? 's' : '') + ' the face when the model changes' : out.length === 1 ? ' is fixed where it is' : ' are fixed where they are'));
}
function toggleConstruction() {
  const ids = SK.sel.filter(x => x.t === 'ent').map(x => x.id);
  if (ids.length) { keep(); for (const id of ids) { const e = entById(id); if (e && e.t !== 'point') { if (e.k) delete e.k; else e.k = true; } } SK.selDone = true; resolve(); return; }
  SK.constr = !SK.constr; sketchBar();
  toast(SK.constr ? 'New shapes are construction (they make no regions)' : 'New shapes are ordinary');
}
/* ---------- Use: model edges projected into the sketch, held where they are ---------- */
async function useEdges(picks) {
  if (!picks.length) return;
  const out = await kernelAsk('project', { picks, frame: S().F });
  if (!out || !out.length) { toast('Nothing to use there', true); return; }
  keep();
  for (const e of out) {
    e.id = sketchId(e.t[0]); e.ref = true;
    S().f.ents.push(e);
    for (const k of entKeys(e)) S().f.cons.push({ id: sketchId('c'), t: 'fix', r: [{ e: e.id, k }], at: hpt(new Map([[e.id, e]]), { e: e.id, k }).slice() });
    if (e.t === 'circle' || e.t === 'arc') S().f.dims.push({ id: sketchId('d'), t: 'rad', r: [{ e: e.id }], v: e.r, x: fmtNum(e.r, 6) });
  }
  resolve(); clearNew();
  toast('Used ' + out.length + ' edge' + (out.length === 1 ? '' : 's') + ' of the model, fixed where they are');
}
/* ---------- picking in the sketch ---------- */
function sketchPick(sx, sy) {
  const s = S(), E = new Map(ents().map(e => [e.id, e]));
  // a dimension's label or a constraint's glyph
  // (a constraint's glyph only with the select tool: it must not hide the line under it from the others)
  for (const b of SK.labels || []) if (sx >= b.x0 && sx <= b.x1 && sy >= b.y0 && sy <= b.y1 && (b.item.t !== 'con' || SK.tool === 'select')) return b.item;
  let best = null, bd = 7;
  for (const e of ents()) for (const k of entKeys(e)) { const p = toScreen(hpt(E, { e: e.id, k })), d = Math.hypot(p[0] - sx, p[1] - sy); if (d < bd) { bd = d; best = { t: 'pt', e: e.id, k }; } }
  if (best) return best;
  // the origin: a point like any other to dimension from and constrain to
  { const o = toScreen([0, 0]); if (Math.hypot(o[0] - sx, o[1] - sy) < 7) return { t: 'pt', e: 'origin' }; }
  const uv = uvAt(sx, sy);
  if (!uv) return null;
  bd = 6;
  for (const e of ents()) { if (e.t === 'point') continue; const d = distToEnt(e, uv) / pxToMm(1); if (d < bd) { bd = d; best = { t: 'ent', id: e.id }; } }
  void s;
  if (best || SK.tool !== 'dim') return best;
  // the dimension tool reaches the model too: a corner or an edge of it (brought into the sketch when clicked)
  const M = modelGeom();
  bd = 8;
  for (const q of M.pts) { const z = toScreen(q), d = Math.hypot(z[0] - sx, z[1] - sy); if (d < bd) { bd = d; best = { t: 'mpt', c: q.slice(), from: q.from }; } }
  if (best) return best;
  bd = 6 * pxToMm(1);
  for (const g of M.edges) { if (g.t === 'poly') continue; const r = nearOnEdge(g, uv); if (r.d < bd) { bd = r.d; best = { t: 'ment', g }; } }
  return best;
}
const sameItem = (a, b) => a && b && a.t === b.t && a.id === b.id && a.e === b.e && a.k === b.k;
const dimLabelAt = (sx, sy) => (SK.labels || []).find(b => b.item.t === 'dim' && sx >= b.x0 && sx <= b.x1 && sy >= b.y0 && sy <= b.y1) || null;
/* ---------- the pointer in the sketch ---------- */
export function sketchDown(e, sx, sy) {
  if (e.button !== 0) return false;
  if (SK.dimInput) {
    const D = SK.dimInput, typed = D.inp.value !== D.first;
    // a new dimension's box with nothing typed in it: the click says where it goes, and the box still asks for its value
    if (D.isNew && !typed) { const uv = uvAt(sx, sy); if (uv) dimPut(D.d, uv); D.placed = true; drawOverlay(); dimInputAt(D); setTimeout(() => dimInputFocus(D, D.inp), 0); return true; }
    if (typed) dimInputCommit(); else dimInputClose();
    if (SK.dimInput) return true;                          // (the value was refused: it is still asked for)
  }
  typeClose(); SK.lit = null;
  const t = SK.tool;
  // on a dimension's value: what the sketch was, in case this is the first click of a double-click that edits it
  const lab = dimLabelAt(sx, sy), now = performance.now();
  if (!lab) SK.onLabel = null;
  else if (!SK.onLabel || SK.onLabel.id !== lab.item.id || now - SK.onLabel.at > 1000) SK.onLabel = { id: lab.item.id, at: now, state: stateNow(), n: SK.undo.length, draft: SK.draft && Object.assign({}, SK.draft), tool: t };
  if (t === 'offset') {
    const it = sketchPick(sx, sy), id = it && (it.t === 'ent' ? it.id : null);
    if (id && offsetable(id)) { const i = SK.sel.findIndex(x => x.t === 'ent' && x.id === id); if (i >= 0) SK.sel.splice(i, 1); else SK.sel.push({ t: 'ent', id }); if (SK.sel.length) offsetBox(); else offsetClose(); }
    else if (!id) toast('Click a line, an arc or a circle to offset it; type the distance in the box, then Enter');
    drawOverlay(); return true;
  }
  if (t === 'select' || t === 'dim' || t === 'trim' || t === 'extend' || t === 'split' || t === 'fillet' || t === 'chamfer' || PANEL_TOOLS[t] || t === 'use' || t === 'usex' || t === 'pierce' || t === 'silh') {
    let it = sketchPick(sx, sy);
    if (t === 'pierce') { const p = pickAt(sx, sy, 'edge'); if (p && p.kind === 'edge') usePierce(p); else toast('Click an edge of the model that goes through the sketch’s plane'); return true; }
    if (t === 'silh') { const p = pickAt(sx, sy, 'face'); if (p && p.kind === 'face') useSilhouette(p); else toast('Click a curved face of the model'); return true; }
    if (t === 'use') { const p = pickAt(sx, sy, 'edge'); if (p) useEdges([p]); return true; }
    if (t === 'usex') { const p = pickAt(sx, sy, 'face'); if (p) useSection({ part: p.part, kind: 'part' }); else toast('Click a part that the sketch’s plane cuts through'); return true; }
    if (t === 'extend' || t === 'split') { const eid = it && (it.t === 'ent' ? it.id : it.t === 'pt' && it.e !== 'origin' ? it.e : null); if (eid) { keep(); const was = heldNow(); if ((t === 'extend' ? extendEnt : splitEnt)(S().f, eid, uvAt(sx, sy))) { resolve(); saidGone(was, eid, t === 'extend' ? 'Extended' : 'Split'); } else { unkeep(); toast(t === 'extend' ? 'Click a line near the end to carry on: it goes to the first shape in its way' : 'Click a line or an arc where to cut it in two', true); } } return true; }
    // (a corner on the origin is a corner: the lines' ends are looked for, not the origin)
    if (t === 'chamfer') {
      const sn = snap(sx, sy, null, ['origin']);
      let dd; try { dd = typedLen(SK.chamferD); } catch (err) { sayBad('Chamfer distance: ' + err.message); return true; }
      badOff();
      if (sn && sn.ref) { keep(); if (chamferCorner(S().f, sn.p, dd, pxToMm(1), String(SK.chamferD).trim())) { resolve(); clearNew(); } else { unkeep(); toast('Click a corner where two lines meet (the distance must fit them)', true); } }
      else toast('Click a corner where two lines meet');
      return true;
    }
    if (t === 'trim' && it && it.t === 'ent' && /^(ellipse|spline)$/.test(entById(it.id).t)) { toast('An ellipse or a spline is not trimmed: split what crosses it, or draw to where it is cut', true); return true; }
    if (t === 'trim') { if (it && it.t === 'ent') { keep(); const was = heldNow(); if (trimEnt(S().f, it.id, uvAt(sx, sy))) { resolve(); saidGone(was, it.id, 'Trimmed'); } else unkeep(); } return true; }
    if (t === 'fillet') {
      const sn = snap(sx, sy, null, ['origin']);
      let r; try { r = typedLen(SK.filletR); } catch (err) { sayBad('Fillet radius: ' + err.message); return true; }
      badOff();
      if (sn && sn.ref) { keep(); const arc = filletCorner(S().f, sn.p, r, pxToMm(1)); if (arc) { resolve(); clearNew(); } else { unkeep(); toast('Click a corner where two lines meet (the radius must fit them)', true); } }
      else toast('Click a corner where two lines meet');
      return true;
    }
    if (PANEL_TOOLS[t]) {
      const M = SK.mirror;
      // a point of a shape clicked is that shape (of the shapes with a point there, a point by itself first)
      if (it && it.t === 'pt' && it.e !== 'origin') { const E = new Map(ents().map(x => [x.id, x])), q = hpt(E, it), pt = ents().find(x => x.t === 'point' && Math.hypot(x.c[0] - q[0], x.c[1] - q[1]) < pxToMm(1)); it = { t: 'ent', id: M.field === 'line' || !pt ? it.e : pt.id }; }
      if (M.field === 'line') { if (it && it.t === 'ent' && entById(it.id).t === 'line') { M.line = it.id; SK.sel = SK.sel.filter(x => x.id !== it.id); } else toast('The mirror line is a line of the sketch: click one (a construction line will do)'); }
      else if (it && it.t === 'ent') { const i = SK.sel.findIndex(x => sameItem(x, it)); if (i >= 0) SK.sel.splice(i, 1); else if (it.id !== M.line) SK.sel.push(it); }
      else if (!it) SK.box = { x0: sx, y0: sy, x1: sx, y1: sy };
      mirrorPanel(); drawOverlay(); return true;
    }
    if (t === 'dim') { dimClick(it, sx, sy); return true; }
    // select: a click adds to what is chosen, or lets go of it (taken as the button comes up); a drag on a point or
    // shape moves that one, solving as it goes, and what is chosen stays; on nothing, a box
    const add = e.shiftKey || e.ctrlKey || e.metaKey;
    if (it) {
      if ((it.t === 'pt' && it.e !== 'origin') || it.t === 'ent' || it.t === 'dim') SK.drag = { it, sx, sy, moved: false, more: add, start: uvAt(sx, sy) };
      else chooseItem(it, add);
    } else { if (!add) SK.sel = []; SK.selDone = false; SK.box = { x0: sx, y0: sy, x1: sx, y1: sy }; }
    drawOverlay(); sketchHint(); emit('sketchsel');
    return true;
  }
  SK.free = !!e.shiftKey; SK.clicks = (SK.clicks || 0) + 1;
  toolClick(sx, sy);
  return true;
}
export function sketchMove(e, sx, sy) {
  SK.uv = uvAt(sx, sy); SK.free = !!(e && e.shiftKey) && !!TOOL_STEPS[SK.tool];
  if (SK.drag) {
    const d = SK.drag;
    if (!d.moved && Math.hypot(sx - d.sx, sy - d.sy) < 3) return;
    if (!d.moved) { keep(); d.moved = true; }
    const uv = uvAt(sx, sy), f = S().f;
    if (!uv) return;
    // a dimension dragged: its value goes where the pointer is (kept as an offset from what it measures)
    if (d.it.t === 'dim') { const dm = f.dims.find(x => x.id === d.it.id); if (dm) dimPut(dm, uv); drawOverlay(); return; }
    let extra, drop = null;
    // (a point brought to the origin or to another point goes onto it, to be joined there when it is let go)
    if (d.it.t === 'pt') { drop = e && e.shiftKey ? null : dropPoint(d.it, sx, sy); extra = [{ r: { e: d.it.e, k: d.it.k }, to: drop ? drop.p : uv }]; }
    else { const en = entById(d.it.id), dv = [uv[0] - d.start[0], uv[1] - d.start[1]]; d.start = uv; extra = entKeys(en).map(k => { const p = hpt(new Map([[en.id, en]]), { e: en.id, k }); return { r: { e: en.id, k }, to: [p[0] + dv[0], p[1] + dv[1]] }; }); }
    dragSketch(f.ents, f.cons, f.dims, extra);
    SK.dropOn = drop && reaches(d.it, drop.r) ? drop : null;
    drawOverlay();
    return;
  }
  if (SK.box) { Object.assign(SK.box, { x1: sx, y1: sy }); drawOverlay(); return; }
  if (SK.tool === 'select' || SK.tool === 'dim' || SK.tool === 'trim' || SK.tool === 'extend' || SK.tool === 'split' || PANEL_TOOLS[SK.tool]) { SK.hover = SK.dimTwo ? null : sketchPick(sx, sy); conTip(); }
  else if (SK.tool === 'usex') { app.hover = pickAt(sx, sy, 'part'); emit('hover'); }
  else if (SK.tool === 'use' || SK.tool === 'pierce') { app.hover = pickAt(sx, sy, 'edge'); emit('hover'); }
  else if (SK.tool === 'silh') { app.hover = pickAt(sx, sy, 'face'); emit('hover'); }
  else SK.snap = toolSnap(sx, sy);
  drawOverlay();
}
/* what holds and measures the sketch; and, once a shape has been cut or carried on (did), what of that went with it, said */
const heldNow = () => S().f.cons.concat(S().f.dims);
function saidGone(was, id, did) {
  if (!entById(id)) return;
  // (an end joined to something at a place that is cut away is seen to be gone)
  const now = new Set(heldNow().map(x => x.id)), gone = was.filter(x => !now.has(x.id) && x.t !== 'coincident' && x.t !== 'oncurve'), dims = gone.filter(x => x.v !== undefined).length;
  const cons = [...new Set(gone.filter(x => x.v === undefined).map(x => conShort(x.t).toLowerCase()))], n = cons.length + dims, s = k => (k === 1 ? '' : 's');
  if (n) toast(did + '. Its ' + [cons.length ? listed(cons) + ' constraint' + s(cons.length) : '', dims ? 'dimension' + s(dims) : ''].filter(Boolean).join(' and ') + (n === 1 ? ' no longer fits and is gone' : ' no longer fit and are gone'));
}
/* words in a list, each once: a, b and c */
function listed(xs) { const L = [...new Set(xs)]; return L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1]; }
/* what a constraint's mark means, as the view's tip while the pointer is on it */
function conTip() {
  const it = SK.hover, c = it && it.t === 'con' && S().f.cons.find(x => x.id === it.id), e = c && entById(c.r[0].e), el = document.getElementById('over');
  const says = !c ? '' : c.t === 'fix' && e && e.ref ? (e.src ? 'Held to the model: this ' + (e.t === 'point' ? 'corner' : 'edge') + ' came from it, and follows it' : 'Brought in from the model, and held where it is') : conName(c.t);
  if (el.title !== says) el.title = says;
}
/* a double-click: a dimension's value to type again; a line, circle or arc dimensioned; a chain of lines ended */
export function sketchDbl(sx, sy) {
  // on a dimension's value, whatever the tool: it is typed again, and what the two clicks drew is taken back
  const L = SK.onLabel, dm = L && S().f.dims.find(d => d.id === L.id);
  SK.onLabel = null;
  if (dm) {
    dimInputClose(); typeClose();
    if (stateNow() !== L.state) { Object.assign(S().f, JSON.parse(L.state)); SK.undo.length = Math.min(SK.undo.length, L.n); }
    SK.draft = L.draft; SK.last = [];
    const pn = document.getElementById('skEdit'); if (pn) pn.remove();
    if (SK.tool !== L.tool) SK.tool = L.tool;
    resolve(); sketchBar(); emit('history');
    dimEdit(S().f.dims.find(d => d.id === L.id));
    return true;
  }
  if (SK.tool === 'spline' || SK.tool === 'bezier') { splineCommit(false); return true; }
  // (a double-click ends a chain of lines, and leaves nothing begun by its second click when its first finished a shape;
  // any other shape it began or carried on is still being drawn)
  if (TOOL_STEPS[SK.tool]) { if (SK.draft && (SK.draft.chainFrom || SK.draft.click === SK.clicks)) { cancelDraft(); drawOverlay(); } return true; }
  if (SK.tool !== 'select') return false;
  const it = sketchPick(sx, sy);
  if (it && (it.t === 'ent' || it.t === 'pt') && entEdit(it.t === 'ent' ? it.id : it.e)) return true;
  if (it && it.t === 'ent') return dimShape(it.id);
  return false;
}
/* a right-click (the button let go where it went down): the chain of lines, or the shape half drawn, ends; with
   nothing being drawn, the tool is put down. With Select, on something of the sketch: its menu (at: where on the page) */
export function sketchRight(sx, sy, at) {
  if (SK.dimInput) { dimInputClose(true); return; }
  if (SK.dimPick) { dimDrop(); sketchHint(); drawOverlay(); return; }
  if (SK.draft && (SK.tool === 'spline' || SK.tool === 'bezier')) { splineCommit(false); return; }
  if (SK.draft) { cancelDraft(); drawOverlay(); return; }
  if (SK.tool !== 'select') { setTool('select'); return; }
  if (at) itemMenu(sketchPick(sx, sy), at);
}
const KIND_SAID = { line: 'line', arc: 'arc', circle: 'circle', ellipse: 'ellipse', spline: 'curve', point: 'point', text: 'text', image: 'picture' };
/* the menu of something of the sketch: for all that is chosen if it is among it, else for it alone. The end of a line is
   its line */
function itemMenu(it, at) {
  if (!it || it.e === 'origin') return;
  const joins = it.t === 'pt' ? S().f.cons.filter(c => c.t === 'coincident' && c.r.some(r => r.e === it.e && (r.k || 'c') === it.k)) : [], me = it.t === 'pt' && !SK.sel.some(x => sameItem(x, it)) ? { t: 'ent', id: it.e } : it;
  if (!SK.sel.some(x => sameItem(x, me))) { SK.sel = [me]; SK.selDone = false; drawOverlay(); sketchHint(); emit('sketchsel'); }
  const n = SK.sel.length, one = n === 1 && me, kind = one && one.t === 'ent' ? KIND_SAID[entById(one.id).t] : one && one.t === 'dim' ? 'dimension' : one && one.t === 'con' ? 'constraint' : null;
  const shapes = SK.sel.filter(x => x.t === 'ent' && !/^(point|image)$/.test(entById(x.id).t));
  rowMenu(at[0], at[1], [
    one && one.t === 'dim' ? ['Change its value…', () => { SK.sel = []; dimEdit(S().f.dims.find(d => d.id === one.id)); }] : null,
    shapes.length ? [shapes.every(x => entById(x.id).k) ? 'Make ordinary' : 'Make construction', () => makeConstruction(shapes.map(x => x.id))] : null,
    joins.length ? ['Separate from what it is joined to', () => { keep(); const f = S().f; f.cons = f.cons.filter(c => !joins.some(j => j.id === c.id)); resolve(); }] : null,
    [kind ? 'Delete this ' + kind : 'Delete the ' + n + ' chosen', deleteSel, canDeleteSel(), 'A line’s end goes with its line']]);
}
/* shapes made construction, or all made ordinary where they all are construction already */
function makeConstruction(ids) {
  const es = ids.map(entById).filter(Boolean), all = es.every(e => e.k);
  keep(); for (const e of es) if (all) delete e.k; else e.k = true;
  SK.selDone = true;
  resolve();
}
/* ---------- sizes typed as a shape is drawn: for each tool, what is asked for once that many points are down (a
   line's length along the way the pointer gives, a rectangle's width and then its height, a slot's length and then its
   width). Enter puts the next point where the size says, and the shape is dimensioned so. ---------- */
const TYPED = {
  line: { 1: ['Length'] }, mline: { 1: ['Length'] }, rect: { 1: ['Width', 'Height'] }, crect: { 1: ['Width', 'Height'] }, arect: { 1: ['Width'], 2: ['Height'] },
  slot: { 1: ['Length'], 2: ['Width'] }, circle: { 1: ['Diameter'] }, circle3: { 2: ['Diameter'] }, ellipse: { 1: ['Half-width'], 2: ['Other half-width'] },
  polygon: { 1: ['Radius'] }, cpolygon: { 1: ['Centre to side'] }, arc3: { 1: ['End to end'], 2: ['Radius'] }, tarc: { 1: ['Radius'] }, carc: { 1: ['Radius'] },
};
const typedHere = () => (SK.draft && TYPED[SK.tool] && TYPED[SK.tool][SK.draft.pts.length]) || null;
/* has the pointer gone far enough from the last point to say which way? (a circle goes every way) */
function aimed() { const d = SK.draft, p = d.pts[d.pts.length - 1]; return SK.tool === 'circle' || d.pts.length > 1 || Math.hypot(SK.snap.p[0] - p[0], SK.snap.p[1] - p[1]) > pxToMm(3); }
function typeSize(seed) {
  typeClose();
  const names = typedHere(), vals = [], q = toScreen(SK.snap.p);
  const inp = h('input', { type: 'text', class: 'cad-diminput', id: 'sizeInput', value: seed, spellcheck: 'false', placeholder: names[0], 'aria-label': names[0], title: names.join(', then ') + ' (Enter)' });
  inp.style.left = Math.max(4, Math.min(V.w - 110, q[0] + 14)) + 'px'; inp.style.top = Math.max(4, Math.min(V.h - 48, q[1] + 12)) + 'px';
  // (its name under it: the digit that opened the box hides the one inside)
  const says = h('span', { class: 'cad-dimname', id: 'sizeName', 'aria-hidden': 'true' }), name = () => { says.textContent = names[vals.length] + (vals.length + 1 < names.length ? ', then ' + names[vals.length + 1].toLowerCase() : ''); };
  says.style.left = inp.style.left; says.style.top = parseFloat(inp.style.top) + 25 + 'px'; name();
  document.getElementById('stage').append(inp, says);
  SK.sizeInput = inp;
  inp.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') { typeClose(); return; }
    if (e.key !== 'Enter' && e.key !== 'Tab') return;
    e.preventDefault();
    const txt = inp.value.trim();
    if (!txt) { toast(names[vals.length] + ': type it, or click where the next point goes'); return; }
    let v; try { v = typedLen(txt); } catch (err) { sayBad('That value: ' + err.message); return; }
    if (!(v > 0)) { sayBad('A size must be more than 0'); return; }
    vals.push([v, txt]); badOff();
    if (vals.length < names.length) { inp.value = ''; inp.placeholder = names[vals.length]; inp.setAttribute('aria-label', names[vals.length]); name(); return; }
    let p; try { p = typedPoint(vals); } catch (err) { sayBad(err.message); vals.pop(); return; }
    typeClose();
    // the shape goes on as a click there would take it (what the pointer inferred of its direction kept)
    // (and what it was shown level with, where that is the way it goes and not how far)
    const at = SK.draft.pts[SK.draft.pts.length - 1], al = (SK.snap.al || []).filter(a => { const i = a.t === 'horizontal' ? 1 : 0; return Math.abs(p[i] - a.p[i]) < 1e-6 && Math.abs(p[i] - at[i]) < 1e-6; });
    toolClick(0, 0, { p, ref: null, hv: SK.snap.hv, al, sizes: vals.map(([v2, x], i) => ({ name: names[i], v: v2, x })) });
    if (SK.draft && !SK.draft.chainFrom && typedHere()) typeSize('');
  });
  inp.focus(); inp.setSelectionRange(seed.length, seed.length);
}
/* ---------- Offset: the segments chosen, and the distance typed beside them ---------- */
const offsetable = id => { const e = entById(id); return !!e && /^(line|arc|circle|ellipse|spline)$/.test(e.t); };
const offsetIds = () => SK.sel.filter(x => x.t === 'ent' && offsetable(x.id)).map(x => x.id);
function offsetBox() {
  let inp = document.getElementById('offsetBox');
  if (!inp) {
    inp = h('input', { type: 'text', class: 'cad-diminput', id: 'offsetBox', value: String(SK.offsetD), spellcheck: 'false', 'aria-label': 'Offset by (mm; above 0 outwards, below 0 inwards), then Enter', title: 'Offset by: above 0 outwards (a corner pushed out), below 0 inwards. Enter makes it, Esc leaves it' });
    inp.addEventListener('input', () => { SK.offsetD = inp.value; drawOverlay(); });
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); offsetApply(); } else if (e.key === 'Escape') { e.preventDefault(); offsetClose(); SK.tool = 'select'; sketchBar(); drawOverlay(); } });
    document.getElementById('stage').append(inp);
    setTimeout(() => { inp.focus(); inp.select(); }, 0);
  }
  // beside the segments: by the middle of what is chosen, on the screen
  const pts = offsetIds().flatMap(id => entOutline(entById(id), 30)).map(toScreen);
  if (pts.length) { const x = Math.max(...pts.map(p => p[0])), y = pts.reduce((t, p) => t + p[1], 0) / pts.length; inp.style.left = Math.min(V.w - 110, Math.max(4, x + 14)) + 'px'; inp.style.top = Math.max(4, y - 13) + 'px'; }
  return inp;
}
function offsetClose() { const b = document.getElementById('offsetBox'); if (b) b.remove(); }
/* the copy as it would be made, for the view (none while the distance cannot be read) */
function offsetPreview() {
  if (SK.tool !== 'offset' || !document.getElementById('offsetBox')) return [];
  const ids = offsetIds();
  let d; try { d = typedLen(SK.offsetD); } catch (err) { return []; }
  if (!ids.length || Math.abs(d) < 1e-6) return [];
  try { const f = S().f, cl = { ents: JSON.parse(JSON.stringify(f.ents)), cons: [], dims: [] }; return offsetEnts(cl, ids, d); } catch (err) { return []; }
}
function offsetApply() {
  const ids = offsetIds();
  if (!ids.length) { toast('Click the segments to offset first'); return; }
  let d; try { d = typedLen(SK.offsetD); } catch (err) { sayBad('Offset: ' + err.message); return; }
  if (Math.abs(d) < 1e-6) { sayBad('Offset by 0 would lay the shapes on themselves: type a distance'); return; }
  badOff();
  keep(); const made = offsetEnts(S().f, ids, d); resolve();
  offsetClose(); SK.tool = 'select'; SK.sel = made.map(e => ({ t: 'ent', id: e.id })); sketchBar();
  toast('Offset by ' + fmtNum(d) + ' mm' + (made.length ? ': its dimension changes every copy' : ': nothing could be made that far in'));
  drawOverlay();
}
function typeClose() { if (SK.sizeInput) { SK.sizeInput.remove(); SK.sizeInput = null; const n = document.getElementById('sizeName'); if (n) n.remove(); } }
/* the point the sizes typed put next, on the side of what is drawn that the pointer is on */
function typedPoint(vals) {
  const t = SK.tool, P = SK.draft.pts, a = P[0], q = SK.snap.p, v = vals[0][0], sg = x => (x < 0 ? -1 : 1);
  const dir = (from, to) => { const d = [to[0] - from[0], to[1] - from[1]], L = Math.hypot(d[0], d[1]); return L > 1e-9 ? [d[0] / L, d[1] / L] : [1, 0]; }, on = (p, u, s2) => [p[0] + u[0] * s2, p[1] + u[1] * s2];
  if (t === 'circle') return [a[0] + v / 2, a[1]];
  if (t === 'rect' || t === 'crect') { const k = t === 'crect' ? 0.5 : 1; return [a[0] + sg(q[0] - a[0]) * v * k, a[1] + sg(q[1] - a[1]) * vals[1][0] * k]; }
  if (t === 'tarc') {
    // the circle of that radius the arc runs along, and the point of it towards the pointer
    const r0 = SK.draft.snaps[0].ref, E0 = r0 && entById(r0.e);
    if (!E0 || !(E0.t === 'line' || E0.t === 'arc') || !/^(a|b|p0|p1)$/.test(r0.k)) throw new Error('A tangent arc starts at the end of a line or an arc');
    const u = dir([0, 0], endDir(E0, r0.k)), n = [-u[1], u[0]], c = on(a, n, sg((q[0] - a[0]) * n[0] + (q[1] - a[1]) * n[1]) * v), p = on(c, dir(c, q), v);
    return Math.hypot(p[0] - a[0], p[1] - a[1]) > 1e-3 * v ? p : [2 * c[0] - a[0], 2 * c[1] - a[1]];
  }
  if (P.length === 1) return on(a, dir(a, q), t === 'mline' ? v / 2 : v);
  // the third point: square across from the first two
  const b = P[1], u = dir(a, b), n = [-u[1], u[0]], side = sg((q[0] - a[0]) * n[0] + (q[1] - a[1]) * n[1]);
  if (t === 'arect') return on(b, n, side * v);
  if (t === 'slot') return on(a, n, side * v / 2);
  if (t === 'ellipse') return on(a, n, side * v);
  // an arc's or a circle's radius: its centre on the side of the ends the pointer has it now
  const r = t === 'circle3' ? v / 2 : v, half = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
  if (r < half * (1 - 1e-9)) throw new Error('Too small: the ' + (t === 'circle3' ? 'two points' : 'ends') + ' are ' + fmtNum(2 * half, 3) + ' mm apart, so the ' + (t === 'circle3' ? 'diameter is at least ' + fmtNum(2 * half, 3) : 'radius is at least ' + fmtNum(half, 3)));
  const A = arc3(a, b, q), cs = A ? sg((A.c[0] - a[0]) * n[0] + (A.c[1] - a[1]) * n[1]) : -side;
  return on(on(on(a, u, half), n, cs * Math.sqrt(Math.max(0, r * r - half * half))), n, side * r);
}
/* the sizes typed for the shape just drawn made its dimensions (n0: how many shapes there were before it) */
function typedDims(t, sizes, n0) {
  if (!sizes.length) return;
  const f = S().f, es = f.ents.slice(n0).filter(e => !e.ref), was = stateNow(), last = es[es.length - 1], P = (e, k) => ({ e: e.id, k }), W = e => ({ e: e.id });
  for (const z of sizes) {
    const side = z.name === 'Height' ? es[1] : es[0];
    const d = t === 'line' || t === 'mline' || t === 'rect' || t === 'crect' || t === 'arect' ? { t: 'len', r: [W(side)] }
      : t === 'slot' ? (z.name === 'Length' ? { t: 'len', r: [W(es[4])] } : { t: 'pl', r: [P(es[2], 'a'), W(es[0])] })
        : t === 'ellipse' ? { t: 'dist', r: [P(es[0], 'c'), P(es[0], z.name === 'Half-width' ? 'pa' : 'pb')] }
          : t === 'cpolygon' ? { t: 'pl', r: [P(last, 'c'), W(es[0])] } : z.name === 'End to end' ? { t: 'dist', r: [P(es[0], 'p0'), P(es[0], 'p1')] }
            : { t: z.name === 'Diameter' ? 'dia' : 'rad', r: [W(last)] };
    if (d.t === 'pl') d.s = dimMeasure(f.ents, d) < 0 ? -1 : 1;
    f.dims.push(Object.assign({ id: sketchId('d') }, d, { v: z.v, x: z.x }));
  }
  SK.last = [];
  if (!solveSketch(f.ents, f.cons, f.dims, null, { iters: 80 }).ok) { Object.assign(f, JSON.parse(was)); toast('The size typed cannot hold with what the shape is joined to: it is drawn without a dimension', true); }
}
/* a line's length, a circle's diameter or an arc's radius: its dimension made (or the one it has opened), to type */
const SHAPE_DIM = { line: 'len', circle: 'dia', arc: 'rad' };
function dimShape(id, seed) {
  const e = entById(id), t = e && SHAPE_DIM[e.t];
  if (!t || e.ref) return false;
  const had = S().f.dims.find(d => d.r.length === 1 && d.r[0].e === id && (d.t === t || (d.t === 'rad' && t === 'dia') || (d.t === 'dia' && t === 'rad')));
  if (had) dimEdit(had, false, seed); else makeDim({ t, r: [{ e: id }] }, seed);
  return true;
}
/* something clicked with Select: chosen as well, or let go if it was. Once something has been done with what is chosen
   (a constraint, construction) it stays chosen, but the next click starts again (more: Shift held, it adds even so) */
function chooseItem(it, more) {
  if (SK.selDone && !more) SK.sel = [];
  SK.selDone = false;
  const i = SK.sel.findIndex(x => sameItem(x, it));
  if (i >= 0) SK.sel.splice(i, 1); else SK.sel.push(it);
  drawOverlay(); sketchHint(); emit('sketchsel');
}
/* the origin, or another point, that a point being dragged (it) has been brought to: { r, p }, or null. Not one it is
   joined to already, nor one of the shapes it is an end of (they would shrink to nothing) */
function dropPoint(it, sx, sy) {
  const f = S().f, E = new Map(f.ents.map(e => [e.id, e])), key = r => r.e + '.' + (r.k || 'c'), joined = new Set([key(it)]), own = new Set([it.e]);
  for (let more = true; more;) { more = false; for (const c of f.cons) if (c.t === 'coincident' || c.t === 'concentric') { const [a, b] = c.r.map(key); if (joined.has(a) !== joined.has(b)) { joined.add(a); joined.add(b); more = true; for (const r of c.r) own.add(r.e); } } }
  // (a corner that was cut off is on the lines still: their ends do not go back onto it while what cut it is there)
  const cut = e => e && e.cut && E.has(e.cut) && f.cons.some(c => c.t === 'oncurve' && c.r[0].e === e.id && own.has(c.r[1].e));
  const near = snapPoints().filter(c => !c.mid && !(c.r.e !== 'origin' && own.has(c.r.e)) && !joined.has(key(c.r)) && !cut(E.get(c.r.e)));
  const ends = [...own].filter(id => E.has(id)).flatMap(id => entKeys(E.get(id)).filter(k => !joined.has(id + '.' + k)).map(k => hpt(E, { e: id, k })));
  let best = null, bd = SNAP_PX;
  for (const c of near) { const s = toScreen(c.p), d = Math.hypot(s[0] - sx, s[1] - sy); if (d < bd && !ends.some(p => Math.hypot(p[0] - c.p[0], p[1] - c.p[1]) < 1e-6)) { bd = d; best = { r: c.r, p: c.p.slice() }; } }
  return best;
}
/* does a dragged point get all the way to where it is to be joined (nothing else in the sketch holding it back)? */
function reaches(it, r) { const E = new Map(ents().map(e => [e.id, e])), p = toScreen(hpt(E, it)), q = toScreen(hpt(E, r)); return Math.hypot(p[0] - q[0], p[1] - q[1]) < 1; }
/* a point let go on another, joined to it: solved among the shapes tied to either */
function joinDropped(it, on) {
  const f = S().f, G = tiedTo(f.ents, f.cons, f.dims, [it.e, on.r.e]), sk = { ents: G.ents, cons: G.cons, dims: G.dims }, c = mkCon('coincident', { e: it.e, k: it.k }, Object.assign({}, on.r));
  if (!addCons(sk, [c]).ok) return;
  sk.ents.forEach((e, i) => Object.assign(G.ents[i], e));
  f.cons.push(c);
  toast(on.r.e === 'origin' ? 'Joined to the origin (hold Shift to drop a point without joining it)' : 'Joined to that point (hold Shift to drop a point without joining it)');
}
export function sketchUp(ev) {
  if (SK.drag) {
    const d = SK.drag, on = SK.dropOn; SK.drag = null; SK.dropOn = null;
    if (!d.moved) { chooseItem(d.it, d.more); return; }
    if (on && !(ev && ev.shiftKey)) joinDropped(d.it, on);
    // (nothing gave way: no step to undo, and what could be redone still can be)
    const was = SK.undo[SK.undo.length - 1], still = was && sameNumbers(JSON.parse(was), JSON.parse(stateNow()));
    if (still) { Object.assign(S().f, JSON.parse(was)); unkeep(); }
    resolve();
    return;
  }
  if (SK.box) {
    const b = SK.box; SK.box = null;
    if (Math.abs(b.x1 - b.x0) > 3 || Math.abs(b.y1 - b.y0) > 3) {
      const lo = [Math.min(b.x0, b.x1), Math.min(b.y0, b.y1)], hi = [Math.max(b.x0, b.x1), Math.max(b.y0, b.y1)];
      for (const e of ents()) if (entOutline(e, 20).every(p => { const s = toScreen(p); return s[0] >= lo[0] && s[0] <= hi[0] && s[1] >= lo[1] && s[1] <= hi[1]; }) && !SK.sel.some(x => x.t === 'ent' && x.id === e.id)) SK.sel.push({ t: 'ent', id: e.id });
      if (!PANEL_TOOLS[SK.tool]) boxPoints(lo, hi);
    }
    if (PANEL_TOOLS[SK.tool]) mirrorPanel();
    drawOverlay(); sketchHint(); emit('sketchsel');
  }
}
/* the points in a box (on the screen) whose shapes are not wholly in it, chosen too: one where several meet, and none
   where a shape chosen whole has a point already, so that a box round whole shapes chooses the shapes alone */
function boxPoints(lo, hi) {
  const E = new Map(ents().map(e => [e.id, e])), whole = new Set(SK.sel.filter(x => x.t === 'ent').map(x => x.id)), at = [];
  const there = p => at.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6), of = e => entKeys(e).map(k => ({ t: 'pt', e: e.id, k }));
  for (const x of SK.sel) { if (x.t === 'pt') at.push(hpt(E, x)); else if (x.t === 'ent') for (const r of of(E.get(x.id))) at.push(hpt(E, r)); }
  for (const e of ents()) if (!whole.has(e.id)) for (const it of of(e)) { const p = hpt(E, it), s = toScreen(p); if (s[0] < lo[0] || s[0] > hi[0] || s[1] < lo[1] || s[1] > hi[1] || there(p)) continue; at.push(p); SK.sel.push(it); }
}
export function sketchKey(e) {
  const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && k === 'c') { copySel(); return true; }
  if (ctrl && k === 'v') { pasteClip(); return true; }
  if (ctrl && k === 'z') { if (e.shiftKey) sketchRedo(); else sketchUndo(); return true; }
  if (ctrl && k === 'y') { sketchRedo(); return true; }
  if (ctrl) return false;
  if (SK.dimInput && dimInputKey(e.key)) return true;
  if (e.key === 'Escape') { if (SK.dimInput) dimInputClose(true); else if (SK.dimPick) { dimDrop(); sketchHint(); drawOverlay(); } else if (SK.draft) { SK.draft = null; drawOverlay(); } else if (SK.tool !== 'select') setTool('select'); else { SK.sel = []; SK.lit = null; sketchHint(); drawOverlay(); } return true; }
  if (e.key === 'Delete' || e.key === 'Backspace') { deleteSel(); return true; }
  if (e.key === 'Enter' && !SK.dimInput && PANEL_TOOLS[SK.tool]) { mirrorApply(); return true; }
  if (e.key === 'Enter' && !SK.dimInput && SK.draft && (SK.tool === 'spline' || SK.tool === 'bezier')) { splineCommit(false); return true; }
  // (a shape half drawn is not thrown away by Enter: it is finished, or given up, first. A chain's lines are drawn already)
  if (e.key === 'Enter' && !SK.dimInput && SK.draft && !SK.draft.chainFrom) { toast('A shape is still being drawn: click its next point, or press Esc to give it up'); return true; }
  // (a dimension with its value still at the pointer: put there)
  if (e.key === 'Enter' && !SK.dimInput && SK.dimPick) { dimPlaceNew(); return true; }
  if (e.key === 'Enter' && !SK.dimInput) { finishSketch(); return true; }
  const typed = /^[0-9.#(]$/.test(e.key) && !SK.dimInput;
  // a number typed once what is measured is picked: its value, the dimension put where the pointer is
  if (typed && SK.dimPick) { dimPlaceNew(e.key); return true; }
  // a number, or a #variable or sum, typed while a shape is being drawn: its size, there and then
  if (typed && typedHere() && SK.snap && aimed()) { typeSize(e.key); return true; }
  // a number typed straight after a line, circle or arc is drawn: its length, diameter or radius
  if (typed) { while (SK.last.length) { if (dimShape(SK.last.shift(), e.key)) return true; } }
  // (nothing here takes a size: it is not a key that turns the view either)
  if (typed && SK.draft) { toast(typedHere() ? 'Move the pointer the way it should go, then type its size' : 'No size to type here: click the next point'); return true; }
  const keys = { l: 'line', r: 'rect', c: 'circle', a: 'arc3', t: 'tarc', s: 'select', d: 'dim', p: 'point', q: 'construct', m: 'trim', o: 'offset', u: 'use', g: 'polygon' };
  if (keys[k]) { setTool(keys[k]); return true; }
  return false;
}
/* ---------- selection's actions ---------- */
/* is anything selected that Delete takes away: a shape, a constraint, a dimension (a line's end is part of its line) */
export const canDeleteSel = () => SK.sel.some(x => x.t !== 'pt' || (entById(x.e) || {}).t === 'point');
export function deleteSel() {
  if (!canDeleteSel()) return;
  keep();
  const f = S().f, gone = new Set(SK.sel.filter(x => x.t === 'ent').map(x => x.id)), pts = SK.sel.filter(x => x.t === 'pt');
  // a point selected alone deletes its shape if it is a point shape
  for (const p of pts) { const e = entById(p.e); if (e && e.t === 'point') gone.add(e.id); }
  const cg = new Set(SK.sel.filter(x => x.t === 'con').map(x => x.id)), dg = new Set(SK.sel.filter(x => x.t === 'dim').map(x => x.id));
  f.cons = f.cons.filter(c => !cg.has(c.id)); f.dims = f.dims.filter(d => !dg.has(d.id));
  dropEnts(f, gone);
  SK.sel = []; resolve();
}
function copySel() {
  const own = SK.sel.filter(x => x.t === 'ent').map(x => x.id), f = S().f, ids = new Set(withCorners(f, own));
  if (!own.length) return;
  SK.clip = JSON.stringify({ ents: f.ents.filter(e => ids.has(e.id)), cons: f.cons.filter(c => c.t !== 'fix' && c.r.every(r => ids.has(r.e))), dims: f.dims.filter(d => d.r.every(r => ids.has(r.e))) });
  try { if (navigator.clipboard) navigator.clipboard.writeText(SK.clip).catch(() => {}); } catch (err) { /* only here */ }
  toast('Copied ' + own.length + ' shape' + (own.length === 1 ? '' : 's'));
}
function pasteClip() {
  if (!SK.clip) return;
  const c = JSON.parse(SK.clip), map = new Map();
  for (const e of c.ents) { const n = sketchId(e.t[0]); map.set(e.id, n); e.id = n; }
  for (const e of c.ents) if (e.cut) e.cut = map.get(e.cut) || e.cut;
  const re = r => (r.e === 'origin' ? r : Object.assign({}, r, { e: map.get(r.e) }));
  for (const x of c.cons.concat(c.dims)) { x.id = sketchId('c'); x.r = x.r.map(re); }
  // placed with their middle at the pointer (or moved a little, if the pointer is not on the sketch)
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const e of c.ents) for (const p of entOutline(e, 30)) { lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1])]; hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1])]; }
  const mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2], to = SK.uv || [mid[0] + pxToMm(30), mid[1] - pxToMm(30)], dv = [to[0] - mid[0], to[1] - mid[1]];
  const mv = p => [p[0] + dv[0], p[1] + dv[1]];
  for (const e of c.ents) { if (e.a) { e.a = mv(e.a); e.b = mv(e.b); } if (e.c) e.c = mv(e.c); if (e.pts) e.pts = e.pts.map(mv); delete e.ref; delete e.src; }
  keep();
  S().f.ents.push(...c.ents); S().f.cons.push(...c.cons); S().f.dims.push(...c.dims);
  SK.sel = c.ents.map(e => ({ t: 'ent', id: e.id }));
  resolve(); clearNew();
}
/* a constraint from the bar, on what is selected */
export function addConstraint(t) {
  // (a point by itself chosen whole, as a box chooses it, is a point like a line's end)
  const E = id => entById(id), isPt = x => x.t === 'ent' && E(x.id).t === 'point', sel = SK.sel.map(x => (isPt(x) ? { t: 'pt', e: x.id, k: 'c' } : x)).filter((x, i, A) => A.findIndex(y => sameItem(x, y)) === i);
  const entsSel = sel.filter(x => x.t === 'ent'), ptsSel = sel.filter(x => x.t === 'pt');
  const lines = entsSel.filter(x => E(x.id).t === 'line'), curves = entsSel.filter(x => E(x.id).t === 'circle' || E(x.id).t === 'arc');
  const made = [], P = x => ({ e: x.e, k: x.k });
  if (t === 'coincident') {
    if (ptsSel.length >= 2) for (let i = 1; i < ptsSel.length; i++) made.push(mkCon('coincident', P(ptsSel[0]), P(ptsSel[i])));
    else if (ptsSel.length === 1 && entsSel.length === 1) made.push(mkCon('oncurve', P(ptsSel[0]), { e: entsSel[0].id }));
  } else if (t === 'horizontal' || t === 'vertical') {
    for (const l of lines) made.push(mkCon(t, { e: l.id }));
    if (!lines.length && ptsSel.length === 2) made.push(mkCon(t, P(ptsSel[0]), P(ptsSel[1])));
  } else if (t === 'parallel' || t === 'perpendicular') { if (lines.length >= 2) for (let i = 1; i < lines.length; i++) made.push(mkCon(t, { e: lines[0].id }, { e: lines[i].id })); }
  else if (t === 'equal') { const g = lines.length >= 2 ? lines : curves; for (let i = 1; i < g.length; i++) made.push(mkCon('equal', { e: g[0].id }, { e: g[i].id })); }
  else if (t === 'tangent' || t === 'curvature') {
    const two = entsSel.length === 2 ? entsSel.map(x => E(x.id)) : [], spl = two.filter(e => e.t === 'spline' && !(e.closed && !e.cv && !e.cn));
    if (spl.length) {
      // a spline meets the other shape at one of its ends: the end nearest it (two splines: their two nearest ends)
      const endsOf = e => [['q0', e.pts[0]], ['q' + (e.pts.length - 1), e.pts[e.pts.length - 1]]];
      const a = spl[0], b = two.find(e => e !== a);
      let best = null, bd = Infinity;
      for (const [ka, pa] of endsOf(a)) for (const [kb, pb] of (b.t === 'spline' ? endsOf(b) : [[null, null]])) { const d = pb ? Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) : distToEnt(b, pa); if (d < bd) { bd = d; best = [ka, kb]; } }
      const ok = t === 'tangent' ? b.t !== 'text' && b.t !== 'image' && b.t !== 'point' : b.t === 'line' || b.t === 'arc' || b.t === 'circle' || (b.t === 'spline' && spl.length === 2);
      // the spline's end is not at the other shape: the two touch part-way along the spline (a line, a circle or an arc)
      const dOf = q => Math.hypot(q[0] - b.c[0], q[1] - b.c[1]);
      if (t === 'tangent' && best && !best[1] && bd > pxToMm(8) && (b.t === 'line' || b.t === 'arc' || b.t === 'circle')) {
        const Q = entOutline(a, 2);
        let s2;
        if (b.t === 'line') { const d = lineDir(b); let m = 0; for (const q of Q) { const v = (q[0] - b.a[0]) * d[1] - (q[1] - b.a[1]) * d[0]; if (Math.abs(v) > Math.abs(m)) m = v; } s2 = m > 0 ? -1 : 1; }
        else { const ds = Q.map(dOf); s2 = Math.abs(Math.max(...ds) - b.r) < Math.abs(Math.min(...ds) - b.r) ? -1 : 1; }
        made.push(Object.assign(mkCon('tangent', { e: a.id }, { e: b.id }), { s: s2 }));
      }
      else if (ok && best) {
        const ra = { e: a.id, k: best[0] }, rb = best[1] ? { e: b.id, k: best[1] } : { e: b.id };
        // (where the spline goes on from the line's or the arc's own end it leaves that way, never back over it)
        const at = endNear(b, best[0] === 'q0' ? a.pts[0] : a.pts[a.pts.length - 1], pxToMm(8)), on = at ? { end: at } : {};
        const has = S().f.cons.some(c => c.t === 'tangent' && c.r.length === 2 && c.r.some(r => r.e === a.id && r.k === best[0]) && c.r.some(r => r.e === b.id));
        // (bending alike means leaving the same way too)
        if (t === 'tangent' || !has) made.push(Object.assign(mkCon('tangent', ra, rb), on));
        if (t === 'curvature') made.push(Object.assign(mkCon('curvature', ra, rb), has ? on : {}));
      }
    }
    else if (t === 'tangent' && two.length === 2 && two.some(e => e.t === 'ellipse')) {
      const el = two.find(e => e.t === 'ellipse'), o = two.find(e => e !== el);
      if (o.t === 'line') made.push(mkCon('tangent', { e: two[0].id }, { e: two[1].id }));
      // (a circle or an arc: outside the ellipse or within it, or round it, as they lie now)
      else if (o.t === 'circle' || o.t === 'arc') { const ds = entOutline(el, 2).map(q => Math.hypot(q[0] - o.c[0], q[1] - o.c[1])); made.push(Object.assign(mkCon('tangent', { e: two[0].id }, { e: two[1].id }), { s: Math.abs(Math.max(...ds) - o.r) < Math.abs(Math.min(...ds) - o.r) ? -1 : 1 })); }
    }
    else if (t === 'tangent' && entsSel.length === 2 && curves.length >= 1) made.push(mkCon('tangent', { e: entsSel[0].id }, { e: entsSel[1].id }));
  }
  else if (t === 'concentric') { if (curves.length >= 2) for (let i = 1; i < curves.length; i++) made.push(mkCon('concentric', { e: curves[0].id }, { e: curves[i].id })); }
  else if (t === 'normal') { if (lines.length === 1 && curves.length === 1) made.push(mkCon('normal', { e: lines[0].id }, { e: curves[0].id })); }
  else if (t === 'midpoint') { if (ptsSel.length === 1 && lines.length === 1) made.push(mkCon('midpoint', P(ptsSel[0]), { e: lines[0].id })); }
  else if (t === 'symmetric') { if (ptsSel.length === 2 && lines.length === 1) made.push(mkCon('symmetric', P(ptsSel[0]), P(ptsSel[1]), { e: lines[0].id })); }
  else if (t === 'fix') {
    const all = ptsSel.map(P).concat(...entsSel.map(x => entKeys(E(x.id)).map(k => ({ e: x.id, k }))));
    const Em = new Map(ents().map(e => [e.id, e]));
    for (const r of all) made.push(Object.assign(mkCon('fix', r), { at: hpt(Em, r).slice() }));
  }
  const HELP = { normal: 'a line and a circle or arc (the line then points at its centre)', coincident: 'two points, or a point and a curve', horizontal: 'lines, or two points', vertical: 'lines, or two points', parallel: 'two lines or more', perpendicular: 'two lines', equal: 'two lines, or two circles or arcs', tangent: 'a line or curve and a circle or arc, an ellipse and a line or circle, or a spline and the shape it meets', curvature: 'a spline and the line, arc or spline its end meets', concentric: 'two circles or arcs', midpoint: 'a point and a line', symmetric: 'two points and the line between them', fix: 'points or shapes' };
  // (a drawing tool in hand would take the clicks that choose)
  if (!made.length) { if (SK.tool !== 'select') setTool('select'); toast('Select ' + HELP[t] + ' first: click each in turn'); return; }
  const f = S().f;
  keep();
  const r = addCons(f, made);
  if (!r.ok) {
    unkeep();
    // (horizontal and vertical at once: only a line of no length is both)
    const stops = r.why === 'clash' || r.why === 'collapse' ? clashWith(f, made, 180) : [];
    // (none by itself: what holds these shapes is shown, for a start)
    const mine = new Set(made.flatMap(c => c.r.map(x => x.e))), holds = stops.length || r.why !== 'clash' ? [] : f.cons.filter(c => c.t !== 'coincident' && c.r.some(x => !x.k && mine.has(x.e)));
    SK.lit = new Set(stops.concat(holds).map(x => x.id)); drawOverlay();
    const other = { horizontal: 'vertical', vertical: 'horizontal' }[t], both = other && lines.some(l => f.cons.some(c => c.t === other && c.r.length === 1 && c.r[0].e === l.id));
    toast(r.why === 'already' ? CON_SAID[t] + ' already: nothing was added'
      : both ? 'A line held ' + other + ' cannot be ' + t + ' as well: delete its ' + other + ' mark first'
        : stops.length ? 'That cannot hold with ' + stopWords(stops) + ': not added. ' + (stops.length === 1 ? 'Delete it first: it is marked red' : 'Delete one of them first: they are marked red')
          : r.why === 'collapse' ? 'That would shrink a shape to nothing with the others: not added'
            : r.why === 'jump' ? 'That would throw the shapes far out of place: not added. Move them nearer to how you want them first' : 'That constraint cannot hold with the others (over-constrained): not added' + (holds.length ? '. What holds these shapes is marked red' : ''), true);
    return;
  }
  SK.selDone = true;
  resolve();
  if (r.loop) toast('Added, but the spline crosses itself now. Undo (Ctrl+Z) puts it back: move its points nearer to how you want it, then add it again', true);
  else if (r.bent) toast('Added. The spline’s points moved up to ' + fmtNum(r.bent, r.bent < 10 ? 1 : 0) + ' mm to bend so. Undo (Ctrl+Z) puts them back');
}
/* the constraints and dimensions in the way of another, in words: up to three of them */
function stopWords(xs) {
  const says = [...new Set(xs.map(x => (x.v !== undefined ? 'the ' + dimText(x) + ' dimension' : x.t === 'oncurve' ? 'a point held on a shape' : conShort(x.t))))];
  return says.length > 3 ? says.slice(0, 3).join(', ') + ' and others' : listed(says);
}
const CON_SAID = { coincident: 'Those are joined', horizontal: 'That is horizontal', vertical: 'That is vertical', parallel: 'Those are parallel', perpendicular: 'Those are perpendicular', equal: 'Those are equal', tangent: 'Those are tangent', curvature: 'Those bend alike', concentric: 'Those are concentric', normal: 'Those are normal', midpoint: 'That is at the middle', symmetric: 'Those are symmetric', fix: 'That is fixed' };
/* ---------- dimensions: what is measured is picked (dimPick, and dimTwo for what lies between two things), the value
   goes with the pointer, and the next click puts it there and asks for it ---------- */
function dimDrop() { SK.dimPick = null; SK.dimTwo = null; }
/* what the hint says while a dimension is being made */
function dimStepSays() {
  if (SK.dimInput) return 'Type the value, then Enter · Click elsewhere: put the value there' + (SK.dimInput.isNew ? ' · Esc: no dimension' : '');
  const D = dimOf(SK.dimPick, SK.dimTwo, SK.uv), stop = ' · Right-click or Esc: pick again';
  if (!SK.dimTwo) return (D ? 'Click where the ' + { len: 'length', dia: 'diameter', rad: 'radius' }[D.d.t] + ' goes, or click a second thing to measure to' : 'Click the second point, or a line or a circle to measure to') + stop;
  return (D && D.free ? 'Click where the value goes: above or below for the level distance, beside for the upright one, between the two for the straight one' : 'Click where the value goes') + stop;
}
/* things picked, as items of the sketch: a corner or an edge of the model stands in it as a shape of its own for now */
function dimThings(xs) {
  const all = ents().slice(), items = xs.filter(Boolean).map((x, i) => {
    const id = '~' + i;
    if (x.t === 'mpt') { all.push({ id, t: 'point', c: x.c }); return { t: 'pt', e: id, k: 'c' }; }
    if (x.t === 'ment') { all.push(Object.assign({}, x.g, { id })); return { t: 'ent', id }; }
    return x;
  });
  return { all, items };
}
/* the dimension of one thing by itself (a line, a circle, an arc), or null */
function dimAlone(a, all) { const e = a.t === 'ent' && all.find(x => x.id === a.id), t = e && SHAPE_DIM[e.t]; return t ? { t, r: [{ e: e.id }] } : null; }
/* the dimension that a, or a and b, would have with its value at uv: { d, all (the shapes it is among), free (is it for
   the pointer to say which way it goes?) }, or null */
function dimOf(a, b, uv) {
  if (!a) return null;
  const { all, items } = dimThings([a, b]), d = b ? dimBetween(items[0], items[1], all, uv) : dimAlone(items[0], all);
  if (!d) return null;
  const E = new Map(all.map(e => [e.id, e])), p = d.t === 'dist' && hpt(E, d.r[0]), q = p && hpt(E, d.r[1]);
  return { d, all, free: !!p && Math.min(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])) >= pxToMm(4) };
}
/* is what is under the pointer the thing picked already, or a point of it (a line and its own end)? */
function dimSame(a, it) {
  if (!it || sameItem(a, it) && it.t !== 'mpt' && it.t !== 'ment') return !!it;
  if (a.t === 'ment' && it.t === 'ment') return a.g === it.g;
  if (a.t === 'mpt' && it.t === 'mpt') return Math.hypot(a.c[0] - it.c[0], a.c[1] - it.c[1]) < 1e-9;
  if (!dimOf(a)) return false;
  if (it.t === 'pt' && it.e === a.id) return true;
  const D = dimOf(a, it);
  return !!D && (D.d.t === 'len' || (D.d.t !== 'ang' && Math.abs(dimMeasure(D.all, D.d)) < 1e-9));
}
function dimClick(it, sx, sy) {
  const a = SK.dimPick;
  if (!a) {
    if (it && it.t === 'dim') { dimEdit(S().f.dims.find(d => d.id === it.id)); return; }
    if (!it) return;
    SK.dimPick = it; SK.dimAt = [sx, sy];
  } else if (SK.dimTwo || !it || it.t === 'dim' || dimSame(a, it)) {
    if (!SK.dimTwo && !dimOf(a)) { if (!it) toast('Now click the second point, or a line or a circle to measure to'); return; }
    dimPlaceNew(); return;
  } else if (dimOf(a, it, uvAt(sx, sy))) { SK.dimTwo = it; SK.dimAt2 = [sx, sy]; SK.hover = null; }
  else toast('Dimension: click a line, a circle or arc, two points, a point and a line, or two lines');
  SK.uv = uvAt(sx, sy);
  sketchHint(); drawOverlay();
}
/* where the value of the dimension being made goes: at the pointer, or its usual place while the pointer is still on
   the thing it measures */
const dimSpot = () => (SK.uv && (SK.dimTwo || !SK.hover || !dimSame(SK.dimPick, SK.hover)) ? SK.uv : null);
/* the dimension picked made, its value where the pointer has it (seed: the key typed that began the value) */
function dimPlaceNew(seed) {
  const a = SK.dimPick, b = SK.dimTwo, at = dimSpot();
  if (!dimOf(a, b, SK.uv)) return;
  dimDrop();
  // a corner or an edge of the model is brought into the sketch as a fixed construction shape and measured from: now
  // there is a dimension to make, and after the state for Undo is kept, so that Undo takes both away
  keep();
  const own = x => (x.t === 'mpt' ? { t: 'pt', e: refEnt({ t: 'point', c: x.c, from: x.from }), k: 'c' } : x.t === 'ment' ? { t: 'ent', id: refEnt(x.g) } : x), A = own(a), B = b && own(b);
  makeDim(b ? dimBetween(A, B, ents(), SK.uv) : dimAlone(A, ents()), seed, at, true);
}
/* the dimension being made as it would be with a click here, drawn faintly, and in words which way it goes */
function drawDimNew(c, C) {
  // (over a second thing that can be measured to: what a click on it would give)
  const a = SK.dimPick, h2 = SK.hover, two = SK.dimTwo || (h2 && h2.t !== 'dim' && !dimSame(a, h2) ? h2 : null), D = (two && dimOf(a, two, SK.uv)) || dimOf(a);
  const E = new Map(D ? D.all.map(e => [e.id, e]) : ents().map(e => [e.id, e]));
  for (const [it, at] of [[a, SK.dimAt], [SK.dimTwo, SK.dimAt2]]) {
    if (!it) continue;
    const e = it.t === 'ment' ? it.g : it.t === 'ent' ? E.get(it.id) : null, q = it.t === 'pt' ? toScreen(hpt(E, it)) : at;
    c.strokeStyle = C.sel;
    if (e) { c.lineWidth = 2.6; strokeEnt(c, e, toScreen); }
    c.lineWidth = 2; c.beginPath(); c.arc(q[0], q[1], 6, 0, 7); c.stroke();
  }
  if (!D || !SK.uv) return;
  const d = Object.assign({ id: '~' }, D.d, { v: Math.abs(dimMeasure(D.all, D.d)) }), base = dimBase(d, E), at = dimSpot();
  if (base && at && (SK.dimTwo || !two)) d.off = [at[0] - base[0], at[1] - base[1]];
  const pl = dimPlace(d, E, toScreen);
  if (!pl) return;
  c.globalAlpha = 0.75; const box = drawDim(c, C, d, pl, false, false); c.globalAlpha = 1;
  SK.dimNew = { t: d.t, dir: d.dir || null, v: d.v };
  if (D.free) {
    const word = d.dir === 'h' ? 'level' : d.dir === 'v' ? 'upright' : 'straight', w = c.measureText(word).width + 8, x = pl.p[0], y = box.y1 + 9;
    c.fillStyle = isDark() ? 'rgba(28,31,36,0.85)' : 'rgba(255,255,255,0.88)'; c.fillRect(x - w / 2, y - 7, w, 14);
    c.fillStyle = C.dim; c.fillText(word, x, y + 0.5);
  }
}
/* the dimension between two things among the shapes all, its value to go at uv (or null: none) */
function dimBetween(a, b, all, uv) {
  const E = new Map(all.map(e => [e.id, e]));
  // (a circle, an arc or an ellipse with something else: its centre)
  const round = x => { const e = x.t === 'ent' && E.get(x.id); return e && /^(circle|arc|ellipse)$/.test(e.t) ? { t: 'pt', e: e.id, k: 'c' } : x; };
  a = round(a); b = round(b);
  if (a.t === 'pt' && b.t === 'pt') {
    const p = hpt(E, a), q = hpt(E, b), dir = dimDir(p, q, uv || p, pxToMm(1)), d = { t: 'dist', r: [{ e: a.e, k: a.k }, { e: b.e, k: b.k }] };
    if (dir) { d.dir = dir; d.s = (dir === 'h' ? q[0] - p[0] : q[1] - p[1]) < 0 ? -1 : 1; }
    return d;
  }
  const pt = a.t === 'pt' ? a : b.t === 'pt' ? b : null, ln = [a, b].find(x => x.t === 'ent' && E.get(x.id).t === 'line');
  if (pt && ln) {
    // (a line and its own end: how long it is)
    const L = E.get(ln.id), p = hpt(E, pt); if ([L.a, L.b].some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6)) return { t: 'len', r: [{ e: ln.id }] };
    const d = { t: 'pl', r: [{ e: pt.e, k: pt.k }, { e: ln.id }] }; d.s = dimMeasure(all, d) < 0 ? -1 : 1; return d;
  }
  if (a.t === 'ent' && b.t === 'ent' && a.id !== b.id && E.get(a.id).t === 'line' && E.get(b.id).t === 'line') {
    const d = { t: 'ang', r: [{ e: a.id }, { e: b.id }] };
    {
      // the angle inside the corner where the lines meet; if they do not meet, the acute one
      const l1 = E.get(a.id), l2 = E.get(b.id), nr = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6, u = lineDir(l1), w = lineDir(l2);
      const f1 = nr(l1.b, l2.a) || nr(l1.b, l2.b), f2 = nr(l2.b, l1.a) || nr(l2.b, l1.b), meet = nr(l1.a, l2.a) || nr(l1.a, l2.b) || f1;
      if (meet ? f1 !== f2 : u[0] * w[0] + u[1] * w[1] < 0) d.rev = true;
    }
    const m = dimMeasure(all, d);
    if (Math.abs(Math.sin(m * Math.PI / 180)) < 1e-6) { const d2 = { t: 'pl', r: [{ e: b.id, k: 'a' }, { e: a.id }] }; d2.s = dimMeasure(all, d2) < 0 ? -1 : 1; return d2; }
    d.s = m < 0 ? -1 : 1; return d;
  }
  return null;
}
/* a new dimension, its value asked for. at: where its value was placed, in the sketch; kept: the state for Undo is kept already */
function makeDim(d, seed, at, kept) {
  d.id = sketchId('d');
  const v = dimMeasure(ents(), d);
  d.v = d.t === 'ang' ? Math.abs(v) : Math.abs(v); d.x = fmtNum(d.v, 4);
  if (!kept) keep();
  S().f.dims.push(d);
  if (at) dimPut(d, at); else dimClear([d]);
  drawOverlay();
  dimEdit(d, true, seed);
  if (SK.dimInput) Object.assign(SK.dimInput, { kept: SK.undo[SK.undo.length - 1], placed: !!at });
}
const DIM_JUMP = 'That value would throw the shapes far out of place';
/* the value of a dimension typed in place: a number, a unit, an expression or a #variable */
function dimEdit(d, isNew, seed) {
  if (!d) return;
  dimInputClose();
  const inp = h('input', { type: 'text', class: 'cad-diminput', id: 'dimInput', value: seed || d.x || fmtNum(d.v), spellcheck: 'false', 'aria-label': 'The dimension’s value' });
  document.getElementById('stage').append(inp);
  // (first: what the box says before anything is typed; null, when a digit typed opened it)
  SK.dimInput = { d, inp, isNew, first: seed ? null : inp.value };
  dimInputAt(SK.dimInput); sketchHint();
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') dimInputCommit(); else if (e.key === 'Escape') dimInputClose(true); });
  // typed: the key that began it is in the box already; clicked: the view takes the focus first, so wait for it
  if (seed) { inp.focus(); inp.setSelectionRange(seed.length, seed.length); } else setTimeout(() => dimInputFocus(SK.dimInput, inp), 0);
}
/* the box given the keyboard, all of it chosen (what was typed in the meantime is left as it is) */
function dimInputFocus(D, inp) {
  if (!D || D.inp !== inp) return;
  inp.focus();
  if (D.early) inp.setSelectionRange(inp.value.length, inp.value.length); else inp.select();
}
/* a key pressed while the box is open but does not have the keyboard yet (someone quick, or a slow machine): it is the box's */
function dimInputKey(key) {
  const D = SK.dimInput;
  if (document.activeElement === D.inp) return false;
  if (key === 'Enter') { dimInputCommit(); return true; }
  if (!/^[0-9.#(+-]$/.test(key)) return false;
  D.inp.value = (D.early ? D.inp.value : '') + key; D.early = true; dimInputFocus(D, D.inp);
  return true;
}
function dimInputAt({ d, inp }) { const pos = SK.dimPos && SK.dimPos.get(d.id) || [V.w / 2, V.h / 2]; inp.style.left = Math.max(4, pos[0] - 50) + 'px'; inp.style.top = Math.max(4, pos[1] - 13) + 'px'; }
/* the box left for something else (another tool, Finish): what was typed is taken; a new dimension with nothing typed
   is not kept at a size nobody gave. What to say of it, or null */
function dimInputLeave() {
  const D = SK.dimInput;
  if (!D) return null;
  const typed = D.inp.value !== D.first;
  const refused = typed ? dimInputCommit() : null;
  if (!SK.dimInput) return refused;
  dimInputClose(D.isNew || typed);
  return typed ? 'The value typed could not be read, so it is not taken' : D.isNew ? 'No size was typed for the new dimension, so it is not kept (Enter in its box keeps the size it shows)' : null;
}
/* the value in the box taken (or refused: what is said of it returned) */
function dimInputCommit() {
  const D = SK.dimInput;
  if (!D) return;
  const { d, inp } = D, txt = inp.value.trim();
  let v, refused = null;
  // (what a saved dimension says already reads as it did)
  try { v = !D.isNew && txt === d.x ? evalExpr(txt, app.result ? app.result.vars : {}, d.t === 'ang' ? 'ang' : 'len') : typedLen(txt, d.t === 'ang' ? 'ang' : 'len'); }
  catch (err) { sayBad('That value: ' + err.message); inp.focus(); return; }
  if (d.t !== 'ang' && !(v > 0) && !(d.t === 'dist' && v === 0)) { sayBad('A dimension must be more than 0'); inp.focus(); return; }
  badOff();
  if (!D.isNew) keep();
  d.v = v; d.x = txt;
  const f = S().f, r = solveDim(f.ents, f.cons, f.dims, d, dimMoves(f, d), { iters: 100 }), unit = d.t === 'ang' ? '°' : ' mm';
  if (!r.ok) {
    const fixed = r.why === 'clash' && D.isNew && addsNothing(f.ents, f.cons, f.dims, d) ? fmtNum(Math.abs(dimMeasure(f.ents, d)), 3) + unit : null;
    dropStep();
    refused = r.why === 'jump' ? DIM_JUMP + ': taken back' : fixed ? 'The others already fix this at ' + fixed + ': it cannot be ' + fmtNum(v, 3) + unit + ' as well (over-constrained). Taken back' : 'That dimension cannot hold with the others (over-constrained): taken back';
    toast(refused, true);
  }
  else if (D.isNew && addsNothing(f.ents, f.cons, f.dims, d)) { SK.dimSaid = { id: d.id, text: 'This dimension adds nothing: the others already fix it at ' + fmtNum(v, 3) + unit + '. While it is here they cannot be changed to anything else: delete it to free them' }; toast(SK.dimSaid.text, true); }
  inp.remove(); SK.dimInput = null;
  resolve();
  // (the value typed may have brought it over another's: one placed by hand stays)
  if (D.isNew && !D.placed) { dimClear(f.dims.filter(x => x.id === d.id)); drawOverlay(); }
  return refused;
}
function dimInputClose(cancel) {
  const D = SK.dimInput;
  if (!D) return;
  D.inp.remove(); SK.dimInput = null;
  // Esc on a new dimension takes it away (and an edge of the model brought in for it); otherwise it stays as it was
  if (cancel && D.isNew) { badOff(); if (SK.undo[SK.undo.length - 1] === D.kept) dropStep(); else S().f.dims = S().f.dims.filter(x => x.id !== D.d.id); resolve(); return; }
  drawOverlay(); sketchHint();
}
/* ---------- the overlay ---------- */
const regionCache = new Map();
export function regionsCached(f) { const key = f.id + ':' + JSON.stringify(f.ents); let R = regionCache.get(key); if (!R) { R = regionsOf(f.ents); regionCache.set(key, R); if (regionCache.size > 60) regionCache.delete(regionCache.keys().next().value); } return R; }
/* a sketch's regions cut by the model's edges that lie in its plane (the kernel says which: each sketch's report has
   them), so the part of a circle on a face and the part that hangs over the face's edge are two regions. A piece is
   one only inside a region of the sketch itself: the rest of the face is not a region. */
export function regionsSplit(f) {
  const rep = app.result && app.result.features ? app.result.features.find(r => r.id === f.id) : null, extra = rep && rep.info && rep.info.extra;
  const plain = regionsCached(f);
  if (!extra || !extra.length || !plain.length) return plain;
  const key = f.id + ':cut:' + JSON.stringify(f.ents) + JSON.stringify(extra);
  let R = regionCache.get(key);
  if (!R) { try { R = regionsOf(f.ents.concat(extra)).filter(r => regionAt(plain, r.pt)); } catch (err) { R = plain; } if (!R.length) R = plain; regionCache.set(key, R); if (regionCache.size > 60) regionCache.delete(regionCache.keys().next().value); }
  return R;
}
/* the regions to show and pick for a sketch now: cut by the model, except while a feature that takes whole regions
   is open (none does now: a feature made before regions were cut is given its pieces as it is opened) */
export function regionsShown(f) { const E = app.editing; return E && ('regions' in E.f || 'sections' in E.f) && !E.f.split ? regionsCached(f) : regionsSplit(f); }
/* a feature made before regions were cut, opened again: its whole regions as the pieces they are cut into (for a cut,
   the model's holes inside them too, which it took where they were empty), so each piece can be taken out or put
   back. What it makes is the same until a piece is clicked. */
export function splitPts(f, pts, fill) {
  const plain = regionsCached(f), chosen = new Set((pts || []).map(q => regionAt(plain, q)).filter(Boolean));
  if (fill) for (const r of plain) if (!chosen.has(r) && r.outer.src && r.outer.src.every(e => e && e.ref) && [...chosen].some(c => (c.holes || []).some(hole => inside(hole, r.pt)))) chosen.add(r);
  return regionsSplit(f).filter(r => chosen.has(regionAt(plain, r.pt))).map(r => r.pt.map(v => +v.toFixed(6)));
}
/* the regions a new extrude starts with: every piece of the sketch's regions that are not holes (fill, for a cut:
   the model's holes too) */
export function splitDefaultPts(f, fill) {
  const plain = regionsCached(f), D = new Set(defaultRegionPts(f.ents, fill).map(q => regionAt(plain, q)));
  return regionsSplit(f).filter(r => D.has(regionAt(plain, r.pt))).map(r => r.pt.map(v => +v.toFixed(6)));
}
/* the sketches the overlay shows (and can be picked in): applied, visible, with a frame */
export function shownSketches() {
  const out = [], frames = app.result ? app.result.frames : {}, n = app.sketch ? app.sketch.at : app.editing ? app.editing.at : appliedCount(app.doc);
  // a hidden sketch shows only while it is the one the feature being edited uses (its profile, its path, one of its
  // sections): a feature's dialog does not bring every hidden sketch back into the view
  const E = app.editing, mine = E ? new Set([E.f.sketch, E.f.path, ...(E.f.sections || []).map(x => x.sketch)].filter(x => typeof x === 'string')) : new Set();
  app.doc.features.forEach((f, i) => { if (f.type === 'sketch' && i < n && !f.suppressed && (!f.hide || mine.has(f.id)) && frames[f.id]) out.push({ f, F: frames[f.id] }); });
  return out;
}
/* the planes the overlay shows: the three standard ones and the Plane features before the bar */
export function shownPlanes() {
  const out = [], frames = app.result ? app.result.frames : {}, n = app.sketch ? app.sketch.at : app.editing ? app.editing.at : appliedCount(app.doc);
  const hide = app.doc.hide || {};
  for (const [k, P] of Object.entries(STD_PLANES)) if (!hide[k]) out.push({ key: { std: k }, F: P, name: P.name, std: true });
  app.doc.features.forEach((f, i) => { if (f.type === 'plane' && i < n && !f.suppressed && !f.hide && frames[f.id]) out.push({ key: { feature: f.id }, F: frames[f.id], name: f.name }); });
  return out;
}
const planeSize = () => { let s = 0; for (const o of V.parts.values()) { const b = o.userData.p.bbox; s = Math.max(s, ...b[1].map((v, i) => Math.abs(v - b[0][i]))); } return s ? Math.max(10, s * 0.3) : 30; };
export function planeCorners(P) { const s = P.std ? planeSize() : planeSize() * 0.8; return [[-s, -s], [s, -s], [s, s], [-s, s]].map(q => toWorld(P.F, q)); }
const inPoly = (P, q) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/* a plane's name, by its corner: where it is written, and which plane's is under a screen point */
const LABEL_FONT = '11px system-ui, sans-serif', labelSpot = cs => [cs[3][0] + 4, cs[3][1] + 13];
export function labelAt(sx, sy) {
  const cv = document.getElementById('over'), c = cv && !app.sketch && !app.drw && cv.getContext('2d');
  if (!c) return null;
  c.save(); c.font = LABEL_FONT;
  const P = shownPlanes().reverse().find(x => { const [x0, y0] = labelSpot(planeCorners(x).map(project)); return sx >= x0 - 2 && sx <= x0 + c.measureText(x.name).width + 2 && sy >= y0 - 11 && sy <= y0 + 4; });
  c.restore();
  return P ? { kind: 'plane', ...P.key, name: P.name } : null;
}
/* what of the overlay is under a screen point: a plane, or a sketch's region, shape or point. face: the face of the model
   there (pickAt), which hides a region behind it. all: a plane's border counts behind a part too */
export function overlayPick(sx, sy, want, { face, all } = {}) {
  if (want === 'plane' || want === 'any') {
    // anywhere in a plane counts; where planes overlap on screen, the one in front there (nearest the eye)
    let best = null, bz = -Infinity;
    const r = rayAt(sx, sy);
    for (const P of shownPlanes()) {
      const cs = planeCorners(P).map(project), inside = inPoly(cs, [sx, sy]);
      if (!inside) { const e = edgeNear(cs, sx, sy); if (e.d >= 8 || (!all && behindFace(e.p, pickAt(e.p[0], e.p[1], 'face')))) continue; }
      const uv = rayPlane(r, P.F), z = uv ? project(toWorld(P.F, uv))[2] : -Infinity, zz = inside ? z : -1e30;   // (a plane seen edge on: by its line, behind any plane the pointer is in)
      if (zz > bz || !best) { bz = zz; best = P; }
    }
    if (best) return { kind: 'plane', ...best.key, name: best.name };
  }
  for (const { f, F } of shownSketches().reverse()) {
    const uv = rayPlane(rayAt(sx, sy), F);
    if (!uv) continue;
    if (want === 'sketchLine' || want === 'sketch' || want === 'sketchPoint') {
      let best = null, bd = 6;
      for (const e of f.ents) { const d = e.t === 'point' ? Math.hypot(...project(toWorld(F, e.c)).slice(0, 2).map((v, i) => v - [sx, sy][i])) : distToEnt(e, uv) / pxToMm(1); if (d < bd && (want !== 'sketchLine' || e.t === 'line')) { bd = d; best = e; } }
      if (best) return { kind: 'sketchEnt', sketch: f.id, ent: best.id };
      continue;
    }
    if (want === 'regions' || want === 'any' || want === 'region') { const R = regionsShown(f), r = regionAt(R, uv); if (r && !behindFace(project(toWorld(F, uv)), face)) return { kind: 'region', sketch: f.id, pt: r.pt.map(v => +v.toFixed(6)) }; }
  }
  return null;
}
/* the nearest point of a closed outline on the screen, with its depth, and how far it is */
function edgeNear(cs, sx, sy) { let d = Infinity, p = null; for (let i = 0; i < cs.length; i++) { const a = cs[i], b = cs[(i + 1) % cs.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((sx - a[0]) * dx + (sy - a[1]) * dy) / L2)); const n = Math.hypot(a[0] + dx * t - sx, a[1] + dy * t - sy); if (n < d) { d = n; p = a.map((v, k) => v + (b[k] - v) * t); } } return { d, p }; }
const COLS = () => (isDark() ? { ink: '#e9e6df', free: '#4f9ef0', con: '#9aa3ae', sel: '#f0a040', hov: '#f7c27a', plane: 'rgba(120,170,220,', glyph: '#1c1f24', glyphBg: '#cfd6de', dim: '#f2d27a', sk: '#7fb2e8', region: 'rgba(224,137,46,' }
  : { ink: '#1f232a', free: '#1f6fd0', con: '#7c8591', sel: '#d0701a', hov: '#e9a14a', plane: 'rgba(60,110,170,', glyph: '#fff', glyphBg: '#4a5360', dim: '#8a5a00', sk: '#3d6fa8', region: 'rgba(224,137,46,' });
export function drawOverlay() {
  const cv = document.getElementById('over');
  if (!cv) return;
  const c = cv.getContext('2d'), pr = cv.width / Math.max(1, V.w), C = COLS();
  c.setTransform(pr, 0, 0, pr, 0, 0);
  c.clearRect(0, 0, V.w, V.h);
  c.lineCap = 'round'; c.lineJoin = 'round';
  // (a drawing open: the overlay is its sheet of paper)
  if (app.drw && appHooks.cadSheet) { appHooks.cadSheet(c); V.overlays = []; return; }
  if (app.sketch) emit('step');
  const ed = app.editing, field = ed && ed.field, selKey = x => JSON.stringify(x);
  const selected = new Set(app.sel.filter(s => s.kind === 'plane' || s.kind === 'region').map(selKey));
  // planes
  if (!app.sketch) for (const P of shownPlanes()) {
    const cs = planeCorners(P).map(project), key = selKey(Object.assign({ kind: 'plane' }, P.key, { name: P.name }));
    const isSel = selected.has(key) || (ed && fieldHasPlane(ed, P.key)), isHov = app.hover && app.hover.kind === 'plane' && selKey(app.hover) === key;
    c.beginPath(); cs.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath();
    c.fillStyle = C.plane + (isSel ? '0.28)' : isHov ? '0.2)' : '0.04)'); c.fill();
    c.strokeStyle = isSel ? C.sel : isHov ? C.hov : C.plane + '0.45)'; c.lineWidth = isSel || isHov ? 2 : 1; c.stroke();
    c.fillStyle = isSel ? C.sel : C.plane + '0.9)'; c.font = LABEL_FONT; c.fillText(P.name, ...labelSpot(cs));
  }
  // sketches not being edited: their shapes, and their regions lit when they can be chosen
  // (one a Hole's panel has changed: as it is there)
  for (const { f: f0, F } of shownSketches()) {
    const f = app.editing && app.editing.made && app.editing.made.id === f0.id ? app.editing.made : f0;
    if (app.sketch && app.sketch.f.id === f.id) continue;
    const P = uv => project(toWorld(F, uv)), regionsOn = !field || field.kind === 'regions' || field.kind === 'sections';
    if (regionsOn) for (const r of regionsShown(f)) {
      const key = selKey({ kind: 'region', sketch: f.id, pt: r.pt.map(v => +v.toFixed(6)) });
      const chosen = selected.has(key) || (ed && fieldHasRegion(ed, f.id, r.pt)), hov = app.hover && app.hover.kind === 'region' && selKey(app.hover) === key;
      if (!chosen && !hov) continue;
      c.beginPath();
      for (const ring of [r.outer, ...r.holes]) ring.forEach((p, i) => { const s = P(p); if (i) c.lineTo(s[0], s[1]); else c.moveTo(s[0], s[1]); });
      c.fillStyle = C.region + (chosen ? '0.45)' : '0.25)'); c.fill('evenodd');
    }
    for (const e of f.ents) {
      const hl = app.hover && app.hover.kind === 'sketchEnt' && app.hover.ent === e.id;
      c.strokeStyle = hl ? C.hov : C.sk; c.lineWidth = hl ? 2.5 : 1.3; c.setLineDash(e.k ? [5, 4] : []);
      strokeEnt(c, e, P);
    }
    c.setLineDash([]);
  }
  // the edges the feature being edited is of, thick and through the part
  for (const e of editedEdges()) { c.strokeStyle = C.sel; c.lineWidth = 4; c.beginPath(); for (let k = 0; k < e.length; k += 6) { const a = project([e[k], e[k + 1], e[k + 2]]), b = project([e[k + 3], e[k + 4], e[k + 5]]); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); } c.stroke(); }
  // the origin: a dot and the three axes
  if (!app.sketch && !(app.doc.hide || {}).origin) {
    const o = project([0, 0, 0]), L = pxToMm(26);
    c.lineWidth = 1.5; c.font = '10px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const [ax, col, nm] of [[[L, 0, 0], '#d04a3a', 'x'], [[0, L, 0], '#3a9a4a', 'y'], [[0, 0, L], '#3a6fd0', 'z']]) { const q = project(ax); c.strokeStyle = col; c.beginPath(); c.moveTo(o[0], o[1]); c.lineTo(q[0], q[1]); c.stroke(); c.fillStyle = col; c.fillText(nm, o[0] + (q[0] - o[0]) * 1.25, o[1] + (q[1] - o[1]) * 1.25); }
    c.fillStyle = C.ink; c.beginPath(); c.arc(o[0], o[1], 2.5, 0, 7); c.fill();
    c.textAlign = 'start'; c.textBaseline = 'alphabetic';
  }
  SK.mlabels = [];
  if (app.sketch && app.sketch.F) drawSketch(c, C);
  else { SK.labels = []; if (!V.fly) modelDims(c, C); }
  if (SK.box || boxSel) { const b = SK.box || boxSel; c.setLineDash([4, 3]); c.strokeStyle = C.sel; c.lineWidth = 1; c.strokeRect(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1), Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0)); c.setLineDash([]); }
  // what overlays add to the view's bounds (so Fit takes them in)
  V.overlays = [];
  for (const { f, F } of shownSketches()) for (const e of f.ents) for (const p of entOutline(e, 45)) V.overlays.push(toWorld(F, p));
  if (app.sketch && app.sketch.F) for (const e of ents()) for (const p of entOutline(e, 45)) V.overlays.push(toWorld(app.sketch.F, p));
  // (what an assembly draws over the view: the handle on the part selected)
  if (appHooks.cadOverlay) appHooks.cadOverlay(c);
}
/* ---------- dimensions on the model: a sketch's, shown without opening it, and changed by a double-click ---------- */
const DIMS_KEY = 'jekcad-dims';
export const dimsShown = () => { try { return localStorage.getItem(DIMS_KEY) !== 'off'; } catch (err) { return true; } };
export function setDimsShown(v) { try { if (v) localStorage.removeItem(DIMS_KEY); else localStorage.setItem(DIMS_KEY, 'off'); } catch (err) { /* this visit */ } drawOverlay(); }
/* the sketches of the feature picked in the list: itself, or what it was made from */
function pickedSketches() {
  const f = app.picked && app.doc.features.find(x => x.id === app.picked);
  if (!f) return [];
  return f.type === 'sketch' ? [f.id] : [f.sketch, f.path, ...(f.sections || []).map(x => x.sketch)].filter(x => typeof x === 'string');
}
function dimText(d) { return (d.t === 'dia' ? 'Ø ' : d.t === 'rad' ? 'R ' : '') + fmtNum(d.v, 3) + (d.t === 'ang' ? '°' : '') + (d.x && /[#a-z(]/i.test(d.x.replace(/\b(mm|cm|in|m|deg|rad)\b/g, '')) ? ' (' + d.x + ')' : ''); }
/* how wide a dimension's value is written (the font it is written in left set) */
const dimWidth = (c, d) => { c.font = '600 12px system-ui, sans-serif'; return c.measureText(dimText(d)).width + 10; };
function drawDim(c, C, d, at, sel, hov) {
  c.strokeStyle = C.dim; c.lineWidth = 1; c.font = '11px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const ln of at.lines) { c.beginPath(); c.moveTo(ln[0][0], ln[0][1]); c.lineTo(ln[1][0], ln[1][1]); c.stroke(); }
  // arrowheads: each a tip and the point it points away from (a length's line has one at each end by default)
  c.fillStyle = C.dim;
  for (const [tip, from] of at.arrows || (at.lines.length === 3 ? [[at.lines[2][0], at.lines[2][1]], [at.lines[2][1], at.lines[2][0]]] : [])) {
    const dx = tip[0] - from[0], dy = tip[1] - from[1], L = Math.hypot(dx, dy); if (L < 14) continue;
    const ux = dx / L, uy = dy / L; c.beginPath(); c.moveTo(tip[0], tip[1]); c.lineTo(tip[0] - ux * 8 - uy * 3, tip[1] - uy * 8 + ux * 3); c.lineTo(tip[0] - ux * 8 + uy * 3, tip[1] - uy * 8 - ux * 3); c.closePath(); c.fill();
  }
  const w = dimWidth(c, d), txt = dimText(d);
  c.fillStyle = sel ? C.sel : hov ? C.hov : isDark() ? 'rgba(28,31,36,0.85)' : 'rgba(255,255,255,0.88)';
  c.fillRect(at.p[0] - w / 2, at.p[1] - 8, w, 16);
  c.fillStyle = d.err ? '#d04040' : sel ? '#fff' : hov ? '#1f232a' : C.dim; c.fillText(txt, at.p[0], at.p[1] + 0.5);
  return { x0: at.p[0] - w / 2, x1: at.p[0] + w / 2, y0: at.p[1] - 8, y1: at.p[1] + 8 };
}
function modelDims(c, C) {
  const picked = new Set(pickedSketches()), frames = app.result ? app.result.frames : {}, n = app.editing ? app.editing.at : appliedCount(app.doc), all = dimsShown();
  app.doc.features.forEach((f, i) => {
    if (f.type !== 'sketch' || i >= n || f.suppressed || !frames[f.id]) return;
    const isPicked = picked.has(f.id);
    if (!isPicked && (f.hide || !all)) return;
    const F = frames[f.id], P = uv => project(toWorld(F, uv)), E = new Map(f.ents.map(e => [e.id, e]));
    // a picked sketch that is hidden shows its shapes too, so its dimensions have something to measure
    if (isPicked) { for (const e of f.ents) { c.strokeStyle = C.sel; c.lineWidth = 1.6; c.setLineDash(e.k ? [5, 4] : []); strokeEnt(c, e, P); } c.setLineDash([]); }
    for (const d of f.dims) {
      // (one that only holds a shape brought in from the model is not a size of the sketch's)
      if (!d.r.some(r => { const e = E.get(r.e); return e && !e.ref; })) continue;
      const at = dimPlace(d, E, P);
      if (!at) continue;
      const hov = SK.mhover && SK.mhover.dim === d.id;
      SK.mlabels.push(Object.assign(drawDim(c, C, d, at, false, hov), { sketch: f.id, dim: d.id, p: at.p }));
    }
  });
  c.textAlign = 'start'; c.textBaseline = 'alphabetic';
}
export function modelDimAt(sx, sy) { return (SK.mlabels || []).find(b => sx >= b.x0 && sx <= b.x1 && sy >= b.y0 && sy <= b.y1) || null; }
export function modelDimHover(L) { if ((SK.mhover && SK.mhover.dim) !== (L && L.dim)) { SK.mhover = L; drawOverlay(); } }
/* the shapes a dimension is let move when its value is typed: of those it measures, the one least held by
   everything else (so an angle turns the loose line, not the shape it leans on) */
function dimMoves(f, d) {
  // (measured from where a corner was: the line it is the size of is let move, and the points left at its corners)
  const cut = d.r.filter(r => (f.ents.find(e => e.id === r.e) || {}).cut).map(r => r.e), on = id => f.cons.filter(c => c.t === 'oncurve' && c.r[0].e === id).map(c => c.r[1].e);
  if (cut.length) { const own = on(cut[0]).filter(l => d.r.every(r => r.e === l || (cut.includes(r.e) && on(r.e).includes(l)))); if (own.length) return own.concat(cut); }
  const ids = [...new Set(d.r.map(x => x.e).filter(id => id !== 'origin'))];
  const held = id => { const e = f.ents.find(x => x.id === id); return (e && e.ref ? 1000 : 0) + f.cons.filter(c => c.r.some(x => x.e === id)).length + f.dims.filter(x => x !== d && x.id !== d.id && x.r.some(y => y.e === id)).length; };
  const n = ids.map(held), least = Math.min(...n);
  // (equally held: the one picked last, so the first stays as the thing measured from)
  const pick = ids.filter((id, i) => n[i] === least);
  return pick.slice(-1);
}
/* a sketch's dimension typed again from the model view: the sketch is solved with it, and the model follows */
export function modelDimEdit(L) {
  const f = app.doc.features.find(x => x.id === L.sketch), d = f && f.dims.find(x => x.id === L.dim);
  if (!d || !editGate()) return false;
  const old = document.getElementById('dimInput'); if (old) old.remove();
  const inp = h('input', { type: 'text', class: 'cad-diminput', id: 'dimInput', value: d.x || fmtNum(d.v), spellcheck: 'false', 'aria-label': 'The dimension’s value' });
  inp.style.left = Math.max(4, L.p[0] - 50) + 'px'; inp.style.top = Math.max(4, L.p[1] - 13) + 'px';
  document.getElementById('stage').append(inp);
  let done = false;
  const close = () => { if (done) return; done = true; inp.remove(); };
  const commit = () => {
    if (done) return;
    const txt = inp.value.trim();
    if (txt === (d.x || fmtNum(d.v))) { close(); return; }
    let v;
    try { v = typedLen(txt, d.t === 'ang' ? 'ang' : 'len'); }
    catch (err) { sayBad('That value: ' + err.message); inp.focus(); return; }
    if (d.t !== 'ang' && !(v > 0) && !(d.t === 'dist' && v === 0)) { sayBad('A dimension must be more than 0'); inp.focus(); return; }
    badOff();
    const g = JSON.parse(JSON.stringify(f)), gd = g.dims.find(x => x.id === d.id);
    gd.v = d.t === 'ang' ? v : Math.abs(v); gd.x = txt;
    const r = solveDim(g.ents, g.cons, g.dims, gd, dimMoves(g, gd), { iters: 100 });
    close();
    if (!r.ok) { toast((r.why === 'jump' ? DIM_JUMP : 'That dimension cannot hold with the others (over-constrained)') + ': left as it was', true); return; }
    checkpoint();
    carryRegions(app.doc, f.id, f.ents, g.ents);
    f.ents = g.ents; f.dims = g.dims;
    changed();
    // the part grown past the edge of the view: fitted again, so its other dimensions can still be reached
    regenDone().then(() => {
      if (app.sketch || V.fly) return;
      for (const o of V.parts.values()) { const b = o.userData.p.bbox; for (const x of [0, 1]) for (const y of [0, 1]) for (const z of [0, 1]) { const q = project([b[x][0], b[y][1], b[z][2]]); if (q[0] < 0 || q[0] > V.w || q[1] < 0 || q[1] > V.h) { fit(); return; } } }
    });
  };
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') commit(); else if (e.key === 'Escape') close(); });
  inp.addEventListener('blur', () => setTimeout(commit, 0));
  setTimeout(() => { inp.focus(); inp.select(); }, 0);
  return true;
}
let boxSel = null;
export function setBoxSel(b) { boxSel = b; drawOverlay(); }
function fieldHasPlane(ed, key) { const f = ed.f, fk = ed.field && ed.field.key; const v = fk ? f[fk] : null; return v && !Array.isArray(v) && ((key.std && v.std === key.std) || (key.feature && v.feature === key.feature)); }
const REGION_OF = new WeakMap();
function fieldHasRegion(ed, sk, pt) {
  const f = ed.f, near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-5;
  const R = regionsShown(app.doc.features.find(x => x.id === sk) || { id: sk, ents: [] });
  // (asked of every region at every drawing: each place is looked up once)
  let M = REGION_OF.get(R); if (!M) REGION_OF.set(R, M = new Map());
  const regionOf = q => { const k = q[0] + ',' + q[1]; if (!M.has(k)) M.set(k, regionAt(R, q)); return M.get(k); };
  const mine = regionOf(pt);
  if (f.sketch === sk && (f.regions || []).some(q => regionOf(q) === mine || near(q, pt))) return true;
  return (f.sections || []).some(s => s.sketch === sk && (s.regions || []).some(q => regionOf(q) === mine));
}
/* a picture in the sketch: drawn on its plane, faint, under the lines (the plane seen square on or from a side; in
   fly mode's perspective it is drawn as if from far off) */
const PICS = new Map();
function drawPicture(c, e, P) {
  let m = PICS.get(e.id);
  if (!m || m.data !== e.data) { const img = new Image(); m = { data: e.data, img, ok: false }; img.onload = () => { m.ok = true; drawOverlay(); }; img.src = e.data; PICS.set(e.id, m); }
  if (!m.ok || !m.img.naturalWidth) return;
  const q = imageCorners(e), o = P(q[3]), x = P(q[2]), y = P(q[0]), iw = m.img.naturalWidth, ih = m.img.naturalHeight;
  c.save(); c.globalAlpha = 0.55;
  c.transform((x[0] - o[0]) / iw, (x[1] - o[1]) / iw, (y[0] - o[0]) / ih, (y[1] - o[1]) / ih, o[0], o[1]);
  c.drawImage(m.img, 0, 0); c.restore();
}
/* a picture file, put in the sketch to draw over: 100 mm wide to begin with, its bottom left at the origin */
function imageOpen() {
  chooseFile({ kinds: ['png', 'jpg', 'webp'], accept: 'image/png,image/jpeg,image/webp,image/gif', title: 'A picture to draw over' }).then(got => {
    const fl = got && got.file; if (!fl || !S()) return;
    if (fl.size > 2e6) { toast('That picture is ' + (fl.size / 1e6).toFixed(1) + ' MB: one under 2 MB can be put in a sketch', true); return; }
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        if (!S()) return;
        const e = { id: sketchId('i'), t: 'image', c: [0, 0], w: 100, ar: img.naturalHeight / (img.naturalWidth || 1), rot: 0, data: String(rd.result), k: true };
        keep(); S().f.ents.push(e); resolve(); entEdit(e.id);
        toast('The picture is in the sketch, 100 mm wide: set its width, and drag it by its corner point');
        // (all of it in view: where the view was close in on something small it is drawn back, about its middle)
        const past = Math.max(...imageCorners(e).map(toScreen).map(q => Math.max(Math.abs(2 * q[0] / V.w - 1), Math.abs(2 * q[1] / V.h - 1))));
        if (past > 1) animateTo(V.q, V.target, V.hh * past * 1.1);
      };
      img.onerror = () => toast('That file is not a picture this browser can read', true);
      img.src = String(rd.result);
    };
    rd.readAsDataURL(fl);
  });
  SK.tool = 'select'; sketchBar();
}
/* a small panel for what a text, a picture or a conic is, beyond where it is: its words and height, its width, its
   rho. Opened by a double-click on it (and as a text or a picture is put in). */
export function entEdit(id, fresh) {
  const e = entById(id), old = document.getElementById('skEdit');
  if (old) old.remove();
  const kind = e && (e.t === 'text' ? 'text' : e.t === 'image' ? 'image' : e.t === 'spline' && e.cn ? 'conic' : e.t === 'spline' && e.of ? 'offset' : null);
  if (!kind || e.ref) return false;
  const v = kind === 'text' ? { s: e.s, h: String(e.h), rot: String(e.rot), font: e.font || 'sans' } : kind === 'image' ? { w: String(e.w), rot: String(e.rot) } : kind === 'offset' ? { d: String(e.of.d) } : { cn: String(e.cn) };
  const close = () => { const p = document.getElementById('skEdit'); if (p) p.remove(); };
  const apply = () => {
    const vars = app.result ? app.result.vars : {}, n = {};
    try { for (const [k, unit] of Object.entries({ h: 'len', w: 'len', d: 'len', rot: 'ang', cn: 'num' })) if (k in v) n[k] = typedExpr(v[k], vars, unit); } catch (err) { sayBad('That value: ' + err.message); return; }
    if (kind === 'text' && !v.s.trim()) { toast('Type the text first', true); return; }
    if ((n.h !== undefined && !(n.h > 0)) || (n.w !== undefined && !(n.w > 0))) { sayBad('A size must be more than 0'); return; }
    if (kind === 'offset' && Math.abs(n.d) < 1e-6) { sayBad('An offset of 0 would lie on its curve: type another distance'); return; }
    if (kind === 'conic' && !(n.cn > 0 && n.cn < 1)) { sayBad('Rho is between 0 and 1: 0.5 is a parabola, less an ellipse, more a hyperbola'); return; }
    const t = entById(id); if (!t) { close(); return; }
    badOff(); keep();
    if (kind === 'text') { t.s = v.s.slice(0, 200); t.h = n.h; t.rot = n.rot; if (v.font && v.font !== 'sans') t.font = v.font; else delete t.font; }
    else if (kind === 'image') { t.w = n.w; t.rot = n.rot; }
    else if (kind === 'offset') t.of.d = n.d;
    else t.cn = Math.max(0.05, Math.min(0.95, n.cn));
    close(); resolve();
  };
  const row = (key, label, wide) => h('div', { class: 'cad-frow' }, h('label', { for: 'ske-' + key }, label), h('input', { type: 'text', id: 'ske-' + key, value: v[key], spellcheck: 'false', style: wide ? 'min-width: 12em' : null, oninput: ev => { v[key] = ev.target.value; }, onkeydown: ev => { ev.stopPropagation(); if (ev.key === 'Enter') apply(); if (ev.key === 'Escape') close(); } }));
  const fontRow = () => h('div', { class: 'cad-frow' }, h('label', { for: 'ske-font' }, 'Font'), h('select', { id: 'ske-font', onchange: ev => { v.font = ev.target.value; }, onkeydown: ev => ev.stopPropagation() }, ...textFonts().map(([k, nm]) => h('option', Object.assign({ value: k }, k === v.font ? { selected: '' } : {}), nm))));
  const rows = kind === 'text' ? [row('s', 'Text', true), fontRow(), row('h', 'Height of a capital'), row('rot', 'Turned (degrees)')] : kind === 'image' ? [row('w', 'Width'), row('rot', 'Turned (degrees)')] : kind === 'offset' ? [row('d', 'Offset (below 0: the other side)')] : [row('cn', 'Rho (0.5: a parabola)')];
  const panel = h('div', { class: 'cad-dialog', id: 'skEdit', role: 'group', 'aria-label': kind === 'text' ? 'Text' : kind === 'image' ? 'Picture' : kind === 'offset' ? 'Offset' : 'Conic' },
    h('div', { class: 'cad-fhead' }, h('span', { class: 'cad-fkind', 'data-icon': kind === 'image' ? 'image' : kind }, kind === 'text' ? 'Text' : kind === 'image' ? 'Picture' : kind === 'offset' ? 'Offset' : 'Conic')),
    h('div', { class: 'cad-fbody' }, ...rows),
    h('div', { class: 'cad-factions' }, h('button', { type: 'button', class: 'rt-btn', id: 'skEditCancel', onclick: close }, 'Cancel'), h('button', { type: 'button', class: 'rt-btn primary', id: 'skEditOk', onclick: apply }, '✓ Apply')));
  document.getElementById('stage').append(panel);
  emit('icons', panel);
  const first = panel.querySelector('input'); if (first) { first.focus(); if (fresh) first.select(); }
  return true;
}
function strokeEnt(c, e, P) {
  c.beginPath();
  if (e.t === 'point') { const s = P(e.c); c.rect(s[0] - 2.5, s[1] - 2.5, 5, 5); c.stroke(); return; }
  if (e.t === 'text' || e.t === 'image') {
    const rings = e.t === 'text' ? textRings(e) : [imageCorners(e)];
    if (e.t === 'image') drawPicture(c, e, P);
    for (const r of rings) { r.forEach((p, i) => { const s = P(p); if (i) c.lineTo(s[0], s[1]); else c.moveTo(s[0], s[1]); }); c.closePath(); }
    c.stroke();
    // (the point it is placed by)
    if (e.c && !e.draft) { const s = P(e.c); c.beginPath(); c.arc(s[0], s[1], 2.5, 0, 2 * Math.PI); c.stroke(); }
    return;
  }
  entOutline(e, 4).forEach((p, i) => { const s = P(p); if (i) c.lineTo(s[0], s[1]); else c.moveTo(s[0], s[1]); });
  if (e.t === 'circle' || ((e.t === 'ellipse' || e.t === 'spline') && curveIsClosed(e))) c.closePath();
  c.stroke();
}
/* a constraint's mark: the picture on its button, small, in the middle of a square (each made a path once) */
const conPaths = new Map();
function conMark(c, t, x, y, ink) {
  let d = conPaths.get(t); if (!d) conPaths.set(t, d = new window.Path2D(CAD_ICONS[t] || ''));
  c.save(); c.translate(x - 5.5, y - 5.5); c.scale(11 / 16, 11 / 16); c.setLineDash([]); c.lineWidth = 1.9; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = ink; c.stroke(d); c.restore();
}
/* the regions shaded in the sketch being drawn: found again only when a shape that bounds them has changed; and while
   shapes are dragged only where there are few to find them of, as they are found again at every move */
function shading(es) {
  const live = es.filter(e => !e.k && e.t !== 'point'), work = live.reduce((n, e) => n + (e.t === 'line' ? 0.5 : e.t === 'circle' || e.t === 'arc' ? 5 : 12), 0);
  if (SK.drag && SK.drag.moved && work > 100) return [];
  const key = JSON.stringify(live);
  if (!SK.shade || SK.shade.key !== key) SK.shade = { key, R: regionsOf(live) };
  return SK.shade.R;
}
function drawSketch(c, C) {
  const s = S(), f = s.f, E = new Map(f.ents.map(e => [e.id, e])), P = toScreen;
  const isSel = it => SK.sel.some(x => sameItem(x, it)), isHov = it => sameItem(SK.hover, it);
  // the origin and the sketch's axes
  const o = P([0, 0]), L = pxToMm(24);
  c.strokeStyle = C.con; c.lineWidth = 1; c.setLineDash([2, 3]);
  for (const ax of [[[-L, 0], [L, 0]], [[0, -L], [0, L]]]) { const a = P(ax[0]), b = P(ax[1]); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
  c.setLineDash([]); c.fillStyle = C.ink; c.beginPath(); c.arc(o[0], o[1], 3, 0, 7); c.fill();
  // regions, faintly, so the closed ones show
  c.fillStyle = C.region + '0.10)';
  for (const r of shading(f.ents)) { c.beginPath(); for (const ring of [r.outer, ...r.holes]) ring.forEach((p, i) => { const q = P(p); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }); c.fill('evenodd'); }
  // shapes: white (black in the light theme) when fully defined, blue while free; construction dashed
  for (const e of f.ents) {
    const it = { t: 'ent', id: e.id }, sel = isSel(it), hov = isHov(it);
    const axis = PANEL_TOOLS[SK.tool] && SK.mirror && SK.mirror.line === e.id;
    c.strokeStyle = axis ? '#3aa860' : sel ? C.sel : hov ? C.hov : e.ref ? C.con : SK.defined.has(e.id) ? C.ink : C.free;
    c.lineWidth = sel || hov ? 2.6 : 1.7; c.setLineDash(e.k ? [6, 4] : []);
    strokeEnt(c, e, P);
  }
  // where a corner was cut off: faint lines on from its two lines to the point left there
  c.strokeStyle = C.con; c.lineWidth = 1; c.setLineDash([2, 3]);
  for (const k of f.cons) {
    const e = k.t === 'oncurve' && E.get(k.r[0].e), l = e && e.cut && E.get(k.r[1].e); if (!l || l.t !== 'line') continue;
    const far = p => Math.hypot(p[0] - e.c[0], p[1] - e.c[1]), a = P(e.c), b = P(far(l.a) < far(l.b) ? l.a : l.b); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
  }
  c.setLineDash([]);
  // points
  for (const e of f.ents) for (const k of entKeys(e)) {
    const it = { t: 'pt', e: e.id, k }, q = P(hpt(E, it)), sel = isSel(it), hov = isHov(it);
    c.fillStyle = sel ? C.sel : hov ? C.hov : e.cut ? C.con : SK.defined.has(e.id) ? C.ink : C.free;
    const r = sel || hov ? 3.5 : e.cut ? 1.5 : k === 'c' && e.t !== 'point' ? 1.8 : 2.6;
    c.fillRect(q[0] - r, q[1] - r, 2 * r, 2 * r);
  }
  if (isSel({ t: 'pt', e: 'origin' }) || isHov({ t: 'pt', e: 'origin' })) { c.fillStyle = isSel({ t: 'pt', e: 'origin' }) ? C.sel : C.hov; c.fillRect(o[0] - 4, o[1] - 4, 8, 8); }
  if (SK.hover && SK.hover.t === 'mpt') { const q = P(SK.hover.c); c.strokeStyle = C.hov; c.lineWidth = 2; c.beginPath(); c.arc(q[0], q[1], 5, 0, 7); c.stroke(); }
  if (SK.hover && SK.hover.t === 'ment') { c.strokeStyle = C.hov; c.lineWidth = 2.6; strokeEnt(c, SK.hover.g, P); }
  SK.labels = [];
  // where the dimensions' values go (drawn after the glyphs, which keep off them)
  c.font = '11px system-ui, sans-serif';
  const dimAt = new Map(f.dims.map(d => [d, dimPlace(d, E, P)])), boxes = [...dimAt].filter(x => x[1]).map(([d, at]) => { const w = dimWidth(c, d) / 2; return [at.p[0] - w - 7, at.p[1] - 15, at.p[0] + w + 7, at.p[1] + 15]; });
  // constraint glyphs, stacked by where they are
  const slots = new Map(), held = new Set();
  const anchor = x => { const e = E.get(x.e); if (!e) return [0, 0]; if (x.k) return P(hpt(E, x)); if (e.t === 'line') return P([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]); if (e.t === 'arc') { const a = (e.a0 + arcSweep(e) / 2) * Math.PI / 180; return P([e.c[0] + e.r * Math.cos(a), e.c[1] + e.r * Math.sin(a)]); } if (e.t === 'circle') return P([e.c[0] + e.r * 0.7071, e.c[1] + e.r * 0.7071]); return P(e.c || (e.pts && e.pts[0]) || [0, 0]); };
  c.font = 'bold 10px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const k of f.cons) {
    if (k.t === 'coincident') { const q = anchor(k.r[0]); c.strokeStyle = C.con; c.lineWidth = 1; c.beginPath(); c.arc(q[0], q[1], 4.5, 0, 7); c.stroke(); continue; }
    const tied = k.t === 'fix' && (E.get(k.r[0].e) || {}).ref, g = tied ? 'tied' : k.t; if (!tied && !CAD_ICONS[g]) continue;
    // (the point left at a cut corner is on its two lines by what it is)
    if (k.t === 'oncurve' && (E.get(k.r[0].e) || {}).cut) continue;
    // (a shape brought in from the model is not a thing fixed by hand: a mark of its own, once for all its points)
    if (tied) { if (held.has(k.r[0].e)) continue; held.add(k.r[0].e); }
    // ("equal" of two pairs of points: a mark half-way between each two)
    const pairs = k.r.length === 4 ? [[k.r[0], k.r[1]], [k.r[2], k.r[3]]] : null;
    for (const r of pairs || k.t === 'symmetric' ? pairs || [k.r[2]] : k.r.slice(0, k.t === 'midpoint' || k.t === 'oncurve' ? 1 : 2)) {
      if (r.e === 'origin') continue;
      const q = pairs ? [0, 1].map(i => (anchor(r[0])[i] + anchor(r[1])[i]) / 2) : anchor(r), key = Math.round(q[0] / 16) + ',' + Math.round(q[1] / 16), used = slots.get(key) || [], y = q[1] + 10, shut = o => used.includes(o) || boxes.some(b => q[0] + o > b[0] && q[0] + o < b[2] && y > b[1] && y < b[3]);
      // (to the right in turn; where a value stands in the way, to the left of what it marks, or further on)
      let o = 11; while (used.includes(o)) o += 16;
      for (let i = 0; i < 12 && shut(o); i++) { if (!shut(-o)) o = -o; else o += 16; }
      used.push(o); slots.set(key, used);
      const x = q[0] + o, it = { t: 'con', id: k.id }, sel = isSel(it), lit = SK.lit && SK.lit.has(k.id);
      c.fillStyle = sel ? C.sel : lit ? '#d04040' : isHov(it) ? C.hov : C.glyphBg; c.fillRect(x - 7, y - 7, 14, 14);
      if (tied) { c.fillStyle = C.glyph; c.fillText('▣', x, y + 0.5); } else conMark(c, g, x, y, lit && !sel ? '#fff' : C.glyph);
      SK.labels.push({ x0: x - 7, x1: x + 7, y0: y - 7, y1: y + 7, item: it, mark: g });
    }
  }
  // dimensions: a leader and the value
  SK.dimPos = new Map();
  for (const d of f.dims) {
    const it = { t: 'dim', id: d.id }, sel = isSel(it), hov = isHov(it), at = dimAt.get(d);
    if (!at) continue;
    SK.labels.push(Object.assign(drawDim(c, C, SK.lit && SK.lit.has(d.id) ? Object.assign({}, d, { err: true }) : d, at, sel, hov), { item: it }));
    SK.dimPos.set(d.id, at.p);
  }
  // the shape being drawn, and what the pointer infers
  const dr = draftShapes();
  c.strokeStyle = C.sel; c.lineWidth = 1.5; c.setLineDash([4, 3]);
  for (const e of dr) strokeEnt(c, e, P);
  for (const e of offsetPreview()) strokeEnt(c, e, P);
  c.setLineDash([]);
  // every point clicked for it so far
  if (SK.draft) { c.fillStyle = C.sel; for (const q0 of SK.draft.pts) { const q = P(q0); c.fillRect(q[0] - 3, q[1] - 3, 6, 6); } SK.marked = SK.draft.pts.length; }
  const sn = SK.snap;
  // its size as it is drawn, by the pointer
  if (dr.length && sn && SK.draft && !SK.sizeInput) {
    const p0 = SK.draft.pts[0], p1 = SK.draft.pts[1] || sn.p, t = SK.tool, mm = v => fmtNum(v, 2), far = Math.hypot(sn.p[0] - p0[0], sn.p[1] - p0[1]);
    // (a line's angle: from straight across to the right, round anticlockwise)
    const ang = far > 1e-9 ? ' · ' + fmtNum(((Math.atan2(sn.p[1] - p0[1], sn.p[0] - p0[0]) * 180 / Math.PI + 360) % 360), 1) + '°' : '';
    const txt = SK.readout = t === 'line' ? mm(far) + ' mm' + ang : t === 'mline' ? mm(2 * far) + ' mm' + ang : t === 'circle3' && dr[0].t === 'circle' ? 'Ø' + mm(2 * dr[0].r) + ' mm' : t === 'rect' ? mm(Math.abs(sn.p[0] - p0[0])) + ' × ' + mm(Math.abs(sn.p[1] - p0[1])) + ' mm' : t === 'crect' ? mm(2 * Math.abs(sn.p[0] - p0[0])) + ' × ' + mm(2 * Math.abs(sn.p[1] - p0[1])) + ' mm' : t === 'circle' ? 'Ø' + mm(2 * far) + ' mm' : t === 'polygon' ? 'R' + mm(far) + ' mm'
      : (t === 'arc3' || t === 'tarc') && dr[0].t === 'arc' ? 'R' + mm(dr[0].r) + ' mm' : t === 'slot' && SK.draft.pts.length > 1 ? mm(Math.hypot(p1[0] - p0[0], p1[1] - p0[1])) + ' × ' + mm(2 * distToEnt({ t: 'line', a: p0, b: p1 }, sn.p)) + ' mm' : mm(far) + ' mm';
    const q = P(sn.p); c.font = '11px system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
    const w = c.measureText(txt).width + 8;
    c.fillStyle = isDark() ? 'rgba(28,31,36,0.85)' : 'rgba(255,255,255,0.9)'; c.fillRect(q[0] + 12, q[1] + 10, w, 16);
    c.fillStyle = C.dim; c.fillText(txt, q[0] + 16, q[1] + 18.5);
    c.textAlign = 'center';
  }
  if (sn && SK.tool !== 'select') {
    const q = P(sn.p);
    c.fillStyle = C.sel; c.fillRect(q[0] - 3, q[1] - 3, 6, 6);
    // what it is level with: a dashed line to that point
    c.strokeStyle = C.sel; c.lineWidth = 1; c.setLineDash([3, 4]);
    for (const a of sn.al || []) { const z = P(a.p); c.beginPath(); c.moveTo(z[0], z[1]); c.lineTo(q[0], q[1]); c.stroke(); }
    c.setLineDash([]);
    // (on a point there already, and level with or straight above where the line began: both marks)
    const way = (SK.tool === 'line' || SK.tool === 'mline') && (sn.hv || sn.nearly);
    if (way && way !== sn.glyph) { c.fillStyle = C.glyphBg; c.fillRect(q[0] + 25, q[1] - 22, 14, 14); conMark(c, way, q[0] + 32, q[1] - 15, C.glyph); }
    if (sn.glyph) { c.fillStyle = C.glyphBg; c.fillRect(q[0] + 8, q[1] - 22, 14, 14); c.fillStyle = C.glyph; if (CAD_ICONS[sn.glyph]) conMark(c, sn.glyph, q[0] + 15, q[1] - 15, C.glyph); else { c.font = 'bold 10px system-ui, sans-serif'; c.fillText(sn.glyph, q[0] + 15, q[1] - 14.5); } }
  }
  SK.dimNew = null;
  if (SK.dimPick) drawDimNew(c, C);
  // a point being dragged that will be joined where it is
  if (SK.dropOn) {
    const q = P(SK.dropOn.p);
    c.strokeStyle = C.sel; c.lineWidth = 2; c.beginPath(); c.arc(q[0], q[1], 7, 0, 7); c.stroke();
    c.fillStyle = C.glyphBg; c.fillRect(q[0] + 8, q[1] - 22, 14, 14); c.fillStyle = C.glyph; c.font = 'bold 10px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('●', q[0] + 15, q[1] - 14.5);
  }
}
/* the middle of what a dimension measures (its value's place is kept as an offset from here, when it has been dragged) */
function dimBase(d, E) {
  const e0 = E.get(d.r[0].e);
  if (d.t === 'len') return e0 ? [(e0.a[0] + e0.b[0]) / 2, (e0.a[1] + e0.b[1]) / 2] : null;
  if (d.t === 'rad' || d.t === 'dia') return e0 && e0.c ? e0.c.slice() : null;
  if (d.t === 'ang') { const l2 = E.get(d.r[1].e); return e0 && l2 ? [(e0.a[0] + e0.b[0] + l2.a[0] + l2.b[0]) / 4, (e0.a[1] + e0.b[1] + l2.a[1] + l2.b[1]) / 4] : null; }
  const a = hpt(E, d.r[0]);
  let b;
  if (d.t === 'pl') { const L = E.get(d.r[1].e); if (!L) return null; const dd = lineDir(L), L2 = dd[0] * dd[0] + dd[1] * dd[1] || 1, t = ((a[0] - L.a[0]) * dd[0] + (a[1] - L.a[1]) * dd[1]) / L2; b = [L.a[0] + dd[0] * t, L.a[1] + dd[1] * t]; }
  else b = hpt(E, d.r[1]);
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}
/* a dimension's value put at a point of the sketch */
function dimPut(d, uv) { const b = dimBase(d, new Map(ents().map(e => [e.id, e]))); if (b) d.off = [uv[0] - b[0], uv[1] - b[1]]; }
/* new dimensions that nobody placed, kept off the values already there: one that would stand on another goes further out
   (a radius or a diameter round to another angle, then further out) to the first place that is clear, in the view if there is one */
function dimClear(list) {
  if (!list.length || list.length > 60 || !S() || !S().F) return;
  const f = S().f, E = new Map(f.ents.map(e => [e.id, e])), c = document.getElementById('over').getContext('2d'), fresh = new Set(list);
  const box = (d, at) => { const w = dimWidth(c, d) / 2 + 2; return [at.p[0] - w, at.p[1] - 10, at.p[0] + w, at.p[1] + 10]; }, place = d => dimPlace(d, E, toScreen);
  c.save();
  const taken = f.dims.filter(d => !fresh.has(d)).map(d => [d, place(d)]).filter(x => x[1]).map(x => box(...x));
  const clear = d => { const at = place(d), b = at && box(d, at); return !b || !taken.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]); }, seen = p => p[0] > 30 && p[0] < V.w - 30 && p[1] > 12 && p[1] < V.h - 12;
  for (const d of list) {
    if (!clear(d)) {
      delete d.off;
      const at = clear(d) ? null : place(d), base = at && dimBase(d, E), o = at && (at.o || toScreen(base)), v = at && [at.p[0] - o[0], at.p[1] - o[1]], L = at && Math.hypot(v[0], v[1]), tries = [];
      if (L > 1e-6) {
        const round = d.t === 'rad' || d.t === 'dia', to = (deg, more) => { const a = deg * Math.PI / 180, k = (L + more) / L, ca = Math.cos(a), sa = Math.sin(a); tries.push([o[0] + (v[0] * ca - v[1] * sa) * k, o[1] + (v[0] * sa + v[1] * ca) * k]); };
        for (let k = 0; k < 12; k++) if (!round) to(0, 22 * (k + 1)); else for (const a of [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180]) to(a, 22 * k);
        let first = null;
        for (const q of tries) { const uv = uvAt(q[0], q[1]); if (!uv) continue; d.off = [uv[0] - base[0], uv[1] - base[1]]; if (!clear(d)) continue; first = first || d.off; if (seen(q)) { first = d.off; break; } }
        if (first) d.off = first; else delete d.off;
      }
    }
    const at = place(d); if (at) taken.push(box(d, at));
  }
  c.restore();
}
/* the dimensions a tool has just made with its shapes (those not there at the last step of Undo), kept clear so */
function clearNew() { const was = SK.undo[SK.undo.length - 1]; if (!was) return; const had = new Set(JSON.parse(was).dims.map(d => d.id)); dimClear(S().f.dims.filter(d => !had.has(d.id) && !d.off)); drawOverlay(); }
/* where a dimension's value goes, and its leader lines (screen) */
function dimPlace(d, E, P) {
  const at = dimPlace0(d, E, P), base = at && d.off ? dimBase(d, E) : null;
  // (a level or an upright distance: its second line comes from the point itself, not from beside the first)
  if (!base) { if (at && at.far) at.lines[1] = [at.far, at.lines[1][1]]; return at; }
  // dragged: the value where it was put; a length's line goes out to it, a radius's leader points at it
  const Ls = P([base[0] + d.off[0], base[1] + d.off[1]]);
  if (at.ends) {
    // (square out from what is measured in the sketch, whichever way it is seen)
    const [a, b, n] = at.ends, hgt = (base[0] + d.off[0] - a[0]) * n[0] + (base[1] + d.off[1] - a[1]) * n[1], out = q => P([q[0] + n[0] * hgt, q[1] + n[1] * hgt]), A2 = out(a), B2 = out(b);
    return { p: [Ls[0], Ls[1]], lines: [[P(a), A2], [at.far || P(b), B2], [A2, B2], [[(A2[0] + B2[0]) / 2, (A2[1] + B2[1]) / 2], [Ls[0], Ls[1]]]], arrows: [[A2, B2], [B2, A2]] };
  }
  if (d.t === 'ang') return angDim(d, E, P, [base[0] + d.off[0], base[1] + d.off[1]]) || at;
  if (d.t === 'rad' || d.t === 'dia') { const L = Math.hypot(d.off[0], d.off[1]); return roundDim(d, E.get(d.r[0].e), L > 1e-9 ? [d.off[0] / L, d.off[1] / L] : [1, 0], Ls, P); }
  return { p: [Ls[0], Ls[1]], lines: at.lines };
}
/* an angle: an arc about the point where the two lines cross, from one to the other, an arrow at each end, the
   value at its middle (at: where the value was dragged to, in the sketch, which sets the arc's radius) */
function angDim(d, E, P, at) {
  const l1 = E.get(d.r[0].e), l2 = E.get(d.r[1].e);
  if (!l1 || !l2 || l1.t !== 'line' || l2.t !== 'line') return null;
  const u = lineDir(l1), w = lineDir(l2), den = u[0] * w[1] - u[1] * w[0], mid = l => [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2], m1 = mid(l1), m2 = mid(l2);
  if (Math.abs(den) < 1e-9 * (Math.hypot(...u) * Math.hypot(...w) || 1)) { const a = P(m1), b = P(m2); return { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 10], lines: [[a, b]], arrows: [] }; }
  const t = ((l2.a[0] - l1.a[0]) * w[1] - (l2.a[1] - l1.a[1]) * w[0]) / den, X = [l1.a[0] + u[0] * t, l1.a[1] + u[1] * t];
  // each line's side of the crossing: towards its far end; the second turned round if that is the angle the value is
  const farOf = l => (Math.hypot(l.a[0] - X[0], l.a[1] - X[1]) > Math.hypot(l.b[0] - X[0], l.b[1] - X[1]) ? l.a : l.b), f1 = farOf(l1), f2 = farOf(l2);
  const a1 = Math.atan2(f1[1] - X[1], f1[0] - X[0]);
  let a2 = Math.atan2(f2[1] - X[1], f2[0] - X[0]);
  const between = (p, q) => { let x = Math.abs(p - q) % (2 * Math.PI); if (x > Math.PI) x = 2 * Math.PI - x; return x; };
  if (Math.abs(between(a1, a2 + Math.PI) * 180 / Math.PI - d.v) < Math.abs(between(a1, a2) * 180 / Math.PI - d.v)) a2 += Math.PI;
  let sweep = (a2 - a1) % (2 * Math.PI); if (sweep > Math.PI) sweep -= 2 * Math.PI; if (sweep < -Math.PI) sweep += 2 * Math.PI;
  const reach = Math.min(Math.hypot(f1[0] - X[0], f1[1] - X[1]), Math.hypot(f2[0] - X[0], f2[1] - X[1]));
  const R = at ? Math.max(pxToMm(12), Math.hypot(at[0] - X[0], at[1] - X[1])) : Math.max(pxToMm(26), Math.min(reach * 0.45, pxToMm(70)));
  const pt = a => P([X[0] + R * Math.cos(a), X[1] + R * Math.sin(a)]), n = 24, pts = Array.from({ length: n + 1 }, (_, i) => pt(a1 + sweep * i / n)), lines = [];
  for (let i = 0; i < n; i++) lines.push([pts[i], pts[i + 1]]);
  // a line that stops short of the arc is carried out to it, faintly, by the same stroke
  for (const [f, a] of [[f1, a1], [f2, a2]]) if (Math.hypot(f[0] - X[0], f[1] - X[1]) < R) lines.push([P(f), pt(a)]);
  const lab = P([X[0] + (R + pxToMm(16)) * Math.cos(a1 + sweep / 2), X[1] + (R + pxToMm(16)) * Math.sin(a1 + sweep / 2)]);
  return { p: [lab[0], lab[1]], o: P(X), lines, arrows: [[pts[0], pts[2]], [pts[n], pts[n - 2]]] };
}
function roundDim(d, e0, u, Ls, P) {
  const cs = P(e0.c), B = P([e0.c[0] + e0.r * u[0], e0.c[1] + e0.r * u[1]]), A = d.t === 'dia' ? P([e0.c[0] - e0.r * u[0], e0.c[1] - e0.r * u[1]]) : cs;
  const dx = B[0] - cs[0], dy = B[1] - cs[1], L = Math.hypot(dx, dy) || 1, out = Ls || [B[0] + dx / L * 30, B[1] + dy / L * 30];
  return { p: [out[0], out[1]], lines: [[A, B], [B, [out[0], out[1]]]], arrows: d.t === 'dia' ? [[A, B], [B, A]] : [[B, A]] };
}
function dimPlace0(d, E, P) {
  const e0 = E.get(d.r[0].e);
  // the side of a line a dimension goes: away from the middle of the sketch, so it sits outside the shape
  let mid = E.mid;
  if (!mid) { let n = 0; const m = [0, 0]; for (const e of E.values()) for (const q of e.t === 'line' ? [e.a, e.b] : e.t === 'spline' ? e.pts : [e.c]) { m[0] += q[0]; m[1] += q[1]; n++; } mid = E.mid = n ? [m[0] / n, m[1] / n] : [0, 0]; }
  // (24 pixels' worth out from a and b, square to them in the sketch. ends: those two and the way out, for a value dragged)
  const across = (a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, s = (((a[0] + b[0]) / 2 - mid[0]) * dy - ((a[1] + b[1]) / 2 - mid[1]) * dx) / L < -1e-6 ? -1 : 1, n = L > 1e-12 && (dx || dy) ? [dy / L * s, -dx / L * s] : [0, 0], w = pxToMm(24), A = P([a[0] + n[0] * w, a[1] + n[1] * w]), B = P([b[0] + n[0] * w, b[1] + n[1] * w]);
    return { p: [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], lines: [[P(a), A], [P(b), B], [A, B]], ends: [a, b, n] };
  };
  if (d.t === 'len' && e0) return across(e0.a, e0.b);
  // a diameter: a line right across the circle through its centre, an arrow at each side, the value beyond one; a
  // radius: from the centre to the curve, one arrow (circles about one centre each at their own angle, clear of each other)
  if ((d.t === 'rad' || d.t === 'dia') && e0 && e0.c) { let turn = 0; if (e0.t === 'circle') for (const o of E.values()) { if (o === e0) break; if (o.t === 'circle' && Math.hypot(o.c[0] - e0.c[0], o.c[1] - e0.c[1]) < 1e-6) turn++; } const ang = e0.t === 'arc' ? (e0.a0 + arcSweep(e0) / 2) * Math.PI / 180 : Math.PI / 4 - turn * Math.PI / 6; return roundDim(d, e0, [Math.cos(ang), Math.sin(ang)], null, P); }
  if (d.t === 'dist' || d.t === 'pl') {
    const a = hpt(E, d.r[0]);
    let b;
    if (d.t === 'pl') { const L = E.get(d.r[1].e); if (!L) return null; const dd = lineDir(L), L2 = dd[0] * dd[0] + dd[1] * dd[1] || 1, t = ((a[0] - L.a[0]) * dd[0] + (a[1] - L.a[1]) * dd[1]) / L2; b = [L.a[0] + dd[0] * t, L.a[1] + dd[1] * t]; }
    else b = hpt(E, d.r[1]);
    const far = P(b);
    if (d.dir === 'h') b = [b[0], a[1]]; else if (d.dir === 'v') b = [a[0], b[1]];
    return Object.assign(across(a, b), { far: d.dir ? far : null });
  }
  if (d.t === 'ang') return angDim(d, E, P, null);
  return null;
}
/* ---------- Mirror's panel: what to mirror, and in which line; nothing is made until Mirror is pressed ---------- */
function mirrorApply() {
  const M = SK.mirror, t = SK.tool, ids = SK.sel.filter(x => x.t === 'ent' && x.id !== (M && M.line)).map(x => x.id);
  if (!M || !ids.length) { toast('Click the shapes first'); if (M) { M.field = 'shapes'; mirrorPanel(); } return; }
  if (t === 'mirror') {
    if (!M.line) { toast('Now click the line to mirror them in'); M.field = 'line'; mirrorPanel(); return; }
    keep(); mirrorEnts(S().f, ids, M.line);
  } else {
    // the panel's numbers: lengths, a count, angles, a scale (each a number or an expression, #variables too)
    const vars = app.result ? app.result.vars : {}, v = {};
    try { for (const [k, kind] of Object.entries({ dx: 'len', dy: 'len', ax: 'len', ay: 'len', count: 'num', angle: 'ang', rot: 'ang', scale: 'num' })) v[k] = typedExpr(M.v[k], vars, kind); } catch (err) { sayBad('That value: ' + err.message); return; }
    if (t !== 'transform' && !(v.count >= 2)) { sayBad('A pattern has two or more in it'); return; }
    if (t === 'transform' && !(v.scale > 0)) { sayBad('The scale must be more than 0'); return; }
    badOff(); keep();
    if (t === 'lpat') linearPattern(S().f, ids, [v.dx, v.dy], v.count);
    else if (t === 'cpat') circularPattern(S().f, ids, [v.ax, v.ay], v.count, v.angle);
    else {
      // turned and sized about the middle of what is selected
      let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
      for (const e of ents()) if (ids.includes(e.id)) for (const q of entOutline(e, 20)) { lo = [Math.min(lo[0], q[0]), Math.min(lo[1], q[1])]; hi = [Math.max(hi[0], q[0]), Math.max(hi[1], q[1])]; }
      transformEnts(S().f, ids, { dx: v.dx, dy: v.dy, rot: v.rot, scale: v.scale, about: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2] });
    }
  }
  SK.sel = []; resolve(); clearNew();
  setTool('select');
}
export function mirrorPanel() {
  const old = document.getElementById('skPanel'), t = SK.tool, on = app.sketch && PANEL_TOOLS[t] && SK.mirror;
  if (!on) { if (old) old.remove(); return; }
  const M = SK.mirror, n = SK.sel.filter(x => x.t === 'ent' && x.id !== M.line).length;
  const box = (key, label, text, empty) => h('div', { class: 'cad-frow sel' }, h('label', null, label), h('div', { class: 'cad-selwrap' },
    h('div', { class: 'cad-selbox' + (M.field === key ? ' on' : '') + (empty ? ' empty' : ''), role: 'button', tabindex: '0', 'data-mirror': key, 'aria-pressed': String(M.field === key), onclick: () => { M.field = key; mirrorPanel(); } }, text),
    empty ? null : h('button', { type: 'button', class: 'cad-selclear', title: 'Clear', 'aria-label': 'Clear ' + label, onclick: () => { if (key === 'line') M.line = null; else SK.sel = []; M.field = key; mirrorPanel(); drawOverlay(); } }, '×')));
  const num = (key, label) => h('div', { class: 'cad-frow' }, h('label', { for: 'sk-' + key }, label), h('input', { type: 'text', id: 'sk-' + key, value: M.v[key], spellcheck: 'false', oninput: e => { M.v[key] = e.target.value; }, onkeydown: e => { e.stopPropagation(); if (e.key === 'Enter') mirrorApply(); } }));
  const rows = [box('shapes', t === 'mirror' ? 'Shapes to mirror' : t === 'transform' ? 'Shapes to move' : 'Shapes to copy', n ? n + (n === 1 ? ' shape' : ' shapes') : M.field === 'shapes' ? 'Click shapes in the sketch, or drag a box round them' : 'Nothing chosen', !n)];
  if (t === 'mirror') rows.push(box('line', 'Mirror line', M.line ? 'A line of the sketch' : M.field === 'line' ? 'Click the line to mirror in' : 'Nothing chosen', !M.line));
  if (t === 'lpat') rows.push(num('dx', 'Step across (x)'), num('dy', 'Step up (y)'), num('count', 'How many in all'));
  if (t === 'cpat') rows.push(num('ax', 'About x'), num('ay', 'About y'), num('count', 'How many in all'), num('angle', 'Over an angle (360: equally round)'));
  if (t === 'transform') rows.push(num('dx', 'Move across (x)'), num('dy', 'Move up (y)'), num('rot', 'Turn (degrees, about their middle)'), num('scale', 'Scale (1: as they are)'));
  const ready = n && (t !== 'mirror' || M.line);
  const panel = h('div', { class: 'cad-dialog', id: 'skPanel', role: 'group', 'aria-label': PANEL_TOOLS[t] },
    h('div', { class: 'cad-fhead' }, h('span', { class: 'cad-fkind', 'data-icon': t === 'mirror' ? 'mirror' : t }, PANEL_TOOLS[t])),
    h('div', { class: 'cad-fbody' }, ...rows),
    h('div', { class: 'cad-factions' }, h('button', { type: 'button', class: 'rt-btn', id: 'mirrorCancel', onclick: () => { SK.sel = []; setTool('select'); } }, 'Cancel'), h('button', { type: 'button', class: 'rt-btn primary', id: 'mirrorOk', disabled: ready ? null : true, onclick: mirrorApply }, '✓ ' + (t === 'mirror' ? 'Mirror' : t === 'transform' ? 'Apply' : 'Pattern'))));
  // (typing in the panel is kept: only its boxes are made again when the selection changes)
  const focus = old && document.activeElement && old.contains(document.activeElement) ? document.activeElement.id : null;
  if (old) old.replaceWith(panel); else document.getElementById('stage').append(panel);
  if (focus) { const el = document.getElementById(focus); if (el) { el.focus(); } }
  emit('icons', panel);
}
/* ---------- the sketch's bar of tools ---------- */
const SK_TOOLS = [['select', 'Select (S)', 'select'], ['line', 'Line (L)', 'line'], ['cline', 'Centre line: a construction line', 'cline'], ['mline', 'Midpoint line: its middle, then an end', 'mline'],
  ['rect', 'Corner rectangle (R)', 'rect'], ['crect', 'Centre rectangle', 'crect'], ['arect', 'Aligned rectangle: one side, then how far across', 'arect'],
  ['circle', 'Centre circle (C)', 'circle'], ['circle3', '3-point circle', 'circle3'], ['ellipse', 'Ellipse: its centre, the end of one half-width, the other', 'ellipse'],
  ['arc3', '3-point arc (A)', 'arc3'], ['tarc', 'Tangent arc (T)', 'tarc'], ['carc', 'Centre-point arc: its centre, its start, its end', 'carc'],
  ['slot', 'Slot', 'slot'], ['polygon', 'Polygon by a corner (G)', 'polygon'], ['cpolygon', 'Polygon by the middle of a side', 'cpolygon'],
  ['spline', 'Spline through points (right-click, Enter or a double-click ends it)', 'spline'], ['bezier', 'Bézier curve: its ends and the points that steer it', 'bezier'], ['conic', 'Conic: its two ends, then the point that steers it', 'conic'], ['point', 'Point (P)', 'point'], ['text', 'Text: click where it starts', 'text'],
  'sep', ['construct', 'Construction (Q)', 'construct'], ['use', 'Use model edges (U)', 'use'], ['usex', 'Intersection: where a part cuts the sketch’s plane', 'usex'], ['silh', 'Silhouette: a curved face’s outline, seen square on to the sketch', 'silh'], ['pierce', 'Pierce: the point where an edge of the model goes through the sketch’s plane', 'pierce'], ['dxf', 'Insert a DXF drawing', 'import'], ['image', 'Insert a picture to draw over', 'image'],
  ['trim', 'Trim (M)', 'trim'], ['extend', 'Extend a line to the next shape', 'extend'], ['split', 'Split a line or an arc in two', 'split'],
  ['fillet', 'Sketch fillet', 'fillet'], ['chamfer', 'Sketch chamfer', 'chamfer'], ['offset', 'Offset (O)', 'offset'],
  ['mirror', 'Mirror', 'mirror'], ['lpat', 'Linear pattern', 'lpattern'], ['cpat', 'Circular pattern', 'cpattern'], ['transform', 'Transform: move, turn and scale', 'transform'], 'sep', ['dim', 'Dimension (D)', 'dim']];
/* the tools that share a button: it shows the one last used, and the arrow beside it lists them all */
const SK_GROUPS = [['line', 'cline', 'mline'], ['rect', 'crect', 'arect', 'slot'], ['circle', 'circle3', 'ellipse'], ['arc3', 'tarc', 'carc'], ['polygon', 'cpolygon'], ['spline', 'bezier', 'conic'], ['use', 'usex', 'silh', 'pierce', 'dxf', 'image'], ['trim', 'extend', 'split'], ['fillet', 'chamfer'], ['mirror', 'lpat', 'cpat', 'transform']];
const GROUP_NAMES = { line: 'lines', rect: 'rectangles and slots', circle: 'circles and ellipses', arc3: 'arcs', polygon: 'polygons', spline: 'splines', use: 'ways to bring shapes in', trim: 'ways to cut and extend', fillet: 'corners', mirror: 'copies and moves' };
/* the constraints: kind, name, more of it (each is drawn with the picture of its kind, CAD_ICONS, here and on the sketch) */
const SK_CONS = [['coincident', 'Coincident'], ['horizontal', 'Horizontal'], ['vertical', 'Vertical'], ['parallel', 'Parallel'], ['perpendicular', 'Perpendicular'], ['tangent', 'Tangent'], ['equal', 'Equal'], ['midpoint', 'Midpoint'], ['concentric', 'Concentric'], ['symmetric', 'Symmetric'], ['normal', 'Normal', ': a line square to a circle or arc'], ['curvature', 'Curvature', ': a spline’s end bending as the shape it meets does'], ['fix', 'Fix']];
const conShort = t => (SK_CONS.find(x => x[0] === t) || [t, t])[1];
const conName = t => { const c = SK_CONS.find(x => x[0] === t); return c ? c[1] + (c[2] || '') : ''; };
export function sketchBar() {
  const bar = document.getElementById('sketchBar');
  if (!bar) return;
  bar.hidden = !app.sketch;
  sketchHint();
  document.getElementById('featureBar').hidden = !!app.sketch || !!app.asm || !!app.drw;
  mirrorPanel();
  // (the panel of a picture, a text or a curve goes with its sketch)
  if (!app.sketch) { const p = document.getElementById('skEdit'); if (p) p.remove(); document.getElementById('over').title = ''; return; }
  const btn = (id, title, icon, on) => h('button', { type: 'button', class: 'rt-btn rt-icon quiet cad-tool' + (on ? ' on' : ''), 'data-sktool': id, 'data-icon': icon, title, 'aria-label': title, 'aria-pressed': String(!!on), onclick: () => setTool(id) }, id === 'dim' ? h('span', { class: 'w' }, 'Dimension') : null);
  // (a distance that cannot be read is marked, and said as it is typed rather than when a tool comes to use it)
  const lenOk = (box, key, say) => { let why = ''; if (key !== 'polySides') try { typedLen(SK[key]); } catch (err) { why = err.message; } box.classList.toggle('bad', !!why); if (why) box.setAttribute('aria-invalid', 'true'); else box.removeAttribute('aria-invalid'); if (why && say) sayBad({ offsetD: 'Offset', filletR: 'Fillet radius', chamferD: 'Chamfer distance' }[key] + ': ' + why); return box; };
  const num = (label, key, title) => h('label', { class: 'cad-skin', title }, label, lenOk(h('input', { type: 'text', value: String(SK[key]), size: '4', 'data-skopt': key, onchange: e => { SK[key] = key === 'polySides' ? Math.max(3, Math.min(64, parseInt(e.target.value, 10) || 6)) : e.target.value; lenOk(e.target, key, true); } }), key));
  // two rows, whatever tool is in hand: the tools with Cancel and Finish at the end of them, then the constraints with the
  // tool's own size at theirs, so that nothing moves as tools are changed
  const opt = SK.tool === 'polygon' || SK.tool === 'cpolygon' ? num('Sides', 'polySides', 'The polygon’s sides') : SK.tool === 'chamfer' ? num('Distance', 'chamferD', 'How far back from the corner the chamfer starts') : SK.tool === 'fillet' ? num('Radius', 'filletR', 'The fillet’s radius') : SK.tool === 'select' || SK.tool === 'offset' ? num('Offset', 'offsetD', 'The distance Offset copies shapes by (negative: the other side)') : null;
  bar.replaceChildren(h('div', { class: 'cad-skrow' }, ...[h('span', { class: 'cad-skname', title: app.sketch.f.name }, app.sketch.f.name),
    ...SK_TOOLS.map(t => {
      if (t === 'sep') return h('span', { class: 'rt-qsep' });
      const g = SK_GROUPS.find(x => x.includes(t[0])), now = SK.lineK ? 'cline' : SK.tool;
      if (!g) return btn(t[0], t[1], t[2], SK.tool === t[0] || (t[0] === 'construct' && SK.constr));
      if (t[0] !== g[0]) return null;
      // the group's button is the tool last used of it; the arrow opens the rest
      const cur = SK_TOOLS.find(x => x[0] === (g.includes(now) ? now : SK.variant[g[0]] || g[0])), menu = h('div', { class: 'rt-menu rt-imenu cad-toolmenu', role: 'menu', hidden: '', id: 'skMenu-' + g[0] },
        ...g.map(id => { const x = SK_TOOLS.find(y => y[0] === id); return h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String(now === id), 'data-skpick': id, 'data-icon': x[2], onclick: () => setTool(id) }, x[1]); }));
      const caret = h('button', { type: 'button', class: 'rt-btn quiet cad-caret', 'data-skgroup': g[0], title: 'More ' + GROUP_NAMES[g[0]], 'aria-label': 'More ' + GROUP_NAMES[g[0]], 'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-controls': 'skMenu-' + g[0],
        onclick: e => { e.stopPropagation(); const open = menu.hidden; closeMenus(); menu.hidden = !open; caret.setAttribute('aria-expanded', String(open)); } }, '▾');
      return h('span', { class: 'rt-more cad-toolgroup' }, btn(cur[0], cur[1], cur[2], g.includes(now)), caret, menu);
    }),
    h('span', { class: 'cad-grow' }),
    h('button', { type: 'button', class: 'rt-btn', id: 'sketchCancel', onclick: cancelSketch }, 'Cancel'),
    h('button', { type: 'button', class: 'rt-btn primary', id: 'sketchOk', onclick: finishSketch, title: 'Finish the sketch (Enter)' }, '✓ Finish')].filter(Boolean)),
  h('div', { class: 'cad-skrow' }, h('span', { class: 'cad-cons', role: 'group', 'aria-label': 'Constraints' },
    ...SK_CONS.map(([t, name]) => h('button', { type: 'button', class: 'rt-btn quiet cad-con', 'data-con': t, 'data-icon': t, title: conName(t) + ' (on what is selected)', 'aria-label': conName(t), onclick: () => addConstraint(t) }, h('span', { class: 'w' }, name)))),
    h('span', { class: 'cad-grow' }), h('span', { class: 'cad-skopt' }, opt)));
  for (const n of bar.querySelectorAll('[data-icon]')) if (!n.querySelector('svg')) { /* icons drawn by the caller */ }
  emit('icons', bar);
}
export function wireSketcher() {
  on('view', drawOverlay); on('model', drawOverlay); on('sel', drawOverlay); on('hover', drawOverlay); on('theme', drawOverlay); on('editing', drawOverlay);
  // a variable changed while a sketch is open: the sketch takes it up, as the solids do
  on('model', () => { if (S() && S().F && takeVars(S().f)) resolve(); });
}

