import { project } from '../state/project.js';
import { lightMode } from '../state/elements.js';
import { applyLight, LIGHT_ITEMS } from './panel-cavity.js';
import { fitTimeView, viewSwitchShown } from './view-switch.js';
import { h } from '../../../shared/ui/dom.js';
import { EMBED } from '../../../shared/core/runtime.js';
import { sayText, setProp } from './say.js';

/* The light the bench is worked out with, beside the 2D / 3D switch and drawn as it is: Rays | Gaussian beams |
   Diffracted field, the one in use marked. A press is Settings › Light's own (applyLight), as one Undo step. Where the
   three would run into the benches' tabs, or the bench is narrower than NARROW, the one in use stands alone and opens
   the three above it. An embed has no settings, so no switch. */
const NARROW = 600, SW_TAB = 48;       // (SW_TAB: the Sweeps dock's tab, as wide as in style.css)
const NAMES = { rays: 'Rays', gauss: 'Gaussian beams', field: 'Diffracted field' };
let S = null;

const openList = on => { setProp(S.list, 'hidden', !on); S.one.setAttribute('aria-expanded', String(on)); };
function pickLight(k) {
  const back = S.wrap.contains(document.activeElement) && S.small;
  applyLight(k); openList(false); lightSwitchShown();
  if (back) S.one.focus();
}
/* the light in use marked: asked at each drawing of the bench, so an Undo, a file opened and a script all show */
export function lightSwitchShown() {
  if (!project || !(S || makeSwitch())) return;
  viewSwitchShown();
  const m = lightMode();
  if (m === S.shown) return;
  S.shown = m;
  for (const [k, b] of S.wide) { b.classList.toggle('on', k === m); b.setAttribute('aria-pressed', String(k === m)); }
  for (const [k, b] of S.items) { b.classList.toggle('on', k === m); b.setAttribute('aria-checked', String(k === m)); }
  sayText(S.word, NAMES[m]);
}
/* the three side by side or the one alone, by the room between the tabs and the bench's right edge; what stands along the
   bench's foot (the tabs' own end, the pointer's x and y) is told how much the switches take, --rt-sw */
function fitSwitch() {
  const W = S.stage.clientWidth, view = S.view, v = view && !view.hidden ? view.offsetWidth : 0;
  if (!W) return;
  const tabs = S.tabs.scrollWidth, gap = 14;
  const small = W < NARROW || tabs + gap + S.three.offsetWidth + gap + v > W;
  if (small !== S.small) { S.small = small; S.wrap.classList.toggle('small', small); openList(false); }
  // (a phone: over the 2D / 3D switch, clear of the handle of the panels' sheet in the middle of the foot)
  const up = W < 480;
  S.wrap.classList.toggle('up', up);
  const own = up ? 0 : small ? S.one.offsetWidth : S.three.offsetWidth, right = v ? v + (up ? 0 : 10) : 0;
  S.wrap.style.right = (up ? 0 : right) + 'px';
  const at = right + own, time = fitTimeView(at, W - tabs - 2 * gap - at, up, fitSwitch);
  S.stage.style.setProperty('--rt-sw', at + time + 'px');
  // (the pointer's x and y stand between, while there is room for them, else over the switches)
  // (and the Sweeps dock's tab: in the middle of the bench, or as near it as the room between leaves; over them where there is none)
  const low = W - tabs - at - time >= SW_TAB + 2 * gap, up2 = tabs + at + time + 190 + (low ? SW_TAB + gap : 0) > W, tab = document.getElementById('btnSweepTab');
  S.stage.classList.toggle('rt-coordsup', up2);
  if (tab) {
    const lo = tabs + gap + SW_TAB / 2, hi = W - at - time - (up2 ? 0 : 190) - gap - SW_TAB / 2;
    tab.classList.toggle('high', !low);
    tab.style.setProperty('--sw-at', (low ? Math.max(lo, Math.min(hi, W / 2)) : W / 2) + 'px');
  }
}
/* how far up from the bench's foot to draw a line of words that reaches x px from its left, h px tall: at up, or higher where
   the switches stand in its way. They are measured again only when they have changed, not at every drawing */
const FOOT = { key: '', boxes: [] };
export function clearOfSwitches(x, up, h, W) {
  if (!S) return up;
  const on = [...S.stage.querySelectorAll('.rt-lightswitch, .rt-viewswitch .said')].filter(n => !n.hidden && !n.parentElement.hidden);
  const key = W + on.map(n => n.className + n.style.right + n.style.maxWidth + n.textContent.length).join();
  if (key !== FOOT.key) {
    const R = S.stage.getBoundingClientRect();
    FOOT.key = key; FOOT.boxes = on.map(n => n.getBoundingClientRect()).map(r => ({ left: r.left - R.left, foot: R.bottom - r.bottom, top: R.bottom - r.top })).sort((a, b) => a.foot - b.foot);
  }
  for (const b of FOOT.boxes) if (b.left < x && b.top > up - 6 && b.foot < up + h) up = b.top + 8;
  return up;
}
/* made at the bench's first drawing, once the 2D / 3D switch it stands beside is there */
function makeSwitch() {
  const stage = document.getElementById('stage'), tabs = document.getElementById('benchTabs');
  if (EMBED || !stage || !tabs) return false;
  const ALL = 'It is for all of the bench\u2019s tabs', title = id => document.getElementById(id).title + '. ' + ALL;
  const wide = LIGHT_ITEMS.map(([id, k]) => [k, h('button', { type: 'button', 'data-light': k, 'aria-pressed': 'false', title: title(id), onclick: () => pickLight(k) }, NAMES[k])]);
  const items = LIGHT_ITEMS.map(([id, k]) => [k, h('button', { type: 'button', role: 'menuitemradio', 'data-light': k, 'aria-checked': 'false', title: title(id), onclick: () => pickLight(k) }, NAMES[k])]);
  const word = h('span', null, ''), one = h('button', { type: 'button', class: 'on one', 'aria-haspopup': 'true', 'aria-expanded': 'false', title: 'The light: click for the other two. ' + ALL, onclick: () => openList(S.list.hidden) }, word);
  const three = h('div', { class: 'three' }, ...wide.map(w => w[1])), list = h('div', { class: 'list', role: 'menu', hidden: true }, ...items.map(w => w[1]));
  const wrap = h('div', { class: 'rt-v3dswitch rt-lightswitch', role: 'group', 'aria-label': 'Light: rays, Gaussian beams or the diffracted field' }, three, one, list);
  const view = stage.querySelector('.rt-v3dswitch');
  stage.append(wrap);
  S = { stage, view, tabs, wrap, three, one, word, list, wide, items, small: false, shown: null };
  document.addEventListener('pointerdown', e => { if (!S.list.hidden && !wrap.contains(e.target)) openList(false); }, true);
  wrap.addEventListener('keydown', e => { if (e.key === 'Escape' && !S.list.hidden) { e.stopPropagation(); openList(false); S.one.focus(); } });
  const seen = new ResizeObserver(fitSwitch);
  for (const n of [stage, tabs, three, one, view]) if (n) seen.observe(n);
  return true;
}
