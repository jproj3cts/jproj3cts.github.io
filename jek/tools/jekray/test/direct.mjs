// Open the real entry pages in fresh profiles. No hub, test mode or live account.
import assert from 'node:assert/strict';

export async function checkDirect(browser, base) {
  for (const page of ['jekray.html', 'jekray-dev.html']) {
    const p = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    const errors = [];
    p.on('pageerror', err => errors.push(err.message));
    p.on('response', r => { if (r.url().startsWith(base + '/') && r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    try {
      await p.route('http://localhost:8787/**', route => route.abort());
      await p.goto(base + '/jek/tools/' + page + '#demo=split-laser');
      await p.waitForFunction(() => window.JEKray?.project().name === 'Two launches from one laser');
      const count = await p.evaluate(() => window.JEKray.project().elements.length);
      assert.ok(count > 0);
      await p.click('#btnAddPart');
      await p.fill('#picker input[type=search]', 'mirror');
      await p.press('#picker input[type=search]', 'Enter');
      await p.waitForFunction(n => window.JEKray.project().elements.length === n + 1, count);
      await p.fill('#projName', 'Local optical bench');
      await p.waitForFunction(() => JSON.parse(localStorage.getItem('jek-raytracer-session-v1'))?.name === 'Local optical bench');
      await p.reload();
      await p.waitForFunction(() => window.JEKray?.project().name === 'Local optical bench');
      assert.equal(await p.evaluate(() => window.JEKray.project().elements.length), count + 1);
      assert.deepEqual(errors, []);
      console.log(page + ': opened a demo, added a mirror and restored the edited bench');
    } finally {
      await p.close();
    }
  }
}
