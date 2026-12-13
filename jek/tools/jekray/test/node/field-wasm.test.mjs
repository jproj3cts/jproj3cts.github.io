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
    const BT = await import('../../src/engines/beam-tree.js'), DIF = await import('../../src/engines/diffraction.js');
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
  for (const w of ['mask', 'polarisation 0']) assert.ok(FW.fieldWasmWays().has(w), 'the examples send the compiled loop: ' + w);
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
