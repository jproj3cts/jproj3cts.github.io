import { BOX_FLOOR_T, bxMake, bxMembers, bxNorm, bxOuterPorts, bxOwner, bxSetFloor, bxTurned, setBxDue } from '../core/boxes.js';
import { frame, toWorld } from '../core/mask.js';
import { mateSpread } from '../core/mates.js';
import { hooks } from '../core/hooks.js';
import { installHooks } from '../../../shared/core/app-hooks.js';
import { PAGE_MODE } from '../core/constants.js';
import { zOf } from '../engines/trace.js';
import { V, project } from '../state/project.js';
import { FIBRE_COLOUR, NET_3D } from '../state/elements.js';
import { ELEC_YELLOW } from '../engines/elec.js';
import { PIC_GREEN } from '../engines/pic.js';
import { portsOf, portWorld, portName } from '../engines/fibre.js';
import { changed, rotateEls, toast } from './actions.js';
import { checkpoint } from './tabs.js';
import { panelInto, propTable, renderPanel } from './panel.js';
import { benchBg, bodyOutline, getCss, requestRender, selInk, selection, setSelection, sx, sy } from './render.js';
import { designPro, proMark } from '../../../shared/ui/pro.js';
import { exp } from './experimental.js';
import { playing, sweepJob } from './sweeps.js';
import { h } from '../../../shared/ui/dom.js';

/* ==========================================================================
   Boxes on the bench (core/boxes.js has what a box is)
   A box's members are picked, moved, copied and turned as one, as a group's are (groupOf asks boxGroup). Covered, it
   is drawn as a closed box with its unconnected ports on its sides and its parts out of sight (until one is selected);
   uncovered, a frame round them with its name. Its floor is a breadboard of its own at a height (Floor, in its panel):
   an uncovered box with its floor raised is a second bench. Making a box and changing one are JEKrayPro, behind the
   experimental switch 'boxes'; a bench that has boxes is drawn with them, and traced as ever, for anyone.
   ========================================================================== */
const BOX_WHAT = 'put parts in a box';
export const BOX_INK = '#1b2327';                            // a cover's colour, 2D and 3D: the page's own dark
let boxPartChoice = null, boxNested = false;
const boxNet = e => NET_3D.has(e.type);
const boxList = () => (project && project.boxes) || [];
const boxOf = el => (project && el ? bxOwner(project, el) : null);
const boxShown = b => bxMembers(project, b).filter(e => !e.suppressed && e.bench === project.tab);
const boxCovered = b => !!b.collapsed && !selection().some(e => b.members.includes(e.id));
export const boxCan = () => exp('boxes') && designPro(BOX_WHAT);

/* its frame, turned as the box is: bounds in its own axes, so the cover and its ports turn with the parts */
function boxFrame(b) {
  const a = b.angle || 0, c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180);
  const local = (x, y) => [c * x + s * y, -s * x + c * y], world = (u, v) => ({ x: c * u - s * v, y: s * u + c * v });
  const points = boxShown(b).flatMap(e => {
    const f = frame(e), outline = bodyOutline(e).map(p => toWorld(f, ...p));
    return outline.concat(portsOf(e).map((_, i) => { const p = portWorld(e, i); return [p.x, p.y]; })).map(p => local(...p));
  }).filter(p => p.every(Number.isFinite));
  if (!points.length) return null;
  const x0 = Math.min(...points.map(p => p[0])) - 7, x1 = Math.max(...points.map(p => p[0])) + 7;
  const y0 = Math.min(...points.map(p => p[1])) - 7, y1 = Math.max(...points.map(p => p[1])) + 13;
  return { a, c, s, x0, x1, y0, y1, local, world, corners: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => world(...p)) };
}
/* where a covered box shows each of its outer ports: along its two sides, by the way the port faces */
function boxPortMap(b, r) {
  const ps = bxOuterPorts(project, b, portsOf).filter(p => !p.element.suppressed && p.element.bench === project.tab), left = [], right = [];
  for (const p of ps) { const w = portWorld(p.element, p.port); (r.c * w.dx + r.s * w.dy < 0 ? left : right).push(p); }
  return [left, right].flatMap((side, k) => side.map((p, i) => ({ ...p, ...r.world(k ? r.x1 : r.x0,
    r.y1 - 10 - (i + 1) * (r.y1 - r.y0 - 10) / (side.length + 1)), dx: (k ? 1 : -1) * r.c, dy: (k ? 1 : -1) * r.s, side: k })));
}
function boxPortProxy(e, i) {
  const b = boxOf(e); if (!b || !boxCovered(b)) return null;
  const r = boxFrame(b);
  return (r && boxPortMap(b, r).find(p => p.element.id === e.id && p.port === i)) || null;
}
/* a cover's walls as the trace meets them (core/boxes.js): put round the box's parts as they stand, its lid over the
   tallest of them. Kept with the box, and put again after each change made by hand */
function boxWallOf(b) {
  const members = boxShown(b), r = members.length ? boxFrame(b) : null; if (!r) return null;
  const mid = r.world((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2), fix = v => +v.toFixed(4);
  return { x: fix(mid.x), y: fix(mid.y), w: fix(r.x1 - r.x0), d: fix(r.y1 - r.y0), top: fix(Math.max(b.floor + 30, ...members.map(e => (boxNet(e) ? b.floor + 12 : zOf(e) + 15)))) };
}
function boxWalls(all) {
  // (a box on another tab keeps the walls it has: its frame is worked out on its own tab)
  for (const b of boxList()) if (all || !b.wall) { const w = boxWallOf(b); if (w) b.wall = w; }
}
/* the holes its walls have (placed by the trace, engines/trace.js placeBoxHoles), along the frame as it is drawn */
const boxHoles = (b, r) => (b.holes || []).map(q => Object.assign({}, q, { at: q.at + (q.side === 2 || q.side === 3 || q.side === 4 ? (r.x0 + r.x1) / 2 : (r.y0 + r.y1) / 2), ...(q.side === 4 ? { v: q.v + (r.y0 + r.y1) / 2 } : {}) }));
const boxInnerWire = f => { const a = boxOf(f.a[0]), b = boxOf(f.b[0]); return !!a && a === b && boxCovered(a); };

/* (the bench's canvas keeps its own fillText, which places a part's label clear of the light: a box's words go where
   they are put) */
const boxText = (ctx, text, x, y) => Object.getPrototypeOf(ctx).fillText.call(ctx, text, x, y);
function boxDraw(ctx) {
  for (const b of boxList()) {
    const members = boxShown(b), r = members.length ? boxFrame(b) : null; if (!r) continue;
    const covered = boxCovered(b), picked = selection().some(e => members.includes(e));
    ctx.save();
    ctx.fillStyle = BOX_INK; ctx.strokeStyle = picked ? selInk() : BOX_INK; ctx.lineWidth = 1.5;
    ctx.beginPath(); r.corners.forEach((p, i) => (i ? ctx.lineTo(sx(p.x), sy(p.y)) : ctx.moveTo(sx(p.x), sy(p.y)))); ctx.closePath();
    if (covered) ctx.fill();
    ctx.stroke();
    // its name along its top edge, on a strip that is its handle when uncovered
    const at = r.world(r.x0, r.y1), text = b.name + (b.floor ? '  ·  floor ' + (+b.floor.toFixed(2)) + ' mm' : '');
    ctx.save(); ctx.translate(sx(at.x), sy(at.y)); ctx.rotate(-r.a * Math.PI / 180);
    ctx.font = '12px ' + getCss('--jek-sans');
    ctx.fillStyle = BOX_INK; ctx.fillRect(0, 0, Math.min((r.x1 - r.x0) * V().scale, ctx.measureText(text).width + 14), 22);
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; boxText(ctx, text, 7, 16);
    ctx.restore();
    // where the light goes in and comes out: a gap in that wall
    if (covered) for (const hole of boxHoles(b, r)) {
      if (hole.side === 4) continue;                       // (the lid's: seen from above in 3D)
      const along = hole.side < 2, wall = [r.x0, r.x1, r.y0, r.y1][hole.side], lo = along ? r.y0 : r.x0, hi = along ? r.y1 : r.x1;
      const a = Math.max(lo, hole.at - hole.r), z = Math.min(hi, hole.at + hole.r), p0 = along ? r.world(wall, a) : r.world(a, wall), p1 = along ? r.world(wall, z) : r.world(z, wall);
      ctx.beginPath(); ctx.moveTo(sx(p0.x), sy(p0.y)); ctx.lineTo(sx(p1.x), sy(p1.y)); ctx.strokeStyle = benchBg(); ctx.lineWidth = 5; ctx.stroke();
    }
    if (covered) for (const p of boxPortMap(b, r)) {
      // (a port as the bench draws one: a ring in its kind's colour, filled when something is plugged in)
      const ink = p.spec.elec ? ELEC_YELLOW : p.element.type === 'pic' ? PIC_GREEN : FIBRE_COLOUR, on = (project.fibres || []).some(F => (F.a[0] === p.element.id && F.a[1] === p.port) || (F.b[0] === p.element.id && F.b[1] === p.port));
      ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 4, 0, Math.PI * 2); ctx.fillStyle = on ? ink : BOX_INK; ctx.strokeStyle = ink; ctx.lineWidth = 1.4; ctx.fill(); ctx.stroke();
      ctx.font = '10px ' + getCss('--jek-mono'); ctx.fillStyle = '#ffffff'; ctx.textAlign = p.side ? 'right' : 'left';
      boxText(ctx, p.element.name + ': ' + portName(p.element, p.port), sx(p.x) + (p.side ? -8 : 8), sy(p.y) - 6);
    }
    ctx.restore();
  }
}
/* a click on a covered box (anywhere on it), or on an uncovered one's name strip, meets its first part: the box is
   picked whole (groupOf) */
function boxHit(x, y) {
  for (const b of boxList().slice().reverse()) {
    const members = boxShown(b), r = members.length ? boxFrame(b) : null; if (!r) continue;
    const [u, v] = r.local(x, y);
    if (u >= r.x0 && u <= r.x1 && v >= r.y0 && v <= r.y1 && (boxCovered(b) || v > r.y1 - Math.max(7, 22 / V().scale))) return members[0];
  }
  return null;
}
/* turned as one: by its handle on the bench, its panel or its menu */
function boxRotate(b, value) {
  const to = Number(value); if (!Number.isFinite(to)) { toast('Enter the box’s rotation in degrees', true); return; }
  const d = ((to - (b.angle || 0) + 540) % 360) - 180;
  if (Math.abs(d) > 1e-9) rotateEls(bxMembers(project, b).filter(e => !e.suppressed), d);
}
function boxTurnGrip() {
  const picked = selection(), b = picked[0] && boxOf(picked[0]);
  if (!b || picked.some(e => boxOf(e) !== b) || !picked.some(e => e.bench === project.tab)) return null;
  const members = boxShown(b), body = mateSpread(members), r = members.length ? boxFrame(b) : null;
  if (!r || !body.length || body.some(e => e.locked)) return null;
  const top = r.world((r.x0 + r.x1) / 2, r.y1), grip = r.world((r.x0 + r.x1) / 2, r.y1 + 32 / V().scale);
  const cx = sx(body.reduce((n, e) => n + e.x, 0) / body.length), cy = sy(body.reduce((n, e) => n + e.y, 0) / body.length);
  return { b, members, cx, cy, x: sx(grip.x), y: sy(grip.y), ax: sx(top.x), ay: sy(top.y) };
}
function boxTurnDraw(ctx) {
  const g = boxTurnGrip(); if (!g) return;
  ctx.save(); ctx.strokeStyle = selInk(); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(g.ax, g.ay); ctx.lineTo(g.x, g.y); ctx.stroke();
  ctx.beginPath(); ctx.arc(g.x, g.y, 11, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(g.x, g.y, 6, 0.4, Math.PI * 1.85); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(g.x + 6, g.y - 5); ctx.lineTo(g.x + 7, g.y + 1); ctx.lineTo(g.x + 1, g.y - 1); ctx.stroke();
  ctx.restore();
}
function boxTurnAt(px, py) {
  const g = boxTurnGrip(); if (!g || Math.hypot(px - g.x, py - g.y) > 14) return null;
  return { begin() {
    const start = Math.atan2(g.cy - py, px - g.cx) * 180 / Math.PI, initial = g.b.angle || 0;
    let previous = start, turned = 0;
    return { move(x, y, shift) {
      if (Math.hypot(x - g.cx, y - g.cy) < 4) return;        // (at the pivot the pointer has no angle)
      const next = Math.atan2(g.cy - y, x - g.cx) * 180 / Math.PI;
      turned += ((next - previous + 540) % 360) - 180; previous = next;
      const to = shift ? Math.round((initial + turned) / 15) * 15 : Math.round((initial + turned) * 10) / 10;
      const d = ((to - (g.b.angle || 0) + 540) % 360) - 180;
      if (Math.abs(d) > 1e-8) rotateEls(g.members, d, false);
    } };
  } };
}
/* ---------- making one, and what its menu and panel do ---------- */
function boxCreate(list) {
  if (!boxCan()) return;
  const free = list.filter(e => !boxOf(e));
  if (!free.length) { toast('Those parts are in a box already'); return; }
  const name = prompt('Name of the box', 'Box ' + (boxList().length + 1)); if (name === null) return;
  checkpoint();
  const b = bxMake(project, free.map(e => e.id), name.trim() || 'Box');
  setSelection([]); changed(true); requestRender();
  toast('“' + b.name + '” made of ' + b.members.length + ' part' + (b.members.length === 1 ? '' : 's') + ': click it for its panel');
}
const boxEdit = (b, fn) => { if (!boxCan()) { renderPanel(); return; } checkpoint(); fn(); changed(true); requestRender(); };
const boxUnbox = b => boxEdit(b, () => { project.boxes = boxList().filter(x => x !== b); });
/* its panel: the box's own settings as a table, then the part of it chosen, with that part's own panel */
function boxPanel(root, el) {
  if (boxNested || !el) return false;
  const b = boxOf(el); if (!b) return false;
  const members = bxMembers(project, b), chosen = members.find(e => e.id === boxPartChoice) || members[0]; boxPartChoice = chosen.id;
  const newer = hooks.boxNewer(b);
  // (a number with its unit beside it, in the row's one value cell)
  const num = (value, step, unit, set, label) => { const i = h('input', { type: 'number', step, value: String(+(+value).toFixed(3)), 'aria-label': label }); i.addEventListener('change', () => set(i.value)); return h('span', { class: 'rt-boxnum' }, i, h('span', { class: 'rt-pt-unit' }, unit)); };
  const name = h('input', { type: 'text', value: b.name, maxlength: '120', 'aria-label': 'Name of the box' });
  name.addEventListener('change', () => boxEdit(b, () => { b.name = name.value.trim().slice(0, 120) || b.name; }));
  const part = h('select', { 'aria-label': 'Part of the box', onchange: ev => { boxPartChoice = ev.target.value; renderPanel(); } },
    ...members.map(e => { const o = h('option', { value: e.id }, e.name); o.selected = e === chosen; return o; }));
  root.append(h('h2', { class: 'rt-part-title' }, h('span', null, b.name), h('span', { class: 'kind' }, 'Box')),
    propTable(chosen, [
      { name: 'Name', cell: name },
      { name: 'Covered', tick: () => !!b.collapsed, set: on => { if (boxCan()) b.collapsed = on; requestRender(); }, title: 'Covered: drawn as a closed box, its unconnected ports on its sides, its parts shown while one is selected. Uncovered: a frame round its parts.' },
      { name: 'Rotation', cell: num(b.angle || 0, '1', '°', v => boxRotate(b, v), 'Rotation of the box (degrees)'), title: 'The whole box turned about its middle. Its handle on the bench turns it too (Shift: 15° steps).' },
      { name: 'Floor', cell: num(b.floor || 0, '0.1', 'mm', v => boxEdit(b, () => { bxSetFloor(project, b, Number(v), boxNet); }), 'Height of the box’s floor above the table (mm)'),
        title: 'The box’s floor: a breadboard of its own, ' + BOX_FLOOR_T + ' mm thick, its top this high above the table. Fibre components, circuit blocks and chip parts stand on it; its free-space parts rise and fall with it. 0: the table itself.' },
      ...(b.src ? [{ name: 'Saved Box', cell: h('span', null, '“' + b.src.name + '”, version ' + b.src.v + (newer ? ' (version ' + newer + ' is newer)' : '')), title: 'The Box in your cloud folders this one is a copy of. A newer version is offered below, never taken unasked.' }] : []),
      { name: 'Part', cell: part, title: 'The part of the box whose settings are below' }]),
    h('p', { class: 'note' }, members.length + ' part' + (members.length === 1 ? '' : 's') + '. They are the bench’s own parts, traced as ever, covered or not.'),
    h('div', { class: 'rt-actions rt-actions-even' },
      ...(newer ? [proMark(h('button', { type: 'button', class: 'rt-btn primary', title: 'Replace this box’s parts with version ' + newer + ' of the Box in your folders. The box stays where it is; its fibres and wires to the rest of the bench stay plugged in. One step of Undo.', onclick: () => hooks.boxUpdate(b) }, 'Update to version ' + newer), BOX_WHAT)] : []),
      proMark(h('button', { type: 'button', class: 'rt-btn', title: b.src ? 'Save this box over the Box in your folders, as its next version. Benches that use it are offered the new version.' : 'Keep this box in your cloud folders, to put on other benches (Box from my files…, in the bench’s right-click menu)', onclick: () => hooks.boxSave(b, false) }, b.src ? 'Save again' : 'Save to my files'), BOX_WHAT),
      ...(b.src ? [proMark(h('button', { type: 'button', class: 'rt-btn', title: 'Keep this box in your folders as a new Box, apart from the one it came from', onclick: () => hooks.boxSave(b, true) }, 'Save as new'), BOX_WHAT)] : []),
      proMark(h('button', { type: 'button', class: 'rt-btn', title: 'Take the box away: its parts stay where they are', onclick: () => boxUnbox(b) }, 'Unbox'), BOX_WHAT)));
  const child = h('div', { class: 'rt-boxpart' }); root.append(child);
  boxNested = true; try { panelInto(child, chosen); } finally { boxNested = false; }
  return true;
}
export function wireBoxes() {
  if (PAGE_MODE !== 'ray') return;
  installHooks({
    // (after any change: a part deleted or moved to another tab leaves its box; a box left empty goes)
    // and its covers' walls are put round its parts again, their holes due to be placed again: unless a sweep is playing
    // or being rendered, when the bench is part way through its cycle and the covers stay as they were made
    boxChanged: () => { if (project && project.boxes && project.boxes.length) { project.boxes = bxNorm(project.boxes, project); if (!playing.size && !sweepJob) { boxWalls(true); setBxDue(true); } } },
    boxWalls: () => boxWalls(false),
    boxDraw, boxPanel, boxHit, boxTurnDraw, boxTurnAt,
    boxHidden: e => { const b = boxOf(e); return !!(b && boxCovered(b)); },
    boxGroup: e => { const b = boxOf(e); return b ? bxMembers(project, b).filter(x => !x.suppressed && x.bench === e.bench) : null; },
    boxPort: boxPortProxy, boxPortVisible: (e, i) => { const b = boxOf(e); return !b || !boxCovered(b) || !!boxPortProxy(e, i); }, boxWireHidden: boxInnerWire,
    boxFrames: () => boxList().map(b => { const members = boxShown(b), r = members.length ? boxFrame(b) : null, covered = boxCovered(b); return r ? Object.assign({ id: b.id, name: b.name, members, covered, floor: b.floor || 0, top: (b.wall || boxWallOf(b)).top, holes: covered ? boxHoles(b, r) : [], ports: covered ? boxPortMap(b, r) : [] }, r) : null; }).filter(Boolean),
    boxTurned: (list, degs) => { const ids = new Set(list.map(e => e.id)); for (const b of boxList()) if (b.members.every(id => ids.has(id))) bxTurned(b, degs); },
    boxFloor: e => { const b = boxOf(e); return b ? b.floor || 0 : 0; },
    boxMenu: (list, at) => {
      if (!list) return exp('boxes') ? [{ label: 'Box from my files…', fn: () => hooks.boxInsert(at) }] : [];
      const b = list[0] && boxOf(list[0]);
      if (b) return ['-', { label: b.collapsed ? 'Uncover the box' : 'Cover the box', fn: () => boxEdit(b, () => { b.collapsed = !b.collapsed; }) },
        { label: 'Unbox', fn: () => boxUnbox(b) }];
      return exp('boxes') ? ['-', { label: list.length > 1 ? 'Put ' + list.length + ' parts in a box…' : 'Put in a box…', fn: () => boxCreate(list) }] : [];
    },
  });
}
