/* Gaussian beams cut by an edge still interfere (SP-130). The light round a Sagnac loop goes the same way both ways round, so
   a 50:50 coupler sends all that comes back out of the port it went in by, whatever is lost on the way: reciprocity. Each
   way's clipped beam had a name of its own, so the two added as powers and half came out of each port */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openBench, engine } from '../../headless.mjs';

const E = await engine(), { netPower } = await import('../../src/engines/fibre.js');
const demo = JSON.parse(fs.readFileSync(new URL('../../../demos/levitated-trap.jekray', import.meta.url), 'utf8'));
demo.elements = demo.elements.filter(e => e.type !== 'particle');
const loop = async change => {
  const b = JSON.parse(JSON.stringify(demo)); b.light = { rays: false, envelope: true, field: false };
  const el = id => b.elements.find(e => e.id === id); if (change) change(b, el);
  const B = await openBench(b); B.trace();
  const net = E.TRACE.lastTrace.net, P = k => netPower(net.out.get(k), net.keys) || 0;
  return { back: P('split#0'), dark: P('split#1') };
};
const iris = (x, aperture, y = 0) => ({ type: 'stop', id: 'I', name: 'I', x, y, angle: 0, shape: 'iris', aperture, outer: 20 });

test('a clipped Sagnac loop sends next to nothing to its dark port, as an unclipped one does', async () => {
  const wide = (b, el) => { for (const id of ['obj-a', 'obj-b', 'coll-a', 'coll-b']) el(id).length = 10; };
  const open = await loop(wide);
  assert.ok(open.back > 900 && open.dark < 1e-6 * open.back, 'unclipped: ' + JSON.stringify(open));
  // cut by the lenses' own rims, by an iris on one side of the loop, by one off the axis
  for (const [what, change] of [['the lenses\u2019 rims', null], ['an iris', (b, el) => { wide(b, el); b.elements.push(iris(-40, 2.5)); }], ['an iris off the axis', (b, el) => { wide(b, el); b.elements.push(iris(-40, 3, 0.6)); }]]) {
    const r = await loop(change);
    assert.ok(r.back > 100 && r.back < 0.95 * open.back, what + ' cuts it: ' + r.back);
    assert.ok(r.dark < 0.01 * r.back, what + ': ' + r.dark + ' mW at the dark port, ' + r.back + ' back');
  }
});

// a laser cut by an iris, split and brought together again: one port dark, the other with all of it
const mz = (els, at = 40) => ({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, fibres: [], elements: [
  { type: 'source', id: 'S', name: 'S', x: -80, y: 0, angle: 0, wavelength: 633, power: 1, w0: 1, z0: 0, gauss: true },
  { type: 'cube', id: 'P', name: 'P', x: 0, y: 0, angle: 0, size: 20, mode: 'npbs', reflect: 50, coat: { mode: 'custom', R: 0 } },
  { type: 'mirror', id: 'M1', name: 'M1', x: 0, y: 60, angle: -45, length: 25.4, reflect: 100 }, { type: 'mirror', id: 'M2', name: 'M2', x: 80, y: 0, angle: 135, length: 25.4, reflect: 100 },
  { type: 'cube', id: 'Q', name: 'Q', x: 80, y: 60, angle: 0, size: 20, mode: 'npbs', reflect: 50, coat: { mode: 'custom', R: 0 } },
  { type: 'detector', id: 'D1', name: 'D1', x: 130, y: 60, angle: 180, length: 20 }, { type: 'detector', id: 'D2', name: 'D2', x: 80, y: 110, angle: -90, length: 20 }, ...els] });
test('an interferometer behind an iris has the fringes it has without one', async () => {
  for (const els of [[], [iris(-40, 1.6)]]) {
    const B = await openBench(mz(els)), sweep = [];
    for (let i = 0; i <= 8; i++) { B.set('M1', 'y', 60 + i * 633e-6 / 16); sweep.push([B.detector('D1').mw, B.detector('D2').mw]); }
    const lo = Math.min(...sweep.map(s => s[0])), hi = Math.max(...sweep.map(s => s[0]));
    assert.ok((hi - lo) / (hi + lo) > 0.97, (els.length ? 'with' : 'without') + ' an iris: ' + lo + ' to ' + hi);
    const tot = els.length ? 1 - Math.exp(-2 * 0.64 / (1 + (40 * 633e-6 / Math.PI) ** 2)) : 1;
    for (const [a, b] of sweep) assert.ok(Math.abs(a + b - tot) < 0.02, 'the two ports hold it all: ' + (a + b) + ' vs ' + tot);
  }
});
test('a loop turned in a cube, its beams\u2019 tails off the cube\u2019s faces, sends next to nothing to its dark port', async () => {
  // each way comes into the cube by the face the other leaves it by, so each is cut at a face of its own
  const b = JSON.parse(fs.readFileSync(new URL('../../../demos/split-laser.jekray', import.meta.url), 'utf8')); b.light = { rays: false, envelope: true, field: false };
  const B = await openBench(b); B.trace();
  const net = E.TRACE.lastTrace.net, P = k => netPower(net.out.get(k), net.keys) || 0, back = P('Splitter#0'), dark = P('Splitter#1');
  assert.ok(back > 1.5e-4 && dark < 0.01 * back, dark + ' mW at the dark port, ' + back + ' back');
});
