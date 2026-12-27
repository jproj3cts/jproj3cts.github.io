import { shownBeams } from '../engines/travel.js';
import { mkCanvas } from '../core/constants.js';
import { fmtLen } from '../core/format.js';
import { V, project } from '../state/project.js';
import { fieldDec, lightOf } from '../state/elements.js';
import { H, W, ctx, getCss, glowOp, lightLayer, requestRender } from './render.js';
import { benchFrame, benchWhole, fieldFrames, fieldHeld } from './sweeps.js';
import { popKeyOf, popSources, popState } from '../engines/beam-tree.js';
import { CLOSEUP_MM, CLOSEUP_STEP, closeupImage } from '../engines/closeup.js';
import { popHeld, schedulePop } from './heavy.js';
import { fieldWorker, fwGiveUp, fwMismatch, fwRequest, midDrag } from '../page/workers.js';

/* ==========================================================================
   The close-up on the page: drawn over the bench when the view is close enough, worked out in
   the field worker when there is one. The pixels themselves: engines/closeup.js.
   ========================================================================== */

const closeState = { key: '', img: null, info: null, step: 2, timer: null };

/* Draws the close-up; returns true when it has taken over from the ordinary overlay. A new
   view is drawn coarse first, then refined once it has been still for a moment. */
export function drawCloseup(stale) {
  const s = V().scale, wmm = W / s;
  if (wmm >= CLOSEUP_MM) return false;
  const srcs = popSources();
  if (!srcs.length || fieldHeld()) return false;     // (a sweep's field still rendering: none shown)
  const key = popKeyOf(shownBeams(), srcs);
  if (key !== popState.key && fieldFrames.bench.has(key)) { popState.key = key; popState.result = benchFrame(key); popState.job = null; }
  // (a part dragged: the close-up last drawn stays until the part is let go and its own is worked out)
  const held = popHeld(key) && closeState.img && closeState.view.tab === project.tab;
  if (key !== popState.key || !popState.result) { if (!stale || midDrag()) schedulePop(); if (!held) return false; }
  const vkey = closeupKey(key);
  // a sweep rendered ahead has this frame's close-up already
  const pre = !held && closeState.key !== vkey && fieldFrames.closeup.get(vkey);
  if (pre) { Object.assign(closeState, pre, { key: vkey, asked: vkey }); clearTimeout(closeState.timer); }
  if (!stale && !held && closeState.key !== vkey && closeState.asked !== vkey) {
    closeState.asked = vkey;
    closeupCompute(vkey, srcs, 2 * CLOSEUP_STEP);
    clearTimeout(closeState.timer);
    closeState.timer = setTimeout(() => {
      if (closeState.asked === vkey && !(closeState.key === vkey && closeState.step <= CLOSEUP_STEP)) { closeupCompute(vkey, srcs, CLOSEUP_STEP); requestRender(); }
    }, 180);
  }
  // until the new one is ready (from the field worker), the last image, put where its view was
  if (!closeState.img) return false;
  const v0 = closeState.view, k = s / v0.s;
  ctx.save();
  ctx.globalCompositeOperation = glowOp();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(closeState.img, W / 2 + (v0.cx - V().cx) * s - v0.W / 2 * k, H / 2 - (v0.cy - V().cy) * s - v0.H / 2 * k,
    closeState.img.width * closeState.step * k, closeState.img.height * closeState.step * k);
  ctx.restore();
  const inf = closeState.info;
  ctx.fillStyle = lightLayer ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.75)';
  ctx.font = '11px ' + getCss('--jek-mono');
  ctx.textAlign = 'left';
  ctx.fillText('Close-up: the field on each pixel' + (inf.beams ? ', ' + inf.beams + ' beam' + (inf.beams === 1 ? '' : 's') : ', no beam here') +
    (inf.contrast !== null && inf.beams > 1 ? ' \u00b7 fringe contrast ' + inf.contrast.toFixed(3) : '') +
    (inf.lamN ? ' \u00b7 \u03bb/2n = ' + fmtLen(inf.lamN / 2) : ''), 14, closeupCaptionY());
  return true;
}

export const closeupView = () => ({ cx: V().cx, cy: V().cy, s: V().scale, W, H, tab: project.tab });
export const closeupKey = (key, view = closeupView(), scale = lightOf().scale) => key.length + '|' + key.slice(0, 64) + '|' + [view.tab, view.cx, view.cy, view.s, view.W, view.H, scale].join(',');   // its image is drawn at the intensity scale

export const closeupOnShow = () => W / V().scale < CLOSEUP_MM && popSources().length > 0;

/* a close-up for the sweep's frames: the current view, its field, stored as drawCloseup keeps it */
export function closeupFrame(r, step, view = closeupView()) {
  const cv = mkCanvas(r.img.width, r.img.height);
  cv.getContext('2d').putImageData(r.img, 0, 0);
  return { img: cv, step, info: r.info, view };
}

/* the close-up's caption: just below the parts rail, however many rows it wraps to */
const closeupCaptionY = () => { const r = document.getElementById('rail'); return (r ? r.offsetHeight : 0) + 18; };

function closeupCompute(vkey, srcs, step) {
  const view = { cx: V().cx, cy: V().cy, s: V().scale, W, H, tab: project.tab }, log = fieldDec(lightOf().scale);
  const done = r => {
    const cv = mkCanvas(r.img.width, r.img.height);
    cv.getContext('2d').putImageData(r.img, 0, 0);
    Object.assign(closeState, { key: vkey, img: cv, step, info: r.info, view });
  };
  if (fieldWorker()) {
    fwRequest('closeup', 'closeup' + step, { key: popState.key, view, step, log }).then(r => {
      // a coarse answer never replaces a fine one of the same view
      if (!r || r.mismatch) {                       // dropped: ask again
        if (r) fwMismatch(false);
        if (closeState.asked === vkey && closeState.key !== vkey) { closeState.asked = null; requestRender(); }
        return;
      }
      fwMismatch(true);
      if (closeState.asked !== vkey || (closeState.key === vkey && closeState.step <= step)) return;
      done(r); requestRender();
    }).catch(err => { fwGiveUp(err); closeState.asked = null; requestRender(); });
    return;
  }
  done(closeupImage(benchWhole(popState.key).segs, view, step, log));
}
