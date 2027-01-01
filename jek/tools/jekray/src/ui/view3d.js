import { LED_BACK, LED_FACE, isLedChip, ledHalf, ledPieces } from '../core/led-chip.js';
import { PEL_RING, isPellicle, ringR } from '../core/pellicle.js';
import { blockPieces, partSolids } from '../core/part-solids.js';
import { motionOn, settleLeft, settling } from './motion.js';
import { plainBeam, shownBeams } from '../engines/travel.js';
import { particleAz } from '../core/traps.js';
import { SPEC_L, SPEC_W } from '../parts/spectrometer.js';
import { arrDepth, ccdHeight, ccdWidth } from '../parts/ccd.js';
import { ffSag } from '../core/freeform.js';
import { grinDesign } from '../core/grin.js';
import { VOL_ROWS, BEAM_Z, Z_MAX } from '../core/constants.js';
import { clamp } from '../../../shared/core/limits.js';
import { LOCKED, TEST_MODE } from '../../../shared/core/runtime.js';
import { SWEEP_STEPS_MAX, getPath, setParam } from '../state/params.js';
import { fmtIrr, fmtLine } from '../core/format.js';
import { MOD_COLOURS } from '../core/modulators.js';
import { m2Of } from '../core/pulses.js';
import { beamAt, envelopeSteps, isHigherMode, m2Env, modeM2 } from '../core/beams-hom.js';
import { RF_METALS, DETECTOR_MATERIALS, hornLam } from '../core/rf.js';
import { deg } from '../core/maths.js';
import { extraSel, project, selectOne, selectedId, typeLabel } from '../state/project.js';
import { GAIN_HOSTS } from '../parts/gain.js';
import { MIRROR_SUB, coatOpaque, mirrorCoated } from '../core/mirror-coat.js';
import { netAccent, netSize, netSwitched } from '../core/net-size.js';
import { elecSymbol } from './elec.js';
import { rotatorLength, rotatorOD } from '../core/rotator-housing.js';
import { laserHoused, laserJacks, laserLabels, laserPieces, laserStand, laserTop, letteringInk, paintLaserWarning } from '../core/laser-housing.js';
import { DET_HOUSING, detHeight, detHoused, detJacks, detPowerJack, detWidth, diodeBarrel, pairBore } from '../core/det-housing.js';
import { isPair } from '../core/det-pair.js';
import { BASE_SLOT, hBox, holderPieces, partHousing } from '../core/holders.js';
import { PDVA_LABEL, PDVA_MESH } from './pdva-model.js';
import { isPdva, pdvaPlace } from '../core/pd-model.js';
import { DIODE_FACE, JACKETS, gainGlow, lookR, bodyFinish, bodyLook, coatLook, metalRgb, shgAlong, spectrumRgb } from '../core/looks.js';
import { FREE_3D, NET_3D, applyHolders, fieldDec, getEl, heldWhole, holderOf, holderPost, lightMode, lightOf, srcBody } from '../state/elements.js';
import { FC, fcH, fcLive, fibreNetCached, netPower, pkey, portWorld, portsOf, portsOfOptic } from '../engines/fibre.js';
import { ELEC, ELEC_IN, ELEC_KINDS, elecPortNames, lockinSensList, scopeExt, scopeRun, scopeSignals, solve, specSignal, wireLate } from '../engines/elec.js';
import { INST } from './instruments.js';
import { osaLines, osaPeak, osaSpan, osaTrace } from '../engines/detector.js';
import { PIC_GREEN } from '../engines/pic.js';
import { benchName, curBench, linkPartner, onTab } from '../state/tabs.js';
import { tableEdges } from '../core/bench-size.js';
import { lensSurfaces, polyVerts, rawSag, sagFn, lensStacks } from '../core/geometry.js';
import { crystalGeom, elementSurfaces, meshOf } from '../core/stl.js';
import { frame, toWorld } from '../core/mask.js';
import { filterT } from '../core/crystals.js';
import { wavelengthColour } from '../core/colour.js';
import { C_SI } from '../core/cells.js';
import { hooks } from '../core/hooks.js';
import { reelSpot, runToReel } from '../core/cable-route.js';
import { BOX_FLOOR_T } from '../core/boxes.js';
import { BOX_INK } from './boxes.js';
import { lastTrace, loadGen, setRoll, setTip, setZ, tippable, traceKeyNow, traceOther, traceStore, traceStoreOn, zOf } from '../engines/trace.js';
import { shownLight } from '../engines/steady.js';
import { cycleGen, cycleLight, cycleShown } from '../engines/cycle-light.js';
import { scatDbOf, scatFieldAt, scatReach } from '../engines/scatter-field.js';
import {
  H, W, getCss, answering, beamPowerShare, benchBg, benchHoles, benchLight, bez, byPowerOn, FIBRE_HANDLE_3D, cableFeet, cableFeetKey, fibreSegs, fibreSplit, filterColour,
  halfSize, hornShape, moveGrip, powerFade, powerTop, rayPowerShare, symbolCanvas, rayAlpha, rayDensity, rayLegs,
  rayTops, beamSkin, mostShare, requestRender, resize, bodyAhead, segPlanes, selFibre, selection, setSelFibreId, setSelection, surfPoints,
  drawnRays, otherHalves, scatFadeOf, fanFade, scatLevel, FSYM, whiteRuns
} from './render.js';
import { groupOf } from './drawings.js';
import { mateSpread, poseCarry, poseSnap, poseTurn } from '../core/mates.js';
import { dragHint, snapMove, snapStep, snapVal } from './pointer.js';
import {
  MOVES, SW, fieldHeld, playing, swAsk, swDrop, swPool, swRelease, renderedPeriod, sweepBenchEdited, sweepLeft, sweepsGiveWay,
  sweepJob, sweepVol
} from './sweeps.js';
import { FINER } from './finer.js';
import { qW } from '../engines/fibre-face.js';
import {
  stepClaim, stepDelete, stepDropLayer, stepKeep, stepMaps, stepNow, stepOnDrop, stepRunEntries, stepStore,
  stepTouch
} from '../engines/sweep-store.js';
import { panelHeld, renderPanel, syncPanel } from './panel.js';
import { h } from '../../../shared/ui/dom.js';
import { TURN_N, turnsSlowly } from '../core/turn-rate.js';
import { magma, magmaPaper, scatRamp } from './plots.js';
import { QFree, beamQ, cavEventABCD, ccInv, mfree, qThrough } from '../engines/cavity.js';
import { runLeftOut, runSaid, popKeyOf, popRun, popSources, popState } from '../engines/beam-tree.js';
import { fieldCutShown } from './heavy.js';
import { volData, volDisp, volDispLine, volLightBox, volMerge, volRay, volStitch } from '../engines/volume.js';
import { diffractionLater, popScreenCache } from '../engines/pd-cavity.js';
import { phosphorCanvas, phosphorForget, phosphorRoll, phosphorTexture } from './phosphor.js';
import { benchMenu, changed, fitView, hideCtxMenu, toast, typingIn } from './actions.js';
import { accountGate } from '../../../shared/ui/pro.js';
import { checkpoint, undo } from './tabs.js';
import { qrLink } from '../io/share.js';
import { menuIcons } from '../io/packs.js';
import { exp, palette } from './experimental.js';
import { fillRail, setPalette } from './rail.js';
import { fieldWorker, fwBusy, fwGiveUp, fwProject, fwRequest, fwUnpackRun } from '../page/workers.js';
import { sayText, setMark, setProp } from './say.js';
import { lineArt } from './line-art.js';

/* a computer drawing its 3D with no graphics card, its processor standing in for one (c: a WebGL context) */
export const noCard = c => { const e = c.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|softpipe|basic render/i.test(String(c.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : c.RENDERER))); };
/* ==========================================================================
   3D view: a tab of free-space parts seen in three dimensions, turned and zoomed as in a CAD
   program (the default mouse: right-drag turns, middle-drag pans, the wheel zooms;
   or a trackpad's). The bench is the same: every part sits at the beam height above the
   breadboard, made from its own numbers (a lens from its surfaces, a mirror from its sag), and
   the light is drawn as the trace has it, rays as lines and Gaussian beams as tubes as wide as
   they are in the bench plane and out of it. Nothing is worked out here that the trace has
   not: it is a view. Fibre, electronic and chip parts (and drawings) are left out of it.
   three.js is fetched from the site the first time a 3D view opens.
   ========================================================================== */
const resize2d = () => resize();                          // the 2D bench's own (V3D has a resize of its own)
export const V3D = (() => {
  const BEAM_H = BEAM_Z;                                 // mm: the beam above the breadboard's top, unless a part says otherwise
  const BOARD_T = 12.7, PITCH = 25;
  const VIEWS = { front: [0, -1, 0], back: [0, 1, 0], left: [-1, 0, 0], right: [1, 0, 0], top: [0, -1e-4, 1], bottom: [0, -1e-4, -1], iso: [1, -1, 0.85] };
  let T = null, RoomEnv = null, loading = null;           // three.js, once loaded
  let D = null, R = null;                                 // the page's parts, and the renderer's
  const st = new Map();                                   // per tab: { on, cam: { p, t } }
  let ctrl = (() => { try { return localStorage.getItem('jek-3d-mouse') === 'trackpad' ? 'trackpad' : 'default'; } catch (e) { return 'default'; } })();
  let names = false;                                    // (the parts' names over them: Display › Names)
  // a tool of the view's own (the mate tool, ui/mate3d.js): it sees the canvas's presses and the keys first, and takes
  // those it wants (the left button, as a rule: turning and panning stay the view's)
  let tool = null;
  // what the tool asks of the view: no parts taken hold of (picking faces)
  const noParts = () => LOCKED || !!(tool && tool.noParts && tool.noParts());      // (a locked embed: its parts are looked at, not taken hold of)

  // fibre, electronic and chip parts (and drawings) are not drawn in 3D: their tab still opens there
  const blockers = id => project.elements.filter(e => e.bench === id && !FREE_3D.has(e.type) && !NET_3D.has(e.type));
  const shown3 = e => (FREE_3D.has(e.type) || NET_3D.has(e.type)) && e.type !== 'draw';
  // where a part sits: free space at its height (the beam's, as a rule), a network's parts on the table
  // (a network's part stands on the table, or on the floor of the box it is in: ui/boxes.js)
  // a network part's base: its box's floor, and its own lift above it
  const netFloor = el => hooks.boxFloor(el) + (el.lift || 0);
  const z3 = el => NET_3D.has(el.type) ? netFloor(el) : zOf(el);
  const eligible = () => true;
  const tabState = () => st.get(project.tab) || null;
  // (a feature of the tool proper: always there for a tab it can show)
  const allowed = () => true;
  const active = () => allowed() && !!(tabState() && tabState().on);
  // the board the field volumes are cut to, [x0, y0, x1, y1], while the view is on; else null
  const boardBox = () => { const vb = (active() || prep) && R && R.boardBox; return vb ? [vb.min.x, vb.min.y, vb.max.x, vb.max.y] : null; };
  // whether the field the 3D view shows is in (a sweep's step waits for it); null when the 3D view is not showing the field
  const fieldReady = () => { if (!active() || !R || !lightOf().field) return null; if (!lightOnTab()) return true; sync(); return !R.volBusy; };   // (no light on this tab: nothing to wait for)

  /* The view being got ready for a tab (setOn): { tab, done }. The tab stays in 2D, and at work, until its first picture is
     drawn; then it is on. The person going back to 2D or to another tab ends it (a tab left while its view was opening
     has it opened when it is come back to: its state's `want`) */
  let opening = null, prep = false;                       // (prep: the scene being built for it, ahead of its being on)
  /* the view got ready ahead of a click on 3D, as the pointer comes to the button (readyAhead): { tab, done } */
  let ahead = null, aheadNow = false;                     // (aheadNow: the scene being built for that)

  /* two photographs the 3D view is dressed with (jek/assets/vendor/cc0-surfaces): a scan of brushed metal, the table's
     grain, and a workshop, what its metal reflects. One that does not come is done without (null). */
  let scans = {};
  const picture = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

  function load() {
    if (T) return Promise.resolve();
    if (!loading) {
      const base = new URL('../assets/vendor/three/', location.href).href;
      const pics = new URL('../assets/vendor/cc0-surfaces/', location.href).href;
      loading = Promise.all([import(base + 'three.module.min.js'), import(base + 'RoomEnvironment.js'), picture(pics + 'brushed-metal.webp'), picture(pics + 'room.webp')])
        .then(([m, r, metal, rm]) => { T = m; RoomEnv = r.RoomEnvironment; SP.spBox.value = new T.Vector4(); SP.tCol.value = new T.Color(); T.MeshStandardMaterial.prototype.onBeforeCompile = inSpace; T.MeshStandardMaterial.prototype.customProgramCacheKey = () => 'space' + gfx; scans = { metal, room: rm }; });
      loading.catch(() => { loading = null; });
    }
    return loading;
  }

  /* ---------- the page: the 2D / 3D switch, the 3D canvas, its bar and hint ---------- */
  function init() {
    if (D || typeof document === 'undefined') return;
    const stage = document.getElementById('stage'), bench = document.getElementById('bench');
    if (!stage || !bench) return;
    const cv = h('canvas', { class: 'rt-v3d', tabindex: '0', hidden: true, 'aria-label': '3D view of this tab. Right-drag to turn it, middle-drag or Ctrl+right-drag to pan, scroll to zoom, click a part to select it.' });
    bench.after(cv);
    const b2 = h('button', { type: 'button', class: 'on', 'aria-pressed': 'true', title: 'The bench, from above (2D)', onclick: () => setOn(false) }, '2D');
    const b3 = h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => setOn(true) }, '3D');
    const sw = h('div', { class: 'rt-v3dswitch', role: 'group', 'aria-label': 'View: 2D or 3D' }, b2, b3);
    // the view's buttons, in the page's bar (page.html: Fly, the mouse, a picture); its parts' names in Display; Fit is the bar's own
    const byId = id => document.getElementById(id) || h('button', { type: 'button', hidden: true });
    const flyBtn = byId('btn3dFly'), mouse = byId('btn3dMouse'), pngBtn = byId('btn3dPng'), nm = byId('btnNames3d');
    const mouseSet = () => { mouse.setAttribute('aria-pressed', String(ctrl === 'trackpad')); mouse.classList.toggle('on', ctrl === 'trackpad'); cv.classList.toggle('turns', ctrl === 'trackpad');
      mouse.title = ctrl === 'trackpad' ? 'Mouse: trackpad (drag turns the view, Shift-drag pans). Click for a mouse' : 'Mouse: default (right-drag turns the view). Click for a trackpad'; };
    mouseSet(); backMenu(); gfxMenu(); styleMenu();
    for (const id of ['back3dMenu', 'gfx3dMenu', 'style3dMenu']) { const m = document.getElementById(id); if (m) menuIcons(m); }      // (their ticks)
    mouse.addEventListener('click', () => { ctrl = ctrl === 'trackpad' ? 'default' : 'trackpad'; try { localStorage.setItem('jek-3d-mouse', ctrl); } catch (e) { /* kept for this visit */ } mouseSet(); hintText(); });
    nm.addEventListener('click', () => { names = !names; nm.setAttribute('aria-checked', String(names)); if (R) R.key = null; requestRender(); });
    // the diffracted field in the light's own colours, a setting of the bench's (light.field3d), as the Bench panel's Light ticks are
    const tc = byId('btnTrue3d');
    tc.addEventListener('click', () => { checkpoint(); const L = lightOf(); if (L.field3d === 'colour') delete L.field3d; else L.field3d = 'colour'; if (R) R.key = null; changed(false); });
    flyBtn.addEventListener('click', () => flyStart());
    // (its item in the View menu, there in 2D too)
    byId('btnFly3d').addEventListener('click', async () => { if (!active()) await setOn(true); flyStart(); });
    pngBtn.addEventListener('click', png);
    const bar = [byId('v3dSep'), flyBtn, mouse, byId('btn3dMate'), pngBtn];
    const hint = h('div', { class: 'rt-v3dhint', hidden: true, role: 'status' });
    const flyHint = h('div', { class: 'rt-flyhint', hidden: true, role: 'status' });
    const vkey = h('div', { class: 'rt-v3dkey', hidden: true, role: 'status' });
    const box = h('div', { class: 'rt-v3dbox', hidden: true, 'aria-hidden': 'true' });
    const wait = h('div', { class: 'rt-v3dopen', hidden: true, role: 'status' }, 'Opening the 3D view\u2026', h('div', { class: 'rt-pbar rt-busy rt-indet' }));
    const cubeBarEl = cubeBar();
    stage.append(sw, hint, flyHint, vkey, box, wait, cubeBarEl);
    D = { stage, cubeBar: cubeBarEl, cv, sw, b2, b3, bar, hint, wait, mouse, nm, tc, flyBtn, flyHint, vkey, box };
    // the view's own tool first: a press it takes is not the view's
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'dblclick']) cv.addEventListener(type, e => {
      if (tool && !fly && R && tool[type] && tool[type](e)) { e.stopImmediatePropagation(); e.preventDefault(); }
    }, true);
    nearButton(b3);
    hintText();
    // flying, the mouse turns the view and the wheel sets the speed: the canvas's own handlers stand aside
    cv.addEventListener('pointerdown', e => { if (!fly) return; e.stopImmediatePropagation(); e.preventDefault(); if (document.pointerLockElement !== cv) flyLock(); }, true);
    cv.addEventListener('wheel', e => { if (!fly) return; e.stopImmediatePropagation(); e.preventDefault(); fly.speed = clamp(fly.speed * Math.exp(-e.deltaY * 0.0015), 5, 20000); flyHintText(); }, { capture: true, passive: false });
    events();
    document.addEventListener('keydown', keys, true);
    const it = document.getElementById('btnView3d');
    if (it) it.addEventListener('click', () => setOn(!(active() || opening)));
    const fv = document.getElementById('btnFit');
    if (fv) fv.addEventListener('click', () => { if (active() && R) fit(null, true); });
  }
  function hintText() {
    if (!D) return;
    if (tool && tool.hintText) { sayText(D.hint, tool.hintText()); D.hintWords = null; return; }
    const draw = project.elements.some(e => e.bench === project.tab && e.type === 'draw') ? ' · Drawings show in 2D only' : '';
    const touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    D.touch = touch;
    // (two short lines: the rest of the mouse is on the page of the docs the 3D view has)
    const lines = touch ? ['One finger turns the view, two pan and zoom', 'Tap a part to move it, again to turn it']
      : [(ctrl === 'default' ? 'Right-drag to turn the view, or click a face of the cube' : 'Drag to turn the view, or click a face of the cube') + ' \u00b7 ' + (ctrl === 'default' ? 'Ctrl+right-drag to slide it \u00b7 Scroll' : 'Two fingers to slide it \u00b7 Pinch') + ' to zoom \u00b7 F to fit', 'Click a part to move it, again to turn it'];
    // (as it was, it is let be: its place is looked for by the styles of all the stage)
    if (LOCKED) lines[1] = '';
    const words = lines[0] + '\n' + lines[1] + draw;
    if (D.hintWords !== words) { D.hint.replaceChildren(h('div', null, lines[0]), h('div', null, lines[1] + draw)); D.hintWords = words; }
  }
  /* the help shown, and gone again once the view has been turned (hintGo), or 10 s after the first press if it is not (hintSoon);
     a tool's own line stays till the view is turned */
  // (someone who has turned the view knows how: it is not shown again, and Help \u203a Keyboard and mouse shortcuts has it all)
  const TURNED = 'jek-3d-turned', hasTurned = () => { try { return !!localStorage.getItem(TURNED); } catch (e) { return false; } };
  function hintShow() { clearTimeout(D.hintT); D.hintT = 0; D.hint.classList.toggle('faded', !tool && hasTurned()); }
  function hintTurned() { if (!hasTurned()) { try { localStorage.setItem(TURNED, '1'); } catch (e) { /* shown again next time */ } } hintGo(); }
  function hintGo() { clearTimeout(D.hintT); D.hintT = 0; D.hint.classList.add('faded'); }
  function hintSoon() { if (!D.hintT) D.hintT = setTimeout(() => { D.hintT = 0; if (!tool) hintGo(); }, 10000); }
  /* the switch's state, and the 3D view shown or hidden, for the tab now showing */
  function show() {
    if (!D) return;
    const on = active(), ok = eligible(project.tab), there = allowed();
    setProp(D.sw, 'hidden', !there);
    setProp(D.wait, 'hidden', !opening); D.b3.classList.toggle('opening', !!opening);
    const mi = document.getElementById('btnView3d');
    if (mi) setProp(mi, 'hidden', !there);
    D.stage.classList.toggle('v3d', on);
    // (said on the whole app too, for the bar: its style asked instead for a 3D stage somewhere inside, and then every word
    // written anywhere on the page had the styles of all of it worked out again)
    const app = D.stage.closest('.rt-app'); if (app) app.classList.toggle('in3d', on);
    setProp(D.cv, 'hidden', !on || !R); if (!on || !R) setProp(D.cubeBar, 'hidden', true); setProp(D.hint, 'hidden', !on);
    for (const n of D.bar) setProp(n, 'hidden', !on || !R);
    if (D.touch) setProp(D.mouse, 'hidden', true);
    // the Display menu's 3D settings and Fly through: there where there is a 3D view (style.css shows the settings in 3D alone),
    // and its names of the 2D bench greyed meanwhile
    for (const n of document.querySelectorAll('#displayMenu .rt-in3d, #btnFly3d')) setProp(n, 'hidden', !there);
    for (const id of ['btnNames', 'btnNamesFixed', 'btnNamesUp', 'btnNamesDown']) { const b = document.getElementById(id); if (b) setProp(b, 'disabled', on); }
    setMark(D.tc, 'aria-checked', String(lightOf().field3d === 'colour'));
    // drawings are 2D only: the rail's Draw palette goes while the 3D view shows, and comes back after
    if (on !== D.wasOn) { D.wasOn = on; if (on && palette === 'draw') setPalette('free'); else fillRail(); }
    if (!on) setProp(D.vkey, 'hidden', true);
    if (!flyOk()) setProp(D.flyBtn, 'hidden', true);
    if (tool && !on && tool.off) tool.off();
    if (fly && !on) flyStop();
    D.b2.classList.toggle('on', !on); D.b3.classList.toggle('on', on);
    setMark(D.b2, 'aria-pressed', String(!on)); setMark(D.b3, 'aria-pressed', String(on));
    setProp(D.b3, 'disabled', !ok && !on);
    const bl = blockers(project.tab);
    setProp(D.b3, 'title', 'This tab in three dimensions (3D)' + (bl.length ? ': its free-space parts; ' + bl.length + ' fibre, electronic or chip part' + (bl.length > 1 ? 's stay' : ' stays') + ' in 2D' : ''));
    const it = document.getElementById('btnView3d');
    if (it) { setMark(it, 'aria-checked', String(on)); setProp(it, 'disabled', !ok && !on); }
    hintText();
  }
  async function setOn(on) {
    init();
    const id = project.tab, s = st.get(id) || {};
    if (on && opening && opening.tab === id) return opening.done;
    opening = null;
    if (!on || active()) {
      const back = s.on && !on;
      if (back) resize2d();                               // (a panel shut a moment ago: the bench at its size now, its view moved with it, before it is gone back to)
      st.set(id, Object.assign(s, { on, want: false }));
      if (back) flatAgain(s); else if (!on) s.flat = null;
      if (on) { s.chosen = selectedId; hintShow(); R.key = null; show(); sync(); D.cv.focus({ preventScroll: true }); }
    } else {
      st.set(id, Object.assign(s, { want: true }));
      const O = opening = { tab: id };
      show();
      return O.done = openView(O, s);
    }
    show(); requestRender();
    // (a sweep playing its field: in 3D each step has a volume too, which its render made only if the view was open)
    sweepBenchEdited();
  }
  async function openView(O, s) {
    const going = () => opening === O && project.tab === O.tab;
    try {
      await load();
      // (being got ready already: that seen through, and what is left of it done; for another tab, it stops)
      const A = ahead; if (A) { if (A.tab !== O.tab) ahead = null; await A.done; }
      if (going()) await getReady(going, s);
    }
    catch (e) { if (going()) { opening = null; s.want = false; show(); toast('The 3D view could not start in this browser (it needs WebGL)', true); } return; }
    if (!going()) return;
    opening = null; s.on = s.ready = true; s.want = false; s.chosen = selectedId;
    hintShow();
    show(); sync(); keyShow(); draw();
    D.cv.focus({ preventScroll: true });
    requestRender(); sweepBenchEdited();
  }
  /* The 3D view got ready ahead, for a click that is probably coming: the pointer (a mouse's or a pen's, no button down) on
     the 3D button, or within NEAR_PX of it two looks running, so one that only passes asks for nothing. Never on a touch
     screen, and never but for the pointer: what it needs is downloaded then only if the click would download it. It is
     getReady as the click does it, in the same small pieces while the 2D bench goes on, but for the field's volume, which
     would be asked of the worker the 2D bench's own field is waiting for. Once a tab: a second opening needs none of it. */
  const NEAR_PX = 40, NEAR_MS = 80;
  function nearButton(b3) {
    let t0 = 0, was = false;
    const mouse = e => e.pointerType !== 'touch' && !e.buttons && !(window.matchMedia && matchMedia('(pointer: coarse)').matches);
    b3.addEventListener('pointerenter', e => { if (mouse(e)) readyAhead(); });
    document.addEventListener('pointermove', e => {
      if (e.timeStamp - t0 < NEAR_MS || !mouse(e) || aheadDone()) return;
      t0 = e.timeStamp;
      const b = b3.getBoundingClientRect(), near = b.width > 0 && e.clientX > b.left - NEAR_PX && e.clientX < b.right + NEAR_PX && e.clientY > b.top - NEAR_PX && e.clientY < b.bottom + NEAR_PX;
      if (near && was) readyAhead();
      was = near;
    }, { passive: true });
  }
  const aheadDone = () => { const s = tabState(); return !!(ahead || opening || !s || s.on || s.ready); };
  function readyAhead() {
    if (aheadDone() || D.b3.disabled || !eligible(project.tab)) return;
    const s = tabState(), A = ahead = { tab: project.tab }, going = () => ahead === A && project.tab === A.tab && tabState() === s && !s.on;
    const kept = { cam: s.cam, flat: s.flat };
    A.done = (async () => {
      try { await load(); if (going()) { await getReady(going, s, true); if (going()) s.ready = true; } }
      catch (e) { s.ready = true; }                       // (no 3D in this browser: the click says so)
      // (the bench is still in 2D: what the camera of its first picture left is taken back)
      for (const k of ['cam', 'flat']) if (kept[k]) s[k] = kept[k]; else delete s[k];
      if (R) R.key = null;
      if (ahead === A) ahead = null;
    })();
  }
  const pause = ms => new Promise(r => setTimeout(r, ms || 0));
  /* Everything the first picture needs, made while the bench goes on in 2D: the models and the cables a few at a time; the
     shaders, which the graphics driver compiles by itself (with no graphics card it takes seconds) and which are only used
     once it has; and that picture, drawn on the canvas still out of sight, as a driver may leave the last of its work to it.
     Asked for by drawing straight away, they kept the whole page still until they were done; the shaders asked for all at
     once, or the models all drawn at once, still held it for a tenth of a second and more, and the driver with it, which
     draws the 2D bench too. So each is done a piece at a time (PIECE), the driver let finish a piece before the next. */
  const PIECE = { ms: 12, programs: 4, models: 4 };
  async function getReady(going, s, early) {
    renderer();
    if (!R.scene.environment) { studioShaders(); await driverDone(going); if (!going()) return; studio(); await driverDone(going); if (!going()) return; }
    resize(); await pause(); if (!going()) return;
    let t0 = performance.now();
    for (const el of project.elements.filter(e => e.bench === project.tab && shown3(e) && !e.hide3d)) {
      if (!hooks.boxHidden(el)) standOf(el);
      if (performance.now() - t0 > PIECE.ms) { await pause(); if (!going()) return; t0 = performance.now(); }
    }
    // (their cables too, each kept: the build below then only puts them up)
    // (the scene no longer the one its key says until they are all up: left half way, another tab's view is built afresh)
    const key = R.key; R.key = null;
    for (const _ of wiresIn(R.groups.wires)) if (performance.now() - t0 > PIECE.ms) { await pause(); if (!going()) return; t0 = performance.now(); }
    R.key = key;
    await pause(); if (!going()) return;
    const n = R.gl.info.programs.length;
    prep = true; aheadNow = !!early;
    try { upToDate(); } finally { prep = aheadNow = false; }
    untoned();
    await pause(); if (!going()) return;
    await shadersAsked(going); if (!going()) return;
    if (R.gl.info.programs.length === n) return;            // (all of its shaders there already: a second opening)
    await driverDone(going); if (!going()) return;
    // the picture as it will be, from the camera it will have (the 2D view, which a camera moved takes with it, left alone)
    const v = curBench().view, was = v && [v.cx, v.cy], cam = s.cam;
    if (cam) setCam(cam.p, cam.t); else openShot(false);
    if (v) [v.cx, v.cy] = was;
    if (cam) s.cam = cam; else delete s.cam;
    R.camTab = null;
    await modelsDrawn(going); if (!going()) return;
    draw(true); await driverDone(going);
  }
  // the models and cables drawn a few at a time, out of sight, so that each piece of their shapes goes to the graphics by itself
  async function modelsDrawn(going) {
    const { gl, scene, camera, groups } = R, all = [groups.parts, groups.wires].flatMap(g => g.children);
    for (let i = 0; i < all.length;) {
      const t0 = performance.now(), hid = Object.values(groups).flatMap(g => g.children).filter(o => o.visible), sh = gl.shadowMap.needsUpdate;
      for (const o of hid) o.visible = false;
      gl.shadowMap.needsUpdate = false;                    // (drawn with the whole picture)
      // (a few pixels of it: it is the shapes that are sent, not the picture that is wanted)
      gl.setViewport(0, 0, 8, 8); gl.setScissor(0, 0, 8, 8); gl.setScissorTest(true);
      try {
        do {
          const some = all.slice(i, i + PIECE.models).filter(o => hid.includes(o)); i += PIECE.models;
          for (const o of some) o.visible = true;
          gl.render(scene, camera);
          for (const o of some) o.visible = false;
        } while (i < all.length && performance.now() - t0 < PIECE.ms);
      } finally { for (const o of hid) o.visible = true; gl.shadowMap.needsUpdate = sh; gl.setScissorTest(false); gl.setViewport(0, 0, R.w, R.h); }
      await driverDone(going); if (!going()) return;
    }
  }
  /* the first picture's shaders asked for, all of them, as it will use them: three.js makes a shader for what is cut by
     planes only with that many planes in force (an empty scene drawn under as many puts them so), and the sun's shadow is
     drawn with one of its own, onto its own target. One left out is not wrong, only waited for as it is drawn */
  async function shadersAsked(going) {
    const { gl, scene, camera } = R, none = new T.Scene(), cut = new Map();
    scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m.clippingPlanes && m.clippingPlanes.length) { const n = m.clippingPlanes.length; if (!cut.has(n)) cut.set(n, new T.Group()); cut.get(n).add(o.clone(false)); break; } });
    // (each thing by itself, lit by the whole scene's lamps, so the shaders are the ones the whole scene would ask for)
    const things = scene.children.flatMap(o => (o.isLight ? [] : o.isGroup ? [...o.children] : [o]));
    let t0 = performance.now(), n0 = gl.info.programs.length;
    for (const o of things) {
      gl.compile(o, camera, scene);
      if (gl.info.programs.length - n0 < PIECE.programs && performance.now() - t0 < PIECE.ms) continue;
      await driverDone(going); if (!going()) return;
      t0 = performance.now(); n0 = gl.info.programs.length;
    }
    gl.compile(R.cube, R.cubeCam);
    try {
      for (const [n, g] of cut) { gl.clippingPlanes = Array.from({ length: n }, () => new T.Plane(new T.Vector3(0, 0, 1), 1e9)); gl.render(none, camera); gl.compile(g, camera, scene); }
    } finally { gl.clippingPlanes = []; gl.render(none, camera); }
    const to = new T.WebGLRenderTarget(4, 4);
    gl.setRenderTarget(to);
    try { for (const side of [T.BackSide, T.DoubleSide]) gl.compile(new T.Mesh(new T.BufferGeometry(), new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side })), camera, scene); } finally { gl.setRenderTarget(null); to.dispose(); }
    if (lightOf().field) { await driverDone(going); if (going()) fieldShadersAsked(); }
  }
  /* and those of the diffracted field, which is worked out while 3D is already on show: waited for in the picture it first
     appears in, they held the page half a second on a laptop, in the middle of a turn. The volumes from outside and from
     within, the solid parts' depth before them, both into the volumes' own buffer, and the buffer coloured over the picture */
  function fieldShadersAsked() {
    const { gl, scene, camera } = R, to = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType }), geo = new T.BoxGeometry(1, 1, 1), G = new T.Group(), Q = new T.Group();
    for (const side of [T.FrontSide, T.BackSide]) G.add(new T.Mesh(geo, new T.ShaderMaterial(Object.assign({ side }, VOL_LOOK()))));
    R.depthOnly = R.depthOnly || new T.MeshBasicMaterial({ colorWrite: false });
    const solid = new T.Group().add(new T.Mesh(geo, R.depthOnly), new T.InstancedMesh(geo, R.depthOnly, 1));
    volQuad(Q); for (const q of Q.children) q.material.toneMapped = false;
    gl.setRenderTarget(to);
    // (the volumes on the camera's layer 1, as volPass draws them: no lamp is on it, which is part of what the shader is)
    try { gl.compile(solid, camera, scene); camera.layers.set(1); gl.compile(G, camera, scene); } finally { camera.layers.set(0); gl.setRenderTarget(null); to.dispose(); }
    gl.compile(Q, camera, scene);
  }
  /* until the graphics driver has done what it has been given so far, without holding the page (asking a shader anything
     sooner does): each shader said to be ready, where the driver can say so; else checked by the driver itself, which
     finishes it first; and a fence after that passed. Then what three.js asks of each shader before its first use is
     asked, while the driver has nothing else to do: in the midst of drawing, the answer waits for all drawn before it */
  const checked = new WeakSet();
  async function driverDone(going) {
    const g = R.gl.getContext(), par = g.getExtension('KHR_parallel_shader_compile'), t0 = performance.now(), more = () => going() && !g.isContextLost() && performance.now() - t0 < 60000;
    const fresh = R.gl.info.programs.filter(p => !checked.has(p));
    if (!par) for (const p of fresh) g.validateProgram(p.program);
    const f = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush();
    if (f) { do await pause(15); while (more() && g.getSyncParameter(f, g.SYNC_STATUS) !== g.SIGNALED); g.deleteSync(f); }
    if (par) while (more() && R.gl.info.programs.some(p => g.isProgram(p.program) && !g.getProgramParameter(p.program, par.COMPLETION_STATUS_KHR))) await pause(15);
    if (more()) R.gl.capabilities.getMaxAnisotropy();       // (asked at the first picture on a surface)
    for (let i = 0, t = performance.now(); i < fresh.length && more(); i++) {
      fresh[i].getUniforms(); fresh[i].getAttributes(); checked.add(fresh[i]);
      if (performance.now() - t > PIECE.ms) { await pause(); t = performance.now(); }
    }
  }

  /* ---------- the renderer, its scene, camera and view cube ---------- */
  function renderer() {
    if (R) return R;
    const gl = new T.WebGLRenderer({ canvas: D.cv, antialias: true, stencil: true });   // (a picture of it is taken straight after drawing it: see png)
    // the browser can take the graphics context away (memory short, the graphics driver restarted) and give it back:
    // three.js sets itself up again, and the view is built and drawn afresh then (it stayed blank until the next change)
    D.cv.addEventListener('webglcontextrestored', () => { if (!R) return; R.key = null; R.selKey = null; R.litKey = null; if (R.volRT) R.volRT.depthOf = null; R.gl.shadowMap.needsUpdate = true; requestRender(); });
    gfxFor(gl); gl.setPixelRatio(gfxRatio());
    // (filtered over a few texels, sun.shadow.radius: a shadow's edge soft, as a lab's broad lamps give, not a point sun's)
    gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap;
    // the picture's range pressed into the screen's (toneCurve): a highlight on steel rolls off instead of clipping white,
    // and a face in shadow is lifted a little, so a black mount shows its shape and a knob does not glare. Only the
    // brightness is pressed, never the hue or the saturation, so a part keeps its colour. The breadboard, the light
    // itself (beams, the field, the glow), the names and the handles are drawn as they are (untoned)
    toneCurve();
    gl.toneMapping = T.CustomToneMapping;
    gl.toneMappingExposure = 1;
    gl.shadowMap.autoUpdate = false;                      // shadows are drawn again only when the scene is (see build), not as the view turns
    gl.autoClear = false;
    gl.localClippingEnabled = true;                      // beams cut along the surfaces they meet (see segPlanes)
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(35, 1, 1, 2e5);
    camera.up.set(0, 0, 1);
    const sun = new T.DirectionalLight(0xffffff, 1.6);
    sun.castShadow = true; sun.shadow.mapSize.setScalar(GFX[gfx].shadow); sun.shadow.bias = -0.0005; sun.shadow.radius = 5; sun.shadow.blurSamples = 16;
    const hemi = new T.HemisphereLight(0xffffff, 0x404850, 0.5);
    // the sun's light that no part shades (from where it is), and a soft light from the far side: a part in another's
    // shadow, or a face turned from the sun, is dimmed, not lost to black, as under a lab's broad lamps and pale walls
    const sunSoft = new T.DirectionalLight(0xffffff, 0), back = new T.DirectionalLight(0xffffff, 0);
    scene.add(sun, sun.target, hemi, sunSoft, sunSoft.target, back, back.target);
    const groups = { board: new T.Group(), parts: new T.Group(), wires: new T.Group(), light: new T.Group(), names: new T.Group(), sel: new T.Group() };
    for (const g of Object.values(groups)) scene.add(g);
    // a beam that is never rebuilt, too small to see, for each way beams are blended: it keeps the
    // shader every beam shares (cut by two planes, see segClip3) compiled while the beams are
    // rebuilt, so dragging a part never waits on a new one
    // (and one not cut, as the outlines and markers redrawn with them are)
    for (const blending of [T.NormalBlending, T.AdditiveBlending]) for (const cut of [true, false]) {
      const keep = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 0, -1e4, 1e-3, 0, -1e4, 0, 1e-3, -1e4], 3)),
        new T.MeshBasicMaterial(Object.assign(cut ? { clippingPlanes: [new T.Plane(new T.Vector3(0, 0, 1), 1e9), new T.Plane(new T.Vector3(0, 0, 1), 1e9)] } : {}, { transparent: true, opacity: 0, blending, side: T.DoubleSide, depthWrite: false })));
      keep.frustumCulled = false; scene.add(keep);
    }
    // the view cube: its own small scene, drawn in the top right corner over the bench
    const cube = new T.Scene(), cubeCam = new T.OrthographicCamera(-0.9, 0.9, 0.9, -0.9, 0.1, 10);
    // (its names in the page's lettering; its colours the theme's: cubeInk, as it is drawn)
    // built Y-up and turned so that its +Y face is the top: then every label reads upright
    const box = new T.Mesh(new T.BoxGeometry(1, 1, 1), ['Right', 'Left', 'Top', 'Bottom', 'Front', 'Back'].map(l => Object.assign(new T.MeshBasicMaterial({ toneMapped: false }), { name: l })));
    box.rotation.x = Math.PI / 2;
    const cubeEdge = new T.LineSegments(new T.EdgesGeometry(box.geometry), new T.LineBasicMaterial({ toneMapped: false })).rotateX(Math.PI / 2);
    cube.add(box, cubeEdge);
    R = { gl, scene, camera, sun, hemi, sunSoft, back, groups, cube, cubeCam, cubeEdge, box, target: new T.Vector3(), key: null, trace: null, selKey: null, camTab: null, w: 0, h: 0, anim: null, queued: false };
    return R;
  }
  /* the studio light round it all, its ceiling turned to be up (+z) as the bench's is; and its shaders asked for ahead of
     it, as the generator draws with them: onto a target of its own, untoned */
  let room = null;
  const ROOM_TURN = 0.6;                                   // (how the photographed rooms stand round the bench)
  function studioShaders() {
    const gl = R.gl, tone = gl.toneMapping, to = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType });
    room = room || new RoomEnv(); room.rotation.x = Math.PI / 2; room.updateMatrixWorld(true);
    gl.toneMapping = T.NoToneMapping; gl.setRenderTarget(to);
    try { gl.compile(room, R.camera); } finally { gl.setRenderTarget(null); gl.toneMapping = tone; to.dispose(); }
  }
  function studio() {
    const P = new T.PMREMGenerator(R.gl);
    R.scene.environment = P.fromScene(room, 0.04).texture;
    if (!scans.room) return;
    // the photographed room, on a ball round the scene (its brightness undone as LICENSE there says it is kept)
    const t = new T.Texture(scans.room); t.minFilter = T.LinearFilter; t.generateMipmaps = false; t.wrapS = T.RepeatWrapping; t.needsUpdate = true;
    const ball = new T.Mesh(new T.SphereGeometry(50, 48, 24), new T.ShaderMaterial({ side: T.BackSide, uniforms: { t: { value: t }, cap: { value: 0.95 } },
      vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D t; uniform float cap; varying vec2 vU; void main() { vec3 c = 8.0 * pow(texture2D(t, vU).rgb, vec3(3.0)); c *= min(1.0, cap / max(1e-3, dot(c, vec3(0.2126, 0.7152, 0.0722)))); gl_FragColor = vec4(c, 1.0); }' }));
    ball.rotation.set(Math.PI / 2, ROOM_TURN, 0);
    const sc = new T.Scene(); sc.add(ball); sc.updateMatrixWorld(true);
    R.photoRoom = P.fromScene(sc, 0).texture;
    ball.material.uniforms.cap.value = 1.9; R.scene.environment = P.fromScene(sc, 0.02).texture;   // (every other part's light: its lamps brighter than the table's, or a black mount shows no sheen)
    ball.geometry.dispose(); ball.material.dispose(); t.dispose();
  }
  /* bare metal shown the photographed room (its windows drawn across the table) in place of the plain one */
  const inRoom = m => { if (R.photoRoom) m.envMap = R.photoRoom; return m; };
  /* what is behind it all: a studio's backdrop, brightest at the level of the eye and falling off above and below, in the
     theme's colour; painted first, without depth, as the camera looks (dithered, so its slow shades show no bands) */
  const BU = { tC: { value: null }, uB: { value: null }, tR: { value: null }, uS: { value: null } };
  /* The parts as the table sees them, for its shadows and its soft reflection: each part one plain shape in its colours,
     turned over in the table (z to −z), so that a bench of any size costs the table one simple drawing a part. A shape is
     kept as long as its part is, and only moved with it. */
  const TWIN = { vertexShader: `uniform vec3 c; uniform vec4 box; varying vec3 vC; varying vec3 vN; varying float vZ;
      #ifdef EACH
        attribute vec3 tint;
      #endif
      void main() { vec4 p = modelMatrix * vec4(position, 1.0); vZ = -p.z; vN = mat3(modelMatrix) * normal; vN.z = -vN.z; vC = c;
      #ifdef EACH
        vC *= tint;
      #endif
      gl_Position = box.z > 0.0 ? vec4((p.xy - box.xy) / box.zw * 2.0 - 1.0, 1.0 - 2.0 * vZ / 260.0, 1.0) : projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `uniform float gain; varying vec3 vC; varying vec3 vN; varying float vZ;
      void main() { if (vZ < 0.0) discard; vec3 n = normalize(vN); gl_FragColor = vec4(vC * gain * (0.62 + 0.25 * n.z + 0.45 * max(0.0, dot(n, vec3(-0.19, -0.31, 0.93)))), 1.0); }` };
  function twinOf(g) {
    const L = [], W = g.matrixWorld.clone().invert();
    g.traverse(o => { const m = o.isMesh && !o.isInstancedMesh && o.visible && [].concat(o.material)[0]; if (m && !m.transparent && m.depthWrite !== false && o.geometry.attributes.position) L.push([o, m]); });
    if (!L.length) return null;
    const colour = m => m.color || (m.uniforms && m.uniforms.uC ? new T.Color(...m.uniforms.uC.value.toArray()) : new T.Color(0.5, 0.5, 0.5));
    const mat = (c, each) => new T.ShaderMaterial({ ...TWIN, side: T.DoubleSide, defines: each ? { EACH: 1 } : {}, uniforms: { c: { value: c }, gain: R.twins.gain, box: R.twins.box } });
    let geo, own = false, k;
    if (L.length === 1 && L[0][0] === g) { geo = L[0][0].geometry; k = colour(L[0][1]); }
    else {
      const n = L.reduce((q, [o]) => q + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count), 0), P = new Float32Array(3 * n), Q = new Float32Array(3 * n), C = new Uint8Array(3 * n), v = new T.Vector3(), M = new T.Matrix4(), NM = new T.Matrix3();
      let i = 0;
      for (const [o, m] of L) {
        const { position: p, normal: q } = o.geometry.attributes, ix = o.geometry.index, c = colour(m), t = [c.r, c.g, c.b].map(x => Math.round(255 * Math.max(0, Math.min(1, x))));
        M.multiplyMatrices(W, o.matrixWorld); NM.getNormalMatrix(M);
        for (let j = 0, e = ix ? ix.count : p.count; j < e; j++, i += 3) { const a = ix ? ix.getX(j) : j; v.fromBufferAttribute(p, a).applyMatrix4(M).toArray(P, i); if (q) v.fromBufferAttribute(q, a).applyMatrix3(NM).toArray(Q, i); else Q[i + 2] = 1; C[i] = t[0]; C[i + 1] = t[1]; C[i + 2] = t[2]; }
      }
      geo = new T.BufferGeometry(); own = true; geo.setAttribute('position', new T.BufferAttribute(P, 3)); geo.setAttribute('normal', new T.BufferAttribute(Q, 3)); geo.setAttribute('tint', new T.BufferAttribute(C, 3, true));
      k = new T.Color(1, 1, 1);
    }
    const t = new T.Mesh(geo, mat(k, own)); t.matrixAutoUpdate = false; t.frustumCulled = false; t.userData.own = own;
    return t;
  }
  function twins() {
    const W = R.twins || (R.twins = { sc: new T.Scene(), of: new Map(), key: null, gain: { value: 1 }, box: { value: new T.Vector4() }, flip: new T.Matrix4().makeScale(1, 1, -1) });
    if (W.key === R.partsKey) return W;
    W.key = R.partsKey; W.gain.value = benchLight() ? 1 : 0.7;
    const gone = new Set(W.of.keys());
    for (const G of [R.groups.parts, R.groups.wires]) { G.updateMatrixWorld(); for (const o of G.children) {
      gone.delete(o.id); let t = W.of.get(o.id);
      if (t === undefined) { W.of.set(o.id, t = twinOf(o)); if (t) W.sc.add(t); }
      if (t) { t.visible = o.visible; t.matrix.multiplyMatrices(W.flip, o.matrixWorld); t.matrixWorldNeedsUpdate = true; }
    } }
    for (const id of gone) { const t = W.of.get(id); W.of.delete(id); if (t) { W.sc.remove(t); t.material.dispose(); t.geometry.dispose(); } }
    return W;
  }
  /* a drawing onto a picture of its own, the view's own settings put back after it */
  function aside(f) {
    const gl = R.gl, cc = gl.getClearColor(new T.Color()), ca = gl.getClearAlpha(), sh = gl.shadowMap.needsUpdate;
    gl.shadowMap.needsUpdate = false;
    try { f(gl); } finally { gl.setRenderTarget(null); gl.setClearColor(cc, ca); gl.shadowMap.needsUpdate = sh; }
  }
  /* The parts' shadows on the table: how much of a broad lamp overhead, and how much of the room, each place on it sees.
     Kept as a picture laid on the table (so it does not change as the view turns), made again when what casts it moves:
     the parts' undersides and tops over the table (two drawings, however many parts there are), then for each place lines
     up to the lamp and out to the room, stopped by any part they pass through */
  const FULL_VS = 'varying vec2 u; void main() { u = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', LIT_Z = 260;
  function litTable() {
    if (!R.boardBox || R.litKey === R.partsKey) return;
    R.litKey = R.partsKey; R.shades = (R.shades || 0) + 1;
    const b = R.boardBox, w = b.max.x - b.min.x, h = b.max.y - b.min.y, { high: N, soft: M, lines, steps } = GFX[gfx], seen = !!(GFX[gfx].space || GFX[gfx].mirror);            // (M: its picture's own size; the heights it is worked out from are finer)
    if (!R.lit) {
      const rt = (type, n = N) => new T.WebGLRenderTarget(n, n, { type, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
      const mips = t => { if (!seen) return t; t.texture.generateMipmaps = true; t.texture.minFilter = T.LinearMipmapLinearFilter; return t; };   // (a mirror looks them up wider the further off)
      const full = (uniforms, fragmentShader) => new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: FULL_VS, fragmentShader });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      const q = new T.Mesh(g), sc = new T.Scene(); q.frustumCulled = false; sc.add(q);
      R.lit = { low: mips(rt(T.HalfFloatType)), high: mips(rt(T.HalfFloatType)), top: mips(rt(T.UnsignedByteType)), full, a: rt(T.UnsignedByteType, M), b: rt(T.UnsignedByteType, M), q, sc, cam: new T.Camera(),
        z: new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { box: { value: new T.Vector4() }, up: { value: 0 } },
          vertexShader: `uniform vec4 box; uniform float up; varying float z; void main() { vec4 p = modelMatrix * vec4(position, 1.0); z = -p.z; float d = z / ${LIT_Z.toFixed(1)}; gl_Position = vec4((p.xy - box.xy) / box.zw * 2.0 - 1.0, (up > 0.5 ? 1.0 - d : d) * 2.0 - 1.0, 1.0); }`,
          fragmentShader: 'varying float z; void main() { gl_FragColor = vec4(max(z, 0.01), 0.0, 0.0, 1.0); }' }),
        rays: full({ lo: { value: null }, hi: { value: null }, size: { value: new T.Vector2() }, sun: { value: new T.Vector2() }, zt: { value: 1 }, nl: { value: 20 }, ns: { value: 20 }, gn: { value: N } }, `uniform sampler2D lo, hi; uniform vec2 size, sun; uniform float zt, gn; uniform int nl, ns; varying vec2 u;
          float open(vec2 s, float j) {                        // s: how far across a line goes for each mm up
            float dz = zt / float(ns);
            for (int i = 0; i < ns; i++) { float z = (float(i) + j) * dz; vec2 q = u + s * z / size; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 1.0; ivec2 e = ivec2(q * gn); if (z < texelFetch(hi, e, 0).r && z + dz > texelFetch(lo, e, 0).r) return 0.0; }
            return 1.0;
          }
          void main() {
            float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453), m = fract(n * 57.31), l = 0.0, r = 0.0;
            for (int i = 0; i < nl; i++) { float k = (float(i) + 0.5) / float(nl), t = 2.399963 * float(i) + 6.2831853 * n; vec2 d = vec2(cos(t), sin(t));
              l += open(sun + 0.2 * sqrt(k) * d, m); float c = min(0.93, k); r += open(sqrt(c / (1.0 - c)) * d, m); }
            gl_FragColor = vec4(vec2(l, r) / float(nl), 0.0, 1.0);
          }`),
        soft: full({ t: { value: null }, d: { value: new T.Vector2() } }, 'uniform sampler2D t; uniform vec2 d; varying vec2 u; void main() { vec2 s = vec2(0.0); float w = 0.0; for (int i = -5; i <= 5; i++) { float x = float(i), g = exp(-0.12 * x * x); s += g * texture2D(t, u + d * x).rg; w += g; } gl_FragColor = vec4(s / w, 0.0, 1.0); }') };
    }
    const L = R.lit, W = twins(), sun = R.sun.position.clone().sub(R.sun.target.position);
    aside(gl => {
      // the tops of the parts, then their undersides
      L.z.uniforms.box.value.set(b.min.x, b.min.y, w, h); W.sc.overrideMaterial = L.z; gl.setClearColor(0, 0);
      for (const [to, up] of [[L.high, 1], [L.low, 0]]) { L.z.uniforms.up.value = up; gl.setRenderTarget(to); gl.clear(); gl.render(W.sc, R.camera); }
      W.sc.overrideMaterial = null;
      // (their colours from above, for what mirrors them and is lit by them)
      if (seen) { W.box.value.set(b.min.x, b.min.y, w, h); gl.setRenderTarget(L.top); gl.clear(); gl.render(W.sc, R.camera); W.box.value.set(0, 0, 0, 0); }
      const U = L.rays.uniforms, V = L.soft.uniforms, go = (m, to) => { L.q.material = m; gl.setRenderTarget(to); gl.render(L.sc, L.cam); };
      U.lo.value = L.low.texture; U.hi.value = L.high.texture; U.size.value.set(w, h); U.sun.value.set(sun.x / sun.z, sun.y / sun.z); U.zt.value = Math.min(LIT_Z, Math.max(20, R.content ? R.content.max.z : 120));
      U.nl.value = lines; U.ns.value = steps;
      go(L.rays, L.a); V.t.value = L.a.texture; V.d.value.set(0.75 / M, 0); go(L.soft, L.b); V.t.value = L.b.texture; V.d.value.set(0, 0.75 / M); go(L.soft, L.a);
      SP.spBox.value.set(b.min.x, b.min.y, w, h); SP.spZ.value = U.zt.value; SP.lo.value = L.low.texture; SP.hi.value = L.high.texture; SP.tLit.value = L.a.texture; SP.topC.value = L.top.texture;
      SP.tCol.value.setScalar(benchLight() ? 0.5 : 0.28); if (GFX[gfx].space) litSpace(go, L.full);
    });
    BU.tC.value = L.a.texture; BU.uB.value = SP.spBox.value;
  }
  /* The light in the space round the parts, so that they shade one another and are lit by the table: at points through the
     space over the table (SP_N across, SP_K levels up), how bright it is each way (±x, ±y, up, down), by lines out from each,
     stopped by the parts, lit by the table where they come down on it, by the room where they get away. Made with the
     table's shadows, when the parts move; a part's shading looks it up where it is, so it holds still as the view turns. */
  const SP_N = 96, SP_K = 16, SP_IN = `uniform sampler2D lo, hi; uniform vec4 spBox;
    bool spIn(vec3 p) { vec2 q = (p.xy - spBox.xy) / spBox.zw; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return false; ivec2 i = ivec2(q * 640.0); return p.z < texelFetch(hi, i, 0).r && p.z > texelFetch(lo, i, 0).r; }`;
  const SP = { spA: { value: null }, spB: { value: null }, spBox: { value: null }, spZ: { value: 1 }, lo: { value: null }, hi: { value: null }, topC: { value: null }, tLit: { value: null }, tCol: { value: null } };
  function litSpace(go, full) {
    const L = R.lit;
    if (!L.sA) L.sA = new T.WebGLMultipleRenderTargets(4 * SP_N, 4 * SP_N, 2, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false });
    if (!L.space) {
      const n = GFX[gfx].space;
      L.space = full({ lo: SP.lo, hi: SP.hi, spBox: SP.spBox, spZ: SP.spZ, tLit: SP.tLit }, SP_IN + `
        uniform sampler2D tLit; uniform float spZ; varying vec2 u; layout(location = 0) out vec4 gA; layout(location = 1) out vec4 gB;
        void main() {
          vec2 c = floor(u * 4.0), q = fract(u * 4.0); vec3 p = vec3(spBox.xy + q * spBox.zw, (c.x + 4.0 * c.y) * spZ / ${(16 - 1).toFixed(1)} + 0.3);
          bool in0 = spIn(p); vec4 a = vec4(0.0), w = vec4(1e-4); vec2 a2 = vec2(0.0), w2 = vec2(1e-4);
          float n = 6.2831853 * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
          for (int i = 0; i < ${n}; i++) {
            float z = 1.0 - (float(i) + 0.5) / ${(n / 2).toFixed(1)}, t = 2.399963 * float(i) + n, s = sqrt(1.0 - z * z), l = 2.5, v = 1.0; vec3 d = vec3(s * cos(t), s * sin(t), z); bool inside = in0;
            for (int j = 0; j < 11; j++) {
              vec3 x = p + d * l;
              if (x.z < 0.0) { vec2 k = ((p + d * (p.z / -d.z)).xy - spBox.xy) / spBox.zw; if (k.x > 0.0 && k.y > 0.0 && k.x < 1.0 && k.y < 1.0) { vec2 g = texture2D(tLit, k).rg; v = 0.8 * (0.42 + 0.58 * g.x) * (0.25 + 0.75 * g.y); } break; }
              if (x.z > spZ) break; bool h = spIn(x); if (h && !inside) { v = 0.05; break; } if (!h) inside = false;
              l *= 1.42;
            }
            vec4 f = max(vec4(d.x, -d.x, d.y, -d.y), 0.0); f *= f; a += f * v; w += f; vec2 g = max(vec2(d.z, -d.z), 0.0); g *= g; a2 += g * v; w2 += g;
          }
          gA = a / w; gB = vec4(a2 / w2, 0.0, 1.0);
        }`);
      L.space.glslVersion = T.GLSL3;
    }
    go(L.space, L.sA); SP.spA.value = L.sA.texture[0]; SP.spB.value = L.sA.texture[1];
  }
  /* a part's shading, its room's light and reflections dimmed or brightened by that (every standard material's, given as
     three.js compiles it) */
  const SP_VARY = 'varying vec3 vSpP;\n';
  function spaceVary(sh) {
    if (sh.vertexShader.includes('vSpP')) return;
    sh.vertexShader = SP_VARY + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 q = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        q = instanceMatrix * q;
      #endif
      vSpP = (modelMatrix * q).xyz; }`);
  }
  /* at Fast no room is reflected: an even light, brighter from above, stands for it (the room's picture was looked up twice
     for every pixel of every part, most of what a part cost to shade) */
  function evenRoom(sh) {
    if (GFX[gfx].room) return;
    const was = T.ShaderChunk.envmap_physical_pars_fragment, now = was.replace('textureCubeUV( envMap, worldNormal, 1.0 )', 'evenLight(worldNormal, 1.0)').replace('textureCubeUV( envMap, reflectVec, roughness )', 'evenLight(reflectVec, roughness)');
    sh.fragmentShader = sh.fragmentShader.replace('#include <envmap_physical_pars_fragment>', `#ifdef USE_ENVMAP
      vec4 evenLight(vec3 d, float r) { float u = 0.5 + 0.5 * d.z; return vec4(vec3(0.12 + 0.75 * mix(smoothstep(0.35, 0.95, u), u * u, r)), 1.0); }
      #endif
      ${now}`);
  }
  function inSpace(sh) {
    evenRoom(sh); if (!GFX[gfx].space) return;
    Object.assign(sh.uniforms, { spA: SP.spA, spB: SP.spB, spBox: SP.spBox, spZ: SP.spZ });
    spaceVary(sh);
    sh.fragmentShader = SP_VARY + `uniform sampler2D spA, spB; uniform vec4 spBox; uniform float spZ;
      float spLook(vec4 a, vec2 b, vec3 d) { vec3 s = d * d; return (d.x > 0.0 ? a.x : a.y) * s.x + (d.y > 0.0 ? a.z : a.w) * s.y + (d.z > 0.0 ? b.x : b.y) * s.z; }
      ` + sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
      { vec3 n = normalize((vec4(normal, 0.0) * viewMatrix).xyz), v = normalize(vSpP - cameraPosition), p = vSpP + 3.0 * n; vec2 q = (p.xy - spBox.xy) / spBox.zw;
        if (spBox.z > 0.0 && q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0) {
          q = clamp(q, ${(0.5 / SP_N).toFixed(5)}, ${(1 - 0.5 / SP_N).toFixed(5)}); float k = clamp(p.z / spZ, 0.0, 1.0) * ${(SP_K - 1).toFixed(1)}, k0 = min(floor(k), ${(SP_K - 2).toFixed(1)}), f = k - k0;
          vec2 a0 = (vec2(mod(k0, 4.0), floor(k0 / 4.0)) + q) / 4.0, a1 = (vec2(mod(k0 + 1.0, 4.0), floor((k0 + 1.0) / 4.0)) + q) / 4.0;
          vec4 A = mix(texture2D(spA, a0), texture2D(spA, a1), f); vec2 B = mix(texture2D(spB, a0).rg, texture2D(spB, a1).rg, f);
          float o = spLook(A, B, n), m = spLook(A, B, reflect(v, n));
          reflectedLight.indirectDiffuse *= o; reflectedLight.indirectSpecular *= 0.2 + 1.05 * m; reflectedLight.directDiffuse *= 0.45 + 0.55 * o; reflectedLight.directSpecular *= 0.3 + 0.7 * m;
        } }`);
  }
  /* a metal mirror's face: the room, and a blurred hint of the bench in it: a few lines from each point the way it reflects,
     to the parts (the colour of their tops) or the table they come to first */
  function silvered(rgb) {
    const m = inRoom(new T.MeshStandardMaterial({ color: new T.Color(...rgb), metalness: 1, roughness: 0.2, side: T.DoubleSide, envMapIntensity: 1.2 }));
    m.customProgramCacheKey = () => 'silvered' + gfx;
    m.onBeforeCompile = sh => {
      const n = GFX[gfx].mirror; if (!n) { evenRoom(sh); return; }
      Object.assign(sh.uniforms, { spBox: SP.spBox, lo: SP.lo, hi: SP.hi, topC: SP.topC, tLit: SP.tLit, tCol: SP.tCol });
      spaceVary(sh);
      sh.fragmentShader = SP_VARY + SP_IN + 'uniform sampler2D topC, tLit; uniform vec3 tCol;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
        if (spBox.z > 0.0) { vec3 n = normalize((vec4(normal, 0.0) * viewMatrix).xyz), d = reflect(normalize(vSpP - cameraPosition), n), p = vSpP + n, c = vec3(0.0); float a = 0.0, l = 3.0;
          float texel = max(spBox.z, spBox.w) / 640.0;
          for (int j = 0; j < ${n} && a < 0.98; j++) {
            vec3 x = p + d * l; float w = 1.5 + 0.07 * l, st = (1.5 + 0.09 * l) * ${(40 / n).toFixed(2)}; vec2 k = (x.xy - spBox.xy) / spBox.zw;
            if (x.z < 0.0) { l = p.z / -d.z; k = ((p + d * l).xy - spBox.xy) / spBox.zw; w = 1.5 + 0.07 * l; }        // (where it comes down on the table)
            float on = smoothstep(0.0, 1.0, 0.5 + 0.5 * min(min(k.x, 1.0 - k.x) * spBox.z, min(k.y, 1.0 - k.y) * spBox.w) / w);
            if (x.z < 0.0) { vec2 g = textureLod(tLit, clamp(k, 0.0, 1.0), 0.0).rg; float q = on * (1.0 - a); c += q * tCol * (0.42 + 0.58 * g.x) * (0.25 + 0.75 * g.y); a += q; break; }
            if (on <= 0.0) break;
            float lod = max(0.0, log2(w / texel)); vec4 t = textureLod(topC, k, lod); float o = 0.0;
            if (t.a > 0.01) { float h1 = textureLod(hi, k, lod).r / t.a, h0 = textureLod(lo, k, lod).r / t.a; o = t.a * on * clamp((h1 - x.z) / w + 0.5, 0.0, 1.0) * clamp((x.z - h0) / w + 0.5, 0.0, 1.0); }
            { float q = smoothstep(6.0, 30.0, l) * (1.0 - pow(1.0 - min(o, 0.99), st / w)) * (1.0 - a); c += q * t.rgb / max(t.a, 0.01); a += q; }     // (its own mount, close by, left out)
            l += st;
          }
          outgoingLight = outgoingLight * (1.0 - a) + c * material.specularColor; }
        #include <opaque_fragment>`);
    };
    return m;
  }
  /* the parts mirrored in the table, blurred where the table is drawn */
  function mirrored() {
    const k = GFX[gfx].table; if (!k || R.camera.position.z < 0) return;
    const w = Math.max(1, Math.round(R.w * k)), h = Math.max(1, Math.round(R.h * k));
    if (!R.mRT) R.mRT = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }); else if (R.mRT.width !== w || R.mRT.height !== h) R.mRT.setSize(w, h);
    const W = twins();
    aside(gl => { gl.setRenderTarget(R.mRT); gl.setClearColor(0, 0); gl.clear(); gl.render(W.sc, R.camera); });
    BU.tR.value = R.mRT.texture; const z = R.gl.getDrawingBufferSize(new T.Vector2()); BU.uS.value = z;
  }
  /* a photographed room behind it instead (Display › Background), out of focus: its picture fetched when it is first
     picked, the plain one shown until then, or if it is not there */
  const BACKS = [['', 'Plain'], ['lab', 'Laboratory'], ['office', 'Office'], ['white', 'White room'], ['workshop', 'Workshop']], BACK_KEY = 'jek-3d-back';
  let backdrop = ''; try { const v = localStorage.getItem(BACK_KEY); if (BACKS.some(b => b[0] === v)) backdrop = v; } catch (e) { /* plain */ }
  /* how finely the 3D view is drawn (Display › Quality), for the machine it is on: its looks alone, never the light worked
     out or how much of it is drawn. px: the most pixels to one of the page's; shadow: the sun's shadow map; high and soft: the
     heights the table's soft shadows are worked out from and their own picture, by so many lines out from each place in so many steps; space: lines out
     from each point of the light round the parts (0: no such light); table: the table's reflection, its picture's share of
     the view's size and samples (0: none); mirror: steps along a metal mirror's reflection (0: the room alone); grain: the
     metals' finish close up; scuffs: the table's */
  const GFX = {
    fast: { name: 'Fast', title: 'The least work for the graphics: even light, nothing reflected, parts that do not shade one another. For a laptop, or a bench that turns slowly', px: () => 1, shadow: 1024, high: 256, soft: 128, lines: 7, steps: 8, room: 0, space: 0, table: 0, blur: 0, mirror: 0, grain: false, scuffs: 0 },
    fine: { name: 'Fine', title: 'Parts shade one another, metal shows its grain, and the table and the mirrors have a soft reflection of the bench', px: d => Math.min(2, d), shadow: 2048, high: 640, soft: 384, lines: 20, steps: 20, room: 1, space: 24, table: 0.5, blur: 6, mirror: 40, grain: true, scuffs: 6 },
    finest: { name: 'Finest', title: 'More pixels, sharper shadows and finer reflections. For a computer with a graphics card', px: d => Math.min(3, Math.max(2, 1.5 * d)), shadow: 4096, high: 640, soft: 384, lines: 20, steps: 20, room: 1, space: 48, table: 1, blur: 12, mirror: 80, grain: true, scuffs: 6 },
  }, GFX_KEY = 'jek-3d-graphics', GFX_SLOW = 'jek-3d-slow', gfxRatio = () => GFX[gfx].px(window.devicePixelRatio || 1);
  let gfx = 'fine', gfxPicked = false; try { const v = localStorage.getItem(GFX_KEY); if (Object.hasOwn(GFX, v || '')) { gfx = v; gfxPicked = true; } else if (localStorage.getItem(GFX_SLOW)) gfx = 'fast'; } catch (e) { /* fine */ }
  // a computer drawing with no graphics card (its processor stands in for one) starts at Fast, until one is picked
  function gfxFor(gl) {
    if (gfxPicked) return;
    try { if (noCard(gl.getContext())) gfx = 'fast'; } catch (e) { /* fine */ }
    gfxTick();
  }
  function setGfx(k) {
    if (!Object.hasOwn(GFX, k)) return;
    gfxPicked = true; try { localStorage.setItem(GFX_KEY, k); } catch (e) { /* kept for this visit */ }
    gfxDraw(k);
  }
  /* A computer that turns the view slowly at Fine, with none picked (line art aside: the setting hardly changes it), is taken to Fast once the turn is done, and told so; the
     next visit starts there. Each frame drawn as the view turns is timed to the next one the browser gives, however slowly the
     hand moves, and only one with nothing else going on: no sweep playing, no part made again. (The bench's light being worked out is not that: it is the workers', and a
     bench can be at it for a minute, all of which is turned at the pace the person sees.) */
  let turnMs = [], turnTest = false;
  function turnTimed() {
    if (lined() || gfxPicked || gfx !== 'fine' || TEST_MODE && !turnTest || playing.size || !(performance.now() - R.camMoved < 100)) return;
    const t = performance.now(), n = R.builds;
    requestAnimationFrame(() => { if (R && R.builds === n && !playing.size && !answering() && !document.hidden) turnMs = turnMs.slice(1 - TURN_N).concat(performance.now() - t); });
  }
  function gfxEase() {
    if (gfxPicked || gfx !== 'fine' || !turnsSlowly(turnMs)) return;
    turnMs = []; try { localStorage.setItem(GFX_SLOW, '1'); } catch (e) { /* kept for this visit */ }
    gfxDraw('fast'); gfxTick();
    toast('3D was turning slowly on this computer, so it is now drawn at Fast. The light is the same.', false, { label: 'Back to Fine', fn: () => { setGfx('fine'); gfxTick(); } });
  }
  function gfxDraw(k) {
    gfx = k;
    if (!R) return;
    R.gl.setPixelRatio(gfxRatio());
    R.sun.shadow.mapSize.setScalar(GFX[k].shadow); if (R.sun.shadow.map) { R.sun.shadow.map.dispose(); R.sun.shadow.map = null; }
    R.gl.shadowMap.needsUpdate = true; R.litKey = null; if (R.lit) { for (const v of Object.values(R.lit)) if (v && v.dispose) v.dispose(); R.lit = null; }
    if (!GFX[k].table && R.mRT) { R.mRT.dispose(); R.mRT = null; BU.tR.value = null; }
    R.scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial) m.needsUpdate = true; });      // (its shaders, made for the setting)
    R.key = null; requestRender();
  }
  function gfxMenu() {
    const el = document.getElementById('gfx3dMenu'); if (!el) return;
    el.append(...Object.entries(GFX).map(([k, g]) => h('button', { type: 'button', role: 'menuitemradio', 'data-icon': 'check', 'data-gfx': k, title: g.title, onclick: () => { setGfx(k); gfxTick(); } }, g.name)));
    gfxTick();
  }
  function gfxTick() { for (const b of (document.getElementById('gfx3dMenu') || { children: [] }).children) b.setAttribute('aria-checked', String(b.dataset.gfx === gfx)); }
  /* what the view looks like (Display › Style): the bench as it is, or a line drawing on paper (ui/line-art.js) */
  const STYLES = [['', 'Realistic', 'The parts in their own materials, lit, on the breadboard'], ['line', 'Line art', 'A line drawing on paper: parts outlined in ink by what they are, the light as thin lines in its own colour']], STYLE_KEY = 'jek-3d-style';
  let style = ''; try { if (localStorage.getItem(STYLE_KEY) === 'line') style = 'line'; } catch (e) { /* realistic */ }
  const lined = () => style === 'line';
  function setStyle(k) {
    if (!STYLES.some(q => q[0] === k) || k === style) return;
    style = k; try { if (k) localStorage.setItem(STYLE_KEY, k); else localStorage.removeItem(STYLE_KEY); } catch (e) { /* kept for this visit */ }
    styleTick();
    if (!R) return;
    if (!k && R.lines) { R.lines.drop(); R.lines = null; }
    R.gl.shadowMap.needsUpdate = true; R.litKey = null; if (R.volRT) R.volRT.depthOf = null;
    R.key = null; requestRender();
  }
  function styleMenu() {
    const el = document.getElementById('style3dMenu'); if (!el) return;
    el.append(...STYLES.map(([k, name, title]) => h('button', { type: 'button', role: 'menuitemradio', 'data-icon': 'check', 'data-style': k, title, onclick: () => setStyle(k) }, name)));
    styleTick();
  }
  function styleTick() {
    for (const b of (document.getElementById('style3dMenu') || { children: [] }).children) b.setAttribute('aria-checked', String(b.dataset.style === style));
    // (what it has no use for greyed, and why: its paper is plain, and it draws the field in the light's colours whatever is set)
    const back = document.getElementById('back3dSub'), tc = document.getElementById('btnTrue3d'), say = (n, on, why) => { if (n.dataset.tip === undefined) n.dataset.tip = n.title; n.title = on ? why : n.dataset.tip; };
    if (back) { back.setAttribute('aria-disabled', String(lined())); say(back, lined(), 'Line art is drawn on plain paper'); }
    if (tc) { tc.disabled = lined(); say(tc, lined(), 'Line art always draws the field in the light\u2019s own colours'); }
  }
  /* a picture to keep, drawn twice as fine as it is wanted and brought down, so that thin lines are even and do not
     shimmer from one frame of a clip to the next. draw: draws the view; take: given the canvas, as large as it was drawn */
  function drawnFine(k, draw, take) {
    const { gl } = R, pr = gl.getPixelRatio(), most = Math.min(8192, gl.capabilities.maxTextureSize) / 2 / Math.max(R.w, R.h), at = lined() ? Math.max(k, Math.min(2 * k, most)) : k, other = Math.abs(at - pr) > 1e-6;
    try { if (other) gl.setPixelRatio(at); draw(); take(D.cv); } finally { if (other) gl.setPixelRatio(pr); }
  }
  async function backdropShown() {
    if (!R || R.backIs === backdrop) return;
    const want = R.backIs = backdrop, im = want ? await picture(new URL(`../assets/vendor/cc0-surfaces/back-${want}.webp`, location.href).href) : null;
    if (!R || backdrop !== want) return;
    if (R.backPic) R.backPic.dispose();
    R.backPic = null;
    if (im) { const t = R.backPic = new T.Texture(im); t.minFilter = T.LinearFilter; t.generateMipmaps = false; t.wrapS = T.RepeatWrapping; t.needsUpdate = true; }
    requestRender();
  }
  function backMenu() {
    const el = document.getElementById('back3dMenu'); if (!el) return;
    const tick = () => { for (const b of el.children) b.setAttribute('aria-checked', String(b.dataset.back === backdrop)); };
    el.append(...BACKS.map(([k, name]) => h('button', { type: 'button', role: 'menuitemradio', 'data-icon': 'check', 'data-back': k, onclick: () => { backdrop = k; try { if (k) localStorage.setItem(BACK_KEY, k); else localStorage.removeItem(BACK_KEY); } catch (e) { /* kept for this visit */ } tick(); backdropShown(); } }, name)));
    tick();
  }
  /* the scene with the backdrop behind it: drawn after everything solid, so only where none of that is (the table covers
     most of the picture), and before what is seen through */
  function drawScene(all) {
    if (lined()) {
      R.lines = R.lines || lineArt({ T, R, part: getEl, again: need0 });
      R.lines.draw({ night: !benchLight(), box: R.partsBox && !R.partsBox.isEmpty() ? R.partsBox : contentBox(), all, over: () => R.gl.render(R.scene, R.camera) });
      return;
    }
    sky(); R.sky.q.visible = true;
    try { R.gl.render(R.scene, R.camera); } finally { R.sky.q.visible = false; }
  }
  function sky() {
    backdropShown();
    if (!R.sky) {
      const m = new T.ShaderMaterial({ depthWrite: false, toneMapped: false, uniforms: { P: { value: null }, C: { value: null }, t: { value: null }, M: { value: new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(Math.PI / 2, ROOM_TURN, 0)).invert()) }, has: { value: 0 }, dim: { value: 1 }, mid: { value: new T.Vector3() }, up: { value: new T.Vector3() }, down: { value: new T.Vector3() } },
        vertexShader: 'uniform mat4 P, C; varying vec3 vD; void main() { vec4 q = P * vec4(position.xy, 1.0, 1.0); vD = mat3(C) * (q.xyz / q.w); gl_Position = vec4(position.xy, 1.0, 1.0); }',
        fragmentShader: `uniform vec3 mid, up, down; uniform sampler2D t; uniform mat3 M; uniform float has, dim; varying vec3 vD;
          void main() {
            float e = asin(clamp(normalize(vD).z, -1.0, 1.0));
            vec3 c = mix(mix(mid, up, smoothstep(-0.05, 0.9, e)), down, smoothstep(0.05, -0.85, e));
            if (has > 0.5) {
              vec3 d = normalize(M * vD);
              c = pow(dim * pow(texture2D(t, vec2(atan(d.z, -d.x) / 6.2831853, 1.0 - acos(clamp(d.y, -1.0, 1.0)) / 3.14159265)).rgb, vec3(2.2)), vec3(1.0 / 2.2));
            }
            gl_FragColor = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0, 1.0);
          }` });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      const q = new T.Mesh(g, m); q.frustumCulled = false; q.raycast = () => {}; q.renderOrder = 1e6; q.visible = false; R.scene.add(q);
      R.sky = { m, q };
    }
    const u = R.sky.m.uniforms, L = benchLight(); R.camera.updateMatrixWorld();
    u.P.value = R.camera.projectionMatrixInverse; u.C.value = R.camera.matrixWorld;
    u.mid.value.set(...(L ? [0.965, 0.95, 0.925] : [0.175, 0.195, 0.215])); u.up.value.set(...(L ? [0.86, 0.835, 0.795] : [0.055, 0.067, 0.078])); u.down.value.set(...(L ? [0.8, 0.775, 0.735] : [0.045, 0.055, 0.065]));
    u.t.value = R.backPic || null; u.has.value = R.backPic ? 1 : 0; u.dim.value = L ? 0.6 : 0.14;
  }
  // (CUBE_M: the room kept round it for its arrows)
  const CUBE_PX = 104, CUBE_M = 22;
// css px, from the top left: clear of the parts rail across the top (its height, --rt-top, however many rows it takes)
  const cubeRect = () => ({ x: R.w - CUBE_PX - CUBE_M, y: Math.max(36, (parseFloat(D.stage.style.getPropertyValue('--rt-top')) || 0) + 10) + 14, w: CUBE_PX, h: CUBE_PX });
  /* the picture R.shift css px right of the canvas's middle and R.shiftY px below it (what keeps the view in place as
     panels and the Sweeps dock open, close or are dragged) */
  function lensShift() {
    const s = R.shift || 0, sy = R.shiftY || 0;
    if (Math.abs(s) < 0.5) R.shift = 0;
    if (Math.abs(sy) < 0.5) R.shiftY = 0;
    if (!R.shift && !R.shiftY) R.camera.clearViewOffset();
    else R.camera.setViewOffset(R.w, R.h, -R.shift, -R.shiftY, R.w, R.h);
    R.camera.updateProjectionMatrix();
  }
  function resize() {
    const box = D.stage.getBoundingClientRect(), w = D.stage.clientWidth, hgt = D.stage.clientHeight, mid = box.left + w / 2, midY = box.top + hgt / 2;
    if (!w || !hgt || (w === R.w && hgt === R.h && mid === R.mid && midY === R.midY)) return;
    const w0 = R.w, h0 = R.h, mid0 = R.mid, midY0 = R.midY;
    R.mid = mid; R.midY = midY;
    R.w = w; R.h = hgt;
    R.gl.setSize(w, hgt, false); R.cleared = true;        // (its canvas is blank until it is drawn again: see events)
    R.camera.aspect = w / hgt;
    // the canvas made taller or shorter (the Sweeps dock opened, closed or dragged under it, the window resized): the
    // field of view widened or narrowed with it, so a millimetre at the target stays as many pixels as it was (a fixed
    // field of view zoomed the picture in and out as the dock moved); in 2D the scale is kept the same way
    if (h0 > 0 && hgt !== h0) R.camera.fov = 2 * Math.atan(Math.tan(R.camera.fov * deg / 2) * hgt / h0) / deg;
    // as in 2D, what is drawn stays where it was on the screen when a panel opens or closes on either side: the picture
    // shifted on the canvas by as much as the canvas's middle moved, the camera left where it is (a lens shift), so
    // near parts and far ones stay put alike (moving the camera instead slid them by different amounts)
    // (not while flying: a first-person view stays on its course)
    if (w0 > 0 && mid0 !== undefined && mid !== mid0 && !fly) R.shift = (R.shift || 0) + (mid0 - mid);
    if (h0 > 0 && midY0 !== undefined && midY !== midY0 && !fly) R.shiftY = (R.shiftY || 0) + (midY0 - midY);
    lensShift();
    R.key = null;                                         // the names are sized to the canvas
  }
  /* the tone curve, on the brightness alone (linear light, before the screen's encoding): straight up to TONE.knee, then
     a shoulder that runs smoothly up to white (1 − e^−x, its slope 1 where it starts), and a toe that lifts the dark
     (brightness to the power TONE.toe, below 1); the colour scaled by the new brightness over the old, so its hue and
     saturation are kept (a channel past white clipped) */
  const TONE = { knee: 0.45, toe: 0.8 };
  function toneCurve() {
    const C = T.ShaderChunk, was = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
    if (!C.tonemapping_pars_fragment.includes(was)) return;
    C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace(was, `vec3 CustomToneMapping( vec3 color ) {
      color *= toneMappingExposure;
      float L = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
      if ( L <= 1e-6 ) return color;
      float k = ${TONE.knee.toFixed(3)};
      float S = L < k ? L : k + ( 1.0 - k ) * ( 1.0 - exp( - ( L - k ) / ( 1.0 - k ) ) );
      float O = pow( S, ${TONE.toe.toFixed(3)} );
      return clamp( color * ( O / L ), 0.0, 1.0 );
    }`);
  }
  /* the breadboard (its colour the bench's own), the light, the names, the handles and the view cube kept out of the
     tone mapping (each material once) */
  const toneSeen = new WeakSet();
  function untoned() {
    const off = o => { for (const m of [].concat(o.material || [])) if (m && !toneSeen.has(m)) { toneSeen.add(m); if (m.toneMapped !== false) { m.toneMapped = false; m.needsUpdate = true; } } };
    for (const g of [R.groups.board, R.groups.light, R.groups.names, R.groups.sel]) g.traverse(off);
    R.cube.traverse(off);
  }
  /* The camera's near plane, brought up to a quarter of the way to the nearest thing standing on the bench (a power of two,
     so it steps seldom). The depth buffer tells faces apart about z² / (near × 2²⁴): at a fixed 1 mm that was 24 mm from
     20 m away, and faces closer than that flickered through each other as the view moved. Among the parts it is 1 mm. */
  function nearPlane() {
    if (!R.nearBoxes) R.nearBoxes = [R.groups.parts, R.groups.wires, R.groups.board].flatMap(g => g.children).map(o => new T.Box3().setFromObject(o)).filter(b => !b.isEmpty());
    let d = Infinity;
    for (const b of R.nearBoxes) { d = Math.min(d, b.distanceToPoint(R.camera.position)); if (d < 8) break; }
    const n = d < 8 || !isFinite(d) ? 1 : Math.pow(2, Math.floor(Math.log2(d / 4)));
    if (n !== R.camera.near) { R.camera.near = n; R.camera.updateProjectionMatrix(); }
  }
  function draw(ahead) {                                   // (ahead: the first picture, drawn before the view is on: getReady)
    if (!R || !(active() || ahead)) return;
    if (!ahead) turnTimed();
    R.draws = (R.draws || 0) + 1; R.cleared = false;
    untoned();
    const { gl, camera } = R;
    gl.setViewport(0, 0, R.w, R.h); gl.setScissorTest(false);
    gl.setClearColor(new T.Color(sceneBg()), 1); gl.clear();
    // seen from under the table, the breadboard fades so what is on it still shows, its edge drawn so it is still seen to be there
    const below = camera.position.z < -0.5;
    if (below !== !!R.boardBelow) {
      R.boardBelow = below;
      R.boardEdge.visible = below;
      R.groups.board.traverse(o => { if (!o.material || o === R.boardEdge) return; for (const m of [].concat(o.material)) { m.transparent = below; m.opacity = below ? 0.18 : 1; m.depthWrite = !below; m.needsUpdate = true; } });
    }
    settleDown();
    particleSizes(camera);
    spreadNames(camera);
    nearPlane(); noTable(() => volPass()); if (!lined()) { litTable(); if (benchHoles()) mirrored(); }
    // (no ambient occlusion: it darkened corners only once the view stood still, so the picture changed as it stopped)
    drawScene();
    // a tool's own overlay kept with the picture (as the view turns)
    if (tool && tool.frame) tool.frame();
    // the view cube, looking the way the camera looks
    const c = cubeRect();
    cubeInk(); cubeAim(); cubeBarAt();
    gl.setScissorTest(true); gl.setScissor(c.x, R.h - c.y - c.h, c.w, c.h); gl.setViewport(c.x, R.h - c.y - c.h, c.w, c.h);
    gl.clearDepth(); gl.render(R.cube, R.cubeCam);
    gl.setScissorTest(false); gl.setViewport(0, 0, R.w, R.h);
  }
  // the view cube's camera, looking the way the main one does
  function cubeAim() {
    const dir = R.camera.position.clone().sub(R.target).normalize();
    R.cubeCam.position.copy(dir.multiplyScalar(3)); R.cubeCam.quaternion.copy(R.camera.quaternion); R.cubeCam.updateMatrixWorld();
  }
  /* the cube in the theme's colours: a face is lighter the more it faces up, so that its three sides tell apart */
  const CUBE_LOOK = { light: { top: '#fbf8f1', side: ['#ebe4d6', '#dbd3c3'], under: '#cfc6b4', ink: '#1f232a', edge: '#7c8591' },
    dark: { top: '#565f69', side: ['#434b53', '#363d44'], under: '#2c3238', ink: '#eceae4', edge: '#99a2ab' } };
  function cubeInk() {
    const k = document.documentElement.dataset.rtTheme === 'dark' ? 'dark' : 'light';
    if (R.cubeTheme === k) return;
    R.cubeTheme = k;
    const L = CUBE_LOOK[k];
    for (const m of R.box.material) {
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
      g.fillStyle = m.name === 'Top' ? L.top : m.name === 'Bottom' ? L.under : L.side[m.name === 'Left' || m.name === 'Right' ? 1 : 0]; g.fillRect(0, 0, 256, 256);
      g.fillStyle = L.ink; g.font = '600 62px ' + (getCss('--jek-sans') || 'system-ui, sans-serif'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m.name, 128, 132);
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = R.gl.capabilities.getMaxAnisotropy();
      if (m.map) m.map.dispose();
      m.map = t; m.needsUpdate = true;
    }
    R.cubeEdge.material.color.set(L.edge);
  }
  /* round the cube: arrows that turn the view a step at a time, and the home view */
  const CUBE_STEP = 15;
  function cubeBar() {
    const btn = (k, name, title, d) => {
      const b = h('button', { type: 'button', class: 'rt-cubebtn ' + k, title, 'aria-label': name });
      b.innerHTML = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="' + d + '"/></svg>';
      b.addEventListener('click', () => (k === 'home' ? openShot(true) : turnStep(k)));
      return b;
    };
    const by = ' the view ' + CUBE_STEP + '° ';
    return h('div', { class: 'rt-cubebar', hidden: true, role: 'group', 'aria-label': 'Turn the view' },
      btn('up', 'Turn the view up', 'Turn' + by + 'up', 'M5 12.5L10 7.5L15 12.5'), btn('down', 'Turn the view down', 'Turn' + by + 'down', 'M5 7.5L10 12.5L15 7.5'),
      btn('left', 'Turn the view left', 'Turn' + by + 'left', 'M12.5 5L7.5 10L12.5 15'), btn('right', 'Turn the view right', 'Turn' + by + 'right', 'M7.5 5L12.5 10L7.5 15'),
      btn('home', 'Home view', 'Home: the whole bench, as its 3D view opens', 'M3 9.5L10 3.5L17 9.5M5 8.5V16H15V8.5'));
  }
  function cubeBarAt() {
    const c = cubeRect(), key = c.x + ' ' + c.y;
    if (D.cubeBar.hidden) D.cubeBar.hidden = false;
    if (R.cubeBarKey !== key) { R.cubeBarKey = key; Object.assign(D.cubeBar.style, { left: c.x + 'px', top: c.y + 'px', width: c.w + 'px', height: c.h + 'px' }); }
  }
  function turnStep(k) {
    const by = CUBE_STEP * Math.PI / 180 / ORBIT_K, dx = k === 'left' ? by : k === 'right' ? -by : 0, dy = k === 'up' ? by : k === 'down' ? -by : 0;
    R.anim = null;
    // (in a few frames, so that the eye follows it; at once where motion is not wanted)
    const n = motionOn() ? 8 : 1, id = {}; let i = 0;
    R.anim = id;
    const step = () => { if (R.anim !== id) return; orbit(dx / n, dy / n); if (++i < n) requestAnimationFrame(step); else { R.anim = null; keepCam(); } };
    step();
  }
  /* a part just put down comes the last 14 mm to its place, its shadow closing under it (ui/motion.js) */
  function settleDown() {
    const id = settling() || R.settled;
    if (!id) return;
    const o = R.groups.parts.children.find(q => q.userData.id === id), el = getEl(id);
    if (!o || !el) { R.settled = null; return; }
    const up = settleLeft(id);
    o.position.z = z3(el) + 14 * up; o.updateMatrixWorld(true);
    R.settled = up ? id : null; R.gl.shadowMap.needsUpdate = true;
    if (up) need();
  }
  function need0() { if (R) need(); }
  function need() { if (!R || R.queued) return; R.queued = true; requestAnimationFrame(() => { R.queued = false; if (answering()) { setTimeout(need, 0); return; } draw(); }); }
  const sceneBg = () => { const c = new T.Color(benchBg()); const hsl = {}; c.getHSL(hsl); return hsl.l > 0.5 ? '#e9e3d8' : '#101417'; };   // a warm grey room round the paper bench, near-black round the dark

  /* ---------- keeping up with the bench ---------- */
  // what the network's parts and their fibres look like on this tab (moving them changes no light, so not the trace)
  // (what a part's model shows of its settings: an instrument's figures on its screen, an attenuator's loss on its band, a
  // generator's waveform on its plate)
  const netLook = e => { if (netStyle(e) !== 'case') return e.compact ? [e.wave, !!e.off] : [e.db]; return [JSON.stringify(instrPanel(e, []))]; };
  const netKey = () => JSON.stringify([project.elements.filter(e => e.bench === project.tab && NET_3D.has(e.type)).map(e => [e.id, e.x, e.y, e.angle, netLook(e)]), hooks.boxFrames().map(b => [b.id, b.covered, b.floor, b.a, b.corners, b.holes, b.ports.map(q => [q.x, q.y])]), (project.fibres || []).map(F => [F.a, F.b, F.path, F.route, F.ta, F.tb]), (selFibre() || {}).id || '', cableFeetKey(project.tab)]);
  function sync() {
    init();
    // a tab not yet shown either way opens in 2D (3D, once chosen, stays for the visit; a share link made in 3D opens there)
    if (D && !st.has(project.tab)) st.set(project.tab, { on: false });
    const s = tabState();
    if (opening && opening.tab !== project.tab) opening = null;
    if (s && s.want && !s.on && !opening) setOn(true);
    show();
    if (!active() || !R) return;
    upToDate();
    if (R.camTab !== project.tab) { if (tool && tool.off && R.camTab !== null) tool.off(); R.camTab = project.tab; if (s.cam) setCam(s.cam.p, s.cam.t); else openShot(false); }
    // (and where the selected parts are and how they are turned, so their handles follow them, through an undo too)
    handles();
    need();
  }
  /* the selected parts' outline and handles made again if what they are drawn for has changed: at each frame of the bench,
     and once the camera has come to rest, as they are a size on the screen (left till the pointer next moved, the arrows
     of a part just zoomed to shrank from under it as it reached them) */
  function handles() {
    const sk = gz.mode + '|' + gzView() + '|' + selection().map(e => [e.id, e.x, e.y, zOf(e), e.angle, e.tip || 0, e.roll || 0, e.locked ? 1 : 0].join()).join('|');
    if (sk !== R.selKey) { R.selKey = sk; highlight(); }
  }
  // (white light is grey as far as its colours run together on the screen, so nearer or further it may part elsewhere: whiteStep)
  function rested() { handles(); gfxEase(); if (whiteStep() !== R.whiteAt) requestRender(); }
  /* the canvas at the bench's size, and the scene built from the bench as it is now, if either has changed */
  function upToDate() {
    resize();
    const key = traceKeyNow() + '|' + netKey() + '|' + (lightOf().field3d || '') + '|' + picsKey() + '|' + project.tab + JSON.stringify(curBench().table || '') + '|' + benchBg() + benchHoles() + whiteStep() + names + '|' + R.w + 'x' + R.h + '|' + faceMapsKey() + '|' + project.elements.filter(e => e.hide3d).map(e => e.id).join() + '|L' + (lightOf().rays ? 'r' : '') + (lightOf().envelope ? 'e' : '') + (byPowerOn() ? 'p' : '') + (lightOf().field ? 'f|v' + VOL.rev + lightOf().scale + (fieldHeld() ? 'h' : '') : '') + '|' + scatVolKey();   // (a particle's Scale changes no trace)
    const L = shownLight();
    if (key !== R.key || L !== R.trace) { R.key = key; R.trace = L; build(); }
  }
  /* the camera turned to look at the target, from its angle down from straight up (th) and its
     heading round the vertical (ph): exact straight above or below too, where "up" alone cannot
     say which way the picture is turned (the heading is kept from before there) */
  function aim() {
    const cam = R.camera, d = cam.position.clone().sub(R.target), r = d.length() || 1, hz = Math.hypot(d.x, d.y);
    if (hz > 1e-7 * r) R.heading = Math.atan2(d.y, d.x);
    else if (R.heading === undefined) R.heading = -Math.PI / 2;
    const th = Math.acos(clamp(d.z / r, -1, 1));
    cam.quaternion.setFromEuler(new T.Euler(th, 0, R.heading + Math.PI / 2, 'ZYX'));
    cam.updateMatrixWorld();
  }
  function setCam(p, t) { R.camera.position.fromArray(p); R.target.fromArray(t); aim(); }
  // whether a point of the bench is in the 2D view at its scale, centred at (cx, cy)
  const in2d = (e, cx, cy) => { const k = curBench().view.scale; return Math.abs(e.x - cx) < 0.5 * W / k && Math.abs(e.y - cy) < 0.5 * H / k; };
  /* The camera kept with its tab, once a move of it is over. The tab's 2D view is centred where this one looks for as long
     as 3D is on (put), so a part added from the menu lands in sight; flat is where it was, for going back to 2D (flatAgain),
     and whether the camera has looked elsewhere since. */
  function keepCam() {
    const s = tabState(), cam = { p: R.camera.position.toArray(), t: R.target.toArray() }, v = curBench().view, was = s && s.cam;
    if (s) s.cam = cam;
    if (!v) return;
    // (looking where there is no part, zoomed far out or away over the bench: the 2D view stays where it was, not an empty grid)
    const seen = (cx, cy) => project.elements.some(e => e.bench === curBench().id && in2d(e, cx, cy));
    if (s) {
      const f = s.flat, a = f && f.put[0] === v.cx && f.put[1] === v.cy ? f : v;     // (or as it was set some other way since)
      s.flat = { cx: a.cx, cy: a.cy, put: [v.cx, v.cy], moved: !!(f && f.moved) || !!was && Math.hypot(was.t[0] - cam.t[0], was.t[1] - cam.t[1]) > 1e-6 };
    }
    // (the point under the target, where the picture's middle is: off the canvas's own by its shift, lensShift)
    const c = tablePointNdc(R.w ? 2 * (R.shift || 0) / R.w : 0, R.h ? -2 * (R.shiftY || 0) / R.h : 0);
    if (!c || (W && H && !seen(c[0], c[1]) && seen(v.cx, v.cy))) return;
    v.cx = +c[0].toFixed(2); v.cy = +c[1].toFixed(2);
    if (s) s.flat.put = [v.cx, v.cy];
  }
  /* Back to 2D: the view as it was left, to the pixel, however the camera has gone (one set some other way meanwhile stays).
     Only where the camera has looked elsewhere, or another part been chosen, and what is wanted is out of it does it move:
     to the chosen parts, or with none chosen and no part in it, to the whole bench */
  function flatAgain(s) {
    const v = curBench().view, f = s.flat || v && { cx: v.cx, cy: v.cy, put: [v.cx, v.cy] }; s.flat = null;
    if (!v || v.cx !== f.put[0] || v.cy !== f.put[1]) return;
    v.cx = f.cx; v.cy = f.cy;
    if (!(W && H) || !(f.moved || s.chosen !== selectedId)) return;
    const S = selection().filter(e => e.bench === project.tab), all = S.length ? S : project.elements.filter(e => e.bench === project.tab);
    if (!all.length || all.some(e => in2d(e, v.cx, v.cy))) return;
    if (!S.length) { fitView(); return; }
    const mid = k => (Math.min(...S.map(e => e[k])) + Math.max(...S.map(e => e[k]))) / 2;
    v.cx = +mid('x').toFixed(2); v.cy = +mid('y').toFixed(2);
    if (!S.some(e => in2d(e, v.cx, v.cy))) { v.cx = S[0].x; v.cy = S[0].y; }      // (chosen far apart: the first of them)
  }
  /* the bench's own size changed (a panel beside it): its 2D view was moved to keep the picture in place, and the one it goes back to with it */
  function slid(v, dx, dy) {
    const s = tabState(), f = s && s.flat;
    if (!f || v !== curBench().view || Math.abs(f.put[0] + dx - v.cx) > 1e-9 || Math.abs(f.put[1] + dy - v.cy) > 1e-9) return;
    f.put = [v.cx, v.cy]; f.cx = +(f.cx + dx).toFixed(9); f.cy = +(f.cy + dy).toFixed(9);
  }

  /* ---------- the models ---------- */
  /* models taken down: their geometry and pictures freed. Their materials are left to be collected
     rather than disposed: disposing the last material of a kind frees its compiled shader, which the
     next build (each step of a drag) would then compile again, the slowest thing the view does */
  const disposeObj = o => o.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.userData.texs) for (const t of x.userData.texs) { phosphorForget(t); t.dispose(); } const ms = Array.isArray(x.material) ? x.material : x.material ? [x.material] : []; for (const m of ms) if (m.map) m.map.dispose(); });
  /* what a part's model is made from: everything but where it is, how it is turned and its name, so a
     part moved or turned keeps its model and is only put in its new place (a screen showing its
     pattern on its face is made again each time, its picture changing with the light) */
  const POSE = new Set(['x', 'y', 'z', 'angle', 'tip', 'roll', 'name', 'label', 'sweeps', 'hide3d', 'locked', 'group']);
  /* the settings of a part that nothing of its model shows, by its type (each checked in the browser suite, from the model itself: modelPrint): swept, it is
     not made again, with every shadow it casts, at each step. A bare laser module has its wavelength printed on it, in whole nm */
  const DETECTS = ['resp', 'gain', 'bandwidth', 'dark', 'ampNoise', 'vmax', 'demodF', 'demodPhase'];
  const UNSEEN = Object.fromEntries(Object.entries({ source: ['polAngle', 'coh', 'splitPhase', 'splitPath', 'bw', 'm2', 'tau', 'rep', 'gdd0', 'power', 'divergence'], mirror: ['gdd'], gain: ['g0', 'isat'], nlc: ['temp', 'period'], cell: ['temp', 'bField'],
    isolator: ['axis', 'extinction'], eom: ['fm', 'beta', 'bias', 'loss', 'vpi'], detector: DETECTS, cube: ['reflectS', 'reflectP'] }).map(([k, v]) => [k, new Set(v)]));
  // (a beam's width follows its waist and wavelength, a little at each step: its window is as wide to a micron. And a holder's piece is its mesh: what the
  // holder was made for, its key, is another at each step of a sweep of anything its optic has)
  const seenAs = (el, k) => el.type === 'source' && !el.mmw && k === 'wavelength' ? Math.round(el[k]) : el.type === 'source' && k === 'width' ? +(+el[k]).toFixed(3) : k === 'stock' && el.stock ? { ...el.stock, key: 0 } : el[k];
  const shapeText = el => { const o = {}, un = UNSEEN[el.type]; for (const k in el) if (!POSE.has(k) && !(un && un.has(k))) o[k] = seenAs(el, k); return JSON.stringify(o); };
  const shapeKey = el => { if (el.type === 'screen' && el.faceMap) return null; return shapeText(el) + (el.type === 'elec' && el.kind === 'node' ? '|' + teeOf(el, wiresShown()).side : '') + (el.mmw && el.type === 'detector' ? '|' + hornLam(el) : '') + ((el.type === 'detector' && !el.mmw) || laserHoused(el) ? '|z' + zOf(el) + (el.tip || el.roll ? 't' : '') : '') + (netStyle(el) === 'tube' ? '|' + (project.fibres || []).filter(F => F.a[0] === el.id || F.b[0] === el.id).map(F => (F.a[0] === el.id ? F.a[1] : F.b[1])).sort().join() : '') + (netStyle(el) === 'case' ? '|' + netLook(el)[0] : ''); };   // (an instrument's front as it is now: its menu, what is typed, a screen held)   // (a fused coupler caps the ports nothing is joined to)   // a receiving horn is built for the bench's frequency
  const disposeAll = g => { for (const o of [...g.children]) { g.remove(o); o.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.userData.texs) for (const t of x.userData.texs) { phosphorForget(t); t.dispose(); } const ms = Array.isArray(x.material) ? x.material : x.material ? [x.material] : []; for (const m of ms) if (m.map) m.map.dispose(); }); } };
  const col = c => new T.Color(c);
  /* In the Light theme the parts are seen as in a bright lab: a black-anodised housing (a laser, a photodiode, a
     mount) a mid anodised grey that still shades, not a black hole; metal reflecting a brighter room (mat.metal) */
  const paperBody3 = c => {
    const k = new T.Color(c);
    if (!benchLight()) return k;
    const hsl = k.getHSL({});
    return k.setHSL(hsl.h, hsl.s * 0.35, 0.27 + hsl.l * 0.5);
  };
  /* A machined finish's grain, worked out in the shader where the part is drawn (no texture, no UVs): a value noise of
     the point's place on the part, in mm along its own axes (so a post scaled to its length keeps its grain's size,
     and a part moved carries its grain with it). 'blast' is bead-blasted anodising: a fine pitting that tips the
     surface's normal under the sealed clear coat (the coat keeps its own normal: its roughness is the blasting's) and a faint mottle in its
     colour and roughness; 'ground' is ground steel: the same, drawn out along one of the part's axes (a post's length, z, as
     it is ground). The grain fades as it gets smaller than a pixel, so far off it is the plain finish, never a sparkle. */
  const GRAIN_GLSL = `
    float grHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float grNoise(vec3 x) {
      vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(grHash(i), grHash(i + vec3(1, 0, 0)), f.x), mix(grHash(i + vec3(0, 1, 0)), grHash(i + vec3(1, 1, 0)), f.x), f.y),
                 mix(mix(grHash(i + vec3(0, 0, 1)), grHash(i + vec3(1, 0, 1)), f.x), mix(grHash(i + vec3(0, 1, 1)), grHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
    }`;
  const GRAIN = { blast: { cell: 0.09, along: 1, tip: 0.22, mottle: 0.1, rough: 0.12, glint: 1, edge: 0.075 }, ground: { cell: 0.06, along: 0.12, tip: 0.05, mottle: 0.03, rough: 0.12 },
    printed: { cell: 0.2, along: 1, tip: 0.44, mottle: 0.05, rough: 0.2, glint: 2.2, edge: 0.09 } };
  function grain(m, kind, axis = 2) {
    const G = GRAIN[kind], f = v => v.toFixed(4), st = [1, 1, 1]; st[axis] = G.along;
    m.customProgramCacheKey = () => 'grain-' + kind + axis + gfx;
    m.onBeforeCompile = sh => {
      inSpace(sh); if (!GFX[gfx].grain) return;
      sh.vertexShader = 'varying vec3 vGrainP;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n  vGrainP = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));');
      const q = `(vGrainP * vec3(${st.map(f).join(', ')}) / ${f(G.cell)})`;
      sh.fragmentShader = 'varying vec3 vGrainP;\n' + GRAIN_GLSL + '\n' + sh.fragmentShader
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          vec3 grQ = ${q};
          float grFade = 1.0 - smoothstep(0.25, 0.8, length(fwidth(grQ)));
          float edgeW = length(fwidth(vGrainP)), edge = smoothstep(0.7, 1.8, length(fwidth(normalize(vNormal))) / max(edgeW, 1e-4)) * (1.0 - smoothstep(0.35, 1.1, edgeW));   // (an edge broken over: the surface turning within a chamfer's width; faded once that is under a pixel)
          float grLow = grNoise(vGrainP / 2.5);
          diffuseColor.rgb *= 1.0 + ${f(G.mottle)} * (grLow - 0.5);
          roughnessFactor = clamp(roughnessFactor * (1.0 + ${f(G.rough)} * grFade * (grNoise(grQ * 0.5) - 0.5) * 2.0), 0.04, 1.0);${G.edge ? `
          roughnessFactor *= 1.0 - 0.3 * edge; diffuseColor.rgb += ${f(G.edge)} * edge * (0.7 + 0.6 * grLow);` : ''}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec3 grN = vec3(grNoise(grQ), grNoise(grQ + 17.3), grNoise(grQ + 41.7)) - 0.5;
          normal = normalize(normal + ${f(G.tip)} * grFade * (grN - dot(grN, normal) * normal));`);
      // blasted metal under its dye: here and there a grain's flat facet catches the lamp or the ceiling, and winks as the
      // view turns (its grains about a pixel wide however near, one size fading into the next)
      if (G.glint) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
          { float gl2 = log2(max(0.8 * length(fwidth(vGrainP)), 0.03)), gl0 = floor(gl2); vec3 gV = normalize(vViewPosition), gU = normalize((viewMatrix * vec4(0.2, 0.3, 1.0, 0.0)).xyz); float gS = 0.0;
            for (int i = 0; i < 2; i++) {
              vec3 c = floor(vGrainP / exp2(gl0 + float(i))), h = fract(sin(vec3(dot(c, vec3(127.1, 311.7, 74.7)), dot(c, vec3(269.5, 183.3, 246.1)), dot(c, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
              vec3 n = normalize(normal + 0.9 * (h - 0.5)), w = reflect(-gV, n);
              gS += (i == 0 ? 1.0 - (gl2 - gl0) : gl2 - gl0) * (pow(max(dot(w, directionalLights[0].direction), 0.0), 14.0) + 0.4 * pow(max(dot(w, gU), 0.0), 8.0));
            }
            outgoingLight += GLINT * gS / (1.0 + 2.5 * length(fwidth(vGrainP))); }
          #include <opaque_fragment>`.replace('GLINT', f(0.028 * G.glint)));
    };
    return m;
  }
  const mat = {
    // (plain glass is all but clear, seen by its faces' reflections and its edges, glassShine; a colour given is a tint)
    glass: (c = 0xd4ece8, o = 0.14) => Object.assign(new T.MeshStandardMaterial({ color: benchLight() && o < 0.3 ? col(c).multiplyScalar(0.55) : col(c), transparent: true, opacity: o, roughness: 0.05, metalness: 0, envMapIntensity: benchLight() ? 0.35 : 1, side: T.DoubleSide, depthWrite: false }), { userData: { glassy: o <= 0.5 } }),
    metal: (c = 0xe6eaee, r = 0.12) => new T.MeshStandardMaterial({ color: col(c), metalness: 0.9, roughness: benchLight() ? Math.max(r, 0.35) : Math.max(r, 0.2), side: T.DoubleSide, envMapIntensity: 1.3 }),   // (a little of it lit as paint, and more of the room: a mirror seen from above showed the room's dark as a grey disc)   // satin on paper: a sharp mirror shows the dark it faces
    body: (c = 0x262b30) => new T.MeshStandardMaterial({ color: paperBody3(c), metalness: 0.35, roughness: benchLight() ? 0.45 : 0.55, side: T.DoubleSide }),
    matte: c => new T.MeshStandardMaterial({ color: col(c), metalness: 0, roughness: 0.8, side: T.DoubleSide }),
    // a mirror's back and edge: glass ground, not polished, a plain grey (in a lens's pale blue it was taken for one)
    ground: () => mat.matte(0x8c9094),
    glow: c => new T.MeshStandardMaterial({ color: col(c), emissive: col(c), emissiveIntensity: 0.7, roughness: 0.4, side: T.DoubleSide }),
    // a Lamp's body: a whole surface lit, not a laser's pin-point face, so gentler: pale (its light mixed with white),
    // a soft glow of its colour, frosted, so it has a shape and lights the scene without glaring
    // a material with a look of its own (core/looks.js bodyLook: silicon a grey mirror, zinc selenide yellow), else glass
    of: (m, c, o) => { const B = bodyLook(m); return !B ? mat.glass(c, o) : B.metal ? mat.tinted(B.colour, 0.3) : mat.glass(B.colour, B.opacity); },
    // a polished surface with a colour of its own (gold, a silicon lens): mostly a mirror, but lit by the lamps too, so its
    // colour shows where it faces the dark
    tinted: (c, r = 0.25) => new T.MeshStandardMaterial({ color: col(c), metalness: 0.6, roughness: r, side: T.DoubleSide, envMapIntensity: 1.3 }),
    // a black-anodised part: dyed oxide on aluminium. The oxide is a dielectric, dark and diffuse, sealed under a thin
    // clear sheen: lit as paint is (every face shaded by the lamps and the room), not as a dark mirror, which showed a
    // flat face turned from the sun as a black hole wherever it reflected a dark part of the room
    // (as Thorlabs' own photographs show it: a neutral black, #11 to #25 in its shadows, about #35 on the sides and #4b where the light falls, its edges a thin bright line);
    // c: another dye than black
    anodised: c => grain(new T.MeshPhysicalMaterial({ color: c ? col(c) : 0x0b0b0b, metalness: 0, roughness: c ? 0.9 : 0.54, specularIntensity: c ? 1 : 0.7, side: T.DoubleSide, envMapIntensity: c ? 0.3 : 0.55 }), 'blast'),   // black anodising stays black in either theme: its sheen shows its form
    // black-oxide steel (a cap screw's head): a dark finish over the metal, some of it still a mirror
    oxide: () => new T.MeshPhysicalMaterial({ color: 0x141414, metalness: 0.2, roughness: 0.55, side: T.DoubleSide, envMapIntensity: 1 }),
    // ground stainless steel (a post, an adjuster): bright, its highlights drawn out by the grinding
    steel: axis => grain(new T.MeshPhysicalMaterial({ color: col(0xd2d1cf), metalness: 0.9, roughness: 0.42, anisotropy: 0.3, side: T.DoubleSide, envMapIntensity: 0.85 }), 'ground', axis),
    // a printed metal part, bare: a grey that shades like stone, coarser in its grain than blasted anodising, a grain here and
    // there catching the light
    printed: () => grain(new T.MeshPhysicalMaterial({ color: col(0xa9a8a6), metalness: 0.8, roughness: 0.58, side: T.DoubleSide, envMapIntensity: 0.9 }), 'printed'),
    lamp: c => new T.MeshStandardMaterial({ color: col(c).lerp(new T.Color(0xffffff), 0.5), emissive: col(c), emissiveIntensity: 0.25, roughness: 0.9, metalness: 0, side: T.FrontSide }),
  };
  /* a knob's knurl, worked out in the shader round its axis (y) between y0 and y1: N ridges round it, straight along it (an
     adjuster's) or crossed (diamond: a thumbscrew's); only its rim (further than `rim` out), and faded before a ridge
     is finer than the pixels can show */
  function knurled(N, diamond, y0, y1, rim) {
    const m = mat.anodised(), f = v => v.toFixed(4); m.roughness = 0.7;
    m.customProgramCacheKey = () => ['knurl', gfx, N, diamond, f(y0), f(y1), f(rim)].join();
    m.onBeforeCompile = sh => {
      evenRoom(sh); if (!GFX[gfx].grain) return;
      sh.vertexShader = 'varying vec3 vKp, vKt, vKy;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vKp = position; vKt = normalMatrix * vec3(-position.z, 0.0, position.x); vKy = normalMatrix * vec3(0.0, 1.0, 0.0);');
      sh.fragmentShader = 'varying vec3 vKp, vKt, vKy; float knF, knA, knB;\n' + sh.fragmentShader
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          { float R = length(vKp.xz), th = atan(vKp.z, vKp.x) * ${f(N)}, y = vKp.y * ${f(N)} / max(R, 1e-3);
            knF = smoothstep(${f(y0)}, ${f(y0 + 0.15)}, vKp.y) * (1.0 - smoothstep(${f(y1 - 0.15)}, ${f(y1)}, vKp.y)) * step(${f(rim)}, R);
            knF *= 1.0 - smoothstep(0.25, 0.6, length(fwidth(vKp)) * ${f(N)} / (6.2832 * max(R, 1e-3)));
            knA = ${diamond ? 'th + y' : 'th'}; knB = ${diamond ? 'th - y' : 'th'};
            diffuseColor.rgb *= 1.0 + 0.225 * knF * (cos(knA) + cos(knB)); }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          if (knF > 0.0) normal = normalize(normal + 0.42 * knF * ((sin(knA) + sin(knB)) * normalize(vKt) + ${diamond ? '(sin(knA) - sin(knB))' : '0.0'} * normalize(vKy)));`);
    };
    return m;
  }
  /* a knob as they are turned, radius r and L long, standing on y = 0 with its outer end up: its edges bevelled, a
     countersunk socket for a hex key, the knurl round it; an adjuster's on a narrower neck, with a white mark by its rim
     that shows it turn (on its x) */
  function knobMeshes(r, L, adjuster, inPlate) {
    const s = 0.36 * r, c = Math.min(0.12 * r, 0.1 * L), dp = Math.min(0.35 * L, 3), y0 = adjuster ? 0.14 * L + 0.6 * c : c;
    const foot = adjuster ? [[0, 0], [0.7 * r, 0], [0.7 * r, 0.14 * L], [r - 0.6 * c, 0.14 * L], [r, y0]] : [[0, 0], [r - c, 0], [r, c]];
    const g0 = new T.LatheGeometry([...foot, [r, L - c], [r - c, L], [1.25 * s, L], [0.8 * s, L - 0.22 * r], [0.8 * s, L - dp], [0, L - dp]].map(q => new T.Vector2(...q)), 72).toNonIndexed();
    const P = g0.getAttribute('position').array, g = new T.BufferGeometry(); g0.dispose();
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(creasedNormals(P), 3));
    const out = [mesh(g, knurled(Math.round(2 * Math.PI * r / (adjuster ? 0.8 : 1.1)), !adjuster, y0, L - c, 0.9 * r)),
      mesh(new T.CylinderGeometry(0.53 * s, 0.53 * s, 0.1, 6).translate(0, L - dp + 0.06, 0), mat.matte(0x050505))];
    // (and the bushing its screw runs in, a copper ring in the plate behind it)
    if (inPlate) { const q = 0.432 * L; out.push(mesh(new T.LatheGeometry([[0.43 * r, -q + 0.25], [0.56 * r, -q + 0.25], [0.6 * r, -q + 0.05], [0.6 * r, -0.55 * L]].map(v => new T.Vector2(...v)), 48), new T.MeshStandardMaterial({ color: 0xa06a48, metalness: 0.85, roughness: 0.42, side: T.DoubleSide, envMapIntensity: 0.9 }))); }
    if (adjuster) out.push(mesh(new T.CylinderGeometry(0.09 * r, 0.09 * r, 0.04, 24).translate(0.7 * r, L + 0.01, 0), mat.matte(0xe8e8e6)));
    return out;
  }
  /* a stock holder's knob from its triangles (core/holders.js: a ridged drum, and on an adjuster the screw it turns, on one
     axis): the screw as it is, in steel; the drum made as knobMeshes has it, in its place, turned as far as it is */
  const KNOB_PIECES = new Set(['knobs', 'knob2', 'screw']), KNOB_COLOURS = new Set(['#2b3338', '#b9c0c6']);   // (black; steel, as they were kept before)
  function knobbed(P, n, inPlate) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 9 * n; i++) { const a = i % 3; lo[a] = Math.min(lo[a], P[i]); hi[a] = Math.max(hi[a], P[i]); }
    // its axis k: across it, it is as wide one way (u) as the other (v)
    const d = hi.map((q, a) => q - lo[a]), [u, v, k] = [[1, 2, 0], [2, 0, 1], [0, 1, 2]].sort((p, q) => Math.abs(d[p[0]] - d[p[1]]) - Math.abs(d[q[0]] - d[q[1]]))[0];
    const cu = (lo[u] + hi[u]) / 2, cv = (lo[v] + hi[v]) / 2, wide = d[u] / 2, screw = [];
    let a0 = Infinity, a1 = -Infinity, th = null, mid = 0;
    for (let i = 0; i < 9 * n; i += 9) {
      const far = [0, 3, 6].map(j => Math.hypot(P[i + j + u] - cu, P[i + j + v] - cv));
      if (Math.max(...far) <= 0.55 * wide) { for (let j = 0; j < 9; j++) screw.push(P[i + j]); continue; }
      for (const j of [0, 3, 6]) { a0 = Math.min(a0, P[i + j + k]); a1 = Math.max(a1, P[i + j + k]); if (th === null && far[j / 3] > 0.9 * wide) th = Math.atan2(P[i + j + v] - cv, P[i + j + u] - cu); }
    }
    // (the drum's own socket is as near the axis as the screw: knobMeshes makes that)
    for (let i = screw.length - 9; i >= 0; i -= 9) if ([0, 3, 6].every(j => screw[i + j + k] > a0 - 1e-3 && screw[i + j + k] < a1 + 1e-3)) screw.splice(i, 9);
    for (let i = k; i < screw.length; i += 3) mid += 3 * screw[i] / screw.length;
    const down = screw.length > 0 && mid < (a0 + a1) / 2 ? 1 : screw.length ? -1 : 1, e = i => new T.Vector3().setComponent(i, 1);   // (its outer end is away from its screw)
    const Y = e(k).multiplyScalar(down), X = e(u).multiplyScalar(Math.cos(th)).addScaledVector(e(v), Math.sin(th)), M = new T.Matrix4().makeBasis(X, Y, new T.Vector3().crossVectors(X, Y));
    M.setPosition(new T.Vector3().setComponent(u, cu).setComponent(v, cv).setComponent(k, down > 0 ? a0 : a1));
    const out = knobMeshes(wide / 1.04, a1 - a0, screw.length > 0, inPlate); out.forEach(m => m.applyMatrix4(M));
    if (screw.length) { const Q = Float32Array.from(screw), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(Q, 3)); g.setAttribute('normal', new T.BufferAttribute(creasedNormals(Q), 3)); out.push(finished(g, Q, Q.length / 9, '#b9c0c6', k)); }
    return out;
  }
  /* a rotation mount's body or dial (core/holders.js): its marks, the last quarter millimetre in front, apart from the rest.
     The body's one line is white paint; the dial's scale is drawn afresh on its face as it is engraved on the real one: a
     line each 2 degrees, a longer one each 10, its angle each 20 */
  let dialTex = null;
  function dialPicture() {
    if (dialTex) return dialTex;
    const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), R = N / 2;
    x.translate(R, R); x.fillStyle = x.strokeStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 ' + Math.round(0.094 * R) + 'px Arial, Helvetica, sans-serif';
    for (let i = 0; i < 180; i++) { x.save(); x.rotate(i * Math.PI / 90); x.lineWidth = 0.008 * R; x.beginPath(); x.moveTo(0, -0.985 * R); x.lineTo(0, -(i % 5 ? 0.925 : 0.895) * R); x.stroke(); if (i % 10 === 0) x.fillText(String(2 * i), 0, -0.815 * R); x.restore(); }
    dialTex = new T.CanvasTexture(c); dialTex.colorSpace = T.SRGBColorSpace; dialTex.anisotropy = 8; dialTex.userData = { kept: true };
    return dialTex;
  }
  function dialled(P, n, ring) {
    let hi = -Infinity; for (let i = 0; i < 9 * n; i += 3) hi = Math.max(hi, P[i]);
    const face = hi - 0.25, body = [], marks = [], out = [];
    for (let i = 0; i < 9 * n; i += 9) { const far = Math.max(P[i], P[i + 3], P[i + 6]), to = far > face + 0.05 ? marks : body; for (let j = 0; j < 9; j++) to.push(P[i + j]); }
    const geoOf = L => { const Q = Float32Array.from(L), q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(Q, 3)); q.setAttribute('normal', new T.BufferAttribute(creasedNormals(Q, true), 3)); return q; };
    out.push(mesh(geoOf(body), mat.anodised()));
    if (!ring) { if (marks.length) out.push(mesh(geoOf(marks), mat.matte(0xf2f2ee))); return out; }
    let R = 0; for (let i = 0; i < body.length; i += 3) R = Math.max(R, Math.hypot(body[i + 1], body[i + 2]));
    const d = new T.RingGeometry(0.72 * R, 0.985 * R, 96, 1); d.applyMatrix4(new T.Matrix4().set(0, 0, 1, face + 0.03, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1));   // (its x across the bench, its y up, as read from in front)
    const m = mesh(d, new T.MeshStandardMaterial({ map: dialPicture(), transparent: true, roughness: 0.8, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); m.castShadow = false;
    out.push(m); return out;
  }
  /* an opaque body's triangles (P: their corners, n of them, as geo has them) in the finish its colour is (core/looks.js
     bodyFinish): anodised in its colour, or steel ground along its axis k (-1: its longest side) */
  function finished(geo, P, n, colour, k) {
    const finish = bodyFinish(colour);
    if (finish !== 'steel') return mesh(geo, mat.anodised(finish === 'black' ? null : colour));
    // each triangle's u runs across the grinding and v along it (the highlight is drawn out by their directions, wherever the part's axis is)
    if (k < 0) { geo.computeBoundingBox(); const d = geo.boundingBox.getSize(new T.Vector3()).toArray(); k = d.indexOf(Math.max(...d)); }
    const uv = new Float32Array(6 * n), ax = new T.Vector3().setComponent(k, 1), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), N = new T.Vector3(), t = new T.Vector3();
    for (let i = 0; i < n; i++) {
      a.fromArray(P, 9 * i); b.fromArray(P, 9 * i + 3); c.fromArray(P, 9 * i + 6);
      N.subVectors(b, a).cross(t.subVectors(c, a)); t.crossVectors(ax, N);
      if (t.lengthSq() < 1e-6 * N.lengthSq() || !t.lengthSq()) t.set(0, 0, 0).setComponent((k + 1) % 3, 1);   // (an end face)
      t.normalize();
      const v = N.cross(t).normalize();
      [a, b, c].forEach((q, j) => { uv[6 * i + 2 * j] = q.dot(t) * 0.01; uv[6 * i + 2 * j + 1] = q.dot(v) * 0.01; });
    }
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    return mesh(geo, mat.steel(k));
  }
  const mesh = (g, m) => { const o = new T.Mesh(g, m); o.castShadow = !m.transparent; o.receiveShadow = true; return o; };
  // a solid of revolution about the part's axis (local x): points [x, r]
  const lathe = pts => { const g = new T.LatheGeometry(pts.map(([x, r]) => new T.Vector2(Math.max(0, r), x)), 64); g.rotateZ(-Math.PI / 2); return g; };
  // a disc of thickness t and radius r across the axis, centred at x
  const disc = (t, r, x = 0) => { const g = new T.CylinderGeometry(r, r, t, 64); g.rotateZ(-Math.PI / 2); g.translate(x, 0, 0); return g; };
  const brightMetal = () => new T.MeshStandardMaterial({ color: 0xd8dcdf, metalness: 0.9, roughness: 0.22, side: T.DoubleSide });
  // a BNC jack, its foot at (x, y, z) and pointing up, or out of the back: its hex nut, threaded body, bayonet sleeve
  // with its two studs, and down inside the sleeve its PTFE insulator and gold centre pin
  // triangles as they are, and a turned piece ([x, r] along its outline, back to front), its edges kept as edges
  const solidOf = (P, m) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(creasedNormals(P, true), 3)); return m === 'steel' ? finished(g, P, P.length / 9, '#b9c0c6', 0) : mesh(g, m); };
  const turned = (pts, m) => { const g = lathe(pts).toNonIndexed(), P = g.getAttribute('position').array; g.dispose(); return solidOf(P, m); };
  // a socket cap screw's head on a face looking along +x at (x, y, z), rs across
  const capAt = (x, y, z, rs) => { const G = new T.Group(); G.add(turned([[0, rs], [0.35 * rs, rs], [0.5 * rs, 0.85 * rs], [0.5 * rs, 0]], mat.metal(0xc4c8cc, 0.35)), mesh(new T.CylinderGeometry(0.45 * rs, 0.45 * rs, 0.04, 6).rotateZ(Math.PI / 2).translate(0.5 * rs + 0.02, 0, 0), mat.matte(0x111111))); G.position.set(x, y, z); return G; };
  // an SMA socket out of a side looking along +y, its flange on it at y
  const smaAt = (x, y, z) => { const G = new T.Group(), gold = mat.metal(0xd2ab4b, 0.3), out = o => { o.rotateZ(Math.PI / 2); return o; };
    G.add(out(mesh(boxG(0, 1.4, -4.2, 4.2, -4.2, 4.2), gold)), out(turned([[1.4, 3.1], [2.4, 3.1], ...Array.from({ length: 6 }, (_, i) => [[2.6 + i * 0.8, 2.85], [3 + i * 0.8, 3.15]]).flat(), [7.6, 2.9], [7.6, 2.2], [2, 2.2]], gold)), out(mesh(disc(5.4, 2.1, 4.4), mat.matte(0xeeeae0))), out(mesh(disc(0.4, 0.45, 7.2), gold)));
    G.position.set(x, y, z); return G; };
  // a picture round a tube of radius r between x0 and x1, its middle `at` round from the top towards the front (-y): paint(g, w, h) about its middle, in pixels
  function wrapped(r, x0, x1, at, wide, paint) {
    const len = x1 - x0, k = Math.min(24, 1024 / Math.max(len, wide)), cv = document.createElement('canvas'); cv.width = Math.max(8, Math.round(len * k)); cv.height = Math.max(8, Math.round(wide * k));
    const g = cv.getContext('2d'); g.translate(cv.width / 2, cv.height / 2); paint(g, cv.width, cv.height);
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const geo = new T.PlaneGeometry(len, wide, 1, 16), p = geo.attributes.position, R1 = r + 0.04;
    for (let i = 0; i < p.count; i++) { const q = p.getY(i) / r - at; p.setY(i, R1 * Math.sin(q)); p.setZ(i, R1 * Math.cos(q)); }
    geo.translate((x0 + x1) / 2, 0, 0); geo.computeVertexNormals();
    const o = new T.Mesh(geo, decal(new T.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.75, metalness: 0 }))); o.receiveShadow = true; o.userData.texs = [tex]; return o;
  }
  /* an iris: its black body, thirteen steel leaves closed to radius a, each lying over the next, and the lever that turns
     them, round as far as they are open */
  function irisMeshes(b, a) {
    const n = 13, rb = b - 1.6, P = [], swirl = 1.15, rf = 10, hub = 2 * Math.PI / n, at = (k, u, v) => { const rr = a + (rb - a) * v, th = hub * (k + u) + swirl * Math.pow(v, 0.8); return [0.22 * (0.75 - u), rr * Math.cos(th), rr * Math.sin(th)]; };
    for (let k = 0; k < n; k++) for (let i = 0; i < 3; i++) for (let j = 0; j < rf; j++) { const p = at(k, i / 2, j / rf), q = at(k, (i + 1) / 2, j / rf), r = at(k, (i + 1) / 2, (j + 1) / rf), s = at(k, i / 2, (j + 1) / rf); P.push(...p, ...q, ...r, ...p, ...r, ...s); }
    // (the edge of each leaf over the next one, on either side of them)
    const E = []; for (let k = 0; k < n; k++) for (const [u, x] of [[0, 0.02], [1.5, -0.02]]) for (let j = 0; j < rf; j++) { const p = at(k, u, j / rf), q = at(k, u, (j + 1) / rf), c = (v, d) => { const m = Math.hypot(v[1], v[2]), g = d / m; return [v[0] + x, v[1] - g * v[2], v[2] + g * v[1]]; }, o = Math.min(0.16, 0.05 * b); E.push(...c(p, -o), ...c(p, 0), ...c(q, 0), ...c(p, -o), ...c(q, 0), ...c(q, -o)); }
    const w = Math.min(2.6, 0.25 * b), leaf = new T.MeshStandardMaterial({ color: 0x3a3b3d, metalness: 0.6, roughness: 0.42, side: T.DoubleSide, envMapIntensity: 0.8 });
    const body = [[0.4, rb - 0.1], [0.4, rb - 0.7], [0.9, rb - 0.7], [w - 0.4, rb + 0.2], [w, rb + 0.6], [w, b - 0.4], [w - 0.4, b]], back = body.map(([x, r]) => [-x, r]).reverse();
    const th = (150 - 120 * Math.min(1, a / rb)) * Math.PI / 180, lever = new T.Group();
    lever.add(turned([[b - 0.5, 0.7], [b + 3.5, 0.7], [b + 3.5, 1.35], [b + 3.8, 1.6], [b + 8.2, 1.6], [b + 8.5, 1.3], [b + 8.5, 0]], 'steel')); lever.applyMatrix4(new T.Matrix4().makeBasis(new T.Vector3(0, Math.cos(th), Math.sin(th)), new T.Vector3(0, -Math.sin(th), Math.cos(th)), new T.Vector3(1, 0, 0)));
    return [solidOf(Float32Array.from(P), leaf), solidOf(Float32Array.from(E), mat.matte(0x0e0e0f)), turned(back.concat(body), mat.anodised()), lever];
  }
  function bncJackAt(x, y, z, back) {
    const nickel = mat.metal(0xcfd3d7, 0.3), ptfe = mat.matte(0xe9e6dc), gold = mat.metal(0xd4af37, 0.25), bright = brightMetal();
    const J = new T.Group(), up = (r, a, b, n, open) => { const c = new T.CylinderGeometry(r, r, b - a, n || 32, 1, !!open); c.rotateX(Math.PI / 2); c.translate(0, 0, (a + b) / 2); return c; };
    J.add(mesh(up(7.2, 0, 2.2, 6), nickel), mesh(up(5.9, 2.2, 3.4, 40), nickel), mesh(up(4.8, 3.4, 12.6, 40, true), bright),
      mesh(new T.RingGeometry(4.05, 4.8, 40).translate(0, 0, 12.6), bright), mesh(up(4.05, 3.4, 12.6, 40, true), mat.metal(0x8d9399, 0.35)),
      mesh(up(3.2, 3.4, 10.4, 32), ptfe), mesh(up(0.55, 10.4, 11.6, 12), gold));
    for (const s of [-1, 1]) J.add(mesh(new T.CylinderGeometry(0.75, 0.75, 1.6, 12).rotateZ(Math.PI / 2).translate(s * 5.5, 0, 10.2), bright));
    J.position.set(x, y, z); if (back) J.rotation.y = -Math.PI / 2;
    return J;
  }
  /* a picture on a laser housing's top, x its middle along it, len by wid mm: flat on a box, round the curve of a HeNe's
     tube; paint(g, w, h) draws it about the middle, in pixels */
  function laserLabel(el, x, len, wid, paint) {
    const hene = el.body === 'hene', k = Math.min(16, 2048 / len), cv = document.createElement('canvas'); cv.width = Math.max(8, Math.round(len * k)); cv.height = Math.max(8, Math.round(wid * k));
    const g = cv.getContext('2d'); g.translate(cv.width / 2, cv.height / 2); paint(g, cv.width, cv.height, k);
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const geo = new T.PlaneGeometry(len, wid, 1, hene ? 24 : 1), p = geo.attributes.position, r = 0.47 * el.bodyW + 0.05;
    if (hene) for (let i = 0; i < p.count; i++) { const q = p.getY(i) / r; p.setY(i, r * Math.sin(q)); p.setZ(i, r * Math.cos(q)); }
    geo.translate(x, 0, hene ? 0 : laserTop(el) + 0.05); geo.computeVertexNormals();
    const o = new T.Mesh(geo, decal(new T.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.7, metalness: 0 })));
    o.receiveShadow = true; o.userData.texs = [tex]; return o;
  }
  function laserLabelMeshes(el) {
    const { warn, text } = laserLabels(el), out = [];
    if (warn) out.push(laserLabel(el, warn.x, warn.len, warn.wid, paintLaserWarning));
    if (text) out.push(laserLabel(el, text.x, text.len, 0.8 * el.bodyW, (g, w, h, k) => {
      g.font = '600 ' + (text.size * k).toFixed(1) + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = letteringInk(el.bodyColour); g.fillText(el.bodyText, 0, 0, w * 0.98);
    }));
    return out;
  }
  /* a PDVA-Si photodetector, from its CAD (ui/pdva-model.js) and its photodiode's datasheet, in the housing's own frame and
     stood as it is mounted (core/pd-model.js pdvaPlace) */
  const pdvaKept = {};
  const pdvaTris = k => {
    if (pdvaKept[k]) return pdvaKept[k];
    const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer, M = PDVA_MESH[k], p = new Int16Array(bytes(M.p)), i = new Uint16Array(bytes(M.i)), T3 = new Float32Array(3 * i.length);
    for (let q = 0; q < i.length; q++) for (let c = 0; c < 3; c++) T3[3 * q + c] = p[3 * i[q] + c] / 500;
    return pdvaKept[k] = { T: T3, N: creasedNormals(T3) };
  };
  function pdvaModel(el) {
    const G = new T.Group(), put = (g, m, z = 0) => { g.translate(9.7, 0, z); const o = mesh(g, m); G.add(o); return o; };
    const paint = (c, m = 0, r = 0.6) => new T.MeshStandardMaterial({ color: col(c), metalness: m, roughness: r, side: T.DoubleSide });
    for (const [k, m] of [['body', mat.printed()], ['lid', mat.printed()], ['knob', paint(0xf5a030, 0, 0.72)], ['sma', mat.metal(0xd4af37, 0.3)]]) {
      const { T: P, N } = pdvaTris(k), g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(P.slice(), 3)); g.setAttribute('normal', new T.BufferAttribute(N.slice(), 3)); G.add(mesh(g, m));
    }
    // the four socket screws in its lid, and its SMA's thread, insulator and centre contact
    for (const [x, y] of [[15, 15], [15, -15], [-22.23, 15], [-22.23, -15]]) {
      const q = new T.Group(); q.add(mesh(new T.CylinderGeometry(1.18, 1.18, 0.9, 24).rotateX(Math.PI / 2), mat.steel()), mesh(new T.CylinderGeometry(0.6, 0.6, 0.04, 6).rotateX(Math.PI / 2).translate(0, 0, -0.46), mat.matte(0x111214)));
      q.position.set(x, y, -15.75); G.add(q);
    }
    {
      const q = new T.Group(), gold = mat.metal(0xd4af37, 0.3), end = -36.29;
      for (let k = 0; k < 8; k++) q.add(turned([[end + 0.7 + k * 0.7, 3.17], [end + 1.05 + k * 0.7, 3.34], [end + 1.4 + k * 0.7, 3.17]], gold));
      q.add(mesh(disc(0.04, 2.55, end - 0.02), mat.matte(0x3a2f14)), mesh(disc(0.05, 2.05, end - 0.04), mat.matte(0xe9e6dc)), mesh(disc(0.06, 0.62, end - 0.06), gold));
      q.position.set(0, -6, -8.5); G.add(q);
    }
    // its label, its picture drawn in once the browser has read it
    const cv = document.createElement('canvas'); cv.width = 778; cv.height = 706;
    const c = cv.getContext('2d'), tex = new T.CanvasTexture(cv), pic = new Image(); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    c.fillStyle = '#fbf9f6'; c.fillRect(0, 0, cv.width, cv.height);
    pic.onload = () => { c.drawImage(pic, 0, 0); tex.needsUpdate = true; need(); }; pic.src = PDVA_LABEL;
    const lab = mesh(new T.PlaneGeometry(21.6, 19.6).translate(-15.5, 0, 1.83), new T.MeshStandardMaterial({ map: tex, roughness: 0.75 })); lab.castShadow = false; lab.userData.texs = [tex]; G.add(lab);
    // its photodiode, an S1223: the TO-5 can (8.1 across), its top level with the front rim, the window (5.9), and the chip
    // 1.3 behind it on its header; the bore closed behind it
    const gold = mat.metal(0xd9b45a, 0.35), can = [[2.95, 4.05], [2.95, 4.3], [3.7, 4.3], [3.88, 4.25], [4, 4.13], [4.05, 3.95], [4.05, 0.4]];
    put(new T.LatheGeometry(can.map(q => new T.Vector2(...q)), 64).rotateX(Math.PI / 2), mat.metal(0xc9ccd0, 0.28));
    put(new T.CircleGeometry(6.6, 48), mat.matte(0x16181a), 0.3);
    put(new T.CircleGeometry(3.9, 48), gold, 2.6);
    put(new T.BoxGeometry(3.2, 2.8, 0.38), paint(0x8f959c, 0.6, 0.4), 2.79);
    put(new T.BoxGeometry(2.8, 2.4, 0.02), new T.MeshStandardMaterial({ color: col(DIODE_FACE.si).lerp(col(0x1c2030), 0.6), metalness: 0.55, roughness: 0.16 }), 2.99);
    put(new T.CircleGeometry(2.95, 48), mat.glass(0xffffff, 0.1), 4.2);
    const o = pdvaPlace(el, 0, 0, 0), ax = (...p) => { const q = pdvaPlace(el, ...p); return new T.Vector3(q[0] - o[0], q[1] - o[1], q[2] - o[2]); };
    G.matrixAutoUpdate = false; G.matrix.makeBasis(ax(1, 0, 0), ax(0, 1, 0), ax(0, 0, 1)).setPosition(o[0], o[1], o[2]);
    return G;
  }
  // a picture laid on a face (a part's top plate, an instrument's front): drawn over that face at any distance, where a
  // small gap alone runs out of depth precision far off and the two fight
  const decal = m => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const boxG = (x0, x1, y0, y1, z0, z1) => { const g = new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g; };
  // the cap screw that holds a post holder's base down through its slot (a 1/4-20 or M6 socket head, stainless steel, on its
  // washer), standing on the base's top at (x, y, z)
  const baseScrew = (x, y, z) => {
    const G = new T.Group(), steel = rough => inRoom(new T.MeshStandardMaterial({ color: col(0xd6d6d3), metalness: 0.9, roughness: rough, side: T.DoubleSide, envMapIntensity: 1.1 }));
    const turned = q => { const g = new T.LatheGeometry(q.map(v => new T.Vector2(...v)), 48).toNonIndexed(), P = g.getAttribute('position').array; g.setAttribute('normal', new T.BufferAttribute(creasedNormals(P), 3)); return g.rotateX(Math.PI / 2).translate(x, y, z); };
    G.add(mesh(turned([[3.3, 1.2], [6.1, 1.2], [6.4, 0.9], [6.4, 0]]), steel(0.42)), mesh(turned([[4.75, 1.2], [4.75, 6.7], [4.3, 7.2], [2.95, 7.2], [2.6, 6.9]]), steel(0.3)),
      mesh(new T.CylinderGeometry(2.75, 2.75, 0.1, 6).rotateX(Math.PI / 2).translate(x, y, z + 6.95), mat.matte(0x15161a)));
    return G;
  };
  // a 2D outline in the bench plane (local x, y), stood up to a height hz about the beam
  const upright = (verts, hz) => { const s = new T.Shape(verts.map(([x, y]) => new T.Vector2(x, y))); const g = new T.ExtrudeGeometry(s, { depth: hz, bevelEnabled: false, curveSegments: 24 }); g.translate(0, 0, -hz / 2); return g; };
  // a shape across the beam (u along local y, v up), as a plate t thick along the axis
  const ACROSS = () => new T.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);
  const plateShape = (shape, t, x = 0) => { const g = new T.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 48 }); g.translate(0, 0, -t / 2); g.applyMatrix4(ACROSS()); g.translate(x, 0, 0); return g; };
  const circle = (r, cy = 0, cz = 0) => { const p = new T.Path(); p.absarc(cy, cz, r, 0, 2 * Math.PI, false); return p; };
  const rectP = (y0, y1, z0, z1) => new T.Path([new T.Vector2(y0, z0), new T.Vector2(y1, z0), new T.Vector2(y1, z1), new T.Vector2(y0, z1)]);
  const shapeOf = path => { const s = new T.Shape(); s.curves = path.curves; s.currentPoint = path.currentPoint; return s; };
  /* a surface of revolution's face, x = sag(y, z) over a disc (or a square) of half-size a, closed
     by a flat back at x = back: three meshes, so the face stays smooth and the rim sharp */
  // (up: an elliptical outline's half-height over its half-width, where it has one)
  function sagSolid(sag, a, back, square, mFace, mRest, up = 1) {
    const nr = 14, nt = 64, at = (r, th) => { let c = Math.cos(th), s = Math.sin(th); if (square) { const m = Math.max(Math.abs(c), Math.abs(s)); c /= m; s /= m; } return [r * a * c, r * a * s * up]; };
    const geo = (pos, idx) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const fp = [sag(0, 0), 0, 0], fi = [], F = (i, j) => i === 0 ? 0 : 1 + (i - 1) * nt + (j % nt);
    for (let i = 1; i <= nr; i++) for (let j = 0; j < nt; j++) { const [y, z] = at(i / nr, 2 * Math.PI * j / nt); fp.push(sag(y, z), y, z); }
    for (let j = 0; j < nt; j++) fi.push(0, F(1, j), F(1, j + 1));
    for (let i = 1; i < nr; i++) for (let j = 0; j < nt; j++) fi.push(F(i, j), F(i + 1, j), F(i + 1, j + 1), F(i, j), F(i + 1, j + 1), F(i, j + 1));
    const bp = [back, 0, 0], bi = [], rp = [], ri = [];
    for (let j = 0; j < nt; j++) { const [y, z] = at(1, 2 * Math.PI * j / nt); bp.push(back, y, z); rp.push(sag(y, z), y, z, back, y, z); }
    for (let j = 0; j < nt; j++) { bi.push(0, 1 + (j + 1) % nt, 1 + j); const a1 = 2 * j, a2 = 2 * ((j + 1) % nt); ri.push(a1, a1 + 1, a2 + 1, a1, a2 + 1, a2); }
    return [mesh(geo(fp, fi), mFace), mesh(geo(bp, bi), mRest), mesh(geo(rp, ri), mRest)];
  }
  // (a freeform mirror's terms too, z up and y across; a freeform lens is drawn round, as its profile in the plane)
  const sag3 = s => (y, z) => (s.z || 0) + rawSag(s, Math.hypot(y + (s.y0 || 0), z)) - (s.y0 ? s.sag0 : 0) + (s.FL ? ffSag(s.FL, z, y + (s.y0 || 0)) - (s.y0 ? ffSag(s.FL, 0, s.y0) : 0) : 0);
  /* A fibre component, a circuit part or a chip, on the table: a box as big as its symbol on the bench (out to its
     ports), its symbol on its top; a ferrule out of each fibre port, a pin out of each electrical one. A node of a
     circuit is a post; a chip is thin, on a carrier */
  const NET_H = { fcomp: 10, elec: 14, pic: 3 }, NET_FERRULE = 4, NET_PIN = 3;
  function netBox(el) {
    const P = portsOf(el), hs = halfSize(el);
    // (a part at its real size its body's own length, wherever its ports are: on its front, a laser's)
    const Tz = netSize(el), hx = Math.max(3, ...P.map(q => Math.abs(q.x)), el.type === 'elec' ? hs - 1 : 0, Tz && Tz.style !== 'tube' ? Tz.L / 2 : 0), hy = Math.max(2.5, hs - 1, ...P.map(q => Math.abs(q.y)));
    // (its real height, core/net-size.js; a kind without one its symbol's box's)
    const T = netSize(el);
    return { P, hx, hy, h: T ? T.H : NET_H[el.type] || 10 };
  }
  function netPart(el, g) {
    const add = (...o) => { for (const x of o) g.add(x); };
    // a circuit's node: a BNC tee lying on the table, its body along it and its third arm out to one side, that of the
    // cable on it (teeOf), nickel-plated (its wires meet at its middle)
    if (el.type === 'elec' && el.kind === 'node') {
      const nk = mat.metal(0xc8ced2, 0.28), zc = TEE_Z, side = teeOf(el, wiresShown()).side;
      add(mesh(new T.CylinderGeometry(4.2, 4.2, 22, 24).rotateZ(Math.PI / 2).translate(0, 0, zc), nk));
      add(mesh(new T.CylinderGeometry(4.2, 4.2, 11, 24).translate(0, side * 5.5, zc), nk));
      for (const sx of [-1, 1]) add(mesh(new T.CylinderGeometry(4.8, 4.8, 3, 24).rotateZ(Math.PI / 2).translate(sx * 9.5, 0, zc), nk));   // its bayonet collars
      add(mesh(new T.CylinderGeometry(4.8, 4.8, 3, 24).translate(0, side * 9.5, zc), nk));
      return g;
    }
    const { P, hx, hy, h } = netBox(el), nOpt = el.type === 'elec' ? 0 : portsOfOptic(el).length;
    const side = el.type === 'pic' ? 0x2f3d33 : el.type === 'elec' ? 0x3a3a32 : 0x3a2f36, z0 = el.type === 'pic' ? 1.5 : 0;
    if (el.type === 'pic') add(mesh(boxG(-hx - 1, hx + 1, -hy - 1, hy + 1, 0, z0), mat.body(0x8a7a5a)));
    // some parts as what they are (netShape): a paddle polarisation controller, a fused coupler's tube, a benchtop instrument
    const shaped = netShape(el, add, P, hx, hy, h, nOpt);
    if (shaped === 'done') return g;
    if (shaped === 'case' || shaped === 'box') { netHousing(el, add, P, hx, hy, h, nOpt, shaped === 'case'); return g; }
    const body = mesh(boxG(-hx, hx, -hy, hy, z0, h), mat.body(side)); body.receiveShadow = false; add(body);     // (its own sides unshaded by it: no stripes)
    const tex = new T.CanvasTexture(symbolCanvas(el, hx, hy, 14)); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    const top = new T.Mesh(new T.PlaneGeometry(2 * hx, 2 * hy).translate(0, 0, h + 0.02), decal(new T.MeshStandardMaterial({ map: tex, color: 0xc8c8c8, roughness: 0.85, metalness: 0 })));
    top.receiveShadow = true; top.userData.texs = [tex]; add(top);
    P.forEach((q, i) => {
      const len = i < nOpt ? NET_FERRULE : NET_PIN, r = i < nOpt ? 1.25 : 0.45, a = Math.atan2(q.dy || 0, q.dx || 0);
      const c = new T.CylinderGeometry(r, r, len, 14); c.rotateZ(-Math.PI / 2); c.translate(len / 2, 0, 0); c.rotateZ(a); c.translate(q.x, q.y, (z0 + h) / 2);
      add(mesh(c, i < nOpt ? mat.metal(0xcfd8dc, 0.3) : mat.metal(0xd8a650, 0.3)));
    });
    return g;
  }
  /* A spool of fibre at its real size: two flanges and the fibre wound between them in its jacket's colour, lying flat on
     the table where its run has room for it (reelSpot) (10 m barely covers its barrel, 25 km makes it 24 cm across). */
  const spoolSize = F => {
    // its real size: bare fibre (250 um) wound side by side on a 75 mm barrel 40 mm wide, as long lengths are spooled, the
    // winding's volume the length times the fibre's square; flanges 6 mm past the winding (typical figures: the docs say so)
    const Rb = 37.5, Wd = 40, V = F.len * 1000 * 0.25 * 0.25, Rw = Math.sqrt(V / (Math.PI * Wd) + Rb * Rb), Rf = Rw + 6;
    return { Rb, Rw, Rf, Hw: Wd };
  };
  function fibreSpool(F, at, colour) {
    const { Rb, Rw, Rf, Hw } = spoolSize(F), Rh = Rb * 0.55, grp = new T.Group();
    const cyl = (r0, r1, z0, z1, m) => { const c = new T.CylinderGeometry(r1, r0, z1 - z0, 48); c.rotateX(Math.PI / 2); c.translate(0, 0, (z0 + z1) / 2); grp.add(mesh(c, m)); };
    const flange = mat.matte(0xd9dde0);
    cyl(Rf, Rf, 0, 0.8, flange); cyl(Rf, Rf, 0.8 + Hw, 1.6 + Hw, flange);
    cyl(Rw, Rw, 0.8, 0.8 + Hw, new T.MeshStandardMaterial({ color: colour, roughness: 0.55, metalness: 0 }));
    cyl(Rh, Rh, 1.6 + Hw, 1.7 + Hw, mat.matte(0x23262a));                    // the hub's dark centre, seen through the top flange
    grp.position.set(at.x, at.y, 0); grp.userData.spool = { x: at.x, y: at.y, r: Rf };
    return grp;
  }
  /* Fibre and circuit parts drawn as the things they are, at their real size (core/net-size.js), by their style:
     - 'paddles': a paddle polarisation controller: a base, a clamp at each end, the fibre along its axis through a bearing
       under each of three paddles, each a disc 56 mm across on a neck tipped about the fibre to its own setting (a1, a2,
       a3, as the trace turns its waveplates), the fibre wound round its rim;
     - 'tube': a fused coupler, an inline isolator...: a steel tube D across on the table, black at its ends, its pigtails
       out to the ports (a port with nothing joined to it capped);
     - 'case': a benchtop instrument: a grey case on feet, a dark front panel on its -y face, a screen where it has one,
       and knobs;
     - 'box': a module, the box with its symbol on top.
     Returns 'done' when the part is wholly drawn, 'case' when the box is drawn as an instrument's case, else nothing. */
  const NET_SCREEN = new Set(['scope', 'spec', 'lockin', 'osa', 'daq']);
  const netStyle = el => { const T = netSize(el); return T ? T.style : null; };
  function netShape(el, add, P, hx, hy, h, nOpt) {
    const Z = netSize(el), style = Z && Z.style, zc = h / 2, piece = (geo, m) => { const o = mesh(geo, m); add(o); return o; };
    const fibreM = () => new T.MeshStandardMaterial({ color: col(JACKETS.smf), roughness: 0.6, metalness: 0 });
    if (style === 'paddles') {
      // as a manual paddle controller is made: the fibre runs straight along an axis Z.axisZ up, through a bearing block
      // under each paddle; each paddle is a flat disc on a short neck rising from its bearing, the fibre wound round the
      // groove in its rim, and turning it tips the disc about the fibre (rotation.x, as the trace turns its waveplate)
      const R = 28, base = 4, za = Z.axisZ || zc, neck = 8, thick = 5;
      piece(boxG(-hx, hx, -hy, hy, 0, base), mat.anodised());
      // the fibre's clamps at each end, just over the fibre
      for (const sx of [-1, 1]) piece(boxG(sx > 0 ? hx - 10 : -hx, sx > 0 ? hx : -hx + 10, -6, 6, base, za + 4), mat.anodised());
      const run = new T.CylinderGeometry(0.45, 0.45, 2 * hx - 20, 10); run.rotateZ(Math.PI / 2); run.translate(0, 0, za); piece(run, fibreM());
      [el.a1, el.a2, el.a3].forEach((a, k) => {
        const x0 = (k - 1) * 60;
        piece(boxG(x0 - 7, x0 + 7, -8, 8, base, za - 3), mat.anodised());                                     // the bearing's block
        const brg = new T.CylinderGeometry(6, 6, 12, 28); brg.rotateZ(Math.PI / 2); brg.translate(x0, 0, za); piece(brg, mat.metal(0xb4bbc0, 0.35));
        const pad = new T.Group(); pad.position.set(x0, 0, za); pad.rotation.x = (a || 0) * deg;
        const blue = mat.matte(0x141619);
        pad.add(mesh(boxG(-6, 6, -thick / 2, thick / 2, 5, neck + 2), blue));                                   // its neck, out of the bearing
        const disc = new T.CylinderGeometry(R, R, thick, 56); disc.translate(0, 0, neck + R); pad.add(mesh(disc, blue));
        const hub = new T.CylinderGeometry(4, 4, thick + 1, 20); hub.translate(0, 0, neck + R); pad.add(mesh(hub, mat.metal(0xc2c8cc, 0.3)));   // its pivot screw
        // the fibre: up the neck from the axis, round the groove in the rim (two turns, side by side), and down again
        for (const sy of [-0.6, 0.6]) { const loop = new T.TorusGeometry(R - 0.2, 0.45, 8, 64); loop.rotateX(Math.PI / 2); loop.translate(0, sy, neck + R); pad.add(mesh(loop, fibreM())); }
        for (const sx of [-1, 1]) { const up = new T.CylinderGeometry(0.45, 0.45, neck + 1, 8); up.rotateX(Math.PI / 2); up.translate(sx * 3, 0, (neck + 1) / 2); pad.add(mesh(up, fibreM())); }
        add(pad);
      });
      return 'done';
    }
    if (style === 'inline') {
      // a coaxial part as the catalogues sell it: a steel barrel with its printed band (its kind, or an attenuator's loss),
      // a gold SMA at each end (its hex nut, then its threaded barrel); a feedthrough a nickel barrel through its bulkhead
      // flange, a hex nut against it
      const L = Z.L, R0 = Z.D / 2, e = Math.min(6, L * 0.24), along = (geo, x) => { geo.rotateZ(Math.PI / 2); geo.translate(x, 0, zc); return geo; };
      const gold = mat.metal(0xd8b25a, 0.28), nickel = mat.metal(0xc8ced2, 0.28);
      if (el.kind === 'thru') {
        piece(along(new T.CylinderGeometry(R0 * 0.42, R0 * 0.42, L, 24), 0), nickel);
        piece(along(new T.CylinderGeometry(R0 * 0.62, R0 * 0.62, L * 0.18, 6), -L * 0.07), nickel);
        piece(boxG(0, 1.6, -R0, R0, zc - R0, zc + R0), mat.anodised());                               // its flange
      } else {
        const t = bandTexture(el), o = piece(along(new T.CylinderGeometry(R0 * 0.86, R0 * 0.86, L - 2 * e, 32), 0), new T.MeshStandardMaterial({ map: t, color: 0xffffff, metalness: 0.55, roughness: 0.32 }));
        o.userData.texs = [t];
        for (const sx of [-1, 1]) {
          piece(along(new T.CylinderGeometry(R0, R0, e * 0.6, 6), sx * (L / 2 - e + e * 0.3)), gold);           // its nut
          piece(along(new T.CylinderGeometry(R0 * 0.62, R0 * 0.62, e * 0.4, 20), sx * (L / 2 - e * 0.2)), gold);  // its thread
        }
      }
      return 'done';
    }
    if (style === 'tube') {
      // as the catalogues' are: a fused coupler a bare steel tube; an isolator, polariser, PBS, Faraday mirror, depolariser or
      // circulator a steel housing with its printed band (an isolator's arrow the way the light may go); a Bragg grating the
      // fibre in a clear recoat sleeve; a terminator a short black cap; a feedthrough a hex mating sleeve
      const L = Z.L, r = Z.D / 2, e = Math.min(4, L * 0.1), body = new T.CylinderGeometry(r, r, L - 2 * e, el.kind === 'thru' ? 6 : 32); body.rotateZ(Math.PI / 2); body.translate(0, 0, zc);
      if (el.kind === 'fbg') {
        piece(body, new T.MeshStandardMaterial({ color: 0xe8f0f2, transparent: true, opacity: 0.35, roughness: 0.15, metalness: 0, depthWrite: false }));
        const core = new T.CylinderGeometry(0.45, 0.45, L, 10); core.rotateZ(Math.PI / 2); core.translate(0, 0, zc); piece(core, fibreM());
        for (let k = -4; k <= 4; k++) { const g2 = new T.CylinderGeometry(0.5, 0.5, 0.25, 10); g2.rotateZ(Math.PI / 2); g2.translate(k * L * 0.05, 0, zc); piece(g2, mat.matte(0xb06a2a)); }   // (the grating's planes, drawn where it is written)
      } else if (el.kind === 'term') piece(body, mat.matte(BOOT_BLACK));
      else if (el.kind === 'thru') { piece(body, mat.metal(0xc2c8cc, 0.3)); for (const sx of [-1, 1]) { const th = new T.CylinderGeometry(r * 0.62, r * 0.62, e * 2, 20); th.rotateZ(Math.PI / 2); th.translate(sx * (L / 2 - e), 0, zc); piece(th, mat.metal(0xb4bbc0, 0.45)); } }
      else if (['iso', 'pol', 'pbs', 'fm', 'depol', 'circ'].includes(el.kind)) { const t = bandTexture(el); const m2 = new T.MeshStandardMaterial({ map: t, color: 0xffffff, metalness: 0.55, roughness: 0.32 }); const o = piece(body, m2); o.userData.texs = [t]; }
      else piece(body, mat.metal(0x9aa2a8, 0.35));
      if (el.kind !== 'thru' && el.kind !== 'term') for (const sx of [-1, 1]) { const cap = new T.CylinderGeometry(Math.max(0.6, r * 0.6), r, e, 24); cap.rotateZ(sx * Math.PI / 2); cap.translate(sx * (L / 2 - e / 2), 0, zc); piece(cap, mat.matte(BOOT_BLACK)); }
      if (el.kind === 'term') { const ring = new T.CylinderGeometry(r * 1.05, r * 1.05, e, 24); ring.rotateZ(Math.PI / 2); ring.translate(-L / 2 + e / 2, 0, zc); piece(ring, mat.metal(0xc2c8cc, 0.3)); }
      P.forEach((q, i) => {
        if (i >= nOpt) return;
        // an S out of the tube's end to where the fibre joined there begins (the port's ferrule's length out), level at both
        // ends and as thick as that fibre, so the pigtail runs on into it; a port with nothing joined to it capped
        const sx = Math.sign(q.x || 1), dl = Math.hypot(q.dx || 0, q.dy || 0) || 1, ux = (q.dx || sx) / dl, uy = (q.dy || 0) / dl;
        const from = new T.Vector3(sx * L / 2, 0, zc), to = new T.Vector3(q.x + ux * NET_FERRULE, q.y + uy * NET_FERRULE, zc), k = Math.max(1, Math.abs(to.x - from.x) * 0.45);
        piece(new T.TubeGeometry(new T.CubicBezierCurve3(from, new T.Vector3(from.x + sx * k, 0, zc), new T.Vector3(to.x - ux * k, to.y - uy * k, zc), to), 20, 0.45, 12, false), fibreM());   // (900 um buffer)
        if (!(project.fibres || []).some(F => (F.a[0] === el.id && F.a[1] === i) || (F.b[0] === el.id && F.b[1] === i))) {
          const cap = new T.CylinderGeometry(1.1, 1.1, 2.5, 14); cap.rotateZ(-Math.PI / 2); cap.translate(1.25, 0, 0); cap.rotateZ(Math.atan2(uy, ux)); cap.translate(to.x, to.y, zc); piece(cap, mat.matte(BOOT_BLACK));
        }
      });
      return 'done';
    }
    return style === 'case' || style === 'box' ? style : null;
  }
  /* A boxed part's housing, in the manner of a classic instrument: a black body with rounded edges, a brushed silver
     plate inset on its top with its name and symbol and a thin red line along its front, and its connectors: a fibre's
     ferrule, a BNC for a detector's output or a laser's inputs, an SMA for a modulator's drive. An instrument (instr) has its
     front too: a black band with its grey-green screen and its legends over a red line, and below it a silver panel with
     rows of keys (a few in yellow, red and orange) and two slide switches. */
  const NET_INK = 0x16181b, SILVER = 0xcdc6b6;
  // a binding post standing out of a front at (x, y0, z): its coloured insulated collar and its nickel stud
  function postAt(piece, x, y0, z, c0) {
    const g1 = new T.CylinderGeometry(5, 5.4, 9, 6); g1.translate(x, y0 - 4.5, z); piece(g1, new T.MeshStandardMaterial({ color: col(c0), roughness: 0.4, metalness: 0.05 }));
    const g2 = new T.CylinderGeometry(3.6, 3.6, 5, 24); g2.translate(x, y0 - 11.5, z); piece(g2, new T.MeshStandardMaterial({ color: col(c0), roughness: 0.4, metalness: 0.05 }));
    const g3 = new T.CylinderGeometry(1.6, 1.6, 3, 16); g3.translate(x, y0 - 15.5, z); piece(g3, mat.metal(0xd0d4d8, 0.28));
  }
  function netHousing(el, add, P, hx, hy, h, nOpt, instr) {
    const piece = (geo, m) => { const o = mesh(geo, m); add(o); return o; }, u = Math.min(hx, hy, h) / 10, r = Math.min(2.5 * u, 6);
    const black = new T.MeshStandardMaterial({ color: col(NET_INK), metalness: 0.25, roughness: 0.5, side: T.DoubleSide });
    // the body, its edges rounded
    const sh = new T.Shape(), w = hx - r, d = hy - r;
    sh.moveTo(-w, -hy); sh.lineTo(w, -hy); sh.absarc(w, -d, r, -Math.PI / 2, 0, false); sh.lineTo(hx, d); sh.absarc(w, d, r, 0, Math.PI / 2, false);
    sh.lineTo(-w, hy); sh.absarc(-w, d, r, Math.PI / 2, Math.PI, false); sh.lineTo(-hx, -d); sh.absarc(-w, -d, r, Math.PI, 1.5 * Math.PI, false);
    // (an instrument's case stands on its feet, so its body starts their height above the table)
    const fh = instr ? Math.min(1.6 * u, 6) : 0;
    const bg = new T.ExtrudeGeometry(sh, { depth: h - fh, bevelEnabled: false, curveSegments: 10 }); bg.translate(0, 0, fh); const body = piece(bg, black); body.receiveShadow = false;
    // the top plate, inset
    const m = Math.max(1.2, 1.2 * u), tex = plateTexture(el, 2 * (hx - m), 2 * (hy - m));
    // (its corners rounded as the body's, a little tighter: the plate's own outline, its picture laid across it 0 to 1)
    const pw = hx - m, pd = hy - m, pr = Math.max(0.4, r - m * 0.6), ps = new T.Shape();
    ps.moveTo(-pw + pr, -pd); ps.lineTo(pw - pr, -pd); ps.absarc(pw - pr, -pd + pr, pr, -Math.PI / 2, 0, false); ps.lineTo(pw, pd - pr); ps.absarc(pw - pr, pd - pr, pr, 0, Math.PI / 2, false);
    ps.lineTo(-pw + pr, pd); ps.absarc(-pw + pr, pd - pr, pr, Math.PI / 2, Math.PI, false); ps.lineTo(-pw, -pd + pr); ps.absarc(-pw + pr, -pd + pr, pr, Math.PI, 1.5 * Math.PI, false);
    const pg = new T.ShapeGeometry(ps, 8), pos = pg.attributes.position, uv = pg.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + pw) / (2 * pw), (pos.getY(i) + pd) / (2 * pd));
    pg.translate(0, 0, h + 0.03);
    const plate = new T.Mesh(pg, decal(new T.MeshStandardMaterial({ map: tex, color: 0xffffff, metalness: 0.45, roughness: 0.42 })));
    plate.receiveShadow = true; plate.userData.texs = [tex]; add(plate);
    if (instr) {
      // its front, on its -y face, laid out as its kind of instrument is (instrPanel): its picture, then what stands out of it
      const Wm = 2 * (hx - m), Hm = h - 2 * m, X = fx => -hx + m + fx * Wm, Z = fy => h - m - fy * Hm, FY = -hy - 0.2;
      const names = el.type === 'elec' ? (ELEC_KINDS[el.kind] ? elecPortNames(ELEC_KINDS[el.kind]) : []) : [];
      const optName = (i, nO) => nO > 1 ? ['input', 'output'][i] || '' : el.kind === 'osa' ? 'input' : 'output';
      const ports = P.map((q, i) => q.dy ? { fx: (q.x + hx - m) / Wm, fy: (h - m - h * NET_FRONT_Z) / Hm, name: el.type === 'elec' ? names[i] : i < nOpt ? optName(i, nOpt) : q.name, x: q.x } : null).filter(Boolean);
      const L = instrPanel(el, ports);
      const ft = frontTexture(el, Wm, Hm, L, ports), front = new T.Mesh(new T.PlaneGeometry(Wm, Hm), decal(new T.MeshStandardMaterial({ map: ft, color: 0xffffff, metalness: 0.35, roughness: 0.45 })));
      front.rotation.x = Math.PI / 2; front.position.set(0, FY, h / 2); front.userData.texs = [ft]; add(front);
      // (nothing built over a connector: a key or knob that would stand on one is left off)
      const clear = (x, z, rx, rz) => !ports.some(p => Math.abs(p.x - x) < rx + 6 && Math.abs(h * NET_FRONT_Z - z) < rz + 6);
      const kd = Math.min(0.3 * u, 2), plastic = c0 => new T.MeshStandardMaterial({ color: col(c0), roughness: 0.55, metalness: 0.05 });
      // a key: its cap a box whose face shows its own part of the front's picture (its colour and its name), its sides its colour
      const capMat = new T.MeshStandardMaterial({ map: ft, color: 0xffffff, roughness: 0.5, metalness: 0.04 });
      // (each control's pieces carry what it does, ctl: the 3D view's pointer presses it, instrAct)
      const ctlOf = (K, kind, i, x) => K.act ? { id: el.id, act: K.act, dir: K.dir, p: K.p, mult: K.mult, wave: K.wave, fine: K.fine, kind, k: kind + i, x, travel: kind === 'key' ? kd * 0.7 : kind === 'knob' ? 0.6 : 0 } : null;
      const tagged = C => (geo, m0) => { const o = piece(geo, m0); if (C) o.userData.ctl = C; return o; };
      L.keys.forEach((K, ki) => {
        const x = X(K.x), z = Z(K.y), w = K.w * Wm, hh = K.h * Hm;
        if (!K.port && !clear(x, z, w / 2, hh / 2)) return;
        const geo = boxG(x - w / 2, x + w / 2, FY - kd, FY, z - hh / 2, z + hh / 2), pos = geo.attributes.position, uv = geo.attributes.uv;
        for (let i = 12; i < 16; i++) uv.setXY(i, (pos.getX(i) + hx - m) / Wm, (pos.getZ(i) - m) / Hm);   // (its -y face: a box's fourth)
        const side = plastic(K.color);
        tagged(ctlOf(K, 'key', ki, x))(geo, [side, side, side, capMat, side, side]);
      });
      L.knobs.forEach((K, ki) => {
        const x = X(K.x), z = Z(K.y), r = K.r * Hm, at = (geo, y0, len) => { geo.translate(x, FY - y0 - len / 2, z); return geo; };
        if (!clear(x, z, r, r)) return;
        const piece = tagged(ctlOf(K, 'knob', ki, x)), ang = K.ang || 0;
        if (K.keyswitch) {
          piece(at(new T.CylinderGeometry(r, r, 2, 24), 0, 2), mat.metal(0xc9ced2, 0.3));
          piece(at(new T.CylinderGeometry(r * 0.7, r * 0.7, 1.5, 24), 2, 1.5), mat.metal(0xd8b25a, 0.3));
          piece(boxG(-r * 0.08, r * 0.08, FY - 3.7, FY - 3.4, -r * 0.45, r * 0.45).rotateY(ang).translate(x, 0, z), mat.matte(0x111214));
          return;
        }
        if (K.button) { piece(at(new T.CylinderGeometry(r, r, Math.min(4, r * 0.4), 28), 0, Math.min(4, r * 0.4)), plastic(K.button)); return; }
        const skirt = Math.max(1, r * 0.22), capL = Math.max(2, r * 0.55);
        piece(at(new T.CylinderGeometry(r, r * 1.04, skirt, 32), 0, skirt), plastic(0x1d1f22));
        piece(at(new T.CylinderGeometry(r * 0.8, r * 0.84, capL, 32), skirt, capL), K.dimple ? mat.metal(0x8d9298, 0.35) : plastic(0x2c2f33));
        // its pointer: a white line across its face from its middle (a tuning knob's finger dimple instead)
        const fy = FY - skirt - capL - 0.05;
        // (turned to its setting: ang clockwise from straight up, as seen from the front)
        if (K.dimple) piece(at(new T.CylinderGeometry(r * 0.16, r * 0.16, 0.6, 16), skirt + capL, 0.6).translate(r * 0.48 * Math.sin(ang), 0, r * 0.48 * Math.cos(ang)), mat.matte(0x3a3d41));
        else piece(boxG(-r * 0.05, r * 0.05, fy - 0.1, fy, r * 0.2, r * 0.78).rotateY(ang).translate(x, 0, z), mat.matte(0xf2f2f2));
      });
      // a slide switch's ribbed black slider in its slot, at its first position or its second
      L.slides.forEach((S, si) => {
        const sw = 0.09 * Hm * 1.6, x = X(S.x) + (S.on ? -1 : 1) * sw * 0.25, z = Z(S.y), bw = sw * 0.5, bh = 0.036 * Hm * 1.25, ink = mat.matte(0x1b1c1e);
        const piece = tagged(S.act ? { id: el.id, act: S.act, kind: 'slide', k: 'slide' + si, x, throw: (S.on ? 1 : -1) * sw * 0.5, travel: 0 } : null);
        piece(boxG(x - bw / 2, x + bw / 2, FY - 1.2, FY, z - bh / 2, z + bh / 2), ink);
        for (let i = 0; i < 5; i++) { const rx = x - bw * 0.36 + i * bw * 0.18; piece(boxG(rx - bw * 0.03, rx + bw * 0.03, FY - 1.8, FY - 1.2, z - bh * 0.42, z + bh * 0.42), ink); }
        // (its slot a little wider than it, to take the hand: a slider is small)
        piece(boxG(X(S.x) - sw * 0.5, X(S.x) + sw * 0.5, FY - 0.15, FY, z - bh * 0.6, z + bh * 0.6), new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      });
      // binding posts beside a DC supply's output: its negative and its ground
      for (const B of L.posts) postAt(piece, X(B.x), FY, h * NET_FRONT_Z, B.color);
      // feet
      for (const fx of [-1, 1]) for (const fy of [-1, 1]) { const f = new T.CylinderGeometry(1.8 * u, 1.8 * u, fh, 16); f.rotateX(Math.PI / 2); f.translate(fx * (hx - 3 * u), fy * (hy - 3 * u), fh / 2); piece(f, mat.matte(0x101113)); }
    }
    // a compact instrument's light, at the back right of its lid: lit while it is on
    if (!instr && netSwitched(el)) {
      const on = !el.off, led = new T.SphereGeometry(1.3, 16, 8); led.translate(hx - m - 3.6, hy - m - 3.6, h + 0.1);
      piece(led, new T.MeshStandardMaterial({ color: on ? 0x46d06a : 0x2c3a30, emissive: on ? 0x1f8f3c : 0x000000, roughness: 0.35, metalness: 0 }));
    }
    // its connectors
    P.forEach((q, i) => {
      const a = Math.atan2(q.dy || 0, q.dx || 0), z = instr && q.dy ? h * NET_FRONT_Z : h / 2, at = (geo, len) => { geo.rotateZ(-Math.PI / 2); geo.translate(len / 2, 0, 0); geo.rotateZ(a); geo.translate(q.x, q.y, z); return geo; };
      // a fibre port: a bulkhead connector, its hex nut against the housing, its barrel and the ferrule in it
      if (i < nOpt) {
        const sc = Math.min(1, h / 14);
        piece(at(new T.CylinderGeometry(5.5 * sc, 5.5 * sc, 2.5, 6), 2.5), mat.metal(0xc4ccd2, 0.32));
        piece(at(new T.CylinderGeometry(4 * sc, 4 * sc, NET_FERRULE + 1.5, 24), NET_FERRULE + 1.5), mat.metal(0xd2d8dc, 0.28));
        piece(at(new T.CylinderGeometry(1.25, 1.25, NET_FERRULE + 2, 14), NET_FERRULE + 2), mat.matte(0xece8de));
        return;
      }
      // (a BNC on a detector, a laser, a stretcher, an instrument or the DAQ; an SMA on a modulator or a circuit module)
      const bnc = el.type === 'fcomp' && (el.kind === 'pd' || el.kind === 'laser' || el.kind === 'stretch') || el.type === 'elec' && (instr || el.kind === 'daq');
      if (instr && el.type === 'elec' && el.kind === 'dc') { postAt(piece, q.x, q.y, z, 0xc8242a); return; }
      if (bnc) {
        // a BNC jack as a bulkhead one is (mm, typical): its hex nut on the panel, a collar, the hollow barrel with the two
        // bayonet studs that take a plug's quarter turn, and in its mouth the white insulator, set back, round the centre socket
        const nickel = mat.metal(0xd0d4d8, 0.26), tube = (r, l0, l1, n, open) => { const g = new T.CylinderGeometry(r, r, l1 - l0, n || 28, 1, !!open); g.rotateZ(-Math.PI / 2); g.translate((l0 + l1) / 2, 0, 0); g.rotateZ(a); g.translate(q.x, q.y, z); return g; };
        piece(tube(6.4, 0, 2.4, 6), nickel);
        piece(tube(5.3, 2.4, 3.6), nickel);
        piece(tube(4.8, 3.6, 12, 32, true), new T.MeshStandardMaterial({ color: 0xd0d4d8, metalness: 0.85, roughness: 0.26, side: T.DoubleSide }));
        piece(tube(4.2, 3.6, 3.7), mat.matte(0x2b2d30));
        piece(tube(3.3, 3.6, 10.6), mat.matte(0xeeeae0));
        piece(tube(0.75, 10.6, 10.7, 12), mat.matte(0x1c1d1f));
        const stud = new T.CylinderGeometry(0.75, 0.75, 2 * 4.8 + 2.2, 12); stud.translate(9.6, 0, 0); stud.rotateZ(a); stud.translate(q.x, q.y, z); piece(stud, nickel);
      } else {
        piece(at(new T.CylinderGeometry(3.2, 3.2, 3, 6), 3), mat.metal(0xd8b25a, 0.3));
        piece(at(new T.CylinderGeometry(2.6, 2.6, 7, 20), 7), mat.metal(0xd8b25a, 0.25));
      }
    });
  }
  // an inline part's printed band round its steel housing: its tag, and an isolator's arrow the way the light may go
  function bandTexture(el) {
    const W = 256, H2 = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H2; const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#9aa2a8'); g.addColorStop(0.5, '#c7cdd1'); g.addColorStop(1, '#9aa2a8'); c.fillStyle = g; c.fillRect(0, 0, W, H2);
    c.fillStyle = '#efece4'; c.fillRect(0, H2 * 0.22, W, H2 * 0.56);
    c.fillStyle = '#1d1f22'; c.font = '700 44px Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const tag = el.type === 'elec' ? (el.kind === 'att' ? +(+el.db).toPrecision(3) + ' dB' : { lpf: 'LPF', hpf: 'HPF', bpf: 'BPF' }[el.kind] || '') : { iso: 'ISO', pol: 'POL', pbs: 'PBS', fm: 'FRM', depol: 'DEPOL', circ: 'CIR' }[el.kind] || '';
    for (const x of [W * 0.25, W * 0.75]) {
      c.save(); c.translate(x, H2 * 0.4); c.rotate(Math.PI / 2); c.fillText(tag, 0, 0); c.restore();
      if (el.type === 'fcomp' && el.kind === 'iso') { c.beginPath(); c.moveTo(x, H2 * 0.74); c.lineTo(x - 18, H2 * 0.64); c.lineTo(x + 18, H2 * 0.64); c.closePath(); c.fill(); c.fillRect(x - 4, H2 * 0.54, 8, H2 * 0.1); }
    }
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  // a boxed part's top plate: brushed silver, a red line along its front, its name and its symbol in dark ink
  function plateTexture(el, w, d) {
    const ppm = Math.max(2, Math.min(12, 900 / Math.max(w, d))), W = Math.round(w * ppm), Hh = Math.round(d * ppm);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = Hh; const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, W, Hh); g.addColorStop(0, '#dadde0'); g.addColorStop(0.55, '#c4c8cc'); g.addColorStop(1, '#d3d6d9'); c.fillStyle = g; c.fillRect(0, 0, W, Hh);
    c.globalAlpha = 0.08; c.strokeStyle = '#fff'; for (let y = 0; y < Hh; y += 2) { c.beginPath(); c.moveTo(0, y + 0.5); c.lineTo(W, y + 0.5); c.stroke(); } c.globalAlpha = 1;
    // the line near its front edge in its family's colour (the canvas's bottom is the part's -y)
    c.fillStyle = netAccent(el); c.fillRect(0, Hh - Math.max(2, 0.06 * Hh), W, Math.max(1.5, 0.018 * Hh));   // (red for a fibre part, amber for an electronic one)
    // its name, small, at the top left
    const fs = Math.max(9, Math.min(Hh * 0.11, W * 0.06)); c.fillStyle = '#2a2b2e'; c.font = '700 ' + fs + 'px ' + 'Helvetica, Arial, sans-serif'; c.textBaseline = 'top';
    c.fillText(typeLabel(el).toUpperCase(), fs * 0.6, fs * 0.5);
    // its symbol, in dark ink, as large as fits under the name
    const fw = 14, fh = el.type === 'fcomp' ? fcH(el) : 9, k = Math.min(W * 0.62 / fw, (Hh * 0.62 - fs) / fh);
    c.save(); c.translate(W / 2, Hh * 0.55); c.scale(k, k); c.strokeStyle = '#1d1f22'; c.fillStyle = '#1d1f22'; c.lineWidth = 1.4 / k * Math.max(1, ppm / 6); c.lineJoin = 'round'; c.lineCap = 'round';
    try { if (el.type === 'fcomp') FSYM.symbol(c, el); else elecSymbol(c, el); } catch (err) { /* a symbol that cannot be drawn alone: the plate plain */ }
    c.restore();
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  /* An instrument's front panel, laid out as its kind of instrument is (none of them any one product), in the style of a
     1980s graphics calculator's face: a black band above with grey-green LCDs in light frames and a printed table of
     its functions, a line in its family's colour, the silver panel below with a strip of slide switches across its top
     and its keys in engraved cells, each key's name on its cap. A layout is in fractions of the front, x from its left,
     y from its top: screens and printing go on its picture (frontTexture), keys, knobs, sliders and posts are built
     standing out of it (netHousing), a key's cap showing its part of the picture. What a screen shows is the part's own
     settings where it shows figures; a trace is a picture of the kind of thing the instrument shows. */
  const fmtHz = f => f >= 1e9 ? +(f / 1e9).toPrecision(4) + ' GHz' : f >= 1e6 ? +(f / 1e6).toPrecision(4) + ' MHz' : f >= 1e3 ? +(f / 1e3).toPrecision(4) + ' kHz' : +(+f).toPrecision(4) + ' Hz';
  const fmtS = s => s >= 1 ? +(+s).toPrecision(3) + ' s' : s >= 1e-3 ? +(s * 1e3).toPrecision(3) + ' ms' : +(s * 1e6).toPrecision(3) + ' µs';
  const hashN = i => { const s = Math.sin(i * 12.9898) * 43758.5453; return s - Math.floor(s); };   // a fixed scatter for a trace's noise
  const KEY = { dim: 0x5a5c60, dark: 0x2a2c30, grey: 0x6a6e74, light: 0xecebe6, orange: 0xe8892c, yellow: 0xe9b92c, red: 0xd6452f, green: 0x3fa85a, blue: 0x3d7fd0, cyan: 0x3fbfe0 };
  const LCD_INK = '#262d23';
  /* ---------- an instrument's front at work: what its screens show, and what its keys, knobs and switch do ----------
     The screens show what the instrument measures (a scope its inputs over its time span, an analyser its input's
     spectrum, a lock-in its X, Y and reference), or the settings a source puts out; blank while it is switched off.
     A key pressed, a knob clicked (right of its middle turns it up, left down) or the POWER switch slid changes the
     part's own setting, as its panel would, one Undo step each. */
  const r3 = v => Math.round(v * 1000) / 1000;
  // the 1-2-5 steps of a bench instrument's ranges: v stepped up (dir 1) or down (-1); the smallest of them at least v
  const step125 = (v, dir) => {
    if (!(v > 0)) return dir > 0 ? 1 : 0.1;
    const e = Math.floor(Math.log10(v) + 1e-9), m = v / Math.pow(10, e), S = [1, 2, 5, 10];
    let i = 0; for (let j = 0; j < S.length; j++) if (Math.abs(Math.log(S[j] / m)) < Math.abs(Math.log(S[i] / m))) i = j;
    const t = i + dir, ee = e + Math.floor(t / 3), mm = [1, 2, 5][((t % 3) + 3) % 3];
    return +(mm * Math.pow(10, ee)).toPrecision(3);
  };
  const ceil125 = v => { let s = step125(v, 0); while (s < v * (1 - 1e-9)) s = step125(s, 1); return s; };
  // a lock-in's time constants: 1-3-10
  const step13 = (v, dir) => { const e = Math.floor(Math.log10(Math.max(1e-6, v)) + 1e-9), m = v / Math.pow(10, e), i = m < 2 ? 0 : 1, t = i + dir; return +([1, 3][((t % 2) + 2) % 2] * Math.pow(10, e + Math.floor(t / 2))).toPrecision(3); };
  const knobAng = v => v > 0 ? Math.log10(v) * 3 * Math.PI / 6 : 0;      // (a step of a 1-2-5 range a twelfth of a turn)
  const wrap180 = a => { a = ((a + 180) % 360 + 360) % 360 - 180; return +a.toFixed(3); };
  // (the front's own state, not the bench's: which setting its keypad and knob act on, what is typed so far, a screen held)
  const SEL0 = { sig: 'f', spec: 'ref', osa: 'ref', laser: 'power' };
  const sigSelOf = new Map(), sigSel = el => sigSelOf.get(el.id) || SEL0[el.kind] || 'f';
  const entryOf = new Map(), heldOf = new Map();
  // the light reaching a fibre amplifier's input (mW), and the level under which its alarm calls it lost: a typical one's
  const AMP_LOS_MW = 1e-3;
  const ampInput = el => { const N = fibreNetCached(); return N ? netPower(N.inn.get(pkey(el.id, 0)), N.keys) : 0; };
  const sigAng = (el, p) => p === 'f' ? knobAng(el.f) : (el[p] || 0) * 0.5;
  // a keypad's fields: its name on the screen, the unit its EXE or ENTER means, how a value typed is taken
  const FIELDS = {
    sig: { f: ['FREQ', 'Hz'], amp: ['AMPL', 'Vpp'], offset: ['OFST', 'V'], phase: ['PHAS', '°'], duty: ['DUTY', '%'], nbw: ['BW', 'Hz'],
      mfreq: ['M FREQ', 'Hz'], mdepth: ['DEPTH', '%'], mdev: ['DEV', 'Hz'] },
    spec: { fmin: ['START', 'Hz'], fmax: ['STOP', 'Hz'], ref: ['REF', 'dB'], rbw: ['RBW', 'Hz'] },
    osa: { ctr: ['CENTER', 'nm'], span: ['SPAN', 'nm'], ref: ['LEVEL', 'dBm'], rbw: ['RES', 'nm'] } };
  // an OSA's span as it shows it: set, or its automatic one round the light
  const osaNow = el => osaSpan(el, osaLines(el));
  // a field's value now, for the screen
  function fieldNow(el, p) {
    if (el.kind === 'osa') { const [lo, hi] = osaNow(el); return p === 'ctr' ? (lo + hi) / 2 : p === 'span' ? hi - lo : el[p]; }
    if (el.kind === 'spec' && (p === 'fmin' || p === 'fmax')) { const L = specRange(el); return p === 'fmin' ? L[0] : L[1]; }
    return p === 'amp' ? 2 * el.amp : el[p];          // (a generator's amplitude is its peak; its screen, as a bench one's, shows peak to peak)
  }
  const fieldText = (el, p) => { const v = fieldNow(el, p), u = FIELDS[el.kind][p][1]; return u === 'Hz' ? fmtHz(v) : (+(+v).toPrecision(5)) + ' ' + u; };
  // a value typed in taken: as the field allows (no change when it does not)
  function setField(el, p, v) {
    if (!isFinite(v)) return false;
    if (el.kind === 'osa' && (p === 'ctr' || p === 'span')) {
      const [lo, hi] = osaNow(el), c = p === 'ctr' ? v : (lo + hi) / 2, w = p === 'span' ? v : hi - lo;
      if (!(w > 0) || c - w / 2 <= 0) return false;
      el.wmin = +(c - w / 2).toPrecision(8); el.wmax = +(c + w / 2).toPrecision(8); return true;
    }
    if ((p === 'f' || p === 'rbw' || p === 'nbw' || p === 'mfreq') && !(v > 0)) return false;
    if (p === 'mdepth' && !(v >= 0 && v <= 120)) return false;
    if (p === 'mdev' && v < 0) return false;
    if ((p === 'amp' || p === 'fmin' || p === 'fmax') && v < 0) return false;
    if (p === 'duty' && !(v > 0 && v < 100)) return false;
    el[p] = p === 'phase' ? wrap180(v) : p === 'amp' ? v / 2 : v;
    return true;
  }
  // a scope channel's volts a division, as set, or as its automatic scale has it: the trace within three and a half divisions of its offset
  function scopeScale(el, i, T) {
    const set = i < 2 ? el['v' + (i + 1) + 'div'] : 0;
    if (set > 0) return set;
    const off = i < 2 ? el['v' + (i + 1) + 'off'] || 0 : 0; let m = 0;
    if (T) T.v.forEach((x, k) => { m = Math.max(m, Math.abs((T.lo ? T.lo[k] : x) - off) + T.sd, Math.abs((T.hi ? T.hi[k] : x) - off) + T.sd); });
    return ceil125(Math.max(m / 3.5, 1e-6));
  }
  const scopeNow = (el, ch) => INST.viewOf(el.mode, ch.slice(0, 2), +el.span || 0);
  const scopeSpan = (el, ch) => el.span > 0 ? el.span : INST.autoSpan(ch.slice(0, 2).find(Boolean));
  // (what its channels show, as its front sets them: coupling, bandwidth limit, averaging; and its math trace)
  const scopeCh = el => scopeSignals(el);
  // (the channel its trigger watches: its source, the other if that one is open)
  const scopeSrc = (el, ch) => { const i = el.tsrc === 'ch2' ? 1 : 0; return ch[i] || !ch[1 - i] ? i : 1 - i; };
  // (the signal its trigger watches: that channel's, or its external trigger input's)
  const scopeTrigS = (el, ch) => el.tsrc === 'ext' ? scopeExt(el) : ch[scopeSrc(el, ch)];
  const n0 = (v, d) => (v === '' || v === null || v === undefined || !isFinite(+v) ? d : +v);
  const SCOPE_MSHORT = { freq: 'Freq', per: 'Per', vpp: 'Vpp', max: 'Max', min: 'Min', mean: 'Mean', rms: 'RMS', rise: 'Rise', fall: 'Fall', duty: 'Duty', phase: 'Phase', delay: 'Delay' };
  const scopeFmt = (R, unit) => !R ? '—' : R.unit === 's' ? (R.v < 0 ? '−' : '') + fmtS(Math.abs(R.v)).replace(/\s+/g, '') : R.unit === 'Hz' ? fmtHz(R.v).replace(/\s+/g, '')
    : R.unit === '%' ? R.v.toFixed(1) + '%' : R.unit === '°' ? R.v.toFixed(1) + '°' : ELEC.fmtSig(R.v, unit || R.unit).replace(/\s+/g, '');
  // (its measurements: those set in its four places, or, MEASURE on with none set, each channel's frequency and peak to peak)
  const scopeMeasList = el => { const L0 = [1, 2, 3, 4].map(i => el['m' + i]).filter(m => m && m !== 'off'); return L0.length ? L0 : ['freq1', 'vpp1', 'freq2', 'vpp2']; };
  // (its FFT: the power in each bin of its record of 240 points across the screen, bins 1/span apart up to 120 of them,
  // as dB at 10 dB a division from the strongest's top)
  function scopeFft(S, span) {
    const df = 1 / span, P = new Float64Array(121);
    P[0] = S.dc * S.dc;
    for (const t of S.tones) { const k = Math.round(t.f / df); if (k >= 0 && k <= 120) P[k] += (t.re * t.re + t.im * t.im) / 2; }
    for (let k = 1; k <= 120; k++) P[k] += ELEC.psdAt(S, k * df) * df;
    const dB = Array.from(P, p => 10 * Math.log10(Math.max(p, 1e-30))), top = Math.ceil(Math.max(...dB) / 10) * 10;
    return { v: dB.map(x => r3(Math.max(0, Math.min(1, (x - top + 80) / 80)))), top, fmax: 120 * df };
  }
  function scopeShows(el) {
    // (its readouts as a bench scope's: each trace's scale across the top; its measurements over the head of the graticule;
    // its cursors' readings at its head, over the measurements (a menu covers its foot); at its foot the FFT's scale on the left, and on the right what is set that has no light of its own)
    // (while a servo's lock is played: the run's own record of its wires, up to the moment on show)
    const RN = el.mode === 'hold' ? null : scopeRun(el), ch = scopeCh(el), { roll, span, at } = RN ? { roll: false, span: RN.t[RN.t.length - 1], at: RN.T } : scopeNow(el, ch), traces = [], bands = [], top = [], meas = [], right = [];
    // (triggered: from where its source crosses its level, as the panel's trace does; in Normal, nothing until it does)
    const TG = INST.trigAt(scopeTrigS(el, ch), el.trig, el.tlev || 0), t0 = roll ? (at === null ? 0 : at - span) : TG.t0 + (+el.hpos || 0), wait = !roll && !RN && el.tmode === 'normal' && !TG.ok;
    const dvs = []; let fftNote = '';
    ch.forEach((S, i) => {
      const shown = i < 2 ? el['s' + (i + 1)] !== 'off' : el.math && el.math !== 'off';
      if (i === 2 && el.math === 'fft') {
        const k = el.fftsrc === 'ch2' ? 1 : 0, F = ch[k] && !wait ? scopeFft(ch[k], span) : null;
        traces.push(F ? F.v : null); bands.push(0); dvs.push(0);
        if (F) fftNote = 'FFT CH' + (k + 1) + ' 10dB/ 0-' + fmtHz(F.fmax).replace(/\s+/g, '');
        return;
      }
      const nm = i < 2 ? 'CH' + (i + 1) : 'M' + ({ add: '+', sub: '−', mul: '×' }[el.math] || '');
      if (!S || !shown) { traces.push(null); bands.push(0); dvs.push(0); if (i < 2 && shown) top.push(nm + ' —'); return; }
      const RC = RN && RN.ch[i], T = RC ? { v: Float64Array.from({ length: 240 }, (_, k) => RC.v[Math.round(k / 239 * (RC.v.length - 1))]), band: 0, sd: 0, unit: RC.unit } : INST.trace(S, span, 240, RN ? 0 : t0), dv = scopeScale(el, i, T), off = i < 2 ? el['v' + (i + 1) + 'off'] || 0 : 0;
      dvs.push(dv);
      // (a band is drawn either side of its middle)
      traces.push(wait ? null : Array.from(T.lo ? T.v.map((x, k) => (T.lo[k] + T.hi[k]) / 2) : T.v, x => r3(Math.max(0, Math.min(1, 0.5 + (x - off) / (8 * dv))))));
      // (tones too fast to draw at its time span, and its noise: a band either side of the trace, as on the panel's)
      bands.push(r3((T.band + T.sd) / (8 * dv)));
      const cp = i < 2 && el['c' + (i + 1)] && el['c' + (i + 1)] !== 'dc' ? ' ' + el['c' + (i + 1)].toUpperCase() : '';
      top.push(nm + ' ' + ELEC.fmtSig(dv, T.unit).replace(/\s+/g, '') + cp + (i < 2 && el['inv' + (i + 1)] === 'on' ? ' INV' : ''));
    });
    if (el.meas === 'on') for (const m of scopeMeasList(el)) {
      const two = m === 'phase' || m === 'delay', i = two ? 0 : +m.slice(-1) - 1, kind = two ? m : m.slice(0, -1);
      meas.push((two ? '' : 'CH' + (i + 1) + ' ') + SCOPE_MSHORT[kind] + ' ' + scopeFmt(INST.measureOne(kind, ch[i], ch[1 - i]), ch[i] && ch[i].unit));
    }
    // its cursors: two lines across time, or up the volts of the channel they are on
    let curs = null, cread = '';
    if (el.xy !== 'xy' && (el.cur === 'time' || el.cur === 'volt')) {
      const a = clamp(n0(el.ca, 0.3), 0, 1), b = clamp(n0(el.cb, 0.7), 0, 1);
      if (el.cur === 'time') { const dt = (b - a) * span; curs = { x: [a, b] }; cread = 'ΔT ' + scopeFmt({ v: dt, unit: 's' }) + (dt ? ' 1/ΔT ' + scopeFmt({ v: 1 / Math.abs(dt), unit: 'Hz' }) : ''); }
      else { const i = el.csrc === 'ch2' ? 1 : 0, dv = dvs[i] || 0; curs = { y: [a, b] }; cread = 'CH' + (i + 1) + ' ΔV ' + (dv ? scopeFmt({ v: (b - a) * 8 * dv, unit: ch[i] ? ch[i].unit : 'V' }) : '—'); }
    }
    if (wireLate(el)) right.push('UPDATING');               // (of a servo's loop still being worked out)
    if (+el.avg > 1) right.push('AVG' + el.avg);
    if (el.bwl === 'on') right.push('BW');
    if (+el.hpos && !roll) right.push('D' + fmtS(+el.hpos).replace(/\s+/g, ''));
    const srcName = el.tsrc === 'ext' ? 'EXT' : 'CH' + (el.tsrc === 'ch2' ? '2' : '1');
    right.push(roll ? 'ROLL' : srcName + (el.trig === 'rise' ? '↑' + ELEC.fmtSig(el.tlev || 0, 'V').replace(/\s+/g, '') : el.trig === 'fall' ? '↓' + ELEC.fmtSig(el.tlev || 0, 'V').replace(/\s+/g, '') : ' FREE'));
    if (!roll) right.push(wait ? 'WAIT' : TG.ok ? "T'D" : 'AUTO');
    return { traces, bands, ...(RN ? { upto: RN.T / span } : {}), xy: el.xy === 'xy', curs, top: [el.xy === 'xy' ? 'XY  ' + top.slice(0, 2).join('  ') : top.join('  '), el.xy === 'xy' ? '' : 'T ' + fmtS(span / 10).replace(/\s+/g, '')], meas: cread ? [cread, ''].concat(meas) : meas, bottom: [fftNote, right.join(' ')] };
  }
  // its menus, on the softkeys under its screen: each a title and up to five items { t, v, act(dir), front }, front true for
  // what is the front's own (which cursor the knob moves, the measurement about to be added); and what its ADJUST knob
  // and SELECT key do while it is open
  const scopeMenuOf = new Map(), scopeCurSel = new Map(), scopeMPick = new Map();
  const cyc = (L0, v, d = 1) => L0[((L0.indexOf(v) < 0 ? 0 : L0.indexOf(v)) + d + L0.length) % L0.length];
  function scopeMenu(el, name) {
    const up = (k, L0, def) => () => { el[k] = cyc(L0, el[k] === undefined ? def : el[k]); };
    const curSel = scopeCurSel.get(el.id) || 'a', pick = scopeMPick.get(el.id) || { kind: 'vpp', src: 1 };
    const MK = ['freq', 'per', 'vpp', 'max', 'min', 'mean', 'rms', 'rise', 'fall', 'duty', 'phase', 'delay'];
    if (name === 'ch1' || name === 'ch2') {
      const i = name[2];
      return { title: 'CH' + i, items: [
        { t: 'Coupling', v: (el['c' + i] || 'dc').toUpperCase(), act: up('c' + i, ['dc', 'ac', 'gnd'], 'dc') },
        { t: 'BW limit', v: el.bwl === 'on' ? '20M' : 'Off', act: up('bwl', ['off', 'on'], 'off') },
        { t: 'Invert', v: el['inv' + i] === 'on' ? 'On' : 'Off', act: up('inv' + i, ['off', 'on'], 'off') },
        { t: 'Volts/div', v: el['v' + i + 'div'] > 0 ? 'Set' : 'Auto', act: () => { el['v' + i + 'div'] = 0; } },
        { t: 'Position', v: 'Zero', act: () => { el['v' + i + 'off'] = 0; } }] };
    }
    if (name === 'math') return { title: 'MATH', items: [
      { t: 'Operator', v: { off: 'Off', add: 'A+B', sub: 'A−B', mul: 'A×B', fft: 'FFT' }[el.math || 'off'], act: up('math', ['off', 'add', 'sub', 'mul', 'fft'], 'off') },
      { t: 'FFT of', v: el.fftsrc === 'ch2' ? 'CH2' : 'CH1', act: up('fftsrc', ['ch1', 'ch2'], 'ch1') }],
      knob: d => { el.math = cyc(['off', 'add', 'sub', 'mul', 'fft'], el.math || 'off', d); } };
    if (name === 'trig') return { title: 'TRIGGER', items: [
      { t: 'Mode', v: el.tmode === 'normal' ? 'Normal' : 'Auto', act: up('tmode', ['auto', 'normal'], 'auto') },
      { t: 'Source', v: (el.tsrc || 'ch1').toUpperCase(), act: up('tsrc', ['ch1', 'ch2', 'ext'], 'ch1') },
      { t: 'Slope', v: { rise: '↑', fall: '↓' }[el.trig] || 'None', act: up('trig', ['rise', 'fall', 'free'], 'free') },
      { t: 'Level', v: 'Zero', act: () => { el.tlev = 0; } }] };
    if (name === 'acq') return { title: 'ACQUIRE', items: [
      { t: 'Averages', v: +el.avg > 1 ? String(el.avg) : 'Off', act: () => { el.avg = cyc([1, 4, 16, 64, 256], +el.avg || 1); } }],
      knob: d => { el.avg = cyc([1, 4, 16, 64, 256], +el.avg || 1, d); } };
    if (name === 'meas') {
      const add = () => { const L0 = [1, 2, 3, 4].map(i => el['m' + i]); const key = pick.kind === 'phase' || pick.kind === 'delay' ? pick.kind : pick.kind + pick.src;
        let j = L0.findIndex(m => !m || m === 'off'); if (j < 0) { for (let i = 1; i < 4; i++) el['m' + i] = el['m' + (i + 1)]; j = 3; }
        el['m' + (j + 1)] = key; el.meas = 'on'; };
      return { title: 'MEASURE', items: [
        { t: 'Display', v: el.meas === 'on' ? 'On' : 'Off', act: up('meas', ['off', 'on'], 'off') },
        { t: 'Source', v: 'CH' + pick.src, front: true, act: () => scopeMPick.set(el.id, Object.assign({}, pick, { src: 3 - pick.src })) },
        { t: 'Type', v: SCOPE_MSHORT[pick.kind], front: true, act: () => scopeMPick.set(el.id, Object.assign({}, pick, { kind: cyc(MK, pick.kind) })) },
        { t: 'Add', v: '+', act: add },
        { t: 'Clear', v: 'All', act: () => { for (let i = 1; i <= 4; i++) el['m' + i] = 'off'; } }],
        knob: d => scopeMPick.set(el.id, Object.assign({}, pick, { kind: cyc(MK, pick.kind, d) })), knobFront: true, select: add };
    }
    if (name === 'cur') return { title: 'CURSOR', items: [
      { t: 'Mode', v: { time: 'Time', volt: 'Volts' }[el.cur] || 'Off', act: up('cur', ['off', 'time', 'volt'], 'off') },
      { t: 'Source', v: el.csrc === 'ch2' ? 'CH2' : 'CH1', act: up('csrc', ['ch1', 'ch2'], 'ch1') },
      { t: 'Select', v: { a: 'A', b: 'B', ab: 'A+B' }[curSel], front: true, act: () => scopeCurSel.set(el.id, cyc(['a', 'b', 'ab'], curSel)) },
      { t: 'Reset', v: 'A B', act: () => { el.ca = 0.3; el.cb = 0.7; } }],
      knob: d => { for (const k of curSel === 'ab' ? ['ca', 'cb'] : ['c' + curSel]) el[k] = +clamp(n0(el[k], k === 'ca' ? 0.3 : 0.7) + d * 0.01, 0, 1).toFixed(3); if (!el.cur || el.cur === 'off') el.cur = 'time'; },
      select: () => scopeCurSel.set(el.id, cyc(['a', 'b', 'ab'], curSel)), selectFront: true };
    if (name === 'disp') return { title: 'DISPLAY', items: [
      { t: 'Format', v: el.xy === 'xy' ? 'XY' : 'YT', act: up('xy', ['yt', 'xy'], 'yt') }] };
    if (name === 'save') return { title: 'SAVE', items: [
      { t: 'Traces', v: 'CSV', front: true, act: () => scopeSaveCsv(el) },
      { t: 'Screen', v: 'PNG', front: true, act: () => scopeSavePng(el) }] };
    return null;
  }
  // a spectrum analyser's or an OSA's menus, opened by the keys beside its screen: an item that picks a setting makes it the
  // one its keypad and knob set (the front's own); the others change the bench
  function specMenu(el, name) {
    const osa = el.kind === 'osa', up = (k, L0, def) => () => { el[k] = cyc(L0, el[k] === undefined ? def : el[k]); };
    const pickIt = (t, p) => ({ t, v: sigSel(el) === p ? '▶' + FIELDS[el.kind][p][0] : fieldText(el, p).replace(/\s+/g, ''), front: true, act: () => { sigSelOf.set(el.id, p); entryOf.delete(el.id); } });
    const autoSpan = { t: 'Span', v: 'Auto', act: () => { if (osa) el.wmin = el.wmax = 0; else el.fmin = el.fmax = 0; } };
    if (name === 'freq') return osa ? { title: 'WAVELENGTH', items: [pickIt('Center', 'ctr'), pickIt('Span', 'span'), autoSpan] }
      : { title: 'FREQUENCY', items: [pickIt('Start', 'fmin'), pickIt('Stop', 'fmax'), autoSpan, { t: 'Axis', v: el.scale === 'linear' ? 'Lin' : 'Log', act: up('scale', ['log', 'linear'], 'log') }] };
    if (name === 'ampt') return { title: osa ? 'LEVEL' : 'AMPLITUDE', items: [pickIt('Ref level', 'ref'),
      { t: 'dB/div', v: String(el.dbdiv > 0 ? el.dbdiv : 10), act: () => { el.dbdiv = cyc([1, 2, 5, 10, 20], el.dbdiv > 0 ? +el.dbdiv : 10); } }]
      .concat(osa ? [] : [{ t: 'Atten', v: el.atten === 'auto' || el.atten === undefined ? 'Auto' : el.atten + 'dB', act: up('atten', ['auto', 0, 10, 20, 30, 40, 50, 60, 70], 'auto') }]) };
    if (name === 'bw') return { title: osa ? 'RESOLUTION' : 'BANDWIDTH', items: [pickIt(osa ? 'Res' : 'RBW', 'rbw'),
      { t: 'Narrower', v: '▼', act: () => { el.rbw = step125(el.rbw, -1); } }, { t: 'Wider', v: '▲', act: () => { el.rbw = step125(el.rbw, 1); } }] };
    if (name === 'mkr') return { title: 'MARKER', items: [{ t: 'Peak', v: el.mkr === 'peak' ? 'On' : 'Off', act: up('mkr', ['off', 'peak'], 'off') }] };
    return null;
  }
  const frontMenu = (el, name) => !name ? null : el.kind === 'scope' ? scopeMenu(el, name) : el.kind === 'spec' || el.kind === 'osa' ? specMenu(el, name) : null;
  // SAVE: its traces as a CSV, its screen as a picture (an export: a free account's)
  function scopeSaveCsv(el) {
    if (!accountGate('export an oscilloscope’s traces')) return;
    const ch = scopeCh(el), { roll, span, at } = scopeNow(el, ch), TG = INST.trigAt(scopeTrigS(el, ch), el.trig, el.tlev || 0), t0 = roll ? (at === null ? 0 : at - span) : TG.t0 + (+el.hpos || 0), N = 1000;
    const cols = [['t (s)', null]].concat(ch.map((S, i) => [(i < 2 ? 'ch' + (i + 1) : 'math') + ' (' + (S ? S.unit || 'V' : 'V') + ')', S && el.math !== 'fft' || S && i < 2 ? INST.trace(S, span, N, t0).v : null]).filter(q => q[1]));
    const rows = [cols.map(q => q[0]).join(',')];
    for (let k = 0; k < N; k++) rows.push([(k * span / (N - 1)).toPrecision(6), ...cols.slice(1).map(q => (+q[1][k]).toPrecision(6))].join(','));
    const a = h('a', { href: URL.createObjectURL(new Blob([rows.join('\r\n') + '\r\n'], { type: 'text/csv' })), download: scopeFile(el, 'csv') });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function scopeSavePng(el) {
    if (!accountGate('save a picture of an oscilloscope’s screen')) return;
    const L = instrPanel(el, []), S = L.screens[0], cv = document.createElement('canvas'); if (!S) return;
    cv.width = 960; cv.height = 600; const c = cv.getContext('2d'); c.fillStyle = '#17181b'; c.fillRect(0, 0, 960, 600);
    drawInstrScreen(c, Object.assign({}, S, { menu: null }), 30, 30, 900, 540);
    cv.toBlob(b => {
      if (!b) return;
      const a = h('a', { href: URL.createObjectURL(b), download: scopeFile(el, 'png') });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  }
  const scopeFile = (el, ext) => (el.name || 'oscilloscope').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') + '.' + ext;
  // a spectrum analyser's span: set, or a decade round its tones
  function specRange(el) {
    const S = specSignal(el).S, fs = S ? S.tones.filter(t => t.f > 0).map(t => t.f) : [];
    let lo = el.fmin > 0 ? el.fmin : fs.length ? Math.min(...fs) / 3 : 10, hi = el.fmax > 0 ? el.fmax : fs.length ? Math.max(...fs) * 3 : 1e6;
    if (!(hi > lo)) hi = lo * 10;
    return [lo, hi];
  }
  function specShows(el) {
    const A = specSignal(el), S = A.S;
    if (!S) return { curve: null, top: ['NO INPUT'], bottom: [], over: false };
    const tones = S.tones.filter(t => t.f > 0), [lo, hi] = specRange(el);
    const lg = el.scale !== 'linear', N = 200, fAt = j => lg ? lo * Math.pow(hi / lo, j / (N - 1)) : lo + (hi - lo) * j / (N - 1);
    const dbd = el.dbdiv > 0 ? el.dbdiv : 10, top = el.ref || 0, bot = top - 8 * dbd, y = db => r3(Math.max(0, Math.min(1, (db - bot) / (top - bot))));
    // (in dB at each column: the noise in its resolution bandwidth, and each tone's rms level at its own column)
    const dB = Array.from({ length: N }, (_, j) => { const p = ELEC.psdAt(S, fAt(j)) * Math.max(1e-9, el.rbw); return p > 0 ? 10 * Math.log10(p) : -1e9; }), fc = Array.from({ length: N }, (_, j) => fAt(j));
    for (const t of tones) {
      if (t.f < lo || t.f > hi) continue;
      const j = Math.round(lg ? (N - 1) * Math.log(t.f / lo) / Math.log(hi / lo) : (N - 1) * (t.f - lo) / (hi - lo)), a = Math.hypot(t.re, t.im) / Math.SQRT2;
      if (a > 0 && 20 * Math.log10(a) > dB[j]) { dB[j] = 20 * Math.log10(a); fc[j] = t.f; }
    }
    const out = { curve: dB.map(y), top: ['REF ' + top + ' dB', dbd + ' dB/', 'ATT ' + A.atten + (el.atten === 'auto' ? '' : '*')], bottom: ['START ' + fmtHz(lo), 'STOP ' + fmtHz(hi)], over: A.over };
    // its marker on the highest point: the tone's (or the noise's) frequency and level
    if (el.mkr === 'peak') { const j = dB.indexOf(Math.max(...dB)); if (dB[j] > -1e8) { out.mkr = { t: j / (N - 1), y: out.curve[j] }; out.top.push('MKR ' + fmtHz(fc[j]) + ' ' + dB[j].toFixed(1) + ' dB'); } }
    return out;
  }
  function osaShows(el) {
    const lines = osaLines(el);
    if (!lines.length) return { curve: null, top: ['NO LIGHT'], bottom: [] };
    const [lo, hi] = osaSpan(el, lines), T = osaTrace(el, lines, lo, hi, 240), top = el.ref, bot = el.ref - 10 * Math.max(0.1, el.dbdiv);
    const out = { curve: T.ys.map(p => r3(Math.max(0, Math.min(1, ((p > 0 ? 10 * Math.log10(p) : -1e9) - bot) / (top - bot))))),
      top: ['REF ' + (+top.toFixed(1)) + ' dBm', el.dbdiv + ' dB/D'], bottom: ['CTR ' + ((lo + hi) / 2).toFixed(2) + ' nm', 'SPAN ' + +(hi - lo).toPrecision(3) + ' nm'] };
    // its marker on the highest point of its trace: the wavelength and the level there
    if (el.mkr === 'peak') { const M = osaPeak(el, lines, lo, hi); if (M) { out.mkr = { t: (M.nm - lo) / (hi - lo), y: r3(Math.max(0, Math.min(1, (M.dbm - bot) / (top - bot)))) }; out.top.push('MKR ' + M.nm.toFixed(2) + ' nm ' + M.dbm.toFixed(1) + ' dBm'); } }
    return out;
  }
  function lockShows(el) {
    const R = solve().lock.get(el.id), f = el.refsrc === 'int' ? fmtHz(el.fint) : 'NO REF';
    if (!R || !R.ok) return { over: !!(R && R.over), X: '—', Y: '—', f, bars: [0, 0], unit: 'V' };
    const m = Math.max(Math.abs(R.X), Math.abs(R.Y), 1e-30), fs = el.sens > 0 ? el.sens : m;
    // (shown as a display of four figures on the range of the larger: what is under its last figure reads 0); its bars
    // against its sensitivity, when one is set
    const sh = v => ELEC.fmtSig(Math.abs(v) < m * 1e-4 ? 0 : v, R.unit);
    return { over: !!R.over, X: sh(R.X), Y: sh(R.Y), f: fmtHz(R.fref), bars: [r3(Math.min(1, Math.abs(R.X) / fs)), r3(Math.min(1, Math.abs(R.Y) / fs))], R: R.R, unit: R.unit };
  }
  // AUTO GAIN: the least sensitivity that holds R, with a little room
  const autoSens = (Lst, R) => { const r = R && R.ok ? R.R * 1.1 : 0; return Lst.find(v => v >= r) || Lst[Lst.length - 1]; };
  // a control used: dir is the way a knob was turned (a key carries its own)
  function instrAct(el, C, dir) {
    const a = C.act, d = C.dir || dir || 1;
    // (the front's own state: which setting the keypad and knob act on, what is typed, a screen held; not the bench's)
    // (the front made again, as the bench's own changes make it)
    const front = () => { sync(); need(); };
    if (a === 'sel') { sigSelOf.set(el.id, C.p); entryOf.delete(el.id); front(); return; }
    if (a === 'digit') { const t = entryOf.get(el.id) || ''; entryOf.set(el.id, C.p === '-' ? (t[0] === '-' ? t.slice(1) : '-' + t) : C.p === '.' && t.includes('.') ? t : (t + C.p).slice(0, 10)); front(); return; }
    if (a === 'del') { const t = (entryOf.get(el.id) || '').slice(0, -1); if (t) entryOf.set(el.id, t); else entryOf.delete(el.id); front(); return; }
    if (a === 'run') { if (heldOf.has(el.id)) heldOf.delete(el.id); else heldOf.set(el.id, JSON.parse(JSON.stringify(scopeShows(el)))); front(); return; }
    // (SINGLE: the next trace taken and held, the scope stopped; in Normal with nothing to trigger it, it waits as it would)
    if (a === 'single') { const D = scopeShows(el); if (D.bottom[1].endsWith('WAIT')) heldOf.delete(el.id); else heldOf.set(el.id, JSON.parse(JSON.stringify(D))); front(); return; }
    // a scope's menus: its keys open and close them; the softkeys under its screen, its ADJUST knob and SELECT key act in them
    if (a === 'menu') { if (scopeMenuOf.get(el.id) === C.p) scopeMenuOf.delete(el.id); else scopeMenuOf.set(el.id, C.p); front(); return; }
    if (a === 'soft' || a === 'mpk' || a === 'msel') {
      const M = frontMenu(el, scopeMenuOf.get(el.id)), it = M && a === 'soft' ? M.items[C.p] : null;
      const fn = !M ? null : a === 'soft' ? it && it.act : a === 'mpk' ? M.knob && (() => M.knob(d)) : M.select;
      if (!fn) return;
      if (a === 'soft' ? it.front : a === 'mpk' ? M.knobFront : M.selectFront) { fn(); front(); return; }
      checkpoint(); fn(); changed(true); return;
    }
    // a channel's key: shows the channel and opens its menu; pressed with its menu open, the channel is hidden
    if (a === 'chkey') {
      const k = 's' + C.p, m = 'ch' + C.p;
      if (el[k] !== 'off' && scopeMenuOf.get(el.id) === m) { checkpoint(); el[k] = 'off'; scopeMenuOf.delete(el.id); changed(true); return; }
      scopeMenuOf.set(el.id, m);
      if (el[k] === 'off') { checkpoint(); el[k] = 'on'; changed(true); return; }
      front(); return;
    }
    if (a === 'unit') {
      const t = entryOf.get(el.id), u = (FIELDS[el.kind] || {})[sigSel(el)];
      // (a prefix key means something only for a frequency or a wavelength: kHz on a voltage does nothing)
      if (!u || (C.mult || 1) !== 1 && u[1] !== 'Hz' && u[1] !== 'nm') return;
      entryOf.delete(el.id);
      if (!t || !isFinite(+t)) { front(); return; }
      checkpoint();
      if (!setField(el, sigSel(el), +t * (C.mult || 1))) { front(); return; }
      changed(true); return;
    }
    if (a === 'enable' && (el.off || el.keyOff)) return;     // (with its power off or its key turned off, ENABLE does nothing)
    checkpoint();
    switch (a) {
      case 'power': if (el.off) delete el.off; else { el.off = true; heldOf.delete(el.id); entryOf.delete(el.id); } break;
      // a laser's or amplifier's key: turned off, its emission must be enabled again once it is back on
      case 'key': if (el.keyOff) delete el.keyOff; else { el.keyOff = true; el.disabled = true; } break;
      case 'enable': if (el.disabled) delete el.disabled; else el.disabled = true; break;
      case 'meas': el.meas = el.meas === 'on' ? 'off' : 'on'; break;
      case 'trig': el.trig = { free: 'rise', rise: 'fall', fall: 'free' }[el.trig] || 'rise'; break;
      case 'tsrc': el.tsrc = el.tsrc === 'ch2' ? 'ch1' : 'ch2'; break;
      // (the horizontal position: the trace's start a division later or earlier a click)
      case 'hpos': { const sp = scopeSpan(el, scopeCh(el)) / 10; el.hpos = +((+el.hpos || 0) + d * sp).toPrecision(4); if (Math.abs(el.hpos) < sp / 100) el.hpos = 0; break; }
      // (the trigger level: a fifth of a division of the channel it watches a click)
      case 'tlev': { const ch = scopeCh(el), i = el.tsrc === 'ext' ? 3 : scopeSrc(el, ch), S = scopeTrigS(el, ch); el.tlev = +((el.tlev || 0) + d * 0.2 * scopeScale(el, i, S ? INST.trace(S, scopeSpan(el, ch), 240) : null)).toPrecision(4); if (el.trig !== 'rise' && el.trig !== 'fall') el.trig = 'rise'; break; }
      case 'mkr': el.mkr = el.mkr === 'peak' ? 'off' : 'peak'; break;
      case 'couple': el.couple = C.p; break;
      // a scope channel's coupling, DC, AC, GND in turn; its math trace; its averages; its bandwidth limit
      case 'cpl': { const kk = 'c' + C.p; el[kk] = { dc: 'ac', ac: 'gnd', gnd: 'dc' }[el[kk]] || 'ac'; break; }
      case 'math': el.math = { off: 'add', add: 'sub', sub: 'mul', mul: 'off' }[el.math] || 'add'; break;
      case 'avg': { const A = [1, 4, 16, 64, 256]; el.avg = A[(A.indexOf(+el.avg) + 1) % A.length]; break; }
      case 'bwl': el.bwl = el.bwl === 'on' ? 'off' : 'on'; break;
      // an analyser's input attenuator: auto, then 0 to 70 dB in tens
      case 'atten': { const A = ['auto', 0, 10, 20, 30, 40, 50, 60, 70]; el.atten = A[(A.indexOf(el.atten) + 1) % A.length]; break; }
      // a lock-in's input, its reference, its internal oscillator's frequency, its sensitivity and AUTO GAIN
      case 'input': el.input = C.p; if (C.p[0] === 'i' && el.sens > 0) el.sens = 0; break;
      case 'refsrc': el.refsrc = C.p; break;
      case 'fint': el.fint = step125(el.fint, d); break;
      case 'sens': {
        const Lst = lockinSensList(el), R = solve().lock.get(el.id), at = el.sens > 0 ? el.sens : autoSens(Lst, R);
        const j = Lst.findIndex(v => v >= at * (1 - 1e-9));
        el.sens = Lst[Math.max(0, Math.min(Lst.length - 1, (j < 0 ? Lst.length - 1 : j) + d))]; break;
      }
      case 'autogain': el.sens = autoSens(lockinSensList(el), solve().lock.get(el.id)); break;
      // an OUTPUT key: on, off; a generator's SYNC its own
      case 'out': { const kk = C.p || 'out'; el[kk] = el[kk] === 'off' ? 'on' : 'off'; break; }
      case 'modn': el.modn = { off: 'am', am: 'fm', fm: 'off' }[el.modn] || 'am'; if (el.modn === 'off' && ['mfreq', 'mdepth', 'mdev'].includes(sigSel(el))) sigSelOf.set(el.id, 'f'); break;
      // a fibre amplifier's control: its pump current (ACC), output power (APC) or gain (AGC) held
      case 'amode': el.mode = C.p; break;
      // PRESET: its settings back to a new one's
      case 'preset': { const P = el.type === 'fcomp' ? FC[el.kind].params : ELEC_KINDS[el.kind].params; for (const [k0, , d0] of P) el[k0] = d0; if (el.type === 'fcomp') el.mkr = 'off'; entryOf.delete(el.id); scopeMenuOf.delete(el.id); break; }
      case 'v1div': case 'v2div': { const i = +a[1] - 1, ch = scopeCh(el), S = ch[i]; el[a] = step125(scopeScale(el, i, S ? INST.trace(S, scopeSpan(el, ch), 240) : null), d); break; }
      case 'span': el.span = +(step125(scopeSpan(el, scopeCh(el)) / 10, d) * 10).toPrecision(3); break;
      case 'v1off': case 'v2off': { const i = +a[1] - 1, ch = scopeCh(el), S = ch[i]; el[a] = +((el[a] || 0) + d * scopeScale(el, i, S ? INST.trace(S, scopeSpan(el, ch), 240) : null)).toPrecision(6); break; }
      case 'auto': el.v1div = el.v2div = el.span = el.v1off = el.v2off = 0; break;
      // DEFAULT: every setting back to a new scope's, its screen running, no menu open
      case 'default': for (const [k0, , d0] of ELEC_KINDS[el.kind].params) el[k0] = d0; heldOf.delete(el.id); scopeMenuOf.delete(el.id); break;
      // 50%: the trigger level at the middle of its source's swing
      case 'half': { const S = scopeTrigS(el, scopeCh(el)); if (S) { const hi = INST.measureOne('max', S), lo = INST.measureOne('min', S); el.tlev = +((hi.v + lo.v) / 2).toPrecision(4); } break; }
      case 'roll': el.mode = el.mode === 'roll' ? 'normal' : 'roll'; break;
      case 'ref': el.ref = (el.ref || 0) + 10 * d; break;
      // an analyser's tuning knob: the setting picked beside its screen, a step at a time
      case 'tune': {
        const p = sigSel(el);
        if (p === 'ref') el.ref = (el.ref || 0) + 10 * d;
        else if (p === 'rbw') el.rbw = step125(el.rbw, d);
        else if (p === 'fmin' || p === 'fmax') el[p] = step125(fieldNow(el, p), d);
        else if (p === 'span') setField(el, 'span', step125(fieldNow(el, 'span'), d));
        else if (p === 'ctr') setField(el, 'ctr', fieldNow(el, 'ctr') + d * fieldNow(el, 'span') / 10);
        break;
      }
      case 'rbw': case 'res': el.rbw = step125(el.rbw, d); break;
      case 'dbdiv': { const L = [1, 2, 5, 10, 20]; el.dbdiv = L[(L.indexOf(el.dbdiv) + 1) % L.length]; break; }
      case 'scale': el.scale = el.scale === 'linear' ? 'log' : 'linear'; break;
      case 'autospan': if (el.type === 'fcomp') el.wmin = el.wmax = 0; else { el.fmin = el.fmax = 0; el.dbdiv = 0; } break;
      case 'tau': el.tau = step13(el.tau, d); break;
      case 'slope': el.slope = (Math.round(el.slope) % 4) + 1; break;
      case 'phase': el.phase = wrap180((el.phase || 0) + (C.fine ? 5 * d : d)); break;
      case 'autophase': { const R = solve().lock.get(el.id); if (R && R.ok) el.phase = wrap180((el.phase || 0) + R.theta); break; }
      case 'harm': el.harm = Math.max(1, Math.round(el.harm || 1) + d); break;
      case 'adj': {
        const p = sigSel(el);
        if (p === 'f') el.f = step125(el.f, d);
        else if (p === 'phase') el.phase = wrap180((el.phase || 0) + 15 * d);
        else if (p === 'duty') el.duty = Math.max(5, Math.min(95, (el.duty || 50) + 5 * d));
        else if (p === 'nbw' || p === 'mfreq' || p === 'mdev') el[p] = step125(el[p] || 1, d);
        else if (p === 'mdepth') el.mdepth = Math.max(0, Math.min(120, (el.mdepth || 0) + 5 * d));
        else el[p] = +((el[p] || 0) + 0.1 * d).toFixed(3);
        if (p === 'amp') el.amp = Math.max(0, el.amp);
        break;
      }
      case 'wave': el.wave = C.wave; break;
      case 'volt': el.v = Math.max(-30, Math.min(30, +((el.v || 0) + 0.1 * d).toFixed(3))); break;
      case 'psd': el.psd = step125(el.psd, d); break;
      case 'bw': el.bw = Math.min(1e8, Math.max(1e4, el.bw * Math.pow(10, d))); break;
      case 'g0': { const kk = el.mode === 'apc' ? 'pset' : el.mode === 'agc' ? 'gset' : 'g0'; el[kk] = kk === 'pset' ? +((el[kk] || 0) + d).toFixed(2) : Math.max(0, (el[kk] || 0) + d); break; }
      case 'lpower': if (sigSel(el) === 'wavelength') el.wavelength = +(el.wavelength + 0.1 * d).toFixed(3); else el.power = step125(el.power, d); break;
    }
    changed(true);
  }
  // a gentle click as a key goes down (and a softer one as it comes up): a few milliseconds of noise through a band-pass
  let clickCtx = null;
  function clickSound(soft) {
    try {
      const A = clickCtx || (clickCtx = new (window.AudioContext || window.webkitAudioContext)());
      if (A.state === 'suspended') A.resume();
      const n = Math.round(A.sampleRate * 0.012), b = A.createBuffer(1, n, A.sampleRate), dd = b.getChannelData(0);
      for (let i = 0; i < n; i++) dd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (A.sampleRate * 0.0012));
      const s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain();
      s.buffer = b; f.type = 'bandpass'; f.frequency.value = soft ? 2400 : 3400; f.Q.value = 0.9; g.gain.value = soft ? 0.05 : 0.14;
      s.connect(f); f.connect(g); g.connect(A.destination); s.start();
    } catch (err) { /* no sound here: the press still counts */ }
  }
  function instrPanel(el, ports) {
    const n = (v, d) => (isFinite(v) ? +v : d), L = { band: 0.5, screens: [], keys: [], knobs: [], posts: [], leds: [], text: [], cells: [], slides: [], strip: null };
    const key = (x, y, w, h, color, t, o) => L.keys.push(Object.assign({ x, y, w, h, color: color === undefined ? KEY.light : color, t }, o));
    const keys = (x0, x1, y, w, h, list, color, o) => list.forEach((t, i) => key(x0 + (i + 0.5) * (x1 - x0) / list.length, y, w, h, typeof color === 'function' ? color(t, i) : color, t, typeof o === 'function' ? o(t, i) : o));
    // keys in a grid of engraved cells; color(label, i) picks each key's
    const pad = (x0, y0, x1, y1, cols, labels, color, o) => {
      const rows = Math.ceil(labels.length / cols), cw = (x1 - x0) / cols, ch = (y1 - y0) / rows;
      L.cells.push({ x0, y0, x1, y1, cols, rows });
      labels.forEach((t, i) => { const r = Math.floor(i / cols), cI = i % cols; key(x0 + (cI + 0.5) * cw, y0 + (r + 0.55) * ch, cw * 0.66, ch * 0.5, typeof color === 'function' ? color(t, i) : color, t, typeof o === 'function' ? o(t, i) : o); });
    };
    const knob = (x, y, r, o) => L.knobs.push(Object.assign({ x, y, r }, o));
    const led = (x, y, color, on, t) => L.leds.push({ x, y, color, on, t });
    const text = (x, y, t, o) => L.text.push(Object.assign({ x, y, t }, o));
    const screen = (x, y, w, h, kind, o) => L.screens.push(Object.assign({ x, y, w, h, kind }, o));
    // the strip across the top of the silver panel: the POWER switch, on unless switched off (el.off)
    const strip = (x0, x1) => { L.strip = { x0, x1 }; L.slides.push({ x: (x0 + x1) / 2, y: L.band + 0.078, t: 'POWER', a: 'ON', b: 'OFF', on: !el.off, act: 'power' }); };
    const digits = (t) => /^[0-9.−+\/×]+$/.test(t) ? KEY.dark : t === 'DEL' || t === 'AC' ? KEY.orange : t === 'EXE' || t === 'ENTER' ? KEY.grey : KEY.light;
    // a keypad: its digits, point and sign type a value, DEL takes back a figure, a unit key (or EXE, ENTER) takes it in
    const keypad = (x0, y0, x1, y1, labels, units) => pad(x0, y0, x1, y1, 4, labels, digits, t => /^[0-9]$/.test(t) ? { act: 'digit', p: t } : t === '.' ? { act: 'digit', p: '.' }
      : t === '−' ? { act: 'digit', p: '-' } : t === 'DEL' ? { act: 'del' } : { act: 'unit', mult: units[t] });
    // the setting picked, as the screen shows it: what is typed so far, or its value
    const entry = entryOf.get(el.id), sel = sigSel(el), F = FIELDS[el.kind];
    const active = () => F && F[sel] ? F[sel][0] + ' ' + (entry !== undefined ? entry.replace('-', '−') + '_' : fieldText(el, sel)) : '';
    const on = !el.off, k = el.type + ':' + el.kind;
    L.on = on;
    // (only what does something is on a front: each key, knob and switch has its act, instrAct; nothing is printed or
    // fitted that does nothing. Its screens show what it measures, or its settings where those are what it shows.)
    switch (k) {
      case 'elec:scope': {
        // laid out as a bench scope is: its screen with five softkeys under it for its menus and the ADJUST knob and SELECT
        // key beside them; a row of keys over the controls (its menus, then DEFAULT, AUTO, RUN/STOP, SINGLE); the controls
        // in engraved fields (vertical, its two channels with their math between them; horizontal; trigger); along the
        // silver strip POWER, its USB socket, the probe compensation output and its inputs, each channel's under its column.
        // A key's name is printed on it: what it sets shows on the screen or by a light
        L.band = 0.7;
        // (RUN/STOP or SINGLE: stopped, the screen holds what it showed)
        const held = heldOf.get(el.id), D = on ? held || scopeShows(el) : null, C1 = 0.57, CM = 0.6475, C2 = 0.725, CH = 0.83, CT = 0.94, KW = 0.058, KH = 0.055;
        const mName = on ? scopeMenuOf.get(el.id) : null, M = mName ? scopeMenu(el, mName) : null, SX = 0.035, SW = 0.39, AX = 0.4775;
        screen(SX, 0.1, SW, 0.46, 'dso', { off: !on, traces: D ? D.traces : [], bands: D ? D.bands : [], upto: D && D.upto, xy: D && D.xy, curs: D && D.curs, top: D ? D.top : [], ends: true, meas: D ? D.meas : [],
          bottom: D ? [D.bottom[0], (held ? 'STOP ' : '') + D.bottom[1]] : [], menu: M ? { title: M.title, items: M.items.map(q => [q.t, q.v]) } : null });
        // (the softkeys, under where the screen draws their names; the ADJUST knob and, under it, SELECT, which takes what it
        // turns to, at the top of the gap between the screen and the controls)
        for (let i = 0; i < 5; i++) key(SX + SW * (0.04 + 0.92 * (i + 0.5) / 5), 0.63, 0.05, 0.045, KEY.grey, '', { act: 'soft', p: i });
        knob(AX, 0.22, 0.048, { t: 'ADJUST', act: 'mpk' }); key(AX, 0.35, 0.05, 0.045, KEY.dark, 'SELECT', { act: 'msel' });
        // the row over the controls: its menus, then what acts on the whole scope
        [['MEASURE', 'meas'], ['ACQUIRE', 'acq'], ['CURSOR', 'cur'], ['DISPLAY', 'disp'], ['SAVE', 'save']].forEach(([t, m], i) => key(0.555 + i * 0.0475, 0.065, 0.043, KH, KEY.light, t, { act: 'menu', p: m, fs: 0.022 }));
        key(0.81, 0.065, 0.043, KH, KEY.light, 'DEFAULT', { act: 'default', fs: 0.022 }); key(0.8575, 0.065, 0.043, KH, KEY.orange, 'AUTO', { act: 'auto', fs: 0.022 });
        key(0.905, 0.065, 0.043, KH, held ? KEY.red : KEY.green, 'RUN/STOP', { act: 'run', fs: 0.022 }); key(0.9525, 0.065, 0.043, KH, KEY.light, 'SINGLE', { act: 'single', fs: 0.022 });
        // (each group in its own engraved field, its name at its head)
        for (const [x0, x1, t] of [[0.53, 0.765, 'VERTICAL'], [0.78, 0.88, 'HORIZONTAL'], [0.895, 0.985, 'TRIGGER']]) { L.cells.push({ x0, y0: 0.13, x1, y1: 0.655, cols: 1, rows: 1 }); text((x0 + x1) / 2, 0.165, t, { size: 0.03 }); }
        // vertical: each channel's VOLTS/DIV, its key (lit while the channel is shown), its POSITION; between them MATH, its
        // light on while a math trace is
        knob(C1, 0.315, 0.055, { ring: '#e9b92c', t: 'VOLTS/DIV', act: 'v1div', ang: knobAng(el.v1div) });
        knob(C2, 0.315, 0.055, { ring: '#3fbfe0', t: 'VOLTS/DIV', act: 'v2div', ang: knobAng(el.v2div) });
        [1, 2].forEach(i => key(i === 1 ? C1 : C2, 0.44, KW, KH, on && el['s' + i] !== 'off' ? (i === 1 ? KEY.yellow : KEY.cyan) : KEY.dim, 'CH' + i, { act: 'chkey', p: i }));
        key(CM, 0.44, KW * 0.9, KH, KEY.light, 'MATH', { act: 'menu', p: 'math' }); led(CM, 0.385, '#3dd36a', on && !!el.math && el.math !== 'off', '');
        knob(C1, 0.575, 0.03, { t: 'POSITION', act: 'v1off', ang: el.v1off * 0.4 }); knob(C2, 0.575, 0.03, { t: 'POSITION', act: 'v2off', ang: el.v2off * 0.4 });
        // horizontal: TIME/DIV, ROLL, and its POSITION (the trace's start after the trigger)
        knob(CH, 0.32, 0.065, { t: 'TIME/DIV', act: 'span', ang: knobAng(el.span) });
        key(CH, 0.44, KW, KH, KEY.light, 'ROLL', { act: 'roll' }); led(CH + KW / 2 + 0.008, 0.44, '#3dd36a', on && el.mode === 'roll', '');
        knob(CH, 0.575, 0.03, { t: 'POSITION', act: 'hpos', ang: Math.max(-2.4, Math.min(2.4, n(el.hpos, 0) / (scopeSpan(el, scopeCh(el)) / 10) * 0.4)) });
        // trigger: its LEVEL, its MENU (mode, source, slope), and 50% (the level at the middle of its source's swing)
        knob(CT, 0.315, 0.05, { t: 'LEVEL', act: 'tlev', ang: Math.max(-2.4, Math.min(2.4, n(el.tlev, 0) * 0.6)) });
        key(CT, 0.44, KW, KH, KEY.light, 'MENU', { act: 'menu', p: 'trig' });
        key(CT, 0.56, KW, KH, KEY.light, '50%', { act: 'half' });
        // the silver strip: POWER, the USB socket SAVE writes to, the probe compensation output's square, and the inputs
        strip(0.04, 0.2);
        L.usb = { x: 0.25, y: 0.84 }; text(0.25, 0.77, 'USB', { size: 0.03 });
        text(0.38, 0.955, '1 kHz  3 V', { size: 0.026 });
        break;
      }
      case 'elec:spec': case 'fcomp:osa': {
        // laid out as the scope is: its screen with five softkeys under it for the menus its keys beside it open; PRESET
        // and AUTO over its controls; a DATA ENTRY field with the keypad and the knob that set what a menu picked
        const osa = k === 'fcomp:osa', SX = 0.035, SW = 0.42;
        L.band = 0.62;
        const D = on ? (osa ? osaShows(el) : specShows(el)) : null, mName = on ? scopeMenuOf.get(el.id) : null, M = frontMenu(el, mName);
        screen(SX, 0.1, SW, 0.4, osa ? 'osa' : 'spec', { off: !on, curve: D ? D.curve : null, top: D ? D.top : [], bottom: D ? D.bottom : [], mkr: D && D.mkr, note: on ? active() : '',
          menu: M ? { title: M.title, items: M.items.map(q => [q.t, q.v]) } : null });
        for (let i = 0; i < 5; i++) key(SX + SW * (0.04 + 0.92 * (i + 0.5) / 5), 0.56, 0.05, 0.045, KEY.grey, '', { act: 'soft', p: i });
        // (its menus' keys, each lit while its menu is open)
        L.cells.push({ x0: 0.49, y0: 0.13, x1: 0.615, y1: 0.58, cols: 1, rows: 1 }); text(0.5525, 0.165, 'MENU', { size: 0.03 });
        (osa ? [['CENTER', 'freq'], ['LEVEL', 'ampt'], ['RES', 'bw'], ['MARKER', 'mkr']] : [['FREQ', 'freq'], ['AMPTD', 'ampt'], ['BW', 'bw'], ['MARKER', 'mkr']])
          .forEach(([t, m], i) => { const y = 0.25 + i * 0.095; key(0.545, y, 0.06, 0.06, KEY.light, t, { act: 'menu', p: m, fs: t.length > 6 ? 0.02 : 0.026 }); led(0.592, y, '#3dd36a', on && mName === m, ''); });
        key(0.905, 0.065, 0.05, 0.055, KEY.orange, 'AUTO', { act: 'autospan', fs: 0.024 }); key(0.96, 0.065, 0.05, 0.055, KEY.red, 'PRESET', { act: 'preset', fs: 0.022 });
        L.cells.push({ x0: 0.63, y0: 0.13, x1: 0.985, y1: 0.58, cols: 1, rows: 1 }); text(0.8075, 0.165, 'DATA ENTRY', { size: 0.03 });
        keypad(0.645, 0.2, 0.82, 0.57, osa ? ['7', '8', '9', 'DEL', '4', '5', '6', 'pm', '1', '2', '3', 'nm', '0', '.', '−', 'ENTER'] : ['7', '8', '9', 'DEL', '4', '5', '6', 'MHz', '1', '2', '3', 'kHz', '0', '.', '−', 'ENTER'],
          osa ? { pm: 1e-3, nm: 1, ENTER: 1 } : { MHz: 1e6, kHz: 1e3, ENTER: 1 });
        knob(0.905, 0.4, 0.085, { dimple: true, t: 'ADJUST', act: 'tune', ang: (el.ref || 0) / 10 * 0.5 });
        strip(0.04, 0.4);
        // (its input overloaded: its mixer driven past its rating)
        if (!osa) led(0.84, 0.055, '#e33', on && !!(D && D.over), 'OVLD');
        break;
      }
      case 'elec:lockin': {
        // its three displays, each with the settings that go with it beside its name (X its sensitivity, Y its time
        // constant, the reference its phase and harmonic); beside them its controls in engraved fields, SENSITIVITY,
        // TIME CONSTANT and PHASE; under them its input's and reference's cells. Nothing printed changes: a setting shows
        // on a display or by a light
        L.band = 0.5;
        const R = on ? lockShows(el) : null, tau = n(el.tau, 0.1), sl = { 1: 6, 2: 12, 3: 18, 4: 24 }[n(el.slope, 2)] || 12, sens = n(el.sens, 0);
        const subs = ['SENS ' + (sens > 0 ? ELEC.fmtSig(sens, R && R.unit || (el.input && el.input[0] === 'i' ? 'A' : 'V')).replace(/\s+/g, '') : 'DIRECT'),
          'TC ' + fmtS(tau).replace(/\s+/g, '') + ' ' + sl + 'dB', (+n(el.phase, 0).toFixed(1)) + '° ×' + Math.round(n(el.harm, 1))];
        [['CH1  X', R ? R.X : ''], ['CH2  Y', R ? R.Y : ''], ['REF ' + (el.refsrc === 'int' ? 'INT' : 'EXT'), R ? R.f : '']]
          .forEach(([hd, v], i) => screen(0.03 + i * 0.155, 0.14, 0.14, 0.26, 'lcd', { off: !on, head: hd, sub: subs[i], lines: [v], bar: R && i < 2 ? R.bars[i] : 0 }));
        const field = (x0, x1, t) => { L.cells.push({ x0, y0: 0.1, x1, y1: 0.46, cols: 1, rows: 1 }); text((x0 + x1) / 2, 0.135, t, { size: 0.03 }); };
        field(0.5, 0.615, 'SENSITIVITY'); field(0.625, 0.74, 'TIME CONSTANT'); field(0.75, 0.985, 'PHASE');
        key(0.53, 0.24, 0.035, 0.08, KEY.dark, '▼', { act: 'sens', dir: -1 }); key(0.585, 0.24, 0.035, 0.08, KEY.dark, '▲', { act: 'sens', dir: 1 });
        key(0.5575, 0.37, 0.07, 0.07, KEY.orange, 'AUTO GAIN', { act: 'autogain' });
        key(0.655, 0.24, 0.035, 0.08, KEY.dark, '▼', { act: 'tau', dir: -1 }); key(0.71, 0.24, 0.035, 0.08, KEY.dark, '▲', { act: 'tau', dir: 1 });
        key(0.6825, 0.37, 0.06, 0.07, KEY.light, 'SLOPE', { act: 'slope' });
        key(0.78, 0.24, 0.035, 0.08, KEY.light, '+90', { act: 'phase', dir: 90 }); key(0.83, 0.24, 0.035, 0.08, KEY.light, '−90', { act: 'phase', dir: -90 });
        key(0.805, 0.37, 0.06, 0.07, KEY.orange, 'AUTO', { act: 'autophase' });
        knob(0.92, 0.3, 0.085, { dimple: true, t: 'ADJUST', act: 'phase', fine: true, ang: n(el.phase, 0) * deg });
        strip(0.03, 0.3);
        led(0.4, 0.585, '#e33', on && !!(R && R.over), 'OVERLOAD');
        // its input's cells: coupling; the input (A, A − B, a current at 1 MΩ or 100 MΩ); the reference, external or its own
        // oscillator; that oscillator's frequency; the harmonic it detects. Each choice's light over its key
        const cell = (x0, w, head, list, cur, act0) => {
          L.cells.push({ x0, y0: 0.66, x1: x0 + w, y1: 0.97, cols: list.length, rows: 1 }); text(x0 + w / 2, 0.695, head, { size: 0.032 });
          list.forEach(([v, t], i) => { const cx = x0 + (i + 0.5) * w / list.length; key(cx, 0.88, Math.min(0.036, 0.75 * w / list.length), 0.08, KEY.light, t, { act: act0, p: v }); if (cur !== undefined) led(cx, 0.775, '#e33', on && cur === v, ''); });
        };
        cell(0.03, 0.08, 'COUPLE', [['ac', 'AC'], ['dc', 'DC']], el.couple || 'dc', 'couple');
        cell(0.12, 0.18, 'INPUT', [['a', 'A'], ['amb', 'A−B'], ['i6', 'I 1M'], ['i8', 'I 100M']], el.input || 'a', 'input');
        cell(0.31, 0.08, 'REF', [['ext', 'EXT'], ['int', 'INT']], el.refsrc || 'ext', 'refsrc');
        L.cells.push({ x0: 0.4, y0: 0.66, x1: 0.48, y1: 0.97, cols: 2, rows: 1 }); text(0.44, 0.695, 'FREQ', { size: 0.032 });
        key(0.42, 0.88, 0.03, 0.08, KEY.dark, '▼', { act: 'fint', dir: -1 }); key(0.46, 0.88, 0.03, 0.08, KEY.dark, '▲', { act: 'fint', dir: 1 });
        L.cells.push({ x0: 0.49, y0: 0.66, x1: 0.57, y1: 0.97, cols: 2, rows: 1 }); text(0.53, 0.695, 'HARMONIC', { size: 0.03 });
        key(0.51, 0.88, 0.03, 0.08, KEY.dark, '▼', { act: 'harm', dir: -1 }); key(0.55, 0.88, 0.03, 0.08, KEY.dark, '▲', { act: 'harm', dir: 1 });
        break;
      }
      case 'elec:sig': {
        L.band = 0.55;
        const wave = el.wave || 'sine', noiseW = wave === 'noise', mod = el.modn || 'off';
        const thirds = ['offset', 'phase', 'duty', 'nbw', 'mfreq', 'mdepth', 'mdev'], third = thirds.includes(sel) ? sel : 'offset', mk = sel === 'f' ? 0 : sel === 'amp' ? 1 : 2;
        const lines = ['FREQ ' + fmtHz(n(el.f, 1000)), 'AMPL ' + +(2 * n(el.amp, 1)).toPrecision(4) + ' Vpp', F[third][0] + ' ' + fieldText(el, third)];
        if (entry !== undefined) lines[mk] = active();
        const tag = [mod !== 'off' ? mod.toUpperCase() : '', el.out === 'off' ? 'OUT OFF' : ''].filter(Boolean).join(' ');
        screen(0.03, 0.08, 0.38, 0.31, 'tft', { off: !on, wave, lines, mark: mk, tag });
        // the keys beside its screen pick what its keypad and knob set (BW the noise's bandwidth)
        ['f', 'amp', 'offset', 'phase', 'duty', 'nbw'].forEach((p, i) => key(0.465, 0.09 + i * 0.075, 0.045, 0.05, KEY.light, F[p][0], { act: 'sel', p }));
        keypad(0.51, 0.06, 0.75, 0.53, ['7', '8', '9', 'DEL', '4', '5', '6', 'M', '1', '2', '3', 'k', '0', '.', '−', 'EXE'], { M: 1e6, k: 1e3, EXE: 1 });
        knob(0.87, 0.24, 0.12, { dimple: true, t: 'ADJUST', act: 'adj', ang: sigAng(el, sel) }); key(0.83, 0.46, 0.04, 0.06, KEY.dark, '◀', { act: 'adj', dir: -1 }); key(0.91, 0.46, 0.04, 0.06, KEY.dark, '▶', { act: 'adj', dir: 1 });
        strip(0.03, 0.36);
        // its waveform's keys and its modulation's in engraved cells, each named at its head, a light over each choice
        L.cells.push({ x0: 0.03, y0: 0.66, x1: 0.41, y1: 0.97, cols: 5, rows: 1 }); text(0.22, 0.69, 'WAVEFORM', { size: 0.03 });
        ['sine', 'square', 'triangle', 'pulse', 'noise'].forEach((w, i) => { const x = 0.03 + (i + 0.5) * 0.076; key(x, 0.88, 0.05, 0.08, KEY.light, null, { icon: w, act: 'wave', wave: w }); led(x, 0.77, '#e33', on && w === wave, ''); });
        // its modulation: MOD (off, AM, FM in turn), and the keys that pick its frequency and its depth or deviation for the keypad
        L.cells.push({ x0: 0.43, y0: 0.66, x1: 0.67, y1: 0.97, cols: 3, rows: 1 }); text(0.55, 0.69, 'MODULATION', { size: 0.03 });
        [['MOD', { act: 'modn' }], ['M FREQ', { act: 'sel', p: 'mfreq' }], ['DEPTH/DEV', { act: 'sel', p: mod === 'fm' ? 'mdev' : 'mdepth' }]]
          .forEach(([t, o], i) => { const x = 0.43 + (i + 0.5) * 0.08; key(x, 0.88, 0.055, 0.08, i ? KEY.light : KEY.grey, t, o); if (!i) led(x, 0.77, '#3dd36a', on && mod !== 'off', ''); });
        // OUTPUT and SYNC keys over their connectors, lit while on
        ports.forEach(p => { const sy = /sync/.test(p.name || ''), kk = sy ? 'outsync' : 'out', y = p.fy - 0.2; key(p.fx, y, 0.055, 0.065, KEY.light, sy ? 'SYNC' : 'OUTPUT', { act: 'out', p: kk }); led(p.fx + 0.04, y, '#3dd36a', on && el[kk] !== 'off', ''); });
        break;
      }
      case 'elec:dc': {
        L.band = 0.5;
        screen(0.05, 0.1, 0.5, 0.3, 'seg', { off: !on, digits: n(el.v, 1).toFixed(3), unit: 'V' });
        led(0.66, 0.16, '#3dd36a', on && el.out !== 'off', 'CV'); led(0.79, 0.16, '#3dd36a', on && el.out !== 'off', 'OUTPUT');
        key(0.79, 0.33, 0.07, 0.08, KEY.light, 'ON/OFF', { act: 'out' });
        text(0.91, 0.24, '0 – 30 V', { size: 0.045 });
        strip(0.03, 0.5);
        knob(0.16, 0.81, 0.11, { t: 'VOLTAGE', ticks: 11, act: 'volt', ang: n(el.v, 1) * 0.1 });
        const fx = (ports[0] || { fx: 0.88 }).fx;
        L.posts.push({ x: fx - 0.09, color: 0x1a1a1c, t: '−' }, { x: fx - 0.18, color: 0x2f9a55, t: 'GND' });
        L.postT = [{ x: fx, t: '+' }];
        break;
      }
      case 'elec:noise': {
        L.band = 0.5;
        const psd = n(el.psd, 100);
        screen(0.05, 0.1, 0.38, 0.3, 'lcd', { off: !on, lines: [+psd.toPrecision(3) + ' nV/√Hz', 'BW ' + fmtHz(n(el.bw, 1e6))] });
        screen(0.5, 0.08, 0.2, 0.34, 'meter', { off: !on, v: on ? Math.max(0, Math.min(1, 0.2 + 0.2 * Math.log10(Math.max(1, psd * Math.sqrt(n(el.bw, 1e6)) * 1e-3)))) : 0 });
        led(0.8, 0.18, '#3dd36a', on && el.out !== 'off', 'OUTPUT');
        key(0.8, 0.34, 0.07, 0.08, KEY.light, 'ON/OFF', { act: 'out' });
        strip(0.03, 0.5);
        knob(0.16, 0.81, 0.12, { t: 'LEVEL', ticks: 11, act: 'psd', ang: knobAng(psd) });
        knob(0.4, 0.81, 0.1, { t: 'BANDWIDTH', ticks: 5, marks: ['10k', '100k', '1M', '10M', '100M'], act: 'bw', ang: Math.PI * (-0.75 + 1.5 * Math.max(0, Math.min(4, Math.log10(n(el.bw, 1e6)) - 4)) / 4) });
        break;
      }
      case 'fcomp:laser': case 'fcomp:amp': {
        const amp = k === 'fcomp:amp', live = on && fcLive(el);
        L.band = 0.5;
        const md = el.mode || 'acc', held = md === 'apc' ? 'POUT ' + +n(el.pset, 10).toPrecision(3) + ' dBm' : md === 'agc' ? 'GAIN ' + +n(el.gset, 15).toPrecision(3) + ' dB' : 'G0 ' + +n(el.g0, 20).toPrecision(3) + ' dB';
        screen(0.05, 0.1, amp ? 0.27 : 0.34, 0.24, 'lcd', { off: !on, lines: amp ? [md.toUpperCase() + ' ' + held.split(' ')[0], held.split(' ').slice(1).join(' ')] : [n(el.wavelength, 1550).toFixed(2) + ' nm', +n(el.power, 1).toPrecision(3) + ' mW'] });
        const lx = amp ? 0.4 : 0.48;
        // (an amplifier's: pumped; light at its input; its alarm, pumped with its input lost, under a typical -30 dBm)
        const sig = amp && on ? ampInput(el) >= AMP_LOS_MW : false;
        (amp ? [['PUMP', '#3dd36a', live], ['SIGNAL', '#3dd36a', sig], ['ALARM', '#e33', live && !sig]] : [['POWER', '#3dd36a', on], ['EMISSION', '#f2a531', live]]).forEach(([t, c0, lit], i) => led(lx + i * 0.1, 0.22, c0, lit, t));
        L.laserSign = { x: amp ? 0.9 : 0.86, y: 0.24 };
        strip(0.03, 0.3);
        // its interlock: the key, then ENABLE
        knob(0.08, 0.82, 0.06, { keyswitch: true, t: 'KEY', act: 'key', ang: el.keyOff ? 0 : Math.PI / 2 });
        knob(0.19, 0.82, 0.075, { button: KEY.green, t: 'ENABLE', act: 'enable' });
        if (amp) {
          // its control, ACC, APC or AGC, each with its light; the knob sets what that one holds
          pad(0.27, 0.68, 0.51, 0.98, 3, ['ACC', 'APC', 'AGC'], KEY.light, t => ({ act: 'amode', p: t.toLowerCase() }));
          ['acc', 'apc', 'agc'].forEach((p, i) => led(0.27 + (i + 0.5) * 0.08, 0.715, '#3dd36a', on && md === p, ''));
          knob(0.6, 0.82, 0.1, { t: 'ADJUST', ticks: 11, act: 'g0', ang: (md === 'apc' ? n(el.pset, 10) : md === 'agc' ? n(el.gset, 15) : n(el.g0, 20)) * 0.05 });
        }
        else {
          pad(0.27, 0.68, 0.43, 0.98, 2, ['λ', 'P'], KEY.light, t => ({ act: 'sel', p: t === 'λ' ? 'wavelength' : 'power' }));
          ['wavelength', 'power'].forEach((p, i) => led(0.27 + (i + 0.5) * 0.08, 0.715, '#3dd36a', on && sel === p, ''));
          knob(0.52, 0.82, 0.1, { t: 'ADJUST', ticks: 11, act: 'lpower', ang: sel === 'wavelength' ? (n(el.wavelength, 1550) % 10) * 0.5 - 2.5 : knobAng(n(el.power, 1)) });
        }
        break;
      }
      default: {
        L.band = 0.52;
        screen(0.06, 0.08, 0.5, 0.34, 'lcd', { off: !on, lines: [''] });
        strip(0.03, 0.3);
      }
    }
    return L;
  }
  // a seven-segment figure, as an LCD's: each digit's dark segments over its faint unlit ones, right-aligned at xr
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' };
  function seg7(c, s, xr, y, hh, on, off) {
    const w = hh * 0.55, t = hh * 0.12, gap = hh * 0.2, chars = [...s].filter(ch => ch !== '.'), dots = new Set();
    [...s].reduce((i, ch) => { if (ch === '.') { dots.add(i - 1); return i; } return i + 1; }, 0);
    const seg = (x0, ch, i) => {
      const P = { a: [x0, y, w, t], d: [x0, y + hh - t, w, t], g: [x0, y + (hh - t) / 2, w, t], f: [x0, y, t, hh / 2], b: [x0 + w - t, y, t, hh / 2], e: [x0, y + hh / 2, t, hh / 2], c: [x0 + w - t, y + hh / 2, t, hh / 2] };
      for (const sname of 'abcdefg') { c.fillStyle = SEG[ch] && SEG[ch].includes(sname) ? on : off; const [a, b, cw, chh] = P[sname]; c.fillRect(a + 1, b + 1, cw - 2, chh - 2); }
      c.fillStyle = dots.has(i) ? on : off; c.fillRect(x0 + w + t * 0.4, y + hh - t, t, t);
    };
    chars.forEach((ch, i) => seg(xr - (chars.length - i) * (w + gap), ch, i));
  }
  const waveAt = (w, t, i) => w === 'sine' ? Math.sin(t * 2 * Math.PI) : w === 'square' ? (t < 0.5 ? 1 : -1) : w === 'triangle' ? 1 - 4 * Math.abs(t - 0.5) : w === 'pulse' ? (t > 0.2 && t < 0.35 ? 1 : -1) : w === 'noise' ? 2 * hashN(i) - 1 : Math.sin(t * 6) * (1 - t);
  function waveIcon(c, w, x, y, ww, hh) {
    c.beginPath();
    for (let i = 0; i <= 40; i++) { const t = i / 40, px = x + t * ww, py = y + hh / 2 - waveAt(w, t, i) * hh / 2; i ? c.lineTo(px, py) : c.moveTo(px, py); }
    c.stroke();
  }
  function laserSign(c, x, y, s) {
    c.save(); c.translate(x, y);
    c.fillStyle = '#f5c518'; c.strokeStyle = '#111'; c.lineWidth = s * 0.06; c.beginPath(); c.moveTo(0, -s * 0.55); c.lineTo(s * 0.55, s * 0.4); c.lineTo(-s * 0.55, s * 0.4); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#111'; c.beginPath(); c.arc(0, s * 0.08, s * 0.07, 0, 2 * Math.PI); c.fill(); c.lineWidth = s * 0.03;
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.beginPath(); c.moveTo(Math.cos(a) * s * 0.1, s * 0.08 + Math.sin(a) * s * 0.1); c.lineTo(Math.cos(a) * s * (i % 2 ? 0.17 : 0.24), s * 0.08 + Math.sin(a) * s * (i % 2 ? 0.17 : 0.24)); c.stroke(); }
    c.beginPath(); c.moveTo(0, s * 0.08); c.lineTo(s * 0.32, s * 0.08); c.stroke();
    c.restore();
  }
  const rrect = (c, x, y, w, hh, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + hh, r); c.arcTo(x + w, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
  // a screen inside its light frame: grey-green glass, what it shows in dark dot-matrix ink (px)
  function drawInstrScreen(c, S, X, Y, Wp, Hp) {
    const fr = Hp * 0.07;
    c.fillStyle = '#a9acb0'; rrect(c, X - fr, Y - fr, Wp + 2 * fr, Hp + 2 * fr, fr * 0.6); c.fill();
    c.fillStyle = '#34363a'; c.fillRect(X - 2, Y - 2, Wp + 4, Hp + 4);
    // switched off: the dark glass, a faint sheen across it
    if (S.off) {
      const g0 = c.createLinearGradient(X, Y, X + Wp, Y + Hp); g0.addColorStop(0, '#2a2e2c'); g0.addColorStop(0.45, '#1d201f'); g0.addColorStop(1, '#171918'); c.fillStyle = g0; c.fillRect(X, Y, Wp, Hp);
      return;
    }
    if (S.kind === 'meter') {
      c.fillStyle = '#efe9d8'; c.fillRect(X, Y, Wp, Hp);
      const cx = X + Wp / 2, cy = Y + Hp * 0.92, R = Math.min(Wp * 0.42, Hp * 0.72), lw = Math.max(1.5, Hp / 90);
      c.strokeStyle = '#2a2a2a'; c.lineWidth = lw; c.beginPath(); c.arc(cx, cy, R, -Math.PI * 0.8, -Math.PI * 0.2); c.stroke();
      for (let i = 0; i <= 10; i++) { const a = -Math.PI * 0.8 + i * Math.PI * 0.06, r2 = i % 5 ? R * 0.92 : R * 0.86; c.beginPath(); c.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); c.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); c.stroke(); }
      c.strokeStyle = '#c33'; c.beginPath(); c.arc(cx, cy, R, -Math.PI * 0.32, -Math.PI * 0.2); c.stroke();
      const a = -Math.PI * 0.8 + S.v * Math.PI * 0.6; c.strokeStyle = '#111'; c.lineWidth = lw * 0.8; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * R * 1.02, cy + Math.sin(a) * R * 1.02); c.stroke();
      c.fillStyle = '#2a2a2a'; c.font = '700 ' + Math.round(Hp * 0.12) + 'px Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('dB', cx, cy - R * 0.4); c.textAlign = 'left';
      return;
    }
    const g = c.createLinearGradient(X, Y, X + Wp, Y + Hp); g.addColorStop(0, '#aab39d'); g.addColorStop(1, '#9ca58f'); c.fillStyle = g; c.fillRect(X, Y, Wp, Hp);
    const font = px => { c.font = '700 ' + Math.round(px) + 'px "Courier New", monospace'; };
    const dot = Math.max(2, Math.round(Hp / 70));
    // a dot-matrix trace: a dot at every column, the run between columns filled, as an LCD draws a graph
    const plot = (f, x0, y0, w, h, alpha) => {
      c.fillStyle = LCD_INK; c.globalAlpha = alpha || 1; let prev = null;
      for (let x = 0; x <= w - dot; x += dot) {
        const t = x / w, y = Math.round((y0 + h * (1 - f(t, Math.round(x / dot)))) / dot) * dot;
        const lo = prev === null ? y : Math.min(prev, y), hi = prev === null ? y : Math.max(prev, y);
        for (let yy = lo; yy <= hi; yy += dot) c.fillRect(x0 + x, yy, dot - 1, dot - 1);
        prev = y;
      }
      c.globalAlpha = 1;
    };
    const axes = (x0, y0, w, h) => { c.fillStyle = LCD_INK; c.globalAlpha = 0.35; for (let i = 0; i <= 10; i++) for (let j = 0; j <= 8; j++) c.fillRect(x0 + i * w / 10, y0 + j * h / 8, dot - 1, dot - 1); for (let x = 0; x < w; x += dot * 3) c.fillRect(x0 + x, y0 + h / 2, dot - 1, dot - 1); for (let y = 0; y < h; y += dot * 3) c.fillRect(x0 + w / 2, y0 + y, dot - 1, dot - 1); c.globalAlpha = 1; };
    c.textBaseline = 'middle';
    if (S.kind === 'dso' || S.kind === 'spec' || S.kind === 'osa') {
      const gx = X + Wp * 0.04, gy = Y + Hp * 0.14, gw = Wp * 0.92, gh = Hp * 0.7;
      axes(gx, gy, gw, gh);
      // (what it measures: values 0 to 1 up the graticule, at even steps across it)
      const of = A => t => A[Math.min(A.length - 1, Math.round(t * (A.length - 1)))];
      // (XY: Ch2 up against Ch1 across, a dot at each of their samples)
      if (S.kind === 'dso' && S.xy) {
        const A = S.traces[0], B = S.traces[1]; c.fillStyle = LCD_INK;
        if (A && B) for (let k = 0; k < Math.min(A.length, B.length); k++) c.fillRect(Math.round((gx + A[k] * gw) / dot) * dot, Math.round((gy + gh * (1 - B[k])) / dot) * dot, dot - 1, dot - 1);
      }
      else if (S.kind === 'dso') S.traces.forEach((A, i) => {
        if (!A) return;
        // its band: the columns filled between the trace less and plus it, faintly
        const bd = (S.bands || [])[i] || 0;
        if (bd > 0.004) { c.fillStyle = LCD_INK; c.globalAlpha = i ? 0.22 : 0.35; for (let x = 0; x <= gw - dot; x += dot) { const v = of(A)(x / gw), y0 = gy + gh * (1 - Math.min(1, v + bd)), y1 = gy + gh * (1 - Math.max(0, v - bd)); for (let yy = Math.round(y0 / dot) * dot; yy <= y1; yy += dot * 2) c.fillRect(gx + x, yy, dot - 1, dot - 1); } c.globalAlpha = 1; }
        c.save(); if (S.upto != null) { c.beginPath(); c.rect(gx, gy, gw * S.upto + dot, gh); c.clip(); }
        plot(of(A), gx, gy, gw, gh, i ? 0.6 : 1); c.restore();
      });
      else if (S.curve) plot(of(S.curve), gx, gy, gw, gh);
      c.fillStyle = LCD_INK; font(Hp * 0.075);
      // (across the top evenly, or, S.ends, one at each end; a scope's measurements laid over the foot of its graticule)
      (S.top || []).forEach((t, i, a) => { c.textAlign = S.ends && i ? 'right' : 'left'; c.fillText(t, S.ends ? (i ? gx + gw : gx) : gx + i * gw / a.length, Y + Hp * 0.07); });
      // its cursors: dashed lines across or up the graticule, named A and B
      if (S.curs) {
        c.globalAlpha = 0.9; const lab = (t, x, y) => { c.textAlign = 'left'; c.fillText(t, x, y); };
        (S.curs.x || []).forEach((f, j) => { const x = Math.round((gx + f * gw) / dot) * dot; for (let y = gy; y < gy + gh; y += dot * 2) c.fillRect(x, y, dot - 1, dot - 1); lab('AB'[j], x + dot, gy + gh - Hp * 0.04); });
        (S.curs.y || []).forEach((f, j) => { const y = Math.round((gy + gh * (1 - f)) / dot) * dot; for (let x = gx; x < gx + gw; x += dot * 2) c.fillRect(x, y, dot - 1, dot - 1); lab('AB'[j], gx + gw - Hp * 0.06, y - Hp * 0.035); });
        c.globalAlpha = 1;
      }
      // its measurements over the head of the graticule, two to a line, on the screen's own green so a trace under them is hidden
      if (S.meas && S.meas.length) {
        font(Hp * 0.065); const rows = []; for (let k = 0; k < S.meas.length; k += 2) rows.push(S.meas.slice(k, k + 2).join('   '));
        const mw = Math.max(...rows.map(t => c.measureText(t).width)), lh = Hp * 0.075;
        c.fillStyle = 'rgba(163,172,150,0.92)'; c.fillRect(gx, gy + Hp * 0.005, mw + Hp * 0.04, lh * rows.length + Hp * 0.02);
        c.fillStyle = LCD_INK; c.textAlign = 'left'; rows.forEach((t, k) => c.fillText(t, gx + Hp * 0.02, gy + Hp * 0.05 + k * lh));
        font(Hp * 0.075);
      }
      // a menu open: its five items over the softkeys, each its name over its setting in a box, the setting in reverse
      if (S.menu) {
        const bw = gw / 5, by = Y + Hp * 0.855, bh = Hp * 0.14;
        S.menu.items.forEach(([t, v], i) => {
          const bx = gx + i * bw + dot;
          c.fillStyle = 'rgba(163,172,150,1)'; c.fillRect(bx, by, bw - 2 * dot, bh); c.fillStyle = LCD_INK; c.fillRect(bx, by, bw - 2 * dot, dot - 1); c.fillRect(bx, by, dot - 1, bh); c.fillRect(bx + bw - 3 * dot, by, dot - 1, bh);
          font(Hp * 0.05); c.textAlign = 'center'; c.fillText(t, bx + bw / 2 - dot, by + bh * 0.3);
          font(Hp * 0.058); const tw = c.measureText(v).width; c.fillRect(bx + bw / 2 - dot - tw / 2 - dot, by + bh * 0.52, tw + 2 * dot, bh * 0.4); c.fillStyle = '#a9b29b'; c.fillText(v, bx + bw / 2 - dot, by + bh * 0.73); c.fillStyle = LCD_INK;
        });
        font(Hp * 0.05); c.textAlign = 'right'; c.fillText(S.menu.title, gx + gw, by - Hp * 0.03); font(Hp * 0.075);
      }
      else (S.bottom || []).forEach((t, i) => { if (!t) return; c.textAlign = i ? 'right' : 'left'; c.fillText(t, i ? gx + gw : gx, Y + Hp * 0.93); });
      // a marker: a small triangle over the point it is on
      if (S.mkr) { const mx = gx + S.mkr.t * gw, my = gy + gh * (1 - S.mkr.y) - dot * 2, a = Hp * 0.035; c.beginPath(); c.moveTo(mx - a, my - 1.6 * a); c.lineTo(mx + a, my - 1.6 * a); c.lineTo(mx, my); c.closePath(); c.fill(); }
      // the setting its keypad and knob act on, in reverse, in the graticule's top corner
      if (S.note) { font(Hp * 0.07); c.textAlign = 'left'; const tw = c.measureText(S.note).width, nx = gx + dot, ny = gy + Hp * 0.06; c.fillRect(nx - dot, ny - Hp * 0.045, tw + 2 * dot, Hp * 0.09); c.fillStyle = '#a9b29b'; c.fillText(S.note, nx, ny); c.fillStyle = LCD_INK; }
    } else if (S.kind === 'seg') {
      seg7(c, S.digits, X + Wp * 0.82, Y + Hp * 0.16, Hp * 0.68, LCD_INK, 'rgba(38,45,35,0.07)');
      c.fillStyle = LCD_INK; c.font = '700 ' + Math.round(Hp * 0.3) + 'px Helvetica, Arial, sans-serif'; c.textAlign = 'left'; c.fillText(S.unit, X + Wp * 0.86, Y + Hp * 0.6);
    } else {
      if (S.kind === 'tft') plot((t, i) => 0.5 + 0.42 * waveAt(S.wave, (t * 2) % 1, i), X + Wp * 0.05, Y + Hp * 0.06, Wp * 0.9, Hp * 0.4);
      if (S.kind === 'tft' && S.tag) { c.fillStyle = LCD_INK; font(Hp * 0.09); const tw = c.measureText(S.tag).width, tx = X + Wp * 0.95 - tw, ty = Y + Hp * 0.1; c.fillRect(tx - 3, ty - Hp * 0.055, tw + 6, Hp * 0.11); c.fillStyle = '#a9b29b'; c.textAlign = 'left'; c.fillText(S.tag, tx, ty); }
      c.fillStyle = LCD_INK;
      if (S.head) { c.font = '700 ' + Math.round(Hp * 0.11) + 'px Helvetica, Arial, sans-serif'; c.textAlign = 'left'; c.fillText(S.head, X + Wp * 0.05, Y + Hp * 0.13); }
      // (beside its head, small, the settings that go with what it shows: a lock-in's sensitivity, time constant, phase)
      if (S.sub) { font(Hp * 0.1); c.textAlign = 'right'; c.fillText(S.sub, X + Wp * 0.95, Y + Hp * 0.13); }
      const lines = S.lines || [];
      font(S.kind === 'tft' ? Hp * 0.13 : Hp * (lines.length > 1 ? 0.3 : 0.34)); c.textAlign = 'right';
      lines.forEach((t, i) => c.fillText(t, X + Wp * 0.95, S.kind === 'tft' ? Y + Hp * (0.6 + i * 0.14) : S.head ? Y + Hp * 0.47 : Y + Hp * (lines.length > 1 ? 0.3 + 0.42 * i : 0.5)));
      if (S.kind === 'tft' && S.mark >= 0) { c.textAlign = 'left'; c.fillText('\u25b6', X + Wp * 0.05, Y + Hp * (0.6 + S.mark * 0.14)); }
      if (S.bar) for (let i = 0; i < 20; i++) { c.globalAlpha = i / 20 < S.bar ? 1 : 0.12; c.fillRect(X + Wp * (0.05 + i * 0.045), Y + Hp * 0.76, Wp * 0.032, Hp * 0.12); }
      c.globalAlpha = 1;
    }
    c.textAlign = 'left';
    // the printed table of its functions under it: small names in white, blue and green between thin lines
    if (S.table) {
      const ty = Y + Hp + fr * 1.6, rh = Math.max(9, Hp * 0.12);
      c.font = '700 ' + Math.round(rh * 0.62) + 'px Helvetica, Arial, sans-serif'; c.textAlign = 'center';
      S.table.forEach((row, r) => {
        c.fillStyle = '#4c4f54'; c.fillRect(X - fr, ty + r * rh, Wp + 2 * fr, 1);
        row.forEach((t, i) => { c.fillStyle = (i + r) % 5 === 2 ? '#5aa9e6' : (i + 2 * r) % 7 === 4 ? '#7ccf6e' : '#e6e6e6'; c.fillText(t, X - fr + (i + 0.5) * (Wp + 2 * fr) / row.length, ty + (r + 0.55) * rh); });
      });
      c.fillStyle = '#4c4f54'; c.fillRect(X - fr, ty + S.table.length * rh, Wp + 2 * fr, 1);
      c.textAlign = 'left';
    }
  }
  // the front's picture: the band, the line, the silver panel and its strip, the screens, the cells, each key's cap and
  // the printing round the knobs
  function frontTexture(el, w, hh, L, ports) {
    const ppm = Math.max(2, Math.min(10, 1400 / Math.max(w, hh))), W = Math.round(w * ppm), H2 = Math.round(hh * ppm), c = (() => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H2; return cv.getContext('2d'); })();
    const band = Math.round(H2 * L.band), sans = 'Helvetica, Arial, sans-serif', hex = v => '#' + v.toString(16).padStart(6, '0');
    c.fillStyle = '#17181b'; c.fillRect(0, 0, W, band);
    const g = c.createLinearGradient(0, band, W, H2); g.addColorStop(0, '#dadcdf'); g.addColorStop(0.6, '#c6c9cd'); g.addColorStop(1, '#d2d4d7'); c.fillStyle = g; c.fillRect(0, band, W, H2 - band);
    c.globalAlpha = 0.07; c.fillStyle = '#fff'; for (let y = band; y < H2; y += 3) c.fillRect(0, y, W, 1); c.globalAlpha = 1;   // (brushed)
    c.fillStyle = netAccent(el); c.fillRect(0, band, W, Math.max(2, H2 * 0.012));
    const inkAt = y => (y < L.band ? '#e8e8e8' : '#2a2b2e'), fpx = f => Math.max(7, f * H2);
    // the strip of slide switches: a recessed grey band with each switch's slot and its two positions' names
    if (L.strip) {
      const x0 = L.strip.x0 * W, x1 = L.strip.x1 * W, y0 = (L.band + 0.016) * H2, y1 = (L.band + 0.112) * H2;
      c.fillStyle = '#b9bcc0'; c.fillRect(x0, y0, x1 - x0, y1 - y0); c.strokeStyle = '#9a9da1'; c.lineWidth = 1; c.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1);
      for (const S of L.slides) {
        const sw = 0.09 * H2 * 1.6, sh = 0.036 * H2, x = S.x * W, y = S.y * H2;
        c.fillStyle = '#1b1c1e'; c.fillRect(x - sw / 2, y - sh / 2, sw, sh);
        c.fillStyle = '#2a2b2e'; c.font = '700 ' + fpx(0.026) + 'px ' + sans; c.textBaseline = 'middle';
        c.textAlign = 'right'; c.fillText(S.a + ' •', x - sw / 2 - 3, y); c.textAlign = 'left'; c.fillText('• ' + S.b, x + sw / 2 + 3, y);
        c.textAlign = 'center'; c.font = '700 ' + fpx(0.024) + 'px ' + sans; c.fillText(S.t, x, y0 + 0.02 * H2);
      }
    }
    for (const S of L.screens) drawInstrScreen(c, S, S.x * W, S.y * H2, S.w * W, S.h * H2);
    // its name across the top of the band
    c.fillStyle = '#ececec'; c.font = '700 ' + fpx(0.045) + 'px ' + sans; c.textBaseline = 'top'; c.textAlign = 'left'; c.fillText(typeLabel(el).toUpperCase(), (L.screens[0] ? L.screens[0].x : 0.04) * W, H2 * 0.012 + 2);
    c.textBaseline = 'middle';
    // engraved cells round a group of keys: a darker field with thin lines between its cells
    for (const C of L.cells) {
      const x0 = C.x0 * W, y0 = C.y0 * H2, cw = (C.x1 - C.x0) * W, ch = (C.y1 - C.y0) * H2;
      c.fillStyle = C.y0 < L.band ? '#222326' : 'rgba(120,124,130,0.16)'; c.fillRect(x0, y0, cw, ch);
      c.strokeStyle = C.y0 < L.band ? '#3a3c40' : 'rgba(70,74,80,0.45)'; c.lineWidth = 1;
      for (let i = 0; i <= C.cols; i++) { c.beginPath(); c.moveTo(x0 + i * cw / C.cols + 0.5, y0); c.lineTo(x0 + i * cw / C.cols + 0.5, y0 + ch); c.stroke(); }
      for (let j = 0; j <= C.rows; j++) { c.beginPath(); c.moveTo(x0, y0 + j * ch / C.rows + 0.5); c.lineTo(x0 + cw, y0 + j * ch / C.rows + 0.5); c.stroke(); }
    }
    for (const T0 of L.text) { if (!T0.t) continue; c.fillStyle = T0.color || inkAt(T0.y); c.font = '700 ' + fpx(T0.size || 0.04) + 'px ' + sans; c.textAlign = T0.align || 'center'; c.fillText(T0.t, T0.x * W, T0.y * H2); }
    // each key: its black base round it, its cap in its colour with its name on it (or its waveform)
    for (const K of L.keys) {
      const x = (K.x - K.w / 2) * W, y = (K.y - K.h / 2) * H2, kw = K.w * W, kh = K.h * H2, b = Math.min(kw, kh) * 0.16;
      c.fillStyle = '#0e0f10'; rrect(c, x - b, y - b * 0.7, kw + 2 * b, kh + 1.9 * b, b * 1.2); c.fill();
      c.fillStyle = hex(K.color); rrect(c, x, y, kw, kh, b); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(x + b, y + 1, kw - 2 * b, Math.max(1, kh * 0.08));
      const light = [KEY.light, KEY.yellow, KEY.cyan, KEY.orange, KEY.green].includes(K.color), ink = light ? '#1b1c1e' : '#f2f2f2';
      if (K.icon) { c.strokeStyle = ink; c.lineWidth = Math.max(1.5, kh * 0.07); waveIcon(c, K.icon, x + kw * 0.15, y + kh * 0.25, kw * 0.7, kh * 0.5); continue; }
      if (!K.t) continue;
      let fs = Math.min(kh * 0.55, fpx(K.fs || 0.04)); c.font = '700 ' + fs + 'px ' + sans;
      const tw = c.measureText(K.t).width; if (tw > kw * 0.86) fs *= kw * 0.86 / tw;
      c.font = '700 ' + fs + 'px ' + sans; c.fillStyle = ink; c.textAlign = 'center'; c.fillText(K.t, x + kw / 2, y + kh / 2 + 0.5);
    }
    for (const K of L.knobs) {
      const r = K.r * H2, x = K.x * W, y = K.y * H2;
      if (K.ring) { c.fillStyle = K.ring; c.beginPath(); c.arc(x, y, r * 1.18, 0, 2 * Math.PI); c.fill(); }
      if (K.button) { c.fillStyle = '#26282b'; c.beginPath(); c.arc(x, y, r * 1.22, 0, 2 * Math.PI); c.fill(); }
      if (K.ticks) { c.strokeStyle = inkAt(K.y); c.lineWidth = Math.max(1, H2 * 0.004); for (let i = 0; i < K.ticks; i++) { const a = Math.PI * (0.75 + 1.5 * i / (K.ticks - 1)); c.beginPath(); c.moveTo(x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 1.15); c.lineTo(x + Math.cos(a) * r * 1.32, y + Math.sin(a) * r * 1.32); c.stroke(); } }
      if (K.marks) { c.fillStyle = inkAt(K.y); c.font = '600 ' + fpx(0.026) + 'px ' + sans; c.textAlign = 'center'; K.marks.forEach((t, i) => { const a = Math.PI * (0.75 + 1.5 * i / (K.marks.length - 1)); c.fillText(t, x + Math.cos(a) * r * 1.6, y + Math.sin(a) * r * 1.6); }); }
      if (K.t) { c.fillStyle = inkAt(K.y); c.font = '700 ' + fpx(0.032) + 'px ' + sans; c.textAlign = 'center'; c.fillText(K.t, x, y - r * (K.ticks || K.marks ? 1.55 : 1.35) - (K.marks ? 0.02 * H2 : 0)); }
    }
    for (const D of L.leds) {
      const x = D.x * W, y = D.y * H2, r = Math.max(2, H2 * 0.012);
      c.fillStyle = D.on ? D.color : '#3a3c40'; if (D.on) { c.shadowColor = D.color; c.shadowBlur = r * 2; } c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill(); c.shadowBlur = 0;
      if (D.t) { c.fillStyle = inkAt(D.y); c.font = '600 ' + fpx(0.03) + 'px ' + sans; c.textAlign = 'center'; c.fillText(D.t, x, y + (D.y < L.band ? r + 0.035 * H2 : -r - 0.03 * H2)); }
    }
    for (const P0 of L.posts.concat(L.postT || [])) if (P0.t) { c.fillStyle = '#2a2b2e'; c.font = '700 ' + fpx(0.045) + 'px ' + sans; c.textAlign = 'center'; c.fillText(P0.t, P0.x * W, (ports[0] ? ports[0].fy : 0.74) * H2 - 0.13 * H2); }
    if (L.laserSign) laserSign(c, L.laserSign.x * W, L.laserSign.y * H2, H2 * 0.2);
    // a USB-A socket: its metal shell, the dark opening and the plastic tongue in it
    if (L.usb) {
      const uw = H2 * 0.17, uh = H2 * 0.075, ux = L.usb.x * W - uw / 2, uy = L.usb.y * H2 - uh / 2;
      c.fillStyle = '#8d9095'; rrect(c, ux - 2, uy - 2, uw + 4, uh + 4, 3); c.fill(); c.fillStyle = '#121314'; c.fillRect(ux, uy, uw, uh);
      c.fillStyle = '#2f62b5'; c.fillRect(ux + uw * 0.08, uy + uh * 0.18, uw * 0.84, uh * 0.32);
    }
    // each connector's name over it
    if (!L.postT) for (const p of ports) if (p.name && !L.keys.some(K => K.port && Math.abs(K.x - p.fx) < 0.01)) { const y = Math.max(L.band + 0.05, p.fy - 0.11); c.fillStyle = '#2a2b2e'; c.font = '700 ' + fpx(0.032) + 'px ' + sans; c.textAlign = 'center'; c.fillText(p.name.toUpperCase(), p.fx * W, y * H2); }
    c.textAlign = 'left';
    const t = new T.CanvasTexture(c.canvas); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  /* A cable's connector where it meets a part, along the port's way out d: a wire's a nickel-plated coupling nut over the
     pin and a black boot down onto the coax; a fibre's (PC, APC, a flat cleave) a steel connector body over the ferrule
     and a boot in the colour connectors are coded by, green for APC and blue for PC. A splice has none. Built at the
     port, as the route's straight lead leaves it. */
  const COAX = 0x1c1e21, BOOT_BLACK = 0x17191c, BOOTS = { apc: 0x2f9a55, pc: 0x2f6fd0, flat: 0x8a9096 };
  /* How a cable lies: straight out of each end for CABLE_LEAD mm (past its boot), and bent nowhere tighter than CABLE_BEND
     mm (about what jacketed patch cable and thin coax allow), so a fibre never seems to leave a part at a kink. As a stiff
     cable does: its path (points [x, y, z]) taken at even steps, then the shape that bends least while keeping near its
     route, its straight ends held fixed (two points each, so it leaves each in that end's own direction), found as one
     banded solve a coordinate; made stiffer, step by step, until its tightest bend is no tighter. Returns the points as
     vectors. Drawn only: a fibre's own bend loss is its Bend setting's (core/bend.js). */
  const CABLE_LEAD = 10, CABLE_BEND = 15;
  // the tightest bend of a path at even steps: 1 / its least radius
  function sharpest(P, from, to) {
    let k = 0;
    for (let i = Math.max(1, from); i <= Math.min(P.length - 2, to); i++) {
      const a = [0, 1, 2].map(c => P[i][c] - P[i - 1][c]), b = [0, 1, 2].map(c => P[i + 1][c] - P[i][c]), la = Math.hypot(...a), lb = Math.hypot(...b);
      if (!(la > 1e-9 && lb > 1e-9)) continue;
      const c = Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb)));
      k = Math.max(k, Math.acos(c) / (0.5 * (la + lb)));
    }
    return k;
  }
  // (I + lam D'D) x = o on the free points, D the second difference along the whole path, the held points on the right;
  // its height never below the table (zMin): a point that would sink is held on the table and the height solved again
  function stiffPath(O, f0, f1, lam, zMin) {
    const m = f1 - f0 + 1, out = O.map(p => p.slice()), onTable = new Uint8Array(m);
    for (let c = 0, pass = 0; c < 3; c++) {
      const A = Array.from({ length: m }, () => new Float64Array(5)), b = new Float64Array(m);   // A[r][2 + d]: row r, column r + d
      for (let r = 0; r < m; r++) { A[r][2] = 1; b[r] = O[f0 + r][c]; if (c === 2 && onTable[r]) { A[r][2] += 1e9; b[r] += 1e9 * zMin; } }
      for (let i = 1; i < O.length - 1; i++) {
        const idx = [i - 1, i, i + 1], co = [1, -2, 1];
        for (let p = 0; p < 3; p++) {
          const g = idx[p], r = g - f0;
          if (r < 0 || r >= m) continue;
          for (let q = 0; q < 3; q++) {
            const h = idx[q], s2 = h - f0, v = lam * co[p] * co[q];
            if (s2 >= 0 && s2 < m) A[r][2 + s2 - r] += v; else b[r] -= v * O[h][c];
          }
        }
      }
      // symmetric, banded, positive: eliminated without pivoting
      for (let r = 0; r < m; r++) {
        for (let d = 1; d <= 2 && r + d < m; d++) {
          const f = A[r + d][2 - d] / A[r][2];
          if (!f) continue;
          for (let e = 0; e <= 2 && r + e < m; e++) A[r + d][2 - d + e] -= f * A[r][2 + e];
          b[r + d] -= f * b[r];
        }
      }
      for (let r = m - 1; r >= 0; r--) { let v = b[r]; for (let e = 1; e <= 2 && r + e < m; e++) v -= A[r][2 + e] * out[f0 + r + e][c]; out[f0 + r][c] = v / A[r][2]; }
      if (c === 2 && pass < 8) {
        let more = false;
        for (let r = 0; r < m; r++) if (!onTable[r] && out[f0 + r][2] < zMin - 1e-6) { onTable[r] = 1; more = true; }
        if (more) { pass++; c--; }
      }
    }
    return out;
  }
  function bendLimit(path, pinLen, Rmin) {
    const L = [0];
    for (let k = 1; k < path.length; k++) L.push(L[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1], path[k][2] - path[k - 1][2]));
    const tot = L[L.length - 1], n = Math.max(8, Math.min(1200, Math.round(tot / 0.8)));
    if (!(tot > 0)) return path.map(p => new T.Vector3(...p));
    const O = []; let j = 0;
    for (let i = 0; i <= n; i++) {
      const s = tot * i / n; while (j < L.length - 2 && L[j + 1] < s) j++;
      const t = L[j + 1] > L[j] ? (s - L[j]) / (L[j + 1] - L[j]) : 0, a = path[j], b = path[j + 1];
      O.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]);
    }
    // (held: the points on the straight lead, none past its end)
    const h = tot / n, pin = Math.max(1, Math.min(Math.floor(n / 2) - 2, Math.floor(pinLen / h + 1e-9))), f0 = pin + 1, f1 = n - pin - 1, zMin = Math.min(...path.map(p => p[2]));
    let P = O;
    if (f1 - f0 >= 2 && sharpest(O, pin, n - pin) > 1 / Rmin) {
      // stiffer by a factor each step (the length over which it bends, (lam)^(1/4) steps, a quarter longer) until it is enough
      // (no stiffer than bends over four times the radius: where the route leaves too little room, it does what it can and still follows the route)
      for (let ell = 2, most = Math.min(4 * n, 4 * Rmin / h); ell <= most * 1.25; ell *= 1.25) {
        P = stiffPath(O, f0, f1, Math.pow(ell, 4), zMin);
        if (sharpest(P, pin, n - pin) <= 1 / Rmin) break;
      }
    }
    return P.map(p => new T.Vector3(...p));
  }

  function cableEnd(F, el, port, d, r) {
    if (F.wg || !d || !NET_3D.has(el.type)) return null;
    const wire = !!F.wire;
    // (a fused coupler's pigtail is the fibre itself, its strain relief on the tube: no boot where it is spliced on)
    const tubed = !wire && netStyle(el) === 'tube';
    if (tubed && !BOOTS[F.conn]) return null;
    let q; try { q = portWorld(el, port); } catch (err) { return null; }
    const z = portZ(el, port), len = wire ? NET_PIN : NET_FERRULE, g = new T.Group();
    // along local +x from the port's face
    // (on a fused coupler the connector comes after its pigtail, where the fibre is joined on: at the end of the port's ferrule)
    const o = tubed ? (el.type === 'elec' ? NET_PIN : NET_FERRULE) : 0;
    const piece = (x0, x1, r0, r1, m) => { const c = new T.CylinderGeometry(r1, r0, x1 - x0, 20); c.rotateZ(-Math.PI / 2); c.translate(o + (x0 + x1) / 2, 0, 0); g.add(mesh(c, m)); };
    if (wire) {
      piece(0, len + 0.6, 1.05, 1.05, mat.metal(0xd4d7da, 0.28));                    // the nut, over the pin
      piece(len + 0.6, len + 3.6, 0.75, r * 1.08, mat.matte(COAX));                    // the boot, tapering to the cable
    } else if (BOOTS[F.conn]) {
      piece(0, len + 0.8, 1.7, 1.7, mat.metal(0xc4ccd2, 0.32));                       // the connector body, over the ferrule
      piece(len + 0.8, len + 7, 1.25, r * 1.1, mat.matte(BOOTS[F.conn]));             // the boot
    } else piece(0, len + 5, 1.45, r * 1.15, mat.matte(BOOT_BLACK));                 // a pigtail's strain relief, out of the part

    g.rotation.z = Math.atan2(d[1], d[0]); g.position.set(q.x, q.y, z);
    return g;
  }
  /* where a fibre, wire or waveguide leaves a part, in 3D: at the part's height (a network's part's, half way up its body) */
  // (an instrument's connectors on its front are at its bottom right, NET_FRONT_Z of its height up, beside its keys)
  const NET_FRONT_Z = 0.26;
  function portZ(el, port) { if (!NET_3D.has(el.type)) return zOf(el); const B = netBox(el); if (port !== undefined && netStyle(el) === 'case' && (B.P[port] || {}).dy) return netFloor(el) + B.h * NET_FRONT_Z; if (netStyle(el) === 'paddles' && netSize(el).axisZ) return netFloor(el) + netSize(el).axisZ; return netFloor(el) + (el.type === 'pic' ? (1.5 + B.h) / 2 : B.h / 2); }
  /* the fibres, wires and waveguides of this tab, as tubes along their routes on the bench; between two ends they
     lie on the table (a waveguide stays at its chips' height), rising to each port */
  /* the fibres, cables and waveguides: each tube kept while its route is the same (a sweep's step, a trace, moves none of
     them: made again for each, they cost an orbit its frames), its colour and glow set afresh */
  /* A cable's BNC plug where a wire meets a BNC: an instrument's, a detector's or a laser's jack, or an arm of a circuit's
     node, a BNC tee flat on the table (three arms, a cable on each: along it both ways, and out to one side).
     A jack's face is where its barrel starts (its tip 12 mm out); the plug's coupling nut goes over the barrel and the
     cable leaves its boot BNC_PLUG from the face. */
  const BNC_PLUG = 23, TEE_ARM = 11, TEE_BEND = 9, TEE_Z = 5.8;      // (TEE_Z: its axis' height, its plugs' nuts on the table)
  const bncJack = (el, port) => el.type === 'fcomp' && (el.kind === 'pd' || el.kind === 'laser' || el.kind === 'stretch') && port >= portsOfOptic(el).length
    || el.type === 'elec' && el.kind !== 'node' && (netStyle(el) === 'case' || el.kind === 'daq');
  // the cables drawn: those between two parts shown
  const wiresShown = () => {
    const on = new Set(project.elements.filter(e => e.bench === project.tab && shown3(e) && !e.hide3d).map(e => e.id));
    return (project.fibres || []).filter(F => on.has(F.a[0]) && on.has(F.b[0]) && !hooks.boxWireHidden(F));
  };
  /* A tee's arms as its cables have them: each cable on the arm that points most the way it heads, over all of them
     together, and the third arm on the side that suits them best. side: 1 or -1, across the tee; arms: a cable's end ->
     its arm's turn from the tee's axis */
  function teeOf(el, list) {
    const a = el.angle * deg, ax = [Math.cos(a), Math.sin(a)], ends = [];
    for (const F of list) for (const e of ['a', 'b']) {
      if (!F.wire || F[e][0] !== el.id || ends.length === 3) continue;       // (a fourth, from an old bench: to the tee's middle)
      let S = null; try { S = fibreSegs(F, null, FIBRE_HANDLE_3D); } catch (err) { S = null; }
      if (!S || !S.length) continue;
      // (the way the cable heads off the tee: its route's first handle, or its first run's far end)
      const C = e === 'a' ? S[0] : S[S.length - 1], p = e === 'a' ? C[0] : C[3];
      const q = [e === 'a' ? C[1] : C[2], e === 'a' ? C[3] : C[0]].find(v => Math.hypot(v[0] - p[0], v[1] - p[1]) > 1e-6);
      const l = q ? Math.hypot(q[0] - p[0], q[1] - p[1]) : 1, dx = q ? (q[0] - p[0]) / l : 0, dy = q ? (q[1] - p[1]) / l : 0;
      ends.push({ key: F.id + e, u: dx * ax[0] + dy * ax[1], v: dy * ax[0] - dx * ax[1] });
    }
    let best = { sum: -Infinity, side: 1, on: [] };
    for (const side of [1, -1]) {
      const A = [[1, 0, 0], [-1, 0, Math.PI], [0, side, side * Math.PI / 2]];
      const go = (i, free, sum, on) => {
        // (a cable straight along the tee is on its arm there, whatever a rounding says)
        if (i === ends.length) { if (sum > best.sum + 1e-6) best = { sum, side, on }; return; }
        for (const k of free) go(i + 1, free.filter(m => m !== k), sum + ends[i].u * A[k][0] + ends[i].v * A[k][1], [...on, A[k][2]]);
      };
      go(0, [0, 1, 2], 0, []);
    }
    return { side: best.side, arms: ends.map((E, i) => [E.key, best.on[i]]) };
  }
  const teeArms = list => new Map(project.elements.filter(el => el.type === 'elec' && el.kind === 'node' && el.bench === project.tab).flatMap(el => teeOf(el, list).arms));
  // a wire's end at a BNC: its jack's face, the way the plug goes on (or up) and its height
  function jackEnd(F, el, port, arm) {
    // a free-space detector's: on its housing's top (an amplified one), or on the back of its mount (a bare photodiode)
    if (F.wire && el.type === 'detector' && !el.mmw && !el.tip && !el.roll) {
      const a = el.angle * deg, c = Math.cos(a), s = Math.sin(a), at = (u, v) => [el.x + c * u - s * v, el.y + s * u + c * v];
      if (detHoused(el)) { const J = detJacks(el), j = J[Math.max(0, J.length - (portsOf(el).length - port))] || J[0]; const k = { face: at(j[0], j[1]), z: zOf(el) + j[2], ...(isPdva(el) ? { sma: true } : {}) }; return j[3] ? { ...k, d: j[3] === 2 ? [s, -c] : [-c, -s] } : { ...k, up: true }; }
      if (el.diode) return { face: at(diodeBarrel(el).x0, 0), d: [-c, -s], z: zOf(el) };
      return null;
    }
    // a laser's modulation inputs, on its housing's back
    if (F.wire && laserHoused(el) && !el.tip && !el.roll) {
      const J = laserJacks(el), j = J[J.length - (portsOf(el).length - port)]; if (!j) return null;
      const a = el.angle * deg, c = Math.cos(a), s = Math.sin(a);
      return { face: [el.x + c * j[0] - s * j[1], el.y + s * j[0] + c * j[1]], d: [-c, -s], z: zOf(el) + j[2] };
    }
    if (!F.wire || !NET_3D.has(el.type)) return null;
    const z = portZ(el, port);
    if (el.type === 'elec' && el.kind === 'node') {
      if (arm === undefined) return null;
      const a = el.angle * deg + arm, d = [Math.cos(a), Math.sin(a)];
      return { face: [el.x + d[0] * (TEE_ARM - 12), el.y + d[1] * (TEE_ARM - 12)], d, z: netFloor(el) + TEE_Z };
    }
    if (!bncJack(el, port)) return null;
    let q; try { q = portWorld(el, port); } catch (err) { return null; }
    const l = Math.hypot(q.dx, q.dy);
    return l > 1e-9 ? { face: [q.x, q.y], d: [q.dx / l, q.dy / l], z } : null;
  }
  // the plug: its knurled coupling nut over the jack's barrel, its body, the crimp ferrule and the boot down onto the coax
  function bncPlug(j, r) {
    const g = new T.Group(), nickel = mat.metal(0xcfd3d7, 0.3);
    const piece = (x0, x1, r0, r1, m, n) => { const c = new T.CylinderGeometry(r1, r0, x1 - x0, n || 24); c.rotateZ(-Math.PI / 2); c.translate((x0 + x1) / 2, 0, 0); g.add(mesh(c, m)); };
    if (j.sma) { const gold = mat.metal(0xd4af37, 0.3); piece(3, 9.5, 4.4, 4.4, gold, 6); piece(9.5, 17, 3, 3, gold); }   // an SMA's: its hex nut over the jack's thread, its body
    else {
      piece(5, 13, 5.6, 5.6, mat.metal(0xc3c8cc, 0.45), 40);
      for (let k = 0; k < 4; k++) piece(5.6 + k * 2, 6.4 + k * 2, 5.75, 5.75, nickel, 40);          // its knurled bands
      piece(13, 17, 4.3, 4.3, nickel);
    }
    piece(17, 19, 3.2, 3.2, nickel);
    piece(19, BNC_PLUG, 3, r * 1.1, mat.matte(COAX));
    if (j.up) g.rotation.y = -Math.PI / 2; else g.rotation.z = Math.atan2(j.d[1], j.d[0]);
    g.position.set(j.face[0], j.face[1], j.z);
    return g;
  }
  const wires = G => { for (const _ of wiresIn(G)); };
  // (one at a time, for getReady to leave the page its turn between them)
  function* wiresIn(G) {
    for (const o of [...G.children]) G.remove(o);
    const kept = R.wireCache || (R.wireCache = new Map()), bends = R.wireBends || (R.wireBends = new Map()), usedW = new Set();
    const list = wiresShown();
    const arms = teeArms(list);
    // the way a cable's stiffness gives it, worked out again only when its route has changed (a few ms each, and a build makes
    // every one: a step of a sweep, a part moved)
    const bent = (F, way, lead) => {
      const k = lead + '|' + way.join(';'); let c = bends.get(F.id);
      if (!c || c.k !== k) { R.bendsMade = (R.bendsMade || 0) + 1; bends.set(F.id, c = { k, pts: bendLimit(way, lead, CABLE_BEND) }); }
      return c.pts.slice();
    };
    const spools = [];
    const one = F => {
      let segs = null; try { segs = fibreSegs(F, null, FIBRE_HANDLE_3D); } catch (e) { segs = null; }
      if (!segs || !segs.length) return;
      const xy = [];
      for (const [p0, c1, c2, p3] of segs) for (let k = xy.length ? 1 : 0; k <= 16; k++) {
        const t = k / 16, u = 1 - t, b = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
        xy.push([b[0] * p0[0] + b[1] * c1[0] + b[2] * c2[0] + b[3] * p3[0], b[0] * p0[1] + b[1] * c1[1] + b[2] * c2[1] + b[3] * p3[1]]);
      }
      // (each its real thickness: a waveguide's track, coax 2.8 mm across (RG-174), a fibre with connectors a patch cord's 3 mm
      // jacket, one spliced on 900 um tight buffer, as a component's pigtails are)
      const A = getEl(F.a[0]), B = getEl(F.b[0]), r = F.wg ? 0.45 : F.wire ? 1.4 : BOOTS[F.conn] ? 1.5 : 0.45;
      // its ends: from the end of a component's ferrule or pin (the route begins at the body's face), or from the back of
      // a fibre tip's ferrule (the route begins further back, at the tail the bench draws), straight along the port
      const endOf = (el, port) => {
        if (NET_3D.has(el.type)) return { trim: (el.type === 'elec' ? 0 : portsOfOptic(el).length) > port ? NET_FERRULE : NET_PIN };
        if (el.type !== 'fibre') return { trim: 0 };
        const back = el.coll > 0 ? Math.max(el.coll * 1.4, 10) : 10, tail = -((portsOf(el)[0] || {}).x || -back), a = el.angle * deg;
        return tail >= back ? { pre: [el.x - Math.cos(a) * back, el.y - Math.sin(a) * back] } : { trim: back - tail };
      };
      const cut = (pts, d) => {                       // the route less its first d mm
        let k = 0, acc = 0;
        while (k < pts.length - 1) {
          const l = Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]);
          if (acc + l >= d) { const t = (d - acc) / (l || 1); return [[pts[k][0] + t * (pts[k + 1][0] - pts[k][0]), pts[k][1] + t * (pts[k + 1][1] - pts[k][1])], ...pts.slice(k + 1)]; }
          acc += l; k++;
        }
        return pts.slice(-1);
      };
      // (a wire at a BNC leaves its plug's boot: from there, at the jack's height, or above one that points up)
      const jA = jackEnd(F, A, F.a[1], arms.get(F.id + 'a')), jB = jackEnd(F, B, F.b[1], arms.get(F.id + 'b'));
      const zA = jA ? (jA.up ? jA.z + BNC_PLUG + TEE_BEND : jA.z) : portZ(A, F.a[1]), zB = jB ? (jB.up ? jB.z + BNC_PLUG + TEE_BEND : jB.z) : portZ(B, F.b[1]);
      const plugOut = (j, d) => j.up ? (d ? [j.face[0] + d[0] * TEE_BEND, j.face[1] + d[1] * TEE_BEND] : j.face) : [j.face[0] + j.d[0] * BNC_PLUG, j.face[1] + j.d[1] * BNC_PLUG];
      const fromJack = (j, p) => ({ trim: j.up ? TEE_BEND : Math.hypot(plugOut(j)[0] - p[0], plugOut(j)[1] - p[1]) });
      const eA = jA ? fromJack(jA, segs[0][0]) : endOf(A, F.a[1]), eB = jB ? fromJack(jB, segs[segs.length - 1][3]) : endOf(B, F.b[1]);
      let run = xy;
      if (eA.trim) run = cut(run, eA.trim);
      if (eB.trim) run = cut(run.slice().reverse(), eB.trim).reverse();
      if (eA.pre) run = [eA.pre, ...run];
      if (eB.pre) run = [...run, eB.pre];
      // each end leaves its connector straight along the port (the way the route sets off from it), so the fibre's
      // face meets the ferrule square on, not cut across where the route has already begun to bend
      const unit = (p, q) => { const dx = p[0] - q[0], dy = p[1] - q[1], l = Math.hypot(dx, dy); return l > 1e-9 ? [dx / l, dy / l] : null; };
      // (the way the port points, as its ferrule or pin is drawn; else the way the route sets off)
      const portDir = (el, port) => { try { const q = portWorld(el, port), l = Math.hypot(q.dx, q.dy); return l > 1e-9 ? [q.dx / l, q.dy / l] : null; } catch (err) { return null; } };
      const sA = segs[0], sB = segs[segs.length - 1];
      const dA = (jA && jA.d) || portDir(A, F.a[1]) || unit(sA[1], sA[0]) || unit(sA[3], sA[0]), dB = (jB && jB.d) || portDir(B, F.b[1]) || unit(sB[2], sB[3]) || unit(sB[0], sB[3]);
      const runLen = run.reduce((acc, q, k) => k ? acc + Math.hypot(q[0] - run[k - 1][0], q[1] - run[k - 1][1]) : 0, 0);
      // (a cable leaves its boot straight for CABLE_LEAD mm before it may bend; a waveguide its short stub)
      const lead = Math.min(F.wg ? 4 * r + 3 : CABLE_LEAD, runLen / 4);
      // a network part's end: exactly at the tip of its ferrule or pin
      const tipOf = (el, port, d) => { if (!NET_3D.has(el.type) || !d) return null; try { const q = portWorld(el, port), len = (el.type === 'elec' ? 0 : portsOfOptic(el).length) > port ? NET_FERRULE : NET_PIN; return [q.x + d[0] * len, q.y + d[1] * len]; } catch (err) { return null; } };
      const straight = (pts, d, E0) => {
        if (!d || pts.length < 3) return pts;
        const E = E0 || pts[0];
        let k = 1; while (k < pts.length - 1 && Math.hypot(pts[k][0] - E[0], pts[k][1] - E[1]) < lead * 1.5) k++;
        return [E, [E[0] + d[0] * lead, E[1] + d[1] * lead], ...pts.slice(k)];
      };
      if (lead > 0.5) { run = straight(run, dA, jA ? plugOut(jA, dA) : tipOf(A, F.a[1], dA)); run = straight(run.slice().reverse(), dB, jB ? plugOut(jB, dB) : tipOf(B, F.b[1], dB)).reverse(); }
      // a long fibre (10 m or more) is wound on a spool, clear of the parts and the other spools, the run drawn over to it
      const reel = !F.wire && !F.wg && F.len >= 10 && run.length > 2 ? spoolSize(F) : null;
      if (reel) { reel.at = reelSpot(run, reel.Rf, cableFeet(project.tab), spools); spools.push({ x: reel.at.x, y: reel.at.y, r: reel.Rf }); run = runToReel(run, reel.at); }
      const sAt = [0]; for (let k = 1; k < run.length; k++) sAt.push(sAt[k - 1] + Math.hypot(run[k][0] - run[k - 1][0], run[k][1] - run[k - 1][1]));
      const S = sAt[sAt.length - 1]; if (!(S > 0.05) || run.length < 2) return;
      // its height along it: a long run lies on the table, rising to each port over a smooth bend; a short one (or a
      // waveguide, between chips) runs from port to port, sagging a little in the middle as a cable does
      const zT = r + 0.05;
      // (each end level along its straight lead, out of its boot, before it falls to the table)
      const lv = F.wg ? 0 : lead, rise = dz => Math.max(15, dz * 0.8), lies = !F.wg && S > rise(zA - zT) + rise(zB - zT) + 10 + 2 * lv;
      const zAt = s0 => {
        // (u along what lies between its straight leads: level along each lead, as a long one is)
        const u = S > 2 * lv ? Math.min(1, Math.max(0, (s0 - lv) / (S - 2 * lv))) : s0 / S;
        // level at both ends (a smooth step between the ports' heights, the sag a sine squared), so each end stays square to its port
        if (!lies) { const sm = u * u * (3 - 2 * u), sn = Math.sin(Math.PI * u); return Math.max(zT, zA + (zB - zA) * sm - Math.min(S * 0.08, Math.max(0, Math.min(zA, zB) - zT)) * sn * sn); }
        const f = (d, dz) => { const L2 = rise(dz); return d >= L2 ? 0 : 0.5 * (1 + Math.cos(Math.PI * d / L2)); };
        return zT + (zA - zT) * f(Math.max(0, s0 - lv), zA - zT) + (zB - zT) * f(Math.max(0, S - s0 - lv), zB - zT);
      };
      // and nowhere bent tighter than a cable may be (CABLE_BEND), its straight leads kept
      // (over its spool's lower flange, up onto the winding)
      const onReel = (x, y, z) => { if (!reel) return z; const t = (reel.Rf + 25 - Math.hypot(x - reel.at.x, y - reel.at.y)) / (reel.Rf + 25 - reel.Rw), u = Math.min(1, Math.max(0, t)); return z + (8 - z) * u * u * (3 - 2 * u); };
      const pts = F.wg ? run.map(([x, y], k) => new T.Vector3(x, y, zAt(sAt[k]))) : bent(F, run.map(([x, y], k) => [x, y, onReel(x, y, zAt(sAt[k]))]), lead);
      // (off a jack that points up: up out of its plug first, then over)
      // (a quarter turn of TEE_BEND radius, from straight up to the way it heads)
      const overTop = (j, d) => [0.85, 0.6, 0.3, 0].map(t => { const u = t * Math.PI / 2, k = TEE_BEND * (1 - Math.cos(u)); return new T.Vector3(j.face[0] + (d ? d[0] * k : 0), j.face[1] + (d ? d[1] * k : 0), j.z + BNC_PLUG + TEE_BEND * Math.sin(u)); });
      if (jA && jA.up) pts.unshift(...overTop(jA, dA).reverse());
      if (jB && jB.up) pts.push(...overTop(jB, dB));
      const picked = selFibre() === F;
      const gk = F.id + '|' + r + '|' + benchLight() + '|' + (F.lineColour || F.ftype || '') + '|' + (F.conn || '') + '|' + (reel ? [reel.Rf, reel.at.x, reel.at.y].map(v => v.toFixed(1)).join() : 0) + '|' + pts.map(v => v.x.toFixed(3) + ',' + v.y.toFixed(3) + ',' + v.z.toFixed(3)).join(' ');
      let c = kept.get(F.id);
      if (!c || c.gk !== gk) {
        if (c) { disposeObj(c.obj); for (const o of c.ends || []) disposeObj(o); }
        // (a wire is black coax, a satin jacket; a fibre its jacket's colour)
        const m = new T.MeshStandardMaterial({ color: col(F.lineColour || (F.wg ? PIC_GREEN : F.wire ? COAX : JACKETS[F.ftype || 'smf'])), roughness: F.wire ? 0.45 : 0.6, metalness: 0 });
        c = { gk, obj: mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, false, 'centripetal'), Math.min(800, Math.max(32, Math.round(S * 2))), r, 12, false), m) };
        c.obj.userData.fibre = F.id; kept.set(F.id, c);
        // its ends: a wire's connector at each pin; a fibre's boot where it leaves a part, with a connector (PC, APC, a flat cleave) when it has one
        c.ends = [[A, F.a[1], dA, jA], [B, F.b[1], dB, jB]].map(([el, port, d, j]) => j ? bncPlug(j, r) : cableEnd(F, el, port, d, r)).filter(Boolean);
        if (reel) c.ends.push(fibreSpool(F, reel.at, m.color));
        for (const o of c.ends) o.userData.fibre = F.id;
      }
      // the selected one lit cyan, as the bench marks a selection
      const m = c.obj.material;
      m.emissive.set(picked ? 0x1fb6d4 : 0x000000); m.emissiveIntensity = picked ? 0.8 : 0;   // (the light in it is not drawn)
      usedW.add(F.id); G.add(c.obj); for (const o of c.ends || []) G.add(o);
    };
    for (const F of list) { one(F); yield; }
    for (const id of [...bends.keys()]) if (!usedW.has(id)) bends.delete(id);
    for (const [id, c] of kept) if (!usedW.has(id)) { disposeObj(c.obj); for (const o of c.ends || []) disposeObj(o); kept.delete(id); }
  }
  /* one part, in its own frame: x along its axis (where it points), y across in the bench
     plane, z up. Returns a group, or null for a part with nothing to show */
  function part(el) {
    const g = new T.Group(), add = (...o) => { for (const x of o) g.add(x); };
    const L = (el.length || 10) / 2;
    if ((el.type === 'source' || el.type === 'detector') && el.mmw && !el.mmw.part) {
      // a horn (see hornShape): its flare, waveguide and flange turned about its axis, square for a
      // diagonal horn; a corrugated horn's grooved bore inside a thick wall
      const H = hornShape(el), gold = mat.metal(0xd8a650, 0.25);
      const turn = pts => {
        if (!H.square) return lathe(pts);
        const g2 = new T.LatheGeometry(pts.map(([x, r]) => new T.Vector2(Math.max(0, r) * Math.SQRT2, x)), 4, Math.PI / 4).toNonIndexed();
        g2.computeVertexNormals(); g2.rotateZ(-Math.PI / 2); return g2;
      };
      if (H.corr) {
        add(mesh(turn([[H.xb, H.rg], [H.xb, H.upper[4][1]], [H.back, H.upper[4][1]], [H.back, 0]]), gold));
        add(mesh(turn([...H.grooves.slice().reverse(), [0, H.upper[0][1]], [-H.Lf, H.upper[1][1]], [-H.Lf, H.rg], [H.xb, H.rg]]), gold));
      } else add(mesh(turn([[0, H.a], [-H.Lf, H.rg], [H.xb, H.rg], [H.xb, H.rFl], [H.back, H.rFl], [H.back, 0]]), gold));
      // the mouth is open: the glow is down at the throat, where the waveguide feeds the flare
      add(mesh(disc(Math.min(0.3, 0.1 * H.rg), H.rg * 0.95, -H.Lf), mat.glow(el.type === 'source' ? el.colour : '#3f9a63')));
      return g;
    }
    if (NET_3D.has(el.type)) return netPart(el, g);
    switch (el.type) {
      case 'lens': {
        const ss = lensSurfaces(el), stacks = lensStacks(ss);
        for (let i = 0; i < stacks.length - 1; i++) {
          if (el.materials[stacks[i].last] && el.materials[stacks[i].last].glass === 'AIR') continue;
          const A = stacks[i], B = stacks[i + 1], a = A.members[0], b = B.members[0], m = el.mmw ? mat.glass(0xf4f4ee, 0.88) : mat.of(el.materials[stacks[i].last]);   // an RF lens: white plastic
          if (el.cyl === 'plane') {                         // curved in the bench plane, straight up and down
            const out = surfPoints(a, 48).concat(surfPoints(b, 48, true));
            add(mesh(upright(out, 2 * Math.max(a.semi, b.semi)), m));
          } else if (el.cyl === 'out') {                    // curved up and down, straight across
            const A = Object.assign({}, a, a.cylS || {}), B = Object.assign({}, b, b.cylS || {});
            const out = surfPoints(A, 48).concat(surfPoints(B, 48, true));
            const s = new T.Shape(out.map(([x, z]) => new T.Vector2(x, z))), d = 2 * Math.max(a.semi, b.semi);
            const geo = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); geo.translate(0, 0, -d / 2); geo.rotateX(Math.PI / 2);
            add(mesh(geo, m));
          } else {
            // each face is its stack: the member that reaches each radius, with a step where one gives way to the next
            const prof = (S, rev) => { const rs = []; for (let k = 0; k <= 32; k++) rs.push(S.semi * k / 32); for (const r of S.edges) rs.push(r - 1e-6, r + 1e-6); rs.sort((p, q) => p - q); if (rev) rs.reverse(); return rs.map(r => [S.z + S.sag(r), r]); };
            add(mesh(lathe(prof(A, false).concat(prof(B, true))), m));
          }
        }
        // a mirror-coated surface: a thin silvered shell just outside the glass, from its hole to its edge
        if (!el.cyl) ss.forEach((s, i) => {
          if (!s.silver) return;
          const r0 = s.hole || 0, r1 = s.semi, off = (s.stack === 0 ? -1 : stacks[stacks.length - 1].first === s.stack ? 1 : 0) * 0.04;
          if (r1 <= r0) return;
          const pts = []; for (let k = 0; k <= 32; k++) { const r = r0 + (r1 - r0) * k / 32; pts.push([s.z + sagFn(s, r) + off, r]); }
          // (the metal it is coated with in that metal's colour: what its reflectance table reflects of white)
          const mt = el.surfaces[i] && el.surfaces[i].coat && el.surfaces[i].coat.metal, mc = mt && mt !== 'ideal' ? new T.Color(...metalRgb(mt)) : 0xe3e8ec;
          const shell = mesh(lathe(pts), mt && mt !== 'ideal' ? mat.tinted(mc, 0.22) : mat.metal(mc, 0.1)); shell.receiveShadow = false;   // (no shadow of the glass it lies on)
          add(shell);
        });
        // a face whose coating has a colour: its shell
        if (!el.cyl && !el.mmw) ss.forEach((s, i) => {
          const sd = el.surfaces[i], gm = [el.materials[i], el.materials[i - 1]].find(q => q && q.glass !== 'AIR');
          const look = sd && !s.silver && gm ? coatLook(sd.coat, gm) : null;
          if (!look) return;
          const r0 = s.hole || 0, r1 = s.semi, off = (s.stack === 0 ? -1 : stacks[stacks.length - 1].first === s.stack ? 1 : 0) * 0.03;
          if (r1 <= r0 || !off) return;
          const pts = []; for (let k = 0; k <= 32; k++) { const r = r0 + (r1 - r0) * k / 32; pts.push([s.z + sagFn(s, r) + off, r]); }
          add(coatShell(lathe(pts), look));
        });
        // a made-to-order RF lens's flange: a ring out from the rim, as thick as set along the axis and centred on
        // the rim's middle, with its bolt holes on the circle through its middle (render.js drawMount draws the same in 2D)
        const mt = el.mount;
        if (mt && mt.kind === 'flange' && ss.length >= 2 && !el.cyl) {
          const a0 = ss[0], a1 = ss[ss.length - 1], ra = el.diameter / 2, x0 = (a0.z + sagFn(a0, a0.semi) + a1.z + sagFn(a1, a1.semi)) / 2;
          const sh = new T.Shape(); sh.absarc(0, 0, ra + mt.width, 0, 2 * Math.PI, false);
          const inner = new T.Path(); inner.absarc(0, 0, ra, 0, 2 * Math.PI, true); sh.holes.push(inner);
          for (let k = 0; k < (mt.holes || 0); k++) { const th = 2 * Math.PI * k / mt.holes, c = ra + mt.width / 2, hp = new T.Path(); hp.absarc(c * Math.cos(th), c * Math.sin(th), mt.hole / 2, 0, 2 * Math.PI, true); sh.holes.push(hp); }
          const fg = new T.ExtrudeGeometry(sh, { depth: mt.thick, bevelEnabled: false, curveSegments: 48 });
          fg.rotateY(Math.PI / 2); fg.translate(x0 - mt.thick / 2, 0, 0);
          add(mesh(fg, mat.matte(0xf4f4ee)));
        }
        return g;
      }
      case 'mirror': {
        const [s] = elementSurfaces(el);
        // a corner cube: a block with its three mirrors cut into its front, the corner at the bottom (as core/stl.js has them:
        // each face's depth −D − √2 (y cos f + z sin f), the cube's inside the deepest of the three)
        if (s.retro) {
          const D = s.retro, F = [0, 1, 2].map(i => Math.PI / 2 + 2 * Math.PI * i / 3);
          const cut = (y, z) => -D + Math.SQRT2 * Math.max(...F.map(f => -(y * Math.cos(f) + z * Math.sin(f))));
          add(...sagSolid(cut, s.semi, -D - Math.max(2, 0.15 * L), false, sheenMat(metalRgb('Ag'), s.semi), mat.matte(0x3a3f45)));
          return g;
        }
        // a pellicle: its membrane across the front of its ring
        if (isPellicle(el)) {
          const a = s.semi, R = ringR(el), d = PEL_RING.d, P = [[a, 0], [R, 0], [R, -d], [a, -d], [a, 0]];
          for (let i = 0; i < 4; i++) { const w = new T.LatheGeometry([P[i], P[i + 1]].map(p => new T.Vector2(p[0], p[1])), 96); w.rotateZ(-Math.PI / 2); const m = mat.anodised(); m.side = T.DoubleSide; add(mesh(w, m)); }
          const film = new T.CircleGeometry(a, 96); film.rotateY(Math.PI / 2);
          add(mesh(film, Object.assign(inRoom(mat.metal(0xd8e4ea, 0.05)), { transparent: true, opacity: 0.16, side: T.DoubleSide, depthWrite: false })));
          return g;
        }
        const sg = sag3(s);
        let lo = sg(0, 0); for (let j = 0; j < 32; j++) lo = Math.min(lo, sg(s.semi * Math.cos(j * Math.PI / 16), s.semi * Math.sin(j * Math.PI / 16)));
        const t = Math.max(2, Math.min(10, L * 0.25)), R0 = el.reflect >= 100;
        // an RF metal mirror is the colour of its metal, through and through; an optical one a coated glass
        const MC = { Al: 0xd9dde2, Cu: 0xc87b4a, Au: 0xd8a650, brass: 0xc9a54a, steel: 0xaeb4b9, ideal: 0xe6eaee };
        const up = s.zr > 0 ? s.zr / s.semi : 1;            // an elliptical one: as high as it is
        // a coated mirror: a metal film in the colour it reflects; a dielectric one glass with its coating's colour on its face
        if (mirrorCoated(el)) {
          if (coatOpaque(el.coat)) { const c = spectrumRgb(nm => lookR(el.coat, MIRROR_SUB, nm, 1)), mm = silvered(c); add(...sagSolid(sg, s.semi, lo - t, false, mm, mat.ground(), up)); return g; }
          add(...sagSolid(sg, s.semi, lo - t, false, mat.glass(), mat.ground(), up));
          const look = coatLook(el.coat, MIRROR_SUB);
          if (look) { const f = sagSolid(sg, s.semi, lo - t, false, coatMat(look), coatMat(look), up)[0]; f.renderOrder = 2; f.userData.texs = [f.material.uniforms.uT.value]; add(f); }
          return g;
        }
        if (el.metal && RF_METALS[el.metal]) { const mm = mat.metal(MC[el.metal] || 0xd9dde2, el.metal === 'steel' ? 0.3 : 0.18); add(...sagSolid(sg, s.semi, lo - t, false, mm, mm, up)); return g; }
        add(...sagSolid(sg, s.semi, lo - t, false, R0 ? silvered(metalRgb('Ag')) : Object.assign(mat.metal(0xd8e4ea, 0.05), { transparent: true, opacity: 0.35 + 0.55 * el.reflect / 100 }), mat.ground(), up));
        return g;
      }
      case 'particle': add(particle3(el)); return g;          // the sign alone: it has no body
      case 'screen': {
        const [s] = elementSurfaces(el), sg = sag3(s);
        // a monitor the light goes through is see-through; a dump or a camera is a solid plate
        const face = el.phosphor ? mat.matte(0x1a1f1c) : el.absorb ? mat.matte(0xffb347) : new T.MeshStandardMaterial({ color: 0xffb347, transparent: true, opacity: 0.35, roughness: 0.8, depthWrite: false });
        add(...sagSolid(sg, s.semi, Math.min(sg(0, 0), sg(s.semi, s.semi)) - 1.5, true, face, el.absorb ? mat.anodised() : face));
        if (el.phosphor) add(phosphorMesh(el, sg(0, 0)));
        else if (el.faceMap) { const m = faceMapMesh(el, sg(0, 0)); if (m) add(m); }
        return g;
      }
      case 'source': {
        // a Lamp: a glowing bulb on a short stem
        if (isLedChip(el)) {
          // an LED: its package, the chip glowing on its front; a housing round it, open over its cone
          for (const p of ledPieces(el)) { const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(p.T, 3)); geo.computeVertexNormals(); add(finished(geo, p.T, p.T.length / 9, p.c, -1)); }
          add(mesh(new T.BoxGeometry(-LED_FACE, el.lampD, el.lampD).translate(LED_FACE / 2, 0, 0), mat.glow(el.colour || '#ff3030')));
          if (el.lampCone > 0) { const half = Math.min(89.5, el.lampCone / 2) * Math.PI / 180; add(mesh(new T.SphereGeometry(Math.hypot(LED_BACK, ledHalf(el) * Math.SQRT2) + 1.5, 40, 24, 0, 2 * Math.PI, half, Math.PI - half).rotateZ(-Math.PI / 2), mat.anodised())); }
          return g;
        }
        if (el.lamp) {
          // its shape at its size, glowing in its light: a sphere, a cylinder standing up, a tube lying along its direction
          const r = el.lampFlat ? 2 : Math.max(0.05, el.lampD / 2), L = Math.max(0.05, el.lampL), C = mat.lamp(el.colour || '#ffd060');
          // a cylinder lies along the lamp's direction, then tips up by its tip (90: standing)
          add(mesh(el.lampShape === 'cylinder' ? new T.CylinderGeometry(r, r, L, 24).rotateZ(Math.PI / 2).rotateY(-(isFinite(el.lampTip) ? el.lampTip : 90) * Math.PI / 180) : new T.SphereGeometry(r, 24, 16), C));
          // in a housing: a black can round it, open over the cone it lets out (about its direction, tipped up)
          if (el.lampCone > 0) {
            const half = Math.min(179, el.lampCone / 2) * Math.PI / 180, up = (el.lampFlat ? 0 : n0(el.lampConeUp, 0)) * Math.PI / 180;
            const R = (el.lampShape === 'cylinder' && !el.lampFlat ? Math.hypot(r, L / 2) : r) + 1.5;
            add(mesh(new T.SphereGeometry(R, 40, 24, 0, 2 * Math.PI, half, Math.PI - half).rotateZ(-Math.PI / 2).rotateY(-up), mat.anodised()));
          }
          return g;
        }
        const { L: len, hw, none, chip } = srcBody(el);
        if (laserHoused(el)) {
          // in its housing, on its posts: the solids the trace meets (core/laser-housing.js), and its lettering
          const st = laserStand(el, zOf(el));
          for (const [x, y, z] of laserJacks(el)) add(bncJackAt(x, y, z, true));
          for (const p of laserPieces(el).filter(q => !q.jack).concat(st || [])) {
            const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(p.T, 3));
            const N = creasedNormals(p.T); if (N) geo.setAttribute('normal', new T.BufferAttribute(N, 3)); else geo.computeVertexNormals();
            add(finished(geo, p.T, p.T.length / 9, p.c, p === st ? 2 : -1));
          }
          for (const o of laserLabelMeshes(el)) add(o);
          const r = Math.max(0.6, Math.min(el.width / 2, el.bodyW / 2));
          add(mesh(disc(0.3, r, 0.15), mat.glow(el.colour || '#ff3030')));
          return g;
        }
        // its emitting face glowing; behind it a laser module (a tube, as one is held in a V-clamp), a chip's die, or nothing
        if (chip) add(mesh(disc(len, hw, -len / 2), mat.oxide()));
        else if (!none && (hw < 2 || len < 12)) add(mesh(disc(len, hw, -len / 2), mat.anodised()));
        else if (!none) {
          // a module as they are sold: a brushed steel tube, its ends turned, a black cap round the window in front and the cable's sleeve behind
          const e = 0.06 * hw, a = Math.min(0.72 * hw, Math.max(el.width / 2 + 0.4, 0.3 * hw)), c = 0.8 * hw, gr = 0.05 * hw, gx = -len + 0.35 * hw;
          add(turned([[-len, 0.3 * hw], [-len, hw - e], [-len + e, hw], [gx, hw], [gx + gr, hw - gr], [gx + 3 * gr, hw - gr], [gx + 4 * gr, hw], [-e, hw], [0, hw - e], [0, c]], 'steel'),
            turned([[0, c], [-0.4, c], [-0.4, a + 0.5], [-0.8, a], [-2.4, a]], mat.anodised()), mesh(disc(0.05, a, -2.4), mat.matte(0x08080a)),
            turned([[-len - 0.75 * hw, 0], [-len - 0.75 * hw, 0.14 * hw], [-len - 0.7 * hw, 0.18 * hw], [-len, 0.3 * hw]], mat.matte(0x161616)));
          const nm = Math.round(el.wavelength || 0), wide = 1.1 * hw, l0 = -0.46 * len, l1 = -0.08 * len;
          if (nm > 0) add(wrapped(hw, l0, l1, 0.75, wide, (g, w, h) => { g.fillStyle = 'rgba(30,30,32,0.85)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 ' + Math.round(0.42 * h) + 'px Arial, Helvetica, sans-serif'; g.fillText(nm + ' nm', 0, 0, 0.9 * w); }));
        }
        add(mesh(disc(chip || none ? 0.15 : 0.6, Math.max(chip || none ? 0.15 : 0.6, el.width / 2), chip || none ? 0.075 : 0.3), Object.assign(mat.glow(el.colour || '#ff3030'), { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })));      // (nearer than the module's face just behind it, however far off or slanted it is seen: a wide one flickered)
        return g;
      }
      case 'ccd': {
        // the chip in the front of the camera's body: a black block, its chip in a frame between four screws, its socket behind
        const hw = ccdWidth(el) / 2, hz = ccdHeight(el) / 2, [x0, x1, y0, y1, z0, z1] = partHousing(el), rf = Math.min(y1, z1) - 0.8;
        // (a wavefront sensor: a well in its front with the pixels at the bottom, and the plate of lenslets over it)
        const D = arrDepth(el);
        if (D) {
          const bl = mat.anodised(), pa = hw + 1, pb = hz + 1;
          add(solidOf(hBox(x0, -D - 0.32, y0, y1, z0, z1, 0.6), bl), mesh(boxG(-D - 0.32, x1, pa, y1, z0, z1), bl), mesh(boxG(-D - 0.32, x1, y0, -pa, z0, z1), bl), mesh(boxG(-D - 0.32, x1, -pa, pa, pb, z1), bl), mesh(boxG(-D - 0.32, x1, -pa, pa, z0, -pb), bl));
          const chip = new T.Group(); chip.position.x = -D; chip.add(mesh(boxG(-0.3, 0, -hw, hw, -hz, hz), mat.matte(0x4a5a86)), ccdFace(el, hw, hz)); add(chip);
          add(mesh(boxG(-el.arr.t, 0, -pa, pa, -pb, pb), mat.glass(0xd3e4e8, 0.16)), lensletFace(el.arr.pitch, el.arr.R, pa, pb, 0.02));
          add(mesh(boxG(x0 - 0.6, x0 + 0.2, -4.5, 4.5, -1.6, 1.6), mat.metal(0xb9bdc1, 0.35)), mesh(boxG(x0 - 0.65, x0 - 0.55, -3.9, 3.9, -1.1, 1.1), mat.matte(0x0c0c0c)));
          return g;
        }
        add(solidOf(hBox(x0, x1, y0, y1, z0, z1, 1.2), mat.anodised()));
        if (Math.hypot(hw, hz) + 1 < rf) { const ri = Math.hypot(hw, hz) + 0.8, w = Math.min(0.9, (rf - ri) / 3); add(turned([[x1, rf], [x1 + 0.2, rf - 0.2], [x1 + 0.2, ri], [x1, ri]], mat.anodised()), turned([[x1 + 0.2, ri + w], [x1 + 0.26, ri + w], [x1 + 0.26, ri], [x1, ri]], 'steel')); }
        for (const a of [-1, 1]) for (const b of [-1, 1]) add(mesh(disc(0.1, 1, x1 + 0.05).translate(0, a * (y1 - 2.2), b * (z1 - 2.2)), mat.metal(0xc4c8cc, 0.35)), mesh(boxG(x1 + 0.1, x1 + 0.13, -0.7, 0.7, -0.15, 0.15).translate(0, a * (y1 - 2.2), b * (z1 - 2.2)), mat.matte(0x111111)));
        add(mesh(boxG(-0.32, -0.25, -hw - 1, hw + 1, -hz - 1, hz + 1), mat.matte(0x17181a)), mesh(boxG(-0.3, 0, -hw, hw, -hz, hz), mat.matte(0x4a5a86)), ccdFace(el, hw, hz));
        add(mesh(boxG(x0 - 0.6, x0 + 0.2, -4.5, 4.5, -1.6, 1.6), mat.metal(0xb9bdc1, 0.35)), mesh(boxG(x0 - 0.65, x0 - 0.55, -3.9, 3.9, -1.1, 1.1), mat.matte(0x0c0c0c)));
        return g;
      }
      case 'spectrometer': {
        // its body behind the face, and the entrance on it: a slit (drawn at least half a millimetre wide) or a fibre's core
        const hw = SPEC_W / 2, e = Math.max(0.25, (el.entrance === 'fibre' ? el.core : el.slit) / 2000);
        add(solidOf(hBox(-SPEC_L, 0, -hw, hw, -hw, hw, 1.4), mat.anodised()));
        // its lid, let into the top and held by four screws; what light goes in by, in a plate on the front
        add(solidOf(hBox(-SPEC_L + 3, -3, -hw + 3, hw - 3, hw - 0.5, hw + 0.5, 0.3), mat.anodised()));
        for (const a of [-SPEC_L + 6, -6]) for (const b of [-1, 1]) { const c = capAt(0, 0, 0, 1.3); c.rotation.y = -Math.PI / 2; c.position.set(a, b * (hw - 6), hw + 0.5); add(c); }
        if (e < 3) add(turned([[0, 4.6], [0.12, 4.5], [0.12, 0]], 'steel'), mesh(boxG(0.1, 0.16, -Math.max(0.5, e + 0.3), Math.max(0.5, e + 0.3), -Math.min(3.6, el.entrance === 'fibre' ? e + 0.3 : el.slitH / 2 + 0.4), Math.min(3.6, el.entrance === 'fibre' ? e + 0.3 : el.slitH / 2 + 0.4)), mat.matte(0x101010)));
        add(mesh(el.entrance === 'fibre' ? disc(0.3, e, 0.15) : boxG(0, 0.3, -e, e, -el.slitH / 2, el.slitH / 2), mat.glow('#3f9a63')));
        return g;
      }
      case 'detector': {
        // its chip: a silicon diode's blue-violet film; any other a dark polished grey
        const chip = new T.MeshStandardMaterial({ color: col(DIODE_FACE[el.material] || '#34373c').lerp(col(0x1c2030), 0.6), metalness: 0.55, roughness: 0.16, side: T.DoubleSide });
        const black = mat.anodised(), nickel = mat.metal(0xcfd3d7, 0.28), gold = mat.metal(0xd4af37, 0.25), z0 = zOf(el), level = !el.tip && !el.roll;
        // its hardware, when it has no stock holder of its own (one is a group of bodies beside it): the post, post holder
        // and base the stock holder gives it (core/holders.js: under a housing's middle, or a bare diode's lens mount and
        // adapter ring), and the screw that holds the base down through its slot; when it stands level
        const hardware = () => {
          if (!level || holderOf(el)) return;
          let P = null; try { P = holderPieces(el, z0, 'post', { imperial: project.hardware === 'imperial' }); } catch (err) { P = null; }
          if (!P) return;
          for (const p of P) {
            const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(p.T, 3));
            const N = creasedNormals(p.T); if (N) geo.setAttribute('normal', new T.BufferAttribute(N, 3)); else geo.computeVertexNormals();
            add(mesh(geo, p.colour === '#b9c0c6' ? mat.metal(0xc9ced2, 0.25) : black));
          }
          if (P.axis) add(baseScrew(P.axis[0], P.axis[1] + BASE_SLOT.off, BASE_SLOT.top - z0));
        };
        if (isPdva(el)) { add(pdvaModel(el)); hardware(); return g; }
        const rect = el.areaH > 0, Lr = rect ? Math.hypot(L, el.areaH / 2) : L;            // (a rectangular chip, and the round it fits in)
        const chipOf = () => rect ? boxG(-0.4, 0, -L, L, -el.areaH / 2, el.areaH / 2) : disc(0.4, Math.max(L, 0.5), -0.2);
        if (detHoused(el)) {
          // an amplified photodetector (core/det-housing.js, as the trace meets it): a black anodised box with its corners
          // rounded, the diode behind an SM1-threaded bore in its front; its outputs, power, gain switch and LED on it
          // (a balanced one's is wider, a bore in front of each of its two diodes)
          const addAt = (y, m) => { m.position.y += y; add(m); };
          const pair = isPair(el), W = detWidth(el), Hh = detHeight(el), ats = pair ? [el.sep / 2, -el.sep / 2] : [0], D = DET_HOUSING, x0 = D.front - D.d, zt = D.top, zbot = D.top - Hh, rb = pair ? pairBore(el) : Math.max(D.bore, Lr), xb = -3.4, rc = 5;
          // the box's outline across it (y, z), corners rounded, drawn out along its depth (x): solid behind the diode's can,
          // and in front of it a plate with the bore through it, so the diode shows down the bore
          const outline = (i = 0) => { const s = new T.Shape(), a = -W / 2 + i, b = W / 2 - i, lo = zbot + i, hi = zt - i;
            s.moveTo(a + rc, lo); s.lineTo(b - rc, lo); s.quadraticCurveTo(b, lo, b, lo + rc); s.lineTo(b, hi - rc); s.quadraticCurveTo(b, hi, b - rc, hi);
            s.lineTo(a + rc, hi); s.quadraticCurveTo(a, hi, a, hi - rc); s.lineTo(a, lo + rc); s.quadraticCurveTo(a, lo, a + rc, lo); return s; };
          // (each edge broken by e, so it catches the light)
          const e = 0.9, along = (q, xa, xz) => { const E = new T.ExtrudeGeometry(q, { depth: xz - xa - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 4, curveSegments: 40 }); E.applyMatrix4(ACROSS()); E.translate(xa + e, 0, 0); return E; };
          const plate = outline(); for (const y of ats) { const hole = new T.Path(); hole.absarc(y, 0, rb, 0, 2 * Math.PI, true); plate.holes.push(hole); }
          add(solidOf(along(outline(), x0, xb).getAttribute('position').array, black), solidOf(along(plate, x0 + 2, D.front).getAttribute('position').array, black), ...ats.map(y => mesh(disc(0.05, rb + e, xb + 0.03).translate(0, y, 0), mat.matte(0x101214))));
          // the bore's thread: fine rings down it
          for (const y of ats) for (let k = 0; k < 6; k++) addAt(y, turned([[D.front - 0.5 - k * 0.55 - e, rb + 0.05], [D.front - 0.25 - k * 0.55 - e, rb - 0.35], [D.front - k * 0.55 - e, rb + 0.05]], black));
          // its front, printed in white: a line round it, what it is, and a mark at each side of the bore
          const cv = document.createElement('canvas'), k = 16; cv.width = W * k; cv.height = Hh * k;
          const c = cv.getContext('2d'), at = (y, z) => [(y + W / 2) * k, (zt - z) * k], ink = '#e8eaeb';
          c.strokeStyle = c.fillStyle = ink; c.lineWidth = 0.35 * k; c.lineJoin = 'round';
          { const [a, b] = at(-W / 2 + 3, zt - 3), w = (W - 6) * k, h = (Hh - 6) * k, q = 3 * k; c.beginPath(); c.moveTo(a + q, b); c.arcTo(a + w, b, a + w, b + h, q); c.arcTo(a + w, b + h, a, b + h, q); c.arcTo(a, b + h, a, b, q); c.arcTo(a, b, a + w, b, q); c.closePath(); c.stroke(); }
          for (const y of ats) for (let m = 0; m < 4; m++) { const t = m * Math.PI / 2, u = [Math.cos(t), Math.sin(t)]; c.beginPath(); c.moveTo(...at(y + u[0] * (rb + 1.8), u[1] * (rb + 1.8))); c.lineTo(...at(y + u[0] * (rb + 3.4), u[1] * (rb + 3.4))); c.stroke(); }
          c.textAlign = 'center'; c.textBaseline = 'middle';
          const say = (t, z, mm, w, y = 0) => { c.font = w + ' ' + mm * k + 'px Arial, sans-serif'; c.fillText(t, ...at(y, z), (W - 12) * k); };
          if (pair) { say('+', 0, 6, 600, ats[0] + rb + 7); say('\u2212', 0, 6, 600, ats[1] - rb - 7); }
          say(pair ? 'Balanced detector' : el.qpd ? 'Quadrant detector' : 'Amplified detector', zbot + (pair ? 10.5 : 16), 4, 600);
          if (el.material !== 'custom') say((DETECTOR_MATERIALS[el.material] || {}).name || '', zbot + (pair ? 5.6 : 10), 3, 400);
          const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8;
          const face = new T.Mesh(new T.PlaneGeometry(W, Hh).translate(0, (zt + zbot) / 2, 0).applyMatrix4(ACROSS()).translate(D.front + 0.03, 0, 0), decal(new T.MeshStandardMaterial({ map: tx, transparent: true, depthWrite: false, roughness: 0.7, metalness: 0 })));
          face.receiveShadow = true; face.userData.texs = [tx]; add(face);
          // the diode in its can, set back in the bore
          for (const y of ats) addAt(y, mesh(chipOf(), chip));
          // (a QPD's gap between its quarters: a dark cross on the chip, at least a line to see)
          if (el.qpd) { const gw = Math.max(el.gap / 2, 0.08), dark = mat.matte(0x15181b); add(mesh(boxG(-0.05, 0.03, -L, L, -gw, gw), dark), mesh(boxG(-0.05, 0.03, -gw, gw, -L, L), dark)); }
          for (const y of ats) addAt(y, mesh(lathe([[-3.2, Math.max(Lr + 1.6, 3)], [-3.2, 4.6], [-0.1, 4.6], [-0.1, Math.max(Lr + 1.6, 3)]]), mat.metal(0xd9b45a, 0.35)));
          const bright = brightMetal();
          for (const [jx, jy, jz, back] of detJacks(el)) add(bncJackAt(jx, jy, jz, back));   // (a QPD's three on its back: X, Y and the sum; a balanced one's on its top, each with its name)
          if (pair) {
            const cl = document.createElement('canvas'), q = 16, wide = 86, deep = 5; cl.width = wide * q; cl.height = deep * q;
            const l = cl.getContext('2d'); l.fillStyle = ink; l.textAlign = 'center'; l.textBaseline = 'middle'; l.font = '600 ' + 2.9 * q + 'px Arial, sans-serif';
            [...detJacks(el).map(J => J[1]), detPowerJack(el)[1]].forEach((y, n) => l.fillText(['MON +', 'MON \u2212', 'OUTPUT', 'POWER'][n], (y + wide / 2) * q, deep / 2 * q));
            const tl = new T.CanvasTexture(cl); tl.colorSpace = T.SRGBColorSpace; tl.anisotropy = 8;
            const top = new T.Mesh(new T.PlaneGeometry(wide, deep).rotateZ(Math.PI / 2).translate(D.front - 3.6, 0, zt + 0.03), decal(new T.MeshStandardMaterial({ map: tl, transparent: true, depthWrite: false, roughness: 0.7, metalness: 0 })));
            top.receiveShadow = true; top.userData.texs = [tl]; add(top);
          }
          // its power socket: a round three-pin connector, the pins in a dark insert
          const [px, py] = detPowerJack(el);
          add(mesh(new T.CylinderGeometry(5.2, 5.2, 1.6, 6).rotateX(Math.PI / 2).translate(px, py, zt + 0.8), nickel),
            mesh(new T.CylinderGeometry(4, 4, 7, 40, 1, true).rotateX(Math.PI / 2).translate(px, py, zt + 4.6), bright),
            mesh(new T.CylinderGeometry(3.4, 3.4, 6.2, 32).rotateX(Math.PI / 2).translate(px, py, zt + 4.2), mat.matte(0x16181a)));
          for (let k = 0; k < 3; k++) { const a = Math.PI / 2 + k * 2 * Math.PI / 3; add(mesh(new T.CylinderGeometry(0.45, 0.45, 1.2, 10).rotateX(Math.PI / 2).translate(px + 1.6 * Math.cos(a), py + 1.6 * Math.sin(a), zt + 7.5), gold)); }
          // on its side: the gain switch, a fluted knob with a white line, its steps marked round it, and the power LED
          const xs = x0 + D.d / 2, ys = -W / 2, zk = zbot + 18;
          const knob = new T.CylinderGeometry(5.6, 6, 7.5, 24); knob.translate(xs, ys - 3.75, zk);   // (a cylinder's axis is its y: out of the side)
          const fl = new T.MeshStandardMaterial({ color: 0x1a1c1f, metalness: 0.2, roughness: 0.6, flatShading: true });
          add(mesh(knob, fl), mesh(new T.CylinderGeometry(7.2, 7.2, 1, 40).translate(xs, ys - 0.5, zk), nickel));
          add(mesh(boxG(xs - 0.35, xs + 0.35, ys - 7.56, ys - 7.5, zk + 1, zk + 5.2), mat.matte(0xf2f2f2)));
          for (let k = 0; k < 8; k++) { const a = (-135 + k * 270 / 7) * deg; add(mesh(boxG(-0.25, 0.25, -0.05, 0, 8.6, 10).rotateY(a).translate(xs, ys - 0.02, zk), mat.matte(0xd9d9d9))); }
          add(mesh(new T.CylinderGeometry(2, 2, 0.8, 24).translate(xs, ys - 0.4, zbot + 34), nickel),
            mesh(new T.SphereGeometry(1.4, 16, 10).scale(1, 0.6, 1).translate(xs, ys - 0.9, zbot + 34), mat.glow('#3fd36b')));
          hardware();
          return g;
        }
        // a bare photodiode: its can in its black threaded barrel (core/det-housing.js diodeBarrel), the thread showing
        // along it, a lip round its face, a BNC out of its back for the photocurrent; its lens mount and post are its hardware
        const B = diodeBarrel(el), rl = Math.max(Lr + 0.3, Math.min(B.r - 1.2, Lr + 1.5));
        add(mesh(chipOf(), chip));
        add(mesh(lathe([[-3.2, Math.max(Lr + 0.6, 2.5)], [-3.2, rl], [0.4, rl], [0.4, Math.max(Lr + 0.6, 2.5)]]), nickel));
        add(mesh(lathe([[B.x0, 0], [B.x0, B.r - 0.6], [B.x0 + 0.6, B.r], [B.x1 - 0.6, B.r], [B.x1, B.r - 0.6], [B.x1, rl], [0.45, rl], [0.45, Math.max(Lr + 0.6, 2.5)], [-3.2, Math.max(Lr + 0.6, 2.5)]]), black));   // (open in front: the can and its chip show through the lip)
        for (let x = B.x0 + 1.4; x < B.x1 - 1; x += 0.8) add(mesh(lathe([[x, B.r + 0.01], [x + 0.4, B.r - 0.25], [x + 0.8, B.r + 0.01]]), black));
        const bk = (r, a, b, n, open) => { const c = new T.CylinderGeometry(r, r, b - a, n || 32, 1, !!open); c.rotateZ(Math.PI / 2); c.translate(B.x0 - (a + b) / 2, 0, 0); return c; };
        const bright = new T.MeshStandardMaterial({ color: 0xd8dcdf, metalness: 0.9, roughness: 0.22, side: T.DoubleSide });
        add(mesh(bk(Math.min(7.2, B.r), 0, 2.2, 6), nickel), mesh(bk(5.9, 2.2, 3.4, 40), nickel), mesh(bk(4.8, 3.4, 12.6, 40, true), bright), mesh(bk(4.05, 3.4, 12.6, 40, true), mat.metal(0x8d9399, 0.35)),
          mesh(bk(3.2, 3.4, 10.4), mat.matte(0xe9e6dc)), mesh(bk(0.55, 10.4, 11.6, 12), mat.metal(0xd4af37, 0.25)));
        for (const s of [-1, 1]) add(mesh(new T.CylinderGeometry(0.75, 0.75, 1.6, 12).translate(B.x0 - 10.2, s * 5.5, 0), bright));
        hardware();
        return g;
      }
      case 'fibre': {
        // a bare tip's white ceramic ferrule, or a collimator's steel barrel, its lens set in the front of it
        const r = el.coll > 0 ? L + 2.5 : Math.max(L, 1.25), len = el.coll > 0 ? Math.max(el.coll * 1.4, 10) : 10;
        if (el.coll > 0) add(turned([[-len, 0], [-len, r - 0.8], [-len + 0.8, r], [-0.62 * len, r], [-0.62 * len + 0.4, r - 0.4], [-0.5 * len, r - 0.4], [-0.5 * len + 0.4, r], [-0.4, r], [0, r - 0.4], [0, L + 0.6], [-0.5, L + 0.1], [-1.4, L + 0.1]], 'steel'), mesh(disc(0.05, L + 0.1, -1.45), mat.matte(0x101214)), mesh(disc(0.8, L, -0.5), mat.glass(0xcfe6e2, 0.22)));
        else add(turned([[-len, 0], [-len, r], [-0.3, r], [0, r - 0.3], [0, 0]], mat.matte(0xe9e7e1)));
        // the black boot its fibre comes out of the back by
        add(turned([[-len - 9, 0.6], [-len - 9, 1.1], [-len - 3, 1.9], [-len, 2.1], [-len, 0]].map(([x, q]) => [x, Math.min(q, r)]), mat.matte(0x1b1c1e)));
        // (its fibre is laid from the back of the ferrule, along its route: see wires)
        add(mesh(disc(0.3, Math.max(0.3, el.core * 5e-4), 0.15), mat.glow('#ffb347')));
        return g;
      }
      case 'waveplate': case 'polariser': {
        if (el.mod) { add(mesh(disc(1.5, L), mat.glass(parseInt(MOD_COLOURS[el.mod.colour || 'grey'].slice(1), 16), 0.45))); return g; }   // a mod's polarisation plate
        const pol = el.type === 'polariser';
        add(mesh(disc(pol ? 2.5 : 1.5, L), mat.glass(pol ? 0x55585e : 0xd3e4e8, pol ? 0.5 : 0.18)));
        // the axis across the face: p along the bench, s up
        const a = (el.axis || 0) * deg, bar = boxG(-0.1, 0.1, -L * 0.9, L * 0.9, -0.25, 0.25); bar.rotateX(a); bar.translate(pol ? 1.35 : 0.85, 0, 0);
        add(mesh(bar, mat.matte(pol ? 0xe6e6e2 : 0x2f7d8f)));
        return g;
      }
      case 'filter': {
        // the colour of what it passes, by its own transmission; a dichroic's faces show what it sends back
        if (el.mod || el.ftype === 'nd') { add(mesh(disc(2, L), mat.glass(filterColour(el), 0.5))); return g; }
        const pass = spectrumRgb(nm => filterT(el, nm)), top = Math.max(0.05, ...pass);
        add(mesh(disc(2, L), mat.glass(new T.Color(...pass.map(v => 0.15 + 0.85 * v / top)), 0.5)));
        if (el.reflect) { const back = spectrumRgb(nm => 1 - filterT(el, nm)), look = { rgb: back, steps: 1, top: Math.max(...back) }; for (const x of [-1.03, 1.03]) add(coatShell(disc(0.01, L, x), look)); }
        return g;
      }
      case 'mask': if (el.grin) { const Dg = grinDesign(el.grin, el.length); add(mesh(disc(isFinite(Dg.tTot) ? Dg.tTot : 2, L), mat.glass(0xf2f2ec, 0.55))); return g; }
        add(mesh(disc(1.5, L), mat.glass(el.mod ? parseInt(MOD_COLOURS[el.mod.colour || 'grey'].slice(1), 16) : 0xd9d2c0, 0.3))); return g;
      case 'gain': {
        // pumped, it fluoresces across its line: the more gain a pass, the brighter. Only the part of the line the eye sees
        // shows (Ti:sapphire's red wing; Nd:YAG's 1064 nm none at all), in its colour (core/looks.js gainGlow)
        const GH = GAIN_HOSTS[el.host], m = GH && GH.colour ? mat.glass(GH.colour, GH.opacity) : mat.glass(0xff6a3d, 0.45), lit = Math.log(Math.max(1, el.g0 || 1)) / Math.LN10;
        const gl = lit > 0 ? gainGlow(el.centre, el.fwhm) : null;
        if (gl) { m.emissive = new T.Color(...gl.rgb); m.emissiveIntensity = Math.min(0.9, (0.15 + 0.6 * lit) * gl.seen); }
        add(mesh(disc(4, L), m)); return g;
      }
      case 'faraday': case 'isolator': {
        // (its housing a tube, its crystal in the bore)
        const R = rotatorOD(el) / 2, t = rotatorLength(el);
        // (black, its ends turned: a rotator's of steel, an isolator's the two polarisers' own rings; the way it lets light by in white on it)
        const h = t / 2, e = Math.min(0.6, 0.08 * R), w = Math.min(0.24 * t, 5), iso = el.type === 'isolator', gr = Math.min(0.5, 0.05 * R);
        add(turned([[-h + w, L], [-h + w, R - gr], [-h + w + 0.5, R], [h - w - 0.5, R], [h - w, R - gr], [h - w, L]], mat.anodised()));
        for (const k of [-1, 1]) add(turned([[k * (h - w), R - gr], [k * (h - w + 0.4), R - gr], [k * (h - w + 0.6), R], [k * (h - e), R], [k * h, R - e], [k * h, L + e], [k * (h - e), L], [k * (h - w), L]], iso ? mat.anodised() : 'steel'));
        add(turned([[-h + w, L], [h - w, L]], mat.matte(0x101010)), mesh(disc(t * 0.6, L), mat.glass(0xdfeedd, 0.2)));
        add(wrapped(R, -h + w + 0.6, h - w - 0.6, 0.7, 0.9 * R, (c, x, y) => { const q = 0.42 * x, v = 0.09 * y, b = Math.min(0.28 * y, 0.5 * q); c.fillStyle = '#f2f2ee'; c.beginPath(); c.moveTo(-q, -v); c.lineTo(q - 1.4 * b, -v); c.lineTo(q - 1.4 * b, -b); c.lineTo(q, 0); c.lineTo(q - 1.4 * b, b); c.lineTo(q - 1.4 * b, v); c.lineTo(-q, v); c.fill(); }));
        return g;
      }
      case 'stop': {
        const b = el.outer / 2, o = el.offset || 0, m = mat.anodised();
        if (el.pinhole) {
          // a thin foil with its hole, in a black ring
          const ri = Math.max(0.45 * b, Math.min(0.9 * b, Math.abs(o) + el.aperture / 2 + 1)), R = shapeOf(circle(b)), F = shapeOf(circle(ri));
          R.holes.push(circle(ri)); F.holes.push(circle(el.aperture / 2, o));
          add(mesh(plateShape(R, 2.5), m), mesh(plateShape(F, 0.1), mat.ground()));
        } else if (el.shape === 'round' && !o && b - el.aperture / 2 > 3 && b > 6) add(...irisMeshes(b, el.aperture / 2));
        else if (el.shape === 'round') { const s = shapeOf(circle(b)); s.holes.push(circle(el.aperture / 2, o)); add(mesh(plateShape(s, 1.5), m)); }
        else if (el.shape === 'disc') add(mesh(plateShape(shapeOf(circle(el.aperture / 2, o)), 1.5), m));
        // a disc with its slits through it, or a blade: the solids of core/part-solids.js (a razor's blade is bare steel)
        else for (const p of partSolids(el)) add(solidOf(p.T, el.shape === 'knife' ? 'steel' : m));
        return g;
      }
      case 'block': {
        // a stack of blackened blades, their edges the way the light comes, between two black plates: the solids the trace meets
        // (core/part-solids.js), the blades' edges and the plate's lettering drawn on them
        const { blades, ends, plates, rivets, screw } = blockPieces(el), X = el.depth / 2, Y = el.length / 2, Z = el.height / 2, y1 = 0.86 * Y, x1 = X - Math.min(2, 0.2 * X), top = Z + 1.2;
        add(solidOf(blades, new T.MeshStandardMaterial({ color: 0x020203, roughness: 1, metalness: 0, envMapIntensity: 0.35, side: T.DoubleSide })), solidOf(ends, 'steel'), solidOf(plates, mat.anodised()), solidOf(rivets, 'steel'), solidOf(screw, mat.anodised()));
        const n = Math.max(4, Math.min(60, Math.round(2 * Z / 0.5))), E = [], B = [];
        for (let k = 1; k < n; k++) { const z = -Z + 2 * Z * k / n; for (const q of [1, -1]) { E.push(q * (X + 0.03), -y1, z, q * (X + 0.03), y1, z); B.push(-x1, q * (Y + 0.03), z, x1, q * (Y + 0.03), z); for (const w of [1, -1]) B.push(w * (x1 + 0.03), q * y1, z, w * (x1 + 0.03), q * Y, z); } }
        const lines = (P, c, o) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); const m = new T.LineSegments(g, new T.LineBasicMaterial({ color: col(c), transparent: true, opacity: o })); m.raycast = () => {}; return m; };
        add(lines(E, 0x3a3d41, 0.22), lines(B, 0x2a2c2f, 0.5));
        const rs = Math.min(4.5, 0.8 * X);
        add(mesh(new T.CylinderGeometry(0.5 * rs, 0.5 * rs, 0.04, 6).rotateX(Math.PI / 2).translate(0, 0, top + 4.02), mat.matte(0x0b0c0d)));
        // its warning, along the front edge of the plate
        const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64;
        const c = cv.getContext('2d'); c.fillStyle = '#e9ebec'; c.font = '600 40px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('CAUTION: MAY BE HOT', 256, 34);
        const tx = new T.CanvasTexture(cv); tx.anisotropy = 8; if ('colorSpace' in tx) tx.colorSpace = T.SRGBColorSpace;
        const w = Math.min(1.5 * Y, 10 * (X - 0.5)), pl = new T.PlaneGeometry(w, w / 8); pl.rotateZ(Math.PI / 2); pl.translate(X + 0.6 - w / 16 - 0.3, 0, top + 0.05);
        const words = new T.Mesh(pl, new T.MeshStandardMaterial({ map: tx, transparent: true, roughness: 0.7, metalness: 0, depthWrite: false })); words.userData.texs = [tx]; words.raycast = () => {}; add(words);
        return g;
      }
      case 'cube': {
        const a = el.size / 2;
        add(mesh(boxG(-a, a, -a, a, -a, a), mat.of(el.material)));
        // its outer faces' coating, where that has a colour
        const look = coatLook(el.coat, el.material);
        if (look) for (let k = 0; k < 4; k++) { const f = new T.PlaneGeometry(el.size, el.size); f.rotateY(Math.PI / 2); f.translate(a + 0.03, 0, 0); f.rotateZ(k * Math.PI / 2); add(coatShell(f, look)); }
        const p = new T.PlaneGeometry(el.size * Math.SQRT2, el.size); p.rotateX(Math.PI / 2); p.rotateZ(Math.PI / 4);
        add(mesh(p, Object.assign(inRoom(mat.metal(0xd8e4ea, 0.1)), { transparent: true, opacity: 0.12 + 0.3 * (el.reflect || 50) / 100, envMapIntensity: 0.8, depthWrite: false })));
        return g;
      }
      case 'prism': add(mesh(upright(polyVerts(el), el.size), mat.of(el.material))); if (el.lenslets) add(lensletFace(el.lenslets.pitch, el.lenslets.R, el.size / 2, el.size / 2, el.thickness / 2 + 0.02)); return g;
      case 'stl': {
        // its own triangles, at its scale, in its own frame (the group turns it as the trace does)
        const M = meshOf(el); if (!M || !M.n) return g;
        const sc = el.scale || 1, P = new Float32Array(9 * M.n);
        for (let i = 0; i < P.length; i++) P[i] = M.T[i] * sc;
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(P, 3));
        const N = M.n <= 150000 ? creasedNormals(P, !!el.stock) : null;                      // (a very large body: each triangle flat, as before)
        if (N) geo.setAttribute('normal', new T.BufferAttribute(N, 3)); else geo.computeVertexNormals();
        // a clear one as glass, tinted by its colour
        if (el.material) { add(mesh(geo, mat.glass(el.colour && el.colour !== '#8a8f96' ? el.colour : 0xa9d8e6, 0.3))); return g; }
        // an opaque one, imported or a stock holder's piece; ground along a stock piece's z, an imported one's longest side
        // (a stock holder's knob, in the colour it comes in, as a knob is made; its screw steel)
        if (el.stock && KNOB_PIECES.has(el.stock.piece) && KNOB_COLOURS.has(el.colour)) { geo.dispose(); add(...knobbed(P, M.n, !!el.stock.adj)); return g; }
        // (a rotation mount's scale and the line it is read against, raised a hair in the file, are white; the scale's figures drawn on the dial)
        const dial = el.stock && el.stock.style === 'turn' && (el.stock.piece === 'ring' || el.stock.piece === 'mount') && el.stock.kind === 'ring' ? dialled(P, M.n, el.stock.piece === 'ring') : null;
        if (dial) { add(...dial); return g; }
        add(finished(geo, P, M.n, el.colour || '#8a8f96', el.stock ? 2 : -1));
        // (a post holder's base: the screw through its slot)
        const S = el.stock;
        if (S && S.piece === 'base' && S.axis && S.at && typeof S.zabs === 'number') add(baseScrew(S.axis[0] - S.at[0], S.axis[1] + BASE_SLOT.off - S.at[1], BASE_SLOT.top - S.zabs));
        return g;
      }
      case 'crystal': { const G = crystalGeom(el), hz = 2 * Math.max(...G.outline.map(p => Math.abs(p[1]))); add(mesh(upright(G.outline, hz), mat.glass(0xece9f2, 0.2))); return g; }
      case 'grating': {
        const refl = el.mode === 'reflect';
        add(mesh(boxG(refl ? -6 : -1.5, 0, -L, L, -L, L), refl ? mat.ground() : mat.glass(0xe4e9ea, 0.2)));
        // its ruled face: the room's light spread into colours by its own lines (grooves up and down, so along the bench)
        add(sheenFace(L, L, 0.02, { n: [2 * L * el.lpmm, 1], pitch: [1e6 / el.lpmm, 0], base: refl ? [0.42, 0.43, 0.47] : [0, 0, 0], cell: refl ? [0.55, 0.56, 0.6] : [0, 0, 0], two: !refl, glass: !refl, gain: refl ? 0.45 : 0.3 }));
        return g;
      }
      case 'aom': case 'eom': {
        // its crystal in a black housing open where the light goes, its drive's socket at one side
        const eo = el.type === 'eom', hz = eo ? Math.max(1.5, L * 0.5) : L * 0.6, [x0, x1, y0, y1, z0, z1] = partHousing(el), t = x1 - x0;
        const s = shapeOf(rectP(y0 + 0.5, y1 - 0.5, z0 + 0.5, z1 - 0.5)); s.holes.push(rectP(-L - 0.3, L + 0.3, -hz - 0.3, hz + 0.3));
        const shell = new T.ExtrudeGeometry(s, { depth: t - 1, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.5, bevelSegments: 3 }); shell.translate(0, 0, x0 + 0.5); shell.applyMatrix4(ACROSS()); add(mesh(shell, mat.anodised()));
        const c = eo ? 6 : 4; add(mesh(boxG(-c, c, -L, L, -hz, hz), mat.glass(eo ? 0xeceff0 : 0xf3efdb, 0.2)));
        if (eo) add(mesh(boxG(-c, c, -L, L, hz, hz + 0.25), mat.metal(0xe0b84a, 0.3)), mesh(boxG(-c, c, -L, L, -hz - 0.25, -hz), mat.metal(0xe0b84a, 0.3)));
        else add(mesh(boxG(-3, 3, L, L + 0.28, -hz, hz), mat.metal(0xe0b84a, 0.3)));
        add(smaAt(0, y1, 0));
        for (const a of [y0 + 1.5, y1 - 1.5]) for (const b of [z0 + 1.5, z1 - 1.5]) add(capAt(x1, a, b, 0.8));
        return g;
      }
      case 'cell': {
        const H = el.cellLen / 2, tube = new T.CylinderGeometry(L, L, 2 * H, 48, 1, true); tube.rotateZ(-Math.PI / 2);
        add(mesh(tube, mat.glass(0x6c7f86, 0.09)), mesh(disc(1.2, L, -H), mat.glass(0x6f8a90, 0.13)), mesh(disc(1.2, L, H), mat.glass(0x6f8a90, 0.13)));
        const stem = new T.CylinderGeometry(2.5, 2.5, Math.min(8, L * 0.5), 24); stem.rotateX(Math.PI / 2); stem.translate(0, 0, L + Math.min(8, L * 0.5) / 2);   // its stem up, where the metal sits
        add(mesh(stem, mat.glass(0xe9e8ef, 0.25)));
        return g;
      }
      case 'nlc': { const H = el.nlLen / 2, hz = Math.max(0.5, L * 0.3); add(mesh(boxG(-H, H, -L, L, -hz, hz), mat.glass(0xdcebe6, 0.2))); return g; }   // lithium niobate and KTP are clear: the light in it shows
      case 'link': {
        const p = new T.PlaneGeometry(2 * L, 2 * L); p.rotateY(Math.PI / 2);
        add(new T.Mesh(p, new T.MeshBasicMaterial({ color: 0x7fdcff, transparent: true, opacity: 0.12, side: T.DoubleSide, depthWrite: false })));
        add(new T.LineSegments(new T.EdgesGeometry(p), new T.LineDashedMaterial({ color: 0x7fdcff, dashSize: 3, gapSize: 2 })).computeLineDistances());
        return g;
      }
      case 'chopper': {
        // the wheel across the beam, a gap over the beam (shown open, as on the bench), its motor behind; its outline one
        // simple loop, blade out and back round the hub, so the blades are filled (through the centre each time, they were not)
        const Rw = 2 * L + 5, yc = -(L + 5), n = 8, D0 = clamp((el.duty || 50) / 100, 0.05, 0.95), gap = 2 * Math.PI * D0 / n, m = mat.anodised();
        const Rh = Rw * 0.3, s = new T.Shape();
        for (let k = 0; k < n; k++) {
          const a0 = Math.PI / 2 + gap / 2 + k * 2 * Math.PI / n, a1 = a0 + 2 * Math.PI / n - gap;
          if (k) s.absarc(0, 0, Rh, a0 - gap, a0, false); else s.moveTo(Rh * Math.cos(a0), Rh * Math.sin(a0));
          s.lineTo(Rw * Math.cos(a0), Rw * Math.sin(a0)); s.absarc(0, 0, Rw, a0, a1, false); s.lineTo(Rh * Math.cos(a1), Rh * Math.sin(a1));
        }
        s.absarc(0, 0, Rh, Math.PI / 2 + gap / 2 - gap + 2 * Math.PI, Math.PI / 2 + gap / 2 + 2 * Math.PI, false);
        const wheel = plateShape(s, 1, 1.5); wheel.translate(0, yc, 0);
        add(mesh(wheel, m), mesh(plateShape(shapeOf(circle(Rw * 0.3)), 1.2, 1.5).translate(0, yc, 0), m), mesh(disc(10, 6, -4.5).translate(0, yc, 0), mat.anodised()));
        return g;
      }
    }
    return null;
  }
  /* A body's normals, for its shading: at each corner of each triangle, the triangles round that point that turn less
     than 40 degrees from this one are averaged (by their area), so a round surface made of flat strips is shaded as
     round, and an edge sharper than that stays an edge. P: the triangles' corners, nine numbers each. */
  /* (soft: a machined part's, its edges broken by a narrow chamfer (core/holders.js). A strip as wide as those are (BEVEL) takes, at each
     side, the way the wide face beside it faces, and turns from the one to the other across it: shaded as an edge rounded
     over, it catches a line of light whichever way it is seen; the wide faces stay flat up to it) */
  const BEVEL = 0.4 * Math.SQRT2;
  function creasedNormals(P, soft) {
    const n = P.length / 9, F = new Float32Array(3 * n), N = new Float32Array(P.length), at = new Map(), cosMax = Math.cos(40 * Math.PI / 180);
    let lo = Infinity, hi = -Infinity; for (let i = 0; i < P.length; i++) { if (P[i] < lo) lo = P[i]; if (P[i] > hi) hi = P[i]; }
    const q = 1e5 / Math.max(1e-9, hi - lo), key = i => Math.round((P[i] - lo) * q) + ',' + Math.round((P[i + 1] - lo) * q) + ',' + Math.round((P[i + 2] - lo) * q);
    for (let f = 0; f < n; f++) {
      const i = 9 * f, ux = P[i + 3] - P[i], uy = P[i + 4] - P[i + 1], uz = P[i + 5] - P[i + 2], vx = P[i + 6] - P[i], vy = P[i + 7] - P[i + 1], vz = P[i + 8] - P[i + 2];
      F[3 * f] = uy * vz - uz * vy; F[3 * f + 1] = uz * vx - ux * vz; F[3 * f + 2] = ux * vy - uy * vx;       // (as long as twice its area)
      for (let c = 0; c < 3; c++) { const k = key(i + 3 * c); let l = at.get(k); if (!l) at.set(k, l = []); l.push(f); }
    }
    const len = f => Math.hypot(F[3 * f], F[3 * f + 1], F[3 * f + 2]);
    const thin = soft && Uint8Array.from({ length: n }, (_, f) => { const e = (a, b) => Math.hypot(P[9 * f + a] - P[9 * f + b], P[9 * f + a + 1] - P[9 * f + b + 1], P[9 * f + a + 2] - P[9 * f + b + 2]); const L = [e(0, 3), e(3, 6), e(6, 0)]; return L.some(l => Math.abs(l - BEVEL) < 0.01) && len(f) / Math.max(1e-9, ...L) < BEVEL + 0.02 ? 1 : 0; }), cosThin = Math.cos(75 * Math.PI / 180);
    for (let f = 0; f < n; f++) {
      const lf = len(f);
      for (let c = 0; c < 3; c++) {
        let x = 0, y = 0, z = 0;
        for (const g of at.get(key(9 * f + 3 * c))) {
          const lg = len(g), d = F[3 * f] * F[3 * g] + F[3 * f + 1] * F[3 * g + 1] + F[3 * f + 2] * F[3 * g + 2];
          if (g === f || (lf > 0 && lg > 0 && d >= (soft && thin[f] ? cosThin : cosMax) * lf * lg && !(soft && !thin[f] && thin[g] && d < 0.94 * lf * lg))) { x += F[3 * g]; y += F[3 * g + 1]; z += F[3 * g + 2]; }
        }
        const l = Math.hypot(x, y, z) || 1, o = 9 * f + 3 * c;
        N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l;
      }
    }
    return N;
  }
  /* A name shows where there is room for it, just over its part: one that would lie on another's is left out, the nearer the
     camera the sooner served. The chosen parts' names and the one pointed at always show, first; where two of those would
     meet, the second steps up. Worked out each time the view is drawn (forty names: a few hundredths of a millisecond). */
  function spreadNames(camera) {
    const G = R.groups.names, n = G ? G.children.length : 0; if (!n) return;
    const W = R.w, H = R.h, rows = [], v = R.nameV || (R.nameV = new T.Vector3());
    for (const sp of G.children) {
      v.copy(sp.position).project(camera);
      const [w, h] = sp.userData.px, x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H, id = sp.userData.id;
      sp.center.y = 0; sp.visible = v.z < 1 && x + w / 2 > 0 && x - w / 2 < W && y > 0 && y - h < H;     // (ahead of the camera and on the canvas)
      if (sp.visible) rows.push({ sp, x0: x - w / 2, x1: x + w / 2, y, h, z: v.z, first: id === selectedId || extraSel.has(id) ? 0 : id === R.nameAt ? 1 : 2 });
    }
    rows.sort((a, b) => a.first - b.first || a.z - b.z);
    const placed = [], clear = r => { for (const b of placed) if (r.x0 < b.x1 && b.x0 < r.x1 && r.y - r.h < b.y && b.y - b.h < r.y) return false; return true; };
    for (const r of rows) {
      if (r.first < 2) for (const y = r.y; r.y > y - 8 * (r.h + 3) && !clear(r); r.y -= r.h + 3) r.sp.center.y -= (r.h + 3) / r.h;
      else if (!clear(r)) { r.sp.visible = false; continue; }
      placed.push(r);
    }
  }
  /* A screen's particle (the Trap and Scattering tabs'), where the light meets the screen: its shape, its proportions
     and its axis as set, in its material's colour, and far larger than life: nanometres would not show on a bench in
     millimetres, so it is a sign that keeps its size on the page, its longest side PARTICLE_PX long close in; zoomed
     out it is never larger than PARTICLE_MM3 on the bench, down to PARTICLE_MIN3 px (particleSizes, each frame). Its axis is given on the bench, not on the screen: the model is turned
     back by the screen's own pose each time the screen is placed (benchAxis). */
  const PARTICLE_PX = 36, PARTICLE_MM3 = 1, PARTICLE_MIN3 = 10;      // close in 36 px; never larger than 1 mm on the bench, down to 10 px
  const PARTICLE_COL = { Au: 0xd8a650, Ag: 0xdfe3e6, Al: 0xc9ced3 };
  function particle3(el) {
    const shape = ['cylinder', 'capsule', 'spheroid'].includes(el.trapShape) ? el.trapShape : 'sphere';
    const D = Math.max(1, 2 * el.trapR), Lr = shape === 'sphere' ? D : Math.max(shape === 'capsule' ? D : 1, el.trapLen || D);
    const k = 1 / Math.max(D, Lr), r = Math.max(1 / 16, D * k / 2), L = Math.max(1 / 8, Lr * k);      // its longest side 1: scaled each frame
    const m = PARTICLE_COL[el.trapMat] ? mat.metal(PARTICLE_COL[el.trapMat], 0.25) : new T.MeshStandardMaterial({ color: col(0xdff1f7), roughness: 0.15, metalness: 0, emissive: col(0x6fb7cf), emissiveIntensity: 0.25 });
    const ax = new T.Group(); ax.userData.benchAxis = [(particleAz(el) || 0) * deg, (el.trapTilt || 0) * deg]; ax.userData.particle = { shape, r, L };
    const lie = geo => mesh(geo.rotateZ(Math.PI / 2), m);                       // a cylinder is made standing: laid along x, the axis
    if (shape === 'sphere') ax.add(mesh(new T.SphereGeometry(r, 28, 18), m));
    else if (shape === 'spheroid') { const s = mesh(new T.SphereGeometry(1, 28, 18), m); s.scale.set(L / 2, r, r); ax.add(s); }
    else if (shape === 'cylinder') ax.add(lie(new T.CylinderGeometry(r, r, L, 28)));
    else {
      const mid = Math.max(0, L - 2 * r);
      if (mid > 0) ax.add(lie(new T.CylinderGeometry(r, r, mid, 28, 1, true)));
      for (const sgn of [-1, 1]) { const c = mesh(new T.SphereGeometry(r, 28, 18), m); c.position.x = sgn * mid / 2; ax.add(c); }
    }
    ax.traverse(o => { o.castShadow = false; });          // a sign, not a body on the table
    return ax;
  }
  // the sign's length (mm) at a distance d along the view, as particleSizes sizes it
  const particleLen = (k, d) => { const s = k * Math.abs(d); return Math.max(1e-4, Math.max(Math.min(s, PARTICLE_MM3), s * PARTICLE_MIN3 / PARTICLE_PX)); };
  function particleSizes(camera) {
    const k = 2 * Math.tan(camera.fov * deg / 2) / Math.max(1, R.h) * PARTICLE_PX, v = new T.Vector3(), w = camera.getWorldDirection(new T.Vector3());
    for (const p of R.groups.parts.children) for (const o of p.children) if (o.userData.particle) o.scale.setScalar(particleLen(k, v.copy(p.position).sub(camera.position).dot(w)));
    // a particle's radiation pattern (scatLobeMeshes): its largest radius LOBE_K signs
    if (R.groups.light) for (const o of R.groups.light.children) if (o.userData.lobe) o.scale.setScalar(LOBE_K * Math.max(1e-4, Math.min(k * Math.abs(v.copy(o.position).sub(camera.position).dot(w)), PARTICLE_MM3)));   // (the sign's length close in, never more than its 1 mm: 5 mm at most, smaller with the bench zoomed out)
  }
  /* the pieces of a placed part that keep to the bench's directions, turned back by the part's own turn */
  const benchAxes = p => { for (const o of p.children) if (o.userData.benchAxis) { const [az, tl] = o.userData.benchAxis; o.quaternion.copy(p.quaternion).invert().multiply(new T.Quaternion().setFromEuler(new T.Euler(0, -tl, az, 'ZYX'))); } };

  /* a name, drawn the same size on screen however far away */
  function label(text, colour) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), fs = 26;
    g.font = '600 ' + fs + 'px system-ui, sans-serif';
    const w = Math.ceil(g.measureText(text).width) + 16;
    c.width = w; c.height = fs + 14;
    // a dark tag on the dark bench, a light one on paper
    const paper = benchLight();
    g.font = '600 ' + fs + 'px system-ui, sans-serif'; g.fillStyle = paper ? 'rgba(255,253,250,0.86)' : 'rgba(16,20,23,0.6)'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = colour ? (paper ? '#007893' : colour) : paper ? '#1c1d1f' : '#e8edf0'; g.textBaseline = 'middle'; g.fillText(text, 8, c.height / 2 + 1);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    const sp = new T.Sprite(new T.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, transparent: true }));
    const k = 2 * Math.tan(R.camera.fov * deg / 2) / Math.max(1, R.h) * 0.5;      // css px to the sprite's units, at half the canvas's resolution
    sp.scale.set(c.width * k, c.height * k, 1); sp.center.set(0.5, 0); sp.renderOrder = 10;
    sp.userData.px = [c.width / 2, c.height / 2];        // its size on the screen, css px
    return sp;
  }

  /* A screen's diffraction pattern on its face: the Diffraction tab's irradiance map, in its colours
     and scale (lin or log), where the light lands, cut to the face. x along its normal, y across, z up */
  /* (its picture is made once for a field and scale and kept with the field, faceCvs: a map of a million points coloured
     point by point at every step of a sweep held the page over half a second a step. The colours from a table of 256.) */
  const faceCvs = new WeakMap();
  let faceLut = null;
  function faceCanvas(M, dec) {
    const kept = faceCvs.get(M) || {}, k = 'dec' + dec;
    if (kept[k]) return kept[k];
    if (!faceLut) { faceLut = new Uint8Array(256 * 3); for (let i = 0; i < 256; i++) { const c = magma(i / 255); faceLut[3 * i] = c[0]; faceLut[3 * i + 1] = c[1]; faceLut[3 * i + 2] = c[2]; } }
    const n = M.n;
    let pk = 0, pi = 0; for (let i = 0; i < M.v.length; i++) { if (M.v[i] > pk) pk = M.v[i]; if (M.inc[i] > pi) pi = M.inc[i]; }
    pk = Math.max(pk, 0.02 * pi) || 1;
    const cv = document.createElement('canvas'); cv.width = cv.height = n;
    const cx = cv.getContext('2d'), img = cx.createImageData(n, n), d = img.data;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let v = M.v[j * n + i] / pk;
      if (dec) v = Math.max(0, 1 + Math.log10(Math.max(v, 1e-12)) / dec);
      const q = 3 * Math.round(255 * Math.min(1, Math.max(0, v))), o = ((n - 1 - j) * n + i) * 4;
      d[o] = faceLut[q]; d[o + 1] = faceLut[q + 1]; d[o + 2] = faceLut[q + 2]; d[o + 3] = 255;
    }
    cx.putImageData(img, 0, 0);
    kept[k] = cv; faceCvs.set(M, kept);
    return cv;
  }
  function faceMapMesh(el, x0) {
    const r = diffractionLater(el), D = r && r.D;
    if (!D || !D.map) return null;
    const M = D.map, L = el.length / 2, cv = faceCanvas(M, fieldDec(el.mapScale));
    // the map's rectangle on the face, cut to the face's square
    const u0 = Math.max(M.u0, -L), u1 = Math.min(M.u1, L), v0 = Math.max(M.v0, -L), v1 = Math.min(M.v1, L);
    if (!(u1 > u0 && v1 > v0)) return null;
    const fu = u => (u - M.u0) / (M.u1 - M.u0), fv = v => (v - M.v0) / (M.v1 - M.v0), x = x0 + 0.05;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute([x, u0, v0, x, u1, v0, x, u1, v1, x, u0, v1], 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute([fu(u0), fv(v0), fu(u1), fv(v0), fu(u1), fv(v1), fu(u0), fv(v1)], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.magFilter = T.LinearFilter;
    const paint = o => new T.MeshBasicMaterial(Object.assign(o, { side: T.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    const m = new T.Mesh(geo, paint({ map: tex }));
    m.userData.faceMap = el.id;
    // a map smaller than the face (it reaches as far as there is light): the rest of the face in the map's own dark, so a
    // screen is painted to its edge whatever the light on it, not framed in its bare colour by one map and not by another
    const U = [-L, u0, u1, L], V = [-L, v0, v1, L], at = [];
    // (a grid of nine cells, the map the middle one, so their edges share corners and no seam shows)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if ((i !== 1 || j !== 1) && U[i + 1] - U[i] > 1e-9 && V[j + 1] - V[j] > 1e-9) at.push(...[[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].map(([a, b]) => 4 * (i + a) + j + b));
    if (at.length) {
      const g = new T.BufferGeometry(), dark = new T.Color();
      dark.setRGB(faceLut[0] / 255, faceLut[1] / 255, faceLut[2] / 255, T.SRGBColorSpace);
      g.setAttribute('position', new T.Float32BufferAttribute(U.flatMap(u => V.flatMap(v => [x, u, v])), 3));
      g.setIndex(at);
      m.add(new T.Mesh(g, paint({ color: dark })));
    }
    return m;
  }
  /* a phosphor screen's glow on its face, the whole square: its picture is repainted each frame as the glow
     moves on (ui/phosphor.js), so the model itself is kept */
  function phosphorMesh(el, x0) {
    const L = el.length / 2, x = x0 + 0.05, cv = phosphorCanvas(el).cv;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute([x, -L, -L, x, L, -L, x, L, L, x, -L, L], 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.magFilter = T.LinearFilter;
    phosphorTexture(el, tex);
    const m = new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.userData.phosphor = el.id; m.userData.texs = [tex];
    return m;
  }
  // what the screens painted with their pattern show now: the scene is built again when it changes
  // (the screen's field looked up first, so a step's pattern kept by a sweep is the key at once: found only as the scene
  // was built, the key changed after it and every step was built twice)
  const faceMapsKey = () => project.elements.filter(e => e.type === 'screen' && e.faceMap && e.bench === project.tab).map(e => {
    diffractionLater(e);
    const c = popScreenCache.get(e.id); return e.id + ':' + (c && c.D && c.D.map ? [c.D.peak, c.D.map.u0, c.D.map.v0, c.D.map.u1, e.mapScale].join(',') : '-');
  }).join(';');

  /* ---------- the scene, from the bench ---------- */
  /* what the light drawn from a trace depends on, as a number: a trace the same as one drawn already (a sweep's step that
     changes a circuit's value, not the light) is drawn with the same objects, not made again */
  const lightSigs = new WeakMap();
  function lightSig(Tr) {
    if (!Tr) return 0;
    let v = lightSigs.get(Tr);
    if (v !== undefined) return v;
    let hs = 2166136261;
    const mix = x => { hs = Math.imul(hs ^ (typeof x === 'number' ? Math.round(x * 1e6) | 0 : x === undefined ? 7 : String(x).length * 131 + (String(x).charCodeAt(1) | 0)), 16777619); };
    const str = x => { const t = String(x); for (let i = 0; i < t.length; i++) hs = Math.imul(hs ^ t.charCodeAt(i), 16777619); };
    for (const r of Tr.rays || []) { str(r.bench); str(r.colour); mix(r.w); str(r.src); if (r.pts) for (const q of r.pts) mix(q); if (r.zs) for (const q of r.zs) mix(q); mix(-1); }
    for (const b of Tr.beams || []) { str(b.bench); str(b.colour); str(b.src); for (const k of ['x0', 'y0', 'dx', 'dy', 'len', 'w', 'qr', 'qi', 'n', 'z0', 'uz', 'len3', 'm2', 'nm']) mix(b[k]); if (b.d3) for (const q of b.d3) mix(q); mix(-2); }
    v = (hs >>> 0) + ':' + (Tr.rays || []).length + ':' + (Tr.beams || []).length;
    lightSigs.set(Tr, v);
    return v;
  }
  /* a part's model, kept for as long as the part keeps its shape */
  function standOf(el) {
    const parts = R.partCache || (R.partCache = new Map());
    const k0 = shapeKey(el), k = k0 === null ? null : k0 + '|' + benchLight(), c = parts.get(el.id);   // a part made again in the other theme
    if (c && k !== null && c.k === k) return c.obj;
    if (c) { disposeObj(c.obj); parts.delete(el.id); }
    let p = null;
    // (a model that cannot be made is left out, the rest of the bench drawn; it is said, or it only looks missing)
    const F = R.unmade || (R.unmade = new Map());
    try { p = part(el); if (p) glassShine(p); F.delete(el.id); } catch (e) { p = null; if (F.get(el.id) !== e.message) { F.set(el.id, e.message); console.warn('JEKray 3D: no model for ' + el.name + ': ' + e.message); } }
    if (p) parts.set(el.id, { k, obj: p });
    return p;
  }
  const LIGHT_KEEP = 256;                                 // a sweep's steps' light kept built (each a few meshes and textures)
  function build() {
    const G = R.groups;
    R.builds = (R.builds || 0) + 1; R.nearBoxes = null;
    selDown();
    // the light: kept with its trace while a sweep plays (see traceStore), else made anew
    for (const o of [...G.light.children]) { G.light.remove(o); if (!o.userData.kept) disposeObj(o); }
    // (a layer of the sweeps' one store, engines/sweep-store.js: what leaves it is disposed of by wireView3d's stepOnDrop)
    const lc = stepMaps.light3d;
    if (!traceStoreOn() && lc.size) stepDropLayer('light3d');
    // the parts and their names are taken down but kept: one whose model is unchanged goes back up
    for (const g of [G.parts, G.names]) for (const o of [...g.children]) { g.remove(o); if (o.userData.box) disposeObj(o); }
    const parts = R.partCache || (R.partCache = new Map()), labels = R.labelCache || (R.labelCache = new Map()), used = new Set(), usedL = new Set();
    const els = project.elements.filter(e => e.bench === project.tab && shown3(e) && !e.hide3d), box = new T.Box3();
    for (const el of els) {
      if (hooks.boxHidden(el)) continue;                   // under its box's cover
      const p = standOf(el);
      if (!p) continue;
      used.add(el.id);
      const sp = ELEC.steerPose(el);            // a steering mirror stands where its drive puts it
      p.position.set(el.x, el.y, z3(el)); p.rotation.set((el.roll || 0) * deg, -((el.tip || 0) + sp[1]) * deg, (el.angle + sp[0]) * deg, 'ZYX'); benchAxes(p);
      p.userData.id = el.id; p.traverse(o => { o.userData.id = el.id; if (o.userData.phosphor) for (const t of o.userData.texs) phosphorRoll(t, el); });
      G.parts.add(p);
      if (names) {
        const P = el.type === 'link' ? linkPartner(el) : null;
        const text = el.name + (el.type === 'link' ? (P ? ' → ' + benchName(P.bench) : ' (no partner)') : ''), lk = el.id + '|' + text + '|' + R.h + '|' + benchLight();
        let sp = labels.get(lk);
        if (!sp) { sp = label(text, el.type === 'link' ? '#7fdcff' : null); labels.set(lk, sp); }
        usedL.add(lk);
        p.updateMatrixWorld(true);
        const b = new T.Box3().setFromObject(p);
        sp.position.set(el.x, el.y, (isFinite(b.max.z) ? b.max.z : z3(el) + 10) + 4); sp.userData.id = el.id;
        G.names.add(sp);
      }
    }
    for (const [id, c] of parts) if (!used.has(id)) { disposeObj(c.obj); parts.delete(id); }
    // the boxes (ui/boxes.js): each one's floor, a breadboard of its own when it is raised above the table, and a covered
    // one's cover, from its floor to over its tallest part. Both are only drawn: its parts are on the bench as ever.
    for (const b of hooks.boxFrames()) {
      const mid = b.world((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2), w = b.x1 - b.x0, d = b.y1 - b.y0;
      const put = (o, z, kind) => { o.position.set(mid.x, mid.y, z); o.rotation.z = b.a * deg; o.userData.id = b.members[0].id; o.userData.box = b.id; o.userData.boxKind = kind; G.parts.add(o); };
      if (b.floor > 0) {
        const t = Math.min(BOX_FLOOR_T, b.floor), paper = new T.Color(benchBg()).getHSL({}).l > 0.5;
        put(mesh(new T.BoxGeometry(w, d, t), new T.MeshStandardMaterial({ color: col(paper ? '#cbc0ac' : benchBg()), roughness: paper ? 0.9 : 0.7, metalness: paper ? 0.05 : 0.25 })), b.floor - t / 2, 'floor');
      }
      if (b.covered) {
        // its cover: four walls and a lid, each wall with a hole where the light crosses it (b.holes, core/boxes.js)
        const top = b.top;
        const tall = top - b.floor, t = 2, black = new T.MeshStandardMaterial({ color: col(BOX_INK), roughness: 0.85, metalness: 0, side: T.DoubleSide }), cover = new T.Group();
        const wall = (side, len) => {
          const sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(len, 0); sh.lineTo(len, tall); sh.lineTo(0, tall); sh.closePath();
          for (const q of b.holes) {
            if (q.side !== side) continue;
            const x = q.at - (side < 2 ? b.y0 : b.x0), y = q.z - b.floor, rr = Math.min(q.r, x - 0.5, len - x - 0.5, y - 0.5, tall - y - 0.5);
            if (rr > 0.5) { const hole = new T.Path(); hole.absarc(x, y, rr, 0, Math.PI * 2, true); sh.holes.push(hole); }
          }
          const g = new T.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: 20 });
          g.rotateX(Math.PI / 2);                          // the wall stood up: along x, its thickness from y = 0 to -t
          if (side < 2) { g.rotateZ(Math.PI / 2); g.translate(side ? w / 2 - t : -w / 2, -d / 2, 0); }       // along y, thickness from x = 0 to t
          else g.translate(-w / 2, side === 2 ? -d / 2 + t : d / 2, 0);
          cover.add(mesh(g, black));
        };
        wall(0, d); wall(1, d); wall(2, w); wall(3, w);
        const lidShape = new T.Shape(); lidShape.moveTo(-w / 2, -d / 2); lidShape.lineTo(w / 2, -d / 2); lidShape.lineTo(w / 2, d / 2); lidShape.lineTo(-w / 2, d / 2); lidShape.closePath();
        for (const q of b.holes) if (q.side === 4) { const hole = new T.Path(); hole.absarc(q.at - (b.x0 + b.x1) / 2, q.v - (b.y0 + b.y1) / 2, q.r, 0, Math.PI * 2, true); lidShape.holes.push(hole); }
        const lid = mesh(new T.ExtrudeGeometry(lidShape, { depth: t, bevelEnabled: false, curveSegments: 20 }), black); lid.position.z = tall - t; cover.add(lid);
        // its connectors: each unconnected port of its parts as a bulkhead fitting on the side the bench draws it on
        for (const q of b.ports) {
          const [u, v] = b.local(q.x, q.y), fit = mesh(new T.CylinderGeometry(1.6, 1.6, 5, 16), new T.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.35, metalness: 0.8 }));
          fit.rotation.z = Math.PI / 2; fit.position.set(u - (b.x0 + b.x1) / 2 + (q.side ? 1 : -1) * 1.5, v - (b.y0 + b.y1) / 2, portZ(q.element) - b.floor); fit.userData.boxPort = true;
          cover.add(fit);
        }
        cover.userData.dims = { width: w, depth: d, height: tall, holes: b.holes.length, ports: b.ports.length };
        put(cover, b.floor, 'cover');
        cover.traverse(o => { o.userData.id = b.members[0].id; });
      }
    }
    wires(G.wires);
    for (const [lk, sp] of labels) if (!usedL.has(lk)) { disposeObj(sp); sp.material.map && sp.material.map.dispose(); labels.delete(lk); }
    G.parts.updateMatrixWorld(true);
    if (G.parts.children.length) box.setFromObject(G.parts);
    R.partsBox = box.clone();                             // what a fit frames: the parts, not light leaving them
    board(box);
    // the diffracted field as a volume, when the bench shows it: its key changes as it arrives
    // the field's volume: worked out for the board (the one a sweep's run keeps: see sweepVol.box); while sweeps that do
    // not render the field play, the last one held (as the 2D bench holds its field), and while one is being worked
    // out, the last one shown until it comes (not a bench gone dark for a moment at every step)
    const vb = R.boardBox, fb = lightOf().field && vb && !aheadNow ? sweepVol.box() : null, held = !!fb && fieldHeld();
    if (!lightOf().field) fieldCutShown(null);          // (its notice goes with the field)
    let VL = !fb ? { data: null, busy: false } : held ? { data: null, busy: false } : volLater(fb.bb);
    const last = R.volLast && R.volLast.tab === project.tab && lightOnTab() ? R.volLast.data : null;
    // (held, a sweep's field still rendering: none, rather than the last, which lies where the beams no longer go)
    if (fb && !VL.data && VL.busy && !held && last) VL = { data: last, busy: VL.busy };
    if (VL.data) R.volLast = { tab: project.tab, data: VL.data };
    R.vol = VL.data; R.volBusy = VL.busy;
    // (filed by the trace's light and the particle's scattered field it carries: a triangle sweep's step on the way up and its
    // twin on the way down trace to the same light but each with a field of its own, and filed by the light alone the two
    // took turns, the light built again at every step of every cycle)
    const lk = [R.boardKey, benchLight(), style, whiteStep(), lightMode(), byPowerOn(), lightOf().field3d || '', picsKey(), lightOf().scale, VL.data ? VL.data.id : VL.busy ? 'b' : '-', project.tab, (volShared(VL.data && !VL.busy ? VL.data : null) || {}).top, scatVolKey(), cycleGen()].join('|'), sig0 = traceStoreOn() ? lightSig(lastTrace) : null;
    const sig = sig0 !== null ? sig0 + '|' + scatVolKey() : null, got = sig !== null ? lc.get(sig) : null;
    if (got && got.k === lk) { stepTouch('light3d', sig); stepClaim('light3d', sig); for (const o of got.objs) G.light.add(o); R.nRays = got.nRays; R.nBeams = got.nBeams; R.lightReused = (R.lightReused || 0) + 1; }
    else {
      if (got) stepDelete('light3d', sig);
      light(box, R.boardBox);
      R.lightBuilt = (R.lightBuilt || 0) + 1;
      const objs = [...G.light.children];
      if (sig !== null) {
        for (const o of objs) o.userData.kept = true;
        // only the light of the traces still kept is kept, and no more than LIGHT_KEEP steps' worth, or the run's steps if
        // they are more (the oldest shown first out)
        stepKeep('light3d', sig, { k: lk, objs, nRays: R.nRays, nBeams: R.nBeams, sig: sig0 });
        const live = new Set([...traceStore.values()].map(c => lightSig(c.T))), most = Math.max(LIGHT_KEEP, stepStore.run ? stepStore.run.n : 0);
        for (const [s2, v] of [...lc]) if (s2 !== sig && (!live.has(v.sig) || lc.size > most)) stepDelete('light3d', s2);
      }
    }
    R.volMeshes = G.light.children.filter(o => o.userData.vol);
    R.scatVols = G.light.children.filter(o => o.userData.scatVol);
    keyShow();
    // the sun over the board, its shadow covering it
    const c = new T.Vector3(), s = new T.Vector3();
    (box.isEmpty() ? new T.Box3(new T.Vector3(-100, -100, 0), new T.Vector3(100, 100, 100)) : box).getCenter(c).z = 0;
    (box.isEmpty() ? new T.Vector3(200, 200, 100) : box.getSize(s));
    const rad = Math.max(150, Math.hypot(s.x, s.y) / 2 + 60);
    R.sun.position.set(c.x - 0.45 * rad, c.y - 0.75 * rad, 2.2 * rad); R.sun.target.position.copy(c);
    R.sunSoft.position.copy(R.sun.position); R.sunSoft.target.position.copy(c);
    R.back.position.set(c.x + 0.6 * rad, c.y + 0.9 * rad, 1.4 * rad); R.back.target.position.copy(c);
    for (const l of [R.sun.target, R.sunSoft.target, R.back.target]) l.updateMatrixWorld();
    // the lab's light: brighter, from a warm sky and a pale floor, in the Light theme. Soft: less of it from the sun,
    // more from the sky and the room, so a face turned from the sun is still seen and a highlight does not glare
    const paper = benchLight();
    // (the sun split in two: half of it shaded by the parts, half not, so a shadow takes half its light, not all)
    const sunAll = paper ? 1.3 : 1.15;
    R.sun.castShadow = !!GFX[gfx].room || !benchHoles();     // (at Fast the parts do not shade one another; the table has its own shadows, litTable's, but the plain one)
    R.sun.intensity = sunAll * 1.25; R.sunSoft.intensity = sunAll * 0.15;
    R.back.intensity = paper ? 0.3 : 0.3;
    R.scene.environmentIntensity = paper ? 0.8 : 0.5; R.hemi.intensity = paper ? 0.35 : 0.2; R.hemi.color.set(paper ? 0xfffaf4 : 0xffffff); R.hemi.groundColor.set(paper ? 0xb9b0a2 : 0x5a6470);
    const sc = R.sun.shadow.camera; sc.left = -rad * 1.2; sc.right = rad * 1.2; sc.top = rad * 1.2; sc.bottom = -rad * 1.2; sc.near = 1; sc.far = 6 * rad; sc.updateProjectionMatrix();
    R.content = box;
    R.selKey = null;
    // shadows drawn again only when what casts them moved or changed (a sweep's step that changes a value and not the
    // scene leaves them: drawing them every step cost an orbit half its frames)
    // (the table's soft shadows by the parts and wires alone, which are all they are made from: light that plays leaves them)
    const about = [c.x, c.y, rad], solid = [...G.parts.children, ...G.wires.children], lit = G.light.children.filter(o => o.castShadow);
    G.wires.updateMatrixWorld(true); G.light.updateMatrixWorld();
    if (!stoodStill('parts', solid, about, R.boardKey)) R.partsKey = (R.partsKey || 0) + 1;
    if (!stoodStill('light', lit, [], R.partsKey)) R.gl.shadowMap.needsUpdate = true;
  }
  /* Whether what casts the shadows stands as it did when they were last drawn (which: parts or light; about: the sun's place over them; or: whatever else they
     go by). A part that has moved less than SHADE_MM, a mirror pushed by part of a wavelength, casts the very shadow it did: the table's are worked out from
     heights a millimetre or so apart, and working them out again at every step of such a sweep was most of a small graphics chip's time. Judged against where
     each stood when they were drawn, not at the last step, so a slow drift is followed. */
  /* a model's solid pieces and their colours, as one number: an instrument made again for what its screen says, or a screen for the pattern painted on it, is
     as it was to its shadow */
  const geoPrints = new WeakMap();
  function solidPrint(g) {
    let hs = 2166136261; const mix = v => { hs = Math.imul(hs ^ v, 16777619); }, F = new Float32Array(1), I = new Int32Array(F.buffer), num = v => { F[0] = v; mix(I[0]); };
    const to = g.matrixWorld.clone().invert(), M = new T.Matrix4();
    g.traverse(o => {
      const m = o.isMesh && [].concat(o.material)[0]; if (!m || !o.visible || m.transparent || !o.geometry.attributes.position) return;
      let q = geoPrints.get(o.geometry);
      if (q === undefined) { const k = hs; hs = 2166136261; for (const v of o.geometry.attributes.position.array) num(v); if (o.geometry.index) for (const v of o.geometry.index.array) mix(v); q = hs; hs = k; geoPrints.set(o.geometry, q); }
      mix(q); mix(m.color ? m.color.getHex() : 1); mix(+o.castShadow);
      for (const v of M.multiplyMatrices(to, o.matrixWorld).elements) mix(Math.round(v * 1e4));
      if (o.isInstancedMesh) { mix(o.count); for (const v of o.instanceMatrix.array) num(v); }
    });
    return hs >>> 0;
  }
  const SHADE_MM = 0.02;
  function stoodStill(which, L, about, or) {
    const S = R.stood || (R.stood = {}), was = S[which];
    const near = (a, b, i, r) => Math.abs(a[i] - b[i]) * r < SHADE_MM;
    const at = L.map(o => {
      let r = o.userData.shadeR;
      if (r === undefined) { const b = new T.Box3().setFromObject(o); r = o.userData.shadeR = b.isEmpty() ? 1 : b.getSize(new T.Vector3()).length(); }
      return { k: o.userData.shade === undefined ? (o.userData.shade = solidPrint(o)) : o.userData.shade, m: o.matrixWorld.elements.slice(), r };
    });
    if (was && was.or === or && was.at.length === at.length && was.about.every((v, i) => Math.abs(v - about[i]) < SHADE_MM)
      && at.every((q, i) => { const w = was.at[i]; if (w.k !== q.k) return false; for (let j = 0; j < 15; j++) if (!near(q.m, w.m, j, j < 12 ? q.r : 1)) return false; return true; })) return true;
    S[which] = { at, about, or };
    return false;
  }
  /* the light: rays as lines, Gaussian beams as tubes as wide as the beam both ways */
  /* a stretch from (x0, y0) to (x1, y1) cut to the board: [t0, t1] of it, or null */
  function cut(x0, y0, x1, y1, bb) {
    let t0 = 0, t1 = 1;
    const dx = x1 - x0, dy = y1 - y0;
    for (const [p, q] of [[-dx, x0 - bb.min.x], [dx, bb.max.x - x0], [-dy, y0 - bb.min.y], [dy, bb.max.y - y0]]) {
      if (p === 0) { if (q < 0) return null; continue; }
      const r = q / p;
      if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
    return t1 > t0 ? [t0, t1] : null;
  }
  /* the light: rays as lines, Gaussian beams as tubes as wide as the beam both ways, each cut
     where it leaves the board (light off the table goes on, on the 2D bench) */
  /* On a light table a source's colours are drawn grey while they run together, as in 2D (whiteRuns), or the colour drawn last
     hides the rest: white light was cyan. Together is within a pixel and a bit on the screen, so how near the view is counts,
     in steps of twice: whiteStep is the step, null where no light needs it. */
  let whiteOf = null;
  function whiteStep() {
    if (!R || (!benchLight() && !project.elements.some(isLedChip))) return null;
    const L = shownLight();
    if (!whiteOf || whiteOf.L !== L || whiteOf.tab !== project.tab) {
      const one = new Map(); let many = false;
      for (const r of L.rays || []) if (r.bench === project.tab) { if (!one.has(r.src)) one.set(r.src, r.colour); else if (one.get(r.src) !== r.colour) { many = true; break; } }
      whiteOf = { L, tab: project.tab, many };
    }
    return whiteOf.many ? Math.round(Math.log2(pxPerMm())) : null;
  }
  const pxPerMm = () => (R ? R.h / (2 * Math.tan(R.camera.fov / 2 * Math.PI / 180) * Math.max(1e-6, R.camera.position.distanceTo(R.target))) : 1);
  function light(box, bb) {
    const G = R.groups.light, add = !benchLight();
    const blend = add ? T.AdditiveBlending : T.NormalBlending;
    const groups = new Map(), rays = drawnRays(shownLight().rays || []), byPow = byPowerOn() ? powerTop(lastTrace, project.tab) : 0, CL = cycleLight(shownLight()), turns = CL && new Map(shownLight().rays.map((r, i) => [r, CL.rays[i]]));
    const ws = R.whiteAt = whiteStep(), white = ws === null ? null : whiteRuns(rays, 1.3 / 2 ** ws, !benchLight());
    let segs = 0; for (const r of rays) if (r.bench === project.tab && r.pts) segs += rayLegs(r) + 1;
    const dens = rayDensity(segs), tops = rayTops(rays, project.tab);
    // a ray that meets nothing ends a little past the parts, not at the board's far edge
    const rb = box.isEmpty() ? bb : new T.Box3(new T.Vector3(Math.max(bb.min.x, box.min.x - 40), Math.max(bb.min.y, box.min.y - 40), bb.min.z), new T.Vector3(Math.min(bb.max.x, box.max.x + 40), Math.min(bb.max.y, box.max.y + 40), bb.max.z));
    for (let n = 0; n < rays.length; n++) {
      const r = rays[n], cl = CL && !r.sc ? turns.get(r.of || r) : null;
      if (r.bench !== project.tab || !r.pts || r.pts.length < 4) continue;
      // (by power, as on the bench: against the bench's brightest source, the faintest gone)
      // (a particle's scattered light, far below the beam that drives it, is the faintest steps that show: as on the bench)
      // (one a drive changes: as on the bench too, as its most is drawn, times what it is of that)
      const lvl = cl ? Math.round(60 * dens * cl[0] * (q => (byPow ? 0.8 * powerFade(q) : rayAlpha(q)))(mostShare(byPow ? rayPowerShare(r, lastTrace, byPow, tops) : r.w / (tops.get(r.src) || 1), cl, byPow))) / 5 : r.sc ? Math.max(scatLevel(r, tops), byPow ? Math.round(0.8 * powerFade(rayPowerShare(r, lastTrace, byPow, tops)) * dens * 12) : 0)
        : byPow ? Math.round(0.8 * powerFade(rayPowerShare(r, lastTrace, byPow, tops)) * dens * 12) : Math.max(1, Math.round(rayAlpha(r.w / (tops.get(r.src) || 1)) * dens * 12));
      if (!lvl) continue;
      // (a particle drawing its scattered field: its cones faded, as on the bench)
      const fade = r.sc ? scatFadeOf(r.src) : 1;
      for (const run of (white && white.get(r)) || [{ pts: r.pts, colour: r.colour, at: 0 }]) {
        const dim = fade * (run.k || 1), key = run.colour + '|' + lvl + '|' + dim;
        if (!groups.has(key)) groups.set(key, { colour: run.colour, alpha: lvl / 12 * dim, pos: [], kind: r.sc ? 'cone' : 'ray' });
        const P = groups.get(key).pos, p = run.pts, zs = r.zs, k0 = run.at;
        for (let i = 2; i < p.length; i += 2) {
          const x0 = p[i - 2], y0 = p[i - 1], x1 = p[i], y1 = p[i + 1], c = cut(x0, y0, x1, y1, rb);
          const z0 = zs ? zs[k0 + (i >> 1) - 1] : BEAM_H, z1 = zs ? zs[k0 + (i >> 1)] : BEAM_H;
          if (c) P.push(x0 + (x1 - x0) * c[0], y0 + (y1 - y0) * c[0], z0 + (z1 - z0) * c[0], x0 + (x1 - x0) * c[1], y0 + (y1 - y0) * c[1], z0 + (z1 - z0) * c[1]);
        }
      }
    }
    // a particle's fan (lastTrace.scat.fans): every ray of it, over the sphere, each as bright as the pattern is along it
    R.nFan = 0;
    for (const F of (lastTrace.scat && lastTrace.scat.fans) || []) {
      if (!F.on || F.bench !== project.tab) continue;
      for (let i = 0; i < F.n; i++) {
        const o = 5 * i, w = F.rays[o + 4];
        if (!(w > 1e-4)) continue;
        const lvl = Math.min(4, 1 + Math.floor(3.999 * Math.sqrt(w))), key = F.colour + '|fan' + lvl + '/' + fanFade(F).toFixed(3), L = F.rays[o + 3];
        if (!groups.has(key)) groups.set(key, { colour: F.colour, alpha: 0.06 * lvl * fanFade(F), pos: [], kind: 'fan' });
        const c = cut(F.pos[0], F.pos[1], F.pos[0] + F.rays[o] * L, F.pos[1] + F.rays[o + 1] * L, rb);
        if (c) { groups.get(key).pos.push(F.pos[0] + F.rays[o] * L * c[0], F.pos[1] + F.rays[o + 1] * L * c[0], F.pos[2] + F.rays[o + 2] * L * c[0], F.pos[0] + F.rays[o] * L * c[1], F.pos[1] + F.rays[o + 1] * L * c[1], F.pos[2] + F.rays[o + 2] * L * c[1]); R.nFan++; }
      }
    }
    R.nRays = 0;
    /* On the dark bench light adds, one colour on another (red on green is yellow). A colour's own rays do not add to
       themselves: where they overlap they are drawn once, as the brightest of them, or forty green rays would fill
       the green channel and go on filling the red, and a green beam would be drawn yellow. The stencil holds the
       colour that drew each pixel last, and a colour's lines are drawn together, the brightest first. */
    const hues = new Map();
    for (const g of groups.values()) {
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(g.pos, 3));
      if (!hues.has(g.colour)) hues.set(g.colour, hues.size);
      const hue = hues.get(g.colour);
      const ls = new T.LineSegments(geo, new T.LineBasicMaterial(Object.assign({ color: col(g.colour), transparent: true, opacity: g.alpha, blending: blend, depthWrite: false },
        add ? { stencilWrite: true, stencilFunc: T.NotEqualStencilFunc, stencilRef: 1 + hue % 255, stencilZPass: T.ReplaceStencilOp } : null)));
      if (add) ls.renderOrder = 1e-3 * (hue + 1 - Math.min(1, g.alpha));
      ls.userData.kind = g.kind; G.add(ls);
      R.nRays += g.pos.length / 6;
      geo.computeBoundingBox(); box.union(geo.boundingBox);
    }
    // Gaussian beams: in the bench plane as the tracer has them, out of it carried along each
    // branch by the same matrices the cavities and fibre tips use
    const B = shownLight().beams || [], qy = new Map(), m2 = new Map(), done = new Set();
    const qyAt = i => {
      if (qy.has(i)) return qy.get(i);
      const b = B[i];
      let q;
      if (b.parent === undefined || b.parent < 0 || !B[b.parent]) q = [b.qr / b.n, b.qi / b.n];
      else { const p = qyAt(b.parent), pb = B[b.parent], e = p && qThrough(mfree(pb.len3 || pb.len, pb.n), p), m = e && cavEventABCD(b.ev, b.nm * 1e-6); q = m ? qThrough(m.y, e) : null; }
      qy.set(i, q); return q;
    };
    R.nBeams = 0;
    /* Beams that run the same path at the same size are one envelope: a fibre's light in many spectral slices (an
       amplifier's spontaneous emission, a modulator's sidebands) leaves a collimator as a beam a slice, all along one
       line and alike to a few per cent. Drawn each on the last they were tens of see-through tubes to fill for one
       that looks the same; the strongest of each family is drawn, as bright as the family's power together. */
    const fam = new Map(), lead = new Map(), otherHalf = otherHalves(B);
    const envOk = seg => (lightMode() === 'gauss' || lightMode() === 'rays' && traceOther()) && !seg.fan && !otherHalf(seg) && seg.bench === project.tab && (seg.len3 || seg.len) > 0;
    B.forEach((seg, i) => {
      if (!envOk(seg)) return;
      const src = getEl(seg.src);
      if (!src) return;
      if (!m2.has(seg.src)) m2.set(seg.src, [m2Env(src), m2Of(src) * modeM2(src)[1]]);
      const Mx = m2.get(seg.src)[0], L3 = seg.len3 || seg.len, wa = beamAt(seg.qr, seg.qi, seg.n, seg.nm, Mx), wb = beamAt(seg.qr + L3, seg.qi, seg.n, seg.nm, Mx);
      const bin = b2 => b2 && b2.w > 0 ? Math.round(Math.log(b2.w) / 0.08) : 'x';                  // sizes within about 8%
      const k = [seg.x0, seg.y0, seg.z0 === undefined ? '' : seg.z0, seg.dx, seg.dy, seg.uz || 0, L3].map(v => typeof v === 'number' ? v.toFixed(2) : v).join() + seg.colour + '|' + bin(wa) + ',' + bin(wb);
      const sh = byPow ? beamPowerShare(seg, lastTrace, byPow) : seg.w === undefined ? 1 : seg.w, cl = CL && CL.beams[i], hi = cl ? mostShare(sh, cl, byPow) : sh, f = fam.get(k);
      if (!f) fam.set(k, { i, top: sh, sum: sh, most: hi }); else { f.sum += sh; f.most += hi; if (sh > f.top) { f.top = sh; f.i = i; } }
    });
    // (its share now, and how strongly it is drawn: a family with a beam a drive changes as its most is, times what it is of that)
    for (const f of fam.values()) lead.set(f.i, [Math.min(1, f.sum), f.sum < f.most ? beamSkin(Math.min(1, f.most), !byPow) * f.sum / f.most : beamSkin(Math.min(1, f.sum), !byPow)]);
    B.forEach((seg, i) => {
      if (!lead.has(i)) return;
      const [share, skin] = lead.get(i);
      if (byPow && !(powerFade(share) > 0.0025)) return;
      const src = getEl(seg.src);
      const [Mx, My] = m2.get(seg.src), q0 = qyAt(i), lam0 = seg.nm * 1e-6;
      // a beam with its axes turned: its ellipse from its whole Q along the segment (see beamQ)
      const QG = beamQ(B.map((b2, j) => j === i ? Object.assign({}, b2, { len: 0, len3: 0 }) : b2), i, lam0);
      const k = [seg.x0, seg.y0, seg.dx, seg.dy, seg.len, seg.qr, seg.qi].map(v => v.toFixed(3)).join() + seg.colour;
      if (done.has(k)) return;
      done.add(k);
      // along the beam in 3D (d3, len3 when it rises; a leg straight up has no length in the plane)
      const L3 = seg.len3 || seg.len, d = seg.d3 || [seg.dx, seg.dy, seg.uz || 0], up = seg.d3 && !(seg.len > 1e-9);
      const c = up ? [0, Math.min(1, 400 / L3)] : cut(seg.x0, seg.y0, seg.x0 + seg.dx * seg.len, seg.y0 + seg.dy * seg.len, bb);
      if (!c) return;
      // past each end as far as its surface runs across the beam, cut along the surface (see segPlanes)
      const PL = segPlanes(B, i), wEnd = Math.max(...[0, L3].map(t => { const b2 = beamAt(seg.qr + t, seg.qi, seg.n, seg.nm, Mx); return b2 ? b2.w : 0; })) * 1.6;
      const ta = c[0] * L3 - (c[0] === 0 && PL.p0 ? Math.min(5, PL.p0.tan) * wEnd : 0), tb = c[1] * L3 + (c[1] === 1 && PL.p1 ? Math.min(5, PL.p1.tan) * wEnd : 0);
      const ts = envelopeSteps(ta, tb, Math.max(8, Math.min(64, Math.round((tb - ta) / 4))), [[seg.qr, seg.qi], q0 && [q0[0] * seg.n, q0[1] * seg.n]]), steps = ts.length - 1, nt = 20, pos = [], idx = [];
      // across it: level, and up out of the plane square to it
      const hl = Math.hypot(d[0], d[1]), nx = hl > 1e-9 ? -d[1] / hl : -seg.dy, ny = hl > 1e-9 ? d[0] / hl : seg.dx;
      const dl = Math.hypot(d[0], d[1], d[2]), e = d.map(v => v / dl), vx = e[1] * 0 - e[2] * ny, vy = e[2] * nx - e[0] * 0, vz = e[0] * ny - e[1] * nx;
      for (let s = 0; s <= steps; s++) {
        const t = ts[s], b = beamAt(seg.qr + t, seg.qi, seg.n, seg.nm, Mx);
        const wx = b ? b.w : 0, wy = q0 ? Math.sqrt(My) * qW([q0[0] + t / seg.n, q0[1]], lam0) : wx;
        // (each line of the beam no further than the body it runs into)
        const put = (x, y, z, u, v) => { const q = [nx * u + vx * v, ny * u + vy * v, vz * v], k = PL.bodies ? Math.max(0, t - bodyAhead(PL, q)) : 0; pos.push(x + q[0] - e[0] * k, y + q[1] - e[1] * k, z + q[2] - e[2] * k); };
        const x = seg.x0 + e[0] * t, y = seg.y0 + e[1] * t, zc = seg.z0 !== undefined ? seg.z0 + e[2] * t : BEAM_H;
        if (QG) {
          // the 1/e^2 ellipse of exp(k r.Im(P).r): its axes and their turn, from -Im P
          const P = ccInv(QFree(QG, t / seg.n)), a = -P[0][1], b2 = -P[1][1], c = -P[3][1], k = 2 * Math.PI / lam0;
          const th = 0.5 * Math.atan2(2 * b2, a - c), m1 = 0.5 * (a + c) + Math.hypot(0.5 * (a - c), b2), m2v = 0.5 * (a + c) - Math.hypot(0.5 * (a - c), b2);
          const W1 = Math.sqrt(Mx) * Math.sqrt(2 / (k * Math.max(1e-30, m1))), W2 = Math.sqrt(My) * Math.sqrt(2 / (k * Math.max(1e-30, m2v))), ct = Math.cos(th), st = Math.sin(th);
          // a Q the 4x4 model cannot hold (an axicon's cone, a degenerate axis) would give a sheet: the plain widths then
          const wyP = isFinite(wy) ? wy : wx, sane = isFinite(W1) && isFinite(W2) && W1 < 8 * Math.max(wx, wyP) + 2 && W2 < 8 * Math.max(wx, wyP) + 2;
          if (sane) for (let j = 0; j < nt; j++) { const a2 = 2 * Math.PI * j / nt, p1 = Math.cos(a2) * W1, p2 = Math.sin(a2) * W2, u = p1 * ct - p2 * st, v = p1 * st + p2 * ct; put(x, y, zc, u, v); }
          if (sane) continue;
        }
        for (let j = 0; j < nt; j++) { const a = 2 * Math.PI * j / nt, u = Math.cos(a) * wx, v = Math.sin(a) * (isFinite(wy) ? wy : wx); put(x, y, zc, u, v); }
      }
      for (let s = 0; s < steps; s++) for (let j = 0; j < nt; j++) { const a = s * nt + j, b = s * nt + (j + 1) % nt; idx.push(a, a + nt, b + nt, a, b + nt, b); }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
      const tube = new T.Mesh(geo, new T.MeshBasicMaterial({ clippingPlanes: segClip3(PL), color: col(seg.colour), transparent: true, opacity: (add ? 0.2 : 0.26) * skin, blending: blend, side: T.DoubleSide, depthWrite: false }));
      const along = t => [seg.x0 + e[0] * t, seg.y0 + e[1] * t, seg.z0 !== undefined ? seg.z0 + e[2] * t : BEAM_H];
      tube.userData.axis = [...along(c[0] * L3), ...along(c[1] * L3)]; tube.userData.skin = skin;      // (its middle, for the line art)
      G.add(tube);
      R.nBeams++;
      geo.computeBoundingBox(); box.union(geo.boundingBox);
    });
    if (lightOf().field && R.vol) volMeshes(G);
    scatVolMeshes(G);
    scatLobeMeshes(G);
    glowMeshes(G, blend);
    if (G.children.some(o => o.userData.vol || o.userData.scatVol)) volQuad(G);
  }
  // a segment's planes as the renderer's clipping planes (the world is the bench's frame, in mm)
  // always two (one that cuts nothing standing in), so every beam shares one compiled shader
  const segClip3 = P => [P.p0, P.p1].map(q => q ? new T.Plane(new T.Vector3(...q.n3), -(q.n3[0] * q.x + q.n3[1] * q.y + q.n3[2] * q.z)) : new T.Plane(new T.Vector3(0, 0, 1), 1e9));
  /* The diffracted field as glowing light, segment by segment: a box round each, its shader marching the
     view's ray through it in steps fitted to the beam (long outside it, short across it, and never past
     more than half the gap between two cuts along it) and adding up the irradiance along it, as a camera
     sees light scattered evenly out of a beam (by a faint haze) in proportion to the irradiance there. All
     the segments add into one buffer first (in any order, so where one meets the next, or two beams cross,
     nothing shows but their sum), and that buffer is coloured once, in the bench's colours and scale (lin
     or log, 30 dB): light along the line of sight, W/mm, what the key under it reads */
  // (uPx: the way the camera looks, in the box's frame, times a pixel's size at 1 mm from the eye: the box is a pixel wider
  // all round, or one thinner than that is missed by pixel after pixel along it)
  const VOL_VS = 'uniform vec3 uCam, uPx; uniform float uR; varying vec3 vP; void main() { vP = position; vP.xy *= 1.0 + length(uPx) * distance(position, uCam) / uR; gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0); }';
  const VOL_FS = `
    uniform sampler2D uTex, uMap; uniform vec3 uCut[${VOL_ROWS}]; uniform int uNc, uM, uTwo; uniform float uTa, uTb, uZa, uZb, uR, uK; uniform vec3 uCam, uPx, uCol; uniform vec4 uP0, uP1;
    varying vec3 vP;
    // the two cuts either side of t, how far between them, the larger reach, and their gap
    void cutAt(float t, out int lo, out int hi, out float f, out float rm, out float gap) {
      lo = 0; hi = uNc - 1;
      for (int k = 0; k < 8; k++) { if (hi - lo <= 1) break; int m = (lo + hi) / 2; if (uCut[m].x <= t) lo = m; else hi = m; }
      float a = uCut[lo].x, b = uCut[hi].x;
      f = b > a ? clamp((t - a) / (b - a), 0.0, 1.0) : 0.0; rm = max(uCut[lo].y, uCut[hi].y); gap = max(b - a, 1e-6);
    }
    // the outer fifth of a cut's reach fades to nothing, so light that reaches the edge of what is
    // held (a faint tail, on a log scale) ends softly, not in a rim where a wider piece meets it
    float edgeFade(float q) { return q > 0.8 ? 0.5 + 0.5 * cos(3.14159265 * (q - 0.8) / 0.2) : 1.0; }
    // where a map's points stand across a cut: evenly, or packed towards its axis (volAxis in engines/volume.js), and how
    // much closer together they are at a place across it than spread evenly
    float warp(float u, float k) { if (k <= 0.0) return u; float x = abs(u) * 0.5 * (exp(k) - exp(-k)); return sign(u) * log(x + sqrt(x * x + 1.0)) / k; }
    float near(float q, float k) { return k > 0.0 ? min(1.0, k * length(vec2(2.0 / (exp(k) - exp(-k)), q))) : 1.0; }
    // one cut's irradiance at a point across the beam, nothing beyond its reach
    float row(int j, vec2 xy) {
      float M = float(uM), nc = float(uNc), rm = uCut[j].y;
      if (uTwo == 0) { float q = length(xy) / rm; return q > 1.0 ? 0.0 : edgeFade(q) * texture2D(uTex, vec2((sqrt(q) * (M - 1.0) + 0.5) / M, (float(j) + 0.5) / nc)).r; }
      vec2 u = xy / rm;
      float qs = max(abs(u.x), abs(u.y));
      if (qs > 1.0) return 0.0;
      vec2 g = (vec2(warp(u.x, uCut[j].z), warp(u.y, uCut[j].z)) * 0.5 + 0.5) * (M - 1.0) + 0.5;
      return edgeFade(qs) * texture2D(uTex, vec2(g.x / M, (float(j) * M + g.y) / (M * nc))).r;
    }
    void main() {
      vec3 ro = uCam, rd = normalize(vP - uCam);
      // a pixel shows the most light in it, not what lies on the line through its middle: that line is brought towards the
      // beam's axis by up to half a pixel (seen from across the bench a beam is thinner than a pixel, and was drawn in dashes,
      // each as dim as its edge)
      vec3 nx = cross(rd, vec3(0.0, 0.0, 1.0)); float ln = length(nx);
      if (ln > 1e-4) { nx /= ln; float h = 0.5 * dot(uPx, vP - uCam); ro -= nx * clamp(dot(ro, nx), -h, h); }
      vec3 sg = vec3(rd.x < 0.0 ? -1.0 : 1.0, rd.y < 0.0 ? -1.0 : 1.0, rd.z < 0.0 ? -1.0 : 1.0), iv = sg / max(abs(rd), vec3(1e-9));
      vec3 t0 = (vec3(-uR, -uR, uZa) - ro) * iv, t1 = (vec3(uR, uR, uZb) - ro) * iv, tn = min(t0, t1), tf = max(t0, t1);
      float sN = max(max(max(tn.x, tn.y), tn.z), 0.0), sF = min(min(tf.x, tf.y), tf.z);
      // and between the surfaces the segment runs from and to: the march starts and ends on them, so the light
      // right at a cut is sampled (stepping in from the box's face, it skipped a sliver there, which drew each
      // join between two pieces as a broken ring)
      for (int k = 0; k < 2; k++) {
        vec4 P = k == 0 ? uP0 : uP1; float dn = dot(P.xyz, rd);
        if (abs(dn) < 1e-9) continue;
        float tc = -(dot(P.xyz, ro) + P.w) / dn;
        if (dn > 0.0) sN = max(sN, tc); else sF = min(sF, tc);
      }
      if (sF <= sN) discard;
      float sp = sN, sum = 0.0, minStep = (sF - sN) / 4000.0, side = sqrt(max(1.0 - rd.z * rd.z, 1e-6)), along = max(abs(rd.z), 1e-6);
      // each step's sample is taken a fraction of the way along it that differs from pixel to pixel, so the
      // sum has no bias and the samples of neighbouring lines of sight do not line up into a moiré
      float jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      for (int i = 0; i < 640; i++) {
        if (sp >= sF) break;
        vec3 p = ro + rd * sp;
        int lo, hi; float f, rm, gap; cutAt(clamp(p.z, uTa, uTb), lo, hi, f, rm, gap);
        float q = uTwo == 0 ? length(p.xy) / rm : max(abs(p.x), abs(p.y)) / rm;
        if (q > 1.0) { sp += max(min((q - 1.0) * rm * 0.6 / side, gap / along), minStep); continue; }
        // a cut with almost no reach does not stall the march
        float pk = max(uCut[lo].z, uCut[hi].z);
        float ds = min(max(max(min(uCut[lo].y, uCut[hi].y), 0.25 * rm) * near(q, pk) * 0.06 / side, pk > 0.0 ? 0.01 * minStep : minStep), min(gap * 0.25 / along, sF - sp));
        vec3 m = ro + rd * (sp + jit * ds);
        cutAt(clamp(m.z, uTa, uTb), lo, hi, f, rm, gap);
        // the two cuts each at this distance from the axis (not the same share of their reach)
        sum += mix(row(lo, m.xy), row(hi, m.xy), f) * ds;
        sp += ds;
      }
      if (sum <= 0.0) discard;
      // (uCol: red alone, the light added up, for the bench's colours; in true colour the segment's own colour, so the
      // buffer holds the light of each colour along the line of sight)
      gl_FragColor = vec4(sum * uK * uCol, 1.0);
    }`;
  // the buffer they add into, coloured: the light along each line of sight against the top of the key
  const VOLQ_VS = 'varying vec2 vU; void main() { vU = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const VOLQ_FS = `
    uniform sampler2D uAcc, uMap, uScat, uMapS; uniform float uDec, uDecS, uS, uTrue, uAdd; varying vec2 vU;
    void main() {
      // (true colour: the brightest of the three colours is what the scale is read on, the colour their mix)
      vec3 c3 = texture2D(uAcc, vU).rgb;
      float v0 = uTrue > 0.5 ? max(c3.r, max(c3.g, c3.b)) : c3.r, v = v0;
      if (uDec > 0.0) v = clamp(1.0 + log(max(v, 1e-12)) / log(10.0) / uDec, 0.0, 1.0); else v = clamp(v, 0.0, 1.0);
      // a particle's scattered field, on its own log scale and in its own colours (scatRamp), laid under the beam's light
      // (uDecS 0: the particle's Scale is linear)
      float ws = uS > 0.0 ? texture2D(uScat, vU).r : 0.0, w = uDecS > 0.0 ? clamp(1.0 + log(max(ws, 1e-12)) / log(10.0) / uDecS, 0.0, 1.0) : clamp(ws, 0.0, 1.0);
      if (v <= 0.002 && w <= 0.002) discard;
      float a = v > 0.002 ? clamp(0.25 + 0.75 * v, 0.0, 0.92) * smoothstep(0.0, 0.06, v) : 0.0, aw = w > 0.002 ? clamp(0.95 * w, 0.0, 0.92) : 0.0;   // (the scattered light fades out at its floor, not into a dark tint over the beam)
      float at = a + aw * (1.0 - a);
      vec3 beam = uTrue > 0.5 ? c3 / max(v0, 1e-12) * (0.25 + 0.75 * v) : texture2D(uMap, vec2(v, 0.5)).rgb;
      // (over the dark bench light is added to what is behind it, as in 2D: laid over it, the key's low colours, near black,
      // made a faint beam a line darker than the table)
      if (uAdd > 0.5) { gl_FragColor = vec4(beam * smoothstep(0.0, 0.06, v) + texture2D(uMapS, vec2(w, 0.5)).rgb * aw * (1.0 - a), at); return; }
      // (line art on light paper: its own colour, dark enough to read there, thinning out to the paper)
      if (uTrue > 1.5) { vec3 k = c3 / max(v0, 1e-12); float L = dot(pow(k, vec3(2.2)), vec3(0.2126, 0.7152, 0.0722)); beam = k * pow(min(1.0, 0.36 / max(L, 1e-3)), 0.4545); a = clamp(v, 0.0, 0.95) * smoothstep(0.0, 0.06, v); at = a + aw * (1.0 - a); }
      gl_FragColor = vec4((beam * a + texture2D(uMapS, vec2(w, 0.5)).rgb * aw * (1.0 - a)) / max(at, 1e-6), at);
    }`;
  function volPlanes(s) {
    const B = lastTrace.beams || [], none = new T.Vector4(0, 0, 0, 1);
    // (a beam of this tab: another tab's may start at the same place and go the same way, and end on other surfaces)
    const k = B.findIndex(b => b.bench === project.tab && Math.abs(b.x0 - s.o[0]) < 1e-6 && Math.abs(b.y0 - s.o[1]) < 1e-6 && (() => { const d = b.d3 || [b.dx, b.dy, b.uz || 0], l = Math.hypot(...d); return (d[0] * s.e[0] + d[1] * s.e[1] + d[2] * s.e[2]) / l > 0.9999; })());
    if (k < 0) return { pl: [none, none], ext: [0, 0] };
    const P = segPlanes(B, k), ex = [s.n[0], s.n[1], 0], ez = s.e, ey = [ez[1] * ex[2] - ez[2] * ex[1], ez[2] * ex[0] - ez[0] * ex[2], ez[0] * ex[1] - ez[1] * ex[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const loc = q => { if (!q) return none; const n = [dot(q.n3, ex), dot(q.n3, ey), dot(q.n3, ez)], r = [q.x - s.o[0], q.y - s.o[1], q.z - s.o[2]], pp = [dot(r, ex), dot(r, ey), dot(r, ez)]; return new T.Vector4(n[0], n[1], n[2], -dot(n, pp)); };
    return { pl: [loc(P.p0), loc(P.p1)], ext: [P.p0 ? Math.min(5, P.p0.tan) : 0, P.p1 ? Math.min(5, P.p1.tan) : 0] };
  }
  const magmaTexs = {}, fieldRamp = () => (benchLight() ? magmaPaper : magma);       // (the field's colours, the dark table's or a light one's)
  // the scattered field's ramp (plots.js scatRamp), the dark bench's or paper's
  const scatTex = {};
  function scatMap(paper) {
    const k = paper ? 'p' : 'd';
    if (!scatTex[k]) {
      const d = new Uint8Array(256 * 4);
      for (let i = 0; i < 256; i++) { const c = scatRamp(i / 255, paper); d.set([c[0], c[1], c[2], 255], i * 4); }
      const t = scatTex[k] = new T.DataTexture(d, 256, 1, T.RGBAFormat); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true;
    }
    return scatTex[k];
  }
  function magmaMap() {
    const k = benchLight() ? 'p' : 'd', ramp = fieldRamp();
    if (!magmaTexs[k]) {
      const d = new Uint8Array(256 * 4);
      for (let i = 0; i < 256; i++) { const c = ramp(i / 255); d.set([c[0], c[1], c[2], 255], i * 4); }
      const t = magmaTexs[k] = new T.DataTexture(d, 256, 1, T.RGBAFormat); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true;
    }
    return magmaTexs[k];
  }
  // the field in the light's own colours (Display › Field in true colour; kept with the bench as light.field3d)
  const trueCol = () => lined() || lightOf().field3d === 'colour';
  const VOL_LOOK = () => ({ vertexShader: VOL_VS, fragmentShader: VOL_FS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4,
    blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor });
  function volMeshes(G) {
    const V = R.vol, magmaTex = magmaMap();
    for (const s of V.segs) {
      const nc = Math.min(VOL_ROWS, s.ts.length), M = s.M, data = new Float32Array(s.I.length);
      const Sh = volShared(), top = Sh ? Sh.top : volDisp(V), K = top / ((Sh ? Sh.line : volDispLine(V)) || 1);
      for (let i = 0; i < data.length; i++) data[i] = Math.min(1e4, s.I[i] / top);   // above the top colour, held at it (half floats end at 65504)
      const tex = new T.DataTexture(data, M, s.two ? M * nc : nc, T.RedFormat, T.FloatType);
      tex.internalFormat = 'R16F'; tex.magFilter = tex.minFilter = T.LinearFilter; tex.needsUpdate = true;
      const Rm = Math.max(...s.rmax), cut = new Float32Array(3 * VOL_ROWS);
      // the surfaces its beam runs between, in the box's own frame (x across, z along), and how far past its ends to reach them
      const { pl, ext } = volPlanes(s);
      for (let j = 0; j < VOL_ROWS; j++) { const c = Math.min(j, nc - 1); cut.set([s.ts[c], s.rmax[c], s.two && s.pack ? s.pack[c] : 0], 3 * j); }
      const za = s.ta - ext[0] * Rm, zb = s.tb + ext[1] * Rm, geo = new T.BoxGeometry(2 * Rm, 2 * Rm, zb - za); geo.translate(0, 0, (za + zb) / 2);
      // (a beam ends on the face of the part it meets, so its box's end lies in that face: seen from the other side of
      // the part the two were at one depth, and the light behind the face showed through it in patches. The box's
      // faces are set a hair further off, so the part's face is the nearer.)
      const m3 = new T.ShaderMaterial({ ...VOL_LOOK(), side: T.BackSide,
        uniforms: { uTex: { value: tex }, uMap: { value: magmaTex }, uCut: { value: cut }, uNc: { value: nc }, uM: { value: M }, uTwo: { value: s.two ? 1 : 0 },
          uCol: { value: trueCol() ? new T.Vector3(...(s.rgb || [1, 1, 1])) : new T.Vector3(1, 0, 0) }, uK: { value: K }, uTa: { value: s.ta }, uTb: { value: s.tb }, uZa: { value: za }, uZb: { value: zb }, uP0: { value: pl[0] }, uP1: { value: pl[1] }, uR: { value: Rm }, uCam: { value: new T.Vector3() }, uPx: { value: new T.Vector3() } } });
      const o = new T.Mesh(geo, m3);
      const ex = new T.Vector3(s.n[0], s.n[1], 0), ez = new T.Vector3(s.e[0], s.e[1], s.e[2]), ey = ez.clone().cross(ex);
      o.matrixAutoUpdate = false; o.matrix.makeBasis(ex, ey, ez).setPosition(s.o[0], s.o[1], s.o[2]);
      o.layers.set(1);                                    // drawn only into the buffer (see volPass)
      o.userData.vol = s; o.userData.texs = [tex]; o.userData.lim = { za, zb, pl: pl.map(v => v.toArray()) };
      // its near faces are drawn, so the depth test is where the light starts along each line of sight, and
      // a part behind the beam (a screen with its pattern on its face) does not hide light in front of it;
      // from inside the box, its far faces (the march itself starts at the eye)
      o.onBeforeRender = (r, sc, cam) => {
        const inv = o.matrixWorld.clone().invert(), c = m3.uniforms.uCam.value.copy(cam.position).applyMatrix4(inv), pad = 1e-3 * (Rm + zb - za);
        cam.getWorldDirection(m3.uniforms.uPx.value).transformDirection(inv).multiplyScalar(2 * Math.tan(cam.fov * deg / 2) / R.volRT.height);
        m3.side = Math.abs(c.x) < Rm + pad && Math.abs(c.y) < Rm + pad && c.z > za - pad && c.z < zb + pad ? T.BackSide : T.FrontSide;
      };
      G.add(o);
    }
  }
  /* the buffers, coloured over the scene where the volumes were drawn among the light: the beams' on the bench's scale,
     a particle's scattered field (scatVolMeshes) on its own */
  function volQuad(G) {
    const dec = fieldDec(lightOf().scale), q = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ vertexShader: VOLQ_VS, fragmentShader: VOLQ_FS, transparent: true, depthTest: false, depthWrite: false,
      // (added and never past white: each colour takes what room the one behind has left)
      ...(benchLight() ? {} : { blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcColorFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor }),
      uniforms: { uAdd: { value: benchLight() ? 0 : 1 }, uAcc: { value: null }, uMap: { value: magmaMap() }, uTrue: { value: trueCol() ? lined() && benchLight() ? 2 : 1 : 0 }, uDec: { value: dec }, uScat: { value: null }, uMapS: { value: scatMap(benchLight()) }, uDecS: { value: 2 }, uS: { value: 0 } } }));
    q.frustumCulled = false; q.renderOrder = 2; q.userData.volQuad = true;
    q.onBeforeRender = () => {
      const u = q.material.uniforms, sc = R.scatVols && R.scatVols.length && R.scatRT;
      u.uDecS.value = sc ? scatDb(R.scatVols[0].userData.scatVol) / 20 : 2;    // (decades: half the Scale's dB, a tenth each)
      u.uAcc.value = R.volRT ? R.volRT.texture : null; u.uScat.value = sc ? R.scatRT.texture : u.uAcc.value; u.uS.value = sc ? 1 : 0;
    };
    G.add(q);
  }
  /* A particle's scattered field (its scatField: lastTrace.scat.fans[].field, engines/scatter-field.js) as glowing light,
     in the field's colours: a box round the particle, its shader taking each line of sight through the sphere of the
     field's reach. Along a line that passes the particle at b, s = b tan(a) and ds / r^2 = da / b, so the light added up,
     the integral of I(direction) / r^2 ds, is a sum over even steps in the angle a: a few tens of them hold it however near
     the line passes. A step past what its direction meets first (the stop the trace's probe found) adds nothing, and the
     march ends where the line of sight meets a solid part (the scene's depth, from the depth pass volPass makes). It goes
     into a buffer of its own, coloured on its own log scale (half the bench's decades: the light along a line falls as 1/b
     where the irradiance falls as 1/b^2), so it changes nothing of how the beam is drawn. */
  const SVOL_FS = `
    uniform sampler2D uI, uT, uDepth; uniform float uR, uRmin, uK, uNT, uNP; uniform vec2 uRes; uniform vec3 uCam; uniform mat4 uMVP;
    varying vec3 vP;
    void main() {
      vec3 ro = uCam, rd = normalize(vP - uCam);
      float sc = -dot(ro, rd), b2 = dot(ro, ro) - sc * sc, h2 = uR * uR - b2;
      if (h2 <= 0.0) discard;
      float hh = sqrt(h2), sN = max(sc - hh, 0.0), sF = sc + hh;
      if (sF <= sN) discard;
      float b = max(sqrt(max(b2, 0.0)), uRmin), a0 = atan((sN - sc) / b), a1 = atan((sF - sc) / b), da = (a1 - a0) / 48.0;
      float zs = texture2D(uDepth, gl_FragCoord.xy / uRes).r, jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453), sum = 0.0;
      // (worked out once a line of sight: where it meets what is solid, its z and w there straight lines in s; and the
      // tangent of each step from the last's, by the sum of two angles)
      vec4 c0 = uMVP * vec4(ro, 1.0), c1 = uMVP * vec4(rd, 0.0); float k = 2.0 * zs - 1.0, q1 = c1.z - k * c1.w, sZ = q1 > 0.0 ? (k * c0.w - c0.z) / q1 : 1e30;
      float t = tan(a0 + jit * da), dt = tan(da);
      for (int i = 0; i < 48; i++) {
        float s = sc + b * t; t = (t + dt) / (1.0 - t * dt);
        if (s > sZ) break;
        vec3 p = ro + rd * s;
        float r = length(p);
        if (r < 1e-9) continue;
        vec3 d = p / r;
        float th = acos(clamp(d.z, -1.0, 1.0)) / 3.14159265, ph = atan(d.y, d.x) / 6.28318531;
        vec2 uv = vec2(ph + 0.5 / uNP, (th * (uNT - 1.0) + 0.5) / uNT);
        if (r >= texture2D(uT, uv).r * uR) continue;
        sum += texture2D(uI, uv).r * da;
      }
      if (sum <= 0.0) discard;
      gl_FragColor = vec4(sum / b * uK, 0.0, 0.0, 1.0);
    }`;
  const SVOL_VS = 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  // (each field picture by its own identity: a particle turned keeps the same brightest value, so its top alone would
  // leave the glow of an earlier step in place, or a light layer kept for an earlier step brought back)
  const SVOL_IDS = new WeakMap(); let svolSeq = 0;
  const svolId = G => { let k = SVOL_IDS.get(G); if (!k) SVOL_IDS.set(G, (k = ++svolSeq)); return k; };
  // which of the particles' pictures are ticked (no part of the trace's key: engines/trace.js scatPics)
  const picsKey = () => project.elements.filter(e => e.type === 'particle').map(e => (e.scatField ? 'f' : '-') + (e.scatShape3d ? 'p' : '-')).join('');
  const scatVolKey = () => ((lastTrace.scat && lastTrace.scat.fans) || []).map(F => F.field ? F.part + ':' + svolId(F.field) + ':' + F.field.top + ':' + scatDb(F) : '').join();
  // a particle's Scale (the Scattering tab's, scatScale), in dB on the bench (0: linear); in 3D logarithmic over half of
  // them (the light along a line of sight falls as 1/b where the irradiance falls as 1/b², so the glow reaches as far)
  const scatDb = F => scatDbOf((getEl(F.part) || {}).scatScale);
  /* A particle's radiation pattern (its scatShape3d: lastTrace.scat.fans[].lobe, engines/scatter-field.js scatLobeBuild) as a
     surface about it: in each direction as far out as the intensity that way against the strongest (linear, whatever the
     Scale), its largest radius LOBE_K times the particle's sign (particleSizes, each frame: about 180 px close in, never
     more than 5 mm on the bench, and with the bench zoomed out that size on the bench). See-through and lit, so its shape reads, in the scattered field's colours, brighter
     where it reaches further; a part in front hides it. It turns with the particle, as its far field does. */
  const LOBE_K = 5;
  function scatLobeMeshes(G) {
    const paper = benchLight();
    for (const F of (lastTrace.scat && lastTrace.scat.fans) || []) {
      const L = F.lobe;
      if (!L || F.bench !== project.tab) continue;
      const nT = L.nT, nP = L.nP, pos = new Float32Array(3 * nT * (nP + 1)), colr = new Float32Array(3 * nT * (nP + 1)), idx = [];
      for (let i = 0; i < nT; i++) {
        const t = Math.PI * i / (nT - 1), st = Math.sin(t), ct = Math.cos(t);
        for (let j = 0; j <= nP; j++) {
          const a = 2 * Math.PI * j / nP, r = L.I[i * nP + (j % nP)], o = 3 * (i * (nP + 1) + j), c = scatRamp(0.25 + 0.6 * r, paper);
          pos[o] = r * st * Math.cos(a); pos[o + 1] = r * st * Math.sin(a); pos[o + 2] = r * ct;
          colr[o] = c[0] / 255; colr[o + 1] = c[1] / 255; colr[o + 2] = c[2] / 255;
        }
      }
      for (let i = 0; i < nT - 1; i++) for (let j = 0; j < nP; j++) { const a = i * (nP + 1) + j, b = a + nP + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(colr, 3)); geo.setIndex(idx);
      geo.computeVertexNormals();
      const m = new T.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: paper ? 0.62 : 0.5, roughness: 0.45, metalness: 0, side: T.DoubleSide, depthWrite: false,
        emissive: col(paper ? 0x000000 : 0x0b3a66), emissiveIntensity: paper ? 0 : 0.6 });
      const o = new T.Mesh(geo, m);
      o.position.set(F.pos[0], F.pos[1], F.pos[2]);
      o.renderOrder = 3; o.castShadow = false; o.receiveShadow = false;
      o.userData.lobe = F;
      G.add(o);
    }
  }
  function scatVolMeshes(G) {
    for (const F of (lastTrace.scat && lastTrace.scat.fans) || []) {
      const S = F.field;
      if (!S || F.bench !== project.tab || !(S.Imax > 0)) continue;
      // the pattern against its strongest direction (half floats hold no less than about 6e-8), and each direction's stop
      // as a share of the reach; theta down the rows, phi along them (wrapped round)
      const n = S.nT * S.nP, I = new Float32Array(n), Tt = new Float32Array(n);
      // (as far out as the Scale draws it: a deeper one, further)
      const Rd = scatReach(S, scatDb(F));
      for (let i = 0; i < n; i++) { I[i] = S.grid[i] / S.Imax; Tt[i] = Math.min(1, S.gridT[i] / Rd); }
      const tex = (d, lin) => { const t = new T.DataTexture(d, S.nP, S.nT, T.RedFormat, T.FloatType); t.internalFormat = lin ? 'R16F' : 'R32F'; t.magFilter = t.minFilter = lin ? T.LinearFilter : T.NearestFilter; t.wrapS = T.RepeatWrapping; t.needsUpdate = true; return t; };
      const tI = tex(I, true), tT = tex(Tt, false), geo = new T.BoxGeometry(2 * Rd, 2 * Rd, 2 * Rd);
      // (the light along a line of sight against the top of its scale: the brightest direction's, passing rTop from the particle)
      const m = new T.ShaderMaterial({ vertexShader: SVOL_VS, fragmentShader: SVOL_FS, transparent: true, depthWrite: false, depthTest: false, side: T.BackSide,
        blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor,
        uniforms: { uI: { value: tI }, uT: { value: tT }, uDepth: { value: null }, uR: { value: Rd }, uRmin: { value: S.rTop / 3 }, uK: { value: S.rTop / Math.PI }, uNT: { value: S.nT }, uNP: { value: S.nP },
          uRes: { value: new T.Vector2(1, 1) }, uCam: { value: new T.Vector3() }, uMVP: { value: new T.Matrix4() } } });
      const o = new T.Mesh(geo, m);
      o.position.set(F.pos[0], F.pos[1], F.pos[2]);
      o.frustumCulled = false;
      o.layers.set(2);                                    // drawn only into its own buffer (see volPass)
      o.userData.scatVol = F; o.userData.texs = [tI, tT];
      o.onBeforeRender = (r, sc, cam) => {
        m.uniforms.uCam.value.copy(cam.position).sub(o.position);
        m.uniforms.uMVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(o.matrixWorld);
        if (R.volRT) { m.uniforms.uDepth.value = R.volRT.depthTexture; m.uniforms.uRes.value.set(R.volRT.width, R.volRT.height); }
      };
      G.add(o);
      if (F.through && F.through.length) scatThroughMesh(G, F);
    }
  }
  /* Past the parts (the field's `through`: engines/scatter-field.js scatThrough): each ray of a cone that goes on as a
     ribbon facing the eye, as wide as its tube, carrying the light a line of sight through a round tube of it adds up
     (E d sqrt(1 - u²) across it, u from -1 to 1), into the scattered field's own buffer and on its scale, so where the
     light enters a part it joins the volume's. A tube narrower than SF_RIB mm is drawn that wide with the same light in it
     (a thread under a pixel would flicker); a solid part in front hides it (the depth pass). */
  const SF_RIB = 0.08;
  /* A sensor's chip face. Its pixels are a grating of their own pitch: room light of wavelength l leaves it where
     sin(out) + sin(in) = m l / pitch along each of its two axes, so each colour goes its own way and the face shimmers
     as the view turns (the sheen of a real chip). Here: for each of the view's lights (CCD_LIGHTS), and each axis, the
     wavelengths that reach the eye by the orders that fit in the visible, added as colours. Where a pixel is wide
     enough on the page to see, the grid itself is drawn, each pixel under a colour mosaic in its filter's colour. */
  const CCD_VS = `
    varying vec3 vP, vN, vA, vB; varying vec2 vUv;
    void main() {
      vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz;
      mat3 m = mat3(modelMatrix);
      vN = normalize(m * vec3(1.0, 0.0, 0.0)); vA = normalize(m * vec3(0.0, 1.0, 0.0)); vB = normalize(m * vec3(0.0, 0.0, 1.0));
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const CCD_FS = `
    uniform vec2 uN; uniform vec2 uPitch; uniform vec3 uBase, uCell; uniform float uTwo, uGain; uniform float uBayer; uniform vec4 uPat; uniform vec3 uL[7]; uniform float uW[7];
    varying vec3 vP, vN, vA, vB; varying vec2 vUv;
    // a wavelength (nm) as a colour: three bumps, red, green and blue
    vec3 hue(float l) { vec3 d = (vec3(l) - vec3(610.0, 540.0, 455.0)) / vec3(45.0, 40.0, 30.0); return exp(-0.5 * d * d) * step(380.0, l) * step(l, 780.0); }
    // what one axis of the grating sends to the eye: s the sines' sum along it, p its pitch (nm)
    vec3 orders(float s, float p) {
      float q = abs(s) * p; if (q < 380.0) return vec3(0.0);
      float m0 = max(1.0, ceil(q / 780.0)), n = 0.0; vec3 c = vec3(0.0);
      // (orders that overlap share the light between them: many of them come to white, no brighter than one)
      for (int k = 0; k < 8; k++) { float l = q / (m0 + float(k)); c += hue(l); n += step(380.0, l); }
      return c / max(1.0, n);
    }
    vec3 filt(float k) { return k < 0.5 ? vec3(0.85, 0.18, 0.16) : k < 1.5 ? vec3(0.2, 0.75, 0.25) : vec3(0.18, 0.3, 0.9); }
    void main() {
      vec3 V = normalize(cameraPosition - vP), N = normalize(vN);
      if (dot(V, N) < 0.0) { if (uTwo < 0.5) discard; N = -N; }
      vec3 sheen = vec3(0.0);
      for (int i = 0; i < 7; i++) {
        // the view's own lights: its sun, and the lamps of the room round it
        vec3 L = uL[i];
        float f = uW[i] * (max(0.0, dot(L, N)) + 0.15);
        sheen += f * (orders(dot(L, vA) + dot(V, vA), uPitch.x) + orders(dot(L, vB) + dot(V, vB), uPitch.y));
      }
      float face = 0.6 + 0.4 * dot(V, N);
      vec3 base = uBase * face;
      vec3 col = base + uGain * sheen;
      // the pixels themselves, where one is wide enough on the page to see
      vec2 g = vUv * uN, w = fwidth(g);
      float seen = 1.0 - smoothstep(0.12, 0.35, max(w.x, w.y));
      if (seen > 0.0) {
        vec2 c = floor(g), e = abs(fract(g) - 0.5);
        float line = max(smoothstep(0.5 - 1.5 * w.x, 0.5 - 0.5 * w.x, e.x), smoothstep(0.5 - 1.5 * w.y, 0.5 - 0.5 * w.y, e.y));
        vec3 cell = uCell * face;
        if (uBayer > 0.5) { float k = mod(c.x, 2.0) + 2.0 * mod(uN.y - 1.0 - c.y, 2.0); cell = 0.55 * filt(k < 0.5 ? uPat.x : k < 1.5 ? uPat.y : k < 2.5 ? uPat.z : uPat.w); }
        col = mix(col, mix(cell + 0.08 * sheen, vec3(0.02), line), seen);
      }
      gl_FragColor = vec4(col, 1.0);
    }`;
  /* the 3D view's lights as the chip sees them, each a direction and a weight: its sun (where the scene puts it, see
     the sun's place below) and the six lamps of the room it is lit by (three.js's RoomEnvironment, turned to be z up) */
  const CCD_LIGHTS = [[-0.45, -0.75, 2.2, 1.6], [-16.1, -8.2, 14.4, 0.2], [-16.1, 8.2, 18, 0.2], [14.9, 1.8, 12.2, 0.07], [-0.46, -14.5, 8.9, 0.17], [3.2, 12.5, 11.5, 0.08], [0, 0, 20, 0.4]];
  /* a ruled face at x, hw by hz half across: n its lines each way, pitch their spacing (nm; 0: none that way), base
     its own colour and cell a ruled cell's seen close; two: seen from behind as well; gain: how bright the sheen;
     glass: the sheen alone, added to what is behind it (a transmission grating) */
  function sheenFace(hw, hz, x, o) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute([x, -hw, -hz, x, hw, -hz, x, hw, hz, x, -hw, hz], 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    return new T.Mesh(geo, new T.ShaderMaterial(Object.assign({ vertexShader: CCD_VS, fragmentShader: CCD_FS, side: T.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      uniforms: { uN: { value: new T.Vector2(...o.n) }, uPitch: { value: new T.Vector2(...o.pitch) }, uBase: { value: new T.Vector3(...o.base) }, uCell: { value: new T.Vector3(...(o.cell || o.base)) }, uTwo: { value: o.two ? 1 : 0 }, uGain: { value: o.gain || 0.3 },
        uBayer: { value: o.pat ? 1 : 0 }, uPat: { value: new T.Vector4(...(o.pat || [1, 1, 1, 1])) },
        uL: { value: CCD_LIGHTS.map(l => new T.Vector3(l[0], l[1], l[2]).normalize()) }, uW: { value: CCD_LIGHTS.map(l => l[3]) } } },
      o.glass ? { transparent: true, blending: T.AdditiveBlending, depthWrite: false } : {})));
  }
  /* a face of lenslets: each one's curve as the light sees it, by how its surface leans across its cell. The lenses are
     microns deep, so the face is flat and only its shading is theirs (a lean drawn no gentler than can be seen) */
  function lensletFace(p, R, hw, hz, x) {
    const n = 64, cv = document.createElement('canvas'); cv.width = cv.height = n;
    const c = cv.getContext('2d'), im = c.createImageData(n, n), s = Math.sign(R) * Math.max(0.35, Math.min(1, p / Math.abs(R)));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = s * (2 * (i + 0.5) / n - 1), b = -s * (2 * (j + 0.5) / n - 1), l = Math.hypot(a, b, 1); im.data.set([127.5 + 127.5 * a / l, 127.5 + 127.5 * b / l, 127.5 + 127.5 / l, 255], 4 * (j * n + i)); }
    c.putImageData(im, 0, 0);
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
    const geo = new T.BufferGeometry(), U = hw / p + 0.5, W = hz / p + 0.5;
    geo.setAttribute('position', new T.Float32BufferAttribute([x, -hw, -hz, x, hw, -hz, x, hw, hz, x, -hw, hz], 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0], 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute([0.5 - U + 0.5, 0.5 - W + 0.5, U, 0.5 - W + 0.5, U, W, 0.5 - U + 0.5, W], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const m = mat.glass(0xd3e4e8, 0.3); m.normalMap = t; m.roughness = 0.18;
    return mesh(geo, m);
  }
  function ccdFace(el, hw, hz) {
    const on = el.bayer && el.bayer !== 'none';
    return sheenFace(hw, hz, 0.02, { n: [el.nx, el.line ? 1 : el.ny], pitch: [el.pitch * 1000, (el.line ? el.pixH : el.pitch) * 1000], base: [0.10, 0.12, 0.2], cell: [0.26, 0.312, 0.52],
      pat: on ? el.bayer.split('').map(ch => 'RGB'.indexOf(ch)) : null });
  }
  /* A coated face's own colour: a shell just outside the glass that shows what the coating reflects of the room, by
     the reflectance the trace uses (core/looks.js coatLook), looked up at the angle the face is seen at, so a layer
     stack's colour moves as the view turns, as the real coating's does. The more it reflects, the less is seen through it. */
  const COAT_VS = `
    varying vec3 vP, vN;
    void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
  const COAT_FS = `
    uniform sampler2D uT; uniform float uSteps; uniform vec3 uL[7]; uniform float uW[7];
    varying vec3 vP, vN;
    void main() {
      vec3 V = normalize(cameraPosition - vP), N = normalize(vN);
      float c = dot(V, N); if (c < 0.0) { N = -N; c = -c; }
      vec3 Rc = texture2D(uT, vec2(((1.0 - c) * uSteps + 0.5) / uSteps, 0.5)).rgb;
      float room = 0.5;
      for (int i = 0; i < 7; i++) room += 1.2 * uW[i] * pow(max(0.0, dot(N, normalize(uL[i] + V))), 30.0);
      gl_FragColor = vec4(min(vec3(1.0), Rc * room), clamp(1.3 * max(Rc.r, max(Rc.g, Rc.b)), 0.0, 0.9));
    }`;
  function coatMat(look) {
    const tex = new T.DataTexture(new Float32Array(look.rgb.flatMap((v, i) => i % 3 === 2 ? [v, 1] : [v])), look.steps, 1, T.RGBAFormat, T.FloatType);
    tex.magFilter = tex.minFilter = T.LinearFilter; tex.needsUpdate = true;
    return new T.ShaderMaterial({ vertexShader: COAT_VS, fragmentShader: COAT_FS, side: T.DoubleSide, toneMapped: false, transparent: true, depthWrite: false,
      uniforms: { uT: { value: tex }, uSteps: { value: look.steps }, uL: { value: CCD_LIGHTS.map(l => new T.Vector3(l[0], l[1], l[2]).normalize()) }, uW: { value: CCD_LIGHTS.map(l => l[3]) } } });
  }
  /* A metal mirror's face: polished metal in the colour the metal reflects (core/looks.js metalRgb, or a coating's own),
     with the room's light in it: paler towards the walls and the ceiling, dark towards the table, and the view's lights
     as soft patches that move over it as the view turns. A look worked out on the face, as the coatings' and the chips'
     are: the bench is not drawn again in it. r: the face's half-height, over which the light on it varies a little. */
  const SHEEN_FS = `
    uniform vec3 uC; uniform vec2 uRoom; uniform float uR; uniform vec3 uL[7]; uniform float uW[7];
    varying vec3 vP, vN, vO;
    void main() {
      vec3 V = normalize(cameraPosition - vP), N = normalize(vN); if (dot(V, N) < 0.0) N = -N;
      vec3 D = normalize(reflect(-V, N) + 0.28 * vec3(0.0, 0.0, vO.z / uR) + 0.28 * vO.y / uR * normalize(cross(vec3(0.0, 0.0, 1.0), N) + vec3(1e-5, 0.0, 0.0)));
      float room = mix(uRoom.x, uRoom.y, smoothstep(-0.55, 0.75, D.z));
      for (int i = 0; i < 7; i++) room += 0.55 * uW[i] * pow(max(0.0, dot(D, uL[i])), 14.0);
      room += 0.16 * smoothstep(0.1, 0.9, sin(9.0 * dot(D, normalize(vec3(0.6, 0.35, 0.9))) + 0.6));
      gl_FragColor = vec4(min(vec3(1.0), mix(uC, vec3(1.0), pow(1.0 - abs(dot(V, N)), 5.0)) * room), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  const SHEEN_VS = 'varying vec3 vP, vN, vO; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vO = position; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }';
  const sheenMat = (rgb, r) => new T.ShaderMaterial({ vertexShader: SHEEN_VS, fragmentShader: SHEEN_FS, side: T.DoubleSide,
    uniforms: { uC: { value: new T.Vector3(...rgb) }, uRoom: { value: benchLight() ? new T.Vector2(0.42, 0.95) : new T.Vector2(0.10, 0.62) },   // (the table's end and the ceiling's: a pale room round the light bench)
      uR: { value: Math.max(1e-3, r) }, uL: { value: CCD_LIGHTS.map(l => new T.Vector3(l[0], l[1], l[2]).normalize()) }, uW: { value: CCD_LIGHTS.map(l => l[3]) } } });
  /* Glass shows by what it reflects and by its edges: over each clear body of a part, the room's reflections alone (added
     to what is seen through it), and its edges drawn faintly. */
  function glassShine(G) {
    const L = [];
    G.traverse(o => { if (o.isMesh && o.material && o.material.userData && o.material.userData.glassy) L.push(o); });
    for (const o of L) {
      const sh = new T.Mesh(o.geometry, new T.MeshStandardMaterial({ color: 0x000000, metalness: 0, roughness: 0.02, transparent: true, blending: T.AdditiveBlending, depthWrite: false, envMapIntensity: benchLight() ? 0.01 : 0.1 }));
      const e = new T.LineSegments(new T.EdgesGeometry(o.geometry, 40), new T.LineBasicMaterial({ color: benchLight() ? 0x5f8088 : 0xd8f0ee, transparent: true, opacity: 0.5, depthWrite: false }));
      sh.userData.shine = true; sh.renderOrder = 3; e.raycast = () => {};
      o.add(sh, e);
    }
    return G;
  }
  const coatShell = (geo, look) => { const o = new T.Mesh(geo, coatMat(look)); o.userData.texs = [o.material.uniforms.uT.value]; o.renderOrder = 2; return o; };
  /* Light a part gives out along a beam through it, each from what the trace worked out for that beam.
     A vapour cell: the atoms send back out, in every direction, the light they take from the beam, so the beam's path
     through the vapour glows at the line's colour, by the power absorbed (the trace's transmission for that beam,
     lastTrace.cells), brightest where the beam comes in when the vapour is thick. A doubling crystal: the harmonic
     grows along the crystal (core/looks.js shgAlong), so its colour comes up partway through and joins the beam that
     leaves. Each a soft tube about the beam, see-through, brighter where there is more light. */
  function glowTube(G, blend, pts, colour) {
    // pts: [x, y, z, radius, alpha] along it
    if (pts.length < 2 || !pts.some(q => q[4] > 0.004)) return;
    const nt = 14, pos = [], rgba = [], idx = [], c = col(colour);
    const d = [0, 1, 2].map(k => pts[pts.length - 1][k] - pts[0][k]), dl = Math.hypot(...d) || 1, e = d.map(v => v / dl);
    const hl = Math.hypot(e[0], e[1]), n = hl > 1e-9 ? [-e[1] / hl, e[0] / hl, 0] : [1, 0, 0], v = [e[1] * n[2] - e[2] * n[1], e[2] * n[0] - e[0] * n[2], e[0] * n[1] - e[1] * n[0]];
    for (const q of pts) for (let j = 0; j < nt; j++) { const a = 2 * Math.PI * j / nt, cu = Math.cos(a) * q[3], cv = Math.sin(a) * q[3]; pos.push(q[0] + n[0] * cu + v[0] * cv, q[1] + n[1] * cu + v[1] * cv, q[2] + n[2] * cu + v[2] * cv); rgba.push(c.r, c.g, c.b, Math.min(0.8, q[4])); }
    for (let s2 = 0; s2 < pts.length - 1; s2++) for (let j = 0; j < nt; j++) { const a = s2 * nt + j, b = s2 * nt + (j + 1) % nt; idx.push(a, a + nt, b + nt, a, b + nt, b); }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(rgba, 4)); geo.setIndex(idx);
    G.add(new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: blend, side: T.DoubleSide, depthWrite: false })));
  }
  function glowMeshes(G, blend) {
    if (lightMode() === 'rays') return;
    // (a beam's shares along one path, its two polarisations, are one beam here)
    const seen = new Map();
    for (const h of lastTrace.cells || []) { if (!(h.T >= 0 && h.T < 1 && h.P > 0)) continue; const k = [h.id, h.src, h.nu, h.ly.toFixed(4), h.dir[0].toFixed(5), h.dir[1].toFixed(5)].join(); const o = seen.get(k); if (o) { o.T = (o.T * o.P + h.T * h.P) / (o.P + h.P); o.P += h.P; } else seen.set(k, Object.assign({}, h)); }
    const cells = [...seen.values()], top = Math.max(1e-30, ...cells.map(h => h.P));
    for (const h of cells) {
      const el = getEl(h.id);
      if (!el || (el.bench || project.tab) !== project.tab || !(Math.abs(h.dir[0]) > 1e-6)) continue;
      const f = frame(el), H = el.cellLen / 2, n = 16, aL = -Math.log(Math.max(1e-6, h.T)), lost = 1 - h.T, sg = h.dir[0] > 0 ? 1 : -1;
      const nm = C_SI * 1e9 / h.nu, lit = 0.45 * Math.sqrt(h.P * lost / top), z = zOf(el), pts = [];
      for (let k = 0; k <= n; k++) {
        const u = k / n, lx = sg * H * (2 * u - 1), [x, y] = toWorld(f, lx, h.ly + lx * h.dir[1] / h.dir[0]);
        pts.push([x, y, z, h.w, lit * (aL > 1e-9 ? aL * Math.exp(-aL * u) / lost : 1)]);
      }
      // (soft: three shells about the beam, each wider and fainter, none past the glass)
      for (const [k, a] of [[1, 0.5], [2, 0.3], [3.2, 0.2]]) glowTube(G, blend, pts.map(q => [q[0], q[1], q[2], Math.min(el.length / 2 - 0.5, k * q[3]), a * q[4]]), wavelengthColour(nm));
    }
    for (const h of lastTrace.nlc || []) {
      const el = getEl(h.id), P2 = el && shgAlong(el, h);
      if (!P2 || (h.bench || project.tab) !== project.tab) continue;
      const Lp = el.nlLen / (h.cth > 0 ? h.cth : 1), n = P2.length - 1, most = Math.max(...P2), z = h.z === undefined ? zOf(el) : h.z;
      const b = beamAt(h.q[0], h.q[1], h.n, h.nm, 1), r = Math.max(0.03, (b && b.w > 0 ? b.w : 0.1) / Math.SQRT2);
      glowTube(G, blend, P2.map((p, k) => { const t = Lp * (k / n - 0.5); return [h.x + h.dir[0] * t, h.y + h.dir[1] * t, z, r, 0.45 * Math.sqrt(Math.max(0, p) / most)]; }), wavelengthColour(h.nm / 2));
    }
  }
  const RIB_VS = `
    attribute vec3 aQ; attribute float aSide, aV, aW; varying float vV, vU;
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.0), q = modelViewMatrix * vec4(aQ, 1.0);
      vec3 t = q.xyz - p.xyz, n = cross(t, p.xyz);
      float l = length(n);
      n = l > 1e-12 ? n / l : vec3(0.0, 1.0, 0.0);
      p.xyz += n * aSide * 0.5 * aW;
      vV = aV; vU = aSide;
      gl_Position = projectionMatrix * p;
    }`;
  const RIB_FS = `
    uniform sampler2D uDepth; uniform vec2 uRes; varying float vV, vU;
    void main() {
      if (gl_FragCoord.z > texture2D(uDepth, gl_FragCoord.xy / uRes).r) discard;
      gl_FragColor = vec4(vV * sqrt(max(0.0, 1.0 - vU * vU)), 0.0, 0.0, 1.0);
    }`;
  function scatThroughMesh(G, F) {
    const S = F.field;
    // (counted first, then written straight into typed arrays: a cone's rays past the parts are tens of thousands of quads,
    // and the arrays built a number at a time took a tenth of a second for each step of a sweep, at its first cycle)
    let nq = 0;
    for (const c of F.through) for (const r of c.rays) {
      const s = r.s, n = s.length / 5;
      for (let m = 0; m + 1 < n; m++) { const a = 5 * m, b = 5 * (m + 1); if (!(s[a] === s[b] && s[a + 1] === s[b + 1] && s[a + 2] === s[b + 2])) nq++; }
    }
    if (!nq) return;
    const pos = new Float32Array(12 * nq), q = new Float32Array(12 * nq), side = new Float32Array(4 * nq), val = new Float32Array(4 * nq), wid = new Float32Array(4 * nq);
    const idx = 4 * nq > 65535 ? new Uint32Array(6 * nq) : new Uint16Array(6 * nq);
    let nv = 0, ni = 0;
    // each end: its place, the other end (the ribbon's way), which edge, and its light on the field's scale
    const put = (s, o, oo, sg) => {
      const d = s[o + 4], w = Math.max(d, SF_RIB), k = 3 * nv;
      pos[k] = s[o]; pos[k + 1] = s[o + 1]; pos[k + 2] = s[o + 2]; q[k] = s[oo]; q[k + 1] = s[oo + 1]; q[k + 2] = s[oo + 2];
      side[nv] = sg; wid[nv] = w; val[nv] = s[o + 3] * d * d / w / S.line; nv++;
    };
    for (const c of F.through) for (const r of c.rays) {
      const s = r.s, n = s.length / 5;
      for (let m = 0; m + 1 < n; m++) {
        const a = 5 * m, b = 5 * (m + 1);
        if (s[a] === s[b] && s[a + 1] === s[b + 1] && s[a + 2] === s[b + 2]) continue;
        const v0 = nv;
        put(s, a, b, 1); put(s, a, b, -1); put(s, b, a, -1); put(s, b, a, 1);
        idx[ni++] = v0; idx[ni++] = v0 + 1; idx[ni++] = v0 + 2; idx[ni++] = v0; idx[ni++] = v0 + 2; idx[ni++] = v0 + 3;
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('aQ', new T.BufferAttribute(q, 3));
    geo.setAttribute('aSide', new T.BufferAttribute(side, 1)); geo.setAttribute('aV', new T.BufferAttribute(val, 1)); geo.setAttribute('aW', new T.BufferAttribute(wid, 1));
    geo.setIndex(new T.BufferAttribute(idx, 1));
    const m = new T.ShaderMaterial({ vertexShader: RIB_VS, fragmentShader: RIB_FS, transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide,
      blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor,
      uniforms: { uDepth: { value: null }, uRes: { value: new T.Vector2(1, 1) } } });
    const o = new T.Mesh(geo, m);
    o.frustumCulled = false; o.layers.set(2); o.userData.scatThru = F;
    o.onBeforeRender = () => { if (R.volRT) { m.uniforms.uDepth.value = R.volRT.depthTexture; m.uniforms.uRes.value.set(R.volRT.width, R.volRT.height); } };
    G.add(o);
  }
  /* the volumes' light, added up into a buffer the size of the view before the scene is drawn: first the
     depth of what is solid (so a part in front of a beam hides it), then each volume, its light added */
  /* While the view turns, pans or zooms, or a sweep plays, the glow is worked out at half the size each way (a quarter of
     the GPU's work: its march through the volumes is most of a frame's), laid over the picture smoothly; once the view
     holds still for VOL_STILL_MS, it is drawn again at full size. (A picture saved is always full size; in the tests a sweep
     playing does not lower it.) */
  const VOL_STILL_MS = 220;
  function camMoved() { R.camMoved = performance.now(); clearTimeout(R.gzRest); R.gzRest = setTimeout(() => { if (R && active()) rested(); }, 60); }
  function volScale(full) {
    if (full) return 1;
    const now = performance.now(), moving = now - (R.camMoved || -1e9) < VOL_STILL_MS, play = playing.size > 0 && !TEST_MODE;
    if (moving) { clearTimeout(R.volSharp); R.volSharp = setTimeout(need0, VOL_STILL_MS - (now - R.camMoved) + 20); }
    return moving || play ? 0.5 : 1;
  }
  // (line art has no table: nothing of the light is behind it)
  function noTable(f) { const b = R.groups.board, was = b.visible; if (lined()) b.visible = false; try { f(); } finally { b.visible = was; } }
  function volPass(full) {
    const ms = R.volMeshes, sv = R.scatVols;
    if ((!ms || !ms.length) && (!sv || !sv.length)) return;
    const { gl, scene, camera } = R, sz = gl.getDrawingBufferSize(new T.Vector2()), f = volScale(full);
    sz.set(Math.max(1, Math.round(sz.x * f)), Math.max(1, Math.round(sz.y * f)));
    // (its depth a texture, which a particle's scattered field reads: see scatVolMeshes)
    // (read through linear filtering: at full size each pixel is a texel's centre, the same as nearest; at half, smooth)
    if (!R.volRT) R.volRT = new T.WebGLRenderTarget(sz.x, sz.y, { type: T.HalfFloatType, depthBuffer: true, depthTexture: new T.DepthTexture(sz.x, sz.y), minFilter: T.LinearFilter, magFilter: T.LinearFilter });
    else if (R.volRT.width !== sz.x || R.volRT.height !== sz.y) R.volRT.setSize(sz.x, sz.y);
    const hid = [];
    scene.traverse(o => {
      if (!o.visible || !(o.isMesh || o.isLine || o.isPoints || o.isSprite)) return;
      const m = [].concat(o.material)[0];
      if (!o.isMesh || !m || m.transparent || m.depthWrite === false) { o.visible = false; hid.push(o); }
    });
    const cc = gl.getClearColor(new T.Color()), ca = gl.getClearAlpha(), sh = gl.shadowMap.needsUpdate;
    gl.shadowMap.needsUpdate = false;
    // (the solid parts' depth, kept while they and the camera stand as they did: light that plays goes by the same parts)
    scene.updateMatrixWorld(); camera.updateMatrixWorld();
    const at = [sz.x, sz.y, ...camera.matrixWorld.elements, ...camera.projectionMatrix.elements];
    scene.traverseVisible(o => { if (o.isMesh) { const g = o.geometry, q = g.attributes.position; at.push(o.id, g.id, q ? q.version : 0, g.drawRange.start, g.drawRange.count, o.isInstancedMesh ? o.count + 1e4 * o.instanceMatrix.version : 0, ...o.matrixWorld.elements); } });
    const same = R.volRT.depthOf && R.volRT.depthOf.length === at.length && at.every((v, i) => v === R.volRT.depthOf[i]);
    gl.setRenderTarget(R.volRT); gl.setClearColor(0x000000, 0); gl.clear(true, !same, false);
    if (!same) {
      scene.overrideMaterial = R.depthOnly || (R.depthOnly = new T.MeshBasicMaterial({ colorWrite: false }));
      gl.render(scene, camera);
      scene.overrideMaterial = null; R.volRT.depthOf = at;
    }
    for (const o of hid) o.visible = true;
    camera.layers.set(1); gl.render(scene, camera); camera.layers.set(0);
    if (sv && sv.length) {
      if (!R.scatRT) R.scatRT = new T.WebGLRenderTarget(sz.x, sz.y, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
      else if (R.scatRT.width !== sz.x || R.scatRT.height !== sz.y) R.scatRT.setSize(sz.x, sz.y);
      gl.setRenderTarget(R.scatRT); gl.clear(true, false, false);
      camera.layers.set(2); gl.render(scene, camera); camera.layers.set(0);
    }
    gl.setRenderTarget(null); gl.setClearColor(cc, ca); gl.shadowMap.needsUpdate = sh;
  }
  /* the key under the 3D view while it shows the field: its colours against irradiance, and
     what is under the pointer */
  function keyShow() {
    if (!D) return;
    const beam = active() && R && lightOf().field && (R.vol || R.volBusy), sv = active() && R && R.scatVols && R.scatVols.length ? R.scatVols : null;
    D.vkey.hidden = !(beam || sv);
    D.vread = null;
    if (D.vkey.hidden) return;
    const bar = f => { const cv = document.createElement('canvas'); cv.width = 240; cv.height = 1; const g = cv.getContext('2d'), img = g.createImageData(240, 1); for (let i = 0; i < 240; i++) { const c = f(i / 239); img.data.set([c[0], c[1], c[2], 255], i * 4); } g.putImageData(img, 0, 0); return cv; };
    const tks = ticks => h('div', { class: 'tk' }, ...ticks.map(([f, v]) => h('span', { style: 'left:' + (100 * f) + '%' }, v ? (f === 1 ? '\u2265 ' : '') + fmtLine(v) : '0')));
    const parts = [];
    if (beam && !R.vol) parts.push(h('b', null, 'Working out the field in 3D\u2026'));
    else if (beam) {
      const Sh = volShared(), pk = Sh ? Sh.line : volDispLine(R.vol), dec = fieldDec(lightOf().scale);
      const ticks = dec ? [[0, pk * 10 ** -dec], [0.5, pk * 10 ** (-dec / 2)], [1, pk]] : [[0, 0], [0.5, pk / 2], [1, pk]];
      parts.push(h('b', { title: 'The irradiance added up along each line of sight, as light scattered evenly out of the beam would look: side-on through a beam\u2019s middle, its power per mm across it. More (looking along a beam, or into a focus) shows in the top colour' }, (R.volBusy ? 'A moment ago, being worked out again: light' : 'Light') + ' along the line of sight' + (dec ? ', log (' + dec * 10 + ' dB)' : '') + (trueCol() ? ', in the light\u2019s own colours' : '')), bar(trueCol() ? v => { const g = Math.round(255 * (0.25 + 0.75 * v) * Math.min(1, v / 0.06)); return [g, g, g]; } : fieldRamp()), tks(ticks));
    }
    // a particle's scattered field (scatVolMeshes): its own colours and scale, the light along a line of sight in W/mm as its
    // pass adds it up; its top the strongest direction's, seen passing rTop from the particle (the field's `line`)
    if (sv) {
      const F = sv[0].userData.scatVol, G = F.field, el = getEl(F.part), db = scatDb(F), d3 = db / 20, lin = !db;
      parts.push(h('b', { class: 'sc', title: 'An estimate of the light the particle scatters (its far-field pattern over r\u00b2, stopped at the first part each direction meets), added up along each line of sight, on a log scale of its own: the scattered light is far fainter than the beam' + (sv.length > 1 ? '. The scale is the first particle\u2019s; each has its own' : '') },
        'Scattered by ' + (el ? el.name : 'the particle') + ', along the line of sight, ' + (lin ? 'linear' : 'log (' + d3 * 10 + ' dB)')), bar(v => scatRamp(v, benchLight())),
        tks(lin ? [[0, 0], [0.5, G.line / 2], [1, G.line]] : [[0, G.line * 10 ** -d3], [0.5, G.line * 10 ** (-d3 / 2)], [1, G.line]]));
    }
    if (R.vol || sv) parts.push(D.vread = h('div', { class: 'rd' }, 'Point at the light to read it'));
    D.vkey.replaceChildren(...parts);
    if (D.vread && D.vat) { R.groups.light.updateMatrixWorld(true); readVol(D.vat); }                 // (the pointer still: the new light under it read, a sweep's step after step)
  }
  /* along the line of sight under the pointer, a particle's scattered field as its shader adds it up (the light along it,
     W/mm, from the field's grid with its stops, unhidden by parts, which the shader's depth test hides), and the brightest
     irradiance on it and where: { L, I, p } for the particle that gives most, or null */
  function scatUnder(e) {
    if (!R || !R.scatVols || !R.scatVols.length) return null;
    const rc = new T.Raycaster(); rc.setFromCamera(ndc(e), R.camera);
    let best = null;
    for (const o of R.scatVols) {
      const F = o.userData.scatVol, G = F.field, Rd = scatReach(G, scatDb(F)), ro = rc.ray.origin.clone().sub(o.position), rd = rc.ray.direction;
      const sc = -ro.dot(rd), b2 = ro.lengthSq() - sc * sc, h2 = Rd * Rd - b2;
      if (h2 <= 0) continue;
      const hh = Math.sqrt(h2), sN = Math.max(sc - hh, 0), sF = sc + hh;
      if (sF <= sN) continue;
      const b = Math.max(Math.sqrt(Math.max(b2, 0)), G.rTop / 3), a0 = Math.atan((sN - sc) / b), a1 = Math.atan((sF - sc) / b), n = 200, da = (a1 - a0) / n;
      let L = 0, top = null;
      for (let i = 0; i < n; i++) {
        const s = sc + b * Math.tan(a0 + (i + 0.5) * da), p = ro.clone().addScaledVector(rd, s), I = scatFieldAt(G, p.x, p.y, p.z, Rd);
        L += I * p.lengthSq() / b * da;               // (I r^2 ds / r^2 = I r^2 da / b)
        if (I > 0 && (!top || I > top.I)) top = { I, p: p.add(o.position).toArray() };
      }
      if (L > 0 && (!best || L > best.L)) best = { L, I: top.I, p: top.p, name: (getEl(F.part) || {}).name };
    }
    return best;
  }
  /* along the line of sight under the pointer: the light added up (L, W/mm, as its colour shows it), and
     the brightest irradiance on it and where: { L, I, p } */
  function volUnder(e) {
    if (!R || !R.vol || !R.volMeshes || !R.volMeshes.length) return null;
    const rc = new T.Raycaster(); rc.setFromCamera(ndc(e), R.camera);
    let best = null, L = 0;
    for (const o of R.volMeshes) {
      const inv = o.matrixWorld.clone().invert(), ro = rc.ray.origin.clone().applyMatrix4(inv), rd = rc.ray.direction.clone().transformDirection(inv);
      const r = volRay(o.userData.vol, ro.toArray(), rd.toArray(), o.userData.lim);
      if (!r) continue;
      L += r.L;
      if (!best || r.I > best.I) best = { I: r.I, p: rc.ray.at(r.s, new T.Vector3()).toArray() };
    }
    return best && Object.assign(best, { L });
  }
  function readVol(e) {
    if (!D || !D.vread || D.vkey.hidden) return;
    const r = R.vol ? volUnder(e) : null, q = scatUnder(e);
    const at = x => x.p.map(v => v.toFixed(1)).join(', ') + ' mm';
    D.vread.textContent = !r && !q ? 'Point at the light to read it' : [r ? fmtLine(r.L) + '; brightest ' + fmtIrr(r.I) + ' at ' + at(r) : '',
      q ? 'Scattered: ' + fmtLine(q.L) + '; brightest ' + fmtIrr(q.I) + ' at ' + at(q) : ''].filter(Boolean).join(' \u00b7 ');
  }
  /* A breadboard's holes seen with their depth, by the table top's own shader: each pixel finds the hole it is in (on the
     25 mm grid, centred on the bench's multiples of PITCH), follows the line of sight down into that hole's cylinder (one
     quadratic: where it leaves the circle) and shows the wall it meets, darker the deeper and lit on the side facing the
     light, with an M6 thread's 1 mm rings, or the dark bottom past HOLE_D; a thin bright chamfer round its rim. Drawn
     only: the top stays flat. Where a hole is a pixel or two across it fades back to the painted hole, so a far grid does
     not shimmer. */
  /* The plate itself: steel, sanded every way to a pale satin, as an optical table's is. Its scuffs are a scan of brushed
     metal (scans.metal: how bright, how rough and how tipped it is, across the grain, in its three colours) laid six ways,
     each in patches of its own, with a faint unevenness over centimetres. SCAN_MID: the scan's own averages */
  const SCAN_MID = [0.584, 0.471, 0.502];
  const ALU_ENV = paper => (paper ? 1.2 : 1);
  const HOLE_R = 3.125, HOLE_D = 10, HOLE_CH = 1.15;
  function holeDepth(m, paper, bg) {
    const B = new T.Color(bg);                                // (the table's own colour, linear, under the painted hole)
    if (!R.aluMap) {
      // (no scan: an even plate)
      R.aluMap = scans.metal ? new T.Texture(scans.metal) : new T.DataTexture(new Uint8Array([...SCAN_MID.map(v => Math.round(255 * v)), 255]), 1, 1);
      R.aluMap.wrapS = R.aluMap.wrapT = T.RepeatWrapping; R.aluMap.needsUpdate = true;
      if (scans.metal) R.aluMap.anisotropy = 8;
    }
    m.onBeforeCompile = sh => {
      const { scuffs, blur, table } = GFX[gfx]; evenRoom(sh);
      sh.uniforms.aluMap = { value: R.aluMap }; Object.assign(sh.uniforms, BU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHoleW;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvHoleW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  const vec3 alMid = vec3(${SCAN_MID.map(v => v.toFixed(3)).join(', ')});
  float alC = grNoise(vec3(vHoleW.xy / 70.0, 5.3)) - 0.5;
  vec3 alS = vec3(0.0); vec2 alN = vec2(0.0);            // (its scuffs: the scan's, laid six ways, each showing in patches of its own)
  for (int i = 0; i < ${scuffs}; i++) { float t = 0.31 + 0.5236 * float(i); vec2 e = vec2(cos(t), sin(t)), k = vec2(-e.y, e.x);
    vec3 v = (texture2D(aluMap, vec2(dot(vHoleW.xy, e), dot(vHoleW.xy, k)) / (71.0 + 9.0 * float(i)) + 0.17 * float(i)).rgb - alMid) * smoothstep(0.3, 0.75, grNoise(vec3(vHoleW.xy / 9.0, 11.0 * float(i))));
    alS += v; alN += v.b * k; }
  roughnessFactor = clamp(roughnessFactor * (1.0 + 0.15 * alC) + 0.35 * alS.g, 0.1, 1.0);
  diffuseColor.rgb *= 1.0 + 0.5 * alS.r + 0.04 * alC;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize(normal + (viewMatrix * vec4(0.35 * alN, 0.0, 0.0)).xyz);`)
        .replace('#include <opaque_fragment>', `
  {${blur ? ` vec2 q = gl_FragCoord.xy / uS; vec4 a = vec4(0.0); float wt = 0.0, j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    for (int i = -${blur}; i <= ${blur}; i++) { float x = (float(i) + j) / ${blur.toFixed(1)}, g = exp(-2.5 * x * x); a += g * textureLod(tR, q + vec2(0.0, x * 0.05 + 0.25 * alN.y), ${(3.2 + Math.log2(2 * table)).toFixed(2)}); wt += g; } a /= wt;
    float f = 0.33 + 0.35 * pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
    outgoingLight = outgoingLight * (1.0 - f * a.a) + f * 0.9 * a.rgb;` : ''}
    vec2 k = texture2D(tC, (vHoleW.xy - uB.xy) / uB.zw).rg; outgoingLight *= (0.42 + 0.58 * k.x) * (0.25 + 0.75 * k.y);
    float l = max(outgoingLight.g, 1e-4); outgoingLight *= min(l, 0.5 + 0.35 * (1.0 - exp(-(max(l, 0.5) - 0.5) / 0.35))) / l; }   // (its glare held short of white)
  #include <opaque_fragment>`)
        .replace('#include <common>', `#include <common>
${GRAIN_GLSL}
varying vec3 vHoleW;
uniform sampler2D aluMap, tC, tR;
uniform vec4 uB; uniform vec2 uS;
const vec3 HBG = vec3(${B.r.toFixed(4)}, ${B.g.toFixed(4)}, ${B.b.toFixed(4)});
const float HP = ${PITCH.toFixed(1)}, HR = ${HOLE_R.toFixed(3)}, HD = ${HOLE_D.toFixed(1)}, HC = ${HOLE_CH.toFixed(2)};`)
        .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec2 p = vHoleW.xy - floor(vHoleW.xy / HP + 0.5) * HP;   // from the nearest hole's centre (mm)
  float q = length(p), px = length(fwidth(vHoleW.xy));    // (how many mm a pixel spans here)
  float near = 1.0 - smoothstep(HR * 0.18, HR * 0.55, px);
  if (near > 0.0 && q < HR + HC) {
    vec3 base = HBG, sh;
    vec3 V = normalize(vHoleW - cameraPosition);            // the line of sight, into the table (V.z < 0)
    vec2 L2 = normalize(vec2(-0.45, 0.6));                  // (the side its light comes from, across the table)
    if (q >= HR) {
      // the chamfer: a narrow bevel round the rim, catching the light on its far side
      float f = dot(-p / max(q, 1e-4), L2);
      sh = base * (0.98 + 0.42 * smoothstep(-0.2, 0.9, f) - 0.38 * smoothstep(0.1, 1.0, -f));
    } else {
      vec2 d = V.xy; float a = dot(d, d), b = dot(p, d), c = q * q - HR * HR;
      float t = a > 1e-8 ? (-b + sqrt(max(b * b - a * c, 0.0))) / a : 1e9, z = -t * V.z;   // where it leaves the circle, how deep
      if (z < HD) {
        vec2 n = -normalize(p + t * d);                     // the wall's face, looking into the hole
        float lit = 0.55 + 0.75 * max(dot(n, L2), 0.0), ring = 0.74 + 0.26 * sin(z * 6.2832);   // (its thread: 1 mm a turn)
        sh = base * mix(${paper ? '1.0, 0.45' : '1.45, 0.12'}, pow(clamp(z / HD, 0.0, 1.0), 0.6)) * lit * ring;
      } else sh = base * ${paper ? '0.36' : '0.07'};
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, sh, near);
  }
}`);
    };
    m.customProgramCacheKey = () => 'alu-holes' + gfx + (paper ? 'p' : 'd') + B.getHexString();
  }
  /* the breadboard under it all, its holes on the bench's 25 mm grid */
  function board(box) {
    // round the parts, with room to spare, out to whole holes
    const b = box.isEmpty() ? new T.Box3(new T.Vector3(-150, -100, 0), new T.Vector3(150, 100, 0)) : box, mg = 75;
    const x0 = Math.floor((b.min.x - mg) / PITCH) * PITCH - PITCH / 2, x1 = Math.ceil((b.max.x + mg) / PITCH) * PITCH + PITCH / 2;
    const y0 = Math.floor((b.min.y - mg) / PITCH) * PITCH - PITCH / 2, y1 = Math.ceil((b.max.y + mg) / PITCH) * PITCH + PITCH / 2;
    R.boardBox = new T.Box3(new T.Vector3(x0, y0, -BOARD_T), new T.Vector3(x1, y1, 0));      // (what the shadows, the light and its field are worked out over, whatever the size of the table)
    R.boardKey = [x0, x1, y0, y1, benchBg(), benchHoles()].join();
    const t = curBench().table; if (t) plate(tableEdges(t)); else plate({ x0, x1, y0, y1 });
  }
  /* the table as it is drawn: round the parts, or the size it was set to (core/bench-size.js) */
  function plate({ x0, x1, y0, y1 }) {
    // made again only when its size or look changes, which it does a hole's pitch at a time
    const bk = [x0, x1, y0, y1, benchBg(), benchHoles()].join();
    if (bk === R.plateKey && R.groups.board.children.length) return;
    R.plateKey = bk; R.boardBelow = false;               // (a new board is opaque: draw fades it again if need be)
    disposeAll(R.groups.board);
    const paper = new T.Color(benchBg()).getHSL({}).l > 0.5, bg = paper ? '#d6d5d2' : '#aaa9a7', side = inRoom(new T.MeshStandardMaterial({ color: col(bg), roughness: 0.5, metalness: 0.85, envMapIntensity: ALU_ENV(paper) }));   // paper is matt, and a shade deeper, as the lights wash it out
    let top = side;
    if (benchHoles()) {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 64, 64);
      const L0 = new T.Color(bg).getHSL({}).l > 0.5;
      g.fillStyle = L0 ? 'rgba(70,50,25,0.16)' : 'rgba(0,0,0,0.55)'; g.beginPath(); g.arc(32, 32, 8, 0, 2 * Math.PI); g.fill();
      g.strokeStyle = L0 ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.08)'; g.lineWidth = 1.5; g.stroke();
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set((x1 - x0) / PITCH, (y1 - y0) / PITCH); t.anisotropy = 8;
      top = inRoom(new T.MeshPhysicalMaterial({ color: 0xffffff, map: t, roughness: 0.52, metalness: 0.78, envMapIntensity: ALU_ENV(paper) }));
      holeDepth(top, true, bg);
    }
    // a plate with its corners rounded, and a bevel round its top edge that catches the light
    const RC = 12, BV = 2.5, SKIN = 5, round = d => { const q = new T.Shape(), a = x0 + d, b = x1 - d, e = y0 + d, f = y1 - d, k = RC - d; q.moveTo(a + k, e); q.lineTo(b - k, e); q.absarc(b - k, e + k, k, -Math.PI / 2, 0); q.lineTo(b, f - k); q.absarc(b - k, f - k, k, 0, Math.PI / 2); q.lineTo(a + k, f); q.absarc(a + k, f - k, k, Math.PI / 2, Math.PI); q.lineTo(a, e + k); q.absarc(a + k, e + k, k, Math.PI, 1.5 * Math.PI); return q; };
    const face = new T.ShapeGeometry(round(BV), 8), fp = face.attributes.position, fu = face.attributes.uv;
    for (let i = 0; i < fp.count; i++) fu.setXY(i, (fp.getX(i) - x0) / (x1 - x0), (fp.getY(i) - y0) / (y1 - y0));
    // its side: a steel skin over and under, the frame between them black, a shade in; the skin's top edge rolled over
    const flat = q => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(q, 3)); g.setAttribute('normal', new T.BufferAttribute(creasedNormals(Float32Array.from(q)), 3)); return g; };
    const rim = d => { const k = RC - d, P = []; [[x1 - RC, y0 + RC], [x1 - RC, y1 - RC], [x0 + RC, y1 - RC], [x0 + RC, y0 + RC]].forEach(([u, v], c) => { for (let i = 0; i <= 12; i++) { const a = (c - 1 + i / 12) * Math.PI / 2; P.push({ x: u + k * Math.cos(a), y: v + k * Math.sin(a) }); } }); return P; };   // (as many points whatever its size)
    const band = L => { const V = []; for (let k = 0; k + 1 < L.length; k++) { const [d, z] = L[k], [e, w] = L[k + 1], P = rim(d), Q = rim(e), n = P.length;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; V.push(P[i].x, P[i].y, z, P[j].x, P[j].y, z, Q[j].x, Q[j].y, w, P[i].x, P[i].y, z, Q[j].x, Q[j].y, w, Q[i].x, Q[i].y, w); } } return flat(V); };
    const roll = [0, 1, 2, 3, 4].map(i => [BV * (1 - Math.cos(i * Math.PI / 8)), -BV * (1 - Math.sin(i * Math.PI / 8))]);
    const bev = inRoom(new T.MeshStandardMaterial({ color: col(bg), roughness: 0.36, metalness: 0.8, side: T.DoubleSide, envMapIntensity: 0.9 * ALU_ENV(paper) }));
    const frame = new T.MeshStandardMaterial({ color: 0x121212, roughness: 0.6, metalness: 0, side: T.DoubleSide });
    R.groups.board.add(new T.Mesh(band([[1, -SKIN], [0, -SKIN], ...roll]), bev), new T.Mesh(band([[1, SKIN - BOARD_T], [1, -SKIN]]), frame), new T.Mesh(band([[0, -BOARD_T], [0, SKIN - BOARD_T], [1, SKIN - BOARD_T]]), bev));
    const m = new T.Mesh(face, top), under = new T.Mesh(new T.ShapeGeometry(round(0), 8).rotateX(Math.PI).translate(0, y0 + y1, -BOARD_T), side);
    R.groups.board.add(under);
    m.receiveShadow = !benchHoles();                       // (the metal one's shadows are litTable's)
    const edge = R.boardEdge = new T.LineSegments(new T.EdgesGeometry(boxG(x0, x1, y0, y1, -BOARD_T, 0)), new T.LineBasicMaterial({ color: paper ? 0x5f6468 : 0x8fa3ad }));
    edge.visible = false; edge.raycast = () => {};       // (shown from below only: draw)
    R.groups.board.add(m, edge); R.plate = [x0, y0, x1, y1];
  }
  /* the selected parts outlined, as a CAD program does */
  /* The handles are a fixed size on the screen, so the key they are rebuilt by holds how far the part is (in steps of a
     twelfth of e), for the rings which way they are seen from (their arcs face the eye), and the handle being dragged
     (only that one is drawn meanwhile) */
  function gzView() {
    const S = selection();
    if (!S.length || gz.mode === 'none' || !R) return '';
    const e = S[0], cam = R.camera, w = cam.getWorldDirection(new T.Vector3()), d = new T.Vector3(e.x, e.y, zOf(e)).sub(cam.position), l = d.length() || 1;
    const dg = dragNow(), act = dg && dg.started && /^(axis|lift|rot)$/.test(dg.mode) ? dg.key + (dg.mode === 'rot' ? dg.hand.toFixed(3) : '') : '';
    return Math.round(Math.log(Math.max(1e-6, d.dot(w))) * 12) + ':' + act + (gz.mode === 'rotate' ? ':' + Math.round(Math.atan2(d.y, d.x) * 18 / Math.PI) + ':' + Math.round(Math.asin(Math.max(-1, Math.min(1, d.z / l))) * 18 / Math.PI) : '');
  }
  /* how strongly each handle is drawn: all of them faint until the pointer is near one, then that one full and the rest
     fainter still */
  let gzHot = null, dragNow = () => null;       // (dragNow: the drag in hand, as the pointer's wiring has it)
  function gzPaint() {
    if (!R) return;
    for (const [k, G] of [['x', R.moveX], ['y', R.moveY], ['lift', R.lift], ['ring', R.ring], ['tip', R.tip], ['roll', R.roll], ['base', R.base]]) if (G && G.mat) G.mat.opacity = gzHot ? (k === gzHot ? 1 : 0.2) : 0.6;
  }
  /* a mesh's outline, kept with its model and let go with it: made again for every part chosen at each move, it was most of
     what a drag of many parts cost */
  const outlines = new WeakMap();
  let outlinesMade = 0;
  function outlineOf(g) {
    let e = outlines.get(g);
    if (!e) { outlines.set(g, e = new T.EdgesGeometry(g, 30)); outlinesMade++; g.addEventListener('dispose', () => { e.dispose(); outlines.delete(g); }); }
    return e;
  }
  function selDown() {
    const g = R.groups.sel;
    for (const o of [...g.children]) if (o.userData.outline) g.remove(o);
    disposeAll(g);
  }
  function highlight() {
    selDown();
    R.ring = null; R.base = null; R.lift = null; R.tip = null; R.roll = null; R.moveX = null; R.moveY = null;
    const ids = new Set(noParts() ? [] : selection().map(e => e.id));
    if (!ids.size) { need(); return; }
    // One part selected: arrows to move it along the bench's x and y and up, out of both sides of it
    // (x Jek orange, y chip green, up Jek blue), or, clicked again, three rings crossing on a sphere
    // round it, crossing, to turn it about each of its three axes, each the colour of the axis
    // it turns about: blue about the vertical (its facing), green about its own across axis (its
    // tip), orange about the way it faces (its roll)
    // Several selected (a group, a boxful): the same arrows and rings for them all, at the middle of their box, moving
    // them as one and turning them about that middle (blue about the vertical; green and orange about the bench's y and
    // x, when every one of them can tip)
    // (a mounted optic picked whole is one part, its optic: its handles are the optic's, and its holder follows it)
    const S = selection(), HW = S.length > 1 ? heldWhole(S) : null, one = S.length === 1 ? S[0] : HW ? HW.optic : null, P = one && R.groups.parts.children.find(q => q.userData.id === one.id);
    const many = S.length > 1 ? S.filter(e => e.bench === project.tab && R.groups.parts.children.some(q => q.userData.id === e.id)) : [];
    const gid = one ? one.id : many.length > 1 ? 'm:' + many.map(e => e.id).join() : null;
    if (gz.id !== gid) gz = { id: gid, mode: 'move' };
    const multi = !one && many.length > 1 && many.some(e => !e.locked);
    if (((P && !one.locked) || multi) && gz.mode !== 'none') {       // (clicked a third time: no handles, the part left clear)
      const b = new T.Box3();
      if (P) b.setFromObject(P); else for (const q of R.groups.parts.children) if (many.some(e => e.id === q.userData.id)) b.expandByObject(q);
      const rr = Math.max(10, Math.hypot(b.max.x - b.min.x, b.max.y - b.min.y) / 2 + 6);
      const c = P ? new T.Vector3(one.x, one.y, z3(one) + (NET_3D.has(one.type) ? netBox(one).h / 2 : 0)) : b.getCenter(new T.Vector3());
      const a = P ? one.angle * deg : 0, ca = Math.cos(a), sa = Math.sin(a), els = P ? [one] : many;
      const ORANGE = 0xf47742, GREEN = 0x3a9d5d, BLUE = 0x0092b2;
      // px: the millimetres a pixel covers where the part is, so a handle is the same size on the screen near or far
      const cam = R.camera, px = 2 * Math.tan(cam.fov * deg / 2) * Math.max(1, c.clone().sub(cam.position).dot(cam.getWorldDirection(new T.Vector3()))) / Math.max(1, R.h);
      // (while one is dragged, it alone is drawn, with a line along the way it moves)
      const dg = dragNow(), act = dg && dg.started && /^(axis|lift|rot)$/.test(dg.mode) ? dg.key : null;
      // drawn over the parts, so a handle behind a part still shows and can be taken hold of
      const mat = (color, op) => new T.MeshBasicMaterial({ color, transparent: true, opacity: op || 1, depthTest: false, depthWrite: false });
      const put = o => { o.renderOrder = 10; R.groups.sel.add(o); return o; };
      const unseen = () => new T.MeshBasicMaterial({ visible: false });
      if (gz.mode === 'move') {
        // each axis an arrow out of either side of the part, from just clear of it
        const arrow = (dir, color, key) => {
          if (act && act !== key) return null;
          const m = mat(color), hit = [], ends = [];
          for (const sg of [1, -1]) {
            const d = dir.clone().multiplyScalar(sg), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d);
            // how far the part reaches that way from its centre
            const reach = Math.max(0, ...[b.min, b.max].flatMap(u => [b.min, b.max].flatMap(v => [b.min, b.max].map(w => new T.Vector3(u.x, v.y, w.z).sub(c).dot(d)))));
            // a thin stem 44 pixels long with a small head, from 6 pixels clear of the part; taken hold of 8 pixels either side
            const s0 = reach + 6 * px, len = 44 * px, head = 11 * px;
            const stem = put(new T.Mesh(new T.CylinderGeometry(1.1 * px, 1.1 * px, len, 8), m)); stem.quaternion.copy(q); stem.position.copy(c).addScaledVector(d, s0 + len / 2);
            const cone = put(new T.Mesh(new T.ConeGeometry(4.5 * px, head, 16), m)); cone.quaternion.copy(q); cone.position.copy(c).addScaledVector(d, s0 + len + head / 2);
            const h = new T.Mesh(new T.CylinderGeometry(8 * px, 8 * px, len + head, 8), unseen()); h.quaternion.copy(q); h.position.copy(c).addScaledVector(d, s0 + (len + head) / 2);
            R.groups.sel.add(h); hit.push(cone, h); ends.push(c.clone().addScaledVector(d, s0 + len + head / 2));
          }
          if (act) { const g = new T.BufferGeometry().setFromPoints([c.clone().addScaledVector(dir, -4000 * px), c.clone().addScaledVector(dir, 4000 * px)]); put(new T.Line(g, new T.LineBasicMaterial({ color, transparent: true, opacity: 0.45, depthTest: false }))); }
          return { el: one, els, multi: !P, o: c.clone(), dir, hit, end: ends[0], mat: m };
        };
        R.moveX = arrow(new T.Vector3(1, 0, 0), ORANGE, 'x');
        R.moveY = arrow(new T.Vector3(0, 1, 0), GREEN, 'y');
        R.lift = els.some(e => NET_3D.has(e.type)) ? null : arrow(new T.Vector3(0, 0, 1), BLUE, 'lift');                // (a network's part stays on the table)
      } else {
        // the rings: one size, square to each other, so they cross where the axes meet the sphere
        // each a thin arc 64 pixels from the part's middle, the part of its circle that faces the eye (150 degrees of it;
        // all of it for a ring seen face on), with a dot to take hold of it by
        const rad0 = 64 * px, mid = c, eye = cam.position.clone().sub(c).normalize();
        const ring = (n, u, v, color, ang, off, key, c = mid, rad = rad0) => {
          if (act && act !== key) return null;
          const face = Math.abs(eye.dot(n)) > 0.9, half = face ? Math.PI : 75 * deg, N = face ? 96 : 40, held = act && dg.mode === 'rot' ? dg.hand : null;
          let t0 = Math.atan2(eye.dot(v), eye.dot(u));
          const t0eye = t0, turn = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI)), let0 = held === null && gz.hand && gz.hand.key === key ? gz.hand.at : null;
          // (several turn about the middle they were taken hold of by: their box, and its middle, change as they turn)
          if (held !== null && !P) c = dg.G.c;
          const at = t => c.clone().addScaledVector(u, rad * Math.cos(t)).addScaledVector(v, rad * Math.sin(t));
          // the dot: an eighth of a turn from where the part is turned to (on for two rings, back for the third, so no
          // two dots meet), kept on the arc that is drawn; it moves round as the part turns. While it is dragged it is
          // where the hand is, and the arc goes round with it. Let go, it stays where the hand left it: from then on it keeps
          // its place against the part (gz.dots), and the arc how far it had gone round, less what the view turns after
          const kept = let0 === null && gz.dots && gz.dots[key];
          let tk = held !== null ? held : let0 !== null ? let0 : kept ? ang + kept.off : ang + off, gone = 0;
          if (!face) {
            const dl = turn(tk - t0), on = Math.max(-half + 0.2, Math.min(half - 0.2, dl)), most = held !== null || let0 !== null ? Infinity : kept ? Math.max(0, Math.abs(kept.gone) - Math.abs(turn(t0 - kept.t0))) : 0;
            gone = Math.max(-most, Math.min(most, dl - on)); t0 += gone; tk = t0 + on;
          }
          if (let0 !== null) { gz.dots = { ...gz.dots, [key]: { off: let0 - ang, gone, t0: t0eye } }; gz.hand = null; }
          const pts = []; for (let i = 0; i < (face ? N : N + 1); i++) pts.push(at(t0 - half + 2 * half * i / N));
          const curve = new T.CatmullRomCurve3(pts, face), m = mat(color);
          put(new T.Mesh(new T.TubeGeometry(curve, 2 * N, 1.1 * px, 6, face), m));
          const grip = new T.Mesh(new T.TubeGeometry(curve, N, 8 * px, 6, face), unseen()); R.groups.sel.add(grip);
          const grab = at(tk);
          const knob = put(new T.Mesh(new T.SphereGeometry(4.5 * px, 16, 12), m)); knob.position.copy(grab);
          const kh = new T.Mesh(new T.SphereGeometry(9 * px, 10, 8), unseen()); kh.position.copy(grab); R.groups.sel.add(kh);
          return { el: one, els, multi: !P, grip, knob, hit: [grip, knob, kh], dot: [knob, kh], n, u, v, c, at, grab, mat: m };
        };
        const Z = new T.Vector3(0, 0, 1), fw = new T.Vector3(ca, sa, 0), ac = new T.Vector3(-sa, ca, 0);
        if (P) {
          R.ring = ring(Z, new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0), BLUE, a, Math.PI / 4, 'ring');
          // in a stock holder with a base: a second blue ring, wider, about the post and down at the base, its dot out
          // along the base: it turns the base on the table, the optic still
          const bp = one.held && typeof one.held.base === 'number' ? holderPost(one) : null, HB = bp ? holderOf(one) : null, bb = HB && HB.bodies.find(q => q.stock && q.stock.piece === 'base');
          if (bb) R.base = ring(Z, new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0), BLUE, (one.held.base + 90) * deg, 0, 'base', new T.Vector3(bp.x, bp.y, zOf(bb)), 1.6 * rad0);
          if (tippable(one)) {
            const tp = (one.tip || 0) * deg, f = new T.Vector3(Math.cos(tp) * ca, Math.cos(tp) * sa, Math.sin(tp));
            R.tip = ring(ac, fw, Z, GREEN, tp, Math.PI / 4, 'tip');
            R.roll = ring(f, ac, f.clone().cross(ac), ORANGE, (one.roll || 0) * deg, -Math.PI / 4, 'roll');
          }
        } else {
          // (each ring's u to v turns the right way about its axis: an angle round it is a turn about it)
          const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0);
          R.ring = ring(Z, X, Y, BLUE, 0, Math.PI / 4, 'ring');
          if (els.every(e => tippable(e) && !NET_3D.has(e.type))) { R.tip = ring(Y, Z, X, GREEN, 0, Math.PI / 4, 'tip'); R.roll = ring(X, Y, Z, ORANGE, 0, -Math.PI / 4, 'roll'); }
        }
      }
      gzPaint();
      R.groups.sel.updateMatrixWorld(true);              // placed now, so a press can find it before the next frame
    }
    const m = R.outlineInk || (R.outlineInk = new T.LineBasicMaterial({ color: 0xff8c42, depthTest: false, transparent: true, opacity: 0.95 }));
    for (const p of R.groups.parts.children) {
      if (!ids.has(p.userData.id)) continue;
      p.updateMatrixWorld(true);
      p.traverse(o => { if (!o.isMesh || o.userData.shine) return; const e = new T.LineSegments(outlineOf(o.geometry), m); e.userData.outline = true; e.applyMatrix4(o.matrixWorld); e.renderOrder = 5; R.groups.sel.add(e); });
    }
    need();
  }

  /* ---------- looking about ---------- */
  // what to fit: the parts, or failing them what is drawn, or the board; never smaller than 200 mm
  // across, so a tab holding only a link plane (light arriving from another tab) is seen with
  // room for the light it gives out, not from a few millimetres away
  // (an empty tab: looked at at the light's height, so that the first part put on it, on that plane under the middle of
  // the view, lands at the middle of the table)
  function contentBox() {
    const b = (R.partsBox && !R.partsBox.isEmpty() ? R.partsBox : R.content && !R.content.isEmpty() ? R.content : R.boardBox || new T.Box3(new T.Vector3(-150, -100, 0), new T.Vector3(150, 100, 100))).clone();
    if (!(R.partsBox && !R.partsBox.isEmpty()) && !(R.content && !R.content.isEmpty())) b.min.z = b.max.z = BEAM_H;
    const sz = b.getSize(new T.Vector3()), MIN = 200;
    return b.expandByVector(new T.Vector3(Math.max(0, MIN - sz.x) / 2, Math.max(0, MIN - sz.y) / 2, Math.max(0, MIN / 4 - sz.z) / 2));
  }
  function fit(dirName, animate) {
    if (!R) return;
    const b = contentBox(), c = b.getCenter(new T.Vector3());
    const dir = dirName ? (dirName.isVector3 ? dirName.clone() : new T.Vector3(...VIEWS[dirName])).normalize() : R.camera.position.clone().sub(R.target).normalize();
    const fov = R.camera.fov * deg / 2, fovH = Math.atan(Math.tan(fov) * R.camera.aspect);
    // as close as keeps the box's eight corners in view from this direction (a long bench fills the width)
    const up = Math.abs(dir.z) > 0.95 ? new T.Vector3(0, 1, 0) : new T.Vector3(0, 0, 1);
    const right = new T.Vector3().crossVectors(up, dir).normalize(), upV = new T.Vector3().crossVectors(dir, right).normalize();
    let dist = 20;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const p = new T.Vector3(sx < 0 ? b.min.x : b.max.x, sy < 0 ? b.min.y : b.max.y, sz < 0 ? b.min.z : b.max.z).sub(c);
      const d = p.dot(dir), x = Math.abs(p.dot(right)), y = Math.abs(p.dot(upV));
      dist = Math.max(dist, d + x / Math.tan(fovH), d + y / Math.tan(fov));
    }
    go(c.clone().add(dir.multiplyScalar(dist * 1.08)), c, animate);
  }
  function view(name) { fit(name, true); }
  /* The way the view opens (and what the home button goes back to): where the bench says (its look, state/elements.js),
     else facing the light, which crosses the picture from the left, a little of the way round to where it starts */
  function openingDir() {
    const at = (az, el) => new T.Vector3(Math.cos(az * deg) * Math.cos(el * deg), Math.sin(az * deg) * Math.cos(el * deg), Math.sin(el * deg)), look = curBench().look;
    if (look) return at(...look);
    const s = project.elements.find(e => onTab(e) && e.type === 'source' && !e.off);
    return at((s ? s.angle || 0 : 0) - 118, 33);
  }
  /* the view opened: framed on the parts themselves as they are seen from there, as close as shows them all, clear of what
     stands over the picture's top and foot */
  function openShot(animate) {
    if (!R) return;
    const P = [], b = new T.Box3();
    for (const o of R.groups.parts.children) {
      if (!o.visible) continue;
      b.setFromObject(o); if (b.isEmpty()) continue;
      for (let i = 0; i < 8; i++) P.push(new T.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z));
    }
    const dir = openingDir().normalize(), all = new T.Box3().setFromPoints(P);
    // (a part or two: the frame a fit gives them, with some table round them)
    if (!P.length || Math.max(all.max.x - all.min.x, all.max.y - all.min.y) < 200) { fit(dir, animate); return; }
    const up = new T.Vector3(0, 0, 1), right = new T.Vector3().crossVectors(up, dir).normalize(), upV = new T.Vector3().crossVectors(dir, right).normalize();
    const tv = Math.tan(R.camera.fov * deg / 2), th = tv * R.camera.aspect, room = [0.88, Math.max(0.6, 1 - 150 / Math.max(300, R.h))], c = all.getCenter(new T.Vector3());
    // for a camera in line with a point, how far back each corner needs it on each of the four sides: the middle is where opposite sides ask alike
    const side = (axis, t) => { let lo = -Infinity, hi = -Infinity; for (const p of P) { const q = p.clone().sub(c), d = q.dot(dir), w = q.dot(axis); hi = Math.max(hi, d + w / t); lo = Math.max(lo, d - w / t); } return [(hi + lo) / 2, (hi - lo) / 2 * t]; };
    const [dx, mx] = side(right, th * room[0]), [dy, my] = side(upV, tv * room[1]), dist = Math.max(dx, dy, 20);
    c.add(right.multiplyScalar(mx)).add(upV.multiplyScalar(my));
    go(c.clone().add(dir.multiplyScalar(dist)), c, animate);
  }
  /* the camera to a new place, turning smoothly about the target there */
  function go(p, t, animate) {
    // (a view chosen afresh is centred on the canvas again: the shift that kept the old one in place goes with the move)
    const s0 = R.shift || 0, sy0 = R.shiftY || 0, st0 = tabState(); if (st0) st0.loose = false;
    if (!animate) { R.shift = 0; R.shiftY = 0; lensShift(); setCam(p.toArray(), t.toArray()); keepCam(); need(); return; }
    const p0 = R.camera.position.clone(), t0 = R.target.clone(), d0 = p0.clone().sub(t0), d1 = p.clone().sub(t);
    const l0 = d0.length(), l1 = d1.length(), q = new T.Quaternion().setFromUnitVectors(d0.clone().normalize(), d1.clone().normalize()), I = new T.Quaternion();
    const t1 = performance.now(), dur = 320, id = {};
    R.anim = id;
    const step = () => {
      if (R.anim !== id) return;
      const u = Math.min(1, (performance.now() - t1) / dur), e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
      const tt = t0.clone().lerp(t, e), dd = d0.clone().normalize().applyQuaternion(I.clone().slerp(q, e)).multiplyScalar(l0 + (l1 - l0) * e);
      R.camera.position.copy(tt).add(dd); R.target.copy(tt); aim(); if (s0 || sy0) { R.shift = s0 * (1 - e); R.shiftY = sy0 * (1 - e); lensShift(); } if (u < 1) camMoved(); draw();
      if (u < 1) requestAnimationFrame(step); else { R.anim = null; keepCam(); rested(); }
    };
    step();
  }
  // (a click on the part chosen goes from its arrows to its rings, to neither, and round again)
  const gzNext = m => (m === 'move' ? 'rotate' : m === 'rotate' ? 'none' : 'move');
  let rc0 = null, gz = { id: null, mode: 'move' };      // gz: the selected part's handles, its arrows (move) or its rings (rotate)
  const ray = { get: () => rc0 || (rc0 = new T.Raycaster()) };
  /* the point on the beam's plane under a canvas point (normalised device coordinates), [x, y] */
  function tablePointNdc(x, y, z) {
    if (!R) return null;
    const rc = ray.get(); rc.setFromCamera({ x, y }, R.camera);
    const p = new T.Vector3();
    return rc.ray.intersectPlane(new T.Plane(new T.Vector3(0, 0, 1), -(z === undefined ? BEAM_H : z)), p) ? [p.x, p.y] : null;
  }
  /* ...under a point on the screen (client px): for a part dropped onto the 3D view */
  function tablePoint(cx, cy) { if (!R) return null; const b = D.cv.getBoundingClientRect(); return tablePointNdc((cx - b.left) / b.width * 2 - 1, -(cy - b.top) / b.height * 2 + 1); }
  function ndc(e) { const b = D.cv.getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width * 2 - 1, y: -(e.clientY - b.top) / b.height * 2 + 1, px: e.clientX - b.left, py: e.clientY - b.top }; }
  /* the parts being dragged in from their list, where they would land (none: taken away) */
  let ghostG = null, ghostOf = '';
  function carry3(els) {
    if (!R) return;
    const show = active() ? els : [], of = show.map(e => e.id).join();
    if (of !== ghostOf) {
      if (ghostG) { R.scene.remove(ghostG); disposeAll(ghostG); ghostG = null; }
      if (show.length) { ghostG = new T.Group(); for (const el of show) { let p = null; try { p = part(el); } catch (e) { p = null; } ghostG.add(p || new T.Group()); } R.scene.add(ghostG); }
      ghostOf = of;
    }
    show.forEach((el, i) => { const p = ghostG.children[i]; p.position.set(el.x, el.y, z3(el)); p.rotation.set((el.roll || 0) * deg, -(el.tip || 0) * deg, el.angle * deg, 'ZYX'); });
    need();
  }
  /* the handle under a point (ndc): 'x', 'y' or 'lift' (the arrows), 'ring', 'tip' or 'roll' (the
     rings), the nearest to the eye where they cross */
  function handleUnder(n) {
    const rc = ray.get(); rc.setFromCamera(n, R.camera);
    let best = null, bd = Infinity;
    for (const [k, G] of [['x', R.moveX], ['y', R.moveY], ['lift', R.lift], ['ring', R.ring], ['tip', R.tip], ['roll', R.roll], ['base', R.base]]) {
      if (!G) continue;
      // a ring's dot before any ring: where a dot sits over another ring, the dot is what is meant
      const hs = rc.intersectObjects(G.hit, false), dot = G.dot && hs.find(h => G.dot.includes(h.object));
      if (hs.length) { const d = dot ? dot.distance - 1e3 : hs[0].distance; if (d < bd) { bd = d; best = k; } }
    }
    return best;
  }
  /* where the pointer is round a ring, radians from its u towards its v; null seen edge on */
  function ringAngle(G, e) {
    const rc = ray.get(); rc.setFromCamera(ndc(e), R.camera);
    if (Math.abs(rc.ray.direction.dot(G.n)) < 0.17) return null;
    const p = new T.Vector3();
    if (!rc.ray.intersectPlane(new T.Plane().setFromNormalAndCoplanarPoint(G.n, G.c), p)) return null;
    p.sub(G.c); return Math.atan2(p.dot(G.v), p.dot(G.u));
  }
  /* what is under a point on the canvas: the nearest part, else the beam plane, else the board */
  function pick(e, partsOnly) {
    const n = ndc(e), rc = ray.get(); rc.setFromCamera(n, R.camera);
    const hit = rc.intersectObjects(R.groups.parts.children, true)[0];
    if (hit || partsOnly) return hit || null;
    const b = rc.intersectObjects(R.groups.board.children, true)[0];
    if (b) return b;
    const p = new T.Vector3(); return rc.ray.intersectPlane(new T.Plane(new T.Vector3(0, 0, 1), -BEAM_H), p) ? { point: p } : null;
  }
  /* what the view turns about: what it is centred on (after a fit, a part zoomed to, a face of the cube). Once it has been
     zoomed or slid since, how far off that is no longer means anything, so it is set afresh, on the same line of sight: at
     the part in the middle of the picture, else where that line meets the light's height, no further off than the bench */
  function middle() {
    const s = tabState(), cam = R.camera.position;
    if (!s || !s.loose) return R.target;
    s.loose = false;
    const rc = ray.get(), dir = R.target.clone().sub(cam).normalize();
    rc.set(cam, dir);
    const hit = rc.intersectObjects(R.groups.parts.children, true)[0];
    const box = contentBox(), mid = box.getCenter(new T.Vector3()), bench = mid.sub(cam).dot(dir), far = bench + box.getSize(mid).length() / 2, down = (BEAM_H - cam.z) / dir.z;
    const d = hit ? hit.distance : down > 0 ? Math.min(down, far) : bench;
    if (d > 1) R.target.copy(cam).addScaledVector(dir, d);
    return R.target;
  }
  const loosen = () => { const s = tabState(); if (s) s.loose = true; };
  /* what a drag from the pointer pans or pinches about: the part or the breadboard under it, else (pressed on the sky
     or on the table far off the board) the middle of what is on the bench, so a drag begun beside the bench moves it as far
     as the pointer goes, not as far as something at the horizon would */
  function turnAbout(e, h0) {
    const hit = h0 && h0.object ? h0 : null;
    if (hit) return hit.point.clone();
    const box = R.content;
    if (box && !box.isEmpty()) { const c = box.getCenter(new T.Vector3()); c.z = Math.min(Math.max(c.z, 0), BEAM_H); return c; }
    return R.target.clone();
  }
  /* the fibre, wire or waveguide under the pointer (a part in front of it wins) */
  function fibreAt(e) {
    if (!R.groups.wires.children.length) return null;
    const n = ndc(e), rc = ray.get(); rc.setFromCamera(n, R.camera);
    const w = rc.intersectObjects(R.groups.wires.children, false)[0];
    if (!w) return null;
    const p = rc.intersectObjects(R.groups.parts.children, true)[0];
    if (p && p.distance < w.distance) return null;
    return (project.fibres || []).find(F => F.id === w.object.userData.fibre) || null;
  }
  /* the point of a fibre's route nearest a point on the table: its segment and where along it */
  const fibreNear = (F, X, Y) => {
    let best = null;
    (fibreSegs(F, null, FIBRE_HANDLE_3D) || []).forEach((C, k) => { for (let i = 0; i <= 60; i++) { const [x, y] = bez(C, i / 60), d = Math.hypot(x - X, y - Y); if (!best || d < best.d) best = { k, t: i / 60, d }; } });
    return best;
  };
  function inCube(n) { const c = cubeRect(); return n.px >= c.x && n.px <= c.x + c.w && n.py >= c.y && n.py <= c.y + c.h; }
  /* where on the cube a point lands: the corner, edge or face a click there looks from, as the
     signs of x, y and up (each of the cube's faces is cut in thirds each way: a corner's three
     cells, an edge's two, a face's middle) */
  const CUBE_CUT = 0.32;
  function cubeRegion(e) {
    const n = ndc(e), c = cubeRect(), rc = ray.get();
    if (!inCube(n)) return null;
    cubeAim();
    rc.setFromCamera({ x: (n.px - c.x) / c.w * 2 - 1, y: -(n.py - c.y) / c.h * 2 + 1 }, R.cubeCam);
    const hit = rc.intersectObject(R.box, false)[0];
    return hit ? [hit.point.x, hit.point.y, hit.point.z].map(v => Math.abs(v) > CUBE_CUT ? Math.sign(v) : 0) : null;
  }
  /* the region under the pointer, shaded: every cell of it, on each face it reaches */
  function cubeHover(s) {
    const k = s ? s.join() : '';
    if (k === (R.cubeHoverKey || '')) return;
    R.cubeHoverKey = k;
    if (R.cubeHL) { R.cube.remove(R.cubeHL); R.cubeHL.geometry.dispose(); R.cubeHL = null; }
    if (s) {
      const pos = [], band = [[-0.5, -CUBE_CUT], [-CUBE_CUT, CUBE_CUT], [CUBE_CUT, 0.5]], sideOf = b => b === 0 ? -1 : b === 1 ? 0 : 1, out = 0.503;
      for (let a = 0; a < 3; a++) for (const sg of [-1, 1]) {
        if (s[a] !== 0 && s[a] !== sg) continue;          // the region's faces: those it touches
        const [b, c] = [0, 1, 2].filter(i => i !== a);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
          const cell = [0, 0, 0]; cell[a] = sg; cell[b] = sideOf(i); cell[c] = sideOf(j);
          if (cell.join() !== s.join()) continue;
          const q = (u, v) => { const p = [0, 0, 0]; p[a] = sg * out; p[b] = u; p[c] = v; return p; };
          const [u0, u1] = band[i], [v0, v1] = band[j], A = q(u0, v0), B = q(u1, v0), C = q(u1, v1), D2 = q(u0, v1);
          pos.push(...A, ...B, ...C, ...A, ...C, ...D2);
        }
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      R.cubeHL = new T.Mesh(g, R.cubeHLMat || (R.cubeHLMat = new T.MeshBasicMaterial({ color: 0x0092b2, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false })));
      R.cube.add(R.cubeHL);
    }
    need();
  }
  function cubeClick(e) {
    const s = cubeRegion(e);
    if (!s || s.every(v => v === 0)) return;
    middle();
    const dir = new T.Vector3(...s).normalize();
    if (Math.abs(dir.z) > 0.999) dir.y = -1e-4;
    // about where the view looks, as far off as it is; with no part in sight from there (the view moved off the bench), the
    // whole bench from that side
    const at = R.target.clone().addScaledVector(dir, R.camera.position.distanceTo(R.target)), cam = R.camera.clone();
    cam.position.copy(at); cam.up.set(0, Math.abs(dir.z) > 0.95 ? 1 : 0, Math.abs(dir.z) > 0.95 ? 0 : 1); cam.clearViewOffset(); cam.lookAt(R.target); cam.updateMatrixWorld();
    const seen = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), parts = R.groups.parts.children;
    if (parts.length && !parts.some(p => seen.intersectsBox(new T.Box3().setFromObject(p)))) { fit(dir, true); return; }
    go(at, R.target.clone(), true);
  }
  const ORBIT_K = 0.008;                                 // a drag's turn, radians a pixel
  function orbit(dx, dy) {
    camMoved();
    const cam = R.camera, k = ORBIT_K, pivot = middle().clone();
    const rot = (axis, a) => { const q = new T.Quaternion().setFromAxisAngle(axis, a); for (const v of [cam.position, R.target]) v.sub(pivot).applyQuaternion(q).add(pivot); };
    rot(new T.Vector3(0, 0, 1), -dx * k);
    if (R.heading !== undefined) R.heading -= dx * k;              // (kept turning straight above or below, where the view alone cannot show it)
    // up and down: about the picture's own across, as far as straight above or below and no further. The bench goes with the
    // hand: dragged down, its near edge comes down and it is seen from higher up
    const dir = cam.position.clone().sub(R.target).normalize(), h = R.heading === undefined ? Math.atan2(dir.y, dir.x) : R.heading;
    const right = new T.Vector3(-Math.sin(h), Math.cos(h), 0);
    // (its tilt with its sign along the heading: a hair past straight above it is a little below nought. Without the sign
    // it was taken for a tilt the other way, and the view swung half round)
    let pol = Math.atan2(dir.x * Math.cos(h) + dir.y * Math.sin(h), dir.z); if (pol < -1) pol += 2 * Math.PI;
    const want = clamp(pol - dy * k, 0, Math.PI);
    if (Math.abs(want - pol) > 0) rot(right, want - pol);
    aim();
  }
  function pan(dx, dy, depthAt) {
    camMoved(); loosen();
    const cam = R.camera, d = depthAt ? cam.position.distanceTo(depthAt) : cam.position.distanceTo(R.target);
    const k = 2 * d * Math.tan(cam.fov * deg / 2) / R.h, right = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const m = right.multiplyScalar(-dx * k).add(up.multiplyScalar(dy * k));
    cam.position.add(m); R.target.add(m); cam.updateMatrixWorld();
  }
  /* the point the view was last turned about (its middle), and when the turn ended: the wheel zooms towards it for ORBIT_ZOOM_MS after */
  let orbited = null;
  const ORBIT_ZOOM_MS = 700;
  function zoom(f, at) {
    camMoved();
    const P = at || R.target.clone(), cam = R.camera;
    if (cam.position.distanceTo(P) * f < 5 && f < 1) return;
    if (P.distanceTo(R.target) > 1e-6) loosen();
    cam.position.sub(P).multiplyScalar(f).add(P); R.target.sub(P).multiplyScalar(f).add(P); cam.updateMatrixWorld();
  }
  /* the parts whose middles lie in a box on the screen (client px) selected, each with its group; add: to the selection */
  function boxSelect(x0, y0, x1, y1, add) {
    const b = D.cv.getBoundingClientRect(), lx = Math.min(x0, x1), hx = Math.max(x0, x1), ly = Math.min(y0, y1), hy = Math.max(y0, y1), got = [];
    R.groups.parts.updateMatrixWorld(true);
    for (const p of R.groups.parts.children) {
      const el = getEl(p.userData.id); if (!el || el.bench !== project.tab || !project.elements.includes(el)) continue;
      const v = new T.Vector3().setFromMatrixPosition(p.matrixWorld).project(R.camera);
      if (!(v.z > -1 && v.z < 1)) continue;
      const sx = b.left + (v.x + 1) / 2 * b.width, sy = b.top + (1 - v.y) / 2 * b.height;
      if (sx >= lx && sx <= hx && sy >= ly && sy <= hy) for (const g of groupOf(el)) if (!got.includes(g)) got.push(g);
    }
    const cur = selection(), list = add ? cur.concat(got.filter(g => !cur.includes(g))) : got;
    if (selFibre()) setSelFibreId(null);
    if (list.length) setSelection(list); else { extraSel.clear(); selectOne(null); }
    renderPanel(); requestRender();
    return got.length;
  }
  // a control's pieces pressed in (or let up): a key or a knob along its axis into the front, a switch's slider across
  function pressCtl(C, down) {
    if (!R) return;
    R.groups.parts.traverse(o => {
      const c = o.userData.ctl;
      if (!c || c.id !== C.id || c.k !== C.k) return;
      if (C.kind === 'slide') o.position.x += (down ? 1 : -1) * C.throw;
      else o.position.y += (down ? 1 : -1) * C.travel;
    });
    need();
  }
  function events() {
    const cv = D.cv, P = new Map();
    let drag = null, hoverQ = false;
    dragNow = () => drag;
    // what an arrow or a ring moves: the part (or the several) with whatever is mated to it, as one body
    const dragBody = d => {
      const body = mateSpread(d.el ? [d.el] : d.els).filter(x => x.bench === project.tab), locked = body.find(x => x.locked);
      if (locked) { toast(locked.name + ' is locked in place'); return false; }
      const flat = d.mode === 'rot' && d.key !== 'ring' && d.key !== 'base' && body.length > 1 && body.find(x => !tippable(x) || NET_3D.has(x.type));
      if (flat) { toast(flat.name + ' turns only on the table, so these cannot be tipped or rolled together'); return false; }
      d.body = body; d.starts = body.map(poseSnap); d.lead0 = d.el ? poseSnap(d.el) : null;
      return true;
    };
    const plane = (e, z) => { const n = ndc(e); return tablePointNdc(n.x, n.y, z); };
    const handleAt = e => handleUnder(ndc(e));
    const liftAt = e => handleAt(e) === 'lift', ringAt = e => /^(ring|tip|roll)$/.test(handleAt(e) || '');
    const partAt = e => { const hit = pick(e, true), el = hit && hit.object && getEl(hit.object.userData.id); return el || null; };
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => {
      if (!R) return;
      cv.focus({ preventScroll: true });
      panelHeld(true);
      R.anim = null;
      hintSoon();
      hideCtxMenu();
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* a synthetic pointer */ }
      P.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const n = ndc(e), touch = e.pointerType === 'touch';
      if (!touch && e.button === 0 && inCube(n)) { drag = { cube: true, x: e.clientX, y: e.clientY, moved: 0 }; return; }
      if (touch && P.size > 1) {
        // a second finger: whatever the first was doing becomes pan and pinch
        if (drag && drag.started) { changed(); }
        const [a, b] = [...P.values()], h0 = pick(e);
        // (two fingers after one that was turning the view: the pinch is about where that one was put down)
        drag = { mode: 'touch2', moved: 99, pivot: drag && drag.mode === 'orbit' && drag.pivot ? drag.pivot : turnAbout(e, h0), pinch: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
        return;
      }
      const h0 = pick(e), pivot = turnAbout(e, h0);
      // the left button (or one finger) on the ring turns the part; on a part, moves it
      if (e.button === 0 && !noParts()) {
        const hk = handleAt(e);
        if (hk) { gzHot = hk; gzPaint(); need(); }                       // (lit now: the pointer may have come to it since the last hover)
        if (hk === 'lift' || hk === 'x' || hk === 'y') {
          // an arrow: along its picture on the screen, 10 mm of it
          const G = hk === 'lift' ? R.lift : hk === 'x' ? R.moveX : R.moveY, el = G.el && (getEl(G.el.id) || G.el), o = G.o;
          const a = o.clone().project(R.camera), b = o.clone().addScaledVector(G.dir, 10).project(R.camera);
          const vx = (b.x - a.x) / 2 * R.w, vy = -(b.y - a.y) / 2 * R.h, L2 = vx * vx + vy * vy;
          drag = { mode: hk === 'lift' ? 'lift' : 'axis', key: hk, el, els: G.els, multi: G.multi, v0: el ? (hk === 'lift' ? zOf(el) : el[hk]) : 0, x: e.clientX, y: e.clientY, vx, vy, L2, moved: 0, started: false };
          return;
        }
        if (hk === 'ring' || hk === 'tip' || hk === 'roll' || hk === 'base') {
          const G = R[hk], el = G.el && (getEl(G.el.id) || G.el);
          drag = { mode: 'rot', key: hk, G, el, els: G.els, multi: G.multi, v0: !el ? 0 : hk === 'base' ? el.held.base : hk === 'ring' ? el.angle : hk === 'tip' ? el.tip || 0 : el.roll || 0, post0: el && hk === 'ring' && el.held && holderPost(el) ? el.held.post : null, last: ringAngle(G, e), acc: 0, x: e.clientX, y: e.clientY, moved: 0, started: false };
          // (hand: where round the ring the hand is, its dot drawn there: from where it was taken hold of, or from the dot, the ring seen edge on)
          const q = G.grab.clone().sub(G.c); drag.hand = drag.last === null ? Math.atan2(q.dot(G.v), q.dot(G.u)) : drag.last;
          return;
        }
        // an instrument's key, knob or switch: pressed in (a knob turned the way of the side clicked), with a click
        const hc = !(e.shiftKey || e.ctrlKey || e.metaKey) && pick(e, true), C = hc && hc.object.userData.ctl;
        if (C && getEl(C.id)) {
          // (a knob: turned up when clicked right of its middle as the view shows it, down when left)
          const o = hc.object; o.geometry.computeBoundingBox(); const mid = o.localToWorld(o.geometry.boundingBox.getCenter(new T.Vector3())).project(R.camera);
          drag = { mode: 'ctl', C, dir: n.x >= mid.x ? 1 : -1, moved: 0 };
          pressCtl(C, true); clickSound(false);
          return;
        }
        const el = !(e.shiftKey && ctrl === 'trackpad') && partAt(e);       // Shift-drag pans, on a trackpad
        if (el) { if (selFibre()) setSelFibreId(null); drag = { mode: 'grab', el, p0: plane(e, z3(el)), moved: 0, started: false, pivot, button: 0, add: e.shiftKey || e.ctrlKey || e.metaKey }; return; }
        // a fibre: clicked, selected (its panel); dragged, pulled out at a node across the table, as on the bench
        const F = !e.shiftKey && fibreAt(e);
        if (F) { drag = { mode: 'fibre', F, p0: plane(e, 0), moved: 0, started: false, pivot }; return; }
      }
      let mode;
      if (touch) mode = 'orbit';
      else if (ctrl === 'default') mode = e.button === 2 ? (e.ctrlKey ? 'pan' : 'orbit') : e.button === 1 ? 'pan' : 'click';
      else mode = e.button === 0 ? (e.altKey ? 'click' : e.shiftKey ? 'pan' : 'orbit') : e.button === 1 || e.button === 2 ? 'pan' : null;
      if (e.button === 1) e.preventDefault();
      drag = { mode, moved: 0, pivot, button: e.button, x0: e.clientX, y0: e.clientY };
    });
    // what the pointer is over, with no button down: the cube's face shaded, the handle under it lit, the cursor to match
    // (and its name shown, where names are on: spreadNames)
    const nameOver = el => { const id = el ? el.id : null; if (id !== (R.nameAt || null)) { R.nameAt = id; if (names) need(); } };
    const hover = e => {
      readVol(e);
      const cr = cubeRegion(e); cubeHover(cr);
      if (cr) { nameOver(null); cv.style.cursor = 'pointer'; return; }
      if (noParts()) { nameOver(null); cv.style.cursor = ''; return; }
      const k = handleAt(e);
      if (k !== gzHot) { gzHot = k; gzPaint(); requestRender(); }
      const over = k ? null : partAt(e); nameOver(over);
      cv.style.cursor = k === 'lift' ? 'ns-resize' : k === 'x' || k === 'y' ? 'move' : k ? 'grab' : over || fibreAt(e) ? 'pointer' : '';
    };
    // a handle let go: which is lit worked out again once they are drawn where they now are (a finger lights none)
    const letGo = e => {
      if (drag || !gzHot || !R) return;
      if (e.type === 'pointercancel' || e.pointerType === 'touch') { gzHot = null; gzPaint(); need(); return; }
      requestAnimationFrame(() => { if (!drag && R && active()) { sync(); hover(e); } });
    };
    cv.addEventListener('pointerleave', () => { D.vat = null; if (R) { cubeHover(null); nameOver(null); } if (gzHot) { gzHot = null; gzPaint(); requestRender(); } });
    cv.addEventListener('pointermove', e => {
      if (!R) return;
      D.vat = e.pointerType === 'touch' ? null : { clientX: e.clientX, clientY: e.clientY };     // where the pointer is, till it leaves the view
      if (!drag || !P.has(e.pointerId)) {
        // over a part, or the ring: say what a drag would do
        if (hoverQ || e.pointerType === 'touch') return;
        hoverQ = true;
        requestAnimationFrame(() => { hoverQ = false; if (!drag && R) hover(e); });
        return;
      }
      const last = P.get(e.pointerId), dx = e.clientX - last.x, dy = e.clientY - last.y;
      P.set(e.pointerId, { x: e.clientX, y: e.clientY });
      drag.moved += Math.abs(dx) + Math.abs(dy);
      // the cube dragged turns the view, as a drag on the bench does; let go where it was pressed, it is a click
      if (drag.cube) { if (drag.moved >= 5) { cubeHover(null); cv.style.cursor = 'grabbing'; orbit(dx, dy); } return; }
      // the step it moves by and what frees it, said from the first pixel (a pull of less than a step moves nothing)
      if (drag.mode === 'axis' || drag.mode === 'lift') dragHint(e, drag.mode === 'lift');
      else if (drag.mode === 'grab' && drag.started) dragHint(e);
      if (drag.mode === 'grab') {
        if (!drag.started) {
          if (drag.moved < 4 || !drag.p0) return;
          const el = drag.el;
          if (!(el.id === selectedId || extraSel.has(el.id))) { setSelection(groupOf(el)); renderPanel(); resize(); need(); }
          drag.group = mateSpread(selection()).filter(x => !x.locked && x.bench === project.tab);
          if (el.locked || !drag.group.includes(el)) { toast(el.name + ' is locked in place'); drag = null; return; }
          checkpoint(); drag.started = true; sweepsGiveWay(drag.group, MOVES.slide); drag.swept = MOVES.slide.map(k => sweepLeft(el, k));
          drag.x0 = el.x; drag.y0 = el.y; drag.starts = drag.group.map(g => [g.x, g.y]);
          cv.style.cursor = 'grabbing';
        }
        const p = plane(e, z3(drag.el));
        if (!p) return;
        // the grabbed part snaps, as on the bench; the rest keep their places against it
        const nx = snapMove(drag.x0, p[0] - drag.p0[0], e, drag.swept[0]), ny = snapMove(drag.y0, p[1] - drag.p0[1], e, drag.swept[1]), mx = nx - drag.x0, my = ny - drag.y0;
        drag.group.forEach((g, i) => { g.x = drag.starts[i][0] + mx; g.y = drag.starts[i][1] + my; });
        syncPanel(); requestRender();
        return;
      }
      if (drag.mode === 'fibre') {
        if (!drag.started) {
          if (drag.moved < 4 || !drag.p0) return;
          const F = drag.F;
          if (selFibre() !== F) { setSelFibreId(F.id); selectOne(null); renderPanel(); resize(); need(); }
          checkpoint(); drag.started = true; cv.style.cursor = 'grabbing';
          // a node of its own near where it was taken hold of moves; else one is put in there, the shape kept
          const near = (F.path || []).findIndex(q => Math.hypot(q.x - drag.p0[0], q.y - drag.p0[1]) < 6);
          if (near >= 0) drag.i = near;
          else { const q = fibreNear(F, drag.p0[0], drag.p0[1]); drag.i = q ? fibreSplit(F, q.k, clamp(q.t, 0.02, 0.98)) : -1; }
          if (drag.i < 0) { drag = null; return; }
        }
        const p = plane(e, 0);
        if (!p) return;
        moveGrip(drag.F, { type: 'node', i: drag.i }, snapVal(p[0], e), snapVal(p[1], e), e.shiftKey);
        requestRender();
        return;
      }
      if (drag.mode === 'lift' || drag.mode === 'axis') {
        if (!drag.started) {
          if (drag.moved < 3 || !(drag.L2 > 1e-6)) return;
          if (!dragBody(drag)) { drag = null; return; }
          checkpoint(); drag.started = true; cv.style.cursor = 'grabbing'; sweepsGiveWay(drag.body, [drag.mode === 'lift' ? 'z' : drag.key]); drag.swept = !!drag.el && sweepLeft(drag.el, drag.mode === 'lift' ? 'z' : drag.key);
        }
        // how far along the arrow's picture the pointer has gone, in mm; snapped as on the bench (how far they go, so
        // a part off the grid never goes against the drag)
        const mm = ((e.clientX - drag.x) * drag.vx + (e.clientY - drag.y) * drag.vy) / drag.L2 * 10;
        let d;
        if (drag.mode === 'lift') {
          const st = e.shiftKey ? 0.1 : snapStep() || 0.5;
          if (drag.swept && !e.shiftKey && snapStep()) d = clamp(snapMove(drag.v0, mm, e, true), 0, Z_MAX) - drag.v0;
          else d = (drag.el ? clamp(+(drag.v0 + Math.round(mm / st) * st).toFixed(9), 0, Z_MAX) : +(Math.round(mm / st) * st).toFixed(9)) - drag.v0;
        } else d = snapMove(drag.v0, mm, e, drag.swept) - drag.v0;
        const k = drag.mode === 'lift' ? 2 : drag.key === 'x' ? 0 : 1;
        drag.body.forEach((g, i) => { const s = drag.starts[i]; if (k === 2) setZ(g, s.p[2] + d); else g[drag.key] = +(s.p[k] + d).toFixed(6); });
        syncPanel(); requestRender();
        return;
      }
      if (drag.mode === 'rot') {
        if (!drag.started) { if (drag.moved < 3) return; if (!dragBody(drag)) { drag = null; return; } checkpoint(); drag.started = true; cv.style.cursor = 'grabbing'; sweepsGiveWay(drag.body, drag.el && drag.body.length === 1 ? (drag.key === 'tip' || drag.key === 'roll' ? [drag.key] : MOVES.turn) : MOVES.any); }
        // round the ring from where it was taken hold of; Alt for a tenth as fast, Shift in 15° steps
        const G = drag.G, a = ringAngle(G, e), acc0 = drag.acc;
        if (a !== null && drag.last !== null) { let d = a - drag.last; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); drag.acc += d; }
        else if (a === null) {
          // seen edge on: along the knob's picture on the screen, 0.2° a pixel
          const t = Math.atan2(G.grab.clone().sub(G.c).dot(G.v), G.grab.clone().sub(G.c).dot(G.u)), p0 = G.at(t).project(R.camera), p1 = G.at(t + 0.01).project(R.camera);
          const vx = (p1.x - p0.x) * R.w, vy = -(p1.y - p0.y) * R.h, l = Math.hypot(vx, vy) || 1;
          drag.acc += (dx * vx + dy * vy) / l * 0.2 * deg;
        }
        drag.last = a; drag.hand += drag.acc - acc0; gz.hand = { key: drag.key, at: drag.hand };
        let v = drag.v0 + drag.acc / deg * (e.altKey ? 0.1 : 1);
        v = e.shiftKey ? Math.round(v / 15) * 15 : e.altKey ? Math.round(v * 1000) / 1000 : Math.round(v * 10) / 10;
        const el = drag.el;
        if (!el) poseTurn(drag.body, drag.starts, G.n.toArray(), v, G.c.toArray());          // several: about their middle
        else {
          // (in a stock holder the ring turns its post in the post holder: the optic goes round the post, the base stays)
          if (drag.key === 'base') el.held.base = ((v % 360) + 540) % 360 - 180;
          else if (drag.key === 'ring' && drag.post0 !== null) el.held.post = +(drag.post0 + v - drag.v0).toFixed(6);
          else if (drag.key === 'ring') el.angle = ((v % 360) + 540) % 360 - 180;
          else if (drag.key === 'tip') setTip(el, v);
          else setRoll(el, v);
          poseCarry(el, drag.lead0, drag.body.filter(g => g !== el), drag.starts.filter((s, i) => drag.body[i] !== el));
          if (el.held) applyHolders();      // (its holder brought to the turn now, as on the bench, not at the next trace)
        }
        syncPanel(); requestRender();
        return;
      }
      // a drag across empty space: a box, and what it holds selected as it is let go
      if (drag.mode === 'click' && drag.moved >= 5 && e.pointerType !== 'touch' && !noParts()) drag.mode = 'box';
      if (drag.mode === 'box') {
        const sr = D.stage.getBoundingClientRect(), x0 = Math.min(drag.x0, e.clientX), y0 = Math.min(drag.y0, e.clientY);
        Object.assign(D.box.style, { left: (x0 - sr.left) + 'px', top: (y0 - sr.top) + 'px', width: Math.abs(e.clientX - drag.x0) + 'px', height: Math.abs(e.clientY - drag.y0) + 'px' });
        D.box.hidden = false;
        return;
      }
      if (drag.mode === 'orbit') orbit(dx, dy);
      else if (drag.mode === 'pan') pan(dx, dy, drag.pivot);
      else if (drag.mode === 'touch2') {
        const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (drag.pinch && d > 0) zoom(drag.pinch / d, drag.pivot);
        pan(mid.x - drag.mid.x, mid.y - drag.mid.y, drag.pivot);
        drag.pinch = d; drag.mid = mid;
      } else return;
      // drawn once a frame, however many moves the pointer sends (a fast mouse sends several a frame, and a sweep
      // playing asks for its own frame too: drawn for each, an orbit lost most of its frames)
      need();
    });
    // a double click on a part is one click: its second does not go on from the arrows to the rings
    // (told by the browser's own count, as the mouse goes down, just after the pointer does)
    let nth = 0;
    cv.addEventListener('pointerdown', () => { nth = 0; }, true);
    cv.addEventListener('mousedown', e => { nth = e.detail; });
    const up = e => {
      if (!P.has(e.pointerId)) return;
      P.delete(e.pointerId);
      if (!drag) return;
      const d = drag;
      if (P.size) { if (d.mode === 'touch2' && P.size === 1) d.mode = 'orbit'; return; }
      drag = null;
      cv.style.cursor = '';
      // let go of a control: it comes back up, and does what it does (unless the pointer slid off it)
      if (d.mode === 'ctl') { const el = getEl(d.C.id), act = el && d.moved < 8; if (!(act && d.C.kind === 'slide')) pressCtl(d.C, false); clickSound(true); if (act) instrAct(el, d.C, d.dir); return; }
      if (d.mode === 'orbit' && d.moved) orbited = { pivot: R.target.clone(), t: performance.now() };
      if (d.moved >= 5 && (d.mode === 'orbit' || d.mode === 'touch2')) hintTurned();
      if (d.cube) { if (d.moved < 5) cubeClick(e); hintTurned(); return; }
      if (d.mode === 'box') { D.box.hidden = true; boxSelect(d.x0, d.y0, e.clientX, e.clientY, e.shiftKey || e.ctrlKey || e.metaKey); return; }
      if ((d.mode === 'grab' || d.mode === 'rot' || d.mode === 'lift' || d.mode === 'axis' || d.mode === 'fibre') && d.started) { changed(); return; }
      if (d.mode === 'fibre') { setSelFibreId(d.F.id); selectOne(null); renderPanel(); requestRender(); return; }
      if (d.mode === 'lift' || d.mode === 'axis' || d.mode === 'rot') {
        // a handle pressed and let go without a drag, over the part: a click on it, so its handles change over
        const el = d.moved < 5 && partAt(e);
        if (el && (d.multi ? d.els.includes(el) : el.id === d.el.id) && nth !== 2) { gz = { id: gz.id, mode: gzNext(gz.mode) }; requestRender(); }
        return;
      }
      if (d.mode !== 'grab' && d.mode !== 'rot') keepCam();
      // the right button without a drag: the bench's menu, for the part under it (or the bench)
      if (noParts()) return;                                              // (picking faces: no part menu, no selecting)
      if (d.moved < 5 && d.button === 2 && e.pointerType !== 'touch') {
        const el = partAt(e), at = plane(e) || [R.target.x, R.target.y];
        benchMenu(e.clientX, e.clientY, el, [snapVal(at[0]), snapVal(at[1])], true);
        return;
      }
      // a click (or a tap): select what is under it, Shift or Ctrl adding, or nothing
      const click = d.moved < 5 && (d.mode === 'click' || d.mode === 'grab' || (ctrl === 'trackpad' && d.button === 0) || e.pointerType === 'touch');
      if (!click) return;
      const el = d.mode === 'grab' ? d.el : partAt(e);
      // the one part selected (or the group) clicked again: from its arrows to its rings, and back
      const S0 = selection(), G0 = el ? groupOf(el) : [];
      if (el && !(e.shiftKey || e.ctrlKey || e.metaKey) && S0.length === G0.length && G0.every(x => S0.includes(x))) {
        if (nth === 2) return;
        gz = { id: gz.id, mode: gzNext(gz.mode) };
        requestRender(); return;
      }
      if (el && (e.shiftKey || e.ctrlKey || e.metaKey) && e.pointerType !== 'touch') setSelection(selection().some(x => x.id === el.id) ? selection().filter(x => x.id !== el.id) : selection().concat([el]));
      else if (el) setSelection(groupOf(el).sort((a, b) => (b === el) - (a === el)));
      else { extraSel.clear(); selectOne(null); setSelFibreId(null); }   // (a fibre selected too: clicking off it lets it go)
      renderPanel(); requestRender();
    };
    for (const type of ['pointerup', 'pointercancel']) cv.addEventListener(type, e => { up(e); letGo(e); dragHint(null); });
    cv.addEventListener('wheel', e => {
      if (!R) return;
      e.preventDefault(); R.anim = null;
      const d = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      if (ctrl === 'trackpad' && !e.ctrlKey) pan(-e.deltaX * d, -e.deltaY * d, null);
      else {
        // while the view is being turned about a point, and for a moment after, in and out is towards that point (the
        // one being looked round), wherever the cursor has got to; otherwise towards what is under the cursor
        const now = performance.now(), held = drag && drag.mode === 'orbit' ? middle().clone() : orbited && now - orbited.t < ORBIT_ZOOM_MS ? orbited.pivot : null;
        if (held && orbited) orbited.t = now;                       // (a scroll carried on keeps it)
        const h0 = held ? null : pick(e);
        zoom(Math.exp(e.deltaY * d * (e.ctrlKey ? 0.01 : 0.0015)), held || (h0 ? h0.point : null));
      }
      keepCam(); need();
    }, { passive: false });
    window.addEventListener('resize', () => { if (R && active()) { resize(); requestRender(); } });
    // the bench's own size, as a panel opens or closes beside it: the picture is drawn again at once at its new shape,
    // whether or not the bench is drawn just now (a sweep held while its steps are worked out draws nothing new)
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (R && active()) { resize(); if (R.cleared) draw(); else need(); requestRender(); } }).observe(D.stage);
  }
  /* Space and the arrows go to the shared bench shortcuts in pointer.js. */
  function keys(e) {
    if (!active() || !R) return;
    const t = e.target;
    if (tool && tool.key && tool.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (typingIn(t) || t?.isContentEditable || e.ctrlKey || e.metaKey || e.altKey) return;
    if (dragNow() && e.key.startsWith('Arrow')) { e.preventDefault(); e.stopPropagation(); return; }
    const k = e.code, views = { Digit1: 'front', Digit2: 'back', Digit3: 'left', Digit4: 'right', Digit5: 'top', Digit6: 'bottom', Digit7: 'iso' };
    if (!e.shiftKey && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); e.stopPropagation(); fit(null, true); return; }
    if (e.shiftKey && views[k]) { e.preventDefault(); e.stopPropagation(); view(views[k]); return; }
    if (!e.shiftKey && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); e.stopPropagation(); zoomSel(); return; }
    if (e.key === 'm' || e.key === 'M') { e.preventDefault(); e.stopPropagation(); }
  }
  function zoomSel() {
    const ids = new Set(selection().map(e => e.id));
    if (!ids.size) { fit(null, true); return; }
    const b = new T.Box3();
    for (const p of R.groups.parts.children) if (ids.has(p.userData.id)) b.expandByObject(p);
    if (b.isEmpty()) return;
    const c = b.getCenter(new T.Vector3()), r = Math.max(15, b.getBoundingSphere(new T.Sphere()).radius) * 1.8;
    const dir = R.camera.position.clone().sub(R.target).normalize();
    go(c.clone().add(dir.multiplyScalar(r / Math.sin(R.camera.fov * deg / 2))), c, true);
  }
  function png() {
    if (!R) return;
    if (!accountGate('save a picture of the 3D view')) return;
    // (line art: drawn finer and brought down, on a canvas of its own)
    const { gl } = R; let from = D.cv;
    drawnFine(gl.getPixelRatio(), () => { gl.setViewport(0, 0, R.w, R.h); gl.setScissorTest(false); gl.setClearColor(new T.Color(sceneBg()), 1); gl.clear(); nearPlane(); noTable(() => volPass(true)); drawScene(true); }, cv => {
      if (!lined()) return;
      const k = gl.getPixelRatio(), pr = gfxRatio(); from = document.createElement('canvas'); from.width = Math.round(cv.width * pr / k); from.height = Math.round(cv.height * pr / k);
      const g = from.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, 0, from.width, from.height);
    });
    from.toBlob(b => {
      if (!b) return;
      const a = h('a', { href: URL.createObjectURL(b), download: (project.name || 'bench').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') + '-' + benchName(project.tab).replace(/\s+/g, '-') + '-3d.png' });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      need();
    }, 'image/png');
  }

  /* ---------- fly: the bench full screen, flown through ----------
     W A S D (or the arrows) move the way the camera looks and across it, Space and Ctrl up and
     down (straight up and down in the room), Shift four times as fast; the mouse turns the view about the room's
     up (looking round) and tips it up and down, never rolled, so the viewer always stands upright, as in a
     game's free camera; the wheel sets the speed. The pointer is held to the canvas while flying; Esc lets it
     go and lands, leaving the view orbiting a point straight ahead. */
  let fly = null;                                         // { keys, h, th, dist, speed, last, raf, fs }
  const flyOk = () => true;                               // (part of the tool proper since 1.1)
  const FLY_KEYS = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r',
    Space: 'u', ControlLeft: 'd', ControlRight: 'd', ShiftLeft: 'fast', ShiftRight: 'fast' };
  // the camera's own axes, as it is turned now: it looks along its -z, its y is up the picture
  const flyAxis = (x, y, z) => new T.Vector3(x, y, z).applyQuaternion(fly.q);
  const flyDir = () => flyAxis(0, 0, -1);
  function flyLook() {
    R.camera.quaternion.copy(fly.q); R.camera.updateMatrixWorld();
    const f = flyDir();
    if (Math.hypot(f.x, f.y) > 1e-6) R.heading = Math.atan2(-f.y, -f.x);
    R.target.copy(R.camera.position).add(f.multiplyScalar(fly.dist));
  }
  // the camera set upright, looking along a heading (about the room's up, +z) and a pitch (up positive): never rolled
  const FLY_PITCH = 88 * deg;
  function flySet(yaw, pitch) {
    pitch = clamp(pitch, -FLY_PITCH, FLY_PITCH);
    const d = new T.Vector3(Math.cos(yaw) * Math.cos(pitch), Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch));
    fly.q.setFromRotationMatrix(new T.Matrix4().lookAt(new T.Vector3(0, 0, 0), d, new T.Vector3(0, 0, 1)));
  }
  // the heading and pitch the camera looks along now
  const flyPose = () => { const f = flyDir(); return [Math.atan2(f.y, f.x), Math.asin(clamp(f.z, -1, 1))]; };
  function flyHintText() {
    if (!fly) return;
    const locked = document.pointerLockElement === D.cv;
    D.flyHint.textContent = 'Flying \u00b7 W A S D: move \u00b7 ' + (locked ? 'Mouse: look' : 'Click, then the mouse: look') + ' \u00b7 Space / Ctrl: up, down \u00b7 Shift: faster \u00b7 Wheel: speed (' +
      (fly.speed >= 1000 ? +(fly.speed / 1000).toPrecision(2) + ' m' : Math.round(fly.speed) + ' mm') + '/s) \u00b7 Esc: land';
  }
  function flyLock() { try { const q = D.cv.requestPointerLock && D.cv.requestPointerLock(); if (q && q.catch) q.catch(() => {}); } catch (e) { /* no pointer lock: drag to look */ } }
  function flyStart() {
    if (fly || !R || !active() || !flyOk()) return;
    R.anim = null;
    const d = R.camera.position.clone().sub(R.target), r = d.length() || 100;
    aim();
    fly = { keys: new Set(), q: R.camera.quaternion.clone(), dist: r, speed: clamp(r * 0.5, 20, 5000), last: null, raf: 0, fs: false };
    flySet(...flyPose());                                 // upright from the start, whatever the orbit left
    D.stage.classList.add('rt-flying');
    D.flyHint.hidden = false;
    flyHintText();
    window.addEventListener('keydown', flyKey, true); window.addEventListener('keyup', flyKey, true);
    document.addEventListener('mousemove', flyMouse);
    document.addEventListener('pointerlockchange', flyHintText);
    document.addEventListener('fullscreenchange', flyFull);
    window.addEventListener('blur', flyBlur);
    try { const q = D.stage.requestFullscreen && D.stage.requestFullscreen(); if (q && q.then) q.then(() => { if (fly) fly.fs = true; }, () => {}); } catch (e) { /* the page itself fills the window */ }
    flyLock();
    fly.raf = requestAnimationFrame(flyStep);
    tryMe(true);
    requestRender();
  }
  /* Try me (experimental): a QR code to a copy of the bench, bottom right while flying */
  let qrLoad = null;
  const qrLib = () => qrLoad || (qrLoad = new Promise((res, rej) => {
    if (typeof qrcode === 'function') return res(qrcode);
    const sc = document.createElement('script');
    sc.src = new URL('../assets/vendor/qrcode/qrcode.js', location.href).href;
    sc.onload = () => typeof qrcode === 'function' ? res(qrcode) : rej(new Error('no QR library'));
    sc.onerror = () => { qrLoad = null; rej(new Error('the QR library did not load')); };
    document.head.append(sc);
  }));
  async function tryMe(on) {
    if (D.tryme) { D.tryme.remove(); D.tryme = null; }
    if (!on || !flyOk() || !(() => { try { return exp('tryme'); } catch (e) { return false; } })()) return;
    const box = h('div', { class: 'rt-tryme', 'aria-label': 'Try me: a QR code that opens a copy of this bench' }, h('b', null, 'Try me!'));
    D.tryme = box; D.stage.append(box);
    try {
      const [lib, [url, alnum]] = await Promise.all([qrLib(), qrLink()]);
      if (D.tryme !== box) return;
      const q = lib(0, 'L');
      q.addData(url, alnum ? 'Alphanumeric' : 'Byte'); q.make();
      box.dataset.url = url;
      // as big as it needs to be to scan from across a room: 4 px a module at least, up to 40% of the height
      const n = q.getModuleCount(), px = Math.max(160, Math.min(Math.floor(D.stage.clientHeight * 0.4), n * 4));
      const cell = Math.max(1, Math.floor(px / (n + 2)));
      const wrap = h('div'); wrap.innerHTML = q.createSvgTag({ cellSize: cell, margin: cell, scalable: false });
      box.append(wrap.firstChild);
    } catch (err) {
      if (D.tryme === box) box.append(h('small', null, /overflow|length/i.test(err.message) ? 'This bench is too big to fit in a QR code: share it with a link or a .jekray file.' : 'No QR code here: ' + err.message + '.'));
    }
  }
  function flyStop() {
    if (!fly) return;
    cancelAnimationFrame(fly.raf);
    window.removeEventListener('keydown', flyKey, true); window.removeEventListener('keyup', flyKey, true);
    document.removeEventListener('mousemove', flyMouse);
    document.removeEventListener('pointerlockchange', flyHintText);
    document.removeEventListener('fullscreenchange', flyFull);
    window.removeEventListener('blur', flyBlur);
    flyLook();
    fly = null;
    D.stage.classList.remove('rt-flying');
    D.flyHint.hidden = true;
    tryMe(false);
    if (document.pointerLockElement === D.cv) try { document.exitPointerLock(); } catch (e) { /* gone already */ }
    if (document.fullscreenElement === D.stage) { const q = document.exitFullscreen(); if (q && q.catch) q.catch(() => {}); }
    aim(); keepCam(); loosen(); requestRender();
  }
  // full screen left (Esc, which the browser keeps for itself there): landed
  function flyFull() { if (!fly) return; if (document.fullscreenElement === D.stage) fly.fs = true; else if (fly.fs) flyStop(); requestRender(); }
  function flyBlur() { if (fly) fly.keys.clear(); }
  function flyKey(e) {
    if (!fly) return;
    if (e.code === 'Escape' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (e.type === 'keydown') flyStop(); return; }
    const k = FLY_KEYS[e.code];
    if (!k || e.metaKey || e.altKey) return;
    e.preventDefault(); e.stopPropagation();
    if (e.type === 'keydown') fly.keys.add(k); else fly.keys.delete(k);
  }
  function flyMouse(e) {
    if (!fly || !(document.pointerLockElement === D.cv || (e.buttons && e.target === D.cv))) return;
    flyTurn(e.movementX || 0, e.movementY || 0);
  }
  // the mouse looks round (about the room's up) and up and down (to just short of straight up or down): never rolled
  function flyTurn(dx, dy) {
    const [yaw, pitch] = flyPose();
    flySet(yaw - dx * 0.0022, pitch - dy * 0.0022);
    camMoved(); flyLook(); need();
  }
  function flyStep(t) {
    if (!fly) return;
    const dt = fly.last === null ? 0 : Math.min(0.1, (t - fly.last) / 1000);
    fly.last = t;
    const K = fly.keys, f = flyDir(), right = flyAxis(1, 0, 0), up = new T.Vector3(0, 0, 1);   // up is the room's, as a game's free camera has it
    const m = new T.Vector3()
      .addScaledVector(f, (K.has('f') ? 1 : 0) - (K.has('b') ? 1 : 0))
      .addScaledVector(right, (K.has('r') ? 1 : 0) - (K.has('l') ? 1 : 0))
      .addScaledVector(up, (K.has('u') ? 1 : 0) - (K.has('d') ? 1 : 0));
    if (m.lengthSq() > 0 && dt > 0) {
      R.camera.position.addScaledVector(m.normalize(), fly.speed * (K.has('fast') ? 4 : 1) * dt);
      camMoved(); flyLook(); need();
    }
    fly.raf = requestAnimationFrame(flyStep);
  }

  // (the last bench's field too: it is filed by its tab, whose id the next bench's may share)
  function reset() { if (fly) flyStop(); st.clear(); opening = null; gz = { id: null, mode: 'move' }; if (R) { R.camTab = null; R.key = null; R.selKey = null; R.vol = R.volLast = null; R.volBusy = false; } if (D) { hintShow(); show(); } }
  return {
    init, sync, slid, active, eligible, setOn, view, fit, carry3, reset, zoomSel, png, tablePoint, boardBox, fieldReady,
    // a recording's frame (io/video.js): the view's size on the page, and the view drawn now at k pixels to the page's
    // one, without the view cube, copied into c (cw × ch) before anything else is drawn on the canvas
    size: () => (R && active() ? [R.w, R.h] : null),
    // how big a millimetre is on the screen at what the view turns about (the snap's step: ui/pointer.js)
    pxPerMm,
    snap(c, cw, ch, k) {
      if (!R || !active()) return false;
      sync();
      const { gl, camera } = R;
      try {
        drawnFine(k > 0 ? k : gl.getPixelRatio(), () => {
          gl.setViewport(0, 0, R.w, R.h); gl.setScissorTest(false); gl.setClearColor(new T.Color(sceneBg()), 1); gl.clear();
          particleSizes(camera); spreadNames(camera); nearPlane(); noTable(() => volPass(true)); drawScene(true);
        }, cv => { c.imageSmoothingQuality = 'high'; c.drawImage(cv, 0, 0, cw, ch); });
      } finally { need(); }
      return true;
    },
    panBy(dx, dy) {
      if (!R || !active() || fly) return;
      R.anim = null;
      pan(-dx, dy);   // dragging the scene left moves the camera right
      keepCam(); need();
    },
    disposeLight: o => disposeObj(o),
    // the view's own tool (ui/mate3d.js)
    setTool(t) { tool = t || null; if (R) R.selKey = null; hintText(); need0(); },
    tool: () => tool,
    // what a tool of the view's own works with: three.js, the renderer's scene and camera, the page's canvas and hint, picking,
    // and the camera moved (null until the view has opened)
    kit: () => (T && R && D ? { T, R, D, pick, ndc, need, go, sync, BEAM_H, PITCH, keepCam, partObj: id => (R ? R.groups.parts.children.find(q => q.userData.id === id) || null : null), inCube: e => inCube(ndc(e)), hint: () => { hintText(); hintShow(); } } : null),
    // a bench opened in 3D (a link made there), from a camera if given
    open(cam) { st.set(project.tab, Object.assign(st.get(project.tab) || {}, cam ? { cam } : {})); if (R) R.camTab = null; return setOn(true); },
    free: el => shown3(el),
    // for the tests: what the view holds
    api: {
      eligible: () => eligible(project.tab),
      blockers: () => blockers(project.tab).map(e => e.name),
      set: on => setOn(on),
      on: () => active(),
      opening: () => !!opening,
      ahead: () => (ahead ? 'under way' : (tabState() || {}).ready ? 'done' : ''),      // (the view got ready ahead of a click: readyAhead)
      ready: () => !!R,
      switchShown: () => { init(); show(); return !!(D && !D.sw.hidden); },
      stats() {
        if (!R || !active()) return null;
        sync();
        const kinds = {}; for (const p of R.groups.parts.children) { const el = getEl(p.userData.id); if (el) kinds[el.type] = (kinds[el.type] || 0) + 1; }
        let meshes = 0; R.groups.parts.traverse(o => { if (o.isMesh) meshes++; });
        const b = contentBox();
        const progs = (R.gl.info && R.gl.info.programs) || [];
        return { unmade: [...(R.unmade || [])].map(([id, m]) => { const e = getEl(id); return e && e.name + ': ' + m; }).filter(Boolean), programs: progs.reduce((m, q) => Math.max(m, q.id || 0), 0), parts: R.groups.parts.children.length, kinds, meshes, wires: R.groups.wires.children.filter(o => o.geometry).length, wireKinds: R.groups.wires.children.filter(o => o.geometry).map(o => { const F = (project.fibres || []).find(f => f.id === o.userData.fibre); return F ? (F.wg ? 'wg' : F.wire ? 'wire' : 'fibre') : '?'; }), rays: R.nRays || 0, beams: R.nBeams || 0, names: R.groups.names.children.length, outlined: R.groups.sel.children.length,
          box: { min: b.min.toArray(), max: b.max.toArray() }, plate: R.plate || null, board: R.boardBox ? { min: R.boardBox.min.toArray(), max: R.boardBox.max.toArray() } : null };
      },
      // (tests) the names as last drawn: each one's box on the canvas, css px, how far it stands over its place, and whether it shows
      names() { if (!R) return []; sync(); spreadNames(R.camera); return R.groups.names.children.map(sp => { const v = sp.position.clone().project(R.camera), [w, h] = sp.userData.px, y = (1 - v.y) / 2 * R.h + sp.center.y * h; return { name: (getEl(sp.userData.id) || {}).name, shown: sp.visible, x0: (v.x + 1) / 2 * R.w - w / 2, x1: (v.x + 1) / 2 * R.w + w / 2, y0: y - h, y1: y, up: -sp.center.y * h }; }); },
      camera: () => R ? { p: R.camera.position.toArray(), t: R.target.toArray(), up: new T.Vector3(0, 1, 0).applyQuaternion(R.camera.quaternion).toArray() } : null,
      look(p, t) { if (!R) return; sync(); R.anim = null; if (tabState()) tabState().loose = false; setCam(p, t); keepCam(); need(); },
      // (tests) where on the page an instrument's control is (its act, the ith of them): its middle, to press
      ctlPoint(name, act, i) {
        const el = project.elements.find(e => e.name === name); if (!R || !el) return null;
        sync(); const got = []; R.groups.parts.traverse(o => { const c = o.userData.ctl; if (c && c.id === el.id && c.act === act && !got.some(g => g.userData.ctl.k === c.k)) got.push(o); });
        const o = got[i || 0]; if (!o) return null;
        o.updateMatrixWorld(true); o.geometry.computeBoundingBox(); const v = o.geometry.boundingBox.getCenter(new T.Vector3()); o.localToWorld(v); v.project(R.camera);
        const b = D.cv.getBoundingClientRect(); return { x: b.left + (v.x + 1) / 2 * b.width, y: b.top + (1 - v.y) / 2 * b.height };
      },
      // the view cube under a canvas point: the signs of the place a click there looks from, and the cells it shades
      cubeAt(px, py) { if (!R) return null; sync(); const b = D.cv.getBoundingClientRect(), s = cubeRegion({ clientX: b.left + px, clientY: b.top + py }); cubeHover(s); return s && { s, cells: R.cubeHL ? R.cubeHL.geometry.attributes.position.count / 6 : 0 }; },
      cubeRect: () => R ? cubeRect() : null,
      pointOnScreen(p) { if (!R) return null; sync(); const v = new T.Vector3(...p).project(R.camera); return { x: (v.x + 1) / 2 * R.w, y: (1 - v.y) / 2 * R.h }; },
      // the field as a volume: its segments and brightest irradiance (W/cm²), the key, and what a canvas point reads
      field() { if (!R || !active()) return null; sync(); return { busy: !!R.volBusy, segs: R.vol ? R.vol.segs.length : 0, meshes: (R.volMeshes || []).length, peak: R.vol ? R.vol.peak * 100 : null, top: R.vol ? ((volShared() || {}).top || volDisp(R.vol)) * 100 : null, shared: !!volShared(), traced: VOL.traced, took: VOL.took, shaders: R.gl.info.programs.length, key: D.vkey.hidden ? null : D.vkey.textContent }; },
      // each piece of the field volume: where it starts, its direction, and its extent along it
      fieldSegs() { if (!R || !R.vol) return null; return R.vol.segs.map(s => { const P = volPlanes(s); return { two: s.two, coh: s.coh, o: s.o, e: s.e, n0: s.n, ta: s.ta, tb: s.tb, ts: [...s.ts], rmax: [...s.rmax], pack: [...(s.pack || [])], peak: s.peak, pl: P.pl.map(v => v.toArray()), ext: P.ext }; }); },
      // how many times the view has been drawn, and the tubes the cables and fibres are drawn with (kept while their route is)
      draws: () => (R && R.draws) || 0,
      // (tests) the scene brought up to date (builds), its light made anew (lightBuilt) or taken as kept for a sweep's step
      // (lightReused), its cables' bends worked out (bends), and the GPU's shader programs, geometries and textures alive
      // (tests) what the view holds: each kind of shape in the scene and in the scenes drawn beside it (the cube, the table's shadows, the mirrors' twins), how many, shown or not,
      // its kind, its material and its points; and what it is drawn at
      holds() {
        const L = {}, seen = new Set(); if (!R) return L;
        const put = (from, S) => { seen.add(S); S.traverse(o => { if (!o.geometry) return; let on = true; for (let q = o; q; q = q.parent) on = on && q.visible; const P = o.geometry.attributes.position, k = [from + (on ? 'on' : 'off'), o.type, o.userData.kind || Object.keys(o.userData).join('/'), o.material && o.material.type, P ? P.count : 0].join(' '); L[k] = (L[k] || 0) + 1; }); };
        const look = (name, v, deep) => { if (!v || typeof v !== 'object' || seen.has(v)) return; if (v.isScene) put(name + ': ', v); else if (deep && Object.getPrototypeOf(v) === Object.prototype) for (const k of Object.keys(v)) look(name + '.' + k, v[k], deep - 1); };
        put('', R.scene); for (const k of Object.keys(R)) look(k, R[k], 2);
        const g = R.gl.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'), z = R.volRT;
        return { ...L, at: [gfx, g.drawingBufferWidth, g.drawingBufferHeight, z ? z.width + 'x' + z.height : '', String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER))].join(' ') };
      },
      /* a part's model made afresh with settings changed for it (sets: [path, value]), as one number: every point, normal and colour of it, where
         each piece stands, what it is made of and what is painted on it. (Two that differ in nothing seen are the same) */
      unseen: () => Object.fromEntries(Object.entries(UNSEEN).map(([k, v]) => [k, [...v]])),
      modelPrint(id, sets = []) {
        const el = getEl(id), was = sets.map(([p]) => getPath(el, p)); if (!R) return null;
        let h1 = 2166136261; const mix = v => { h1 = Math.imul(h1 ^ v, 16777619); }, str = t => { for (let i = 0; i < t.length; i++) mix(t.charCodeAt(i)); };
        const F = new Float32Array(1), I = new Int32Array(F.buffer), num = v => { F[0] = v; mix(I[0]); };
        try {
          for (const [p, v] of sets) setParam(el, p, v);
          const g = part(el); if (!g) return 0;
          g.updateMatrixWorld(true);
          g.traverse(o => {
            str(o.type); o.matrixWorld.elements.forEach(num); mix(+o.visible);
            if (o.geometry) { for (const k in o.geometry.attributes) { str(k); for (const v of o.geometry.attributes[k].array) num(v); } if (o.geometry.index) for (const v of o.geometry.index.array) mix(v); }
            for (const m of [].concat(o.material || [])) {
              str(m.type); for (const k in m) { const v = m[k]; if (k === 'id' || k === 'version' || k === '_listeners') continue; if (typeof v === 'number') num(v); else if (typeof v === 'boolean') mix(+v); else if (v && v.isColor) v.toArray().forEach(num); }
              for (const [k, u] of Object.entries(m.uniforms || {})) { str(k); const v = u.value; if (typeof v === 'number') num(v); else if (v && v.toArray && !v.isTexture) v.toArray().forEach(num); else if (Array.isArray(v)) str(JSON.stringify(v)); }
              for (const k of ['map', 'normalMap', 'emissiveMap']) if (m[k] && m[k].image && m[k].image.toDataURL) str(m[k].image.toDataURL());
            }
          });
          disposeObj(g);
          return h1 >>> 0;
        } finally { sets.forEach(([p], k) => setParam(el, p, was[k])); }
      },
      builds: () => R ? { builds: R.builds || 0, shades: R.shades || 0, lightBuilt: R.lightBuilt || 0, lightReused: R.lightReused || 0, bends: R.bendsMade || 0, programs: ((R.gl.info && R.gl.info.programs) || []).length, geometries: R.gl.info.memory.geometries, textures: R.gl.info.memory.textures } : null,
      // each fibre's tube as drawn: the box round it on the bench (mm), by the fibre's id
      fibreBoxes() { if (!R) return null; sync(); const out = {}; for (const [id, c] of R.wireCache || []) { const g = c.obj.geometry; g.computeBoundingBox(); const b = g.boundingBox; out[id] = [b.min.x, b.min.y, b.max.x, b.max.y].map(v => +v.toFixed(3)); } return out; },
      // a particle's scattered field as drawn (scatVolMeshes): its volumes; and what one frame takes, the GPU's work finished (ms)
      lobe: () => { if (!R || !active()) return null; sync(); const ms = R.groups.light.children.filter(o => o.userData.lobe); return { n: ms.length, scale: ms.length ? ms[0].scale.x : 0, sum: ms.reduce((a, o) => { const p = o.geometry.attributes.position.array; let q = 0; for (let i = 0; i < p.length; i++) q += Math.abs(p[i]) * (1 + (i % 7)); return a + q; }, 0) }; },
      scatField: () => { if (!R || !active()) return null; sync(); const k = D.vkey.querySelector('b.sc'); return { vols: (R.scatVols || []).length, sig: (R.scatVols || []).map(o => { const g = o.userData.scatVol && o.userData.scatVol.field && o.userData.scatVol.field.grid; let s = 0; if (g) for (let i = 0; i < g.length; i += 7) s += g[i] * (1 + i % 13); return s; }).join(), quad: R.groups.light.children.some(o => o.userData.volQuad), key: D.vkey.hidden || !k ? null : D.vkey.textContent }; },
      // what pointing at a canvas point reads (css px from its top left): the beam's line and the scattered field's
      readAt(px, py) { if (!R) return null; sync(); const b = D.cv.getBoundingClientRect(), e = { clientX: b.left + px, clientY: b.top + py }, q = scatUnder(e), r = R.vol ? volUnder(e) : null; readVol(e); return { beam: r && { L: r.L }, scat: q && { L: q.L, I: q.I, p: q.p }, text: D.vread ? D.vread.textContent : null }; },
      namesMs(n) { sync(); const t0 = performance.now(); for (let i = 0; i < n; i++) spreadNames(R.camera); return (performance.now() - t0) / n; },
      drawMs(n = 5) { if (!R || !active()) return null; sync(); draw(); const g = R.gl.getContext(); g.finish(); const t0 = performance.now(); for (let i = 0; i < n; i++) draw(); g.finish(); return (performance.now() - t0) / n; },
      wireIds: () => (R ? R.groups.wires.children.filter(o => o.geometry).map(o => o.geometry.id) : []),   // (the tubes; a cable's connectors are groups of their own)
      sync: () => { if (R) sync(); },
      fieldAt(px, py) { if (!R) return null; sync(); const b = D.cv.getBoundingClientRect(), r = volUnder({ clientX: b.left + px, clientY: b.top + py }); return r && { I: r.I * 100, L: r.L, p: r.p }; },
      view: name => { if (R) sync(); fit(name, false); return R ? { p: R.camera.position.toArray(), t: R.target.toArray() } : null; },
      // a box dragged across the canvas (css px from its top left): what it selects, by name
      boxSelect(x0, y0, x1, y1, add) { if (!R) return null; sync(); const b = D.cv.getBoundingClientRect(); boxSelect(b.left + x0, b.top + y0, b.left + x1, b.top + y1, add); return selection().map(e => e.name); },
      // the part a canvas point lands on, the canvas measured in css px from its top left
      fibreAt(px, py) { if (!R) return null; sync(); const b = D.cv.getBoundingClientRect(); const F = fibreAt({ clientX: b.left + px, clientY: b.top + py }); return F ? F.id : null; },
      pickAt(px, py) { if (!R) return null; sync(); const b = D.cv.getBoundingClientRect(); const hit = pick({ clientX: b.left + px, clientY: b.top + py }, true); return hit ? (getEl(hit.object.userData.id) || {}).name || null : null; },
      // a part's model's size along the bench's x, y and up, mm
      // the boxes as drawn: each floor slab and cover, with where it is (the Boxes checks)
      boxObjects() { if (!R) return []; sync(); return R.groups.parts.children.filter(o => o.userData.box).map(o => { const g = o.userData.dims || { width: o.geometry.parameters.width, depth: o.geometry.parameters.height, height: o.geometry.parameters.depth, holes: 0 }; return { id: o.userData.box, kind: o.userData.boxKind, z: o.position.z, ...g, angle: o.rotation.z / deg }; }); },
      // (tests) a part's model from its lowest corner to its highest (mm), and how high each cable goes
      partBox(name) { const el = project.elements.find(e => e.name === name); if (!el || !R) return null; sync(); const p = R.groups.parts.children.find(q => q.userData.id === el.id); if (!p) return null; const b = new T.Box3().setFromObject(p); return [b.min.toArray(), b.max.toArray()]; },
      wireTops() { if (!R) return null; sync(); const out = {}; for (const [id, c] of R.wireCache || []) { c.obj.geometry.computeBoundingBox(); out[id] = c.obj.geometry.boundingBox.max.z; } return out; },
      partSize(name) { const el = project.elements.find(e => e.name === name); if (!el || !R) return null; sync(); const p = R.groups.parts.children.find(q => q.userData.id === el.id); if (!p) return null; const s = new T.Box3().setFromObject(p).getSize(new T.Vector3()); return s.toArray(); },
      // what a press at a canvas point would take hold of: 'lift', 'ring', a part's name, or null
      handleAt(px, py) {
        if (!R) return null; sync();
        const b = D.cv.getBoundingClientRect(), e = { clientX: b.left + px, clientY: b.top + py }, k = handleUnder(ndc(e));
        if (k) return k;
        const hit = pick(e, true); return hit ? (getEl(hit.object.userData.id) || {}).name || null : null;
      },
      // which handles the selected part shows: 'move' (arrows) or 'rotate' (rings)
      gizmo: () => { if (R) sync(); return gz.mode; },
      // a handle's grip on the canvas, css px: an arrow's head, a ring's knob
      handleScreen(k) {
        if (!R) return null; sync();
        const G = { x: R.moveX, y: R.moveY, lift: R.lift, ring: R.ring, tip: R.tip, roll: R.roll, base: R.base }[k]; if (!G) return null;
        const v = (G.grab || G.end).clone().project(R.camera); return { x: (v.x + 1) / 2 * R.w, y: (1 - v.y) / 2 * R.h };
      },
      // the middle an arrow or a ring is drawn about, mm
      handleMid(k) { if (!R) return null; sync(); const G = { x: R.moveX, y: R.moveY, lift: R.lift, ring: R.ring, tip: R.tip, roll: R.roll, base: R.base }[k]; return G ? (G.c || G.o).toArray() : null; },
      // how strongly a handle is drawn now (1 lit, 0.2 another being lit, 0.6 none)
      handleLit(k) { const G = R && { x: R.moveX, y: R.moveY, lift: R.lift, ring: R.ring, tip: R.tip, roll: R.roll, base: R.base }[k]; return G && G.mat ? G.mat.opacity : null; },
      // how wide an arrow's head is on the canvas as it was last made, css px (9 by design), nothing brought up to date first
      headWide(k) { const G = R && { x: R.moveX, y: R.moveY, lift: R.lift }[k]; if (!G) return null; const cam = R.camera, d = G.o.clone().sub(cam.position).dot(cam.getWorldDirection(new T.Vector3())); return 2 * G.hit[0].geometry.parameters.radius * R.h / (2 * Math.tan(cam.fov * deg / 2) * d); },
      // the middle of the arrow over the selected part, css px
      liftScreen() { return this.handleScreen('lift'); },
      // the screens showing their diffraction pattern on their face, by name, as drawn now
      near() { return R ? R.camera.near : null; },          // the camera's near plane, mm (nearPlane)
      faceMaps() { if (!R) return null; sync(); const out = []; R.groups.parts.traverse(o => { if (o.userData.faceMap) out.push((getEl(o.userData.faceMap) || {}).name); }); return out; },
      // the tip knob on the canvas, css px, while one mirror is selected
      tipScreen() { return this.handleScreen('tip'); },
      // the ring's knob on the canvas, css px, while one part is selected
      ringScreen() { return this.handleScreen('ring'); },
      // a pointer event on the 3D canvas, at css px from its top left
      pointer(type, px, py, o) {
        if (!D) return;
        sync();                                   // as a frame between real events would: the view caught up with the page
        const b = D.cv.getBoundingClientRect(), opts = Object.assign({ pointerId: 7, pointerType: 'mouse', button: 0, buttons: 1, bubbles: true, cancelable: true, clientX: b.left + px, clientY: b.top + py }, o || {});
        D.cv.dispatchEvent(new PointerEvent(type, opts));
      },
      // (tests) a wheel event on the canvas at css px from its top left; the camera and what it looks at
      wheel(px, py, dy, o) { if (!D) return; sync(); const b = D.cv.getBoundingClientRect(); D.cv.dispatchEvent(new WheelEvent('wheel', Object.assign({ deltaY: dy, deltaMode: 0, bubbles: true, cancelable: true, clientX: b.left + px, clientY: b.top + py }, o || {}))); },
      camAt() { return R ? { p: R.camera.position.toArray(), t: R.target.toArray() } : null; },
      undo: () => undo(),
      // flying: start or land, hold a key down or let it go (by its code), turn by mouse pixels
      fly(on) { if (on) flyStart(); else flyStop(); return !!fly; },
      flying: () => !!fly,
      // the Try me box while flying: its text, and the size of its QR code in modules (0 while it is being made, -1 too big)
      tryMe: () => { if (!D || !D.tryme) return null; const sv = D.tryme.querySelector('svg'); return { text: D.tryme.querySelector('b').textContent, svg: !!sv, note: (D.tryme.querySelector('small') || {}).textContent || '' }; },
      flyKey(code, down) { window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code === 'Escape' ? 'Escape' : '', bubbles: true, cancelable: true })); },
      flyTurn(dx, dy) { if (fly) flyTurn(dx, dy); },
      menuShown() { const m = document.getElementById('ctxMenu'); return m && !m.hidden ? [...m.querySelectorAll('button')].map(x => x.textContent) : null; },
      // where on the canvas a part's centre is drawn, css px
      // where a part's model is drawn (x, y, z of its group), as the scene has it now
      meshAt(name) { const el = project.elements.find(e => e.name === name); if (!el || !R) return null; sync(); const p = R.groups.parts.children.find(q => q.userData.id === el.id); return p ? p.position.toArray() : null; },
      // a network part's body in 3D: its size (mm) and the picture on its top, as a data URL
      // (tests) how a network part is drawn: 'paddles', 'tube', 'case' or 'box'; and the spools on the bench
      netShapeOf(name) { const el = project.elements.find(e => e.name === name); if (!el || !NET_3D.has(el.type)) return null; return netStyle(el) || 'box'; },
      // (as if the view had turned with frames so many ms long: what a slow computer is told)
      turnCounts(on, look) { turnTest = on; if (on && !look) { gfxPicked = false; gfxDraw('fine'); turnMs = []; } return turnMs.length; },
      turnedAt(ms) { gfxPicked = false; gfxDraw('fine'); turnMs = Array(TURN_N).fill(ms); gfxEase(); return gfx; },
      graphics: k => { if (k) setGfx(k); return { is: gfx, px: R && R.gl.getPixelRatio(), shadow: R && R.sun.shadow.mapSize.x, table: !!(R && R.mRT) }; },
      // how the view is drawn: '' (realistic) or 'line' (line art), kept as the menu's choice is; and what is in the drawing
      style: k => { if (k !== undefined) setStyle(k === 'realistic' || !k ? '' : k); return { is: style || 'realistic', ...(R && R.lines ? R.lines.stats() : {}) }; },
      spools: () => (R ? R.groups.wires.children.filter(o => o.userData.spool).length : 0),
      spoolsAt: () => (R ? R.groups.wires.children.filter(o => o.userData.spool).map(o => o.userData.spool) : []),
      netBody(name) { const el = project.elements.find(e => e.name === name); if (!el || !NET_3D.has(el.type)) return null; const B = netBox(el); return { hx: B.hx, hy: B.hy, h: B.h, ports: B.P.length, top: symbolCanvas(el, B.hx, B.hy, 14).toDataURL() }; },
      // a screen's particle as drawn: its shape, its drawn half-width and length (mm), and its axis on the bench
      // (tests) the outlines of chosen parts made since the page opened, and how many are drawn
      outlines: () => ({ made: outlinesMade, drawn: R ? R.groups.sel.children.filter(o => o.userData.outline).length : 0 }),
      particleOf(name) { const el = project.elements.find(e => e.name === name), c = el && R && (sync(), R.partCache && R.partCache.get(el.id)); const o = c && c.obj.children.find(x => x.userData.particle); if (!o) return null; o.updateWorldMatrix(true, false); const v = new T.Vector3(1, 0, 0).transformDirection(o.matrixWorld); particleSizes(R.camera); const mmPx = R.h / (2 * Math.tan(R.camera.fov * deg / 2) * o.getWorldPosition(new T.Vector3()).sub(R.camera.position).dot(R.camera.getWorldDirection(new T.Vector3()))); return Object.assign({ axis: [v.x, v.y, v.z], at: o.getWorldPosition(new T.Vector3()).toArray(), px: o.scale.x * mmPx, mmPx, want: Math.min(PARTICLE_PX, Math.max(PARTICLE_MIN3, PARTICLE_MM3 * mmPx)) }, o.userData.particle); },
      // a particle's scattered light as drawn: the fan's rays, and the cones' (how many leave the bench plane)
      // (tests) the rays as they are drawn: each stretch's two ends and its colour
      rayInks() { if (!R) return null; sync(); const out = []; for (const o of R.groups.light.children) if (o.userData.kind === 'ray') { const p = o.geometry.attributes.position.array, c = o.material.color.getHexString(); for (let i = 0; i < p.length; i += 6) out.push([...p.slice(i, i + 6), c]); } return out; },
      scatLight() { if (!R) return null; sync(); const rs = (lastTrace.rays || []).filter(r => r.sc && r.bench === project.tab), top = k => Math.max(0, ...R.groups.light.children.filter(o => o.userData.kind === k).map(o => o.material.opacity)); return { fanA: top('fan'), coneA: top('cone'), fan: R.nFan || 0, cone: rs.length, coneUp: rs.filter(r => r.zs && r.zs.some(z => Math.abs(z - r.zs[0]) > 1e-6)).length, lines: R.nRays }; },
      screenOf(name) { const el = project.elements.find(e => e.name === name); if (!el || !R) return null; sync(); const v = new T.Vector3(el.x, el.y, z3(el)).project(R.camera); return { x: (v.x + 1) / 2 * R.w, y: (1 - v.y) / 2 * R.h }; },
    },
  };
})();

const volKey = (pk, tab, bb) => pk + '|' + tab + '|' + bb.map(v => Math.round(v)).join();
/* the volumes kept: every step of the longest sweep (SWEEP_STEPS_MAX) and a few more, within a memory budget (a sweep
   of 120 steps that kept only 64 lost its own first steps each cycle, and each was worked out again as it played) */
const VOL_KEEP = SWEEP_STEPS_MAX + 16, VOL_BYTES = 200e6;
const VOL_BESIDE = 2;
const volBytes = d => (d && d.segs ? d.segs.reduce((n, s) => n + (s.I ? s.I.length * (s.I.BYTES_PER_ELEMENT || 8) : 0), 0) : 0) + 512;
/* (a layer of the sweeps' one store, engines/sweep-store.js: a sweep's steps' volumes are kept with their steps, within its
   budget; the rest, a still bench's, to VOL_BYTES; step: the step it was worked out for, from a sweep's render) */
function volKeep(key, d, step) {
  d.id = ++VOL.n; d.bytes = volBytes(d);
  VOL.rev++;
  stepKeep('vol', key, d, { bytes: d.bytes, step, cap: VOL_KEEP, loose: { bytes: Math.max(VOL_BYTES, FINER.room) }, count: step !== undefined });
  return d;
}
/* whether any light falls on the tab on show (none: no volume asked for, at every step of a sweep, to fill the cache) */
function lightOnTab() {
  const srcs = popSources();
  if (!srcs.length || !lastTrace) return false;
  const ids = new Set(srcs.map(e => e.id));
  return (lastTrace.beams || []).some(b => ids.has(b.src) && (b.bench === undefined || b.bench === project.tab));
}
function volLater(bb) {
  const srcs = popSources();
  if (!srcs.length || !lightOnTab()) { fieldCutShown(null); return { data: null, busy: false }; }
  const pk = popKeyOf(shownBeams(), srcs), key = volKey(pk, project.tab, volLightBox(bb, lastTrace.beams, srcs));
  if (VOL.cache.has(key)) { const d = VOL.cache.get(key); fieldCutShown(pk, d.cut); return { data: d, busy: false }; }
  let cut = null, said = null;
  const keep = d => volKeep(key, d);
  // a request in flight that has not answered in a minute is let go and asked again (a worker stopped under it would
  // otherwise leave the view working it out until the page was reloaded)
  if (VOL.job && VOL.t0 && performance.now() - VOL.t0 > 60000) VOL.job = null;
  // a heavy field (2D, or many segments) shared among the render workers, when no sweep is using them
  const heavyVol = srcs.some(e => e.popModel === '2d' || m2Of(e) > 1 || isHigherMode(e)) || lastTrace.beams.filter(b => srcs.some(e => e.id === b.src)).length > 8;
  // (two of them while a servo's loop is being worked out: all of them beside it left nothing for the page on a small computer,
  // where 3D took half as long again to open and turned at half the pace, and its light is worked out again once the loop is found)
  const pool = heavyVol && !sweepJob ? swPool(VOL.job === key || fwBusy().includes('loop') ? VOL_BESIDE : Infinity) : null;
  if (pool && pool.length > 1 && fieldWorker()) {
    if (VOL.job !== key) {
      VOL.job = key; VOL.t0 = performance.now(); VOL.took = { workers: pool.length, loop: fwBusy().includes('loop') };
      const proj = fwProject(), n = pool.length, tab = project.tab, beams = shownBeams(); 
      // the bench's field run once (the page may have it already), then each worker carries on its share
      const run = popState.key === pk && popState.result && !popState.result.slim ? Promise.resolve(popState.result)
        : fwRequest('run', 'vol-run').then(o => o && o.key === pk ? fwUnpackRun(o.R, beams) : null);
      run.then(R => {
        const segs = R && R.segs; cut = R && runLeftOut(R); said = R && runSaid(R);
        // (the bench moved on while the run was awaited, another opened over it: its segments are no longer this bench's,
        // and the volume is asked for again from where the bench is now)
        if (!segs || shownBeams() !== beams || segs.some(sg => !sg.src)) return [null];
        const pack = sg => ({ i: sg.i, eng: sg.eng, F0: sg.F0, src: sg.src.id, root: sg.root, boost: sg.boost, coh: sg.coh, b: plainBeam(sg.b) });
        // (the first of them says how it is shared out, volPlan: the page is left free)
        return swAsk(pool[0], proj, { tab, bb, n, segs: segs.map(pack) }, 'volplan').then(plan => shownBeams() !== beams ? [null] : Promise.all(plan.map(({ only, need }, part) =>
          (only.length ? swAsk(pool[part], proj, { key: pk, tab, bb, only, segs: segs.filter(sg => need.includes(sg.i)).map(pack) }, 'volpart') : { segs: [] }))));
      }).then(outs => {
        if (VOL.job === key) VOL.job = null;
        swRelease();
        VOL.traced = outs.filter(o => o && o.traced).length;
        if (outs.some(o => !o || o.mismatch)) { VOL.rev++; requestRender(); return; }
        keep(Object.assign(volMerge(volStitch(outs.flatMap(o => o.segs))), { cut, said }));
        requestRender(); syncPanel();
      }).catch(err => { if (VOL.job === key) VOL.job = null; if (!(err && err.stopped)) { console.warn('JEKray 3D field workers:', err && err.message); SW.failed = true; swDrop(); } VOL.rev++; requestRender(); });   // (stopped on purpose: asked again, not given up on)
    }
    return { data: null, busy: true };
  }
  if (fieldWorker()) {
    if (VOL.job !== key) {
      VOL.job = key; VOL.t0 = performance.now();
      fwRequest('vol3d', 'vol3d', { key: pk, tab: project.tab, bb }).then(o => {
        if (VOL.job === key) VOL.job = null;
        if (o && !o.mismatch) keep(o); else VOL.rev++;
        hooks.answered();
      }).catch(err => { fwGiveUp(err); if (VOL.job === key) VOL.job = null; VOL.rev++; requestRender(); });
    }
    return { data: null, busy: true };
  }
  const R = popState.key === pk && popState.result && !popState.result.slim ? popState.result : popRun(shownBeams(), srcs, {});
  return { data: keep(Object.assign(volData(R.segs, project.tab, bb), { said: runSaid(R) })), busy: false };
}

/* the 3D view's field for the bench as it is, cut to the board bb ([x0, y0, x1, y1]): { data, busy }.
   From the field worker, kept by the bench's field key (so a sweep's second cycle has them all);
   on the page (the tests) from the bench's field if it is there, else worked out there and then */
export const VOL = { job: null, t0: 0, cache: stepMaps.vol, n: 0, rev: 0, claims: 0, shared: null, traced: 0, took: null };      // (traced: how many workers traced the bench again for their share of the last; took: how many the last was shared among, and beside a loop or not)
/* A field sweep's steps drawn to one scale: the brightest of its volumes (each normalised to its own would brighten the
   light before an absorber as the absorber darkened what follows it). Taken over the steps rendered, while the sweep
   plays its rendered field; else each volume to its own. */
/* The same while the bench's drives play (Live, Slow motion): the brightest of the moments shown since the bench was last
   changed, so from the first time round on one scale for the whole cycle. Fitted to each moment, the top of the scale went up
   and down with a modulated beam brought to a focus, and it was the steady beam before the modulator that was seen to pulse.
   d: the volume now on show, this moment's (left out: the scale as it stands) */
let volCycle = { id: 0, bench: '', top: 0, line: 0 };
function volOfCycle(d) {
  if (!cycleShown()) { volCycle = { id: 0, bench: '', top: 0, line: 0 }; return null; }
  if (d && d.peak > 0 && d.id !== volCycle.id) {
    const bench = loadGen + '|' + project.tab + '|' + ELEC_IN.restSaid(), C = volCycle.bench === bench ? volCycle : { top: 0, line: 0 };
    volCycle = { id: d.id, bench, top: Math.max(C.top, volDisp(d)), line: Math.max(C.line, volDispLine(d)) };
  }
  return volCycle.top > 0 ? volCycle : null;
}
function volShared(d) {
  if (!(renderedPeriod() > 0)) return volOfCycle(d);
  // (the run's steps' volumes: those the store holds as its steps')
  const S = VOL.shared;
  if (S && S.rev === VOL.rev && S.gen === stepStore.gen && S.claims === VOL.claims) return S.top > 0 ? S : null;
  const mine = stepRunEntries('vol');
  let top = 0, line = 0;
  for (const [, d] of mine) if (d && d.peak > 0) { top = Math.max(top, volDisp(d)); line = Math.max(line, volDispLine(d)); }
  VOL.shared = { rev: VOL.rev, gen: stepStore.gen, claims: VOL.claims, n: mine.length, top, line };
  return top > 0 ? VOL.shared : null;
}
/* a sweep rendered ahead renders each step's volume too, while the 3D view shows the field (see
   sweeps): the board it is cut to, and where the steps' volumes go */
export function wireView3d() {
  // the built light of a step that leaves the store: disposed of, or if it is on show now, when it is next taken down
  stepOnDrop('light3d', v => { for (const o of v.objs) { if (o.parent) o.userData.kept = false; else V3D.disposeLight(o); } });
  // the board the volumes are cut to: while a sweep renders or plays its field, the board it had when its run began
  // (a sweep that moves an outermost part changes the board at every step, and no step would find its volume)
  sweepVol.box = () => {
    const vb = V3D.boardBox();
    if (!vb || !lightOf().field) return null;
    if (!(sweepJob || renderedPeriod() > 0)) { VOL.fixBox = null; return { tab: project.tab, bb: vb }; }
    if (!VOL.fixBox || VOL.fixBox.tab !== project.tab) VOL.fixBox = { tab: project.tab, bb: vb };
    return VOL.fixBox;
  };
  sweepVol.shown = () => V3D.fieldReady();
  sweepVol.bytes = V => volBytes(V);
  sweepVol.keep = (pk, tab, bb, V, step) => { const k = volKey(pk, tab, bb); if (!VOL.cache.has(k)) volKeep(k, V, step === undefined ? stepNow() : step); else { stepClaim('vol', k, step); VOL.claims++; } };
  // a sweep's render begins (its steps' volumes, as they come, set the scale they are all drawn at), and a step of it
  // whose volume the page has already
  sweepVol.begin = () => { VOL.shared = null; VOL.fixBox = null; };
  sweepVol.mark = pk => { const b = sweepVol.box(); if (b) { stepClaim('vol', volKey(pk, b.tab, volLightBox(b.bb, lastTrace.beams, popSources()))); VOL.claims++; } };
  // what the run behind the volume on show found, for the source's panel (null: none on show for the bench as it is)
  sweepVol.said = pk => { const k = V3D.active() && sweepVol.keyAt(pk), d = k && VOL.cache.get(k); return (d && d.said) || null; };
  // whether a step's volume is kept, for the bench's field key pk (on the board the 3D view shows now)
  // (the view brought up to date with the bench first: its board follows the parts a frame later, and a key taken from
  // the board as it was would differ from the next one taken, and render the sweep again for nothing)
  sweepVol.keyAt = pk => { const b = sweepVol.box(); return b ? volKey(pk, b.tab, volLightBox(b.bb, lastTrace.beams, popSources())) : null; };
  sweepVol.boxKey = () => { if (V3D.active()) V3D.sync(); const b = sweepVol.box(); return b ? b.tab + '|' + volLightBox(b.bb, lastTrace.beams, popSources()).map(Math.round).join() : ''; };
  sweepVol.has = pk => { const b = sweepVol.box(); return !b || VOL.cache.has(volKey(pk, b.tab, volLightBox(b.bb, lastTrace.beams, popSources()))); };
}
