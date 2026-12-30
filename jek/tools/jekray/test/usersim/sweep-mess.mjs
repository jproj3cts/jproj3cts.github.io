// Sweeps under a restless hand: a bench that moves, and a run of things done to it at once and out of turn (Play, Pause, Undo, 3D, another
// tab, the light, a drag, a setting typed, its steps, another example), by a seed so that a failure comes again. After each run the page must
// answer, stop when it is paused, play when it is asked to, and finish its work.
//   node sweep-mess.mjs <example,…> <seeds from> <to> [port]          with Playwright, from a checkout
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire('/')('playwright'), root = fileURLToPath(new URL('../../../../../', import.meta.url));
const [which = 'michelson', from = '1', to = '3', port = '8951'] = process.argv.slice(2);
const srv = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' }); process.on('exit', () => srv.kill()); await new Promise(r => setTimeout(r, 900));
const b = await chromium.launch({ args: ['--enable-unsafe-webgpu'] }); let bad = 0;
for (const name of which.split(',')) for (let seed = +from; seed <= +to; seed++) {
  const c = await b.newContext({ viewport: { width: 1300, height: 800 } }), p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load|ERR_|CORS|WebGL|GL Driver/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  const did = [], ans = (f, a) => Promise.race([p.evaluate(f, a), new Promise((r, j) => setTimeout(() => j(new Error('the page did not answer in 20 s')), 20000))]);
  let r = seed * 7919; const rnd = n => { r = (r * 1103515245 + 12345) & 0x7fffffff; return Math.floor(r / 65536) % n; };
  try {
    await p.goto(`http://localhost:${port}/jek/tools/jekray.html#demo=${name}`); await p.waitForFunction(() => window.JEKray && JEKray.layers && !document.getElementById('btnPlayAll').disabled, null, { timeout: 30000 }); await p.waitForTimeout(1200);
    const acts = {
      play: () => document.getElementById('btnPlayAll').click(), pause: () => document.getElementById('btnPauseAll').click(),
      undo: () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })), redo: () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', ctrlKey: true, bubbles: true })),
      three: () => { JEKray.view3d.set(!JEKray.view3d.on()); }, light: k => { const q = [...document.querySelectorAll('.three [data-light]')]; if (q.length) q[k % q.length].click(); },
      look: k => { const q = [...document.querySelectorAll('[data-gfx]')]; if (q.length) q[k % q.length].click(); },
      drag: k => { const E = JEKray.serialize().elements.filter(e => e.type !== 'draw' && !e.locked), P = E[k % E.length], cv = document.getElementById('bench'), q = cv.getBoundingClientRect(), v = JEKray.setView({}), x = q.left + q.width / 2 + (P.x - v.cx) * v.scale, y = q.top + q.height / 2 - (P.y - v.cy) * v.scale;
        const ev = (t, dx, o) => cv.dispatchEvent(new PointerEvent(t, { pointerId: 9, pointerType: 'mouse', button: 0, buttons: 1, bubbles: true, cancelable: true, clientX: x + dx, clientY: y, ...o })); ev('pointerdown', 0); for (let i = 1; i < 6; i++) ev('pointermove', 2 * i); ev('pointerup', 10, { buttons: 0 }); },
      steps: k => { const e = JEKray.serialize().elements.find(e => e.sweeps && Object.keys(e.sweeps).length); if (e) JEKray.sweepSet(e.name, Object.keys(e.sweeps)[0], { steps: [12, 48, null][k % 3] }); },
      tab: () => { const t = [...document.querySelectorAll('#benchTabs button, .rt-tabs button')]; if (t.length > 1) t[t.length - 1].click(); }, type: k => { const i = [...document.querySelectorAll('#panel input[inputmode=decimal]')].filter(x => x.offsetParent); const x = i[k % (i.length || 1)]; if (x) { x.focus(); x.value = String(+(x.value || x.placeholder || 1) * 1.01); x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); x.blur(); } },
    }, list = Object.keys(acts);
    for (let i = 0; i < 16; i++) { const a = i % 4 === 0 ? 'play' : list[rnd(list.length)], k = rnd(97); did.push(a + (/light|look|drag|steps|type/.test(a) ? k : '')); await ans(`(${acts[a]})(${k})`); await p.waitForTimeout([0, 15, 60, 250, 700][rnd(5)]); }
    // stopped: nothing plays, nothing moves
    const stopped = await ans(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), at = () => JSON.stringify(JEKray.project().elements.map(e => [e.x, e.y, e.angle, e.wavelength, e.temp])); document.getElementById('btnPauseAll').click(); JEKray.sweepPause(); await w(900); const a = at(); await w(500); return { playing: JEKray.layers().playing, still: at() === a, open: !!document.querySelector('dialog[open]') }; });
    const has = await ans(() => JEKray.serialize().elements.some(e => e.sweeps && Object.keys(e.sweeps).length));
    // played again: it moves, or says what it is waiting for
    const again = has && await ans(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), at = () => JSON.stringify(JEKray.project().elements.map(e => [e.x, e.y, e.angle, e.wavelength, e.temp, e.sep, e.axis, e.g0])); const btn = document.getElementById('btnPlayAll'); if (btn.disabled) return { greyed: true }; const a = at(); btn.click(); for (let i = 0; i < 60; i++) { await w(200); if (at() !== a) return { moved: i * 200 }; } return { moved: null, busy: JEKray.activity().bench, L: JEKray.layers() }; });
    await ans(() => { document.getElementById('btnPauseAll').click(); JEKray.sweepPause(); });
    const W = await ans(() => JEKray.workersOk()), dead = Object.keys(W).filter(k => !W[k]);
    const why = [stopped.playing && 'still playing', !stopped.still && 'still moving after Pause', again && again.greyed && 'Play greyed', again && again.moved === null && !again.busy && 'does not play again, and says nothing', again && again.moved === null && again.busy && 'slow to play: ' + again.busy, dead.length && 'worker given up: ' + dead, errs.length && 'errors: ' + [...new Set(errs)].slice(0, 3).join(' | ')].filter(Boolean);
    if (why.length) bad++; console.log(`${name} ${seed}: ${why.length ? '** ' + why.join('; ') + '\n     ' + did.join(' ') : 'fine' + (again ? ', plays again after ' + again.moved + ' ms' : '')}`);
  } catch (e) { bad++; console.log(`${name} ${seed}: ** ${String(e.message).split('\n')[0]} ${errs.slice(0, 2).join(' | ')}\n     ${did.join(' ')}`); }
  await c.close();
}
console.log(bad + ' with something wrong'); await b.close(); process.exit(0);
