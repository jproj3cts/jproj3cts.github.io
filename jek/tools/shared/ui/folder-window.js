import { appHooks } from '../core/app-hooks.js';
import { changedAgo, docKind, folderKids, folderPath, nameTaken, noSaveWhy, placeTitle, sizeWords, startPlace, windowRows } from '../core/folders.js';
import { h } from './dom.js';
import { account, api } from '../io/account.js';

/* ==========================================================================
   The folder window: the one window for saving to and opening from the cloud, in every app (Save to cloud, Make a copy,
   a file read in, Open from Files). Its look and habits are JEKsuite's Files: the places at the left as a tree, the path
   as buttons, the folder's own list; a click selects and a double-click opens, on a phone one tap opens.

     folderWindow(opts) → what take gave, or null when it was closed without
       title, words       its heading, and a line under it (or none)
       app                the app asking: the folder last used is remembered for each
       at                 { ws, folder } of the document, or a promise of it; null for one with no folder of its own
       name               saving: the name offered. Left out, it is a window to open from
       go                 the button's words ('Save here', 'Open')
       want(file)         opening: is it of the kinds asked for? empty: said of a folder with none
       foot(state)        opening: more for the foot, a node; state() gives { ws, folder, can }, changed(fn) hears of a move
       take({ ws, folder, name, place, path, file })
                          does the work while the window is open: what it gives closes it, what it throws is said here,
                          with the name typed kept
   Saving never writes over a file: the API makes another, so a name already in the folder is asked about first.
   ========================================================================== */
const LAST_KEY = 'jek-folder-last';
const lastPlaces = () => { try { return JSON.parse(localStorage.getItem(LAST_KEY)) || {}; } catch (err) { return {}; } };
function lastKeep(app, at) { try { localStorage.setItem(LAST_KEY, JSON.stringify(Object.assign(lastPlaces(), { [app]: at }))); } catch (err) { /* no store */ } }

const FOLDER_ICONS = {
  folder: 'M1.5 3.5H6L7.5 5H14.5V13H1.5Z', home: 'M2 7.5L8 2.5L14 7.5 M3.5 6.5V13.5H12.5V6.5',
  team: 'M6 2.5A2.5 2.5 0 1 1 5.99 2.5 M1.5 13.5A4.5 4.5 0 0 1 10.5 13.5 M10.5 3A2.5 2.5 0 0 1 11 8 M11.5 9.5A4 4 0 0 1 14.5 13.5',
  back: 'M10 3L5 8L10 13', up: 'M8 13.5V3 M3.5 7.5L8 3L12.5 7.5', close: 'M3.5 3.5L12.5 12.5 M12.5 3.5L3.5 12.5',
  jekray: 'M1.5 3.5H14.5V12.5H1.5Z M4 6H4.1 M8 6H8.1 M12 6H12.1 M4 10H4.1 M8 10H8.1 M12 10H12.1', jekoptic: 'M8 1.5Q11 8 8 14.5Q5 8 8 1.5Z M1 8H15',
  jekrfd: 'M8 1.5Q11 8 8 14.5Q5 8 8 1.5Z M1 8H15', jekfilm: 'M2 4H14 M2 8H14 M2 12H14', jekrf: 'M3 13L8 3L13 13 M5 9H11',
  jekion: 'M8 1.5A6.5 6.5 0 1 1 7.99 1.5 M5 8H11 M8 5V11', jekcad: 'M8 1.5L14 5V11L8 14.5L2 11V5Z M8 8L14 5 M8 8V14.5 M8 8L2 5',
  jekbox: 'M8 1.5L14 5V11L8 14.5L2 11V5Z M8 8L14 5 M8 8V14.5 M8 8L2 5', file: 'M3.5 1.5H9.5L12.5 4.5V14.5H3.5Z M9.5 1.5V4.5H12.5',
};
function fwIcon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', '0 0 16 16'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'rt-fwic');
  p.setAttribute('d', FOLDER_ICONS[name] || FOLDER_ICONS.file); svg.append(p);
  return svg;
}
/* what stopped it, in words; saving: something was to be saved */
function cloudWhyNot(err, w, saving) {
  const kept = saving ? ' Nothing was saved, and the name is kept here.' : '';
  if (err.status === 401) return 'You have been signed out.' + kept + ' Sign in again on JEKsuite, in another tab, then come back to this window.';
  if (err.status === 402) return (w.kind === 'personal' ? 'Files in the cloud need JEKrayPro.' : w.name + ' has no active plan.') + kept;
  if (err.code === 'quota') return 'The storage is full. ' + err.message + kept + ' Make room on JEKsuite, or choose another place.';
  if (!err.status) return 'The cloud cannot be reached: there may be no connection.' + kept;
  return err.message + kept;
}
/* where the keyboard was before a window opened: given back to it, or to the button of the menu it was in */
function focusBack(was) {
  if (!was || !was.isConnected) return;
  let n = was;
  for (let i = 0; i < 4 && n && !n.offsetParent; i++) { const m = n.parentElement && n.parentElement.closest('[role="menu"]'); n = m && (document.querySelector('[aria-controls="' + m.id + '"]') || m.previousElementSibling); }
  if (n && n.focus) n.focus();
}

export function folderWindow(opts) {
  const saving = opts.name !== undefined, places = account ? account.workspaces.filter(w => w.kind !== 'institution') : [], who = appHooks.account();
  if (!places.length) {
    if (who.on && who.known && !who.signedIn) appHooks.exportSignIn('use your files in the cloud'); else appHooks.toast('Sign in to use your files in the cloud', true);
    return Promise.resolve(null);
  }
  const was = document.activeElement, app = opts.app || 'files', want = saving ? () => true : opts.want || (() => true), phone = () => window.matchMedia('(max-width: 700px)').matches;
  const got = new Map();                        // each workspace's folders and files: { folders, files, can }, once read
  const open = new Set();                       // the tree's folders laid open ('ws' or 'ws/folder')
  let at = startPlace(places, null, null, saving), sel = null, sort = 'name', flip = false, q = '', naming = false, asking = false, busy = false, trouble = null, finished = false, first = true;
  const past = [], movers = [];
  const placeOf = id => places.find(w => w.id === id), data = () => got.get(at.ws), can = () => (data() ? data().can : !noSaveWhy(placeOf(at.ws)));
  const pathHere = () => [placeTitle(placeOf(at.ws)), ...folderPath(data() ? data().folders : [], at.folder).map(f => f.name)];

  return new Promise(done => {
    const btn = (cls, attrs, ...kids) => h('button', Object.assign({ type: 'button', class: cls }, attrs), ...kids);
    const back = btn('rt-btn rt-fwnav', { id: 'fwBack', 'aria-label': 'Back', title: 'Back', onclick: () => { if (past.length) go(past.pop(), true); } }, fwIcon('back'));
    const up = btn('rt-btn rt-fwnav', { id: 'fwUp', 'aria-label': 'Up to the folder this one is in', title: 'Up', onclick: () => goUp() }, fwIcon('up'));
    const path = h('nav', { class: 'rt-fwpath', id: 'fwPath', 'aria-label': 'The folder shown' });
    const make = btn('rt-btn rt-fwmake', { id: 'fwNewFolder', onclick: () => { if (!can()) return; q = search.value = ''; naming = true; fillList(); } }, fwIcon('folder'), 'New folder');
    const search = h('input', { type: 'search', id: 'fwSearch', class: 'rt-fwsearch', 'aria-label': 'Search', placeholder: 'Search', spellcheck: 'false', oninput: () => { q = search.value; sel = null; fillList(); fillFoot(); } });
    const tree = h('div', { class: 'rt-fwtree', id: 'fwTree', role: 'tree', 'aria-label': 'Places' }), head = h('div', { class: 'rt-fwrow rt-fwhead' });
    const list = h('div', { class: 'rt-fwlist', id: 'fwList', role: 'listbox', 'aria-label': 'Folders and files' }), said = h('p', { class: 'rt-fwsaid', id: 'fwSaid', role: 'status' });
    const name = saving ? h('input', { type: 'text', id: 'fwName', value: opts.name, spellcheck: 'false', autocomplete: 'off', maxlength: '120', oninput: () => { if (asking || (trouble && !trouble.list)) { asking = false; trouble = null; tell(); } fillFoot(); } }) : null;
    const goBtn = btn('rt-btn primary', { id: 'fwGo', onclick: () => press() }, opts.go || (saving ? 'Save here' : 'Open'));
    const extra = opts.foot ? opts.foot({ state: () => ({ ws: at.ws, folder: at.folder, can: can(), file: sel && sel.file }), changed: fn => movers.push(fn), busy: on => { busy = on; fillFoot(); }, say: err => { trouble = { text: cloudWhyNot(err, placeOf(at.ws), false) }; tell(); }, finish: v => finish(v) }) : null;
    const dlg = h('dialog', { class: 'rt-dialog rt-foldwin' + (saving ? ' saving' : ''), id: 'folderWindow', 'aria-labelledby': 'fwTitle' },
      h('div', { class: 'rt-fwtop' }, h('h2', { id: 'fwTitle' }, opts.title), btn('rt-btn quiet rt-fwnav', { id: 'fwClose', 'aria-label': 'Close', title: 'Close', onclick: () => finish(null) }, fwIcon('close'))),
      opts.words ? h('p', { class: 'rt-fwwords', id: 'fwWords' }, opts.words) : null,
      h('div', { class: 'rt-fwbar' }, back, up, path, saving ? null : search, saving || opts.foot ? make : null),
      h('div', { class: 'rt-fwmid' }, tree, h('div', { class: 'rt-fwmain' }, head, list)), said,
      h('div', { class: 'rt-fwfoot' }, saving ? h('label', { for: 'fwName' }, 'Name') : null, name, extra, btn('rt-btn', { id: 'fwCancel', onclick: () => finish(null) }, 'Cancel'), goBtn));
    function finish(v) {
      if (finished) return;
      finished = true;
      if (v && data()) lastKeep(app, { ws: at.ws, folder: at.folder });
      if (dlg.open) dlg.close();
      dlg.remove(); focusBack(was); done(v);
    }

    /* ---------- where it is ---------- */
    function read(ws, again) {
      if (got.has(ws) && !again) return Promise.resolve(got.get(ws));
      const w = placeOf(ws);
      return Promise.all([api('/v1/workspaces/' + ws + '/folders'), api('/v1/workspaces/' + ws + '/benches')]).then(([f, b]) => {
        const role = b.role || w.role || 'owner', d = { folders: f.folders || [], files: b.benches || [], can: !noSaveWhy({ kind: w.kind, role, active: b.active === undefined ? w.active : b.active }) };
        got.set(ws, d); return d;
      });
    }
    async function go(to, noPast) {
      if (busy) return;
      const w = placeOf(to.ws);
      if (saving && noSaveWhy(w)) { trouble = { text: w.name + ': ' + noSaveWhy(w).toLowerCase() + '.' }; tell(); return; }
      if (!noPast && (to.ws !== at.ws || to.folder !== at.folder)) past.push(at);
      at = { ws: to.ws, folder: to.folder || null }; sel = null; naming = asking = false; trouble = null; q = search.value = '';
      await load();
    }
    const goUp = () => { if (!at.folder) return; const p = folderPath(data() ? data().folders : [], at.folder), from = at.folder; go({ ws: at.ws, folder: p.length > 1 ? p[p.length - 2].id : null }).then(() => { sel = { folder: from }; fillList(); fillFoot(); }); };
    async function load(again) {
      const here = at;
      if (!got.has(at.ws) || again) { fill(true); }
      try {
        const d = await read(at.ws, again);
        if (finished || here !== at) return !finished;
        if (at.folder && !d.folders.some(f => f.id === at.folder)) at.folder = null;            // (gone since)
        trouble = null; open.add(at.ws);
        for (const f of folderPath(d.folders, at.folder).slice(0, -1)) open.add(at.ws + '/' + f.id);
      } catch (err) { if (finished || here !== at) return false; trouble = { text: cloudWhyNot(err, placeOf(at.ws), false), list: true }; }
      fill();
      return !trouble;
    }

    /* ---------- drawing it: what had the keyboard has it again ---------- */
    function keeping(box, draw, next) { const had = box.contains(document.activeElement); draw(); if (had) { const n = next(); if (n) n.focus(); } }
    function fill(loading) { fillPath(); fillTree(); fillList(loading); fillFoot(); tell(); for (const fn of movers) fn(); }
    function fillPath() {
      back.disabled = !past.length; up.disabled = !at.folder;
      const w = placeOf(at.ws), steps = [{ id: null, name: placeTitle(w) }, ...folderPath(data() ? data().folders : [], at.folder)];
      keeping(path, () => path.replaceChildren(fwIcon('folder'), ...steps.flatMap((f, i) => [i ? h('span', { 'aria-hidden': 'true' }, '\u203a') : null,
        btn('rt-fwstep', { 'aria-current': i === steps.length - 1 ? 'location' : null, onclick: () => (i === steps.length - 1 ? load(true) : go({ ws: at.ws, folder: f.id })) }, f.name)]).filter(Boolean)), () => path.querySelector('button:last-of-type'));
    }
    function fillTree() {
      const nodes = [];
      const node = (w, f, depth, kids, parent) => {
        const key = f ? w.id + '/' + f.id : w.id, why = saving ? noSaveWhy(w) : '', here = at.ws === w.id && (at.folder || null) === (f ? f.id : null), isOpen = open.has(key);
        const more = f ? kids.has(f.id) : !why && (!got.has(w.id) || kids.size > 0);
        const n = h('div', { class: 'rt-fwnode' + (f ? '' : ' root') + (why ? ' off' : ''), role: 'treeitem', tabindex: here ? '0' : '-1', style: '--deep:' + depth, 'data-key': key, 'data-in': parent, 'aria-level': String(depth + 1),
          'aria-selected': String(here), 'aria-expanded': more ? String(isOpen) : null, 'aria-disabled': why ? 'true' : null, title: why ? why : f ? f.name : placeTitle(w), onclick: () => go({ ws: w.id, folder: f ? f.id : null }) },
          h('span', { class: 'rt-fwtwist', 'aria-hidden': 'true', onclick: e => { if (!more) return; e.stopPropagation(); twist(key, !isOpen); } }, more ? (isOpen ? '\u25be' : '\u25b8') : ''),
          fwIcon(f ? 'folder' : w.kind === 'personal' ? 'home' : 'team'), h('span', { class: 'rt-fwnm' }, f ? f.name : placeTitle(w), why ? h('small', null, why) : null));
        nodes.push(n);
        if (more && isOpen) for (const k of kids.get(f ? f.id : null) || []) node(w, k, depth + 1, kids, key);
      };
      const had = tree.contains(document.activeElement) && document.activeElement.dataset.key;
      for (const w of places) node(w, null, 0, got.has(w.id) ? folderKids(got.get(w.id).folders) : new Map(), '');
      keeping(tree, () => tree.replaceChildren(...nodes), () => nodes.find(n => n.dataset.key === had) || nodes.find(n => n.tabIndex === 0));
      if (!nodes.some(n => n.tabIndex === 0)) nodes[0].tabIndex = 0;
    }
    function twist(key, on) {
      if (on) open.add(key); else open.delete(key);
      const ws = key.split('/')[0];
      if (on && !got.has(ws)) read(ws).then(() => { if (!finished) fillTree(); }, err => { open.delete(key); trouble = { text: cloudWhyNot(err, placeOf(ws), false) }; tell(); fillTree(); });
      fillTree();
    }
    function fillHead() {
      const col = (k, text) => btn('rt-fwsort ' + k, { 'aria-pressed': String(sort === k), onclick: () => { flip = sort === k ? !flip : false; sort = k; fillList(); } }, text + (sort === k ? (flip ? ' \u25be' : ' \u25b4') : ''));
      keeping(head, () => head.replaceChildren(h('span'), col('name', 'Name'), col('kind', 'Kind'), col('changed', 'Changed'), col('size', 'Size')), () => head.querySelector('.' + sort));
    }
    function fillList(loading) {
      fillHead();
      const d = data(), rows = d ? windowRows({ folders: d.folders, files: d.files, folder: at.folder, q, want, sort, flip }) : { folders: [], files: [] };
      const under = id => (q.trim() ? h('small', null, [placeTitle(placeOf(at.ws)), ...folderPath(d.folders, id).map(f => f.name)].join(' \u203a ')) : null);
      const row = (key, id, kids, cls, more) => h('div', Object.assign({ class: 'rt-fwrow ' + cls, role: 'option', tabindex: '-1', 'data-id': id, 'aria-selected': String(!!sel && sel[key] === id) }, more), ...kids);
      const made = [
        ...rows.folders.map(f => row('folder', f.id, [fwIcon('folder'), h('span', { class: 'rt-fwnm' }, f.name, under(f.parent_id)), h('span', { class: 'kind' }, 'Folder'), h('span', { class: 'changed' }, f.changed ? changedAgo(f.changed) : ''),
          h('span', { class: 'size' }, f.items + (f.items === 1 ? ' item' : ' items'))], 'folder', { onclick: () => pick({ folder: f.id }), ondblclick: () => go({ ws: at.ws, folder: f.id }) })),
        ...rows.files.map(b => row('id', b.id, [fwIcon(b.tool || 'jekray'), h('span', { class: 'rt-fwnm' }, b.name, under(b.folder_id)), h('span', { class: 'kind' }, docKind(b)), h('span', { class: 'changed' }, b.updated_at ? changedAgo(b.updated_at) : ''),
          h('span', { class: 'size' }, b.size_bytes === undefined ? '' : sizeWords(b.size_bytes))], 'file ' + (b.tool || 'jekray'), { title: saving ? 'Take this name' : null, onclick: () => pick({ id: b.id, file: b }), ondblclick: () => { if (!saving) press(); } }))];
      const none = loading ? 'Loading\u2026' : !d ? '' : q.trim() ? 'Nothing is called that in ' + placeTitle(placeOf(at.ws)) + '.' : opts.empty && !saving ? opts.empty : 'Nothing in this folder yet.';
      keeping(list, () => {
        list.replaceChildren(...(naming ? [nameRow()] : []), ...made, ...(made.length || naming || !none ? [] : [h('p', { class: 'rt-fwnone' }, none)]));
        const on = made.find(r => r.getAttribute('aria-selected') === 'true') || made[0];
        if (on) on.tabIndex = 0;
      }, () => list.querySelector('[tabindex="0"]') || (list.tabIndex = -1, list));
      if (naming) { const i = list.querySelector('input'); i.focus(); i.select(); }
    }
    /* a new folder, named where it will stand: Return makes it and goes into it, Escape makes none */
    function nameRow() {
      const inp = h('input', { type: 'text', id: 'fwFolderName', value: 'New folder', maxlength: '120', spellcheck: 'false', 'aria-label': 'The new folder\u2019s name' });
      let sent = false;
      const end = async keep => {
        const nm = inp.value.trim();
        if (sent || !naming || finished) return;
        if (!keep || !nm) { naming = false; fillList(); make.focus(); return; }
        sent = true;
        try {
          const ws = at.ws, f = await api('/v1/workspaces/' + ws + '/folders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: nm, parent_id: at.folder }) });
          if (finished) return;
          got.get(ws).folders.push(Object.assign({ parent_id: at.folder, name: nm }, f));
          naming = false; await go({ ws, folder: f.id }); (name || make).focus();
        } catch (err) { sent = false; trouble = { text: 'The folder was not made. ' + cloudWhyNot(err, placeOf(at.ws), false) }; tell(); inp.focus(); }
      };
      inp.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(e.key === 'Enter'); } });
      // (left by a press elsewhere: kept if a name was typed)
      inp.addEventListener('blur', () => setTimeout(() => { if (inp.isConnected && document.hasFocus() && document.activeElement !== inp) end(inp.value !== 'New folder'); }));
      return h('div', { class: 'rt-fwrow folder naming' }, fwIcon('folder'), inp);
    }
    function fillFoot() {
      const ok = saving ? !!name.value.trim() && !noSaveWhy(placeOf(at.ws)) : !!sel;
      goBtn.disabled = busy || !ok; make.disabled = busy || !can() || !data();
      make.title = can() ? '' : 'You cannot make a folder in ' + placeTitle(placeOf(at.ws));
      dlg.classList.toggle('busy', busy);
    }
    /* what is said above the foot: what went wrong, the question of a name already there, or who will see it */
    function tell() {
      const w = placeOf(at.ws);
      said.classList.toggle('bad', !!trouble);
      if (trouble) said.replaceChildren(trouble.text, ...(trouble.list ? [' ', btn('rt-link', { id: 'fwAgain', onclick: () => load(true) }, 'Try again')] : []));
      else if (asking) said.replaceChildren(h('b', null, '\u201c' + name.value.trim() + '\u201d is in this folder already.'), ' It stays as it is. ',
        btn('rt-btn', { id: 'fwSecond', onclick: () => { asking = false; commit(); } }, 'Save a second one of that name'), btn('rt-btn', { id: 'fwOther', onclick: () => otherName() }, 'Choose another name'));
      else said.textContent = saving && w.kind !== 'personal' ? 'Everyone in ' + w.name + ' can open it here.' : '';
      said.hidden = !said.textContent;
    }
    const otherName = () => { asking = false; tell(); name.focus(); name.select(); };

    /* ---------- choosing ---------- */
    function pick(s) {
      if (busy) return;
      if (phone() && s.folder) { go({ ws: at.ws, folder: s.folder }); return; }
      sel = s;
      if (saving && s.file) { name.value = s.file.name; asking = false; trouble = null; tell(); }
      for (const r of list.querySelectorAll('[role="option"]')) { const on = r.dataset.id === (s.folder || s.id); r.setAttribute('aria-selected', String(on)); r.tabIndex = on ? 0 : -1; }
      fillFoot(); for (const fn of movers) fn();
      if (phone() && !saving) press();
    }
    async function press() {
      if (busy) return;
      if (!saving) { if (sel && sel.folder) go({ ws: at.ws, folder: sel.folder }); else if (sel) commit(); return; }
      if (!name.value.trim()) { name.focus(); return; }
      if (asking) return;
      busy = true; fillFoot();                              // (its folder may still be being looked up)
      await ready; const ok = data() || await load(true);
      busy = false; fillFoot();
      if (!ok || finished) return;
      if (nameTaken(data().files, at.folder, name.value)) { asking = true; trouble = null; tell(); document.getElementById('fwOther').focus(); return; }
      commit();
    }
    async function commit() {
      const w = placeOf(at.ws);
      busy = true; trouble = null; fillFoot(); tell();
      try {
        const v = await opts.take({ ws: at.ws, folder: at.folder, name: name ? name.value.trim() : '', place: w, path: pathHere().join(' \u203a '), file: sel && sel.file });
        busy = false; finish(v === undefined ? true : v);
      } catch (err) { busy = false; trouble = { text: cloudWhyNot(err, w, saving) }; fillFoot(); tell(); (name || list.querySelector('[tabindex="0"]') || dlg).focus(); }
    }

    /* ---------- the keyboard ---------- */
    dlg.addEventListener('keydown', e => {
      const t = e.target, k = e.key;
      if (!e.defaultPrevented) {
        const row = t.closest && t.closest('[role="option"]'), node = t.closest && t.closest('[role="treeitem"]');
        const step = (all, n) => { const x = all[Math.max(0, Math.min(all.length - 1, n))]; if (x) x.focus(); return x; };
        let mine = true;
        if (k === 'Escape') { if (asking) otherName(); else if (q) { q = search.value = ''; fillList(); } else finish(null); }
        else if (k === 'Enter' && t === name) press();
        else if (k === 'Tab') {
          const all = [...dlg.querySelectorAll('button, input, [tabindex="0"]')].filter(n => !n.disabled && n.tabIndex >= 0 && n.offsetParent), i = all.indexOf(t);
          if (!e.shiftKey && i === all.length - 1) all[0].focus(); else if (e.shiftKey && i <= 0) all[all.length - 1].focus(); else mine = false;
        } else if (e.altKey && (k === 'ArrowUp' || k === 'ArrowLeft')) (k === 'ArrowUp' ? up : back).click();
        else if (row) {
          const all = [...list.querySelectorAll('[role="option"]')], i = all.indexOf(row), to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[k];
          // (saving, the arrows look without taking a file's name: Space or Return takes it)
          if (to !== undefined) { const x = step(all, to); if (saving) for (const r of all) r.tabIndex = r === x ? 0 : -1; else if (!phone()) x.click(); }
          else if (k === 'Enter') { if (row.classList.contains('folder')) go({ ws: at.ws, folder: row.dataset.id }); else { row.click(); if (saving) name.focus(); else if (!busy) press(); } }
          else if (k === ' ') row.click(); else if (k === 'Backspace') goUp(); else mine = false;
        } else if (node) {
          const all = [...tree.children], i = all.indexOf(node), opened = node.getAttribute('aria-expanded'), key = node.dataset.key;
          if (k === 'ArrowDown') step(all, i + 1); else if (k === 'ArrowUp') step(all, i - 1); else if (k === 'Home') step(all, 0); else if (k === 'End') step(all, all.length - 1);
          else if (k === 'ArrowRight') { if (opened === 'false') twist(key, true); else if (opened === 'true') step(all, i + 1); }
          else if (k === 'ArrowLeft') { if (opened === 'true') twist(key, false); else { const p = all.find(n => n.dataset.key === node.dataset.in); if (p) p.focus(); } }
          else if (k === 'Enter' || k === ' ') node.click(); else mine = false;
        } else if (t === search && k === 'ArrowDown') { const r = list.querySelector('[role="option"]'); if (r) r.focus(); }
        else if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 's') { if (saving) press(); }
        else mine = false;
        if (mine) e.preventDefault();
      }
      e.stopPropagation();                                  // (the app's own keys are for the page behind)
    });
    dlg.addEventListener('close', () => { if (!dlg.open) finish(null); });

    const old = document.getElementById('folderWindow'); if (old) old.close();
    document.body.append(dlg); fill(true); dlg.showModal();
    if (name) { name.focus(); name.select(); } else { list.tabIndex = -1; list.focus(); }
    // where the document is, if it has to be asked for; what was typed meanwhile stays
    const ready = Promise.resolve(opts.at).catch(() => null).then(own => { if (finished) return; at = startPlace(places, own, lastPlaces()[app], saving); return load(); })
      .then(() => { if (first && !finished && !name && document.activeElement === list) { first = false; const r = list.querySelector('[role="option"]'); if (r) r.focus(); } });
  });
}
/* the folder a cloud document is in, for a window to open on */
export const folderOf = link => (link && link.id ? api('/v1/benches/' + link.id).then(m => ({ ws: m.workspace_id || link.ws, folder: m.folder_id || null })).catch(() => null) : null);
/* File › Open from Files…: one of these kinds of document chosen and opened as a link to it is (#cloud=<id>) */
export async function openFromFiles({ app, tools, link, words, empty }) {
  const b = await folderWindow({ title: 'Open from Files', app, at: folderOf(link), want: f => tools.includes(f.tool || 'jekray'), words, empty, take: x => x.file });
  if (b) location.hash = '#cloud=' + b.id;
}
