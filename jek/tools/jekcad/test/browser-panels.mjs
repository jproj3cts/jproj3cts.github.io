import { newDoc, newFeature, prepareDoc } from '../src/core/doc.js';
import { circleSketch, pointsSketch, rectSketch } from './node/helpers.mjs';
/* The feature panels: what OK takes and what it does not, the box that asks and what can be clicked into it, a double-click
   that is not for the view behind, and the steps left for Undo; each driven with the mouse and the keys (the CB numbers
   are the user simulator's ledger's, test/usersim/CAD-BUGS.md). Called by browser.mjs with its own browser, base
   address and ok. */
const block = (w, h, t) => { const d = newDoc(), s = rectSketch(d, w, h); s.hide = true; d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], depth: String(t), op: 'new' })); return d; };
/* a block and a plane at its top */
const topped = (w, h, t) => { const d = block(w, h, t), top = newFeature(d, 'plane', { offset: String(t) }); top.hide = true; d.features.push(top); return { d, top: { feature: top.id } }; };

export async function checkPanels(b, base, ok, shot) {
  const q = await b.newPage({ viewport: { width: 1400, height: 880 } }), qe = [];
  q.on('pageerror', e => qe.push(e.message));
  await q.goto(base + '/jek/tools/jekcad.html?test');
  await q.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 });
  const J = (f, a) => q.evaluate(f, a), wait = ms => q.waitForTimeout(ms);
  const settle = async () => { await wait(300); await q.waitForFunction(() => window.JEKcad.regenIdle() && !window.JEKcad.app.busy, null, { timeout: 60000 }).catch(() => {}); await wait(150); };
  const load = async d => { await J(t => { const K = window.JEKcad; if (K.app.editing) K.closeDialog(); if (K.app.sketch) K.cancelSketch(); K.load(JSON.parse(t)); }, JSON.stringify(d)); await settle(); };
  const over = async p => { const o = await q.locator('#over').boundingBox(); return [o.x + p[0], o.y + p[1]]; };
  const at = async w => over(await J(async w2 => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.project(w2); }, w));
  const click = async w => { const c = await at(w); await q.mouse.move(c[0], c[1]); await wait(60); await q.mouse.click(c[0], c[1]); await settle(); };
  const view = async v => { await J(k => window.JEKcad.viewFrom(k), v); await wait(600); };
  const start = async t => { await q.click('[data-feature="' + t + '"]'); await settle(); };
  const okay = async () => { await q.click('#featureOk'); await settle(); };
  const cancel = async () => { if (await q.$('#featureCancel')) await q.click('#featureCancel'); await settle(); };
  const row = i => q.click('.cad-frow-f[data-i="' + i + '"] .nm').then(settle);
  const said = () => J(() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.textContent : ''; });
  const status = () => J(() => (document.getElementById('featureStatus') || {}).textContent || '');
  const state = () => J(() => { const A = window.JEKcad.app; return { open: !!A.editing, n: A.doc.features.length, steps: A.history.length }; });
  const boxOn = key => J(k => { const e = document.getElementById('fs-' + k); return !!e && e.classList.contains('on'); }, key);
  const f = () => J(() => JSON.parse(JSON.stringify(window.JEKcad.app.editing.f)));
  let r, r2, r3;

  /* ---------- a double-click is not for the view behind (CB-137) ---------- */
  { const d = newDoc(); d.features.push(rectSketch(d, 60, 40)); await load(d); } await view('top');
  await start('extrude');
  // (the part is brought under the panel's OK, where the second click would find it)
  const under = async sel => { const o = await q.locator(sel).boundingBox(), p = [o.x + o.width / 2, o.y + o.height / 2], m = await at([30, 20, 10]); await q.mouse.move(m[0], m[1]); await q.mouse.down({ button: 'middle' }); await q.mouse.move(p[0], p[1], { steps: 6 }); await q.mouse.up({ button: 'middle' }); await wait(200); return p; };
  let p = await under('#featureOk');
  await q.mouse.dblclick(p[0], p[1], { delay: 40 }); await settle();
  r = await state(); r2 = await J(([x, y]) => { const o = document.getElementById('over').getBoundingClientRect(); return (window.JEKcad.pickHere(x - o.left, y - o.top) || {}).kind; }, p); r3 = await said();
  ok('A double-click on OK does not open the feature behind the panel (CB-137)', !r.open && r.n === 2 && r2 === 'face' && !/Editing/.test(r3), JSON.stringify([r, r2, r3]));
  await wait(600); await q.mouse.dblclick(p[0], p[1], { delay: 40 }); await settle();
  ok('… and a double-click that is on the view still does (CB-137)', (await state()).open, await said());
  await cancel(); await wait(1600); await q.mouse.move(p[0], p[1]); await q.mouse.down({ clickCount: 2 }); await q.mouse.up({ clickCount: 2 }); await settle();
  ok('… and the second click alone, its first in another tab, opens nothing (CB-127)', !(await state()).open, await said());
  await cancel();
  await load(topped(60, 40, 10).d); await view('top'); await start('hole'); await click([30, 20, 10]);
  { const o = await q.locator('#holeSizes').boundingBox(); await q.mouse.dblclick(o.x + o.width / 2, o.y + o.height / 2, { delay: 40 }); }
  await settle(); await q.waitForFunction(() => window.JEKcad.app.sketch && window.JEKcad.app.sketch.F, null, { timeout: 10000 }).catch(() => {}); await wait(600);
  const pts = () => J(() => window.JEKcad.app.sketch.f.ents.filter(e => e.t === 'point').length), sketchXY = async uv => over(await J(async u => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.toScreen(u); }, uv));
  r = [await pts()]; p = await sketchXY([50, 5]); await q.keyboard.press('p');
  await q.mouse.move(p[0], p[1]); await wait(60); await q.mouse.dblclick(p[0], p[1], { delay: 40 }); await wait(200); r.push(await pts());
  await wait(600); await q.mouse.click(p[0], p[1]); await wait(200); r.push(await pts(), await said(), await J(() => window.JEKcad.sk.undo.length));
  ok('A double-click on “Set its exact place…” draws nothing, and Point on a point adds nothing (CB-137)', r[0] === 1 && r[1] === 2 && r[2] === 2 && /a point here already/.test(r[3]) && r[4] === 1, JSON.stringify(r));
  await J(() => window.JEKcad.cancelSketch()); await settle();

  /* ---------- what OK takes (CB-139, CB-140) ---------- */
  { const d = newDoc(); d.features.push(rectSketch(d, 60, 40)); await load(d); } await view('iso');
  await start('extrude'); const n0 = await state();
  // (typed and OK at once, before the model has been asked)
  await q.fill('#fd-depth', '0'); await q.press('#fd-depth', 'Enter'); await settle();
  r = await state(); r2 = await said(); await shot(q, 'panels-kept');
  ok('OK on a new feature that cannot be made keeps the panel, saying why (CB-140)', r.open && r.n === 1 && r.steps === n0.steps && /Extrude cannot be made yet: the depth cannot be 0/.test(r2), JSON.stringify([r, r2]));
  await q.fill('#fd-depth', '10'); await q.press('#fd-depth', 'Enter'); await settle(); r = await state();
  ok('… and once it can be, OK typed at once takes it (CB-140)', !r.open && r.n === 2, JSON.stringify(r));
  await start('lpattern'); await okay(); r = await state(); r2 = await said(); await q.click('#featureCancel'); await settle(); r3 = await state();
  ok('A pattern of nothing is not taken either, and Cancel leaves the list as it was (CB-140)', r.open && r.n === 2 && /choose the features/.test(r2) && !r3.open && r3.n === 2, JSON.stringify([r, r2, r3]));
  { const d = block(60, 40, 10); d.features[1].depth = '0'; await load(d); }
  r = []; await J(() => window.JEKcad.editFeature(1)); await settle(); r.push(await status()); await okay(); r.push((await state()).open);
  await J(() => window.JEKcad.editFeature(1)); await settle(); await q.fill('#fd-depth', '-0'); await settle(); await okay(); r.push((await state()).open);
  ok('A saved feature that failed can be left with OK, changed or not (CB-140)', /cannot be 0/.test(r[0]) && r[1] === false && r[2] === false, JSON.stringify(r));

  { const d = newDoc(); d.features.push(rectSketch(d, 60, 40)); await load(d); } await start('extrude');
  await q.fill('#fd-draft', '90'); await settle(); r = [await status()]; await okay(); r.push((await state()).open, await said());
  await q.fill('#fd-draft', '1000000000'); await settle(); await okay(); r.push((await state()).open);
  await q.fill('#fd-draft', '5'); await settle(); await okay(); r.push((await state()).open);
  ok('A draft of 90° or more is refused as it is typed (CB-139)', /less than 90°/.test(r[0]) && r[1] && /less than 90°/.test(r[2]) && r[3] && !r[4], JSON.stringify(r));
  { const d = block(60, 40, 10); d.features[1].draft = '1000000000 deg'; await load(d); }
  const vol = () => J(() => window.JEKcad.app.result.parts.reduce((s, x) => s + x.volume, 0));
  r = [await vol()]; await J(() => window.JEKcad.editFeature(1)); await settle(); await q.fill('#fd-depth', '10.0'); await settle(); await okay(); r.push((await state()).open, await vol());
  ok('… and one saved so is left as it was (CB-139)', r[0] !== 0 && !r[1] && Math.abs(r[2] - r[0]) < 1e-6 * Math.abs(r[0]), JSON.stringify(r));
  { const { d, top } = topped(60, 40, 10); d.features.push(pointsSketch(d, [[30, 20]], top)); await load(d); }
  await start('hole'); await q.fill('#fd-dia', '100'); await settle(); r = await status(); await okay();
  r2 = await J(() => { const e = document.querySelector('.cad-frow-f[data-i="4"]'); return [!!e.querySelector('.cad-fwarn'), e.title]; });
  ok('A hole that leaves nothing of the part says so, in its panel and in the list (CB-139)', /leaves nothing of Part 1/.test(r) && r2[0] && /leaves nothing of Part 1/.test(r2[1]), JSON.stringify([r, r2]));

  /* ---------- the box that asks (CB-143) ---------- */
  { const { d, top } = topped(60, 40, 10); d.features.push(pointsSketch(d, [[10, 10]], top), pointsSketch(d, [[50, 30]], top), circleSketch(d, [30, 20], 5, top)); await load(d); } await view('iso');
  const ids = await J(() => window.JEKcad.doc().features.map(x => x.id));
  await start('hole'); await q.click('#fs-sketch ~ .cad-selclear'); await settle(); r = [await boxOn('sketch')];
  await row(3); r.push((await f()).sketch === ids[3], /Ready/.test(await status()));
  ok('A box cleared is the one asking, and a sketch is chosen for Hole by its row in the list (CB-143)', r.every(Boolean), JSON.stringify(r));
  await cancel(); await start('extrude'); await q.click('#fs-regions ~ .cad-selclear'); await settle(); await row(5);
  r = await f(); await row(5); r2 = await f(); await row(3); r3 = await said();
  ok('… and for Extrude, which says when there is no closed shape in it (CB-143)', r.sketch === ids[5] && r.regions.length === 1 && r2.regions.length === 1 && /no closed shape/.test(r3) && (await f()).sketch === ids[5], JSON.stringify([r, r2, r3]));
  await cancel();
  { const { d, top } = topped(60, 40, 10), s = pointsSketch(d, [[10, 10]], top), hole = newFeature(d, 'hole', { sketch: null }), late = pointsSketch(d, [[20, 10]], top); d.features.push(s, hole, late); d.features.push(newFeature(d, 'lpattern', { items: [hole.id] })); await load(d); }
  await J(() => window.JEKcad.editFeature(4)); await settle(); r = [await boxOn('sketch')]; await row(5); r2 = [(await f()).sketch, await said()]; await row(3); r.push(!!(await f()).sketch);
  ok('A feature opened again without what it needs asks for it; a sketch after it in the list is refused in words (CB-143)', r[0] && r[1] && r2[0] === null && /comes after/.test(r2[1]), JSON.stringify([r, r2]));
  await okay();
  await J(() => window.JEKcad.editFeature(6)); await settle(); r = [await boxOn('items')]; await row(4); r.push((await f()).items.length); await row(4); r.push((await f()).items.length);
  ok('A pattern opened again takes features from the list (CB-143)', r[0] && r[1] === 0 && r[2] === 1, JSON.stringify(r));
  await cancel();

  /* ---------- Hole's sketch (CB-144, CB-145), and the regions left out (CB-163) ---------- */
  await load(block(60, 40, 10)); await start('hole'); r = await status();
  ok('Hole with no sketch says to click the face where it goes (CB-145)', r === 'Click the face where the hole goes', r);
  await cancel();
  { const { d, top } = topped(60, 40, 10); d.features.push(pointsSketch(d, [[10, 10]], top), pointsSketch(d, [[50, 30]], top)); await load(d); }
  const two = await J(() => window.JEKcad.doc().features.slice(3, 5).map(x => x.id));
  r = []; await start('hole'); r.push((await f()).sketch === two[1]); await okay(); await start('hole'); r.push((await f()).sketch === two[0]); await okay(); await start('hole'); r.push((await f()).sketch === null);
  ok('Hole starts on the last sketch not drilled yet, and on none when all are (CB-144)', r.every(Boolean), JSON.stringify(r));
  await row(4); r = await status();
  ok('… and a drilled one chosen again is said to be drilled, by which Hole (CB-144)', /already drilled by Hole 1/.test(r), r);
  await cancel();
  { const d = newDoc(), s = rectSketch(d, 60, 40); for (const c of [15, 8]) s.ents.push({ id: 'in' + c, t: 'circle', c: [30, 20], r: c }); d.features.push(s); prepareDoc(d); await load(d); } await view('top');
  await start('extrude'); r = await status(); await click([42, 20, 0]); r2 = await status();
  ok('A new extrude says a region was left out and that a click adds it; once clicked it does not (CB-163)', /^Makes 2 parts\. 1 region is left out: click it to add it$/.test(r) && /^Makes 1 part$/.test(r2), JSON.stringify([r, r2]));
  await cancel();
  { const d = newDoc(), s = rectSketch(d, 60, 40); s.ents.push({ id: 'in15', t: 'circle', c: [30, 20], r: 15 }); d.features.push(s); prepareDoc(d); await load(d); }
  await start('extrude'); r = await status();
  ok('… but nothing is said of a plate with a hole in it, left open as it should be (CB-163)', r === 'Makes 1 part', r);
  await cancel();

  /* ---------- the steps for Undo (CB-138) ---------- */
  await load(block(60, 40, 10)); r = [(await state()).steps];
  await J(() => window.JEKcad.editFeature(1)); await settle(); await okay(); r.push((await state()).steps);
  await J(() => window.JEKcad.editFeature(1)); await settle(); await q.fill('#fd-depth', '12'); await okay(); r.push((await state()).steps);
  const rename = async (i, name) => { await q.click('.cad-frow-f[data-i="' + i + '"] .nm', { button: 'right' }); await q.click('.cad-rowmenu >> text=Rename'); await q.keyboard.type(name); await q.keyboard.press('Enter'); await settle(); };
  await rename(1, 'Plate'); r.push((await state()).steps); await rename(1, 'Plate'); r.push((await state()).steps);
  r2 = await J(() => window.JEKcad.doc().features[1].name); await J(() => window.JEKcad.undo()); await settle(); r3 = await J(() => [window.JEKcad.doc().features[1].name, window.JEKcad.doc().features[1].depth]);
  ok('OK with nothing changed leaves no step for Undo, a change one, and a rename one (CB-138)', r[1] === r[0] && r[2] === r[0] + 1 && r[3] === r[0] + 2 && r[4] === r[3] && r2 === 'Plate' && r3[0] === 'Extrude 1' && r3[1] === '12', JSON.stringify([r, r2, r3]));

  // a double-click on a feature while a pattern's panel asks for features: chosen, once, and the panel stays
  { const d = block(60, 40, 10), top = newFeature(d, 'plane', { offset: '10' }); top.hide = true; d.features.push(top); const c = circleSketch(d, [15, 15], 4, { feature: top.id }); d.features.push(c, newFeature(d, 'extrude', { sketch: c.id, regions: [[15, 15]], depth: '5', op: 'add' })); await load(d); }
  await start('lpattern'); await q.dblclick('.cad-frow-f[data-i="4"] .nm'); await settle();
  r = await J(() => { const E = window.JEKcad.app.editing; return E ? [E.f.type, E.isNew, (E.f.items || []).length] : null; }); await cancel();
  ok('A double-click on a feature chooses it for the pattern being made, whose panel stays (CB-177)', JSON.stringify(r) === '["lpattern",true,1]', JSON.stringify(r));

  // Undo and Redo on the bar with a panel open: as the keys, nothing
  await load(block(60, 40, 10)); await J(() => { const K = window.JEKcad; K.checkpoint(); K.app.doc.features[1].depth = '12'; K.changed(); }); await settle();
  const live = () => J(() => [document.getElementById('btnUndo').disabled, document.getElementById('btnUndo').title, window.JEKcad.app.doc.features[1].depth]);
  r = [await live()]; await start('shell'); r.push(await live()); await q.click('#btnUndo', { force: true }); await settle(); r.push(await live()); await cancel(); r.push(await live()); await q.click('#btnUndo'); await settle(); r.push(await live());
  ok('Undo on the bar waits for OK or Cancel while a panel is open, and says so (CB-179)', r.slice(0, 4).map(x => x[0]).join() === 'false,true,true,false' && /OK or Cancel/.test(r[1][1]) && !/OK or Cancel/.test(r[3][1]) && r.map(x => x[2]).join() === '12,12,12,12,10', JSON.stringify(r));

  // what stopped OK, no longer said once it is put right
  await load(block(60, 40, 10)); await row(1); r = await J(() => !!window.JEKcad.app.editing); if (!r) await q.dblclick('.cad-frow-f[data-i="1"] .nm'); await cancel();
  await start('fillet'); await okay(); r = [await said()]; await view('iso'); await click([60, 0, 5]); r.push(await status(), await said()); await cancel();
  ok('“Cannot be made yet” goes once the panel says Ready (CB-180)', /cannot be made yet/.test(r[0]) && /^Ready/.test(r[1]) && !/cannot be made/.test(r[2]), JSON.stringify(r));

  // a refused name, left by clicking into the next box
  await J(() => document.getElementById('btnVariables').click()); await q.click('#varAdd'); await wait(100); await q.keyboard.type('-5');
  { const e = await q.locator('#varsBody [data-var="expr"]').boundingBox(), x = e.x + 30, y = e.y + e.height / 2; await q.mouse.click(x, y, { clickCount: 3, delay: 20 }); await q.keyboard.type('7 mm'); await wait(600); }
  r = await J(() => { const b2 = document.querySelector('#varsBody .cad-varbad'); return [document.querySelector('#varsBody [data-var="expr"]').value, document.activeElement.dataset.var || '', b2 ? b2.textContent : '']; });
  await J(() => document.getElementById('varsDialog').close());
  ok('After a name that is refused the next box takes the click and what is typed, and the reason is still said (CB-182)', r[0] === '7 mm' && r[1] === 'expr' && /“-5” cannot be a name/.test(r[2]), JSON.stringify(r));

  // the sketch bar's distance, checked as it is typed; and the second click of a double-click on Cancel
  await load(block(60, 40, 10)); await J(() => window.JEKcad.editFeature(0)); await q.waitForFunction(() => window.JEKcad.app.sketch && window.JEKcad.app.sketch.F && !window.JEKcad.view.anim, null, { timeout: 15000 }); await settle();
  const off = '[data-skopt="offsetD"]', mark = () => J(k => document.querySelector(k).classList.contains('bad'), off);
  await q.fill(off, '1/0'); await q.press(off, 'Enter'); await wait(100); r = [await mark(), await said()]; await q.fill(off, '3'); await q.press(off, 'Enter'); await wait(100); r.push(await mark());
  ok('A distance in the sketch’s bar that cannot be read is marked and said at once (CB-183)', r[0] && /^Offset: not a finite number/.test(r[1]) && !r[2], JSON.stringify(r));
  // (the bar's button that comes under the pointer: put there, so that the window's width does not decide it)
  { const c = await q.locator('#sketchCancel').boundingBox(), x = c.x + c.width / 2, y = c.y + c.height / 2; await J(([x2, y2]) => { const v = document.querySelector('#featureBar [data-click="btnVariables"]'); v.style.cssText = 'position:fixed;z-index:99;left:' + (x2 - 20) + 'px;top:' + (y2 - 12) + 'px;width:40px;height:24px'; }, [x, y]);
    await q.mouse.dblclick(x, y); await wait(300); r = await J(() => [!!window.JEKcad.app.sketch, document.getElementById('varsDialog').open]); const again = await b2open(x, y);
    async function b2open(x2, y2) { await wait(600); await q.mouse.click(x2, y2); await wait(200); return J(() => document.getElementById('varsDialog').open); }
    r.push(again); await J(() => { document.getElementById('varsDialog').close(); document.querySelector('#featureBar [data-click="btnVariables"]').style.cssText = ''; });
    ok('A double-click on a sketch’s Cancel presses nothing on the bar that follows it; one more click does (CB-178)', !r[0] && !r[1] && r[2], JSON.stringify(r)); }

  // an Add says what it joins, before OK
  { const d = block(60, 40, 10), top = newFeature(d, 'plane', { offset: '10' }); top.hide = true; d.features.push(top); const c = circleSketch(d, [15, 15], 4, { feature: top.id }); d.features.push(c); await load(d); await J(() => { const K = window.JEKcad; K.app.doc.parts[K.app.result.parts[0].id] = { name: 'Rail' }; K.changed(); }); await settle(); }
  await row(3); await start('extrude'); r = [await status()]; await q.click('#featureDialog button:text-is("New")'); await settle(); r.push(await status()); await cancel();
  ok('Add says which part the new shape is joined to (CB-202)', /^Ready: joined to Rail/.test(r[0]) && /^Makes 1 part/.test(r[1]), JSON.stringify(r));

  // a part chosen, its size changed and undone: still chosen, its figures those of the part as it is
  await load(block(60, 40, 10)); await J(() => { const K = window.JEKcad; K.checkpoint(); K.app.doc.features[1].depth = '12'; K.changed(); }); await settle();
  await q.click('.cad-part .nm'); await wait(400); const volSaid = () => J(() => { const m = document.getElementById('measure'); return m.hidden ? '' : (/Volume([\d ,.]+)/.exec(m.textContent) || [])[1]; });
  r = [await volSaid()]; await q.click('#btnUndo'); await settle(); await wait(200); r.push(await volSaid(), await J(() => window.JEKcad.app.sel.map(s => s.kind).join()));
  ok('Undo leaves the part that is chosen chosen, with its new figures (CB-197)', /28 ?800/.test(r[0]) && /24 ?000/.test(r[1]) && r[2] === 'part', JSON.stringify(r));

  // the list says what thread a hole has
  { const d = block(60, 40, 10), p2 = pointsSketch(d, [[15, 15]]); d.features.push(p2, newFeature(d, 'hole', { sketch: p2.id, kind: 'tapped', size: 'M6', end: 'through' })); await load(d); }
  r = await J(() => [...document.querySelectorAll('.cad-frow-f')].map(x => (x.querySelector('.cad-fthread') || {}).textContent || '').join('|'));
  ok('A tapped hole’s row in the list says its thread (CB-203)', r === '|||M6 tapped', r);

  // the sketch bar's menus show every tool's picture; the bar's menus fit a small window
  await J(() => window.JEKcad.editFeature(0)); await q.waitForFunction(() => window.JEKcad.app.sketch && window.JEKcad.app.sketch.F, null, { timeout: 15000 }); await settle();
  await q.click('.cad-caret'); await wait(150); r = await J(() => [...document.querySelectorAll('.cad-toolmenu:not([hidden]) [data-skpick] .ic')].map(x => getComputedStyle(x).opacity));
  ok('Every tool in the sketch bar’s menus has its picture (CB-198)', r.length > 1 && r.every(x => x === '1'), r.join()); await q.keyboard.press('Escape'); await J(() => window.JEKcad.cancelSketch()); await settle();
  await q.setViewportSize({ width: 1024, height: 540 }); await wait(200); await q.click('#btnViewMenu').catch(() => {}); await wait(200);
  r = await J(() => { const m = [...document.querySelectorAll('.rt-bar .rt-menu')].find(x => !x.hidden && x.offsetHeight > 100); return m ? [m.id, Math.round(m.getBoundingClientRect().bottom), m.scrollHeight > m.clientHeight, document.documentElement.scrollHeight] : null; });
  ok('The View menu stays inside a small window, and scrolls there (CB-199)', r && r[1] <= 540 && r[2] && r[3] <= 540, JSON.stringify(r)); await q.keyboard.press('Escape'); await q.setViewportSize({ width: 1400, height: 880 });
  ok('The panels threw nothing on the page', !qe.length, qe.join(' | '));
  await q.close();
}
