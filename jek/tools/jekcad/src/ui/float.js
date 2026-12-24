import { toWorld } from '../engines/kernel.js';
import { entOutline } from '../core/sketch-tools.js';
import { app, on } from './app.js';
import { V, animateTo, qrot, redraw, viewNow } from './view3d.js';

/* ==========================================================================
   The panels over the view: a feature's, a mate's and the sketch tools' own (.cad-dialog, whoever makes them)
   A panel is dragged by its head, anywhere in the view, and stays where it was put, as does the next one in this visit;
   a window made smaller pushes it back into sight, and one made larger lets it go back. What the panel says of its size
   is the stage's to limit (style.css: only its middle scrolls). As a panel opens, the model is moved out from under it,
   by as little as clears it, where there is room beside the panel; a model looked at from close to is left as it is.
   ========================================================================== */
const GAP = 4, FOOT = 32;                            // px kept round a panel; under it, the tabs
let put = null;                                     // where a panel was put: { x, y } in the stage (null: at the left)
const panels = () => [...document.querySelectorAll('#stage > .cad-dialog')].filter(p => !p.hidden);
function placeAll() {
  const st = document.getElementById('stage'), W = st.clientWidth, H = st.clientHeight, now = panels();
  for (const p of now) {
    p.style.maxHeight = Math.max(120, H - GAP - FOOT) + 'px';
    if (!put) { p.style.left = p.style.top = ''; continue; }
    p.style.left = Math.max(GAP, Math.min(put.x, W - p.offsetWidth - GAP)) + 'px';
    p.style.top = Math.max(GAP, Math.min(put.y, H - p.offsetHeight - FOOT)) + 'px';
  }
  // what the panel leaves of the view, at its wider side: zoom to fit and what the page says keep to it
  const p = now[0], room = p && W - p.offsetWidth > 260 ? roomBeside(p, W) : null;
  V.inset = room ? { l: room[0], r: W - room[1] } : { l: 0, r: 0 };
  st.classList.toggle('panel-put', !!p && !!put);
  if (room && put) { const r = [room[0], Math.min(room[1], W - 140)]; st.style.setProperty('--says-x', (r[0] + r[1]) / 2 + 'px'); st.style.setProperty('--says-w', Math.max(160, r[1] - r[0] - 20) + 'px'); }
}
function roomBeside(p, W) { const l = p.offsetLeft, r = l + p.offsetWidth; return l > W - r ? [0, l] : [r, W]; }
/* what is worked on, in the world: the parts, else the sketches shown, else the planes; in a sketch, its own shapes */
function thingsAt() {
  const ofSketch = (f, F) => f.ents.slice(0, 400).flatMap(e => entOutline(e, 16).map(uv => toWorld(F, uv)));
  if (app.sketch) return app.sketch.F ? ofSketch(app.sketch.f, app.sketch.F) : [];
  const out = [...V.parts.values()].flatMap(o => { const b = o.userData.p.bbox; return [0, 1, 2, 3, 4, 5, 6, 7].map(k => [b[k & 1][0], b[k >> 1 & 1][1], b[k >> 2][2]]); });
  if (out.length || app.asm || app.drw) return out;
  const fr = (app.result && app.result.frames) || {}, sk = app.doc.features.filter(f => f.type === 'sketch' && !f.hide && fr[f.id]).flatMap(f => ofSketch(f, fr[f.id]));
  return sk.length ? sk : V.overlays;
}
function clearOf(p) {
  const v = viewNow(), pts = thingsAt();
  if (!pts.length || app.drw) return;
  const x = qrot(v.q, [1, 0, 0]), y = qrot(v.q, [0, 1, 0]), px = V.h / (2 * v.hh), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const us = pts.map(q => (dot(q, x) - dot(v.target, x)) * px + V.w / 2), vs = pts.map(q => (dot(v.target, y) - dot(q, y)) * px + V.h / 2);
  const x0 = Math.min(...us), x1 = Math.max(...us), y0 = Math.min(...vs), y1 = Math.max(...vs), l = p.offsetLeft, r = l + p.offsetWidth;
  if (x0 > r || x1 < l || y0 > p.offsetTop + p.offsetHeight || y1 < p.offsetTop) return;
  const [a, b] = roomBeside(p, V.w), lo = a + 14, hi = b - 14, w = x1 - x0, room = hi - lo;
  if (room < 160) return;
  // (wider than the room: made smaller if all of it was in sight, and left if it was not)
  const f = w <= room ? 1 : x0 >= -20 && x1 <= V.w + 20 ? w / room : 0;
  if (!f) return;
  // where its middle goes: as near to where it was as clears the panel
  const m = (x0 + x1) / 2, to = Math.max(lo + w / f / 2, Math.min(hi - w / f / 2, m)), my = (y0 + y1) / 2, hh = v.hh * f, off = [(m - V.w / 2) / px - (to - V.w / 2) * f / px, f === 1 ? 0 : (my - V.h / 2) / px * (1 - f)];
  animateTo(v.q, v.target.map((t, i) => t + x[i] * off[0] - y[i] * off[1]), hh);
}
function dragStart(e) {
  const head = e.button === 0 && e.target.closest('.cad-dialog > .cad-fhead');
  if (!head || e.target.closest('input, button, select, a')) return;
  const p = head.parentElement, from = { x: p.offsetLeft - e.clientX, y: p.offsetTop - e.clientY };
  e.preventDefault();
  // (on the window: the panel may be made again under the pointer)
  const move = ev => { const st = document.getElementById('stage'); put = { x: Math.min(ev.clientX + from.x, st.clientWidth), y: Math.min(ev.clientY + from.y, st.clientHeight) }; placeAll(); };
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); document.body.classList.remove('cad-dragging'); redraw(); };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  document.body.classList.add('cad-dragging');
}
export function wireFloat() {
  const st = document.getElementById('stage'), seen = new Set(), size = new ResizeObserver(placeAll);
  let open = new Set();
  st.addEventListener('pointerdown', dragStart);
  size.observe(st);
  const look = () => {
    const now = panels();
    for (const p of st.querySelectorAll(':scope > .cad-dialog')) if (!seen.has(p)) { seen.add(p); size.observe(p); }
    for (const p of seen) if (!p.isConnected) { seen.delete(p); size.unobserve(p); }
    placeAll();
    // (a panel made again as something in it changes is not one opened; a text's or a picture's size is not picked from the view)
    const ids = new Set(now.map(p => p.id));
    for (const p of now) if (!open.has(p.id) && p.id !== 'skEdit') clearOf(p);
    open = ids;
  };
  new MutationObserver(look).observe(st, { childList: true });
  for (const p of st.querySelectorAll(':scope > .cad-dialog')) new MutationObserver(look).observe(p, { attributes: true, attributeFilter: ['hidden'] });
  on('editing', placeAll);
}
