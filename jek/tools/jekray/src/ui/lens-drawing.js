import { project } from '../state/project.js';
import { getEl } from '../state/elements.js';
import { designPrescription, surfaceParts } from '../engines/lens-design.js';
import { lensPathed } from '../core/assembly.js';
import { normRfTol } from '../engines/rf-design.js';
import { drawableParts, drawingData, drawSag, rfDrawableParts, rfDrawingData } from '../engines/lens-drawing.js';
import { PART_FINISHES, partMakeOf } from '../core/part-make.js';
import { filmSpec, normFilm } from '../../../shared/core/film.js';
import { drawingNote, mediumText } from '../../../shared/core/film-make.js';
import { layoutSvg } from '../io/layout.js';
import { VecCtx, pdfDoc } from '../../../shared/io/pdf.js';
import { downloadFile, safeFileName, toast } from './actions.js';
import { h } from '../../../shared/ui/dom.js';
import { whenLaid } from './plots.js';
import { designPro, proMark } from '../../../shared/ui/pro.js';
import { track } from '../../../shared/io/usage.js';

/* ==========================================================================
   Lens drawings: each lens of a design on an A4 sheet, landscape, to be made from
   The sheet is drawn with the canvas's own calls (points, 842 by 595), so the same drawing is shown
   in the workspace and written out as SVG or PDF: on the left the lens in section, to a standard
   scale, with its diameter, its thicknesses at the centre and its edge thickness dimensioned; on the
   right a table of its surfaces and its glass, with the tolerances in ISO 10110's notation; notes,
   and a title block.
   ========================================================================== */
const SHEET_W = 842, SHEET_H = 595, PT = 72 / 25.4;
const SH_INK = '#1b1f24', SH_SOFT = '#5b6570', SH_GLASS = '#dbe9ef';
const SH_SCALES = [[10, 1], [5, 1], [4, 1], [2, 1], [1, 1], [1, 2], [1, 5], [1, 10]];
const dfmt = (v, p) => !isFinite(v) ? '—' : String(+(+v).toFixed(p === undefined ? 3 : p));
const sgn = v => (v < 0 ? '−' : '') + dfmt(Math.abs(v));

/* a face's coating as the drawing names it: a JEKfilm coating or a named stack by its name, an AR by its reflectance,
   a band coating by its label; '' for bare glass (a mirror is named by the drawing itself) */
export function faceCoatName(c) {
  if (!c || c.mode === 'bare' || c.mode === 'mirror') return '';
  if (c.mode === 'stack') return c.label || 'Thin-film stack, ' + c.layers.length + ' layers';
  if (c.mode === 'ar') return 'AR, R ≤ ' + c.R + ' %';
  if (c.mode === 'band') return c.label || 'Coated ' + c.lo + '–' + c.hi + ' nm';
  return 'R ' + (c.R || 0) + ' %';
}
/* a coated face's note on its drawing: its requirements and durability, and what the light comes from where that is not air */
export function coatNoteLine(f) {
  const n0 = filmSpec(f.doc).n0;
  return '* S' + f.surface + ' (λ) “' + f.doc.name + '”: ' + (Math.abs(n0 - 1) < 5e-4 ? '' : 'light from ' + mediumText(n0) + ': ') + f.note.slice(1, -1).join('; ') + '. ' + f.note[f.note.length - 1] + '. See its coating specification.';
}
/* a face's JEKfilm coating as a coating document (normFilm), when the face keeps what it was designed to (coat.film) */
export function coatFilmDoc(c) {
  if (!c || c.mode !== 'stack' || !c.film) return null;
  return normFilm(Object.assign({}, c.film, { name: c.label || c.film.name, layers: c.turned ? c.layers.slice().reverse() : c.layers }));
}
/* each drawn face of a part, in the order drawn: its index on the part (a part turned round is drawn as the light meets
   it) and its coating */
function drawnFaces(P, pi, e, pathed) {
  if (e && e.type === 'prism') return [0, 1].map(j => ({ i: j, coat: e.coat }));
  const n = P.parts[pi].n, k0 = surfaceParts(P).findIndex(s => s.pi === pi);
  return Array.from({ length: n }, (_, j) => {
    const sf = pathed ? null : P.surfaces[k0 + j], i = sf && sf.from && sf.from.i !== undefined ? sf.from.i : j;
    return { i, coat: e && e.surfaces && e.surfaces[i] ? e.surfaces[i].coat : sf ? sf.coat : null };
  });
}
/* the part's make settings in force, its faces in the order drawn */
export function drawnMake(P, pi, e, T, pathed) {
  const faces = drawnFaces(P, pi, e, pathed), n = e && e.type === 'lens' ? e.surfaces.length : 2, M = partMakeOf(e && e.make, n, T);
  return Object.assign({}, M, { faces: faces.map(f => M.faces[f.i] || M.faces[0]), order: faces.map(f => f.i) });
}
/* the drawing data of each drawable part of the assembly, in order */
export function lensDrawings(asm) {
  const P = designPrescription(asm), T = asm.design && asm.design.tol, rf = asm.kind === 'rf' && asm.rf;
  return (rf ? rfDrawableParts(P) : drawableParts(P)).map(pi => {
    const e = getEl(P.parts[pi].id), o = { name: e ? e.name : 'Lens', dia: e ? (e.type === 'lens' ? e.diameter : e.type === 'mask' ? e.length : e.size) : 0, T };
    if (asm.kind === 'rf' && asm.rf) return rfDrawingData(P, pi, Object.assign(o, { rf: asm.rf, tol: normRfTol(asm.rfTol), mount: e && e.mount, coats: e && e.surfaces ? e.surfaces.map(q => q.coat) : null, grin: e && e.grin, zoned: e && e.zoned }));
    // a lens the light is followed through (mirror coats, stacked surfaces): drawn as the part is, its surfaces in their
    // own order with its own gaps, not as the light meets them
    const pathed = !!(e && e.type === 'lens' && e.surfaces && lensPathed(e));
    // what it is made to, and each face's coating (a JEKfilm coating with the note its drawing carries)
    const faces = drawnFaces(P, pi, e, pathed), make = drawnMake(P, pi, e, T, pathed);
    Object.assign(o, { make, coats: faces.map(f => faceCoatName(f.coat)) });
    const D = pathed ? drawingData({ surfaces: e.surfaces.map(q => Object.assign({}, q, { semi: q.semi || e.diameter / 2, hole: q.hole || 0 })), gaps: e.gaps.slice(), materials: e.materials.map(m => Object.assign({}, m)), parts: [{ id: e.id, kind: 'lens', n: e.surfaces.length }], stopIndex: -1 }, 0, o)
      : drawingData(P, pi, o);
    D.id = e ? e.id : null; D.make = make;
    D.films = faces.map((f, j) => { const doc = coatFilmDoc(f.coat); return doc ? { surface: D.surfaces[j].n, doc, note: drawingNote(doc, filmSpec(doc), doc.make) } : null; }).filter(Boolean);
    return D;
  });
}

function arrowLine(g, x0, y0, x1, y1) {
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  const head = (x, y, ux, uy) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6 * ux - 2.2 * uy, y + 6 * uy + 2.2 * ux); g.lineTo(x + 6 * ux + 2.2 * uy, y + 6 * uy - 2.2 * ux); g.closePath(); g.fill(); };
  const L = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / L, uy = (y1 - y0) / L;
  if (L >= 16) { head(x0, y0, ux, uy); head(x1, y1, -ux, -uy); return; }
  // too short for the heads between: outside, pointing in
  g.beginPath(); g.moveTo(x0 - 12 * ux, y0 - 12 * uy); g.lineTo(x0, y0); g.moveTo(x1, y1); g.lineTo(x1 + 12 * ux, y1 + 12 * uy); g.stroke();
  head(x0, y0, -ux, -uy); head(x1, y1, ux, uy);
}
/* words cut to a width on the sheet, with … where they were cut */
function fitted(g, t, size, bold, w) {
  g.font = (bold ? '600 ' : '') + size + 'px Helvetica, Arial, sans-serif';
  if (g.measureText(t).width <= w) return t;
  let n = t.length; while (n > 1 && g.measureText(t.slice(0, n) + '…').width > w) n--;
  return t.slice(0, n).trimEnd() + '…';
}
function text(g, t, x, y, o) {
  o = o || {};
  g.font = (o.bold ? '600 ' : '') + (o.size || 8) + 'px ' + (o.mono ? 'Courier, monospace' : 'Helvetica, Arial, sans-serif');
  g.fillStyle = o.ink || SH_INK; g.textAlign = o.align || 'left'; g.textBaseline = o.base || 'alphabetic';
  g.fillText(t, x, y);
}

/* the sheet, drawn into g (a canvas context or a VecCtx); meta { assembly, sheet, of, date } */
export function drawSheet(g, D, meta) {
  meta = meta || {};
  g.save();
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, SHEET_W, SHEET_H);
  g.strokeStyle = SH_INK; g.lineWidth = 1.2; g.strokeRect(18, 18, SHEET_W - 36, SHEET_H - 36);
  g.lineWidth = 0.5; g.strokeRect(22, 22, SHEET_W - 44, SHEET_H - 44);
  // ---- the section, to scale ----
  const box = { x: 40, y: 50, w: 400, h: 330 }, r = D.dia / 2, RF = D.rf || null, fl = RF && RF.mount, ro = fl ? r + fl.width : r;
  const span = D.length + 2 * Math.max(0, ...D.surfaces.map(s => isFinite(s.sagRim) ? Math.abs(s.sagRim) : 0));
  const [sa, sb] = SH_SCALES.find(([a, b]) => 2 * ro * a / b * PT <= box.h - 90 && span * a / b * PT <= box.w - 140) || SH_SCALES[SH_SCALES.length - 1];
  const k = sa / sb * PT, cx = box.x + box.w / 2 - D.length * k / 2, cy = box.y + box.h / 2;
  const zs = [0]; D.elements.forEach(e => zs.push(zs[zs.length - 1] + e.ct));
  // a zoned lens's cut face: stepped back by the whole layers taken out (zs[0] is its uncut vertex; its thickness is the cut one's)
  const ZN = D.zones, zcut = (j, y) => ZN && ZN.face === j ? (j ? -1 : 1) * (ZN.k(Math.abs(y)) - ZN.k(0)) * ZN.dz : 0;
  const X = (j, y) => { const s = D.surfaces[j]; let z = drawSag(s, y); if (!isFinite(z)) z = s.R ? Math.sign(s.R) * Math.abs(s.R) : 0; return cx + (zs[j] + z + zcut(j, y)) * k; };
  const Y = y => cy - y * k;
  // the faces: each the stack of the surfaces at one vertex; across it the member whose annulus (hole to clear aperture)
  // holds the height, else the widest
  const stacks = D.stacks || D.surfaces.map((s, j) => [j]), stackOf = []; stacks.forEach((st, q) => st.forEach(j => { stackOf[j] = q; }));
  const memberAt = (q, y) => { const st = stacks[q], h = Math.abs(y); return st.filter(j => h >= D.surfaces[j].hole / 2 - 1e-9 && h <= D.surfaces[j].clear / 2 + 1e-9).sort((a, b) => (D.surfaces[a].clear - D.surfaces[a].hole) - (D.surfaces[b].clear - D.surfaces[b].hole))[0] ?? st.reduce((a, b) => (D.surfaces[b].clear > D.surfaces[a].clear ? b : a)); };
  // each glass between its two faces, the rim straight across
  const prof = q => {
    const st = stacks[q], out = [], rr = s => s.R ? Math.min(r, Math.abs(s.R)) : r, h0 = Math.max(...st.map(j => rr(D.surfaces[j]))), nq = ZN ? 400 : 40, ys = [];
    for (let i = 0; i <= nq; i++) ys.push(-h0 + 2 * h0 * i / nq);
    if (st.length > 1) for (const j of st) for (const d of [D.surfaces[j].hole / 2, D.surfaces[j].clear / 2]) if (d > 0 && d < h0) for (const sg of [1, -1]) ys.push(sg * (d - 1e-6), sg * (d + 1e-6));
    ys.sort((a, b) => a - b);
    for (const y of ys) out.push([X(memberAt(q, y), y), Y(y)]);
    return out;
  };
  D.elements.forEach((e, i) => {
    if (e.air || e.stack) return;
    const a = prof(stackOf[i]), b = prof(stackOf[i + 1]).reverse();
    g.beginPath(); a.forEach(([x, y], q) => q ? g.lineTo(x, y) : g.moveTo(x, y)); b.forEach(([x, y]) => g.lineTo(x, y)); g.closePath();
    g.fillStyle = SH_GLASS; g.fill(); g.strokeStyle = SH_INK; g.lineWidth = 1.1; g.stroke();
  });
  // an RF lens's flange: a ring outside its rim, centred on the rim along the axis, in section through two of its holes
  if (fl) {
    const zm = (zs[0] + D.surfaces[0].sagRim + zs[zs.length - 1] + D.surfaces[D.surfaces.length - 1].sagRim) / 2, xa = cx + (zm - fl.thick / 2) * k, xb = cx + (zm + fl.thick / 2) * k;
    for (const q of [1, -1]) {
      g.beginPath(); g.rect(xa, Math.min(Y(q * r), Y(q * ro)), xb - xa, Math.abs(Y(q * ro) - Y(q * r)));
      g.fillStyle = SH_GLASS; g.fill(); g.strokeStyle = SH_INK; g.lineWidth = 1.1; g.stroke();
      if (fl.holes) {
        const yc = q * (r + fl.width / 2);
        g.strokeStyle = SH_SOFT; g.lineWidth = 0.5; g.setLineDash([3, 2]);
        for (const y of [yc - fl.hole / 2, yc + fl.hole / 2]) { g.beginPath(); g.moveTo(xa, Y(y)); g.lineTo(xb, Y(y)); g.stroke(); }
        g.setLineDash([8, 2, 2, 2]); g.beginPath(); g.moveTo(xa - 6, Y(yc)); g.lineTo(xb + 6, Y(yc)); g.stroke(); g.setLineDash([]);
      }
    }
  }
  // the axis, dash-dot
  g.strokeStyle = SH_SOFT; g.lineWidth = 0.5; g.setLineDash([14, 3, 2, 3]);
  g.beginPath(); g.moveTo(cx - 30, cy); g.lineTo(cx + D.length * k + 30, cy); g.stroke(); g.setLineDash([]);
  // the clear apertures: a short tick at each surface's edge of use
  g.strokeStyle = '#2f7d95'; g.lineWidth = 0.8;
  D.surfaces.forEach((s, j) => { for (const hh of [s.clear / 2, s.hole / 2]) { if (hh <= 0 || hh >= r - 1e-9) continue; for (const y of [hh, -hh]) { const x = X(j, y); g.beginPath(); g.moveTo(x - 4, Y(y)); g.lineTo(x + 4, Y(y)); g.stroke(); } } });
  // dimensions: the diameter on the left; each centre thickness below; each edge thickness above
  g.strokeStyle = SH_INK; g.fillStyle = SH_INK; g.lineWidth = 0.5;
  const xl = Math.min(...D.surfaces.map((s, j) => Math.min(X(j, r), X(j, 0)))) - 26;
  for (const y of [r, -r]) { g.beginPath(); g.moveTo(X(0, y) - 3, Y(y)); g.lineTo(xl - 5, Y(y)); g.stroke(); }
  arrowLine(g, xl, Y(r), xl, Y(-r));
  g.save(); g.translate(xl - 5, cy); g.rotate(-Math.PI / 2); text(g, 'Ø ' + dfmt(D.dia) + (D.diaTol ? ' +0/−' + dfmt(D.diaTol) : ''), 0, 0, { align: 'center', size: 9 }); g.restore();
  if (fl) {
    const xo = xl - 26, xf = cx + Math.min(...zs) * k;
    for (const y of [ro, -ro]) { g.beginPath(); g.moveTo(Math.min(xf, X(0, r)) - 3, Y(y)); g.lineTo(xo - 5, Y(y)); g.stroke(); }
    arrowLine(g, xo, Y(ro), xo, Y(-ro));
    g.save(); g.translate(xo - 5, cy); g.rotate(-Math.PI / 2); text(g, 'Ø ' + dfmt(2 * ro), 0, 0, { align: 'center', size: 9 }); g.restore();
  }
  D.elements.forEach((e, i) => {
    if (e.air || e.stack) return;
    const qa = stackOf[i], qb = stackOf[i + 1], xa = X(memberAt(qa, 0), 0), xb = X(memberAt(qb, 0), 0), yb = Y(-ro) + 22 + 14 * (i % 2), yt = Y(ro) - 22 - 14 * (i % 2);
    for (const x of [xa, xb]) { g.beginPath(); g.moveTo(x, cy + 3); g.lineTo(x, yb + 4); g.stroke(); }
    arrowLine(g, xa, yb, xb, yb);
    text(g, dfmt(e.ct) + (e.ctTol ? ' ± ' + dfmt(e.ctTol) : ''), (xa + xb) / 2, yb + 11, { align: 'center', size: 8.5 });
    if (isFinite(e.et)) {
      const ea = X(memberAt(qa, r), r), eb = X(memberAt(qb, r), r);
      for (const x of [ea, eb]) { g.beginPath(); g.moveTo(x, Y(r) - 3); g.lineTo(x, yt - 4); g.stroke(); }
      arrowLine(g, ea, yt, eb, yt);
      text(g, '(' + dfmt(e.et) + ')', (ea + eb) / 2, yt - 5, { align: 'center', size: 8.5 });
    }
  });
  // each surface's number on its face
  D.surfaces.forEach((s, j) => { const q = stackOf[j], at = stacks[q].indexOf(j); text(g, 'S' + s.n, X(memberAt(q, 0), 0) + (q === 0 ? -4 : 4), cy - 4 - 9 * at, { align: q === 0 ? 'right' : 'left', size: 7, ink: SH_SOFT }); });
  text(g, (RF ? 'The feed on the left. Scale ' : 'Light from the left. Scale ') + sa + ':' + sb + '.', box.x, box.y + box.h + 6, { size: 7.5, ink: SH_SOFT });

  // ---- the table ----
  const tx = 462, tw = SHEET_W - 40 - tx, cols = D.surfaces.length, c0 = 104, cw = (tw - c0) / cols;
  let ty = 56;
  const row = (label, vals, o) => {
    o = o || {};
    text(g, label, tx, ty, { size: 8, ink: o.head ? SH_INK : SH_SOFT, bold: o.head });
    vals.forEach((v, j) => text(g, v, tx + c0 + j * cw, ty, { size: 8, mono: !o.head, bold: o.head }));
    ty += 4; g.strokeStyle = '#c8ced4'; g.lineWidth = 0.4; g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + tw, ty); g.stroke(); ty += 10;
  };
  text(g, 'Surfaces', tx, ty - 10, { size: 9.5, bold: true }); ty += 4;
  row('', D.surfaces.map(s => 'S' + s.n), { head: true });
  row('Radius R', D.surfaces.map(s => s.R === null ? 'Flat' : sgn(s.R) + (s.face ? ' ' + s.face : '')));
  if (D.surfaces.some(s => s.dR !== undefined)) row('  tolerance', D.surfaces.map(s => s.dR === null || s.dR === undefined ? '—' : '± ' + dfmt(s.dR, 4)));
  row('Clear aperture Øe', D.surfaces.map(s => dfmt(s.clear)));
  if (D.surfaces.some(s => s.hole)) row('Hole Ø', D.surfaces.map(s => s.hole ? dfmt(s.hole) : '—'));
  if (D.surfaces.some(s => s.finish)) row('Finish', D.surfaces.map(s => PART_FINISHES[s.finish] || '—'));
  if (D.surfaces.some(s => s.coat)) row('Coating', D.surfaces.map(s => s.coat ? (s.coat.length > 18 ? s.coat.slice(0, 17) + '…' : s.coat) + (D.films && D.films.some(f => f.surface === s.n) ? ' *' : '') : '—'));
  if (D.surfaces.some(s => s.k)) row('Conic k', D.surfaces.map(s => dfmt(s.k, 6)));
  if (D.surfaces.some(s => s.A.length || s.a2 || s.odd)) row('Aspheric', D.surfaces.map(s => s.A.length || s.a2 || s.odd ? 'see note' : '—'));
  if (D.surfaces.some(s => s.asphDep !== undefined)) row('Aspheric departure', D.surfaces.map(s => s.asphDep === undefined ? '—' : sgn(s.asphDep) + ' at Øe'));
  if (ZN) row('Zones', D.surfaces.map((s, j) => ZN.face === j ? (ZN.steps.length + 1) + ', steps ' + dfmt(ZN.dz, 3) + ' deep' : '—'));
  if (D.surfaces.some(s => s.profile)) row('Profile tolerance', D.surfaces.map(s => s.profile ? '⌓ ' + dfmt(s.profile, 2) : '—'));
  if (D.surfaces.some(s => s.match)) {
    row('Matching layer εr', D.surfaces.map(s => s.match ? dfmt(s.match.eps, 3) + (s.match.centre ? ' at centre' : '') : '—'));
    row('  thickness', D.surfaces.map(s => s.match ? dfmt(s.match.thick, 3) : '—'));
  }
  if (D.surfaces.some(s => s.form !== undefined || s.irr !== undefined)) row('3/ Surface form', D.surfaces.map(s => s.finish === 'ground' ? '—' : '3/' + (s.form === undefined ? '-' : dfmt(s.form, 2)) + '(' + (s.irr === undefined ? '-' : dfmt(s.irr, 2)) + ')'));
  if (D.surfaces.some(s => s.centring !== undefined)) row('4/ Centring', D.surfaces.map(s => s.centring === undefined ? '—' : '4/ ' + dfmt(s.centring, 2) + '′'));
  if (D.surfaces.some(s => s.sd !== undefined)) row('Scratch-dig', D.surfaces.map(s => s.sd || '—'));
  if (D.surfaces.some(s => s.chamfer !== undefined)) row('Chamfer', D.surfaces.map(s => s.chamfer === undefined ? '—' : '≤ ' + dfmt(s.chamfer, 2) + ' × 45°'));
  ty += 10;
  text(g, RF ? 'Material' : D.elements.filter(e => !e.air && !e.stack).length > 1 ? 'Glasses' : 'Glass', tx, ty, { size: 9.5, bold: true }); ty += 14;
  const gl = D.elements.filter(e => !e.air && !e.stack), gw = (tw - c0) / Math.max(1, gl.length);
  const grow = (label, f) => { text(g, label, tx, ty, { size: 8, ink: SH_SOFT }); gl.forEach((e, q) => text(g, f(e), tx + c0 + q * gw, ty, { size: 8, mono: true })); ty += 4; g.strokeStyle = '#c8ced4'; g.lineWidth = 0.4; g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + tw, ty); g.stroke(); ty += 10; };
  grow('Between', e => stacks[stackOf[e.from]].map(j => 'S' + D.surfaces[j].n).join('/') + '–' + stacks[stackOf[e.from + 1]].map(j => 'S' + D.surfaces[j].n).join('/'));
  grow('Material', e => e.glass);
  if (RF) {
    grow('Permittivity εr', () => RF.grin ? 'graded as below, at ' + dfmt(RF.ghz, 4) + ' GHz' + (RF.epsTol ? '; ± ' + dfmt(RF.epsTol, 1) + ' %' : '') : dfmt(RF.eps, 3) + (RF.epsTol ? ' ± ' + dfmt(RF.epsTol, 1) + ' %' : '') + ' at ' + dfmt(RF.ghz, 4) + ' GHz');
    grow('Loss tangent', () => isFinite(RF.tand) ? String(+RF.tand.toPrecision(2)) : '—');
  } else {
    grow('Index nd', e => dfmt(e.nd, 5) + (e.ndTol ? ' ± ' + dfmt(e.ndTol, 4) : ''));
    grow('Abbe number Vd', e => dfmt(e.vd, 2) + (e.vdTol ? ' ± ' + dfmt(e.vdTol, 2) : ''));
  }
  grow('Centre thickness', e => dfmt(e.ct) + (e.ctTol ? ' ± ' + dfmt(e.ctTol) : ''));
  grow('Edge thickness', e => '(' + dfmt(e.et) + ')');
  // a graded-index disc: its permittivity across it, at five radii
  if (RF && RF.grin) {
    ty += 10; text(g, 'Permittivity across the disc', tx, ty, { size: 9.5, bold: true }); ty += 14;
    const rw = (tw - c0) / RF.grin.rows.length, line = () => { ty += 4; g.strokeStyle = '#c8ced4'; g.lineWidth = 0.4; g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + tw, ty); g.stroke(); ty += 10; };
    text(g, 'Radius r', tx, ty, { size: 8, ink: SH_SOFT }); RF.grin.rows.forEach(([r], q) => text(g, dfmt(r, 1), tx + c0 + q * rw, ty, { size: 8, mono: true })); line();
    text(g, 'Permittivity εr', tx, ty, { size: 8, ink: SH_SOFT }); RF.grin.rows.forEach(([, e], q) => text(g, dfmt(e, 3), tx + c0 + q * rw, ty, { size: 8, mono: true })); line();
  }

  // ---- notes ----
  ty += 8;
  text(g, 'Notes', tx, ty, { size: 9.5, bold: true }); ty += 13;
  const notes = RF ? ['Dimensions in millimetres. The feed on the left: a radius is positive with its centre of curvature to the right.',
    'Edge thickness, in brackets, is a reference dimension at the lens’s full diameter.',
    'Designed for ' + dfmt(RF.lo, 4) + ' to ' + dfmt(RF.hi, 4) + ' GHz. Profile tolerance (⌓): each face lies within a zone that wide about its true form, which changes the path through the lens by no more than λ/8 at ' + dfmt(RF.hi, 4) + ' GHz.',
    ...(ZN ? ['S' + D.surfaces[ZN.face].n + ' is cut in ' + (ZN.steps.length + 1) + ' zones for ' + dfmt(ZN.ghz, 4) + ' GHz: steps ' + dfmt(ZN.dz, 3) + ' deep (a wave of path in the plastic), at radii ' + ZN.steps.map(v => dfmt(v, 2)).join(', ') + '. Its radius and conic are of the face before it is cut; the centre thickness is as cut.'] : []),
    ...(RF.grin ? ['A graded-index disc, flat: its permittivity falls from ' + dfmt(RF.grin.rows[0][1], 3) + ' at its centre to ' + dfmt(RF.grin.rows[RF.grin.rows.length - 1][1], 3) + ' at its edge as the table gives it, smoothly between, so it focuses as a lens of focal length ' + dfmt(RF.grin.f, 1) + ' (' + (RF.grin.profile === 'parabolic' ? 'a parabolic profile' : 'an ideal lens’s profile') + ').'] : []),
    ...(D.surfaces.some(s => s.match) ? ['A matching layer is a quarter wave thick at the design frequency, of the permittivity given, laid over its face: the faces and thicknesses drawn are those beneath it.'] : []),
    ...(RF.mount ? ['Flange: Ø ' + dfmt(RF.outer) + ' outside, ' + dfmt(RF.mount.thick) + ' thick, centred on the lens’s rim along the axis' + (RF.mount.holes ? '; ' + RF.mount.holes + ' holes Ø ' + dfmt(RF.mount.hole) + ' through it, equally spaced on Ø ' + dfmt(D.dia + RF.mount.width) : '') + '.'] : []),
    'A drawing of the design, for reference: how it is made is the maker’s.']
  : ['Dimensions in millimetres. Light from the left: a radius is positive with its centre of curvature to the right.',
    'Edge thickness, in brackets, is a reference dimension at the full diameter.',
    D.toleranced ? 'Surface form (3/A(B)): A fringes of power and B of irregularity at 632.8 nm over the clear aperture. Centring (4/): surface tilt in arcminutes.' : 'No tolerances are set in the design’s tolerance settings.',
    ...(D.made ? ['Scratch-dig to MIL-PRF-13830B over the clear aperture. Chamfers: protective, at 45°, no wider than given.' + (D.diaTol ? ' Diameter +0/−' + dfmt(D.diaTol) + '.' : '')] : [])];
  // a JEKfilm coating: marked (λ) (λ in a circle, ISO 10110-9) on its face, its requirements as its specification gives them
  for (const f of D.films || []) notes.push(coatNoteLine(f));
  D.surfaces.forEach(s => {
    if (!(s.A.length || s.a2 || s.odd)) return;
    const terms = [];
    if (s.a2) terms.push('A2 ' + s.a2.toExponential(5));
    s.A.forEach((a, q) => { if (a) terms.push('A' + (4 + 2 * q) + ' ' + a.toExponential(5)); });
    if (s.odd) s.odd.forEach((a, q) => { if (a) terms.push('B' + (q + 1) + ' ' + a.toExponential(5)); });
    notes.push('S' + s.n + ' aspheric sag adds ' + terms.join(', ') + ' (ρ in mm).');
  });
  notes.push(...D.notes);
  const wrap = (t, n) => { const out = []; let line = ''; for (const w of t.split(' ')) { if ((line + ' ' + w).trim().length > n) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); } if (line) out.push(line); return out; };
  notes.forEach((t, i) => wrap(t, 72).forEach((ln, q) => { text(g, (q ? '    ' : (i + 1) + '. ') + ln, tx, ty, { size: 7.5 }); ty += 10; }));

  // ---- the title block ----
  const bx = SHEET_W - 22 - 330, by = SHEET_H - 22 - 92;
  g.strokeStyle = SH_INK; g.lineWidth = 0.8; g.strokeRect(bx, by, 330, 92);
  g.lineWidth = 0.5;
  g.beginPath(); g.moveTo(bx, by + 40); g.lineTo(bx + 330, by + 40); g.moveTo(bx, by + 66); g.lineTo(bx + 330, by + 66);
  g.moveTo(bx + 110, by + 40); g.lineTo(bx + 110, by + 92); g.moveTo(bx + 220, by + 40); g.lineTo(bx + 220, by + 92); g.stroke();
  text(g, fitted(g, D.name, 14, true, 314), bx + 8, by + 18, { size: 14, bold: true });
  text(g, (RF ? 'RF lens' : D.kind === 'window' ? 'Window' : 'Lens') + (meta.assembly ? ' in ' + fitted(g, meta.assembly, 8.5, false, 270) : ''), bx + 8, by + 32, { size: 8.5, ink: SH_SOFT });
  const cell = (x, y, label, v) => { text(g, label, x + 6, y + 10, { size: 6.5, ink: SH_SOFT }); text(g, fitted(g, String(v), 8.5, false, 100), x + 6, y + 21, { size: 8.5 }); };
  cell(bx, by + 40, 'Scale', sa + ':' + sb); cell(bx + 110, by + 40, 'Units', 'mm'); cell(bx + 220, by + 40, 'Sheet', (meta.sheet || 1) + ' of ' + (meta.of || 1));
  cell(bx, by + 66, 'Date', meta.date || new Date().toISOString().slice(0, 10)); cell(bx + 110, by + 66, 'Bench', meta.bench || project.name || '');
  cell(bx + 220, by + 66, 'Drawn with', 'JEKray');
  g.restore();
}

/* one drawing's sheet as a record, for a PDF of its own (Make the part) */
export function drawingRec(D, meta) { const rec = new VecCtx(SHEET_W, SHEET_H, { plain: true }); drawSheet(rec, D, meta); return rec; }
/* the sheets as records, for SVG or PDF */
function sheetRecs(asm, which) {
  const all = lensDrawings(asm), pick = which === undefined ? all.map((_, i) => i) : [which];
  return pick.map((i, q) => { const rec = new VecCtx(SHEET_W, SHEET_H, { plain: true }); drawSheet(rec, all[i], { assembly: asm.name, sheet: q + 1, of: pick.length }); return { rec, D: all[i] }; });
}
export function saveDrawingSvg(asm, i) {
  if (!designPro('save drawings')) return null;
  const [{ rec, D }] = sheetRecs(asm, i), name = safeFileName(asm.name + ' - ' + D.name) + '.svg';
  downloadFile(name, new Blob([layoutSvg(rec, D.name)], { type: 'image/svg+xml' }));
  toast('Saved ' + name);
  return name;
}
export function drawingsPdfBlob(asm, i) { return pdfDoc(sheetRecs(asm, i).map(s => s.rec), asm.name + ' drawings'); }
export async function saveDrawingsPdf(asm, i) {
  if (!designPro('save drawings')) return null;
  const all = lensDrawings(asm), name = safeFileName(asm.name + (i === undefined ? ' - drawings' : ' - ' + all[i].name)) + '.pdf';
  downloadFile(name, await drawingsPdfBlob(asm, i)); track('export', 'drawing.pdf');
  toast('Saved ' + name);
  return name;
}
/* the SVG text of one sheet, for the tests */
export function drawingSvgText(asm, i) { return layoutSvg(sheetRecs(asm, i)[0].rec); }

/* the Drawings tab: a sheet shown for the lens chosen, and the ways to save it */
export function drawingsCard(asm, state) {
  const all = lensDrawings(asm), card = h('div', { class: 'rt-lcard rt-ldraw', role: 'tabpanel' });
  if (!all.length) { card.append(h('p', { class: 'rt-lnote' }, 'This assembly has no lens or window to draw: its mirrors and stop are made to the parts’ own drawings.')); return card; }
  const i = Math.min(state.drawing || 0, all.length - 1);
  const sel = h('select', { 'aria-label': 'Lens to draw', onchange: e => { state.drawing = +e.target.value; state.redraw(); } }, ...all.map((D, q) => h('option', { value: String(q), selected: q === i ? '' : null }, D.name)));
  card.append(h('div', { class: 'rt-lbar' }, h('label', null, 'Drawing of ', sel),
    proMark(h('button', { class: 'rt-btn', type: 'button', onclick: () => saveDrawingSvg(asm, i) }, 'Save as SVG'), 'save drawings'),
    proMark(h('button', { class: 'rt-btn', type: 'button', onclick: () => saveDrawingsPdf(asm, i) }, 'Save as PDF'), 'save drawings'),
    all.length > 1 ? proMark(h('button', { class: 'rt-btn', type: 'button', title: 'Every lens of the assembly, a sheet each', onclick: () => saveDrawingsPdf(asm) }, 'All ' + all.length + ' as one PDF'), 'save drawings') : ''));
  const cv = h('canvas', { class: 'rt-lsheet', role: 'img', 'aria-label': 'Drawing of ' + all[i].name + ': its section dimensioned, its surfaces and glass tabled with their tolerances' });
  card.append(h('div', { class: 'rt-lsheetwrap' }, cv));
  whenLaid(() => {
    const dpr = window.devicePixelRatio || 1, W = Math.min(cv.parentNode ? cv.parentNode.clientWidth : 900, 1100) || 900, s = W / SHEET_W;
    cv.width = W * dpr; cv.height = SHEET_H * s * dpr; cv.style.width = W + 'px'; cv.style.height = SHEET_H * s + 'px';
    const g = cv.getContext('2d'); g.scale(dpr * s, dpr * s);
    drawSheet(g, all[i], { assembly: asm.name, sheet: 1, of: 1 });
  });
  return card;
}
