import { randn, seededRng } from '../../../shared/core/numeric.js';

/* A CCD sensor's chain from light to numbers, pure: what each pixel makes of the energy that lands on it.
     light on a pixel's sensitive area, W, by wavelength
       -> photons in the exposure                 E t / (h c / lambda)
       -> electrons                               each photon one electron with probability QE(lambda): Poisson
       +  dark electrons                          dark current times the exposure: Poisson
       -> held in the well                        no more than the full well (the rest drained away: an anti-blooming
                                                  sensor, which every part here is taken to be)
       +  read noise                              Gaussian, electrons rms, added once as the pixel is read
       -> counts                                  electrons / gain + offset, a whole number from 0 to 2^bits - 1
   The light itself (how much lands on which pixel) is the bench's: engines/ccd.js sums the field or the rays over each
   pixel's own area and hands the watts here. A colour sensor is the same chain with a filter over each pixel: its
   quantum efficiency is the pixel's colour's curve (bayerAt), and the picture is put together from its neighbours
   (ccdDemosaic). */

const CCD_HC = 6.62607015e-34 * 299792458;                // J m
/* photons in a joule of light at this wavelength */
export const ccdPhotons = nm => nm * 1e-9 / CCD_HC;

/* a curve [[nm, value], ...] (rising in nm) read at a wavelength: straight between its points, nothing outside them */
export function ccdCurve(tab, nm) {
  if (!tab || !tab.length) return 0;
  if (nm < tab[0][0] || nm > tab[tab.length - 1][0]) return 0;
  let i = 1;
  while (i < tab.length - 1 && tab[i][0] < nm) i++;
  const a = tab[i - 1], b = tab[i];
  if (b[0] === a[0]) return b[1];
  const t = (nm - a[0]) / (b[0] - a[0]);
  return a[1] * (1 - t) + b[1] * t;
}

/* the colour over pixel (i across, j up) of a Bayer sensor whose first two rows read as `pat` ('RGGB': red and green,
   then green and blue): 0 red, 1 green, 2 blue */
export const bayerAt = (pat, i, j) => 'RGB'.indexOf((pat || 'RGGB')[(j & 1) * 2 + (i & 1)]);

/* the quantum efficiency of pixel (i, j) at a wavelength: S.qe one curve for a monochrome sensor, or with S.bayer the
   three curves S.qeRGB = [red, green, blue] */
export function ccdQeAt(S, nm, i, j) {
  return S.bayer ? ccdCurve(S.qeRGB[bayerAt(S.bayer, i, j)], nm) : ccdCurve(S.qe, nm);
}

/* The electrons the light alone would make in each pixel on average (no dark charge, no well, no noise).
   bands: [{ nm, W }], W the watts on each pixel's sensitive area (nx * ny numbers, row j after row j - 1). */
export function ccdMean(S, bands) {
  const n = S.nx * S.ny, mu = new Float64Array(n);
  for (const b of bands) {
    const ph = ccdPhotons(b.nm) * S.exposure;
    if (S.bayer) {
      const q = S.qeRGB.map(c => ccdCurve(c, b.nm) * ph);
      for (let j = 0, o = 0; j < S.ny; j++) for (let i = 0; i < S.nx; i++, o++) mu[o] += b.W[o] * q[bayerAt(S.bayer, i, j)];
    } else {
      const q = ccdCurve(S.qe, b.nm) * ph;
      if (q) for (let o = 0; o < n; o++) mu[o] += b.W[o] * q;
    }
  }
  return mu;
}

/* a whole number drawn from Poisson's law of mean mu: counted out for a small mean (Knuth), and for a large one the
   Gaussian it becomes, rounded (the two agree to a part in a thousand in spread by mu = 50) */
export function ccdPoisson(mu, rnd) {
  if (!(mu > 0)) return 0;
  if (mu > 50) return Math.max(0, Math.round(mu + Math.sqrt(mu) * randn(rnd)));
  const L = Math.exp(-mu);
  let k = 0, p = rnd();
  while (p > L) { k++; p *= rnd(); }
  return k;
}

/* the electrons one count stands for: the sensor's own, or with none set the whole well spread over the counts above
   the offset */
export const ccdGain = S => S.gain > 0 ? S.gain : S.well / Math.max(1, 2 ** S.bits - 1 - S.offset);

/* One frame from the mean signal (ccdMean). opts.noise false: the frame the noise averages to, each pixel its mean
   (clipped at the well, and counted without rounding to a whole count's noise: rounded as any count is). opts.seed:
   the frame's own run of random numbers, so the same seed gives the same frame.
   Returns { counts, e (electrons held), full (pixels at the full well), top (pixels at the last count), max, gain }. */
export function ccdFrame(S, mu, opts = {}) {
  const n = S.nx * S.ny, noise = opts.noise !== false, rnd = seededRng(opts.seed === undefined ? 1 : opts.seed);
  const e = new Float64Array(n), counts = new Float64Array(n), gain = ccdGain(S), last = 2 ** S.bits - 1, dark = S.dark * S.exposure;
  let full = 0, top = 0, max = 0;
  for (let o = 0; o < n; o++) {
    let q = noise ? ccdPoisson(mu[o], rnd) + ccdPoisson(dark, rnd) : mu[o] + dark;
    if (q >= S.well) { q = S.well; full++; }
    e[o] = q;
    let c = Math.round((q + (noise ? S.read * randn(rnd) : 0)) / gain + S.offset);
    if (c < 0) c = 0;
    if (c >= last) { c = last; top++; }
    counts[o] = c;
    if (c > max) max = c;
  }
  return { counts, e, full, top, max, gain };
}

/* what the noise in one pixel holding q signal electrons comes to, electrons rms: the light's own (shot), the dark
   charge's, the read noise and the step between counts (a twelfth of a count squared) */
export function ccdNoise(S, q) {
  const g = ccdGain(S);
  return Math.sqrt(Math.max(0, q) + S.dark * S.exposure + S.read * S.read + g * g / 12);
}

/* A colour picture from a Bayer frame: each pixel keeps its own colour's count and takes the other two as the mean of
   the nearest pixels that carry them (bilinear). Returns [red, green, blue], nx * ny each. */
export function ccdDemosaic(S, counts) {
  const { nx, ny } = S, out = [0, 1, 2].map(() => new Float64Array(nx * ny));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const o = j * nx + i, own = bayerAt(S.bayer, i, j);
    for (let c = 0; c < 3; c++) {
      if (c === own) { out[c][o] = counts[o]; continue; }
      let s = 0, m = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= nx || b >= ny || bayerAt(S.bayer, a, b) !== c) continue;
        s += counts[b * nx + a]; m++;
      }
      out[c][o] = m ? s / m : 0;
    }
  }
  return out;
}
