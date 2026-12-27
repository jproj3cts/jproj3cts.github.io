// The folder window (shared/ui/folder-window.js) on a built page, against a stand-in for the accounts API: each app's own
// suite calls checkFolderWindow for its Save to cloud, its Make a copy and its Open from Files.
const DAY = 864e5, T = 1.79e12;
export async function folderCloud(page, tool, content) {
  const S = { fail: null, posts: [], forks: [], calls: [], n: 0 }, file = (id, name, t, folder, ws = 'w_me') => ({ id, name, tool: t, folder_id: folder, workspace_id: ws, updated_at: T - DAY, size_bytes: 3800, version: 2 });
  S.me = { user: { id: 'u1', name: 'Jo Kelly', email: 'jo@example.ac.uk', created_at: 0 }, identities: [], workspaces: [
    { id: 'w_me', kind: 'personal', name: 'Jo', role: 'owner', active: true, plan: { plan: 'individual', billing: true, status: 'active', interval: 'month', period_end: Date.now() + 9e9 } },
    { id: 'w_lab', kind: 'team', name: 'Levitation lab', role: 'editor', active: true }, { id: 'w_see', kind: 'team', name: 'Imaging group', role: 'viewer', active: true }] };
  S.folders = { w_me: [{ id: 'f1', name: 'PhD', parent_id: null, created_at: T }, { id: 'f2', name: 'Rubidium experiment', parent_id: 'f1', created_at: T }, { id: 'f3', name: 'Coatings', parent_id: null, created_at: T }], w_lab: [], w_see: [] };
  S.files = { w_me: [file('b1', 'Double-pass AOM', tool, 'f2'), file('b2', 'Saturated absorption', tool, 'f2'), file('b3', 'AR 780 nm', tool === 'jekfilm' ? 'jekcad' : 'jekfilm', 'f2'), file('b4', 'Cage.stl', 'file', 'f2')], w_lab: [file('b5', 'Shared one', tool, null, 'w_lab')], w_see: [file('b6', 'To look at', tool, null, 'w_see')] };
  await page.route('http://localhost:8787/**', r => {
    const q = r.request(), u = new URL(q.url()), p = u.pathname, m = q.method(), headers = { 'Access-Control-Allow-Origin': q.headers().origin || '*', 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'Content-Type, If-Match', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE' };
    const send = (json, status = 200) => r.fulfill({ status, headers, json }), all = () => Object.values(S.files).flat();
    if (m === 'OPTIONS') return r.fulfill({ status: 204, headers });
    S.calls.push(m + ' ' + p);
    const bad = S.fail && S.fail(m, p);
    if (bad) return bad === 'offline' ? r.abort('internetdisconnected') : send({ error: bad }, bad.status);
    if (p === '/v1/me') return send(S.me);
    let x = /^\/v1\/workspaces\/(\w+)\/(folders|benches)$/.exec(p);
    if (x && m === 'POST') {
      const d = q.postDataJSON(), id = (x[2] === 'folders' ? 'fn' : 'n') + (++S.n);
      if (x[2] === 'folders') { const f = { id, parent_id: d.parent_id || null, name: d.name, created_at: T }; S.folders[x[1]].push(f); return send(f, 201); }
      S.posts.push(Object.assign({ ws: x[1] }, d)); const b = Object.assign(file(id, d.name, tool, d.folder_id || null, x[1]), { version: 1, content: d.content }); S.files[x[1]].push(b); return send(b, 201);
    }
    const role = x && S.me.workspaces.find(w => w.id === x[1]).role;
    if (x) return send(x[2] === 'folders' ? { folders: S.folders[x[1]] } : { benches: S.files[x[1]].map(b => Object.assign({}, b, { content: undefined })), role, active: true, usage: { bytes: 1, quota: 1e9 } });
    x = /^\/v1\/files\/(\w+)$/.exec(p); if (x) return r.fulfill({ status: 200, headers: Object.assign({ ETag: '"2"', 'Access-Control-Expose-Headers': 'ETag' }, headers), body: Buffer.alloc(84) });
    x = /^\/v1\/benches\/(\w+)(?:\/(\w+))?/.exec(p); const b = x && all().find(f => f.id === x[1]);
    if (!b) return send({});
    if (x[2] === 'fork') { const d = q.postDataJSON(), f = Object.assign(file('k' + (++S.n), d.name, tool, d.folder_id || null, d.workspace_id), { version: 1, content: b.content || content }); S.forks.push(d); S.files[d.workspace_id].push(f); return send(Object.assign({ forked_version: b.version }, f), 201); }
    if (x[2] === 'lease') return send({ held: true, version: b.version, name: b.name });
    if (x[2] === 'versions') return send({ versions: [] });
    if (x[2]) return send({ ok: true });
    if (m === 'PUT') { const d = q.postDataJSON(); b.version++; b.content = d.content; return send(b); }
    return send(Object.assign({}, b, { content: b.content || content }));
  });
  return S;
}
/* the window as it stands */
export const windowNow = page => page.evaluate(() => {
  const d = document.getElementById('folderWindow'), t = s => [...d.querySelectorAll(s)].map(n => n.textContent);
  return d && d.open ? { title: d.querySelector('h2').textContent, path: t('#fwPath button').join(' > '), rows: t('#fwList [role="option"] > .rt-fwnm'), tree: t('#fwTree .rt-fwnm'), said: d.querySelector('#fwSaid').hidden ? '' : d.querySelector('#fwSaid').textContent,
    name: (d.querySelector('#fwName') || {}).value, focus: document.activeElement.id || document.activeElement.getAttribute('role') || document.activeElement.tagName } : null;
});
/* opts: page (its path), tool, content (a document of its own), ready (in the page), link (its cloud link's id, in the page), ok(what, held, detail), shot(page, name) */
export async function checkFolderWindow(browser, base, { page: at, tool, content, ready, link, pick, ok, shot = async () => {} }) {
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 820 } }), p = await ctx.newPage(), errs = [], S = await folderCloud(p, tool, content);
  p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('the browser\u2019s own box: ' + d.message()); d.accept().catch(() => {}); });
  const now = () => windowNow(p), wait = ms => p.waitForTimeout(ms), press = id => p.evaluate(k => document.getElementById(k).click(), id), row = n => p.locator('#fwList [role="option"]', { hasText: n }).first();
  const listed = () => p.waitForFunction(() => { const l = document.getElementById('fwList'); return l && !/^Loading/.test(l.textContent); }, null, { timeout: 5000 }).catch(() => {});
  try {
    await p.goto(base + at); await p.waitForFunction(ready, null, { timeout: 60000 }); await wait(1200);
    await press('btnCloudSave'); await p.waitForSelector('#folderWindow[open]', { timeout: 4000 }); await listed(); let w = await now();
    ok('Save to cloud: the folder window, on My files, the name offered and ready to type over; the places as a tree, a team one may only look at greyed with why', w.title === 'Save to the cloud' && w.path === 'My files' && w.name && w.focus === 'fwName'
      && w.rows.join() === 'Coatings,PhD' && w.tree.join('|') === 'My files|Coatings|PhD|Levitation lab|Imaging groupYou can look, not save', JSON.stringify(w));
    await p.locator('#fwTree [role="treeitem"]', { hasText: 'Imaging group' }).click({ force: true }); const no = await now();
    await p.locator('#fwTree [role="treeitem"]', { hasText: 'Levitation lab' }).click(); await listed(); await wait(100); const lab = await now(); await p.click('#fwBack'); await wait(100);
    ok('The greyed team is not gone to; the other is, and says who will see it; Back comes back', no.path === 'My files' && /you can look, not save/.test(no.said) && lab.path === 'Levitation lab' && /Everyone in Levitation lab/.test(lab.said) && (await now()).path === 'My files', JSON.stringify([no, lab]));
    await row('PhD').click(); const one = await now(); await row('PhD').dblclick(); await wait(100); await row('Rubidium').dblclick(); await wait(100); w = await now();
    ok('A click selects a folder, a double-click opens it; the files in it are shown', one.path === 'My files' && w.path === 'My files > PhD > Rubidium experiment' && w.rows.join() === 'AR 780 nm,Cage.stl,Double-pass AOM,Saturated absorption', JSON.stringify([one, w]));
    await shot(p, 'save');
    await row('Saturated').click(); const took = await now(); await p.focus('#fwName'); await p.keyboard.press('Enter'); await wait(200); const asks = await now(); await p.keyboard.press('Escape'); await wait(50); const after = await now();
    ok('Pressing a file takes its name; saving under it asks, writes over nothing, and Escape goes back to the name', took.name === 'Saturated absorption' && /is in this folder already/.test(asks.said) && !S.posts.length && after && !after.said && after.focus === 'fwName', JSON.stringify([took, asks, after]));
    await p.click('#fwNewFolder'); await p.keyboard.press('Escape'); const kept = S.folders.w_me.length; await p.click('#fwNewFolder'); await p.keyboard.type('Third beam'); await p.keyboard.press('Enter'); await wait(300); w = await now();
    ok('New folder: named in place, Escape makes none, Return makes it here and goes into it', kept === 3 && S.folders.w_me.at(-1).parent_id === 'f2' && w.path === 'My files > PhD > Rubidium experiment > Third beam' && w.focus === 'fwName', JSON.stringify([kept, w]));
    const seen = new Set(); for (let i = 0; i < 25; i++) { await p.keyboard.press('Tab'); seen.add((await now()).focus); }
    ok('Tab goes round the window and does not leave it', !seen.has('BODY') && ['fwName', 'fwGo', 'fwCancel', 'fwClose', 'fwBack', 'fwUp', 'fwNewFolder', 'treeitem'].every(x => seen.has(x)), [...seen].join());
    await p.fill('#fwName', 'Third beam bench'); S.fail = (m, u) => m === 'POST' && /benches$/.test(u) && 'offline'; await p.click('#fwGo'); await wait(300); const off = await now();
    S.fail = (m, u) => m === 'POST' && /benches$/.test(u) && { status: 413, code: 'quota', message: 'This workspace has used its 1 GB of cloud storage.' }; await p.click('#fwGo'); await wait(300); const full = await now();
    S.fail = (m, u) => m === 'POST' && /benches$/.test(u) && { status: 401, code: 'signed_out', message: 'Sign in' }; await p.click('#fwGo'); await wait(300); const out = await now(); S.fail = null;
    ok('No connection, storage full and signed out are said in the window, the name kept', /cannot be reached/.test(off.said) && /storage is full/.test(full.said) && /signed out/.test(out.said) && [off, full, out].every(x => x.name === 'Third beam bench') && !S.posts.length, JSON.stringify([off.said, full.said, out.said]));
    await p.focus('#fwName'); await p.keyboard.press('Enter'); await p.waitForFunction(() => !document.getElementById('folderWindow'), null, { timeout: 4000 }).catch(() => {}); await wait(200);
    const id = await p.evaluate(link);
    ok('Return saves it there: the name, the folder, and the document linked to it', S.posts.length === 1 && S.posts[0].name === 'Third beam bench' && S.posts[0].ws === 'w_me' && S.posts[0].folder_id === S.folders.w_me.at(-1).id && /^n/.test(id || ''), JSON.stringify([S.posts.map(x => [x.name, x.folder_id]), id]));
    await checkMore({ p, S, ok, now, wait, press, row, listed, link, shot, id, pick });
    ok('The folder window raised no error', !errs.length, errs.join(' | '));
  } catch (e) { ok('The folder window\u2019s checks ran to the end', false, e.message.split('\n')[0] + ' ' + JSON.stringify(await now().catch(() => null))); }
  await ctx.close();
}
async function checkMore({ p, S, ok, now, wait, press, row, listed, link, shot, id, pick }) {
  const path = 'My files > PhD > Rubidium experiment > Third beam';
  if (await p.evaluate(() => !!document.getElementById('btnCloudFork'))) {
    await press('btnCloudFork'); await p.waitForSelector('#folderWindow[open]'); await listed(); await wait(200); const w = await now(), at = S.folders.w_me.at(-1).id;
    await p.fill('#fwName', 'Third beam, a copy'); await p.keyboard.press('Enter'); await p.waitForFunction(() => !document.getElementById('folderWindow'), null, { timeout: 4000 }).catch(() => {}); await wait(300);
    const now2 = await p.evaluate(link);
    ok('Make a copy: the same window, on the original\u2019s folder; the page carries on in the copy', w.title === 'Make a copy' && w.path === path && S.forks.length === 1 && S.forks[0].name === 'Third beam, a copy' && S.forks[0].folder_id === at && /^k/.test(now2 || '') && now2 !== id, JSON.stringify([w, S.forks, now2]));
  }
  // a file read in (io/my-files.js pickCloudFile): its kinds alone, or one from this computer, kept in the folder shown or not
  if (pick) {
    const keep = () => p.evaluate(() => { const k = document.getElementById('filePickKeep'); return [k.checked, k.disabled, !!k.offsetParent].join(); }), open = async () => { await press(pick); await p.waitForSelector('#folderWindow[open]'); await listed(); await wait(300); };
    await open(); await p.click('#fwUp'); await wait(150); const w = await now(), before = await keep(); await row('Cage.stl').click(); const on = await keep(); await shot(p, 'pick');
    await p.locator('#fwTree [role="treeitem"]', { hasText: 'Imaging group' }).click(); await listed(); await wait(150); const see = await keep(), sent = () => S.calls.filter(c => c === 'POST /v1/workspaces/w_me/files').length;
    await p.click('#fwBack'); await wait(150); const back = await keep(), choose = p.waitForEvent('filechooser'); await p.click('#filePickLocal'); await (await choose).setFiles({ name: 'Mine.stl', mimeType: 'model/stl', buffer: Buffer.alloc(84) });
    await p.waitForFunction(() => !document.getElementById('folderWindow'), null, { timeout: 4000 }).catch(() => {}); await wait(300);
    ok('A file to read in: its kinds alone; “Keep it in this folder too” is for one from this computer, gone while one in the folder is chosen and off where one may not save', w.rows.join() === 'Third beam,Cage.stl' && before === 'true,false,true' && /false$/.test(on) && see === 'false,true,true' && back === before && sent() === 1 && !(await now()), JSON.stringify([w, before, on, see, back, sent()]));
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  }
  await press('btnOpenFiles'); await p.waitForSelector('#folderWindow[open]'); await listed(); await wait(200); const w = await now(); await p.click('#fwUp'); await wait(200); const up = await now();
  ok('Open from Files: on the document\u2019s own folder, this app\u2019s kinds alone', w.title === 'Open from Files' && w.path === path && up.rows.join() === 'Third beam,Double-pass AOM,Saturated absorption', JSON.stringify([w, up]));
  await shot(p, 'open');
  await p.fill('#fwSearch', 'shared'); const none = await now(); await p.fill('#fwSearch', 'double'); const found = await now(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
  await p.waitForFunction(() => !document.getElementById('folderWindow'), null, { timeout: 4000 }).catch(() => {}); await wait(1500); const then = await p.evaluate(link);
  ok('A search looks through every folder; Return opens the file as its link does', !none.rows.length && found.rows.length === 1 && /^Double-pass AOM/.test(found.rows[0]) && then === 'b1', JSON.stringify([none.rows, found.rows, then]));
  await p.setViewportSize({ width: 390, height: 800 }); await press('btnOpenFiles'); await p.waitForSelector('#folderWindow[open]'); await listed(); await wait(200);
  const full = await p.evaluate(() => { const r = document.getElementById('folderWindow').getBoundingClientRect(); return [r.width, r.height, document.getElementById('folderWindow').scrollWidth]; });
  await shot(p, 'open-phone'); await row('Saturated').click(); await p.waitForFunction(() => !document.getElementById('folderWindow'), null, { timeout: 4000 }).catch(() => {}); await wait(1500);
  ok('On a phone it fills the screen, and one tap opens', full.join() === '390,800,390' && await p.evaluate(link) === 'b2', full.join());
}
/* what each app is asked with */
export const FW_APPS = {
  jekray: { page: '/jek/tools/jekray.html', pick: 'btnImportCloud', tool: 'jekray', content: JSON.stringify({ format: 'jekray', version: 1, name: 'Double-pass AOM', elements: [], fibres: [] }), ready: () => !!(window.JEKray && window.JEKray.load), link: () => (JSON.parse(localStorage.getItem('jek-raytracer-session-v1') || '{}').cloudLink || {}).id },
  jekfilm: { page: '/jek/tools/jekfilm.html', tool: 'jekfilm', content: JSON.stringify({ format: 'jekfilm', version: 1, name: 'Double-pass AOM', spec: { target: 'ar', sub: { glass: 'Fused silica' }, lo: 1000, hi: 1120, design: 1064 }, layers: [{ n: 1.38, d: 190 }] }), ready: () => !!window.JEKfilm, link: () => (window.JEKfilm.link() || {}).id },
  jekion: { page: '/jek/tools/jekion.html', tool: 'jekion', content: JSON.stringify({ format: 'jekion', version: 1, name: 'Double-pass AOM', electrodes: [], ions: [], detectors: [] }), ready: () => !!window.JEKion, link: () => (window.JEKion.cloud.link() || {}).id },
  jekcad: { page: '/jek/tools/jekcad.html', pick: 'btnImportStep', tool: 'jekcad', content: JSON.stringify({ format: 'jekcad', version: 1, name: 'Double-pass AOM', features: [] }), ready: () => !!(window.JEKcad && window.JEKcad.view.ready), link: () => (JSON.parse(localStorage.getItem('jek-cad-session-v1') || '{}').cloudLink || {}).id },
};
