import { lensletWhy } from '../../core/lenslets.js';
import { ccdGrid, ccdReadLater, wfsFigures, wfsRead } from '../../engines/ccd.js';
import { WFS_OFF, arrCells, arrDistance, arrFocal, arrIndex, wfsMost } from '../../engines/wfs.js';
import { ZERNIKE_NAMES } from '../../engines/lens-analysis.js';
import { benchNms, lightMode } from '../../state/elements.js';
import { diverge } from '../lens-analyses.js';
import { hooks } from '../../core/hooks.js';
import { fmtBox } from '../../core/format.js';
import { getEl } from '../../state/elements.js';
import { getPath } from '../../state/params.js';
import { paramLabel, playing } from '../sweeps.js';
import { wfsLost } from '../../engines/aberration.js';
import { bindSync, helpLine, panel, propTable } from '../panel.js';
import { h } from '../../../../shared/ui/dom.js';
import { csvSaveRow, plotCsv, plotSaveRow } from '../plots.js';
import { setProp } from '../say.js';
import { faceDoubt, faceFull } from '../heavy.js';
import { changed } from '../actions.js';
import { checkpoint } from '../tabs.js';

/* A wavefront sensor's panel: a CCD sensor with a plate of lenslets over it (parts/ccd.js, el.arr). Its light and its reading:
   engines/wfs.js. Its pixels, response and read-out are the sensor's own sections (ccd.js). */
/* a box whose 0, or nothing in it, is a figure the sensor finds for itself */
export const autoBox = { blank: 0, placeholder: 'auto', fmt: v => (v > 0 ? fmtBox(v) : '') };
const nmOf = () => benchNms()[0] || 633, fig = (v, n = 3) => String(+v.toPrecision(n)).replace('-', '\u2212');

export function wfsSetup(el) {
  const A = el.arr, nm = nmOf(), G = () => ccdGrid(el), at = 'At ' + (+nm.toPrecision(5)) + ' nm.';
  panel.append(h('h3', null, 'Lenslets'), propTable(el, [
    { name: 'Pitch', path: 'arr.pitch', unit: 'mm', dflt: 0.15, title: 'From one lenslet to the next, across and up: square cells with no gap between them.' },
    { name: 'Radius', path: 'arr.R', unit: 'mm', dflt: 2.3, opts: { limit: v => lensletWhy(el.arr, 'R', v) }, title: 'Each lenslet\u2019s radius of curvature, in fused silica, facing the light.' },
    { name: 'Conic', path: 'arr.k', dflt: 0 },
    { name: 'Plate', path: 'arr.t', unit: 'mm', dflt: 1, opts: { limit: v => lensletWhy(el.arr, 't', v) }, title: 'The plate\u2019s thickness.' },
    { name: 'Plate to pixels', path: 'arr.gap', unit: 'mm', dflt: 4.346 },
    { name: 'Focal length', unit: 'mm', read: () => fig(arrFocal(A, nm), 4), title: at },
    { name: 'Lenslets to pixels', unit: 'mm', read: () => fig(arrDistance(A, nm), 4), title: 'As the light goes: the plate\u2019s thickness over its index, and the gap. The spots are sharpest where this is the focal length.' },
    { name: 'Spot width', unit: '\u00b5m', read: () => fig(2 * nm * 1e-3 * arrDistance(A, nm) / A.pitch), title: 'Between the first dark lines either side of a spot: 2\u03bbd/p. ' + at },
    { name: 'Steepest slope', unit: 'mrad', read: () => fig(1e3 * wfsMost(A, nm)), title: 'The wavefront slope that puts a spot against the edge of its own cell. ' + at },
    { name: 'Lenslets', read: () => { const c = arrCells(A, G()); return (2 * c.nu + 1) + ' \u00d7 ' + (2 * c.nv + 1); }, title: 'How many whole ones are over the pixels.' },
  ]));
  panel.append(h('button', { class: 'rt-link', type: 'button', onclick: () => { checkpoint(); A.gap = Math.max(0.01, +(arrFocal(A, nm) - A.t / arrIndex(nm)).toFixed(4)); changed(true); } }, 'Put the pixels at the focus'));
  panel.append(h('h3', null, 'Reading'), propTable(el, [
    { name: 'Exposure set by the light', tick: () => A.auto, set: v => { A.auto = v; }, title: 'Its brightest pixel at seven tenths of the full well. Off: the exposure below.' },
    { name: 'Centroid cut', path: 'arr.cut', unit: '%', dflt: 10, title: 'Counts under this share of a cell\u2019s brightest are left out of its spot\u2019s centroid: the noise, and the tails of its neighbours.' },
    { name: 'Faintest cell', path: 'arr.least', unit: '%', dflt: 5, title: 'Lenslets with less light than this share of the brightest one\u2019s are left out.' },
    { name: 'Zernike terms', path: 'arr.terms', dflt: 14, opts: { noSweep: true }, title: 'How many are fitted, from the tilts on: 2 the tilts, 3 the curve too, 14 to second coma.' },
    { name: 'Pupil', path: 'arr.pupil', unit: 'mm', dflt: 0, opts: { ...autoBox }, title: 'The circle they are fitted over, about the sensor\u2019s middle. auto, or left blank: the circle round the lit lenslets.' },
  ]));
}

// the width the picture may take: what its panel has inside its padding, not the picture's own, which a small one has shrunk
const panelWide = cv => { const p = cv.parentNode; if (!p || !p.clientWidth) return 0; const c = getComputedStyle(p); return p.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); };

/* The scale the wavefront's picture is drawn to while a sweep or the drives play: the most its height and its pupil have been since
   they began, for what is shown now, so a wavefront that grows is seen to grow. At rest each reading has its own. */
const heldScale = new WeakMap();
function scaleHeld(el, half, a) {
  if (!hooks.playing()) { heldScale.delete(el); return { half, a }; }
  const key = [el.arr.off, el.arr.pupil, el.arr.terms].join('|'), was = heldScale.get(el), S = was && was.key === key ? { key, half: Math.max(half, was.half), a: Math.max(a, was.a) } : { key, half, a };
  heldScale.set(el, S);
  return S;
}
/* the settings a playing sweep moves, as they stand with the reading on show: a reading is worked out behind the parts, and says whose it is */
const sweptAt = new WeakMap();
const sweptNow = () => [...playing.values()].map(p => [getEl(p.id), p.path]).filter(([e]) => e).map(([e, path]) => e.name + ' ' + paramLabel(path) + ' ' + fig(getPath(e, path), 4));

const OFF_SAYS = { none: 'nothing taken off', tilt: 'tilt taken off', focus: 'tilt and curve taken off' };
/* the wavefront's height, or the spots on the frame, or the frame */
export function wfsSection(el, picture) {
  const A = el.arr, cv = h('canvas', { style: 'width:100%;display:block', role: 'img' }), key = h('div', { class: 'rt-lkeybar' }), rows = h('div', { class: 'rt-readout' }), terms = h('div'), save = csvSaveRow(terms, 'The figures and Zernike terms as a table'), busy = h('p', { class: 'rt-lsub', hidden: '' }, 'Its light is being worked out\u2026');
  panel.append(cv, key, plotSaveRow(cv), busy, propTable(el, [
    { name: 'Show', choose: [['map', 'Wavefront'], ['spots', 'Spots'], ['counts', 'Counts'], ['log', 'Counts, log']], get: () => A.show, set: v => { A.show = v; }, title: 'Spots: the frame with each lenslet\u2019s cell and the centroid found in it.' },
    { name: 'Taken off', choose: [['none', 'Nothing'], ['tilt', 'Tilt'], ['focus', 'Tilt and curve']], get: () => A.off, set: v => { A.off = v; }, title: 'What is taken off the wavefront before it is shown and its RMS worked out.' },
    ...(A.auto ? [] : [{ name: 'Exposure', path: 'exposure', unit: 'ms' }]),
    { name: 'Noise', tick: () => el.noise, set: v => { el.noise = v; }, title: 'Off: the mean frame, with no shot, dark or read noise drawn.' },
    ...(el.noise ? [{ name: 'Seed', path: 'seed', opts: { noSweep: true }, title: 'One seed, one frame.' }] : []),
  ]), rows, terms, save);
  const map = (C, W) => {
    const F = W && W.fit, n = 160, img = new ImageData(n, n), H = new Float64Array(n * n).fill(NaN), from = WFS_OFF[A.off];
    let lo = Infinity, hi = -Infinity;
    if (F && !F.line) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = 2 * (i + 0.5) / n - 1, y = 1 - 2 * (j + 0.5) / n; if (x * x + y * y <= 1) { const v = H[j * n + i] = 1e6 * F.height(F.cu + x * F.a, F.cv + y * F.a, from); lo = Math.min(lo, v); hi = Math.max(hi, v); } }
    const mid = (lo + hi) / 2, S = F && !F.line ? scaleHeld(el, Math.max(1e-3, (hi - lo) / 2), F.a) : { half: 1, a: 1 }, half = S.half;
    H.forEach((v, o) => { if (isFinite(v)) img.data.set([...diverge((v - mid) / half), 255], 4 * o); });
    cv.width = cv.height = n;
    const c = cv.getContext('2d'), k = F && !F.line ? F.a / S.a : 1;
    c.putImageData(img, 0, 0);
    if (k < 1) { const own = document.createElement('canvas'); own.width = own.height = n; own.getContext('2d').putImageData(img, 0, 0); c.clearRect(0, 0, n, n); c.drawImage(own, n * (1 - k) / 2, n * (1 - k) / 2, n * k, n * k); }
    const w = Math.min(240, cv.parentNode ? cv.parentNode.clientWidth || 240 : 240); Object.assign(cv.style, { width: w + 'px', height: (F && !F.line ? w : 0) + 'px', margin: '0 auto', imageRendering: 'auto' });
    cv.setAttribute('aria-label', F && !F.line ? 'The wavefront: RMS ' + fig(F.rms * 1e6) + ' nm' : 'No wavefront');
    key.replaceChildren(...(F && !F.line ? [h('span', { class: 'mono' }, '\u2212' + fig(half)), h('i', { 'aria-hidden': 'true' }), h('span', { class: 'mono' }, '+' + fig(half) + ' nm')] : []));
    plotCsv(cv, el.name + ' wavefront', ['across_mm', 'up_mm', 'height_nm'], () => { const o = []; H.forEach((v, q) => { if (isFinite(v)) o.push([F.cu + (2 * (q % n + 0.5) / n - 1) * F.a, F.cv + (1 - 2 * (Math.floor(q / n) + 0.5) / n) * F.a, v]); }); return o; });
  };
  const frame = (C, W) => {
    key.replaceChildren();
    const spots = A.show === 'spots' && W && W.spots.length, G = ccdGrid(C.of), p = C.of.arr.pitch, w = panelWide(cv) || 280, k = window.devicePixelRatio || 1;
    // (the spots: the part of the frame the lit lenslets are over, and one more all round)
    let x0 = 0, x1 = C.nx, y0 = 0, y1 = C.ny, D = C;
    if (spots) {
      const I = W.spots.map(q => q.i), J = W.spots.map(q => q.j), at = (v, d, n) => Math.max(0, Math.min(n, Math.round(v / d + n / 2)));
      x0 = at((Math.min(...I) - 1.5) * p, G.px, C.nx); x1 = at((Math.max(...I) + 1.5) * p, G.px, C.nx); y0 = at(-(Math.max(...J) + 1.5) * p, G.py, C.ny); y1 = at(-(Math.min(...J) - 1.5) * p, G.py, C.ny);
      const nx = x1 - x0, ny = y1 - y0, counts = new Float64Array(nx * ny);
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) counts[y * nx + x] = C.counts[(y + y0) * C.nx + x + x0];
      D = { nx, ny, counts, last: C.last };
    }
    const tall = Math.min(420, Math.max(8, Math.round(w * D.ny / D.nx))), wide = spots ? Math.round(tall * D.nx / D.ny) : w, cw = Math.max(1, spots ? Math.round(wide * k) : Math.min(D.nx, Math.round(w * k))), ch = Math.max(1, Math.round(cw * D.ny / D.nx)), c = cv.getContext('2d');
    cv.width = cw; cv.height = ch; Object.assign(cv.style, { width: spots ? wide + 'px' : '100%', height: tall + 'px', margin: '0 auto', imageRendering: 'pixelated' });
    c.putImageData(picture({ ...el, view: A.show === 'log' ? 'log' : 'counts' }, D, cw, ch), 0, 0);
    if (spots) {
      const s = cw / (D.nx * G.px), X = u => (u / G.px + C.nx / 2 - x0) * G.px * s, Y = v => (C.ny / 2 - v / G.py - y0) * G.py * s, one = cw / wide, r = Math.max(2 * one, 0.1 * p * s);
      c.lineWidth = one; c.strokeStyle = 'rgba(120,170,255,0.55)'; c.beginPath();
      for (const q of W.spots) c.rect(X((q.i - 0.5) * p), Y((q.j + 0.5) * p), p * s, p * s);
      c.stroke(); c.strokeStyle = '#ff8a3c'; c.beginPath();
      for (const q of W.spots) { c.moveTo(X(q.u) - r, Y(q.v)); c.lineTo(X(q.u) + r, Y(q.v)); c.moveTo(X(q.u), Y(q.v) - r); c.lineTo(X(q.u), Y(q.v) + r); }
      c.stroke();
    }
    if (spots) key.replaceChildren(h('span', null, h('b', { 'aria-hidden': 'true', style: 'color:#ff8a3c' }, '+ '), 'a spot\u2019s centroid'), h('span', null, h('b', { 'aria-hidden': 'true', style: 'color:#78aaff' }, '\u25a1 '), 'its lenslet\u2019s cell'));
    cv.setAttribute('aria-label', 'One exposure of the sensor' + (spots ? ', with the spots found' : ''));
    if (spots && W) plotCsv(cv, el.name + ' spots', ['lenslet_across_mm', 'lenslet_up_mm', 'spot_across_mm', 'spot_up_mm', 'slope_across_rad', 'slope_up_rad'], () => W.spots.map(q => [q.i * p, q.j * p, q.u, q.v, -q.du / W.d, -q.dv / W.d]));
    else plotCsv(cv, el.name + ' frame', Array.from({ length: C.nx }, (_, i) => 'column_' + i), () => Array.from({ length: C.ny }, (_, j) => Array.from(C.counts.subarray(j * C.nx, (j + 1) * C.nx))));
  };
  let sig = '', shown = null, drawn = '';
  bindSync(cv, () => {
    const { C, busy: b, old } = ccdReadLater(el);
    // (while a sweep plays each step waits in its turn: the greyed picture says it, without the rows below jumping)
    setProp(busy, 'hidden', !b || !!hooks.playing());
    for (const n of [cv, rows, terms, key]) n.classList.toggle('rt-stale', !!old);
    if (!C) return;
    const W = wfsRead(el, C), F = W && W.fit, r = [], doubt = C.mW > 0 ? faceDoubt(el) : '';
    // (under a millionth of a pixel at the pixels, less than one count moves a spot by, a slope is the sum's own rounding: 0)
    const least = W ? 1e-6 * ccdGrid(C.of).px / W.d : 0, slope = v => (Math.abs(v) < least ? 0 : v), height = v => (F && v < least * F.a ? 0 : v);
    if (hooks.playing() && !old) sweptAt.set(C, sweptNow());
    const at = hooks.playing() ? sweptAt.get(C) || [] : [];
    if (at.length) r.push(['Read at', at.join(', ')]);
    if (!(C.mW > 0)) r.push(['Light', 'None reaches its pixels']);
    else if (!F) r.push(['Lenslets lit', String(W.spots.length)], ['', 'Too few to say how the wavefront lies.']);
    else {
      r.push(['Lenslets lit', String(W.spots.length)], ['Tilt across', fig(slope(F.tiltU) * 1e3) + ' mrad']);
      if (!F.line) r.push(['Tilt up', fig(slope(F.tiltV) * 1e3) + ' mrad']);
      r.push(['Wavefront radius', !doubt && Math.abs(F.curv) * F.a * F.a / 2 < W.nm * 1e-6 / 20 ? 'flat, to a twentieth of a wave' : fig(1 / Math.abs(F.curv), 4) + ' mm, ' + (F.curv > 0 ? 'converging' : 'diverging')]);
      if (F.line) r.push(['', 'Its light is a fan of rays in the bench\u2019s plane, on one row of lenslets. For the whole wavefront, use Gaussian beams or the diffracted field.']);
      else {
        const s = height(F.rms) / (W.nm * 1e-6);
        r.push(['RMS', fig(height(F.rms) * 1e6) + ' nm (' + fig(s) + ' waves), ' + OFF_SAYS[A.off]], ['Peak to valley', fig(height(F.pv) * 1e6) + ' nm']);
        if (s < 0.1 && !doubt) r.push(['Strehl ratio', Math.exp(-((2 * Math.PI * s) ** 2)).toFixed(3) + ' (from the RMS)']);
        r.push(['Pupil', fig(2 * F.a) + ' mm across'], ['Left of the slopes', fig(slope(F.left) * 1e6) + ' \u00b5rad RMS']);
      }
      const near = W.spots.filter(q => Math.max(Math.abs(q.du), Math.abs(q.dv)) > 0.8 * wfsMost(A, W.nm) * W.d).length;
      if (near) r.push(['', near + (near === 1 ? ' spot is near the edge of its cell' : ' spots are near the edges of their cells') + '. A steeper wavefront would move spots into the next cell, and be read wrongly.']);
    }
    if (C.mW > 0) r.push(['Exposure', C.exposure < 1e-3 ? fig(C.exposure * 1e6) + ' ns' : C.exposure < 1 ? fig(C.exposure * 1e3) + ' \u00b5s' : fig(C.exposure) + ' ms']);
    if (C.mW > 0) r.push(['Read from', { rays: 'the rays', gauss: 'the Gaussian beams', field: 'the diffracted field' }[lightMode()]]);
    const lost = F && !F.line ? wfsLost(el) || doubt || faceFull(el) : ''; if (lost) r.push(['', lost]);
    if (C.full || C.top) r.push(['', 'Saturated: ' + (A.auto ? 'too bright for the shortest exposure, so dim the light.' : 'shorten the exposure or dim the light.')]);
    const s2 = JSON.stringify([r, F && F.coef]);
    if (s2 !== sig) {
      sig = s2; rows.replaceChildren(h('dl', null, ...r.flatMap(([a, b2]) => [h('dt', null, a), h('dd', null, b2)])));
      terms.replaceChildren(...(F && F.coef ? [h('h3', null, 'Zernike terms'), h('table', { class: 'rt-ltable rt-lzern' }, h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Term'), h('th', { scope: 'col', title: 'Each term\u2019s height at the pupil\u2019s edge (Fringe Zernike terms), not its RMS' }, 'nm at the edge'))), h('tbody', null, ...F.coef.map((v, i) => h('tr', null, h('td', null, ZERNIKE_NAMES[i + 1]), h('td', { class: 'mono' }, (v * 1e6).toFixed(1).replace(/^-(?=0\.0$)/, '').replace('-', '\u2212'))))))] : []));
    }
    if (F) plotCsv(terms, el.name + ' figures', ['reading', 'value', 'unit', 'note'], () => wfsFigures(el, W)); else { terms._csv = null; save.hidden = true; }
    const d = A.show + '|' + A.off + '|' + !!hooks.playing();
    if (C !== shown || d !== drawn) { shown = C; drawn = d; (A.show === 'map' ? map : frame)(C, W); }
  });
  panel.append(helpLine('How it reads the wavefront.', ['Each lenslet makes a spot on the pixels. Where the wavefront leans over a lenslet, its spot moves by that slope times the distance to the pixels. The wavefront shown is the sum of Zernike terms whose slopes fit the spots\u2019 best. A term\u2019s figure is its height at the edge of the pupil, not its RMS (Fringe order, unnormalised): spherical\u2019s RMS is its figure over \u221a5, defocus\u2019s over \u221a3.']));
}
