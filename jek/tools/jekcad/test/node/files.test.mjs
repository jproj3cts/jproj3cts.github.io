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

// STL import: the triangles sewn into a solid, flat ones merged into faces; an open mesh and too large a one refused
const { kernel, newDoc, newFeature } = await import('./helpers.mjs');
const { STL_MAX } = await import('../../src/engines/kernel.js');
function stlBox(drop = 0) {
  const V = [[0, 0, 0], [20, 0, 0], [20, 10, 0], [0, 10, 0], [0, 0, 5], [20, 0, 5], [20, 10, 5], [0, 10, 5]];
  const F = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].slice(drop);
  return stlOf(F.map(f => f.map(i => V[i])));
}
function stlOf(tris) {
  const b = Buffer.alloc(84 + 50 * tris.length);
  b.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => { let o = 84 + 50 * i + 12; for (const v of t) for (const c of v) { b.writeFloatLE(c, o); o += 4; } });
  return b.toString('base64');
}
const regenStl = async data => { const K = await kernel(), doc = newDoc(); doc.features.push(newFeature(doc, 'import', { file: 'm.stl', format: 'stl', data })); return K.regen(doc); };
test('an STL box comes in as a solid of its volume, its 12 triangles merged into 6 faces', async () => {
  const out = await regenStl(stlBox());
  assert.ok(out.features[0].ok, JSON.stringify(out.features[0]));
  assert.ok(Math.abs(out.parts[0].volume - 1000) < 1e-6, String(out.parts[0].volume));
  assert.equal(out.parts[0].faceGroups.length / 2, 6);
  assert.equal(out.features[0].info.triangles, 12);
});
test('an open STL mesh, one not an STL at all, and one of too many triangles are each refused, saying why', async () => {
  assert.match((await regenStl(stlBox(1))).features[0].error || '', /not closed/);
  assert.match((await regenStl(Buffer.from('hello there').toString('base64'))).features[0].error || '', /not an STL/);
  const many = Array.from({ length: STL_MAX + 1 }, (_, i) => [[i, 0, 0], [i + 1, 0, 0], [i, 1, 0]]);
  assert.match((await regenStl(stlOf(many))).features[0].error || '', /20000/);
});
