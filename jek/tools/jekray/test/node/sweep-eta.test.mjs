/* The time left on a sweep's field, its steps worked out several at once: none until each worker has finished a step (the
   first in says nothing of the rest: 1 min 40 s, then 13 min 40 s, were read off a render of six), then the time the
   steps to start and those at work will take. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
await engine();
const { poolClock, sweepEta } = await import('../../src/ui/sweeps.js');

/* a render of so many steps on so many workers, each step's time its own; look(now, left) as each comes in */
function render(n, P, ms, look) {
  const C = poolClock(P), end = new Map(); let next = 0, now = 0;
  for (let w = 0; w < P && next < n; w++) { C.step(w, 0); end.set(w, ms(next++)); }
  while (end.size) {
    const [w, t] = [...end].reduce((a, b) => (b[1] < a[1] ? b : a)); now = t;
    if (next < n) { C.step(w, now); end.set(w, now + ms(next++)); } else { C.step(w, now, false); end.delete(w); }
    look(now / 1000, C.left(n - next, now));
  }
  return now / 1000;
}

test('nothing is said until each worker has finished a step, and then the time that is left, within a step', () => {
  for (const [n, P, ms] of [[24, 8, () => 60000], [24, 4, i => 60000 + 6000 * ((i * 7) % 5 - 2)], [41, 6, i => 9000 + 500 * (i % 3)]]) {
    const L = [], T = render(n, P, ms, (now, left) => L.push([now, left]));
    assert.ok(L.slice(0, P - 1).every(([, l]) => Number.isNaN(l)), 'said early');
    const said = L.filter(([, l]) => !Number.isNaN(l));
    assert.ok(said.length >= n - 2 * P, said.length + ' of ' + n + ' said');
    for (const [now, left] of said) assert.ok(Math.abs(left - (T - now)) < 1.05 * Math.max(ms(0), ms(1), ms(2)) / 1000, `${n} steps on ${P}, at ${now} s: ${left} s, not ${T - now}`);
  }
});
test('a render is said in that time, and one without workers as before', () => {
  const C = poolClock(2), j = { t0: 0, i0: 0, i: 1, n: 24, clock: C, left: () => 20 };
  C.step('a', performance.now() - 30000); C.step('b', performance.now() - 28000); C.step('a');
  assert.equal(sweepEta(j), '');
  C.step('b');
  assert.match(sweepEta(j), /^about [45] min( \d+ s)? left$/);         // (20 to start and 2 at work, 29 s each, two at once)
  assert.match(sweepEta({ t0: performance.now() - 20000, i0: 0, i: 2, n: 12 }), /^about 1 min 40 s left$/);
});
test('steps kept from before a pause, which come in at once, do not make the time left too short', () => {
  const C = poolClock(2); let t = 0;
  for (const W of ['a', 'b', 'a', 'b']) { C.step(W, t); t += 20; C.skip(W); }
  C.step('a', t); C.step('b', t);
  assert.ok(Number.isNaN(C.left(10, t + 1000)), 'said from the kept steps');
  C.step('a', t + 30000); C.step('b', t + 30000);
  assert.ok(Math.abs(C.left(10, t + 30000) - 180) < 1, 'ten to start and two at work, two at once, 30 s each');
});
test('the time left does not climb while a step is at work, however long it takes', () => {
  const C = poolClock(1); C.step(0, 0); C.step(0, 4000);
  let was = C.left(22, 4000);
  assert.equal(was, 4 * 23);
  for (let t = 4500; t < 30000; t += 500) { const l = C.left(22, t); assert.ok(l <= was && l >= 88, `${l} s after ${was} s`); was = l; }
});
