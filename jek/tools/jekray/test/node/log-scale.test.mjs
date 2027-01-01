/* Display › Field intensity on a logarithmic scale: a weak beam is as bright on the bench as its power is on that scale.
   Its strength was laid over its picture as it is, so 60 dB brought up a beam's faint edges and left a reflection 22 dB
   down as dark as before */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();
let last = null;
globalThis.ImageData = class { constructor(w, h) { this.data = new Uint8ClampedArray(4 * w * h); this.width = w; this.height = h; last = this; } };
const { POP_ROWS, popGroups, popRun, popSources } = await import('../../src/engines/beam-tree.js');
const { popSliceImage, popSlices } = await import('../../src/engines/volume.js');

const peak = (lin, gs, dec, pw, b) => { popSliceImage(lin, gs, [255, 0, 0], dec, pw, b); let m = 0; for (let i = 3; i < last.data.length; i += 4) m = Math.max(m, last.data[i]); return m / 255; };

test('a reflection 0.7% as strong is drawn as bright as it stands on the scale', async () => {
  await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true, scale: 'log60' }, minPower: 1e-9, elements: [
    { type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 633, gauss: true, w0: 1, width: 2, rays: 3, power: 5, pol: 's' },
    { type: 'cube', id: 'B', name: 'B', x: 0, y: 0, angle: 0, size: 25.4, reflect: 0.7 },
    { type: 'screen', id: 'T', name: 'T', x: 60, y: 0, angle: 180, length: 25, absorb: true }] });
  E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
  const G = popGroups(popRun(E.TRACE.lastTrace.beams, popSources()).segs); popSlices(G);
  const D = G.map(g => g.lead).filter(sg => sg.draw), main = D.reduce((a, sg) => (sg.draw.bright > a.draw.bright ? sg : a)), weak = D.reduce((a, sg) => (sg.draw.bright < a.draw.bright ? sg : a));
  assert.ok(weak.draw.bright < 0.02 && weak.draw.bright > 1e-4, 'a weak beam: ' + weak.draw.bright);
  const show = (sg, dec) => peak(sg.draw.lin, sg.draw.gs, dec, sg.draw.pw, sg.draw.bright);
  assert.ok(show(main, 6) > 0.98);
  for (const dec of [3, 6]) assert.ok(Math.abs(show(weak, dec) - (1 + Math.log10(weak.draw.bright) / dec)) < 0.02, dec * 10 + ' dB: ' + show(weak, dec));
  // the linear scale as it was: the picture whole, the beam's strength laid over it, never less than 0.04
  assert.ok(show(weak, 0) > 0.98); assert.equal(weak.draw.alpha, Math.max(0.04, weak.draw.bright));
});
test('a dark port stays dark, and light below the scale keeps a trace', () => {
  const lin = new Float32Array(POP_ROWS).fill(1), gs = new Float32Array([0.03]);
  assert.ok(peak(lin, gs, 6, new Float32Array([0])) <= 0.041, 'its floor is no light');
  assert.ok(Math.abs(peak(lin, gs, 3, new Float32Array([1e-5])) - 0.04) < 0.003);
  assert.ok(Math.abs(peak(lin, gs, 0, new Float32Array([0])) - 0.03) < 0.003, 'the linear scale as it was');
});
