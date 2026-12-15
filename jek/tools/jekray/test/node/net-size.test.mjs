/* Fibre components and instruments at their real size (core/net-size.js): their ports at the body's ends, their
   footprint the body's (or the symbol's where that is larger), the symbol scaled to fill a large case and kept at its
   size on a slim part; kinds without a size unchanged; the size changes nothing in what the network does. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
const E = await engine();
const { fcFit, fcPortsOf, FC_W } = await import('../../src/engines/fibre.js');
const { elecFit, portList } = await import('../../src/engines/elec.js');
const { NET_SIZE, PIGTAIL } = await import('../../src/core/net-size.js');
const mk = o => { E.EL.loadProject({ format: 'jekray', version: 1, elements: [o] }); return E.ST.project.elements[0]; };

test('a fused coupler: a 55 mm tube, its ports a pigtail beyond each end, its symbol at its own size', () => {
  const el = mk({ type: 'fcomp', kind: 'coupler', name: 'C', x: 0, y: 0 }), F = fcFit(el), P = fcPortsOf(el);
  assert.equal(F.k, 1);
  assert.equal(F.len, NET_SIZE.fcomp.coupler.L + 2 * PIGTAIL);
  for (const p of P) assert.equal(Math.abs(p.x), F.len / 2);
  // the two ports on a side as far apart as on the schematic symbol (the fibres leave the tube's end side by side)
  assert.equal(Math.abs(P[0].y - P[1].y), 4.5);
});

test('an instrument: its case’s length and depth, its symbol scaled up into it, its ports on its sides (an OSA’s on its front)', () => {
  const el = mk({ type: 'elec', kind: 'scope', name: 'S', x: 0, y: 0 }), F = elecFit(el), T = NET_SIZE.elec.scope;
  assert.ok(F.k > 10, String(F.k));
  assert.equal(F.len, T.L); assert.equal(F.depth, T.D);
  for (const p of portList(el)) assert.equal(Math.abs(p.x), T.L / 2);
  const o = mk({ type: 'fcomp', kind: 'osa', name: 'O', x: 0, y: 0 });
  assert.equal(fcFit(o).len, NET_SIZE.fcomp.osa.L);
  // (its input on its front panel: across the case at its place along it, out at the front edge)
  const [fx, fy] = NET_SIZE.fcomp.osa.ports[0];
  assert.equal(fcPortsOf(o)[0].x, fx * NET_SIZE.fcomp.osa.L / 2);
  assert.equal(Math.abs(fcPortsOf(o)[0].y), NET_SIZE.fcomp.osa.D / 2);
});

test('a kind without a real size keeps its symbol’s: a circuit block, a node', () => {
  const a = mk({ type: 'elec', kind: 'lpf', name: 'F', x: 0, y: 0 });
  assert.equal(elecFit(a).k, 1); assert.equal(elecFit(a).len, 14);
  assert.deepEqual(portList(a).map(p => Math.abs(p.x)), [7, 7]);
});

test('every size listed is a positive body with a style the 3D view builds', () => {
  for (const [type, kinds] of Object.entries(NET_SIZE)) for (const [k, T] of Object.entries(kinds)) {
    assert.ok(T.L > 0 && T.D > 0 && T.H > 0, type + ' ' + k);
    assert.ok(['tube', 'box', 'case', 'paddles'].includes(T.style), type + ' ' + k);
  }
  assert.ok(FC_W > 0);
});
