/* What has been typed in a number box and is not on the bench yet: a number with its unit, taken once it is finished, a
   servo's setting, which waits for a pause in the typing (ui/panel.js numInput), or an entry in a table that is taken on leaving
   its box. Whatever reads the bench, or puts another in its place, has to have it first. So it is taken here, in one place,
   as leaving the box would, before anything else hears of: a shortcut (Ctrl+S), a click outside the box (a phone leaves the
   caret where it is, and a script's click moves none), a file dropped, another address, and the page hidden, left or closed;
   and by takeTyped() where the bench is changed or read by a call (Undo, a step begun, a bench opened, a script's J) */
let waiting = null;                      // { box, take }
let taking = false;
/* box: the one typed in; take: puts what it holds on the bench */
export const typedWaits = (box, take) => { waiting = { box, take }; };
export const typedDone = box => { if (waiting && waiting.box === box) waiting = null; };
export function takeTyped() {
  if (!waiting || taking) return;
  const w = waiting; waiting = null; taking = true;
  try { w.take(); } finally { taking = false; }
}
/* the box's own reading of its entry, which begins an Undo step of its own: not to be taken again from inside it */
export function whileTaking(fn) { const was = taking; taking = true; try { return fn(); } finally { taking = was; } }
// (the keys that work on the text itself: copying half an entry does not finish it)
const TEXT_KEYS = /^(a|c|v|x|z|y|arrow.*|home|end|backspace|delete|insert|control|meta|shift|alt)$/i;
/* once, from boot.js, before any other module listens to the window */
export function wireTyped() {
  const on = (t, f, at = window) => at.addEventListener(t, f, { capture: true });
  on('keydown', e => { if ((e.ctrlKey || e.metaKey) && !TEXT_KEYS.test(e.key)) takeTyped(); });
  on('click', e => { if (waiting && !(e.target instanceof Node && waiting.box.contains(e.target))) takeTyped(); });
  for (const t of ['drop', 'hashchange', 'popstate', 'beforeunload', 'pagehide', 'freeze']) on(t, takeTyped);
  on('visibilitychange', () => { if (document.visibilityState === 'hidden') takeTyped(); });
}
