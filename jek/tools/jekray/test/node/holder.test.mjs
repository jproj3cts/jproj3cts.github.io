/* A mounted optic: an optical part grouped with the imported bodies that hold it is one part. Its holder stands where
   the optic puts it (moved, turned, swept); a body moved on its own keeps its new seat; a group that is not one optic
   and its bodies is left as a plain group. Run as engines.test.mjs runs the engines. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const STATE = await import('../../src/state/project.js');
const ELS = await import('../../src/state/elements.js'), { loadProject, serialize, holderOf, heldWhole } = ELS;
const TRACE = await import('../../src/engines/trace.js');

const byName = n => STATE.project.elements.find(e => e.name === n);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' ' + a + ' vs ' + b);
// (the tests' figures are for inch posts and holders unless a test says: run(elements, 'metric'))
const run = (elements, hardware = 'imperial') => { loadProject({ format: 'jekray', version: 1, hardware, elements }); TRACE.setLastTraceKey(null); TRACE.traceScene(); };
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

/* ---------- a stock holder (core/holders.js): hardware made to the optic, as bodies ---------- */
const HOLD = await import('../../src/core/holders.js'), { holderBodies, holderKind, holderPieces } = HOLD;
const { normElement } = await import('../../src/state/elements.js');
const { meshRay } = await import('../../src/core/stl.js');
const stand = name => { const o = byName(name), made = holderBodies(o, TRACE.zOf(o), undefined, { imperial: STATE.project.hardware === 'imperial' }); o.group = 'h' + name; for (const m of made) STATE.project.elements.push(normElement(Object.assign(m, { bench: o.bench, group: o.group }))); TRACE.traceScene(); return made; };

test('a stock holder is offered for round optics and blocks of glass, and is a ring or platform, a post and its holder', () => {
  run([{ type: 'lens', name: 'L1', x: 0, y: 0, angle: 0, f: 100, length: 25.4 }, { type: 'cube', name: 'C1', x: 80, y: 0, angle: 0 }, { type: 'source', name: 'S', x: -100, y: 0, angle: 0 }, { type: 'lens', name: 'Cy', x: 40, y: 0, angle: 0, cyl: 'plane' }]);
  assert.equal(holderKind(byName('L1')), 'ring'); assert.equal(holderKind(byName('C1')), 'platform');
  assert.equal(holderKind(byName('S')), 'vee', 'a laser is a tube, held in a V-clamp'); assert.equal(holderKind(byName('Cy')), 'ring', 'a cylinder lens goes in a rotation mount');
  assert.deepEqual(holderPieces(byName('L1'), 75).map(p => p.piece), ['mount', 'post', 'base', 'screw']);
  assert.deepEqual(holderPieces(byName('C1'), 75).map(p => p.piece), ['mount', 'stud', 'post', 'base', 'screw']);
  // the base sits on the breadboard (0), and nothing of the holder is below it
  for (const n of ['L1', 'C1']) { let lo = Infinity; for (const p of holderPieces(byName(n), 75)) for (let i = 2; i < p.T.length; i += 3) lo = Math.min(lo, p.T[i]); near(lo, -75, 1e-4, n + ' reaches the breadboard'); }
  // a mirror's mount has its two adjusters as a piece of their own, black as the plates are (Thorlabs' KM100)
  run([{ type: 'mirror', name: 'M1', x: 0, y: 0, angle: 0, length: 25.4 }]);
  const MP = holderPieces(byName('M1'), 75);
  assert.deepEqual(MP.map(p => p.piece), ['front', 'mount', 'knobs', 'knob2', 'post', 'base', 'screw']); assert.deepEqual([2, 3, 6].map(i => MP[i].colour), Array(3).fill(MP[1].colour)); assert.notEqual(MP[4].colour, MP[1].colour);
  run([{ type: 'lens', name: 'L1', x: 0, y: 0, angle: 0, f: 100, diameter: 25.4 }]);
  // too low to stand on a post: the mount alone
  assert.deepEqual(holderPieces(byName('L1'), 28).map(p => p.piece), ['mount']);
});

test('the ring leaves the optic’s aperture clear and stops light that meets the ring itself', () => {
  run([{ type: 'lens', name: 'L1', x: 0, y: 0, angle: 0, f: 100, length: 25.4 }]);
  stand('L1');
  const ring = byName('L1 mount'), H = holderOf(byName('L1'));
  assert.ok(H && H.bodies.length === 4 && H.bodies.every(b => b.stock && b.stock.kind === 'ring'), 'a mounted optic, its bodies marked as stock');
  const along = (y, z) => meshRay(ring, [-50, y, 75 + z], [1, 0, 0], 1e-6);
  assert.equal(along(0, 0), null, 'on the axis: through the bore');
  assert.equal(along(12, 0), null, 'at the edge of the glass: through'); assert.equal(along(0, -12.5), null);
  assert.ok(along(14.5, 0) > 0, 'on the ring: stopped'); assert.ok(along(0, 15) > 0);
  assert.equal(along(25, 0), null, 'outside the ring: past it');
  // the post stands under the ring, down to the breadboard
  assert.ok(meshRay(byName('L1 post'), [-50, 0, 45], [1, 0, 0], 1e-6) > 0 || meshRay(byName('L1 post holder'), [-50, 0, 45], [1, 0, 0], 1e-6) > 0, 'a ray at 45 mm meets the post');
  assert.ok(meshRay(byName('L1 post holder'), [-50, 0, 3], [1, 0, 0], 1e-6) > 0, 'and one along the breadboard its base');
});

test('a stock holder is made again when its optic changes size or height, and follows it as any holder', () => {
  run([{ type: 'lens', name: 'L1', x: 0, y: 0, angle: 0, f: 100, length: 25.4 }]);
  stand('L1');
  const L = byName('L1'), ring = byName('L1 mount'), post = byName('L1 post'), k0 = ring.stock.key, w0 = ring.mesh.size[1], h0 = post.mesh.size[2];
  L.diameter = 50.8; TRACE.traceScene();
  near(TRACE.zOf(L), 75, 1e-9, 'the lens where it was: a post and holder chosen again to reach it under the larger mount');
  assert.ok(ring.mesh.size[1] > w0 + 20, 'a wider ring for a wider lens: ' + ring.mesh.size[1]); assert.notEqual(ring.stock.key, k0);
  assert.equal(meshRay(ring, [-50, 24, 75], [1, 0, 0], 1e-6), null, 'its bore the new glass');
  // lifted: the post slides in its holder as far as it reaches, and no piece is made again
  assert.equal(ring.stock.reach, undefined, 'so low under a mount this size, its post and holder are cut to fit');
  L.z = 110; TRACE.traceScene();
  const reach = ring.stock.reach, kz = ring.stock.key, pm = post.mesh.data;
  assert.ok(reach && reach[0] <= TRACE.zOf(L) && reach[1] > TRACE.zOf(L), 'it stands within its post’s reach: ' + reach);
  L.z = reach[1] - 3; TRACE.traceScene();
  assert.equal(ring.stock.key, kz, 'not made again'); assert.equal(post.mesh.data, pm); near(TRACE.zOf(ring), reach[1] - 3 + 2 * (15.24 - 22.1) / 2, 1e-4, 'the mount about the optic’s height: its foot 44.2 below, its top 30.48 above, for a 50.8 mm lens');
  L.held.keep = true;           // (these lengths kept: it stops at the end of their reach)
  L.z = 400; TRACE.traceScene();
  near(TRACE.zOf(L), reach[1], 1e-6, 'no higher than the post reaches');
  // a longer post, chosen: it goes higher
  const L0 = post.stock.len, L1 = HOLD.postLens(true)[HOLD.postLens(true).indexOf(L0) + 1];
  post.stock.len = L1; post.stock.pick = true; TRACE.traceScene();
  near(post.mesh.size[2], L1, 1e-3, 'a longer post'); near(ring.stock.reach[1], reach[1] + L1 - L0, 1e-4, 'reaching that much higher');
  const r2 = ring.stock.reach; assert.ok(TRACE.zOf(L) >= r2[0] - 1e-6 && TRACE.zOf(L) <= r2[1] + 1e-6, 'the lens within the new reach');
  L.z = r2[0] - 5; TRACE.traceScene(); near(TRACE.zOf(L), r2[0], 1e-6, 'and no lower than the longer post stands on the holder’s floor');
  L.z = r2[1] - 1; TRACE.traceScene(); near(TRACE.zOf(L), r2[1] - 1, 1e-9);
  L.x = 30; L.angle = 90; TRACE.traceScene();
  near(ring.x, 30, 1e-6); near(ring.angle, 90, 1e-9); near(post.x, 30, 1e-6);
  const k = ring.stock.key, data = ring.mesh.data;
  TRACE.traceScene();
  assert.equal(ring.stock.key, k, 'moved and turned only: not made again'); assert.equal(ring.mesh.data, data);
  // saved and opened: the same holder, its pieces still stock
  const again = JSON.parse(JSON.stringify(serialize()));
  loadProject(again); TRACE.traceScene();
  assert.equal(byName('L1 mount').stock.key, k); assert.equal(byName('L1 mount').mesh.data, data);
});

test('a fixed mount holds its optic level, a rotation mount lets it roll, and a part in no holder tips as ever', () => {
  const { holderStyles } = HOLD;
  run([{ type: 'mirror', name: 'M1', x: 10, y: 5, angle: 30, length: 25.4 }, { type: 'lens', name: 'L1', x: 100, y: 0, angle: 0, f: 100, diameter: 25.4 }, { type: 'waveplate', name: 'W1', x: 200, y: 0, angle: 0 }]);
  assert.deepEqual(holderStyles(byName('M1')).map(q => q[0]), ['kin', 'fixed'], 'a mirror: kinematic first');
  assert.deepEqual(holderStyles(byName('L1')).map(q => q[0]), ['fixed', 'kin']); assert.deepEqual(holderStyles(byName('W1')).map(q => q[0]), ['turn']);
  stand('L1'); stand('W1');
  const L = byName('L1'); L.tip = 5; L.roll = 10; L.angle = 3; TRACE.traceScene();
  assert.ok(!L.tip && !L.roll, 'a fixed mount holds it level');
  near(L.x, 100, 1e-12, 'and turned, it turns about its own middle'); near(byName('L1 mount').angle, 3, 1e-9, 'its holder with it');
  const W = byName('W1'); W.tip = 5; W.roll = 30; TRACE.traceScene();
  assert.ok(!W.tip, 'a rotation mount does not tip'); near(W.roll, 30, 1e-9, 'and turns');
  // a part in no stock holder tips and turns about its own middle
  run([{ type: 'mirror', name: 'M9', x: 0, y: 0, angle: 0, length: 25.4, tip: 20 }]);
  const M9 = byName('M9'); M9.angle = 2; TRACE.traceScene();
  near(M9.tip, 20, 1e-9); near(M9.x, 0, 1e-12); near(M9.y, 0, 1e-12); near(TRACE.zOf(M9), 75, 1e-12);
});
/* A kinematic mount moves as the hardware does: the plate that carries the optic pivots on the ball at one corner, each
   adjuster drives one axis, and its knob turns by what its screw's pitch needs. */
const piece = (n, p) => STATE.project.elements.find(e => e.stock && e.stock.piece === p && e.name.startsWith(n + ' '));
// the turns a knob has made, from where it stands: its travel along its screw over the pitch
const kin = (n) => { const o = byName(n), mount = piece(n, 'mount'); return { o, mount, front: piece(n, 'front'), k1: piece(n, 'knobs'), k2: piece(n, 'knob2'), post: piece(n, 'post'), base: piece(n, 'base') }; };
test('a kinematic mount: a tip turns its knob by what the screw’s pitch gives, and only that knob', () => {
  const { ADJ_PITCH, adjTravel, adjTurn } = HOLD;
  near(ADJ_PITCH, 0.3175, 1e-12, 'a 1/4"-80 screw');
  run([{ type: 'mirror', name: 'M1', x: 10, y: 5, angle: 30, length: 25.4 }]); stand('M1');
  const K = kin('M1'), arm = -kin('M1').k2.stock.adj[2], rest = { a1: K.k1.roll || 0, a2: K.k2.roll || 0, x1: K.k1.x, y1: K.k1.y, x2: K.k2.x, y2: K.k2.y, bx: K.base.x, by: K.base.y, ba: K.base.angle, px: K.post.x };
  near(Math.hypot(...K.k1.stock.adj), 37.8, 1e-4, 'the tilt screw 37.8 mm from the ball'); near(arm, -37.8, 1e-4, 'the tip screw as far above it, as on a KM100: tipped up, it is driven back');
  assert.ok(Math.abs(K.k1.stock.adj[1]) > 1 && !K.k1.stock.adj[2], 'the tilt adjuster level with the ball, beside it');
  assert.ok(Math.abs(K.k2.stock.adj[2]) > 1 && !K.k2.stock.adj[1], 'the tip adjuster over it');
  K.o.tip = 1.5; TRACE.traceScene();
  const d = arm * Math.tan(1.5 * Math.PI / 180), turns = d / 0.3175;
  near(adjTravel(K.k2.stock.adj, false, { tip: 1.5 }), d, 1e-9, 'the screw driven in by the arm times the tangent of the tip');
  // the knob has moved along its screw by that, and turned by that over the pitch (kept as an angle: whole turns go)
  const u = [Math.cos(30 * Math.PI / 180), Math.sin(30 * Math.PI / 180)];
  near((K.k2.x - rest.x2) * u[0] + (K.k2.y - rest.y2) * u[1], d, 1e-6, 'the knob driven along the screw');
  const wrap = a => ((a % 360) + 540) % 360 - 180;
  near(wrap((K.k2.roll || 0) - wrap(360 * turns)), 0, 1e-4, `the knob turned ${turns.toFixed(3)} turns (${(1.5 * Math.PI / 180 * 1000 / Math.abs(turns)).toFixed(2)} mrad a turn)`);
  near(adjTurn(d), 360 * turns, 1e-9);
  near(1.5 * Math.PI / 180 * 1000 / Math.abs(turns), 8.4, 0.05, 'about Thorlabs’ 8 mrad a turn');
  assert.ok(!K.k1.roll, 'the tilt knob has not turned'); near(K.k1.x, rest.x1, 1e-9, 'nor moved'); near(K.k1.y, rest.y1, 1e-9);
  near(K.front.tip, 1.5, 1e-9, 'the front plate tips with the optic'); assert.ok(!K.mount.tip && !K.post.tip, 'the back plate and the post do not');
  near(K.base.x, rest.bx, 1e-9, 'and the base stays put'); near(K.base.y, rest.by, 1e-9);
  // both ways, to the adjusters' ends and no further
  K.o.tip = 20; TRACE.traceScene(); near(K.o.tip, 4, 1e-9); near(K.front.tip, 4, 1e-9);
  K.o.tip = -20; K.o.roll = 15; TRACE.traceScene(); near(K.o.tip, -4, 1e-9); assert.ok(!K.o.roll, 'and an upright plate does not roll');
  delete K.o.tip; TRACE.traceScene();
  near(K.k2.x, rest.x2, 1e-6, 'level again, the knob where it was'); assert.ok(!K.k2.roll, 'and unturned'); near(K.o.x, 10, 1e-9); near(K.o.y, 5, 1e-9);
});
test('a kinematic mount: a turn of the optic within 4 degrees is the mount’s tilt, through the other knob; a larger turn moves the holder', () => {
  run([{ type: 'mirror', name: 'M1', x: 10, y: 5, angle: 30, length: 25.4 }]); stand('M1');
  const K = kin('M1'), rest = { bx: K.base.x, by: K.base.y, ba: K.base.angle, px: K.post.x, py: K.post.y, ma: K.mount.angle, x1: K.k1.x, y1: K.k1.y };
  K.o.angle = 32.5; TRACE.traceScene();
  near(K.base.x, rest.bx, 1e-9, 'the base stays where it is'); near(K.base.y, rest.by, 1e-9); near(K.base.angle, rest.ba, 1e-9, 'facing as it did');
  near(K.post.x, rest.px, 1e-9, 'and the post'); near(K.mount.angle, rest.ma, 1e-9, 'and the back plate');
  near(K.front.angle, 32.5, 1e-9, 'the front plate turns with the optic');
  near(K.mount.stock.pose.tilt, 2.5, 1e-9, 'the mount tilted 2.5 degrees');
  const d = -K.k1.stock.adj[1] * Math.tan(2.5 * Math.PI / 180), u = [Math.cos(30 * Math.PI / 180), Math.sin(30 * Math.PI / 180)], wrap = a => ((a % 360) + 540) % 360 - 180;
  near((K.k1.x - rest.x1) * u[0] + (K.k1.y - rest.y1) * u[1], d, 1e-6, 'the tilt knob driven by the arm times the tangent');
  near(wrap((K.k1.roll || 0) - wrap(360 * d / 0.3175)), 0, 1e-4, 'and turned by that over the pitch');
  assert.ok(!K.k2.roll, 'the tip knob has not turned');
  // the other way, to the end of its reach
  K.o.angle = 26; TRACE.traceScene();
  near(K.mount.stock.pose.tilt, -4, 1e-9, 'four degrees the other way'); near(K.base.angle, rest.ba, 1e-9);
  // further than the adjuster goes: the whole holder faces the new way, its adjuster at rest
  K.o.angle = 25.9; TRACE.traceScene();
  near(K.mount.stock.pose.tilt, 0, 1e-9, 'beyond its reach the adjuster is at rest'); near(K.base.angle, rest.ba, 1e-9, 'the base lies as it did'); near(K.mount.angle, 25.9, 1e-9, 'and the holder has turned');
  assert.ok(!K.k1.roll);
  K.o.angle = 120; TRACE.traceScene();
  near(K.mount.angle, 120, 1e-9, 'a large turn takes the holder with it'); near(K.front.angle, 120, 1e-9); near(K.o.x, 10, 1e-6, 'the optic where it was'); near(K.o.y, 5, 1e-6);
  // kept in the file: opened again it is the same mount, tilted as it was
  K.o.angle = 122; K.o.tip = 1; TRACE.traceScene();
  const at = [K.o.x, K.o.y, TRACE.zOf(K.o), K.k1.roll, K.k2.roll, K.base.x];
  loadProject(JSON.parse(JSON.stringify(serialize()))); TRACE.setLastTraceKey(null); TRACE.traceScene();
  const K2 = kin('M1');
  near(K2.mount.stock.pose.tilt, 2, 1e-9); near(K2.mount.stock.pose.tip, 1, 1e-9); near(K2.o.x, at[0], 1e-9); near(K2.o.y, at[1], 1e-9); near(TRACE.zOf(K2.o), at[2], 1e-9);
  near(K2.k1.roll, at[3], 1e-6); near(K2.k2.roll, at[4], 1e-6); near(K2.base.x, at[5], 1e-9);
  // moved with a tilt on: the holder goes with it, still tilted
  K2.o.x += 40; TRACE.traceScene();
  near(K2.base.x, at[5] + 40, 1e-9, 'moved, the holder goes too'); near(K2.mount.stock.pose.tilt, 2, 1e-9);
});
test('a kinematic mount pivots on the ball at its corner: the optic’s middle swings as it tips and tilts', () => {
  const { kinShift } = HOLD;
  run([{ type: 'mirror', name: 'M1', x: 0, y: 0, angle: 0, length: 25.4 }, { type: 'mirror', name: 'M2', x: 0, y: 100, angle: 0, length: 25.4 }]); stand('M1');
  const K = kin('M1'), P = K.mount.stock.pivot, M2 = byName('M2');
  near(P[1], -18.9, 1e-4, 'the ball 18.9 mm across from the optic’s middle'); near(P[2], -18.9, 1e-4, 'and 18.9 mm below it, in the lower corner of the L, as on a KM100'); assert.ok(P[0] < 0, 'behind its face');
  // tipped: about the level line through the ball, so the middle (18.9 above the ball) swings back and a little down
  K.o.tip = 3; M2.tip = 3; TRACE.traceScene();
  const t = 3 * Math.PI / 180, ex = [P[0] - (P[0] * Math.cos(t) - P[2] * Math.sin(t)), 0, P[2] - (P[0] * Math.sin(t) + P[2] * Math.cos(t))];
  assert.deepEqual(kinShift(P, { tip: 3 }).map(v => +v.toFixed(9)), ex.map(v => +v.toFixed(9)));
  near(K.o.x, ex[0], 1e-8, 'the middle moves along the beam'); near(K.o.y, 0, 1e-9); near(TRACE.zOf(K.o), 75 + ex[2], 1e-8, 'and in height');
  near(K.o.x, P[2] * Math.sin(t) + P[0] * (1 - Math.cos(t)), 1e-8, 'by the ball’s height times the sine of the tip, nearly: ' + K.o.x.toFixed(4) + ' mm');
  assert.ok(K.o.x < -0.9 && K.o.x > -1.1, 'about a millimetre at 3 degrees');
  near(M2.x, 0, 1e-12, 'a bare optic tips about its own middle'); near(TRACE.zOf(M2), 75, 1e-12);
  // the point of the plate at the ball has not moved: the front plate's middle is as far from the ball as at rest
  const fp = [K.front.x, K.front.y, TRACE.zOf(K.front)], rest = [K.front.stock.ride, K.front.stock.side || 0, 75 + (K.front.stock.rise || 0)], ball = [P[0], P[1], 75 + P[2]];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  near(dist(fp, ball), dist(rest, ball), 1e-6, 'the plate turns about the ball');
  // tilted too: about the upright line through the ball, the middle swings back on the ball's side
  delete K.o.tip; K.o.angle = 2; M2.angle = 2; delete M2.tip; TRACE.traceScene();
  const a = 2 * Math.PI / 180;
  near(K.o.x, P[0] - (P[0] * Math.cos(a) - P[1] * Math.sin(a)), 1e-8); near(K.o.y, P[1] - (P[0] * Math.sin(a) + P[1] * Math.cos(a)), 1e-8);
  near(TRACE.zOf(K.o), 75, 1e-9, 'a tilt does not lift it');
  near(M2.x, 0, 1e-12, 'a bare optic turns about its own middle'); near(M2.y, 100, 1e-12);
  // and the beam walks: a ray onto the mirror's middle at rest meets it off its middle now
  K.o.angle = 0; TRACE.traceScene(); near(K.o.x, 0, 1e-9, 'at rest again, where it was'); near(K.o.y, 0, 1e-9);
});
test('a tilt platform and a kinematic V-mount tip and roll their part on two adjusters, about the ball; turned, the whole holder turns', () => {
  for (const part of [{ type: 'aom', name: 'A', x: 0, y: 0, angle: 30 }, { type: 'source', name: 'A', x: 0, y: 0, angle: 30, wavelength: 633, rays: 3, width: 2 }]) {
    run([part]);
    const o = byName('A'), made = holderBodies(o, TRACE.zOf(o), 'kin'); o.group = 'hA';
    for (const m of made) STATE.project.elements.push(normElement(Object.assign(m, { bench: o.bench, group: o.group })));
    TRACE.traceScene();
    const K = kin('A'), P = K.mount.stock.pivot, z0 = TRACE.zOf(o), a1 = K.k1.angle, a2 = K.k2.angle, zk1 = TRACE.zOf(K.k1), zk2 = TRACE.zOf(K.k2), wrap = a => ((a % 360) + 540) % 360 - 180;
    assert.ok(K.mount.z < K.front.z, part.type + ': the level plate is under the one that tips');
    assert.ok(K.k1.stock.up && K.k2.stock.up, 'its screws stand upright'); assert.ok(K.k1.stock.adj[0] && !K.k1.stock.adj[1], 'the tip screw along the beam from the ball'); assert.ok(K.k2.stock.adj[1] && !K.k2.stock.adj[0], 'the roll screw across from it');
    TRACE.setTip(o, 10); TRACE.traceScene();
    assert.equal(o.tip, 4, 'held to the adjusters’ reach'); assert.equal(K.front.tip, 4); assert.ok(!K.mount.tip, 'the lower plate stays level');
    const d1 = K.k1.stock.adj[0] * Math.tan(4 * Math.PI / 180);
    near(TRACE.zOf(K.k1) - zk1, d1, 1e-6, 'the tip screw driven by its arm times the tangent'); near(wrap(K.k1.angle - a1 - wrap(360 * d1 / 0.3175)), 0, 1e-3, 'its knob turned by that over the pitch');
    near(K.k2.angle, a2, 1e-9, 'the roll knob still'); near(TRACE.zOf(K.k2), zk2, 1e-9);
    const D = HOLD.kinShift(P, { tip: 4 }), c = Math.cos(30 * Math.PI / 180), s = Math.sin(30 * Math.PI / 180);
    near(o.x, D[0] * c - D[1] * s, 1e-8, 'the part swung about the ball'); near(o.y, D[0] * s + D[1] * c, 1e-8); near(TRACE.zOf(o), z0 + D[2], 1e-8);
    assert.ok(Math.hypot(D[0], D[2]) > 0.3, 'by a good part of a millimetre');
    // rolled: the other knob; no further than 4 degrees
    delete o.tip; o.roll = 9; TRACE.traceScene();
    assert.equal(o.roll, 4); near(K.front.roll, 4, 1e-9, 'the plate rolls with it');
    const d2 = K.k2.stock.adj[1] * Math.tan(4 * Math.PI / 180);
    near(TRACE.zOf(K.k2) - zk2, d2, 1e-6); near(K.k1.angle, a1, 1e-9, 'the tip knob still');
    // turned on the bench: no adjuster turns a flat plate about the upright, so the whole holder goes
    delete o.roll; o.angle = 32; TRACE.traceScene();
    near(K.mount.angle, 32, 1e-9); near(K.base.angle - 32, wrap(K.base.angle - 32), 1e-9); near(o.x, 0, 1e-9); near(o.y, 0, 1e-9);
    // saved and opened, it is the same holder
    o.tip = 2; TRACE.traceScene(); const top = K.front;
    const again = JSON.parse(JSON.stringify(serialize())); loadProject(again); TRACE.setLastTraceKey(null); TRACE.traceScene();
    const t2 = piece('A', 'front');
    near(t2.z, top.z, 1e-6); assert.deepEqual(t2.stock, top.stock); near(byName('A').x, o.x, 1e-9);
  }
});
test('a holder from an older file is made again with its adjusters, the optic left where it is', () => {
  run([{ type: 'mirror', name: 'M1', x: 10, y: 5, angle: 30, length: 25.4, tip: 2 }]); stand('M1');
  // as an older file kept it: one piece for both adjusters, nothing of the ball or the pose, the optic tipped about its middle
  const E = STATE.project.elements; E.splice(E.indexOf(piece('M1', 'knob2')), 1);
  for (const b of E) if (b.stock) { b.stock.key = 'old'; for (const k of ['at', 'adj', 'pivot', 'pose', 'up']) delete b.stock[k]; }
  const o = byName('M1'); o.x = 10; o.y = 5; delete o.z; o.tip = 2;
  loadProject(JSON.parse(JSON.stringify(serialize()))); TRACE.setLastTraceKey(null); TRACE.traceScene(); TRACE.traceScene();
  const K = kin('M1');
  assert.ok(K.k1 && K.k2 && K.k2.stock.adj, 'both adjusters are there'); near(K.o.x, 10, 1e-9, 'the optic has not moved'); near(K.o.y, 5, 1e-9); near(TRACE.zOf(K.o), 75, 1e-9);
  near(K.mount.stock.pose.tip, 2, 1e-9, 'the mount takes up the tip it has'); assert.ok(K.k2.roll, 'its knob turned to it');
  assert.equal(STATE.project.elements.filter(e => e.stock && e.group === K.o.group).length, 7, 'seven pieces, none twice');
  const x2 = K.o.x; K.o.tip = 0; TRACE.traceScene(); assert.ok(Math.abs(K.o.x - x2) > 0.3, 'and from here it pivots on the ball');
});
test('a rotation mount’s ring, with its scale, turns with the optic; its body stays', () => {
  run([{ type: 'waveplate', name: 'W1', x: 0, y: 0, angle: 0, axis: 0 }, { type: 'lens', name: 'Cy', x: 60, y: 0, angle: 0, cyl: 'plane', f: 100 }]); stand('W1'); stand('Cy');
  const W = byName('W1'), ring = piece('W1', 'ring'), body = piece('W1', 'mount');
  assert.ok(ring && body, 'a ring in a body'); assert.ok(!ring.roll && !body.roll);
  // the scale: 180 marks, one each 2 degrees, standing proud of the ring's face
  const tris = n => HOLD.holderPieces(W, 75).find(p => p.piece === n).T.length / 9;
  assert.ok(tris('ring') > 180 * 12, 'the ring carries its marks');
  W.axis = 30; TRACE.traceScene();
  near(ring.roll, 30, 1e-9, 'the ring turns with the plate’s axis'); assert.ok(!body.roll, 'the body does not'); near(ring.x, piece('W1', 'ring').x, 0);
  W.roll = 15; TRACE.traceScene(); near(ring.roll, 45, 1e-9, 'and with its roll');
  const C = byName('Cy'); C.roll = 20; TRACE.traceScene();
  near(piece('Cy', 'ring').roll, 20, 1e-9, 'a cylinder lens’s ring turns with its roll');
});

test('a tip or roll set on an optic in a stock holder is within the holder’s reach at once, before any trace', () => {
  run([{ type: 'mirror', name: 'M1', x: 0, y: 0, angle: 30, length: 25.4 }, { type: 'lens', name: 'L1', x: 100, y: 0, angle: 0, f: 100, diameter: 25.4 }, { type: 'lens', name: 'L2', x: 200, y: 0, angle: 0, f: 100, diameter: 25.4 }]);
  stand('M1'); stand('L1');
  TRACE.setTip(byName('M1'), 20); near(byName('M1').tip, 4, 1e-9, 'a kinematic mount: 4 degrees, with no trace between');
  TRACE.setTip(byName('M1'), -3); near(byName('M1').tip, -3, 1e-9);
  TRACE.setRoll(byName('M1'), 30); assert.ok(!byName('M1').roll, 'not rolled');
  TRACE.setTip(byName('L1'), 20); assert.ok(!byName('L1').tip, 'a fixed mount: level');
  TRACE.setTip(byName('L2'), 20); near(byName('L2').tip, 20, 1e-9, 'a bare optic tips as ever');
});

const { holderStyles } = HOLD;
test('every free-space part that is held in a mount has a stock holder: its pieces, down to the breadboard, clear of the beam', () => {
  const laser = { type: 'source', name: 'S', x: -150, y: 0, angle: 0, wavelength: 633, rays: 5, width: 2 }, scr = { type: 'screen', name: 'Scr', x: 150, y: 0, angle: 180, length: 30 };
  // [the part, its kind, its styles, the pieces of its first style, does the light go on through it to the screen]
  const cases = [
    [{ type: 'lens', name: 'P', x: 0, y: 0, angle: 0, cyl: 'plane', f: 100 }, 'ring', ['turn'], ['mount', 'ring', 'lock', 'post', 'base', 'screw'], true],
    [{ type: 'mirror', name: 'P', x: 0, y: 0, angle: 180, retro: true, length: 25.4 }, 'ring', ['kin', 'fixed'], ['front', 'mount', 'knobs', 'knob2', 'post', 'base', 'screw'], false],
    [{ type: 'fibre', name: 'P', x: 0, y: 0, angle: 180 }, 'ring', ['kin', 'fixed'], ['front', 'mount', 'knobs', 'knob2', 'post', 'base', 'screw'], false],
    [{ type: 'mirror', name: 'P', x: 0, y: 0, angle: 135, steer: true, length: 10 }, 'post', ['fixed'], ['mount', 'post', 'base', 'screw'], false],
    [{ type: 'stop', name: 'P', x: 0, y: 0, angle: 0, aperture: 8 }, 'post', ['fixed'], ['post', 'base', 'screw'], true],
    [{ type: 'stop', name: 'P', x: 0, y: 0, angle: 0, pinhole: true, aperture: 3 }, 'ring', ['fixed', 'kin', 'post'], ['mount', 'post', 'base', 'screw'], true],
    [{ type: 'stop', name: 'P', x: 0, y: 0, angle: 0, shape: 'slit', aperture: 3 }, 'ring', ['fixed', 'turn', 'post'], ['mount', 'post', 'base', 'screw'], true],
    [{ type: 'stop', name: 'P', x: 0, y: 0, angle: 0, shape: 'double', aperture: 1, sep: 2 }, 'ring', ['fixed', 'turn', 'post'], ['mount', 'post', 'base', 'screw'], null],
    [{ type: 'stop', name: 'P', x: 0, y: 0, angle: 0, shape: 'comb', aperture: 1, pitch: 2, count: 5 }, 'ring', ['fixed', 'turn', 'post'], ['mount', 'post', 'base', 'screw'], null],
    [{ type: 'stop', name: 'P', x: 0, y: 0, angle: 0, shape: 'knife', offset: 2 }, 'post', ['fixed', 'post'], ['mount', 'knobs', 'post', 'base', 'screw'], true],
    [{ type: 'stop', name: 'P', x: 0, y: 0, angle: 0, shape: 'knife', side: -1, offset: -2 }, 'post', ['fixed', 'post'], ['mount', 'knobs', 'post', 'base', 'screw'], true],
    [{ type: 'stop', name: 'P', x: 0, y: 0, angle: 0, shape: 'disc', aperture: 3 }, 'post', ['fixed', 'post'], ['mount', 'post', 'base', 'screw'], null],
    [{ type: 'block', name: 'P', x: 0, y: 0, angle: 0 }, 'post', ['fixed'], ['post', 'base', 'screw'], false],
    [{ type: 'detector', name: 'P', x: 0, y: 0, angle: 180 }, 'post', ['fixed'], ['post', 'base', 'screw'], false],
    [{ type: 'chopper', name: 'P', x: 0, y: 0, angle: 0 }, 'post', ['fixed'], ['mount', 'post', 'base', 'screw'], true],
    [{ type: 'screen', name: 'P', x: 0, y: 0, angle: 180, length: 30 }, 'plate', ['fixed'], ['mount', 'knobs', 'post', 'base', 'screw'], false],
    [{ type: 'source', name: 'P', x: -100, y: 0, angle: 0, wavelength: 633, rays: 5, width: 2 }, 'vee', ['fixed', 'kin'], ['mount', 'stud', 'post', 'base', 'screw'], true],
    [{ type: 'cell', name: 'P', x: 0, y: 0, angle: 0 }, 'vee', ['fixed'], ['mount', 'stud', 'post', 'base', 'screw'], true],
    [{ type: 'faraday', name: 'P', x: 0, y: 0, angle: 0 }, 'vee', ['turn'], ['mount', 'stud', 'post', 'base', 'screw'], true],
    [{ type: 'isolator', name: 'P', x: 0, y: 0, angle: 0 }, 'vee', ['turn'], ['mount', 'stud', 'post', 'base', 'screw'], true],
    [{ type: 'aom', name: 'P', x: 0, y: 0, angle: 0 }, 'platform', ['kin', 'fixed'], ['front', 'mount', 'knobs', 'knob2', 'stud', 'post', 'base', 'screw'], true],
    [{ type: 'eom', name: 'P', x: 0, y: 0, angle: 0 }, 'platform', ['kin', 'fixed'], ['front', 'mount', 'knobs', 'knob2', 'stud', 'post', 'base', 'screw'], true],
    [{ type: 'cube', name: 'P', x: 0, y: 0, angle: 0 }, 'platform', ['fixed', 'kin'], ['mount', 'stud', 'post', 'base', 'screw'], true],
    [{ type: 'grating', name: 'P', x: 0, y: 0, angle: 0 }, 'platform', ['fixed', 'kin'], ['mount', 'stud', 'post', 'base', 'screw'], null],
  ];
  const hits = () => (TRACE.lastTrace.screens[byName('Scr').id] || []).length;
  for (const [part, kind, styles, pieces, through] of cases) {
    const what = part.type + (part.retro ? ' (corner cube)' : part.steer ? ' (steering)' : part.cyl ? ' (cylinder)' : '');
    run([laser, part, ...(part.type === 'screen' ? [] : [scr])]);
    const o = byName('P');
    assert.equal(holderKind(o), kind, what + ': kind'); assert.deepEqual(holderStyles(o).map(q => q[0]), styles, what + ': styles');
    const before = part.type === 'screen' ? 0 : hits();
    for (const st of styles) {
      run([laser, part, ...(part.type === 'screen' ? [] : [scr])]);
      const q = byName('P'), P = holderPieces(q, 75, st);
      if (st === styles[0]) assert.deepEqual(P.map(p => p.piece).filter(k => k !== 'screw'), pieces.filter(k => k !== 'screw'), what + ': pieces');   // (a short post holder has no thumbscrew)
      assert.equal(new Set(P.map(p => p.piece)).size, P.length, what + ': each piece once');
      let lo = Infinity; for (const p of P) for (let i = 2; i < p.T.length; i += 3) lo = Math.min(lo, p.T[i]);
      near(lo, -75, 1e-4, what + ' ' + st + ' reaches the breadboard');
      const made = holderBodies(q, TRACE.zOf(q), st); q.group = 'hP';
      for (const m of made) STATE.project.elements.push(normElement(Object.assign(m, { bench: q.bench, group: q.group })));
      TRACE.setLastTraceKey(null); TRACE.traceScene();
      assert.ok(holderOf(q) && holderOf(q).optic === q, what + ' ' + st + ': a mounted optic');
      if (through === true) assert.equal(hits(), before, what + ' ' + st + ': the beam goes through as before');
      // and standing as it does the light still reaches the part itself: none of it stops on the holder first
      const stopped = Object.entries(TRACE.lastTrace.blocked || {}).filter(([id, w]) => w > 0 && STATE.project.elements.find(e => e.id === id && e.type === 'stl'));
      if (through !== null) assert.equal(stopped.length, 0, what + ' ' + st + ': no light stops on the holder');
    }
  }
  // a lamp stands on its socket and a spectrometer on a post
  run([{ type: 'source', name: 'La', x: 0, y: 0, angle: 0, lamp: true }, { type: 'spectrometer', name: 'Sp', x: 50, y: 0, angle: 180 }]);
  assert.equal(holderKind(byName('La')), 'post'); assert.equal(holderKind(byName('Sp')), 'post');
});

test('a stop saved on a plain post opens on it, and is given the mount of its kind only when one is chosen', () => {
  for (const o of [{ shape: 'double', aperture: 0.1, sep: 0.5 }, { shape: 'disc', aperture: 3 }, { shape: 'knife' }]) {
    // (as an older file has it: a post, a post holder and a screw, kind 'post', style 'fixed')
    const part = { type: 'stop', id: 'p', name: 'P', x: 0, y: 0, angle: 0, ...o, group: 'hP' };
    run([part]);
    const made = holderBodies(byName('P'), 75, 'post').map(b => ({ ...b, id: 'p-' + b.stock.piece, group: 'hP', stock: { kind: 'post', style: 'fixed', piece: b.stock.piece } }));
    assert.ok(!made.some(b => b.stock.piece === 'mount'));
    run([part, ...made]);
    const has = () => STATE.project.elements.filter(e => e.stock).map(e => e.stock.piece + ':' + e.stock.kind + ':' + e.stock.style).sort();
    const want = made.map(b => b.stock.piece + ':post:post').sort();
    assert.deepEqual(has(), want, o.shape);
    const again = JSON.parse(JSON.stringify(STATE.project.elements)); run(again); assert.deepEqual(has(), want, o.shape + ', saved and opened again');
    assert.deepEqual(holderStyles(byName('P')).at(-1), ['post', 'Post and base']);
  }
  assert.deepEqual(holderStyles({ type: 'stop', shape: 'round' }).map(q => q[0]), ['fixed']);
});

const { makeElement } = await import('../../src/state/elements.js');
test('every mount of the stops and the LED is whole after its bench is saved and opened again', () => {
  for (const key of ['stop', 'pinhole', 'slit', 'doubleslit', 'multislit', 'knife', 'disc', 'ledchip']) {
    run([]); const p = { ...makeElement(key, 0, 0), id: 'p', name: 'P', group: 'hP' }; delete p.bench;
    for (const [st] of holderStyles(p)) {
      run([p]); const made = holderBodies(byName('P'), 75, st).map(b => ({ ...b, id: 'p-' + b.stock.piece, group: 'hP' }));
      const was = made.map(b => [b.stock.piece, b.stock.style, b.stock.kind].join()).sort();
      run(JSON.parse(JSON.stringify([p, ...made])));
      assert.deepEqual(STATE.project.elements.filter(e => e.stock).map(b => [b.stock.piece, b.stock.style, b.stock.kind].join()).sort(), was, key + ' ' + st);
      assert.equal(STATE.project.elements.length, made.length + 1, key + ' ' + st + ': no piece left loose');
    }
  }
});

test('lifted down and back up as the 3D arrow lifts it (every piece by the same step, again and again), the holder is whole at each height its post reaches', () => {
  run([{ type: 'mirror', name: 'M1', x: 0, y: 0, angle: 0, length: 25.4 }]);
  const o = byName('M1'), z0 = TRACE.zOf(o), made = holderBodies(o, z0, 'kin'); o.group = 'hM';
  for (const m of made) STATE.project.elements.push(normElement(Object.assign(m, { bench: o.bench, group: o.group })));
  TRACE.traceScene();
  o.held.keep = true;
  const all = () => STATE.project.elements.filter(e => e.group === 'hM'), starts = all().map(e => TRACE.zOf(e)), reach = piece('M1', 'post').stock.reach;
  const at0 = Object.fromEntries(all().filter(e => e.stock).map(e => [e.stock.piece, TRACE.zOf(e)])), n0 = Object.fromEntries(all().filter(e => e.stock).map(e => [e.stock.piece, e.mesh.n]));
  // a drag: each frame every part is put at where it started plus how far the pointer has gone, and a frame can repeat
  for (const d of [-10, -25, -25, -40, -40, -20, 0, 0, 15, 15, 60]) {
    all().forEach((e, i) => TRACE.setZ(e, starts[i] + d)); TRACE.traceScene();
    const z = Math.max(reach[0], Math.min(reach[1], z0 + d));
    near(TRACE.zOf(o), z, 1e-6, 'lifted by ' + d + ': as far as the post reaches');
    for (const e of all()) if (e.stock) {
      near(TRACE.zOf(e), at0[e.stock.piece] + (e.stock.unit ? 0 : z - z0), 1e-5, 'lifted by ' + d + ': ' + e.stock.piece + (e.stock.unit ? ' stays on the table' : ' goes with the optic'));
      assert.equal(e.mesh.n, n0[e.stock.piece], e.stock.piece + ' is the piece it was');
    }
  }
});

test('a mount for a 2 inch optic is the larger one: 3 degrees either way, about 5 mrad a turn', () => {
  const { kinLimit, adjTravel, adjTurn } = HOLD;
  run([{ type: 'mirror', name: 'M1', x: 0, y: 0, angle: 0, length: 50.8 }, { type: 'mirror', name: 'M2', x: 0, y: 200, angle: 0, length: 25.4 }]); stand('M1'); stand('M2');
  const K = kin('M1');
  assert.equal(kinLimit(K.o), 3); assert.equal(kinLimit(byName('M2')), 4);
  near(Math.abs(K.k2.stock.adj[2]), 62.23, 1e-4, 'its adjuster 62.23 mm from the ball');
  K.o.tip = 5; byName('M2').tip = 5; TRACE.traceScene();
  near(K.o.tip, 3, 1e-9, 'held at 3 degrees'); near(byName('M2').tip, 4, 1e-9, 'the 1 inch mount at 4');
  const turns = adjTurn(adjTravel(K.k2.stock.adj, false, K.mount.stock.pose)) / 360;
  near(Math.abs(turns), 62.23 * Math.tan(3 * Math.PI / 180) / (25.4 / 80), 0.02, 'the screw’s travel over its pitch');
  near(3 * Math.PI / 180 / Math.abs(turns) * 1000, 5.1, 0.05, 'mrad a turn (Thorlabs: 5)');
});
test('the post turns in its holder, the optic round the post’s axis; the base lies as it was put, and is turned on its own', () => {
  const { holderPost } = ELS;
  run([{ type: 'mirror', name: 'M1', x: 10, y: 5, angle: 30, length: 25.4 }]); stand('M1');
  const K = kin('M1'), o = K.o, ax = holderPost(o), b0 = [K.base.x, K.base.y, K.base.angle], r0 = Math.hypot(o.x - ax.x, o.y - ax.y), a0 = Math.atan2(o.y - ax.y, o.x - ax.x);
  assert.ok(r0 > 5, 'a kinematic mount’s post is not under the optic’s middle: ' + r0.toFixed(2) + ' mm');
  near(K.post.x, ax.x, 1e-6, 'the post on its axis'); near(K.post.y, ax.y, 1e-6);
  assert.deepEqual([o.held.post, o.held.tilt, o.held.base], [30, 0, 30]);
  o.held.post = 75; TRACE.traceScene();
  near(o.angle, 75, 1e-9, 'the optic faces as the post is turned');
  near(Math.hypot(o.x - ax.x, o.y - ax.y), r0, 1e-8, 'as far from the post as it was'); near(Math.atan2(o.y - ax.y, o.x - ax.x) - a0, 45 * Math.PI / 180, 1e-9, 'and 45 degrees round it');
  near(K.post.x, ax.x, 1e-6, 'the post where it was'); near(K.post.y, ax.y, 1e-6); near(K.mount.angle, 75, 1e-9, 'the mount turned with it');
  near(K.base.x, b0[0], 1e-8, 'the base has not moved'); near(K.base.y, b0[1], 1e-8); near(K.base.angle, b0[2], 1e-9, 'nor turned');
  assert.ok(!K.k1.roll && !K.k2.roll, 'no adjuster turned');
  // the tilt adjuster, on its own
  o.held.tilt = 2.5; TRACE.traceScene();
  near(o.angle, 77.5, 1e-9); near(K.mount.angle, 75, 1e-9); near(K.mount.stock.pose.tilt, 2.5, 1e-9); assert.ok(Math.abs(K.k1.roll) > 1); near(K.base.angle, b0[2], 1e-9);
  o.held.tilt = 9; TRACE.traceScene(); near(o.held.tilt, 4, 1e-9, 'as far as it goes'); near(o.angle, 79, 1e-9);
  // post and tilt at once (a sweep's step): each about its own axis
  o.held.post = 30; o.held.tilt = 0; TRACE.traceScene();
  near(o.x, 10, 1e-7, 'back where it began'); near(o.y, 5, 1e-7); near(o.angle, 30, 1e-9);
  // the base, turned about the post: by its setting, and by its own body turned by hand
  const sc = piece('M1', 'screw'), s0 = [sc.x - ax.x, sc.y - ax.y];
  o.held.base = 120; TRACE.traceScene();
  near(K.base.angle, 120, 1e-9); near(o.x, 10, 1e-7, 'the optic still'); near(K.post.x, ax.x, 1e-6);
  const c = Math.cos(Math.PI / 2), sn = Math.sin(Math.PI / 2);
  near(sc.x - ax.x, s0[0] * c - s0[1] * sn, 1e-6, 'the thumbscrew goes round with the post holder'); near(sc.y - ax.y, s0[0] * sn + s0[1] * c, 1e-6);
  K.base.angle = 200; TRACE.traceScene();
  near(o.held.base, 200, 1e-9, 'turned by hand, that is its setting'); near(sc.angle, 200, 1e-9);
  const rb = Math.hypot(K.base.x - ax.x, K.base.y - ax.y);
  K.base.x += 30; TRACE.traceScene(); near(Math.hypot(K.base.x - ax.x, K.base.y - ax.y), rb, 1e-6, 'pulled off its post, it goes back under it');
  // made again (a larger optic) and saved: as it lies
  o.length = 50.8; TRACE.traceScene(); near(K.base.angle, 200, 1e-9);
  loadProject(JSON.parse(JSON.stringify(serialize()))); TRACE.setLastTraceKey(null); TRACE.traceScene();
  const K2 = kin('M1'); near(K2.base.angle, 200, 1e-9, 'kept in the file'); near(K2.o.held.post, 30, 1e-9); near(K2.o.angle, 30, 1e-9);
  // moved across the bench: all of it, the base lying as it did
  const bx = K2.base.x; K2.o.x += 40; TRACE.traceScene(); near(K2.base.x, bx + 40, 1e-8); near(K2.base.angle, 200, 1e-9);
});
test('a thin part on a platform stands on a pad no larger than itself, the platform 5 mm or more under the light', () => {
  for (const [part, pad] of [[{ type: 'nlc', length: 20, height: 1 }, true], [{ type: 'cube' }, false]]) {
    run([{ name: 'P', x: 0, y: 0, angle: 0, ...part }]);
    for (const [st] of holderStyles(byName('P'))) {
      const o = byName('P'), T = holderPieces(o, 75, st).find(p => p.piece === (st === 'kin' ? 'front' : 'mount')).T, half = holderPieces(o, 75, st) && o.type === 'nlc' ? o.length / 2 : Infinity;
      let out = -Infinity, top = -Infinity;
      for (let i = 0; i < T.length; i += 3) if (T[i + 2] < 0) { if (T[i + 1] < 3 && Math.abs(T[i]) > half + 0.01) out = Math.max(out, T[i + 2]); top = Math.max(top, T[i + 2]); }
      if (pad) { assert.ok(out <= -5 + 1e-6, part.type + ' ' + st + ': past its ends the platform is ' + out); assert.ok(top > -5, 'and it stands on something'); }
      else assert.ok(top < -5, 'a cube on the platform itself');
    }
  }
});
test('a holder with no adjuster for it turns on its post: a lens in a fixed mount, a cube on a tilt platform', () => {
  run([{ type: 'lens', name: 'L1', x: 0, y: 0, angle: 0, f: 100, length: 25.4 }, { type: 'cube', name: 'C1', x: 0, y: 200, angle: 0 }]); stand('L1'); stand('C1');
  for (const n of ['L1', 'C1']) {
    const o = byName(n), base = piece(n, 'base'), b0 = [base.x, base.y, base.angle];
    assert.equal(o.held.tilt, undefined, n + ': no tilt adjuster');
    o.held.post = 40; TRACE.traceScene(); near(o.angle, 40, 1e-9); near(base.x, b0[0], 1e-8, n + ': the base still'); near(base.angle, b0[2], 1e-9);
    // its angle set outright: the holder put down again facing that way, the base lying as it did
    o.angle = -60; TRACE.traceScene(); near(o.held.post, -60, 1e-9); near(base.angle, b0[2], 1e-9);
  }
});
test('a sweep of the angle wider than the adjuster reaches carries the holder; a narrow one seats it at the sweep’s middle', () => {
  run([{ type: 'mirror', name: 'M1', x: 0, y: 0, angle: 0, length: 25.4, sweeps: { angle: { min: 0, max: 40 } } },
    { type: 'mirror', name: 'M2', x: 0, y: 200, angle: 0, length: 25.4, sweeps: { angle: { min: 10, max: 16 } } }]); stand('M1'); stand('M2');
  const A = kin('M1'), B = kin('M2'), bx = [];
  for (let a = 0; a <= 40; a += 2.5) {
    A.o.angle = a; TRACE.traceScene();
    near(A.mount.angle, a, 1e-9, 'the holder faces as the mirror does at ' + a); near(A.mount.stock.pose.tilt, 0, 1e-12); near(A.o.x, 0, 1e-9, 'its middle still'); bx.push(A.base.x);
  }
  assert.ok(bx.every((v, i) => !i || Math.abs(v - bx[i - 1]) < 2), 'the base goes round smoothly, no step back');
  // the narrow sweep: out of reach from where the holder faced, so it is seated facing 13, and takes 10 to 16 on its adjuster
  B.o.angle = 10; TRACE.traceScene();
  near(B.mount.angle, 13, 1e-9, 'seated at the middle of the sweep'); near(B.mount.stock.pose.tilt, -3, 1e-9);
  const at = [B.base.x, B.base.y];
  for (const a of [12, 14, 16, 10]) { B.o.angle = a; TRACE.traceScene(); near(B.mount.angle, 13, 1e-9); near(B.mount.stock.pose.tilt, a - 13, 1e-9); near(B.base.x, at[0], 1e-9, 'the holder still'); near(B.base.y, at[1], 1e-9); }
});
test('the adjusters’ seats: the pose keeps the groove under the first adjuster pointing at the ball', () => {
  // a cone at the ball, a V-groove under one adjuster running towards the ball, a flat under the other: the plate's line
  // from the ball to the groove's adjuster must still meet that adjuster's own axis, whatever the two are set to
  const { kinTurn } = HOLD;
  for (const [tilt, tip] of [[4, 0], [0, 4], [4, 4], [-3, 2.5], [1.2, -4]]) {
    // a mirror mount: the tilt adjuster across from the ball (along v), driving along u
    const g = kinTurn({ tilt, tip, roll: 0 }, [0, 1, 0]);
    near(g[2], 0, 1e-15, 'the groove’s line stays level with the ball: tilt ' + tilt + ', tip ' + tip);
    // a platform: the tip adjuster along u from the ball, driving upward (the poses are its tip and roll)
    const f = kinTurn({ tilt: 0, tip: tilt, roll: tip }, [1, 0, 0]);
    near(f[1], 0, 1e-15, 'the platform’s groove stays under its adjuster');
  }
});
test('an imported holder goes up and down with its optic; a body lifted on its own keeps its new height', () => {
  run(bench());
  const M = byName('M1'), m = byName('mount'), p = byName('post'), z0 = TRACE.zOf(m);
  M.z = TRACE.zOf(M) + 25; TRACE.traceScene();
  near(TRACE.zOf(m), z0 + 25, 1e-6, 'the mount lifted with it'); near(TRACE.zOf(p), z0 + 25, 1e-6);
  m.z = TRACE.zOf(m) + 5; TRACE.traceScene();
  near(TRACE.zOf(m), z0 + 30, 1e-6, 'lifted alone: kept');
  M.z = TRACE.zOf(M) - 10; TRACE.traceScene();
  near(TRACE.zOf(m), z0 + 20, 1e-6, 'and carried from there'); near(TRACE.zOf(p), z0 + 15, 1e-6);
  // lifted together, as the 3D arrow lifts every piece by the same step: not lifted twice
  for (const e of [M, m, p]) e.z = TRACE.zOf(e) + 7;
  TRACE.traceScene();
  near(TRACE.zOf(m), z0 + 27, 1e-6); near(TRACE.zOf(p), z0 + 22, 1e-6);
});
test('a stock piece moved by hand keeps its move when the holder is made again', () => {
  run([{ type: 'lens', name: 'L1', x: 0, y: 0, angle: 0, f: 100, length: 25.4 }, { type: 'lens', name: 'L2', x: 0, y: 300, angle: 0, f: 100, length: 25.4 }]); stand('L1'); stand('L2');
  const b1 = byName('L1 mount'), b2 = byName('L2 mount');
  b1.x += 6; b1.y -= 9; TRACE.traceScene();
  near(b1.x - b2.x, 6, 1e-9, 'moved alone, it keeps its place'); near(b1.y - (b2.y - 300), -9, 1e-9);
  byName('L1').diameter = 50.8; byName('L2').diameter = 50.8; TRACE.traceScene();
  near(b1.x - b2.x, 6, 1e-6, 'made again for a larger lens: still 6 mm along'); near(b1.y - (b2.y - 300), -9, 1e-6, 'and 9 across from where it is made');
  byName('L1').angle = 90; byName('L2').angle = 90; TRACE.traceScene();
  near(b1.x - b2.x, 9, 1e-6, 'turned, the move turns with the holder'); near(b1.y - (b2.y - 300), 6, 1e-6);
});
test('the post and the tilt are settings like any other: set by path as a sweep or the optimiser sets them, their sweeps kept in the file', async () => {
  const { setParam, getPath } = await import('../../src/state/params.js'), { kinShift } = HOLD;
  run([{ type: 'mirror', name: 'M1', x: 0, y: 0, angle: 0, length: 25.4 }]); stand('M1');
  const K = kin('M1'), o = K.o, P = K.mount.stock.pivot;
  setParam(o, 'held.tilt', 1.5); TRACE.traceScene();
  near(getPath(o, 'held.tilt'), 1.5, 1e-12); near(o.angle, 1.5, 1e-9);
  const D = kinShift(P, { tilt: 1.5, tip: 0, roll: 0 });
  near(o.x, D[0], 1e-8, 'turned about the ball, not its own middle'); near(o.y, D[1], 1e-8); assert.ok(Math.abs(o.y) > 0.01);
  o.sweeps['held.tilt'] = { min: -2, max: 2, freq: 1 }; o.sweeps['held.post'] = { min: 0, max: 90, freq: 1 };
  loadProject(JSON.parse(JSON.stringify(serialize()))); TRACE.setLastTraceKey(null); TRACE.traceScene();
  const o2 = byName('M1');
  assert.deepEqual([o2.sweeps['held.tilt'].min, o2.sweeps['held.post'].max], [-2, 90]); near(o2.held.tilt, 1.5, 1e-12);
  // a sweep of the post, step by step and back: the same place each time it comes round
  const at = [];
  for (const a of [0, 30, 60, 90, 60, 30, 0]) { setParam(o2, 'held.post', a); TRACE.traceScene(); at.push([o2.x, o2.y]); }
  near(at[6][0], at[0][0], 1e-7); near(at[6][1], at[0][1], 1e-7); near(at[4][0], at[2][0], 1e-7); near(at[5][1], at[1][1], 1e-7);
  // taken out of its holder, the settings go with it
  for (const b of STATE.project.elements.filter(e => e.stock)) STATE.project.elements.splice(STATE.project.elements.indexOf(b), 1);
  TRACE.traceScene(); loadProject(JSON.parse(JSON.stringify(serialize())));
  assert.equal(byName('M1').held, undefined);
});

test('set higher or lower than its post reaches, an optic is given another standard post and post holder; kept lengths stop it', () => {
  for (const hw of ['imperial', 'metric']) heights(hw);
});
function heights(hw) {
  const POST_LEN = HOLD.postLens(hw === 'imperial'), HOLD_LEN = HOLD.holdLens(hw === 'imperial');
  run([{ type: 'mirror', name: 'M1', x: 0, y: 0, angle: 0, length: 25.4 }], hw); stand('M1');
  const K = () => kin('M1'), o = byName('M1'), r0 = K().post.stock.reach;
  assert.ok(r0[0] <= 75 && r0[1] >= 75 && r0[1] - r0[0] > (hw === 'imperial' ? 20 : 15), 'first made with room to move: ' + r0);
  const seen = new Set();
  for (const z of [r0[1] + 1, 120, 200, 320, 150, 90, 75, 66, r0[0] - 0.5, 75]) {
    o.z = z; TRACE.traceScene();
    const k = K(), r = k.post.stock.reach;
    near(TRACE.zOf(o), z, 1e-9, 'it stands at ' + z);
    // (between two metric pairs' reaches, a height no standard pair stands at: a post and holder cut to fit)
    if (!r && hw === 'metric' && z < r0[0]) { assert.ok(!k.post.stock.len && !k.base.stock.hold); continue; }
    assert.ok(r && r[0] <= z + 1e-9 && r[1] >= z - 1e-9, 'within its post’s reach at ' + z + ': ' + r);
    assert.ok(POST_LEN.includes(k.post.stock.len) && HOLD_LEN.includes(k.base.stock.hold), 'a standard post and holder at ' + z + ': ' + k.post.stock.len + ', ' + k.base.stock.hold);
    near(k.post.mesh.size[2], k.post.stock.len, 1e-3); near(TRACE.zOf(k.base) - k.base.mesh.size[2] / 2, 0, 1e-4, 'the base on the table');
    const top = TRACE.zOf(k.post) + k.post.stock.len / 2, foot = top - k.post.stock.len, hold = 9.53 + k.base.stock.hold;
    assert.ok(foot >= 9.53 - 1e-4 && foot <= hold - 12.7 + 1e-4 && top >= hold - 1e-4, 'the post’s foot between the holder’s floor and its thumbscrew at ' + z + ': ' + foot.toFixed(2));
    seen.add(k.post.stock.len + '/' + k.base.stock.hold);
  }
  assert.ok(seen.size >= 4, 'several pairs on the way: ' + [...seen]);
  // within its reach nothing is made again
  const k = K(), key = k.post.stock.key, r = k.post.stock.reach; o.z = (r[0] + r[1]) / 2; TRACE.traceScene(); assert.equal(K().post.stock.key, key);
  // kept: it stops
  o.held.keep = true; o.z = 500; TRACE.traceScene(); near(TRACE.zOf(o), r[1], 1e-6); assert.equal(K().post.stock.key, key);
  loadProject(JSON.parse(JSON.stringify(serialize()))); assert.equal(byName('M1').held.keep, true, 'kept in the file');
  assert.equal(STATE.project.hardware, hw, 'and the bench’s hardware with it');
}

test('a bench’s hardware is metric unless it says imperial: its posts and post holders are the lengths of that kind', () => {
  const lens = () => { const k = kin('M1'); return [k.post.stock.len, k.base.stock.hold]; }, whole = l => Math.abs(l - Math.round(l)) < 1e-9;
  loadProject({ format: 'jekray', version: 1, elements: [{ type: 'mirror', name: 'M1', x: 0, y: 0, angle: 0, length: 25.4 }] });
  assert.equal(STATE.project.hardware, 'metric', 'a new bench is metric'); assert.equal(serialize().hardware, undefined, 'and says nothing of it in its file');
  TRACE.traceScene(); stand('M1');
  const o = byName('M1'), at = [o.x, o.y, TRACE.zOf(o), o.angle], m = lens();
  assert.ok(HOLD.postLens(false).includes(m[0]) && HOLD.holdLens(false).includes(m[1]) && m.every(whole), 'TR…/M and PH…/M lengths: ' + m);
  assert.deepEqual(HOLD.postLens(false), [20, 30, 40, 50, 75, 100, 150, 200, 250, 300]); assert.deepEqual([...HOLD.holdLens(false)].sort((a, b) => a - b), [20, 30, 40, 50, 75, 100, 150]);
  // changed to imperial: an inch post and holder, the optic where it was
  STATE.project.hardware = 'imperial'; TRACE.setLastTraceKey(null); TRACE.traceScene();
  const i = lens();
  assert.ok(HOLD.postLens(true).includes(i[0]) && HOLD.holdLens(true).includes(i[1]) && !i.every(whole), 'inch lengths: ' + i);
  assert.deepEqual([o.x, o.y, TRACE.zOf(o), o.angle], at, 'the optic has not moved');
  const k = kin('M1'); near(TRACE.zOf(k.base) - k.base.mesh.size[2] / 2, 0, 1e-4, 'the base on the table'); near(k.post.mesh.size[2], i[0], 1e-3);
  const file = JSON.parse(JSON.stringify(serialize())); assert.equal(file.hardware, 'imperial');
  // a file from before the setting, on inch posts, opens as it was saved; and back to metric
  delete file.hardware; loadProject(file); assert.equal(STATE.project.hardware, 'imperial', 'an older bench on inch posts stays imperial');
  const key = kin('M1').post.stock.key; TRACE.setLastTraceKey(null); TRACE.traceScene(); assert.equal(kin('M1').post.stock.key, key, 'and nothing of it is made again'); assert.deepEqual(lens(), i);
  STATE.project.hardware = 'metric'; TRACE.setLastTraceKey(null); TRACE.traceScene(); assert.deepEqual(lens(), m, 'metric again: the lengths it had');
  near(TRACE.zOf(byName('M1')), at[2], 1e-9);
});

test('a post cut to another length is another shape to everything that keeps a mesh by its text', async () => {
  // (a mesh's vertices are fractions of its size, so two posts of one radius have the same text: above the longest
  // stock post, where each height cuts its own, the picture and the trace used to keep the first one's)
  const { meshOf, meshMark, meshHull } = await import('../../src/core/stl.js');
  run([{ type: 'mirror', id: 'M', name: 'M1', x: 0, y: 0, angle: 135, length: 25, z: 520 }], 'metric');
  stand('M1');
  const post = byName('M1 post'), top = e => { const M = meshOf(e); let hi = -Infinity; for (let i = 2; i < M.T.length; i += 3) hi = Math.max(hi, M.T[i]); return hi; };
  assert.equal(post.stock.len, undefined, 'no stock post reaches 520 mm: one cut to fit');
  const d0 = post.mesh.data, m0 = meshMark(post.mesh), h0 = top(post), k0 = TRACE.traceKeyNow(); meshHull(post);
  byName('M1').z = 700; TRACE.traceScene();
  const p2 = byName('M1 post');
  assert.equal(p2.mesh.data, d0, 'the same text');
  assert.ok(p2.mesh.size[2] > 2 * h0 + 50, 'for a longer post');
  assert.notEqual(meshMark(p2.mesh), m0, 'its mark is another');
  near(top(p2), p2.mesh.size[2] / 2, 1e-3, 'its triangles are the longer post’s');
  assert.notEqual(TRACE.traceKeyNow(), k0, 'and the trace is another trace');
  const mount = byName('M1 mount');
  near(TRACE.zOf(mount) - mount.mesh.size[2] / 2, TRACE.zOf(p2) + top(p2), 0.01, 'the post reaches the mount');
});

test('RB-67: a stock holder’s piece suppressed stays suppressed, is not made again, and comes back in its place', async () => {
  const { holderBodies } = await import('../../src/core/holders.js');
  const M0 = { type: 'mirror', id: 'M', name: 'M1', x: 0, y: 0, angle: 45, length: 25.4, group: 'g' };
  const mounted = () => {
    run([{ type: 'source', id: 'S', name: 'Laser', x: -100, y: 0, angle: 0, wavelength: 633, rays: 1 }, M0]);
    const M = byName('M1');
    for (const b of holderBodies(M, 75, 'kin', { imperial: true })) STATE.project.elements.push(ELS.normElement(Object.assign(b, { bench: M.bench, group: 'g' })));
    TRACE.traceScene();
    return M;
  };
  const pieces = () => STATE.allParts().filter(e => e.stock), one = p => pieces().filter(e => e.stock.piece === p), at = e => [e.x, e.y, ELS.zOf ? ELS.zOf(e) : e.z || 75, e.angle || 0];
  const kinds = () => pieces().map(e => e.stock.piece).sort().join();
  mounted();
  const all = kinds();
  for (const p of all.split(',')) {
    const M = mounted(), was = one(p)[0], id = was.id, p0 = at(was);
    STATE.setSuppressed([was], true); TRACE.traceScene();
    assert.equal(kinds(), all, p + ' suppressed: no other made in its stead');
    assert.ok(!STATE.project.elements.some(e => e.id === id), p + ' is off the bench');
    // moved while it is off, it is where its holder is when it comes back
    M.x += 10; M.y -= 4; TRACE.traceScene();
    assert.equal(kinds(), all, p + ' suppressed, the optic moved');
    STATE.setSuppressed([was], false); TRACE.traceScene();
    assert.equal(kinds(), all, p + ' back');
    const p1 = at(one(p)[0]);
    assert.equal(one(p)[0].id, id);
    near(p1[0], p0[0] + 10, 1e-6, p); near(p1[1], p0[1] - 4, 1e-6, p); near(p1[2], p0[2], 1e-6, p); near(p1[3], p0[3], 1e-6, p);
  }
  // every piece of it suppressed: nothing made, the optic's settings of its holder kept
  const M = mounted(), held = JSON.stringify(M.held);
  STATE.setSuppressed(pieces(), true); TRACE.traceScene();
  assert.equal(kinds(), all); assert.equal(STATE.project.elements.filter(e => e.stock).length, 0); assert.equal(JSON.stringify(M.held), held);
  // a bench saved with the double (JEKray up to 1.1): the one on the bench stays, the suppressed one goes
  mounted();
  const post = one('post')[0];
  STATE.project.suppressed.push(Object.assign(JSON.parse(JSON.stringify(post)), { id: 'dup', suppressed: true }));
  TRACE.setLastTraceKey(null); TRACE.traceScene();
  assert.equal(kinds(), all, 'the double is gone'); assert.ok(STATE.project.elements.includes(post));
});
test('a wide beam through a mounted cube goes as it does through the cube alone: the platform under it takes nothing, nor cuts it into pieces', async () => {
  const { holderBodies } = await import('../../src/core/holders.js'), { openBench } = await import('../../headless.mjs'), { serialize } = await import('../../src/state/elements.js'), ST = await import('../../src/state/project.js');
  const bench = size => ({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, elements: [
    { type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, wavelength: 1550, gauss: true, w0: size * 0.157, width: 2, rays: 1, power: 1 },
    { type: 'cube', id: 'C', name: 'C', x: 0, y: 0, angle: 90, reflect: 10, size, group: 'g' },
    { type: 'screen', id: 'D', name: 'D', x: 100, y: 0, angle: 180, length: 60 }, { type: 'screen', id: 'V', name: 'V', x: 0, y: -100, angle: 90, length: 60 }] });
  for (const size of [12.7, 25.4]) {
    const read = async d => { const B = await openBench(d); B.trace(); return ['D', 'V'].map(n => B.screen(n).power); };
    const alone = await read(bench(size)), d = serialize();
    d.elements.push(...holderBodies(ST.project.elements.find(e => e.id === 'C'), 75, 'fixed', {}).map(b => ({ ...b, group: 'g', bench: 'b1' })));
    const held = await read(JSON.parse(JSON.stringify(d)));
    held.forEach((v, i) => assert.ok(Math.abs(v / alone[i] - 1) < 1e-4, size + ' mm, ' + 'DV'[i] + ': ' + v + ' for ' + alone[i]));
  }
});

test('a body clear of a beam is told from one in it without a map of it', async () => {
  const { meshDepth, meshEncode, meshNear } = await import('../../src/core/stl.js');
  run([body('mount', 0, 0, 20)]);
  const el = byName('mount'), L = 30; el.mesh = meshEncode(Float32Array.from(cube), 'cube.stl'); el.tip = 12; el.roll = -8;
  let clear = 0, met = 0;
  for (let i = 0; i < 60; i++) {
    const a = i * 0.7, up = 0.3 * Math.sin(i * 1.3), d = [Math.cos(a) * Math.cos(up), Math.sin(a) * Math.cos(up), Math.sin(up)], P = [8 * Math.sin(i * 2.1), 8 * Math.cos(i * 1.7), TRACE.zOf(el) + 8 * Math.sin(i * 0.9)];
    // how near the axis the map of it has it, to a pixel
    const D = meshDepth(el, P, d, L, 256); let r = Infinity;
    if (D) for (let o = 0; o < D.Z.length; o++) if (D.Z[o] < Infinity) r = Math.min(r, Math.hypot((o % 256 + 0.5) * D.px - L, (Math.floor(o / 256) + 0.5) * D.px - L));
    if (r > 1) { assert.equal(meshNear(el, P, d, r - 0.5), false, 'clear at ' + i); clear++; } else met++;
    if (D) assert.equal(meshNear(el, P, d, r + 0.01), true, 'met at ' + i);
  }
  assert.ok(clear > 8 && met > 8, clear + ' clear, ' + met + ' met');
});

// (each mount was made from nothing, its mesh and all, at each step of a sweep of an oven's temperature, and for each of two alike: half a second's hold-up of the page)
test('a mount alike in all its shape depends on is made once; anything it depends on makes another', () => {
  const O = { imperial: false }, L = q => normElement({ type: 'nlc', name: 'Crystal', x: 0, y: 0, angle: 0, temp: 25, ...q }), C = HOLD.piecesMade;
  const st = HOLD.holderStyles(L())[0][0], a = HOLD.holderBodies(L(), 100, st, O), n = C.made;
  assert.ok(a && a.length);
  const b = HOLD.holderBodies(L({ temp: 90, x: 40, angle: 30, name: 'Another' }), 100, st, O);
  assert.equal(C.made, n, 'made again for a temperature, a place and a name');
  assert.deepEqual(b.map(q => q.mesh), a.map(q => q.mesh));
  assert.ok(b.every(q => q.name.startsWith('Another ')) && b[0].angle === 30 && b[0].x !== a[0].x);
  const c = HOLD.holderBodies(L({ length: 40 }), 100, st, O), d = HOLD.holderBodies(L(), 130, st, O);
  assert.ok(C.made >= n + 2, 'a longer crystal and a higher beam are other mounts');
  assert.notDeepEqual(c.map(q => q.mesh), a.map(q => q.mesh)); assert.notDeepEqual(d.map(q => q.mesh), a.map(q => q.mesh));
});

test('whether a body stands clear of a line of light: what is kept of the last asking says what the shape says, at every width, in any order, and is asked anew once the body moves', async () => {
  const { meshClears, meshEncode, meshNear } = await import('../../src/core/stl.js');
  run([{ type: 'stl', name: 'b', x: 0, y: 0, angle: 20, mesh: meshEncode(new Float32Array(cube), 'cube') }]);
  const el = byName('b'); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ways = Array.from({ length: 40 }, () => { const t = 6.283 * rnd(), u = 0.4 * (rnd() - 0.5), c = Math.sqrt(1 - u * u); return [[30 * (rnd() - 0.5), 30 * (rnd() - 0.5), 30 * (rnd() - 0.5)], [c * Math.cos(t), c * Math.sin(t), u]]; });
  const seen = { clear: 0, near: 0 };
  const go = () => { for (let i = 0; i < 1200; i++) { const [P, d] = ways[Math.floor(rnd() * ways.length)], rho = 20 * rnd() ** 2, want = !meshNear(el, P, d, rho); assert.equal(meshClears(el, P, d, rho), want, JSON.stringify([P, d, rho])); seen[want ? 'clear' : 'near']++; } };
  go(); el.x += 9; go(); el.angle += 35; go(); el.tip = 12; go(); el.z = (el.z || 0) + 6; go(); el.scale = 1.6; go();
  assert.ok(seen.clear > 500 && seen.near > 500, 'both answers are asked for: ' + JSON.stringify(seen));
});

test('mounted optics in a larger group turn with it whole: each holder is carried round as it stands, no adjuster touched', async () => {
  const { holderBodies } = await import('../../src/core/holders.js'), { openBench } = await import('../../headless.mjs'), ST = await import('../../src/state/elements.js');
  const parts = [{ type: 'source', id: 'P', name: 'P', x: 0, y: 0, angle: 0, within: 'w', pivot: true, spin: 0, spun: 0 }];
  for (const [id, x, style] of [['M', 100, 'kin'], ['N', -90, 'fixed']]) {
    const o = ST.normElement({ type: 'mirror', id, name: id, x, y: 20, angle: 10, diameter: 25.4, group: 'g' + id, within: 'w' });
    parts.push(o, ...holderBodies(o, 75, style, {}).map((b, i) => Object.assign(b, { id: id + i, group: 'g' + id, within: 'w' })));
  }
  await openBench({ format: 'jekray', version: 1, elements: parts });
  const { project } = await import('../../src/state/project.js'), { applyHolders, applySpins, holderOf } = ST;
  applyHolders();
  const at = () => project.elements.map(e => [e.x, e.y, e.angle || 0]), was = at(), p = project.elements.find(e => e.pivot), n = project.elements.length;
  assert.ok(holderOf(project.elements.find(e => e.id === 'M')) && holderOf(project.elements.find(e => e.id === 'N')));
  for (const spin of [3, 40, 250]) {
    p.spin = spin; applySpins(); applyHolders();
    const r = spin * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), now = at();
    assert.equal(now.length, n);
    was.forEach(([x, y, a], i) => {
      if (project.elements[i] === p) return;
      const [X, Y, A] = now[i], d = ((A - a - spin) % 360 + 540) % 360 - 180;
      assert.ok(Math.hypot(X - (x * c - y * s), Y - (x * s + y * c)) < 1e-5 && Math.abs(d) < 1e-5, project.elements[i].name + ' at ' + spin + ': ' + [X, Y, A]);
    });
    assert.equal(project.elements.find(e => e.id === 'M').held.tilt, 0);
  }
});
