import { rotatorOuter } from '../core/rotator-housing.js';
import { nextName } from '../state/project.js';
import { clamp } from '../../../shared/core/limits.js';
import { num } from '../core/maths.js';

/* Faraday rotator: A Faraday rotator (non-reciprocal). */
export const FARADAY = {
  type: 'faraday', label: 'Faraday rotator',
  picker: [{ key: 'faraday', short: 'Faraday rotator' }],
  keys: ['faraday'],
  make: (x, y) => ({ type: 'faraday', name: nextName('Faraday rotator'), x, y, angle: 0, length: 5, outer: 25.4, tube: 25 }),
  norm(e, base) {
    const length = Math.max(0.1, num(e.length, 5));
    return Object.assign(base, { length, outer: Math.max(length + 2, num(e.outer, rotatorOuter(length))), ...(num(e.tube, 0) > 0 ? { tube: clamp(num(e.tube, 0), 4, 500) } : {}), rotation: num(e.rotation, 45) });
  },
  guide: {
    what: 'A Faraday rotator (non-reciprocal).',
    angle: 'its normal, and the direction of its magnetic field: the sense of rotation depends on the direction of travel against it.',
    fields: { length: 'mm: the aperture, the bore through its housing.', outer: 'mm: the housing’s outer diameter, at least 2 more than the aperture. It stops all light that meets it.', tube: 'mm, optional: how long the housing is (without it, 0.7 of the aperture, at least 8).', rotation: 'degrees of rotation.' },
  },
};
