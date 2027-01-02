import { nextName } from '../state/project.js';
import { STOP_SHAPES, stopName, stopReach } from '../core/mask.js';
import { num } from '../core/maths.js';
import { clamp } from '../../../shared/core/limits.js';

/* Stop: An aperture: iris, pinhole, slit, double slit, multiple slits, knife edge or opaque disc. One part underneath,
   each kind an entry of its own in the parts bar (STOP_KINDS: what a new one is); a panel does not turn one into another. */
const STOP_KINDS = {
  stop: { aperture: 5 },
  pinhole: { pinhole: true, aperture: 0.05 },
  slit: { shape: 'slit', aperture: 0.1 },
  doubleslit: { shape: 'double', aperture: 0.05, sep: 0.25 },
  multislit: { shape: 'comb', aperture: 0.1, pitch: 0.2, count: 5 },
  knife: { shape: 'knife' },
  disc: { shape: 'disc', aperture: 3 },
};
export const STOP = {
  type: 'stop', label: 'Stop',
  picker: [{ key: 'stop', short: 'Iris' }, { key: 'pinhole', short: 'Pinhole' }, { key: 'slit', short: 'Slit' }, { key: 'doubleslit', short: 'Double slit' },
    { key: 'multislit', short: 'Multiple slits' }, { key: 'knife', short: 'Knife edge' }, { key: 'disc', short: 'Opaque disc' }],
  keys: Object.keys(STOP_KINDS),
  make: (x, y, kind) => { const K = STOP_KINDS[kind] || STOP_KINDS.stop; return { type: 'stop', name: nextName(stopName(K)), x, y, angle: 0, outer: 25.4, ...K }; },
  norm(e, base) {
    return Object.assign(base, {
      aperture: Math.max(0, num(e.aperture, 5)),
      outer: Math.max(0.2, num(e.outer, 25.4)),
      shape: STOP_SHAPES.some(s => s[0] === e.shape) ? e.shape : 'round',
      sep: Math.max(0, num(e.sep, 0.5)),             // a double slit's centre-to-centre separation
      pitch: Math.max(1e-6, num(e.pitch, 0.2)),      // a comb's slit-to-slit pitch
      count: Math.round(clamp(num(e.count, 5), 2, 400)),   // and its number of slits
      offset: num(e.offset, 0),                      // along the stop, from its centre
      height: Math.max(0, num(e.height, 0)),         // a slit's height out of the plane; 0 is unlimited
      side: e.side === -1 ? -1 : 1,                  // which side of its edge a knife covers
      ...(e.pinhole === true && (e.shape === undefined || e.shape === 'round') ? { pinhole: true } : {}),      // a round hole in a foil: called, and drawn in 3D as, a pinhole
    });
  },
  zHalf: el => stopReach(el),
  zSquare: true,
  guide: {
    what: 'An aperture: iris, pinhole, slit, double slit, multiple slits, knife edge or opaque disc.',
    angle: 'its normal: 0 for a beam travelling ±x (the blades then lie along y).',
    fields: { shape: 'one of the stop shapes below.', aperture: 'mm: the opening (an iris’s diameter, a slit’s width).', outer: 'mm: the plate’s diameter (an opaque disc has none: its aperture is its diameter).',
    pinhole: 'true, with shape "round": a pinhole, a hole in a foil (aperture 0.05 for 50 µm); light meets it as it does an iris.',
    sep: 'mm: a double slit’s centre-to-centre separation.', pitch: 'mm: the pitch of multiple slits.', count: 'the number of multiple slits, 2 to 400.',
    offset: 'mm: the opening’s centre along the stop.', height: 'mm: a slit’s height out of the plane (0 unlimited).', side: '1 or −1: which side a knife edge covers.' },
  },
};
