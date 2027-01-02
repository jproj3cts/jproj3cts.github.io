import { scanRow } from './sweeps-window.js';
import { hooks } from '../core/hooks.js';
import { tourSweep } from './tours.js';
import { BEAM_Z, appStoreKey } from '../core/constants.js';
import { asmOf, asmOfSelection } from '../core/assembly.js';
import { assemblyPanel, designOneRow } from './assembly.js';
import { fmtBox, fmtHz, fmtLen, fmtNum, fmtStep } from '../core/format.js';
import { labelUnit, readQuantity, stepped } from '../core/units.js';
import { syncLine } from '../core/pulses.js';
import {
  V, dropParts, extraSel, future, history, nextName, project, selectOne, selectedId, suppressedPart, typeLabel, uid
} from '../state/project.js';
import { onTab } from '../state/tabs.js';
import { applyHolders, getEl, heldWhole, holderAll, holderOf, normElement, normElementBase, selected, NET_3D } from '../state/elements.js';
import { KIN_TIP, adjTravel, adjTurn, holdLens, postLens, holderBodies, holderHold, holderKind, holderStyles, kinLimit } from '../core/holders.js';
import { FREE_PARTS, PARTS } from '../parts/registry.js';
import { partDocs } from '../core/part-docs.js';
import { mateFollow, mateHold, matesOf } from '../core/mates.js';
import { matesPanel } from './mate3d.js';
import { lastTrace, tippable, zOf } from '../engines/trace.js';
import { netFull, netSwitched } from '../core/net-size.js';
import { H, requestRender, selFibre, selFibreId, selection, setSelFibreId, setSelection, showBesidePanel, sy } from './render.js';
import { drawBarShown, ungroupEls } from './drawings.js';
import { reachRefused } from '../core/geometry.js';
import { getPath, notKept, setParam } from '../state/params.js';
import { isPlaying, pauseByHand, play, playing, sweepDefault, sweepJob, sweepKey, sweepTypedOver } from './sweeps.js';
import { V3D } from './view3d.js';
import { overlapsOf } from './overlaps.js';
import { ELEC_UI } from './elec.js';
import { PIC_UI } from './pic.js';
import { PART_UI } from './parts/registry.js';
import { readoutsTraced, updateReadouts } from './readouts.js';
import { coloursRows, fibreLinkPanel, groupPanel, rfHornPanel } from './panels.js';
import { assumedBox } from './plots.js';
import { cavOwn, renderOverview, setBenchTab } from './panel-cavity.js';
import { namedValues, nameFollowing } from '../engines/part-names.js';
import { exerciseOn } from './challenge.js';
import { scriptsName } from './scripts.js';
import { cavitiesOf } from '../engines/cavity.js';
import { changed, duplicate, duplicateSel, lockedSays, removeEl, removeEls, suppressEls, toast, withMount } from './actions.js';
import { checkpoint, checkpointWith, dropStep, selectEl, snapshot, switchTab } from './tabs.js';
import { modPanel } from '../io/mods.js';
import { h } from '../../../shared/ui/dom.js';
import { TEST_MODE } from '../../../shared/core/runtime.js';
import { sayText, setProp } from './say.js';
import { whenTip } from './when.js';
import { typedDone, typedWaits, whileTaking } from './typed.js';
import { asOne } from '../engines/one-look.js';

/* ==========================================================================
   Properties panel
   ========================================================================== */

export const mainPanel = document.getElementById('panel');
/* the Bench panel: on a wide screen a column of its own on the bench's left, open or not whatever is selected */
export const benchBox = document.getElementById('benchPanel');
export let panel = mainPanel;  // where the panel builders write: the main panel, or a pinned one
let refs = [];          // { node, sync() }, refreshed while dragging or animating
/* Tabs and plot choices belong to each element, so two pinned screens can show different plots */
export const viewState = new Map();
/* another bench opened: a tab its parts' namesakes gave way from (tabLeft, ui/panels.js) is not theirs to open again */
export function forgetTabsLeft() { for (const v of viewState.values()) v.tabLeft = null; }
/* ---------- A part's two sides ----------
   A part that reads the light has its panel in two: Setup (screenTab 'params': its name, place and settings, its colours
   and holder) and Readout (any other screenTab: what it reads). Each part opens on the side it was left on, or as its bench was
   saved: a side chosen on one part went with the selection to the next, so a lens opened on Readout after a sensor's was
   read, and a sensor on Setup after a lens was set. */
/* the parts whose Readout is in tabs of their own making; every other part's own panel is written whole and split here
   (splitSides). An instrument (a scope, an analyser, a lock-in, a servo) keeps its screen beside the knobs it is turned by, and
   a component written by hand what it says of its code beside the code */
const ownTabs = el => !(el.mmw && !el.mmw.part && el.type !== 'mirror') && ['screen', 'mirror', 'particle', 'ccd', 'spectrometer', 'detector'].includes(el.type);
const INSTRUMENTS = ['scope', 'spec', 'lockin', 'servo', 'osa', 'custom'];
export const twoSided = el => tablePart(el) && !((el.type === 'elec' || el.type === 'fcomp') && INSTRUMENTS.includes(el.kind));
export function showSide(el, side) {
  const V = vs(el), on = V.screenTab !== 'params';
  if (side === 'read' && !on) V.screenTab = hooks.readTab(el, V.readTab);
  else if (side === 'setup' && on) { V.readTab = V.screenTab; V.screenTab = 'params'; V.tabLeft = null; }
}
function sideSwitch(el) {
  const on = vs(el).screenTab !== 'params', go = side => () => { showSide(el, side); renderPanel(); };
  const b = (side, text, lit, title) => h('button', { class: 'rt-side' + (lit ? ' on' : ''), type: 'button', 'data-keep': '', 'aria-pressed': String(lit), title, onclick: go(side) }, text);
  return h('div', { class: 'rt-sides', role: 'group', 'aria-label': 'What the panel shows' },
    b('setup', 'Setup', !on, 'Its name, place and settings'), b('read', 'Readout', on, 'What it reads of the light that reaches it'));
}
export function vs(el) {
  if (!viewState.has(el.id)) viewState.set(el.id, { screenTab: 'params', rayView: 'power', diffView: 'map' });
  return viewState.get(el.id);
}
/* Panels kept open while other elements are selected: element ids, newest first */
export let pins = [];
export function setPins(v) { return (pins = v); }
export const pinBoxes = new Map();
let editing = null;              // the box being typed in or slid, null with none
export let fid = 0;
export function setFid(v) { return (fid = v); }

/* one Undo step for all that is typed or slid in one box, from its first change to its end. It is kept by the box, not only
   as going on: a box taken off the page as it is typed in never ends its edit, and the next box's would have no step */
export function beginEdit(box) { if (editing !== box) { checkpoint(); editing = box; } }
export function endEdit() { editing = null; }

/* A Stop button for a run that redraws as it goes: it acts as the pointer goes down, not on the click that follows
   (the redraw may have replaced the button by the time the pointer comes up, and a click needs both on the same
   element); a key press (Enter, Space) still clicks it. The click that follows a press it acted on is ignored, so a
   button redrawn as Start under the pointer is not pressed too. */
let pressedAt = 0;
export function stopButton(label, fn, attrs) {
  const act = () => { pressedAt = performance.now(); fn(); };
  const b = h('button', Object.assign({ type: 'button', class: 'rt-btn primary' }, attrs || {}), label);
  b.addEventListener('pointerdown', e => { if (e.button === 0) { e.preventDefault(); act(); } });
  b.addEventListener('click', () => { if (performance.now() - pressedAt > 600) act(); });
  return b;
}
/* true for a click that comes just after a Stop button's press: the pointer coming up over what replaced it */
export const justStopped = () => performance.now() - pressedAt < 600;
/* a redraw at most every ms milliseconds while a run goes on (the last one always made) */
export function throttle(fn, ms = 200) {
  let last = 0, timer = 0;
  return () => {
    const now = performance.now();
    if (now - last >= ms) { last = now; clearTimeout(timer); timer = 0; fn(); }
    else if (!timer) timer = setTimeout(() => { timer = 0; last = performance.now(); fn(); }, ms - (now - last));
  };
}
/* A line of help: a short line, with its fuller explanation folded behind an ⓘ that opens it in place (kept in the
   page, so a screen reader and the page's search still find it). cls: the paragraph's class (rt-lsub by default); style, its own. */
export function helpLine(short, long, cls, style) {
  const more = h('span', { class: 'rt-helpmore', hidden: '' }, ' ', ...(Array.isArray(long) ? long : [long]));
  const btn = h('button', { type: 'button', class: 'rt-helpbtn', 'aria-expanded': 'false', 'aria-label': 'More about this', title: 'More about this',
    onclick: () => { const open = more.hidden; setProp(more, 'hidden', !open); btn.setAttribute('aria-expanded', String(open)); } }, '\u24d8');
  return h('p', { class: cls || 'rt-lsub', ...(style ? { style } : {}) }, ...(Array.isArray(short) ? short : [short]), ' ', btn, more);
}
/* settings two to a row, each its name over it (a part's panel: the lens's, the source's); an odd one out keeps its
   half, and a swept one takes the row (CSS) so its controls have room */
export function grid2(...items) {
  const g = h('div', { class: 'rt-pgrid2' }, ...items.flat().filter(Boolean));
  return g;
}
/* a setting whose list has a long choice: its label on a line of its own and the list across the panel, so the choice
   shown is never cut short */
export function stackLongSelects(root) {
  for (const sel of root.querySelectorAll('.rt-rows > .rt-f > select, .rt-rows > .rt-f > .rt-lab ~ select')) {
    if (sel.closest('dialog')) continue;                  // a window has the width, and keeps the layout it opened with
    const long = [...sel.options].some(o => o.textContent.length > 17);
    sel.parentElement.classList.toggle('rt-fstack', long);
  }
}
export function bindSync(node, sync) { refs.push({ node, sync }); sync(); }
/* what fn binds, kept apart from a panel being drawn: for a box outside the panels that syncPanel keeps up too (the sweeps dock's Play list) */
export function withRefs(fn) { const saved = refs; refs = []; try { fn(); return refs; } finally { refs = saved; } }

/* ---------- What a number box says ----------
   One quiet line over the box, for every number box (a part's panel, the Sweeps dock): why an entry was refused, or what
   it was limited to. It comes only when an entry is finished (Enter, or leaving the box), takes no room and no clicks,
   and goes when typing starts again, at the next press of the pointer, or by itself. at: where the box was, if the panel
   may have been drawn again since. */
let boxNoteTimer = 0;
export function boxNote(inp, text, at) {
  let n = document.getElementById('boxNote');
  clearTimeout(boxNoteTimer);
  if (!text) { if (n) setProp(n, 'hidden', true); return; }
  if (!n) {
    n = h('div', { id: 'boxNote', class: 'rt-boxnote', role: 'status' });
    document.addEventListener('pointerdown', () => { setProp(n, 'hidden', true); }, true);
    document.addEventListener('scroll', () => { if (!n.hidden) n._scrolled(); }, true);
  }
  const host = inp.closest('dialog') || document.body;
  if (n.parentNode !== host) host.append(n);
  sayText(n, text); setProp(n, 'hidden', false);
  // over the box, its right edge on the box's: the box below is the next one typed in
  const place = r => {
    const b = n.getBoundingClientRect(), up = r.top - b.height - 4;
    n.style.left = Math.max(8, Math.min(r.right - b.width, window.innerWidth - b.width - 8)) + 'px';
    n.style.top = (up < 8 ? r.bottom + 4 : up) + 'px';
  };
  place(at || inp.getBoundingClientRect());
  // (the panel scrolled to the next box: it goes with its own, and is gone with it)
  n._scrolled = () => {
    const box = inp.isConnected ? inp : inp.id && document.getElementById(inp.id), pane = box && box.closest('.rt-panel');
    const r = box && box.getBoundingClientRect(), p = pane && pane.getBoundingClientRect();
    if (!r || !r.height || p && (r.bottom < p.top || r.top > p.bottom)) setProp(n, 'hidden', true); else place(r);
  };
  boxNoteTimer = setTimeout(() => { setProp(n, 'hidden', true); }, 7000);
}
/* what was typed in a number box, read whole or not at all: { v } or { why }. A comma is never guessed at: it is a
   decimal point to some and a thousands mark to others. unit: the box's own (core/units.js), where a number may come with
   one, or a prefix (unit: true) */
export function readEntry(text, blank, unit) {
  const t = text.trim();
  if (t === '') return blank !== undefined ? { v: blank } : { why: 'Left empty' };
  const v = Number(t);
  if (isFinite(v)) return { v };
  const q = unit === undefined ? null : readQuantity(t, unit);
  if (q) return Object.assign(q, { unit: true });
  return { why: /\d\s*,/.test(t) || /,\s*\d/.test(t) ? 'A comma is not read (use a point for decimals)' : '\u201c' + (t.length > 20 ? t.slice(0, 19) + '\u2026' : t) + '\u201d is not a number' };
}
/* what a number typed (v) was limited to, if what is kept (got) is not it; nothing for one rounded, or an angle brought
   round the circle (turn) */
export function limitText(v, got, turn) {
  if (typeof v !== 'number' || typeof got !== 'number' || !isFinite(got)) return '';
  const d = Math.abs(got - v), turns = d / 360;
  if (d <= 1e-5 * Math.max(Math.abs(v), Math.abs(got)) || (turn && Math.abs(turns - Math.round(turns)) < 1e-9)) return '';
  for (let k = 3; k < 10; k++) if (got === +v.toFixed(k)) return '';
  if (v > 0 && !Number.isInteger(v) && got === Math.round(v)) return 'Taken as ' + fmtNum(got);
  return 'Limited to ' + fmtNum(got) + (got > v ? ' or more' : ' or less');
}
export const refusalText = (why, kept) => why + (kept ? ': ' + kept + ' kept' : ': not changed');

/* a number longer than its box: how long it is, for the page's styles, which make its type smaller and, in a table's row,
   let it into the name's column, so that no digit or exponent is cut off (.rt-long) */
function fitBox(inp) {
  const n = inp.value.length, row = inp.closest('.rt-pt-row') || inp;
  if (row !== inp) { inp.classList.remove('rt-long'); inp.style.removeProperty('--ch'); }
  row.classList.toggle('rt-long', n > 8);
  if (row.style.getPropertyValue('--ch') !== String(n)) row.style.setProperty('--ch', n);
}
/* A plain number input. `onValue` receives a number (or `blank` when emptied). It may refuse one, leaving things as they
   were: by returning why ("Must be over 0"), or false. An entry that is refused, or does not read as a number, is refused
   whole: the value from before the edit comes back, no Undo step is left, and the box says why (boxNote).
   One taken but limited to a range has that said too (limitText); opts.limit(v): words of its own for it, opts.turn: an
   angle, opts.near: a value shown rounded or worked back from, never said to be limited.
   opts.onTake: called as a value is about to be taken. */
const SERVO_PAUSE = 700;                 // the same for a servo's settings, whose loop is solved again for each
export const EDIT_SETTLE = 140;          // ms of no typing before a number typed reaches the bench (numInput)
/* The program's own names follow the values they state (engines/part-names.js): what the selected parts' names could state,
   read before an edit made by hand, then their names brought up to it. A name typed by someone is left, and one that a
   script kept in this browser finds its part by, and every name in an exercise, whose words give them */
const namesWere = () => (exerciseOn() ? [] : selection().filter(el => !el.named && el.type !== 'draw' && el.name !== typeLabel(el)).map(el => ({ el, V: namedValues(el) })));
function namesFollow(was) {
  let any = false;
  for (const { el, V: A } of was) {
    const n = nameFollowing(el.name, A, namedValues(el, A.at));
    if (n === el.name || scriptsName(el.name)) continue;
    el.name = project.elements.some(e => e !== el && e.name === n) ? nextName(n.replace(/\s+\d+$/, '')) : n; any = true;
  }
  return any;
}
/* an edit made in a window of its own (a glass searched for), its names following */
export function naming(fn) { const was = namesWere(); fn(); if (namesFollow(was)) changed(true); }
/* The settings that followed the one just changed (a waist, a beam's width and its divergence are one thing said three
   ways) are lit for a moment in the same panel: rowsWere reads its rows before the edit, rowsFollowed lights those of the
   others that read something else after it. Settings and the figures worked out from them; not the Readout, nor a sweep */
const rowSays = r => [...r.querySelectorAll('input, select')].map(n => (n.type === 'checkbox' ? n.checked : n.value)).join('|') + '|' + (r.classList.contains('derived') ? r.textContent : '');
function rowsOf(box) {
  const M = new Map();
  if (box) for (const r of box.querySelectorAll('.rt-pt-row')) {
    if (r.closest('.rt-readout') || r.classList.contains('rt-part-name-row')) continue;
    const s = r.closest('.rt-sec'), l = r.querySelector('.rt-pt-name, label'); let k = (s ? s.querySelector('h3').textContent.trim() : '') + '|' + (l || r).textContent.trim();
    while (M.has(k)) k += '\u00b7';
    M.set(k, r);
  }
  return M;
}
const rowsWere = node => { const box = node.closest('.rt-panel'), W = new Map(), mine = node.closest('.rt-pt-row'); let me = null; if (box) for (const [k, r] of rowsOf(box)) { W.set(k, rowSays(r)); if (r === mine) me = k; } return box && { box, W, me, id: selectedId }; };
function rowsFollowed(was) {
  if (!was || playing.size) return;
  setTimeout(() => {                     // (the panel may be drawn again by the change)
    if (!was.box.isConnected || (was.box === mainPanel && selectedId !== was.id)) return;
    for (const [k, r] of rowsOf(was.box)) {
      if (k === was.me || !was.W.has(k) || was.W.get(k) === rowSays(r)) continue;
      // (in a folded section, its heading)
      const s = r.closest('.rt-sec.shut'), n = s ? s.querySelector('h3') : r;
      n.classList.remove('rt-followed'); void n.offsetWidth; n.classList.add('rt-followed');
      setTimeout(() => n.classList.remove('rt-followed'), 1800);
    }
  });
}
export function numInput(id, get, onValue, opts = {}) {
  const inp = h('input', { id, type: 'text', inputmode: 'decimal', spellcheck: 'false', autocomplete: 'off', placeholder: opts.placeholder });
  const show = opts.fmt || fmtBox;
  // (its unit: given, or the one in its label or its name)
  const unit = () => inp.dataset.unit ?? labelUnit(inp.labels && inp.labels[0] ? inp.labels[0].textContent : inp.getAttribute('aria-label')), read = b => readEntry(inp.value, b, unit());
  inp._reads = true;
  const trail = [];                      // the steps made by hand from where it stood: { v before, up, text after }
  let put = '';                          // the text it was last given: still there, nothing has been typed
  // (a setting that a playing sweep moves reads to a hundredth of its steps, and in full once it stops)
  let had, moves = 0;
  const fill = () => {
    const v = get();
    moves = playing.size && !opts.fmt && isFinite(v - had) ? Math.max(moves, Math.abs(v - had)) : 0; had = v;
    inp.value = moves ? fmtStep(v, moves / 100) : show(v); put = inp.value; fitBox(inp);
  };
  inp._untyped = () => inp.value === put;
  // (a box still too narrow for its number: the whole of it on pointing at it)
  inp.addEventListener('pointerenter', () => { const cut = inp.scrollWidth > inp.clientWidth; if (cut) inp.title = inp.value; else if (inp._cut) inp.removeAttribute('title'); inp._cut = cut; });
  const tryValue = v => { if (opts.onTake) opts.onTake(); const r = onValue(v); return r === false ? 'That cannot be used here' : typeof r === 'string' ? r : ''; };
  // the entry finished: the box shows what is kept, and says why if that is not what was typed (v: the number typed)
  const finish = (why, v, at) => {
    fill(); inp._refused = !!why;
    const lim = why || opts.near ? '' : limitText(v, get(), opts.turn);
    boxNote(inp, why ? refusalText(why, inp.value) : lim && opts.limit && opts.limit(v) || lim, at);
  };
  // a double click picks the whole number (the browser's own leaves out a minus sign, or all but one side of the point)
  inp.addEventListener('dblclick', () => inp.select());
  // Alt with the up or down arrow steps the number (alone they go to the row above or below: panelSteps)
  inp.addEventListener('keydown', e => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault(); e.stopPropagation();
    const v = read().v, up = e.key === 'ArrowUp', last = trail[trail.length - 1];
    if (typeof v !== 'number' || inp.readOnly) return;
    // (a step the other way is the way back: 0, 1, 0)
    if (last && last.up !== up && last.text === inp.value) { trail.pop(); inp._step(last.v); return; }
    trail.push({ v, up }); inp._step(stepped(v, up)); trail[trail.length - 1].text = inp.value;
  });
  // Escape leaves the box (in a dialog it closes the dialog, as ever)
  inp.addEventListener('keydown', e => { if (e.key === 'Escape' && !inp.closest('dialog')) { e.preventDefault(); inp.blur(); } });
  // taken only once typed (Enter, or leaving the field): for a value that rebuilds the part, so
  // its first digit alone (the 1 of 12 branches) does not take effect on the way
  if (opts.commit) {
    // (opts.blank: what an emptied box means, where it means something)
    const take = () => whileTaking(() => {
      typedDone(inp);
      const at = inp.getBoundingClientRect(), v = read().v, q = read(opts.blank);
      let why = q.why || '';
      if (!why) {
        const before = snapshot(), ahead = future, names = namesWere(), rows = rowsWere(inp);
        why = tryValue(q.v); if (!why) namesFollow(names);
        if (why) { if (dropStep(before)) changed(true); }
        // (a step of onValue's own is the step; none for a value that comes to what was there, one held to its limit again)
        else { if (snapshot() === before) dropStep(before, ahead); else if (history[history.length - 1] !== before) checkpointWith(before); changed(true); rowsFollowed(rows); }
      }
      finish(why, v, at);
    });
    inp.addEventListener('change', take);
    inp.addEventListener('input', () => { boxNote(inp, ''); typedWaits(inp, take); });
    inp.addEventListener('blur', () => typedDone(inp));
    inp._step = v => { inp.value = fmtNum(v); inp.dispatchEvent(new Event('change')); inp.select(); };
    bindSync(inp, fill); inp.reread = fill;
    return inp;
  }
  // Typing is kept apart from the bench: each keystroke takes the value at once (the part holds it), and what the bench
  // does with it (the panel's readouts, the trace, the 3D view, the workers: changed) waits until the typing pauses
  // (EDIT_SETTLE ms), or Enter or leaving the box, so a key never waits on a slow bench. One Undo step an edit, as before.
  // A keystroke that leaves what cannot be read or used (the comma of 12,5) puts the value from before the edit back.
  // An entry with a unit is taken once finished (the m of "5 mm" is not metres), and one of a setting that takes long to
  // answer (opts.pause: a servo's, whose loop is solved again) once the typing has stopped that long: `wait` till then.
  let settle = 0, owed = false, edit = null;              // edit: { was, why, took, step, ahead } while one goes on
  const flush = () => { clearTimeout(settle); settle = 0; if (owed) { owed = false; changed(false); } };
  const owe = () => { owed = true; clearTimeout(settle); settle = setTimeout(flush, EDIT_SETTLE); };
  const takeBack = () => { if (edit.took) { edit.took = false; onValue(edit.was); owe(); } };
  const typed = now => whileTaking(() => {
    if (!edit) edit = { was: get(), why: '', took: false, wait: 0, step: null, ahead: null, names: namesWere(), rows: rowsWere(inp) };
    const q = read(opts.blank);
    clearTimeout(edit.wait); edit.wait = 0;
    // (the digits of "300 mV" are no volts: what they put on the bench on the way is taken back)
    if (!now && (q.unit || opts.pause)) { edit.why = ''; edit.wait = q.unit ? -1 : setTimeout(() => typed(true), opts.pause); if (q.unit) takeBack(); return; }
    edit.why = q.why || '';
    if (!edit.why) {
      const before = editing === inp ? null : snapshot(), ahead = future;
      edit.why = tryValue(q.v);
      if (!edit.why) {
        if (before !== null) { checkpointWith(before); editing = inp; edit.step = before; edit.ahead = ahead; }
        edit.took = true; owe();
        return;
      }
    }
    takeBack();
  });
  const done = () => whileTaking(() => {
    typedDone(inp);
    // (read first: the panel, drawn again in flush, writes over a box no longer typed in)
    if (edit && edit.wait) typed(true);
    const e = edit, at = inp.getBoundingClientRect(), v = read().v; edit = null;
    if (e && e.took && !e.why && namesFollow(e.names)) owed = true;
    flush(); endEdit();
    if (!e) return;
    // (refused, or come back to what was there, as one held to its limit again is: no step for it)
    const redraw = e.step !== null && (!!e.why || snapshot() === e.step) && dropStep(e.step, e.ahead);
    finish(e.why, v, at);
    if (redraw) changed(true); else if (e.took && !e.why) rowsFollowed(e.rows);
  });
  inp.addEventListener('input', () => { boxNote(inp, ''); typed(); typedWaits(inp, done); });
  inp.addEventListener('change', () => { if (!edit) typed(true); done(); });
  inp.addEventListener('blur', done);
  // (stepped by hand: an edit going on until the box is left, one Undo step. A whole number, which a tenth leaves as it was, by one)
  inp._step = v => {
    const was = get(), put1 = q => { inp.value = fmtNum(q); boxNote(inp, ''); typed(!opts.pause); typedWaits(inp, done); };
    put1(v); if (!opts.pause && edit.took && get() === was) put1(was + Math.sign(v - was));
    if (!opts.pause && !edit.why) inp.value = show(get());
    inp.select();
  };
  bindSync(inp, fill);
  return inp;
}

/* The click that takes up a number picks the whole of it, so what is typed next replaces it; a second click places the
   caret, and a drag across part of it picks that part, from the first press on. Every number box of the page: the panels',
   the tables', the sweeps', the designers' */
const isNumBox = n => !!n && n.tagName === 'INPUT' && (n.type === 'number' || (n.type === 'text' && /^(decimal|numeric)$/.test(n.inputMode)));
export function wireNumbers() {
  // a number typed with its unit in a box that is not one of numInput's (a designer's table, a scope's view in 3D): made the
  // plain number of that box before the box's own reading of it, and refused with why where the unit does not fit
  document.addEventListener('change', e => {
    const box = isNumBox(e.target) && e.target.type === 'text' && !e.target._reads ? e.target : null, t = box ? box.value.trim() : '';
    if (!t || isFinite(Number(t))) return;
    const u = labelUnit(box.labels && box.labels[0] ? box.labels[0].textContent : box.getAttribute('aria-label')), q = readQuantity(t, u);
    if (q && q.why) boxNote(box, refusalText(q.why)); else if (q && u) box.value = String(q.v);
  }, true);
  // (and what is typed in such a box is waiting till it is left)
  document.addEventListener('input', e => { const box = e.target; if (isNumBox(box) && !box._reads && !box.closest('dialog')) typedWaits(box, () => box.dispatchEvent(new Event('change', { bubbles: true }))); });
  for (const t of ['change', 'focusout']) document.addEventListener(t, e => typedDone(e.target));
  let press = null;                      // { box, fresh, x, y }: the last press of the pointer, on a number box or not
  document.addEventListener('pointerdown', e => {
    const box = isNumBox(e.target) ? e.target : null;
    press = { box, fresh: box !== document.activeElement, x: e.clientX, y: e.clientY };
    // (pressed again while the whole is picked: let go first, or a drag would carry the text away)
    if (box && !press.fresh && box.type === 'text' && box.value && box.selectionStart === 0 && box.selectionEnd === box.value.length) box.setSelectionRange(0, 0);
  }, true);
  document.addEventListener('click', e => {
    const box = isNumBox(e.target) ? e.target : null, p = press; press = null;
    if (!box || box.disabled || !p) return;
    // (clicked by its label: the press was not on the box)
    if (p.box !== box ? document.activeElement === box : p.fresh && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 4 && (box.type === 'number' || box.selectionStart === box.selectionEnd)) box.select();
  });
}

export const wavelengthLimit = v => (v > 1e6 ? 'Light runs from 100 nm to 1 mm here; beyond that is radio: use a horn from the RF parts' : '');
/* the label a panel gives a setting, with its unit ("Radius (mm)"), kept as its panel is drawn: the Sweeps dock names and
   units its rows by it (ui/sweeps-window.js) */
const SWEEP_LABELS = new Map();
export const panelSweepLabel = key => SWEEP_LABELS.get(key);
let openPanelSweep;
export function wirePanelSweeps(open) { openPanelSweep = open; }
/* An element parameter with its optional sweep button */
/* A number's input and its sweep button (∿): pressed, it sweeps the number over a range (if it is not swept yet) and
   opens the Sweeps dock under the bench at that sweep's row, where the whole of a sweep is edited and played
   (ui/sweeps-window.js). Lit while the number is swept. */
// (a radius too tight for its face, or a width, conic or offset that would make one so, is refused with the reason: reachRefused)
// where a part stands and faces: what Lock in place holds, against a number typed as against a drag
const POSE = new Set(['x', 'y', 'z', 'angle', 'tip', 'roll']);
function paramBits(label, el, path, opts, id) {
  const sweeps = el.sweeps || (el.sweeps = {});
  const sw = sweeps[path], key = sweepKey(el, path);
  // (a sweep of it playing or rendering stops: looked for first, as pausing redraws the panel)
  // (opts.scale(v): the unit a value reads best in, { unit, k: how many of the setting's own it is }; kept while the box is typed in)
  let S = null, inp0 = null;
  const scaled = v => { if (opts.scale && (!S || document.activeElement !== inp0)) { S = opts.scale(v); if (inp0) inp0.dataset.unit = S.unit; } return S ? +(v / S.k).toPrecision(12) : v; };
  const inp = numInput(id, () => (notKept(el, path) ? undefined : scaled(getPath(el, path))), v => { if (S) v = +(v * S.k).toPrecision(12); const no = (opts.refuse && opts.refuse(v)) || (el.locked && POSE.has(path) && lockedSays([el])) || reachRefused(el, path, v); if (no) return no; const H = opts.carry ? mateHold(el) : null; sweepTypedOver(el, path); setParam(el, path, v); mateFollow(H); },
    Object.assign({ turn: label.includes('\u00b0'), limit: path === 'wavelength' ? wavelengthLimit : null, pause: el.type === 'elec' && el.kind === 'servo' && !POSE.has(path) ? SERVO_PAUSE : 0 }, opts));
  inp0 = inp;
  if (S) inp.dataset.unit = S.unit;
  if (opts.scale) inp.addEventListener('blur', () => syncPanel());
  if (opts.unit) inp.dataset.unit = opts.unit;
  inp.dataset.path = path;                      // which setting it is (an exercise lets only some be changed: ui/challenge.js)
  const name = label.replace(/\s*\(.*\)$/, '');
  if (!opts.noSweep) SWEEP_LABELS.set(key, label);           // (the dock names its row, and its unit, by it)
  const tip = sw ? 'Edit the sweep of ' + name + ' (in the Sweeps panel under the bench)' : 'Sweep ' + name + ' over a range';
  const sweepIt = () => {
    const e = getEl(el.id) || el, S = e.sweeps || (e.sweeps = {});
    if (!S[path]) { checkpoint(); S[path] = Object.assign(sweepDefault(path, getPath(e, path), e), tourSweep(e, path)); changed(true); }
    openPanelSweep(key);
  };
  const toggle = opts.noSweep ? null : h('button', {
    class: 'rt-sweep-toggle' + (sw ? ' on' : ''), type: 'button', 'aria-pressed': sw ? 'true' : 'false', title: tip, 'aria-label': tip,
    // (out of the way of Tab, which goes from number to number: Shift+Enter in the box does the same)
    tabindex: '-1', onclick: sweepIt,
  }, '\u223f');
  if (toggle) {
    inp.setAttribute('aria-keyshortcuts', 'Shift+Enter');
    inp.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || !e.shiftKey) return;
      e.preventDefault(); e.stopPropagation();
      inp.blur();                                                // what was typed is taken first
      if (!inp._refused) sweepIt();
    });
  }
  return { inp, toggle, box: null, sw };
}
/* a number with no name row of its own (a table's cell: the lens's faces), named for a screen reader; its sweep's ∿ and
   controls given back to place */
export function paramCell(label, el, path, opts = {}) {
  const P = paramBits(label, el, path, opts, 'rtf' + (++fid));
  P.inp.setAttribute('aria-label', label);
  return P;
}
export function param(label, el, path, opts = {}) {
  const id = 'rtf' + (++fid);
  const P = paramBits(label, el, path, opts, id);
  const wrap = h('div', { class: 'rt-f' + (P.sw ? ' swept' : '') },
    h('div', { class: 'rt-lab' }, h('label', { for: id }, label), P.toggle), P.inp);
  if (P.box) wrap.append(P.box);
  return wrap;
}
/* A part's settings as a table: a row a setting, its name, its value, its unit and its sweep's \u223f each in a column of
   their own, under section rows. A value reads as plain text until it is pointed at or typed in; Enter takes it, and
   the up and down arrows go from row to row. rows: a string (a section's name), or
     { name, path, unit, opts, dflt, title }   a setting (dflt: its value on a new plain part: a row still at it is dimmed,
                                               so what has been set stands out)
     { name, read: () => text, unit, title }   a figure worked out from the settings, shown among them, not typed
     { name, choose: [[value, words]…], get, set, title }   a choice from a list
     { name, tick: () => on, set: on => …, title }          a setting that is on or off
     { name, text: () => words, set, placeholder, title }   words typed
     { name, num, set, unit, title }           a number worked back from other settings, which set changes
     { name, cell: node, title }               anything else beside its name; { node } anything across the whole row
   (null: no row; row(r): given a setting's row once made). The unit is in the label for a screen reader, out of sight. */
/* a table's row for a figure worked out from the settings ({ name, read: () => text, unit, title }): shown among them, in
   italics, not typed. read may give the figure with its unit, as "19.85 m": a unit that goes with the figure's size is
   shown in the unit's column. A panel built the older way puts one among its settings with this (tabulate keeps it). */
export function readRow(r) {
  const v = h('span', { class: 'rt-pt-val' }), u = h('span', { class: 'rt-pt-unit' }, r.unit || ''), row = h('div', { class: 'rt-pt-row derived', title: r.title }, h('span', { class: 'rt-pt-name' }, r.name), v, u, h('span'));
  bindSync(v, () => {
    const t = r.read(), m = r.unit || t === null || t === undefined ? null : /^(\S+) (\S+)$/.exec(String(t));
    sayText(v, m ? m[1] : t); if (!r.unit) sayText(u, m ? m[2] : '');
    setProp(row, 'hidden', t === null || t === undefined || t === '');
  });
  return row;
}
export function propTable(el, rows) {
  const T = h('div', { class: 'rt-pt' });
  for (const r of rows) {
    if (!r) continue;
    if (typeof r === 'string') { T.append(h('div', { class: 'rt-pt-sec' }, r)); continue; }
    if (r.read) { T.append(readRow(r)); continue; }
    if (r.node) { T.append(h('div', { class: 'rt-pt-wide' }, r.node)); continue; }
    // a number worked back from the settings and typed all the same (num: what it is now; set: takes one, or says why not)
    if (r.num) {
      const id = 'rtf' + (++fid), inp = numInput(id, r.num, r.set, Object.assign({ commit: true, near: true }, r.opts));
      T.append(h('div', { class: 'rt-pt-row', title: r.title }, h('label', { class: 'rt-pt-name', for: id }, r.name, r.unit ? h('span', { class: 'rt-sr' }, ' (' + r.unit + ')') : null), inp, h('span', { class: 'rt-pt-unit' }, r.unit || ''), h('span')));
      continue;
    }
    if (r.choose || r.tick || r.text || r.cell) {
      const id = 'rtf' + (++fid);
      let c;
      if (r.choose) { c = selectBox(r.choose, r.get, r.set, r.opts || {}); c.id = id; }
      else if (r.tick) { c = h('input', { id, type: 'checkbox' }); bindSync(c, () => { c.checked = !!r.tick(); }); c.addEventListener('change', () => { checkpoint(); r.set(c.checked); changed(true); }); }
      else if (r.text) {
        c = h('input', { id, type: 'text', spellcheck: 'false', autocomplete: 'off', placeholder: r.placeholder });
        c.addEventListener('input', () => { beginEdit(c); r.set(c.value); changed(false); }); c.addEventListener('change', endEdit); c.addEventListener('blur', endEdit);
        bindSync(c, () => { if (document.activeElement !== c) c.value = r.text(); });
      } else c = r.cell;
      const row = h('div', { class: 'rt-pt-row rt-pt-' + (r.choose ? 'choose' : r.tick ? 'tick' : r.text ? 'text' : 'cell'), title: r.title }, h('label', { class: 'rt-pt-name', for: r.cell ? r.cell.id || undefined : id }, r.name), c);
      if (r.row) r.row(row);
      T.append(row);
      continue;
    }
    const id = 'rtf' + (++fid), full = r.name + (r.unit ? ' (' + r.unit + ')' : '');
    const P = paramBits(full, el, r.path, Object.assign({ prefix: r.name }, r.opts), id);
    const row = h('div', { class: 'rt-pt-row' + (P.sw ? ' swept' : ''), title: r.title },
      h('label', { class: 'rt-pt-name', for: id, 'data-aside': r.aside }, r.name, r.unit ? h('span', { class: 'rt-sr' }, ' (' + r.unit + ')') : null),
      P.inp, h('span', { class: 'rt-pt-unit' }, r.unit || ''), P.toggle || h('span'));
    if (r.opts && r.opts.scale) bindSync(row, () => { sayText(row.querySelector('.rt-pt-unit'), P.inp.dataset.unit); sayText(row.querySelector('label .rt-sr'), ' (' + P.inp.dataset.unit + ')'); });
    if ('dflt' in r) bindSync(row, () => { const v = getPath(el, r.path); row.classList.toggle('dflt', v === r.dflt || (v === undefined || v === null || v === 0) && (r.dflt === null || r.dflt === 0)); });
    // a count that follows the bench's accuracy until it is typed in (r.auto: does it follow now; r.onEdit: it was typed)
    fitBox(P.inp);
    if (r.auto) bindSync(row, () => { row.classList.toggle('dflt', !!r.auto()); });
    if (r.onEdit) P.inp.addEventListener('change', () => { if (!P.inp._refused) { r.onEdit(); changed(true); } });
    if (r.row) r.row(row);
    T.append(row);
    if (P.box) T.append(h('div', { class: 'rt-pt-box' }, P.box));
  }
  return T;
}
/* Enter takes what was typed and stays in its box, nothing scrolled; the up and down arrows go from row to row down a
   panel, whichever of its tables they are in. What was typed is taken first, which may make the panel afresh (a focal
   length does): the box is then found again, by its setting and its place. */
export function enterStays(box) { box.blur(); if (box.isConnected) { box.focus({ preventScroll: true }); box.select(); } }
const STEP_BOXES = 'input[type="text"]:not(:disabled)', stepsHeld = new WeakSet();
function panelSteps(box) {
  if (stepsHeld.has(box)) return;
  stepsHeld.add(box);
  const boxes = row => [...box.querySelectorAll(row ? '.rt-pt-row > ' + STEP_BOXES : STEP_BOXES)].filter(i => i.offsetParent && !i.readOnly);
  const named = i => i.dataset.path || i.getAttribute('aria-label') || (i.labels && i.labels[0] ? i.labels[0].textContent : '');
  box.addEventListener('keydown', e => {
    const row = e.key !== 'Enter', from = e.target;
    if (row && e.key !== 'ArrowDown' && e.key !== 'ArrowUp' || e.defaultPrevented || e.isComposing || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!from.matches || !from.matches(row ? '.rt-pt-row > input' : 'input[inputmode="decimal"], .rt-pt-row > input') || from.closest('.rt-readout')) return;
    const all = boxes(row), k = all.indexOf(from) + (!row ? 0 : e.key === 'ArrowUp' ? -1 : 1), to = all[k];
    if (k < 0 || !to) return;
    e.preventDefault();
    const name = named(to);
    from.blur();
    const now = to.isConnected ? null : boxes(row), next = !now ? to : now.filter(i => named(i) === name).sort((a, b) => Math.abs(now.indexOf(a) - k) - Math.abs(now.indexOf(b) - k))[0] || now[k];
    if (next) { next.focus(row ? undefined : { preventScroll: true }); next.select(); }
  });
}
/* Which parts' panels are tables: every free-space part (and an imported body), every fibre component, every circuit
   block and every part of a photonic chip. */
export const tablePart = el => !!el && (el.type === 'stl' || el.type === 'fcomp' || el.type === 'elec' || el.type === 'pic' || FREE_PARTS.includes(PARTS[el.type]));
/* A panel built the older way (param, selectField, textField and ticks in rt-rows and grid2) made a table as it stands:
   each list of settings becomes a table and each setting a row of it, in place and with what it is made of kept (its
   label, its box, its sweep's \u223f and controls), so nothing that finds a setting by its label or its row loses it. A
   label's unit, "(mm)", goes to the unit's column (and stays in the label out of sight); a setting still at a new
   part's value is dimmed. What is not a setting (a note, a button, a pair of boxes) runs across the table. A part's
   module can still build its tables itself (propTable), where it wants figures worked out among its settings. */
const UNIT_IN_LABEL = /^(.*\S)\s*\((per [^()\s]{1,5}|[^()\s]{1,7})\)$/;
function tabulate(root, el) {
  let fresh = null;
  try { fresh = normElementBase(Object.assign({ type: el.type, name: 'x' }, el.type === 'fcomp' || el.type === 'elec' || el.type === 'pic' ? { kind: el.kind } : null)); } catch (err) { fresh = null; }
  const same = (a, b) => a === b || (a === undefined || a === null || a === 0 || a === '') && (b === undefined || b === null || b === 0 || b === '');
  // a name with an aside in brackets ("Split in four (reads right less left, top less bottom)") shows its name alone,
  // the whole of it in its tooltip; its words are kept, out of sight, for a screen reader and for what finds it by them
  const shorten = (lab, at) => {
    const t = lab.textContent.trim(), a = /^(.*\S)\s*\(([^()]*\s[^()]*|[^()]{8,})\)$/.exec(t);
    if (!a || lab.children.length > (lab === at && lab.matches('.rt-check') ? 1 : 0)) return;
    at.dataset.short = a[1]; if (!at.title) at.title = t;
  };
  const tick = f => { f.classList.add('rt-pt-row', 'rt-pt-tick'); shorten(f, f); };
  const row = f => {
    if (f.classList.contains('rt-pt-row')) return;            // (a row already: a worked-out figure, readRow)
    if (f.matches('label.rt-check')) { if (f.querySelectorAll('input').length === 1) tick(f); else f.classList.add('rt-pt-wide'); return; }
    const lab = f.matches('.rt-f') ? f.querySelector(':scope > .rt-lab > label, :scope > label') : null, ctl = lab ? f.querySelector(':scope > input, :scope > select') : null;
    if (!lab || !ctl || f.classList.contains('rt-pair') || f.classList.contains('rt-pgridf') || f.querySelectorAll(':scope > input, :scope > select').length !== 1) { f.classList.add('rt-pt-wide'); return; }
    f.classList.remove('wide', 'rt-fstack');
    f.classList.add('rt-pt-row');
    lab.classList.add('rt-pt-name');
    if (ctl.tagName === 'SELECT') { f.classList.add('rt-pt-choose'); shorten(lab, lab); return; }
    if (ctl.type === 'checkbox') { f.classList.add('rt-pt-tick'); return; }
    if (ctl.type !== 'text') { f.classList.add('rt-pt-cell'); return; }
    // (a unit with words after it, "Open (% of cycle)": the unit to its column, the whole in the tooltip)
    // (and a unit with a note after it, "Time span (s; 0: auto)")
    const lone = lab.childNodes.length === 1 && lab.firstChild.nodeType === 3, w = lone ? /^(.*\S)\s*\(([%\u00b0]) [^()]+\)$/.exec(lab.textContent) || /^(.*\S)\s*\(([^();\s]{1,7});\s[^()]+\)$/.exec(lab.textContent) : null;
    if (w && !f.title) f.title = lab.textContent;
    const m = w || (lone ? UNIT_IN_LABEL.exec(lab.textContent) : null);
    if (ctl.inputMode === 'decimal') fitBox(ctl);
    if (!ctl.dataset.path && !m) { f.classList.add('rt-pt-text'); shorten(lab, lab); return; }
    if (m) { const whole = lab.textContent; sayText(lab, m[1]); lab.append(h('span', { class: 'rt-sr' }, whole.slice(m[1].length))); }
    f.append(h('span', { class: 'rt-pt-unit' }, m ? m[2] : ''));
    if (!m) shorten(lab, lab);
    if (fresh && ctl.dataset.path) bindSync(f, () => { let d; try { d = getPath(fresh, ctl.dataset.path); } catch (err) { d = NaN; } f.classList.toggle('dflt', same(getPath(el, ctl.dataset.path), d)); });
  };
  for (const box of [...root.querySelectorAll('.rt-rows, .rt-pgrid2')]) {
    if (box.closest('.rt-pt, .rt-sweep, .rt-readout, table') || box.parentElement.closest('.rt-f')) continue;
    box.classList.remove('rt-rows', 'rt-pgrid2'); box.classList.add('rt-pt'); box.removeAttribute('style');
    for (const f of [...box.children]) row(f);
  }
  // a tick on its own in the panel: a table of one row
  for (const c of [...root.querySelectorAll(':scope > label.rt-check')]) { const t = h('div', { class: 'rt-pt' }); c.replaceWith(t); t.append(c); c.removeAttribute('style'); row(c); }
}
/* a grid of numbers three to a row, each with its name over it (and its sweep's ∿ beside the name): the Position section's X, Y, Z and Angle, Tip, Roll. items: [path, label] or null
   (an empty cell); the open sweeps' controls follow the grid */
function paramGrid(el, items, opts = {}, cells = []) {        // cells: filled with each number's cell, in order (null for an empty one)
  const grid = h('div', { class: 'rt-pgrid' }), boxes = [];
  for (const it of items) {
    if (!it) { grid.append(h('span')); cells.push(null); continue; }
    const [path, label] = it, id = 'rtf' + (++fid);
    const P = paramBits(label, el, path, Object.assign({ prefix: label.replace(/\s*\(.*\)$/, '') }, opts), id);
    const cell = h('div', { class: 'rt-pcell' + (P.sw ? ' swept' : '') }, h('div', { class: 'rt-plab' }, h('label', { for: id }, label), P.toggle || null), P.inp);
    grid.append(cell); cells.push(cell);
    if (P.box) boxes.push(P.box);
  }
  return h('div', { class: 'rt-f rt-pgridf' }, grid, ...boxes);
}
/* what a part's Angle means, for the line under it: the way it points, by kind */
const ANGLE_MEANS = { particle: 'the way a rod’s or spheroid’s axis points on the bench', source: 'the way its light leaves', lens: 'the way its optical axis points', mirror: 'the way its reflecting face points', grating: 'the way its grooved face points',
  screen: 'the way its face points, towards the light', detector: 'the way its face points, towards the light', spectrometer: 'the way its entrance faces, towards the light', ccd: 'the way its face points, towards the light', fibre: 'the way its end faces, towards the light',
  isolator: 'the way light passes forward', faraday: 'the way its magnetic field points', cube: 'turns it about its centre', prism: 'turns it about its centre (an equilateral\u2019s apex points this way)',
  stl: 'turns it about its centre', draw: 'turns it about its x, y', fcomp: 'turns it about its centre', pic: 'turns it about its centre', elec: 'turns it about its centre' };
const angleMeans = el => el.type === 'source' && el.lamp ? (el.lampFlat ? 'the way its first ray goes' : 'the way a lying cylinder points') : ANGLE_MEANS[el.type] || 'its normal: 0 or 180 for light along x';
/* a sweep's play button */
export function sweepPlay(el, path, label, icon) {      // (icon: a small one, a triangle or two bars, for a list's row)
  const btn = h('button', { class: 'rt-play' + (icon ? ' rt-play-icon' : ''), type: 'button' });
  const rendering = () => !!sweepJob && sweepJob.list.some(([e, p]) => e === el && p === path);
  // while it plays (the field still filling in), Pause: it stops the sweep and the render; rendering before it plays, Cancel
  btn.addEventListener('click', () => isPlaying(el, path) ? pauseByHand(el, path) : rendering() ? sweepJob.cancel() : play(el, path));
  bindSync(btn, () => {
    const on = isPlaying(el, path);
    sayText(btn, icon ? (on ? '\u275a\u275a' : rendering() ? '\u00d7' : '\u25b6') : on ? 'Pause' : rendering() ? 'Cancel' : 'Play');
    if (icon) btn.title = on ? 'Pause' : rendering() ? 'Cancel' : 'Play';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', (on ? 'Pause ' : 'Play ') + label + ' sweep');
  });
  return btn;
}
export function textField(label, get, set, opts = {}) {
  const id = 'rtf' + (++fid);
  const inp = h('input', { id, type: 'text', spellcheck: 'false', autocomplete: 'off', placeholder: opts.placeholder });
  inp.addEventListener('input', () => { beginEdit(inp); set(inp.value); changed(false); });
  inp.addEventListener('change', endEdit);
  inp.addEventListener('blur', endEdit);
  bindSync(inp, () => { inp.value = get(); });
  return h('div', { class: 'rt-f' + (opts.wide ? ' wide' : '') }, h('label', { for: id }, label), inp);
}
/* a laser's coherence: the choice of three, and the fields that go with it */
const setSpectrum = (el, v) => {
  const V = vs(el);
  if (el.cmode === 'line') V.lineCoh = el.coh;
  if (v === 'line' && el.cmode !== 'line') el.coh = V.lineCoh > 0 ? V.lineCoh : 300;
  el.cmode = v; syncLine(el);
};
/* (the same as rows of a table: propTable) */
export const coherenceRows = el => [
  el.led ? null : { name: 'Spectrum', choose: [['single', 'One frequency'], ['line', 'A spectral line'], ['broad', 'Broadband']], get: () => el.cmode, set: v => setSpectrum(el, v) },
  el.cmode === 'line' ? { name: 'Coherence length', path: 'coh', unit: 'mm' } : null,
  el.cmode === 'line' ? { name: 'Line shape', choose: [['lorentz', 'Lorentzian'], ['gauss', 'Gaussian']], get: () => el.lineshape, set: v => { el.lineshape = v; } } : null,
  el.cmode === 'broad' ? { name: 'Bandwidth', path: 'bw', unit: 'nm' } : null];
export function coherenceFields(el, rows) {
  if (!el.led) rows.append(selectField('Spectrum', [['single', 'One frequency'], ['line', 'A spectral line'], ['broad', 'Broadband']], () => el.cmode, v => setSpectrum(el, v), { wide: true }));
  if (el.cmode === 'line') rows.append(param('Coherence length (mm)', el, 'coh'),
    selectField('Line shape', [['lorentz', 'Lorentzian'], ['gauss', 'Gaussian']], () => el.lineshape, v => { el.lineshape = v; }, { wide: true }));
  if (el.cmode === 'broad') rows.append(param('Bandwidth (nm)', el, 'bw'));
}
export function coherenceNote(el) {
  if (el.cmode === 'single' || !(el.coh > 0)) return 'A single frequency: every path of this source interferes in full, however long. Separate sources never interfere.';
  const dnu = 299792458e3 / el.coh, dl = el.wavelength * el.wavelength * 1e-6 / el.coh;
  if (el.cmode === 'broad') return 'Broadband: ' + (+dl.toPrecision(3)) + ' nm wide (FWHM, Gaussian), a coherence length of ' + fmtLen(el.coh) + ', ' +
    (+(el.coh / (el.wavelength * 1e-6)).toPrecision(2)) + ' wavelengths. Its own light adds as powers, but for paths equal to within about that (white-light fringes, at a balanced interferometer), ' +
    'and a cavity passes its average over the band. In fibre its band is followed in slices, so filters, WDMs and Bragg gratings there shape it (a spectrum analyser shows it); in free space, lenses, gratings and filters see its centre wavelength. Separate sources never interfere.';
  return 'Linewidth ' + fmtHz(dnu) + ' (' + (dl >= 0.1 ? +dl.toPrecision(3) + ' nm' : +(1000 * dl).toPrecision(3) + ' pm') + ', FWHM). ' +
    'Two paths of this source a distance \u0394L apart interfere with fringe contrast ' + (el.lineshape === 'gauss' ? 'exp(\u2212(\u03c0\u0394L/Lc)\u00b2/4 ln 2)' : 'exp(\u2212\u03c0|\u0394L|/Lc)') +
    ', Lc = c/\u0394\u03bd; a cavity builds up the average of its response over the line. Separate sources never interfere.';
}
export function selectField(label, options, get, set, opts = {}) {
  const sel = selectBox(options, get, set, opts);
  return h('div', { class: 'rt-f' + (opts.wide ? ' wide' : '') }, h('label', { for: sel.id }, label), sel);
}
/* the list alone (a table's cell), its name given as aria-label in opts.aria */
export function selectBox(options, get, set, opts = {}) {
  const sel = h('select', { id: 'rtf' + (++fid) });
  if (opts.aria) sel.setAttribute('aria-label', opts.aria);
  for (const [v, t] of options) sel.append(h('option', { value: v }, t));
  sel.value = get();
  sel.addEventListener('change', () => {
    // (a choice that asks elsewhere first changes nothing yet: the list goes back to what stands, and what comes is its own step of Undo)
    if (opts.asks && opts.asks(sel.value)) { const v = sel.value; sel.value = get(); set(v); return; }
    checkpoint(); const names = namesWere(), rows = rowsWere(sel); set(sel.value); namesFollow(names); changed(opts.rebuild !== false); rowsFollowed(rows);
  });
  return sel;
}

/* a link's way across the bench (a fibre, wire or waveguide): curved, or square as in a schematic (render.js
   squarePts); changed, it starts afresh, its own corners or bends let go */
export function routeField(F) {
  return selectField('Route', [['curved', 'Curved'], ['square', 'Square (as in a schematic)']], () => F.route === 'square' ? 'square' : 'curved',
    v => { if (v === 'square') F.route = 'square'; else delete F.route; F.path = []; delete F.ta; delete F.tb; }, { wide: true });
}
export const syncPanel = () => asOne(syncNow);
function syncNow() {
  // skip the input the person is typing in or dragging; buttons always refresh
  // (the Bench panel too: its list of sweeps has their play buttons)
  for (const box of new Set([mainPanel, benchBox, ...pinBoxes.values(), document.getElementById('swPlayList'), document.getElementById('swDriveList')])) if (box)
    for (const r of box._refs || []) if (document.activeElement !== r.node || r.node.tagName === 'BUTTON') r.sync();
  syncedTrace = lastTrace;
  readoutsTraced();                      // (a sweep's step is traced before its panels are synced: the Readout with them, not a frame later)
}
/* A change syncs the panels at once, and the bench is traced only as it is next drawn: what a panel shows of the light (the
   line under a part's name, its readout tabs' greying, its plots) is brought up to that trace here, with the Readout
   (updateReadouts, after every drawing). Nothing to do while the trace is the one the panels already show, and the boxes
   typed in are left alone: no trace changes a setting. */
let syncedTrace = null;
const TYPED = new Set(['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON']);
export function syncTraced() {
  if (syncedTrace === lastTrace) return;
  for (const box of new Set([mainPanel, benchBox, ...pinBoxes.values()]))
    if (box && box.style.display !== 'none') for (const r of box._refs || []) if (!TYPED.has(r.node.tagName)) r.sync();
  syncedTrace = lastTrace;
}

const PADLOCK_SVG = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><rect x="3" y="7" width="10" height="7.5" rx="1.2" fill="currentColor"/><path d="M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
const UNPADLOCK_SVG = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><rect x="3" y="7" width="10" height="7.5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5.2 7V5a2.8 2.8 0 0 1 5.5-.7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
const PIN_SVG = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M10.2 1.6 14.4 5.8 12.6 6.4 9.9 9.1 10.3 12.1 9.1 13.3 6.3 10.5 2.6 14.2 1.8 13.4 5.5 9.7 2.7 6.9 3.9 5.7 6.9 6.1 9.6 3.4Z" fill="currentColor"/></svg>';
// the Bench panel pins as an element does, under an id no element can have
export const BENCH_PIN = '#bench';
export const pinOk = id => id === BENCH_PIN || !!getEl(id);
export function togglePin(el) { togglePinId(el.id); }
function togglePinId(id) {
  if (pins.includes(id)) pins = pins.filter(p => p !== id);
  else pins.unshift(id);                        // the newest pin sits next to the main panel
  renderPanel();
}
/* the pin button and, on a pinned panel, its title's click (to select) and drag (to reorder) */
export function pinTitle(title, id, onSelect) {
  const pinned = pins.includes(id);
  const pinBtn = h('button', { class: 'rt-pin' + (pinned ? ' on' : ''), type: 'button', 'aria-pressed': pinned ? 'true' : 'false',
    title: pinned ? 'Unpin: let this panel close when something else is selected' : 'Pin: keep this panel open while you select other things',
    onclick: () => togglePinId(id) });
  pinBtn.innerHTML = PIN_SVG;
  // and closed: a pinned panel is unpinned; the main one goes, the selection with it, until
  // something is selected again (or View › Side panels). On a wide screen the Bench panel's
  // × is not shown: the tab on the bench's left edge (sideTab) closes it
  const host = panel, main = host === mainPanel || host === benchBox;
  const closeBtn = h('button', { class: 'rt-pin rt-close' + (main ? ' rt-mainclose' : '') + (main && id === BENCH_PIN ? ' rt-benchclose' : ''), type: 'button', title: main ? 'Close this panel' : 'Close: unpin this panel',
    'aria-label': main ? 'Close the panel' : 'Close this pinned panel',
    onclick: () => {
      if (!main) { togglePinId(id); return; }
      if (host === benchBox || id === BENCH_PIN) { panelClosed = true; xClosed = null; renderPanel(); requestRender(); return; }
      xClosed = selection().map(e => e.id); selectOne(null); setSelFibreId(null); if (phoneSheet()) panelClosed = true; renderPanel(); requestRender();
    } }, '\u00d7');
  // on a phone the main panel is a sheet over the bench's lower part: this makes it taller, or shorter again
  const sheetBtn = main ? h('button', { class: 'rt-pin rt-sheetbtn', type: 'button', 'aria-pressed': sheetTall ? 'true' : 'false',
    'aria-label': sheetTall ? 'Make the panel shorter' : 'Make the panel taller', title: sheetTall ? 'Shorter: more of the bench' : 'Taller: more of the panel',
    onclick: () => { sheetTall = !sheetTall; mainPanel.classList.toggle('rt-tall', sheetTall); renderPanel(); } }, sheetTall ? '\u2193' : '\u2191') : null;
  title.append(...[host === benchBox ? null : pinBtn, sheetBtn, closeBtn].filter(Boolean));
  if (panel !== mainPanel && panel !== benchBox) {
    const box = panel;                          // the panel being built now (panel is reassigned after)
    title.addEventListener('click', e => { if (e.target.closest('.rt-pin') || title._dragged) { title._dragged = false; return; } onSelect(); });   // (the close button is an .rt-pin too)
    title.addEventListener('pointerdown', e => dragPinned(e, title, box, id));
  }
}
/* slide boxes from where they were to where they now are (they have moved in the page) */
function slideFrom(before, skip) {
  for (const [b, r0] of before) {
    if (b === skip) continue;
    const r1 = b.getBoundingClientRect(), dx = r0.left - r1.left, dy = r0.top - r1.top;
    if (!dx && !dy) continue;
    b.style.transition = 'none'; b.style.transform = `translate(${dx}px, ${dy}px)`;
    b.getBoundingClientRect();                  // take that as the start
    b.style.transition = 'transform 180ms ease'; b.style.transform = '';
  }
}
/* A pinned panel dragged by its title to another place among the pinned panels: it moves as
   the pointer passes the middle of its neighbours, and a drag of a few pixels is not a click */
function dragPinned(e, title, box, id) {
  if (e.button !== 0 || e.target.closest('.rt-pin')) return;
  e.preventDefault();                           // no text selection as it is dragged
  const x0 = e.clientX, y0 = e.clientY, vertical = window.innerWidth <= 960;
  const r0 = box.getBoundingClientRect(), gx = x0 - r0.left, gy = y0 - r0.top;
  let moving = false;
  // the dragged box follows the pointer from wherever it now sits in the row
  const follow = ev => {
    box.style.transition = 'none'; box.style.transform = '';
    const r = box.getBoundingClientRect();
    box.style.transform = vertical ? `translateY(${ev.clientY - gy - r.top}px)` : `translateX(${ev.clientX - gx - r.left}px)`;
  };
  const move = ev => {
    if (!moving) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return; moving = true; box.classList.add('moving'); const ws = window.getSelection(); if (ws) ws.removeAllRanges(); }
    const others = pins.filter(p => p !== id), boxes = others.map(p => pinBoxes.get(p));
    let k = 0;
    boxes.forEach((b, n) => { const r = b.getBoundingClientRect(); if (vertical ? ev.clientY > r.top + r.height / 2 : ev.clientX > r.left + r.width / 2) k = n + 1; });
    const next = [...others.slice(0, k), id, ...others.slice(k)];
    if (next.join() !== pins.join()) {
      // move the boxes, keeping where each was scrolled to, and slide the others into place
      const sc = new Map([...pinBoxes].map(([p, b]) => [p, b.scrollTop]));
      const before = new Map(boxes.map(b => [b, b.getBoundingClientRect()]));
      pins = next;
      let after = mainPanel;
      for (const p of pins) { const b = pinBoxes.get(p); if (after.nextElementSibling !== b) after.after(b); after = b; }
      for (const [p, b] of pinBoxes) if (b.scrollTop !== sc.get(p)) b.scrollTop = sc.get(p);
      slideFrom(before, box);
    }
    follow(ev);
  };
  const up = () => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    if (!moving) return;
    title._dragged = true; setTimeout(() => { title._dragged = false; }, 0);
    // and it settles into its place
    box.style.transition = 'transform 180ms ease'; box.style.transform = '';
    setTimeout(() => { box.classList.remove('moving'); box.style.transition = ''; renderPanel(); }, 190);
  };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
}
/* The main panel shows the selection, unless that is already pinned; pinned panels follow
   it to the right, newest first */
// the main panel closed with its ×; the tool opens with it open on the Bench panel (its settings, its parts), but on a
// phone, where it would be a sheet over the bench
export let panelClosed = !TEST_MODE && typeof matchMedia === 'function' && matchMedia('(max-width: 760px), (max-width: 960px) and (pointer: coarse), (max-height: 520px) and (pointer: coarse)').matches;
/* a phone: the panel is a sheet over the bottom of the bench (style.css), short unless made tall */
let sheetTall = false, sheetFor = null;
let mainFor = '';                          // what the main panel was last drawn for (pickKey)
export const phoneSheet = () => typeof matchMedia === 'function' && matchMedia('(max-width: 760px), (max-width: 960px) and (pointer: coarse), (max-height: 520px) and (pointer: coarse)').matches;
/* a window with room for one panel beside the bench, 330 px, and not for two (a laptop 1024 px wide: the bench between them
   had 355 px, its parts bar on four rows over it): the selection's takes the Bench panel's place */
const oneColumn = () => typeof innerWidth === 'number' && innerWidth < 1100;
/* something just selected on a phone: if the sheet would cover it, the view moves it up into the bench left showing */
function sheetReveal(el) {
  if (!el || !phoneSheet() || el.x === undefined || document.getElementById('coach')) return;      // (a tour keeps its own parts clear of the sheet and its card, tourCardPlace)
  const top = H * (sheetTall ? 0.08 : 0.5), y = sy(el.y);
  if (y > top - 24) V().cy -= (y - top * 0.5) / V().scale;      // (the bench's y is up the screen)
}
/* (a part put somewhere after it was selected, a drop: shown above the sheet where it now is) */
export const sheetShows = el => sheetReveal(el);
/* The side panels' columns: 330 px each, or as wide as an edge was dragged to (kept in this browser), never so wide that the
   bench between them has under 360 px. bench, right: whether the Bench panel is out, and how many are on the right */
const PANEL_W = 330, PANEL_KEY = appStoreKey('jek-panel-widths');
let panelWas = null, columnsNow = null;
function panelWidths() {
  if (!panelWas) { try { panelWas = JSON.parse(localStorage.getItem(PANEL_KEY) || '{}') || {}; } catch (err) { panelWas = {}; } }
  return panelWas;
}
function panelColumns(grid, phone, bench, right) {
  columnsNow = { grid, phone, bench, right };
  const W = panelWidths(), all = grid.clientWidth || 0, ask = k => Math.max(PANEL_W, +W[k] || PANEL_W);
  let b = bench ? ask('bench') : 0, r = right ? ask('part') : 0;
  // (no room for both as asked: what is over the usual width is given up, the Bench panel's first)
  const over = () => b + r * right - (all - 360);
  if (over() > 0 && b) b = Math.max(PANEL_W, b - over());
  if (over() > 0 && r) r = Math.max(PANEL_W, r - over() / right);
  b = Math.round(b); r = Math.floor(r);
  grid.style.gridTemplateColumns = phone ? '' : (b ? b + 'px ' : '') + 'minmax(240px, 1fr)' + (r ? ' repeat(' + right + ', ' + r + 'px)' : '');
  const bg = document.getElementById('benchGrip'), pg = document.getElementById('panelGrip');
  bg.hidden = phone || !b; bg.style.left = b + 'px';
  pg.hidden = phone || !r; pg.style.right = r * right + 'px';
}
export function wirePanelGrips() {
  const keep = () => { try { localStorage.setItem(PANEL_KEY, JSON.stringify(panelWidths())); } catch (err) { /* private window: not kept */ } };
  const put = (k, w) => { panelWidths()[k] = Math.max(PANEL_W, Math.min(900, Math.round(w))); const C = columnsNow; if (C) panelColumns(C.grid, C.phone, C.bench, C.right); };
  for (const [id, k, way] of [['benchGrip', 'bench', 1], ['panelGrip', 'part', -1]]) {
    const grip = document.getElementById(id), now = () => (k === 'bench' ? parseFloat(grip.style.left) : parseFloat(grip.style.right) / Math.max(1, columnsNow.right));
    // (the plots in a panel are drawn at the width it has: again once the edge is let go)
    const done = () => { panelWidths()[k] = now(); keep(); renderPanel(); };
    grip.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault(); grip.setPointerCapture(e.pointerId);
      const x0 = e.clientX, w0 = now(), n = k === 'bench' ? 1 : Math.max(1, columnsNow.right);
      const move = ev => put(k, w0 + way * (ev.clientX - x0) / n);
      const up = () => { grip.removeEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel']) grip.removeEventListener(t, up); done(); };
      grip.addEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel']) grip.addEventListener(t, up);
    });
    grip.addEventListener('dblclick', () => { put(k, PANEL_W); done(); });
    grip.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault(); e.stopPropagation(); put(k, now() + way * (e.key === 'ArrowRight' ? 24 : -24)); done();
    });
  }
  window.addEventListener('resize', () => { const C = columnsNow; if (C) panelColumns(C.grid, phoneSheet(), C.bench, C.right); });
}
export function setPanelClosed(v) { if (!v) hidBy = null; return (panelClosed = v); }
/* View › Side panels, ticked while a panel is out: it puts them all away (the Bench panel, the selection's, the pinned ones),
   the selection kept, and brings back what it put away, or what a × closed last. They stay away, whatever is picked, till
   they are asked for: here, by Show panels on the bench, the tab on its left edge, a menu item for what is in one, a tour,
   or another bench opened (panelsAsked). On a phone a part newly picked brings its sheet, as after a × */
let hidBy = null, xClosed = null;         // hidBy: { pick (a phone's), bench }, while View has them put away; xClosed: what a × closed, a selection's ids or null
const pickKey = () => selection().map(e => e.id).join() + '|' + (selFibreId || '') + '|' + (selectedId || '');
/* whose panel is on show: a mounted optic's is the optic's, whichever holder it is in (choosing one changes the bodies picked with it) */
const panelOf = () => { const l = selection(), H = l.length > 1 ? heldWhole(l) : null; return H || (l.length === 1 && !selFibreId) ? (H ? H.optic : l[0]).id : pickKey(); };
const panelsOut = () => [mainPanel, benchBox, ...pinBoxes.values()].some(b => b.isConnected && b.style.display !== 'none');
/* they are to be on show again, if View put them away (true: they were; whoever asks draws them) */
export function panelsAsked() { if (!hidBy) return false; panelClosed = !hidBy.bench; hidBy = null; return true; }
export const panelsAway = () => hidBy;
export function panelsPut(away) { hidBy = away; if (away) panelClosed = true; }
export function panelsToggle() {
  if (panelsOut()) { hidBy = { pick: pickKey(), bench: !panelClosed }; panelClosed = true; }
  else if (hidBy) { panelClosed = !hidBy.bench && !!(selected() || selFibre() || pins.length); if (phoneSheet()) panelClosed = false; hidBy = null; }
  else {
    const back = (xClosed || []).map(getEl).filter(e => e && onTab(e)); xClosed = null;
    if (back.length) setSelection(back); else panelClosed = false;
  }
  renderPanel(); requestRender();
}
/* a right click's menu is open: a part it picked has its panel come out once the menu is gone, so that nothing on the
   bench moves under it */
let menuHolds = false, dragHolds = false;
export function panelWaits(on) { const was = menuHolds; menuHolds = on; if (was && !on) { renderPanel(); requestRender(); } }
/* the same, for the choosing (fn) before the menu is there: where that fails no menu comes to end the wait, so it ends now */
export function heldPicking(fn) { menuHolds = true; let done = false; try { fn(); done = true; } finally { if (!done) menuHolds = false; } }
/* with a panel pinned, a part pressed on has its own panel come out when the button is let go: it is a second one, and a
   part being dragged would go under it. (on: the press; the click that follows opens it, as a drag's end does) */
export function panelHeld(on) { const was = dragHolds; dragHolds = on && pins.length > 0 && mainPanel.style.display === 'none'; if (was && !on) { renderPanel(); requestRender(); } }
export function renderPanel() {
  pins = pins.filter(pinOk);
  for (const [id, box] of pinBoxes) if (!pins.includes(id)) { box.remove(); pinBoxes.delete(id); }
  // a pinned panel keeps its place in its own content while the selection moves around it:
  // read every scroll before anything is rebuilt or moved, since a box taken out of the
  // page, even to go straight back, comes back scrolled to the top
  const scrolls = new Map([...pinBoxes].map(([id, box]) => [id, box._hold != null ? box._hold : box.scrollTop]));
  const benchScroll = benchBox.scrollTop;
  // (a suppressed part chosen in the parts list: its panel says so, with Unsuppress)
  const sel = selected() || suppressedPart(selectedId), picked = !!(sel || selFibre()), phone = phoneSheet();
  // On a wide screen the Bench panel is a column of its own on the left, brought out and put away by the tab on the
  // bench's left edge alone; a selection's panel opens on the right, and closes when it is put down. On a phone one
  // sheet from below shows either: the selection's, or (nothing selected, the tab pulled) the bench's
  if (phone && picked) panelClosed = true;
  if (hidBy && phone && picked && pickKey() !== hidBy.pick) hidBy = null;
  const benchPinned = pins.includes(BENCH_PIN);
  const benchShows = !hidBy && !phone && !panelClosed && !benchPinned && !(picked && oneColumn() && !menuHolds && !dragHolds);
  const waits = (menuHolds || dragHolds) && picked && !phone && mainPanel.style.display === 'none';
  const mainShows = !hidBy && !waits && (picked ? !(sel && pins.includes(sel.id)) : phone && !panelClosed && !benchPinned);
  const opens = mainShows && mainPanel.style.display === 'none';
  benchBox.style.display = benchShows ? '' : 'none';
  mainPanel.style.display = mainShows ? '' : 'none';
  // the columns first, so plots drawn below measure the width they will actually have
  const grid = mainPanel.parentElement, right = (mainShows ? 1 : 0) + (hidBy ? 0 : pins.length);
  grid.style.setProperty('--rt-cols', String(Math.max(1, right)));
  grid.classList.toggle('rt-nopanel', !right && !benchShows);          // the bench across the whole width
  panelColumns(grid, phone, benchShows, right);
  if (benchShows) { renderInto(benchBox, null); holdScroll(benchBox, benchScroll); }
  // (another part's panel starts at its top; the same one's keeps its place)
  const now = panelOf();
  if (now !== mainFor) { mainFor = now; mainPanel._hold = null; mainPanel.scrollTop = 0; }
  if (mainShows) renderInto(mainPanel, sel);
  mainPanel.classList.toggle('rt-tall', sheetTall);
  // newly selected on a phone: kept clear of the sheet
  if (sel && sel.id !== sheetFor && mainShows) { sheetReveal(sel); if (opens && !phone) showBesidePanel(selection().length ? selection().map(e => e.id) : [sel.id]); requestRender(); }
  if (!waits) sheetFor = sel ? sel.id : null;
  let after = mainPanel;
  for (const id of pins) {
    let box = pinBoxes.get(id);
    if (!box) { box = h('aside', { class: 'rt-panel rt-pinned', 'aria-label': 'Pinned properties' }); pinBoxes.set(id, box); }
    if (after.nextElementSibling !== box) after.after(box);
    after = box; box.style.display = hidBy ? 'none' : '';
    box.classList.toggle('current', sel ? sel.id === id : id === BENCH_PIN && !selFibre());
    renderInto(box, getEl(id));
    if (scrolls.has(id)) holdScroll(box, scrolls.get(id));
  }
  stackLongSelects(document);
  updateReadouts();
  try { drawBarShown(); } catch (err) { /* the bench's bars are not made yet */ }
  // the tab on the bench's left edge, the Bench panel's alone: pointing out (bring it out) or in (put it away)
  const tab = document.getElementById('btnSideTab');
  if (tab) {
    const benchShown = benchShows || (phone && mainShows && !picked);
    tab.classList.toggle('open', benchShown); tab.setAttribute('aria-pressed', benchShown ? 'true' : 'false');
    tab.title = benchShown ? 'Hide the Bench panel' : 'The bench: its parts list and readout';
    tab.setAttribute('aria-label', benchShown ? 'Hide the Bench panel' : 'Bench panel');
  }
  const item = document.getElementById('btnShowPanel');
  if (item) item.setAttribute('aria-checked', panelsOut() ? 'true' : 'false');
  const back = document.getElementById('btnPanelsBack');
  if (back) setProp(back, 'hidden', !hidBy || phone);                  // (a phone has the handle at the bench's foot)
}
/* the tab on the bench's left edge: the Bench panel brought out or put away, the selection left as it is (on a phone,
   where one sheet shows either, the selection put down to show the bench's) */
export function sideTab() {
  hidBy = null;
  if (phoneSheet()) {
    const shown = mainPanel.style.display !== 'none' && !(selected() || selFibre());
    selectOne(null); setSelFibreId(null);
    panelClosed = shown;
  } else {
    panelClosed = benchBox.style.display !== 'none';
    if (!panelClosed && oneColumn()) { selectOne(null); setSelFibreId(null); }
  }
  renderPanel();
}
/* Put a panel back where it was scrolled to. Its content is rebuilt short and grows as
   plots and readouts fill in, some of them a while later, so the place is held until the
   content reaches it, or until the user scrolls or clicks in the panel themselves. */
export function holdScroll(box, want) {
  box.scrollTop = want;
  box._hold = want > 0 ? want : null;          // held only while there is somewhere to get back to
  if (box._hold == null || box._holding) return;
  box._holding = true;
  const release = () => { box._hold = null; };
  const evs = ['wheel', 'pointerdown', 'touchstart', 'keydown'];
  for (const ev of evs) box.addEventListener(ev, release, { passive: true });
  const t0 = performance.now();
  const step = () => {
    const want2 = box._hold;
    if (want2 == null || !box.isConnected || performance.now() - t0 > 15000 || box.scrollTop === want2 && box.scrollHeight - box.clientHeight >= want2 && performance.now() - t0 > 1500) {
      for (const ev of evs) box.removeEventListener(ev, release);
      box._holding = false; box._hold = null;
      return;
    }
    if (box.scrollTop !== want2) box.scrollTop = want2;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
/* the panels drawn again for something that came of the bench (a cavity made or undone), not of a press in them: all but
   one being typed in, which would lose the keyboard and what is typed next (what it shows of the light follows by its own
   syncs) */
let typedBox = null;
export function renderPanelsRound() {
  const a = document.activeElement;
  typedBox = a && (a.tagName === 'INPUT' && a.type !== 'checkbox' || a.tagName === 'SELECT' || a.tagName === 'TEXTAREA') ? [mainPanel, benchBox, ...pinBoxes.values()].find(b => b.contains(a)) || null : null;
  try { renderPanel(); } finally { typedBox = null; }
}
function renderInto(box, el) {
  if (box === typedBox) return;
  panelSteps(box);
  const saved = panel;
  panel = box;
  refs = [];
  try { renderPanelBody(el); hooks.exercisePanel(box, el); } finally { box._refs = refs; panel = saved; refs = []; }
}
/* a part's panel made in a box of the caller's, apart from the page's own (File › Export › Data reads the plots drawn in it) */
export function panelInto(box, el) { renderInto(box, el); }
/* ---------- A panel's sections ----------
   Each heading and what follows it is a section that folds away, remembered for the kind of
   part (About, the long explanations gathered at the foot, starts folded). Readouts set among a
   section's settings are gathered into a Readout section of their own. */
const SEC_KEY = 'jek-rt-sections';
const secState = (() => { try { return JSON.parse(localStorage.getItem(SEC_KEY)) || {}; } catch (err) { return {}; } })();
function secOpenOf(key, dflt) { return key in secState ? !!secState[key] : dflt; }
function makeSection(h3, body, key, dflt) {
  const open = secOpenOf(key, dflt);
  const text = h3.textContent.trim();
  const btn = h('button', { class: 'rt-secbtn', type: 'button', 'aria-expanded': String(open), 'aria-label': (open ? 'Fold ' : 'Show ') + text });
  h3.prepend(btn);
  h3.classList.add('rt-sech');
  const sec = h('section', { class: 'rt-sec' + (open ? '' : ' shut') }, h3, body);
  const flip = () => {
    const now = sec.classList.toggle('shut');
    btn.setAttribute('aria-expanded', String(!now));
    btn.setAttribute('aria-label', (now ? 'Show ' : 'Fold ') + text);
    secState[key] = !now;
    try { localStorage.setItem(SEC_KEY, JSON.stringify(secState)); } catch (err) { /* kept for this visit only */ }
  };
  h3.addEventListener('click', e => { if (e.target === btn || !e.target.closest('a, button, input, select, label')) flip(); });
  return sec;
}
/* a section of the selection's panel by its heading, opened and scrolled to (a menu item for what is in it) */
export function showSection(name) {
  if (panelsAsked()) renderPanel();
  const look = () => [...mainPanel.querySelectorAll('.rt-sech')].find(q => q.textContent.trim() === name), sel = selected();
  let h3 = look();
  if (!h3 && sel && twoSided(sel) && vs(sel).screenTab !== 'params') { showSide(sel, 'setup'); renderPanel(); h3 = look(); }      // (on its Setup, with its Readout open)
  if (!h3) return false;
  if (h3.parentElement.classList.contains('shut')) h3.click();
  h3.scrollIntoView({ block: 'start' });
  return true;
}
/* a long explanation, plain or a note, which goes to About; a short one whose text is kept up to date (a status, a
   warning) stays where it is */
const longText = (k, live) => k.tagName === 'P' && (!k.className || k.className === 'note') && k.textContent.length > 90 &&
  (k.textContent.length > 240 || (!live.has(k) && ![...k.querySelectorAll('*')].some(n => live.has(n))));
/* A part's own panel, from its child number from to the one numbered to, left with one side of it: its settings on Setup, what
   it reads on Readout (its figures and plots, and any node or whole section marked data-side="read"; marked "setup", a figure
   that follows from its settings alone). Its long explanations stay on both, for Help › About. How many readings it has */
function splitSides(from, to, reading) {
  const live = new Set(refs.map(r => r.node)), gone = [];
  let sec = false, n = 0;
  for (const k of [...panel.children].slice(from, to)) {
    if (k.tagName === 'H3') { sec = k.dataset.side === 'read'; if (sec !== reading) gone.push(k); continue; }
    const plot = k.tagName === 'CANVAS' ? k : k.querySelector('input, select') ? null : k.querySelector('canvas:not(.rt-poldiag, .rt-lensdiag)');
    const read = k.dataset.side ? k.dataset.side === 'read' : sec || k.matches('.rt-readout, .rt-saverow, .rt-plotleg') || !!plot;
    if (read) n++;
    if (read !== reading && !(reading && longText(k, live))) gone.push(k);
  }
  if (n || !reading) {
    refs = refs.filter(r => !gone.some(k => k.contains(r.node)));
    for (const k of gone) k.remove();
  }
  return n;
}
function sectionise(box, kind, reading) {
  const kids = [...box.children];
  const order = [], secs = [], about = [], reads = [];
  let cur = null;
  const live = new Set(refs.map(r => r.node));
  for (const k of kids) {
    k.remove();
    if (k.tagName === 'H3') { cur = { h3: k, body: h('div', { class: 'rt-secbody' }) }; secs.push(cur); order.push(cur); continue; }
    // a part's tabs stand between sections, not in one
    if (k.classList.contains('rt-tabs')) { cur = null; order.push(k); continue; }
    if (longText(k, live)) { about.push([cur && cur.h3.textContent.trim(), k]); continue; }
    if (k.className === 'rt-rows' && !k.childNodes.length && !live.has(k)) continue;      // (no settings: no heading over nothing)
    if (!cur) { order.push(k); continue; }
    if (k.classList.contains('rt-readout') && !reading) reads.push([cur, k]);      // (on its Readout they stay with the plots they go with)
    else cur.body.append(k);
  }
  // a section of readouts alone keeps them; the rest go to a Readout section after the settings
  for (const c of secs) c.only = !c.body.children.length;
  let readSec = null;
  for (const [c, k] of reads) {
    if (c.only) c.body.append(k);
    else (readSec || (readSec = { h3: h('h3', null, 'Readout'), body: h('div', { class: 'rt-secbody' }) })).body.append(k);
  }
  // (before the part's colours, which are last: what it reads goes with what it is set to)
  if (readSec) { const last = secs[secs.length - 1], at = order.lastIndexOf(last); order.splice(last && last.h3.textContent.trim() === 'Colours' ? at : at + 1, 0, readSec); }
  for (const o of order) {
    if (o instanceof Node) box.append(o);
    else if (o.body.children.length) box.append(makeSection(o.h3, o.body, kind + '|' + o.h3.textContent.trim(), !o.h3.hasAttribute('data-shut')));
  }
  if (about.length) {
    const body = h('div', { class: 'rt-aboutpart' });
    let last;
    for (const [head, p] of about) {
      if (head && head !== last && head !== 'Position') body.append(h('h4', null, head));
      last = head;
      body.append(p);
    }
    if (box === mainPanel) mainAbout = body;
  } else if (box === mainPanel) mainAbout = null;
}
/* the main panel's longer explanations, kept out of the panel for Help › About the selected part */
let mainAbout = null;
/* a window of text: Help's Using the bench and About the selected part */
export function infoDialog(title, nodes) {
  const dlg = document.getElementById('infoDialog');
  document.getElementById('infoTitle').textContent = title;
  document.getElementById('infoBody').replaceChildren(...nodes);
  // (at its top: not where the last one was left, nor down at the first of its boxes, which opening it puts the keyboard
  // in. One drawn again while open, as a setting in it changes, stays where it is)
  if (!dlg.open) { dlg.showModal(); dlg.scrollTop = 0; }
}
export function showAboutPart() {
  const sel = selected();
  if (!sel) { infoDialog('About the selected part', [h('p', null, 'Select a part on the bench first: this tells you what it models and how to use it.')]); return; }
  const name = sel.name || typeLabel(sel);
  // what it is, its page in the docs, then the longer explanations its own panel gave up
  const G = sel.mod || (sel.type === 'source' && sel.lamp) || !PARTS[sel.type] ? null : PARTS[sel.type].guide, page = partDocs(sel);
  infoDialog('About ' + name, [
    h('p', null, G ? G.what : typeLabel(sel) + '.'),
    ...(page ? [h('p', null, h('a', { class: 'rt-link', href: page, target: '_blank', rel: 'noopener' }, 'Its page in the docs'), ': what it models, its settings and its assumptions.')] : []),
    ...(mainAbout ? [h('h3', null, 'About its settings'), mainAbout.cloneNode(true)] : [])]);
}
/* a suppressed part's panel: what it is, that it is out of the bench, and the way back. Nothing of it is read while it
   is suppressed, so none of its readouts are shown */
function suppressedPanel(el) {
  panel.append(h('h2', null, h('span', null, el.name), h('span', { class: 'kind' }, typeLabel(el))),
    h('p', { class: 'rt-locknote rt-supnote' }, 'Suppressed: it is not on the bench, in 2D or 3D, and nothing meets it. The light passes where it stands, and the fibres and wires plugged into it wait, unplugged at its end, until it is unsuppressed. Its settings are kept.'),
    h('div', { class: 'rt-actions' },
      h('button', { class: 'rt-btn', type: 'button', onclick: () => suppressEls(withMount(el), false) }, 'Unsuppress'),
      h('button', { class: 'rt-btn danger', type: 'button', onclick: () => removeEls(withMount(el)) }, 'Delete')));
}
/* A mounted optic's holder, in the optic's panel (its last section): a row for each body that holds it, opened on its
   own to seat the optic in it or change it, and the way to take the optic out again. */
/* A stock holder put under an optic, or taken away (core/holders.js): its pieces are bodies grouped with the optic,
   so it is a mounted optic as one with imported hardware is. One step for Undo. */
/* (a part of a plain group given a holder: the group becomes the larger one, and the part a mounted optic in it) */
function ownGroup(o) {
  const g = o.group; if (!g || asmOf(o) || holderAll(o)) return;
  const mates = project.elements.filter(e => e.group === g && e.bench === o.bench);
  if (mates.length > 1) for (const e of mates) { e.within = e.within || g; delete e.group; }
}
export function setStockHolder(o, style, step = true) {      // (step false: part of a change that has opened its own Undo step)
  if (step) checkpoint();
  const was = holderAll(o), old = was ? was.bodies.concat(was.dupes || []).filter(b => b.stock) : [];      // (its suppressed pieces too)
  if (old.length) dropParts(new Set(old.map(b => b.id)));
  if (style) {
    holderHold(o, style);
    const made = holderBodies(o, zOf(o), style, { imperial: project.hardware === 'imperial' });
    if (!made) toast(o.name + ' has no holder to stand in at this height');
    else { ownGroup(o); if (!o.group) o.group = 'g' + uid().slice(1); for (const m of made) project.elements.push(normElement(Object.assign(m, { bench: o.bench, group: o.group, within: o.within }))); }
  }
  if (!style) delete o.held;
  applyHolders();           // (its holder's settings, o.held, are there for its panel)
  const now = holderOf(o);
  if (!now && o.group && !project.elements.some(e => e !== o && e.group === o.group && e.bench === o.bench)) delete o.group;
  setSelection(now ? [o, ...now.bodies] : [o]);
  changed(true);
}
/* the Holder section of an optic's panel: the stock holder chosen for it (none until chosen), and the bodies that hold
   it, stock or imported. H: the mounted optic it is, or null */
const HOLDS = { fixed: () => 'This holder holds it level: its tip and roll stay at 0. Its Angle is the post turned in its holder.',
  kin: o => (holderKind(o) === 'ring'
    ? 'This holder tips it and tilts it, up to ' + kinLimit(o) + '° either way each, on its two adjusters, about the ball at the plate’s corner, so its X and Y move as it tilts, and its height as it tips. Its Angle is Post + Tilt: typed there, a change within the adjuster’s reach is the Tilt, and a larger one puts the holder down again facing the new way.'
    : 'This holder tips it and rolls it, up to ' + KIN_TIP + '° either way each, on its two adjusters, about the ball at the plate’s corner. Its Angle is the post turned in its holder.'),
  turn: () => 'This holder lets it turn about its own axis (its roll), the ring turning with it. Its tip stays at 0. Its Angle is the post turned in its holder.' };
function holderSection(o, H) {
  const styles = holderStyles(o), rows = [], st = H && H.bodies.find(b => b.stock), has = st ? st.stock.style : '';
  if (styles.length) {
    const sel = h('select', { title: 'A mount, post and base made to this part\u2019s size and height. They are bodies on the bench: light that meets them stops there.',
      onchange: () => setStockHolder(o, sel.value) }, h('option', { value: '' }, 'None'), ...styles.map(([v, t]) => h('option', { value: v }, t)));
    sel.value = has;
    rows.push({ name: 'Stock holder', title: 'Hardware drawn and traced under this part, without importing a file', cell: sel });
  }
  if (H) {
    for (const b of H.bodies) rows.push({ name: b.name, title: 'A body that holds ' + o.name + ': it moves and turns with it',
      cell: h('button', { class: 'rt-btn', type: 'button', title: 'Pick this body on its own: to move it against the optic, or change it. Ctrl+click on the bench does the same.', onclick: () => selectEl(b) }, 'Open') });
    if (H.bodies.some(b => !b.stock)) rows.push({ name: 'Together', title: 'The optic and its holder are picked, moved, turned, copied and deleted as one part',
      cell: h('button', { class: 'rt-btn', type: 'button', title: 'Make them separate parts again (Ctrl+Shift+G)', onclick: () => ungroupEls([o, ...H.bodies]) }, 'Take out of its holder') });
  }
  if (st) {
    // what the holder is set to, worked out from the optic's own angle, tip and roll: how far it is tilted from the
    // way the holder faces, and how far each adjuster has been turned to put it there
    // how it is set, as the hardware is: the post turned in its post holder (the optic goes round the post), the
    // mount's adjusters, the base lying on the table; and how far each adjuster has been turned to put it there
    const mount = H.bodies.find(b => b.stock && b.stock.piece === 'mount'), pose = () => (mount && mount.stock.pose) || { tilt: 0, tip: 0, roll: 0 };
    const fig = v => { const t = (+v).toFixed(2); return t === '-0.00' ? '0.00' : t; }, lim = kinLimit(o);
    if (o.held) {
      rows.push({ name: 'Post', path: 'held.post', unit: '°', title: 'The way the post is turned in its post holder. The mount and ' + o.name + ' go round the post; the base stays where it lies.' });
      if (typeof o.held.tilt === 'number') rows.push({ name: 'Tilt', path: 'held.tilt', unit: '°', dflt: 0, opts: { min: -lim, max: lim }, title: 'The mount’s tilt adjuster: ' + o.name + ' turned about the ball, up to ' + lim + '° either way. Its Angle is Post + Tilt.' });
    }
    if (has === 'kin' && mount && mount.stock.pivot) {
      for (const b of H.bodies) if (b.stock && b.stock.adj) rows.push({ name: (b.name.startsWith(o.name + ' ') ? b.name.slice(o.name.length + 1) : b.name).replace(/^./, c => c.toUpperCase()), unit: 'turns',
        read: () => fig(adjTurn(adjTravel(b.stock.adj, !!b.stock.up, pose())) / 360), title: 'How far this adjuster is turned from its middle (a 1/4"-80 screw: 0.3175 mm a turn)' });
    }
    const base = H.bodies.find(b => b.stock && b.stock.piece === 'base'), post = H.bodies.find(b => b.stock && b.stock.piece === 'post');
    if (base && o.held) rows.push({ name: 'Base', path: 'held.base', unit: '°', title: 'The way the base lies on the table, about the post. Turning the post does not move it. Pick the base on its own to turn it by its handle.' });
    if (post && post.stock.len && base && base.stock.hold) {
      // the lengths of post and post holder it stands on: another chosen, it is made again and reaches other heights
      const pickLen = (b, k) => v => { b.stock[k] = +v; b.stock.pick = true; };
      rows.push({ name: 'Post length', choose: postLens(project.hardware === 'imperial').map(l => [String(l), l + ' mm']), get: () => String(post.stock.len), set: pickLen(post, 'len'), title: 'The post’s length. It slides in its holder: a longer post reaches higher.' });
      rows.push({ name: 'Post holder', choose: [...holdLens(project.hardware === 'imperial')].reverse().map(l => [String(l), l + ' mm']), get: () => String(base.stock.hold), set: pickLen(base, 'hold'), title: 'The post holder’s length' });
      rows.push({ name: 'Keep these lengths', tick: () => !!(o.held && o.held.keep), set: on => { if (on) o.held.keep = true; else delete o.held.keep; },
        title: 'Off: set higher or lower than this post reaches, ' + o.name + ' is given another post and post holder that reach it. On: it stops at the end of the reach.' });
      rows.push({ name: 'Height reach', unit: 'mm', read: () => { const r = post.stock.reach; return r ? (+r[0].toFixed(1)) + ' to ' + (+r[1].toFixed(1)) : null; },
        title: 'How low and how high ' + o.name + ' goes on this post in this holder (its Z): the post’s foot on the holder’s floor, and at the thumbscrew that grips it' });
    }
  }
  if (!rows.length) return;
  panel.append(h('h3', H ? null : { 'data-shut': '' }, 'Holder'), propTable(o, rows));
  if (has) panel.append(h('p', { class: 'rt-note' }, HOLDS[has](o)));
}
function renderPanelBody(el) {
  const scroll = panel.scrollTop;
  panel.replaceChildren();
  if (panel === mainPanel && hooks.boxPanel(panel, el)) return;
  // a mounted optic picked whole is one part: its optic's panel, with its holder a section of it
  const held = el && panel === mainPanel && extraSel.size ? heldWhole(selection()) : null;
  if (held) el = held.optic;
  else if (el && panel === mainPanel && extraSel.size && selection().length > 1) {
    const A = asmOfSelection(selection());                // an assembly picked whole shows as one
    if (A) { assemblyPanel(A); sectionise(panel, 'assembly'); return; }
    groupPanel(selection()); return;
  }
  if (!el) {
    const F = selFibre();
    if (F && panel === mainPanel) { (F.wg ? PIC_UI.wgPanel : F.wire ? ELEC_UI.wirePanel : fibreLinkPanel)(F); panel.append(h('div', { class: 'rt-rows', style: 'margin-top:0.5rem' }, routeField(F))); if (!F.wg) panel.append(coloursRows([F], ['lineColour'])); }   // PIC hook; a fibre's or a wire's own colour
    else { renderOverview(); sectionise(panel, 'bench'); }
    return;
  }

  if (el.suppressed) { suppressedPanel(el); return; }
  const asTable = tablePart(el), sided = twoSided(el);
  const reading = sided && vs(el).screenTab !== 'params';
  // (a readout tab, Rays, Diffraction, Pulse…, starts with its own view: no Name row there)
  const onSub = reading;
  const type = typeLabel(el);
  // the part's name and its type on every tab: a pinned panel, and a phone's short sheet, are told apart by it
  const title = h('h2', { class: 'rt-part-title' }, h('span', null, el.name), h('span', { class: 'kind' }, type));
  // a part of a designed assembly: locked against a stray edit, the padlock beside the title opening it
  const des = asmOf(el), designed = !!(des && des.design), locked = designed && des.lock === true;
  if (designed) {
    const lk = h('button', { class: 'rt-pin rt-padlock' + (locked ? ' on' : ''), type: 'button', 'data-keep': '', 'aria-pressed': locked ? 'true' : 'false',
      'aria-label': locked ? 'Unlock ' + des.name + '’s parts' : 'Lock ' + des.name + '’s parts',
      title: locked ? 'Locked: these parts are as ' + des.name + '’s lens design has them. Click to unlock their fields here (the design workspace can always change them).' : 'Unlocked: these parts’ fields can be changed here. Click to lock them again.',
      onclick: () => { checkpoint(); des.lock = !locked; if (locked && des.src) { delete des.src; toast(des.name + ' is unlocked, and no longer follows its design in the Optics designer: its parts are this bench’s own now'); } changed(false); renderPanel(); } });
    lk.innerHTML = locked ? PADLOCK_SVG : UNPADLOCK_SVG;
    title.append(lk);
  }
  pinTitle(title, el.id, () => selectEl(el));
  panel.append(title);
  if (locked) panel.append(h('div', { class: 'rt-locknote' }, 'Locked as designed in ' + des.name + '. Open the padlock to edit here, or open its lens design.'));
  // (also on the Bench panel's first line, out of sight while a part is picked in a narrow window)
  const meets = h('p', { class: 'rt-locknote', hidden: '' });
  bindSync(meets, () => { const L = overlapsOf(el); meets.hidden = !L.length; sayText(meets, L.length ? 'Overlaps ' + L.slice(0, 3).join(', ') + (L.length > 3 ? ' and ' + (L.length - 3) + ' more' : '') + ': two solid parts in one place.' : ''); });
  panel.append(meets);
  const sides = sided ? sideSwitch(el) : null;
  if (sides) panel.append(sides);
  const asm = assumedBox(el);
  if (asm) panel.append(asm);
  if (!onSub) {
    const nameF = textField('Name', () => el.name, v => { el.name = v; el.named = true; sayText(title.firstChild, v); }, { wide: true });
    if (asTable) {
      nameF.className = 'rt-pt-row rt-pt-text rt-part-name-row';
      nameF.querySelector('label').className = 'rt-pt-name';
      panel.append(h('div', { class: 'rt-pt' }, nameF));
    } else panel.append(h('div', { class: 'rt-rows' }, nameF));
  }
  // (and a name that states a value follows it, namesFollow)
  bindSync(title.firstChild, () => sayText(title.firstChild, el.name));
  // what it reads now, in one line (a detector's mW, a screen's spot, a lens's focal length), kept up to date
  const head = h('p', { class: 'rt-headline', 'aria-live': 'polite' });
  if (!reading) bindSync(head, () => { const t = hooks.partHeadline(el); sayText(head, t); setProp(head, 'hidden', !t); setProp(head, 'title', whenTip(t)); });
  if (!reading) panel.append(head);                  // (its Readout says it in full)
  if (el.type === 'elec' && el.kind === 'servo') ELEC_UI.servoHead(el, head);               // ("Watch it lock" beside it)
  ELEC_UI.ownDrive(el);
  if (el.type === 'elec') ELEC_UI.instrument(el);           // a scope's or an analyser's screen, before all that sets it
  // a lens, mirror or window on its own: straight into lens design, right under its name
  const dz = panel === mainPanel && !reading && !el.retro ? designOneRow(el) : null;   // (a corner cube is three mirrors, not a surface of a lens design)
  // (in a table panel it goes with the part's other actions, at the foot)
  if (dz && !asTable) panel.append(h('div', { class: 'rt-inline', style: 'display:flex;flex-wrap:wrap;justify-content:flex-end;gap:0.35rem;margin:0.35rem 0 0.6rem' }, dz));
  if (!onSub) panel.append(h('h3', null, 'Position'));
  const rows = h('div', { class: 'rt-rows' });
  // two rows of three: where it is (X, Y, and Z, its height above the breadboard, for a part with one), and how it is
  // turned (Angle on the bench, and Tip and Roll out of it, for a part that can tip), a line under saying what Angle is
  const noSw = el.type === 'draw', hasZ = V3D.free(el) && !NET_3D.has(el.type), tips = tippable(el);
  const pc = [], ac = [];
  // (typed, what is mated to it goes with it)
  // (a part whose panel is a table, ui/parts: its position a table too)
  if (asTable && !onSub) {
    const o = { noSweep: noSw, carry: true };
    panel.append(propTable(el, [
      { name: 'X', path: 'x', unit: 'mm', opts: o, title: 'Its place along the bench, seen from above: more is further right.' },
      { name: 'Y', path: 'y', unit: 'mm', opts: o, title: 'Its place across the bench, seen from above: more is further up the screen.' },
      hasZ ? { name: 'Z', aside: 'height', path: 'z', unit: 'mm', opts: o, dflt: BEAM_Z, title: 'Its height above the breadboard: its optical centre. The beam is at ' + BEAM_Z + ' mm unless a part sets it otherwise.' } : null,
      NET_3D.has(el.type) ? { name: 'Z', aside: 'height', path: 'lift', unit: 'mm', opts: Object.assign({}, o, { fmt: v => fmtNum(v || 0), blank: 0 }), dflt: 0, title: 'The height of its base above the table (or its box\u2019s floor): 0 stands it on the table.' } : null,
      { name: 'Angle', path: 'angle', unit: '\u00b0', opts: o, title: 'Angle: ' + angleMeans(el) + '.' },
      tips ? { name: 'Tip', path: 'tip', unit: '\u00b0', opts: o, dflt: 0, title: el.type === 'mirror' ? 'Tips the mirror up (positive) or down out of the bench plane, as the vertical knob of a kinematic mount does. The reflected light rises or falls by twice the tip.' : 'Tips the part up (positive) or down out of the bench plane, about its own across axis.' } : null,
      tips ? { name: 'Roll', path: 'roll', unit: '\u00b0', opts: o, dflt: 0, title: 'Turns the part about its own axis (the way it faces), right-handed.' } : null]));
    // a benchtop instrument's switches, as on its front in 3D: its POWER, and a laser's or amplifier's KEY and ENABLE
    // (and, for a kind with one, its Size: its case or a small module)
    const sized = !!(netFull(el) || {}).compact, sw = netSwitched(el);
    if (sized || sw) {
      const flag = (k, on) => { if (on) delete el[k]; else el[k] = true; }, lz = el.type === 'fcomp' && (el.kind === 'laser' || el.kind === 'amp');
      panel.append(h('h3', null, sized ? 'Case' : 'Front panel'), propTable(el, [
        sized ? { name: 'Size', choose: [['full', 'Full size'], ['compact', 'Compact']], get: () => (el.compact ? 'compact' : 'full'), set: v => { if (v === 'compact') el.compact = true; else delete el.compact; },
          title: 'Full size: as it is on a real bench' + (sw ? ', with its front panel in 3D' : '') + '. Compact: a small module with its inputs on one end and its outputs on the other. Its settings, readings and wires are the same in both.' } : null,
        sw ? { name: 'Power', tick: () => !el.off, set: on => flag('off', on), title: 'Its POWER switch. Off, its screen is dark and it puts out nothing.' } : null,
        lz ? { name: 'Key', tick: () => !el.keyOff, set: on => flag('keyOff', on), title: 'Its key switch, turned on. Turned off, it does not ' + (el.kind === 'amp' ? 'pump' : 'emit') + ' whatever else is set.' } : null,
        lz ? { name: el.kind === 'amp' ? 'Pump enabled' : 'Emission enabled', tick: () => !el.disabled, set: on => flag('disabled', on), title: 'Its ENABLE button: with the power on and the key turned on, it ' + (el.kind === 'amp' ? 'pumps' : 'emits') + ' only once enabled.' } : null,
        el.type === 'fcomp' && el.kind === 'amp' ? { name: 'Control', choose: [['acc', 'ACC (pump)'], ['apc', 'APC (output)'], ['agc', 'AGC (gain)']], get: () => el.mode || 'acc', set: v => { el.mode = v; },
          title: 'Its ACC, APC and AGC keys: what its control holds, its pump current (the small-signal gain as set), its output power, or its gain. APC and AGC turn the pump down to hold theirs, never past the full pump.' } : null,
        el.kind === 'osa' ? { name: 'Marker on the highest peak', tick: () => el.mkr === 'peak', set: on => { el.mkr = on ? 'peak' : 'off'; }, title: 'Its PEAK key: a marker on the highest point of its trace, its wavelength and level on its screen.' } : null]));
    }
  } else if (!asTable) {
  const pos = paramGrid(el, [['x', 'X (mm)'], ['y', 'Y (mm)'], hasZ ? ['z', 'Z (mm)'] : null], { noSweep: noSw, carry: true }, pc);
  const ang = paramGrid(el, [['angle', 'Angle (\u00b0)'], tips ? ['tip', 'Tip (\u00b0)'] : null, tips ? ['roll', 'Roll (\u00b0)'] : null], { noSweep: noSw, carry: true }, ac);
  if (hasZ) pc[2].title = 'Its height above the breadboard: its optical centre. The beam is at ' + BEAM_Z + ' mm unless a part sets it otherwise; light passing above or below a part misses it, and a curved surface met off its centre turns the light up or down.';
  if (tips) {
    const [, tc, rc] = ac;
    tc.title = el.type === 'mirror' ? 'Tips the mirror up (positive) or down out of the bench plane, as the vertical knob of a kinematic mount does; Angle turns it across, as the other knob does. The reflected light rises or falls by twice the tip.'
      : el.type === 'source' ? 'Sends the light up (positive) or down out of the bench plane, at this angle.' : 'Tips the part up (positive) or down out of the bench plane, about its own across axis.';
    rc.title = el.type === 'source' ? 'Turns the source about its beam: its pattern across the beam and its polarisation with it.'
      : 'Turns the part about its own axis (the way it faces), right-handed: a cylindrical lens\u2019s power, a grating\u2019s grooves, a waveplate\u2019s, polariser\u2019s or crystal\u2019s axis, a Dove prism\u2019s image (turned twice as far).';
  }
  rows.append(pos, ang, h('p', { class: 'rt-anglenote' }, 'Angle: ' + angleMeans(el) + '.'));
  }
  // with more than one tab: which one it is on (moving it takes it there, the view with it)
  if (project.benches.length > 1) rows.append(selectField('On tab', project.benches.map(b => [b.id, b.name]), () => el.bench,
    v => { const H = holderAll(el); el.bench = v; if (H && H.optic === el) for (const b of H.bodies) b.bench = v; if (panel === mainPanel) switchTab(v); }, { wide: true }));
  if (!onSub && rows.children.length) panel.append(rows);

  const horn = el.mmw && !el.mmw.part, U = PART_UI[el.type], from = panel.children.length;
  let mid;                                       // (where the part's own sections begin, after a horn's or a mod's)
  if (horn) rfHornPanel(el);
  if (el.mod) modPanel(el);                                                                   // a mod's part
  // the part's own sections (a horn's stand in for a source's or a detector's; a mod's for its part's)
  if (U && !(horn && (el.type === 'source' || el.type === 'detector')) && !(el.mod && U.noModPanel)) { mid = panel.children.length; U.panel(el); }
  if (sided) {
    const own = ownTabs(el), n = splitSides(from, own && reading ? mid : undefined, reading);
    // (nothing of the light is read off it: its panel is its settings alone)
    if (!own && !n) {
      if (reading) { vs(el).screenTab = 'params'; refs = []; renderPanelBody(el); return; }
      sides.remove();
    }
    if (reading && (el.type !== 'detector' || horn || vs(el).screenTab === 'figs') && (el.type !== 'particle' || vs(el).screenTab === 'scatter')) { const box = panel.querySelector('.rt-readout'), scan = scanRow(el);      // (with the figures it scans)
      if (box && scan) box.after(scan); }
  }
  if (!reading && matesOf(el).length) matesPanel(el);                                                    // its mates (ui/mate3d.js)
  if (!reading && el.type !== 'elec' && el.type !== 'draw') ELEC_UI.opticPanel(el);                                 // ELEC hook
  // its own line and fill colour on the bench and in exported pictures, folded until wanted (a drawing has its own)
  if (!reading && el.type !== 'draw') panel.append(h('h3', { 'data-shut': '' }, 'Colours'), coloursRows([el]));
  // the cavities it is in, as they come, go and change (the panel is not drawn again for them while it is typed in)
  const inCavs = h('div', { style: 'display:contents' }); let cavsWere = '';
  panel.append(inCavs);
  bindSync(inCavs, () => {
    const L = cavitiesOf(el).map(c => 'Part of ' + c.name + ': ' + c.kind + ', FSR ' + fmtHz(c.fsr) + (c.finesse ? ', finesse ' + (+(cavOwn(c) || c).finesse.toPrecision(3)) : ''));
    if (L.join('\n') === cavsWere) return;
    cavsWere = L.join('\n');
    inCavs.replaceChildren(...L.map(t => h('div', { class: 'rt-cavlink' }, h('span', null, t),
      h('button', { class: 'rt-btn', type: 'button', onclick: () => { selectOne(null); setBenchTab('cavity'); renderPanel(); requestRender(); } }, 'Show'))));
  });

  if (!reading) { const H = held || (el.group && panel === mainPanel ? holderOf(el) : null); if (H ? H.optic === el : panel === mainPanel && !el.group) holderSection(el, H && H.optic === el ? H : null); }
  if (asTable) tabulate(panel, el);
  sectionise(panel, el.type, reading);
  // (a table panel's: the three the same size, a third of the row each; the design's button keeps its words for a screen
  // reader and its tooltip, and shows the short of them)
  if (dz && asTable) { dz.dataset.short = /^Open/.test(dz.textContent) ? 'Open design\u2026' : 'Design\u2026'; }
  if (!reading) panel.append(h('div', { class: 'rt-actions' + (asTable ? ' rt-actions-even' : '') },
    dz && asTable ? dz : null,
    h('button', { class: 'rt-btn', 'data-keep': '', onclick: () => (held ? duplicateSel() : duplicate(el)) }, 'Duplicate'),
    h('button', { class: 'rt-btn danger', onclick: () => (held ? removeEls(selection()) : removeEl(el)) }, 'Delete'),
  ));
  // locked: every field, sweep and button that would change the part is shown but can't be used
  if (locked) for (const n of panel.querySelectorAll('input, select, textarea, button')) {
    // kept: the title's buttons, folding sections, tabs between views, and what opens the design or copies the part
    if (n.hasAttribute('data-keep') || n.closest('h2') || n.classList.contains('rt-secbtn') || n.getAttribute('role') === 'tab') continue;
    n.disabled = true;
  }
  holdScroll(panel, panel._hold != null ? panel._hold : scroll);
}

