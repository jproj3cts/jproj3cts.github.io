/* A share link carries the bench as it is (US-98): all serialize() gives, less only what opening it puts back by itself.
   What serialize() may come to say later goes too, without anything being added to a list for links. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { engine } from '../../headless.mjs';

const E = await engine(), EL = E.EL, ST = E.ST;
const { slimBench, linkKey, LINK_LEAVES } = await import('../../src/state/slim.js');
const DEMOS = new URL('../../../demos/', import.meta.url);
// what a bench is, whatever the order of its keys (a suppressed part's flag moves), and when it was saved aside
const sorted = x => Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sorted(x[k])])) : x;
const r8 = v => +v.toPrecision(8);
const benchNow = () => { const d = JSON.parse(JSON.stringify(EL.serialize())); for (const k of LINK_LEAVES) delete d[k]; for (const v of [d.view, ...d.benches.map(b => b.view)]) { v.cx = r8(v.cx); v.cy = r8(v.cy); v.scale = +v.scale.toPrecision(6); } return sorted(d); };
const there = data => { EL.loadProject(JSON.parse(JSON.stringify(data))); const a = benchNow(), link = JSON.parse(JSON.stringify(slimBench(EL.serialize()))); EL.loadProject(link); return { a, b: benchNow(), link }; };

const SOURCE = { type: 'source', id: 's', name: 'Laser', x: -60, y: 0, angle: 0, gauss: true, w0: 5 };
const EVERY = { format: 'jekray', version: 1, name: 'All of it', notes: 'mine', view: { cx: 3, cy: 4, scale: 7 }, snap: 25, hardware: 'imperial', maxBounces: 12, minPower: 5, floorSet: true, ghosts: true,
  light: { rays: false, envelope: false, field: true, scale: 'log', byPower: false, field3d: 'colour', trail: true, rayWidth: 2, glow: true }, accuracy: 'custom', accCustom: { rays: 2, grid: 512, floor: 0.01, map: 2 },
  labelMm: 3, labelFixed: true, labelPx: 20, style: { bg: '#102030', holes: false }, measures: [{ type: 'ruler', bench: 'b1', pts: [{ x: 0, y: 0 }, { x: 10, y: 5 }] }],
  elements: [SOURCE, { type: 'mirror', id: 'm', name: 'M', x: 25, y: 0, angle: 135, length: 25.4, suppressed: true }, { type: 'screen', id: 'c', name: 'Screen', x: 25, y: 26, angle: 0, length: 12 },
    { type: 'fcomp', kind: 'laser', id: 'l', name: 'L', x: 0, y: 60 }, { type: 'fcomp', kind: 'pd', id: 'p', name: 'P', x: 60, y: 60 }],
  fibres: [{ id: 'f', a: ['l', 0], b: ['p', 0], len: 3, ftype: 'pm', key: 10, beat: 3, conn: 'apc', gamma: 2, disp: 5, bendR: 20, turns: 3, lineColour: '#ff8800', route: 'square' }],
  boxes: [{ id: 'bx', name: 'Box', members: ['m', 'c'], collapsed: true, angle: 0, floor: 0 }] };

test('a bench with every setting changed opens from a link as it was', () => {
  const { a, b } = there(EVERY);
  assert.equal(a.light.field, true); assert.equal(a.boxes.length, 1); assert.equal(a.fibres[0].ftype, 'pm'); assert.equal(a.labelPx, 20);      // (they were taken)
  assert.deepEqual(b, a);
});
test('each light model comes through, and a bench at its defaults says none of them', () => {
  for (const light of [{ rays: true, envelope: false, field: false }, { envelope: true }, { envelope: false, field: true }]) { const { a, b } = there({ ...EVERY, light }); assert.deepEqual(b.light, a.light); }
  const { link } = there({ format: 'jekray', version: 1, name: 'Plain', elements: [SOURCE] });
  assert.deepEqual(Object.keys(link).sort(), ['elements', 'format', 'name', 'version', 'view']);
  assert.deepEqual(Object.keys(link.elements[0]).sort(), ['gauss', 'id', 'name', 'type', 'w0', 'x', 'y'].filter(k => k in link.elements[0]));
});
test('metric hardware chosen for a stock holder of inch lengths stays metric', () => {
  const { b } = there({ ...EVERY, hardware: 'metric', elements: [SOURCE, { type: 'stl', id: 'c', name: 'Post', x: 0, y: 0, stock: { kind: 'post', piece: 'post', len: 38.1 } }] });
  assert.ok(ST.project.elements.some(e => e.stock && e.stock.len === 38.1), 'the holder is there');
  assert.equal(b.hardware, 'metric');
});
test('what is not known here goes into the link as it stands: a field added to serialize(), a part or a fibre', () => {
  EL.loadProject(JSON.parse(JSON.stringify(EVERY)));
  const d = EL.serialize();
  d.later = { a: 1 }; d.elements[0].later = 7; d.fibres[0].later = 'x';
  const s = slimBench(d);
  assert.deepEqual(s.later, { a: 1 }); assert.equal(s.elements[0].later, 7); assert.equal(s.fibres[0].later, 'x');
  assert.deepEqual(LINK_LEAVES, ['saved', 'uid']);
  for (const k of Object.keys(EVERY)) assert.ok(k in s, k + ' is in the link');
});
test('every example comes back from a link as it was', () => {
  for (const f of fs.readdirSync(DEMOS).filter(f => f.endsWith('.jekray'))) {
    const { a, b } = there(JSON.parse(fs.readFileSync(new URL(f, DEMOS), 'utf8')));
    assert.deepEqual(b, a, f);
  }
});
test('a link made already is given again while only the view or the selection differs, not once the bench does (US-100)', () => {
  EL.loadProject(JSON.parse(JSON.stringify(EVERY)));
  const at = (ui, change) => { const d = JSON.parse(JSON.stringify(slimBench(EL.serialize()))); if (change) change(d); return linkKey({ ...d, ...(ui ? { ui } : {}) }); }, k = at();
  assert.equal(at({ sel: 'm', views: { m: { fold: true } }, scroll: { main: 40 } }), k, 'another part selected');
  assert.equal(at(null, d => { d.view.scale = 40; d.view.cx = 1; }), k, 'zoomed and moved');
  assert.equal(at({ v3d: { cam: { p: [1, 2, 3], t: [0, 0, 0] } } }), at({ v3d: { cam: { p: [9, 2, 3], t: [0, 0, 0] } } }), 'the 3D view turned');
  assert.notEqual(at({ v3d: { cam: null } }), k, 'in 3D');
  assert.notEqual(at({ pins: ['m'] }), k, 'a panel pinned');
  assert.notEqual(at(null, d => { d.elements[0].x += 1; }), k, 'a part moved');
  assert.notEqual(at(null, d => { d.light.scale = 'lin'; }), k, 'the light');
  assert.notEqual(at(null, d => { d.name = 'Other'; }), k, 'its name');
});

test('a mounted optic goes into a link without its holder\u2019s shapes, and opens as it was: tilted, a piece moved aside, one recoloured, its post\u2019s lengths chosen', async () => {
  const H = await import('../../src/core/holders.js');
  EL.loadProject({ format: 'jekray', version: 1, name: 'Held', elements: [SOURCE, { type: 'mirror', id: 'm', name: 'M', x: 25, y: 0, angle: 135, length: 25.4, group: 'g' }] });
  const m = ST.project.elements.find(e => e.id === 'm');
  for (const b of H.holderBodies(m, 75, 'kin', { post: 50, hold: 50 })) ST.project.elements.push(EL.normElement({ ...b, id: 'h-' + b.stock.piece, group: 'g', bench: m.bench }));
  EL.applyHolders(); m.held.tilt = 1.5; m.tip = 1; EL.applyHolders();
  const of = p => ST.project.elements.find(e => e.stock && e.stock.piece === p);
  of('mount').colour = '#aa3300'; of('post').x += 3; EL.applyHolders();
  const file = JSON.parse(JSON.stringify(EL.serialize())), { a, b, link } = there(file), held = link.elements.filter(e => e.stock);
  assert.ok(held.length >= 4 && held.every(e => !e.mesh), 'no shapes in the link'); assert.ok(JSON.stringify(link).length < 6000, 'its size ' + JSON.stringify(link).length);
  assert.equal(of('mount').colour, '#aa3300');
  // (made again, a place may differ in its last digit, 1e-9 mm)
  const near = x => JSON.parse(JSON.stringify(x, (k, v) => typeof v === 'number' ? +v.toFixed(6) + 0 : v));
  assert.deepEqual(near(b), near(a));
});
test('the examples\u2019 links are a few thousand characters, mounts and all', async () => {
  const zlib = await import('node:zlib');
  for (const f of fs.readdirSync(DEMOS).filter(f => f.endsWith('.jekray'))) {
    const { link } = there(JSON.parse(fs.readFileSync(new URL(f, DEMOS), 'utf8'))), n = Math.ceil(zlib.deflateRawSync(JSON.stringify(link)).length * 4 / 3);
    assert.ok(n < 8000, f + ': ' + n);
  }
});
