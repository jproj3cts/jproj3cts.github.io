import { h } from '../../../shared/ui/dom.js';
import { infoDialog } from './panel.js';
import { benchStyleShown, selection } from './render.js';
import { lightMenuShown } from './panel-cavity.js';
import { APP_VERSION } from './news.js';
import { exportLayout } from '../io/layout.js';
import { V3D } from './view3d.js';

/* ---------- The menus' windows ----------
   The menu bar keeps to what is used often; a few items stand for several. Display… (View) holds how the bench is
   drawn, Picture of the bench… (File › Export) the six layout pictures, About JEKray… (Help) the citation, the
   licence and the website, and Optics designer… (Tools) designs the selection, or starts a new design. The items they
   stand for are still in the page, in #menuPool, under their menu's path: Search commands finds them there, and
   these windows click them, so each keeps its own wiring and its tick. */

const poolItem = id => document.getElementById(id);
const ticked = id => poolItem(id).getAttribute('aria-checked') === 'true';

// a row ticked as its item is, and clicking it as the menu did
function tickRow(id, label, again) {
  const c = h('input', { type: 'checkbox' });
  c.checked = ticked(id);
  c.addEventListener('change', () => { poolItem(id).click(); setTimeout(again); });
  return h('label', { class: 'rt-check', style: 'margin-top:0.35rem', title: poolItem(id).title || null }, c, label);
}

export function showDisplay() {
  lightMenuShown(); benchStyleShown();
  const again = () => { if (document.getElementById('infoDialog').open && document.getElementById('infoTitle').textContent === 'Display') showDisplay(); };
  const btn = (id, text) => h('button', { type: 'button', class: 'rt-btn', title: poolItem(id).title || null, onclick: () => poolItem(id).click() }, text);
  const themes = [...document.querySelectorAll('#themeMenu [data-theme]')];
  const theme = h('select', { id: 'rtDisplayTheme' }, ...themes.map(b => h('option', { value: b.dataset.theme }, b.textContent.replace('\u2713', '').trim())));
  const on = themes.find(b => b.getAttribute('aria-checked') === 'true'); if (on) theme.value = on.dataset.theme;
  theme.addEventListener('change', () => { const b = document.querySelector('#themeMenu [data-theme="' + theme.value + '"]'); if (b) b.click(); setTimeout(again); });
  const look = poolItem('btnRayLook'), in3d = V3D.active();
  infoDialog('Display', [
    h('p', { class: 'note', style: 'margin-top:0' }, 'How the bench is drawn. None of it changes what the parts read.'),
    h('h3', null, 'The light'),
    tickRow('btnLightFade', 'Fade weak rays and beams', again),
    ...(look && !look.hidden ? [h('div', { style: 'margin-top:0.5rem' }, btn('btnRayLook', 'How the rays look\u2026'))] : []),
    h('h3', null, 'Names'),
    // (in 3D its own switch, and the 2D bench's three greyed: they change nothing there)
    ...(in3d ? [tickRow('btnNames3d', 'Names in 3D', again), h('p', { class: 'note', style: 'margin:0.5rem 0 0' }, 'These are for the bench in 2D:')] : []),
    h('fieldset', { class: 'rt-plainset', id: 'rtDisplayNames2d', disabled: in3d ? '' : null },
      tickRow('btnNames', 'Names on the bench', again),
      h('div', { style: 'display:flex;gap:0.5rem;margin-top:0.3rem' }, btn('btnNamesUp', 'Larger names'), btn('btnNamesDown', 'Smaller names')),
      tickRow('btnNamesFixed', 'A fixed size on screen', again)),
    h('h3', null, 'The bench'),
    tickRow('btnHoles', 'Grid holes on the bench', again),
    tickRow('btnRailToggle', 'Parts rail on the bench', again),
    h('div', { class: 'rt-rows', style: 'margin-top:0.5rem' }, h('div', { class: 'rt-f' }, h('label', { for: 'rtDisplayTheme' }, 'Theme'), theme)),
    h('p', { class: 'note' }, 'The theme and the rail are yours, kept in this browser; the grid holes, the names and the fading are kept with the bench.')]);
}

const PIC_LAST = { fmt: 'png', area: 'all' };           // what was chosen last, for the visit
export function showPicture() {
  const P = PIC_LAST, in3d = V3D.active(), lines = [];
  const radio = (name, v, text, set, on) => {
    const c = h('input', { type: 'radio', name });
    c.checked = on; c.addEventListener('change', () => { if (c.checked) set(v); });
    if (name === 'rtPicFmt' && v !== 'png') lines.push(c);
    return h('label', { class: 'rt-check', style: 'margin-top:0.3rem' }, c, text);
  };
  // (the 3D view comes as pixels alone)
  const pixels = () => { const only = in3d && P.area === 'view'; for (const c of lines) { c.disabled = only; if (only && c.checked) document.querySelector('input[name="rtPicFmt"]').click(); } };
  infoDialog('Picture of the bench', [
    h('h3', null, 'What'),
    radio('rtPicArea', 'all', in3d ? 'The whole bench, from above' : 'The whole bench', v => { P.area = v; pixels(); }, P.area === 'all'),
    radio('rtPicArea', 'view', in3d ? 'The 3D view as it is now, a PNG' : 'What is on the screen now', v => { P.area = v; pixels(); }, P.area === 'view'),
    h('h3', null, 'As'),
    radio('rtPicFmt', 'png', 'PNG, a picture', v => { P.fmt = v; }, P.fmt === 'png'),
    radio('rtPicFmt', 'svg', 'SVG, vector lines for editing', v => { P.fmt = v; }, P.fmt === 'svg'),
    radio('rtPicFmt', 'pdf', 'PDF, vector lines for printing', v => { P.fmt = v; }, P.fmt === 'pdf'),
    h('p', { class: 'note' }, 'For a journal figure, a technical drawing or a slide, File \u203a Export \u203a Figure\u2026 lays the bench out for it.'),
    h('div', { class: 'rt-actions', style: 'margin-top:0.6rem' }, h('button', { type: 'button', class: 'rt-btn primary', id: 'rtPicGo',
      onclick: () => { document.getElementById('infoDialog').close(); exportLayout(P.fmt, P.area === 'view'); } }, 'Export the picture'))]);
  pixels();
}

export function showAboutJekray() {
  const link = (href, text, blank) => h('a', { class: 'rt-link', href, target: blank ? '_blank' : null, rel: blank ? 'noopener' : null }, text);
  infoDialog('About JEKray', [
    h('p', { style: 'margin-top:0' }, 'JEKray ' + APP_VERSION + ', a bench simulator for optics, fibre and electronics, made by JEK Systems. \u00a9 2025\u20132026 JEK Systems.'),
    h('p', null, link('/jek/products/design-software/jekray/', 'Its product page', true), ' \u00b7 ', link('jekray-licence.html', 'Licence', true), ' \u00b7 ', link('/jek/', 'JEK Systems website', true)),
    h('div', { class: 'rt-actions', style: 'margin-top:0.6rem' }, h('button', { type: 'button', class: 'rt-btn', onclick: () => poolItem('btnCite').click() }, 'Cite JEKray'))]);
}

// the selection, if it holds a part to design, else a new design
export function opticsDesigner() {
  const list = selection().filter(e => e.type !== 'source' && e.type !== 'screen' && e.type !== 'detector');
  poolItem(list.length ? 'btnLensOfSel' : 'btnNewLens').click();
}

/* the page's wiring for this module: done once, from boot.js, after every module is loaded */
export function wireMenus() {
  // Return in the bench's title is done with it, as leaving it is
  document.getElementById('projName').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) e.target.blur(); });
  document.getElementById('btnDisplay').addEventListener('click', () => setTimeout(showDisplay));
  document.getElementById('btnExportPicture').addEventListener('click', () => setTimeout(showPicture));
  document.getElementById('btnAbout').addEventListener('click', () => setTimeout(showAboutJekray));
  document.getElementById('btnOptics').addEventListener('click', () => setTimeout(opticsDesigner));
  // the pool's own pictures (found by Search commands)
  document.getElementById('menuPool').addEventListener('click', e => { const b = e.target.closest('[data-export]'); if (b) exportLayout(b.dataset.export, !!b.dataset.view); });
}
