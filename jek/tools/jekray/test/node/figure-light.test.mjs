// The wavelength a panel's figures are given at: the light on the bench (figureNms).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { benchNms, figureNms, loadProject } = await import('../../src/state/elements.js');

test('on a bench lit from fibres alone a part\u2019s figures are at the fibre laser\u2019s wavelength; a source on the bench comes first', () => {
  const B = JSON.parse(readFileSync(new URL('../../../demos/levitated-trap.jekray', import.meta.url)));
  loadProject(B);
  assert.deepEqual(figureNms(), [1550]);
  assert.deepEqual(benchNms(), [633], 'what the engine works out is left as it was');
  loadProject({ ...B, elements: [...B.elements, { id: 'src', type: 'source', name: 'S', x: 0, y: 500, wavelength: 780 }] });
  assert.deepEqual(figureNms(), [780]);
  loadProject({ ...B, elements: [], fibres: [] });
  assert.deepEqual(figureNms(), [633]);
});
