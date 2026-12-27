/* Saving to the cloud in JEKion, JEKfilm and JEKcad, which share JEKray's io/cloud-save.js and io/earlier.js: each built page in
   Playwright against a stand-in for the API (one bench, its history and its lease), two pages of one context being two tabs.
   Run with node test/cloud-apps.mjs (--app=jekion for one, --only=a,g for some scenes, --port=N for the server's port); cloud-conflict.mjs runs it too.
     a  a save in one tab is shown in the other, which has nothing of its own to lose
     b  changes in both: asked, nothing written over; saved over, the other is in the history first
     c  renamed elsewhere: no old name put back
     d  another file opened in its place is never saved over it, nor by Undo; Undo links the bench it brings back again
     e  reloaded: what was there is in Earlier versions, and the bench comes back with its own link
     f  offline: the work goes on, and goes up afterwards
     g  a newer version taken up: Undo does not go back behind it, and nothing is saved over it
     h  a newer version waits while a box is typed in
     o  (the Coating designer) words half typed in a box hold a newer version back until they are put back or entered; a caret alone does not
     i  an old version opens as a copy whose name says which, and the page says it is not in the cloud
     j  Keep mine as a copy: nothing is shown as unsaved, and the copy has its picture
     k  Save and Ctrl+S: the cloud with JEKrayPro, a file with a free account, and the page says which
     p  another cloud document opened (File › Open from Files…, a link to it) within seconds of a change, a file, New or Undo the
        same: the change goes up, to its own document alone; offline it is kept, the page says so, and it goes up when back
     q  loaded while the service cannot be reached: the page says so, finds out by itself when it can be, and sends what waits; asked
        first when the cloud has a newer one (FB-113)
     r  the word that a file is closed goes once the one in its place goes too */
import { createServer } from 'node:http'; import { readFile } from 'node:fs'; import { extname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../../../../', import.meta.url)), arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').split('=')[1];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm' };
const ME = { id: 'u1', name: 'Jo Kelly' };
/* what each app is told apart by: a file of its own, its size x (a number changed in it), and how the page changes, saves and undoes */
const APPS = {
  jekion: { file: (name, x) => ({ format: 'jekion', version: 1, name, electrodes: [{ name: 'Tube', shape: 'tube', axis: 'x', x, rIn: 5, rOut: 7, L: 14, V: 0 }], ions: [], detectors: [] }), store: 'jek-ion-session-v1', snaps: 'jek-ion-snapshots', input: '#fileJekion',
    x: d => d.electrodes[0] && d.electrodes[0].x, set: x => { const J = window.JEKion; J.checkpoint(); J.project().electrodes[0].x = x; J.changed(true); }, now: () => window.JEKion.serialize(), name: '#projName', dlg: '#cloudConflict', mine: '#ccMine', theirs: '#ccTheirs', undo: '#btnUndo' },
  jekfilm: { file: (name, x) => ({ format: 'jekfilm', version: 1, name, spec: { target: 'ar', sub: { glass: 'Fused silica' }, lo: 1000, hi: 1120, design: 1064 }, layers: [{ n: 1.38, d: x }] }), store: 'jek-film-v1', snaps: 'jek-film-snapshots', input: '#fileFilm',
    x: d => d.layers[0] && d.layers[0].d, set: null, now: () => window.JEKfilm.film(), name: '#filmName', dlg: '#filmConflict', mine: '#fcMine', theirs: '#filmConflict .rt-btn', undo: '#btnUndo' },
  jekcad: { file: (name, x) => ({ format: 'jekcad', version: 1, name, features: [{ id: 'f1', type: 'plane', name: 'Plane #x' + x, offset: '5 mm' }] }), store: 'jek-cad-session-v1', snaps: 'jek-cad-snapshots', input: null,
    x: d => { const m = /#x(\d+)/.exec(JSON.stringify(d)); return m ? +m[1] : null; }, set: x => { const J = window.JEKcad; J.checkpoint(); J.app.doc.features[0].name = 'Plane #x' + x; J.changed(); }, now: () => JSON.parse(window.JEKcad.text()), name: '#docName', dlg: '#cloudConflict', mine: '#ccMine', theirs: '#ccTheirs', undo: '#btnUndo' },
};
const NEW_API = process.argv.includes('--new-api');       // the API as migration 0025 makes it, else as before
export async function cloudApps(b, only) {
  const srv = createServer((q, r) => { const f = join(ROOT, decodeURIComponent(q.url.split('?')[0])); readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(d); } }); });
  await new Promise(r => srv.listen(+arg('port') || 0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + srv.address().port;
  let failed = 0;
  for (const [app, A] of Object.entries(APPS)) {
    if (only && only !== app) continue;
    const scene = async (name, run) => {
      if (arg('only') && !arg('only').split(',').includes(name.split(' ')[0])) return;
      const ctx = await b.newContext({ viewport: { width: 1300, height: 850 } }), errs = [];
      const S = { name: 'Bench', versions: [null, A.file('Bench', 11), A.file('Bench', 11)].map(v => v && JSON.stringify(v)), kept: new Set([1, 2]), labels: {}, puts: 0, made: 0, pics: [], two: [] }, head = () => S.versions.length - 1;
      await ctx.route('**/*', r => (new URL(r.request().url()).origin === origin ? r.continue() : r.abort()));
      await ctx.route('http://localhost:8787/**', async r => {
        if (S.offline || S.lost && !(r.request().method() === 'GET' && /\/b2$/.test(r.request().url()))) return r.abort();
        const q = r.request(), m = q.method(), path = new URL(q.url()).pathname, body = () => JSON.parse(q.postData() || '{}');
        const cors = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type,if-match,accept', 'access-control-allow-methods': 'GET,PUT,POST,DELETE' };
        const j = (o, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(o) });
        if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
        if (S.out) return j({ error: { code: 'unauthorized', message: 'Signed out' } }, 401);
        if (path === '/v1/me') return j({ user: { ...ME, email: 'jo@example.ac.uk', created_at: 1 }, identities: [], workspaces: [{ id: 'w1', kind: 'personal', name: 'Jo', role: 'owner', active: !S.free, plan: S.free ? null : { plan: 'individual', billing: true, status: 'active' } }] });
        const v = path.match(/^\/v1\/benches\/b1\/versions\/(\d+)$/);
        if (v) return S.kept.has(+v[1]) ? j({ version: +v[1], content: S.versions[+v[1]] }) : j({ error: { code: 'not_found', message: 'That version is not kept' } }, 404);
        // (a second document, for one opened in the first one's place)
        if (path === '/v1/benches/b2' && m === 'PUT') { S.two.push(body().content); return j({ id: 'b2', name: 'Second', version: 1 + S.two.length }); }
        if (path === '/v1/benches/b2') return j({ id: 'b2', name: 'Second', tool: app, workspace_id: 'w1', version: 1 + S.two.length, content: S.two.at(-1) || JSON.stringify(A.file('Second', 55)), updated_at: Date.now(), updated_by: ME });
        if (path === '/v1/benches/b2/lease') return j({ held: true, editing: ME, version: 1 + S.two.length, updated_by: ME });
        if (path === '/v1/benches/b2/versions') return j({ versions: [{ version: 1 }] });
        if (path === '/v1/benches/b1/versions') return j({ versions: [...S.kept].map(version => ({ version, label: S.labels[version] || null })) });
        if (path === '/v1/benches/b1/lease' && m === 'POST') S.leases = (S.leases || 0) + 1;
        if (path === '/v1/benches/b1/lease') return j({ held: true, editing: ME, version: head(), updated_by: ME, updated_at: Date.now(), ...(NEW_API ? { name: S.name, keeps: true } : {}) });
        if (path === '/v1/benches/b1' && m === 'GET') return j({ id: 'b1', name: S.name, tool: app, workspace_id: 'w1', version: head(), content: S.versions[head()], updated_at: Date.now(), updated_by: ME });
        if (path === '/v1/benches/b1' && m === 'PUT') {
          const x = body(); S.puts++;
          const seen = +(q.headers()['if-match'] || '').replace(/"/g, '') === head(); let kept = null;
          if (NEW_API && (seen ? x.keep : x.over)) { kept = head(); S.kept.add(kept); S.labels[kept] = 'From another tab or device'; }
          else if (!seen) return j({ error: { code: 'conflict', message: 'Newer', version: head(), updated_by: ME } }, 409);
          S.versions.push(x.content); if (x.name !== undefined) S.name = x.name;
          if (x.checkpoint) { S.kept.add(head()); if (x.label) S.labels[head()] = x.label; }
          return j({ id: 'b1', name: S.name, version: head(), ...(NEW_API ? { kept } : {}) });
        }
        if (path === '/v1/workspaces/w1/benches' && m === 'POST') { S.made++; return j({ id: 'n' + S.made, workspace_id: 'w1', name: body().name, version: 1 }, 201); }
        if (path.endsWith('/thumb') && m === 'PUT') { S.pics.push(path.split('/')[3]); return j({ thumb: '/x' }); }
        return j({});
      });
      const tab = async () => {
        const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message.slice(0, 200)));
        await p.goto(origin + '/jek/tools/' + app + '.html#cloud=b1'); await up(p, 11); return p;
      };
      const up = async (p, x) => { await p.waitForFunction(k => !!window[k], { jekion: 'JEKion', jekfilm: 'JEKfilm', jekcad: 'JEKcad' }[app], { timeout: 30000 });
        for (let i = 0; i < 60 && x && await at(p) !== x; i++) await p.waitForTimeout(200); await p.waitForTimeout(500); await p.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); }); };
      const at = async p => A.x(await p.evaluate(A.now)), inCloud = v => A.x(JSON.parse(S.versions[v || head()]));
      const set = async (p, x) => { if (app === 'jekfilm') await filmSet(p, x); else await p.evaluate(A.set, x); await p.waitForTimeout(1100); };
      const save = async p => { await p.evaluate(() => document.getElementById('btnCloudSave').click()); await p.waitForTimeout(1200); };
      const asked = p => p.evaluate(q => { const d = document.querySelector(q); return !!d && d.open; }, A.dlg);
      const open = async (p, d) => { if (A.input) await p.setInputFiles(A.input, { name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(d)) }); else await p.evaluate(d => { const f = new File([JSON.stringify(d)], 'mine.jekcad'), t = new DataTransfer(); t.items.add(f); document.getElementById('stage').dispatchEvent(new DragEvent('drop', { dataTransfer: t, bubbles: true, cancelable: true })); }, d); await p.waitForTimeout(1200); };
      const link = p => p.evaluate(k => (JSON.parse(localStorage.getItem(k) || '{}').cloudLink || {}).id || null, A.store);
      const earlier = async p => (await p.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), A.snaps)).map(s => ({ why: s.why, name: s.name, x: A.x(JSON.parse(s.json)) }));
      let ok = false, why = '';
      try { [ok, why] = await run({ ctx, S, head, tab, up, at, inCloud, set, save, asked, open, link, earlier }); if (errs.length) { ok = false; why += ' errors: ' + errs.join('; '); } } catch (e) { why = 'threw: ' + String(e.message).split('\n')[0]; }
      console.log((ok ? 'ok   ' : 'FAIL ') + app + ' ' + name + (ok ? '' : '  [' + why + ']')); if (!ok) failed++;
      await ctx.close();
    };
    await scene('a a save is shown in the other tab', async ({ tab, set, save, at, inCloud }) => {
      const p = await tab(), q = await tab();
      await set(p, 21); await save(p); await q.waitForTimeout(1000);
      const st = [await at(q), inCloud()];
      return [st[0] === 21 && st[1] === 21, JSON.stringify(st)];
    });
    await scene('b changes in both: asked, and the other kept first', async ({ S, head, tab, set, save, at, asked, inCloud }) => {
      const p = await tab(), q = await tab();
      await set(q, 31); await set(p, 21); await save(p); await q.waitForTimeout(1200);
      const st = { asked: await asked(q), q: await at(q), cloud: inCloud() };
      await q.click(A.mine); await q.waitForTimeout(1500);
      const toast = await q.evaluate(() => (document.getElementById('toast') || document.getElementById('filmToast')).textContent);
      Object.assign(st, { over: inCloud(), kept: [...S.kept].map(v => inCloud(v)), toast });
      return [st.asked && st.q === 31 && st.cloud === 21 && st.over === 31 && st.kept.includes(21) && /Open that version/.test(toast), JSON.stringify(st)];
    });
    await scene('c renamed elsewhere', async ({ S, tab, set, save }) => {
      const p = await tab(); S.name = 'Given in JEKsuite';
      await set(p, 21); await save(p);
      const shown = await p.inputValue(A.name), hist = await p.evaluate(() => { let at = ''; window.open = u => { at = u; return null; }; document.getElementById('btnCloudHist').click(); return at; });
      return [S.name === 'Given in JEKsuite' && shown === S.name && hist === '/jek/tools/jeksuite.html#history=b1', JSON.stringify([S.name, shown, hist])];
    });
    await scene('d another file opened, and Undo', async ({ S, head, tab, set, save, at, open, link, inCloud }) => {
      const p = await tab(); await set(p, 21);
      await open(p, A.file('Mine', 77)); await set(p, 78);
      const st = { x: await at(p), link: await link(p), cloud: inCloud(), name: S.name };
      await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState; }); await p.waitForTimeout(500);
      await p.click(A.undo); await p.click(A.undo); await p.waitForTimeout(1200);
      Object.assign(st, { back: await at(p), backLink: await link(p) });
      await set(p, 22); await save(p);
      Object.assign(st, { after: inCloud(), all: S.versions.slice(1).map((v, i) => inCloud(i + 1)) });
      return [st.x === 78 && !st.link && st.cloud === 21 && st.name === 'Bench' && st.back === 21 && st.backLink === 'b1' && st.after === 22 && !st.all.some(x => x === 77 || x === 78), JSON.stringify(st)];
    });
    await scene('e reloaded', async ({ tab, up, set, at, link, earlier }) => {
      const p = await tab(); await set(p, 21); await p.reload(); await up(p, 21);
      const st = { x: await at(p), link: await link(p), list: await earlier(p) };
      return [st.x === 21 && st.link === 'b1' && st.list.some(s => s.x === 21), JSON.stringify(st)];
    });
    await scene('f offline', async ({ S, tab, set, save, at, inCloud }) => {
      const p = await tab(); S.offline = true; await set(p, 21); await save(p); await set(p, 22);
      const x = await at(p); S.offline = false; await p.evaluate(() => window.dispatchEvent(new Event('online'))); await p.waitForTimeout(1500);
      return [x === 22 && inCloud() === 22, JSON.stringify([x, inCloud()])];
    });
    await scene('g Undo after a newer version was taken up', async ({ tab, set, save, at, inCloud }) => {
      const p = await tab(), q = await tab();
      await set(q, 15); await save(q); await p.waitForTimeout(1500); await set(p, 21); await save(p); await q.waitForTimeout(1500);
      const st = [await at(q)], off = await q.evaluate(u => { const b = document.querySelector(u), off = b.disabled; b.click(); b.click(); return off; }, A.undo); await q.waitForTimeout(500);
      await save(q); st.push(await at(q), inCloud(), off);
      return [st[0] === 21 && st[1] === 21 && st[2] === 21, JSON.stringify(st)];
    });
    await scene('h a newer version while a box is typed in', async ({ tab, set, save, at }) => {
      const p = await tab(), q = await tab();
      await q.bringToFront(); await q.click(A.name); await q.waitForTimeout(200);
      await p.evaluate(() => 0); if (app === 'jekfilm') { await p.bringToFront(); await set(p, 21); await save(p); await q.bringToFront(); await q.click(A.name); } else { await set(p, 21); await save(p); }
      const st = [await at(q)]; await q.waitForTimeout(1500); st.push(await at(q), await q.evaluate(n => document.activeElement === document.querySelector(n), A.name));
      await q.evaluate(() => document.activeElement.blur()); await q.waitForTimeout(2500); st.push(await at(q));
      return [(app === 'jekfilm' || st[1] === 11) && st[2] && st[3] === 21, JSON.stringify(st)];
    });
    // (the Coating designer's boxes keep the caret once their words are entered: a caret alone holds nothing back, words half typed do)
    if (app === 'jekfilm') await scene('o half typed in a box, then put back or entered', async ({ tab, set, save, at, asked }) => {
      const box = '[aria-label="Layer 1 thickness (nm)"]', st = [];
      const p = await tab(), q = await tab(), type = async v => { await q.bringToFront(); await q.focus(box); await q.keyboard.press('Control+a'); await q.keyboard.type(v); };
      await type('3'); await set(p, 21); await save(p); await q.bringToFront(); await q.waitForTimeout(2500); st.push(await at(q), await q.evaluate(() => document.activeElement.value));
      await q.keyboard.press('Control+a'); await q.keyboard.type('11.00'); await q.waitForTimeout(2500); st.push(await at(q));
      await type('33'); await set(p, 25); await save(p); await q.bringToFront(); await q.waitForTimeout(2500); st.push(await at(q), await asked(q));
      await q.keyboard.press('Enter'); await q.waitForFunction(d => { const x = document.querySelector(d); return !!x && x.open; }, A.dlg, { timeout: 9000 }).catch(() => {}); st.push(await at(q), await asked(q));
      return [JSON.stringify(st) === '[11,"3",21,21,false,33,true]', JSON.stringify(st)];
    });
    await scene('i an old version opened', async ({ tab, link }) => {
      const p = await tab(); await p.evaluate(() => { location.hash = '#cloud=b1@1'; }); await p.waitForTimeout(2500);
      const st = { name: await p.inputValue(A.name), toast: await p.evaluate(() => (document.getElementById('toast') || document.getElementById('filmToast')).textContent), link: await link(p), where: await p.evaluate(() => (document.getElementById('filmWhere') || document.getElementById('status')).textContent) };
      return [st.name === 'Bench (version 1)' && /copy/.test(st.toast) && /not in the cloud/.test(st.where) && !st.link, JSON.stringify(st)];
    });
    await scene('j kept as a copy', async ({ S, tab, set, save, asked }) => {
      const p = await tab(), q = await tab();
      await set(q, 31); await set(p, 21); await save(p); if (!(await asked(q))) await q.waitForTimeout(4000);
      await q.locator(A.dlg + ' button', { hasText: 'Keep mine as a copy' }).click(); await q.waitForTimeout(1500);
      const dot = await q.evaluate(() => { const d = document.getElementById('saveDot'); return !!d && !d.hidden; });
      return [S.made === 1 && S.pics.includes('n1') && !dot, JSON.stringify({ made: S.made, pics: S.pics, dot })];
    });
    await scene('k the bar\u2019s Save', async ({ S, head, tab, set, inCloud, link, up }) => {
      const p = await tab(), got = []; p.on('download', d => got.push(d.suggestedFilename()));
      const toast = () => p.evaluate(() => (document.getElementById('toast') || document.getElementById('filmToast')).textContent), title = () => p.evaluate(() => document.getElementById('btnSave').title);
      await set(p, 21); await p.click('#btnSave'); await p.waitForTimeout(1200);
      const st = { cloud: inCloud(), kept: S.kept.has(head()), title: await title(), files: got.length };
      await set(p, 22); await p.keyboard.press('Control+s'); await p.waitForTimeout(1200); st.key = inCloud(); st.files2 = got.length;
      await p.evaluate(() => document.getElementById('btnSaveFile').click()); await p.waitForTimeout(600); st.file = got.length;
      S.free = true; await p.reload(); await up(p, 22); st.freeTitle = await title();
      await p.click('#btnSave'); await p.waitForTimeout(600); st.free = got.length; st.toast = await toast();
      return [st.cloud === 21 && st.kept && /to the cloud/.test(st.title) && !st.files && st.key === 22 && !st.files2 && st.file === 1 && /file/.test(st.freeTitle) && st.free === 2 && /Downloaded/.test(st.toast), JSON.stringify(st)];
    });
    for (const [way, ends, go] of [['another opened by its link, as Open from Files does', 55, p => p.evaluate(() => { location.hash = '#cloud=b2'; })], ['an old version opened', 11, p => p.evaluate(() => { location.hash = '#cloud=b1@1'; })],
      ['New', null, p => p.evaluate(() => { location.hash = '#new'; })], ['a file opened', 77, (p, open) => open(p, A.file('Mine', 77))]]) for (const off of [false, true]) {
      if (off && ends !== 55 && ends !== 77) continue;
      await scene('p a change, then ' + way + (off ? ', offline' : ''), async ({ S, tab, set, at, inCloud, link, open, earlier }) => {
        const p = await tab(), note = () => p.evaluate(() => (document.querySelector('#stay-closed p') || {}).textContent || '');
        await set(p, 21); const st = { before: inCloud() };
        // (offline from here: but the document that is opened comes, as one the browser still has would)
        if (off) S.lost = true;
        await go(p, open); for (let i = 0; i < 20 && ends && await at(p) !== ends; i++) await p.waitForTimeout(150); await p.waitForTimeout(900);
        Object.assign(st, { here: await at(p), link: await link(p), cloud: inCloud(), two: S.two.length, note: await note(), kept: (await earlier(p)).some(s => s.x === 21) });
        if (off) { st.waits = await p.evaluate(() => Object.keys(localStorage).filter(k => k.endsWith(':unsent:b1')).length); S.lost = false; await p.evaluate(() => window.dispatchEvent(new Event('online'))); await p.waitForTimeout(3000); st.after = inCloud(); }
        // Undo puts the first one back, linked, and what was done to the second goes to the second
        else if (ends === 55) { await set(p, 56); for (let i = 0; i < 3 && await at(p) !== 21; i++) { await p.click(A.undo); await p.waitForTimeout(300); } await p.waitForTimeout(900); Object.assign(st, { back: await at(p), backLink: await link(p), first: inCloud(), second: S.two.map(t => A.x(JSON.parse(t))) }); }
        const noted = ends !== 55 || (off ? /not in the cloud/.test(st.note) && !/on their way/.test(st.note) : /It is saved in the cloud/.test(st.note));
        return [st.before === 11 && (!ends || st.here === ends) && st.link === (ends === 55 ? 'b2' : null) && st.kept && noted && !S.versions.slice(1).some((v, i) => ![11, 21].includes(inCloud(i + 1)))
          && (off ? st.cloud === 11 && st.waits === 1 && st.after === 21 : st.cloud === 21 && (ends !== 55 || st.back === 21 && st.backLink === 'b1' && st.first === 21 && !st.second.includes(21))), JSON.stringify(st)];
      });
    }
    await scene('l worked on offline, closed and opened again: in the cloud, and leased', async ({ S, tab, set, up, inCloud, ctx }) => {
      let p = await tab();
      const menu = () => p.evaluate(() => ['btnCloudFork', 'btnCloudHist'].map(id => document.getElementById(id)).filter(Boolean).map(e => !e.hidden && e.getAttribute('aria-disabled') !== 'true' && !e.disabled && !e.classList.contains('rt-off')).join());
      const st = { first: await menu() };
      S.offline = true; await set(p, 21); await p.close(); await new Promise(r => setTimeout(r, 400)); S.offline = false;
      const n = S.leases; p = await ctx.newPage(); await p.goto(origin + '/jek/tools/' + app + '.html#cloud=b1'); await up(p, 21); await p.waitForTimeout(1500);
      Object.assign(st, { menu: await menu(), leased: S.leases > n, cloud: inCloud() });
      return [/true/.test(st.first) && st.menu === st.first && st.leased && st.cloud === 21, JSON.stringify(st)];
    });
    await scene('r the word that a file is closed goes with New (FB-121)', async ({ S, tab, at }) => {
      const p = await tab(), note = () => p.evaluate(() => (document.querySelector('#stay-closed p') || {}).textContent || ''), go = h => p.evaluate(h => { location.hash = h; }, h), st = {};
      await go('#cloud=b2'); for (let i = 0; i < 20 && await at(p) !== 55; i++) await p.waitForTimeout(150); await p.waitForTimeout(400); st.closed = await note(); await go('#new'); await p.waitForTimeout(900); st.after = await note();
      return [/ is closed: /.test(st.closed) && st.after === '', JSON.stringify(st)];
    });
    for (const newer of [false, true]) await scene('q loaded with the service out of reach' + (newer ? ', and saved elsewhere since: asked' : ': found again by itself, and sent'), async ({ S, head, tab, up, set, at, asked, inCloud }) => {
      const p = await tab(), line = () => p.evaluate(() => document.getElementById('savedLine').textContent);
      S.offline = true; await set(p, 21); await p.reload(); await up(p, 21); const st = { line: await line(), cloud: inCloud(), leases: S.leases };
      if (newer) S.versions.push(JSON.stringify(A.file('Bench', 31)));
      // (the browser says nothing of it: the service was down, not the connection)
      S.offline = false; for (let i = 0; i < 40 && !(newer ? await asked(p) : inCloud() === 21); i++) await p.waitForTimeout(300); await p.waitForTimeout(500);
      Object.assign(st, { x: await at(p), now: inCloud(), asked: await asked(p), after: await line(), leased: S.leases > st.leases });
      return [/^Offline/.test(st.line) && st.cloud === 11 && st.x === 21 && st.leased && (newer ? st.asked && st.now === 31 && head() === 3 : !st.asked && st.now === 21 && /^Saved to the cloud/.test(st.after)), JSON.stringify(st)];
    });
    await scene('m signed out part way', async ({ S, tab, set, inCloud }) => {
      const p = await tab(), got = []; p.on('download', d => got.push(d.suggestedFilename()));
      const says = () => p.evaluate(() => ({ line: (document.getElementById('status') || document.getElementById('filmStatus')).textContent, toast: (document.getElementById('toast') || document.getElementById('filmToast')).textContent, dot: document.getElementById('saveDot') ? !document.getElementById('saveDot').hidden : null, ask: [...document.querySelectorAll('dialog[open]')].map(d => d.id).join() }));
      await set(p, 21); S.out = true; await p.click('#btnSave'); await p.waitForTimeout(1500); const one = await says();
      await p.click('#btnSave'); await p.waitForTimeout(1500); const two = await says();
      S.out = false; await p.click('#btnSave'); await p.waitForTimeout(2500);
      return [[one, two].every(x => /you have been signed out/i.test(x.line) && /You have been signed out/.test(x.toast) && x.dot !== false && !x.ask) && !got.length && inCloud() === 21, JSON.stringify({ one, two, got, at: inCloud() })];
    });
    await scene('n New from JEKsuite over one that is not saved', async ({ ctx, open, set, at }) => {
      let p = await ctx.newPage(); const go = async hash => { await p.goto(origin + '/jek/tools/' + app + '.html' + hash); await p.waitForTimeout(2500); };
      await go(''); await open(p, A.file('Mine', 11)); await p.waitForTimeout(800); await set(p, 21); await p.close({ runBeforeUnload: true }); await new Promise(r => setTimeout(r, 400));
      p = await ctx.newPage(); await go('#new');
      const st = { fresh: await at(p).catch(() => null), note: await p.evaluate(() => document.getElementById('stay-kept')?.textContent || '') };
      await p.click('#stay-kept button'); await p.waitForTimeout(1000); st.back = await at(p);
      return [st.fresh !== 21 && /was not saved/.test(st.note) && st.back === 21, JSON.stringify(st)];
    });
  }
  srv.close();
  return failed;
}
/* a layer's thickness typed in the coating designer's table */
async function filmSet(p, x) {
  const f = p.getByLabel('Layer 1 thickness (nm)').first();
  await f.fill(String(x)); await f.press('Enter');
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const pw = await import('playwright').catch(async () => (await import('node:module')).createRequire(import.meta.url)('playwright'));
  const b = await pw.chromium.launch(), failed = await cloudApps(b, arg('app'));
  await b.close(); console.log(failed ? failed + ' failed' : 'all passed'); process.exit(failed ? 1 : 0);
}
