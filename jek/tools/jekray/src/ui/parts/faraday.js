import { drawAxisArrow } from '../render.js';
import { frame } from '../../core/mask.js';
import { V } from '../../state/project.js';
import { hitSlab } from './hits.js';
import { panel, param } from '../panel.js';
import { h } from '../../../../shared/ui/dom.js';

/* Faraday rotator on the page: drawn on the bench, picked by the pointer, edited in its panel. What it is: parts/faraday.js */

export function faradayPanel(el) {
  const iso = el.type === 'isolator';
  panel.append(h('h3', null, iso ? 'Isolator' : 'Faraday rotator'));
  const rows = h('div', { class: 'rt-rows' });
  if (iso) rows.append(param('Input polariser from p (°)', el, 'axis', { wide: true }), param('Extinction (dB)', el, 'extinction'));
  else rows.append(param('Rotation (°)', el, 'rotation'));
  rows.append(param('Diameter (mm)', el, 'length'));
  panel.append(rows);
  panel.append(h('p', { style: 'margin-top:0.6rem' }, iso
    ? 'A polariser, a 45° Faraday rotator and a second polariser at 45° to the first. Light going the way of the arrow passes; light coming back is turned a further 45° and stopped, as far as the extinction ratio allows.'
    : 'Turns the polarisation by its rotation, the same way in the lab whichever way the light goes, so a double pass turns it twice as far rather than undoing it. That is what an isolator and a Faraday mirror are built on. The arrow is the direction of its magnetic field.'));
}

/* the rotator's body, half its length (mm): max(8 mm, 1.4 x its aperture) long, as its 3D model has it */
export const faradayHalf = el => Math.max(4, el.length * 0.35);
/* a Faraday rotator or an isolator: a plate with the arrow of its rotation */
export function drawFaraday(el) {
  // (its magnet housing is its body, drawn from above; here the way its field points, barred for an isolator)
  drawAxisArrow(frame(el), el.length / 2, 1 / V().scale, '#ff9f6b', el.type === 'isolator');
}

export const FARADAY_UI = {
  draw: drawFaraday, hit: hitSlab(faradayHalf), panel: faradayPanel, rank: 1,
};
