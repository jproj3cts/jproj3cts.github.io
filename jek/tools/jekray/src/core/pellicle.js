import { faceAmps } from '../../../shared/core/face-pol.js';

/* A thin sheet of a clear dielectric standing in air: a pellicle (a mirror part with film { n, um }, a nitrocellulose membrane
   some microns thick stretched over a ring) and RF's film beam splitter (film { n, t }, t in mm). Its two faces interfere, so it
   is met as a stack of the one layer with air behind it, by the thin-film model every coated face uses (face-pol.js): each
   polarisation's own amplitude and phase, both ways. Lossless.
   The bench has it as a plane, at the sheet's middle. Light passing takes the sheet's thickness in place of as much air, and
   light reflected turns back at a face half the thickness nearer: both come to the same phase, k t cos(angle), taken off here;
   so it is one sheet from either side, and what it reflects stands a quarter wave from what it passes, as a lossless one's must. */
export const isPellicle = el => !!(el && el.type === 'mirror' && el.film && el.film.um > 0);
export const filmT = film => (film.um > 0 ? film.um / 1000 : film.t);
export function filmAmps(film, ci, nm) {
  const d = filmT(film) * 1e6, F = faceAmps({ coat: { mode: 'stack', layers: [{ n: film.n, d }] } }, 1, 1, ci, nm);
  const p = 2 * Math.PI * d * ci / nm, c = Math.cos(p), s = Math.sin(p), off = a => [a[0] * c + a[1] * s, a[1] * c - a[0] * s];
  return { rs: off(F.rs), rp: off(F.rp), ts: off(F.ts), tp: off(F.tp), tir: false };
}
/* A pellicle's ring (mm): 4.8 deep behind the membrane, 4.75 wide round it. The trace meets its two faces, each a plate with
   the clear aperture through it (as core/det-housing.js has a housing's), standing as the pellicle does, tipped with it: light
   that misses the membrane stops on it, and a beam at an angle is cut by its far edge. */
export const PEL_RING = { d: 4.8, w: 4.75 };
export const ringR = el => el.length / 2 + PEL_RING.w;
export function pellicleRingParts(doc) {
  const out = [];
  for (const el of doc.elements || []) {
    if (!isPellicle(el)) continue;
    const a = el.angle * Math.PI / 180, t = (el.tip || 0) * Math.PI / 180, R = ringR(el);
    [0.05, PEL_RING.d].forEach((back, k) => out.push({ id: el.id + ':housing' + k, type: 'stop', name: el.name, bench: el.bench,
      x: el.x - back * Math.cos(a) * Math.cos(t), y: el.y - back * Math.sin(a) * Math.cos(t), z: (el.z !== undefined ? el.z : 75) - back * Math.sin(t),
      angle: el.angle, ...(el.tip ? { tip: el.tip } : {}), offset: 0, height: 0, sep: 0, pitch: 1, count: 2, side: 1, housing: el.id, outer: 2 * R,
      shape: 'wall', aperture: 0, wall: { len: 2 * R, round: R, holes: [[0, 0, el.length / 2]] } }));
  }
  return out;
}
