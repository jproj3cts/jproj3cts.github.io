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

/* ---------- a stock holder (core/holders.js): hardware made to the optic, as bodies ---------- */
const HOLD = await import('../../src/core/holders.js'), { holderBodies, holderKind, holderPieces } = HOLD;
const { normElement } = await import('../../src/state/elements.js');
const { meshRay } = await import('../../src/core/stl.js');
const stand = name => { const o = byName(name), made = holderBodies(o, TRACE.zOf(o)); o.group = 'h' + name; for (const m of made) STATE.project.elements.push(normElement(Object.assign(m, { bench: o.bench, group: o.group }))); TRACE.traceScene(); return made; };

test('a stock holder is offered for round optics and blocks of glass, and is a ring or platform, a post and its holder', () => {
  run([{ type: 'lens', name: 'L1', x: 0, y: 0, angle: 0, f: 100, length: 25.4 }, { type: 'cube', name: 'C1', x: 80, y: 0, angle: 0 }, { type: 'source', name: 'S', x: -100, y: 0, angle: 0 }, { type: 'lens', name: 'Cy', x: 40, y: 0, angle: 0, cyl: 'plane' }]);
  assert.equal(holderKind(byName('L1')), 'ring'); assert.equal(holderKind(byName('C1')), 'platform');
  assert.equal(holderKind(byName('S')), 'vee', 'a laser is a tube, held in a V-clamp'); assert.equal(holderKind(byName('Cy')), 'ring', 'a cylinder lens goes in a rotation mount');
  assert.deepEqual(holderPieces(byName('L1'), 75).map(p => p.piece), ['mount', 'post', 'base', 'screw']);
  assert.deepEqual(holderPieces(byName('C1'), 75).map(p => p.piece), ['mount', 'post', 'base', 'screw']);
  // the base sits on the breadboard (0), and nothing of the holder is below it
  for (const n of ['L1', 'C1']) { let lo = Infinity; for (const p of holderPieces(byName(n), 75)) for (let i = 2; i < p.T.length; i += 3) lo = Math.min(lo, p.T[i]); near(lo, -75, 1e-4, n + ' reaches the breadboard'); }
  // a mirror's mount has its two adjusters as a piece of their own, steel beside the black plates
  run([{ type: 'mirror', name: 'M1', x: 0, y: 0, angle: 0, length: 25.4 }]);
  const MP = holderPieces(byName('M1'), 75);
  assert.deepEqual(MP.map(p => p.piece), ['front', 'mount', 'knobs', 'post', 'base', 'screw']); assert.notEqual(MP[2].colour, MP[1].colour);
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
  assert.ok(ring.mesh.size[1] > w0 + 20, 'a wider ring for a wider lens: ' + ring.mesh.size[1]); assert.notEqual(ring.stock.key, k0);
  assert.equal(meshRay(ring, [-50, 24, 75], [1, 0, 0], 1e-6), null, 'its bore the new glass');
  L.z = 120; TRACE.traceScene();
  assert.ok(post.mesh.size[2] > h0 + 5, 'a longer post for a higher optic'); near(TRACE.zOf(ring), 120 + 2 * (15.24 - 22.1) / 2, 1e-4, 'the mount about the optic’s height: its foot 44.2 below, its top 30.48 above, for a 50.8 mm lens');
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

test('a fixed mount holds its optic level; a kinematic one lets it tip 4 degrees, its front plate tipping with it', () => {
  const { holderStyles, KIN_TIP } = HOLD;
  run([{ type: 'mirror', name: 'M1', x: 10, y: 5, angle: 30, length: 25.4 }, { type: 'lens', name: 'L1', x: 100, y: 0, angle: 0, f: 100, diameter: 25.4 }, { type: 'waveplate', name: 'W1', x: 200, y: 0, angle: 0 }]);
  assert.deepEqual(holderStyles(byName('M1')).map(q => q[0]), ['kin', 'fixed'], 'a mirror: kinematic first');
  assert.deepEqual(holderStyles(byName('L1')).map(q => q[0]), ['fixed', 'kin']); assert.deepEqual(holderStyles(byName('W1')).map(q => q[0]), ['turn']);
  stand('M1'); stand('L1'); stand('W1');
  const M = byName('M1'), F = byName('M1 front plate'), back = byName('M1 mount'), z0 = TRACE.zOf(F), x0 = F.x, y0 = F.y, bx = back.x;
  assert.equal(F.stock.style, 'kin'); assert.ok(F.stock.ride < 0, 'the plate sits behind the face');
  M.tip = 3; TRACE.traceScene();
  near(M.tip, 3, 1e-9, 'within the adjusters’ reach'); near(F.tip, 3, 1e-9, 'the front plate tips with it'); assert.ok(!back.tip, 'the back plate does not'); near(back.x, bx, 1e-9);
  const u = F.stock.ride, t = 3 * Math.PI / 180;
  near(TRACE.zOf(F), 75 + u * Math.sin(t), 1e-5, 'about the optic’s middle: its own middle rises or falls');
  near(Math.hypot(F.x - M.x, F.y - M.y), Math.abs(u) * Math.cos(t), 1e-6);
  M.tip = 20; TRACE.traceScene();
  near(M.tip, KIN_TIP, 1e-9, 'no further than the adjusters go'); near(F.tip, KIN_TIP, 1e-9);
  M.tip = -20; M.roll = 15; TRACE.traceScene();
  near(M.tip, -KIN_TIP, 1e-9); assert.ok(!M.roll, 'and not rolled');
  delete M.tip; TRACE.traceScene();
  near(F.x, x0, 1e-6, 'level again, the plate where it was'); near(F.y, y0, 1e-6); near(TRACE.zOf(F), z0, 1e-6); assert.ok(!F.tip);
  // moved and turned, tipped: the plate still on the optic's axis behind its face
  M.x = 50; M.angle = 120; M.tip = 2; TRACE.traceScene();
  const a = 120 * Math.PI / 180, w = u * Math.cos(2 * Math.PI / 180);
  near(F.x, 50 + w * Math.cos(a), 1e-6); near(F.y, 5 + w * Math.sin(a), 1e-6); near(F.angle, 120, 1e-9);
  // a fixed lens mount: level, whatever is asked; a rotation mount: rolled freely, not tipped
  const L = byName('L1'); L.tip = 5; L.roll = 10; TRACE.traceScene();
  assert.ok(!L.tip && !L.roll, 'a fixed mount holds it level');
  const W = byName('W1'); W.tip = 5; W.roll = 30; TRACE.traceScene();
  assert.ok(!W.tip, 'a rotation mount does not tip'); near(W.roll, 30, 1e-9, 'and turns');
  // a part in no stock holder tips as ever
  run([{ type: 'mirror', name: 'M9', x: 0, y: 0, angle: 0, length: 25.4, tip: 20 }]);
  near(byName('M9').tip, 20, 1e-9);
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
    [{ type: 'lens', name: 'P', x: 0, y: 0, angle: 0, cyl: 'plane', f: 100 }, 'ring', ['turn'], ['mount', 'post', 'base', 'screw'], true],
    [{ type: 'mirror', name: 'P', x: 0, y: 0, angle: 180, retro: true, length: 25.4 }, 'ring', ['kin', 'fixed'], ['front', 'mount', 'knobs', 'post', 'base', 'screw'], false],
    [{ type: 'fibre', name: 'P', x: 0, y: 0, angle: 180 }, 'ring', ['kin', 'fixed'], ['front', 'mount', 'knobs', 'post', 'base', 'screw'], false],
    [{ type: 'mirror', name: 'P', x: 0, y: 0, angle: 135, steer: true, length: 10 }, 'post', ['fixed'], ['mount', 'post', 'base', 'screw'], false],
    [{ type: 'stop', name: 'P', x: 0, y: 0, angle: 0, aperture: 8 }, 'post', ['fixed'], ['post', 'base', 'screw'], true],
    [{ type: 'detector', name: 'P', x: 0, y: 0, angle: 180 }, 'post', ['fixed'], ['post', 'base', 'screw'], false],
    [{ type: 'chopper', name: 'P', x: 0, y: 0, angle: 0 }, 'post', ['fixed'], ['mount', 'post', 'base', 'screw'], true],
    [{ type: 'screen', name: 'P', x: 0, y: 0, angle: 180, length: 30 }, 'plate', ['fixed'], ['mount', 'knobs', 'post', 'base', 'screw'], false],
    [{ type: 'source', name: 'P', x: -100, y: 0, angle: 0, wavelength: 633, rays: 5, width: 2 }, 'vee', ['fixed', 'kin'], ['mount', 'post', 'base', 'screw'], true],
    [{ type: 'cell', name: 'P', x: 0, y: 0, angle: 0 }, 'vee', ['fixed'], ['mount', 'post', 'base', 'screw'], true],
    [{ type: 'faraday', name: 'P', x: 0, y: 0, angle: 0 }, 'vee', ['turn'], ['mount', 'post', 'base', 'screw'], true],
    [{ type: 'isolator', name: 'P', x: 0, y: 0, angle: 0 }, 'vee', ['turn'], ['mount', 'post', 'base', 'screw'], true],
    [{ type: 'aom', name: 'P', x: 0, y: 0, angle: 0 }, 'platform', ['kin', 'fixed'], ['front', 'mount', 'knobs', 'post', 'base', 'screw'], true],
    [{ type: 'eom', name: 'P', x: 0, y: 0, angle: 0 }, 'platform', ['kin', 'fixed'], ['front', 'mount', 'knobs', 'post', 'base', 'screw'], true],
    [{ type: 'cube', name: 'P', x: 0, y: 0, angle: 0 }, 'platform', ['fixed', 'kin'], ['mount', 'post', 'base', 'screw'], true],
    [{ type: 'grating', name: 'P', x: 0, y: 0, angle: 0 }, 'platform', ['fixed', 'kin'], ['mount', 'post', 'base', 'screw'], null],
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
  // none for a lamp, a spectrometer or an RF part
  run([{ type: 'source', name: 'La', x: 0, y: 0, angle: 0, lamp: true }, { type: 'spectrometer', name: 'Sp', x: 50, y: 0, angle: 180 }]);
  assert.equal(holderKind(byName('La')), null); assert.equal(holderKind(byName('Sp')), null);
});

test('a tilt platform’s top plate tips with its part about the part’s middle, the plate under it staying level', () => {
  run([{ type: 'aom', name: 'A', x: 0, y: 0, angle: 30 }]);
  const o = byName('A'), made = holderBodies(o, TRACE.zOf(o), 'kin'); o.group = 'hA';
  for (const m of made) STATE.project.elements.push(normElement(Object.assign(m, { bench: o.bench, group: o.group })));
  TRACE.traceScene();
  const top = STATE.project.elements.find(e => e.stock && e.stock.piece === 'front'), low = STATE.project.elements.find(e => e.stock && e.stock.piece === 'mount');
  assert.ok(low.z < top.z, 'the level plate is under the one that tips'); const flat = [top.x, top.y, top.z];
  TRACE.setTip(o, 10); TRACE.traceScene();
  assert.equal(o.tip, 4, 'held to the adjusters’ reach'); assert.equal(top.tip, 4); assert.ok(!low.tip, 'the lower plate stays level');
  // its middle swung about the part's own: as far from the part as before
  const d = p => Math.hypot(p[0] - o.x, p[1] - o.y, p[2] - TRACE.zOf(o));
  near(d([top.x, top.y, top.z]), d(flat), 1e-5, 'the same distance from the part');
  // saved and opened, it is the same holder
  const again = JSON.parse(JSON.stringify(serialize())); loadProject(again); TRACE.setLastTraceKey(null); TRACE.traceScene();
  const t2 = STATE.project.elements.find(e => e.stock && e.stock.piece === 'front');
  near(t2.z, top.z, 1e-6); assert.deepEqual(t2.stock, top.stock);
});

test('lifted down and back up as the 3D arrow lifts it (every piece by the same step, again and again), the holder is whole at each height', () => {
  run([{ type: 'mirror', name: 'M1', x: 0, y: 0, angle: 0, length: 25.4 }]);
  const o = byName('M1'), z0 = TRACE.zOf(o), made = holderBodies(o, z0, 'kin'); o.group = 'hM';
  for (const m of made) STATE.project.elements.push(normElement(Object.assign(m, { bench: o.bench, group: o.group })));
  TRACE.traceScene();
  const all = () => STATE.project.elements.filter(e => e.group === 'hM'), starts = all().map(e => TRACE.zOf(e));
  const whole = (zc, msg) => { const want = holderBodies(o, zc, 'kin'); for (const w of want) { const b = STATE.project.elements.find(e => e.stock && e.stock.piece === w.stock.piece); near(TRACE.zOf(b), w.z, 1e-5, msg + ': ' + w.stock.piece + ' height'); assert.equal(b.mesh.n, w.mesh.n, msg + ': ' + w.stock.piece + ' shape'); } };
  // a drag: each frame every part is put at where it started plus how far the pointer has gone, and a frame can repeat
  for (const d of [-10, -25, -25, -40, -40, -20, 0, 0, 15, 15]) {
    all().forEach((e, i) => TRACE.setZ(e, starts[i] + d)); TRACE.traceScene();
    whole(z0 + d, 'lifted by ' + d);
  }
});
