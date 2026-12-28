/* A bench left playing: each moment's light is its own, and only the last few are kept, those worked out in the worker too
   (engines/steady.js). They were all kept, and a bench of 24 driven parts went from 29 pictures a second to 19 in ten minutes. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const { traceScene, setLastTraceKey, setLoadGen } = await import('../../src/engines/trace.js');
const { elecExtra, keyInLook } = await import('../../src/engines/elec.js');
const { portsOf } = await import('../../src/engines/fibre.js');
const { STEADY, steadyJob, steadyNow } = await import('../../src/engines/steady.js');
const { CLOCK } = await import('../../src/state/clock.js');
const { hooks } = await import('../../src/core/hooks.js');

const port = (id, name) => { const E = getEl(id), X = elecExtra(E); return portsOf(E).length - X.length + X.findIndex(p => p.name === name); };
const bench = (name, fibres) => ({ format: 'jekray', version: 1, name, light: { rays: false, envelope: true, field: false }, fibres, elements: [
  { type: 'source', id: 'L', name: 'L', x: -100, y: 0, angle: 0, wavelength: 1550, power: 1, gauss: true, w0: 0.3, z0: 0 },
  { type: 'eom', id: 'M', name: 'M', x: 0, y: 0, angle: 0, emode: 'amplitude', bias: 0, vpi: 5, fm: 1000, beta: 0, length: 6 },
  { type: 'screen', id: 'S', name: 'S', x: 200, y: 0, angle: 180, length: 20 },
  { type: 'elec', kind: 'sig', id: 'G', name: 'G', x: 0, y: 90, angle: 0, wave: 'sine', f: 1, amp: 2, offset: 0 }, { type: 'elec', kind: 'sig', id: 'H', name: 'H', x: 40, y: 90, angle: 0, wave: 'sine', f: 1e6, amp: 1, offset: 0 },
  { type: 'eom', id: 'N', name: 'N', x: 50, y: 0, angle: 0, emode: 'amplitude', bias: 0, vpi: 5, fm: 1000, beta: 0, length: 6 }] });

test('of a bench seen moving, the page keeps the light of its last few moments, and no more', async () => {
  loadProject(bench('a', []));
  loadProject(bench('b', [['G', 'M'], ['H', 'N']].map(([g, m]) => ({ a: [g, 0], b: [m, port(m, 'mod')], wire: true }))));
  setLastTraceKey(null); traceScene();
  const was = { ...CLOCK }, had = { w: hooks.fieldWorker, r: hooks.fwRequest, a: hooks.answered }; let asked = 0;
  try {
    hooks.fieldWorker = () => true; hooks.answered = () => {};
    hooks.fwRequest = async (_, kind, job) => { asked++; return steadyJob(job); };
    STEADY.kept.clear(); setLoadGen(7);
    Object.assign(CLOCK, { on: new Map([['G', null], ['H', null]]), slow: false, rate: 1 });
    for (let i = 0; i < 60; i++) {
      CLOCK.at = i * 0.013; setLastTraceKey(null); traceScene();
      STEADY.slow = setLoadGen(7); setLastTraceKey(keyInLook()); steadyNow(); await new Promise(r => setTimeout(r, 0));
    }
    assert.equal(asked, 60, 'every moment is a light of its own');
    assert.ok(STEADY.kept.size <= 24, STEADY.kept.size + ' kept');
  } finally { Object.assign(CLOCK, was); hooks.fieldWorker = had.w; hooks.fwRequest = had.r; hooks.answered = had.a; STEADY.kept.clear(); }
});
