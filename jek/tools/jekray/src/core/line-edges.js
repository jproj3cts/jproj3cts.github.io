/* ==========================================================================
   What the 3D view's line art draws from (ui/line-art.js): a shape's sharp edges, each knowing how
   far the whole curve it is part of reaches, and the colours it is drawn in. Plain arithmetic.
   ========================================================================== */
/* The edges of a mesh sharper than `deg` degrees, and its open edges. pos: its corners, three numbers each; idx: its
   triangles' corners, or null where every three corners are one. Gives { seg, run }: six numbers an edge, and for each
   edge the reach (the diagonal of its box, in the mesh's own units) of the curve it lies on. A round rim is many short
   edges: each has the rim's reach, so a rim is kept or left out whole.
   nor: the corners' normals, if it has them: a bend of up to 62° shaded as one smooth surface is one (a cable's tube of
   eight sides), and has no edge. */
export function creaseEdges(pos, idx, deg = 28, nor = null) {
  const nT = Math.floor((idx ? idx.length : pos.length / 3) / 3), nV = pos.length / 3;
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < pos.length; i++) { const v = pos[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!nT || !(hi > lo)) return { seg: new Float32Array(0), run: new Float32Array(0) };
  // corners at one place are one: a model's faces are often given each with corners of its own, and a file's rounding can part
  // them by a hair (an imported body's are kept to 1/65535 of its size), so one is looked for in the cells next to its own too
  const at = new Int32Array(nV), q = 2e4 / (hi - lo), cap = 2 ** Math.ceil(Math.log2(2 * nV + 2)), slot = new Int32Array(cap).fill(-1), first = new Int32Array(nV), Q = new Int32Array(3 * nV);
  const start = (x, y, z) => { const k = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0; return (k ^ (k >>> 15)) & (cap - 1); };
  const find = (x, y, z) => { for (let k = start(x, y, z); ; k = (k + 1) & (cap - 1)) { const j = slot[k]; if (j < 0) return -1; if (Q[3 * j] === x && Q[3 * j + 1] === y && Q[3 * j + 2] === z) return j; } };
  const near = f => (f > Math.round(f) ? 1 : -1);
  let n = 0;
  for (let i = 0; i < nV; i++) {
    const f = [0, 1, 2].map(j => (pos[3 * i + j] - lo) * q), [x, y, z] = f.map(Math.round), [u, v, w] = f.map(near);
    let j = find(x, y, z);
    for (let c = 1; j < 0 && c < 8; c++) j = find(x + (c & 1 ? u : 0), y + (c & 2 ? v : 0), z + (c & 4 ? w : 0));
    if (j < 0) { let k = start(x, y, z); while (slot[k] >= 0) k = (k + 1) & (cap - 1); slot[k] = j = n++; first[j] = i; Q[3 * j] = x; Q[3 * j + 1] = y; Q[3 * j + 2] = z; }
    at[i] = j;
  }
  // each edge met by its first face, then by its second: kept if the two turn from one another by more than deg
  const cE = 2 ** Math.ceil(Math.log2(6 * nT + 2)), key = new Float64Array(cE).fill(-1), face = new Int32Array(cE), N = new Float32Array(3 * nT), A = [], B = [], cos = Math.cos(deg * Math.PI / 180);
  const c = [0, 0, 0], own = (t, j) => 3 * (idx ? idx[3 * t + j] : 3 * t + j), round = Math.cos(62 * Math.PI / 180);
  const alike = (p, q) => nor[p] * nor[q] + nor[p + 1] * nor[q + 1] + nor[p + 2] * nor[q + 2] > 0.985;
  // (the corner of face t that stands where v does)
  const cornerAt = (t, v) => { for (let j = 0; j < 3; j++) if (at[own(t, j) / 3] === v) return own(t, j); return own(t, 0); };
  for (let t = 0; t < nT; t++) {
    for (let j = 0; j < 3; j++) c[j] = at[idx ? idx[3 * t + j] : 3 * t + j];
    if (c[0] === c[1] || c[1] === c[2] || c[2] === c[0]) continue;
    const p = 3 * first[c[0]], u = 3 * first[c[1]], v = 3 * first[c[2]];
    const ax = pos[u] - pos[p], ay = pos[u + 1] - pos[p + 1], az = pos[u + 2] - pos[p + 2], bx = pos[v] - pos[p], by = pos[v + 1] - pos[p + 1], bz = pos[v + 2] - pos[p + 2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz);
    if (!(l > 0)) continue;
    N[3 * t] = nx /= l; N[3 * t + 1] = ny /= l; N[3 * t + 2] = nz /= l;
    for (let j = 0; j < 3; j++) {
      const a = c[j], b = c[(j + 1) % 3], up = a < b, K = up ? a * n + b : b * n + a;
      let k = (Math.imul(up ? a : b, 2654435761) ^ Math.imul(up ? b : a, 40503)) >>> 0; k = (k ^ (k >>> 13)) & (cE - 1);
      while (key[k] !== -1 && key[k] !== K) k = (k + 1) & (cE - 1);
      if (key[k] === -1) { key[k] = K; face[k] = up ? t + 1 : -(t + 1); continue; }
      const f = face[k]; if (!f) { continue; }             // (a third face on it: the first two have settled it)
      // (two faces run along the edge they share opposite ways; the same way, and one of them is inside out)
      const g = 3 * (Math.abs(f) - 1), dot = (nx * N[g] + ny * N[g + 1] + nz * N[g + 2]) * (f > 0 === up ? -1 : 1);
      face[k] = 0; if (dot >= cos || nor && dot > round && alike(own(t, j), cornerAt(g / 3, a)) && alike(own(t, (j + 1) % 3), cornerAt(g / 3, b))) continue;
      A.push(a); B.push(b);
    }
  }
  for (let k = 0; k < cE; k++) if (key[k] !== -1 && face[k]) { const a = Math.floor(key[k] / n); A.push(a); B.push(key[k] - a * n); }
  return curves(pos, first, n, A, B);
}
/* edges that run on into one another, turning by less than 40° where they meet, are one curve */
function curves(pos, first, n, A, B) {
  const m = A.length, seg = new Float32Array(6 * m), run = new Float32Array(m), up = new Int32Array(m), head = new Int32Array(n).fill(-1), next = new Int32Array(2 * m), D = new Float32Array(3 * m);
  for (let i = 0; i < m; i++) {
    const a = 3 * first[A[i]], b = 3 * first[B[i]]; for (let j = 0; j < 3; j++) { seg[6 * i + j] = pos[a + j]; seg[6 * i + 3 + j] = pos[b + j]; D[3 * i + j] = pos[b + j] - pos[a + j]; }
    const l = Math.hypot(D[3 * i], D[3 * i + 1], D[3 * i + 2]) || 1; for (let j = 0; j < 3; j++) D[3 * i + j] /= l;
    up[i] = i; next[2 * i] = head[A[i]]; head[A[i]] = 2 * i; next[2 * i + 1] = head[B[i]]; head[B[i]] = 2 * i + 1;
  }
  const root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, COS = Math.cos(40 * Math.PI / 180);
  // the one an end runs on into most nearly straight
  const on = e => { const i = e >> 1, s = e & 1 ? 1 : -1; let best = -1, most = COS; for (let f = head[e & 1 ? B[i] : A[i]]; f >= 0; f = next[f]) { const k = f >> 1; if (k === i) continue; const d = s * (f & 1 ? -1 : 1) * (D[3 * i] * D[3 * k] + D[3 * i + 1] * D[3 * k + 1] + D[3 * i + 2] * D[3 * k + 2]); if (d > most) { most = d; best = f; } } return best; };
  for (let e = 0; e < 2 * m; e++) { const f = on(e); if (f >= 0 && (on(f) === e)) { const a = root(e >> 1), b = root(f >> 1); if (a !== b) up[a] = b; } }
  const box = new Float32Array(6 * m); for (let i = 0; i < m; i++) for (let j = 0; j < 3; j++) { box[6 * i + j] = Infinity; box[6 * i + 3 + j] = -Infinity; }
  for (let i = 0; i < m; i++) { const r = 6 * root(i); for (let j = 0; j < 3; j++) { const a = seg[6 * i + j], b = seg[6 * i + 3 + j]; box[r + j] = Math.min(box[r + j], a, b); box[r + 3 + j] = Math.max(box[r + 3 + j], a, b); } }
  for (let i = 0; i < m; i++) { const r = 6 * root(i); run[i] = Math.hypot(box[r + 3] - box[r], box[r + 4] - box[r + 1], box[r + 5] - box[r + 2]); }
  // the furthest-reaching first, so that those long enough to show from where the eye is are the first so many
  const by = Uint32Array.from(run.keys()).sort((a, b) => run[b] - run[a]), S = new Float32Array(6 * m);
  by.forEach((i, k) => S.set(seg.subarray(6 * i, 6 * i + 6), 6 * k));
  return { seg: S, run: run.map((_, k) => run[by[k]]) };
}
/* how many of them (furthest-reaching first) reach at least `least` */
export function reaching(run, least) {
  let a = 0, b = run.length; while (a < b) { const c = (a + b) >> 1; if (run[c] >= least) a = c + 1; else b = c; }
  return a;
}

/* ---------- the colours ---------- */
/* paper and the inks on it: the light theme's, and the dark's. Each ink is a kind of part */
export const LINE_LOOK = {
  light: { paper: [0.969, 0.965, 0.949], fill: [0.995, 0.993, 0.985], shade: 0.13,
    ink: { mount: '#4a5568', mirror: '#26418f', lens: '#2f7fa6', glass: '#2b7f86', source: '#27664a', detector: '#8f2b32', stop: '#b4741a', filter: '#b06a22', crystal: '#a8307a', control: '#4b4f8a', cable: '#6d6552' } },
  dark: { paper: [0.082, 0.094, 0.110], fill: [0.125, 0.141, 0.161], shade: 0.35,
    ink: { mount: '#8d9aab', mirror: '#8ea6ee', lens: '#72c1e4', glass: '#74c9c6', source: '#7cc9a0', detector: '#ec8a8d', stop: '#e3ad5c', filter: '#e2a264', crystal: '#ec83bd', control: '#a9adf0', cable: '#b3a98f' } },
};
export const INKS = Object.keys(LINE_LOOK.light.ink);
const INK_OF = { mirror: 'mirror', grating: 'mirror', lens: 'lens', cube: 'lens', prism: 'glass', cell: 'crystal', crystal: 'crystal', gain: 'crystal', nlc: 'crystal', eom: 'crystal', aom: 'crystal', faraday: 'crystal', isolator: 'crystal',
  source: 'source', detector: 'detector', ccd: 'detector', spectrometer: 'detector', particle: 'detector', screen: 'stop', stop: 'stop', block: 'stop', chopper: 'stop', mask: 'filter', filter: 'filter', waveplate: 'filter', polariser: 'filter',
  elec: 'control', pic: 'control', link: 'control', fcomp: 'cable', fibre: 'cable', rf: 'source' };
/* which ink a part is drawn in (a mount, or a body read in from a file: slate) */
export const inkOf = type => INK_OF[type] || 'mount';
const lum = c => 0.2126 * c[0] ** 2.2 + 0.7152 * c[1] ** 2.2 + 0.0722 * c[2] ** 2.2;
/* a light's colour as it is drawn on the paper: its own, taken darker (on dark paper, paler) until it stands out */
export function beamInk(rgb, dark) {
  let c = rgb.map(v => Math.max(0, Math.min(1, v)));
  for (let i = 0; i < 60 && (dark ? lum(c) < 0.16 : lum(c) > 0.36); i++) c = dark ? c.map(v => v + (1 - v) * 0.05) : c.map(v => v * 0.96);
  return c;
}
