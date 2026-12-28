import { nextName } from '../state/project.js';
import { num } from '../core/maths.js';
import { clamp } from '../../../shared/core/limits.js';

/* Beam block: a stack of blackened blades between two plates, on a post. An opaque solid: the light that meets it, on any
   side, stops there (core/rotator-housing.js beamBlockParts). */
export const BLOCK = {
  type: 'block', label: 'Beam block',
  picker: [{ key: 'block', short: 'Beam block', long: 'Beam block (stops all the light that meets it)' }],
  keys: ['block'],
  make: (x, y) => ({ type: 'block', name: nextName('Beam block'), x, y, angle: 0 }),
  norm(e, base) {
    return Object.assign(base, { length: clamp(num(e.length, 38), 2, 500), height: clamp(num(e.height, 19), 2, 500), depth: clamp(num(e.depth, 22), 2, 200) });
  },
  zHalf: el => el.height / 2 + 5.2,
  zSquare: true,
  guide: {
    what: 'A beam block: a stack of blackened blades between two plates. All the light that meets it stops there.',
    angle: 'the way its blades face: 0 for a beam travelling \u00b1x.',
    fields: { length: 'mm: how wide its blades are across the beam.', height: 'mm: how tall the stack is.', depth: 'mm: how deep the stack is along the beam.' },
  },
};
