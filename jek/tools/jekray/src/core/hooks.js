import { appHooks } from '../../../shared/core/app-hooks.js';

/* ==========================================================================
   Hooks: what the engines tell the page, and what they ask of it. The page installs its own at
   boot (ui/boot.js); without a page (the field worker, the Node tests) these do nothing, so
   core/, state/ and engines/ never reach for the DOM themselves. The build checks that they
   import nothing from ui/, io/ or page/.
   ========================================================================== */
// The bench adds its own callbacks to the same object that the page wires at boot.
export const hooks = Object.assign(appHooks, {
  appName: 'JEKray',
  // boxes (ui/boxes.js; core/boxes.js): a group under a cover with a floor of its own. What the bench asks of them:
  // kept right after a change, drawn, a covered one's parts out of sight and its cover met in their place, its members
  // (picked as one), its menu rows and panel, where a covered one shows a port, a wire inside it hidden, its frame for
  // the 3D view, its turning handle, its frame turned with its parts, and the floor a part stands on (0: the table)
  boxChanged() {}, boxDraw() {}, boxPanel: () => false,
  boxHidden: () => false, boxHit: () => null, boxGroup: () => null, boxMenu: () => [],
  boxPort: () => null, boxPortVisible: () => true, boxWireHidden: () => false,
  boxFrames: () => [], boxTurnDraw() {}, boxTurnAt: () => null, boxTurned() {}, boxFloor: () => 0, boxWalls() {},
  boxSave() {}, boxUpdate() {}, boxNewer: () => null, boxInsert() {}, boxOpened() {},
  // the page redraws, or rebuilds a panel, after something the engines worked out
  requestRender() {}, renderPanel() {}, renderPanelsRound() {}, syncPanel() {}, showActivityNow() {}, cavityLater() {},
  benchStyleShown() {}, view3dReset() {},
  // an exercise on the bench (ui/challenge.js): drawn, read after each render, a part's panel limited, a change counted
  exerciseDraw() {}, exerciseTick() {}, exercisePanel() {}, exerciseStep() {},
  // the line under a part's name in its panel: what it reads now (ui/optimise.js partHeadline)
  partHeadline: () => '',
  readTab: () => 'figs',                // which of a part's readout tabs opens with its Readout (ui/panels.js)
  // what the page is doing meanwhile
  playing: () => false,                 // a sweep is playing
  byHand: () => false,                  // a part is being moved by hand
  sweepJob: () => null,                 // a sweep's field is being rendered
  fieldHeld: () => false,               // a sweep plays while its field is still rendered: none shown
  scatHeld: () => false,                // a sweep plays while its particles' scattering is still solved: none shown
  frames: () => null,                   // the sweep's rendered frames: { bench, screens, closeup } Maps
  // the particle-in-cavity solves still being checked (engines/scatter-cavity.js): on where there is no page to say
  cavExperimental: () => true,
  // a particle's scattering for the bench as it is now, asked of its own worker for a study: a promise of it kept, or null
  scatterAsk: () => null,
  // how far a servo's loop or a drive's levels are, said as they go (engines/loop.js, elec.js; worker/main.js, for the bar)
  jobSaid() {},
  // the field worker, when the page has one
  fieldWorker: () => null, fwRequest: () => Promise.reject(new Error('no field worker')), fwDrop() {}, fwMismatch() {}, fwGiveUp() {},
  // a worker's answer taken up: the panels and the bench drawn with it, in a turn of their own
  answered: () => queueMicrotask(() => { hooks.syncPanel(); hooks.requestRender(); }),
  // the bench's accuracy set: the fields under way were for the old one
  accuracySet() {},
  // the bench linked to a cloud bench, or unlinked (io/cloud.js cloudLink): what goes with it (io/film-coats.js)
  cloudLinked() {},
  // the bench changed: a face the Coating designer put a coating on may have lost it (io/film-coats.js)
  facesChanged() {},
  // a screen's figures, or a photodiode's, are being worked out in the worker, or are asked of it now (page/workers.js): not to be read yet
  figWaits: () => false,
  // mods run in their sandbox on the page
  modAsk: () => Promise.reject(new Error('no modules here')),
});
