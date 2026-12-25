import { clamp } from '../../../shared/core/limits.js';
import { num } from '../core/maths.js';
import { aomCaseNorm } from '../core/aom-case.js';
import { nextName } from '../state/project.js';

/* Acousto-optic modulator: A free-space acousto-optic modulator: shifts the diffracted order by the drive frequency. */
export const AOM = {
  type: 'aom', label: 'Acousto-optic modulator',
  picker: [{ key: 'aom', short: 'AOM', long: 'Acousto-optic modulator' }],
  keys: ['aom'],
  make: (x, y) => ({ type: 'aom', name: nextName('AOM'), x, y, angle: 0 }),
  norm(e, base) {
    return Object.assign(base, { length: Math.max(0.1, num(e.length, 4)), rf: Math.max(0, num(e.rf, 80)), v: Math.max(1, num(e.v, 4200)),
      eff: clamp(num(e.eff, 80), 0, 100), order: num(e.order, 1) < 0 ? -1 : 1 }, aomCaseNorm(e));
  },
  zHalf: el => (el.length || 10) / 2 * 0.6,
  zSquare: true,
  guide: {
    what: 'A free-space acousto-optic modulator: shifts the diffracted order by the drive frequency.',
    angle: 'its normal: 0 for a beam travelling ±x. Order +1 turns the beam anticlockwise by asin(λ·rf/v); order −1 clockwise.',
    fields: { body: '"case": in its housing, a metal block with a window for the light and an SMA socket for its RF, which stops light that misses the window; left out, a bare crystal.', bodyL: 'mm: the housing\u2019s length along the beam (22 when left out).', bodyW: 'mm: its width across the beam, along the sound (50).', bodyH: 'mm: its height (20).', bodyColour: 'the housing\u2019s colour, "#rrggbb".', bodyText: 'lettering on its lid.',
      rfBw: 'Hz: how quickly the diffracted light follows its rf input, set by the sound crossing the beam (one pole; 0 or left out: at once).', length: 'mm aperture.', rf: 'MHz drive: the order is shifted by this.', v: 'm/s sound speed (4200 for TeO₂ longitudinal is typical of fibre AOMs; 650 slow shear).',
    eff: '% into the order.', order: '+1 or −1.' },
  },
};
