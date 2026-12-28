// A sweep of a bench with a servo's loop closed (TB-72): what a loop leaves in memory, and what of its work is done once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine } from '../../headless.mjs';

const E = await engine();
const { levelsKept } = await import('../../src/engines/elec.js'), { DET_FIELDS } = await import('../../src/engines/pd-cavity.js'), L = await import('../../src/engines/loop.js'), { digest } = await import('../../src/core/digest.js'), SW = await import('../../src/ui/sweeps.js');
const load = () => { const P = JSON.parse(readFileSync(new URL('../usersim/files/power-lock.jekray', import.meta.url))); P.light = { rays: false, envelope: false, field: true }; E.EL.loadProject(P); };
const solve = () => { const n = DET_FIELDS.n; E.TRACE.traceScene(); return DET_FIELDS.n - n; };

test('a loop keeps each level of light by a short name, and works its field out once', () => {
  load();
  const was = levelsKept(), reads = solve(), now = levelsKept(), n = now.n - was.n, evals = L.loopGive().R.evals;
  assert.ok(evals > 5 && n > 5, evals + ' traces, ' + n + ' levels');
  assert.ok((now.chars - was.chars) / n < 100, 'a level has a name of ' + (now.chars - was.chars) / n + ' characters');
  assert.ok(reads < 1.5 * evals + 5, reads + ' fields for ' + evals + ' traces');
});
test('a loop solved elsewhere for the same bench is taken up, not solved again; one of another bench is not', () => {
  load(); solve();
  const o = structuredClone(L.loopGive()), full = (load(), solve());
  load(); L.loopTake(o);
  const taken = solve();
  assert.ok(taken < full / 4, taken + ' fields with the answer, ' + full + ' without');
  assert.deepEqual(L.loopGive().R.servos, o.R.servos);
  load(); L.loopTake(Object.assign({}, o, { said: o.said + ' ' }));
  assert.equal(solve(), full);
});
test('the names tell apart what differs anywhere', () => {
  const s = 'x'.repeat(5000) + '[0.25,1]', seen = new Set([digest(s)]);
  for (let i = 0; i < s.length; i++) seen.add(digest(s.slice(0, i) + 'y' + s.slice(i + 1)));
  for (let i = 0; i < 20000; i++) seen.add(digest('beam ' + i));
  assert.equal(seen.size, 1 + s.length + 20000);
  assert.equal(digest(s), digest(s.slice(0, 9) + s.slice(9)));
});
test('a sweep there and back has each place worked out once, one that only goes there every step', () => {
  const sine = { min: 0, max: 1, freq: 0.5, phase: 0, wave: 'sine' }, all = Array.from({ length: 24 }, (_, i) => i);
  const { once, again, twins } = SW.stepsOnce(all, i => SW.stepValue(sine, i, 24, 2));
  assert.equal(once.length, 13);
  assert.deepEqual([...twins.values()].flat().sort((a, b) => a - b), all);
  assert.deepEqual([...once, ...again].sort((a, b) => a - b), all);
  assert.equal(SW.stepsOnce(all, i => SW.stepValue({ ...sine, wave: 'ramp' }, i, 24, 2)).once.length, 24);
});
test('the time left is said from the first step, and by the steps themselves once each worker has done one', () => {
  const C = SW.poolClock(4);
  C.first(30000);
  for (const W of ['a', 'b', 'c', 'd']) C.step(W, 0);
  assert.equal(C.left(8, 0), 90);                      // (eight to start and four at work, four at once, 30 s each)
  for (const W of ['a', 'b', 'c', 'd']) C.step(W, 40000);
  assert.equal(C.left(4, 40000), 80);
});
