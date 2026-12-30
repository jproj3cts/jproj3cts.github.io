import { TEST_MODE } from '../../../shared/core/runtime.js';
import { appStoreKey } from '../core/constants.js';
import { popState } from '../engines/beam-tree.js';
import { requestRender } from './render.js';

/* ---------- Where the 2D diffracted field is worked out ----------
   On the processor (the compiled kernels, in the field workers), on the graphics card (WebGPU, engines/field-gpu.js),
   or on whichever is likely quicker for the bench, as it starts: Settings \u203a Field rendering. The card's fields are for
   what the page draws and plays; the optimiser, tolerancing, scripts and the data export keep to the processor, whose
   numbers are the ones checked. The choice goes with each request to a field worker (args.card), which falls back to the
   processor where the card cannot take the run, or gets it wrong (engines/field-card.js). */
const FIELD_ON_KEY = appStoreKey('jek-raytracer-field-on'), FIELD_ON = ['cpu', 'card', 'auto'];
let fieldOn = (() => { try { const v = localStorage.getItem(FIELD_ON_KEY); return FIELD_ON.includes(v) ? v : 'auto'; } catch (err) { return 'auto'; } })();
/* (tests) a choice for a test: the suite's own fields are the processor's */
let fieldOnTest = null;
export const fieldCardMode = () => fieldOnTest || (TEST_MODE ? 'cpu' : fieldOn);
/* what a field worker is told: 'card', 'auto', or nothing (the processor) */
export const fieldCardArg = () => { const m = fieldCardMode(); return m === 'cpu' ? undefined : m; };
/* what the last field shown was worked out on: null (the processor), or { reads, name, soft } */
export const fieldCardLast = { card: null, gpu: undefined };
export function fieldCardNote(o) { fieldCardLast.card = (o && o.card) || null; if (o && o.gpu !== undefined) fieldCardLast.gpu = o.gpu; fieldCardShown(); }
export function setFieldOn(v, test) {
  if (test) fieldOnTest = FIELD_ON.includes(v) ? v : null;
  else if (!FIELD_ON.includes(v)) return;
  else { fieldOnTest = null; fieldOn = v; try { localStorage.setItem(FIELD_ON_KEY, v); } catch (err) { /* not kept: fine */ } }
  // the field as it stands was worked out the other way: asked for again
  popState.key = ''; popState.job = null;
  fieldCardShown(); requestRender();
}
export function fieldCardShown() {
  const m = fieldCardMode(), G = typeof navigator !== 'undefined' && !navigator.gpu ? null : fieldCardLast.gpu;
  for (const k of FIELD_ON) {
    const b = document.getElementById('btnFieldOn' + k[0].toUpperCase() + k.slice(1));
    if (!b) continue;
    b.setAttribute('aria-checked', String(m === k));
    if (k !== 'card') continue;
    b.disabled = G === null || !!(G && G.bad);
    b.title = G === null ? 'This browser has no graphics card it can use (WebGPU): the field is worked out on the processor' : G && G.bad ? 'The graphics card got a field wrong, so the processor works them out until the page is opened again (' + G.bad + ')'
      : 'The 2D diffracted field on the graphics card, for what is drawn and played' + (G ? ' (' + [G.vendor, G.arch].filter(Boolean).join(' ') + (G.soft ? ', a software renderer: slower than the processor' : '') + ')' : '');
  }
}
export function wireFieldCard() {
  for (const k of FIELD_ON) {
    const b = document.getElementById('btnFieldOn' + k[0].toUpperCase() + k.slice(1));
    if (b) b.addEventListener('click', () => setFieldOn(k));
  }
  fieldCardShown();
}
