import { clamp } from '../../../shared/core/limits.js';
import { num } from '../core/maths.js';
import { nextName } from '../state/project.js';

/* The laser crystals it can be set as: each fills in its line and saturation, and gives the crystal its colour in the 3D
   view. Line centre and width (nm), saturation intensity (kW/cm², h nu / (sigma tau) from the emission cross-section and
   upper-state lifetime). Nd:YAG: 1064 nm, 0.6 nm, 2.9. Ti:sapphire: gain peak near 800 nm, 180 nm wide, sigma 41e-20 cm²
   and tau 3.2 us (190, rounded to 200). Yb:YAG: 1030 nm, 9 nm, sigma 2.1e-20 cm² and tau 0.95 ms (9.7).
   Colours: neodymium's pale lilac, titanium's pink-red, ytterbium's none (it absorbs only in the infrared). */
export const GAIN_HOSTS = {
  custom: { name: 'Set by hand' },
  ndyag: { name: 'Nd:YAG', centre: 1064, fwhm: 0.6, isat: 2.9, colour: '#d7b6e4', opacity: 0.4 },
  tisa: { name: 'Ti:sapphire', centre: 800, fwhm: 180, isat: 200, colour: '#e04f72', opacity: 0.5 },
  ybyag: { name: 'Yb:YAG', centre: 1030, fwhm: 9, isat: 9.7, colour: '#eef3f3', opacity: 0.18 },
};
/* Gain medium: A thin gain medium with a Lorentzian gain line that saturates: in a cavity above threshold the laser settles at its output power and the output leaves each partly transmitting mirror as a beam. */
export const GAIN = {
  type: 'gain', label: 'Gain medium',
  picker: [{ key: 'gain', short: 'Gain medium' }],
  keys: ['gain'],
  make: (x, y) => ({ type: 'gain', name: nextName('Gain medium'), x, y, angle: 0, length: 12.7 }),
  norm(e, base) {
    return Object.assign(base, {
      length: Math.max(0.1, num(e.length, 6)),
      g0: clamp(num(e.g0, 1.2), 0, 1000),
      isat: Math.max(0, num(e.isat, 2.9)),                // saturation intensity, kW/cm^2 (Nd:YAG 2.9); 0: it does not saturate
      centre: clamp(num(e.centre, 1064), 100, 20000), fwhm: Math.max(0.01, num(e.fwhm, 30)),
      host: GAIN_HOSTS[e.host] ? e.host : 'custom',        // the crystal its figures were taken from
    });
  },
  guide: {
    what: 'A thin gain medium with a Lorentzian gain line that saturates: in a cavity above threshold the laser settles at its output power and the output leaves each partly transmitting mirror as a beam.',
    angle: 'its normal: 0 for a beam travelling ±x.',
    fields: { length: 'mm: its aperture across the beam (it is a thin sheet).', g0: 'small-signal single-pass power gain at the line centre (×); the pump sets it.', centre: 'nm line centre.', fwhm: 'nm line width.', host: 'the laser crystal it is: "custom" (the figures as set), "ndyag", "tisa" (Ti:sapphire) or "ybyag". Choosing one in the panel sets centre, fwhm and isat to that crystal\u2019s; in a file, give them too.',
    isat: 'kW/cm² saturation intensity (Nd:YAG 2.9, Ti:sapphire 200, Yb:YAG 10); 0: no saturation. Above threshold the cavity settles at the power where the saturated gain balances the loss, and the output leaves each partly transmitting mirror as a beam.' },
  },
};
