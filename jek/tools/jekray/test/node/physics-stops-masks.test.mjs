/* What a stop and a mask let through, in each light model, against closed forms worked here: a Gaussian beam's power
   1 - exp(-2 a^2 / w^2) in a round hole, erf in a slit, the mean of A^2 for a graded mask. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
const E = await engine();                                       // first: the page's stand-ins, then the modules in order
const PC = await import('../../src/engines/pd-cavity.js');

const LAM = 532e-6, W = 2;
const laser = o => ({ type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, wavelength: 532, width: 2 * W, gauss: true, w0: W, popN: 256, popSet: true, pol: 'p', pattern: 'hex', rays: 11, power: 1, ...o });
const mask = (amp, o) => ({ type: 'mask', id: 'M', name: 'M', x: 0, y: 0, angle: 0, length: 25.4, amp, delay: '0', preset: 'custom', ...o });
const stop = o => ({ type: 'stop', id: 'M', name: 'M', x: 0, y: 0, angle: 0, outer: 25.4, ...o });
const screen = o => ({ type: 'screen', id: 'C', name: 'C', x: 1000, y: 0, angle: 180, length: 25.4, ...o });
function open(model, elements) {
  E.EL.loadProject(JSON.parse(JSON.stringify({ format: 'jekray', version: 1, light: { rays: model === 'rays', envelope: model === 'gauss', field: model === 'field' }, elements })));
  E.TRACE.setLastTraceKey(null); E.TRACE.traceScene(); PC.popScreenCache.clear();
  const el = id => E.ST.project.elements.find(e => e.id === id);
  return { el, T: E.TRACE.lastTrace, screen: () => E.SS.screenStats(el('C')), field: () => PC.diffraction(el('C')) };
}
const near = (got, want, rel, msg) => assert.ok(Math.abs(got - want) <= rel * Math.abs(want), msg + ': ' + got + ', ' + want + ' expected');
const erf = x => { let s = 0; const n = 2000; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * x; s += Math.exp(-t * t); } return s * x / n * 2 / Math.sqrt(Math.PI); };
const wAt = z => W * Math.sqrt(1 + (z / (Math.PI * W * W / LAM)) ** 2), WM = wAt(100);      // (the beam on the plate, 100 mm from its waist)
const band = (a, b) => 0.5 * (erf(Math.SQRT2 * b / WM) - erf(Math.SQRT2 * a / WM)), hole = a => 1 - Math.exp(-2 * a * a / (WM * WM));
const DOUBLE = 2 * band(0.1, 0.15), SQUARE = (2 * band(0, 0.25)) ** 2;

test('a Gaussian beam loses to a mask what the mask takes out of it, and lands as behind a stop of its shape', () => {
  const shapes = [
    ['a double slit', 'abs(abs(x)-0.125)<0.025', { shape: 'double', aperture: 0.05, sep: 0.25 }, DOUBLE],
    ['a 1 mm pinhole', 'circ(r/0.5)', { shape: 'round', aperture: 1 }, hole(0.5)],
    ['a 50 um pinhole', 'circ(r/0.025)', { shape: 'round', aperture: 0.05 }, hole(0.025)],
    ['a square hole', 'rect(x/0.5)*rect(y/0.5)', { shape: 'slit', aperture: 0.5, height: 0.5 }, SQUARE],
  ];
  for (const [what, amp, st, want] of shapes) {
    const m = open('gauss', [laser(), mask(amp), screen()]).screen(), s = open('gauss', [laser(), stop(st), screen()]).screen();
    near(m.powerPct / 100, want, 0.01, what + ', mask');
    near(s.powerPct / 100, want, 0.01, what + ', stop');
    near(m.rms, s.rms, 0.01, what + ', the spot behind each');
  }
  const half = open('gauss', [laser(), mask('0.5'), screen()]).screen(), clear = open('gauss', [laser(), screen()]).screen();
  near(half.powerPct, 25, 1e-6, 'amplitude 0.5');
  near(half.rms, clear.rms, 1e-3, 'amplitude 0.5 leaves the beam its shape');
  // exp(-(r/2)^2) on the beam's own field exp(-(r/w)^2): a Gaussian of 1/w'^2 = 1/w^2 + 1/4, w'^2 / w^2 of the power
  const g2 = 1 / (1 / (WM * WM) + 1 / 4), apod = open('gauss', [laser(), mask('exp(-(r/2)^2)'), screen()]).screen();
  near(apod.powerPct / 100, g2 / (WM * WM), 0.003, 'a Gaussian apodiser');
  near(apod.rms, Math.sqrt(g2) / 2 * wAt(1100) / WM, 0.003, 'its spot');
  const black = open('gauss', [laser(), mask('0'), screen()]).screen();
  assert.ok(black === null || black.empty, 'a black mask: nothing arrives');
  // and in the field as in the closed form, however small the hole
  for (const s of [stop({ shape: 'round', aperture: 0.05 }), mask('0.02')]) {
    const D = open('field', [laser(), s, screen()]).field();
    assert.ok(D, 'the field behind it is followed');
    near(D.power, s.type === 'stop' ? hole(0.025) : 4e-4, 0.01, 'its power');
  }
});

test('a mask that is dark where the Gaussian lands still passes the field an earlier mask sent elsewhere', () => {
  // an amplitude grating cos(2 pi x / 0.5) at the front focus of an ideal lens: two orders at +-lambda f / d in the back focal
  // plane, half the light the grating passes in each, none on the axis; a mask there black to 60 um passes both
  const f = 100, LENS = '-(sqrt(r^2+' + f * f + ')-' + f + ')/lambda';
  const D = open('field', [laser({ x: -150, popN: 256 }), mask('cos(2*pi*x/0.5)', { id: 'G', x: -100 }), mask('1', { id: 'L', delay: LENS }),
    mask('step(r-0.06)', { id: 'M', x: f }), screen({ x: f + 20 })]).field();
  assert.ok(D, 'the field goes on');
  near(D.power, 0.5, 0.01, 'both orders');
});

test('an iris passes its closed-form share down to a pinhole, and shut it passes nothing', () => {
  const w = 5, src = laser({ x: -30, w0: w, width: 10, wavelength: 633 });
  for (const d of [5, 2, 1, 0.5, 0.3, 0.1, 0.01]) {
    const got = open('gauss', [src, stop({ aperture: d, outer: 60 }), screen({ x: 10 })]).screen().powerPct / 100;
    near(got, 1 - Math.exp(-d * d / 2 / (w * w)), 0.004, d + ' mm');
  }
  for (const m of ['gauss', 'rays', 'field']) {
    const s = open(m, [src, stop({ aperture: 0 }), screen({ x: 10 })]).screen();
    assert.ok(s === null || s.empty || m === 'rays', m + ': shut');
  }
});
