import { appHooks } from '../core/app-hooks.js';
import { h } from '../ui/dom.js';
import { folderOf, folderWindow } from '../ui/folder-window.js';
import { API_BASE, account, api } from './account.js';

/* ==========================================================================
   Files in the cloud folders, for every app (JEKray, JEKcad, JEKsuite)
   A cloud folder holds projects and, beside them, files an app reads in: an .stl or .step for an object or a part,
   a .zmx or .zar lens, a .dxf to sketch on, a picture. The API keeps the latest upload of each and counts its uploads
   (its version: jek-api/src/files.js). An app that takes a file in keeps its own copy, as it always has, and where it
   came from: src { id, v, name }, so it can say when the file has been uploaded again since (never changing the copy
   unasked). pickCloudFile is the one window every import offers, beside its file from this computer.
   ========================================================================== */
export const FILE_KINDS = {
  stl: { label: 'STL mesh', exts: ['stl'] }, step: { label: 'STEP model', exts: ['step', 'stp'] },
  zmx: { label: 'Zemax lens file', exts: ['zmx'] }, zar: { label: 'Zemax archive', exts: ['zar'] },
  dxf: { label: 'DXF drawing', exts: ['dxf'] },
  png: { label: 'PNG picture', exts: ['png'] }, jpg: { label: 'JPEG picture', exts: ['jpg', 'jpeg'] }, webp: { label: 'WebP picture', exts: ['webp'] },
};
/* a file's kind from its name (null for one the folders do not keep) */
export function fileKind(name) {
  const m = /\.([A-Za-z0-9]+)$/.exec(name || '');
  if (!m) return null;
  const e = m[1].toLowerCase();
  return Object.keys(FILE_KINDS).find(k => FILE_KINDS[k].exts.includes(e)) || null;
}
export const acceptOf = kinds => kinds.flatMap(k => FILE_KINDS[k].exts.flatMap(e => ['.' + e, '.' + e.toUpperCase()])).join(',');
export const MAX_CLOUD_FILE = 50 * 1024 * 1024;

/* a file from this computer kept in a folder ('' or null: the top) */
export const uploadFile = (ws, folder, file) =>
  api('/v1/workspaces/' + ws + '/files?' + new URLSearchParams(Object.assign({ name: file.name }, folder ? { folder } : {})), { method: 'POST', body: file });
/* a file uploaded again over one kept (the same kind), from the version seen */
export const replaceFile = (id, file, version) =>
  api('/v1/files/' + id, { method: 'PUT', body: file, headers: Object.assign({ Accept: 'application/json' }, version ? { 'If-Match': '"' + version + '"' } : {}) });
/* a kept file's bytes, and the version they are */
export async function readCloudFile(id) {
  const res = await fetch(API_BASE + '/v1/files/' + id, { credentials: 'include' });
  if (!res.ok) {
    const body = await res.json().catch(() => null), e = new Error((body && body.error && body.error.message) || 'The file could not be read.');
    e.status = res.status; throw e;
  }
  return { bytes: await res.arrayBuffer(), version: Number((res.headers.get('ETag') || '').replace(/\D/g, '')) || null };
}
/* has a file taken in from the cloud been uploaded again since? (the newer version, or null) */
export async function newerCloudFile(src) {
  if (!src || !src.id || !account) return null;
  try { const m = await api('/v1/benches/' + src.id); return m && m.version > (src.v || 0) ? m.version : null; } catch (err) { return null; }
}

/* ---------- the dialog ----------
   pickCloudFile({ kinds, title, ws, folder }) → { file: File, src: { id, v, name } } for a file from the folders, or
   { file: File, src: null } for one from this computer (kept in the folder shown as well, when the person can and
   leaves its box ticked), or null. It is the folder window (ui/folder-window.js), with From this computer at its foot;
   ws and folder: where it opens (the project's own folder, when it has one).
   With tool (a kind of project kept in the folders, such as 'jekbox'), it lists those in place of files and gives
   { bench } (the list's row: id, name, version); its note and empty are the window's words for them. */
export function pickCloudFile(opts = {}) {
  const kinds = opts.kinds || Object.keys(FILE_KINDS), tool = opts.tool || 'file';
  const kindsSaid = kinds.map(k => FILE_KINDS[k].label.replace(/sh$/, 'she') + 's').join(', ').replace(/, ([^,]*)$/, ' and $1');
  /* a file from this computer, and whether it is kept in the folder shown too: the tick is about that file alone, and goes
     while a file already in the folder is the one chosen */
  const foot = win => {
    const local = h('input', { type: 'file', accept: acceptOf(kinds), hidden: true }), keep = h('input', { type: 'checkbox', id: 'filePickKeep', checked: true });
    const keepRow = h('label', { class: 'rt-fpkeep' }, keep, 'Keep it in this folder too');
    let could = true;
    win.changed(() => {
      const s = win.state();
      if (s.can !== could) keep.checked = could = s.can;
      keep.disabled = !s.can; keepRow.hidden = !!s.file; keepRow.title = s.can ? '' : 'You cannot keep files in this place';
    });
    local.addEventListener('change', async () => {
      const f = local.files && local.files[0], s = win.state(); local.value = '';
      if (!f) return;
      if (!keep.checked || !s.can) { win.finish({ file: f, src: null }); return; }
      win.busy(true);
      try { const m = await uploadFile(s.ws, s.folder, f); win.finish({ file: f, src: { id: m.id, v: m.version, name: m.name } }); }
      catch (err) { appHooks.toast('Not kept in the folder (' + err.message + '): used from this computer only', true); win.finish({ file: f, src: null }); }
    });
    return h('span', { class: 'rt-fpfoot' }, local, h('button', { type: 'button', class: 'rt-btn', id: 'filePickLocal', onclick: () => local.click() }, 'From this computer\u2026'), keepRow);
  };
  return folderWindow({
    title: opts.title || 'Choose a file', app: 'files', at: opts.ws ? { ws: opts.ws, folder: opts.folder || null } : folderOf(appHooks.docLink()),
    words: tool !== 'file' ? opts.note || '' : 'Shows ' + kindsSaid + '.', empty: tool !== 'file' ? opts.empty || 'Nothing here.' : 'Nothing of these kinds here. Take one from this computer below, or keep files in your folders from JEKsuite.',
    want: b => (tool === 'file' ? b.tool === 'file' && kinds.includes(fileKind(b.name)) : b.tool === tool), foot: tool === 'file' ? foot : null,
    take: async ({ file: b }) => {
      if (tool !== 'file') return { bench: b };
      const { bytes, version } = await readCloudFile(b.id);
      return { file: new File([bytes], b.name), src: { id: b.id, v: version || b.version, name: b.name } };
    },
  });
}

/* a file to read in, wherever it is: signed in, the dialog above (the folders, or this computer); signed out, this
   computer's own file dialog. → { file, src } as pickCloudFile gives (src null for a file from this computer) */
let choosing = null;   // (the input held: in no page and held by nothing, the browser can throw it away before its window opens)
export function chooseFile(opts = {}) {
  if (account && account.workspaces && account.workspaces.some(w => w.kind !== 'institution')) return pickCloudFile(opts);
  return new Promise(done => {
    const inp = choosing = h('input', { type: 'file', accept: opts.accept || acceptOf(opts.kinds || Object.keys(FILE_KINDS)) });
    inp.addEventListener('change', () => { choosing = null; if (inp.files[0]) done({ file: inp.files[0], src: null }); });
    inp.click();
  });
}
