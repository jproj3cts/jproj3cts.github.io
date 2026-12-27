import { newDoc, newFeature, prepareDoc } from '../src/core/doc.js';
import { circleSketch, pointsSketch, rectSketch } from './node/helpers.mjs';
/* The owner's decisions of 24 Dec 2026 on holes and parts, each driven with the mouse (the CB numbers are the user
   simulator's ledger's, test/usersim/CAD-BUGS.md). Called by browser.mjs with its own browser, base address and ok. */
const block = (w, h, t) => { const d = newDoc(), s = rectSketch(d, w, h); s.hide = true; d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], depth: String(t), op: 'new' })); return d; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

export async function checkHoles(b, base, ok, shot) {
  const q = await b.newPage({ viewport: { width: 1400, height: 880 } }), qe = [];
  q.on('pageerror', e => qe.push(e.message)); q.setDefaultTimeout(8000);
  await q.goto(base + '/jek/tools/jekcad.html?test');
  await q.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 });
  const J = (f, a) => q.evaluate(f, a), wait = ms => q.waitForTimeout(ms);
  const settle = async () => { await wait(300); await q.waitForFunction(() => window.JEKcad.regenIdle() && !window.JEKcad.app.busy, null, { timeout: 60000 }).catch(() => {}); await wait(150); };
  const load = async d => { await J(t => { const K = window.JEKcad; if (K.app.editing) K.closeDialog(); if (K.app.sketch) K.cancelSketch(); K.app.sel = []; K.load(JSON.parse(t)); }, JSON.stringify(d)); await settle(); };
  const at = async w => { const o = await q.locator('#over').boundingBox(), p = await J(async w2 => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.project(w2); }, w); return [o.x + p[0], o.y + p[1]]; };
  const click = async w => { const c = await at(w); await q.mouse.move(c[0] - 3, c[1]); await q.mouse.move(c[0], c[1]); await wait(80); await q.mouse.click(c[0], c[1]); await settle(); };
  const press = async sel => { const e = await q.$(sel); if (e) await e.click(); await settle(); return !!e; };
  const view = async v => { await J(k => window.JEKcad.viewFrom(k), v); await wait(600); };
  const start = async t => { await q.click('[data-feature="' + t + '"]'); await settle(); };
  const okay = () => press('#featureOk'), cancel = () => press('#featureCancel');
  const text = id => J(k => (document.getElementById(k) || {}).textContent || '', id);
  const vol = () => J(() => window.JEKcad.app.result.parts.reduce((s, x) => s + x.volume, 0));
  const kinds = () => J(() => window.JEKcad.app.doc.features.map(f => f.type).join());
  const steps = () => J(() => window.JEKcad.app.history.length);
  const undo = async () => { await q.keyboard.press('Control+z'); await settle(); };
  const pts = i => J(k => window.JEKcad.app.doc.features[k].ents.filter(e => e.t === 'point').map(e => e.c.join()).join(' '), i);
  const tool = () => J(() => { const p = window.JEKcad.app.result.preview; return !!p && !!p.tool; });
  const one = Math.PI * 6.25 * 10;                                     // what a hole of 5 through a plate of 10 takes
  let r, r2;

  /* ---------- a hole where the face is clicked (CB-145) ---------- */
  await load(block(60, 40, 10)); await view('iso'); const n0 = await steps();
  await start('hole'); r = [await text('fs-sketch'), await tool()];
  await click([30.4, 20.3, 10]); r2 = await J(() => { const E = window.JEKcad.app.editing; return [E.made && E.made.ents.map(e => e.c.join()).join(' '), (E.made || {}).plane && E.made.plane.kind]; });
  ok('Hole: a click on a face puts a hole there, its middle taken when near, and shows it at once (CB-145)', r[0] === 'Click the face where the hole goes' && !r[1] && r2[0] === '30,20' && r2[1] === 'face' && await tool() && await kinds() === 'sketch,extrude', JSON.stringify([r, r2]));
  await click([50, 12, 10]); await click([50, 30, 10]); await shot(q, 'holes-three'); await wait(300);
  r = await text('fs-sketch'); await click([50, 30, 10]); r2 = await text('fs-sketch');
  ok('… each click more is one more, and a click on one takes it off (CB-145)', /^3 holes/.test(r) && /^2 holes/.test(r2), JSON.stringify([r, r2]));
  await okay(); r = [await kinds(), await vol(), await steps(), await pts(2)];
  ok('… OK makes them by an ordinary sketch before the Hole, one step for Undo (CB-145)', r[0] === 'sketch,extrude,sketch,hole' && near(r[1], 24000 - 2 * one, 0.1) && r[2] === n0 + 1 && /^30,20 50,1[12]/.test(r[3]), JSON.stringify(r));
  await undo(); r = [await kinds(), await vol()]; await q.keyboard.press('Control+y'); await settle(); r.push(await kinds());
  ok('… which takes both away, and Redo puts both back (CB-145)', r[0] === 'sketch,extrude' && near(r[1], 24000, 0.1) && r[2] === 'sketch,extrude,sketch,hole', JSON.stringify(r));
  // the hole opened again: one more point, in the same sketch, one step
  await J(() => window.JEKcad.editFeature(3)); await settle(); await click([10, 32, 10]).catch(() => {}); await click([42, 32, 10]); const s1 = await steps(); await cancel(); r = [(await pts(2)).split(' ').length];
  await J(() => window.JEKcad.editFeature(3)); await settle(); await click([42, 32, 10]); await okay(); r.push((await pts(2)).split(' ').length, await steps() - s1, await vol(), await kinds()); await undo(); r.push((await pts(2)).split(' ').length);
  ok('A Hole opened again keeps its sketch: a click adds a point to it, Cancel leaves it, Undo is one step (CB-145)', r[0] === 2 && r[1] === 3 && r[2] === 1 && near(r[3], 24000 - 3 * one, 0.1) && r[4] === 'sketch,extrude,sketch,hole' && r[5] === 2, JSON.stringify(r));
  // a new one: nothing drilled is taken again, and it starts as the last was set
  await J(() => { const K = window.JEKcad, f = K.app.doc.features[3]; K.checkpoint(); Object.assign(f, { kind: 'cbore', dia: '4', cbDia: '7', cbDepth: '2', end: 'blind', depth: '6' }); K.changed(); }); await settle();
  await start('hole'); r = await J(() => { const f = window.JEKcad.app.editing.f; return [f.sketch, f.kind, f.dia, f.cbDia, f.cbDepth, f.end, f.depth].join(); });
  ok('A new Hole takes no sketch already drilled, and starts with the size and kind of the last one (CB-144)', r === ',cbore,4,7,2,blind,6', r);
  // another face while one is in use: asked in the panel
  await click([42, 32, 10]); await click([60, 30, 5]); r = [await text('holeOther'), await text('fs-sketch')]; await shot(q, 'holes-other');
  const also = await press('#holeAlso'); r2 = [await kinds(), await J(() => { const E = window.JEKcad.app.editing; return E && E.made ? E.made.ents.length + E.made.plane.kind : ''; })];
  ok('A click on another face keeps what is placed and asks: a new Hole there is one button (CB-145)', /another face/.test(r[0]) && /^1 hole/.test(r[1]) && also && r2[0] === 'sketch,extrude,sketch,hole,sketch,hole' && r2[1] === '1face', JSON.stringify([r, r2]));
  await cancel();
  ok('Cancel takes the sketch made for a Hole with it (CB-145)', await kinds() === 'sketch,extrude,sketch,hole,sketch,hole', await kinds());
  // a face chosen first; a double-click is one hole; OK and Undo
  await load(block(60, 40, 10)); await view('iso'); await click([48, 14, 10]); await start('hole');
  r = await text('fs-sketch'); await cancel(); await start('hole'); { const c = await at([48, 14, 10]); await q.mouse.dblclick(c[0], c[1], { delay: 40 }); await settle(); } r2 = await text('fs-sketch');
  ok('Hole with a face already chosen is where it was clicked, and a double-click makes one hole, not none (CB-145)', /^1 hole/.test(r) && /^1 hole/.test(r2), JSON.stringify([r, r2]));
  // the way to its sizes: the sketch, with Dimension in hand; a distance to the part's edge, which shows on the model (CB-187)
  await press('#holeSizes'); await wait(700); r = await J(() => [window.JEKcad.sketchOn(), window.JEKcad.sk.tool]);
  const uv = async w => { const o = await q.locator('#over').boundingBox(), c = await J(async x => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.toScreen(x); }, w); return [o.x + c[0], o.y + c[1]]; };
  const pt = await J(() => (window.JEKcad.app.sketch ? window.JEKcad.app.sketch.f.ents.find(e => e.t === 'point').c : null));
  // (the point, the edge, and a third click where the value goes)
  if (pt) { for (const w of [pt, [30, 0], [pt[0] + 6, pt[1] / 2]]) { const c = await uv(w); await q.mouse.move(c[0], c[1]); await wait(80); await q.mouse.click(c[0], c[1]); await wait(200); }
    if (await q.waitForSelector('#dimInput').catch(() => null)) { await q.fill('#dimInput', '12'); await q.keyboard.press('Enter'); await wait(300); } }
  const label = () => J(() => { const K = window.JEKcad, d = K.app.sketch && K.app.sketch.f.dims.find(x => x.x === '12'), L = d && (K.sk.labels || []).find(x => x.item && x.item.id === d.id); return L ? [(L.x0 + L.x1) / 2, (L.y0 + L.y1) / 2] : null; }), inSk = await label();
  await press('#sketchOk'); await view('top'); await J(() => { window.JEKcad.app.sel = []; }); await q.click('.cad-frow-f[data-i="3"] .nm'); await wait(300);
  const shown = () => J(() => { const K = window.JEKcad, f = K.app.doc.features[2]; return (K.sk.mlabels || []).map(L => ({ x: (f.dims.find(d => d.id === L.dim) || {}).x, at: [(L.x0 + L.x1) / 2, (L.y0 + L.y1) / 2] })); });
  r2 = await shown(); await shot(q, 'holes-dims');
  ok('“Set its exact place…” opens the hole’s sketch with Dimension in hand (CB-145)', r[0] && r[1] === 'dim' && !!inSk, JSON.stringify([r, inSk]));
  ok('A dimension to an edge of the part shows on the model as the sketch’s others do (CB-187)', r2.length === 1 && r2[0].x === '12', JSON.stringify(r2));
  if (r2[0]) { const o = await q.locator('#over').boundingBox(); await q.mouse.dblclick(o.x + r2[0].at[0], o.y + r2[0].at[1], { delay: 40 }); if (await q.waitForSelector('#dimInput').catch(() => null)) { await q.fill('#dimInput', '9'); await q.keyboard.press('Enter'); } await settle(); }
  r = await J(() => { const f = window.JEKcad.app.doc.features[2]; return f && f.dims ? [f.dims.map(d => d.x).join(), f.ents.find(e => e.t === 'point').c[1]] : []; });
  ok('… and a double-click on it types it again: the hole moves (CB-187)', /\b9\b/.test(r[0]) && near(r[1], 9, 1e-3), JSON.stringify(r));

  /* ---------- the way a new hole goes (CB-1) ---------- */
  { const d = block(60, 40, 10); d.features.push(pointsSketch(d, [[40, 20]])); await load(d); } await start('hole');
  r = [await J(() => (document.getElementById('fd-flip') || {}).checked), await text('featureStatus')]; await okay(); r.push(await vol());
  ok('A new Hole on a point on the plane the block stands on is drilled up into the block (CB-1)', r[0] === true && r[1] === 'Ready' && near(r[2], 24000 - one, 0.1), JSON.stringify(r));
  { const d = block(60, 40, 10); d.features.push(pointsSketch(d, [[40, 20]])); await load(d); } await start('hole'); await q.fill('#fd-dia', '6'); await q.press('#fd-dia', 'Enter'); await settle();
  r = [await kinds(), await vol()];
  ok('… OK pressed as its size is typed too (CB-1)', /hole$/.test(r[0]) && near(r[1], 24000 - Math.PI * 90, 0.1), JSON.stringify(r));

  /* ---------- a part and its own face (CB-99) ---------- */
  await load(block(60, 40, 10)); await view('iso'); await q.click('.cad-part .nm'); await wait(300); await click([45, 20, 10]);
  r = [await J(() => window.JEKcad.app.sel.map(s => s.kind).join()), await text('measure')]; await click([60, 20, 5]); r.push(await J(() => window.JEKcad.app.sel.map(s => s.kind).join()));
  ok('A face of a part chosen whole takes the part’s place, and a second face joins it (CB-99)', r[0] === 'face' && !/Minimum distance/.test(r[1]) && r[2] === 'face,face', JSON.stringify(r));

  /* ---------- the parts' colours (CB-200, CB-52) ---------- */
  const three = () => { const d = newDoc(); for (const x of [0, 30]) { const s = rectSketch(d, 20, 20, null, [x, 0]); s.hide = true; s.cons = []; s.dims = []; for (const e of s.ents) for (const k of ['a', 'b']) if (e[k] && e[k][0] > x) e[k][0] = x + 20; for (const e of s.ents) for (const k of ['a', 'b']) if (e[k] && e[k][1] > 0) e[k][1] = 20; d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[x + 5, 5]], depth: '20', op: 'new' })); } return d; };
  const pixel = async w => { const c = await at(w), o = await q.locator('#over').boundingBox(); await q.mouse.move(5, 5); await wait(250); const png = (await q.screenshot({ clip: { x: c[0] - 2, y: c[1] - 2, width: 4, height: 4 } })).toString('base64'); void o; return J(async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const k = document.createElement('canvas'); k.width = k.height = 4; const x = k.getContext('2d'); x.drawImage(i, 0, 0); return [...x.getImageData(1, 1, 1, 1).data.slice(0, 3)]; }, png); };
  const orange = c => c[0] > c[2] + 60 && c[0] > c[1] + 20;
  await load(three()); await view('top'); r = [await pixel([40, 10, 20])]; { const d = three(); delete d.palette; await load(d); } await view('top'); r.push(await pixel([40, 10, 20]));
  ok('The second part of a new document is not the orange of what is chosen; one saved before keeps its colour (CB-200)', !orange(r[0]) && orange(r[1]), JSON.stringify(r));
  await load(three()); await view('top'); await q.click('.cad-part .nm >> nth=1'); await wait(300); r = [await pixel([40, 10, 20])];
  await J(() => { const c = document.querySelectorAll('.cad-part input[type="color"]')[1]; c.value = '#2f6fdf'; c.dispatchEvent(new Event('change', { bubbles: true })); }); await settle(); r.push(await pixel([40, 10, 20]), await J(() => window.JEKcad.app.sel.length)); await shot(q, 'holes-colour');
  ok('A part chosen is orange; given another colour, it shows that colour and stays chosen (CB-52)', orange(r[0]) && r[1][2] > r[1][0] + 40 && r[2] === 1, JSON.stringify(r));
  await J(() => { window.JEKcad.app.sel = []; window.JEKcad.selectPick(null); });

  /* ---------- the section (CB-150) ---------- */
  await load(block(60, 40, 10)); r = []; await J(() => document.getElementById('btnSection').click()); await wait(200);
  const sec = () => J(() => [document.getElementById('secAtBox').value, +window.JEKcad.view.section.o.map(Math.abs).reduce((a, c) => a + c).toFixed(3), +document.getElementById('secAt').min, +document.getElementById('secAt').max]);
  for (const v of ['front', 'top', 'right']) { await q.selectOption('#secPlane', v); await wait(150); r.push(await sec()); }
  await J(() => document.getElementById('btnSection').click());
  ok('A section opens through the middle of the part, on each of its planes, its slider over the whole of it (CB-150)', r.map(x => x.slice(0, 2).join()).join(' ') === '-20,20 5,5 30,30' && [[-40, 0], [0, 10], [0, 60]].every(([lo, hi], i) => r[i][2] <= lo && r[i][3] >= hi), JSON.stringify(r));

  /* ---------- shapes inside shapes (CB-163) ---------- */
  const rings = rs => { const d = newDoc(), s = circleSketch(d, [0, 0], 30); s.dims = []; s.ents = rs.map(x => ({ id: 'c' + x, t: 'circle', c: [0, 0], r: x })); d.features.push(s); prepareDoc(d); return d; };
  const rows = () => J(() => [...document.querySelectorAll('#nestAsk .cad-nest')].map(e => e.textContent).join());
  await load(rings([30, 20, 10])); await view('top'); await start('extrude'); r = [await rows(), await tool()]; await shot(q, 'holes-nested');
  await press('[data-nest="2"]'); r.push(await rows()); await click([0, 0, 0]); r.push(await rows()); await okay(); r.push(await vol());
  ok('Extrude of three outlines, one in another, asks: each region said taken or left out, ticked in the panel or clicked in the view (CB-163)', r[0] === 'taken,left out,taken' && r[1] && r[2] === 'taken,taken,taken' && r[3] === 'taken,taken,left out' && near(r[4], Math.PI * 8000, 1), JSON.stringify(r));
  r = []; for (const x of [[30], [30, 20]]) { await load(rings(x)); await start('extrude'); r.push(await rows(), await text('featureStatus')); await cancel(); }
  await load(rings([30, 20, 10])); await start('extrude'); await okay(); r.push(await vol()); await J(() => window.JEKcad.editFeature(1)); await settle(); r.push(await rows()); await cancel();
  ok('… one outline, or one with a hole in it, is not asked about; OK takes what is shown; a saved one is not asked again (CB-163)', r.slice(0, 4).join('|') === '|Makes 1 part||Makes 1 part' && near(r[4], Math.PI * 6000, 1) && r[5] === '', JSON.stringify(r));
  ok('No page errors with holes and parts', !qe.length, qe.join(' | '));
  await q.close();
}
