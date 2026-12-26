import { EMBED, TEST_MODE } from '../../../shared/core/runtime.js';
import { appHooks } from '../../../shared/core/app-hooks.js';
import { goal, track } from '../../../shared/io/usage.js';
import { ION_FORMAT, ION_STORE_KEY } from '../core/units.js';
import { cloud, cloudOpening, project, setFuture, setHistory, setSelectedId } from '../state/project.js';
import { checkpoint, demoProject, loadProject, serialize } from '../state/elements.js';
import { changed, downloadFile, markUnsaved, safeFileName, setStatus, toast, updateUndoButtons } from '../ui/actions.js';
import { fitView } from '../ui/render.js';
import { importCad } from './step.js';
import { accountGate, keepHere, workChanged } from '../../../shared/ui/pro.js';
import { benchKeeper, earlierDialog, linkKept, wireKeeper } from '../../../shared/io/earlier.js';
import { placeNew } from '../../../shared/core/bench-place.js';
import { saveBench, saver, savesToCloud } from './cloud.js';
import { downloaded, hereSays } from '../../../shared/io/cloud-save.js';

/* ==========================================================================
   Files: saving and opening .jekion files, the autosave in this browser, a new bench, the examples, and what to
   do with a file dropped on the bench (a bench, or CAD to bring in as electrodes).
   ========================================================================== */
export let saveTimer = null;
export const keeper = benchKeeper({
  store: ION_STORE_KEY, snaps: 'jek-ion-snapshots', bench: serialize, link: () => cloud,
  may: () => !TEST_MODE && !EMBED && !!project && keepHere(), parts: d => ['electrodes', 'ions', 'detectors'].reduce((n, k) => n + (d[k] || []).length, 0),
});
/* the bench and its cloud link, kept now */
export function keepWorkNow(handed) { clearTimeout(saveTimer); saveTimer = null; try { keeper.write(handed); } catch (err) { setStatus('This browser has no room to keep your work. Use File \u203a Save as .jekion to keep it as a file.'); } }
export function scheduleSave() {
  if (TEST_MODE || EMBED || !project) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    if (!keepHere()) { workChanged(); setStatus('Not saved: a free account keeps your work'); return; }
    if (!cloud) setStatus(hereSays(project.name));                       // a cloud bench's status is the cloud's
    keepWorkNow();
  }, 350);
}
let restoredLink = null, here = false;
/* whether the page began from a bench kept in this browser */
export const savedHere = () => here;
export const savedLink = () => restoredLink;
export function restoreSaved() {
  if (TEST_MODE || EMBED) return null;
  try { const d = JSON.parse(keeper.begin() || 'null'); if (d && d.format === ION_FORMAT) { here = true; restoredLink = linkKept(d, JSON.parse(localStorage.getItem('jek-ion-cloud-link') || 'null')); return d; } } catch (err) { /* nothing kept */ }
  return null;
}
/* another bench is about to come in place of this one: a copy kept, and what its cloud copy needs as it leaves */
function leaving(why) { keeper.keep(why); return { text: JSON.stringify(serialize()), name: project.name }; }
const left = was => { if (cloudOpening) placeNew(cloud); else saver.leave(was.text, was.name); };
export function earlierVersions() {
  earlierDialog(keeper, { word: ['thing', 'things'], thing: 'the bench', now: () => JSON.stringify(serialize()), open: (d, when) => { if (openProjectData(d, d.name)) toast('Opened the version from ' + when + '. Undo brings the last one back.'); } });
}
export function saveFile() {
  if (!accountGate('save the bench as a file')) return;
  const name = safeFileName(project.name) + '.jekion';
  downloadFile(name, new Blob([JSON.stringify(serialize(), null, 2)], { type: 'application/json' }));
  toast(downloaded(name, !!cloud && cloud.dirty && !savesToCloud())); if (!savesToCloud() && !(cloud && cloud.dirty)) markUnsaved(false); goal('save');
}
/* a project's data opened onto the bench (undoable), with a note of what was changed on the way */
export function openProjectData(d, name, opts = {}) {
  if (!d || typeof d !== 'object') { toast('That is not a JEKion bench', true); return false; }
  if (d.format && d.format !== ION_FORMAT) { toast('That is a ' + d.format + ' file, not a JEKion bench' + (d.format === 'jekray' ? ': open it in JEKray' : ''), true); return false; }
  const was = leaving('Before opening ' + (d.name || name || 'a bench'));
  checkpoint();
  loadProject(d);
  if (name && !d.name) project.name = String(name).replace(/\.jekion$/i, '').slice(0, 80);
  setSelectedId(null);
  if (opts.fresh) { setHistory([]); setFuture([]); }
  left(was);
  appHooks.ionViewMenu();
  changed(true); fitView(); markUnsaved(false);
  return true;
}
export function openFile(file) {
  const rd = new FileReader();
  rd.onload = () => { try { openProjectData(JSON.parse(rd.result), file.name); toast('Opened ' + file.name); track('import', 'jekion'); } catch (err) { toast('Could not read ' + file.name + ': ' + err.message, true); } };
  rd.readAsText(file);
}
export function newProject() {
  const was = leaving('Before New');
  checkpoint();
  const P = demoProject(); P.electrodes = []; P.ions = []; P.detectors = []; P.name = 'Untitled';
  loadProject(P); setSelectedId(null);
  left(was);
  appHooks.ionViewMenu(); changed(true); fitView(); markUnsaved(false);
}
/* an example by name: demos/<name>.jekion */
export async function openDemo(name, undoable) {
  try {
    if (!/^[a-z0-9-]+$/.test(name)) throw new Error('there is no example by that name');
    const res = await fetch('demos/' + name + '.jekion');
    if (!res.ok) throw new Error('that example could not be fetched');
    const data = await res.json();
    openProjectData(data, data.name || name, { fresh: !undoable }); track('example', 'ion-' + name);
    updateUndoButtons();
  } catch (err) { toast('Could not open the example: ' + err.message, true); }
}
/* a file dropped on the bench, or chosen */
export function openDropped(file, at) {
  const n = file.name.toLowerCase();
  if (/\.(step|stp|stl)$/.test(n)) { importCad(file, at); return; }
  if (/\.(jekion|json)$/.test(n)) { openFile(file); return; }
  if (/\.jekray$/.test(n)) { toast(file.name + ' is a JEKray bench: open it in JEKray', true); return; }
  toast('Drop a .jekion bench, or a .step or .stl file to bring in as electrodes', true);
}
export function wireOpen() {
  const fj = document.getElementById('fileJekion'), fc = document.getElementById('fileCad');
  document.getElementById('btnOpen').addEventListener('click', () => fj.click());
  fj.addEventListener('change', () => { if (fj.files[0]) openFile(fj.files[0]); fj.value = ''; });
  document.getElementById('btnImportCad').addEventListener('click', () => fc.click());
  fc.addEventListener('change', () => { for (const f of fc.files) importCad(f, null); fc.value = ''; });
  document.getElementById('btnSave').addEventListener('click', saveBench);
  document.getElementById('btnSaveFile').addEventListener('click', saveFile);
  appHooks.ionSave = saveBench;
  const dlg = document.getElementById('newDialog');
  document.getElementById('btnNew').addEventListener('click', () => { if (project.electrodes.length || project.ions.length) dlg.showModal(); else newProject(); });
  document.getElementById('newCancel').addEventListener('click', () => dlg.close());
  document.getElementById('newConfirm').addEventListener('click', () => { dlg.close(); newProject(); toast('A new bench. Undo brings the old one back.'); });
  document.getElementById('importClose').addEventListener('click', () => document.getElementById('importDialog').close());
  appHooks.keepNow = () => { if (!cloud) scheduleSave(); };
  wireKeeper(keeper, () => { const on = !!saveTimer; clearTimeout(saveTimer); saveTimer = null; return on; });
  document.getElementById('btnSnaps').addEventListener('click', earlierVersions);
}
