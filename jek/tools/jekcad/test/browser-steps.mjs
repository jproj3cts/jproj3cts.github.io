import { newDoc, newFeature } from '../src/core/doc.js';
import { circleSketch, rectSketch } from './node/helpers.mjs';
/* What is said of a step and of work not kept, a double-click's second press, what a mate and an interference show, and the
   smaller faults of the visits before 24 Dec 2026 (the CB numbers are the user simulator's ledger's, test/usersim/CAD-BUGS.md).
   Each with the mouse. Called by browser.mjs with its own browser, base address and ok. */
const block = (w, h, t, hole) => { const d = newDoc(), s = rectSketch(d, w, h); s.hide = true; if (hole) s.ents.push({ id: 'h', t: 'circle', c: hole.c, r: hole.r }); d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], depth: String(t), op: 'new' })); return d; };
/* a pin: a head of 30 by 5 with a shank of 19.8 standing 15 out of it, both about the origin */
const pin = () => { const d = newDoc(), a = circleSketch(d, [0, 0], 15), c = circleSketch(d, [0, 0], 9.9); a.hide = c.hide = true; d.features.push(a, newFeature(d, 'extrude', { sketch: a.id, regions: [[0, 0]], depth: '5', op: 'new' }), c, newFeature(d, 'extrude', { sketch: c.id, regions: [[0, 0]], depth: '20', op: 'add' })); return d; };

export async function checkSteps(b, base, ok, shot) {
  const open = async (o = {}) => {
    const ctx = await b.newContext({ viewport: { width: o.w || 1366, height: o.h || 768 }, acceptDownloads: true }), q = await ctx.newPage(), errs = [];
    q.on('pageerror', e => errs.push(e.message)); q.setDefaultTimeout(6000);
    if (o.out) await q.route('http://localhost:8787/**', x => x.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"signed out"}', headers: { 'Access-Control-Allow-Origin': base, 'Access-Control-Allow-Credentials': 'true' } }));
    await q.goto(base + '/jek/tools/jekcad.html' + (o.out ? '' : '?test'));
    await q.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 });
    const J = (f, a) => q.evaluate(f, a), wait = ms => q.waitForTimeout(ms);
    const settle = async () => { await wait(300); await q.waitForFunction(() => window.JEKcad.regenIdle() && !window.JEKcad.app.busy && !window.JEKcad.view.anim, null, { timeout: 30000 }).catch(() => {}); await wait(150); };
    const load = async d => { await J(t => window.JEKcad.load(JSON.parse(t)), JSON.stringify(d)); await settle(); };
    const at = async w => { const p = await J(async x => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.project(x); }, w), s = await q.locator('#over').boundingBox(); return [s.x + p[0], s.y + p[1]]; };
    const go = async c => { await q.mouse.move(c[0], c[1], { steps: 4 }); await wait(60); };
    const click = async w => { const c = await at(w); await go(c); await q.mouse.click(c[0], c[1]); await settle(); };
    const mid = async s => { const r = await q.locator(s).first().boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
    const press = async s => { const c = await mid(s); await go(c); await q.mouse.click(c[0], c[1]); await settle(); };
    const twice = async (c, gap = 90) => { await go(c); await q.mouse.down({ clickCount: 1 }); await q.mouse.up({ clickCount: 1 }); await wait(gap); await q.mouse.down({ clickCount: 2 }); await q.mouse.up({ clickCount: 2 }); await settle(); };
    const text = s => J(k => (document.querySelector(k) || {}).textContent || '', s), toast = () => J(() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.textContent : ''; });
    const newTab = async k => { await press('#tabAdd'); await press('.cad-tabmenu button:has-text("New ' + k + '")'); };
    // the parts' box on the screen, and whether all of it is in the view
    const box = () => J(() => { const V = window.JEKcad.view, P = [...V.parts.values()].flatMap(o => { const c = o.userData.p.bbox; return [0, 1, 2, 3, 4, 5, 6, 7].map(k => window.JEKcad.project([c[k & 1][0], c[k >> 1 & 1][1], c[k >> 2][2]])); }), X = P.map(p => p[0]), Y = P.map(p => p[1]), r = [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; return { in: r[0] >= 0 && r[1] >= 0 && r[2] <= V.w && r[3] <= V.h, w: (r[2] - r[0]) / V.w, hh: V.hh }; });
    return { q, J, wait, settle, load, at, go, click, mid, press, twice, text, toast, newTab, box, errs, close: () => ctx.close() };
  };
  const section = async (name, o, fn) => { let c = null; try { c = await open(o); await fn(c); if (c.errs.length) ok(name + ': no errors on the page', false, c.errs.join(' | ')); } catch (err) { ok(name + ' ran to its end', false, err.message.split('\n').slice(0, 3).join(' ')); } if (c) await c.close(); };
  let r;

  await section('Undo', {}, async c => {
    await c.load(block(60, 40, 10));
    // (the sketch as Finish leaves it: hide is the last of its fields)
    await c.J(() => { const s = window.JEKcad.app.doc.features[0]; delete s.hide; s.hide = true; });
    const tip = async id => { await c.go([700, 400]); await c.go(await c.mid(id)); await c.wait(150); return c.J(k => document.querySelector(k).title, id); };
    await c.newTab('Drawing'); await c.press('[data-drw="overall"]'); r = [await tip('#btnUndo')];
    await c.press('#tabBar button[role="tab"]:nth-child(1)'); r.push(await tip('#btnUndo'));
    ok('Undo’s tip names the step, and the tab it is on when that is not the open one (CB-204)', r[0] === 'Undo: add 3 dimensions (Ctrl+Z)' && r[1] === 'Undo: add 3 dimensions, on “Drawing 1” (Ctrl+Z)', JSON.stringify(r));
    await c.press('#btnUndo'); r = [await c.toast(), await c.J(() => document.getElementById('btnUndo').title)]; await c.press('#btnUndo'); r.push(await c.toast(), await c.J(() => window.JEKcad.file().tabs.length));
    ok('Each undo on another tab says what it took back, the drawing itself too, and the tip goes on to the next (CB-204)', /^Undid: a change to the dimensions of “Drawing 1”/.test(r[0]) && /^Undo: add “Drawing 1”/.test(r[1]) && r[2] === 'Undid: “Drawing 1” is gone from the document again.' && r[3] === 1, JSON.stringify(r));
    await c.press('#btnEdit'); r = await c.J(() => ['btnUndo', 'btnRedo'].map(k => { const b2 = document.querySelector('[data-click="' + k + '"]'); return [b2.querySelector('.cad-did').textContent, b2.disabled]; })); await shot(c.q, 'steps-edit');
    ok('The Edit menu’s rows name them too (CB-204)', r[1][0] === 'Redo: add “Drawing 1”' && !r[1][1] && /^Undo/.test(r[0][0]), JSON.stringify(r));
    await c.q.keyboard.press('Escape');
  });

  await section('A panel left', {}, async c => {
    await c.load(block(60, 40, 10));
    const edge = [30, 0, 10], kind = () => c.J(() => { const E = window.JEKcad.app.editing; return E ? E.f.type + ' ' + (E.f.edges ? E.f.edges.length : E.f.depth || '') : ''; });
    await c.press('[data-feature="fillet"]'); await c.press('[data-feature="shell"]'); r = [await c.toast()];
    await c.press('[data-feature="fillet"]'); await c.click(edge); await c.press('[data-feature="shell"]'); r.push(await c.toast(), await kind()); await shot(c.q, 'steps-notkept');
    await c.press('.rt-toastact'); r.push(await kind(), await c.text('#featureStatus')); await c.press('#featureOk'); r.push(await c.J(() => window.JEKcad.app.doc.features.map(f => f.type).join()));
    ok('A fillet left for another feature is said not to be kept, and is brought back as it was; one with nothing chosen says nothing (CB-223)', r[0] === '' && /^Fillet 1 was not kept/.test(r[1]) && /^shell/.test(r[2]) && r[3] === 'fillet 1' && r[4] === 'Ready' && r[5] === 'sketch,extrude,fillet', JSON.stringify(r));
    const row = 'li.cad-frow-f:nth-of-type(6) .nm'; await c.twice(await c.mid(row)); await c.q.fill('#fd-depth', '25'); await c.settle(); await c.newTab('Assembly');
    r = [await c.toast(), await c.J(() => !!window.JEKcad.app.asm)]; await c.press('.rt-toastact'); r.push(await kind(), await c.J(() => !!window.JEKcad.app.asm)); await c.press('#featureCancel'); r.push(await c.toast());
    await c.twice(await c.mid(row)); await c.press('[data-feature="shell"]'); r.push(await c.toast());
    ok('… and so is a change to a feature left for another tab; Cancel, and one looked at and not changed, say nothing (CB-223)', /^The change to Extrude 1 was not kept/.test(r[0]) && r[1] && r[2] === 'extrude 25' && !r[3] && !/not kept/.test(r[4]) && !/not kept/.test(r[5]), JSON.stringify(r));
    await c.press('#featureCancel');
  });

  await section('A double-click', {}, async c => {
    await c.load(block(60, 40, 10));
    await c.press('[data-feature="chamfer"]'); r = [];
    for (const gap of [60, 150, 300]) { await c.twice(await c.at([60, 20, 10]), gap); r.push(await c.J(() => window.JEKcad.app.editing.f.edges.length)); await c.wait(500); await c.click([60, 20, 10]); r.push(await c.J(() => window.JEKcad.app.editing.f.edges.length)); await c.wait(500); }
    ok('An edge double-clicked is chosen once, and a click later takes it out (CB-224)', r.join() === '1,0,1,0,1,0', r.join());
    await c.press('#featureCancel');
    await c.press('[data-feature="sketch"]'); await c.press('.cad-frow-p[data-plane="top"]'); const fin = await c.mid('#sketchOk');
    await c.J(() => { window.__on = []; document.addEventListener('mousedown', e => { window.__on.push([e.target.id || e.target.tagName, e.defaultPrevented]); }); });
    await c.twice(fin, 60); r = await c.J(([x, y]) => { const e = document.elementFromPoint(x, y); return { focus: document.activeElement.id, under: !!e.closest('#featureBar'), on: window.__on, sketch: !!window.JEKcad.app.sketch }; }, fin);
    ok('Finish double-clicked: the second press is not for the feature bar that comes under it, whose Select list stays shut (CB-222)', !r.sketch && r.under && r.focus !== 'selFilter' && r.on.length === 1, JSON.stringify(r));
    await c.twice(await c.mid('#btnSave')); await c.q.keyboard.type('tray'); r = await c.J(() => [document.getElementById('nameBox').value, document.getElementById('nameGoes') ? document.getElementById('nameGoes').textContent : '']); await shot(c.q, 'steps-name');
    ok('Save double-clicked: what is typed is the name (CB-225), and the dialog says where the file goes (CB-242)', r[0] === 'tray' && r[1] === 'It is downloaded to this computer as tray.jekcad.', JSON.stringify(r));
    await c.q.keyboard.press('Escape'); await c.settle();
    // a true double-click in the bar goes through
    await c.twice(await c.mid('[data-feature="fillet"]')); r = await c.J(() => window.JEKcad.app.editing && window.JEKcad.app.editing.f.type);
    ok('… and one in the bar itself still opens its feature', r === 'fillet', String(r));
  });

  await section('The view', {}, async c => {
    await c.load(block(50, 50, 10)); await c.q.keyboard.press('f'); await c.settle();
    // the sketch opened from the list, its side made longer by its dimension, and Finish
    const longer = async (from, to) => { await c.J(() => window.JEKcad.editFeature(0)); await c.settle(); await c.q.waitForFunction(() => window.JEKcad.sketchOn() && window.JEKcad.app.sketch.F); await c.J(([a, z]) => { const s = window.JEKcad.app.sketch.f, d = s.dims.find(x => +x.x === a), e = s.ents; window.JEKcad.sk.undo.push(JSON.stringify({ ents: s.ents, cons: s.cons, dims: s.dims })); for (const x of e) if (x.t === 'line') for (const k of ['a', 'b']) if (Math.abs(x[k][0] - a) < 1e-6) x[k][0] = z; d.v = z; d.x = String(z); }, [from, to]); await c.press('#sketchOk'); };
    const b0 = await c.box(); await longer(50, 110); const b1 = await c.box();
    ok('A part grown out of the view by its sketch is all in sight again after Finish (CB-205)', b0.in && b1.in && b1.hh > b0.hh, JSON.stringify([b0, b1]));
    await c.J(() => { window.JEKcad.view.hh *= 0.3; window.JEKcad.view.dirty = true; }); await c.wait(100); const h0 = (await c.box()).hh; await longer(110, 120); const b2 = await c.box();
    ok('… and a view that was close in on a place stays there (CB-205)', !b2.in && Math.abs(b2.hh - h0) < 1e-6, JSON.stringify([h0, b2]));
    await c.newTab('Part Studio'); await c.J(t => { const K = window.JEKcad, d = JSON.parse(t); K.checkpoint(); K.app.doc.features.push(...d.features); K.changed(); }, JSON.stringify(block(8, 8, 3))); await c.settle(); const b3 = await c.box();
    ok('The first part of a new Part Studio is fitted in the view (CB-230)', b3.in && b3.w > 0.3, JSON.stringify(b3));
  });

  await section('A part’s look', { w: 1280, h: 720 }, async c => {
    await c.load(block(60, 40, 10));
    const mat = () => c.J(() => Object.values(window.JEKcad.app.doc.parts).map(p => p.material || '').join()), shown = () => c.J(() => document.activeElement.dataset.material);
    await c.press('.cad-matbtn'); r = await c.J(() => { const m = document.querySelector('.cad-matlist'), x = m.getBoundingClientRect(); return [m.querySelectorAll('[role="option"]').length, m.scrollHeight <= m.clientHeight + 1, x.top >= 0 && x.bottom <= innerHeight && x.right <= innerWidth]; }); await shot(c.q, 'steps-material');
    // up through the list to the one wanted, as a hand goes, and a click
    const steel = await c.mid('[data-material="Steel, mild"]'), foot = await c.mid('[data-material="Invar 36"]'); await c.go(foot); for (let y = foot[1]; y > steel[1]; y -= 6) { await c.q.mouse.move(steel[0], y); await c.wait(12); } await c.go(steel); await c.q.mouse.click(...steel); await c.settle(); r.push(await mat());
    ok('The materials are all in sight at once, and the one clicked after going up through them is the one taken (CB-243)', r.join() === '19,true,true,Steel, mild', r.join());
    await c.q.keyboard.press('Enter'); await c.wait(100); r = [await shown()]; await c.q.keyboard.press('ArrowDown'); r.push(await shown()); await c.q.keyboard.press('ArrowRight'); r.push(await shown()); await c.q.keyboard.press('p'); r.push(await shown()); await c.q.keyboard.press('Escape'); r.push(await c.J(() => document.activeElement.className + '|' + !!document.querySelector('.cad-matlist')), await mat());
    await c.q.keyboard.press('Enter'); await c.q.keyboard.press('b'); await c.q.keyboard.press('Enter'); await c.settle(); r.push(await mat());
    ok('… and it is worked from the keyboard: the arrows, a letter, Enter and Escape (CB-243)', JSON.stringify(r) === JSON.stringify(['Steel, mild', 'Stainless steel 304', 'Acetal (POM)', r[3], 'cad-matbtn|false', 'Steel, mild', 'Brass']) && /^(PEEK|PLA)$/.test(r[3]), JSON.stringify(r));
    await c.press('#btnViewMenu'); await c.press('[data-theme="light"]'); await c.press('.cad-matbtn'); await shot(c.q, 'steps-material-light');
    r = await c.J(() => { const lum = s => { const v = s.match(/[\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }, m = document.querySelector('.cad-matlist'), a = lum(getComputedStyle(m).backgroundColor), t = lum(getComputedStyle(m.querySelector('[data-material="PEEK"]')).color); return (Math.max(a, t) + 0.05) / (Math.min(a, t) + 0.05); }); await c.q.keyboard.press('Escape');
    ok('… and can be read in the light theme (CB-243)', r > 4.5, String(r));
    // a colour being tried in the picker, and then taken
    const face = () => c.J(() => { const K = window.JEKcad, o = [...K.view.parts.values()][0].userData; return o.base.getHexString() + '|' + K.app.history.length; }), input = (v, ev) => c.J(([x, e]) => { const i = document.querySelector('.cad-part input[type="color"]'); i.value = x; i.dispatchEvent(new Event(e, { bubbles: true })); }, [v, ev]);
    const f0 = await face(), old = '#' + f0.slice(0, 6); await input('#13406c', 'input'); r = [await face()]; await c.J(x => { document.querySelector('.cad-part input[type="color"]').value = x; }, old); await c.go([800, 300]); r.push(await face()); await input('#13406c', 'input'); await input('#13406c', 'change'); await c.settle(); r.push(await face());
    const n0 = +f0.split('|')[1]; ok('A colour tried in the picker shows on the part at once, with no step for Undo until it is taken; put back, so is the part (CB-234)', r[0] === '13406c|' + n0 && r[1] === f0 && r[2] === '13406c|' + (n0 + 1), JSON.stringify([f0, r]));
    // chosen, renamed, and both undone
    await c.press('.cad-part .nm'); const paint = () => c.J(() => { const K = window.JEKcad, o = [...K.view.parts.values()][0].userData, a = o.mesh.geometry.getAttribute('color').array, T = o.base.clone().set(0xe0892e); return [Math.abs(a[0] - T.r) + Math.abs(a[1] - T.g) + Math.abs(a[2] - T.b) < 0.01, K.app.sel.length].join(); });
    r = [await paint(), await c.text('#hint')]; await c.press('#btnUndo'); r.push(await paint(), await c.J(() => document.querySelector('.cad-part input[type="color"]').value));
    ok('A part chosen is still in the selection’s colour after Undo takes its own colour back (CB-213)', r[0] === 'true,1' && r[2] === 'true,1' && r[3] === old, JSON.stringify(r));
    await c.q.mouse.move(800, 300); await c.q.keyboard.press('Escape'); await c.wait(100); r = [r[1], await c.text('#hint'), await c.J(() => window.JEKcad.app.sel.length)];
    ok('With something chosen the hint says how to let go of it (CB-214)', /^Esc: let go of what is chosen/.test(r[0]) && !/Esc/.test(r[1]) && r[2] === 0, JSON.stringify(r));
  });

  await section('Signed out', { out: true, h: 700 }, async c => {
    await c.wait(700); await c.press('#emptyExample'); await c.q.waitForSelector('.cad-matbtn, .cad-partmat select', { timeout: 60000 });   // (its solids are made first: OpenCascade is read in)
    r = await c.J(() => { const m = document.querySelector('.cad-matbtn, .cad-partmat select'), i = document.querySelector('.cad-part input[type="color"]'); return [m.title, i.title, getComputedStyle(m, '::after').content]; }); await shot(c.q, 'steps-out');
    await c.press('.cad-matbtn'); r.push(await c.J(() => [document.getElementById('cadSignIn').open, !!document.querySelector('.cad-matlist')].join()));
    ok('Signed out, a part’s material and colour say that they need an account, before anything is chosen (CB-214)', /^Material.*free account/.test(r[0]) && /^Colour.*free account/.test(r[1]) && /Free account/.test(r[2]) && r[3] === 'true,false', JSON.stringify(r));
  });

  await section('Holes', { w: 1024, h: 612 }, async c => {
    const d = block(60, 40, 10), p = newFeature(d, 'sketch', { plane: { std: 'top' }, ents: [[10, 10], [30, 10]].map((x, i) => ({ id: 'p' + i, t: 'point', c: x })) }), p2 = Object.assign(JSON.parse(JSON.stringify(p)), { id: 'ps2', ents: [{ id: 'q', t: 'point', c: [45, 25] }] }); p.hide = p2.hide = true;
    d.features.push(p, newFeature(d, 'hole', { sketch: p.id, kind: 'cbore' }), p2, newFeature(d, 'hole', { sketch: 'ps2', kind: 'csink' })); await c.load(d);
    r = await c.J(() => [...document.querySelectorAll('.cad-fthread')].map(e => { const n = e.parentElement.querySelector('.nm'); return [e.textContent, n.scrollWidth <= n.clientWidth + 1, e.getBoundingClientRect().right <= document.getElementById('side').getBoundingClientRect().right].join(' '); }));
    ok('A counterbored and a countersunk hole say so in the list, beside their names (CB-211)', r.join() === 'counterbore true true,countersink true true', r.join()); await shot(c.q, 'steps-holes');
    await c.load(block(60, 40, 10)); await c.press('[data-feature="hole"]'); const y = async () => c.J(() => Math.round(document.getElementById('fd-kind') ? document.getElementById('fd-kind').getBoundingClientRect().top : document.querySelector('[data-key="kind"]').getBoundingClientRect().top)), y0 = await y(); r = [await c.J(() => { const e = document.getElementById('holeSizes'); return !!e && e.disabled; })]; await shot(c.q, 'steps-hole0'); await c.click([30, 20, 10]); r.push(await y() - y0, await c.J(() => document.getElementById('holeSizes').disabled)); await shot(c.q, 'steps-hole1');
    ok('The settings of a Hole stay where they are as the first hole is placed (CB-217)', r.join() === 'true,0,false', r.join());
  });

  await section('Files and words', {}, async c => {
    await c.load(block(60, 40, 10)); await c.press('#btnFile'); r = [await c.J(() => document.getElementById('btnNew').textContent.trim())]; await c.press('#btnNew'); r.push(await c.text('#askTitle')); await c.press('#askGo'); r.push(await c.toast(), await c.J(() => window.JEKcad.app.doc.features.length));
    ok('File has New document, and asks and says so in those words (CB-235)', r[0] === 'New document' && r[1] === 'Start a new document?' && /^A new document\. Undo brings/.test(r[2]) && r[3] === 0, JSON.stringify(r));
  });

  await section('A sheet', { w: 1024, h: 612 }, async c => {
    await c.load(block(60, 40, 10)); await c.newTab('Drawing'); await c.wait(500);
    await c.J(() => { const P = CanvasRenderingContext2D.prototype, was = P.fillText; window.__px = []; P.fillText = function (t, x, y) { if (this.canvas.id === 'over') window.__px.push([parseFloat(this.font.match(/([\d.]+)px/)[1]), t]); return was.call(this, t, x, y); }; });
    const px = async () => { await c.J(() => { window.__px = []; window.JEKcad.view.dirty = true; }); await c.wait(150); return c.J(() => { const z = window.JEKcad.dr.cam.z, l = window.__px; return [+z.toFixed(2), l.length, Math.min(...l.map(x => x[0])), l.some(x => x[1] === 'TITLE') ? l.find(x => x[1] === 'TITLE')[0] / z : 0]; }); };
    const near0 = await px(), m = await c.mid('#over'); await c.go(m); for (let i = 0; i < 12; i++) { await c.q.mouse.wheel(0, 240); await c.wait(30); } await c.wait(200); const far = await px(); await shot(c.q, 'steps-far');
    ok('Far out, a sheet’s words are at their own size or, too small to read, left out (CB-215)', near0[1] > 5 && Math.abs(near0[3] - 2) < 0.01 && far[0] < 0.6 && (far[1] === 0 || (far[2] >= 3 && far[1] < near0[1])), JSON.stringify([near0, far]));
  });

  // a plate of 80 holes: its hidden lines are too many to be worked out as the sheet is drawn
  await section('A sheet of very many hidden lines', {}, async c => {
    const d = block(200, 160, 10), pts = []; for (let i = 0; i < 10; i++) for (let j = 0; j < 8; j++) pts.push({ id: 'p' + i + '_' + j, t: 'point', c: [15 + i * 19, 12 + j * 19] });
    const p = newFeature(d, 'sketch', { plane: { std: 'top' }, ents: pts }); p.hide = true; d.features.push(p, newFeature(d, 'hole', { sketch: p.id, kind: 'cbore', dia: '5', cbDia: '10', cbDepth: '4', flip: true }));
    await c.load(d); await c.newTab('Drawing'); await c.q.waitForFunction(() => window.JEKcad.dr.data && window.JEKcad.dr.drawn, null, { timeout: 30000 });
    await c.J(() => { const P = CanvasRenderingContext2D.prototype, was = P.setLineDash; window.__n = 0; P.setLineDash = function (a) { if (this.canvas.id === 'over' && a.length === 2 && Math.abs(a[0] / a[1] - 4 / 3) < 1e-6) window.__n++; return was.call(this, a); }; window.__hold = 0; new PerformanceObserver(l => { for (const x of l.getEntries()) window.__hold = Math.max(window.__hold, x.duration); }).observe({ entryTypes: ['longtask'] }); });
    const dashes = async () => { await c.J(() => { window.__n = 0; window.JEKcad.view.dirty = true; }); await c.wait(200); return c.J(() => window.__n); };
    await c.q.getByText('Show hidden lines, dashed').click(); const raw = await c.J(() => Object.values(window.JEKcad.dr.data.views).reduce((n, v) => n + v.hid.length, 0));
    let n = 0; for (let i = 0; i < 40 && !n; i++) n = await dashes();
    const hold = await c.J(() => window.__hold), pdf = await c.J(async () => (await window.JEKcad.drwPdf()).bytes.length); await shot(c.q, 'steps-many');
    ok('A sheet with very many hidden lines goes on answering while they are worked out, then has them, and so has its PDF (CB-216)', raw > 1000 && n > 100 && n < raw && hold < 500 && pdf > 20000, JSON.stringify([raw, n, hold, pdf]));
  });

  await section('An assembly', { w: 1280, h: 720 }, async c => {
    const A = Object.assign(block(60, 40, 10, { c: [30, 20], r: 10 }), { id: 'tP', kind: 'studio', name: 'Plate' }), B = Object.assign(pin(), { id: 'tQ', kind: 'studio', name: 'Pin' });
    await c.load({ format: 'jekcad', version: 2, name: 'Fit', tabs: [A, B, { id: 'tA', kind: 'assembly', name: 'Assembly 1', instances: [], mates: [] }], active: 'tA' });
    const id = (t, k) => t.features.filter(f => f.type === 'extrude')[k].id;
    await c.J(async ([a, z]) => { await window.JEKcad.addInstance('tP', a); await window.JEKcad.addInstance('tQ', z); }, [id(A, 0), id(B, 0)]); await c.settle(); await c.press('[data-click="btnFit"]:not([role])');
    r = [await c.text('#hint'), await c.J(() => ['clash', 'overall'].map(k => (document.querySelector('[data-asm="' + k + '"], [data-drw="' + k + '"]') || {}).dataset.icon).join())];
    ok('The hint says that two faces clicked are measured, and Interference has a mark of its own (CB-241)', /Click two faces: the distance between them/.test(r[0]) && r[1] === 'clash,measure', JSON.stringify(r));
    await c.press('[data-asm="slider"]'); r = [await c.text('#mateSays')]; await c.press('#mateCancel');
    ok('A slider with nothing chosen says which way its axis will be (CB-219)', /square to a flat face you click, or along a round one/.test(r[0]), r[0]);
    // the pin's shoulder onto the hole's rim, which begins the way round that has its head in the plate
    const I = await c.J(() => window.JEKcad.app.asm.instances.map(i => i.p)), e = Math.SQRT1_2;
    await c.press('[data-asm="fastened"]'); await c.click([I[1][0] + 9.9 * e, I[1][1] - 9.9 * e, I[1][2] + 5]); await c.click([30 - 10 * e, 20 + 10 * e, 10]); await c.wait(900);
    const fields = () => c.J(() => [...document.querySelectorAll('#matePanel .cad-selbox')].map(x => x.textContent).join(' / ')), says = () => c.text('#mateSays');
    r = [await says(), await fields(), await c.J(() => window.JEKcad.app.asm.mates.length)]; await shot(c.q, 'steps-mate');
    ok('A mate that would put one part into the other says so, and that Flip clears it, before it is made (CB-231)', /^They run into each other: try Flip\./.test(r[0]) && r[2] === 0, JSON.stringify(r));
    ok('The mate’s boxes tell two parts of one name apart (CB-232)', /Part 1 \(Pin\)/.test(r[1]) && /Part 1 \(Plate\)/.test(r[1]), r[1]);
    await c.press('#mateFlip'); await c.wait(700); r = [await says()]; await c.press('#mateFlip'); await c.wait(700); r.push(await says());
    ok('… Flip takes it away, and back (CB-231)', !/run into/.test(r[0]) && /^They run into each other/.test(r[1]), JSON.stringify(r));
    await c.press('#mateOk'); await c.press('[data-asm="clash"]'); r = await c.J(() => { const K = window.JEKcad, g = K.view.clash, m = g && g.children[0].geometry.getAttribute('position').array; let lo = 1e9, hi = -1e9, w = 0; if (m) for (let i = 0; i < m.length; i += 3) { lo = Math.min(lo, m[i + 2]); hi = Math.max(hi, m[i + 2]); w = Math.max(w, Math.hypot(m[i] - 30, m[i + 1] - 20)); } return [document.getElementById('clashList').textContent, g && g.children.length, +lo.toFixed(3), +hi.toFixed(3), +w.toFixed(2)]; }); await shot(c.q, 'steps-clash');
    ok('What two parts share is shown in red where it is: here the pin’s head in the plate (CB-232)', /1963\.495 mm³ shared/.test(r[0]) && r[1] === 2 && r[3] - r[2] === 5 && Math.abs(r[4] - 15) < 0.1, JSON.stringify(r));
    r = [await c.text('#measureRows')]; await c.press('#btnUndo'); r.push(await c.J(() => !window.JEKcad.view.clash && !document.getElementById('clashList')));
    ok('… and goes with the list as anything changes; the two measured are named by their Part Studios too (CB-232)', /Part 1 \(Plate\)/.test(r[0]) && /Part 1 \(Pin\)/.test(r[0]) && r[1], JSON.stringify(r));
  });
}
