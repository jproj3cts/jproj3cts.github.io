import { isLedChip } from '../core/led-chip.js';
import { settleLeft } from './motion.js';
import { hooks } from '../core/hooks.js';
import { BEAM_Z } from '../core/constants.js';
import { clamp } from '../../../shared/core/limits.js';
import { TEST_MODE } from '../../../shared/core/runtime.js';
import { fmtHz, fmtLen } from '../core/format.js';
import { hornGeom } from '../core/rf.js';
import { beamAt, envelopeSteps, m2Env } from '../core/beams-hom.js';
import { wavelengthColour } from '../core/colour.js';
import { partTint } from '../core/part-colours.js';
import { deg } from '../core/maths.js';
import { DOVE_RATIO, V, extraSel, project, selectedId, setExtraSel, setSelectedId } from '../state/project.js';
import { JACKETS } from '../core/looks.js';
import { detBox, detHoused } from '../core/det-housing.js';
import { isPdva } from '../core/pd-model.js';
import { isHoused, rotatorOD } from '../core/rotator-housing.js';
import { FIBRE_COLOUR, NET_3D, getEl, heldWhole, holderPost, lightMode, lightOf, selected, srcBody, holderOf } from '../state/elements.js';
import { benchName, curBench, linkPartner, onTab } from '../state/tabs.js';
import { tableEdges } from '../core/bench-size.js';
import { polyVerts, sagFn } from '../core/geometry.js';
import { crystalGeom, elementSurfaces, meshAcross, meshHull, meshRay } from '../core/stl.js';
import { SPEC_L, SPEC_W } from '../parts/spectrometer.js';
import { ccdBody } from '../parts/ccd.js';
import { frame, toLocal, toWorld } from '../core/mask.js';
import { asmCheck, asmWay, asmMembers, assemblies } from '../core/assembly.js';
import { exporting, lastTrace, traceOther, zOf } from '../engines/trace.js';
import { netOnShow, shownLight } from '../engines/steady.js';
import { cycleLight } from '../engines/cycle-light.js';
import { bodyTop, topView } from '../core/topview.js';
import { mirrorSolid, partSolids } from '../core/part-solids.js';
import { drawHalf, drawToolOverlay, labelBoxes, partsLocked, textEdit } from './drawings.js';
import { drag, guides } from './pointer.js';
import { SPLIT_P, fcDepth, fcFit, fcH, fcLen, netPower, pkey, portName, portWorld, portsOf, portsOfOptic, thruPartner } from '../engines/fibre.js';
import { holderKey, holderPieces } from '../core/holders.js';
import { netAccent, netFull } from '../core/net-size.js';
import { cableFoot, cableHits, cableMinds, cableNodes, cableOver, cableRound } from '../core/cable-route.js';
import { PIC } from '../engines/pic.js';
import { ELEC } from '../engines/elec.js';
import { V3D } from './view3d.js';
import { lightSwitchShown, clearOfSwitches } from './light-switch.js';
import { sweepZoomSaid } from './sweeps-window.js';
import { phosphorKick } from './phosphor.js';
import { ELEC_UI } from './elec.js';
import { PART_UI } from './parts/registry.js';
import { updateReadouts } from './readouts.js';
import { renderPanel, sheetShows } from './panel.js';
import { h } from '../../../shared/ui/dom.js';
import { partAssumptions } from './plots.js';
import { popSources } from '../engines/beam-tree.js';
import { closeupOn, setCloseupOn } from '../engines/closeup.js';
import { drawPop, fieldCutShown } from './heavy.js';
import { playing, sweepJob } from './sweeps.js';
import { drawCloseup } from './closeup.js';
import { changed, drawMeasures, drawMinimap, fitView } from './actions.js';
import { checkpoint } from './tabs.js';
import { cssColour } from '../../../shared/io/pdf.js';
import { scheduleSave } from '../io/autosave.js';
import { updateEmpty } from './tours.js';
import { lightBehind, traceLater } from '../page/workers.js';
import { drawScatField, scatterKeepUp } from './scatter.js';
import { asOne, lookOver } from '../engines/one-look.js';

/* ==========================================================================
   Rendering
   ========================================================================== */

export const canvas = document.getElementById('bench');
export let ctx = canvas.getContext('2d');          // a VecCtx for a moment while the layout is exported
export function setCtx(v) { return (ctx = v); }
export const stage = document.getElementById('stage');
export let W = 0, H = 0, DPR = 1;
export function setW(v) { return (W = v); }
export function setH(v) { return (H = v); }
export function setDPR(v) { return (DPR = v); }

/* a part just selected, or several, whose panel is opening beside the bench (ui/panel.js): once the bench has narrowed,
   what was in view and is now under the panel is brought back by the least that shows it, smaller only where the room
   left cannot hold several at their size; the view is as it was once the panel closes, if it was left so; else nothing moves */
let besideId = null, besideView = null;                          // besideView { v, was, now }: as dockView below
export function showBesidePanel(ids) { besideId = ids; }
function besideSeveral(els) {
  const v = V(); let x0 = Infinity, x1 = -Infinity;
  for (const el of els) { const b = worldBox(el), r = bodyOutline(el).length > 2 ? 0 : halfSize(el); x0 = Math.min(x0, b.x0, el.x - r); x1 = Math.max(x1, b.x1, el.x + r); }
  if (sx(x1) + 12 <= W) return;
  const was = viewAt(v), fit = Math.min(1, (W - 24) / ((x1 - x0) * v.scale || 1));
  if (fit < 1) { v.scale = Math.max(0.05, v.scale * fit); v.cx = (x0 + x1) / 2; besideView = { v, was, now: viewAt(v) }; }
  else v.cx += Math.min(sx(x1) + 12 - W, Math.max(0, sx(x0) - 12)) / v.scale;
  requestRender();
}
function besidePanel(el) {
  // the press that picked it is still down: when it is let go (a drag moves the part itself, and then the view stays)
  if (drag) { const { x, y } = el; window.addEventListener('pointerup', () => setTimeout(() => { if (selected() === el && el.x === x && el.y === y) besidePanel(el); }, 0), { once: true }); return; }
  // (one whose outline is a line alone, a link plane: the circle round it)
  const b = worldBox(el), r = bodyOutline(el).length > 2 ? 0 : halfSize(el), x0 = sx(Math.min(b.x0, el.x - r)), x1 = sx(Math.max(b.x1, el.x + r)), by = Math.min(x1 + 12 - W, Math.max(0, x0 - 12));
  const v = V(), was = viewAt(v);
  if (x1 > W && by > 0) { v.cx += by / v.scale; requestRender(); }
  // (the bench narrower, its rail takes another row: with the Sweeps dock under it, up and down too)
  if (!document.getElementById('sweepsDock').hidden) { aboveDock([el]); if (dockView) dockView.now = viewAt(v); }
  // (put back as the panel closes, as for several)
  if (v.cx !== was.cx || v.cy !== was.cy) besideView = { v, was, now: viewAt(v) };
  if (openFit && openFit.v === v && sameView(openFit.now, was)) openFit.now = viewAt(v);
}
/* the Sweeps dock about to open under the bench, or to grow (ui/sweeps-window.js): once the bench has given up the room,
   those of these parts that were in sight and are now under the dock are brought back by the least that shows them,
   smaller only where what is left of the bench cannot hold them at their size; while a sweep plays, nothing moves.
   'closing': the dock giving the room back, the bench moved or made smaller for it is as it was, if it was left so; 'back':
   the same, but a bench opened with the dock out is not fitted again */
let aboveIds = null, dockView = null;                            // { v, was, now }: the view before it was made smaller, and since
export function showAboveDock(ids) { aboveIds = ids; }
const viewAt = v => ({ cx: v.cx, cy: v.cy, scale: v.scale }), sameView = (a, b) => a.cx === b.cx && a.cy === b.cy && a.scale === b.scale;
function aboveDock(els, dock) {
  if (!els.length || playing.size || sweepJob) return;
  const v = V(), rail = document.getElementById('rail'), top = (rail && !rail.hidden ? rail.offsetHeight : 0) + 8, foot = H - 44;      // under the rail, over the tabs
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const el of els) {
    const b = worldBox(el), r = bodyOutline(el).length > 2 ? 0 : halfSize(el);
    x0 = Math.min(x0, b.x0, el.x - r); x1 = Math.max(x1, b.x1, el.x + r); y0 = Math.min(y0, b.y0, el.y - r); y1 = Math.max(y1, b.y1, el.y + r);
  }
  if (dock && sy(y0) <= foot) return;                            // in sight already
  const was = viewAt(v), fit = Math.min(1, Math.max(60, foot - top) / ((y1 - y0) * v.scale || 1), (W - 24) / ((x1 - x0) * v.scale || 1));
  if (fit < 1) {                                                 // about their middle, which stays where it was across the screen
    const mx = (x0 + x1) / 2, at = sx(mx);
    v.scale = Math.max(0.05, v.scale * fit); v.cx = mx - (at - W / 2) / v.scale;
    if (!dockView) dockView = { v, was, now: null };
  }
  const by = Math.min(sy(y1) - top, Math.max(0, sy(y0) - foot));
  if (by) v.cy -= by / v.scale;
  const over = Math.max(sx(x1) + 12 - W, 0) || Math.min(sx(x0) - 12, 0);
  if (over && fit < 1) v.cx += over / v.scale;
  // (moved without being made smaller: put back all the same as the dock closes, if the view is left so)
  if (!dockView && (v.cx !== was.cx || v.cy !== was.cy)) dockView = { v, was, now: null };
  // clear of the minimap, in the corner over the tabs, where there is room beside it
  const mini = document.getElementById('minimap'), mr = mini && !mini.hidden ? mini.getBoundingClientRect() : null, s = stage.getBoundingClientRect();
  if (mr && by) { const l = sx(x1) + 12 - (mr.left - s.left); if (l > 0 && sy(y0) > mr.top - s.top && sx(x0) - l >= 12) v.cx += l / v.scale; }
}
/* a part being dragged in from its list (ui/rail.js), drawn where it would land; not on the bench till it is let go */
let ghosts = [];
export function showGhosts(els) { if (!els.length && !ghosts.length) return; ghosts = els; V3D.carry3(els); requestRender(); }
/* a bench fitted as it was opened, above the Sweeps dock: fitted again to all of the bench once the dock shuts (or folds), as
   long as nobody has moved the view (now: as it was fitted, and as a panel's coming or going has moved it since) */
let openFit = null;
export function openedFit() { fitView(); openFit = document.getElementById('sweepsDock').hidden ? null : { v: V(), now: viewAt(V()) }; }
let benchMid = 0, benchMidY = 0, benchMidView = null, benchMidOf = null;   // where the bench's middle was on the page, and the view it showed (and of which project), for resize
/* going from one tab's view to another's: each keeps where the bench's middle was as it was left, and one come back to with
   a panel shut or open since (its part is chosen no more) moves as it would have on the screen */
const viewMids = new WeakMap();
export function tabView(from, to) {
  if (from === to) return;
  // (one moved to show a part beside its panel: that panel goes with it)
  if (besideView && besideView.v === from && sameView(besideView.now, from)) Object.assign(from, besideView.was);
  besideView = null;
  viewMids.set(from, [benchMid, benchMidY]);
  const at = viewMids.get(to);
  if (!at) return;
  const dx = (benchMid - at[0]) / to.scale, dy = -(benchMidY - at[1]) / to.scale;
  to.cx += dx; to.cy += dy; benchMidView = to;
  if (dx || dy) V3D.slid(to, dx, dy);
}
export function resize() {
  const r = stage.getBoundingClientRect();
  DPR = window.devicePixelRatio || 1;
  // the bench grown or narrowed (a side panel opened or closed on either side, the Sweeps dock opened, closed or
  // dragged under it, the window resized): what is drawn stays where it was on the screen, at its scale, the view
  // moved by as much as the bench's middle moved, across and up or down
  // (only a view already on the screen: one just opened, a file or a link, keeps the place it was saved with)
  const mid = r.left + r.width / 2, midY = r.top + r.height / 2;
  let v = null; try { v = V(); } catch (err) { /* no bench yet */ }
  // (a file just opened and not drawn yet, a panel opening beside it already: its view is the one with the panel shut, as
  // it is kept (viewShut), and is moved for the panel as any other; left as it was, it was kept half a panel out)
  if (v && v !== benchMidView && project !== benchMidOf && r.width < W && Math.abs(benchMid - shutMid()) < 1) benchMidView = v;
  const smaller = dockView && dockView.v === v && ['cx', 'cy', 'scale'].every(k => dockView.now[k] === v[k]) ? dockView : dockView = null;
  const under = Array.isArray(aboveIds) && !V3D.active() && r.height < H && v === benchMidView ? aboveIds.map(getEl).filter(e => e && onTab(e) && sx(e.x) >= 0 && sx(e.x) <= W && sy(e.y) >= 0 && sy(e.y) <= H) : [];
  const closing = aboveIds === 'closing' || aboveIds === 'back', refit = aboveIds === 'closing';
  if (openFit && !(openFit.v === v && sameView(openFit.now, v))) openFit = null;
  aboveIds = null;
  const beside = besideId && !V3D.active() ? besideId.map(getEl).filter(e => e && onTab(e)) : [], several = beside.length > 1 && r.width < W && v === benchMidView && beside.length === selection().length ? beside.filter(e => sx(e.x) >= 0 && sx(e.x) <= W) : [];
  const wider = besideView && besideView.v === v && r.width > W && ['cx', 'cy', 'scale'].every(k => besideView.now[k] === v[k]) ? besideView : null;
  if (r.width !== W) besideView = null;
  const el = beside.length === 1 ? beside[0] : null, inView = !!el && el === selected() && el.type !== 'draw' && onTab(el) && r.width < W && v === benchMidView && sx(el.x) >= 0 && sx(el.x) <= W;
  besideId = null;
  if (W > 0 && H > 0 && r.width > 0 && r.height > 0 && v && v === benchMidView && v.scale > 0) {
    if (mid !== benchMid) v.cx += (mid - benchMid) / v.scale;
    if (midY !== benchMidY) v.cy -= (midY - benchMidY) / v.scale;
    V3D.slid(v, (mid - benchMid) / v.scale, -(midY - benchMidY) / v.scale);
    if (wider) Object.assign(v, wider.was, { cx: wider.was.cx + (mid - benchMid) / wider.was.scale });
    if (smaller) { smaller.was.cx += (mid - benchMid) / smaller.was.scale; smaller.was.cy -= (midY - benchMidY) / smaller.was.scale; }
  }
  if (closing) { if (smaller) Object.assign(v, smaller.was); dockView = null; }
  benchMid = mid; benchMidY = midY; benchMidView = v; benchMidOf = project;
  const was = W;
  W = r.width; H = r.height;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  resizedSinceDraw = true;
  if (inView) besidePanel(el);
  else if (several.length) besideSeveral(several);
  aboveDock(under, true);
  if (dockView) dockView.now = viewAt(v);
  if (openFit) { if (refit) fitView(); if (document.getElementById('sweepsDock').hidden) openFit = null; else openFit.now = viewAt(v); }
  // a window narrowed until none of the bench's parts is left in it (a wide window made a phone's width): the bench is
  // fitted to what there is now, and on a phone the part chosen is brought out from under its sheet
  if (was > 0 && W > 0 && W < was && v) {
    const els = project.elements.filter(onTab);
    if (els.length && !els.some(e => { const x = sx(e.x), y = sy(e.y); return x >= 0 && x <= W && y >= 0 && y <= H; })) {
      fitView(true);
      const one = selected();
      if (one) sheetShows(one);
    }
  }
  requestRender();
}
/* where the bench's middle is across the page with the side panel shut */
function shutMid() {
  const s = stage.getBoundingClientRect(), col = document.getElementById('stageCol').getBoundingClientRect(), all = document.querySelector('.rt-grid').getBoundingClientRect();
  return s.left + s.width / 2 + Math.max(0, all.right - col.right) / 2;
}
/* the view as it will be with the side panel and the Sweeps dock shut, as they are when a bench is opened: the one a bench
   is kept with. (Kept as it is beside a panel, it came back moved by half the panel's width, at every reload) */
export function viewShut() {
  const v = V(), s = stage.getBoundingClientRect(), col = document.getElementById('stageCol').getBoundingClientRect(), all = document.querySelector('.rt-grid').getBoundingClientRect();
  if (!s.width) return viewAt(v);
  const at = [besideView, dockView].find(x => x && x.now && x.v === v && ['cx', 'cy', 'scale'].every(k => x.now[k] === v[k])), was = at ? at.was : v;
  return { cx: was.cx + Math.max(0, all.right - col.right) / 2 / was.scale, cy: was.cy - Math.max(0, col.bottom - s.bottom) / 2 / was.scale, scale: was.scale };
}
/* the tool is the whole window; the page itself does not scroll */

export const sx = x => W / 2 + (x - V().cx) * V().scale;
export const sy = y => H / 2 - (y - V().cy) * V().scale;
export const wx = px => V().cx + (px - W / 2) / V().scale;
export const wy = py => V().cy - (py - H / 2) / V().scale;

let renderQueued = false, renderDue = false;
export function requestRender() {
  renderDue = true;
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; if (!renderDue) return; renderDue = false; if (project && roomChanged()) resize(); renderDue = false; render(); });
}
/* A press answered before a slow drawing (SP-87): what the press changed on the page (a bar gone, a window out, a word)
   is painted in the press's own frame, and the bench, 2D and 3D, is drawn in the frame after; a sweep playing waits it
   out too. then: work of the press's own, done once that is painted. (The tests have it all at once.) */
let answers = 0;
export const answering = () => answers > 0;
export function answerFirst(then) {
  if (TEST_MODE) { if (then) then(); return; }
  answers++;
  let gone = false;
  const go = () => { if (gone) return; gone = true; clearTimeout(late); answers--; try { if (then) then(); } finally { requestRender(); } };
  const late = setTimeout(go, 250);                    // (a tab in the background paints nothing)
  requestAnimationFrame(() => setTimeout(go, 0));
}
/* drawn in the frame it is called from (a sweep's step: its panels, readings and bench together), and not again for a
   drawing already asked for */
export function renderNow() {
  if (project && roomChanged()) resize();
  renderDue = false; render();
}
/* The bench's room changed (a panel opened or closed, the Sweeps dock dragged, the window resized): the canvas is
   cleared as its size changes, so it is drawn again there and then. Drawn in the next frame, as it was, the whole bench
   went blank for one. Seen before a frame that is to be drawn (requestRender), or after its layout (the observer). */
function roomChanged() {
  const r = stage.getBoundingClientRect();
  return r.width !== W || r.height !== H;
}
function resized() {
  if (!project) { resize(); return; }
  if (!roomChanged()) return;
  resize(); renderDue = false; render();
}

/* ---------- The theme ----------
   The bench is warm paper (Light, the default) or the dark anodised breadboard (Dark, where the whole
   page goes dark: style.css's tokens under [data-rt-theme="dark"], and inkA / plotPaper / greyInk for
   what the page draws itself), or as the computer is set (Display › Theme): the viewer's own choice, kept in this browser, never the bench's
   (a colour an older file was saved with is not used). On the light bench the words (names, the
   scale, captions) are drawn dark and the light is laid on in clear colours rather than glowing (white light grey: whiteRuns), so beams stand
   out as they do on the dark. Exports (PNG, SVG, PDF) come out in the theme they were made in. */
const BENCH_DEFAULT = '#2c3439', BENCH_PAPER = '#f6f4ef';
const THEME_KEY = 'jekray-theme';
// Dark to start with (the tests keep Light, the page they check was made in it); Light or the computer's way once chosen
const THEME_START = TEST_MODE ? 'light' : 'dark';
const themeOk = v => (v === 'dark' || v === 'light' || v === 'system' ? v : THEME_START);
export let themePref = (() => { try { return themeOk(localStorage.getItem(THEME_KEY)); } catch (err) { return THEME_START; } })();
const sysDark = () => { try { return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches; } catch (err) { return false; } };
export const themeDark = () => themePref === 'dark' || (themePref === 'system' && sysDark());
const hexRgb = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16));
const benchStyle = () => (project && project.style) || {};
/* A figure being drawn (io/figure.js): plain (no bench colour or holes; the paper white), its labels at a size,
   in a font, or none, its light in black (mono), its parts in black lines and white fills (partsBw: see tinted),
   no scale bar or credit of the bench's own */
export let figure = null;
export function setFigure(f) { return (figure = f); }
export const benchBg = () => figure && figure.bg ? figure.bg : themeDark() ? BENCH_DEFAULT : BENCH_PAPER;
const paperHex = () => figure && figure.bg || BENCH_PAPER;
// the page's own pictures (plots, the designers' charts) in the theme: their ink at an opacity, their paper, and greys
export const inkA = a => themeDark() ? 'rgba(231,227,219,' + a + ')' : 'rgba(0,0,0,' + a + ')';
export const plotPaper = () => themeDark() ? '#242a2e' : '#fff';
export const greyInk = c => !themeDark() ? c : ({ '#222': '#e7e3db', '#555': '#a29d95', '#888': '#77736d' })[c] || c;
export function setTheme(v) {
  themePref = themeOk(v);
  try { if (themePref === THEME_START) localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, themePref); } catch (err) { /* not kept: fine */ }
  themeShown();
}
// the page in the theme: its colours (style.css, under [data-rt-theme]), the menu's tick, the bench and the 3D view drawn again
export function themeShown() {
  if (typeof document === 'undefined' || !document.documentElement) return;
  document.documentElement.dataset.rtTheme = themeDark() ? 'dark' : 'light';
  for (const k in cssCache) delete cssCache[k];       // the page's colours read afresh
  benchStyleShown();
  try { renderPanel(); } catch (err) { /* the panel is not made yet */ }   // its plots and readouts, drawn in the theme's ink
  document.dispatchEvent(new Event('rt-theme'));     // the coating and lens workspaces drawn again
  requestRender();
}
// what fn draws, drawn as on the light page (a graph for a report), the page itself left as it is
export function onPaper(fn) {
  const was = themePref, root = document.documentElement.dataset, clear = () => { for (const k in cssCache) delete cssCache[k]; };
  try { themePref = 'light'; root.rtTheme = 'light'; clear(); return fn(); } finally { themePref = was; root.rtTheme = themeDark() ? 'dark' : 'light'; clear(); }
}
export const benchHoles = () => benchStyle().holes !== false;
const srgbLin = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
export function benchLight(bg = benchBg()) {
  const [r, g, b] = hexRgb(bg).map(srgbLin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.25;
}
// while a light bench is drawn
export let lightLayer = false;
// the light glowing (added) over the dark bench, and laid on over paper: never multiplied, as colours
// multiplied go to black where they cross (blue over yellow, white light's every colour on one line)
export const glowOp = () => lightLayer ? 'source-over' : 'lighter';
export const glowA = a => lightLayer ? Math.min(1, a * 1.25) : a;
// light with no colour of its own (white light where its colours run together, a grey), on paper
export const PAPER_WHITE_LIGHT = 'rgb(128,120,110)';
// a colour at a strength t (0 to 1) as a solid tint on the paper
const tintMemo = new Map();
function paperTint(c, t) {
  const k = c + '|' + t.toFixed(3) + '|' + paperHex();
  if (tintMemo.has(k)) return tintMemo.get(k);
  const q = cssColour(c), P = hexRgb(paperHex()), a = Math.min(1, t) * (q.a === undefined ? 1 : q.a);
  const out = 'rgb(' + [q.r, q.g, q.b].map((v, i) => Math.round(P[i] + (v - P[i]) * a)).join(',') + ')';
  tintMemo.set(k, out);
  return out;
}
// the light's colour on paper: its hue kept and made vivid (saturation raised), at a mid tone; yellows
// and greens, bright for their lightness, a little deeper still; a grey, the warm grey above
const inkMemo2 = new Map();
export function lightInk(c) {
  if (!lightLayer || typeof c !== 'string') return c;
  if (figure && figure.mono) { const m = cssColour(figure.mono); return 'rgba(' + m.r + ',' + m.g + ',' + m.b + ',' + cssColour(c).a + ')'; }     // a figure's light in one ink
  if (inkMemo2.has(c)) return inkMemo2.get(c);
  const q = cssColour(c), r = q.r / 255, g = q.g / 255, b = q.b / 255, hi = Math.max(r, g, b), lo = Math.min(r, g, b);
  const l = (hi + lo) / 2, d = hi - lo, sat0 = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let out;
  if (sat0 < 0.15) out = PAPER_WHITE_LIGHT.replace('rgb(', 'rgba(').replace(')', ',' + q.a + ')');
  else {
    let hh = hi === r ? ((g - b) / d) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hh = (hh + 6) % 6;
    const sat = Math.max(sat0, 0.9), L = hh >= 0.75 && hh <= 2.85 ? 0.4 : Math.min(l, 0.5);   // 45° to 170°: the yellows and greens
    const C = (1 - Math.abs(2 * L - 1)) * sat, X = C * (1 - Math.abs(hh % 2 - 1)), m = L - C / 2;
    const [R, G, B] = hh < 1 ? [C, X, 0] : hh < 2 ? [X, C, 0] : hh < 3 ? [0, C, X] : hh < 4 ? [0, X, C] : hh < 5 ? [X, 0, C] : [C, 0, X];
    out = 'rgba(' + [R, G, B].map(v => Math.round((v + m) * 255)).join(',') + ',' + q.a + ')';
  }
  inkMemo2.set(c, out);
  return out;
}
// what is selected is picked out in white on the dark bench, and in near-black on a light one
export const selInk = (a = 1) => lightLayer ? (a === 1 ? '#1b2328' : 'rgba(27,35,40,' + a + ')') : (a === 1 ? '#ffffff' : 'rgba(255,255,255,' + a + ')');
// while the bench itself is drawn, or a part's symbol as the bench would draw it (asOnBench)
let inBench = false;
// a part's dark body keeps its colour on the dark bench and is washed light on paper; an open port is the bench's colour
export const bodyFill = c => inBench && lightLayer ? paperBody(c) : c;
// on paper, a part's dark body is a light wash of its colour, so the part reads as a solid without a black block
const bodyMemo = new Map();
function paperBody(c) {
  if (typeof c !== 'string') return c;
  const k = c + '|' + paperHex();
  if (bodyMemo.has(k)) return bodyMemo.get(k);
  const q = cssColour(c), P = hexRgb(paperHex()), t = 0.16;
  const out = 'rgba(' + [q.r, q.g, q.b].map((v, i) => Math.round(P[i] + (v - P[i]) * t)).join(',') + ',' + q.a + ')';
  bodyMemo.set(k, out);
  return out;
}
export const portFill = () => inBench ? benchBg() : '#1b2327';
// mirrors' metal, a darker grey on a light bench so it shows
export const metal = (a = 1) => lightLayer ? 'rgba(98,109,117,' + a + ')' : 'rgba(216,222,227,' + a + ')';
// the words on a light bench: light greys go dark, light colours deeper; a colour stays its hue
const inkMemo = new Map();
function textInk(style) {
  if (typeof style !== 'string') return style;
  if (inkMemo.has(style)) return inkMemo.get(style);
  const c = cssColour(style), hi = Math.max(c.r, c.g, c.b), lo = Math.min(c.r, c.g, c.b);
  let out = style;
  if (hi - lo < 48 && hi > 120) out = 'rgba(' + [255 - c.r, 255 - c.g, 255 - c.b].map(v => Math.round(v * 0.85)).join(',') + ',' + Math.min(1, c.a * 1.25) + ')';
  else if (hi > 150) out = 'rgba(' + [c.r, c.g, c.b].map(v => Math.round(v * 0.58)).join(',') + ',' + Math.min(1, c.a * 1.2) + ')';
  inkMemo.set(style, out);
  return out;
}
function inkedText(t, x, y, w) {
  const keep = this.fillStyle;
  this.fillStyle = textInk(keep);
  const proto = Object.getPrototypeOf(this);
  if (w === undefined) proto.fillText.call(this, t, x, y); else proto.fillText.call(this, t, x, y, w);
  this.fillStyle = keep;
}
// The Display menu's theme and holes, and the bench's own background, as the project has them
export function benchStyleShown() {
  const menu = document.getElementById('themeMenu');
  if (!menu) return;
  const pick = v => setTheme(v);
  menu.replaceChildren(...[['light', 'Light', BENCH_PAPER], ['dark', 'Dark', BENCH_DEFAULT], ['system', 'As the computer is set', null]].map(([v, name, c]) =>
    h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': v === themePref ? 'true' : 'false', 'data-theme': v, onclick: () => pick(v) },
      h('span', { class: 'rt-swatch' + (c ? '' : ' auto'), style: c ? 'background:' + c : null }), name, v === themePref ? h('span', { class: 'k' }, '✓') : null)),
    h('span', { class: 'rt-menunote' }, 'Yours, kept in this browser: a bench opens in your theme, whoever made it. Exported pictures come out in it too.'));
  document.getElementById('btnHoles').setAttribute('aria-checked', benchHoles() ? 'true' : 'false');
  const nh = document.getElementById('btnNames'); if (nh) nh.setAttribute('aria-checked', project && project.labelHide ? 'false' : 'true');
  const nf = document.getElementById('btnNamesFixed'); if (nf) nf.setAttribute('aria-checked', project && project.labelFixed ? 'true' : 'false');
  stage.style.background = benchBg();
}
/* a part's symbol as the bench draws it, in its own frame (x along it, y across, mm), on a canvas hx by hy mm either
   side of its centre at ppm pixels a millimetre: the top of a fibre component's, a circuit part's or a chip's body in
   the 3D view. Drawn as another part (its id changed), so a selection's outline is not in it */
export function symbolCanvas(el, hx, hy, ppm) {
  const w = Math.max(8, Math.min(1024, Math.round(2 * hx * ppm))), hh = Math.max(8, Math.min(1024, Math.round(2 * hy * ppm)));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
  const c = cv.getContext('2d'); c.fillStyle = benchBg(); c.fillRect(0, 0, w, hh);
  const keep = { ctx, W, H, DPR, view: project.view };
  try {
    ctx = c; W = w; H = hh; DPR = 1; project.view = { cx: 0, cy: 0, scale: Math.min(w / (2 * hx), hh / (2 * hy)) };
    asOnBench(() => draw(Object.assign({}, el, { id: el.id + '~3d', x: 0, y: 0, angle: 0 })));
  } catch (err) { /* a symbol that cannot be drawn alone: the body plain */ } finally { ctx = keep.ctx; W = keep.W; H = keep.H; DPR = keep.DPR; project.view = keep.view; }
  return cv;
}
// a part drawn off the bench (its symbol in the rail or the picker), in the ink the bench draws it in
export function asOnBench(fn) {
  const keepL = lightLayer, keepB = inBench, c = ctx;
  lightLayer = benchLight(); inBench = true;
  if (lightLayer) c.fillText = inkedText;
  try { return fn(); } finally { if (c.fillText === inkedText) delete c.fillText; lightLayer = keepL; inBench = keepB; }
}
/* the edge of a table of a set size, and what is off it shaded: its corners rounded, as in 3D */
function drawTable(t, light) {
  const X = sx(t.x0), Y = sy(t.y1), w = sx(t.x1) - X, h = sy(t.y0) - Y, r = 12 * V().scale;
  ctx.save();
  const edge = () => { if (ctx.roundRect) ctx.roundRect(X, Y, w, h, r); else ctx.rect(X, Y, w, h); };
  // (the four sides of it, one beside another: an exported picture's fill has no rule for a hole)
  const a = Math.max(0, Math.min(W, X)), b = Math.max(a, Math.min(W, X + w)), c = Math.max(0, Math.min(H, Y)), d = Math.max(c, Math.min(H, Y + h));
  ctx.fillStyle = light ? 'rgba(70,55,30,0.11)' : 'rgba(0,0,0,0.3)';
  for (const [x, y, u, v] of [[0, 0, W, c], [0, d, W, H - d], [0, c, a, d - c], [b, c, W - b, d - c]]) if (u > 0 && v > 0) ctx.fillRect(x, y, u, v);
  ctx.beginPath(); edge();
  ctx.strokeStyle = light ? 'rgba(80,65,40,0.45)' : 'rgba(170,190,200,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
}
function drawBench() {
  if (figure && figure.plain) return;                 // a figure's paper is its own (io/figure.js)
  const light = benchLight();
  ctx.fillStyle = benchBg();
  ctx.fillRect(0, 0, W, H);
  const table = curBench().table ? tableEdges(curBench().table) : null;
  if (table) drawTable(table, light);
  if (!benchHoles()) return;
  // 25 mm hole grid, like an M6 breadboard; finer grid when zoomed in
  const pitch = 25;
  const T = table || { x0: -Infinity, x1: Infinity, y0: -Infinity, y1: Infinity };      // (a table of a set size has holes in it alone)
  const x0 = Math.max(Math.floor(wx(0) / pitch) * pitch, T.x0 + pitch / 2), x1 = Math.min(wx(W), T.x1);
  const y0 = Math.max(Math.floor(wy(H) / pitch) * pitch, T.y0 + pitch / 2), y1 = Math.min(wy(0), T.y1);
  const px = pitch * V().scale;
  if (px > 6) {
    if (px > 90) {
      ctx.strokeStyle = light ? 'rgba(0,0,0,0.045)' : 'rgba(255,255,255,0.035)';
      ctx.lineWidth = 1;
      const sub = px > 400 ? niceStep(40 / V().scale) : 5;
      ctx.beginPath();
      for (let x = Math.floor(wx(0) / sub) * sub; x <= x1; x += sub) { const X = Math.round(sx(x)) + 0.5; ctx.moveTo(X, 0); ctx.lineTo(X, H); }
      for (let y = Math.floor(wy(H) / sub) * sub; y <= y1; y += sub) { const Y = Math.round(sy(y)) + 0.5; ctx.moveTo(0, Y); ctx.lineTo(W, Y); }
      ctx.stroke();
    }
    // the holes: darker anodising on the dark bench, a faint warm grey (smaller) on paper
    ctx.fillStyle = light ? 'rgba(95,75,45,0.11)' : '#424d55';
    const r = Math.min(light ? 3.5 : 5, Math.max(1, (light ? 2.2 : 3) * V().scale));
    for (let x = x0; x <= x1; x += pitch) {
      for (let y = y0; y <= y1; y += pitch) {
        ctx.beginPath(); ctx.arc(sx(x), sy(y), r, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

/* Clipping to a margin round the view, so nothing drawn has coordinates of millions of
   pixels, where the canvas loses its sub-pixel precision */
const CLIP_M = 64;
function clipSeg(x1, y1, x2, y2) {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  const edges = [[-dx, x1 + CLIP_M], [dx, W + CLIP_M - x1], [-dy, y1 + CLIP_M], [dy, H + CLIP_M - y1]];
  for (const [p, q] of edges) {
    if (p === 0) { if (q < 0) return null; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
    else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
}
function clipPoly(P) {                    // Sutherland-Hodgman against the same margin
  const planes = [[p => p[0] >= -CLIP_M, (a, b) => (-CLIP_M - a[0]) / (b[0] - a[0])], [p => p[0] <= W + CLIP_M, (a, b) => (W + CLIP_M - a[0]) / (b[0] - a[0])],
    [p => p[1] >= -CLIP_M, (a, b) => (-CLIP_M - a[1]) / (b[1] - a[1])], [p => p[1] <= H + CLIP_M, (a, b) => (H + CLIP_M - a[1]) / (b[1] - a[1])]];
  let out = P;
  for (const [inside, cut] of planes) {
    const inp = out; out = [];
    for (let i = 0; i < inp.length; i++) {
      const a = inp[i], b = inp[(i + 1) % inp.length], ia = inside(a), ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) { const t = cut(a, b); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
    }
    if (!out.length) break;
  }
  return out;
}
/* a made-to-order lens's flange, side on: a ring from the rim at a out by its width, thick along
   the axis about x0, with its bolt circle marked */
export function drawMount(f, x0, a, m, sel) {
  if (!m || m.kind !== 'flange') return;
  const t = m.thick / 2, ink = lightLayer ? '143,143,136' : '242,242,236';
  for (const s of [1, -1]) {
    pathLocal(f, [[x0 - t, s * a], [x0 + t, s * a], [x0 + t, s * (a + m.width)], [x0 - t, s * (a + m.width)]], true);
    ctx.fillStyle = 'rgba(' + ink + ',0.32)'; ctx.fill();
    ctx.strokeStyle = sel ? selInk() : 'rgb(' + ink + ')'; ctx.lineWidth = sel ? 2 : 1.2; ctx.stroke();
    if (m.holes) {
      const yc = s * (a + m.width / 2), hr = m.hole / 2;
      pathLocal(f, [[x0 - t, yc - hr], [x0 + t, yc - hr], [x0 + t, yc + hr], [x0 - t, yc + hr]], true);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
    }
  }
}
export function pathLocal(f, pts, close) {
  ctx.beginPath();
  const S = pts.map(p => { const [x, y] = toWorld(f, p[0], p[1]); return [sx(x), sy(y)]; });
  if (close) {
    const C = clipPoly(S);
    C.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    if (C.length) ctx.closePath();
    return;
  }
  let open = false;
  for (let i = 1; i < S.length; i++) {
    const c = clipSeg(S[i - 1][0], S[i - 1][1], S[i][0], S[i][1]);
    if (!c) { open = false; continue; }
    if (!open) ctx.moveTo(c[0], c[1]);
    ctx.lineTo(c[2], c[3]);
    open = c[2] === S[i][0] && c[3] === S[i][1];
  }
}
export function surfPoints(s, n = 48, reverse = false, f = null) {
  const ys = [];
  for (let i = 0; i <= n; i++) ys.push(s.semi * (2 * i / n - 1));
  if (f && V().scale > 400) {
    // the stretch of the surface inside the view, sampled finely
    const vs = [[0, 0], [W, 0], [0, H], [W, H]].map(([X, Y]) => toLocal(f, wx(X), wy(Y))[1]);
    const lo = Math.max(-s.semi, Math.min(...vs)), hi = Math.min(s.semi, Math.max(...vs));
    if (hi > lo) for (let i = 0; i <= 200; i++) ys.push(lo + (hi - lo) * i / 200);
    ys.sort((a, b) => a - b);
  }
  // a zoned face: a point either side of each step, so its walls are drawn sheer
  if (s.zone) { for (const r of s.zone.steps) for (const sg of [1, -1]) ys.push(sg * (r - 1e-6), sg * (r + 1e-6)); ys.sort((a, b) => a - b); }
  if (reverse) ys.reverse();
  return ys.map(y => [s.z + sagFn(s, y), y]);
}

/* a feed horn from above: its flare from the waveguide to the aperture (on the part's place, facing
   the way it sends or takes light), in the RF palette's amber, and the aperture in the beam's colour */
/* A horn's shape in its own frame (x along its beam, the aperture at 0, the rest behind). The
   flare is the cone whose slant length L runs from the apex to the aperture's rim, so its
   half-angle is asin(a / L); it narrows to the waveguide, sized for the one mode at its
   frequency (a circular guide's TE11 cuts off at 3.41 r and TM01 at 2.61 r, so r = 0.36 lambda
   carries TE11 alone; a diagonal horn's square guide the same), then two wavelengths of guide
   and a flange. A corrugated horn's wall is grooved a quarter-wave deep, three grooves to the
   wavelength. A diagonal horn is square across (a its half-side). The upper half's outline,
   and a corrugated horn's grooved inner wall from the aperture back to the throat. */
export function hornShape(el) {
  const { kind } = el.mmw, { a, lam, tanA, rg, Lf, xb, rFl, back } = hornGeom(el);
  const corr = kind === 'corrugated', D = corr ? lam / 4 : 0, wall = corr ? Math.max(0.04 * a, 0.3) : 0, rAt = x => a + x * tanA;
  const upper = [[0, a + D + wall], [-Lf, rg + D + wall], ...(corr ? [[-Lf, rg]] : []), [xb, rg], [xb, Math.max(rFl, rg + D + wall)], [back, Math.max(rFl, rg + D + wall)]];
  let grooves = null;
  if (corr) {
    const p = Math.max(lam / 3, Lf / 120);
    grooves = [[0, a]];
    for (let x = 0; x - p > -Lf + 1e-9; x -= p) {
      const m = x - p / 2, e = x - p;
      grooves.push([m, rAt(m)], [m, rAt(m) + D], [e, rAt(e) + D], [e, rAt(e)]);
    }
    grooves.push([-Lf, rg]);
  }
  return { a, lam, Lf, rg, xb, rFl, back, corr, D, wall, square: kind === 'diagonal', upper, grooves,
    outline: [...upper, ...upper.slice().reverse().map(([x, y]) => [x, -y])] };
}
export function drawHorn(el, sel) {
  const f = frame(el), H = hornShape(el), s = V().scale;
  pathLocal(f, H.outline, true);
  ctx.fillStyle = bodyFill('#4a3a1c'); ctx.fill();
  ctx.strokeStyle = sel ? selInk() : '#ffb347'; ctx.lineWidth = sel ? 2.2 : 1.5; ctx.stroke();
  // the bore: the flare's inner wall, grooved in a corrugated horn (when the grooves can be seen)
  const bore = H.grooves && H.lam / 3 * s >= 3 ? H.grooves : [[0, H.a], [-H.Lf, H.rg]];
  for (const sg of [1, -1]) { pathLocal(f, bore.map(([x, y]) => [x, sg * y])); ctx.strokeStyle = sel ? selInk() : 'rgba(255,179,71,0.75)'; ctx.lineWidth = 1; ctx.stroke(); }
  pathLocal(f, [[0, -H.a], [0, H.a]]);
  ctx.strokeStyle = el.type === 'source' ? el.colour : '#7ee0a1'; ctx.lineWidth = 3; ctx.stroke();
}

/* The surfaces a beam segment runs between, so it is drawn cut along them, not square across
   its axis: at a 45° mirror the beam in ends on the mirror and the beam out starts on it, each
   edge where it meets the surface. Each plane is its point on the axis and its normal, turned so
   the segment lies on its positive side. The normal is the one the tracer met there (sn), whatever
   the surface did to the axis (a grating's orders and a mask's light leave by no law of reflection
   or refraction); with none told, from what it did to the axis: a reflection's along the change in
   direction, a refraction's from Snell's law (n1 d1 - n2 d2 lies along it), or, where the axis went
   straight on, the part's own facing. The end's is the next segment's start, or the part the beam
   ends on. Null where there is none. */
// each segment's first child (the segment that leaves its end), by index
function segKids(B) {
  if (segKids.B === B) return segKids.m;
  const m = new Map();
  B.forEach((c, j) => { if (c.parent >= 0 && c.ev && c.ev.dIn && !m.has(c.parent)) m.set(c.parent, j); });
  segKids.B = B; segKids.m = m;
  return m;
}
/* The opaque imported bodies a segment is cut by or has just gone past: { el, ends (the segment stops at the last of it),
   from (how far back along the segment's line the light set out) }. A body is met in planes square to the beam (meshCuts),
   each a segment's end, so what is drawn is cut along the body itself: each line of the beam stops where it meets it */
const opaqueBody = el => !!el && el.type === 'stl' && !el.material;
function segBodies(B, i) {
  const b = B[i], end = getEl(b.endEl), out = opaqueBody(end) ? [{ el: end, ends: true }] : [];
  let from = 0;
  for (let q = b; q.ev && q.ev.mode === 'P'; q = B[q.parent]) {
    const el = getEl(q.ev.el);
    if (opaqueBody(el) && !out.some(o => o.el === el)) out.push({ el, ends: false });
    if (!(q.parent >= 0)) break;
    from -= B[q.parent].len3 || B[q.parent].len;
  }
  for (const o of out) o.from = from;
  return out;
}
/* how far along a segment the line beside its axis by the vector q meets a body it is cut by (Infinity: none) */
export function bodyAhead(P, q) {
  let t = Infinity;
  for (const s of P.bodies || []) if (s.ends) { const o = P.o.map((v, k) => v + q[k] + P.dir[k] * (s.from || 0)), r = meshRay(s.el, o, P.dir, 1e-6); if (r !== null) t = Math.min(t, Math.max(0, r + (s.from || 0))); }
  return t;
}
const bodyRuns = new WeakMap();        // a segment → each body's runs, for the width they were last asked for
function runsOf(P, s, n, R) {
  let m = bodyRuns.get(P.seg); if (!m) bodyRuns.set(P.seg, m = new Map());
  const had = m.get(s.el.id); if (had && had.R === R) return had.runs;
  const runs = meshAcross(s.el, P.o, P.dir, n, R, s.from);
  m.set(s.el.id, { R, runs });
  return runs;
}
export function segPlanes(B, i) {
  const b = B[i], len = b.len3 || b.len, d3 = b.d3 || [b.dx, b.dy, b.uz || 0], dl = Math.hypot(...d3), dir = d3.map(v => v / dl);
  const plane = (ev, hx, hy, hz, sgn, el) => {
    if (opaqueBody(el)) return null;                          // (cut along the body itself: clipSegPlanes)
    let n = [0, 0, 0];
    if (ev && ev.sn) n = ev.sn.slice();
    else if (ev && ev.dIn && ev.dOut) {
      const a = ev.din3 || [...ev.dIn, 0], c = ev.dout3 || [...ev.dOut, 0], n1 = ev.n1 || 1, n2 = ev.n2 || 1;
      n = ev.mode === 'R' ? [0, 1, 2].map(k => c[k] - a[k]) : [0, 1, 2].map(k => n1 * a[k] - n2 * c[k]);
    }
    if (Math.hypot(...n) < 1e-6 && el && !['source', 'fcomp', 'elec', 'pic', 'draw', 'fibre'].includes(el.type)) n = [Math.cos(el.angle * deg), Math.sin(el.angle * deg), 0];
    const m = Math.hypot(...n);
    if (m < 1e-6) return null;
    n = n.map(v => v / m);
    const c = n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2];
    if (Math.abs(c) < 0.05) return null;                      // grazing: left square
    n = n.map(v => v * Math.sign(c) * sgn);
    const h2 = Math.hypot(n[0], n[1]);
    return { x: hx, y: hy, z: hz, n3: n, nx: h2 > 1e-6 ? n[0] / h2 : 0, ny: h2 > 1e-6 ? n[1] / h2 : 0, flat: h2 > 0.05, tan: Math.sqrt(Math.max(0, 1 - c * c)) / Math.abs(c) };
  };
  const z0 = b.z0 !== undefined ? b.z0 : BEAM_Z;
  const ev0 = b.ev && b.ev.dIn ? b.ev : null;
  const p0 = ev0 ? plane(ev0, b.x0, b.y0, ev0.hz !== undefined ? ev0.hz : z0, 1, getEl(ev0.el)) : null;
  const k = segKids(B).get(i), ev1 = k !== undefined ? B[k].ev : null, end = getEl(b.endEl);
  const p1 = (ev1 || end) ? plane(ev1, b.x0 + b.dx * b.len, b.y0 + b.dy * b.len, ev1 && ev1.hz !== undefined ? ev1.hz : z0 + dir[2] * len, -1, ev1 ? getEl(ev1.el) : end) : null;
  const bodies = segBodies(B, i);
  return bodies.length ? { p0, p1, len, bodies, o: [b.x0, b.y0, z0], dir, seg: b } : { p0, p1, len };
}
// the canvas clipped to between a segment's planes (screen coordinates); W the widest it is drawn, mm
export function clipSegPlanes(P, W, c = ctx, sq = false) {
  const big = 4 * W + 50;
  for (const q of [P.p0, P.p1]) {
    if (!q || !q.flat) continue;                              // a plane lying flat (a periscope's mirror) cuts nothing seen from above
    // a plane square to the segment cuts where its end is anyway: a clip there only leaves a seam with the next
    if (q.tan < 1e-9 && sq) continue;
    const tx = -q.ny, ty = q.nx;
    c.beginPath();
    c.moveTo(sx(q.x + tx * big), sy(q.y + ty * big)); c.lineTo(sx(q.x - tx * big), sy(q.y - ty * big));
    c.lineTo(sx(q.x - tx * big + q.nx * big), sy(q.y - ty * big + q.ny * big)); c.lineTo(sx(q.x + tx * big + q.nx * big), sy(q.y + ty * big + q.ny * big));
    c.closePath(); c.clip();
  }
  for (const s of P.bodies || []) {
    // everywhere but the body, seen along the beam: from where each line meets it to where it is clear of it, or on to the
    // segment's end where the body ends it
    const h = Math.hypot(P.dir[0], P.dir[1]); if (h < 1e-6) continue;
    const d = P.dir, n = [-d[1] / h, d[0] / h, 0], far = P.len + big, at = (u, t) => [sx(P.o[0] + n[0] * u + d[0] * t), sy(P.o[1] + n[1] * u + d[1] * t)];
    const runs = runsOf(P, s, n, big);
    if (!runs.length) continue;
    c.beginPath();
    const E = [at(-big, -big), at(big, -big), at(big, far + big), at(-big, far + big)];
    E.forEach((q, k) => (k ? c.lineTo(...q) : c.moveTo(...q))); c.closePath();
    for (const r of runs) {
      r.forEach(([u, t], k) => (k ? c.lineTo(...at(u, t)) : c.moveTo(...at(u, t))));
      for (let k = r.length - 1; k >= 0; k--) c.lineTo(...at(r[k][0], s.ends ? far : r[k][2]));
      c.closePath();
    }
    c.clip('evenodd');
  }
}
/* Beams of several colours along one path (a source's lines before a prism, two lasers on one dichroic) are the light of
   them together: their mix, each by its power, as bright as their powers' sum, as in 3D. Laid on one another as they came,
   the last drawn hid the rest: eight colours made a yellow-green beam. items: { at: its two ends and its width at each on
   the screen, px, colour, share }; gives each its group { all: the items, widest first, total }, or none where a beam is
   alone or its path has one colour. Together: both ends within a pixel and a bit, either way along, and widths within a
   factor of two (a colour spreads as its wavelength) */
export function beamMates(items) {
  const of = new Map();
  if (new Set(items.map(q => q.colour)).size < 2) return of;
  const cell = (x, y) => Math.round(x / 2) + ',' + Math.round(y / 2), cells = new Map(), tol = 1.3;
  const near = (a, b, i, j) => Math.abs(a[i] - b[j]) <= tol && Math.abs(a[i + 1] - b[j + 1]) <= tol, like = (u, v) => Math.max(u, v) <= 2 * Math.min(u, v) + tol;
  const groups = [];
  for (const q of items) {
    const a = q.at; let G = null;
    for (let i = -1; i < 2 && !G; i++) for (let j = -1; j < 2 && !G; j++) for (const g of cells.get(cell(a[0] + 2 * i, a[1] + 2 * j)) || []) {
      const b = g.all[0].at;
      if (g.all[0].hole !== q.hole) continue;
      if (near(a, b, 0, 0) && near(a, b, 2, 2) && like(a[4], b[4]) && like(a[5], b[5]) || near(a, b, 0, 2) && near(a, b, 2, 0) && like(a[4], b[5]) && like(a[5], b[4])) { G = g; break; }
    }
    if (G) {
      if (!near(a, G.all[0].at, 0, 0) || !near(a, G.all[0].at, 2, 2)) q.at = [a[2], a[3], a[0], a[1], a[5], a[4]];      // (its ends and widths the way the first of them has them)
      G.all.push(q); continue;
    }
    groups.push(G = { all: [q] });
    for (const c of new Set([cell(a[0], a[1]), cell(a[2], a[3])])) { let L = cells.get(c); if (!L) cells.set(c, L = []); L.push(G); }
  }
  for (const G of groups) if (new Set(G.all.map(q => q.colour)).size > 1) {
    G.all.sort((a, b) => b.at[4] + b.at[5] - a.at[4] - a.at[5]);
    G.total = G.all.reduce((t, q) => t + q.share, 0);
    for (const q of G.all) of.set(q, G);
  }
  return of;
}
/* The colour of beams together: the mean of theirs by their powers, its brightest channel as bright as theirs are by the
   same mean. A colour says the hue alone, at its full; how much light there is, the strength it is drawn at says */
export function mixColour(all) {
  const m = [0, 0, 0]; let t = 0, top = 0;
  for (const q of all) { const c = cssColour(q.colour), rgb = [c.r, c.g, c.b]; t += q.share; top += q.share * Math.max(...rgb); rgb.forEach((v, i) => { m[i] += q.share * v; }); }
  const k = top / Math.max(...m, 1e-12) / (t || 1);
  return 'rgb(' + m.map(v => Math.round(v * k)).join(',') + ')';
}
/* The strength to draw one of a list at, in its order, for the whole to come out at strength A: what is laid over it takes
   its part of it away again. Where only some of them reach, at the rim, there is their part of it alone */
export const mixAlpha = (all, q, A) => { const t = all.reduce((v, o) => v + o.share, 0); let over = 0; for (let k = all.length - 1; all[k] !== q; k--) over += all[k].share; return t > 0 ? A * q.share / t / (1 - A * over / t) : 0; };
function drawBeams(fieldShown) {
  const B = shownLight().beams;
  // (with Gaussian beams, each beam's envelope; in the diffracted field, a beam's only until its field is drawn in its place)
  // (just put to Rays, these stay until the rays are traced)
  const mode = lightMode() === 'rays' && traceOther() ? 'gauss' : lightMode();
  if (!B || !B.length || mode === 'rays') return;
  const byPow = byPowerOn() ? powerTop(lastTrace, project.tab) : 0;
  ctx.save();
  // a cavity's round trips land on one another: each envelope once, to the pixel
  const tops = byPow ? null : rayTops(B, project.tab), done = new Set(), m2 = new Map(), idx = new Map(B.map((b, i) => [b, i]));
  /* on a figure, a beam that leaves the bench with nothing to meet is drawn a short way and stops (an eighth of the
     bench's longest side): run to the figure's edge, a spreading beam was a wedge across half the page */
  let stray = 0;
  if (figure && figure.tidy) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const e of project.elements) if (onTab(e) && e.type !== 'draw') { const b = worldBox(e); x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1); y0 = Math.min(y0, b.y0); y1 = Math.max(y1, b.y1); } if (isFinite(x0)) stray = Math.max(5, 0.125 * Math.max(x1 - x0, y1 - y0)); }
  const items = [], otherHalf = otherHalves(B), CL = cycleLight(shownLight());
  for (const seg0 of B) {
    if (figure && figure.noLight) break;
    const seg = stray && !seg0.endEl && seg0.len > stray ? Object.assign({}, seg0, { len: stray }) : seg0;
    if (seg.fan || otherHalf(seg0) || seg.bench !== project.tab) continue;       // a ray fan's pilot is not a beam; one envelope per beam
    if (closeupOn && fieldShown && fieldShown.has(seg.src)) continue;   // meaningless at this scale
    if (mode === 'field' && fieldShown && fieldShown.has(seg.src)) continue;
    const outline = false;
    let drawnAs = null, at = null;
    if (!m2.has(seg.src)) m2.set(seg.src, m2Env(getEl(seg.src)));
    const M2 = m2.get(seg.src);
    const bA = beamAt(seg.qr, seg.qi, seg.n, seg.nm, M2), bB = beamAt(seg.qr + seg.len, seg.qi, seg.n, seg.nm, M2);
    if (bA && bB) {
      at = [sx(seg.x0), sy(seg.y0), sx(seg.x0 + seg.dx * seg.len), sy(seg.y0 + seg.dy * seg.len), bA.w * V().scale, bB.w * V().scale];
      const k = at.map(Math.round).join(',') + seg.colour + outline;
      if (done.has(k)) continue;
      drawnAs = k;
    }
    const nxp = -seg.dy, nyp = seg.dx;
    const steps = Math.max(12, Math.min(96, Math.round(seg.len * V().scale / 6)));
    const up = [], dn = [], upIn = [], dnIn = [];
    // past each end as far as its surface runs across the beam, then cut along the surface
    const PL = segPlanes(B, idx.get(seg0)), wMax = Math.max(bA ? bA.w : 0, bB ? bB.w : 0, seg.hole || 0) * 1.6;
    const e0 = PL.p0 ? Math.min(5, PL.p0.tan) * wMax : 0, e1 = PL.p1 ? Math.min(5, PL.p1.tan) * wMax : 0;
    for (const t of [...(e0 ? [-e0] : []), ...envelopeSteps(0, seg.len, steps, [[seg.qr, seg.qi]]), ...(e1 ? [seg.len + e1] : [])]) {
      const b = beamAt(seg.qr + t, seg.qi, seg.n, seg.nm, M2);
      if (!b) continue;
      const x = seg.x0 + seg.dx * t, y = seg.y0 + seg.dy * t;
      // light that went round an element's rim (a beam wider than the lens): it has a hole in its
      // middle as wide as the element, so it is drawn either side of it, out past the rim
      const inner = seg.hole > 0 ? seg.hole : 0, outer = inner ? Math.max(b.w, inner + 0.5 * b.w) : b.w;
      up.push([sx(x + nxp * outer), sy(y + nyp * outer)]);
      dn.push([sx(x - nxp * outer), sy(y - nyp * outer)]);
      if (inner) { upIn.push([sx(x + nxp * inner), sy(y + nyp * inner)]); dnIn.push([sx(x - nxp * inner), sy(y - nyp * inner)]); }
    }
    if (up.length < 2) continue;
    if (outline) {
      // a dashed outline only helps where the beam is wide enough to see inside it
      let wide = 0;
      for (let i = 0; i < up.length; i++) wide = Math.max(wide, Math.hypot(up[i][0] - dn[i][0], up[i][1] - dn[i][1]));
      if (wide < 10) continue;
    }
    // the envelope carries the beam's power (beamFill, beamEdge), so power moving between the two arms of a polarising
    // split is seen moving, and a weak beam (a ghost, a share that went round a rim) still shows as an outline
    // (by power: against the bench's brightest source, the faintest gone; else
    // against its own source's strongest, so each half of an unpolarised source's light is as bright as a whole)
    const share = byPow ? beamPowerShare(seg, lastTrace, byPow) : (seg.w === undefined ? 1 : seg.w) / (tops.get(seg.src) || 1);
    if (byPow && !(powerFade(share) > 0.0025)) continue;
    if (drawnAs) done.add(drawnAs);         // (only once it is drawn: an unpolarised source's blocked half is not to stand for its lit half)
    // (one a drive changes: as bright as its most is drawn, times what it is of that: engines/cycle-light.js)
    const c = CL && CL.beams[idx.get(seg0)];
    items.push({ at: at || [NaN, NaN, NaN, NaN, 0, 0], colour: seg.colour, share, most: c ? mostShare(share, c, byPow) : share, hole: seg.hole || 0, seg, PL, wMax, up, dn, upIn, dnIn, outline });
  }
  const mates = beamMates(items);
  for (const q of items) if (!mates.has(q)) drawBeam(q, !byPow);
  for (const G of new Set(mates.values())) {
    // (an edge of its own where the colours have spread apart, one of them all where they run together)
    let edge = null;
    for (const q of G.all) { if (!edge || Math.abs(q.at[4] - edge[0].at[4]) > 1.3 || Math.abs(q.at[5] - edge[0].at[5]) > 1.3) edge = []; edge.push(q); q.edge = edge; }
    const part = (all, q, a) => { const now = all.reduce((t, o) => t + o.share, 0), most = all.reduce((t, o) => t + o.most, 0); return mixAlpha(all, q, a(Math.min(1, most)) * (now < most ? now / most : 1)); };
    const colour = mixColour(G.all);
    for (const q of G.all) drawBeam(q, !byPow, a => part(G.all, q, a), a => part(q.edge, q, a), colour, mixColour(q.edge));
  }
  ctx.restore();
}
/* one beam's envelope, its edges and what is between them; fill, line: its part of a mix's strength (beamMates), given how
   that follows from the mix's share; colour, edge: the mix's own */
function drawBeam({ seg, share, most, PL, wMax, up, dn, upIn, dnIn, outline }, all, fill, line, colour = seg.colour, edge = colour) {
  const own = a => (share < most ? a(Math.min(1, most)) * share / most : a(share));
  ctx.save(); clipSegPlanes(PL, seg.len + wMax * 6);
  ctx.beginPath();
  if (upIn.length === up.length) {
    // two bands, either side of the hole
    for (const [A, B2] of [[up, upIn], [dn, dnIn]]) {
      A.forEach(([X, Y], i) => i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y));
      for (let i = B2.length - 1; i >= 0; i--) ctx.lineTo(B2[i][0], B2[i][1]);
      ctx.closePath();
    }
  } else {
    up.forEach(([X, Y], i) => i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y));
    for (let i = dn.length - 1; i >= 0; i--) ctx.lineTo(dn[i][0], dn[i][1]);
    ctx.closePath();
  }
  ctx.fillStyle = lightInk(colour);
  ctx.globalAlpha = outline ? 0 : (fill || own)(p => glowA(0.22 * beamFill(p, all)));
  ctx.fill();
  // stroke the two edges only: closing the path would draw a bar at every surface
  ctx.globalAlpha = (line || own)(p => glowA((outline ? 0.35 * Math.min(1, seg.w || 1) : 0.6) * beamEdge(p, all)));
  ctx.setLineDash(outline ? [3, 4] : []);
  ctx.strokeStyle = lightInk(edge);
  ctx.lineWidth = 1;
  for (const side of [up, dn]) {
    ctx.beginPath();
    side.forEach(([X, Y], i) => i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y));
    ctx.stroke();
  }
  ctx.restore();
}

/* Many rays (a big bench) are drawn once into a layer of their own, kept while neither the
   rays nor the view change: dragging an element redraws the bench, not a few hundred
   thousand ray segments each time the pointer moves */
const RAY_LAYER_MIN = 2000;
const rayLayer = { cv: null, key: null, rays: null, frame: null, view: null, settled: false, timer: null, done: 0 };
const RAY_CHUNK = 30000;              // segments drawn into the layer per frame: a big bench fills in over a few frames
/* Fading trails (Light: fading trails while sweeps play): each time the light changes (a sweep's next step), the
   rays before are laid on a canvas of their own, what was there fading by a third, and that canvas drawn under the
   rays now; moving the view starts it afresh */
const trail = { cv: null, last: null, key: '' };
function drawTrail() {
  const rays = drawnRays(shownLight().rays), key = [V().cx, V().cy, V().scale, W, H, DPR, project.tab, lightLayer].join('|');
  if (typeof document.createElement !== 'function') return;
  const cv = trail.cv || (trail.cv = document.createElement('canvas')), c = cv.getContext('2d');
  if (cv.width !== canvas.width || cv.height !== canvas.height || trail.key !== key) {
    cv.width = canvas.width; cv.height = canvas.height; trail.key = key; trail.last = rays;
    c.clearRect(0, 0, cv.width, cv.height);
    return;
  }
  if (trail.last !== rays) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = 'rgba(0,0,0,0.33)'; c.fillRect(0, 0, cv.width, cv.height);
    c.globalCompositeOperation = 'source-over';
    if (trail.last) { c.setTransform(DPR, 0, 0, DPR, 0, 0); drawRaysOn(c, trail.last); }
    trail.last = rays;
  }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.7; ctx.globalCompositeOperation = glowOp();
  ctx.drawImage(cv, 0, 0); ctx.restore();
}
function drawRays() {
  if (figure && figure.noLight) return;                                  // a figure with the light left out
  const rays = drawnRays(shownLight().rays);
  if (rays.length < RAY_LAYER_MIN || exporting || typeof document.createElement !== 'function') { drawRaysOn(ctx, rays); return; }
  // (while sweeps play the rays change every frame: drawn at the screen's own resolution then, and finer once they stop)
  const moving = hooks.playing(), frameKey = [W, H, DPR, project.tab, lightLayer, byPowerOn(), lightOf().rayWidth || 0, !!lightOf().glow, moving].join('|'), key = [V().cx, V().cy, V().scale, frameKey].join('|');
  // while the view is moving (a pan or a zoom), the layer drawn a moment ago is moved and
  // scaled to match, and drawn afresh once the view has settled
  if (rayLayer.rays === rays && rayLayer.frame === frameKey && rayLayer.key !== key && !rayLayer.settled) {
    const v0 = rayLayer.view, k = V().scale / v0.scale;
    ctx.save();
    ctx.globalCompositeOperation = glowOp();
    ctx.setTransform(DPR * k, 0, 0, DPR * k, DPR * (W / 2 * (1 - k) + (v0.cx - V().cx) * V().scale), DPR * (H / 2 * (1 - k) - (v0.cy - V().cy) * V().scale));
    ctx.drawImage(rayLayer.cv, 0, 0, rayLayer.cv.width / (DPR * rayLayer.ss), rayLayer.cv.height / (DPR * rayLayer.ss));
    ctx.restore();
    clearTimeout(rayLayer.timer);
    rayLayer.timer = setTimeout(() => { rayLayer.settled = true; requestRender(); }, 200);
    return;
  }
  if (rayLayer.rays !== rays || rayLayer.key !== key) {
    const cv = rayLayer.cv || (rayLayer.cv = document.createElement('canvas'));
    // the rays are drawn at twice the resolution and scaled down (on all but the largest
    // screens), so where a fan's lines converge to under a pixel apart the beats between
    // lines and pixels (moiré) average out
    const ss = rayLayer.ss = !moving && canvas.width * canvas.height <= 4.5e6 ? 2 : 1;
    if (cv.width !== canvas.width * ss || cv.height !== canvas.height * ss) { cv.width = canvas.width * ss; cv.height = canvas.height * ss; }
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    rayLayer.shared = whiteRuns(rays, 0, !lightLayer);    // over all the rays, though they are drawn a chunk at a time
    rayLayer.rays = rays; rayLayer.key = key; rayLayer.frame = frameKey; rayLayer.view = { cx: V().cx, cy: V().cy, scale: V().scale };
    rayLayer.settled = false; rayLayer.done = 0;
  }
  if (rayLayer.done < rays.length) {
    let j = rayLayer.done, n = 0;
    while (j < rays.length && n < RAY_CHUNK) { if (rays[j].bench === project.tab) n += rays[j].pts.length >> 1; j++; }
    const c = rayLayer.cv.getContext('2d'), k = DPR * (rayLayer.ss || 1);
    c.setTransform(k, 0, 0, k, 0, 0);
    drawRaysOn(c, j - rayLayer.done === rays.length ? rays : rays.slice(rayLayer.done, j), rayLayer.shared);
    rayLayer.done = j;
    if (j < rays.length) requestRender();
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = glowOp();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(rayLayer.cv, 0, 0, canvas.width, canvas.height);
  ctx.restore();
}
/* White light on paper: a source of several colours sends each colour along the same line until something
   disperses them (a prism, a grating, a lens's glass). Laid on, the colour drawn last would hide the rest, so
   while a launch's colours run together, closer than a pixel and a bit on the screen, they are drawn once, grey,
   as white light is drawn in a book (tinted where they no longer come in their source's shares: runColour), and each
   colour shows only from where it visibly parts from the others (inside a prism they are still a fraction of a pixel
   apart: grey there too). Gives, for each such ray, its runs: { pts, colour, at }, the shared ones kept by one ray of the
   launch only (an LED's band, core/led-chip.js, in the LED's colour, on the dark bench too, where its wavelengths laid on
   one another would glow another colour: bands, those alone; parted, each of them is drawn fainter, k, for the same reason); at is the point of the ray's own line a run begins at. For 3D (ui/view3d.js light), tol3 is a pixel and a
   bit there, in mm, and colours that part in height alone have parted too */
export function whiteRuns(rays, tol3 = 0, bands = false) {
  const cols = new Map(), band = new Map(project.elements.filter(isLedChip).map(e => [e.id, e.colour]));
  if (bands && !band.size) return null;
  for (const r of rays) if (r.bench === project.tab && (!bands || band.has(r.src))) { let c = cols.get(r.src); if (!c) cols.set(r.src, c = new Set()); c.add(r.colour); }
  const multi = new Set([...cols].filter(([, c]) => c.size > 1).map(([s]) => s));
  if (!multi.size) return null;
  // a launch: the lines of one source leaving from one point along one leg, one for each colour. A colour's line may
  // run on where another's ends (a face splits off a reflection of one colour and none worth keeping of the next, or
  // dims one enough to start a new line): the longer one is cut there too, and what is left of it launched again
  // from that point with the lines the others go on as, so it is not drawn in its own colour over their grey
  const tol = tol3 || 1.3 / V().scale, zAt = (q, i) => q.r.zs[q.at + (i >> 1)];
  const near = (a, b, i) => Math.abs(a.p[i] - b.p[i]) <= tol && Math.abs(a.p[i + 1] - b.p[i + 1]) <= tol && !(tol3 && a.r.zs && b.r.zs && Math.abs(zAt(a, i) - zAt(b, i)) > tol);
  const out = new Map(), tops = new Map();
  // each colour's strongest line of its source: the light as it was launched, against which a run's spectrum is read
  for (const r of rays) if (r.bench === project.tab && multi.has(r.src)) { const k = r.src + '|' + r.colour; if (!(tops.get(k) >= r.w)) tops.set(k, r.w); }
  let pieces = [];
  for (const r of rays) if (r.bench === project.tab && multi.has(r.src) && r.pts.length >= 4) { out.set(r, []); pieces.push({ r, p: r.pts, at: 0 }); }
  const group = () => {
    const launches = new Map();
    for (const q of pieces) {
      const p = q.p, k = q.r.src + '|' + p[0].toFixed(4) + ',' + p[1].toFixed(4) + ',' + p[2].toFixed(3) + ',' + p[3].toFixed(3) + (tol3 && q.r.zs ? ',' + zAt(q, 0).toFixed(4) + ',' + zAt(q, 2).toFixed(3) : '');
      let L = launches.get(k); if (!L) launches.set(k, L = []); L.push(q);
    }
    for (const L of launches.values()) {
      // how many segments from the start every colour of the launch still runs together
      L.together = 0; L.n = 0;
      if (new Set(L.map(q => q.r.colour)).size > 1) {
        L.n = Math.min(...L.map(q => q.p.length));
        for (let i = 2; i < L.n; i += 2) { if (L.every(q => near(q, L[0], i - 2) && near(q, L[0], i))) L.together = i; else break; }
      }
    }
    return launches;
  };
  // the cuts first, until there are none to make (each makes a line shorter: it ends)
  for (let cutAny = true; cutAny;) {
    cutAny = false;
    const next = [];
    for (const L of group().values()) for (const q of L) {
      if (L.together && L.together === L.n - 2 && q.p.length - L.together >= 4) { next.push({ r: q.r, p: q.p.slice(0, L.n), at: q.at }, { r: q.r, p: q.p.slice(L.together), at: q.at + L.together / 2 }); cutAny = true; }
      else next.push(q);
    }
    pieces = next;
  }
  // (a band's run is its source's own colour, and as strong as the strongest in it)
  const col = L => band.get(L[0].r.src) || runColour(L, tops);
  for (const L of group().values()) (band.has(L[0].r.src) ? L.sort((a, b) => b.r.w - a.r.w) : L).forEach((q, qi) => {
    const p = q.p, runs = out.get(q.r);
    if (L.together && qi === 0) runs.push({ pts: p.slice(0, L.together + 2), colour: col(L), at: q.at });
    const from = L.together;                      // the colour's own line from where it parts (the point it leaves the bundle)
    if (p.length - from >= 4) runs.push({ pts: p.slice(from), colour: q.r.colour, at: q.at + from / 2, ...(band.has(q.r.src) ? { k: 0.2 } : {}) });
  });
  return out;
}
/* The colour of a launch's colours running together: the source's light as launched is grey, and light whose colours have
   been taken in different shares (the reflection off a thin film, light through a coloured glass) is tinted by them. Each
   colour's line is read against its source's strongest of that colour, and the run takes the mix of the colours in those
   shares over their mix in equal ones, channel by channel: nearly flat stays grey, a real tilt shows its hue (lightInk) */
function runColour(L, tops) {
  const mix = [0, 0, 0], flat = [0, 0, 0];
  let sum = 0;
  for (const q of L) {
    const c = cssColour(q.r.colour), s = q.r.w / (tops.get(q.r.src + '|' + q.r.colour) || q.r.w || 1), rgb = [c.r, c.g, c.b];
    for (let i = 0; i < 3; i++) { mix[i] += s * rgb[i]; flat[i] += rgb[i]; }
    sum += s;
  }
  if (!(sum > 0)) return PAPER_WHITE_LIGHT;
  const rho = mix.map((m, i) => flat[i] > 0 ? (m / sum) / (flat[i] / L.length) : 1), top = Math.max(...rho);
  if (!(top > 0)) return PAPER_WHITE_LIGHT;
  // (a fifth or less between the channels stays grey: light through a clear part, a few percent more of one colour lost)
  if (Math.min(...rho) / top > 0.8) return PAPER_WHITE_LIGHT;
  return 'rgb(' + rho.map(v => Math.round(220 * v / top)).join(',') + ')';
}
/* a ray of a particle's scattered light, where its power would not show it: a step or two of the twelve, by its share of its cone's strongest */
export const scatLevel = (r, tops) => (r.w / (tops.get(r.src) || 1) > 0.5 ? 2 : 1);
/* how faint a particle's fan and its cones' rays are drawn: by how strongly it scatters light of this colour (the fan's
   tone, scatTone in engines/scatter.js), and, where it draws its scattered field (scatField), at SC_FIELD_FADE of that, so
   they do not clutter the glow, kept faintly as they still show where the light goes past a part */
export const SC_FIELD_FADE = 0.3;
export function scatFadeOf(src) {
  const SC = lastTrace.scat;
  if (!SC || !SC.fans || !src) return 1;
  const id = String(src).split('~')[0];
  const F = SC.fans.find(q => q.part === id);
  return F ? fanFade(F) : 1;
}
export const fanFade = F => (F.tone || 1) * (F.field ? SC_FIELD_FADE : 1);
/* A particle's fan (lastTrace.scat.fans, engines/scatter-light.js): its rays in the bench plane, each as bright as the
   pattern is along it. A picture: nothing reads it. */
function drawScatFans() {
  const SC = lastTrace.scat;
  if (!SC || !SC.fans) return;
  const v = V(), k = v.scale, ox = W / 2 - v.cx * k, oy = H / 2 + v.cy * k;
  ctx.save();
  ctx.globalCompositeOperation = glowOp();
  ctx.lineWidth = 1;
  for (const F of SC.fans) {
    if (!F.on || F.bench !== project.tab) continue;
    const x0 = ox + F.pos[0] * k, y0 = oy - F.pos[1] * k, fade = fanFade(F);
    for (let lvl = 1; lvl <= 4; lvl++) {
      ctx.beginPath();
      let any = false;
      for (let i = 0; i < F.nPlane; i++) {
        const o = 5 * i, w = F.rays[o + 4];
        if (Math.min(4, 1 + Math.floor(3.999 * Math.sqrt(w))) !== lvl || !(w > 1e-4)) continue;
        const L = Math.min(F.rays[o + 3], 3e3 / k);
        ctx.moveTo(x0, y0); ctx.lineTo(x0 + F.rays[o] * L * k, y0 - F.rays[o + 1] * L * k); any = true;
      }
      if (!any) continue;
      if (lightLayer) { ctx.globalAlpha = 1; ctx.strokeStyle = paperTint(lightInk(F.colour), glowA(0.05 * lvl * fade)); }
      else { ctx.globalAlpha = glowA(0.05 * lvl * fade); ctx.strokeStyle = F.colour; }
      ctx.stroke();
    }
  }
  ctx.restore();
}
/* An unpolarised source's rays are traced twice, their s and p halves, one on the other until a part turns them different ways.
   Where both run on one line it is one ray of light, drawn once with the two's power: stroked one over the other wherever
   their shares differed, the light came out of a coated plate brighter than it went in. Kept for the list; a pair's one
   carries the stronger of the two it stands for (of) */
const raysDrawn = new WeakMap();
export function drawnRays(rays) {
  let out = raysDrawn.get(rays);
  if (out) return out;
  out = []; let rid = null, any = false; const at = new Map();
  for (const r of rays) {
    if (r.rid !== rid) { at.clear(); rid = r.rid; }                       // (a ray's two halves come one after the other)
    // (a film has pieces of no length on its face, by the same name as the ray that goes on)
    const L = at.get(r.ev) || [], i = L.find(j => { const q = out[j]; return !q.of && q.fam !== r.fam && q.src === r.src && q.colour === r.colour && q.bench === r.bench && q.sc === r.sc && oneLine(q.pts, r.pts) && oneLine(q.zs || [], r.zs || []); }), q = out[i];
    if (q) {
      const of = q.w >= r.w ? q : r;
      out[i] = { ...of, w: q.w + r.w, of }; any = true; continue;
    }
    if (!L.length) at.set(r.ev, L);
    L.push(out.length); out.push(r);
  }
  if (!any) out = rays; else if (rays.base) out.base = drawnRays(rays.base);
  raysDrawn.set(rays, out);
  return out;
}
const oneLine = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-6) return false; return true; };
function drawRaysOn(ctx, rays, shared) {
  ctx.save();
  ctx.globalCompositeOperation = glowOp();
  // brightness follows each branch's power; one path per colour and brightness keeps it fast
  const groups = new Map();
  let segs = 0;
  for (const r of rays) if (r.bench === project.tab) segs += rayLegs(r) + 1;
  const dens = rayDensity(segs), tops = rayTops(rays, project.tab);
  // by power (Light: draw light by its power): each ray's power against the bench's brightest source, faded out below
  const byPow = byPowerOn() ? powerTop(lastTrace, project.tab) : 0;
  const CL = cycleLight(shownLight()), at = CL && new Map(shownLight().rays.map((r, i) => [r, CL.rays[i]]).filter(q => q[1]));
  const RW = (lightOf().rayWidth || 1.2) / 1.2, GLOW = !!lightOf().glow;
  ctx.lineWidth = (dens < 1 ? 1.4 : 1.2) * RW;          // a dense fan: lines wide enough to run together into a fill (drawn at twice the resolution, see drawRays)
  if (shared === undefined) shared = whiteRuns(rays, 0, !lightLayer);
  for (const r of rays) {
    if (r.bench !== project.tab || r.sc === 2) continue;        // (sc 2: a particle's scattered ray off the cut the bench plane shows; 3D draws it)
    // a few steps: lines in one step are one stroke, and do not pile up where they cross; by power, the faintest go
    // (one a drive changes: as its most is drawn, times what it is of that, in finer steps)
    const c = at && at.get(r.of || r), p = byPow ? rayPowerShare(r, lastTrace, byPow, tops) : r.w / (tops.get(r.src) || 1), strength = q => (byPow ? 0.8 * powerFade(q) : rayAlpha(q)) * dens;
    const alpha = c ? strength(mostShare(p, c, byPow)) * c[0] : strength(p);
    // (a particle's scattered light is far below the beam that drives it: by power it is the faintest step that shows, never nothing)
    const lvl = c && !r.sc ? Math.round(alpha * 60) / 5 : byPow ? Math.max(r.sc ? scatLevel(r, tops) : 0, Math.round(alpha * 12)) : r.sc ? scatLevel(r, tops) : Math.max(1, Math.round(alpha * 12));
    if (!lvl) continue;
    const fade = r.sc ? scatFadeOf(r.src) : 1;
    for (const part of shared && shared.has(r) ? shared.get(r) : [{ pts: r.pts, colour: r.colour }]) {
      const dim = fade * (part.k || 1), key = part.colour + '|' + lvl + '|' + dim;
      if (!groups.has(key)) groups.set(key, { colour: part.colour, alpha: lvl / 12 * dim, rays: [] });
      groups.get(key).rays.push(part);
    }
  }
  // the view's transform written out, and a segment wholly inside the clip margin drawn as it
  // is, joined to the one before where they meet: only those crossing the margin are clipped
  const v = V(), k = v.scale, ox = W / 2 - v.cx * k, oy = H / 2 + v.cy * k;
  const lo = -CLIP_M, hiX = W + CLIP_M, hiY = H + CLIP_M;
  // on paper the rays are solid, a ray's strength the depth of its tint (its colour mixed with the paper)
  // rather than see-through: see-through rays of two colours crossing mix to a muddy grey, and a stack of
  // them to blotches. The weakest are drawn first, the strongest over them. On the dark bench they glow
  const order = [...groups.values()];
  if (lightLayer) order.sort((a, b) => a.alpha - b.alpha);
  for (const g of order) {
    if (lightLayer) { ctx.globalAlpha = 1; ctx.strokeStyle = paperTint(lightInk(g.colour), glowA(g.alpha)); }
    else { ctx.globalAlpha = glowA(g.alpha); ctx.strokeStyle = g.colour; }
    ctx.beginPath();
    for (const r of g.rays) {
      const p = r.pts;
      let x0 = ox + p[0] * k, y0 = oy - p[1] * k, pen = false;
      for (let i = 2; i < p.length; i += 2) {
        const x1 = ox + p[i] * k, y1 = oy - p[i + 1] * k;
        if (x0 >= lo && x0 <= hiX && y0 >= lo && y0 <= hiY && x1 >= lo && x1 <= hiX && y1 >= lo && y1 <= hiY) {
          if (!pen) ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1); pen = true;
        } else {
          pen = false;
          if (!((x0 < lo && x1 < lo) || (x0 > hiX && x1 > hiX) || (y0 < lo && y1 < lo) || (y0 > hiY && y1 > hiY))) {
            const c = clipSeg(x0, y0, x1, y1);
            if (c) { ctx.moveTo(c[0], c[1]); ctx.lineTo(c[2], c[3]); }
          }
        }
        x0 = x1; y0 = y1;
      }
    }
    // a glow: the same path twice more under it, wider and fainter
    if (GLOW) {
      const lw = ctx.lineWidth, ga = ctx.globalAlpha;
      ctx.lineWidth = lw * 5; ctx.globalAlpha = ga * 0.12; ctx.stroke();
      ctx.lineWidth = lw * 2.4; ctx.globalAlpha = ga * 0.3; ctx.stroke();
      ctx.lineWidth = lw; ctx.globalAlpha = ga;
    }
    ctx.stroke();
  }
  ctx.restore();
}

/* A ray's brightness from the power it carries, as the power to the 0.4: the two arms of a 50/50 split are each
   plainly dimmer than the beam that fed them and power moving between the arms of a polarising split is seen
   moving (on a log scale a beam kept nearly its full brightness down to a tenth of the power, then went out
   within a few degrees of a waveplate), while a 4% Fresnel ghost still shows at about a third of the
   brightness and a beam 40 dB down is a trace; never fainter than the same share is with weak light faded (below).
   w: its power as a fraction */
export function rayAlpha(w) { return 0.8 * Math.min(1, Math.max(0.06, Math.pow(Math.max(w, 1e-9), 0.4), powerFade(w))); }
/* A beam's envelope, a wide pale band, needs more than a ray's line does for its power to be seen: its fill follows the
   power more steeply (a half 0.67 of the whole, a quarter 0.44, a sixteenth 0.20), and its edges, and a beam in 3D, which
   has none, less so, so that a weak beam still shows where it goes (a quarter 0.72, a thousandth 0.35) and fades out where
   the rays do. p: its share of the brightest; all: the fading off, never gone. Each 0 to 1. */
export const beamFill = (p, all) => Math.max(all ? 0.03 : 0, powerFade(p) * Math.pow(clamp(p, 0, 1), 0.35));
export const beamEdge = (p, all) => Math.max(all ? 0.15 : 0, Math.sqrt(beamFill(p)), 0.85 * Math.sqrt(powerFade(p)));
export const beamSkin = (p, all) => Math.max(beamFill(p, all), 0.6 * beamEdge(p, all) ** 2);
/* ---------- Light by its power ----------
   Light: Fade weak rays and beams (it was "Draw light by its power"; on unless a bench turns it off, project.light.byPower false): every ray and every
   beam's envelope as bright as the power it carries, against the bench's brightest source, on a log scale over
   POWER_DECADES: the brightest at full strength, a sixteenth plainly there, a five-thousandth all but gone, and below
   1e-4 of it nothing (it fades out, it is not cut off). Light made inside a part (a harmonic, Raman, an amplifier's
   output) is launched as a source of its own with its own power, so it is drawn by that. Off, each source's light is
   drawn against its own launch, as before. */
export const byPowerOn = () => lightOf().byPower !== false;
export const POWER_DECADES = 4;
/* t, the log fade over POWER_DECADES (1 at the brightest, 0 at 1e-4 of it), and under it a gentle power law so that
   each halving near the top is a visible step (a 50/50 splitter's arms plainly dimmer than what fed them): a half
   0.85, a quarter 0.72, a sixteenth 0.52, a thousandth 0.17, a five-thousandth 0.04, a ten-thousandth nothing */
export function powerFade(p) {
  if (!(p > 0)) return 0;
  const q = Math.min(1, p), t = clamp(1 + Math.log10(q) / POWER_DECADES, 0, 1);
  return t * (0.55 + 0.45 * Math.pow(q, 0.3));
}
const COLD_MW = 1, COLD_MOST = 1000;
/* the brightest launch (mW) of the sources whose light is on a tab, or 0 when the trace does not say */
const powerTops = new WeakMap();
export function powerTop(T, tab) {
  if (!T || !T.srcMw) return 0;
  let m = powerTops.get(T);
  if (!m) { m = new Map(); powerTops.set(T, m); }
  if (m.has(tab)) return m.get(tab);
  const ids = new Set();
  for (const r of T.rays || []) if (r.bench === tab) ids.add(r.src);
  for (const b of T.beams || []) if (b.bench === tab) ids.add(b.src);
  let top = 0;
  for (const id of ids) top = Math.max(top, T.srcMw[id] || 0);
  // (a laser whose power is driven, seen as it goes: against the most it comes to, so that it dims and comes up again)
  for (const [id, mw] of ELEC.lasersMost(tab)) top = Math.max(top, mw);
  // (a laser under threshold has only its seed's light: against COLD_MW at the least, so a dead laser looks dead. It is
  // still there to see, never fainter than a COLD_MOST-th of the scale)
  if (top > 0 && T.cold && T.cold.includes(tab)) top = Math.max(top, Math.min(COLD_MW, COLD_MOST * top));
  m.set(tab, top);
  return top;
}
/* the share a beam or ray has at its most of the cycle, from the one it has now and what cycleLight says of it: against the
   bench's brightest by its power, against its own launch by its share of that */
export const mostShare = (share, [k, kw], byPow) => Math.min(1, byPow ? share / Math.max(k, 1e-12) : share * kw);
/* a ray's share of the bench's brightest (its share of its own source's strongest ray, times that source's launch) */
export const rayPowerShare = (r, T, top, tops) => (r.w / (tops.get(r.src) || 1)) * ((T.srcMw && T.srcMw[r.src]) || top) / top;
/* a beam's: its share of its line's launch, times that launch */
export const beamPowerShare = (seg, T, top) => (seg.w === undefined ? 1 : seg.w) * (seg.lmw !== undefined ? seg.lmw : (T.srcMw && T.srcMw[seg.src]) || top) / top;
/* An unpolarised source is traced as two beams, its s and p halves (pol 1 and 0), one on the other until a part treats
   them differently. One envelope stands for the pair wherever both run: the stronger, as a polariser may have stopped
   either. The other of the two is told here; a half on a path of its own (off a polarising cube) is nobody's other.
   Taken once for a list of beams, and asked of each: which light is on show means the whole bench looked at (shownLight),
   and asked again for each beam a bench of many was too slow to drag. shown: the light on show, where it is to hand */
const halves = new WeakMap();
export function otherHalves(shown = shownLight().beams) {
  const L = [...new Set([shown, lastTrace.beams])].filter(Boolean).map(othersOf);
  return b => L.some(S => S.has(b));
}
function othersOf(B) {
  let others = halves.get(B);
  if (!others) {
    others = new Set();
    const at = new Map(), key = s => [s.src, s.nm, s.fo || 0, s.x0, s.y0, s.z0 || 0, s.dx, s.dy, s.len].map(v => typeof v === 'number' ? v.toPrecision(8) : v).join();
    if (B && B.some(s => s.pol)) for (const s of B) if (!s.fan) { const k = key(s), q = at.get(k) || at.set(k, [[], []]).get(k); q[s.pol ? 1 : 0].push(s); }
    for (const [p, s] of at.values()) if (p.length && s.length) for (const b2 of Math.max(...s.map(x => x.w)) > Math.max(...p.map(x => x.w)) ? p : s) others.add(b2);
    halves.set(B, others);
  }
  return others;
}
/* the strongest ray of each source on a tab, by source id: a ray's brightness is against its own
   launch, so a fibre tip fed through a lossy network is as bright as a laser, and a return beam
   or a window's reflection is fainter than the beam it came off (a kept ray is never drawn at
   no brightness at all: the faintest level is one step) */
export function rayTops(rays, tab) {
  const tops = new Map();
  for (const r of rays.base || rays) if (r.bench === tab && r.w > (tops.get(r.src) || 0)) tops.set(r.src, r.w);
  return tops;
}
/* and all of them thinned where there are many (a dense fan, a cavity's hundreds of passes),
   so the glow adds up to a beam rather than a block */
export const rayDensity = segs => Math.min(1, Math.max(0.08, Math.sqrt(600 / Math.max(1, segs))));
/* how many straight legs a ray's line has (two points: one), for that count: a ray bent smoothly through a graded glass
   is hundreds of short steps but one line on the bench, so steps that carry on within a degree of the last count as
   the same leg. Kept for the ray. */
const legCount = new WeakMap();
export function rayLegs(r) {
  let n = legCount.get(r);
  if (n !== undefined) return n;
  const p = r.pts; n = p.length >= 4 ? 1 : 0;
  for (let i = 4; i + 1 < p.length; i += 2) {
    const ax = p[i - 2] - p[i - 4], ay = p[i - 1] - p[i - 3], bx = p[i] - p[i - 2], by = p[i + 1] - p[i - 1], d = ax * bx + ay * by;
    if (!(d > 0 && Math.abs(ax * by - ay * bx) < 0.0175 * d)) n++;
  }
  legCount.set(r, n);
  return n;
}

/* A part's outline in its own frame (mm): the body a label sits under and the view fits around, a figure's edges and
   its names keep off. Bodies are their rectangle or polygon; a part drawn as its solid from above (partBody) is as deep
   as that drawing; only a plane with no body (a link plane) is a line across the beam. */
export function bodyOutline(el) {
  const r = halfSize(el);
  const rect = (x0, x1, b) => [[x0, -b], [x1, -b], [x1, b], [x0, b]];
  if (el.type === 'source') { if (el.mmw && !el.mmw.part) return rect(hornShape(el).back, 0, r); const { L, hw } = srcBody(el); return rect(-L, 0, hw); }
  if (el.type === 'cube' || el.type === 'prism') return polyVerts(el);
  if (el.type === 'lens') { const ss = elementSurfaces(el); return rect(Math.min(...ss.map(s => s.xmin)), Math.max(...ss.map(s => s.xmax)), r); }
  if (el.type === 'crystal') return crystalGeom(el).outline;
  if (el.type === 'stl') return meshHull(el);
  if (el.type === 'cell') return rect(-el.cellLen / 2, el.cellLen / 2, r);
  if (el.type === 'nlc') return rect(-el.nlLen / 2, el.nlLen / 2, r);
  if (el.type === 'fcomp') return rect(-fcLen(el) / 2, fcLen(el) / 2, r);
  if (el.type === 'elec' && el.kind !== 'node') { const F = ELEC.fit(el); return rect(-F.len / 2, F.len / 2, r); }
  if (el.type === 'elec' || el.type === 'pic') return rect(-7, 7, r);
  if (el.type === 'chopper') return rect(-2.5, 2.5, r);
  if (el.type === 'particle') return rect(-r, r, r);
  if (el.type === 'spectrometer') return rect(-SPEC_L, 0, SPEC_W / 2);
  if (el.type === 'fibre') return rect(portsOfOptic(el)[0].x, 0, Math.max(el.length / 2, 0.6));      // its ferrule, and the fibre out of its back as far as its port
  if (el.retro) return [[0, -r], [-elementSurfaces(el)[0].retro, 0], [0, r]];       // a corner cube: the triangle its mirrors close
  const views = partBody(el);
  if (!views) return [[0, -r], [0, r]];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const { v } of views) for (const P of v.loops) for (let i = 0; i < P.length; i += 2) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
  return x1 >= x0 ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] : [[0, -r], [0, r]];
}
/* the body a part is drawn with, from above, as its views (bodyViews): a mirror's (its glass, then its face), a plate's, a
   modulator's, a detector's; null for a part drawn some other way */
export function partBody(el) {
  if (el.type === 'mirror') return el.film || el.retro ? null : bodyViews(el, () => { const M = mirrorSolid(el, elementSurfaces(el)[0]); return [{ T: M.T, back: M.back }, { T: M.F }]; }, 384);
  return NET_3D.has(el.type) || el.type === 'stl' || el.type === 'fibre' ? null : bodyViews(el, () => partSolids(el));
}
/* that outline's bounding box on the bench (world mm) */
export function worldBox(el) {
  const f = frame(el);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [u, v] of bodyOutline(el)) { const [x, y] = toWorld(f, u, v); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, x1, y0, y1 };
}
/* that box on the canvas (px) with the marks drawn just outside the body, which keep their size on the canvas however far
   out it is zoomed: a screen's ticks, a grating's rulings, the sign beside a plate that shows its axis (sign: that too) */
export function drawnBox(el, sign) {
  const b = worldBox(el), m = el.type === 'screen' || el.type === 'grating' ? 6 : 0;
  let x0 = sx(b.x0) - m, y0 = sy(b.y1) - m, x1 = sx(b.x1) + m, y1 = sy(b.y0) + m;
  if (sign && (el.type === 'waveplate' || el.type === 'polariser') && !el.mod) {
    const [wx, wy] = toWorld(frame(el), 0, el.length / 2 + 9 / V().scale), X = sx(wx), Y = sy(wy);
    x0 = Math.min(x0, X - 8); x1 = Math.max(x1, X + 8); y0 = Math.min(y0, Y - 8); y1 = Math.max(y1, Y + 8);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function halfSize(el) {
  if (el.type === 'draw') return drawHalf(el);
  if (el.type === 'fcomp') return fcDepth(el) / 2 + 1;
  if (el.type === 'pic') return PIC.halfSize(el);                                             // PIC hook
  if (el.type === 'elec') return ELEC.halfSize(el);                                           // ELEC hook
  if (el.type === 'chopper') return el.length / 2 + 5;                                        // ELEC hook
  if (el.type === 'particle') return 17 / V().scale;                                         // a sign that keeps its size on the page (ui/parts/particle.js)
  if (el.type === 'stl') return Math.max(1, ...meshHull(el).map(p => Math.hypot(p[0], p[1])));
  if (el.type === 'lens') return el.diameter / 2;
  if (el.type === 'source') return srcBody(el).hw;
  if (el.type === 'stop') return el.outer / 2;
  if (el.type === 'block') return Math.hypot(el.length / 2 + 3, el.depth / 2 + 1.5);
  if (el.type === 'waveplate' || el.type === 'polariser') return el.length / 2;
  if (el.type === 'cube') return el.size / Math.SQRT2;
  if (el.type === 'prism') return el.shape === 'window' ? Math.hypot(el.size, el.thickness) / 2 : el.shape === 'dove' ? el.size * DOVE_RATIO / 2 : el.size * 0.72;
  if (el.type === 'crystal') { const o = crystalGeom(el).outline; return Math.max(...o.map(v => Math.hypot(v[0], v[1]))); }
  if (detHoused(el)) { const B = detBox(el); return Math.max(-B.y0, B.y1); }
  if (isHoused(el)) return rotatorOD(el) / 2;
  if (el.type === 'ccd') return ccdBody(el)[3];
  if (el.type === 'detector') return Math.max(el.length / 2 + 1.5, 4);
  if (el.type === 'spectrometer') return SPEC_L;
  if (el.type === 'fibre') return Math.max(el.length / 2, 3);
  if (el.type === 'cell') return el.length / 2 + 3;          // its label goes under the tube
  if (el.type === 'nlc') return Math.max(el.length / 2, 1) + 2;
  return el.length / 2;
}
function elementExtentPx(el) {
  const s = V().scale;
  if (el.type === 'source') return Math.max(30, srcBody(el).hw * s + 14);
  return Math.max(34, halfSize(el) * s + 20);
}
/* the part the turn handle is on: the one part picked, or the optic of a mounted optic picked whole (null: none) */
export function handleEl() {
  const el = selected(); if (!el) return null;
  if (hooks.boxGroup(el)) return null; // Box rotation is a rigid operation via its panel, menu or R key.
  if (!extraSel.size) return el;
  const HW = heldWhole(selection()); return HW ? HW.optic : null;
}
/* the base's own handle, for a part in a stock holder with a base: on a wider circle about the post it stands on, out
   along the way the base runs, so the base is turned on the table without picking it. { cx, cy, r, x, y } in px, or null */
export function baseHandlePos(el) {
  if (!el || !el.held || typeof el.held.base !== 'number') return null;
  const H = holderOf(el), P = H && H.bodies.some(b => b.stock && b.stock.piece === 'base') ? holderPost(el) : null; if (!P) return null;
  const cx = sx(P.x), cy = sy(P.y), r = elementExtentPx(el) + Math.hypot(cx - sx(el.x), cy - sy(el.y)) + 22, a = (el.held.base + 90) * deg;
  return { cx, cy, r, x: cx + Math.cos(a) * r, y: cy - Math.sin(a) * r };
}
export function handlePos(el) {
  const r = elementExtentPx(el);
  const a = el.angle * deg;
  return [sx(el.x) + Math.cos(a) * r, sy(el.y) - Math.sin(a) * r];
}

/* parts' names, in mm on the bench: set once, from how they looked at the zoom the bench was first
   drawn at (11 px), and kept with it; View > Larger or Smaller names changes it */
function labelMm() {
  if (!(project.labelMm > 0)) project.labelMm = +(11 / V().scale).toPrecision(3);
  return project.labelMm;
}
export function labelSize(f) {
  if (project.labelFixed) project.labelPx = clamp(Math.round((project.labelPx || 12) * f), 6, 40);
  else project.labelMm = +(labelMm() * f).toPrecision(3);
  scheduleSave(); requestRender();
}
/* names a fixed size on the screen (project.labelFixed, labelPx px) rather than on the bench: the same at any zoom */
export function labelFixedSet(on) {
  project.labelFixed = !!on;
  if (on && !(project.labelPx > 0)) project.labelPx = 12;
  const b = document.getElementById('btnNamesFixed');
  if (b) b.setAttribute('aria-checked', on ? 'true' : 'false');
  scheduleSave(); requestRender();
}
/* names shown or hidden on the 2D bench (project.labelHide), kept with it; a figure has its own choice */
export function labelHideSet(on) {
  if (on) project.labelHide = true; else delete project.labelHide;
  const b = document.getElementById('btnNames');
  if (b) b.setAttribute('aria-checked', on ? 'false' : 'true');
  scheduleSave(); requestRender();
}
/* a ringed red ! on a part whose import made assumptions (see partAssumptions); not in exports */
function drawAssumed(els) {
  if (exporting) return;
  for (const el of els) {
    if (el.type !== 'lens' && el.type !== 'mirror' && el.type !== 'prism' && el.type !== 'cube' && !el.assumed) continue;
    if (!partAssumptions(el).length) continue;
    const r = Math.max(4, halfSize(el)), X = sx(el.x) + Math.min(r * V().scale * 0.75, 60) + 6, Y = sy(el.y) - Math.min(r * V().scale * 0.75, 60) - 6;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(X, Y, 8, 0, 2 * Math.PI);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#d7263d'; ctx.stroke();
    ctx.fillStyle = '#d7263d'; ctx.font = '700 12px ' + getCss('--jek-sans'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('!', X, Y + 0.5);
    ctx.restore();
  }
}
/* Names on a small, crowded view (the parts drawn small beside the letters): one shows only where there is room for it, by
   its own part, clear of the other names and of the other parts; else it is left out. The chosen parts' names and the one
   pointed at always show. Closer in, every name shows, as ever. */
let namePointed = null, namesSmall = false;
export function pointName(id) { if (id === namePointed) return; namePointed = id; if (namesSmall) requestRender(); }
function drawLabels() {
  const sans = figure && figure.font || getCss('--jek-sans');
  ctx.textAlign = 'center';
  labelBoxes.clear();
  const taken = portLabelBoxes.splice(0);
  /* a figure's names set as a figure's are (figure.tidy): all one size, whatever each was scaled to on the screen;
     each beside its part where it is clear of every part and every other name (under it, over it, at either side,
     then further out), and one that had to go further than beside its part joined to it by a thin line */
  const tidy = !!(figure && figure.tidy);
  const bodies = tidy ? project.elements.filter(e => onTab(e) && e.type !== 'draw' && !(e.type === 'elec' && e.kind === 'node')).map(e => { const b = drawnBox(e, true), m = 0.2 * figure.labelPx; return { x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m }; }) : [];   // a thin part still has a body to keep off
  const nameOf = el => figure && figure.numbers ? String(figure.numbers.get(el.id) ?? '') : tidy ? figName(el) : el.name;      // a figure with a key: the part's number
  const spots = new Map();
  if (tidy) {
    const fs = figure.labelPx, u = fs / 11, lh = 13 * u, gap = 0.5 * fs, placed = [];
    ctx.font = +fs.toFixed(3) + 'px ' + sans;
    const over = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    /* a figure's numbers are kept off the light and the fibres too (a number on a beam reads as part of it): where the
       rays and the fibres run, in cells half a line across; a place on them counts as taken while a clear one is left */
    const cell = lh / 2, lit = new Set();
    if (figure.numbers) {
      const mark = (ax, ay, bx, by) => {
        // the part of the line on the canvas (a ray runs far off it)
        let t0 = 0, t1 = 1;
        for (const [p, d, lo, hi] of [[ax, bx - ax, -lh, W + lh], [ay, by - ay, -lh, H + lh]]) {
          if (Math.abs(d) < 1e-12) { if (p < lo || p > hi) return; continue; }
          const a = (lo - p) / d, b = (hi - p) / d; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
        }
        if (t1 < t0) return;
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * (t1 - t0) / (0.5 * cell)));
        for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; lit.add(Math.floor((ax + (bx - ax) * t) / cell) + ',' + Math.floor((ay + (by - ay) * t) / cell)); }
      };
      if (!figure.noLight) for (const r of lastTrace.rays || []) { if (r.bench !== project.tab) continue; const q = r.pts; for (let i = 2; i + 1 < q.length; i += 2) mark(sx(q[i - 2]), sy(q[i - 1]), sx(q[i]), sy(q[i + 1])); }
      for (const F of project.fibres || []) { const A = getEl(F.a[0]), B = getEl(F.b[0]); if (!A || !B || !onTab(A) || !onTab(B)) continue; const q = F.path && F.path.length > 1 ? F.path : [A, B]; for (let i = 1; i < q.length; i++) mark(sx(q[i - 1].x), sy(q[i - 1].y), sx(q[i].x), sy(q[i].y)); }
    }
    const onLight = b => { if (!lit.size) return 0; let n = 0; for (let i = Math.floor(b.x / cell); i <= Math.floor((b.x + b.w) / cell); i++) for (let j = Math.floor(b.y / cell); j <= Math.floor((b.y + b.h) / cell); j++) if (lit.has(i + ',' + j)) n++; return n * cell * cell; };
    let soft = true;                                                   // off once a part has no place clear of the light: then only the parts and names count
    const cost = (it, x, y) => { const b = { x: x - it.w / 2 - gap, y: y - 10 * u, w: it.w + 2 * gap, h: lh }; let c = 0; for (const o of placed) c += over(b, o); for (const o of taken) c += over(b, o); for (const o of bodies) c += over(b, o); if (soft) c += onLight({ x: x - it.w / 2, y: y - 9 * u, w: it.w, h: 11 * u }); return c; };
    const ring = (it, r) => {
      const bx = it.bx, d = 0.35 * fs + r * lh, cx = bx.x + bx.w / 2, below = bx.y + bx.h + d + 10 * u, above = bx.y - d - 3 * u, mid = bx.y + bx.h / 2 + 3.5 * u, right = bx.x + bx.w + d + gap + it.w / 2, left = bx.x - d - gap - it.w / 2;
      // under and over it, centred or with an end of the name at an end of the part; at either side; at the corners
      const la = bx.x + it.w / 2, ra = bx.x + bx.w - it.w / 2;
      return [[cx, below], [cx, above], [right, mid], [left, mid], [la, below], [ra, below], [la, above], [ra, above], [right, below], [left, below], [right, above], [left, above]];
    };
    let far = 0, clash = 0;
    // the line from a name to its part, when it is further than beside it: from the name's nearest edge to the part's
    const leadOf = (it, c) => {
      const X = c[0], Y = c[1], bx = it.bx, lb = { x: X - it.w / 2, y: Y - 10 * u, w: it.w, h: lh }, near = (v, a, b) => Math.min(b, Math.max(a, v));
      const px = near(X, bx.x, bx.x + bx.w), py = near(Y - 3.5 * u, bx.y, bx.y + bx.h), qx = near(px, lb.x, lb.x + lb.w), qy = near(py, lb.y, lb.y + lb.h);
      return Math.hypot(px - qx, py - qy) > 1.1 * lh ? [qx, qy, px, py] : null;
    };
    const leads = [];
    const fix = (it, c) => {
      const X = c[0], Y = c[1], lead = leadOf(it, c);
      if (lead) { far++; leads.push(lead); }
      spots.set(it.el.id, { X, Y, lead }); placed.push({ x: X - it.w / 2, y: Y - 10 * u, w: it.w, h: lh });
    };
    // does a line cross a box, or another line (so a name's line is not led through a part, a name or another's line)
    const segSeg = (a, b) => { const d = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]), A = [a[0], a[1]], B = [a[2], a[3]], C = [b[0], b[1]], D = [b[2], b[3]]; return d(A, B, C) * d(A, B, D) < 0 && d(C, D, A) * d(C, D, B) < 0; };
    const segBox = (l, o) => { const inb = (x, y) => x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h; if (inb(l[0], l[1]) || inb(l[2], l[3])) return true; const x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h; return [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].some(e => segSeg(l, e)); };
    const list = project.elements.filter(e => onTab(e) && !benchHidden(e) && e.type !== 'draw' && !(e.type === 'elec' && e.kind === 'node') && !(e.type === 'stl' && e.group && holderOf(e)) && !(figure.unnamed && figure.unnamed.has(e.id))).map(el => { const b = drawnBox(el); return { el, w: ctx.measureText(nameOf(el)).width, bx: b }; });
    // every name first tried beside its own part (where it was put on the bench, if that is clear at this size), so one
    // name's detour never takes the place beside another part; then those left over, further out
    /* one setting of every name. released: names put somewhere by hand on the bench that are set as the rest are */
    const layout = released => {
    placed.length = 0; leads.length = 0; far = 0; clash = 0; spots.clear();
    const rest = [], hand = new Map();
    for (const it of list) {
      const el = it.el, byHand = el.label && !figure.numbers && !released.has(el.id), c0 = (byHand ? [[sx(el.x + el.label.dx), sy(el.y + el.label.dy)]] : []).concat(ring(it, 0));
      const c = c0.find(q => cost(it, q[0], q[1]) === 0);
      if (c) { fix(it, c); if (byHand && c === c0[0]) hand.set(el.id, placed[placed.length - 1]); } else rest.push(it);
    }
    for (const it of rest) {
      // of the clear places out to six lines away, the one whose line to the part is shortest and crosses least
      // (a part, a name, another name's line); with none clear, the place that lies on least
      let best = null, bc = Infinity, bs = Infinity;
      const own = { x: it.bx.x - 1, y: it.bx.y - 1, w: it.bx.w + 2, h: it.bx.h + 2 };
      const seek = () => { for (let r = 0; r < 7; r++) for (const q of ring(it, r)) {
        const v = cost(it, q[0], q[1]);
        if (v > 0) { if (bs === Infinity && v < bc - 1e-9) { bc = v; best = q; } continue; }
        const l = leadOf(it, q);
        let sc = 0;
        if (l) { sc = Math.hypot(l[0] - l[2], l[1] - l[3]); for (const o of bodies) if (!(o.x < own.x + own.w && own.x < o.x + o.w && o.y < own.y + own.h && own.y < o.y + o.h) && segBox(l, o)) sc += 40 * lh; for (const o of placed) if (segBox(l, o)) sc += 40 * lh; for (const o of leads) if (segSeg(l, o)) sc += 40 * lh; }
        if (sc < bs) { bs = sc; best = q; bc = 0; }
      } };
      seek();
      if (bc > 0 && lit.size) { soft = false; best = null; bc = Infinity; bs = Infinity; try { seek(); } finally { soft = true; } }   // nowhere clear of the light: on it, clear of the parts and the names
      if (bc > 0) clash++;
      fix(it, best);
    }
    return { far, clash, hand };
    };
    /* A name placed by hand on the bench keeps its place on the figure while that costs nothing. Where it stands in the
       places beside another part, whose name then has to be led out on a line, it is set as the others are instead,
       if that leaves fewer names led out and none more lying on something. */
    let rel = new Set(), res = layout(rel);
    for (let k = 0; k < 6 && res.far > 0 && res.hand.size; k++) {
      const more = new Set(rel);
      for (const it of list) {
        const sp = spots.get(it.el.id);
        if (!sp || !sp.lead) continue;
        for (const q of ring(it, 0)) { const b = { x: q[0] - it.w / 2 - gap, y: q[1] - 10 * u, w: it.w + 2 * gap, h: lh }; for (const [id, hb] of res.hand) if (over(b, hb) > 0) more.add(id); }
      }
      if (more.size === rel.size) break;
      const was = res, got = layout(more);
      if (got.far < was.far && got.clash <= was.clash) { rel = more; res = got; } else { res = layout(rel); break; }
    }
    figure.placed = { n: list.length, far, clash };              // how it went: a crowded figure is given numbers and a key (io/figure.js)
  }
  const seen = new Map(), boxOf = el => { let b = seen.get(el); if (!b) seen.set(el, b = worldBox(el)); return b; }, others = [];
  namesSmall = false;
  if (!figure && !exporting) {
    const s = V().scale, px = project.labelFixed ? project.labelPx || 12 : Math.min(26, Math.max(8, labelMm() * s)), wide = [];
    for (const el of project.elements) if (onTab(el) && el.type !== 'draw' && el.type !== 'stl' && !(el.type === 'elec' && el.kind === 'node') && !benchHidden(el)) {
      const b = boxOf(el); wide.push(Math.max(b.x1 - b.x0, b.y1 - b.y0) * s); others.push([el, b]);
    }
    namesSmall = wide.length > 1 && wide.sort((a, b) => a - b)[wide.length >> 1] < 3 * 13 / 11 * px;
  }
  const always = el => el.id === selectedId || extraSel.has(el.id) || el.id === namePointed || !!(textEdit && textEdit.el === el);
  for (const el of namesSmall ? [...project.elements.filter(always), ...project.elements.filter(e => !always(e))] : project.elements) {
    if (!onTab(el) || el.type === 'draw' || benchHidden(el)) continue;                   // a drawing has no label; a hidden part none shown
    if (el.type === 'stl' && el.group && holderOf(el) && !(el.id === selectedId && !extraSel.size)) continue;   // a holder's body is part of its optic: named only when picked alone
    if (figure && figure.unnamed && figure.unnamed.has(el.id)) continue;       // a figure's hardware, left unnamed
    if (el.type === 'elec' && el.kind === 'node' && !(el.id === selectedId || extraSel.has(el.id))) continue;   // ELEC hook: a node's name only when selected
    // its size on the bench, in mm, as everything drawn there: a figure looks the same at any
    // zoom; on the screen, kept readable (never tiny, never a banner) while the view is worked in
    const k = tidy ? 1 : el.label ? el.label.s : 1;
    let fs = labelMm() * V().scale * k;
    if (!exporting) fs = Math.min(26, Math.max(8, fs));
    if (project.labelFixed && !exporting) fs = (project.labelPx || 12) * k;      // a fixed size on the screen
    if (figure && figure.labelPx) fs = figure.labelPx * k;                // a figure's labels at its own size
    const u = fs / 11;
    // below the part's body, whichever way it is turned, centred under it
    const B = boxOf(el);
    let X = sx((B.x0 + B.x1) / 2), Y = sy(B.y0) + 14 * u + (el.type === 'lens' ? 4 * u : 0);
    // moved or scaled with the select tool: where it was put, at its size
    if (el.label) { X = sx(el.x + el.label.dx); Y = sy(el.y + el.label.dy); }
    ctx.font = +fs.toFixed(3) + 'px ' + sans;
    // two names in the same place: the later one steps down until clear
    const nm = nameOf(el), w = ctx.measureText(nm).width;
    // the lines under its name [colour, words]: a part not at the usual height, its height (see zOf; the light may stand as high, so not as above or below a beam); one tipped or
    // rolled out of the plane, by how much; where a link or a feed-through leads
    const under = [], d = el.z !== undefined ? el.z - BEAM_Z : 0;
    if (Math.abs(d) > 1e-9) under.push(['#ffb347', 'height ' + (+el.z.toPrecision(5)) + ' mm (usual ' + BEAM_Z + ')']);
    if (el.tip || el.roll) under.push(['#ffb347', [el.tip ? 'tipped ' + (el.tip > 0 ? 'up ' : 'down ') + (+Math.abs(el.tip).toPrecision(4)) + '\u00b0' : '', el.roll ? 'rolled ' + (+el.roll.toPrecision(4)) + '\u00b0' : ''].filter(Boolean).join(', ')]);
    if (el.type === 'link' || (el.type === 'fcomp' && el.kind === 'thru')) {
      const link = el.type === 'link', P = link ? linkPartner(el) : thruPartner(el);
      under.push([link ? P ? '#7fdcff' : 'rgba(127,220,255,0.55)' : P ? FIBRE_COLOUR : 'rgba(232,111,166,0.55)', P ? '\u21c4 ' + (P.bench === el.bench ? P.name : benchName(P.bench)) : '\u201c' + el.pair + '\u201d has no partner']);
    }
    const wide = Math.max(w, ...under.map(l => ctx.measureText(l[1]).width)), rows = 1 + under.length;
    // (on a figure, above the part too, before further down: a figure's names are large beside its parts)
    let lead = null;
    if (tidy) {
      const sp = spots.get(el.id); if (!sp) continue;
      X = sp.X; Y = sp.Y; lead = sp.lead;
    } else if (!el.label) {
      const Ya = sy(B.y1) - 4 * u - 13 * u * (rows - 1), tries = figure ? [Y, Ya, Y + 13 * u, Ya - 13 * u, Y + 26 * u, Ya - 26 * u] : [0, 1, 2, 3, 4, 5, 6, 7].map(k => Y + 13 * u * k);
      // clear of the others and the lines under them, with a word's gap either side: two names side by side never read as one
      const gap = 0.6 * fs, clear = y => { const box = { x: X - wide / 2 - gap, y: y - 10 * u, w: wide + 2 * gap, h: 13 * u * rows }; return ![...labelBoxes.values(), ...taken].some(b => box.x < b.x + b.w && b.x < box.x + box.w && box.y < b.y + b.h && b.y < box.y + box.h); };
      if (namesSmall && !always(el)) {
        // (a body it stands in, a chamber's, is no part beside it)
        const x0 = X - wide / 2, x1 = X + wide / 2, off = y => !others.some(([e, b]) => e !== el && x0 < sx(b.x1) && sx(b.x0) < x1 && y - 10 * u < sy(b.y0) && sy(b.y1) < y + 13 * u * rows - 10 * u && !(el.x > b.x0 && el.x < b.x1 && el.y > b.y0 && el.y < b.y1));
        const at = tries.slice(0, 2).find(y => clear(y) && off(y));
        if (at === undefined) continue;
        Y = at;
      } else Y = tries.find(clear) ?? (figure ? tries[tries.length - 1] : Y + 52 * u);
    }
    labelBoxes.set(el.id, { x: X - w / 2, y: Y - 10 * u, w, h: 13 * u, ax: X, ay: Y });
    if (under.length) taken.push({ x: X - wide / 2, y: Y + 3 * u, w: wide, h: 13 * u * under.length });
    if (textEdit && textEdit.el === el) continue;                          // being retyped in place
    if (fs < 2) continue;                                                  // too small to read at this zoom
    if (lead) { ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.strokeStyle = partsBw() ? BW_LINE : '#6b727a'; ctx.lineWidth = 0.6 * u;   /* (black on a black-and-white figure) */ ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(lead[0], lead[1]); ctx.lineTo(lead[2], lead[3]); ctx.stroke(); ctx.restore(); }
    // a plate of the bench's own colour under the name, so a beam or a part passing under it never runs through the letters
    ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = benchBg(); ctx.globalAlpha = 0.92; ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(X - w / 2 - 3 * u, Y - 10 * u, w + 6 * u, 13 * u, 3 * u); else ctx.rect(X - w / 2 - 3 * u, Y - 10 * u, w + 6 * u, 13 * u);
    ctx.fill(); ctx.restore();
    ctx.fillStyle = figure && figure.bg ? '#000' : el.id === selectedId || extraSel.has(el.id) ? '#ffffff' : 'rgba(255,255,255,0.5)';
    ctx.fillText(nm, X, Y);
    if (el.locked) drawLock(X + ctx.measureText(el.name).width / 2 + 8, Y - 4);
    under.forEach(([colour, words], k) => { ctx.fillStyle = colour; ctx.fillText(words, X, Y + 13 * u * (k + 1)); });
  }
}

/* a small padlock, for an element held in place */
function drawLock(X, Y) {
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(X, Y - 2, 2.6, Math.PI, 0); ctx.stroke();
  ctx.fillRect(X - 3.5, Y - 2, 7, 5.5); ctx.restore();
}
/* the elements selected, on this tab, the one the panel shows first */
export function selection() {
  const out = [], seen = new Set();
  for (const id of [selectedId, ...extraSel]) { const e = id && getEl(id); if (e && onTab(e) && !seen.has(id)) { seen.add(id); out.push(e); } }
  return out;
}
export function setSelection(list) {
  setSelectedId(list.length ? list[0].id : null);
  setExtraSel(new Set(list.slice(1).map(e => e.id)));
  selFibreId = null;
  renderPanel(); requestRender();
}
function drawSelection() {
  // the rest of a group: a dashed ring each
  for (const e of selection()) if (e.id !== selectedId && e.type !== 'draw') {
    ctx.strokeStyle = selInk(0.45); ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.arc(sx(e.x), sy(e.y), elementExtentPx(e), 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  // (an optic picked with its holder, as one part, has the optic's own handle: turned by it, its holder goes with it)
  const HW = extraSel.size ? heldWhole(selection()) : null, el = HW ? HW.optic : selected();
  if (!el || !onTab(el)) return;
  if (el.type === 'draw' || partsLocked()) return;            // a drawing's dashed box and handles; in Draw a part shows by its name's box
  if ((extraSel.size && !HW) || el.locked) {
    ctx.strokeStyle = selInk(0.7); ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.arc(sx(el.x), sy(el.y), elementExtentPx(el), 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    return;                              // a group turns from its panel or the menu, not a handle; a locked one not at all
  }
  const [hx, hy] = handlePos(el);
  const cx = sx(el.x), cy = sy(el.y);
  ctx.strokeStyle = selInk(0.45);
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(hx, hy); ctx.stroke();
  if (el.type !== 'draw') { ctx.beginPath(); ctx.arc(cx, cy, elementExtentPx(el), 0, Math.PI * 2); ctx.stroke(); }     // a drawing has its box
  ctx.setLineDash([]);
  ctx.fillStyle = getCss('--jek-cyan');
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(hx, hy, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = selInk();
  ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, Math.PI * 2); ctx.fill();
  // its base's handle: a wider ring about the post, a square knob out along the base, the colour of the turn handle
  const B = baseHandlePos(el);
  if (B) {
    ctx.strokeStyle = selInk(0.3); ctx.lineWidth = 1; ctx.setLineDash([2, 5]);
    ctx.beginPath(); ctx.arc(B.cx, B.cy, B.r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(B.cx, B.cy); ctx.lineTo(B.x, B.y); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = getCss('--jek-cyan'); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.rect(B.x - 6, B.y - 6, 12, 12); ctx.fill(); ctx.stroke();
  }
}

/* an assembly: a dashed box round its parts along its axis (one round each straight run of a folded
   one, the mirror in both), its name above it (red, and saying so, once its parts are no longer on one axis) */
function drawAssemblies() {
  const k = 1 / V().scale;
  for (const a of assemblies()) {
    const M = asmMembers(a).filter(onTab);
    if (!M.length) continue;
    const chk = asmCheck(M, asmWay(a)), ok = chk.ok, ink = ok ? '#f07a35' : '#e5484d';
    const ref = M.find(e => e.id === a.ref) || M[0], ang = (ref.angle + (a.rev ? 180 : 0)) * deg;
    // the runs: the parts between mirrors, each along the light's way through it (the mirror ends one and starts the next)
    let runs = [{ els: M, ang }];
    if (ok && chk.folded) {
      const byId = new Map(M.map(e => [e.id, e]));
      runs = []; let cur = [];
      chk.order.forEach((id, i) => {
        const e = byId.get(id);
        if (!e) return;
        cur.push(e);
        if (e.type === 'mirror') { runs.push({ els: cur, d: chk.dirs[i] }); cur = [e]; }
        else if (i === chk.order.length - 1) runs.push({ els: cur, d: chk.dirs[i] });
      });
      runs = runs.filter(r => r.els.some(e => e.type !== 'mirror')).map(r => ({ els: r.els, ang: Math.atan2(r.d[1], r.d[0]) }));
      if (!runs.length) runs = [{ els: M, ang }];
    }
    let label = null;
    ctx.save();
    for (const run of runs) {
      const o = run.els[0], fA = { ox: o.x, oy: o.y, c: Math.cos(run.ang), s: Math.sin(run.ang) };
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const e of run.els) {
        const f = frame(e);
        for (const [p, q] of bodyOutline(e)) { const [x, y] = toWorld(f, p, q), [u, v] = toLocal(fA, x, y); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      }
      const m = 3 * k + 0.04 * Math.max(u1 - u0, v1 - v0);
      u0 -= m; u1 += m; v0 -= m; v1 += m;
      pathLocal(fA, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], true);
      ctx.fillStyle = ok ? 'rgba(240,122,53,0.06)' : 'rgba(229,72,77,0.07)'; ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 1.4; ctx.setLineDash([6, 4]); ctx.stroke(); ctx.setLineDash([]);
      // its name over the highest box's top edge, whichever way the axis runs on the page
      const corners = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => toWorld(fA, u, v)).map(([x, y]) => [sx(x), sy(y)]);
      const top = Math.min(...corners.map(c => c[1]));
      if (!label || top < label[1]) label = [corners.reduce((s2, c) => s2 + c[0], 0) / 4, top];
    }
    ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillStyle = ink;
    if (label) ctx.fillText(a.name + (ok ? '' : ' (no longer on one axis)'), label[0], label[1] - 4);
    ctx.restore();
  }
}

export function niceStep(target) {
  const p = Math.pow(10, Math.floor(Math.log10(target)));
  for (const m of [1, 2, 5, 10]) if (m * p >= target) return m * p;
  return 10 * p;
}
function drawScaleBar() {
  const x = 14, map = exporting ? null : document.getElementById('minimap'), room = map && !map.hidden ? map.offsetLeft - 8 : Infinity;
  ctx.font = '11px ' + getCss('--jek-mono');
  // (shorter where the map stands in the way of its end)
  let mm, px, words, end;
  for (const want of [90, 50, 25, 12]) { mm = niceStep(want / V().scale); px = mm * V().scale; words = fmtLen(mm); end = x + px + 8 + ctx.measureText(words).width; if (end + 6 <= room) break; }
  // above the bench's tabs, and above the switches at its foot where they come as far left as it does
  const y = H - (exporting ? 16 : clearOfSwitches(end + 8, 44, 10, W));
  // on a backing, so it reads over a part
  if (!exporting) { ctx.fillStyle = getCss('--rt-over'); ctx.beginPath(); ctx.roundRect(x - 6, y - 10, end - x + 12, 16, 4); ctx.fill(); }
  ctx.strokeStyle = lightLayer ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.7)';           // dark with its words on a light bench
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x, y); ctx.lineTo(x + px, y); ctx.lineTo(x + px, y - 5); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.textAlign = 'left';
  ctx.fillText(words, x + px + 8, y + 1);
}

const cssCache = {};
export function getCss(v) {
  if (!(v in cssCache)) cssCache[v] = getComputedStyle(document.documentElement).getPropertyValue(v).trim() || '#000';
  return cssCache[v];
}

/* A sweep's render held (ui/sweeps.js: one predicted to take long shows its bars alone until the whole cycle is ready):
   the bench, 2D and 3D, stays as it was drawn. drawCount: the frames drawn (the tests read it). */
let drawHeld = () => false;
// (a canvas just resized is cleared: it is drawn again at once, as it stands, even while a sweep is held)
let resizedSinceDraw = false;
export function setDrawHeld(f) { drawHeld = f; }
export let drawCount = 0;
export function render() {
  if (!W || !H || ((drawHeld() || (answers && !exporting)) && !resizedSinceDraw)) return;
  resizedSinceDraw = false;
  drawCount++;
  // a view newly on the screen (a bench opened, a tab switched to) is the one a later resize keeps in place, once the
  // bench is the size it is drawn at (a resize still to come, as the panels change, leaves the new view as saved)
  if (V() !== benchMidView) { const r = stage.getBoundingClientRect(); if (r.width === W && r.height === H) { benchMid = r.left + r.width / 2; benchMidY = r.top + r.height / 2; benchMidView = V(); benchMidOf = project; } }
  // stale: the bench moved on and a background trace is catching up; the last whole trace is drawn meanwhile, all of its
  // light, and read as it came (page/workers.js takeBehind): a field for the bench as it is now waits for its own trace
  const stale = traceLater();
  document.body.classList.toggle('rt-behind', stale && lightBehind());
  if (!stale) scatterKeepUp();       // a Particle part's scattered light, where the bench has moved on from it
  phosphorKick();                    // a phosphor screen's glow moves on with the light
  // a tab shown in 3D draws there instead (the 2D bench under it waits)
  let in3d = false;
  try { V3D.sync(); in3d = V3D.active(); } catch (e) { in3d = false; }
  lightSwitchShown(); sweepZoomSaid();
  // (the empty bench's note is looked at in 3D too: a part added there takes it away)
  // (a figure is of the bench from above whichever view is up: recorded, it is drawn here all the same)
  if (in3d && !exporting) { if (!stale) updateReadouts(); updateEmpty(); return; }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // a light bench: the parts as ever, the words dark, the light stronger (see benchLight)
  lightLayer = benchLight(); inBench = true;
  if (lightLayer) ctx.fillText = inkedText;
  try { asOne(() => renderAll(stale)); } finally { if (ctx.fillText === inkedText) delete ctx.fillText; lightLayer = false; inBench = false; }
  if (!stale) updateReadouts();
}
/* a part hidden (the eye in the parts list, hide3d): not drawn on the bench, 2D or 3D, and its name not shown; the light
   still meets it. Chosen in the list, it is drawn faintly, so the choice can be seen. */
export const benchHidden = e => hooks.boxHidden(e) || (!!e.hide3d && !(e.id === selectedId || extraSel.has(e.id)));
function renderAll(stale) {
  drawBench();
  const order = { lens: 0, prism: 0, cube: 0, crystal: 0, mirror: 1, grating: 1, screen: 2, stop: 2, block: 2, waveplate: 2, polariser: 2,
    mask: 2, fibre: 2, detector: 2, ccd: 2, faraday: 2, isolator: 2, filter: 2, gain: 2, cell: 1, nlc: 1, link: 2, fcomp: 2, pic: 2, aom: 2, eom: 2, chopper: 2, elec: 2, source: 3, stl: -1, draw: 0, particle: 2 };
  // (imported bodies first, the lowest of them first: a mount under the optic it holds, a post under the mount on it)
  const tops = new Map(), top = e => { if (!tops.has(e)) tops.set(e, bodyTop(e, zOf(e))); return tops.get(e); };
  const els = project.elements.filter(e => onTab(e) && !benchHidden(e)).sort((a, b) => order[a.type] - order[b.type] || (a.type === 'stl' && b.type === 'stl' ? top(a) - top(b) : 0));
  for (const el of els) if (el.type === 'draw' && el.layer === 'under') draw(el);
  drawFibres();
  for (const el of els) if (el.type !== 'source' && el.type !== 'draw' && el.type !== 'particle') draw(el);
  // (a particle's scattered field under the rays: laid on paper, over them it would tint the beam's rays)
  drawScatField();
  // (the rays traced: every source's in Rays, a source's with no beam in the others)
  if (lightOf().trail && !exporting) drawTrail();
  drawRays();
  drawScatFans();
  // (a particle is a dot on a beam: drawn over the light, where it can be seen)
  for (const el of els) if (el.type === 'particle') draw(el);
  setCloseupOn(drawCloseup(stale));
  const fieldShown = closeupOn ? new Set(popSources().map(e => e.id)) : drawPop(stale);
  fieldCutShown();
  drawBeams(fieldShown);
  // (the boxes over the light: under a cover it is out of sight, as the parts are; it shows again at the cover's holes)
  hooks.boxDraw(ctx);
  // (the parts' outlines over the light)
  for (const el of els) if (el.type !== 'source' && el.type !== 'draw' && el.type !== 'particle' && el.type !== 'link' && el.type !== 'stl' && !NET_3D.has(el.type)) drawLines(el);
  for (const el of els) if (el.type === 'source') draw(el);
  for (const el of els) if (el.type === 'draw' && el.layer === 'over') draw(el);
  if (!exporting) for (const el of ghosts) draw(el);
  drawAssemblies();
  drawAssumed(els);
  if (figure ? figure.labels !== false : !project.labelHide) drawLabels(); else { labelBoxes.clear(); portLabelBoxes.length = 0; }
  drawMeasures();
  updateEmpty();
  if (!exporting && drag && drag.mode === 'box' && drag.cur) {
    const x0 = Math.min(drag.px0, drag.cur[0]), y0 = Math.min(drag.py0, drag.cur[1]);
    ctx.save(); ctx.fillStyle = 'rgba(127,220,255,0.08)'; ctx.strokeStyle = 'rgba(127,220,255,0.8)'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
    ctx.fillRect(x0, y0, Math.abs(drag.cur[0] - drag.px0), Math.abs(drag.cur[1] - drag.py0));
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, Math.abs(drag.cur[0] - drag.px0), Math.abs(drag.cur[1] - drag.py0)); ctx.restore();
  }
  if (!exporting && guides) {
    // the alignment guides of a part being dragged (ui/pointer.js alignDrag)
    ctx.save(); ctx.strokeStyle = lightLayer ? 'rgba(0,120,147,0.85)' : 'rgba(127,220,255,0.85)'; ctx.lineWidth = 1; ctx.setLineDash([5, 4]);
    ctx.beginPath(); for (const [x0, y0, x1, y1] of guides) { ctx.moveTo(sx(x0), sy(y0)); ctx.lineTo(sx(x1), sy(y1)); } ctx.stroke(); ctx.restore();
  }
  if (!exporting) { hooks.exerciseDraw(ctx); drawMinimap(); drawSelection(); drawToolOverlay(); hooks.boxTurnDraw(ctx); lookOver(); hooks.exerciseTick(); }
  if (!exporting) drawPortName();
  if (!figure) drawScaleBar();
  if (exporting && !thumbing && !figure) drawCredit();
}
/* on an exported picture: where it was made */
export let thumbing = false;                 // drawing My files' picture of the bench: no credit line
export function setThumbing(v) { return (thumbing = v); }
function drawCredit() {
  ctx.save();
  ctx.font = '11px ' + getCss('--jek-sans');
  ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillText('Made with JEKray \u00b7 jeksys.net', W - 10, H - 8);
  ctx.restore();
}
/* A thin plate seen edge-on: the shared look of the newer thin elements */
/* A fibre component: a box with its tag, and its ports */
/* Fibre components as schematic symbols, in rose, drawn in the part's own frame in mm with
   v down the page (u across): leads run in from the ports, and a value (a ratio, a loss, a
   shift) sits beside the symbol where it says something. The box is still what is clicked. */
/* A fibre component or an instrument at its real size (core/net-size.js), drawn from above as what it is: a 'tube' a steel
   tube with black ends and its pigtails curving out to its ports; 'paddles' a base with its end clamps, the fibre along
   it and each paddle seen from above (upright a thin bar, turned towards flat an ellipse, by its setting); a 'case' an
   instrument, grey, its front panel along its -y side and its symbol as a badge on top; a 'box' a module, dark, its
   symbol as a badge. F is its fit (size, footprint), H0 its symbol's own height, ink the palette's colour, sym(c) draws
   the symbol in its own frame (14 mm wide), ports its ports, tag a few words to show by a slim tube. */
export function drawNetBody(el, F, sel, ink, H0, sym, ports, tag) {
  const T = F.T, s = V().scale, c = ctx, L = T.L, D = T.D, hl = L / 2, hd = D / 2, edge = sel ? selInk() : ink, px = v => v / s;
  c.save(); c.translate(sx(el.x), sy(el.y)); c.rotate(-el.angle * deg); c.scale(s, s); c.lineJoin = 'round'; c.lineCap = 'round';
  const box = (x, y, w, h, fill, line, r = 0) => { c.beginPath(); if (r && c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); if (fill) { c.fillStyle = bodyFill(fill); c.fill(); } if (line) { c.strokeStyle = line; c.lineWidth = px(sel ? 2 : 1.1); c.stroke(); } };
  const jacket = partsBw() ? BW_LINE : JACKETS.smf;
  if (T.style === 'tube') {
    c.strokeStyle = jacket; c.lineWidth = px(sel ? 2.4 : 1.8);
    for (const p of ports) { if (p.elec) continue; const sg = Math.sign(p.x || 1), x0 = sg * hl, k = Math.max(0.5, (Math.abs(p.x) - hl) * 0.5); c.beginPath(); c.moveTo(x0, 0); c.bezierCurveTo(x0 + sg * k, 0, p.x - sg * k, -p.y, p.x, -p.y); c.stroke(); }
    // as its kind is made (as in 3D): steel, a printed band with its tag, a clear sleeve, a black cap, a hex sleeve
    const e = Math.min(4, L * 0.1), k = el.kind, band = ['iso', 'pol', 'pbs', 'fm', 'depol', 'circ'].includes(k);
    if (k === 'fbg') { box(-hl, -hd, L, D, null, edge); c.strokeStyle = jacket; c.lineWidth = px(1.6); c.beginPath(); c.moveTo(-hl, 0); c.lineTo(hl, 0); c.stroke(); c.fillStyle = '#b06a2a'; for (let q = -4; q <= 4; q++) c.fillRect(q * L * 0.05 - 0.15, -0.5, 0.3, 1); }
    else if (k === 'term') box(-hl, -hd, L, D, '#1c1f23', edge, D / 2);
    else if (k === 'thru') { c.beginPath(); c.moveTo(-hl, 0); c.lineTo(-hl + e, -hd); c.lineTo(hl - e, -hd); c.lineTo(hl, 0); c.lineTo(hl - e, hd); c.lineTo(-hl + e, hd); c.closePath(); c.fillStyle = bodyFill('#b9c0c5'); c.fill(); c.strokeStyle = edge; c.lineWidth = px(1.1); c.stroke(); }
    else {
      box(-hl, -hd, L, D, '#9aa3a9', edge);
      if (band) {
        const bl = L * 0.56; c.fillStyle = bodyFill('#efece4'); c.fillRect(-bl / 2, -hd, bl, D);
        c.fillStyle = '#1d1f22'; c.font = '700 ' + (D * 0.62) + 'px Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText({ iso: 'ISO', pol: 'POL', pbs: 'PBS', fm: 'FRM', depol: 'DEPOL', circ: 'CIR' }[k], k === 'iso' ? -bl * 0.15 : 0, 0.05);
        if (k === 'iso') { const ax = bl * 0.3; c.beginPath(); c.moveTo(ax + D * 0.45, 0); c.lineTo(ax - D * 0.2, -D * 0.32); c.lineTo(ax - D * 0.2, D * 0.32); c.closePath(); c.fill(); }
      }
    }
    if (k !== 'thru' && k !== 'term') { c.fillStyle = bodyFill('#1c1f23'); c.fillRect(-hl, -hd, e, D); c.fillRect(hl - e, -hd, e, D); }
    if (tag && s > 2.2 && !(figure && figure.tidy)) { c.fillStyle = ink; c.font = px(clamp(1.5 * s, 8, 11)) + 'px ' + getCss('--jek-mono'); c.textAlign = 'center'; c.textBaseline = 'bottom'; c.fillText(tag, 0, -hd - px(3)); }
  } else if (T.style === 'inline') {
    // a coaxial part as the catalogues sell it (as in 3D): a steel barrel with a gold SMA nut at each end and a printed band
    // with its kind (or its loss); a feedthrough a nickel barrel through its bulkhead flange, a hex nut against it
    const e = Math.min(6, L * 0.24), gold = bodyFill('#d8b25a'), hex = (x0, w, d) => { c.beginPath(); c.moveTo(x0, -d / 2 + d * 0.25); c.lineTo(x0 + w * 0.15, -d / 2); c.lineTo(x0 + w * 0.85, -d / 2); c.lineTo(x0 + w, -d / 2 + d * 0.25); c.lineTo(x0 + w, d / 2 - d * 0.25); c.lineTo(x0 + w * 0.85, d / 2); c.lineTo(x0 + w * 0.15, d / 2); c.lineTo(x0, d / 2 - d * 0.25); c.closePath(); c.fill(); c.strokeStyle = edge; c.lineWidth = px(0.9); c.stroke(); };
    if (el.kind === 'thru') {
      box(-hl, -hd * 0.45, L, hd * 0.9, '#c9ced2', edge, D * 0.1);
      c.fillStyle = bodyFill('#c4ccd2'); hex(-L * 0.18, L * 0.22, D * 0.82);
      box(-0.9, -hd, 1.8, D, '#1c1f23', edge);                                                // the panel it goes through
    } else {
      box(-hl + e, -hd * 0.86, L - 2 * e, D * 0.86, '#b9c0c5', edge, D * 0.15);
      const bl = (L - 2 * e) * 0.7; c.fillStyle = bodyFill('#efece4'); c.fillRect(-bl / 2, -hd * 0.86, bl, D * 0.86);
      c.fillStyle = gold; hex(-hl, e, D); hex(hl - e, e, D);
      const word = el.kind === 'att' ? +(+el.db).toPrecision(3) + ' dB' : { lpf: 'LPF', hpf: 'HPF', bpf: 'BPF' }[el.kind] || '';
      c.fillStyle = '#1d1f22'; c.font = '700 ' + Math.min(D * 0.5, bl / Math.max(3, word.length) * 1.5) + 'px Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(word, 0, 0.05);
    }
  } else if (T.style === 'paddles') {
    // seen from above as in 3D: the base, its end clamps, the fibre along its axis through a bearing under each paddle, and
    // each paddle a disc on a neck tipped about the fibre: upright a thin bar over the fibre, leaning out to one side as it
    // turns (its centre (neck + R) sin a out, a disc tipped by a seen as an ellipse R |sin a| across)
    box(-hl, -hd, L, D, '#262b30', edge, 3);
    for (const sg of [-1, 1]) box(sg > 0 ? hl - 10 : -hl, -6, 10, 12, '#1c1f23', null);
    c.strokeStyle = jacket; c.lineWidth = px(sel ? 2.4 : 1.8); c.beginPath(); c.moveTo(-hl, 0); c.lineTo(hl, 0); c.stroke();
    [el.a1, el.a2, el.a3].forEach((a, k) => {
      const R = 28, neck = 8, th = 5, x0 = (k - 1) * 60, sn = Math.sin((a || 0) * deg), cs = Math.abs(Math.cos((a || 0) * deg));
      const cy = (neck + R) * sn, ry = R * Math.abs(sn) + th / 2 * cs, blue = bodyFill('#141619');   // (black, as the paddles are)
      box(x0 - 7, -8, 14, 16, '#1c1f23', null);                                              // the bearing's block
      c.fillStyle = bodyFill('#b4bbc0'); c.fillRect(x0 - 6, -6, 12, 12);                      // its bearing, round the fibre
      c.fillStyle = blue; c.fillRect(x0 - 6, Math.min(0, (neck + 2) * sn) - th / 2 * cs, 12, Math.abs((neck + 2) * sn) + th * cs);   // the neck
      c.beginPath(); c.ellipse(x0, cy, R, ry, 0, 0, 2 * Math.PI); c.fillStyle = blue; c.fill(); c.strokeStyle = edge; c.lineWidth = px(sel ? 2 : 1); c.stroke();
      // the fibre round its rim, seen as the rim is
      c.beginPath(); c.ellipse(x0, cy, R - 0.6, Math.max(0.3, ry - th / 2 * cs - 0.3), 0, 0, 2 * Math.PI); c.strokeStyle = jacket; c.lineWidth = px(1); c.stroke();
    });
  } else {
    // as in 3D, in the manner of a classic instrument: a black body with rounded corners, a brushed silver plate inset on
    // its top with a line along its front in its family's colour (+y on the page is its -y), its symbol in dark ink on the plate
    const caseLike = T.style === 'case', m = Math.max(1.2, Math.min(L, D) * 0.04), r = Math.min(Math.min(L, D) * 0.12, 6);
    box(-hl, -hd, L, D, '#16181b', edge, r);
    // (brushed on the bench; flat silver in an exported figure, whose drawing has no gradients)
    const g = c.createLinearGradient ? c.createLinearGradient(-hl, -hd, hl, hd) : null;
    if (g) { g.addColorStop(0, '#dadde0'); g.addColorStop(0.55, '#c4c8cc'); g.addColorStop(1, '#d3d6d9'); }
    c.fillStyle = partsBw() ? BW_FILL : g || '#cfd2d6'; c.beginPath(); const pr = Math.max(0.4, r - m * 0.6); if (c.roundRect) c.roundRect(-hl + m, -hd + m, L - 2 * m, D - 2 * m, pr); else c.rect(-hl + m, -hd + m, L - 2 * m, D - 2 * m); c.fill();   // (its corners rounded as the body's)
    if (!partsBw()) { c.fillStyle = netAccent(el); c.fillRect(-hl + m, hd - m - Math.max(0.6, D * 0.06), L - 2 * m, Math.max(0.4, D * 0.02)); }   // (red for a fibre part, amber for an electronic one)
    if (caseLike) { const kw = (L - 2 * m) / 8; c.fillStyle = bodyFill('#2b2e33'); for (let q = 0; q < 8; q++) c.fillRect(-hl + m + (q + 0.2) * kw, hd - 0.4, kw * 0.6, 0.8); }   // (its keys' tops, seen over its front edge)
    // its connectors on its edges: a fibre's bulkhead, square; an electrical one's, round
    for (const p of ports) { c.fillStyle = bodyFill('#c4ccd2'); c.strokeStyle = edge; c.lineWidth = px(0.8); const ux = p.dx || 0, uy = p.dy || 0, x = p.x + ux * 1.25, y = -(p.y + uy * 1.25); c.beginPath(); if (p.elec) c.arc(x, y, Math.min(3, D * 0.08), 0, 2 * Math.PI); else c.rect(x - 1.25 - Math.abs(uy) * 1.5, y - 1.25 - Math.abs(ux) * 1.5, 2.5 + Math.abs(uy) * 3, 2.5 + Math.abs(ux) * 3); c.fill(); c.stroke(); }
    const kb = 0.62 * Math.min((L - 2 * m) / 14, (D - 2 * m) * 0.8 / H0);
    c.save(); c.translate(0, -D * 0.04); c.scale(kb, kb); c.strokeStyle = sel ? selInk() : partsBw() ? BW_LINE : '#1d1f22'; c.fillStyle = c.strokeStyle; c.lineWidth = px(1.3) / kb; sym(c); c.restore();
  }
  c.restore();
}
export const FSYM = (() => {
  const ln = (c, a, b, d, e) => { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); };
  const shape = (c, P, close = true) => { c.beginPath(); P.forEach(([u, v], i) => i ? c.lineTo(u, v) : c.moveTo(u, v)); if (close) { c.closePath(); dark(c); } c.stroke(); };
  // a symbol's dark body, filled on the bench and left as its outline on a part's silver plate
  const dark = c => { if (!onPlate) { dark(c); } };
  // (on a part's silver plate a box is its outline alone: filled, it read as a hole in the plate)
  let onPlate = false;
  const box = (c, a, b) => { if (!onPlate) return shape(c, [[-a, -b], [a, -b], [a, b], [-a, b]]); c.beginPath(); c.rect(-a, -b, 2 * a, 2 * b); c.stroke(); };
  const plated = (c, el, G) => { onPlate = true; try { G.draw(c, el); } finally { onPlate = false; } };
  const arrow = (c, a, b, d, e, h = 0.9) => { ln(c, a, b, d, e); const t = Math.atan2(e - b, d - a); shape(c, [[d - h * Math.cos(t - 0.45), e - h * Math.sin(t - 0.45)], [d, e], [d - h * Math.cos(t + 0.45), e - h * Math.sin(t + 0.45)]], false); };
  const hatch = (c, u, v0, v1, n) => { for (let i = 0; i < n; i++) { const v = v0 + (v1 - v0) * (i + 0.5) / n; ln(c, u, v, u + 1.1, v - 1.1); } };
  const fmtNm = nm => (+nm.toPrecision(6)) + ' nm';
  // each: draw(c, el), and the value shown, with where (v, mm down the page)
  const S = {
    laser: { draw(c, el) {
      if (el.led) {
        // an LED: the diode, its light leaving by two arrows, into the fibre at the right
        ln(c, -5, 0, -2, 0); ln(c, 2, 0, 7, 0);
        shape(c, [[-2, -2.2], [2, 0], [-2, 2.2]]); ln(c, 2, -2.2, 2, 2.2);
        const st = c.strokeStyle; c.strokeStyle = wavelengthColour(el.wavelength);
        arrow(c, -0.6, -2.4, 1.2, -4.2, 0.7); arrow(c, 1.2, -2.0, 3.0, -3.8, 0.7); c.strokeStyle = st;
        return;
      }
      // any laser: a gain medium between a high reflector and an output coupler, the beam leaving
      box(c, 2.6, 1.6); const w = c.lineWidth; c.lineWidth = w * 2; ln(c, -4, -3, -4, 3); c.lineWidth = w; hatch(c, -5.6, -3, 3, 4);
      ln(c, 4, -3, 4, 3);
      const st = c.strokeStyle; c.strokeStyle = wavelengthColour(el.wavelength); arrow(c, 4, 0, 6, 0); c.strokeStyle = st;
    }, val: el => [fmtNm(el.wavelength) + (el.led ? ', ' + (+el.bw.toPrecision(3)) + ' nm wide' : ''), 4.4] },
    split: { draw(c, el) {
      // the common port's fibre into a fan of branches, one to each port
      const N = el.ways, k = el.combine ? -1 : 1;
      ln(c, -7 * k, 0, -2 * k, 0);
      for (let i = 0; i < N; i++) { const v = -((N - 1) / 2 - i) * SPLIT_P; c.beginPath(); c.moveTo(-2 * k, 0); c.bezierCurveTo(1 * k, 0, 2 * k, v, 4.5 * k, v); c.lineTo(7 * k, v); c.stroke(); }
      c.beginPath(); c.arc(-2 * k, 0, 0.6, 0, 2 * Math.PI); c.fillStyle = c.strokeStyle; c.fill();
    }, val: el => [el.combine ? el.ways + '\u00d71' : '1\u00d7' + el.ways, -(fcH(el) / 2 + 1.4)] },
    coupler: { draw(c) {
      for (const sg of [-1, 1]) { c.beginPath(); c.moveTo(-7, sg * 2.25); c.bezierCurveTo(-2.5, sg * 2.25, -2, sg * 0.4, 0, sg * 0.4); c.bezierCurveTo(2, sg * 0.4, 2.5, sg * 2.25, 7, sg * 2.25); c.stroke(); }
    }, val: el => [Math.round(100 - el.ratio) + ':' + Math.round(el.ratio), -3.6] },
    wdm: { draw(c) {
      c.beginPath(); c.moveTo(-7, 0); c.lineTo(-1, 0); c.bezierCurveTo(2, 0, 3, -2.25, 7, -2.25); c.stroke();
      c.beginPath(); c.moveTo(-1, 0.3); c.bezierCurveTo(2, 0.3, 3, 2.25, 7, 2.25); c.stroke();
    }, val: el => ['λ ' + fmtNm(el.centre), 4.2] },
    circ: { draw(c) {
      ln(c, -7, 0, -2.6, 0); ln(c, 2.6, 0, 7, 0); ln(c, 0, 2.6, 0, 4.5);
      c.beginPath(); c.arc(0, 0, 2.6, 0, 2 * Math.PI); dark(c); c.stroke();
      c.beginPath(); c.arc(0, 0, 1.5, Math.PI * 0.85, Math.PI * 2.15); c.stroke();
      const a = Math.PI * 2.15; arrow(c, 1.5 * Math.cos(a - 0.3), 1.5 * Math.sin(a - 0.3), 1.5 * Math.cos(a), 1.5 * Math.sin(a), 0.7);
    } },
    iso: { draw(c) { ln(c, -7, 0, -3, 0); ln(c, 3, 0, 7, 0); box(c, 3, 2); arrow(c, -1.8, 0, 1.8, 0); } },
    voa: { draw(c) {
      ln(c, -7, 0, -3, 0); ln(c, 3, 0, 7, 0); box(c, 3, 2);
      shape(c, [[-2.2, 1.2], [-1.3, -1.2], [-0.4, 1.2], [0.5, -1.2], [1.4, 1.2], [2.2, -1]], false); arrow(c, -2, 2.6, 2.6, -2.6);
    }, val: el => [(+el.att.toPrecision(3)) + ' dB', 4.2] },
    pc: { draw(c) { ln(c, -7, 0, 7, 0); for (const u of [-3.2, 0, 3.2]) { c.beginPath(); c.arc(u, -1.5, 1.5, 0, 2 * Math.PI); c.stroke(); } } },
    pol: { draw(c, el) {
      ln(c, -7, 0, -2, 0); ln(c, 2, 0, 7, 0); box(c, 2, 3);
      ln(c, 0, -2.2, 0, 2.2); shape(c, [[-0.7, -1.4], [0, -2.2], [0.7, -1.4]], false); shape(c, [[-0.7, 1.4], [0, 2.2], [0.7, 1.4]], false);
    }, val: el => [(+el.axis.toPrecision(3)) + '°', 4.4] },
    fm: { draw(c) {
      ln(c, -7, 0, -1.2, 0);
      c.save(); c.translate(-0.2, 0); shape(c, [[-1, -1.3], [1, -1.3], [1, 1.3], [-1, 1.3]]); c.restore();
      const w = c.lineWidth; c.lineWidth = w * 1.8; ln(c, 1.8, -3.4, 1.8, 3.4); c.lineWidth = w; hatch(c, 1.8, -3.4, 3.4, 5);
    } },
    fbg: { draw(c) {
      ln(c, -7, 0, 7, 0); for (let u = -3; u <= 3.01; u += 1) ln(c, u, -1.4, u, 1.4);
      c.save(); c.setLineDash([0.5, 0.5]); c.lineWidth *= 0.6; c.strokeRect(-3.6, -1.9, 7.2, 3.8); c.restore();
    }, val: el => [fmtNm(el.centre), -3.4] },
    term: { draw(c) { ln(c, -7, 0, 0.6, 0); for (const u of [0.6, 1.8, 3]) ln(c, u, -2, u + 1.2, 2); } },
    pd: { draw(c, el) {
      if (el.balanced) {
        // two photodiodes back to back, the difference of their currents taken from between them
        for (const v of [-2.25, 2.25]) { ln(c, -7, v, -3, v); shape(c, [[-3, v - 1.5], [0, v], [-3, v + 1.5]]); ln(c, 0, v - 1.5, 0, v + 1.5); ln(c, 0, v, 2, v); }
        ln(c, 2, -2.25, 2, 2.25); ln(c, 2, 0, 4, 0); c.beginPath(); c.arc(2, 0, 0.5, 0, 2 * Math.PI); c.fillStyle = c.strokeStyle; c.fill();
        return;
      }
      ln(c, -7, 0, -3, 0); shape(c, [[-3, -2.8], [2, 0], [-3, 2.8]]); ln(c, 2, -2.8, 2, 2.8);
      arrow(c, -4.6, -4.4, -2.8, -2.6); arrow(c, -2.6, -4.4, -0.8, -2.6);
    } },
    pbs: { draw(c) {
      // a cube with its coating across it, the two polarisations leaving by two fibres
      ln(c, -7, 0, -2.6, 0); box(c, 2.6, 2.6); ln(c, -2.6, 2.6, 2.6, -2.6);
      c.beginPath(); c.moveTo(2.6, -0.6); c.bezierCurveTo(4.5, -0.6, 4.6, -2.25, 7, -2.25); c.stroke();
      c.beginPath(); c.moveTo(2.6, 0.6); c.bezierCurveTo(4.5, 0.6, 4.6, 2.25, 7, 2.25); c.stroke();
    }, val: el => [(+el.axis.toPrecision(3)) + '\u00b0', 4.4] },
    fmir: { draw(c) {
      ln(c, -7, 0, -0.7, 0); ln(c, 0.7, 0, 7, 0); c.beginPath(); c.rect(-0.7, -3, 1.4, 6); c.fillStyle = c.strokeStyle; c.fill();
    }, val: el => ['R ' + (+el.rmax.toPrecision(3)) + '%', 4.6] },
    switch: { draw(c, el) {
      // two blades on their pivots, set bar or cross
      for (const v of [-2.25, 2.25]) { ln(c, -7, v, -3, v); ln(c, 3, v, 7, v); }
      for (const [u, v] of [[-3, -2.25], [-3, 2.25], [3, -2.25], [3, 2.25]]) { c.beginPath(); c.arc(u, v, 0.5, 0, 2 * Math.PI); c.fillStyle = c.strokeStyle; c.fill(); }
      if (el.cross >= 0.5) { ln(c, -3, -2.25, 3, 2.25); ln(c, -3, 2.25, 3, -2.25); } else { ln(c, -3, -2.25, 3, -2.25); ln(c, -3, 2.25, 3, 2.25); }
    }, val: el => [el.cross >= 0.5 ? 'cross' : 'bar', 4.6] },
    delay: { draw(c) {
      // a trombone: the light out along a slide and back
      ln(c, -7, 0, -3.2, 0); ln(c, 3.2, 0, 7, 0); box(c, 3.2, 2.4);
      c.beginPath(); c.moveTo(-3.2, 0); c.lineTo(-2.2, 0); c.lineTo(-2.2, -1.2); c.lineTo(1.6, -1.2); c.lineTo(1.6, 1.2); c.lineTo(-2.2, 1.2); c.lineTo(-2.2, 0.4); c.stroke();
      arrow(c, 0.6, 0, 2.6, 0, 0.6);
    }, val: el => [(+el.delay.toPrecision(4)) + ' ps', 4.6] },
    stretch: { draw(c) {
      // fibre wound round a piezo drum
      ln(c, -7, 0, -2.6, 0); ln(c, 2.6, 0, 7, 0); c.beginPath(); c.arc(0, 0, 2.6, 0, 2 * Math.PI); dark(c); c.stroke();
      c.beginPath(); c.arc(0, 0, 1.4, 0, 2 * Math.PI); c.stroke();
    }, val: el => [(+el.phase.toPrecision(3)) + '\u00b0', 4.6] },
    tbf: { draw(c) {
      ln(c, -7, 0, -3.2, 0); ln(c, 3.2, 0, 7, 0); box(c, 3.2, 2.4);
      c.beginPath(); for (let i = 0; i <= 24; i++) { const u = -2.4 + 4.8 * i / 24, v = 1.4 - 2.6 * Math.exp(-((u / 0.8) ** 2)); i ? c.lineTo(u, v) : c.moveTo(u, v); } c.stroke();
      arrow(c, -1.6, 1.9, 1.6, 1.9, 0.5); arrow(c, 1.6, 1.9, -1.6, 1.9, 0.5);
    }, val: el => [(+el.centre.toPrecision(6)) + ' nm', 4.6] },
    depol: { draw(c) {
      // two crystals, their axes crossed at 45 degrees
      ln(c, -7, 0, -3.4, 0); ln(c, 3.4, 0, 7, 0);
      c.beginPath(); c.rect(-3.4, -2.4, 2.6, 4.8); dark(c); c.stroke(); c.beginPath(); c.rect(-0.4, -2.4, 3.8, 4.8); dark(c); c.stroke();
      ln(c, -2.9, 1.9, -1.3, -1.9); ln(c, 0.4, 0, 2.6, 0); ln(c, 1.5, -1.9, 1.5, 1.9);
    }, val: el => [(+el.dgd.toPrecision(3)) + ' ps', 4.6] },
    star: { draw(c, el) {
      // every input fanned into a mixing region and out to every output
      const M = el.ins, N = el.outs, h = Math.max(M, N) * SPLIT_P / 2;
      c.beginPath(); c.rect(-1.6, -h * 0.6 - 0.6, 3.2, 1.2 * h + 1.2); dark(c); c.stroke();
      for (let i = 0; i < M; i++) { const v = -((M - 1) / 2 - i) * SPLIT_P; c.beginPath(); c.moveTo(-7, v); c.bezierCurveTo(-4, v, -3.5, v * 0.6, -1.6, v * 0.6); c.stroke(); }
      for (let j = 0; j < N; j++) { const v = -((N - 1) / 2 - j) * SPLIT_P; c.beginPath(); c.moveTo(7, v); c.bezierCurveTo(4, v, 3.5, v * 0.6, 1.6, v * 0.6); c.stroke(); }
    }, val: el => [el.ins + '\u00d7' + el.outs, -(fcH(el) / 2 + 1.4)] },
    osa: { draw(c) {
      ln(c, -7, 0, -4.6, 0); box(c, 4.6, 3.4);
      c.beginPath(); c.moveTo(-3.6, 2.4); for (const [u, h] of [[-1.8, 3.8], [0.6, 2.2], [2.2, 1.2]]) { c.lineTo(u - 0.5, 2.4); c.lineTo(u, 2.4 - h); c.lineTo(u + 0.5, 2.4); } c.lineTo(3.6, 2.4); c.stroke();
    } },
    thru: { draw(c) {
      ln(c, -3, 0, 7, 0); c.beginPath(); c.rect(-0.6, -3.6, 1.2, 7.2); dark(c); c.stroke(); hatch(c, -2, -3.6, 3.6, 5);
    }, val: el => [el.pair, 4.6] },
    amp: { draw(c, el) {
      ln(c, -7, 0, -3.4, 0); ln(c, 3.4, 0, 7, 0);
      // a semiconductor amplifier: its chip, the gain stripe along it, both ways
      if (el.soa) { box(c, 3.4, 2.2); ln(c, -2.4, 0, 2.4, 0); shape(c, [[-1.2, -1.2], [1.2, 0], [-1.2, 1.2]]); return; }
      shape(c, [[-3.4, -3.6], [3.4, 0], [-3.4, 3.6]]);
    }, val: el => [(+el.g0.toPrecision(3)) + ' dB', 4.6] },
    aom: { draw(c) {
      ln(c, -7, 0, -3.2, 0); ln(c, 3.2, 0, 7, 0); box(c, 3.2, 2.2);
      for (const u of [-2, -0.7, 0.6, 1.9]) { c.beginPath(); c.moveTo(u, -1.6); c.quadraticCurveTo(u + 0.7, -0.8, u, 0); c.quadraticCurveTo(u - 0.7, 0.8, u, 1.6); c.stroke(); }
      c.fillStyle = c.strokeStyle; c.fillRect(-2.4, 2.2, 4.8, 0.9);
    }, val: el => [(el.order < 0 ? '−' : '+') + fmtHz(el.rf * 1e6), 4.6] },
    eom: { draw(c) {
      ln(c, -7, 0, -3.2, 0); ln(c, 3.2, 0, 7, 0); box(c, 3.2, 1.6);
      c.fillStyle = c.strokeStyle; c.fillRect(-3.2, -2.6, 6.4, 0.8); c.fillRect(-3.2, 1.8, 6.4, 0.8);
    }, val: el => [fmtHz(el.fm * 1e6), 4.6] },
  };
  function draw(el, sel) {
    const G = S[el.kind], s = V().scale;
    if (!G) return false;
    const c = ctx;
    c.save(); c.translate(sx(el.x), sy(el.y)); c.rotate(-el.angle * deg); c.scale(s, s);
    c.strokeStyle = sel ? selInk() : FIBRE_COLOUR; c.lineWidth = (sel ? 2.2 : 1.5) / s; c.lineJoin = 'round'; c.lineCap = 'round';
    // at its real size (core/net-size.js): drawn from above as what it is (drawNetBody), its symbol a badge on it
    const F = fcFit(el);
    if (F.T) { c.restore(); drawNetBody(el, F, sel, FIBRE_COLOUR, fcH(el), cc => plated(cc, el, G), portsOf(el), G.val ? G.val(el)[0] : ''); }
    else { G.draw(c, el); c.restore(); }
    if (G.val && s > 2.5 && !(figure && figure.tidy) && !(F.T && F.T.style === 'tube')) {                  // (on a figure the value goes with the part's name: figName)
      const [t, v0] = G.val(el), v = F.T ? F.depth / 2 + 2.5 : v0, f = frame(el), [x, y] = toWorld(f, 0, -v);
      c.save(); c.font = clamp(1.6 * s, 8, 11) + 'px ' + getCss('--jek-mono'); c.fillStyle = el.kind === 'laser' ? wavelengthColour(el.wavelength) : 'rgba(244,199,220,0.9)';
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, sx(x), sy(y)); c.restore();
    }
    return true;
  }
  // (symbol: the bare symbol in its own frame, 14 mm wide, on a context set up by the caller: a part's label plate in 3D)
  return { draw, symbol: (c, el) => { const G = S[el.kind]; if (G) plated(c, el, G); return !!G; }, val: el => { const G = S[el.kind]; return G && G.val ? G.val(el)[0] : ''; } };
})();
/* a part's name on a figure: with the value its symbol carries on the bench (a laser's wavelength, an amplifier's gain, a
   modulator's frequency), which at a figure's size no longer sits clear beside the symbol */
export const figName = el => { const v = el.type === 'fcomp' ? FSYM.val(el) : ''; return v ? el.name + ' (' + v + ')' : el.name; };
/* a w x hh half-size rectangle with corners of radius r, as points */
export function roundRect(w, hh, r) {
  const pts = [], k = 6;
  for (const [cx, cy, a0] of [[w - r, -hh + r, -90], [w - r, hh - r, 0], [-w + r, hh - r, 90], [-w + r, -hh + r, 180]])
    for (let i = 0; i <= k; i++) { const a = (a0 + 90 * i / k) * deg; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return pts;
}
/* a component's ports: open rings where nothing is joined, filled where a fibre is, numbered when there are several */
/* where the port names were drawn this frame, in css px: the parts' names keep off them */
const portLabelBoxes = [];
/* a port's dot: on the bench a size to aim at; on a figure a small mark beside the names (a sixth of their height) */
export const portR = k => figure && figure.tidy && figure.labelPx ? Math.max(0.8, 0.17 * figure.labelPx) : clamp(k * V().scale, 3, 6);
export const keepOffLabel = box => { portLabelBoxes.push(box); };
export function drawPorts(el) { untinted(() => drawPortsNow(el)); }
function drawPortsNow(el) {
  const ps = portsOf(el), used = portsInUse(), s = V().scale, r = portR(1.1);
  ELEC_UI.drawExtras(el);                                                                       // ELEC hook
  ps.forEach((P, i) => {
    if (P.elec) return;
    const Q = boxRenderPort(el, i), X = sx(Q.x), Y = sy(Q.y), on = used.has(pkey(el.id, i));
    ctx.beginPath(); ctx.arc(X, Y, r, 0, 2 * Math.PI);
    ctx.strokeStyle = FIBRE_COLOUR; ctx.lineWidth = 1.4;                  // (the ring's colour first: a joined port's fill is the same ink)
    ctx.fillStyle = on ? FIBRE_COLOUR : portFill(); ctx.fill(); ctx.stroke();
    if (ps.length > 1 && (s > 3 || (figure && figure.ports === true)) && !(figure && figure.ports === false)) {                  // named when it has company (a figure may leave them out): other fibre ports, or electrical ones
      // the name just outside the port, above it, upright whatever the part's angle
      ctx.fillStyle = 'rgba(244,199,220,0.9)'; ctx.font = '9px ' + getCss('--jek-mono');
      const W = Math.abs(Q.dx) < 0.3;
      ctx.textAlign = W ? 'left' : Q.dx > 0 ? 'left' : 'right'; ctx.textBaseline = W ? 'middle' : 'bottom';
      const t = portName(el, i), tx = X + (W ? r + 3 : Q.dx * (r + 3)), ty = Y - (W ? 0 : 3), tw = ctx.measureText(t).width;
      ctx.fillText(t, tx, ty);
      // kept, so the part's name steps out of its way (see drawLabels)
      portLabelBoxes.push({ x: ctx.textAlign === 'right' ? tx - tw : tx, y: W ? ty - 5 : ty - 9, w: tw, h: 10 });
      ctx.textBaseline = 'alphabetic';
    }
  });
}
export const portsInUse = () => new Set((project.fibres || []).flatMap(F => [pkey(...F.a), pkey(...F.b)]));
function boxRenderPort(el, i) { return hooks.boxPort(el, i) || portWorld(el, i); }
/* A fibre's path, in bench coordinates: cubic segments from port to port through its nodes.
   It leaves each port along the port's direction, ta and tb mm (or a length that suits the
   span); each node has an in handle h1 and an out handle h2, offsets from it, as in a
   drawing program. endB, a point, stands in for the far port while a fibre is being laid. minHandle (mm), when given,
   is the least length of a handle set by itself, in place of 24 px at the bench's zoom: the 3D view gives it, so its
   routes do not hang on how the 2D bench happens to be zoomed (unset when a bench opens straight in 3D). */
// a node's handle as an offset: one left out, or set to null (a script writing a path), is none
const hnd = v => Array.isArray(v) && v.length === 2 && isFinite(v[0]) && isFinite(v[1]) ? v : [0, 0];
function plainSegs(F, endB, minHandle) {
  const A = getEl(F.a[0]);
  if (!A) return null;
  const viewPort = boxRenderPort;                     // (a covered box's port is on its side, in 2D and in 3D)
  const pa = viewPort(A, F.a[1]);
  let pb = null;
  if (!endB) { const B = getEl(F.b[0]); if (!B) return null; pb = viewPort(B, F.b[1]); }
  if (F.route === 'square') return squareSegs(F, pa, pb, endB);
  const nodes = F.path || [], s0 = V().scale;
  const P = [[pa.x, pa.y], ...nodes.map(n => [n.x, n.y]), endB || [pb.x, pb.y]];
  const auto = i => Math.max(minHandle > 0 ? minHandle : 24 / s0, 0.4 * Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]));
  const segs = [];
  for (let i = 0; i < P.length - 1; i++) {
    const ta = F.ta != null ? F.ta : auto(0);
    const c1 = i === 0 ? [pa.x + pa.dx * ta, pa.y + pa.dy * ta] : [P[i][0] + hnd(nodes[i - 1].h2)[0], P[i][1] + hnd(nodes[i - 1].h2)[1]];
    let c2;
    if (i < P.length - 2) c2 = [P[i + 1][0] + hnd(nodes[i].h1)[0], P[i + 1][1] + hnd(nodes[i].h1)[1]];
    else if (pb) { const tb = F.tb != null ? F.tb : auto(i); c2 = [pb.x + pb.dx * tb, pb.y + pb.dy * tb]; }
    else c2 = [(c1[0] + P[i + 1][0]) / 2, (c1[1] + P[i + 1][1]) / 2];
    segs.push([P[i], c1, c2, P[i + 1]]);
  }
  return segs;
}
/* The route shown, in 2D and 3D: that curve, or, where nobody has set the way by hand (no node, no end pulled, not square)
   and the curve would run through a part, a mount, a post or its base, a way round them (core/cable-route.js; today's
   curve where there is none). The way round is worked out from the curve as the 3D view makes it, whatever the zoom, so
   both views show one route. */
export const FIBRE_HANDLE_3D = 6;               // mm: a route's own handles at their shortest in 3D, whatever the 2D zoom
export function fibreSegs(F, endB, minHandle) {
  const segs = plainSegs(F, endB, minHandle);
  if (!segs || endB || !routedAlone(F)) return segs;
  const base = minHandle === FIBRE_HANDLE_3D ? segs : plainSegs(F, null, FIBRE_HANDLE_3D), round = wayRound(F, base);
  if (round) return round;
  // (clear in 3D, but its longer handles on a bench zoomed out swing it through a part: the 3D view's curve then)
  return round === false && base !== segs && cableHits(segs, partsFeet(getEl(F.a[0]).bench).feet).length ? base : segs;
}
const routedAlone = F => !F.wg && F.route !== 'square' && !(F.path && F.path.length) && F.ta == null && F.tb == null;
/* a route's way round the parts (segments), null when it needs one and there is none, false when its own curve is clear:
   kept until an end or a part it passes moves */
const waysKept = new WeakMap();
export let waysMade = 0;                        // (the tests: how many were looked for)
function wayRound(F, base) {
  const A = getEl(F.a[0]), B = getEl(F.b[0]), P = partsFeet(A.bench), last = base[base.length - 1];
  const n = Math.max(0, (project.fibres || []).indexOf(F)) % 4, lead = [plugLead(F, A), plugLead(F, B)], k = [n, ...lead, ...base[0][0], ...base[0][1], ...last[2], ...last[3]].join(), w = waysKept.get(F);
  if (w && w.k === k && w.v === P.v) { w.at = settledWays; return w.way; }
  let way = false, by = null, minds = '';
  if (cableHits(base, P.feet).length) {
    // (parts have moved, but none it passes)
    if (w && w.k === k && w.way) {
      if (cableMinds(w.way, P.feet, w.by) === w.minds) { w.v = P.v; w.at = settledWays; return w.way; }
      // (one it passes is on the move, dragged or swept, but not into it: laid afresh once things are still)
      if (!exporting && w.at === settledWays && !cableHits(w.way, P.feet).length) { if (w.seen !== P.v) { w.seen = P.v; settleSoon(); } return w.way; }
    }
    waysMade++;
    way = cableRound(boxRenderPort(A, F.a[1]), boxRenderPort(B, F.b[1]), P.feet, { lead, wide: 2.5 * n });
    if (way) { by = new Set([...way.past].map(o => o.k)); minds = cableMinds(way, P.feet, by); }
  }
  waysKept.set(F, { k, v: P.v, way, by, minds, at: settledWays });
  return way;
}
let settledWays = 0, settleT = 0;
function settleSoon() { clearTimeout(settleT); settleT = setTimeout(() => { settledWays++; requestRender(); }, 250); }
/* how far a cable runs straight out of a port before it may bend: a BNC plug's length and a little, or a boot's */
const plugLead = (F, el) => F.wire && (el.type === 'detector' || el.type === 'source' || ((netFull(el) || {}).style === 'case' && !el.compact) || (el.kind === 'daq' && !el.compact)) ? 33 : 10;
/* the footprints a tab's cables go round: every part and body shown, a covered box as one. Worked out once for whatever is
   drawn in one go; v changes when one of them has moved (by a quarter of a millimetre or a tenth of a degree) */
const FEET = new Map();
function partsFeet(tab) {
  let K = FEET.get(tab);
  if (K && K.now) return K;
  const feet = [], on = project.elements.filter(e => e.bench === tab && !e.hide3d && !hooks.boxHidden(e));
  for (const e of on) {
    if (e.type === 'draw' || e.type === 'link' || e.type === 'pic' || (e.type === 'elec' && e.kind === 'node') || (e.type === 'source' && e.body === 'none')) continue;
    const o = cableFoot(bodyOutline(e), Math.round(e.x * 4) / 4, Math.round(e.y * 4) / 4, Math.round((e.angle || 0) * 10) / 10 * deg);
    // (a body others stand on, a breadboard or a table, is no obstacle)
    if (o && !(e.type === 'stl' && !e.stock && on.filter(q => q !== e && (!e.group || q.group !== e.group) && cableOver(o, [q.x, q.y])).length > 1)) feet.push(o);
    const own = o && ownBase(e); if (own) feet.push(cableFoot(own, Math.round(e.x * 4) / 4, Math.round(e.y * 4) / 4, Math.round((e.angle || 0) * 10) / 10 * deg));
  }
  for (const b of tab === project.tab ? hooks.boxFrames() : []) if (b.covered) feet.push(cableFoot(b.corners.map(q => [q.x, q.y]), 0, 0, 0));
  for (const o of feet) o.k = [o.x, o.y, o.c, o.s, o.hx, o.hy].map(v => v.toFixed(3)).join();
  const sig = feet.map(o => o.k).join(';');
  if (!K || K.sig !== sig) FEET.set(tab, K = { sig, v: K ? K.v + 1 : 0, feet });
  K.now = true; queueMicrotask(() => { K.now = false; });
  return K;
}
/* the base a detector stands on in 3D when it has no holder of its own: its outline from above, in the detector's frame */
const OWN_BASES = new Map();
function ownBase(e) {
  if (e.type !== 'detector' || (e.mmw && !e.mmw.part) || e.tip || e.roll || holderOf(e)) return null;
  const opts = { imperial: project.hardware === 'imperial' }, k = holderKey(e, zOf(e), 'post', opts);
  if (!OWN_BASES.has(k)) {
    if (OWN_BASES.size > 60) OWN_BASES.clear();
    let P = null; try { P = holderPieces(e, zOf(e), 'post', opts); } catch (err) { P = null; }
    const T = ((P || []).find(p => p.piece === 'base') || {}).T, q = [];
    if (T) for (let i = 0; i < T.length; i += 3) q.push([T[i], T[i + 1]]);
    const f = q.length ? cableFoot(q, 0, 0, 0) : null;
    OWN_BASES.set(k, f && [[f.x - f.hx, f.y - f.hy], [f.x + f.hx, f.y + f.hy]]);
  }
  return OWN_BASES.get(k);
}
/* for the 3D view: the footprints its reels of fibre keep off */
export const cableFeet = tab => partsFeet(tab).feet;
/* for the 3D view: changes when the parts its cables go round have */
export const cableFeetKey = tab => (project.fibres || []).length ? partsFeet(tab).v + '.' + settledWays : 0;
/* a route laid round the parts taken up by hand: its bends made nodes, so it can be pulled about from where it is */
function takeRoute(F) {
  const way = routedAlone(F) && wayRound(F, plainSegs(F, null, FIBRE_HANDLE_3D));
  if (way) Object.assign(F, cableNodes(way));
}
/* Square routing (a fibre, wire or waveguide with route 'square', laid as in a schematic program): a
   short straight stub out of each port along its direction, then only horizontal and vertical runs
   through its corners (its path's nodes, put down by hand), turning where it must. Each run leaves a
   corner across the run that came in; the last one meets the far port along its own axis (a Z
   where it must). Written as straight cubic segments, each knowing the span (between corners) it is in. */
export const SQUARE_STUB = 4;                                  // mm
let squareMode = (() => { try { return localStorage.getItem('jekray-square-links') === '1'; } catch (err) { return false; } })();
export const squareOn = () => squareMode;
export function setSquareMode(v) {
  squareMode = !!v;
  try { if (squareMode) localStorage.setItem('jekray-square-links', '1'); else localStorage.removeItem('jekray-square-links'); } catch (err) { /* this visit only */ }
  const b = typeof document !== 'undefined' && document.getElementById('btnSquare');
  if (b) b.setAttribute('aria-checked', squareMode ? 'true' : 'false');
  return squareMode;
}
const axisOf = (dx, dy) => Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v';
// the corners of one run from p to q: leaving along axis a0, arriving along a1 (or as it likes, null)
function elbows(p, q, a0, a1) {
  const ex = 1e-9;
  if (Math.abs(p[1] - q[1]) < ex || Math.abs(p[0] - q[0]) < ex) return [q];
  if (!a1 || a0 !== a1) return [a0 === 'h' ? [q[0], p[1]] : [p[0], q[1]], q];
  if (a0 === 'h') { const m = (p[0] + q[0]) / 2; return [[m, p[1]], [m, q[1]], q]; }
  const m = (p[1] + q[1]) / 2; return [[p[0], m], [q[0], m], q];
}
/* a wire on the bench: a cable, thinner than a fibre and a deeper gold than the circuit parts' own yellow (still theirs) */
const WIRE_INK = '#cf9f34';
export function squarePts(F, pa, pb, endB) {
  const nodes = F.path || [], st = SQUARE_STUB;
  const dirA = Math.hypot(pa.dx, pa.dy) > 1e-9, dirB = pb && Math.hypot(pb.dx, pb.dy) > 1e-9;
  const s0 = dirA ? [pa.x + pa.dx * st, pa.y + pa.dy * st] : [pa.x, pa.y];
  const end = pb ? [pb.x, pb.y] : endB, e0 = dirB ? [pb.x + pb.dx * st, pb.y + pb.dy * st] : end;
  const out = [{ p: [pa.x, pa.y], span: 0 }];
  if (dirA) out.push({ p: s0, span: 0 });
  // a link whose far end lies behind its port (back across its own part) first steps out to the side, clear of the part,
  // and so at the far end: it goes round a part, never through it
  const side = (from, d, t, el) => {
    const v = [t[0] - from[0], t[1] - from[1]];
    if (v[0] * d[0] + v[1] * d[1] >= -1e-9) return null;
    let p = [-d[1], d[0]]; if (v[0] * p[0] + v[1] * p[1] < 0) p = [-p[0], -p[1]];
    const c = (el ? halfSize(el) : 5) + st;
    return [from[0] + p[0] * c, from[1] + p[1] * c];
  };
  const pts0 = nodes.map(n => [n.x, n.y]), dA = dirA ? [pa.dx / Math.hypot(pa.dx, pa.dy), pa.dy / Math.hypot(pa.dx, pa.dy)] : null, dB = dirB ? [pb.dx / Math.hypot(pb.dx, pb.dy), pb.dy / Math.hypot(pb.dx, pb.dy)] : null;
  const sA = dA ? side(s0, dA, pts0.length ? pts0[0] : e0, getEl(F.a[0])) : null;
  const sB = dB ? side(e0, dB, pts0.length ? pts0[pts0.length - 1] : sA || s0, getEl(F.b[0])) : null;
  const way = [...(sA ? [sA] : []), ...pts0, ...(sB ? [sB] : []), e0];
  let at = s0, ax = dirA ? axisOf(pa.dx, pa.dy) : 'h';
  way.forEach((q, i) => {
    const last = i === way.length - 1, a1 = last && dirB ? axisOf(pb.dx, pb.dy) : null;
    const pts = elbows(at, q, ax, a1);
    let prev = at;
    for (const c of pts) {
      const d = [c[0] - prev[0], c[1] - prev[1]];
      if (Math.hypot(...d) > 1e-9) { ax = axisOf(...d) === 'h' ? 'v' : 'h'; out.push({ p: c, span: i }); }
      prev = c;
    }
    at = q;
  });
  if (dirB) out.push({ p: end, span: way.length - 1 });
  return out;
}
function squareSegs(F, pa, pb, endB) {
  const P = squarePts(F, pa, pb, endB), segs = [];
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1].p, b = P[i].p, d = [b[0] - a[0], b[1] - a[1]];
    if (Math.hypot(...d) < 1e-9) continue;
    const C = [a, [a[0] + d[0] / 3, a[1] + d[1] / 3], [a[0] + 2 * d[0] / 3, a[1] + 2 * d[1] / 3], b];
    C.span = P[i].span; segs.push(C);
  }
  if (!segs.length) { const a = [pa.x, pa.y], C = [a, a, a, a]; C.span = 0; segs.push(C); }
  return segs;
}
export const toScr = q => [sx(q[0]), sy(q[1])];
function tracePath(segs) {
  ctx.beginPath(); ctx.moveTo(...toScr(segs[0][0]));
  for (const C of segs) ctx.bezierCurveTo(...toScr(C[1]), ...toScr(C[2]), ...toScr(C[3]));
}
/* the point of a fibre nearest a point on screen: its segment, parameter and distance (px) */
export function fibreNearest(F, px, py) {
  const segs = fibreSegs(F);
  if (!segs) return null;
  let best = null;
  segs.forEach((C, k) => {
    for (let i = 0; i <= 60; i++) { const [x, y] = toScr(bez(C, i / 60)), d = Math.hypot(x - px, y - py); if (!best || d < best.d) best = { k, t: i / 60, d }; }
  });
  return best;
}
/* A node put into a fibre at segment k, parameter t, without changing its shape: the curve
   split there (de Casteljau), the neighbours' handles shortened to match */
export function fibreSplit(F, k, t) {
  const segs = fibreSegs(F), [P0, P1, P2, P3] = segs[k];
  takeRoute(F);
  if (F.route === 'square') {                    // a corner put in where it was taken
    const M = bez(segs[k], t), i = segs[k].span;
    F.path = F.path || [];
    F.path.splice(i, 0, { x: M[0], y: M[1], h1: [0, 0], h2: [0, 0] });
    return i;
  }
  const L = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const P01 = L(P0, P1), P12 = L(P1, P2), P23 = L(P2, P3), P012 = L(P01, P12), P123 = L(P12, P23), M = L(P012, P123);
  F.path = F.path || [];
  const nodes = F.path;
  if (k === 0) F.ta = Math.hypot(P01[0] - P0[0], P01[1] - P0[1]);
  else nodes[k - 1].h2 = [P01[0] - P0[0], P01[1] - P0[1]];
  if (k === segs.length - 1) F.tb = Math.hypot(P23[0] - P3[0], P23[1] - P3[1]);
  else nodes[k].h1 = [P23[0] - P3[0], P23[1] - P3[1]];
  nodes.splice(k, 0, { x: M[0], y: M[1], h1: [P012[0] - M[0], P012[1] - M[1]], h2: [P123[0] - M[0], P123[1] - M[1]] });
  return k;
}
/* the grip of the selected fibre under a point: a handle, a node, or an end's handle */
export function fibreGrip(F, px, py) {
  const segs = fibreSegs(F);
  if (!segs) return null;
  const near = (q, r) => Math.hypot(sx(q[0]) - px, sy(q[1]) - py) <= (r || 7);
  const nodes = F.path || [];
  if (F.route === 'square') { for (let i = 0; i < nodes.length; i++) if (near([nodes[i].x, nodes[i].y], 8)) return { type: 'node', i }; return null; }   // corners only
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (near([n.x + hnd(n.h1)[0], n.y + hnd(n.h1)[1]])) return { type: 'h1', i };
    if (near([n.x + hnd(n.h2)[0], n.y + hnd(n.h2)[1]])) return { type: 'h2', i };
  }
  for (let i = 0; i < nodes.length; i++) if (near([nodes[i].x, nodes[i].y], 8)) return { type: 'node', i };
  // an end with no direction (an electrical node) has no handle: its point is the node's own
  const loose = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-9;
  if (loose(segs[0][1], segs[0][0]) && near(segs[0][1])) return { type: 'ta' };
  const L = segs[segs.length - 1];
  if (loose(L[2], L[3]) && near(L[2])) return { type: 'tb' };
  return null;
}
/* moving a grip to a point on the bench; free (Shift) lets a node's two handles part */
export function moveGrip(F, g, X, Y, free) {
  if (g.type === 'ta' || g.type === 'tb') takeRoute(F);
  const nodes = F.path || [];
  if (g.type === 'node') { nodes[g.i].x = X; nodes[g.i].y = Y; return; }
  if (g.type === 'h1' || g.type === 'h2') {
    const n = nodes[g.i], mine = g.type, other = mine === 'h1' ? 'h2' : 'h1';
    n[mine] = [X - n.x, Y - n.y];
    if (!free) {                               // a smooth node: the other handle stays opposite, its own length
      const L = Math.hypot(...n[mine]), Lo = Math.hypot(...hnd(n[other])) || L;
      if (L > 0) n[other] = [-n[mine][0] / L * Lo, -n[mine][1] / L * Lo];
    }
    return;
  }
  const end = g.type === 'ta' ? F.a : F.b, el = getEl(end[0]), P = boxRenderPort(el, end[1]);
  F[g.type] = Math.max(0, (X - P.x) * P.dx + (Y - P.y) * P.dy);     // along the port's own direction
}
/* Dragging a square link, as a schematic program does it. Its corners are made nodes, every one, as they are drawn,
   so a run pulled slides across itself with the runs on either side stretching to it, and a corner pulled takes the
   ends of both its runs with it so they stay straight. A run (or corner) at a port's stub gets a corner of its own
   there to jog from; the port and its stub stay as they are. squareTake / squareCornerTake start a drag, squareMove
   follows the pointer, squareTidy drops the corners that no longer turn when it is let go. */
function squareLine(F) {
  const A = getEl(F.a[0]), B = getEl(F.b[0]);
  if (!A || !B) return null;
  const pa = boxRenderPort(A, F.a[1]), pb = boxRenderPort(B, F.b[1]);
  const P = squarePts(F, pa, pb).map(q => q.p.slice());
  return { P, h: Math.hypot(pa.dx, pa.dy) > 1e-9 ? 2 : 1, t: Math.hypot(pb.dx, pb.dy) > 1e-9 ? 2 : 1 };
}
const asNodes = pts => pts.map(q => ({ x: q[0], y: q[1], h1: [0, 0], h2: [0, 0] }));
// the run under a point on screen: which coordinate it slides in (0: x, 1: y), and its two corners, now nodes
export function squareTake(F, px, py) {
  const L = squareLine(F);
  if (!L) return null;
  const { P, h, t } = L, n = P.length;
  let k = -1, bd = Infinity;
  for (let i = 0; i + 1 < n; i++) {
    const [ax, ay] = toScr(P[i]), [bx, by] = toScr(P[i + 1]), dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const u = l2 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0, d = Math.hypot(ax + u * dx - px, ay + u * dy - py);
    if (d < bd) { bd = d; k = i; }
  }
  if (k < h - 1 || k > n - t - 1) return null;                   // a port's own stub: it stays
  const ax = Math.abs(P[k][1] - P[k + 1][1]) < 1e-9 ? 1 : 0;       // a level run slides up and down, an upright one across
  const nodes = P.slice(h, n - t);
  let u = k - h, v = u + 1;
  if (v === nodes.length) nodes.push(P[n - t].slice());           // from the far stub: a corner there to jog from
  if (u < 0) { nodes.unshift(P[h - 1].slice()); u = 0; v = 1; }   // and from the near one
  F.path = asNodes(nodes);
  return { run: [u, v], ax, c0: nodes[u][ax] };
}
// a corner (node i) taken up: its runs' other ends follow it, each in the coordinate its run keeps
export function squareCornerTake(F, i) {
  const L = squareLine(F), q = (F.path || [])[i];
  if (!L || !q) return null;
  const { P, h, t } = L, n = P.length, nodes = P.slice(h, n - t);
  if (!nodes.length) return null;
  let j = 0;
  nodes.forEach((p, m) => { if (Math.hypot(p[0] - q.x, p[1] - q.y) < Math.hypot(nodes[j][0] - q.x, nodes[j][1] - q.y)) j = m; });
  const keeps = (a, b) => Math.abs(a[1] - b[1]) <= Math.abs(a[0] - b[0]) ? 'y' : 'x';
  const kp = keeps(j > 0 ? nodes[j - 1] : P[h - 1], nodes[j]), kn = keeps(nodes[j], j < nodes.length - 1 ? nodes[j + 1] : P[n - t]);
  if (j === nodes.length - 1) nodes.push(P[n - t].slice());
  if (j === 0) { nodes.unshift(P[h - 1].slice()); j = 1; }
  F.path = asNodes(nodes);
  return { corner: j, sides: [{ i: j - 1, key: kp }, { i: j + 1, key: kn }] };
}
// the drag followed to bench point (X, Y) from where it was taken (w0), each coordinate through snap
export function squareMove(F, g, X, Y, w0, snap) {
  const N = F.path || [];
  if (g.run) { const v = snap(g.c0 + [X, Y][g.ax] - w0[g.ax]), key = g.ax ? 'y' : 'x'; for (const i of g.run) if (N[i]) N[i][key] = v; return; }
  const c = N[g.corner];
  if (!c) return;
  c.x = snap(X); c.y = snap(Y);
  for (const s of g.sides) if (N[s.i]) N[s.i][s.key] = c[s.key];
}
// the corners that no longer turn (on a straight line with both neighbours, or on top of one) taken out
export function squareTidy(F) {
  const A = getEl(F.a[0]), B = getEl(F.b[0]), N = F.path;
  if (!A || !B || !N) return;
  const end = p => Math.hypot(p.dx, p.dy) > 1e-9 ? [p.x + p.dx * SQUARE_STUB, p.y + p.dy * SQUARE_STUB] : [p.x, p.y];
  const s0 = end(boxRenderPort(A, F.a[1])), e0 = end(boxRenderPort(B, F.b[1])), ex = 1e-6;
  for (let i = 0; i < N.length;) {
    const a = i ? [N[i - 1].x, N[i - 1].y] : s0, b = [N[i].x, N[i].y], c = i < N.length - 1 ? [N[i + 1].x, N[i + 1].y] : e0;
    const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < ex, line = k => Math.abs(a[k] - b[k]) < ex && Math.abs(b[k] - c[k]) < ex;
    if (same(a, b) || same(b, c) || line(0) || line(1)) { N.splice(i, 1); i = Math.max(0, i - 1); } else i++;
  }
}
export const bez = (C, t) => { const u = 1 - t; return [0, 1].map(k => u * u * u * C[0][k] + 3 * u * u * t * C[1][k] + 3 * u * t * t * C[2][k] + t * t * t * C[3][k]); };
/* the light a fibre carries, both ways, in mW; and its colour */
export function fibreLight(F) {
  const net = netOnShow();
  if (!net) return { mw: 0, colour: null };
  const mw = netPower(net.out.get(pkey(...F.a)), net.keys) + netPower(net.out.get(pkey(...F.b)), net.keys);
  const K = net.keys.find(k => (net.out.get(pkey(...F.a)) || new Map()).has(k.gk) || (net.out.get(pkey(...F.b)) || new Map()).has(k.gk));
  return { mw, colour: K ? wavelengthColour(K.nm) : null };
}
function drawFibres() {
  const list = (project.fibres || []).filter(F => { const A = getEl(F.a[0]), B = getEl(F.b[0]); return A && B && onTab(A) && onTab(B) && !hooks.boxWireHidden(F); });
  list.forEach(F => {
    const segs = fibreSegs(F);
    if (!segs) return;
    const sel = F.id === selFibreId;
    // PIC hook: waveguides in green; ELEC hook: wires in yellow, thinner
    // (a fibre is its jacket alone: the light in it is not drawn, its readouts say what it carries)
    tracePath(segs); ctx.strokeStyle = linkInk(F.lineColour || (F.wg ? PIC.GREEN : F.wire ? WIRE_INK : JACKETS[F.ftype || 'smf'])); /* its own colour, when it has one */ ctx.lineWidth = (sel ? 4 : 3) - (F.wg ? 0.8 : F.wire ? 1.9 : 0); ctx.stroke();
    if (sel) drawFibreNodes(F, segs);
  });
  if (drag && drag.mode === 'fibre' && drag.cur) {
    const el = getEl(drag.from[0]);
    const segs = el && fibreSegs(drag.square ? { a: drag.from, route: 'square', path: drag.corners } : { a: drag.from }, [wx(drag.cur[0]), wy(drag.cur[1])]);
    const wire = !!ELEC.dirOf(drag.from);                                                   // ELEC hook: a wire being drawn
    if (segs) { tracePath(segs); ctx.setLineDash([6, 4]); ctx.strokeStyle = wire ? ELEC.YELLOW : linkInk(JACKETS.smf); ctx.lineWidth = wire ? 1.8 : 2.5; ctx.stroke(); ctx.setLineDash([]); }
  }
}
/* a selected fibre's nodes (squares) and handles (lines to round knobs), as in a drawing program */
function drawFibreNodes(F, segs) {
  const knob = (q, from) => {
    const [X, Y] = toScr(q), [X0, Y0] = toScr(from);
    ctx.beginPath(); ctx.moveTo(X0, Y0); ctx.lineTo(X, Y); ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath(); ctx.arc(X, Y, 3.5, 0, 2 * Math.PI); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#0092b2'; ctx.lineWidth = 1.2; ctx.stroke();
  };
  if (F.route !== 'square') {                   // a square route has corners, no handles
    knob(segs[0][1], segs[0][0]);
    const last = segs[segs.length - 1];
    knob(last[2], last[3]);
    for (const n of F.path || []) {
      knob([n.x + hnd(n.h1)[0], n.y + hnd(n.h1)[1]], [n.x, n.y]);
      knob([n.x + hnd(n.h2)[0], n.y + hnd(n.h2)[1]], [n.x, n.y]);
    }
  }
  for (const n of F.path || []) {
    const [X, Y] = toScr([n.x, n.y]);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#0092b2'; ctx.lineWidth = 1.4;
    ctx.fillRect(X - 4.5, Y - 4.5, 9, 9); ctx.strokeRect(X - 4.5, Y - 4.5, 9, 9);
  }
}
/* the name of the port the pointer rests on, or that a link being drawn is held over, whatever the zoom: [id, port] */
let hoverPort = null;
export function setHoverPort(P) {
  if ((P && P.join('#')) === (hoverPort && hoverPort.join('#'))) return;
  hoverPort = P; requestRender();
}
export const hoverPortText = () => { const el = hoverPort && getEl(hoverPort[0]); return el && onTab(el) && hoverPort[1] < portsOf(el).length ? el.name + ': ' + portName(el, hoverPort[1]) : ''; };
function drawPortName() {
  const t = hoverPortText();
  if (!t) return;
  const Q = boxRenderPort(getEl(hoverPort[0]), hoverPort[1]), fs = 11;
  ctx.save();
  ctx.font = fs + 'px ' + getCss('--jek-mono'); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(t).width + 10, x = clamp(sx(Q.x) + 12, 2, Math.max(2, W - w - 2)), y = clamp(sy(Q.y) - 26, 2, Math.max(2, H - 22));
  ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, 19, 3); else ctx.rect(x, y, w, 19);
  ctx.fillStyle = 'rgba(28,31,33,0.94)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#f2ede2'; ctx.fillText(t, x + 5, y + 10);
  ctx.restore();
}
/* the port under a point on screen, on this tab: the nearest, where two are in reach. To take hold of (grab), a part keeps
   a few pixels about its middle for itself, so that one drawn smaller than its ports' reach can still be moved (but not
   from a port that stands at its middle) */
const BODY_GRAB = 5;
export function portAt(px, py, grab) {
  let best = null, bd = Infinity;
  for (const el of project.elements) {
    if (!onTab(el) || (el.type !== 'fcomp' && el.type !== 'fibre' && el.type !== 'pic' && el.type !== 'elec' && !ELEC.extra(el).length)) continue;   // ELEC hook
    const ps = portsOf(el), n = ps.length, body = grab && !hooks.boxHidden(el) && Math.hypot(sx(el.x) - px, sy(el.y) - py) <= BODY_GRAB;
    for (let i = 0; i < n; i++) {
      if (!hooks.boxPortVisible(el, i)) continue;
      const Q = boxRenderPort(el, i), r = ps[i].elec === 'io' ? 5 : 8, d = Math.hypot(sx(Q.x) - px, sy(Q.y) - py);
      if (body && Math.hypot(Q.x - el.x, Q.y - el.y) > 0.1 * halfSize(el)) continue;
      if (d <= r && d < bd) { bd = d; best = [el.id, i]; }
    }
  }
  return best;
}
export function fibreAtPx(px, py) {
  let best = null, bd = 6;
  for (const F of project.fibres || []) {
    const A = getEl(F.a[0]), B = getEl(F.b[0]);
    if (!A || !B || !onTab(A) || hooks.boxWireHidden(F)) continue;
    const q = fibreNearest(F, px, py);
    if (q && q.d < bd) { bd = q.d; best = F; }
  }
  return best;
}
export let selFibreId = null;
export function setSelFibreId(v) { return (selFibreId = v); }
export const selFibre = () => selFibreId ? (project.fibres || []).find(F => F.id === selFibreId) || null : null;
export function removeFibre(F) {
  checkpoint();
  project.fibres = project.fibres.filter(G => G !== F);
  if (selFibreId === F.id) selFibreId = null;
  changed(true);
}
/* a plate across the beam: a thin one (a filter, a waveplate) a couple of pixels thick at any zoom, as a line
   is; a block (half: its half-thickness, mm, as its 3D model has it) its real size, never under that */
/* a thin plate seen edge on: wide enough on screen, and filled strongly enough, for its colour to say what it is
   under an outline in the bench's one ink */
export const PLATE_HALF = 2;
export const plateFill = (col, fill) => /^#[0-9a-f]{6}$/i.test(col) ? col + 'd0' : fill;
export function drawPlate(el, sel, stroke, fill, half) {
  const f = frame(el), L = el.length / 2, k = 1 / V().scale, t = half ? Math.max(half, PLATE_HALF * k) : PLATE_HALF * k;
  pathLocal(f, [[-t, -L], [t, -L], [t, L], [-t, L]], true);
  ctx.fillStyle = plateFill(stroke, fill); ctx.fill();
  ctx.strokeStyle = sel ? selInk() : stroke; ctx.lineWidth = sel ? 2.5 : 1.1; ctx.stroke();
  return { f, L, k };
}
/* an arrow along the element's axis above it: the direction of a Faraday rotator's field */
export function drawAxisArrow(f, L, k, colour, bar) {
  const [ax, ay] = toWorld(f, -7 * k, L + 9 * k), [bx, by] = toWorld(f, 7 * k, L + 9 * k);
  const X1 = sx(ax), Y1 = sy(ay), X2 = sx(bx), Y2 = sy(by), an = Math.atan2(Y2 - Y1, X2 - X1);
  ctx.beginPath(); ctx.moveTo(X1, Y1); ctx.lineTo(X2, Y2);
  ctx.moveTo(X2, Y2); ctx.lineTo(X2 - 5 * Math.cos(an - 0.5), Y2 - 5 * Math.sin(an - 0.5));
  ctx.moveTo(X2, Y2); ctx.lineTo(X2 - 5 * Math.cos(an + 0.5), Y2 - 5 * Math.sin(an + 0.5));
  if (bar) { const px = -Math.sin(an) * 5, py = Math.cos(an) * 5; ctx.moveTo(X2 + px, Y2 + py); ctx.lineTo(X2 - px, Y2 - py); }
  ctx.strokeStyle = colour; ctx.lineWidth = 1.6; ctx.stroke();
}
export function filterColour(el) {
  if (el.ftype === 'nd') return '#9aa4ab';
  if (el.ftype === 'bandpass') return wavelengthColour(el.centre);
  return wavelengthColour(el.ftype === 'longpass' ? el.edge + 60 : el.edge - 60);
}
/* ---------- A part in its own colours ----------
   A part with a line or a fill colour of its own (lineColour, fillColour: its panel's Colours), and every part of a
   figure whose parts are black and white (figure.partsBw), is drawn through a stand-in for the context: every stroke
   colour the part sets becomes its line colour and every fill colour its fill colour, each as opaque as the colour it
   stands in for (core/part-colours.js partTint), so glass stays see-through and nothing stays nothing. A gradient or a
   pattern set as a fill becomes the fill colour. The words in the part's body are in the line colour, and so is a fill
   in the stroke's own colour (`c.fillStyle = c.strokeStyle`: a dot, an electrode, a mirror's bar: ink, not a body;
   inkFill for one given its colour outright). The same on the canvas and in a VecCtx. A part without colours is
   drawn straight on the context and costs nothing.
   Left as they are: the outline of a selected part, the part's name beside it, its ports and their names (drawn
   untinted), the red "!" and the light. In black and white the ports, the fibres, wires and waveguides are black and
   white too; drawings keep the colours they were given. */
const BW_LINE = '#000000', BW_FILL = '#ffffff';
export const partsBw = () => !!(figure && figure.partsBw);
// a link's (a fibre's, a wire's, a waveguide's) own colour, black in black and white
const linkInk = c => partsBw() ? partTint(c, BW_LINE) : c;
let tintReal = null, tintLine = '', tintFill = '', tintSelInk = null, tintOff = 0, tintRawFill = null, tintRawStroke = null, tintInk = false, tintBars = false, linesOnly = false;
const tintNothing = () => {};
const tintStack = [], tintFns = new Map();
let tintProxyOf = null, tintProxy = null;
function tintedText(...a) {
  const t = tintReal, keep = t.fillStyle;
  if (tintOff || !tintLine) { t.fillStyle = tintRawFill; t.fillText(...a); }       // as the part wrote it (a light bench's dark words and all)
  else { t.fillStyle = partTint(tintRawFill, tintLine); Object.getPrototypeOf(t).fillText.apply(t, a); }   // in the line colour itself, not darkened for paper
  t.fillStyle = keep;
}
const TINT = {
  get(t, k) {
    if (k === 'fillText') return linesOnly ? tintNothing : tintedText;
    if (linesOnly && (k === 'fillRect' || k === 'drawImage' || k === 'strokeText' || k === 'clearRect')) return tintNothing;
    const v = t[k];
    if (typeof v !== 'function') return v;
    let f = tintFns.get(k);
    if (!f) {
      f = k === 'stroke' ? (...a) => {                     // a bar drawn as a thick stroke is the part's body, so keeps its own colour under one ink
        if (linesOnly && t.lineWidth >= 2.4 && tintRawStroke !== tintSelInk) return;      // (and is no line to put over the light)
        if (tintBars && !tintOff && t.lineWidth >= 2.4 && typeof tintRawStroke === 'string' && tintRawStroke !== tintSelInk) { const keep = t.strokeStyle; t.strokeStyle = tintRawStroke; t.stroke(...a); t.strokeStyle = keep; }
        else t.stroke(...a);
      } : k === 'fill' ? (...a) => {                      // what a part fills is its body: it throws a soft shadow on the bench
        if (linesOnly || (symFillOff && !tintOff)) return;
        if (tintBars && !tintOff && !figure) { t.save(); benchShadow(t, 3); t.fill(...a); t.restore(); }
        else t.fill(...a);
      } : k === 'save' ? () => { tintStack.push([tintRawFill, tintRawStroke]); t.save(); } : k === 'restore' ? () => { if (tintStack.length) [tintRawFill, tintRawStroke] = tintStack.pop(); t.restore(); } : v.bind(t);
      tintFns.set(k, f);
    }
    return f;
  },
  set(t, k, v) {
    if (k === 'strokeStyle') { tintRawStroke = v; if (!tintOff && tintLine && v !== tintSelInk) v = partTint(v, tintLine); }
    else if (k === 'fillStyle') {
      const ink = tintInk || v === tintRawStroke || v === t.strokeStyle;         // ink: a fill in the line's colour (as the part gave it, or read back)
      tintRawFill = v;
      if (!tintOff) {
        if (ink) { if (tintLine && v !== tintSelInk) v = partTint(v, tintLine); }
        else if (tintFill) v = partTint(v, tintFill);
      }
    }
    t[k] = v;
    return true;
  },
};
function tinted(line, fill, selInkNow, fn) {
  const real = ctx;
  if (tintReal || !real) return fn();                     // already in a part's colours
  if (tintProxyOf !== real) { tintFns.clear(); tintProxy = new Proxy(real, TINT); tintProxyOf = real; }
  tintReal = real; tintLine = line || ''; tintFill = fill || ''; tintSelInk = selInkNow; tintOff = 0; tintRawFill = real.fillStyle; tintRawStroke = null; tintStack.length = 0;
  ctx = tintProxy;
  try { return fn(); } finally { ctx = real; tintReal = null; tintSelInk = null; }
}
/* what a part draws that is not its body (its ports and their names): in the tool's own colours, unless the whole
   figure is black and white */
export function untinted(fn) {
  if (!tintReal || partsBw()) return fn();
  tintOff++;
  try { return fn(); } finally { tintOff--; }
}
/* words printed on a part's own body, in their own colour on either bench (a light one darkens words for its paper) */
export function bodyText(c, ...a) {
  const t = tintReal || ctx;
  if (linesOnly) return;
  if (partsBw() || !lightLayer || !Object.hasOwn(t, 'fillText')) { ctx.fillStyle = c; ctx.fillText(...a); return; }
  t.save(); t.fillStyle = c; Object.getPrototypeOf(t).fillText.apply(t, a); t.restore();
}
/* a fill that is ink (a solid mark with no outline: a transducer, an arrowhead), so in the part's line colour */
export function inkFill(c) {
  tintInk = true;
  try { ctx.fillStyle = c; } finally { tintInk = false; }
}
/* One ink for every free-space part's lines: near white on the dark bench, near black on the light one, so a bench
   reads as one drawing and colour is left to what a part is made of (its fill) and to the light. A body filled solid
   (a mirror, an imported mount, a housing) takes the ink that shows on it: bodyInk. */
export const benchInk = () => lightLayer ? '#1d2226' : '#eef1f3';
export const bodyInk = (r, g, b) => (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.42 ? '255,255,255' : '0,0,0';
const oneInk = el => !NET_3D.has(el.type) && el.type !== 'draw' && el.type !== 'stl' && el.type !== 'mirror';
/* A part's lines again, with nothing filled: drawn over the light, so a beam passes under the outline of what it
   goes through instead of painting over it. The bars that are a part's body (a screen, a mirror's face) stay under. */
function drawLines(el) {
  const sel = el.id === selectedId || extraSel.has(el.id);
  linesOnly = true; tintBars = true;
  try { tinted(partsBw() ? BW_LINE : el.lineColour || (oneInk(el) ? benchInk() : ''), '', sel ? selInk() : null, () => drawBody(el)); } finally { linesOnly = false; tintBars = false; }
}
export function draw(el) {
  const up = exporting || linesOnly ? 0 : settleLeft(el.id);
  if (!up) { drawStill(el); return; }
  // (a part just put down: a little larger and above its place, coming to it)
  const x = sx(el.x), y = sy(el.y);
  ctx.save(); ctx.translate(x, y - 12 * up); ctx.scale(1 + 0.06 * up, 1 + 0.06 * up); ctx.translate(-x, -y);
  try { drawStill(el); } finally { ctx.restore(); requestRender(); }
}
function drawStill(el) {
  if (partsBw() && el.type !== 'draw') { tinted(BW_LINE, BW_FILL, null, () => { drawBody(el); if (el.type !== 'fcomp') ELEC_UI.drawExtras(el); }); return; }
  if ((el.lineColour || el.fillColour) && el.type !== 'draw') tinted(el.lineColour || (oneInk(el) ? benchInk() : ''), el.fillColour, el.id === selectedId || extraSel.has(el.id) ? selInk() : null, () => drawBody(el));
  else if (oneInk(el)) { tintBars = true; try { tinted(benchInk(), '', el.id === selectedId || extraSel.has(el.id) ? selInk() : null, () => drawBody(el)); } finally { tintBars = false; } }
  else drawBody(el);
  if (el.type !== 'fcomp') ELEC_UI.drawExtras(el);                                               // ELEC hook: electrical ports on optical parts
}
/* A body's drawing from above (core/topview.js) put on the bench: what it covers filled solid, so it hides what
   lies under it; its sharp folds, fading out as it gets small; its outline. f: its frame; sc: mm per unit.
   o: { fill, line, fold: opacity → colour, sel } */
/* the soft shadow a body throws on the bench, d pixels down: set on a context before the body is filled */
function benchShadow(c, d) { c.shadowColor = lightLayer ? 'rgba(60,45,20,0.22)' : 'rgba(0,0,0,0.5)'; c.shadowBlur = 2.2 * d; c.shadowOffsetX = 0.6 * d; c.shadowOffsetY = d; }
export function paintTopView(f, tv, sc, o) {
  const [ox, oy] = toWorld(f, 0, 0), [ax, ay] = toWorld(f, 1, 0), [bx, by] = toWorld(f, 0, 1);
  // (a point of it to the screen: straight in its two places, so six numbers for them all, worked out once)
  const k = V().scale * sc, x0 = sx(ox), y0 = sy(oy), xu = (ax - ox) * k, xv = (bx - ox) * k, yu = (oy - ay) * k, yv = (oy - by) * k;
  const trace = (lines, close) => {
    ctx.beginPath();
    for (const P of lines) {
      for (let i = 0; i < P.length; i += 2) { const u = P[i], v = P[i + 1], x = x0 + xu * u + xv * v, y = y0 + yu * u + yv * v; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      if (close) ctx.closePath();
    }
  };
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  trace(tv.loops, true);
  if (o.fill) {
    ctx.fillStyle = o.fill;
    if (o.shadow !== 0 && !figure) {                    // a soft shadow on the bench under it, so it sits on the bench instead of being printed on it
      const d = Math.min(7, 2 + 0.05 * Math.max(0, tv.top || 0) * sc * V().scale) * (o.shadow || 1);
      ctx.save(); benchShadow(ctx, d); ctx.fill(); ctx.restore();
    } else ctx.fill();
  }
  if (o.tone && tv.light) {                             // its faces towards the eye a little lighter, those sloping away darker
    if (tv.light.length) { trace(tv.light, true); ctx.fillStyle = 'rgba(255,255,255,' + (0.17 * o.tone).toFixed(3) + ')'; ctx.fill(); }
    if (tv.dark.length) { trace(tv.dark, true); ctx.fillStyle = 'rgba(0,0,0,' + (0.2 * o.tone).toFixed(3) + ')'; ctx.fill(); }
    trace(tv.loops, true);
  }
  if (o.sel) { ctx.strokeStyle = selInk(); ctx.lineWidth = 2.6; ctx.stroke(); }
  const px = tv.cell * (tv.grid || 1024) * sc * V().scale;           // about its size on screen
  if (o.fold && px > 40 && tv.folds.length) { trace(tv.folds); ctx.strokeStyle = o.fold(Math.min(1, (px - 40) / 80)); ctx.lineWidth = 0.7; ctx.stroke(); }
  if (o.line) { trace(tv.edges); ctx.strokeStyle = o.line; ctx.lineWidth = 1.1; ctx.stroke(); }
  ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
}

/* The same for a body that stands still (a mount, as a sweep plays): drawn alike twice running it is kept as a picture of its
   own, its shadow with it, and put down from then on, on the same pixels. A bench has dozens of them, each with a soft
   shadow, and a step that turns one mirror drew them all again. Anything that would draw it another way is in the key: where
   it stands, the view, the screen's pixels, its colours. id: whose it is; one coloured by hand, or on its way to a file, is drawn */
const KEPT_PX = 24e6;                                       // (the pixels kept in all, about 100 MB; past it, drawn)
const keptViews = new Map(); let keptPx = 0;
export const keptDrawn = { put: 0, drawn: 0 };
export function keptForget() { keptViews.clear(); keptPx = 0; keptDrawn.put = keptDrawn.drawn = 0; }
// (for the tests)
function keptDrop(id) { const K = keptViews.get(id); if (K && K.pic) keptPx -= K.pic.width * K.pic.height; keptViews.delete(id); }
/* room for so many more: those not put down for a second (another bench's, one gone) go first */
function keptRoom(n, now) {
  if (keptPx + n > KEPT_PX) for (const [id, K] of keptViews) if (K.pic && now - K.at > 1000) keptDrop(id);
  return keptPx + n <= KEPT_PX;
}
export function paintKeptView(id, f, tv, sc, o, colours) {
  const real = ctx, T = !exporting && !figure && !tintReal && real.globalAlpha === 1 && typeof real.getTransform === 'function' ? real.getTransform() : null;
  if (!T || T.b || T.c) { paintTopView(f, tv, sc, o); return; }
  const [ox, oy] = toWorld(f, 0, 0), [ax, ay] = toWorld(f, 1, 0), [bx, by] = toWorld(f, 0, 1);
  // (where it stands is held against where it was drawn, to a hundredth of a pixel: a mirror swept through a wavelength moves
  // its mount by less than that)
  const at = [sx(ox), sy(oy), sx(ax), sy(ay), sx(bx), sy(by)], key = [sc, V().scale, T.a, T.d, T.e, T.f, real.canvas.width, real.canvas.height, lightLayer, selInk(), colours].join();
  let K = keptViews.get(id);
  if (!K || K.key !== key || K.tv !== tv || K.at6.some((v, i) => Math.abs(v - at[i]) * T.a > 0.01)) { keptDrop(id); if (keptViews.size > 2000) { keptViews.clear(); keptPx = 0; } keptViews.set(id, { key, tv, at6: at, pic: null }); keptDrawn.drawn++; paintTopView(f, tv, sc, o); return; }
  if (!K.pic) {
    // its box in the screen's pixels, with room for its lines and its shadow (as paintTopView has them)
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const L of [tv.loops, tv.edges]) for (const P of L) for (let i = 0; i < P.length; i += 2) {
      const [wx, wy] = toWorld(f, P[i] * sc, P[i + 1] * sc), x = sx(wx) * T.a + T.e, y = sy(wy) * T.d + T.f;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const room = Math.ceil(30 * Math.max(T.a, 1)), cw = real.canvas.width, ch = real.canvas.height;
    x0 = Math.floor(x0) - room; y0 = Math.floor(y0) - room; x1 = Math.ceil(x1) + room; y1 = Math.ceil(y1) + room;
    const w = x1 - x0, h = y1 - y0;
    // (one larger than the view, or out of it, or one too many: drawn)
    if (!(w > 0 && h > 0) || w * h > cw * ch || x1 < 0 || y1 < 0 || x0 > cw || y0 > ch || !keptRoom(w * h, performance.now())) { keptDrawn.drawn++; paintTopView(f, tv, sc, o); return; }
    const pic = document.createElement('canvas'); pic.width = w; pic.height = h;
    const c = pic.getContext('2d'); c.setTransform(T.a, 0, 0, T.d, T.e - x0, T.f - y0);
    ctx = c; try { paintTopView(f, tv, sc, o); } finally { ctx = real; }
    K.pic = pic; K.x = x0; K.y = y0; keptPx += w * h;
  }
  keptDrawn.put++; K.at = performance.now();
  real.save(); real.setTransform(1, 0, 0, 1, 0, 0); real.drawImage(K.pic, K.x, K.y); real.restore();
}

/* A part's body seen from above, piece by piece, kept for as long as the part stays what it is (every setting but
   where it stands and what it is called): make() gives its pieces, each { T: triangles, … }. */
const BODY_KEEP = 300, BODY_VIEWS = new WeakMap(), BODY_SKIP = new Set(['x', 'y', 'angle', 'name', 'label', 'sweeps', 'z', 'id', 'group', 'locked', 'bench']);
/* The same views by what they are of, whichever object the part is now: Undo, Redo and a bench opened again make every
   part anew, and each one's body was worked out again (forty parts: over a second). The latest used, to BODY_BYTES of
   them (the numbers they hold), so a long session keeps no more than that. */
const BODY_BYTES = 48e6, BODY_SEEN = { M: new Map(), bytes: 0 };
/* a part's settings as one text: its own place and name left out (a hole's place in it kept), a long one by what long makes of it */
const bodyJson = (el, long) => JSON.stringify(el, function (k, v) { return this === el && BODY_SKIP.has(k) ? undefined : typeof v === 'string' && v.length > 200 ? long(v) : v; });
/* a long text (an imported body's triangles) by its length and two sums of it */
const longSum = s => { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = (Math.imul(b, 33) + c) | 0; } return s.length + ':' + a + ':' + b; };
const viewBytes = views => { let n = 0; const add = L => { for (const P of L || []) n += 8 * P.length; }; for (const { p, v } of views || []) { n += (p.T ? p.T.byteLength || 8 * p.T.length : 0) + 200; for (const k of ['loops', 'edges', 'folds', 'light', 'dark']) add(v[k]); } return n; };
function bodySeen(key, work) {
  const S = BODY_SEEN; let q = S.M.get(key);
  if (q) { S.M.delete(key); S.M.set(key, q); return q.views; }
  const views = work();
  q = { views, bytes: viewBytes(views) + 2 * key.length };
  S.M.set(key, q); S.bytes += q.bytes;
  for (const [k, x] of S.M) { if (S.bytes <= BODY_BYTES || k === key) break; S.M.delete(k); S.bytes -= x.bytes; }
  return views;
}
export let bodiesMade = 0;                    // (the tests: how many were worked out)
export function bodyViews(el, make, grid = 256) {
  const sig = bodyJson(el, v => v.length);
  // (the latest BODY_KEEP of the ways it has stood: a part a sweep tips comes back to the same poses every cycle, and
  // with one kept its body was worked out again at every step)
  let M = BODY_VIEWS.get(el);
  if (!M) BODY_VIEWS.set(el, M = new Map());
  let views = M.get(sig);
  if (views !== undefined) { M.delete(sig); M.set(sig, views); return views; }
  views = bodySeen(grid + bodyJson(el, longSum), () => {
    bodiesMade++;
    const pieces = make();
    return (pieces && pieces.map(p => ({ p, v: topView(p.T, el.tip || 0, el.roll || 0, { grid }) }))) || null;
  });
  M.set(sig, views);
  if (M.size > BODY_KEEP) M.delete(M.keys().next().value);
  return views;
}
/* A free-space part is drawn as its body seen from above (core/part-solids.js, the body the 3D view shows), each piece
   in its colour, its faces toned by which way they point. Level, its symbol is then drawn over the body (the marks
   that say what it is); tipped or rolled, the body alone, since the symbol is a drawing of it standing level. Glass
   that is already drawn as its true outline level (a lens, a cube, a prism) keeps that drawing level. A mirror and an
   imported body draw themselves this way. */
const SOLID_LEVEL = new Set(['waveplate', 'polariser', 'filter', 'mask', 'gain', 'faraday', 'isolator', 'stop', 'block', 'screen', 'grating', 'aom', 'eom', 'nlc', 'detector', 'spectrometer', 'ccd', 'source', 'lens', 'cube', 'prism', 'crystal']);
/* level, these are their body alone with a mark or two on it (an active area, an arrow): the body carries the selection
   and the lines over the light */
const BODY_ONLY = new Set(['block', 'gain', 'faraday', 'isolator', 'aom', 'detector', 'spectrometer', 'ccd', 'source']);
/* level, glass already drawn as its true outline: the body gives its tone and shadow, the symbol its lines (its own
   fills left out, symFillOff) */
const BODY_GLASS = new Set(['lens', 'cube', 'prism', 'crystal']);
let symFillOff = false;
/* a housing (a detector's, a spectrometer's, a camera's, a laser's), near black in the 3D view: one grey on the bench, which
   shows on both plates */
const HOUSING = { '#2b3338': '#737e86', '#2b2622': '#737e86', '#1b1f22': '#5a646b' };
/* words on a detector's housing, in whichever of a near black and a near white stands out more from it as it is drawn (its
   colour, its top a little lighter: paintTopView) */
export function housingInk(el) {
  const rgb = hexRgb(partsBw() ? BW_FILL : /^#[0-9a-f]{6}$/i.test(el.fillColour) ? el.fillColour : isPdva(el) ? '#5c6670' : HOUSING['#2b3338']).map(v => v + 0.17 * (255 - v));
  const L = 0.2126 * srgbLin(rgb[0]) + 0.7152 * srgbLin(rgb[1]) + 0.0722 * srgbLin(rgb[2]);
  return (L + 0.05) / 0.056 > 1.05 / (L + 0.05) ? '#0e1417' : '#ffffff';
}
/* is this the pass of the parts' lines over the light? (a part leaves out what is no outline: a graph beside it) */
export const overLight = () => linesOnly;
/* is (lx, ly), in the part's own frame, on the body it is drawn with? (as drawSolid draws it) */
export function inSolid(el, lx, ly) {
  if (el.type === 'mirror' || el.type === 'stl' || el.type === 'fibre' || NET_3D.has(el.type)) return false;
  if (!(el.tip || 0) && !(el.roll || 0) && !SOLID_LEVEL.has(el.type)) return false;
  return inViews(partBody(el), lx, ly);
}
/* is (lx, ly) on one of a body's views from above? (its outline goes one way round it and the other way round a hole:
   on it where the two do not cancel) */
export function inViews(views, lx, ly) {
  return (views || []).some(({ v }) => {
    let n = 0;
    for (const P of v.loops) for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) if ((P[i + 1] > ly) !== (P[j + 1] > ly) && lx < (P[j] - P[i]) * (ly - P[i + 1]) / (P[j + 1] - P[i + 1]) + P[i]) n += P[i + 1] > P[j + 1] ? 1 : -1;
    return n !== 0;
  });
}
function drawSolid(el, sel) {
  // (a fibre port keeps its symbol: its lead is part of it)
  if (el.type === 'mirror' || el.type === 'stl' || el.type === 'fibre') return false;
  const level = !((el.tip || 0) || (el.roll || 0));
  if (level && !SOLID_LEVEL.has(el.type)) return false;
  if (level && linesOnly && !BODY_ONLY.has(el.type)) return false;   // (over the light, a level part's lines are its symbol's: its body's would cross the symbol's fills)
  const own = level && BODY_ONLY.has(el.type), under = level && BODY_GLASS.has(el.type);
  const all = partBody(el); if (!all) return false;
  const f = frame(el), views = all.slice().sort((a, b) => a.v.top - b.v.top);
  for (const { p, v } of views) {
    const c = HOUSING[p.c] || p.c || (el.type === 'filter' ? filterColour(el) : '#8a8f96'), m = /^rgba?\(([^)]+)\)/.exec(c), rgb = m ? m[1].split(',').slice(0, 3).map(Number) : [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16));
    const ink = bodyInk(rgb[0], rgb[1], rgb[2]), I = a => 'rgba(' + ink + ',' + a + ')', C = a => 'rgba(' + rgb.join(',') + ',' + a + ')', bi = benchInk();
    // (in the bench's own colours unless the part has colours of its own, or the figure is black and white: then in those)
    (partsBw() || el.lineColour || el.fillColour ? fn => fn() : untinted)(() => paintTopView(f, v, 1, p.glass ? { fill: C(0.34), line: under ? null : bi, fold: a => partTint('rgba(0,0,0,' + (0.5 * a).toFixed(3) + ')', bi), tone: 0.6, sel: sel && (!level || own) }
      : { fill: c, line: I(0.75), fold: a => I((0.4 * a).toFixed(3)), tone: 1, sel: sel && (!level || own) }));
  }
  symFillOff = under;
  return !level;                                        // level, its symbol is drawn over its body: the marks that say what it is
}
function drawBody(el) {
  const sel = el.id === selectedId || extraSel.has(el.id), U = PART_UI[el.type];
  if (!U) return;
  symFillOff = false;
  if (PART_UI[el.type] && !NET_3D.has(el.type)) { let done = false; if (el.hide3d) { ctx.save(); ctx.globalAlpha *= 0.35; try { done = drawSolid(el, sel); } finally { ctx.restore(); } } else done = drawSolid(el, sel); if (done) return; }
  try { if (el.hide3d) { ctx.save(); ctx.globalAlpha *= 0.35; try { U.draw(el, sel); } finally { ctx.restore(); } } else U.draw(el, sel); } finally { symFillOff = false; }
}

/* the page's wiring for this module: done once, from boot.js, after every module is loaded */
export function wireRender() {
  new ResizeObserver(resized).observe(stage);

  document.documentElement.classList.add('rt-noscroll');

  // the theme: the page's colours set now, and followed as the computer's changes while it is chosen
  document.documentElement.dataset.rtTheme = themeDark() ? 'dark' : 'light';
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (themePref === 'system') themeShown(); }); } catch (err) { /* an older browser: as it was set on loading */ }

}
