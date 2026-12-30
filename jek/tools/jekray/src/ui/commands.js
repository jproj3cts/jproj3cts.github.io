import { EMBED } from '../../../shared/core/runtime.js';
import { h } from '../../../shared/ui/dom.js';
import { editCan } from './actions.js';
import { V3D } from './view3d.js';
import { selectEl } from './tabs.js';
import { project, typeLabel } from '../state/project.js';
import { PALETTE_NAMES, addPart, exp, palettesOn, partsOf } from './experimental.js';
import { examplesShown } from './news.js';
import { openDemo } from './tours.js';
import { driveFollows, setCycle, setView } from './drives.js';
import { PART_USES, partCalled } from './part-uses.js';

/* ---------- Search commands (Ctrl+K) ----------
   Every item of the bar's menus, found by its words and run as if it were clicked there: the menus stay
   the one place a command lives, and this reads them as they stand (an item hidden there is left out, one
   greyed there is shown greyed, a gated one carries its badge and asks as the menu's does). Typed words
   find the parts on the bench (picked), the parts too (added as the picker adds them) and the examples (opened as the
   gallery opens them). */
/* the everyday words for a menu's item, by its id or the Edit menu's name for it: searched, not shown */
const CMD_USES = {
  btnMeasure: 'distance length ruler angle how far', themeItem: 'display', btnNames: 'hide show labels', btnNamesUp: 'labels text', btnNamesDown: 'labels text', btnNamesFixed: 'labels text',
  btnTrue3d: 'true colour field in 3d', style3dSub: 'in 3d look drawing', back3dSub: 'in 3d room', gfx3dSub: '3d graphics speed', btnHoles: 'on the bench', btnRailToggle: 'display on the bench',
  btnNames3d: 'hide show labels names in 3d', btnFly3d: 'the bench walk first person camera 3d', btnLightRays: 'light model ray tracing', btnLightEnv: 'light model beam envelope', btnLightField: 'light model waves wave optics diffraction interference fringes',
  btnPlayAll: 'animate animation move run', btnSweepsWin: 'animate animation move vary', btnScan: 'graph plot against', btnOptimise: 'best improve', btnTol: 'errors monte carlo', btnExportVideo: 'animate animation movie film',
  btnFit: 'show all everything zoom', btnZoomSel: 'find centre', btnView3d: 'perspective', btnShowPanel: 'side panel properties list of parts readout hide show close', btnNotes: 'text description', btnSnaps: 'earlier versions history recover restore backup', btnCloudHist: 'history of this bench earlier versions compare restore',
  btnLightFade: 'faint brightness', btnHelp: 'keys hotkeys', btnExportPicture: 'image screenshot', dup: 'copy again another', del: 'remove', rot: 'turn spin', undo: 'back', viewAddPart: 'insert new', group: 'join together', ungroup: 'separate',
};
/* why an item greyed is, and what would let it be used */
const CMD_WHY = { editUndo: 'nothing to undo', editRedo: 'nothing to redo', paste: 'copy a part first', group: 'select two or more parts first', ungroup: 'select a group first', btnPlayAll: 'nothing is swept yet', btnSync: 'nothing is swept yet',
  btnNames: 'for the bench in 2D', btnNamesFixed: 'for the bench in 2D', btnNamesUp: 'for the bench in 2D', btnNamesDown: 'for the bench in 2D', btnTrue3d: 'line art always draws it so' };
const cmdWhy = n => CMD_WHY[n.id || n.dataset.edit] || (n.dataset.edit ? 'select a part first' : '');
const CMD_MENUS = ['fileMenu', 'editMenu', 'viewMenu', 'displayMenu', 'settingsMenu', 'toolsMenu', 'sweepsMenu', 'helpMenu', 'menuPool'];
let cmdDlg = null, cmdHits = [], cmdAt = 0;

// an item's own words: without its shortcut, its dot, its icon or a submenu's items
function cmdWords(n) {
  const c = n.cloneNode(true);
  for (const x of c.querySelectorAll('.k, .rt-dot, svg, .rt-menu')) x.remove();
  return c.textContent.replace(/\s+/g, ' ').trim();
}
export function commandList() {
  // the Edit menu's items as it would show them now
  for (const b of document.querySelectorAll('#editMenu [data-edit]')) b.disabled = !editCan(b.dataset.edit);
  for (const k of ['Undo', 'Redo']) document.getElementById('edit' + k).disabled = document.getElementById('btn' + k).disabled;
  const out = [];
  // (off: why a greyed submenu's items cannot be used now; uses: its own everyday words, which find its items too)
  const walk = (menu, path, off = '', uses = '') => {
    for (const n of menu.children) {
      if (n.hidden) continue;
      if (n.classList.contains('rt-sub')) { walk(n.querySelector(':scope > .rt-menu'), (n.dataset.path ? n.dataset.path.split(' \u203a ') : path).concat(cmdWords(n)), n.getAttribute('aria-disabled') === 'true' ? n.title : off, (uses + ' ' + (CMD_USES[n.id] || '')).trim()); continue; }
      if (!n.matches('button, a') || n.dataset.click === 'btnCmd') continue;
      const k = n.querySelector('.k');
      out.push({ node: n, label: cmdWords(n), path: n.dataset.path ? n.dataset.path.split(' \u203a ') : path, key: k ? k.textContent : '', off: !!n.disabled || !!off, why: off || (n.disabled ? cmdWhy(n) : ''), uses: (uses + ' ' + (CMD_USES[n.id || n.dataset.edit] || '')).trim(),
        need: n.classList.contains('rt-proneed') ? 'Pro' : n.classList.contains('rt-acctneed') ? 'Free account' : '' });
    }
  };
  for (const id of CMD_MENUS) {
    const menu = document.getElementById(id), top = document.querySelector('[aria-controls="' + id + '"]');
    if (menu) walk(menu, [top ? cmdWords(top) : '']);
  }
  // (the 3D view's item is one switch for both ways: the way back has its own name here)
  const at3 = out.findIndex(c => c.node.id === 'btnView3d');
  if (at3 >= 0) { const on = V3D.active(); out.splice(at3 + 1, 0, { ...out[at3], label: '2D view', uses: 'flat plan from above', off: !on, why: on ? '' : 'the bench is in 2D now', need: '' });
    if (on) Object.assign(out[at3], { off: true, why: 'the bench is in 3D now' }); }
  return out;
}
// the parts on the bench: found by their names, by what they are and, a source, by its wavelength
function benchList() {
  return project.elements.map(e => ({ label: e.name, path: ['On the bench', typeLabel(e)], key: '', off: false, need: '', uses: 'select' + (e.type === 'source' && e.wavelength > 0 ? ' wavelength ' + [e.wavelength, ...(e.lines || []).map(l => (l && l.nm) || l)].join(' ') : ''), run: () => selectEl(e) }));
}
// the parts and the examples, found only by what is typed (not listed with nothing typed)
export function findList() {
  const out = [];
  for (const pal of palettesOn()) for (const p of partsOf(pal)) out.push({ label: p.long, path: ['Add a part', PALETTE_NAMES[pal]], key: '', off: false, need: '', uses: PART_USES[p.key] || '', key0: p.key, run: () => addPart(p.key) });
  for (const [group, , list] of examplesShown()) for (const [id, t, , x] of list) if (!x || exp(x)) out.push({ label: t, path: ['Example', group], key: '', off: false, need: '', run: () => openDemo(id, true) });
  return out;
}
// how the bench is seen in time (ui/view-switch.js), which no menu has: found by what is typed
export function timeList() {
  const none = !driveFollows().length, why = none ? 'nothing on the bench is driven' : '';
  return [['steady', 'Steady state', 'time average mean stop drives'], ['live', 'Live', 'time real time moving play drives'], ['slow', 'Slow motion', 'time slower slowed speed rate cycle follow play drives']]
    .map(([v, label, uses]) => ({ label, path: ['Seen in time'], key: '', off: none, why, need: '', uses, run: () => setView(v) }))
    .concat([2, 4, 8].map(s => ({ label: 'Slow motion, ' + s + ' s a cycle', path: ['Seen in time'], key: '', off: none, why, need: '', uses: 'time slower faster speed rate', run: () => { setCycle(s); setView('slow'); } })));
}
// the commands holding every word typed, those whose name starts with it first
export function commandFind(q, list) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), Q = words.join(' ');
  if (!words.length) return list.slice();
  const hits = list.filter(c => { const t = (c.path.join(' ') + ' ' + c.label + ' ' + (c.uses || '')).toLowerCase(); return words.every(w => t.includes(w)); });
  const rank = c => { const l = c.label.toLowerCase(); return l.startsWith(Q) ? 0 : l.includes(Q) ? 1 : 2; };
  return hits.map((c, i) => [rank(c), i, c]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
}
// what is typed looked for everywhere; with nothing found, again without the words that say only which or how ("a second screen")
const CMD_FILLER = new Set(['a', 'an', 'the', 'my', 'to', 'of', 'in', 'on', 'how', 'do', 'i', 'another', 'second', 'new', 'more', 'please']);
function cmdSearch(q) {
  // (a part by what it is called at the bench, “laser”: before all else)
  const look = t => {
    const found = commandFind(t, commandList()).concat(t.trim() ? commandFind(t, benchList()) : [], t.trim() ? commandFind(t, timeList().concat(findList())) : []);
    const called = found.filter(c => c.key0 && partCalled(c.key0, t.trim()));
    return called.length ? called.concat(found.filter(c => !called.includes(c))) : found;
  };
  const hits = look(q);
  if (hits.length || !q.trim()) return hits;
  const words = q.trim().split(/\s+/), kept = words.filter(w => !CMD_FILLER.has(w.toLowerCase()));
  if (kept.length && kept.length < words.length) return look(kept.join(' '));
  // (a wavelength no source on the bench has: the sources, whose panels set it, and the part to add)
  const nm = /^(\d{3,5}(?:\.\d+)?)\s*(?:nm)?$/i.exec(q.trim());
  return nm ? commandFind('wavelength', benchList()).concat(findList().filter(c => c.key0 === 'source')) : [];
}

function cmdFill() {
  const input = cmdDlg.querySelector('input'), ul = cmdDlg.querySelector('ul');
  cmdHits = cmdSearch(input.value); if (input.value.trim()) cmdHits = cmdHits.slice(0, 80);
  cmdAt = Math.max(0, cmdHits.findIndex(c => !c.off));
  ul.replaceChildren(...cmdHits.map((c, i) => h('li', { role: 'option', id: 'cmd' + i, class: (c.off ? 'off' : '') + (i === cmdAt ? ' at' : ''), 'aria-selected': i === cmdAt ? 'true' : 'false', 'aria-disabled': c.off ? 'true' : null,
    onclick: () => cmdRun(i), onmousemove: () => cmdMark(i) },
    h('span', { class: 'rt-cmdpath' }, c.path.join(' › ')), h('span', { class: 'rt-cmdname' }, c.label),
    c.off && c.why ? h('span', { class: 'rt-cmdpath rt-cmdwhy' }, c.why) : null,
    c.need ? h('span', { class: 'rt-cmdneed ' + (c.need === 'Pro' ? 'pro' : 'acct') }, c.need) : null,
    c.key ? h('span', { class: 'k' }, c.key) : null)));
  if (!cmdHits.length) ul.append(h('li', { class: 'rt-cmdnone' }, 'Nothing matches. Try “export”, “sweep” or “designer”.'));
  input.setAttribute('aria-activedescendant', cmdHits.length ? 'cmd' + cmdAt : '');
}
function cmdMark(i) {
  if (i === cmdAt) return;
  const ul = cmdDlg.querySelector('ul'), was = ul.children[cmdAt], now = ul.children[i];
  if (was) { was.classList.remove('at'); was.setAttribute('aria-selected', 'false'); }
  if (now) { now.classList.add('at'); now.setAttribute('aria-selected', 'true'); now.scrollIntoView({ block: 'nearest' }); }
  cmdAt = i; cmdDlg.querySelector('input').setAttribute('aria-activedescendant', 'cmd' + i);
}
function cmdRun(i) {
  const c = cmdHits[i];
  if (!c || c.off) return;
  cmdDlg.close();
  // after the dialog has gone, so what it opens (a menu's dialog, a submenu's export) is not shut with it
  setTimeout(() => c.run ? c.run() : c.node.click());
}
export function openCommands(q) {
  if (!cmdDlg) {
    const input = h('input', { type: 'search', placeholder: 'Search commands, the bench, parts and examples: export, lens, Michelson…', 'aria-label': 'Search commands', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'cmdList', autocomplete: 'off', spellcheck: 'false' });
    input.addEventListener('input', cmdFill);
    input.addEventListener('keydown', e => {
      const step = d => { for (let j = cmdAt + d; j >= 0 && j < cmdHits.length; j += d) if (!cmdHits[j].off) return cmdMark(j); };
      if (e.key === 'ArrowDown') { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); step(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); cmdRun(cmdAt); }
      else if (e.key === 'Escape') { e.preventDefault(); cmdDlg.close(); }   // at once (a search box would only clear its text first)
    });
    cmdDlg = h('dialog', { class: 'rt-dialog rt-cmd', id: 'cmdDialog', 'aria-label': 'Search commands' },
      h('div', { class: 'rt-cmdbox' }, input), h('ul', { id: 'cmdList', role: 'listbox', 'aria-label': 'Commands' }));
    cmdDlg.addEventListener('click', e => { if (e.target === cmdDlg) cmdDlg.close(); });   // a click outside the box
    document.body.append(cmdDlg);
  }
  const input = cmdDlg.querySelector('input');
  input.value = q || '';
  cmdFill();
  if (!cmdDlg.open) cmdDlg.showModal();
  input.focus(); input.select();
}

/* the page's wiring for this module: done once, from boot.js, after every module is loaded */
export function wireCommands() {
  document.getElementById('btnCmd').addEventListener('click', () => openCommands(''));
  document.addEventListener('keydown', e => {
    if (EMBED || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k') return;
    const open = document.querySelector('dialog[open]');
    if (open && open !== cmdDlg) return;
    e.preventDefault();
    openCommands('');
  });
}
