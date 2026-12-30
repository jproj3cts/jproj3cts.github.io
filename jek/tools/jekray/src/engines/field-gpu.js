import { WGSL_AT, WGSL_CUTPLAN, WGSL_CUTS, WGSL_EDGE, WGSL_FILL, WGSL_FILLFFT, WGSL_LAUNCH, WGSL_LINE, WGSL_MARG, WGSL_PLAN, WGSL_REDUCE, WGSL_SCALE, WGSL_SLOPE, WGSL_STATS, WGSL_STEEP, WGSL_SURFACE } from './field-gpu-wgsl.js';

/* ---------- The 2D field on the graphics card (WebGPU) ----------
   A field's samples stay on the card from its launch to its slices: F.g = { s, p }, two buffers of [re, im] a sample
   in 32 bits, in place of F.re, im, re2, im2. Each step is a compute pass or a few (field-gpu-wgsl.js); nothing comes
   back but the few sums the engine's next decision needs (a field's power, moments and slopes, a surface's sums) and
   the cuts the slices are drawn from. A read-back is the only thing that waits, so whatever asks for one is a
   generator that yields its promise (see popRunCard in beam-tree.js).
   The buffers a run takes are its own until the run ends (gpuBegin, gpuEnd): then they go back to be used again. */

let GPU = null, gpuStarted = null, gpuOff = false;
/* the most sums kept on the card between reads, for each size of grid */
const KEPT_MAX = 2048;
/* (one channel for every turn of a wait: a new one each time is never closed) */
let turnCh = null;
const turnQ = [];
const turn = () => new Promise(r => {
  if (!turnCh) { turnCh = new MessageChannel(); turnCh.port1.onmessage = () => { const f = turnQ.shift(); if (f) f(); }; }
  turnQ.push(r); turnCh.port2.postMessage(0);
});

const gpuInfoOf = info => ({ vendor: info.vendor || '', arch: info.architecture || '', name: info.description || info.device || '', soft: !!info.isFallbackAdapter || /swiftshader|llvmpipe|software/i.test((info.vendor || '') + (info.architecture || '') + (info.description || '')) });
/* The card found and its passes compiled: true once it can be used. Asked once; a card lost is asked for again. */
export function fieldGpuStart() {
  if (gpuStarted) return gpuStarted;
  gpuStarted = (async () => {
    try {
      if (typeof navigator === 'undefined' || !navigator.gpu) return false;
      const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!ad) return false;
      const want = {};
      for (const k of ['maxStorageBufferBindingSize', 'maxBufferSize']) want[k] = Math.min(ad.limits[k], 2 ** 30);
      const device = await ad.requestDevice({ requiredLimits: want, requiredFeatures: ad.features.has('timestamp-query') ? ['timestamp-query'] : [] });
      const info = ad.info || {};
      const pipe = code => device.createComputePipelineAsync({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint: 'main' } });
      const [line, cuts, stats, reduce, surface, slope, edge, scale, fill, steep, plan, fillfft, marg, cutplan, launch, at] = await Promise.all([WGSL_LINE, WGSL_CUTS, WGSL_STATS, WGSL_REDUCE, WGSL_SURFACE, WGSL_SLOPE, WGSL_EDGE, WGSL_SCALE, WGSL_FILL, WGSL_STEEP, WGSL_PLAN, WGSL_FILLFFT, WGSL_MARG, WGSL_CUTPLAN, WGSL_LAUNCH, WGSL_AT].map(pipe));
      GPU = { device, pipes: { line, cuts, stats, reduce, surface, slope, edge, scale, fill, steep, plan, fillfft, marg, cutplan, launch, at }, sizes: new Map(), uni: new Map(), temp: [], enc: null, slot: 0, cutJobs: [], fillJobs: [], cutAt: 0, reads: 0, waited: 0,
        limit: want.maxStorageBufferBindingSize, ts: device.features.has('timestamp-query'),
        info: gpuInfoOf(info) };
      // (a refusal no call throws for, memory run out or a pass the driver will not do, leaves the numbers wrong: noted, see gpuFault)
      const mine = GPU;
      device.onuncapturederror = e => { mine.fault = (e.error && e.error.message) || 'refused'; };
      device.lost.then(() => { if (GPU === mine) { GPU = null; gpuStarted = null; } });
      return true;
    } catch (err) { GPU = null; return false; }
  })();
  return gpuStarted;
}
/* what has gone wrong on the card since it was found, or '' */
export const gpuFault = () => (GPU ? GPU.fault || '' : 'lost');
/* The card let go of, with whatever it had under way: the next to ask for it starts it afresh */
export function gpuDrop() { const G = GPU; GPU = null; gpuStarted = null; if (G) try { G.device.destroy(); } catch (err) { /* gone already */ } }
/* Whether the browser has a card, and whether that is a software renderer, before anything is made for it: { soft } or null */
let gpuPeek = null;
export function fieldGpuPeek() {
  return gpuPeek || (gpuPeek = (async () => {
    try {
      const ad = typeof navigator !== 'undefined' && navigator.gpu ? await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }) : null;
      return ad ? gpuInfoOf(ad.info || {}) : null;
    } catch (err) { return null; }
  })());
}
/* the card's engine, or null (not asked for yet, none here, or switched off) */
export const fieldGpu = () => (gpuOff ? null : GPU);
/* (tests) the card switched off or on again */
export function setFieldGpu(on) { gpuOff = !on; }
/* what the card is, for the page: { vendor, arch, name, soft } (soft: a software renderer, slower than the processor) */
export const fieldGpuInfo = () => (GPU ? GPU.info : null);
/* the largest grid the card's buffers hold (the sums are 32 bytes a sample) */
export const fieldGpuMaxN = () => (GPU ? 2 ** Math.floor(Math.log2(Math.sqrt(GPU.limit / 32))) : 0);

const U = () => GPUBufferUsage;
/* what one grid size keeps: its field buffers, the sums' levels, the transform's table */
function gpuSizeOf(N) {
  const G = GPU;
  let Z = G.sizes.get(N);
  if (Z) return Z;
  // (another grid's buffers are let go: a bench's fields are nearly always one size)
  for (const [n, z] of G.sizes) if (n !== N && !z.out.length) { for (const b of z.all) b.destroy(); G.sizes.delete(n); }
  const NN = N * N, d = G.device, all = [];
  const mk = (size, usage) => { const b = d.createBuffer({ size: Math.max(16, Math.ceil(size / 4) * 4), usage }); all.push(b); return b; };
  const levels = [];
  for (let c = NN; ; c = Math.ceil(c / 64)) { levels.push({ count: c, buf: mk(32 * c, U().STORAGE | U().COPY_SRC) }); if (c === 1) break; }
  const tw = new Float32Array(2 * N);
  for (let i = 0; i < N / 2; i++) { tw[2 * i] = Math.cos(2 * Math.PI * i / N); tw[2 * i + 1] = Math.sin(2 * Math.PI * i / N); }
  Z = { N, NN, all, mk, pool: [], out: [], levels, tw, bits: Math.log2(N), wg: Math.ceil(N / 16),
    emq: mk(16 * NN, U().STORAGE), scratch: [mk(8 * NN, U().STORAGE), mk(8 * NN, U().STORAGE)],
    kept: mk(32 * KEPT_MAX, U().STORAGE | U().COPY_SRC | U().COPY_DST), keptRead: mk(32 * KEPT_MAX, U().MAP_READ | U().COPY_DST), slot: 0,
    fieldRead: mk(16 * NN, U().MAP_READ | U().COPY_DST), cutsOut: null, cutsRead: null, cutCap: 0, tabs: new Map() };
  Z.red = levels.slice(0, -1).map((L, k) => ({ g: bind(G.pipes.reduce, [uniform(new Uint32Array([L.count, 0, 0, 0])), L.buf, levels[k + 1].buf]), n: Math.ceil(Math.ceil(L.count / 64) / 64) }));
  G.sizes.set(N, Z);
  return Z;
}
/* a small buffer of a pass's numbers, kept by what it holds (the transform's stages are the same every step) */
function uniform(T) {
  const G = GPU, by = new Uint8Array(T.buffer, T.byteOffset, T.byteLength);
  let key = '';
  for (let i = 0; i < by.length; i++) key += String.fromCharCode(by[i]);
  let b = G.uni.get(key);
  if (!b) { b = G.device.createBuffer({ size: Math.max(16, Math.ceil(by.length / 16) * 16), usage: U().UNIFORM | U().COPY_DST }); G.device.queue.writeBuffer(b, 0, by); G.uni.set(key, b); }
  return b;
}
const bind = (p, list) => GPU.device.createBindGroup({ layout: p.getBindGroupLayout(0), entries: list.map((b, k) => ({ binding: k, resource: { buffer: b } })) });
/* numbers for one pass only, let go when the run ends */
function tempData(T, usage) {
  const b = GPU.device.createBuffer({ size: Math.max(16, Math.ceil(T.byteLength / 4) * 4), usage: (usage || U().STORAGE) | U().COPY_DST });
  GPU.device.queue.writeBuffer(b, 0, T); GPU.temp.push(b);
  return b;
}
const enc = () => GPU.enc || (GPU.enc = GPU.device.createCommandEncoder());
/* (tests) the card's own time by kind of pass, where it offers timestamps: gpuProfile(true) starts keeping them,
   gpuProfileRead() brings them back (a promise of { kind: [ms, passes] }, or null where there are none) */
let gpuProf = null;
export function gpuProfile(on) {
  if (gpuProf) { gpuProf.qs.destroy(); gpuProf.res.destroy(); gpuProf.rd.destroy(); gpuProf = null; }
  if (!on || !GPU || !GPU.ts) return false;
  const d = GPU.device, cap = 4096;
  gpuProf = { cap, n: 0, kinds: [], qs: d.createQuerySet({ type: 'timestamp', count: cap }),
    res: d.createBuffer({ size: 8 * cap, usage: U().QUERY_RESOLVE | U().COPY_SRC }), rd: d.createBuffer({ size: 8 * cap, usage: U().MAP_READ | U().COPY_DST }) };
  return true;
}
export async function gpuProfileRead() {
  const P = gpuProf;
  if (!P || !P.n) return null;
  submit();
  enc().resolveQuerySet(P.qs, 0, P.n, P.res, 0); enc().copyBufferToBuffer(P.res, 0, P.rd, 0, 8 * P.n);
  submit();
  await mapped(P.rd);
  const T = new BigInt64Array(P.rd.getMappedRange(0, 8 * P.n)), o = {};
  P.kinds.forEach((k, i) => { const dt = Number(T[2 * i + 1] - T[2 * i]) / 1e6; const a = o[k] || (o[k] = [0, 0]); a[0] += dt > 0 ? dt : 0; a[1]++; });
  P.rd.unmap();
  if (P.n >= P.cap) o['(more passes not kept)'] = [0, 0];
  P.n = 0; P.kinds = [];
  return o;
}
function beginPass(kind) {
  const P = gpuProf;
  if (!P || P.n + 2 > P.cap) return enc().beginComputePass();
  const k = P.n;
  P.n += 2; P.kinds.push(kind);
  return enc().beginComputePass({ timestampWrites: { querySet: P.qs, beginningOfPassWriteIndex: k, endOfPassWriteIndex: k + 1 } });
}
function pass(pipe, group, x, y) {
  const kinds = GPU.kinds || (GPU.kinds = new Map(Object.entries(GPU.pipes).map(([k, p]) => [p, k])));
  const ps = beginPass(kinds.get(pipe) || 'other');
  ps.setPipeline(pipe); ps.setBindGroup(0, group); ps.dispatchWorkgroups(x, y === undefined ? 1 : y); ps.end();
}
const submit = () => { if (GPU.enc) { GPU.device.queue.submit([GPU.enc.finish()]); GPU.enc = null; } };
/* a field's pair of buffers, the run's until it ends */
function take(Z) {
  const one = () => Z.pool.pop() || Z.mk(8 * Z.NN, U().STORAGE | U().COPY_DST | U().COPY_SRC);
  const g = { s: one(), p: one(), N: Z.N };
  Z.out.push(g.s, g.p);
  return g;
}
/* What a run has taken so far goes back, its one-pass numbers are let go (also part way through one worked out in lots) */
export function gpuFree() {
  submit();
  for (const Z of GPU.sizes.values()) { Z.pool.push(...Z.out); Z.out = []; }
  for (const b of GPU.temp) b.destroy();
  GPU.temp = [];
}
/* A run's start and end: what it took goes back, its one-pass numbers are let go */
export function gpuBegin() { if (GPU) { for (const Z of GPU.sizes.values()) Z.slot = 0; GPU.enc = null; GPU.cutJobs = []; GPU.fillJobs = []; GPU.cutLines = 0; GPU.cutAt = 0; GPU.reads = 0; GPU.waited = 0; } }
export function gpuEnd() {
  const G = GPU;
  if (!G) return;
  gpuFree();
  if (G.uni.size > 4096) { for (const b of G.uni.values()) b.destroy(); G.uni.clear(); for (const Z of G.sizes.values()) Z.red = Z.levels.slice(0, -1).map((L, k) => ({ g: bind(G.pipes.reduce, [uniform(new Uint32Array([L.count, 0, 0, 0])), L.buf, Z.levels[k + 1].buf]), n: Math.ceil(Math.ceil(L.count / 64) / 64) })); }
}
/* how many times the last run waited for the card, and for how long in all (ms: the card's work queued before each read
   and the read's own round trip together) */
export const gpuReads = () => (GPU ? GPU.reads : 0);
export const gpuWaited = () => (GPU ? GPU.waited : 0);

/* Waiting for a buffer (or several) to be read: an empty submit each millisecond meanwhile (Firefox looks for results
   only at a submit or every 100 ms); one wait however many */
async function mapped(bs) {
  const G = GPU, t0 = performance.now();
  let ok = false, last = -1;
  const pr = Promise.all((Array.isArray(bs) ? bs : [bs]).map(b => b.mapAsync(GPUMapMode.READ))).then(() => { ok = true; });
  pr.catch(() => { ok = true; });
  while (!ok) {
    const t = performance.now();
    if (t - last >= 1) { G.device.queue.submit([G.device.createCommandEncoder().finish()]); last = t; }
    await turn();
  }
  await pr;
  G.reads++; G.waited += performance.now() - t0;
}

/* A field with its samples in arrays, put on the card */
export function gpuUp(F) {
  const Z = gpuSizeOf(F.N), g = take(Z), NN = Z.NN, T = new Float32Array(2 * NN);
  for (const [buf, R, I] of [[g.s, F.re, F.im], [g.p, F.re2, F.im2]]) {
    for (let i = 0; i < NN; i++) { T[2 * i] = R[i]; T[2 * i + 1] = I[i]; }
    GPU.device.queue.writeBuffer(buf, 0, T);
  }
  const o = {};
  for (const k in F) if (!ArrayBuffer.isView(F[k])) o[k] = F[k];
  o.g = g;
  return o;
}
/* A launched beam made on the card from its axes (popGaussAxes in field2d.js): L.X and L.Y the factors along x and y,
   each [re, im] a sample, L.terms each [x factor, y factor, s re, s im, p re, p im]. Queued; returns the field's
   buffers. */
export function gpuLaunch(N, L) {
  const Z = gpuSizeOf(N), g = take(Z), nt = L.terms.length, nx = L.X.length;
  const d = new Float32Array(4 + 8 * nt + 2 * N * (nx + L.Y.length));
  d[0] = N; d[1] = nt;
  L.terms.forEach(([x, y, a, b, c, e], t) => d.set([x * N, (nx + y) * N, a, b, c, e], 4 + 8 * t));
  [...L.X, ...L.Y].forEach((A, k) => d.set(A, 4 + 8 * nt + 2 * N * k));
  pass(GPU.pipes.launch, bind(GPU.pipes.launch, [tempData(d), g.s, g.p]), Z.wg, Z.wg);
  return g;
}
/* A field on the card brought back as arrays (a promise): for a step the card has no pass for */
export function gpuDown(F) {
  return readAsk({ Z: gpuSizeOf(F.N), F });
}
/* Reads asked for since the card was last waited for: all of them made together, after whatever is running now has
   finished (a microtask), with one submit and one wait. So the branches of a run going on side by side (popRunGen)
   wait for the card once for all their reads. */
let readQ = null;
function readAsk(r) {
  return new Promise((res, rej) => {
    r.res = res; r.rej = rej;
    if (!readQ) { readQ = []; Promise.resolve().then(readFlush); }
    readQ.push(r);
  });
}
async function readFlush() {
  const R = readTake();
  if (!R) return;                              // (taken along with the cuts: gpuCuts)
  submit();
  try { await mapped(R.maps); } catch (err) { R.fail(err); return; }
  R.give();
}
/* the reads asked for, their copies queued: the buffers to wait for, and what to do once they are in or have failed (null: none asked) */
function readTake() {
  const q = readQ, G = GPU;
  readQ = null;
  if (!q) return null;
  if (!G) { for (const r of q) r.rej(new Error('JEKray card: lost')); return null; }
  // each size's sums since its last read, and each field asked for in a buffer of its own (the size's own, then new ones)
  const sums = new Map(), maps = [], made = [];
  for (const r of q) {
    const Z = r.Z;
    if (r.sums) { if (!sums.has(Z)) { sums.set(Z, Z.slot); if (Z.slot) { enc().copyBufferToBuffer(Z.kept, 0, Z.keptRead, 0, 32 * Z.slot); maps.push(Z.keptRead); } Z.slot = 0; } continue; }
    const NN = Z.NN, own = !maps.includes(Z.fieldRead), b = own ? Z.fieldRead : G.device.createBuffer({ size: 16 * NN, usage: U().MAP_READ | U().COPY_DST });
    if (!own) made.push(b);
    enc().copyBufferToBuffer(r.F.g.s, 0, b, 0, 8 * NN); enc().copyBufferToBuffer(r.F.g.p, 0, b, 8 * NN, 8 * NN);
    maps.push(b); r.buf = b;
  }
  return { maps, fail: err => { for (const r of q) r.rej(err); for (const b of made) b.destroy(); }, give: () => readGive(q, sums, made) };
}
function readGive(q, sums, made) {
  const got = new Map();
  for (const [Z, n] of sums) {
    if (!n) { got.set(Z, () => null); continue; }
    const T = new Float32Array(Z.keptRead.getMappedRange().slice(0, 32 * n));
    Z.keptRead.unmap();
    got.set(Z, k => Array.from(T.subarray(8 * k, 8 * k + 8)));
  }
  for (const r of q) {
    if (r.sums) { r.res(got.get(r.Z)); continue; }
    const NN = r.Z.NN, T = new Float32Array(r.buf.getMappedRange()), o = Object.assign({}, r.F);
    delete o.g;
    o.re = new Float64Array(NN); o.im = new Float64Array(NN); o.re2 = new Float64Array(NN); o.im2 = new Float64Array(NN);
    for (let i = 0; i < NN; i++) { o.re[i] = T[2 * i]; o.im[i] = T[2 * i + 1]; o.re2[i] = T[2 * NN + 2 * i]; o.im2[i] = T[2 * NN + 2 * i + 1]; }
    r.buf.unmap();
    r.res(o);
  }
  for (const b of made) b.destroy();
}

/* the largest line the one-pass plan holds (its workgroup's memory: 2048 samples, 16 KiB, what every card offers);
   past it each transform is a pass a stage. gpuLinePasses (tests) asks for the passes a stage at any size. */
const PLAN_MAX = 2048;
let gpuLinePasses = false;
export function setGpuLinePasses(on) { gpuLinePasses = !!on; }
/* The step along the beam: each axis's plan (field2d.js axisPlan: transforms, reversals, phases by sample), then the
   step's own phase. Returns the new field's buffers. */
export function gpuPropagate(g0, N, opsX, opsY, c, s) {
  const G = GPU, Z = gpuSizeOf(N), out = take(Z);
  // the plans' phases by sample, after the transform's own table: one buffer for the step
  if (N <= PLAN_MAX && !gpuLinePasses) {
    // each axis's plan in one pass, the lines in the workgroup's own memory; the step's phase put on with the second;
    // the phases by sample worked out on the card, as each cut's line's are (phaseRec)
    const lines = Math.min(N, PLAN_MAX / N);
    const uni = (ops, axis, last) => {
      if (ops.length > 16) return null;
      const d = new ArrayBuffer(544), u32 = new Uint32Array(d), f = new Float32Array(d);
      u32.set([N, axis, ops.length, Z.bits]); f[4] = c; f[5] = s; u32[6] = last ? 1 : 0; u32[7] = lines;
      ops.forEach((p, k) => {
        const o = 8 + 8 * k;
        if (p.op === 'dft') { u32[o] = 0; f[o + 1] = p.sign; } else if (p.op === 'rev') u32[o] = 1; else phaseRec(u32, f, o, p.amp, p.c0, p.qa);
      });
      return uniform(u32);
    };
    const ux = uni(opsX, 0, false), uy = uni(opsY, 1, true);
    if (ux && uy) {
      const tw = twOf(Z);
      for (const [src, dst] of [[g0.s, out.s], [g0.p, out.p]]) {
        for (const [u, a, b, kind] of [[ux, src, Z.scratch[0], 'transform: rows'], [uy, Z.scratch[0], dst, 'transform: columns']]) {
          const e = beginPass(kind);
          e.setPipeline(G.pipes.plan); e.setBindGroup(0, bind(G.pipes.plan, [u, a, b, tw])); e.dispatchWorkgroups(N / lines);
          e.end();
        }
      }
      return out;
    }
  }
  // (a pass a stage: the phases by sample from tables worked out here, after the transform's own)
  const muls = [...opsX, ...opsY].filter(p => p.op === 'mul'), tabs = new Float32Array(2 * N * (1 + muls.length));
  tabs.set(Z.tw);
  muls.forEach((p, k) => { const at = 2 * N * (1 + k); for (let i = 0; i < N; i++) { tabs[at + 2 * i] = p.c[i]; tabs[at + 2 * i + 1] = p.s[i]; } });
  const tb = tempData(tabs);
  const ps = [];
  let nm = 0;
  [opsX, opsY].forEach((ops, axis) => {
    for (const p of ops) {
      if (p.op === 'dft') { ps.push([0, 0, axis, 0, 0, 0, 0, 0]); for (let len = 2; len <= N; len <<= 1) ps.push([1, len, axis, p.sign, 0, 0, 0, len === N ? 1 : 0]); }
      else if (p.op === 'rev') ps.push([3, 0, axis, 0, 0, 0, 0, 0]);
      else ps.push([2, 0, axis, 0, 0, 0, N * (1 + nm++), 0]);
    }
  });
  ps.push([5, 0, 0, 0, c, s, 0, 0]);
  for (const [src, dst] of [[g0.s, out.s], [g0.p, out.p]]) {
    const e = beginPass('transform: a pass a stage');
    e.setPipeline(G.pipes.line);
    ps.forEach(([mode, len, axis, sign, cc, ss, toff, flag], i) => {
      const d = new ArrayBuffer(48), u = new Uint32Array(d), f = new Float32Array(d);
      u[0] = N; u[1] = mode; u[2] = len; u[3] = axis; f[4] = sign; f[5] = cc; f[6] = ss; u[7] = Z.bits; u[8] = toff; u[9] = flag;
      e.setBindGroup(0, bind(G.pipes.line, [uniform(u), i === 0 ? src : Z.scratch[(i - 1) % 2], i === ps.length - 1 ? dst : Z.scratch[i % 2], tb]));
      e.dispatchWorkgroups(Z.wg, Z.wg);
    });
    e.end();
  }
  return out;
}

/* the sums' levels added up, and the eight numbers left kept in the next place: its number */
function reduce(Z) {
  const G = GPU, e = beginPass('reduce');
  e.setPipeline(G.pipes.reduce);
  for (const r of Z.red) { e.setBindGroup(0, r.g); e.dispatchWorkgroups(r.n); }
  e.end();
  if (Z.slot >= KEPT_MAX) throw new Error('JEKray card: too many sums between reads');
  enc().copyBufferToBuffer(Z.levels[Z.levels.length - 1].buf, 0, Z.kept, 32 * Z.slot, 32);
  return Z.slot++;
}
/* The sums kept since the last read, brought back: a promise of a function giving place k's eight numbers. Read with
   whatever else is asked for before the card is next waited for (see readAsk). */
export function gpuSums(N) {
  const Z = gpuSizeOf(N);
  if (!Z.slot && !(readQ && readQ.some(r => r.Z === Z && r.sums))) return Promise.resolve(() => null);
  return readAsk({ Z, sums: true });
}
/* A field's power and moments, queued: the place its sums are kept in ([p, mx, my, mxx, myy, ps, 0, peak]) */
export function gpuStats(g, N, dx, dy) {
  const G = GPU, Z = gpuSizeOf(N), d = new ArrayBuffer(16);
  new Uint32Array(d).set([N, 1]); new Float32Array(d).set([dx, dy], 2);
  pass(G.pipes.stats, bind(G.pipes.stats, [uniform(new Uint8Array(d)), g.s, g.p, Z.levels[0].buf]), Z.wg, Z.wg);
  return reduce(Z);
}
/* A field's steepest phase slope along each axis, queued, where its light is over the floor its statistics (kept in
   place stat) give: the two places (their eighth number the slope in radians a sample) */
export function gpuSlopes(g, N, stat) {
  const G = GPU, Z = gpuSizeOf(N);
  return [0, 1].map(axis => {
    pass(G.pipes.slope, bind(G.pipes.slope, [uniform(new Uint32Array([N, axis, stat, 0])), g.s, g.p, Z.levels[0].buf, Z.kept]), Z.wg, Z.wg);
    return reduce(Z);
  });
}

/* The surface step for a face the card has a pass for (see gpuSurfaceCan in field2d.js). P and tab are the compiled
   kernel's (popSurface2), coef the face's coefficients by the cosine of the angle at it (2049 by 4). Queued; returns
   { g: the field out, sums: the place of [pU, pArea, pAmp, eA, eB, eC, steep] }. With edge, the edges' step and ripple are
   put on after it from those sums, on the card. */
export function gpuSurface(g0, N, P, tab, coef, edge, crit) {
  const G = GPU, Z = gpuSizeOf(N), out = take(Z), q = Float64Array.from(P), p32 = new Float32Array(204);
  // the origin moved to the beam's point on the face, in 64 bits, before anything is rounded to 32
  q[31] -= q[8]; q[32] -= q[9]; if (q[84]) q[36] -= q[10];
  q[8] = q[9] = q[10] = 0;
  p32.set(q.subarray(0, 186));
  p32[190] = P[90] ? P[57] - P[51] : P[57]; p32[191] = P[90] ? P[58] - P[52] : P[58]; p32[192] = tab.length; p32[193] = N; p32[202] = crit || 0;
  p32[194] = -(q[31] * q[33] + q[32] * q[34]) - q[35]; p32[195] = q[31] * q[34] - q[32] * q[33];
  {
    // a flat face's path slope for the beam's own ray, in 64 bits (see the shader)
    const fcs = [q[33], q[34], 0], di = q[84] ? [q[11], q[12], q[13]] : [q[11], q[12], 0], dO = [q[14], q[15], q[84] ? q[16] : 0], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const dl = Math.hypot(...di), d0 = di.map(v => v / dl);
    let n0 = fcs.slice(), c0 = -dot(d0, n0);
    if (c0 < 0) { n0 = n0.map(v => -v); c0 = -c0; }
    const eta = q[37] / q[38], w0 = q[85] === 1 ? d0.map((v, k) => v + 2 * c0 * n0[k]) : q[85] === 2 ? d0.map((v, k) => eta * v + (eta * c0 - Math.sqrt(Math.max(0, 1 - eta * eta * (1 - c0 * c0)))) * n0[k]) : d0;
    const xi = q[84] ? [q[17], q[18], q[19]] : [-q[12], q[11], 0], yi = q[84] ? [q[20], q[21], q[22]] : [0, 0, 1];
    const a = dot(xi, fcs), b = dot(yi, fcs), Wx = dot(xi, dO), Wy = q[84] ? dot(yi, dO) : 0, K = q[37] * dot(w0, dO) - q[38] * dot(d0, dO), lx0 = dot(d0, fcs);
    p32[198] = a; p32[199] = b; p32[200] = a * K + q[38] * Wx * lx0; p32[201] = b * K + q[38] * Wy * lx0;
  }
  if (q[84]) { p32[196] = q[17] * q[14] + q[18] * q[15] + q[19] * q[16]; p32[197] = q[20] * q[14] + q[21] * q[15] + q[22] * q[16]; } else { p32[196] = -q[12] * q[14] + q[11] * q[15]; p32[197] = 0; }
  const co = coef || new Float64Array(8), tb = new Float32Array(tab.length + co.length);
  tb.set(tab); tb.set(co, tab.length);
  pass(G.pipes.surface, bind(G.pipes.surface, [tempData(p32), g0.s, g0.p, out.s, out.p, Z.emq, Z.levels[0].buf, tempData(tb)]), Z.wg, Z.wg);
  const sums = reduce(Z);
  // (the steep flag from each sample's traced phase, a row at a time: a face with no ray of its own has none)
  if (P[90]) for (const mode of [0, 1]) pass(G.pipes.steep, bind(G.pipes.steep, [uniform(new Uint32Array([N, sums, mode, 0])), Z.emq, Z.scratch[1], Z.kept]), mode ? 1 : Math.ceil(N / 64));
  if (edge) pass(G.pipes.edge, bind(G.pipes.edge, [uniform(new Uint32Array([N, sums, 0, 0])), out.s, out.p, Z.emq, Z.kept]), Z.wg, Z.wg);
  return { g: out, sums };
}
/* a field on the card by one number, where it is */
export function gpuScale(g, N, f, turn) {
  const G = GPU, Z = gpuSizeOf(N), d = new ArrayBuffer(16);
  new Uint32Array(d).set([N, 0]); new Float32Array(d).set(turn ? [f * turn[0], f * turn[1]] : [f, 0], 2);
  pass(G.pipes.scale, bind(G.pipes.scale, [uniform(new Uint8Array(d)), g.s, g.p]), Z.wg, Z.wg);
}

/* a field on other samples along an axis: tab, for each of them, the first of twelve and their weights (see WGSL_AT) */
export function gpuAt(g, N, axis, tab) {
  const G = GPU, Z = gpuSizeOf(N), out = take(Z);
  pass(G.pipes.at, bind(G.pipes.at, [uniform(new Uint32Array([N, axis, 0, 0])), tempData(tab), g.s, g.p, out.s, out.p]), Z.wg, Z.wg);
  return out;
}

/* A leg's cuts (popLeg2's cutAhead): each cut's weights down the rows of the field, queued. give(k, c) is handed cut
   k's line of component c (0: s, 1: p) as [re, im] when gpuCuts has read them. */
export function gpuCutsAsk(g, N, hs, give, plans) {
  const G = GPU, t = hs.length, H = new Float32Array(2 * t * N);
  hs.forEach((h, c) => { for (let j = 0; j < N; j++) { H[2 * (c * N + j)] = h[0][j]; H[2 * (c * N + j) + 1] = h[1][j]; } });
  // (each cut's line moved on along the beam here too, by its plan, where a line fits a workgroup's memory and the
  // run's lines a dispatch: true when it will be)
  const planned = !!plans && N <= PLAN_MAX && !gpuLinePasses && G.cutLines + 2 * t <= 65535;
  G.cutLines += 2 * t;
  G.cutJobs.push({ g, N, t, H, give, plans: planned ? plans : null });
  return planned;
}
/* a cut's plan as the cuts' pass reads it (WGSL_CUTPLAN): 8 records of two vec4 a line */
/* a phase by sample, amp e^{i (c0 + qa (m - n/2)^2)}, as the card's passes take it (8 words at o): qa's turns as a 64-bit
   fraction, the rest a complex factor; worked out on the card sample by sample (fracTurns, cosSin in the shaders) */
function phaseRec(u, f, o, amp, c0, qa) {
  u[o] = 2;
  if (qa) { const a = qa / (2 * Math.PI), A = a - Math.floor(a), hi = Math.floor(A * 4294967296); u[o + 2] = hi; u[o + 3] = Math.floor((A * 4294967296 - hi) * 4294967296); }
  f[o + 4] = amp * Math.cos(c0); f[o + 5] = amp * Math.sin(c0);
}
/* the transform's table on the card, once a size */
function twOf(Z) {
  if (!Z.twBuf) { Z.twBuf = Z.mk(8 * Z.N, U().STORAGE | U().COPY_DST); GPU.device.queue.writeBuffer(Z.twBuf, 0, Z.tw); }
  return Z.twBuf;
}
function cutRecords(R, at, plan) {
  const u = new Uint32Array(R.buffer), f = new Float32Array(R.buffer);
  let k = 0;
  const mul = (amp, c0, qa) => phaseRec(u, f, at + 8 * k++, amp, c0, qa);
  for (const p of plan.ops) {
    if (p.op === 'dft') { u[at + 8 * k] = 0; f[at + 8 * k + 1] = p.sign; k++; }
    else if (p.op === 'rev') u[at + 8 * k++] = 1;
    else mul(p.amp, p.c0, p.qa);
  }
  mul(1, plan.ph, 0);
  if (k < 8) u[at + 8 * k] = 3;
  return k <= 8;
}
/* How much of its grid a field fills (field2Fill in field2d.js), queued: the sums it is worked out from are read with
   the cuts, and give is handed them then (field2Fill's four sums: fillFrom in field2d.js makes them the figure) */
export function gpuFillAsk(g, N, give) { GPU.fillJobs.push({ g, N, give }); }
/* every cut asked for, worked out and read back together, and the fills asked for with them (a promise); whatever else
   has been asked for by then (readAsk) is read in the same wait */
export async function gpuCuts() {
  const G = GPU, jobs = G.cutJobs, fills = G.fillJobs;
  G.cutJobs = []; G.fillJobs = [];
  if (!jobs.length && !fills.length) return;
  const N = (jobs[0] || fills[0]).N, Z = gpuSizeOf(N), cutTotal = jobs.reduce((a, j) => a + 2 * j.t * N, 0);
  const total = fills.reduce((a, f) => a + 2 * f.N, cutTotal);
  if (Z.cutCap < total) {
    if (Z.cutsOut) { Z.cutsOut.destroy(); Z.cutsRead.destroy(); }
    Z.cutCap = Math.ceil(total * 1.25);
    Z.cutsOut = Z.mk(8 * Z.cutCap, U().STORAGE | U().COPY_SRC); Z.cutsRead = Z.mk(8 * Z.cutCap, U().MAP_READ | U().COPY_DST);
  }
  let at = 0;
  for (const j of jobs) {
    const hb = tempData(j.H);
    j.at = at;
    for (const src of [j.g.s, j.g.p]) {
      pass(G.pipes.cuts, bind(G.pipes.cuts, [uniform(new Uint32Array([N, j.t, at, 0])), src, hb, Z.cutsOut]), Math.ceil(N / 64), j.t);
      at += j.t * N;
    }
  }
  // (a fill's four lines of N, two to a place of the cuts': the light down the columns and along the rows, and the
  // spectra of a row and of a column, each from 64 of them spread over the grid)
  for (const f of fills) {
    const Zf = gpuSizeOf(f.N), n = f.N, hop = Math.max(1, n >> 6), l = Math.ceil((n - (hop >> 1)) / hop), x = Math.ceil(n / 64);
    if (!Zf.fillTw) {
      const T = new Float32Array(2 * n);
      for (let i = 0; i < n; i++) { T[2 * i] = Math.cos(2 * Math.PI * i / n); T[2 * i + 1] = -Math.sin(2 * Math.PI * i / n); }
      Zf.fillTw = Zf.mk(8 * n, U().STORAGE | U().COPY_DST); G.device.queue.writeBuffer(Zf.fillTw, 0, T);
    }
    f.at = at;
    const go = (mode, axis, y) => pass(G.pipes.fill, bind(G.pipes.fill, [uniform(new Uint32Array([n, mode, axis, hop, 2 * at, l, 0, 0])), f.g.s, f.g.p, Zf.fillTw, Zf.scratch[0], Z.cutsOut]), x, y);
    // (the spectra by the fast transform, several sampled lines a workgroup, where a line fits its memory; else sample by
    // sample)
    const fl = Math.min(l, PLAN_MAX / n), fast = n <= PLAN_MAX && !gpuLinePasses;
    // (the light down the columns and along the rows, many invocations a line: 64 columns side by side over a chunk of
    // the rows, then the chunks added; a workgroup a row)
    const chunks = Math.min(16, n >> 2);
    if (fast && n >= 64) {
      const mg = (mode, x, y) => pass(G.pipes.marg, bind(G.pipes.marg, [uniform(new Uint32Array([n, mode, 2 * at, chunks])), f.g.s, f.g.p, Zf.scratch[0], Z.cutsOut]), x, y);
      mg(1, n / 64, chunks); mg(2, Math.ceil(n / 256), 1); mg(0, n, 1);
    }
    for (const axis of [0, 1]) {
      if (!(fast && n >= 64)) go(0, axis, 1);
      if (fast) pass(G.pipes.fillfft, bind(G.pipes.fillfft, [uniform(new Uint32Array([n, axis, hop, Zf.bits, fl, 0, 0, 0])), f.g.s, f.g.p, Zf.fillTw, Zf.scratch[0]]), l / fl);
      else go(1, axis, l);
      go(2, axis, 1);
    }
    at += 2 * n;
  }
  // (each cut's line moved on along the beam by its own plan, in place: a line with none left as it is)
  if (jobs.some(j => j.plans)) {
    const lines = cutTotal / N, R = new Uint32Array(64 * lines);
    for (const j of jobs) for (let c = 0; c < 2; c++) for (let k = 0; k < j.t; k++) {
      const at = 64 * (j.at / N + c * j.t + k);
      if (!j.plans || !cutRecords(R, at, j.plans[k])) R[at] = 3;
    }
    const rb = tempData(R);
    const e = beginPass('cut lines');
    e.setPipeline(G.pipes.cutplan); e.setBindGroup(0, bind(G.pipes.cutplan, [uniform(new Uint32Array([N, Z.bits, 0, 0])), Z.cutsOut, rb, twOf(Z)])); e.dispatchWorkgroups(lines);
    e.end();
  }
  enc().copyBufferToBuffer(Z.cutsOut, 0, Z.cutsRead, 0, 8 * total);
  const more = readTake();
  submit();
  try { await mapped(more ? [Z.cutsRead, ...more.maps] : Z.cutsRead); } catch (err) { if (more) more.fail(err); throw err; }
  if (more) more.give();
  const T = new Float32Array(Z.cutsRead.getMappedRange(0, 8 * total));
  for (const f of fills) { const n = f.N, o = 2 * f.at, m = k => Float64Array.from(T.subarray(o + k * n, o + (k + 1) * n)); f.give([0, 1, 2, 3].map(m)); }
  for (const j of jobs) for (let c = 0; c < 2; c++) for (let k = 0; k < j.t; k++) {
    const re = new Float64Array(N), im = new Float64Array(N), o = 2 * (j.at + (c * j.t + k) * N);
    for (let i = 0; i < N; i++) { re[i] = T[o + 2 * i]; im[i] = T[o + 2 * i + 1]; }
    j.give(k, c, [re, im]);
  }
  Z.cutsRead.unmap();
}
