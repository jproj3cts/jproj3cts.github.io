import { h } from './dom.js';
import { fid, numInput, setFid, sweepPlay } from './panel.js';
import { WAVES, allSweeps, paramLabel, pauseAll, playAll, sweepEdited, syncPhases } from './sweeps.js';
import { checkpoint } from './tabs.js';
import { changed } from './actions.js';

/* ---------- The Sweeps window ----------
   Every swept setting (a setting given a range by the ∿ beside it in its part's panel), in one list, for each way
   of varying it: Play (its waveform and rate on the shared clock), Scan (stepped through its range, a reading plotted
   against it), Optimise (searched within its range for the best result) and Tolerance (moved at random within its
   spread, ± about its value). The tabs share the window; Scan, Optimise and Tolerance are wired in ui/tours.js, which
   holds what they measure, and fill their tab through SW_FILL when it is shown after the window opens. */

export const SW_FILL = {};                 // tab → () => void: fills the tab afresh
export const SW_GATE = {};                 // tab → () => bool: may it be shown (a plan's check, which asks)
let swFilled = new Set();

function swShow(tab) {
  const dlg = document.getElementById('sweepsDialog');
  for (const b of dlg.querySelectorAll('[data-swtab]')) { const on = b.dataset.swtab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }
  for (const s of dlg.querySelectorAll('[data-swpane]')) s.hidden = s.dataset.swpane !== tab;
  const none = !allSweeps().length;
  document.getElementById('swNone').hidden = !none;
  if (!swFilled.has(tab)) { swFilled.add(tab); if (tab === 'play') fillPlay(); else if (SW_FILL[tab]) SW_FILL[tab](); }
  dlg.dataset.tab = tab;
}

export function openSweeps(tab = 'play') {
  if (SW_GATE[tab] && !SW_GATE[tab]()) return;
  const dlg = document.getElementById('sweepsDialog');
  swFilled = new Set();
  swShow(tab);
  if (!dlg.open) dlg.showModal();
}

// Play: each swept setting's range, waveform and rate, with its play button
function fillPlay() {
  const box = document.getElementById('swPlayList');
  const list = allSweeps();
  if (!list.length) { box.replaceChildren(); return; }
  const num = (el, path, key, check) => {
    const sw = el.sweeps[path], id = 'rtf' + setFid(fid + 1);
    return numInput(id, () => sw[key], v => { if (check && !check(v)) return; sw[key] = v; sweepEdited(el, path, key); }, { commit: true });
  };
  const rows = list.map(([el, path]) => {
    const sw = el.sweeps[path], label = el.name + ': ' + paramLabel(path);
    const wave = h('select', { 'aria-label': label + ': waveform' }, ...Object.entries(WAVES).map(([v, t]) => h('option', { value: v }, t)));
    wave.value = sw.wave;
    wave.addEventListener('change', () => { checkpoint(); sw.wave = wave.value; sweepEdited(el, path, 'wave'); changed(false); });
    return h('tr', null, h('td', null, sweepPlay(el, path, label, true)), h('td', null, label),
      h('td', null, num(el, path, 'min')), h('td', null, num(el, path, 'max')), h('td', null, wave),
      h('td', null, num(el, path, 'freq', v => v > 0 && v <= 50)), h('td', null, num(el, path, 'phase')));
  });
  box.replaceChildren(h('table', { class: 'rt-swlist' },
    h('tr', null, h('th', null, ''), h('th', null, 'Setting'), h('th', null, 'From'), h('th', null, 'To'), h('th', null, 'Waveform'), h('th', null, 'Hz'), h('th', null, 'Phase (°)')),
    ...rows));
}

/* the page's wiring for this module: done once, from boot.js, after every module is loaded */
export function wireSweepsWindow() {
  const dlg = document.getElementById('sweepsDialog');
  for (const b of dlg.querySelectorAll('[data-swtab]')) b.addEventListener('click', () => { const t = b.dataset.swtab; if (SW_GATE[t] && !SW_GATE[t]()) return; swShow(t); });
  document.getElementById('sweepsClose').addEventListener('click', () => dlg.close());
  document.getElementById('btnSweepsWin').addEventListener('click', () => setTimeout(() => openSweeps('play')));
  document.getElementById('btnScan').addEventListener('click', () => setTimeout(() => openSweeps('scan')));
  document.getElementById('swPlayAll').addEventListener('click', playAll);
  document.getElementById('swPauseAll').addEventListener('click', pauseAll);
  document.getElementById('swSync').addEventListener('click', syncPhases);
}
