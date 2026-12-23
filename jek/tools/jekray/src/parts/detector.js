import { DETECTOR_MATERIALS } from '../core/rf.js';
import { num } from '../core/maths.js';
import { nextName } from '../state/project.js';

/* Photodetector: a free-space photodiode with an amplifier in its housing (core/det-housing.js), a voltage out: DC, beat
   notes, RF spectrum, oscilloscope trace and a mixer output. Photodiode: the same diode bare (diode: true), its
   photocurrent out, no amplifier and no housing. QPD (qpd: true): a quadrant photodiode in the same housing, a disc in
   four quarters with a gap between them, each quarter its own amplifier, and three outputs, X (right less left), Y (top
   less bottom) and the sum (engines/fibre-face.js qpdReading). Each is the one or the other, as it was put on the bench. */
export const DETECTOR = {
  type: 'detector', label: 'Photodetector',
  picker: [{ key: 'detector', short: 'Photodetector', long: 'Photodetector (amplified, in its housing: a voltage out)' }, { key: 'photodiode', short: 'Photodiode', long: 'Photodiode (bare: its photocurrent out)' },
    { key: 'qpd', short: 'QPD', long: 'Quadrant photodiode (QPD): a beam\u2019s position, X, Y and the sum out' }],
  keys: ['detector', 'photodiode', 'qpd'],
  make: (x, y, kind) => kind === 'photodiode' ? { type: 'detector', diode: true, name: nextName('Photodiode'), x, y, angle: 180 }
    : kind === 'qpd' ? { type: 'detector', qpd: true, name: nextName('QPD'), x, y, angle: 180, length: 10 }
    : { type: 'detector', name: nextName('Detector'), x, y, angle: 180 },
  norm(e, base) {
    // (a QPD: also a photodiode split in four from before there was a QPD, quad: true)
    const qpd = e.qpd === true || e.quad === true, length = Math.max(0.01, num(e.length, 3.6));
    return Object.assign(base, {
      length: qpd ? Math.min(length, 40) : length,     // active area's diameter (a QPD's within its housing's front)
      material: DETECTOR_MATERIALS[e.material] ? e.material : 'si',
      resp: Math.max(0, num(e.resp, 0.5)),             // A/W, for a fixed responsivity
      gain: Math.max(0, num(e.gain, 1e4)),             // transimpedance, V/A
      bandwidth: Math.max(1, num(e.bandwidth, 1e6)),   // Hz
      dark: Math.max(0, num(e.dark, 1)),               // nA
      ampNoise: Math.max(0, num(e.ampNoise, 2)),       // input current noise, pA/rtHz
      vmax: Math.max(0.01, num(e.vmax, 10)),           // output swing, V
      demodF: Math.max(0, num(e.demodF, 0)),           // mixer frequency, MHz (0: none)
      demodPhase: num(e.demodPhase, 0),                // and its phase, degrees
      ...(qpd ? { qpd: true, gap: Math.min(Math.max(0, num(e.gap, 0.1)), length / 4) } : {}),   // a quadrant photodiode, the gap (mm) between its quarters
      absorb: true,
    });
  },
  guide: {
    what: 'A free-space photodiode with an amplifier: DC, beat notes, RF spectrum, oscilloscope trace and a mixer output.',
    angle: 'the direction its face points: towards the light.',
    fields: { length: 'mm: the active area’s diameter.', material: 'one of the detector materials below.', resp: 'A/W, used when material is "custom".', gain: 'V/A transimpedance.',
    bandwidth: 'Hz: the amplifier’s 3 dB bandwidth, a single pole; its noise counts over π/2 times it.', dark: 'nA dark current.', ampNoise: 'pA/√Hz input noise.', vmax: 'V output limit.',
    demodF: 'MHz: mix the output down at this frequency (0: no mixer). With an EOM at fm, this gives a PDH error signal.', demodPhase: 'degrees: the mixer’s phase.', qpd: 'true: a quadrant photodiode (QPD), always amplified in its housing: four quarters, each its own amplifier of the gain given, and three outputs, X (right less left: across the face in the bench plane, right as you look at its face from the light), Y (top less bottom) and the sum, each in volts; its readout gives each in mW of light too.', gap: 'mm: a QPD’s insensitive gap between its quarters.' },
  },
};
