import { hooks } from '../core/hooks.js';
import { EMBED, LOCKED } from '../../../shared/core/runtime.js';
import { ZOOM_MAX, clamp } from '../../../shared/core/limits.js';
import { deg } from '../core/maths.js';
import { V, extraSel, project, selectOne, selectedId, suppressedPart, uid } from '../state/project.js';
import { selected, applyHolders, getEl, holderOf, holderPost } from '../state/elements.js';
import { onTab } from '../state/tabs.js';
import { frame, toLocal } from '../core/mask.js';
import {
  H, W, canvas, pointName, setHoverPort, fibreAtPx, fibreGrip, fibreNearest, fibreSplit, baseHandlePos, handleEl, handlePos,
  moveGrip, portAt, halfSize, inSolid, removeFibre, requestRender, squareCornerTake, squareMove, squareTake,
  squareTidy, selFibre, selFibreId, selection, setSelFibreId, setSelection, setSquareMode, squareOn, sx, sy, wx, wy
} from './render.js';
import {
  DRAW_DRAGS, alignBox, alignShown, drawDblClick, drawDown, drawKey, drawMove, drawTool, drawToolsShown, drawUp,
  finishPen, groupEls, groupOf, labelAt, partsLocked, penDraft, scaleDrawing, scaleGrips, setPenCursor, setPenEnded,
  setXformMode, snap15, ungroupEls, xformMode
} from './drawings.js';
import { mateSpread } from '../core/mates.js';
import { pkey } from '../engines/fibre.js';
import { lastTrace, zOf } from '../engines/trace.js';
import { bodyTop } from '../core/topview.js';
import { PIC } from '../engines/pic.js';
import { ELEC } from '../engines/elec.js';
import { noPortSays } from './elec.js';
import { hitSurface } from './parts/hits.js';
import { PART_UI } from './parts/registry.js';
import { panelHeld, renderPanel, syncPanel } from './panel.js';
import {
  fitView, changed, duplicateSel, hideCtxMenu, measureDown, measureDraft, measureMode, measureMove, measureUp,
  moveEls, panView, removeEl, removeEls, rotateEls, setMeasure, setMeasureDraft, toast, typingIn, wheelZoom, zoomToSelection
} from './actions.js';
import { saveBench } from '../io/cloud.js';
import { checkpoint, redo, undo } from './tabs.js';
import { palette } from './experimental.js';
import { setPalette } from './rail.js';
import { scheduleSave } from '../io/autosave.js';
import { fwPump, midDrag } from '../page/workers.js';
import { asmOf } from '../core/assembly.js';
import { MOVES, sweepLeft, sweepsGiveWay } from './sweeps.js';
import { beamHover } from './beam-hover.js';
import { openDesign } from '../io/designs.js';
import { V3D } from './view3d.js';

/* ==========================================================================
   Hit testing and pointer interaction
   ========================================================================== */

/* of (a test on a part): only among those, a box's cover aside, which is met before all */
export function hitTest(px, py, of = null) {
  const tol = 7 / V().scale;
  const x = wx(px), y = wy(py);
  const boxHit = hooks.boxHit(x, y); if (boxHit) return boxHit;
  // a drawing over the light is met first, one under it last; the parts in their own order (PART_UI)
  const rank = e => e.type === 'draw' ? (e.layer === 'over' ? -1 : 9) : PART_UI[e.type] ? PART_UI[e.type].rank : 9;
  // (of one rank, the one drawn on top: the highest of imported bodies, else the last on the bench, as render.js draws them)
  const at = new Map(project.elements.map((e, i) => [e, i])), tops = new Map(), top = e => { if (!tops.has(e)) tops.set(e, bodyTop(e, zOf(e))); return tops.get(e); };
  // in the Draw palette only drawings are picked on the bench (a part by its name, for moving that)
  const els = project.elements.filter(e => onTab(e) && !e.hide3d && !hooks.boxHidden(e) && (!partsLocked() || e.type === 'draw') && (!of || of(e))).sort((a, b) => rank(a) - rank(b) || (a.type === 'stl' && b.type === 'stl' ? top(b) - top(a) : 0) || at.get(b) - at.get(a));
  for (const el of els) {
    const f = frame(el);
    const [lx, ly] = toLocal(f, x, y);
    const U = PART_UI[el.type];
    if ((U ? U.hit : hitSurface)(el, lx, ly, tol)) return el;
  }
  // failing that, the body it is drawn with: a screen's, a stop's or a holder's depth behind its face
  for (const el of els) if (inSolid(el, ...toLocal(frame(el), x, y))) return el;
  return null;
}

/* the turning handle under the pointer, of the part (or the box) that has one: { el, base: its base's own, on the wider
   ring, or null }, { box }, or null */
export function turnHandleAt(px, py) {
  if (partsLocked()) return null;
  const box = hooks.boxTurnAt(px, py); if (box) return { box };
  const el = handleEl(); if (!el || !onTab(el) || el.type === 'draw' || el.locked) return null;
  const base = baseHandlePos(el), [hx, hy] = handlePos(el);
  if (base && Math.hypot(px - base.x, py - base.y) < 11) return { el, base };
  return Math.hypot(px - hx, py - hy) < 11 ? { el, base: null } : null;
}

export function inPolygon(V, x, y, tol) {
  let inside = false;
  for (let i = 0, j = V.length - 1; i < V.length; j = i++) {
    const [xi, yi] = V[i], [xj, yj] = V[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    // near an edge counts too
    const ex = xj - xi, ey = yj - yi, L2 = ex * ex + ey * ey;
    const t = clamp(((x - xi) * ex + (y - yi) * ey) / L2, 0, 1);
    if (Math.hypot(x - xi - t * ex, y - yi - t * ey) <= tol) return true;
  }
  return inside;
}

const pointers = new Map();
export let drag = null;   // {mode:'move'|'rotate'|'pan'|'pinch', ...}
export function setDrag(v) { return (drag = v); }
/* the right button pans as it drags and opens the menu when it does not: the menu is shown on its release
   (the browser's contextmenu comes on the press on some systems, on the release on others), never after a pan */
export const RIGHT = { on: false, moved: false, menu: null, panned: 0 };

/* Alignment guides: a part being dragged lines up with another part's middle, across or up, or comes to lie on a
   beam's line, once within a few pixels of it; a faint line shows what it has lined up with. Shift (no snapping)
   turns them off. guides: what render draws, as lines on the bench (mm), while the drag lasts */
export let guides = null;
function alignDrag(el, nx, ny, skip, e, dX, dY) {
  guides = null;
  if (e && e.shiftKey) return [nx, ny];
  const tol = 6 / V().scale, still = 3 / V().scale;
  // (never back against the drag: a hand going straight up is off by a pixel or two across, which is no drag)
  const back = (d, to) => Math.abs(d) > still && to * d < 0 && Math.abs(to) > 1e-9;
  let gx = null, gy = null, bx = tol, by = tol;
  for (const o of project.elements) {
    if (skip.has(o.id) || !onTab(o) || o.type === 'draw') continue;
    const ax = Math.abs(o.x - nx), ay = Math.abs(o.y - ny);
    if (ax < bx && !back(dX, o.x - drag.x0)) { bx = ax; gx = o; }
    if (ay < by && !back(dY, o.y - drag.y0)) { by = ay; gy = o; }
  }
  const G = [];
  if (gx) { nx = gx.x; G.push([nx, Math.min(ny, gx.y) - 15, nx, Math.max(ny, gx.y) + 15]); }
  if (gy) { ny = gy.y; G.push([Math.min(nx, gy.x) - 15, ny, Math.max(nx, gy.x) + 15, ny]); }
  if (!gx && !gy) {
    // a beam's line: one that does not start at what is being dragged (the light it sends would move with it)
    let best = null, bd = tol;
    for (const b of lastTrace.beams || []) {
      if (b.bench !== project.tab || !(b.len > 0) || !isFinite(b.dx)) continue;
      if ([...skip].some(id => { const o = getEl(id); return o && Math.hypot(b.x0 - o.x, b.y0 - o.y) < 1.5 * Math.max(1, halfSize(o)); })) continue;
      const t = (nx - b.x0) * b.dx + (ny - b.y0) * b.dy;
      if (t < 0 || t > b.len) continue;
      const d = Math.abs((nx - b.x0) * b.dy - (ny - b.y0) * b.dx);
      if (d < bd && !back(Math.hypot(dX, dY), ((b.x0 + b.dx * t - drag.x0) * dX + (b.y0 + b.dy * t - drag.y0) * dY) / (Math.hypot(dX, dY) || 1))) { bd = d; best = { b, t }; }
    }
    if (best) { const { b, t } = best; nx = b.x0 + b.dx * t; ny = b.y0 + b.dy * t; G.push([b.x0, b.y0, b.x0 + b.dx * Math.min(b.len, t + 40), b.y0 + b.dy * Math.min(b.len, t + 40)]); }
  }
  if (G.length) guides = G;
  return [nx, ny];
}
/* while a part is dragged and the step it keeps to can be felt (3 px on the screen or more; 1 px in 3D, where the bench is
   seen from further off and an arrow is pulled by a pixel or two), the bench says the step and
   what frees it; the Draw palette's own hint has that line the rest of the time */
export function dragHint(e, lift) {              // (lift: up or down in 3D, half a millimetre at a time with no snap, and 0.1 mm with Shift)
  const n = document.getElementById('drawHint'), st = lift ? e.shiftKey ? 0.1 : snapStep() || 0.5 : snapStep();
  if (!e || !st || (V3D.active() ? st * V3D.pxPerMm() < 1 : st * V().scale < 3)) { drawToolsShown(); return; }
  n.textContent = e.shiftKey && !lift ? 'Moving freely' : 'Moves in ' + st + ' mm steps' + (!e.shiftKey && project.snap === 1 ? ', finer as you zoom in' : '') + (e.pointerType === 'touch' || (lift && st <= 0.1) ? '' : lift ? ' \u00b7 hold Shift for 0.1 mm' : ' \u00b7 hold Shift to move freely');
  n.hidden = false;
}
/* the step parts are moved and put down by, mm (0: none). A bench's 1 mm (the usual) gets finer as the view does: 0.1 mm
   where a millimetre is 30 px or more on the screen, 0.01 mm where it is 300, and on by tens (a particle's close-up is
   10 um across); any other step chosen in Settings › Snap stays */
const pxMm = () => V3D.active() ? V3D.pxPerMm() : V().scale;
export function snapStep() {
  if (project.snap !== 1) return project.snap;
  let k = 0; for (let px = pxMm(); px >= 30 && k < 9; px /= 10) k++;
  return +(10 ** -k).toFixed(9);
}
export const tidyMm = v => +v.toFixed(9);
// a place with no step: to 0.1 um, or a tenth of a pixel where that is less
const freeMm = v => +v.toFixed(clamp(Math.ceil(Math.log10(pxMm())) + 1, 4, 9));
export function snapVal(v, e) {
  const st = snapStep();
  if (!st || (e && e.shiftKey)) return freeMm(v);
  return tidyMm(Math.round(v / st) * st);
}
/* where a part dragged by d from v0 stands: the distance is in steps, not the place, so one off the grid never goes
   against the drag. swept: v0 is where a sweep left it, a place of nobody's choosing, so it is the place that comes to a
   step, once the drag is half a step long */
export function snapMove(v0, d, e, swept) {
  const st = snapStep();
  if (swept && st && !(e && e.shiftKey)) return Math.abs(d) < st / 2 ? v0 : tidyMm(Math.round((v0 + d) / st) * st);
  return !st || (e && e.shiftKey) ? freeMm(v0 + d) : tidyMm(v0 + Math.round(d / st) * st);
}

function endPointer(e) {
  pointers.delete(e.pointerId);
  if (guides) { guides = null; requestRender(); }
  if (!drag) return;
  if (drag.mode === 'move' && drag.started) dragHint(null);
  setTimeout(() => { if (!midDrag()) fwPump(); }, 0);    // what the drag held back
  if (drag.mode === 'pinch') { if (pointers.size === 0) { drag = null; scheduleSave(); } return; }
  if (DRAW_DRAGS.has(drag.mode)) { drawUp(e); return; }
  if (drag.mode === 'grip' || drag.mode === 'bend' || drag.mode === 'run') {
    const moved = (drag.mode === 'grip' || drag.mode === 'run') && drag.started, F = drag.F;
    drag = null; canvas.classList.remove('dragging');
    if (moved && F.route === 'square') squareTidy(F);
    if (moved) changed(); else requestRender();
    return;
  }
  if (drag.mode === 'fibre') {
    const rect = canvas.getBoundingClientRect(), to = drag.cur ? portAt(e.clientX - rect.left, e.clientY - rect.top) : null;
    const d = drag, F = d.fib;
    drag = null; canvas.classList.remove('dragging');
    // laying a new link square: let go (or clicked) off a port, a corner there, and on to the next click
    if (d.square && !F && (!to || pkey(...to) === pkey(...d.from))) {
      if (to && d.laying) { requestRender(); return; }                      // back on its own port: given up
      if (d.cur && !to) d.corners.push({ x: snapVal(wx(d.cur[0])), y: snapVal(wy(d.cur[1])), h1: [0, 0], h2: [0, 0] });
      if (!d.laying) toast('Square: click for each corner, then on a port to join it; Backspace takes the last corner back, Esc stops');
      drag = Object.assign(d, { laying: true });
      requestRender(); return;
    }
    if (!d.cur) {                              // a click on a port: select its fibre
      if (F) { setSelFibreId(F.id); selectOne(null); renderPanel(); }
      requestRender(); return;
    }
    // ELEC hook: a wire joins an output to an input; an output may have several, an input one
    const ek = to ? ELEC.linkKind(d.from, to) : undefined;
    if (to && ek === null && pkey(...to) !== pkey(...d.from)) {
      toast(ELEC.dirOf(d.from) && ELEC.dirOf(to) ? 'A wire joins an output to an input' : 'A wire joins electrical ports only; a fibre or waveguide cannot end on one', true);
      requestRender(); return;
    }
    if (to && ek === 'wire') {
      const [a, b] = ELEC.orient(d.from, to);
      const taken = (project.fibres || []).some(G => G !== F && G.wire && pkey(...G.b) === pkey(...b));
      if (taken) { toast('That input already has a wire: an input takes one', true); requestRender(); return; }
      // a node is a BNC tee: three arms, a cable on each
      const full = q => { const N = getEl(q[0]); return N && N.type === 'elec' && N.kind === 'node' && (project.fibres || []).filter(G => G !== F && G.wire && (pkey(...G.a) === pkey(...q) || pkey(...G.b) === pkey(...q))).length >= 3; };
      if (full(a) || full(b)) { toast('A node is a BNC tee: it takes three cables, one on each arm', true); requestRender(); return; }
      checkpoint();
      if (F) { F.a = a; F.b = b; }
      else {
        project.fibres = project.fibres || [];
        const G = { id: uid(), a, b, wire: true, path: [] };
        // laid square in square mode, its corners from its output; else curved, as every link is
        if (d.square) Object.assign(G, { route: 'square', path: pkey(...a) === pkey(...d.from) ? d.corners : d.corners.slice().reverse() });
        project.fibres.push(G); setSelFibreId(G.id); selectOne(null);
      }
      changed(true);
      return;
    }
    const busy = to && (project.fibres || []).some(G => G !== F && (pkey(...G.a) === pkey(...to) || pkey(...G.b) === pkey(...to)));
    const lk = to ? PIC.linkKind(d.from, to) : null;             // PIC hook: a waveguide between chip ports, a fibre off the chip
    if (to && !busy && pkey(...to) !== pkey(...d.from) && (!lk || (F && !!F.wg !== (lk === 'wg')))) {
      toast(lk ? (F && F.wg ? 'A waveguide joins two ports on a chip' : 'A fibre cannot end on a chip port: join it to a grating coupler\u2019s fibre side') : 'A fibre cannot end on a chip port: join it to a grating coupler\u2019s fibre side', true);
      requestRender(); return;
    }
    if (to && !busy && pkey(...to) !== pkey(...d.from)) {
      checkpoint();
      if (F) { if (pkey(...F.a) === pkey(...d.from)) F.b = to; else F.a = to; }
      else {
        project.fibres = project.fibres || [];
        const G = { id: uid(), a: d.from, b: to, len: 1, loss: 0.2, ftype: 'smf' };   // single-mode, as a fibre loaded without a type is
        if (lk === 'wg') G.wg = PIC.normWg({});
        if (d.square) Object.assign(G, { route: 'square', path: d.corners });
        project.fibres.push(G); setSelFibreId(G.id); selectOne(null);
      }
      changed(true);
    } else if (F && !to) removeFibre(F);        // pulled off its port: the fibre goes
    else {
      // a new wire let go over a part, on no port of it: why it joined nothing
      const on = !to && ELEC.dirOf(d.from) ? hitTest(e.clientX - rect.left, e.clientY - rect.top) : null;
      if (on && on.id !== d.from[0] && on.type !== 'draw') toast(noPortSays(on, d.from), true);
      requestRender();
    }
    return;
  }
  if (drag.mode === 'box') {
    const d = drag;
    drag = null; canvas.classList.remove('dragging');
    if (!d.cur) { if (selectedId || selFibreId || extraSel.size) { selectOne(null); setSelFibreId(null); renderPanel(); } requestRender(); return; }
    const X0 = wx(Math.min(d.px0, d.cur[0])), X1 = wx(Math.max(d.px0, d.cur[0])), Y0 = wy(Math.max(d.py0, d.cur[1])), Y1 = wy(Math.min(d.py0, d.cur[1]));
    const inside = [...new Set(project.elements.filter(el => onTab(el) && (!partsLocked() || el.type === 'draw') && el.x >= X0 && el.x <= X1 && el.y >= Y0 && el.y <= Y1).flatMap(groupOf))].filter(el => !partsLocked() || el.type === 'draw');
    const cur = d.add ? selection() : [];
    setSelection([...cur, ...inside.filter(el => !cur.includes(el))]);
    return;
  }
  if (drag.mode === 'measure') { measureUp(); return; }
  if (drag.mode === 'pan' && drag.right) {
    // a right-drag that panned: no menu after it; one that did not: the menu it held back, if the press brought it
    const menu = RIGHT.menu;
    if (drag.moved) RIGHT.panned = performance.now();
    Object.assign(RIGHT, { on: false, moved: false, menu: null });
    if (!drag.moved && menu) menu();
  }
  else if (drag.mode === 'pan' && !drag.moved && (selectedId || selFibreId)) { selectOne(null); setSelFibreId(null); renderPanel(); }
  // a chosen part pressed on where another lies over it, and not dragged: that other one, or its group
  const over = drag.mode === 'move' && !drag.started && e.type === 'pointerup' && drag.over;
  if (over) setSelection([over, ...groupOf(over).filter(m => m !== over && (!partsLocked() || m.type === 'draw'))]);
  else if (drag.mode === 'move' && !drag.started && drag.wasSel && drag.el.type === 'draw' && drawTool === 'select') setXformMode(xformMode === 'scale' ? 'rotate' : 'scale');
  // one of several chosen, clicked and not dragged: it, or its group, alone
  if (!over && drag.mode === 'move' && !drag.started && e.type === 'pointerup' && extraSel.size) {
    const r = canvas.getBoundingClientRect(), el = drag.el, own = groupOf(el).filter(m => !partsLocked() || m.type === 'draw');
    if (Math.hypot(e.clientX - r.left - drag.px0, e.clientY - r.top - drag.py0) < 3 && !selection().every(x => own.includes(x))) setSelection([el, ...own.filter(m => m !== el)]);
  }
  if ((drag.mode === 'move' || drag.mode === 'rotate') && drag.started) changed();
  else scheduleSave();
  drag = null;
  canvas.classList.remove('dragging');
  requestRender();
}
/* on the selected fibre: double-click a node to take it out, the curve to put one in */

/* Keyboard */
let spaceDown = false;
const PAN_STEP_PX = 32;
const arrowSteps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

/* the page's wiring for this module: done once, from boot.js, after every module is loaded */
export function wirePointer() {
  const sq = document.getElementById('btnSquare');
  if (sq) { setSquareMode(squareOn()); sq.addEventListener('click', () => { const on = setSquareMode(!squareOn()); toast(on ? 'New fibres, wires and waveguides are laid square: click for each corner' : 'New fibres, wires and waveguides are drawn curved'); }); }
  canvas.addEventListener('pointerdown', e => {
    canvas.focus({ preventScroll: true });
    panelHeld(true);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* a pointer the browser no longer tracks (a synthetic one) */ }
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left, py = e.clientY - rect.top;
    pointers.set(e.pointerId, { px, py });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      drag = { mode: 'pinch', d0: Math.hypot(a.px - b.px, a.py - b.py), s0: V().scale,
        cxw: wx((a.px + b.px) / 2), cyw: wy((a.py + b.py) / 2) };
      return;
    }
    hideCtxMenu();
    // laying a square link: a click is its next corner (or the port it ends on: endPointer); the right button stops
    if (drag && drag.mode === 'fibre' && drag.laying) {
      if (e.button === 2) { drag = null; setPenEnded(performance.now()); requestRender(); return; }
      drag.cur = [px, py]; return;
    }
    if (e.button === 2 && penDraft) { finishPen(); setPenEnded(performance.now()); return; }   // the pen's right-click ends its path
    // the right button: a pan if it drags, the menu if it does not
    if (e.button === 2) { drag = { mode: 'pan', px0: px, py0: py, cx0: V().cx, cy0: V().cy, moved: false, right: true }; Object.assign(RIGHT, { on: true, moved: false, menu: null }); return; }
    // the middle button, Space held, or a finger on empty bench: pan
    const panNow = e.button === 1 || spaceDown || LOCKED;            // a locked embed: every press pans
    if (panNow) { e.preventDefault(); drag = { mode: 'pan', px0: px, py0: py, cx0: V().cx, cy0: V().cy, moved: true }; canvas.classList.add('dragging'); return; }
    if (measureMode) { measureDown(px, py, e); return; }
    if (!EMBED && e.button === 0 && drawDown(px, py, e)) return;
    const turn = turnHandleAt(px, py);
    if (turn && turn.box) { if (e.button === 0) { drag = {mode:'rotate',boxTurn:turn.box.begin(),px0:px,py0:py,started:false}; canvas.classList.add('rotate'); return; } }
    else if (turn) {
      const sel = turn.el, B = turn.base;
      // its base's own handle, on the wider ring: the base turned about the post, the optic still
      if (B) {
        drag = { mode: 'rotate', el: sel, started: false, pivot: holderPost(sel), base: true, post0: sel.held.base, a0: Math.atan2(-(py - B.cy), px - B.cx) / deg, face0: sel.held.base };
        return;
      }
      // (in a stock holder the handle turns its post in the post holder: round the post's axis, from where it was taken hold of)
      // (and a holder's base, picked on its own, turns about the post it stands under)
      const unit = sel.type === 'stl' && sel.stock && sel.stock.unit ? holderOf(sel) : null, pv = unit ? holderPost(unit.optic) : sel.held ? holderPost(sel) : null;
      drag = { mode: 'rotate', el: sel, started: false, pivot: pv, unit: !!unit, post0: pv && !unit ? sel.held.post : 0, a0: pv ? Math.atan2(-(py - sy(pv.y)), px - sx(pv.x)) / deg : 0, face0: sel.angle || 0 };
      return;
    }
    // the selected fibre's nodes and handles
    const SF = partsLocked() ? null : selFibre();
    if (SF) {
      const g = fibreGrip(SF, px, py);
      if (g) { drag = { mode: 'grip', F: SF, g, started: false, px0: px, py0: py }; return; }
    }
    // a port: draw a fibre from it, or take up the end of the one already there
    const port = partsLocked() ? null : portAt(px, py, true);
    if (port) {
      // ELEC hook: an electrical output feeds any number of wires, so a drag from it always draws a new one
      const F = ELEC.dirOf(port) === 'out' || ELEC.dirOf(port) === 'io' ? null : (project.fibres || []).find(G => pkey(...G.a) === pkey(...port) || pkey(...G.b) === pkey(...port));
      drag = { mode: 'fibre', from: F ? (pkey(...F.a) === pkey(...port) ? F.b : F.a) : port, fib: F || null, grabbed: port, px0: px, py0: py, cur: null,
        square: F ? F.route === 'square' : squareOn(), corners: [] };          // a new link laid square in square mode; a link taken up keeps its own way
      return;
    }
    // (a chosen part under the pointer is the one pressed on, though another lies over it: a drag moves what is chosen. That
    // other one, drag.over, is chosen by a click without a drag)
    const top = hitTest(px, py), chosen = x => x.id === selectedId || extraSel.has(x.id);
    const under = top && !chosen(top) && !(e.shiftKey || e.ctrlKey || e.metaKey) ? hitTest(px, py, x => chosen(x) && !x.locked) : null;
    const hit = under || top;
    const fh = hit || partsLocked() ? null : fibreAtPx(px, py);
    if (fh) {
      // the selected fibre's curve: pulled, it gives up a node there to drag
      if (fh === SF) { drag = { mode: SF.route === 'square' ? 'run' : 'bend', F: SF, px0: px, py0: py, started: false }; return; }   // (a square one's run slides)
      setSelFibreId(fh.id); selectOne(null); renderPanel(); requestRender();
      drag = { mode: 'pan', px0: px, py0: py, cx0: V().cx, cy0: V().cy, moved: true };
      return;
    }
    if (hit) {
      setSelFibreId(null);
      const mates = groupOf(hit).filter(m => !partsLocked() || m.type === 'draw');     // a group is picked whole (in Draw, its drawings)
      // Shift or Ctrl: in or out of the selection; Ctrl on a group that is the selection: just that one of it
      if (e.shiftKey || e.ctrlKey || e.metaKey) {
        const cur = selection();
        if (!e.shiftKey && mates.length > 1 && cur.length === mates.length && mates.every(m => cur.includes(m))) { setSelection([hit]); return; }
        setSelection(cur.some(x => x.id === hit.id) ? cur.filter(x => !mates.includes(x)) : [...cur, ...mates.filter(m => !cur.includes(m))]);
        return;
      }
      const wasSel = hit.id === selectedId && !extraSel.size;
      if (!(hit.id === selectedId || extraSel.has(hit.id))) { if (mates.length > 1) setSelection([hit, ...mates.filter(m => m !== hit)]); else { selectOne(hit.id); renderPanel(); } }
      // the whole selection moves with it; fibres between its members bring their shapes along
      const group = mateSpread(selection()).filter(x => !x.locked), ids = new Set(group.map(x => x.id));
      const fibres = (project.fibres || []).filter(F => ids.has(F.a[0]) && ids.has(F.b[0]));
      // a curved fibre with one end moving: its bends follow in proportion, those nearest the moving end most
      const halfway = (project.fibres || []).filter(F => F.route !== 'square' && (F.path || []).length && ids.has(F.a[0]) !== ids.has(F.b[0]))
        .flatMap(F => { const n = F.path.length, fromA = ids.has(F.a[0]); return F.path.map((p, j) => [p, p.x, p.y, fromA ? 1 - (j + 1) / (n + 1) : (j + 1) / (n + 1)]); });
      drag = { mode: 'move', wasSel, el: hit, over: under && under !== top ? top : null, group, ids, starts: group.map(x => [x.x, x.y]), nodes: [...fibres.flatMap(F => (F.path || []).map(n => [n, n.x, n.y])), ...halfway],
        ox: wx(px) - hit.x, oy: wy(py) - hit.y, px0: px, py0: py, started: false, x0: hit.x, y0: hit.y };
    } else if (e.pointerType === 'touch') {
      drag = { mode: 'pan', px0: px, py0: py, cx0: V().cx, cy0: V().cy, moved: false };
    } else {
      // empty bench: a box to select with
      drag = { mode: 'box', px0: px, py0: py, cur: null, add: e.shiftKey || e.ctrlKey || e.metaKey };
    }
    canvas.classList.add('dragging');
    requestRender();
  });

  canvas.addEventListener('pointermove', e => {
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left, py = e.clientY - rect.top;
    document.getElementById('coords').textContent =
      (d => 'x ' + wx(px).toFixed(d) + '  y ' + wy(py).toFixed(d) + ' mm')(clamp(Math.ceil(Math.log10(V().scale)) + 1, 2, 7));
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { px, py });

    if (!drag && measureMode && measureDraft && measureDraft.type === 'angle') { measureMove(px, py, e); return; }
    if (!drag && penDraft) {
      setPenCursor([px, py]);
      const N = penDraft.nodes, last = N[N.length - 1];
      if (last && (e.ctrlKey || e.metaKey)) { const [X, Y] = snap15(last.x, last.y, wx(px), wy(py)); setPenCursor([sx(X), sy(Y)]); }
      requestRender(); return;
    }
    if (drag && DRAW_DRAGS.has(drag.mode)) { drawMove(px, py, e); return; }
    if (!drag) {
      setHoverPort(e.pointerType === 'touch' ? null : portAt(px, py, true));
      const sel = selected();
      let cls = turnHandleAt(px, py) ? 'rotate' : '';
      const sd = scaleDrawing();
      const on = cls ? null : hitTest(px, py); pointName(on && e.pointerType !== 'touch' ? on.id : null);      // (its name shown, where a small view has left it out)
      if (!cls && (on || labelAt(px, py) || (sd && scaleGrips(sd).some(q => Math.hypot(px - q.at[0], py - q.at[1]) <= 7)) || (!partsLocked() && (portAt(px, py) || (selFibre() && (fibreGrip(selFibre(), px, py) || fibreAtPx(px, py) === selFibre())))))) cls = 'over';
      canvas.classList.toggle('rotate', cls === 'rotate');
      canvas.classList.toggle('over', cls === 'over');
      // (a beam's radius and waist, off the parts and their handles)
      beamHover(cls || e.buttons || e.pointerType === 'touch' ? null : px, py);
      return;
    }
    if (drag.mode === 'pinch') {
      if (pointers.size < 2) return;
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.px - b.px, a.py - b.py);
      const s = Math.min(ZOOM_MAX, Math.max(0.05, drag.s0 * d / drag.d0));
      const mx = (a.px + b.px) / 2, my = (a.py + b.py) / 2;
      V().scale = s;
      V().cx = drag.cxw - (mx - W / 2) / s;
      V().cy = drag.cyw + (my - H / 2) / s;
      requestRender();
      return;
    }
    if (drag.mode === 'bend') {
      if (Math.hypot(px - drag.px0, py - drag.py0) < 3) return;
      const q = fibreNearest(drag.F, drag.px0, drag.py0);
      checkpoint();
      const i = fibreSplit(drag.F, q.k, clamp(q.t, 0.02, 0.98));
      drag = { mode: 'grip', F: drag.F, g: { type: 'node', i }, started: true, px0: px, py0: py };
    }
    // a square link's run slid across itself, its neighbours stretching to it
    if (drag.mode === 'run') {
      if (!drag.started) {
        if (Math.hypot(px - drag.px0, py - drag.py0) < 3) return;
        checkpoint(); drag.g = squareTake(drag.F, drag.px0, drag.py0); drag.w0 = [wx(drag.px0), wy(drag.py0)]; drag.started = true;
      }
      if (drag.g) { squareMove(drag.F, drag.g, wx(px), wy(py), drag.w0, v => snapVal(v, e)); requestRender(); }
      return;
    }
    if (drag.mode === 'grip') {
      if (!drag.started) {
        if (Math.hypot(px - drag.px0, py - drag.py0) < 2) return;
        checkpoint(); drag.started = true;
        // a square link's corner: its two runs stay straight, so their other ends go with it
        if (drag.F.route === 'square' && drag.g.type === 'node') drag.sq = squareCornerTake(drag.F, drag.g.i);
      }
      if (drag.sq) { squareMove(drag.F, drag.sq, wx(px), wy(py), null, v => snapVal(v, e)); requestRender(); return; }
      moveGrip(drag.F, drag.g, wx(px), wy(py), e.shiftKey);
      requestRender();
      return;
    }
    if (drag.mode === 'fibre') {
      if (!drag.cur && Math.hypot(px - drag.px0, py - drag.py0) < 3) return;
      drag.cur = [px, py];
      setHoverPort(portAt(px, py));
      requestRender();
      return;
    }
    if (drag.mode === 'pan') {
      if (Math.hypot(px - drag.px0, py - drag.py0) > 3) { drag.moved = true; if (drag.right && !RIGHT.moved) { RIGHT.moved = true; canvas.classList.add('dragging'); } }
      V().cx = drag.cx0 - (px - drag.px0) / V().scale;
      V().cy = drag.cy0 + (py - drag.py0) / V().scale;
      requestRender();
      return;
    }
    if (drag.mode === 'box') {
      if (!drag.cur && Math.hypot(px - drag.px0, py - drag.py0) < 3) return;
      drag.cur = [px, py]; requestRender();
      return;
    }
    if (drag.mode === 'measure') { measureMove(px, py, e); return; }
    if (drag.mode === 'move') {
      if (drag.el.locked || !drag.group.length) {
        if (drag.el.locked && !drag.said && Math.hypot(px - drag.px0, py - drag.py0) >= 3) { drag.said = true; toast(drag.el.name + ' is locked in place'); }
        return;
      }
      if (!drag.started) {
        if (Math.hypot(px - drag.px0, py - drag.py0) < 3) return;
        checkpoint(); drag.started = true; sweepsGiveWay(drag.group, MOVES.slide); drag.swept = MOVES.slide.map(k => sweepLeft(drag.el, k));
      }
      dragHint(e);
      const dX = wx(px) - drag.ox - drag.x0, dY = wy(py) - drag.oy - drag.y0;
      // the grabbed element snaps; the rest keep their places against it
      const [nx, ny] = alignDrag(drag.el, snapMove(drag.x0, dX, e, drag.swept[0]), snapMove(drag.y0, dY, e, drag.swept[1]), new Set(drag.group.map(g => g.id)), e, dX, dY), dx = nx - drag.x0, dy = ny - drag.y0;
      drag.group.forEach((g, i) => { g.x = drag.starts[i][0] + dx; g.y = drag.starts[i][1] + dy; });
      for (const [n, x0, y0, t] of drag.nodes) { const k = t === undefined ? 1 : t; n.x = x0 + k * dx; n.y = y0 + k * dy; }
      syncPanel(); requestRender();
      return;
    }
    if (drag.mode === 'rotate') {
      if (drag.boxTurn) {
        if (!drag.started) { if (Math.hypot(px-drag.px0,py-drag.py0)<3) return; checkpoint(); drag.started=true; sweepsGiveWay(selection(), MOVES.any); }
        drag.boxTurn.move(px,py,e.shiftKey); return;
      }
      if (!drag.started) { checkpoint(); drag.started = true; sweepsGiveWay([drag.el], MOVES.turn); }
      if (drag.pivot) {
        // (Shift: the way it faces to the nearest 15°)
        let f = drag.face0 + Math.atan2(-(py - sy(drag.pivot.y)), px - sx(drag.pivot.x)) / deg - drag.a0;
        f = e.shiftKey ? Math.round(f / 15) * 15 : Math.round(f * 10) / 10;
        if (drag.base) drag.el.held.base = +(((f % 360) + 540) % 360 - 180).toFixed(6);
        else if (drag.unit) drag.el.angle = +(((f % 360) + 540) % 360 - 180).toFixed(6); else drag.el.held.post = +(drag.post0 + f - drag.face0).toFixed(6);
        // (the holder's pieces and the optic brought to the turn now, not at the next frame's trace: the panel's
        // position rows and anything that reads the parts before then see where they stand)
        applyHolders();
        syncPanel(); requestRender(); return;
      }
      let a = Math.atan2(-(py - sy(drag.el.y)), px - sx(drag.el.x)) / deg;
      a = e.shiftKey ? Math.round(a / 15) * 15 : Math.round(a * 10) / 10;
      drag.el.angle = a;
      syncPanel(); requestRender();
    }
  });

  canvas.addEventListener('pointerup', endPointer);

  canvas.addEventListener('dblclick', e => {
    if (LOCKED) return;
    if (drawTool === 'node') { const r = canvas.getBoundingClientRect(); if (drawDblClick(e.clientX - r.left, e.clientY - r.top)) return; }
    const F = selFibre();
    if (!F) {
      // an assembly: into its design workspace
      const r0 = canvas.getBoundingClientRect(), hit = hitTest(e.clientX - r0.left, e.clientY - r0.top), A = hit && asmOf(hit);
      if (A && !e.ctrlKey && !e.metaKey) openDesign(A);
      return;
    }
    const rect = canvas.getBoundingClientRect(), px = e.clientX - rect.left, py = e.clientY - rect.top;
    const g = fibreGrip(F, px, py);
    if (g && g.type === 'node') { checkpoint(); F.path.splice(g.i, 1); changed(); return; }
    const q = fibreNearest(F, px, py);
    if (q && q.d < 6) { checkpoint(); fibreSplit(F, q.k, clamp(q.t, 0.02, 0.98)); changed(); }
  });

  canvas.addEventListener('pointercancel', endPointer);
  // (after the bench's own, in 2D and 3D: the view moves clear of the panel once the drag is over)
  for (const t of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(t, () => panelHeld(false));

  canvas.addEventListener('pointerleave', () => { document.getElementById('coords').textContent = ''; setHoverPort(null); pointName(null); beamHover(null); });
  for (const t of ['pointerdown', 'wheel']) canvas.addEventListener(t, () => beamHover(null), { passive: true });

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    wheelZoom(e.deltaY, e.clientX - rect.left, e.clientY - rect.top);
  }, { passive: false });

  const panKeys = new Set();
  function setSpace(down) {
    if (spaceDown === down) return;
    spaceDown = down; canvas.classList.toggle('dragging', down);
  }
  document.addEventListener('keyup', e => { panKeys.delete(e.key); if (e.key === ' ') setSpace(false); });
  window.addEventListener('blur', () => { panKeys.clear(); setSpace(false); });

  document.addEventListener('keydown', e => {
    const t = e.target, mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveBench(); return; }
    // (in a number box nothing has been typed in since it was filled, Ctrl+Z is the bench's: _untyped, ui/panel.js)
    const benchUndo = mod && e.key.toLowerCase() === 'z' && t?._untyped?.();
    if ((typingIn(t) && !benchUndo) || t?.isContentEditable) return;
    const mv = arrowSteps[e.key];
    if (mv || e.key === ' ') {
      // The context menu can leave focus on the canvas. A drag owns its starting view.
      if (e.defaultPrevented || mod || e.altKey || e.isComposing || document.body.classList.contains('rt-lens-open')
        || t?.closest?.('dialog, [role="dialog"], [role="menu"]') || !document.getElementById('ctxMenu').hidden) return;
      if (!mv) { e.preventDefault(); setSpace(true); return; }
      if (drag) { e.preventDefault(); return; }
      // Releasing Space before a held arrow must not turn a pan into a nudge.
      const pan = LOCKED || spaceDown || (e.repeat && panKeys.has(e.key));
      const group = pan ? null : selection();
      if (!group?.length) {
        e.preventDefault(); panKeys.add(e.key);
        return panView(mv[0] * PAN_STEP_PX, mv[1] * PAN_STEP_PX);
      }
      const step = e.shiftKey ? 10 : (snapStep() || 0.1), dx = mv[0] * step, dy = mv[1] * step, along = dx ? ['x'] : ['y'];
      if (group.length > 1) { e.preventDefault(); checkpoint(); sweepsGiveWay(group, along); moveEls(group, dx, dy); changed(false); return; }
      const el = selected();
      if (!el) return;
      e.preventDefault();
      if (el.locked) return toast(el.name + ' is locked in place');
      checkpoint(); sweepsGiveWay([el], along);
      el.x = tidyMm(el.x + dx); el.y = tidyMm(el.y + dy);
      return changed();
    }
    if (LOCKED) return;
    if (drag && drag.mode === 'fibre' && drag.laying) {                    // laying a square link
      if (e.key === 'Escape') { e.preventDefault(); drag = null; requestRender(); return; }
      if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); drag.corners.pop(); requestRender(); return; }
    }
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (mod && !e.shiftKey && e.key.toLowerCase() === 'a') { e.preventDefault(); setSelection(project.elements.filter(x => onTab(x) && (!partsLocked() || x.type === 'draw'))); return; }
    if (mod && e.shiftKey && e.key.toLowerCase() === 'a') { e.preventDefault(); if (palette !== 'draw') setPalette('draw'); alignShown(!alignBox || alignBox.hidden); return; }
    if (mod && e.key.toLowerCase() === 'g') { e.preventDefault(); if (e.shiftKey) ungroupEls(selection()); else groupEls(selection()); return; }
    if (!mod && !e.altKey && !EMBED && drawKey(e)) return;
    if (!mod && !e.altKey && !e.shiftKey && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); fitView(); return; }
    if (!mod && (e.key === 'z' || e.key === 'Z')) { zoomToSelection(); return; }
    if (!mod && (e.key === 'm' || e.key === 'M')) { setMeasure(!measureMode); return; }
    // R turns the selection 90 degrees anticlockwise, Shift+R clockwise
    if (!mod && !e.altKey && (e.key === 'r' || e.key === 'R')) {
      const list = selection();
      if (!list.length) return;
      e.preventDefault();
      if (list.every(x => x.locked)) { toast((list.length === 1 ? list[0].name + ' is' : 'They are') + ' locked in place'); return; }
      rotateEls(list, e.shiftKey ? -90 : 90);
      return;
    }
    if (e.key === 'Escape' && measureMode) { if (measureDraft) { setMeasureDraft(null); requestRender(); } else setMeasure(false); return; }
    if (measureMode && (e.key === 'Delete' || e.key === 'Backspace')) {
      // the last one on this tab
      e.preventDefault();
      const M = project.measures || [], i = M.map(m => m.bench).lastIndexOf(project.tab);
      if (i >= 0) { checkpoint(); M.splice(i, 1); scheduleSave(); requestRender(); }
      return;
    }
    const group = selection(), multi = group.length > 1, el = multi ? null : selected();
    if (!multi && !el) {
      const F = selFibre(), S = suppressedPart(selectedId);       // (a suppressed part chosen in the parts list)
      if (S && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); removeEls([S]); return; }
      if (S && e.key === 'Escape') { selectOne(null); renderPanel(); requestRender(); return; }
      if (F && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); removeFibre(F); }
      if (F && e.key === 'Escape') { setSelFibreId(null); renderPanel(); requestRender(); }
      return;
    }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSel(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); multi ? removeEls(group) : removeEl(el); return; }
    if (e.key === 'Escape') { selectOne(null); renderPanel(); requestRender(); return; }
  });

}
