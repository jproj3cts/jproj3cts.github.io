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
});
