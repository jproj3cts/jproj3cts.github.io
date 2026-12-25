import { appHooks } from '../core/app-hooks.js';
import { h } from '../ui/dom.js';
import { API_BASE, account, api } from './account.js';

/* ==========================================================================
   Files in the cloud folders, for every app (JEKray, JEKcad, JEKsuite)
   A cloud folder holds projects and, beside them, files an app reads in: an .stl or .step for an object or a part,
   a .zmx or .zar lens, a .dxf to sketch on, a picture. The API keeps the latest upload of each and counts its uploads
   (its version: jek-api/src/files.js). An app that takes a file in keeps its own copy, as it always has, and where it
   came from: src { id, v, name }, so it can say when the file has been uploaded again since (never changing the copy
   unasked). pickCloudFile is the one dialog every import offers, beside its file from this computer.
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
/* the kept files' listing: a folder's files of these kinds, and its folders */
async function listHere(ws, folder, tool = 'file') {
  const [{ folders }, { benches, role, active }] = await Promise.all([api('/v1/workspaces/' + ws + '/folders'),
    api('/v1/workspaces/' + ws + '/benches?' + new URLSearchParams({ tool, folder: folder || '' }))]);
  return { folders, files: benches, can: active && ['owner', 'admin', 'editor'].includes(role) };
}
/* has a file taken in from the cloud been uploaded again since? (the newer version, or null) */
export async function newerCloudFile(src) {
  if (!src || !src.id || !account) return null;
  try { const m = await api('/v1/benches/' + src.id); return m && m.version > (src.v || 0) ? m.version : null; } catch (err) { return null; }
}

/* a folder's mark in the list (the folder icon JEKsuite and the apps' menus draw) */
function folderIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', '0 0 16 16'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'rt-fpico');
  p.setAttribute('d', 'M1.5 3.5H6L7.5 5H14.5V13H1.5Z'); svg.append(p);
  return svg;
}
/* ---------- the dialog ----------
   pickCloudFile({ kinds, title, ws, folder }) → { file: File, src: { id, v, name } } for a file from the folders, or
   { file: File, src: null } for one from this computer (kept in the folder shown as well, when the person can and
   leaves its box ticked), or null. ws and folder: where it opens (the project's own folder, when it has one).
   With tool (a kind of project kept in the folders, such as 'jekbox'), the same dialog lists those in place of files
   and gives { bench } (the list's row: id, name, version); its note and empty are the dialog's words for them. */
const PICK = { ws: null, folder: null };
export function pickCloudFile(opts = {}) {
  const kinds = opts.kinds || Object.keys(FILE_KINDS), tool = opts.tool || 'file';
  const places = account ? account.workspaces.filter(w => w.kind !== 'institution') : [];
  // (signed out for sure: the window with the ways in, as whatever else needs an account opens it)
  const who = appHooks.account();
  if (!places.length && who.on && who.known && !who.signedIn) { appHooks.exportSignIn('use the files in your cloud folders'); return Promise.resolve(null); }
  if (!places.length) { appHooks.toast('Sign in to use the files in your cloud folders', true); return Promise.resolve(null); }
  const at = { ws: opts.ws || PICK.ws || (places.find(w => w.kind === 'personal') || places[0]).id, folder: opts.ws ? opts.folder || null : PICK.folder };
  if (!places.some(w => w.id === at.ws)) Object.assign(at, { ws: places[0].id, folder: null });
  return new Promise(done => {
    const dlg = h('dialog', { class: 'rt-dialog rt-wide rt-filepick', id: 'filePickDialog', 'aria-labelledby': 'filePickTitle' });
    const where = h('div', { class: 'rt-fpwhere' }), list = h('div', { class: 'rt-fplist', role: 'list' }), foot = h('div', { class: 'rt-actions' });
    const note = h('p', { class: 'rt-subsmall' }, tool !== 'file' ? opts.note || '' : 'Shows ' + kinds.map(k => FILE_KINDS[k].label.replace(/sh$/, 'she') + 's').join(', ').replace(/, ([^,]*)$/, ' and $1') + '.');
    let finished = false;
    const finish = v => { if (finished) return; finished = true; Object.assign(PICK, { ws: at.ws, folder: at.folder }); dlg.close(); dlg.remove(); done(v); };
    dlg.addEventListener('close', () => finish(null));
    const local = h('input', { type: 'file', accept: acceptOf(kinds), hidden: true });
    const keep = h('input', { type: 'checkbox', id: 'filePickKeep' });
    let can = false;
    local.addEventListener('change', async () => {
      const f = local.files && local.files[0]; local.value = '';
      if (!f) return;
      if (!keep.checked || !can) { finish({ file: f, src: null }); return; }
      try {
        const m = await uploadFile(at.ws, at.folder, f);
        finish({ file: f, src: { id: m.id, v: m.version, name: m.name } });
      } catch (err) { appHooks.toast('Not kept in the folder (' + err.message + '): used from this computer only', true); finish({ file: f, src: null }); }
    });
    const take = async (b, btn) => {
      if (tool !== 'file') { finish({ bench: b }); return; }
      btn.disabled = true;
      try {
        const { bytes, version } = await readCloudFile(b.id);
        finish({ file: new File([bytes], b.name), src: { id: b.id, v: version || b.version, name: b.name } });
      } catch (err) { btn.disabled = false; appHooks.toast('Could not read “' + b.name + '”: ' + err.message, true); }
    };
    const fill = async () => {
      list.replaceChildren(h('p', { class: 'rt-subsmall' }, 'Loading…'));
      let got;
      try { got = await listHere(at.ws, at.folder, tool); } catch (err) { list.replaceChildren(h('p', { class: 'rt-subsmall' }, 'Your folders could not be reached: ' + err.message)); return; }
      can = got.can;
      const byId = new Map(got.folders.map(f => [f.id, f])), path = [];
      for (let f = byId.get(at.folder); f && path.length < 50; f = byId.get(f.parent_id)) path.unshift(f);
      if (at.folder && !byId.has(at.folder)) { at.folder = null; fill(); return; }
      const go = id => () => { at.folder = id; fill(); };
      const wsSel = places.length > 1 ? h('select', { 'aria-label': 'Workspace', onchange: e => { at.ws = e.target.value; at.folder = null; fill(); } },
        ...places.map(w => { const o = h('option', { value: w.id }, w.kind === 'personal' ? 'My benches' : w.name); o.selected = w.id === at.ws; return o; })) : null;
      const top = (places.find(w => w.id === at.ws) || {}).kind === 'personal' ? 'My benches' : (places.find(w => w.id === at.ws) || {}).name;
      where.replaceChildren(...[wsSel, h('button', { type: 'button', class: 'rt-link', onclick: go(null) }, top),
        ...path.flatMap((f, i) => [' › ', i === path.length - 1 ? h('b', null, f.name) : h('button', { type: 'button', class: 'rt-link', onclick: go(f.id) }, f.name)])].filter(Boolean));
      const sub = got.folders.filter(f => (f.parent_id || null) === (at.folder || null)).sort((a, b) => a.name.localeCompare(b.name));
      const files = got.files.filter(b => (tool === 'file' ? kinds.includes(fileKind(b.name)) : b.tool === tool)).sort((a, b) => a.name.localeCompare(b.name));
      list.replaceChildren(...sub.map(f => h('button', { type: 'button', class: 'rt-fprow folder', role: 'listitem', onclick: go(f.id) }, folderIcon(), f.name)),
        ...files.map(b => { const btn = h('button', { type: 'button', class: 'rt-fprow', role: 'listitem', 'data-file': b.id, onclick: () => take(b, btn) }, b.name,
          h('small', null, tool !== 'file' ? ' version ' + b.version : ' ' + FILE_KINDS[fileKind(b.name)].label + ' · ' + (b.size_bytes < 1048576 ? Math.max(1, Math.round(b.size_bytes / 1024)) + ' KB' : (b.size_bytes / 1048576).toFixed(1) + ' MB'))); return btn; }),
        ...(sub.length || files.length ? [] : [h('p', { class: 'rt-subsmall' }, tool !== 'file' ? opts.empty || 'Nothing here.' : 'Nothing of these kinds here. Upload one from this computer below, or keep files in your folders from JEKsuite.')]));
      keep.disabled = !can; keep.checked = can;
      // the keyboard starts on the list (the first folder or file), not on the tick box
      const first = list.querySelector('button'); if (first && dlg.contains(document.activeElement) && document.activeElement === keep) first.focus();
      keepRow.title = can ? '' : 'Keeping files in your folders needs JEKrayPro';
    };
    const keepRow = h('label', { class: 'rt-fpkeep' }, keep, ' Keep it in this folder too');
    foot.append(...(tool === 'file' ? [keepRow, h('button', { type: 'button', class: 'rt-btn', onclick: () => local.click() }, 'From this computer…')] : []),
      h('button', { type: 'button', class: 'rt-btn', onclick: () => finish(null) }, 'Cancel'));
    dlg.append(h('h2', { id: 'filePickTitle' }, opts.title || 'Choose a file'), where, list, note, local, foot);
    document.body.append(dlg);
    dlg.showModal();
    fill();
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
