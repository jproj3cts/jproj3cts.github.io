import { kinTurn } from './holders.js';
import { laserHoused, laserPieces, laserStand } from './laser-housing.js';
import { aomCased, aomPieces } from './aom-case.js';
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
/* a laser's housing and the posts under it (core/laser-housing.js), or a modulator's (core/aom-case.js): one opaque
   solid for the trace, met in the same way. key: what its shape hangs on; pieces: makes them, in the part's frame */
const solidMeshes = new Map();
function housingSolid(el, key, pieces) {
  let M = solidMeshes.get(key);
  if (!M) {
    const Ts = pieces().map(p => p.T), T = new Float32Array(Ts.reduce((a, t) => a + t.length, 0));
    let n = 0; for (const t of Ts) { T.set(t, n); n += t.length; }
    // (a mesh is kept about its bounding box's middle: where that is from the part)
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < T.length; i++) { const a = i % 3; if (T[i] < lo[a]) lo[a] = T[i]; if (T[i] > hi[a]) hi[a] = T[i]; }
    const mid = lo.map((v, a) => (v + hi[a]) / 2);
    for (let i = 0; i < T.length; i++) T[i] -= mid[i % 3];
    if (solidMeshes.size > 64) solidMeshes.clear();
    solidMeshes.set(key, M = { mid, mesh: meshEncode(T, 'housing') });
  }
  const [x, y, h] = kinTurn({ tilt: el.angle, tip: el.tip, roll: el.roll }, M.mid);
  return { id: el.id + ':housing', type: 'stl', name: el.name, bench: el.bench, x: el.x + x, y: el.y + y, angle: el.angle, z: (el.z !== undefined ? el.z : 75) + h, tip: el.tip || 0, roll: el.roll || 0, scale: 1, mesh: M.mesh, housing: el.id };
}
export function solidHousingParts(doc) {
  const out = [];
  for (const el of doc.elements || []) {
    if (laserHoused(el)) { const z = el.z !== undefined ? el.z : 75; out.push(housingSolid(el, JSON.stringify([el.body, el.bodyL, el.bodyW, el.bodyH, el.bodyB, el.width, z, !!(el.tip || el.roll), !!el.ext]), () => laserPieces(el).concat(laserStand(el, z) || []))); }
    else if (aomCased(el)) out.push(housingSolid(el, JSON.stringify(['aom', el.length, el.bodyL, el.bodyW, el.bodyH]), () => aomPieces(el).filter(p => !p.inside)));
  }
  return out;
}
