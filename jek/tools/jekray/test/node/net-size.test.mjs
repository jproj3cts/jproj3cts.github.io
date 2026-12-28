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

test('an instrument: its case’s length and depth, its symbol scaled up into it, its ports on its front panel (an OSA’s too)', () => {
  const el = mk({ type: 'elec', kind: 'scope', name: 'S', x: 0, y: 0 }), F = elecFit(el), T = NET_SIZE.elec.scope;
  assert.ok(F.k > 5, String(F.k)); assert.equal(F.k, T.D / F.h);        // (as large as the case's depth takes)
  assert.equal(F.len, T.L); assert.equal(F.depth, T.D);
  // (its inputs along its front, right of its screen, inside its ends, leaving across the case; its probe
  // compensation output under the screen)
  for (const [i, p] of portList(el).entries()) {
    assert.ok(i === 3 ? p.x < 0 && p.x > -T.L / 2 : p.x > 0 && p.x < T.L / 2, i + ': ' + p.x); assert.equal(p.y, -T.D / 2); assert.deepEqual([p.dx, p.dy], [0, -1]);
  }
  const o = mk({ type: 'fcomp', kind: 'osa', name: 'O', x: 0, y: 0 });
  assert.equal(fcFit(o).len, NET_SIZE.fcomp.osa.L);
  // (its input on its front panel: across the case at its place along it, out at the front edge)
  const [fx, fy] = NET_SIZE.fcomp.osa.ports[0];
  assert.equal(fcPortsOf(o)[0].x, fx * NET_SIZE.fcomp.osa.L / 2);
  assert.equal(Math.abs(fcPortsOf(o)[0].y), NET_SIZE.fcomp.osa.D / 2);
});

test('a circuit block at its real size: an inline filter a 40 mm barrel, its connectors its ends; a node keeps its symbol’s', () => {
  const a = mk({ type: 'elec', kind: 'lpf', name: 'F', x: 0, y: 0 });
  assert.equal(NET_SIZE.elec.lpf.style, 'inline');
  assert.equal(elecFit(a).len, NET_SIZE.elec.lpf.L);
  assert.deepEqual(portList(a).map(p => Math.abs(p.x)), [20, 20]);
  const n = mk({ type: 'elec', kind: 'node', name: 'N', x: 0, y: 0 });
  assert.equal(NET_SIZE.elec.node, undefined); assert.equal(elecFit(n).k, 1);
});

test('every size listed is a positive body with a style the 3D view builds', () => {
  for (const [type, kinds] of Object.entries(NET_SIZE)) for (const [k, T] of Object.entries(kinds)) {
    assert.ok(T.L > 0 && T.D > 0 && T.H > 0, type + ' ' + k);
    assert.ok(['tube', 'inline', 'box', 'case', 'paddles'].includes(T.style), type + ' ' + k);
  }
  assert.ok(FC_W > 0);
});

test('every benchtop instrument is one depth, and a network part keeps its lift (its base above the table) only when set', async () => {
  const cases = Object.values(NET_SIZE).flatMap(o => Object.values(o)).filter(T => T.style === 'case');
  assert.ok(cases.length > 5 && cases.every(T => T.D === 150), 'depths ' + cases.map(T => T.D));
  const { normElement } = await import('../../src/state/elements.js');
  assert.equal(normElement({ type: 'elec', kind: 'scope', lift: 120 }).lift, 120);
  assert.equal(normElement({ type: 'fcomp', kind: 'iso', lift: 0 }).lift, undefined);
  assert.equal(normElement({ type: 'fcomp', kind: 'iso', lift: -5 }).lift, undefined);   // (clamped to the table)
  assert.equal(normElement({ type: 'mirror', lift: 50 }).lift, undefined);                 // (a free-space part has its z)
});
