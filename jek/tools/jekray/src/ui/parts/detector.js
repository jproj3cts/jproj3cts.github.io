import { changed } from '../actions.js';
import { checkpoint } from '../tabs.js';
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
import { h } from '../dom.js';
import { anyPulse, pulseSection, readoutBox } from '../panels.js';
import { modReadoutSection } from '../../io/mods.js';

/* Photodetector on the page: drawn on the bench, picked by the pointer, edited in its panel. What it is: parts/detector.js */

function drawDetector(el, sel) {
  if (el.mmw && !el.mmw.part) return drawHorn(el, sel);
  // (its housing is its body, drawn from above; here its active area, a strip inside the front face)
  const f = frame(el), L = el.length / 2, d = Math.min(detR(el) * 0.35, Math.max(1, 3 / V().scale));
  pathLocal(f, [[-d, -L], [0, -L], [0, L], [-d, L]], true);
  ctx.fillStyle = '#7ee0a1'; ctx.fill();
  const hits = lastTrace.screens[el.id] || [];
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const t of hits) { if (t.chief) continue; const [x1, y1] = toWorld(f, 0, t.y); ctx.fillRect(sx(x1) - 1.5, sy(y1) - 1.5, 3, 3); }
}

function detectorPanel(el) {
  // in tabs, as a mirror's or a screen's: the detector and its amplifier; what its signal does (demodulation, a spectrum
  // and a scope); and a pulse, when one reaches the bench
  const tabsOf = [['det', el.diode ? 'Photodiode' : 'Photodetector'], ['signal', 'Signal'], ...(anyPulse() ? [['pulse', 'Pulse']] : [])];
  if (!tabsOf.some(([k]) => k === vs(el).detTab)) vs(el).detTab = 'det';
  panel.append(h('div', { class: 'rt-tabs' }, ...tabsOf.map(([k, l]) => h('button', { class: 'rt-tab' + (vs(el).detTab === k ? ' on' : ''), type: 'button', onclick: () => { vs(el).detTab = k; renderPanel(); } }, l))));
  if (vs(el).detTab === 'signal') { signalSection(el); return; }
  if (vs(el).detTab === 'pulse') { pulseSection(el); return; }
  panel.append(h('h3', null, el.diode ? 'Photodiode' : 'Photodetector'));
  const rows = h('div', { class: 'rt-rows' },
    selectField('Material', Object.entries(DETECTOR_MATERIALS).map(([k, v]) => [k, v.name]), () => el.material, v => { el.material = v; }));
  if (el.material === 'custom') rows.append(param('Responsivity (A/W)', el, 'resp', { wide: true }));
  rows.append(param('Diameter (mm)', el, 'length'));
  {
    // a split diode: the readout adds the difference of its halves
    const q = h('input', { type: 'checkbox' }); q.checked = el.quad === true;
    q.onchange = () => { checkpoint(); if (q.checked) el.quad = true; else delete el.quad; changed(false); };
    rows.append(h('label', { class: 'rt-check wide' }, q, 'Split in four (reads right less left, top less bottom)'));
  }
  panel.append(rows);
  if (el.diode) panel.append(h('div', { class: 'rt-rows' }, param('Bandwidth (Hz)', el, 'bandwidth'), param('Dark (nA)', el, 'dark')));   // a bare diode: no amplifier
  else {
    panel.append(h('h3', null, 'Amplifier'));
    panel.append(h('div', { class: 'rt-rows' },
      param('Gain (V/A)', el, 'gain'), param('Bandwidth (Hz)', el, 'bandwidth'),
      param('Dark (nA)', el, 'dark'), param('Noise (pA/√Hz)', el, 'ampNoise'),
      param('Output limit (V)', el, 'vmax', { wide: true })));
  }
  panel.append(readoutBox('detector'));
  if (modReadouts('detector').length) modReadoutSection(el);                     // the mods' readouts
  panel.append(h('p', { style: 'margin-top:0.6rem' }, 'Integrates the light over the active area: Gaussian beams as fields, so beams of one launch interfere on it and a beam larger than the diode is clipped; ray fans ray by ray. Set each source’s power in its own panel. Noise is shot noise on the photocurrent and dark current, the gain resistor’s Johnson noise and the amplifier’s input current noise, over the noise bandwidth: the bandwidth is a single pole, so white noise counts over π/2 times it.'));
}

// its semicircle; an amplified one's housing
const hitDetector = (el, lx, ly, tol) => detHoused(el) ? lx <= DET_HOUSING.front + tol && lx >= DET_HOUSING.front - DET_HOUSING.d - tol && Math.abs(ly) <= DET_HOUSING.w / 2 + tol
  : lx <= tol && Math.hypot(lx, ly) <= detR(el) + tol;

export const DETECTOR_UI = {
  draw: drawDetector, hit: hitDetector, panel: detectorPanel, rank: 1,
};
