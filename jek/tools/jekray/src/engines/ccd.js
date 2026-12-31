import { ccdCurve, ccdDemosaic, ccdFrame, ccdMean, ccdNoise } from '../core/ccd.js';
import { splitRoot } from '../core/coherence.js';
import { getEl, lightMode } from '../state/elements.js';
import { arrivalField, arrivalWindow, faceArrivals, facePending, fieldArrivals, groupsOf, notRead } from './fibre-face.js';
import { popScreenPrep } from './diffraction.js';
import { CCD_BAYER, ccdRows } from '../parts/ccd.js';
import { SPEC_SENSORS } from '../parts/spectrometer.js';
import { arrCells, arrDistance, wfsField, wfsFit, wfsRay, wfsSpots } from './wfs.js';
import { steadyFig, steadyWaits } from './steady.js';
import { lastTrace, rayShares, sourceMw } from './trace.js';
import { diffraction, diffractionLater } from './pd-cavity.js';

/* A CCD sensor on the bench: the light the bench puts on each pixel, handed to the sensor's chain (core/ccd.js).
   What arrives follows the bench's light model. In the diffracted field, beams arrive as the field on the sensor's face
   (the screen's own map, engines/diffraction.js, a wavelength at a time), added up over each pixel's sensitive area; with
   Gaussian beams, as the beams' own fields on the face, each launch's added as fields (gaussOnSensor); in Rays, ray by
   ray. A source with no field there (a lamp) arrives ray by ray in every model, each ray's power in the pixel it lands on. Nothing here decides what a pixel reads: the watts go in, the chain gives the counts. */

/* the quantum efficiency curves of a sensor: one, or with a colour mosaic the three behind its filters (each filter a
   Gaussian passband over the sensor's own curve) */
const FLAT_NM = [100, 20000];
function ccdCurves(el) {
  const s = SPEC_SENSORS[el.sensor];
  const qe = s ? s.wl.map((w, i) => [w, s.qe[i]]) : FLAT_NM.map(w => [w, el.qe / 100]);
  if (!CCD_BAYER.includes(el.bayer)) return { qe };
  const sig = el.fW / (2 * Math.sqrt(2 * Math.LN2)), lo = qe[0][0], hi = qe[qe.length - 1][0];
  const filt = c => { const t = []; for (let w = Math.max(lo, c - 3 * el.fW); w <= Math.min(hi, c + 3 * el.fW); w += 5) t.push([w, ccdCurve(qe, w) * el.fT / 100 * Math.exp(-0.5 * ((w - c) / sig) ** 2)]); return t; };
  return { qe, qeRGB: [filt(el.fR), filt(el.fG), filt(el.fB)], bayer: el.bayer };
}
/* the sensor as its chain reads it (core/ccd.js: seconds, electrons, counts) */
export function ccdSensorOf(el) {
  return { nx: el.nx, ny: ccdRows(el), ...ccdCurves(el), exposure: el.exposure * 1e-3, well: el.well, read: el.read, dark: el.dark, gain: el.gain, bits: el.bits, offset: el.offset };
}
/* a pixel's place on the face, mm from the sensor's middle: column i along the bench, row j from the top down */
export function ccdGrid(el) {
  const nx = el.nx, ny = ccdRows(el), px = el.pitch * 1e-3, py = (el.line ? el.pixH : el.pitch) * 1e-3, f = Math.sqrt(el.fill / 100);
  return { nx, ny, px, py, ax: px * f, ay: py * f, u: i => (i + 0.5 - nx / 2) * px, v: j => (ny / 2 - j - 0.5) * py };
}

/* A map of irradiance (per mm², its cells' middles from u0, v0 a step d apart) added up over each pixel's sensitive
   area, into W (watts a pixel) times the scale k (watts per map unit). Between the cells' middles the map is read
   straight (bilinear); a pixel takes as many points across as the map has cells under it, and one at least. */
export function ccdGather(G, M, v, k, W) {
  const n = M.n, d = (M.u1 - M.u0) / n, dv = (M.v1 - M.v0) / n;
  const sx = Math.min(16, Math.max(1, Math.ceil(G.ax / d))), sy = Math.min(16, Math.max(1, Math.ceil(G.ay / dv)));
  const at = (u, w) => {
    const x = (u - M.u0) / d - 0.5, y = (w - M.v0) / dv - 0.5;
    if (x < -0.5 || y < -0.5 || x > n - 0.5 || y > n - 0.5) return 0;
    const i0 = Math.max(0, Math.min(n - 2, Math.floor(x))), j0 = Math.max(0, Math.min(n - 2, Math.floor(y)));
    const fx = Math.max(0, Math.min(1, x - i0)), fy = Math.max(0, Math.min(1, y - j0)), o = j0 * n + i0;
    return n < 2 ? v[0] : (v[o] * (1 - fx) + v[o + 1] * fx) * (1 - fy) + (v[o + n] * (1 - fx) + v[o + n + 1] * fx) * fy;
  };
  // only the pixels the map reaches
  const i0 = Math.max(0, Math.floor((M.u0 - G.ax / 2) / G.px + G.nx / 2)), i1 = Math.min(G.nx - 1, Math.ceil((M.u1 + G.ax / 2) / G.px + G.nx / 2));
  const j0 = Math.max(0, Math.floor(G.ny / 2 - (M.v1 + G.ay / 2) / G.py)), j1 = Math.min(G.ny - 1, Math.ceil(G.ny / 2 - (M.v0 - G.ay / 2) / G.py));
  const cell = k * G.ax * G.ay / (sx * sy);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const uc = G.u(i), vc = G.v(j);
    let s = 0;
    for (let b = 0; b < sy; b++) for (let a = 0; a < sx; a++) s += at(uc + ((a + 0.5) / sx - 0.5) * G.ax, vc + ((b + 0.5) / sy - 0.5) * G.ay);
    if (s > 0) W[j * G.nx + i] += s * cell;
  }
}

/* The light on the sensor, a wavelength at a time: [{ nm, W }], W the watts on each pixel's sensitive area.
   D: the field on its face (a screen's figures), or null where only rays arrive. */
export function ccdBands(el, D) {
  const G = ccdGrid(el), n = G.nx * G.ny, by = new Map();
  const band = nm => { if (!by.has(nm)) by.set(nm, new Float64Array(n)); return by.get(nm); };
  if (notRead(el)) return [];
  // (a wavefront sensor: its lenslets are met first, by the field on its front or by each ray, engines/wfs.js)
  if (el.arr && lightMode() !== 'rays') wfsField(el, G, band);
  else if (lightMode() === 'gauss') gaussOnSensor(el, G, band);
  if (D && D.map && D.map.n && D.laser) {
    // the map is per mm² for each mW of its strongest laser: its watts are that laser's power times it
    const k = D.laser.mW * 1e-3;
    if (D.map.bands) for (const b of D.map.bands) ccdGather(G, D.map, b.v, k, band(b.nm));
    else ccdGather(G, D.map, D.map.v, k, band(D.nm));
  }
  // the light of a source with no field here (a lamp) arrives ray by ray: each launched ray carries its share of its
  // source's power to the pixel it lands on
  const job = D ? popScreenPrep(el) : null, asField = new Set(job ? job.srcs.map(e => e.id) : el.arr ? faceArrivals(el).map(A => A.src.id) : []);
  const share = rayShares();
  for (const t of (lastTrace.screens[el.id] || [])) {
    if (t.chief) continue;
    const src = getEl(t.id.split(':')[0]);
    if (!src || asField.has(src.id)) continue;
    const at = el.arr ? throughLenslets(el.arr, G, t) : [t.y, t.z || 0], watts = t.w * (sourceMw(splitRoot(src)) || 0) * share(src) * 1e-3;
    if (!at) continue;
    if (el.arr) { spreadByLenslet(el.arr, G, at, t.nm, watts, band(t.nm)); continue; }
    const i = Math.floor(at[0] / G.px + G.nx / 2), j = Math.floor(G.ny / 2 - at[1] / G.py);
    if (i < 0 || j < 0 || i >= G.nx || j >= G.ny) continue;
    // (a ray is a point: it lands on the sensitive part of its pixel or beside it)
    if (Math.abs(at[0] - G.u(i)) > G.ax / 2 || Math.abs(at[1] - G.v(j)) > G.ay / 2) continue;
    band(t.nm)[j * G.nx + i] += watts;
  }
  return [...by].map(([nm, W]) => ({ nm, W }));
}

// (t.dly its way across the bench, a part of a unit vector in the plane; t.dz how it rises along it)
function throughLenslets(A, G, t) {
  const { nu, nv } = arrCells(A, G), z = t.z || 0, r = 1 / Math.hypot(1, t.dz || 0);
  if (Math.abs(Math.round(t.y / A.pitch)) > nu || Math.abs(Math.round(z / A.pitch)) > nv) return null;
  return wfsRay(A, t.y, z, t.dly * r, (t.dz || 0) * r, t.nm);
}

/* A ray through a lenslet stands for light that fills it, and makes the spot a square opening of its pitch makes: sinc² each way,
   lambda d / pitch to its first dark line, about where the ray lands. Shared out over the pixels by its own running sum, four dark lines out */
const SPOT_OUT = 4, SPOT_N = 1024;
let spotSum = null;
function spreadByLenslet(A, G, at, nm, watts, W) {
  if (!spotSum) {
    spotSum = new Float64Array(SPOT_N + 1);
    for (let i = 0; i < SPOT_N; i++) { const x = ((i + 0.5) / SPOT_N * 2 - 1) * SPOT_OUT * Math.PI; spotSum[i + 1] = spotSum[i] + (x ? (Math.sin(x) / x) ** 2 : 1); }
    for (let i = 0; i <= SPOT_N; i++) spotSum[i] /= spotSum[SPOT_N];
  }
  const w = nm * 1e-6 * arrDistance(A, nm) / A.pitch * SPOT_OUT;
  const upTo = x => { const q = (x / w + 1) / 2 * SPOT_N; if (q <= 0) return 0; if (q >= SPOT_N) return 1; const i = Math.floor(q); return spotSum[i] + (q - i) * (spotSum[i + 1] - spotSum[i]); };
  const i0 = Math.max(0, Math.floor((at[0] - w) / G.px + G.nx / 2)), i1 = Math.min(G.nx - 1, Math.floor((at[0] + w) / G.px + G.nx / 2));
  const j0 = Math.max(0, Math.floor(G.ny / 2 - (at[1] + w) / G.py)), j1 = Math.min(G.ny - 1, Math.floor(G.ny / 2 - (at[1] - w) / G.py));
  const cu = []; for (let i = i0; i <= i1; i++) cu.push(upTo(G.u(i) + G.ax / 2 - at[0]) - upTo(G.u(i) - G.ax / 2 - at[0]));
  for (let j = j0; j <= j1; j++) {
    const c = watts * (upTo(G.v(j) + G.ay / 2 - at[1]) - upTo(G.v(j) - G.ay / 2 - at[1]));
    if (c > 0) for (let i = i0, o = j * G.nx + i0; i <= i1; i++, o++) W[o] += c * cu[i - i0];
  }
}

/* With Gaussian beams: each launch's beams on the face added as fields (groupsOf), launches as powers. A map of
   irradiance over where they land, its cells an eighth of the narrowest beam's width, a quarter of the closest fringe's
   period (two beams' ways along the face apart by ds make fringes lambda / ds apart) and a pixel at most, gathered into
   the pixels as the field's map is (ccdGather). */
function gaussOnSensor(el, G, band) {
  const hu = G.nx * G.px / 2 + G.px, hv = G.ny * G.py / 2 + G.py, N = 1024;
  for (const g of groupsOf(faceArrivals(el))) {
    const W = arrivalWindow(g, Infinity);
    const u0 = Math.max(W[0], -hu), u1 = Math.min(W[1], hu), v0 = Math.max(W[2], -hv), v1 = Math.min(W[3], hv);
    if (!(u1 > u0) || !(v1 > v0)) continue;
    let fu = G.px, fv = G.py;
    for (const A of g) { const w = arrivalWindow([A], Infinity); fu = Math.min(fu, (w[1] - w[0]) / 64); fv = Math.min(fv, (w[3] - w[2]) / 64); }
    for (let x = 0; x < g.length; x++) for (let y = x + 1; y < g.length; y++) {
      const A = g[x], B = g[y], su = Math.abs(A.ldy - B.ldy), sv = Math.abs((A.vs || 0) - (B.vs || 0));
      if (su > 0) fu = Math.min(fu, A.lam0 / su / 4); if (sv > 0) fv = Math.min(fv, A.lam0 / sv / 4);
    }
    const n = Math.min(N, Math.max(16, Math.ceil((u1 - u0) / fu), Math.ceil((v1 - v0) / fv)));
    const du = (u1 - u0) / n, dv = (v1 - v0) / n, v = new Float64Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = u0 + (i + 0.5) * du, w = v0 + (j + 0.5) * dv;
      let sr = 0, si = 0, pr = 0, pi = 0;
      for (const A of g) { const E = arrivalField(A, u, w); sr += E[0]; si += E[1]; pr += E[2]; pi += E[3]; }
      v[j * n + i] = sr * sr + si * si + pr * pr + pi * pi;
    }
    // (the map per mm² for each mW of the launch: its watts the launch's power times it)
    ccdGather(G, { n, u0, u1, v0, v1 }, v, (g[0].b.lmw || 0) * 1e-3, band(g[0].nm || g[0].b.nm));
  }
}

/* One exposure: the frame and what it comes to. Kept until the light or the sensor changes. */
const ccdKept = new WeakMap();
const CHAIN = ['nx', 'ny', 'line', 'pitch', 'pixH', 'fill', 'sensor', 'qe', 'exposure', 'well', 'read', 'dark', 'gain', 'bits', 'offset', 'noise', 'seed', 'bayer', 'fR', 'fG', 'fB', 'fW', 'fT', 'arr'];
function ccdOf(el, D) {
  const c = ccdKept.get(el), key = JSON.stringify(CHAIN.map(k => el[k]));
  const hits = lastTrace.screens[el.id] || null;
  if (c && c.key === key && c.D === D && c.hits === hits) return c.out;
  const S = ccdSensorOf(el), bands = ccdBands(el, D), mu = ccdMean(S, bands);
  // (a wavefront sensor sets its own exposure: its brightest pixel at seven tenths of the full well)
  if (el.arr && el.arr.auto) { let m = 0; for (const v of mu) if (v > m) m = v; if (m > 0) { const f = Math.max(1e-9 / S.exposure, Math.min(3600 / S.exposure, 0.7 * S.well / m)); S.exposure *= f; for (let o = 0; o < mu.length; o++) mu[o] *= f; } }
  const F = ccdFrame(S, mu, { noise: el.noise, seed: el.seed }), n = S.nx * S.ny;
  let watts = 0, sig = 0, peak = 0, at = 0, sum = 0;
  for (const b of bands) for (let o = 0; o < n; o++) watts += b.W[o];
  for (let o = 0; o < n; o++) { sig += mu[o]; if (mu[o] > peak) { peak = mu[o]; at = o; } sum += F.counts[o]; }
  const held = Math.min(S.well, peak + S.dark * S.exposure), noise = ccdNoise(S, Math.min(S.well, peak));
  const out = {
    S, nx: S.nx, ny: S.ny, counts: F.counts, e: F.e, mu, gain: F.gain, last: 2 ** S.bits - 1, max: F.max, full: F.full, top: F.top,
    mW: watts * 1e3, electrons: sig, peak, peakAt: [at % S.nx, Math.floor(at / S.nx)], mean: sum / n,
    // the brightest pixel's signal against its noise, and the largest signal against the noise in the dark
    snr: peak > 0 ? Math.min(S.well, peak) / noise : 0, range: S.well / ccdNoise(S, 0), fillOfWell: held / S.well,
    nms: bands.map(b => b.nm), nm: bands.reduce((a, b) => { let s = 0; for (const v of b.W) s += v; return s > a[1] ? [b.nm, s] : a; }, [0, 0])[0], exposure: S.exposure * 1e3,
    rgb: S.bayer ? () => out.rgbKept || (out.rgbKept = ccdDemosaic(S, F.counts)) : null,
  };
  ccdKept.set(el, { key, D, hits, out });
  return out;
}
/* now (the optimiser, scripts, the export, the tests), and for the panel (the field worked out off the page; busy while it is) */
// (driven light: its mean, engines/steady.js; one from the worker comes without what makes its colour picture)
function ccdMeanOf(el) {
  const C = steadyFig('ccd|' + el.id);
  if (C && !C.rgb && C.S.bayer) C.rgb = () => C.rgbKept || (C.rgbKept = ccdDemosaic(C.S, C.counts));
  return C;
}
export const ccdRead = el => ccdMeanOf(el) || ccdOf(el, el.arr ? null : diffraction(el));
export function ccdReadLater(el) {
  if (lightMode() !== 'field') { const C = ccdMeanOf(el); if (C) return { C, busy: false }; if (steadyWaits()) return { C: null, busy: true }; }
  if (el.arr) { const busy = facePending(el), C = busy && !fieldArrivals(el) ? null : ccdOf(el, null); return { C, busy }; }
  const r = diffractionLater(el);
  return { C: r.D || !r.busy ? ccdOf(el, r.D) : null, busy: r.busy };
}
/* A wavefront sensor's reading of an exposure (ccdRead's, or the one given): its spots and the wavefront they say; the light's
   wavelength, for the distance its lenslets' light goes, is the strongest one's on it */
const wfsKept = new WeakMap();
export function wfsRead(el, C = ccdRead(el)) {
  if (!el.arr || !C || !(C.mW > 0)) return null;
  let W = wfsKept.get(C);
  if (!W || W.key !== JSON.stringify(el.arr)) {
    const nm = C.nm || C.nms[0], R = wfsSpots(el, C, ccdGrid(el), nm);
    wfsKept.set(C, W = { key: JSON.stringify(el.arr), nm, ...R, fit: wfsFit(el, R) });
  }
  return W;
}
