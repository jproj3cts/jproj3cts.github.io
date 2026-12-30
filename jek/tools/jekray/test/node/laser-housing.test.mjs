/* A laser in its housing: a source whose Body is a laser head, a tunable diode laser or a HeNe tube. Its light is the
   same as a bare module's; the housing and the posts under it are opaque solids, met where they stand; each piece is a
   closed solid (so nothing is seen through and nothing leaks); its sizes are kept, held to what can be made. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const H = await import('../../src/core/laser-housing.js');
const { meshEncode } = await import('../../src/core/stl.js');
const E = await engine();
const KINDS = ['head', 'tunable', 'hene'], src = o => ({ type: 'source', id: 'S', name: 'S', x: 0, y: 0, angle: 0, wavelength: 633, power: 1, rays: 7, width: 4, gauss: true, w0: 1, ...o });
const light = { rays: true, envelope: true, field: false };
const near = o => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toFixed(9) || 0 : v)));     // (to a picometre: the last digits of a height)
const read = async els => { const B = await openBench({ format: 'jekray', version: 1, light, elements: els }); B.trace(); return id => B.arrivals(id); };

test('its settings: a kind’s usual size, held to sense, and none left on a bare module', () => {
  const n = o => E.EL.normElement(src(o));
  for (const k of KINDS) { const e = n({ body: k }), D = H.LASER_BODIES[k]; for (const q of Object.keys(D)) assert.equal(e[q], D[q], k + ' ' + q); }
  assert.equal(n({ body: 'hene' }).bodyH, undefined);
  assert.equal(n({ body: 'head', bodyH: 30, bodyB: 90 }).bodyB, 30, 'the beam leaves no higher than its top');
  assert.equal(n({ body: 'head', bodyColour: 'red' }).bodyColour, H.LASER_BODIES.head.bodyColour);
  assert.equal(n({ body: 'constructor' }).body, undefined);
  assert.equal(n({ bodyL: 99 }).bodyL, undefined, 'a module has no housing');
  assert.equal(n({ body: 'head', lamp: true, lampD: 5 }).body, undefined, 'nor a lamp');
  const e = n({ body: 'tunable', bodyText: 'DL' }); H.laserSet(e, 'hene'); assert.deepEqual([e.bodyL, e.bodyH, e.bodyText], [300, undefined, 'DL']);
  H.laserSet(e, 'module'); assert.deepEqual([e.body, e.bodyL, e.bodyColour, e.bodyText], [undefined, undefined, undefined, undefined]);
});

/* every edge of a closed solid is met once each way */
const closed = T => {
  const seen = new Map(), key = i => [T[i], T[i + 1], T[i + 2]].map(v => (Math.round(v * 1e3) || 0)).join();
  for (let i = 0; i < T.length; i += 9) { const v = [key(i), key(i + 3), key(i + 6)]; if (new Set(v).size < 3) continue; for (let j = 0; j < 3; j++) { const a = v[j], b = v[(j + 1) % 3]; seen.set(a + '|' + b, (seen.get(a + '|' + b) || 0) + 1); } }
  for (const [k, n] of seen) { const [a, b] = k.split('|'); if (seen.get(b + '|' + a) !== n) return k; }
  return true;
};
const volume = T => { let v = 0; for (let i = 0; i < T.length; i += 9) v += (T[i] * (T[i + 4] * T[i + 8] - T[i + 5] * T[i + 7]) - T[i + 1] * (T[i + 3] * T[i + 8] - T[i + 5] * T[i + 6]) + T[i + 2] * (T[i + 3] * T[i + 7] - T[i + 4] * T[i + 6])) / 6; return v; };
test('each piece is a closed solid facing outwards, behind where the light leaves, its posts down to the table', () => {
  for (const k of KINDS) for (const size of [{}, { bodyL: 30, bodyW: 8, bodyH: 8, bodyB: 4 }, { bodyL: 900, bodyW: 200, bodyH: 150, bodyB: 75 }]) {
    const e = E.EL.normElement(src({ body: k, ext: true, ...size })), st = H.laserStand(e, 200);
    for (const p of H.laserPieces(e).concat(st)) {
      assert.equal(closed(p.T), true, k); assert.ok(volume(p.T) > 0, k + ' faces outwards');
      for (let i = 0; i < p.T.length; i += 3) assert.ok(Number.isFinite(p.T[i]) && p.T[i] <= -0.29, k + ': nothing in front of its beam');
    }
    { const p = st, z = [...p.T].filter((_, i) => i % 3 === 2); assert.ok(Math.abs(Math.min(...z) + 200) < 1e-4 && Math.abs(Math.max(...z) + H.laserUnder(e)) < 1e-4); }
  }
  const e = E.EL.normElement(src({ body: 'head' })); assert.equal(H.laserStand(e, 25), null, 'on the table already');
});

test('the light it gives is a bare module’s, at any height, tipped too', async () => {
  for (const o of [{}, { z: 40, angle: 30 }, { tip: 12, angle: -50 }]) {
    const a = (o.angle || 0) * Math.PI / 180, t = (o.tip || 0) * Math.PI / 180, d = 200, det = { type: 'detector', id: 'D', name: 'D', diode: true, x: d * Math.cos(t) * Math.cos(a), y: d * Math.cos(t) * Math.sin(a), z: (o.z ?? 75) + d * Math.sin(t), angle: (o.angle || 0) + 180, length: 12 };
    const want = (await read([src(o), det]))('D'); assert.ok(want && JSON.stringify(want).length > 10);
    for (const body of KINDS) assert.deepEqual(near((await read([src({ ...o, body }), det]))('D')), near(want), body);
  }
});

test('its housing and its posts stop light that crosses them; light over the top goes by', async () => {
  // a beam across the bench at x = -60, at a height, past a laser lying along x
  const across = async (body, z, x = -60) => { const at = await read([src({ body, power: 0 }), { ...src({ id: 'B', name: 'B', x, y: -150, angle: 90, z, width: 1, w0: 0.3 }) }, { type: 'detector', id: 'D', name: 'D', diode: true, x, y: 150, z, angle: -90, length: 10 }]); return JSON.stringify(at('D')); };
  for (const body of KINDS) {
    const e = E.EL.normElement(src({ body })), over = 75 + H.laserTop(e) + 12, free = await across(undefined, over);
    assert.notEqual(await across(body, 75), free, body + ' in the way');
    assert.equal(await across(body, over), free, body + ': over the top');
  }
  const post = -Math.max(15.9, 0.14 * 120), under = await across(undefined, 25, post);
  assert.notEqual(await across('head', 25, post), under, 'a post stands in the way');
  assert.equal(await across('head', 25, -60), await across(undefined, 25, -60), 'between the posts it goes by');
});

test('a plain laser module in its holder stops light that crosses it or comes back onto it; over its top, past it, or with a chip, no body or no holder, light goes by', async () => {
  // (its holder: a piece of one, which the bench makes whole, its arm over the tube. body 'bare': the module in none)
  const screw = { type: 'stl', id: 'H', name: 'post', group: 'g', x: -30, y: 0, z: 5, angle: 0, scale: 0.5, mesh: meshEncode(H.laserPieces(E.EL.normElement(src({ width: 0 })))[0].T, 'post'), stock: { style: 'fixed', kind: 'vee', piece: 'post' } };
  const hit = async (body, o) => { const at = await read([src({ body: body === 'bare' ? undefined : body, power: 0, ...(body ? {} : { group: 'g' }) }), ...(body ? [] : [screw]), { ...src({ id: 'B', name: 'B', width: 1, w0: 0.3 }), ...o.b }, { type: 'detector', id: 'D', name: 'D', diode: true, length: 10, ...o.d }]); return JSON.stringify(at('D')); };
  const across = (z, x) => ({ b: { x, y: -150, angle: 90, z }, d: { x, y: 150, z, angle: -90 } }), back = { b: { x: 150, y: 3, angle: 180 }, d: { x: -150, y: 3, angle: 0 } };      // (3 mm aside of where its own light leaves: there it ends whatever the body)
  const free = await hit('none', across(75, -30));
  assert.notEqual(await hit(undefined, across(75, -30)), free, 'across it'); assert.equal(await hit(undefined, across(75 + 40, -30)), await hit('none', across(75 + 40, -30)), 'over it');
  assert.equal(await hit(undefined, across(75, -70)), await hit('none', across(75, -70)), 'behind it'); assert.equal(await hit(undefined, across(75, 5)), await hit('none', across(75, 5)), 'in front of it');
  assert.notEqual(await hit(undefined, back), await hit('none', back), 'back onto its front'); assert.equal(await hit('chip', across(75, -30)), free, 'a chip is a millimetre deep');
  assert.equal(await hit('bare', across(75, -30)), free, 'in no holder'); assert.equal(await hit('bare', back), await hit('none', back), 'in no holder, light back onto it');
});

test('its back is bare until it is under external control: then a BNC jack at each modulation port', async () => {
  const { portsOf } = await import('../../src/engines/fibre.js');
  for (const body of KINDS) {
    const off = E.EL.normElement(src({ body })), on = E.EL.normElement(src({ body, ext: true })), back = e => Math.min(...H.laserPieces(e).flatMap(p => [...p.T].filter((_, i) => i % 3 === 0)));
    assert.ok(Math.abs(back(off) + off.bodyL) < 1e-3, body + ': nothing sticks out behind'); assert.equal(H.laserJacks(off).length, 0); assert.equal(portsOf(off).length, 0);
    assert.deepEqual(portsOf(on).map(p => [p.name, p.x, p.y]), H.laserJacks(on).map(([x, y], i) => [['mod', 'fm'][i], x, y]));
  }
});
