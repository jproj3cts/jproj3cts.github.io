// The folder window's arithmetic (shared/core/folders.js): where it opens, what may be saved to, its rows, a name taken.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { docKind, folderKids, folderPath, nameTaken, noSaveWhy, sizeWords, startPlace, windowRows } from '../core/folders.js';

const me = { id: 'me', kind: 'personal', active: true, role: 'owner' }, lab = { id: 'lab', kind: 'team', active: true, role: 'editor' }, see = { id: 'see', kind: 'team', active: true, role: 'viewer' }, over = { id: 'over', kind: 'team', active: false, role: 'owner' };
const folders = [{ id: 'a', name: 'PhD', parent_id: null, created_at: 5 }, { id: 'b', name: 'Run 10', parent_id: 'a', created_at: 6 }, { id: 'c', name: 'Run 2', parent_id: 'a', created_at: 7 }, { id: 'lost', name: 'Lost', parent_id: 'gone', created_at: 1 }];
const file = (id, name, tool, folder_id, updated_at, size_bytes) => ({ id, name, tool, folder_id, updated_at, size_bytes });
const files = [file('1', 'Trap 10', 'jekion', 'a', 30, 10), file('2', 'Trap 2', 'jekion', 'a', 20, 30), file('3', 'Cage.stl', 'file', 'a', 10, 20), file('4', 'Deep', 'jekray', 'b', 99, 5), file('5', 'Top', 'jekray', null, 1, 1)];

test('a place that cannot be saved to says why', () => {
  assert.deepEqual([me, lab, see, over, { ...me, active: false }].map(noSaveWhy), ['', '', 'You can look, not save', 'No active plan', 'Needs JEKrayPro']);
});
test('it opens on the document\u2019s folder, else the last used, else the top; saving, never where one may not', () => {
  const all = [me, lab, see, over];
  assert.deepEqual(startPlace(all, { ws: 'lab', folder: 'x' }, { ws: 'me', folder: 'a' }, true), { ws: 'lab', folder: 'x' });
  assert.deepEqual(startPlace(all, null, { ws: 'me', folder: 'a' }, true), { ws: 'me', folder: 'a' });
  assert.deepEqual(startPlace(all, { ws: 'see', folder: 'x' }, null, true), { ws: 'me', folder: null });
  assert.deepEqual(startPlace(all, { ws: 'see', folder: 'x' }, null, false), { ws: 'see', folder: 'x' });
  assert.deepEqual(startPlace(all, null, { ws: 'left', folder: 'x' }, false), { ws: 'me', folder: null });
  assert.deepEqual(startPlace([{ ...me, active: false }, see, lab], null, null, true), { ws: 'lab', folder: null });
  assert.equal(startPlace([], null, null, true), null);
});
test('the rows: folders first, numbers in names as numbers, what each folder holds, one whose parent is gone at the top', () => {
  const at = o => { const r = windowRows({ folders, files, folder: null, want: () => true, ...o }); return [r.folders.map(f => f.name + ':' + f.items).join(), r.files.map(f => f.name).join()]; };
  assert.deepEqual(at({}), ['Lost:0,PhD:5', 'Top']);
  assert.deepEqual(at({ folder: 'a' }), ['Run 2:0,Run 10:1', 'Cage.stl,Trap 2,Trap 10']);
  assert.deepEqual(at({ folder: 'a', flip: true }), ['Run 10:1,Run 2:0', 'Trap 10,Trap 2,Cage.stl']);
  assert.equal(at({ folder: 'a', sort: 'changed' })[1], 'Trap 10,Trap 2,Cage.stl');
  assert.equal(at({ folder: 'a', sort: 'size' })[1], 'Trap 2,Cage.stl,Trap 10');
  assert.equal(at({ folder: 'a', sort: 'kind' })[1], 'Trap 2,Trap 10,Cage.stl');
  assert.deepEqual(at({ folder: 'a', want: f => f.tool === 'file' }), ['Run 2:0,Run 10:0', 'Cage.stl']);
});
test('a search looks through every folder', () => {
  const r = windowRows({ folders, files, folder: 'b', q: ' r', want: f => f.tool !== 'file' });
  assert.deepEqual([r.folders.map(f => f.name), r.files.map(f => f.name)], [['Run 2', 'Run 10'], ['Trap 2', 'Trap 10']]);
});
test('a name is taken in its own folder only, capitals and spaces aside', () => {
  assert.deepEqual([nameTaken(files, 'a', ' trap 2 '), nameTaken(files, 'b', 'Trap 2'), nameTaken(files, null, 'Top'), nameTaken(files, undefined, 'Trap 2')], [true, false, true, false]);
});
test('kinds, sizes, the tree and a path', () => {
  assert.deepEqual([docKind({ tool: 'file', name: 'x.stl' }), docKind({ tool: 'jekcad' }), docKind({}), sizeWords(900), sizeWords(3891)], ['STL file', 'JEKcad part', 'JEKray bench', '900 B', '3.8 KB']);
  assert.deepEqual([folderKids(folders).get('a').map(f => f.id), folderPath(folders, 'b').map(f => f.id)], [['c', 'b'], ['a', 'b']]);
});
