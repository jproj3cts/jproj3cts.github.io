import { extraSel, project, selectedId, setExtraSel, setSelectedId } from '../state/project.js';
import { exporting, setExporting } from '../engines/trace.js';
import { DPR, H, W, ctx, draw, getCss, halfSize, requestRender, setCtx, setDPR, setH, setW } from './render.js';

/* ---------- a part's palette and picture ----------
   (what My parts kept, before its parts became projects in a My parts folder: a part pack's and a module's parts
   still use both) */
export const palOf = el => el.type === 'fcomp' ? 'fibre' : el.type === 'elec' ? 'elec' : el.type === 'pic' ? 'pic' : el.mmw ? 'rf' : 'free';
// a picture of the elements together, as the bench draws them, for the library
export function clipIcon(list, N = 64) {
  const cv = document.createElement('canvas'); cv.width = cv.height = N * 2;
  const c = cv.getContext('2d');
  c.setTransform(2, 0, 0, 2, 0, 0); c.fillStyle = getCss('--rt-bench'); c.fillRect(0, 0, N, N);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const e of list) {
    const r = Math.max(halfSize(e), e.type === 'fcomp' || e.type === 'elec' || e.type === 'pic' ? 9 : 0, e.type === 'source' ? 14 : 0, 4);
    x0 = Math.min(x0, e.x - r); x1 = Math.max(x1, e.x + r); y0 = Math.min(y0, e.y - r); y1 = Math.max(y1, e.y + r);
  }
  const keep = { ctx, W, H, DPR, view: project.view, sel: selectedId, extra: extraSel, exporting };
  try {
    setCtx(c); setW(N); setH(N); setDPR(2); setSelectedId(null); setExtraSel(new Set()); setExporting(true);
    project.view = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, scale: N * 0.86 / Math.max(x1 - x0, y1 - y0, 1) };
    for (const e of list) draw(e);
    const url = cv.toDataURL('image/png');
    return url.length <= 24000 ? url : null;
  } catch (err) { return null; }
  finally { setCtx(keep.ctx); setW(keep.W); setH(keep.H); setDPR(keep.DPR); project.view = keep.view; setSelectedId(keep.sel); setExtraSel(keep.extra); setExporting(keep.exporting); requestRender(); }
}
