import { isLedChip, ledPieces } from './led-chip.js';
import { kinTurn } from './holders.js';
import { laserHoused, laserModule, laserPieces, laserStand } from './laser-housing.js';
import { blockPieces } from './part-solids.js';
import { meshEncode } from './stl.js';

/* The housing of a Faraday rotator, and of an isolator (a rotator between its two polarisers): the magnet round its crystal, a black tube (mm), its bore the aperture and its outside the outer
   diameter, `tube` long. The trace meets it as it meets any opaque solid (its ends, its bore and its barrel are the
   tube's own triangles): not a part of the bench, made for each trace from the part's record. */
export const isHoused = el => el.type === 'faraday' || el.type === 'isolator';
export const rotatorLength = el => el.tube > 0 ? el.tube : Math.max(8, 0.7 * el.length);          // (tube: as long as it is set; one from an older file goes by its aperture)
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
    const k = el.length + ',' + rotatorOD(el) + ',' + rotatorLength(el); let mesh = tubes.get(k);
    if (!mesh) { if (tubes.size > 64) tubes.clear(); tubes.set(k, mesh = meshEncode(rotatorTube(el), 'housing')); }
    out.push({ id: el.id + ':housing', type: 'stl', name: el.name, bench: el.bench, x: el.x, y: el.y, angle: el.angle, ...(el.z !== undefined ? { z: el.z } : {}), tip: el.tip || 0, roll: el.roll || 0, scale: 1, mesh, housing: el.id });
  }
  return out;
}
/* a laser's housing and the posts under it (core/laser-housing.js), one opaque solid for the trace, met in the same way. A
   plain module too where it stands in its holder, whose clamp is solid already. One in no holder is where light starts and
   no more: a bench sketched without mounts may have it inside a cavity, or against another part. An LED's package is met
   so too (core/led-chip.js), in a holder or not. */
const lasers = new Map();
export function laserHousingParts(doc) {
  const out = []; let held = null;
  for (const el of doc.elements || []) {
    const led = isLedChip(el), own = led || laserHoused(el);
    if (!own) {
      if (!el.group || !laserModule(el)) continue;
      if (!held) held = new Set(doc.elements.filter(e => e.stock && e.group).map(e => e.bench + '|' + e.group));
      if (!held.has(el.bench + '|' + el.group)) continue;
    }
    const z = el.z !== undefined ? el.z : 75, k = JSON.stringify([el.body, el.bodyL, el.bodyW, el.bodyH, el.bodyB, el.width, z, !!(el.tip || el.roll), led ? el.lampD : 0]);
    let M = lasers.get(k);
    if (!M) {
      const S = own && !led ? laserStand(el, z) : null, Ts = (led ? ledPieces(el) : laserPieces(el)).concat(S || []).map(p => p.T), T = new Float32Array(Ts.reduce((a, t) => a + t.length, 0));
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
/* a beam block's own solids (core/part-solids.js blockPieces), one opaque solid for the trace: it has no other surface, so
   what the solid stops is told as the block's */
const beamBlocks = new Map();
export function beamBlockParts(doc) {
  const out = [];
  for (const el of doc.elements || []) {
    if (el.type !== 'block') continue;
    const k = [el.length, el.height, el.depth].join(); let M = beamBlocks.get(k);
    if (!M) {
      const Ts = Object.values(blockPieces(el)), T = new Float32Array(Ts.reduce((a, t) => a + t.length, 0));
      let n = 0; for (const t of Ts) { T.set(t, n); n += t.length; }
      let lo = Infinity, hi = -Infinity; for (let i = 2; i < T.length; i += 3) { lo = Math.min(lo, T[i]); hi = Math.max(hi, T[i]); }
      const up = (lo + hi) / 2; for (let i = 2; i < T.length; i += 3) T[i] -= up;        // (a mesh is kept about its bounding box's middle)
      if (beamBlocks.size > 64) beamBlocks.clear();
      beamBlocks.set(k, M = { up, mesh: meshEncode(T, 'beam block') });
    }
    const [x, y, h] = kinTurn({ tilt: el.angle, tip: el.tip, roll: el.roll }, [0, 0, M.up]);
    out.push({ id: el.id, type: 'stl', name: el.name, bench: el.bench, x: el.x + x, y: el.y + y, angle: el.angle, z: (el.z !== undefined ? el.z : 75) + h, tip: el.tip || 0, roll: el.roll || 0, scale: 1, mesh: M.mesh });
  }
  return out;
}
