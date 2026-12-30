import { deg } from '../core/maths.js';
import { asmCheck, normCond } from '../core/assembly.js';
import { normElement } from '../state/elements.js';
import { uid } from '../state/project.js';
import { zmxMaterial, zmxShape } from './zmx-import.js';

/* ==========================================================================
   .zmx files with mirrors, tilts and decentres, read as the parts they are
   The file's surfaces are walked in its own frame: each spacing along the current z, each coordinate break a decentre
   and a turn of the frame. So every surface has a place and a facing, and each run of glass becomes a lens, each mirror a
   mirror, on the bench where the file puts it: its y-z plane is the bench's. After an odd number of mirrors the light
   runs along the file's -z, so there a curvature reads with the other sign.
   ========================================================================== */
const isMirr = s => s.glass && /^MIRR/i.test(s.glass.name), isGls = s => s.glass && !isMirr(s);
const add3 = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dt3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lin3 = (F, v) => [0, 1, 2].map(i => F.X[i] * v[0] + F.Y[i] * v[1] + F.Z[i] * v[2]);
function brk(F, p, unit) {
  const [dx, dy, a, b, c] = [1, 2, 3, 4, 5].map(i => p[i] || 0), ca = Math.cos(a * deg), sa = Math.sin(a * deg), cb = Math.cos(b * deg), sb = Math.sin(b * deg), cc = Math.cos(c * deg), sc = Math.sin(c * deg);
  const Rx = [[1, 0, 0], [0, ca, -sa], [0, sa, ca]], Ry = [[cb, 0, sb], [0, 1, 0], [-sb, 0, cb]], Rz = [[cc, -sc, 0], [sc, cc, 0], [0, 0, 1]];
  const mul = (P, Q) => P.map(r => [0, 1, 2].map(j => r[0] * Q[0][j] + r[1] * Q[1][j] + r[2] * Q[2][j]));
  const move = G => ({ ...G, o: add3(add3(G.o, G.X, dx * unit), G.Y, dy * unit) });
  const turn = (G, M) => ({ o: G.o, X: lin3(G, M.map(r => r[0])), Y: lin3(G, M.map(r => r[1])), Z: lin3(G, M.map(r => r[2])) });
  // decentre, then turn about x, the new y and the new z; or, with its order flag set, the turns the other way round and then the decentre
  return p[6] ? move(turn(F, mul(mul(Rz, Ry), Rx))) : turn(move(F), mul(mul(Rx, Ry), Rz));
}
/* the surfaces with their places, the light's sense along z at each and what the light is in after it */
function walkZmx(Z) {
  const { surfs, unit } = Z, out = [];
  let F = { o: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }, g = 1, inside = null;
  for (let i = 1; i < surfs.length - 1; i++) {
    const s = surfs[i];
    if (s.type === 'COORDBRK') F = brk(F, s.parm, unit);
    else {
      const before = inside;
      if (!isMirr(s)) inside = isGls(s) ? s.glass : null;
      out.push({ s, F, g, before, after: inside, mirror: isMirr(s) });
      if (isMirr(s)) g = -g;
    }
    F = { ...F, o: add3(F.o, F.Z, isFinite(s.disz) ? s.disz * unit : 0) };
  }
  return out;
}
/* whether a file needs reading this way: more than one mirror, a mirror with a lens, or lenses turned or moved by coordinate
   breaks. A mirror inside glass that is not a lens's own back (a prism's face) is left to the reader of single parts. */
function foldedRuns(Z) {
  const W = walkZmx(Z), runs = [];
  for (let i = 0; i < W.length; i++) {
    const w = W[i];
    if (w.mirror && !w.before) { runs.push({ kind: 'mirror', at: [w] }); continue; }
    if (!w.after) { if (w.s.stop) runs.push({ kind: 'stop', at: [w] }); continue; }
    const at = [w];
    while (W[i].after && i + 1 < W.length) at.push(W[++i]);
    runs.push({ kind: 'lens', at });
  }
  const mir = runs.filter(r => r.kind === 'mirror').length, len = runs.filter(r => r.kind === 'lens'), inner = len.filter(r => r.at.some(w => w.mirror));
  const curved = len.some(r => r.at.some(w => w.s.curv)), broken = Z.surfs.some(s => s.type === 'COORDBRK');
  // a lens with a mirrored back: its faces come again in the other order
  for (const r of inner) {
    const n = r.at.length, m = (n - 1) / 2, near = (p, q) => Math.hypot(...p.F.o.map((v, j) => v - q.F.o[j])) < 1e-4;
    if (n % 2 === 0 || !r.at[m].mirror || r.at.filter(w => w.mirror).length !== 1 || !r.at.slice(0, m).every((w, j) => near(w, r.at[n - 1 - j]) && Math.abs(w.s.curv - r.at[n - 1 - j].s.curv) < 1e-9)) return null;
    r.at = r.at.slice(0, m + 1); r.back = true;
  }
  const need = mir > 1 || (mir && len.length) || (inner.length && curved) || (broken && curved && !mir);
  return need ? runs : null;
}
export function zmxFolded(Z, el) {
  const runs = foldedRuns(Z);
  if (!runs) return null;
  const warnings = Z.warnings, unit = Z.unit, id = 'g' + uid().slice(1), els = [], n = { lens: 0, mirror: 0 };
  warnings.clear(); for (const w of Z.read || []) warnings.add(w);
  const bad = what => { throw new Error(what + ' is turned out of the plane the rest of the file folds in, which a design here can\u2019t hold.'); };
  const semiOf = s => { const v = s.clap > 0 ? s.clap : s.diam; return v > 0 ? v * unit : null; };
  const angOf = v => Math.atan2(v[1], v[2]) / deg, at = p => ({ x: el.x + p[2], y: el.y + p[1], z: 75 + p[0] });
  const stopAt = (w, back) => {                                   // (in front of the whole face, where the light meets it: back, how far its rim stands before its vertex)
    const d = w.F.Z.map(v => v * w.g), p = add3(w.F.o, d, -back), semi = semiOf(w.s) || 12.7;
    els.push(normElement({ type: 'stop', id: uid(), name: el.name + ' stop', ...at(p), angle: angOf(d), aperture: 2 * semi, outer: Math.max(25.4, 2.4 * semi), group: id }));
  };
  if (Z.surfs.some(s => s.coat)) warnings.add('its coatings are not read: glass is bare and mirrors reflect everything');
  runs.forEach((r, ri) => {
    const w0 = r.at[0], d = w0.F.Z.map(v => v * w0.g), nm = r.kind === 'mirror' ? el.name + ' M' + (++n.mirror) : r.kind === 'lens' ? el.name + ' L' + (++n.lens) : '';
    if (r.kind === 'stop') { if (Math.abs(d[0]) > 1e-9) bad('The stop'); stopAt(w0, 0); return; }
    // (a stop on the first face the light meets is the design's own already; on a later one it gets a stop of its own, just in front)
    const onFace = r.at.find(w => w.s.stop);
    if (onFace && ri) {
      const c = w0.s.curv / unit * w0.g, h = semiOf(w0.s) || 0, sg = c < 0 && Math.abs(c * h) < 1 ? -c * h * h / (1 + Math.sqrt(1 - c * c * h * h)) : 0;
      stopAt({ ...w0, s: onFace.s }, sg + 1e-3);
      warnings.add('the file’s stop is on a face of ' + nm + ': it was read as a stop just in front of it');
    }
    if (r.kind === 'mirror') {
      if (Math.abs(d[0]) > 1e-9) bad(nm);
      const f = zmxShape(w0.s, unit, warnings), sg = -w0.g, R = f.R === null ? null : sg * f.R, face = [-d[1], -d[2]];      // (its facing, across and along)
      const semi = semiOf(w0.s) || 12.7, hole = w0.s.clapMin > 0 ? 2 * w0.s.clapMin * unit : 0;
      let pos = at(w0.F.o), offset = 0;
      // an aperture moved off the vertex: a section of its parent, placed at its own middle
      const [ox, oy] = (w0.s.obdc || [0, 0]).map(v => v * unit);
      if (ox) warnings.add(nm + '’s aperture is moved out of the plane, which was left out');
      if (oy) {
        // (its place along the way across its facing, a quarter turn on from it)
        const v = w0.F.Y.map(q => q * oy); offset = v[2] * -face[0] + v[1] * face[1];
        const c = R ? 1 / R : 0, q = 1 - (1 + f.k) * c * c * offset * offset, sag = c && q > 0 ? c * offset * offset / (1 + Math.sqrt(q)) : 0;
        pos = { x: pos.x + face[1] * sag - face[0] * offset, y: pos.y + face[0] * sag + face[1] * offset, z: pos.z };
      }
      const A = f.A.map(v => sg * v);
      if (f.a2) warnings.add('the r² aspheric term of ' + nm + ' is not read');
      if (f.odd) warnings.add('the odd aspheric terms of ' + nm + ' are not read');
      if (f.cyl) warnings.add(nm + ' is a cylinder in the file: it was read as round');
      els.push(normElement({ type: 'mirror', id: uid(), name: nm, ...pos, angle: Math.atan2(face[0], face[1]) / deg, R, k: f.k, ...(A.some(v => v) ? { A } : {}), length: 2 * semi, reflect: 100, ...(offset ? { offset } : {}), ...(hole ? { hole } : {}), group: id }));
      return;
    }
    // a lens: its faces share an axis, the light's way through it
    const tip = Math.asin(Math.max(-1, Math.min(1, d[0]))), zs = r.at.map(w => dt3(add3(w.F.o, w0.F.o, -1), d));
    r.at.forEach((w, j) => { const e = add3(add3(w.F.o, w0.F.o, -1), d, -zs[j]); if (Math.hypot(...e) > 1e-6 || Math.abs(Math.abs(dt3(w.F.Z, d)) - 1) > 1e-12) throw new Error('The faces of ' + nm + ' are tilted or moved against each other, as a prism’s are, which a lens here can’t hold.'); });
    const surfaces = r.at.map(w => { const f = zmxShape(w.s, unit, warnings), g = w.g; return { R: f.R === null ? null : g * f.R, k: f.k, a2: g * f.a2, A: f.A.map(v => g * v), odd: f.odd ? f.odd.map(v => g * v) : undefined, cyl: f.cyl, semi: semiOf(w.s), coat: { mode: w.mirror ? 'mirror' : 'bare' } }; });
    const cyl = surfaces.some(s => s.cyl), semis = surfaces.map(s => s.semi).filter(Boolean), diameter = semis.length ? 2 * Math.max(...semis) : 25.4;
    surfaces.forEach(s => { delete s.cyl; if (s.semi && Math.abs(2 * s.semi - diameter) < 1e-6) s.semi = null; });
    els.push(normElement({ type: 'lens', id: uid(), name: nm, ...at(add3(w0.F.o, d, zs[zs.length - 1] / 2)), angle: angOf(d), ...(Math.abs(tip) > 1e-12 ? { tip: tip / deg } : {}), diameter, surfaces, gaps: zs.slice(1).map((v, j) => v - zs[j]),
      materials: r.at.slice(0, -1).map(w => zmxMaterial(w.after, warnings, Z.agf)), ...(surfaces.some(s => s.a2 || s.k || s.A.some(v => v) || s.odd) ? { asphere: true } : {}), ...(cyl ? { cyl: 'plane' } : {}), ...(Z.design ? { design: Z.design } : {}), group: id }));
  });
  const c = Z.cond || {}, ref = els.find(e => e.type !== 'stop'), C = asmCheck(els, { ref: ref.id, rev: false });
  if (!C.ok) throw new Error('The file’s parts can’t be put on one axis here: ' + C.why);
  if (C.order.join() !== els.map(e => e.id).join()) warnings.add('the light meets the parts in another order here than in the file: check the design against it');
  const cond = normCond({ ...(c.object ? { object: c.object } : {}), aperture: c.aperture || { kind: 'epd', v: els[0].aperture || els[0].diameter || els[0].length }, fields: c.fields || undefined, waves: c.waves || undefined, primary: c.primary });
  return { els, asm: { id, name: el.name, ref: ref.id, rev: false, cond } };
}
