import { readFileSync } from 'node:fs';
import { mockAccount } from '../../shared/test/cloud.mjs';
import { newDoc, newFeature } from '../src/core/doc.js';
import { rectSketch } from './node/helpers.mjs';
/* What is kept and what is said of it: a sketch or a panel left open, the dot at Save, File › New, the cloud's line, its
   fork, its picture and its newer versions, a copy opened from a link, and what is marked signed out (the CB numbers are
   the user simulator's ledger's, test/usersim/CAD-BUGS.md). On the page as people have it, not ?test, which keeps
   nothing, against a stand-in for the accounts API. Called by browser.mjs. */
const block = (w, h, t) => { const d = newDoc(), s = rectSketch(d, w, h); s.hide = true; d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], depth: String(t), op: 'new' })); return d; };
/* who: 'out', 'free' or 'pro'. The cloud keeps its benches as they are saved, a version each */
async function standIn(ctx, who) {
  const me = mockAccount(), C = { benches: new Map(), pics: [], n: 0 };
  if (who === 'free') Object.assign(me.workspaces[0], { active: false, plan: null });
  const head = b => ({ id: b.id, name: b.name, tool: 'jekcad', workspace_id: 'w_me', version: b.v.length, content: b.v[b.v.length - 1], updated_at: Date.now(), updated_by: { id: 'u1', name: 'Jo' } });
  C.put = (name, content) => { const b = { id: 'c' + (++C.n), name, v: [content] }; C.benches.set(b.id, b); return b; };
  await ctx.route('http://localhost:8787/**', r => {
    const q = r.request(), p = new URL(q.url()).pathname, m = q.method(), headers = { 'Access-Control-Allow-Origin': q.headers().origin || '*', 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'Content-Type, If-Match', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE' };
    const send = (json, status = 200) => r.fulfill({ status, headers, json });
    if (m === 'OPTIONS') return r.fulfill({ status: 204, headers });
    if (p === '/v1/me') return who === 'out' ? send({ error: { code: 'signed_out', message: 'Sign in' } }, 401) : send(me);
    if (p === '/v1/workspaces/w_me/benches' && m === 'POST') { const d = q.postDataJSON(); return send(head(C.put(d.name, d.content))); }
    const [, id, rest = ''] = /^\/v1\/benches\/(\w+)(?:\/(.*))?$/.exec(p) || [], b = C.benches.get(id);
    if (!b) return send({});
    if (rest === 'lease') return send({ ok: true, held: m === 'POST', version: b.v.length, name: b.name });
    if (rest === 'thumb') { C.pics.push([q.headers()['content-type'], q.postDataBuffer().toString('base64')]); return send({ ok: true }); }
    if (rest === 'fork') return send(head(C.put(q.postDataJSON().name, b.v[b.v.length - 1])));
    const v = /^versions\/(\d+)$/.exec(rest);
    if (v) return send(Object.assign(head(b), { version: +v[1], content: b.v[v[1] - 1] }));
    if (rest) return send({ versions: [] });
    if (m === 'PUT') { if (q.headers()['if-match'] !== '"' + b.v.length + '"') return send({ error: { message: 'saved elsewhere' } }, 409); const d = q.postDataJSON(); b.v.push(d.content); if (d.name) b.name = d.name; }
    return send(head(b));
  });
  return C;
}

export async function checkSaving(b, base, ok, shot) {
  const qe = [], URL0 = base + '/jek/tools/jekcad.html';
  const visit = async (who, hash = '') => {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 820 }, acceptDownloads: true }), C = await standIn(ctx, who), q = await ctx.newPage();
    q.on('pageerror', e => qe.push(e.message)); q.on('dialog', d => { qe.push('the browser’s own box: ' + d.type() + ' ' + d.message()); d.accept().catch(() => {}); });
    await q.addInitScript(() => { window.open = () => ({ focus() {} }); });
    const J = (f, a) => q.evaluate(f, a), wait = ms => q.waitForTimeout(ms);
    const ready = async () => { await q.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0 && window.JEKcad.regenIdle(), null, { timeout: 60000 }); await wait(400); };
    const settle = async () => { await wait(250); await q.waitForFunction(() => window.JEKcad.regenIdle() && !window.JEKcad.app.busy, null, { timeout: 30000 }); await wait(100); };
    const P = { ctx, C, q, J, wait, ready, settle,
      load: async (d, saved) => { await J(([t, s]) => { const K = window.JEKcad; K.load(JSON.parse(t)); if (s) K.app.unsaved = false; }, [JSON.stringify(d), saved]); await settle(); },
      file: async (d, name) => { const c = q.waitForEvent('filechooser'); await J(() => document.getElementById('btnOpen').click()); await (await c).setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(d)) }); await settle(); },
      reload: async () => { await q.reload(); await ready(); },
      go: id => J(k => document.getElementById(k).click(), id),
      said: () => J(() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.textContent : ''; }),
      text: s => J(k => { const e = document.querySelector(k); return e ? e.textContent : ''; }, s),
      dot: () => J(() => !document.getElementById('saveDot').hidden),
      asks: () => J(() => { const d = document.getElementById('askDialog'); return d && d.open ? d.textContent : ''; }),
      open: () => J(() => { const A = window.JEKcad.app, S = A.sketch, E = A.editing; return S && S.F ? [S.f.name, S.isNew, S.f.ents.filter(e => e.t === 'line').length, S.f.ents.length].join() : E ? [E.f.name, E.f.depth].join() : ''; }),
      kept: () => J(() => localStorage.getItem('jek-cad-open-v1')),
      click: async uv => { const s = await J(async u => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.toScreen(u); }, uv), o = await q.locator('#over').boundingBox(); await q.mouse.move(o.x + s[0], o.y + s[1], { steps: 3 }); await q.mouse.click(o.x + s[0], o.y + s[1]); await wait(80); },
      sketching: async () => { await q.waitForFunction(() => window.JEKcad.app.sketch && window.JEKcad.app.sketch.F && !window.JEKcad.view.anim, null, { timeout: 15000 }); await settle(); } };
    P.rect = async (a, c) => { await q.keyboard.press('r'); await P.click(a); await P.click(c); await q.keyboard.press('Escape'); await q.keyboard.press('s'); };
    P.draw = async () => { await q.click('[data-feature="sketch"]'); await q.click('.cad-frow-p[data-plane="top"]'); await P.sketching(); await P.rect([5, 5], [30, 20]); };
    await q.goto(URL0 + hash); await ready();
    return P;
  };
  let r;
  /* ---------- a sketch, or a panel, open as the page goes ---------- */
  {
    const P = await visit('free'), { q, J } = P;
    await P.draw(); const drawn = await P.open();
    await P.reload(); r = [drawn, await P.open(), await P.said()]; await shot(q, 'saving-sketch-back');
    ok('The very first sketch, not finished, is open again after a reload, and said to be (CB-120)', r[0] === 'Sketch 1,true,4,4' && r[1] === r[0] && /^Your work from today \d\d:\d\d is back, with “Sketch 1” open as you left it$/.test(r[2]), JSON.stringify(r));
    // (its own steps too, each on its own)
    { const n = () => J(() => window.JEKcad.app.sketch.f.ents.length); await P.rect([40, 5], [55, 20]); const two = await n(); await P.reload(); const back = await n(); await P.go('btnUndo'); await P.wait(200); const one = await n(); await P.go('btnRedo'); await P.wait(200);
      const redone = await n(); for (let i = 0; i < 9 && await n() > 4; i++) await P.go('btnUndo');
      ok('Undo after a reload takes back one step of the sketch, and Redo returns it (CB-185)', two === 8 && back === 8 && one === 4 && redone === 8 && await n() === 4, JSON.stringify([two, back, one, redone])); }
    await q.click('#sketchOk'); await P.settle(); await P.wait(900); const after = await P.kept(); await P.reload(); r = [after, await P.open(), await J(() => window.JEKcad.app.doc.features.length)];
    ok('Finished, it is in the document and no longer kept beside it (CB-120)', r[0] === null && r[1] === '' && r[2] === 1, JSON.stringify(r));
    await q.dblclick('.cad-frow-f[data-i="0"]'); await P.sketching(); await P.rect([40, 5], [50, 12]);
    await P.reload(); await P.sketching(); r = [await P.open()]; await q.keyboard.press('Control+z'); r.push(await P.open()); await q.keyboard.press('Control+y'); r.push(await P.open());
    await J(() => window.JEKcad.cancelSketch()); await P.settle(); r.push(await J(() => window.JEKcad.app.doc.features[0].ents.length)); await P.wait(900); r.push(await P.kept());
    ok('One opened to change comes back with what was changed: Undo is the sketch as it was opened, Cancel leaves the old one (CB-120)', r[0] === 'Sketch 1,false,8,8' && r[1] === 'Sketch 1,false,4,4' && r[2] === r[0] && r[3] === 4 && r[4] === null, JSON.stringify(r));
    await P.load(block(20, 10, 5)); await J(() => window.JEKcad.editFeature(1)); await P.settle(); await q.fill('#fd-depth', '33 mm'); await P.settle();
    await P.reload(); r = [await P.open(), await q.inputValue('#fd-depth'), await P.said()]; await q.click('#featureOk'); await P.settle(); r.push(await J(() => window.JEKcad.app.result.parts[0].volume));
    ok('A value typed in an open panel is there after a reload too, and OK takes it (CB-120)', r[0] === 'Extrude 1,33 mm' && r[1] === '33 mm' && /with “Extrude 1” open/.test(r[2]) && Math.abs(r[3] - 6600) < 1e-3, JSON.stringify(r));
    // File > New, and Open, over a sketch
    await P.load(newDoc(), true); await P.draw(); await P.go('btnNew'); await P.wait(200); r = [await P.asks()]; await q.click('#askNo'); await P.wait(150); r.push(await P.open());
    await P.go('btnNew'); await P.wait(200); await q.click('#askGo'); await P.settle(); r.push(await P.open(), await J(() => window.JEKcad.app.doc.features.length)); await J(() => window.JEKcad.undo()); await P.sketching(); r.push(await P.open());
    ok('New counts an open sketch as work, says it is not finished, and Undo opens it again (CB-120)', /“Sketch 1” is not finished/.test(r[0]) && r[1] === 'Sketch 1,true,4,4' && r[2] === '' && r[3] === 0 && r[4] === r[1], JSON.stringify(r));
    await J(() => window.JEKcad.finishSketch()); await P.settle();
    await q.dblclick('.cad-frow-f[data-i="0"]'); await P.sketching(); await P.rect([40, 5], [50, 12]); await P.file(block(20, 10, 5), 'b.jekcad'); r = [await P.open()];
    await P.go('btnSnaps'); await P.wait(200); await q.locator('#snapsList > div', { hasText: 'Before opening' }).first().locator('button').click(); await P.sketching(); r.push(await P.open(), await P.said());
    ok('Another document opened over a sketch: the one before, from Earlier versions, has it open again (CB-120)', r[0] === '' && r[1] === 'Sketch 1,false,8,8' && /with “Sketch 1” open as it was left/.test(r[2]), JSON.stringify(r));
    await J(() => window.JEKcad.cancelSketch()); await P.settle();
    ok('None of it raised an error, or the browser’s own box', !qe.length, qe.splice(0).join(' | '));
    // no room at all in the browser
    await P.load(newDoc(), true); await P.wait(1000);
    await J(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
    await P.draw(); await P.wait(1000); r = [await P.said(), await P.open()]; await q.click('#sketchOk'); await P.settle(); r.push(await J(() => window.JEKcad.app.doc.features.length));
    ok('A browser with no room: said once, and the sketch goes on and is finished as ever (CB-120)', /no room to keep “Sketch 1”/.test(r[0]) && r[1] === 'Sketch 1,true,4,4' && r[2] === 1 && !qe.length, JSON.stringify([r, qe]));
    qe.length = 0; await P.ctx.close();
  }
  /* ---------- the dot at Save, New, what is said ---------- */
  {
    const P = await visit('free'), { q, J } = P;
    await P.file(block(20, 10, 5), 'plate.jekcad'); r = [await P.dot()]; await P.reload(); r.push(await P.dot(), await P.said(), await P.text('#status'));
    ok('A file just opened has no dot, nor after a reload, which says the work is back (CB-121, CB-122)', !r[0] && !r[1] && /^Your work from today \d\d:\d\d is back$/.test(r[2]) && r[3] === 'In this browser only, not in the cloud', JSON.stringify(r));
    const tip = () => J(() => document.getElementById('btnSave').title), tip0 = await tip();
    await q.fill('#docName', 'Plate 2'); await q.locator('#docName').blur(); await P.wait(1000); r = [await P.dot(), await tip()]; await P.reload(); r.push(await P.dot(), await tip());
    ok('Changed, the dot is there, after a reload too, and Save’s tip says what it means (CB-121)', !/dot/.test(tip0) && r[0] && r[2] && /The dot: changed since/.test(r[1]) && r[3] === r[1], JSON.stringify([tip0, r]));
    const dl = q.waitForEvent('download'); await q.keyboard.press('Control+s'); await dl; await P.wait(200); r = [await P.dot(), await tip()];
    await P.go('btnNew'); await P.wait(400); r.push(await P.asks(), await J(() => window.JEKcad.app.doc.features.length), await P.dot(), await P.said()); await P.settle();
    ok('Saved, New does not ask to save it again, and says Undo brings it back (CB-124)', !r[0] && r[1] === tip0 && r[2] === '' && r[3] === 0 && !r[4] && /Undo brings the last one back/.test(r[5]), JSON.stringify(r));
    await J(() => window.JEKcad.undo()); await P.settle(); r = [await J(() => window.JEKcad.app.doc.features.length), await P.said()];
    ok('What said “Undo brings the last one back” goes once it has (CB-148)', r[0] === 2 && r[1] === '', JSON.stringify(r));
    await J(() => window.JEKcad.deleteFeature(1)); await P.settle(); r = [await P.said()]; await J(() => window.JEKcad.undo()); await P.settle(); r.push(await P.said());
    ok('So does “Deleted … Undo brings it back” (CB-148)', /^Deleted “Extrude 1”/.test(r[0]) && r[1] === '', JSON.stringify(r));
    r = await J(() => ['btnSnaps', 'btnCloudHist'].map(id => { const e = document.getElementById(id); return [e.textContent, e.querySelector('path').getAttribute('d')]; }));
    ok('Earlier versions and the cloud’s history are told apart by name and icon (CB-123)', /this browser/.test(r[0][0]) && /cloud/.test(r[1][0]) && r[0][1] !== r[1][1] && r[1][1].length > 10, JSON.stringify(r));
    ok('None of it raised an error, or the browser’s own box (2)', !qe.length, qe.splice(0).join(' | '));
    await P.ctx.close();
  }
  /* ---------- the cloud ---------- */
  {
    const P = await visit('pro'), { q, J, C } = P, plate = C.put('Plate', JSON.stringify(Object.assign(block(40, 40, 40), { name: 'Plate' })));
    const at = async h => { await J(x => { location.hash = x; }, '#cloud=' + h); await P.wait(300); await P.settle(); };
    await at(plate.id); await P.wait(300);
    // a picture made with the part chosen and pointed at
    await J(() => { const K = window.JEKcad, id = K.app.result.parts[0].id; K.app.sel = []; K.selectPick({ part: id, kind: 'part' }); }); await P.wait(200);
    await q.fill('#docName', 'Plate B'); await q.locator('#docName').blur(); await P.wait(100); const line = await P.text('#status');
    ok('Changed, the cloud’s line says it is saved shortly, not that it is saved (CB-125)', /^Not saved to the cloud yet: it is saved shortly/.test(line), line);
    C.pics.length = 0; await J(() => window.JEKcad.cloudPush({ checkpoint: true })); for (let i = 0; i < 40 && !C.pics.length; i++) await P.wait(100);
    const orange = s => J(async src => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] > d[k + 2] + 60) n++; return n; }, s);
    r = [C.pics.length, C.pics.length ? await orange('data:' + C.pics[0][0] + ';base64,' + C.pics[0][1]) : -1, await orange(await J(() => document.getElementById('view').toDataURL())), await J(() => window.JEKcad.app.sel.length), await P.text('#status')];
    ok('The cloud’s picture has none of the selection’s colour, and the view keeps it (CB-170)', r[0] > 0 && r[1] === 0 && r[2] > 1000 && r[3] === 1 && /^Saved to the cloud/.test(r[4]), JSON.stringify(r));
    // a newer version while a sketch is open
    const elsewhere = d => { plate.v.push(JSON.stringify(Object.assign(d, { name: 'Plate B' }))); return J(([id, version]) => { const c = new BroadcastChannel('jek-cloud'); c.postMessage({ page: 'other', id, version }); setTimeout(() => c.close(), 200); }, [plate.id, plate.v.length]); };
    const sizes = () => J(() => window.JEKcad.app.result.parts.map(p => Math.round(p.volume)).join());
    await P.draw(); await elsewhere(block(10, 10, 10)); await P.wait(1800); r = [await P.open(), await P.text('#status')];
    await at(plate.id); r.push(await P.open(), await P.said());
    ok('A newer version in the cloud does not take the place of an open sketch, nor does opening the document again (CB-120)', r[0] === 'Sketch 2,true,4,4' && /shown once you are done/.test(r[1]) && r[2] === r[0] && /“Sketch 2” not finished/.test(r[3]), JSON.stringify(r));
    await J(() => window.JEKcad.cancelSketch()); await q.waitForFunction(() => window.JEKcad.app.result.parts.length && Math.round(window.JEKcad.app.result.parts[0].volume) === 1000, null, { timeout: 8000 }).catch(() => {}); r = [await sizes()];
    await J(() => window.JEKcad.editFeature(1)); await P.settle(); await elsewhere(block(20, 10, 10)); await P.wait(1800); r.push(await P.open()); await J(() => window.JEKcad.closeDialog()); await q.waitForFunction(() => window.JEKcad.app.result.parts.length && Math.round(window.JEKcad.app.result.parts[0].volume) === 2000, null, { timeout: 8000 }).catch(() => {}); r.push(await sizes());
    ok('Closed, the newer one comes; an open panel holds it off too (CB-120)', r.join('|') === '1000|Extrude 1,10|2000', JSON.stringify(r));
    // a fork, named in the page's own dialog
    await q.click('#btnFile'); await q.click('#btnCloudFork'); await P.wait(200); r = [await J(() => [!!document.getElementById('cloudForkDialog')?.open, document.getElementById('fileMenu').hidden])]; await shot(q, 'saving-fork');
    await q.keyboard.press('Escape'); await P.wait(150); r.push(C.benches.size); await q.click('#btnFile'); await q.click('#btnCloudFork'); await q.fill('#cloudForkName', 'Plate C'); await q.keyboard.press('Enter'); await P.settle(); r.push(C.benches.size, await q.inputValue('#docName'));
    ok('A fork is named in the page’s own dialog, the menu closed; Escape makes none (CB-126)', r[0].join() === 'true,true' && r[1] === 1 && r[2] === 2 && r[3] === 'Plate C', JSON.stringify(r));
    // an old version: the way to the newest stays until it is wanted
    await at(plate.id + '@1'); r = [await P.said(), await P.dot()]; await P.wait(12600); r.push(await P.said());
    ok('“Open the newest” on an old version is not on a timer (CB-148)', /Open the newest/.test(r[0]) && !r[1] && r[2] === r[0], JSON.stringify(r));
    await J(() => window.JEKcad.undo()); await P.settle(); r = await P.said();
    ok('It goes when the old version does (CB-148)', !/Open the newest/.test(r), r);
    ok('None of it raised an error, or the browser’s own box (3)', !qe.length, qe.splice(0).join(' | '));
    await P.ctx.close();
  }
  /* ---------- signed out: a shared link, and what needs an account ---------- */
  {
    const maker = await visit('free'); await maker.load(Object.assign(block(20, 10, 5), { name: 'Plate' })); const hash = await maker.J(() => window.JEKcad.shareHash()); await maker.ctx.close();
    const P = await visit('out', '#p=' + hash), { q, J } = P; await P.wait(600);
    const copy = () => J(() => { const e = document.getElementById('docCopy'); return e.checkVisibility() ? e.textContent + ': ' + e.title : ''; });
    r = [await copy(), await P.dot()]; await shot(q, 'saving-copy'); await P.wait(1000); await P.reload(); r.push(await copy()); await P.go('btnNew'); await P.settle(); r.push(await copy()); await J(() => window.JEKcad.undo()); await P.settle(); r.push(await copy());
    ok('A document opened from a link says “copy” by its name for as long as it is there, and what that means (CB-128)', /^copy: .*what they change later does not show here/.test(r[0]) && !r[1] && r[2] === r[0] && r[3] === '' && r[4] === r[0], JSON.stringify(r));
    // (the middle of the top face, double-clicked)
    await J(() => window.JEKcad.viewFrom('iso')); await P.wait(600); await J(() => { document.getElementById('toast').textContent = ''; });
    const c = await J(() => { const s = window.JEKcad.project([10, 5, 5]), o = document.getElementById('over').getBoundingClientRect(); return [o.x + s[0], o.y + s[1]]; });
    await q.mouse.dblclick(c[0], c[1]); await q.waitForFunction(() => document.getElementById('cadSignIn')?.open, null, { timeout: 5000 }).catch(() => {}); r = [await P.text('#cadSignInTitle'), await P.text('#toast')]; await J(() => document.getElementById('cadSignIn')?.close());
    ok('Signed out, a double-click on a face asks for the account and does not say it is editing (CB-129)', /^Changing a Part Studio/.test(r[0]) && !/Editing/.test(r[1]), JSON.stringify(r));
    r = await J(() => ['btnImportStep', 'btnCloudList', 'btnExportStep'].map(id => document.getElementById(id).classList.contains('rt-acctneed')));
    await q.click('.cad-part .cad-more'); r.push(...await J(() => [...document.querySelectorAll('.cad-rowmenu button')].map(x => [x.textContent.slice(0, 11), x.classList.contains('rt-acctneed')].join())));
    await q.keyboard.press('Escape');
    ok('Import, My files and the part menu’s exports are marked as needing an account; nothing else in it is (CB-129)', r.join('|') === 'true|true|true|Rename,false|Colour…,false|Volume and ,false|Export as S,true|Export as S,true|Delete part,false', r.join('|'));
    await P.go('btnShare'); await P.wait(200); r = [await P.text('#cadSignInTitle')]; await J(() => document.getElementById('cadSignIn').close());
    await P.go('btnCloudSave'); await P.wait(200); r.push(await P.text('#cadSignIn')); await shot(q, 'saving-pro');
    await q.click('#cadSeePlans'); await P.wait(300); r.push(await J(() => [...document.querySelectorAll('dialog[open]')].map(d => d.id).join()));
    ok('Share’s box is about sharing; the cloud’s says what JEKrayPro is, with the way to its prices (CB-129)', r[0] === 'Sharing a link needs a free account' && /JEKrayPro is the paid plan/.test(r[1]) && r[2] !== '' && r[2] !== 'cadSignIn', JSON.stringify(r));
    ok('None of it raised an error, or the browser’s own box (4)', !qe.length, qe.join(' | '));
    await P.ctx.close();
  }
}
