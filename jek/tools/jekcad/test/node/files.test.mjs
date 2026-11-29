// Files in the cloud folders (jekray io/my-files.js): an Import feature keeps the file it came from, and a part kept in
// My parts before they became projects (the API's migration 0023: its Part Studio as a .jekcad) opens as a document.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normFile, normFeature } from '../../src/core/doc.js';

const ID = '0123456789abcdef0123456789abcdef';
test('an Import feature keeps the cloud file it came from, its version a whole number; anything else is dropped', () => {
  const f = normFeature({ type: 'import', file: 'Cage.step', data: 'ISO-10303-21;', src: { id: ID, v: '3', name: 'Cage.step', extra: 1 } }, 0);
  assert.deepEqual(f.src, { id: ID, v: 3, name: 'Cage.step' });
  for (const src of [{ id: 'x', v: 1 }, { v: 1 }, 'nope', null]) assert.equal(normFeature({ type: 'import', file: 'a.step', data: '', src }, 0).src, undefined);
  assert.equal(normFeature({ type: 'extrude', src: { id: ID, v: 1 } }, 0).src, undefined);
});
test('a part kept in My parts, moved into a project, opens as a document of its Part Studio', () => {
  const studio = { name: 'Part Studio 1', units: 'mm', variables: [{ name: 'w', expr: '20 mm', kind: 'len' }], features: [{ id: 'fext1', type: 'extrude', name: 'Block' }] };
  // as migration 0023 writes it: the studio, with format, version and the part's name set
  const d = normFile(Object.assign({}, studio, { format: 'jekcad', version: 1, name: 'Bracket' }));
  const tab = d.tabs.find(t => t.kind === 'studio');
  assert.equal(d.tabs.length, 1);
  assert.deepEqual(tab.features.map(f => f.id), ['fext1']);
  assert.equal(tab.variables[0].name, 'w');
});
