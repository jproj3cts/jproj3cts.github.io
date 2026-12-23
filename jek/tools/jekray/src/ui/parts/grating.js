import { V } from '../../state/project.js';
import { frame } from '../../core/mask.js';
import { ctx, pathLocal, selInk } from '../render.js';
import { hitPlate } from './hits.js';
import { panel, param, readRow, selectField } from '../panel.js';
import { h } from '../../../../shared/ui/dom.js';
import { readoutBox } from '../panels.js';

/* Grating on the page: drawn on the bench, picked by the pointer, edited in its panel. What it is: parts/grating.js */

function drawGrating(el, sel) {
  const f = frame(el), L = el.length / 2, k = 1 / V().scale, refl = el.mode === 'reflect';
  // substrate behind a reflection grating, thin plate for a transmission one
  const back = refl ? -6 : -Math.max(1.5, 1.2 * k);   // its blank, as in 3D: 6 mm behind a reflective one, 1.5 mm a transmissive
  pathLocal(f, [[back, -L], [0, -L], [0, L], [back, L]], true);
  ctx.fillStyle = refl ? 'rgba(216,222,227,0.14)' : 'rgba(115,185,202,0.14)'; ctx.fill();
  ctx.strokeStyle = sel ? selInk() : '#d8dee3'; ctx.lineWidth = sel ? 2.2 : 1.4; ctx.stroke();
  // grooves on the working face
  const n = Math.max(4, Math.min(60, Math.round(2 * L * V().scale / 5))), pts = [];
  for (let i = 0; i <= n; i++) { const y = -L + 2 * L * i / n; pts.push([0, y]); if (i < n) pts.push([2.5 * k, y + 2 * L / n * 0.8]); }
  pathLocal(f, pts);
  ctx.strokeStyle = sel ? selInk() : '#c9a6ff'; ctx.lineWidth = 1.2; ctx.stroke();
}

function gratingPanel(el) {
  panel.append(h('h3', null, 'Grating'));
  panel.append(h('div', { class: 'rt-rows' },
    selectField('Type', [['reflect', 'Reflection'], ['transmit', 'Transmission']], () => el.mode, v => { el.mode = v; }, { wide: true }),
    param('Lines per mm', el, 'lpmm'), param('Blaze (nm)', el, 'blaze'),
    param('Efficiency (%)', el, 'eff'), param('Width (mm)', el, 'length'),
    // what follows from its lines and its blaze alone: the grooves' spacing, and the angle the sawtooth is cut at
    // (blazed in order 1 in Littrow: sin \u03b8 = \u03bb / 2d)
    readRow({ name: 'Groove spacing', unit: '\u00b5m', read: () => (el.lpmm > 0 ? String(+(1000 / el.lpmm).toPrecision(5)) : null), title: 'The distance from one groove to the next: 1 mm over its lines per mm.' }),
    readRow({ name: 'Blaze angle', unit: '\u00b0', read: () => { const q = el.lpmm > 0 ? el.blaze * 1e-6 * el.lpmm / 2 : NaN; return q > 0 && q <= 1 ? String(+(Math.asin(q) * 180 / Math.PI).toPrecision(4)) : null; },
      title: 'The angle its grooves\u2019 faces are cut at, for its blaze wavelength in order 1 in Littrow: sin \u03b8 = \u03bb / 2d.' })));
  panel.append(readoutBox('grating'));
  panel.append(h('p', { style: 'margin-top:0.6rem' }, 'Each ray leaves in every order that can propagate, along the grating equation sinθₘ = sinθᵢ + mλ/d, each carrying its share of the power; the diffracted field follows each order the same way. The grooves are a sawtooth blazed for the blaze wavelength in order +1, so that is where the power goes there, falling off either side. Peak efficiency covers what the real surface absorbs and scatters.'));
}

const hitGrating = (el, lx, ly, tol) => hitPlate(el, lx, ly, tol, el.mode === 'reflect' ? 6 : 1.5);

export const GRATING_UI = {
  draw: drawGrating, hit: hitGrating, panel: gratingPanel, rank: 2,
};
