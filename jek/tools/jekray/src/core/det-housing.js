import { isPair } from './det-pair.js';
import { PDVA, isPdva, pdvaPlace } from './pd-model.js';
import { kinTurn } from './holders.js';
import { ccdBody } from '../parts/ccd.js';

/* An amplified photodetector's housing (a free-space Photodetector; a bare Photodiode has none): a closed box round
   the diode (standing upright: it does not take the detector's own tip or roll), of typical figures for an amplified detector (mm): 50 across, 70 tall, 22 deep behind the diode's face,
   the diode's centre 20 below its top, behind a bore 25.4 across (an SM1 lens tube's thread round it). The trace meets it as it meets a covered Box's walls (core/boxes.js): seven
   stops (the front in two), each a plate with shape 'wall', the front one open over the bore (or the diode, if that is wider), so light
   that misses the bore stops on the housing and what passes it meets the diode as a bare one would. Not parts of the bench: made for each trace from the detector's record. */
// (a balanced detector's is wide and low, a bore in front of each diode: 95 x 50 at a spacing of 30)
export const pairBore = el => Math.max(el.length / 2, Math.min(DET_HOUSING.bore, el.sep / 2 - 2.5));
export const detWidth = el => (isPair(el) ? Math.max(2 * el.sep, el.sep + 65) : DET_HOUSING.w);
export const detHeight = el => (isPair(el) ? 50 : DET_HOUSING.h);
export const DET_HOUSING = { w: 50, h: 70, d: 22, top: 20, front: 0.3, bore: 12.7 };
// (a diode wider than the bore is a bare large-area one; a QPD is always in its housing)
export const detHoused = el => el.type === 'detector' && !el.diode && !el.mmw && !el.pairOf && (!!el.qpd || isPair(el) || !(Math.hypot(el.length, el.areaH || 0) > 2 * DET_HOUSING.bore));
// the box one stands in, in its own frame (mm: x the way it faces, y across, z up), and where its post goes in under it
export function detBox(el) {
  if (!isPdva(el)) { const H = DET_HOUSING, w = detWidth(el); return { x0: H.front - H.d, x1: H.front, y0: -w / 2, y1: w / 2, z0: H.top - detHeight(el), z1: H.top, post: H.front - H.d / 2 }; }
  const P = PDVA, B = { x0: P.back, x1: P.front, post: P.post };
  return el.up === 'knob' ? { ...B, y0: -P.ends, y1: P.end, z0: -P.side, z1: P.side } : { ...B, y0: -P.side, y1: P.side, z0: -P.end, z1: P.ends };
}
// its outputs' jacks (BNCs; a PDVA-Si's an SMA), [back from the face, across, up from the diode's centre, which way it points: 0 up, 1 back, 2 to its right side]: a photodetector's one on its
// top; a balanced one's in a row on its top with its power socket, mon +, mon - and the difference; a QPD's three in a row across its back, X, Y and the sum (QPD_CH in engines/fibre-face.js). Its power socket on its top
export const detJacks = el => { if (isPdva(el)) return [[...pdvaPlace(el, 9.7 - PDVA.ends, -6, -8.5), el.up === 'knob' ? 2 : 0]]; const H = DET_HOUSING, x0 = H.front - H.d; return isPair(el) ? [33, 11, -11].map(y => [x0 + 8, y, H.top, 0]) : el.qpd ? [[x0, 15, -12, 1], [x0, 0, -12, 1], [x0, -15, -12, 1]] : [[x0 + 9, 11, H.top, 0]]; };
export const detPowerJack = el => { const x0 = DET_HOUSING.front - DET_HOUSING.d; return isPair(el) ? [x0 + 8, -33] : el.qpd ? [x0 + 11, 0] : [x0 + 9, -12]; };
/* Where a connector's name goes on the page, w by h px, beside its port at (X, Y) (r its radius, way the unit vector it points along,
   down the page positive): on the housing (corners, round it) beside the port, towards the way it points; the other side of the port where
   it would cross the housing's edge there, unless the name of another port (others, [X, Y] each) goes there; off the housing past that edge where neither side has the room. Its left, its top, and
   whether it is on the housing; null for a port that is not on it (a jack on its back) */
export function jackName(X, Y, r, way, w, h, corners, others = []) {
  const n = corners.length, area = corners.reduce((s, [x, y], i) => { const [u, v] = corners[(i + 1) % n]; return s + x * v - u * y; }, 0), side = Math.abs(way[0]) > 0.3;
  // (how far inside the edges a point is: under 0, off it)
  const deep = (x, y) => Math.min(...corners.map(([a, b], i) => { const [c, d] = corners[(i + 1) % n]; return Math.sign(area) * ((c - a) * (y - b) - (d - b) * (x - a)) / Math.hypot(c - a, d - b); }));
  if (deep(X, Y) < 1) return null;
  const spots = (X, Y) => { const top = side ? Y - 3 - h : Y + way[1] * (r + 4) - h / 2, right = [X + r + 3, top], left = [X - r - 3 - w, top]; return side && way[0] < 0 ? [left, right] : [right, left]; };
  const [first, second] = spots(X, Y), taken = others.some(q => { const [x, y] = spots(...q)[0]; return Math.abs(x - second[0]) < w + 2 && Math.abs(y - second[1]) < h; });
  for (const [x, y] of taken ? [first] : [first, second]) if ([[x, y], [x + w, y], [x, y + h], [x + w, y + h]].every(q => deep(...q) >= 2)) return { x, y, on: true };
  for (let t = 0; ; t++) {
    const cx = X + way[0] * t, cy = Y + way[1] * t, x = cx - w / 2, y = cy - h / 2, C = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]];
    if (corners.some(([a, b], i) => { const [c, d] = corners[(i + 1) % n]; return C.every(([u, v]) => Math.sign(area) * ((c - a) * (v - b) - (d - b) * (u - a)) / Math.hypot(c - a, d - b) <= -3); }) || t > 1e4) return { x, y, on: false };
  }
}
/* a bare photodiode's own housing: the can in a black threaded barrel, its face 1.2 mm proud of the diode's, a BNC out of its
   back; the SM05 thread (Ø13.6) for a diode up to 8.4 mm across, else SM1 (Ø26.3), or wider for a diode wider still (mm) */
export const diodeBarrel = el => { const L = Math.hypot(el.length || 1, el.areaH || 0) / 2, sm05 = L <= 4.2; return { sm05, r: sm05 ? 6.8 : Math.max(13.14, L + 1.6), x0: -11, x1: 1.2 }; };
/* A PDVA-Si's housing as the trace meets it: the front ring, a disc open over the can's window, and its rim (eight plates
   round it) standing 2.3 mm proud of the body, a closed box. The knob, the sockets and the screws are drawn, not traced */
function pdvaParts(el, add) {
  const P = PDVA, B = detBox(el), yc = (B.y0 + B.y1) / 2, zc = (B.z0 + B.z1) / 2, w = B.y1 - B.y0, h = B.z1 - B.z0, xc = (P.face + P.back) / 2, d = P.face - P.back;
  add(0, [P.front, 0, 0], 0, 0, { len: 2 * P.rim, outer: 2 * P.rim, round: P.rim, holes: [[0, 0, P.window / 2]] });
  const xr = (P.front + P.face) / 2, flat = 2 * P.rim * Math.tan(Math.PI / 8);
  for (let k = 0; k < 8; k++) {
    const t = (k < 4 ? -45 + 45 * k : 45 * (k - 5)) * Math.PI / 180, s = k < 4 ? 1 : -1;
    if (k === 7) add(8, [xr, 0, -P.rim], 90, -90, { len: P.front - P.face, outer: flat });
    else add(1 + k, [xr, s * P.rim * Math.cos(t), P.rim * Math.sin(t)], s * 90, t * 180 / Math.PI, { len: P.front - P.face, outer: flat });
  }
  add(9, [P.face, yc, zc], 0, 0, { len: w, outer: h });
  add(10, [P.back, yc, zc], 0, 0, { len: w, outer: h });
  add(11, [xc, B.y0, zc], 90, 0, { len: d, outer: h });
  add(12, [xc, B.y1, zc], 90, 0, { len: d, outer: h });
  add(13, [xc, yc, B.z0], 0, 90, { len: w, outer: d });
  add(14, [xc, yc, B.z1], 0, 90, { len: w, outer: d });
}
export function detHousingParts(doc) {
  const out = [], H = DET_HOUSING;
  for (const el of doc.elements || []) {
    if (!detHoused(el)) continue;
    const a = el.angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), z = el.z !== undefined ? el.z : 75;
    // (u along the way the face points, v across it)
    const at = (u, v) => ({ x: el.x + c * u - s * v, y: el.y + s * u + c * v });
    if (isPdva(el)) {
      pdvaParts(el, (k, [u, v, up], turn, tip, { len, outer, round, holes }) => out.push({ id: el.id + ':housing' + k, type: 'stop', name: el.name, bench: el.bench, ...at(u, v), angle: el.angle + turn, z: z + up,
        ...(tip ? { tip } : {}), offset: 0, height: 0, sep: 0, pitch: 1, count: 2, side: 1, housing: el.id, outer,
        shape: 'wall', aperture: 0, wall: { len, holes: holes || [], ...(round ? { round } : {}) } }));
      continue;
    }
    const W = detWidth(el), Hh = detHeight(el), mid = z + H.top - Hh / 2, xc = H.front - H.d / 2;
    const part = (k, pos, angle, len, outer, zz, tip, holes) => out.push({ id: el.id + ':housing' + k, type: 'stop', name: el.name, bench: el.bench, ...pos, angle, z: zz,
      ...(tip ? { tip } : {}), shape: 'wall', aperture: 0, outer, offset: 0, height: 0, sep: 0, pitch: 1, count: 2, side: 1,
      housing: el.id, wall: { len, holes } });
    // the front in two: round the bore, centred on it (so a beam down the bore meets it square on, and its field stays
    // round), and the rest of it below
    // (a balanced one's: a plate round each bore, one at each end of those, and the rest below)
    if (isPair(el)) [1, -1].forEach((s, k) => part(k ? 7 : 0, at(H.front, s * el.sep / 2), el.angle, el.sep, 2 * H.top, z, 0, [[0, 0, pairBore(el)]]));
    const end = W / 2 - el.sep;
    if (isPair(el) && end > 0) [1, -1].forEach((s, k) => part(8 + k, at(H.front, s * (el.sep + end / 2)), el.angle, end, 2 * H.top, z, 0, []));
    if (!isPair(el)) part(0, at(H.front, 0), el.angle, H.w, 2 * H.top, z, 0, [[0, 0, Math.max(H.bore, el.length / 2)]]);
    part(6, at(H.front, 0), el.angle, W, Hh - 2 * H.top, z - Hh / 2, 0, []);
    part(1, at(H.front - H.d, 0), el.angle, W, Hh, mid, 0, []);                                          // the back
    part(2, at(xc, -W / 2), el.angle + 90, H.d, Hh, mid, 0, []);                                         // the sides
    part(3, at(xc, W / 2), el.angle + 90, H.d, Hh, mid, 0, []);
    part(4, at(xc, 0), el.angle, W, H.d, mid + Hh / 2, 90, []);                                           // its top and bottom
    part(5, at(xc, 0), el.angle, W, H.d, mid - Hh / 2, 90, []);
  }
  return out;
}
/* a camera's or a wavefront sensor's body (parts/ccd.js ccdBody) as the trace meets it: six plates, a closed box behind the
   face its light is read on, turned, tipped and rolled with it. Light that misses that face stops on them, from the front,
   the side or behind; the light the sensor reads meets the face first, and none of them. */
export function cameraHousingParts(doc) {
  const out = [], deg = Math.PI / 180;
  for (const el of doc.elements || []) {
    if (el.type !== 'ccd') continue;
    const [x0, x1, y0, y1, z0, z1] = ccdBody(el), xc = (x0 + x1) / 2, d = x1 - x0, w = y1 - y0, h = z1 - z0, z = el.z !== undefined ? el.z : 75;
    const turn = q => kinTurn({ tilt: el.angle, tip: el.tip, roll: el.roll }, q);
    // a plate by its middle, the way it faces, and the ways its length and its height run (each in the body's own frame)
    const plate = (k, mid, n, u, v, len, outer) => {
      const [X, Y, Z] = turn(mid), N = turn(n), U = turn(u), V = turn(v), flat = Math.hypot(N[0], N[1]) < 1e-9;
      const angle = (flat ? Math.atan2(-U[0], U[1]) : Math.atan2(N[1], N[0])) / deg, tip = Math.asin(Math.max(-1, Math.min(1, N[2]))) / deg, roll = flat ? 0 : Math.atan2(U[2], V[2]) / deg;
      out.push({ id: el.id + ':housing' + k, type: 'stop', name: el.name, bench: el.bench, x: el.x + X, y: el.y + Y, z: z + Z, angle, ...(Math.abs(tip) > 1e-9 ? { tip } : {}), ...(Math.abs(roll) > 1e-9 ? { roll } : {}),
        shape: 'wall', aperture: 0, outer, offset: 0, height: 0, sep: 0, pitch: 1, count: 2, side: 1, housing: el.id, wall: { len, holes: [] } });
    };
    const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], back = [-1, 0, 0];
    plate(0, [x1, 0, 0], X, Y, Z, w, h); plate(1, [x0, 0, 0], X, Y, Z, w, h);          // its front and its back
    plate(2, [xc, y0, 0], Y, back, Z, d, h); plate(3, [xc, y1, 0], Y, back, Z, d, h);      // its sides
    plate(4, [xc, 0, z0], Z, Y, back, w, d); plate(5, [xc, 0, z1], Z, Y, back, w, d);      // its bottom and its top
  }
  return out;
}
