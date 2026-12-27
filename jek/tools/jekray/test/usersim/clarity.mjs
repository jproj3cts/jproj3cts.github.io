#!/usr/bin/env node
/* How readable JEKray's screens of driven benches are, as far as a script can say (JEKsuite's clarity.mjs, for JEKray): text whose contrast
   is under 4.5 (3 when large), text under 11 px, on the page and drawn on the bench, what is pressed smaller than 24 px, text cut off
   with no tip, controls with no name. In both looks, on a laptop's screen; each fault once, with where it was first seen and in how many.
     node clarity.mjs [--shots <folder>] [--json <file>]        (USERSIM_SITE: the copy served) */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFile, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { HERE, REPO } from './screen.mjs';
const { chromium } = createRequire('/')('playwright'), val = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const SITE = process.env.USERSIM_SITE || REPO, shots = val('--shots'), MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.wasm': 'application/wasm' };
const server = createServer((q, r) => readFile(join(SITE, decodeURIComponent(q.url.split('?')[0])), (e, d) => { r.writeHead(e ? 404 : 200, { 'Content-Type': MIME[extname(q.url.split('?')[0])] || 'application/octet-stream' }); r.end(d); }));
await new Promise(r => server.listen(0, '127.0.0.1', r));
if (shots) mkdirSync(shots, { recursive: true });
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
/* the text drawn on the bench's canvases, by its size on the screen */
const drawn = () => { const P = CanvasRenderingContext2D.prototype, was = P.fillText; window.__txt = new Map(); P.fillText = function (t, ...a) { const px = parseFloat((/([\d.]+)px/.exec(this.font) || [])[1]), m = this.getTransform(), r = this.canvas.getBoundingClientRect(), k = r.width ? r.width / this.canvas.width : 0; if (px && k && String(t).trim()) window.__txt.set(String(t), +(px * Math.hypot(m.a, m.b) * k).toFixed(1)); return was.call(this, t, ...a); }; };
const parts = (...n) => n.map(x => [x, x]);
const BENCH = { 'modulated-beam': [['nothing selected', null], ...parts('Photodiode', 'Modulator', 'Generator', 'Scope')], 'power-lock': [['nothing selected', null], ...parts('Servo', 'Photodiode', 'Laser')], 'three-tones': parts('Photodiode') };
const jobs = Object.entries(BENCH).flatMap(([n, P]) => ['dark', 'light'].map(theme => [n, P, theme])), all = new Map(), b = await chromium.launch();
await Promise.all(Array.from({ length: 2 }, async () => { for (let j; (j = jobs.shift());) {
  const [n, P, theme] = j, c = await b.newContext({ viewport: { width: 1366, height: 680 } }); await c.addInitScript(t => localStorage.setItem('jekray-theme', t), theme); await c.addInitScript(drawn);
  const p = await c.newPage(); await p.goto(`http://127.0.0.1:${server.address().port}/jek/tools/jekray.html`); await p.waitForFunction(() => window.JEKray && window.JEKray.load); await p.waitForTimeout(900);
  await p.locator('button', { hasText: 'Got it' }).first().click({ timeout: 1000 }).catch(() => {});
  await p.evaluate(f => { window.JEKray.load(f); }, JSON.parse(readFileSync(join(HERE, 'files', n + '.jekray'), 'utf8'))); await p.waitForTimeout(700);
  for (const [name, part] of P) for (const v of part ? ['steady', 'slow'] : ['steady', 'live', 'slow']) {
    await p.evaluate(w => { document.querySelector(`.rt-viewswitch [data-view="${w}"]`)?.click(); }, v);
    await p.evaluate(w => { window.JEKray.select(w); window.__txt.clear(); }, part); await p.waitForTimeout(450);
    const pane = await p.evaluate(() => { const e = [...document.querySelectorAll('*')].filter(x => x.scrollHeight > x.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(x).overflowY) && x.getBoundingClientRect().left > innerWidth / 2); return e.length ? Math.ceil(e[0].scrollHeight / e[0].clientHeight) : 1; });
    const where = `${n}, ${name}, ${v}, ${theme}`; if (shots) await p.screenshot({ path: join(shots, where.replace(/, | /g, '-') + '.png') });
    const found = [];
    for (let k = 0; k < Math.min(pane, 8); k++) { found.push(...await p.evaluate(look)); await p.evaluate(() => { const e = [...document.querySelectorAll('*')].find(x => x.scrollHeight > x.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(x).overflowY) && x.getBoundingClientRect().left > innerWidth / 2); if (e) e.scrollTop += e.clientHeight - 40; }); await p.waitForTimeout(80); }
    for (const [t, px] of await p.evaluate(() => [...window.__txt])) if (px < 11) found.push({ kind: 'small text drawn', at: 'canvas', text: t.slice(0, 40), what: px + ' px' });
    if (part && pane > 3) found.push({ kind: 'long panel', at: 'panel', text: name, what: pane + ' screens' });
    for (const f of found) { const id = [f.kind, f.at, f.text.replace(/[\d.]+/g, '#'), theme].join('|'), had = all.get(id); if (had) had.in.add(where); else all.set(id, { ...f, theme, in: new Set([where]) }); }
  }
  await c.close();
} }));
await b.close(); server.close();
const out = [...all.values()].map(f => ({ ...f, in: [...f.in] }));
if (val('--json')) writeFileSync(val('--json'), JSON.stringify(out, null, 1));
const kinds = Map.groupBy(out, f => f.kind); for (const [k, L] of kinds) { console.log(`\n${k}: ${L.length}`); for (const f of L.sort((a, z) => z.in.length - a.in.length).slice(0, 14)) console.log(`  ${f.at}  "${f.text}"  ${f.what}  ${f.theme}  (${f.in.length}: ${f.in[0]})`); }
