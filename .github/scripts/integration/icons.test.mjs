/* The line drawings of the apps' menus and bars (shared/ui/icons.js): every one a page or a module asks for by name is
   drawn, and a shared name is drawn anew only where an app means something else by it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { SHARED_ICONS } from '../../../jek/tools/shared/ui/icons.js';

const tools = fileURLToPath(new URL('../../../jek/tools/', import.meta.url));
const APPS = { jekray: ['src/io/packs.js', 'MENU_ICONS', []], jekion: ['src/ui/boot.js', 'MENU_ICONS', []], jekfilm: ['src/ui/bar.js', 'FILM_ICONS', []], jekcad: ['src/ui/app.js', 'CAD_ICONS', []] };
const ownOf = app => { const [f, n] = APPS[app], s = readFileSync(join(tools, app, f), 'utf8'), i = s.indexOf('const ' + n), body = s.slice(s.indexOf('{', i), s.indexOf('\n};', i) + 2); return { body, own: new Function('SHARED_ICONS', 'return ' + body)({}) }; };
const files = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(join(d, e.name)) : /\.js$/.test(e.name) && !/^(worker-)?main\.js$|news-data/.test(e.name) ? [join(d, e.name)] : []);

for (const app of Object.keys(APPS)) test(app + ': every icon asked for is drawn, and a shared one as the others draw it', () => {
  // (blank: a row that only keeps its place in line)
  const { body, own } = ownOf(app), all = { ...SHARED_ICONS, ...own };
  assert.match(body, /\.\.\.SHARED_ICONS/);
  const asked = new Set([...readFileSync(join(tools, app, 'page.html'), 'utf8').matchAll(/data-icon="([^"]+)"/g)].map(m => m[1]));
  for (const f of files(join(tools, app, 'src'))) for (const m of readFileSync(f, 'utf8').matchAll(/'data-icon': '([\w-]+)'/g)) asked.add(m[1]);
  assert.ok(asked.size > 5);
  assert.deepEqual([...asked].filter(k => k !== 'blank' && !all[k]), [], 'asked for, and drawn nowhere');
  for (const [k, d] of Object.entries(own)) assert.notEqual(d, SHARED_ICONS[k], k + ' is the shared one, written again');
});
