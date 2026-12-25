/* The examples' search (File \u203a Examples): "experiment" found none, though most of them are one. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine } from '../../headless.mjs';
await engine();
const { EXAMPLES, exampleHit } = await import('../../src/ui/news.js');
const find = q => [...new Set(EXAMPLES.flatMap(([g, , list]) => list.filter(E => exampleHit(g, E, q)).map(E => E[0])))];

test('a search finds an example by what it is, its other names, and words in any order', () => {
  const whole = find('experiment');
  for (const id of ['michelson', 'youngs-double-slit', 'pdh-lock', 'saturated-absorption', 'levitated-trap']) assert.ok(whole.includes(id), id);
  assert.ok(!whole.includes('plano-convex'), 'a lens on its own is not one');
  assert.deepEqual(find('SHG'), ['frequency-doubling']);
  assert.deepEqual(find('rubidium dipole'), ['dipole-trap']);
  assert.deepEqual(find('lock pound'), ['pdh-lock']);
  for (const q of ['lens focus', 'focal lens', 'focusing lens']) assert.ok(find(q).includes('plano-convex'), q + ': ' + find(q));
});
test('titles, lines and groups as before; nothing for nonsense; everything for nothing', () => {
  assert.deepEqual(find('fringes'), ['michelson', 'youngs-double-slit']);
  assert.ok(find('nonlinear optics').includes('frequency-doubling'));
  assert.deepEqual(find('zzz'), []);
  assert.equal(find('').length, new Set(EXAMPLES.flatMap(g => g[2].map(E => E[0]))).size);
});
test('search words are only for examples there are', () => {
  const src = readFileSync(new URL('../../src/ui/news.js', import.meta.url), 'utf8'), body = src.slice(src.indexOf('const EXAMPLE_WORDS = {'), src.indexOf('/* does an example answer'));
  const ids = new Set(EXAMPLES.flatMap(g => g[2].map(E => E[0]))), keys = [...body.matchAll(/(?:^|, )\s*'?([\w-]+)'?: '/gm)].map(m => m[1]);
  assert.ok(keys.length > 30); assert.deepEqual(keys.filter(k => !ids.has(k)), []);
});
