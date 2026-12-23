/* The page's own append(), replaceChildren() and their like print a null, an undefined or a false they are given as the
   word (US-12, US-80, US-108): only h() leaves those out. No app's module may hand them one: `cond ? x : null` and
   `cond && x` go through h(), a filter, or an if. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parse } from '../../build.mjs';
import * as walk from '../../vendor/acorn-walk.mjs';

const TAKES = new Set(['append', 'prepend', 'replaceChildren', 'before', 'after', 'replaceWith']);
/* put right with US-80: this line goes when that is merged */
const WAITING = 'jekray/src/ui/parts/waveplate.js';
/* can this argument come out as null, undefined or false, by what is written? */
const none = n => n.type === 'Literal' ? n.value === null || n.value === false : n.type === 'Identifier' ? n.name === 'undefined'
  : n.type === 'ConditionalExpression' ? none(n.consequent) || none(n.alternate) : n.type === 'LogicalExpression' ? n.operator === '&&' || none(n.right)
  : n.type === 'SpreadElement' ? n.argument.type === 'ArrayExpression' && n.argument.elements.some(e => e && none(e)) : false;
export function nullsGiven(text) {
  const out = [];
  walk.simple(parse(text), { CallExpression(n) {
    const c = n.callee;
    if (c.type === 'MemberExpression' && !c.computed && TAKES.has(c.property.name)) for (const a of n.arguments) if (none(a)) out.push(text.slice(0, a.start).split('\n').length + ': ' + c.property.name + '(\u2026 ' + text.slice(a.start, a.end).replace(/\s+/g, ' ').slice(0, 80));
  } });
  return out;
}
test('the check sees what it is for', () => {
  for (const bad of ['a.append(x ? y : null)', 'a.replaceChildren(h(1), x && y)', 'a.prepend(null)', 'a.append(...[x ? y : null])', 'a.append(x ? y : z ? w : undefined)']) assert.equal(nullsGiven(bad).length, 1, bad);
  for (const ok of ['a.append(x || y)', "a.append(x ? y : '')", 'a.append(h(1, null, x ? y : null))', 'a.append(...[x && y].filter(Boolean))', 'if (x) a.append(y)']) assert.equal(nullsGiven(ok).length, 0, ok);
});
test('no module hands the page a null to print', () => {
  const root = new URL('../../../', import.meta.url), bad = [];
  for (const app of ['jekray', 'jekion', 'jekfilm', 'jekcad', 'jeksuite']) {
    const src = new URL(app + '/src/', root);
    for (const f of readdirSync(src, { recursive: true })) if (/\.js$/.test(f) && !/wasm-bin|news-data/.test(f)) {
      const text = readFileSync(new URL(f.replace(/\\/g, '/'), src), 'utf8');
      if (app + '/src/' + f.replace(/\\/g, '/') !== WAITING) for (const b of nullsGiven(text)) bad.push(app + '/src/' + f + ':' + b);
    }
  }
  assert.deepEqual(bad, []);
});
