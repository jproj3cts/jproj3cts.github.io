import { kinTurn } from './holders.js';
import { laserHoused, laserPieces, laserStand } from './laser-housing.js';
import { meshEncode } from './stl.js';

/* The housing of a Faraday rotator, and of an isolator (a rotator between its two polarisers): the magnet round its crystal, a black tube (mm), its bore the aperture and its outside the outer
   diameter, as long as its 3D model. The trace meets it as it meets any opaque solid (its ends, its bore and its barrel are the
   tube's own triangles): not a part of the bench, made for each trace from the part's record. */
export const isHoused = el => el.type === 'faraday' || el.type === 'isolator';
export const rotatorLength = el => Math.max(8, 0.7 * el.length);
export const rotatorOuter = length => Math.max(2 * length, length + 10);          // (one from an older file, or a new one: as thick a wall as the bore is wide across, at least 5)
/* (its wall never thinner than 1 mm, whatever a sweep makes of the aperture) */
export const rotatorOD = el => Math.max(el.outer || rotatorOuter(el.length), el.length + 2);
export function rotatorTube(el) {
  // (the bore's flats touch the aperture's circle, so no light inside it is stopped)
  const n = 96, x = rotatorLength(el) / 2, a = el.length / 2 / Math.cos(Math.PI / n), b = rotatorOD(el) / 2, T = [];
  const P = (X, r, j) => { const q = 2 * Math.PI * (j % n) / n; return [X, r * Math.cos(q), r * Math.sin(q)]; };
  const quad = (p, q, r, s) => T.push(...p, ...q, ...r, ...p, ...r, ...s);
  for (let j = 0; j < n; j++) {
    quad(P(-x, b, j), P(-x, b, j + 1), P(x, b, j + 1), P(x, b, j));
    quad(P(-x, a, j), P(x, a, j), P(x, a, j + 1), P(-x, a, j + 1));
    quad(P(x, a, j), P(x, b, j), P(x, b, j + 1), P(x, a, j + 1));
    quad(P(-x, a, j), P(-x, a, j + 1), P(-x, b, j + 1), P(-x, b, j));
  }
  return Float32Array.from(T);
}
const tubes = new Map();
export function rotatorHousingParts(doc) {
  const out = [];
  for (const el of doc.elements || []) {
    if (!isHoused(el)) continue;
    const k = el.length + ',' + rotatorOD(el); let mesh = tubes.get(k);
    if (!mesh) { if (tubes.size > 64) tubes.clear(); tubes.set(k, mesh = meshEncode(rotatorTube(el), 'housing')); }
    out.push({ id: el.id + ':housing', type: 'stl', name: el.name, bench: el.bench, x: el.x, y: el.y, angle: el.angle, ...(el.z !== undefined ? { z: el.z } : {}), tip: el.tip || 0, roll: el.roll || 0, scale: 1, mesh, housing: el.id });
  }
  return out;
}
/* a laser's housing and the posts under it (core/laser-housing.js), one opaque solid for the trace, met in the same way */
const lasers = new Map();
export function laserHousingParts(doc) {
  const out = [];
  for (const el of doc.elements || []) {
    if (!laserHoused(el)) continue;
    const z = el.z !== undefined ? el.z : 75, k = JSON.stringify([el.body, el.bodyL, el.bodyW, el.bodyH, el.bodyB, el.width, z, !!(el.tip || el.roll)]);
    let M = lasers.get(k);
    if (!M) {
      const S = laserStand(el, z), Ts = laserPieces(el).concat(S || []).map(p => p.T), T = new Float32Array(Ts.reduce((a, t) => a + t.length, 0));
      let n = 0; for (const t of Ts) { T.set(t, n); n += t.length; }
      // (a mesh is kept about its bounding box's middle: where that is from the source)
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < T.length; i++) { const a = i % 3; if (T[i] < lo[a]) lo[a] = T[i]; if (T[i] > hi[a]) hi[a] = T[i]; }
      const mid = lo.map((v, a) => (v + hi[a]) / 2);
      for (let i = 0; i < T.length; i++) T[i] -= mid[i % 3];
      if (lasers.size > 64) lasers.clear();
      lasers.set(k, M = { mid, mesh: meshEncode(T, 'laser housing') });
    }
    const [x, y, h] = kinTurn({ tilt: el.angle, tip: el.tip, roll: el.roll }, M.mid);
    out.push({ id: el.id + ':housing', type: 'stl', name: el.name, bench: el.bench, x: el.x + x, y: el.y + y, angle: el.angle, z: z + h, tip: el.tip || 0, roll: el.roll || 0, scale: 1, mesh: M.mesh, housing: el.id });
  }
  return out;
}
