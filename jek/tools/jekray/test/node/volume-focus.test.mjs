/* The 3D field's maps (SP-117). A map is 41 points across, as wide as the light: spread evenly, a focus of a micron with stray
   light millimetres wide round it stood in one cell of 146 µm, and the cut carried 3950 W for a beam of 0.6 W. The points
   are packed towards the axis as each cut asks, so every cut carries its light's power */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openBench, engine } from '../../headless.mjs';

const E = await engine(), BT = await import('../../src/engines/beam-tree.js'), VOL = await import('../../src/engines/volume.js');
const { popStats2 } = await import('../../src/engines/field2d.js'), { popStats } = await import('../../src/engines/field.js');
const volumes = async b => {
  b.light = { rays: false, envelope: false, field: true };
  const B = await openBench(b); B.trace();
  const R = BT.popRun(E.TRACE.lastTrace.beams, E.EL.allSources().filter(E.EL.beamOn));
  return { R, V: VOL.volData(R.segs, E.ST.project.tab, null) };
};
const demo = name => JSON.parse(fs.readFileSync(new URL('../../../demos/' + name + '.jekray', import.meta.url), 'utf8'));
// where a map's points stand across cut j, and the power through it, W, read by straight lines between them
const places = (s, j) => { const k = s.pack ? s.pack[j] : 0; return Array.from({ length: s.M }, (_, i) => { const x = 2 * i / (s.M - 1) - 1; return s.rmax[j] * (k > 0 ? Math.sinh(k * x) / Math.sinh(k) : x); }); };
const through = (s, j) => {
  const M = s.M, X = places(s, j), w = X.map((_, i) => 0.5 * (X[Math.min(M - 1, i + 1)] - X[Math.max(0, i - 1)])); let p = 0;
  for (let q = 0; q < M; q++) for (let i = 0; i < M; i++) p += s.I[(j * M + q) * M + i] * w[q] * w[i];
  return p;
};

test('every cut through a trap\u2019s tight focus carries the light\u2019s power, stray light round it and all', async () => {
  const { V } = await volumes(demo('levitated-trap'));
  // the light between the two lenses, each way: the strong segments there
  const mid = V.segs.filter(s => s.two && Math.abs(s.o[0]) < 3 && s.tb > 5 && s.cw > 0.1);
  assert.ok(mid.length >= 2, 'the focus each way: ' + mid.length);
  for (const s of mid) {
    const p = [...s.ts].map((_, j) => through(s, j)), at = p[0];
    // (it shares the way with a few per cent of light that went past the lens, which adds to it as a field)
    p.forEach((v, j) => assert.ok(Math.abs(v / at - 1) < 0.08, 'segment ' + s.i + ', ' + s.ts[j].toFixed(3) + ' mm on: ' + v + ' W against ' + at));
    assert.ok(at > 0.9 * s.cw && at < 1.15 * s.cw, 'of its beam\u2019s ' + s.cw + ' W: ' + at);
  }
});

test('the light is drawn as wide on one side of a lens as on the other', async () => {
  const { V } = await volumes(demo('levitated-trap'));
  // each way, the segment that ends at a lens of the trap and the one that starts there: how far out the light is held
  let n = 0;
  for (const a of V.segs) for (const b of V.segs) {
    if (!a.two || !b.two || a.cw < 0.1 || b.cw < 0.1 || a.e[0] * b.e[0] < 0.9 || Math.abs(Math.abs(b.o[0]) - 2.97) > 0.1) continue;
    if (Math.abs(a.o[0] + a.e[0] * a.tb - b.o[0]) > 0.01) continue;
    const ra = a.rmax[a.ts.length - 1], rb = b.rmax[0]; n++;
    assert.ok(Math.abs(rb / ra - 1) < 0.15, 'at x = ' + b.o[0].toFixed(2) + ': ' + ra + ' mm before, ' + rb + ' after');
  }
  assert.ok(n >= 3, 'faces met: ' + n);
});

test('light finer than a map\u2019s points keeps its power: two slits, a line focus', async () => {
  for (const name of ['youngs-double-slit', 'optical-differentiator']) {
    const { R, V } = await volumes(demo(name));
    let n = 0;
    for (const s of V.segs.filter(q => q.two && !q.coh)) {
      const g = R.segs.find(q => q.i === s.i), want = s.cw;
      assert.ok(Math.abs((g.eng === '2d' ? popStats2(g.F0) : popStats(g.F0)).power) > 0);
      for (let j = 0; j < s.ts.length; j++) { n++; assert.ok(Math.abs(through(s, j) / want - 1) < 0.03, name + ', segment ' + s.i + ', ' + s.ts[j] + ' mm on: ' + through(s, j) + ' W of ' + want); }
    }
    assert.ok(n > 10, name + ': ' + n + ' cuts');
  }
});

test('the light along a line of sight through a packed map is its power over its width', async () => {
  // side-on through the middle of a round spot far narrower than the map: 2P / (w root(2 pi)), W/mm
  const M = 41, R = 2, w = 0.01, k = 6, X = places({ M, rmax: [R], pack: [k] }, 0), I = new Float32Array(2 * M * M);
  for (let j = 0; j < 2; j++) for (let q = 0; q < M; q++) for (let p = 0; p < M; p++) I[(j * M + q) * M + p] = 2 / (Math.PI * w * w) * Math.exp(-2 * (X[p] ** 2 + X[q] ** 2) / (w * w));
  const s = { two: true, M, ts: Float32Array.from([0, 10]), ta: 0, tb: 10, rmax: Float32Array.from([R, R]), pack: Float32Array.from([k, k]), I, peak: I.reduce((a, v) => Math.max(a, v), 0), o: [0, 0, 0], e: [1, 0, 0], n: [0, 1, 0] };
  const want = 2 / (w * Math.sqrt(2 * Math.PI)), r = VOL.volRay(s, [0, -20, 5], [0, 1, 0], null);
  assert.ok(Math.abs(r.L / want - 1) < 0.06, 'marched: ' + r.L + ' of ' + want);
  assert.ok(Math.abs(VOL.volDispLine({ segs: [s] }) / want - 1) < 0.06, 'the key\u2019s: ' + VOL.volDispLine({ segs: [s] }));
});
