import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as acorn from '../../../jek/tools/shared/vendor/acorn.mjs';
import * as walk from '../../../jek/tools/shared/vendor/acorn-walk.mjs';

test('nothing the page builds is handed a null to print: append(\u2026 : null) writes the word', () => {
  // (h() leaves a null child out; the DOM's own append, replaceChildren and the rest write "null". A part left out is spread: ...(on ? [x] : []))
  const found = [], none = e => e.type === 'Literal' && e.value === null || e.type === 'Identifier' && e.name === 'undefined' || e.type === 'ConditionalExpression' && (none(e.consequent) || none(e.alternate)) || e.type === 'LogicalExpression' && (e.operator === '&&' || none(e.right));
  for (const app of ['jekray', 'jekion', 'jeksuite', 'jekfilm', 'jekcad', 'shared']) {
    const dir = new URL('../../../jek/tools/' + app + (app === 'shared' ? '/' : '/src/'), import.meta.url);
    for (const f of fs.readdirSync(dir, { recursive: true })) {
      if (!f.endsWith('.js') || f === 'main.js' || f === 'worker-main.js') continue;
      walk.simple(acorn.parse(fs.readFileSync(new URL(f, dir), 'utf8'), { ecmaVersion: 'latest', sourceType: 'module', locations: true }), { CallExpression(n) {
        if (n.callee.type === 'MemberExpression' && ['append', 'prepend', 'replaceChildren', 'before', 'after', 'replaceWith'].includes(n.callee.property.name)) for (const a of n.arguments) if (none(a)) found.push(app + '/' + f + ':' + a.loc.start.line);
      } });
    }
  }
  assert.deepEqual(found, []);
});
