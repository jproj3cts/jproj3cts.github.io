// The mounts under a restless hand: benches opened one over another, undone, turned, switched to 3D and its graphics changed while the mounts'
// outlines are still being worked out, by a seed so that a failure comes again. Left alone after it, the bench must be the one a fresh page makes
// of the same file: the same parts and mounts in the same places, and the same light.
//   node mount-mess.mjs <seeds from> <to> [port]          with Playwright, from a checkout
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire('/')('playwright'), root = fileURLToPath(new URL('../../../../../', import.meta.url));
const [from = '1', to = '3', port = '8971'] = process.argv.slice(2), LIGHT = /levitated|whole|pdh|lattice|laser-threshold/;
const names = readdirSync(root + 'jek/tools/demos').filter(f => f.endsWith('.jekray') && !LIGHT.test(f)).map(f => f.slice(0, -7)).sort();
const srv = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' }); process.on('exit', () => srv.kill()); await new Promise(r => setTimeout(r, 900));
const b = await chromium.launch({ args: ['--enable-unsafe-webgpu'] }), url = `http://localhost:${port}/jek/tools/jekray.html`; let bad = 0;
const open = async errs => { const c = await b.newContext({ viewport: { width: 1300, height: 800 } }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (/^JEKray .*(worker|error)/i.test(m.text())) errs.push(m.text().slice(0, 200)); }); await p.goto(url); await p.waitForFunction(() => window.JEKray && JEKray.load && JEKray.settled); return p; };
// the bench as it stands once settled: every part's and mount's place and size, and where each beam goes
const state = p => p.evaluate(async () => { const J = JEKray; J.view3d.set(false); J.sweepPause(); document.querySelector('.three [data-light="gauss"]').click(); await J.settled(30000); const n = v => typeof v === 'number' ? +v.toPrecision(7) : v;
  return { file: JSON.stringify(J.serialize()), parts: J.project().elements.map(e => [e.id, e.type, n(e.x), n(e.y), n(e.z), n(e.angle), n(e.tip), n(e.roll), e.size && n(e.size), e.mesh ? e.mesh.length : 0].join(' ')).sort(), light: J.traceInfo().rays }; });
for (let seed = +from; seed <= +to; seed++) {
  const errs = [], did = []; let r = seed * 7919, p, q; const rnd = n => { r = (r * 1103515245 + 12345) & 0x7fffffff; return Math.floor(r / 65536) % n; };
  try {
    p = await open(errs);
    for (let i = 0; i < 14; i++) {
      const a = i % 5 === 0 ? 'open' : ['open', 'turn', 'move', 'undo', 'redo', 'three', 'look', 'copy', 'remove'][rnd(9)], k = rnd(997); did.push(a + (a === 'open' ? ':' + names[k % names.length] : k));
      await Promise.race([p.evaluate(async ([a, k, name]) => { const J = JEKray, key = (key, o) => document.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, ...o })), E = J.serialize().elements.filter(e => !['draw', 'source'].includes(e.type) && !e.locked), P = E[k % (E.length || 1)];
        if (a === 'open') J.load(await (await fetch('/jek/tools/demos/' + name + '.jekray')).json()); else if (a === 'undo') key('z'); else if (a === 'redo') key('y'); else if (a === 'three') J.view3d.set(!J.view3d.on());
        else if (a === 'look') { const g = document.querySelectorAll('[data-gfx]'); if (g.length) g[k % 2].click(); } else if (P && a === 'turn') J.set(P.name, { angle: (P.angle || 0) + (k % 40) - 20 }); else if (P && a === 'move') J.set(P.name, { x: P.x + (k % 60) - 30, y: P.y + (k % 37) - 18 });
        else if (P && a === 'copy') { J.select(P.name); key('d'); } else if (P && a === 'remove') { J.select(P.name); key('Delete', { ctrlKey: false }); } }, [a, k, names[k % names.length]]), new Promise((x, j) => setTimeout(() => j(new Error('the page did not answer in 25 s, at ' + did.at(-1))), 25000))]);
      await p.waitForTimeout([0, 10, 50, 200, 600][rnd(5)]);
    }
    const A = await state(p), workers = await p.evaluate(() => JEKray.workersOk()); q = await open(errs); await q.evaluate(f => JEKray.load(JSON.parse(f)), A.file); const B = await state(q);
    const only = (x, y) => x.filter(v => !y.includes(v)), dead = Object.keys(workers).filter(k => !workers[k]);
    const why = [only(A.parts, B.parts).length && 'parts not as a fresh page has them: ' + only(A.parts, B.parts).slice(0, 2).join(' | ') + '  FRESH ' + only(B.parts, A.parts).slice(0, 2).join(' | '), A.light !== B.light && `light ${A.light} rays, fresh ${B.light}`, dead.length && 'worker given up: ' + dead, errs.length && 'errors: ' + [...new Set(errs)].slice(0, 3).join(' | ')].filter(Boolean);
    if (why.length) bad++; console.log(`${seed}: ${why.length ? '** ' + why.join('; ') + '\n     ' + did.join(' ') : 'fine, ' + A.parts.length + ' parts'}`);
  } catch (e) { bad++; console.log(`${seed}: ** ${String(e.message).split('\n')[0]} ${errs.slice(0, 2).join(' | ')}\n     ${did.join(' ')}`); }
  for (const x of [p, q]) if (x) await x.context().close();
}
console.log(bad + ' with something wrong'); await b.close(); process.exit(0);
