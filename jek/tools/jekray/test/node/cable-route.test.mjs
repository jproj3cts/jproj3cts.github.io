/* Cables and fibres that nobody has routed go round the parts (core/cable-route.js): clear where a way is, their own curve
   where they need none or there is none, straight out of their ports, in smooth joined pieces; a hand-made route is never
   touched, and no light, power or delay changes with a route. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cableFoot, cableHits, cableMinds, cableNodes, cableOver, cableRound } from '../../src/core/cable-route.js';
const rect = (x, y, w, h, a = 0) => cableFoot([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], x, y, a * Math.PI / 180);
const curve = (a, b) => { const t = Math.max(6, 0.4 * Math.hypot(b.x - a.x, b.y - a.y)); return [[[a.x, a.y], [a.x + a.dx * t, a.y + a.dy * t], [b.x + b.dx * t, b.y + b.dy * t], [b.x, b.y]]]; };
const at = (C, t) => { const u = 1 - t; return [0, 1].map(k => u * u * u * C[0][k] + 3 * u * u * t * C[1][k] + 3 * u * t * t * C[2][k] + t * t * t * C[3][k]); };
const dir = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
const same = (p, q, e = 1e-6) => assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < e, p + ' and ' + q);
/* joined end to end, no kink at a joint, out of each port the way it points */
const sound = (segs, a, b) => {
  same(segs[0][0], [a.x, a.y]); same(segs[segs.length - 1][3], [b.x, b.y]);
  for (let i = 1; i < segs.length; i++) { same(segs[i - 1][3], segs[i][0]); same(dir(segs[i - 1][2], segs[i - 1][3]), dir(segs[i][0], segs[i][1]), 1e-3); }
  if (a.dx || a.dy) same(dir(segs[0][0], segs[0][1]), [a.dx, a.dy], 1e-6);
  const L = segs[segs.length - 1]; if (b.dx || b.dy) same(dir(L[3], L[2]), [b.dx, b.dy], 1e-6);
};

test('a curve clear of the parts is not a hit; one through a part is, and the way found round it is clear', () => {
  const a = { x: 0, y: 0, dx: 1, dy: 0 }, b = { x: 300, y: 0, dx: -1, dy: 0 }, off = rect(150, 60, 40, 60), on = rect(150, 5, 40, 60);
  assert.equal(cableHits(curve(a, b), [off]).length, 0); assert.equal(cableHits(curve(a, b), [on]).length, 1);
  const way = cableRound(a, b, [on, off]);
  sound(way, a, b); assert.equal(cableHits(way, [on, off]).length, 0);
  // (the short way: under the part, which stands a little above the line)
  assert.ok(way.flatMap(C => [0, 0.5, 1].map(t => at(C, t)[1])).every(y => y < 1 && y > -60));
});

test('an instrument’s cable from its front to something behind it goes round its case, not through it', () => {
  for (const turn of [0, 30, 90, 200]) {
    const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180), w = (x, y) => [x * c - y * s, x * s + y * c];
    const [ax, ay] = w(80, -75), [bx, by] = w(0, 250), a = { x: ax, y: ay, dx: s, dy: -c }, b = { x: bx, y: by, dx: 1, dy: 0 }, box = rect(0, 0, 260, 150, turn);
    assert.equal(cableHits(curve(a, b), [box]).length, 1);
    const way = cableRound(a, b, [box], { lead: [33, 10] });
    sound(way, a, b); assert.equal(cableHits(way, [box]).length, 0);
    // (its plug's length straight out first)
    const d = Math.hypot(way[0][3][0] - a.x, way[0][3][1] - a.y); assert.ok(d >= 32.9, 'straight for ' + d);
  }
});

test('a port over its own mount’s base leaves it once; a cable that comes back over it counts as through it', () => {
  const base = rect(0, 0, 25, 58), a = { x: 0, y: 5, dx: -1, dy: 0 }, away = { x: -200, y: 5, dx: 1, dy: 0 }, back = { x: 200, y: 5, dx: -1, dy: 0 };
  assert.ok(cableOver(base, [0, 5])); assert.equal(cableHits(curve(a, away), [base]).length, 0); assert.equal(cableHits(curve(a, back), [base]).length, 1);
  const way = cableRound(a, back, [base]); sound(way, a, back); assert.equal(cableHits(way, [base]).length, 0);
});

test('through a row of posts and bases to a joint with no direction', () => {
  const feet = [-60, 0, 60, 120].flatMap(y => [rect(100, y, 25, 58), rect(100, y, 12, 12), rect(180, y + 25, 25, 58)]);
  const a = { x: 0, y: 0, dx: 1, dy: 0 }, b = { x: 300, y: 10, dx: 0, dy: 0 }, way = cableRound(a, b, feet);
  sound(way, a, b); assert.equal(cableHits(way, feet).length, 0);
});

test('no way: a port shut in gives none', () => {
  const walls = [rect(0, 40, 100, 10), rect(0, -40, 100, 10), rect(45, 0, 10, 100), rect(-45, 0, 10, 100)];
  assert.equal(cableRound({ x: 0, y: 0, dx: 1, dy: 0 }, { x: 300, y: 0, dx: -1, dy: 0 }, walls), null);
});

test('cables going the same way lie side by side, and a route taken up by hand has the same shape', () => {
  const a = { x: 0, y: 0, dx: 1, dy: 0 }, b = { x: 300, y: 0, dx: -1, dy: 0 }, on = rect(150, 0, 40, 60);
  const reach = wide => Math.max(...cableRound(a, b, [on], { wide }).flatMap(C => [0, 0.25, 0.5, 0.75, 1].map(t => Math.abs(at(C, t)[1]))));
  assert.ok(reach(2.5) - reach(0) > 1.5);
  const way = cableRound(a, b, [on]), N = cableNodes(way), P = [[a.x, a.y], ...N.path.map(n => [n.x, n.y]), [b.x, b.y]];
  assert.equal(N.path.length, way.length - 1);
  way.forEach((C, i) => {
    same(C[1], i ? [P[i][0] + N.path[i - 1].h2[0], P[i][1] + N.path[i - 1].h2[1]] : [a.x + a.dx * N.ta, a.y + a.dy * N.ta], 1e-9);
    same(C[2], i < way.length - 1 ? [P[i + 1][0] + N.path[i].h1[0], P[i + 1][1] + N.path[i].h1[1]] : [b.x + b.dx * N.tb, b.y + b.dy * N.tb], 1e-9);
  });
});

test('a way is still the way while the parts it minds are: one moved elsewhere changes nothing, one it passes does', () => {
  const key = L => L.map(o => ({ ...o, k: [o.x, o.y, o.c, o.s, o.hx, o.hy].join() }));
  const a = { x: 0, y: 0, dx: 1, dy: 0 }, b = { x: 300, y: 0, dx: -1, dy: 0 }, set = (x, y, far) => key([rect(150, 0, 40, 60), rect(x, y, 20, 20), rect(far, 300, 50, 50)]);
  const F0 = set(150, 100, 0), way = cableRound(a, b, F0), was = new Set([...way.past].map(o => o.k)), minds = cableMinds(way, F0, was);
  const side = way.run.some(p => p[1] > 5) ? 1 : -1, F1 = set(150, 100, 40), F2 = set(90, side * 30, 0);
  assert.equal(cableMinds(way, F1, was), minds); assert.deepEqual(cableRound(a, b, F1).map(C => [...C]), way.map(C => [...C]));
  assert.notEqual(cableMinds(way, F2, was), minds);
});

test('random benches: every way found is clear and sound, in a fraction of a millisecond', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let found = 0, asked = 0; const t0 = performance.now();
  for (let k = 0; k < 300; k++) {
    const feet = Array.from({ length: 40 }, () => rect(rnd() * 900, rnd() * 600, 10 + rnd() * 70, 10 + rnd() * 60, rnd() * 360));
    const port = () => { for (;;) { const x = rnd() * 900, y = rnd() * 600, t = rnd() * 2 * Math.PI; if (!feet.some(o => cableOver(o, [x, y]))) return { x, y, dx: Math.cos(t), dy: Math.sin(t) }; } };
    const a = port(), b = port(); if (!cableHits(curve(a, b), feet).length) continue;
    asked++; const way = cableRound(a, b, feet); if (!way) continue;
    found++; sound(way, a, b); assert.equal(cableHits(way, feet).length, 0);
  }
  console.log('ways found ' + found + ' of ' + asked + ', ' + ((performance.now() - t0) / asked).toFixed(2) + ' ms each');
  assert.ok(found > 0.8 * asked, found + ' of ' + asked);
});

test('a route changes nothing that is worked out: a fibre’s light is the same whichever way it is laid', async () => {
  const { engine } = await import('../../headless.mjs'), E = await engine(), { fibreNet } = await import('../../src/engines/fibre.js');
  const read = f => {
    E.EL.loadProject({ format: 'jekray', version: 1, elements: [{ type: 'fcomp', kind: 'laser', id: 'l', name: 'L', x: 0, y: 0 }, { type: 'fcomp', kind: 'pd', id: 'p', name: 'P', x: 500, y: 200 }],
      fibres: [{ id: 'f', a: ['l', 0], b: ['p', 0], len: 3, loss: 200, bendR: 12, turns: 2, ...f }] });
    const net = fibreNet(); return JSON.stringify([...net.out].map(([k, m]) => [k, [...m]]));
  };
  const plain = read({}); assert.ok(plain.length > 20);
  assert.equal(read({ path: [{ x: 50, y: 400, h1: [-20, 0], h2: [20, 0] }], ta: 30, tb: 90 }), plain); assert.equal(read({ route: 'square' }), plain);
});

test('a reel of fibre lies clear of the parts and the other reels, off its fibre’s way where that has no room', async () => {
  const { cableFoot, reelSpot, runToReel } = await import('../../src/core/cable-route.js');
  const box = (x, y, w, d) => cableFoot([[-w / 2, -d / 2], [w / 2, d / 2]], x, y, 0);
  const away = (x, y, w, d, q) => Math.hypot(Math.max(0, Math.abs(q.x - x) - w / 2), Math.max(0, Math.abs(q.y - y) - d / 2));
  const run = [[-200, 0], [-100, 0], [0, 0], [100, 0], [200, 0]];
  // open table: the middle of the way, and the way as it was
  const open = reelSpot(run, 45, []); assert.ok(Math.hypot(open.x, open.y) < 1e-9); assert.equal(runToReel(run, open), run);
  // room further along it: on the way still
  const along = reelSpot(run, 45, [box(40, 0, 60, 60)]); assert.ok(Math.abs(along.y) < 1e-9 && away(40, 0, 60, 60, along) >= 45 + 12);
  // two boxes with less than its width between them: off the way, clear of both, and the way comes to it with its ends where they were
  const two = [box(-150, 0, 200, 120), box(150, 0, 200, 120)], off = reelSpot(run, 110, two);
  for (const x of [-150, 150]) assert.ok(away(x, 0, 200, 120, off) >= 110 + 12 - 1e-9, 'clear of the box at ' + x + ': ' + away(x, 0, 200, 120, off));
  const to = runToReel(run, off); assert.deepEqual([to[0], to[4]], [run[0], run[4]]);
  assert.ok(Math.min(...to.map(p => Math.hypot(p[0] - off.x, p[1] - off.y))) < 60, 'the fibre reaches it');
  // a second reel on the same way keeps off the first
  const second = reelSpot(run, 45, [], [{ x: open.x, y: open.y, r: 45 }]); assert.ok(Math.hypot(second.x - open.x, second.y - open.y) >= 90 + 12 - 1e-9);
});
