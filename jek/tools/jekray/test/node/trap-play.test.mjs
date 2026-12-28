// A sweep of a trapped particle paused and played again (TB-73): its kept steps are found, and a trap that is not to be
// solved now is not begun again and again by the panel that reads it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine } from '../../headless.mjs';

const E = await engine();
const S = await import('../../src/ui/scatter.js');

test('a trap read by the panel while its sweep is not yet playing is not begun again without end', () => {
  E.EL.loadProject(JSON.parse(readFileSync(new URL('../../../demos/levitated-trap.jekray', import.meta.url))));
  const el = { id: 'rod', name: 'Rod', type: 'particle', scatAt: 'own' }, W = { list: [], n: 24, live: () => { asked++; return false; }, valueAt: () => 0, traps: new Map() };
  let asked = 0, read = 0;
  S.scatWork.sweep = W; S.scatWork.inSweep = () => true;
  // (a panel that asks for the run every time it is drawn, as the Trap tab does; stopped here before the stack is full)
  const was = globalThis.document, box = { _refs: [{ node: {}, sync() { if (++read < 200) S.trapRun(el, W); } }], style: {} };
  globalThis.document = { activeElement: null, getElementById: id => (id === 'swPlayList' ? box : null), querySelector: () => null, querySelectorAll: () => [] };
  try { S.trapRun(el, W); } catch { /* counted below */ } finally { globalThis.document = was; S.scatWork.sweep = null; S.scatWork.inSweep = () => false; }
  assert.ok(read < 5, 'the panel was drawn ' + read + ' times for a trap not solved');
  assert.equal(W.traps.get(el.id).i, 0);
});

const { scatStore, trapKeep, trapKeyOf } = await import('../../src/engines/scatter.js');

test('the steps of a sweep played again after a pause are found, not solved again; those of another bench are', async () => {
  const el = { id: 'rod' }, bench = (y, power) => JSON.stringify({ elements: [{ id: 'rod', y }, { id: 'laser', power }] }), list = [[el, 'y']];
  let asked = [];
  const ask = async (id, proj, sets, trace, kind) => { asked.push(kind + sets[0][2]); const key = 'rod|' + proj + sets[0][2] + '|scat'; if (kind === 'trap') trapKeep(trapKeyOf(key), { z: 1 }); else scatStore(key, { sca: 1 }, null); return { key }; };
  const play = async (y, power) => { asked = []; for (const kind of ['scatter', 'trap']) { S.solvedFor(list, bench(y, power)); for (const v of [0, 1, 2]) assert.equal(await S.solveStep(kind, 'rod', bench(y, power), [['rod', 'y', v]], false, ask), true); } return asked.length; };
  assert.equal(await play(0, 5), 6, 'first play: each solved once');
  assert.equal(await play(1.3, 5), 0, 'played again, paused at another step: none solved again');
  assert.equal(await play(1.3, 6), 6, 'another power is another bench');
  assert.equal(await play(1.3, 5), 6, 'and the first bench is not mistaken for it');
});
