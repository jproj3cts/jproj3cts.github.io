/* The Optics designer under a real mouse and keyboard: what a script's own focus() and click() cannot show. Run with
   node test/optic-hand.mjs (--root=<dir> for another copy of the site): the built page in Playwright.
     1  Tab from an entry goes on to the next box, Shift+Tab to the one before, though the table is drawn again (it went to the top
        of the page: OD-33)
     2  a solve taken off by Apply, then a click in the thickness: nothing is put into the design (the Insert menu came up under the
        pointer as the box closed, and the click chose a GRIN rod from it: OD-42)
     3  the solve box stays on its side of the row when another kind is chosen
     4  the table stays where it is as a value typed makes the layout above it shorter, the page scrolled to its end */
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
  p.on('filechooser', () => {});       // (file choosers heard of from the start: the first waitForEvent asks the browser for them as the key goes down, and lost the race)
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
{
  const p = await page(); await p.setViewportSize({ width: 1384, height: 780 }); await p.waitForTimeout(400);
  const row = n => p.locator('.rt-ldata table.rt-ltable').first().locator('tbody tr').nth(n), top = () => p.evaluate(() => Math.round(document.querySelector('.rt-ldata .rt-ltwrap').getBoundingClientRect().top));
  await row(3).locator('td').first().click(); await p.getByRole('button', { name: 'Insert a mirror' }).click(); await p.getByRole('menuitem', { name: 'Mirror, facing the light', exact: true }).click(); await p.waitForTimeout(400);
  await row(2).locator('td').first().click(); await p.waitForTimeout(200); await p.getByRole('button', { name: 'Remove', exact: true }).click(); await p.waitForTimeout(400);
  await p.mouse.move(800, 500); await p.mouse.wheel(0, 2000); await p.waitForTimeout(500);
  const tall = () => p.evaluate(() => document.querySelector('.rt-lmain').firstChild.offsetHeight), h0 = await tall(), a = await top(), box = row(2).locator('input').first();
  await box.evaluate(e => { e.focus({ preventScroll: true }); e.select(); }); await p.keyboard.type('-1000'); await p.keyboard.press('Enter'); await p.waitForTimeout(600);
  const c = await top(), h1 = await tall(); say('4 the table stays where it is', h1 < h0 - 10 && Math.abs(a - c) <= 2, { before: a, after: c, layout: [h0, h1] });
}
{
  // one entry, one step: a lens after the first, tilted, and Undo pressed once
  const p = await page(), row = n => p.locator('.rt-ldata table.rt-ltable').first().locator('tbody tr').nth(n), poses = () => p.evaluate(() => JSON.stringify(window.JEKray.serialize().elements.map(e => [e.name, e.x, e.y, e.angle])));
  await row(2).locator('td').first().click(); await p.getByRole('button', { name: 'Insert an element' }).click(); await p.getByRole('menuitem', { name: 'Singlet', exact: true }).click(); await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'Tilts and decentres' }).click(); await p.waitForTimeout(300);
  const out = [];
  for (const [n, v] of [[0, '4'], [1, '80']]) {
    const was = await poses(), box = () => p.locator('#lensWs input[aria-label*="Tilt"]').nth(n);
    await box().click(); await p.keyboard.press('Control+A'); await p.keyboard.type(v); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    const open = await p.evaluate(() => !document.getElementById('lensWs').hidden), got = open ? await box().inputValue() : 'closed';
    if (open) { await p.locator('#lensWs button[aria-label="Undo"]').click(); await p.waitForTimeout(300); }
    out.push([got, await poses() === was]);
  }
  say('5 a tilt typed is taken once, and undone at once', out[0][0] === '4' && out[0][1] && out[1][0] === '29.9' && out[1][1], out);
}
{
  // a rename undone is undone in the tab and the file's name too, and Undo is grey once there is nothing to undo
  const p = await page(), name = p.locator('.rt-lname'), undo = p.locator('#lensWs button[aria-label="Undo"]'), was = await p.title(), idle = await undo.isDisabled();
  await name.click(); await p.keyboard.press('Control+A'); await p.keyboard.type('Two lens test'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  const named = await p.title(), live = await undo.isEnabled(); await undo.click(); await p.waitForTimeout(400);
  say('6 a rename undone, and Undo grey at the start', idle && live && /Two lens/.test(named) && await p.title() === was && await undo.isDisabled(), [idle, live, was, named, await p.title()]);
}
{
  // clear radii made smaller leave the glass as wide as it was: still said to cross at its rim
  const p = await page(), put = async (l, n, v) => { const i = p.locator(`#lensWs input[aria-label*="${l}"]`).nth(n); await i.click(); await p.keyboard.press('Control+A'); await p.keyboard.type(v); await p.keyboard.press('Enter'); await p.waitForTimeout(400); }, bad = () => p.locator('#lensWs .rt-lnote.bad').allTextContents();
  await put('Clear radius', 0, '12.7'); await put('Clear radius', 1, '12.7'); await put('Radius', 0, '20'); const a = await bad(); await put('Clear radius', 0, '6'); await put('Clear radius', 1, '6'); const c = await bad();
  say('7 a lens too wide for its faces is said, whatever its clear radii', a.some(t => /cross before its rim/.test(t)) && c.some(t => /diameter is 25.4 mm, wider/.test(t)), [a, c]);
}
{
  // clear radii that follow the beam until one is typed, then the A that lets it follow again
  const p = await page(), val = l => p.locator(`#lensWs input[aria-label^="${l}"]`).inputValue().then(Number), put = async (l, v) => { await p.locator(`#lensWs input[aria-label^="${l}"]`).click(); await p.keyboard.press('Control+A'); await p.keyboard.type(v); await p.keyboard.press('Enter'); await p.waitForTimeout(500); };
  const epd = async v => { const i = p.locator('#lensWs .rt-lcond input').first(); await i.click(); await p.keyboard.press('Control+A'); await p.keyboard.type(v); await p.keyboard.press('Enter'); await p.waitForTimeout(500); };
  const both = async () => [await val('Clear radius of surface 2'), await val('Clear radius of surface 3')], a = await both(); await epd('20'); const b1 = await both(); await put('Clear radius of surface 2', '14'); await epd('10'); const c = await both();
  await p.getByRole('button', { name: 'Follow the beam with clear radius of surface 2' }).click(); await p.waitForTimeout(500); const d = await both();
  say('12 clear radii follow the beam until typed, and again when asked', a[0] < 7 && b1[0] > 10 && b1[0] < 12 && c[0] === 14 && c[1] === a[1] && d[0] === a[0], [a, b1, c, d]);
}
{
  // the table scrolled sideways keeps its names in view and over the rest, and a row's right-click menu is on top and works
  const p = await page(); await p.setViewportSize({ width: 900, height: 900 }); await p.getByRole('button', { name: 'Tilts and decentres' }).click(); await p.waitForTimeout(300);
  const seen = await p.locator('.rt-ltwrap').first().evaluate(w => { w.scrollIntoView({ block: 'center' }); w.scrollLeft = 400; return w.scrollLeft > 200 && [...w.querySelectorAll('tbody tr')].every(r => { const a = r.children[1].getBoundingClientRect(), b = w.getBoundingClientRect(); return a.left - b.left < 60 && document.elementFromPoint(a.left + 10, a.top + 8).closest('td') === r.children[1]; }); });
  const rows = () => p.locator('.rt-ltable.stick tbody tr').count(), menu = async (n, item) => { await p.locator('.rt-ltable.stick tbody tr').nth(n).locator('td.nm').click({ button: 'right' }); await p.waitForTimeout(200); await p.getByRole('menuitem', { name: item }).click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(500); };
  await menu(2, 'Vary its radius'); const v = await p.locator('button[aria-label="Fix radius of surface 2"]').count(), n0 = await rows(); await menu(3, 'Insert a singlet after'); const n1 = await rows(); await menu(5, 'Remove'); const n2 = await rows();
  say('13 the names stay as the table is scrolled, and a row has a right-click menu', seen && v === 1 && n1 === n0 + 2 && n2 === n0, [seen, v, n0, n1, n2]);
}
{
  // Use on a bench: its own empty tab beside what the bench has, and its image screen going with it as the design changes
  const c = await b.newContext({ viewport: { width: 1600, height: 950 } }), at = `http://localhost:${srv.address().port}/jek/tools/jekray.html`, p = await c.newPage();
  const bench = await c.newPage(); await bench.goto(at); await bench.waitForTimeout(2500);
  await bench.evaluate(() => { JEKray.load({ format: 'jekray', version: 1, elements: [{ type: 'source', id: 'Z', name: 'Laser', x: -60, y: 0, angle: 0 }, { type: 'lens', id: 'Y', name: 'Mine', x: 0, y: 0, angle: 0, diameter: 25, surfaces: [{ R: 80 }, { R: -80 }], gaps: [5], materials: [{ glass: 'N-BK7' }] }] }); window.name = 'jekray'; });
  await p.goto(at + '?optic'); await p.waitForTimeout(2500); await p.locator('.rt-lname').click(); await p.keyboard.press('Control+A'); await p.keyboard.type('My singlet'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  const opened = c.waitForEvent('page', { timeout: 4000 }).catch(() => bench); await p.locator('#lensWs').getByRole('button', { name: 'Use on a bench' }).or(p.getByRole('button', { name: 'Use on a bench' })).first().click(); const t = await opened; await t.waitForTimeout(3500);
  const see = () => t.evaluate(() => { const s = JEKray.serialize(), on = s.elements.filter(e => e.bench === s.tab), scr = on.find(e => /^Image of/.test(e.name)); return { tabs: s.benches.map(x => x.name), mine: on.some(e => e.name === 'Laser' || e.name === 'Mine'), lens: on.some(e => e.type === 'lens'), x: scr && scr.x, n: s.elements.length, bfl: (JEKray.lensFigures('My singlet') || {}).image }; });
  const a = await see(); const i = p.locator('#lensWs input[aria-label^="Radius of surface 2"]').first(); await i.click(); await p.keyboard.press('Control+A'); await p.keyboard.type('80'); await p.keyboard.press('Enter'); await p.waitForTimeout(1800);
  const d = await see();
  say('14 Use on a bench is a tab of its own, and its image screen follows the design', a.tabs.length > 1 && a.tabs.includes('My singlet') && !a.mine && a.lens && Math.abs((d.x - a.x) - (d.bfl - a.bfl)) < 1 && d.bfl - a.bfl > 5, [a, d]);
}
{
  // what running the optimiser needs is said before the setting up: beside V in the table, and over the merit
  const p = await page(), key = await p.locator('.rt-lkey .rt-lneed').isVisible().catch(() => false); await p.getByRole('tab', { name: 'Merit' }).click(); await p.waitForTimeout(400);
  say('15 the optimiser says it needs JEKrayPro before the work of setting it up', key && await p.locator('.rt-lnote.rt-lneed').isVisible().catch(() => false), [key]); await p.screenshot({ path: process.env.SHOT || '/dev/null', type: 'png' }).catch(() => {});
}
{
  // the keyboard alone: Return keeps the box, the shortcuts work after one another, Escape gives an entry up, the arrows go along the tabs
  const p = await page(), at = () => p.evaluate(() => { const a = document.activeElement; return a.getAttribute('aria-label') || a.textContent.slice(0, 30); }), box = l => p.locator(`#lensWs input[aria-label*="${l}"]`).first(), val = l => box(l).inputValue(), out = [];
  await box('Radius').focus(); const label = await at(), was = await val('Radius'), key = async (...ks) => { for (const k of ks) { await p.keyboard.press(k); await p.waitForTimeout(350); } }, type = async v => { await p.keyboard.press('Control+A'); await p.keyboard.type(v); };
  await type('70'); await key('Enter'); out.push(await at() === label && await val('Radius') === '70');
  await key('Control+z'); out.push(await val('Radius') === was); await key('Control+y'); out.push(await val('Radius') === '70'); await key('Control+z'); out.push(await val('Radius') === was);
  await box('Radius').focus(); await type('99'); await key('Escape', 'Tab'); out.push(await val('Radius') === was);
  const tab = p.getByRole('tab', { name: 'Merit', exact: true }); await tab.focus(); await key('Enter'); out.push(await at() === 'Merit'); await key('ArrowRight'); out.push(await at() === 'Optimise the design' && await p.getByRole('tab', { name: 'Optimise the design' }).getAttribute('aria-selected') === 'true');
  // the row of tabs is one stop of Tab, Home and End its ends
  await tab.focus(); await key('End'); out.push(await at() === 'Drawings'); await key('Home'); out.push(await at() === 'Element data' && await p.locator('.rt-ltabs [tabindex="0"]').count() === 1);
  // a V pressed keeps its place; a solve's panel gives the place back, and Return in it applies it; a refused entry is ready to be typed over
  await p.getByRole('tab', { name: 'Element data' }).click(); await p.waitForTimeout(300);
  const v = p.locator('#lensWs button[aria-label^="Vary"]').first(), rest = (await v.getAttribute('aria-label')).slice(5); await v.focus(); await key('Space'); out.push(await at() === 'Fix ' + rest); await key('Space'); out.push(await at() === 'Vary ' + rest);
  const dots = p.locator('#lensWs button[aria-label^="Solve or pickup"]').first(), dl = await dots.getAttribute('aria-label'); await dots.focus(); await key('Enter', 'Escape'); out.push(await at() === dl);
  const back = p.locator('#lensWs button[aria-label^="Solve or pickup for radius"]').nth(1); await back.focus(); const bl = await at(); await key('Enter'); await p.locator('.rt-lpop select').selectOption('fno'); await p.locator('.rt-lpop input').focus(); await type('8'); await key('Enter');
  out.push(await p.locator('.rt-lpop').count() === 0 && await at() === bl && /f\/8/.test(await p.evaluate(() => document.activeElement.textContent)));
  await box('Radius').focus(); const old = await val('Radius'); await type('abc'); await key('Enter'); out.push(await val('Radius') === old); await p.keyboard.type('61'); await key('Enter'); out.push(await val('Radius') === '61');
  // Undo takes the word about what it undid away with it
  await p.locator('.rt-ldata table.rt-ltable tbody tr').nth(2).locator('td').first().click(); await p.getByRole('button', { name: 'Insert a surface' }).click(); await p.waitForTimeout(300); const shown = () => p.evaluate(() => document.getElementById('lensToast').classList.contains('show'));
  if (await p.getByRole('menuitem').count()) { await p.getByRole('menuitem').first().click(); await p.waitForTimeout(300); }
  const did = await shown(); await p.locator('#lensWs button[aria-label="Undo"]').click(); await p.waitForTimeout(300); out.push(did && !await shown());
  say('8 the keyboard alone', out.every(Boolean), out);
}
{
  // an analysis already seen follows every change: a freeform term, a diffractive face's phase, a tilt
  const out = {}, table = p => p.locator('.rt-ldata table.rt-ltable').first();
  const insert = async (p, what) => { await table(p).locator('tbody tr').nth(2).locator('td').first().click(); await p.getByRole('button', { name: 'Insert an element' }).click(); await p.getByRole('menuitem', { name: what, exact: true }).click(); await p.waitForTimeout(500); };
  const spots = async p => { await p.getByRole('tab', { name: 'Analyses' }).click(); await p.waitForTimeout(500); const t = await p.evaluate(() => document.querySelector('.rt-lanabody').textContent); await p.getByRole('tab', { name: 'Element data' }).click(); await p.waitForTimeout(300); return t; };
  const put = async (p, box, v) => { await box.click(); await p.keyboard.press('Control+A'); await p.keyboard.type(v); await p.keyboard.press('Enter'); await p.waitForTimeout(500); };
  {
    const p = await page(); await insert(p, 'Asphere'); const was = await spots(p);
    await p.locator('.rt-ldata button', { hasText: '+ XY' }).first().click(); await p.waitForTimeout(300);
    await p.locator('select[aria-label*="Freeform"]').first().selectOption('04'); await p.getByRole('button', { name: /Add the term/ }).first().click(); await p.waitForTimeout(300);
    await put(p, p.locator('.rt-ldata input[aria-label*="Freeform"]').nth(1), '-4.77e-6'); out.freeform = /RMS/.test(was) && await spots(p) !== was;
  }
  {
    const p = await page(); await insert(p, 'Diffractive lens'); await p.locator('.rt-ldata button[aria-label*="hase"]').first().click(); await p.waitForTimeout(300); const was = await spots(p);
    await put(p, p.locator('.rt-ldata input[aria-label*="hase"]').nth(1), '1e-3'); out.phase = /RMS/.test(was) && await spots(p) !== was;
  }
  {
    const p = await page(); await p.getByRole('button', { name: 'Tilts and decentres' }).click(); await p.waitForTimeout(300); const was = await spots(p);
    await put(p, p.locator('.rt-ldata input[aria-label*="ilt"]').first(), '6'); out.tilt = /RMS/.test(was) && await spots(p) !== was;
  }
  {
    // the figures above the table are paraxial: said, once a lens is tilted
    const p = await page(), said = () => p.evaluate(() => /tilted or decentred\. The figures above/.test(document.querySelector('.rt-lfigs').textContent)), before = await said();
    await p.getByRole('button', { name: 'Tilts and decentres' }).click(); await p.waitForTimeout(300); await put(p, p.locator('.rt-ldata input[aria-label*="ilt"]').first(), '6'); out.said = !before && await said();
  }
  say('9 an analysis already seen follows every change', Object.values(out).every(Boolean), out);
}
{
  // Ctrl+O is the page's own Open, from a box of the table, with nothing in focus, and on the bench (the browser's own puts the file's text in the page's place)
  const p = await page(), out = [], asks = async () => { const w = p.waitForEvent('filechooser', { timeout: 10000 }).then(() => true, () => false); await p.keyboard.press('Control+o'); return w; };
  await p.locator('.rt-ldata input[aria-label*="adius"]').first().focus(); out.push(await asks());
  await p.evaluate(() => document.activeElement.blur()); out.push(await asks());
  out.push(await p.evaluate(() => { const e = new KeyboardEvent('keydown', { key: 'o', ctrlKey: true, bubbles: true, cancelable: true }); document.body.dispatchEvent(e); return e.defaultPrevented; }));
  await p.goto(`http://localhost:${srv.address().port}/jek/tools/jekray.html`); await p.locator('#bench').waitFor(); await p.waitForFunction(() => window.JEKray); await p.waitForTimeout(1500);
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); out.push(await asks());
  say('10 Ctrl+O is the page\u2019s own Open', out.every(Boolean), out);
}
{
  // lens files from the designer's own File menu: a doublet with its stop and conditions read in as the design, by Import, by Open and let go on
  // the page; saved again as a .zmx; the layout as PNG, SVG and PDF; and nothing of the bench behind it on offer
  const zmx = ['VERS 140124 258 36214', 'MODE SEQ', 'NAME QA triplet', 'UNIT MM X W X CM MR CPMM', 'ENPD 12', 'FTYP 0 0 2 1 0 0 0', 'YFLN 0 5', 'WAVM 1 0.55 1', 'PWAV 1', 'SURF 0', '  TYPE STANDARD', '  CURV 0', '  DISZ INFINITY', 'SURF 1', '  STOP', '  TYPE STANDARD', '  CURV 0', '  DISZ 3', '  DIAM 6 1 0 0 1 ""',
    'SURF 2', '  TYPE STANDARD', '  CURV 0.02', '  DISZ 4', '  GLAS N-BK7 0 0 1.5168 64.17', '  DIAM 10 1 0 0 1 ""', 'SURF 3', '  TYPE STANDARD', '  CURV -0.02', '  DISZ 6', '  DIAM 10 1 0 0 1 ""',
    'SURF 4', '  TYPE STANDARD', '  CURV 0.01', '  DISZ 3', '  GLAS N-BK7 0 0 1.5168 64.17', '  DIAM 10 1 0 0 1 ""', 'SURF 5', '  TYPE STANDARD', '  CURV -0.01', '  DISZ 25', '  DIAM 10 1 0 0 1 ""', 'SURF 6', '  TYPE STANDARD', '  CURV 0', '  DISZ 0'].join('\n');
  const p = await page(), out = {}, file = { name: 'doublet.zmx', mimeType: 'text/plain', buffer: Buffer.from(zmx) }, item = async (sub, id) => { await p.locator('#btnFile').click(); if (sub) await p.locator(sub).hover(); await p.waitForTimeout(400); return p.locator(id); };
  const shown = () => p.evaluate(() => { const d = window.JEKray.serialize(); return [d.elements.map(e => e.type).sort().join(), d.assemblies.length, d.assemblies[0].cond.aperture.v, d.assemblies[0].cond.fields.map(f => f.deg).join(), !document.getElementById('lensWs').hidden, document.querySelector('.rt-lname').value].join('|'); });
  const is = s => /^lens,lens,stop\|1\|12\|0,5\|true\|/.test(s);
  await p.setViewportSize({ width: 1500, height: 900 });
  { const c = p.waitForEvent('filechooser'); await (await item('#importSub', '#btnImport')).click(); await (await c).setFiles(file); await p.waitForTimeout(1200); out.import = await shown(); }
  { const c = p.waitForEvent('download'); await (await item('#exportSub', '#btnExportZmx')).click(); const d = await c; const t = await (await import('node:fs/promises')).readFile(await d.path(), 'utf8'); out.zmx = /\.zmx$/.test(d.suggestedFilename()) && (t.match(/GLAS/g) || []).length === 2 ? '' : t.slice(0, 200); }
  for (const [k, head] of [['png', '\x89PNG'], ['svg', '<?xml'], ['pdf', '%PDF']]) { const c = p.waitForEvent('download'); await (await item('#exportSub', '#btnLayout_' + k)).click(); const d = await c, f = await (await import('node:fs/promises')).readFile(await d.path()); out[k] = d.suggestedFilename().endsWith('layout.' + k) && f.subarray(0, 4).toString('latin1') === head.slice(0, 4) && f.length > 2000 ? '' : f.length; if (process.env.KEEP) await d.saveAs(process.env.KEEP + '/layout.' + k); }
  await p.locator('#btnFile').click(); out.menu = (await p.evaluate(() => [...document.querySelectorAll('#fileMenu button')].filter(b => !b.closest('[hidden]:not(.rt-menu)') && /Picture of the bench|Video|An object/.test(b.textContent)).map(b => b.textContent))).join(); await p.keyboard.press('Escape');
  const q = await page(); { const c = q.waitForEvent('filechooser'); await q.keyboard.press('Control+o'); await (await c).setFiles(file); await q.waitForTimeout(1200); out.open = await q.evaluate(() => window.JEKray.serialize().elements.length); }
  const r = await page(); out.drop = await r.evaluate(async t => { const d = new DataTransfer(); d.items.add(new File([t], 'doublet.zmx')); const e = new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true }); document.getElementById('lensWs').dispatchEvent(e); await new Promise(f => setTimeout(f, 1200)); return [e.defaultPrevented, window.JEKray.serialize().elements.length].join(); }, zmx);
  say('11 lens files and the layout from the File menu', is(out.import) && !out.zmx && !out.png && !out.svg && !out.pdf && !out.menu && out.open === 3 && out.drop === 'true,3', out);
}
{
  // the ready-made design is nobody's work: a new one asked for says nothing of it, on a first visit and after a reload; one that was changed is said, and kept
  const p = await (await b.newContext({ viewport: { width: 1500, height: 900 } })).newPage(), at = `http://localhost:${srv.address().port}/jek/tools/jekray.html?optic`, ready = async () => { await p.locator('.rt-ldata input[aria-label*="adius"]').first().waitFor(); await p.waitForTimeout(1200); };
  const said = () => p.getByText('was not saved').count(), dot = () => p.evaluate(() => !document.getElementById('saveDot').hidden), fresh = async () => { await p.evaluate(() => { location.hash = '#new'; }); await p.waitForTimeout(1200); return [await said(), await dot()].join(); }, out = [];
  await p.goto(at + '#new'); await ready(); out.push([await said(), await dot()].join()); await p.reload(); await ready(); out.push(await fresh(), await fresh());
  const i = p.locator('.rt-ldata input[aria-label*="adius"]').first(); await i.click(); await p.keyboard.press('Control+A'); await p.keyboard.type('70'); await p.keyboard.press('Enter'); await p.waitForTimeout(500); const edited = await dot(); out.push(await fresh());
  say('17 a new design says nothing of the ready-made one, and says what became of one that was changed', edited && out.join('|') === '0,false|0,false|0,false|1,false', [edited, out]);
}
{
  // the first lens of a design taken out, and the last: said, as one in the middle is (a lens, the stop, a lens, read from a .zmx)
  const surf = (n, c, t, more = []) => ['SURF ' + n, ...more, '  TYPE STANDARD', '  CURV ' + c, '  DISZ ' + t, ...(n && n < 6 ? ['  DIAM 8 1 0 0 1 ""'] : [])], glass = ['  GLAS N-BK7 0 0 1.5168 64.17'];
  const zmx = ['VERS 140124 258 36214', 'MODE SEQ', 'UNIT MM X W X CM MR CPMM', 'ENPD 8', 'FTYP 0 0 1 1 0 0 0', 'YFLN 0', 'WAVM 1 0.55 1', 'PWAV 1', ...surf(0, 0, 'INFINITY'), ...surf(1, 0.02, 4, glass), ...surf(2, -0.02, 3), ...surf(3, 0, 3, ['  STOP']), ...surf(4, 0.01, 3, glass), ...surf(5, -0.01, 25), ...surf(6, 0, 0)].join('\n');
  const p = await page(), out = [];
  await p.evaluate(async t => { const d = new DataTransfer(); d.items.add(new File([t], 'two.zmx')); document.getElementById('lensWs').dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })); await new Promise(f => setTimeout(f, 1500)); }, zmx);
  for (const k of [1, 2, 5]) {              // (its first lens, by its front and by its back, and its last)
    await p.locator('.rt-ldata table.rt-ltable tbody tr').nth(k).locator('td').first().click(); await p.waitForTimeout(200); await p.getByRole('button', { name: 'Remove', exact: true }).click(); await p.waitForTimeout(400);
    out.push(await p.evaluate(() => { const t = document.getElementById('lensToast'); return t.classList.contains('show') ? t.textContent : 'nothing said'; })); await p.locator('#lensWs button[aria-label="Undo"]').click(); await p.waitForTimeout(400);
  }
  say('18 a lens taken out at either end is said', [0, 1].every(i => /^Taken out\. .*now comes first\./.test(out[i])) && /^Taken out\. .+ now comes last, [\d.]+ mm before the image\./.test(out[2]), out);
}
await b.close(); srv.close();
process.exit(failed ? 1 : 0);
