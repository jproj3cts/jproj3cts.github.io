/* An amplified photodetector's housing (a free-space Photodetector; a bare Photodiode has none): a closed box round
   the diode (standing upright: it does not take the detector's own tip or roll), of typical figures for an amplified detector (mm): 50 across, 70 tall, 22 deep behind the diode's face,
   the diode's centre 20 below its top, behind a bore 25.4 across (an SM1 lens tube's thread round it). The trace meets it as it meets a covered Box's walls (core/boxes.js): seven
   stops (the front in two), each a plate with shape 'wall', the front one open over the bore (or the diode, if that is wider), so light
   that misses the bore stops on the housing and what passes it meets the diode as a bare one would. Not parts of the bench: made for each trace from the detector's record. */
export const DET_HOUSING = { w: 50, h: 70, d: 22, top: 20, front: 0.3, bore: 12.7 };
export const detHoused = el => el.type === 'detector' && !el.diode && !el.mmw && (!!el.qpd || !(el.length > 2 * DET_HOUSING.bore));   // (a diode wider than the bore is a bare large-area one; a QPD is always in its housing)
// its outputs' BNC jacks, [back from the face, across, up from the diode's centre, on the back]: a photodetector's one on its
// top; a QPD's three in a row across its back, X, Y and the sum (QPD_CH in engines/fibre-face.js). Its power socket on its top
export const detJacks = el => { const H = DET_HOUSING, x0 = H.front - H.d; return el.qpd ? [[x0, 15, -12, 1], [x0, 0, -12, 1], [x0, -15, -12, 1]] : [[x0 + 9, 11, H.top, 0]]; };
export const detPowerJack = el => { const x0 = DET_HOUSING.front - DET_HOUSING.d; return el.qpd ? [x0 + 11, 0] : [x0 + 9, -12]; };
/* a bare photodiode's own housing: the can in a black threaded barrel, its face 1.2 mm proud of the diode's, a BNC out of its
   back; the SM05 thread (Ø13.6) for a diode up to 8.4 mm across, else SM1 (Ø26.3), or wider for a diode wider still (mm) */
export const diodeBarrel = el => { const L = (el.length || 1) / 2, sm05 = L <= 4.2; return { sm05, r: sm05 ? 6.8 : Math.max(13.14, L + 1.6), x0: -11, x1: 1.2 }; };
export function detHousingParts(doc) {
  const out = [], H = DET_HOUSING;
  for (const el of doc.elements || []) {
    if (!detHoused(el)) continue;
    const a = el.angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), z = el.z !== undefined ? el.z : 75;
    // (u along the way the face points, v across it)
    const at = (u, v) => ({ x: el.x + c * u - s * v, y: el.y + s * u + c * v });
    const mid = z + H.top - H.h / 2, xc = H.front - H.d / 2;
    const part = (k, pos, angle, len, outer, zz, tip, holes) => out.push({ id: el.id + ':housing' + k, type: 'stop', name: el.name, bench: el.bench, ...pos, angle, z: zz,
      ...(tip ? { tip } : {}), shape: 'wall', aperture: 0, outer, offset: 0, height: 0, sep: 0, pitch: 1, count: 2, side: 1,
      housing: el.id, wall: { len, holes } });
    // the front in two: round the bore, centred on it (so a beam down the bore meets it square on, and its field stays
    // round), and the rest of it below
    part(0, at(H.front, 0), el.angle, H.w, 2 * H.top, z, 0, [[0, 0, Math.max(H.bore, el.length / 2)]]);
    part(6, at(H.front, 0), el.angle, H.w, H.h - 2 * H.top, z - H.h / 2, 0, []);
    part(1, at(H.front - H.d, 0), el.angle, H.w, H.h, mid, 0, []);                                          // the back
    part(2, at(xc, -H.w / 2), el.angle + 90, H.d, H.h, mid, 0, []);                                         // the sides
    part(3, at(xc, H.w / 2), el.angle + 90, H.d, H.h, mid, 0, []);
    part(4, at(xc, 0), el.angle, H.d, H.w, mid + H.h / 2, 90, []);                                           // its top and bottom
    part(5, at(xc, 0), el.angle, H.d, H.w, mid - H.h / 2, 90, []);
  }
  return out;
}
