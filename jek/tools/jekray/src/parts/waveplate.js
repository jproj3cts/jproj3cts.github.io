import { num } from '../core/maths.js';
import { nextName } from '../state/project.js';

/* Waveplate: A waveplate (retardance in waves). */
export const WAVEPLATE = {
  type: 'waveplate', label: 'Waveplate',
  picker: [{ key: 'waveplate', short: 'Waveplate' }, { key: 'halfwave', short: 'Half-wave plate' }],
  keys: ['waveplate', 'halfwave'],
  make: (x, y, kind) => ({ type: 'waveplate', name: nextName(kind === 'halfwave' ? 'Half-wave plate' : 'Waveplate'), x, y, angle: 0, retard: kind === 'halfwave' ? 0.5 : 0.25, axis: 45 }),
  norm(e, base) {
    return Object.assign(base, {
      length: Math.max(0.1, num(e.length, 25.4)),
      retard: num(e.retard, 0.25),
      retardCustom: e.retardCustom === true || ![0.25, 0.5].includes(num(e.retard, 0.25)),
      axis: num(e.axis, 45),
      // set by a signal (a liquid crystal retarder): an input for the electronics that adds retK waves a volt to the retardance
      ...(e.driven === true ? { driven: true, retK: num(e.retK, 0.1) } : {}),
    });
  },
  guide: {
    what: 'A waveplate (retardance in waves).',
    angle: 'its normal: 0 for a beam travelling ±x.',
    fields: { length: 'mm aperture.', retard: 'retardance in waves (0.25 quarter-wave, 0.5 half-wave, or any value).', axis: 'degrees: the fast axis from p.',
      driven: 'true: its retardance is set by a signal (a liquid crystal retarder), with a retard input for the electronics.', retK: 'waves added to the retardance for each volt on its retard input (0.1 when left out; negative for one whose retardance falls as the voltage rises).',
      retBw: 'Hz: how quickly the retardance follows its input (one pole; 0 or left out: at once). A liquid crystal takes milliseconds: about 0.35 over its rise time.' },
  },
};
