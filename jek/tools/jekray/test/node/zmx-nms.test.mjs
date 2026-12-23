/* The wavelength a lens file is written at (io/zmx-export.js exportNms): the bench's sources', or with none on it the one
   the lens was designed for, so a file read in and written out again keeps its own. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../src/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const ZE = await import('../../src/io/zmx-export.js');
const ZI = await import('../../src/io/zmx-import.js');

const FILE = ['VERS 190000 0 0', 'MODE SEQ', 'NAME Singlet', 'UNIT MM X W X CM MR CPMM', 'ENPD 20', 'GCAT SCHOTT', 'WAVM 1 0.5876 1', 'PWAV 1',
  'SURF 0', '  TYPE STANDARD', '  CURV 0', '  DISZ INFINITY', 'SURF 1', '  STOP', '  TYPE STANDARD', '  CURV 0.01', '  DISZ 5', '  GLAS N-BK7 0 0 1.5168 64.17', '  DIAM 12.7',
  'SURF 2', '  TYPE STANDARD', '  CURV -0.01', '  DISZ 97', '  DIAM 12.7', 'SURF 3', '  TYPE STANDARD', '  CURV 0', '  DISZ 0', '  DIAM 1', ''].join('\r\n');
const waves = t => [...t.matchAll(/^WAVM \d+ ([\d.E+-]+)/gm)].map(m => +m[1]);
loadProject({ format: 'jekray', version: 1, elements: [] });
const lens = () => ZE.zmxPart(ZI.parseZmx(FILE, 'singlet.zmx'), 'singlet.zmx', 'lens');

test('with no source on the bench, an imported lens is written at its own wavelength, its image where that puts it', () => {
  loadProject({ format: 'jekray', version: 1, elements: [lens()] });
  const els = ST.project.elements, out = ZE.zmxExport(els, ZE.exportNms(els));
  assert.deepEqual(waves(out.text), [0.5876]);
  assert.ok(Math.abs(out.bfl - ZE.zmxExport(els, [587.6]).bfl) < 1e-9 && Math.abs(out.bfl - ZE.zmxExport(els, [633]).bfl) > 0.1);
});
test('with a source, at the source\u2019s; with neither, at the bench\u2019s usual one', () => {
  loadProject({ format: 'jekray', version: 1, elements: [lens(), { type: 'source', id: 's', name: 's', x: -50, y: 0, wavelength: 1064 }] });
  assert.deepEqual(ZE.exportNms([ST.project.elements[0]]), [1064]);
  const plain = lens(); delete plain.design;
  loadProject({ format: 'jekray', version: 1, elements: [plain] });
  assert.deepEqual(ZE.exportNms(ST.project.elements), [633]);
});
