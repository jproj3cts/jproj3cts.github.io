/* The range a sweep starts with, from its setting and what it is set to (ui/sweeps.js sweepDefault) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
await engine();                                       // first: the page's stand-ins, then the modules in order
const { sweepDefault } = await import('../../src/ui/sweeps.js'), { fbgBand } = await import('../../src/core/fbg.js'), { loadProject } = await import('../../src/state/elements.js'), P = await import('../../src/state/project.js');
const range = (path, v) => { const s = sweepDefault(path, v); return [s.min, s.max]; };

test('a group’s Spin starts at a whole turn (US-195), wherever it is set', () => {
  assert.deepEqual(range('spin', 0), [0, 360]);
  assert.deepEqual(range('spin', 90), [0, 360]);
  assert.deepEqual(range('angle', 0), [-15, 15]);
});
test('a phase in degrees starts at one turn (US-243), whatever it is set to', () => {
  for (const path of ['phase', 'demodPhase', 'splitPhase']) for (const v of [0, 90, -30]) assert.deepEqual(range(path, v), [0, 360], path);
  assert.deepEqual(range('surfaces.0.ph.0', 0), [0, 1], 'a lens phase term is in radians');
});
test('a wavelength starts a few per cent about its value, or across the line it is set by (US-258)', () => {
  const of = (els, name, path) => { loadProject({ format: 'jekray', version: 1, elements: els }); const el = P.project.elements.find(e => e.name === name), s = sweepDefault(path, el[path], el); return [s.min, s.max]; };
  const S = nm => ({ type: 'source', name: 'S', x: 0, y: 0, wavelength: nm });
  assert.deepEqual(of([S(780.246)], 'S', 'wavelength'), [764.6, 795.9]);
  // a band-pass filter's centre, and a laser beside it: three widths either side of its band; a filter far from it: no matter
  const F = { type: 'filter', name: 'F', x: 50, y: 0, ftype: 'bandpass', centre: 633, fwhm: 1 };
  assert.deepEqual(of([F], 'F', 'centre'), [630, 636]);
  assert.deepEqual(of([S(632), F], 'S', 'wavelength'), [630, 636]);
  assert.deepEqual(of([S(638), F], 'S', 'wavelength'), [630, 638]);
  assert.deepEqual(of([S(532), F], 'S', 'wavelength'), [521.4, 542.6]);
  // a Bragg grating's own: three of its widths either side
  const G = { type: 'fcomp', kind: 'fbg', name: 'G', x: 0, y: 0, centre: 1550, len: 10, dn: 1e-4 }, [a, b] = of([G], 'G', 'centre'), w = fbgBand(P.project.elements[0]).fwhm;
  assert.ok(Math.abs(b - 1550 - 3 * w) < 0.01 && Math.abs(1550 - a - 3 * w) < 0.01, a + ' to ' + b + ', width ' + w);
  // a laser on a vapour cell's line: 6 GHz either side of it (12.2 pm at 780 nm); on another line, no matter
  const V = { type: 'cell', name: 'V', x: 50, y: 0, atom: 'Rb', line: 'D2' }, [c, d] = of([S(780.246), V], 'S', 'wavelength');
  assert.ok(Math.abs(780.246 - c - 0.01218) < 1e-4 && Math.abs(d - 780.246 - 0.01218) < 1e-4, c + ' to ' + d);
  assert.deepEqual(of([S(852), V], 'S', 'wavelength'), [835, 869]);
});
