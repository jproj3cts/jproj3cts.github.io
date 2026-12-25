/* The page's first paint is in the theme chosen: page.html sets it before anything is drawn, the app only once its code,
   further down a large page, has loaded (it opened light and turned dark). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../../page.html', import.meta.url), 'utf8');
test('the page is in its theme from its first line: dark, or what was chosen', () => {
  const first = (/<html[^>]*data-rt-theme="(\w+)"/.exec(page) || [])[1], code = (/<script id="jekTheme">([\s\S]*?)<\/script>/.exec(page) || [])[1];
  assert.equal(first, 'dark'); assert.ok(code);
  assert.ok(page.indexOf('id="jekTheme"') < page.indexOf('<style'), 'before the styles');
  const opens = (kept, sysDark, hash = '') => {
    const el = { dataset: { rtTheme: first } };
    new Function('localStorage', 'matchMedia', 'document', 'location', code)({ getItem: k => (k === 'jekray-theme' ? kept : null) }, () => ({ matches: sysDark }), { documentElement: el }, { hash, search: '' });
    return el.dataset.rtTheme;
  };
  assert.deepEqual([opens(null, false), opens('dark', false), opens('light', true), opens('system', true), opens('system', false), opens(null, true, '#test')], ['dark', 'dark', 'light', 'dark', 'light', 'light']);
});
