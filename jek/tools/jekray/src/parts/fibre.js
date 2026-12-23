import { clamp } from '../../../shared/core/limits.js';
import { num } from '../core/maths.js';
import { nextName } from '../state/project.js';
import { RAY_PATTERNS } from '../engines/trace.js';

/* Fibre: A fibre tip: takes free-space light into a fibre by mode overlap, and sends a fibre network’s light out. */
export const FIBRE = {
  type: 'fibre', label: 'Fibre',
  picker: [{ key: 'fibre', short: 'Fibre tip' }, { key: 'collimator', short: 'Collimator', long: 'Fibre collimator (to free space)' }],
  keys: ['fibre', 'collimator'],
  // a collimator: a fibre tip with its lens, sending out (and taking in) a collimated beam a couple of millimetres across
  make: (x, y, kind) => kind === 'collimator' ? { type: 'fibre', name: nextName('Collimator'), x, y, angle: 180, coll: 11, length: 6 } : { type: 'fibre', name: nextName('Fibre'), x, y, angle: 180 },
  norm(e, base) {
    return Object.assign(base, {
      length: Math.max(0.1, num(e.length, 2.5)),       // the ferrule's face
      // (a tip is single-mode, as the fibres and parts it joins are. A file from when a tip could be marked multimode
      // loads as the single-mode fibre of that wavelength range, in place of a 50 µm core treated as one mode)
      core: e.mm === true && num(e.core, 4.4) >= 20 ? 4.4 : Math.max(0.5, num(e.core, 4.4)),           // core diameter, µm
      na: e.mm === true && num(e.core, 4.4) >= 20 ? 0.12 : clamp(num(e.na, 0.12), 0.01, 0.9),
      emitRays: Math.round(clamp(num(e.emitRays, 5), 0, 51)),
      // what the light it sends out is drawn and worked out as, as a source's ticks: the ray fan, the Gaussian beam (its field)
      ...(RAY_PATTERNS.some(([k]) => k === e.emitPattern) && e.emitPattern !== 'line' ? { emitPattern: e.emitPattern } : {}),   // its rays across the beam, as a source's
      coll: Math.max(0, num(e.coll, 0)),               // a collimator's focal length, mm; 0 for a bare tip
      // how the field of the beam it sends out is worked out, as a source's
      popN: [128, 256, 512, 1024].includes(+e.popN) ? +e.popN : 256,
      popModel: e.popModel === '2d' ? '2d' : 'auto',
      // its rays and its field grid set by hand: kept whatever the bench's accuracy (state/accuracy.js)
      ...(e.raysSet === true ? { raysSet: true } : {}), ...(e.popSet === true ? { popSet: true } : {}),
      absorb: true,
    });
  },
  guide: {
    what: 'A fibre tip: takes free-space light into a fibre by mode overlap, and sends a fibre network’s light out.',
    angle: 'the direction its face points: towards the light it takes in, and the way it sends light out. Its fibre port is on the back.',
    fields: { length: 'mm: the ferrule face width.', core: 'µm core diameter (mode field set from core and NA).', na: 'numerical aperture.',
    emitRays: 'rays in the fan it sends out, 0 to 51.', emitPattern: '"line" (the default, in the bench plane), "cross", "grid" or "hex": its rays across the beam, up and down it too, as a source\'s pattern.',
    popN: 'grid points for the field of the beam it sends out: 128, 256, 512 or 1024; at the bench\'s accuracy\'s own figure (Draft 128, Normal 256, Fine 512) it follows the accuracy.', raysSet: 'true: its rays were set by hand, kept whatever the bench\'s accuracy (otherwise 5 at Normal, 3 at Draft, 10 at Fine).', popSet: 'true: its grid points were set by hand, kept whatever the bench\'s accuracy.', popModel: '"auto" (round when it can be) or "2d" (always 2D, with polarisation).',
    coll: 'mm: the focal length of a collimating lens on the tip (0, the default, for a bare tip). With one, a single-mode tip sends out a collimated beam of 1/e² radius λf/(π w), w the fibre mode, and takes in by that beam\'s mode.' },
  },
};
