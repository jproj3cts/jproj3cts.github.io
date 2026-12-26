import { appHooks } from '../../../shared/core/app-hooks.js';
import { h } from '../../../shared/ui/dom.js';
import { placeNow, placeSplit, placeStep } from '../../../shared/core/bench-place.js';
import { acctWhy, keepHere } from '../../../shared/ui/pro.js';
import { appliedCount, fileData, normFile, partLook, stepDid, stepSays, untitled } from '../core/doc.js';
import { carryRegions } from '../core/sketch-tools.js';
import { KW, kernelAsk, kernelHas, kernelStop } from '../page/kernel.js';

/* ==========================================================================
   The page's state, in one object every module reads and changes (so none needs another's setter): the document,
   what is selected and hovered, the selection filter, undo and redo, the last regeneration's result, the feature
   dialog open, the sketch being edited. A small bus tells the modules what changed: 'model' (a regeneration came
   back), 'sel' (the selection), 'doc' (the document, before a regeneration), 'view' (the camera).
   ========================================================================== */
export const app = {
  file: null,             // the whole document: its name and its tabs (Part Studios and Assemblies)
  doc: null,              // the Part Studio in hand: the tab that is open, or with an Assembly open the studio last open
  asm: null,              // the Assembly that is open, or null
  drw: null,              // the Drawing that is open, or null
  sel: [], hover: null, filter: 'any', history: [], future: [], result: null, error: null,
  editing: null,          // the feature dialog: { f (the feature as edited), at (its place), isNew, field (the active selection field) }
  sketch: null,           // the sketch being edited: see ui/sketcher.js
  whole: null, part: false, // the last whole model made ({ doc, out }), and whether the one shown is only up to a dialog's or a sketch's place
  kept: false,            // was the dialog last closed with OK
  step: null,             // what the kernel is making now: { id, i } (a feature), or { draw } (the parts' meshes)
  picked: null,           // the feature clicked in the list (its id): its sketch's dimensions show on the model
  unsaved: false, regenAt: 0, regenMs: 0, regenCount: 0, busy: false,
};
/* changing a Part Studio needs an account (a free one): looking at one, opening a file or a shared link, turning
   and measuring it do not. Each way into a change asks here first; someone signed out for sure is shown the way in
   (an account not yet known, or the API down, is let through, as an export is). Not in the tests, nor without accounts. */
export function editGate() {
  if (!acctWhy('change a Part Studio')) return true;
  if (appHooks.signedOutOf()) return false;
  if (appHooks.cadEditSignIn) appHooks.cadEditSignIn();
  return false;
}
/* the document set (opened, undone to): the tab that is open bound as app.doc or app.asm */
export function setFile(d, keepTab) {
  const was = keepTab && app.file ? app.file.active : null;
  app.file = normFile(d);
  if (was && app.file.tabs.some(t => t.id === was)) app.file.active = was;
  bindTab();
}
export function bindTab() {
  const F = app.file, t = F.tabs.find(x => x.id === F.active) || F.tabs[0];
  F.active = t.id;
  app.asm = t.kind === 'assembly' ? t : null;
  app.drw = t.kind === 'drawing' ? t : null;
  if (t.kind === 'studio') app.doc = t;
  else if (!app.doc || !F.tabs.includes(app.doc)) app.doc = F.tabs.find(x => x.kind === 'studio');
}
/* the document's name where it is shown: the box at the top, whichever tab is open, and the browser's own tab */
export function nameShown() {
  const nm = document.getElementById('docName'), v = app.file.name;
  if (nm && document.activeElement !== nm) nm.value = v;
  if (nm) nm.classList.toggle('untitled', untitled(v));
  document.title = v + ' | JEKcad';
}
/* the document as text, as a file, the cloud and a link keep it */
export const fileText = pretty => JSON.stringify(fileData(app.file), null, pretty ? 1 : 0);
const BUS = {};
export function on(ev, fn) { (BUS[ev] || (BUS[ev] = [])).push(fn); }
export function emit(ev, x) { for (const fn of BUS[ev] || []) { try { fn(x); } catch (err) { console.error(err); } } }
/* ---------- undo and redo: whole documents, as JSON ---------- */
const HISTORY_MAX = 200;
export function checkpoint() {
  app.history.push(placeStep(JSON.stringify(app.file)));
  if (app.history.length > HISTORY_MAX) app.history.shift();
  app.future.length = 0;
  emit('history');
}
/* a step whose undoing is not a document put back but something done again (a cancelled sketch opened as it was left).
   says: what it takes back, for stepNow */
export function stepBack(fn, says) { fn.says = says; app.history.push(fn); if (app.history.length > HISTORY_MAX) app.history.shift(); app.future.length = 0; emit('history'); }
function stepTo(from, onto, verb) {
  if (!from.length) return false;
  if (typeof from[from.length - 1] === 'function') { const again = from.pop(); emit('history'); again(); return true; }
  // (what was said of the change goes with it: "Undo brings it back")
  { const t = document.getElementById('toast'); if (t && !t.classList.contains('act') && /\bUndo\b/.test(t.textContent)) toastOff(t.textContent); }
  const text = fileText(), name = app.file.name, s = placeSplit(from.pop()), was = JSON.stringify(app.file), says = stepSays(verb, JSON.parse(was), JSON.parse(s.json), app.file.active);
  onto.push(placeStep(was)); const tab = app.file.active;
  setFile(JSON.parse(s.json), true);
  emit('back');
  // (a step from before the document had a name does not take the name away)
  if (s.at === placeNow() && untitled(app.file.name)) app.file.name = name;
  if (appHooks.cadBack) appHooks.cadBack(s.at, text, name);          // (what came back may be another document, with its own cloud link)
  afterHistory(tab === app.file.active);
  if (says) toast(says);                 // (nothing on the tab that is open shows it)
  return true;
}
/* what Undo and Redo would take back or do again, in a few words ('' where there is none, or it cannot be told). The two
   documents are read and compared, so it is asked only as it is about to be shown, and kept until either changes */
const DID = { undo: ['', '', ''], redo: ['', '', ''] };
export function stepNow(which) {
  const list = which === 'undo' ? app.history : app.future, top = list[list.length - 1];
  if (!top || typeof top === 'function') return (top && top.says) || '';
  const now = JSON.stringify(app.file), K = DID[which];
  if (K[0] === top && K[1] === now) return K[2];
  const other = JSON.parse(placeSplit(top).json), here = JSON.parse(now), parts = (app.result && app.result.parts) || [];
  const called = id => { const i = app.asm || app.drw ? -1 : parts.findIndex(p => p.id === id); return i >= 0 ? partLook({ parts: {} }, id, i).name : ''; };
  DID[which] = [top, now, which === 'undo' ? stepDid(other, here, app.file.active, called) : stepDid(here, other, app.file.active, called)];
  return DID[which][2];
}
export function undo() { return stepTo(app.history, app.future, 'Undid'); }
export function redo() { return stepTo(app.future, app.history, 'Redid'); }
/* (same: on the tab that was open, whose parts chosen as a whole stay chosen, with their figures; a face or an edge has a
   number only until the parts are made again) */
function afterHistory(same) {
  const there = p => !app.asm || app.asm.instances.some(I => I.id === String(p).split('/')[0]);
  app.sel = same ? app.sel.filter(s => s.kind === 'part' && there(s.part)) : []; emit('tab'); if (app.picked && !app.doc.features.some(f => f.id === app.picked)) app.picked = null; emit('history'); emit('sel'); changed(); }
/* the document changed: kept (autosave), told about, and regenerated soon */
export function changed(opts) {
  app.unsaved = true;
  emit('doc', opts);
  if (appHooks.cadSaveLater) appHooks.cadSaveLater();
  if (appHooks.cadCloudChanged) appHooks.cadCloudChanged();
  regenSoon();
}
let regenTimer = null, regenQueued = false;
export function regenSoon(ms) { clearTimeout(regenTimer); regenQueued = true; regenTimer = setTimeout(regenNow, ms === undefined ? 20 : ms); }
/* is a regeneration still to come: one waiting on its timer, or asked of the kernel and not back yet. A regeneration
   that comes back while a newer one is on its way is not the model's last word: regenDone waits for the newer. */
export const regenPending = () => regenQueued || kernelHas('regen');
/* what is shown: up to the rollback bar, or up to the feature being edited (with its preview), or the sketch's place */
export function regenOpts() {
  const E = app.editing, S = app.sketch;
  // keep: the worker may keep what it makes in this browser, to open faster next time (ui/pro.js keepHere, as the autosave)
  const keep = keepHere();
  if (S) return { upto: S.at, preview: { at: S.at, feature: S.f }, keep };
  if (E) return { upto: E.at, preview: Object.assign({ at: E.at, feature: E.f }, E.made ? { made: E.made } : {}, E.f.type === 'hole' && E.isNew && !E.ownWay ? { seek: true } : {}), keep };
  return { keep };
}
let regenWaiters = [];
/* a promise of the next regeneration's result (the tests wait on it) */
export const regenDone = () => new Promise(res => regenWaiters.push(res));
/* those waiting for the model, told: once nothing newer is on its way (a Part Studio's regeneration, or an assembly's) */
export function regenTold(out) { if (regenPending()) return; const w = regenWaiters; regenWaiters = []; for (const r of w) r(out); }
export async function regenNow() {
  clearTimeout(regenTimer); regenQueued = false;
  if (app.asm && appHooks.cadAsmRegen) return appHooks.cadAsmRegen();
  if (app.drw && appHooks.cadDrwRegen) return appHooks.cadDrwRegen();
  const t0 = performance.now(), opts = regenOpts(), doc = app.doc, whole = opts.upto === undefined;
  // (a dialog or a sketch closed: the parts as they were before it are back on the page until the new ones are made)
  if (whole) holdParts();
  app.busy = true; app.step = null; emit('busy');
  let out;
  try { out = await kernelAsk('regen', { doc: app.doc, opts }, 'regen'); }
  catch (err) {
    app.error = err.message; app.busy = regenPending(); emit('busy'); regenTold(null);
    if (err.stopped) toast('Stopped. The parts are as they were before this change.', false, { label: 'Make them now', fn: () => regenNow() });
    else toast('The model could not be made: ' + err.message, true);
    return null;
  }
  if (!out) return null;                 // replaced by a newer request
  // a sketch whose shapes followed the model's edges (the kernel moved and solved it): the document takes it up
  for (const r of out.features) if (r.ok && r.info && r.info.ents) { const f = app.doc.features.find(x => x.id === r.id); if (f && f.type === 'sketch') { if (r.info.was) carryRegions(app.doc, f.id, r.info.was, r.info.ents); f.ents = r.info.ents; f.cons = r.info.cons; f.dims = r.info.dims; } }
  app.result = out; app.part = !whole; if (whole) app.whole = { doc, out }; app.error = null; app.busy = regenPending(); app.regenMs = performance.now() - t0; app.regenCount++;
  // a selection of parts, faces or edges no longer there goes
  app.sel = app.sel.filter(s => !s.part || out.parts.some(p => p.id === s.part && (s.kind === 'part' || (s.kind === 'face' ? s.index < p.faceGroups.length / 2 : s.kind === 'edge' ? s.index < p.edgeGroups.length / 2 : s.index < p.verts.length / 3))));
  emit('busy'); emit('model', out);
  regenTold(out);
  return out;
}
/* while a feature's dialog or a sketch is open the model shown is the one before it: closed, the last whole model is
   shown again until the kernel has made the new one (with no part in it, the new feature's preview stays) */
function holdParts() {
  const W = app.whole, pv = app.result && app.result.preview;
  if (!app.part || !W || W.doc !== app.doc) return;
  app.part = false;
  app.result = Object.assign({}, W.out, { frames: Object.assign({}, W.out.frames, app.result.frames), preview: W.out.parts.length || !app.kept ? null : pv });
  emit('model', app.result);
}
export const applied = () => appliedCount(app.doc);
/* ---------- the strip that says the kernel is at work: on what, and after a while a way to stop it ---------- */
const STOP_AFTER = 1500;
let busyFrom = 0, busyTimer = null;
function busyShown() {
  const b = document.getElementById('busy');
  if (!b) return;
  clearTimeout(busyTimer);
  if (!app.busy) { busyFrom = 0; app.step = null; b.hidden = true; return; }
  if (!busyFrom) busyFrom = performance.now();
  const s = app.step, all = app.file.tabs.filter(t => t.features).concat({ features: [app.editing, app.sketch, app.editing && app.editing.made && { f: app.editing.made }].filter(Boolean).map(E => E.f) }), d = s && s.id && all.find(t => t.features.some(f => f.id === s.id)), f = d && d.features.find(x => x.id === s.id);
  document.getElementById('busyText').textContent = s && s.draw ? 'Drawing the parts…' : f ? 'Making ' + f.name + (s.i !== undefined && d.features.length > 1 ? ' (' + (s.i + 1) + ' of ' + d.features.length + ')' : '') + '…' : 'Regenerating…';
  const left = STOP_AFTER - (performance.now() - busyFrom), can = !!KW.w && !!KW.busy;
  document.getElementById('busyStop').hidden = left > 0 || !can;
  if (left > 0) busyTimer = setTimeout(busyShown, left + 5);
  b.hidden = false;
}
export function wireBusy() {
  on('busy', busyShown);
  KW.step = s => { app.step = s; busyShown(); };
  KW.say = () => toast('The kernel stopped twice, or could not start, in the background: it now runs on the page itself, which will not answer while a model is made. Reload the page to try again.', true);
  document.getElementById('busyStop').addEventListener('click', () => kernelStop());
}
/* ---------- the toast ---------- */
let toastTimer = null;
/* action: { label, fn, stays }, a button beside the words. stays: there until it is pressed or put away, or something else is said */
export function toast(msg, bad, action) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  if (action) t.append(' ', h('button', { type: 'button', class: 'rt-link rt-toastact', onclick: () => { t.classList.remove('show', 'act'); action.fn(); } }, action.label));
  if (action && action.stays) t.append(' ', h('button', { type: 'button', class: 'rt-link rt-toastact', 'aria-label': 'Put this away', title: 'Put this away', onclick: () => toastOff(t.textContent) }, '×'));
  t.classList.toggle('act', !!action); t.classList.toggle('bad', !!bad); t.classList.add('show');
  clearTimeout(toastTimer);
  // (long enough to read: a long line stays longer)
  if (!action || !action.stays) toastTimer = setTimeout(() => t.classList.remove('show', 'act'), action ? 12000 : Math.max(bad ? 6000 : 3000, Math.min(10000, msg.length * 60)));
}
/* one thing said taken down, if it is still what is said */
export function toastOff(msg) { const t = document.getElementById('toast'); if (t && t.textContent === msg) { t.classList.remove('show', 'act'); t.textContent = ''; } }
/* and one that stays until it is answered, when what it was said of has gone */
export function toastOffStaying() { const t = document.getElementById('toast'); if (t && t.classList.contains('act')) toastOff(t.textContent); }
export function setStatus(text) { const s = document.getElementById('status'); if (s) s.textContent = text || ''; }
/* what a word means, said beside it while it is pointed at or has the keyboard (a browser's own tip never shows for the
   keyboard) */
let tipEl = null, tipTimer = null;
export function tipOff() { clearTimeout(tipTimer); if (tipEl) { tipEl.remove(); tipEl = null; } }
export function tipOn(el, says) {
  el.setAttribute('aria-description', says);
  const show = () => {
    tipOff(); if (!el.isConnected) return;
    tipEl = h('div', { class: 'cad-tip', role: 'tooltip' }, says); (el.closest('dialog') || document.body).append(tipEl);
    const r = el.getBoundingClientRect(), beside = r.right + 6 + tipEl.offsetWidth < innerWidth;
    tipEl.style.left = (beside ? r.right + 6 : Math.max(6, r.left - 6 - tipEl.offsetWidth)) + 'px'; tipEl.style.top = Math.max(6, Math.min(r.top, innerHeight - tipEl.offsetHeight - 6)) + 'px';
  };
  el.addEventListener('pointerenter', () => { clearTimeout(tipTimer); tipTimer = setTimeout(show, 350); });
  el.addEventListener('focus', () => { if (el.matches(':focus-visible')) show(); });
  for (const ev of ['pointerleave', 'blur', 'pointerdown']) el.addEventListener(ev, tipOff);
  return el;
}
/* a question before something goes, in a dialog of the page: what is asked, what is said of it, and the words for going on.
   Its Save keeps the document first, and goes on only once it is kept. Resolves true to go on */
export function askFirst(title, says, go) {
  return new Promise(resolve => {
    const old = document.getElementById('askDialog'); if (old) old.close();
    let yes = false;
    const keep = async () => { dlg.close('save'); resolve(!!(appHooks.cadKeepFirst && await appHooks.cadKeepFirst())); };
    const btn = (id, words, fn, more) => h('button', { type: 'button', class: 'rt-btn' + (more || ''), id, onclick: fn }, words);
    const dlg = h('dialog', { class: 'rt-dialog', id: 'askDialog', 'aria-labelledby': 'askTitle' }, h('h2', { id: 'askTitle' }, title), h('p', null, says),
      h('div', { class: 'rt-actions' }, btn('askNo', 'Cancel', () => dlg.close()), btn('askSave', 'Save, then ' + go[0].toLowerCase() + go.slice(1), keep), btn('askGo', go, () => { yes = true; dlg.close(); }, ' primary')));
    dlg.addEventListener('close', () => { dlg.remove(); if (dlg.returnValue !== 'save') resolve(yes); });
    document.body.append(dlg); dlg.showModal(); document.getElementById('askGo').focus();
  });
}
/* ---------- a file to save ---------- */
export function downloadFile(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: type || 'application/octet-stream' });
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  if (appHooks.cadSaved) appHooks.cadSaved(name);
}
export const safeName = s => (String(s || 'part-studio').trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').slice(0, 80) || 'part-studio');
/* ---------- the menus in the bar: a button opens its menu; a click anywhere else, or Escape, closes it ---------- */
export function closeMenus(except) {
  for (const m of document.querySelectorAll('.rt-toolbar .rt-menu:not([hidden]), .cad-pop:not([hidden])')) if (m !== except && !m.contains(except)) { m.hidden = true; const b = document.querySelector('[aria-controls="' + m.id + '"]'); if (b) b.setAttribute('aria-expanded', 'false'); }
}
export function wireMenus() {
  for (const b of document.querySelectorAll('.rt-toolbar [aria-controls]')) {
    const m = document.getElementById(b.getAttribute('aria-controls'));
    if (!m) continue;
    b.addEventListener('click', e => { e.stopPropagation(); const open = m.hidden; closeMenus(); m.hidden = !open; b.setAttribute('aria-expanded', String(open)); if (open && appHooks.cadMenuOpened) appHooks.cadMenuOpened(m); });
  }
  document.addEventListener('click', e => { if (!e.target.closest('.rt-menu .rt-sub, .cad-pop')) closeMenus(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenus(); });
  // the second press of a double-click on something that then went or was covered (a sketch's Finish, Save), where a bar or
  // a dialog has come under the pointer: it was not for what is there now. (From the press on: a list opens, and a dialog
  // takes the keyboard from its box, before there is a click)
  let first = null;
  const placeOf = t => (t.closest && t.closest('dialog[open], #featureBar, #asmBar, #drwBar')) || null;
  for (const ev of ['mousedown', 'click', 'dblclick']) document.addEventListener(ev, e => {
    const at = placeOf(e.target);
    if (e.detail < 2) { if (ev === 'mousedown') first = at; } else if (at && at !== first) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  // a menu item that stands for a button elsewhere
  for (const it of document.querySelectorAll('[data-click]')) it.addEventListener('click', () => { const t = document.getElementById(it.dataset.click); if (t) t.click(); });
}
/* the icons, drawn in front of each [data-icon] */
export const CAD_ICONS = {
  cloudhist: 'M4.5 12.5H12A2.75 2.75 0 0 0 12.2 7A4 4 0 0 0 4.4 6.6A3 3 0 0 0 4.5 12.5Z M8 6.8V9.2L9.8 10.4',
  history: 'M2.5 5.5A6 6 0 1 1 2 8.5 M2 2.5V5.5H5 M8 5V8.5L10.5 10', balloon: 'M13.5 6a3.5 3.5 0 1 1 -7 0a3.5 3.5 0 1 1 7 0Z M7.6 8.4L2.5 13.5',
  new: 'M4 1.5h5.5L12.5 4.5V14.5H4Z M9.5 1.5V4.5H12.5', open: 'M1.5 4.5V13.5H13L14.5 7.5H4L2.5 13 M1.5 4.5V2.5H6L7.5 4H12.5V7.5', save: 'M2.5 2.5H11L13.5 5V13.5H2.5Z M5 2.5V6H10V2.5 M5 13.5V9.5H11V13.5',
  export: 'M8 1.5V10 M5 7L8 10L11 7 M2.5 11V14H13.5V11', import: 'M8 10V1.5 M5 4.5L8 1.5L11 4.5 M2.5 11V14H13.5V11', undo: 'M5.5 3.5L2.5 6.5L5.5 9.5 M2.5 6.5H10Q13.5 6.5 13.5 10Q13.5 13.5 10 13.5H6', redo: 'M10.5 3.5L13.5 6.5L10.5 9.5 M13.5 6.5H6Q2.5 6.5 2.5 10Q2.5 13.5 6 13.5H10',
  angle: 'M2 14H14 M2 14L11 3 M8 14A6 6 0 0 0 6.2 9.6', detail: 'M6.5 6.5m-4.5 0a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0 M10 10L14 14', section: 'M2 2H14V14H2Z M8 1V15 M4 4L8 8 M4 8L8 12 M4 12L6 14',
  thread: 'M5 2V14 M11 2V14 M5 3L11 5 M5 6L11 8 M5 9L11 11 M5 12L11 14',
  drawing: 'M2 2H14V14H2Z M9 10H14 M9 10V14 M4 5H9V8H4Z M4 5V4 M9 5V4 M4 4H9',
  assembly: 'M2 6L6 4L10 6L6 8Z M2 6V10L6 12V8 M10 6V10L6 12 M9 9L12 7.5L15 9L12 10.5Z M9 9V12L12 13.5V10.5 M15 9V12L12 13.5', mate: 'M2 5H8V11H2Z M8 6.5H10 M8 9.5H10 M10 4H14V12H10Z', pin: 'M8 2V9 M5 9H11 M8 9V14 M5.5 2H10.5', flip: 'M3 5H13L10.5 2.5 M13 11H3L5.5 13.5', slider: 'M2 8H14 M5 5H11V11H5Z M2 8L4 6.5 M2 8L4 9.5 M14 8L12 6.5 M14 8L12 9.5',
  trash: 'M2.5 4H13.5 M5.5 4V2.5H10.5V4 M4 4L4.5 14H11.5L12 4', fit: 'M2 6V2H6 M10 2H14V6 M14 10V14H10 M6 14H2V10', check: 'M3 8.5L6.5 12L13 4', cube: 'M8 1.5L14 5V11L8 14.5L2 11V5Z M8 8L14 5 M8 8V14.5 M8 8L2 5',
  sketch: 'M2 14L3 10.5L11 2.5L13.5 5L5.5 13Z M9.5 4L12 6.5', extrude: 'M3 11H11V14H3Z M3 11L6 8H14L11 11 M14 8V11L11 14 M8.5 6.5V1.5 M6.5 3.5L8.5 1.5L10.5 3.5', revolve: 'M8 1.5V14.5 M4 4Q1 8 4 12 M12 4Q15 8 12 12 M10.5 11.5L12 12L12.5 10.5',
  sweep: 'M2 13Q6 13 8 8T14 3 M2 11V15 M4 11V15', loft: 'M3 13H9 M6 3H13 M3 13L6 3 M9 13L13 3', fillet: 'M2 14V7Q2 2 7 2H14', chamfer: 'M2 14V7L7 2H14', shell: 'M2 4H14V14H2Z M4 4V12H12V4',
  hole: 'M8 3A5 2 0 1 0 8.01 3 M3 3V12A5 2 0 0 0 13 12V3', lpattern: 'M2 6H5V9H2Z M6.5 6H9.5V9H6.5Z M11 6H14V9H11Z', cpattern: 'M8 1.5A1.5 1.5 0 1 0 8.01 1.5 M13 6A1.5 1.5 0 1 0 13.01 6 M11 12A1.5 1.5 0 1 0 11.01 12 M5 12A1.5 1.5 0 1 0 5.01 12 M3 6A1.5 1.5 0 1 0 3.01 6',
  mirror: 'M8 1.5V14.5 M6 4L2 12H6Z M10 4L14 12H10Z', clash: 'M2 2H10V10H2Z M6 6H14V14H6Z M6 9L9 6 M7 10L10 7', boolean: 'M6 3A4 4 0 1 0 6.01 3 M10 5A4 4 0 1 0 10.01 5', plane: 'M1.5 11L5 4H14.5L11 11Z', variables: 'M3 2Q1.5 8 3 14 M13 2Q14.5 8 13 14 M5.5 5L10.5 11 M10.5 5L5.5 11',
  measure: 'M1.5 10.5L10.5 1.5L14.5 5.5L5.5 14.5Z M4 8L5.5 9.5 M6.5 5.5L8 7 M9 3L10.5 4.5', section: 'M2 2H14V14H2Z M2 8H14', eye: 'M1.5 8Q8 1.5 14.5 8Q8 14.5 1.5 8Z M8 6A2 2 0 1 1 8 10A2 2 0 1 1 8 6',
  theme: 'M8 1.5A6.5 6.5 0 1 0 8 14.5Z', book: 'M2 3H6.5Q8 3 8 4.5V14Q8 12.5 6.5 12.5H2Z M14 3H9.5Q8 3 8 4.5V14Q8 12.5 9.5 12.5H14Z', info: 'M8 1.5A6.5 6.5 0 1 0 8 14.5A6.5 6.5 0 1 0 8 1.5 M8 7V11.5 M8 4.5V5',
  home: 'M2 8L8 2.5L14 8 M4 7V13.5H12V7', cloud: 'M4.5 12.5H12A2.75 2.75 0 0 0 12.2 7A4 4 0 0 0 4.4 6.6A3 3 0 0 0 4.5 12.5Z', upload: 'M4.5 12.5H12A2.75 2.75 0 0 0 12.2 7A4 4 0 0 0 4.4 6.6A3 3 0 0 0 4.5 12.5Z M8 11V7 M6.5 8.5L8 7L9.5 8.5',
  fork: 'M4.5 1.5A1.5 1.5 0 1 1 4.49 1.5 M11.5 1.5A1.5 1.5 0 1 1 11.49 1.5 M4.5 11.5A1.5 1.5 0 1 1 4.49 11.5 M4.5 4.5V11.5 M11.5 4.5V6A2 2 0 0 1 9.5 8H6.5A2 2 0 0 0 4.5 10',
  user: 'M8 2A3 3 0 1 0 8 8A3 3 0 1 0 8 2 M2.5 14Q2.5 9.5 8 9.5Q13.5 9.5 13.5 14', users: 'M6 2.5A2.5 2.5 0 1 1 5.99 2.5 M1.5 13.5A4.5 4.5 0 0 1 10.5 13.5 M10.5 3A2.5 2.5 0 0 1 11 8 M11.5 9.5A4 4 0 0 1 14.5 13.5',
  star: 'M8 1.5L9.9 6.1L14.5 6.5L11 9.6L12.1 14.5L8 12L3.9 14.5L5 9.6L1.5 6.5L6.1 6.1Z', card: 'M1.5 3.5H14.5V12.5H1.5Z M1.5 6.5H14.5 M4 10H7', sync: 'M13 6A5.2 5.2 0 0 0 3.4 4.6 M3 2V5H6 M3 10A5.2 5.2 0 0 0 12.6 11.4 M13 14V11H10',
  signin: 'M6 2.5H13.5V13.5H6 M2 8H9.5 M7 5.5L9.5 8L7 10.5', signout: 'M10 2.5H2.5V13.5H10 M14 8H6.5 M11.5 5.5L14 8L11.5 10.5', keyboard: 'M1.5 4H14.5V12H1.5Z M4 6.5H5 M7 6.5H8 M10 6.5H11 M4 9.5H12',
  pdf: 'M4 1.5h5.5L12.5 4.5V14.5H4Z', beam: 'M1.5 8H14.5 M10.5 4.5L14.5 8L10.5 11.5', ion: 'M8 1.5A6.5 6.5 0 1 1 7.99 1.5 M5 8H11 M8 5V11', link: 'M6.5 9.5L9.5 6.5 M7 11L5.5 12.5A2.1 2.1 0 0 1 2.5 9.5L4.5 7.5A2.1 2.1 0 0 1 7.5 7.5 M9 5L10.5 3.5A2.1 2.1 0 0 1 13.5 6.5L11.5 8.5A2.1 2.1 0 0 1 8.5 8.5',
  // (the sketch's constraints: what each does, drawn; ui/sketcher.js draws them on the sketch as well)
  coincident: 'M2 14L6.4 9.6 M9.6 6.4L14 2 M8 5.8A2.2 2.2 0 1 0 8.01 5.8', horizontal: 'M4.6 8H11.4 M3 6.4A1.6 1.6 0 1 0 3.01 6.4 M13 6.4A1.6 1.6 0 1 0 13.01 6.4', vertical: 'M8 4.6V11.4 M8 1.4A1.6 1.6 0 1 0 8.01 1.4 M8 11.4A1.6 1.6 0 1 0 8.01 11.4',
  parallel: 'M2.5 13.5L8.5 2.5 M7.5 13.5L13.5 2.5', perpendicular: 'M8 2V13.5 M2 13.5H14 M8 9.5H12V13.5', tangent: 'M1.5 14H14.5 M8 4A5 5 0 1 0 8.01 4', equal: 'M3 5.8H13 M3 10.2H13', midpoint: 'M1.5 8H5.8 M10.2 8H14.5 M1.5 5V11 M14.5 5V11 M8 5.8A2.2 2.2 0 1 0 8.01 5.8',
  concentric: 'M8 1.8A6.2 6.2 0 1 0 8.01 1.8 M8 5.4A2.6 2.6 0 1 0 8.01 5.4', symmetric: 'M8 1.5V4 M8 6.7V9.3 M8 12V14.5 M5.2 4.5L1.7 8L5.2 11.5 M10.8 4.5L14.3 8L10.8 11.5', normal: 'M1.5 13.5C4 8 12 8 14.5 13.5 M8 9.4V1.5 M8 6.4H11V10', curvature: 'M1.5 13C2.5 6 5 5.5 8 5.5S13 5 14.5 2 M8 3.3A2.2 2.2 0 1 0 8.01 3.3',
  fix: 'M3.5 7.5H12.5V14H3.5Z M5.3 7.5V4.8A2.7 2.7 0 0 1 10.7 4.8V7.5', oncurve: 'M1.5 12.5C3.5 5 12.5 5 14.5 12.5 M8 4.7A2.2 2.2 0 1 0 8.01 4.7',
  arect: 'M3 9L9 3L13 7L7 13Z', ellipse: 'M8 3.5A6.5 4.5 0 1 0 8.01 3.5', carc: 'M3 12A7 7 0 0 1 10 5 M10 12h.1 M10 12L3 12 M10 12L10 5', cpolygon: 'M8 1.5L14 5V11L8 14.5L2 11V5Z M8 4A4 4 0 1 0 8.01 4',
  spline: 'M2 12C5 2 8 14 11 6S13 3 14 3', conic: 'M2 13Q8 -4 14 13 M2 13L8 3L14 13', silh: 'M3 3V13 M13 3V13 M3 3C5 1.5 11 1.5 13 3 M3 13C5 14.5 11 14.5 13 13', pierce: 'M2 9L8 6L14 9L8 12Z M8 2V7.5 M8 11V14 M8 9.2A0.4 0.4 0 1 0 8.1 9.2', text: 'M3 4V3H13V4 M8 3V13 M6 13H10', image: 'M2 3H14V13H2Z M2 11L6 7L9 10L11 8L14 11 M10.5 6A0.8 0.8 0 1 0 10.6 6', bezier: 'M2 13C4 2 12 2 14 13 M2 13L4 4 M14 13L12 4', usex: 'M2 5L8 2L14 5L8 8Z M2 5V11L8 14V8 M5 12.5L12 4', extend: 'M2 8H9 M9.5 8H11 M13 3V13', split: 'M2 8H6.5 M9.5 8H14 M8 4V12',
  transform: 'M8 1.5V14.5 M1.5 8H14.5 M6 3.5L8 1.5L10 3.5 M6 12.5L8 14.5L10 12.5 M3.5 6L1.5 8L3.5 10 M12.5 6L14.5 8L12.5 10',
  line: 'M2 14L14 2', mline: 'M2 14L14 2 M6.6 8A1.4 1.4 0 1 0 6.61 8', circle3: 'M10.37 2.92A5.6 5.6 0 0 1 13.58 8.49 M11.21 12.59A5.6 5.6 0 0 1 4.79 12.59 M2.42 8.49A5.6 5.6 0 0 1 5.63 2.92 M8 1.3A1.1 1.1 0 1 0 8.01 1.3 M12.85 9.7A1.1 1.1 0 1 0 12.86 9.7 M3.15 9.7A1.1 1.1 0 1 0 3.16 9.7', rect: 'M2 4H14V12H2Z', crect: 'M2 4H14V12H2Z M8 8H8.1', circle: 'M8 2A6 6 0 1 0 8.01 2', arc3: 'M2 12A7 7 0 0 1 14 12', tarc: 'M2 13H7A6 6 0 0 0 13 7', slot: 'M5 4H11A4 4 0 0 1 11 12H5A4 4 0 0 1 5 4Z',
  polygon: 'M8 1.5L14 5V11L8 14.5L2 11V5Z', point: 'M8 6.5A1.5 1.5 0 1 0 8.01 6.5', construct: 'M2 14L4 12 M6 10L8 8 M10 6L12 4', cline: 'M1.5 14.5L5.8 10.2 M8 8h.01 M10.2 5.8L14.5 1.5', use: 'M2 12H14 M8 2V9 M5.5 6.5L8 9L10.5 6.5', trim: 'M3 3L13 13 M3 13L7 9 M9 7L13 3',
  fly: 'M1.5 5.5C4 5.5 6 6.8 7.3 9C8.2 6 10.3 4 13.5 3.2C12 5 11.3 6.8 11.3 8.7L14.5 8.6L12.6 9.6C11.7 12 9.6 13.4 6.7 13.8L4.6 15L5 12.6C2.9 11.2 1.9 8.8 1.5 5.5Z',
  pencil: 'M2.5 13.5L3.5 10L11 2.5L13.5 5L6 12.5Z M9.5 4L12 6.5',
  suppress: 'M14 8a6 6 0 1 1 -12 0a6 6 0 1 1 12 0Z M3.8 3.8L12.2 12.2',
  eyeoff: 'M1.5 8Q8 1.5 14.5 8Q8 14.5 1.5 8Z M2.5 2.5L13.5 13.5', panel: 'M2 2.5H14V13.5H2Z M6 2.5V13.5',
  offset: 'M2 11H10V3 M5 14H13V6', dim: 'M2 12V5 M14 12V5 M2 8.5H14 M4.5 6.5L2 8.5L4.5 10.5 M11.5 6.5L14 8.5L11.5 10.5', select: 'M3 2L3 13L6 10L8.5 14.5L10.5 13.5L8 9H12.5Z',
};
export function cadIcons(root) {
  for (const n of root.querySelectorAll('[data-icon]')) {
    if (n.querySelector(':scope > svg.ic')) continue;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 16 16'); svg.setAttribute('class', 'ic'); svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', CAD_ICONS[n.dataset.icon] || '');
    svg.append(p); n.prepend(svg);
  }
}
/* ---------- the theme: JEKray's, kept as 'jekray-theme', so every app looks alike ---------- */
const THEME_KEY = 'jekray-theme';
export function cadTheme() { try { const v = localStorage.getItem(THEME_KEY); return v === 'light' || v === 'system' ? v : 'dark'; } catch (err) { return 'dark'; } }
export function themeNow() {
  const v = cadTheme(), dark = v === 'dark' || (v === 'system' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.rtTheme = dark ? 'dark' : 'light';
  emit('theme');
}
export function setCadTheme(v) { try { if (v === 'dark') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, v); } catch (err) { /* this visit */ } themeNow(); }
export const isDark = () => document.documentElement.dataset.rtTheme === 'dark';
