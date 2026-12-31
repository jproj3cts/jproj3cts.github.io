import {
  BEAM_Z, DESIGNER, FORMAT, OPTIC, OPTIC_FORMAT, PAGE_FORMAT, PAGE_MODE, RFD_FORMAT, RF_FORMAT, VERSION, cloud,
  cloudOpening
} from '../core/constants.js';
import { TEST_MODE } from '../../../shared/core/runtime.js';
import { GLASS, glassKey } from '../core/glass.js';
import { RF_MAT } from '../core/rf.js';
import { TYPE_LABEL } from '../parts/registry.js';
import { allFibres, allParts, project, selectOne, setFuture, setHistory, setProject, typeLabel } from '../state/project.js';
import { loadProject } from '../state/elements.js';
import { tippable } from '../engines/trace.js';
import { stepInvalidate } from '../engines/sweep-store.js';
import { W, answerFirst, openedFit, setSelFibreId } from '../ui/render.js';
import { benchToSave, playing, stopAll } from '../ui/sweeps.js';
import { takeTyped } from '../ui/typed.js';
import { drivesRest } from '../state/clock.js';
import { FC, FC_ORDER, fcNames, fcPortsOf, pkey, portsOf } from '../engines/fibre.js';
import { PIC } from '../engines/pic.js';
import { ELEC } from '../engines/elec.js';
import { V3D } from '../ui/view3d.js';
import { updateSweepButtons } from '../ui/optimise.js';
import { changed, markUnsaved, toast, unsaved, updateUndoButtons } from '../ui/actions.js';
import { checkpointWith, renderBenchTabs, snapshot } from '../ui/tabs.js';
import { forgetTabsLeft, panelsAsked } from '../ui/panel.js';
import { applyUi } from './share.js';
import { saver } from './cloud.js';
import { keepSnapshot } from './autosave.js';
import { opticOffers, opticShow, placeDesignFile } from './designs.js';
import { openLensFile } from './optic-files.js';
import { modsOffer } from './mods.js';
import { noteRecent } from './recent.js';
import { workLeft, workNoteGone } from './nudges.js';
import { welcomeGone } from '../ui/welcome.js';

/* ---------- Opening a project someone (or something) else wrote ----------
   A file from outside the tool, an AI assistant's above all, is read as leniently as it
   can be: names where ids belong, no format tag, fences and comments round pasted text.
   Whatever could not be used as written is listed afterwards, plainly enough to hand back
   to whoever wrote it. */
let lastImport = [];
// what the last open had to say (the tests read it)
export const lastImportNotes = () => lastImport.slice();
const IMPORT_SAME = new Set(['id', 'type', 'name', 'x', 'y', 'angle', 'bench', 'locked', 'sweeps', 'colour', 'colourAuto']);
function prepImport(data, notes) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('That is not a JEKray project: it should be one JSON object.');
  if (!Array.isArray(data.elements)) throw new Error('The project has no "elements" list.');
  if (data.format === undefined) data.format = PAGE_FORMAT;       // what else would it be
  if (data.version === undefined) data.version = VERSION;
  const named = e => e && typeof e === 'object' ? String(e.name || e.type || '?') : '?';
  // every element gets an id; fibres, split sources and tabs may name what they mean
  const ids = new Set(), byName = new Map();
  data.elements.forEach((e, i) => {
    if (!e || typeof e !== 'object') return;
    if (typeof e.id !== 'string' || !e.id || ids.has(e.id)) {
      if (typeof e.id === 'string' && ids.has(e.id)) notes.push('<b>' + esc(named(e)) + '</b>: id "' + esc(e.id) + '" was already used, so it was given a new one.');
      let k = 'e' + (i + 1); while (ids.has(k)) k += '_';
      e.id = k;
    }
    ids.add(e.id);
    if (e.name && !byName.has(String(e.name))) byName.set(String(e.name), e.id);
  });
  const resolve = (ref, what) => {
    if (typeof ref !== 'string') return ref;
    if (ids.has(ref)) return ref;
    if (byName.has(ref)) return byName.get(ref);             // a name is as good as an id
    return ref;
  };
  for (const F of Array.isArray(data.fibres) ? data.fibres : []) {
    if (!F || typeof F !== 'object') continue;
    for (const end of ['a', 'b']) if (Array.isArray(F[end])) F[end] = [resolve(F[end][0], 'Fibre ends'), F[end][1]];
  }
  for (const e of data.elements) if (e && e.splitFrom) e.splitFrom = resolve(e.splitFrom, 'splitFrom');
  if (Array.isArray(data.benches)) {
    const bIds = new Set(data.benches.filter(b => b && typeof b.id === 'string').map(b => b.id));
    const bNames = new Map(data.benches.filter(b => b && b.name).map(b => [String(b.name), b.id]));
    for (const e of data.elements) if (e && typeof e.bench === 'string' && !bIds.has(e.bench) && bNames.has(e.bench)) e.bench = bNames.get(e.bench);
  }
}
export const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function checkImport(raw, p, notes) {
  // (the suppressed parts too, and the fibres waiting for them: on the bench, kept apart)
  const got = new Map(allParts(p).map(e => [e.id, e]));
  const fmtV = v => typeof v === 'string' ? '"' + esc(v) + '"' : esc(JSON.stringify(v));
  const glassNote = (who, m, where) => {
    if (!m || typeof m !== 'object' || m.glass === 'AIR' || m.glass === 'custom' || m.table || isFinite(m.nd)) return;
    if (!glassKey(m.glass) && !RF_MAT[m.glass]) notes.push(who + ': glass ' + fmtV(m.glass) + (where ? ' (' + where + ')' : '') + ' is not in the catalogue, so n = 1.5 was used. Give one of ' +
      Object.keys(GLASS).slice(0, 12).join(', ') + '\u2026 or {"glass": "custom", "n": 1.52}.');
  };
  raw.elements.forEach((e, i) => {
    if (!e || typeof e !== 'object') { notes.push('Element ' + (i + 1) + ' is not an object: left out.'); return; }
    const who = '<b>' + esc(e.name || e.type || 'Element ' + (i + 1)) + '</b>', n = got.get(e.id);
    if (!n) {
      notes.push(who + ': ' + (e.type === 'fcomp' ? 'fibre component kind ' + fmtV(e.kind) + ' is not one of ' + FC_ORDER.join(', ') : 'type ' + fmtV(e.type) + ' is not one of ' + Object.keys(TYPE_LABEL).concat('fcomp').join(', ')) + ': left out.');
      return;
    }
    // a screen that held a particle (files before 1.1): the particle is a Particle part of its own now, said once
    const moved = n.type === 'screen' && e.trap === 'sphere';
    if (moved) notes.push(who + ': its particle was moved onto a Particle part of its own, <b>' + esc(String(e.name || 'Screen') + ' particle') + '</b>, with every setting it had, where the screen\u2019s beam met it. The screen keeps the rest.');
    for (const [k, v] of Object.entries(e)) {
      if (IMPORT_SAME.has(k)) continue;
      if (moved && /^(trap|scat)/.test(k) && k !== 'trapF') continue;
      // a screen's particle settings, saved with a screen that held none (trap not 'sphere'): they did nothing, and are dropped quietly
      if (n.type === 'screen' && /^(trap|scat)/.test(k) && !(k in n)) continue;
      if (k === 'beamView' || k === 'beamScale' || k === 'emitView') continue;             // how the light showed, now the bench's Light (see normLight)
      if (k === 'z' && V3D.free(n) && isFinite(v) && +v === BEAM_Z) continue;       // the beam height, which is no height of its own
      if ((k === 'tip' || k === 'roll') && tippable(n) && isFinite(v) && +v === 0) continue;   // upright, which is no tip at all
      if (k === 'faceMap' && n.type === 'screen' && v === false) continue;                    // not shown, as by default
      // a fibre tip once had a multimode choice: tips are single-mode now. Said when the file had it set; nothing to say when it had not
      if (k === 'mm' && n.type === 'fibre') { if (v === true) notes.push(who + ': was marked multimode. Fibre tips are single-mode now: it opens as a single-mode tip (core ' + n.core + ' \u00b5m, NA ' + n.na + '), and takes in less light than it read before.'); continue; }
      if (!(k in n)) { notes.push(who + ': field ' + fmtV(k) + ' is not used by a ' + (n.type === 'fcomp' ? FC[n.kind].label.toLowerCase() : typeLabel(n).toLowerCase()) + ': ignored.'); continue; }
      const w = n[k];
      if (typeof w === 'number') {
        const x = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && isFinite(v) ? +v : NaN;
        if (!isFinite(x)) notes.push(who + ': ' + k + ' = ' + fmtV(v) + ' is not a number: ' + w + ' used.');
        else if (Math.abs(x - w) > 1e-9 * Math.max(1, Math.abs(x))) notes.push(who + ': ' + k + ' = ' + x + ' is outside what it can be: ' + w + ' used.');
      } else if (typeof w === 'boolean') {
        if (v !== w && !(typeof v === 'boolean')) notes.push(who + ': ' + k + ' should be true or false: ' + w + ' used.');
      } else if (typeof w === 'string' && typeof v === 'string' && v !== w) {
        notes.push(who + ': ' + k + ' = ' + fmtV(v) + ' is not an option: ' + fmtV(w) + ' used.');
      } else if (w === null && v !== null && v !== undefined && v !== '' && v !== 0) {
        notes.push(who + ': ' + k + ' = ' + fmtV(v) + ' could not be used: left unset.');
      }
    }
    if (n.material) glassNote(who, e.material);
    if (n.type === 'lens') {
      if (!Array.isArray(e.surfaces) || e.surfaces.length < 2) notes.push(who + ': a lens needs at least two surfaces; a default pair was used.');
      (e.materials || []).forEach((m, j) => glassNote(who, m, 'after surface ' + (j + 1)));
      const nS = Array.isArray(e.surfaces) ? e.surfaces.length : 0, short = (list, dflt) => Array.isArray(list) ? list.length < nS - 1 : nS > 2;
      if (nS >= 2 && short(e.gaps)) notes.push(who + ': "gaps" should hold ' + (e.surfaces.length - 1) + ' thickness(es); 3 mm used where missing.');
      if (nS >= 2 && short(e.materials)) notes.push(who + ': "materials" should hold ' + (e.surfaces.length - 1) + ' entr' + (e.surfaces.length > 2 ? 'ies' : 'y') + '; N-BK7 used where missing.');
    }
    if (n.type === 'source' && n.splitFrom) {
      const L = got.get(n.splitFrom);
      if (!L || L.type !== 'source') notes.push(who + ': splitFrom ' + fmtV(n.splitFrom) + ' is not a source here, so it is a laser of its own.');
    }
    if (raw.benches && typeof e.bench === 'string' && n.bench !== e.bench) notes.push(who + ': bench ' + fmtV(e.bench) + ' is not one of the tabs: put on ' + fmtV(benchNameIn(p, n.bench)) + '.');
  });
  // fibres: the ones that could not be joined, and why
  // a wire's ends may have been put output first, so either way round counts (ELEC hook)
  const kept = new Set(allFibres(p).flatMap(F => [pkey(...F.a) + '|' + pkey(...F.b), pkey(...F.b) + '|' + pkey(...F.a)]));
  const isElec = e => e.type === 'elec' && ELEC.KINDS[e.kind];
  // optical parts' electrical ports (a photodiode's out, a laser's mod and fm) count too, after any fibre ones
  const nPorts = e => isElec(e) ? ELEC.ports(e).length : (e.type === 'fcomp' ? fcPortsOf(e).length : e.type === 'fibre' ? 1 : e.type === 'pic' ? PIC.ports(e).length : 0) + ELEC.extra(e).length;
  const portName = e => portsOf(e).map((q, i) => i + ' (' + (isElec(e) ? ELEC.names(e)[i] : portName0(e, i)) + ')').join(', ');
  const portName0 = (e, i) => (portsOf(e)[i] || {}).name || (e.type === 'fcomp' ? fcNames(e)[i] : e.type === 'pic' ? PIC.names(e)[i] : 'fibre');
  // an electrical output feeds any number of wires; so does a node, from its one port, though only one comes in
  const outPort = (e, k, first) => { const P = (isElec(e) ? ELEC.ports(e) : portsOf(e))[k], d = P && P.elec; return d === 'out' || (d === 'io' && first); };
  const used = new Map();
  (Array.isArray(raw.fibres) ? raw.fibres : []).forEach((F, i) => {
    const tag = 'Fibre ' + (i + 1);
    if (!F || !Array.isArray(F.a) || !Array.isArray(F.b)) { notes.push(tag + ': needs "a" and "b", each [element id, port number]: left out.'); return; }
    const why = [];
    // (an electrical feedthrough's old out, port 1, is its one connector, port 0)
    const one = x => { const e = got.get(String(x[0])); return e && e.type === 'elec' && e.kind === 'thru' && (x[1] | 0) === 1 ? [x[0], 0] : x; }, A = one(F.a), B = one(F.b);
    for (const end of [A, B]) {
      const e = got.get(String(end[0])), first = end === A;
      if (!e) { why.push(fmtV(end[0]) + ' is not an element'); continue; }
      const np = nPorts(e);
      if (!np) why.push('<b>' + esc(e.name) + '</b> has no fibre port (only fibre components and fibre tips do' + '; photodiodes, lasers, AOMs, EOMs and choppers have electrical ones' + ')');
      else if (!((end[1] | 0) >= 0 && (end[1] | 0) < np)) why.push('<b>' + esc(e.name) + '</b> has ports ' + portName(e) + ', not ' + fmtV(end[1]));
      else if (!outPort(e, end[1] | 0, first)) { const k = pkey(e.id, end[1] | 0); if (used.has(k)) why.push('port ' + (end[1] | 0) + ' of <b>' + esc(e.name) + '</b> already has ' + used.get(k)); else used.set(k, tag.toLowerCase()); }
    }
    if (why.length) notes.push(tag + ': ' + why.join('; ') + ': left out.');
    else if (!kept.has(pkey(String(A[0]), A[1] | 0) + '|' + pkey(String(B[0]), B[1] | 0))) notes.push(tag + ' could not be joined (both ends on one port?): left out.');
  });
  // link planes and feedthroughs pair by name, exactly two to a name
  const pairs = new Map();
  for (const e of p.elements) {
    const k = e.type === 'link' ? 'link plane ' + e.pair : e.type === 'fcomp' && e.kind === 'thru' ? 'feedthrough ' + e.pair : e.type === 'elec' && e.kind === 'thru' ? 'electrical feedthrough ' + e.pair : null;
    if (k) pairs.set(k, (pairs.get(k) || []).concat(e.name));
  }
  for (const [k, list] of pairs) if (list.length !== 2) notes.push('The ' + esc(k.replace(/^(link plane|electrical feedthrough|feedthrough) /, '$1 pair "')) + '" has ' + list.length + ' member' + (list.length === 1 ? '' : 's') + ' (' + list.map(esc).join(', ') + '): it needs exactly two, one on each tab, with the same "pair" name.');
  // two parts on the one spot is nearly always a slip (one over the other, as in a periscope, is not)
  const spot = new Map();
  for (const e of p.elements) {
    if (e.fromScreen) continue;                      // a particle moved off a screen sits on it until the first trace places it
    if (e.type === 'stl' && e.stock) continue;       // a stock holder's piece: its frame is round the optic it holds
    const z = typeof e.z === 'number' ? e.z : 75, k = e.bench + ':' + Math.round(e.x * 100) + ',' + Math.round(e.y * 100) + ',' + Math.round(z * 100);
    const was = spot.get(k);
    // (a design's stop on its own mirror or lens is where it is meant to be)
    if (was && !(e.group && e.group === was.group && (e.type === 'stop' || was.type === 'stop'))) notes.push('<b>' + esc(was.name) + '</b> and <b>' + esc(e.name) + '</b> sit at the same place (' + e.x + ', ' + e.y + (z !== 75 ? ', at height ' + z : '') + ').');
    else if (!was) spot.set(k, e);
  }
  return notes;
}
const benchNameIn = (p, id) => { const b = p.benches.find(q => q.id === id); return b ? b.name : id; };
/* text as an assistant hands it over: fenced, commented, with trailing commas */
export function parseProjectText(text) {
  let t = String(text || '').trim();
  const fence = t.match(/```[a-zA-Z]*\s*\n([\s\S]*?)```/);
  if (fence) t = fence[1];
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('No JSON object found in the text.');
  t = t.slice(a, b + 1);
  try { return JSON.parse(t); } catch (err) { /* try again, forgiving */ }
  // comments out (not inside strings), then trailing commas
  let out = '', inStr = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inStr) { out += c; if (c === '\\') { out += t[++i] || ''; } else if (c === '"') inStr = false; continue; }
    if (c === '"') { inStr = true; out += c; continue; }
    if (c === '/' && t[i + 1] === '/') { while (i < t.length && t[i] !== '\n') i++; out += '\n'; continue; }
    if (c === '/' && t[i + 1] === '*') { i += 2; while (i < t.length && !(t[i] === '*' && t[i + 1] === '/')) i++; i++; continue; }
    out += c;
  }
  out = out.replace(/,(\s*[}\]])/g, '$1');
  try { return JSON.parse(out); } catch (err) {
    const m = String(err.message).match(/position (\d+)/), at = m ? +m[1] : -1;
    if (at >= 0) { const pre = out.slice(0, at), line = pre.split('\n').length, col = at - pre.lastIndexOf('\n'); throw new Error('The JSON is not valid at line ' + line + ', column ' + col + ': ' + err.message.replace(/ in JSON at position \d+.*$/, '') + '.'); }
    throw new Error('The JSON is not valid: ' + err.message);
  }
}
/* open a project from its data, then the report if anything was changed. Undo stops at it: the bench that was here is among
   the versions kept in this browser. step: a merge of this bench, which one Undo takes back */
export function openProjectData(data, label, step) {
  takeTyped();
  // a design (.optic, .rfd) opened on a bench is put on it, linked (or sent to its own app's bench); a designer opens
  // its own kind alone; JEKray's bench is not JEKrf's, but JEKrf carries on with a JEKray bench (saved as a .jekrf)
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const f = data.format, design = f === OPTIC_FORMAT || f === RFD_FORMAT;
    if (DESIGNER && f !== PAGE_FORMAT) throw new Error(design ? 'that is another kind of design: open it in its own designer.' : 'that is a bench, not a design: open it in ' + (f === RF_FORMAT ? 'JEKrf' : 'JEKray') + '.');
    if (!DESIGNER && design) { placeDesignFile(data, label); return []; }
    if (PAGE_MODE === 'ray' && f === RF_FORMAT) throw new Error('that is a JEKrf bench: open it in JEKrf.');
    if (PAGE_MODE === 'rf' && f === FORMAT) data.format = RF_FORMAT;
  }
  const notes = [];
  data = JSON.parse(JSON.stringify(data));
  prepImport(data, notes);
  const raw = JSON.parse(JSON.stringify(data)), prev = project;
  const dropped = unsaved && prev && prev.elements.length > 0;     // a bench with changes not saved, replaced: said so, and how to get it back
  // (both before the sweeps stop: a setting a sweep is moving is kept as it was before it)
  keepSnapshot('Before opening ' + label);
  const back = step && prev && prev.elements.length ? snapshot(true) : null;
  stopAll(); drivesRest();
  // (something else on the bench: no longer the cloud's, once it has loaded)
  const text = cloud && cloudOpening !== true && cloudOpening !== cloud.id ? JSON.stringify(benchToSave()) : '';
  try { loadProject(data); } catch (err) { setProject(prev); throw err; }
  if (back) checkpointWith(back); else { setHistory([]); setFuture([]); }
  forgetTabsLeft(); panelsAsked(); welcomeGone();
  saver.leave(text, prev && prev.name, cloudOpening);
  checkImport(raw, project, notes);
  lastImport = notes;
  playing.clear(); stepInvalidate('file'); updateSweepButtons();
  selectOne(null); setSelFibreId(null); updateUndoButtons();
  document.getElementById('projName').value = project.name;
  renderBenchTabs();
  changed(true);
  // a phone (the window narrow, not just the bench between two panels): a view kept from a desk does not fit
  if (!raw.view || Math.min(W, typeof innerWidth === 'number' ? innerWidth : W) < 600 && (typeof innerWidth !== 'number' || innerWidth < 760)) openedFit();
  toast('Opened ' + label + (notes.length ? ', with ' + notes.length + ' change' + (notes.length === 1 ? '' : 's') : '') + (dropped ? '. The ' + (DESIGNER ? 'design' : 'bench') + ' you had, not saved, is kept in File \u203a Versions kept in this browser' : ''));
  if (notes.length && !TEST_MODE) showImportReport(notes);
  if (project.mods.length) setTimeout(modsOffer, notes.length ? 600 : 0);   // its mods: offered, never run unasked
  // a link (or an example) may say which panels to show and how
  if (raw.ui) applyUi(raw.ui);
  markUnsaved(false);
  workNoteGone(); if (dropped) workLeft(prev.elements.length);
  if (DESIGNER) opticShow(); else setTimeout(opticOffers, 0);
  return notes;
}
function showImportReport(notes) {
  const dlg = document.getElementById('importDialog');
  document.getElementById('importTitle').textContent = 'Opened, with ' + notes.length + ' change' + (notes.length === 1 ? '' : 's');
  const ul = document.getElementById('importList');
  ul.innerHTML = notes.map(n => '<li>' + n + '</li>').join('');
  if (!dlg.open) dlg.showModal();
}
const importReportText = notes => 'JEKray import report for "' + project.name + '": ' + notes.length + ' change' + (notes.length === 1 ? '' : 's') + '.\n' +
  notes.map(n => '- ' + n.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')).join('\n') +
  '\nPlease correct the .jekray file so that it opens with none of these.\n';
/* a bench being opened, said and painted before the work of it (a large one holds the page a second or more) */
export function opening(label, then) { toast('Opening ' + label + '\u2026'); answerFirst(then); }
/* a lens file (.zmx) offered as a design or a bench: what it is and the way in for it ('' when it is not one) */
export function lensFileSaid(text) {
  if (!/^\s*(VERS|MODE|NAME|NOTE|UNIT)\b[\s\S]*^\s*SURF\s+0/m.test(String(text || '').slice(0, 20000).replace(/[\0\uFEFF\uFFFD]/g, ''))) return '';
  return 'it is a .zmx lens file, which is imported rather than opened. ' + (DESIGNER ? 'On a bench in JEKray, use' : 'Use') + ' File \u203a Import \u203a An element (.zmx)' + (DESIGNER ? ' and tick \u201cOpen it in the Optics designer\u201d.' : '.');
}
export function openJekray(file) {
  if (OPTIC && /\.(zmx|zar)$/i.test(file.name)) { openLensFile(file); return; }
  const r = new FileReader();
  r.onload = () => opening(file.name, () => {
    try {
      let data;
      const lens = lensFileSaid(r.result); if (lens && OPTIC) { openLensFile(file); return; } if (lens) throw new Error(lens);
      try { data = JSON.parse(r.result); } catch (err) { data = parseProjectText(r.result); }
      // (no name inside it: the file's own)
      if (data && typeof data === 'object' && !Array.isArray(data) && !String(data.name || '').trim()) data.name = file.name.replace(/\.(jekray|jekrf|optic|rfd|json)$/i, '') || undefined;
      openProjectData(data, file.name);
      noteRecent({ kind: 'file', label: file.name, json: JSON.stringify(data) });
    } catch (err) {
      toast(file.name + ' could not be opened: ' + err.message, true);
    }
  });
  r.readAsText(file);
}

/* the page's wiring for this module: done once, from boot.js, after every module is loaded */
export function wireOpen() {
  {
    const dlg = document.getElementById('importDialog');
    document.getElementById('importClose').addEventListener('click', () => dlg.close());
    document.getElementById('importCopy').addEventListener('click', () => {
      const t = importReportText(lastImport);
      try { navigator.clipboard.writeText(t).then(() => toast('Report copied'), () => toast('Could not copy: select the list and copy it instead.', true)); }
      catch (err) { toast('Could not copy: select the list and copy it instead.', true); }
    });
  }

}

