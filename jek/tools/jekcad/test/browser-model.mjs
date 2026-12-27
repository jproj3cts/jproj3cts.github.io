import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { newDoc, newFeature } from '../src/core/doc.js';
import { circleSketch, rectSketch } from './node/helpers.mjs';
/* What a click takes, what a feature says of itself, files brought in and the questions asked before something goes, each
   driven with the mouse and the keys (the CB numbers are the user simulator's ledger's, test/usersim/CAD-BUGS.md).
   Called by browser.mjs with its own browser, base address and ok. */
const FILES = fileURLToPath(new URL('./usersim/files/', import.meta.url));
const block = (w, h, t) => { const d = newDoc(), s = rectSketch(d, w, h); s.hide = true; d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], depth: String(t), op: 'new' })); return d; };
const near = (a, b, t) => Math.abs(a - b) <= t;

export async function checkModel(b, base, ok, shot) {
  const q = await b.newPage({ viewport: { width: 1400, height: 880 } }), qe = [];
  q.on('pageerror', e => qe.push(e.message));
  q.on('dialog', d => { qe.push('the browser’s own box: ' + d.message()); d.dismiss(); });
  await q.goto(base + '/jek/tools/jekcad.html?test');
  await q.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 });
  const J = (f, a) => q.evaluate(f, a), wait = ms => q.waitForTimeout(ms);
  const settle = async () => { await wait(300); await q.waitForFunction(() => window.JEKcad.regenIdle() && !window.JEKcad.app.busy, null, { timeout: 30000 }).catch(() => {}); await wait(150); };
  const load = async d => { await J(t => { const K = window.JEKcad; if (K.app.editing) K.closeDialog(); if (K.app.sketch) K.cancelSketch(); K.load(JSON.parse(t)); }, JSON.stringify(d)); await settle(); };
  const at = async w => { const r = await J(async w2 => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.project(w2); }, w), o = await q.locator('#over').boundingBox(); return [o.x + r[0], o.y + r[1]]; };
  const click = async (w, dx = 0, dy = 0) => { const c = await at(w); await q.mouse.move(c[0] + dx, c[1] + dy); await wait(60); await q.mouse.click(c[0] + dx, c[1] + dy); };
  const view = async v => { await J(k => window.JEKcad.viewFrom(k), v); await wait(600); };
  const text = s => J(k => { const e = document.querySelector(k); return e ? e.textContent : null; }, s);
  const said = () => J(() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.textContent : ''; });
  const cancel = async () => { if (await q.$('#featureCancel')) await q.click('#featureCancel'); await settle(); };
  const leave = async () => { await J(() => { if (window.JEKcad.app.sketch) window.JEKcad.cancelSketch(); }); await settle(); };
  const plane = () => J(() => { const S = window.JEKcad.app.sketch; return S ? S.f.plane : null; });

  /* ---------- what a click takes ---------- */
  await load(block(60, 40, 10)); await view('iso');
  await q.click('[data-feature="sketch"]'); await wait(150);
  await click([30, 0, 0], 0, 5); await settle();
  let r = [await plane(), await said()];
  await shot(q, 'model-face');
  ok('Sketch: a click just off a face takes the face, and says so (CB-86)', r[0] && r[0].kind === 'face' && /^Sketching on a face of Part 1/.test(r[1]), JSON.stringify(r));
  await leave();
  r = [];
  for (const k of ['top', 'front', 'right']) {
    // each plane's name, where it is written: by the plane's upper left corner
    const s = 18, c = { top: [-s, s, 0], front: [-s, 0, s], right: [0, -s, s] }[k];
    // (the view drawn back, so that none of the names is under the dialog)
    await view('iso'); { const m = await at([30, 20, 5]); await q.mouse.move(m[0], m[1]); await q.mouse.wheel(0, 500); await wait(300); }
    await q.click('[data-feature="sketch"]'); await wait(150); await shot(q, 'model-name-' + k);
    await click(c, 12, 9); await settle();
    r.push([k, ((await plane()) || {}).std, await said()]); await cancel(); await leave();
  }
  ok('Sketch: a click on a plane’s name takes that plane, and says which (CB-86)', r.every(x => x[0] === x[1] && new RegExp('^Sketching on the ' + x[0] + ' plane', 'i').test(x[2])), JSON.stringify(r));
  await view('iso');
  { const c = await at([6, 6, 10]); await q.mouse.dblclick(c[0], c[1]); await settle(); }
  r = await J(() => { const A = window.JEKcad.app; return [!!A.sketch, A.editing && A.editing.f.type]; });
  ok('A double-click on a face in front of a plane opens the feature that made the face, not a sketch on the plane (CB-86)', !r[0] && r[1] === 'extrude', JSON.stringify(r));
  await cancel(); await leave();
  await J(() => window.JEKcad.openFeature('plane')); await settle(); await click([30, 20, 10]); await settle();
  r = await text('#fs-ref'); ok('Plane’s box says which part’s face it is of (CB-86)', r === 'a face of Part 1', r);
  await cancel();

  // a region under the part, and one on its face
  { const d = block(60, 40, 10), top = newFeature(d, 'plane', { offset: '10' }); d.features.push(top, circleSketch(d, [30, 20], 6), circleSketch(d, [50, 30], 4, { feature: top.id })); await load(d); }
  await view('top');
  await J(() => { window.JEKcad.app.sel = []; }); await click([30, 20, 10]); await wait(150);
  r = await J(() => window.JEKcad.app.sel.map(s => s.kind)); await click([50, 30, 10]); await wait(150);
  const r2 = await J(() => window.JEKcad.app.sel.map(s => s.kind));
  ok('A click on a face takes the face, not a sketch’s region hidden under it; a region on the face is still taken (CB-111)', r.join() === 'face' && r2.join() === 'face,region', r.join() + ' | ' + r2.join());
  await q.keyboard.press('Escape'); await q.click('[data-feature="extrude"]'); await settle();
  await click([30, 20, 10]); await settle();
  r = await J(() => { const f = window.JEKcad.app.editing.f; return [f.faces.length, f.sketch]; });
  ok('Extrude: the same (CB-111)', r[0] === 1 && !r[1], JSON.stringify(r));
  await cancel();

  /* ---------- in a sketch ---------- */
  { const d = newDoc(), f = newFeature(d, 'sketch', { plane: { std: 'top' }, ents: [{ id: 'a', t: 'line', a: [0, 0], b: [40, 0] }, { id: 'b', t: 'line', a: [0, 20], b: [40, 20] }, { id: 'c', t: 'circle', c: [60, 10], r: 5 }], cons: ['a', 'b'].map((k, i) => ({ id: 'k' + k, t: 'fix', r: [{ e: 'a', k }], at: [40 * i, 0] })), dims: [] }); d.features.push(f); await load(d); }
  await J(() => window.JEKcad.editFeature(0)); await settle();
  const drag = async (from, to) => { const p = await at(from), z = await at(to); await q.mouse.move(p[0], p[1]); await q.mouse.down(); await q.mouse.move(z[0], z[1], { steps: 6 }); await q.mouse.up(); await wait(150); };
  await drag([20, 20, 0], [20, 30, 0]);
  await q.keyboard.press('Control+z'); await wait(150);
  const steps = () => J(() => { const S = window.JEKcad.sk, e = window.JEKcad.app.sketch.f.ents; return [S.undo.length, S.redoStack.length, e[0].a[0], e[0].b[1], e[1].a[1]].map(v => +v.toFixed(4)); });
  const s0 = await steps(); await drag([20, 0, 0], [25, 12, 0]); const s1 = await steps();
  ok('A drag of what is held makes no Undo step and leaves Redo as it was (CB-94)', s0[1] === 1 && s0.join() === s1.join(), s0.join() + ' | ' + s1.join());
  await q.keyboard.press('Control+y'); await wait(150); r = await steps();
  ok('and Redo still brings back what was undone (CB-94)', near(r[4], 30, 1.5), r.join());

  // the hint, tool by tool; and what it says of the dimension tool done as it says
  r = await J(() => { const K = window.JEKcad, out = {}; for (const t of ['dim', 'line', 'cline', 'mline', 'rect', 'crect', 'arect', 'slot', 'circle', 'circle3', 'ellipse', 'arc3', 'tarc', 'carc', 'polygon', 'cpolygon', 'spline', 'bezier', 'conic', 'point', 'text', 'use', 'usex', 'silh', 'pierce', 'trim', 'extend', 'split', 'fillet', 'chamfer', 'mirror', 'lpat', 'cpat', 'transform']) { K.setTool(t); out[t] = document.getElementById('hint').textContent; } K.setTool('select'); return out; });
  ok('Every sketch tool’s hint says what to click (CB-98)', Object.values(r).every(t => /(^|· )Click (?!to draw)/.test(t)) && /circle.*length.*between/.test(r.dim), JSON.stringify(Object.entries(r).filter(x => !/(^|· )Click (?!to draw)/.test(x[1]))));
  const dims = () => J(() => window.JEKcad.app.sketch.f.dims.map(d => d.t));
  await q.keyboard.press('Escape'); await q.keyboard.press('d'); await wait(100); await shot(q, 'model-hint');
  await click([65, 10, 0]); await wait(150); await click([70, 20, 0]); await wait(200); await q.keyboard.press('Enter'); await wait(200); const d1 = await dims();
  await click([20, 0, 0]); await wait(150); await click([20, 8, 0]); await wait(200); await q.keyboard.press('Enter'); await wait(250); const d2 = await dims(), t2 = await said();
  ok('The dimension tool does what its hint says: a circle or a line, then where the value goes (CB-98)', d1.length === 1 && d2.length === 2, JSON.stringify([d1, d2]));
  await q.keyboard.press('Control+z'); await wait(250);
  r = [await dims(), await said()];
  ok('What is said of a dimension that adds nothing goes when the dimension is undone (CB-95)', /^This dimension adds nothing/.test(t2) && r[0].length === 1 && !/adds nothing/.test(r[1]), JSON.stringify([t2, r]));
  await leave();

  // a picture put in while the view is close in on something small
  { const d = newDoc(); d.features.push(rectSketch(d, 6, 4)); await load(d); }
  await J(() => window.JEKcad.editFeature(0)); await settle();
  const choose = async (go, name) => { const w = q.waitForEvent('filechooser', { timeout: 8000 }); await go(); await (await w).setFiles(FILES + name); await wait(500); await settle(); };
  await choose(() => J(() => window.JEKcad.setTool('image')), 'photo.png'); await wait(500);
  r = await J(() => { const K = window.JEKcad, e = K.app.sketch.f.ents.find(x => x.t === 'image'), hh = e && e.w * e.ar; return e ? [[0, 0], [e.w, 0], [e.w, hh], [0, hh]].map(v => K.toScreen([e.c[0] + v[0], e.c[1] + v[1]])).map(s => s[0] >= 0 && s[1] >= 0 && s[0] <= K.view.w && s[1] <= K.view.h) : null; });
  await shot(q, 'model-picture');
  ok('A picture put in a sketch is all in view (CB-104)', r && r.every(Boolean), JSON.stringify(r));
  await q.click('#skEditCancel'); await leave();

  /* ---------- what a feature says of itself ---------- */
  { const d = block(60, 40, 10); d.features.push(circleSketch(d, [30, 20], 6)); await load(d); } await view('iso');
  await q.click('[data-feature="extrude"]'); await settle(); await q.fill('#fd-depth', '3'); await settle();
  const w1 = await text('#featureStatus'), n1 = await text('#partsCount');
  await q.fill('#fd-depth', '-4'); await settle(); const w2 = await text('#featureStatus');
  await q.fill('#fd-depth', '3'); await settle(); await q.click('#featureOk'); await settle();
  const row = await J(() => { const e = [...document.querySelectorAll('.cad-frow-f')].pop(); return e.outerHTML; });
  ok('An extrude that adds nothing says so before OK and in the list, with which way to try (CB-110)', /It adds nothing.*wrong way.*below 0/.test(w1) && !/nothing/.test(w2) && /It adds nothing/.test(row), JSON.stringify([w1, w2, row.slice(0, 300)]));
  await J(() => window.JEKcad.editFeature(1)); await settle(); await click([50, 30, 10]); await settle();
  r = [n1, await text('#partsCount')];
  ok('While a feature is open the list says the parts are those before it (CB-108)', /^\(1\) before Extrude/.test(r[0]) && /^\(0\) before /.test(r[1]), JSON.stringify(r));
  await cancel();
  await click([50, 30, 10]); await settle(); const m0 = await text('#measureTab');
  await J(() => window.JEKcad.editFeature(3)); await settle(); const m1 = await text('#measureTab'); await shot(q, 'model-before');
  ok('and so does the measurement of what is selected (CB-108)', m0 && !/before/.test(m0) && /before Extrude/.test(m1), JSON.stringify([m0, m1]));
  await cancel(); await q.keyboard.press('Escape');

  // a cut: seen inside the part, with an arrow the way it goes
  { const d = block(60, 40, 10), top = newFeature(d, 'plane', { offset: '10' }); top.hide = true; d.features.push(top, circleSketch(d, [30, 20], 6, { feature: top.id })); await load(d); } await view('iso');
  await q.click('[data-feature="extrude"]'); await settle(); await q.click('[data-key="op"][data-val="remove"]'); await q.fill('#fd-depth', '6'); await settle();
  const red = async w => { const p = await at(w); return J(([x, y]) => { const cv = document.getElementById('over'), o = cv.getBoundingClientRect(), k = cv.width / o.width, D = cv.getContext('2d').getImageData((x - o.x) * k - 2, (y - o.y) * k - 2, 5, 5).data; let n = 0; for (let i = 0; i < D.length; i += 4) if (D[i] > 180 && D[i + 1] < 90 && D[i + 2] < 90 && D[i + 3] > 200) n++; return n; }, p); };
  r = { down: await red([30, 20, 7]), up: await red([30, 20, 13]), thru: await J(() => { let n = 0; window.JEKcad.view.preview.traverse(o => { if (o.isLineSegments && o.material.isLineDashedMaterial) n++; }); return n; }) };
  await shot(q, 'model-cut');
  ok('A cut shows how deep it goes and which way before OK (CB-103)', r.down > 5 && !r.up && r.thru === 1, JSON.stringify(r));
  await q.fill('#fd-depth', '-6'); await settle(); r = [await red([30, 20, 7]), await red([30, 20, 13])];
  ok('and the arrow turns with it (CB-103)', !r[0] && r[1] > 5, r.join());
  await cancel();

  // up to a face, from above it
  { const d = block(60, 40, 10), up = newFeature(d, 'plane', { offset: '25' }); up.hide = true; d.features.push(up, circleSketch(d, [30, 20], 6, { feature: up.id })); await load(d); } await view('iso');
  await q.click('[data-feature="extrude"]'); await settle(); await q.selectOption('#fd-end', 'upto'); await settle(); await click([50, 5, 10]); await settle();
  const flip = () => J(() => document.getElementById('fd-flip').checked), up1 = [await flip(), await text('#featureStatus')];
  await q.click('[data-key="op"][data-val="remove"]'); await settle(); const up2 = await flip();
  await q.click('#fd-flip'); await settle(); await q.click('[data-key="op"][data-val="add"]'); await settle(); await q.click('[data-key="op"][data-val="remove"]'); await settle(); const up3 = await flip();
  ok('Up to face goes towards the face clicked, for an add and a cut, until Opposite direction is set by hand (CB-109)', up1[0] && !/nothing/.test(up1[1]) && !up2 && up3, JSON.stringify([up1, up2, up3]));
  await cancel();
  { const d = block(60, 40, 10), up = newFeature(d, 'plane', { offset: '25' }), c = circleSketch(d, [30, 20], 6, { feature: up.id }); up.hide = true; d.features.push(up, c, newFeature(d, 'extrude', { sketch: c.id, regions: [[30, 20]], end: 'upto', op: 'add' })); await load(d); } await view('iso');
  await J(() => window.JEKcad.editFeature(4)); await settle(); await q.click('#fs-upto'); await click([50, 5, 10]); await settle();
  ok('One already in the list keeps the way it was given (CB-109)', !await flip(), 'it was turned');
  await cancel();

  // one that makes nothing
  const flat = () => { const d = block(60, 40, 10), top = newFeature(d, 'plane', { offset: '10' }), c = circleSketch(d, [30, 20], 6, { feature: top.id }); top.hide = true; d.features.push(top, c); return { d, c }; };
  await load(flat().d); await view('iso');
  await q.click('[data-feature="extrude"]'); await settle(); await q.selectOption('#fd-end', 'upto'); await settle(); await click([50, 5, 10]); await settle();
  await q.click('#featureOk'); await settle();
  r = await J(() => [!!window.JEKcad.app.editing, window.JEKcad.app.doc.features.length, document.getElementById('featureStatus')?.textContent]); r.push(await said());
  await shot(q, 'model-nothing');
  ok('OK on a new feature that makes nothing asks for another choice (CB-114)', r[0] && r[1] === 4 && /makes nothing/.test(r[2]) && /Extrude makes nothing as it is/.test(r[3]), JSON.stringify(r));
  await q.selectOption('#fd-end', 'blind'); await settle(); await q.click('#featureOk'); await settle();
  r = await J(() => [!!window.JEKcad.app.editing, window.JEKcad.app.doc.features.length]); ok('and is taken once it makes something (CB-114)', !r[0] && r[1] === 5, r.join());
  { const ref = await J(async () => { const K = window.JEKcad, p = K.app.result.parts[0]; for (let i = 0; i < p.faceGroups.length / 2; i++) { const [x] = await K.kernel('refs', { picks: [{ part: p.id, kind: 'face', index: i }] }); if (x.type === 'plane' && Math.abs(x.pt[2] - 10) < 1e-6) return x; } return null; }), { d, c } = flat();
    d.features.push(newFeature(d, 'extrude', { sketch: c.id, regions: [[30, 20]], end: 'upto', upto: ref, op: 'add' })); await load(d); }
  await J(() => window.JEKcad.editFeature(4)); await settle(); const st = await text('#featureStatus'); await q.click('#featureOk'); await settle();
  ok('A saved one that makes nothing can still be left with OK (CB-114)', /makes nothing/.test(st) && !await J(() => !!window.JEKcad.app.editing), st);

  /* ---------- files brought in ---------- */
  await load(newDoc()); await J(() => { const K = window.JEKcad; K.checkpoint(); K.app.file.name = 'Two'; K.changed(); }); await settle(); await J(() => window.JEKcad.undo()); await settle();
  const state = () => J(() => { const A = window.JEKcad.app; return [A.doc.features.length, A.history.length, A.future.length, A.unsaved].join(); });
  await J(() => { window.JEKcad.app.unsaved = false; }); const f0 = await state(), says = {};
  for (const n of ['notes.txt', 'gasket.dxf', 'photo.png', 'broken.stl', 'empty.step']) { await choose(() => J(() => document.getElementById('btnOpen').click()), n); says[n] = [await said(), await state()]; }
  await shot(q, 'model-files');
  ok('A file that cannot be read leaves no feature and no Undo step, and Redo as it was (CB-100)', Object.values(says).every(x => x[1] === f0), JSON.stringify([f0, says]));
  ok('and says why: what JEKcad reads, or where a DXF and a picture go (CB-100, CB-105)', /STEP and STL/.test(says['notes.txt'][0]) && /into a sketch.*Insert a DXF drawing/.test(says['gasket.dxf'][0]) && /into a sketch/.test(says['photo.png'][0]) && /^Could not import broken/.test(says['broken.stl'][0]) && /^Could not import empty/.test(says['empty.step'][0]), JSON.stringify(says));
  r = await J(() => document.getElementById('btnImportStep').title); ok('Import’s tip says where a DXF goes (CB-105)', /DXF.*sketch/.test(r), r);
  await load(newDoc()); await choose(() => J(() => document.getElementById('btnImportStep').click()), 'cube.stl');
  await choose(() => J(() => document.getElementById('btnImportStep').click()), 'block.step');
  const names = () => J(() => [...document.querySelectorAll('#partsList .nm')].map(e => e.textContent));
  r = await names(); await J(() => window.JEKcad.undo()); await settle(); const back = await names();
  ok('A file of one part gives the part its name (CB-101)', r.join() === 'cube,block' && back.join() === 'cube', r.join() + ' | ' + back.join());

  /* ---------- asked before something goes ---------- */
  const ask = () => J(() => { const d = document.getElementById('askDialog'); return d && d.open ? [...d.querySelectorAll('button')].map(x => x.textContent).join('|') : ''; });
  const go = id => J(k => document.getElementById(k).click(), id), feats = () => J(() => window.JEKcad.app.doc.features.length);
  await load(block(20, 10, 5)); await go('btnNew'); await wait(200); await shot(q, 'model-new'); r = [await ask()];
  await q.keyboard.press('Escape'); await settle(); r.push(await ask(), await feats());
  await go('btnNew'); await wait(200);
  const dl = q.waitForEvent('download', { timeout: 8000 }).catch(() => null); await q.click('#askSave'); await q.click('#nameSave'); const file = await dl; await settle(); r.push(!!file && JSON.parse(readFileSync(await file.path(), 'utf8')).format, await feats());
  ok('New asks in the page’s own dialog, with Save in it: Escape keeps the document, Save downloads it and then starts anew (CB-107)', r[0] === 'Cancel|Save, then start new|Start new' && r[1] === '' && r[2] === 2 && r[3] === 'jekcad' && r[4] === 0, JSON.stringify(r));
  await load(block(20, 10, 5)); await go('btnNew'); await wait(200); await q.click('#askGo'); await settle(); r = [await feats()]; await J(() => window.JEKcad.undo()); await settle(); r.push(await feats());
  ok('and Start new does, with Undo back to it (CB-107)', r.join() === '0,2', r.join());
  await J(() => window.JEKcad.addTab('drawing')); await settle(); await J(() => window.JEKcad.addSheet()); await settle();
  const sheets = () => J(() => window.JEKcad.app.file.tabs.filter(t => t.kind === 'drawing').map(t => t.sheets.length).join());
  await q.click('#drwSheetDel'); await wait(200); r = [await ask(), await sheets()]; await q.click('#askNo'); await wait(200); r.push(await sheets()); await q.click('#drwSheetDel'); await wait(200); await q.click('#askGo'); await settle(); r.push(await sheets());
  ok('Deleting a sheet asks the same way (CB-107)', r.join() === 'Cancel|Save, then delete|Delete,2,2,1', r.join());
  await q.click('[title="Delete this tab"]'); await wait(200); r = [await ask(), await sheets()]; await q.click('#askGo'); await settle(); r.push(await sheets());
  ok('and deleting a tab (CB-107)', r.join() === 'Cancel|Save, then delete|Delete,1,', r.join());
  ok('None of it raised an error, or the browser’s own box', !qe.length, qe.join(' | '));
  await q.close();
}
