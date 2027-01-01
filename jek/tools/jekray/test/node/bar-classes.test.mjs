/* The classes the menu bar takes on as it runs out of room are its own: one of them was the close button's too, and the
   whole bar went red under the pointer (NB-56). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');

test('no class the bar takes on when it is narrow has a rule of anything else', () => {
  const names = read('src/ui/tours.js').match(/bar\.classList\.remove\(('rt-short'.*?'rt-least')\)/)[1].match(/rt-[\w-]+/g);
  assert.ok(names.length >= 5, names.join());
  const css = (read('style.css') + read('../shared/base.css')).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const n of names) for (const m of css.matchAll(new RegExp('[^\\s,{}]*\\.' + n + '(?![\\w-])[^\\s,{]*', 'g'))) assert.match(m[0], /^\.rt-bar\./, n + ' in ' + m[0]);
});

test('the logo opens the product page in a tab of its own, not over the bench (visit F9E)', () => {
  const a = /<h1 class="rt-title"><a ([^>]*)>/.exec(read('page.html'))[1];
  assert.match(a, /target="_blank"/); assert.match(a, /rel="noopener"/);
});
