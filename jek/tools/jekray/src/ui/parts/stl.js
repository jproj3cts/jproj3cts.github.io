import { TEST_MODE } from '../../../../shared/core/runtime.js';
import { STL_UNITS, meshHull, meshHullCache, meshMark } from '../../core/stl.js';
import { meshTopView, topViewAsk, topViewKeep, topViewMade } from '../../core/topview.js';
import { WORKERS_OK, newAppWorker } from '../../page/workers.js';
import { frame } from '../../core/mask.js';
import { bodyInk, ctx, paintKeptView, pathLocal, requestRender, selInk } from '../render.js';
import { exporting, loadGen } from '../../engines/trace.js';
import { inPolygon } from '../pointer.js';
import { helpLine, fid, panel, param, selectField, setFid } from '../panel.js';
import { h } from '../../../../shared/ui/dom.js';
import { materialRows, readoutBox } from '../panels.js';
import { changed } from '../actions.js';
import { checkpoint } from '../tabs.js';
import { importStl } from '../experimental.js';
import { replaceShapeFromCloud, shapeSourceLine } from '../../io/cloud-files.js';
import { acctMark } from '../../../../shared/ui/pro.js';

/* STL object on the page: drawn on the bench, picked by the pointer, edited in its panel. What it is: parts/stl.js */

/* A body's view from above is worked out in a worker (two of them, up to four on a computer of eight cores): a tenth of a second each here, several times that on a
   slow computer, and an example opens with a dozen mounts. Until its own is there a body is drawn by the last one it had (a
   mount a sweep tips), or by its hull; asked for again meanwhile, only the way it stands last is worked out. A figure or a
   file has them all at once, and so has a page with no worker. */
const VW = { lanes: Array.from({ length: Math.max(2, Math.min(4, Math.floor((typeof navigator !== 'undefined' && navigator.hardwareConcurrency || 4) / 2))) }, () => ({ w: null, busy: null })), failed: false, seq: 0, want: new Map(), last: new Map(), rest: 0, gen: 0 };
export const viewsWaiting = () => VW.want.size > 0 || VW.lanes.some(L => L.busy);
const viewWorkers = () => !VW.failed && !TEST_MODE && WORKERS_OK;
function viewsEnd() { for (const L of VW.lanes) { if (L.w) L.w.terminate(); L.w = L.busy = null; } }
function viewsFail() { VW.failed = true; VW.want.clear(); viewsEnd(); requestRender(); }
function viewWorker(L) {
  if (L.w) return;
  L.w = newAppWorker();
  L.w.onmessage = e => { const B = L.busy; if (!B || e.data.id !== B.id) return; if (!e.data.view) { viewsFail(); return; } L.busy = null; topViewKeep(B.key, e.data.view); requestRender(); viewNext(); };
  L.w.onerror = e => { e.preventDefault(); viewsFail(); };
}
function viewNext() {
  clearTimeout(VW.rest);
  for (const L of VW.lanes) while (!L.busy && VW.want.size) {
    const [id, el] = VW.want.entries().next().value; VW.want.delete(id);
    const q = topViewMade(el) ? null : topViewAsk(el); if (!q || VW.lanes.some(o => o.busy && o.busy.key === q.key)) continue;
    try { viewWorker(L); L.busy = { id: ++VW.seq, key: q.key }; L.w.postMessage({ id: VW.seq, kind: 'topview', args: { T: q.T, tip: q.tip, roll: q.roll } }); } catch (err) { viewsFail(); return; }
  }
  // (none asked for in a while: the workers let go)
  if (!viewsWaiting()) VW.rest = setTimeout(() => { if (!viewsWaiting()) viewsEnd(); }, 20000);
}
function viewSoon(el) {
  const mark = el.mesh ? meshMark(el.mesh) : '';
  if (exporting || !el.mesh || topViewMade(el) || !viewWorkers()) {
    const v = meshTopView(el);
    if (v && el.mesh) VW.last.set(el.id, { mark, v });
    return v;
  }
  // (another bench: what the one before it still waited for is let go, or this one's came after all of it)
  if (VW.gen !== loadGen) { VW.gen = loadGen; VW.want.clear(); }
  VW.want.set(el.id, el); viewNext();
  const was = VW.last.get(el.id);
  return was && was.mark === mark ? was.v : null;
}

/* an imported body from above, as a drawing of it: what it covers filled (its holes left open), its
   outline and its sharp edges over that, less what a higher part of it hides (core/topview.js).
   Lines keep their width on screen; the inner ones fade out as the body gets small. */
function drawStl(el, sel) {
  const f = frame(el), tv = viewSoon(el);
  if (!tv || !tv.loops.length) {                        // nothing to see from above (or no shape yet): its hull
    pathLocal(f, meshHull(el), true);
    ctx.fillStyle = (el.colour || '#8a8f96') + 'cc'; ctx.fill();
    ctx.strokeStyle = sel ? selInk() : 'rgba(0,0,0,0.6)'; ctx.lineWidth = sel ? 2.2 : 1.2; ctx.stroke();
    return;
  }
  // (a clear one: glass's colour unless given its own)
  // lines dark on a light body, light on a dark one (a black anodised mount), so they stand out either way
  const hex = el.material && (!el.colour || el.colour === '#8a8f96') ? '#a9d8e6' : /^#[0-9a-f]{6}$/i.test(el.colour || '') ? el.colour : '#8a8f96', lum = (0.299 * parseInt(hex.slice(1, 3), 16) + 0.587 * parseInt(hex.slice(3, 5), 16) + 0.114 * parseInt(hex.slice(5, 7), 16)) / 255;
  const ink = bodyInk(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16));
  paintKeptView(el.id, f, tv, el.scale || 1, { fill: hex, line: 'rgba(' + ink + ',0.75)', fold: a => 'rgba(' + ink + ',' + (0.42 * a).toFixed(3) + ')', tone: 1, sel }, hex + sel);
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
  // what it is made of: opaque (a mount, a housing), or a glass or plastic it is clear in (a printed light pipe, a lens)
  if (!el.stock) {
    rows.append(selectField('Made of', [['opaque', 'Opaque'], ['clear', 'Glass or plastic']], () => (el.material ? 'clear' : 'opaque'),
      v => { if (v === 'clear') { if (!el.material) el.material = { glass: 'PMMA' }; } else delete el.material; }, { wide: true }));
  }
  panel.append(rows);
  if (el.material && !el.stock) panel.append(materialRows(el));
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
  if (el.material) panel.append(helpLine('A clear solid: its faces refract as any glass\u2019s.', ['A solid of the glass or plastic chosen, brought in from CAD (a printed light pipe, a moulded lens, a window in a housing): a ray meeting it, in 3D, meets the face of it there as a flat surface of its glass, refracting by Snell\u2019s law with the Fresnel loss of each polarisation, reflecting totally inside past the critical angle and absorbed on its way through as the material sets. A Gaussian beam goes through as through any glass part. Its faces are the triangles of the file, so a curved face is as smooth as the file made it: a lens from CAD focuses as its facets let it. The solid must be closed; the way its faces are wound does not matter.'], 'note', 'margin-top:0.5rem'));
  else panel.append(helpLine('An opaque CAD object: rays and beams that meet it stop there.', ['An opaque object brought in from CAD (a mount, a housing, a baffle): every ray that meets it stops there, met against its triangles in 3D, and a Gaussian beam whose centre meets it ends there. Size, colour and place are yours; its facing, tip and roll turn it as any part. A beam that only grazes its edge is not cut by it: use a stop for that.'], 'note', 'margin-top:0.5rem'));
}

const hitStl = (el, lx, ly, tol) => inPolygon(meshHull(el), lx, ly, tol);

export const STL_UI = {
  draw: drawStl, hit: hitStl, panel: stlPanel, rank: 4,
};
