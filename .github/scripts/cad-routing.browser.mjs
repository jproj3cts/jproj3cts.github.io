// Run with the Playwright installation used by the CAD browser suite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mockStudio } from '../../jek/tools/jekcad/test/studio.mjs';

const tools = new URL('../../jek/tools/', import.meta.url);
const { chromium } = createRequire(new URL('jekcad/test/run.mjs', tools))('playwright');
for (const app of ['jekray', 'jekion', 'jekfilm']) {
  test(app + ' hands a legacy studio to the JEKcad tab', async t => {
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const url = 'http://localhost:8767/jek/tools/' + app + '.html';
    await page.route('**/*', r => r.abort());
    await page.route(url, r => r.fulfill({ path: fileURLToPath(new URL(app + '.html', tools)) }));
    await mockStudio(page);
    await page.goto(url + '#cloud=bcad');
    await page.waitForFunction(() => window.__opened.length > 0);
    assert.deepEqual(await page.evaluate(() => window.__opened.at(-1)), ['/jek/tools/jekcad.html#cloud=bcad', 'jekcad']);
  });
}
