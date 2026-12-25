/* Beams of several colours along one path, as 2D draws their envelopes (ui/render.js beamMates, mixAlpha). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';

// (a colour read back from a canvas's fill as it was given: shared/io/pdf.js cssColour, loaded before the engine's stand-ins)
globalThis.document = { createElement: () => ({ getContext: () => ({ fillStyle: '' }) }) };
await import('../../../shared/io/pdf.js');
await engine();
const { beamMates, mixAlpha, mixColour } = await import('../../src/ui/render.js');
const beam = (colour, share, at) => ({ at: at || [0, 0, 100, 0, 5, 5], colour, share, hole: 0 });
/* the strength laid on the bench by a list drawn in its order, each at its own alpha (source over) */
const laid = (all, A) => all.reduce((a, q) => { const k = mixAlpha(all, q, A); return a * (1 - k) + k; }, 0);

test('colours along one path come out as their mix by power, whatever the order they are drawn in (SP-289)', () => {
  const three = [beam('#ff0000', 0.5), beam('#00ff00', 0.25), beam('#0000ff', 0.25)];
  for (const list of [three, three.slice().reverse()]) {
    const G = beamMates(list).get(list[0]);
    assert.equal(G.all.length, 3); assert.ok(Math.abs(G.total - 1) < 1e-12);
    assert.equal(mixColour(G.all), 'rgb(255,128,128)', 'red twice the others, at the full of its hue');
    assert.ok(Math.abs(laid(G.all, 0.22) - 0.22) < 1e-12, 'as strong as one beam of their power');
  }
});

test('beams that run back along the path, spread by their colour or apart from it (SP-289)', () => {
  const a = beam('#ff0000', 0.5, [0, 0, 100, 0, 5, 9]), back = beam('#00ff00', 0.5, [100.4, 0, 0, 0.3, 6, 5]);
  assert.equal(beamMates([a, back]).get(a).all.length, 2, 'the other way along it');
  for (const at of [[0, 0, 100, 3, 5, 9], [0, 0, 100, 0, 5, 30], [0, 0, 60, 0, 5, 9]]) assert.equal(beamMates([a, beam('#00ff00', 0.5, at)]).size, 0, 'not one path: ' + at);
  assert.equal(beamMates([a, beam('#ff0000', 0.5)]).size, 0, 'one colour is drawn as ever');
});
