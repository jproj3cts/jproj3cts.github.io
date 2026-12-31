import { diodesOf, isPair } from '../../core/det-pair.js';
import { DETECTOR_MATERIALS } from '../../core/rf.js';
import { PDVA, isPdva, pdvaSettle } from '../../core/pd-model.js';
import { detR } from '../../state/elements.js';
import { detBox, detHoused } from '../../core/det-housing.js';
import { V } from '../../state/project.js';
import { frame, toWorld } from '../../core/mask.js';
import { lastTrace } from '../../engines/trace.js';
import { ctx, drawHorn, housingInk, pathLocal, sx, sy } from '../render.js';
import { modReadouts } from '../../engines/mods.js';
import { signalSection } from '../instruments.js';
import { panel, param, readRow, renderPanel, selectField, vs } from '../panel.js';
import { h } from '../../../../shared/ui/dom.js';
import { anyPulse, pulseSection, readoutBox } from '../panels.js';
import { modReadoutSection } from '../../io/mods.js';

/* Photodetector on the page: drawn on the bench, picked by the pointer, edited in its panel. What it is: parts/detector.js */

/* + or \u2212 beside a balanced one's diode, on the housing behind its window: upright on the page however the part is turned */
function pairSign(el, d, plus) {
  const [x, y] = toWorld(frame(d), -5.5, 0), X = sx(x), Y = sy(y), a = Math.min(7, 2.2 * V().scale), w = Math.max(1.4, 0.32 * a);
  if (a < 2) return;                                                  // (too small on the page to tell)
  ctx.fillStyle = housingInk(el); ctx.fillRect(X - a, Y - w / 2, 2 * a, w);
  if (plus) { ctx.fillRect(X - w / 2, Y - a, w, a - w / 2); ctx.fillRect(X - w / 2, Y + w / 2, w, a - w / 2); }
}

function drawDetector(el, sel) {
  if (el.mmw && !el.mmw.part) return drawHorn(el, sel);
  // (a balanced one's two diodes, each where it stands)
  if (isPair(el)) { diodesOf(el).forEach((d, k) => { drawDetector(d, sel); pairSign(el, d, !k); }); return; }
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

const howRead = () => h('p', { style: 'margin-top:0.6rem' }, 'Integrates the light over the active area: Gaussian beams as fields, so beams of one launch interfere on it and a beam larger than the diode is clipped; ray fans ray by ray. Set each source’s power in its own panel. Noise is shot noise on the photocurrent and dark current, the gain resistor’s Johnson noise and the amplifier’s input current noise, over the noise bandwidth: the bandwidth is a single pole, so white noise counts over π/2 times it.');

/* its Readout, in tabs: its figures; what its signal does (demodulation, a spectrum and a scope); and a pulse, when one reaches
   the bench. (A QPD's outputs are read on the instruments they are wired to: it has no Signal tab of its own) */
function detectorReads(el) {
  const V = vs(el), tabs = [['figs', 'Figures'], ...(el.qpd ? [] : [['signal', 'Signal']]), ...(anyPulse() ? [['pulse', 'Pulse']] : [])];
  if (!tabs.some(([k]) => k === V.screenTab)) V.screenTab = 'figs';
  if (tabs.length > 1) panel.append(h('div', { class: 'rt-tabs' }, ...tabs.map(([k, l]) => h('button', { class: 'rt-tab' + (V.screenTab === k ? ' on' : ''), type: 'button', 'data-keep': '', onclick: () => { V.screenTab = k; renderPanel(); } }, l))));
  if (V.screenTab === 'signal') { signalSection(el); return; }
  if (V.screenTab === 'pulse') { pulseSection(el); return; }
  panel.append(readoutBox('detector'));
  if (modReadouts('detector').length) modReadoutSection(el);                     // the mods' readouts
}

function detectorPanel(el) {
  const pair = isPair(el), what = el.qpd ? 'QPD' : pair ? 'Balanced photodetector' : el.diode ? 'Photodiode' : 'Photodetector';
  if (vs(el).screenTab !== 'params') { detectorReads(el); return; }
  panel.append(h('h3', null, el.qpd ? 'Quadrant photodiode' : what));
  const pdva = isPdva(el), sig = v => String(+v.toPrecision(3));
  if (pdva || !el.qpd && !el.diode && !pair) panel.append(h('div', { class: 'rt-rows' }, selectField('Model', [['pdva-si', 'PDVA-Si'], ['', 'General']], () => el.model || '', v => {
    // (a general one starts from the PDVA-Si's figures, each then its own setting)
    if (v) { el.model = v; pdvaSettle(el); } else { delete el.model; delete el.up; delete el.load; }
  })));
  if (pdva) {
    panel.append(h('div', { class: 'rt-rows' },
      selectField('Mounted', [['', 'Connectors up'], ['knob', 'Knob up']], () => el.up || '', v => { if (v) el.up = v; else delete el.up; pdvaSettle(el); }),
      readRow({ name: 'Active area', read: () => el.length + ' × ' + el.areaH, unit: 'mm', title: 'Across the bench × up from it: a Hamamatsu S1223’s chip' }),
      h('div', { class: 'rt-pt-row rt-pt-cell' }, h('span', { class: 'rt-pt-name' }, 'Product page'), h('a', { href: PDVA.page, target: '_blank', rel: 'noopener' }, 'JEK PDVA-Si'))),
      h('h3', null, 'Amplifier'),
      h('div', { class: 'rt-rows' },
        selectField('Gain knob', PDVA.gains.map(({ db, g }, k) => [String(g), k + ': ' + db + ' dB']), () => String(el.gain), v => { el.gain = +v; }),
        readRow({ name: 'Gain', read: () => el.gain >= 1e6 ? sig(el.gain / 1e6) + ' MV/A' : sig(el.gain / 1e3) + ' kV/A' }),
        selectField('Output into', [['', 'High impedance'], ['50', '50 Ω']], () => el.load ? '50' : '', v => { if (v) el.load = 50; else delete el.load; }),
        readRow({ name: 'Output limit', read: () => el.load ? '1.65' : '3.3', unit: 'V', title: 'Into 50 Ω the output, and its limit, are half' }),
        ...[param('Bandwidth (Hz)', el, 'bandwidth'), param('Dark (nA)', el, 'dark'), param('Noise (pA/√Hz)', el, 'ampNoise')].map(f => { f.title = 'Yours to set: not a figure of the PDVA-Si’s'; return f; })),
      h('p', { style: 'margin-top:0.6rem' }, 'A JEK Systems PDVA-Si: its chip, gains, output limit and housing are its own. Bandwidth, dark current and noise are yours to set, not its figures.'));
    panel.append(howRead());
    return;
  }
  const rows = h('div', { class: 'rt-rows' },
    selectField('Material', Object.entries(DETECTOR_MATERIALS).map(([k, v]) => [k, v.name]), () => el.material, v => { el.material = v; }));
  if (el.material === 'custom') rows.append(param('Responsivity (A/W)', el, 'resp', { wide: true }));
  if (!el.qpd && !pair) rows.append(selectField('Active area', [['', 'Round'], ['rect', 'Rectangle']], () => el.areaH > 0 ? 'rect' : '', v => { if (v) el.areaH = el.length; else delete el.areaH; }));
  if (el.areaH > 0) rows.append(param('Width (mm)', el, 'length'), param('Height (mm)', el, 'areaH')); else rows.append(param(pair ? 'Diameter, each (mm)' : 'Diameter (mm)', el, 'length'));
  if (pair) { rows.append(param('Spacing (mm)', el, 'sep')); const f = param('Common-mode rejection (dB)', el, 'cmrr'); f.title = 'What is left of light that is the same on both diodes, below either one\u2019s photocurrent'; rows.append(f); }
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
  if (el.qpd) panel.append(h('p', { style: 'margin-top:0.6rem' }, 'Four photodiodes, the quarters of the disc, the gap between them insensitive. Each quarter has its own amplifier; their outputs are added and taken from each other into its three outputs: X, the right half less the left (as you look at its face from the light), Y, the top less the bottom, and the sum. A cell of a beam’s field across the gap counts for each side by how much of it lies there. Each output’s noise is all four quarters’.'));
  if (pair) panel.append(h('p', { style: 'margin-top:0.6rem' }, 'Two photodiodes: the output is the photocurrent of the + one less that of the \u2212 one, amplified. + is on the left of the way it faces. Mon + and mon \u2212 give each on its own, at the same gain.'));
  panel.append(howRead());
}

// its semicircle; an amplified one's housing
const hitDetector = (el, lx, ly, tol) => {
  if (detHoused(el)) { const B = detBox(el); return lx <= B.x1 + tol && lx >= B.x0 - tol && ly >= B.y0 - tol && ly <= B.y1 + tol; }
  return lx <= tol && Math.hypot(lx, ly) <= detR(el) + tol;
};

export const DETECTOR_UI = {
  draw: drawDetector, hit: hitDetector, panel: detectorPanel, rank: 1,
};
