/* A fibre's mode field diameter typed: the NA that gives its core that mode, by the fit the engine uses (US-132) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';

await engine();
const { fibreMode, naForMode } = await import('../../src/engines/fibre-face.js');

test('the NA found gives the mode asked for, over the cores and wavelengths fibres come in', () => {
  for (const [core, mfd, nm] of [[8.2, 10.4, 1550], [8.2, 9.2, 1310], [4.4, 5, 850], [3.5, 4.3, 633], [6, 6.2, 1064]]) {
    const q = naForMode(core, mfd, nm);
    assert.ok(q.na > 0.05 && q.na < 0.25, core + ' µm, ' + mfd + ' µm: NA ' + q.na);
    assert.ok(Math.abs(2e3 * fibreMode(core, q.na, nm).w / mfd - 1) < 1e-5);
  }
});
test('a mode the core cannot hold gives the narrowest or the widest it can', () => {
  const s = naForMode(8.2, 2, 1550), w = naForMode(3, 80, 1550);
  assert.ok(!s.na && s.least > 5 && s.least < 8.2, 'least ' + s.least);
  assert.ok(!w.na && w.most > 30 && w.most < 80, 'most ' + w.most);
  assert.ok(naForMode(8.2, s.least * 1.001, 1550).na > 0.85);
});
