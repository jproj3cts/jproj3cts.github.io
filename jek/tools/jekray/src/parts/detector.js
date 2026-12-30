import { DETECTOR_MATERIALS } from '../core/rf.js';
import { pdvaSettle } from '../core/pd-model.js';
import { num } from '../core/maths.js';
import { nextName } from '../state/project.js';

/* Photodetector: a free-space photodiode with an amplifier in its housing (core/det-housing.js), a voltage out: DC, beat
   notes, RF spectrum, oscilloscope trace and a mixer output. A new one is a JEK Systems PDVA-Si (model: 'pdva-si', core/pd-model.js:
   its chip, gains, output limit and housing that part's own); one with no model is a general one, each figure a setting. Photodiode: the same diode bare (diode: true), its
   photocurrent out, no amplifier and no housing. QPD (qpd: true): a quadrant photodiode in the same housing, a disc in
   four quarters with a gap between them, each quarter its own amplifier, and three outputs, X (right less left), Y (top
   less bottom) and the sum (engines/fibre-face.js qpdReading). Each is the one or the other, as it was put on the bench. */
export const DETECTOR = {
  type: 'detector', label: 'Photodetector',
  picker: [{ key: 'detector', short: 'Photodetector', long: 'Photodetector (amplified, in its housing: a voltage out)' }, { key: 'photodiode', short: 'Photodiode', long: 'Photodiode (bare: its photocurrent out)' },
    { key: 'balanced', short: 'Balanced', long: 'Balanced photodetector: two photodiodes, one\u2019s current less the other\u2019s' },
    { key: 'qpd', short: 'QPD', long: 'Quadrant photodiode (QPD): a beam\u2019s position, X, Y and the sum out' }],
  keys: ['detector', 'photodiode', 'balanced', 'qpd'],
  make: (x, y, kind) => kind === 'photodiode' ? { type: 'detector', diode: true, name: nextName('Photodiode'), x, y, angle: 180 }
    : kind === 'qpd' ? { type: 'detector', qpd: true, name: nextName('QPD'), x, y, angle: 180, length: 10 }
    : kind === 'balanced' ? { type: 'detector', balanced: true, name: nextName('Balanced detector'), x, y, angle: 180, length: 5 }
    : { type: 'detector', model: 'pdva-si', name: nextName('Detector'), x, y, angle: 180, gain: 4750 },
  norm(e, base) {
    // (a QPD: also a photodiode split in four from before there was a QPD, quad: true)
    const qpd = e.qpd === true || e.quad === true, length = Math.max(0.01, num(e.length, 3.6));
    const pair = !qpd && !e.mmw && e.balanced === true;
    const amp = !qpd && !pair && base.diode !== true && e.diode !== true && !e.mmw, o = Object.assign(base, {
      length: qpd ? Math.min(length, 40) : pair ? Math.min(length, 25) : length,     // active area's diameter (a QPD's within its housing's front), or a rectangle's width
      ...(!qpd && !pair && !e.mmw && num(e.areaH, 0) > 0 ? { areaH: Math.max(0.01, num(e.areaH, 0)) } : {}),   // and a rectangle's height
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
      // a balanced one: mm between its two diodes' centres (their bores apart), dB of common-mode rejection
      ...(pair ? { balanced: true, sep: Math.max(20, Math.min(length, 25) + 5, Math.min(100, num(e.sep, 30))), cmrr: Math.max(0, num(e.cmrr, 40)) } : {}),
      absorb: true,
    });
    if (amp && e.model === 'pdva-si') { o.model = 'pdva-si'; if (e.up === 'knob') o.up = 'knob'; if (+e.load === 50) o.load = 50; pdvaSettle(o); }
    return o;
  },
  // (a rectangular active area ends at its height; a round one is round)
  zHalf: el => (el.areaH > 0 ? el.areaH : el.length) / 2,
  zSquare: el => el.areaH > 0,
  guide: {
    what: 'A free-space photodiode with an amplifier: DC, beat notes, RF spectrum, oscilloscope trace and a mixer output.',
    angle: 'the direction its face points: towards the light.',
    fields: { model: '"pdva-si": a JEK Systems PDVA-Si, whose chip (2.4 × 2.8 mm), material, output limit (3.3 V) and housing are its own: set only its gain, bandwidth, dark, ampNoise, up and load. None: a general photodetector, every figure as set.', up: '"knob": a PDVA-Si mounted with its gain knob on top (none: its connectors on top).', load: '50: a PDVA-Si’s output goes into a 50 Ω load, which takes half its voltage (none: a high impedance).', length: 'mm: the active area’s diameter, or a rectangular one’s width.', areaH: 'mm: a rectangular active area’s height (none: round).', material: 'one of the detector materials below.', resp: 'A/W, used when material is "custom".', gain: 'V/A transimpedance; a PDVA-Si’s is one of 1500, 4750, 15000, 47500, 150000, 475000, 1.5e6 and 4.75e6.',
    bandwidth: 'Hz: the amplifier’s 3 dB bandwidth, a single pole; its noise counts over π/2 times it.', dark: 'nA dark current.', ampNoise: 'pA/√Hz input noise.', vmax: 'V output limit.',
    demodF: 'MHz: mix the output down at this frequency (0: no mixer). With an EOM at fm, this gives a PDH error signal.', demodPhase: 'degrees: the mixer’s phase.', balanced: 'true: a balanced photodetector: two photodiodes side by side in one housing, the photocurrent of the one to the left of the way it faces (+) less that of the one to the right (\u2212), amplified. Ports: a monitor of each, then the difference.', sep: 'mm between the centres of its two diodes (30).', cmrr: 'dB of common-mode rejection (40): what the difference leaves of light that is the same on both.', qpd: 'true: a quadrant photodiode (QPD), always amplified in its housing: four quarters, each its own amplifier of the gain given, and three outputs, X (right less left: across the face in the bench plane, right as you look at its face from the light), Y (top less bottom) and the sum, each in volts; its readout gives each in mW of light too.', gap: 'mm: a QPD’s insensitive gap between its quarters.' },
  },
};
