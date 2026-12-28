import { rotatorOuter } from '../core/rotator-housing.js';
import { nextName } from '../state/project.js';
import { num } from '../core/maths.js';
import { clamp } from '../../../shared/core/limits.js';

/* Optical isolator: An optical isolator (polariser, 45° Faraday rotator, polariser). */
export const ISOLATOR = {
  type: 'isolator', label: 'Optical isolator',
  picker: [{ key: 'isolator', short: 'Isolator' }],
  keys: ['isolator'],
  make: (x, y) => ({ type: 'isolator', name: nextName('Isolator'), x, y, angle: 0, length: 5, outer: 30, tube: 45 }),
  norm(e, base) {
    const length = Math.max(0.1, num(e.length, 5));
    return Object.assign(base, { length, outer: Math.max(length + 2, num(e.outer, rotatorOuter(length))), ...(num(e.tube, 0) > 0 ? { tube: clamp(num(e.tube, 0), 4, 500) } : {}), axis: num(e.axis, 0), extinction: clamp(num(e.extinction, 40), 0, 80) });
  },
  guide: {
    what: 'An optical isolator (polariser, 45° Faraday rotator, polariser).',
    angle: 'its forward direction: light travelling along the angle passes, light travelling against it is blocked.',
    fields: { length: 'mm: the aperture, the bore through its housing.', outer: 'mm: the housing’s outer diameter, at least 2 more than the aperture. It stops all light that meets it.', tube: 'mm, optional: how long the housing is (without it, 0.7 of the aperture, at least 8).', axis: 'degrees: the input polariser from p.', extinction: 'dB, 0 to 80.' },
  },
};
