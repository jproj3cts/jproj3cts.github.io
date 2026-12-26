import { keptNote } from '../../../shared/ui/stay-note.js';
import { EMBED, TEST_MODE } from '../../../shared/core/runtime.js';
import { appHooks, installHooks } from '../../../shared/core/app-hooks.js';
import { acctWhy, needsShown } from '../../../shared/ui/pro.js';
import { usageDrawn, usageStart, wireUsage } from '../../../shared/io/usage.js';
import { accountLoaded } from '../../../shared/io/account.js';
import {
  AS, addInstance, addSubAssembly, addTab, checkClash, deleteTab, mateApply, mateAxis, mateEdit, mateOpen, matePick,
  poseInstance, renameTab, switchTab, triadPoints, wireAssembly
} from './assembly.js';
import {
  DR, addOverall, addSheet, deleteDim, deleteSheet, drwDxf, drwHint, drwPdf, editNote, fitSheet, removeView, setDrwTool,
  setSheet, setTol, wireDrawing
} from './drawing.js';
import { STD_PLANES, normDoc } from '../core/doc.js';
import { definedEnts } from '../core/sketch.js';
import { regionsOf } from '../core/sketch-tools.js';
import {
  app, cadIcons, cadTheme, changed, checkpoint, closeMenus, editGate, emit, fileText, nameShown, on, redo, regenDone, regenNow,
  regenPending, setCadTheme, setFile, setStatus, stepNow, themeNow, toast, undo, wireBusy, wireMenus
} from './app.js';
import {
  V, cubeLabels, cubePart, editedEdges, fit, flyStart, flyStop, flyTurn, turnStep, initView, pickAt, project, setMode, setSection, viewFrom,
  viewPng, wireCube, wireFly
} from './view3d.js';
import { wireFloat } from './float.js';
import {
  SK, addConstraint, cancelSketch, dimsShown, drawOverlay, finishSketch, modelDimEdit, modelGeom, overlayPick,
  partWay, setDimsShown, setTool, sketchBar, sketchRedo, sketchRight, sketchUndo, startSketch, toScreen, wireSketcher
} from './sketcher.js';
import { closeDialog, editFeature, fieldPick, leaveDialog, okDialog, openFeature, showVariables, wireDialog } from './dialog.js';
import { deleteFeature, deletePart, moveFeature, renderPanel, setRollback, toggleFeatureShown, wirePanel } from './panel.js';
import { deletable, normalToSel, pickHere, selectPick, wirePointer } from './pointer.js';
import {
  begunFrom, cadParts, exportBom, exportDxf, exportParts, exportPdf, importStep, newDocument, openDocData, openFile, restoreSaved,
  saveFile, wireFiles
} from '../io/files.js';
import { isCopy, reopenWork, restoreState, whenKept, wireUnfinished } from '../io/unfinished.js';
import { wireCadAccount } from '../io/cad-account.js';
import { cadOpenShare, cadOpenShort, cadReadShare, cadShare, cadShareHash, wireShare } from '../io/share.js';
import { hereSays } from '../../../shared/io/cloud-save.js';
import { cloud, cloudPush, openCloudBench, openCloudList, saveBench, wireCloud } from '../io/cloud.js';
import { kernelAsk } from '../page/kernel.js';
import { wireNews } from './news.js';
import { APP_VERSION } from './news-data.js';
import { USAGE_CLICKS } from '../io/usage-clicks.js';

/* ==========================================================================
   The page put together: the appHooks, every module's wiring, the Part Studio restored (or a new one), the hashes the
   hub sends (#cloud=<id>, #new), and window.JEKcad for the tests and the console.
   ========================================================================== */
installHooks({ toast, needsShown, renderPanel });
if (!TEST_MODE && !EMBED && !window.name) window.name = 'jekcad';
themeNow();
if (typeof matchMedia === 'function') matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeNow);
const saved = restoreSaved();
setFile(saved || {});
const left = restoreState(saved), began = app.file;
on('icons', el => cadIcons(el));
appHooks.cadCloseDialog = leaveDialog;
wireMenus(); wireSketcher(); wireDialog(); wirePanel(); wireAssembly(); wireDrawing(); wirePointer(); wireFloat(); wireFiles(); wireUnfinished(); wireCube(); wireFly(); wireNews(); wireCadAccount(); wireShare(); wireCloud(); wireUsage(USAGE_CLICKS);
/* the bar's buttons and menus */
const click = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
for (const b of document.querySelectorAll('[data-feature]')) b.addEventListener('click', () => { closeMenus(); openFeature(b.dataset.feature); });
click('btnUndo', () => { if (app.sketch) sketchUndo(); else undo(); }); click('btnRedo', () => { if (app.sketch) sketchRedo(); else redo(); });
click('btnDelete', () => { const del = deletable(); if (del) del(); });
click('btnNew', newDocument); click('btnOpen', openFile); click('btnSave', saveBench); click('btnSaveFile', saveFile); click('btnImportStep', () => importStep());
click('btnExportStep', () => exportParts('step')); click('btnExportStl', () => exportParts('stl'));
click('btnVariables', showVariables); click('btnFit', () => fit()); click('btnNormal', normalToSel);
click('btnSection', () => sectionToggle()); click('secClose', () => sectionToggle());
window.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && !e.shiftKey) { e.preventDefault(); saveBench(); } });
for (const b of document.querySelectorAll('[data-view]:not(.cad-cubeface)')) b.addEventListener('click', () => viewFrom(b.dataset.view));
for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => { setMode(b.dataset.mode); bootModes(); });
function bootModes() { for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-checked', String(b.dataset.mode === V.mode)); }
function themeMenu() { for (const b of document.querySelectorAll('[data-theme]')) b.setAttribute('aria-checked', String(b.dataset.theme === cadTheme())); }
for (const b of document.querySelectorAll('[data-theme]')) b.addEventListener('click', () => { setCadTheme(b.dataset.theme); themeMenu(); });
const filter = document.getElementById('selFilter');
filter.addEventListener('change', () => { app.filter = filter.value; app.hover = null; emit('sel'); });
// the three planes together: hidden if any shows, shown if none does (each has its own eye in the list)
click('btnPlanes', () => { checkpoint(); const hd = app.doc.hide || (app.doc.hide = {}), any = ['top', 'front', 'right'].some(k => !hd[k]); for (const k of ['top', 'front', 'right']) { if (any) hd[k] = true; else delete hd[k]; } changed(); });
click('btnFly', () => { closeMenus(); flyStart(); });
const dimsBtn = document.getElementById('btnDimsShown');
dimsBtn.setAttribute('aria-checked', String(dimsShown()));
dimsBtn.addEventListener('click', () => { setDimsShown(!dimsShown()); dimsBtn.setAttribute('aria-checked', String(dimsShown())); });
on('picked', drawOverlay);
/* the feature list's tab: the list closed, the view has the whole window; kept for the next visit */
const SIDE_KEY = 'jekcad-side';
function sideShown(open) {
  const main = document.getElementById('cadMain'), tab = document.getElementById('sideTab');
  main.classList.toggle('side-off', !open);
  tab.setAttribute('aria-expanded', String(open)); tab.title = open ? 'Hide the feature list' : 'Show the feature list'; tab.setAttribute('aria-label', tab.title);
  tab.firstElementChild.textContent = open ? '‹' : '›';
  try { if (open) localStorage.removeItem(SIDE_KEY); else localStorage.setItem(SIDE_KEY, 'off'); } catch (err) { /* this visit */ }
}
click('sideTab', () => sideShown(document.getElementById('cadMain').classList.contains('side-off')));
try { if (!TEST_MODE && localStorage.getItem(SIDE_KEY) === 'off') sideShown(false); } catch (err) { /* open */ }
click('btnHelpKeys', () => { const d = document.getElementById('helpDialog'); d.showModal(); d.scrollTop = 0; for (const e of d.querySelectorAll('*')) if (e.scrollTop) e.scrollTop = 0; });
click('helpClose', () => document.getElementById('helpDialog').close());
/* Undo and Redo, the arrows and the Edit menu's rows alike, live when there is something to undo or redo: in a sketch
   the sketch's own steps, else the document's; not while a feature's panel is open, as with the keys (the steps would go
   behind it, and its OK would lose them). Delete is live when something it takes away is selected. */
function editShown(named) {
  const panel = !app.sketch && !!app.editing, none = { btnUndo: panel || !(app.sketch ? SK.undo : app.history).length, btnRedo: panel || !(app.sketch ? SK.redoStack : app.future).length };
  for (const [id, off] of Object.entries(none)) for (const b of document.querySelectorAll('#' + id + ', [data-click="' + id + '"]')) b.disabled = off;
  for (const [id, words, key] of [['btnUndo', 'Undo', 'Ctrl+Z'], ['btnRedo', 'Redo', 'Ctrl+Y']]) document.getElementById(id).title = words + (named && !panel && !none[id] ? stepWords(id) : '') + ' (' + key + ')' + (panel ? ': press OK or Cancel in the panel first' : id === 'btnUndo' && none[id] && !app.sketch ? ': nothing done since the page or the document was opened. File › Earlier versions has older copies' : '');
  // (the menu is on the page only while it is open, and is made up as it opens)
  if (named) for (const id of ['btnUndo', 'btnRedo']) { const row = document.querySelector('[data-click="' + id + '"] .cad-did'), says = none[id] ? '' : stepWords(id); row.textContent = id.slice(3) + says; row.parentElement.title = says && id.slice(3) + says; }
  document.getElementById('btnDelete').disabled = !deletable();
}
/* ": delete Hole 1", what the step is, where it can be told; a sketch's own steps have no names */
const stepWords = id => { const w = app.sketch ? '' : stepNow(id === 'btnUndo' ? 'undo' : 'redo'); return w && ': ' + w; };
let nameTimer = null;
const stepAt = () => ['btnUndo', 'btnRedo'].some(id => document.getElementById(id).matches(':hover, :focus-visible'));
for (const ev of ['history', 'sketch', 'doc', 'tab', 'editing']) on(ev, () => { editShown(); clearTimeout(nameTimer); if (stepAt()) nameTimer = setTimeout(() => editShown(true), 60); });
for (const id of ['btnUndo', 'btnRedo']) for (const ev of ['pointerenter', 'focus']) document.getElementById(id).addEventListener(ev, () => editShown(true));
click('btnEdit', () => editShown(true));
wireBusy();
/* the dot at Save (what it means is in the button's own tip too), and the mark of a copy opened from a link */
function savedShown() {
  const b = document.getElementById('btnSave'), d = document.getElementById('saveDot'), tip = b.dataset.needTitle || b.title;
  d.hidden = !app.unsaved; b.title = tip + (app.unsaved ? '. The dot: ' + d.title[0].toLowerCase() + d.title.slice(1) : '');
  if (!b.dataset.needTitle) b.dataset.needTitle = tip;
  document.getElementById('docCopy').hidden = !isCopy();
}
on('saved', savedShown);
on('doc', () => { savedShown(); nameShown(); });
/* the section view: a plane and where along it */
function sectionToggle() {
  const ctl = document.getElementById('sectionCtl'), on2 = ctl.hidden;
  ctl.hidden = !on2;
  document.getElementById('btnSection').setAttribute('aria-checked', String(on2));
  if (!on2) { setSection(null); return; }
  secMiddle(); sectionApply();
}
// (opened, or its plane changed: through the middle of the parts shown, along the way the plane faces)
function secMiddle() {
  const n = STD_PLANES[document.getElementById('secPlane').value].n, at = [...V.parts.values()].flatMap(o => o.userData.p.bbox.map(b => b[0] * n[0] + b[1] * n[1] + b[2] * n[2])), r = document.getElementById('secAt');
  secRange();
  if (at.length) { r.step = 'any'; r.value = String(+((Math.min(...at) + Math.max(...at)) / 2).toFixed(3)); }
}
// the section's slider spans the parts, along the way its plane faces (Front faces -y)
function secRange() {
  const n = STD_PLANES[document.getElementById('secPlane').value].n, at = (app.result ? app.result.parts : []).flatMap(p => p.bbox.map(b => b[0] * n[0] + b[1] * n[1] + b[2] * n[2])), r = document.getElementById('secAt');
  if (at.length) { r.min = String(Math.floor(Math.min(...at) - 1)); r.max = String(Math.ceil(Math.max(...at) + 1)); }
}
function sectionApply() {
  secRange();
  const pl = STD_PLANES[document.getElementById('secPlane').value], at = parseFloat(document.getElementById('secAt').value) || 0, flip = document.getElementById('secFlip').checked;
  setSection({ n: pl.n, o: pl.n.map(v => v * at), flip });
  const box = document.getElementById('secAtBox');
  if (document.activeElement !== box) box.value = String(+at.toFixed(3));
}
/* the offset typed: the slider goes there (past its end, to its end), and what is not a number is put back */
document.getElementById('secAtBox').addEventListener('change', e => {
  const r = document.getElementById('secAt'), v = parseFloat(e.target.value.replace(',', '.'));
  r.step = 'any'; if (Number.isFinite(v)) r.value = String(v);
  e.target.value = String(+(+r.value).toFixed(3)); sectionApply();
});
document.getElementById('secAtBox').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });
document.getElementById('secAt').addEventListener('pointerdown', e => { e.target.step = '0.1'; });
document.getElementById('secPlane').addEventListener('input', secMiddle);
for (const id of ['secPlane', 'secAt', 'secFlip']) document.getElementById(id).addEventListener('input', sectionApply);
on('model', secRange);
/* signed out for sure: said under the bars, and on the empty page, before anything is clicked */
on('account', () => { document.getElementById('acctLine').hidden = !acctWhy('make a part'); renderPanel(); });
click('acctLineGo', () => editGate());
/* the hint line, under the view: what the mouse does. Closed with its ×, this browser remembers it, and the View menu has it
   back; what a tool wants next, once it is part-way, is still said, over the foot of the view */
const hint = document.getElementById('hint'), hintBar = document.getElementById('hintBar'), HINT_KEY = 'jekcad-hint';
function hintOpen(open) {
  hintBar.classList.toggle('off', !open);
  document.getElementById('btnHint').setAttribute('aria-checked', String(open));
  try { if (open) localStorage.removeItem(HINT_KEY); else localStorage.setItem(HINT_KEY, 'off'); } catch (err) { /* this visit */ }
}
click('hintClose', () => { hintOpen(false); toast('The hint line is closed. View › Hint line brings it back'); });
click('btnHint', () => hintOpen(hintBar.classList.contains('off')));
try { if (!TEST_MODE && localStorage.getItem(HINT_KEY) === 'off') hintOpen(false); } catch (err) { /* open */ }
const hintStep = () => hintBar.classList.toggle('step', app.sketch ? partWay() : !!app.drw && DR.tool !== 'select');
new MutationObserver(() => { hint.title = hint.textContent; hintStep(); }).observe(hint, { childList: true, characterData: true, subtree: true });
for (const ev of ['view', 'step', 'sketch', 'tab']) on(ev, hintStep);
const ASM_HINT = 'Drag a part: move it · Ctrl-drag: turn it · Click two faces: the distance between them · Right-drag: orbit · Middle-drag: pan · Wheel: zoom · Insert puts parts in; a mate joins two faces';
const STUDIO_HINT = 'Right-drag: orbit · Middle-drag: pan · Wheel: zoom · Click: select · Double-click a dimension or a face to change it · F: fit';
// (with something chosen, first how to let go of it: each click adds to what is chosen)
const viewHint = () => (app.drw ? drwHint() : (app.sel.length && !app.editing && !AS.mate ? 'Esc: let go of what is chosen · ' : '') + (app.asm ? ASM_HINT : STUDIO_HINT));
const hintView = () => { const t = viewHint(); if (!app.sketch && !app.drw && hint.textContent !== t) hint.textContent = t; };
on('tab', () => { if (!app.sketch) hint.textContent = viewHint(); });
for (const ev of ['sel', 'editing']) on(ev, hintView);
// (in a sketch the hint is the sketcher's: sketchHint in ui/sketcher.js)
on('sketch', () => { if (!app.sketch) hint.textContent = viewHint(); sketchBar(); renderPanel(); });
emit('sketch');
bootModes(); themeMenu();
cadIcons(document);
renderPanel();
savedShown();
initView().then(async () => {
  // (a sketch or a panel that was open as the page closed is opened again, unless another document has come meanwhile)
  const back = !!left && app.file === began && await reopenWork(left);
  if (!back) await regenNow();
  if (!V.fitted && !app.sketch) fit(true);
  usageDrawn();
  if (app.file === began && cadParts(app.file) && !cloud && !TEST_MODE && !document.getElementById('status').textContent) setStatus(hereSays(app.file.name));
  if (app.file !== began || !(back || (saved && cadParts(saved) && !document.getElementById('toast').textContent))) return;
  toast('Your work from ' + whenKept((back && left.t) || begunFrom().keptAt) + ' is back' + (back ? ', with “' + left.f.name + '” open as you left it' : ''));
});
usageStart(saved ? 'cad-restored' : 'cad-fresh');
// (a welcome to someone who came for nothing in particular, and not over anything the page has said since)
// (what it says to do first waits a little for whether anyone is signed in)
if (!saved && !left && !TEST_MODE && !EMBED && !location.hash) Promise.all([new Promise(r => setTimeout(r, 700)), Promise.race([accountLoaded, new Promise(r => setTimeout(r, 2500))])]).then(() => {
  if (app.file !== began || app.editing || app.sketch || document.getElementById('toast').textContent) return;
  toast(acctWhy('make a part') ? 'Welcome to JEKcad. Open the example to look round (File › Open an example), or sign in to make a part: the account is free.' : 'Welcome to JEKcad. Click Sketch, pick the Top plane, draw a rectangle and dimension it (D), then Finish and Extrude.');
});
// #cloud=<id> (or @<version> for a copy) opens a cloud Part Studio; #benches opens JEKsuite; #new starts a new one
const cloudAt = !TEST_MODE && !EMBED && location.hash.match(/^#cloud=([A-Za-z0-9_-]+)(?:@(\d+))?$/);
const cloudHash = async cl => { window.history.replaceState(null, '', location.pathname); await accountLoaded; openCloudBench(cl[1], cl[2] ? Number(cl[2]) : undefined); };
if (cloudAt) cloudHash(cloudAt);
if (!TEST_MODE && !EMBED && location.hash === '#benches') { window.history.replaceState(null, '', location.pathname); openCloudList(); }
// (a document that is nowhere but in this browser is said to be kept, with the way back to it)
const hubNew = () => {
  window.history.replaceState(null, '', location.pathname);
  const was = !cloud && app.unsaved ? { text: fileText(), name: app.file.name } : null;
  openDocData(normDoc({}), null, { fresh: true });
  if (was) keptNote(was.name, 'File \u203a Earlier versions in this browser', () => openDocData(JSON.parse(was.text), null, { unsaved: true }));
};
if (!TEST_MODE && !EMBED && location.hash === '#new') hubNew();
// #p=<the Part Studio itself>: a shared link
const sharedAt = location.hash.match(/^#p=([cd][A-Za-z0-9_-]+)$/);
if (sharedAt) { window.history.replaceState(null, '', location.pathname + location.search); cadOpenShare(sharedAt[1]); }
// #s=<id>: a short link (/c/<id> on the site)
const shortAt = location.hash.match(/^#s=([A-Za-z2-7]{10})$/);
if (shortAt) { window.history.replaceState(null, '', location.pathname + location.search); cadOpenShort(shortAt[1].toUpperCase()); }
if (!TEST_MODE && !EMBED) window.addEventListener('hashchange', () => { const sh = location.hash.match(/^#p=([cd][A-Za-z0-9_-]+)$/); if (sh) { window.history.replaceState(null, '', location.pathname); cadOpenShare(sh[1]); return; } const ss = location.hash.match(/^#s=([A-Za-z2-7]{10})$/); if (ss) { window.history.replaceState(null, '', location.pathname); cadOpenShort(ss[1].toUpperCase()); return; } const cl = location.hash.match(/^#cloud=([A-Za-z0-9_-]+)(?:@(\d+))?$/); if (cl) cloudHash(cl); else if (location.hash === '#new') hubNew(); });
// the tests' and the console's handle on the app
window.JEKcad = {
  version: APP_VERSION, app, sk: SK, view: V,
  doc: () => app.doc, load: d => openDocData(d, null, { fresh: true, unsaved: true }), text: () => fileText(), file: () => app.file,
  regen: regenNow, regenDone, regenIdle: () => !regenPending(), changed, checkpoint, undo, redo,
  openFeature, editFeature, okDialog, closeDialog, fieldPick, startSketch, finishSketch, cancelSketch, setTool, addConstraint,
  deleteFeature, moveFeature, setRollback, exportParts, importStep, saveFile, kernel: kernelAsk, cloudPush,
  pickAt, pickHere, overlayPick, selectPick, project, toScreen, fit, viewFrom, setMode, png: viewPng, sketchOn: () => !!app.sketch,
  share: cadShare, shareHash: cadShareHash, readShare: cadReadShare, openShare: cadOpenShare,
  dr: DR, addOverall, deleteDim, drwPdf, drwDxf, fitSheet, removeView, setDrwTool, exportPdf, exportDxf, addSheet, setSheet, deleteSheet, setTol, editNote, exportBom,
  as: AS, addTab, switchTab, renameTab, deleteTab, addInstance, addSubAssembly, poseInstance, mateOpen, matePick, mateApply, mateAxis, mateEdit, checkClash, triadPoints,
  regionsRan: () => regionsOf.ran || 0, definedRan: () => definedEnts.ran || 0,
  flyStart, flyStop, flyTurn, cubePart, cubeLabels, editedEdges, turnStep, deletePart, modelGeom, modelDimEdit, sketchRight, toggleFeatureShown, setDimsShown,
};
