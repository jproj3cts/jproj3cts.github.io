import { h } from '../../../shared/ui/dom.js';
import { infoDialog } from './panel.js';
import { selection } from './render.js';
import { APP_VERSION } from './news.js';
import { exportLayout } from '../io/layout.js';
import { V3D } from './view3d.js';

/* ---------- The menus' windows ----------
   The menu bar keeps to what is used often; a few items stand for several. Picture of the bench… (File › Export) holds
   the six layout pictures, About JEKray… (Help) the citation, the licence and the website, and Optics designer… (Tools)
   designs the selection, or starts a new design. The items they stand for are still in the page, in #menuPool, under
   their menu's path: Search commands finds them there, and these windows click them, so each keeps its own wiring. */

const poolItem = id => document.getElementById(id);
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
  document.getElementById('btnExportPicture').addEventListener('click', () => setTimeout(showPicture));
  document.getElementById('btnAbout').addEventListener('click', () => setTimeout(showAboutJekray));
  document.getElementById('btnOptics').addEventListener('click', () => setTimeout(opticsDesigner));
  // the pool's own pictures (found by Search commands)
  document.getElementById('menuPool').addEventListener('click', e => { const b = e.target.closest('[data-export]'); if (b) exportLayout(b.dataset.export, !!b.dataset.view); });
}
