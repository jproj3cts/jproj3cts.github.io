/* A balanced photodetector (a detector with balanced: true): two photodiodes side by side in one housing, sep (mm) between
   their centres, whose photocurrents are taken one from the other before the amplifier. Each is a photodiode in its own right:
   the trace is given the two in place of the part (engines/trace.js), so the light lands on each as on any photodiode and is
   read there in every light model as any photodiode's is; what the part reads is their difference (engines/fibre-face.js
   detectorReading, engines/detector.js pdSignal). They are not parts of the bench: made from the part's record when asked for,
   under its id with PAIR_ENDS after it, + the one to the left of the way the part faces and - the one to the right. */
export const isPair = el => !!el && el.type === 'detector' && el.balanced === true;
export const PAIR_ENDS = [':pd+', ':pd-'];
const pairsMade = new Map();
export function diodesOf(el) {
  const a = el.angle * Math.PI / 180, was = JSON.stringify(el), kept = pairsMade.get(el.id);
  if (kept && kept.was === was) return kept.two;
  if (pairsMade.size > 200) pairsMade.clear();
  const two = PAIR_ENDS.map((end, k) => {
    const v = (k ? -1 : 1) * el.sep / 2, d = Object.assign({}, el, { id: el.id + end, pairOf: el.id, name: el.name + (k ? ' (\u2212)' : ' (+)'), x: el.x - v * Math.sin(a), y: el.y + v * Math.cos(a) });
    for (const q of ['balanced', 'sep', 'cmrr', 'sweeps', 'roll', 'demodF', 'demodPhase']) delete d[q];
    return d;
  });
  pairsMade.set(el.id, { was, two });
  return two;
}
/* one of the two by its id, of the bench's elements; undefined for any other id */
export function diodeById(id, elements) {
  if (typeof id !== 'string' || !(id.endsWith(PAIR_ENDS[0]) || id.endsWith(PAIR_ENDS[1]))) return undefined;
  const el = elements.find(e => e.id === id.slice(0, -4));
  return isPair(el) ? diodesOf(el)[id.endsWith(PAIR_ENDS[0]) ? 0 : 1] : undefined;
}
/* the parts that light lands on: a balanced detector's two diodes in its place */
export const withDiodes = els => (els.some(isPair) ? els.flatMap(e => (isPair(e) ? diodesOf(e) : [e])) : els);
export const facesOf = el => (isPair(el) ? diodesOf(el) : [el]);
/* how much of the second's photocurrent is taken from the first's: two diodes are never quite alike, and what the difference
   leaves of a light common to both is its common-mode rejection, cmrr dB below either */
export const pairK = el => 1 - Math.pow(10, -el.cmrr / 20);
/* what of the - diode's photocurrent the difference does not take away (mA, the common-mode leak): 1 - pairK of it. two: the
   diodes' readings, + first. lit: 'both'; '+' or '-' where that one alone has light on it, or all but a hundredth (nothing is common to both,
   so there is no leak, only the - diode reading that share low); '' neither */
export function pairLeak(el, [a, b]) {
  const share = 1 - pairK(el), hi = Math.max(a.mA, b.mA), lo = Math.min(a.mA, b.mA);
  const lit = !(hi > 0) ? '' : lo > 0.01 * hi ? 'both' : a.mA > b.mA ? '+' : '-';
  return { share, lit, mA: lit === 'both' ? share * b.mA : 0 };
}
