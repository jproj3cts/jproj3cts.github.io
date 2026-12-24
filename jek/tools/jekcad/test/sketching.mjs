/* The sketcher with a real mouse and keys (called by browser.mjs): undo and redo from the arrows and the menu, sizes
   typed while a shape is drawn, a sketch opened again, constraints refused, Cancel taken back, Delete in the menu, the
   hint line and what the fillet says. Each check is a sketch of its own. */
import { newDoc, newFeature } from '../src/core/doc.js';
import { rectSketch } from './node/helpers.mjs';

const near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;
export async function checkSketching(b, base, ok, settled, shot) {
  const p = await b.newPage({ viewport: { width: 1400, height: 880 } }), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.goto(base + '/jek/tools/jekcad.html?test');
  await p.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 }).catch(() => {});
  const inSketch = async () => { await p.waitForFunction(() => window.JEKcad.app.sketch && window.JEKcad.app.sketch.F && !window.JEKcad.view.anim && !window.JEKcad.view.dirty, null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(150); };
  const load = async d => { await p.evaluate(t => window.JEKcad.load(JSON.parse(t)), JSON.stringify(d || newDoc())); await settled(p); };
  const fresh = async () => { await load(); await p.click('[data-feature="sketch"]'); await p.click('.cad-frow-p[data-plane="top"]'); await inSketch(); };
  const at = async uv => { const r = await p.evaluate(u => window.JEKcad.toScreen(u), uv), o = await p.locator('#over').boundingBox(); return [o.x + r[0], o.y + r[1]]; };
  const move = async uv => { const q = await at(uv); await p.mouse.move(q[0], q[1], { steps: 3 }); };
  const click = async (uv, o) => { const q = await at(uv); await p.mouse.move(q[0], q[1], { steps: 3 }); await p.mouse.click(q[0], q[1], o); };
  const pick = async (group, id) => { await p.click('[data-skgroup="' + group + '"]'); await p.click('[data-skpick="' + id + '"]'); };
  const type = async (...xs) => { for (const x of xs) { await p.keyboard.type(x); await p.keyboard.press('Enter'); } };
  const sk = () => p.evaluate(() => { const s = window.JEKcad.app.sketch; return s && { ents: s.f.ents, cons: s.f.cons, dims: s.f.dims, tool: window.JEKcad.sk.tool, draft: !!window.JEKcad.sk.draft, sel: window.JEKcad.sk.sel.length, defined: window.JEKcad.sk.defined.size }; });
  const said = () => p.evaluate(() => document.getElementById('toast').textContent), quiet = () => p.evaluate(() => { document.getElementById('toast').textContent = ''; });
  // where a dimension's value is, by what was typed for it
  const label = async x => { await p.waitForFunction(() => !window.JEKcad.view.dirty && !window.JEKcad.view.anim); const r = await p.evaluate(v => { const J = window.JEKcad, d = J.app.sketch.f.dims.find(z => z.x === v), l = d && J.sk.labels.find(z => z.item.id === d.id); return l && [(l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2]; }, x), o = await p.locator('#over').boundingBox(); return r && [o.x + r[0], o.y + r[1]]; };
  const dimsOf = s => s.dims.map(d => d.t + '=' + d.x).join();
  // the arrows, and the Edit menu's rows, as they look once the menu is open
  const live = async () => { await p.click('#btnEdit'); const r = await p.evaluate(() => { const on = q => !(document.querySelector(q) || { disabled: true }).disabled; return { u: on('#btnUndo'), mu: on('#editMenu [data-click="btnUndo"]'), r: on('#btnRedo'), mr: on('#editMenu [data-click="btnRedo"]'), del: on('#btnDelete') }; }); await p.click('#btnEdit'); return [r.u === r.mu && r.r === r.mr ? 'agree' : 'differ', r.u ? 'undo' : '', r.r ? 'redo' : '', r.del ? 'delete' : ''].filter(Boolean).join(' '); };
  const menu = async sel => { await p.click('#btnEdit'); await p.click('#editMenu ' + sel); };
  const section = async (name, fn) => { try { errs.length = 0; await fn(); if (errs.length) ok(name + ': no errors on the page', false, errs.join(' | ')); } catch (err) { ok(name, false, err.message.split('\n').slice(0, 3).join(' ')); await p.keyboard.press('Escape').catch(() => {}); } };

  await section('Undo and Redo in a sketch', async () => {
    await load();
    const empty = await live();
    await fresh();
    const none = await live();
    await p.keyboard.press('r'); await click([5, 5]); await move([20, 15]); await type('40', '20');
    const drawn = await live(), n1 = (await sk()).ents.length;
    await p.click('#btnUndo'); const s2 = await sk(), undone = await live();
    await p.click('#btnRedo'); const n3 = (await sk()).ents.length;
    await menu('[data-click="btnUndo"]'); const n4 = (await sk()).ents.length;
    await menu('[data-click="btnRedo"]'); const s5 = await sk();
    ok('Undo and Redo in a first sketch, by the arrows and by the Edit menu: a typed rectangle goes and comes back with its sizes; the arrows and the menu are live and grey together, in the sketch and on an empty page (CB-31, CB-59)',
      empty === 'agree' && none === 'agree' && drawn === 'agree undo' && n1 === 4 && s2.ents.length === 0 && undone === 'agree redo' && n3 === 4 && n4 === 0 && s5.ents.length === 4 && dimsOf(s5) === 'len=40,len=20', JSON.stringify([empty, none, drawn, n1, s2.ents.length, undone, n3, n4, dimsOf(s5)]));
    // a new dimension given up leaves no step behind; a chain of lines undone lets go of the line that went
    await p.keyboard.press('s'); await click([25, 5]); await p.keyboard.press('d'); await click([25, 5]); await click([25, 5]);
    await p.waitForSelector('#dimInput'); await p.keyboard.press('Escape');
    const steps = await p.evaluate(() => window.JEKcad.sk.undo.length);
    await p.keyboard.press('l'); await click([-10, 5]); await click([-20, 12]); await p.click('#btnUndo');
    const chain = await sk();
    ok('A dimension given up with Esc leaves no empty step for Undo; a line undone while its chain goes on takes the chain with it', steps === 1 && chain.ents.length === 4 && !chain.draft, JSON.stringify([steps, chain.ents.length, chain.draft]));
  });

  await section('Cancel taken back', async () => {
    await fresh();
    await p.keyboard.press('l'); await click([10, 5]); await click([30, 12]); await p.keyboard.press('Escape'); await quiet();
    await p.click('#sketchCancel'); await settled(p);
    const gone = await p.evaluate(() => ({ sketch: window.JEKcad.sketchOn(), n: window.JEKcad.app.doc.features.length })), msg = await said(), lit = await live();
    await p.click('#btnUndo'); await inSketch();
    const back = await sk(), st = await p.evaluate(() => window.JEKcad.sk.undo.length);
    await p.click('#sketchOk'); await settled(p);
    const kept = await p.evaluate(() => window.JEKcad.app.doc.features.map(f => f.ents.length).join());
    // a sketch opened, changed and cancelled is as it was; the keys bring the change back. One only looked at adds no step
    const h0 = await p.evaluate(() => window.JEKcad.app.history.length);
    await p.dblclick('.cad-frow-f[data-i="0"]'); await inSketch(); await p.click('#sketchCancel'); await settled(p);
    const looked = await p.evaluate(() => window.JEKcad.app.history.length) - h0;
    await p.dblclick('.cad-frow-f[data-i="0"]'); await inSketch(); await p.keyboard.press('c'); await click([-20, -10]); await click([-14, -10]);
    await p.click('#sketchCancel'); await settled(p);
    const was = await p.evaluate(() => window.JEKcad.app.doc.features[0].ents.length);
    await p.keyboard.press('Control+z'); await inSketch(); const again = await sk();
    await p.click('#sketchCancel').catch(() => {}); await settled(p);
    ok('Cancel in a sketch with changes says that Undo brings them back, and it does: the sketch is open again as it was left, with its own undo; a sketch only looked at leaves no step (CB-23)',
      !gone.sketch && gone.n === 0 && /Undo/.test(msg) && lit === 'agree undo' && back && back.ents.length === 1 && st === 1 && kept === '1' && looked === 0 && was === 1 && again && again.ents.length === 2, JSON.stringify([gone, msg, lit, back && back.ents.length, st, kept, looked, was, again && again.ents.length]));
  });

  await section('Sizes typed while drawing', async () => {
    const cam = () => p.evaluate(() => JSON.stringify(window.JEKcad.project([10, 0, 0]).concat(window.JEKcad.project([0, 10, 10])).map(v => Math.round(v))));
    const doc = newDoc(); doc.variables.push({ name: 'width', expr: '24 mm', kind: 'len' });
    await load(doc); await p.click('[data-feature="sketch"]'); await p.click('.cad-frow-p[data-plane="top"]'); await inSketch();
    const view0 = await cam();
    // a slot: its length by a variable, then its width in the box that follows
    await pick('rect', 'slot'); await click([-30, 20]); await move([-15, 20]); await type('#width'); const next = await p.evaluate(() => (document.getElementById('sizeInput') || {}).placeholder); await type('6');
    let s = await sk(); const slot = s && s.ents.find(e => e.k && e.t === 'line'), arc = s && s.ents.find(e => e.t === 'arc');
    ok('A slot is sized as it is drawn: #width and Enter for its length, then its width; both are its dimensions (CB-32)', s && next === 'Width' && slot && near(slot.b[0] - slot.a[0], 24) && near(arc.r, 3) && dimsOf(s) === 'len=#width,pl=6', JSON.stringify([next, s && dimsOf(s), slot, arc && arc.r]));
    const n0 = s.ents.length;
    // an ellipse: 30 across one way; Enter with it half drawn does not close the sketch; then 5 the other
    await pick('circle', 'ellipse'); await click([20, 20]); await move([30, 20]); await p.keyboard.press('Enter'); const open = !!(await sk()), warn = await said();
    await type('30'); const view1 = await cam(); await type('5');
    s = await sk(); const el = s && s.ents.find(e => e.t === 'ellipse');
    ok('An ellipse takes its two half-widths as it is drawn; the digits do not turn the view, and Enter with it half drawn says so and leaves the sketch open (CB-32)', open && /still being drawn/.test(warn) && view1 === view0 && el && near(el.rx, 30) && near(el.ry, 5), JSON.stringify([open, warn, view0, view1, el]));
    const made = async (group, id, clicks, to, sizes) => { if (group) await pick(group, id); else await p.keyboard.press(id); const n = (await sk()).ents.length; for (const c of clicks) await click(c); await move(to); await type(...sizes); const z = await sk(), es = z.ents.slice(n); return { es, dims: z.dims.filter(d => d.r.every(r => es.some(e => e.id === r.e))).map(d => d.t + '=' + d.x).join(), draft: z.draft }; };
    const pg = await made(null, 'g', [[-30, -15]], [-25, -15], ['8']), cp = await made('polygon', 'cpolygon', [[0, -15]], [5, -15], ['(4+3)']);
    const ar = await made('rect', 'arect', [[15, -20]], [25, -16], ['12', '4']), a3 = await made('arc3', 'arc3', [[-30, 5]], [-20, 5], ['10', '7']);
    const c3 = await made('circle', 'circle3', [[35, -20], [45, -20]], [40, -15], ['14']), ca = await made('arc3', 'carc', [[0, 5]], [5, 5], ['6']); await click([0, 12]);
    s = await sk(); const arcC = s.ents[s.ents.length - 1];
    const lens = e => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
    ok('A polygon, an aligned rectangle, arcs and a 3-point circle take their sizes as they are drawn too (CB-32)',
      near(pg.es[pg.es.length - 1].r, 8) && pg.dims === 'rad=8' && near(cp.es[cp.es.length - 1].r * Math.cos(Math.PI / 6), 7) && cp.dims === 'pl=(4+3)' && near(lens(ar.es[0]), 12) && near(lens(ar.es[1]), 4) && ar.dims === 'len=12,len=4'
      && near(a3.es[0].r, 7) && a3.dims === 'dist=10,rad=7' && near(c3.es[0].r, 7) && c3.dims === 'dia=14' && ca.draft && arcC.t === 'arc' && near(arcC.r, 6) && s.dims[s.dims.length - 1].x === '6', JSON.stringify([pg.dims, cp.dims, ar.dims, a3.dims, a3.es[0], c3.dims, c3.es[0], ca, arcC]));
    // a spline has no size: a digit says so and does not turn the view; the arc's radius too small for its ends is refused in the box
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await pick('spline', 'spline'); await click([-40, -30]); await move([-30, -30]); await p.keyboard.press('3'); const view2 = await cam(), none = await said(), stays = (await sk()).draft;
    await p.keyboard.press('Escape'); await pick('arc3', 'arc3'); await click([-5, 25]); await click([5, 25]); await move([0, 30]); await type('2'); const small = await said(); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
    ok('A digit typed where there is no size to give does not turn the view and says so; a radius too small for the arc’s ends says the least it can be (CB-32)', view2 === view0 && /No size/.test(none) && stays && /at least 5\b/.test(small) && s.ents.length > n0, JSON.stringify([view2 === view0, none, stays, small]));
    // the length and the angle by the pointer as a line is drawn
    await p.keyboard.press('l'); await p.keyboard.down('Shift'); await click([-40, -20]); await move([-30, -10]); const ro = await p.evaluate(() => window.JEKcad.sk.readout); await p.keyboard.up('Shift');
    const deg = /^([\d.]+) mm · ([\d.]+)°$/.exec(ro || '');
    ok('A line’s angle shows beside its length as it is drawn (CB-67)', deg && near(+deg[1], 14.14, 0.4) && near(+deg[2], 45, 1.5), String(ro));
    if (shot) await shot(p, 'jekcad-line-angle');
  });

  await section('A sketch opened again', async () => {
    const d = newDoc(); d.variables.push({ name: 'width', expr: '40 mm', kind: 'len' });
    const s1 = rectSketch(d, '#width', 20); d.features.push(s1);
    await load(d); await p.dblclick('.cad-frow-f[data-i="0"]'); await inSketch(); await p.click('#sketchOk'); await settled(p);
    // the variable changed in its table; the sketch opened: its size and its lines are the new ones
    await menu('#btnVariables'); await p.fill('[data-var="expr"]', '60 mm'); await p.keyboard.press('Tab'); await settled(p); await p.click('#varsClose');
    await p.dblclick('.cad-frow-f[data-i="0"]'); await inSketch();
    let s = await sk(); const shown = [s.dims[0].v, s.ents[0].b[0]], tool = s.tool;
    // and changed again with the sketch open
    await menu('#btnVariables'); await p.fill('[data-var="expr"]', '50 mm'); await p.keyboard.press('Tab'); await settled(p); await p.click('#varsClose');
    s = await sk(); shown.push(s.dims[0].v, s.ents[0].b[0]);
    ok('A sketch opened after a variable changed shows its sizes and its lines with the new value, and takes up one changed while it is open (CB-34)', shown.every((v, i) => near(v, i < 2 ? 60 : 50)), JSON.stringify(shown));
    const n = s.ents.length; await click([20, -8]); await click([30, -12]);
    const still = (await sk()).ents.length;
    const tools = [];
    for (const key of ['s', 'l', 'c', 'p', 'd']) {
      await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.keyboard.press(key);
      const q = await label('20'); await p.mouse.move(q[0], q[1], { steps: 3 }); await p.mouse.dblclick(q[0], q[1]); await p.waitForTimeout(60);
      const z = await sk(); tools.push(key + ':' + (await p.evaluate(() => (document.getElementById('dimInput') || {}).value)) + ':' + (z.ents.length - n) + (z.draft ? ':draft' : ''));
      await p.keyboard.press('Escape');
    }
    await p.keyboard.press('l'); const q = await label('20'); await p.mouse.dblclick(q[0], q[1]); await p.waitForSelector('#dimInput'); await p.waitForTimeout(30); await p.fill('#dimInput', '25'); await p.keyboard.press('Enter'); s = await sk();
    ok('A sketch with shapes opens with Select, so careless clicks draw nothing; a double-click on a dimension types it again whatever the tool, and draws nothing (CB-33)', tool === 'select' && still === n && tools.join() === 's:20:0,l:20:0,c:20:0,p:20:0,d:20:0' && near(s.dims[1].v, 25) && s.ents.length === n, JSON.stringify([tool, still - n, tools, s.dims[1].v]));
  });

  await section('Corners', async () => {
    await fresh();
    await p.keyboard.press('r'); await click([0, 0]); await move([25, 15]); await type('60', '40'); await p.keyboard.press('Escape');
    await p.evaluate(() => window.JEKcad.fit()); await inSketch(); await quiet();
    await pick('fillet', 'fillet'); await p.fill('[data-skopt="filletR"]', '5'); await p.keyboard.press('Tab'); await click([0, 0]);
    let s = await sk(); const m1 = await said(), arcs = s.ents.filter(e => e.t === 'arc').map(e => [...e.c, e.r].map(v => +v.toFixed(4)).join());
    if (shot) await shot(p, 'jekcad-fillet-origin');
    await p.keyboard.press('Control+z'); await quiet(); await click([60, 0]); const m0 = await said(); await p.keyboard.press('Control+z'); await quiet();
    await pick('fillet', 'chamfer'); await p.fill('[data-skopt="chamferD"]', '10'); await p.keyboard.press('Tab'); await click([0, 0]);
    s = await sk(); const m2 = await said();
    ok('A fillet and a chamfer at a corner on the origin are made, and each says which sizes it took away (CB-37, CB-36)', arcs.join('|') === '5,5,5' && s.ents.length === 5 && /size 60:/.test(m1) && /sizes 60 and 40:/.test(m0) && /size 60:/.test(m2) && /origin/.test(m2) && !/origin/.test(m1), JSON.stringify([arcs, m1, m0, m2, s.ents.length]));
  });

  await section('Constraints', async () => {
    // points and a line chosen by a box
    const d = newDoc(), pts = (list, line) => newFeature(d, 'sketch', { plane: { std: 'top' }, ents: [...list.map((c, i) => ({ id: 'p' + i, t: 'point', c })), ...(line ? [{ id: 'l0', t: 'line', a: line[0], b: line[1] }] : [])], cons: [], dims: [] });
    const open = async f => { d.features = [f]; await load(d); await p.dblclick('.cad-frow-f[data-i="0"]'); await inSketch(); await p.evaluate(() => window.JEKcad.fit()); await inSketch(); await p.keyboard.press('s'); };
    const box = async (u, w) => { const a = await at(u), c = await at(w); await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(c[0], c[1], { steps: 4 }); await p.mouse.up(); };
    const cons = async () => { const z = await sk(); return z.cons.map(c => c.t).join() || z.sel + ' chosen, ' + await said(); }, got = [];
    await open(pts([[10, 8]], [[5, 4], [25, 6]])); await box([4.2, 3], [25.8, 9]); await p.click('[data-con="coincident"]'); got.push(await cons());
    await open(pts([[10, 8]], [[5, 4], [25, 6]])); await box([4.2, 3], [25.8, 9]); await p.click('[data-con="midpoint"]'); got.push(await cons());
    await open(pts([[10, 15], [20, 5]], [[5, 4], [25, 16]])); await box([4.2, 3.2], [25.8, 16.8]); await p.click('[data-con="symmetric"]'); got.push(await cons());
    await open(pts([[10, 15], [20, 5]], [[5, -4], [25, -4]])); await box([7, 3], [23, 17]); await p.click('[data-con="coincident"]'); got.push(await cons());
    ok('Points chosen by a box are points: Coincident, Midpoint and Symmetric take them (CB-39)', got.join('|') === 'oncurve|midpoint|symmetric|coincident', got.join('|'));
    // horizontal, then vertical, then horizontal again, on one line
    await open(pts([], [[5, 4], [25, 6]])); await quiet();
    await p.click('[data-con="horizontal"]'); const ask = await said();
    await click([15, 5]); await p.click('[data-con="horizontal"]'); await p.click('[data-con="vertical"]'); const no = await said();
    await p.click('[data-con="horizontal"]'); const twice = await said(); let s = await sk(); const L = s.ents[0], undo = await p.evaluate(() => window.JEKcad.sk.undo.length);
    ok('Vertical on a line held horizontal is refused, the line kept as it was, and Horizontal again says it is so already; asked with nothing chosen, the bar says how to choose more than one (CB-40, CB-38)', s.cons.length === 1 && near(L.a[1], L.b[1]) && Math.abs(L.b[0] - L.a[0]) > 19 && /cannot be vertical/.test(no) && /already/.test(twice) && /Shift\+click/.test(ask) && undo === 1, JSON.stringify([s.cons, L, no, twice, ask, undo]));
    // curvature between an arc and a spline from its end: the arc stays as it is
    await fresh(); await p.evaluate(() => { window.JEKcad.view.hh = 20; window.JEKcad.viewFrom('top'); }); await inSketch();
    await p.keyboard.press('a'); await click([-12, 0]); await click([0, 5]); await click([-7, 6]);
    const r0 = (await sk()).ents[0].r;
    await pick('spline', 'spline'); await click([0, 5]); await click([8, 9]); await click([16, 2]); await click([22, 6]); await p.keyboard.press('Enter'); await p.keyboard.press('s');
    await box([-20, -8], [26, 14]); await p.click('[data-con="curvature"]'); s = await sk();
    const arc = s.ents.find(e => e.t === 'arc'), sp = s.ents.find(e => e.t === 'spline'), far = Math.max(...sp.pts.flat().map(Math.abs));
    ok('Curvature between an arc and a spline bends the spline and leaves the arc its size (CB-42)', s.cons.some(c => c.t === 'curvature') && near(arc.r, r0, 0.05) && far < 30, JSON.stringify([r0, arc.r, sp.pts, s.cons.map(c => c.t)]));
    if (shot) await shot(p, 'jekcad-curvature');
  });

  await section('A dimension that adds nothing', async () => {
    // 80 across in three lines end to end: 30 and 20 said, so the third is 30 whatever is typed
    const X = [0, 30, 50, 80], line = i => ({ id: 'l' + i, t: 'line', a: [X[i], 0], b: [X[i + 1], 0] }), dim = (id, r, v) => ({ id, t: r.length > 1 ? 'dist' : 'len', r, v, x: String(v) });
    const d = newDoc(); d.features.push(newFeature(d, 'sketch', { plane: { std: 'top' }, ents: [0, 1, 2].map(line), cons: [{ id: 'o', t: 'coincident', r: [{ e: 'l0', k: 'a' }, { e: 'origin' }] }, ...[0, 1].map(i => ({ id: 'j' + i, t: 'coincident', r: [{ e: 'l' + i, k: 'b' }, { e: 'l' + (i + 1), k: 'a' }] })), ...[0, 1, 2].map(i => ({ id: 'h' + i, t: 'horizontal', r: [{ e: 'l' + i }] }))], dims: [dim('d0', [{ e: 'l0' }], 30), dim('d1', [{ e: 'l1' }], 20)] }));
    await load(d); await p.dblclick('.cad-frow-f[data-i="0"]'); await inSketch(); await p.evaluate(() => window.JEKcad.fit()); await inSketch();
    const dimTo = async (a, c, v) => { await p.keyboard.press('d'); await quiet(); await click(a); await click(c); await p.waitForSelector('#dimInput', { timeout: 3000 }); await p.waitForTimeout(30); await p.fill('#dimInput', v); await p.keyboard.press('Enter'); return said(); };
    const first = await dimTo([65, 0], [65, 0], '30'), again = await dimTo([0, 0], [80, 0], '80'), n = (await sk()).dims.length, clash = await dimTo([0, 0], [50, 0], '45'), n2 = (await sk()).dims.length;
    ok('A dimension that the others fix already says that it adds nothing; one that says otherwise is refused with the size they fix (CB-45)', first === '' && /adds nothing/.test(again) && n === 4 && /already fix this at 50 mm/.test(clash) && n2 === 4, JSON.stringify([first, again, n, clash, n2]));
  });

  await section('Delete, the pattern and the hint', async () => {
    await fresh();
    const hint = () => p.evaluate(() => document.getElementById('hint').textContent), hints = [await hint()];
    await p.keyboard.press('r'); await click([0, 0]); await move([25, 15]); await type('30', '20'); hints.push(await hint());
    await p.keyboard.press('p'); await click([-12, 8]); hints.push(await hint());
    await p.keyboard.press('s'); await click([-30, -12]); hints.push(await hint());
    const idle = await live(); await click([15, 20]); const lit = await live(); await menu('#btnDelete'); let s = await sk(); const n1 = s.ents.length;
    const q = await label('30'); await p.mouse.click(q[0], q[1]); await menu('#btnDelete'); s = await sk();
    ok('Edit › Delete takes away the line and the dimension chosen in a sketch, live only when something is chosen (CB-41)', idle === 'agree undo' && lit === 'agree undo delete' && n1 === 4 && dimsOf(s) === 'len=20', JSON.stringify([idle, lit, n1, dimsOf(s)]));
    ok('The hint line says whether the sketch is fully defined and that blue can move, and with Select how to choose more (CB-46, CB-38)', !/defined/.test(hints[0]) && /^Fully defined/.test(hints[1]) && /^Not fully defined: blue can still move/.test(hints[2]) && /Shift\+click/.test(hints[3]), JSON.stringify(hints));
    // the pattern's panel: a point clicked is taken
    await pick('mirror', 'lpat'); await click([-12, 8]); const shapes = await p.evaluate(() => document.querySelector('[data-mirror="shapes"]').textContent);
    await p.fill('#sk-dx', '-5'); await p.fill('#sk-count', '4'); await p.click('#mirrorOk'); s = await sk();
    ok('A click on a point takes it into the sketch’s pattern (CB-22)', shapes === '1 shape' && s.ents.filter(e => e.t === 'point').length === 4, JSON.stringify([shapes, s.ents.map(e => e.t)]));
    // outside a sketch: the feature picked in the list
    await p.click('#sketchOk'); await settled(p); const out0 = await live(); await p.click('.cad-frow-f[data-i="0"] .nm'); const out1 = await live(); await menu('#btnDelete'); await settled(p);
    const left = await p.evaluate(() => window.JEKcad.app.doc.features.length); await p.click('#btnUndo'); await settled(p);
    ok('Edit › Delete takes away the feature picked in the list, and Undo brings it back (CB-41)', out0 === 'agree undo' && out1 === 'agree undo delete' && left === 0 && await p.evaluate(() => window.JEKcad.app.doc.features.length) === 1, JSON.stringify([out0, out1, left]));
  });
  await p.close();
}
