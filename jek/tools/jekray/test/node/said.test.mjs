/* What a playing sweep and a scan call things: words worked out from figures. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';

await engine();

test('a sweep drawn at under a step a second says how long a step is, not 1 a second', async () => {
  const { sweepSkipsSaid } = await import('../../src/ui/sweeps-window.js');
  assert.match(sweepSkipsSaid(0.4, 24)[0], /^Playing at about 2\.5 s a step, where it asks for 24 steps a second/); assert.match(sweepSkipsSaid(0.4, 24)[1], /2\.5 s/);
  assert.match(sweepSkipsSaid(0, 24)[0], /under a step a second/);
  assert.match(sweepSkipsSaid(6.2, 24)[0], /^Playing at about 6 of the 24 steps a second/);
});

const bench = async (elements, m) => { const { openBench } = await import('../../headless.mjs'), E = await engine(), B = await openBench({ format: 'jekray', version: 1, elements }); E.EL.setLightMode(m); B.trace(); return id => E.ST.project.elements.find(e => e.id === id); };
const laser = o => ({ id: 'S', type: 'source', name: 'S', x: -100, y: 0, angle: 0, wavelength: 633, power: 1, w0: 1, gauss: true, ...o });
const mirror = (id, x, angle, o) => ({ id, type: 'mirror', name: id, x, y: 0, angle, length: 25, ...o });

test('light that builds up in a cavity is said as so many times what is sent, not as thousands of per cent', async () => {
  const { lightShare } = await import('../../src/ui/readouts.js'), { partHeadline } = await import('../../src/ui/optimise.js');
  const by = await bench([laser(), mirror('A', -50, 0, { reflect: 97 }), mirror('B', 0, 180, { reflect: 99.9 }), { id: 'C', type: 'screen', name: 'C', x: -150, y: 60, angle: 0, length: 20 }], 'gauss');
  assert.match(partHeadline(by('B')), /[\d.]+ times the light, built up in the cavity/);
  assert.equal(lightShare(by('B'), 6592.3, 'what its sources emit'), '65.92 times what its sources emit, built up in the cavity');
  assert.equal(lightShare(by('B'), 47.391, '', ' arriving'), '47.39% arriving'); assert.equal(lightShare(by('C'), 47.391, 'the light'), '47.39% of the light');
});

test('a film crossed there and back says the beams that meet it from behind, and a mirror met once none', async () => {
  const { behindRow } = await import('../../src/ui/readouts.js');
  const by = await bench([laser({ pol: 'p' }), mirror('P', 0, 180, { reflect: 10 }), mirror('M', 60, 180)], 'gauss');
  const [[name, says]] = behindRow(by('P'));
  assert.equal(name, 'Beams from behind'); assert.match(says, /^\d+, not in the figures here$/);
  assert.deepEqual(behindRow(by('M')), []);
});
