/* Sharing the tests out over several machines (CI): part i of n of a list, by what each item took when it was last
   measured (weights.json). Every part works its share out of the same whole list, so each item is in exactly one part,
   one added since the weights were measured too. test/node/ci-parts.test.mjs holds it to that. */
import { readFileSync } from 'node:fs';

export const WEIGHTS = JSON.parse(readFileSync(new URL('weights.json', import.meta.url), 'utf8'));

/** '2/4' -> { i: 2, n: 4 }; null for none; anything else is an error, never a run of nothing */
export function parsePart(s) {
  if (s === null || s === undefined) return null;
  const m = /^(\d+)\/(\d+)$/.exec(s), i = m && +m[1], n = m && +m[2];
  if (!m || i < 1 || i > n) throw new Error('--part takes i/n, such as 2/4, not ' + s);
  return { i, n };
}

/** the names of part i of n: the heaviest first, each to the part with least so far */
export function shareOf(names, weights, part) {
  if (!part) return names;
  const typical = Object.values(weights).sort((a, b) => a - b)[Object.keys(weights).length >> 1] || 1;
  const w = g => weights[g] || typical, parts = Array.from({ length: part.n }, () => ({ t: 0, g: new Set() }));
  for (const g of [...new Set(names)].sort((a, b) => w(b) - w(a) || (a < b ? -1 : 1))) {
    const p = parts.reduce((m, x) => x.t < m.t ? x : m); p.g.add(g); p.t += w(g);
  }
  return names.filter(g => parts[part.i - 1].g.has(g));
}
