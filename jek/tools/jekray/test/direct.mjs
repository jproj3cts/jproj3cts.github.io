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
      const url = base + '/jek/tools/' + page;
      const [demo] = await Promise.all([
        p.waitForResponse(base + '/jek/tools/demos/split-laser.jekray'),
        p.goto(url + '#demo=split-laser'),
      ]);
      assert.equal(demo.status(), 200, 'split-laser demo must load');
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
      console.log(page + ': opened a demo, added a mirror and restored the edited bench');
      if (page === 'jekray.html') await checkModes(p, url, count + 1);
      assert.deepEqual(errors, []);
    } finally {
      await p.close();
    }
  }
}

// All four entry points use the same origin and browser profile.
async function checkModes(page, url, benchSize) {
  const modes = ['optic', 'rf', 'rfd'];
  for (const mode of modes) {
    await page.goto(url + '?' + mode);
    await page.waitForFunction(() => !!window.JEKray);
    await page.fill('#projName', 'Local ' + mode);
    await page.waitForFunction(m => JSON.parse(localStorage.getItem('jek-raytracer-session-v1-' + m))?.name === 'Local ' + m, mode);
  }
  for (const mode of ['', ...modes]) {
    await page.goto(mode ? url + '?' + mode : url);
    await page.waitForFunction(() => !!window.JEKray);
    assert.equal(await page.evaluate(() => window.JEKray.project().name), mode ? 'Local ' + mode : 'Local optical bench');
    if (!mode) assert.equal(await page.evaluate(() => window.JEKray.project().elements.length), benchSize);
  }
  console.log('jekray.html: restored the bench, Optics designer, RF bench and RF designer separately');
}
