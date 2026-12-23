import { EMBED, LOCKED } from '../../../shared/core/runtime.js';
import { appStoreKey } from '../core/constants.js';
import { project } from '../state/project.js';
import { PACKS } from '../state/packs.js';
import {
  benchHoles, benchStyleShown, labelFixedSet, labelHideSet, labelSize, requestRender, selFibreId, selection,
  setSelFibreId, setSelection, showGhosts, stage
} from './render.js';
import { DRAW_TOOLS, drawIcon, drawTool, drawToolsShown, setDrawTool } from './drawings.js';
import { V3D } from './view3d.js';
import { h } from '../../../shared/ui/dom.js';
import { addElement, turnToLight } from './actions.js';
import {
  PALETTE_NAMES, PART_DRAG, addPart, assignPalette, dropPoint, exp, palette, palettesOn, partGroups, partIcon,
  partTile
} from './experimental.js';
import { addBtn, fillPicker, picker, pickerShown } from './picker.js';
import { placePackPart } from '../io/packs.js';
import { scheduleSave } from '../io/autosave.js';

/* ---------- the rail ---------- */
const RAIL_KEY = 'jek-raytracer-rail';
let railOn = (() => { try { return localStorage.getItem(RAIL_KEY) !== '0'; } catch (err) { return true; } })();   // (a private window: on)
export const rail = h('nav', { class: 'rt-rail', id: 'rail', 'aria-label': 'Parts' });
let activeRailPopup = null;
export function setRailPopup(setShown, open) {
  if (!open) {
    if (activeRailPopup === setShown) activeRailPopup = null;
    return;
  }
  if (activeRailPopup === setShown) return;
  const previous = activeRailPopup;
  activeRailPopup = setShown;
  previous?.(false);
}

const flyout = h('div', { class: 'rt-flyout', hidden: '' });
let flyFor = null;
export function flyShown(btn, g) {
  const open = Boolean(btn && flyFor !== btn);
  setRailPopup(flyShown, open);
  if (!open) {
    flyout.hidden = true;
    flyFor = null;
    rail.querySelectorAll('.on').forEach(b => b.classList.remove('on'));
    return;
  }
  flyFor = btn;
  rail.querySelectorAll('.rt-rgroup').forEach(b => b.classList.toggle('on', b === btn));
  flyout.replaceChildren(h('h4', null, g.name), h('div', { class: 'rt-pgrid' }, ...g.parts.map(p => partTile(p, (key, e) => { addPart(key); if (!e.shiftKey) flyShown(null); }))));
  const sr = stage.getBoundingClientRect(), br = btn.getBoundingClientRect();
  flyout.hidden = false;
  // under its button, the rail being across the top; kept on the bench
  flyout.style.top = (br.bottom - sr.top + 4) + 'px';
  flyout.style.left = Math.max(0, Math.min(br.left - sr.left, sr.width - flyout.offsetWidth - 8)) + 'px';
}
/* the bar's modes: Parts (every palette's groups along it) and Draw (2D); a parts palette is the one in use for the
   picker's first tab and the like, kept as the palette while in Parts */
const MODE_NAMES = { parts: 'Parts', draw: 'Draw' };
const MODE_ABOUT = { parts: 'every palette\u2019s parts along the bar', draw: 'shapes, arrows and text on the bench (2D)' };
const modeOf = pal => (pal === 'draw' ? pal : 'parts');
let lastParts = 'free';                                                   // the parts palette to come back to from Draw
/* the palettes: an icon and a line of what each holds, for the switcher and its list */
const PAL_ICON = { free: 'M2 10H18 M10 4C12 6 12 14 10 16C8 14 8 6 10 4Z', fibre: 'M2 14C6 14 6 6 10 6S14 14 18 14 M2.5 12.8A1.2 1.2 0 1 0 2.51 12.8 M17.5 12.8A1.2 1.2 0 1 0 17.51 12.8',
  elec: 'M2 10H5L7 6L10 14L13 6L15 10H18', rf: 'M3 7L9 10L3 13Z M12 6.5A5 5 0 0 1 12 13.5 M15 4.5A8 8 0 0 1 15 15.5',
  pic: 'M4 4H16V16H4Z M4 10H8A2 2 0 0 1 12 10H16 M10 8V4', parts: 'M3 3H9V9H3Z M11 3H17V9H11Z M3 11H9V17H3Z M11 11H17V17H11Z', draw: 'M4 16L5 12L13 4L16 7L8 15Z M11 6L14 9' };
function palIcon(pal) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', '0 0 20 20'); svg.setAttribute('class', 'ic'); svg.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', PAL_ICON[pal] || ''); svg.append(p);
  return svg;
}
const palMenu = h('div', { class: 'rt-palmenu', role: 'menu', 'aria-label': 'Palettes', hidden: '' });
function palMenuShown(on) {
  const sw = document.getElementById('palSwitch');
  const open = Boolean(on && sw);
  setRailPopup(palMenuShown, open);
  if (!open) { palMenu.hidden = true; if (sw) sw.setAttribute('aria-expanded', 'false'); return; }
  // drawings are 2D's
  const list = V3D.active() ? ['parts'] : ['parts', 'draw'], cur = modeOf(palette);
  palMenu.replaceChildren(...list.map(m => {
    const b = h('button', { type: 'button', role: 'menuitemradio', class: m + (m === cur ? ' on' : ''), 'aria-checked': m === cur ? 'true' : 'false' },
      palIcon(m), h('span', null, h('b', null, MODE_NAMES[m]), h('small', null, MODE_ABOUT[m])));
    b.addEventListener('click', e => { e.stopPropagation(); palMenuShown(false); setPalette(m === 'parts' ? (modeOf(palette) === 'parts' ? palette : lastParts) : m); const n = document.getElementById('palSwitch'); if (n) n.focus(); });
    return b;
  }));
  const sr = stage.getBoundingClientRect(), br = sw.getBoundingClientRect();
  palMenu.style.top = (br.bottom - sr.top + 4) + 'px'; palMenu.style.left = Math.max(0, br.left - sr.left) + 'px';
  palMenu.hidden = false; sw.setAttribute('aria-expanded', 'true');
  const first = palMenu.querySelector('.on') || palMenu.querySelector('button'); if (first) first.focus();
}
export function railRecent() { /* the rail's recent part, kept current as parts are added */ if (railOn) fillRail(); }
export function fillRail() {
  if (!project) { requestAnimationFrame(fillRail); return; }          // the bench is not loaded yet: its symbols are drawn once it is
  if (EMBED) { rail.hidden = true; return; }                          // an embedded bench is for looking at
  rail.hidden = !railOn;
  flyShown(null);
  palMenuShown(false);
  document.getElementById('btnRailToggle').setAttribute('aria-checked', railOn ? 'true' : 'false');
  stage.classList.toggle('rail', railOn);
  if (!railOn) { railHeight(); return; }
  // its palette, a coloured button for each; then a button for each of that palette's groups, showing its first part
  // its palette: one switcher showing the one in use, opening a list of them, each with a line of what it holds
  const mode = modeOf(palette);
  const sw = h('button', { type: 'button', class: 'rt-rswitch ' + mode, id: 'palSwitch', 'aria-haspopup': 'menu', 'aria-expanded': 'false',
    title: MODE_NAMES[mode] + ': ' + MODE_ABOUT[mode] + ' (change the mode)', 'aria-label': 'Mode: ' + MODE_NAMES[mode] + '. Change it' }, palIcon(mode), h('span', null, MODE_NAMES[mode]));
  sw.addEventListener('click', e => { e.stopPropagation(); palMenuShown(palMenu.hidden); });
  // (in 3D Parts is the only mode, Draw being 2D's: no switcher there)
  const pals = h('div', { class: 'rt-rpals' }, V3D.active() ? null : sw);
  // the Draw palette: its tools instead of groups of parts
  const groups = palette === 'draw' ? DRAW_TOOLS.map(([k, name, key, tip]) => {
    const b = h('button', { type: 'button', class: 'rt-rgroup rt-rtool draw', 'data-dtool': k, title: name + ' (' + key + '): ' + tip.replace(/^[^:]*: /, ''), 'aria-label': name, 'aria-pressed': 'false' }, drawIcon(k));
    b.addEventListener('click', e => { e.stopPropagation(); flyShown(null); setDrawTool(k); });
    return b;
  }) : palettesOn().flatMap((pal, i) => [
    // every palette's groups, one after another, a line between palettes, each group its palette's colour
    i ? h('span', { class: 'rt-rsep ' + pal, 'aria-hidden': 'true' }) : null,
    ...partGroups(pal).map(g => {
      const b = h('button', { type: 'button', class: 'rt-rgroup ' + pal, title: PALETTE_NAMES[pal] + ': ' + g.name, 'aria-label': PALETTE_NAMES[pal] + ': ' + g.name, 'data-parts': g.parts.map(p => p.key).join(' ') }, h('img', { alt: '', src: partIcon(g.parts[0].key), width: '26', height: '26' }));
      b.addEventListener('click', e => { e.stopPropagation(); if (palette !== pal) { assignPalette(pal); lastParts = pal; try { localStorage.setItem(appStoreKey('jek-raytracer-palette'), pal); } catch (err) { /* fine */ } } flyShown(b, g); });
      return b;
    })]).filter(Boolean);
  rail.replaceChildren(addBtn, pals, ...groups);
  drawToolsShown();
  railHeight();
}
// what the bar covers of the bench (it wraps to a second row when the bench is narrow): the overlays at the top sit under it
function railHeight() { stage.style.setProperty('--rt-top', railOn && !rail.hidden ? rail.offsetHeight + 'px' : '0px'); }
export function setPalette(pal) {
  if (modeOf(pal) === 'parts') lastParts = pal;
  if (pal === 'draw' && palette !== 'draw' && typeof selection === 'function') {
    const keep = selection().filter(e => e.type === 'draw');
    if (keep.length !== selection().length || selFibreId) { setSelFibreId(null); assignPalette(pal); setSelection(keep); }
  }
  assignPalette(pal);
  if (pal !== 'draw' && drawTool !== 'select') setDrawTool('select');
  try { localStorage.setItem(appStoreKey('jek-raytracer-palette'), palette); } catch (err) { /* not kept: fine */ }
  fillRail();
}
/* the palettes offered change with the experimental switch */
export function layoutPalette() {
  if (palette === 'pic' && !exp('pic')) assignPalette('free');                                    // PIC hook
  fillRail();
  if (!picker.hidden) fillPicker('');
}
/* a part dragged from the picker or the rail onto the bench: drawn where it would land as it is dragged over, and it
   lands where it is dropped (carried: its parts, about their middle) */
let carried = null;
export function carryPart(e, key, img, make) {
  e.dataTransfer.setData(PART_DRAG, key); e.dataTransfer.effectAllowed = 'copy';
  e.dataTransfer.setDragImage(img, 47, 47);                               // (its icon beside the pointer, not over what is drawn there)
  let els = [];
  try { els = make().filter(Boolean); } catch (err) { /* placed without being shown first */ }
  const mx = els.reduce((a, q) => a + q.x, 0) / (els.length || 1), my = els.reduce((a, q) => a + q.y, 0) / (els.length || 1);
  carried = { at: els.map(q => [q, q.x - mx, q.y - my, q.angle]), x: null, y: null, part: els.length === 1 && !key.startsWith('pack:') };
}
function carriedOver(at) {
  if (!carried) return;
  const q = at && dropPoint(at);
  if (!q) { carried.x = null; showGhosts([]); return; }
  if (q[0] === carried.x && q[1] === carried.y) return;
  [carried.x, carried.y] = q;
  for (const [el, dx, dy] of carried.at) { el.x = q[0] + dx; el.y = q[1] + dy; el.bench = project.tab; }
  if (carried.part) turnToLight(carried.at[0][0], carried.at[0][3]);      // (shown as it will land)
  showGhosts(carried.at.map(([el]) => el));
}
function carryDone() { if (!carried) return; carried = null; showGhosts([]); }

/* a group's button dragged as if it were a part (with a mouse): its list opens, to drag the part from. The click that ends
   the drag, wherever it lands, is not one of the list's or the bench's */
function wireRailDrag() {
  let from = null, eat = false;
  rail.addEventListener('pointerdown', e => {
    const b = e.target.closest('.rt-rgroup[data-parts]');
    from = b && e.button === 0 && e.pointerType !== 'touch' ? { b, x: e.clientX, y: e.clientY } : null;
  });
  document.addEventListener('pointerdown', () => { eat = false; }, true);
  document.addEventListener('pointermove', e => {
    if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) < 6) return;
    const { b } = from; from = null;
    if (flyFor !== b) b.click();
    eat = true;
  });
  document.addEventListener('pointerup', () => { from = null; });
  document.addEventListener('click', e => { if (eat) { eat = false; e.stopPropagation(); } }, true);
}
/* the list a part is dragged from (Add's window, a group's list) keeps out of the bench's way from the drag's start, and
   is back if nothing was put down; a drop on the bench closes it (its drop, below) */
function wireListAway() {
  const carrying = on => document.body.classList.toggle('rt-carrying', on);
  // (a moment later: a list gone as its own drag starts would end the drag)
  document.addEventListener('dragstart', e => { if (e.target.closest && e.target.closest('.rt-ptile')) setTimeout(() => carrying(true), 0); });
  document.addEventListener('dragend', () => setTimeout(() => carrying(false), 0));
  document.addEventListener('drop', () => carrying(false), true);
}
/* the page's wiring for this module: done once, from boot.js, after every module is loaded */
export function wireRail() {
  wireListAway();
  stage.append(rail);
  wireRailDrag();
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => railHeight()).observe(rail);

  stage.append(flyout);

  // the palettes' list: closed by a click elsewhere or Escape; Up and Down walk it
  stage.append(palMenu);
  document.addEventListener('click', e => { if (!palMenu.hidden && !palMenu.contains(e.target)) palMenuShown(false); });
  palMenu.addEventListener('keydown', e => {
    const items = [...palMenu.querySelectorAll('button')], i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); palMenuShown(false); const n = document.getElementById('palSwitch'); if (n) n.focus(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); }
  });

  document.addEventListener('click', e => { if (!flyout.hidden && !flyout.contains(e.target) && !e.target.closest('#ctxMenu')) flyShown(null); });
  // Escape closes it too, and only it: heard before the bench's own keys, which would drop the selection (the menu on
  // one of its parts, open over it, goes first)
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || flyout.hidden || document.querySelector('dialog[open], #ctxMenu:not([hidden])')) return;
    e.preventDefault(); e.stopPropagation();
    const b = flyFor; flyShown(null); if (b && b.isConnected) b.focus();
  }, true);

  document.getElementById('btnHoles').addEventListener('click', () => {
    project.style = Object.assign({}, project.style);
    if (benchHoles()) project.style.holes = false; else delete project.style.holes;
    benchStyleShown(); scheduleSave(); requestRender();
  });

  benchStyleShown();
  document.addEventListener('rt-theme', () => fillRail());

  document.getElementById('btnNamesUp').addEventListener('click', () => labelSize(1.25));

  document.getElementById('btnNamesDown').addEventListener('click', () => labelSize(0.8));
  document.getElementById('btnNames').addEventListener('click', () => labelHideSet(!project.labelHide));
  document.getElementById('btnNamesFixed').addEventListener('click', () => labelFixedSet(!project.labelFixed));

  document.getElementById('btnRailToggle').addEventListener('click', () => {
    railOn = !railOn;
    try { localStorage.setItem(RAIL_KEY, railOn ? '1' : '0'); } catch (err) { /* not kept: fine */ }
    fillRail(); requestRender();
  });

  layoutPalette();

  stage.addEventListener('dragover', e => { if (e.dataTransfer.types.includes(PART_DRAG)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; if (!LOCKED) carriedOver([e.clientX, e.clientY]); } });
  stage.addEventListener('dragleave', e => { if (!stage.contains(e.relatedTarget)) carriedOver(null); });
  document.addEventListener('dragend', carryDone);

  stage.addEventListener('drop', e => {
    const k = e.dataTransfer.getData(PART_DRAG);
    if (!k || LOCKED) return;
    e.preventDefault(); e.stopImmediatePropagation(); stage.classList.remove('drop'); carryDone(); pickerShown(false); flyShown(null);
    if (k.startsWith('pack:')) { const m = /^pack:(.+):(\d+)$/.exec(k), pk = m && PACKS.list.find(p => p.id === m[1]); if (pk) placePackPart(pk, +m[2], [e.clientX, e.clientY]); }
    else addPart(k, [e.clientX, e.clientY]);
  }, true);

  document.querySelector('.rt-toolbar').addEventListener('click', e => { const b = e.target.closest('[data-add]'); if (b) addElement(b.dataset.add); });

}
