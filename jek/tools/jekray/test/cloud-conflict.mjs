/* A cloud save that meets a newer version: who is asked, and who is not. Run with node test/cloud-conflict.mjs (--offline for the two reconnection cases): the
   built page in Playwright against a stand-in for the API, one bench with its versions.
     1  the page's own save as it closed (its answer never came): after the reload the next save goes through, unasked
     2  the cloud's copy differs only in the view: adopted, unasked
     3  saved from another tab, nothing changed here: the newer one is opened, with a notice
     4  saved from another tab, changes here too: these are saved on top, with a notice that offers the other
     5  saved by someone else: asked, as before
     6  disconnected edits survive a reload and save on reconnection
     7  signed out on reconnection, the edit stays here without an upload */
import { createServer } from 'node:http'; import { readFile } from 'node:fs'; import { extname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const pw = await import('playwright').catch(async () => (await import('node:module')).createRequire(import.meta.url)('playwright'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jekray': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const srv = createServer((q, r) => { const f = join(ROOT, decodeURIComponent(q.url.split('?')[0])); readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(d); } }); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + srv.address().port;
const ME = { id: 'u1', name: 'Jo Kelly' }, SAM = { id: 'u2', name: 'Sam' };
const bench = (extra = {}) => ({ format: 'jekray', version: 1, name: 'Bench', elements: [{ type: 'source', id: 'S', name: 'S', x: 0, y: 0, angle: 0 }, { type: 'screen', id: 'C', name: 'C', x: 80, y: 0, angle: 180 }], ...extra });
const b = await pw.chromium.launch(); let failed = 0;
async function scene(name, run) {
  if (process.argv.includes('--offline') && !/^[67] /.test(name)) return;
  const ctx = await b.newContext({ viewport: { width: 1300, height: 850 } }), p = await ctx.newPage();
  const S = { versions: [null, JSON.stringify(bench()), JSON.stringify(bench())], by: ME, puts: [], drop: false };   // versions[v]: its content; head: the last
  const head = () => S.versions.length - 1, j = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' }, body: JSON.stringify(body) });
  // Only the local app and this stand-in API may receive requests.
  await ctx.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await p.route('http://localhost:8787/**', async route => {
    if (S.offline) return route.abort();
    const q = route.request(), u = new URL(q.url()), m = q.method(), path = u.pathname;
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type,if-match,accept', 'access-control-allow-methods': 'GET,PUT,POST,DELETE' } });
    if (path === '/v1/me' && S.signedOut) return j(route, { error: { code: 'unauthorized', message: 'Signed out' } }, 401);
    if (path === '/v1/me') return j(route, { user: { ...ME, email: 'jo@example.ac.uk', created_at: 1 }, identities: [], workspaces: [{ id: 'w1', kind: 'personal', name: 'Jo', role: 'owner', active: true, plan: { plan: 'individual', billing: true, status: 'active' } }] });
    let mm = path.match(/^\/v1\/benches\/b1\/versions\/(\d+)$/);
    if (mm) return j(route, { version: +mm[1], content: S.versions[+mm[1]] });
    if (path === '/v1/benches/b1' && m === 'GET') return j(route, { id: 'b1', name: 'Bench', tool: 'jekray', workspace_id: 'w1', version: head(), content: S.versions[head()], updated_at: Date.now() - 4000, updated_by: S.by });
    if (path === '/v1/benches/b1' && m === 'PUT') {
      const match = +(q.headers()['if-match'] || '').replace(/"/g, ''), body = JSON.parse(q.postData());
      S.puts.push({ match, head: head() });
      if (match !== head()) return j(route, { error: { code: 'conflict', message: 'This bench was saved somewhere else since you opened it.', version: head(), updated_at: Date.now() - 4000, updated_by: S.by } }, 409);
      S.versions.push(body.content); S.by = ME;
      if (S.drop) { S.drop = false; return route.abort(); }                // (saved, and the answer lost: the page was closing)
      return j(route, { id: 'b1', name: 'Bench', version: head() });
    }
    if (path.endsWith('/lease')) return j(route, { held: true });
    return j(route, {});
  });
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  const open = async () => { await p.goto(origin + '/jek/tools/jekray.html#cloud=b1'); await p.waitForFunction(() => window.JEKray && window.JEKray.load, null, { timeout: 60000 }); await p.waitForTimeout(1500); await p.locator('button', { hasText: 'Got it' }).first().click({ timeout: 1500 }).catch(() => {}); };
  const say = () => p.evaluate(() => ({ dialog: !!(document.getElementById('cloudConflict') || {}).open, toast: (document.getElementById('toast') || {}).textContent || '', x: window.JEKray.byName('C') ? window.JEKray.byName('C').x : null }));
  const edit = x => p.evaluate(x => { const J = window.JEKray; J.checkpoint(); J.set('C', { x }); }, x);
  const save = async () => { await p.evaluate(() => document.getElementById('btnCloudSave').click()); await p.waitForTimeout(1800); };
  let ok = false, why = '';
  // (the versions as the page itself writes a bench: what it opened, saved once, is version 2 and the one before it)
  const mine = () => p.evaluate(() => JSON.stringify(window.JEKray.serialize())), other = async change => { const o = JSON.parse(await mine()); change(o); return JSON.stringify(o); };
  const reload = async () => { await p.reload(); await p.waitForFunction(() => window.JEKray && window.JEKray.load, null, { timeout: 60000 }); await p.waitForTimeout(1500); };
  try { await open(); S.versions[1] = S.versions[2] = await mine(); [ok, why] = await run({ p, S, head, open, reload, other, say, edit, save }); if (errs.length) { ok = false; why += ' errors: ' + errs.join('; '); } }
  catch (e) { why = 'threw: ' + String(e.message).split('\n')[0]; }
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (why ? '  [' + why + ']' : '')); if (!ok) failed++;
  await ctx.close();
}
await scene('1 its own closing save, the answer lost', async ({ p, S, head, reload, say, edit, save }) => {
  await edit(90); S.drop = true; await save();                               // lands as version 3; this page never hears
  await reload();                                                            // the link still says 2
  await edit(95); await save(); const s = await say();
  return [!s.dialog && head() === 4 && JSON.parse(S.versions[4]).elements[1].x === 95, JSON.stringify({ s, head: head(), puts: S.puts })];
});
await scene('2 only the view differs', async ({ p, S, head, other, say, save }) => {
  S.versions.push(await other(o => { o.view = { cx: 40, cy: 9, scale: 7 }; if (o.benches) for (const t of o.benches) t.view = { cx: 40, cy: 9, scale: 7 }; }));
  await save(); const s = await say();
  return [!s.dialog && head() === 3, JSON.stringify({ s, head: head(), puts: S.puts })];
});
await scene('3 another tab saved, nothing changed here', async ({ p, S, head, other, say, save }) => {
  S.versions.push(await other(o => { o.elements[1].x = 120; }));
  await save(); const s = await say();
  return [!s.dialog && head() === 3 && s.x === 120 && /newer version/.test(s.toast), JSON.stringify({ s, head: head() })];
});
await scene('4 another tab saved, changes here too', async ({ p, S, head, other, say, edit, save }) => {
  S.versions.push(await other(o => { o.elements[1].x = 120; }));
  await edit(70); await save(); const s = await say();
  return [!s.dialog && head() === 4 && JSON.parse(S.versions[4]).elements[1].x === 70 && s.x === 70 && /Open that version/.test(s.toast), JSON.stringify({ s, head: head() })];
});
await scene('5 someone else saved', async ({ p, S, head, other, say, edit, save }) => {
  S.versions.push(await other(o => { o.elements[1].x = 120; })); S.by = SAM;
  await edit(70); await save(); const s = await say();
  return [s.dialog && head() === 3, JSON.stringify({ s, head: head() })];
});
await scene('6 offline edit survives reload, reconnect and reopen', async ({ p, S, head, edit, save, reload, open }) => {
  S.offline = true;
  await edit(97);
  // Script setters trace the new position. Editing the name through the UI also schedules autosave.
  await p.fill('#projName', 'Offline bench');
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('jek-raytracer-session-v1'))?.elements.find(e => e.id === 'C')?.x === 97);
  await save();
  if (head() !== 2) return [false, 'offline save reached the server'];
  await reload();
  const elements = () => p.evaluate(() => window.JEKray.serialize().elements);
  if ((await elements()).find(e => e.id === 'C')?.x !== 97) return [false, 'offline edit missing on reload'];
  S.offline = false;
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('jek-cloud-link'))?.version === 3, null, { timeout: 15000 });
  const saved = JSON.parse(S.versions[3]);
  // Discard the test profile's copy so only a fresh cloud read can recover the edit.
  await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await p.goto('about:blank');
  await open();
  return [head() === 3 && saved.elements.find(e => e.id === 'C')?.x === 97 &&
    JSON.stringify(await elements()) === JSON.stringify(saved.elements), 'saved revision ' + head()];
});
await scene('7 signed out on reconnect keeps the local edit without saving', async ({ p, S, head, edit, reload }) => {
  S.offline = true;
  await edit(98);
  await p.fill('#projName', 'Local copy');
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('jek-raytracer-session-v1'))?.elements.find(e => e.id === 'C')?.x === 98);
  await reload();
  S.offline = false; S.signedOut = true;
  const checked = p.waitForResponse(r => r.url().endsWith('/v1/me') && r.status() === 401, { timeout: 15000 });
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await checked;
  const kept = await p.evaluate(() => window.JEKray.byName('C').x === 98 && JSON.parse(localStorage.getItem('jek-cloud-link'))?.dirty);
  return [kept && !S.puts.length && head() === 2, 'cloud revision ' + head()];
});
await b.close(); srv.close();
console.log(failed ? failed + ' failed' : 'all passed'); process.exit(failed ? 1 : 0);
