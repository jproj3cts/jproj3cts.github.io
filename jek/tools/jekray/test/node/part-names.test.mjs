/* The program's own names follow the values they state; a name someone typed does not (US-26) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench } from '../../headless.mjs';

const E = await (await import('../../headless.mjs')).engine(), { ST } = E;
//XX (await import('../../headless.mjs')).engine();
const { namedValues, nameFollowing } = await import('../../src/engines/part-names.js');
const after = async (el, change) => {
  await openBench({ format: 'jekray', version: 1, elements: [{ id: 'p', ...el }] });
  const e = ST.project.elements[0], A = namedValues(e); change(e); return nameFollowing(e.name, A, namedValues(e));
};
const src = (name, wavelength, power = 1) => ({ type: 'source', name, wavelength, power });
const lens = (name, R = 51.5, glass = 'N-BK7') => ({ type: 'lens', name, diameter: 25.4, surfaces: [{ R }, { R: -R }], gaps: [3.6], materials: [{ glass }] });

test('a wavelength: the nearest nanometre, and a laser at no line of its medium is a laser', async () => {
  assert.equal(await after(src('HeNe 633 nm', 632.8), e => { e.wavelength = 594.1; }), 'HeNe 594 nm');
  assert.equal(await after(src('HeNe 633 nm', 632.8), e => { e.wavelength = 532; }), 'Laser 532 nm');
  assert.equal(await after(src('Laser, 780 nm (probe)', 780.24373), e => { e.wavelength = 795; }), 'Laser, 795 nm (probe)');
  assert.equal(await after(src('1064 nm laser, 100 mW', 1064, 100), e => { e.power = 2000; }), '1064 nm laser, 2 W');
});
test('a focal length, a glass, a size, a form', async () => {
  assert.equal(await after(lens('f = 50 mm biconvex'), e => { for (const q of e.surfaces) q.R *= 0.6; }), 'f = 30.5 mm biconvex');
  assert.equal(await after(lens('f = 50 mm biconvex'), e => { for (const q of e.surfaces) q.R *= -1; }), 'f = -49.2 mm biconcave');
  assert.equal(await after({ type: 'prism', name: 'Prism, N-SF11', material: { glass: 'N-SF11' } }, e => { e.material = { glass: 'N-BK7' }; }), 'Prism, N-BK7');
  assert.equal(await after({ type: 'stop', name: 'Aperture stop, 12.5 mm', aperture: 12.5 }, e => { e.aperture = 5; }), 'Aperture stop, 5 mm');
  assert.equal(await after({ type: 'cell', name: 'Rb cell, 75 mm', cellLen: 75 }, e => { e.cellLen = 50; }), 'Rb cell, 50 mm');
});
test('left alone: a name in words of someone\u2019s own, a figure that is not the part\u2019s, a place, a value that did not change', async () => {
  assert.equal(await after(src('Our 633 nm laser', 633), e => { e.wavelength = 532; }), 'Our 633 nm laser');
  assert.equal(await after(src('Laser 1', 633), e => { e.wavelength = 532; }), 'Laser 1');
  assert.equal(await after({ type: 'screen', name: 'Screen, 500 mm', length: 30 }, e => { e.length = 40; }), 'Screen, 500 mm');
  assert.equal(await after({ type: 'screen', name: 'Screen at 30 mm', length: 30 }, e => { e.length = 40; }), 'Screen at 30 mm');
  assert.equal(await after({ type: 'lens', ...lens('LA1509, f 50 mm') }, e => { for (const q of e.surfaces) q.R *= 2; }), 'LA1509, f 50 mm');
  assert.equal(await after(src('HeNe 633 nm', 632.8), e => { e.power = 7; }), 'HeNe 633 nm');
  await openBench({ format: 'jekray', version: 1, elements: [{ type: 'source', name: 'X', named: true }] });
  assert.equal(ST.project.elements[0].named, true);
});
test('a kind that is a value in words: a diverging lens made to converge, a half-wave plate made a quarter\u2019s', async () => {
  assert.equal(await after(lens('Diverging lens 2', -52.2), e => { for (const q of e.surfaces) q.R *= -1; }), 'Lens 2');
  assert.equal(await after(lens('Lens', 52.2), e => { for (const q of e.surfaces) q.R *= -1; }), 'Lens');
  assert.equal(await after({ type: 'waveplate', name: 'Half-wave plate', retard: 0.5 }, e => { e.retard = 0.25; }), 'Quarter-wave plate');
  assert.equal(await after({ type: 'waveplate', name: 'Waveplate', retard: 0.25 }, e => { e.retard = 0.5; }), 'Waveplate');
});
test('a lens is named by its focal length in the light that reaches it, and keeps the name when only the light changes', async () => {
  await openBench({ format: 'jekray', version: 1, elements: [
    { type: 'source', name: 'IR', x: -60, y: 60, wavelength: 1550, width: 2 }, { type: 'source', name: 'Blue', x: -60, y: 0, wavelength: 405, width: 2 }, lens('f = 48 mm biconvex')] });
  E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
  const L = ST.project.elements[2], f = nm => E.TRACE.paraxial(L, nm).efl, A = namedValues(L);
  assert.equal(A.at, 405); assert.equal(A.f, f(405)); assert.ok(Math.abs(f(1550) - f(405)) > 1);
  L.y = 60; E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
  assert.equal(namedValues(L).at, 1550);
  assert.equal(nameFollowing(L.name, A, namedValues(L, A.at)), L.name);
});
