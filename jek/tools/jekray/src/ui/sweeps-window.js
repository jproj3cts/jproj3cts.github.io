import { ELEC } from '../engines/elec.js';
import { driveButtons, driveFrom, driveTo } from './drives.js';
import { h } from '../../../shared/ui/dom.js';
import { holderOf, selected } from '../state/elements.js';
import { holderKind, kinLimit } from '../core/holders.js';
import { showAboveDock } from './render.js';
import {
  beginEdit, bindSync, endEdit, enterStays, fid, numInput, panelInto, phoneSheet, renderPanel, setPanelClosed, setFid, sweepPlay,
  withRefs, panelSweepLabel
} from './panel.js';
import {
  WAVES, allSweeps, playStepsOf, fieldRendered, isPlaying, paramLabel, paramNamed, pause, pauseAll,
  playAll, stepsWorking, stopSweeps, studyText, sweepBack, sweepEdited, sweepFrac, sweepJob, sweepJobSaid, sweepKey, sweepFieldSaid, sweepLimit, sweepOffer, sweepShowsField,
  stoppedChanged, sweepSnap, sweepStoppedAt, sweepsByHand, swPool, swRelease, syncPhases
} from './sweeps.js';
import { closeupOnShow } from './closeup.js';
import { sayText, setProp } from './say.js';
import { fmtNum, fmtStep } from '../core/format.js';
import { project } from '../state/project.js';
import { benchName } from '../state/tabs.js';
import { SWEEP_STEPS_MAX, getPath, setParam } from '../state/params.js';
import { checkpoint } from './tabs.js';
import { changed } from './actions.js';
import { needMark } from '../../../shared/ui/pro.js';
import { openVideo } from '../io/video.js';
import { mainMeasure, measurable, metricName, studyJob, sweepPace } from './optimise.js';
import { studiesOf } from '../engines/data-export.js';

/* ---------- The Sweeps dock ----------
   Every swept setting (a setting given a range by the ∿ beside it in its part's panel), in one list, for each way
   of varying it: Play (its waveform and rate on the shared clock), Scan (stepped through its range, a reading plotted
   against it), Optimise (searched within its range for the best result) and Tolerance (moved at random within its
   spread, ± about its value). It is docked under the bench, not over it: the bench gives up the dock's height and
   stays in view and in use while a sweep plays or a study runs. A sweep is edited here alone: the ∿ beside a setting in
   its part's panel sweeps it and opens the dock at its row (openSweeps(tab, key)). Its height (dragged by the grip on its top edge), its
   last tab and whether it is folded to its tabs are kept per browser. Scan, Optimise and Tolerance are wired in
   ui/tours.js, which holds what they measure, and fill their tab through SW_FILL when it is first shown after the
   dock opens; closing the dock sends 'close' on it, which stops what they run. A tab's last result (a plot, its text, a
   table) stays while the swept settings are the same ones, across tabs and the dock closed and opened again; another
   list of them (a sweep added or removed, another bench) clears it. Nothing of it goes in the file. */

/* a setting with no number, said: a flat face's radius, or one left to the part (a lens's own clear radius) */
const swNone = path => (/(^|\.)R$/.test(path) ? 'flat' : 'not set');
export const SW_FILL = {};                 // tab → (keep) => void: fills the tab's lists afresh; its last result kept if keep
let swStale = new Set();                   // the tabs whose last result is for another list of swept settings
export const SW_GATE = {};                 // tab → () => bool: may it be shown (a plan's check, which asks)
export const SW_AIM = {};                  // tab → (id, key) => void: the part measured and its measure, chosen for it
export const SW_SYNC = {};                 // tab → () => void: what it shows of the bench brought up to date, as the bench changes
export function sweepsSync() { const d = swDock(), f = d && !d.hidden && SW_SYNC[d.dataset.tab]; if (f && swFilled.has(d.dataset.tab)) f(); }
let swFilled = new Set();
const SW_KEY = 'jek-sweeps-dock';
const swPrefs = () => { try { return JSON.parse(localStorage.getItem(SW_KEY) || '{}') || {}; } catch (err) { return {}; } };
const swKeep = o => { try { localStorage.setItem(SW_KEY, JSON.stringify(Object.assign(swPrefs(), o))); } catch (err) { /* private window: not kept */ } };
/* a setting of a tab's own kept in the browser with the dock's */
export const sweepsPref = (k, v) => { if (v === undefined) return swPrefs()[k]; swKeep({ [k]: v }); };
const swDock = () => document.getElementById('sweepsDock');
/* a small line icon for a button (16 units square, drawn in the text's colour; .fill parts filled) */
const SW_ICONS = {
  rec: '<circle cx="8" cy="8" r="5.5"/><circle class="fill" cx="8" cy="8" r="2.6"/>',
  del: '<path d="M4 4l8 8M12 4l-8 8"/>'
};
function swIcon(name) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = SW_ICONS[name]; return s; }

/* steps left out, at so many drawn a second of those asked for: [in full, in a few words] */
export function sweepSkipsSaid(achieved, asked) {
  const n = Math.max(1, Math.round(achieved)), of = Math.round(asked), each = achieved > 0 ? fmtNum(+(1 / achieved).toPrecision(2)) : '';
  // (under a step a second: how long each is)
  if (achieved < 0.95) return ['Playing at ' + (each ? 'about ' + each + ' s a step' : 'under a step a second') + ', where it asks for ' + of + ' steps a second: this computer draws no more, so steps are skipped and the cycle keeps its time.',
    'Steps skipped: ' + (each ? each + ' s for each drawn' : 'under one a second drawn')];
  return ['Playing at about ' + n + ' of the ' + of + ' steps a second it asks for: this computer draws no more, so steps are skipped and the cycle keeps its time.',
    'Steps skipped: ' + n + ' of ' + of + ' a second drawn'];
}
/* a sweep that plays slower than it asks for, or with steps left out: [in full, as its row has it, and in a few words] */
function swSlow(el, path) {
  const sw = el.sweeps && el.sweeps[path], pace = sweepPace(), r = fieldRendered && fieldRendered.rate;
  if (!sw || pace === null || !isPlaying(el, path)) return null;
  // (a clock held back by its steps shows them all, slower: only one that keeps its time skips any)
  if (pace < 0.85) {
    const at = fmtNum(+(sw.freq * pace).toPrecision(2)) + ' Hz, not ' + fmtNum(sw.freq);
    return ['Playing at about ' + at + ': this computer takes longer to work out and draw a step than that allows.', 'Playing at about ' + at];
  }
  if (!sweepShowsField() || !r || r.achieved === null || r.achieved >= 0.85 * r.asked) return null;
  return sweepSkipsSaid(r.achieved, r.asked);
}
/* what is being worked out, in the dock's head on every tab (folded too): a study (Scan, Optimise, Tolerance), with
   its Stop, or, where a sweep's own row, which says so, is not in view, the field rendered for its steps or that it plays
   slow; the tab whose study it is marked with a dot */
export function swBusyNow() {
  const box = document.getElementById('swBusy'), dock = swDock();
  if (!box || dock.hidden) return;
  setProp(document.getElementById('swStopAll'), 'hidden', !stepsWorking());
  const j = studyJob, onRow = dock.dataset.tab === 'play' && !dock.classList.contains('rt-folded');
  const slow = !j && !onRow && !sweepJob && allSweeps().map(([el, path]) => swSlow(el, path)).find(s => s);
  const a = j ? { text: studyText(j), frac: j.n ? j.i / j.n : null } : onRow ? null : sweepJob ? sweepJobSaid() : slow ? { text: slow[1], title: slow[0] } : null;
  box.hidden = !a;
  for (const t of dock.querySelectorAll('[data-swtab]')) t.classList.toggle('rt-working', !!j && t.dataset.swtab === j.tab);
  if (!a) return;
  box.classList.toggle('rt-stoppable', !!j || !!sweepJob);
  // (the time left apart, so that a narrow head cuts the words before it and never it)
  const said = document.getElementById('swBusyText');
  if (said.textContent !== a.text) { const k = a.text.search(/\(?about [\d.]+ (s|min|h)\b.* left/); said.replaceChildren(h('span', null, k < 0 ? a.text : a.text.slice(0, k)), h('b', null, k < 0 ? '' : a.text.slice(k))); }
  said.title = a.title || a.text;
  const bar = box.querySelector('.rt-pbar'), f = a.frac === null || a.frac === undefined ? null : Math.max(0, Math.min(1, a.frac));
  bar.hidden = !!a.title;
  bar.classList.toggle('rt-busy', f === null);
  bar.firstElementChild.style.width = f === null ? '' : (100 * f).toFixed(1) + '%';
  if (f === null) bar.removeAttribute('aria-valuenow'); else bar.setAttribute('aria-valuenow', String(Math.round(100 * f)));
}

function swShow(tab) {
  const dock = swDock();
  for (const b of dock.querySelectorAll('[data-swtab]')) { const on = b.dataset.swtab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }
  for (const s of dock.querySelectorAll('[data-swpane]')) s.hidden = s.dataset.swpane !== tab;
  document.getElementById('swNone').hidden = allSweeps().length > 0 || (tab === 'play' && ELEC.driveAll().length > 0);
  document.getElementById('swDrives').hidden = !ELEC.driveAll().length;
  if (!swFilled.has(tab)) {
    swFilled.add(tab);
    if (tab === 'play') fillPlay(); else if (SW_FILL[tab]) SW_FILL[tab](!swStale.has(tab));
    swStale.delete(tab);
  }
  dock.dataset.tab = tab;
  sweepsSync();
  swKeep({ tab });
}

/* the dock about to take room from the bench: the part whose sweep it opens at stays in sight above it, else the swept
   parts, else the one selected (ui/render.js) */
function swTakesRoom(focus) {
  const swept = allSweeps().map(([el]) => el.id), one = selected();
  showAboveDock(focus ? [focus.split('|')[0]] : swept.length ? [...new Set(swept)] : one ? [one.id] : []);
}

// the dock's height, within a quarter and four fifths of what holds it (the bench and the dock)
function swHeight(px) {
  const dock = swDock(), col = dock.parentElement, room = col.getBoundingClientRect().height || window.innerHeight;
  const hgt = Math.round(Math.max(Math.min(140, room * 0.25), Math.min(px, room * 0.8)));
  if (!dock.hidden && hgt > dock.getBoundingClientRect().height) swTakesRoom();
  dock.style.setProperty('--dock-h', hgt + 'px');
  return hgt;
}
function swFold(folded) {
  const dock = swDock(), b = document.getElementById('sweepsFold');
  if (!dock.hidden) { if (folded) showAboveDock('closing'); else swTakesRoom(); }
  dock.classList.toggle('rt-folded', folded);
  b.setAttribute('aria-expanded', String(!folded));
  b.title = folded ? 'Open the sweeps out again' : 'Fold the sweeps down to their tabs';
  b.textContent = folded ? '\u2303' : '\u2304';
  swKeep({ folded });
}

/* the dock opened at a tab (or the one it was last on); with a sweep's key (sweepKey), at that sweep's row, or on Scan with it
   as the setting to scan */
export function openSweeps(tab, focus, still) {      // (still: the bench stays as it is on the screen, whatever the dock covers)
  const P = swPrefs();
  tab = tab || P.tab || 'play';
  if (SW_GATE[tab] && !SW_GATE[tab]()) return;
  const dock = swDock(), opening = dock.hidden;
  // (a phone: the bench's sheet, which would sit over the dock, put away)
  if (opening && phoneSheet()) { setPanelClosed(true); renderPanel(); }
  if (opening) { swFilled = new Set(); swSigCheck(); dock.hidden = false; swHeight(P.h || 300); }
  if (dock.classList.contains('rt-folded')) swFold(false);
  if (still) showAboveDock(null); else if (opening) swTakesRoom(focus);
  sweepTabShown();
  if (focus) { swFilled.delete(tab); swSigCheck(); }
  swShow(tab);
  swBusyNow();
  if (focus && tab === 'scan') {
    const pick = document.getElementById('scanVar'), from = document.getElementById('scanFrom');
    if (pick.value !== focus) { pick.value = focus; pick.dispatchEvent(new Event('change')); }
    from.focus({ preventScroll: true });
  } else if (focus) {
    const row = [...document.querySelectorAll('#swPlayList tr[data-k]')].find(r => r.dataset.k === focus);
    if (row) {
      row.scrollIntoView({ block: 'nearest' });
      const pane = row.closest('section'); if (pane) pane.scrollLeft = 0;
      for (const r of document.querySelectorAll('#swPlayList tr.rt-swfocus')) r.classList.remove('rt-swfocus');
      row.classList.add('rt-swfocus');
      const first = row.querySelector('input'); if (first) first.focus({ preventScroll: true });
    }
  }
}
/* under the main figures of a part's Readout: Scan opened with this part measured, by the measure its panel leads with */
export function scanRow(el) {
  const key = measurable().includes(el) ? mainMeasure(el) : '';
  if (!key) return null;
  return h('div', { class: 'rt-actions rt-scanthis' }, h('button', { class: 'rt-btn', type: 'button', title: 'Opens Sweeps \u203a Scan, to plot its ' + metricName(key, el).replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()) + ' against a setting',
    onclick: () => { openSweeps('scan'); SW_AIM.scan(el.id, key); } }, 'Scan this\u2026'));
}
/* a setting's ∿ pressed: its row on Play, or, with the dock open on Scan, the setting to scan there */
export const sweepPressed = key => { const dock = swDock(); openSweeps(!dock.hidden && dock.dataset.tab === 'scan' ? 'scan' : 'play', key); };
export function closeSweeps(still) {
  const dock = swDock();
  if (dock.hidden) return;
  dock.hidden = true;
  showAboveDock(still === true ? 'back' : 'closing');
  sweepTabShown();
  // (a study at work stops with it: the bench as it was set)
  if (studyJob) studyJob.stop();
  dock.dispatchEvent(new Event('close'));
}
export const sweepsOpen = () => !swDock().hidden;
/* the tab on the bench's bottom edge: the dock brought out, at the tab it was last on, or put away; the bench is not
   zoomed or moved for it (only what the dock itself made smaller to show a part is put back). Its chevron says which */
function sweepTabShown() {
  const tab = document.getElementById('btnSweepTab'), out = sweepsOpen(); if (!tab) return;
  tab.classList.toggle('open', out); tab.setAttribute('aria-pressed', String(out));
  tab.title = out ? 'Hide the sweeps' : 'Sweeps: every swept setting, scans, the optimiser and tolerances';
  tab.setAttribute('aria-label', out ? 'Hide the sweeps' : 'Sweeps');
}

/* the swept settings changed (a ∿ pressed, a sweep removed, another bench opened) while the dock is open: its tabs
   filled again for the new list, the one in view now and the others when next shown */
/* (the parts themselves compared, not their ids: another bench opened can have parts of the same ids) */
let swSig = [], swSame = '';
const swSigNow = () => [...allSweeps().flat(), ...ELEC.driveGroups().map(g => driveFrom(g) + '|' + driveTo(g)), ...project.benches.map(b => b.name)];     // (the tabs' names: a row says which its part is on)
/* true if the list has changed since it was last looked at: every tab filled again; and, with another list of settings
   or another bench (Undo puts back the same settings on new parts), its last result dropped */
function swSigCheck() {
  const sig = swSigNow();
  if (sig.length === swSig.length && sig.every((x, i) => x === swSig[i])) return false;
  swSig = sig;
  swFilled = new Set();
  const same = JSON.stringify([studiesOf(), allSweeps().map(([el, path]) => sweepKey(el, path))]);
  if (same !== swSame) swStale = new Set(Object.keys(SW_FILL));
  swSame = same;
  return true;
}
export function sweepsListChanged() {
  const dock = document.getElementById('sweepsDock');
  if (!dock || dock.hidden) return;
  if (swSigCheck()) swShow(dock.dataset.tab || 'play'); else sweepsSync();
}

/* the label a panel gives a setting, with its unit ("Radius (mm)"), kept as its panel is drawn: the dock names and units
   its rows by it. A part not looked at since its bench was opened has its panel made once, out of sight, for them */
const labelled = new WeakSet();
function swLabel(el, path) {
  const key = sweepKey(el, path);
  if (!panelSweepLabel(key) && path in PLACE) return PLACE[path][0] + ' (' + PLACE[path][1] + ')';
  if (!panelSweepLabel(key) && !labelled.has(el)) {
    labelled.add(el);
    const box = h('aside', { class: 'rt-panel rt-dataprobe', 'aria-hidden': 'true' });
    document.body.append(box);
    try { panelInto(box, el); } catch (err) { /* its path will do */ } finally { box.remove(); }
  }
  return panelSweepLabel(key) || paramLabel(path);
}
/* a swept setting's name on the other tabs and in a video's caption: the words the page has for it, else its panel's */
export const settingName = (el, path) => paramNamed(path) ? paramLabel(path) : swLabel(el, path).replace(/\s*\(.*\)$/, '');
export const swUnit = (el, path) => (PLACE[path] || [])[1] || (/\(([^()]+)\)\s*$/.exec(swLabel(el, path)) || [])[1] || '';
/* the bench tab a swept part is on, said where there is more than one: parts on two tabs often have one name */
export const sweptTab = el => project.benches.length > 1 ? benchName(el.bench) : '';
export const sweptPart = el => el.name + (sweptTab(el) ? ' (' + sweptTab(el) + ')' : '');
const PLACE = { x: ['X', 'mm'], y: ['Y', 'mm'], z: ['Z', 'mm'], angle: ['Angle', '\u00b0'], tip: ['Tip', '\u00b0'], roll: ['Roll', '\u00b0'] };      // (known without its panel, as the panel has them)

/* Play: every swept setting a row of its own, the whole of its sweep: play, its From and To (its spread for a
   tolerance study, ±, is on the Tolerance tab), its Steps a cycle, waveform, rate and phase, a slider through its range, a clip of it and
   Remove. A row's render of the field shows under it while it runs. */
/* what is driven: a row each, with Play, what makes it and what it moves */
function fillDrives() {
  const box = document.getElementById('swDriveList');
  box._refs = withRefs(() => box.replaceChildren(...ELEC.driveAll().map(g => {
    const B = driveButtons(g, true);
    return h('div', { class: 'rt-driveline', 'data-drive': g.id }, B.btn, h('b', null, driveFrom(g)), h('span', null, 'moves ' + driveTo(g)), B.say);
  })));
}
/* what a sweep moves besides its setting: an optic in a kinematic mount turns about the mount's ball, off its middle (within
   the adjuster's reach: turned further, the holder is put down again facing the new way), '' for any other */
function pivotSaid(el, path) {
  const tilt = path === 'angle' || path === 'held.tilt';
  if (!tilt && path !== 'tip' || holderKind(el) !== 'ring') return '';
  const H = holderOf(el), sw = el.sweeps[path], lim = kinLimit(el), from = path === 'angle' && el.held ? el.held.post || 0 : 0;
  if (!H || H.optic !== el || !H.bodies.some(b => b.stock && b.stock.piece === 'mount' && b.stock.pivot)) return '';
  const off = v => Math.abs(((v - from) % 360 + 540) % 360 - 180);
  if (Math.max(off(sw.min), off(sw.max)) > lim) return '';
  return 'Its mount turns it about the ball at the plate\u2019s corner, so its ' + (tilt ? 'X and Y move' : 'X, Y and Z move') + ' as well.';
}
function fillPlay() {
  const box = document.getElementById('swPlayList'), note = document.getElementById('swPlayNote');
  const list = allSweeps();
  fillDrives();
  if (!list.length) { box.replaceChildren(); box._refs = []; note.hidden = true; return; }
  for (const [el, path] of list) swLabel(el, path);          // (first: a panel made for its names keeps what it refreshes apart)
  box._refs = withRefs(() => {
    const num = (el, path, key, label, opts = {}) => {
      const sw = el.sweeps[path], id = 'rtf' + setFid(fid + 1);
      const inp = numInput(id, () => opts.get ? opts.get(sw) : sw[key], v => {
        const why = opts.set ? opts.set(sw, v) : opts.check && opts.check(v);        // (why it cannot be used, said at the box)
        if (why) return why;
        if (!opts.set) sw[key] = v;
        sweepEdited(el, path, key);
        const row = inp.closest('tr'); if (row && row._sync) row._sync();       // (the setting's place in its new range)
      }, Object.assign({ commit: true }, opts.blank !== undefined ? { blank: opts.blank } : {}));
      inp.setAttribute('aria-label', label);
      if (opts.placeholder) inp.placeholder = opts.placeholder;
      if (opts.title) inp.title = opts.title;
      return h('td', null, inp);
    };
    const rows = [];
    for (const [el, path] of list) {
      const sw = el.sweeps[path], key = sweepKey(el, path), name = swLabel(el, path).replace(/\s*\(.*\)$/, ''), unit = swUnit(el, path), tab = sweptTab(el);
      const label = sweptPart(el) + ': ' + name, u = unit ? ' (' + unit + ')' : '';
      const rendering = () => !!sweepJob && sweepJob.list.some(([e, p]) => e === el && p === path);
      const wave = h('select', { 'aria-label': label + ': waveform' }, ...Object.entries(WAVES).map(([v, t]) => h('option', { value: v }, t.replace(/ \(.*\)$/, ''))));
      wave.value = sw.wave;
      wave.addEventListener('change', () => { checkpoint(); sw.wave = wave.value; sweepEdited(el, path, 'wave'); changed(false); });
      const slider = h('input', { type: 'range', min: '0', max: '1000', step: '1', 'aria-label': label + ' within its range' });
      const at = h('output', { class: 'rt-swat', title: label + ': where it is set now' + u });
      slider.addEventListener('input', () => {
        beginEdit(slider);                    // (its Undo step has the setting as it was before the sweep: kept first)
        if (isPlaying(el, path) || rendering()) pause(el, path);
        sweepsByHand([el], [path], true);
        setParam(el, path, sweepSnap(el, path, slider.value / 1000));
        changed(false);
      });
      slider.addEventListener('change', endEdit);
      const rec = h('button', { class: 'rt-btn rt-swicon rt-ico', type: 'button', title: 'Record this sweep as a video or GIF, a frame a step, each step as the play shows it', 'aria-label': 'Record ' + label + ' as a video', onclick: () => openVideo({ id: el.id, path }) }, swIcon('rec'));
      needMark(rec, 'account', 'export a video');
      const del = h('button', { class: 'rt-btn rt-swicon rt-ico', type: 'button', title: 'Remove this sweep. Its setting goes back to where the sweep began', 'aria-label': 'Remove the sweep of ' + label,
        onclick: () => { checkpoint(); pause(el, path); const v = sweepBack(el, path); if (v !== undefined) setParam(el, path, v); delete el.sweeps[path]; changed(true); } }, swIcon('del'));
      const steps = num(el, path, 'steps', label + ': steps a cycle', { blank: null, get: s => s.steps || null,
        set: (s, v) => { if (v === null) delete s.steps; else if (v >= 2) s.steps = Math.round(Math.min(v, SWEEP_STEPS_MAX)); else return 'At least 2 steps'; },
        title: 'The positions it steps through a cycle. Blank: ' + playStepsOf(Object.assign({}, sw, { steps: 0 })) + '. More for a smoother sweep, but where the field is shown each is a field to work out' });
      steps.firstChild.placeholder = 'auto';
      // (an end past what the setting can be is brought to its limit, and the box says so)
      const within = end => ({ get: s => s[end], set: (s, v) => { s[end] = sweepLimit(el, path, v) ?? v; } });
      // (a range of less than a micrometre, as a cavity's mirror has, is lost in its From and To's figures: how wide it is, in nm)
      const across = h('span', { class: 'rt-swunit' });
      const tr = h('tr', { 'data-k': key },
        h('td', null, sweepPlay(el, path, label, true)),
        h('td', { class: 'rt-swname', title: label + u }, h('b', null, el.name), name, unit ? across : null, tab ? h('span', { class: 'rt-swtab' }, tab) : null),
        num(el, path, 'min', label + ': from' + u, within('min')), num(el, path, 'max', label + ': to' + u, within('max')), steps,
        h('td', null, wave), num(el, path, 'freq', label + ': frequency (Hz)', { check: v => (v > 0 && v <= 50 ? '' : 'Over 0 and up to 50') }),
        num(el, path, 'phase', label + ': phase (\u00b0)'), h('td', { class: 'rt-swslider' }, at, slider), h('td', { class: 'rt-swacts' }, rec, del));
      // its render of the field, or a note that the computer cannot keep up, under it
      const status = h('span'), pfill = h('i'), pbar = h('div', { class: 'rt-pbar', role: 'progressbar', 'aria-label': 'Rendering the field for ' + label }, pfill);
      // paused away from where it began: the way back
      const back = h('button', { class: 'rt-link', type: 'button', hidden: '', title: 'Pause leaves the setting where it stopped. This puts it back to its value when the sweep began to play',
        onclick: () => { const v = sweepOffer(el, path); if (v === undefined) return; checkpoint(); setParam(el, path, v); changed(false); } });
      const sub = h('tr', { class: 'rt-swsub', 'data-k': key + '#' }, h('td'), h('td', { colspan: '9' }, status, ' ', pbar, back));
      sub.hidden = true;
      // (the slider, the status and the bar follow the sweep as it plays: syncPanel)
      tr._sync = () => {
        const now = getPath(el, path), wide = unit === 'mm' ? Math.abs(sw.max - sw.min) * 1e6 : 0;
        sayText(across, ' ' + unit + (wide > 0 && wide < 1000 ? ', ' + +wide.toPrecision(3) + ' nm wide' : ''));
        at.textContent = typeof now === 'number' ? fmtStep(now, (sw.max - sw.min) / playStepsOf(sw)) : swNone(path);
        if (document.activeElement !== slider) slider.value = String(Math.round(sweepFrac(el, path) * 1000));
        const r = rendering(), stop = sweepStoppedAt(el, path), slow = swSlow(el, path);
        status.textContent = r ? sweepJobSaid().text + (sweepJob.again ? '; from the first step again, as ' + sweepJob.again : '')
          : slow ? slow[0]
            : stop && !isPlaying(el, path) ? 'The field\u2019s render was stopped at step ' + stop[0] + ' of ' + stop[1] + (stoppedChanged(stop) ? '. The bench has changed since, so Play may start it again from the first step.' : '. Play takes it up again.') : '';
        const v0 = r ? undefined : sweepOffer(el, path);
        back.hidden = v0 === undefined;
        if (v0 !== undefined) back.textContent = 'Back to ' + (typeof v0 === 'number' ? fmtNum(v0) : swNone(path)) + (unit && typeof v0 === 'number' ? (unit === '\u00b0' ? '' : ' ') + unit : '') + ', where the sweep began';
        // (its line kept for as long as it plays: how fast it goes is said and unsaid as it does, and the rows under it moved each time)
        sub.hidden = !status.textContent && back.hidden && !isPlaying(el, path);
        if (!status.textContent) { const p = pivotSaid(el, path); if (p) { status.textContent = p; sub.hidden = false; } }
        if (!sub.hidden && !status.textContent && back.hidden) status.textContent = '\u00a0';
        const f = r ? sweepJobSaid().frac : 0;
        pbar.hidden = !r; pbar.classList.toggle('rt-busy', r); pfill.style.width = (100 * f).toFixed(1) + '%'; pbar.setAttribute('aria-valuenow', String(Math.round(100 * f)));
      };
      bindSync(tr, tr._sync);
      // (where the dock is narrow a row is two lines, each box named beside it: style.css)
      ['', '', 'From', 'To', 'Steps', '', 'Hz', 'Phase'].forEach((t, i) => { if (t) tr.children[i].dataset.name = t; });
      rows.push(tr, sub);
    }
    box.replaceChildren(h('table', { class: 'rt-swtable' },
      h('tr', null, h('th', null, ''), h('th', null, 'Setting'), h('th', null, 'From'), h('th', null, 'To'),
        h('th', { title: 'The positions it steps through a cycle' }, 'Steps'),
        h('th', null, 'Waveform'), h('th', null, 'Hz'), h('th', null, 'Phase (\u00b0)'), h('th', null, 'Position'), h('th', null, '')),
      ...rows));
  });
  // as in a part's panel: Enter takes what was typed and stays; the up and down arrows go to the same setting of the sweep
  // above or below
  const table = box.firstChild, SEL = 'td > input:not([type="range"])';
  table.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp' || !e.target.matches(SEL)) return;
    if (e.key === 'Enter') { if (!e.shiftKey) { e.preventDefault(); enterStays(e.target); } return; }
    const trs = [...table.querySelectorAll('tr')].map(r => [...r.querySelectorAll(SEL)]).filter(r => r.length), i = trs.findIndex(r => r.includes(e.target)), k = trs[i].indexOf(e.target);
    const to = (trs[i + (e.key === 'ArrowUp' ? -1 : 1)] || [])[k];
    if (to) { e.preventDefault(); to.focus(); to.select(); }
  });
  // the bench shows the diffracted field: what Play does about it, said once for every sweep, for as long as it does
  box._refs.push(...withRefs(() => bindSync(note, noteSay)));
  // the render workers warmed up while the sweeps are in view, so Play does not wait for them to start
  if (sweepShowsField() && swPool()) swRelease();
}
function noteSay() { const n = document.getElementById('swPlayNote'); if (sweepsOpen()) { sayText(n, sweepFieldSaid()); setProp(n, 'hidden', !n.textContent); } }
/* asked at each drawing of the bench: zoomed in to the light itself, or out of it, what a sweep does is said again */
let zoomSaid = false;
export function sweepZoomSaid() { const z = closeupOnShow(); if (z !== zoomSaid) { zoomSaid = z; noteSay(); } }
/* the rows of the sweeps being rendered brought up to what the bench says of it, as it is said (sweeps.js updateActivity) */
export function sweepRowsSay() { noteSay(); if (sweepJob && sweepsOpen()) for (const tr of document.querySelectorAll('#swPlayList tr[data-k]')) if (tr._sync) tr._sync(); }
/* the page's wiring for this module: done once, from boot.js, after every module is loaded */
export function wireSweepsWindow() {
  const dock = swDock();
  // (each row's place, moved by a study or an Undo while another tab was in view)
  SW_SYNC.play = () => { for (const tr of document.querySelectorAll('#swPlayList tr[data-k]')) if (tr._sync) tr._sync(); };
  for (const b of dock.querySelectorAll('[data-swtab]')) b.addEventListener('click', () => {
    const t = b.dataset.swtab;
    if (SW_GATE[t] && !SW_GATE[t]()) return;
    if (dock.classList.contains('rt-folded')) swFold(false);
    swShow(t);
  });
  document.getElementById('sweepsClose').addEventListener('click', closeSweeps);
  document.getElementById('sweepsFold').addEventListener('click', () => swFold(!dock.classList.contains('rt-folded')));
  // the grip: dragged up for a taller dock, down for a shorter; the arrow keys step it
  const grip = document.getElementById('sweepsGrip');
  grip.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    const y0 = e.clientY, h0 = dock.getBoundingClientRect().height;
    if (dock.classList.contains('rt-folded')) swFold(false);
    const move = ev => swHeight(h0 + (y0 - ev.clientY));
    const up = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); swKeep({ h: dock.getBoundingClientRect().height }); };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
  });
  grip.addEventListener('keydown', e => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    swKeep({ h: swHeight(dock.getBoundingClientRect().height + (e.key === 'ArrowUp' ? 24 : -24)) });
  });
  document.getElementById('btnSweepTab').addEventListener('click', () => { if (sweepsOpen()) closeSweeps(true); else openSweeps('', '', true); });
  document.getElementById('btnSweepsWin').addEventListener('click', () => openSweeps('play'));
  document.getElementById('btnScan').addEventListener('click', () => openSweeps('scan'));
  document.getElementById('swPlayAll').addEventListener('click', playAll);
  document.getElementById('swPauseAll').addEventListener('click', pauseAll);
  document.getElementById('swStopAll').addEventListener('click', () => { stopSweeps(); swBusyNow(); });
  document.getElementById('swSync').addEventListener('click', syncPhases);
  // the bar of what is being worked out: read a few times a second while the dock is open; Stop ends a study, or the
  // render of a sweep's field
  document.getElementById('swBusyStop').addEventListener('click', () => { if (studyJob) studyJob.stop(); else if (sweepJob) sweepJob.cancel(); swBusyNow(); });
  setInterval(swBusyNow, 200);
  if (swPrefs().folded) swFold(true);
}
