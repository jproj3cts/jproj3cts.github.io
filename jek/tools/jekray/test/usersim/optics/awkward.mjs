/* The Optics designer's awkward cases, by script: entries no careful person makes. Run with node optics/awkward.mjs [names…]
   (--root=<dir> for another copy of the site): the built page in Playwright, a fresh page for each case. Each must leave the
   designer open, with no error in the page, no NaN or undefined on it on any tab or analysis, nothing that holds the page for
   over 5 s, and, after as many Undos as it took steps, the design as it was. What it finds is a lead, to be looked at by hand. */
import { createServer } from 'node:http'; import { readFile, readFileSync } from 'node:fs'; import { extname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const AT = process.argv.find(a => a.startsWith('--root=')), only = process.argv.slice(2).filter(a => !a.startsWith('--'));
const ROOT = AT ? AT.slice(7) : fileURLToPath(new URL('../../../../../../', import.meta.url)), FILES = fileURLToPath(new URL('../files/', import.meta.url));
const pw = await import('playwright').catch(() => createRequire('/opt/node22/lib/node_modules/')('playwright'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.wasm': 'application/wasm' };
const srv = createServer((q, r) => { const f = join(ROOT, decodeURIComponent(q.url.split('?')[0])); readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(d); } }); });
await new Promise(r => srv.listen(0, r));
const URL0 = `http://localhost:${srv.address().port}/jek/tools/jekray.html?test&optic`, b = await pw.chromium.launch();
const box = (p, l, n = 0) => p.locator(`#lensWs input[aria-label*="${l}"]`).nth(n);
const put = (l, v, n) => async p => { const i = box(p, l, n); if (!await i.count() || !await i.isEditable()) throw new Error('no box ' + l); await i.fill(String(v), { timeout: 4000 }); await i.press('Enter'); await p.waitForTimeout(120); };
const click = (role, name, exact = true) => async p => { await p.locator('#lensWs').getByRole(role, { name, exact }).first().click({ timeout: 4000 }); await p.waitForTimeout(150); };
const rowOf = n => async p => { await p.locator('.rt-ldata table.rt-ltable').first().locator('tbody tr').nth(n).locator('td').first().click({ timeout: 4000 }); await p.waitForTimeout(80); };
const insert = (menu, item) => async p => { await click('button', menu, false)(p); await p.getByRole('menuitem', { name: item, exact: true }).click({ timeout: 4000 }); await p.waitForTimeout(200); };
const openFile = (name, text) => async p => { await p.locator('#btnFile').click(); const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 6000 }), p.locator('#btnOpen').click()]); await fc.setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) }); await p.waitForTimeout(700); };
const cooke = () => readFileSync(FILES + 'cooke.optic', 'utf8');
const CASES = {
  'radius 0, tiny, huge, words': [put('Radius', 0), put('Radius', 1e-9), put('Radius', '1e300'), put('Radius', 'flat'), put('Radius', 'banana')],
  'thickness 0, negative, huge': [put('Thickness', 0, 1), put('Thickness', -5, 1), put('Thickness', 1e9, 1), put('Thickness', 1e9, 0)],
  'clear radius 0, huge': [put('Clear radius', 0), put('Clear radius', 1e6), put('Clear radius', 1e-6)],
  'glass that is not, index 1, 0.5, 9': [put('Glass', 'unobtainium'), put('Glass', '1'), put('Glass', '0.5'), put('Glass', '9'), put('Glass', '1.5/60')],
  'pupil 0, minute, vast': [put('perture', 0), put('perture', 1e-9), put('perture', 1e6)],
  'fields 90, -89, 89.9': [put('Field', 90), put('Field', -89), put('Field', 89.9, 1)],
  'a field so wide no light gets in': [put('Field', 80, 1)],
  'wavelength 0, 50, 1e6 nm': [put('Wavelength 1', 0), put('Wavelength 1', 50), put('Wavelength 1', 1e6)],
  'every weight 0': [...[0, 1, 2].map(i => async p => { const l = p.locator('#lensWs input[aria-label*="eight"]'); const n = await l.count(); if (i < n) { await l.nth(i).fill('0'); await l.nth(i).press('Enter'); await p.waitForTimeout(100); } }), async p => { const l = p.locator('#lensWs input[aria-label*="eight"]'); for (let i = 3; i < await l.count(); i++) { await l.nth(i).fill('0'); await l.nth(i).press('Enter'); await p.waitForTimeout(80); } }],
  'an afocal pair': [put('Radius', 'flat', 0), put('Radius', 'flat', 1)],
  'the image plane in front of the lens': [put('Image distance', -1000)],
  'an object at the front focus, and touching the lens': [async p => { await p.locator('#lensWs select[aria-label*="bject"]').first().selectOption({ index: 1 }); await p.waitForTimeout(200); }, put('bject distance', 48.9), put('bject distance', 1e-6), put('bject distance', 0)],
  'ten lenses in a row': Array.from({ length: 10 }, () => insert('Insert an element', 'Singlet')),
  'every kind of element': ['Asphere', 'Diffractive lens', 'GRIN rod lens', 'Cylindrical lens'].map(k => insert('Insert an element', k)),
  'a mirror, a fold, and the lens taken out': [rowOf(3), insert('Insert a mirror', 'Mirror, facing the light'), insert('Insert a mirror', 'Fold mirror, 45°'), rowOf(2), click('button', 'Remove')],
  'a mirror tilted to 80 and to 200': [rowOf(3), insert('Insert a mirror', 'Mirror, facing the light'), put('Tilt', 80), put('Tilt', 200)],
  'a comma for a point, a unit, a sum': [put('Radius', '51,5'), put('Radius', '5.2 cm'), put('Radius', '50+2')],
  'a name of code and picture letters': [async p => { const n = p.locator('.rt-lname'); await n.fill('<img src=x onerror=alert(1)> 🔭 / \\ : *'); await n.press('Enter'); await p.waitForTimeout(200); }],
  'an empty file': [openFile('a.optic', '')],
  'a file cut short': [openFile('a.optic', cooke().slice(0, 900))],
  'a file of another kind': [openFile('a.optic', '{"format":"recipe","cake":[1,2]}')],
  'a file with numbers made nonsense': [openFile('a.optic', cooke().replace(/"R":\s*-?[\d.]+/, '"R":"x"').replace(/"gaps":\s*\[[^\]]*\]/, '"gaps":[null,-1e99]'))]
};
const BAD = /\bNaN\b|undefined|\[object|Infinity/, TABS = ['Configurations', 'Merit', 'Optimise the design', 'Tolerance the design', 'Drawings', 'Element data'];
const design = p => p.evaluate(() => { const s = window.JEKray.serialize(); return JSON.stringify([s.elements, (s.assemblies || []).map(a => [a.name, a.cond, a.design])]); });
let bad = 0;
for (const [name, steps] of Object.entries(CASES)) {
  if (only.length && !only.some(o => name.includes(o))) continue;
  const p = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage(), found = [];
  p.on('pageerror', e => found.push('page error: ' + e.message.slice(0, 160) + ' ' + (e.stack || '').split('\n').slice(1, 4).join(' ').replace(/http\S*jekray.html\S*:(\d+:\d+)/g, '$1'))); p.on('dialog', d => { found.push('a dialog: ' + d.message().slice(0, 80)); d.dismiss(); });
  await p.goto(URL0); await box(p, 'Radius').waitFor({ timeout: 30000 }); await p.waitForTimeout(500);
  await p.evaluate(() => { let t = performance.now(); window.__held = 0; const f = () => { const n = performance.now(); window.__held = Math.max(window.__held, n - t); t = n; setTimeout(f, 20); }; f(); });
  const before = await design(p), h0 = await p.evaluate(() => window.JEKray.steps ? window.JEKray.steps() : 0);
  const look = async at => {
    const s = await p.evaluate(() => { const w = document.getElementById('lensWs'); return { open: !!w && !w.hidden, text: w ? w.innerText + ' ' + [...w.querySelectorAll('input')].map(i => i.value).join(' ') : '' }; });
    if (!s.open) found.push(at + ': the designer closed: ' + await p.evaluate(() => [...document.querySelectorAll('#toast, #lensToast')].map(e => e.textContent).join(' | '))); const m = BAD.exec(s.text); if (m) found.push(at + ': “' + s.text.slice(Math.max(0, m.index - 50), m.index + 30).replace(/\s+/g, ' ') + '”');
    return s.open;
  };
  let open = true, k = 0;
  for (const s of steps) { k++; try { await s(p); } catch (e) { found.push('step ' + k + ': ' + e.message.split('\n')[0].slice(0, 120)); } open = await look('step ' + k); if (!open) break;
    const said = await p.evaluate(() => { const t = document.getElementById('lensToast'); return t && t.classList.contains('show') ? t.textContent : ''; }); if (process.argv.includes('--say')) console.log('   ', k, said.slice(0, 200)); }
  if (open) {
    for (const t of TABS) { try { await click('tab', t)(p); await look(t); } catch (e) { found.push(t + ': ' + e.message.split('\n')[0].slice(0, 100)); } if (t === 'Merit') { await click('tab', 'Analyses')(p); const n = await p.locator('.rt-lana [aria-label="Analysis"] button').count(); for (let i = 0; i < n; i++) { const c = p.locator('.rt-lana [aria-label="Analysis"] button').nth(i), nm = await c.textContent({ timeout: 6000 }).catch(() => 'analysis ' + (i + 1) + ' gone'); if (/gone$/.test(nm)) { found.push(nm); break; } await c.click(); await p.waitForTimeout(150); await look(nm); } } }
    const held = await p.evaluate(() => window.__held); if (held > 5000) found.push('the page was held for ' + (held / 1000).toFixed(1) + ' s');
    let i = 0; for (; i < 60 && await design(p) !== before && await p.locator('#lensWs button[aria-label="Undo"]').isEnabled(); i++) { await p.locator('#lensWs button[aria-label="Undo"]').click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(60); }
    if (await design(p) !== before) found.push('Undo does not bring the design back');
  }
  if (found.length) bad++;
  console.log((found.length ? 'LOOK ' : 'ok   ') + name + [...new Set(found)].slice(0, 8).map(f => '\n       ' + f).join(''));
  await p.context().close();
}
await b.close(); srv.close(); console.log(bad ? bad + ' to look at' : 'all clean');
