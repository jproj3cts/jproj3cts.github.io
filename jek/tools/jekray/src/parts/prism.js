import { num } from '../core/maths.js';
import { PRISM_SHAPES, nextName, normCoat, normMat } from '../state/project.js';
import { normPartMake } from '../core/part-make.js';
import { normLenslets, tileDepth, tileOf } from '../core/lenslets.js';

/* Prism: A glass prism or window. */
/* a window's wedge, degrees: 20 at most, and no more than its glass is thick enough for (its faces a tenth of its thickness
   apart at the thin edge) */
export function wedgeHeld(e) {
  const most = Math.min(20, Math.atan(1.8 * Math.max(0.1, num(e.thickness, 5)) / Math.max(0.1, num(e.size, 20))) * 180 / Math.PI);
  return Math.max(-most, Math.min(most, num(e.wedge, 0)));
}
export const PRISM = {
  type: 'prism', label: 'Prism',
  picker: [{ key: 'prism', short: 'Prism' }, { key: 'sampler', short: 'Beam sampler', long: 'Beam sampler (a wedged window: its bare face takes off a few percent of a beam)' },
    { key: 'mla', short: 'Microlens array', long: 'Microlens array (a plate whose front face is small lenses side by side)' }],
  keys: ['prism', 'sampler', 'mla'],
  // (a sampler: uncoated in front, anti-reflection coated behind, half a degree of wedge between, as catalogue ones are)
  make: (x, y, kind) => kind === 'sampler' ? { type: 'prism', name: nextName('Beam sampler'), x, y, angle: 135, shape: 'window', sampler: true, size: 25.4, thickness: 5, wedge: 0.5, material: { glass: 'Fused silica' }, coat: { mode: 'bare' }, coatBack: { mode: 'ar', R: 0.5 } }
    : kind === 'mla' ? { type: 'prism', name: nextName('Microlens array'), x, y, angle: 180, shape: 'window', size: 12, thickness: 1.2, material: { glass: 'Fused silica' }, coat: { mode: 'ar', R: 0.5 }, lenslets: { pitch: 0.3, R: 7, k: 0 } } : ({ type: 'prism', name: nextName('Prism'), x, y, shape: 'right', size: 25.4, material: { glass: 'N-BK7' } }),
  norm(e, base) {
    // a polygon's corners kept: 3 to 16 finite x, y pairs, else a small triangle
    const polyCorners = v => {
      const P = Array.isArray(v) ? v.filter(p => Array.isArray(p) && p.length >= 2 && isFinite(p[0]) && isFinite(p[1])).slice(0, 16).map(p => [+p[0], +p[1]]) : [];
      if (P.length < 3) return [[-10, -10], [10, -10], [0, 10]];
      // counter-clockwise, as every prism's faces are taken: corners given clockwise (the glass on the other side of
      // each face, so it drew right and traced inside out) are turned round, from the same first corner
      let A = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; A += a[0] * b[1] - b[0] * a[1]; }
      return A < 0 ? [P[0], ...P.slice(1).reverse()] : P;
    };
    const L = e.shape === 'window' && e.lenslets ? normLenslets(e.lenslets) : null;
    return Object.assign(base, {
      shape: PRISM_SHAPES[e.shape] ? e.shape : 'right',
      // a polygon's corners (mm, about its middle; 3 to 16), and the faces silvered (their indices from the first corner)
      ...(e.shape === 'polygon' ? { verts: polyCorners(e.verts) } : {}),
      ...(Array.isArray(e.mirrored) ? { mirrored: [...new Set(e.mirrored.map(Math.round).filter(i => i >= 0 && i < 16))].sort((a, b) => a - b) } : {}),
      size: Math.max(0.1, num(e.size, 20)),
      // (under a face of lenslets, no thinner than they are deep)
      thickness: Math.max(0.1, num(e.thickness, 5), L && L.R > 0 ? 1.2 * -tileDepth(tileOf(L, -1)) : 0),
      material: normMat(e.material),
      coat: normCoat(e.coat),
      source: typeof e.source === 'string' ? e.source : undefined,
      // a window's wedge: degrees between its two faces, the back one turned (thicker towards the side the front faces left of);
      // a coating of its back face's own (left out: coat, as every face's)
      ...(e.shape === 'window' && num(e.wedge, 0) ? { wedge: wedgeHeld(e) } : {}),
      ...(e.shape === 'window' && e.coatBack && typeof e.coatBack === 'object' ? { coatBack: normCoat(e.coatBack) } : {}),
      // a beam sampler: what its front face reflects is followed, however weak
      ...(e.shape === 'window' && e.sampler === true ? { sampler: true } : {}),
      // a microlens array: a window whose front face is lenslets on square cells (core/lenslets.js)
      ...(L ? { lenslets: L } : {}),
      // a window's: what it is made to (core/part-make.js), its two faces
      ...(e.shape === 'window' && e.make ? { make: normPartMake(e.make, 2) } : {}),
    });
  },
  zHalf: el => el.size / 2,
  zSquare: true,
  guide: {
    what: 'A glass prism or window.',
    angle: 'rotates the prism about its centre; check the result on the bench.',
    fields: { shape: 'one of the prism shapes below. The equilateral prism\'s apex points along +x at angle 0, so a beam along +x meets the apex; a pentaprism or Pellin–Broca prism takes light in along +x through its first face.', size: 'mm (a pentaprism\'s or Pellin–Broca\'s first face; ignored for a polygon).', thickness: 'mm (for a window).',
      verts: 'a polygon\'s corners, [[x, y], ...] in mm, 3 to 16, in order round it.', mirrored: 'the faces silvered, by index from the first corner\'s face (a pentaprism\'s two are by default).',
      material: 'e.g. {"glass": "N-BK7"}.', coat: 'coating on its faces.', wedge: 'degrees, a window only: the angle between its two faces (its back one turned); 0 when left out.', coatBack: 'a window only: a coating of its back face\u2019s own, the one facing away from angle; left out, as coat.', sampler: 'true, a window only: a beam sampler. Its front face\u2019s reflection (the face towards angle) is always followed; without it a window\u2019s weak reflections are followed only with the bench\u2019s ghosts on.', lenslets: 'a window only: a microlens array. { pitch (mm), R (mm: each lenslet\u2019s radius, over 0 a bump, under it a dimple), k (its conic) }: its front face, the one towards angle, is the same small lens over and over on square cells with no gap between them. An array on its own keeps a Gaussian beam as one beam: use rays or the diffracted field to see its spots.', make: 'optional, a window only: what it is made to, as a lens\u2019s "make" (its two faces).' },
  },
};
