// Sweeps and freezes: each example as a reader has it (workers on, no test mode), its sweeps and drives played in 2D or 3D, then paused.
//   node sweep-stalls.mjs [names, comma separated | all] [2d|3d] [seconds] [out.json]
// The live page in an ordinary Chrome window, a profile of its own thrown away afterwards. BASE=http://127.0.0.1:8123 for another copy;
// HEADLESS=1 with no screen. A line an example: the page's longest hold-up while it opens, plays and stops; pictures drawn a second; the longest wait
// between two pictures while it plays; whether anything still plays or draws after Pause, and how long until all its work is done; errors.
// TURN=1, in 3D: the view is turned with the mouse's own events, 3 s with nothing playing and then all the while the sweep plays, and the longest hold-up and the
// frames a second of each are given side by side.
// Only worth reading on a machine with nothing else on it.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [which = 'all', mode = '2d', secs = '6', file] = process.argv.slice(2), demos = fileURLToPath(new URL('../../../demos/', import.meta.url));
const BASE = process.env.BASE || 'https://jeksys.net', chrome = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium'].find(existsSync);
const moves = n => JSON.parse(readFileSync(demos + n + '.jekray', 'utf8')).elements.some(e => (e.sweeps && Object.keys(e.sweeps).length) || e.kind === 'sig' || e.type === 'chopper');
const names = which !== 'all' ? which.split(',') : readdirSync(demos).filter(f => f.endsWith('.jekray')).map(f => f.slice(0, -7)).filter(moves);
const sleep = ms => new Promise(r => setTimeout(r, ms)), profile = mkdtempSync(join(tmpdir(), 'jekray-stall-')), all = [];
const b = spawn(chrome, ['--user-data-dir=' + profile, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--start-maximized', ...(process.env.HEADLESS ? ['--headless=new', '--no-sandbox', '--enable-unsafe-swiftshader', '--window-size=1920,1080'] : []), 'about:blank'], { stdio: 'ignore' });

const WATCH = `(() => { window.__lt = []; window.__err = []; addEventListener('error', e => __err.push(String(e.message))); addEventListener('unhandledrejection', e => __err.push(String(e.reason)));
  const ce = console.error; console.error = (...a) => { __err.push(a.map(String).join(' ')); ce(...a); };
  new PerformanceObserver(l => { for (const e of l.getEntries()) __lt.push([e.startTime, Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); })()`;
const PLAY = `(async () => {
  const J = window.JEKray, wait = ms => new Promise(r => setTimeout(r, ms)), worst = (a, z) => Math.max(0, ...__lt.filter(x => x[0] >= a - 5 && x[0] < z).map(x => x[1])), three = ${mode === '3d'};
  await wait(2500); if (J.view3d.on() !== three) await J.view3d.set(three); await wait(2500);
  const open = worst(0, performance.now()), greyed = document.getElementById('btnPlayAll').disabled; document.getElementById('btnPlayAll').click();
  const turn = f => { const at = k => [400 + 200 * Math.sin(2 * Math.PI * k / 180), 300 + 30 * Math.sin(4 * Math.PI * k / 180)]; J.view3d.pointer(f ? 'pointermove' : 'pointerdown', ...at(f), { button: 2, buttons: 2 }); };
  const TURN = ${!!process.env.TURN} && three; let still = null, f = 0;
  if (TURN) { document.getElementById('btnPauseAll').click(); await J.settled(30000); await wait(500); turn(0); const a = performance.now(); while (performance.now() - a < 3000) { await new Promise(r => requestAnimationFrame(r)); turn(++f); } still = { worst: worst(a, performance.now()), fps: Math.round(f / 3) }; document.getElementById('btnPlayAll').click(); f = 0; }
  const t0 = performance.now(); let d = J.layers().drawn, last = t0, wait1 = null, gap = 0, n = 0;
  while (performance.now() - t0 < ${+secs * 1000}) { await new Promise(r => requestAnimationFrame(r)); if (TURN) turn(++f); const now = performance.now(), k = J.layers().drawn; if (k !== d) { if (wait1 === null) wait1 = now - t0; else gap = Math.max(gap, now - last); n++; d = k; last = now; } }
  const L = J.layers(), t1 = performance.now(); if (TURN) J.view3d.pointer('pointerup', 400, 300, { button: 2, buttons: 0 }); gap = Math.max(gap, t1 - last);
  document.getElementById('btnPauseAll').click(); await wait(300); const left = J.layers().playing, done = await Promise.race([J.settled(30000).then(() => performance.now() - t1), wait(31000).then(() => null)]);
  await wait(500); const a = J.layers().drawn; await wait(800);
  return JSON.stringify({ window: innerWidth + ' x ' + innerHeight + ' at ' + devicePixelRatio, opening: open, playing: worst(t0, t1), stopping: worst(t1, performance.now()), over200: __lt.filter(x => x[0] >= t0 && x[1] > 200).length, pictures: +(n / ${+secs}).toFixed(1),
    first: wait1 && Math.round(wait1), gap: Math.round(gap), turning: TURN ? { still, playing: Math.round(f / ${+secs}) } : null, greyed, rendering: L.rendering, left, doneAfter: done && Math.round(done), after: J.layers().drawn - a, busy: J.activity().bench, gaveUp: Object.entries(J.workersOk()).filter(x => !x[1]).map(x => x[0]), errors: [...new Set(__err)].slice(0, 3) }); })()`;

try {
  const f = join(profile, 'DevToolsActivePort'); for (let i = 0; i < 200 && !existsSync(f); i++) await sleep(100); await sleep(300);
  const port = readFileSync(f, 'utf8').split('\n')[0], tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl), wait = new Map(); let id = 0; await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); } };
  const LIMIT = 90 + +secs;          // (the play itself, and what is waited for before and after it)
  const send = (method, params = {}) => new Promise((r, j) => { const n = ++id, t = setTimeout(() => j(new Error('the page did not answer in ' + LIMIT + ' s: frozen')), LIMIT * 1000); wait.set(n, d => { clearTimeout(t); r(d); }); ws.send(JSON.stringify({ id: n, method, params })); });
  const ask = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'the page threw'); return r.result?.result?.value; };
  await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  console.log((await send('Browser.getVersion')).result.product, '|', BASE, '|', mode);
  for (const name of names) {
    let r = { bench: name };
    try {
      await send('Page.navigate', { url: 'about:blank' }); await sleep(300); await send('Storage.clearDataForOrigin', { origin: BASE, storageTypes: 'all' }); await send('Page.navigate', { url: `${BASE}/jek/tools/jekray.html#demo=${name}` });
      for (let i = 0; ; i++) { await sleep(200); if (await ask('!!(window.JEKray && JEKray.layers && JEKray.settled && document.readyState === "complete")').catch(() => false)) break; if (i > 200) throw new Error('the page did not open'); }
      r = { bench: name, ...JSON.parse(await ask(PLAY)) };
      const bad = [r.opening > 200 && 'freeze opening', r.playing > 200 && 'freeze playing', r.stopping > 200 && 'freeze stopping', r.gap > 1000 && 'picture stood still', r.left && 'still playing after Pause', r.after && 'still drawing after Pause', r.doneAfter === null && 'work never done', r.gaveUp.length && 'worker given up', r.errors.length && 'errors'].filter(Boolean);
      console.log(`${name}: opening ${r.opening} ms, playing ${r.playing} (${r.over200} over 200), stopping ${r.stopping}; ${r.pictures} pictures/s, first ${r.first}, longest wait ${r.gap}; all done ${r.doneAfter} after Pause${r.turning ? `; TURNED: nothing playing ${r.turning.still.worst} ms, ${r.turning.still.fps} frames/s; playing ${r.playing} ms, ${r.turning.playing} frames/s` : ''}${r.greyed ? '; Play greyed' : ''}${r.rendering ? '; still rendering' : ''}${bad.length ? ' ** ' + bad.join(', ') : ''}${r.errors.length ? ' ' + r.errors.join(' | ').slice(0, 300) : ''}`);
    } catch (e) { r.failed = String(e.message || e).split('\n')[0]; console.log(name + ': ** ' + r.failed); }
    all.push(r); if (file) writeFileSync(file, JSON.stringify(all, null, 1));
  }
  await send('Browser.close').catch(() => {});
} finally { b.kill(); await sleep(1500); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
process.exit(0);
