// Drawings (core/drawing.js, and the kernel's views): a block with a hole seen from the front, the top and the right
// with its hidden lines taken out; the views laid out third angle at a scale that fits the sheet; dimensions that
// measure the model and follow it; the sheet as a PDF.
import { test } from 'node:test';
import assert from 'node:assert/strict';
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
  D.sheets[0].dims.push({ id: 'x', t: 'ext' });
  assert.equal(stepSays('Undid', was, F, 'tA'), 'Undid: a change to the dimensions of “' + D.name + '”. It is on another tab.');
  assert.equal(stepSays('Undid', was, F, D.id), '');
  const one = JSON.parse(JSON.stringify(F)); one.tabs.pop();
  assert.equal(stepSays('Undid', one, F, 'tA'), 'Undid: “' + D.name + '” is in the document again. It is on another tab.');
  assert.equal(stepSays('Redid', F, F, 'tA'), '');
});
