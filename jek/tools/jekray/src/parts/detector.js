import { DETECTOR_MATERIALS } from '../core/rf.js';
import { nextName, num } from '../state/project.js';

/* Photodetector: a free-space photodiode with an amplifier in its housing (core/det-housing.js), a voltage out: DC, beat
   notes, RF spectrum, oscilloscope trace and a mixer output. Photodiode: the same diode bare (diode: true), its
   photocurrent out, no amplifier and no housing. Each is the one or the other, as it was put on the bench. */
export const DETECTOR = {
  type: 'detector', label: 'Photodetector',
  picker: [{ key: 'detector', short: 'Photodetector', long: 'Photodetector (amplified, in its housing: a voltage out)' }, { key: 'photodiode', short: 'Photodiode', long: 'Photodiode (bare: its photocurrent out)' }],
  keys: ['detector', 'photodiode'],
  make: (x, y, kind) => kind === 'photodiode' ? { type: 'detector', diode: true, name: nextName('Photodiode'), x, y, angle: 180 } : { type: 'detector', name: nextName('Detector'), x, y, angle: 180 },
  norm(e, base) {
    return Object.assign(base, {
      length: Math.max(0.01, num(e.length, 3.6)),      // active area's diameter
      material: DETECTOR_MATERIALS[e.material] ? e.material : 'si',
      resp: Math.max(0, num(e.resp, 0.5)),             // A/W, for a fixed responsivity
      gain: Math.max(0, num(e.gain, 1e4)),             // transimpedance, V/A
      bandwidth: Math.max(1, num(e.bandwidth, 1e6)),   // Hz
      dark: Math.max(0, num(e.dark, 1)),               // nA
      ampNoise: Math.max(0, num(e.ampNoise, 2)),       // input current noise, pA/rtHz
      vmax: Math.max(0.01, num(e.vmax, 10)),           // output swing, V
      demodF: Math.max(0, num(e.demodF, 0)),           // mixer frequency, MHz (0: none)
      demodPhase: num(e.demodPhase, 0),                // and its phase, degrees
      ...(e.quad === true ? { quad: true } : {}),      // a split diode: also reads right less left and top less bottom
      absorb: true,
    });
  },
  guide: {
    what: 'A free-space photodiode with an amplifier: DC, beat notes, RF spectrum, oscilloscope trace and a mixer output.',
    angle: 'the direction its face points: towards the light.',
    fields: { length: 'mm: the active area’s diameter.', material: 'one of the detector materials below.', resp: 'A/W, used when material is "custom".', gain: 'V/A transimpedance.',
    bandwidth: 'Hz: the amplifier’s 3 dB bandwidth, a single pole; its noise counts over π/2 times it.', dark: 'nA dark current.', ampNoise: 'pA/√Hz input noise.', vmax: 'V output limit.',
    demodF: 'MHz: mix the output down at this frequency (0: no mixer). With an EOM at fm, this gives a PDH error signal.', demodPhase: 'degrees: the mixer’s phase.', quad: 'true: a split (quadrant) diode. Its readout adds right less left (across the face in the bench plane, towards the face’s own left as it looks at the light counted negative) and top less bottom, each the difference of the light on the two halves, in mW and as a share of the sum. For a particle’s place in a focus read from its scattered light.' },
  },
};
