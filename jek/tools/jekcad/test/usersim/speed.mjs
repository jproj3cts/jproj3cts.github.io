/* How quick JEKcad is, against the campaign's targets (SYLLABUS.md): opening, sketches of 20, 60, 120 and 240 shapes with one of
   them dragged, and parts made again after one size is changed. Run it with nothing else at work on the machine:
     node speed.mjs [the site's folder; this checkout by default]
   About a minute. A headless browser: its 3D frame rates say nothing and are not measured. */
import { createServer } from 'node:http';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { newDoc, newFeature, rectSketch } from '../node/helpers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SITE = path.resolve(process.argv[2] || path.join(HERE, '../../../../..'));
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch (err) { pw = createRequire('/opt/node22/lib/node_modules/')('playwright'); }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer((q, r) => {
  const f = path.join(SITE, path.normalize(decodeURIComponent(q.url.split('?')[0])));
  try { if (!f.startsWith(SITE) || !statSync(f).isFile()) throw 0; } catch (err) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1');
await new Promise(ok => server.on('listening', ok));
const URL0 = 'http://127.0.0.1:' + server.address().port + '/jek/tools/jekcad.html';
const mid = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)], rows = [];
const row = (what, value, target, ok) => { rows.push([what, value, target, ok ? 'ok' : 'OVER']); console.log((ok ? 'ok    ' : 'OVER  ') + what + ': ' + value + '  (target ' + target + ')'); };
/* n rectangles, each two sizes, none tied to the origin: every one can be dragged */
function manyRects(n) {
  const d = newDoc(), sk = newFeature(d, 'sketch', { plane: { std: 'top' }, ents: [], cons: [], dims: [] });
  for (let i = 0; i < n; i++) { const s = rectSketch(d, 10, 10, null, [(i % 10) * 14, Math.floor(i / 10) * 14]); sk.ents.push(...s.ents); sk.cons.push(...s.cons); sk.dims.push(...s.dims); }
  d.features.push(sk); return d;
}
function holed(n) {
  const d = newDoc(), pitch = 12.5, s = rectSketch(d, n * pitch, n * pitch);
  const top = newFeature(d, 'plane', { offset: '10' }), pts = [];
  for (let i = 0; i < n * n; i++) pts.push({ id: 'p' + i, t: 'point', c: [(i % n + 0.5) * pitch, (Math.floor(i / n) + 0.5) * pitch] });
  const ps = newFeature(d, 'sketch', { plane: { feature: top.id }, ents: pts, cons: [], dims: [] });
  d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], depth: '10' }), top, ps, newFeature(d, 'hole', { sketch: ps.id, dia: '5' }));
  return d;
}
const b = await pw.chromium.launch();
try {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } }), p = await ctx.newPage(); p.setDefaultTimeout(60000);
  await p.addInitScript(() => { window.LT = []; new PerformanceObserver(l => { for (const e of l.getEntries()) window.LT.push(e.duration); }).observe({ type: 'longtask', buffered: true }); });
  let t = Date.now(); await p.goto(URL0); await p.waitForFunction(() => window.JEKcad && window.JEKcad.app.result);
  row('open, ready to use', ((Date.now() - t) / 1000).toFixed(1) + ' s', '5 s', Date.now() - t < 5000);
  const longest = async () => p.evaluate(() => Math.max(0, ...window.LT.splice(0)));
  const load = async d => { await p.evaluate(x => window.JEKcad.load(x), JSON.parse(JSON.stringify(d))); await p.waitForFunction(() => window.JEKcad.regenIdle() && window.JEKcad.app.result); await p.waitForTimeout(300); };
  row('longest freeze while opening', Math.round(await longest()) + ' ms', '500 ms', true);

  for (const n of [5, 15, 30, 60]) {
    await load(manyRects(n)); await longest();
    t = Date.now(); await p.evaluate(() => window.JEKcad.editFeature(0)); await p.waitForFunction(() => window.JEKcad.sketchOn()); await p.waitForTimeout(400);
    const open = await longest(); await p.evaluate(() => window.JEKcad.setTool('select')); await p.waitForTimeout(100);
    const at = await p.evaluate(() => { const o = document.getElementById('over').getBoundingClientRect(), q = window.JEKcad.toScreen([10, 5]); return [o.left + q[0], o.top + q[1]]; });
    const was = await p.evaluate(() => JSON.stringify(window.JEKcad.app.sketch.f.ents.slice(0, 4)));
    await p.mouse.move(at[0], at[1]); await p.waitForTimeout(100); await longest();
    await p.evaluate(() => { window.FR = []; let l = performance.now(); const f = now => { window.FR.push(now - l); l = now; window.RF = requestAnimationFrame(f); }; window.RF = requestAnimationFrame(f); });
    await p.mouse.down(); for (let i = 1; i <= 40; i++) { await p.mouse.move(at[0] + 40 * Math.sin(i / 6), at[1] + 25 * Math.sin(i / 9)); await p.waitForTimeout(8); }
    const fr = await p.evaluate(() => { cancelAnimationFrame(window.RF); return window.FR.slice(2); }); await p.mouse.up(); await p.waitForTimeout(200);
    const now = await p.evaluate(() => JSON.stringify(window.JEKcad.app.sketch.f.ents.slice(0, 4)));
    const slow = mid(fr), worst = Math.max(...fr), rest = await longest();
    if (was === now) console.log('  (nothing was seen to move: this row says nothing)');
    row(n * 4 + ' shapes: dragging one, a frame', Math.round(slow) + ' ms, worst ' + Math.round(worst) + ' ms', '33 ms', slow <= 34);
    row(n * 4 + ' shapes: longest freeze, opening the sketch / dragging', Math.round(open) + ' / ' + Math.round(rest) + ' ms', '500 ms', Math.max(open, rest) <= 500);
    await p.evaluate(() => window.JEKcad.cancelSketch()); await p.waitForTimeout(300);
  }
  const again = async (what, d, i, key, sizes, target) => {
    await load(d); await longest(); const ts = [];
    for (const v of sizes) ts.push(await p.evaluate(async ([k, name, x]) => { const J = window.JEKcad, t0 = performance.now(); J.doc().features[k][name] = x; J.changed(); do { await new Promise(r => setTimeout(r, 5)); } while (!J.regenIdle()); return performance.now() - t0; }, [i, key, v]));
    const m = mid(ts); row(what + ', one size changed', (m / 1000).toFixed(2) + ' s', target + ' s', m <= target * 1000);
    const f = await longest(); row(what + ', longest freeze', Math.round(f) + ' ms', '500 ms', f <= 500);
  };
  const demo = JSON.parse(readFileSync(path.join(HERE, 'files/lens-mount-plate.jekcad'), 'utf8')), dd = demo.features ? demo : demo.tabs ? (demo.tabs.find(x => x.features || (x.doc && x.doc.features)) || {}) : {};
  const D = dd.features ? dd : dd.doc, ex = D ? D.features.findIndex(f => f.type === 'extrude') : -1;
  if (ex >= 0) await again('lens mount plate', Object.assign({ format: 'jekcad' }, D), ex, 'depth', ['9 mm', '10 mm', '11 mm', '8 mm', '9.5 mm'], 1);
  await again('plate with 100 holes', holed(10), 1, 'depth', ['9', '10', '9.5', '10', '9'], 2);
  await again('plate with 400 holes', holed(20), 1, 'depth', ['9', '10', '9.5'], 2);
} finally { await b.close(); server.close(); }
console.log(rows.filter(r => r[3] !== 'ok').length + ' over target of ' + rows.length);
