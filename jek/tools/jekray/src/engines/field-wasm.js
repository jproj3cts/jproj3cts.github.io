import { FIELD_WASM } from './field-wasm-bin.js';

/* ---------- The field's array kernels in WebAssembly ----------
   The 2D field's heaviest loops over whole arrays (the transforms along every line of a grid, the sums over it) are
   also written in Rust (wasm/src/lib.rs) and compiled to the module in field-wasm-bin.js. Each is the JavaScript's own
   sums in the same order, so the numbers are the same to the last bit; the tests hold the two against each other.
   The JavaScript in field2d.js stays as it is and runs wherever the module does not: before it is ready on the page
   (a browser's page may not compile one of this size without waiting, so ui/boot.js starts it and the first fields
   are the JavaScript's), in a browser without WebAssembly's 128-bit instructions, or with it switched off (setFieldWasm).
   A worker and Node take it at once.

   fieldWasm() gives the kernels, or null. Arrays are copied into the module's memory for a call and the answers
   copied out: its memory is a pile that only grows, the tables for each grid size kept at its foot and each call's
   scratch let go after it. */
let WASM_K = null, wasmKTried = false, wasmKOff = false;
const wasmBytes = () => { const s = atob(FIELD_WASM), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
function wasmTake(instance) {
  const X = instance.exports, mem = X.memory, tables = new Map();
  let mark = X.mem_mark();
  const f64 = (p, n) => new Float64Array(mem.buffer, p, n);
  // the transform's tables for n, at the foot of the pile: asked for before a call's scratch
  const tablesFor = n => {
    let T = tables.get(n);
    if (T) return T;
    X.mem_reset(mark);
    const tw = X.mem_alloc(16 * n), rev = X.mem_alloc(4 * n);
    mark = X.mem_mark();
    const c = new Float64Array(n / 2), s = new Float64Array(n / 2), t = f64(tw, 2 * n), r = new Uint32Array(mem.buffer, rev, n);
    // (fftTable's own numbers, each stage's laid in a row: see fft in wasm/src/lib.rs)
    for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(2 * Math.PI * i / n); s[i] = Math.sin(2 * Math.PI * i / n); }
    let o = 0;
    for (let len = 4; len <= n; len <<= 1) { const h = len >> 1, st = n / len; for (let k = 0; k < h; k++) { t[o + k] = c[k * st]; t[o + h + k] = s[k * st]; } o += len; }
    r[0] = 0;
    for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; r[i] = j; }
    T = { tw, rev };
    tables.set(n, T);
    return T;
  };
  const put = A => { const p = X.mem_alloc(8 * A.length); f64(p, A.length).set(A); return p; };
  const room = n => { const p = X.mem_alloc(8 * n); return p; };
  const done = () => X.mem_reset(mark);
  return {
    /* one line transformed in place (fft, or cdft where centred) */
    fft(re, im, sign, centred) {
      const n = re.length, T = tablesFor(n), pr = put(re), pi = put(im);
      X.fft_line(pr, pi, n, T.tw, T.rev, sign, centred ? 1 : 0);
      re.set(f64(pr, n)); im.set(f64(pi, n)); done();
    },
    /* a plan's steps (axisPlan's ops) along every row of an N by N pair, or every column: new arrays */
    axis(RE, IM, N, alongY, ops) {
      const T = tablesFor(N), src = put(RE), srcI = put(IM);
      let pr = src, pi = srcI;
      if (alongY) { pr = room(N * N); pi = room(N * N); X.transpose(src, pr, N); X.transpose(srcI, pi, N); }
      const po = X.mem_alloc(24 * ops.length), list = [];
      for (const P of ops) list.push(P.op === 'dft' ? [0, P.sign, 0] : P.op === 'rev' ? [1, 0, 0] : [2, put(P.c), put(P.s)]);
      f64(po, 3 * ops.length).set(list.flat());
      X.axis_apply(pr, pi, N, N, po, ops.length, T.tw, T.rev);
      if (alongY) { X.transpose(pr, src, N); X.transpose(pi, srcI, N); pr = src; pi = srcI; }
      const out = [Float64Array.from(f64(pr, N * N)), Float64Array.from(f64(pi, N * N))];
      done();
      return out;
    },
    /* popStats2's sums: [p, mx, my, mxx, myy, peak, ps] */
    stats(F) {
      const N = F.N, a = put(F.re), b = put(F.im), c = F.re2 ? put(F.re2) : 0, d = F.re2 ? put(F.im2) : 0, o = room(8);
      X.stats2(a, b, c, d, N, F.ax.d, F.ay.d, o);
      const out = Array.from(f64(o, 7));
      done();
      return out;
    },
    /* the surface step's spectrum along an axis, added into P (c, s: the phase factor by sample) */
    specPower(R, I, N, alongY, c, s, P) {
      const T = tablesFor(N), pr = put(R), pi = put(I), pc = put(c), ps = put(s), pp = put(P), lr = room(N), li = room(N);
      X.spec_power(pr, pi, N, alongY ? 1 : 0, pc, ps, pp, lr, li, T.tw, T.rev);
      P.set(f64(pp, N)); done();
    },
    /* field2Fill's sums for one component, added into mx, my, sx, sy */
    fillSums(R, I, N, hop, mx, my, sx, sy) {
      const T = tablesFor(N), pr = put(R), pi = put(I), p = [mx, my, sx, sy].map(put), a = room(N), b = room(N);
      X.fill_sums(pr, pi, N, hop, p[0], p[1], p[2], p[3], a, b, T.tw, T.rev);
      [mx, my, sx, sy].forEach((A, k) => A.set(f64(p[k], N))); done();
    },
  };
}
export function fieldWasm() {
  if (wasmKOff) return null;
  if (WASM_K || wasmKTried) return WASM_K;
  wasmKTried = true;
  // (a browser's page refuses to compile a module this size on the spot, and throws: it waits for fieldWasmStart)
  try { WASM_K = wasmTake(new WebAssembly.Instance(new WebAssembly.Module(wasmBytes()), {})); } catch (err) { WASM_K = null; }
  return WASM_K;
}
/* the page's own: compiled without holding the page up, the kernels the JavaScript's until it is in */
let wasmKStarted = null;
export function fieldWasmStart() {
  if (WASM_K || typeof WebAssembly === 'undefined') return Promise.resolve(!!WASM_K);
  return wasmKStarted || (wasmKStarted = WebAssembly.instantiate(wasmBytes(), {}).then(r => { if (!WASM_K) WASM_K = wasmTake(r.instance); return true; }, () => false));
}
/* (tests) the kernels switched off or on again; whether they are in */
export function setFieldWasm(on) { wasmKOff = !on; }
export const fieldWasmOn = () => !wasmKOff && !!WASM_K;
