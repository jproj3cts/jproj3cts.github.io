/* ==========================================================================
   The cloud's folders in arithmetic, with no page in it, for the folder window every app saves to and opens from
   (ui/folder-window.js) and for JEKsuite's Files: the folders as a tree, what each holds, what a row says, which places
   may be saved to and why not, where the window opens, and its rows in order. test/folders.test.mjs checks them.
   ========================================================================== */

/* what a file is, in the list's Kind column: an app's own by its tool, one the apps read in by its ending ('STL file') */
const KIND_WORDS = { jekray: 'JEKray bench', jekoptic: 'Optical design', jekfilm: 'Coating', jekbox: 'Box', jekrf: 'JEKrf bench', jekrfd: 'RF design', jekion: 'JEKion bench', jekcad: 'JEKcad part' };
export function docKind(b) {
  if (b.tool !== 'file') return KIND_WORDS[b.tool] || KIND_WORDS.jekray;
  const m = /\.(\w+)$/.exec(b.name || '');
  return m ? m[1].toUpperCase() + ' file' : 'File';
}
/* names in order, the numbers in them as numbers: Trap 2 before Trap 10 */
export const nameOrder = (a, b) => a.localeCompare(b, undefined, { numeric: true });
/* each folder's own folders, by name: Map(parent id or null -> [folder]) */
export function folderKids(folders) {
  const ids = new Set(folders.map(f => f.id)), kids = new Map();
  for (const f of folders) { const p = f.parent_id && ids.has(f.parent_id) ? f.parent_id : null; if (!kids.has(p)) kids.set(p, []); kids.get(p).push(f); }
  for (const list of kids.values()) list.sort((a, b) => nameOrder(a.name, b.name));
  return kids;
}
export function folderIndex(folders) {
  return new Map(folders.map(f => [f.id, f]));
}
/* a folder's path from the top, itself last (a loop in the data ends the walk) */
export function folderPathFrom(byId, id) {
  const out = [], seen = new Set();
  for (let f = byId.get(id); f && !seen.has(f.id); f = byId.get(f.parent_id)) { seen.add(f.id); out.unshift(f); }
  return out;
}
export function folderPath(folders, id) {
  return folderPathFrom(folderIndex(folders), id);
}
/* what a folder's row says: how many things are in it (its folders and its files), when anything in it, or in the folders
   inside it, was last changed (made, when it is empty), and how much that is: Map(id -> { items, changed, size }) */
export function folderStats(folders, benches) {
  const byId = folderIndex(folders), out = new Map(folders.map(f => [f.id, { items: 0, changed: f.created_at || 0, size: 0, full: false }]));
  for (const f of folders) if (out.has(f.parent_id)) out.get(f.parent_id).items++;
  for (const b of benches || []) {
    if (!out.has(b.folder_id)) continue;
    out.get(b.folder_id).items++;
    for (const f of folderPathFrom(byId, b.folder_id)) { const s = out.get(f.id); s.changed = s.full ? Math.max(s.changed, b.updated_at) : b.updated_at; s.full = true; s.size += b.size_bytes; }
  }
  return out;
}
/* a size and a time of change, as a row says them */
export const sizeWords = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(2) + ' GB';
export const changedAgo = t => {
  const d = new Date(t), s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  const hm = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return new Date().toDateString() === d.toDateString() ? 'today ' + hm : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) + ' ' + hm;
};

/* why nothing can be saved in a workspace, in a few words ('' when it can) */
export function noSaveWhy(w) {
  if (!['owner', 'admin', 'editor'].includes(w.role || 'owner')) return 'You can look, not save';
  return w.active === false ? (w.kind === 'personal' ? 'Needs JEKrayPro' : 'No active plan') : '';
}
export const placeTitle = w => (w.kind === 'personal' ? 'My files' : w.name);
/* where the window opens: the document's own folder, else the one last used in that app, else the top of the person's own
   files (of a team's, when only that can be saved to). Each { ws, folder } or nothing */
export function startPlace(places, own, last, saving) {
  const fits = p => { const w = p && places.find(x => x.id === p.ws); return !!w && !(saving && noSaveWhy(w)); };
  const at = [own, last].find(fits);
  if (at) return { ws: at.ws, folder: at.folder || null };
  const w = places.find(x => x.kind === 'personal' && !(saving && noSaveWhy(x))) || places.find(x => !(saving && noSaveWhy(x))) || places[0];
  return w ? { ws: w.id, folder: null } : null;
}
/* is there a file of this name in the folder already (capitals aside)? */
export const nameTaken = (files, folder, name) => files.some(b => (b.folder_id || null) === (folder || null) && b.name.trim().toLowerCase() === name.trim().toLowerCase());
/* the window's rows, folders first: a folder's own, or what a search finds in the whole workspace. want(file): is it of the
   kinds asked for? sort: name, kind, changed or size; flip turns the order round. → { folders, files } */
export function windowRows({ folders, files, folder, q, want, sort = 'name', flip = false }) {
  const words = (q || '').trim().toLowerCase(), stats = folderStats(folders, files.filter(want));
  const here = x => (words ? x.name.toLowerCase().includes(words) : true);
  const by = (a, b, kind, changed, size) => {
    const n = sort === 'kind' ? nameOrder(kind(a), kind(b)) : sort === 'changed' ? changed(b) - changed(a) : sort === 'size' ? size(b) - size(a) : 0;
    return (n || nameOrder(a.name, b.name)) * (flip ? -1 : 1);
  };
  const ids = new Set(folders.map(f => f.id)), up = f => (ids.has(f.parent_id) ? f.parent_id : null);
  return {
    folders: folders.filter(f => (words ? here(f) : up(f) === (folder || null))).map(f => Object.assign({}, f, stats.get(f.id)))
      .sort((a, b) => by(a, b, () => '', f => f.changed, f => f.size)),
    files: files.filter(b => want(b) && (words ? here(b) : (b.folder_id || null) === (folder || null))).sort((a, b) => by(a, b, docKind, x => x.updated_at || 0, x => x.size_bytes || 0)),
  };
}
