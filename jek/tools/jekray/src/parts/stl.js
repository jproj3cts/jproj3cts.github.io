import { clamp } from '../../../shared/core/limits.js';
import { num } from '../core/maths.js';
import { normMat } from '../state/project.js';
import { STL_UNITS, stlMeshNorm } from '../core/stl.js';

/* STL object: An STL object: an opaque shape brought in from a .stl or STEP (.step, .stp) file (a mount, a housing, a baffle), every ray that meets it stopped where it lands, as a beam block. Its triangles ("mesh") are written by JEKray when the person imports the file; you cannot write one, so leave STL objects out of the file and tell the person to bring theirs in with Open ▾ → Import an object (.stl, .step), or drop the file on the bench. */
const stlSrc = s => (s && typeof s === 'object' && typeof s.id === 'string' && /^[0-9a-f]{32}$/.test(s.id)
  ? Object.assign({ id: s.id, v: Math.max(1, Math.floor(num(Number(s.v), 1))), name: String(s.name || '').slice(0, 200) }, s.as === 'parts' || s.as === 'one' ? { as: s.as, part: Math.max(0, Math.floor(num(Number(s.part), 0))) } : {})
  : undefined);
export const STL = {
  type: 'stl', label: 'STL object',
  norm(e, base) {
    const M = e.mesh && typeof e.mesh === 'object' && typeof e.mesh.data === 'string' && /^[A-Za-z0-9+/=]*$/.test(e.mesh.data) ? e.mesh : null;
    // a part modelled in the 3D view's old Model tools (up to 1.x) kept how it was made ("model") beside its triangles,
    // centred on them as any STL object's, in mm: it comes in as the fixed object its triangles make, where it stood
    const units = e.model ? 'mm' : Object.prototype.hasOwnProperty.call(STL_UNITS, e.units) ? e.units : e.units === 'other' ? 'other' : 'mm';
    const mesh = M ? stlMeshNorm(M) : null;
    if (mesh && e.model && (!mesh.file || mesh.file === 'model')) mesh.file = 'a part modelled in JEKray';
    return Object.assign(base, {
      mesh,
      units, scale: units === 'other' ? clamp(num(e.scale, 1), 1e-6, 1e6) : STL_UNITS[units],
      colour: /^#[0-9a-fA-F]{6}$/.test(e.colour) ? e.colour : '#8a8f96',
      // what it is made of: none, opaque (every ray that meets it stops); a glass or plastic, clear (its faces refract)
      ...(e.material && typeof e.material === 'object' && !e.stock ? { material: normMat(e.material) } : {}),
      // where its shape came from in the person's cloud folders (io/my-files.js): the file, the version taken, and for
      // a STEP file whether it came in as one object or as its parts, and which part
      src: stlSrc(e.src),
      // a piece of a stock holder (core/holders.js): made by JEKray to its optic's size, and made again when that changes
      stock: e.stock && typeof e.stock === 'object' && /^(ring|platform|vee|post|plate)$/.test(e.stock.kind) && /^(mount|front|ring|lock|adapter|stud|knobs|knob2|post|base|screw|sink)$/.test(e.stock.piece)
        ? (S => { const f = v => typeof v === 'number' && isFinite(v), v3 = a => Array.isArray(a) && a.length === 3 && a.every(f);
          return Object.assign({ kind: S.kind, style: /^(kin|turn|post)$/.test(S.style) ? S.style : 'fixed', piece: S.piece, key: String(S.key || '').slice(0, 24) }, f(S.dz) ? { dz: S.dz } : {},
            Array.isArray(S.at) && S.at.length === 2 && S.at.every(f) ? { at: [S.at[0], S.at[1]] } : {},
            f(S.ride) ? Object.assign({ ride: S.ride }, f(S.side) ? { side: S.side } : {}, f(S.rise) ? { rise: S.rise } : {}) : {},
            // an adjuster: where its tip rests on the moving plate, from the ball; the mount: the ball, and how its adjusters stand
            v3(S.adj) ? Object.assign({ adj: S.adj.slice() }, S.up ? { up: true } : {}) : {}, v3(S.pivot) ? { pivot: S.pivot.slice() } : {}, f(S.turn) && S.turn ? { turn: ((Math.round(S.turn / 90) * 90 % 360) + 360) % 360 } : {},
            // where the post stands in the holder's frame, how far up and down the optic goes on it, the post's and its holder's lengths; the pieces that stay on the table, and their height
            Array.isArray(S.axis) && S.axis.length === 2 && S.axis.every(f) ? { axis: S.axis.slice() } : {}, Array.isArray(S.reach) && S.reach.length === 2 && S.reach.every(f) ? { reach: S.reach.slice() } : {},
            f(S.len) && S.len > 0 ? { len: S.len } : {}, f(S.hold) && S.hold > 0 ? { hold: S.hold } : {}, S.unit ? Object.assign({ unit: true }, f(S.zabs) ? { zabs: S.zabs } : {}) : {},
            S.pose && typeof S.pose === 'object' ? { pose: { tilt: f(S.pose.tilt) ? S.pose.tilt : 0, tip: f(S.pose.tip) ? S.pose.tip : 0, roll: f(S.pose.roll) ? S.pose.roll : 0 } } : {}); })(e.stock) : undefined,
    });
  },
  guide: {
    what: 'An STL object: a shape brought in from a .stl or STEP (.step, .stp) file (a mount, a housing, a baffle), opaque, every ray that meets it stopped where it lands, as a beam block; or, with a material, a clear solid (a light pipe, a moulded lens), its faces refracting as any glass\u2019s.',
    how: 'Its triangles ("mesh") are written by JEKray when the person imports the file (a STEP file\u2019s solids are tessellated by OpenCascade, as one object or one for each part, grouped); you cannot write one, so leave STL objects out of the file and tell the person to bring theirs in with Open \u25be \u2192 Import an object (.stl, .step), or drop the file on the bench.',
    angle: 'the way the object\u2019s own +x (as in its file) points; its tip and roll turn it as any part\u2019s.',
    fields: { mesh: 'its triangles, written by the tool when a .stl file is imported: leave it out.', units: 'the file\u2019s units: "mm", "cm", "m", "in", or "other" with "scale" (a STEP file\u2019s own, as it declares them).', scale: 'mm per unit of the file, with "units": "other".', colour: '"#rrggbb": how it is drawn.', material: 'optional, what it is made of, e.g. {"glass": "PMMA"} (a printed light pipe, a moulded lens): clear, rays refracting at its faces, reflecting inside and absorbed as in any glass, in 3D; left out, it is opaque.', src: 'where its shape came from in the person\u2019s cloud files, written by JEKray when one is imported from there: leave it out.', stock: 'set by JEKray on a piece of a stock holder (an optic\u2019s panel, Holder): leave it out.' },
  },
};
