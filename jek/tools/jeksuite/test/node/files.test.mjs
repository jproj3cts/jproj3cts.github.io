// The file system's arithmetic (src/core/files.js): the tree, what a folder holds, where a folder may go, orders, runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countOf, folderCounts, folderFits, folderKids, folderPath, notCompared, runOf, sortBenches } from '../../src/core/files.js';

import { diffProject, merge3 } from '../../../shared/io/merge.js';

const folders = [{ id: 'a', name: 'Optics', parent_id: null }, { id: 'b', name: 'Old', parent_id: 'a' }, { id: 'c', name: 'Cad', parent_id: null }, { id: 'd', name: 'Lost', parent_id: 'gone' }];
const benches = [
  { id: '1', name: 'Zed', tool: 'jekray', folder_id: null, updated_at: 5, size_bytes: 10 },
  { id: '2', name: 'alpha', tool: 'jekion', folder_id: 'a', updated_at: 9, size_bytes: 30 },
  { id: '3', name: 'Mid', folder_id: 'b', updated_at: 7, size_bytes: 20 },
  { id: '4', name: 'Cap', tool: 'jekcad', folder_id: 'b', updated_at: 1, size_bytes: 40 },
];

test('the tree: each folder’s folders by name, one whose parent is gone at the top', () => {
  const kids = folderKids(folders);
  assert.deepEqual(kids.get(null).map(f => f.name), ['Cad', 'Lost', 'Optics']);
  assert.deepEqual(kids.get('a').map(f => f.name), ['Old']);
  assert.deepEqual(folderPath(folders, 'b').map(f => f.name), ['Optics', 'Old']);
});
test('a loop in the folders ends the walk', () => {
  const loop = [{ id: 'x', name: 'X', parent_id: 'y' }, { id: 'y', name: 'Y', parent_id: 'x' }];
  assert.equal(folderPath(loop, 'x').length, 2);
});
test('what a folder holds counts the folders inside it, by app, or one app alone', () => {
  const all = folderCounts(folders, benches);
  assert.deepEqual(all.get('a'), { n: 3, apps: { jekion: 1, jekray: 1, jekcad: 1 } });
  assert.deepEqual(all.get('b'), { n: 2, apps: { jekray: 1, jekcad: 1 } });
  assert.equal(all.has('c'), false);
  assert.equal(folderCounts(folders, benches, 'jekcad').get('a').n, 1);
});
test('empty lists, unknown folders, unfiled benches and excluded apps contribute no entries', () => {
  assert.deepEqual(folderPath(folders, 'unknown'), []);
  for (const list of [null, [], [{ folder_id: 'unknown' }], [{ tool: 'jekcad' }], [{ folder_id: null }]]) {
    assert.deepEqual([...folderCounts(folders, list)], []);
  }
  assert.deepEqual([...folderCounts([], benches)], []);
  assert.deepEqual([...folderCounts(folders, benches, 'jekfilm')], []);
});
test('counts keep ancestor and tool order, include files and stop at a missing parent without changing inputs', () => {
  const tree = [...folders, { id: 'e', parent_id: 'b' }];
  const items = [{ folder_id: 'e' }, { folder_id: 'd', tool: 'file' }, { folder_id: 'b', tool: 'jekion' },
    { folder_id: 'e', tool: 'file' }, { folder_id: 'unknown' }, { folder_id: 'e', tool: '' }];
  const before = structuredClone([tree, items]);
  const entries = app => [...folderCounts(tree, items, app)].map(([id, c]) => [id, c.n, Object.entries(c.apps)]);
  assert.deepEqual(entries(), [
    ['a', 4, [['jekray', 2], ['jekion', 1], ['file', 1]]],
    ['b', 4, [['jekray', 2], ['jekion', 1], ['file', 1]]],
    ['e', 3, [['jekray', 2], ['file', 1]]],
    ['d', 1, [['file', 1]]],
  ]);
  assert.deepEqual(entries('jekray'), ['a', 'b', 'e'].map(id => [id, 2, [['jekray', 2]]]));
  assert.deepEqual(entries('file'), ['d', 'a', 'b', 'e'].map(id => [id, 1, [['file', 1]]]));
  assert.deepEqual([tree, items], before);
});
test('each count sees the current folders, even when a workspace reuses IDs', () => {
  const items = [{ folder_id: 'leaf' }, { folder_id: 'leaf' }];
  const tree = [{ id: 'a' }, { id: 'b' }, { id: 'leaf', parent_id: 'a' }];
  assert.deepEqual([...folderCounts(tree, items).keys()], ['a', 'leaf']);
  tree[2] = { id: 'leaf', parent_id: 'b' };
  assert.deepEqual([...folderCounts(tree, items).keys()], ['b', 'leaf']);
  assert.deepEqual([...folderCounts([{ id: 'leaf' }], items).keys()], ['leaf']);
});
test('a cycle counts each ancestor once per bench, including self references', () => {
  const loop = [{ id: 'x', parent_id: 'y' }, { id: 'y', parent_id: 'x' }, { id: 'z', parent_id: 'z' }];
  const items = ['x', 'y', 'z'].map(folder_id => ({ folder_id }));
  assert.deepEqual([...folderCounts(loop, items)], [
    ['y', { n: 2, apps: { jekray: 2 } }], ['x', { n: 2, apps: { jekray: 2 } }], ['z', { n: 1, apps: { jekray: 1 } }],
  ]);
});
test('a folder goes to the top or into another, not into itself or a folder inside it', () => {
  assert.equal(folderFits(folders, 'a', null), true);
  assert.equal(folderFits(folders, 'a', 'c'), true);
  assert.equal(folderFits(folders, 'a', 'a'), false);
  assert.equal(folderFits(folders, 'a', 'b'), false);
  assert.equal(folderFits(folders, 'b', 'a'), true);
});
test('orders: newest and largest first, names by the alphabet, apps as the hub lists them, turned round by flip', () => {
  const ids = (key, flip, where) => sortBenches(benches, key, flip, where).map(b => b.id).join('');
  assert.equal(ids('changed'), '2314');
  assert.equal(ids('size'), '4231');
  assert.equal(ids('name'), '2431');
  assert.equal(ids('name', true), '1342');
  assert.equal(ids('app'), '3124');
  assert.equal(ids('folder', false, b => b.folder_id || ''), '1243');
  // each app's designers straight after it (JEKray's, then JEKrf with its RF designer), then JEKion and JEKcad; an app the hub does not know, last
  const mix = ['jekcad', 'jekion', 'jekrfd', 'jekfilm', 'jekrf', 'jekoptic', 'jekray', 'newapp'].map((tool, i) => ({ id: String(i), name: 'x', tool, updated_at: i, size_bytes: i }));
  assert.equal(sortBenches(mix, 'app').map(b => b.tool).join(), 'jekray,jekoptic,jekfilm,jekrf,jekrfd,jekion,jekcad,newapp');
  assert.equal(ids('nonsense'), '2314');
  assert.equal(benches[0].id, '1', 'the list given is left as it was');
});
test('a Shift-click’s run, either way round', () => {
  const ids = ['a', 'b', 'c', 'd'];
  assert.deepEqual(runOf(ids, 'b', 'd'), ['b', 'c', 'd']);
  assert.deepEqual(runOf(ids, 'd', 'b'), ['b', 'c', 'd']);
  assert.deepEqual(runOf(ids, 'gone', 'c'), ['c']);
  assert.deepEqual(runOf(ids, 'a', 'gone'), []);
});
test('counts in words', () => {
  assert.equal(countOf(1, 'bench'), '1 bench');
  assert.equal(countOf(3, 'bench'), '3 benches');
  assert.equal(countOf(0, 'coating'), '0 coatings');
  assert.equal(countOf(2, 'part studio'), '2 part studios');
});

test('the kinds of file the comparison does not know are named, those it knows are not (CB-136)', () => {
  // (each a change it misses, in what is compared and in what a merge brings over: one it learns to see leaves the list)
  const missed = { jekcad: [{ features: [{ id: 'f', depth: '10' }] }, { features: [{ id: 'f', depth: '77' }] }], jekion: [{ electrodes: [{ id: 'e', v: 1 }] }, { electrodes: [{ id: 'e', v: 2 }] }],
    jekbox: [{ elements: [], boxes: [{ id: 'b', floor: 0 }] }, { elements: [], boxes: [{ id: 'b', floor: 50 }] }] };
  for (const [format, [a, b]] of Object.entries(missed)) {
    const A = { format, ...a }, B = { format, ...b }, k = Object.keys(a).pop();
    assert.equal(diffProject(A, B).count, 0, format);
    assert.deepEqual(merge3(A, A, B).result[k], a[k], format);
    assert.ok(notCompared(format), format);
  }
  for (const known of ['jekray', 'jekfilm', 'jekoptic', 'jekrf', 'jekrfd', undefined, null, 'toString']) assert.equal(notCompared(known), '', String(known));
});

test('names: the numbers in them are in order as numbers (SU-78)', async () => {
  const { nameOrder } = await import('../../src/core/files.js');
  assert.deepEqual(['Trap 10', 'Trap 2', 'trap 1', 'Trap 20'].sort(nameOrder), ['trap 1', 'Trap 2', 'Trap 10', 'Trap 20']);
});
test('a folder with all the folders inside it, each after the one it is in; words for many of a thing', async () => {
  const { folderTree, manyOf } = await import('../../src/core/files.js');
  const F = [{ id: 'c', parent_id: 'b' }, { id: 'a', parent_id: null }, { id: 'b', parent_id: 'a' }, { id: 'z', parent_id: null }].map(f => ({ name: f.id, ...f }));
  assert.deepEqual(folderTree(F, 'a').map(f => f.id), ['a', 'b', 'c']);
  assert.deepEqual(['bench', 'box', 'coating', 'part studio'].map(manyOf), ['benches', 'boxes', 'coatings', 'part studios']);
});

test('what a file is, for the list’s Kind column and its order, and a kind in the plural', async () => {
  const { kindMany, kindOf, sortBenches } = await import('../../src/core/files.js');
  assert.deepEqual([{ tool: 'jekray' }, {}, { tool: 'jekoptic' }, { tool: 'file', name: 'Cage plate.stl' }, { tool: 'file', name: 'plain' }].map(kindOf), ['JEKray bench', 'JEKray bench', 'Optical design', 'STL file', 'File']);
  assert.deepEqual(['JEKray bench', 'Coating', 'Box', 'STL file', 'Folder'].map(kindMany), ['JEKray benches', 'coatings', 'boxes', 'STL files', 'folders']);
  assert.equal(sortBenches([{ id: 1, name: 'b', tool: 'jekray' }, { id: 2, name: 'c', tool: 'jekfilm' }, { id: 3, name: 'a', tool: 'jekray' }], 'kind').map(b => b.id).join(), '2,3,1');
});
test('a folder’s row: what is in it, when anything inside was last changed, and how much it all is', async () => {
  const { folderStats } = await import('../../src/core/files.js');
  const s = folderStats([{ id: 'a', parent_id: null, created_at: 5 }, { id: 'b', parent_id: 'a', created_at: 90 }, { id: 'c', parent_id: null, created_at: 7 }], [{ folder_id: 'b', updated_at: 40, size_bytes: 3 }, { folder_id: 'a', updated_at: 20, size_bytes: 4 }, { folder_id: null, updated_at: 99, size_bytes: 9 }]);
  assert.deepEqual([s.get('a').items, s.get('a').changed, s.get('a').size], [2, 40, 7]);
  assert.deepEqual([s.get('b').items, s.get('b').changed, s.get('c').items, s.get('c').changed], [1, 40, 0, 7]);
});
