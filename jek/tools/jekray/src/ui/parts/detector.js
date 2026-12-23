import { DETECTOR_MATERIALS } from '../../core/rf.js';
import { detR } from '../../state/elements.js';
import { DET_HOUSING, detHoused } from '../../core/det-housing.js';
import { V } from '../../state/project.js';
import { frame, toWorld } from '../../core/mask.js';
import { lastTrace } from '../../engines/trace.js';
import { ctx, drawHorn, pathLocal, sx, sy } from '../render.js';
import { modReadouts } from '../../engines/mods.js';
import { signalSection } from '../instruments.js';
import { panel, param, renderPanel, selectField, vs } from '../panel.js';
import { h } from '../../../../shared/ui/dom.js';
import { anyPulse, pulseSection, readoutBox } from '../panels.js';
import { modReadoutSection } from '../../io/mods.js';

/* Photodetector on the page: drawn on the bench, picked by the pointer, edited in its panel. What it is: parts/detector.js */

function drawDetector(el, sel) {
  if (el.mmw && !el.mmw.part) return drawHorn(el, sel);
  // (its housing is its body, drawn from above; here its active area, a strip inside the front face)
  const f = frame(el), L = el.length / 2, d = Math.min(detR(el) * 0.35, Math.max(1, 3 / V().scale));
  pathLocal(f, [[-d, -L], [0, -L], [0, L], [-d, L]], true);
  ctx.fillStyle = '#7ee0a1'; ctx.fill();
  // (a QPD's gap between its halves across the bench plane, a dark line at its middle)
  if (el.qpd) { const gw = Math.max(el.gap / 2, 0.6 / V().scale); pathLocal(f, [[-d, -gw], [0, -gw], [0, gw], [-d, gw]], true); ctx.fillStyle = '#20343a'; ctx.fill(); }
  const hits = lastTrace.screens[el.id] || [];
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const t of hits) { if (t.chief) continue; const [x1, y1] = toWorld(f, 0, t.y); ctx.fillRect(sx(x1) - 1.5, sy(y1) - 1.5, 3, 3); }
}

function detectorPanel(el) {
  // in tabs, as a mirror's or a screen's: the detector and its amplifier; what its signal does (demodulation, a spectrum
  // and a scope); and a pulse, when one reaches the bench
  const what = el.qpd ? 'QPD' : el.diode ? 'Photodiode' : 'Photodetector';
  // (a QPD's outputs are read on the instruments they are wired to: it has no Signal tab of its own)
  const tabsOf = [['det', what], ...(el.qpd ? [] : [['signal', 'Signal']]), ...(anyPulse() ? [['pulse', 'Pulse']] : [])];
  if (!tabsOf.some(([k]) => k === vs(el).detTab)) vs(el).detTab = 'det';
  panel.append(h('div', { class: 'rt-tabs' }, ...tabsOf.map(([k, l]) => h('button', { class: 'rt-tab' + (vs(el).detTab === k ? ' on' : ''), type: 'button', onclick: () => { vs(el).detTab = k; renderPanel(); } }, l))));
  if (vs(el).detTab === 'signal') { signalSection(el); return; }
  if (vs(el).detTab === 'pulse') { pulseSection(el); return; }
  panel.append(h('h3', null, el.qpd ? 'Quadrant photodiode' : what));
  const rows = h('div', { class: 'rt-rows' },
    selectField('Material', Object.entries(DETECTOR_MATERIALS).map(([k, v]) => [k, v.name]), () => el.material, v => { el.material = v; }));
  if (el.material === 'custom') rows.append(param('Responsivity (A/W)', el, 'resp', { wide: true }));
  rows.append(param('Diameter (mm)', el, 'length'));
  if (el.qpd) rows.append(param('Gap (mm)', el, 'gap'));                            // between its quarters
  panel.append(rows);
  if (el.diode) panel.append(h('div', { class: 'rt-rows' }, param('Bandwidth (Hz)', el, 'bandwidth'), param('Dark (nA)', el, 'dark')));   // a bare diode: no amplifier
  else {
    panel.append(h('h3', null, el.qpd ? 'Amplifiers (each quarter\u2019s)' : 'Amplifier'));
    panel.append(h('div', { class: 'rt-rows' },
      param('Gain (V/A)', el, 'gain'), param('Bandwidth (Hz)', el, 'bandwidth'),
      param('Dark (nA)', el, 'dark'), param('Noise (pA/√Hz)', el, 'ampNoise'),
      param('Output limit (V)', el, 'vmax', { wide: true })));
  }
  panel.append(readoutBox('detector'));
  if (modReadouts('detector').length) modReadoutSection(el);                     // the mods' readouts
  if (el.qpd) panel.append(h('p', { style: 'margin-top:0.6rem' }, 'Four photodiodes, the quarters of the disc, the gap between them insensitive. Each quarter has its own amplifier; their outputs are added and taken from each other into its three outputs: X, the right half less the left (as you look at its face from the light), Y, the top less the bottom, and the sum. A cell of a beam’s field across the gap counts for each side by how much of it lies there. Each output’s noise is all four quarters’.'));
  panel.append(h('p', { style: 'margin-top:0.6rem' }, 'Integrates the light over the active area: Gaussian beams as fields, so beams of one launch interfere on it and a beam larger than the diode is clipped; ray fans ray by ray. Set each source’s power in its own panel. Noise is shot noise on the photocurrent and dark current, the gain resistor’s Johnson noise and the amplifier’s input current noise, over the noise bandwidth: the bandwidth is a single pole, so white noise counts over π/2 times it.'));
}

// its semicircle; an amplified one's housing
const hitDetector = (el, lx, ly, tol) => detHoused(el) ? lx <= DET_HOUSING.front + tol && lx >= DET_HOUSING.front - DET_HOUSING.d - tol && Math.abs(ly) <= DET_HOUSING.w / 2 + tol
  : lx <= tol && Math.hypot(lx, ly) <= detR(el) + tol;

export const DETECTOR_UI = {
  draw: drawDetector, hit: hitDetector, panel: detectorPanel, rank: 1,
};
