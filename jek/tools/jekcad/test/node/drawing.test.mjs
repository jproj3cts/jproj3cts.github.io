// Drawings (core/drawing.js, and the kernel's views): a block with a hole seen from the front, the top and the right
// with its hidden lines taken out; the views laid out third angle at a scale that fits the sheet; dimensions that
// measure the model and follow it; the sheet as a PDF.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kernel, rectSketch, pointsSketch, newDoc, newFeature } from './helpers.mjs';
import { normFile, fileData, stepSays } from '../../src/core/doc.js';
import { VIEW_DIRS, newDrawing, normDrawing, layoutOf, viewBox, viewPoint, dimGeom, drawSheet, pdfOfSheet, scaleText, kernelViews, frameOf, hatchLines, dxfOfSheet, withDetails, drawnPoints, drawnSteps, drawingFile } from '../../src/core/drawing.js';

/* a drawing as a plain object of one sheet (the form before sheets, which the core functions also take) */
const flat = D => Object.assign({ id: D.id, kind: D.kind, name: D.name, of: D.of, part: D.part, title: D.title }, JSON.parse(JSON.stringify(D.sheets[D.at])));
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, (what || '') + ' ' + a + ' is not ' + b);
/* a 40 × 20 plate, 10 thick, with a hole of radius 4 at (30, 10), as a Part Studio's tab */
function plate(w = 40) {
  const doc = newDoc(), sk = rectSketch(doc, w, 20);
  sk.ents.push({ id: 'hole', t: 'circle', c: [30, 10], r: 4 });
  doc.features.push(sk, newFeature(doc, 'extrude', { sketch: sk.id, regions: [[1, 1]], depth: '10', op: 'new' }));
  return Object.assign(doc, { id: 'tA', kind: 'studio' });
}
const viewsOf = D => D.views.map(v => ({ id: v.id, n: VIEW_DIRS[v.dir].n, x: VIEW_DIRS[v.dir].x }));
const dataOf = (D, got) => ({ views: Object.fromEntries(got.map(g => [g.id, g])) });

test('the kernel’s views of a plate with a hole: each the size the plate is that way, the hole a circle from above and hidden lines from the side', async () => {
  const K = await kernel(), st = plate(), part = K.regen(st).parts[0];
  const D = newDrawing('tA', 1), items = [{ doc: st, part: part.id, id: part.id, p: [0, 0, 0], q: [0, 0, 0, 1] }];
  const got = K.drawingViews(items, viewsOf(D)), by = dir => got[D.views.findIndex(v => v.dir === dir)];
  const size = g => { const b = viewBox(g); return [b[2] - b[0], b[3] - b[1]]; };
  near(size(by('front'))[0], 40, 1e-6, 'front across'); near(size(by('front'))[1], 10, 1e-6, 'front up');
  near(size(by('top'))[0], 40, 1e-6); near(size(by('top'))[1], 20, 1e-6, 'top up');
  near(size(by('right'))[0], 20, 1e-6); near(size(by('right'))[1], 10, 1e-6);
  // from above the hole shows as a round run of points 4 from (30, 10); from the front its walls are hidden lines at x = 26 and 34
  const round = by('top').vis.filter(r => r.length > 8);
  assert.ok(round.length >= 1, 'the hole’s rim');
  for (const r of round) for (let i = 0; i + 1 < r.length; i += 2) near(Math.hypot(r[i] - 30, r[i + 1] - 10), 4, 1e-4, 'on the rim');
  const hx = by('front').hid.filter(r => Math.abs(r[0] - r[r.length - 2]) < 1e-6).map(r => +r[0].toFixed(3));
  assert.ok(hx.includes(26) && hx.includes(34), 'the hole’s walls, hidden: ' + hx);
  assert.equal(by('front').vis.filter(r => Math.abs(r[0] - 26) < 1e-6 && Math.abs(r[r.length - 2] - 26) < 1e-6).length, 0, 'and not among what shows');
  // the isometric view shows three of the plate's faces: more lines than a side view
  assert.ok(by('iso').vis.length >= 9, 'iso lines ' + by('iso').vis.length);
  // the views laid out: at 2:1 on A4 (the largest usual scale that fits), top above front, right beside it
  const L = layoutOf(D, dataOf(D, got)), at = dir => L.views.find(v => v.dir === dir).at;
  assert.equal(scaleText(L.s), '2:1');
  near(at('top')[0], at('front')[0], 1e-9, 'top over front'); assert.ok(at('top')[1] < at('front')[1]);
  near(at('right')[1], at('front')[1], 1e-9, 'right beside front'); assert.ok(at('right')[0] > at('front')[0]);
  for (const v of L.views) { const hw = v.w * L.s / 2, hh = v.h * L.s / 2; assert.ok(v.at[0] - hw > L.m && v.at[0] + hw < L.W - L.m && v.at[1] - hh > L.m && v.at[1] + hh < L.H - L.m, v.dir + ' is on the sheet'); }
  // a set scale is used as it is
  near(layoutOf(Object.assign(flat(D), { scale: 0.5 }), dataOf(D, got)).s, 0.5, 0);
});

test('dimensions: the view’s whole size, a length between two corners and a hole’s diameter measure the model, and follow it when it changes', async () => {
  const K = await kernel(), st = plate(), part = K.regen(st).parts[0];
  const D = newDrawing('tA', 1), fv = D.views.find(v => v.dir === 'front'), tv = D.views.find(v => v.dir === 'top');
  // the two corners at the ends of the plate's bottom front edge, and the hole's top rim, as the kernel refers to them
  const vi = (x, y, z) => { for (let i = 0; i < part.verts.length / 3; i++) if (Math.hypot(part.verts[3 * i] - x, part.verts[3 * i + 1] - y, part.verts[3 * i + 2] - z) < 1e-6) return i; return -1; };
  const rim = (() => { for (let j = 0; j < part.edgeGroups.length / 2; j++) { if (part.edgeKinds[j] !== 'circle') continue; const k = part.edgeGroups[2 * j]; if (Math.abs(part.seg[k * 6 + 2] - 10) < 1e-6) return j; } return -1; })();
  const base = { doc: st, part: part.id, p: [0, 0, 0], q: [0, 0, 0, 1] };
  const refs = K.drawLocate([Object.assign({ pick: { part: part.id, kind: 'vertex', index: vi(0, 0, 0) } }, base), Object.assign({ pick: { part: part.id, kind: 'vertex', index: vi(40, 0, 0) } }, base), Object.assign({ pick: { part: part.id, kind: 'edge', index: rim } }, base)]);
  assert.ok(refs.every(r => r && r.ref), 'refs for the picks');
  const Dn = normDrawing(Object.assign(flat(D), { dims: [{ id: 'w', view: fv.id, t: 'ext', axis: 'x' }, { id: 'h', view: fv.id, t: 'ext', axis: 'y', off: -10 },
    { id: 'l', view: fv.id, t: 'lin', dir: 'h', off: 14, a: { ref: refs[0].ref }, b: { ref: refs[1].ref } }, { id: 'd', view: tv.id, t: 'dia', ang: 30, off: 8, a: { ref: refs[2].ref } }] }));
  assert.equal(Dn.dims.length, 4);
  const measure = stNow => {
    const p = K.regen(stNow).parts[0], it = [{ doc: stNow, part: p.id, id: p.id, p: [0, 0, 0], q: [0, 0, 0, 1] }];
    const data = dataOf(Dn, K.drawingViews(it, viewsOf(Dn))), L = layoutOf(Dn, data);
    const where = K.drawLocate(Dn.dims.filter(d => d.t !== 'ext').flatMap(d => [d.a, d.b].filter(Boolean).map(r => ({ doc: stNow, part: p.id, p: [0, 0, 0], q: [0, 0, 0, 1], ref: r.ref }))));
    const located = { l: { a: where[0], b: where[1] }, d: { a: where[2] } };
    return { data, L, located, g: Object.fromEntries(Dn.dims.map(d => [d.id, dimGeom(L, d, located[d.id])])) };
  };
  let m = measure(st);
  for (const k of ['w', 'h', 'l', 'd']) assert.ok(m.g[k], 'the dimension ' + k + ' can be drawn');
  near(m.g.w.value, 40, 1e-6, 'width'); near(m.g.h.value, 10, 1e-6, 'height'); near(m.g.l.value, 40, 1e-6, 'between the corners'); near(m.g.d.value, 8, 1e-6, 'the hole');
  assert.equal(m.g.d.text, 'Ø8'); assert.equal(m.g.w.text, '40');
  // the dimension line is as long on the sheet as the model is at the sheet's scale, and off the view by its offset
  near(Math.abs(m.g.w.B[0] - m.g.w.A[0]), 40 * m.L.s, 1e-6);
  // the plate made 55 long: every dimension that measured 40 reads 55; the hole is where it was
  const longer = JSON.parse(JSON.stringify(st)); longer.features[0].dims[0].x = '55';
  m = measure(longer);
  near(m.g.w.value, 55, 1e-6); near(m.g.l.value, 55, 1e-6, 'the corner followed'); near(m.g.d.value, 8, 1e-6);
  near(viewPoint('top', m.located.d.a.c)[0], 30, 1e-6, 'the hole’s centre');
  // the sheet drawn through a pen: lines for the border, the title block and the views; four dimensions' texts
  const texts = [], lines = { n: 0 };
  const pen = { line() { lines.n++; }, poly() { lines.n++; }, fill() {}, text(x, y, s) { texts.push(s); } };
  const drawn = drawSheet(pen, Object.assign(flat(Dn), { title: { title: 'Plate', by: 'JK', material: 'Aluminium 6061' } }), m.data, { located: m.located, date: '12 Nov 2026', source: 'Part Studio 1' });
  assert.equal(drawn.dims.length, 4);
  for (const t of ['Plate', 'JK', 'Aluminium 6061', '12 Nov 2026', '55', 'Ø8', 'FRONT', 'TOP', 'RIGHT', 'ISOMETRIC']) assert.ok(texts.includes(t), 'the sheet says ' + t + ': ' + texts.join('|'));
  assert.ok(lines.n > 30);
  // the PDF: one page of A4 landscape in points, with the title and a dimension in it
  const pdf = new TextDecoder('latin1').decode(pdfOfSheet(Object.assign(flat(Dn), { title: { title: 'Plate (rev A)' } }), m.data, { located: m.located, date: '12 Nov 2026' }));
  assert.match(pdf, /^%PDF-1\.4/); assert.match(pdf, /%%EOF\n$/);
  assert.match(pdf, /\/MediaBox \[0 0 841\.89 595\.276\]/);
  assert.match(pdf, /\(Plate \\\(rev A\\\)\) Tj/); assert.match(pdf, /\(\\330(8)\) Tj/, 'the diameter sign in the PDF’s own encoding');
  const xref = +pdf.match(/startxref\n(\d+)/)[1]; assert.equal(pdf.slice(xref, xref + 4), 'xref', 'the cross-reference table is where the file says');
  const len = +pdf.match(/\/Length (\d+)/)[1], s0 = pdf.indexOf('stream\n') + 7; assert.equal(pdf.slice(s0 + len, s0 + len + 9), 'endstream', 'the stream is as long as it says');
});

test('a drawing is a tab of the document: kept in the file, of a tab that is there', () => {
  const st = plate(), f = normFile({ name: 'Doc', tabs: [st, newDrawing('tA', 1), Object.assign(newDrawing('gone', 2), { dims: [{ view: 'x', t: 'ext' }] })] });
  assert.deepEqual(f.tabs.map(t => t.kind), ['studio', 'drawing', 'drawing']);
  assert.equal(f.tabs[1].of, f.tabs[0].id); assert.equal(f.tabs[2].of, f.tabs[0].id, 'a drawing of a tab that is gone is of the first Part Studio');
  assert.deepEqual(f.tabs[1].views.map(v => v.dir), ['front', 'top', 'right', 'iso']);
  const back = normFile(JSON.parse(JSON.stringify(fileData(f))));
  assert.equal(JSON.stringify(back), JSON.stringify(f)); assert.equal(fileData(f).version, 2);
});

/* a plate 40 × 20 × 10 with a plain hole of radius 4 at (30, 10) and a tapped M6 hole right through at (10, 10) */
function tappedPlate() {
  const doc = plate(), pl = newFeature(doc, 'plane', { ref: { std: 'top' }, offset: '10 mm' }), pts = pointsSketch(doc, [[10, 10]], { feature: pl.id });
  doc.features.push(pl, pts, newFeature(doc, 'hole', { sketch: pts.id, kind: 'tapped', size: 'M6', end: 'through' }));
  return doc;
}
test('a section, a detail, centre marks and a thread on a drawing; radius and angle dimensions; the sheet as a DXF', async () => {
  const K = await kernel(), st = tappedPlate(), out = K.regen(st);
  assert.ok(out.features.every(f => f.ok), out.features.map(f => f.error).join(';'));
  const part = out.parts[0];
  assert.equal(part.threads.length, 1); assert.equal(part.threads[0].label, 'M6×1'); near(part.threads[0].r, 2.5, 1e-9, 'drilled at the tap size');
  const D0 = newDrawing('tA', 1), fv = D0.views.find(v => v.dir === 'front'), tv = D0.views.find(v => v.dir === 'top');
  // a section of the front view up through the plain hole (x = 30), and a detail of the top view round the tapped one
  const D = normDrawing(Object.assign(flat(D0), { views: D0.views.concat([{ id: 'sA', dir: 'section', of: fv.id, axis: 'v', pos: 30 }, { id: 'dB', dir: 'detail', of: tv.id, c: [10, 10], r: 6, k: 2 }]) }));
  assert.deepEqual(D.views.slice(-2).map(v => v.label), ['A', 'B']);
  const F = frameOf(D, D.views.find(v => v.id === 'sA'));
  assert.deepEqual(F.n.map(v => Math.round(v) + 0), [-1, 0, 0], 'looking along +x, the eye on the −x side'); assert.deepEqual(F.cut.o, [30, 0, 0]);
  assert.equal(kernelViews(D).length, 5, 'a detail is drawn from its parent’s lines');
  const items = [{ doc: st, part: part.id, id: part.id, p: [0, 0, 0], q: [0, 0, 0, 1] }];
  const got = K.drawingViews(items, kernelViews(D)), data = { views: Object.fromEntries(got.map(g => [g.id, g])) }, by = id => data.views[id];
  // the section: 20 wide (y) and 10 high, its cut faces the plate's cross-section less the hole (two pieces, 6 × 10 each)
  const sb = viewBox(by('sA')); near(sb[2] - sb[0], 20, 1e-6); near(sb[3] - sb[1], 10, 1e-6);
  assert.equal(by('sA').cut.length, 2);
  const area = r => { let a = 0; for (let i = 0; i + 1 < r.length; i += 2) { const j = (i + 2) % r.length; a += r[i] * r[j + 1] - r[j] * r[i + 1]; } return Math.abs(a / 2); };
  near(by('sA').cut.reduce((s, r) => s + area(r), 0), 120, 1e-3, 'the cut area');
  assert.ok(hatchLines(by('sA').cut, 1).length > 10, 'hatched');
  // centre marks: both holes seen end on from above, once each; the tapped one's thread a three-quarter circle at M6's major diameter
  const circles = by(tv.id).circles.map(c => [c.c.map(v => +v.toFixed(3)).join(','), +c.r.toFixed(3)]).sort();
  assert.deepEqual(circles, [['10,10', 2.5], ['30,10', 4]]);
  assert.deepEqual(by(tv.id).threads.map(t => [t.kind, +t.r.toFixed(3), t.c.join(',')]), [['end', 3, '10,10']]);
  // from the front: the thread's two lines, 3 either side of its axis, hidden (it is inside); in the section they are not cut away
  const side = by(fv.id).threads; assert.equal(side.length, 1); assert.equal(side[0].kind, 'side'); near(side[0].half, 3, 1e-9); assert.equal(side[0].seen, false);
  // the detail: the top view's lines within 6 of the tapped hole, at twice the sheet's scale
  const L = layoutOf(D, data), dv = L.views.find(v => v.id === 'dB'), tvl = L.views.find(v => v.id === tv.id);
  near(dv.s, 2 * tvl.s, 1e-12); assert.ok(withDetails(D, data).views.dB.vis.every(r => { for (let i = 0; i + 1 < r.length; i += 2) if (Math.hypot(r[i] - 10, r[i + 1] - 10) > 6 + 1e-6) return false; return true; }), 'inside its circle');
  for (const v of L.views) { const hw = v.w * v.s / 2, hh = v.h * v.s / 2; assert.ok(v.at[0] - hw > L.m - 1e-6 && v.at[0] + hw < L.W - L.m + 1e-6 && v.at[1] - hh > L.m - 1e-6 && v.at[1] + hh < L.H - L.m + 1e-6, v.dir + ' is on the sheet'); }
  // a radius: R4 on the plain hole's rim; a diameter on the tapped one reads as its thread
  const rim = { c: [30, 10, 10], r: 4, n: [0, 0, 1] };
  const gr = dimGeom(L, { id: 'r', view: tv.id, t: 'rad', ang: 30, off: 8 }, { a: rim }); assert.equal(gr.text, 'R4'); assert.equal(gr.arrows.length, 1);
  const gd = dimGeom(L, { id: 'd', view: tv.id, t: 'dia', ang: 30, off: 8 }, { a: { c: [10, 10, 10], r: 2.5, n: [0, 0, 1], label: 'M6×1' } }); assert.equal(gd.text, 'M6×1');
  // an angle between the plate's bottom edge and a line at 30° to it (corners given directly), 30°
  const ga = dimGeom(L, { id: 'a', view: fv.id, t: 'ang', off: 12 }, { a: { pt: [0, 0, 0] }, b: { pt: [40, 0, 0] }, c: { pt: [0, 0, 0] }, d: { pt: [20 * Math.cos(Math.PI / 6), 0, 20 * Math.sin(Math.PI / 6)] } });
  near(ga.value, 30, 1e-9); assert.equal(ga.text, '30°');
  // the sheet as a DXF: R12, millimetres, the layers and line types, its lines, the section's name and the thread
  const Dd = Object.assign(flat(D), { dims: [{ id: 'd', view: tv.id, t: 'dia', ang: 30, off: 8 }] });
  const dxf = new TextDecoder().decode(dxfOfSheet(Dd, data, { located: { d: { a: { c: [10, 10, 10], r: 2.5, label: 'M6×1' } } }, date: '16 Nov 2026' }));
  assert.match(dxf, /\$ACADVER\n1\nAC1009/); assert.match(dxf, /\$INSUNITS\n70\n4/);
  for (const name of ['VISIBLE', 'HIDDEN', 'CENTRE', 'DIMENSIONS', 'TEXT']) assert.match(dxf, new RegExp('\\nLAYER\\n2\\n' + name + '\\n'));
  assert.ok((dxf.match(/\n0\nLINE\n/g) || []).length > 100);
  assert.match(dxf, /\n1\nSECTION A-A\n/); assert.match(dxf, /\n1\nDETAIL B \(4:1\)\n/); assert.match(dxf, /\n1\nM6x1\n/);
  assert.match(dxf, /\n8\nCENTRE\n6\nCENTER\n/, 'centre marks on their layer, chained');
  assert.match(dxf, /0\nEOF\n$/);
  // and the PDF still writes
  assert.match(new TextDecoder('latin1').decode(pdfOfSheet(Dd, data, {})), /\(SECTION A-A\) Tj/);
});

/* sheets: a drawing from before them opens as its one sheet; the open sheet is read and written through the drawing,
   and kept only in its sheets; a new sheet has its own views. Tolerances on a dimension's text; the bill of
   materials from the parts shown; a PDF of two sheets has two pages; a DXF has them side by side */
test('sheets, tolerances, notes, balloons and the bill of materials', async () => {
  const { sheetOf, newSheet, tolText, bomRows, bomCsv, pdfOfSheets, dxfOfSheets } = await import('../../src/core/drawing.js');
  const old = { id: 'd1', name: 'Old', of: 's1', sheet: 'A3', scale: 0.5, views: [{ id: 'v1', dir: 'front' }, { id: 'v2', dir: 'top' }], dims: [{ id: 'x', view: 'v1', t: 'ext', axis: 'x', tol: { k: 'sym', p: 0.1 }, pre: '2×' }], title: { title: 'Bracket' } };
  const D = normDrawing(old);
  assert.equal(D.sheets.length, 1); assert.equal(D.sheet, 'A3'); assert.equal(D.scale, 0.5); assert.equal(D.views.length, 2);
  assert.deepEqual(D.dims[0].tol, { k: 'sym', p: 0.1, m: 0.1 }); assert.equal(D.dims[0].pre, '2×');
  const kept = JSON.parse(JSON.stringify(D));
  assert.ok(!('views' in kept) && kept.sheets[0].views.length === 2, 'the open sheet is kept in its sheets alone');
  D.sheets.push(newSheet(D, 1)); D.at = 1;
  assert.equal(D.views.length, 4); assert.equal(D.dims.length, 0); assert.equal(D.sheet, 'A3', 'a new sheet takes the open one’s paper');
  assert.ok(!D.views.some(v => ['v1', 'v2'].includes(v.id)), 'its views have their own ids');
  D.notes = [{ id: 'n', text: 'Anodise', at: [20, 20] }];
  assert.equal(sheetOf(D, 0).notes.length, 0, 'the first sheet has none'); assert.equal(D.sheets[1].notes.length, 1);
  const back = normDrawing(JSON.parse(JSON.stringify(D)));
  assert.equal(back.at, 1); assert.equal(back.sheets.length, 2); assert.equal(back.notes[0].text, 'Anodise');
  // tolerances
  const g = { text: '40', value: 40 }, gd = { text: 'Ø6', value: 6 };
  assert.equal(tolText({ tol: { k: 'sym', p: 0.1 } }, g), '40 ±0.1');
  assert.equal(tolText({ tol: { k: 'dev', p: 0.2, m: 0.05 } }, g), '40 +0.2 -0.05');
  assert.equal(tolText({ tol: { k: 'lim', p: 0.012, m: 0 } }, gd), 'Ø6.01/6');
  assert.equal(tolText({ tol: { k: 'fit', fit: 'H7' }, pre: '4×' }, gd), '4× Ø6 H7');
  assert.equal(tolText({ tol: { k: 'sym', p: 0.1 } }, { text: 'M6×1', value: 6 }), 'M6×1', 'a thread’s label takes none');
  // the bill of materials: by Part Studio and part, numbered as they first come
  const rows = bomRows([{ doc: 's', part: 'a' }, { doc: 's', part: 'b' }, { doc: 's', part: 'a' }, { doc: 't', part: 'a' }], x => ({ name: x.doc + x.part, material: 'Steel', mass: 2 }));
  assert.deepEqual(rows.map(r => [r.item, r.name, r.qty]), [[1, 'sa', 2], [2, 'sb', 1], [3, 'ta', 1]]);
  const csv = bomCsv([{ item: 1, name: 'Plate, 4 mm', qty: 2, material: 'Aluminium', mass: 12.5 }]);
  assert.equal(csv, '﻿Item,Name,Quantity,Material,Mass each (g),Mass (g)\r\n1,"Plate, 4 mm",2,Aluminium,12.5,25\r\n');
  // two sheets: a PDF of two pages, a DXF of both side by side (the second's lines past the first's width)
  const data = { views: {} }, pages = [0, 1].map(k => ({ D: sheetOf(D, k), data, opts: { sheetNo: [k + 1, 2], bom: rows } }));
  D.sheets[1].bom = true;
  const pdf = new TextDecoder('latin1').decode(pdfOfSheets(pages));
  assert.equal((pdf.match(/\/Type \/Page /g) || []).length, 2); assert.match(pdf, /\(2 of 2 /); assert.match(pdf, /\(Anodise\) Tj/); assert.match(pdf, /\(ITEM\) Tj/);
  const dxf = new TextDecoder().decode(dxfOfSheets(pages)), xs = [...dxf.matchAll(/\n10\n([\d.]+)\n/g)].map(m => +m[1]);
  assert.ok(Math.max(...xs) > 420 + 20, 'the second sheet is beside the first: ' + Math.max(...xs));
});

test('a moved, scaled view places lines, hatching, centre marks and thread sides in sheet millimetres', () => {
  const D = normDrawing({ scale: 2, hidden: true, marks: true, views: [{ id: 'front', dir: 'front', at: [73, 59] }] });
  const box = [8, -5, 16, -5, 16, 1, 8, 1, 8, -5];
  const data = { views: { front: {
    vis: [box], hid: [[9, -4, 15, 0]], cut: [box], circles: [{ c: [11, -3], r: 1 }],
    threads: [{ kind: 'side', a: [10, -2], b: [14, -2], half: 1, seen: true }],
  } } };
  const before = structuredClone(data), L = layoutOf(D, data), v = L.views[0];
  assert.deepEqual(L.toSheet(v, [12, -2]), [73, 59]);
  assert.deepEqual(L.toSheet(v, [8, 1]), [65, 53]);
  const lines = [], runs = [];
  drawSheet({ line: (...args) => lines.push(args), poly: (r, w) => runs.push([r, w]), text() {}, fill() {} }, D, data);
  const outline = [65, 65, 81, 65, 81, 53, 65, 53, 65, 65];
  assert.deepEqual(runs.find(([, w]) => w === 0.4)[0], outline);
  assert.deepEqual(runs.find(([, w]) => w === 0.18)[0], [67, 63, 79, 55]);
  const hasLine = (a, b, c, d, w) => lines.some(l => l[0] === a && l[1] === b && l[2] === c && l[3] === d && l[4] === w);
  for (const [x, y, u, z] of hatchLines([outline], 2.5)) assert.ok(hasLine(x, y, u, z, 0.13));
  assert.ok(hasLine(66.8, 61, 75.2, 61, 0.13));
  assert.ok(hasLine(71, 56.8, 71, 65.2, 0.13));
  assert.ok(hasLine(69, 57, 77, 57, 0.18));
  assert.ok(hasLine(69, 61, 77, 61, 0.18));
  assert.deepEqual(data, before);
});

test('curves are drawn to a hundredth of a millimetre on the sheet, and a view keeps the place it was given by the coarser steps (CB-76)', async () => {
  const K = await kernel(), st = plate(), part = K.regen(st).parts[0], D = flat(newDrawing('tA', 1)), items = [{ doc: st, part: part.id, id: part.id, p: [0, 0, 0], q: [0, 0, 0, 1] }];
  const got = K.drawingViews(items, viewsOf(D)), top = got[D.views.findIndex(v => v.dir === 'top')];
  const rim = top.vis.filter(r => r.length > 8);
  assert.equal(rim.length, 1);
  const n = rim[0].length / 2 - 1;
  assert.ok(n >= 96, n + ' steps round the rim');
  // no step's middle further from the circle than 0.01 mm at the scale that has 40 mm fill an A2 sheet
  for (let i = 0; i < n; i++) { const r = rim[0]; near(Math.hypot((r[2 * i] + r[2 * i + 2]) / 2 - 30, (r[2 * i + 1] + r[2 * i + 3]) / 2 - 10), 4, 1e-3 * 1.2); }
  // the view's place is by box; its overall dimensions by the lines themselves
  const data = dataOf(D, got), L0 = layoutOf(D, data), f = L0.views.find(v => v.dir === 'front'), wide = JSON.parse(JSON.stringify(data));
  wide.views[f.id].vis[0][0] -= 0.004;
  const f2 = layoutOf(D, wide).views.find(v => v.dir === 'front');
  assert.deepEqual([f2.at, f2.c, f2.s], [f.at, f.c, f.s]);
  assert.notDeepEqual(f2.ext, f.ext);
});

test('the points a view shows: ends and corners, and where a line meets an arc; not a seam, nor a line that carries on', () => {
  const arc = (c, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; }).flat();
  const has = (pts, p) => pts.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6);
  const pts = drawnPoints([[0, 0, 10, 0], [10, 0, 20, 0], arc([20, 5], 5, -90, 0, 24), [25, 5, 25, 20], [25, 20, 0, 0], arc([50, 50], 4, 0, 360, 96), arc([80, 50], 4, 0, 90, 24), arc([80, 50], 4, 90, 360, 72)]);
  assert.ok(has(pts, [0, 0]) && has(pts, [25, 20]), 'corners');
  assert.ok(has(pts, [20, 0]) && has(pts, [25, 5]), 'the ends of a round');
  assert.ok(!has(pts, [10, 0]), 'a line that carries on');
  assert.ok(!has(pts, [54, 50]) && !has(pts, [84, 50]) && !has(pts, [80, 54]), 'a circle’s seam');
  // of an edge, only what is drawn
  const quarter = drawnSteps(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI; return [80 + 4 * Math.cos(a), 50 + 4 * Math.sin(a)]; }), [arc([80, 50], 4, 0, 90, 24)], 0.05);
  assert.equal(quarter.length, 4);
});

test('a drawing’s files are called by its title, or by the document’s name and the drawing’s (CB-81)', () => {
  const D = newDrawing('tA', 2);
  assert.equal(drawingFile(D, 'Lens mount'), 'Lens mount - ' + D.name);
  D.title.title = '  Cage plate '; assert.equal(drawingFile(D, 'Lens mount'), 'Cage plate');
});

test('an undo says what it changed when that is on another tab, and nothing when it is on the one that is open (CB-106)', () => {
  const F = normFile({ format: 'jekcad', tabs: [Object.assign(plate(), { name: 'Plate' }), newDrawing('tA', 1)] }), was = JSON.parse(JSON.stringify(F)), D = was.tabs[1];
  D.sheets[0].dims.push({ id: 'x', t: 'ext', view: D.sheets[0].views[0].id, axis: 'x', off: 10 });   // (one a file can hold: the two are compared as they would open)
  assert.equal(stepSays('Undid', was, F, 'tA'), 'Undid: a change to the dimensions of “' + D.name + '”. It is on another tab.');
  assert.equal(stepSays('Undid', was, F, D.id), '');
  const one = JSON.parse(JSON.stringify(F)); one.tabs.pop();
  assert.equal(stepSays('Undid', one, F, 'tA'), 'Undid: “' + D.name + '” is in the document again. It is on another tab.');
  assert.equal(stepSays('Redid', F, F, 'tA'), '');
});

/* ---------- a dimension held to a centre, and to a corner a section's cut makes (CB-70, CB-73) ----------
   on the demo: a plate 80 × 50 × 8 with four counterbored holes at (±30, ±17), Ø4.5 through and Ø8 × 4.4 deep */
const readDoc = f => normFile(JSON.parse(readFileSync(new URL(f, import.meta.url)))), DEMO = '../../../demos/lens-mount-plate.jekcad';
const demo = () => readDoc(DEMO).tabs[0], copyOf = x => JSON.parse(JSON.stringify(x)), HOME = { p: [0, 0, 0], q: [0, 0, 0, 1] };
const changedDoc = (st, fn) => { const d = copyOf(st); fn(d, id => d.features.find(f => f.id === id)); return d; };
/* the ref of the round edge about (x, y) at height z of radius r, as a click on its centre has it made */
function centreOfRim(K, st, c, r, place) {
  const p = K.regen(st).parts[0], from = c3 => Math.hypot(...c3);
  for (let j = 0; j < p.edgeKinds.length; j++) {
    if (p.edgeKinds[j] !== 'circle') continue;
    const g = K.drawLocate([Object.assign({ doc: st, part: p.id, ref: K.refs([{ part: p.id, kind: 'edge', index: j }])[0] }, HOME)])[0];
    if (g && Math.abs(g.r - r) < 1e-6 && from(g.c.map((v, i) => v - c[i])) < 1e-6) return Object.assign(K.drawLocate([Object.assign({ doc: st, part: p.id, at: 'centre', pick: { part: p.id, kind: 'edge', index: j } }, place || HOME)])[0], { at: 'centre' });
  }
  return assert.fail('no rim at ' + c);
}
const whereIs = (K, st, end, more) => { const g = K.drawLocate([Object.assign({ doc: st, part: 'ex1', ref: end.ref, at: end.at, side: end.side }, HOME, more)])[0]; return g && g.pt ? g.pt.map(v => +v.toFixed(5) + 0) : null; };

test('a dimension held to a hole’s centre: centre to centre and to a corner; it follows the hole past another, and is lost with it (CB-70)', async () => {
  const K = await kernel(), st = demo(), c = [[-30, -17, 8], [30, -17, 8], [30, 17, 8], [-30, 17, 8]].map(q => centreOfRim(K, st, q, 4));
  const part = K.regen(st).parts[0], vi = (() => { for (let i = 0; i < part.verts.length / 3; i++) if (Math.hypot(part.verts[3 * i] + 40, part.verts[3 * i + 1] + 19, part.verts[3 * i + 2] - 8) < 1e-6) return i; return -1; })();
  const corner = { ref: K.drawLocate([Object.assign({ doc: st, part: 'ex1', pick: { part: 'ex1', kind: 'vertex', index: vi } }, HOME)])[0].ref };
  const D0 = newDrawing('tA', 1), tv = D0.views.find(v => v.dir === 'top').id, lin = (id, dir, a, b) => ({ id, view: tv, t: 'lin', dir, off: 12, a, b });
  const D = normDrawing(Object.assign(flat(D0), { dims: [lin('across', 'h', c[0], c[1]), lin('up', 'v', c[0], c[3]), lin('edge', 'h', corner, c[0])] }));
  assert.equal(D.dims.length, 3); assert.equal(D.dims[0].a.at, 'centre'); assert.equal(D.dims[2].a.at, undefined);
  const read = doc => { const q = K.regen(doc).parts[0], data = dataOf(D, K.drawingViews([Object.assign({ doc, part: q.id, id: q.id }, HOME)], viewsOf(D))), L = layoutOf(D, data); return D.dims.map(d => { const g = dimGeom(L, d, { a: K.drawLocate([Object.assign({ doc, part: 'ex1', ref: d.a.ref, at: d.a.at }, HOME)])[0], b: K.drawLocate([Object.assign({ doc, part: 'ex1', ref: d.b.ref, at: d.b.at }, HOME)])[0] }); return g && +g.value.toFixed(5); }); };
  assert.deepEqual(read(st), [60, 34, 10]);
  // the first hole moved to the right of the fourth (the kernel numbers the holes' faces the other way about now)
  assert.deepEqual(read(changedDoc(st, (d, f) => { f('sk2').ents.find(e => e.id === 'p0').c = [-25, -15]; })), [55, 32, 15]);
  // the plate 100 wide: the holes stay, the corner goes
  assert.deepEqual(read(changedDoc(st, d => { d.variables.find(v => v.name === 'width').expr = '100 mm'; })), [60, 34, 20]);
  // another hole gone: these stay where they are; this one gone: lost, never another hole's
  assert.deepEqual(read(changedDoc(st, (d, f) => { f('sk2').ents = f('sk2').ents.filter(e => e.id !== 'p2'); })), [60, 34, 10]);
  assert.deepEqual(read(changedDoc(st, (d, f) => { f('sk2').ents = f('sk2').ents.filter(e => e.id !== 'p0'); })), [null, null, null]);
  // the holes made plain, with no counterbore's rim to hold to: still where they were
  assert.deepEqual(read(changedDoc(st, (d, f) => { f('h1').kind = 'simple'; })), [60, 34, 10]);
});

test('a centre is held through a pattern’s copies, a bevelled rim, a round corner, and where an assembly puts the part (CB-70)', async () => {
  const K = await kernel(), st = demo();
  // a pattern of the four holes, 20 further up each: a copy is of its own hole
  const pat = changedDoc(st, d => { d.features.splice(5, 0, Object.assign(newFeature(newDoc(), 'lpattern', { items: ['h1'], dir: 'y', count: '2', spacing: '9 mm' }), { id: 'pt' })); }), out = K.regen(pat);
  assert.ok(out.features.every(f => f.ok), out.features.map(f => f.error).join());
  const c = centreOfRim(K, pat, [30, -8, 0], 2.25);
  assert.deepEqual(whereIs(K, pat, c), [30, -8, 0]);
  assert.deepEqual(whereIs(K, changedDoc(pat, (d, f) => { f('sk2').ents.find(e => e.id === 'p1').c = [-33, -16]; }), c), [-33, -7, 0]);
  // one hole alone, patterned: its copies are numbered by the pattern
  const one = changedDoc(pat, (d, f) => { f('sk2').ents = f('sk2').ents.filter(e => e.id === 'p1'); }), c1 = centreOfRim(K, one, [30, -8, 0], 2.25);
  assert.deepEqual(whereIs(K, changedDoc(one, (d, f) => { f('sk2').ents[0].c = [25, -16]; }), c1), [25, -7, 0]);
  // the top rims bevelled: named after a face that has no firm name, so the centre is held by the hole's other end
  const rims = (() => { const p = K.regen(st).parts[0], r = []; for (let j = 0; j < p.edgeKinds.length; j++) { const x = K.refs([{ part: 'ex1', kind: 'edge', index: j }])[0]; if (x.type === 'circle' && x.faces.includes('ex1.end') && x.faces.some(n => n.startsWith('h1.'))) r.push(x); } return r; })();
  assert.equal(rims.length, 4);
  const bev = changedDoc(st, d => { d.features.push(Object.assign(newFeature(newDoc(), 'chamfer', { edges: rims, distance: '0.5 mm' }), { id: 'ch' })); });
  assert.ok(K.regen(bev).features.every(f => f.ok), K.regen(bev).features.map(f => f.error).join());
  const cb = centreOfRim(K, bev, [-30, -17, 8], 4.5);
  assert.ok(cb.ref.faces.every(n => !/^ch\./.test(n)), cb.ref.faces.join());
  assert.deepEqual(whereIs(K, changedDoc(bev, (d, f) => { f('sk2').ents.find(e => e.id === 'p0').c = [-25, -15]; }), cb).slice(0, 2), [-25, -15]);
  // the plate's round corner, R6 made R9
  const round = centreOfRim(K, st, [-34, -19, 8], 6);
  assert.deepEqual(whereIs(K, changedDoc(st, (d, f) => { f('f1').radius = '9 mm'; }), round), [-31, -16, 8]);
  // moved and turned a quarter by an assembly
  const h = Math.SQRT1_2; assert.deepEqual(whereIs(K, st, round, { p: [100, 0, 0], q: [0, 0, h, h] }), [119, -34, 8]);
});

/* the corners a section of the demo at x = X makes, seen from +x: { 'y,z': its end of a dimension } */
function cutEnds(K, st, X, place) {
  const p = K.regen(st).parts[0], v = K.drawingViews([Object.assign({ doc: st, part: p.id, id: p.id }, place || HOME)], [{ id: 's', n: [1, 0, 0], x: [0, 1, 0], cut: { o: [X, 0, 0], n: [1, 0, 0] } }])[0];
  assert.ok(v.corners, 'the kernel gives a section’s corners');
  return Object.fromEntries(v.corners.map(k => [k.w.slice(1).map(c => +c.toFixed(3) + 0).join(), Object.assign({ ref: k.ref, at: 'cut' }, k.side ? { side: k.side } : {})]));
}
test('a dimension held to corners a section’s cut makes: a counterbore’s depth, the holes’ pitch; they follow the model, or are lost (CB-73)', async () => {
  const K = await kernel(), st = demo(), at = cutEnds(K, st, -30), cut = { cut: { o: [-30, 0, 0], n: [1, 0, 0] } }, w = (doc, e) => whereIs(K, doc, e, cut);
  // the plate's four, and eight a hole
  assert.equal(Object.keys(at).length, 20);
  const rim = at['-13,8'], floor = at['-13,3.6'], wall = at['-14.75,3.6'], other = at['19.25,3.6'], edge = at['-25,8'];
  assert.deepEqual([w(st, rim), w(st, floor), w(st, wall), w(st, other), w(st, edge)], [[-30, -13, 8], [-30, -13, 3.6], [-30, -14.75, 3.6], [-30, 19.25, 3.6], [-30, -25, 8]]);
  // deeper, wider; the hole moved off the cut's line (still cut, by a shorter chord) and past the other in the kernel's count
  assert.deepEqual(w(changedDoc(st, (d, f) => { f('h1').cbDepth = '5 mm'; }), floor), [-30, -13, 3]);
  assert.deepEqual(w(changedDoc(st, (d, f) => { f('h1').cbDia = '9 mm'; }), rim), [-30, -12.5, 8]);
  const by = changedDoc(st, (d, f) => { f('sk2').ents.find(e => e.id === 'p0').c = [-29, -15]; });
  assert.deepEqual(w(by, rim), [-30, +(-15 + Math.sqrt(15)).toFixed(5), 8]); assert.deepEqual(w(by, other), [-30, 19.25, 3.6]);
  // blind now: there is a bottom to the hole, and the counterbore's floor is still its own
  assert.deepEqual(w(changedDoc(st, (d, f) => { f('h1').end = 'blind'; f('h1').depth = '6 mm'; }), floor), [-30, -13, 3.6]);
  // off the cut altogether, or gone: lost, not another's
  for (const doc of [changedDoc(st, (d, f) => { f('sk2').ents.find(e => e.id === 'p0').c = [-20, -17]; }), changedDoc(st, (d, f) => { f('sk2').ents = f('sk2').ents.filter(e => e.id !== 'p0'); }), changedDoc(st, (d, f) => { f('h1').kind = 'simple'; })]) assert.equal(w(doc, floor), null);
  // on the sheet, through the file: 4.4 deep, 34 from wall to wall
  const D0 = newDrawing('tA', 1), tv = D0.views.find(v => v.dir === 'top').id;
  const lin = (id, dir, a, b) => ({ id, view: 'sB', t: 'lin', dir, off: 12, a, b });
  const D = normDrawing(copyOf(normDrawing(Object.assign(flat(D0), { views: D0.views.concat([{ id: 'sB', dir: 'section', of: tv, axis: 'v', pos: -30 }]), dims: [lin('deep', 'a', rim, floor), lin('pitch', 'a', wall, other)] }))));
  const got = K.drawingViews([Object.assign({ doc: st, part: 'ex1', id: 'ex1' }, HOME)], kernelViews(D)), data = dataOf(D, got), cutOf = frameOf(D, D.views.find(v => v.id === 'sB')).cut;
  const located = Object.fromEntries(D.dims.map(d => [d.id, Object.fromEntries(['a', 'b'].map(k => [k, K.drawLocate([Object.assign({ doc: st, part: 'ex1', ref: d[k].ref, at: d[k].at, side: d[k].side, cut: cutOf }, HOME)])[0]]))]));
  assert.deepEqual(D.dims.map(d => dimGeom(layoutOf(D, data), d, located[d.id]).text), ['4.4', '34']);
  assert.match(new TextDecoder('latin1').decode(pdfOfSheet(D, data, { located })), /\(4\.4\) Tj[^]*\(34\) Tj/);
  assert.match(new TextDecoder().decode(dxfOfSheet(D, data, { located })), /\n1\n4\.4\n[^]*\n1\n34\n/);
});

test('a section’s corner is given only where a rebuild cannot give another for it, and turns with its part (CB-73)', async () => {
  const K = await kernel(), st = demo(), h = Math.SQRT1_2;
  // the part turned half round: its corners are found on it, each side told in its own directions
  const place = { p: [0, 0, 0], q: [0, 0, 1, 0] }, at = cutEnds(K, st, 30, place), e = at['13,8'], cut = { o: [30, 0, 0], n: [1, 0, 0] };
  assert.deepEqual(e.side.map(v => +v.toFixed(6) + 0), [0, 1, 0]);
  assert.deepEqual(whereIs(K, st, e, Object.assign({ cut }, place)), [30, 13, 8]);
  assert.deepEqual(whereIs(K, st, e, { p: [0, 0, 0], q: [0, 0, h, h], cut: { o: [0, -30, 0], n: [0, 1, 0] } }), [13, -30, 8]);
  // a plate cut along a hole that a bevel runs round: the corners of the bevel are not offered, the others are
  const p = K.regen(st).parts[0], rims = []; for (let j = 0; j < p.edgeKinds.length; j++) { const x = K.refs([{ part: 'ex1', kind: 'edge', index: j }])[0]; if (x.type === 'circle' && x.faces.includes('ex1.end') && x.faces.some(n => n.startsWith('h1.'))) rims.push(x); }
  const bev = cutEnds(K, changedDoc(st, d => { d.features.push(Object.assign(newFeature(newDoc(), 'chamfer', { edges: rims, distance: '0.5 mm' }), { id: 'ch' })); }), -30);
  assert.ok(!bev['-12.5,8'] && !bev['-13,7.5'] && bev['-13,3.6'] && bev['-25,8'], Object.keys(bev).join(' '));
});

test('a new diameter or radius on a drilled hole stays on its own hole, however the others move; one saved before is as it was (CB-117)', async () => {
  const K = await kernel(), doc = newDoc(), sk = rectSketch(doc, 80, 40), ex = newFeature(doc, 'extrude', { sketch: sk.id, regions: [[1, 1]], depth: '10', op: 'new' });
  const ps = pointsSketch(doc, [[15, 20], [40, 20], [65, 20]], { kind: 'face', part: ex.id, names: [ex.id + '.end'], pt: [1, 1, 10], type: 'plane', out: true }), hole = newFeature(doc, 'hole', { sketch: ps.id, kind: 'cbore', dia: '5', end: 'through', cbDia: '9', cbDepth: '3' });
  doc.features.push(sk, ex, ps, hole); const id = i => ps.ents[i].id;
  const M = K.regen(doc).parts[0], ask = (d, ref) => { const g = K.drawLocate([Object.assign({ doc: d, part: M.id, ref }, HOME)])[0]; return g && [...g.c.map(v => +v.toFixed(5) + 0), g.r]; };
  const pickAt = (d, c, r) => { const p = K.regen(d).parts[0]; for (let j = 0; j < p.edgeKinds.length; j++) { const pick = { part: p.id, kind: 'edge', index: j }, ref = K.drawLocate([Object.assign({ doc: d, part: p.id, pick }, HOME)])[0].ref, g = ask(d, ref); if (g && g[3] === r && c.every((v, i) => Math.abs(v - g[i]) < 1e-6)) return ref; } return assert.fail('no rim at ' + c); };
  const big = pickAt(doc, [40, 20, 10], 4.5), small = pickAt(doc, [40, 20, 0], 2.5);
  assert.ok(big.firm.some(n => n === hole.id + '.@' + id(1) + '.b') && small.firm.some(n => n === hole.id + '.@' + id(1) + '.w'), JSON.stringify([big, small]));
  assert.ok(big.faces.every(n => !n.includes('@')), 'the names it had before are still there');
  const to = (d, i, c) => changedDoc(d, (x, f) => { const s = f(ps.id); if (c) s.ents.find(e => e.id === id(i)).c = c; else s.ents = s.ents.filter(e => e.id !== id(i)); });
  // the first hole moved past the middle one, right up to where it was, or gone; the middle one moved itself
  for (const [d, x] of [[to(doc, 0, [52, 20]), 40], [to(doc, 0, null), 40], [to(to(doc, 1, [25, 20]), 0, [41, 20]), 25], [to(doc, 1, [75, 8]), 75]]) { const g = ask(d, big), s = ask(d, small); assert.deepEqual([g && g[0], g && g[3], s && s[0], s && s[3]], [x, 4.5, x, 2.5]); }
  // its own hole gone: lost, never another's; its size changed: followed
  assert.equal(ask(to(doc, 1, null), big), null); assert.equal(ask(to(doc, 1, null), small), null);
  assert.equal(ask(changedDoc(doc, (d, f) => { f(hole.id).cbDia = '11'; }), big)[3], 5.5);
  // the counterbore gone: the hole itself is not 9 across, so it is lost; the hole's own diameter is still told
  const plain = changedDoc(doc, (d, f) => { f(hole.id).kind = 'simple'; });
  assert.equal(ask(plain, big), null); assert.equal(ask(plain, small)[3], 2.5);
  // the rims bevelled: the wall is still as wide
  const rim = Object.assign({}, small); delete rim.firm;
  const bev = changedDoc(doc, d => { d.features.push(Object.assign(newFeature(newDoc(), 'chamfer', { edges: [Object.assign({ type: 'circle' }, rim)], distance: '0.5 mm' }), { id: 'ch' })); });
  assert.ok(K.regen(bev).features.every(f => f.ok), K.regen(bev).features.map(f => f.error).join()); assert.equal(ask(bev, small)[3], 2.5);
  // an edge that is no hole's gets no such names; a ref from before is found as it was, by its faces and the nearest
  const old = Object.assign({}, big); delete old.firm;
  assert.deepEqual(ask(doc, old), [40, 20, 10, 4.5]);
  { const p = K.regen(doc).parts[0], js = p.edgeKinds.map((k, j) => (k === 'circle' ? -1 : j)).filter(j => j >= 0), refs = K.drawLocate(js.map(index => Object.assign({ doc, part: p.id, pick: { part: p.id, kind: 'edge', index } }, HOME))); assert.ok(refs.length && refs.every(g => !('firm' in g.ref))); }
  // through the file: kept as given, and what is broken in it dropped
  const D0 = flat(newDrawing('tA', 1)), dim = ref => ({ id: 'd', view: 'top', t: 'dia', off: 8, a: { ref: Object.assign({ kind: 'edge', part: 'ex1', faces: ['a', 'b'], pt: [1, 0, 0] }, ref) }, ang: 45 }), kept = ref => normDrawing(Object.assign({}, D0, { views: [{ id: 'top', dir: 'top' }], dims: [dim(ref)] })).dims[0].a.ref;
  assert.deepEqual(kept({ firm: big.firm }).firm, big.firm);
  for (const firm of [undefined, 'x', [], [3], ['a', 'b', 'c']]) assert.ok(!('firm' in kept({ firm })), JSON.stringify(firm));
});

test('an angle holds to a countersink’s sloping sides, cut through and seen from the side: 90°, then 82° when the feature is changed (CB-118)', async () => {
  const K = await kernel(), doc = newDoc(), sk = rectSketch(doc, 60, 40), ex = newFeature(doc, 'extrude', { sketch: sk.id, regions: [[1, 1]], depth: '12', op: 'new' });
  const ps = pointsSketch(doc, [[30, 20]], { kind: 'face', part: ex.id, names: [ex.id + '.end'], pt: [1, 1, 12], type: 'plane', out: true }), hole = newFeature(doc, 'hole', { sketch: ps.id, kind: 'csink', dia: '5', end: 'through', csDia: '12', csAngle: '90' });
  doc.features.push(sk, ex, ps, hole); const M = K.regen(doc).parts[0], wide = changedDoc(doc, (d, f) => { f(hole.id).csAngle = '82'; }), n = [1, 0, 0], cut = { o: [30, 0, 0], n };
  // by hand: 12 across at the top, 5 at the bottom of the cone, so (6 − 2.5) / tan(half) deep
  const deep = a => 12 - 3.5 / Math.tan(a / 2 * Math.PI / 180);
  const at = cutEnds(K, doc, 30), slope = [[14, 12], [17.5, 8.5], [26, 12], [22.5, 8.5]].map(q => at[q.join()]);
  assert.ok(slope.every(Boolean), 'the cone’s ends are among the cut’s corners: ' + Object.keys(at).join(' '));
  // the same four seen from the side with no cut: the widest of the cone's two rims, each side told
  const rims = M.edgeKinds.map((k, j) => j).filter(j => M.edgeKinds[j] === 'circle').map(index => { const pick = { part: M.id, kind: 'edge', index }, g = K.drawLocate([Object.assign({ doc, part: M.id, at: 'rim', pick }, HOME)])[0]; return { ref: g.ref, at: 'rim' }; });
  const rimsAt = z => rims.find(e => { const g = K.drawLocate([Object.assign({ doc, part: M.id, ref: e.ref, at: 'centre' }, HOME)])[0]; return g && Math.abs(g.pt[2] - z) < 1e-6; }), top = rimsAt(12), low = rimsAt(8.5);
  const seen = [[top, -1], [low, -1], [top, 1], [low, 1]].map(([e, s]) => Object.assign({ side: [0, s, 0] }, e));
  const dimsOf = ends => ({ id: 'g', view: 'v', t: 'ang', off: 12, a: ends[0], b: ends[1], c: ends[2], d: ends[3] });
  for (const [ends, view] of [[slope, { id: 'v', dir: 'section', of: 't', axis: 'v', pos: 30 }], [seen, { id: 'v', dir: 'right' }]]) {
    const D = normDrawing(copyOf(normDrawing(Object.assign(flat(newDrawing('tA', 1)), { views: [{ id: 't', dir: 'top' }, view], dims: [dimsOf(ends)] })))), dm = D.dims[0];
    assert.deepEqual(['a', 'b', 'c', 'd'].map(k => dm[k].at), ends.map(e => e.at));
    for (const [d, a] of [[doc, 90], [wide, 82]]) {
      const L = layoutOf(D, dataOf(D, K.drawingViews([Object.assign({ doc: d, part: M.id, id: M.id }, HOME)], kernelViews(D)))), q = K.drawLocate(['a', 'b', 'c', 'd'].map(k => Object.assign({ doc: d, part: M.id, ref: dm[k].ref, at: dm[k].at, side: dm[k].side, cut, eye: n }, HOME)));
      assert.deepEqual(q.map(g => g && g.pt.map(v => +v.toFixed(4) + 0)), [[30, 14, 12], [30, 17.5, +deep(a).toFixed(4)], [30, 26, 12], [30, 22.5, +deep(a).toFixed(4)]]);
      assert.equal(dimGeom(L, dm, { a: q[0], b: q[1], c: q[2], d: q[3] }).text, a + '°');
    }
  }
  // turned on the sheet by an assembly, it is still found; looked at along its axis there is no such end
  const h = Math.SQRT1_2, one = more => K.drawLocate([Object.assign({ doc, part: M.id, ref: top.ref, at: 'rim', side: [0, 1, 0] }, HOME, more)])[0];
  near(one({ q: [0, 0, h, h], eye: [0, 1, 0] }).pt[0], -26, 1e-6); assert.equal(one({ eye: [0, 0, 1] }), null);
  // a rim's end with no side, or on a length, is not kept as one
  const E = { ref: { kind: 'edge', part: 'ex1', faces: ['a', 'b'], pt: [1, 0, 0] } }, keeps = (t, a) => normDrawing(Object.assign(flat(newDrawing('tA', 1)), { views: [{ id: 'v', dir: 'front' }], dims: [{ id: 'l', view: 'v', t, off: 10, a, b: E, c: E, d: E, dir: 'h' }] })).dims[0].a;
  assert.deepEqual([keeps('ang', Object.assign({ at: 'rim', side: [0, 1, 0] }, E)), keeps('ang', Object.assign({ at: 'rim' }, E)), keeps('lin', Object.assign({ at: 'rim', side: [0, 1, 0] }, E))].map(e => e.at), ['rim', undefined, undefined]);
});

test('files from before open as they did and gain nothing; what is broken in the new fields is cleaned (CB-70, CB-73)', () => {
  for (const f of [DEMO, './fixtures/lens-holder.jekcad']) {
    const F = readDoc(f), text = JSON.stringify(fileData(F));
    assert.ok(!/"at":"|"side"/.test(text), f); assert.equal(JSON.stringify(fileData(normFile(JSON.parse(text)))), text);
  }
  const V = { ref: { kind: 'vertex', part: 'ex1', faces: ['a', 'b', 'c'], pt: [0, 0, 0] } }, E = { ref: { kind: 'edge', part: 'ex1', faces: ['a', 'b'], pt: [1, 0, 0] } };
  const sheet = dims => ({ id: 's', name: 'Sheet 1', sheet: 'A4', scale: 0, hidden: false, marks: true, bom: false, views: [{ id: 'top', dir: 'top' }, { id: 'sec', dir: 'section', of: 'top', axis: 'v', pos: 0, label: 'A' }, { id: 'det', dir: 'detail', of: 'sec', c: [0, 0], r: 5, k: 2, label: 'B' }], dims, notes: [{ id: 'n', text: 'x', at: [1, 1], view: 'top', a: E }], balloons: [] });
  const norm = dims => copyOf(normDrawing({ id: 'd', of: 'tA', sheets: [sheet(dims)] })).sheets[0];
  // an old drawing, every kind of dimension in it: to the letter
  const old = [{ id: 'l', view: 'top', t: 'lin', off: 10, a: V, b: V, dir: 'h' }, { id: 'e', view: 'top', t: 'lin', off: 10, a: E, b: V, dir: 'h' }, { id: 'd', view: 'top', t: 'dia', off: 8, a: E, ang: 45 }, { id: 'a', view: 'top', t: 'ang', off: 15, a: V, b: V, c: V, d: V }, { id: 'x', view: 'top', t: 'ext', off: 10, axis: 'x' }];
  assert.equal(JSON.stringify(norm(old)), JSON.stringify(sheet(old)));
  // the new fields are kept as they are, on a detail of the section too
  const cut = Object.assign({}, E, { at: 'cut', side: [0, 1, 0] }), mid = Object.assign({}, E, { at: 'centre' }), kept = [{ id: 'l', view: 'sec', t: 'lin', off: 10, a: cut, b: mid, dir: 'h' }, { id: 'm', view: 'det', t: 'lin', off: 10, a: Object.assign({}, E, { at: 'cut' }), b: V, dir: 'v' }, { id: 'a', view: 'sec', t: 'ang', off: 15, a: cut, b: V, c: V, d: cut }];
  assert.equal(JSON.stringify(norm(kept)), JSON.stringify(sheet(kept)));
  // no such place; a corner has none; no cut in this view; not an edge's own; a side that is no direction
  const end = (view, a, t = 'lin') => norm([{ id: 'l', view, t, off: 10, a, b: V, c: V, d: V, dir: 'h' }]).dims[0].a;
  assert.deepEqual(end('sec', Object.assign({}, E, { at: 'middle', side: 3 })), E);
  assert.deepEqual(end('sec', Object.assign({}, V, { at: 'centre' })), V);
  assert.deepEqual(end('top', cut), E);
  assert.deepEqual(end('sec', mid, 'ang'), E); assert.deepEqual(end('top', mid, 'dia'), E);
  for (const side of ['x', [0, 1], [0, null, 1], [0, 0, 0], [5, 0, 0]]) assert.deepEqual(end('sec', Object.assign({}, E, { at: 'cut', side })), Object.assign({}, E, { at: 'cut' }));
});
