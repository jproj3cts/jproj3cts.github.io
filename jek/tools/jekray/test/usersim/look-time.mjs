/* The new 3D look timed on a real computer, as the owner's note of 29 Dec 2026 asks: the live page in an ordinary Chrome window, maximised,
   a profile of its own thrown away afterwards. For each bench: loaded afresh past the cache, how long its mounts stay plain shapes in 2D, how
   3D opens and at which setting, then the frames a second turning it at Fast, Fine and Finest (the note's own script, twice).
     node look-time.mjs [out.json]          BASE=http://127.0.0.1:8123 for another copy; BENCHES=michelson,pdh-lock; HEADLESS=1 to try it with no screen;
     EASE=1 for the change to Fast on a slow computer alone: 3D turned three times with no setting picked, as the computer is, then with its processor held back 8 times;
     WELCOME=1 for a first visit alone: nothing asked for in the address, the bench that opens left to itself for 8 s */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.env.BASE || 'https://jeksys.net', BENCHES = (process.env.BENCHES || 'michelson,pdh-lock,optical-lattice,whole-experiment,levitated-trap').split(',');
const chrome = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium'].find(existsSync);
const sleep = ms => new Promise(r => setTimeout(r, ms)), profile = mkdtempSync(join(tmpdir(), 'jekray-look-')), all = [];
const b = spawn(chrome, ['--user-data-dir=' + profile, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--start-maximized', ...(process.env.HEADLESS ? ['--headless=new', '--no-sandbox', '--enable-unsafe-swiftshader', '--window-size=1920,1080'] : []), 'about:blank'], { stdio: 'ignore' });

// the outlines: what is asked of the page's workers and when each comes back
const WATCH = `(() => { const O = window.__out = { asked: [], back: [], err: [] }, W = window.Worker;
  addEventListener('error', e => O.err.push(String(e.message))); addEventListener('unhandledrejection', e => O.err.push(String(e.reason)));
  window.Worker = class extends W { constructor(...a) { super(...a); this.__ids = new Set(); this.addEventListener('message', e => { if (e.data && this.__ids.delete(e.data.id)) O.back.push(performance.now()); }); }
    postMessage(m, ...r) { if (m && m.kind === 'topview') { this.__ids.add(m.id); O.asked.push(performance.now()); } return super.postMessage(m, ...r); } }; })()`;
const OPEN3D = `(async () => { const V = JEKray.view3d, L = []; let on = true, last = performance.now(); (function f() { const t = performance.now(); L.push(t - last); last = t; if (on) requestAnimationFrame(f); })();
  const t0 = performance.now(); await V.set(true); const up = performance.now() - t0; await new Promise(r => setTimeout(r, 3000)); on = false;
  const g = [...document.querySelectorAll('[data-gfx]')].find(b => b.getAttribute('aria-checked') === 'true');
  return JSON.stringify({ starts: g ? g.textContent : 'no setting shown', upMs: Math.round(up), longestFrameMs: Math.round(Math.max(...L)), framesOver100ms: L.filter(x => x > 100).length }); })()`;
const TURN = `(async () => {
  const V = JEKray.view3d, raf = () => new Promise(r => requestAnimationFrame(r)), wait = ms => new Promise(r => setTimeout(r, ms));
  await V.set(true); await wait(2000);
  const g = document.createElement('canvas').getContext('webgl'), e = g.getExtension('WEBGL_debug_renderer_info');
  const out = { card: g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER), window: innerWidth + ' x ' + innerHeight + ' at ' + devicePixelRatio };
  const all = [...document.querySelectorAll('[data-gfx]')], was = all.find(b => b.getAttribute('aria-checked') === 'true');
  for (const b of all.length ? all : [null]) {
    if (b) { b.click(); await wait(2500); }
    const o = [400, 300], L = [], end = performance.now() + 5000; let last = 0;
    V.pointer('pointerdown', ...o, { button: 2, buttons: 2 });
    for (let k = 1; performance.now() < end; k++) {
      V.pointer('pointermove', o[0] + 120 * Math.sin(Math.PI * k / 45), o[1] + 20 * Math.sin(Math.PI * k / 22.5), { button: 2, buttons: 2 });
      const t = await raf(); if (last) L.push(t - last); last = t;
    }
    V.pointer('pointerup', ...o, { button: 2, buttons: 0 });
    L.sort((a, b) => a - b);
    out[b ? b.textContent : 'Current version'] = Math.round(1000 * L.length / L.reduce((a, b) => a + b, 0)) + ' fps, slowest frame ' + Math.round(L[L.length - 1]) + ' ms';
  }
  if (was) was.click();
  return JSON.stringify(out);
})()`;
// with no setting picked: three turns of 4 s with a rest after each, the setting and what was said after it
const EASE = `(async () => {
  const V = JEKray.view3d, raf = () => new Promise(r => requestAnimationFrame(r)), wait = ms => new Promise(r => setTimeout(r, ms)), out = [];
  const at = () => [...document.querySelectorAll('[data-gfx]')].find(b => b.getAttribute('aria-checked') === 'true').textContent;
  await V.set(true); await wait(4000); out.push('starts ' + at());
  for (let n = 1; n <= 3; n++) {
    const o = [400, 300], L = [], end = performance.now() + 4000; let last = 0;
    V.pointer('pointerdown', ...o, { button: 2, buttons: 2 });
    for (let k = 1; performance.now() < end; k++) { V.pointer('pointermove', o[0] + 120 * Math.sin(Math.PI * k / 45), o[1] + 20 * Math.sin(Math.PI * k / 22.5), { button: 2, buttons: 2 }); const t = await raf(); if (last) L.push(t - last); last = t; }
    V.pointer('pointerup', ...o, { button: 2, buttons: 0 }); await wait(1200); L.sort((a, b) => a - b);
    out.push('turn ' + n + ': ' + L.length + ' frames, middle ' + Math.round(L[L.length >> 1]) + ' ms, then ' + at());
  }
  const t = document.getElementById('toast'); out.push('said: ' + (/slowly/.test(t.textContent) ? t.textContent : 'nothing'), 'kept: ' + localStorage.getItem('jek-3d-slow'));
  return JSON.stringify(out);
})()`;

try {
  const f = join(profile, 'DevToolsActivePort'); for (let i = 0; i < 200 && !existsSync(f); i++) await sleep(100); await sleep(300);
  const port = readFileSync(f, 'utf8').split('\n')[0], tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl), wait = new Map(); let id = 0; await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r, j) => { const n = ++id, t = setTimeout(() => j(new Error(method + ': no answer in 4 minutes')), 240000); wait.set(n, d => { clearTimeout(t); r(d); }); ws.send(JSON.stringify({ id: n, method, params })); });
  const ask = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'the page threw'); return r.result?.result?.value; };
  await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  console.log((await send('Browser.getVersion')).result.product, '|', BASE);
  if (process.env.WELCOME) {
    // a first visit: a browser that has never seen the page, nothing touched; when the bench and its 3D were up, then the frames as it plays
    const t0 = Date.now(), r = { bench: 'a first visit' }; await send('Page.navigate', { url: `${BASE}/jek/tools/jekray.html` });
    while (Date.now() - t0 < 60000 && !(await ask('!!(window.JEKray && JEKray.settled)').catch(() => false))) await sleep(50);
    r.pageMs = Date.now() - t0; while (Date.now() - t0 < 60000 && !(await ask('JEKray.view3d.on && JEKray.layers().playing > 0'))) await sleep(50);
    r.movingIn3dMs = Date.now() - t0; await sleep(2000);
    Object.assign(r, JSON.parse(await ask(`(async () => { const L = []; let last = 0; for (const end = performance.now() + 8000; performance.now() < end;) { const t = await new Promise(r => requestAnimationFrame(r)); if (last) L.push(t - last); last = t; }
      L.sort((a, b) => a - b); const e = JEKray.serialize().elements; return JSON.stringify({ parts: e.length, in3d: !!JEKray.view3d.on, playing: JEKray.layers().playing, inView: document.visibilityState, fps: Math.round(1000 * L.length / L.reduce((a, b) => a + b, 0)), slowestMs: Math.round(L.at(-1)), over50ms: L.filter(x => x > 50).length, errors: __out.err.slice(0, 3) }); })()`)));
    console.log(JSON.stringify(r, null, 1)); BENCHES.length = 0;
  }
  for (const name of BENCHES) {
    const r = { bench: name }; all.push(r);
    try {
      await send('Page.navigate', { url: 'about:blank' }); await sleep(300); await send('Page.navigate', { url: `${BASE}/jek/tools/jekray.html#demo=${name}` }); await sleep(3000); await send('Page.reload', { ignoreCache: true });
      const t0 = Date.now(), up = async () => { while (Date.now() - t0 < 90000) { await sleep(200); if (await ask('!!(window.JEKray && JEKray.settled && window.__out && document.readyState === "complete")').catch(() => false)) return; } throw new Error('the page did not open'); };
      await up(); await ask('JEKray.settled(60000)');
      // (all are back once as many came back as were asked for, and nothing new for a second and a half)
      for (let was = -1, n = 0; n < 60; n++) { const [a, c] = JSON.parse(await ask('JSON.stringify([__out.asked.length,__out.back.length])')); if (a === c && a === was) break; was = a; await sleep(1500); }
      Object.assign(r, JSON.parse(await ask(`JSON.stringify({ window: innerWidth + ' x ' + innerHeight + ' at ' + devicePixelRatio, inView: document.visibilityState, outlines: __out.asked.length, firstAskedMs: Math.round(__out.asked[0] || 0), lastBackMs: Math.round(__out.back.at(-1) || 0), plainForMs: Math.round((__out.back.at(-1) || 0) - (__out.asked[0] || 0)), errors: __out.err.slice(0, 3) })`)));
      if (process.env.EASE) {
        r.asItIs = JSON.parse(await ask(EASE)); await ask("localStorage.removeItem('jek-3d-slow')"); await send('Page.reload', { ignoreCache: true }); await sleep(3000); await ask('JEKray.settled(60000)');
        await send('Emulation.setCPUThrottlingRate', { rate: 8 }); r.heldBack = JSON.parse(await ask(EASE)); await send('Emulation.setCPUThrottlingRate', { rate: 1 }); await ask("localStorage.removeItem('jek-3d-slow')");
        throw new Error('no more: the change to Fast alone');
      }
      r.open3d = JSON.parse(await ask(OPEN3D)); r.turn = [];
      for (let k = 0; k < 2; k++) r.turn.push(JSON.parse(await ask(TURN)));
      r.errors = JSON.parse(await ask('JSON.stringify(__out.err.slice(0,3))'));
    } catch (e) { if (!process.env.EASE || !/^no more/.test(e.message)) r.failed = String(e.message || e); }
    console.log(JSON.stringify(r, null, 1)); if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(all, null, 1));
  }
  await send('Browser.close').catch(() => {});
} finally { b.kill(); await sleep(1500); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
process.exit(0);
