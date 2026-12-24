/* What a sweep does to the page beside its steps (ui/sweeps.js, ui/plots.js): the Undo step a pause is, and the frame a
   screen's map is drawn in. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine, openBench } from '../../headless.mjs';

globalThis.document = { createElement: () => ({ getContext: () => ({}) }) };   // (shared/io/pdf.js reads colours through a canvas as it loads)
// (the page's half-minute count of what is used: the test does not wait for it)
const later = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => { const t = later(f, ms, ...a); if (ms >= 30000) t.unref(); return t; };
await engine();
const SW = await import('../../src/ui/sweeps.js'), TABS = await import('../../src/ui/tabs.js'), ST = await import('../../src/state/project.js');
const { frameLight, holdScale } = await import('../../src/ui/plots.js'), { setParam } = await import('../../src/state/params.js'), { vs } = await import('../../src/ui/panel.js');

test('a sweep paused while there is something to redo leaves it to be redone (SP-286)', async () => {
  const open = async () => { await openBench({ format: 'jekray', version: 1, elements: [{ type: 'screen', id: 'D', name: 'D', x: 0, y: 0, angle: 180, length: 10, sweeps: { x: { min: 0, max: 10, freq: 0.5, phase: 0, wave: 'triangle', steps: 20 } } }] }); return ST.project.elements[0]; };
  const el = await open(), played = () => { SW.play(el, 'x'); setParam(el, 'x', 5); SW.pauseByHand(el, 'x'); };
  const n = ST.history.length; played();
  assert.equal(ST.history.length, n + 1, 'a pause is a step');
  ST.setFuture([TABS.snapshot()]); setParam(el, 'x', 0); played();
  assert.equal(ST.future.length, 1, 'what was undone can still be redone');
  assert.equal(ST.history.length, n + 1);
  ST.setFuture([]);
});

test('a playing sweep’s map is framed on its widest step, not the whole face, where its light is a dot at others (SP-285)', () => {
  const Z = {}, at = w => ({ u0: -w / 2, u1: w / 2, v0: -w / 2, v1: w / 2 }), L = 6;
  frameLight(Z, L, at(3.2)); assert.equal(Z.kx, 1, 'a quarter of the face and more, still: the whole face');
  frameLight(Z, L, at(0.1)); assert.equal(Math.round(Z.kx), 120);
  SW.playing.set('t', { id: 't', path: 'x' });
  try {
    for (const w of [0.1, 1, 3.2, 0.1]) frameLight(Z, L, at(w));
    assert.ok(Math.abs(Z.kx - 12 / 3.2) < 1e-9, 'held on the 3.2 mm of its widest step: ' + 12 / Z.kx);
    frameLight(Z, L, at(14)); assert.equal(Z.kx, 1, 'wider than the face: the face');
  } finally { SW.playing.clear(); }
  frameLight(Z, L, at(3.2)); assert.equal(Z.kx, 1, 'paused: each step’s own again');
});

test('a playing sweep’s map keeps the sweep’s peak as its scale, or has each step’s own if asked (SP-285)', () => {
  const el = { id: 'scr' };
  SW.playing.set('t', { id: 't', path: 'x' });
  try {
    assert.deepEqual([0.1, 5, 0.2].map(v => holdScale(el, 'map', v)), [0.1, 5, 5], 'the brightest it has shown');
    vs(el).ownScale = true;
    assert.deepEqual([0.1, 5, 0.2].map(v => holdScale(el, 'map', v)), [0.1, 5, 0.2]); assert.equal(holdScale(el, 'psf', 0.3), 0.3);
    assert.deepEqual([1, 3, 2].map(v => holdScale(el, 'reach', v)), [1, 3, 3], 'the axis along it, still the widest');
    vs(el).ownScale = false;
    assert.equal(holdScale(el, 'map', 0.2), 5, 'and back');
  } finally { SW.playing.clear(); }
  assert.equal(holdScale(el, 'map', 0.2), 0.2, 'paused: its own');
});
