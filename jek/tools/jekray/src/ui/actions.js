import { bxCopyRecords, bxPasteRecords } from '../core/boxes.js';
import { rowsAnew } from './readouts.js';
import { beamAt } from '../core/beams-hom.js';
import { PAGE_FORMAT, PAGE_MODE, cloud } from '../core/constants.js';
import { asmCheck, asmKind, asmOf, asmOfSelection, normAssemblies, remapDesign } from '../core/assembly.js';
import { liveMates, mateSpread, matesCopied, normMates } from '../core/mates.js';
import { designOne, makeAssembly, splitAssembly } from './assembly.js';
import { fmtLen } from '../core/format.js';
import { V, dropParts, extraSel, future, history, nextName, project, selectOne, selectedId, setSuppressed, uid } from '../state/project.js';
import { heldOff, getEl, makeElement, normElement, oneGroup, wholeId } from '../state/elements.js';
import { onTab } from '../state/tabs.js';
import { lastTrace } from '../engines/trace.js';
import { shownLight } from '../engines/steady.js';
import { resize,
  answerFirst, H, W, canvas, ctx, fibreAtPx, figure, getCss, halfSize, hornShape, lightLayer, partsBw, removeFibre, requestRender,
  selection, setSelFibreId, setSelection, sx, sy, themeDark, worldBox, wx, wy, otherHalves, stage
} from './render.js';
import { arrowAt, editText, flipEls, groupEls, groupOf, holdName, labelAt, noteAt, partsLocked, penEnded, restack, ungroupEls } from './drawings.js';
import { RIGHT, drag, hitTest, setDrag, snapStep, snapVal, tidyMm } from './pointer.js';
import { portWorld, portsOf } from '../engines/fibre.js';
import { V3D } from './view3d.js';
import { stopSweepsFor, updateSweepButtons } from './optimise.js';
import { heldPicking, panelWaits, renderPanel, showSection, syncPanel } from './panel.js';
import { h } from '../../../shared/ui/dom.js';
import { accountGate, keepHere } from '../../../shared/ui/pro.js';
import { benchIsOpening } from './opening.js';
import { checkpoint, redoWords, switchTab, undoWords } from './tabs.js';
import { openProjectData, parseProjectText } from '../io/open.js';
import { saveNudge } from '../io/nudges.js';
import { goal } from '../../../shared/io/usage.js';
import { savesToCloud } from '../io/cloud.js';
import { downloaded } from '../../../shared/io/cloud-save.js';
import { hooks } from '../core/hooks.js';
import { autosaveNow, saveTimer, scheduleSave } from '../io/autosave.js';
import { benchToSave, playing, restParts, sweepBenchEdited, sweepsHandDone } from './sweeps.js';
import { openDesign } from '../io/designs.js';
import { deg, num } from '../core/maths.js';
import { ZOOM_MAX, clamp } from '../../../shared/core/limits.js';
import { EMBED, LOCKED, TEST_MODE } from '../../../shared/core/runtime.js';
import { setProp } from './say.js';

/* ==========================================================================
   Actions
   ========================================================================== */

export function changed(rebuildPanel) {
  hooks.boxChanged();
  hooks.facesChanged();
  sweepsHandDone(); rowsAnew();
  if (rebuildPanel) renderPanel(); else syncPanel();
  sweepBenchEdited();                                    // a field sweep's frames kept unless the light changed
  updateSweepButtons();
  updateUndoButtons();
  scheduleSave();
  requestRender();
}

/* the light on the bench as lines, each with its half-width: the beams, and the rays where they are followed. Too many rays
   to keep clear of (a lamp's) are left out: they are everywhere */
function lightLines() {
  const L = [];
  for (const b of lastTrace.beams || []) {
    if (b.bench !== project.tab || b.fan || !(b.len > 0) || !isFinite(b.dx) || (b.w !== undefined && b.w < 1e-3)) continue;
    const w = t => { const q = beamAt(b.qr + t, b.qi, b.n, b.nm, 1); return q ? q.w : 0; };
    L.push({ x: b.x0, y: b.y0, dx: b.dx, dy: b.dy, len: Math.min(b.len, 1e5), w });
  }
  const R = [];
  for (const r of lastTrace.rays || []) {
    if (r.bench !== project.tab || r.sc) continue;
    for (let i = 2; i + 1 < r.pts.length; i += 2) {
      const dx = r.pts[i] - r.pts[i - 2], dy = r.pts[i + 1] - r.pts[i - 1], len = Math.hypot(dx, dy);
      if (len > 0 && isFinite(len)) R.push({ x: r.pts[i - 2], y: r.pts[i - 1], dx: dx / len, dy: dy / len, len, w: () => 0 });
    }
    if (R.length > 3000) return L;
  }
  return L.concat(R);
}
/* The light under a point of the bench, for a part put down there: the way it goes (degrees), and where its middle is, if
   that is within a few pixels. The strongest beam the point is within, or, where the light is rays, the rays across
   the part's own face: the mean of their ways, so a converging fan gives its axis and a lamp the way from it. A point in no light: null */
const DROP_PX = 8;
function lightUnder(x, y, half) {
  const tol = DROP_PX / V().scale, near = q => (q.d <= 6 / V().scale ? { x: q.px, y: q.py } : {});
  let best = null;
  const foot = (x0, y0, dx, dy, len) => { const t = (x - x0) * dx + (y - y0) * dy; return t < 0 || t > len ? null : { t, off: (y - y0) * dx - (x - x0) * dy, px: x0 + dx * t, py: y0 + dy * t }; };
  for (const b of lastTrace.beams || []) {
    if (b.bench !== project.tab || b.fan || !(b.len > 0) || !isFinite(b.dx) || Math.hypot(b.dx, b.dy) < 0.5) continue;
    const f = foot(b.x0, b.y0, b.dx, b.dy, b.len), g = f && beamAt(b.qr + f.t, b.qi, b.n, b.nm, 1), d = f && Math.abs(f.off);
    if (f && d <= Math.max(tol, g ? g.w : 0) && (!best || b.w > best.w)) best = { w: b.w, d, px: f.px, py: f.py, a: Math.atan2(b.dy, b.dx) / deg };
  }
  if (best) return Object.assign({ a: best.a }, near(best));
  const R = [];
  for (const r of lastTrace.rays || []) if (r.bench === project.tab && !r.sc) for (let i = 2; i + 1 < r.pts.length; i += 2) {
    const dx = r.pts[i] - r.pts[i - 2], dy = r.pts[i + 1] - r.pts[i - 1], len = Math.hypot(dx, dy), f = len > 0 && isFinite(len) ? foot(r.pts[i - 2], r.pts[i - 1], dx / len, dy / len, len) : null;
    if (f && Math.abs(f.off) <= Math.max(tol, half)) R.push({ src: r.src, w: r.w || 0, off: f.off, dx: dx / len, dy: dy / len, px: f.px, py: f.py });
  }
  if (!R.length) return null;
  const n = R.reduce((a, q) => (Math.abs(q.off) < Math.abs(a.off) ? q : a));
  const with_ = R.filter(q => q.src === n.src && q.dx * n.dx + q.dy * n.dy > 0.86).sort((a, b) => a.off - b.off);
  // (in the light: on a ray, or between two of a fan's; between two beams apart is in neither)
  const k = with_.findIndex(q => q.off > 0), span = with_[with_.length - 1].off - with_[0].off;
  if (Math.abs(n.off) > tol && !(k > 0 && with_[k].off - with_[k - 1].off < 0.4 * span)) return null;
  let sx_ = 0, sy_ = 0, px = 0, py = 0, W_ = 0;
  for (const q of with_) { const w = q.w || 1e-12; sx_ += w * q.dx; sy_ += w * q.dy; px += w * q.px; py += w * q.py; W_ += w; }
  // (moved across the light alone, never along it)
  const s = Math.hypot(sx_, sy_), nx = -sy_ / s, ny = sx_ / s, off = (px / W_ - x) * nx + (py / W_ - y) * ny;
  return Object.assign({ a: Math.atan2(sy_, sx_) / deg }, near({ d: Math.abs(off), px: x + off * nx, py: y + off * ny }));
}
/* A new part put down on the light turns to it, and its middle goes to the light's when it is all but there. Every part is
   made to stand in light along +x (a screen faces it, a lens square to it, a flat mirror at 45 degrees to it), so it is
   turned from that by the way the light goes. No part of the light's own (a source), nor a part no light goes through */
const NOT_TURNED = new Set(['source', 'draw', 'elec', 'fcomp', 'pic', 'stl', 'link', 'particle']);
export function turnToLight(el, made) {
  const q = NOT_TURNED.has(el.type) ? null : lightUnder(el.x, el.y, halfSize(el));
  el.angle = made;
  if (!q) return;
  el.angle = +((((made + q.a) % 360) + 540) % 360 - 180).toFixed(3);
  if (el.angle === -180) el.angle = 180;
  if (q.x !== undefined) { el.x = +q.x.toFixed(4); el.y = +q.y.toFixed(4); }
}
/* does a line of light cross a box (its half-width there, and a gap, allowed for) */
function lineHits(q, x0, x1, y0, y1, gap) {
  const t = clamp((((x0 + x1) / 2 - q.x) * q.dx + ((y0 + y1) / 2 - q.y) * q.dy), 0, q.len), m = q.w(t) + gap;
  let lo = 0, hi = q.len;
  for (const [p, d, a, b] of [[q.x, q.dx, x0 - m, x1 + m], [q.y, q.dy, y0 - m, y1 + m]]) {
    if (Math.abs(d) < 1e-12) { if (p < a || p > b) return false; continue; }
    const t0 = (a - p) / d, t1 = (b - p) / d;
    lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
  }
  return lo <= hi;
}
/* A new part moved to the nearest place in view where its outline is clear of every part's there and of the light, which
   it would cut or half cover; failing that, clear of the parts. A circuit block or a fibre part, which may be larger than
   the optics and works wherever it stands, goes past the view's edge when the view has no room, and the view is widened to
   show it. Left where it is when there is no place (a bench zoomed in, or a part as large as the view) */
function standClear(el) {
  const box = e => { const b = worldBox(e); return isFinite(b.x0 + b.x1 + b.y0 + b.y1) ? b : null; }, own = box(el), gap = 1;
  if (!own || el.type === 'draw') return;
  const there = project.elements.filter(e => onTab(e) && e.type !== 'draw').map(box).filter(Boolean), light = lightLines();
  const hits = (dx, dy) => there.some(b => own.x0 + dx < b.x1 + gap && own.x1 + dx > b.x0 - gap && own.y0 + dy < b.y1 + gap && own.y1 + dy > b.y0 - gap);
  const lit = (dx, dy) => light.some(q => lineHits(q, own.x0 + dx, own.x1 + dx, own.y0 + dy, own.y1 + dy, gap));
  if (!hits(0, 0) && !lit(0, 0)) return;
  // (in view: clear of what stands over the bench, its toolbar and panels)
  const { mL, mR, mT, mB } = stageClear();
  const seen = (dx, dy) => sx(own.x0 + dx) > mL && sx(own.x1 + dx) < W - mR && sy(own.y1 + dy) > mT && sy(own.y0 + dy) < H - mB;
  // (steps of an eighth of the part, at least the snap's, sixteen each way; the nearest first)
  const st = Math.max(snapStep(), own.x1 - own.x0, own.y1 - own.y0) / 8;
  const find = (step, ok) => {
    const at = [];
    for (let i = -16; i <= 16; i++) for (let j = -16; j <= 16; j++) at.push([i * step, j * step]);
    for (const [dx, dy] of at.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))) {
      const x = snapVal(el.x + dx), y = snapVal(el.y + dy);
      if (!hits(x - el.x, y - el.y) && ok(x - el.x, y - el.y)) { el.x = x; el.y = y; return true; }
    }
    return false;
  };
  if (find(st, (dx, dy) => seen(dx, dy) && !lit(dx, dy))) return;
  if (!NET_PART.has(el.type)) { find(st, seen); return; }
  if (find(st, (dx, dy) => !lit(dx, dy)) || find(2 * st, () => true)) showToo(box(el));
}
/* A design just put on the bench with its light (els, already on it), moved as one to the nearest place where nothing stands
   and no light that was there passes, when its own is taken. Where its light leaves it (dir, the way it goes) is kept clear of
   parts too, if it can be, or what was there would be lit by it. In view first; else past the view's edge (showAll brings it in).
   Returns whether it was moved. copy: these are copies (copyStandsClear), moved only if one of them stands on a part there,
   and a copy of one part is kept clear of parts alone, as it may well be wanted in the light */
export function designStandsClear(els, dir, copy) {
  const box = e => { const b = worldBox(e); return isFinite(b.x0 + b.x1 + b.y0 + b.y1) ? b : null; }, mine = new Set(els.map(e => e.id)), gap = 2;
  const around = L => L.reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) }));
  const own = els.filter(e => !copy || e.type !== 'draw').map(box).filter(Boolean), there = project.elements.filter(e => onTab(e) && e.type !== 'draw' && !mine.has(e.id)).map(box).filter(Boolean);
  if (!own.length || !there.length) return false;
  // (the light as it was last drawn, before the design came)
  const O = around(own), T = around(there), light = copy && els.length === 1 ? [] : lightLines(), far = 1e5;
  const S = !dir ? O : Math.abs(dir[0]) >= Math.abs(dir[1]) ? { ...O, [dir[0] > 0 ? 'x1' : 'x0']: (dir[0] > 0 ? O.x1 + far : O.x0 - far) } : { ...O, [dir[1] > 0 ? 'y1' : 'y0']: (dir[1] > 0 ? O.y1 + far : O.y0 - far) };
  const hits = (B, dx, dy) => there.some(b => B.x0 + dx < b.x1 + gap && B.x1 + dx > b.x0 - gap && B.y0 + dy < b.y1 + gap && B.y1 + dy > b.y0 - gap);
  const free = (dx, dy) => !hits(O, dx, dy) && !light.some(q => lineHits(q, O.x0 + dx, O.x1 + dx, O.y0 + dy, O.y1 + dy, gap)), ahead = (dx, dy) => !hits(S, dx, dy);
  if (copy ? !own.some(b => hits(b, 0, 0)) : free(0, 0) && ahead(0, 0)) return false;
  const { mL, mR, mT, mB } = stageClear(), seen = (dx, dy) => sx(O.x0 + dx) > mL && sx(O.x1 + dx) < W - mR && sy(O.y1 + dy) > mT && sy(O.y0 + dy) < H - mB;
  // (as far as clear past everything there, in twenty-four steps or fewer each way, whole millimetres; the nearest first)
  const w = O.x1 - O.x0, ht = O.y1 - O.y0, rx = Math.max(Math.abs(T.x1 - O.x0), Math.abs(O.x1 - T.x0)) + 3 * gap, ry = Math.max(Math.abs(T.y1 - O.y0), Math.abs(O.y1 - T.y0)) + 3 * gap;
  const st = (r, d) => Math.max(1, Math.ceil(Math.min(r / 24, Math.max(d / 4, 1)))), dxs = st(rx, w), dys = st(ry, ht), at = [];
  for (let i = -Math.ceil(rx / dxs); i <= Math.ceil(rx / dxs); i++) for (let j = -Math.ceil(ry / dys); j <= Math.ceil(ry / dys); j++) if (Math.max(Math.abs(i), Math.abs(j)) <= 60) at.push([i * dxs, j * dys]);
  at.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  let to = null;
  const ok = at.filter(p => free(...p));
  for (const good of [p => seen(...p) && ahead(...p), p => ahead(...p), p => seen(...p), () => true]) if ((to = ok.find(good))) break;
  if (!to) return false;
  for (const e of els) { e.x = +(e.x + to[0]).toFixed(6); e.y = +(e.y + to[1]).toFixed(6); }
  return true;
}
/* Copies just put down (made, already on the bench, before it is drawn with them) taken to the nearest free place if they
   stand on a part, the fibres between them with them. Laid 5 mm off the originals they overlapped them, and a bench copied
   whole made cavities between them */
function copyStandsClear(made) {
  const x0 = made[0].x, y0 = made[0].y;
  if (!designStandsClear(made, null, true)) return;
  const dx = made[0].x - x0, dy = made[0].y - y0, ids = new Set(made.map(e => e.id));
  for (const F of project.fibres || []) if (ids.has(F.a[0]) && ids.has(F.b[0])) for (const n of F.path || []) { n.x += dx; n.y += dy; }
  showAll(made);
}
/* parts just put on the bench brought into view, all of them, once their panel has opened beside it: the view widened no
   more than it takes */
export function showAll(els) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const L = els.filter(e => project.elements.includes(e) && onTab(e)).map(worldBox).filter(b => isFinite(b.x0 + b.x1 + b.y0 + b.y1));
    if (!L.length || V3D.active()) return;
    showToo({ x0: Math.min(...L.map(b => b.x0)), x1: Math.max(...L.map(b => b.x1)), y0: Math.min(...L.map(b => b.y0)), y1: Math.max(...L.map(b => b.y1)) });
    scheduleSave(); requestRender();
  }));
}
const NET_PART = new Set(['elec', 'fcomp', 'pic']);
/* the view widened, no more than it takes, to hold a box beside what it shows */
function showToo(b) {
  const { mL, mR, mT, mB, vw, vh } = stageClear(), v = V(), at = (px, py) => [v.cx + (px - W / 2) / v.scale, v.cy - (py - H / 2) / v.scale];
  const [l, t] = at(mL, mT), [r, d] = at(W - mR, H - mB), pad = 0.05 * Math.max(b.x1 - b.x0, b.y1 - b.y0);
  if (b.x0 >= l && b.x1 <= r && b.y0 >= d && b.y1 <= t) return;
  const x0 = Math.min(l, b.x0 - pad), x1 = Math.max(r, b.x1 + pad), y0 = Math.min(d, b.y0 - pad), y1 = Math.max(t, b.y1 + pad);
  const s = Math.max(0.05, Math.min(vw / (x1 - x0), vh / (y1 - y0)));
  Object.assign(v, { cx: (x0 + x1) / 2 - (mL - mR) / (2 * s), cy: (y0 + y1) / 2 + (mT - mB) / (2 * s), scale: s });
}
export function addElement(kind) {
  checkpoint();
  const n = project.elements.length;
  const off = (n % 5) * 4;
  const el = makeElement(kind, snapVal(V().cx + off), snapVal(V().cy - off));
  el.bench = project.tab;
  standClear(el);
  project.elements.push(el);
  selectOne(el.id);
  changed(true);
}
/* the wires and fibres from parts copied to parts that are not: left out of the copy, and said so, by the parts they go to */
export function linksLeft(list) {
  const ids = new Set(list.map(e => e.id)), left = (project.fibres || []).filter(F => ids.has(F.a[0]) !== ids.has(F.b[0]));
  if (!left.length) return '';
  const to = [...new Set(left.map(F => (getEl(ids.has(F.a[0]) ? F.b[0] : F.a[0]) || {}).name).filter(Boolean))], wires = left.filter(F => F.wire).length, fibres = left.length - wires;
  const count = (n, w) => (n ? [n + ' ' + w + (n > 1 ? 's' : '')] : []), names = to.length > 3 ? [...to.slice(0, 2), to.length - 2 + ' other parts'] : to;
  return [...count(wires, 'wire'), ...count(fibres, 'fibre')].join(' and ') + ' to ' + names.join(', ').replace(/, ([^,]*)$/, ' and $1') + (left.length > 1 ? ' were' : ' was') + ' not copied';
}
export function duplicate(el) {
  const left = linksLeft([el]);
  checkpoint();
  const c = normElement(JSON.parse(JSON.stringify(restParts([el])[0])));
  c.id = uid(); c.name = nextName(el.name.replace(/\s+\d+$/, '')); delete c.group; delete c.within;
  c.x += 5; c.y -= 5;
  project.elements.push(c);
  copyStandsClear([c]);
  selectOne(c.id);
  changed(true);
  if (left) toast(left);
}
/* move, turn and remove several at once (locked ones stay) */
export function moveEls(list, dx, dy) {
  list = mateSpread(list);                                // (what is mated to them goes with them)
  const ids = new Set(list.filter(e => !e.locked).map(e => e.id));
  for (const e of list) if (!e.locked) { e.x = tidyMm(e.x + dx); e.y = tidyMm(e.y + dy); }
  for (const F of project.fibres || []) if (ids.has(F.a[0]) && ids.has(F.b[0])) for (const n of F.path || []) { n.x += dx; n.y += dy; }
}
/* turned by deg about their middle: each element's own angle too, and the shapes of the
   fibres between them */
export function rotateEls(list, degs, record = true) {
  // (a box turns whole: its other members with the ones picked, and its frame with them)
  const boxes = list.map(e => hooks.boxGroup(e)).filter(Boolean);
  if (boxes.some(m => m.some(e => e.locked))) { toast('Unlock every part of the box before turning it.'); return; }
  list = [...new Set([...list, ...boxes.flat()])];
  const free = mateSpread(list).filter(e => !e.locked);
  if (!free.length) return;
  if (record) checkpoint(); // A continuous canvas rotation records one checkpoint at the start of the drag.
  const cx = free.reduce((a, e) => a + e.x, 0) / free.length, cy = free.reduce((a, e) => a + e.y, 0) / free.length;
  const r = degs * deg, c = Math.cos(r), sn = Math.sin(r), rot = (x, y) => [cx + (x - cx) * c - (y - cy) * sn, cy + (x - cx) * sn + (y - cy) * c];
  for (const e of free) { if (free.length > 1) [e.x, e.y] = rot(e.x, e.y); e.angle = ((e.angle + degs) % 360 + 540) % 360 - 180; }
  const ids = new Set(free.map(e => e.id));
  if (free.length > 1) for (const F of project.fibres || []) if (ids.has(F.a[0]) && ids.has(F.b[0])) for (const n of F.path || []) {
    [n.x, n.y] = rot(n.x, n.y);
    for (const k of ['h1', 'h2']) n[k] = [n[k][0] * c - n[k][1] * sn, n[k][0] * sn + n[k][1] * c];
  }
  hooks.boxTurned(free, degs);
  changed(true);
}
export function removeEls(list) {
  if (!list.length) return;
  checkpoint();
  const ids = new Set(list.map(e => e.id));
  for (const e of list) stopSweepsFor(e);
  dropParts(ids);                                        // (a suppressed one too, chosen in the parts list)
  selectOne(null);
  changed(true);
}
/* suppressed, as a CAD feature is: out of the bench, in 2D and 3D, and out of every engine, until unsuppressed (the
   fibres plugged into it wait, as they are: state/project.js setSuppressed). One part suppressed stays chosen, its
   panel saying so with Unsuppress, and so does one with its holder; several are put down. One step for Undo */
export function suppressEls(list, on) {
  list = list.filter(e => !!e.suppressed !== !!on);
  if (!list.length) return;
  checkpoint();
  if (on) for (const e of list) stopSweepsFor(e);
  setSuppressed(list, on);
  const H = on ? heldOff(list[0]) : null, one = list.length === 1 ? list[0] : H && H.bodies.length + 1 === list.length ? H.optic : null;
  if (on) selectOne(one ? one.id : null);
  else { const here = list.filter(onTab); setSelection(here.length ? here : []); }
  changed(true);
}
/* the parts list's right-click menu for a row: a part in play has the bench's, a suppressed one its own */
export function partsListMenu(X, Y, el) {
  if (!el.suppressed) { if (!onTab(el)) switchTab(el.bench); benchMenu(X, Y, el, [el.x, el.y]); return; }
  selectOne(el.id); renderPanel(); requestRender();
  showCtxMenu(X, Y, [
    { label: 'Unsuppress', fn: () => suppressEls(withMount(el), false) },
    { label: 'Delete', key: 'Del', fn: () => removeEls(withMount(el)) }]);
}
/* a suppressed part, with the holder suppressed with it */
export const withMount = el => { const H = heldOff(el); return H ? [H.optic, ...H.bodies] : [el]; };
/* why parts locked in place do not move, or '' when one of them can */
export const lockedSays = list => (list.length && list.every(e => e.locked) ? (list.length === 1 ? list[0].name + ' is' : 'They are') + ' locked in place' : '');
export function setLocked(list, on) { checkpoint(); for (const e of list) { if (on) e.locked = true; else delete e.locked; } changed(true); }
export function moveToTab(list, id) { checkpoint(); for (const e of list) e.bench = id; switchTab(id); setSelection(list); changed(true); }
/* line up and space out: the middles on one line, or evenly between the outermost two */
export function alignEls(list, how) {
  const free = list.filter(e => !e.locked);
  if (free.length < 2) return;
  checkpoint();
  const k = how === 'x' || how === 'dx' ? 'x' : 'y';
  if (how === 'x' || how === 'y') { const m = free.reduce((a, e) => a + e[k], 0) / free.length; for (const e of free) e[k] = snapVal(m); }
  else {
    const s2 = free.slice().sort((a, b) => a[k] - b[k]), lo = s2[0][k], hi = s2[s2.length - 1][k];
    s2.forEach((e, i) => { e[k] = +(lo + (hi - lo) * i / (s2.length - 1)).toFixed(4); });
  }
  changed(true);
}

/* ---------- Copy and paste ----------
   What is copied is the elements and the fibres between them, as JSON, on the system
   clipboard (so it pastes into another tab, or another project in another window) and kept
   here too for the menu's Paste. A paste gets new names where the old ones are taken, and
   a split source keeps pointing at its laser if that came along. */
let clipMem = null;
/* (a part being swept is copied from where it stood before its sweep began, as it is saved, not from where the sweep has it now) */
export function clipOf(list) {
  list = restParts(list);
  const ids = new Set(list.map(e => e.id));
  const asms = (project.assemblies || []).filter(a => list.some(e => e.group === a.id) && project.elements.filter(e => e.group === a.id).every(e => ids.has(e.id)));
  const mates = liveMates().filter(m => ids.has(m.a.el) && ids.has(m.b.el));
  return { format: 'jekray-clip', version: 1, from: project.tab, boxes: bxCopyRecords(project, [...ids]), elements: JSON.parse(JSON.stringify(list)), ...(asms.length ? { assemblies: JSON.parse(JSON.stringify(asms)) } : {}),
    ...(mates.length ? { mates: JSON.parse(JSON.stringify(mates)) } : {}),
    fibres: JSON.parse(JSON.stringify((project.fibres || []).filter(F => ids.has(F.a[0]) && ids.has(F.b[0])))) };
}
export function pasteClip(clip, at) {
  if (!clip || clip.format !== 'jekray-clip' || !Array.isArray(clip.elements) || !clip.elements.length) return false;
  checkpoint();
  const map = new Map(), made = [], groups = new Map();
  const cx = clip.elements.reduce((a, e) => a + num(e.x, 0), 0) / clip.elements.length, cy = clip.elements.reduce((a, e) => a + num(e.y, 0), 0) / clip.elements.length;
  // at the point given; else on top of the originals, nudged if they are on this tab, or at the nearest free place if that
  // is on a part
  let dx = 0, dy = 0;
  // (on the grid by the first of them, the others as far from it as they were)
  if (at) { const q = clip.elements[0], x0 = num(q.x, 0), y0 = num(q.y, 0); dx = snapVal(x0 + at[0] - cx) - x0; dy = snapVal(y0 + at[1] - cy) - y0; }
  else if (clip.from === project.tab && project.elements.some(e => clip.elements.some(c => c.id === e.id))) { dx = 5; dy = -5; }
  for (const c of clip.elements) {
    const e = normElement(Object.assign({}, c, { id: undefined, bench: project.tab, locked: false }));
    if (!e) continue;
    e.id = uid();
    for (const k of ['group', 'within']) if (e[k]) { if (!groups.has(e[k])) groups.set(e[k], 'g' + uid().slice(1)); e[k] = groups.get(e[k]); }   // a group of its own
    if (project.elements.some(x => x.name === e.name) || made.some(x => x.name === e.name)) e.name = nextName(String(c.name).replace(/\s+\d+$/, ''));
    e.x = tidyMm(e.x + dx); e.y = tidyMm(e.y + dy);
    map.set(c.id, e.id); made.push(e);
    project.elements.push(e);             // at once, so the next one's name sees it
  }
  // (one mounted optic copied out of a larger group is in none)
  for (const g of new Set(made.map(e => e.within).filter(Boolean))) { const M = made.filter(e => e.within === g); if (new Set(M.map(e => e.group || e.id)).size < 2) for (const e of M) delete e.within; }
  for (const e of made) if (e.splitFrom && map.has(e.splitFrom)) e.splitFrom = map.get(e.splitFrom);
  // a whole assembly copied: its record with it, for the copy's own group
  for (const a of Array.isArray(clip.assemblies) ? clip.assemblies : []) {
    if (!groups.has(a.id) || !map.has(a.ref)) continue;
    project.assemblies = (project.assemblies || []).concat(normAssemblies([Object.assign({}, a, { id: groups.get(a.id), ref: map.get(a.ref), ...(a.seq ? { seq: a.seq.map(q => map.get(q) || q) } : {}), name: String(a.name) + ' copy', design: remapDesign(a.design, map) })], made));
  }
  // mates between parts copied: held together in the copy too
  const mc = matesCopied(normMates(clip.mates, clip.elements), map);
  if (mc.length) project.mates = (project.mates || []).concat(mc);
  project.fibres = project.fibres || [];
  for (const F of clip.fibres || []) {
    if (!map.has(F.a[0]) || !map.has(F.b[0])) continue;
    const G = JSON.parse(JSON.stringify(F));
    G.id = uid(); G.a[0] = map.get(F.a[0]); G.b[0] = map.get(F.b[0]);
    for (const n of G.path || []) { n.x += dx; n.y += dy; }
    project.fibres.push(G);
  }
  bxPasteRecords(project, clip.boxes, map);
  if (!at && made.length) copyStandsClear(made);
  setSelection(made);
  changed(true);
  return true;
}
export function duplicateSel() { const list = selection(), left = linksLeft(list); if (list.length) pasteClip(clipOf(list)); if (left) toast(left); }
/* the Edit menu's commands: what their keys do, to the selection on this tab */
export function editCommand(k) {
  if (LOCKED) return;
  const list = selection();
  if (k === 'copy' || k === 'cut') {
    if (!list.length) return;
    clipMem = clipOf(list);
    try { navigator.clipboard.writeText(JSON.stringify(clipMem)).catch(() => {}); } catch (err) { /* kept here */ }
    if (k === 'cut') removeEls(list); else toast('Copied ' + list.length + ' element' + (list.length === 1 ? '' : 's'));
  } else if (k === 'paste') { if (clipMem) pasteClip(clipMem); }
  else if (k === 'dup') duplicateSel();
  else if (k === 'del') removeEls(list);
  else if (k === 'all') setSelection(project.elements.filter(x => onTab(x) && (!partsLocked() || x.type === 'draw')));
  else if (k === 'rot') { if (list.every(x => x.locked)) toast(lockedSays(list)); else rotateEls(list, 90); }
  else if (k === 'group') groupEls(list);
  else if (k === 'ungroup') ungroupEls(list);
}
// which of them can be done now: none on a locked page, paste with something copied, the rest with a selection
export function editCan(k) {
  if (LOCKED) return false;
  const list = selection();
  return k === 'paste' ? !!clipMem : k === 'all' ? true : k === 'group' ? list.length > 1 : k === 'ungroup' ? list.some(wholeId) : list.length > 0;
}
export const typingIn = t => t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA');
/* Browsers that do not raise copy/cut/paste with nothing selected (Safari) still get them:
   the keys set a flag, and if the event has not come in a moment the copy here is used. One
   key press pastes once: whichever of the two comes first does it, and the other is ignored
   (a paste event can come after the fallback has run); a key held down does not repeat it. */
let clipKey = null, pressV = null;               // pressV: the Ctrl+V press being answered, { t, done }
const pasteOnce = fn => {
  const P = pressV;
  if (P && performance.now() - P.t < 1500) { if (P.done) return; P.done = true; }
  fn();
};

/* ---------- The right-click menu ---------- */
export function hideCtxMenu() { const m = document.getElementById('ctxMenu'); if (m) m.hidden = true; panelWaits(false); }
export function showCtxMenu(x, y, items) {
  const m = document.getElementById('ctxMenu');
  m.replaceChildren(...items.map(it => it === '-' ? h('div', { class: 'sep' }) :
    h('button', { type: 'button', role: 'menuitem', disabled: it.off && !it.why ? '' : null, class: it.off && it.why ? 'rt-off rt-proneed' : null, 'aria-disabled': it.off && it.why ? 'true' : null, title: it.off && it.why ? it.why : null,
      // (shut and that painted before the work of it: a copy of a large body took most of a second)
      onclick: () => { hideCtxMenu(); if (it.off) { if (it.why) { if (!/^Sign in/.test(it.why)) toast(it.why, true); hooks.proFix(it.label.toLowerCase()); } } else answerFirst(it.fn); } }, it.label, it.key && !(it.off && it.why) ? h('span', { class: 'k' }, it.key) : null)));
  m.hidden = false;
  // placed, then moved by however far off it landed: whatever box it is fixed to
  m.style.left = '0px'; m.style.top = '0px';
  const r = m.getBoundingClientRect();
  m.style.left = (Math.max(4, Math.min(x, window.innerWidth - r.width - 8)) - r.left) + 'px';
  m.style.top = (Math.max(4, Math.min(y, window.innerHeight - r.height - 8)) - r.top) + 'px';
}
/* the bench's right-click menu, for a part (or nothing) at a point: the 2D bench's and the 3D view's */
export function benchMenu(X, Y, hit, at, in3d) {
  const paste = { label: 'Paste here', key: 'Ctrl+V', off: !clipMem, fn: () => pasteClip(clipMem, at) };
  if (!hit) {
    showCtxMenu(X, Y, [paste, ...hooks.boxMenu(null, at), '-',
      { label: 'Select all on this tab', key: 'Ctrl+A', fn: () => setSelection(project.elements.filter(onTab)) },
      { label: 'Zoom to fit', key: 'F', fn: in3d ? () => V3D.fit(null, true) : fitView }, ...(in3d ? [] : [{ label: measureMode ? 'Stop measuring' : 'Measure', key: 'M', fn: () => setMeasure(!measureMode) },
        // a figure's notes, without going to the Draw palette (drawings are 2D only)
        '-', { label: 'Add a note here', fn: () => noteAt(snapVal(at[0]), snapVal(at[1])) }, { label: 'Add an arrow here', fn: () => arrowAt(snapVal(at[0]), snapVal(at[1])) }])]);
    return;
  }
  if (!(hit.id === selectedId || extraSel.has(hit.id))) heldPicking(() => setSelection(groupOf(hit).sort((a, b) => (b === hit) - (a === hit))));
  const list = selection(), n = list.length, locked = list.every(x => x.locked), one = n === 1 ? list[0] : null;
  const grouped = oneGroup(list);
  showCtxMenu(X, Y, [
    { label: n > 1 ? 'Duplicate ' + n + ' elements' : 'Duplicate', key: 'Ctrl+D', fn: duplicateSel },
    { label: 'Copy', key: 'Ctrl+C', fn: () => { clipMem = clipOf(list); try { navigator.clipboard.writeText(JSON.stringify(clipMem)); } catch (err) { /* kept here */ } toast('Copied'); } },
    { label: 'Cut', key: 'Ctrl+X', fn: () => { clipMem = clipOf(list); try { navigator.clipboard.writeText(JSON.stringify(clipMem)); } catch (err) { /* kept here */ } removeEls(list); } },
    paste,
    { label: 'Delete', key: 'Del', fn: () => removeEls(list) }, '-',
    { label: 'Rotate 90\u00b0 anticlockwise', key: 'R', fn: () => rotateEls(list, 90) },
    { label: 'Rotate 90\u00b0 clockwise', key: 'Shift+R', fn: () => rotateEls(list, -90) },
    { label: 'Turn round (180\u00b0)', fn: () => rotateEls(list, 180) },
    ...(list.some(x => x.type === 'draw') ? [{ label: 'Flip horizontal', key: 'H', fn: () => flipEls(list, 'h') }, { label: 'Flip vertical', key: 'V', fn: () => flipEls(list, 'v') },
      { label: 'Raise to top', key: 'Home', fn: () => restack(list, 'top') }, { label: 'Lower to bottom', key: 'End', fn: () => restack(list, 'bottom') }] : []), '-',
    ...(n > 1 && !grouped ? [{ label: 'Group', key: 'Ctrl+G', fn: () => groupEls(list) }] : []),
    ...(n > 1 && !asmOfSelection(list) && asmCheck(list).ok ? [{ label: 'Make an assembly', fn: () => makeAssembly(list) }] : []),
    ...(n === 1 && asmOf(list[0]) && !asmOfSelection(list) ? [{ label: 'Open the assembly design\u2026', fn: () => openDesign(asmOf(list[0])) }] : []),
    ...(n === 1 && !list[0].group && asmKind(list[0]) && asmKind(list[0]) !== 'stop' && asmCheck(list).ok ? [{ label: 'Design as an assembly\u2026', fn: () => designOne(list[0]) }] : []),
    ...(asmOfSelection(list) ? [{ label: 'Split the assembly into parts', fn: () => splitAssembly(asmOfSelection(list)) }] : []),
    ...(list.some(wholeId) ? [{ label: 'Ungroup', key: 'Ctrl+Shift+G', fn: () => ungroupEls(list) }] : []),
    ...(one && one.type !== 'draw' && !in3d ? [{ label: 'Edit name', fn: () => editText(one, 'name') }, { label: 'Move its name', fn: () => { holdName(one); toast('Drag the name to where it should go'); } }] : []),
    ...(list.some(x => x.type !== 'draw') ? [{ label: 'Colours\u2026', fn: () => showSection('Colours') }] : []),
    ...(one && one.type === 'draw' && one.shape === 'text' ? [{ label: 'Edit text', fn: () => editText(one, 'text') }] : []),
    ...(one && one.label ? [{ label: 'Put the name back', fn: () => { checkpoint(); delete one.label; changed(true); } }] : []),
    { label: locked ? 'Unlock' : 'Lock in place', fn: () => setLocked(list, !locked) },
    // out of the bench and the light until unsuppressed: the parts list keeps it, struck through
    { label: n > 1 ? 'Suppress ' + n + ' parts' : 'Suppress', fn: () => suppressEls(list, true) }, '-',
    ...project.benches.filter(b => !list.every(x => x.bench === b.id)).map(b => ({ label: 'Move to ' + b.name, fn: () => moveToTab(list, b.id) })),
    { label: 'Zoom to selection', key: 'Z', fn: zoomToSelection }, ...hooks.boxMenu(list)]);
}

/* ---------- View navigation and the minimap ---------- */
// Screen pixels, right and up. Navigation alone need not start a project or cloud save.
export function panView(dx, dy) {
  if (V3D.active()) return V3D.panBy(dx, dy);
  const v = V();
  v.cx += dx / v.scale; v.cy += dy / v.scale;
  requestRender();
}

/* the wheel turned by dy: the bench zoomed about the point px, py of the page's view, which stays where it is */
export function wheelZoom(dy, px, py) {
  const v = V(), bx = wx(px), by = wy(py), s = Math.min(ZOOM_MAX, Math.max(0.05, v.scale * Math.exp(-dy * 0.0015)));
  v.scale = s; v.cx = bx - (px - W / 2) / s; v.cy = by + (py - H / 2) / s;
  scheduleSave(); requestRender();
}
function zoomTo(els) {
  if (!els.length) return;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const e of els) { const r = halfSize(e); x0 = Math.min(x0, e.x - r); x1 = Math.max(x1, e.x + r); y0 = Math.min(y0, e.y - r); y1 = Math.max(y1, e.y + r); }
  const pad = 1.5, sc = Math.min(W / ((x1 - x0) * pad || 1), H / ((y1 - y0) * pad || 1));
  Object.assign(V(), { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, scale: Math.min(200, Math.max(0.05, sc)) });
  scheduleSave(); requestRender();
}
/* (the 3D view's own camera while that is the view: the 2D one, out of sight, stays as it is) */
export function zoomToSelection() { if (V3D.active()) { V3D.zoomSel(); return; } const list = selection(); if (list.length) zoomTo(list); else fitView(); }
/* The minimap: everything on this tab small, with the view as a rectangle; shown only when
   some of it is off screen. Click or drag on it to move the view there. */
let miniMap = null;
/* The map gives way to what is under it: a part, or a drag on the bench that comes to its corner. It fades out once that
   has been so for a moment, and in again some while after it is over, so nothing passing makes it flicker; while a sweep
   plays it is left as it is. A Map button stands in its corner meanwhile and brings it out over the part, until the bench
   is pressed on again. Not while it is itself in use (the pointer on it) */
const MAP_GOES = 150, MAP_BACK = 600;                    // ms
const mapWay = { away: false, timer: 0, want: false, asked: false, over: false, on: false, pt: null, key: '', at: null };
function mapShown() {
  const mc = document.getElementById('minimap'), b = document.getElementById('btnMap');
  mc.classList.toggle('rt-away', mapWay.away);
  setProp(b, 'hidden', !mapWay.away || mc.hidden);
}
/* its place on the bench, read again only when the bench has changed its size */
function mapPlace(mc) {
  const key = W + 'x' + H;
  if (mapWay.key !== key) { mapWay.key = key; mapWay.at = [mc.offsetLeft, mc.offsetTop, mc.offsetLeft + mc.offsetWidth, mc.offsetTop + mc.offsetHeight]; }
  return mapWay.at;
}
function mapGivesWay() {
  const mc = document.getElementById('minimap'), M = mapWay;
  if (mc.hidden) { clearTimeout(M.timer); Object.assign(M, { away: false, timer: 0, asked: false, over: false, key: '' }); mapShown(); return; }
  const [l, t, r, b] = mapPlace(mc), P = M.pt;
  if (r <= l || playing.size) return;                      // (not drawn: 3D, a phone)
  const under = !!P && P[0] > l && P[0] < r && P[1] > t && P[1] < b
    || project.elements.some(e => { if (!onTab(e) || e.type === 'draw' && e.id !== selectedId) return false; const B = worldBox(e); return sx(B.x1) > l && sx(B.x0) < r && sy(B.y0) > t && sy(B.y1) < b; });
  if (!under) M.asked = false;
  const want = under && !M.asked && !M.on && !M.over;
  if (want === M.away) { clearTimeout(M.timer); M.timer = 0; return; }
  if (M.timer && M.want === want) return;
  clearTimeout(M.timer); M.want = want;
  M.timer = setTimeout(() => { M.timer = 0; M.away = want; mapShown(); }, want ? MAP_GOES : MAP_BACK);
}
export function drawMinimap() {
  const mc = document.getElementById('minimap');
  if (!mc) return;
  const els = project.elements.filter(onTab);
  const vx0 = wx(0), vx1 = wx(W), vy0 = wy(H), vy1 = wy(0);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const e of els) { const r = halfSize(e); x0 = Math.min(x0, e.x - r); x1 = Math.max(x1, e.x + r); y0 = Math.min(y0, e.y - r); y1 = Math.max(y1, e.y + r); }
  // (kept while a sweep plays: a part swept over the view's edge would have it come and go, and what stands above it jump)
  const kept = !mc.hidden && playing.size > 0;
  if (!els.length || (x0 >= vx0 && x1 <= vx1 && y0 >= vy0 && y1 <= vy1) && !kept) { setProp(mc, 'hidden', true); miniMap = null; mapGivesWay(); return; }
  setProp(mc, 'hidden', false);
  mapGivesWay();
  x0 = Math.min(x0, vx0); x1 = Math.max(x1, vx1); y0 = Math.min(y0, vy0); y1 = Math.max(y1, vy1);
  const mw = 180, mh = 120, d = window.devicePixelRatio || 1;
  if (mc.width !== mw * d) { mc.width = mw * d; mc.height = mh * d; }
  const pad = 6, k = Math.min((mw - 2 * pad) / (x1 - x0 || 1), (mh - 2 * pad) / (y1 - y0 || 1));
  const ox = pad + ((mw - 2 * pad) - (x1 - x0) * k) / 2, oy = pad + ((mh - 2 * pad) - (y1 - y0) * k) / 2;
  const MX = x => ox + (x - x0) * k, MY = y => mh - (oy + (y - y0) * k);
  miniMap = { MX, MY, k, x0, y0, ox, oy, mh };
  const g = mc.getContext('2d');
  g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, mw, mh);
  // beams, faint; then the elements as short strokes along their faces
  const dark = themeDark();               // drawn in the theme: light strokes over the dark, dark over paper
  g.lineWidth = 1; g.globalAlpha = dark ? 0.45 : 0.55;
  const byColour = new Map();              // each colour's beams, stroked at once in it, as on the bench
  const lit = shownLight().beams || [], otherHalf = otherHalves(lit);
  for (const b of lit) {
    if (b.bench !== project.tab || b.fan || otherHalf(b)) continue;
    if (!byColour.has(b.colour)) byColour.set(b.colour, []);
    byColour.get(b.colour).push(b);
  }
  for (const [colour, list] of byColour) { g.strokeStyle = colour; g.beginPath(); for (const b of list) {
    const L = Math.min(b.len, 4 * (x1 - x0 + y1 - y0));
    g.moveTo(MX(b.x0), MY(b.y0)); g.lineTo(MX(b.x0 + b.dx * L), MY(b.y0 + b.dy * L));
  } g.stroke(); }
  // and the rays, where the light is rays: at this size some of them, evenly through each source's, look like all of
  // them. Each one drawn is drawn whole, every piece of it from the source on (a lens, a splitter starts a new piece:
  // every so many pieces kept one place in the ray and left out the rest), and a source with few keeps them all
  const rays = (lastTrace.rays || []).filter(r => r.bench === project.tab && r.pts.length >= 4), bySrc = new Map();
  for (const r of rays) { let m = bySrc.get(r.src); if (!m) bySrc.set(r.src, m = new Map()); if (!m.has(r.rid)) m.set(r.rid, m.size); }
  const thin = Math.ceil(rays.length / 200), every = new Map([...bySrc].map(([s, m]) => [s, clamp(thin, 1, Math.max(1, Math.floor(m.size / 24)))]));
  for (const r of rays) {
    const m = bySrc.get(r.src), n = every.get(r.src); if (m.get(r.rid) % n !== (m.size >> 1) % n) continue;      // (its middle one among them)
    const p = r.pts; g.strokeStyle = r.colour; g.beginPath(); g.moveTo(MX(p[0]), MY(p[1]));
    for (let j = 2; j + 1 < p.length; j += 2) g.lineTo(MX(p[j]), MY(p[j + 1]));
    g.stroke();
  }
  g.globalAlpha = 1;
  for (const e of els) {
    const r = Math.max(halfSize(e), 1.5 / k), a = e.angle * deg, sel = e.id === selectedId || extraSel.has(e.id);
    g.strokeStyle = sel ? (dark ? '#ffffff' : '#1b2328') : e.type === 'source' ? (e.colour || '#ff6040') : dark ? 'rgba(210,225,232,0.85)' : 'rgba(70,80,88,0.8)'; g.lineWidth = sel ? 2 : 1.5;
    g.beginPath(); g.moveTo(MX(e.x - Math.sin(a) * r), MY(e.y + Math.cos(a) * r)); g.lineTo(MX(e.x + Math.sin(a) * r), MY(e.y - Math.cos(a) * r)); g.stroke();
  }
  g.strokeStyle = dark ? 'rgba(127,220,255,0.95)' : 'rgba(0,120,147,0.9)'; g.lineWidth = 1.2;
  g.strokeRect(MX(vx0), MY(vy1), (vx1 - vx0) * k, (vy1 - vy0) * k);
}

/* ---------- Measuring ----------
   A ruler (drag from one point to another: its length and bearing) and an angle (click
   its vertex, then a point on each arm). Ends snap to elements' middles, fibre ports and
   the beams; Shift turns snapping off. A ruler with both ends on one beam's path also gives
   the optical path between them. Measurements stay on their tab until cleared. */
export let measureMode = false, measureTool = 'ruler', measureDraft = null;
export let measureLabels = [];                           // where the figures were last drawn: { x, y, w, h, text }, in pixels
export function setMeasureDraft(v) { return (measureDraft = v); }
const addMeasure = m => { checkpoint(); (project.measures = project.measures || []).push(m); scheduleSave(); };
export function setMeasure(on) {
  measureMode = on; measureDraft = null;
  document.getElementById('btnMeasure').setAttribute('aria-pressed', on ? 'true' : 'false');
  document.getElementById('measureBar').hidden = !on;
  canvas.classList.toggle('rotate', on);
  requestRender();
}
export function measureSnap(px, py, free) {
  const P = { x: wx(px), y: wy(py) };
  if (free) return P;
  let best = null, bd = 9;
  const tryPt = (x, y, what) => { const d = Math.hypot(sx(x) - px, sy(y) - py); if (d < bd) { bd = d; best = { x, y, what }; } };
  for (const e of project.elements) {
    if (!onTab(e)) continue;
    tryPt(e.x, e.y, e.name);
    for (let i = 0; i < portsOf(e).length; i++) { const Q = portWorld(e, i); tryPt(Q.x, Q.y, e.name + ' port'); }
  }
  if (best) return best;
  // the nearest beam, and where along it
  let bb = null; bd = 8;
  const otherHalf = otherHalves();
  (lastTrace.beams || []).forEach((b, i) => {
    if (b.bench !== project.tab || b.fan || otherHalf(b)) return;
    const t = clamp((P.x - b.x0) * b.dx + (P.y - b.y0) * b.dy, 0, b.len), x = b.x0 + b.dx * t, y = b.y0 + b.dy * t, d = Math.hypot(sx(x) - px, sy(y) - py);
    if (d < bd) { bd = d; bb = { x, y, beam: i, t, dx: b.dx, dy: b.dy, what: 'beam' }; }
  });
  return bb || P;
}
export function measureDown(px, py, e) {
  const P = measureSnap(px, py, e.shiftKey);
  if (measureTool === 'ruler') { measureDraft = { type: 'ruler', bench: project.tab, pts: [P, P] }; setDrag({ mode: 'measure' }); }
  else {
    const first = !measureDraft;
    if (first) measureDraft = { type: 'angle', bench: project.tab, pts: [P, P] };
    else if (measureDraft.pts.length === 2) measureDraft.pts.push(P);
    else { measureDraft.pts[2] = P; addMeasure(measureDraft); measureDraft = null; }
    setDrag({ mode: 'measure', corner: first });
  }
  requestRender();
}
export function measureMove(px, py, e) {
  if (!measureDraft) return;
  const P = measureSnap(px, py, e.shiftKey);
  measureDraft.pts[measureDraft.pts.length - 1] = P;
  // (the angle's corner pressed and dragged from, not clicked: a length, as the ruler gives)
  if (drag && drag.corner) { const a = measureDraft.pts[0]; measureDraft.type = Math.hypot(sx(a.x) - sx(P.x), sy(a.y) - sy(P.y)) > 6 ? 'ruler' : 'angle'; }
  requestRender();
}
export function measureUp() {
  const d = drag; setDrag(null);
  if (d && measureDraft && measureDraft.type === 'ruler') {
    const [a, b] = measureDraft.pts;
    if (Math.hypot(sx(a.x) - sx(b.x), sy(a.y) - sy(b.y)) > 3) addMeasure(measureDraft);
    measureDraft = null;
  }
  requestRender();
}
/* the optical path between two points on beams, if one is downstream of the other */
/* a point taken on a beam, found again in the latest trace: every beam through it going its
   way (overlapping beams, like the two arms of a Michelson on its way out, give several) */
function beamsThrough(p) {
  if (p.dx === undefined) return [];
  const B = lastTrace.beams || [], tol = Math.max(1e-6, 0.5 / V().scale), out = [], otherHalf = otherHalves();
  B.forEach((b, i) => {
    if (b.bench !== project.tab || b.fan || otherHalf(b) || Math.abs(b.dx - p.dx) > 1e-6 || Math.abs(b.dy - p.dy) > 1e-6) return;
    const t = (p.x - b.x0) * b.dx + (p.y - b.y0) * b.dy;
    if (Math.abs((p.x - b.x0) * b.dy - (p.y - b.y0) * b.dx) < tol && t > -tol && t < b.len + tol) out.push({ beam: i, t });
  });
  return out;
}
/* the optical paths from one point to the other, along the light: each different one once */
export function measureOpl(a0, b0) {
  const A = beamsThrough(a0), Bs = beamsThrough(b0);
  if (!A.length || !Bs.length) return [];
  const B = lastTrace.beams, at = p => (B[p.beam].opl || 0) + B[p.beam].n * p.t;
  const up = (i, j) => { for (let k = j; k >= 0; k = B[k].parent) if (k === i) return true; return false; };
  const vals = [];
  for (const a of A) for (const b of Bs) {
    let v = null;
    if (a.beam === b.beam) v = Math.abs(at(b) - at(a));
    else if (up(a.beam, b.beam)) v = at(b) - at(a);
    else if (up(b.beam, a.beam)) v = at(a) - at(b);
    if (v !== null && !vals.some(w => Math.abs(w - v) < 1e-6)) vals.push(v);
  }
  return vals.sort((x, y) => x - y);
}
export function drawMeasures() {
  const list = (project.measures || []).filter(m => m.bench === project.tab);
  if (measureDraft && measureDraft.bench === project.tab) list.push(measureDraft);
  if (!list.length) return;
  ctx.save();
  /* on a figure (white paper): the figure's font at its size, on a white card, in a dark amber that reads on white, or
     black when the parts are black and white; that amber on a light bench too */
  const paper = figure && figure.tidy, k = paper && figure.labelPx ? figure.labelPx / 11 : 1, INK = paper ? (partsBw() ? '#000000' : '#8a5a00') : lightLayer ? '#8a5a00' : '#ffe28a';
  ctx.font = (11 * k).toFixed(3) + 'px ' + (paper ? figure.font : getCss('--jek-mono')); ctx.lineWidth = 1.4 * k;
  // an angle's figure stands inside its arc, or where that would lie on another figure, about its corner where it does
  // not; the rulers' are put first, so it is the angles' that give way
  const put = measureLabels = [], sizeOf = lines => [Math.max(...lines.map(t => ctx.measureText(t).width)) + 10 * k, (14 * lines.length + 6) * k];
  const clear = (x, y, w, hh) => put.every(q => x >= q.x + q.w + 2 || q.x >= x + w + 2 || y >= q.y + q.h + 2 || q.y >= y + hh + 2);
  const label = (x, y, lines) => {
    const [w, hh] = sizeOf(lines);
    put.push({ x, y, w, h: hh, text: lines[0] });
    ctx.fillStyle = paper ? 'rgba(255,255,255,0.9)' : lightLayer ? 'rgba(255,253,248,0.9)' : 'rgba(12,16,18,0.82)'; ctx.fillRect(x, y, w, hh);   // a light card, with dark words, on a light bench
    ctx.fillStyle = INK; ctx.textAlign = 'left';
    lines.forEach((t, i) => ctx.fillText(t, x + 5 * k, y + (14 + 14 * i) * k));
  };
  const dot = p => { ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 3, 0, 2 * Math.PI); ctx.fill(); };
  for (const m of list.filter(q => q.type === 'ruler').concat(list.filter(q => q.type !== 'ruler'))) {
    ctx.strokeStyle = INK; ctx.fillStyle = INK;
    const [a, b, c2] = m.pts;
    ctx.beginPath(); ctx.moveTo(sx(a.x), sy(a.y)); ctx.lineTo(sx(b.x), sy(b.y)); if (c2) { ctx.moveTo(sx(a.x), sy(a.y)); ctx.lineTo(sx(c2.x), sy(c2.y)); } ctx.stroke();
    m.pts.forEach(dot);
    if (m.type === 'ruler') {
      const L = Math.hypot(b.x - a.x, b.y - a.y), brg = Math.atan2(b.y - a.y, b.x - a.x) / deg, opl = measureOpl(a, b);
      const lines = [fmtLen(L) + ', at ' + brg.toFixed(2) + '\u00b0', 'across ' + fmtLen(Math.abs(b.x - a.x)) + ', up ' + fmtLen(Math.abs(b.y - a.y))];
      if (opl.length === 1) lines.push('optical path ' + fmtLen(opl[0]));
      else if (opl.length) lines.push('optical paths ' + opl.slice(0, 3).map(fmtLen).join(', ') + (opl.length > 3 ? '\u2026' : ''), '(beams overlap here: one per route)');
      label((sx(a.x) + sx(b.x)) / 2 + 8, (sy(a.y) + sy(b.y)) / 2 + 6, lines);
    } else if (c2) {
      const a1 = Math.atan2(b.y - a.y, b.x - a.x), a2 = Math.atan2(c2.y - a.y, c2.x - a.x);
      let dA = Math.abs(a2 - a1) / deg; if (dA > 180) dA = 360 - dA;
      const r = 22, turn = (a2 - a1 + 2 * Math.PI) % (2 * Math.PI), mid = turn < Math.PI ? a1 + turn / 2 : a1 - (2 * Math.PI - turn) / 2;
      ctx.beginPath(); ctx.arc(sx(a.x), sy(a.y), r, -a1, -a2, turn < Math.PI); ctx.stroke();
      const lines = [dA.toFixed(2) + '\u00b0'], [w, hh] = sizeOf(lines);
      const spots = [0, 1, 0.5, -0.5].map(q => { const t = mid + q * Math.PI, c = Math.cos(t), s = Math.sin(t), d = r + 5 + Math.abs(c) * w / 2 + Math.abs(s) * hh / 2; return [sx(a.x) + d * c - w / 2, sy(a.y) - d * s - hh / 2]; });
      label(...(spots.find(p => clear(p[0], p[1], w, hh)) || spots[0]), lines);
    }
  }
  ctx.restore();
}

export function removeEl(el) {
  checkpoint();
  stopSweepsFor(el);
  dropParts(new Set([el.id]));
  selectOne(null);
  changed(true);
}

/* the stage less what lies over it, px: the parts rail above (or an exercise's card, which comes further down), the bench
   tabs and the scale bar below */
function stageClear() {
  const rail = document.getElementById('rail'), mL = 8, mR = 8, card = document.getElementById('exBar'), mT = Math.max(40, rail && !rail.hidden ? rail.offsetTop + rail.offsetHeight + 8 : 0, card ? card.offsetTop + card.offsetHeight + 8 : 0), mB = 36;
  return { mL, mR, mT, mB, vw: Math.max(80, W - mL - mR), vh: Math.max(80, H - mT - mB) };
}
/* a part just added that is far bigger than the view (an instrument at a lens's zoom): zoomed out to take it. The first
   part on its tab is given room for the next beside it; with others there, the view moves no more than takes the part in.
   One dropped at a point of the page (at) stays under the pointer, the bench made smaller about it, but for what brings
   its edges in */
export function viewTakes(el, at) {
  if (V3D.active()) return;
  const first = !project.elements.some(e => e !== el && onTab(e)), most = first && !at ? 0.7 : 1, whole = stageClear();
  // (its panel has opened beside the bench: one added with others there is fitted to the room that leaves. One dropped
  // stays under the pointer, and the first is judged by the whole bench)
  if (!at && !first && stage.clientWidth !== Math.round(W)) resize();
  const B = worldBox(el), { mL, mR, mT, mB, vw, vh } = first ? whole : stageClear(), s0 = V().scale;
  for (let i = 0; i < portsOf(el).length; i++) { const Q = portWorld(el, i); B.x0 = Math.min(B.x0, Q.x); B.x1 = Math.max(B.x1, Q.x); B.y0 = Math.min(B.y0, Q.y); B.y1 = Math.max(B.y1, Q.y); }
  const w = B.x1 - B.x0, hh = B.y1 - B.y0;
  if (!(w * s0 > most * vw || hh * s0 > most * vh)) return;
  const s = Math.max(0.05, Math.min(vw / w, vh / hh) * (!first ? 0.95 : at ? 0.6 : 0.35));
  if (first && !at) Object.assign(V(), { cx: (B.x0 + B.x1) / 2 - (mL - mR) / (2 * s), cy: (B.y0 + B.y1) / 2 + (mT - mB) / (2 * s), scale: s });
  else {
    // (the point in the middle of the view stays there, but for what brings the part's edges in)
    const fit = (c, lo, hi) => Math.min(Math.max(c, lo), Math.max(lo, hi));
    if (at) { const r = canvas.getBoundingClientRect(); Object.assign(V(), { cx: el.x - (at[0] - r.left - W / 2) / s, cy: el.y + (at[1] - r.top - H / 2) / s }); }
    Object.assign(V(), { cx: fit(V().cx, B.x1 - (W / 2 - mR) / s, B.x0 + (W / 2 - mL) / s), cy: fit(V().cy, B.y1 - (H / 2 - mT) / s, B.y0 + (H / 2 - mB) / s), scale: s });
  }
  scheduleSave(); requestRender();
}
export function fitView(quiet) {                // quiet === true: framed for a moment (a figure drawn), not kept
  const els = project.elements.filter(onTab);
  if (!els.length) { Object.assign(V(), { cx: 0, cy: 0, scale: 4 }); requestRender(); return; }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const e of els) {
    const B = worldBox(e);
    x0 = Math.min(x0, B.x0); x1 = Math.max(x1, B.x1);
    y0 = Math.min(y0, B.y0); y1 = Math.max(y1, B.y1);
    // the ports too, and the shaped fibres from them: a fibre tip's tail, a route drawn wide
    for (let i = 0; i < portsOf(e).length; i++) { const Q = portWorld(e, i); x0 = Math.min(x0, Q.x); x1 = Math.max(x1, Q.x); y0 = Math.min(y0, Q.y); y1 = Math.max(y1, Q.y); }
    // a horn reaches back to its waveguide
    if (e.mmw && !e.mmw.part && (e.type === 'source' || e.type === 'detector')) {
      const b = hornShape(e).back, a = e.angle * deg, X = e.x + b * Math.cos(a), Y = e.y + b * Math.sin(a);
      x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
    }
  }
  const ids = new Set(els.map(e => e.id));
  for (const F of project.fibres || []) {
    if (!ids.has(F.a[0]) || !ids.has(F.b[0])) continue;
    for (const n of F.path || []) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); }
  }
  const { mL, mR, mT, mB, vw, vh } = stageClear(), pad = 1.2;
  const s = Math.min(200, Math.max(0.05, Math.min(vw / ((x1 - x0) * pad || 1), vh / ((y1 - y0) * pad || 1))));
  Object.assign(V(), { cx: (x0 + x1) / 2 - (mL - mR) / (2 * s), cy: (y0 + y1) / 2 + (mT - mB) / (2 * s), scale: s });
  if (quiet !== true) scheduleSave();
  requestRender();
}

export function updateUndoButtons() {
  // (the Optics designer's own two, on its bar)
  for (const [l, L, no] of [['Undo', history, 'Nothing to undo'], ['Redo', future, 'Nothing to redo']]) {
    const b = document.querySelector('#lensWs .rt-ophead button[aria-label="' + l + '"]') || document.querySelector('#lensWs button[aria-label="' + l + '"]');
    if (b) { b.disabled = !L.length; b.title = L.length ? l + (l === 'Undo' ? ' (Ctrl+Z)' : ' (Ctrl+Y)') : no; }
  }
  document.getElementById('btnUndo').disabled = !history.length;
  document.getElementById('btnRedo').disabled = !future.length;
}

let toastTimer = null;
/* an Undo or a Redo that has nothing to say takes down what the one before it said */
export function stepSaid() { const t = document.getElementById('toast'); if (/^(Undone|Redone)\b/.test(t.textContent)) t.classList.remove('show'); }
/* (action: { label, fn }, a button in the note, which then stays longer: an offer to take up) */
export function toast(msg, bad, action) {
  const ws = document.getElementById('lensWs');
  const t = document.getElementById(ws && !ws.hidden ? 'lensToast' : 'toast');
  t.textContent = msg;
  if (action) t.append(' ', h('button', { type: 'button', class: 'rt-link rt-toastact', onclick: () => { t.classList.remove('show', 'act'); action.fn(); } }, action.label));
  if (action && action.stays) t.append(' ', h('button', { type: 'button', class: 'rt-link rt-toastact', 'aria-label': 'Put this away', title: 'Put this away', onclick: () => t.classList.remove('show', 'act') }, '\u00d7'));
  t.classList.toggle('bad', !!bad);
  t.classList.toggle('act', !!action);
  t.classList.add('show');
  clearTimeout(toastTimer);
  if (!action || !action.stays) toastTimer = setTimeout(() => t.classList.remove('show', 'act'), action ? 12000 : bad ? 5000 : 2500);
}

/* Save / open .jekray */
export function downloadFile(filename, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function safeFileName(name) {
  return (name || 'bench').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 80).trim() || 'bench';
}
/* Save's dot: an edit since the bench was opened or saved (a cloud bench is saved as it goes). Kept with the autosave, so
   that it is there after a reload: written with the edit, and again as it goes */
export let unsaved = false;
export function markUnsaved(on) {
  const was = unsaved;
  unsaved = !!on;
  const d = document.getElementById('saveDot');
  if (d) d.hidden = !on;
  if (was && !on && !saveTimer && !benchIsOpening()) autosaveNow();
}
export function saveFile() {
  if (!accountGate('save the bench as a file')) return;
  // each program's own file: JEKray's .jekray, the Optics designer's .optic, JEKrf's .jekrf, its RF designer's .rfd
  const ext = { ray: 'jekray', optic: 'optic', rf: 'jekrf', rfd: 'rfd' }[PAGE_MODE];
  const name = safeFileName(project.name) + '.' + ext;
  downloadFile(name, new Blob([JSON.stringify(benchToSave(), null, 2)], { type: 'application/x-' + PAGE_FORMAT }));
  toast(downloaded(name, !!cloud && cloud.dirty && !savesToCloud()));
  if (!savesToCloud() && !(cloud && cloud.dirty)) markUnsaved(false);             // (with JEKrayPro the dot is the cloud's)
  goal('save');
  setTimeout(saveNudge, 1200);
}

/* The bench as it stands, as a picture */

/* the page's wiring for this module: done once, from boot.js, after every module is loaded */
export function wireActions() {
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || typingIn(e.target) || (window.getSelection && String(window.getSelection()))) return;
    const k = e.key.toLowerCase();
    if (k !== 'c' && k !== 'x' && k !== 'v') return;
    if (k !== 'v' && !selection().length) return;
    if (e.repeat) { if (k === 'v') e.preventDefault(); return; }
    if (k === 'v') pressV = { t: performance.now(), done: false };
    clipKey = k;
    setTimeout(() => {
      if (clipKey !== k) return;
      clipKey = null;
      if (k === 'v') { if (clipMem) pasteOnce(() => pasteClip(clipMem)); return; }
      const list = selection(); if (!list.length) return;
      clipMem = clipOf(list);
      try { navigator.clipboard.writeText(JSON.stringify(clipMem)).catch(() => {}); } catch (err) { /* kept here */ }
      if (k === 'x') removeEls(list); else toast('Copied ' + list.length + ' element' + (list.length === 1 ? '' : 's'));
    }, 0);
  });

  document.addEventListener('copy', e => {
    clipKey = null;
    if (typingIn(e.target) || (window.getSelection && String(window.getSelection()))) return;
    const list = selection(); if (!list.length) return;
    clipMem = clipOf(list); e.clipboardData.setData('text/plain', JSON.stringify(clipMem)); e.preventDefault();
    toast('Copied ' + list.length + ' element' + (list.length === 1 ? '' : 's'));
  });

  document.addEventListener('cut', e => {
    clipKey = null;
    if (typingIn(e.target) || (window.getSelection && String(window.getSelection()))) return;
    const list = selection(); if (!list.length) return;
    clipMem = clipOf(list); e.clipboardData.setData('text/plain', JSON.stringify(clipMem)); e.preventDefault();
    removeEls(list);
  });

  document.addEventListener('paste', e => {
    if (typingIn(e.target) || LOCKED) return;
    clipKey = null;
    let clip = null;
    try { clip = JSON.parse(e.clipboardData.getData('text/plain')); } catch (err) { clip = null; }
    if (clip && clip.format === 'jekray-clip') { e.preventDefault(); clipMem = clip; pasteOnce(() => pasteClip(clip)); return; }
    // a whole project, as an assistant writes it: fences and all
    const text = e.clipboardData.getData('text/plain');
    if (!clip && /"elements"\s*:/.test(text)) { try { clip = parseProjectText(text); } catch (err) { toast('That looks like a bench but ' + err.message.replace(/^The/, 'the'), true); e.preventDefault(); return; } }
    if (clip && Array.isArray(clip.elements) && clip.format !== 'jekray-clip') {
      e.preventDefault();
      try { openProjectData(clip, 'the pasted bench'); } catch (err) { toast(err.message, true); }
    } else if (clipMem && !text) pasteOnce(() => pasteClip(clipMem));
  });

  canvas.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (LOCKED) return;
    // (0: none yet, or a page just opened would ignore its first right-click)
    if (penEnded && performance.now() - penEnded < 800) return;          // that right-click ended a pen path
    if (RIGHT.panned && performance.now() - RIGHT.panned < 250) return;  // that right button panned the bench (its menu comes just after the release)
    if (RIGHT.on && !RIGHT.moved) { RIGHT.menu = () => benchContext(e); return; }   // still held: the menu when it is let go, unless it drags
    if (RIGHT.on) return;
    benchContext(e);
  });
  function benchContext(e) {
    const rect = canvas.getBoundingClientRect(), px = e.clientX - rect.left, py = e.clientY - rect.top, at = [wx(px), wy(py)];
    // (a chosen part under the pointer is the one meant, though another lies over it, as for the left button)
    const hit = hitTest(px, py, x => x.id === selectedId || extraSel.has(x.id)) || hitTest(px, py) || (labelAt(px, py) || {}).el || null, fh = hit || partsLocked() ? null : fibreAtPx(px, py);
    if (fh) {
      heldPicking(() => { setSelFibreId(fh.id); selectOne(null); renderPanel(); requestRender(); });
      showCtxMenu(e.clientX, e.clientY, [
        { label: 'Straighten', off: !((fh.path && fh.path.length) || fh.ta != null || fh.tb != null), fn: () => { checkpoint(); fh.path = []; fh.ta = null; fh.tb = null; changed(true); } },
        { label: fh.wire ? 'Delete wire' : 'Delete fibre', key: 'Del', fn: () => removeFibre(fh) }]);
      return;
    }
    benchMenu(e.clientX, e.clientY, hit, at);
  }

  document.addEventListener('pointerdown', e => { const m = document.getElementById('ctxMenu'); if (m && !m.hidden && !m.contains(e.target)) hideCtxMenu(); }, true);

  // (Escape shuts it, and only it: heard before the bench's own keys, which would drop the selection)
  document.addEventListener('keydown', e => {
    const m = document.getElementById('ctxMenu');
    if (e.key === 'Escape' && m && !m.hidden) { e.preventDefault(); e.stopImmediatePropagation(); hideCtxMenu(); }
  }, true);

  // leaving the page with changes not saved to a file (or the cloud): this browser keeps the bench, up to its last edit,
  // and opens it again next time. The browser's question is asked only when that cannot be done (no room for it, or
  // keeping is off), as the changes would be lost
  window.addEventListener('beforeunload', e => {
    if (TEST_MODE || EMBED || !unsaved || !project.elements.length || (cloud && !cloud.dirty)) return;
    if (benchIsOpening() || (keepHere() && autosaveNow())) return;
    e.preventDefault(); e.returnValue = '';
  });

  // the Edit menu, set as it opens (this runs before the menu's own opening, which focuses its first enabled item)
  const editMenu = document.getElementById('editMenu');
  document.getElementById('btnEdit').addEventListener('click', () => {
    for (const b of editMenu.querySelectorAll('[data-edit]')) b.disabled = !editCan(b.dataset.edit);
    for (const k of ['Undo', 'Redo']) document.getElementById('edit' + k).disabled = document.getElementById('btn' + k).disabled;
  });
  editMenu.addEventListener('click', e => { const b = e.target.closest('[data-edit]'); if (b && !b.disabled) editCommand(b.dataset.edit); });
  // Undo and Redo say what they would do: on the bar as they are pointed at, in the Edit menu as it opens
  const say = (k, words) => {
    const b = document.getElementById('btn' + k), w = words(), key = k === 'Undo' ? 'Ctrl+Z' : 'Ctrl+Shift+Z';
    b.title = (w ? k + ' ' + w : k) + ' (' + key + ')';
    const item = document.getElementById('edit' + k), t = item && [...item.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
    if (t) t.textContent = w ? k + ' ' + w : k;
  };
  const sayBoth = () => { say('Undo', undoWords); say('Redo', redoWords); };
  for (const k of ['Undo', 'Redo']) for (const ev of ['pointerenter', 'focus']) document.getElementById('btn' + k).addEventListener(ev, sayBoth);
  document.getElementById('btnEdit').addEventListener('click', sayBoth);

  {
    const mc = document.getElementById('minimap');
    const go = e => {
      if (!miniMap) return;
      const r = mc.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      V().cx = miniMap.x0 + (mx - miniMap.ox) / miniMap.k;
      V().cy = miniMap.y0 + (miniMap.mh - my - miniMap.oy) / miniMap.k;
      requestRender();
    };
    mc.addEventListener('pointerdown', e => { mapWay.on = true; came = false; mc.setPointerCapture(e.pointerId); go(e); });
    mc.addEventListener('pointermove', e => { if (mapWay.on) go(e); });
    const end = () => { if (mapWay.on) { mapWay.on = false; scheduleSave(); mapGivesWay(); } };
    mc.addEventListener('pointerup', end); mc.addEventListener('pointercancel', end);
    // the wheel over it zooms the bench, about the middle of the view: it comes up under the pointer as the bench is zoomed
    // (come up under a pointer that has not moved, nobody is at the map: the zoom goes on about the pointer, till it leaves or presses)
    mc.addEventListener('wheel', e => {
      e.preventDefault();
      const still = !mapWay.over && (came || seen && seen[0] === e.clientX && seen[1] === e.clientY), r = stage.getBoundingClientRect();
      if (still) wheelZoom(e.deltaY, e.clientX - r.left, e.clientY - r.top); else wheelZoom(e.deltaY, W / 2, H / 2);
    }, { passive: false });
    // the pointer resting on it, and a drag on the bench come under it (a part off the palette is the browser's own drag)
    // (the pointer brought to it, that is: where the map came up under one that has not moved, as a panel opened and the bench
    // narrowed, nobody is at the map, and it gives way to a part beneath it)
    let seen = null, came = false;
    for (const t of ['pointermove', 'pointerdown', 'pointerup']) window.addEventListener(t, e => { seen = [e.clientX, e.clientY]; }, true);
    mc.addEventListener('pointerenter', e => { came = !!seen && seen[0] === e.clientX && seen[1] === e.clientY; mapWay.over = !e.buttons && !came; mapGivesWay(); });
    mc.addEventListener('pointerleave', () => { mapWay.over = came = false; mapGivesWay(); });
    // (out of sight, there is nothing to give way, and where it would be need not be measured: it is as it comes out)
    const at = e => { if (mc.hidden) { mapWay.pt = null; return; } const r = stage.getBoundingClientRect(); mapWay.pt = [e.clientX - r.left, e.clientY - r.top]; mapGivesWay(); };
    const off = () => { if (mapWay.pt) { mapWay.pt = null; mapGivesWay(); } };
    canvas.addEventListener('pointerdown', () => { mapWay.asked = false; });
    canvas.addEventListener('pointermove', e => { if (e.buttons) at(e); else off(); });
    stage.addEventListener('dragover', at);
    for (const t of ['pointerup', 'pointercancel', 'dragend', 'drop', 'blur']) window.addEventListener(t, off, true);
    document.getElementById('btnMap').addEventListener('click', () => { clearTimeout(mapWay.timer); Object.assign(mapWay, { timer: 0, asked: true, away: false }); mapShown(); });
  }

  document.getElementById('measureBar').addEventListener('click', e => {
    const b = e.target.closest('[data-mtool]'); if (!b) return;
    const t = b.dataset.mtool;
    if (t === 'clear') { measureDraft = null; if ((project.measures || []).some(m => m.bench === project.tab)) { checkpoint(); project.measures = project.measures.filter(m => m.bench !== project.tab); scheduleSave(); } requestRender(); return; }
    if (t === 'done') { setMeasure(false); return; }
    measureTool = t; measureDraft = null;
    document.getElementById('measureHint').textContent = t === 'angle' ? 'Click the corner, then a point on each arm. A drag measures a length' : 'Drag from one point to another';
    document.querySelectorAll('#measureBar [data-mtool]').forEach(x => x.classList.toggle('on', x.dataset.mtool === t));
    requestRender();
  });

  document.getElementById('btnMeasure').addEventListener('click', () => setMeasure(!measureMode));

  document.getElementById('btnZoomSel').addEventListener('click', zoomToSelection);

}
