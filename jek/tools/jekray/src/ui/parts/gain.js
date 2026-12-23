import { hitSlab } from './hits.js';
import { panel, param, readRow, selectField } from '../panel.js';
import { GAIN_HOSTS } from '../../parts/gain.js';
import { h } from '../../../../shared/ui/dom.js';
import { readoutBox } from '../panels.js';

/* Gain medium on the page: drawn on the bench, picked by the pointer, edited in its panel. What it is: parts/gain.js */

function gainPanel(el) {
  panel.append(h('h3', null, 'Gain medium'));
  panel.append(h('div', { class: 'rt-rows' },
    // a crystal chosen fills in its line and saturation; a figure changed by hand after is kept (the crystal still names the body)
    selectField('Crystal', Object.entries(GAIN_HOSTS).map(([k, v]) => [k, v.name]), () => el.host, v => { el.host = v; const H = GAIN_HOSTS[v]; if (H.centre) { el.centre = H.centre; el.fwhm = H.fwhm; el.isat = H.isat; } }, { wide: true, title: 'A laser crystal sets the line centre, the line width and the saturation intensity to its own, and gives the part its colour in the 3D view.' }),
    param('Gain a pass (×)', el, 'g0'), param('Line centre (nm)', el, 'centre'),
    param('FWHM (nm)', el, 'fwhm'), param('Saturation intensity (kW/cm\u00b2)', el, 'isat', { wide: true }),
    param('Diameter (mm)', el, 'length'),
    // (its line's width as a frequency: c \u0394\u03bb / \u03bb\u00b2)
    readRow({ name: 'Linewidth', unit: 'GHz', read: () => (el.centre > 0 ? String(+(299792458 * el.fwhm / (el.centre * el.centre)).toPrecision(4)) : null), title: 'Its gain line\u2019s full width at half maximum as a frequency: c \u0394\u03bb / \u03bb\u00b2.' })));
  panel.append(readoutBox('gain'));
  panel.append(h('p', { style: 'margin-top:0.6rem' }, 'Multiplies the power of light crossing it, most at its line centre and less away from it: the gain a pass is the small-signal gain, which the pump sets. In a cavity, the cavity card (on each of its elements) shows whether the round trip gains more than it loses. Above threshold it lases, and the gain saturates until the round trip is exactly one: the card gives the circulating power, the power leaving through each partly transmitting mirror and the best output coupler, and the output leaves those mirrors as a beam on the bench. Saturation is that of a homogeneous line, every beam through the gain saturating it together (Rigrod\u2019s analysis, exact at any gain and coupling), with the power set by the saturation intensity over the cavity mode\u2019s area at the gain (Nd:YAG 2.9 kW/cm\u00b2, Ti:sapphire 200, Yb:YAG 10); 0 turns it off. The laser runs on one mode at the seed\u2019s wavelength: put the seed on the gain line.'));
}

function drawGain() {}                                   // (a 4 mm disc of gain glass: its body, drawn from above, is all of it)

export const GAIN_UI = {
  draw: drawGain, hit: hitSlab(() => 2), panel: gainPanel, rank: 1,
};
