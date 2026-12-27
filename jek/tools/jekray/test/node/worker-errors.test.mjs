/* An error in work done in the background, whatever threw it, is met once (TB-45). The Pound-Drever-Hall example opened in
   Gaussian beams, or changed to them, killed the browser's tab: its servo's loop is refused there, the bench could not be sent
   to the worker for want of the refused loop's drives, and the cavity's card asked again at each failure without end. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as acorn from '../../../shared/vendor/acorn.mjs';
import * as walk from '../../../shared/vendor/acorn-walk.mjs';
import { engine } from '../../headless.mjs';
await engine();
const { hooks } = await import('../../src/core/hooks.js'), TR = await import('../../src/engines/trace.js');
const { loadProject, setLightMode, getEl } = await import('../../src/state/elements.js');
const { solve } = await import('../../src/engines/elec.js'), { loopSent, loopTold, loopOf } = await import('../../src/engines/loop.js');
const PD = await import('../../src/engines/pd-cavity.js'), DF = await import('../../src/engines/diffraction.js');
const demo = JSON.parse(readFileSync(new URL('../../../demos/pdh-lock.jekray', import.meta.url)));

test('a bench whose servo loop is refused is sent to a worker, the refusal with it', () => {
  for (const mode of ['gauss', 'rays']) {
    loadProject(JSON.parse(JSON.stringify(demo))); setLightMode(mode); TR.setLastTraceKey(null); TR.traceScene(); solve();
    const sent = JSON.parse(JSON.stringify(loopSent()));
    assert.ok(sent.R.servos.servo.refused && sent.R.acts.length === 0, mode + ': ' + JSON.stringify(sent));
    assert.match(loopOf(getEl('servo')).notes.join(), /[Dd]iffracted field/, mode);
    // (and the worker's side takes it up)
    loopTold(sent); TR.setLastTraceKey(null); TR.traceScene();
    assert.ok(solve().out.get('servo#2').refused); loopTold(null);
  }
});

test('an answer that fails, or cannot be taken up, is not asked for again: the page does the work itself', async () => {
  const was = { fieldWorker: hooks.fieldWorker, fwRequest: hooks.fwRequest, fwGiveUp: hooks.fwGiveUp, syncPanel: hooks.syncPanel };
  const turn = () => new Promise(r => setTimeout(r, 0));
  loadProject({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, elements: [
    { type: 'source', id: 'S', name: 'Laser', x: -60, y: 0, angle: 0, wavelength: 633, gauss: true, w0: 0.5, width: 1, rays: 1, power: 1, pol: 'p' },
    { type: 'detector', id: 'D', name: 'Det', x: 40, y: 0, angle: 180, length: 10, material: 'custom', resp: 1 }] });
  try {
    for (const [what, reply] of [['refused', () => Promise.reject(new Error('no'))], ['not to be read', () => Promise.resolve({ get key() { throw new Error('bad answer'); } })]]) {
      let asked = 0, gone = false;
      TR.setLastTraceKey(null); TR.traceScene();
      Object.assign(hooks, { fieldWorker: () => (gone ? null : {}), fwRequest: () => (++asked > 50 ? new Promise(() => {}) : reply()), fwGiveUp: () => { gone = true; } });
      PD.setAnswersHere(false);
      const read = () => PD.detectorFieldResult(getEl('D'));
      // (a panel that reads it again as each answer lands, as the page's do)
      hooks.syncPanel = read;
      for (let i = 0; i < 40; i++) { read(); await turn(); }
      assert.equal(asked, 1, what + ': asked ' + asked + ' times');
      assert.ok(gone && read().mw > 0.99, what + ': read on the page');
      getEl('D').x += 1;
    }
  } finally { Object.assign(hooks, was); PD.setAnswersHere(true); }
});

/* every request to the field worker, read from the modules' syntax trees: what catches its failure gives the worker up (or,
   for the electronics and the steady state, turns their own work over to the page for good) before anything asks again */
test('every request to the worker has a catch that ends the asking', () => {
  const src = new URL('../../src/', import.meta.url), seen = [], bad = [];
  for (const dir of ['core', 'engines', 'ui', 'page', 'io']) for (const f of readdirSync(new URL(dir + '/', src)).filter(q => q.endsWith('.js'))) {
    const text = readFileSync(new URL(dir + '/' + f, src), 'utf8'); if (!text.includes('fwRequest(')) continue;
    walk.fullAncestor(acorn.parse(text, { ecmaVersion: 2024, sourceType: 'module' }), (n, _, up) => {
      if (n.type !== 'CallExpression' || (n.callee.name || n.callee.property?.name) !== 'fwRequest') return;
      const at = dir + '/' + f + ' ' + text.slice(n.start, n.start + 40).replace(/\s+/g, ' ');
      seen.push(at);
      // the failure's handler: a .catch(h) or a .then(a, h) up the chain, or, awaited, the async function's own
      const ends = up.filter(q => q.type === 'CallExpression' && q.callee.type === 'MemberExpression' && (q.callee.property.name === 'catch' || q.callee.property.name === 'then' && q.arguments[1]))
        .map(q => q.arguments[q.arguments.length - 1]).map(h => text.slice(h.start, h.end));
      // (a study's, asked once a step: core/study.js; an ask kept beside the one that takes it up, strehlAhead's)
      if (up.some(q => q.type === 'CallExpression' && q.callee.name === 'studyAnswer') || /strehlAhead/.test(text.slice(Math.max(0, n.start - 120), n.start))) return;
const END = /fwGiveUp\(|\.failed = true|FIGS\.bad = T|take\(null\)|keep\(fibreSPM/;
      // (kept by a name first: what follows that name's .then)
      const kept = up.findLast(q => q.type === 'VariableDeclarator' && q.id.name && !/Function/.test(q.init.type));
      if (kept) { const k = text.indexOf(kept.id.name + '.then(', n.end); if (k > 0 && END.test(text.slice(k, k + 3000))) return; }
      if (!ends.some(h => END.test(h))) bad.push(at);
    });
  }
  assert.ok(seen.length >= 20, seen.length + ' requests'); assert.deepEqual(bad, []);
});
