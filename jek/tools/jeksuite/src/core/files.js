/* ==========================================================================
   The file system's arithmetic, with no page in it: the folders as a tree, what each holds (its folders inside it
   counted too), whether a folder may go into another, the benches in the order asked for, and the run of benches a
   Shift-click picks. home.js draws from these; test/node/files.test.mjs checks them.
   ========================================================================== */

/* The kinds of file the shared comparison (shared/io/merge.js) knows too little of to be believed, by format or by tool,
   and what they are called. A JEKcad document and a JEKion bench are lists it never reads (features, tabs; electrodes, ions,
   detectors), and a Box's own record (its wall, floor and members) is one too: it says there is no difference where there
   is, and a merge by it leaves work out. Compare says so, and Merge is not offered, until it has a branch for each. */
const NOT_COMPARED = { jekcad: 'JEKcad documents', jekion: 'JEKion benches', jekbox: 'Boxes' };
export const notCompared = kind => (Object.hasOwn(NOT_COMPARED, String(kind)) ? NOT_COMPARED[kind] : '');
/* what a file is, in the list's Kind column: an app's own by its tool, one the apps read in by its ending ('STL file') */
const KIND_WORDS = { jekray: 'JEKray bench', jekoptic: 'Optical design', jekfilm: 'Coating', jekbox: 'Box', jekrf: 'JEKrf bench', jekrfd: 'RF design', jekion: 'JEKion bench', jekcad: 'JEKcad part' };
export function kindOf(b) {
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
function folderIndex(folders) {
  return new Map(folders.map(f => [f.id, f]));
}
/* a folder's path from the top, itself last (a loop in the data ends the walk) */
function folderPathFrom(byId, id) {
  const out = [], seen = new Set();
  for (let f = byId.get(id); f && !seen.has(f.id); f = byId.get(f.parent_id)) { seen.add(f.id); out.unshift(f); }
  return out;
}
export function folderPath(folders, id) {
  return folderPathFrom(folderIndex(folders), id);
}
/* what each folder holds, the folders inside it counted too: Map(id -> { n, apps: { app: n } }); only one app's
   benches when app is given */
export function folderCounts(folders, benches, app) {
  const out = new Map();
  let byId;
  for (const b of benches || []) {
    const tool = b.tool || 'jekray';
    if (!b.folder_id || (app && tool !== app)) continue;
    if (!byId) byId = folderIndex(folders);
    for (const f of folderPathFrom(byId, b.folder_id)) {
      const c = out.get(f.id) || { n: 0, apps: {} };
      c.n++; c.apps[tool] = (c.apps[tool] || 0) + 1; out.set(f.id, c);
    }
  }
  return out;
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
/* may this folder be put in that one (null: the top)? Not in itself, nor in a folder inside it */
export function folderFits(folders, id, into) {
  if (!into) return true;
  return !folderPath(folders, into).some(f => f.id === id);
}
/* the apps in the order the hub lists them (each with its designers under it): 'app' sorts by it */
export const APP_ORDER = ['jekray', 'jekoptic', 'jekfilm', 'jekbox', 'jekrf', 'jekrfd', 'jekion', 'jekcad'];
const appRank = b => { const i = APP_ORDER.indexOf(b.tool || 'jekray'); return i < 0 ? APP_ORDER.length : i; };
/* the benches in an order: 'changed' and 'size' largest first, 'name', 'kind' and 'folder' by the alphabet, 'app' as the hub
   lists the apps; flip
   turns it round. where(b) is the bench's folder as text; when, the date 'changed' goes by (deleted_at in the bin) */
export const SORTS = { name: 'Name', app: 'App', folder: 'Folder', changed: 'Last changed', size: 'Size' };
export function sortBenches(benches, key, flip, where, when = 'updated_at') {
  const name = (a, b) => nameOrder(a.name, b.name);
  const by = {
    name,
    app: (a, b) => appRank(a) - appRank(b) || name(a, b),
    kind: (a, b) => nameOrder(kindOf(a), kindOf(b)) || name(a, b),
    folder: (a, b) => (where ? nameOrder(where(a), where(b)) : 0) || name(a, b),
    changed: (a, b) => b[when] - a[when],
    size: (a, b) => b.size_bytes - a.size_bytes,
  }[key] || ((a, b) => b[when] - a[when]);
  const out = benches.slice().sort(by);
  return flip ? out.reverse() : out;
}
/* the ids from one to another in a list, both included, whichever comes first (the one alone if the other is gone) */
export function runOf(ids, from, to) {
  const a = ids.indexOf(from), b = ids.indexOf(to);
  if (b < 0) return [];
  if (a < 0) return [to];
  return ids.slice(Math.min(a, b), Math.max(a, b) + 1);
}
/* '1 bench', '3 benches', '2 coatings' */
export const manyOf = thing => thing + (/(ch|s|x)$/.test(thing) ? 'es' : 's');
/* a kind in the plural, in a sentence: 'coatings', 'STL files' */
export const kindMany = kind => manyOf(/^[A-Z][a-z]/.test(kind) ? kind[0].toLowerCase() + kind.slice(1) : kind);
export const countOf = (n, thing) => n + ' ' + (n === 1 ? thing : manyOf(thing));
/* a folder and every folder inside it, itself first: a folder always comes before those in it */
export function folderTree(folders, id) {
  return folders.filter(f => f.id === id).concat(folders.filter(f => f.id !== id && folderPath(folders, f.id).some(x => x.id === id))
    .map(f => ({ f, d: folderPath(folders, f.id).length })).sort((a, b) => a.d - b.d).map(x => x.f));
}
/* what the numbers in a run of changes come to: 'Moved 3 benches to “A”', or how far it got when it stopped */
export const doneSay = (done, n, did) => done + ' of ' + n + ' ' + did;
