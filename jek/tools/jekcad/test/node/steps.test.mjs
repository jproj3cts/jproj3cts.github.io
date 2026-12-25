// What a step was, in words (core/doc.js: stepSays, stepDid), and a tidy sheet's hidden lines and centre marks (core/drawing.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { MATERIALS, MATERIAL_GROUPS, newDoc, newFeature, normFile, stepDid, stepSays } from '../../src/core/doc.js';
import * as DW from '../../src/core/drawing.js';
import { boxData, oldDrawing } from './tidy-helpers.mjs';
import { rectSketch } from './helpers.mjs';

/* a drawing's PDF and DXF, as digests: of a box with lines hidden under those that are seen and three round edges about one centre */
function filesOf(core, D) {
  const data = boxData(D, [60, 40, 45]), opts = { date: '1 Jan 2027', source: 'Plate' }, sha = x => createHash('sha256').update(typeof x === 'string' ? x : Buffer.from(x)).digest('hex').slice(0, 16);
  for (const dv of Object.values(data.views)) { dv.hid.push(dv.vis[0].slice(0, 4)); dv.circles = [4, 5, 10].map(r => ({ c: [20, 20], r })); }
  D.hidden = true;
  return ['pdfOfSheets', 'dxfOfSheets'].map(k => sha(core[k]([{ D, data, opts }])));
}
const copy = x => JSON.parse(JSON.stringify(x));
function file() {
  const d = newDoc(), sk = rectSketch(d, 40, 30); d.features.push(sk);
  d.features.push(newFeature(d, 'extrude', { sketch: sk.id, regions: [[1, 1]], depth: '10', op: 'new' }));
  d.features.push(newFeature(d, 'hole', { sketch: sk.id }));
  d.variables.push({ name: 'w', expr: '40 mm', kind: 'len' });
  return normFile({ format: 'jekcad', tabs: [Object.assign(d, { id: 'tA', name: 'Plate' })] });
}
const change = (F, fn) => { const G = copy(F); fn(G.tabs[0], G); return G; };

test('a step on another tab is told though a sketch’s fields are in another order than a file’s (CB-204)', () => {
  // (as Finish leaves it: hide put on last; the other side of the undo has been through normFile)
  const F = file(), sk = F.tabs[0].features[0]; delete sk.hide; sk.hide = true;
  const had = normFile(copy(F)); had.tabs.push(DW.newDrawing('tA', 1));
  assert.notEqual(JSON.stringify(F.tabs[0]), JSON.stringify(had.tabs[0]), 'the same Part Studio, written in another order');
  assert.equal(stepSays('Undid', had, F, 'tA'), 'Undid: “Drawing 1” is gone from the document again.');
  assert.equal(stepSays('Redid', F, had, 'tA'), 'Redid: “Drawing 1” is in the document again. It is on another tab.');
  assert.equal(stepSays('Undid', had, F, had.tabs[1].id), 'Undid: “Drawing 1” is gone from the document again.', 'and when it was the tab that is open');
  assert.equal(stepSays('Undid', F, copy(F), 'tA'), '');
  assert.equal(stepSays('Undid', normFile({ format: 'jekcad', tabs: [Object.assign(newDoc(), { id: 'tZ' })] }), F, 'tZ'), '', 'another document, back in place of a new one: the page shows it');
});

test('a step is named by what it did: features, variables, parts, tabs (CB-204)', () => {
  const F = file(), did = (fn, called) => stepDid(F, change(F, fn), 'tA', called), back = fn => stepDid(change(F, fn), F, 'tA');
  assert.equal(did(t => t.features.pop()), 'delete Hole 1');
  assert.equal(back(t => t.features.pop()), 'add Hole 1');
  assert.equal(did(t => t.features.splice(1, 2)), 'delete 2 features');
  assert.equal(did(t => { t.features[1].depth = '12'; }), 'change Extrude 1');
  assert.equal(did(t => { t.features[1].name = 'Base'; }), 'rename Extrude 1 to Base');
  assert.equal(did(t => { t.features[2].suppressed = true; }), 'suppress Hole 1');
  assert.equal(did(t => { t.features[0].hide = true; }), 'hide ' + F.tabs[0].features[0].name);
  assert.equal(did(t => { t.features.push(t.features.splice(1, 1)[0]); }), 'move Extrude 1');
  assert.equal(did(t => { t.variables[0].expr = '50 mm'; }), 'change #w');
  assert.equal(did(t => { t.variables = []; }), 'delete #w');
  assert.equal(did(t => { t.parts.x = { material: 'Brass', density: 8.5 }; }, () => 'Part 1'), 'the material of Part 1');
  assert.equal(did(t => { t.parts.x = { colour: '#112233' }; }), 'the colour of a part');
  assert.equal(did(t => { t.parts.x = { name: 'Lid' }; }, () => 'Part 1'), 'rename Part 1 to Lid');
  assert.equal(did(t => { t.rollback = 1; }), 'move the rollback bar');
  assert.equal(did((t, G) => { G.name = 'Mount'; }), 'rename the document');
  assert.equal(did((t, G) => { G.tabs.push(DW.newDrawing('tA', 1)); }), 'add “Drawing 1”');
  assert.equal(did(() => {}), '');
});

test('a step on a drawing or in an assembly is named, and the tab too when it is not the one open (CB-204)', () => {
  const F = file(); F.tabs.push(DW.newDrawing('tA', 1), { id: 'as', kind: 'assembly', name: 'Assembly 1', instances: [{ id: 'i1', studio: 'tA', part: 'p', p: [0, 0, 0], q: [0, 0, 0, 1], name: 'Lid' }], mates: [] });
  const did = (fn, id) => { const G = copy(F); fn(G.tabs[1].sheets[0], G.tabs[2]); return stepDid(F, G, id); }, dw = F.tabs[1].id, v = F.tabs[1].sheets[0].views[0].id;
  const size = { id: 'x', t: 'ext', view: v, axis: 'x', off: 10 };
  assert.equal(did(s => s.dims.push(size), dw), 'add a dimension');
  assert.equal(did(s => s.dims.push(size, Object.assign({}, size, { id: 'y', axis: 'y' })), 'tA'), 'add 2 dimensions, on “Drawing 1”');
  assert.equal(did(s => { s.views[0].at = [50, 50]; }, dw), 'move the front view');
  assert.equal(did(s => { s.views.splice(3, 1); }, dw), 'delete the isometric view');
  assert.equal(did(s => { s.hidden = !s.hidden; }, dw), 'change the hidden lines');
  assert.equal(did((s, A) => { A.instances[0].p = [1, 0, 0]; }, 'as'), 'move Lid');
  assert.equal(did((s, A) => { A.instances = []; }, 'tA'), 'delete Lid, on “Assembly 1”');
});

test('every material is in one group of the list', () => {
  assert.deepEqual(MATERIAL_GROUPS.flatMap(([, a, b]) => MATERIALS.slice(a, b)), MATERIALS);
});

test('hidden lines lying on lines that are seen are left out, and one partly on them is cut there (CB-216)', () => {
  const seen = [[0, 0, 40, 0, 40, 20, 0, 20, 0, 0]], len = l => l.reduce((n, r) => { for (let i = 0; i + 3 < r.length; i += 2) n += Math.hypot(r[i + 2] - r[i], r[i + 3] - r[i + 1]); return n; }, 0);
  assert.deepEqual(DW.hiddenAlone(seen, [[40, 0, 0, 0], [5, 20, 30, 20]]), []);
  assert.deepEqual(DW.hiddenAlone(seen, [[10, 0, 10, 20]]), [[10, 0, 10, 20]], 'one across the view is whole');
  assert.deepEqual(DW.hiddenAlone([[0, 0, 15, 0]], [[0, 0, 40, 0]]).map(r => r.map(x => +x.toFixed(6))), [[15, 0, 40, 0]]);
  const ring = (r, n, t0) => { const o = []; for (let i = 0; i <= n; i++) o.push(20 + r * Math.cos(t0 + 2 * Math.PI * i / n), 10 + r * Math.sin(t0 + 2 * Math.PI * i / n)); return o; };
  assert.deepEqual(DW.hiddenAlone(seen.concat([ring(5, 96, 0)]), [ring(5, 96, 0.01)]), [], 'a circle under a circle, its steps in other places');
  const inner = DW.hiddenAlone(seen.concat([ring(5, 96, 0)]), [ring(3, 96, 0)]);
  assert.equal(inner.length, 1, 'one of another size stays, in one piece'); assert.ok(Math.abs(len(inner) - len([ring(3, 96, 0)])) < 1e-9);
  assert.ok(len(DW.hiddenAlone(seen, [[-10, 0, 50, 0]])) > 19.9);
  const side = []; for (let i = 0; i <= 96; i++) side.push(20 + 5 * Math.cos(1 + 2 * Math.PI * i / 96), 10);
  assert.ok(Math.abs(len(DW.hiddenAlone(seen, [side])) - 10) < 0.05, 'a round edge from its side is one line, not its two halves over each other: ' + len(DW.hiddenAlone(seen, [side])));
});

test('a sheet with very many hidden lines leaves them to the worker, and draws them once it has the answer (CB-216)', () => {
  const ring = (r, n, t0) => { const o = []; for (let i = 0; i <= n; i++) o.push(20 + r * Math.cos(t0 + 2 * Math.PI * i / n), 10 + r * Math.sin(t0 + 2 * Math.PI * i / n)); return o; };
  const hid = Array.from({ length: 300 }, (_, i) => ring(5, 96, i / 9)), dv = { vis: [[0, 0, 40, 0]], hid }, data = { views: { a: dv, b: { vis: [[0, 0, 9, 0]], hid: [[0, 2, 9, 2]] } } }, D = { hidden: true, tidy: true };
  assert.deepEqual(DW.hiddenMany({ hidden: false, tidy: true }, data), []); assert.deepEqual(DW.hiddenMany({ hidden: true }, data), []);
  assert.deepEqual(DW.hiddenMany(D, data), [dv]); assert.deepEqual(DW.hiddenMany(D, data), [], 'asked for once');
  DW.hiddenKnown(dv, []); assert.deepEqual(DW.hiddenMany(D, data), []);
  const few = [], t = Date.now(); for (let i = 0; i < 60; i++) for (let j = 0; j < 40; j++) few.push(ring(0.8, 96, 0).map((v, k) => v + (k % 2 ? j : i) * 2));
  assert.deepEqual(DW.hiddenAlone(few, few.slice(0, 400)), []); assert.ok(Date.now() - t < 4000, 'thousands of small circles in a large view: ' + (Date.now() - t) + ' ms');
});
test('one centre mark for the round edges about one centre, at the largest, on a new sheet; each keeps its own on one from before (CB-233)', () => {
  assert.deepEqual(DW.marksOf([{ c: [1, 1], r: 2 }, { c: [1.000001, 1], r: 5 }, { c: [9, 1], r: 1 }, { c: [1, 1], r: 3 }]).map(k => k.r), [5, 1]);
  const marks = D => { const data = boxData(D, [60, 40, 45]), top = D.views.find(v => v.dir === 'top'), dv = data.views[top.id]; dv.circles = [4, 5, 10].map(r => ({ c: [20, 20], r })); D.hidden = true; let chain = 0, dash = 0; DW.drawSheet({ line(a, b, c, d, w, k) { if (k && w === 0.13) chain++; }, poly(r, w, k) { if (k) dash++; }, fill() {}, text() {} }, D, data, {}); return [chain, dash]; };
  const old = DW.normDrawing(oldDrawing('fit')), now = DW.newDrawing('t', 1);
  assert.equal(marks(old)[0], 6); assert.equal(marks(now)[0], 2);
});

test('a drawing from before keeps its hidden lines under those that are seen, on the screen, the PDF and the DXF alike (CB-216)', () => {
  // (the back edge of the box, under the front one, as the kernel gives it)
  const twice = D => { const data = boxData(D, [60, 40, 45]); for (const dv of Object.values(data.views)) dv.hid.push(dv.vis[0].slice(0, 4)); D.hidden = true; let n = 0; const pen = { line() {}, poly(r, w, k) { if (k && w === 0.18) n++; }, fill() {}, text() {} }; DW.drawSheet(pen, D, data, {}); return n; };
  assert.equal(twice(DW.normDrawing(oldDrawing('fit'))), 8); assert.equal(twice(DW.newDrawing('t', 1)), 4);
  // and the files are the ones that core/drawing.js wrote before there was a difference (digests taken from it, 24 Dec 2026)
  const WAS = { fit: ['10c26e3f554ad725', '4dce4d63a532bb95'], list: ['e22d66491f528ef8', 'dd5b241d3e05864d'], hand: ['032bbd11e537b2a9', '1be3e770d9750d23'] }, now = {};
  for (const name of ['fit', 'list', 'hand']) now[name] = filesOf(DW, DW.normDrawing(oldDrawing(name)));
  assert.deepEqual(now, WAS);
});
