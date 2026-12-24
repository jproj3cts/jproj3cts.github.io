import { TEST_MODE } from '../../../shared/core/runtime.js';

/* The second click of a double click whose first shut what it was on (a menu's item, a window's Close): it would land on
   whatever is behind, which nobody clicked. A press at the same place, within a double click's time of a press inside a
   menu, a window or a dock that has gone since, does nothing at all; every other double click is as it was. */
const SHUTS = 'dialog, [role="dialog"], [role="menu"], .rt-menu, .rt-flyout, .rt-dock', PRESS_MS = 500, PRESS_PX = 6;
const SWALLOWED = ['mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'contextmenu'];
const onShow = el => el.isConnected && (el.tagName !== 'DIALOG' || el.open) && el.getClientRects().length > 0;
const shutBox = el => (el && el.closest ? el.closest(SHUTS) : null);
/* the box itself again, only drawn anew: the press is for it */
const sameShut = (el, was) => { const b = shutBox(el); return !!b && b.className === was.className && b.id === was.id; };
/* A button that turns about, opening and shutting a menu or playing and pausing a sweep, takes a double click as one
   click: the second undid the first */
const TURNS = '[aria-haspopup]:not(.rt-sub), .rt-play';
export function wireSecondPress() {
  if (TEST_MODE) return;                       // (the tests' own events come one on the other, all at one place)
  let last = null, eating = false;
  const swallow = e => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };
  window.addEventListener('pointerdown', e => {
    const now = performance.now(), was = last;
    eating = false;
    if (was && now - was.t < PRESS_MS && Math.hypot(e.clientX - was.x, e.clientY - was.y) <= PRESS_PX && !onShow(was.box) && !sameShut(e.target, was.box)) {
      eating = true; was.t = now; swallow(e); return;                          // (a third press the same)
    }
    const box = shutBox(e.target);
    last = box && e.button === 0 ? { t: now, x: e.clientX, y: e.clientY, box } : null;
  }, true);
  for (const t of SWALLOWED) window.addEventListener(t, e => {
    if (!eating) return;
    if (e.detail === 0 && t === 'click') return;                           // (a click by the keyboard, or a script's)
    swallow(e); if (t === 'dblclick') eating = false;
  }, true);
  window.addEventListener('click', e => { if (e.detail === 2 && e.target.closest && e.target.closest(TURNS)) swallow(e); }, true);
  window.addEventListener('keydown', () => { eating = false; last = null; }, true);
}
