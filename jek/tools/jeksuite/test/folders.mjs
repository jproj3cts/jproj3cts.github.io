// node test/folders.mjs <new output directory> from jeksuite/. Compare with a separate run.
// Serve checkout files directly through Playwright. All API traffic goes to fake-api.mjs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { cpus, release } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { folderCounts } from '../src/core/files.js';
import { fakeData, route, WS } from './fake-api.mjs';

const root = resolve(import.meta.dirname, '../../../..'), origin = 'http://localhost:8767';
const out = process.argv[2];
assert(out, 'Give a new directory for captures');
mkdirSync(out);
const save = (name, data) => writeFileSync(join(out, name + '.json'), JSON.stringify(data, null, 2) + '\n');
const hash = data => createHash('sha256').update(data).digest('hex');
const fixture = fakeData(), clock = '2026-11-08T12:00:00Z';
const counts = [null, 'jekray', 'jekcad', 'jekfilm', 'jekion', 'jekoptic', 'file', 'unknown'].map(app =>
  [app, [...folderCounts(fixture.folders[WS], fixture.benches[WS], app)].map(([id, c]) => [id, c.n, Object.entries(c.apps)])]);
save('counts', counts);

async function capture(browser, build, theme, phone) {
  const name = [build, theme, phone ? 'phone' : 'laptop'].join('-');
  const settings = { viewport: phone ? { width: 390, height: 800 } : { width: 1300, height: 860 },
    hasTouch: phone, colorScheme: theme, deviceScaleFactor: 1, locale: 'en-GB', timezoneId: 'Asia/Shanghai', serviceWorkers: 'block' };
  const p = await browser.newPage(settings);
  p.setDefaultTimeout(6000);
  const errors = [], requests = [], states = [], traffic = [];
  p.on('pageerror', e => errors.push(e.message));
  const failure = 'http://localhost:8787/v1/workspaces/' + WS + '/folders';
  let simulateFailure = false;
  p.on('console', e => {
    if (e.type() !== 'error') return;
    if (simulateFailure && e.location().url === failure && e.text().includes('503')) return;
    errors.push(e.text());
  });
  p.on('requestfailed', r => errors.push(r.url() + ' ' + r.failure().errorText));
  p.on('request', r => {
    if (r.url().startsWith('http://localhost:8787/')) requests.push(r);
  });
  p.on('response', r => {
    if (!r.ok() && !(simulateFailure && r.status() === 503 && r.url() === failure)) errors.push(r.status() + ' ' + r.url());
  });
  await p.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.origin !== origin || !u.pathname.startsWith('/jek/')) return r.abort();
    return r.fulfill({ path: join(root, u.pathname) });
  });
  await route(p, { signedIn: true });
  await p.clock.setFixedTime(new Date(clock));
  await p.addInitScript(t => localStorage.setItem('jekray-theme', t), theme);
  const press = selector => phone ? p.tap(selector) : p.click(selector);
  const rail = title => press('#homeRail button[title="' + title + '"]');
  const foldersReady = () => p.waitForFunction(() =>
    document.querySelector('[data-folder=f2] .rt-hcount')?.textContent === '1 folder, 4 items' &&
    document.querySelector('[data-folder=f2] .jekcad') && document.querySelector('[data-tree=f1] .rt-hcount')?.textContent === '3');
  async function shot(step) {
    // Let hover styling and the account button finish transitioning before reading layout.
    await p.mouse.move(1, 1);
    // Chromium's native tap highlight fades outside the document animation timeline.
    if (phone) await p.waitForTimeout(400);
    const state = await p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(i => i.decode()));
      const deadline = performance.now() + 4000;
      for (let quiet = 0; quiet < 3;) {
        await new Promise(done => requestAnimationFrame(done));
        const active = document.getAnimations().filter(a => a.pending || a.playState === 'running');
        if (performance.now() > deadline) throw new Error('Unsettled animations: ' + active.map(a => a.transitionProperty));
        quiet = active.length ? 0 : quiet + 1;
      }
      const visible = [...document.querySelectorAll('body *')].filter(e => e instanceof HTMLElement && e.getClientRects().length);
      const elements = visible.map(e => {
        const { x, y, width, height } = e.getBoundingClientRect();
        const hit = document.elementFromPoint(x + width / 2, y + height / 2);
        return [e.tagName, e.id, e.className, x, y, width, height, e.scrollLeft, e.scrollTop,
          e.tabIndex, !!e.disabled, e.checked, e.value, e.getAttribute('aria-label'), e.getAttribute('aria-current'), visible.indexOf(hit?.closest('button,a,input,select,[tabindex]'))];
      });
      return { theme: document.documentElement.dataset.rtTheme, text: document.body.innerText, elements,
        focus: visible.indexOf(document.activeElement), scroll: [scrollX, scrollY], storage: Object.entries(localStorage).sort(),
        choices: [...document.querySelectorAll('.rt-hmenu [data-to]')].map(o => [o.dataset.to, o.textContent]),
        cards: [...document.querySelectorAll('.rt-hcard')].map(e => [e.dataset.folder || e.dataset.bench, e.hidden, e.classList.contains('picked')]) };
    });
    assert.equal(state.theme, theme);
    states.push({ step, ...state });
    await p.screenshot({ path: join(out, name + '-' + step + '.png') });
  }
  console.log(name);
  await p.goto(origin + '/jek/tools/' + (build === 'built' ? 'jeksuite.html' : 'jeksuite-dev.html'));
  await foldersReady();
  await p.evaluate(() => document.fonts.ready);
  const environment = await p.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return { renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
      fonts: [...document.fonts].filter(f => f.status === 'loaded').map(f => [f.family, f.weight, f.style]).sort() };
  });
  await shot('root');
  await press('[data-folder=f2] .rt-hpick');
  await press('#homePicked button:has-text("Move to")');
  await p.waitForSelector('.rt-hmenu [data-to]');
  await shot('move');
  assert.deepEqual(states.at(-1).choices.map(x => x[1]), ['My benches', 'Levisense']);
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  await press('[data-folder=f2] .rt-hopen');
  await p.waitForSelector('[data-folder=f3]');
  await p.waitForTimeout(700);   // (a second press at the same place sooner is a double-click's, and is let pass)
  await press('[data-folder=f3] .rt-hopen');
  await p.waitForSelector('[data-bench=b7]');
  assert.equal(await p.textContent('#homeCrumbs'), 'My benches › Absorption › Old runs');
  await shot('nested');
  await rail('Recent');
  await p.waitForSelector('[data-bench=b1]');
  await press('#homeTools button[title="Show as a list"]');
  await p.waitForSelector('.rt-htable');
  await p.selectOption('#homeTools select', 'name');
  await p.waitForFunction(() => document.querySelector('.rt-hcard[data-bench]')?.dataset.bench === 'b9');
  await press('[data-bench=b9] .rt-hpick');
  await p.keyboard.press('Tab');
  await shot('sorted');
  await p.keyboard.press('Escape');
  await rail('Levitation lab');
  await p.waitForSelector('[data-bench=b4]');
  await shot('team');
  await rail('My benches');
  await foldersReady();
  await shot('return');
  await press('#homeRail .rt-happbtn.jekfilm');
  await p.waitForFunction(() => document.querySelector('[data-folder=f2] .rt-hcount')?.textContent === '1 coating');
  await shot('filtered');
  assert.equal(await p.locator('[data-folder=f1][hidden]').count(), 1);
  simulateFailure = true;
  await p.route(failure, r => r.fulfill({ status: 503, json: { error: { message: 'Offline' } },
    headers: { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true' } }), { times: 1 });
  await press('[data-folder=f2] .rt-hopen');
  await p.getByText('The service did not answer, so this is the list as it last was.').waitFor();
  await shot('error');
  simulateFailure = false;
  // Complete the outgoing page's usage batch before Chromium discards its response on reload.
  await flush();
  await p.reload();
  await p.waitForFunction(() => document.querySelector('[data-folder=f2] .rt-hcount')?.textContent === '1 coating');
  await shot('reload');
  await flush();
  async function flush() {
    const flushed = p.waitForResponse('http://localhost:8787/v1/events');
    await p.evaluate(() => dispatchEvent(new Event('pagehide')));
    await (await flushed).finished();
    await p.waitForLoadState('networkidle');
    traffic.push(...await Promise.all(requests.splice(0).map(async req => {
      const r = await req.response();
      assert(r, req.method() + ' ' + req.url() + ' ' + req.failure()?.errorText);
      return [req.method(), req.url(), req.postData(), r.status(), hash(await r.body())];
    })));
  }
  save(name, { settings, environment, states, traffic });
  assert.equal(traffic.filter(row => row[3] === 503).length, 1);
  assert(traffic.every(([method, url]) => method === 'GET' || (method === 'POST' && url.endsWith('/v1/events'))));
  assert.deepEqual(errors, []);
  await p.close();
}

// Pin software compositing and repaint whole tiles. Partial repaints can leave different
// antialiasing on rounded borders even after their transitions have ended.
const args = ['--disable-gpu', '--disable-partial-raster'];
const browser = await chromium.launch({ args });
try {
  save('environment', { os: process.platform, release: release(), cpu: cpus()[0].model, node: process.version,
    playwright: createRequire(import.meta.url)('playwright/package.json').version, chromium: browser.version(),
    clock, args, fixture: hash(JSON.stringify(fixture)) });
  for (const build of ['built', 'dev']) for (const theme of ['dark', 'light']) for (const phone of [false, true])
    await capture(browser, build, theme, phone);
} finally {
  await browser.close();
}

