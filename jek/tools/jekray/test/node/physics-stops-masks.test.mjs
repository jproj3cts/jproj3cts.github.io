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
    ['a 50 um pinhole, the part', 'circ(r/0.025)', { shape: 'round', pinhole: true, aperture: 0.05 }, hole(0.025)],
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

/* the irradiance across a screen t mm past slits [a, b] the beam (its wavefront's radius on the plate counted) shines on:
   |sum E exp(i pi (x - X)^2 / lambda t)|^2 / lambda t, times the beam's own peak across y; of a beam of power 1 */
const wavefront = 100 * (1 + (Math.PI * W * W / LAM / 100) ** 2);
function across(segs, X, t) {
  let re = 0, im = 0;
  for (const [a, b] of segs) { const n = 4000, h = (b - a) / n; for (let k = 0; k < n; k++) {
    const x = a + (k + 0.5) * h, A = Math.exp(-x * x / (WM * WM)) * h, p = Math.PI / LAM * ((x - X) ** 2 / t + x * x / wavefront);
    re += A * Math.cos(p); im += A * Math.sin(p);
  } }
  return (re * re + im * im) / (LAM * t) * Math.sqrt(2 / Math.PI) / WM;
}
const upY = Math.sqrt(2 / Math.PI) / wAt(1100);
test('a mask that is not round gives straight fringes, with the power and the spacing of its slits', () => {
  const slits = [[-0.15, -0.1], [0.1, 0.15]];
  for (const N of [256, 512]) {
    const D = open('field', [laser({ popN: N }), mask('abs(abs(x)-0.125)<0.025'), screen()]).field();
    assert.equal(D.engine, '2d');
    near(D.power, DOUBLE, 0.005, N + ' points: a double slit\'s power');
    near(D.peak, across(slits, 0, 1000) * upY, 0.05, N + ' points: the middle fringe');
    const { x, I: i } = D.cutX, at = X => { let k = 0; x.forEach((v, j) => { if (Math.abs(v - X) < Math.abs(x[k] - X)) k = j; }); return k; };
    const top = (a, b) => { let k = at(a); for (let j = k; j <= at(b); j++) if (i[j] > i[k]) k = j; const m = (i[k + 1] - i[k - 1]) / (2 * (2 * i[k] - i[k + 1] - i[k - 1])); return x[k] + m * (x[k + 1] - x[k]); };
    near(top(1.2, 3.2), LAM * 1000 / 0.25, 0.03, N + ' points: the next fringe over');
    const S = open('field', [laser({ popN: N }), mask('rect(x/0.5)*rect(y/0.5)'), screen()]).field();
    near(S.power, SQUARE, 0.005, 'a square hole\'s power');
    near(S.peak, across([[-0.25, 0.25]], 0, 1000) ** 2, 0.03, 'and its peak');
  }
});

test('a slit narrower than a sample of the grid is still a slit of its own width', () => {
  for (const [amp, want] of [['abs(x)<0.025', 2 * band(0, 0.025)], ['rect(x/0.05)', 2 * band(0, 0.025)], ['rect(x/0.01)', 2 * band(0, 0.005)], ['rect(x/0.05)*rect(y/6)', 2 * band(0, 0.025) * 2 * band(0, 3)]])
    for (const N of [256, 512]) {
      const D = open('field', [laser({ popN: N }), mask(amp), screen()]).field();
      near(D.power, want, 0.02, amp + ' at ' + N);
      if (!/y/.test(amp)) near(D.peak, across([[-want / 2 * Math.sqrt(Math.PI / 2) * WM, want / 2 * Math.sqrt(Math.PI / 2) * WM]], 0, 1000) * upY, 0.03, amp + ' at ' + N + ': its peak');
      assert.ok(isFinite(D.wx) && isFinite(D.wy));
    }
});

test('rays spread out of the plane meet an iris as a round hole, a slit by its height, and a block as a disc', () => {
  // seven hexapolar rings of a 10 mm beam at 0, 0.714, 1.429 ... 5 mm: 1, 6, 12 ... 42 rays, 169 in all, each checked by hand
  const src = laser({ width: 10, rays: 15, x: -30 }), through = st => { const b = open('rays', [src, stop(st), screen({ x: 10 })]), s = b.screen(); return s && !s.empty ? s.count : 0; };
  const pts = [[0, 0]]; for (let k = 1; k <= 7; k++) for (let m = 0; m < 6 * k; m++) pts.push([5 * k / 7 * Math.cos(Math.PI * m / 3 / k), 5 * k / 7 * Math.sin(Math.PI * m / 3 / k)]);
  const count = f => pts.filter(([x, y]) => f(x, y)).length;
  assert.equal(count((x, y) => Math.hypot(x, y) < 2.5), 37);
  assert.equal(through({ aperture: 5 }), 37, 'an iris');
  assert.equal(through({ aperture: 5, offset: 1 }), count((x, y) => Math.hypot(x - 1, y) < 2.5), 'off the axis');
  assert.equal(through({ shape: 'slit', aperture: 5 }), count(x => Math.abs(x) < 2.5 + 1e-9), 'a slit, its edge rays with it');
  assert.equal(through({ shape: 'slit', aperture: 5, height: 2 }), count((x, y) => Math.abs(x) < 2.5 + 1e-9 && Math.abs(y) < 1), 'a slit 2 mm high');
  assert.equal(through({ shape: 'disc', aperture: 5 }), 169 - 37, 'a beam block');
  assert.equal(through({ aperture: 0 }), 0, 'shut');
  assert.equal(through({ aperture: 10 }), 169, 'as wide as the fan');
  assert.equal(through({ aperture: 5, tip: 1e-4 }), 37, 'tipped a hair');
  // many rays: a uniform disc through a hole of half its width
  const many = open('rays', [laser({ width: 10, rays: 81, pattern: 'grid', x: -30 }), stop({ aperture: 5 }), screen({ x: 10 })]);
  near(many.screen().powerPct, 25, 0.02, 'a quarter');
  near(PC.blockedPct(many.el('M')), 75, 0.01, 'and the rest stopped');
  // a line in the plane is cut by the width alone, as it was
  near(open('rays', [laser({ width: 10, rays: 200, pattern: 'line', x: -30 }), stop({ aperture: 5 }), screen({ x: 10 })]).screen().powerPct, 50, 0.01, 'a line');
});

test('what a stop stops, in Gaussian beams as in rays, of what the sources that reach it send', () => {
  const s = o => laser({ x: -1, w0: 1, width: 2, ...o }), pct = (m, list) => PC.blockedPct(open(m, list).el('M'));
  for (const m of ['gauss', 'field']) {
    near(pct(m, [s(), stop({ aperture: 2 }), screen()]), 100 * Math.exp(-2), 0.002, m + ': iris 2 mm');
    near(pct(m, [s(), stop({ aperture: 1 }), screen()]), 100 * Math.exp(-0.5), 0.002, m + ': iris 1 mm');
    near(pct(m, [s(), stop({ shape: 'knife' }), screen()]), 50, 0.002, m + ': a knife edge on the axis');
    near(pct(m, [s(), stop({ aperture: 0 }), screen()]), 100, 1e-6, m + ': shut');
    near(pct(m, [s({ pol: 'unpolarised', power: 7 }), stop({ aperture: 1 }), screen()]), 100 * Math.exp(-0.5), 0.002, m + ': unpolarised');
  }
  // two lasers, one through the middle and 3 mW, one wholly on the plate and 1 mW: a quarter, in either model
  for (const m of ['rays', 'gauss']) near(pct(m, [s({ w0: 0.5, width: 1, power: 3 }), s({ id: 'S2', name: 'S2', y: 6, w0: 0.5, width: 1, power: 1 }), stop({ aperture: 5 }), screen()]), 25, 0.002, m + ': two lasers');
  assert.equal(pct('gauss', [s({ y: 100 }), stop({ aperture: 1 }), screen()]), null, 'no light: no figure');
});

test('a row of slits passes the share of a fan it leaves open, rays that fall on its edges among them', () => {
  // 0.1 mm slits 0.2 mm apart: rays 0.01 mm apart, ten a slit
  for (const [o, n] of [[{ shape: 'comb', aperture: 0.1, pitch: 0.2, count: 5 }, 50], [{ shape: 'double', aperture: 0.1, sep: 0.4 }, 20]])
    assert.equal(open('rays', [laser({ width: 2, rays: 201, pattern: 'line' }), stop(o), screen()]).screen().count, n, o.shape);
});

test('rings finer than the round grid are said to be, wherever its samples fall on them', async () => {
  const BT = await import('../../src/engines/beam-tree.js');
  // (at 0.02 mm the grid's half sample is two rings, so its ends read what its middle does)
  for (const d of [0.02, 0.021, 0.0195]) { const { T } = open('field', [laser({ w0: 1, width: 2, wavelength: 633, popN: 256 }), mask('step(sin(2*pi*r/' + d + '))')]); assert.deepEqual([...BT.popRun(T.beams, BT.popSources()).notes.coarse], ['M'], d + ' mm'); }
  const { T } = open('field', [laser({ w0: 1, width: 2, popN: 256 }), mask('circ(r/0.5)')]); assert.deepEqual([...BT.popRun(T.beams, BT.popSources()).notes.coarse], [], 'a pinhole is not');
});

// (SP-168: the refining of an opening's edge stopped by what gets through, so the few per cent an iris stops was a hundredth out)
test('what an opening wider than the beam stops is as near as what it lets through', () => {
  for (const [shape, through] of [['iris', hole], ['slit', a => band(-a, a)]]) for (const k of [0.8, 1, 1.25, 1.5]) {
    const a = k * WM, b = open('gauss', [laser(), stop({ shape, aperture: 2 * a, outer: 200 })]);
    near(PC.blockedPct(b.el('M')) / 100, 1 - through(a), 1e-3, shape + ' of ' + k + ' beam radii stops');
  }
});

test('a beam block stops what lands on it, from its face or its side, and leaves what passes its edge', () => {
  // (its blades 38 wide and 22 deep, their plates 3 and 1.5 beyond: the beam level with the blades, its middle at an edge or 1 mm off it)
  const block = o => ({ type: 'block', id: 'M', name: 'M', x: 0, y: 0, angle: 0, ...o });
  for (const m of ['rays', 'gauss', 'field']) {
    const at = o => { const b = open(m, [laser({ x: -60, w0: 1, width: 2, rays: 41 }), block(o), screen({ x: 60 })]); return { b, pct: PC.blockedPct(b.el('M')) }; };
    for (const [o, x] of [[{}, -11], [{ angle: 90 }, -19]]) {
      const { b, pct } = at(o), s = b.screen();
      near(pct, 100, 1e-6, m + ': all of it');
      assert.ok(!s || s.empty || !(s.count > 0), m + ': none on the screen');
      const end = m === 'rays' ? Math.max(...b.T.rays.map(r => r.pts[r.pts.length - 2])) : Math.max(...b.T.beams.map(q => q.x0 + q.dx * q.len)); assert.ok(Math.abs(end - x) < 0.01, m + ': at the face it meets, ' + end);
    }
    near(at({ y: 19 }).pct, 50, 0.03, m + ': half over the edge');
    if (m !== 'rays') near(at({ y: 20 }).pct, 100 * (1 - 0.5 * (1 + erf(Math.SQRT2))), 0.05, m + ': its edge one radius off the middle');
    assert.ok(!(at({ y: 40 }).pct > 1e-6), m + ': clear of it');
  }
});
