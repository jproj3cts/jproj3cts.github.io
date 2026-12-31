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
/* A resonant cavity's end mirror (TB-72): 240 to 260 mm was 37 000 of its lines */
test('a mirror at the end of a resonant cavity starts at three widths of its line either side, any other as before', async () => {
  const { findCavities } = await import('../../src/engines/cavity.js'), T = await import('../../src/engines/trace.js'), C = 299792458e3;
  const cavity = (R, turn = 0) => {
    const at = (x, y) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)], a = turn * 180 / Math.PI, put = (x, o) => ({ x: at(x, 0)[0], y: at(x, 0)[1], angle: (o.angle || 0) + a, ...o, ...{ angle: (o.angle || 0) + a } });
    loadProject({ format: 'jekray', version: 1, light: { envelope: true }, elements: [{ type: 'source', id: 'S', name: 'S', gauss: true, w0: 0.3, wavelength: 1064, ...put(-100, { angle: 0 }) },
      { type: 'mirror', id: 'I', name: 'I', length: 20, reflect: R, ...put(0, { angle: 180 }) }, { type: 'mirror', id: 'E', name: 'E', length: 20, reflect: R, R: 500, ...put(250.000233, { angle: 180 }) }] });
    T.traceScene(); return P.project.elements.find(e => e.id === 'E');
  };
  const of = (el, path) => { const s = sweepDefault(path, el[path], el); return [s.min, s.max]; };
  // R = 0.99 a mirror: finesse pi sqrt(R) / (1 - R); a line's width in length, half a wavelength over it
  const F = Math.PI * Math.sqrt(0.99) / 0.01, w = 1064e-6 / 2 / F, E = cavity(99), [a, b] = of(E, 'x');
  assert.ok(Math.abs((b - a) / 2 - 3 * w) < 0.02 * 3 * w, (b - a) / 2 + ' for ' + 3 * w); assert.ok(Math.abs((a + b) / 2 - 250.000233) < 0.05 * w, 'about where it stands');
  // the same by the cavity's own figures: what moves its line by its width
  const c = findCavities()[0]; assert.ok(Math.abs((b - a) / 6 / 250 - c.linewidth / (C / 1064e-6)) < 0.03 * w / 250, 'by its linewidth');
  assert.deepEqual(of(E, 'y'), [-10, 10], 'along its face');
  // turned by 60 degrees, a move along x is half of one along the light
  const G = cavity(99, Math.PI / 3), [p, q] = of(G, 'x'), [r, s] = of(G, 'y');
  assert.ok(Math.abs((q - p) / 2 / (3 * w) - 2) < 0.02 && Math.abs((s - r) / 2 / (3 * w) - 2 / Math.sqrt(3)) < 0.02, (q - p) + ', ' + (s - r));
  // lines too broad to tell apart, and a mirror in no cavity: as before
  const D = cavity(30); assert.deepEqual(of(D, 'x'), [240, 260]);
  P.project.elements = P.project.elements.filter(e => e.id !== 'I'); T.traceScene(); assert.deepEqual(of(D, 'x'), [240, 260]);
});

/* An interferometer's mirror (visit D54S): -105 to -75 degrees was of no use there */
test('a mirror\u2019s Angle starts 0.05\u00b0 either way: a few fringes across a beam; other parts, its Tip and an RF bench\u2019s mirror as before', () => {
  const of = (o, nm, path = 'angle') => { loadProject({ format: 'jekray', version: 1, elements: [{ type: 'source', name: 'S', x: -50, y: 0, wavelength: nm, ...(nm > 1e5 ? { mmw: {} } : {}) }, { type: 'mirror', name: 'P', x: 0, y: 0, angle: -90, ...o }] }); const el = P.project.elements.find(e => e.name === 'P'), s = sweepDefault(path, el[path] || 0, el); return [s.min, s.max]; };
  assert.deepEqual(of({}, 633), [-90.05, -89.95]);
  assert.deepEqual(of({ angle: 135.1234 }, 633), [135.0734, 135.1734]);
  assert.deepEqual(of({ type: 'screen' }, 633), [-105, -75]);
  assert.deepEqual(of({}, 633, 'tip'), [-5, 5]);
  assert.deepEqual(of({}, 1.25e7), [-105, -75]);
});
