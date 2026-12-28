// The tests shared out over CI's machines: every one of them in exactly one part, and CI running all the parts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { WEIGHTS, parsePart, shareOf } from '../ci-parts.mjs';

const files = readdirSync(import.meta.dirname).filter(f => f.endsWith('.test.mjs'));

test('each test is in one part and one only, new ones too', () => {
  for (const [names, w] of [[[...files, 'new-1.test.mjs', 'new-2.test.mjs'], WEIGHTS.node], [[...Object.keys(WEIGHTS.browser), 'A new group'], WEIGHTS.browser], [['a', 'b', 'c'], {}]]) {
    for (const n of [1, 2, 3, 4, 7]) {
      const got = Array.from({ length: n }, (_, i) => shareOf(names, w, { i: i + 1, n })).flat();
      assert.deepEqual(got.sort(), [...names].sort());
    }
    assert.deepEqual(shareOf([...names].reverse(), w, { i: 1, n: 3 }).sort(), shareOf(names, w, { i: 1, n: 3 }).sort());   // whatever the order
  }
  assert.deepEqual(shareOf(files, WEIGHTS.node, null), files);
});

test('a part that is not one is refused, not run as nothing', () => {
  assert.deepEqual(parsePart('2/4'), { i: 2, n: 4 }); assert.equal(parsePart(null), null);
  for (const bad of ['', '0/4', '5/4', '2', '2/', 'x']) assert.throws(() => parsePart(bad));
});
