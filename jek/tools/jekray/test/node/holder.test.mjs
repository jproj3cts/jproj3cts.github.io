/* A mounted optic: an optical part grouped with the imported bodies that hold it is one part. Its holder stands where
   the optic puts it (moved, turned, swept); a body moved on its own keeps its new seat; a group that is not one optic
   and its bodies is left as a plain group. Run as engines.test.mjs runs the engines. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../src/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const STATE = await import('../../src/state/project.js');
const { loadProject, serialize, holderOf, heldWhole } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');

const byName = n => STATE.project.elements.find(e => e.name === n);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' ' + a + ' vs ' + b);
const run = elements => { loadProject({ format: 'jekray', version: 1, elements }); TRACE.setLastTraceKey(null); TRACE.traceScene(); };
// a block 10 mm a side, as an imported body carries its shape
const cube = (() => { const v = [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [0, 0, 10], [10, 0, 10], [10, 10, 10], [0, 10, 10]], T = [];
  for (const [a, b, c, d] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) T.push(...v[a], ...v[b], ...v[c], ...v[a], ...v[c], ...v[d]);
  return T; })();
const body = (name, x, y, angle, g) => ({ type: 'stl', name, x, y, angle, tris: cube, ...(g ? { group: g } : {}) });
const bench = () => [{ type: 'source', id: 'S', name: 'Laser', x: -100, y: 0, angle: 0, wavelength: 633, rays: 1 },
  { type: 'mirror', id: 'M', name: 'M1', x: 0, y: 0, angle: 135, length: 25, group: 'g' }, body('mount', 6, -6, 135, 'g'), body('post', 20, 0, 0, 'g')];

test('an optic grouped with bodies is a mounted optic; other groups are not', () => {
  run(bench());
  const H = holderOf(byName('mount'));
  assert.ok(H && H.optic === byName('M1') && H.bodies.length === 2, 'asked of a body');
  assert.equal(holderOf(byName('M1')).optic, byName('M1'), 'asked of the optic');
  assert.equal(holderOf(byName('Laser')), null, 'a part in no group');
  assert.ok(heldWhole([byName('post'), byName('M1'), byName('mount')]), 'the three picked, in any order');
  assert.equal(heldWhole([byName('M1'), byName('mount')]), null, 'not all of it');
  // two optics and a body: a plain group
  run([{ type: 'mirror', name: 'A', x: 0, y: 0, angle: 0, length: 10, group: 'g' }, { type: 'lens', name: 'B', x: 30, y: 0, angle: 0, f: 50, length: 20, group: 'g' }, body('m', 5, 5, 0, 'g')]);
  assert.equal(holderOf(byName('m')), null);
  // bodies alone: a plain group
  run([body('a', 0, 0, 0, 'g'), body('b', 20, 0, 0, 'g')]);
  assert.equal(holderOf(byName('a')), null);
});

test('the holder moves and turns with its optic, each body keeping its place in the optic’s frame', () => {
  run(bench());
  near(byName('mount').x, 6, 1e-9, 'as placed'); near(byName('mount').y, -6, 1e-9);
  const M = byName('M1');
  M.x = 20; M.y = 5; TRACE.traceScene();
  near(byName('mount').x, 26, 1e-9, 'moved with it'); near(byName('mount').y, -1, 1e-9); near(byName('mount').angle, 135, 1e-9);
  near(byName('post').x, 40, 1e-9); near(byName('post').y, 5, 1e-9);
  M.angle = 45; TRACE.traceScene();                      // turned a quarter turn clockwise about itself
  near(byName('mount').x, 20 - 6, 1e-9, 'turned about the optic'); near(byName('mount').y, 5 - 6, 1e-9); near(byName('mount').angle, 45, 1e-9);
  near(byName('post').x, 20, 1e-9); near(byName('post').y, 5 - 20, 1e-9); near(byName('post').angle, -90, 1e-9);
  TRACE.traceScene();
  near(byName('post').y, -15, 1e-9, 'and stays there, traced again');
});

test('moved together (a drag) they stay as they were to each other; a body moved alone keeps its new seat', () => {
  run(bench());
  for (const n of ['M1', 'mount', 'post']) { byName(n).x += 7; byName(n).y -= 3; }
  TRACE.traceScene();
  near(byName('mount').x, 13, 1e-9); near(byName('mount').y, -9, 1e-9); near(byName('post').x, 27, 1e-9);
  byName('mount').x = 15; TRACE.traceScene();            // seated 2 mm further along
  near(byName('mount').x, 15, 1e-9, 'left where it was put');
  byName('M1').x += 10; TRACE.traceScene();
  near(byName('mount').x, 25, 1e-9, 'and carried from there');
});

test('a file keeps where they stand, and opened again the holder still follows', () => {
  run(bench());
  byName('M1').angle = 45; TRACE.traceScene();
  const f = JSON.parse(JSON.stringify(serialize()));
  assert.ok(!JSON.stringify(f).includes('"held"'), 'nothing of the following is in the file');
  loadProject(f); TRACE.setLastTraceKey(null); TRACE.traceScene();
  near(byName('mount').x, -6, 1e-9, 'not moved a second time'); near(byName('mount').y, -6, 1e-9);
  byName('M1').x = 10; TRACE.traceScene();
  near(byName('mount').x, 4, 1e-9);
  // out of its holder: the body stays behind
  for (const e of STATE.project.elements) delete e.group;
  byName('M1').x = 50; TRACE.traceScene();
  near(byName('mount').x, 4, 1e-9, 'ungrouped, it is left');
});
