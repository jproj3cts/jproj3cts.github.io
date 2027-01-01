import { frame, toWorld } from '../../core/mask.js';
import { lastTrace } from '../../engines/trace.js';
import { CCD_BAYER, arrDepth, ccdBody, ccdHeight, ccdWidth } from '../../parts/ccd.js';
import { tileSag } from '../../core/lenslets.js';
import { lensletTicks } from './cube.js';
import { autoBox, wfsSection, wfsSetup } from './wfs.js';
import { fmtBox } from '../../core/format.js';
import { SPEC_SENSORS } from '../../parts/spectrometer.js';
import { ccdGain, ccdNoise } from '../../core/ccd.js';
import { ccdReadLater, ccdSensorOf, ccdWhole } from '../../engines/ccd.js';
import { ctx, getCss, pathLocal, selInk, sx, sy } from '../render.js';
import { V } from '../../state/project.js';
import { hooks } from '../../core/hooks.js';
import { bindSync, helpLine, panel, propTable, vs } from '../panel.js';
import { h } from '../../../../shared/ui/dom.js';
import { drawAxes, plotArea, plotCsv, plotSaveRow } from '../plots.js';
import { setProp } from '../say.js';

/* CCD sensor on the page: drawn on the bench, picked by the pointer, edited in its panel. What it is: parts/ccd.js; the
   light on its pixels: engines/ccd.js; its chain from watts to counts: core/ccd.js */

export const CCD_BACK = 1.2;                     // mm: the chip and its carrier behind the face, as drawn

function drawCcd(el, sel) {
  // (its body is drawn under this, from above; here what is in the front of it)
  const L = ccdWidth(el) / 2, k = 1 / V().scale, f = frame(el);
  if (el.arr) {
    // the plate of lenslets on its face, and its pixels behind it
    const F = { ...f }, T = { p: el.arr.pitch, c: 1 / el.arr.R, k: el.arr.k }, near = T.p * V().scale >= 5, E = [];
    if (near) for (let i = -Math.ceil(L / T.p); i <= Math.ceil(L / T.p); i++) for (let q = -4; q < 4; q++) { const y = (i + q / 8) * T.p; if (y > -L && y < L) E.push([-tileSag(T, y, 0), y]); }
    pathLocal(F, [[-el.arr.t, -L - 0.6], [0, -L - 0.6], ...E, [0, L + 0.6], [-el.arr.t, L + 0.6]], true);
    ctx.fillStyle = 'rgba(115,185,202,0.16)'; ctx.fill(); ctx.strokeStyle = sel ? selInk() : getCss('--rt-glass'); ctx.lineWidth = 1.2; ctx.stroke();
    lensletTicks(F, T.p, L, 0);
    [f.ox, f.oy] = toWorld(F, -arrDepth(el), 0);
  }
  // the carrier behind the chip, then the sensitive face as a line
  pathLocal(f, [[-CCD_BACK, -L - 0.6], [0, -L - 0.6], [0, L + 0.6], [-CCD_BACK, L + 0.6]], true);
  ctx.fillStyle = 'rgba(40,52,74,0.85)'; ctx.fill();
  pathLocal(f, [[0, -L], [0, L]]);
  ctx.strokeStyle = sel ? selInk() : getCss('--rt-screen'); ctx.lineWidth = sel ? 4 : 3; ctx.stroke();
  // its pixels as ticks, while they are far enough apart on the page to tell
  const px = el.pitch * 1e-3;
  if (px * V().scale >= 4) {
    ctx.strokeStyle = 'rgba(255,179,71,0.6)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 0; i <= el.nx; i++) { const y = -L + i * px, [ax, ay] = toWorld(f, 0, y), [bx, by] = toWorld(f, 4 * k, y); ctx.moveTo(sx(ax), sy(ay)); ctx.lineTo(sx(bx), sy(by)); }
    ctx.stroke();
  }
  const hits = lastTrace.screens[el.id] || [];
  if (el.arr) return;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const t of hits) { if (t.chief) continue; const [x1, y1] = toWorld(f, 0, t.y); ctx.fillRect(sx(x1) - 1.5, sy(y1) - 1.5, 3, 3); }
}
const hitCcd = (el, lx, ly, tol) => { const [x0, , y0, y1] = ccdBody(el); return lx <= tol + 0.4 && lx >= x0 - tol && ly >= y0 - tol && ly <= y1 + tol; };

const ccdFmtMw = v => { if (!(v > 0)) return '0 mW'; for (const [k, u] of [[1, 'mW'], [1e-3, 'µW'], [1e-6, 'nW'], [1e-9, 'pW']]) if (v >= k) return +(v / k).toPrecision(3) + ' ' + u; return +(v * 1e12).toPrecision(3) + ' fW'; };
const ccdFmtN = v => (v >= 1e6 ? v.toExponential(2) : String(+v.toPrecision(4)));

/* The frame as a picture: at most a canvas pixel a sensor pixel, each block of sensor pixels shown by its brightest.
   Pixels at the last count are red in the grey views. */
function ccdPicture(el, C, cw, ch) {
  const img = new ImageData(cw, ch), d = img.data, last = C.last, log = el.view === 'log';
  const rgb = el.view === 'colour' && C.rgb ? C.rgb() : null;
  const tone = v => 255 * (log ? Math.log(1 + v) / Math.log(1 + last) : v / last);
  for (let y = 0; y < ch; y++) {
    const j0 = Math.floor(y * C.ny / ch), j1 = Math.max(j0 + 1, Math.floor((y + 1) * C.ny / ch));
    for (let x = 0; x < cw; x++) {
      const i0 = Math.floor(x * C.nx / cw), i1 = Math.max(i0 + 1, Math.floor((x + 1) * C.nx / cw)), o = 4 * (y * cw + x);
      let m = 0, at = j0 * C.nx + i0;
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const q = j * C.nx + i, v = rgb ? rgb[0][q] + rgb[1][q] + rgb[2][q] : C.counts[q]; if (v > m) { m = v; at = q; } }
      if (rgb) { d[o] = tone(rgb[0][at]); d[o + 1] = tone(rgb[1][at]); d[o + 2] = tone(rgb[2][at]); }
      else if (m >= last) { d[o] = 219; d[o + 1] = 53; d[o + 2] = 80; }
      else d[o] = d[o + 1] = d[o + 2] = tone(m);
      d[o + 3] = 255;
    }
  }
  return img;
}

/* its Readout: the exposure as a picture (a line sensor: counts against pixel), its settings and what it comes to */
function ccdFrameSection(el) {
  const cv = h('canvas', { height: '210', style: 'width:100%;display:block;image-rendering:pixelated' }), rows = h('div', { class: 'rt-readout' }), busy = h('p', { class: 'rt-lsub', hidden: '' }, 'Its light is being worked out…');
  const colour = CCD_BAYER.includes(el.bayer);
  if (!colour && el.view === 'colour') el.view = 'counts';
  panel.append(cv, plotSaveRow(cv), busy, propTable(el, [
    ...(el.line ? [] : [{ name: 'Show', choose: [['counts', 'Counts'], ['log', 'Counts, log'], ...(colour ? [['colour', 'Colour']] : [])], get: () => el.view, set: v => { el.view = v; }, title: 'Counts: black at none, white at the converter’s last count, red where a pixel is at it. Colour: the picture put together from the mosaic.' }]),
    { name: 'Exposure', path: 'exposure', unit: 'ms' },
    { name: 'Noise', tick: () => el.noise, set: v => { el.noise = v; }, title: 'Off: the mean frame, with no shot, dark or read noise drawn.' },
    ...(el.noise ? [{ name: 'Seed', path: 'seed', opts: { noSweep: true }, title: 'One seed, one frame: change it for another exposure of the same light.' }] : []),
  ]), rows);
  const draw = C => {
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 280, c = cv.getContext('2d');
    if (el.line) {
      const hgt = 210;
      cv.style.imageRendering = 'auto'; cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); cv.style.height = hgt + 'px';
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hgt);
      const yr = [0, Math.max(1, Math.min(C.last, C.max * 1.1))], xr = [0, C.nx], sY = { kind: 'plain', title: 'counts' }, sX = { kind: 'plain', title: 'pixel' };
      const A = plotArea(c, w, hgt, yr, sY), X = x => A.l + x / C.nx * A.w, Y = v => A.t + A.h - Math.min(yr[1], v) / yr[1] * A.h;
      c.save(); c.beginPath(); c.rect(A.l, A.t, A.w, A.h); c.clip();
      c.strokeStyle = '#db3550'; c.lineWidth = 1.3; c.beginPath();
      // at most two points a screen pixel: each the most of the pixels it stands for
      const step = Math.max(1, Math.floor(C.nx / (A.w * 2)));
      for (let i = 0, j = 0; i < C.nx; i += step, j++) { let m = 0; for (let q = i; q < Math.min(C.nx, i + step); q++) m = Math.max(m, C.counts[q]); const px = X(i + 0.5), py = Y(m); j ? c.lineTo(px, py) : c.moveTo(px, py); }
      c.stroke(); c.restore();
      drawAxes(c, A, xr, yr, sX, sY);
      plotCsv(cv, el.name + ' line', ['pixel', 'position_mm', 'counts', 'electrons'], () => { const e = C.e || ccdWhole(el).e; return Array.from(C.counts, (v, i) => [i, (i + 0.5 - C.nx / 2) * el.pitch * 1e-3, v, e[i]]); });
      return;
    }
    const cw = Math.max(1, Math.min(C.nx, Math.round(w * dpr), 512)), ch = Math.max(1, Math.min(C.ny, Math.round(cw * C.ny / C.nx)));
    cv.width = cw; cv.height = ch; cv.style.height = Math.max(8, Math.min(420, Math.round(w * ccdHeight(el) / ccdWidth(el)))) + 'px';
    c.setTransform(1, 0, 0, 1, 0, 0); c.putImageData(ccdPicture(el, C, cw, ch), 0, 0);
    // the counts, a row of the file a row of pixels
    plotCsv(cv, el.name + ' frame', Array.from({ length: C.nx }, (_, i) => 'column_' + i), () => Array.from({ length: C.ny }, (_, j) => Array.from(C.counts.subarray(j * C.nx, (j + 1) * C.nx))));
  };
  let sig = '', shown = null;
  bindSync(cv, () => {
    const { C, busy: b, old } = ccdReadLater(el);
    // (while a sweep plays each step waits in its turn: the greyed picture says it, without the rows below jumping)
    setProp(busy, 'hidden', !b || !!hooks.playing());
    for (const n of [cv, rows]) n.classList.toggle('rt-stale', !!old);
    if (!C) return;
    const r = [];
    if (!(C.mW > 0)) r.push(['Light', 'None on its pixels']);
    else {
      r.push(['Light on its pixels', ccdFmtMw(C.mW)], ['Wavelength', C.nms.slice(0, 6).map(n => +n.toPrecision(5)).join(', ') + (C.nms.length > 6 ? '…' : '') + ' nm']);
      r.push(['Brightest pixel', 'column ' + C.peakAt[0] + (el.line ? '' : ', row ' + C.peakAt[1])], ['Signal there', ccdFmtN(Math.min(C.S.well, C.peak)) + ' e⁻' + (C.peak > C.S.well ? ' (the well is full)' : '')]);
      r.push(['Signal-to-noise there', ccdFmtN(C.snr)]);
    }
    r.push(['Highest count', C.max + ' of ' + C.last], ['Mean count', ccdFmtN(C.mean)]);
    if (C.full) r.push(['Pixels at the full well', String(C.full)]);
    if (C.top && C.top !== C.full) r.push(['Pixels at the last count', String(C.top)]);
    if (C.full || C.top) r.push(['', 'Saturated: shorten the exposure or dim the light.']);
    const s2 = JSON.stringify(r);
    if (s2 !== sig) { sig = s2; rows.replaceChildren(h('dl', null, ...r.flatMap(([a, b2]) => [h('dt', null, a), h('dd', null, b2)]))); }
    if (C !== shown || cv._view !== el.view) { shown = C; cv._view = el.view; draw(C); }
  });
}

function ccdPanel(el) {
  if (vs(el).screenTab !== 'params') { if (el.arr) wfsSection(el, ccdPicture); else ccdFrameSection(el); return; }
  if (el.arr) wfsSetup(el);
  const S = () => ccdSensorOf(el), colour = CCD_BAYER.includes(el.bayer);
  panel.append(h('h3', null, 'Pixels'), propTable(el, [
    { name: 'Pixels across', path: 'nx', opts: { noSweep: true, commit: true } },
    ...(el.line ? [{ name: 'Pixel height', path: 'pixH', unit: 'µm' }] : [{ name: 'Rows', path: 'ny', opts: { noSweep: true, commit: true }, title: 'Rows of pixels, out of the bench plane.' }]),
    { name: 'Pitch', path: 'pitch', unit: 'µm', title: 'From one pixel to the next' + (el.line ? '.' : ': the pixels are square.') },
    { name: 'Fill factor', path: 'fill', unit: '%', dflt: 100, title: 'The part of each pixel’s area that is sensitive: a rectangle at its middle. Light beside it is lost.' },
    { name: 'Width', unit: 'mm', read: () => String(+ccdWidth(el).toPrecision(5)), title: 'Across the bench: the pixels times their pitch.' },
    { name: 'Height', unit: 'mm', read: () => String(+ccdHeight(el).toPrecision(5)), title: 'Out of the bench plane.' },
  ]));
  panel.append(h('h3', null, 'Response'), propTable(el, [
    { name: 'Sensor', choose: [...Object.entries(SPEC_SENSORS).map(([k, s]) => [k, s.name]), ['flat', 'Flat']], get: () => el.sensor, set: v => { el.sensor = v; }, title: 'Its quantum efficiency by wavelength. Flat: one figure at every wavelength.' },
    ...(el.sensor === 'flat' ? [{ name: 'Quantum efficiency', path: 'qe', unit: '%' }] : []),
    ...(el.line || el.arr ? [] : [{ name: 'Colour mosaic', choose: [['none', 'None'], ...CCD_BAYER.map(b => [b, b])], get: () => el.bayer, set: v => { el.bayer = v; }, title: 'A Bayer mosaic of red, green and blue filters over the pixels: its top-left four, row by row.' }]),
    ...(colour ? [{ name: 'Red centre', path: 'fR', unit: 'nm' }, { name: 'Green centre', path: 'fG', unit: 'nm' }, { name: 'Blue centre', path: 'fB', unit: 'nm' },
      { name: 'Filter width', path: 'fW', unit: 'nm', title: 'Each filter’s full width at half maximum: a Gaussian passband.' }, { name: 'Filter peak', path: 'fT', unit: '%', title: 'Each filter’s transmission at its centre.' }] : []),
  ]));
  // (a wavefront sensor whose exposure the light sets: the one here, and what goes by it, is not the one used)
  const auto = !!(el.arr && el.arr.auto);
  panel.append(h('h3', null, 'Charge and read-out'), propTable(el, [
    auto ? { name: 'Exposure', read: () => 'auto', unit: 'ms', title: 'Set by the light. What it comes to is in its Readout. To set it by hand, untick Exposure set by the light, under Reading.' } : { name: 'Exposure', path: 'exposure', unit: 'ms' },
    { name: 'Full well', path: 'well', unit: 'e⁻', title: 'The electrons a pixel holds. More is drained away: neighbours do not bloom.' },
    { name: 'Dark current', path: 'dark', unit: 'e⁻/s', title: 'Each pixel’s, with no light.' },
    { name: 'Read noise', path: 'read', unit: 'e⁻', title: 'rms, each time a pixel is read.' },
    { name: 'Bit depth', path: 'bits', opts: { noSweep: true } },
    { name: 'Gain', path: 'gain', unit: 'e⁻/count', dflt: 0, opts: { ...autoBox }, title: 'Electrons a count. auto, or left blank: the full well lands on the converter’s last count.' },
    { name: 'Offset', path: 'offset', unit: 'counts', title: 'What a pixel reads with no light, so the read noise is not cut off at nought.' },
    { name: 'Gain used', unit: 'e⁻/count', read: () => (el.gain > 0 ? null : fmtBox(+ccdGain(S()).toPrecision(4))) },
    auto ? null : { name: 'Dark charge an exposure', unit: 'e⁻', read: () => fmtBox(+(el.dark * el.exposure * 1e-3).toPrecision(3)) },
    { name: 'Noise in the dark', unit: 'e⁻', read: () => fmtBox(+ccdNoise(S(), 0).toPrecision(3)), title: 'rms: the dark charge’s shot noise, the read noise and the step between counts.' },
    { name: 'Dynamic range', unit: 'dB', read: () => (20 * Math.log10(el.well / ccdNoise(S(), 0))).toFixed(1), title: 'The full well over the noise in the dark.' },
  ]));
  panel.append(helpLine('What it reads, and how.', ['Each beam arrives as its diffracted field on the face, added up over each pixel’s sensitive area; a lamp, which has no field, arrives ray by ray. The watts become photons, the photons electrons at the quantum efficiency, with shot noise; dark charge adds; the well clips; the read adds its noise; the converter gives whole counts. Its Readout shows one exposure.']));
}

export const CCD_UI = {
  draw: drawCcd, hit: hitCcd, panel: ccdPanel, rank: 1,
};
