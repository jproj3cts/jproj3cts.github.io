/* A trace made in a worker and taken by the page (engines/trace.js surfsNoted, surfsBack) is, to everything that reads it,
   the trace the page would make. What a copy drops (what is kept out of sight on a beam or its event, functions) is what
   its readers ask of it: a beam's surfaces, which tell a lens's two faces apart. Without them a plain lens read as a
   cavity (US-147). For every example bench, and a bench for each kind of surface made for one beam. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openBench, engine } from '../../headless.mjs';
await engine();
const TR = await import('../../src/engines/trace.js');
const CAV = await import('../../src/engines/cavity.js');
const BT = await import('../../src/engines/beam-tree.js');
const ST = await import('../../src/state/project.js');
const EL = await import('../../src/state/elements.js');
const { meshEncode } = await import('../../src/core/stl.js');

const sent = () => { const T = TR.surfsNoted(TR.lastTrace); return T && structuredClone({ rest: TR.traceKeyRestNow(), T, ms: 1, V: [...EL.VSRC.values()] }); };
/* two values the same, as far as light can tell: numbers, plain data, functions by what they give at a few places */
const PLACES = [[0, 0], [0.3, 0], [-0.7, 0.4], [2.1, -1.3], [6, 5], [40, -20]];
function same(a, b, at, depth = 0) {
  if (Object.is(a, b)) return;
  assert.equal(typeof b, typeof a, at);
  if (typeof a === 'number') { assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a)), at + ': ' + a + ' and ' + b); return; }
  if (typeof a === 'function') { for (const [u, v] of PLACES) { let x, y; try { x = a(u, v, 633e-6); } catch { continue; } y = b(u, v, 633e-6); same(x, y, at + '(' + u + ', ' + v + ')', depth + 1); } return; }
  if (a === null || b === null || typeof a !== 'object') { assert.equal(b, a, at); return; }
  if (depth > 3) return;
  const keys = o => { const k = []; for (const q in o) k.push(q); return k.sort(); };
  assert.deepEqual(keys(b), keys(a), at);
  for (const k of keys(a)) if (k !== 'peers' && k !== 'layers') same(a[k], b[k], at + '.' + k, depth + 1);
}
function sameSurf(a, b, at) {
  assert.equal(b === undefined, a === undefined, at + ' is there'); if (!a) { assert.equal(b, a, at); return; }
  if (ST.project.elements.includes(a.el)) assert.equal(b.el, a.el, at + ': of the page’s own part');
  same(a, b, at);
}
/* whatever a trace keeps out of sight of a copy, the trace taken has too: found by looking, so that a field added so later
   is caught here. (A ray's list of points keeps its heights as it is drawn; the ray has its own list of them, zs.) */
function hidden(o, p = 'trace', out = new Set(), seen = new Set()) {
  if (!o || typeof o !== 'object' || seen.has(o) || ArrayBuffer.isView(o) || o instanceof Set || ST.project.elements.includes(o)) return out;
  seen.add(o);
  if (o instanceof Map) { for (const v of o.values()) hidden(v, p + '.*', out, seen); return out; }
  for (const k of Object.getOwnPropertyNames(o)) {
    if (Array.isArray(o) && k === 'length') continue;
    const d = Object.getOwnPropertyDescriptor(o, k), q = p + (Array.isArray(o) ? '' : '.' + k);
    if (/^trace\.rays\.pts$/.test(p)) continue;
    if (!d.enumerable || typeof d.value === 'function') out.add(q);
    else hidden(d.value, q, out, seen);
  }
  return out;
}
const HOW = new Set(), loops = () => { CAV.setCavCache(null); return CAV.findCavities().map(c => [c.id, c.rho, c.Lopt, c.p]); };
function crosses(name) {
  TR.setLastTraceKey(null); TR.traceScene();
  const was = TR.lastTrace, cav = loops(), out = [...hidden(was)].sort();
  if (!TR.traceAdoptable() || !TR.traceKeepable(was)) return false;
  const m = sent();
  assert.ok(m, name + ': every surface of it can be told');
  for (const q of m.T.made.list) if (q.length > 2) HOW.add(q[1]);
  assert.ok(TR.adoptTraceFrom(m.rest, m.T, m.ms, m.V), name + ': taken');
  assert.equal(TR.lastTrace, m.T);
  m.T.beams.forEach((b, i) => {
    const a = was.beams[i], at = name + ', beam ' + i;
    if (a.ev) sameSurf(a.ev.surf, b.ev.surf, at + ' starts at');
    sameSurf(a.endSurf, b.endSurf, at + ' ends at');
    assert.equal(BT.popRoundEv(b.ev, b.nm), BT.popRoundEv(a.ev, a.nm), at + ' round');
    same(CAV.cavEventABCD(a.ev, a.nm * 1e-6), CAV.cavEventABCD(b.ev, b.nm * 1e-6), at + ' through its part');
  });
  assert.deepEqual(loops(), cav, name + ': its cavities');
  assert.deepEqual([...hidden(m.T)].sort(), out, name + ': all it keeps out of sight');
  return true;
}
const DIR = new URL('../../../demos/', import.meta.url), TAKEN = [];
for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.jekray')).sort()) {
  test('a worker’s trace is the page’s own to all that read it: ' + f, async () => {
    await openBench(JSON.parse(fs.readFileSync(new URL(f, DIR), 'utf8')));
    if (crosses(f)) TAKEN.push(f);
  });
}
test('most example benches’ traces cross', () => assert.ok(TAKEN.length > 40, TAKEN.length + ' did'));

const src = o => Object.assign({ type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 633, power: 1, w0: 1, z0: 0, rays: 0, gauss: true }, o);
const lens = o => Object.assign({ type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] }, o);
const screen = { type: 'screen', id: 'T', name: 'T', x: 80, y: 0, angle: 180, length: 30 };
const open = (els, o) => openBench(Object.assign({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, elements: els }, o));
function box(a, b, c) {
  const P = [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]], T = [], tri = (p, q, r) => T.push(...p, ...q, ...r);
  const lo = P.map(([x, y]) => [x, y, -c / 2]), hi = P.map(([x, y]) => [x, y, c / 2]);
  for (let i = 1; i < 3; i++) { tri(lo[0], lo[i + 1], lo[i]); tri(hi[0], hi[i], hi[i + 1]); }
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tri(lo[i], lo[j], hi[j]); tri(lo[i], hi[j], hi[i]); }
  return meshEncode(T, 'block');
}
test('one plain lens is no cavity, traced here or in a worker', async () => {
  for (const x of [0, 1, 2]) {
    await open([src(), lens({ x }), screen]);
    assert.ok(crosses('one lens'));
    assert.equal(CAV.findCavities().length, 0);
  }
});
test('each kind of surface made for one beam is made again: cuts, rings, glass in glass, imported bodies, graded glass, tips', async () => {
  // a beam over a lens's rim
  await open([src({ y: 12.6 }), lens({}), screen]); assert.ok(crosses('a rim'));
  // tipped and rolled, and met off its axis
  await open([src({ y: 2 }), lens({ tip: 8, roll: 20 }), screen]); assert.ok(crosses('tipped'));
  // a lens and a lamp's body met on their edges
  await open([src({ w0: 3 }), lens({ angle: 90 }), { type: 'source', id: 'K', name: 'K', x: 40, y: 0, angle: 0, wavelength: 550, gauss: false, lamp: true, lampD: 2, lampShape: 'sphere', rays: 1, raysSet: true }, screen]); assert.ok(crosses('on edge'));
  // half on a cube, half past it
  await open([src({ y: 6, w0: 1.5 }), { type: 'cube', id: 'C', name: 'C', x: 0, y: 0, angle: 90, size: 12.7 }, screen]); assert.ok(crosses('beside a cube'));
  // a rotator, its housing taking what its aperture does not
  await open([src({ w0: 2 }), { type: 'faraday', id: 'F', name: 'F', x: 0, y: 0, angle: 0, length: 5, rotation: 45 }, screen]); assert.ok(crosses('a housing'));
  // an imported body: opaque over part of the beam, and clear
  await open([src(), { type: 'stl', id: 'B', name: 'B', x: 0, y: 10.4, angle: 0, mesh: box(2, 20, 20) }, screen]); assert.ok(crosses('a shadow'));
  await open([src(), { type: 'stl', id: 'B', name: 'B', x: 0, y: 0, angle: 20, mesh: box(10, 20, 20), material: { glass: 'N-BK7' } }, screen]); assert.ok(crosses('a clear body'));
  // a ball half in a thick window: its glass against the window's on one side, against air on the other
  await open([src({ y: 1 }), lens({ x: 5, diameter: 10, surfaces: [{ R: 6 }, { R: -6 }], gaps: [9] }), { type: 'prism', id: 'W', name: 'W', x: 25, y: 0, angle: 0, shape: 'window', size: 40, thickness: 40, material: { glass: 'Water' } }, screen]);
  assert.ok(crosses('glass in water'));
  // a solid telescope's faces of rings, a hole in one, the beam over all of them and past the rim
  const MIRROR = { mode: 'mirror', metal: 'Al' };
  await open([src({ w0: 20 }), lens({ diameter: 50, surfaces: [{ R: null, hole: 16.5 }, { R: -600, semi: 16.5, coat: MIRROR }, { R: -200, hole: 6.5, coat: MIRROR }, { R: null, semi: 6.5 }], gaps: [0, 30, 0], materials: [{ glass: 'N-BK7' }, { glass: 'N-BK7' }, { glass: 'N-BK7' }] }), screen]);
  assert.ok(crosses('rings'));
  // an annular mirror: nothing in its hole
  await open([src({ w0: 5 }), lens({ surfaces: [{ R: null, hole: 4, coat: MIRROR }, { R: null }], gaps: [3] }), screen]);
  assert.ok(crosses('a hole'));
  // a graded rod
  await open([src({ w0: 0.2 }), lens({ graded: true, diameter: 1.8, surfaces: [{ R: null }, { R: null }], gaps: [5], materials: [{ glass: 'custom', n: 1.608, grad: [-0.08] }] }), screen]);
  assert.ok(crosses('graded glass'));
  assert.deepEqual([...HOW].sort(), ['aside', 'edge', 'facet', 'mesh', 'mix', 'past', 'plate', 'rim', 'ring', 'shadow', 'zone'], 'every kind met');
});
