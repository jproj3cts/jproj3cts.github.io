import { EMBED, TEST_MODE } from '../../../shared/core/runtime.js';
import { appHooks } from '../../../shared/core/app-hooks.js';
import { accountGate, keepHere } from '../../../shared/ui/pro.js';
import { drwDxf, drwPdf } from '../ui/drawing.js';
import { asmItems, bomOf } from '../ui/assembly.js';
import { bomCsv } from '../core/drawing.js';
import { editGate } from '../ui/app.js';
import { track } from '../../../shared/io/usage.js';
import { CAD_FORMAT, CAD_STORE_KEY, appliedCount, newDoc, newFeature, partLook } from '../core/doc.js';
import { h } from '../../../shared/ui/dom.js';
import { chooseFile } from '../../../jekray/src/io/my-files.js';
import { app, changed, checkpoint, downloadFile, emit, fileText, on, regenNow, safeName, setFile, setStatus, toast } from '../ui/app.js';
import { kernelAsk } from '../page/kernel.js';
import { fit } from '../ui/view3d.js';

/* ==========================================================================
   Files: the .jekcad (the Part Studio as JSON: saving it needs no account), opened from a file or dropped on the
   view; the autosave in this browser (as the other apps keep theirs); STEP imported as a feature; and the parts
   exported as STEP or STL, all of them or one, which needs a free account as JEKion's exports do.
   ========================================================================== */
const SAVE_EVERY = 800;
let saveTimer = null;
export function scheduleSave() {
  if (TEST_MODE || EMBED) return;
  clearTimeout(saveTimer);
  // (ui/pro.js keepHere: kept signed in or not; signed out, a Part Studio cannot be changed anyway)
  saveTimer = setTimeout(() => { if (!keepHere()) return; try { localStorage.setItem(CAD_STORE_KEY, fileText()); setStatus(appHooks.cadCloudLinked && appHooks.cadCloudLinked() ? '' : 'Autosaved in this browser'); } catch (err) { setStatus('Not autosaved: this browser’s storage is full'); } }, SAVE_EVERY);
}
export function restoreSaved() {
  if (TEST_MODE || EMBED) return null;
  try { const d = JSON.parse(localStorage.getItem(CAD_STORE_KEY) || 'null'); return d && d.format === CAD_FORMAT ? d : null; } catch (err) { return null; }
}
/* a document opened in place of this one (Undo brings this one back) */
export function openDocData(d, label, opts) {
  if (!d || typeof d !== 'object' || (d.format && d.format !== CAD_FORMAT)) { toast('That is not a .jekcad file', true); return false; }
  if (!(opts && opts.fresh)) checkpoint();
  setFile(d); app.sel = []; app.editing = null; app.sketch = null; app.picked = null;
  emit('tab'); emit('sel'); emit('sketch'); emit('editing');
  const nm = document.getElementById('docName'); if (nm) nm.value = app.file.name;
  changed();
  regenNow().then(() => fit());
  if (label) toast('Opened ' + label);
  return true;
}
export function newDocument() {
  if (app.doc.features.length && !confirm('Start a new Part Studio? This one stays in Undo, and in its file if you saved it.')) return;
  checkpoint();
  openDocData(newDoc(), null, { fresh: true });
  track('new', 'cad');
}
export function saveFile() {
  downloadFile(safeName(app.file.name) + '.jekcad', fileText(true), 'application/json');
  app.unsaved = false; emit('saved');
  track('save', 'cad-file');
}
export function openFile() {
  const inp = h('input', { type: 'file', accept: '.jekcad,.json,.step,.stp,.stl' });
  inp.addEventListener('change', () => { if (inp.files[0]) openAnyFile(inp.files[0]); });
  inp.click();
}
export async function openAnyFile(file) {
  if (/\.(step|stp|stl)$/i.test(file.name)) return importStep(file);
  let d;
  try { d = JSON.parse(await file.text()); } catch (err) { toast('That file is not a .jekcad (it is not JSON)', true); return false; }
  return openDocData(d, '“' + file.name + '”');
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
  const { data, format } = await importData(file);
  if (data.length > 1.8e6) toast('That file is large: the Part Studio can be saved as a file, but the cloud keeps documents up to 2 MB', true);
  checkpoint();
  const at = appliedCount(app.doc), f = newFeature(app.doc, 'import', Object.assign({ file: file.name, data, format, name: 'Import ' + file.name.replace(/\.(step|stp|stl)$/i, '') }, src ? { src } : {}));
  app.doc.features.splice(at, 0, f);
  if (app.doc.rollback !== null) app.doc.rollback++;
  changed();
  const out = await regenNow();
  const rep = out && out.features.find(r => r.id === f.id);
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
  const base = safeName(app.asm ? app.asm.name || app.file.name : one >= 0 ? partLook(app.doc, ids[0], one).name : app.file.name);
  try {
    const bytes = app.asm ? await kernelAsk(fmt === 'stl' ? 'asmStl' : 'asmStep', { items }) : await kernelAsk(fmt === 'stl' ? 'stl' : 'step', { parts: ids || [] });
    downloadFile(base + (fmt === 'stl' ? '.stl' : '.step'), bytes, fmt === 'stl' ? 'model/stl' : 'model/step');
    track('export', 'cad-' + fmt);
    toast('Exported ' + base + (fmt === 'stl' ? '.stl' : '.step'));
    return true;
  } catch (err) { toast('Could not export: ' + err.message, true); return false; }
}
/* a drawing's sheets as a PDF, a page each (a free account's, as every export is) */
export async function exportPdf() {
  if (!accountGate('export a PDF')) return false;
  const out = await drwPdf();
  if (!out) { toast('Open a Drawing tab first: the + at the foot of the view adds one', true); return false; }
  downloadFile(safeName(out.name) + '.pdf', out.bytes, 'application/pdf');
  track('export', 'cad-pdf');
  toast('Exported ' + safeName(out.name) + '.pdf');
  return true;
}
/* a drawing's sheets as a DXF, for other CAD programs (side by side) */
export async function exportDxf() {
  if (!accountGate('export a DXF')) return false;
  const out = await drwDxf();
  if (!out) { toast('Open a Drawing tab first: the + at the foot of the view adds one', true); return false; }
  downloadFile(safeName(out.name) + '.dxf', out.bytes, 'application/dxf');
  track('export', 'cad-dxf');
  toast('Exported ' + safeName(out.name) + '.dxf');
  return true;
}
/* an assembly's bill of materials as CSV, for a spreadsheet */
export function exportBom() {
  if (!accountGate('export a bill of materials')) return false;
  const rows = app.asm ? bomOf(asmItems(null, true)) : null;
  if (!rows || !rows.length) { toast('Open an Assembly with parts in it first', true); return false; }
  downloadFile(safeName(app.asm.name) + ' BOM.csv', bomCsv(rows), 'text/csv');
  track('export', 'cad-bom');
  toast('Exported ' + safeName(app.asm.name) + ' BOM.csv');
  return true;
}
export function wireFiles() {
  appHooks.cadExportBom = exportBom;
  appHooks.cadExportPdf = exportPdf;
  appHooks.cadExportDxf = exportDxf;
  appHooks.cadSaveLater = scheduleSave;
  on('exportPart', x => exportParts(x.fmt, [x.id]));
  const stage = document.getElementById('stage');
  stage.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); stage.classList.add('dropping'); } });
  stage.addEventListener('dragleave', () => stage.classList.remove('dropping'));
  stage.addEventListener('drop', e => { e.preventDefault(); stage.classList.remove('dropping'); const f = e.dataTransfer.files[0]; if (f) openAnyFile(f); });
  const nm = document.getElementById('docName');
  nm.value = app.file.name;
  nm.addEventListener('change', () => { const v = nm.value.trim(); if (v && v !== app.file.name) { checkpoint(); app.file.name = v; changed(); } });
}
