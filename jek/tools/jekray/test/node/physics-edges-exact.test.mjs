/* Light divided by a part's edge, and light that meets again: each reading against the exact figure, in Gaussian beams and in
   the diffracted field. Two mirrors flush in one plane, a beam at a rim, a tilted mirror's ellipse, a beam that is not round,
   a lens whose faces cross, a fibre behind an iris, two arms with different optics, a cavity met off its axis, a gain sheet's
   edge and a hair. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();
const { popRun } = await import('../../src/engines/beam-tree.js');
const { popScreenPrep } = await import('../../src/engines/diffraction.js');

const BOTH = ['envelope', 'field'];
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ': ' + a + ' for ' + b);
const open = async (light, elements, more) => { const B = await openBench({ format: 'jekray', version: 1, light: { rays: light === 'rays', envelope: light === 'envelope', field: light === 'field' }, elements, ...more }); B.trace(); return B; };
const mw = (id = 'D') => E.FF.detectorReading(E.EL.getEl(id)).mw;
const laser = o => ({ type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, wavelength: 633, rays: 3, width: 1, gauss: true, w0: 1, z0: 0, popN: 256, power: 1, ...o });
const det = o => ({ type: 'detector', id: 'D', name: 'D', x: 100, y: 0, angle: 180, length: 80, ...o });
const mirror = (id, x, y, angle, o) => ({ type: 'mirror', id, name: id, x, y, angle, length: 30, ...o });
const AR = { mode: 'custom', R: 0 }, GLASS = { glass: 'custom', n: 1.5 };
// the share of a Gaussian beam, 1/e² radii w across and v up, inside the ellipse of half-axes a and b, off across it
function share(w, v, a, b, off = 0) {
  const N = 300; let n = 0, s = 0;
  for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) {
    const x = (i + 0.5) / N * 3 * w, y = (j + 0.5) / N * 3 * v, g = Math.exp(-2 * (x * x / w / w + y * y / v / v));
    n += g; if (((x - off) / a) ** 2 + (y / b) ** 2 < 1) s += g;
  }
  return s / n;
}

test('two mirrors flush in one plane: a beam over both comes back from both (RB-80)', async () => {
  const c = Math.SQRT1_2;
  for (const light of BOTH) {
    // edge to edge under a beam's middle: together they are one mirror twice as wide
    for (const dn of [0, 1e-6]) {
      await open(light, [laser({ w0: 4 }), mirror('M1', 200 + 15 * c, 15 * c, 135), mirror('M2', 200 - 15 * c - dn * c, -15 * c + dn * c, 135), det({ x: 200, y: 400, angle: -90 })]);
      const one = share(4, 4, 15 * c, 15, 15 * c);
      near(mw(), 2 * one, 2e-3, light + ', touching, ' + dn + ' mm out of plane');
    }
    // and overlapping, 34 mm from centre to centre with a gap between
    await open(light, [laser({ w0: 12 }), mirror('M1', 212, 12, 135), mirror('M2', 188, -12, 135), det({ x: 200, y: 400, angle: -90 })]);
    near(mw(), 2 * share(12, 12, 15 * c, 15, 12), 2e-3, light + ', a gap between them');
  }
});

test('a beam whose middle lands on a rim, or microns inside it, is divided by its share, in the field too', async () => {
  const c = Math.SQRT1_2;
  for (const e of [-0.1, -0.01, 1e-6, 0.1]) for (const light of BOTH) {
    const q = (15 + e) * c;
    await open(light, [laser({ w0: 4 }), mirror('M', 200 + q, q, 135), det({ x: 200, y: 400, angle: -90 })]);
    near(mw(), share(4, 4, 15 * c, 15, q), 1.5e-3, light + ', ' + e + ' mm past a mirror’s rim');
  }
});

test('a tilted mirror takes the ellipse it is seen as', async () => {
  for (const angle of [135, 120]) for (const light of BOTH) {
    const th = (2 * angle - 180) * Math.PI / 180;
    await open(light, [laser({ w0: 12 }), mirror('M', 200, 0, angle), det({ x: 200 + 400 * Math.cos(th), y: 400 * Math.sin(th), angle: th * 180 / Math.PI + 180 })]);
    near(mw(), share(12, 12, 15 * Math.abs(Math.cos(angle * Math.PI / 180)), 15), 2e-3, light + ' at ' + angle + '°');
  }
});

test('a beam that is not round, past a cylindrical lens, meets a stop and a small mirror by its own two widths', async () => {
  // f = 100 mm: 70 mm on it is 0.3 mm one way, 1 mm the other
  const w = 1 - 69.5 / 100;
  for (const cyl of ['plane', 'out']) for (const light of BOTH) {
    const L = { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 20, cyl, surfaces: [{ R: 50, coat: AR }, { R: null, coat: AR }], gaps: [1], materials: [GLASS] };
    const exact = cyl === 'plane' ? share(w, 1, 0.5, 0.5) : share(1, w, 0.5, 0.5);
    await open(light, [laser({ x: -20 }), L, { type: 'stop', id: 'I', name: 'I', x: 70, y: 0, angle: 0, shape: 'round', aperture: 1, outer: 50 }, det({ x: 71, length: 60 })]);
    near(mw(), exact, 3e-3, light + ', ' + cyl + ', through a 1 mm stop');
    await open(light, [laser({ x: -20 }), L, mirror('M', 70, 0, 180, { length: 1 }), det({ x: 71, length: 60 })]);
    near(mw(), 1 - exact, 3e-3, light + ', ' + cyl + ', past a 1 mm mirror');
  }
});

test('a lens whose faces cross before its rim is the lens that ends where they meet, and light further out goes by', async () => {
  const lens = diameter => ({ type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter, surfaces: [{ R: 20 }, { R: -20 }], gaps: [3.545], materials: [GLASS] });
  const read = async (d, light) => { await open(light, [laser({ x: -50, w0: 8, width: 16, rays: 401 }), lens(d), det({ x: 60, length: 6 }), det({ id: 'D2', name: 'D2', x: 70, length: 100 })]); return [mw(), mw('D2')]; };
  const at = 2 * Math.sqrt(20 ** 2 - (20 - 3.545 / 2) ** 2);
  for (const light of ['rays', ...BOTH]) {
    const [a, b] = await read(20, light), [c, d] = await read(at, light);
    near(a, c, 4e-3, light + ', at the focus'); near(b, d, 4e-3, light + ', all of it');
  }
});

test('a fibre behind an iris couples the same share of what reaches it in either light', async () => {
  for (const mm of [false, true]) {
    const eff = [];
    for (const light of BOTH) {
      await open(light, [laser({ wavelength: 1550, w0: 0.5 }), { type: 'stop', id: 'I', name: 'I', x: 0, y: 0, angle: 0, shape: 'round', aperture: 0.8, outer: 25 },
        { type: 'lens', id: 'L', name: 'L', x: 20, y: 0, angle: 0, diameter: 12, surfaces: [{ R: 2.5 }, { R: null }], gaps: [2], materials: [GLASS] },
        { type: 'fibre', id: 'F', name: 'F', x: 25.5, y: 0, angle: 180, core: mm ? 50 : 8.2, na: mm ? 0.2 : 0.14, mm, length: 4 }]);
      eff.push(E.FF.fibreCoupling(E.EL.getEl('F')).eff);
    }
    near(eff[0] / eff[1], 1, 0.02, (mm ? 'multimode' : 'single-mode') + ', beams against the field');
  }
});

test('an interferometer with a lens in one arm: the Gouy phase between the two, at both ports', async () => {
  const cube = (id, x, y) => ({ type: 'cube', id, name: id, x, y, angle: 0, size: 20 });
  for (const [cyl, roll, src] of [['none', 0, {}], ['plane', 30, {}], ['none', 0, { tem: 'hg' }]]) for (const dx of [0, 0.00015825]) {
    const got = [];
    for (const light of BOTH) {
      await open(light, [laser({ w0: 0.5, ...src }), cube('C1', 0, 0), mirror('M1', 100, 0, 135, { length: 25 }), mirror('M2', 0, 100 + dx, -45, { length: 25 }),
        { type: 'lens', id: 'L', name: 'L', x: 50, y: 0, angle: 0, diameter: 20, ...(cyl === 'none' ? {} : { cyl, roll }), surfaces: [{ R: 60 }, { R: null }], gaps: [2], materials: [GLASS] },
        cube('C2', 100, 100), det({ x: 220, y: 100, length: 25 }), det({ id: 'D2', name: 'D2', x: 100, y: 220, angle: -90, length: 25 })]);
      got.push([mw(), mw('D2')]);
    }
    for (const k of [0, 1]) near(got[0][k], got[1][k], roll ? 2e-3 : 5e-4, 'lens ' + cyl + ' ' + roll + ', ' + JSON.stringify(src) + ', port ' + (k + 1));
  }
});

test('a horn’s light through two lenses to another horn: its modes keep their own Gouy phases', async () => {
  const lens = (id, x, s) => ({ type: 'lens', id, name: id, x, y: 0, angle: 0, diameter: 100, surfaces: s, gaps: [22], materials: [{ glass: 'HDPE' }], mmw: {} }), got = [];
  for (const light of BOTH) {
    await open(light, [{ type: 'source', id: 'tx', name: 'tx', x: 0, y: 0, angle: 0, rays: 3, pattern: 'hex', mmw: { kind: 'corrugated', ghz: 300, dbm: 0, a: 7.5, L: 60 } }, lens('l1', 130.3, [{ R: null }, { R: -78.9 }]), lens('l2', 330.3, [{ R: 78.9 }, { R: null }]),
      { type: 'detector', id: 'D', name: 'D', x: 520, y: 0, angle: 180, material: 'custom', mmw: { kind: 'corrugated', a: 7.5, L: 60, pol: 'both' } }]);
    const r = E.FF.rfCoupling(E.EL.getEl('D')); got.push(r.mw / r.inMw);
  }
  near(got[0], got[1], 2e-3, 'the share it takes in, beams against the field');
});

test('a rolled cylindrical lens loses nothing: all its light is read at its focus and past it', async () => {
  for (const x of [115, 150]) for (const light of BOTH) {
    await open(light, [laser({ w0: 0.5 }), { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 20, cyl: 'plane', roll: 10, surfaces: [{ R: 60, coat: AR }, { R: null, coat: AR }], gaps: [2], materials: [GLASS] }, det({ x, length: 25 })]);
    near(mw(), 1, 1e-3, light + ', ' + x + ' mm on');
  }
});

test('a beam sent into a curved cavity off its axis: what gets through is the sum over the cavity’s modes', async () => {
  // a flat and a 300 mm mirror, R = 0.8 each, 100 mm apart; its mode has zR = √(L(R − L)), waist on the flat
  const lam = 633e-6, R = 0.8, zR = Math.sqrt(100 * 200), wc = Math.sqrt(lam * zR / Math.PI), k = 2 * Math.PI / lam, q = [50, Math.PI * 0.04 / lam], phi = 2 * Math.acos(Math.sqrt(1 - 100 / 300));
  const across = y => {       // the beam's amplitude in each Hermite-Gauss mode of the cavity, one way across
    const N = 24, d = 2e-3, out = Array.from({ length: N }, () => [0, 0]), m2 = q[0] ** 2 + q[1] ** 2; let P = 0;
    for (let x = -2.5; x < 2.5; x += d) {
      const r2 = (x - y) ** 2, a = Math.exp(-k * r2 / 2 * q[1] / m2), ph = -k * r2 / 2 * q[0] / m2; P += a * a * d;
      let h0 = 0, h1 = (2 / Math.PI) ** 0.25 / Math.sqrt(wc) * Math.exp(-x * x / wc / wc);
      for (let n = 0; n < N; n++) { out[n][0] += h1 * a * Math.cos(ph) * d; out[n][1] += h1 * a * Math.sin(ph) * d; [h0, h1] = [h1, Math.sqrt(2 / (n + 1)) * Math.SQRT2 * x / wc * h1 - Math.sqrt(n / (n + 1)) * h0]; }
    }
    return out.map(([a, b]) => (a * a + b * b) / P);
  };
  const up = across(0);
  for (const y of [0, 0.1, 0.2]) {
    const side = across(y), P = new Float64Array(47); side.forEach((a, m) => up.forEach((b, n) => { P[m + n] += a * b; }));
    let best = 0;
    for (let s = 0; s < 2 * Math.PI; s += 1e-3) best = Math.max(best, P.reduce((t, p, n) => t + p * (1 - R) ** 2 / (1 + R * R - 2 * R * Math.cos(s - n * phi)), 0));
    for (const light of BOTH) {
      await open(light, [laser({ x: -50, y, w0: 0.2 }), mirror('A', 0, 0, 180, { length: 25, reflect: 80 }), mirror('B', 100, 0, 180, { length: 25, reflect: 80, R: 300 }), det({ x: 200, length: 20 })], { maxBounces: 200 });
      near(mw(), best, 1.5e-3, light + ', ' + y + ' mm off');
    }
  }
});

test('the light a part’s edge divides adds up to what it was, a gain sheet’s two parts read on one detector', async () => {
  const s = share(2, 2, 3, 3, 3);
  for (const g0 of [1, 2]) {
    await open('field', [laser({ x: -33, wavelength: 1064, w0: 2 }), { id: 'G', type: 'gain', name: 'G', angle: 0, length: 6, g0, isat: 1e9, centre: 1064, fwhm: 30, x: -10, y: -3 }, det({ x: 40, length: 40 })], { maxBounces: 200 });
    near(mw(), 1 + (g0 - 1) * s, 1e-3, 'gain ' + g0);
  }
});

test('a hair in a beam: its dark gaps are at λL/d, whatever the beam’s width and the samples (RB-78)', async () => {
  const a = 0.07, lam = 650e-6, L = 2000;
  for (const [w0, popN] of [[0.2, 256], [0.5, 256], [0.5, 1024], [1, 512]]) {
    await open('field', [laser({ x: 0, wavelength: 650, w0, popN }), { type: 'mask', id: 'm', name: 'm', x: 20, y: 0, angle: 0, length: 20, amp: '1-rect(x/0.07)', phase: '0' }, { type: 'screen', id: 'D', name: 'D', x: 20 + L, y: 0, angle: 180, length: 120 }]);
    const J = popScreenPrep(E.EL.getEl('D')), sg = popRun(J.beams, J.srcs, { keep: J.keep }).segs.find(q => q.b.endEl === 'D'), G = sg.leg.at(sg.b.len), N = G.N;
    const I = x => { const f = x / G.ax.d + N / 2, i = Math.floor(f), t = f - i, v = q => { const o = N / 2 * N + q; return G.re[o] ** 2 + G.im[o] ** 2 + G.re2[o] ** 2 + G.im2[o] ** 2; }; return v(i) * (1 - t) + v(i + 1) * t; };
    assert.ok(G.ax.d * N / 2 > 1.15 * lam * L / a, 'w0 ' + w0 + ', ' + popN + ' points: the field reaches past the first gap');
    // the wire's own light at 13 mm, clear of the beam: its width's sinc², spread up the screen as the beam is (each half of an unpolarised source)
    const u = Math.PI * a * 13 / (lam * L), zR = Math.PI * w0 * w0 / lam, exact = 0.5 * 2 / (Math.PI * w0 * w0) * a * a * (Math.sin(u) / u) ** 2 / (lam * L) / Math.hypot(1, L / zR);
    near(I(13) / exact, 1, w0 === 1 || w0 === 0.2 ? 0.2 : 0.1, 'w0 ' + w0 + ', ' + popN + ' points: between');
    assert.ok(I(lam * L / a) < 0.03 * I(13), 'and the gap is dark');
  }
});
