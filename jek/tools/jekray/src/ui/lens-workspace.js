import {
  ASM_FIELDS_MAX, ASM_WAVES_MAX, ASPH_ORDERS, MERIT_AT_FIELD, MERIT_AT_FREQ, MERIT_AT_PUPIL, MERIT_OPS, SOLVE_KINDS,
  assemblies, asmAxisAt, asmCheck, asmWay, asmKind, asmMembers, normCond, normLims, normMerit, lensPathed
} from '../core/assembly.js';
import { OPTIC } from '../core/constants.js';
import { TEST_MODE } from '../../../shared/core/runtime.js';
import { hooks } from '../core/hooks.js';
import { glassKey, glassSearch, matLabel, outOfRange } from '../core/glass.js';
import { drawLaid, glassFacts, whenLaid } from './plots.js';
import { future, history, project } from '../state/project.js';
import { getEl, normElement } from '../state/elements.js';
import { benchName } from '../state/tabs.js';
import { lastTrace, sourceLines, traceScene } from '../engines/trace.js';
import { rayPath } from '../engines/lens-engine.js';
import { stackOrder } from '../core/sag.js';
import { ghostPath, ghostsTraceable } from '../engines/lens-ghost.js';
import {
  FOUND_MAX, GLASS_MAKERS, LIMITED, STALL_CYCLES, optStalled, atLimits, pastLimits, glassCandidates, isModel, keepFound, limitKey, meritReport, modelOf,
  nearestGlass, optApply, optProblem, optRun, optValues, optVars, foundApply, foundGlasses, foundHere, substIndices, withGlass
} from '../engines/lens-opt.js';
import {
  cfgSolved, mcAdd, mcKey, mcOf, mcRemove, mcSwitch, mcValue, startAs, startOf, designFaces, facesRefused, conicMost,
  curvMost, followNew, followsBeam, mayFollow, setFollow, ELEMENT_KINDS, LENS_STARTS, MIRROR_KINDS_NEW, SURFACE_KINDS, commitDesign, condFromBench, condFromRays,
  designFigures, designOf, designPrescription, editable, gapMayBeNegative, getV, insertMirror, insertSinglet,
  imageHeld, insertSurface, keyAt, posOf, primaryNm, removeSurface, setV, stackSurface, surfSag, surfaceParts,
  trackOf
} from '../engines/lens-design.js';
import { helpLine, stopButton, throttle } from './panel.js';
import { crossSays } from './parts/lens.js';
import { h } from '../../../shared/ui/dom.js';
import { FF_KEYS, ffLabel } from '../core/freeform.js';
import { DP_KEYS, DP_N, dpLabel } from '../core/diffractive.js';
import { GR_N, grLabel } from '../core/gradient.js';
import { analysesPanel, blockedSays } from './lens-analyses.js';
import { anaSystems, spotDiagram } from '../engines/lens-analysis.js';
import { lensTolState, tolCard, tolStart, tolStop } from './lens-tolerance.js';
import { drawingsCard, lensDrawings } from './lens-drawing.js';
import { makeCard } from './lens-make.js';
import { stockCard } from './lens-stock.js';
import { saveReport } from './lens-report.js';
import { setSelection } from './render.js';
import { changed, showCtxMenu, toast } from './actions.js';
import { saveBench } from '../io/cloud.js';
import { handedLight, opticShow, useOnBench } from '../io/designs.js';
import { checkpoint, dropStep, redo, snapshot, undo } from './tabs.js';
import { isRfAsm, openRfDesign } from './rf-workspace.js';
import { fmtWs, typedNumber } from '../core/format.js';
import { typedDone } from './typed.js';
import { savedShown } from '../../../shared/io/saved-line.js';
import { designPro, keepSign, proMark } from '../../../shared/ui/pro.js';
import { track } from '../../../shared/io/usage.js';
import { deg } from '../core/maths.js';
import { popInvR } from '../engines/field.js';

/* ==========================================================================
   The Optics designer (the lens design workspace)
   An assembly opened on a page of its own: the conditions it is designed for, its layout traced
   by the lens engine, and its element data, surface by surface, to edit as a lens designer does.
   Every change is written to its parts on the bench as it is made (and can be undone there), so
   leaving the workspace is only going back to the bench. A design started from nothing has no
   light on the bench yet: Place on a bench gives it a source for each field and a screen at its
   image, set to its conditions.
   With ?optic the page is the Optics designer, a program of its own (io/designs.js): this workspace is the whole page,
   on the one design its .optic file holds, with the page's bar in its head and Use on a bench in place of going back.
   ========================================================================== */
let WS = null;                     // { asm, tab, sel, draft, took }
const barKept = new Map();         // the page's bar's pieces in the Optics designer's head, by id (drawWs)
const FIELD_COLOURS = ['#5aa9ff', '#5fd38a', '#ff7a6b', '#f2c14e', '#c38bff', '#4fd6d6', '#ff9cd0', '#b0b8c0'];
export const lensDesignOpen = () => !!WS;
/* the assembly open in it (null when it is not open) */
export const lensDesignAsm = () => (WS ? WS.asm : null);
const wsFmt = (v, p) => fmtWs(v, p || 6);
const fmtR = v => v === null || v === undefined ? 'Flat' : wsFmt(v, 7);

/* the light the bench sends the assembly, as conditions: null when none reaches it */
const linesOf = id => { const e = getEl(id); return !e ? [] : e.type === 'source' ? sourceLines(e) : isFinite(e.wavelength) ? [e.wavelength] : []; };
/* a Gaussian beam as three rays, for where and how it comes in: its middle, and its two edges (1/e²) as they run at its end */
function beamEdges(b) {
  if (b.fan || !(b.qi > 0) || !(b.len > 0)) return [];
  const src = getEl(b.src), m2 = src && src.m2 > 1 ? src.m2 : 1, z = b.qr + b.len, w = Math.sqrt(b.nm * 1e-6 * m2 * (z * z + b.qi * b.qi) / (Math.PI * b.qi)), k = popInvR([z, b.qi]);
  return [0, 1, -1].map(s => { const y1 = s * w, y0 = y1 * (1 - k * b.len); return { bench: b.bench, src: b.src, pts: [b.x0 - b.dy * y0, b.y0 + b.dx * y0, b.x0 + b.dx * b.len - b.dy * y1, b.y0 + b.dy * b.len + b.dx * y1] }; });
}
export function asmBenchLight(asm, P) {
  traceScene();
  return condFromRays(asm, P || designPrescription(asm), (lastTrace.rays || []).concat((lastTrace.beams || []).flatMap(b => beamEdges(b))), linesOf);
}

export function openLensDesign(asm, opts) {
  // a system of RF parts opens in the RF designer, unless the optical one is asked for
  if (!(opts && opts.optical) && isRfAsm(asm)) return openRfDesign(asm, opts);
  // a graded-index RF disc is the RF designer's alone (the optical designer has no such part)
  if (asmMembers(asm).some(e => asmKind(e) === 'grin')) { toast(isRfAsm(asm) ? 'A graded-index RF disc is designed in the RF designer only.' : 'A graded-index RF disc can be designed only with RF parts, in the RF designer.', true); return false; }
  const C = asmCheck(asmMembers(asm), asmWay(asm));
  if (!C.ok) { toast('Its parts are no longer on one axis: ' + C.why, true); return false; }
  designOf(asm); track('designer', 'optical');
  // (in the Optics designer the design is the document: never a draft waiting for a bench)
  WS = { asm, tab: 'data', sel: -1, draft: !OPTIC && !!(opts && opts.draft), took: null };
  const sec = shell();
  sec.hidden = false;
  document.body.classList.add('rt-lens-open');
  renderWs();
  sec.focus();
  return true;
}
export function closeLensDesign() {
  if (!WS) return;
  optStop('Stopped: the workspace was closed.');
  tolStop('Stopped: the workspace was closed.');
  const asm = WS.asm;
  WS = null;
  // designed: its parts' fields on the bench are locked against a stray edit (the padlock in their panel opens them)
  asm.lock = true;
  document.getElementById('lensWs').hidden = true;
  document.body.classList.remove('rt-lens-open');
  setSelection(asmMembers(asm));
  changed(true);
}

/* the page's bar's pieces, moved into a designer's head (the Optics designer's here, the RF designer's in
   ui/rf-workspace.js): each found once and kept, since drawn again the head is made anew and they are out of the page
   until put back in it */
export function barPiece(id) {
  const el = barKept.get(id) || document.getElementById(id);
  const it = el ? (el.classList.contains('rt-more') || id === 'btnSpace' || id === 'btnSave' || id === 'savedLine' ? el : el.closest('.rt-more')) : null;
  if (it) barKept.set(id, it);
  return it;
}

/* ---------- The page ---------- */
function shell() {
  let sec = document.getElementById('lensWs');
  if (sec) return sec;
  sec = h('section', { class: 'rt-lens', id: 'lensWs', hidden: '', tabindex: '-1', 'aria-label': 'Optics designer' });
  // (an entry is taken once: its own box begins the Undo step that would otherwise take it again from inside, a relative one twice over)
  sec.addEventListener('change', e => typedDone(e.target), true);
  // the bench's own keys stay on the bench: here Esc goes back, and undo and redo act on the design
  const keys = e => {
    const k = String(e.key || '').toLowerCase(), typing = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && !(e.target.tagName === 'INPUT' && e.target.value === e.target.defaultValue);      // (a box come to and not typed in: Undo is the design's)
    if (WS) WS.tabTo = k === 'tab' ? tabGoal(e.target, e.shiftKey) : null;
    if (k === 'escape') { if (closePop()) { e.stopPropagation(); return; } if (typing && e.target.tagName === 'INPUT') { e.target.value = e.target.defaultValue; typedDone(e.target); if (e.target.select) e.target.select(); e.preventDefault(); e.stopPropagation(); return; } if (OPTIC) return; e.preventDefault(); leave(); }
    else if (OPTIC && (e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); saveBench(); }
    else if ((e.ctrlKey || e.metaKey) && !typing && (k === 'z' || k === 'y')) { e.preventDefault(); if (k === 'y' || e.shiftKey) redo(); else undo(); afterUndo(); }
    // Escape gives up what is being typed; the arrows go along the row of tabs
    else if (!e.ctrlKey && !e.metaKey && !e.altKey && /^(arrowleft|arrowright|home|end)$/.test(k) && e.target.getAttribute('role') === 'tab') {
      const T = [...e.target.parentElement.querySelectorAll('[role=tab]')], n = T[k === 'home' ? 0 : k === 'end' ? T.length - 1 : (T.indexOf(e.target) + (k === 'arrowright' ? 1 : T.length - 1)) % T.length]; e.preventDefault(); n.focus(); n.click();
    }
    e.stopPropagation();
  };
  sec.addEventListener('keydown', keys);
  // (with nothing in focus the keys are the designer's still, while it is open)
  document.addEventListener('keydown', e => { if (WS && !sec.hidden && e.target === document.body && !document.querySelector('dialog[open]') && String(e.key).toLowerCase() !== 'tab') keys(e); });
  ['keyup', 'copy', 'cut', 'paste'].forEach(t => sec.addEventListener(t, e => e.stopPropagation()));
  wsPress(sec);
  document.body.append(sec);
  return sec;
}
const nameFile = name => { if (project.name === name) return; project.name = name; const n = document.getElementById('projName'); if (n) n.value = name; savedShown(); };
function afterUndo() {
  // (what the last message said was done is undone)
  const said = document.getElementById('lensToast'); if (said) said.classList.remove('show', 'act');
  if (!WS) return;
  optStop('Stopped: undone.');
  tolStop('Stopped: undone.');
  // the record is replaced by an undo: find it again by its id
  const a = (project.assemblies || []).find(x => x.id === WS.asm.id);
  if (!a || !asmMembers(a).length) { WS = null; document.getElementById('lensWs').hidden = true; document.body.classList.remove('rt-lens-open'); if (!(OPTIC && assemblies().length)) toast('The design was undone'); if (OPTIC) opticShow(); return; }
  WS.asm = a; designOf(a);
  WS.asp = WS.ff = WS.ph = null;                    // (rows of terms opened and not yet typed in go with the step that opened them)
  if (OPTIC) nameFile(a.name);
  renderWs();
}
function leave() {
  if (OPTIC) return;
  if (WS && WS.draft) { checkpoint(); placeOnBench(WS.asm); }
  closeLensDesign();
}

/* A value typed in is committed when its field loses focus, often to the next field: the page is
   drawn again just after, focus kept on the field (by its label) the person moved to. */
let rendering = false, deferRender = false, renderTimer = 0;
// the theme changed: the workspace drawn again, its charts in the new ink (the coating workspace's wiring calls it)
export function wsRetheme() { if (WS) renderWs(); }
/* what is in focus, by its name and which of that name it is: found again in the page drawn anew, so Return, Undo or a tab
   chosen leaves the keyboard where it was */
// (a V is Vary, pressed, and Fix after: the same button)
const focusName = e => e.tagName + '|' + (e.getAttribute('aria-label') || e.textContent).replace(/^(Vary|Fix) /, 'V ');
const focusLike = e => [...document.querySelectorAll('#lensWs ' + e.tagName.toLowerCase())].filter(x => focusName(x) === focusName(e));
function focusKept() {
  const a = document.activeElement; if (!a || !a.closest || !a.closest('#lensWs') || a.id === 'lensWs' || WS.tabTo) return () => {};
  const n = focusLike(a).indexOf(a);
  return () => { if (document.activeElement !== document.body) return; const e = focusLike(a)[n]; if (e && !e.disabled) { e.focus({ preventScroll: true }); if (e.select) e.select(); } };
}
function renderSoon() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(() => {
    renderTimer = 0;
    renderWs();
  }, 0);
}
/* a field's change: ignored while the page is being drawn again (a field taken away fires its own) */
const fromField = (el, fn) => () => { if (rendering || !el.isConnected) return; deferRender = true; try { fn(); } finally { deferRender = false; } };
function renderWs() {
  if (!WS) return;
  if (deferRender) { renderSoon(); return; }
  clearTimeout(renderTimer); renderTimer = 0;
  const back = focusKept();
  rendering = true;
  try { drawWs(); } finally { rendering = false; }
  back();
}
/* the tab chosen, as a card */
function tabCard(asm, P, F) {
  // (a tab that cannot be drawn is said, and leaves the others, the table and Undo where they are)
  try { return tabCardOf(asm, P, F); } catch (e) {
    setTimeout(() => { throw e; }, 0);
    return h('div', { class: 'rt-lcard', role: 'tabpanel' }, h('p', { class: 'rt-lnote' }, 'This cannot be shown for the design as it is. Undo takes back the last change.'));
  }
}
const tabCardOf = (asm, P, F) => WS.tab === 'data' ? dataCard(asm, P) : WS.tab === 'cfg' ? configsCard(asm, P) : WS.tab === 'merit' ? meritCard(asm, P) : WS.tab === 'opt' ? optCard(asm, P) : WS.tab === 'tol' ? tolCard({ asm, P, redraw: renderWs, live: liveRender, state: WS.tolState || (WS.tolState = {}), edit: tolEdit }) : WS.tab === 'draw' ? drawTab(asm) : WS.tab === 'stock' ? stockCard({ asm, P, redraw: renderWs, edit, toast }) : analysesPanel(asm, P, F, WS.ana || (WS.ana = {}), lateRedraw);
/* Drawn again while an optimiser or a tolerance run works the design (a few times a second): the layout, the figures and
   the tab's own card alone, put in place of what was there, so the page stays scrolled where it is (a wheel's scroll goes
   on through it), and never between a press and its release, nor under a box being typed in: a click is never lost. */
let wsPressed = false, wsOwed = false;
function wsPress(sec) {
  const up = () => { if (wsPressed) setTimeout(() => { wsPressed = false; if (wsOwed) { wsOwed = false; liveRender(); } }, 50); };     // (the click that follows the release, first)
  sec.addEventListener('pointerdown', e => { wsPressed = !e.target.classList.contains('rt-lbody'); }, true);       // (the scroll bar's own press: it stays as it is)
  for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, up, true);
}
const wsTyping = card => { const a = document.activeElement; return !!a && card.contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName); };
function drawLive() {
  if (!WS) return;
  if (wsPressed) { wsOwed = true; return; }
  const sec = document.getElementById('lensWs'), asm = WS.asm, main = sec.querySelector('.rt-lmain'), cond = sec.querySelector('.rt-lcond');
  if (!main || !cond || main.children.length !== 4 || !asmCheck(asmMembers(asm), asmWay(asm)).ok) { renderWs(); return; }
  const P = designPrescription(asm), F = designFigures(asm, P), [layout, figs, , card] = main.children;
  rendering = true;
  try {
    main.style.minHeight = main.offsetHeight + 'px';                    // (no shorter while its cards are changed over: the scroll would jump)
    layout.replaceWith(layoutCard(asm, P, F)); figs.replaceWith(figuresStrip(F, P));
    const c2 = conditionsCard(asm, F); if (c2.outerHTML !== cond.outerHTML && !wsTyping(cond)) cond.replaceWith(c2);
    if (!wsTyping(card)) card.replaceWith(tabCard(asm, P, F));
    drawLaid();
  } finally { rendering = false; main.style.minHeight = ''; }
}
/* what an analysis asks for once its own work is done (redraw.late): drawn as a run draws it, the page left where it is */
const lateRedraw = Object.assign(() => renderWs(), { late: () => liveRender() });
const nameSize = t => String(Math.max(6, Math.min(40, t.length + 1)));
function drawWs() {
  const sec = document.getElementById('lensWs'), asm = WS.asm;
  const C = asmCheck(asmMembers(asm), asmWay(asm));
  if (!C.ok) {
    // a step just made that the light can no longer be followed through is not kept: the design as it was, and why
    const step = history[history.length - 1];
    if (WS.goodSteps !== undefined && history.length > WS.goodSteps && step) {
      WS.goodSteps = undefined;
      dropStep(step); afterUndo();
      if (WS) toast('That was not done: ' + C.why + ' The design is as it was.', true);
      return;
    }
    closeLensDesign(); toast('Its parts are no longer on one axis: ' + C.why, true); return;
  }
  WS.goodSteps = history.length;
  // (another tab's table is another table: the page, and the row of tabs on it, stays where it is)
  const sameTab = WS.tabDrawn === WS.tab; WS.tabDrawn = WS.tab;
  const said = document.getElementById('lensToast');        // (what it last said stays up as the design is drawn again)
  const P = designPrescription(asm), F = designFigures(asm, P);
  const scroll = sec.querySelector('.rt-lbody') ? sec.querySelector('.rt-lbody').scrollTop : 0;
  // (the tables of the tab shown: each stays where it was on the screen, along and down, whatever grows or goes above it)
  const tables = () => [...sec.querySelectorAll('.rt-lmain > :last-child .rt-ltwrap')], topOf = () => { const b = sec.querySelector('.rt-lbody'), w = tables()[0]; return b && w ? w.getBoundingClientRect().top - b.getBoundingClientRect().top : null; };
  // (an entry in the conditions keeps their card where it is instead: the box is there under the mouse)
  const inCond = !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#lensWs .rt-lcond')) || WS.condEdit; WS.condEdit = false;
  const was = WS.shownTab === WS.tab && WS.shownAsm === asm.id ? { top: topOf(), left: tables().map(w => w.scrollLeft) } : null;
  WS.shownTab = WS.tab; WS.shownAsm = asm.id;
  sec.replaceChildren();
  const name = h('input', { class: 'rt-lname', type: 'text', value: asm.name, size: nameSize(asm.name), 'aria-label': 'Design name', title: 'The design’s name: click to change it', spellcheck: 'false' });
  // (as wide as the name as it is typed; Return finishes it)
  name.addEventListener('input', () => { name.size = nameSize(name.value); });
  name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); name.blur(); } });
  name.addEventListener('change', fromField(name, () => { checkpoint(); asm.name = String(name.value || 'Assembly').slice(0, 80); changed(false); renderWs(); }));
  // the Optics designer: the design is the document, its name the file's, and the page's own bar (JEKsuite's mark, File,
  // the keep sign, Save, the account) is moved up here, the bench under it never shown
  if (OPTIC) name.addEventListener('change', () => nameFile(asm.name));
  const moved = barPiece;
  sec.append(h('header', { class: 'rt-lhead' + (OPTIC ? ' rt-ophead' : '') },
    ...(OPTIC ? [moved('btnSpace'), h('a', { class: 'rt-hmark rt-opmark', href: '/jek/products/design-software/jekray/#optics-designer', target: '_blank', rel: 'noopener', title: 'About the Optics designer, on JEKray\u2019s page' }, 'Optics designer'), moved('btnFile'),
      h('nav', { class: 'rt-lcrumb', 'aria-label': 'The design' }, name, moved('savedLine'))]
      : [h('span', { class: 'rt-hmark' }, 'JEKray'),
        h('nav', { class: 'rt-lcrumb', 'aria-label': 'Where you are' }, h('span', { class: 'from' }, benchName(asm.bench)), h('span', { 'aria-hidden': 'true' }, '›'), name, h('span', { class: 'rt-lpill' }, 'Optics designer'))]),
    h('span', { class: 'rt-lgap' }),
    ...cfgPicker(asm),
    h('button', { class: 'rt-btn rt-icon quiet', type: 'button', title: history.length ? 'Undo (Ctrl+Z)' : 'Nothing to undo', disabled: history.length ? null : '', 'aria-label': 'Undo', onclick: () => { undo(); afterUndo(); } }, '↶'),
    h('button', { class: 'rt-btn rt-icon quiet', type: 'button', title: future.length ? 'Redo (Ctrl+Y)' : 'Nothing to redo', disabled: future.length ? null : '', 'aria-label': 'Redo', onclick: () => { redo(); afterUndo(); } }, '↷'),
    ...(isRfAsm(asm) ? [h('button', { class: 'rt-btn quiet', type: 'button', title: 'The same parts in the RF designer: the feed horn’s beam through them to its goal', onclick: () => { closeLensDesign(); openRfDesign(asm); } }, 'RF designer')] : []),
    proMark(h('button', { class: 'rt-btn', type: 'button', title: 'The design as a PDF: its conditions, first order, layout, prescription, Seidel sums, analyses, tolerances and each lens’s drawing', onclick: () => { if (designPro('save a design report')) saveReport(asm); } }, 'Report (PDF)'), 'save a design report'),
    ...(OPTIC ? [moved('btnSave'),
      h('button', { class: 'rt-btn primary', type: 'button', id: 'lensUse', title: 'Put this design on the bench in JEKray, with a source for each field and a screen at its image; it follows the design as you change it here', onclick: useOnBench }, 'Use on a bench'),
      moved('acct')]
      : [h('button', { class: 'rt-btn primary', type: 'button', id: 'lensLeave', title: WS.draft ? 'Put it on the bench, with a source for each field and a screen at its image' : 'Back to the bench, where its parts are as designed here (Esc)', onclick: leave },
        WS.draft ? 'Place on a bench' : 'Back to the bench')])));
  // (the sign beside Save, made again beside it: ui/pro.js)
  if (OPTIC) keepSign();
  const body = h('div', { class: 'rt-lbody' });
  body.append(conditionsCard(asm, F), h('div', { class: 'rt-lmain' }, layoutCard(asm, P, F), figuresStrip(F, P), tabsBar(), tabCard(asm, P, F)));
  sec.append(body, said || h('div', { class: 'rt-toast', id: 'lensToast', role: 'status', 'aria-live': 'polite' }));
  drawLaid();                              // (its charts at their own heights before the scroll is put back)
  body.scrollTop = scroll;
  if (was) {
    const top = topOf(), H = body.clientHeight;
    // where to scroll to: the table where it stood, measured from where the page is now (a page grown shorter is not at its old scroll);
    // with room kept under a tab too short for that, so the page does not slide to its new end
    const to = !inCond && sameTab && was.top !== null && top !== null && was.top < H ? Math.max(0, body.scrollTop + top - was.top) : scroll;
    const short = to - (body.scrollHeight - body.clientHeight);
    if (short > 0.5) body.lastChild.style.minHeight = body.lastChild.offsetHeight + short + 'px';
    if (Math.abs(body.scrollTop - to) > 0.5) body.scrollTop = to;
    tables().forEach((w, i) => { if (was.left[i]) w.scrollLeft = was.left[i]; });
  }
  // Tab from an entry goes on to the next box: the one it was making for (tabGoal) went with the old table, so its like is found in
  // this one, once the browser has done with the key
  if (WS.tabTo) {
    const { label, tag, n } = WS.tabTo; WS.tabTo = null;
    setTimeout(() => { const e = WS && document.activeElement === document.body && tabStops(sec.querySelector('.rt-lbody')).filter(x => x.tagName === tag && x.getAttribute('aria-label') === label)[n]; if (e) { e.focus({ preventScroll: false }); if (e.select) e.select(); } }, 0);
  }
}

/* a change: undoable, solved, written to the parts, shown */
function tolEdit(fn) {
  checkpoint();
  fn(designOf(WS.asm));
  changed(false);
  renderWs();
}
/* the Drawings tab: the sheet of the lens chosen and, for an optical design, what it is made to and Make the part */
function drawTab(asm) {
  const st = WS.drawState || (WS.drawState = { redraw: renderWs, edit: fn => edit(() => { fn(); return false; }) }), card = drawingsCard(asm, st);
  if (asm.kind !== 'rf') { const all = lensDrawings(asm), i = Math.min(st.drawing || 0, all.length - 1); if (all.length) card.append(makeCard(asm, all[i], i, st)); }
  return card;
}
function edit(fn) {
  optStop('Stopped: the design was changed by hand.');
  tolStop('Stopped: the design was changed.');
  const ahead = future.slice(); checkpoint();
  const asm = WS.asm, step = history[history.length - 1], faces = designFaces(asm), P = designPrescription(asm);
  const r = fn(P, asm);
  if (typeof r === 'string') { dropStep(step, ahead); afterUndo(); toast(r, true); return; }
  if (r !== false) {
    const notes = commitDesign(asm, P);
    if (faceBack(step, faces)) return;
    if (notes.length) toast(notes.join(' '), true);
    // (what was wrong before this step, and is not said again of it, is put right)
    else { const s = document.getElementById('lensToast'); if (s && s.classList.contains('bad')) s.classList.remove('show', 'act', 'bad'); }
  }
  if (noStep(step, ahead)) { renderWs(); return; }
  changed(false);
  renderWs();
}
/* an entry that was refused, or that left everything as it was (a box's own value entered again): no step for Undo, and what could be redone still can be */
function noStep(step, ahead) {
  if (snapshot() !== step) return false;
  dropStep(step, ahead);
  return true;
}

/* a change that leaves a face too tight to reach its edge is not kept: the design as it was before its step, and why (true) */
function faceBack(step, faces) {
  const no = facesRefused(WS.asm, faces);
  if (!no) return false;
  dropStep(step); afterUndo();
  toast(no + ' The design is as it was.', true);
  return true;
}

/* ---------- Design conditions ---------- */
const parseNum = v => typedNumber(v), notNumber = t => toast('\u2018' + String(t).slice(0, 30) + '\u2019 is not a number. It is as it was.', true);
function wsNumInput(value, set, opts) {
  const i = h('input', { type: 'text', inputmode: 'decimal', value: wsFmt(value), class: 'rt-lnum', 'aria-label': opts.label, spellcheck: 'false' });
  i.addEventListener('change', fromField(i, () => { const v = parseNum(i.value); if (v === null) { notNumber(i.value); i.value = wsFmt(value); if (document.activeElement === i) i.select(); return; } set(v); }));
  return i;
}
function condEdit(fn) {
  const ahead = future.slice(); checkpoint(); const step = history[history.length - 1];
  const c = JSON.parse(JSON.stringify(WS.asm.cond));
  fn(c);
  WS.asm.cond = normCond(c); WS.condEdit = true;
  const notes = commitDesign(WS.asm, designPrescription(WS.asm));
  if (noStep(step, ahead)) { renderWs(); return; }
  if (notes.length) toast(notes.join(' '), true);
  changed(false);
  renderWs();
}
function conditionsCard(asm, F) {
  const c = asm.cond, card = h('section', { class: 'rt-lcard rt-lcond', 'aria-label': 'Design conditions' }, h('h2', null, 'Design conditions'));
  const fin = !!(c.object && c.object.kind === 'finite');
  card.append(h('p', { class: 'rt-lsub' }, fin ? 'What it is designed and analysed for: an object at this distance, points on it at these heights, through this aperture.' : 'What it is designed and analysed for: light from infinity at these angles, through this aperture.'));
  // the object: at infinity, or at a distance; the fields go with it (angles to heights, and back)
  const ok = h('select', { 'aria-label': 'Object' }, h('option', { value: 'inf' }, 'At infinity'), h('option', { value: 'finite' }, 'At a distance (mm)'));
  ok.value = fin ? 'finite' : 'inf';
  ok.addEventListener('change', fromField(ok, () => condEdit(cc => {
    if (ok.value === 'finite') {
      const d = isFinite(F.efl) && F.efl ? +(2 * Math.abs(F.efl)).toPrecision(4) : 100;
      cc.object = { kind: 'finite', d };
      cc.fields = cc.fields.map(f => ({ deg: +(d * Math.tan(f.deg * deg)).toPrecision(5), w: f.w }));
    } else {
      const d = cc.object.d;
      delete cc.object;
      cc.fields = cc.fields.map(f => ({ deg: +(Math.atan(f.deg / d) / deg).toPrecision(5), w: f.w }));
      if (cc.aperture.kind === 'na') cc.aperture = { kind: 'epd', v: +F.epd.toPrecision(6) };
    }
  })));
  card.append(h('h3', null, 'Object'), h('div', { class: 'rt-lrow' }, ok, fin ? wsNumInput(c.object.d, v => condEdit(cc => { if (v > 0) cc.object.d = v; }), { label: 'Object distance' }) : ''));
  if (fin) card.append(h('p', { class: 'rt-lsub' }, 'Before the first surface. Magnification ' + wsFmt(F.mag, 4) + ', the image ' + wsFmt(F.imgDist, 6) + ' mm after the last surface (paraxial).'));
  // the aperture
  const kind = h('select', { 'aria-label': 'Aperture given as' }, h('option', { value: 'epd' }, 'Entrance pupil diameter (mm)'), h('option', { value: 'fno' }, 'F-number (paraxial)'), ...(fin ? [h('option', { value: 'na' }, 'NA at the object')] : []));
  kind.value = c.aperture.kind;
  kind.addEventListener('change', fromField(kind, () => condEdit(cc => { const v = kind.value === 'fno' ? F.fno : kind.value === 'na' ? F.na : F.epd; cc.aperture = { kind: kind.value, v: isFinite(v) && v > 0 ? +v.toPrecision(6) : (kind.value === 'fno' ? 4 : kind.value === 'na' ? 0.1 : 10) }; })));
  card.append(h('h3', null, 'Aperture'), h('div', { class: 'rt-lrow' }, kind, wsNumInput(c.aperture.v, v => condEdit(cc => { cc.aperture.v = v; }), { label: 'Aperture' })));
  // the fields
  card.append(h('h3', null, fin ? 'Fields (object height mm, weight)' : 'Fields (angle °, weight)'));
  c.fields.forEach((f, i) => card.append(h('div', { class: 'rt-lrow' },
    h('span', { class: 'rt-lswatch', style: 'background:' + FIELD_COLOURS[i % FIELD_COLOURS.length], 'aria-hidden': 'true' }),
    wsNumInput(f.deg, v => { if (!fin && Math.abs(v) > 89) { toast('A field angle is 89° at most, to either side. It is as it was.', true); renderWs(); return; } condEdit(cc => { cc.fields[i].deg = v; }); }, { label: 'Field ' + (i + 1) + (fin ? ' height' : ' angle') }),
    wsNumInput(f.w, v => condEdit(cc => { cc.fields[i].w = v; }), { label: 'Field ' + (i + 1) + ' weight' }),
    c.fields.length > 1 ? h('button', { class: 'rt-lx', type: 'button', 'aria-label': 'Remove field ' + (i + 1), onclick: () => condEdit(cc => { cc.fields.splice(i, 1); }) }, '×') : h('span', { class: 'rt-lx' }))));
  if (c.fields.length < ASM_FIELDS_MAX) card.append(h('button', { class: 'rt-link', type: 'button', onclick: () => condEdit(cc => { const m = Math.max(...cc.fields.map(f => f.deg)), st = fin ? Math.max(0.5, +(0.05 * cc.object.d).toPrecision(1)) : m > 0 ? +(0.5 * m).toPrecision(2) : 1;   /* from infinity: half as far again as the widest field (a telescope's fraction of a degree, a camera's tens); 1° from the axis alone */ cc.fields.push({ deg: +(m + st).toFixed(3), w: 1 }); }) }, 'Add a field'));
  // the wavelengths
  card.append(h('h3', null, 'Wavelengths (nm, weight)'));
  c.waves.forEach((w, i) => {
    const pr = h('input', { type: 'radio', name: 'lensPrimary', 'aria-label': 'Primary wavelength', title: 'The primary wavelength: first order and the Seidel sums are at it' });
    pr.checked = i === c.primary;
    pr.addEventListener('change', fromField(pr, () => condEdit(cc => { cc.primary = i; })));
    card.append(h('div', { class: 'rt-lrow' }, pr,
      wsNumInput(w.nm, v => condEdit(cc => { cc.waves[i].nm = v; }), { label: 'Wavelength ' + (i + 1) }),
      wsNumInput(w.w, v => condEdit(cc => { cc.waves[i].w = v; }), { label: 'Wavelength ' + (i + 1) + ' weight' }),
      c.waves.length > 1 ? h('button', { class: 'rt-lx', type: 'button', 'aria-label': 'Remove wavelength ' + (i + 1), onclick: () => condEdit(cc => { cc.waves.splice(i, 1); if (i < cc.primary) cc.primary--; if (cc.primary >= cc.waves.length) cc.primary = cc.waves.length - 1; }) }, '×') : h('span', { class: 'rt-lx' })));
  });
  const wb = h('div', { class: 'rt-lrow' });
  if (c.waves.length < ASM_WAVES_MAX) wb.append(h('button', { class: 'rt-link', type: 'button', onclick: () => condEdit(cc => { cc.waves.push({ nm: Math.round(Math.max(...cc.waves.map(w => w.nm)) + 50), w: 1 }); }) }, 'Add a wavelength'));
  wb.append(h('button', { class: 'rt-link', type: 'button', title: 'F, d and C: 486.13, 587.56 and 656.27 nm, d primary', onclick: () => condEdit(cc => { cc.waves = [{ nm: 486.13, w: 1 }, { nm: 587.56, w: 1 }, { nm: 656.27, w: 1 }]; cc.primary = 1; }) }, 'Visible (F, d, C)'));
  card.append(wb);
  // (in the Optics designer, the light the bench it was opened from sent with it, when it did)
  if (!OPTIC || handedLight()) card.append(h('button', { class: 'rt-btn rt-ltake', type: 'button', onclick: takeFromBench, title: OPTIC ? 'The fields, wavelengths and beam of the light arriving at it on ' + handedLight().bench + ', when it was opened from there' : 'The fields, wavelengths and beam of the light arriving at it on the bench' }, 'Take conditions from the bench'));
  if (WS.took) card.append(h('div', { class: 'rt-lnote good', role: 'status' }, WS.took));
  if (WS.draft) card.append(h('div', { class: 'rt-lnote' }, 'A new design has no light on the bench yet. Place on a bench gives it a source for each field and a screen at its image, set to these conditions.'));
  return card;
}
function takeFromBench() {
  const asm = WS.asm, B = OPTIC ? (handedLight() || {}).B : asmBenchLight(asm);
  if (!B) { WS.took = null; toast('No light from the bench reaches it: nothing to take.', true); renderWs(); return; }
  condEdit(cc => { const nc = condFromBench({ cond: cc }, B); for (const k of Object.keys(cc)) delete cc[k]; Object.assign(cc, nc); });
  const c = asm.cond, waves = c.waves.length === 1 ? 'one wavelength, ' + wsFmt(c.waves[0].nm, 5) + ' nm' : c.waves.map(w => wsFmt(w.nm, 5)).join(', ') + ' nm';
  WS.took = 'Taken from the light arriving at it on ' + (OPTIC ? handedLight().bench : benchName(asm.bench)) + ': ' + (B.object
    ? 'light from points ' + wsFmt(B.object, 4) + ' mm before it, up to ' + wsFmt(Math.max(...B.heights), 3) + ' mm off the axis, NA ' + wsFmt(B.na, 3) + ', '
    : (B.epd > 1e-6 ? 'a beam ' + wsFmt(B.epd, 3) + ' mm across, ' : '') + 'fields to ' + wsFmt(Math.max(...B.fields), 3) + '°, ') + waves + '.';
  renderWs();
}

/* ---------- The layout: the meridional rays of each field, traced by the lens engine ---------- */
function layoutCard(asm, P, F) {
  const card = h('div', { class: 'rt-lcard rt-llayout' });
  const stats = h('span', { class: 'mono' }, F.object ? 'm ' + wsFmt(F.mag, 4) + ' · NA ' + wsFmt(Math.abs(F.na), 3) + ' at the object · f/' + wsFmt(F.wfno, 4) + ' working · fields to ' + wsFmt(F.fmax, 4) + ' mm'
    : (isFinite(F.efl) ? 'EFL ' + wsFmt(F.efl, 5) + ' mm · f/' + wsFmt(F.fno, 3) : 'Afocal') + ' · fields to ' + wsFmt(F.fmax, 3) + '°');
  card.append(h('div', { class: 'rt-lltop' }, h('span', null, 'Layout, in the plane of the fields'), stats));
  const cv = h('canvas', { role: 'img', 'aria-label': 'The design’s layout: its lenses, stop and image plane, with rays from each field' });
  card.append(cv);
  whenLaid(() => drawLayout(cv, asm, P, F));
  return card;
}
/* the layout in the plane of the fields, in the engine's own frame (y across, z along the first
   axis), each surface drawn in its own frame, so folds, tilts and decentres show as they are:
   each lens an outline, each mirror its face, each stop its two blades, the rays from each field */
export function layoutData(asm, P, F) {
  const S = F.S, c = asm.cond, out = { lenses: [], mirrors: [], stops: [], rays: [], axis: [], image: null, imageZ: S.imageZ, zEnd: S.z[S.N - 1], folded: !!S.fr };
  const sps = surfaceParts(P);
  // a point (y across, z along) in surface i's own frame, to [y, z] in the drawing's
  const at = (i, y, zl) => {
    if (!S.fr) return [y, S.z[i] + zl];
    const f = S.fr[i], Q = f.R;
    return [f.o[1] + Q[4] * y + Q[5] * zl, f.o[2] + Q[7] * y + Q[8] * zl];
  };
  // heights across a face, closer together toward its edge where a steep one turns fastest; its sag there (at the very edge of a
  // hemisphere, whose sag rounding can put out of reach, that of a point just inside)
  const across = r => Array.from({ length: 49 }, (_, q) => (q === 24 ? 0 : -r * Math.cos(Math.PI * q / 48)));
  const sagAt = (s, y) => { const v = wsSag(s, y); if (isFinite(v)) return v; const u = wsSag(s, y * (1 - 1e-9)); return isFinite(u) ? u : 0; };
  const prof = (k, hmax) => { const s = P.surfaces[k], pts = []; for (const y of across(hmax)) pts.push([y, sagAt(s, y)]); return pts; };
  const semiOf = s => isFinite(s.semi) && s.semi > 0 ? s.semi : 10;
  let i = 0;
  while (i < P.surfaces.length) {
    const sp = sps[i];
    if (sp.kind === 'stop') { const r = P.surfaces[i].semi, e = Math.max(r * 0.35, 1.5); out.stops.push([[at(i, r, 0), at(i, r + e, 0)], [at(i, -r, 0), at(i, -r - e, 0)]]); i++; continue; }
    if (sp.kind === 'mirror') {
      const pr = prof(i, semiOf(P.surfaces[i]));
      // its face, and its back a little behind it (the side the light doesn't reach)
      out.mirrors.push({ face: pr.map(([y, z]) => at(i, y, z)), back: pr.map(([y, z]) => at(i, y, z + Math.max(0.6, 0.04 * semiOf(P.surfaces[i])))) });
      i++; continue;
    }
    // a lens or window: an outline round its faces, each pair joined at the rim of the larger. A face is the stack of the
    // surfaces sharing a vertex (a gap of 0 between them on the part): across it, the member whose annulus (hole to clear
    // radius) holds the height gives the sag, else the widest; a surface met more than once counts at its first meeting
    const own = []; for (let j = 0; j < sp.n; j++) { const s = P.surfaces[i + j]; if (!s.from || s.from.v === undefined || s.faceOwn) own.push(i + j); }
    const el = getEl(sp.id), gapsEl = el && el.gaps ? (P.parts[sp.pi].flip ? el.gaps.slice().reverse() : el.gaps) : null;
    const idxOf = k => { const s = P.surfaces[k]; return s.from && s.from.i !== undefined && el ? (P.parts[sp.pi].flip ? el.surfaces.length - 1 - s.from.i : s.from.i) : k - i; };
    const stacks = [];
    own.sort((p, q) => idxOf(p) - idxOf(q)).forEach(k => { const j = idxOf(k), st = stacks[stacks.length - 1]; if (st && gapsEl && gapsEl[j - 1] === 0) st.m.push(k); else stacks.push({ m: [k] }); });
    const ks = stacks.map(st => st.m[0]);
    const stProf = st => {
      const semi = Math.max(...st.m.map(k => semiOf(P.surfaces[k]))), edges = [...new Set(st.m.flatMap(k => [P.surfaces[k].semi, P.surfaces[k].obs || 0].filter(r => r > 0 && r < semi)))];
      const ys = across(semi); for (const r of edges) for (const sg of [1, -1]) ys.push(sg * (r - 1e-6), sg * (r + 1e-6)); ys.sort((p, q) => p - q);
      const wide = st.m.reduce((p, q) => (semiOf(P.surfaces[q]) > semiOf(P.surfaces[p]) ? q : p));
      return ys.map(y => { const r = Math.abs(y), k = st.m.filter(q => r >= (P.surfaces[q].obs || 0) - 1e-9 && r <= P.surfaces[q].semi + 1e-9).sort((a, b) => stackOrder({ semi: P.surfaces[a].semi, hole: P.surfaces[a].obs }, { semi: P.surfaces[b].semi, hole: P.surfaces[b].obs }))[0] ?? wide, zz = sagAt(P.surfaces[k], y); return [y, isFinite(zz) ? zz : 0, k]; });
    };
    const ps = stacks.map(stProf);
    for (let j = 0; j < sp.n; j++) {
      const k = i + j, s = P.surfaces[k];
      if (!s.mirror) continue;
      const zz = y => sagAt(s, y);
      const seg = (lo, hi) => { const pts = []; for (let q = 0; q <= 12; q++) { const y = lo + (hi - lo) * q / 12; pts.push(at(k, y, zz(y))); } return pts; };
      const r1 = s.semi, r0 = s.obs || 0; (out.zones || (out.zones = [])).push(seg(r0, r1), seg(-r1, -r0));
    }
    for (let j = 0; j + 1 < ks.length; j++) {
      const a = ps[j], b = ps[j + 1], ka = ks[j], kb = ks[j + 1], ha = a[a.length - 1][0], hb = b[b.length - 1][0], poly = [];
      for (const [y, z, k] of a) poly.push(at(k, y, z));
      if (hb > ha) poly.push(at(ka, hb, a[a.length - 1][1]));
      if (ha > hb) poly.push(at(kb, ha, b[b.length - 1][1]));
      for (let q = b.length - 1; q >= 0; q--) poly.push(at(b[q][2], b[q][0], b[q][1]));
      if (ha > hb) poly.push(at(kb, -ha, b[0][1])); else if (hb > ha) poly.push(at(ka, -hb, a[0][1]));
      out.lenses.push(poly);
    }
    i += sp.n;
  }
  // the axis, from before the first surface through each vertex it turns at, to the image; from a
  // finite object, from the object itself when it is near enough to draw
  let lead = Math.max(5, 0.25 * S.imageZ);
  if (S.obj && S.obj <= 3 * Math.max(Math.abs(S.imageZ), 10)) {
    lead = S.obj;
    const hm = Math.max(...c.fields.map(f => Math.abs(f.deg)));
    out.object = hm > 0 ? [[0, -S.obj], [hm, -S.obj]] : null;
  }
  if (S.ax) {
    out.axis.push([-lead * S.ax[0].d[1], -lead * S.ax[0].d[2]]);
    S.ax.forEach((a, k) => { if (k === 0 || P.surfaces[k].mirror) out.axis.push([a.p[1], a.p[2]]); });
    out.axis.push([S.img.p[1] + S.img.d[1] * 0.05 * lead, S.img.p[2] + S.img.d[2] * 0.05 * lead]);
    out.image = { p: [S.img.p[1], S.img.p[2]], e: [S.img.e2[1], S.img.e2[2]] };
  } else {
    out.axis.push([0, -lead], [0, S.imageZ + 0.05 * lead]);
    out.image = { p: [0, S.imageZ], e: [1, 0] };
  }
  out.lead = lead;
  c.fields.forEach((f, fi) => {
    // the edges, the middle and halfway of the pupil; but where some of those are stopped (a telescope's secondary in the
    // middle, a rim at the edge), five spread over the heights the light gets through, so its way through is what is drawn
    const STD = [-1, -0.5, 0, 0.5, 1], at = py => rayPath(S, f.deg * deg, 0, py);
    let rs = STD.map(at);
    if (rs.some(r => !r || r.lost !== -1)) {
      const ok = [];
      for (let q = 0; q <= 80; q++) { const py = -1 + q / 40, r = at(py); if (r && r.lost === -1) ok.push(r); }
      if (ok.length) rs = ok.length <= 5 ? ok : [0, 1, 2, 3, 4].map(q => ok[Math.round(q * (ok.length - 1) / 4)]);
    }
    for (const r of rs) if (r) out.rays.push({ field: fi, pts: r.pts, lost: r.lost });
  });
  // the ghost chosen in the Analyses, its rays from the field shown there
  const an = WS && WS.tab === 'analyses' && WS.ana;
  if (an && an.view === 'ghost' && an.ghost && ghostsTraceable(P)) {
    const f = c.fields[an.field >= 0 && an.field < c.fields.length ? an.field : 0], A = { Sp: S, P, c };
    out.ghost = [];
    for (const py of [-1, -0.5, 0, 0.5, 1]) { const r = ghostPath(A, an.ghost[0], an.ghost[1], f.deg, 0, py); if (r) out.ghost.push(r); }
  }
  return out;
}
// a surface's profile in the plane of the fields, as drawn (a cylinder curved out of it flat; a freeform's terms in it)
const wsSag = (s, y) => surfSag(s, y);
function drawLayout(cv, asm, P, F) {
  const L = layoutData(asm, P, F), dpr = window.devicePixelRatio || 1, W = cv.clientWidth || 800;
  // the rays from the plane a lead before the first surface
  const z0 = -L.lead, rays = L.rays.map(r => {
    const p = r.pts.slice(), [ya, za] = p[0], [yb, zb] = p[1], t = (z0 - za) / (zb - za);
    p[0] = [ya + t * (yb - ya), z0];
    return Object.assign({}, r, { pts: p });
  });
  // the image plane, as tall as the rays that land on it and a little more
  let hi = 1;
  for (const pr of L.lenses) for (const [y] of pr) hi = Math.max(hi, 0.5 * Math.abs(y));
  for (const r of rays) if (r.lost < 0) { const [y, z] = r.pts[r.pts.length - 1]; hi = Math.max(hi, 1.08 * Math.abs((y - L.image.p[0]) * L.image.e[0] + (z - L.image.p[1]) * L.image.e[1])); }
  const img = [[L.image.p[0] + L.image.e[0] * hi, L.image.p[1] + L.image.e[1] * hi], [L.image.p[0] - L.image.e[0] * hi, L.image.p[1] - L.image.e[1] * hi]];
  // the extent of it all
  let y0 = Infinity, y1 = -Infinity, za = Infinity, zb = -Infinity;
  const take = ([y, z]) => { if (!isFinite(y) || !isFinite(z)) return; y0 = Math.min(y0, y); y1 = Math.max(y1, y); za = Math.min(za, z); zb = Math.max(zb, z); };
  for (const pr of L.lenses) pr.forEach(take);
  for (const m of L.mirrors) { m.face.forEach(take); m.back.forEach(take); }
  for (const s of L.stops) for (const seg of s) seg.forEach(take);
  img.forEach(take); L.axis.forEach(take);
  if (L.object) L.object.forEach(take);
  if (!L.folded) { const m = Math.max(Math.abs(y0), Math.abs(y1)); y0 = -m; y1 = m; }
  const pad = Math.max(2, 0.03 * (zb - za));
  za -= pad * (L.folded ? 1 : 0); zb += pad; y0 -= pad * 0.3; y1 += pad * 0.3;
  const H = L.folded ? Math.max(200, Math.min(520, W * (y1 - y0) / (zb - za) + 24)) : Math.max(180, Math.min(320, W * 0.32));
  cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px';
  const g = cv.getContext('2d');
  g.scale(dpr, dpr);
  g.fillStyle = '#1e2227'; g.fillRect(0, 0, W, H);
  const k = Math.min((W - 24) / (zb - za), (H - 24) / ((y1 - y0) * 1.05));
  const X = z => 12 + (z - za) * k + ((W - 24) - (zb - za) * k) / 2, Y = y => H / 2 - (y - (y0 + y1) / 2) * k;
  const path = pts => { g.beginPath(); pts.forEach(([y, z], q) => q ? g.lineTo(X(z), Y(y)) : g.moveTo(X(z), Y(y))); };
  // the axis
  g.strokeStyle = 'rgba(255,255,255,0.15)'; g.lineWidth = 1; g.setLineDash([4, 4]); path(L.axis); g.stroke(); g.setLineDash([]);
  // the lenses
  for (const pr of L.lenses) { path(pr); g.closePath(); g.fillStyle = 'rgba(115,185,202,0.28)'; g.fill(); g.strokeStyle = '#9ccfdc'; g.lineWidth = 1.2; g.stroke(); }
  // a lens face's mirrored zones: silvered
  if (L.zones) { g.strokeStyle = '#e4ebf0'; g.lineWidth = 2.6; for (const z of L.zones) { path(z); g.stroke(); } }
  // the mirrors: the face bright, the back shaded
  for (const m of L.mirrors) {
    path(m.face.concat(m.back.slice().reverse())); g.closePath(); g.fillStyle = 'rgba(200,210,220,0.25)'; g.fill();
    path(m.face); g.strokeStyle = '#e4ebf0'; g.lineWidth = 2; g.stroke();
  }
  // the stops
  g.strokeStyle = '#d8dee3'; g.lineWidth = 3;
  for (const s of L.stops) for (const seg of s) { path(seg); g.stroke(); }
  // the rays
  g.lineWidth = 1; g.globalAlpha = 0.9;
  for (const r of rays) { g.strokeStyle = FIELD_COLOURS[r.field % FIELD_COLOURS.length]; path(r.pts); g.stroke(); }
  g.globalAlpha = 1;
  // a ghost's rays, over the rest
  if (L.ghost) { g.strokeStyle = '#ff5fd2'; g.lineWidth = 1.2; for (const r of L.ghost) { path(r.pts.slice(1)); g.stroke(); } }
  // the image plane
  g.strokeStyle = '#f2f2ec'; g.lineWidth = 2; path(img); g.stroke();
  // the object, from the axis to its highest field point
  if (L.object) { g.strokeStyle = '#f2c14e'; g.lineWidth = 2; path(L.object); g.stroke(); }
}

/* what is wrong or worth knowing with the light in this design, in words, under its figures: rays that do not get through, a
   mirror it would have to go through, a glass asked for its index outside what its maker measured */
function lightNotes(asm, P) {
  const out = [], c = asm.cond;
  let A; try { A = anaSystems(asm, P); } catch (e) { return out; }
  const cut = c.fields.map(f => spotDiagram(A, f.deg, 21)).filter(s => s.blocked >= 0.01 && s.blockedAt >= 0).sort((a, b) => (a.blockedHow === 'shade') - (b.blockedHow === 'shade') || b.blocked - a.blocked), worst = cut[0];
  const unit = A.finite ? ' mm' : '°', others = cut.slice(1).map(s => Math.max(1, Math.round(100 * s.blocked)) + '% at ' + wsFmt(s.deg, 4) + unit).join(', ');
  if (worst) out.push([worst.blockedHow !== 'shade', 'At ' + wsFmt(worst.deg, 4) + unit + ', ' + blockedSays(worst, P) + (others ? ' (and ' + others + ')' : '') + (worst.blockedHow === 'clip' ? '. The figures are for the light that gets through; a wider clear radius there lets the rest in.' : '.')]);
  for (const q of P.solid || []) if (q.to || q.at < P.image) { const m = getEl(q.id); if (m) out.push([true, 'The light goes back through ' + m.name + ', which has no hole: on the bench it stops there. Give it a hole in the element data.']); }
  // the paraxial figures know nothing of a tilt or a decentre: said where a part that focuses has one
  const off = [...new Set(P.surfaces.filter((s, i) => s.from && (Math.abs(getV(P, { q: 'T', i })) > 0.01 || Math.abs(getV(P, { q: 'D', i })) > 1e-3 || Math.abs(getV(P, { q: 'U', i })) > 0.01 || Math.abs(getV(P, { q: 'X', i })) > 1e-3)
    && P.surfaces.some(x => x.from && x.from.id === s.from.id && x.R)).map(s => s.from.id))].map(id => (getEl(id) || {}).name).filter(Boolean);
  if (off.length) out.push([false, off.join(', ') + (off.length === 1 ? ' is' : ' are') + ' tilted or decentred. The figures above, the paraxial focus and the Airy radius leave that out; the layout and the analyses trace it.']);
  const said = new Set();
  P.materials.forEach(m => c.waves.forEach(w => { const r = outOfRange(m, w.nm), k = matLabel(m); if (r && !said.has(k)) { said.add(k); out.push([true, k + ' is not measured at ' + wsFmt(w.nm, 5) + ' nm (its catalogue gives ' + wsFmt(r[0], 4) + ' to ' + wsFmt(r[1], 4) + ' nm): its index there is a guess, and it may not let the light through.']); } }));
  return out;
}
function figuresStrip(F, P) {
  const row = (a, b, t) => h('div', { title: t || '' }, h('span', null, a), h('b', { class: 'mono' }, b));
  // (a cylinder bends light one way only: these are for the plane drawn)
  const cy = P.surfaces.some(s => s.cyl);
  const notes = WS ? lightNotes(WS.asm, P) : [];
  return h('div', { class: 'rt-lfigs' }, h('div', { class: 'rt-lfig' },
    row(cy ? 'EFL, in the plane drawn' : 'EFL', isFinite(F.efl) ? wsFmt(F.efl, 6) + ' mm' : 'afocal', 'Effective focal length at the primary wavelength'),
    row(cy ? 'BFL, in the plane drawn' : 'BFL', isFinite(F.bfl) ? wsFmt(F.bfl, 6) + ' mm' : '—', 'From the last surface to the paraxial focus (of an object at infinity)'),
    ...(F.object ? [row('Image distance', isFinite(F.imgDist) ? wsFmt(F.imgDist, 6) + ' mm' : '—', 'From the last surface to the paraxial image of the object'),
      row('Magnification', wsFmt(F.mag, 5), 'Paraxial: the image\u2019s height over the object\u2019s')] : []),
    row('F-number', isFinite(F.fno) ? 'f/' + wsFmt(Math.abs(F.fno), 4) : '—', F.object ? 'Paraxial, at the image' : 'Paraxial: the focal length over the entrance pupil'),
    row('Working F-number', isFinite(F.wfno) ? 'f/' + wsFmt(F.wfno, 4) : '—', 'From the angle the real edge rays come in at: it sets the Airy disc, the PSF and the MTF'),
    ...(F.scope ? [row('Angular magnification', wsFmt(F.scope.mag, 4) + '×', 'The light leaves parallel, or nearly: the angle a field leaves at over the angle it came in at, paraxial' + (F.scope.mag < 0 ? '. Negative: the view is upside down' : '')),
      row('Exit pupil', isFinite(F.scope.xpz) ? wsFmt(F.scope.xpd, 4) + ' mm, ' + wsFmt(Math.abs(F.scope.xpz), 4) + ' mm ' + (F.scope.xpz < 0 ? 'inside the last surface' : 'after the last surface') : 'at infinity', 'Where the fields cross again after the last surface, the place for the eye: its width, and how far on it is')] : []),
    row('Entrance pupil', wsFmt(F.epd, 5) + ' mm, ' + (Math.abs(F.epz) < 5e-7 ? 'at the first surface' : wsFmt(Math.abs(F.epz), 5) + ' mm ' + (F.epz < 0 ? 'before' : 'after') + ' the first surface') + (P.surfaces[0].stop ? ', the stop' : '')),
    row('Image height', wsFmt(F.imgH, 5) + ' mm', 'Where the paraxial chief ray of the largest field meets the image plane'),
    row('Total track', wsFmt(F.track, 6) + ' mm', 'First surface to the image')),
    ...notes.map(([bad, text]) => h('div', { class: 'rt-lnote' + (bad ? ' bad' : ''), role: 'note' }, text)));
}
function tabsRow() {
  const tab = (id, label) => h('button', { type: 'button', role: 'tab', class: 'rt-ltab', 'aria-selected': String(WS.tab === id), tabindex: WS.tab === id ? '0' : '-1', onclick: () => { WS.tab = id; track('analysis', 'optical.' + id); renderWs(); } }, label);
  return h('div', { class: 'rt-ltabs', role: 'tablist', 'aria-label': 'Design' }, tab('data', 'Element data'), tab('cfg', 'Configurations'), tab('merit', 'Merit'), tab('opt', 'Optimise the design'), tab('analyses', 'Analyses'), tab('tol', 'Tolerance the design'), tab('stock', 'Stock lenses'), tab('draw', 'Drawings'));
}
/* the tabs, and while the optimiser works, from any other tab than its own, that it does and a Stop */
function tabsBar() {
  const on = OPT && OPT.running && WS.asm.id === OPT.id && WS.tab !== 'opt';
  return h('div', { class: 'rt-ltabbar' }, tabsRow(), on ? h('div', { class: 'rt-lrun', role: 'status' }, 'Optimising… ', stopButton('Stop', () => optStop('Stopped.'))) : '');
}

/* what Tab stops at in the workspace's lower part, in order, and the one it goes to from a box there: { label, tag, n }, the
   n-th of that name */
const tabStops = el => [...el.querySelectorAll('input, select, button, a[href]')].filter(e => !e.disabled && e.tabIndex >= 0 && e.offsetParent);
function tabGoal(from, back) {
  const sec = from && from.closest && from.closest('.rt-lbody'); if (!sec) return null;
  const all = tabStops(sec), to = all[all.indexOf(from) + (back ? -1 : 1)]; if (!to) return null;
  const label = to.getAttribute('aria-label');
  return { label, tag: to.tagName, n: all.filter(x => x.tagName === to.tagName && x.getAttribute('aria-label') === label).indexOf(to) };
}

/* where a part just put in has gone: what it stands after, and how far, to be typed over */
function saidPut(el) {
  if (!WS || !el || !el.id) return;
  const P = designPrescription(WS.asm), sps = surfaceParts(P), i = sps.findIndex(s => s.id === el.id);
  if (i < 0) return;
  toast(el.name + (i ? ' is ' + wsFmt(P.gaps[i - 1], 5) + ' mm after ' + surfaceName(P, sps, i - 1) : ' is in front, ' + wsFmt(P.gaps[sps[i].n - 1], 5) + ' mm before ' + surfaceName(P, sps, sps[i].n)) + '. Type over the thickness to move it.' + (el.type === 'lens' && el.surfaces.every(s => !s.R && !(s.A || []).some(v => v) && !s.ph) && !el.graded ? ' Its faces are flat until you type their radii.' : ''));
}

/* how far each surface is from the first, by the part and face it is */
const placesOf = P => { let z = 0; const m = new Map(); P.surfaces.forEach((s, j) => { if (s.from && !m.has(s.from.id + '#' + s.from.i)) m.set(s.from.id + '#' + s.from.i, z); z += P.gaps[j] || 0; }); return [...m.values()]; };
/* after a part is taken out: the others have not moved, so the thickness before it is now all the way to the next; or a
   solve on that thickness has moved them */
function saidGone(i, was) {
  const P = WS && designPrescription(WS.asm), n = P ? P.surfaces.length : 0; if (!n) return;
  // (the first or the last of them: which is now)
  if (i <= 0) { toast('Taken out. ' + surfaceName(P, surfaceParts(P), 0) + ' now comes first.'); return; }
  if (i >= n) { toast('Taken out. ' + surfaceName(P, surfaceParts(P), n - 1) + ' now comes last, ' + wsFmt(P.image, 5) + ' mm before the image.'); return; }
  const now = placesOf(P), stayed = !was || now.every(z => was.some(q => Math.abs(q - z) < 1e-6)), who = surfaceName(P, surfaceParts(P), i - 1) + '’s thickness is now ' + wsFmt(P.gaps[i - 1], 5) + ' mm';
  toast(stayed ? 'Taken out. The parts either side have not moved: ' + who + '.' : 'Taken out. ' + who + ', where its solve or pickup puts it: what is after it has moved.');
}

/* a button that opens a small menu above itself (a drop-up) of the kinds to choose from: [key, label, title] each */
function dropUp(label, title, kinds, pick) {
  const wrap = h('div', { class: 'rt-dropup' });
  const menu = h('div', { class: 'rt-menu rt-dropmenu', role: 'menu', hidden: '' });
  const btn = h('button', { class: 'rt-btn', type: 'button', title, 'aria-label': label, 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, label + ' \u25b4');
  let clicked = false;
  const close = () => { menu.hidden = true; clicked = false; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', away, true); };
  const open = () => { if (!menu.hidden) return; menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); setTimeout(() => document.addEventListener('click', away, true)); };
  const away = e => { if (!wrap.contains(e.target)) close(); };
  // the menu opens while the pointer is over its button or itself, and goes when it leaves (a moment's grace to cross the gap); a click or Enter opens it for keyboards and touch
  let leaving = 0;
  // (it opens once the pointer has rested on the button a moment, not as it passes over, or when a box above it closes: the menu
  // covers the table, and a click meant for the table would choose from it)
  let resting = 0;
  btn.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && menu.hidden && (e.movementX || e.movementY)) { clearTimeout(resting); resting = setTimeout(open, 250); } });
  btn.addEventListener('pointerleave', () => clearTimeout(resting));
  wrap.addEventListener('pointerenter', () => clearTimeout(leaving));
  wrap.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !clicked) leaving = setTimeout(close, 220); });
  for (const [key, text, why] of kinds) menu.append(h('button', { type: 'button', role: 'menuitem', title: why || null, onclick: () => { close(); pick(key); } }, text));
  // a click opens it and keeps it open (one the pointer has just opened stays: the click is no reason to shut it); a second click shuts it
  btn.addEventListener('click', e => {
    e.stopPropagation();
    if (!menu.hidden && clicked) { close(); return; }
    open(); clicked = true; clearTimeout(leaving);
    const f = menu.querySelector('button'); if (f) f.focus();
  });
  menu.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); btn.focus(); e.stopPropagation(); } });
  wrap.append(btn, menu);
  return wrap;
}
/* faces clear of each other out to their clear radii, and crossing before the glass's own rim, which its drawing, its CAD and the part made have; '' for none */
function rimSays(el) {
  const r = el.diameter / 2;
  for (let i = 0; i + 1 < el.surfaces.length; i++) {
    const a = el.surfaces[i], b = el.surfaces[i + 1], m = el.materials[Math.min(i, el.materials.length - 1)]; if (!m || m.glass === 'AIR' || !(el.gaps[i] > 0)) continue;
    const e = el.gaps[i] + surfSag(b, r) - surfSag(a, r);
    if (e < -1e-9) return 'Faces ' + (i + 1) + ' and ' + (i + 2) + ' cross before its rim: its diameter is ' + wsFmt(el.diameter, 5) + ' mm, wider than its clear radii, and there its edge would be ' + (+e.toPrecision(3)) + ' mm thick. Make it thicker, or its Diameter smaller, in its panel on the bench.';
  }
  return '';
}
/* ---------- Element data ---------- */
/* why the gap after surface i can't be negative */
const negGapWhy = (P, i) => P.surfaces[i] && P.surfaces[i].mirror ? 'After a mirror the light turns back: distances here run along the light, so this one is positive.' : 'A lens’s centre thickness can’t be negative. Between parts a thickness may be: the next part then sits behind this one.';
function surfaceName(P, sps, i) {
  const sp = sps[i], e = getEl(sp.id), nm = e ? e.name : '?', s = P.surfaces[i];
  if (sp.kind === 'stop') return /\bstop\b/i.test(nm) ? nm : nm + ' (stop)';
  if (sp.n === 1) return nm;
  if (sp.kind === 'lens' && s && s.from && e && e.surfaces) {
    const j = s.from.i, stacked = e.gaps && j > 0 && e.gaps[j - 1] === 0;
    let first = j; while (first > 0 && e.gaps[first - 1] === 0) first--;
    const plain = e.surfaces.length === 2 && !e.gaps.some(g => g === 0);
    return nm + (plain ? (j === 0 ? ', front' : ', back') : ', face ' + (j + 1) + (stacked ? ' (on ' + (first + 1) + ')' : ''));
  }
  if (sp.n === 2) return nm + (sp.j === 0 ? ', front' : ', back');
  return nm + ', ' + ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][sp.j] + (sp.j > 5 ? ' ' + (sp.j + 1) : '');
}
function dataCard(asm, P) {
  const D = designOf(asm), sps = surfaceParts(P), N = P.surfaces.length;
  const card = h('div', { class: 'rt-lcard rt-ldata', role: 'tabpanel' });
  // a new design, nothing in it changed yet: what it starts from
  const start = isRfAsm(asm) ? null : startOf(asm);
  // (once it has been changed the row stays, saying what it was, so that the table under it does not jump up as the first value goes in)
  if (start) WS.began = LENS_STARTS[start].label;
  else if (WS.began && !isRfAsm(asm)) card.append(h('div', { class: 'rt-lstart was' }, h('span', null, 'Started from: ' + WS.began.toLowerCase())));
  if (start) card.append(h('div', { class: 'rt-lstart', role: 'group', 'aria-label': 'Start from' }, h('span', null, 'Start from'),
    ...Object.entries(LENS_STARTS).map(([kind, q]) => h('button', { class: 'rt-btn', type: 'button', 'data-start': kind, 'aria-pressed': String(kind === start), title: q.what,
      onclick: () => { if (kind === start) return; checkpoint(); startAs(asm, kind); commitDesign(asm, designPrescription(asm)); changed(true); renderWs(); } }, q.label))));
  const tbl = h('table', { class: 'rt-ltable stick' });
  // tilts and decentres, where a part has them (a fold mirror always)
  const moved = P.surfaces.some(s => s.mirror || s.tilt || s.dec) || !!WS.poseOn;
  // the columns some part here can take (a mirror alone: its tilt)
  const PQ = moved ? POSE_QS.filter(q => P.surfaces.some((_, i) => editable(P, q, i))) : [];
  tbl.append(h('thead', null, h('tr', null, ...['', 'Surface', 'Radius (mm)', 'Thickness (mm)', 'Glass', 'Coating', 'Clear radius (mm)', 'Hole (mm)', 'Conic'].map(t => h('th', { scope: 'col', title: COL_TIPS[t] || null }, t)), ...PQ.map(q => { const [t, tip] = POSE_HEADS[POSE_QS.indexOf(q)]; return h('th', { scope: 'col', class: 'pose', title: tip }, t); }))));
  const tb = h('tbody');
  const obj = h('tr', { class: 'obj' + (WS.sel === -2 ? ' sel' : ''), 'aria-selected': String(WS.sel === -2), title: 'Select it to insert a singlet in front of the first surface' },
    h('td', { class: 'n' }, 'OBJ'), h('td', { class: 'nm' }, 'Object'), h('td', { class: 'mono' }, 'Flat'), h('td', { class: 'mono', title: asm.cond.object ? 'The object’s distance, set in the design conditions' : 'At infinity' }, asm.cond.object ? wsFmt(asm.cond.object.d, 7) : '∞'), h('td'), h('td'), h('td'), h('td'), h('td'), ...PQ.map(() => h('td')));
  obj.addEventListener('click', () => { WS.sel = WS.sel === -2 ? -1 : -2; renderWs(); });
  tb.append(obj);
  // the Surfaces table: each surface once, at the row first meeting it, in its part's own order. A lens the light is
  // followed through (a mirror coating, stacked surfaces) meets some surfaces again: those rows are the Path table's
  const elIdx = i => { const s = P.surfaces[i], p = P.parts[sps[i].pi], el = getEl(sps[i].id); return s.from && s.from.i !== undefined && el ? (p.flip ? el.surfaces.length - 1 - s.from.i : s.from.i) : sps[i].j; };
  const owners = []; for (let i = 0; i < N; i++) if (sps[i].kind !== 'lens' || !P.surfaces[i].link) owners.push(i);
  owners.sort((p, q) => sps[p].pi - sps[q].pi || elIdx(p) - elIdx(q));
  const pathed = owners.length < N || P.surfaces.some(s => s.mirror) || P.parts.some(p => { const el = p.kind === 'lens' ? getEl(p.id) : null; return el && lensPathed(el); });
  const partRows = pi => { const f = sps.findIndex(x => x.pi === pi); return [f, f + P.parts[pi].n - 1]; };
  // the row whose gap is the part's gap after this surface along the light (the thickness and glass cells): the row itself
  // for a part met once; else the row first crossing that gap; -1 where the next surface is stacked on this one (a gap of 0)
  const gapRow = i => {
    const sp = sps[i]; if (sp.kind !== 'lens') return i;
    const el = getEl(sp.id), p = P.parts[sp.pi], [f, l] = partRows(sp.pi);
    if (!el || !lensPathed(el)) return i;                                        // a plain lens: each row's own gap
    const s = P.surfaces[i], j = s.from && s.from.i !== undefined ? s.from.i : sps[i].j, gi = p.flip ? j - 1 : j;
    if (gi < 0 || gi >= el.gaps.length) return l;                               // the part's last surface along the light: the air after it
    if (el.gaps[gi] === 0) return -1;
    for (let q = f; q <= l; q++) if (P.surfaces[q].gidx === gi) return q;
    return -1;
  };
  const sameSurf = (s, q) => q.from && s.from && q.from.id === s.from.id && q.from.i === s.from.i;
  // a surface of a lens the light is followed through that the light never meets (a spot the design's rays go round): listed
  // for what it is, read only, edited on the bench
  const unmetRow = (pi, j, num) => {
    const p = P.parts[pi], el = p.kind === 'lens' ? getEl(p.id) : null; if (!el || !el.surfaces || !el.surfaces[j]) return;
    const t = el.surfaces[j]; let first = j; while (first > 0 && el.gaps[first - 1] === 0) first--;
    const c = t.coat || { mode: 'bare' }, cname = c.mode === 'mirror' ? (c.metal && c.metal !== 'ideal' ? ({ Al: 'Aluminium', Ag: 'Silver', Au: 'Gold' }[c.metal] || c.metal) + ' mirror' : 'Mirror') : c.mode === 'bare' ? 'Bare glass' : c.mode === 'ar' ? 'AR coated' : 'Coated';
    tb.append(h('tr', { class: 'unmet', title: 'The light the design follows never meets this surface: it is edited on the bench' },
      h('td', { class: 'n' }, String(num)), h('td', { class: 'nm' }, el.name + ', face ' + (j + 1) + (first !== j ? ' (on ' + (first + 1) + ')' : ''), h('span', { class: 'rt-lsub' }, ' not on the light\u2019s path')),
      h('td', { class: 'mono ro' }, fmtR(t.R)), h('td', { class: 'mono ro' }, j < el.gaps.length ? (el.gaps[j] === 0 ? 'stacked' : wsFmt(el.gaps[j], 6)) : ''), h('td', { class: 'mono ro' }, j < el.materials.length && el.gaps[j] !== 0 ? matLabel(el.materials[j]) : ''),
      h('td', { class: 'ro' }, cname), h('td', { class: 'mono ro' }, wsFmt(t.semi || el.diameter / 2, 5)), h('td', { class: 'mono ro' }, t.hole ? wsFmt(t.hole, 4) : '0'), h('td', { class: 'mono ro' }, t.k ? wsFmt(t.k, 5) : ''), ...PQ.map(() => h('td'))));
  };
  // each part's surfaces in the part's own order, numbered so (a surface the light never meets listed in its place, read only)
  let ordinal = 0;
  P.parts.forEach((part, pi) => {
    const mine = owners.filter(k => sps[k].pi === pi), byIdx = new Map(mine.map(k => [elIdx(k), k]));
    const el = part.kind === 'lens' ? getEl(part.id) : null, nEl = el && el.surfaces && lensPathed(el) ? el.surfaces.length : 0;
    const seq = nEl ? Array.from({ length: nEl }, (_, j) => (byIdx.has(j) ? byIdx.get(j) : -1 - j)) : mine;
    const base = ordinal;
    for (const i of seq) { if (i < 0) { unmetRow(pi, -1 - i, base - i); continue; } ordinal = nEl ? base + elIdx(i) + 1 : ordinal + 1;
    const sp = sps[i], s = P.surfaces[i], gi = gapRow(i);
    const tr = h('tr', { class: i === WS.sel ? 'sel' : '', 'aria-selected': String(i === WS.sel) });
    tr.addEventListener('click', e => { if (e.target.closest('input,button,select')) return; WS.sel = WS.sel === i ? -1 : i; renderWs(); });
    // (a box keeps the browser's own menu, for its text)
    tr.addEventListener('contextmenu', e => { if (e.target.closest('input,select')) return; e.preventDefault(); const at = [e.clientX, e.clientY]; if (WS.sel !== i) { WS.sel = i; renderWs(); } rowMenu(at[0], at[1], i); });
    // a lens surface's aspheric terms: shown under it once it has any, or once asked for
    const sid = s.from ? s.from.id + '.' + s.from.i : '', asph = sp.kind === 'mirror' || sp.kind === 'lens' && !!P.parts[sp.pi].asph, nA = asph ? Math.max((s.A || []).length, (WS.asp && WS.asp[sid]) || 0) : 0;
    const nmTd = h('td', { class: 'nm' }, surfaceName(P, sps, i));
    if (s.cyl) nmTd.append(h('span', { class: 'rt-lcyl', title: s.cyl === 'y' ? 'Cylindrical: curved in the plane of the fields only (its radius there), flat out of it' : 'Cylindrical: curved out of the plane of the fields only (its radius there), flat in it, so its power is out of the plane' }, s.cyl === 'y' ? 'cyl ∥' : 'cyl ⊥'));
    if (asph && !nA) nmTd.append(h('button', { type: 'button', class: 'rt-lasp', title: 'Give this surface aspheric terms (A4 r⁴, A6 r⁶ …), to type or to vary', 'aria-label': 'Aspheric terms for surface ' + (i + 1),
      onclick: () => { (WS.asp || (WS.asp = {}))[sid] = 1; renderWs(); } }, '+ A'));
    // a freeform's XY terms: those it has, and those asked for
    const ffKs = asph ? FF_KEYS.filter(k => (s.F && k in s.F) || (WS.ff && WS.ff[sid] && WS.ff[sid].includes(k))) : [];
    if (asph && !ffKs.length) nmTd.append(h('button', { type: 'button', class: 'rt-lasp', title: 'Make this surface a freeform: XY terms c x^m y^n on its sag (x up out of the plane of the fields, y across), to type or to vary', 'aria-label': 'Freeform terms for surface ' + (i + 1),
      onclick: () => { (WS.ff || (WS.ff = {}))[sid] = ['02']; renderWs(); } }, '+ XY'));
    // a diffractive lens's phase on this face: shown under it once it has any, or once asked for
    const dif = sp.kind === 'lens' && !!P.parts[sp.pi].diff, nPh = dif ? Math.max(s.ph ? s.ph.reduce((n, v, j) => (v ? j + 1 : n), 0) : 0, (WS.ph && WS.ph[sid]) || 0) : 0;
    if (dif && !nPh) nmTd.append(h('button', { type: 'button', class: 'rt-lasp', title: 'Write a diffractive phase on this surface (c₁ρ² + c₂ρ⁴ …, radians), to type or to vary', 'aria-label': 'Phase terms for surface ' + (i + 1),
      onclick: () => { (WS.ph || (WS.ph = {}))[sid] = 1; renderWs(); } }, '+ φ'));
    // a graded lens's glass after this surface: its terms shown under it once it has any, or once asked for
    const gra = gi >= 0 && editable(P, 'n2', gi), nGr = gra ? Math.max(P.materials[gi].grad ? P.materials[gi].grad.length : 0, (WS.gr && WS.gr[sid]) || 0) : 0;
    if (gra && !nGr) nmTd.append(h('button', { type: 'button', class: 'rt-lasp', title: 'Grade the glass after this surface: its index n + g₂r² + g₄r⁴ + g₆r⁶ from the lens’s axis, to type or to vary', 'aria-label': 'Gradient terms for the glass after surface ' + (i + 1),
      onclick: () => { (WS.gr || (WS.gr = {}))[sid] = 1; renderWs(); } }, '+ n(r)'));
    tr.append(h('td', { class: 'n', title: pathed ? 'Row ' + (i + 1) + ' of the light\u2019s path' : null }, sp.kind === 'stop' ? 'STO' : String(ordinal)), nmTd);
    tr.append(valueCell(P, D, 'R', i));
    // the thickness: the gap after this surface along the light; 0 where the next surface shares this vertex (a stack)
    tr.append(gi >= 0 ? valueCell(P, D, 't', gi) : h('td', { class: 'rt-lval' }, h('span', { class: 'mono ro', title: 'The next surface is stacked on this one, at the same vertex: the two make one face, each where it reaches (its hole to its clear radius). Give it a thickness on the bench to part them.' }, 'stacked')));
    // glass: inside a lens; air between the parts
    const gtd = h('td');
    if (gi >= 0 && editable(P, 'g', gi)) {
      const gk = keyAt(P, 'g', gi), gv = D.vars.includes(gk), lab = 'glass after surface ' + (i + 1);
      gtd.append(h('div', { class: 'rt-lcell' }, glassInput(P.materials[gi], 'Glass after surface ' + (i + 1), name => edit(PP => { const m = parseGlass(name); if (!m) return 'No glass called ' + name + '. Type a catalogue name, a model glass as nd/Vd (1.62/60), or an index alone (1.608). To take the glass out, select its row and press Remove.'; if (PP.materials[gi].grad) m.grad = PP.materials[gi].grad.slice(); PP.materials[gi] = m; })),
        h('button', { type: 'button', class: 'rt-lv', 'aria-pressed': String(gv), 'aria-label': (gv ? 'Fix ' : 'Vary ') + lab, title: gv ? 'A variable: the optimiser may change this model glass’s nd and Vd. Click to fix it.' : 'Click to let the optimiser change it: it becomes a model glass (its nd and Vd), to be replaced by the nearest real glass afterwards',
          onclick: () => { const was = P.materials[gi], real = !gv && !isModel(was); edit((PP, a) => { const dd = designOf(a); if (gv) dd.vars = dd.vars.filter(k => k !== gk); else { PP.materials[gi] = modelOf(PP.materials[gi]); dd.vars = dd.vars.concat([gk]); } }); if (real) toast(matLabel(was) + ' is now a model glass of its nd and Vd, so the optimiser can change it, and the figures move a little. Substitute glasses, or Replace model glasses, puts real ones back; Undo brings ' + matLabel(was) + ' back.'); } }, 'V')));
    }
    else if (sp.kind === 'window' && sp.j === 0) gtd.append(h('span', { class: 'mono' }, matLabel(P.materials[i])));
    else if (sp.kind === 'mirror') gtd.append(h('span', { class: 'mono ro', title: 'A reflecting surface: the light turns back along the axis it folds' }, 'Mirror'));
    else if (gi < 0) gtd.append(h('span', { class: 'mono ro' }, '—'));
    tr.append(gtd);
    // the coating: a lens surface's, chosen here (a mirror coating makes the surface reflect, and the rows follow the light)
    const ctd0 = h('td');
    if (sp.kind === 'lens' && s.from) {
      const c = s.coat || { mode: 'bare' }, film = c.mode === 'stack' && c.src ? 'film:' + c.src.id : '';
      const cur = c.mode === 'mirror' ? 'mirror:' + (c.metal || 'ideal') : c.mode === 'band' && c.label === 'Dielectric HR' ? 'hr' : c.mode === 'ar' ? 'ar' : c.mode === 'bare' ? 'bare' : film || 'other';
      // the JEKfilm coatings kept in the bench's cloud folder (◆), as a face's Coating list on the bench offers them, and one from a file
      const folder = hooks.filmFolder ? hooks.filmFolder() : [];
      const opts = [['bare', 'Bare glass'], ['ar', 'AR coated'], ['mirror:ideal', 'Mirror'], ['mirror:Al', 'Aluminium mirror'], ['mirror:Ag', 'Silver mirror'], ['mirror:Au', 'Gold mirror'], ['hr', 'Dielectric HR'],
        ...folder.map(f => ['film:' + f.id, '◆ ' + f.name + ' (Coating designer)']), ...(film && !folder.some(f => 'film:' + f.id === film) ? [[film, '◆ ' + (c.label || 'Coating') + ' (Coating designer)']] : []),
        ...(cur === 'other' ? [['other', c.mode === 'stack' ? (c.label ? '◆ ' + c.label : 'Thin-film stack') : c.mode === 'band' ? 'Coated ' + c.lo + '\u2013' + c.hi + ' nm' : 'Reflects ' + (c.R || 0) + '%']] : []),
        ...(hooks.filmFileOn ? [['filmfile', 'A coating from a file (.coat)…']] : [])];
      const sel = h('select', { class: 'rt-lmir', 'aria-label': 'Coating of surface ' + (i + 1), title: 'The coating on this surface: a mirror coating reflects all it can and passes nothing; a designed coating (◆, from the Coating designer) is its stack, kept on the face with its specification' }, ...opts.map(([v, t]) => h('option', { value: v, selected: v === cur ? '' : null, disabled: v === 'other' && c.mode !== 'stack' ? '' : null }, t)));
      sel.addEventListener('change', () => {
        const v = sel.value, el = getEl(s.from.id), holder = el && el.surfaces && el.surfaces[s.from.i];
        // a JEKfilm coating: put on the part's face itself (fetched, or read from the file), then the workspace drawn again
        if (v.startsWith('film:') && holder) { if (v !== film) Promise.resolve(hooks.useFilmOn(holder, v.slice(5))).then(() => renderWs()); return; }
        if (v === 'filmfile' && holder) { hooks.filmFileOn(holder, () => renderWs()); return; }
        if (v === 'other') return;
        edit(PP => { for (const q of PP.surfaces) if (sameSurf(s, q)) q.coat = v === 'bare' ? { mode: 'bare' } : v === 'ar' ? { mode: 'ar', R: 0.5 } : v === 'hr' ? { mode: 'band', R: 99.9, lo: 400, hi: 700, label: 'Dielectric HR' } : { mode: 'mirror', metal: v.split(':')[1] }; });
      });
      ctd0.append(sel);
    } else if (sp.kind === 'mirror') ctd0.append(h('span', { class: 'mono ro' }, 'Mirror'));
    tr.append(ctd0);
    // clear radius and hole: a lens surface's own (where it applies); the stop's is set by the aperture
    const ctd = h('td'), htd = h('td');
    if (sp.kind === 'lens' && s.from) {
      // the part's own clear radius and hole (a stacked surface's: before its stack cuts it to its ring), typed or varied
      const ownC = getV(P, { q: 'c', i }), ownH = getV(P, { q: 'h', i });
      ctd.append(ownCell('c', i, ownC, v => edit((PP, A) => { if (!(v > 0)) return 'A clear radius is more than 0.'; if (v <= ownH) return 'The clear radius reaches past the hole: more than ' + wsFmt(ownH, 4) + ' mm.'; typedClear(A, PP, i); const e = getEl(sp.id); if (e && 2 * v > e.diameter) e.diameter = 2 * v; const own = PP.surfaces[i].own; if (own) own.max = Math.max(own.max || 0, v); setV(PP, { q: 'c', i }, v); }), 'Clear radius of surface ' + (i + 1), '4.2rem', P, D));
      htd.append(ownCell('h', i, ownH, v => edit(PP => { if (!(v >= 0)) return 'A hole radius is 0 or more.'; if (v > 0 && sp.kind === 'lens' && !lensPathed(getEl(sp.id))) return 'A hole in one face of a solid lens changes nothing: it is for a mirror, a mirror-coated face, or a face with another stacked on it.'; if (v >= ownC) return 'The hole reaches the edge: less than ' + wsFmt(ownC, 4) + ' mm.'; setV(PP, { q: 'h', i }, v); }), 'Hole radius of surface ' + (i + 1), '3.6rem', P, D));
      // where the stack cuts it to less than its own, the ring it is met over
      if (s.own && (Math.abs(s.semi - ownC) > 1e-9 || Math.abs((s.obs || 0) - ownH) > 1e-9)) ctd.title = 'Met from ' + wsFmt(s.obs || 0, 4) + ' to ' + wsFmt(s.semi, 4) + ' mm: the rest of it is under another surface stacked on the face';
    } else if (sp.kind === 'lens') ctd.append(wsNumInput(s.semi, v => edit(PP => { if (!(v > 0)) return 'A clear radius is more than 0.'; const e = getEl(sp.id); if (e && 2 * v > e.diameter) e.diameter = 2 * v; PP.surfaces[i].semi = v; }), { label: 'Clear radius of surface ' + (i + 1) }));
    else if (sp.kind === 'mirror' && s.from && !s.sec) {
      // a mirror: half its width, and a hole through it (a Cassegrain's primary); a secondary's width is its shadow's too
      const cb = wsNumInput(s.semi, v => edit((PP, A) => { if (!(v > 0)) return 'A clear radius is more than 0.'; if (v <= (PP.surfaces[i].hole || 0)) return 'The clear radius reaches past the hole: more than ' + wsFmt(PP.surfaces[i].hole, 4) + ' mm.'; typedClear(A, PP, i); PP.surfaces[i].semi = v; }), { label: 'Clear radius of surface ' + (i + 1) });
      if (followsBeam(D, P, i)) cb.classList.add('auto');
      ctd.append(cb, ...(mayFollow(P, i) ? [followBtn(P, D, i)] : []));
      // its half-height out of the plane of the fields, where it is elliptical (the same as its clear radius: round)
      { const hi = wsNumInput(s.semiX > 0 ? s.semiX : s.semi, v => edit((PP, A) => { if (!(v > 0)) return 'A half-height is more than 0.'; typedClear(A, PP, i); if (Math.abs(v - PP.surfaces[i].semi) < 1e-9) delete PP.surfaces[i].semiX; else PP.surfaces[i].semiX = v; }), { label: 'Half-height of surface ' + (i + 1) });
        hi.title = 'Its half-height out of the plane of the fields. The same as the clear radius: a round mirror; another: an ellipse (a Newtonian\u2019s diagonal is \u221a2 times as wide as it is high)';
        ctd.append(h('span', { class: 'rt-lsub', style: 'margin:0 0.2rem' }, '\u00d7'), hi); ctd.style.whiteSpace = 'nowrap'; }
      htd.title = COL_TIPS['Hole (mm)'];
      htd.append(wsNumInput(s.hole || 0, v => edit(PP => { if (!(v >= 0)) return 'A hole radius is 0 or more.'; if (v >= PP.surfaces[i].semi) return 'The hole reaches the edge: less than ' + wsFmt(PP.surfaces[i].semi, 4) + ' mm.'; setV(PP, { q: 'h', i }, v); }), { label: 'Hole radius of surface ' + (i + 1) }));
    }
    else ctd.append(h('span', { class: 'mono ro', title: sp.kind === 'stop' ? 'Set by the aperture in the design conditions' : sp.kind === 'mirror' ? 'Half the mirror’s length' : 'The window’s own size' }, wsFmt(s.semi, 5)));
    tr.append(ctd, htd);
    tr.append(valueCell(P, D, 'k', i));
    // a part's tilt (°) and decentre (mm), about its first vertex: typed, varied, solved or picked up here, or set by turning it on the bench
    // in the plane of the fields (across the bench) and out of it (up and down), a column each, on the part's first surface
    for (const q of PQ) { const c = editable(P, q, i) ? valueCell(P, D, q, i) : h('td'); c.classList.add('pose'); tr.append(c); }
    tb.append(tr);
    if (nA) tb.append(asphRow(P, D, i, sid, nA, PQ.length + 2));
    if (ffKs.length) tb.append(ffRow(P, D, i, sid, ffKs, PQ.length + 2));
    if (nPh) tb.append(phRow(P, D, i, sid, nPh, PQ.length + 2));
    if (nGr) tb.append(grRow(P, D, gi, sid, nGr, PQ.length + 2));
  } });
  const F = designFigures(asm, P);
  tb.append(h('tr', { class: 'obj' }, h('td', { class: 'n' }, 'IMA'), h('td', null, 'Image'), h('td', { class: 'mono' }, 'Flat'), h('td'), h('td'), h('td'), h('td', { class: 'mono ro', title: 'Paraxial image height at the largest field' }, wsFmt(Math.abs(F.imgH), 5)), h('td'), h('td'), ...PQ.map(() => h('td'))));
  tbl.append(tb);
  card.append(h('div', { class: 'rt-ltwrap' }, tbl));
  // a glass too thin for its edge, in the words of the lens's own panel (its faces numbered as the Surface column names them)
  for (const part of P.parts) { const el = part.kind === 'lens' ? getEl(part.id) : null, n0 = P.surfaces.findIndex(s => s.from && s.from.id === part.id) + 1, no = el && (crossSays(el) || rimSays(el)).replace(/^Faces (\d+) and (\d+)/, part.n === el.surfaces.length && !part.flip ? (_, a, b) => 'surfaces ' + (n0 + +a - 1) + ' and ' + (n0 + +b - 1) : '$&'); if (no) card.append(h('div', { class: 'rt-lnote bad', role: 'status' }, el.name + ': ' + no[0].toLowerCase() + no.slice(1))); }
  // two lenses in the same place: the figures go on as if each were met alone
  let q0 = 0;
  P.parts.forEach((part, j) => {
    const next = P.parts[j + 1], last = q0 + part.n - 1; q0 += part.n;
    if (!next || pathed || part.kind !== 'lens' || next.kind !== 'lens' || !(P.gaps[last] < -1e-9)) return;
    card.append(h('div', { class: 'rt-lnote bad', role: 'status' }, (getEl(part.id) || {}).name + ' and ' + (getEl(next.id) || {}).name + ' overlap: the distance between them is ' + wsFmt(P.gaps[last], 4) + ' mm, so they cannot both be made.'));
  });
  if (pathed) {
    // the light's path: each meeting of a surface in the order the light makes them, read only (the surfaces are edited above)
    const pt = h('table', { class: 'rt-ltable rt-lpath' });
    pt.append(h('thead', null, h('tr', null, ...['', 'The light meets', 'And', 'Then goes (mm)', 'Clear to (mm)', 'Blocked inside (mm)'].map(t => h('th', { scope: 'col' }, t)))));
    const pb = h('tbody');
    for (let i = 0; i < N; i++) {
      const s = P.surfaces[i], last = i === N - 1;
      // a part the light passes from behind on its way here (a secondary, in the beam before the primary): where, and how much it shades
      for (const q of s.shade || []) {
        const el = getEl(q.id), k = P.surfaces.findIndex(u => u.from && u.from.id === q.id), rIn = k >= 0 ? P.surfaces[k].semi : q.r, r = k >= 0 && P.surfaces[k].semiX > 0 ? P.surfaces[k].semiX : rIn, across = rIn * Math.abs(Math.cos(q.phi || 0));
        pb.append(h('tr', { class: 'shade' }, h('td', { class: 'n' }, ''), h('td', { class: 'nm' }, (el && el.type === 'lens' ? '' : 'the back of ') + (el ? el.name : 'a mirror')), h('td', null, 'is passed'),
          h('td', { class: 'mono ro' }, wsFmt(q.back, 6) + ' before ' + surfaceName(P, sps, i)), h('td', { class: 'mono ro' }, '—'),
          h('td', { class: 'mono ro', title: 'The part stands in the light as the disc it is: ' + wsFmt(r, 4) + ' mm out of the plane of the fields, ' + wsFmt(across, 4) + ' mm in it, as seen along the axis. It follows the part’s clear radius.' }, Math.abs(across - r) < 1e-6 ? wsFmt(r, 4) : wsFmt(across, 4) + ' × ' + wsFmt(r, 4))));
      }
      const tr = h('tr', { class: i === WS.sel ? 'sel' : '' });
      tr.addEventListener('click', () => { WS.sel = WS.sel === i ? -1 : i; renderWs(); });
      tr.append(h('td', { class: 'n' }, String(i + 1)), h('td', { class: 'nm' }, surfaceName(P, sps, i) + (s.link ? ' again' : '')),
        h('td', null, s.mirror ? 'reflects' : sps[i].kind === 'stop' ? 'passes the stop' : 'refracts'),
        h('td', { class: 'mono ro' }, wsFmt(P.gaps[i] !== undefined && !last ? P.gaps[i] : P.image, 6) + (last ? ' to the image' : P.materials[i] && P.materials[i].glass !== 'AIR' ? ' in ' + matLabel(P.materials[i]) : '')),
        h('td', { class: 'mono ro' }, wsFmt(s.semi, 5)), h('td', { class: 'mono ro' }, s.obs ? wsFmt(s.obs, 4) : '—'));
      pb.append(tr);
    }
    pt.append(pb);
    card.append(h('h3', { class: 'rt-lsub rt-lpathhead' }, 'The light’s path'), h('div', { class: 'rt-ltwrap' }, pt));
  }
  const sel = WS.sel >= 0 && WS.sel < N ? WS.sel : -1;
  const bar = h('div', { class: 'rt-lbar' },
    // a surface of a chosen kind after the one selected (inside a lens it splits the glass, as a cemented doublet;
    // after its back it adds glass behind), the same kind as the one selected, or a whole element of a chosen kind
    dropUp('Insert a surface', 'A surface of the kind chosen, after the one selected: inside a lens it splits the glass (a cemented doublet); after its back, it adds glass behind',
      SURFACE_KINDS.filter(k => k[0] !== 'same'), kind => putSurface(asm, sel, kind)),
    h('button', { class: 'rt-btn', type: 'button', title: SURFACE_KINDS.find(k => k[0] === 'same')[2] + ', after it', onclick: () => putSurface(asm, sel, 'same') }, 'Duplicate surface type'),
    h('button', { class: 'rt-btn', type: 'button', title: 'A flat, bare surface stacked on the one selected, at the same vertex: it takes the centre of the face, the one selected holed to where it reaches. Each applies between its hole and its clear radius', onclick: () => putStacked(asm, sel) }, 'Stack a surface'),
    dropUp('Insert an element', 'An element of the kind chosen, after the part selected (in front of the first surface with the object selected; at the end with nothing selected)',
      ELEMENT_KINDS, kind => putElement(asm, WS.sel === -2 ? 'front' : sel, kind)),
    dropUp('Insert a mirror', 'A mirror after the part selected (at the end with nothing selected): the axis folds at it',
      MIRROR_KINDS_NEW, kind => putMirror(asm, sel, kind)),
    h('button', { class: 'rt-btn', type: 'button', disabled: sel < 0 ? '' : null, title: 'Take out the surface selected; a lens of two surfaces goes whole', onclick: () => takeOut(asm, sel) }, 'Remove'),
    h('button', { class: 'rt-btn', type: 'button', 'aria-pressed': String(moved), disabled: P.surfaces.some(x => x.mirror || x.tilt || x.dec) ? '' : null,
      title: P.surfaces.some(x => x.mirror) ? 'A design with a mirror shows each part’s tilt already. A mirror is turned, not decentred: the axis is taken through its middle' : 'Each part’s tilt (degrees) and decentre (mm) about its first vertex: in the plane of the fields (across the bench) and out of it (up and down): to type, or to vary', onclick: () => { WS.poseOn = !WS.poseOn; renderWs(); } }, 'Tilts and decentres'),
    h('span', { class: 'rt-lkey' }, h('b', null, 'V'), ' a variable for the optimiser (' + D.vars.length + ' now)', proMark(h('span', { class: 'rt-lneed' }, ', which needs '), 'optimise a design'), ' · ', h('b', null, 'S'), ' a solve · ', h('b', null, 'P'), ' a pickup · ', h('b', null, 'A'), ' a clear radius that follows the beam'));
  card.append(bar);
  return card;
}
/* what the buttons under the table, and a row's right-click menu, do to the row given (sel, or -1 for none) */
function putSurface(asm, sel, kind) {
  if (sel < 0) { toast('Select a surface of a lens first: the new one goes after it.', true); return; }
  checkpoint(); const n0 = designPrescription(asm), last = (sp => sp && sp.kind === 'lens' && sp.j === sp.n - 1)(surfaceParts(n0)[sel]), r = insertSurface(asm, n0, sel, kind); if (r !== true) { toast(r, true); return; }
  newFollows(asm, sel); WS.sel = sel + 1; changed(true); renderWs();
  if (kind === 'same') return;
  const P1 = designPrescription(asm), g = P1.materials[sel], t1 = P1.gaps[sel];
  if (g) toast(last ? 'The new surface is a further face of the lens: ' + wsFmt(t1, 4) + ' mm of ' + (g.glass || 'glass') + ' added behind it.' : 'The new surface splits the glass, ' + wsFmt(t1, 4) + ' mm in.');
}
function putStacked(asm, sel) {
  if (sel < 0) { toast('Select a surface of a lens first: the new one shares its vertex.', true); return; }
  checkpoint(); const r = stackSurface(asm, designPrescription(asm), sel); if (r !== true) { toast(r, true); return; } WS.sel = -1; changed(true); renderWs();
  toast('A flat surface now stands in the middle of the face selected, which is holed to where it reaches.');
}
function putElement(asm, at, kind) {
  checkpoint(); const r = insertSinglet(asm, designPrescription(asm), at, kind); if (typeof r === 'string') { toast(r, true); return; } followNew(asm, r.id); WS.sel = -1; changed(true); renderWs(); saidPut(r);
}
function putMirror(asm, at, kind) {
  checkpoint(); const r = insertMirror(asm, designPrescription(asm), at, kind); if (typeof r === 'string') { toast(r, true); return; } followNew(asm, r.id); WS.sel = -1; changed(true); renderWs(); saidPut(r);
}
function takeOut(asm, sel) {
  // (at: where what goes began, a part's first surface where the whole of it goes)
  checkpoint(); const P0 = designPrescription(asm), sp = surfaceParts(P0)[sel], n0 = P0.surfaces.length, was = placesOf(P0), r = removeSurface(asm, designPrescription(asm), sel); if (r !== true) { toast(r, true); return; } WS.sel = -1; changed(true); renderWs(); saidGone(sp && n0 - designPrescription(asm).surfaces.length === sp.n ? sel - sp.j : sel, was);
}
/* a row's right-click menu: only what that row can take */
function rowMenu(x, y, i) {
  const asm = WS.asm, P = designPrescription(asm), D = designOf(asm), sp = surfaceParts(P)[i], lens = sp.kind === 'lens', name = surfaceName(P, surfaceParts(P), i);
  const vary = (q, k, what) => { if (k < 0 || !editable(P, q, k)) return []; const key = keyAt(P, q, k); if (D.solves[key] || D.pickups[key]) return []; const on = D.vars.includes(key);
    return [{ label: (on ? 'Fix its ' : 'Vary its ') + what, fn: () => { checkpoint(); D.vars = on ? D.vars.filter(v => v !== key) : D.vars.concat([key]); changed(false); renderWs(); } }]; };
  const plain = !P.surfaces[i].faceOwn, vs = [...vary('R', i, 'radius'), ...(plain ? vary('t', i, 'thickness') : [])];
  const fol = mayFollow(P, i) ? [{ label: followsBeam(D, P, i) ? 'Hold its clear radius' : 'Clear radius follows the beam', fn: () => edit((PP, A) => { setFollow(designOf(A), [keyAt(PP, 'c', i)], !followsBeam(designOf(A), PP, i)); }) }] : [];
  showCtxMenu(x, y, [
    ...(lens ? [{ label: 'Insert a flat surface after it', fn: () => putSurface(asm, i, 'flat') }, { label: 'Duplicate surface type', fn: () => putSurface(asm, i, 'same') }] : []),
    { label: 'Insert a singlet after ' + (getEl(sp.id) || { name: 'it' }).name, fn: () => putElement(asm, i, 'singlet') },
    { label: 'Insert a fold mirror after it', fn: () => putMirror(asm, i, 'fold') },
    ...(vs.length || fol.length ? ['-', ...vs, ...fol] : []),
    ...(lens || sp.kind === 'window' ? ['-', { label: 'Remove ' + name, fn: () => takeOut(asm, i) }] : []),
  ]);
}
const POSE_QS = ['T', 'D', 'U', 'X'];
const COL_TIPS = {
  'Radius (mm)': 'A lens face: positive when its centre of curvature is further on along the light. A mirror: negative is concave, positive convex, whichever way the light runs',
  'Thickness (mm)': 'Along the light to the next surface, positive after a mirror too', 'Clear radius (mm)': 'Half the width light gets through, or a mirror reflects over',
  'Hole (mm)': 'The radius of a hole through the middle: light inside it goes on through', Conic: '0 a sphere, -1 a paraboloid, below -1 a hyperboloid'
};
const POSE_HEADS = [['Tilt (°)', 'In the plane of the fields: turned across the bench, about its first vertex'], ['Decentre (mm)', 'In the plane of the fields: moved across the bench'],
  ['Tilt up (°)', 'Out of the plane of the fields: tipped up, about its first vertex'], ['Decentre up (mm)', 'Out of the plane of the fields: raised']];
/* a lens surface's own clear radius or hole: typed, and its V (no solves; the optimiser varies it for the light it lets through,
   the merit's "Light reaching the image" term) */
/* a surface put into a lens after row i follows the beam where that lens's other faces do */
function newFollows(asm, i) {
  const P = designPrescription(asm), s = P.surfaces[i + 1], D = designOf(asm);
  if (s && s.from && P.surfaces.some((t, k) => t.from && t.from.id === s.from.id && followsBeam(D, P, k))) followNew(asm, s.from.id, i + 1, i + 1);
}
/* the A beside a clear radius: pressed, the radius is the beam's there and a twentieth over; typing one lets go of it */
function followBtn(P, D, i) {
  const on = followsBeam(D, P, i), key = keyAt(P, 'c', i);
  return h('button', { type: 'button', class: 'rt-lv', 'aria-pressed': String(on), 'aria-label': (on ? 'Hold ' : 'Follow the beam with ') + 'clear radius of surface ' + (i + 1),
    title: on ? 'Follows the beam: as wide as the light needs here, and 5% over. Click, or type a value, to hold it' : 'Held at this value. Click to let it follow the beam: as wide as the light needs here, and 5% over',
    onclick: () => edit((PP, A) => { setFollow(designOf(A), [key], !on); }) }, 'A');
}
const typedClear = (A, P, i) => setFollow(designOf(A), [keyAt(P, 'c', i)], false);
function ownCell(q, i, v, set, label, width, P, D) {
  const key = keyAt(P, q, i), isVar = D.vars.includes(key), lk = P.surfaces[i] && P.surfaces[i].link;
  const vb = h('button', { type: 'button', class: 'rt-lv', 'aria-pressed': String(isVar), 'aria-label': (isVar ? 'Fix ' : 'Vary ') + label.toLowerCase(), disabled: lk ? '' : null,
    title: isVar ? 'A variable: the optimiser may change it. Click to fix it.' : 'Click to let the optimiser change it: it changes how much light gets through, so give the merit a "Light reaching the image" term',
    onclick: () => { checkpoint(); if (!isVar) setFollow(D, [key], false); D.vars = isVar ? D.vars.filter(k => k !== key) : D.vars.concat([key]); changed(false); renderWs(); } }, 'V');
  const box = wsNumInput(v, set, { label, width }), fol = q === 'c' && mayFollow(P, i) ? followBtn(P, D, i) : null;
  if (fol && followsBeam(D, P, i)) box.classList.add('auto');
  return h('div', { class: 'rt-lcell' }, box, vb, fol);
}
/* a radius, thickness or conic: its value (fixed by a solve or pickup, or typed), its V and its S/P */
// a radius given as flat
const FLAT_SAID = /^(|flat|plano|plane|inf(inity)?|\u221e)$/;
function valueCell(P, D, q, i) {
  const td = h('td', { class: 'rt-lval' });
  if (!editable(P, q, i)) {
    // a face met again shows its first meeting's values, read only; a stop or a window's face is flat
    const s = P.surfaces[i], lk = s && s.link;
    if (q === 't' || q === 'k') td.append(h('span', { class: 'mono ro', title: q === 'k' && !lk ? 'A sphere: a lens put in as an Asphere, and a mirror, have a conic' : null }, q === 'k' && !lk ? '–' : wsFmt(getV(P, { q, i, image: i === P.surfaces.length - 1 }))));
    else td.append(h('span', { class: 'mono ro', title: lk ? 'The face as first met, seen from this side' : null }, lk && q === 'R' ? fmtR(s.R) : 'Flat'));
    return td; }
  const key = keyAt(P, q, i), at = posOf(P, key), v0 = getV(P, at), v = 'TDUX'.includes(q) && Math.abs(v0) < 1e-9 ? 0 : v0, sv = D.solves[key], pk = D.pickups[key], fixed = !!(sv || pk);
  // the image distance at the paraxial focus can still be typed: a distance typed places the image plane there instead
  const typable = !!(at.image && sv && (sv.kind === 'focus' || sv.kind === 'spot' || sv.kind === 'hold') && !pk);
  const label = (q === 'R' ? 'Radius' : q === 't' ? (at.image ? 'Image distance' : 'Thickness') : q[0] === 'a' ? 'A' + q.slice(1) : q[0] === 'f' ? 'Freeform ' + ffLabel(q.slice(1)) : q[0] === 'p' ? 'Phase ' + dpLabel(+q[1] / 2 - 1) : q[0] === 'n' ? 'Gradient ' + grLabel(+q[1] / 2 - 1) : q === 'T' ? 'Tilt' : q === 'D' ? 'Decentre' : q === 'U' ? 'Tilt out of the plane' : q === 'X' ? 'Decentre out of the plane' : 'Conic') + (q[0] === 'n' ? ' after surface ' : ' of surface ') + (i + 1);
  const asp = q[0] === 'a' || q[0] === 'f' || q[0] === 'p' || q[0] === 'n', expo = x => !x ? '0' : Math.abs(x) >= 1e-3 && Math.abs(x) < 1e5 ? wsFmt(x, 6) : x.toExponential(5).replace(/\.?0+e/, 'e'), MC = mcOf(D), inMc = !!(MC && MC.keys.includes(key));
  const inp = h('input', { type: 'text', inputmode: 'decimal', class: 'rt-lnum' + (asp ? ' wide' : '') + (fixed ? ' fixed' : '') + (inMc ? ' mc' : ''), value: q === 'R' ? fmtR(v) : asp ? expo(v) : wsFmt(v, 7), 'aria-label': label, spellcheck: 'false', readonly: fixed && !typable ? '' : null,
    title: (q === 'R' && P.surfaces[at.i] && P.surfaces[at.i].mirror ? 'A mirror: negative is concave (it brings light to a focus), positive convex. ' : '') + (typable && sv.kind === 'hold' ? 'The image plane held still. Type a distance to move it, and hold it there.' : typable ? 'Solved: ' + solveText(sv) + '. Type a distance to place the image plane there instead.' : fixed ? (sv ? 'Solved: ' + solveText(sv) : 'Picked up: ' + pickText(pk)) + '. Clear it with the button beside.' : '') + (inMc ? (fixed ? ' ' : '') + 'Its own in each configuration: this is ' + MC.configs[MC.active].name + '’s.' : '') });
  inp.addEventListener('change', fromField(inp, () => {
    const t = inp.value.trim().toLowerCase();
    let val = q === 'R' && FLAT_SAID.test(t) ? null : parseNum(t);
    if (val === null && !(q === 'R' && FLAT_SAID.test(t))) { notNumber(inp.value); inp.value = q === 'R' ? fmtR(v) : asp ? expo(v) : wsFmt(v, 7); if (document.activeElement === inp) inp.select(); return; }
    edit((PP, A) => { const a = posOf(PP, key); if (q === 'R') PP.surfaces[a.i].R = val === 0 ? null : val; else if (q === 'k') PP.surfaces[a.i].k = val; else if (q[0] === 'a' || q[0] === 'f' || q[0] === 'p' || q[0] === 'n' || q === 'T' || q === 'D' || q === 'U' || q === 'X') setV(PP, a, val); else if (a.image) { const dd = designOf(A), hs = dd.solves[key]; if (typable && hs && hs.kind === 'hold') { hs.v = val - imageHeld(PP, 0); } else if (typable) delete dd.solves[key]; PP.image = val; } else { if (val < 0 && !gapMayBeNegative(PP, a.i)) return negGapWhy(PP, a.i); if (val === 0 && surfaceParts(PP)[a.i].kind === 'lens' && !gapMayBeNegative(PP, a.i)) return 'A lens has some thickness: more than 0. To put two faces on one, press Stack a surface.'; PP.gaps[a.i] = val; } });
  }));
  const isVar = D.vars.includes(key);
  const vb = h('button', { type: 'button', class: 'rt-lv', 'aria-pressed': String(isVar), 'aria-label': (isVar ? 'Fix ' : 'Vary ') + label.toLowerCase(), title: isVar ? 'A variable: the optimiser may change it. Click to fix it.' : 'Click to let the optimiser change it', disabled: fixed ? '' : null,
    onclick: () => { checkpoint(); D.vars = isVar ? D.vars.filter(k => k !== key) : D.vars.concat([key]); changed(false); renderWs(); } }, 'V');
  const sb = h('button', { type: 'button', class: 'rt-ls' + (fixed ? ' on' : ''), 'aria-label': 'Solve or pickup for ' + label.toLowerCase(), title: sv ? 'Solved: ' + solveText(sv) : pk ? 'Picked up: ' + pickText(pk) : 'A solve or a pickup for this value', onclick: e => openPop(e.currentTarget, P, D, key, q, i) },
    sv ? 'S ' + (sv.kind === 'focus' ? 'focus' : sv.kind === 'spot' ? 'spot' : sv.kind === 'hold' ? 'held' : sv.kind === 'fno' ? 'f/' + wsFmt(sv.v, 4) : 'edge') : pk ? 'P' : '…');
  td.append(h('div', { class: 'rt-lcell' }, inp, vb, sb));
  return td;
}
const solveText = s => s.kind === 'focus' ? 'the image at the paraxial focus' : s.kind === 'spot' ? 'the image where the spots are smallest' : s.kind === 'hold' ? 'the image plane held still, ' + wsFmt(s.v, 6) + ' mm from the first surface' : s.kind === 'fno' ? 'for an F-number of ' + wsFmt(s.v, 4) : 'for an edge thickness of ' + wsFmt(s.v, 4) + ' mm';
const pickText = p => p.scale + ' × ' + p.from.replace(/^R:/, 'radius ').replace(/^t:/, 'thickness ').replace(/^T:/, 'tilt ').replace(/^D:/, 'decentre ').replace(/^U:/, 'tilt out of the plane ').replace(/^X:/, 'decentre out of the plane ').replace(/^k:/, 'conic ').replace(/^a(\d+):/, 'A$1 ').replace(/^f(\d\d):/, (m, k) => 'freeform ' + ffLabel(k) + ' ').replace(/^p(\d):/, (m, k) => 'phase ' + dpLabel(+k / 2 - 1) + ' ').replace(/^n(\d):/, (m, k) => 'gradient ' + grLabel(+k / 2 - 1) + ' after ') + (p.off ? ' + ' + p.off : '');
/* a surface's aspheric terms, a row under it: A4, A6 … each typed, varied, solved or picked up; one more, or the last taken off */
/* a freeform's XY terms, a row under its surface: each typed, varied, solved or picked up, and taken off with its ×; another added from the list */
function ffRow(P, D, i, sid, ks, nPose) {
  const cells = h('div', { class: 'rt-laspc' });
  for (const k of ks) cells.append(h('div', { class: 'rt-lasp1' }, h('span', { class: 'mono' }, ffLabel(k)), valueCell(P, D, 'f' + k, i),
    h('button', { type: 'button', class: 'rt-lx', 'aria-label': 'Take ' + ffLabel(k) + ' off surface ' + (i + 1), title: 'Take this term off (its value 0, and its variable, solve or pickup cleared)', onclick: () => {
      const key = keyAt(P, 'f' + k, i);
      if (WS.ff && WS.ff[sid]) WS.ff[sid] = WS.ff[sid].filter(x => x !== k);
      edit((PP, a) => { const at = posOf(PP, key); if (at) { const sf = PP.surfaces[at.i]; if (sf.F) { const F = Object.assign({}, sf.F); delete F[k]; sf.F = Object.keys(F).length ? F : undefined; } } const dd = designOf(a); dd.vars = dd.vars.filter(x => x !== key); delete dd.solves[key]; delete dd.pickups[key]; });
    } }, '×')));
  const left = FF_KEYS.filter(k => !ks.includes(k));
  if (left.length) {
    const pick = h('select', { 'aria-label': 'Freeform term to add to surface ' + (i + 1) }, ...left.map(k => h('option', { value: k }, ffLabel(k))));
    cells.append(pick, h('button', { type: 'button', class: 'rt-link', 'aria-label': 'Add the term to surface ' + (i + 1), onclick: () => { const L = (WS.ff || (WS.ff = {}))[sid] || []; WS.ff[sid] = L.concat([pick.value]); renderWs(); } }, 'Add the term'));
  }
  return h('tr', { class: 'asp' }, h('td'), h('td', { class: 'nm asp', title: 'c x^m y^n added to the sag: x up out of the plane of the fields, y across it' }, 'freeform terms'), h('td', { colspan: String(5 + nPose) }, cells));
}
/* a diffractive face's phase terms, a row under it: c₁ρ² … each typed (radians), varied, solved or picked up; one more, or the last taken off */
function phRow(P, D, i, sid, n, nPose) {
  const cells = h('div', { class: 'rt-laspc' });
  for (let j = 0; j < n; j++) cells.append(h('div', { class: 'rt-lasp1' }, h('span', { class: 'mono', title: 'Radians of phase for each ' + dpLabel(j) + ', ρ in mm from the axis' }, dpLabel(j) + ', rad'), valueCell(P, D, DP_KEYS[j], i)));
  const grow = m => { (WS.ph || (WS.ph = {}))[sid] = m; };
  if (n < DP_N) cells.append(h('button', { type: 'button', class: 'rt-link', 'aria-label': 'Add the ' + dpLabel(n) + ' phase term to surface ' + (i + 1), onclick: () => { grow(n + 1); renderWs(); } }, 'Add ' + dpLabel(n)));
  cells.append(h('button', { type: 'button', class: 'rt-link', title: 'Take the last term off (its value set to 0, and its variable, solve or pickup cleared)', onclick: () => {
    const key = keyAt(P, DP_KEYS[n - 1], i);
    grow(n - 1);
    edit((PP, a) => { const at = posOf(PP, key); if (at) setV(PP, at, 0); const dd = designOf(a); dd.vars = dd.vars.filter(k => k !== key); delete dd.solves[key]; delete dd.pickups[key]; });
  } }, n > 1 ? 'Remove ' + dpLabel(n - 1) : 'No phase'));
  return h('tr', { class: 'asp' }, h('td'), h('td', { class: 'nm asp', title: 'The phase written on the face, radians at ρ mm from the axis, in the lens’s order of diffraction' }, 'diffractive phase'), h('td', { colspan: String(5 + nPose) }, cells));
}
/* a graded glass's terms, a row under the surface it follows: g₂r² … each typed, varied, solved or picked up; one more, or the last taken off */
function grRow(P, D, i, sid, n, nPose) {
  const cells = h('div', { class: 'rt-laspc' }), keys = ['n2', 'n4', 'n6'];
  for (let j = 0; j < n; j++) cells.append(h('div', { class: 'rt-lasp1' }, h('span', { class: 'mono' }, grLabel(j)), valueCell(P, D, keys[j], i)));
  const grow = m => { (WS.gr || (WS.gr = {}))[sid] = m; };
  if (n < GR_N) cells.append(h('button', { type: 'button', class: 'rt-link', 'aria-label': 'Add the ' + grLabel(n) + ' gradient term after surface ' + (i + 1), onclick: () => { grow(n + 1); renderWs(); } }, 'Add ' + grLabel(n)));
  cells.append(h('button', { type: 'button', class: 'rt-link', title: 'Take the last term off (its value set to 0, and its variable, solve or pickup cleared)', onclick: () => {
    const key = keyAt(P, keys[n - 1], i);
    grow(n - 1);
    edit((PP, a) => { const at = posOf(PP, key); if (at) setV(PP, at, 0); const dd = designOf(a); dd.vars = dd.vars.filter(k => k !== key); delete dd.solves[key]; delete dd.pickups[key]; });
  } }, n > 1 ? 'Remove ' + grLabel(n - 1) : 'Not graded'));
  return h('tr', { class: 'asp' }, h('td'), h('td', { class: 'nm asp', title: 'The index of the glass after this surface: n + g₂r² + g₄r⁴ + g₆r⁶, r mm from the lens\u2019s axis (mm⁻², mm⁻⁴, mm⁻⁶)' }, 'graded glass'), h('td', { colspan: String(5 + nPose) }, cells));
}
function asphRow(P, D, i, sid, nA, nPose) {
  const cells = h('div', { class: 'rt-laspc' });
  for (let j = 0; j < Math.min(nA, ASPH_ORDERS.length); j++) cells.append(h('div', { class: 'rt-lasp1' }, h('span', { class: 'mono' }, 'A' + ASPH_ORDERS[j]), valueCell(P, D, 'a' + ASPH_ORDERS[j], i)));
  const grow = n => { (WS.asp || (WS.asp = {}))[sid] = n; };
  if (nA < ASPH_ORDERS.length) cells.append(h('button', { type: 'button', class: 'rt-link', onclick: () => { grow(nA + 1); renderWs(); } }, 'Add A' + ASPH_ORDERS[nA]));
  cells.append(h('button', { type: 'button', class: 'rt-link', title: 'Take the last term off (its value set to 0, and its variable, solve or pickup cleared)', onclick: () => {
    const q = 'a' + ASPH_ORDERS[nA - 1], key = keyAt(P, q, i);
    grow(nA - 1);
    edit((PP, a) => { const at = posOf(PP, key); if (at) setV(PP, at, 0); const dd = designOf(a); dd.vars = dd.vars.filter(k => k !== key); delete dd.solves[key]; delete dd.pickups[key]; });
  } }, nA > 1 ? 'Remove A' + ASPH_ORDERS[nA - 1] : 'No aspheric terms'));
  return h('tr', { class: 'asp' }, h('td'), h('td', { class: 'nm asp' }, 'aspheric terms'), h('td', { colspan: String(5 + nPose) }, cells));
}
function glassInput(mat, label, set) {
  let dl = document.getElementById('lensGlasses');
  if (!dl) { dl = h('datalist', { id: 'lensGlasses' }); for (const [k, maker] of glassSearch('')) dl.append(h('option', { value: k, label: glassFacts(k, maker) })); document.body.append(dl); }
  const i = h('input', { type: 'text', class: 'rt-lglass', list: 'lensGlasses', value: isModel(mat) ? 'Model ' + (+mat.nd.toFixed(4)) + '/' + (+mat.vd.toFixed(2)) : matLabel(mat), 'aria-label': label, spellcheck: 'false',
    title: isModel(mat) ? 'A model glass: its nd and Vd alone. Type a glass’s name to use a real one.' : 'A glass by name, or a model glass as nd/Vd' });
  // (the list as it is typed: the glass of that very name first, then those it begins, then the rest)
  i.addEventListener('input', () => {
    const t = i.value.trim().toUpperCase().replace(/[\s_]+/g, ''), rank = k => { const u = k.toUpperCase(), b = u.replace(/^[A-Z]-/, ''); return u === t ? 0 : b === t ? 1 : u.startsWith(t) || b.startsWith(t) ? 2 : 3; };
    dl.replaceChildren(...glassSearch(t).map(([k, maker]) => [rank(k), k, maker]).sort((p, q) => p[0] - q[0]).slice(0, t ? 60 : undefined).map(([, k, maker]) => h('option', { value: k, label: glassFacts(k, maker) })));
  });
  i.addEventListener('change', fromField(i, () => { if (i.value.trim()) set(i.value.trim()); }));
  return i;
}

/* a glass typed in: a catalogue name, or a model glass as "nd/Vd" ("1.62/60", "Model 1.62 60") */
function parseGlass(t) {
  const m = /^(?:model\s*)?(\d\.\d+)\s*[\/,\s]\s*(\d+(?:\.\d+)?)$/i.exec(t.trim());
  if (m) { const nd = +m[1], vd = +m[2]; if (nd >= 1.3 && nd <= 2.3 && vd >= 10 && vd <= 110) return { glass: 'Model', nd, vd }; return null; }
  // an index alone, the same at every wavelength
  const c = /^(?:n\s*=\s*)?(\d(?:\.\d+)?)$/i.exec(t.trim());
  if (c) return +c[1] >= 1 && +c[1] <= 5 ? { glass: 'custom', n: +c[1] } : null;
  const k = glassKey(t);
  return k ? { glass: k } : null;
}

/* ---------- The merit function ---------- */
/* ---------- Configurations ----------
   The design in several states: a table of the values that differ between them, a column each;
   the active one's are the bench's, and showing another puts its values there. */
function cfgPicker(asm) {
  const M = mcOf(designOf(asm));
  if (!M) return [];
  const x = h('select', { class: 'rt-lcfgsel', 'aria-label': 'Configuration shown', title: 'The configuration on the bench, and in the layout, element data and analyses' }, ...M.configs.map((c, i) => h('option', { value: String(i) }, c.name)));
  x.value = String(M.active);
  x.addEventListener('change', fromField(x, () => cfgShow(+x.value)));
  return [x];
}
function cfgShow(ci) {
  optStop('Stopped: another configuration was shown.');
  tolStop('Stopped: another configuration was shown.');
  checkpoint();
  mcSwitch(WS.asm, ci);
  changed(true);
  renderWs();
}
/* a key in words: "Thickness after surface 3 (L1, back)" */
function keyLabel(P, sps, key) {
  const at = posOf(P, key);
  if (!at) return key;
  if (at.image) return 'Image distance';
  const what = { R: 'Radius', t: 'Thickness after', k: 'Conic of', c: 'Clear radius of', h: 'Hole radius of', T: 'Tilt of', D: 'Decentre of', U: 'Tilt out of the plane of', X: 'Decentre out of the plane of' }[at.q] || (at.q[0] === 'a' ? 'A' + at.q.slice(1) + ' of' : at.q[0] === 'f' ? 'Freeform ' + ffLabel(at.q.slice(1)) + ' of' : at.q[0] === 'p' ? 'Phase ' + dpLabel(+at.q[1] / 2 - 1) + ' of' : at.q[0] === 'n' ? 'Gradient ' + grLabel(+at.q[1] / 2 - 1) + ' after' : at.q);
  return (at.q === 'R' ? 'Radius of' : what) + ' surface ' + (at.i + 1) + ' (' + surfaceName(P, sps, at.i) + ')';
}
const KEY_UNIT = { R: 'mm', t: 'mm', c: 'mm', h: 'mm', T: '°', D: 'mm', U: '°', X: 'mm' };
function configsCard(asm, P) {
  const D = designOf(asm), M = mcOf(D), card = h('div', { class: 'rt-lcard rt-lcfg', role: 'tabpanel' });
  const fin = !!(asm.cond.object && asm.cond.object.kind === 'finite');
  const addBtn = h('button', { class: 'rt-btn', type: 'button', title: 'A copy of the configuration shown, to change', onclick: () => {
    checkpoint(); const r = mcAdd(asm); if (r !== true) { toast(r, true); return; } WS.tab = 'cfg'; changed(false); renderWs();
  } }, M ? 'Add a configuration' : 'Make configurations');
  if (!M) {
    card.append(helpLine('One design in several states, such as a zoom lens at each focal length.', ['One design in several states: a zoom lens at each of its focal lengths, or a lens refocused for nearer objects. Each configuration has its own values for the radii, thicknesses and spacings you choose' +
      (fin ? ', and its own object distance' : '') + '; everything else is shared. The merit function adds them up, each with a weight, and a variable that differs between them is optimised in each one.'], 'rt-lsub'), h('div', { class: 'rt-lbar' }, addBtn));
    if (!fin) card.append(h('p', { class: 'rt-lsub' }, 'To refocus for different object distances, set the object at a distance in the design conditions first.'));
    return card;
  }
  const sps = surfaceParts(P), nC = M.configs.length;
  // per configuration, solved: its first order, read only
  const solved = M.configs.map((c, ci) => ci === M.active ? P : cfgSolved(asm, P, ci));
  const figs = solved.map((Pc, ci) => { try { return designFigures({ cond: ci === M.active ? asm.cond : Object.assign({}, asm.cond, M.configs[ci].obj && fin ? { object: { kind: 'finite', d: M.configs[ci].obj } } : {}), design: D }, Pc); } catch (e) { return null; } });
  const cfgEdit = fn => { optStop('Stopped: a configuration was changed.'); tolStop('Stopped: a configuration was changed.'); checkpoint(); fn(); const notes = commitDesign(asm, designPrescription(asm)); if (notes.length) toast(notes.join(' '), true); changed(true); renderWs(); };
  const tbl = h('table', { class: 'rt-ltable rt-lcfgt' });
  const head = h('tr', null, h('th', { scope: 'col' }, ''));
  M.configs.forEach((c, ci) => {
    const nm = h('input', { type: 'text', class: 'rt-lcfgname', value: c.name, 'aria-label': 'Name of configuration ' + (ci + 1), spellcheck: 'false' });
    nm.addEventListener('change', fromField(nm, () => { checkpoint(); c.name = String(nm.value || 'Configuration ' + (ci + 1)).slice(0, 40); changed(false); renderWs(); }));
    head.append(h('th', { scope: 'col', class: ci === M.active ? 'on' : '' }, h('div', { class: 'rt-lcfgh' }, nm,
      ci === M.active ? h('span', { class: 'rt-lpill', title: 'On the bench, and in the layout, element data and analyses' }, 'Shown') : h('button', { type: 'button', class: 'rt-link', onclick: () => cfgShow(ci) }, 'Show'),
      h('button', { type: 'button', class: 'rt-lx', 'aria-label': 'Remove ' + c.name, title: 'Take this configuration out (with any merit term set for it alone)', onclick: () => { checkpoint(); mcRemove(asm, ci); changed(true); renderWs(); } }, '×'))));
  });
  tbl.append(h('thead', null, head));
  const tb = h('tbody');
  const row = (label, cells, extra) => tb.append(h('tr', extra || null, h('td', { class: 'nm' }, ...[].concat(label)), ...cells));
  row('Weight in the merit', M.configs.map((c, ci) => h('td', null, wsNumInput(c.w, v => { checkpoint(); c.w = Math.max(0, Math.min(1e3, v)); changed(false); renderWs(); }, { label: 'Weight of ' + c.name }))));
  if (fin) row('Object distance (mm)', M.configs.map((c, ci) => h('td', null, wsNumInput(ci === M.active ? asm.cond.object.d : c.obj || asm.cond.object.d, v => {
    if (!(v > 0)) { toast('An object distance is more than 0.', true); return; }
    if (ci === M.active) condEdit(cc => { cc.object.d = v; }); else cfgEdit(() => { c.obj = v; });
  }, { label: 'Object distance in ' + c.name }))));
  for (const key of M.keys) {
    const at = posOf(P, key);
    if (!at) continue;
    const sv = D.solves[key], pk = D.pickups[key], isVar = D.vars.includes(key) && !sv && !pk, fixed = !!(sv || pk);
    const lab = [keyLabel(P, sps, key) + (KEY_UNIT[at.q] && !at.image ? ', ' + KEY_UNIT[at.q] : at.image ? ', mm' : ''),
      h('span', { class: 'rt-lsub' }, sv ? ' solved' : pk ? ' picked up' : isVar ? ' varied in each' : ''),
      h('button', { type: 'button', class: 'rt-lx', 'aria-label': 'Share ' + keyLabel(P, sps, key) + ' again', title: 'One value for every configuration again (the one shown now)', onclick: () => { checkpoint(); mcKey(asm, P, key, false); changed(false); renderWs(); } }, '×')];
    row(lab, M.configs.map((c, ci) => {
      const v = mcValue(asm, P, ci, key), asp = at.q[0] === 'a';
      const shown = at.q === 'R' ? fmtR(v) : asp ? (v ? v.toExponential(5) : '0') : wsFmt(v, 7);
      if (fixed) return h('td', { class: 'mono ro' }, shown);
      const inp = h('input', { type: 'text', inputmode: 'decimal', class: 'rt-lnum' + (asp ? ' wide' : ''), value: shown, 'aria-label': keyLabel(P, sps, key) + ' in ' + c.name, spellcheck: 'false' });
      inp.addEventListener('change', fromField(inp, () => {
        const t = inp.value.trim().toLowerCase();
        const val = at.q === 'R' && FLAT_SAID.test(t) ? null : parseNum(t);
        if (val === null && !(at.q === 'R' && FLAT_SAID.test(t))) { notNumber(inp.value); inp.value = shown; return; }
        if (at.q === 't' && !at.image && val < 0 && !gapMayBeNegative(P, at.i)) { toast(negGapWhy(P, at.i), true); inp.value = shown; return; }
        if (ci === M.active) edit(PP => { setV(PP, posOf(PP, key), val); });
        else if (at.q === 'R' && val && Math.abs(1 / val) > curvMost(solved[ci].surfaces[at.i]) * (1 + 1e-9) || at.q === 'k' && val > conicMost(solved[ci].surfaces[at.i]) + 1e-9) {
          toast('With ' + (at.q === 'R' ? 'that radius' : 'that conic') + ' surface ' + (at.i + 1) + ' does not reach its edge in ' + c.name + '.', true); inp.value = shown;
        }
        else cfgEdit(() => { c.v[key] = val; });
      }));
      return h('td', null, inp);
    }));
  }
  // what each one gives
  const ro = (label, fn) => row(label, figs.map(F => h('td', { class: 'mono ro' }, F ? fn(F) : '—')), { class: 'ro' });
  ro('Focal length (mm)', F => isFinite(F.efl) ? wsFmt(F.efl, 6) : 'afocal');
  ro('F-number', F => isFinite(F.fno) ? 'f/' + wsFmt(Math.abs(F.fno), 4) : '—');
  ro('Working F-number', F => isFinite(F.wfno) ? 'f/' + wsFmt(F.wfno, 4) : '—');
  if (fin) ro('Magnification', F => wsFmt(F.mag, 5));
  ro('Image height (mm)', F => wsFmt(Math.abs(F.imgH), 5));
  ro('Total track (mm)', F => wsFmt(F.track, 6));
  tbl.append(tb);
  card.append(h('div', { class: 'rt-ltwrap' }, tbl));
  // a value made to differ: any radius, thickness, conic, tilt or decentre not yet listed
  const opts = [];
  for (let i = 0; i < P.surfaces.length; i++) for (const q of ['R', 't', 'k', 'T', 'D', 'U', 'X']) {
    if (!editable(P, q, i)) continue;
    const k = keyAt(P, q, i);
    if (!M.keys.includes(k)) opts.push([k, keyLabel(P, sps, k)]);
  }
  for (let i = 0; i < P.surfaces.length; i++) for (const n of ASPH_ORDERS) { if (!editable(P, 'a' + n, i) || !(P.surfaces[i].A || [])[(n - 4) / 2]) continue; const k = keyAt(P, 'a' + n, i); if (!M.keys.includes(k)) opts.push([k, keyLabel(P, sps, k)]); }
  const pick = h('select', { 'aria-label': 'Value to make differ between the configurations' }, ...opts.map(([k, t]) => h('option', { value: k }, t)));
  card.append(h('div', { class: 'rt-lbar' }, pick, h('button', { class: 'rt-btn', type: 'button', disabled: opts.length ? null : '', title: 'Give each configuration its own value of it, starting from the one it has now', onclick: () => {
    checkpoint(); mcKey(asm, designPrescription(asm), pick.value, true); changed(false); renderWs();
  } }, 'Make it differ'), addBtn));
  card.append(helpLine('The configuration shown is the one on the bench.', ['The configuration shown is the one on the bench and in the layout, element data, analyses, drawings and tolerancing. A value marked V that differs between configurations is optimised in each; one shared is optimised once for all. A merit term is measured in every configuration unless set for one. Solves are worked out in each configuration.'], 'rt-lsub'));
  return card;
}

const OP_LABEL = { EFL: 'Focal length (mm)', FNO: 'F-number (paraxial)', TTL: 'Total track (mm)', DIST: 'Distortion at the largest field (%)',
  SI: 'Spherical, SI (mm)', SII: 'Coma, SII (mm)', SIII: 'Astigmatism, SIII (mm)', SIV: 'Petzval, SIV (mm)', SV: 'Distortion, SV (mm)', CL: 'Axial colour, Seidel CL (mm)', CT: 'Lateral colour, CT (mm)',
  BFL: 'Back focal length (mm)', IMD: 'Image distance, paraxial (mm)', MAG: 'Magnification, paraxial', NA: 'NA in image space (paraxial)', XPD: 'Exit pupil before the image (mm)',
  IMH: 'Chief ray’s height on the image (mm)', CRA: 'Chief ray’s angle at the image (°)', RAYY: 'A ray’s height on the image (mm)',
  MTFT: 'MTF, tangential', MTFS: 'MTF, sagittal', MTFA: 'MTF, mean of the two', THRU: 'Light reaching the image (share of the pupil)' };
const CRIT = [['spot', 'RMS spot about the centroid'], ['chief', 'RMS spot about the chief ray'], ['wfe', 'RMS wavefront error']];
function meritEdit(fn) {
  optStop('Stopped: the merit function was changed.');
  checkpoint();
  const D = designOf(WS.asm), m = JSON.parse(JSON.stringify(D.merit));
  fn(m);
  D.merit = normMerit(m);
  changed(false);
  renderWs();
}
export const shareBar = v => h('div', { class: 'rt-lshare' }, h('div', { class: 'bar' }, h('span', { style: 'width:' + Math.min(100, 100 * v).toFixed(1) + '%' })), h('span', { class: 'mono' }, (100 * v).toFixed(v < 0.001 ? 2 : 1) + '%'));
/* before the work of setting a run up: that running it needs JEKrayPro, while it does */
const optNeed = () => proMark(h('div', { class: 'rt-lnote rt-lneed' }, 'You can set the variables and the merit here. Running the optimiser on them needs '), 'optimise a design');
function meritCard(asm, P) {
  const D = designOf(asm), M = D.merit, R = meritReport(optProblem(asm, P)), wf = M.crit === 'wfe';
  const card = h('div', { class: 'rt-lcard', role: 'tabpanel' }, optNeed());
  const sel = (label, opts, v, set) => { const x = h('select', { 'aria-label': label }, ...opts.map(([k, t]) => h('option', { value: String(k) }, t))); x.value = String(v); x.addEventListener('change', fromField(x, () => set(x.value))); return x; };
  card.append(h('div', { class: 'rt-lmerit' }, h('span', null, 'Merit'), h('b', { class: 'mono' }, wsFmt(R.merit, 5)), h('span', { class: 'rt-lsub' }, wf ? 'waves' : 'mm')));
  card.append(h('div', { class: 'rt-lrow rt-lmrow' }, h('span', null, 'Image:'),
    sel('Image quality', CRIT, M.crit, v => meritEdit(m => { m.crit = v; })),
    h('span', null, 'over ' + asm.cond.fields.length + ' field' + (asm.cond.fields.length === 1 ? '' : 's') + ' × ' + asm.cond.waves.length + ' wavelength' + (asm.cond.waves.length === 1 ? '' : 's') + ' ×'),
    sel('Pupil rings', [1, 2, 3, 4].map(n => [n, n + ' ring' + (n === 1 ? '' : 's')]), M.rings, v => meritEdit(m => { m.rings = +v; })),
    h('span', null, 'of'), sel('Arms', [4, 6, 8, 12].map(n => [n, n + ' arms']), M.arms, v => meritEdit(m => { m.arms = +v; })),
    h('span', { class: 'rt-lsub' }, '(Gaussian quadrature)')));
  const tbl = h('table', { class: 'rt-ltable rt-lmtable' });
  tbl.append(h('thead', null, h('tr', null, ...['Term', 'Target', 'Weight', 'Now', 'Share of the merit', ''].map(t => h('th', { scope: 'col' }, t)))));
  const tb = h('tbody');
  const cfgs = R.configs, nf = asm.cond.fields.length;
  R.fields.forEach((f, i) => tb.append(h('tr', null, h('td', null, (cfgs ? cfgs[f.cfg] + ': ' : '') + (wf ? 'Wavefront' : 'Spot') + ', field ' + wsFmt(f.deg, 4) + (asm.cond.object ? ' mm' : '°')), h('td', { class: 'mono ro' }, '0'),
    h('td', { class: 'mono ro', title: 'The field’s weight, set in the design conditions' }, wsFmt(asm.cond.fields[i % nf].w, 4)),
    h('td', { class: 'mono' }, wf ? wsFmt(f.rms, 4) + ' waves' : wsFmt(1000 * f.rms, 4) + ' µm'), h('td', null, shareBar(f.share)), h('td'))));
  // a term at a field: which one; a ray: where in the pupil
  const fin = !!asm.cond.object, opWhere = (o, i) => {
    const out = [];
    if (MERIT_AT_FIELD.includes(o.op)) out.push(sel('Field of ' + OP_LABEL[o.op], asm.cond.fields.map((f, j) => [j, 'at ' + wsFmt(f.deg, 4) + (fin ? ' mm' : '°')]), Math.min(o.f === undefined ? 99 : o.f, asm.cond.fields.length - 1), v => meritEdit(m => { m.ops[i].f = +v; })));
    if (MERIT_AT_PUPIL.includes(o.op)) out.push(h('span', null, ' pupil y '), wsNumInput(o.p, v => meritEdit(m => { m.ops[i].p = Math.max(-1, Math.min(1, v)); }), { label: 'Pupil of ' + OP_LABEL[o.op] }));
    if (MERIT_AT_FREQ.includes(o.op)) out.push(wsNumInput(o.v, v => meritEdit(m => { m.ops[i].v = Math.max(0, v); }), { label: 'Frequency of ' + OP_LABEL[o.op] }), h('span', null, 'cycles/mm'));
    return out;
  };
  // with configurations: each term once, in every configuration or in one, its value in each it is measured in
  const rows = cfgs ? M.ops.map((o, j) => { const at = R.ops.filter(r => r.j === j); return Object.assign({}, o, { at, share: at.reduce((a, r) => a + r.share, 0) }); }) : R.ops;
  rows.forEach((o, i) => tb.append(h('tr', null, h('td', null, h('div', { class: 'rt-lopw' }, OP_LABEL[o.op], ...opWhere(o, i),
      ...(cfgs ? [sel('Configuration of ' + OP_LABEL[o.op], [[-1, 'in every configuration']].concat(cfgs.map((n, c) => [c, 'in ' + n])), o.c === undefined ? -1 : o.c, v => meritEdit(m => { if (+v < 0) delete m.ops[i].c; else m.ops[i].c = +v; }))] : []))),
    h('td', null, wsNumInput(o.target, v => meritEdit(m => { m.ops[i].target = v; }), { label: 'Target of ' + OP_LABEL[o.op] })),
    h('td', null, wsNumInput(o.weight, v => meritEdit(m => { m.ops[i].weight = v; }), { label: 'Weight of ' + OP_LABEL[o.op] })),
    h('td', { class: 'mono', title: cfgs ? o.at.map(r => cfgs[r.cfg] + ': ' + wsFmt(r.value, 6)).join('\n') : '' }, cfgs ? o.at.map(r => wsFmt(r.value, 6)).join(' · ') : wsFmt(o.value, 6)), h('td', null, shareBar(o.share)),
    h('td', null, h('button', { class: 'rt-lx', type: 'button', 'aria-label': 'Remove ' + OP_LABEL[o.op], onclick: () => meritEdit(m => { m.ops.splice(i, 1); }) }, '×')))));
  tb.append(h('tr', null, h('td', null, 'Boundaries'), h('td', { class: 'ro', colspan: '2' }, R.bounds.broken.length ? R.bounds.broken.length + ' broken' : 'all kept'), h('td'), h('td', null, shareBar(R.bounds.share)), h('td')));
  tbl.append(tb);
  card.append(h('div', { class: 'rt-ltwrap' }, tbl));
  const add = sel('Term to add', MERIT_OPS.map(k => [k, OP_LABEL[k]]), 'EFL', () => {});
  card.append(h('div', { class: 'rt-lbar' }, add, h('button', { class: 'rt-btn', type: 'button', onclick: () => {
    const F = designFigures(asm, P), now = { EFL: F.efl, FNO: Math.abs(F.fno), TTL: F.track, BFL: F.bfl, IMD: F.imgDist, MAG: F.mag, NA: F.S.n[F.S.N] * F.S.epr * Math.abs(F.S.par.uEp), XPD: F.S.imageZ - F.S.par.xpz }[add.value];
    meritEdit(m => { m.ops.push({ op: add.value, target: isFinite(now) ? +now.toPrecision(6) : 0, weight: 1, ...(MERIT_AT_FIELD.includes(add.value) ? { f: asm.cond.fields.length - 1 } : {}), ...(MERIT_AT_PUPIL.includes(add.value) ? { p: 1 } : {}), ...(MERIT_AT_FREQ.includes(add.value) ? { v: 50, target: 1 } : {}), ...(add.value === 'THRU' ? { target: 1 } : {}) }); });
  } }, 'Add a term')));
  if (R.bounds.broken.length) card.append(h('div', { class: 'rt-lnote' }, 'Broken: ' + R.bounds.broken.map(b => b.what).join('; ') + '.'));
  const B = M.bounds, bnum = (label, k, t) => h('label', { class: 'rt-lbnd', title: t || '' }, label, wsNumInput(B[k], v => meritEdit(m => { m.bounds[k] = Math.max(0, v); }), { label }));
  card.append(h('h3', null, 'Boundaries every design keeps to (mm)'), h('div', { class: 'rt-lbnds' },
    bnum('Glass at the centre, at least', 'glassMin'), bnum('Glass at the centre, at most (0: no limit)', 'glassMax', '0 for no limit'),
    bnum('Glass at the edge, at least', 'edgeMin'), bnum('Air between lenses, at least', 'airMin', 'At the centre and at the edge'),
    bnum('Aspheric departure, at most (0: no limit)', 'aspMax', 'The sag the aspheric terms add to a surface, anywhere over its clear radius; 0 for no limit'),
    bnum('Departure’s slope, at most (°, 0: no limit)', 'slopeMax', 'How steep the aspheric terms’ own sag may get, in degrees; 0 for no limit')));
  card.append(helpLine('The merit: the weighted RMS of its terms. Smaller is better.', ['The fields’ spots together weigh one, shared out by the fields’ and wavelengths’ weights; each other term has its own weight. The merit is the square root of the sum of the squared terms over the image’s weight and the terms’ weights. A boundary counts only while it is broken. Rays are traced through every surface whatever its clear radius.'], 'rt-lsub'));
  return card;
}

/* ---------- Optimising ----------
   A few cycles (or trials) at a time, in the background worker where there is one, each batch's
   result written to the design and shown before the next; Stop ends it, Undo takes it all back. */
let OPT = null;
export function lensTolRun(mode, sync) { if (!WS) return null; tolStart(mode, { asm: WS.asm, P: designPrescription(WS.asm), redraw: renderWs, live: liveRender, sync: sync !== false, state: WS.tolState || (WS.tolState = {}) }); return lensTolState(); }
export const lensOptState = () => OPT && { running: OPT.running, mode: OPT.mode, start: OPT.start, now: OPT.now, cycles: OPT.cycles, trials: OPT.trials, better: OPT.better, note: OPT.note, subs: OPT.sub ? OPT.sub.log.map(l => ({ gi: l.gi, from: l.from, to: l.to, merit: l.merit, tried: l.tried.length })) : null };
const liveRender = throttle(() => drawLive(), 200);
function optStop(note) { if (OPT && OPT.running) { OPT.running = false; OPT.note = note || 'Stopped.'; if (WS) renderWs(); } }
export function optStart(mode, opts) {
  if (!WS) return false;
  if (!designPro(mode === 'subst' ? 'substitute glasses' : mode === 'search' || mode === 'global' ? 'search for designs' : 'optimise a design')) return false;
  const asm = WS.asm, P = designPrescription(asm), prob = optProblem(asm, P), V = optVars(prob);
  if (mode === 'subst' && !substIndices(prob).length) { toast('No glass to substitute: mark a lens\u2019s glass V in the element data first.', true); return false; }
  if (mode !== 'subst' && !V.length) { toast('Nothing to vary: mark values V in the element data first.', true); return false; }
  track('optimise', 'optical.' + mode);
  checkpoint();
  const R = meritReport(prob);
  OPT = { id: asm.id, mode, running: true, start: R.merit, now: R.merit, cycles: 0, trials: 0, better: 0, seed: (opts && opts.seed) || 1, lambda: undefined, t0: performance.now(), note: '',
    maxTrials: (opts && opts.trials) || 200, sync: !!(opts && opts.sync) };
  if (mode === 'subst') {
    const S = WS.subst || (WS.subst = { makers: GLASS_MAKERS.slice(), n: 12 });
    OPT.sub = { list: substIndices(prob), li: 0, pass: 0, moved: false, cands: null, ci: 0, tried: [], base: null, log: [], makers: (opts && opts.makers) || S.makers, n: (opts && opts.n) || S.n };
  }
  renderWs();
  if (OPT.sync) { while (OPT.running) optBatch(); return true; }
  setTimeout(optBatch, 0);
  return true;
}
function optBatch() {
  const O = OPT;
  if (!O || !O.running || !WS || WS.asm.id !== O.id) return;
  const asm = WS.asm, prob = optProblem(asm, designPrescription(asm));
  if (O.mode === 'subst') { substBatch(O, asm, prob); return; }
  const run = O.mode === 'global' ? { mode: 'global', trials: 2, seed: O.seed++ } : { mode: 'dls', iters: 4, lambda: O.lambda };
  const take = out => {
    if (OPT !== O || !O.running || !WS) return;
    if (!out) { O.running = false; O.note = 'Stopped: the background worker was busy.'; renderWs(); return; }
    // a design that broke the limits set on its values is brought within them even when that costs merit
    if (out.merit < O.now || O.mode === 'dls' || out.outside) {
      const P2 = designPrescription(asm);
      optApply(P2, prob, out, designOf(asm));
      commitDesign(asm, P2);
      changed(false);
    }
    O.now = out.outside ? out.merit : Math.min(O.now, out.merit); O.cycles += out.iters; O.trials += out.tried; O.better += out.better; O.lambda = out.lambda;
    // the global search's designs, kept with the design: the best distinct ones it has reached
    if (out.found && out.found.length) { const dd = designOf(asm), L = dd.found || (dd.found = []), t = Date.now(); for (const f of out.found) keepFound(L, { vars: out.vars, x: f.x, merit: f.merit, t, glasses: foundGlasses(prob.P, out.vars) }); changed(false); }
    if (O.mode === 'dls' && out.done) { O.running = false; O.note = 'Done: no step makes it better.'; }
    else if (O.mode === 'dls') {
      (O.trail || (O.trail = [[0, O.start]])).push([O.cycles, O.now]);
      if (optStalled(O.trail)) { O.running = false; O.note = 'Stopped: the last ' + STALL_CYCLES + ' cycles took less than 0.1% off the merit. Optimise again to carry on; a global search, or more variables, may do better.'; }
    }
    if (O.mode === 'global' && O.trials >= O.maxTrials) { O.running = false; O.note = 'Done: ' + O.trials + ' trials.'; }
    // while it runs, redrawn a few times a second (so its Stop button stays put), and at once when it ends
    if (O.running) liveRender(); else renderWs();
    if (O.running && !O.sync) setTimeout(optBatch, 0);
  };
  if (O.sync || TEST_MODE || !hooks.fieldWorker()) take(optRun(prob, run));
  else hooks.fwRequest('lensopt', 'lensopt', { prob, run }).then(o => take(o && o.out)).catch(() => take(null));
}
/* One step of glass substitution (lens-opt.js): the glass at hand settled as it is, or one candidate tried in its
   place, the rest of the design optimised again from where it is; once every candidate has been, the best is
   put in (if better than the glass there; a model glass always goes), and the next glass taken */
const SUBST_ITERS = 12;
function substBatch(O, asm, prob) {
  const S = O.sub, gi = S.list[S.li];
  if (!S.cands) { S.cands = glassCandidates(prob, gi, S.makers, S.n); S.ci = isModel(prob.P.materials[gi]) ? 0 : -1; S.tried = []; S.base = null; }
  const k = S.ci < 0 ? null : S.cands[S.ci], p = k ? withGlass(prob, gi, k) : prob;
  O.trying = k ? 'Trying ' + k + ' (' + (S.ci + 1) + ' of ' + S.cands.length + ') for the glass after surface ' + (gi + 1) : 'Settling the glass after surface ' + (gi + 1) + ' as it is';
  const take = out => {
    if (OPT !== O || !O.running || !WS) return;
    if (!out) { O.running = false; O.note = 'Stopped: the background worker was busy.'; renderWs(); return; }
    O.cycles += out.iters;
    if (k) S.tried.push({ k, merit: out.merit, out, p }); else S.base = { merit: out.merit, out, p };
    S.ci++;
    if (S.ci >= S.cands.length) {
      S.tried.sort((a, b) => a.merit - b.merit);
      const best = S.tried[0], from = isModel(prob.P.materials[gi]) ? 'model glass' : prob.P.materials[gi].glass;
      const pick = best && (!S.base || best.merit < S.base.merit * (1 - 1e-6)) ? best : S.base;
      if (pick) {
        const P2 = designPrescription(asm);
        if (pick !== S.base) { P2.materials[gi] = Object.assign({}, P2.materials[gi], { glass: best.k }); delete P2.materials[gi].nd; delete P2.materials[gi].vd; }
        optApply(P2, pick.p, pick.out, designOf(asm));
        commitDesign(asm, P2); changed(false);
        O.now = pick.merit;
      }
      S.log.push({ gi, from, to: pick === S.base ? null : best && best.k, merit: pick ? pick.merit : NaN, tried: S.tried.map(t => [t.k, t.merit]) });
      if (pick && pick !== S.base) S.moved = true;
      S.cands = null; S.li++;
      if (S.li >= S.list.length) {
        S.pass++; S.li = 0;
        if (!S.moved || S.pass >= 3) { O.running = false; O.trying = ''; O.note = 'Done: ' + S.pass + (S.pass === 1 ? ' pass' : ' passes') + ' over ' + S.list.length + (S.list.length === 1 ? ' glass' : ' glasses') + (S.moved ? '.' : '; no glass did better than the ones there.'); }
        S.moved = false;
      }
    }
    if (O.running) liveRender(); else renderWs();
    if (O.running && !O.sync) setTimeout(optBatch, 0);
  };
  const run = { mode: 'dls', iters: SUBST_ITERS };
  if (O.sync || TEST_MODE || !hooks.fieldWorker()) take(optRun(p, run));
  else hooks.fwRequest('lensopt', 'lensopt', { prob: p, run }).then(o => take(o && o.out)).catch(() => take(null));
}
/* each variable, its value now, and the least and greatest the optimiser may take it to */
function limitsCard(asm, prob, V, running) {
  const L = designOf(asm).lims || {}, x = optValues(prob), at = atLimits(prob, V, x), past = pastLimits(prob, V, x), tb = h('tbody');
  const setLim = (id, side, txt) => edit((PP, a) => {
    const dd = designOf(a), all = Object.assign({}, dd.lims || {}), cur = Object.assign({}, all[id] || {}), t = String(txt).trim();
    if (t === '') delete cur[side]; else { const n = parseNum(t); if (n === null) return 'Not a number: ' + t; cur[side] = n; if (cur.lo > cur.hi) return 'The least (' + wsFmt(cur.lo) + ') is more than the greatest (' + wsFmt(cur.hi) + '): the limits are as they were.'; }
    all[id] = cur;
    const L2 = normLims(all), R = PP && limitBad(prob.P, id, L2 && L2[id]);
    if (R) return R;
    if (L2) dd.lims = L2; else delete dd.lims;
    return false;
  });
  V.forEach((v, j) => {
    const id = limitKey(v), m = L[id] || {}, can = LIMITED(v.at.q) && v.cfg === undefined, name = foundLabel({ k: v.k, part: v.part || null, cfg: v.cfg === undefined ? null : v.cfg });
    const box = side => can ? h('input', { type: 'text', inputmode: 'decimal', class: 'rt-lnum', value: isFinite(m[side]) ? wsFmt(m[side]) : '', placeholder: 'none', 'aria-label': (side === 'lo' ? 'Least ' : 'Greatest ') + name, disabled: running ? '' : null,
      onchange: e => setLim(id, side, e.target.value) }) : h('span', { class: 'rt-lsub' }, '\u2014');
    tb.append(h('tr', { class: at[j] ? 'on' : '' }, h('td', null, name), h('td', { class: 'mono' }, foundVal({ k: v.k, part: v.part || null }, x[j])), h('td', null, box('lo')), h('td', null, box('hi')),
      h('td', { class: 'rt-lsub' }, at[j] ? (past[j] ? 'outside its limits' : 'at its limit') : '')));
  });
  const det = h('details', { class: 'rt-llims' }, h('summary', null, 'Limits on the variables' + (Object.keys(L).length ? ' (' + Object.keys(L).length + ' set)' : '')),
    h('div', { class: 'rt-ltwrap' }, h('table', { class: 'rt-ltable' }, h('thead', null, h('tr', null, ...['Variable', 'Now', 'Least', 'Greatest', ''].map(t => h('th', { scope: 'col' }, t)))), tb)),
    helpLine('The optimiser keeps each value within its limits.', ['The optimiser never takes a value past its limits, in the units the element data shows (radii, thicknesses and decentres in mm, tilts in degrees). A radius limited keeps the sign of its limits: between two of one sign, or one alone on its own side of flat (at least 20: from 20 out to flat; at most -20: from -20 out to flat). Aspheric, freeform, phase and gradient terms, and values each configuration has its own of, take no limits.'], 'rt-lsub'));
  if (WS.limsOpen || Object.keys(L).length) det.open = true;
  det.addEventListener('toggle', () => { if (WS) WS.limsOpen = det.open; });
  return det;
}
/* why a radius's limits can't be kept (two of opposite signs), or null */
function limitBad(P, id, m) {
  if (!m || id[0] !== 'R' || !isFinite(m.lo) || !isFinite(m.hi)) return null;
  return m.lo * m.hi <= 0 ? 'A radius\u2019s two limits must be of one sign: a radius between them would pass through flat' : null;
}
/* a kept value as the element data shows it: 'R:Front.1' as Front R2, a radius from its curvature (flat at none) */
const foundLabel = v => { const m = /^([A-Za-z]\w*):(.*)\.(\d+)$/.exec(v.k); return m ? ((getEl(m[2]) || {}).name || m[2]) + ' ' + (m[1] === 'g' ? 'glass ' + (v.part || '') : m[1] + (+m[3] + 1)) + (v.cfg !== null && v.cfg !== undefined ? ' (configuration ' + (v.cfg + 1) + ')' : '') : v.k === 't:image' ? 'image distance' : v.k; };
const foundVal = (v, x) => v.k[0] === 'R' && !v.part ? (Math.abs(x) < 1e-12 ? 'flat' : wsFmt(1 / x, 5)) : wsFmt(x, 5);
/* the designs kept: those the global search found (the best distinct ones), and any kept by hand; each can be
   put back, its variables' values as they were, the rest of the design as it is now */
function foundCard(asm, P, prob, V, running) {
  const D = designOf(asm), L = D.found || [], wrap = h('div', { class: 'rt-lfound' });
  const keep = h('button', { class: 'rt-btn', type: 'button', disabled: running || !V.length ? '' : null, title: V.length ? 'Keep the design as it is now in this list, to come back to' : 'What is kept is the values marked V: mark some in the element data first',
    onclick: () => edit((PP, a) => { const pr = optProblem(a, PP), VV = optVars(pr), dd = designOf(a), x = optValues(pr);
      keepFound(dd.found || (dd.found = []), { vars: VV.map(v => ({ k: v.k, part: v.part || null, cfg: v.cfg === undefined ? null : v.cfg })), glasses: foundGlasses(PP, VV), x, merit: meritReport(pr).merit, t: Date.now(), by: 'hand' }); return false; }) }, 'Keep this design');
  wrap.append(h('div', { class: 'rt-lrow' }, h('b', null, 'Designs kept'), keep,
    L.length ? h('button', { class: 'rt-link', type: 'button', disabled: running ? '' : null, onclick: () => edit((PP, a) => { delete designOf(a).found; return false; }) }, 'Clear the list') : null));
  if (!L.length) { wrap.append(h('p', { class: 'rt-lsub' }, 'A global search keeps here the ' + FOUND_MAX + ' best distinct designs it reaches, best first, saved with the design: a design a little worse may be easier to make. Keep this design adds the design as it is now.')); return wrap; }
  const now = meritReport(prob).merit, tb = h('tbody');
  L.forEach((f, i) => {
    const same = f.vars.length === V.length && f.vars.every((v, j) => v.k === V[j].k && (v.part || null) === (V[j].part || null)), here = same && foundHere(P, prob, f);
    const vals = f.vars.slice(0, 4).map((v, j) => foundLabel(v) + ' ' + foundVal(v, f.x[j])).join(', ') + (f.vars.length > 4 ? ', \u2026' : '');
    tb.append(h('tr', { class: here ? 'on' : '' }, h('td', null, String(i + 1)), h('td', { class: 'mono' }, wsFmt(f.merit, 5)),
      h('td', null, (f.by === 'hand' ? 'kept by hand' : 'global search') + (f.t ? ', ' + new Date(f.t).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '')),
      h('td', { class: 'rt-lsub' }, vals + (same ? '' : ' (other variables than now)') + (f.glasses && f.glasses.length ? ' · ' + f.glasses.map(g => matLabel(g.m)).join(', ') : '')),
      h('td', null, here ? h('span', { class: 'rt-lsub' }, 'the design now') : h('button', { class: 'rt-link', type: 'button', disabled: running ? '' : null, 'aria-label': 'Use design ' + (i + 1),
        onclick: () => edit((PP, a) => { foundApply(PP, optProblem(a, PP), f, designOf(a)); }) }, 'Use'),
        ' ', h('button', { class: 'rt-link', type: 'button', disabled: running ? '' : null, 'aria-label': 'Remove design ' + (i + 1), onclick: () => edit((PP, a) => { const dd = designOf(a); dd.found = (dd.found || []).filter(g => g !== dd.found[i]); if (!dd.found.length) delete dd.found; return false; }) }, 'Remove'))));
  });
  wrap.append(h('div', { class: 'rt-ltwrap' }, h('table', { class: 'rt-ltable rt-lfoundt' }, h('thead', null, h('tr', null, ...['', 'Merit when kept', 'From', 'Values', ''].map(t => h('th', { scope: 'col' }, t)))), tb)));
  wrap.append(h('p', { class: 'rt-lsub' }, 'The merit now: ' + wsFmt(now, 5) + '. Use puts a design\u2019s values back (Undo takes them out again); its merit is as it was when kept, under the merit function then.'));
  return wrap;
}
function optCard(asm, P) {
  const prob = optProblem(asm, P), V = optVars(prob), O = OPT && OPT.id === asm.id ? OPT : null, running = !!(O && O.running);
  const card = h('div', { class: 'rt-lcard rt-lopt', role: 'tabpanel' });
  const count = q => V.filter(v => v.at.q === q && v.part !== 'vd').length;
  card.append(optNeed());
  card.append(h('p', null, 'Variables: ', h('b', null, String(V.length)), V.length ? ' (radii ' + count('R') + ', thicknesses ' + count('t') + ', conics ' + count('k') + (count('g') ? ', model glasses ' + count('g') + ', each its nd and Vd' : '') + ')' : ' — mark values V in the element data.', substIndices(prob).length ? ' ' + substIndices(prob).length + (substIndices(prob).length === 1 ? ' glass' : ' glasses') + ' marked V to substitute.' : ''));
  if (V.length) card.append(limitsCard(asm, prob, V, running));
  WS.method = WS.method || 'dls';
  const radio = (k, label, t) => h('button', { type: 'button', role: 'radio', class: 'rt-ltab', 'aria-checked': String(WS.method === k), 'aria-selected': String(WS.method === k), title: t, disabled: running ? '' : null, onclick: () => { WS.method = k; renderWs(); } }, label);
  card.append(h('div', { class: 'rt-ltabs', role: 'radiogroup', 'aria-label': 'Method' },
    radio('dls', 'Damped least squares', 'Downhill from where the design is, to the nearest minimum'),
    radio('global', 'Global search', 'Again and again from the best design yet, shaken, keeping what is better: for a better minimum than the nearest'),
    radio('subst', 'Substitute glasses', 'Each glass marked V tried as the catalogue glasses nearest it, the rest optimised again with each, the best kept')));
  if (WS.method === 'subst') {
    const S = WS.subst || (WS.subst = { makers: GLASS_MAKERS.slice(), n: 12 }), nG = substIndices(prob).length;
    const box = mk => { const c = h('input', { type: 'checkbox', disabled: running ? '' : null }); c.checked = S.makers.includes(mk); c.addEventListener('change', () => { S.makers = c.checked ? S.makers.concat([mk]) : S.makers.filter(x => x !== mk); if (!S.makers.length) S.makers = [mk]; renderWs(); }); return h('label', { class: 'rt-check' }, c, mk); };
    const num = h('input', { type: 'text', inputmode: 'numeric', class: 'rt-lnum', value: String(S.n), 'aria-label': 'Candidates for each glass', disabled: running ? '' : null });
    num.addEventListener('change', () => { const v = Math.round(+num.value); S.n = isFinite(v) ? Math.max(1, Math.min(200, v)) : 12; renderWs(); });
    card.append(h('div', { class: 'rt-lsubst' }, h('div', { class: 'rt-lrow', role: 'group', 'aria-label': 'Makers' }, h('span', { class: 'rt-lsub' }, 'From'), ...GLASS_MAKERS.map(box)),
      h('label', { class: 'rt-lrow' }, h('span', { class: 'rt-lsub' }, 'Candidates for each glass, nearest on the glass map'), num),
      helpLine(nG ? nG + (nG === 1 ? ' glass' : ' glasses') + ' marked V to substitute.' : 'Mark a lens’s glass V in the element data to substitute it.', [nG ? nG + (nG === 1 ? ' glass' : ' glasses') + ' marked V to substitute. Each candidate transmits at every wavelength of the design; with each, the rest of the design is optimised again, and the best is kept if it is better than the glass there.' : 'Mark a lens\u2019s glass V in the element data to substitute it.'], 'rt-lsub')));
  }
  card.append(h('div', { class: 'rt-lbar' }, running
    ? stopButton('Stop', () => optStop('Stopped.'))
    : proMark(h('button', { class: 'rt-btn primary', type: 'button', disabled: (WS.method === 'subst' ? substIndices(prob).length : V.length) ? null : '', title: (WS.method === 'subst' ? substIndices(prob).length : V.length) ? null : 'Mark the values it may change first: the V beside each in the element data', onclick: () => optStart(WS.method) }, WS.method === 'subst' ? 'Substitute the glasses' : 'Optimise the design'), WS.method === 'subst' ? 'substitute glasses' : 'optimise a design')));
  // (a run's figures while they are the design's: the merit or the design changed since, by hand or by Undo, and they are not)
  const R = running ? null : meritReport(prob), ran = O && (running || Math.abs(R.merit - O.now) <= 1e-6 * Math.max(Math.abs(O.now), 1e-9));
  const rows = ran ? [['From', { dls: 'Damped least squares', global: 'Global search', subst: 'Substitute glasses' }[O.mode]], ['Merit at the start', wsFmt(O.start, 5)], ['Merit now', wsFmt(O.now, 5) + (O.start > 0 ? ' (' + (100 * (1 - O.now / O.start)).toFixed(1) + '% lower)' : '')],
    O.mode === 'subst' ? ['Glasses tried', String(O.sub.log.reduce((a, l) => a + l.tried.length, 0) + (O.sub.cands ? O.sub.tried.length : 0))] : [O.mode === 'global' ? 'Trials' : 'Cycles', O.mode === 'global' ? O.trials + ' (' + O.better + ' better)' : String(O.cycles)]] : [['Merit now', wsFmt(R.merit, 5) + (R.bounds.share > 0.5 ? ' (' + (100 * R.bounds.share).toFixed(0) + '% of it from ' + R.bounds.broken.length + ' broken boundar' + (R.bounds.broken.length === 1 ? 'y' : 'ies') + ')' : '')]];
  card.append(h('div', { class: 'rt-readout' }, h('dl', null, ...rows.flatMap(([a, b]) => [h('dt', null, a), h('dd', { class: 'mono' }, b)]))));
  if (ran && (O.note || running) || O && /was changed/.test(O.note)) card.append(h('div', { class: 'rt-lnote', role: 'status' }, (running ? (O.mode === 'global' ? 'Searching… it ends after ' + O.maxTrials + ' trials, or when you stop it.' : O.mode === 'subst' ? (O.trying || 'Substituting…') + '…' : 'Optimising…') : O.note)));
  if (ran && O.mode === 'subst' && O.sub.log.length) {
    const tb = h('tbody');
    for (const L of O.sub.log) tb.append(h('tr', null, h('td', null, 'After surface ' + (L.gi + 1)), h('td', null, L.from), h('td', null, L.to || 'kept'), h('td', { class: 'mono' }, wsFmt(L.merit, 5)),
      h('td', { class: 'rt-lsub' }, L.tried.slice(0, 3).map(([k, m]) => k + ' ' + wsFmt(m, 4)).join(', '))));
    card.append(h('div', { class: 'rt-ltwrap' }, h('table', { class: 'rt-ltable rt-lsublog' }, h('thead', null, h('tr', null, ...['Glass', 'Was', 'Now', 'Merit', 'Best tried'].map(t => h('th', { scope: 'col' }, t)))), tb)));
  }
  const models = P.materials.map((m, i) => isModel(m) ? i : -1).filter(i => i >= 0);
  if (models.length) card.append(h('div', { class: 'rt-lbar' }, h('button', { class: 'rt-btn', type: 'button', disabled: running ? '' : null,
    title: 'Each model glass replaced by the catalogue glass nearest it in nd and Vd; optimise again after', onclick: () => {
      const names = [];
      edit((PP, a) => { const dd = designOf(a); for (const i of models) { const m = PP.materials[i], k = nearestGlass(m.nd, m.vd); if (k) { PP.materials[i] = { glass: k }; names.push(k); dd.vars = dd.vars.filter(v => v !== keyAt(PP, 'g', i)); } } });
      toast('Model glasses replaced by ' + names.join(', ') + '. Optimise again to settle the design on them.');
    } }, 'Replace model glasses with the nearest real ones'), h('span', { class: 'rt-lsub' }, models.length + ' model glass' + (models.length === 1 ? '' : 'es'))));
  card.append(h('p', { class: 'rt-lsub' }, 'Runs in the background; the design, and its parts on the bench, change as it goes. Undo takes it back to where it started.'));
  card.append(foundCard(asm, P, prob, V, running));
  return card;
}

/* the solve and pickup chooser, beside a value */
let pop = null;
let popFrom = null;
function closePop() {
  if (!pop) return false;
  const had = pop.contains(document.activeElement);
  pop.remove(); pop = null;
  // (the keyboard goes back to the button it was opened from, not to the top of the page)
  if (had && popFrom && popFrom.isConnected) popFrom.focus({ preventScroll: true });
  popFrom = null;
  return true;
}
function openPop(btn, P, D, key, q, i) {
  closePop();
  const kinds = Object.entries(SOLVE_KINDS).filter(([, K]) => K.on(key));
  const cur = D.solves[key] ? D.solves[key].kind : D.pickups[key] ? 'pick' : 'none';
  const sel = h('select', { 'aria-label': 'Kind' }, h('option', { value: 'none' }, 'None: typed in'), ...kinds.map(([k, K]) => h('option', { value: k }, 'Solve: ' + K.label)), h('option', { value: 'pick' }, 'Pick up from another surface'));
  sel.value = cur;
  const body = h('div', { class: 'rt-lpopb' });
  const ok = h('button', { class: 'rt-btn primary', type: 'button' }, 'Apply');
  const fill = () => {
    body.replaceChildren();
    const k = sel.value;
    if (k === 'hold') {
      // where the image plane stands now, from the first surface: kept there as the gaps before it change
      const now = D.solves[key] && D.solves[key].kind === 'hold' ? D.solves[key].v : trackOf(P);
      const v = h('input', { type: 'text', inputmode: 'decimal', class: 'rt-lnum', value: wsFmt(now, 7), 'aria-label': 'Image plane from the first surface (mm)' });
      body.append(h('p', null, 'The image plane stays this far from the first surface, along the axis, whatever the optimiser or a typed change does to the gaps before it: the image distance takes up the difference. Now ' + wsFmt(trackOf(P), 7) + ' mm.'),
        h('label', null, 'From the first surface (mm)', v));
      ok.onclick = () => { const x = parseNum(v.value); if (x === null) return; apply(dd => { delete dd.pickups[key]; dd.solves[key] = { kind: 'hold', v: x }; dd.vars = dd.vars.filter(z => z !== key); }); };
    } else if (k === 'fno' || k === 'edge') {
      const v = h('input', { type: 'text', inputmode: 'decimal', class: 'rt-lnum', value: wsFmt(D.solves[key] && D.solves[key].kind === k ? D.solves[key].v : SOLVE_KINDS[k].v), 'aria-label': SOLVE_KINDS[k].label });
      body.append(h('label', null, k === 'fno' ? 'F-number' : 'Edge thickness (mm)', v));
      ok.onclick = () => { const x = parseNum(v.value); if (x === null) return; apply(dd => { delete dd.pickups[key]; dd.solves[key] = { kind: k, v: x }; dd.vars = dd.vars.filter(z => z !== key); }); };
    } else if (k === 'pick') {
      const srcs = h('select', { 'aria-label': 'From' });
      for (let j = 0; j < P.surfaces.length; j++) {
        if (j === i || !editable(P, q, j)) continue;
        const kk = keyAt(P, q, j);
        srcs.append(h('option', { value: kk }, (q === 't' && kk === 't:image' ? 'the image distance' : 'surface ' + (j + 1))));
      }
      if (!srcs.options.length) { body.append(h('p', null, 'No other surface has one to pick up.')); ok.onclick = null; return; }
      const p = D.pickups[key] || { scale: q === 'R' ? -1 : 1, off: 0 };
      if (p.from) srcs.value = p.from;
      const sc = h('input', { type: 'text', inputmode: 'decimal', class: 'rt-lnum', value: wsFmt(p.scale), 'aria-label': 'Scale' }), off = h('input', { type: 'text', inputmode: 'decimal', class: 'rt-lnum', value: wsFmt(p.off), 'aria-label': 'Offset' });
      body.append(h('label', null, 'From', srcs), h('label', null, 'Times', sc), h('label', null, 'Plus', off));
      ok.onclick = () => { const s = parseNum(sc.value), o = parseNum(off.value); if (s === null || o === null) return; apply(dd => { delete dd.solves[key]; dd.pickups[key] = { from: srcs.value, scale: s, off: o }; dd.vars = dd.vars.filter(z => z !== key); }); };
    } else {
      body.append(h('p', null, k === 'focus' ? 'The image plane at the paraxial focus of the primary wavelength.' : k === 'spot' ? 'The image plane where the RMS spot is smallest, over every field and wavelength at the weights set in the conditions. It is found again after every change.' : 'The value as typed.'));
      ok.onclick = () => apply(dd => { delete dd.pickups[key]; delete dd.solves[key]; if (k === 'focus' || k === 'spot') { dd.solves[key] = { kind: k }; dd.vars = dd.vars.filter(z => z !== key); } });
    }
  };
  const apply = fn => { closePop(); edit((PP, asm) => { const dd = designOf(asm); fn(dd); }); };
  // below the button, or above it when there is no room below
  let above = null;
  const place = () => { if (!pop) return; const r = btn.getBoundingClientRect();
    // (that side is the one with room for the tallest kind)
    if (above === null) { const at = sel.value; let tall = 0; for (const o of sel.options) { sel.value = o.value; fill(); tall = Math.max(tall, pop.offsetHeight); } sel.value = at; fill(); above = r.bottom + 6 + tall > window.innerHeight - 8 && r.top - 6 - tall >= 8; }
    const ph = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(window.innerWidth - 300, r.left - 120)) + 'px';
    // (on the side it opened on, as long as it fits there: choosing another kind does not move the buttons across the row)
    const under = r.bottom + 6 + ph <= window.innerHeight - 8, over = r.top - 6 - ph >= 8;
    above = above === true && over ? true : above === false && under ? false : !under && over;
    pop.style.top = (above ? r.top - 6 - ph : Math.max(8, Math.min(r.bottom + 6, window.innerHeight - 8 - ph))) + 'px'; };
  sel.addEventListener('change', () => { fill(); place(); });
  fill();
  pop = h('div', { class: 'rt-lpop', role: 'dialog', 'aria-label': 'Solve or pickup' }, sel, body, h('div', { class: 'rt-lrow' }, ok, h('button', { class: 'rt-btn', type: 'button', onclick: closePop }, 'Cancel')));
  pop.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && ok.onclick) { e.preventDefault(); e.stopPropagation(); ok.click(); } });
  popFrom = btn;
  document.getElementById('lensWs').append(pop);
  place();
  sel.focus();
  setTimeout(() => document.addEventListener('pointerdown', function out(e) { if (pop && !pop.contains(e.target)) { closePop(); } if (!pop) document.removeEventListener('pointerdown', out); }), 0);
}

/* ---------- Placing a new design: light for it on the bench ---------- */
export function placeOnBench(asm) {
  const P = designPrescription(asm), F = designFigures(asm, P), c = asm.cond;
  const d = P.dir, a0 = Math.atan2(d[1], d[0]), ep = [P.origin[0] + d[0] * F.epz, P.origin[1] + d[1] * F.epz];
  const back = Math.max(20, 0.5 * F.track), nms = c.waves.map(w => w.nm), pr = primaryNm(c);
  const ref = asmMembers(asm)[0];
  const made = [];
  c.fields.forEach((f, i) => {
    let src;
    if (F.object) {
      // a point on the object, its fan filling the entrance pupil
      const dep = F.object + F.epz, h = f.deg, a1 = Math.atan((F.epd / 2 - h) / dep), a2 = Math.atan((-F.epd / 2 - h) / dep), pp = [-d[1], d[0]];
      const x = P.origin[0] - d[0] * F.object + pp[0] * h, y = P.origin[1] - d[1] * F.object + pp[1] * h;
      src = normElement({ type: 'source', name: 'Object point ' + wsFmt(h, 4) + ' mm', x, y, angle: (a0 + (a1 + a2) / 2) / deg, wavelength: pr, lines: nms.filter(n => n !== pr), width: 0, rays: 9, divergence: (a1 - a2) / deg, bench: asm.bench, ...(ref.z !== undefined ? { z: ref.z } : {}) });
    } else {
      // aimed through the entrance pupil's centre, as wide as the pupil
      const a = a0 + f.deg * deg, x = ep[0] - back * Math.cos(a), y = ep[1] - back * Math.sin(a);
      src = normElement({ type: 'source', name: 'Field ' + wsFmt(f.deg, 4) + '°', x, y, angle: a / deg, wavelength: pr, lines: nms.filter(n => n !== pr), width: F.epd, rays: 9, divergence: 0, bench: asm.bench, ...(ref.z !== undefined ? { z: ref.z } : {}) });
    }
    made.push(src);
  });
  // the image along the axis, folded where the assembly folds it
  const im = asmAxisAt(P, F.S.imageZ), ip = im.p;
  const scr = normElement({ type: 'screen', name: 'Image of ' + asm.name, x: ip[0], y: ip[1], angle: Math.atan2(im.d[1], im.d[0]) / deg + 180, length: Math.max(4, Math.ceil(2.4 * Math.abs(F.imgH) + 2)), bench: asm.bench, ...(ref.z !== undefined ? { z: ref.z } : {}) });
  made.push(scr);
  for (const e of made) project.elements.push(e);
  toast('Placed ' + asm.name + ' with ' + c.fields.length + ' source' + (c.fields.length === 1 ? '' : 's') + (F.object ? ' on its object' : '') + ' and a screen at its image');
  return made;
}
