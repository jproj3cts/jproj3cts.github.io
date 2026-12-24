/* The bench's field is the field of the tab on show: of its own sources and any whose light reaches it from another tab.
   A sweep playing on one tab had another tab's field worked out again at every step, so that it never finished, and a
   source on a fine grid on another tab held up every change on this one (ui/heavy.js, engines/beam-tree.js popSources). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();
const BT = await import('../../src/engines/beam-tree.js'), TABS = await import('../../src/state/tabs.js'), { popDiffraction, popScreenPrep } = await import('../../src/engines/diffraction.js');
const source = (id, bench, y, more) => Object.assign({ type: 'source', id, name: id, bench, x: -60, y, angle: 0, wavelength: 633, gauss: true, w0: 1, popN: 128 }, more);
const lens = (id, bench, y) => ({ type: 'lens', id, name: id, bench, x: 0, y, angle: 0, diameter: 25.4, f: 100, ideal: true });
const bench = (tab, more = [], rest = {}) => ({ format: 'jekray', version: 1, light: { field: true, envelope: false, rays: false }, tab,
  benches: ['b1', 'b2', 'b3'].map(id => ({ id, name: id })), elements: [source('S1', 'b1', 0), lens('L1', 'b1', 0), source('S2', 'b2', 0), lens('L2', 'b2', 0), ...more], ...rest });
const key = B => { B.trace(); return BT.popKeyOf(E.TRACE.lastTrace.beams, BT.popSources()); };
const ids = () => BT.popSources().map(e => e.id).sort().join();

test('what is swept or set on another tab leaves this tab\u2019s field as it is', async () => {
  const B = await openBench(bench('b1')), k0 = key(B);
  assert.equal(ids(), 'S1');
  B.set('L2', 'x', 7);
  assert.equal(key(B), k0, 'a lens moved on tab 2');
  E.EL.getEl('S2').popN = 1024;
  assert.equal(key(B), k0, 'tab 2\u2019s source on 1024 grid points');
  B.set('L1', 'x', 7);
  assert.notEqual(key(B), k0, 'a lens moved on this tab');
  E.ST.project.tab = 'b2'; B.trace();
  assert.equal(ids(), 'S2', 'tab 2 on show: its own');
});

test('light that comes over a link plane from another tab is in the field, the same light', async () => {
  const links = [{ type: 'link', id: 'A', name: 'A', bench: 'b2', x: 80, y: 0, angle: 0, length: 25, pair: 'P' }, { type: 'link', id: 'Z', name: 'Z', bench: 'b1', x: -40, y: 40, angle: 0, length: 25, pair: 'P' },
    { type: 'screen', id: 'D', name: 'D', bench: 'b1', x: 40, y: 40, angle: 180, length: 20 }];
  const B = await openBench(bench('b1', links)), k0 = key(B);
  assert.equal(ids(), 'S1,S2');
  assert.deepEqual([...TABS.tabsJoined()].sort(), ['b1', 'b2'], 'tab 3 is joined to neither');
  const beams = E.TRACE.lastTrace.beams, sum = (R, of) => R.segs.filter(g => g.b.bench === 'b1' && g.b.src === of).map(g => [g.i, g.eng, ...Array.from(g.F0.re || g.F0.reP || []).slice(0, 40)]);
  const all = BT.popRun(beams, E.EL.allSources().filter(e => e.gauss), {}), mine = BT.popRun(beams, BT.popSources(), {});
  assert.ok(sum(mine, 'S2').some(g => g.length > 10), 'tab 2\u2019s laser has a field on this tab');
  assert.deepEqual(sum(mine, 'S2'), sum(all, 'S2'));
  B.set('L2', 'x', 7);
  assert.notEqual(key(B), k0, 'and what changes it on tab 2 changes the field here');
  const scr = E.EL.getEl('D'), J = popScreenPrep(scr), D = popDiffraction(scr, BT.popRun(E.TRACE.lastTrace.beams, J.srcs, { keep: J.keep }));
  assert.ok(D && D.wRms > 0 || D && D.power > 0, 'the screen reads it');
  // the light stopped short of the link: none now, but it could come (a sweep that lets it by has its field worked out ahead)
  E.EL.getEl('A').y = 60; B.trace();
  assert.equal(ids(), 'S1');
  assert.equal(BT.popSourcesJoined().map(e => e.id).sort().join(), 'S1,S2');
});

test('light carried to this tab in a fibre from another is in the field', async () => {
  const net = [{ type: 'fcomp', id: 'F', name: 'Laser', bench: 'b3', x: 0, y: -200, angle: 0, kind: 'laser', nm: 1550, power: 10 },
    { type: 'fibre', id: 'T', name: 'Tip', bench: 'b1', x: 0, y: 60, angle: 0, length: 6, core: 4.4, na: 0.12, coll: 11, popN: 128 }];
  const B = await openBench(bench('b1', net, { fibres: [{ id: 'f', a: ['F', 0], b: ['T', 0], len: 1 }] })); B.trace();
  assert.match(ids(), /T~/, ids());
  assert.ok(TABS.tabsJoined().has('b3'));
});
