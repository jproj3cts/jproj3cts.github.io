/* Physics regressions: what a stop takes out of a Gaussian beam stays taken (US-306). Its shadow goes on with the beam, turned
   and mirrored by the parts on the way and turned over past a focus, and each later stop or detector takes its share of the
   light that is left: the same as rays weighed as the beam's light is. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();                                       // first: the page's stand-ins, then the modules in order
const { detectorReading } = await import('../../src/engines/fibre-face.js');
const { blockedPct } = await import('../../src/engines/pd-cavity.js');

const W = 2, source = { type: 'source', id: 's', name: 'S', x: -75, y: 0, angle: 0, wavelength: 633, pol: 's', power: 1, width: 10 };
const beam = { ...source, gauss: true, w0: W, z0: 75 }, fan = { ...source, gauss: false, rays: 61, raysSet: true, pattern: 'hex' };
async function open(elements, rays, o) {
  const B = await openBench({ format: 'jekray', version: 1, light: { rays, envelope: !rays, field: false }, ...o, elements });
  B.trace();
  return id => E.ST.project.elements.find(e => e.id === id);
}
const iris = (id, x, y, angle, aperture = 3) => ({ type: 'stop', id, name: id, x, y, angle, aperture });
const knife = (id, x, y, angle, offset, side = 1, o = {}) => ({ type: 'stop', id, name: id, x, y, angle, shape: 'knife', offset, side, ...o });
const mirror = (id, x, y, angle, o) => ({ type: 'mirror', id, name: id, x, y, angle, length: 25.4, reflect: 100, ...o });
const detector = (x, y, angle, length) => ({ type: 'detector', id: 'd', name: 'D', x, y, angle, length });

test('the second of two equal irises stops nothing', async () => {
  const el = await open([beam, iris('a', -40, 0, 0), iris('b', 0, 0, 0), detector(60, 0, 180, 20)]);
  const through = 1 - Math.exp(-2 * 1.5 ** 2 / W ** 2);
  assert.ok(Math.abs(blockedPct(el('a')) / 100 - (1 - through)) < 1e-3);
  assert.ok(blockedPct(el('b')) < 1e-3, 'the second stops ' + blockedPct(el('b')) + '%');
  assert.ok(Math.abs(detectorReading(el('d')).mw - through) < 1e-3);
});
test('nor past two mirrors, and a detector there reads the light once', async () => {
  // (the visit's bench: the diffracted field has 0.6565 mW)
  const parts = [{ ...beam, y: -25 }, mirror('m1', -25, -25, 135), iris('a', -25, 0, 90), mirror('m2', -25, 25, -45), detector(25, 25, 180, 3.6)];
  const through = 1 - Math.exp(-2 * 1.5 ** 2 / W ** 2);
  for (const list of [parts, [...parts, iris('b', 0, 25, 0)]]) {
    const el = await open(list), sum = detectorReading(el('d')).mw + (blockedPct(el('a')) + (list === parts ? 0 : blockedPct(el('b')))) / 100;
    assert.ok(Math.abs(detectorReading(el('d')).mw - through) < 0.003, 'the detector reads ' + detectorReading(el('d')).mw);
    assert.ok(sum < 1 + 1e-3, 'the shares add to ' + sum);
  }
});
/* the light that reaches the bench's last screen: from the beam, and from a fan of rays each weighed as the beam's light is
   where it set out */
const at = (id, x, y, angle, o) => ({ type: 'screen', id, name: id, x, y, angle, length: 100, ...o });
let weight = null;
async function both(parts, tol = 0.035) {
  if (!weight) {
    await open([fan, at('q', 0, 0, 180)], true);
    weight = new Map(); let all = 0;
    for (const h of E.TRACE.lastTrace.screens.q) if (!h.chief) { const v = Math.exp(-2 * (h.y * h.y + (h.z || 0) ** 2) / W ** 2) * h.w; weight.set(h.id, v); all += v; }
    for (const [k, v] of weight) weight.set(k, v / all);
  }
  await open([beam, ...parts], false);
  const g = E.TRACE.lastTrace.beams.filter(b => b.endEl === 'q').reduce((a, b) => a + b.w, 0);
  await open([fan, ...parts], true);
  const r = (E.TRACE.lastTrace.screens.q || []).reduce((a, h) => a + (h.chief ? 0 : weight.get(h.id) * h.w), 0);
  assert.ok(Math.abs(g - r) < tol, `${g} in the beam, ${r} in rays`);
  return g;
}
test('a shadow is mirrored and turned with the beam', async () => {
  // half the beam cut away, then a second edge from either side after one mirror, or two
  const a = knife('a', -50, 0, 0, 0.3), m = mirror('m', 0, 0, 135);
  const one = [];
  for (const side of [1, -1]) one.push(await both([a, m, knife('b', 0, 40, 90, 0.3 * side, side), at('q', 0, 80, -90)]));
  assert.ok(Math.abs(one[0] - one[1]) > 0.2, 'the side tells: ' + one);
  for (const side of [1, -1]) await both([a, m, mirror('m2', 0, 40, -45), knife('b', 40, 40, 0, 0.5, side), at('q', 80, 40, 180)]);
});
test('and out of the plane, by a mirror that is tipped', async () => {
  const rad = Math.PI / 180, n = [Math.cos(170 * rad) * Math.cos(10 * rad), Math.sin(170 * rad) * Math.cos(10 * rad), Math.sin(-10 * rad)], d = [1 - 2 * n[0] * n[0], -2 * n[0] * n[1], -2 * n[0] * n[2]];
  const square = { angle: Math.atan2(d[1], d[0]) / rad, tip: Math.asin(d[2]) / rad }, on = s => ({ x: s * d[0], y: s * d[1], z: 75 + s * d[2] });
  for (const roll of [0, 90]) for (const side of [1, -1]) await both([knife('a', -50, 0, 0, 0.3, 1, { roll }), mirror('m', 0, 0, 170, { tip: -10 }), knife('b', 0, 0, 0, 0.2, side, { ...square, ...on(60) }), at('q', 0, 0, 0, { angle: square.angle + 180, tip: -square.tip, ...on(90), length: 30 })]);
});
test('it is turned over past a focus, and comes back upright from a corner cube', async () => {
  const lens = { type: 'lens', id: 'l', name: 'L', x: -30, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] };
  for (const x of [0, 40]) for (const side of [1, -1]) await both([knife('a', -50, 0, 0, 0.3), lens, knife('b', x, 0, 0, 0, side), at('q', 60, 0, 180)]);
  for (const side of [1, -1]) await both([knife('a', -50, 0, 0, 0.4), { type: 'mirror', id: 'm', name: 'M', x: 0, y: 6, angle: 180, retro: true, length: 25.4 }, knife('b', -30, 12, 0, 0.4, side, { outer: 10 }), at('q', -60, 12, 0, { length: 10 })]);
});
test('a graded mask\u2019s light is judged as the mask left it', async () => {
  // an amplitude exp(-r^2 / 2) leaves a third of the beam, narrower: a 2 mm iris behind takes exp(-1.5) of that third
  const mask = { type: 'mask', id: 'a', name: 'A', x: -50, y: 0, angle: 0, length: 25.4, amp: 'exp(-r^2/2)' };
  for (const list of [[mask, iris('b', 0, 0, 0, 2)], [mask, mirror('m', 0, 0, 135), iris('b', 0, 30, 90, 2)]]) {
    const el = await open([beam, ...list, list.length > 2 ? detector(0, 60, -90, 20) : detector(60, 0, 180, 20)]);
    assert.ok(Math.abs(blockedPct(el('b')) - 100 * Math.exp(-1.5) / 3) < 0.05, 'the iris stops ' + blockedPct(el('b')) + '%');
    assert.ok(Math.abs(detectorReading(el('d')).mw - (1 - Math.exp(-1.5)) / 3) < 2e-3, 'the detector reads ' + detectorReading(el('d')).mw);
  }
});
test('light that comes round a loop is cut each time round', async () => {
  // a ring of four mirrors, light let in by the first: each time round it loses what the iris takes of a whole beam
  await open([{ ...beam, x: -80 }, mirror('i', 0, 0, 45, { reflect: 80 }), iris('a', 30, 0, 0, 4), mirror('e', 60, 0, 135), mirror('c', 60, 40, 225), mirror('b', 0, 40, 315)], false, { minPower: 0.001 });
  const B = E.TRACE.lastTrace.beams, took = B.filter(b => b.ev && b.ev.kind === 'iris').map(b => b.w / B[b.parent].w);
  assert.ok(took.length > 4, took.length + ' times round');
  for (const s of took.slice(0, 5)) assert.ok(Math.abs(s - (1 - Math.exp(-2))) < 0.01, 'the iris lets ' + s + ' through');
});
