import { PEL_RING, isPellicle, ringR } from './pellicle.js';
import { lensStacks, lensSurfaces, polyVerts, rawSag } from './geometry.js';
import { crystalGeom, elementSurfaces } from './stl.js';
import { stopBlades } from './mask.js';
import { srcBody } from '../state/elements.js';
import { PDVA, isPdva, pdvaPlace } from './pd-model.js';
import { DET_HOUSING, detBox, detHoused, detHeight, detWidth, pairBore } from './det-housing.js';
import { isPair } from './det-pair.js';
import { laserHoused, laserPieces } from './laser-housing.js';
import { rotatorTube } from './rotator-housing.js';
import { SPEC_L, SPEC_W } from '../parts/spectrometer.js';
import { arrDepth, ccdBody, ccdHeight, ccdWidth } from '../parts/ccd.js';
import { ffSag } from './freeform.js';
import { tileSag } from './lenslets.js';

/* ---------- Optics as solid bodies ----------
   A part's body as triangles in its own frame (x along its normal, y across the bench, z up), for drawing it on the
   bench as it is seen from above (core/topview.js): the same body the 3D view shows. The light never meets these
   triangles; it meets the part's surfaces (core/stl.js elementSurfaces). Pure: no page. */

/* a surface's depth at a point of its face (y across, z up), its freeform terms and off-axis cut included */
export const solidSag = s => (y, z) => (s.z || 0) + (s.tile ? tileSag(s.tile, y, z) : 0) + rawSag(s, Math.hypot(y + (s.y0 || 0), z)) - (s.y0 ? s.sag0 : 0) + (s.FL ? ffSag(s.FL, z, y + (s.y0 || 0)) - (s.y0 ? ffSag(s.FL, 0, s.y0) : 0) : 0);

/* how thick a mirror's body is drawn for its width (the 3D view's too): a quarter of it, 2 to 10 mm */
export const mirrorThick = L => Math.max(2, Math.min(10, L * 0.25));

/* A plate with a shaped face: x = sag(y, z) over a disc of half-width a (up: an ellipse's half-height over its
   half-width; square: a square; hole: the radius of a hole through its middle), closed by a flat back at x = back.
   Returns its triangles, 9 numbers each: { T: all of it, F: the face alone } */
export function sagSolidTris(sag, a, back, opt) {
  opt = opt || {};
  const nr = 8, nt = 64, up = opt.up || 1, r0 = Math.min(0.98, Math.max(0, (opt.hole || 0) / a));
  const at = (r, j) => {
    const th = 2 * Math.PI * (j % nt) / nt; let c = Math.cos(th), s = Math.sin(th);
    if (opt.square) { const m = Math.max(Math.abs(c), Math.abs(s)); c /= m; s /= m; }
    return [r * a * c, r * a * s * up];
  };
  const F = [], R = [];
  const face = (i, j) => { const [y, z] = at(r0 + (1 - r0) * i / nr, j); return [sag(y, z), y, z]; };
  const rear = (i, j) => { const [y, z] = at(i ? 1 : r0, j); return [back, y, z]; };
  const quad = (out, p, q, r, s) => out.push(...p, ...q, ...r, ...p, ...r, ...s);
  for (let j = 0; j < nt; j++) {
    for (let i = 0; i < nr; i++) quad(F, face(i, j), face(i + 1, j), face(i + 1, j + 1), face(i, j + 1));
    quad(R, rear(0, j), rear(0, j + 1), rear(1, j + 1), rear(1, j));                // the back
    quad(R, face(nr, j), rear(1, j), rear(1, j + 1), face(nr, j + 1));              // the rim
    if (r0 > 0) quad(R, face(0, j), face(0, j + 1), rear(0, j + 1), rear(0, j));    // the wall of the hole
  }
  return { T: Float32Array.from(F.concat(R)), F: Float32Array.from(F) };
}

/* a mirror's body: its face as the light meets it (s, its surface), its glass behind */
export function mirrorSolid(el, s) {
  // (a pellicle: its ring)
  if (isPellicle(el)) return Object.assign(sagSolidTris(() => 0, ringR(el), -PEL_RING.d, { hole: s.semi }), { back: -PEL_RING.d });
  const sg = solidSag(s);
  let lo = sg(0, 0); for (let j = 0; j < 32; j++) lo = Math.min(lo, sg(s.semi * Math.cos(j * Math.PI / 16), s.semi * Math.sin(j * Math.PI / 16)));
  return Object.assign(sagSolidTris(sg, s.semi, lo - mirrorThick(el.length), { up: s.zr > 0 ? s.zr / s.semi : 1, hole: s.hole || 0 }), { back: lo - mirrorThick(el.length) });
}

/* ---------- the simple shapes the bodies are made of ---------- */
const quadT = (out, p, q, r, s) => out.push(...p, ...q, ...r, ...p, ...r, ...s);
/* a round bar along x: t long, radius r, its middle at x */
export function discTris(t, r, x = 0, n = 48) {
  const T = [], P = (xx, j) => [xx, r * Math.cos(2 * Math.PI * (j % n) / n), r * Math.sin(2 * Math.PI * (j % n) / n)], a = x - t / 2, b = x + t / 2;
  for (let j = 0; j < n; j++) { quadT(T, P(a, j), P(a, j + 1), P(b, j + 1), P(b, j)); T.push(a, 0, 0, ...P(a, j + 1), ...P(a, j), b, 0, 0, ...P(b, j), ...P(b, j + 1)); }
  return Float32Array.from(T);
}
export function boxTris(x0, x1, y0, y1, z0, z1) {
  const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], T = [];
  for (const [a, b, c, d] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) quadT(T, v[a], v[b], v[c], v[d]);
  return Float32Array.from(T);
}
/* a beam block's solids, about the middle of its blades: the stack of blades (depth along the light, length across it,
   height up), a plate over it and one under it, the two rivets that hold them and the screw that goes down into its post */
export function blockPieces(el) {
  const X = el.depth / 2, Y = el.length / 2, Z = el.height / 2, t = 1.2, r = Math.min(3, 0.2 * X + 0.6), up = (R, z0, z1, y) => { const T = discTris(z1 - z0, R, (z0 + z1) / 2); for (let i = 0; i < T.length; i += 3) { const a = T[i]; T[i] = T[i + 1]; T[i + 1] = T[i + 2] + y; T[i + 2] = a; } return T; };
  const join = (...L) => { const T = new Float32Array(L.reduce((n, q) => n + q.length, 0)); let o = 0; for (const q of L) { T.set(q, o); o += q.length; } return T; };
  const plate = z => boxTris(-X - 1.5, X + 1.5, -Y - 3, Y + 3, z, z + t);
  const y1 = 0.86 * Y, x1 = X - Math.min(2, 0.2 * X);      // (the blades' own steel shows at the stack's ends, a little behind its face)
  return { blades: boxTris(-X, X, -y1, y1, -Z, Z), ends: join(boxTris(-x1, x1, -Y, -y1, -Z, Z), boxTris(-x1, x1, y1, Y, -Z, Z)), plates: join(plate(Z), plate(-Z - t)), rivets: join(up(r, Z + t, Z + t + 0.6, 0.55 * Y), up(r, Z + t, Z + t + 0.6, -0.55 * Y)), screw: up(Math.min(4.5, 0.8 * X), Z + t, Z + t + 4, 0) };
}
/* an outline on the bench ([x, y] corners) stood up: hz tall, about the beam's height */
export function uprightTris(verts, hz) {
  const T = [], n = verts.length, h = hz / 2, cx = verts.reduce((a, p) => a + p[0], 0) / n, cy = verts.reduce((a, p) => a + p[1], 0) / n;
  for (let i = 0; i < n; i++) {
    const p = verts[i], q = verts[(i + 1) % n];
    quadT(T, [p[0], p[1], -h], [q[0], q[1], -h], [q[0], q[1], h], [p[0], p[1], h]);
    T.push(cx, cy, h, p[0], p[1], h, q[0], q[1], h, cx, cy, -h, q[0], q[1], -h, p[0], p[1], -h);
  }
  return Float32Array.from(T);
}
/* a profile ([x, r] points) turned about the x axis */
export function latheTris(prof, n = 48) {
  const T = [], P = (k, j) => { const r = Math.max(0, prof[k][1]), a = 2 * Math.PI * (j % n) / n; return [prof[k][0], r * Math.cos(a), r * Math.sin(a)]; };
  for (let k = 0; k + 1 < prof.length; k++) for (let j = 0; j < n; j++) quadT(T, P(k, j), P(k + 1, j), P(k + 1, j + 1), P(k, j + 1));
  return Float32Array.from(T);
}

/* a stop's plate, a disc b in radius and t thick, between lo and hi across it: the whole of that strip, or (h) only what
   is over and under an opening h either side of the middle */
function plateStrip(lo, hi, b, t, h = 0) {
  const T = [], n = Math.max(1, Math.ceil(24 * (hi - lo) / b)), up = y => Math.sqrt(Math.max(0, b * b - y * y));
  for (const [f, g] of h ? [[() => h, y => Math.max(h, up(y))], [y => Math.min(-h, -up(y)), () => -h]] : [[y => -up(y), up]]) {
    const P = (x, y, w) => [x, y, w(y)];
    for (let i = 0; i < n; i++) {
      const p = lo + (hi - lo) * i / n, q = lo + (hi - lo) * (i + 1) / n;
      quadT(T, P(t / 2, p, f), P(t / 2, q, f), P(t / 2, q, g), P(t / 2, p, g)); quadT(T, P(-t / 2, p, f), P(-t / 2, p, g), P(-t / 2, q, g), P(-t / 2, q, f));
      quadT(T, P(-t / 2, p, g), P(t / 2, p, g), P(t / 2, q, g), P(-t / 2, q, g)); quadT(T, P(-t / 2, p, f), P(-t / 2, q, f), P(t / 2, q, f), P(t / 2, p, f));
    }
    quadT(T, P(-t / 2, lo, f), P(t / 2, lo, f), P(t / 2, lo, g), P(-t / 2, lo, g)); quadT(T, P(-t / 2, hi, f), P(-t / 2, hi, g), P(t / 2, hi, g), P(t / 2, hi, f));
  }
  return Float32Array.from(T);
}

/* A free-space part's body, as the 3D view shows it: its pieces, each { T: triangles, c: its colour ('#rrggbb'; null:
   the part's own, asked of the page), glass: see-through }. null for a part with no body to draw (a link plane, a
   particle) or one drawn its own way (a mirror: mirrorSolid; an imported body: its mesh). */
export function partSolids(el) {
  const L = (el.length || 10) / 2, piece = (T, c, glass) => ({ T, c, glass: !!glass });
  switch (el.type) {
    case 'waveplate': return [piece(discTris(1.5, L), '#73b9ca', true)];
    case 'polariser': return [piece(discTris(2.5, L), '#b79bff', true)];
    case 'filter': return [piece(discTris(2, L), null, true)];
    case 'mask': return [piece(discTris(1.5, L), '#d8b35a', true)];
    case 'gain': return [piece(discTris(4, L), '#ff6a3d', true)];
    case 'faraday': case 'isolator': return [piece(rotatorTube(el), '#ff9f6b')];
    case 'block': { const B = blockPieces(el); return [piece(B.blades, '#17191b'), piece(B.ends, '#8d9296'), piece(B.plates, '#3a4147'), piece(B.rivets, '#c4c8cc'), piece(B.screw, '#22262a')]; }
    case 'stop': {
      const b = el.outer / 2;
      if (el.shape === 'round') return [piece(sagSolidTris(() => 0.75, b, -0.75, { hole: Math.min(b * 0.98, el.aperture / 2) }).T, '#3a4147')];
      if (el.shape === 'disc') { const T = discTris(1.5, el.aperture / 2); for (let i = 1; i < T.length; i += 3) T[i] += el.offset; return [piece(T, '#3a4147')]; }
      // (a disc of its outer size, as the trace has it: what is left of it beside its openings, and over and under ones of a height)
      const bl = stopBlades(el).sort((p, q) => p[0] - q[0]), hz = el.shape !== 'knife' && el.height > 0 ? el.height / 2 : 0, out = bl.map(([lo, hi]) => piece(plateStrip(lo, hi, b, 1.5), '#3a4147'));
      if (hz && hz < b) { let y = -b; for (const [lo, hi] of [...bl, [b, b]]) { if (lo > y + 1e-6) out.push(piece(plateStrip(y, lo, b, 1.5, hz), '#3a4147')); y = Math.max(y, hi); } }
      return out;
    }
    case 'screen': {
      const [s] = elementSurfaces(el), sg = solidSag(s);
      return [piece(sagSolidTris(sg, s.semi, Math.min(sg(0, 0), sg(s.semi, s.semi)) - 1.5, { square: true }).T, '#ffb347', !el.absorb && !el.phosphor)];
    }
    case 'grating': { const refl = el.mode === 'reflect'; return [piece(boxTris(refl ? -6 : -1.5, 0, -L, L, -L, L), refl ? '#b7a2e6' : '#c9a6ff', !refl)]; }
    case 'lens': {
      if (el.cyl) return null;
      const ss = lensSurfaces(el), stacks = lensStacks(ss), out = [];
      const prof = (S, rev) => { const rs = []; for (let k = 0; k <= 24; k++) rs.push(S.semi * k / 24); for (const r of S.edges) rs.push(r - 1e-6, r + 1e-6); rs.sort((p, q) => p - q); if (rev) rs.reverse(); return rs.map(r => [S.z + S.sag(r), r]); };
      for (let i = 0; i < stacks.length - 1; i++) {
        if (el.materials[stacks[i].last] && el.materials[stacks[i].last].glass === 'AIR') continue;
        out.push(piece(latheTris(prof(stacks[i], false).concat(prof(stacks[i + 1], true))), el.mmw ? '#f4f4ee' : '#73b9ca', true));
      }
      return out.length ? out : null;
    }
    case 'cube': { const a = el.size / 2; return [piece(boxTris(-a, a, -a, a, -a, a), '#73b9ca', true)]; }
    case 'prism': return [piece(uprightTris(polyVerts(el), el.size), '#73b9ca', true)];
    case 'crystal': { const G = crystalGeom(el); return [piece(uprightTris(G.outline, 2 * Math.max(...G.outline.map(p => Math.abs(p[1])))), '#b79bff', true)]; }
    case 'aom': return [piece(boxTris(-4, 4, -L, L, -L * 0.6, L * 0.6), '#9ad0ff', true), piece(boxTris(-3, 3, L, L + 3, -L * 0.6, L * 0.6), '#8fb8e0')];
    case 'eom': { const hz = Math.max(1.5, L * 0.5); return [piece(boxTris(-6, 6, -L, L, -hz, hz), '#c6a8ff', true), piece(boxTris(-6, 6, -L, L, hz, hz + 0.6), '#e8c547'), piece(boxTris(-6, 6, -L, L, -hz - 0.6, -hz), '#e8c547')]; }
    case 'cell': return [piece(discTris(el.cellLen, L), '#c79bff', true)];
    case 'nlc': { const H = el.nlLen / 2, hz = Math.max(0.5, L * 0.3); return [piece(boxTris(-H, H, -L, L, -hz, hz), '#78c8a0', true)]; }
    case 'detector': {
      // a PDVA-Si: its body, its front ring, its knob and its SMA, and the chip (the 3D view draws it from its CAD)
      if (isPdva(el)) {
        const B = detBox(el), put = T => { for (let i = 0; i < T.length; i += 3) { const p = pdvaPlace(el, T[i], T[i + 1], T[i + 2]); T[i] = p[0]; T[i + 1] = p[1]; T[i + 2] = p[2]; } return T; };
        // (cylinders in the housing's own frame: along y the knob, along x the SMA)
        const knob = discTris(6.5, 6), sma = discTris(8.7, 3.2, 0, 24);
        for (let i = 0; i < knob.length; i += 3) { const [t, a, b] = [knob[i], knob[i + 1], knob[i + 2]]; knob[i] = 5.4 + b; knob[i + 1] = 21.25 + t; knob[i + 2] = a - 9; }
        for (let i = 0; i < sma.length; i += 3) { sma[i] -= 31.9; sma[i + 1] -= 6; sma[i + 2] -= 8.5; }
        return [piece(boxTris(PDVA.back, PDVA.face, B.y0, B.y1, B.z0, B.z1), '#5c6670'), piece(discTris(PDVA.front - PDVA.face, PDVA.rim, (PDVA.front + PDVA.face) / 2), '#5c6670'),
          piece(put(knob), '#ffb347'), piece(put(sma), '#c9a859'), piece(boxTris(-0.4, 0, -el.length / 2, el.length / 2, -el.areaH / 2, el.areaH / 2), '#3f9a63')];
      }
      // an amplified one in its housing, the threaded ring of its mount on the front; a bare one in its small round mount
      if (detHoused(el)) { const D = DET_HOUSING, W = detWidth(el), lo = D.top - detHeight(el);
        // (a balanced one: a ring and a diode at each of its two bores)
        if (isPair(el)) return [piece(boxTris(D.front - D.d, D.front, -W / 2, W / 2, lo, D.top), '#2b3338'), ...[1, -1].flatMap(s => { const by = T => { for (let i = 1; i < T.length; i += 3) T[i] += s * el.sep / 2; return T; }; return [piece(by(discTris(3, pairBore(el) + 1.5, D.front + 1.5)), '#2b3338'), piece(by(discTris(0.4, Math.max(L, 0.5), -0.2)), '#3f9a63')]; })];
        return [piece(boxTris(D.front - D.d, D.front, -D.w / 2, D.w / 2, D.top - D.h, D.top), '#2b3338'), piece(discTris(3, 15, D.front + 1.5), '#2b3338'), piece(el.areaH > 0 ? boxTris(-0.4, 0, -L, L, -el.areaH / 2, el.areaH / 2) : discTris(0.4, Math.max(L, 0.5), -0.2), '#3f9a63')]; }
      const R = Math.max(9, L + 5);
      return [piece(discTris(14, R, -11), '#2b3338'), piece(discTris(4.6, 4.7, -1.7), '#c4ccd2'), piece(el.areaH > 0 ? boxTris(0, 0.4, -L, L, -el.areaH / 2, el.areaH / 2) : discTris(0.4, Math.max(L, 0.5), 0.2), '#3f9a63')];
    }
    case 'fibre': { const r = el.coll > 0 ? L + 2.5 : Math.max(L, 1.25), len = el.coll > 0 ? Math.max(el.coll * 1.4, 10) : 10; return [piece(discTris(len, r, -len / 2), '#cfd8dc')]; }
    case 'ccd': { const hw = ccdWidth(el) / 2, hz = ccdHeight(el) / 2, body = piece(boxTris(...ccdBody(el)), '#2b3338');      // its body, and in the front of it the chip, or a wavefront sensor's plate of lenslets
      return [body, arrDepth(el) ? piece(boxTris(-0.3, 0, -hw - 1, hw + 1, -hz - 1, hz + 1), '#73b9ca', true) : piece(boxTris(-0.3, 0, -hw, hw, -hz, hz), '#4a5a86')]; }
    case 'spectrometer': { const hw = SPEC_W / 2; return [piece(boxTris(-SPEC_L, 0, -hw, hw, -hw, hw), '#2b3338')]; }
    case 'source': { if (el.lamp || el.mmw || el.body === 'none') return null; if (laserHoused(el)) return laserPieces(el).map(p => piece(p.T, p.c)); const { L: len, hw } = srcBody(el); return [piece(discTris(len, hw, -len / 2), '#2b2622')]; }
  }
  return null;
}
