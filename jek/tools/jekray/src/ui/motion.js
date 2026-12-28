import { TEST_MODE } from '../../../shared/core/runtime.js';
import { h } from '../../../shared/ui/dom.js';
import { requestRender } from './render.js';
import { phoneSheet } from './panel.js';

/* ==========================================================================
   Motion
   A part put on the bench comes down the last of the way; the Bench panel, a part's panel and the Sweeps slide. It is
   all in the drawing: the part is where it was put, and the bench has its new size, from the first frame, so nothing
   waits for it and the bench is sized once. None of it for someone whose computer asks for less motion.
   ========================================================================== */
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/* (the test pages look at a picture as soon as it is made: still, unless a check asks for motion) */
export const motionOn = () => (!TEST_MODE || document.documentElement.dataset.rtMotion === 'on') && !calm();

/* ---------- a part put down ---------- */
const SETTLE_MS = 180;
let coming = null;                                          // { id, t0 }: the part coming down, from its first frame
export function settle(id) { if (motionOn()) { coming = { id, t0: 0 }; requestRender(); } }
/* how much of its height a part has still to come down (1: all of it, 0: it stands), and the next frame asked for */
export function settleLeft(id) {
  if (!coming || coming.id !== id) return 0;
  const now = performance.now();
  // (timed from after its first frame, which makes its model and works out its light, and can be the slowest by far)
  if (!coming.seen) { coming.seen = true; return 1; }
  if (!coming.t0) coming.t0 = now;
  const u = (now - coming.t0) / SETTLE_MS;
  if (u >= 1) { coming = null; return 0; }
  return (1 - u) ** 3;
}
export const settling = () => (coming ? coming.id : null);

/* ---------- the panels and the Sweeps ---------- */
const SLIDE_MS = 170, EASE = 'cubic-bezier(.2,.8,.2,1)';
let slides = 0;                                           // (how many, for the checks)
export const slidesMade = () => slides;
/* a box watched: shown, it slides in from its side; put away, an empty one like it slides out over the bench, which has
   its room already */
function slideWatch(el, from) {
  if (!el) return;
  const shown = () => !el.hidden && el.style.display !== 'none';
  let was = shown(), at = null;
  new ResizeObserver(() => { const r = el.getBoundingClientRect(); if (r.width && r.height) at = r; }).observe(el);
  new MutationObserver(() => {
    const now = shown();
    if (now === was) return;
    was = now;
    if (!touched || !motionOn()) return;
    const off = { left: 'translateX(-100%)', right: 'translateX(100%)', down: 'translateY(100%)' }[from()];
    if (now) { slides++; el.animate([{ transform: off }, { transform: 'none' }], { duration: SLIDE_MS, easing: EASE }); return; }
    if (!at) return;
    slides++;
    const g = h('div', { class: 'rt-slideout', 'aria-hidden': 'true' });
    Object.assign(g.style, { left: at.left + 'px', top: at.top + 'px', width: at.width + 'px', height: at.height + 'px' });
    document.body.append(g);
    const gone = () => g.remove();
    g.animate([{ transform: 'none' }, { transform: off }], { duration: SLIDE_MS, easing: 'ease-in' }).finished.then(gone, gone);
  }).observe(el, { attributes: true, attributeFilter: ['style', 'hidden'] });
}
let touched = false;                                      // (the page opening puts its panels where they were left: no slide)
export function wireMotion() {
  if (typeof ResizeObserver !== 'function' || typeof document.body.animate !== 'function') return;
  for (const t of ['pointerdown', 'keydown']) document.addEventListener(t, () => { touched = true; }, { capture: true, once: true });
  slideWatch(document.getElementById('benchPanel'), () => (phoneSheet() ? 'down' : 'left'));
  slideWatch(document.getElementById('panel'), () => (phoneSheet() ? 'down' : 'right'));
  slideWatch(document.getElementById('sweepsDock'), () => 'down');
}
