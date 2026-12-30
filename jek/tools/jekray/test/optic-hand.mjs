/* The Optics designer under a real mouse and keyboard: what a script's own focus() and click() cannot show. Run with
   node test/optic-hand.mjs (--root=<dir> for another copy of the site): the built page in Playwright.
     1  Tab from an entry goes on to the next box, Shift+Tab to the one before, though the table is drawn again (it went to the top
        of the page: OD-33)
     2  a solve taken off by Apply, then a click in the thickness: nothing is put into the design (the Insert menu came up under the
        pointer as the box closed, and the click chose a GRIN rod from it: OD-42)
     3  the solve box stays on its side of the row when another kind is chosen */
import { createServer } from 'node:http'; import { readFile } from 'node:fs'; import { extname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const AT = process.argv.find(a => a.startsWith('--root='));
const ROOT = AT ? AT.slice(7) : fileURLToPath(new URL('../../../../', import.meta.url));
const pw = await import('playwright').catch(async () => (await import('node:module')).createRequire('/opt/node22/lib/node_modules/')('playwright'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.wasm': 'application/wasm' };
const srv = createServer((q, r) => { const f = join(ROOT, decodeURIComponent(q.url.split('?')[0])); readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(d); } }); });
await new Promise(r => srv.listen(0, r));
const b = await pw.chromium.launch(); let failed = 0;
const say = (name, ok, more) => { if (!ok) failed++; console.log((ok ? 'ok  ' : 'FAIL') + ' ' + name + (ok ? '' : ': ' + JSON.stringify(more))); };
const page = async () => {
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  await p.goto(`http://localhost:${srv.address().port}/jek/tools/jekray.html?optic`);
  await p.locator('.rt-ldata input[aria-label*="adius"]').first().waitFor(); await p.waitForTimeout(800);
  return p;
};
const on = p => p.evaluate(() => document.activeElement.getAttribute('aria-label')), centre = async l => { const r = await l.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
const click = async (p, l) => { await p.mouse.move(...await centre(l), { steps: 6 }); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(400); };
{
  const p = await page(), order = await p.$$eval('.rt-ldata input, .rt-ldata button', l => l.map(e => e.getAttribute('aria-label')));
  const box = p.locator('.rt-ldata input[aria-label*="adius"]').first(), k = order.indexOf(await box.getAttribute('aria-label'));
  await box.click(); await p.keyboard.press('Control+A'); await p.keyboard.type('70'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  const next = await on(p); say('1 Tab goes on to the next box', next === order[k + 1], [next, order[k + 1]]);
  const t = p.locator('.rt-ldata input[aria-label*="hickness"]').nth(1), j = order.indexOf(await t.getAttribute('aria-label'));
  await t.click(); await p.keyboard.press('Control+A'); await p.keyboard.type('4'); await p.keyboard.press('Shift+Tab'); await p.waitForTimeout(300);
  const back = await on(p); say('1 Shift+Tab goes to the one before', back === order[j - 1], [back, order[j - 1]]);
}
{
  const p = await page(), parts = () => p.locator('.rt-ldata table.rt-ltable').first().locator('tbody tr').count(), n = await parts();
  await click(p, p.getByText('S focus', { exact: true }).first());
  const pop = p.locator('.rt-lpop');
  await p.locator('.rt-lpop select').selectOption('none');
  await click(p, pop.getByRole('button', { name: 'Apply' }));
  await click(p, p.locator('.rt-ldata input[aria-label*="hickness"]').last());
  say('2 a click in the thickness puts nothing in', (await parts()) === n, [n, await parts()]);
}
{
  // a window with room under the row for the box of 'typed in' and not for the taller one it opens as
  const p = await page(), solve = p.getByText('S focus', { exact: true }).first(), pop = p.locator('.rt-lpop'), high = async () => (await pop.boundingBox()).height;
  await click(p, solve); const tall = await high(); await p.locator('.rt-lpop select').selectOption('none'); const low = await high();
  await pop.getByRole('button', { name: 'Cancel' }).click(); await p.mouse.move(5, 500, { steps: 3 }); await p.waitForTimeout(400);
  const r = await solve.boundingBox(); await p.setViewportSize({ width: 1920, height: Math.round(r.y + r.height + 14 + (tall + low) / 2) }); await p.waitForTimeout(400);
  await click(p, solve); const row = (await solve.boundingBox()).y, a = (await pop.boundingBox()).y < row;
  await p.locator('.rt-lpop select').selectOption('none'); await p.waitForTimeout(100); const c = (await pop.boundingBox()).y < row;
  say('3 the solve box stays on its side of the row', tall > low + 10 && a && c, { tall, low, opened: a ? 'above' : 'below', then: c ? 'above' : 'below' });
}
await b.close(); srv.close();
process.exit(failed ? 1 : 0);
