import { clamp } from '../../../shared/core/limits.js';
import { num } from './maths.js';
import { hPlateTris, hRect, hUpright } from './holders.js';
import { boxTris, discTris } from './part-solids.js';

/* An acousto-optic modulator's housing, for one whose Body is one ('case'; left out, its bare crystal): a metal block
   round the crystal with a window through it for the light, a lid with its four screws, and the SMA socket its RF comes
   in by, at the transducer's end. A generic shape of the usual sizes, nobody's product. One set of closed solids is
   the whole of it, as a laser's housing is (core/laser-housing.js): the bench draws them from above, the 3D view shows
   them, the trace meets them as any opaque body. In the part's own frame, mm: x along the beam, y along the sound
   (its transducer at +y), z up; the crystal's middle at 0. */
export const AOM_CASE = { bodyL: 22, bodyW: 50, bodyH: 20, bodyColour: '#a9b0b6' };
export const AOM_CASE_KEYS = ['body', 'bodyL', 'bodyW', 'bodyH', 'bodyColour', 'bodyText'];
export const aomCased = el => !!el && el.type === 'aom' && el.body === 'case';
export function aomCaseNorm(e) {
  if (e.body !== 'case') return {};
  const size = (k, lo) => clamp(num(e[k], AOM_CASE[k]), lo, 500);
  return { body: 'case', bodyL: size('bodyL', 12), bodyW: size('bodyW', 10), bodyH: size('bodyH', 5),
    bodyColour: /^#[0-9a-f]{6}$/i.test(e.bodyColour) ? e.bodyColour : AOM_CASE.bodyColour,
    ...(typeof e.bodyText === 'string' && e.bodyText ? { bodyText: e.bodyText.slice(0, 40) } : {}) };
}
export function aomBodySet(el, body) {
  const text = el.bodyText; for (const k of AOM_CASE_KEYS) delete el[k];
  if (body === 'case') Object.assign(el, { body }, AOM_CASE, text ? { bodyText: text } : {});
}
/* where its faces are: never smaller than its crystal and window need, whatever a sweep makes of the aperture (its
   wall round the window at least 2 mm; the transducer and the socket's foot past the crystal's end). The window is the
   aperture's own, a millimetre wider all round, so the order turned inside it still leaves */
export function aomCaseBox(el) {
  const a = el.length / 2, wy = a + 1, wz = 0.6 * a + 1, H = Math.max(el.bodyH, 2 * wz + 4), w = Math.max(el.bodyW / 2, a + 8);
  return { x: el.bodyL / 2, y0: -w, y1: w, z: H / 2, wy, wz };
}
/* its RF socket's foot, [x, y, z] */
export const aomJack = el => [0, aomCaseBox(el).y1, 0];
/* where its lettering goes, on the lid between its end and the pad a platform's arm presses on, over its window: its middle along y,
   the letters' size, the length it may fill */
export function aomLabel(el) {
  const n = (el.bodyText || '').length, B = aomCaseBox(el), a = B.y0 + 2, b = -4, len = b - a;
  return n && len > 2 ? { y: (a + b) / 2, size: Math.min(0.3 * el.bodyL, len / (0.62 * Math.max(2, n))), len } : null;
}
/* its pieces, each { T, c: colour, glass, inside: within it (its crystal), jack: its socket } */
export function aomPieces(el) {
  const { x, y0, y1, z, wy, wz } = aomCaseBox(el), L = el.length / 2, hole = hRect(-wy, wy, -wz, wz), out = [];
  const add = (T, c, more) => out.push({ T, c, ...more });
  add(boxTris(-4, 4, -L, L, -L * 0.6, L * 0.6), '#9ad0ff', { glass: true, inside: true });
  add(boxTris(-3, 3, L, L + 0.9, -L * 0.6, L * 0.6), '#8fb8e0', { inside: true });
  add(hPlateTris(-x, x, hRect(y0, y1, -z, z - 1.5, 1), hole), el.bodyColour);
  // a black frame round the window on each face
  const f = Math.min(1.5, z - 1.7 - wz), frame = hRect(-wy - f, wy + f, -wz - f, wz + f);
  add(hPlateTris(x, x + 0.6, frame, hole), '#2b3338'); add(hPlateTris(-x - 0.6, -x, frame, hole), '#2b3338');
  add(boxTris(-x + 0.3, x - 0.3, y0 + 0.3, y1 - 0.3, z - 1.5, z), el.bodyColour);
  for (const sx of [-1, 1]) for (const y of [y0 + 3, y1 - 3]) { const T = hUpright(discTris(0.8, 1.4, z + 0.4)); for (let i = 0; i < T.length; i += 3) { T[i] += sx * (x - 3); T[i + 1] += y; } add(T, '#b9c0c6'); }
  // its SMA socket: a square flange, a hexagon and the threaded barrel (1/4-36, 6.35 across)
  const turn = T => { for (let i = 0; i < T.length; i += 3) { const u = T[i]; T[i] = -T[i + 1]; T[i + 1] = u; } return T; };
  add(boxTris(-4.5, 4.5, y1, y1 + 1.6, -4.5, 4.5), '#d8b25a', { jack: true });
  add(turn(discTris(8, 3.175, y1 + 5.6)), '#d8b25a', { jack: true });
  return out;
}
