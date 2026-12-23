/* Why a part is dark, in words (US-111, US-120): no source, every source at 0 mW, or the light meeting its back or its
   edge. A part the light does reach, or misses for another reason, is told neither. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench } from '../../headless.mjs';

const { ST } = await (await import('../../headless.mjs')).engine();
const { darkLine, missedSide, noSource } = await import('../../src/engines/dark.js');
const S = (o = {}) => ({ type: 'source', id: 's', name: 'S', x: -50, y: 0, angle: 0, gauss: true, w0: 1, width: 2, rays: 5, ...o });
const side = async (part, src = {}, light = { envelope: true }, more = []) => { const B = await openBench({ format: 'jekray', version: 1, light, elements: [...(src ? [S(src)] : []), ...more, { id: 'd', name: 'D', x: 20, y: 0, length: 10, ...part }] }); B.trace(); return missedSide(ST.project.elements.find(e => e.id === 'd')); };
const LIGHTS = [{ rays: true, envelope: false, field: false }, { envelope: true }];

test('light from behind and along the face, in Rays and as beams', async () => {
  for (const light of LIGHTS) for (const part of [{ type: 'screen' }, { type: 'detector' }, { type: 'detector', diode: true }]) {
    const at = angle => side({ ...part, angle }, {}, light), n = JSON.stringify([light, part]);
    assert.equal(await at(0), 'back', n); assert.equal(await at(30), 'back', n);
    assert.equal(await at(90), 'edge', n); assert.equal(await at(-90), 'edge', n);
    assert.equal(await at(180), '', n); assert.equal(await at(150), '', n);
  }
  assert.equal(await side({ type: 'screen', angle: 0 }, { gauss: false }, LIGHTS[0]), 'back', 'a fan of rays alone');
});
test('light that goes by, above it, stopped before it, or on another tab is neither', async () => {
  assert.equal(await side({ type: 'screen', angle: 0, y: 30 }), '');
  assert.equal(await side({ type: 'screen', angle: 0, z: 100 }), '');
  assert.equal(await side({ type: 'screen', angle: 0 }, {}, undefined, [{ type: 'screen', id: 'w', name: 'W', x: 0, y: 0, angle: 180, length: 20 }]), '');
});
test('a fold: the screen dropped edge-on in the folded beam says so', async () => {
  const m = { type: 'mirror', id: 'm', name: 'M', x: 20, y: 0, angle: 135, length: 25 };
  assert.equal(await side({ type: 'screen', angle: 180, y: 11 }, {}, undefined, [m]), 'edge');
  assert.equal(await side({ type: 'screen', angle: -90, y: 11 }, {}, undefined, [m]), '');
  assert.equal(await side({ type: 'screen', angle: 90, y: 11 }, {}, undefined, [m]), 'back');
});
test('no source on the bench, and sources at 0 mW', async () => {
  const says = async els => { await openBench({ format: 'jekray', version: 1, elements: els }); return noSource(); };
  const D = { type: 'screen', id: 'd', name: 'D', x: 20, y: 0, angle: 180 };
  assert.equal(await says([D]), 'there is no source on the bench');
  assert.equal(await says([S({ suppressed: true }), D]), 'the source is suppressed');
  assert.equal(await says([S({ power: 0 }), D]), 'the source is at 0 mW');
  assert.equal(await says([S({ power: 0 }), S({ id: 't', name: 'T', power: 0 }), D]), 'every source is at 0 mW');
  assert.equal(await says([S({ power: 0 }), S({ id: 't', name: 'T' }), D]), '');
  assert.equal(await says([{ type: 'fcomp', kind: 'laser', id: 'l', name: 'L', x: 0, y: 0 }, D]), '');
  await openBench({ format: 'jekray', version: 1, elements: [D] });
  assert.equal(darkLine(ST.project.elements[0]), 'No light: there is no source on the bench');
});
