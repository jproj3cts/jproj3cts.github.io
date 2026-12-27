/* What a free-space photodetector is, beyond its own fields: its active area's shape, what its amplifier gives into the
   load on its output, and JEK Systems' PDVA-Si, the one a new Photodetector is (el.model 'pdva-si'; none: a general one,
   every figure its own setting). Pure: no page.
   The PDVA-Si's figures are its label's and its housing's, in the frame of the trace: x the way its face points (0 at the
   chip's surface), y across, z up from the chip's centre. Its photodiode is a Hamamatsu S1223: a 2.4 by 2.8 mm chip 1.3 mm
   behind the top of its TO-5 can, whose window is 5.9 mm across; the can's top is level with the housing's front rim. */
const PDVA_STEPS = [1500, 4750, 15000, 47500, 150000, 475000, 1.5e6, 4.75e6];
export const PDVA = {
  name: 'PDVA-Si', page: '/jek/products/photodetectors/',
  gains: PDVA_STEPS.map((g, k) => ({ db: 10 * k, g })),       // the knob's eight: 0 to 70 dB, V/A
  vmax: 3.3,                                                   // V, its output's most, into a high impedance
  chip: [2.4, 2.8],                                            // mm; the longer side runs along the housing
  window: 5.9, front: 1.3, face: -1, back: -19.3,              // mm: the can's window; the front rim, the body's face and its back
  rim: 13.145, side: 17.5, end: 15.5, ends: 37.27,             // mm: the front ring's radius; from the chip's middle to a side, to the plain end, to the connectors' end
  post: -8.5,                                                  // mm: its post holes' depth
};
export const isPdva = el => el.type === 'detector' && el.model === 'pdva-si' && !el.diode && !el.qpd && !el.mmw;
export const pdvaGain = g => PDVA_STEPS.reduce((a, b) => Math.abs(Math.log(b / g)) < Math.abs(Math.log(a / g)) ? b : a);
/* a PDVA-Si kept to what it is: its chip as it stands (knob up: the long side across), one of its gains, its limit */
export function pdvaSettle(el) {
  const [a, b] = PDVA.chip, knob = el.up === 'knob';
  el.length = knob ? b : a; el.areaH = knob ? a : b;
  el.gain = pdvaGain(el.gain > 0 ? el.gain : PDVA_STEPS[0]); el.vmax = PDVA.vmax; el.material = 's1223';
  return el;
}
/* the housing's own frame (its CAD's: x along it, the connectors at the low end; y to the knob; z the way it looks) into the
   trace's, standing as it is mounted: connectors up, or knob up */
export const pdvaPlace = (el, x, y, z) => el.up === 'knob' ? [z - 3, x - 9.7, y] : [z - 3, y, 9.7 - x];

/* an active area: a (mm) half its width across the bench, b half its height, rect or round */
export const pdArea = el => { const a = el.length / 2, rect = el.areaH > 0; return { a, b: rect ? el.areaH / 2 : a, rect }; };
/* what comes out of a photodetector, against what its amplifier makes: its 50 ohm output into a 50 ohm load gives half */
export const pdShare = el => el.load === 50 ? 0.5 : 1;
export const pdGain = el => el.gain * pdShare(el);
export const pdLimit = el => el.vmax * pdShare(el);
