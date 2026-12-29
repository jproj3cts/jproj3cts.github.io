import { markUnsaved, unsaved } from './actions.js';
import { savedHere } from '../io/open.js';
import { SHARED_ICONS } from '../../../shared/ui/icons.js';
import { keptNote } from '../../../shared/ui/stay-note.js';
import { wireVersionsLink } from '../../../shared/io/earlier.js';
import { EMBED, TEST_MODE } from '../../../shared/core/runtime.js';
import { installHooks } from '../../../shared/core/app-hooks.js';
import { needsShown } from '../../../shared/ui/pro.js';
import { usageDrawn, usageStart, wireUsage } from '../../../shared/io/usage.js';
import { shapeBounds } from '../core/geom.js';
import { cloud, future, history, project, setFuture, setHistory } from '../state/project.js';
import { checkpoint, demoProject, loadProject, serialize } from '../state/elements.js';
import { buildArray, fieldSetOf, solveArray } from '../engines/session.js';
import { flyAll } from '../engines/fly.js';
import { trapAnalysis } from '../engines/trap.js';
import { potentialAt, eFieldAt } from '../engines/fields.js';
import { gatherIonData } from '../engines/data.js';
import { renderPanel, syncPanel } from './panel.js';
import { h } from '../../../shared/ui/dom.js';
import { fitView, requestRender, setDrawnOnce, setTheme, themePref, wireRender, mapLog, mapRange } from './render.js';
import { wirePointer } from './pointer.js';
import { changed, toast, updateUndoButtons, viewMenuShown, wireActions, addElectrode, addIon, addDetector, selectOne } from './actions.js';
import { SIM, flyNow, requestSlice, stopFly, trapNow, wireSim } from './sim.js';
import { setPotPlot, wirePanels } from './panels.js';
import { wirePicker } from './picker.js';
import { wireNews, openGallery } from './news.js';
import { APP_VERSION } from './news-data.js';
import { wireScripts, runScript } from './scripts.js';
import { V3D, wireView3d } from './view3d.js';
import { newProject, openDemo, openProjectData, restoreSaved, scheduleSave, wireOpen } from '../io/open.js';
import { accountLoaded } from '../../../shared/io/account.js';
import { wireIonAccount } from '../io/ion-account.js';
import { cloudChanged, cloudPush, openCloudBench, openCloudList, wireCloud, saver } from '../io/cloud.js';
import { exportData, wireDataExport } from '../io/data-export.js';
import { openShareHash, openShortLink, shareRoundTrip, wireShare } from '../io/share.js';
import { bodiesToElectrodes } from '../io/step.js';
import { viridisCss } from '../core/colour.js';
import { USAGE_CLICKS } from '../io/usage-clicks.js';

/* ==========================================================================
   The page put together: the hooks the engines and the shared modules reach the page through, every module's wiring
   in order, the bench restored (or the first one), and window.JEKion for the tests and the console.
   ========================================================================== */
const MENU_ICONS = {
  ...SHARED_ICONS,
  back: 'M13.5 8H3 M7.5 3.5L3 8L7.5 12.5', cut: 'M2 12L14 12 M8 2L8 14 M2 4L14 4', pot: 'M2 13C5 13 5 3 8 3S11 13 14 13', paths: 'M2 12C5 12 5 4 8 8S11 12 14 4', parts: 'M2 2H7V7H2Z M9 2H14V7H9Z M2 9H7V14H2Z M9 9H14V14H9Z',
  target: 'M8 2A6 6 0 1 0 8 14A6 6 0 1 0 8 2 M8 5A3 3 0 1 0 8 11A3 3 0 1 0 8 5 M8 1V3 M8 13V15 M1 8H3 M13 8H15',
  beam: 'M1.5 8H14.5 M10.5 4.5L14.5 8L10.5 11.5',
};
function menuIcons(root) {
  for (const n of root.querySelectorAll('.rt-imenu [data-icon], .rt-tbi[data-icon], .rt-tbl[data-icon]')) {
    if (n.querySelector(':scope > svg.ic')) continue;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 16 16'); svg.setAttribute('class', 'ic'); svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', MENU_ICONS[n.dataset.icon] || '');
    svg.append(p); n.prepend(svg);
  }
}
/* the colour bar for the potential map */
function legendShown() {
  const box = document.getElementById('legend'), S = SIM.slice;
  if (!box) return;
  if (!S || project.show.pot === 'none' || (project.show.pot === 'contours' && !project.show.efield) || !mapRange) { box.hidden = true; return; }
  box.hidden = false;
  const cv = h('canvas', { width: 120, height: 8 }), c = cv.getContext('2d');
  for (let i = 0; i < 120; i++) { c.fillStyle = viridisCss(i / 119); c.fillRect(i, 0, 1, 8); }
  const span = Math.abs(mapRange[1] - mapRange[0]) || 1, f = v => (!mapLog && Math.abs(v) < 1e-4 * span ? '0' : Math.abs(v) >= 1000 ? (v / 1000).toPrecision(3) + ' k' : (+v.toPrecision(3)).toString());    // a 7e-9 floor reads 0
  box.replaceChildren(h('div', null, project.show.efield && S.emag ? '|E| (V/mm' + (mapLog ? ', log' : '') + ')' : 'potential (V)'), cv, h('div', { class: 'lr' }, h('span', null, f(mapRange[0])), h('span', null, f(mapRange[1]))));
}
/* the theme menu */
function themeMenu() {
  const menu = document.getElementById('themeMenu');
  menu.replaceChildren(...[['system', 'Follow the system'], ['light', 'Light'], ['dark', 'Dark']].map(([v, label]) => h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String(themePref === v), 'data-icon': 'check', onclick: () => { setTheme(v); themeMenu(); V3D.draw(); } }, label)));
  menuIcons(menu);
}

installHooks({
  requestRender, renderPanel, syncPanel, toast,
  ionChanged: changed, ionStatus: () => {}, ionLegend: legendShown, ionResults: () => { renderPanel(); V3D.draw(); }, ionDraw3d: () => V3D.refresh(), ionFit3d: () => { if (!V3D.active()) return false; V3D.fit(); return true; }, ionHistory: () => ({ history, future }),
  ionViewMenu: viewMenuShown, ionBounds: shapeBounds, ionBusy: () => SIM.busy, ionStop: stopFly, ionMenuIcons: menuIcons, needsShown,
});
// this tab is the JEKion one: JEKray's My files opens a JEKion bench here rather than in a new tab each time
if (!TEST_MODE && !EMBED && !window.name) window.name = 'jekion';
// the bench: restored from this browser, or the first one
const saved = restoreSaved();
loadProject(saved || demoProject());
setHistory([]); setFuture([]);
wireRender(); wirePointer(); wireActions({ scheduleSave, cloudChanged, saver }); wireSim(); wirePanels(); wirePicker(); wireOpen(); wireNews(); wireScripts(); wireDataExport(); wireIonAccount(); wireCloud(); wireShare(); wireView3d(); wireUsage(USAGE_CLICKS, 'jekion');
menuIcons(document); themeMenu(); viewMenuShown(); renderPanel(); updateUndoButtons();
setDrawnOnce(() => { usageDrawn(); });
usageStart(saved ? 'ion-restored' : 'ion-fresh');
if (!saved) fitView(); else requestRender();
requestSlice();
if (project.fly.auto && !TEST_MODE) flyNow();
// a share link opens the bench it names: #s=<id> (a short one, /i/<id> on the site) or #p=<the bench itself>
const shortLinkAt = !TEST_MODE && location.hash.match(/^#s=([A-Za-z2-7]{10})$/), longLinkAt = !TEST_MODE && location.hash.match(/^#p=([ik][A-Za-z0-9_-]+)/);
if (shortLinkAt || longLinkAt) { window.history.replaceState(null, '', location.pathname); if (shortLinkAt) openShortLink(shortLinkAt[1]); else openShareHash(longLinkAt[1]); }
if (!TEST_MODE) window.addEventListener('hashchange', () => { const sh = location.hash.match(/^#p=([ik][A-Za-z0-9_-]+)/), ss = location.hash.match(/^#s=([A-Za-z2-7]{10})$/); if (!sh && !ss) return; window.history.replaceState(null, '', location.pathname); if (sh) openShareHash(sh[1]); else openShortLink(ss[1]); });
// ?demo=<name> or #demo=<name> opens an example; #examples the gallery
const demo = !TEST_MODE && (location.hash + '&' + location.search).match(/[#?&]demo=([a-z0-9-]+)/);
// (a welcome to someone who came for nothing in particular, and not over anything the page has said since)
if (!saved && !demo && !TEST_MODE && !EMBED && !location.hash && !shortLinkAt && !longLinkAt) setTimeout(() => { if (!document.getElementById('toast').textContent) toast('Welcome to JEKion. This is an einzel lens: drag a tube, change its voltage, and the ions fly again. File › Import brings in a trap from CAD.'); }, 600);
if (demo) { window.history.replaceState(null, '', location.pathname); openDemo(demo[1]); }
if (!TEST_MODE && location.hash === '#examples') { window.history.replaceState(null, '', location.pathname); setTimeout(openGallery, 0); }
// #cloud=<id> (or #cloud=<id>@<version>, a copy of a version) opens a cloud bench; #benches opens JEKsuite, where the
// benches are; #new (JEKsuite's New, for someone with nowhere in the cloud to put it) starts a new bench
const cloudAt = !TEST_MODE && !EMBED && location.hash.match(/^#cloud=([A-Za-z0-9_-]+)(?:@(\d+))?$/), benchesAt = !TEST_MODE && !EMBED && location.hash === '#benches';
const cloudHash = async (cl, benches) => { window.history.replaceState(null, '', location.pathname); await accountLoaded; if (cl) openCloudBench(cl[1], cl[2] ? Number(cl[2]) : undefined); else if (benches) openCloudList(); };
if (cloudAt || benchesAt) cloudHash(cloudAt, benchesAt);
// (a bench that is nowhere but in this browser is said to be kept, with the way back to it)
const hubNew = () => {
  window.history.replaceState(null, '', location.pathname);
  const was = !cloud && (unsaved || savedHere()) && project.electrodes.length + project.ions.length + project.detectors.length ? { text: JSON.stringify(serialize()), name: project.name } : null;
  newProject();
  if (was) keptNote(was.name, 'File \u203a Earlier versions', () => { openProjectData(JSON.parse(was.text), was.name); markUnsaved(true); });
};
if (!TEST_MODE && !EMBED && location.hash === '#new') hubNew();
if (!TEST_MODE && !EMBED) window.addEventListener('hashchange', () => { const cl = location.hash.match(/^#cloud=([A-Za-z0-9_-]+)(?:@(\d+))?$/); if (cl || location.hash === '#benches') cloudHash(cl, location.hash === '#benches'); else if (location.hash === '#new') hubNew(); });
if (!TEST_MODE && !EMBED) wireVersionsLink();
// the tests' and the console's handle on the tool
window.JEKion = {
  version: APP_VERSION,
  load(d) { openProjectData(d, d && d.name, { fresh: true }); return project; },
  project: () => project, serialize, demoProject,
  select: selectOne, add: { electrode: addElectrode, ion: addIon, detector: addDetector },
  // the engines run here and now, on the page, for a project as data (the worker is bypassed)
  solve(P) { const A = buildArray(P); const cycles = solveArray(A); return { A, F: fieldSetOf(A, P), cycles }; },
  fly(P) { const S = this.solve(P); return Object.assign(flyAll(S.F, P), { F: S.F }); },
  trap(P, point, species) { const S = this.solve(P); return trapAnalysis(S.F, P, point, species || P.species); },
  potential(F, x, y, z, t) { return potentialAt(F.G, F.g, x, y, z, t || 0); },
  field(F, x, y, z, t) { const E = [0, 0, 0]; return eFieldAt(F.G, F.g, x, y, z, t || 0, E) ? E : null; },
  // the page's own run: a promise of the results, as the worker (or the page without one) gives them
  flyPage: async () => { await flyNow(); return SIM.result; },
  trapPage: () => trapNow(), sim: SIM, data: kinds => gatherIonData(project, SIM.result, SIM.trap, kinds), exportData,
  bodiesToElectrodes, runScript, checkpoint, changed, fitView, v3d: V3D, scheduleSave, setPotPlot, shareRoundTrip, openShareHash,
  cloud: { push: cloudPush, link: () => cloud, open: openCloudBench, list: openCloudList },
};
