import { settle } from './motion.js';
import { RFAPP, appStoreKey } from '../core/constants.js';
import { TEST_MODE } from '../../../shared/core/runtime.js';
import { EXPERIMENTAL, expRead, expWrite } from '../../../shared/core/exp-list.js';
import { PALETTE_GROUPS, PALETTE_PARTS, pickerRows } from '../parts/registry.js';
import { V, project, selectOne } from '../state/project.js';
import { makeElement, normElement, selected } from '../state/elements.js';
import { STL_UNITS, meshCache, meshEncode, meshHullCache, parseSTL } from '../core/stl.js';
import { DPR, H, W, asOnBench, benchBg, canvas, ctx, draw, halfSize, requestRender, setCtx, setDPR, setH, setW, wx, wy } from './render.js';
import { drag, snapVal } from './pointer.js';
import { V3D } from './view3d.js';
import { playing } from './sweeps.js';
import { renderPanel, sheetShows } from './panel.js';
import { h } from '../../../shared/ui/dom.js';
import { addElement, changed, toast, turnToLight, viewTakes } from './actions.js';
import { checkpoint } from './tabs.js';
import { carryPart, layoutPalette, railRecent } from './rail.js';
import { accountShown } from '../../../shared/io/account.js';
import { modsSync } from '../io/mods.js';
import { track } from '../../../shared/io/usage.js';
import { fieldCardShown } from './field-card.js';

/* ==========================================================================
   Wiring
   ========================================================================== */

/* ---------- Experimental features ----------
   New features start here, off until someone switches them on, then move to beta (a Beta
   badge on their examples), then into the tool proper. The switch is kept in this browser.
   To add one: list it in EXPERIMENTAL, and have its code ask exp('its key'): a part for the
   Add row takes the key as exp on its picker entry (parts/<type>.js), an example as a fourth entry in its
   EXAMPLES line, and anything else (a panel section, a readout, a model) tests exp() where it
   would appear. A bench that uses one still opens and traces with the switch off: only what
   offers it (the Add row, the gallery, the panels) keeps it out of sight. */
/* (the list, and the store every app shares: core/exp-list.js) */

// the master switch, and each feature's own tick (ticked unless unticked): a feature is on when both are; as this
// browser keeps them, followed as they change (JEKsuite sets them: followExperimental)
export let expOn = expRead().on;
export let expPicks = expRead().picks;
export const expPicked = key => expPicks[key] !== false;
// experimental features need an account (free or JEKrayPro): the gate says why they are not available (not signed in), or ''
// when they are; set by the cloud module once accounts are up (the tests, and a build without accounts, are not gated)
let expGate = () => '';
export const expWhy = () => (TEST_MODE ? '' : expGate() || '');
export function setExpGate(fn) { expGate = fn; const dot = document.getElementById('expDot'); if (dot) dot.hidden = !(expOn && !expWhy()); expMenuShown(); }
/* the menu items that belong to an experimental feature: shown with it */
export function expMenuShown() { const b = document.getElementById('btnRayLook'); if (b) b.hidden = !exp('raylook'); fieldCardShown(); }
export const exp = key => expOn && !expWhy() && expPicked(key) && EXPERIMENTAL.some(f => f.key === key);
export function setExperimental(on, picks) {
  if (on !== undefined && on !== null && !!on !== expOn) track('experimental', on ? 'on' : 'off');
  if (on !== undefined && on !== null) expOn = !!on;
  if (picks) for (const f of EXPERIMENTAL) if (f.key in picks) expPicks[f.key] = !!picks[f.key];
  expWrite(expOn, expPicks);
  expShown();
}
/* the switch or a tick changed in another tab (JEKsuite's, where they are set): this page follows */
export function followExperimental() {
  const S = expRead();
  expOn = S.on; expPicks = S.picks;
  expShown();
}
function expShown() {
  const dot = document.getElementById('expDot');
  if (dot) dot.hidden = !(expOn && !expWhy());
  modsSync(); expMenuShown();
  layoutPalette(); renderPanel(); requestRender();
  if (typeof accountShown === 'function') accountShown();
}
/* The Add row: a palette of free-space optics or of fibre components, as buttons, as many
   as fit on the row; the rest in More. The palette switch is the button before them: orange for free space, red for fibre. */
/* (each palette's rows are its parts' own picker entries, parts/registry.js PALETTE_PARTS; read when asked: the registry
   loads after this on the dev page) */
export const PALETTES = {
  get free() { return pickerRows(PALETTE_PARTS.free); },
  get fibre() { return pickerRows(PALETTE_PARTS.fibre); },
  get elec() { return pickerRows(PALETTE_PARTS.elec); },
  get rf() { return pickerRows(PALETTE_PARTS.rf); },
  get pic() { return pickerRows(PALETTE_PARTS.pic); },
};
export let palette = (() => { try { const pv = localStorage.getItem(appStoreKey('jek-raytracer-palette')); if (RFAPP) return pv === 'draw' || pv === 'elec' ? pv : 'rf'; return pv === 'fibre' || pv === 'pic' || pv === 'elec' || pv === 'draw' ? pv : 'free'; } catch (err) { return 'free'; } })();   // (a private window: free space)
export function assignPalette(v) { return (palette = v); }
/* The parts, two ways in: a picker (+ Add, or A or /) with a search, a tab for each palette and
   the parts in groups, each with its symbol as the bench draws it; and a rail across the bench's
   top, a button for each group, its parts in a flyout. Either way a part is clicked to add it at
   the middle of the view, or dragged onto the bench to put it there. */
export const PALETTE_NAMES = { free: 'Free space', fibre: 'Fibre', elec: 'Circuits', rf: 'RF', pic: 'Photonic', draw: 'Draw' };
/* (and its groups the parts' own, PALETTE_GROUPS) */
export const PART_GROUPS = {
  get free() { return PALETTE_GROUPS.free; },
  get fibre() { return PALETTE_GROUPS.fibre; },
  get rf() { return PALETTE_GROUPS.rf; },
  get pic() { return PALETTE_GROUPS.pic; },
  get elec() { return PALETTE_GROUPS.elec; },
};
/* the palettes offered: JEKrf's RF parts and the circuits they feed; JEKray's the rest (the RF parts are JEKrf's: a
   bench holding some still opens and traces in JEKray) */
export const palettesOn = () => (RFAPP ? ['rf', 'elec'] : Object.keys(PALETTES).filter(p => p !== 'rf' && (p !== 'pic' || exp('pic'))));
export const partsOf = pal => PALETTES[pal].filter(it => !it[3] || exp(it[3])).map(([key, short, long]) => ({ key, short, long: long || short, pal }));
// a palette's parts in their groups; any not listed in a group under Other
export function partGroups(pal) {
  const items = partsOf(pal), by = new Map(items.map(p => [p.key, p])), used = new Set(), out = [];
  for (const [name, keys] of PART_GROUPS[pal] || []) { const g = keys.map(k => by.get(k)).filter(Boolean); g.forEach(p => used.add(p.key)); if (g.length) out.push({ name, parts: g }); }
  const rest = items.filter(p => !used.has(p.key));
  if (rest.length) out.push({ name: 'Other', parts: rest });
  return out;
}
/* a part's symbol, drawn as the bench draws it (on the bench's own colour), once per part and theme */
const partIcons = new Map();
export function partIcon(key) {
  const theme = benchBg(), ck = key + '|' + theme;
  if (partIcons.has(ck)) return partIcons.get(ck);
  if (!project) return '';
  const N = 48, cv = document.createElement('canvas');
  cv.width = cv.height = N * 2;
  const c = cv.getContext('2d');
  c.setTransform(2, 0, 0, 2, 0, 0); c.fillStyle = theme; c.fillRect(0, 0, N, N);
  const keep = { ctx, W, H, DPR, view: project.view, names: project.elements };
  let url = '';
  try {
    const el = makeElement(key, 0, 0);
    if (el) {
      let r = Math.max(halfSize(el), el.type === 'fcomp' || el.type === 'elec' || el.type === 'pic' ? 9 : 0, el.type === 'source' ? 14 : 0, 4), cx = el.x, cy = el.y;
      // the symbol alone, not the part added: a curved mirror's curve is drawn deeper than a new one's really is (200 mm
      // on a 25 mm mirror is all but flat at this size), so concave, convex and plane tell apart; and a corner cube is
      // framed about its whole depth, not its opening
      if (el.type === 'mirror' && el.R && !el.offset) el.R = Math.sign(el.R) * el.length * 0.8;
      if (el.type === 'mirror' && el.retro) { const D = el.length / Math.SQRT2, a = el.angle * Math.PI / 180; cx -= D / 2 * Math.cos(a); cy -= D / 2 * Math.sin(a); r = Math.hypot(el.length / 2, D / 2); }
      setCtx(c); setW(N); setH(N); setDPR(2); project.view = { cx, cy, scale: N * 0.4 / r };
      asOnBench(() => draw(el));
      url = cv.toDataURL();
    }
  } catch (err) { url = ''; } finally { setCtx(keep.ctx); setW(keep.W); setH(keep.H); setDPR(keep.DPR); project.view = keep.view; }
  partIcons.set(ck, url);
  return url;
}
/* The symbols on the page are made a few at a time, each few after a frame has been drawn, so that neither the bench's
   first drawing nor a click waits for them all. A symbol still to come has its room kept, in the bench's colour. */
const ICON_MS = 8, iconWaits = new Map();                                 // the pictures waiting for their symbol, with its part
// (a clear dot stands in it meanwhile: a picture with none is drawn with a frame round it)
const ICON_CLEAR = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
let iconsDue = false;
export function iconOf(key, size) {
  const img = h('img', { alt: '', class: 'rt-picon', 'data-icon': key, width: size, height: size });
  iconInto(img, key);
  return img;
}
function iconInto(img, key) {
  const kept = partIcons.get(key + '|' + benchBg());
  if (kept !== undefined) { iconPut(img, kept); return; }
  if (!img.src) img.src = ICON_CLEAR;
  img.dataset.wait = ''; iconWaits.set(img, key); iconsSoon();
}
/* the theme changed: each symbol on show made again on the new bench's colour, the old one there until it is */
export function iconsAgain() { for (const img of document.querySelectorAll('.rt-picon')) if (!img.closest('[hidden]')) iconInto(img, img.dataset.icon); }
function iconPut(img, src) { iconWaits.delete(img); delete img.dataset.wait; img.src = src; }
function iconsSoon() {
  if (iconsDue) return;
  iconsDue = true;
  // (after the frame, not in it: what has just been asked for is seen first)
  requestAnimationFrame(() => setTimeout(iconsSome, 0));
}
function iconsSome() {
  iconsDue = false;
  const t0 = performance.now();
  for (const [img, key] of project ? iconWaits : []) {
    if (!img.isConnected) { iconWaits.delete(img); continue; }            // (its list closed or made again since)
    iconPut(img, partIcon(key));
    if (performance.now() - t0 > ICON_MS) break;
  }
  if (iconWaits.size) iconsSoon(); else iconsAhead();
}
/* with none on show left to make, the others are made while the page has nothing else to do, so that Add opens with them */
let aheadDue = false;
function iconsAhead() {
  if (aheadDue || TEST_MODE || typeof window.requestIdleCallback !== 'function') return;
  aheadDue = true;
  window.requestIdleCallback(d => {
    aheadDue = false;
    // (a hand on the bench, or a sweep playing, has the time between two frames to itself: a symbol takes as long as a frame)
    if (drag || playing.size) { setTimeout(iconsAhead, 1000); return; }
    if (iconWaits.size) return;                                           // (those first: iconsSome comes back here)
    const p = project && palettesOn().flatMap(partsOf).find(q => !partIcons.has(q.key + '|' + benchBg()));
    if (!p) return;
    if (d.timeRemaining() > 8) partIcon(p.key);
    iconsAhead();
  });
}
const RECENT_KEY = 'jek-raytracer-recent-parts';
export const recentParts = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').filter(k => palettesOn().some(p => partsOf(p).some(q => q.key === k))); } catch (err) { return []; } };
/* add a part: in the middle of the view, or where it was dropped (screen point) */
/* An STL object onto the bench, from a file: where it was dropped (or the middle of the view),
   resting on the breadboard. el, if given, has its mesh replaced instead. */
export function stlElement(T, name, x, y, units, o) {
  o = o || {};                                    // from a STEP file: its triangle budget, height, file and colour
  const mesh = meshEncode(T, o.file || name, o.budget), u = units || 'mm', sc = STL_UNITS[u] || 1;
  return normElement(Object.assign({ type: 'stl', name: name.replace(/\.(stl|step|stp)$/i, '').slice(0, 60) || 'STL object', x, y, angle: 0, z: Math.max(0, o.z !== undefined ? o.z : mesh.size[2] * sc / 2), mesh, units: u }, o.colour ? { colour: o.colour } : {}));
}
/* an .stl brought in: a new object (where it was dropped, or the view's middle), or a new shape for one (el). src: where
   it came from in the cloud folders (io/my-files.js), kept on the object; a file from this computer has none */
export function importStl(file, at, el, src) {
  const fr = new FileReader();
  fr.onload = () => {
    let T;
    try { T = parseSTL(fr.result); } catch (err) { toast('Could not read \u201c' + file.name + '\u201d: ' + err.message.replace(/^This/, 'this'), true); return; }
    checkpoint();
    if (el) {
      el.mesh = meshEncode(T, file.name); meshCache.delete(el.id); meshHullCache.delete(el.id);
      if (src) el.src = src; else delete el.src;
      toast('Replaced ' + el.name + '\u2019s shape: ' + el.mesh.n + ' triangles' + (el.mesh.orig ? ' (simplified from ' + el.mesh.orig + ')' : ''));
    } else {
      let x = V().cx, y = V().cy;
      if (at) { const r = canvas.getBoundingClientRect(), q = V3D.active() ? V3D.tablePoint(at[0], at[1]) : [wx(at[0] - r.left), wy(at[1] - r.top)]; if (q) [x, y] = q; }
      el = stlElement(T, file.name, snapVal(x), snapVal(y));
      if (src) el.src = src;
      el.bench = project.tab;
      project.elements.push(el);
      selectOne(el.id);
      const kb = Math.round(el.mesh.data.length / 1024);
      toast('Brought in ' + el.name + ': ' + el.mesh.n + ' triangles' + (el.mesh.orig ? ' (simplified from ' + el.mesh.orig + ', to detail of ' + el.mesh.cell + ' file units, so it saves with the bench)' : '') + ', taken as millimetres, resting on the breadboard' + (kb > 1024 ? ' (' + (kb / 1024).toFixed(1) + ' MB with the bench: a share link to it will be long)' : ''));
    }
    changed(true);
  };
  fr.onerror = () => toast('Could not read ' + file.name, true);
  fr.readAsArrayBuffer(file);
}
// where on the bench a part let go at a point of the page lands
export function dropPoint(at) {
  const r = canvas.getBoundingClientRect(), q = V3D.active() ? V3D.tablePoint(at[0], at[1]) : [wx(at[0] - r.left), wy(at[1] - r.top)];
  return q && [snapVal(q[0]), snapVal(q[1])];
}
export function addPart(key, at) {
  // where it was dropped, in the bench, read before the part is made: making it selects it, and on a phone that opens
  // its sheet and may move the view to show it, after which the same point on the page is somewhere else on the bench
  // (a part dropped at 540 px landed about 50 mm from the pointer). The view is put back as it was for the placing, and
  // moved once, for where the part really is, if the sheet would cover it there.
  const q = at ? dropPoint(at) : null;
  const v0 = Object.assign({}, V());
  // (on a beam it turns to it: read from the light as it was, before the part stands in it)
  const put = q && makeElement(key, q[0], q[1]);
  if (put) turnToLight(put, put.angle);
  addElement(key); track('part', key);
  const el = selected();
  if (el && put) { Object.assign(V(), v0); [el.x, el.y, el.angle] = [put.x, put.y, put.angle]; sheetShows(el); changed(true); }
  if (el) viewTakes(el, put && at);
  if (el && put) settle(el.id);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([key, ...recentParts().filter(k => k !== key)].slice(0, 8))); } catch (err) { /* not kept: fine */ }
  railRecent();
}
export const PART_DRAG = 'application/x-jekray-part';
// a part's tile: its symbol and name; clicked to add, dragged onto the bench
export function partTile(p, onAdd, where) {
  const img = iconOf(p.key, 48);
  const b = h('button', { type: 'button', class: 'rt-ptile ' + p.pal, 'data-add': p.key, title: p.long, draggable: 'true' }, img, h('span', null, p.short, where ? h('small', null, PALETTE_NAMES[p.pal]) : null));
  b.addEventListener('click', e => { e.stopPropagation(); onAdd(p.key, e); });
  b.addEventListener('pointerdown', () => { if (iconWaits.has(img)) iconPut(img, partIcon(p.key)); });     // (a drag carries it)
  b.addEventListener('dragstart', e => carryPart(e, p.key, img, () => [makeElement(p.key, 0, 0)]));
  return b;
}
