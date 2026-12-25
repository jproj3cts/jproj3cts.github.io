// A new drawing laid out tidily (core/drawing.js: tidy; the owner's decision 9), and a drawing from before drawn as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as DW from '../../src/core/drawing.js';
import { boxData, drawnOps, oldDrawing } from './tidy-helpers.mjs';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, (what || '') + ' ' + a + ' is not ' + b);
/* a new drawing of a box, its overall sizes on it if asked for */
function sheetOf(size, o = {}) {
  const D = DW.newDrawing('t', 1); Object.assign(D, o.set || {});
  for (const v of o.views || []) D.views.push(Object.assign({}, v, { of: D.views.find(x => x.dir === v.of).id }));
  const data = boxData(D, size); data.bomRows = o.rows || null;
  const L = DW.layoutOf(D, data);
  if (o.sizes) for (const x of DW.overallSizes(L.views)) D.dims.push({ id: 'q' + x.k, view: x.view, t: 'ext', axis: x.axis, off: x.axis === 'x' ? 10 : -10 });
  return { D, data, L, at: d => L.views.find(v => v.dir === d) };
}
/* each text and each view's box on the sheet, as rectangles, by a pen that notes them */
function placesOf(S, opts = {}) {
  const out = [], pen = { line() {}, poly() {}, fill() {}, text(x, y, t, size, al) { const w = t.length * size * 0.56, x0 = al === 'c' ? x - w / 2 : al === 'r' ? x - w : x; out.push({ t, r: [x0, y - size * 0.75, x0 + w, y] }); } };
  DW.drawSheet(pen, S.D, S.data, Object.assign({ bom: S.data.bomRows, date: '1 Jan 2027', source: 'Plate' }, opts));
  return { texts: out, boxes: S.L.views.map(v => ({ t: v.dir, r: [v.at[0] - v.w * v.s / 2, v.at[1] - v.h * v.s / 2, v.at[0] + v.w * v.s / 2, v.at[1] + v.h * v.s / 2] })) };
}
const meet = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.01 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.01;
const rows = n => Array.from({ length: n }, (_, i) => ({ item: i + 1, name: 'Part ' + i, qty: 1, material: '' }));
const NAMES = /^(FRONT|TOP|RIGHT|LEFT|BACK|BOTTOM|ISOMETRIC|SECTION .*)$/;

test('a drawing from before is drawn as it was, every line, letter and place of it: views placed or not, the parts list, sections, sizes (decision 9)', () => {
  const was = JSON.parse(readFileSync(new URL('./fixtures/drawing-before-tidy.json', import.meta.url), 'utf8'));
  for (const [name, ops] of Object.entries(was)) {
    const D = DW.normDrawing(oldDrawing(name));
    assert.ok(!JSON.stringify(D).includes('tidy') && !D.tidy, name + ' gains no mark');
    const now = drawnOps(DW, D);
    assert.equal(now.length, ops.length, name + ': as much is drawn');
    ops.forEach((o, i) => assert.deepEqual(now[i], o, name + ': ' + i));
  }
  // a sheet added to one is a new sheet, and leaves the first as it is; the title block they share stays as it was
  const D = DW.normDrawing(oldDrawing('fit')); D.sheets.push(DW.newSheet(D, 1));
  const back = DW.normDrawing(JSON.parse(JSON.stringify(D)));
  assert.deepEqual(back.sheets.map(s => !!s.tidy), [false, true]); assert.equal(DW.allTidy(back), false);
});

test('the parts list and the title block lie on no view, name or size, whatever the part, the sheet and the list (CB-83, CB-7)', () => {
  let n = 0;
  for (const size of [[40, 20, 10], [60, 40, 45], [120, 60, 150], [300, 20, 20], [20, 300, 10], [5, 5, 200], [80, 50, 30]]) for (const sheet of ['A4', 'A3']) for (const k of [0, 1, 6, 14]) {
    const S = sheetOf(size, { set: { sheet, bom: k > 0 }, rows: k ? rows(k) : null, sizes: true }), { texts, boxes } = placesOf(S), W = S.L.W, H = S.L.H, what = size.join('x') + ' ' + sheet + ' ' + k;
    const list = [W - 160, H - 46 - (k ? 4 + (k + 1) * 6 : 0), W - 10, H - 10], names = texts.filter(x => NAMES.test(x.t)), sizes = texts.filter(x => /^\d+$/.test(x.t) && x.r[1] < list[1] && S.D.dims.length && size.includes(+x.t));
    assert.equal(names.length, 4, what);
    for (const x of [...names, ...boxes, ...sizes]) { assert.ok(!meet(x.r, list), what + ': ' + x.t + ' on the list'); assert.ok(x.r[0] >= 10 && x.r[1] >= 10 && x.r[2] <= W - 10 && x.r[3] <= H - 10, what + ': ' + x.t + ' over the border'); n++; }
    const all = [...names, ...boxes]; all.forEach((a, i) => all.slice(i + 1).forEach(b => assert.ok(!meet(a.r, b.r), what + ': ' + a.t + ' on ' + b.t)));
  }
  assert.ok(n > 400);
});

test('ticking the list on moves what was laid out by itself, and not a view put by hand (CB-83)', () => {
  const plain = sheetOf([40, 20, 10], { set: { scale: 2 } }), list = sheetOf([40, 20, 10], { set: { scale: 2, bom: true }, rows: rows(4) });
  assert.ok(list.at('front').at[1] < plain.at('front').at[1] - 5, 'the front view goes up');
  for (const S of [plain, list]) { S.D.views.find(v => v.dir === 'iso').at = [200, 90]; S.D.views.find(v => v.dir === 'front').at = [90, 120]; }
  const a = DW.layoutOf(plain.D, plain.data), b = DW.layoutOf(list.D, list.data), at = (L, d) => L.views.find(v => v.dir === d).at;
  for (const L of [a, b]) { assert.deepEqual(at(L, 'iso'), [200, 90]); assert.deepEqual(at(L, 'front'), [90, 120]); }
});

test('To fit takes the largest usual scale that fits: 1:2 for a 120 × 60 × 150 box on A4, where 1:5 was taken (CB-166)', () => {
  const s = (size, o) => DW.scaleText(sheetOf(size, o).L.s);
  assert.equal(s([120, 60, 150]), '1:2');
  assert.deepEqual([[80, 50, 30], [60, 40, 45], [60, 20, 60]].map(x => s(x)), ['1:1', '1:1', '1:1']);
  // a longer list leaves less room
  assert.equal(s([120, 60, 150], { set: { bom: true }, rows: rows(14) }), '1:5');
  // a scale that is chosen is kept, and a view moved by hand does not change the scale To fit has found
  assert.equal(s([120, 60, 150], { set: { scale: 1 } }), '1:1');
  const S = sheetOf([120, 60, 150]); S.D.views[0].at = [200, 40]; assert.equal(DW.scaleText(DW.layoutOf(S.D, S.data).s), '1:2');
});

test('the overall sizes are each given once on the sheet, whichever views are on it, and not again where a length gives one (CB-166)', () => {
  const S = sheetOf([60, 40, 45]), dirs = l => l.map(x => S.L.views.find(v => v.id === x.view).dir + ' ' + x.axis).join();
  assert.equal(dirs(DW.overallSizes(S.L.views)), 'front x,front y,top y');
  assert.equal(dirs(DW.overallSizes(S.L.views.filter(v => v.dir !== 'top'))), 'front x,front y,right x');
  assert.equal(dirs(DW.overallSizes(S.L.views.filter(v => v.dir !== 'front'))), 'top x,top y,right y');
  const top = S.L.views.find(v => v.dir === 'top').id, lin = { id: 'l', view: top, t: 'lin', dir: 'h', off: 10, a: {}, b: {} };
  S.D.dims = [lin];
  assert.equal(dirs(DW.overallSizes(S.L.views, DW.sizesGiven(S.D, S.L.views, [{ id: 'l', g: { value: 60 } }]))), 'front y,top y');
  assert.equal(dirs(DW.overallSizes(S.L.views, DW.sizesGiven(S.D, S.L.views, [{ id: 'l', g: { value: 50 } }]))), 'front x,front y,top y');
});

test('a side view dragged stays in line with the front, a section with the view it cuts, also as that is moved; let go (free) it goes anywhere (CB-84, CB-166)', () => {
  const S = sheetOf([60, 40, 20], { views: [{ id: 'sA', dir: 'section', of: 'top', axis: 'v', pos: 20, label: 'A' }, { id: 'sB', dir: 'section', of: 'front', axis: 'h', pos: 5, label: 'B' }] });
  // (each point of the model level, or upright, across from itself in the two views)
  const level = (L, d) => { const f = L.views.find(v => v.dir === 'front'), v = L.views.find(x => x.dir === d || x.id === d), q = L.toSheet(v, [0, 7])[1]; return q - L.toSheet(d === 'sA' ? L.views.find(x => x.dir === 'top') : f, [0, 7])[1]; };
  const up = (L, d) => { const f = L.views.find(v => v.dir === 'front'), v = L.views.find(x => x.dir === d || x.id === d); return L.toSheet(v, [7, 0])[0] - L.toSheet(f, [7, 0])[0]; };
  const lined = (L, what) => { near(level(L, 'right'), 0, 1e-9, what + ' right'); near(level(L, 'sA'), 0, 1e-9, what + ' A'); near(up(L, 'top'), 0, 1e-9, what + ' top'); near(up(L, 'sB'), 0, 1e-9, what + ' B'); };
  lined(S.L, 'laid out');
  const own = d => S.D.views.find(v => v.dir === d || v.id === d), again = () => DW.layoutOf(S.D, S.data);
  own('right').at = [180, 50]; own('sA').at = [150, 199]; lined(again(), 'dragged');
  assert.equal(again().views.find(v => v.dir === 'right').at[0], 180, 'it goes along its line');
  own('front').at = [100, 95]; own('top').at = [30, 40]; lined(again(), 'the front moved');
  own('right').free = true; assert.deepEqual(again().views.find(v => v.dir === 'right').at, [180, 50]);
  const kept = DW.normDrawing(JSON.parse(JSON.stringify(S.D))); assert.equal(kept.views.find(v => v.dir === 'right').free, true);
});

test('a leader stops short of the words after a diameter, on either side, and an upright size with a tolerance keeps clear of its line (CB-79)', () => {
  const S = sheetOf([60, 40, 20]), top = S.L.views.find(v => v.dir === 'top').id, got = { a: { c: [20, 20, 20], r: 5, n: [0, 0, 1] } };
  for (const ang of [170, 10, 190, 91]) {
    const d = { id: 'd', view: top, t: 'dia', off: 8, ang, suf: 'THRU, all holes', a: {} }, g = DW.dimGeom(S.L, d, got), t = DW.tolText(d, g), w = t.length * 3 * 0.5 / 2, end = g.lines[0].slice(2);
    assert.ok(end[0] <= g.at[0] - w || end[0] >= g.at[0] + w, ang + ': the leader ends at ' + end[0] + ', the words are ' + w + ' each side of ' + g.at[0]);
    assert.ok(g.hit[0] <= g.at[0] - w && g.hit[2] >= g.at[0] + w, 'all of the words can be clicked');
  }
  const e = { id: 'e', view: top, t: 'ext', axis: 'y', off: -10, tol: { k: 'dev', p: 0.25, m: 0.15 } }, g = DW.dimGeom(S.L, e);
  assert.ok(g.at[0] + DW.tolText(e, g).length * 3 * 0.5 / 2 < g.lines[0][0]);
});

test('the title block’s material is the part’s until something is typed; not on a drawing from before (CB-81)', () => {
  const said = (D, material) => { const out = []; DW.drawSheet({ line() {}, poly() {}, fill() {}, text(x, y, t) { out.push(t); } }, D, boxData(D, [60, 40, 20]), { material }); return out.filter(t => /Steel|Alu/.test(t)).join(); };
  const D = DW.newDrawing('t', 1);
  assert.equal(said(D, 'Aluminium 6061'), 'Aluminium 6061'); assert.equal(said(D, ''), '');
  D.title = { material: 'Steel' }; assert.equal(said(D, 'Aluminium 6061'), 'Steel');
  assert.equal(said(DW.normDrawing({ of: 't', views: [{ dir: 'front' }] }), 'Aluminium 6061'), '');
});

test('views added, turned over or taken away are laid out too, clear of each other', () => {
  const S = sheetOf([60, 40, 20], { set: { bom: true }, rows: rows(3) });
  for (const d of ['left', 'back', 'bottom']) S.D.views.push({ id: d, dir: d });
  const L = DW.layoutOf(S.D, boxData(S.D, [60, 40, 20])), box = v => [v.at[0] - v.w * v.s / 2, v.at[1] - v.h * v.s / 2, v.at[0] + v.w * v.s / 2, v.at[1] + v.h * v.s / 2];
  L.views.forEach((a, i) => L.views.slice(i + 1).forEach(b => assert.ok(!meet(box(a), box(b)), a.dir + ' on ' + b.dir)));
  // no front view: the right view leads, the back in line with it
  S.D.views = S.D.views.filter(v => ['right', 'back', 'iso'].includes(v.dir));
  const L2 = DW.layoutOf(S.D, boxData(S.D, [60, 40, 20])); near(L2.views.find(v => v.dir === 'right').at[1], L2.views.find(v => v.dir === 'back').at[1], 1e-9);
  S.D.views = S.D.views.filter(v => v.dir === 'iso'); assert.ok(DW.layoutOf(S.D, boxData(S.D, [60, 40, 20])).views[0].at.every(Number.isFinite));
  S.D.views = []; assert.ok(DW.layoutOf(S.D, { views: {} }).s > 0);
});
