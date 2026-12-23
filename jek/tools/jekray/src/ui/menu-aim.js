/* ---------- A submenu stays while the pointer heads for it ----------
   A submenu opens as its row is pointed at (style.css .rt-sub). The straight way from the row to one of its items crosses
   the rows under it, or leaves the menu at its foot, and the submenu shut on the way. So while the pointer goes on inside
   the triangle between where it left the row and the submenu's near edge, the submenu is held (rt-held) and no other of
   the menu opens (rt-aiming). Out of the triangle, or at rest in it, the row under the pointer has its way. A mouse's
   alone: the keyboard opens a submenu by its focus, a finger by its tap. */
const AIM_REST = 300, AIM_ROOM = 12;                       // ms at rest before it lets go; px of room over and under the submenu
export function inAim(p, a, r) {
  // (the near edge: the side of the submenu the row is on)
  const ex = r.left >= a.x ? r.left : r.right, t = (p.x - a.x) / (ex - a.x);
  if (!(t >= 0 && t <= 1)) return false;
  return p.y >= a.y + (r.top - AIM_ROOM - a.y) * t - 3 && p.y <= a.y + (r.bottom + AIM_ROOM - a.y) * t + 3;
}
export function wireMenuAim() {
  let sub = null, at = null, box = null, held = [], rest = 0;
  const letGo = () => { clearTimeout(rest); for (const [n, c] of held) n.classList.remove(c); held = []; };
  document.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const over = e.target && e.target.closest ? e.target.closest('.rt-sub') : null, p = { x: e.clientX, y: e.clientY };
    if (sub && over !== sub && !sub.contains(over)) {
      if (box && inAim(p, at, box)) {
        // (held with the rows it is under, a submenu's own submenu)
        if (!held.length) for (let n = sub; n; n = n.parentElement.closest('.rt-sub')) { held.push([n, 'rt-held'], [n.parentElement, 'rt-aiming']); }
        for (const [n, c] of held) n.classList.add(c);
        clearTimeout(rest); rest = setTimeout(() => { sub = null; letGo(); }, AIM_REST);
        return;
      }
    }
    letGo();
    // (where its submenu is, taken while the pointer is on the row: by the first move off it, it has shut. None where
    // the submenu opens in place, a narrow window)
    sub = over; at = p;
    const m = over && over.querySelector(':scope > .rt-menu');
    box = m && m.getClientRects().length && getComputedStyle(m).position === 'absolute' ? m.getBoundingClientRect() : null;
  });
}
