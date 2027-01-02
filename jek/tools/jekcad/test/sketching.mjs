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
  const at = async uv => { const r = await p.evaluate(async u => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.toScreen(u); }, uv), o = await p.locator('#over').boundingBox(); return [o.x + r[0], o.y + r[1]]; };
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
    let s = await sk(); const s1 = dimsOf(s), m1 = await said(), arcs = s.ents.filter(e => e.t === 'arc').map(e => [...e.c, e.r].map(v => +v.toFixed(4)).join());
    if (shot) await shot(p, 'jekcad-fillet-origin');
    await p.keyboard.press('Control+z'); await quiet(); await click([60, 0]); const m0 = await said(), s0 = dimsOf(await sk()); await p.keyboard.press('Control+z'); await quiet();
    await pick('fillet', 'chamfer'); await p.fill('[data-skopt="chamferD"]', '10'); await p.keyboard.press('Tab'); await click([0, 0]);
    s = await sk(); const m2 = await said();
    ok('A fillet and a chamfer at a corner on the origin are made, and take no size away: the 60 and the 40 are there still, and nothing is left free (CB-37, CB-36)', arcs.join('|') === '5,5,5' && s1 === 'dist=60,len=40,rad=5' && s0 === 'dist=60,dist=40,rad=5' && dimsOf(s) === 'dist=60,len=40,dist=10' && s.ents.length === 6 && s.defined === 6 && !(m0 + m1 + m2), JSON.stringify([arcs, m1, m0, m2, s1, s0, dimsOf(s), s.ents.length, s.defined]));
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
    ok('Vertical on a line held horizontal is refused, the line kept as it was, and Horizontal again says it is so already; asked with nothing chosen, the bar says how to choose more than one (CB-40, CB-38)', s.cons.length === 1 && near(L.a[1], L.b[1]) && Math.abs(L.b[0] - L.a[0]) > 19 && /cannot be vertical/.test(no) && /already/.test(twice) && /click each in turn/.test(ask) && undo === 1, JSON.stringify([s.cons, L, no, twice, ask, undo]));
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
    const dimTo = async (a, c, v) => { await p.keyboard.press('d'); await quiet(); await click(a); await click(c); await click([40, -6]); await p.waitForSelector('#dimInput', { timeout: 3000 }); await p.waitForTimeout(30); await p.fill('#dimInput', v); await p.keyboard.press('Enter'); return said(); };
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
    ok('The hint line says whether the sketch is fully defined and that blue can move, and with Select how to choose more (CB-46, CB-38)', !/defined/.test(hints[0]) && /^Fully defined/.test(hints[1]) && /^Not fully defined: blue can still move/.test(hints[2]) && /Click: choose, each click one more/.test(hints[3]), JSON.stringify(hints));
    // the pattern's panel: a point clicked is taken
    await pick('mirror', 'lpat'); await click([-12, 8]); const shapes = await p.evaluate(() => document.querySelector('[data-mirror="shapes"]').textContent);
    await p.fill('#sk-dx', '-5'); await p.fill('#sk-count', '4'); await p.click('#mirrorOk'); s = await sk();
    ok('A click on a point takes it into the sketch’s pattern (CB-22)', shapes === '1 shape' && s.ents.filter(e => e.t === 'point').length === 4, JSON.stringify([shapes, s.ents.map(e => e.t)]));
    // outside a sketch: the feature picked in the list
    await p.click('#sketchOk'); await settled(p); const out0 = await live(); await p.click('.cad-frow-f[data-i="0"] .nm'); const out1 = await live(); await menu('#btnDelete'); await settled(p);
    const left = await p.evaluate(() => window.JEKcad.app.doc.features.length); await p.click('#btnUndo'); await settled(p);
    ok('Edit › Delete takes away the feature picked in the list, and Undo brings it back (CB-41)', out0 === 'agree undo' && out1 === 'agree undo delete' && left === 0 && await p.evaluate(() => window.JEKcad.app.doc.features.length) === 1, JSON.stringify([out0, out1, left]));
  });
  // a block 60 × 40 × 6 with a sketch on the plane of its top, seen from above, and the numbers of its sketches
  const block = async (ents, dims) => {
    const d = newDoc(), s0 = rectSketch(d, 60, 40); d.features.push(s0, newFeature(d, 'extrude', { sketch: s0.id, regions: [[1, 1]], depth: '6' }));
    const pl = newFeature(d, 'plane', { offset: '6' }), s1 = newFeature(d, 'sketch', { plane: { feature: pl.id }, ents, cons: [], dims: dims || [] });
    d.features.push(pl, s1); await load(d); return d;
  };
  const steps = () => p.evaluate(() => window.JEKcad.app.history.length), depth = () => p.evaluate(() => window.JEKcad.sk.undo.length);
  const openLast = async () => { await p.evaluate(() => window.JEKcad.editFeature(window.JEKcad.app.doc.features.length - 1)); await inSketch(); await p.evaluate(() => window.JEKcad.fit()); await inSketch(); };
  const doneSk = async () => { await p.click('#sketchOk'); await settled(p); };
  const redOn = () => p.evaluate(() => { const t = document.getElementById('toast'); return t.classList.contains('show') && t.classList.contains('bad') ? t.textContent : ''; });

  await section('A dimension typed on the model', async () => {
    const pts = [0, 1].map(i => ({ id: 'h' + i, t: 'circle', c: [44, i ? 30 : 10.2], r: 2 }));
    const d = await block([...pts, { id: 'g', t: 'line', a: [60, 0], b: [60, 40], k: true }], [{ id: 'dd', t: 'pl', r: [{ e: 'h0', k: 'c' }, { e: 'g' }], v: 16, x: '16', s: 1 }]);
    const f = d.features[3]; f.cons = [{ id: 'v', t: 'vertical', r: [{ e: 'h1', k: 'c' }, { e: 'h0', k: 'c' }] }, { id: 'a', t: 'fix', r: [{ e: 'g', k: 'a' }], at: [60, 0] }, { id: 'b', t: 'fix', r: [{ e: 'g', k: 'b' }], at: [60, 40] }]; await load(d);
    await p.evaluate(() => { const J = window.JEKcad; J.modelDimEdit({ sketch: J.app.doc.features[3].id, dim: 'dd', p: [120, 120] }); });
    await p.fill('#dimInput', '15,0'); await p.keyboard.press('Enter'); const comma = await redOn();
    await p.fill('#dimInput', '15'); await p.keyboard.press('Enter'); await settled(p);
    const c = await p.evaluate(() => window.JEKcad.app.doc.features[3].ents.slice(0, 2).map(e => e.c)), red = await redOn();
    ok('A dimension typed on the model moves the hole it measures and throws it nowhere (CB-134); a comma for a point is refused with what to write, and that goes once a value is taken (CB-142)', near(c[0][0], 45, 1e-4) && near(c[1][0], 45, 1e-4) && near(c[0][1], 10.2, 0.1) && near(c[1][1], 30, 0.1) && /use a point: 15\.0/.test(comma) && !red, JSON.stringify([c, comma, red]));
  });

  await section('A dimension from an edge of the model, undone and made again', async () => {
    await block([{ id: 'p', t: 'point', c: [44, 20] }]); await openLast();
    const dimEdge = async v => { await p.keyboard.press('d'); await click([44, 20]); await click([60, 28]); await click([52, 24]); await p.waitForSelector('#dimInput', { timeout: 3000 }); if (v) { await p.waitForTimeout(30); await p.fill('#dimInput', v); await p.keyboard.press('Enter'); } };
    const refs = () => p.evaluate(() => window.JEKcad.app.sketch.f.ents.filter(e => e.ref).map(e => !!e.src));
    await dimEdge(); const one = (await refs()).length; await p.keyboard.press('Escape'); const none = (await refs()).length, d0 = await depth();
    await dimEdge('15'); await p.waitForFunction(() => window.JEKcad.app.sketch.f.ents.some(e => e.ref && e.src)); await p.click('#btnUndo'); const after = await sk(), left = await depth();
    await dimEdge('15'); await p.waitForTimeout(300); const named = await refs(); await doneSk();
    await p.evaluate(() => { const J = window.JEKcad; J.checkpoint(); const f = J.app.doc.features[0]; f.dims[0].x = '75'; J.changed(); }); await settled(p);
    const at60 = await p.evaluate(() => window.JEKcad.app.result.features[3]), pt = await p.evaluate(() => window.JEKcad.app.doc.features[3].ents.find(e => e.id === 'p').c);
    ok('A dimension from an edge of the model: Undo takes the edge away with it, Esc leaves no edge behind, and one made again after Undo still follows the model (CB-135)', one === 1 && none === 0 && d0 === 0 && after.ents.length === 1 && left === 0 && named.join() === 'true' && near(pt[0], 60, 1e-4) && !(at60.info || {}).warn, JSON.stringify([one, none, d0, after.ents.length, left, named, pt]));
    // redone: the state kept before the kernel had answered gets the edge's names back
    await openLast(); await p.keyboard.press('d'); await click([60, 20]); await click([0, 12]); await click([30, 24]); await p.waitForSelector('#dimInput'); await p.waitForTimeout(30); await p.keyboard.press('Enter'); await p.waitForTimeout(300); await p.click('#btnUndo');
    await p.evaluate(() => { const q = window.JEKcad.sk.redoStack; q.forEach((x, i) => { const f = JSON.parse(x); for (const e of f.ents) delete e.src; q[i] = JSON.stringify(f); }); }); await p.click('#btnRedo'); await p.waitForTimeout(50); const redo = await refs();
    ok('An edge of the model brought back by Redo knows which edge it is (CB-135)', redo.length > 1 && redo.every(Boolean), JSON.stringify(redo)); await p.click('#sketchCancel'); await settled(p);
  });

  await section('A new dimension’s box and a click elsewhere', async () => {
    await fresh(); await p.keyboard.press('t'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
    await p.keyboard.press('p'); await click([20, 12]); await click([-15, 9]);
    const two = async () => { await p.keyboard.press('d'); await click([20, 12]); await click([-15, 9]); await click([2, 11]); await p.waitForSelector('#dimInput'); };
    await two(); const x0 = await p.evaluate(() => parseFloat(document.getElementById('dimInput').style.top)); await click([5, 30]); await p.waitForTimeout(60);
    const put = await p.evaluate(() => { const i = document.getElementById('dimInput'); return i && { top: parseFloat(i.style.top), focus: document.activeElement === i, sel: i.selectionEnd - i.selectionStart === i.value.length }; });
    await type('30'); let s = await sk(); const typed = dimsOf(s);
    ok('With a new dimension’s box open and nothing typed, a click elsewhere places its value there and the box still asks; the size typed then is the one taken (CB-146)', put && put.top !== x0 && put.focus && put.sel && typed === 'dist=30', JSON.stringify([x0, put, typed]));
    // left for another tool untouched: not kept. A value typed is taken by a click, as before
    const other = (await sk()).ents[1].c; await p.keyboard.press('p'); await click([20, -9]); await p.keyboard.press('d'); await quiet(); await click([20, -9]); await click(other); await click([30, 0]); await p.waitForSelector('#dimInput'); const n0 = await depth();
    await p.evaluate(() => window.JEKcad.setTool('select'));
    const gone = dimsOf(await sk()), told = await said(), n1 = await depth();
    await p.keyboard.press('d'); await click([20, -9]); await click(other); await click([30, 0]); await p.waitForSelector('#dimInput'); await p.waitForTimeout(30); await p.keyboard.type('41'); await click([0, 30]); const byClick = dimsOf(await sk());
    ok('A new dimension left for another tool with nothing typed is not kept, and says so; one typed is taken by a click elsewhere (CB-146)', gone === 'dist=30' && /No size was typed/.test(told) && n1 === n0 - 1 && byClick === 'dist=30,dist=41', JSON.stringify([gone, told, n0, n1, byClick]));
    await p.click('#sketchCancel'); await settled(p);
  });

  await section('Words that stay and words that go', async () => {
    await fresh(); await p.keyboard.press('r'); await click([0, 0]); await move([20, 15]); await p.keyboard.type('4');
    const name = () => p.evaluate(() => { const e = document.getElementById('sizeName'), b = document.getElementById('sizeInput'); if (!e || !b) return null; const r = e.getBoundingClientRect(), i = b.getBoundingClientRect(); return { t: e.textContent, seen: r.width > 10 && r.top >= i.bottom - 2 && r.bottom < innerHeight }; });
    const w = await name(); if (shot) await shot(p, 'jekcad-size-name'); await p.keyboard.type('0'); await p.keyboard.press('Enter'); const hh = await name();
    await p.fill('#sizeInput', '1/0'); await p.keyboard.press('Enter'); const red = await redOn(); await p.fill('#sizeInput', '20,5'); await p.keyboard.press('Enter'); const comma = await redOn();
    await p.fill('#sizeInput', '20'); await p.keyboard.press('Enter'); const off = await redOn(), left = await name();
    ok('The box for a size says in view which one it asks for, Width then Height (CB-168)', w && /^Width/.test(w.t) && w.seen && hh && hh.t === 'Height' && hh.seen && !left, JSON.stringify([w, hh, left]));
    ok('A size refused is said in red, with "use a point" for a comma, and the red words go once a good one is taken (CB-142)', /That value/.test(red) && /use a point: 20\.5/.test(comma) && !off, JSON.stringify([red, comma, off]));
    const q = await label('40'); await p.mouse.dblclick(q[0], q[1]); await p.waitForSelector('#dimInput'); await p.waitForTimeout(30); await p.fill('#dimInput', '1/0'); await p.keyboard.press('Enter'); const r1 = await redOn(); await p.fill('#dimInput', '42'); await p.keyboard.press('Enter'); const r2 = await redOn(), kept = dimsOf(await sk());
    ok('So with a dimension’s box (CB-142)', r1 && !r2 && kept === 'len=42,len=20', JSON.stringify([r1, r2, kept]));
    // an offset of nothing
    await p.keyboard.press('s'); await click([10, 0]); const n = (await sk()).ents.length, u = await depth();
    await p.evaluate(() => { window.JEKcad.sk.offsetD = '0'; window.JEKcad.setTool('offset'); }); await p.waitForSelector('#offsetBox', { timeout: 5000 }).catch(() => {});
    await p.keyboard.press('Enter'); const says = await said(), n2 = (await sk()).ents.length, u2 = await depth();
    ok('An offset of 0 is refused, with no step and no second line on the first (CB-141)', n === n2 && u === u2 && /Offset by 0/.test(says), JSON.stringify([n, n2, u, u2, says]));
    await p.keyboard.press('Escape'); await p.evaluate(() => { window.JEKcad.sk.offsetD = '2'; });
    // a corner pushed out: two sides of a rectangle chosen, Offset, 1 typed in the box beside them; the copies meet 1 mm
    // out from the corner. Then Offset with nothing chosen: the segments clicked, the preview drawn, −1 pulls them in
    {
      await fresh(); await p.keyboard.press('r'); await click([0, 0]); await click([20, 15]); await p.keyboard.press('Escape');
      const lines = await p.evaluate(() => window.JEKcad.app.sketch.f.ents.filter(e => e.t === 'line').map(e => ({ id: e.id, a: e.a, b: e.b })));
      const side = (x, y) => lines.find(l => Math.abs((l.a[0] + l.b[0]) / 2 - x) < 0.5 && Math.abs((l.a[1] + l.b[1]) / 2 - y) < 0.5);
      const bottom = side(10, 0), right = side(20, 7.5);
      await p.evaluate(ids => { const J = window.JEKcad; J.sk.sel = ids.map(id => ({ t: 'ent', id })); J.setTool('offset'); }, [bottom.id, right.id]);
      const box = await p.waitForSelector('#offsetBox', { timeout: 5000 }).then(() => true).catch(() => false);
      await p.fill('#offsetBox', '1'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
      const out = await p.evaluate(ids => { const f = window.JEKcad.app.sketch.f, made = f.ents.filter(e => e.t === 'line' && !ids.includes(e.id) && f.cons.some(c => c.t === 'parallel' && c.r.some(r => r.e === e.id))); return { made: made.map(e => [e.a, e.b].map(q => q.map(v => +v.toFixed(3)).join(','))), dims: f.dims.filter(d => d.t === 'pl').map(d => d.v), box: !!document.getElementById('offsetBox') }; }, lines.map(l => l.id));
      const cornerOut = out.made.length === 2 && out.made.every(m => m.includes('21,-1'));
      // by clicking: Offset with nothing chosen, the top and the left clicked, −1: pulled in
      await p.evaluate(() => { const J = window.JEKcad; J.sk.sel = []; J.setTool('offset'); });
      await click([10, 15]); await click([0, 7.5]); await p.waitForSelector('#offsetBox', { timeout: 5000 }).catch(() => {});
      await p.fill('#offsetBox', '-1'); await p.waitForTimeout(150);
      const picked = await p.evaluate(() => window.JEKcad.sk.sel.length), drawnPreview = await p.evaluate(() => !!document.getElementById('offsetBox'));
      await p.keyboard.press('Enter'); await p.waitForTimeout(200);
      const inn = await p.evaluate(ids => { const f = window.JEKcad.app.sketch.f; return f.ents.filter(e => e.t === 'line' && !ids.includes(e.id)).map(e => [e.a, e.b].map(q => q.map(v => +v.toFixed(3)).join(','))); }, lines.map(l => l.id));
      const cornerIn = inn.some(m => m.includes('1,14'));
      ok('Offset: two sides chosen and 1 typed in the box beside them push the corner out 1 mm, held by one dimension; with nothing chosen, the sides clicked and −1 pull the other corner in',
        box && cornerOut && out.dims.join() === '1' && !out.box && picked === 2 && drawnPreview && cornerIn, JSON.stringify([box, out, picked, inn]));
    }
    await quiet(); await doneSk(); const fin = await said(), h1 = await steps(), nm = await p.evaluate(() => window.JEKcad.app.doc.features[0].name);
    await openLast(); await quiet(); await doneSk(); const h2 = await steps(), same = await said();
    await openLast(); await p.keyboard.press('p'); await click([20, 10]); await doneSk(); const h3 = await steps();
    ok('Finish says that the sketch is finished (CB-171), and is a step for Undo only if something in it was changed (CB-138)', fin === nm + ' finished' && h2 === h1 && /nothing in it was changed/.test(same) && h3 === h1 + 1, JSON.stringify([fin, nm, h1, h2, same, h3]));
    await p.evaluate(() => getSelection().removeAllRanges()); await p.dblclick('.cad-side .cad-frow-p[data-plane="top"]').catch(() => {});
    await inSketch(); if (!(await sk())) { await openLast(); } await p.evaluate(() => getSelection().removeAllRanges()); await p.dblclick('#sketchOk'); const words = await p.evaluate(() => String(getSelection()));
    const pickable = await p.evaluate(() => ['#sketchBar', '#featureBar', '.cad-side', '#hint'].map(q => { const e = document.querySelector(q); return e ? getComputedStyle(e).userSelect : 'none'; }));
    ok('A double-click on Finish selects no words of the page (CB-171)', words === '' && pickable.every(x => x === 'none'), JSON.stringify([words, pickable])); await settled(p);
  });

  await section('Marks and menus', async () => {
    await fresh();
    const lit = () => p.evaluate(() => document.querySelectorAll('#sketchBar [aria-expanded="true"]').length), n = [];
    for (const g of ['rect', 'circle', 'arc3']) { await p.click('[data-skgroup="' + g + '"]'); n.push(await lit()); }
    await p.keyboard.press('Escape'); n.push(await lit());
    ok('Only the arrow of the menu that is open is lit, and none once it is closed (CB-159)', n.join() === '1,1,1,0', n.join());
    if (!(await sk())) await fresh();
    await pick('circle', 'circle3'); await click([-10, 0]); await click([10, 0]); await move([0, 9]); await p.waitForTimeout(100); const marked = await p.evaluate(() => window.JEKcad.sk.marked);
    if (shot) await shot(p, 'jekcad-circle3'); await p.keyboard.press('Escape');
    ok('Every point clicked so far for a 3-point circle is marked (CB-159)', marked === 2, String(marked)); await p.click('#sketchCancel'); await settled(p);
    // a corner of the model a line ends on: its own mark, with a tip; Fix on a line of the sketch has its button's picture
    await block([{ id: 'c', t: 'point', c: [0, 40], ref: true, k: true, src: { kind: 'vertex', part: 'x', faces: ['a'], pt: [0, 40, 6] } }, { id: 'l', t: 'line', a: [10, 10], b: [30, 25] }]);
    await p.evaluate(() => { const f = window.JEKcad.app.doc.features[3]; f.cons = [{ id: 'f1', t: 'fix', r: [{ e: 'c', k: 'c' }], at: [0, 40] }, { id: 'f2', t: 'fix', r: [{ e: 'l', k: 'a' }], at: [10, 10] }]; });
    await p.evaluate(() => { const P = CanvasRenderingContext2D.prototype, was = P.fillText; window.glyphs = []; P.fillText = function (t, ...a) { window.glyphs.push(t); return was.call(this, t, ...a); }; });
    await openLast(); await move([15, 30]); await p.evaluate(() => { window.glyphs.length = 0; }); await move([16, 30]); await p.waitForTimeout(150);
    const glyphs = await p.evaluate(() => [...new Set(window.glyphs)].join(' ')), marks = await p.evaluate(() => window.JEKcad.sk.labels.filter(z => z.item.t === 'con').map(z => z.mark).sort().join()), tip = async id => { const q = await p.evaluate(k => { const l = window.JEKcad.sk.labels.find(z => z.item.t === 'con' && z.item.id === k); return l && [(l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2]; }, id), o = await p.locator('#over').boundingBox(); if (!q) return 'no mark'; await p.mouse.move(o.x + q[0], o.y + q[1], { steps: 2 }); await p.waitForTimeout(120); return p.evaluate(() => document.getElementById('over').title); };
    const t1 = await tip('f1'), t2 = await tip('f2'); await move([20, 35]); await p.waitForTimeout(120); const t3 = await p.evaluate(() => document.getElementById('over').title);
    ok('A corner brought in from the model has a mark of its own, which says what it is under the pointer; Fix keeps its button’s picture (CB-164)', /▣/.test(glyphs) && marks === 'fix,tied' && /Held to the model/.test(t1) && /Fix/.test(t2) && t3 === '', JSON.stringify([glyphs, marks, t1, t2, t3]));
    if (shot) await shot(p, 'jekcad-held'); await p.click('#sketchCancel'); await settled(p);
  });

  await section('Use on a round edge', async () => {
    const d = newDoc(), c = { id: 'c', t: 'circle', c: [0, 0], r: 20 }, s0 = newFeature(d, 'sketch', { plane: { std: 'top' }, ents: [c], cons: [], dims: [] }); d.features.push(s0, newFeature(d, 'extrude', { sketch: s0.id, regions: [[0, 0]], depth: '10' }), newFeature(d, 'sketch', { plane: { std: 'front' }, ents: [{ id: 'q', t: 'point', c: [0, 30] }], cons: [], dims: [] }));
    await load(d); await openLast(); await quiet(); await p.evaluate(() => window.JEKcad.setTool('use')); await click([8, 10]); await p.waitForFunction(() => window.JEKcad.app.sketch.f.ents.length > 1, null, { timeout: 5000 }).catch(() => {});
    const s = await sk(), es = s.ents.slice(1);
    ok('Use on a cylinder’s round edge seen edge on brings in one line, with no radius (CB-161)', es.length === 1 && es[0].t === 'line' && near(Math.abs(es[0].b[0] - es[0].a[0]), 40, 1e-6) && !s.dims.length, JSON.stringify([es.length, es[0], s.dims, await said()])); await p.click('#sketchCancel'); await settled(p);
  });

  await section('A big sketch dragged', async () => {
    // 60 rectangles, 240 lines: the shading and what is fully defined are most of the work of a move, so they are counted, not timed
    const d = newDoc(), f = newFeature(d, 'sketch', { plane: { std: 'top' }, ents: [], cons: [], dims: [] });
    for (let i = 0; i < 60; i++) { const r = rectSketch(newDoc(), 10, 10, null, [(i % 10) * 14, Math.floor(i / 10) * 14]); f.ents.push(...r.ents); f.cons.push(...r.cons); f.dims.push(...r.dims); } d.features.push(f);
    await load(d); await openLast(); const l = f.ents[0].id, a = f.ents[0].a, ran = () => p.evaluate(() => [window.JEKcad.regionsRan(), window.JEKcad.definedRan()]);
    await p.waitForTimeout(200); const r0 = await ran(), hint = await p.evaluate(() => document.getElementById('hint').textContent), q = await at(a);
    await p.mouse.move(q[0], q[1]); await p.mouse.down(); for (let i = 1; i <= 15; i++) { await p.mouse.move(q[0] - 2 * i, q[1] + 2 * i); await p.waitForTimeout(20); } const r1 = await ran(); await p.mouse.up(); await p.waitForTimeout(200); const r2 = await ran();
    const s = await sk(), e = s.ents.find(x => x.id === l), others = JSON.stringify(s.ents.slice(4)) === JSON.stringify(f.ents.slice(4));
    ok('A shape dragged in a sketch of 240: the rest stay put, its shading waits for the end, and only its own group is worked out again; the hint says what is defined (CB-119, CB-162)', Math.hypot(e.a[0] - a[0], e.a[1] - a[1]) > 1 && others && r1[0] === r0[0] && r2[0] - r1[0] <= 2 && r2[1] - r0[1] <= 20 && !/Too many/.test(hint), JSON.stringify([e.a, a, others, r0, r1, r2, hint]));
    await p.click('#sketchCancel'); await settled(p);
  });
  await p.close();
}
