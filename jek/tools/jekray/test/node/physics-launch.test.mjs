/* What a source sends out, and what the bench counts of it: nothing at 0 mW, the power floor as a share of each launch,
   the light drawn up to what stops it, and the Bench panel's count of straight legs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
const E = await engine();                                       // first: the page's stand-ins, then the modules in order
const PC = await import('../../src/engines/pd-cavity.js');
const FF = await import('../../src/engines/fibre-face.js');
const SS = await import('../../src/engines/screen-stats.js');
const RO = await import('../../src/ui/readouts.js');

function open(model, elements, more) {
  E.EL.loadProject(JSON.parse(JSON.stringify({ format: 'jekray', version: 1, light: { rays: model === 'rays', envelope: model === 'gauss', field: model === 'field' }, elements, ...more })));
  E.TRACE.setLastTraceKey(null); E.TRACE.traceScene(); PC.popScreenCache.clear();
  return { el: id => E.ST.project.elements.find(e => e.id === id), T: E.TRACE.lastTrace };
}
const near = (got, want, rel, msg) => assert.ok(Math.abs(got - want) <= rel * Math.abs(want), msg + ': ' + got + ', ' + want + ' expected');
const laser = o => ({ type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 632.8, width: 4, gauss: true, w0: 2, popN: 128, popSet: true, pol: 'p', rays: 9, power: 1, ...o });
const screen = o => ({ type: 'screen', id: 'C', name: 'C', x: 60, y: 0, angle: 180, length: 25.4, ...o });
const plate = { type: 'prism', shape: 'window', id: 'W', name: 'W', x: 0, y: 0, angle: 0, size: 25, thickness: 5, material: { glass: 'custom', n: 1.51509 } };
const bench = () => Object.fromEntries(RO.benchReadout()[0]);

test('a source at 0 mW sends no light, in any light model', () => {
  for (const model of ['rays', 'gauss', 'field']) for (const over of [{}, { pol: 'none' }, { lamp: true, gauss: false }, { tau: 100 }]) {
    const { el, T } = open(model, [laser({ power: 0, ...over }), screen()]), st = SS.screenStats(el('C'));
    assert.equal(T.rays.length + T.beams.length, 0, model + ' ' + JSON.stringify(over) + ': nothing drawn');
    assert.ok(!st || st.empty, 'nothing on the screen');
    if (model === 'field') assert.equal(PC.diffraction(el('C')), null, 'and no field');
  }
  // a second source beside it still shines, all of its light its own
  near(SS.screenStats(open('rays', [laser({ power: 0 }), laser({ id: 'S2', name: 'S2', y: 5, power: 2 }), screen()]).el('C')).powerPct, 100, 1e-9, 'the lit one');
});

test('the power floor is a share of each launch: an unpolarised laser goes where a polarised one does', () => {
  // two faces of a clear glass of N-BK7's index, 1.5151 at 632.8 nm, pass ((1 - R)^2) with R = ((n - 1) / (n + 1))^2: 91.8 %
  const R = (0.51509 / 2.51509) ** 2, want = 100 * (1 - R) ** 2;
  for (const pol of ['p', 'none']) for (const minPower of [10, 47, 50]) {
    near(SS.screenStats(open('rays', [laser({ pol }), plate, screen()], { minPower }).el('C')).powerPct, want, 1e-4, pol + ' at a floor of ' + minPower + ' %');
  }
  // and at the highest floor, 50 %, a grey mask that passes 0.72^2 = 51.8 % lets both by, one of 0.7^2 = 49 % neither
  const grey = amp => ({ type: 'mask', id: 'M', name: 'M', x: 0, y: 0, angle: 0, length: 25.4, amp, delay: '0' }), on = (pol, amp) => SS.screenStats(open('rays', [laser({ pol }), grey(amp), screen()], { minPower: 50 }).el('C'));
  for (const pol of ['p', 'none']) { near(on(pol, '0.72').powerPct, 51.84, 1e-6, pol); const st = on(pol, '0.7'); assert.ok(!st || st.empty, pol + ': below the floor'); }
});

test('rays that a mask or a crossed polariser stops are drawn up to it, with the power they come with', () => {
  const slits = { type: 'mask', id: 'M', name: 'M', x: 0, y: 0, angle: 0, length: 25.4, amp: '(abs(abs(x)-0.25)<0.025)', delay: '0' };
  const wall = { type: 'polariser', id: 'M', name: 'M', x: 0, y: 0, angle: 0, length: 25.4, axis: 90 };
  for (const part of [slits, wall]) {
    const { T } = open('rays', [laser({ rays: 21 }), part, screen()]);
    const upTo = T.rays.filter(r => Math.abs(r.pts[0] + 60) < 1e-6);
    assert.equal(upTo.length, 21, part.type + ': every ray leaves the source');
    for (const r of upTo) { near(r.w, 1, 1e-9, 'its power'); assert.ok(r.pts[r.pts.length - 2] > -1e-3, 'and reaches the ' + part.type); }
  }
});

test('the Bench panel counts straight legs, and at the limit only the light that was stopped there', () => {
  const mirror = { type: 'mirror', id: 'F', name: 'F', x: 0, y: 0, angle: 135, length: 25.4, reflect: 100 }, up = screen({ x: 0, y: 40, angle: 270 });
  open('rays', [laser(), mirror, up]);
  assert.equal(bench()['Ray segments drawn'], String(9 * 2), 'to the mirror and up to the screen');
  open('rays', [laser(), mirror, up], { maxBounces: 1 });
  assert.equal(bench()['Ray segments drawn'], '9', 'only as far as the mirror');
  assert.equal(bench()['Stopped at the limit'], '9', 'the nine rays, not the probes');
});

test('a screen knows whether a Gaussian beam was cut on its way to it', () => {
  const lens = { type: 'lens', id: 'L', name: 'L', x: 20, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] };
  const iris = aperture => ({ type: 'stop', id: 'I', name: 'I', x: 0, y: 0, angle: 0, shape: 'round', aperture, outer: 25.4 }), mask = amp => ({ type: 'mask', id: 'M', name: 'M', x: 0, y: 0, angle: 0, length: 25.4, amp, delay: '0' });
  // w 2 mm: a hole of 1 mm passes 1 - exp(-1/8) = 12 %, one of 12 mm all but 1e-8
  for (const [part, cut] of [[iris(1), true], [iris(12), false], [mask('(r<0.5)'), true], [mask('0.5'), false], [plate, false]]) {
    for (const rest of [[], [lens]]) assert.equal(FF.beamWasCut(open('gauss', [laser(), part, ...rest, screen()]).el('C')), cut, JSON.stringify(part.amp || part.aperture || part.type));
  }
});
