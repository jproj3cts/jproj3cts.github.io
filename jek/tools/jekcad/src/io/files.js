import { EMBED, TEST_MODE } from '../../../shared/core/runtime.js';
import { appHooks } from '../../../shared/core/app-hooks.js';
import { accountGate, keepHere } from '../../../shared/ui/pro.js';
import { drwDxf, drwPdf } from '../ui/drawing.js';
import { asmItems, bomOf } from '../ui/assembly.js';
import { bomCsv, drawingFile } from '../core/drawing.js';
import { editGate, app, askFirst, nameShown, changed, checkpoint, downloadFile, emit, fileText, on, regenNow, safeName, setFile, stepBack, toast, toastOffStaying, undo } from '../ui/app.js';
import { track } from '../../../shared/io/usage.js';
import { CAD_FORMAT, CAD_STORE_KEY, UNTITLED, appliedCount, exportName, nameIdea, newDoc, newFeature, partLook, untitled } from '../core/doc.js';
import { stepName } from '../core/stepnames.js';
import { h } from '../../../shared/ui/dom.js';
import { chooseFile } from '../../../shared/io/my-files.js';
import { kernelAsk } from '../page/kernel.js';
import { fit } from '../ui/view3d.js';
import { benchKeeper, earlierDialog, keptHead, linkKept, wireKeeper } from '../../../shared/io/earlier.js';
import { placeNew, placeNow } from '../../../shared/core/bench-place.js';
import { copyHere, keepState, leftOf, openLeaves, openWork, reopenWork } from './unfinished.js';
import { cloud, cloudOpening, saveBench, saver, savesToCloud } from './cloud.js';
import { downloaded } from '../../../shared/io/cloud-save.js';
import { savedShown } from '../../../shared/io/saved-line.js';

/* ==========================================================================
   Files: the .jekcad (the Part Studio as JSON: saving it needs no account), opened from a file or dropped on the
   view; the autosave in this browser (as the other apps keep theirs); STEP imported as a feature; and the parts
   exported as STEP or STL, all of them or one, which needs a free account as JEKion's exports do.
   ========================================================================== */
const SAVE_EVERY = 800;
let saveTimer = null;
export const keeper = benchKeeper({
  store: CAD_STORE_KEY, snaps: 'jek-cad-snapshots', bench: () => JSON.parse(fileText()), link: () => cloud,
  may: () => !TEST_MODE && !EMBED && !!app.file && keepHere(), parts: cadParts,
});
/* how much is in a document: the features of its Part Studios, an Assembly's parts, a Drawing's views */
export function cadParts(d) { return (d.tabs || [d]).reduce((n, t) => { const x = t.doc || t; return n + ['features', 'instances', 'views'].reduce((k, a) => k + (Array.isArray(x[a]) ? x[a].length : 0), 0); }, 0); }
/* the document and its cloud link, kept now */
export function keepWorkNow(handed) { clearTimeout(saveTimer); saveTimer = null; try { keeper.write(handed); keepState(handed); savedShown(); return true; } catch (err) { savedShown(); return false; } }
export function scheduleSave() {
  if (TEST_MODE || EMBED) return;
  clearTimeout(saveTimer);
  // (ui/pro.js keepHere: kept signed in or not; signed out, a Part Studio cannot be changed anyway)
  saveTimer = setTimeout(() => { saveTimer = null; if (keepHere()) keepWorkNow(); }, SAVE_EVERY);
}
let restoredLink = null, begun = {};
/* which page kept the autosave this one began from, and when (io/unfinished.js) */
export const begunFrom = () => begun;
export const savedLink = () => restoredLink;
export function restoreSaved() {
  if (TEST_MODE || EMBED) return null;
  try { const text = keeper.begin((location.hash.match(/^#cloud=([A-Za-z0-9_-]+)(?::\w+)?$/) || [])[1]), d = JSON.parse(text || 'null'); begun = keptHead(text); if (d && d.format === CAD_FORMAT) { restoredLink = linkKept(d, JSON.parse(localStorage.getItem('jek-cad-cloud-link') || 'null')); return d; } } catch (err) { /* nothing kept */ }
  return null;
}
export function earlierVersions() {
  earlierDialog(keeper, { word: ['feature', 'features'], thing: 'the document', now: () => fileText(), open: async (d, when) => {
    // (with a sketch or a panel that was open in it when it was left, if that is the one kept)
    const left = leftOf(d);
    if (!openDocData(d, null, { unsaved: true })) return;
    const back = left && await reopenWork(left);
    toast('Opened the version from ' + when + (back ? ', with “' + left.f.name + '” open as it was left' : '') + '. Undo brings the last one back.');
  } });
}
/* a document opened in place of this one (Undo brings this one back, with the sketch or the panel that was open in it).
   stay: a newer version of the same one, on the tab and in the view there are; copy: from a shared link; unsaved: it is
   nowhere but in this browser (an earlier version) */
export function openDocData(d, label, opts) {
  if (!d || typeof d !== 'object' || (d.format && d.format !== CAD_FORMAT)) { toast('That is not a .jekcad file', true); return false; }
  const text = fileText(), name = app.file.name;            // (what leaves: a copy kept here, and its last changes for its own cloud copy)
  keeper.keep('Before opening ' + (d.name || 'another document'));
  const back = openLeaves();
  toastOffStaying();
  if (!(opts && opts.fresh)) { checkpoint(); if (back) stepBack(() => { undo(); back(); }, 'open another document'); }
  setFile(d, opts && opts.stay); app.sel = []; app.editing = null; app.sketch = null; app.picked = null;
  emit('tab'); emit('sel'); emit('sketch'); emit('editing');
  nameShown();
  if (cloudOpening) placeNew(cloud); else saver.leave(text, name);
  copyHere(!!(opts && opts.copy));
  changed();
  // (as it was opened, or empty: nothing in it to save yet)
  app.unsaved = !!(opts && opts.unsaved); emit('saved');
  regenNow().then(() => { if (!(opts && opts.stay)) fit(); });
  if (label) toast('Opened ' + label);
  return true;
}
/* asked before another document takes this one's place, only when something would go that is not saved: an open sketch or
   panel counts. True to go on */
async function mayLeave(title, go) {
  const open = openWork();
  return !(app.unsaved || open) || askFirst(title, 'This one goes from the page. Undo brings it back, until you close or reload the page.' + (open ? ' “' + open.f.name + '” is not finished: Save leaves it out, and Undo opens it again as it is.' : ''), go);
}
/* a part made already, to look at, turn, measure and section: no account is needed for any of that */
export async function openExample() {
  if (!await mayLeave('Open the example?', 'Open it')) return false;
  let d;
  try { const r = await fetch('demos/lens-mount-plate.jekcad'); if (!r.ok) throw new Error('the site gave ' + r.status); d = await r.json(); }
  catch (err) { toast('Could not open the example: ' + err.message, true); return false; }
  if (!openDocData(d)) return false;
  toast('This is an example, a plate that holds a lens. Turn it with the right mouse button held down, and click a face or an edge to measure it');
  return true;
}
export async function newDocument() {
  // (nothing in it yet, and nothing beside it: a new one would be the same, with an Undo step for nothing)
  if (app.file.tabs.length === 1 && !app.sketch && !app.editing && !app.doc.features.length && !app.doc.variables.length && !cloud) { toast('This document is new already: nothing has been drawn in it'); return; }
  if (!await mayLeave('Start a new document?', 'Start new')) return;
  if (openDocData(newDoc())) toast('A new document. Undo brings the last one back');
  track('new', 'cad');
}
/* ---------- the document's name ---------- */
/* a document without a name is asked for one as it is first saved, once: true when it can be saved */
let nameless = 0;                                   // (the document whose name was left Untitled when asked)
const named = v => { app.file.name = v; nameShown(); emit('doc'); scheduleSave(); };
export const nameOffer = () => (untitled(app.file.name) ? nameIdea(app.file, new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })) : app.file.name);
function nameFirst() {
  if (!untitled(app.file.name) || nameless === placeNow()) return true;
  if (document.getElementById('nameDialog')) return false;           // (asked already: Ctrl+S pressed again)
  return new Promise(res => {
    let out = false;
    const inp = h('input', { type: 'text', id: 'nameBox', value: nameOffer(), spellcheck: 'false', maxlength: '120' });
    const goes = h('p', { class: 'rt-subsmall', id: 'nameGoes' }), sayGoes = () => { goes.textContent = 'It is downloaded to this computer as ' + safeName(inp.value.trim() || UNTITLED) + '.jekcad.'; };
    inp.addEventListener('input', sayGoes); sayGoes();
    const dlg = h('dialog', { class: 'rt-dialog', id: 'nameDialog', 'aria-labelledby': 'nameTitle' }, h('h2', { id: 'nameTitle' }, 'Name this document'),
      h('form', { method: 'dialog', onsubmit: e => { e.preventDefault(); const v = inp.value.trim(); if (!v) { inp.focus(); return; } out = true; if (v === UNTITLED) nameless = placeNow(); named(v); dlg.close(); } },
        h('div', { class: 'rt-rows' }, h('div', { class: 'rt-f wide' }, h('label', { for: 'nameBox' }, 'Name'), inp)), goes,
        h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => dlg.close() }, 'Cancel'), h('button', { class: 'rt-btn primary', type: 'submit', id: 'nameSave' }, 'Save'))));
    dlg.addEventListener('close', () => { dlg.remove(); res(out); });
    document.body.append(dlg); dlg.showModal(); inp.select();
  });
}
export async function saveFile() {
  if (!await nameFirst()) return;
  const name = safeName(app.file.name) + '.jekcad';
  downloadFile(name, fileText(true), 'application/json'); { const old = !!cloud && cloud.dirty && !savesToCloud(); toast(downloaded(name, old)); }
  if (!savesToCloud() && !(cloud && cloud.dirty)) { app.unsaved = false; emit('saved'); }
  track('save', 'cad-file');
}
/* saved before something goes (ui/app.js askFirst): in the cloud, once its dialog there is done with, or as a file. Is it kept */
async function keepFirst() {
  await saveBench();
  const dlg = document.getElementById('cloudNewDialog');
  if (dlg && dlg.open) await new Promise(r => dlg.addEventListener('close', () => setTimeout(r), { once: true }));
  if (app.unsaved) toast('It was not saved, so nothing has been changed', true);
  return !app.unsaved;
}
let opening = null;   // (held until its window is answered, as chooseFile's is)
export function openFile() {
  const inp = opening = h('input', { type: 'file', accept: '.jekcad,.json,.step,.stp,.stl' });
  inp.addEventListener('change', () => { opening = null; if (inp.files[0]) openAnyFile(inp.files[0]); });
  inp.click();
}
export async function openAnyFile(file) {
  if (/\.(step|stp|stl|dxf|png|jpe?g|webp)$/i.test(file.name)) return importStep(file);
  let d;
  try { d = JSON.parse(await file.text()); } catch (err) { toast(/\.(jekcad|json)$/i.test(file.name) ? 'That file is not a .jekcad (it is not JSON)' : await notModel(file), true); return false; }
  return openDocData(d, '“' + file.name + '”');
}
/* why a file cannot be imported as a model, by its name ('' for one that can be tried: a STEP file under another name too) */
export async function notModel(file) {
  if (/\.(step|stp|stl)$/i.test(file.name)) return '';
  if (/\.dxf$/i.test(file.name)) return 'A DXF drawing goes into a sketch: press Sketch, choose a plane, then Insert a DXF drawing';
  if (/\.(png|jpe?g|webp)$/i.test(file.name)) return 'A picture goes into a sketch: press Sketch, choose a plane, then Insert a picture';
  if (/\.jekcad$/i.test(file.name)) return '“' + file.name + '” is a JEKcad document: use File › Open';
  if (/^\s*ISO-10303-21/.test(await file.slice(0, 200).text())) return '';
  return 'JEKcad cannot read “' + file.name + '”: it imports STEP and STL files, and opens .jekcad files';
}
/* what an Import feature keeps of its file: a STEP file's text, or an STL file's bytes as base64 (it may be binary) */
export async function importData(file) {
  if (!/\.stl$/i.test(file.name)) return { data: await file.text(), format: 'step' };
  const b = new Uint8Array(await file.arrayBuffer());
  let bin = '';
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return { data: btoa(bin), format: 'stl' };
}
/* a STEP or STL file as an Import feature at the rollback bar: each solid in it a part
   (from this computer, or, signed in, from the cloud folders too: then the feature keeps where it came from, src) */
export async function importStep(file, src) {
  if (!editGate()) return false;
  if (!file) { chooseFile({ kinds: ['step', 'stl'], title: 'Import a STEP or STL file' }).then(got => { if (got) importStep(got.file, got.src); }); return false; }
  const no = await notModel(file);
  if (no) { toast(no, true); return false; }
  const { data, format } = await importData(file);
  if (data.length > 9.5e6) toast('That file is large: the Part Studio can be saved as a file, but the cloud keeps documents up to 10 MB', true);
  const future = app.future.slice(), unsaved = app.unsaved;
  checkpoint();
  const step = app.history[app.history.length - 1], doc = app.doc, plain = file.name.replace(/\.(step|stp|stl)$/i, '');
  const at = appliedCount(doc), f = newFeature(doc, 'import', Object.assign({ file: file.name, data, format, name: 'Import ' + plain }, src ? { src } : {}));
  doc.features.splice(at, 0, f);
  if (doc.rollback !== null) doc.rollback++;
  // (one part: named as the file names it, or by the file. Several keep their numbers)
  const named = (format === 'step' && stepName(data)) || plain.trim().slice(0, 80);
  if (named) doc.parts[f.id] = { name: named };
  changed();
  const out = await regenNow();
  const rep = out && out.features.find(r => r.id === f.id);
  if (rep && rep.ok && rep.info.solids > 1 && doc.parts[f.id] && doc.parts[f.id].name === named) { delete doc.parts[f.id].name; changed(); }
  // a file that could not be read leaves nothing behind: no feature, and Undo and Redo as they were (nothing else done meanwhile)
  if (rep && !rep.ok && app.doc === doc && !app.editing && !app.sketch && app.history[app.history.length - 1] === step) {
    doc.features.splice(doc.features.indexOf(f), 1); delete doc.parts[f.id];
    if (doc.rollback !== null) doc.rollback--;
    app.history.pop(); app.future.push(...future); emit('history');
    changed(); app.unsaved = unsaved; emit('saved');
    toast('Could not import ' + file.name + ': ' + rep.error, true);
    return false;
  }
  if (rep && rep.ok) { toast('Imported ' + file.name + ': ' + rep.info.solids + ' solid' + (rep.info.solids === 1 ? '' : 's') + (format === 'stl' ? ' from ' + rep.info.triangles + ' triangles, taken as millimetres' + (rep.info.open ? ' (' + rep.info.open + ' open surface' + (rep.info.open === 1 ? '' : 's') + ' left out)' : '') : '')); fit(); }
  else if (rep) toast('Could not import ' + file.name + ': ' + rep.error, true);
  track('import', format === 'stl' ? 'cad-stl' : 'cad-step');
  return true;
}
/* ---------- exports: STEP and STL, of every part or one ---------- */
export async function exportParts(fmt, ids) {
  if (!accountGate('export ' + (fmt === 'stl' ? 'STL' : 'STEP') + ' files')) return false;
  if (app.drw) { toast('A drawing exports as a PDF. For STEP or STL, open the Part Studio or the Assembly it is of.', true); return false; }
  // an assembly: its parts where they are placed (the ones selected, or all that show), as one file
  const items = app.asm ? asmItems(ids && ids.length ? ids : null) : null;
  const parts = app.asm ? items : app.result ? app.result.parts : [];
  if (!parts.length) { toast('There are no parts to export yet', true); return false; }
  const one = !app.asm && ids && ids.length === 1 ? parts.findIndex(p => p.id === ids[0]) : -1;
  const base = safeName(exportName(app.file, app.asm || app.doc, one >= 0 ? partLook(app.doc, ids[0], one).name : ''));
  try {
    const bytes = app.asm ? await kernelAsk(fmt === 'stl' ? 'asmStl' : 'asmStep', { items }) : await kernelAsk(fmt === 'stl' ? 'stl' : 'step', { parts: ids || [], name: base });
    downloadFile(base + (fmt === 'stl' ? '.stl' : '.step'), bytes, fmt === 'stl' ? 'model/stl' : 'model/step');
    track('export', 'cad-' + fmt);
    toast('Exported ' + base + (fmt === 'stl' ? '.stl' : '.step') + ', in mm');
    return true;
  } catch (err) { toast('Could not export: ' + err.message, true); return false; }
}
/* a drawing's sheets as a PDF, a page each (a free account's, as every export is) */
export async function exportPdf() {
  if (!accountGate('export a PDF')) return false;
  const out = await drwPdf();
  if (!out) { toast('Open a Drawing tab first: the + at the foot of the view adds one', true); return false; }
  const name = safeName(drawingFile(app.drw, untitled(app.file.name) ? '' : app.file.name)) + '.pdf';
  downloadFile(name, out.bytes, 'application/pdf');
  track('export', 'cad-pdf');
  toast('Exported ' + name);
  return true;
}
/* a drawing's sheets as a DXF, for other CAD programs (side by side) */
export async function exportDxf() {
  if (!accountGate('export a DXF')) return false;
  const out = await drwDxf();
  if (!out) { toast('Open a Drawing tab first: the + at the foot of the view adds one', true); return false; }
  const name = safeName(drawingFile(app.drw, untitled(app.file.name) ? '' : app.file.name)) + '.dxf';
  downloadFile(name, out.bytes, 'application/dxf');
  track('export', 'cad-dxf');
  toast('Exported ' + name);
  return true;
}
/* an assembly's bill of materials as CSV, for a spreadsheet */
export function exportBom() {
  if (!accountGate('export a bill of materials')) return false;
  const rows = app.asm ? bomOf(asmItems(null, true)) : null;
  if (!rows || !rows.length) { toast('Open an Assembly with parts in it first', true); return false; }
  const name = safeName(exportName(app.file, app.asm)) + ' BOM.csv';
  downloadFile(name, bomCsv(rows), 'text/csv');
  track('export', 'cad-bom');
  toast('Exported ' + name);
  return true;
}
export function wireFiles() {
  appHooks.cadExportBom = exportBom; appHooks.cadKeepFirst = keepFirst;
  appHooks.cadExportPdf = exportPdf;
  appHooks.cadExportDxf = exportDxf;
  appHooks.cadSaveLater = scheduleSave;
  wireKeeper(keeper, () => { const on = !!saveTimer; clearTimeout(saveTimer); saveTimer = null; return on; });
  document.getElementById('btnSnaps').addEventListener('click', earlierVersions);
  on('exportPart', x => exportParts(x.fmt, [x.id]));
  const stage = document.getElementById('stage');
  stage.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); stage.classList.add('dropping'); } });
  stage.addEventListener('dragleave', () => stage.classList.remove('dropping'));
  stage.addEventListener('drop', e => { e.preventDefault(); stage.classList.remove('dropping'); const f = e.dataTransfer.files[0]; if (f) openAnyFile(f); });
  const nm = document.getElementById('docName');
  on('example', openExample); document.getElementById('btnExample').addEventListener('click', openExample);
  nameShown();
  nm.addEventListener('focus', () => { if (untitled(nm.value)) nm.select(); });
  nm.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { if (e.key === 'Escape') nm.value = app.file.name; nm.blur(); } });
  // (a first name is no step to undo: undoing past it leaves the name, ui/app.js)
  nm.addEventListener('change', () => { const v = nm.value.trim(); if (v && v !== app.file.name) { if (!untitled(app.file.name)) checkpoint(); app.file.name = v; changed(); } });
  nm.addEventListener('blur', nameShown);
}
