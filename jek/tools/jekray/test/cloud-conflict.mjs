/* A cloud save that meets a newer version: who is asked, and who is not. Run with node test/cloud-conflict.mjs (--offline for the two reconnection cases): the
   built page in Playwright against a stand-in for the API, one bench with its versions.
     1  the page's own save as it closed (its answer never came): after the reload the next save goes through, unasked
     2  the cloud's copy differs only in the view: adopted, unasked
     3  saved from another tab, nothing changed here: the newer one is opened, with a notice
     4  saved from another tab, changes here too: asked; saved over, the other is put in the history first, and can be opened
     5  saved by someone else: asked, as before
     6  disconnected edits survive a reload and save on reconnection; b: found out by the page itself, the browser saying nothing
     7  signed out on reconnection, the edit stays here without an upload
     8  two tabs, one on the cloud bench and one on another bench; the browser crashes: the reload never saves the other
        bench over the cloud one (the autosave and the link come from different tabs)
     9  a cloud bench slow to come: an empty bench and a loading bar meanwhile, never the bench kept here; then the bench
    10  a cloud bench that cannot be opened: the bench that was here comes back, as it was
    11  saved over a newer one while a third save arrives: that one is kept too
    12  asked and not answered: nothing is saved over the newer one, however long it waits, and after a reload too
    13  two tabs on one bench: a save in one is shown in the other; changes in both are asked about, never written over
    14  renamed elsewhere: the next save sends no old name, and the page shows the new one; a name typed here is sent
    15  Undo stops at a cloud bench opened, which stays linked with nothing saved over it; the bench before is in Earlier versions
    16  two tabs signed out: each one's bench is in Earlier versions when the other has the autosave
    17  closed or reloaded: the bench as it stood is in Earlier versions, and so is the one before a change after a pause
    18  someone else holds the lease: nothing saved, the edit kept; taken over, theirs is kept first
    19  offline: the lease cannot be renewed, the work goes on and goes up afterwards
    20  a newer version taken up from another tab: Undo does not go back behind it, and nothing is saved over it
    21  a newer version waits while a box is typed in; then the view, the tab, the part chosen and its panel are as they were
    22  changes in both while typing: the question waits for a pause, and an Enter meant for the box answers nothing
    23  a bench kept with a part's panel open comes back where it was, however many times (no cloud)
    24  an old version opened: a copy, whose name and the line under File say which version it is and that it is not in the cloud
    25  Keep mine as a copy: Save's dot goes, and the copy has its picture
    26  the version this copy came from no longer in the history: why the two cannot be merged is said
    27  a narrow window: File's rows stay where they are as the pointer passes Open recent, which opens at a press
    28  looked away from soon after a save: the picture in the cloud is brought up to date
    29  Save with JEKrayPro: to the cloud, its name asked the first time; Ctrl+S the same; the file is in the File menu
    30  Save with a free account: the file, and said to be downloaded
    31  leaving with changes: not asked when they are kept in this browser, the last one too; asked when there is no room
    32  Share opens on the links there are, making none; Make a link makes one, once for the same bench; one deleted there makes room
    33  local and cloud saves during a tolerance study keep the design, without the trial values
    34  a paused optimisation saves only the design, and cannot overwrite a subsequent edit
    35  a design changed, its tab closed at once and opened again: the designer shows that design, and a change to it goes up
    36  the same of a bench, and of work done offline: the File menu knows it is in the cloud, and its lease is asked for
    37  opening another bench fails: the one that was here is linked and leased as before
    38  someone else's autosave, in no history: opened and changed here, it is kept before it is replaced, and that once
    39  someone else is editing, a change here: Work on a copy asks for a name, says where the copy goes, and takes the change; nothing is
        saved to theirs
    40  the bench of a team one may only look at: the copy goes in one's own benches
    41  Keep mine as a copy: in the original's folder, and it says which
    42  signed out part way: said, and said again at Save; no file in its place, no "free account", the dot stays; signed in again, Save saves
    43  the plan has ended: never "Saving to the cloud shortly"; Save's file says that the cloud's copy is the older one, and the dot stays
    44  a part picked and the view moved, nothing changed: no version is made, as the page is left either
    45  Versions kept in this browser: the bench as it stands first, and no "Before opening Opening the bench"
    46  the clash window: the menu's own words, what differs, Decide later, no button picked out; the newer one opened: a note that stays,
        and Open mine
    47  New from JEKsuite over a bench that is not saved: said, and opened again
    48  the version both came from is in no history (the other side's autosave): the two can still be merged, after a reload too
    62  another cloud bench opened within seconds of a change, New, an example, a script's load: the change goes up, to its own bench */
import { createServer } from 'node:http'; import { readFile } from 'node:fs'; import { extname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { cloudApps } from './cloud-apps.mjs';
// --new-api: the API as migration 0025 makes it, else as before; --root=<dir>: another build of the site (an old page)
// (--part=2/4: the second of four parts of the checks, to run them side by side)
const PART = (process.argv.find(a => /^--part=/.test(a)) || '').slice(7).split('/').map(Number).filter(Boolean); let seen = 0;
const NEW_API = process.argv.includes('--new-api'), AT = process.argv.find(a => /^--root=/.test(a));
const ROOT = AT ? AT.slice(7) : fileURLToPath(new URL('../../../../', import.meta.url));
const pw = await import('playwright').catch(async () => (await import('node:module')).createRequire(import.meta.url)('playwright'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jekray': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const srv = createServer((q, r) => { const f = join(ROOT, decodeURIComponent(q.url.split('?')[0])); readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(d); } }); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + srv.address().port;
const ME = { id: 'u1', name: 'Jo Kelly' }, SAM = { id: 'u2', name: 'Sam' };
const bench = (extra = {}) => ({ format: 'jekray', version: 1, name: 'Bench', elements: [{ type: 'source', id: 'S', name: 'S', x: 0, y: 0, angle: 0 }, { type: 'screen', id: 'C', name: 'C', x: 80, y: 0, angle: 180 }], ...extra });
const b = await pw.chromium.launch(); let failed = 0;
async function scene(name, run) {
  if (process.argv.includes('--offline') && !/^(6b?|7) /.test(name)) return;
  if (process.argv.includes('--tabs') && !/^(8|9|10) /.test(name)) return;
  if (PART.length && seen++ % PART[1] !== PART[0] - 1) return;
  const only = process.argv.find(a => /^--only=/.test(a));
  if (only && !only.slice(7).split(',').includes(name.split(' ')[0])) return;
  const ctx = await b.newContext({ viewport: { width: 1300, height: 850 } }), p = await ctx.newPage();
  const S = { versions: [null, JSON.stringify(bench()), JSON.stringify(bench())], by: ME, puts: [], drop: false, name: 'Bench', kept: new Set([1, 2]), labels: {}, lease: null, made: [], pics: [], links: [] };   // versions[v]: its content; head: the last
  const head = () => S.versions.length - 1, j = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' }, body: JSON.stringify(body) });
  // Only the local app and this stand-in API may receive requests.
  await ctx.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  // (on the context, so a second tab, and the page opened after a crash, reach it too)
  await ctx.route('http://localhost:8787/**', async route => {
    if (S.offline) return route.abort();
    const q = route.request(), u = new URL(q.url()), m = q.method(), path = u.pathname;
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type,if-match,accept', 'access-control-allow-methods': 'GET,PUT,POST,DELETE' } });
    if (S.out) return j(route, { error: { code: 'unauthorized', message: 'Signed out' } }, 401);
    if (path === '/v1/me' && S.signedOut) return j(route, { error: { code: 'unauthorized', message: 'Signed out' } }, 401);
    if (path === '/v1/me') return j(route, { user: { ...ME, email: 'jo@example.ac.uk', created_at: 1 }, identities: [], workspaces: [...(S.team ? [{ id: 'w2', kind: 'team', name: 'Lab', role: S.team, active: true }] : []), { id: 'w1', kind: 'personal', name: 'Jo', role: 'owner', active: !S.free, plan: S.free ? null : { plan: 'individual', billing: true, status: 'active' } }] });
    let mm = path.match(/^\/v1\/benches\/b1\/versions\/(\d+)$/);
    if (mm) return S.kept.has(+mm[1]) ? j(route, { version: +mm[1], content: S.versions[+mm[1]] }) : j(route, { error: { code: 'not_found', message: 'That version is not kept' } }, 404);
    if (path === '/v1/benches/b1/versions') return j(route, { bench: 'b1', versions: [...S.kept].sort((a, b) => b - a).map(v => ({ version: v, label: S.labels[v] || null, created_at: 1 })) });
    if ((path === '/v1/benches/none' || path === '/v1/benches/b1' && S.missing) && m === 'GET') return j(route, { error: { code: 'not_found', message: 'Not found' } }, 404);
    if (path === '/v1/benches/b1' && m === 'GET' && S.delay) await new Promise(r => setTimeout(r, S.delay));
    if (path === '/v1/benches/b1' && m === 'GET') return j(route, { id: 'b1', name: S.name, tool: 'jekray', workspace_id: S.team ? 'w2' : 'w1', folder_id: S.folder ? 'f1' : null, version: head(), content: S.versions[head()], updated_at: Date.now() - 4000, updated_by: S.by });
    if (path === '/v1/benches/b1' && m === 'PUT') {
      const match = +(q.headers()['if-match'] || '').replace(/"/g, ''), body = JSON.parse(q.postData());
      S.puts.push({ match, head: head(), name: body.name, label: body.label, over: body.over });
      if (S.free) return j(route, { error: { code: 'plan_required', message: 'Saving to the cloud needs JEKrayPro.' } }, 402);
      if (S.lease) return j(route, { error: { code: 'locked', message: 'Sam is editing this bench.', editing: S.lease } }, 423);
      if (S.third && body.label && !S.thirdDone) { S.thirdDone = true; S.versions.push(S.third); S.by = ME; }
      if (NEW_API && body.over && S.third && !S.thirdDone) { S.thirdDone = true; S.kept.add(head()); S.versions.push(S.third); S.by = ME; }
      let kept = null;
      if (NEW_API && (match !== head() ? body.over : body.keep)) { kept = head(); if (!S.kept.has(kept)) { S.kept.add(kept); S.labels[kept] = S.by.id === ME.id ? 'From another tab or device' : 'Saved by ' + S.by.name; } }
      else if (match !== head()) return j(route, { error: { code: 'conflict', message: 'This bench was saved somewhere else since you opened it.', version: head(), updated_at: Date.now() - 4000, updated_by: S.by } }, 409);
      S.versions.push(body.content); S.by = ME; if (body.name !== undefined) S.name = body.name;
      if (body.checkpoint || body.label) { S.kept.add(head()); if (body.label) S.labels[head()] = body.label; }
      if (S.drop) { S.drop = false; return route.abort(); }                // (saved, and the answer lost: the page was closing)
      return j(route, Object.assign({ id: 'b1', name: S.name, version: head() }, NEW_API ? { kept } : {}));
    }
    if (/^\/v1\/workspaces\/w\d\/folders$/.test(path)) return j(route, { folders: [{ id: 'f1', name: 'Autumn' }] });
    if (path === '/v1/benches/b1/fork') {
      const x = JSON.parse(q.postData());
      if (S.team === 'viewer' && x.workspace_id !== 'w1') return j(route, { error: { code: 'forbidden', message: 'Your role in this workspace cannot change it.' } }, 403);
      if (x.version && !S.kept.has(x.version)) return j(route, { error: { code: 'not_found', message: 'That version is not kept' } }, 404);
      S.fork = { ...x, content: S.versions[x.version || head()], puts: 0 };
      return j(route, { id: 'k1', workspace_id: x.workspace_id || 'w1', name: x.name, version: 1, forked_from: 'b1', forked_version: x.version || head() }, 201);
    }
    if (path === '/v1/benches/k1' && m === 'PUT') { S.fork.content = JSON.parse(q.postData()).content; S.fork.puts++; return j(route, { id: 'k1', name: S.fork.name, version: 1 + S.fork.puts, kept: null }); }
    if (path === '/v1/benches/k1/lease') return j(route, { held: true, editing: ME, version: 1 + S.fork.puts, updated_by: ME, ...(NEW_API ? { name: S.fork.name, keeps: true } : {}) });
    if (path === '/v1/tasters') return j(route, { month: '2026-12', limits: { share: 3 }, left: { share: 3 - S.links.length } });
    if (path === '/v1/me/links') return j(route, { links: S.links });
    if (path === '/v1/links' && m === 'POST') { const l = { id: 'ABCDEFGH' + (22 + S.links.length), name: JSON.parse(q.postData()).name, created_at: 1.8e12, opens: 0 }; S.links.unshift(l); return j(route, { id: l.id }, 201); }
    if (path.startsWith('/v1/links/') && m === 'DELETE') { S.links = S.links.filter(l => l.id !== path.split('/')[3]); return j(route, { ok: true }); }
    if (path === '/v1/workspaces/w1/benches' && m === 'POST') { const x = JSON.parse(q.postData()); S.made.push(x); return j(route, { id: 'n' + S.made.length, workspace_id: 'w1', name: x.name, version: 1 }, 201); }
    if (path.endsWith('/thumb') && m === 'PUT') { S.pics.push(path.split('/')[3]); return j(route, { thumb: '/x' }); }
    if (path.endsWith('/lease')) {
      if (m === 'POST') S.leases = (S.leases || 0) + 1;
      if (m === 'POST' && S.lease && JSON.parse(q.postData() || '{}').take) S.lease = null;
      return j(route, { held: !S.lease, editing: S.lease, version: head(), updated_at: Date.now() - 4000, updated_by: S.by, ...(NEW_API ? { name: S.name, keeps: true } : {}) });
    }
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
  try { await open(); S.versions[1] = S.versions[2] = await mine(); [ok, why] = await run({ p, ctx, S, head, open, reload, other, say, edit, save, errs }); if (errs.length) { ok = false; why += ' errors: ' + errs.join('; '); } }
  catch (e) { why = 'threw: ' + String(e.message).split('\n')[0]; }
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (why ? '  [' + why + ']' : '')); if (!ok) failed++;
  await ctx.close();
}
const at = (S, v) => JSON.parse(S.versions[v]).elements.find(e => e.id === 'C')?.x;
const ready = async q => { await q.waitForFunction(() => window.JEKray && window.JEKray.load, null, { timeout: 60000 }); await q.waitForTimeout(1500); await q.locator('button', { hasText: 'Got it' }).first().click({ timeout: 1500 }).catch(() => {}); };
/* the browser gone without a word: no closing save, no pagehide */
/* the page's own process, found by keeping it busy, is killed: gone at once, as one that runs out of memory is. (Page.crash
   leaves the dying process to the system, and on GitHub's machines it still held its bench's lock when these checks looked) */
const crash = async (ctx, q, last = true) => {
  const c = await b.newBrowserCDPSession(), cpu = async () => new Map((await c.send('SystemInfo.getProcessInfo')).processInfo.filter(x => x.type === 'renderer').map(x => [x.id, x.cpuTime]));
  const was = await cpu(); await q.evaluate(() => { const t = performance.now(); while (performance.now() - t < 700); });
  const [pid, spent] = [...await cpu()].map(([id, t]) => [id, t - (was.get(id) || 0)]).sort((x, y) => y[1] - x[1])[0]; await c.detach();
  if (spent < 0.4) throw new Error('crash: no process was the page\u2019s');
  const gone = new Promise(r => q.once('crash', r)); process.kill(pid, 'SIGKILL'); await gone;
  if (!last) return;      // (another goes with it, at once)
  const w = await ctx.newPage(); await w.goto(origin + '/robots.txt').catch(() => {});
  const held = await w.evaluate(async () => { const has = async () => (await navigator.locks.query()).held.some(l => l.name.startsWith('jek-doc:')); for (let i = 0; i < 80 && await has(); i++) await new Promise(r => setTimeout(r, 250)); return has(); }); await w.close();
  if (held) throw new Error('crash: the bench it had open is still held'); };
/* a change as a person makes it: the part picked and moved with the arrow keys, told to the autosave */
const nudge = async (q, x) => q.evaluate(x => { const J = window.JEKray; J.checkpoint(); J.set('C', { x }); const n = document.getElementById('projName'); n.dispatchEvent(new Event('input', { bubbles: true })); }, x);
const earlier = q => q.evaluate(() => JSON.parse(localStorage.getItem('jek-raytracer-snapshots') || '[]').map(s => ({ why: s.why, name: s.name, x: (JSON.parse(s.json).elements.find(e => e.id === 'C') || {}).x })));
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
  if (!s.dialog || head() !== 3) return [false, 'not asked ' + JSON.stringify({ s, head: head() })];
  await p.click('#ccMine'); await p.waitForTimeout(1500); const t = await say();
  // the other one put in the history (by the API, as the version it is; by the page, before, as version 4), then this one on top
  const v = NEW_API ? 3 : 4, ok = head() === v + 1 && S.kept.has(v) && at(S, v) === 120 && at(S, v + 1) === 70 && t.x === 70 && t.toast.includes('version ' + v) && /Open that version/.test(t.toast);
  await p.locator('#toast button').click(); await p.waitForTimeout(1200);
  return [ok && (await say()).x === 120, JSON.stringify({ t, head: head(), labels: S.labels })];
});
await scene('5 someone else saved', async ({ p, S, head, other, say, edit, save }) => {
  S.versions.push(await other(o => { o.elements[1].x = 120; })); S.by = SAM;
  await edit(70); await p.evaluate(() => window.JEKray.set('C', { y: 5 })); await save(); const s = await say();
  if (!s.dialog || head() !== 3) return [false, JSON.stringify({ s, head: head() })];
  await p.click('#ccMerge');
  const gains = p.locator('#mergeBody .rt-difflist:not(.conflicts) .fields');
  await gains.first().waitFor({ timeout: 5000 });
  const before = await gains.allTextContents();
  await p.check('#mergeBody input[value=source]');
  const after = await gains.allTextContents();
  return [before.join() === 'Y: 0 to 5 mm' && after.join() === 'X: 120 to 70 mm · Y: 0 to 5 mm' && head() === 3, JSON.stringify({ before, after })];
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
await scene('6b loaded with the service out of reach: found again by itself, with no word from the browser', async ({ p, S, head, edit, reload }) => {
  S.offline = true; await edit(97); await p.fill('#projName', 'Offline bench');
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('jek-raytracer-session-v1'))?.elements.find(e => e.id === 'C')?.x === 97);
  await reload(); const line = await p.evaluate(() => document.getElementById('savedLine').textContent), was = head();
  S.offline = false; for (let i = 0; i < 40 && head() === was; i++) await p.waitForTimeout(300); await p.waitForTimeout(300);
  const x = JSON.parse(S.versions[head()]).elements.find(e => e.id === 'C').x, after = await p.evaluate(() => document.getElementById('savedLine').textContent);
  return [was === 2 && /^Offline/.test(line) && head() === 3 && x === 97 && /^Saved/.test(after), JSON.stringify([was, line, head(), x, after])];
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
await scene('8 two tabs and a crash: the other tab\u2019s bench is never saved over the cloud one', async ({ p, ctx, S, head, edit, errs }) => {
  const STORE = 'jek-raytracer-session-v1';
  // a second tab: it comes up on the cloud bench (restored), then another bench is opened in it
  const q = await ctx.newPage(); q.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await q.goto(origin + '/jek/tools/jekray.html'); await ready(q);
  // (opened as a person opens a file: File › Open's file input)
  await q.setInputFiles('#fileJekray', { name: 'other.jekray', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'jekray', version: 1, name: 'Other bench', elements: [{ type: 'source', id: 'S2', name: 'S2', x: 0, y: 30, angle: 0 }, { type: 'screen', id: 'C2', name: 'C2', x: 40, y: 30, angle: 180 }] })) });
  await q.waitForFunction(() => !!window.JEKray.byName('C2'), null, { timeout: 15000 });
  await q.locator('.rt-dialog[open] button', { hasText: /Open|Replace|Discard|OK/ }).first().click({ timeout: 1500 }).catch(() => {});
  await q.fill('#projName', 'Other bench');
  await q.waitForFunction(k => /Other bench/.test(localStorage.getItem(k) || ''), STORE);
  // the cloud bench edited in the first tab: its link is kept again, with unsaved changes
  await edit(91); await p.fill('#projName', 'Bench edited');
  await p.waitForFunction(k => /Bench edited/.test(localStorage.getItem(k) || '') && JSON.parse(localStorage.getItem(k)).cloudLink?.dirty, STORE);
  // then the second tab, last: the browser's one autosave is now its bench
  await q.fill('#projName', 'Other bench, edited');
  await q.waitForFunction(k => /Other bench, edited/.test(localStorage.getItem(k) || ''), STORE);
  const putsBefore = S.puts.length;
  // the crash: both tabs gone without a word (no closing save), and the page opened again
  S.offline = true; await crash(ctx, q, false); await crash(ctx, p); S.offline = false;
  const r = await ctx.newPage(); r.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await r.goto(origin + '/jek/tools/jekray.html'); await ready(r);
  await r.evaluate(() => { const J = window.JEKray; J.checkpoint(); J.set('C2', { x: 44 }); });
  await r.fill('#projName', 'Other bench, after the crash');
  await r.waitForTimeout(2500);
  await r.evaluate(() => document.getElementById('btnCloudSave').click()).catch(() => {});
  await r.waitForTimeout(2000);
  const st = await r.evaluate(() => ({ name: document.getElementById('projName').value, link: localStorage.getItem('jek-cloud-link'), C2: !!window.JEKray.byName('C2'), toast: (document.getElementById('toast') || {}).textContent || '' }));
  const keptOf = await earlier(r);
  const overB1 = S.versions.slice(3).some(v => /Other bench/.test(v));
  await r.close();
  // nothing of the other bench went up over the cloud bench after the crash, the bench restored is the other one, linked to nothing, and the
  // cloud bench's edit, which the autosave could not hold as well, is in Earlier versions
  st.kept = keptOf.some(s => s.name === 'Bench edited' && s.x === 91);
  // (what did go up is that edit, from the cloud bench's own copy, once)
  const up = S.versions.slice(3).map(v => { const d = JSON.parse(v); return (d.elements.find(e => e.id === 'C') || {}).x; });
  return [!overB1 && S.puts.length === putsBefore + 1 && up.at(-1) === 91 && S.name === 'Bench edited' && st.C2 && !st.link && st.kept, JSON.stringify({ overB1, head: head(), up, name: S.name, st, puts: S.puts.slice(putsBefore) })];
});
// a bench of this browser's own (opened from a file, not linked), then the cloud bench asked for by the address
async function another(p) {
  await p.setInputFiles('#fileJekray', { name: 'mine.jekray', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'jekray', version: 1, name: 'My own bench', elements: [{ type: 'source', id: 'S3', name: 'S3', x: 0, y: -30, angle: 0 }, { type: 'screen', id: 'C3', name: 'C3', x: 50, y: -30, angle: 180 }] })) });
  await p.waitForFunction(() => !!window.JEKray.byName('C3'), null, { timeout: 15000 });
  await p.waitForFunction(() => /My own bench/.test(localStorage.getItem('jek-raytracer-session-v1') || ''));
}
const onScreen = p => p.evaluate(() => ({ parts: window.JEKray.serialize().elements.map(e => e.name).join(','), bar: !!document.querySelector('#benchOpening .rt-pbar'), barText: (document.getElementById('benchOpening') || {}).textContent || '', name: document.getElementById('projName').value }));
await scene('9 a cloud bench slow to come: an empty bench and a loading bar, then the bench', async ({ p, S }) => {
  await another(p);
  S.delay = 4000;
  await p.goto(origin + '/jek/tools/jekray.html#cloud=b1');
  await p.waitForFunction(() => window.JEKray && window.JEKray.load, null, { timeout: 60000 });
  await p.waitForTimeout(800);
  const during = await onScreen(p);
  await p.waitForFunction(() => !!window.JEKray.byName('C') && !document.getElementById('benchOpening'), null, { timeout: 20000 });
  const after = await onScreen(p);
  const snap = await p.evaluate(() => (JSON.parse(localStorage.getItem('jek-raytracer-snapshots') || '[]')[0] || {}).name);
  return [during.parts === '' && during.bar && /Opening/.test(during.barText) && after.parts === 'S,C' && !after.bar && snap === 'My own bench', JSON.stringify({ during, after, snap })];
});
await scene('10 a cloud bench that cannot be opened: the bench that was here comes back', async ({ p, S }) => {
  await another(p);
  S.missing = true;
  await p.goto(origin + '/jek/tools/jekray.html#cloud=b1');
  await p.waitForFunction(() => window.JEKray && window.JEKray.load, null, { timeout: 60000 });
  await p.waitForFunction(() => !document.getElementById('benchOpening') && !!window.JEKray.byName('C3'), null, { timeout: 20000 }).catch(() => {});
  const st = await onScreen(p);
  return [st.parts === 'S3,C3' && !st.bar && st.name === 'My own bench' && !S.puts.length, JSON.stringify({ st, puts: S.puts })];
});
await scene('11 saved over, and a third save arrives in between', async ({ p, S, head, other, say, edit, save }) => {
  S.versions.push(await other(o => { o.elements[1].x = 120; })); S.third = await other(o => { o.elements[1].x = 130; });
  await edit(70); await save(); await p.click('#ccMine'); await p.waitForTimeout(2000);
  const inHistory = [...S.kept].map(v => at(S, v));
  return [at(S, head()) === 70 && inHistory.includes(130), JSON.stringify({ inHistory, head: head(), labels: S.labels })];
});
await scene('12 asked, and not answered', async ({ p, S, head, other, say, edit, save, reload }) => {
  S.versions.push(await other(o => { o.elements[1].x = 120; }));
  await edit(70); await save(); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const shut = await say();
  await nudge(p, 71); await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState; });
  await p.waitForTimeout(800);
  await reload(); await p.waitForTimeout(1500);
  const s = await say();
  return [!shut.dialog && head() === 3 && s.x === 71 && s.dialog, JSON.stringify({ shut, s, head: head(), puts: S.puts })];
});
await scene('13 two tabs on one bench', async ({ p, ctx, S, head, say, edit, save, errs }) => {
  const q = await ctx.newPage(); q.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await q.goto(origin + '/jek/tools/jekray.html#cloud=b1'); await ready(q);
  const x = t => t.evaluate(() => window.JEKray.byName('C').x), asked = t => t.evaluate(() => document.getElementById('cloudConflict').open);
  await nudge(p, 90); await save(); await q.waitForTimeout(1500);
  const followed = await x(q);
  // both changed; the first saves
  await nudge(q, 55); await q.waitForTimeout(500);
  await nudge(p, 95); await save(); await q.waitForTimeout(1500);
  const h = head(), told = await asked(q), still = await x(q);
  await q.evaluate(() => document.getElementById('cloudConflict').close());
  await q.reload(); await ready(q);
  const st = { followed, told, still, head: at(S, h), after: at(S, head()), q: await x(q) };
  return [followed === 90 && told && still === 55 && st.head === 95 && st.after === 95, JSON.stringify(st)];
});
await scene('14 a name given elsewhere', async ({ p, S, head, reload, edit, save }) => {
  S.name = 'Given in JEKsuite';
  await edit(75); await save();
  const shown = await p.inputValue('#projName'), kept = S.name;
  await p.fill('#projName', 'Typed here'); await save();
  // renamed on JEKsuite's page in this browser: shown at once. And its history, from the File menu, on JEKsuite
  const typed = S.name; S.name = 'Again there';
  await p.evaluate(() => { const c = new BroadcastChannel('jek-cloud'); c.postMessage({ page: 'jeksuite', id: 'b1', name: 'Again there', changed: true }); c.close(); }); await p.waitForTimeout(500);
  const again = await p.inputValue('#projName'), hist = await p.evaluate(() => { let at = ''; window.open = u => { at = u; return null; }; document.getElementById('btnCloudHist').click(); return at; });
  return [kept === 'Given in JEKsuite' && shown === kept && typed === 'Typed here' && again === 'Again there' && hist === '/jek/tools/jeksuite.html#history=b1', JSON.stringify({ kept, shown, now: typed, again, hist })];
});
await scene('15 Undo stops at a cloud bench opened', async ({ p, S, head, errs }) => {
  await another(p); await p.waitForTimeout(500);
  await p.evaluate(() => { location.hash = '#cloud=b1'; });
  await p.waitForFunction(() => !!window.JEKray.byName('C') && !document.getElementById('benchOpening'), null, { timeout: 15000 }); await p.waitForTimeout(800);
  const was = head();
  const off = await p.evaluate(() => { const u = document.getElementById('btnUndo'), off = u.disabled; u.click(); window.JEKray.undo(); return off; }); await p.waitForTimeout(500);
  const st = await p.evaluate(() => ({ cloud: !!window.JEKray.byName('C') && !window.JEKray.byName('C3'), dot: !document.getElementById('saveDot').hidden, link: (JSON.parse(localStorage.getItem('jek-raytracer-session-v1')).cloudLink || {}).id }));
  await p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pagehide')); }); await p.waitForTimeout(800);
  const over = S.versions.some((v, i) => i > was && /My own bench/.test(v)), kept = (await earlier(p)).some(e => e.name === 'My own bench');
  return [off && st.cloud && !st.dot && st.link === 'b1' && !over && kept, JSON.stringify({ off, ...st, over, kept })];
});
await scene('16 two tabs signed out', async ({ p, ctx, S, errs }) => {
  S.signedOut = true; await p.evaluate(() => localStorage.clear()); await p.goto('about:blank');
  await p.goto(origin + '/jek/tools/jekray.html'); await ready(p); await another(p);
  const q = await ctx.newPage(); await q.goto(origin + '/jek/tools/jekray.html'); await ready(q);
  const put = (name, id) => t => t.setInputFiles('#fileJekray', { name: name + '.jekray', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'jekray', version: 1, name, elements: [{ type: 'screen', id, name: id, x: 20, y: 30, angle: 180 }] })) });
  await put('Second tab', 'Q1')(q); await q.waitForTimeout(900);
  await p.fill('#projName', 'First tab'); await p.waitForTimeout(900);
  const names = (await earlier(p)).map(s => s.name), auto = await p.evaluate(() => JSON.parse(localStorage.getItem('jek-raytracer-session-v1')).name);
  return [auto === 'First tab' && names.includes('Second tab'), JSON.stringify({ auto, list: await earlier(p) })];
});
await scene('17 closed, reloaded, and changed after a pause', async ({ p, S, reload }) => {
  S.signedOut = true; await p.evaluate(() => localStorage.clear()); await p.goto('about:blank');
  await p.goto(origin + '/jek/tools/jekray.html'); await ready(p); await another(p);
  const put = x => p.evaluate(x => { const J = window.JEKray; J.checkpoint(); J.set('C3', { x }); document.getElementById('projName').dispatchEvent(new Event('input', { bubbles: true })); }, x);
  const xs = () => p.evaluate(() => JSON.parse(localStorage.getItem('jek-raytracer-snapshots') || '[]').map(s => ({ why: s.why, x: (JSON.parse(s.json).elements.find(e => e.id === 'C3') || {}).x })));
  await put(61); await p.waitForTimeout(600); await put(62); await p.waitForTimeout(600);
  await reload(); const shut = await xs();
  await put(63); await p.waitForTimeout(600); const list = await xs();
  // the rows tell one from another: the second it was kept, and what is different in it, never where it was looked at from
  const rows = await p.evaluate(() => { document.getElementById('btnSnaps').click(); const t = [...document.getElementById('snapsList').children].map(r => r.textContent); document.getElementById('snapsDialog').close(); return t; });
  return [shut.some(s => s.x === 62) && list.some(s => s.x === 62) && rows.length === list.length + 1 && /^Now, /.test(rows[0]) && rows.every(r => /\d\d:\d\d:\d\d/.test(r) && !/view \{/.test(r)) && rows.some(r => /X 62 \(now 63\)/.test(r)), JSON.stringify({ shut, list, rows })];
});
await scene('18 someone else holds the lease', async ({ p, S, head, other, say, save }) => {
  S.lease = SAM; S.versions.push(await other(o => { o.elements[1].x = 120; })); S.by = SAM;
  await nudge(p, 70); await save(); const s = await say(), h = head();
  const bar = await p.evaluate(() => { const b = document.getElementById('cloudLock'); return b.hidden ? '' : b.textContent; });
  // the notice can be read in the light and in the dark, and beside a part's panel it is a bar, not a column over the bench
  const looks = []; await p.evaluate(() => window.JEKray.select && window.JEKray.select('C'));
  for (const colorScheme of ['light', 'dark']) { await p.evaluate(t => document.querySelector('#themeMenu [data-theme="' + t + '"]').click(), colorScheme); await p.waitForTimeout(300); looks.push(await p.evaluate(() => {
    const b = document.getElementById('cloudLock'), c = getComputedStyle(b), t = getComputedStyle(document.getElementById('cloudLockText'));
    const lum = v => { const [x, y, z] = v.match(/[\d.]+/g).map(n => { n /= 255; return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; }); return 0.2126 * x + 0.7152 * y + 0.0722 * z; };
    const l = [lum(c.backgroundColor), lum(t.color)].sort((a, b) => b - a); return { contrast: +((l[0] + 0.05) / (l[1] + 0.05)).toFixed(1), h: b.offsetHeight, w: b.offsetWidth }; })); }
  p.on('dialog', d => d.accept());
  await p.click('#cloudLockTake'); await p.waitForTimeout(2000);
  return [h === 3 && s.x === 70 && /Sam is editing/.test(bar) && looks.every(l => l.contrast >= 4.5 && l.h < 90) && at(S, head()) === 70 && [...S.kept].some(v => at(S, v) === 120) && /Sam/.test(Object.values(S.labels).join()), JSON.stringify({ s, h, bar, looks, head: head(), labels: S.labels })];
});
await scene('19 offline', async ({ p, S, head, say, save }) => {
  S.offline = true; await nudge(p, 66); await save();
  const s = await say(), kept = await p.evaluate(() => JSON.parse(localStorage.getItem('jek-raytracer-session-v1')).elements.find(e => e.id === 'C').x);
  await nudge(p, 67);
  S.offline = false; await p.evaluate(() => window.dispatchEvent(new Event('online'))); await p.waitForTimeout(1500);
  return [s.x === 66 && kept === 66 && !s.dialog && at(S, head()) === 67, JSON.stringify({ s, kept, head: head() })];
});
const second = async (ctx, errs) => { const q = await ctx.newPage(); q.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); await q.goto(origin + '/jek/tools/jekray.html#cloud=b1'); await ready(q); return q; };
const xOf = q => q.evaluate(() => window.JEKray.byName('C').x);
await scene('20 Undo after a newer version was taken up', async ({ p, ctx, S, head, save, errs }) => {
  const q = await second(ctx, errs);
  await nudge(q, 60); await q.evaluate(() => document.getElementById('btnCloudSave').click()); await q.waitForTimeout(1500);       // (a step of its own to undo)
  await p.waitForTimeout(500); await nudge(p, 90); await save(); await q.waitForTimeout(2000);
  const st = { followed: await xOf(q) };
  await q.evaluate(() => { document.getElementById('btnUndo').click(); document.getElementById('btnUndo').click(); }); await q.waitForTimeout(600);
  await q.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState; }); await q.waitForTimeout(1000);
  Object.assign(st, { undone: await xOf(q), cloud: at(S, head()), earlier: (await earlier(q)).map(e => e.x) });
  return [st.followed === 90 && st.undone === 90 && st.cloud === 90 && st.earlier.includes(60), JSON.stringify(st)];
});
await scene('21 a newer version while a box is typed in', async ({ p, ctx, S, save, errs }) => {
  const q = await second(ctx, errs);
  await q.bringToFront(); await q.evaluate(() => window.JEKray.select ? window.JEKray.select('C') : 0); await q.waitForTimeout(700);
  const box = q.getByRole('textbox', { name: /^Y \(mm\)/ }).first();
  await box.click(); await box.press('Control+a');              // (about to type: what is typed goes on the bench at once, and is then a change of its own)
  await nudge(p, 90); await save(); await q.waitForTimeout(2500);
  const seen = () => q.evaluate(() => { const v = window.JEKray.serialize().view, a = document.activeElement, s = document.getElementById('stage').getBoundingClientRect(); return { x: window.JEKray.byName('C').x, y: window.JEKray.byName('C').y, box: a && a.tagName === 'INPUT' ? a.value : '', panel: /Screen|C/.test((document.querySelector('.rt-panel:not(#benchPanel)') || {}).textContent || ''), w: Math.round(s.width), cx: +v.cx.toFixed(2), scale: +v.scale.toFixed(3), dialog: document.getElementById('cloudConflict').open }; });
  const typing = await seen();
  await q.evaluate(() => document.activeElement.blur()); const before = await seen(); await q.waitForTimeout(3000);
  const after = await seen();
  return [typing.x === 80 && typing.box === '0' && !typing.dialog && after.x === 90 && after.w === before.w && after.cx === before.cx && after.scale === before.scale && after.panel, JSON.stringify({ typing, before, after })];
});
await scene('22 changes in both, asked while typing', async ({ p, ctx, S, head, save, errs }) => {
  const q = await second(ctx, errs);
  await q.bringToFront(); await nudge(q, 55); await q.waitForTimeout(400);
  await q.click('#projName'); await q.keyboard.type('a');
  await p.evaluate(() => window.JEKray.set('C', { x: 95 })); await nudge(p, 95); await p.evaluate(() => document.getElementById('btnCloudSave').click());
  let early = false;
  for (let i = 0; i < 8; i++) { await q.keyboard.type('b'); await q.waitForTimeout(250); early = early || await q.evaluate(() => document.getElementById('cloudConflict').open); }
  await q.waitForFunction(() => document.getElementById('cloudConflict').open, null, { timeout: 15000 }).catch(() => {});
  const asked = await q.evaluate(() => ({ open: document.getElementById('cloudConflict').open, on: document.activeElement.tagName }));
  await q.keyboard.press('Enter'); await q.waitForTimeout(800);
  const st = { early, asked, still: await xOf(q), open: await q.evaluate(() => document.getElementById('cloudConflict').open), cloud: at(S, head()) };
  return [!early && asked.open && asked.on === 'DIALOG' && st.open && st.still === 55 && st.cloud === 95, JSON.stringify(st)];
});
await scene('23 kept with a panel open, reloaded', async ({ p, S, reload }) => {
  S.signedOut = true; await p.evaluate(() => localStorage.clear()); await p.goto('about:blank');
  await p.goto(origin + '/jek/tools/jekray.html'); await ready(p); await another(p);
  const where = () => p.evaluate(() => { const v = window.JEKray.serialize().view, r = document.getElementById('bench').getBoundingClientRect(); return Math.round(r.left + r.width / 2 + (50 - v.cx) * v.scale); });
  const at0 = await where(), list = [];
  for (let i = 0; i < 3; i++) {
    await p.evaluate(() => window.JEKray.select('C3')); await p.waitForTimeout(600);
    await p.evaluate(x => { const J = window.JEKray; J.checkpoint(); J.set('C3', { y: -30 - x }); document.getElementById('projName').dispatchEvent(new Event('input', { bubbles: true })); }, i); await p.waitForTimeout(900);
    await reload(); list.push(await where());
  }
  return [list.every(x => Math.abs(x - at0) <= 1), JSON.stringify({ at0, list })];
});
const statusOf = p => p.evaluate(() => document.getElementById('status').textContent);
await scene('24 an old version opened', async ({ p, S, reload }) => {
  await p.evaluate(() => { location.hash = '#cloud=b1@1'; }); await p.waitForTimeout(2500);
  const st = { name: await p.inputValue('#projName'), toast: await p.textContent('#toast'), status: await statusOf(p), link: await p.evaluate(() => localStorage.getItem('jek-cloud-link')) };
  await p.waitForTimeout(500); await reload(); st.after = await statusOf(p); await nudge(p, 33); await p.waitForTimeout(700); st.edited = await statusOf(p);
  await p.evaluate(() => { document.getElementById('btnSnaps').click(); });
  const inFile = await p.evaluate(() => !!document.querySelector('#fileMenu > #btnSnaps'));
  return [st.name === 'Bench (version 1)' && /copy/.test(st.toast) && /not in the cloud/.test(st.toast) && /version 1.*not in the cloud/.test(st.status) && /version 1.*not in the cloud/.test(st.edited) && !st.link && !S.puts.length && inFile, JSON.stringify(st)];
});
await scene('25 kept as a copy', async ({ p, S, other, edit, save }) => {
  S.versions.push(await other(o => { o.elements[1].x = 120; })); await p.waitForTimeout(300);
  await p.evaluate(() => window.JEKray.select('C')); await p.waitForTimeout(600);
  await p.getByRole('textbox', { name: /^X \(mm\)/ }).first().fill('70'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  await save(); const dot = () => p.evaluate(() => !document.getElementById('saveDot').hidden), was = await dot();
  await p.click('#ccCopy'); await p.waitForTimeout(1800);
  return [was && !(await dot()) && S.made.length === 1 && S.pics.includes('n1'), JSON.stringify({ was, dot: await dot(), made: S.made.length, pics: S.pics })];
});
await scene('26 not to be merged', async ({ p, S, other, edit, save, reload }) => {
  await p.evaluate(() => sessionStorage.removeItem('jek-cloud-base')); await reload();                       // (nor in this tab: a copy from another day; scene 48 has it here)
  S.kept.delete(2); S.versions.push(await other(o => { o.elements[1].x = 120; }));
  await edit(70); await save();
  const st = await p.evaluate(() => ({ merge: !document.getElementById('ccMerge').hidden, why: document.getElementById('ccWhyNot') && !document.getElementById('ccWhyNot').hidden ? document.getElementById('ccWhyNot').textContent : '' }));
  return [!st.merge && /version 2/.test(st.why), JSON.stringify(st)];
});
await scene('27 a narrow window', async ({ p }) => {
  await p.setViewportSize({ width: 700, height: 850 }); await p.waitForTimeout(400);
  await p.locator('#btnFile:visible, #btnMore:visible').first().click(); await p.waitForTimeout(200);
  if (!(await p.locator('#recentItem').isVisible())) await p.locator('#moreMenu [data-click="btnFile"]').click(); await p.waitForTimeout(300);
  const y = () => p.evaluate(() => Math.round(document.getElementById('btnCloudList').getBoundingClientRect().top)), shown = () => p.locator('#recentMenu').isVisible();
  const at0 = await y(); await p.locator('#recentItem').hover(); await p.waitForTimeout(300);
  const st = { at0, hover: await y(), open: await shown() };
  await p.locator('#recentItem').click({ position: { x: 40, y: 10 } }); await p.waitForTimeout(300); st.pressed = await shown();
  return [st.hover === at0 && !st.open && st.pressed, JSON.stringify(st)];
});
await scene('28 looked away from soon after a save', async ({ p, S, save }) => {
  await nudge(p, 60); await save(); const first = S.pics.length;
  await nudge(p, 61); await p.waitForTimeout(400);
  await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState; }); await p.waitForTimeout(1500);
  return [first === 1 && S.pics.length === 2 && S.versions.length === 5, JSON.stringify({ first, pics: S.pics, head: S.versions.length })];
});
const files = p => { const got = []; p.on('download', d => got.push(d.suggestedFilename())); return got; };
const typed = async (p, name, v) => { await p.evaluate(n => window.JEKray.select(n), name); await p.waitForTimeout(500); await p.getByRole('textbox', { name: /^X \(mm\)/ }).first().fill(String(v)); await p.keyboard.press('Enter'); await p.waitForTimeout(500); };
const saveLooks = p => p.evaluate(() => ({ dot: !document.getElementById('saveDot').hidden, dotTitle: document.getElementById('saveDot').title, title: document.getElementById('btnSave').title, key: [...document.querySelectorAll('#fileMenu .k')].filter(k => k.textContent === 'Ctrl+S').map(k => k.parentNode.id).join() }));
await scene('29 Save with JEKrayPro', async ({ p, S, head }) => {
  const got = files(p); await another(p); await typed(p, 'C3', 55);
  const st = { before: await saveLooks(p) };
  await p.click('#btnSave'); await p.waitForTimeout(500); st.asked = await p.evaluate(() => !!(document.getElementById('folderWindow') || {}).open);
  await p.click('#fwGo'); await p.waitForTimeout(1500); st.after = await saveLooks(p); st.made = S.made.map(x => x.name);
  await p.evaluate(() => { location.hash = '#cloud=b1'; }); await p.waitForFunction(() => !!window.JEKray.byName('C'), null, { timeout: 15000 }); await p.waitForTimeout(1000);
  await typed(p, 'C', 66); await p.keyboard.press('Control+s'); await p.waitForTimeout(1500);
  st.cloud = at(S, head()); st.kept = S.kept.has(head()); st.toast = await p.textContent('#toast'); st.none = got.length;
  await typed(p, 'C', 67); await p.evaluate(() => document.getElementById('btnSaveFile').click()); await p.waitForTimeout(700); st.file = got.join(); st.fileDot = (await saveLooks(p)).dot;
  return [st.before.dot && /cloud/.test(st.before.title) && /cloud/.test(st.before.dotTitle) && st.before.key === 'btnCloudSave' && st.asked && !st.after.dot && st.made.join() === 'My own bench' && st.cloud === 66 && st.kept && /cloud/.test(st.toast) && !st.none && st.file === 'Bench.jekray' && st.fileDot, JSON.stringify(st)];
});
await scene('30 Save with a free account', async ({ p, S, reload }) => {
  S.free = true; await p.evaluate(() => localStorage.clear()); await p.goto('about:blank'); await p.goto(origin + '/jek/tools/jekray.html'); await ready(p);
  const got = files(p); await another(p); await typed(p, 'C3', 55);
  const st = { before: await saveLooks(p) };
  await p.click('#btnSave'); await p.waitForTimeout(700); st.toast = await p.textContent('#toast'); st.after = await saveLooks(p); st.got = got.join();
  await typed(p, 'C3', 56); await p.keyboard.press('Control+s'); await p.waitForTimeout(700); st.again = got.length;
  return [st.before.dot && /\.jekray file/.test(st.before.title) && st.before.key === 'btnSaveFile' && /Downloaded/.test(st.toast) && !st.after.dot && st.got === 'My own bench.jekray' && st.again === 2 && !S.made.length, JSON.stringify(st)];
});
await scene('31 leaving the page', async ({ p, S }) => {
  S.signedOut = true; await p.evaluate(() => localStorage.clear()); await p.goto('about:blank'); await p.goto(origin + '/jek/tools/jekray.html'); await ready(p); await another(p);
  const asked = []; p.on('dialog', d => { asked.push(d.type()); d.accept(); });
  await typed(p, 'C3', 55);
  // (an edit, and gone before the autosave's own moment)
  await p.evaluate(() => { const J = window.JEKray; J.checkpoint(); J.set('C3', { x: 57 }); document.getElementById('projName').dispatchEvent(new Event('input', { bubbles: true })); location.reload(); });
  await p.waitForTimeout(500); await ready(p); const st = { quiet: asked.length, x: await p.evaluate(() => (window.JEKray.byName('C3') || {}).x) };
  await typed(p, 'C3', 58);
  await p.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; location.reload(); });
  await p.waitForTimeout(500); await ready(p); st.full = asked.join();
  return [!st.quiet && st.x === 57 && st.full === 'beforeunload', JSON.stringify(st)];
});
await scene('32 Share makes a link when asked', async ({ p, S }) => {
  S.free = true; S.links.push({ id: 'ZZZZZZZZ22', name: 'An old one', created_at: 1.7e12, opens: 4 }); await p.goto('about:blank'); await p.goto(origin + '/jek/tools/jekray.html'); await ready(p);
  const see = () => p.evaluate(() => { const on = id => document.getElementById(id).getClientRects().length > 0; return { make: on('shareMake'), url: on('shareUrl') && document.getElementById('shareUrl').value, embed: on('shareEmbed'), rows: document.querySelectorAll('#shareLinks li').length, note: document.getElementById('shareNote').textContent }; });
  const share = async () => { await p.click('#btnShare'); await p.waitForTimeout(400); };
  await share(); const st = { open: await see(), n0: S.links.length };
  await p.click('#shareClose'); await share(); st.n1 = S.links.length;
  await p.click('#shareMake'); await p.waitForTimeout(500); st.made = await see(); st.n2 = S.links.length;
  await p.click('#shareClose'); await share(); await p.click('#shareMake'); await p.waitForTimeout(400); st.n3 = S.links.length;
  await p.click('[aria-label="Delete the link ' + S.links[0].id + '"]'); await p.waitForTimeout(500); st.gone = await see(); st.n4 = S.links.length;
  return [st.open.make && !st.open.url && !st.open.embed && st.open.rows === 1 && /room for 2 more/.test(st.open.note) && st.n0 === 1 && st.n1 === 1 && st.n2 === 2 && !st.made.make && /\/s\/ABCDEFGH23$/.test(st.made.url) && st.made.embed && st.made.rows === 2
    && st.n3 === 2 && st.n4 === 1 && st.gone.make && !st.gone.url && /deleted/.test(st.gone.note), JSON.stringify(st)];
});
await scene('33 tolerance trials stay out of local and cloud saves', async ({ p, S, head }) => {
  await p.evaluate(() => {
    const J = window.JEKray, get = id => document.getElementById(id);
    J.byName('C').sweeps = { y: { min: -2, max: 2, freq: 0.25, phase: 0, wave: 'sine' } };
    get('btnTol').click();
    get('tolMetric').value = 'centroid';
    get('tolN').value = '5000';
    // The spread edit starts a real autosave timer. Start the study before it fires.
    const spread = document.querySelector('#tolVars .rt-tolpm');
    spread.value = '1';
    spread.dispatchEvent(new Event('change', { bubbles: true }));
    get('tolRun').click();
  });
  await p.waitForFunction(() => { const b = document.getElementById('swBusy'); return !b.hidden && /: [1-9]\d* of 5000/.test(document.getElementById('swBusyText').textContent); }, null, { timeout: 10000 });
  await p.evaluate(() => document.getElementById('btnCloudSave').click());
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('jek-cloud-link'))?.version >= 3 &&
    JSON.parse(localStorage.getItem('jek-raytracer-session-v1'))?.elements.find(e => e.id === 'C')?.sweeps?.y?.tol === 1,
  null, { timeout: 10000 });
  const during = await p.evaluate(() => {
    const J = window.JEKray, get = id => document.getElementById(id);
    const local = JSON.parse(localStorage.getItem('jek-raytracer-session-v1')).elements.find(e => e.id === 'C');
    const state = { progress: get('swBusy').hidden ? '' : get('swBusyText').textContent, local: local.y, live: J.byName('C').y };
    J.set('C', { y: 0.5 });
    get('sweepsClose').click();
    return state;
  });
  const saved = JSON.parse(S.versions[head()]).elements.find(e => e.id === 'C');
  await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())));
  const after = await p.evaluate(() => window.JEKray.byName('C').y);
  return [/toleranc/i.test(during.progress) && during.local === 0 && during.live === 0 && saved.y === 0 &&
    saved.sweeps.y.tol === 1 && after === 0.5, JSON.stringify({ ...during, cloud: saved.y, after })];
});
await scene('34 optimisation candidates stay out of saves and undo', async ({ p, S, head, edit }) => {
  // Run one evaluation, then hold just the search continuation. The real save timers keep running.
  const before = await p.evaluate(async () => {
    const J = window.JEKray, get = id => document.getElementById(id);
    const sw = (min, max) => ({ min, max, freq: 0.25, phase: 0, wave: 'sine' });
    J.set('C', { y: 1, sweeps: { x: sw(60, 100), y: sw(-2, 2) } });
    get('btnOptimise').click();
    for (const cb of document.querySelectorAll('#optVars input')) cb.checked = true;
    const metric = document.querySelectorAll('#optTerms select')[1];
    metric.value = 'centroid';
    metric.dispatchEvent(new Event('change'));
    const steps = J.historyInfo().steps, nominal = J.metric('C', 'centroid'), timer = window.setTimeout;
    let next;
    try {
      window.setTimeout = (fn, ms, ...args) => {
        if (fn.name === 'step') { next = fn; return 0; }              // (the study's own next slice: runStudy in ui/optimise.js)
        return timer(fn, ms, ...args);
      };
      get('optRun').click();
      for (let i = 0; i < 250 && !next; i++) await new Promise(ok => timer(ok, 20));      // (its first slice comes once the press is painted)
      let t = performance.now();
      performance.now = () => (t += 100);
      for (let i = 0; i < 20 && !/^Best .*so far/.test(get('optResult').textContent); i++) next();
      window.resumeSearch = next;
    } finally { delete performance.now; window.setTimeout = timer; }
    if (!/^Best .*so far/.test(get('optResult').textContent)) throw new Error('search did not yield');
    return { steps, nominal };
  });
  const saveBoth = async name => {
    const version = head() + 1;
    await p.fill('#projName', name);
    await p.evaluate(() => document.getElementById('btnCloudSave').click());
    await p.waitForFunction(({ name, version }) => JSON.parse(localStorage.getItem('jek-cloud-link'))?.version >= version &&
      JSON.parse(localStorage.getItem('jek-raytracer-session-v1'))?.name === name, { name, version }, { timeout: 10000 });
    const local = await p.evaluate(() => JSON.parse(localStorage.getItem('jek-raytracer-session-v1')));
    // Reopen each saved payload in a disposable page. Neither one can see the original session.
    const restored = [];
    for (const data of [local, JSON.parse(S.versions[head()])]) {
      const fresh = await b.newPage();
      try {
        await fresh.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await fresh.addInitScript(bench => localStorage.setItem('jek-raytracer-session-v1', JSON.stringify(bench)), data);
        await fresh.goto(origin + '/jek/tools/jekray.html');
        await fresh.waitForFunction(n => window.JEKray?.project().name === n, name, { timeout: 10000 });
        restored.push(await fresh.evaluate(() => {
          const c = window.JEKray.byName('C');
          return [c.x, c.y, window.JEKray.metric('C', 'centroid')];
        }));
      } finally { await fresh.close(); }
    }
    return restored;
  };
  const first = await saveBoth('During search');
  await edit(91);
  const edited = await p.evaluate(() => window.JEKray.metric('C', 'centroid'));
  const second = await saveBoth('Edited during search');
  await p.evaluate(() => window.resumeSearch());
  await p.waitForFunction(() => !document.getElementById('optRun').disabled);
  const after = await p.evaluate(() => {
    const J = window.JEKray, c = J.byName('C');
    return [c.x, c.y, J.historyInfo().steps, document.getElementById('optResult').textContent];
  });
  return [first.every(([x, y, m]) => x === 80 && y === 1 && m === before.nominal && Number.isFinite(m)) &&
    second.every(([x, y, m]) => x === 91 && y === 1 && m === edited && Number.isFinite(m)) &&
    after[0] === 91 && after[1] === 1 && after[2] === before.steps + 1 && /changed/.test(after[3]), JSON.stringify({ first, second, after })];
});
/* the page opened again in a new tab at the bench's address */
const again = async (ctx, where) => { const q = await ctx.newPage(); await q.goto(origin + '/jek/tools/jekray.html' + where); await ready(q); await q.waitForTimeout(1200); return q; };
for (const [mode, ws] of [['optic', '#lensWs'], ['rfd', '#rfWs']]) await scene('35 a design (' + mode + ') closed at once and opened again', async ({ p, ctx, S, head, errs }) => {
  // (its numbers as they stand in the designer, and the design the page holds)
  const boxes = q => q.locator(ws + ' input').filter({ visible: true }).evaluateAll(l => l.map(i => i.value).filter(v => /^-?\d+(\.\d+)?$/.test(v)).join(' '));
  const type = async (q, from, to) => { const l = q.locator(ws + ' input').filter({ visible: true }); for (let i = 0; i < await l.count(); i++) if (await l.nth(i).inputValue() === from) { await l.nth(i).fill(to); await l.nth(i).press('Enter'); await q.waitForTimeout(700); return true; } return false; };
  const press = async q => { await q.evaluate(() => window.JEKray && document.getElementById('btnCloudSave').click()); await q.waitForTimeout(1800); };
  await p.close();
  let q = await ctx.newPage(); await q.goto(origin + '/jek/tools/jekray.html?' + mode); await ready(q);
  const made = await q.evaluate(() => window.JEKray.serialize()); made.name = 'Mine'; await q.close();
  S.name = 'Mine'; S.versions[1] = S.versions[2] = JSON.stringify(made);
  q = await again(ctx, '?' + mode + '#cloud=b1'); q.on('pageerror', e => errs.push(e.message));
  const stock = await boxes(q), first = stock.split(' ').find(v => v !== '0' && v !== '1');
  if (!first || !await type(q, first, '75')) return [false, 'no box to type in: ' + stock];
  const was = await boxes(q);
  S.drop = true; await q.evaluate(() => { document.getElementById('btnCloudSave').click(); }); await q.waitForTimeout(400); await q.close(); await new Promise(r => setTimeout(r, 600));
  const sent = head();
  q = await again(ctx, '?' + mode + '#cloud=b1'); q.on('pageerror', e => errs.push(e.message));
  const shown = await boxes(q), name = await q.evaluate(() => document.getElementById('projName')?.value ?? '');
  const typed = await type(q, '75', '77'); await press(q);
  const up = S.versions[head()], held = await q.evaluate(() => JSON.stringify(window.JEKray.serialize().elements)), open = await q.evaluate(() => document.getElementById('cloudConflict').open);
  return [sent === 3 && was !== stock && shown === was && typed && !open && JSON.stringify(JSON.parse(up).elements) === held && /\b77\b/.test(await boxes(q)) && JSON.parse(up).name === 'Mine', JSON.stringify({ sent, head: head(), stock, was, shown, name, typed, puts: S.puts })];
});
/* whether the File menu offers what a bench in the cloud has */
const inMenu = q => q.evaluate(() => ['btnCloudFork', 'btnCloudHist'].map(id => document.getElementById(id).getAttribute('aria-disabled')).join());
await scene('36 a bench closed at once, or worked on offline, and opened again', async ({ p, ctx, S, head }) => {
  const st = { first: await inMenu(p), leases: S.leases };
  await nudge(p, 90); await p.waitForTimeout(700); S.drop = true; await p.close({ runBeforeUnload: true }); await new Promise(r => setTimeout(r, 1500));
  let n = S.leases, q = await again(ctx, '#cloud=b1'); await q.waitForTimeout(1500);
  st.closed = { menu: await inMenu(q), leased: S.leases > n, up: at(S, head()), puts: S.puts.splice(0).map(x => x.match + ">" + x.head).join() };
  S.offline = true; await nudge(q, 95); await q.waitForTimeout(1500); await q.close(); await new Promise(r => setTimeout(r, 500)); S.offline = false;
  n = S.leases; q = await again(ctx, '#cloud=b1'); await q.waitForTimeout(1500);
  st.offline = { menu: await inMenu(q), leased: S.leases > n, up: at(S, head()), puts: S.puts.splice(0).map(x => x.match + ">" + x.head).join() };
  await nudge(q, 97); await q.waitForTimeout(1500); await q.close();
  // someone else has it meanwhile: said, as on any bench of theirs
  S.lease = SAM; q = await again(ctx, '#cloud=b1');
  st.sam = await q.evaluate(() => !document.getElementById('cloudLock').hidden);
  const good = (x, to) => x.menu === 'false,false' && x.leased && x.up === to;
  return [st.first === 'false,false' && good(st.closed, 90) && good(st.offline, 95) && st.sam, JSON.stringify(st)];
});
await scene('37 another bench cannot be opened', async ({ p, S, head, say }) => {
  const n = S.leases;
  await p.evaluate(() => { location.hash = '#cloud=none'; }); await p.waitForTimeout(2500);
  const st = { menu: await inMenu(p), leased: S.leases > n, link: await p.evaluate(() => (JSON.parse(localStorage.getItem('jek-raytracer-session-v1')).cloudLink || {}).id), x: (await say()).x, head: head() };
  await nudge(p, 91); await p.evaluate(() => document.getElementById('btnCloudSave').click()); await p.waitForTimeout(1800); st.up = at(S, head());
  return [st.menu === 'false,false' && st.leased && st.link === 'b1' && st.x === 80 && st.head === 2 && st.up === 91, JSON.stringify(st)];
});
await scene('38 someone else\u2019s autosave replaced', async ({ p, S, head, other, edit, save, reload }) => {
  S.versions.push(await other(o => { o.elements[1].x = 120; })); S.by = SAM;
  await p.goto(origin + '/jek/tools/jekray.html?x#cloud=b1'); await ready(p);
  await edit(130); await save(); const first = [...S.kept].map(v => at(S, v)).filter(x => x === 120).length, n = S.puts.length;
  await edit(131); await save();
  return [first === 1 && Object.values(S.labels).includes('Saved by Sam') && at(S, head()) === 131 && S.puts.length === n + 1 && [...S.kept].filter(v => at(S, v) === 120).length === 1, JSON.stringify({ first, labels: S.labels, kept: [...S.kept], puts: S.puts })];
});
const copied = async (p, press) => {
  let asked = 0; p.on('dialog', d => { asked++; d.accept('x'); });                                   // (the browser's own box: never)
  await press(); await p.waitForFunction(() => document.getElementById('folderWindow')?.open, null, { timeout: 4000 }); await p.waitForTimeout(400);
  const where = await p.evaluate(() => [...document.querySelectorAll('#fwPath button')].map(b => b.textContent).join(' › ') + ': ' + document.getElementById('fwWords').textContent);
  await p.fill('#fwName', 'Mine now'); await p.click('#fwGo'); await p.waitForTimeout(1800);
  return { asked, where, toast: await p.evaluate(() => document.getElementById('toast').textContent), link: await p.evaluate(() => (JSON.parse(localStorage.getItem('jek-raytracer-session-v1')).cloudLink || {}).id), name: await p.evaluate(() => window.JEKray.serialize().name) };
};
await scene('39 a copy while someone else is editing', async ({ p, S, head, reload }) => {
  S.lease = SAM; S.folder = true; await reload(); await nudge(p, 95);
  const st = await copied(p, () => p.click('#cloudLockCopy', { timeout: 3000 }).catch(async e => { throw new Error(e.message.replace(/\n/g, ' ').slice(0, 900)); }));
  st.x = JSON.parse(S.fork.content).elements[1].x; st.lock = await p.evaluate(() => document.getElementById('cloudLock').hidden);
  return [!st.asked && /^My files › Autumn: /.test(st.where) && S.fork.folder_id === 'f1' && /Autumn/.test(st.toast) && st.link === 'k1' && st.name === 'Mine now' && st.x === 95 && st.lock && head() === 2 && !S.puts.length && S.fork.version === 2, JSON.stringify({ st, puts: S.puts })];
});
await scene('40 a copy of a bench one may only look at', async ({ p, S, reload }) => {
  S.team = 'viewer'; await p.goto(origin + '/jek/tools/jekray.html?x#cloud=b1'); await ready(p);
  const st = await copied(p, () => p.evaluate(() => document.getElementById('btnCloudFork').click()));
  return [!st.asked && /^My files: .*You cannot save where/.test(st.where) && st.link === 'k1' && S.fork.workspace_id === 'w1' && /My files/.test(st.toast), JSON.stringify({ st, f: S.fork?.workspace_id })];
});
await scene('41 mine kept as a copy, beside the original', async ({ p, S, other, edit, save, say }) => {
  S.folder = true; S.versions.push(await other(o => { o.elements[1].x = 120; }));
  await edit(70); await save(); await p.click('#ccCopy'); await p.waitForTimeout(1500);
  const t = (await say()).toast;
  return [S.made.length === 1 && S.made[0].folder_id === 'f1' && JSON.parse(S.made[0].content).elements[1].x === 70 && /My files › Autumn/.test(t), JSON.stringify({ made: S.made.map(x => x.folder_id), t })];
});
const bar = p => p.evaluate(() => ({ line: document.getElementById('status').textContent, toast: document.getElementById('toast').textContent, dot: !document.getElementById('saveDot').hidden, ask: [...document.querySelectorAll('dialog[open]')].map(d => d.id).join() }));
await scene('42 signed out part way', async ({ p, S, head }) => {
  const got = []; p.on('download', d => got.push(d.suggestedFilename()));
  await nudge(p, 90); S.out = true; await p.click('#btnSave'); await p.waitForTimeout(1500); const one = await bar(p);
  await p.click('#btnSave'); await p.waitForTimeout(1500); const two = await bar(p);
  await p.evaluate(() => document.getElementById('btnSaveFile').click()); await p.waitForTimeout(500); const file = await bar(p);
  await nudge(p, 91); await p.waitForTimeout(300); const more = await bar(p);
  const ways = await p.evaluate(async () => { const b = [...document.querySelectorAll('.rt-toastact')].find(x => x.textContent === 'Sign in'); if (!b) return 'no button'; b.click(); await new Promise(r => setTimeout(r, 300));
    const m = document.getElementById('acctMenu'); const open = !m.hidden && m.getBoundingClientRect().height > 20; if (open) document.getElementById('btnAcct').click(); return open; });     // (its Sign in opens the ways in, and they stay open)
  S.out = false; await p.click('#btnSave'); await p.waitForTimeout(2500); const back = await bar(p);
  const says = x => /You have been signed out/.test(x.line) && /You have been signed out/.test(x.toast) && x.dot && !x.ask;
  return [says(one) && says(two) && says(file) && says(more) && ways === true && !got.length && !back.dot && at(S, head()) === 91 && S.kept.has(head()), JSON.stringify({ one, two, file, more, ways, back, got })];
});
await scene('43 the plan has ended', async ({ p, S, reload }) => {
  S.free = true; await reload(); const got = []; p.on('download', d => got.push(d.suggestedFilename()));
  await nudge(p, 90); await p.waitForTimeout(800); const one = await bar(p);
  await p.click('#btnSave'); await p.waitForTimeout(1200); const two = await bar(p);
  await reload(); const three = await bar(p);
  return [[one, two, three].every(x => /plan has ended/.test(x.line) && x.dot) && got.length === 1 && /older one/.test(two.toast), JSON.stringify({ one, two, three, got })];
});
await scene('44 nothing changed', async ({ p, S, head }) => {
  const at0 = await p.evaluate(() => { const r = document.getElementById('bench').getBoundingClientRect(), q = window.JEKray.elScreen('C'); return [r.x + q[0], r.y + q[1]]; });
  await p.mouse.click(...at0); await p.waitForTimeout(300); await p.mouse.wheel(0, 200); await p.waitForTimeout(300);
  await p.evaluate(() => { const n = document.getElementById('projName'); n.dispatchEvent(new Event('input', { bubbles: true })); }); await p.waitForTimeout(700);     // (something that says it changed, and did not)
  await p.close({ runBeforeUnload: true }); await new Promise(r => setTimeout(r, 1200));
  return [head() === 2 && !S.puts.length, JSON.stringify({ head: head(), puts: S.puts })];
});
await scene('45 the versions kept in this browser', async ({ p }) => {
  await nudge(p, 91); await p.waitForTimeout(700); await p.evaluate(() => { location.hash = '#cloud=none'; }); await p.waitForTimeout(2000);
  const rows = await p.evaluate(() => { document.getElementById('btnSnaps').click(); return [...document.getElementById('snapsList').children].map(r => r.textContent); });
  return [/^Now, \d\d:\d\d:\d\d.*kept in this browser/.test(rows[0]) && rows.filter(r => /^Now/.test(r)).length === 1 && !rows.some(r => /opening Opening/i.test(r)), JSON.stringify(rows)];
});
await scene('46 the clash window, and the note after it', async ({ p, S, other, edit, save, say }) => {
  S.versions.push(await other(o => { o.elements[1].x = 120; })); S.by = SAM;
  await edit(70); await save();
  const st = await p.evaluate(() => { const d = document.getElementById('cloudConflict'); return { open: d.open, text: d.textContent.replace(/\s+/g, ' '), main: d.querySelectorAll('.primary').length }; });
  await p.click('#ccLater'); await p.waitForTimeout(300); st.later = await p.evaluate(() => !document.getElementById('cloudConflict').open);
  await save(); await p.click('#ccTheirs', { timeout: 3000 }).catch(e => { throw new Error('ccTheirs ' + JSON.stringify(st)); }); await p.waitForTimeout(14000);                       // (longer than a passing word is up)
  st.x = (await say()).x; st.note = await p.evaluate(() => document.getElementById('stay-replaced')?.textContent || '');
  await p.click('#stay-replaced button', { timeout: 3000 }).catch(e => { throw new Error('note ' + JSON.stringify(st)); }); await p.waitForTimeout(1000); st.back = (await say()).x;
  st.link = await p.evaluate(() => (JSON.parse(localStorage.getItem('jek-raytracer-session-v1')).cloudLink || {}).id || null);
  return [st.open && !st.main && st.later && /Versions kept in this browser/.test(st.text) && /Cloud history/.test(st.text) && /Changed here: C \(screen\), X 70 \(was 80\)\. Changed in the newer one: C \(screen\), X 120 \(was 80\)\./.test(st.text) && st.x === 120 && /Sam saved/.test(st.note) && st.back === 70 && !st.link, JSON.stringify(st)];
});
await scene('47 New over a bench that is not saved', async ({ p, ctx, say }) => {
  await p.close(); let q = await ctx.newPage(); await q.goto(origin + '/jek/tools/jekray.html'); await ready(q);
  await q.evaluate(b => { window.JEKray.load(b); }, bench({ name: 'Mine' })); await nudge(q, 95); await q.waitForTimeout(900); await q.close({ runBeforeUnload: true }); await new Promise(r => setTimeout(r, 500));
  q = await again(ctx, '#new'); const n = () => q.evaluate(() => [window.JEKray.project().elements.length, window.JEKray.byName('C')?.x ?? null]), st = { fresh: await n(), note: await q.evaluate(() => document.getElementById('stay-kept')?.textContent || '') };
  await q.click('#stay-kept button'); await q.waitForTimeout(800); st.back = await n(); st.dot = await q.evaluate(() => !document.getElementById('saveDot').hidden);
  return [st.fresh[0] === 0 && /“Mine” was not saved/.test(st.note) && st.back[1] === 95 && st.dot, JSON.stringify(st)];
});
await scene('48 merged from a version in no history', async ({ p, S, other, edit, save, reload }) => {
  await p.goto(origin + '/jek/tools/jekray.html?x#cloud=b1'); await ready(p); S.kept.delete(2);
  await nudge(p, 70); await p.waitForTimeout(700); S.versions.push(await other(o => { const c = o.elements.find(e => e.id === 'C'), s = o.elements.find(e => e.id === 'S'); c.x = 80; s.y = 5; })); S.by = SAM;
  const st = []; for (const again of [false, true]) { if (again) { await p.click('#ccLater'); await reload(); } await save(); await p.waitForTimeout(600); st.push(await p.evaluate(() => ({ open: document.getElementById('cloudConflict').open, merge: !document.getElementById('ccMerge').hidden }))); }
  await p.click('#ccMerge'); await p.waitForTimeout(1200); const text = await p.evaluate(() => document.querySelector('dialog[open]')?.textContent || '');
  return [st.every(x => x.open && x.merge) && /Nothing clashes/.test(text), JSON.stringify({ st, text: text.slice(0, 200) })];
});
// the other apps that save to the cloud, by the same rules
/* changes made offline to two cloud documents in two tabs, each kept as its own (io/earlier.js) */
const unsentOf = p => p.evaluate(() => Object.keys(localStorage).filter(k => k.includes(':unsent:')).map(k => k.split(':').pop() + '=' + JSON.parse(localStorage.getItem(k)).elements.find(e => e.id === 'C')?.x).sort().join());
const openMine = async q => { await q.setInputFiles('#fileJekray', { name: 'mine.jekray', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'jekray', version: 1, name: 'My own bench', elements: [{ type: 'screen', id: 'C3', name: 'C3', x: 50, y: -30, angle: 180 }] })) }); await q.waitForFunction(() => !!window.JEKray.byName('C3'), null, { timeout: 15000 }); };
const offlineThenOther = async ({ p, ctx, S }, x) => {
  S.offline = true; await nudge(p, x); await p.waitForTimeout(700);
  const q = await ctx.newPage(); await q.goto(origin + '/jek/tools/jekray.html'); await ready(q);
  await crash(ctx, p); await openMine(q); await q.waitForTimeout(700); return q;
};
await scene('51 changes made offline, another tab\u2019s bench in the autosave since: they go up as the app next opens', async c => {
  const { ctx, S, head } = c, q = await offlineThenOther(c, 91), st = { kept: await unsentOf(q), store: await q.evaluate(() => JSON.parse(localStorage.getItem('jek-raytracer-session-v1')).name) };
  await crash(ctx, q); S.offline = false;
  const r = await ctx.newPage(); await r.goto(origin + '/jek/tools/jekray.html'); await ready(r); await r.waitForTimeout(5000);
  Object.assign(st, { up: at(S, head()), head: head(), left: await unsentOf(r), here: await r.evaluate(() => !!window.JEKray.byName('C3')) });
  return [st.kept === 'b1=91' && st.store === 'My own bench' && st.up === 91 && st.head === 3 && st.left === '' && st.here, JSON.stringify(st)];
});
await scene('52 the same, and saved elsewhere since: nothing is written over; opened, it asks', async c => {
  const { ctx, S, head } = c, q = await offlineThenOther(c, 91);
  await crash(ctx, q); S.offline = false; S.versions.push(JSON.stringify(Object.assign(JSON.parse(S.versions[2]), { elements: JSON.parse(S.versions[2]).elements.map(e => (e.id === 'C' ? { ...e, x: 55 } : e)) }))); const n = head();
  const r = await ctx.newPage(); await r.goto(origin + '/jek/tools/jekray.html'); await ready(r); await r.waitForTimeout(4000);
  const st = { head: head() === n, waits: await unsentOf(r) };
  await r.evaluate(() => { location.hash = '#cloud=b1'; }); await r.waitForTimeout(1000); await ready(r); await r.waitForTimeout(3500);
  Object.assign(st, { asks: await r.evaluate(() => document.getElementById('cloudConflict').open), here: await r.evaluate(() => window.JEKray.byName('C')?.x), cloud: at(S, head()) });
  return [st.head && st.waits === 'b1=91' && st.asks && st.here === 91 && st.cloud === 55, JSON.stringify(st)];
});
/* a page that has b1 open (its lock) for so long, then lets go */
const holdB1 = async (ctx, ms) => { const w = await ctx.newPage(); await w.goto(origin + '/robots.txt'); await w.evaluate(ms => new Promise(r => { navigator.locks.request('jek-doc:b1', { mode: 'shared' }, () => { r(); return new Promise(q => setTimeout(q, ms)); }); }), ms); return w; };
await scene('51b a closed tab lets go of the bench late: its changes go up all the same, with no page opened again', async c => {
  const { ctx, S, head } = c, q = await offlineThenOther(c, 91); await crash(ctx, q); S.offline = false;
  await holdB1(ctx, 9000); const r = await ctx.newPage(); await r.goto(origin + '/jek/tools/jekray.html'); await ready(r); await r.waitForTimeout(3000);
  const st = { early: head() }; for (let i = 0; i < 80 && head() === 2; i++) await r.waitForTimeout(250);
  Object.assign(st, { up: at(S, head()), head: head() }); await r.waitForTimeout(600); st.left = await unsentOf(r);
  return [st.early === 2 && st.up === 91 && st.head === 3 && st.left === '', JSON.stringify(st)];
});
await scene('52b the same, the bench itself opened: with the changes kept here, not the cloud\u2019s copy', async c => {
  const { ctx, S } = c, q = await offlineThenOther(c, 91); await crash(ctx, q); S.offline = false;
  const w = await holdB1(ctx, 60000), r = await ctx.newPage(); await r.goto(origin + '/jek/tools/jekray.html'); await ready(r); await r.waitForTimeout(500);
  await r.evaluate(() => { location.hash = '#cloud=b1'; }); await r.waitForTimeout(1300); await w.close(); await r.waitForTimeout(5000); await ready(r);
  const x = await r.evaluate(() => window.JEKray.byName('C')?.x); return [x === 91, JSON.stringify({ x })];
});
await scene('53 what an open tab has not sent is that tab\u2019s: another tab of the app leaves it', async ({ p, ctx, S, head }) => {
  S.offline = true; await nudge(p, 91); await p.waitForTimeout(700);
  const q = await ctx.newPage(); await q.goto(origin + '/jek/tools/jekray.html'); await ready(q); await q.waitForTimeout(5000);         // (the first tab's own try has failed: the next is a minute on)
  await openMine(q); await q.waitForTimeout(700); let n = 0; q.on('request', x => { if (x.method() === 'PUT' && /benches\/b1$/.test(x.url())) n++; });
  S.offline = false; await q.reload(); await ready(q); await q.waitForTimeout(4000);
  const st = { others: n, waits: await unsentOf(q) };
  await p.evaluate(() => window.dispatchEvent(new Event('online'))); await p.waitForTimeout(2500);
  Object.assign(st, { up: at(S, head()), left: await unsentOf(q), ask: await p.evaluate(() => document.getElementById('cloudConflict').open) });
  return [st.others === 0 && st.waits === 'b1=91' && st.up === 91 && st.left === '' && !st.ask, JSON.stringify(st)];
});
await scene('54 the bar\u2019s line: not saved yet, then saved a few seconds after the change, and nothing in the bar moves', async ({ p, S, head }) => {
  const see = () => p.evaluate(() => ({ line: document.getElementById('savedLine').textContent, menu: document.getElementById('status').textContent, dot: document.getElementById('saveDot').title, tab: document.title, at: ['projName', 'btnShare', 'btnAcct', 'btnUndo'].map(i => Math.round(document.getElementById(i).getBoundingClientRect().left)).join() }));
  const st = [await see()]; await nudge(p, 91); await p.waitForTimeout(300); st.push(await see()); await p.waitForTimeout(6500); st.push(await see());
  S.out = true; await nudge(p, 92); await p.waitForTimeout(6500); st.push(await see()); const tip = await p.evaluate(() => document.getElementById('btnSave').title);
  return [/^Saved to the cloud/.test(st[0].line) && st[1].line === 'Not saved yet' && /^Not saved/.test(st[1].menu) && st[1].dot === st[1].menu && /^Saved to the cloud \d\d:\d\d$/.test(st[2].line) && st[2].menu === st[2].line && head() === 3 && st[3].line === 'Signed out: kept in this browser' && /^Signed out/.test(tip) && !/free account/.test(tip) && st[0].at === st[1].at && st[1].tab === 'Bench | JEKray', JSON.stringify({ st, tip })];
});
await scene('57 another file opened in the one tab: what was there is said to be closed, with the way back', async ({ p, edit, save }) => {
  await edit(91); await save(); const note = () => p.evaluate(() => (document.getElementById('stay-closed') || {}).textContent || ''), st = {};
  await p.evaluate(() => { location.hash = '#cloud=b1@1'; }); await p.waitForTimeout(1500); await ready(p); st.note = await note(); st.name = await p.inputValue('#projName');
  await p.click('#stay-closed button', { timeout: 3000 }).catch(() => { throw new Error('no note ' + JSON.stringify(st)); }); await p.waitForTimeout(1500); await ready(p); st.back = await p.evaluate(() => window.JEKray.byName('C').x); st.linked = await p.evaluate(() => (JSON.parse(localStorage.getItem('jek-raytracer-session-v1')).cloudLink || {}).id || null); st.same = await note();
  await p.evaluate(() => { location.hash = '#cloud=b1'; }); await p.waitForTimeout(1200); st.again = await note();
  return [/is closed: .*\(version 1\).* opened in its place\. It is saved in the cloud/.test(st.note) && st.back === 91 && st.linked === 'b1' && !st.same && !st.again, JSON.stringify(st)];
});
await scene('58 a part picked says nothing of saving; on a laptop the line is a word or two, not only its mark', async ({ p, S, head }) => {
  const see = () => p.evaluate(() => { const e = document.getElementById('savedLine'); return { line: e.textContent, short: e.classList.contains('short'), mid: e.classList.contains('mid') ? e.dataset.brief : '', name: document.getElementById('projName').offsetWidth }; });
  const put = async id => { const q = await p.evaluate(id => { const r = document.getElementById('bench').getBoundingClientRect(), q = window.JEKray.elScreen(id); return [r.x + q[0], r.y + q[1]]; }, id); await p.mouse.click(...q); };
  await p.setViewportSize({ width: 1500, height: 850 }); await p.waitForTimeout(500);
  const st = { said: [] };
  for (const id of ['C', 'S', 'C']) { await put(id); for (let i = 0; i < 5; i++) { st.said.push((await see()).line); await p.waitForTimeout(120); } }
  await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(500); st.saved = await see();
  await nudge(p, 91); await p.waitForTimeout(500); st.edit = await see();
  await p.waitForTimeout(6500); st.after = await see(); st.x = at(S, head());
  return [st.said.every(t => /^Saved to the cloud/.test(t)) && st.saved.mid === 'Saved' && st.edit.mid === 'Not saved yet' && st.after.mid === 'Saved' && st.x === 91 && st.saved.name >= 60, JSON.stringify(st)];
});
await scene('59 the clash window says which change is whose; one\u2019s own version opened puts the note away, and Save begins at its folder', async ({ p, S, other, edit, save, say }) => {
  S.folder = true; S.versions.push(await other(o => { o.elements[0].y = 12; })); S.by = SAM; await edit(70); await save();
  const st = { text: await p.evaluate(() => document.getElementById('ccDiffers').textContent) };
  await p.click('#ccTheirs'); await p.waitForTimeout(1500); st.note = await p.evaluate(() => !!document.getElementById('stay-replaced'));
  await p.evaluate(() => document.getElementById('btnSnaps').click()); await p.locator('#snapsList > div', { hasText: 'X 70 (now 80)' }).first().locator('button').click(); await p.waitForTimeout(800);
  st.x = (await say()).x; st.after = await p.evaluate(() => !!document.getElementById('stay-replaced'));
  await p.click('#btnSave'); await p.waitForFunction(() => document.getElementById('folderWindow')?.open, null, { timeout: 4000 }); await p.waitForTimeout(700);
  await p.locator('#folderWindow .rt-btn.primary').click(); await p.waitForTimeout(1200); st.folder = S.made.length ? S.made[0].folder_id : 'not made';
  return [/^Changed here: C \(screen\), X 70 \(was 80\)\. Changed in the newer one: S \(source\), Y 12 \(was 0\)\.$/.test(st.text) && st.note && st.x === 70 && !st.after && st.folder === 'f1', JSON.stringify(st)];
});
await scene('60 the picture in the cloud follows the last change, not only the first of a run', async ({ p, S }) => {
  const st = []; for (const x of [90, 95]) { await nudge(p, x); await p.waitForTimeout(6500); st.push(S.pics.length); }
  await p.waitForTimeout(15000); st.push(S.pics.length); await p.waitForTimeout(3000); st.push(S.pics.length);
  return [st.join() === '1,1,2,2', st.join()];
});
await scene('61 #versions opens every app at its earlier versions', async ({ ctx, errs }) => {
  const st = {}; for (const a of ['jekray', 'jekcad', 'jekion', 'jekfilm']) {
    const q = await ctx.newPage(); q.on('pageerror', e => errs.push(a + ' ' + String(e.message).slice(0, 200))); await q.goto(origin + '/jek/tools/' + a + '.html#versions');
    st[a] = await q.waitForFunction(() => document.getElementById('snapsDialog')?.open && !location.hash, null, { timeout: 15000 }).then(() => true, () => false); await q.close();
  }
  return [Object.values(st).every(Boolean), JSON.stringify(st)];
});
for (const [way, go] of [['by its link, as Open from Files does', () => { location.hash = '#cloud=b2'; }], ['New', () => { location.hash = '#new'; }], ['a script\u2019s load', () => { window.JEKray.load({ format: 'jekray', version: 1, name: 'Mine', elements: [] }); }]])
  await scene('62 a change, then another bench in its place: ' + way, async ({ p, ctx, S, head }) => {
    await ctx.route('http://localhost:8787/v1/benches/b2*', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' }, body: JSON.stringify({ id: 'b2', name: 'Second', tool: 'jekray', workspace_id: 'w1', version: 1, content: JSON.stringify(bench({ name: 'Second', elements: [] })), updated_at: 1, updated_by: ME }) }));
    await nudge(p, 91); await p.waitForTimeout(300); const before = head(); await p.evaluate(go); await p.waitForTimeout(2500);
    const st = { before, head: head(), up: at(S, head()), name: await p.inputValue('#projName'), note: await p.evaluate(() => (document.querySelector('#stay-closed p') || {}).textContent || '') };
    return [before === 2 && st.head === 3 && st.up === 91 && st.name !== 'Bench' && (!/link/.test(way) || /\u201cBench\u201d is closed: .* It is saved in the cloud/.test(st.note)), JSON.stringify(st)];
  });
if (!process.argv.some(a => /^--(offline|tabs|only=)/.test(a)) && (!PART.length || PART[0] === PART[1])) failed += await cloudApps(b);
await b.close(); srv.close();
console.log(failed ? failed + ' failed' : 'all passed'); process.exit(failed ? 1 : 0);
