// Exercise the normal entry page with an existing cloud link and no hub.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkRetry, mockCloud } from '../../shared/test/cloud.mjs';

export async function checkDirect(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const content = readFileSync(new URL('../../demos/einzel-lens.jekion', import.meta.url), 'utf8');
  const saves = await mockCloud(page, { id: 'bion', name: 'Einzel lens', tool: 'jekion', workspace_id: 'w_me', version: 4, content });
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  try {
    await page.goto(base + '/jek/tools/jekion.html#cloud=bion');
    await page.waitForFunction(() => window.JEKion?.cloud.link()?.id === 'bion');
    const count = await page.evaluate(() => window.JEKion.project().detectors.length);
    await page.fill('#projName', 'Detector test');
    await page.click('#btnAdd');
    await page.getByRole('menuitem', { name: /^Detector/ }).click();
    await checkRetry(page, saves, () => window.JEKion.cloud.push(), 'jek-ion', 'bion', 'Detector test');
    assert.equal(JSON.parse(saves[0].content).detectors.length, count + 1);
    await page.reload();
    await page.waitForFunction(() => window.JEKion?.project().name === 'Detector test');
    assert.equal(await page.evaluate(() => window.JEKion.project().detectors.length), count + 1);
    assert.equal(await page.evaluate(() => window.JEKion.cloud.link().version), 5);
    assert.deepEqual(errors, []);
    console.log('jekion.html: added a detector, retried a failed save and restored the bench');
  } finally {
    await page.close();
  }
}
