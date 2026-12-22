import { h } from '../../../shared/ui/dom.js';
import { changed, toast } from '../ui/actions.js';
import { checkpoint } from '../ui/tabs.js';
import { importStl } from '../ui/experimental.js';
import { meshCache, meshHullCache } from '../core/stl.js';
import { importStep, stepElements } from './step.js';
import { stepImportBytes } from '../../../shared/io/step-reader.js';
import { filmFolder } from './film-coats.js';
import { newerCloudFile, pickCloudFile, readCloudFile } from '../../../shared/io/my-files.js';
import { track } from '../../../shared/io/usage.js';

/* ==========================================================================
   JEKray's imports from the cloud folders (the files themselves: io/my-files.js)
   An object's shape (.stl, .step) and a lens file (.zmx, .zar) can come from the person's folders as well as from this
   computer. The bench keeps its own copy, as always; an object also keeps where its shape came from (el.src), so its
   panel says so, and offers the newer upload when the file has been uploaded again (never changing it unasked).
   ========================================================================== */
/* the picker opens on the bench's own folder, when the bench is in the cloud */
const here = () => (filmFolder.ws ? { ws: filmFolder.ws, folder: filmFolder.folder } : {});
/* File › Import › An object from my files…: an .stl or a .step, as from this computer */
export async function importObjectFromCloud(at) {
  const got = await pickCloudFile(Object.assign({ kinds: ['stl', 'step'], title: 'Import an object from my files' }, here()));
  if (!got) return;
  track('import', got.src ? 'cloud-object' : 'object');
  if (/\.(step|stp)$/i.test(got.file.name)) await importStep(got.file, at, got.src || undefined);
  else importStl(got.file, at, null, got.src || undefined);
}
/* an object's panel: Replace its shape from my files… */
export async function replaceShapeFromCloud(el) {
  const got = await pickCloudFile(Object.assign({ kinds: ['stl'], title: 'A new shape for ' + el.name }, here()));
  if (got) importStl(got.file, null, el, got.src || undefined);
}
/* its shape from the file again, as uploaded now: an .stl read again; a STEP file's object made again as it came in
   (the whole file as one object, or the same one of its parts) */
export async function updateShapeFromCloud(el) {
  const s = el.src;
  if (!s) return;
  let got;
  try { got = await readCloudFile(s.id); } catch (err) { toast('Could not read “' + s.name + '”: ' + err.message, true); return; }
  const src = Object.assign({}, s, { v: got.version || s.v });
  if (!/\.(step|stp)$/i.test(s.name)) { importStl(new File([got.bytes], s.name), null, el, src); return; }
  try {
    toast('Reading ' + s.name + '…');
    const res = await stepImportBytes(new Uint8Array(got.bytes), s.name, msg => toast(msg));
    const made = stepElements(res, s.name, el.x, el.y, s.as === 'parts' ? 'parts' : 'one'), one = made[Math.min(s.part || 0, made.length - 1)];
    checkpoint();
    el.mesh = one.mesh; el.units = one.units; el.scale = one.scale; el.src = src;
    meshCache.delete(el.id); meshHullCache.delete(el.id);
    changed(true);
    toast('Updated ' + el.name + '’s shape from version ' + src.v + ' of ' + s.name);
  } catch (err) { toast('Could not read ' + s.name + ': ' + err.message, true); }
}
/* the line in an object's panel: where its shape came from, and the newer upload when there is one */
export function shapeSourceLine(el) {
  const s = el.src;
  if (!s) return null;
  const line = h('p', { class: 'note', style: 'margin-top:0.5rem' }, 'Its shape is from “' + s.name + '” in your files, version ' + s.v + (s.as === 'parts' ? ', part ' + (s.part + 1) : '') + '.');
  newerCloudFile(s).then(v => {
    if (!v || el.src !== s) return;
    line.append(' ', h('button', { type: 'button', class: 'rt-link', onclick: () => updateShapeFromCloud(el) }, 'Version ' + v + ' is there now: update its shape'));
  });
  return line;
}
/* a lens file from my files, into the .zmx dialog (as if chosen from this computer) */
export async function zmxFromCloud(take) {
  const got = await pickCloudFile(Object.assign({ kinds: ['zmx', 'zar'], title: 'A lens file from my files' }, here()));
  if (got) { track('import', got.src ? 'cloud-zmx' : 'zmx'); take([got.file]); }
}
