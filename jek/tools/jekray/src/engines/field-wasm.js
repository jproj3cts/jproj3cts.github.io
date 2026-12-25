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
/* What the module calls back for: the browser's own cos, sin and hypot (so its numbers are the JavaScript's), and the
   surface in hand for a surface step: its mask's formula, its coating, its outline (surfaceLoop sets WASM_MASK for the
   length of its call) */
let WASM_MASK = null, wasmMem = null;
const WASM_ENV = { env: {
  js_cos: Math.cos, js_sin: Math.sin, js_hypot2: (a, b) => Math.hypot(a, b), js_hypot3: (a, b, c) => Math.hypot(a, b, c), js_atan2: Math.atan2,
  mask_amp: (u, v) => WASM_MASK.amp(u, v), mask_delay: (u, v) => WASM_MASK.delay(u, v),
  mask_foot: (u, v, du, dv, out) => { const fp = WASM_MASK.foot(u, v, du, dv); if (!fp) return 0; new Float64Array(wasmMem.buffer, out, 3).set(fp); return 1; },
  mask_resets: (u0, v0, u1, v1) => WASM_MASK.resets(u0, v0, u1, v1),
  edge_fn: (u, v) => WASM_MASK.edge(u, v),
  pol_coef: (ci, u, v, out) => { new Float64Array(wasmMem.buffer, out, 4).set(WASM_MASK.coef(ci, u, v)); },
  trace_js: (x, y, out) => { const r = WASM_MASK.trace(x, y); if (!r[4]) return 0; const M = new Float64Array(wasmMem.buffer, out, 18); for (let k = 0; k < 18; k++) M[k] = +r[k]; return 1; },
} };
const wasmBytes = () => { const s = atob(FIELD_WASM), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
function wasmTake(instance) {
  const X = instance.exports, mem = X.memory, tables = new Map();
  wasmMem = mem;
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
  // a round field's kernel for its grid size (qdht's C), at the foot of the pile like the tables: 0 if there is no room
  const kernels = new Map();
  const kernelFor = Q => {
    let at = kernels.get(Q.N);
    if (at !== undefined) return at;
    X.mem_reset(mark);
    at = Q.N <= 2048 ? X.mem_alloc(8 * Q.N * Q.N) : 0;
    if (at) { mark = X.mem_mark(); f64(at, Q.N * Q.N).set(Q.C); }
    kernels.set(Q.N, at);
    return at;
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
    /* a whole step along the beam (field2Propagate): the x plan along every row, the y plan along every column, then
       every sample turned by the step's own phase (c, s), the pair in the module from first to last: new arrays */
    propagate(RE, IM, N, opsX, opsY, c, s) {
      const T = tablesFor(N), pr = put(RE), pi = put(IM), tr = room(N * N), ti = room(N * N);
      wasmWays.add('whole step');
      const plan = ops => {
        const po = X.mem_alloc(24 * ops.length), list = [];
        for (const P of ops) list.push(P.op === 'dft' ? [0, P.sign, 0] : P.op === 'rev' ? [1, 0, 0] : [2, put(P.c), put(P.s)]);
        f64(po, 3 * ops.length).set(list.flat());
        return po;
      };
      X.axis_apply(pr, pi, N, N, plan(opsX), opsX.length, T.tw, T.rev);
      X.transpose(pr, tr, N); X.transpose(pi, ti, N);
      X.axis_apply(tr, ti, N, N, plan(opsY), opsY.length, T.tw, T.rev);
      X.transpose(tr, pr, N); X.transpose(ti, pi, N);
      X.rotate(pr, pi, N * N, c, s);
      const out = [Float64Array.from(f64(pr, N * N)), Float64Array.from(f64(pi, N * N))];
      done();
      return out;
    },
    /* the rows of a pair added up under each cut's weights (hs: a [real, imaginary] pair a cut), every cut of a leg in
       one pass over the field: a [real, imaginary] pair of sums a cut */
    cuts(RE, IM, N, hs) {
      wasmWays.add('cuts together');
      const n = hs.length, pr = put(RE), pi = put(IM), ph = room(2 * N * n), po = room(2 * N * n), H = f64(ph, 2 * N * n);
      hs.forEach((h, k) => { H.set(h[0], 2 * N * k); H.set(h[1], 2 * N * k + N); });
      X.cut_lines(pr, pi, N, ph, n, po);
      const out = hs.map((h, k) => [Float64Array.from(f64(po + 16 * N * k, N)), Float64Array.from(f64(po + 16 * N * k + 8 * N, N))]);
      done();
      return out;
    },
    /* A screen's map (popDiffraction), launch by launch: its seven maps and the strongest launch's field kept in the
       module while the launches are added, then read back. null where there is no room for a map this size.
       launch(parts, cU, cV, H, dom, stokes): parts of { D: mapPart's, c }; cross(to): the cross terms so far taken into
       to and cleared, as popDiffraction's flush; end(map, inc, pm): the sums written out. */
    screenMap(MN) {
      const n = MN * MN, base = X.mem_alloc(4 * 11 * n);
      if (!base) { done(); return null; }
      const f32 = (p, len) => new Float32Array(mem.buffer, p, len);
      f32(base, 11 * n).fill(0);
      const at = k => base + 4 * k * n, hold = X.mem_mark();
      return {
        launch(parts, cU, cV, H, dom, stokes, mean) {
          const F = 27, head = new Float64Array(parts.length * F);
          if (parts.length > 64) throw new Error('more arrivals than the map kernel takes');
          parts.forEach((P, q) => { const D = P.D, J = D.J;
            head.set([D.two ? 1 : 0, D.x ? put(D.x) : 0, put(D.re), put(D.im), D.re2 ? put(D.re2) : 0, D.re2 ? put(D.im2) : 0, D.two ? D.N : D.x.length, D.dx, D.dy, D.k, D.cz, D.bR, D.bx, D.by,
              J[0], J[1], J[2], J[3], D.g, D.ly, D.lz, D.tip, D.hx, D.ez, D.lcz, D.p, P.c], q * F); });
          const ph = put(head), ps = put(Float64Array.from(stokes));
          X.screen_map(ph, parts.length, MN, cU, cV, H, dom ? 1 : 0, mean ? 1 : 0, mean ? room(2 * parts.length * parts.length * MN) : 0, at(0), at(1), at(2), at(3), at(4), at(5), at(6), at(7), ps);
          const S = f64(ps, 4); stokes[0] = S[0]; stokes[1] = S[1]; stokes[2] = S[2]; stokes[3] = S[3];
          X.mem_reset(hold);
          wasmWays.add('screen map'); if (mean) wasmWays.add('screen map, means over its pixels'); if (parts.some(P => P.D.two)) wasmWays.add('screen map, a 2D field'); if (parts.some(P => P.D.re2)) wasmWays.add('screen map, two fields'); if (parts.some(P => P.D.tip)) wasmWays.add('screen map, a tipped face');
        },
        cross(to) { const xr = f32(at(2), n), xi = f32(at(3), n); for (let i = 0; i < n; i++) { if (xr[i] || xi[i]) to[i] += Math.hypot(xr[i], xi[i]); xr[i] = 0; xi[i] = 0; } },
        peek(to) { to.set(f32(at(0), n)); return to; },      // the map so far, between launches
        end(map, inc, pm) { map.set(f32(at(0), n)); inc.set(f32(at(1), n)); pm.take(f32(at(4), n), f32(at(5), n), f32(at(6), n), f32(at(7), 4 * n)); done(); },
      };
    },
    /* popGroupCut's rows: each member's cut (parts: { c, x0, cx, cz, kn, J, par, dz }), the samples across the slice
       (M of them over Yg, half of them over Yin unless even), the coherence modes' weights (or null): { x, I, dys, sumC,
       sumI }, or null where a cut is not held as the module reads it */
    groupRows(parts, M, Yg, Yin, even, cm) {
      const n = parts.length, F = 18;
      if (n > 64 || (cm && !cm.length)) return null;
      for (const p of parts) { const c = p.c; if (!(c.x instanceof Float64Array && c.re instanceof Float64Array && c.im instanceof Float64Array) || (c.re2 && !(c.re2 instanceof Float64Array && c.im2 instanceof Float64Array))) return null; }
      const head = new Float64Array(n * F);
      parts.forEach((p, q) => { const c = p.c, J = p.J;
        head.set([put(c.x), put(c.re), put(c.im), c.re2 ? put(c.re2) : 0, c.re2 ? put(c.im2) : 0, c.x.length, c.sym ? 1 : 0, c.b, p.x0, p.cx, p.cz, p.kn, p.par ? -1 : 1, J[0], J[1], J[2], J[3], p.dz], q * F); });
      const ph = put(head), pm = cm ? room(cm.length * n) : 0;
      if (cm) cm.forEach((k, j) => f64(pm + 8 * n * j, n).set(k));
      const ps = room(2 * n * n + 6 * n), po = room(3 * M + 2);
      X.group_rows(ph, n, M, Yg, Yin, even ? 1 : 0, pm, cm ? cm.length : 0, ps, po, po + 8 * M, po + 16 * M, po + 24 * M);
      const sums = f64(po + 24 * M, 2), out = { x: Float64Array.from(f64(po, M)), I: Float64Array.from(f64(po + 8 * M, M)), dys: even ? null : Float64Array.from(f64(po + 16 * M, M)), sumC: sums[0], sumI: sums[1] };
      done();
      wasmWays.add('grouped slice');
      if (cm) wasmWays.add('grouped slice, in parts that do not cohere');
      if (!even) wasmWays.add('grouped slice, rows on the narrow beam');
      if (parts.some(p => p.c.re2)) wasmWays.add('grouped slice, two fields');
      if (parts.some(p => !p.c.sym)) wasmWays.add('grouped slice, a 2D field');
      return out;
    },
    /* hankelCore's product: the round field's kernel times a line (gr, gi), times scale: [re, im], or null where the
       kernel has no room in the module */
    hankel(Q, gr, gi, scale) {
      const N = Q.N, pc = kernelFor(Q);
      if (!pc) return null;
      const a = put(gr), b = put(gi), o = room(2 * N);
      X.hankel(pc, N, a, b, scale, o, o + 8 * N);
      const out = [Float64Array.from(f64(o, N)), Float64Array.from(f64(o + 8 * N, N))];
      done();
      wasmWays.add('round transform');
      return out;
    },

    /* field2Slope along x and along y, in one pass over the field: [along x, along y] */
    slopes(F) {
      const N = F.N, a = put(F.re), b = put(F.im), c = F.re2 ? put(F.re2) : 0, d = F.re2 ? put(F.im2) : 0, l = room(N), o = room(2);
      X.slope2(a, b, c, d, N, F.ax.d, F.ay.d, l, o);
      const out = [f64(o, 2)[0], f64(o, 2)[1]];
      done();
      return out;
    },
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
    /* the surface step's loop over samples under a polarised field (see popSurface2, which lays out P and gives the
       surface's callbacks): the field out (written into the four arrays of into), the edges' step and ripple by sample, and the loop's sums */
    surfaceLoop(P, F, tab, cb, into) {
      const N = F.N, NN = N * N, pp = put(P), a = put(F.re), b = put(F.im), c = put(F.re2), d = put(F.im2);
      const o = [room(NN), room(NN), room(NN), room(NN), room(NN), room(NN)], rows = room(9 * N + ((N + 3) >> 2) ** 2), pt = put(tab), res = room(10), ps = put(cb.slits || [0]);
      // (tests: which of the loop's ways have been taken)
      for (const [k, w] of [[172, 'page trace'], [175, 'grating'], [177, 'stop'], [84, 'out of plane'], [86, 'flat'], [88, 'mask'], [89, 'outline'], [90, 'traced'], [92, 'turned'], [97, 'rising'], [107, 'reflected'], [108, 'refracted'], [119, 'quarter turn']]) if (P[k]) wasmWays.add(w);
      wasmWays.add('bend ' + P[85]); wasmWays.add('cylinder ' + P[87]); wasmWays.add('polarisation ' + P[91]); if (P[177]) wasmWays.add('stop shape ' + P[178] + (P[184] >= 0 ? ' slits' : ''));
      WASM_MASK = cb;
      try { X.surface_loop(pp, N, a, b, c, d, o[0], o[1], o[2], o[3], o[4], o[5], rows, pt, tab.length, res, ps); } finally { WASM_MASK = null; }
      const take = p => Float64Array.from(f64(p, NN)), R = Array.from(f64(res, 10));
      into.forEach((A, k) => A.set(f64(o[k], NN)));
      const out = { EM: R[9] ? take(o[4]) : null, EQ: R[9] ? take(o[5]) : null, sums: R };
      done();
      return out;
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
  try { WASM_MOD = new WebAssembly.Module(wasmBytes()); WASM_K = wasmTake(new WebAssembly.Instance(WASM_MOD, WASM_ENV)); } catch (err) { WASM_K = null; }
  return WASM_K;
}
/* the page's own: compiled without holding the page up, the kernels the JavaScript's until it is in */
let wasmKStarted = null;
export function fieldWasmStart() {
  if (WASM_K || typeof WebAssembly === 'undefined') return Promise.resolve(!!WASM_K);
  return wasmKStarted || (wasmKStarted = WebAssembly.instantiate(wasmBytes(), WASM_ENV).then(r => { if (!WASM_K) { WASM_MOD = r.module; WASM_K = wasmTake(r.instance); } return true; }, () => false));
}
/* A second copy of the module with memory of its own, for work that keeps its arrays there from one call to the next
   (the dipole array's sums, core/dda.js): { X: its exports, mem, base: where its pile starts }, or null. The field's
   kernels above let their memory go after every call, and so cannot share theirs with it. */
let WASM_MOD = null, wasmSpareI;
export function wasmSpare() {
  if (wasmKOff) return null;
  if (wasmSpareI !== undefined) return wasmSpareI;
  if (!WASM_MOD) fieldWasm();
  if (!WASM_MOD) return null;                    // (not compiled yet, on a page: asked again next time)
  try { const I = new WebAssembly.Instance(WASM_MOD, WASM_ENV); wasmSpareI = { X: I.exports, mem: I.exports.memory, base: I.exports.mem_mark() }; } catch (err) { wasmSpareI = null; }
  return wasmSpareI;
}
/* (tests) the ways the compiled kernels have been asked to go since the page loaded */
const wasmWays = new Set();
export const fieldWasmWays = () => wasmWays;
/* (tests) the kernels switched off or on again; whether they are in */
export function setFieldWasm(on) { wasmKOff = !on; }
export const fieldWasmOn = () => !wasmKOff && !!WASM_K;
