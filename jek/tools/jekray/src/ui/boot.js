import { wireMotion } from './motion.js';
import { shownLight } from '../engines/steady.js';
import { shownBeams } from '../engines/travel.js';
import { keptNote } from '../../../shared/ui/stay-note.js';
import { wireVersionsLink } from '../../../shared/io/earlier.js';
import { AHEAD, FINER } from './finer.js';
import { benchView, CLOCK, drivesRest, viewTime } from '../state/clock.js';
import { labelBoxes } from './drawings.js';
import { wireBoxes } from './boxes.js';
import { boxTestKit, wireBoxFiles } from '../io/box-files.js';
import { autosaveText, keeper, scheduleSave, wireAutosave } from '../io/autosave.js';
import { DESIGNER, PAGE_MODE, PAGE_QUERY, appStoreKey, cloud, cloudOpening } from '../core/constants.js';
import { hooks } from '../core/hooks.js';
import { glassInfo, refIndex } from '../core/glass.js';
import { atomLines, gasDamping, sphereAlpha, trapAlpha, trapPhysics, waterViscosity } from '../core/traps.js';
import { zeemanLines, zeemanStates } from '../core/zeeman.js';
import { NLC, bkBest, bkH, cellDensity, cellPlan, cellProfile, cellResponse, evalPlan, faddeeva, nlcPeriod } from '../core/nlc.js';
import { MODS } from '../core/modulators.js';
import { fibreGamma, fibreSPM } from '../core/pulses.js';
import { hornComps, hornPattern } from '../core/horns.js';
import { hornLam } from '../core/rf.js';
import { beamAt, lgComps } from '../core/beams-hom.js';
import { lensAntenna } from '../core/antenna.js';
import { grinDesign, normGrin } from '../core/grin.js';
import { TYPE_LABEL } from '../parts/registry.js';
import { viewsWaiting } from './parts/stl.js';
import { V, project, selectOne, setFuture, setHistory, setProject, uid, history } from '../state/project.js';
import { PACKS } from '../state/packs.js';
import { stackAmp } from '../../../shared/core/coatings.js';
import { VSRC, allSources, demoProject, getEl, loadProject, opticUid, selected, serialize, lightOf } from '../state/elements.js';
import { onTab } from '../state/tabs.js';
import { meshHull, parseSTL } from '../core/stl.js';
import { meshTopView } from '../core/topview.js';
import { compileMaskExpr, maskFns } from '../core/mask.js';
import {
  lastTrace, lastTraceKey, lastTraceMs, setLastTraceKey, keyCuts, keyRight, openWorked, traceCount, traceTaken, traceKeyNow, traceScene, setTraceStoreTest,
  traceStore, traceStoreHits, sourceMw
} from '../engines/trace.js';
import { keptDrawn, keptForget, worldBox,
  beamPowerShare, benchStyleShown, bez, byPowerOn, fibreSegs, powerFade, powerTop, rayDensity, rayLegs,
  rayPowerShare, rayTops, handlePos, baseHandlePos, hornShape, requestRender, resize, segPlanes, selection,
  setSelection, sx, sy, toScr, wireRender, lightLayer, drawCount, bodiesMade, otherHalves
} from './render.js';
import { hitTest, wirePointer } from './pointer.js';
import { getPath, setParam } from '../state/params.js';
import {
  benchToSave, fieldFrames, fieldHeld, fieldReadouts, fieldRendered, pauseAll, TRACES, scatLayerHeld, play, playAll, playing,
  renderedPeriod, showActivityNow, activityBars, activityNow, frameBytes, framesBytes, playStepsOf, setFrameBudget,
  putStep, setSweepHoldLimit, setSweepPreview, stepValue, sweepHolding, SW, sweepEdited, sweepJob, sweepsCarry, updateActivity, reloadSaid, wireReloadSaid,
} from './sweeps.js';
import { sweepAudit } from './sweep-audit.js';
import { stepInfo } from '../engines/sweep-store.js';
import { arrivalField, faceArrivals } from '../engines/fibre-face.js';
import { portWorld, portsOf } from '../engines/fibre.js';
import { PIC } from '../engines/pic.js';
import { modHash, modJonesM, modReadoutResults, modS, modStatus } from '../engines/mods.js';
import { osaLines, osaSpan, osaTrace, pdInstSignal, pdNetMw, pdSignal } from '../engines/detector.js';
import { antennaNow } from '../engines/antenna-field.js';
import { specReading } from '../engines/spectrometer.js';
import { V3D, wireView3d } from './view3d.js';
import { MATE3D_API, wireMate3d } from './mate3d.js';
import { INST } from './instruments.js';
import { ELEC_UI } from './elec.js';
import { takeTyped, wireTyped } from './typed.js';
import { drivesHeld, drivesPause, drivesPlayAll, drivesPlaying, driveSteps, setView, stepsTaken, wireDrives } from './drives.js';
import { ELEC, MEAN, scopeBand } from '../engines/elec.js';
import { LOOK } from '../engines/one-look.js';
import { METRICS, metricRaw, optimise, optimiseMany, scanGen, scanSweep, sensitivity, updateSweepButtons, partHeadline } from './optimise.js';
import { forgetTabsLeft, panelsAsked, pinBoxes, pins, renderPanel, renderPanelsRound, setPins, syncPanel, togglePin, wireNumbers, viewState, vs, wirePanelGrips, wirePanelSweeps } from './panel.js';
import { portPower, readTab } from './panels.js';
import { materialOptions, partAssumptions } from './plots.js';
import { cavityLater } from './panel-cavity.js';
import {
  hankel, ihankel, popFieldSeries, popGaussian, popLeg, popPower, popRadii, popStats, popSurface, popW, qdht,
  setBAB_N
} from '../engines/field.js';
import { cavEventABCD, cavModes, cavRunCache, cavSolved, findCavities, laserState } from '../engines/cavity.js';
import { vfPupil } from '../engines/vector-focus.js';
import { popScreen } from '../engines/phase-screen.js';
import { field2Vector, interp2, popGaussAxes, popGaussian2, popLeg2, popStats2, popSurface2 } from '../engines/field2d.js';
import {
  popGroupCut, popGroups, popKeyOf, popPerFor, popRun, popRunCard, popSliceCache, popSources, popStepCache, segW,
  popState, runSaid
} from '../engines/beam-tree.js';
import { cardApart, cardProof, cardRun, cardSays, cardTrust, setCardHurt } from '../engines/field-card.js';
import { fieldGpuInfo, fieldGpuStart, gpuBegin, gpuDown, gpuEnd, gpuLaunch, setGpuLinePasses } from '../engines/field-gpu.js';
import { closeupInfoAt, fieldAlongLine, fieldAtPoint, volData, volDisp } from '../engines/volume.js';
import { HEAVY_MS, clipNote, fieldCost, fieldLast, popNote, popShown } from './heavy.js';
import { popScreenPrep } from '../engines/diffraction.js';
import { aberCache, aberrations, liveScreens, popScreenCache, trapOf } from '../engines/pd-cavity.js';
import { pulseReport } from '../engines/pulse.js';
import { lightMs, trapReport } from '../engines/screen-stats.js';
import {
  addElement, alignEls, changed, clipOf, fitView, markUnsaved, unsaved, measureLabels, measureOpl, measureSnap, pasteClip, rotateEls,
  toast, updateUndoButtons, wireActions
} from './actions.js';
import { addBench, adoptBench, renderBenchTabs, switchTab, undo, redo, checkpoint, selectEl } from './tabs.js';
import { layoutSvg, recordLayout } from '../io/layout.js';
import { AI_ANGLE, AI_FIELDS, AI_WHAT, aiFieldsOf, aiGuideText, docsParams } from '../io/guide.js';
import {
  b64u, embedMode, openShareHash, openShortLink, readShareHash, shareData, shareHash, shortUrl, showShare, uiState,
  unb64u, wireShare
} from '../io/share.js';
import { openProjectData, parseProjectText, wireOpen } from '../io/open.js';
import { wireOpticFiles } from '../io/optic-files.js';
import { parseZmx, zmxToElement, readZmxFile } from '../io/zmx-import.js';
import { zmxAssembly, zmxPart } from '../io/zmx-export.js';
import { cadSTEP, cadSTL } from '../io/cad-export.js';
import { asmMembers, asmPrescription, assemblies } from '../core/assembly.js';
import { lensSystem, pupilRings, spotOf, traceRay } from '../engines/lens-engine.js';
import { ghostPrescription } from '../engines/lens-ghost.js';
import { meritReport, optProblem } from '../engines/lens-opt.js';
import { makeAssembly, newLensDesign, splitAssembly } from './assembly.js';
import { PALETTES, exp, expOn, followExperimental, palettesOn, setExperimental, stlElement } from './experimental.js';
import { EXPERIMENTAL, EXP_KEY, EXP_PICKS } from '../../../shared/core/exp-list.js';
import { stepElements, wireStep } from '../io/step.js';
import { stepImportBytes } from '../../../shared/io/step-reader.js';
import { wireCommands } from './commands.js';
import { wireRecent } from '../io/recent.js';
import { wirePicker } from './picker.js';
import { wireSecondPress } from './second-press.js';
import { wireRail } from './rail.js';
import { normPack, packAssess, packFromSelection, packPut, packRemove, packTrustOf, placePackPart, wirePacks } from '../io/packs.js';
import { packTrustLabel } from '../core/packsig.js';
import { accountLoaded, accountsOn, proLink, whenAccount, wireAccount } from '../../../shared/io/account.js';
import { returnNudge, wireNudges } from '../io/nudges.js';
import { openCloudBench, openSpace, saver, wireCloud } from '../io/cloud.js';
import { benchOpened, benchOpening } from './opening.js';
import {
  designContent, modePage, opticFollow, opticHash, opticOffers, opticPageSetup, opticShow, placeDesign,
  placeDesignFile, setOpticTabs, wireOptic
} from '../io/designs.js';
import { setQuoting, wireCart } from '../io/order.js';
import { APP_VERSION, EXAMPLES, wireNews } from './news.js';
import { firstVisit, hideWelcome, openWelcome, welcomeGone } from './welcome.js';
import { wireGuidedLabs } from './guided-labs.js';
import { scriptCalls } from './script-calls.js';
import { runScript, scriptRunning, stopScript, wireScripts } from './scripts.js';
import { exportData, exportEverything, plotsData, wireDataExport } from '../io/data-export.js';
import { wireFigure, renderFrame } from '../io/figure.js';
import { wireVideo } from '../io/video.js';
import { wireTasters } from '../io/tasters.js';
import { gatherData } from '../engines/data-export.js';
import { endTour, nameInput, openDemo, startNewBench, startTour, tour, TOURS, tourTick, updateEmpty, wireTours } from './tours.js';
import { wireMenus } from './menus.js';
import { sweepPressed, wireSweepsWindow } from './sweeps-window.js';
import { modAsk, modLoad, modPrepare, modReset, wireMods } from '../io/mods.js';
import { FW, TW, WORKERS_OK, fieldWorker, fwBusy, fwWaiting, fwDrop, fwFieldsDrop, fwJobs, figWaits, fwGiveUp, fwMismatch, fwProject, fwRequest, newAppWorker, midDrag } from '../page/workers.js';
import { LIN_STATS, scatKept, scatterCached, scatterPlain, scatterPrep } from '../engines/scatter.js';
import { setCavDegenCheck } from '../engines/scatter-cavity.js';
import { scatActivity, scatWork, scatterAsk, wireScatter } from './scatter.js';
import { drawingSvgText, drawingsPdfBlob, lensDrawings } from './lens-drawing.js';
import { partFiles } from './lens-make.js';
import { reportPdfBlob } from './lens-report.js';
import { rfReportPdfBlob, rfReportRecs } from './rf-report.js';
import { closeLensDesign, lensDesignOpen, lensOptState, lensTolRun, openLensDesign, optStart } from './lens-workspace.js';
import { closeRfDesign, newRfDesign } from './rf-workspace.js';
import { closeCoatDesign, coatDesignOpen, openCoatDesign, wireCoatDesign } from './coat-workspace.js';
import { benchCoats, designInFilm, filmDocOn, filmFolder, filmStale, updateFilms, wireFilmCoats } from '../io/film-coats.js';
import { designFigures, designPrescription } from '../engines/lens-design.js';
import { anaSystems, footprints, huygensPsf, mtfAnalysis, psfAnalysis, relIllum, spotDiagram } from '../engines/lens-analysis.js';
import { besselJ01, besselZerosJ0 } from '../core/special.js';
import { goal, usageDrawn, usageStart, wireUsage } from '../../../shared/io/usage.js';
import { fromIgTag, srcTag } from '../../../shared/core/src-tag.js';
import { phosphorRead } from './phosphor.js';
import { fieldWasmStart } from '../engines/field-wasm.js';
import { exerciseLeave, exerciseOn, exerciseOptimise, exerciseSync, exerciseTick, startExercise, wireChallenge } from './challenge.js';
import { CHALLENGES, EXERCISES, exerciseArrival, exerciseById } from '../core/exercises.js';
import { fieldCardLast, fieldCardMode, setFieldOn, wireFieldCard } from './field-card.js';
import { installHooks } from '../../../shared/core/app-hooks.js';
import { EMBED, TEST_MODE } from '../../../shared/core/runtime.js';
import { USAGE_CLICKS } from '../io/usage-clicks.js';

/* Recording mode (J.kiosk, ?kiosk): the busy banner, the side panel, the notes (welcome, empty bench,
   sign-in), toasts, the minimap and the coordinates hidden, nothing selected; opts.all hides the parts rail and the
   bench tabs too. The bench fills what is left. */
function kioskSet(on, opts) {
  const r = document.documentElement;
  r.classList.toggle('rt-kiosk', !!on);
  r.classList.toggle('rt-kiosk-all', !!(on && opts && opts.all));
  if (on) { selectOne(null); renderPanel(); }
  setTimeout(() => { resize(); requestRender(); }, 0);
}


// every module's page wiring, in the page's order (the modules declare; this is where the page is put together)
/* the engines reach the page through these, and nowhere else */
installHooks({
  requestRender, renderPanel, renderPanelsRound, syncPanel, showActivityNow, cavityLater, toast,
  benchStyleShown: () => requestAnimationFrame(() => benchStyleShown()),
  view3dReset: () => { try { V3D.reset(); } catch (e) { /* not set up yet */ } },
  readTab, playing: () => playing.size > 0, byHand: () => midDrag(), sweepJob: () => sweepJob, fieldHeld, scatHeld: scatLayerHeld, frames: () => fieldFrames,
  figWaits, fieldWorker, fwRequest, fwDrop, accuracySet: fwFieldsDrop, fwMismatch, fwGiveUp, modAsk, scatterAsk,
  cavExperimental: () => TEST_MODE || exp('cavx'),
});
wirePanelGrips(); wirePanelSweeps(sweepPressed);
wireTyped(); wireSecondPress(); wireBoxes(); wireBoxFiles(); wireRender(); wireDrives(); wireScatter(); wirePointer(); wireActions(); wireShare(); wireOpen(); wireOpticFiles(); wirePicker(); wireRail(); wireMotion(); wirePacks(); wireNudges(); wireAccount(); wireCloud(); wireNews(); wireScripts(); wireDataExport(); wireFigure(); wireVideo(); wireTasters(); wireTours(); wireMenus(); wireNumbers(); wireSweepsWindow(); wireCoatDesign(); wireFilmCoats(); wireOptic(); wireMods(); wireView3d(); wireMate3d(); wireCart(); wireUsage(USAGE_CLICKS, 'jekray'); wireChallenge(); wireStep(); installHooks({ partHeadline, vecLightLayer: () => lightLayer }); wireCommands(); wireRecent(); wireAutosave(); wireFieldCard(); fieldWasmStart();

if (!TEST_MODE) setInterval(updateActivity, 150);

opticPageSetup();
if (PAGE_MODE === 'ray' && !EMBED) wireGuidedLabs();
else for (const el of document.querySelectorAll('#openGuidedLabs,#makeGuidedLab')) el.hidden = true;
// the experimental features follow the switch set in JEKsuite (another tab), as it changes
if (!TEST_MODE) window.addEventListener('storage', e => { if (e.key === EXP_KEY || e.key === EXP_PICKS) followExperimental(); });

/* Start-up: restore the last session in this browser, or show a demo bench */
(function init() {
  let restored = false, again = true;
  // a later visit, or a reload in this session (a tab's own store survives a reload and a sign-in's round trip)
  try { again = !!sessionStorage.getItem('jek-visit'); sessionStorage.setItem('jek-visit', '1'); } catch (err) { /* not told apart: taken as a reload */ }
  const arrived = location.hash + '&' + location.search;
  // from an Instagram post (a tag starting "ig" on its link, any of them, or Instagram as the referrer): the Michelson
  // example, as #demo=michelson opens it, its moving mirror's sweep playing; read before io/usage.js takes the tag off
  const ig = !TEST_MODE && !EMBED && fromIgTag(srcTag(location.search, document.referrer));
  // ?ex=<id>: the visit starts in that exercise (ui/challenge.js)
  const exArr = TEST_MODE || EMBED ? null : exerciseArrival(location.search);
  try {
    const raw = TEST_MODE || EMBED ? null : keeper.begin((location.hash.match(/^#cloud=([A-Za-z0-9_-]+)(?::\w+)?$/) || [])[1]);
    if (raw) { const kept = JSON.parse(raw); loadProject(kept); restored = true; sweepsCarry([], kept.swept); if (kept.unsaved && !(cloud && !cloud.dirty)) markUnsaved(true); }
  } catch (err) { setProject(null); }
  const shared = !TEST_MODE && location.hash.match(/^#p=([zjq][A-Za-z0-9_-]+)/), short = !TEST_MODE && location.hash.match(/^#s=([A-Za-z2-7]{10})$/);
  // a share link or a cloud bench being opened: an empty bench and a loading bar while it is fetched, never the bench
  // kept here nor the example (ui/opening.js; what was here comes back if it cannot be opened)
  const cloudArriving = !TEST_MODE && !EMBED && /^#cloud=[A-Za-z0-9_-]+/.test(location.hash);
  const blankFirst = !!(shared || short || cloudArriving);
  if (!project) demoProject();
  // a designer or JEKrf with nothing kept: no example bench, an empty one (a designer's new design: opticShow, below)
  if (PAGE_MODE !== 'ray' && !restored && !blankFirst) { project.elements = []; project.suppressed = []; project.parked = []; project.fibres = []; project.assemblies = []; project.name = DESIGNER ? (PAGE_MODE === 'rfd' ? 'New design' : 'Untitled design') : 'Untitled bench'; }
  nameInput.value = project.name;
  if (blankFirst) benchOpening(shared || short ? 'Opening the shared bench\u2026' : 'Opening the bench\u2026', !restored);
  renderBenchTabs();
  if (EMBED) embedMode();
  if (shared || short) {
    if (!EMBED) window.history.replaceState(null, '', location.pathname + PAGE_QUERY);
    // (the link could not be opened: the example after all, rather than an empty bench)
    Promise.resolve(short ? openShortLink(short[1]) : openShareHash(shared[1])).finally(benchOpened);
  }
  else if (exArr) {
    if (/[?&]ex=/.test(location.search)) { const u = new URL(location.href); u.searchParams.delete('ex'); window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash); }
    setTimeout(() => startExercise(exArr.id, exArr.from), 300);
  }
  else if (ig) {
    // (an example named in the link as well gives way to it: every Instagram link opens the Michelson)
    if (/[#?&]demo=/.test(location.hash) && !EMBED) window.history.replaceState(null, '', location.pathname + location.search);
    goal('landing');
    setTimeout(() => openDemo('michelson').then(() => playAll()), 300);
  }
  // (an address that asks for something, a cloud bench, a new bench or an example, gets that and no welcome)
  else if (!restored && PAGE_MODE === 'ray' && !TEST_MODE && !EMBED && !location.hash && !/[?&](demo=|tour=|examples|pro\b|ex=)/.test(location.search) && firstVisit()) openWelcome();
  // the 3D view, open as the page was reloaded (or left to sign in), is open again from the same camera. Written only as the
  // page goes, and in this tab's own store: a page that failed in 3D, and another visit, start in 2D
  if (!TEST_MODE && !EMBED && !DESIGNER) {
    const KEY = appStoreKey('jek-3d-open');
    try {
      const was = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY);
      if (was && restored && !blankFirst && !exArr && !ig && !/[#?&]demo=/.test(arrived)) V3D.open(JSON.parse(was).cam);
    } catch (err) { /* in 2D */ }
    window.addEventListener('pagehide', () => { try { const c = V3D.active() && V3D.api.camera(); if (c) sessionStorage.setItem(KEY, JSON.stringify({ cam: { p: c.p, t: c.t } })); else sessionStorage.removeItem(KEY); } catch (err) { /* in 2D next time */ } });
  }
  // the Optics designer: its design open, the page its workspace; a bench: its designs in the cloud that moved on, offered
  if (DESIGNER) opticShow();
  else if (restored && accountsOn()) whenAccount(() => setTimeout(opticOffers, 2500));
  if (!TEST_MODE && !EMBED) { reloadSaid(restored && !blankFirst); wireReloadSaid(); }
  // restored on a later visit, signed out: what keeping it here alone means, once the account is known
  if (restored && accountsOn()) Promise.resolve(accountLoaded).then(() => setTimeout(() => returnNudge(again, arrived), 1500));
  usageStart(shared || short ? 'share' : /[#?&]demo=/.test(location.hash + '&' + location.search) ? 'example' : restored ? 'restored' : 'fresh');
  // the bench drawn: the next frame after this one (the load's time, and the funnel's 'land')
  requestAnimationFrame(() => requestAnimationFrame(usageDrawn));
  document.getElementById('stageLoading')?.remove();
  // the exercises solved, from the account once it is known (and this browser's, sent to it)
  whenAccount(exerciseSync);
  renderPanel();
  updateUndoButtons();
  updateSweepButtons();
  resize();

  // Hook for the regression suite. Reading only; it drives a throwaway copy of
  // the page in an iframe, in test mode, so nothing here touches saved work.
  window.JEKray = {
    view3d: V3D.api,
    mates: MATE3D_API,
    // the boxes (ui/boxes.js, io/box-files.js): the bench's records, as drawn, and what the tests drive
    boxes: { list: () => project.boxes || [], frames: () => hooks.boxFrames(), hit: (x, y) => hooks.boxHit(x, y), edited: () => hooks.boxChanged(), group: name => (hooks.boxGroup(scriptCalls().byName(name)) || []).map(e => e.name), hidden: name => hooks.boxHidden(scriptCalls().byName(name)), menu: (names, at) => hooks.boxMenu(names && names.map(n => scriptCalls().byName(n)), at).filter(r => r && r.label).map(r => r.label), ...boxTestKit },
    ...scriptCalls(),        // the calls a script is given (ui/script-calls.js), as the script worker has them too
    // on the page, a change made by J.set or J.setFibre is drawn, and its panel follows
    set(name, props) { const el = scriptCalls().set.call(this, name, props); renderPanel(); requestRender(); return el; },
    setFibre(which, props) { const F = scriptCalls().setFibre.call(this, which, props); renderPanel(); requestRender(); return F; },
    // the view, without loading the bench again: { cx, cy, scale } (scale in screen pixels a mm), any of them
    setView(v) { const W0 = V(); for (const k of ['cx', 'cy', 'scale']) if (v && isFinite(v[k])) W0[k] = k === 'scale' ? Math.max(1e-3, +v[k]) : +v[k]; requestRender(); return Object.assign({}, W0); },
    // recording: the page's notes, panels and banners out of the way (opts.all: the parts rail and the tabs too); kiosk(false) back
    kiosk(on, opts) { kioskSet(on, opts); return !!on; },
    // one frame at a size of its own: { width, height, view: { cx, cy, scale }, labels }: a PNG data URL (a Promise)
    renderPNG(o) { return renderFrame(o); },
    // (another bench in place of a cloud bench's: no longer that bench's, as File › Open, so it is never saved over it)
    load(data) { takeTyped(); const left = cloud && !cloudOpening ? [JSON.stringify(benchToSave()), project.name] : null; drivesRest(); loadProject(data); if (left) saver.leave(...left); forgetTabsLeft(); panelsAsked(); welcomeGone(); nameInput.value = project.name; selectOne(null); setHistory([]); setFuture([]); renderBenchTabs(); renderPanel(); traceScene(); updateSweepButtons(); scheduleSave(); requestRender(); },   // (as a bench opened by hand: the Sweeps menu knows its sweeps, and it is kept for a reload)
    // sweeps: play one (resolving once any rendering of its field is done), pause them all, and
    // how many of the rendered steps, at the rates the sweeps have now, find their field ready
    sweepPlay(name, path) { play(this.byName(name), path); return new Promise(r => { const w = () => sweepJob ? setTimeout(w, 20) : r(playing.size); w(); }); },
    sweepPause() { pauseAll(); },
    // (tests) the bench as it would be saved now: this browser's autosave, a file and the cloud's, a share link
    savedNow() { return { autosave: JSON.parse(autosaveText()), file: JSON.parse(JSON.stringify(benchToSave())), link: JSON.parse(JSON.stringify(shareData())) }; },
    // (tests) what the particles' scattering has worked out, combined and kept so far; and what the two activity bars say now
    scatStats() { return Object.assign({ kept: scatKept.size }, LIN_STATS); },
    // (tests) the answer a particle's light on the bench is launched from now, as the trace has it: { axis, key } or null
    scatShown(name) { traceScene(); const el = this.byName(name), S = el && scatterCached(el); return S ? { axis: S.axis, Psca: S.Psca } : null; },
    fieldJobs: () => fwJobs(),
    // (still bodies put down as pictures, and drawn; true: none kept, counted from none)
    keptViews: anew => { if (anew) keptForget(); return { ...keptDrawn }; },
    activity() { const a = activityNow(), s = scatActivity(); return { bench: a && a.text, scat: s && s.text, scatFrac: s ? s.frac : null }; },
    // (tests) a sweep's long render held: the limit lowered (none: put back), and whether it holds now with the frames drawn so far; the bars as drawn
    sweepHoldLimit(s) { setSweepHoldLimit(s); },
    // (the tests) a sweep's preview pass: how it stands, and the least full render it is made for (ms; false: none)
    sweepPreview(ms) { if (ms !== undefined) setSweepPreview(ms); return { preview: !!(fieldRendered && fieldRendered.preview), pending: !!(fieldRendered && fieldRendered.pending), job: sweepJob ? sweepJob.preview || '' : null, kept: sweepJob && sweepJob.kept ? sweepJob.kept() : null, began: sweepJob ? sweepJob.t0 : null, marked: [...fieldFrames.bench.values()].filter(v => v && v.preview).length + [...fieldFrames.screens.values()].filter(v => v && v.preview).length }; },
    bodiesMade() { return bodiesMade; },
    sweepHold() { return { holding: sweepHolding(), drawn: drawCount }; },
    // (tests) a sweep's layers: the field held (rendering beside the play) or drawn on the bench in the last frame, and
    // a particle's scattered light held or launched in the trace on show; frames drawn so far, and the steps a cycle of what plays
    layers() { const P = (lastTrace.scat && lastTrace.scat.parts) || {}, st = Object.values(P).map(R => R.state);
      return { rendering: !!sweepJob, fieldHeld: fieldHeld(), fieldDrawn: popShown.key !== null, scatHeld: scatLayerHeld(), scat: st, drawn: drawCount, playing: playing.size, steps: [...playing.values()].map(p => { const e = getEl(p.id); return playStepsOf(e && e.sweeps && e.sweeps[p.path]); })[0], traced: TRACES.run && [TRACES.run.in.size, TRACES.run.n], cold: !!TRACES.run && TRACES.run.cold, tracedHere: TRACES.here }; },
    // (tests) how slow a trace is (ms) for a sweep's steps to be traced by the workers, and to be left to them from the first
    tracesAhead(min, max) { TRACES.min = min; TRACES.max = max; },
    // (tests) the shelved quotes for RF lenses, on or off (io/order.js)
    quoting: on => setQuoting(on),
    // (tests) a sweep's traces kept while it plays, as off the tests they are (TEST_MODE keeps none unless asked)
    /* (tests) the steps between of a cycle that plays (ui/finer.js): how many cycles were made finer, and how far the one under way is; false: none are made */
    finer(on) { if (on !== undefined) FINER.off = !on; return { done: FINER.done, reads: { done: AHEAD.done, run: AHEAD.run ? { i: AHEAD.run.i, of: AHEAD.run.of } : null }, run: FINER.run ? { n: FINER.run.n, i: FINER.run.i, of: FINER.run.of } : null, steps: playing.size ? (fieldRendered ? fieldRendered.n : 0) : driveSteps() }; },
    traceStoreTest(on) { setTraceStoreTest(on); },
    // (tests) the sweeps' one store (engines/sweep-store.js): what it holds, and every kept step against working it out again
    stepInfo() { return stepInfo(); },
    // (tests) whether the workers are still in use: one that failed is given up on, and the page does its work from then on
    workersOk() { return { field: !FW.failed, render: !SW.failed, scatter: !scatWork.failed, trace: !TW.failed }; },
    sweepAudit(opts) { return sweepAudit(opts); },
    // (tests) the work done so far, counted: parts written out for the trace's key, openings worked out, what one look took
    // again as it was and what it had to make, the bench traced at its drives' means, traces, pictures. check: every answer
    // a look keeps is worked out afresh too, and those that were not the same are named (wrong)
    work(check) {
      if (check !== undefined) { LOOK.check = !!check; LOOK.wrong.length = 0; }
      return { cuts: keyCuts, openings: openWorked, again: LOOK.hits, made: LOOK.made, wrong: LOOK.wrong.slice(), means: MEAN.traced, traces: traceCount, pictures: drawCount, steps: stepsTaken, keyRight: keyRight() };
    },
    // (tests) the value a sweep is at on step i of n of its cycle
    sweepStepValue(name, path, i, n) { const sw = this.byName(name).sweeps[path]; return stepValue(sw, i, n, 1 / sw.freq); },
    // (tests) a sweep's settings changed as its panel changes them: { steps, min, max, wave, phase, freq }
    sweepSet(name, path, o) { const el = this.byName(name), sw = el.sweeps[path]; for (const [k, v] of Object.entries(o)) { if (v === null) delete sw[k]; else sw[k] = v; } for (const k of Object.keys(o)) sweepEdited(el, path, k); changed(false); },
    activityBars() { return activityBars(); },
    // the diffracted field as the 3D view takes it, worked out here: per segment its cuts along it, their reach and the irradiance on the axis (W/cm²)
    vol3d() { traceScene(); const srcs = popSources(); if (!srcs.length) return null; const t0 = performance.now(), R = popRun(shownBeams(), srcs, {}), t1 = performance.now(), V = volData(R.segs, project.tab, null); self.__volMs = [t1 - t0, performance.now() - t1];
      return { peak: V.peak * 100, disp: volDisp(V) * 100, rgb: new Set(V.segs.map(v => (v.rgb || []).map(c => c.toFixed(2)).join())).size, segs: V.segs.map(v => ({ i: v.i, two: v.two, coh: v.coh, ta: v.ta, tb: v.tb, o: v.o, e: v.e, ts: Array.from(v.ts), rmax: Array.from(v.rmax), peak: v.peak * 100,
        axis: Array.from(v.ts, (t, j) => 100 * (v.two ? v.I[(j * v.M + (v.M >> 1)) * v.M + (v.M >> 1)] : v.I[j * v.M])) })) }; },
    // part packs: checked as installing would ({ pack, notes } or { error }), installed without asking, listed, placed, removed, made
    packCheck(raw) { try { const r = normPack(JSON.parse(JSON.stringify(raw))); return { pack: r.pack, notes: r.notes }; } catch (err) { return { error: err.message }; } },
    // (a script on the page installs only what the dialog would: a module verified; the tests take any)
    async packInstall(raw) {
      const { pack, notes } = normPack(JSON.parse(JSON.stringify(raw)));
      const d = await packAssess(raw, pack);
      if (!TEST_MODE && !d.ok) throw new Error(d.why);
      pack.trust = d.trust; if (raw.sig) pack.sig = raw.sig; if (pack.code) pack.signed = JSON.parse(JSON.stringify(raw));
      if (pack.code) await modPrepare(pack, notes); await packPut(pack); return pack.id;
    },
    // what installing would make of it: { ok, code, why, notes, update, trust, label } (in the tests, the API not asked:
    // status stands in for its answer, as GET /v1/packs/status gives it)
    async packAssess(raw, status) { const { pack } = normPack(JSON.parse(JSON.stringify(raw))); const d = await packAssess(raw, pack, status); return Object.assign({}, d, { label: packTrustLabel(d.trust, pack.author).text }); },
    packTrust: id => { const p = PACKS.list.find(q => q.id === id); return p ? packTrustOf(p) : null; },
    packs: () => PACKS.list.map(p => ({ id: p.id, name: p.name, parts: p.parts.map(P => P.name), glasses: p.glasses.map(g => g.glass) })),
    packPlace(id, i) { placePackPart(PACKS.list.find(p => p.id === id), i); return selection().map(e => e.name); },
    packRemove: id => packRemove(id),
    packMake(meta, names) { if (names) setSelection(names.map(n => this.byName(n))); return packFromSelection(meta || { id: 'test.pack', name: 'Test' }); },
    materialOptions: el => materialOptions(el.materials ? el.materials[0] : { glass: 'N-BK7' }, el.type === 'lens' && !!el.mmw),
    // the rendered frames kept: how many, and whether a screen's field as the bench is now is among them
    framesInfo(name) { const el = name && this.byName(name), J = el && popScreenPrep(el); return { live: liveScreens, shown: fieldReadouts().map(e => e.name), bench: fieldFrames.bench.size, screens: fieldFrames.screens.size, has: J ? fieldFrames.screens.has(J.key) : null, key: J ? J.key.length + ':' + J.key.slice(0, 120) : null, keys: [...fieldFrames.screens.keys()].slice(0, 3).map(k => k.length + ':' + k.slice(0, 120)), full: J ? J.key : null, all: [...fieldFrames.screens.keys()] }; },
    // (tests) the rendered frames' budget lowered (none: put back), every frame dropped first if asked, and what they take now: { bytes, frames, benchBytes, kept } (kept: the
    // steps a render too large for the budget kept, or null when it kept every one)
    frameBudget(b, clear) { if (b !== undefined) setFrameBudget(b); if (clear) for (const m of Object.values(fieldFrames)) m.clear(); return { bytes: framesBytes(), frames: fieldFrames.bench.size, benchBytes: [...fieldFrames.bench.values()].reduce((a, f) => a + frameBytes(f), 0), kept: fieldRendered && fieldRendered.done ? fieldRendered.done.size : null }; },
    renderedSteps() {
      const P = renderedPeriod();
      if (!P) return -1;
      const list = [...playing.values()].map(p => [getEl(p.id), p.path]), saved = list.map(([e, p]) => getPath(e, p)), n = fieldRendered.n;
      let found = 0;
      for (let i = 0; i < n; i++) {
        putStep(list, i, n, P);
        traceScene();
        if (fieldFrames.bench.has(popKeyOf(shownBeams(), popSources()))) found++;
      }
      list.forEach(([e, p], k) => setParam(e, p, saved[k])); traceScene();
      return found / n;
    },
    // light by its power: how strongly each source's light is drawn on this tab, 0 to 1 (its brightest ray or beam), or
    // null with the setting off
    powerShown(beams) {
      const top = byPowerOn() ? powerTop(lastTrace, project.tab) : 0;
      if (!top) return null;
      const otherHalf = otherHalves();
      // (or each beam segment's, where it starts: { x0, y0, f })
      if (beams) return (lastTrace.beams || []).filter(b => b.bench === project.tab && !b.fan && !otherHalf(b)).map(b => ({ x0: b.x0, y0: b.y0, f: powerFade(beamPowerShare(b, lastTrace, top)) }));
      const out = {}, tops = rayTops(lastTrace.rays, project.tab), put = (id, f) => { out[id] = Math.max(out[id] || 0, f); };
      for (const r of lastTrace.rays) if (r.bench === project.tab) put(r.src, powerFade(rayPowerShare(r, lastTrace, top, tops)));
      for (const b of lastTrace.beams || []) if (b.bench === project.tab && !b.fan && !otherHalf(b)) put(b.src, powerFade(beamPowerShare(b, lastTrace, top)));
      return out;
    },
    /* how strongly this tab's rays are drawn for their number (1 full; many rays are each drawn fainter), and the
       straight legs counted */
    rayDensity() { let legs = 0; for (const r of lastTrace.rays) if (r.bench === project.tab) legs += rayLegs(r) + 1; return { legs, density: rayDensity(legs) }; },
    traceInfo() { return { ms: lastTraceMs, light: lightMs(), current: lastTraceKey === traceKeyNow(), rays: lastTrace.rays.length, count: traceCount, taken: traceTaken, background: TW.n, stored: traceStore.size, restored: traceStoreHits }; },
    // fibres: join two ports by element name and port number; what a fibre photodiode reads
    connect(a, pa, b, pb, len, loss) { project.fibres = project.fibres || []; project.fibres.push({ id: uid(), a: [this.byName(a).id, pa], b: [this.byName(b).id, pb], len: len ?? 1, loss: loss ?? 0 }); traceScene(); },
    // (tests) the names drawn on the 2D bench as last drawn: each one's box, css px
    nameBoxes: () => Object.fromEntries([...labelBoxes].map(([id, b]) => [getEl(id).name, { x: b.x, y: b.y, w: b.w, h: b.h }])),
    elScreen(name) { const el = this.byName(name); return [sx(el.x), sy(el.y)]; },
    baseHandleScreen(name) { const B = baseHandlePos(this.byName(name)); return B ? [B.x, B.y] : null; },
    handleScreen(name) { const q = handlePos(this.byName(name)); return Array.isArray(q) ? q : [q.x, q.y]; },
    portScreen(id, i) { const Q = portWorld(getEl(id), i); return [sx(Q.x), sy(Q.y)]; },
    fibrePoint(id, k, t) { const segs = fibreSegs(project.fibres.find(F => F.id === id)); return toScr(bez(segs[k], t)); },
    fibreRoute(id) { return fibreSegs(project.fibres.find(F => F.id === id)); },
    fibreMid(id) { const segs = fibreSegs(project.fibres.find(F => F.id === id)); return toScr(bez(segs[Math.floor((segs.length - 1) / 2)], segs.length % 2 ? 0.5 : 1)); },
    // the Gaussian beams' field arriving at a point on a part's face (u across, v up), summed: [s re, s im, p re, p im]
    arrivalE(name, u, v) { const e = [0, 0, 0, 0]; for (const A of faceArrivals(this.byName(name))) { const f = arrivalField(A, u, v); for (let k = 0; k < 4; k++) e[k] += f[k]; } return e; },
    arrivalsInfo(name) { return faceArrivals(this.byName(name)).map(A => ({ twisted: !!(A.QM && A.QM.twisted), th: A.QM ? A.QM.th : null, comps: A.comps || null, general: !!(A.Q || A.QM), psi: A.QM ? A.QM.psi : null, Q: A.QM ? A.QM.Q : A.Q || null, qx: A.qx, v0: A.v0, vs: A.vs, ldx: A.ldx, u0: A.u0 })); },
    // a beam segment's event's ray matrices (in and out of the plane, and the full 4x4 when it turns the axes)
    eventABCD(i) { const b = lastTrace.beams[i]; return b && b.ev ? cavEventABCD(b.ev, b.nm * 1e-6) : null; },
    /* a spectrometer's reading: the peak and its width (nm), the resolution, the power through its entrance (mW) and its share, counts, SNR */
    spectrometer(name) { const r = specReading(this.byName(name)); return { peak: r.peak, fwhm: r.fwhm, resolution: r.R, mw: r.mw, share: r.share, counts: r.counts, saturated: r.sat, snr: r.snr, lines: r.lines.map(L => ({ nm: L.nm, mw: L.mw })) }; },
    hornModes(kind) { const M = hornComps(kind); return { n: M.comps.length, gauss: M.gauss, carried: M.carried, co: M.co, cross: M.cross, m2: M.m2 }; },
    // the closed form, to check the bench's against: the traced Gaussian beam leaving a graded-index
    // lens, cut at its rim and weakened by its design's loss
    lensAntennaClosed(name) {
      traceScene(); const el = this.byName(name);
      let best = null;
      for (const b of lastTrace.beams || []) { const s = b.ev && b.ev.surf; if (s && s.el && s.el.id === el.id && b.nm > 1e5 && b.qi > 0 && b.n <= 1.0001 && (!best || b.w > best.w)) best = b; }
      if (!best || !el.grin) return null;
      const B = beamAt(best.qr, best.qi, best.n, best.nm), D = grinDesign(normGrin(el.grin), el.length);
      const A = lensAntenna({ w: B.w, R: B.R, a: el.length / 2, lam: best.nm * 1e-6, T: r => { const L = D.lossDb(r); return 10 ** (-(L.abs + L.refl) / 10); } });
      return { Gdbi: A.Gdbi, Ddbi: A.Ddbi, hpbw: A.hpbw, eta: A.eta };
    },
    lensSteer(name, scan) {
      traceScene(); const el = this.byName(name), A = antennaNow(el, 'ant'), R = antennaNow(el, 'ref');
      return A && { feed: A.feed, beam: A.beam, G: A.Gdbi, ref: R && R.G, lobe: A.lobe, scan: scan ? antennaNow(el, 'scan') : null };
    },
    lensTolerance(name) { traceScene(); return JSON.parse(JSON.stringify(antennaNow(this.byName(name), 'tol'))); },
    hornPattern(name) { const el = this.byName(name), P = hornPattern(el.mmw.kind, el.mmw.a, el.mmw.L, hornLam(el)); return { dir: P.dir, hpbw: P.hpbw, lobes: P.lobes, xpol: P.xpol }; },
    pdSignal(name) { const S = pdSignal(this.byName(name)); return JSON.parse(JSON.stringify(S)); },
    fibrePd(name) { return pdNetMw(this.byName(name)); },
    portPower(name, p) { return portPower(this.byName(name), p); },
    fibreNet() { const n = lastTrace.net; return n ? { keys: n.keys.map(k => k.gk), truncated: n.truncated, tips: [...n.tips.keys()].map(id => getEl(id).name), virtual: [...VSRC.values()].map(v => ({ id: v.id, power: v.power, lag: v.vLag, key: v.vKey })) } : null; },
    // (tests) the tabs' names, the part selected, and a paired part's partner (a link plane's, a feedthrough's)
    tabs() { return project.benches.map(b => b.name); },
    selectedName() { const e = selected(); return e ? e.name : null; },
    pairOf(name) { const a = this.byName(name); return project.elements.find(e => e !== a && e.type === a.type && e.kind === a.kind && e.pair === a.pair) || null; },
    showTab(name) { const b = project.benches.find(b2 => b2.name === name || b2.id === name); if (b) switchTab(b.id); return project.tab; },
    addTab() { addBench(); return project.tab; },
    // the field worker's state, and a screen's figures as the panels last got them
    worker() { return { on: !!FW.w, failed: FW.failed, busy: FW.busy ? FW.busy.kind : null, queued: FW.queue.map(j => j.kind), sent: FW.seq, all: fwBusy() }; },
    // a phosphor screen's glow now: its peak, the share of its face lit and where across it the glow is centred (mm)
    phosphor(name) { return phosphorRead(this.byName(name)); },
    // the bench drawn again on the next frame, as after any change made on the page
    redraw() { requestRender(); },
    /* a promise of the page having caught up with the bench: the trace is the bench's own, nothing is being worked out
       behind it (the rays, the field, a cavity, a particle's scattering, a 3D view being opened) and the bench and the
       readouts have been drawn since. true once so; false if ms (30 s unless given) go by first. For whoever drives the page and then reads or
       photographs it: after a change, `await J.settled()` */
    async settled(ms) {
      const t0 = performance.now(), limit = ms > 0 ? +ms : 30000, frame = () => new Promise(r => requestAnimationFrame(() => r()));
      const waiting = () => { const P = lastTrace.scat && lastTrace.scat.parts; return !!P && Object.values(P).some(q => q && (q.state === 'stale' || q.state === 'wait')); };
      // (calm for a third of a second, not a frame or two: the field picture, the finer rays and a cavity's solve are each
      // asked for a moment after the trace they follow, on timers of their own)
      for (let since = 0; performance.now() - t0 < limit;) {
        requestRender(); await frame(); await new Promise(r => setTimeout(r, 0));
        const calm = lastTraceKey === traceKeyNow() && !activityNow() && !fwBusy().length && !fwWaiting().length && !V3D.api.opening() && !TW.full && !scatWork.job && !waiting() && !popState.timer && !popState.job && !viewsWaiting();
        if (!calm) since = 0; else if (!since) since = performance.now(); else if (performance.now() - since >= 320) return true;
      }
      return false;
    },
    shownDiffraction(name) { const el = this.byName(name), c = el && popScreenCache.get(el.id); return c ? c.D : null; },
    shownCavity() { const [k, v] = [...cavSolved.entries()].pop() || []; return v && v.res ? { k, P: v.res.at(v.delta).P, Plock: v.res.Plock, delta: v.delta, dLock: v.res.dLock, others: (v.others || []).length, current: v.trace === lastTrace } : null; },
    // select an element by name, and optionally which tab of a screen's panel to show
    // (nothing named, select(null) or select(): the selection cleared, as Escape clears it)
    select(name, tab) { if (name === null || name === undefined) { selectOne(null); renderPanel(); requestRender(); return true; } const el = this.byName(name); if (!el) return false; if (tab) { vs(el).screenTab = tab; } traceScene(); selectOne(el.id); renderPanel(); requestRender(); return true; },
    // vapour cells: a line's transitions, and what a cell does at a frequency (Hz), with pumps { nu, I W/m^2 }
    atomLines: (atom, line) => atomLines(atom, line).map(a => ({ iso: a.iso, Fg: a.Fg, Fe: a.Fe, nu: a.nu, S: a.S, share: a.share, Isat: a.Isat, A: a.A })),
    cellAt(name, nu, pumps, q) { return cellResponse(this.byName(name), nu, pumps || null, q); },
    zeemanLines(atom, line, B) { return zeemanLines(atom, line, B).map(a => ({ iso: a.iso, Fg: a.Fg, q: a.q, nu: a.nu, S: a.S, share: a.share })); },
    zeemanStates(iso, level, B) { return zeemanStates(iso, level, B).map(z => ({ E: z.E, mF: z.mF })); },
    // the full model: light at nu going dir through the cell at (u, v), its own beam self { I, w, ly }, others { nu, I, w, ly, dir }
    cellField(name, nu, o) { const el = this.byName(name); o = o || {}; const others = (o.others || []).map(r => Object.assign({ w: Infinity, ly: 0, dir: [-1, 0] }, r));
      others.forEach(r => { if (isFinite(r.w) && o.profiles !== false) r.prof = cellProfile(el, r); });
      return evalPlan(cellPlan(el, nu, o.dir || [1, 0], o.self || null, others), o.u || 0, o.v || 0); },
    cellDensity(name) { return cellDensity(this.byName(name)); },
    lgComps: (p, l) => lgComps(p, l).map(c => c.slice()),
    trapAlpha, trapPhysics,
    sphereAlpha, gasDamping, waterViscosity,
    // a screen's atom trap, or a Particle part's trap (from its scattering run, as its Trap tab has it)
    trap(name) { const el = this.byName(name); if (el && el.type === 'particle') { const S = this.scatter(name); return S && S.trapRaw ? trapReport(el, S.trapRaw) : null; } const T = el && trapOf(el); return T ? trapReport(el, T) : null; },
    fibreSPM: (F, nm, len, P, Pavg, gdd) => { const r = fibreSPM(Object.assign({ loss: 0, disp: null, gamma: null, ftype: 'smf' }, F), nm, len, Object.assign({ pshape: 'sech2', rep: 80, gdd0: 0 }, P), Pavg, gdd || 0, null); return r && { N: r.N, steps: r.steps, B: r.B, broad: r.broad, peakIn: r.peakIn, half: r.half, d0: r.d0, dd: r.dd, re: Array.from(r.re), im: Array.from(r.im) }; },
    fibreGamma: (F, nm) => fibreGamma(F, nm),
    nlc(name) { const el = this.byName(name); return ((lastTrace.nlc) || []).filter(H => H.id === el.id).map(H => ({ P: H.P, nm: H.nm, q: H.q, r: H.r })); },
    nlcPeriod: (mat, nm, T) => nlcPeriod(mat, nm, T),
    bkH: (s, xi, mu) => bkH(s, xi, mu), bkBest: (xi, mu) => bkBest(xi, mu),
    nlcIndex: (mat, nm, T) => NLC[mat].n(nm * 1e-3, T),
    cellBeams(name) { traceScene(); const el = this.byName(name); return (lastTrace.cells || []).filter(c => c.id === el.id); },
    faddeeva,
    laser(cavName) { traceScene(); const c = findCavities().find(q => !cavName || q.name === cavName); const L = c && laserState(c); return L && { P: L.P, above: L.above, need: L.need, Gsat: L.Gsat, outs: (L.outs || []).map(o => ({ name: o.e.name, T: o.T, P: o.P })), best: L.best && { R: L.best.R, P: L.best.P }, lnPassive: L.lnPassive, w: L.G.map(g => g.w), Psat: L.G.map(g => g.Psat) }; },
    rayPaths() { traceScene(); return lastTrace.rays.map(r => Array.from(r.pts)); },
    pulseSpectrum(name) { traceScene(); const R = pulseReport(this.byName(name)); return R && { nm: R.nm, S: R.S, dur: R.dur, peak: R.peak }; },
    pulse(name) { traceScene(); const R = pulseReport(this.byName(name)); return R && JSON.parse(JSON.stringify({ ...R, t: undefined, I: undefined, nm: undefined, S: undefined, spectralPhase: undefined })); },
    index: refIndex,
    version: () => APP_VERSION,
    // experimental features: switch them on or off, and whether one is on
    palettesOn: () => palettesOn(),
    steerPlaying: () => drivesPlaying(), drives: () => ELEC.driveGroups().map(g => ({ id: g.id, f: g.f, to: g.to.map(d => [d.el.name, d.port, ELEC.driveLevel(d)]) })), drivePlay: () => drivesPlayAll(), drivePause: () => drivesPause(), driveBack: () => setView('steady'), timeView: (v, id) => setView(v, id), drawnBeams: () => shownLight().beams.map(b => ({ x0: b.x0, len: b.len, w: b.w })), timeNow: () => ({ view: benchView(), rate: CLOCK.rate, held: drivesHeld(), at: viewTime(), all: ELEC.driveAll().map(g => [g.id, g.f]) }), tracedMw: name => sourceMw(project.elements.find(q => q.name === name)), steerPose: name => { const e = project.elements.find(q => q.name === name); return e ? ELEC.steerPose(e) : null; },
    // mods: wait until every result asked for has come (traced again after each), and how they stand
    async modsSettle() { for (let i = 0; i < 30; i++) { setLastTraceKey(null); traceScene(); if (!MODS.waiting.size) break; await Promise.allSettled([...MODS.waiting.values()]); } setLastTraceKey(null); traceScene(); },
    modsInfo: () => ({ packs: [...MODS.packs.keys()], failed: Object.fromEntries(MODS.failed), waiting: MODS.waiting.size, rev: MODS.rev, frame: !!MODS.frame, loaded: [...MODS.loaded.keys()] }),
    modTimeout(ms) { MODS.timeout = ms || 0; },
    modStatus(name) { return modStatus(this.byName(name)); },
    // y is along the screen's own face (its sign follows the way the screen faces); bx, by where on the bench
    beams: () => lastTrace.beams,
    segPlanes: i => segPlanes(lastTrace.beams, i),
    maskAt(name, pts, nm) { const fn = maskFns(this.byName(name)).fn; return pts.map(([u, v]) => fn(u, v, (nm || 633) * 1e-6)); },
    modReadout(name) { return modReadoutResults(this.byName(name)).map(x => ({ name: x.D.name, none: x.none, fail: x.fail || null, r: x.r })); },
    modProbe(name, nm) { const el = this.byName(name); return { S: el.type === 'fcomp' ? modS(el, nm) : null, J: el.type === 'waveplate' ? modJonesM(el, nm) : null, keys: [...MODS.results.keys()] }; },
    async modRaw(code, def, fn, args) { const pk = { id: 'raw.test', code, hash: await modHash(code + Math.random()) }; try { const defs = await modLoad(pk); return def ? { out: await modAsk(pk, def, fn, args) } : { defs }; } catch (err) { return { err: err.message }; } },
    modReset: why => modReset(why || 'reset'),
    // a script as Tools › Scripts runs it, in JavaScript or Python ('py'): { result, logs, error, traceback, ms, where, stopped };
    // in the script worker (o.page: on the page; o.onLog(line) told each line as it comes), and the one running stopped
    scriptRun: (code, lang, o) => runScript(code, lang, undefined, o),
    scriptStop: () => stopScript(),
    scriptBusy: () => scriptRunning(),
    // File › Export › Data: the kinds' items as the export gathers them (plots: the panels' own, so async), and the export itself
    dataItems(kinds) { traceScene(); return gatherData(kinds || ['readouts', 'screens', 'beams', 'sweeps', 'bench']).items; },
    plotsData: () => plotsData(),
    exportData: (kinds, fmt) => exportData(kinds, fmt),
    exportEverything: fmt => exportEverything(fmt),
    hornShape(name) { const H = hornShape(this.byName(name)); return { a: H.a, lam: H.lam, Lf: H.Lf, rg: H.rg, xb: H.xb, back: H.back, D: H.D, square: H.square, grooves: H.grooves ? H.grooves.length : 0 }; },
    experimental(on, picks) { if (on !== undefined || picks) setExperimental(on, picks); return { on: expOn, list: EXPERIMENTAL.map(f => f.key), active: EXPERIMENTAL.map(f => f.key).filter(exp) }; },
    exp: key => exp(key),
    // an STL object onto the bench from a file's contents (text, or bytes as an array of numbers): its name
    stl(src, name, x, y, units) { const T = parseSTL(Array.isArray(src) ? new Uint8Array(src) : src), el = stlElement(T, name || 'object.stl', x || 0, y || 0, units); el.bench = project.tab; project.elements.push(el); changed(true); return el.name; },
    stlHull: name => meshHull(project.elements.find(e => e.name === name)),
    stlTop: name => { const v = meshTopView(project.elements.find(e => e.name === name)); return v && { cell: v.cell, loops: v.loops.map(P => [...P]), edges: v.edges.map(P => [...P]), folds: v.folds.map(P => [...P]) }; },
    // a STEP file onto the bench (its bytes: an ArrayBuffer, a Uint8Array or an array of numbers), read by OpenCascade in its
    // worker as an import is: o.as 'parts' (one object each, grouped; the default) or 'one'. { names, bodies, tris, units, pass, ms }
    async step(src, name, x, y, o) {
      const bytes = src instanceof Uint8Array ? src : new Uint8Array(src), file = name || 'model.step', res = await stepImportBytes(bytes, file);
      const els = stepElements(res, file, x || 0, y || 0, (o && o.as) === 'one' ? 'one' : 'parts');
      project.elements.push(...els); changed(true);
      return { names: els.map(e => e.name), bodies: res.bodies.length, tris: res.tris, units: res.units, declared: res.declared, pass: res.pass, ms: res.ms };
    },
    pic: PIC.api,                                                                              // PIC hook
    elec: ELEC_UI.api,                                                                            // ELEC hook
    // the field steps kept between runs: how many, hits and misses since the last look; clear empties it
    // a field worker started from the page's own code, as the bench starts one, and asked to
    // trace: whatever the page's code does at its top level must still run in a worker
    workerProbe() {
      return new Promise(resolve => {
        if (!WORKERS_OK) { resolve({ ok: false, err: 'no worker here' }); return; }
        const w = newAppWorker();
        let timer = null;
        const done = r => { clearTimeout(timer); w.terminate(); resolve(r); };
        timer = setTimeout(() => done({ ok: false, err: 'no answer' }), 10000);
        w.onerror = e => { e.preventDefault(); done({ ok: false, err: e.message }); };
        w.onmessage = e => done(e.data.ok ? { ok: true, rays: e.data.out.T.rays.length } : { ok: false, err: e.data.err });
        w.postMessage({ id: 1, kind: 'trace', proj: JSON.stringify(serialize()), args: { key: 'probe' } });
      });
    },
    // a particle's scattering run in a worker of its own, as the Scattering tab runs it (ui/scatter.js): the progress it
    // sends and its answer (same: worked out for the bench as the page has it); stop: end it at the first progress of that stage
    scatterProbe(name, opts) {
      return new Promise(resolve => {
        const el = this.byName(name), J = el && scatterPrep(el);
        if (!WORKERS_OK || !J) { resolve({ ok: false, err: J ? 'no worker here' : 'no particle, or no beam' }); return; }
        const w = newAppWorker(), prog = [];
        let timer = null;
        const done = r => { clearTimeout(timer); w.terminate(); resolve(Object.assign({ prog }, r)); };
        timer = setTimeout(() => done({ ok: false, err: 'no answer' }), 120000);
        w.onerror = e => { e.preventDefault(); done({ ok: false, err: e.message }); };
        w.onmessage = e => {
          const m = e.data;
          if (m.prog) { prog.push(m.prog); if (opts && opts.stop === m.prog.stage) done({ ok: true, stopped: true }); return; }
          done(m.ok ? { ok: true, same: m.out.key === J.key, S: m.out.S && scatterPlain(m.out.S) } : { ok: false, err: m.err });
        };
        w.postMessage({ id: 1, kind: 'scatter', proj: fwProject(), args: { id: el.id } });
      });
    },
    // the bench's field as drawn: each drawn stretch's half-width where it starts and ends
    fieldDrawn() {
      traceScene();
      const R = popRun(shownBeams(), popSources(), { draw: true });
      return R.segs.filter(sg => sg.draw).map(sg => ({ at: sg.b.ev && sg.b.ev.el ? getEl(sg.b.ev.el).name : null, members: sg.draw.members,
        Ys: [sg.draw.Ys[0], sg.draw.Ys[sg.draw.Ys.length - 1]], ts: Array.from(sg.draw.ts), all: Array.from(sg.draw.Ys) }));
    },
    // what the bench's field would cost, as the heavy-field notice reckons it (raw: before this computer's speed)
    fieldCost() { traceScene(); const e = fieldCost(lastTrace.beams, popSources()); return { raw: e.raw, segs: e.segs, ghost: e.ghost, heavy: e.raw > HEAVY_MS, last: { ...fieldLast } }; },
    // Gaussian beam segments: how many there are, and how many start at an element (by name)
    // each beam of the trace: its parent, the element it starts at and how (a split is light that went round it)
    beamList() { traceScene(); return lastTrace.beams.map(b => ({ parent: b.parent, at: b.ev ? (getEl(b.ev.el) || {}).name : null, kind: b.ev ? b.ev.kind : 'source' })); },
    beamsAt(name) { traceScene(); const el = name && this.byName(name); return lastTrace.beams.filter(b => !el || (b.ev && b.ev.el === el.id)).length; },
    popCache(clear) { const C = popStepCache, r = { entries: C.map.size, mb: +(C.bytes / 2 ** 20).toFixed(1), hits: C.hits, misses: C.misses }; C.hits = C.misses = 0; if (clear) { C.map.clear(); C.bytes = 0; } return r; },
    // a photodiode's oscilloscope trace at a time span (0: by itself), as its CSV's columns
    scope(name, span, mode) { const el = this.byName(name), cv = document.createElement('canvas'); INST.scope(cv, [{ S: scopeBand(pdInstSignal(el)), key: el.id, name: 'output' }], { mode: mode || 'normal', span, ch: [{ vdiv: 0, off: 0 }] }, el.name); const D = cv._csv; return { cols: D.cols, rows: typeof D.rows === 'function' ? D.rows() : D.rows }; },
    beamAt,
    // (tests) a part picked as in the Bench panel's list
    pickEl(name) { selectEl(this.byName(name)); },
    // a photodiode's own Spectrum view: its tones as drawn (f, dB at their rms level)
    pdSpectrum(name) { const el = this.byName(name), cv = document.createElement('canvas'); return INST.spectrum(cv, pdInstSignal(el), vs(el).spec || { scale: 'linear', rbw: 1000 }, el.name).tones; },
    // a swept setting stepped through its range: [{ v, raw }] (Sweeps › Scan)
    // (tests) the same a step at a time, the bench put back between them, as the Scan tab does every few steps
    scanSliced(name, path, targetName, key, n) { const g = scanGen(this.byName(name), path, this.byName(targetName), key, n, 0); let r; do r = g.next(); while (!r.done); return r.value.pts; },
    scan(name, path, targetName, key, n) { return scanSweep(this.byName(name), path, this.byName(targetName), key, n); },
    sensitivity(names, targetName, key) {
      const vars = names.map(([n, path]) => [this.byName(n), path]);
      return sensitivity(vars, this.byName(targetName), key);
    },
    stackAmp,
    emptyCard() { updateEmpty(true); return document.getElementById('emptyHint'); },                          // the card on a tab with no part in play
    system() { return (lastTrace.systems || {})[project.tab] || null; },
    // several parameters [[name, path]] against goals [{ target, key, goal, targetVal, weight }]
    optimiseMany(vars, terms, opts) { const r = optimiseMany(vars.map(([n, p]) => [this.byName(n), p]), terms.map(q => Object.assign({}, q, { target: this.byName(q.target) })), opts);
      return { best: r.best, start: r.start, improved: r.improved, evals: r.evals, startMerit: r.startMerit, bestMerit: r.bestMerit, raw0: r.raw0, rawBest: r.rawBest }; },
    optimise(name, path, targetName, key, goal, targetVal) {
      return optimise(this.byName(name), path, this.byName(targetName), key, goal, targetVal);
    },
    importZmxText(text, fileName, mode) { return zmxToElement(parseZmx(text, fileName), fileName, mode || 'auto'); },
    // a file's bytes (a .zmx in any encoding, or a .zar archive): the part, and what the file carried
    importZmxBytes(bytes, fileName, mode) { const F = readZmxFile(bytes.buffer ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes, fileName), Z = parseZmx(F.text, fileName, F.agf); return { el: zmxToElement(Z, fileName, mode || 'auto'), inner: F.inner || null, glasses: F.agf ? F.agf.size : 0, design: Z.design, warnings: [...Z.warnings] }; },
    // the parts the bench marks with a red ! (their import assumed something)
    assumedOn() { return project.elements.filter(e => onTab(e) && partAssumptions(e).length).map(e => e.name); },
    // a .zmx onto the bench as File › Import does it (selected, its assumptions kept)
    importZmxBench(text, fileName, mode) { const el = zmxPart(parseZmx(text, fileName), fileName, mode || 'auto'); el.bench = project.tab; project.elements.push(el); selectOne(el.id); changed(true); traceScene(); return el.name; },
    // assemblies: made from parts named, split, read as a prescription; a lens file onto the bench as an assembly
    makeAssembly(names) { const a = makeAssembly(names.map(n => this.byName(n))); traceScene(); return a && a.id; },
    splitAssembly(name) { const a = (project.assemblies || []).find(x => x.name === name); if (a) splitAssembly(a); traceScene(); return !!a; },
    assemblies() { return assemblies().map(a => JSON.parse(JSON.stringify(a))); },
    importZmxAssembly(text, fileName) {
      const Z = parseZmx(text, fileName), el = zmxPart(Z, fileName, 'auto'), A = zmxAssembly(Z, el);
      if (!A) return null;
      for (const e of A.els) { e.bench = project.tab; project.elements.push(e); }
      project.assemblies = (project.assemblies || []).concat([Object.assign(A.asm, { bench: project.tab })]);
      changed(true); traceScene();
      return A.asm.name;
    },
    undo() { undo(); traceScene(); }, redo() { redo(); traceScene(); },
    // (tests) the undo steps kept: how many, and the text they hold in all
    checkpoint() { checkpoint(); },
    adopt(d, whole) { adoptBench(d, whole); },         // (a bench taken up as one Undo step, as a script's is)
    historyInfo() { return { steps: history.length, chars: history.reduce((n, x) => n + x.length, 0) }; },
    // (tests) the bench's Light settings as they stand
    light() { return Object.assign({}, lightOf()); },
    // the lens engine on an assembly: rays [x, y, z, L, M, N] in its own frame (z along its axis from the first
    // vertex, y across it in the bench plane, x out of it), traced to the plane imageDist past its last surface
    lensTrace(name, nm, imageDist, rays) {
      const a = assemblies().find(x => x.name === name), P = asmPrescription(a), S = lensSystem(P, nm, { image: imageDist });
      return { origin: P.origin, dir: P.dir, imageZ: S.imageZ, out: rays.map(r => { const R = Float64Array.from([...r, 0, 0]); traceRay(S, R, 0, S.N - 1); if (R[7] === 0) { const t = (S.imageZ - R[2]) / R[5]; R[0] += R[3] * t; R[1] += R[4] * t; R[2] = S.imageZ; R[6] += t; } return Array.from(R); }) };
    },
    // the same, along the ghost off surface a then b (lens-ghost.js): unfolded, back along the axis between its reflections
    lensGhostTrace(name, nm, imageDist, a, b, rays) {
      const as = assemblies().find(x => x.name === name), P = asmPrescription(as), G = lensSystem(ghostPrescription(P, a, b), nm, { image: imageDist }), I = G.img;
      return rays.map(r => { const R = Float64Array.from([...r, 0, 0]); traceRay(G, R, 0, G.N - 1); if (R[7] === 0) { const t = ((I.p[0] - R[0]) * I.d[0] + (I.p[1] - R[1]) * I.d[1] + (I.p[2] - R[2]) * I.d[2]) / (R[3] * I.d[0] + R[4] * I.d[1] + R[5] * I.d[2]); for (let q = 0; q < 3; q++) R[q] += R[q + 3] * t; } return Array.from(R); });
    },
    lensTraceRaw(name, nm, rays) { const a = assemblies().find(x => x.name === name), P = asmPrescription(a), S = lensSystem(P, nm); return { origin: P.origin, dir: P.dir, out: rays.map(r => Array.from(traceRay(S, Float64Array.from([...r, 0, 0]), 0, S.N - 1))) }; },
    lensParaxial(name, nm) { const el = this.byName(name), S = lensSystem(asmPrescription({ ref: el.id, rev: false }, [el]), nm); return { efl: S.par.efl, bfl: S.par.bfl }; },
    openLensDesign(name) { const a = assemblies().find(x => x.name === name); return !!a && openLensDesign(a); },
    closeLensDesign() { closeLensDesign(); closeRfDesign(); closeCoatDesign(); },
    // the Optics designer's files (io/designs.js): a design made from an assembly, put on the bench, a change sent to it
    opticTabs(on) { setOpticTabs(on); },
    designFile(name) { const a = assemblies().find(x => x.name === name); if (!a) return null; if (!a.src) a.src = { uid: opticUid() }; return designContent(a, a.src.uid); },
    placeDesignFile(data, label) { placeDesignFile(data, label || 'design'); traceScene(); },
    placeDesign(data, src) { const a = placeDesign(data, src || null); changed(true); traceScene(); return a.name; },
    followDesign(m) { opticFollow(m); traceScene(); },
    designLink(name) { const a = assemblies().find(x => x.name === name); return a && a.src ? Object.assign({}, a.src) : null; },
    openFileData(data, label) { return openProjectData(data, label || 'test'); },
    // the coating design workspace: on a part's face (its surface index for a lens) or on its own
    openCoatDesign(name, i) { const el = name ? this.byName(name) : null; return openCoatDesign(el ? { el, holder: el.type === 'lens' ? el.surfaces[i || 0] : el, label: el.name } : null); },
    coatDesignOpen() { return coatDesignOpen(); },
    // JEKfilm's coatings on the faces (io/film-coats.js): the cloud folder's list, the faces whose coating moved on, updating them
    films: { folder: () => filmFolder, stale: () => filmStale(), update: s => updateFilms(s), coats: () => benchCoats().map(x => x.coat) },
    selectAssembly(name) { const a = assemblies().find(x => x.name === name); if (!a) return false; traceScene(); setSelection(asmMembers(a)); renderPanel(); return true; },
    lensDesignOpen() { return lensDesignOpen(); },
    lensOptimise(mode, opts) { return optStart(mode || 'dls', Object.assign({ sync: true }, opts)) && lensOptState(); },
    lensOptState() { return lensOptState(); },
    glassInfo(k) { return glassInfo(k); },
    lensMerit(name) { const a = assemblies().find(x => x.name === name); return a ? meritReport(optProblem(a, designPrescription(a))).merit : null; },
    lensTolRun(mode, sync) { return lensTolRun(mode, sync); },
    // the drawings of an assembly's lenses: their data, one sheet as SVG text, all (or one) as PDF text
    lensDrawings(name) { const a = assemblies().find(x => x.name === name); return a ? lensDrawings(a) : null; },
    lensDrawingSvg(name, i) { const a = assemblies().find(x => x.name === name); return a ? drawingSvgText(a, i || 0) : null; },
    // Make the part: a drawing's documents as { name, text } (PDFs uncompressed), and a .jekfilm's content put on a lens face
    async makePartFiles(name, i) { const a = assemblies().find(x => x.name === name); if (!a) return null; const D = lensDrawings(a)[i || 0]; return (await partFiles(D, { assembly: a.name, raw: true, date: '2026-01-01' })).map(f => ({ name: f.name, text: new TextDecoder('latin1').decode(f.data) })); },
    filmOnFace(elName, j, doc, label) { const e = this.byName(elName), s = e && e.surfaces && e.surfaces[j]; return s ? filmDocOn(s, doc, label || doc.name) : false; },
    rfReportSvg(name, i) { const a = assemblies().find(x => x.name === name); if (!a) return null; const recs = rfReportRecs(a); return i === undefined ? recs.length : layoutSvg(recs[i], a.name); },
    async rfReportPdf(name) { const a = assemblies().find(x => x.name === name); return a ? await (await rfReportPdfBlob(a, { raw: true })).text() : null; },
    async lensReportPdf(name) { const a = assemblies().find(x => x.name === name); return a ? await (await reportPdfBlob(a, { raw: true })).text() : null; },
    async lensDrawingsPdf(name, i) { const a = assemblies().find(x => x.name === name); return a ? await (await drawingsPdfBlob(a, i)).text() : null; },
    lensAnalysis(name, kind, deg, wi) { const a = assemblies().find(x => x.name === name); if (!a) return null; const P = designPrescription(a), A = anaSystems(a, P);
      if (kind === 'spot') { const s = spotDiagram(A, deg, 21); return { rms: s.rms, geo: s.geo, airy: s.airy }; }
      if (kind === 'psf') { const f = psfAnalysis(A, deg, wi, 64, 4); return { strehl: f.strehl, airy: f.airy }; }
      if (kind === 'huy') { const f = huygensPsf(A, deg, wi); return f && { strehl: f.strehl, peak: f.peak, dx: f.dx, M: f.M, window: f.window, aliased: f.aliased, rays: f.rays, I: Array.from(f.I) }; }
      if (kind === 'foot') { const f = footprints(A, 15); return f.surfaces.map(u => ({ semi: u.semi, beam: u.beam, stopped: u.stopped, reach: u.reach })); }
      if (kind === 'ri') { const r = relIllum(A, 21, 64); return { degs: r.degs, ri: r.ri, vig: r.vig, cos4: r.cos4 }; }
      if (kind === 'mtf') { const m = mtfAnalysis(A, deg); return { freqs: m.freqs, tan: m.tan, sag: m.sag, limT: m.limT, cutoff: m.cutoff }; }
      return null; },
    lensFigures(name) { const a = assemblies().find(x => x.name === name); if (!a) return null; const P = designPrescription(a), F = designFigures(a, P); return { efl: F.efl, bfl: F.bfl, fno: F.fno, wfno: F.wfno, epd: F.epd, ...(F.scope ? { angularMag: F.scope.mag, exitPupil: { d: F.scope.xpd, z: F.scope.xpz } } : {}), image: P.image, track: F.track, seidel: F.seidel.sum, surfaces: P.surfaces.length, design: JSON.parse(JSON.stringify(a.design || null)), cond: JSON.parse(JSON.stringify(a.cond)) }; },
    lensSpot(name, nm, field, epd) { const a = assemblies().find(x => x.name === name), S = lensSystem(asmPrescription(a), nm, { epd }); const s = spotOf(S, field, pupilRings(4, 12)); return s && { rms: s.rms, wfeRms: s.wfeRms, chief: s.chief, efl: S.par.efl, bfl: S.par.bfl }; },
    newLensDesign() { const a = newLensDesign(); traceScene(); return a.name; },
    newRfDesign() { const a = newRfDesign(); traceScene(); return a.name; },
    shareDecode(h) { return readShareHash(h); },
    exportCad(name, kind) { const a = assemblies().find(x => x.name === name); if (!a) return null; return kind === 'stl' ? cadSTL(a) : cadSTEP(a, { date: '2026-01-01T00:00:00' }); },
    project() { return project; },
    sel() { return selection().map(e => e.name); },
    // several parts selected together, as a box or Shift-clicks pick them
    selectMany(names) { setSelection(names.map(n => this.byName(n)).filter(Boolean)); renderPanel(); requestRender(); return selection().length; },
    // several at once: the clipboard, turning and lining up, as the menu and panel do them
    copy(names) { return clipOf(names.map(n => this.byName(n))); },
    paste(clip, at) { return pasteClip(clip, at); },
    // (tests) how many pairs of parts, one of each list, stand on each other: their outlines' boxes on the bench crossing
    overlaps(a, b) { const box = n => worldBox(this.byName(n)), B = b.map(box); return a.map(box).reduce((n, p) => n + B.filter(q => p.x0 < q.x1 && p.x1 > q.x0 && p.y0 < q.y1 && p.y1 > q.y0).length, 0); },
    rotateGroup(names, degs) { rotateEls(names.map(n => this.byName(n)), degs); },
    align(names, how) { alignEls(names.map(n => this.byName(n)), how); },
    // the optical path between two bench points on beams, as the ruler finds it
    oplBetween(a, b) { traceScene(); const v = measureOpl(measureSnap(sx(a[0]), sy(a[1])), measureSnap(sx(b[0]), sy(b[1]))); return v.length === 1 ? v[0] : v; },
    layoutSvg() { return layoutSvg(recordLayout()); },
    // the part a click at a bench point would pick, by its name (null: none)
    hitAt(x, y) { const e = hitTest(sx(x), sy(y)); return e ? e.name : null; },
    // a project as someone else wrote it: what opening it changed, as plain text
    aiGuideText,
    docsParams,
    // a bench through a link and back (plain encoding, so it runs without waiting): what came out
    shareRoundTrip() { const h = 'j' + b64u(new TextEncoder().encode(JSON.stringify(shareData()))), before = JSON.stringify(Object.assign(serialize(), { saved: '' }));
      const d = JSON.parse(new TextDecoder().decode(unb64u(h.slice(1)))); openProjectData(d, 'test'); const after = JSON.stringify(Object.assign(serialize(), { saved: '' }));
      return { same: before === after, before, after, length: h.length }; },
    shareHash: () => shareHash(),
    uiState: () => uiState(),
    pin(name) { const el = this.byName(name); if (el && !pins.includes(el.id)) togglePin(el); return pins.slice(); },
    // a link's panels, there and back: pins, selection and tabs as sent against as opened
    shareUiRoundTrip() { const before = uiState(), d = JSON.parse(JSON.stringify(shareData())); setPins([]); viewState.clear(); selectOne(null); openProjectData(d, 'test');
      const after = uiState(); return { before, after, same: JSON.stringify([before.sel, before.pins, before.views]) === JSON.stringify([after.sel, after.pins, after.views]) }; },
    pinned: () => pins.slice(),
    panelOf: id => pinBoxes.get(id) || null,
    openShareHash,
    showShare: id => showShare(shortUrl(id), '#s=' + id, id, false),
    aiFieldCoverage() { const miss = []; for (const t of Object.keys(TYPE_LABEL)) for (const k of aiFieldsOf(t)) if (!(AI_FIELDS[t] || {})[k]) miss.push(t + '.' + k); for (const t of Object.keys(TYPE_LABEL)) if (!AI_ANGLE[t] || !AI_WHAT[t]) miss.push(t); return miss; },
    importText(text) { const n = openProjectData(parseProjectText(text), 'test'); return n.map(x => x.replace(/<[^>]+>/g, '')); },
    measureLabels: () => measureLabels.map(q => ({ ...q })),
    measures() { return JSON.parse(JSON.stringify(project.measures || [])); },
    // the exercises and the reels' challenges (ui/challenge.js): started as from Help, the state of the one on, out of it, the goal read now
    exercises: () => EXERCISES.map(x => x.id),
    challenges: () => CHALLENGES.map(x => x.id),
    exerciseStart(id, from) { return startExercise(id, from || 'help'); },
    exerciseState() { const E = exerciseOn(); return E ? { id: E.ex.id, solved: E.solved, changes: E.changes, values: E.values.slice(), title: E.title } : null; },
    exerciseLeave() { exerciseLeave(true); },
    exerciseCheck() { exerciseTick(); const E = exerciseOn(); return E ? E.solved : null; },
    exerciseAnswer: id => { const x = exerciseById(id); return x ? JSON.parse(JSON.stringify(x.answer)) : null; },
    exerciseOffersOptimiser: id => { const x = exerciseById(id); return !!(x && x.optimiser); },
    exerciseOptimise() { exerciseOptimise(); },
    lastTrace() { return lastTrace; },
    popCore: { popFieldSeries, setBabN: n => { setBAB_N(n); }, besselJ01, besselZerosJ0, qdht, popRadii, hankel, ihankel, popPower, popGaussian, popLeg, popStats, popSurface, popW,
      popGaussian2, popLeg2, popStats2, popSurface2, popScreen },
    clipNote(name) { return clipNote(this.byName(name), popRun(lastTrace.beams, allSources())); },
    popSaid(name) { return popNote(this.byName(name), runSaid(popRun(lastTrace.beams, allSources()))); },
    // every Gaussian source's beam tree as fields, whatever it is set to show
    popNotes() {
      const R = popRun(lastTrace.beams, allSources());
      const name = id => (getEl(id) || {}).name;
      return { clipped: [...R.notes.clipped].map(name), steep: [...R.notes.steep].map(name), coarse: [...R.notes.coarse].map(name), full: [...(R.notes.full || [])].map(name), polErr: R.notes.polErr || 0 };
    },
    cavityModes(count) { const [k, v] = [...cavSolved.entries()].pop() || []; if (!v || !v.res) return null; const c = findCavities().find(c2 => c2.id === k);
      return cavModes(v.res, c ? c.fsr : 1, count).map(md => ({ abs: md.abs, loss: md.loss, offset: md.offset, share: md.share })); },
    // (the validation page and the tests: a particle's cavity solved in its modes even where the degeneracy test would keep the
    // warning, to set the solve against a reference on a cavity of low finesse; engines/scatter-cavity.js)
    cavDegenCheck(on) { setCavDegenCheck(on); },
    setCavityLock(mode) { const c = findCavities()[0]; if (!c) return; project.cavityLock = Object.assign({}, project.cavityLock, { [c.id]: mode }); cavSolved.delete(c.id); cavRunCache.delete(lastTrace); },
    cavityPeaks(tol) {
      // the lines in the latest scan: position (as a share of the free spectral range from the
      // strongest) and height against it, each found finely
      const [k, v] = [...cavSolved.entries()].pop() || []; if (!v || !v.res) return null;
      const P = v.res, s = P.scan, n = s.length, out = [];
      for (let i = 0; i < n; i++) {
        const a = s[(i - 1 + n) % n], b = s[i], c = s[(i + 1) % n];
        if (b > a && b >= c && b > (tol || 1e-4) * P.Plock) {
          let lo = -Math.PI + 2 * Math.PI * (i - 1) / n, hi = -Math.PI + 2 * Math.PI * (i + 1) / n;
          for (let it = 0; it < 50; it++) { const x1 = lo + (hi - lo) * 0.382, x2 = lo + (hi - lo) * 0.618; if (P.at(x1).P > P.at(x2).P) hi = x2; else lo = x1; }
          const d = 0.5 * (lo + hi); let f = -(d - P.dLock) / (2 * Math.PI); f -= Math.round(f);
          out.push({ at: f, height: P.at(d).P / P.Plock });
        }
      }
      return out.sort((a, b) => b.height - a.height);
    },
    cavitySolve() { return [...cavSolved.entries()].map(([k, v]) => v.res ? { id: k, m: v.res.m, beta: v.res.beta, P0: v.res.P0 / v.res.beta ** 2, Plock: v.res.Plock / v.res.beta ** 2, dLock: v.res.dLock, delta: v.delta,
      fwhm: (() => { const s = v.res.scan, n = s.length; let k = 0; for (let i = 1; i < n; i++) if (s[i] > s[k]) k = i; const half = 0.5 * v.res.Plock; let a = v.res.dLock, b = v.res.dLock; const f = d => v.res.at(d).P; let lo = a, hi = a + 0.5; for (let it = 0; it < 60; it++) { const mid = 0.5 * (lo + hi); if (f(mid) > half) lo = mid; else hi = mid; } return 2 * (lo - v.res.dLock) / (2 * Math.PI); })() } : { id: k }); },
    cavities() { return findCavities().map(c => ({ name: c.name, kind: c.kind, names: c.names, p: c.p, Lopt: c.Lopt, fsr: c.fsr, rho: c.rho, rho0: c.rho0, finesse: c.finesse, linewidth: c.linewidth,
      buildup: c.buildup, Tin: c.Tin, stability: c.stability, gouy: c.gouy, tms: c.tms, waists: c.mode.waists, along: c.mode.along.map(a => ({ name: a.name, wx: a.wx, wy: a.wy })),
      axis: c.axis, match: c.match, sens: c.sens, Mx: c.Mx, My: c.My, M4: c.M4, Q: c.mode.Q, angles: c.mode.along.map(a => a.angle) })); },
    vfPupilOf(name) {
      const el = this.byName(name), R = popRun(lastTrace.beams, allSources());
      const sg = R.segs.find(s2 => s2.b.endEl === el.id); if (!sg) return null;
      const P = vfPupil(sg, R); if (!P) return null;
      let pw = 0; for (let o = 0; o < P.n; o++) { let I = 0; for (let m = 0; m < 4; m++) I += P.U[m][o] ** 2; pw += I * P.W[o]; }
      const par = R.segs.find(s2 => s2.i === sg.b.parent), Fin = par ? par.leg.at(par.b.len) : null;
      return { route: P.route, Rf: P.Rf, NA: P.NA, n: P.n, pupilPowerTransverse: pw, inPower: Fin ? (Fin.ax ? popStats2(Fin).power : popStats(Fin).power) : null, len: sg.b.len };
    },
    fieldAt(x, y) { return fieldAtPoint(x, y); },
    /* (tests) where the 2D field is worked out ('cpu', 'card', 'auto'), whatever the experimental switch says; and what
       the field last shown was worked out on: { mode, card: null or { reads }, gpu } */
    fieldOn(v) { setFieldOn(v, true); },
    /* (tests) the bench's 2D field run on the processor and then on the graphics card: { none } where the browser has no
       card; else the segments each made, the card's reads (0: the run was the processor's), the legs left with their
       samples, and how far the drawn slices differ at worst, as a share of each slice's brightest (slices both runs
       draw at the floor, a dark port, left out and counted in dark); notes: whether the two runs note the same parts, full and steep
       how many parts the processor's notes as filling their grid and as too steep for it; with linePasses, the card's
       transforms a pass a stage instead of an axis's plan in one pass; lin, the card's slices, all of them in a row */
    async fieldCardCheck(linePasses) {
      if (!(await fieldGpuStart())) return { none: true };
      const L = lightOf(), was = L.field;
      L.field = true; traceScene();
      const beams = lastTrace.beams, srcs = popSources(), per = popPerFor(beams, srcs);
      const clear = () => { popStepCache.map.clear(); popStepCache.bytes = 0; popSliceCache.map.clear(); popSliceCache.bytes = 0; };
      clear(); const A = popRun(beams, srcs, { draw: true, per });
      setGpuLinePasses(linePasses);
      let C;
      try { clear(); C = await popRunCard(beams, srcs, { draw: true, per }); } finally { setGpuLinePasses(false); }
      clear(); L.field = was;
      const o = { segs: [A.segs.length, C.segs.length], reads: C.card ? C.card.reads : 0, legs: C.segs.filter(sg => sg.leg).length, worst: 0, dark: 0, soft: fieldGpuInfo().soft };
      Object.assign(o, cardApart(A, C));
      const ids = S => [...S].map(e => (e && e.id) || e).sort().join(',');
      o.notes = ['clipped', 'coarse', 'full', 'steep'].every(k => ids(A.notes[k]) === ids(C.notes[k]));
      o.full = A.notes.full.size; o.steep = A.notes.steep.size;
      o.lin = C.segs.flatMap(sg => sg.draw ? Array.from(sg.draw.lin) : []);
      return o;
    },
    /* (tests) a run the card is to do, as a field worker has it (engines/field-card.js), with a card that goes wrong (hurt:
       'lost' or 'wrong') n times over: for each, whether the card's field was taken, how far it is from the processor's, and what is thought of the card since */
    async fieldCardTrust(hurt, n = 1) {
      if (!(await fieldGpuStart())) return { none: true };
      const L = lightOf(), was = L.field, out = [];
      L.field = true; traceScene();
      const beams = lastTrace.beams, srcs = popSources(), opts = { draw: true, per: popPerFor(beams, srcs) }, clear = () => { for (const c of [popStepCache, popSliceCache]) { c.map.clear(); c.bytes = 0; } };
      try {
        clear(); const A = popRun(beams, srcs, opts);
        setCardHurt(hurt);
        for (let k = 0; k < n; k++) { clear(); const R = await cardRun('card', srcs, false, beams, opts, async card => (card ? popRunCard(beams, srcs, opts) : popRun(beams, srcs, opts))); out.push({ card: !!R.card, worst: cardApart(A, R).worst, ...cardTrust() }); }
        return { out, says: await cardSays() };
      } finally { setCardHurt(''); clear(); L.field = was; }
    },
    /* (tests) how far the card's field of the bench is from the processor's on the coarse grid a card is checked on */
    async fieldCardProof() {
      if (!(await fieldGpuStart())) return null;
      const L = lightOf(), was = L.field; L.field = true; traceScene();
      const beams = lastTrace.beams, srcs = popSources();
      try { return srcs.length ? await cardProof(beams, srcs, { draw: true, per: popPerFor(beams, srcs) }) : null; } finally { L.field = was; }
    },
    /* (tests) a launched beam made on the card from its axes (gpuLaunch) against the processor's, for a plain Gaussian, an
       astigmatic Hermite-Gauss mode and a Laguerre-Gauss sum far from its waist, each with its own polarisation: the
       worst difference of a sample as a share of the brightest, and the card's power over the processor's less one */
    async fieldLaunchCheck() {
      if (!(await fieldGpuStart())) return { none: true };
      const cases = [
        [128, [0, 500], [0, 500], null, [1, 0, 0, 0]],
        [256, [120, 300], [-40, 250], [[1, 2, 1, 0]], [0.6, 0.2, 0.3, -0.71]],
        [128, [3000, 200], [3000, 200], lgComps(1, 2), [Math.SQRT1_2, 0, 0, Math.SQRT1_2]],
      ];
      let worst = 0, power = 0;
      for (const [N, qx, qy, comps, J] of cases) {
        const A = field2Vector(popGaussian2(N, qx, qy, 1, 1064e-6, 1, comps), J), L = popGaussAxes(N, qx, qy, 1, 1064e-6, 1, comps, J);
        gpuBegin();
        let C;
        try { C = await gpuDown({ N, ax: L.ax, ay: L.ay, n: 1, lam0: 1064e-6, g: gpuLaunch(N, L) }); } finally { gpuEnd(); }
        let m = 0, pk = 0;
        for (const k of ['re', 'im', 're2', 'im2']) for (let i = 0; i < N * N; i++) { pk = Math.max(pk, Math.abs(A[k][i])); m = Math.max(m, Math.abs(A[k][i] - C[k][i])); }
        worst = Math.max(worst, m / pk);
        power = Math.max(power, Math.abs(popStats2(C).power / popStats2(A).power - 1));
      }
      return { worst, power };
    },
    fieldCard() { return { mode: fieldCardMode(), card: fieldCardLast.card, gpu: fieldCardLast.gpu, key: popState.key }; },
    beamTree() { return lastTrace.beams.map((b, i) => ({ i, parent: b.parent, x0: +b.x0.toFixed(3), y0: +b.y0.toFixed(3), dx: +b.dx.toFixed(4), dy: +b.dy.toFixed(4), len: +b.len.toFixed(3), w: +b.w.toFixed(4), end: b.endEl && getEl(b.endEl) ? getEl(b.endEl).name : null, ev: b.ev ? (b.ev.bypass ? 'bypass' : b.ev.mode + ':' + (getEl(b.ev.el) || {}).name + ' ly ' + (+b.ev.ly).toFixed(2)) : null })); },
    closeupInfo(x, y, span) { return closeupInfoAt(x, y, span); },
    examples() { return [...new Set(EXAMPLES.flatMap(g => g[2].map(e => e[0])))]; },
    tourStart(name) { startTour(name); clearInterval(tour.timer); },
    tourTick() { tourTick(); return tour ? { i: tour.i, final: !!tour.T.steps[tour.i].final } : null; },
    tourEnd() { endTour(); },
    add(kind) { addElement(kind); traceScene(); return selected().name; },
    paletteKinds() { return Object.entries(PALETTES).flatMap(([k, v]) => (v || []).map(x => [k, x[0], x[1]])); },
    palette(name) { return PALETTES[name].map(it => it[0]); },
    fibreCount() { return (project.fibres || []).length; },
    fibreSet(i, key, v) { const F = (project.fibres || []).filter(G => !G.wire)[i]; if (F) F[key] = v; },
    osa(name) { const el = this.byName(name), L = osaLines(el), [lo, hi] = osaSpan(el, L), T = osaTrace(el, L, lo, hi, 4001), pk = Math.max(...T.ys);
      // the width at half the peak, the crossings placed by interpolation
      const i0 = T.ys.findIndex(y => y >= pk / 2), i1 = T.ys.length - 1 - [...T.ys].reverse().findIndex(y => y >= pk / 2);
      const at = (i, j) => T.xs[i] + (pk / 2 - T.ys[i]) / (T.ys[j] - T.ys[i]) * (T.xs[j] - T.xs[i]);
      return { lines: L.map(q => ({ nm: q.nm, mw: q.mw, w: q.w })), lo, hi, peak: pk, fwhm: (i1 < T.ys.length - 1 ? at(i1, i1 + 1) : T.xs[i1]) - (i0 > 0 ? at(i0 - 1, i0) : T.xs[i0]) }; },
    portCount(name) { return portsOf(this.byName(name)).length; },
    aberrations(name, opts) { const el = this.byName(name); if (!el) return null; if (opts) Object.assign(el, opts); traceScene(); aberCache.key = ''; return aberrations(el); },
    metricList() { return METRICS.map(m => ({ key: m.key, fam: m.fam, on: m.on })); },
    metricOf(name, key) { return metricRaw(this.byName(name), key); },
    fieldAlong(x0, y0, x1, y1, n) { return fieldAlongLine(x0, y0, x1, y1, n); },
    maskExpr(src, x, y, lam) { return compileMaskExpr(src)(x || 0, y || 0, lam || 633e-6); },
    // the bench's groups of branches drawn as one, with the power their fields add up to
    popGroups() {
      const R = popRun(lastTrace.beams, allSources());
      const name = id => id ? (getEl(id) || {}).name : null;
      return popGroups(R.segs).map(g => ({ size: g.members.length, to: name(g.lead.b.endEl),
        dx: g.lead.b.dx, dy: g.lead.b.dy, gain: popGroupCut(g, 0.5 * g.lead.b.len).gain }));
    },
    popSegments() {
      const withJ = (sg, s) => Object.assign({}, s, { power: s.power * segW(sg) });
      const srcs = allSources();
      const R = popRun(shownBeams(), srcs);
      return R.segs.map(sg => ({
        el: sg.b.ev ? (getEl(sg.b.ev.el) || {}).name : null, kind: sg.b.ev ? sg.b.ev.kind : 'source',
        len: sg.b.len, dx: sg.b.dx, dy: sg.b.dy, clipped: sg.clipped, engine: sg.eng,
        pilot: sg.eng === '2d' ? { x: [sg.F0.ax.z, sg.F0.ax.zR], y: [sg.F0.ay.z, sg.F0.ay.zR] }
          : { x: [sg.F0.z, sg.F0.zR], y: [sg.F0.z, sg.F0.zR] },
        start: withJ(sg, sg.leg.stats(0)), at: t => withJ(sg, sg.leg.stats(t)), coh: sg.coh, J: sg.b.J, mode: sg.mode,
        profile: t => { const c = sg.leg.cut(t); return { r: c.x, I: c.I }; },
        // the start field's two components at a point across the beam (x in the plane, y out of it)
        fieldAt: (x, y) => { const F = sg.F0; if (!F.re2) return null; const a = interp2(F, x, y), b = interp2(F, x, y, F.re2, F.im2);
          return { s: a[0] ** 2 + a[1] ** 2, p: b[0] ** 2 + b[1] ** 2 }; },
      }));
    },
  };
  window.JEKray2D = window.JEKray;      // the tool's old name: mods, tests and guides written against it still work
  if (!restored) fitView();

  // #demo=<name> (or ?demo=<name>) opens that example; the link is then dropped from the
  // address so a reload keeps the bench as edited rather than opening the example again
  const demo = !TEST_MODE && !ig && (location.hash + '&' + location.search).match(/[#?&]demo=([a-z0-9-]+)/);
  if (demo) {
    if (!EMBED) window.history.replaceState(null, '', location.pathname + PAGE_QUERY);
    openDemo(demo[1]);
  }
  // #examples opens the gallery, #tour=<name> starts a tour, #pro offers JEKrayPro (the product page links to all three);
  // #benches opens JEKsuite, where the benches are; and from JEKsuite, #cloud=<id> (or <id>@<version>, a copy of a version)
  // opens a cloud bench, :lens, :rf or :coat after it into a designer, and #new (or #new=lens|rf|coat) starts a new bench
  const helpLink = () => {
    const tr = location.hash.match(/^#tour=([a-z]+)/), pro = location.hash === '#pro', benches = location.hash === '#benches';
    const cl = location.hash.match(/^#cloud=([A-Za-z0-9_-]+)(?:@(\d+))?(?::(lens|rf|coat))?$/), nw = location.hash.match(/^#new(?:=(lens|rf|coat))?$/);
    // a design handed over (#take in the designer, #place-optic on a bench: io/designs.js)
    if (opticHash(openProjectData, openCloudBench)) { window.history.replaceState(null, '', location.pathname + PAGE_QUERY); return true; }
    // a new optical design is the Optics designer's, a new RF design JEKrf's RF designer's (older links to the bench's own)
    if (!DESIGNER && nw && (nw[1] === 'lens' || nw[1] === 'rf')) { location.replace(modePage(nw[1] === 'lens' ? 'optic' : 'rfd') + '#new'); return true; }
    if (location.hash !== '#examples' && !pro && !benches && !cl && !nw && !(tr && TOURS[tr[1]])) return false;
    window.history.replaceState(null, '', location.pathname + PAGE_QUERY);
    hideWelcome();
    const into = w => { if (w === 'lens') newLensDesign(); else if (w === 'rf') newRfDesign(); else if (w === 'coat') designInFilm(null); };
    setTimeout(async () => {
      if (tr) startTour(tr[1]); else if (pro) proLink();
      else if (cl) {
        // (the empty bench and its loading bar from the start, while the account is still being looked at too)
        benchOpening('Opening the bench\u2026');
        try { await accountLoaded; await openCloudBench(cl[1], cl[2] ? Number(cl[2]) : undefined); into(cl[3]); }
        catch (err) { toast(err.status === 401 ? 'Sign in, top right, to open that bench' : err.status === 404 ? 'That bench is not available to you' : err.message, true); }
        finally { benchOpened(); }
      }
      else if (nw) {
        const was = unsaved && !cloud && project.elements.length ? { text: JSON.stringify(benchToSave()), name: project.name } : null;
        startNewBench(); into(nw[1]);
        if (was) keptNote(was.name, 'File \u203a Versions kept in this browser', () => { openProjectData(JSON.parse(was.text), '\u201c' + was.name + '\u201d'); markUnsaved(true); });
      }
      else if (benches) openSpace();
      else openGallery();
    }, 0);
    return true;
  };
  if (!TEST_MODE && !EMBED) wireVersionsLink();
  // this tab is the JEKray one: JEKion's My files opens here rather than in a new tab each time (the Optics
  // designer's is its own, where a bench's Edit in the Optics designer opens)
  if (!TEST_MODE && !EMBED && (!window.name || PAGE_MODE !== 'ray')) window.name = { ray: 'jekray', optic: 'jekoptic', rf: 'jekrf', rfd: 'jekrfd' }[PAGE_MODE];
  if (!TEST_MODE && !EMBED) helpLink();
  // ?kiosk (or ?kiosk=all): recording, the page's notes and panels out of the way (J.kiosk does the same)
  if (/[?&]kiosk\b/.test(location.search)) kioskSet(true, { all: /[?&]kiosk=all\b/.test(location.search) });
  // a link pasted into the address bar of a page already open changes only the hash
  if (!TEST_MODE) window.addEventListener('hashchange', () => {
    if (!EMBED && helpLink()) return;
    const sh = location.hash.match(/^#p=([zjq][A-Za-z0-9_-]+)/), ss = location.hash.match(/^#s=([A-Za-z2-7]{10})$/), dm = location.hash.match(/^#demo=([a-z0-9-]+)/);
    if (!sh && !ss && !dm) return;
    if (!EMBED) window.history.replaceState(null, '', location.pathname + PAGE_QUERY);
    hideWelcome();
    if (sh) openShareHash(sh[1]); else if (ss) openShortLink(ss[1]); else openDemo(dm[1]);
  });
})();

