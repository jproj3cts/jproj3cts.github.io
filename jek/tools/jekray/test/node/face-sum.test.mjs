/* A laser's hundreds of passes on one face (engines/face-sum.js): summed as fields, a pass at a time where it lands. The
   figures are those of the sum taken point by point, and the work grows with the light there is, not with every pass
   looked for at every point. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();                                       // first: the page's stand-ins, then the modules in order
const FF = await import('../../src/engines/fibre-face.js'), FS = await import('../../src/engines/face-sum.js').catch(() => ({})), SS = await import('../../src/engines/screen-stats.js');

const laser = (bounces, face, seed = {}) => ({ format: 'jekray', version: 1, name: 't', snap: 0, maxBounces: bounces, minPower: 0.1, light: { rays: false, envelope: true, field: false }, elements: [
  { type: 'mirror', id: 'a', name: 'HR', x: -38, y: 0, angle: 0, R: 200, reflect: 100 },
  { type: 'gain', id: 'g', name: 'Gain', x: 0, y: 0, angle: 0, g0: 1.3, isat: 2.9, centre: 1064, fwhm: 0.6 },
  { type: 'mirror', id: 'm', name: 'OC', x: 50, y: 0, angle: 180, reflect: 90, transmit: 10 },
  { type: 'source', id: 's', name: 'Seed', x: 60, y: 0, angle: 180, wavelength: 1064, power: 1, gauss: true, w0: 2, z0: 0, width: 4, ...seed },
  { type: face, id: 'f', name: 'F', x: face === 'detector' ? 80 : 90, y: 0, angle: 180, length: 25.4 }] });
const open = async doc => { (await openBench(doc)).trace(); return E.EL.getEl; };
const near = (got, want, rel, msg) => assert.ok(Math.abs(got - want) <= rel * Math.abs(want), msg + ': ' + got + ' for ' + want);

test('a face lit by many passes reads what it did when each was summed at every point', async () => {
  // (the figures of the sum taken point by point, before it was taken a row at a time)
  let el = await open(laser(30, 'detector'));
  near(FF.detectorReading(el('f')).mw, 0.0018082236020520734, 1e-6, 'a detector');
  el = await open(laser(60, 'screen'));
  near(SS.screenStats(el('f')).mw, 0.005383887268723198, 1e-6, 'a screen');
  near(SS.screenStats(el('m')).mw, 4027.7263730327927, 1e-6, 'the output mirror');
});

test('the passes’ sum on a screen is the one taken point by point, bin by bin', async () => {
  for (const [name, seed] of [['level', {}], ['its light at 30 degrees', { pol: 'linear', polAngle: 30 }], ['turned a little', { angle: 180.02 }], ['a higher mode', { tem: 'hg', hm: 1, hn: 0 }]]) {
    const el = (await open(laser(40, 'screen', seed)))('f'), arr = FF.faceArrivals(el), a = el.length / 2, G = FF.groupsOf(arr), got = FF.gaussScreen(el, 96);
    const box = [Infinity, -Infinity, Infinity, -Infinity];
    for (const g of G) { const W = FF.arrivalWindow(g, a); if (W[1] > W[0]) { box[0] = Math.min(box[0], W[0]); box[1] = Math.max(box[1], W[1]); box[2] = Math.min(box[2], W[2]); box[3] = Math.max(box[3], W[3]); } }
    const coh = new Float64Array(96), inc = new Float64Array(96), cross = new Float64Array(96);
    for (const L of G) for (const { G: g, U, V } of FF.faceGrids(L, a, box, 96, 128)) for (const { x: u, d: du, b } of U) for (const { x: v, d: dv } of V) {
      const Es = g.map(A => { const c = A.cut ? Math.sqrt(FF.cellShare((x, y) => A.cut(x, y), u, v, du / 2, dv / 2)) : 1; return c ? FF.arrivalField(A, u, v, true).map(e => e * c) : [0, 0, 0, 0]; });
      const S = [0, 1, 2, 3].map(q => Es.reduce((s, e) => s + e[q], 0)), k = g[0].b.lmw * du * dv;
      let xr = 0, xi = 0;
      Es.forEach((e, i) => Es.slice(i + 1).forEach(f => { xr += e[0] * f[0] + e[1] * f[1] + e[2] * f[2] + e[3] * f[3]; xi += e[1] * f[0] - e[0] * f[1] + e[3] * f[2] - e[2] * f[3]; }));
      coh[b] += k * S.reduce((s, e) => s + e * e, 0); inc[b] += k * Es.flat().reduce((s, e) => s + e * e, 0); cross[b] += 2 * k * Math.hypot(xr, xi);
    }
    assert.ok(arr.length > 20 && G.some(g => g.length > 1), name + ': passes that add as fields');
    for (const [what, want, is] of [['fields', coh, got.coh], ['powers', inc, got.inc]]) { const top = Math.max(...want); want.forEach((w, b) => assert.ok(Math.abs(is[b] - w) <= 1e-6 * top, name + ', ' + what + ' in bin ' + b + ': ' + is[b] + ' for ' + w)); }
    near(got.power, coh.reduce((s, v) => s + v, 0), 1e-6, name + ', power');
    const deep = Math.max(...coh.map((c, b) => (inc[b] >= 0.05 * Math.max(...inc) ? Math.min(1, cross[b] / inc[b]) : 0)));
    if (deep > 1e-3) near(got.visibility, deep, 1e-6, name + ', visibility');
  }
});

test('what is worked out for a face of many passes is a row and a column of each, not every point', async () => {
  // (a beam's field at a point takes one exponential, wherever it is worked out)
  const count = f => { const exp = Math.exp; let n = 0; Math.exp = x => { n++; return exp(x); }; try { f(); } finally { Math.exp = exp; } return n; };
  for (const [face, read] of [['screen', el => SS.screenStats(el)], ['detector', el => FF.detectorReading(el)]]) {
    const el = (await open(laser(60, face)))('f'), arr = FF.faceArrivals(el);
    const n = count(() => read(el)) / arr.length;
    // (a pass alone on a grid of its own took 96 x 128 of them, and thousands more on one it shares)
    assert.ok(arr.length > 50 && n < 2000, face + ': ' + Math.round(n) + ' a pass, of ' + arr.length + ' passes');
  }
});

test('a cell a round edge crosses is shared in closed form as it is by searching for the edge', () => {
  const rounds = [{ p: [0.1, 1, 0], q: [0, 0.05, 1.1], r2: 4 }, { p: [-0.3, 0.9, 0], q: [0.2, 0, 1], r2: 1, out: true }], cut = FS.roundCut(rounds);
  let part = 0;
  for (let i = 0; i < 90; i++) for (let j = 0; j < 90; j++) {
    const u = -2.5 + i / 18, v = -2.5 + j / 18, was = FF.cellShare((x, y) => cut(x, y), u, v, 1 / 36, 1 / 36), is = FF.cellShare(cut, u, v, 1 / 36, 1 / 36);
    if (was > 0 && was < 1) part++;
    assert.ok(Math.abs(is - was) < 2e-6, 'at ' + u + ', ' + v + ': ' + is + ' for ' + was);
  }
  assert.ok(part > 200);
});
