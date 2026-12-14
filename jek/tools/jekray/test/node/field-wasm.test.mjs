/* The field's WebAssembly kernels (wasm/src/lib.rs, built by wasm.mjs into src/engines/field-wasm-bin.js) against the
   JavaScript they stand in for in engines/field2d.js: the same sums in the same order, so the same numbers to the last
   bit, kernel by kernel and over whole benches. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openBench, engine } from '../../headless.mjs';

if (!globalThis.ImageData) globalThis.ImageData = class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } };
const demo = name => JSON.parse(fs.readFileSync(new URL('../../../demos/' + name + '.jekray', import.meta.url), 'utf8'));
const rnd = (n, seed) => { const A = new Float64Array(n); let s = seed; for (let i = 0; i < n; i++) { s = (s * 1664525 + 1013904223) >>> 0; A[i] = s / 2 ** 32 - 0.5; } return A; };
const same = (A, B, what) => { assert.equal(A.length, B.length, what); for (let i = 0; i < A.length; i++) if (!Object.is(A[i], B[i]) && A[i] !== B[i]) assert.fail(what + ': sample ' + i + ' is ' + A[i] + ', the JavaScript gives ' + B[i]); };

test('the module loads here, and can be switched off', async () => {
  const FW = await import('../../src/engines/field-wasm.js');
  FW.setFieldWasm(true);
  assert.ok(FW.fieldWasm(), 'Node takes the module at once');
  FW.setFieldWasm(false);
  assert.equal(FW.fieldWasm(), null);
  FW.setFieldWasm(true);
});

test('a line transformed by the module is the JavaScript transform bit for bit, plain and centred, every size', async () => {
  const FW = await import('../../src/engines/field-wasm.js'), F2 = await import('../../src/engines/field2d.js');
  const WK = FW.fieldWasm();
  for (let n = 2; n <= 2048; n *= 2) for (const sign of [-1, 1]) for (const centred of [false, true]) {
    const re = rnd(n, n + 1), im = rnd(n, 3 * n + 7), a = re.slice(), b = im.slice();
    WK.fft(re, im, sign, centred);
    (centred ? F2.cdft : F2.fft)(a, b, sign);
    same(re, a, 'n ' + n + ' sign ' + sign + (centred ? ' centred' : '') + ' real'); same(im, b, 'n ' + n + ' imaginary');
  }
});

test('whole benches carry the same field with the module and without it', async () => {
  const FW = await import('../../src/engines/field-wasm.js');
  for (const name of ['youngs-double-slit', 'mod-vortex', 'poissons-spot', 'mach-zehnder', 'optical-integrator']) {
    const B = await openBench(demo(name)); B.trace();
    const E = await engine();
    const BT = await import('../../src/engines/beam-tree.js'), DIF = await import('../../src/engines/diffraction.js'), ST = await import('../../src/state/project.js');
    const run = on => {
      FW.setFieldWasm(on);
      BT.popStepCache.map.clear(); BT.popStepCache.bytes = 0; BT.popSliceCache.map.clear(); BT.popSliceCache.bytes = 0;
      const R = BT.popRun(E.TRACE.lastTrace.beams, BT.popSources(), { draw: true });
      const out = [];
      for (const sg of R.segs) { const F = sg.F0; if (!F) continue; for (const k of ['re', 'im', 're2', 'im2', 'u']) if (F[k] && F[k].length) out.push(F[k]); if (sg.draw) out.push(sg.draw.lin); }
      for (const el of E.ST.project.elements.filter(e => e.type === 'screen')) {
        const J = DIF.popScreenPrep(el), D = J ? DIF.popDiffraction(el, BT.popRun(E.TRACE.lastTrace.beams, J.srcs, { keep: J.keep })) : null;
        if (D) for (const k of Object.keys(D).sort()) { const v = D[k]; if (ArrayBuffer.isView(v)) out.push(v); else if (typeof v === 'number') out.push([v]); }
      }
      return out;
    };
    const js = run(false), wasm = run(true);
    assert.ok(js.length > 0, name + ': a field to compare');
    assert.equal(wasm.length, js.length, name);
    for (let i = 0; i < js.length; i++) same(wasm[i], js[i], name + ', array ' + i);
  }
  FW.setFieldWasm(true);
  for (const w of ['mask', 'polarisation 0', 'whole step', 'cuts together']) assert.ok(FW.fieldWasmWays().has(w), 'the examples send the compiled kernels: ' + w);
});

/* The surface step's whole loop over samples, compiled (surface_loop), against the JavaScript loop: benches made to
   send it every way it can go (which the examples alone do not), each carried with the module and without it. */
const src2d = (o = {}) => Object.assign({ type: 'source', id: 'S', name: 'Source', x: -80, y: 0, angle: 0, wavelength: 633, rays: 21, width: 3, gauss: true, w0: 1, popModel: '2d', popN: 128, polAngle: 30 }, o);
const scr2d = (x, y, angle) => ({ type: 'screen', id: 'sc' + x, name: 'Screen', x, y, angle, length: 20 });
const B2d = els => ({ format: 'jekray', version: 1, minPower: 1, light: { rays: true, field: true }, elements: els });
const BENCHES = {
  mirrors: B2d([src2d(), { type: 'waveplate', id: 'w', name: 'QWP', x: -60, y: 0, angle: 0, length: 12.7, retard: 0.25, axis: 30 },
    { type: 'mirror', id: 'm1', name: 'Curved mirror', x: 0, y: 0, angle: 157.5, length: 25.4, R: 300 }, { type: 'polariser', id: 'p', name: 'Pol', x: -30, y: 30, angle: 135, length: 12.7, axis: 20 }, scr2d(-60, 60, -45)]),
  cube: B2d([src2d(), { type: 'cube', id: 'c', name: 'PBS', x: 0, y: 0, angle: 0, size: 12.7, mode: 'pbs', reflect: 50, reflectS: 99, reflectP: 1, material: { glass: 'N-BK7', abs: 0 }, coat: { mode: 'ar', R: 0 } }, scr2d(60, 0, 180), scr2d(0, 60, -90)]),
  prism: B2d([src2d(), { type: 'prism', id: 'p', name: 'Prism', x: 0, y: 0, angle: 56.8, shape: 'equilateral', size: 25, thickness: 5, material: { glass: 'N-SF11', abs: 0 }, coat: { mode: 'bare', R: 4 } }]),
  asphere: B2d([src2d({ w0: 3, width: 9 }), { type: 'lens', id: 'l', name: 'Asphere', x: 0, y: 0, angle: 0, diameter: 12.7, surfaces: [{ R: 20, k: -1, a2: 0, A: [1e-5, 1e-7], semi: null, coat: { mode: 'ar', R: 0.5 } }, { R: null, k: 0, a2: 0, A: [], odd: [-0.01], semi: null, coat: { mode: 'bare', R: 4 } }], gaps: [4], materials: [{ glass: 'UVFS', abs: 0 }] }, scr2d(40, 0, 180)]),
  dichroic: B2d([src2d(), { type: 'filter', id: 'dc', name: 'Dichroic', x: 0, y: 0, angle: 315, length: 25, ftype: 'longpass', edge: 800, slope: 20, centre: 550, fwhm: 10, od: 1, tmax: 95, reflect: true }, { type: 'isolator', id: 'iso', name: 'Isolator', x: 0, y: -40, angle: 90, length: 5, axis: 0, extinction: 40 }, scr2d(0, -70, 90)]),
  tipped: B2d([src2d(), { type: 'mirror', id: 'm1', name: 'Mirror up', x: 0, y: 0, angle: 135, length: 25.4, tip: 10 }, { type: 'lens', id: 'l', name: 'Lens', x: 0, y: 30, angle: 90, diameter: 25.4, surfaces: [{ R: 50, k: 0, a2: 0, A: [], semi: null, coat: { mode: 'bare', R: 4 } }, { R: -50, k: 0, a2: 0, A: [], semi: null, coat: { mode: 'bare', R: 4 } }], gaps: [4], materials: [{ glass: 'N-BK7', abs: 0 }] }, scr2d(0, 80, -90)]),
  offcentre: B2d([src2d({ y: 3 }), { type: 'lens', id: 'l', name: 'Cyl', x: 0, y: 0, angle: 0, diameter: 25.4, cyl: 'out', surfaces: [{ R: 30, k: 0, a2: 0, A: [], semi: null, coat: { mode: 'bare', R: 4 } }, { R: null, k: 0, a2: 0, A: [], semi: null, coat: { mode: 'bare', R: 4 } }], gaps: [4], materials: [{ glass: 'N-BK7', abs: 0 }] }, { type: 'mirror', id: 'd', name: 'D mirror', x: 40, y: 3, angle: 135, length: 25.4, shape: 'd' }, scr2d(40, 50, -90)]),
  cylplane: B2d([src2d({ w0: 3, width: 9 }), { type: 'lens', id: 'l', name: 'Cyl', x: 0, y: 0, angle: 0, diameter: 25.4, cyl: 'plane', surfaces: [{ R: 40, k: 0, a2: 0, A: [], semi: null, coat: { mode: 'bare', R: 4 } }, { R: null, k: 0, a2: 0, A: [], semi: null, coat: { mode: 'bare', R: 4 } }], gaps: [4], materials: [{ glass: 'N-BK7', abs: 0 }] }, scr2d(60, 0, 180)]),
  ellipse: B2d([src2d({ w0: 3, width: 9 }), { type: 'mirror', id: 'm', name: 'Ellipse', x: 0, y: 0, angle: 135, length: 12, height: 5 }, scr2d(0, 60, -90)]),
  grating: B2d([src2d(), { type: 'grating', id: 'G', name: 'Grating', x: 0, y: 0, angle: 160, length: 25, lpmm: 600, blaze: 500, mode: 'reflect' }, { type: 'grating', id: 'G2', name: 'Grating T', x: -40, y: 0, angle: 0, length: 25, lpmm: 300, blaze: 500, mode: 'transmit' }]),
  stops: B2d([src2d({ w0: 2, width: 6 }), { type: 'stop', id: 's1', name: 'Slits', x: -50, y: 0, angle: 0, aperture: 0.3, outer: 20, shape: 'double', sep: 0.5, pitch: 0.2, count: 5, offset: 0, height: 0.4, side: 1 },
    { type: 'stop', id: 's2', name: 'Knife', x: -20, y: 0, angle: 0, aperture: 1, outer: 20, shape: 'knife', sep: 0.5, pitch: 0.2, count: 5, offset: 0.2, height: 0, side: 1 },
    { type: 'stop', id: 's3', name: 'Round', x: 10, y: 0, angle: 0, aperture: 1.5, outer: 20, shape: 'round', sep: 0.5, pitch: 0.2, count: 5, offset: 0, height: 0, side: 1 },
    { type: 'stop', id: 's4', name: 'Disc', x: 40, y: 0, angle: 0, aperture: 0.4, outer: 20, shape: 'disc', sep: 0.5, pitch: 0.2, count: 5, offset: 0, height: 0, side: 1 }, scr2d(80, 0, 180)]),
  fresnel: B2d([src2d({ w0: 3, width: 9 }), { type: 'lens', id: 'l', name: 'Fresnel', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 30, k: 0, a2: 0, A: [], semi: null, fresnel: 1, coat: { mode: 'bare', R: 4 } }, { R: null, k: 0, a2: 0, A: [], semi: null, coat: { mode: 'bare', R: 4 } }], gaps: [2], materials: [{ glass: 'N-BK7', abs: 0 }] }, scr2d(50, 0, 180)]),
  tippedlens: B2d([src2d(), { type: 'lens', id: 'l', name: 'Tipped lens', x: 0, y: 0, angle: 0, tip: 8, roll: 20, diameter: 25.4, cyl: 'plane', surfaces: [{ R: 50, k: 0, a2: 0, A: [], semi: null, coat: { mode: 'bare', R: 4 } }, { R: -50, k: 0, a2: 0, A: [], semi: null, coat: { mode: 'bare', R: 4 } }], gaps: [4], materials: [{ glass: 'N-BK7', abs: 0 }] }, { type: 'mirror', id: 'm', name: 'Tipped mirror', x: 40, y: 0, angle: 135, length: 25.4, tip: 12 }, scr2d(40, 50, -90)]),
  rim: B2d([src2d({ w0: 2, width: 6 }), { type: 'mirror', id: 'm', name: 'Pick-off', x: 0, y: 6.5, angle: 135, length: 12.7 }, scr2d(60, 0, 180), scr2d(0, 60, -90)]),
};

test('the compiled surface loop gives the JavaScript loop\u2019s field at every kind of surface it takes', async () => {
  const FW = await import('../../src/engines/field-wasm.js'), BT = await import('../../src/engines/beam-tree.js');
  FW.fieldWasmWays().clear();
  for (const [name, bench] of Object.entries(BENCHES)) {
    const B = await openBench(bench); B.trace();
    const E = await engine();
    const run = on => {
      FW.setFieldWasm(on);
      BT.popStepCache.map.clear(); BT.popStepCache.bytes = 0;
      const out = [];
      for (const sg of BT.popRun(E.TRACE.lastTrace.beams, BT.popSources(), {}).segs) { assert.equal(sg.eng, '2d', name); for (const k of ['re', 'im', 're2', 'im2']) out.push(sg.F0[k]); }
      return out;
    };
    const js = run(false), wasm = run(true);
    assert.ok(js.length >= 8, name + ': legs to compare');
    assert.equal(wasm.length, js.length, name);
    for (let i = 0; i < js.length; i++) same(wasm[i], js[i], name + ', array ' + i);
  }
  FW.setFieldWasm(true);
  // and between them the benches took the loop down each of its ways
  const ways = FW.fieldWasmWays();
  for (const w of ['out of plane', 'flat', 'outline', 'traced', 'turned', 'rising', 'reflected', 'refracted', 'bend 0', 'bend 1', 'bend 2', 'bend 3', 'cylinder 0', 'cylinder 1', 'cylinder 2',
    'polarisation 0', 'polarisation 1', 'polarisation 2', 'page trace', 'grating', 'stop', 'stop shape 0', 'stop shape 0 slits', 'stop shape 1', 'stop shape 2'])
    assert.ok(ways.has(w), 'the loop was asked to go: ' + w + ' (went: ' + [...ways].join(', ') + ')');
});

test('the phase-slope scan gives what the plain scan gives, on smooth, steep and rough fields', async () => {
  const { field2Slope } = await import('../../src/engines/field2d.js');
  // the scan as first written: every pair's angle worked out
  const plain = (F, axis) => {
    const N = F.N, d = axis === 'x' ? F.ax.d : F.ay.d, I = i => F.re[i] ** 2 + F.im[i] ** 2 + (F.re2 ? F.re2[i] ** 2 + F.im2[i] ** 2 : 0);
    let pk = 0; for (let i = 0; i < N * N; i++) pk = Math.max(pk, I(i));
    const floor = 1e-8 * pk;
    let g = 0;
    for (const [R, Q] of F.re2 ? [[F.re, F.im], [F.re2, F.im2]] : [[F.re, F.im]]) for (let j = 0; j < N - 1; j++) {
      let last = -1;
      for (let i = 0; i < N - 1; i++) {
        const o = axis === 'x' ? j * N + i : i * N + j, o2 = axis === 'x' ? o + 1 : o + N;
        if (R[o] * R[o] + Q[o] * Q[o] < floor || R[o2] * R[o2] + Q[o2] * Q[o2] < floor) { last = -1; continue; }
        const dph = Math.abs(Math.atan2(Q[o2] * R[o] - R[o2] * Q[o], R[o2] * R[o] + Q[o2] * Q[o]));
        if (last >= 0) g = Math.max(g, Math.min(dph, last) / d);
        last = dph;
      }
    }
    return g;
  };
  const N = 64, make = (amp, ph, two) => {
    const F = { N, re: new Float64Array(N * N), im: new Float64Array(N * N), ax: { d: 0.01 }, ay: { d: 0.013 } };
    if (two) { F.re2 = new Float64Array(N * N); F.im2 = new Float64Array(N * N); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i - N / 2 + 0.5, y = j - N / 2 + 0.5, a = amp(x, y), p = ph(x, y), o = j * N + i;
      F.re[o] = a * Math.cos(p); F.im[o] = a * Math.sin(p);
      if (two) { F.re2[o] = 0.3 * a * Math.cos(1.7 * p + 0.2 * x); F.im2[o] = 0.3 * a * Math.sin(1.7 * p + 0.2 * x); }
    }
    return F;
  };
  const gauss = (x, y) => Math.exp(-(x * x + y * y) / 200), r1 = rnd(N * N, 5), r2 = rnd(N * N, 9);
  const fields = {
    flat: make(gauss, () => 0.3), tilt: make(gauss, (x, y) => 0.4 * x - 0.9 * y), curved: make(gauss, (x, y) => 0.02 * (x * x + 2 * y * y), true),
    vortex: make((x, y) => Math.hypot(x, y) * gauss(x, y), (x, y) => 3 * Math.atan2(y, x), true), edge: make((x, y) => (Math.abs(x) < 9 ? 1 : 0) * gauss(0, y), (x, y) => 2.9 * x),
    backwards: make(gauss, (x, y) => 2.2 * x + 3.1 * y),
    rough: make((x, y) => 1 + r1[(y + N / 2 - 0.5) * N + x + N / 2 - 0.5], (x, y) => 20 * r2[(y + N / 2 - 0.5) * N + x + N / 2 - 0.5], true),
  };
  for (const [name, F] of Object.entries(fields)) for (const axis of ['x', 'y']) {
    const want = plain(F, axis), got = field2Slope(F, axis);
    assert.ok(Object.is(got, want), name + ' along ' + axis + ': ' + got + ' against ' + want);
    if (name !== 'flat') assert.ok(want > 0, name + ': a slope to find');
  }
  // the module's scan takes both axes in one pass and keeps the other for the call after: the same numbers asked in
  // either order, twice over, with another field between, after the field's own numbers change, and with the module off
  const { fieldWasm, setFieldWasm } = await import('../../src/engines/field-wasm.js');
  assert.ok(fieldWasm() && fieldWasm().slopes, 'the module has the scan');
  for (const [name, F] of Object.entries(fields)) {
    const wx = plain(F, 'x'), wy = plain(F, 'y');
    assert.ok(Object.is(field2Slope(F, 'y'), wy) && Object.is(field2Slope(F, 'x'), wx), name + ': y then x');
    assert.ok(Object.is(field2Slope(F, 'x'), wx) && Object.is(field2Slope(F, 'x'), wx), name + ': x twice');
    assert.ok(Object.is(field2Slope(F, 'x'), wx) && Object.is(field2Slope(fields.tilt, 'y'), plain(fields.tilt, 'y')) && Object.is(field2Slope(F, 'y'), wy), name + ': another field between');
    setFieldWasm(false);
    try { assert.ok(Object.is(field2Slope(F, 'x'), wx) && Object.is(field2Slope(F, 'y'), wy), name + ': the JavaScript scan'); } finally { setFieldWasm(true); }
  }
  const G = fields.curved;
  field2Slope(G, 'x');
  for (let i = 0; i < N * N; i++) { const x = i % N; const c = Math.cos(0.7 * x), s2 = Math.sin(0.7 * x), r = G.re[i]; G.re[i] = r * c - G.im[i] * s2; G.im[i] = r * s2 + G.im[i] * c; }
  const gy = field2Slope(G, 'y');
  assert.ok(Object.is(field2Slope(G, 'x'), plain(G, 'x')) && Object.is(field2Slope(G, 'y'), plain(G, 'y')), 'a field changed in place is scanned as it now stands');
  assert.ok(Object.is(gy, plain(G, 'y')), 'what was kept before a change along x is still its y slope: ' + gy);
});

test('a source’s launched field is kept between runs, and a run from it is the run from scratch', async () => {
  const B = await openBench(demo('youngs-double-slit')); B.trace();
  const E = await engine(), BT = await import('../../src/engines/beam-tree.js');
  const C = BT.popStepCache, wipe = () => { C.map.clear(); C.bytes = 0; BT.popSliceCache.map.clear(); BT.popSliceCache.bytes = 0; };
  const run = () => BT.popRun(E.TRACE.lastTrace.beams, BT.popSources(), { draw: true });
  wipe();
  const first = run(), launches = [...C.map.keys()].filter(k => k.startsWith('launch|'));
  assert.ok(launches.length > 0, 'the launch is kept');
  const again = run();
  assert.equal(again.segs[0].F0, first.segs[0].F0, 'the second run starts from the field kept');
  wipe();
  const fresh = run();
  assert.equal(fresh.segs.length, again.segs.length);
  fresh.segs.forEach((sg, i) => { for (const k of ['re', 'im', 're2', 'im2']) if (sg.F0[k]) same(again.segs[i].F0[k], sg.F0[k], 'segment ' + i + ' ' + k); if (sg.draw) same(again.segs[i].draw.lin, sg.draw.lin, 'segment ' + i + ' drawn'); });
});

test('the dipole array’s solve gives the same dipoles with the module and without it, by convolution and by the direct sum', async () => {
  const FW = await import('../../src/engines/field-wasm.js'), D = await import('../../src/core/dda.js');
  const lam = 1.064e-6, k = 2 * Math.PI / lam, mr = 1.45, mi = 0.002;
  const cases = [['sphere', 0.5e-6, 0.5e-6, 1500, null], ['cylinder', 0.3e-6, 0.9e-6, 900, null], ['spheroid', 0.4e-6, 0.7e-6, 300, null], ['capsule', 0.3e-6, 0.8e-6, 350, 100]];
  const made = [];
  for (const [shape, dia, L, nMax, fftFrom] of cases) {
    const lat = D.ddaPlan(shape, dia, L, k, Math.hypot(mr, mi), { nMax }), alpha = D.ddaAlpha(mr, mi, k, lat.d, 'ldr', [0, 0, 1], [1, 0, 0]);
    const E = D.ddaPlaneWave(lat, k, [0.6, 0, 0.8], [0.8, 0, 0, 0.3, -0.6, 0]), opts = fftFrom ? { fftFrom } : undefined;
    FW.setFieldWasm(false);
    const js = D.ddaSolveNow(D.ddaSolver(lat, k, alpha, opts), E);
    FW.setFieldWasm(true);
    const S = D.ddaSolver(lat, k, alpha, opts), w = D.ddaSolveNow(S, E);
    assert.ok(js.converged && js.iters > 1, shape + ': a solve to compare (' + lat.N + ' dipoles)');
    assert.equal(w.iters, js.iters, shape);
    same(w.p, js.p, shape + ', ' + lat.N + ' dipoles');
    made.push({ S, E, p: js.p, shape });
  }
  // (the module holds one lattice's boxes at a time: solvers taking turns each find their own laid out again)
  for (const m of made.concat(made)) same(D.ddaSolveNow(m.S, m.E).p, m.p, m.shape + ', after another lattice');
  const g0 = made[0].S.solve(made[0].E), g1 = made[1].S.solve(made[1].E);
  let a = g0.next(), b = g1.next();
  while (!a.done || !b.done) { if (!a.done) a = g0.next(); if (!b.done) b = g1.next(); }
  same(a.value.p, made[0].p, 'two solves a step at a time in turn, the first'); same(b.value.p, made[1].p, 'and the second');
  // the far field in 300 directions, each lattice
  const dirs = new Float64Array(900);
  for (let i = 0; i < 300; i++) { const th = Math.PI * (i + 0.5) / 300, ph = 11 * th; dirs[3 * i] = Math.sin(th) * Math.cos(ph); dirs[3 * i + 1] = Math.sin(th) * Math.sin(ph); dirs[3 * i + 2] = Math.cos(th); }
  for (const m of made) {
    FW.setFieldWasm(false);
    const js = D.ddaFar(m.S.lat, k, m.p, dirs);
    FW.setFieldWasm(true);
    same(D.ddaFar(m.S.lat, k, m.p, dirs), js, m.shape + ': the far field');
    same(D.ddaSolveNow(m.S, m.E).p, m.p, m.shape + ': a solve after a far field');
  }
  for (const w of ['convolution', 'direct sum', 'far field']) assert.ok(D.ddaWasmWays().has(w), 'the module was given: ' + w);
});

test('the shared sine and cosine is within a unit in the last place of the true values, over every range it takes', async () => {
  const { sinCosTo, quadFactors } = await import('../../src/core/special.js');
  const o = [0, 0], ulp = 2 ** -52;
  let worst = 0, n = 0;
  const check = x => {
    sinCosTo(x, o);
    const s = Math.sin(x), c = Math.cos(x);
    worst = Math.max(worst, Math.abs(o[0] - s), Math.abs(o[1] - c)); n++;
    // (Math's own may be a unit out too: two units between them at most, and never off the unit circle by more)
    assert.ok(Math.abs(o[0] - s) <= 2 * ulp && Math.abs(o[1] - c) <= 2 * ulp, 'at ' + x + ': ' + o + ' against ' + [s, c]);
    assert.ok(Math.abs(o[0] * o[0] + o[1] * o[1] - 1) <= 4 * ulp, 'on the unit circle at ' + x);
  };
  for (const span of [1e-9, 1e-3, 1, 10, 1e3, 1e5, 9.99e5]) { const R = rnd(4000, Math.round(span * 7) + 3); for (const r of R) check(2 * r * span); }
  // the quarter turns themselves and their neighbours, where a reduction that lost digits would show
  for (let q = -4000; q <= 4000; q += 7) for (const e of [-1e-9, -1e-15, 0, 1e-15, 1e-9]) check(q * Math.PI / 2 * (1 + e));
  for (const x of [0, -0, 5e-324, 1e-300, Math.PI, 999999.9]) check(x);
  sinCosTo(0, o); assert.ok(o[0] === 0 && o[1] === 1);
  // past its range, and no number at all: the browser's own
  for (const x of [1e6, -1e6, 3e9, 1e300]) { sinCosTo(x, o); assert.ok(Object.is(o[0], Math.sin(x)) && Object.is(o[1], Math.cos(x)), 'beyond its range at ' + x); }
  for (const x of [NaN, Infinity, -Infinity]) { sinCosTo(x, o); assert.ok(Number.isNaN(o[0]) && Number.isNaN(o[1])); }
  assert.ok(n > 30000 && worst <= 2 * ulp, 'worst ' + worst);
  // a phase that is an x part and a y part, from its axes' factors
  const N = 32, bx = 0.37, by = -0.21, dx = 0.11, dy = 0.07, [cx, sx] = quadFactors(N, bx, dx), [cy, sy] = quadFactors(N, by, dy);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i - N / 2) * dx, y = (j - N / 2) * dy, ph = bx * x * x + by * y * y;
    assert.ok(Math.abs(cx[i] * cy[j] - sx[i] * sy[j] - Math.cos(ph)) < 1e-15 && Math.abs(sx[i] * cy[j] + cx[i] * sy[j] - Math.sin(ph)) < 1e-15, 'the product of the axes at ' + [i, j]);
  }
});

test('the round field’s transform gives the JavaScript product bit for bit, at sizes of every remainder by four', async () => {
  const FW = await import('../../src/engines/field-wasm.js'), F = await import('../../src/engines/field.js');
  // (sizes in turn and again, so each finds its own kernel kept in the module, not the last one's)
  for (const N of [5, 64, 130, 257, 512, 64, 5]) {
    const Q = F.qdht(N), re = rnd(N, 11 + N), im = rnd(N, 97 + N);
    FW.setFieldWasm(false);
    const js = F.hankel(Q, 3.7, re, im), back = F.ihankel(Q, 3.7, js[0], js[1]);
    FW.setFieldWasm(true);
    const w = F.hankel(Q, 3.7, re, im), wBack = F.ihankel(Q, 3.7, w[0], w[1]);
    same(w[0], js[0], 'real part, ' + N + ' rings'); same(w[1], js[1], 'imaginary part, ' + N + ' rings');
    same(wBack[0], back[0], 'and back, real, ' + N + ' rings'); same(wBack[1], back[1], 'and back, imaginary, ' + N + ' rings');
  }
  assert.ok(FW.fieldWasmWays().has('round transform'), 'the module did the product');
});

test('a slice through beams that run together is the JavaScript slice bit for bit, down each of its ways', async () => {
  const FW = await import('../../src/engines/field-wasm.js'), E = await engine(), BT = await import('../../src/engines/beam-tree.js');
  const wipe = () => { BT.popStepCache.map.clear(); BT.popStepCache.bytes = 0; BT.popSliceCache.map.clear(); BT.popSliceCache.bytes = 0; };
  const mich = change => { const d = demo('michelson'); change(d.elements.find(e => e.type === 'source')); return d; };
  const benches = [['michelson', demo('michelson')], ['a line of its own', mich(s => { s.cmode = 'line'; s.coh = 20; })],
    ['a 2D field', mich(s => { s.popModel = '2d'; })], ['a 2D field, polarised at 45', mich(s => { s.popModel = '2d'; s.pol = 'linear'; s.polAngle = 45; })],
    ['levitated-trap', demo('levitated-trap')], ['fabry-perot', demo('fabry-perot')]];
  for (const [name, data] of benches) {
    const B = await openBench(data); B.trace();
    const beams = E.TRACE.lastTrace.beams, srcs = BT.popSources(), run = on => { FW.setFieldWasm(on); wipe(); return BT.popRun(beams, srcs, { draw: true, per: BT.popPerFor(beams, srcs) }); };
    const js = run(false), w = run(true);
    assert.equal(w.segs.length, js.segs.length, name);
    let groups = 0;
    w.segs.forEach((sg, i) => { const a = sg.draw, b = js.segs[i].draw; assert.equal(!!a, !!b, name); if (!a) return; if (a.members > 1) groups++;
      same(a.lin, b.lin, name + ', segment ' + i + ' drawn'); same(a.gs, b.gs, name + ', segment ' + i + ' gains'); same(a.Ys, b.Ys, name + ', segment ' + i + ' widths'); same(a.Yi, b.Yi, name + ', segment ' + i + ' inner widths'); });
    assert.ok(groups > 0, name + ' has beams that run together');
  }
  FW.setFieldWasm(true);
  const ways = FW.fieldWasmWays();
  for (const wy of ['grouped slice', 'grouped slice, in parts that do not cohere', 'grouped slice, rows on the narrow beam', 'grouped slice, two fields', 'grouped slice, a 2D field'])
    assert.ok(ways.has(wy), 'the slice went: ' + wy + ' (went: ' + [...ways].filter(x => x.startsWith('grouped')).join('; ') + ')');
});

test('a screen’s map is the JavaScript map bit for bit, down each of its ways', async () => {
  const FW = await import('../../src/engines/field-wasm.js'), E = await engine(), BT = await import('../../src/engines/beam-tree.js'), DIF = await import('../../src/engines/diffraction.js'), ST = await import('../../src/state/project.js');
  const mich = change => { const d = demo('michelson'); change(d.elements.find(e => e.type === 'source')); return d; };
  const benches = [['michelson', demo('michelson')], ['a 2D field', mich(s => { s.popModel = '2d'; s.popN = 128; })], ['a 2D field, polarised at 45', mich(s => { s.popModel = '2d'; s.popN = 128; s.pol = 'linear'; s.polAngle = 45; })],
    ['a tipped screen', (() => { const d = demo('michelson'); for (const e of d.elements) if (e.type === 'screen') e.tip = 4; return d; })()], ['a tipped mirror', (() => { const d = demo('michelson'); d.elements.find(e => e.type === 'mirror').tip = 0.01; return d; })()],
    ['pdh-lock', demo('pdh-lock')], ['czerny-turner', demo('czerny-turner')], ['maltese-cross', demo('maltese-cross')]];
  const flat = (v, out, key) => { if (v == null) return; if (typeof v === 'number') out.push([key, v]); else if (ArrayBuffer.isView(v)) out.push([key, v]); else if (Array.isArray(v)) v.forEach((x, i) => flat(x, out, key + '.' + i));
    else if (typeof v === 'object') for (const k of Object.keys(v)) { if (k !== 'sg' && k !== 'el' && k !== 'R') flat(v[k], out, key + '.' + k); } };
  let maps = 0;
  for (const [name, data] of benches) {
    const B = await openBench(data); B.trace();
    for (const el of ST.project.elements.filter(e => e.type === 'screen')) {
      const J = DIF.popScreenPrep(el); if (!J) continue;
      const R = BT.popRun(E.TRACE.lastTrace.beams, J.srcs, { keep: J.keep });
      const read = on => { FW.setFieldWasm(on); const o = []; flat(DIF.popDiffraction(el, R, { noStrehl: true, noTrap: true }), o, ''); return o; };
      const js = read(false), w = read(true);
      assert.equal(w.length, js.length, name);
      w.forEach(([k, v], i) => { assert.equal(k, js[i][0], name); if (typeof v === 'number') assert.ok(Object.is(v, js[i][1]) || v === js[i][1], name + ', ' + el.name + k + ': ' + v + ', the JavaScript gives ' + js[i][1]); else { same(v, js[i][1], name + ', ' + el.name + k); maps++; } });
    }
  }
  FW.setFieldWasm(true);
  assert.ok(maps > 20, 'maps were read');
  const ways = FW.fieldWasmWays();
  for (const wy of ['screen map', 'screen map, a 2D field', 'screen map, two fields', 'screen map, a tipped face'])
    assert.ok(ways.has(wy), 'the map went: ' + wy + ' (went: ' + [...ways].filter(x => x.startsWith('screen')).join('; ') + ')');
});

test('the surface loop leaves out samples whose neighbours are all dark, and gives the JavaScript loop’s field for lone bright samples wherever they stand in the blocks it judges by', async () => {
  const FW = await import('../../src/engines/field-wasm.js'), BT = await import('../../src/engines/beam-tree.js'), F2 = await import('../../src/engines/field2d.js');
  const d = demo('michelson');
  for (const e of d.elements) if (e.type === 'source') { e.popN = 128; e.popModel = '2d'; }
  const B = await openBench(d); B.trace();
  const E = await engine(), beams = E.TRACE.lastTrace.beams;
  E.ST.project.light.field = true;
  const R = BT.popRun(beams, BT.popSources(), {});
  let tried = 0;
  for (const sg of R.segs) {
    const par = R.segs.find(q => q.i === sg.b.parent);
    if (!par || !sg.b.ev || tried >= 4) continue;
    const Fend = par.leg.at(par.b.len), N = Fend.N;
    // the light: a few lone samples, at the corners and middles of the blocks of four, by the grid's rim, and next to
    // one another across a block's side; the rest exactly dark, or dark but not nothing
    for (const floor of [0, 1e-30]) for (const nan of [false, true]) {
      const F = Object.assign({}, Fend, { re: new Float64Array(N * N).fill(floor), im: new Float64Array(N * N), re2: new Float64Array(N * N), im2: new Float64Array(N * N).fill(floor) });
      const at = [[3, 3], [4, 4], [7, 8], [1, 1], [N - 3, N - 3], [N - 2, 5], [64, 64], [65, 67], [63, 60], [40, 91], [43, 92], [100, 31]];
      at.forEach(([i, j], q) => { const o = j * N + i; F.re[o] = 1 + 0.1 * q; F.im[o] = -0.5; F.re2[o] = 0.25 * q; F.im2[o] = 0.3; });
      if (nan) F.im[(N / 2 + 9) * N + N / 2 - 11] = NaN;
      const step = on => { FW.setFieldWasm(on); try { return F2.popSurface2(F, sg.b.ev, 1, false, sg.b.len, { Jin: par.b.J, Jout: sg.b.J, parIn: par.b.par, parOut: sg.b.par, compiled: true }).field; } finally { FW.setFieldWasm(true); } };
      const js = step(false), wa = step(true);
      let lit = 0;
      for (const k of ['re', 'im', 're2', 'im2']) { same(wa[k], js[k], 'leg ' + sg.i + ', ' + k + (nan ? ', a NaN among them' : '') + ', floor ' + floor); for (let o = 0; o < N * N; o++) if (js[k][o] !== 0) lit++; }
      assert.ok(lit > 0, 'leg ' + sg.i + ': light came through');
    }
    tried++;
  }
  assert.ok(tried >= 3, 'surfaces tried: ' + tried);
});
