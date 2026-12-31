import { clamp } from '../../../shared/core/limits.js';
import { num } from '../core/maths.js';
import { nextName } from '../state/project.js';
import { SPEC_SENSORS } from './spectrometer.js';
import { normLenslets, tileDepth, tileOf } from '../core/lenslets.js';

export const CCD_MOST = 2 ** 22;                  // pixels at most (2048 by 2048): each is kept as a number or four
export const CCD_BAYER = ['RGGB', 'BGGR', 'GRBG', 'GBRG'];
/* mm: the sensitive area's width along the bench and its height out of it (a line sensor: one row of tall pixels) */
export const ccdRows = el => (el.line ? 1 : el.ny);
export const ccdWidth = el => el.nx * el.pitch * 1e-3;
export const ccdHeight = el => ccdRows(el) * (el.line ? el.pixH : el.pitch) * 1e-3;

/* how far a wavefront sensor's pixels are behind its face, mm */
export const arrDepth = el => (el.arr ? el.arr.t + el.arr.gap : 0);
/* its body, [x0, x1, y0, y1, z0, z1] in its own frame, mm: a closed box, its front just behind the face the light is read on (a wavefront
   sensor's: its lenslets'). Drawn (core/part-solids.js, the 3D view), held (core/holders.js), and met by the light (core/det-housing.js) */
export const ccdBody = el => { const w = Math.max(ccdWidth(el) / 2 + 5, 14), h = Math.max(ccdHeight(el) / 2 + 5, 14); return [-24 - arrDepth(el), -0.3, -w, w, -h, h]; };

/* a wavefront sensor's own settings: its plate of fused-silica lenslets, facing the light, over the pixels (engines/wfs.js), and how its
   counts are read. A new one's focus on the pixels at 633 nm */
function normArr(a) {
  const L = normLenslets({ pitch: isFinite(a.pitch) ? a.pitch : 0.15, R: isFinite(a.R) && +a.R > 0 ? a.R : 2.3, k: a.k });
  return { ...L, pitch: Math.max(0.05, L.pitch), t: clamp(num(a.t, 1), Math.max(0.01, 1.2 * tileDepth(tileOf({ ...L, pitch: Math.max(0.05, L.pitch) }, 1))), 20), gap: clamp(num(a.gap, 4.346), 0.01, 500),
    auto: a.auto !== false,                                      // the exposure set so the brightest pixel is at seven tenths of the well
    cut: clamp(num(a.cut, 10), 0, 90),                           // %: counts under this much of a cell's brightest left out of its centroid
    least: clamp(num(a.least, 5), 0.01, 100),                    // %: cells with less light than this of the brightest cell's left out
    terms: Math.round(clamp(num(a.terms, 14), 2, 15)),           // Zernike terms fitted, from the tilts on
    pupil: Math.max(0, num(a.pupil, 0)),                         // mm: the circle they are fitted over (0: round the lit lenslets)
    show: ['map', 'spots', 'counts', 'log'].includes(a.show) ? a.show : 'map',
    off: ['none', 'tilt', 'focus'].includes(a.off) ? a.off : 'tilt' };           // taken off the wavefront shown: nothing, its tilt, or its tilt and curve
}

/* CCD sensor: a grid of pixels (or one line of them) that turns the light landing on each into counts: photons to
   electrons at the quantum efficiency, with shot noise, dark current, the full well, read noise and the converter. The
   chain itself is core/ccd.js; the light on each pixel, engines/ccd.js. The defaults are a generic sensor, not a real one. */
export const CCD = {
  type: 'ccd', label: 'CCD sensor',
  picker: [{ key: 'ccd', short: 'CCD sensor', long: 'CCD sensor (a grid of pixels: a camera)' }, { key: 'ccdline', short: 'Line sensor', long: 'Linear CCD sensor (one row of pixels)' },
    { key: 'wfs', short: 'Wavefront sensor', long: 'Wavefront sensor (Shack\u2013Hartmann: a plate of lenslets over a sensor)' }],
  keys: ['ccd', 'ccdline', 'wfs'],
  make: (x, y, kind) => kind === 'ccdline'
    ? { type: 'ccd', name: nextName('Line sensor'), x, y, angle: 180, line: true, nx: 2048, pitch: 14, pixH: 200, well: 60000, read: 30, dark: 50, bits: 16 }
    : kind === 'wfs' ? { type: 'ccd', name: nextName('Wavefront sensor'), x, y, angle: 180, arr: {} }
    : { type: 'ccd', name: nextName('CCD'), x, y, angle: 180 },
  norm(e, base) {
    const line = e.line === true, arr = !line && e.arr && typeof e.arr === 'object' ? normArr(e.arr) : null;
    const nx = Math.round(clamp(num(e.nx, 1024), 1, 8192)), pitch = clamp(num(e.pitch, 5), 0.5, 1000);
    const o = Object.assign(base, {
      ...(line ? { line: true } : {}),
      ...(arr ? { arr } : {}),
      nx, ny: line ? 1 : Math.round(clamp(num(e.ny, 1024), 1, Math.min(8192, Math.floor(CCD_MOST / nx)))),
      pitch,                                                       // µm: pixel to pixel, along the bench (and up it, an area sensor)
      pixH: clamp(num(e.pixH, 200), 0.5, 10000),                   // µm: a line sensor's pixel height
      fill: clamp(num(e.fill, 100), 1, 100),                       // %: the part of each pixel's area that is sensitive
      sensor: SPEC_SENSORS[e.sensor] || e.sensor === 'flat' ? e.sensor : 'si',
      qe: clamp(num(e.qe, 50), 0, 100),                            // %: the flat sensor's quantum efficiency
      exposure: clamp(num(e.exposure, 1), 1e-6, 3.6e6),            // ms
      well: clamp(num(e.well, 20000), 1, 1e9),                     // electrons a pixel holds
      read: clamp(num(e.read, 10), 0, 1e6),                        // electrons rms, each read
      dark: clamp(num(e.dark, 1), 0, 1e9),                         // electrons a second, each pixel
      gain: clamp(num(e.gain, 0), 0, 1e6),                         // electrons a count (0: the well on the converter's range)
      bits: Math.round(clamp(num(e.bits, 12), 1, 16)),
      offset: Math.round(clamp(num(e.offset, 50), 0, 65535)),      // counts with no light
      noise: e.noise !== false,                                    // false: the mean frame, no noise drawn
      seed: Math.round(clamp(num(e.seed, 1), 0, 1e9)),
      bayer: !line && !arr && CCD_BAYER.includes(e.bayer) ? e.bayer : 'none',
      fR: clamp(num(e.fR, 600), 200, 2000), fG: clamp(num(e.fG, 540), 200, 2000), fB: clamp(num(e.fB, 460), 200, 2000),   // nm: the colour filters' centres
      fW: clamp(num(e.fW, 90), 1, 1000),                           // nm: their full width at half maximum
      fT: clamp(num(e.fT, 90), 0, 100),                            // %: their peak transmission
      view: ['counts', 'log', 'colour'].includes(e.view) ? e.view : 'counts',
      absorb: true,
    });
    o.length = ccdWidth(o);                                        // its face on the bench is its pixels' own width
    return o;
  },
  zSquare: true,
  guide: {
    what: 'A CCD sensor: a grid of pixels, or one row of them, that turns the light on each into counts. Photons become electrons at the quantum efficiency with shot noise, dark current adds, the well clips (anti-blooming), the read adds its noise and the converter gives whole counts. Each beam is read as its diffracted field on the face; a lamp, which has no field, ray by ray.',
    how: 'line: true is the one row. arr: {} makes it a wavefront sensor (Shack\u2013Hartmann): a plate of lenslets over its pixels.',
    angle: 'the direction its face points: towards the light it records.',
    fields: {
      arr: 'a wavefront sensor\u2019s lenslets and reading: { pitch (mm, square cells), R (mm, each lenslet\u2019s radius), k (conic), t (mm, the fused-silica plate), gap (mm, plate to pixels), auto (exposure set by the light), cut (%, counts left out of a centroid), least (%, faint cells left out), terms (Zernike terms, 2 to 15), pupil (mm across, 0 round the lit lenslets), show ("map", "spots", "counts" or "log"), off ("none", "tilt" or "focus": what is taken off the wavefront shown) }. Left out: a plain sensor.',
      line: 'true: a linear sensor, one row of nx pixels each pixH tall.', nx: 'pixels along the bench.', ny: 'pixel rows out of the bench plane (1 on a line sensor).',
      pitch: 'µm: pixel pitch (pixels are square on an area sensor).', pixH: 'µm: a line sensor’s pixel height.', fill: '%: the sensitive part of each pixel’s area, a rectangle at its middle.',
      length: 'mm: the sensor’s width, nx × pitch (worked out; set nx and pitch).',
      sensor: '"si", "ingaas", "ingaasx" (quantum efficiency curves by wavelength) or "flat" (qe at every wavelength).', qe: '%: the flat sensor’s quantum efficiency.',
      exposure: 'ms: how long the pixels gather light.', well: 'electrons a pixel holds; more is drained away (no blooming).', read: 'electrons rms: read noise.', dark: 'electrons a second per pixel: dark current.',
      gain: 'electrons a count; 0 puts the full well on the converter’s last count.', bits: 'the converter’s bit depth.', offset: 'counts read with no light.',
      noise: 'false gives the mean frame: no shot, dark or read noise drawn.', seed: 'the noise’s seed: one seed, one frame.',
      bayer: '"none" (monochrome) or a colour mosaic: "RGGB", "BGGR", "GRBG", "GBRG" (the top-left 2×2, row by row).', fR: 'nm: the red filter’s centre.', fG: 'nm: the green filter’s centre.', fB: 'nm: the blue filter’s centre.',
      fW: 'nm: the colour filters’ width (FWHM), each a Gaussian passband.', fT: '%: the colour filters’ peak transmission.', view: '"counts", "log" or "colour" (the demosaiced picture of a Bayer sensor): how the frame is shown.',
    },
  },
};
