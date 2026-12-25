/* For tidy.test.mjs: the views of a box worked out by hand, drawings as they were saved before a new one was laid out tidily,
   and what is drawn of one. fixtures/drawing-before-tidy.json is drawnOps of each by core/drawing.js as it was then (24 Dec 2026). */
export function boxDataBy(frameOf, framePoint, D, [a, b, c]) {
  return { views: Object.fromEntries(D.views.filter(v => v.dir !== 'detail').map(v => {
    const F = frameOf(D, v), q = [];
    for (const x of [0, a]) for (const y of [0, b]) for (const z of [0, c]) q.push(framePoint(F, [x, y, z]));
    const X = q.map(p => p[0]), Y = q.map(p => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), ring = [x0, y0, x1, y0, x1, y1, x0, y1, x0, y0];
    return [v.id, { id: v.id, vis: [ring], hid: [[x0, (y0 + y1) / 2, x1, (y0 + y1) / 2]], cut: v.dir === 'section' ? [ring] : [], circles: v.dir === 'top' ? [{ c: [20, 20], r: 5 }] : [], threads: [] }];
  })) };
}
import { frameOf, framePoint } from '../../src/core/drawing.js';
export const boxData = (D, size) => boxDataBy(frameOf, framePoint, D, size);

const R = { ref: { kind: 'edge', part: 'p', faces: ['a', 'b'], pt: [0, 0, 0] } }, four = put => ['front', 'top', 'right', 'iso'].map((dir, i) => Object.assign({ id: 'v' + i, dir }, put && put[i] ? { at: put[i] } : {}));
const OLD = {
  // as New Drawing and Overall sizes left it, with a diameter that has words after it
  fit: { id: 'd', kind: 'drawing', name: 'Drawing 1', of: 't', title: { title: 'Plate', by: 'JK' }, at: 0, sheets: [{ id: 's', name: 'Sheet 1', sheet: 'A4', scale: 0, hidden: false, marks: true, bom: false, views: four(), notes: [{ id: 'n', text: 'Deburr\nall edges', at: [30, 30], view: 'v1', a: R }], balloons: [],
    dims: [['v0', 'x'], ['v0', 'y'], ['v1', 'y'], ['v2', 'x']].map(([view, axis], i) => ({ id: 'q' + i, view, t: 'ext', axis, off: axis === 'x' ? 10 : -10 })).concat({ id: 'q9', view: 'v1', t: 'dia', off: 8, ang: 170, a: R, suf: 'THRU', tol: { k: 'sym', p: 0.1, m: 0.1 } }) }] },
  // the parts list, a section, a detail and a balloon
  list: { id: 'd', kind: 'drawing', name: 'Drawing 1', of: 't', title: {}, at: 0, sheets: [{ id: 's', name: 'Sheet 1', sheet: 'A4', scale: 1, hidden: true, marks: true, bom: true, notes: [], balloons: [{ id: 'b', view: 'v0', a: R, off: [12, -12] }],
    views: four().concat({ id: 'vs', dir: 'section', of: 'v1', axis: 'v', pos: 20, label: 'A' }, { id: 'vh', dir: 'section', of: 'v0', axis: 'h', pos: 5, label: 'C', flip: true }, { id: 'vd', dir: 'detail', of: 'v1', c: [20, 20], r: 8, k: 2, label: 'B' }), dims: [{ id: 'q0', view: 'vs', t: 'ext', axis: 'y', off: -10, tol: { k: 'dev', p: 0.2, m: 0.1 } }] }] },
  // views put by hand, out of line, in the form from before a drawing had sheets
  hand: { id: 'd', kind: 'drawing', name: 'Drawing 1', of: 't', title: { material: 'Steel' }, sheet: 'A3', scale: 0, views: four([[100, 200], [110, 90], [220, 180], null]).concat({ id: 'vs', dir: 'section', of: 'v1', axis: 'v', pos: 20, label: 'A', at: [250, 100] }), dims: [], notes: [], balloons: [] },
};
export const oldDrawing = name => JSON.parse(JSON.stringify(OLD[name]));
/* all that is drawn of a drawing: each call of the pen, its numbers to a millionth */
export function drawnOps(core, D) {
  const ops = [], r = v => (typeof v === 'number' ? +v.toFixed(6) + 0 : Array.isArray(v) ? v.map(r) : v === undefined ? null : v), pen = Object.fromEntries(['line', 'poly', 'fill', 'text'].map(k => [k, (...a) => ops.push([k, ...a.map(r)])]));
  const data = boxDataBy(core.frameOf, core.framePoint, D, [60, 40, 45]), hole = { a: { c: [20, 20, 45], r: 5, n: [0, 0, 1] } }, bom = [1, 2, 3].map(i => ({ item: i, name: 'Part ' + i, qty: i, material: 'Steel' }));
  data.bomRows = D.bom ? bom : null;
  core.drawSheet(pen, D, data, { located: { q9: hole, n: hole, b: hole }, date: '1 Jan 2027', source: 'Plate', bom, material: 'Brass', balloonNo: { b: 2 }, sheetNo: [1, 1] });
  return ops;
}
