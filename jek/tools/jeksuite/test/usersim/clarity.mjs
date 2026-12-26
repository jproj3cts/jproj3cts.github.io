#!/usr/bin/env node
/* What a script can say of how clear JEKsuite's screens are: on each, in both looks, at a laptop's and a phone's width, the text
   whose contrast is under 4.5 (3 when large), text under 11 px, what is pressed smaller than 24 px, text cut off with no tip that
   gives it in full, controls with no name, and a page wider than its window.
     node clarity.mjs --api <api.mjs's folder, api.mjs running> [--shots <folder>]        (USERSIM_SITE: the copy served) */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { REPO, SITE_PORTS } from './screen.mjs';
import { claim } from './people.mjs';
const { chromium } = createRequire('/')('playwright'), val = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const SITE = process.env.USERSIM_SITE || REPO, shots = val('--shots'), MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const server = createServer((q, r) => { const f = join(SITE, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': MIME[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); });
let port = 0; for (const p of SITE_PORTS) if (!port) await new Promise(r => { server.once('error', () => r()); server.listen(p, '127.0.0.1', () => { port = p; r(); }); });
if (shots) mkdirSync(shots, { recursive: true });
const people = { full: claim(val('--api'), 'full'), free: claim(val('--api'), 'free'), teamV: claim(val('--api'), 'teamV') };
/* in the page: what is wrong with what is seen */
const look = () => {
  const rgb = s => { const m = /rgba?\(([^)]+)\)/.exec(s); if (!m) return null; const v = m[1].split(/[ ,/]+/).map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; };
  const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1), lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ground = e => { const stack = []; let pic = false; for (let n = e; n; n = n.parentElement) { const c = getComputedStyle(n); if (c.backgroundImage !== 'none') pic = true; const b = rgb(c.backgroundColor); if (b && b[3] > 0) { stack.push(b); if (b[3] === 1) break; } } let g = [255, 255, 255, 1]; for (const b of stack.reverse()) g = over(b, g); return pic ? null : g; };
  const seen = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); if (r.width < 2 || r.height < 2 || c.visibility !== 'visible' || +c.opacity === 0 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false; const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)), t = document.elementFromPoint(x, y); return !!t && (e.contains(t) || t.contains(e)); };
  const out = [], put = (kind, e, what) => out.push({ kind, at: (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '')), text: (e.innerText || e.value || e.placeholder || e.title || '').trim().replace(/\s+/g, ' ').slice(0, 40), what });
  for (const e of document.body.querySelectorAll('*')) {
    if (!seen(e)) continue;
    const c = getComputedStyle(e), own = [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim());
    if (own && !e.closest('[disabled], [aria-disabled=true]')) {
      const f = rgb(c.color), g = ground(e), px = parseFloat(c.fontSize);
      let fade = 1; for (let n = e; n; n = n.parentElement) fade *= +getComputedStyle(n).opacity;
      if (g && f) { const q = over([f[0], f[1], f[2], f[3] * fade], g), a = lum(q), b = lum(g), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (k < (px >= 24 || (px >= 18.66 && +c.fontWeight >= 700) ? 3 : 4.5)) put('contrast', e, k.toFixed(1)); }
      if (px < 11) put('small text', e, px + ' px');
      if (/hidden|clip/.test(c.overflowX) && e.scrollWidth > e.clientWidth + 1 && !e.closest('[title]')) put('cut off, no tip', e, e.clientWidth + ' of ' + e.scrollWidth + ' px' + (c.textOverflow === 'ellipsis' ? '' : ', no dots'));
    }
    if (e.matches('button, a[href], input, select, [role=button]')) {
      const r = e.getBoundingClientRect(); if (r.height < 23.5 || r.width < 23.5) if (!(e.tagName === 'A' && c.display === 'inline')) put('small to press', e, Math.round(r.width) + ' x ' + Math.round(r.height));
      if (!(e.innerText || e.getAttribute('aria-label') || e.title || e.labels?.length || e.placeholder)) put('no name', e, '');
    }
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push({ kind: 'page too wide', at: 'html', text: '', what: document.documentElement.scrollWidth + ' of ' + innerWidth });
  return out;
};
const phone = p => p.viewportSize().width < 760, wait = (p, ms) => p.waitForTimeout(ms), card = p => p.locator('.rt-hcard[data-bench]').first();
const rail = (...names) => async p => { if (phone(p)) { await p.click('#homeMenu'); await wait(p, 300); } await p.locator('#homeRail button', { hasText: new RegExp('^\\s*(' + names.join('|') + ')') }).first().click(); await wait(p, 900); };
const menu = async p => { await card(p).locator('.rt-hmore').click(); await wait(p, 400); };
/* the name, who it is shown to, what is done to reach it, the address it begins at (Files, when none is given; '' JEKsuite's home) */
const SCREENS = [['home, signed out', null, null, ''], ['home', 'full', null, ''], ['switcher', 'full', async p => { await p.locator('.rt-suite, [aria-haspopup=menu]').first().click(); await wait(p, 400); }, ''],
  ['signed out', null], ['free, empty', 'free'], ['top', 'full'], ['the other view', 'full', async p => { if (phone(p)) await p.locator('#homeTools button').first().click(); else { await p.click('#cmdView'); await p.click('.rt-hmenu button:text-is("Pictures")'); } await wait(p, 700); }],
  ['Recent', 'full', rail('Recent')], ['Shared links', 'full', rail('Shared links', 'My links')], ['Bin', 'full', rail('Bin')], ['app page', 'full', null, '#app=jekray'],
  ['search', 'full', async p => { await p.fill('#homeSearch', 'trap'); await wait(p, 1200); }], ['New menu', 'full', async p => { await p.click('#homeNew'); await wait(p, 400); }], ['account menu', 'full', async p => { await p.click('#btnAcct'); await wait(p, 400); }],
  ['card menu', 'full', menu], ['picked', 'full', async p => { if (phone(p)) { await menu(p); await p.click('.rt-hmenu button:text-is("Select")'); } else await card(p).locator('.rt-hname').click(); await wait(p, 400); }],
  ['history', 'full', async (p, me) => { const l = await p.evaluate(ws => fetch('http://localhost:8787/v1/workspaces/' + ws + '/benches', { credentials: 'include' }).then(r => r.json()), me.ws); await p.evaluate(id => { location.hash = '#history=' + id; }, l.benches.find(b => b.version > 1).id); await p.waitForTimeout(1200); }], ['team, viewer', 'teamV', rail('Levitation lab')]];
const b = await chromium.launch(), all = new Map();
const jobs = ['dark', 'light'].flatMap(theme => [[1366, 660], [412, 772]].flatMap(size => SCREENS.map(s => [theme, size, s])));
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let j; (j = jobs.shift());) {
    const [theme, [width, height], [name, who, act, hash]] = j, c = await b.newContext({ viewport: { width, height }, hasTouch: width < 500, isMobile: width < 500 }), me = who && people[who], where = `${name} (${theme}, ${width})`;
    if (me) await c.addCookies([{ name: 'jek_session', value: me.token, url: 'http://localhost:8787/', httpOnly: true, secure: true }]);
    await c.addInitScript(t => localStorage.setItem('jekray-theme', t), theme);
    const p = await c.newPage(); p.setDefaultTimeout(6000); await p.goto(`http://localhost:${port}/jek/tools/jeksuite.html${hash ?? '#files'}`); await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(900);
    try { if (act) await act(p, me); } catch (e) { console.log(`not reached: ${where}: ${e.message.split('\n')[0]}`); await c.close(); continue; }
    if (shots) await p.screenshot({ path: join(shots, where.replace(/[^\w]+/g, '-') + '.png') });
    for (const f of await p.evaluate(look)) { const k = f.kind + '|' + f.at, o = all.get(k) || { ...f, where: new Set(), n: 0 }; o.n++; o.where.add(where); all.set(k, o); }
    await c.close();
  }
}));
await b.close(); server.close();
for (const kind of ['contrast', 'small text', 'small to press', 'cut off, no tip', 'no name', 'page too wide']) { const l = [...all.values()].filter(o => o.kind === kind).sort((x, y) => y.where.size - x.where.size); console.log(`\n${kind}: ${l.length}`); for (const o of l) console.log(`  ${o.at} “${o.text}” ${o.what}: ${o.where.size} screens, such as ${[...o.where].slice(0, 2).join('; ')}`); }
