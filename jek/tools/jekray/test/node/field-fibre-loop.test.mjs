/* The diffracted field through a trap's pair of lenses into a fibre (SP-131, SP-107). The light each way round the loop is the
   same by reciprocity, and the same whichever engine carries it: the round one (every part on the axis) or the 2D one (the
   pick-off cube, or a collimator a nanometre off). The 2D engine lost the ring of light that passes the lenses, off the sides
   of its grids, and read the focus on the fibre by straight lines between samples wider apart than the mode: 285 and 363 mW
   for the two ways, and a coupling of 70.7% or 90.0% by a nanometre.
   The figure: scalar plane-wave sums on a ring grid (a Hankel transform; 4800 and 5400 rings to 5 and 4.5 mm), the fibre's
   mode sent through the same rims, ideal thin lenses, the light past the 3.6 mm lenses kept: 67.6% of it couples back. Of
   1200 mW, half each way, through a 10% pick-off with bare faces that reflect nothing: 364.8 mW */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openBench, engine } from '../../headless.mjs';

const E = await engine(), { netPower } = await import('../../src/engines/fibre.js'), { field2Piece, field2Vector, popGaussian2 } = await import('../../src/engines/field2d.js'), { interpL } = await import('../../src/engines/field.js');
const demo = JSON.parse(fs.readFileSync(new URL('../../../demos/levitated-trap.jekray', import.meta.url), 'utf8'));
const loop = async change => {
  const b = JSON.parse(JSON.stringify(demo)), el = id => b.elements.find(e => e.id === id);
  b.elements = b.elements.filter(e => e.type !== 'particle'); b.light = { rays: false, envelope: false, field: true };
  el('pickoff').coat = { mode: 'custom', R: 0 }; el('pickoff').size = 12.7;           // (the figure's cube; the example's 1" one takes another 1% in its glass)
  if (change) change(b, el);
  const B = await openBench(b); B.trace();
  const net = E.TRACE.lastTrace.net, P = (w, k) => netPower(net[w].get(k), net.keys) || 0;
  return { a: P('inn', 'split#3'), b: P('inn', 'split#2'), back: P('out', 'split#0'), dark: P('out', 'split#1'), eff: ['tip-a', 'tip-b'].map(i => E.FF.fibreCoupling(E.EL.getEl(i)).eff) };
};

test('light goes round a loop the same both ways, on either field engine, and as much of it as it should', async () => {
  const on = await loop(), off = await loop((b, el) => { el('coll-b').y = 1e-6; });
  for (const [what, r] of [['on the axis', on], ['a nanometre off', off]]) {
    for (const [way, mw] of [['to A', r.a], ['to B', r.b]]) assert.ok(Math.abs(mw / 364.8 - 1) < 0.01, what + ', ' + way + ': ' + mw + ' mW of 364.8');
    assert.ok(Math.abs(r.a / r.b - 1) < 0.01, what + ': ' + r.a + ' mW one way, ' + r.b + ' the other');
    assert.ok(r.dark < 1e-3 * r.back, what + ': ' + r.dark + ' mW at the dark port of ' + r.back);
  }
  on.eff.forEach((e, i) => assert.ok(Math.abs(e / off.eff[i] - 1) < 0.02, 'coupling at tip ' + 'AB'[i] + ': ' + e + ' on the axis, ' + off.eff[i] + ' a nanometre off'));
});

test('a piece of a field at twice its samples is the field between them', () => {
  // a Gaussian a sample and a half in radius: its own series follows it, straight lines do not
  const N = 64, d = 0.01, F = field2Vector(popGaussian2(N, [0, 1], [0, 1], 1, 1e-3, 1), [1, 0, 0, 0]), w = 1.5 * d;
  F.ax = { d, z: 0, zR: 1 }; F.ay = { d, z: 0, zR: 1 };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) F.re[j * N + i] = Math.exp(-(((i - N / 2) * d) ** 2 + ((j - N / 2) * d) ** 2) / (w * w));
  const P = field2Piece(F, 0.003, -0.002, 32);
  for (const [x, y] of [[0, 0], [0.005, 0.005], [0.0121, -0.0033], [-0.017, 0.008]]) {
    const v = interpL(P, x - 0.003, y + 0.002)[0], want = Math.exp(-(x * x + y * y) / (w * w));
    assert.ok(Math.abs(v - want) < 0.012, 'at ' + x + ', ' + y + ': ' + v + ' for ' + want);
  }
});
