import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exportName, fileData, nameIdea, newDoc, normDoc, normFile, untitled } from '../../src/core/doc.js';

test('a new document is Untitled, and its tab Part Studio 1', () => {
  assert.equal(newDoc().name, 'Untitled');
  const f = normFile({});
  assert.equal(f.name, 'Untitled'); assert.equal(f.tabs[0].name, 'Part Studio 1');
  assert.ok(untitled(f.name));
});
test('a document saved before opens as it did: its name, its tabs, its shapes and its colours', () => {
  const old = JSON.parse(readFileSync(new URL('../../../demos/lens-mount-plate.jekcad', import.meta.url), 'utf8'));
  assert.equal(old.version, 1);
  const f = normFile(old);
  assert.equal(f.name, old.name);
  assert.deepEqual(f.tabs[0].features.map(x => [x.id, x.type, x.name]), old.features.map(x => [x.id, x.type, x.name]));
  assert.deepEqual(f.tabs[0].parts, normDoc(old).parts);
  // (one called after its tab, and one that says no name, keep the name they always had)
  assert.equal(normFile(Object.assign({}, old, { name: 'Part Studio 1' })).name, 'Part Studio 1');
  const { name, ...nameless } = old; void name;
  assert.equal(normFile(nameless).name, 'Part Studio 1');
  assert.equal(normFile({ format: 'jekcad', version: 2, tabs: [{ kind: 'studio', name: 'Base', features: [] }, { kind: 'assembly', name: 'All' }] }).name, 'Part Studio 1');
  // saved again and opened again, it is the same
  assert.deepEqual(fileData(normFile(JSON.parse(JSON.stringify(fileData(f))))), fileData(f));
});
test('an exported file is named after the document, then the tab where there are several, then the part', () => {
  const S = n => ({ kind: 'studio', name: n }), A = { kind: 'assembly', name: 'Assembly 1' }, one = { name: 'Bracket', tabs: [S('Part Studio 1')] }, two = { name: 'Bracket', tabs: [S('Base'), S('Lid'), A] };
  assert.equal(exportName(one, one.tabs[0]), 'Bracket');
  assert.equal(exportName(one, one.tabs[0], 'Part 1'), 'Bracket - Part 1');
  assert.equal(exportName(one, one.tabs[0], 'Bracket'), 'Bracket');
  assert.equal(exportName(two, two.tabs[1]), 'Bracket - Lid');
  assert.equal(exportName(two, A), 'Bracket - Assembly 1');
  const none = { name: 'Untitled', tabs: one.tabs };
  assert.equal(exportName(none, none.tabs[0]), 'Part Studio 1');
  assert.equal(exportName(none, none.tabs[0], 'Cap'), 'Cap');
});
test('the name offered at the first save comes from what is in the document', () => {
  const S = o => Object.assign({ kind: 'studio', name: 'Part Studio 1', features: [], parts: {} }, o), day = '24 Dec 2026';
  assert.equal(nameIdea({ tabs: [S()] }, day), 'Part, 24 Dec 2026');
  assert.equal(nameIdea({ tabs: [S({ parts: { p: { name: 'Clamp' } } })] }, day), 'Clamp');
  assert.equal(nameIdea({ tabs: [S({ features: [{ type: 'import', file: 'post holder.step' }], parts: { p: { name: 'Clamp' } } })] }, day), 'post holder');
  assert.equal(nameIdea({ tabs: [S({ name: 'Base plate' })] }, day), 'Base plate');
  assert.equal(nameIdea({ tabs: [S(), { kind: 'drawing', name: 'Drawing 1', title: { title: 'Lens cell' } }] }, day), 'Lens cell');
});
