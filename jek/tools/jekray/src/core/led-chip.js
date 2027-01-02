/* An LED: a source whose lamp is a flat square chip (lampShape "chip"), lampD its side, on the front of a small package
   and facing the source's direction. What it is, here; its rays in state/elements.js (ledRays), its package met by the
   trace as a solid (core/rotator-housing.js laserHousingParts).

   Its band is a Gaussian of bw (FWHM, nm) about its wavelength, carried as real wavelengths, each of which fires the same
   rays: LED_LINES of them, evenly apart over 2.75 sigma each side, each with its slice's share of the power (p, 1 on
   average: its rays carry the square root of it as an amplitude) and standing for a line 1.5 slices wide (w, FWHM, nm), which a
   spectrometer draws it as. The shares' Gaussian is narrower by that line's own width, so together they are the band (as
   engines/fibre.js broadSlices has a fibre's). */
export const isLedChip = el => !!el && el.type === 'source' && !!el.lamp && el.lampShape === 'chip';
export const LED_LINES = 11;
const LED_SPAN = 2.75, LED_SIGMA = 2 * Math.sqrt(2 * Math.LN2);
export function ledLines(el) {
  const sg = el.bw / LED_SIGMA, d = 2 * LED_SPAN * sg / (LED_LINES - 1), w = 1.5 * d, sw2 = sg * sg - (w / LED_SIGMA) ** 2, out = [];
  for (let i = 0; i < LED_LINES; i++) { const x = (i - (LED_LINES - 1) / 2) * d; out.push({ nm: Math.max(100, el.wavelength + x), w, p: Math.exp(-x * x / (2 * sw2)) }); }
  const P = out.reduce((t, l) => t + l.p, 0) / LED_LINES;
  for (const l of out) l.p /= P;
  return out;
}

/* its package: a square of ceramic behind the chip, in the source's own frame, mm (x along its direction from the chip, which
   stands just proud of it) */
export const LED_FACE = -0.05, LED_BACK = -1;
export const ledHalf = el => el.lampD / 2 + Math.max(1.25, 0.15 * el.lampD);
export function ledPieces(el) {
  const a = ledHalf(el), x = [LED_BACK, LED_FACE], P = (i, j, k) => [x[i], j ? a : -a, k ? a : -a], T = [];
  const quad = (p, q, r, s) => T.push(...p, ...q, ...r, ...p, ...r, ...s);
  quad(P(1, 0, 0), P(1, 1, 0), P(1, 1, 1), P(1, 0, 1)); quad(P(0, 0, 0), P(0, 0, 1), P(0, 1, 1), P(0, 1, 0));
  quad(P(0, 0, 0), P(0, 1, 0), P(1, 1, 0), P(1, 0, 0)); quad(P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1));
  quad(P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1)); quad(P(0, 1, 0), P(0, 1, 1), P(1, 1, 1), P(1, 1, 0));
  return [{ T: Float32Array.from(T), c: '#e8e6df' }];
}
