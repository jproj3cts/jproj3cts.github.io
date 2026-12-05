import { STL_UNITS, meshHull, meshHullCache } from '../../core/stl.js';
import { meshTopView } from '../../core/topview.js';
import { frame, toWorld } from '../../core/mask.js';
import { V } from '../../state/project.js';
import { ctx, pathLocal, selInk, sx, sy } from '../render.js';
import { inPolygon } from '../pointer.js';
import { helpLine, fid, panel, param, selectField, setFid } from '../panel.js';
import { h } from '../dom.js';
import { readoutBox } from '../panels.js';
import { changed } from '../actions.js';
import { checkpoint } from '../tabs.js';
import { importStl } from '../experimental.js';
import { replaceShapeFromCloud, shapeSourceLine } from '../../io/cloud-files.js';
import { acctMark } from '../pro.js';

/* STL object on the page: drawn on the bench, picked by the pointer, edited in its panel. What it is: parts/stl.js */

/* an imported body from above, as a drawing of it: what it covers filled (its holes left open), its
   outline and its sharp edges over that, less what a higher part of it hides (core/topview.js).
   Lines keep their width on screen; the inner ones fade out as the body gets small. */
function drawStl(el, sel) {
  const f = frame(el), tv = meshTopView(el);
  if (!tv || !tv.loops.length) {                        // nothing to see from above (or no shape yet): its hull
    pathLocal(f, meshHull(el), true);
    ctx.fillStyle = (el.colour || '#8a8f96') + 'cc'; ctx.fill();
    ctx.strokeStyle = sel ? selInk() : 'rgba(0,0,0,0.6)'; ctx.lineWidth = sel ? 2.2 : 1.2; ctx.stroke();
    return;
  }
  // lines dark on a light body, light on a dark one (a black anodised mount), so they stand out either way
  const hex = /^#[0-9a-f]{6}$/i.test(el.colour || '') ? el.colour : '#8a8f96', lum = (0.299 * parseInt(hex.slice(1, 3), 16) + 0.587 * parseInt(hex.slice(3, 5), 16) + 0.114 * parseInt(hex.slice(5, 7), 16)) / 255;
  const ink = lum < 0.32 ? '255,255,255' : '0,0,0';
  paintTopView(f, tv, el.scale || 1, { fill: hex, line: 'rgba(' + ink + ',0.7)', fold: a => 'rgba(' + ink + ',' + (0.42 * a).toFixed(3) + ')', sel });
}
/* A body's drawing from above (core/topview.js) put on the bench: what it covers filled solid, so it hides what
   lies under it; its sharp folds, fading out as it gets small; its outline. f: its frame; sc: mm per unit.
   o: { fill, line, fold: opacity → colour, sel } */
export function paintTopView(f, tv, sc, o) {
  const [ox, oy] = toWorld(f, 0, 0), [ax, ay] = toWorld(f, 1, 0), [bx, by] = toWorld(f, 0, 1);
  const X = (u, v) => sx(ox + ((ax - ox) * u + (bx - ox) * v) * sc), Y = (u, v) => sy(oy + ((ay - oy) * u + (by - oy) * v) * sc);
  const trace = (lines, close) => {
    ctx.beginPath();
    for (const P of lines) {
      for (let i = 0; i < P.length; i += 2) { const x = X(P[i], P[i + 1]), y = Y(P[i], P[i + 1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      if (close) ctx.closePath();
    }
  };
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  trace(tv.loops, true);
  if (o.fill) { ctx.fillStyle = o.fill; ctx.fill(); }
  if (o.sel) { ctx.strokeStyle = selInk(); ctx.lineWidth = 2.6; ctx.stroke(); }
  const px = tv.cell * (tv.grid || 1024) * sc * V().scale;           // about its size on screen
  if (o.fold && px > 40 && tv.folds.length) { trace(tv.folds); ctx.strokeStyle = o.fold(Math.min(1, (px - 40) / 80)); ctx.lineWidth = 0.7; ctx.stroke(); }
  if (o.line) { trace(tv.edges); ctx.strokeStyle = o.line; ctx.lineWidth = 1.1; ctx.stroke(); }
  ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
}

/* An STL object's panel: its units (the file carries none), its size, colour and shape */
function stlPanel(el) {
  panel.append(h('h3', null, 'STL object'));
  const rows = h('div', { class: 'rt-rows' },
    selectField('Units of the file', [['mm', 'Millimetres'], ['cm', 'Centimetres'], ['m', 'Metres'], ['in', 'Inches'], ['other', 'Other (mm per unit)']], () => el.units || 'mm',
      v => { el.units = v; if (v !== 'other') el.scale = STL_UNITS[v]; meshHullCache.delete(el.id); }, { wide: true }));
  if (el.units === 'other') rows.append(param('mm per unit', el, 'scale'));
  const cid = 'rtf' + setFid(fid + 1), ci = h('input', { type: 'color', id: cid, value: el.colour || '#8a8f96' });
  ci.addEventListener('change', () => { checkpoint(); el.colour = ci.value; changed(false); });
  rows.append(h('div', { class: 'rt-f' }, h('label', { for: cid }, 'Colour'), ci));
  panel.append(rows);
  panel.append(readoutBox('stl'));
  const fi = h('input', { type: 'file', accept: '.stl,.STL', hidden: true });
  fi.addEventListener('change', () => { const f = fi.files[0]; if (f) importStl(f, null, el); fi.value = ''; });
  panel.append(fi, h('div', { class: 'rt-actions', style: 'margin-top:0.5rem' }, h('button', { type: 'button', class: 'rt-btn', onclick: () => fi.click() }, 'Replace its shape from a .stl file\u2026'),
    acctMark(h('button', { type: 'button', class: 'rt-btn', onclick: () => replaceShapeFromCloud(el) }, 'From my files\u2026'), 'use the files in your cloud folders')));
  const from = shapeSourceLine(el);
  if (from) panel.append(from);
  const M = el.mesh;
  if (M) panel.append(h('p', { class: 'note', style: 'margin-top:0.5rem' }, M.n + ' triangles' + (M.orig ? ', simplified from the file\u2019s ' + M.orig + ' (to detail of ' + M.cell + ' file units) so it saves with the bench' : '') +
    ', ' + Math.max(1, Math.round(M.data.length / 1024)) + ' KB with the bench' + (M.file ? ', from ' + M.file : '') + '.'));
  panel.append(helpLine('An opaque CAD object: rays and beams that meet it stop there.', ['An opaque object brought in from CAD (a mount, a housing, a baffle): every ray that meets it stops there, met against its triangles in 3D, and a Gaussian beam whose centre meets it ends there. Size, colour and place are yours; its facing, tip and roll turn it as any part. A beam that only grazes its edge is not cut by it: use a stop for that.'], 'note', 'margin-top:0.5rem'));
}

const hitStl = (el, lx, ly, tol) => inPolygon(meshHull(el), lx, ly, tol);

export const STL_UI = {
  draw: drawStl, hit: hitStl, panel: stlPanel, rank: 4,
};
