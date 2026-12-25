// The bench's own light (benchNms): what a part's figures are given at, and what a coating or a mod's plate is designed for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine } from '../../headless.mjs';
await engine();
const { benchNms, loadProject } = await import('../../src/state/elements.js'), ST = await import('../../src/state/project.js');
const { setCoating } = await import('../../src/ui/panels.js');

test('on a bench lit from fibres alone its light is the fibre lasers\u2019; a source on the bench comes first', () => {
  const B = JSON.parse(readFileSync(new URL('../../../demos/levitated-trap.jekray', import.meta.url)));
  loadProject(B);
  assert.deepEqual(benchNms(), [1550]);
  loadProject({ ...B, elements: [...B.elements, { id: 'src', type: 'source', name: 'S', x: 0, y: 500, wavelength: 780 }] });
  assert.deepEqual(benchNms(), [780]);
  loadProject({ ...B, elements: [], fibres: [] });
  assert.deepEqual(benchNms(), [633]);
});

test('a new Dielectric HR coating is a band about the fibre laser\u2019s light (SP-177)', () => {
  loadProject({ format: 'jekray', version: 1, elements: [{ id: 'F', type: 'fcomp', kind: 'laser', name: 'F', x: 0, y: 0, wavelength: 1550 }, { id: 'M', type: 'mirror', name: 'M', x: 50, y: 0, angle: 180, length: 25 }] });
  const el = ST.project.elements.find(e => e.id === 'M');
  setCoating(el, el, 'hr');
  assert.ok(el.coat.lo < 1550 && el.coat.hi > 1550 && el.coat.lo > 1200, JSON.stringify(el.coat));
});
