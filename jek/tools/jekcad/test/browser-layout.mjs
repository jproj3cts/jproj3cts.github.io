import { mockAccount } from '../../shared/test/cloud.mjs';
import { newDoc, newFeature } from '../src/core/doc.js';
import { rectSketch } from './node/helpers.mjs';
/* How the page is laid out and what it says: the bars that hold still, the panels that keep their buttons in sight and are
   dragged, the hint line, what is marked signed out, the example, the document's name, and the view after Finish. Driven
   with the mouse, at the sizes of small windows too. Called by browser.mjs with its own browser, base address and ok. */
const near = (a, b, t = 1) => Math.abs(a - b) <= t;
const block = (w, h, t) => { const d = newDoc(), s = rectSketch(d, w, h); s.hide = true; d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], depth: String(t), op: 'new' })); return d; };

export async function checkLayout(b, base, ok, shot) {
  const open = async (w, h, q = '?test', who) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, acceptDownloads: true }), p = await ctx.newPage(), errs = [];
    p.on('pageerror', e => errs.push(e.message));
    if (who) await p.route('http://localhost:8787/**', r => { const req = r.request(), me = new URL(req.url()).pathname === '/v1/me', headers = { 'Access-Control-Allow-Origin': req.headers().origin || '*', 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'Content-Type, If-Match' }; if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers }); if (me && who === 'out') return r.fulfill({ status: 401, headers, json: { error: { code: 'signed_out', message: 'Sign in' } } }); if (!me) return r.fulfill({ status: 200, headers, json: {} }); const m = mockAccount(); Object.assign(m.workspaces[0], { active: false, plan: null }); return r.fulfill({ status: 200, headers, json: m }); });
    await p.goto(base + '/jek/tools/jekcad.html' + q);
    await p.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 });
    if (who) await p.waitForTimeout(700);
    const J = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
    const settle = async () => { await wait(250); await p.waitForFunction(() => window.JEKcad.regenIdle() && !window.JEKcad.app.busy && !window.JEKcad.view.anim, null, { timeout: 30000 }).catch(() => {}); await wait(100); };
    const rect = s => J(k => { const e = document.querySelector(k); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; }, s);
    const at = async w => { const r = await J(async q2 => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.project(q2); }, w), o = await p.locator('#over').boundingBox(); return [o.x + r[0], o.y + r[1]]; };
    const load = async d => { await J(t => window.JEKcad.load(JSON.parse(t)), JSON.stringify(d)); await settle(); };
    const dragTo = async (sel, x, y) => { const r = await rect(sel); await p.mouse.move(r.x + 14, r.y + 14); await p.mouse.down(); await p.mouse.move((r.x + x) / 2 + 14, (r.y + y) / 2 + 14, { steps: 3 }); await p.mouse.move(x + 14, y + 14, { steps: 4 }); await p.mouse.up(); await wait(80); };
    return { p, J, wait, settle, rect, at, load, dragTo, errs, close: () => ctx.close() };
  };
  const section = async (name, fn) => { let c = null; try { await fn(async (...a) => (c = await open(...a))); if (c && c.errs.length) ok(name + ': no errors on the page', false, c.errs.join(' | ')); } catch (err) { ok(name, false, err.message.split('\n').slice(0, 3).join(' ')); } if (c) await c.close(); };
  const zDir = p => p.evaluate(() => { const [x, y, z, w] = window.JEKcad.view.q; return [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]; });
  let r;

  /* ---------- the bars ---------- */
  for (const [w, h] of [[1024, 612], [1280, 700], [1366, 768]]) await section('The bars at ' + w, async go => {
    const c = await go(w, h), one = await c.rect('#featureBar'), sel = await c.rect('#selFilter');
    if (w > 1100) ok('At ' + w + ' the feature bar is one row, its Select list in it', one.h < 48 && sel.r <= w, JSON.stringify([one, sel]));
    await c.p.dblclick('.cad-frow-p[data-plane="top"] .nm'); await c.settle(); r = [];
    for (const t of ['select', 'line', 'rect', 'polygon', 'fillet', 'chamfer', 'text', 'dim', 'trim', 'mirror']) { await c.J(k => window.JEKcad.setTool(k), t); await c.wait(30); r.push([t, ...await Promise.all(['#sketchBar', '#sketchOk', '#sketchCancel', '#stage'].map(c.rect))].map(x => (typeof x === 'string' ? x : [x.x, x.y, x.w, x.h].map(Math.round).join()))); }
    ok('At ' + w + ' the sketch bar, Finish, Cancel and the view stay where they are whatever tool is in hand, Finish at the right', new Set(r.map(x => x.slice(1).join('|'))).size === 1 && w - (await c.rect('#sketchOk')).r < 30, JSON.stringify(r));
    await c.J(() => window.JEKcad.setTool('polygon')); const opt = await c.rect('[data-skopt="polySides"]'), over = await c.J(() => [...document.querySelectorAll('#sketchBar button')].filter(x => x.offsetWidth).filter(x => { const q = x.getBoundingClientRect(), e = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); return !(e && x.contains(e)); }).map(x => x.title));
    ok('At ' + w + ' a tool’s own size is on the bar, and no button lies under another', opt && opt.r <= w && opt.w > 40 && !over.length, JSON.stringify([opt, over]));
    r = await c.J(() => ({ text: ['point', 'text'].every(t => document.querySelector('#sketchBar [data-sktool="' + t + '"]')), cons: [...document.querySelectorAll('.cad-con')].map(e => [e.dataset.con, !!e.querySelector('svg.ic path') && e.querySelector('path').getAttribute('d').length > 5, e.title.length > 3, Math.round(e.offsetWidth), Math.round(e.offsetHeight), e.innerText.trim()]) }));
    ok('At ' + w + ' Text has a button of its own, and each constraint is a picture with its name in its tip' + (w > 1335 ? ', and beside it' : ''), r.text && r.cons.length === 13 && r.cons.every(x => x[1] && x[2] && x[3] >= 28 && x[4] >= 26 && (w > 1335 ? x[5].length > 2 : x[5] === '')), JSON.stringify(r));
    if (shot) await shot(c.p, 'layout-sketch-' + w);
  });

  /* ---------- a feature's panel in a small window ---------- */
  await section('A panel in a small window', async go => {
    const c = await go(1024, 612); await c.load(block(60, 40, 10));
    await c.J(() => window.JEKcad.openFeature('hole')); await c.settle();
    await c.J(() => { const f = window.JEKcad.app.editing.f; f.kind = 'cbore'; f.end = 'blind'; }); await c.J(() => window.JEKcad.fieldPick({ kind: 'none' })); await c.p.selectOption('#fd-kind', 'cbore'); await c.settle();
    r = [await c.rect('#stage'), await c.rect('.cad-fhead'), await c.rect('#featureOk'), await c.J(() => { const e = document.querySelector('#featureDialog .cad-fbody'); return [e.scrollHeight, e.clientHeight, getComputedStyle(e).overflowY]; })];
    const seen = (s, x) => x.y >= s.y && x.b <= s.b;
    ok('In a view of 1024 by 612 the head and OK of a long panel are in sight, and only its middle scrolls (CB-167)', seen(r[0], r[1]) && seen(r[0], r[2]) && r[3][0] > r[3][1] && r[3][2] === 'auto', JSON.stringify(r));
    await c.p.hover('#featureDialog .cad-fbody'); await c.p.mouse.wheel(0, 2000); await c.wait(150); const down = await c.J(() => document.querySelector('.cad-fbody').scrollTop); await c.p.click('#fd-flip'); await c.wait(200);
    r = [down, await c.J(() => document.querySelector('.cad-fbody').scrollTop), await c.rect('#featureOk')];
    ok('It stays as far down as it was when a setting is changed', r[0] > 0 && near(r[1], r[0], 3) && r[2].b < 612, JSON.stringify(r));
    // dragged by its head
    await c.p.click('#featureCancel'); await c.settle(); await c.J(() => window.JEKcad.openFeature('fillet')); await c.settle();
    await c.dragTo('#featureDialog', 660, 190); r = [await c.rect('#featureDialog')]; await c.J(() => window.JEKcad.closeDialog()); await c.settle(); await c.J(() => window.JEKcad.openFeature('chamfer')); await c.settle(); r.push(await c.rect('#featureDialog'));
    ok('A panel is dragged by its head, and the next one opens where it was put', near(r[0].x, 660, 3) && near(r[0].y, 190, 3) && near(r[1].x, r[0].x, 2) && near(r[1].y, r[0].y, 2), JSON.stringify(r));
    if (shot) await shot(c.p, 'layout-panel-put');
    await c.dragTo('#featureDialog', 1500, 1200); r = [await c.rect('#featureDialog'), await c.rect('#stage')]; await c.p.setViewportSize({ width: 860, height: 560 }); await c.wait(250); r.push(await c.rect('#featureDialog'), await c.rect('#stage'), await c.rect('#featureOk'));
    ok('It is never lost off the view, nor when the window is made smaller', r[0].r <= r[1].r && r[0].b <= r[1].b && r[2].r <= r[3].r && r[2].b <= r[3].b && r[4].b <= r[3].b, JSON.stringify(r));
  });
  await section('The part beside the panel', async go => {
    const c = await go(1024, 612); await c.load(block(60, 40, 10)); await c.J(() => window.JEKcad.viewFrom('iso')); await c.settle();
    const box = () => c.J(() => { const K = window.JEKcad, o = document.getElementById('over').getBoundingClientRect(), ps = [...K.view.parts.values()].flatMap(q => { const b2 = q.userData.p.bbox; return [0, 1, 2, 3, 4, 5, 6, 7].map(k => K.project([b2[k & 1][0], b2[k >> 1 & 1][1], b2[k >> 2][2]])); }); return [Math.min(...ps.map(q => q[0])) + o.x, Math.max(...ps.map(q => q[0])) + o.x]; });
    const was = await box(); await c.J(() => window.JEKcad.openFeature('fillet')); await c.settle(); const p = await c.rect('#featureDialog'), now = await box();
    ok('A part a panel would lie over is moved clear of it as the panel opens, and stays in the view (CB-132)', was[0] < p.r && now[0] >= p.r && now[1] <= 1024, JSON.stringify([was, now, p]));
    await c.p.keyboard.press('Escape'); await c.settle(); await c.J(() => { const v = window.JEKcad.view; v.hh = 5; v.target = [0, 0, 10]; v.dirty = true; }); await c.wait(150); const z = await c.J(() => [window.JEKcad.view.hh, ...window.JEKcad.view.target]); await c.J(() => window.JEKcad.openFeature('fillet')); await c.settle();
    ok('A part looked at from close to is left as it is', JSON.stringify(await c.J(() => [window.JEKcad.view.hh, ...window.JEKcad.view.target])) === JSON.stringify(z), JSON.stringify(z));
  });

  /* ---------- the hint line ---------- */
  await section('The hint line', async go => {
    const c = await go(1024, 612, ''), s0 = await c.rect('#stage'), hb = await c.rect('#hint');
    ok('The hint line starts shown, on a line of its own under the view, over nothing drawn in it (CB-132)', hb && hb.h > 10 && hb.y >= s0.b - 1 && hb.b <= 612, JSON.stringify([s0, hb]));
    await c.p.click('#hintClose'); await c.wait(100); r = [await c.rect('#hint'), await c.rect('#stage'), await c.J(() => document.getElementById('toast').textContent)];
    ok('Its × closes it, gives the view its room, and says where to find it', r[0].h === 0 && r[1].h > s0.h && /View › Hint line/.test(r[2]), JSON.stringify(r));
    await c.p.reload(); await c.p.waitForFunction(() => window.JEKcad && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 }); await c.wait(200); r = [(await c.rect('#hint')).h];
    await c.p.dblclick('.cad-frow-p[data-plane="top"] .nm'); await c.settle(); r.push((await c.rect('#hint')).h);
    await c.p.keyboard.press('c'); const m = await c.at([0, 0, 0]); await c.p.mouse.click(m[0] + 40, m[1] + 30); await c.p.mouse.move(m[0] + 80, m[1] + 50); await c.wait(100); const st = await c.rect('#stage'), h1 = await c.rect('#hint'); r.push(h1.h, st.b - h1.b); if (shot) await shot(c.p, 'layout-hint-step');
    await c.p.keyboard.press('Escape'); await c.wait(100); r.push((await c.rect('#hint')).h);
    ok('It stays closed in this browser; a tool part-way still says its next step, and only then', r[0] === 0 && r[1] === 0 && r[2] > 10 && r[3] > 0 && r[4] === 0, JSON.stringify(r));
    await c.p.click('#btnViewMenu'); await c.p.click('#btnHint'); await c.wait(100); r = [(await c.rect('#hint')).h, await c.J(() => localStorage.getItem('jekcad-hint'))];
    ok('View › Hint line brings it back', r[0] > 10 && r[1] === null, JSON.stringify(r));
  });

  /* ---------- signed out ---------- */
  await section('Signed out', async go => {
    const c = await go(1280, 700, '', 'out');
    r = await c.J(() => { const q = s => document.querySelector(s), sk = q('[data-feature="sketch"]'), vis = e => !!e && !e.hidden && e.offsetHeight > 0; return { line: vis(q('#acctLine')) && q('#acctLine').innerText, go: vis(q('#acctLineGo')), sketch: sk.title, mark: getComputedStyle(sk, '::after').content !== 'none', others: [...document.querySelectorAll('[data-feature]')].map(e => /^Needs a free account/.test(e.title) && (e === sk || getComputedStyle(e, '::after').content === 'none')), empty: q('.cad-empty').innerText, ex: vis(q('#emptyExample')), row: q('#featureBar').offsetHeight }; });
    if (shot) await shot(c.p, 'layout-out');
    ok('Signed out, what needs an account says so before it is clicked: a line under the bar, a mark at Sketch, each button’s tip and the empty page (CB-10)', /needs a free account/.test(r.line || '') && r.go && /^Needs a free account/.test(r.sketch) && r.mark && r.others.every(Boolean) && /needs a free account/.test(r.empty) && r.ex && r.row < 48, JSON.stringify(r));
    await c.p.click('#acctLineGo'); r = [await c.J(() => document.getElementById('cadSignIn').open)]; await c.p.click('#cadSignIn button:has-text("Not now")');
    // the example: opened, turned, measured and sectioned with no account
    await c.p.click('#emptyExample'); await c.settle(); r.push(await c.J(() => [window.JEKcad.app.file.name, window.JEKcad.app.result.parts.length, !!document.querySelector('dialog[open]')]));
    const z0 = await zDir(c.p); await c.p.mouse.move(800, 600); await c.p.mouse.down({ button: 'right' }); await c.p.mouse.move(870, 560, { steps: 4 }); await c.p.mouse.up({ button: 'right' }); const z1 = await zDir(c.p);
    await c.J(() => { const K = window.JEKcad; K.selectPick({ part: K.app.result.parts[0].id, kind: 'face', index: 0 }); }); await c.wait(500); r.push(await c.J(() => !document.getElementById('measure').hidden));
    await c.p.click('#btnViewMenu'); await c.p.click('#btnSection'); await c.wait(300); r.push(await c.J(() => !!window.JEKcad.view.section && !document.querySelector('dialog[open]')), z0.some((v, i) => Math.abs(v - z1[i]) > 0.05));
    if (shot) await shot(c.p, 'layout-example');
    ok('Sign in is a click away, and the example opens, turns, measures and sections signed out', r[0] && r[1][0] === 'Lens mount plate' && r[1][1] > 0 && !r[1][2] && r[2] && r[3] && r[4], JSON.stringify(r));
  });
  await section('Signed in, and with no accounts', async go => {
    const c = await go(1280, 700, '', 'free'), look = () => ({ line: document.getElementById('acctLine').hidden, sketch: document.querySelector('[data-feature="sketch"]').title, empty: document.querySelector('.cad-empty').innerText });
    r = [await c.J(look)]; await c.close(); const d = await go(1280, 700); r.push(await d.J(look));
    ok('Signed in, or where there are no accounts, nothing is marked', r.every(x => x.line && !/account/.test(x.sketch + x.empty) && /Start with Sketch/.test(x.empty)), JSON.stringify(r));
    // the example asks first when something would go
    await d.load(block(20, 20, 5)); await d.p.click('#btnFile'); await d.p.click('#btnExample'); await d.wait(200); r = [await d.J(() => (document.querySelector('#askDialog h2') || {}).textContent)]; await d.p.click('#askNo'); await d.wait(300); r.push(await d.J(() => window.JEKcad.app.result.parts[0].bbox[1][0]));
    await d.p.click('#btnFile'); await d.p.click('#btnExample'); await d.wait(150); await d.p.click('#askGo'); await d.settle(); r.push(await d.J(() => window.JEKcad.app.file.name));
    ok('Open an example asks before it takes the place of work not saved', /example/.test(r[0] || '') && near(r[1], 20, 0.01) && r[2] === 'Lens mount plate', JSON.stringify(r));
  });

  /* ---------- the document's name ---------- */
  await section('The document’s name', async go => {
    const c = await go(1280, 700), names = () => c.J(() => [document.getElementById('docName').value, document.title, document.querySelector('#tabBar [data-tab]').innerText.trim(), window.JEKcad.app.file.name]);
    r = await names(); ok('A new document is Untitled, and its tab Part Studio 1 (CB-30)', r[0] === 'Untitled' && r[1] === 'Untitled | JEKcad' && /^Part Studio 1/.test(r[2]), JSON.stringify(r));
    await c.J(() => window.JEKcad.addTab('assembly')); await c.settle(); r = [await c.J(() => document.getElementById('docName').value)]; await c.J(() => window.JEKcad.switchTab(window.JEKcad.app.file.tabs[0].id)); await c.settle();
    const saves = []; c.p.on('download', x => saves.push(x.suggestedFilename()));
    await c.p.keyboard.press('Control+s'); await c.wait(200); await c.p.keyboard.press('Control+s'); await c.wait(100); r.push(await c.J(() => [document.querySelectorAll('#nameDialog').length, document.getElementById('nameBox').value])); if (shot) await shot(c.p, 'layout-name');
    await c.p.keyboard.type('Bracket'); await c.p.keyboard.press('Enter'); await c.wait(400); r.push(saves.slice(), await names()); await c.p.keyboard.press('Control+s'); await c.wait(400); r.push(saves.slice(), await c.J(() => !!document.getElementById('nameDialog')));
    ok('The first save asks for a name once, with one offered, and the file takes it; the next does not ask (CB-81)', r[0] === 'Untitled' && r[1][0] === 1 && r[1][1].length > 3 && r[1][1] !== 'Untitled' && r[2].join() === 'Bracket.jekcad' && r[3][0] === 'Bracket' && r[3][1] === 'Bracket | JEKcad' && r[4].length === 2 && !r[5], JSON.stringify(r));
    await c.J(() => window.JEKcad.undo()); await c.settle(); r = [(await names())[3]]; await c.J(() => window.JEKcad.redo()); await c.settle();
    await c.p.click('#docName'); await c.p.keyboard.press('Control+a'); await c.p.keyboard.type('Clamp'); await c.p.keyboard.press('Enter'); await c.settle(); r.push(...await names()); await c.J(() => window.JEKcad.undo()); await c.settle(); r.push((await names())[0]);
    ok('An undo does not take a first name away; the name is changed at the top, leaves the tab’s alone, and that is a step to undo', r[0] === 'Bracket' && r[1] === 'Clamp' && r[2] === 'Clamp | JEKcad' && /^Part Studio 1/.test(r[3]) && r[5] === 'Bracket', JSON.stringify(r));
    // an old file, called after its tab, keeps its name and is saved without a question
    const old = { format: 'jekcad', version: 1, name: 'Part Studio 1', units: 'mm', variables: [], features: block(10, 10, 5).features }; await c.load(old); saves.length = 0; await c.p.keyboard.press('Control+s'); await c.wait(400);
    r = [await names(), saves.slice(), await c.J(() => !!document.getElementById('nameDialog'))]; const [dl] = await Promise.all([c.p.waitForEvent('download', { timeout: 20000 }).catch(() => null), c.J(() => window.JEKcad.exportParts('step', [window.JEKcad.app.result.parts[0].id]))]); r.push(dl && dl.suggestedFilename());
    ok('A document saved before as Part Studio 1 keeps that name and is not asked about; a part of it exports as the document and the part', r[0][3] === 'Part Studio 1' && r[1].join() === 'Part Studio 1.jekcad' && !r[2] && r[3] === 'Part Studio 1 - Part 1.step', JSON.stringify(r));
  });

  /* ---------- the view after Finish ---------- */
  await section('The view after Finish', async go => {
    const c = await go(1280, 700), stand = () => c.J(() => { const v = window.JEKcad.view; return [...v.q, ...v.target, v.hh].map(x => +x.toFixed(4)).join(); });
    const draw = async () => { await c.p.keyboard.press('r'); const m = await c.at([0, 0, 0]); await c.p.mouse.click(m[0] + 3, m[1] - 3); await c.p.mouse.move(m[0] + 70, m[1] - 60, { steps: 3 }); await c.p.mouse.click(m[0] + 90, m[1] - 70); await c.wait(120); await c.p.keyboard.press('Escape'); };
    await c.J(() => window.JEKcad.viewFrom('top')); await c.settle(); await c.p.dblclick('.cad-frow-p[data-plane="top"] .nm'); await c.settle(); await draw(); await c.p.click('#sketchOk'); await c.settle(); r = await zDir(c.p);
    ok('The first sketch, begun from the Top view, ends in a view that shows depth (CB-3)', r.every(v => Math.abs(v) > 0.3), JSON.stringify(r));
    await c.load(block(40, 30, 20)); await c.J(() => window.JEKcad.viewFrom('iso')); await c.settle(); await c.p.mouse.move(900, 500); await c.p.mouse.wheel(0, 240); await c.wait(200);
    const was = await stand(); await c.p.dblclick('.cad-frow-p[data-plane="top"] .nm'); await c.settle(); await draw(); const inside = await stand(); await c.p.click('#sketchOk'); await c.settle(); const after = await stand();
    ok('Finish puts the view back as it was before the sketch (CB-157)', inside !== was && after === was, JSON.stringify([was, inside, after]));
    await c.p.dblclick('.cad-frow-f[data-i="2"]'); await c.settle(); await c.p.mouse.move(900, 560); await c.p.mouse.down({ button: 'right' }); await c.p.mouse.move(980, 500, { steps: 4 }); await c.p.mouse.up({ button: 'right' }); await c.wait(150); const turned = await stand(); await c.p.click('#sketchOk'); await c.settle(); r = await stand();
    ok('A view turned by hand while sketching is left as it was turned', r === turned && r !== was, JSON.stringify([turned, r]));
  });

  /* ---------- the words that stay ---------- */
  await section('The words explained', async go => {
    const c = await go(1280, 700); await c.load(block(40, 30, 20)); await c.J(() => window.JEKcad.editFeature(1)); await c.settle();
    r = [await c.J(() => { const s = document.getElementById('fd-end'), w = document.getElementById(s.getAttribute('aria-describedby') || '-'); return [s.selectedOptions[0].text, w && w.offsetHeight > 0 && w.textContent]; })]; await c.p.selectOption('#fd-end', 'through'); await c.wait(150); r.push(await c.J(() => document.getElementById('fw-end').textContent)); await c.p.selectOption('#fd-end', 'blind'); await c.wait(150);
    ok('Blind stays, with what it does under the list, as each end has', r[0][0] === 'Blind' && /depth you type/.test(r[0][1] || '') && /through/.test(r[1]), JSON.stringify(r));
    const tip = () => c.J(() => { const t = document.querySelector('.cad-tip'), q = t && t.getBoundingClientRect(); return t ? [t.textContent, q.left >= 0 && q.right <= innerWidth && q.bottom <= innerHeight] : null; });
    await c.p.hover('label[for="fd-draft"]'); await c.wait(500); r = [await tip()]; await c.p.mouse.move(900, 600); await c.wait(60); r.push(await tip()); await c.p.focus('#fd-depth'); await c.p.keyboard.press('Tab'); await c.wait(60); r.push(await tip()); await c.p.click('#featureCancel'); await c.settle(); r.push(await tip());
    ok('Draft angle is explained when pointed at and from the keyboard', /Leans the sides/.test((r[0] || [])[0]) && r[0][1] && !r[1] && /Leans/.test((r[2] || [])[0]) && !r[3], JSON.stringify(r));
    await c.p.click('.cad-frow-f[data-i="0"]', { button: 'right' }); await c.p.hover('.cad-rowmenu button:has-text("Suppress")'); await c.wait(500); r = [await tip()]; await c.p.hover('.cad-rowmenu button:has-text("Roll to here")'); await c.wait(500); r.push(await tip()); if (shot) await shot(c.p, 'layout-tip'); await c.p.keyboard.press('Escape'); await c.wait(80); r.push(await tip());
    await c.p.click('.cad-frow-f[data-i="0"]', { button: 'right' }); for (let i = 0; i < 12 && await c.J(() => document.activeElement.textContent !== 'Suppress'); i++) await c.p.keyboard.press('Tab'); r.push(await tip());
    ok('Suppress and Roll to here are explained when pointed at and from the keyboard', /out of the model/.test((r[0] || [])[0]) && /after this step/.test((r[1] || [])[0]) && r[1][1] && !r[2] && /out of the model/.test((r[3] || [])[0]), JSON.stringify(r));
  });
}
