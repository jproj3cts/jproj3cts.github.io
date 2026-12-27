import { newDoc, newFeature } from '../src/core/doc.js';
/* What a sketch does with what is drawn and clicked: a trim that moves nothing else, tangents that keep sizes, what a
   refused constraint names, double-clicks, the end of an arc, where values and marks stand, and silhouettes of a side made
   of many faces. Driven with the mouse. Called by browser.mjs with its own browser, base address and ok. */
const near = (a, b, t = 1e-6) => Math.abs(a - b) <= t, nearPt = (p, q, t = 1e-6) => !!p && near(p[0], q[0], t) && near(p[1], q[1], t);
const P = (id, c) => ({ id, t: 'point', c }), L = (id, a, b) => ({ id, t: 'line', a, b }), C = (id, c, r) => ({ id, t: 'circle', c, r }), con = (id, t, ...r) => ({ id, t, r: r.map(x => ({ e: x.split('.')[0], ...(x.includes('.') ? { k: x.split('.')[1] } : {}) })) });
const box = (id, w, d, x = 0, y = 0) => [L(id + 'a', [x, y], [x + w, y]), L(id + 'b', [x + w, y], [x + w, y + d]), L(id + 'c', [x + w, y + d], [x, y + d]), L(id + 'd', [x, y + d], [x, y])];

export async function checkSketch2(b, base, ok, shot) {
  const q = await b.newPage({ viewport: { width: 1400, height: 880 } }), qe = [];
  q.on('pageerror', e => qe.push(e.message));
  await q.goto(base + '/jek/tools/jekcad.html?test');
  await q.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 });
  const J = (f, a) => q.evaluate(f, a), wait = ms => q.waitForTimeout(ms);
  const settle = async () => { await wait(250); await q.waitForFunction(() => window.JEKcad.regenIdle() && !window.JEKcad.app.busy && !window.JEKcad.view.anim, null, { timeout: 30000 }).catch(() => {}); await wait(100); };
  const px = async uv => { const r = await J(async u => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.toScreen(u); }, uv), o = await q.locator('#over').boundingBox(); return [o.x + r[0], o.y + r[1]]; };
  const move = async uv => { const c = await px(uv); await q.mouse.move(c[0], c[1], { steps: 4 }); await wait(50); };
  const click = async (uv, o) => { const c = await px(uv); await q.mouse.move(c[0], c[1], { steps: 4 }); await q.mouse.click(c[0], c[1], o); await wait(50); };
  const dbl = async uv => { const c = await px(uv); await q.mouse.move(c[0], c[1], { steps: 4 }); await q.mouse.dblclick(c[0], c[1]); await wait(80); };
  const load = async d => { await J(t => { const K = window.JEKcad; if (K.app.sketch) K.cancelSketch(); if (K.app.editing) K.closeDialog(); K.load(JSON.parse(t)); }, JSON.stringify(d)); await settle(); };
  // a sketch on Top of these shapes, opened, 120 mm of it up the view about mid
  const open = async (ents, cons, dims, mid) => {
    const d = newDoc(); d.features.push(newFeature(d, 'sketch', { plane: { std: 'top' }, ents, cons: cons || [], dims: dims || [] })); await load(d);
    await J(() => window.JEKcad.editFeature(0)); await settle();
    await J(c => { const v = window.JEKcad.view; v.hh = 60; v.target = [...c, 0]; v.dirty = true; }, mid || [0, 0]); await wait(150); await key('s');
  };
  const f = () => J(() => { const x = window.JEKcad.app.sketch.f; return { ents: x.ents, cons: x.cons, dims: x.dims }; }), one = async id => (await f()).ents.find(e => e.id === id), said = () => J(() => document.getElementById('toast').textContent), hint = () => J(() => document.getElementById('hint').textContent);
  const quiet = () => J(() => { document.getElementById('toast').textContent = ''; });
  const key = async k => { await q.keyboard.press(k); await wait(40); }, type = async t => { await q.keyboard.type(t); await wait(40); }, press = async t => { await q.click('[data-con="' + t + '"]'); await wait(100); };
  const tool = async (t, group) => { if (group) { await q.click('[data-skgroup="' + group + '"]'); await q.click('[data-skpick="' + t + '"]'); } else await q.click('[data-sktool="' + t + '"]'); await wait(40); };
  const inHand = () => J(() => { const s = window.JEKcad.sk; return s.tool + ':' + (s.draft ? s.draft.pts.length : 0); }), cons = x => x.cons.map(c => c.t + ' ' + c.r.map(r => r.e + (r.k ? '.' + r.k : '')).join(' ')).join('; ');
  const pic = async n => { if (shot) await shot(q, 'sketch2-' + n); };
  const section = async (name, fn) => { try { await fn(); } catch (err) { ok(name, false, err.message.split('\n').slice(0, 3).join(' ')); await q.keyboard.press('Escape').catch(() => {}); } };
  let r;

  await section('Trim', async () => {
    await open([C('c', [-20, 8], 9)]); await tool('mline', 'line'); await click([-20, 8]); await click([4, -4]); await key('Escape'); const l0 = (await f()).ents[1]; await quiet();
    await tool('trim'); await click([-2, -1]); r = await f(); const l = r.ents.find(e => e.t === 'line'), c = r.ents.find(e => e.id === 'c'), s = await said(); await pic('trim');
    ok('Trimming a line held at its middle leaves the circle and the line’s far end where they were, and says which constraint is gone (CB-220)', nearPt(c.c, [-20, 8]) && near(c.r, 9) && nearPt(l.a, l0.a) && near(Math.hypot(l.b[0] + 20, l.b[1] - 8), 9) && nearPt(l.b, [-11.95, 3.98], 0.1) && /Trimmed\. Its midpoint constraint no longer fits and is gone/.test(s) && !r.cons.some(x => x.t === 'midpoint'), JSON.stringify([r, s]));
    await open([L('l', [-40, 0], [0, 0]), L('m', [-40, 20], [0, 20]), L('x', [-10, -8], [-10, 8])], [con('q', 'equal', 'l', 'm'), con('h', 'horizontal', 'l')]); await tool('trim'); await click([-5, 0]); r = await f();
    ok('Trimming one of two equal lines leaves the other as it was; what still fits stays (CB-220)', nearPt(r.ents.find(e => e.id === 'm').b, [0, 20]) && nearPt(r.ents.find(e => e.id === 'l').a, [-40, 0]) && nearPt(r.ents.find(e => e.id === 'l').b, [-10, 0]) && cons(r) === 'horizontal l' && /Its equal constraint/.test(await said()), JSON.stringify([r, await said()]));
  });

  await section('Tangent and curvature', async () => {
    await open([L('l', [-40, -20], [40, -20]), C('c', [0, 20], 10)]); await click([-30, -20]); await click([10, 20]); await press('tangent'); r = await f();
    ok('A circle and a line brought to touch: the circle keeps its size (CB-207)', near(r.ents[1].r, 10) && near(r.ents[1].c[1] - r.ents[0].a[1], 10) && r.dims.length === 0 && cons(r) === 'tangent l c', JSON.stringify(r));
    await open([{ id: 'a', t: 'arc', c: [-25, 0], r: 15, a0: 0, a1: 180 }]); await tool('spline', null); for (const p of [[-10, 0], [8, 18], [26, -6], [42, 12]]) await click(p); await key('Enter'); await key('s');
    const s0 = (await f()).ents[1].pts; await quiet(); await click([-25, 15]); await click([26, -6]); await click([26, -6]); await J(() => { const K = window.JEKcad; K.sk.sel = [{ t: 'ent', id: 'a' }, { t: 'ent', id: K.app.sketch.f.ents[1].id }]; }); await press('curvature'); r = (await f()).ents[1]; await pic('curvature'); const s = await said(), far = Math.max(...r.pts.map((p, i) => Math.hypot(p[0] - s0[i][0], p[1] - s0[i][1])));
    ok('Curvature that takes a spline’s points a long way says how far, and that Undo puts them back (CB-207)', far > 15 && new RegExp('moved up to ' + Math.round(far) + ' mm.*Undo').test(s), JSON.stringify([far, s, r.pts]));
  });

  await section('A constraint refused', async () => {
    await open([L('l', [-40, 0], [0, 0]), L('m', [-40, 10], [0, 10]), L('n', [20, -20], [20, 20]), L('o', [30, -30], [50, -30])], [con('h', 'horizontal', 'l'), con('p', 'parallel', 'l', 'm'), con('v', 'vertical', 'n'), con('z', 'horizontal', 'o')]);
    await click([-30, 10]); await click([20, 15]); const t0 = Date.now(); await press('parallel'); const took = Date.now() - t0; r = await said(); const lit = await J(() => [...(window.JEKcad.sk.lit || [])].sort().join()); await pic('refused');
    ok('A constraint that cannot hold names those in its way and marks them red, and not the others (CB-208)', /cannot hold with .*Parallel/.test(r) && /Horizontal/.test(r) && /Vertical/.test(r) && /marked red/.test(r) && lit === 'h,p,v' && (await f()).cons.length === 4 && took < 1500, JSON.stringify([r, lit, took]));
    await click([0, 40]); ok('and the next click takes the red away', !(await J(() => window.JEKcad.sk.lit)), '');
    await open([L('l', [-40, 0], [0, 0]), L('n', [20, -20], [20, 20])]); await click([-30, 0]); await click([20, 15]); await press('parallel'); r = await f();
    ok('Two loose lines square to each other are made parallel, not refused', r.cons.length === 1 && near(r.ents[1].a[1], r.ents[1].b[1]) && near(Math.hypot(r.ents[1].a[0] - r.ents[1].b[0], 0), 40), JSON.stringify([r, await said()]));
  });

  await section('Chosen, and a tool in hand', async () => {
    await open([L('l', [-40, 0], [0, 2]), L('m', [-40, 20], [0, 26]), C('c', [40, 20], 8)]); await click([-30, 0.5]); await click([-20, 23]); const h0 = await hint(); await press('parallel'); r = await hint();
    ok('Once a constraint is on, the hint says that the next click chooses afresh (CB-206)', /2 chosen/.test(h0) && /next click chooses afresh/.test(r) && /Shift/.test(r), JSON.stringify([h0, r]));
    await key('c'); await press('horizontal'); const s = await said(); r = await inHand(); await click([-30, (await one('l')).a[1] * 0.75 + (await one('l')).b[1] * 0.25]); const n = await J(() => window.JEKcad.sk.sel.length);
    ok('A constraint pressed with a drawing tool in hand puts the tool down, so the clicks it asks for choose (CB-226)', /Select lines/.test(s) && r === 'select:0' && n === 1 && (await inHand()) === 'select:0', JSON.stringify([s, r, n]));
    await open([C('a', [-20, 0], 8), C('b', [-20, 0], 14)], [con('k', 'concentric', 'a', 'b')]); const u = await px([-20, 0]), w = await px([10, -30]); await q.mouse.move(...u); await q.mouse.down(); await q.mouse.move(...w, { steps: 10 }); await q.mouse.move(w[0] + 1, w[1]); await wait(50); await q.mouse.up(); await wait(80); r = await f();
    ok('A centre dragged with the circle it is concentric with is not joined to that one’s centre (CB-209)', cons(r) === 'concentric a b' && near(r.ents[0].c[0], 10, 1), JSON.stringify(r));
  });

  await section('A double-click with a drawing tool', async () => {
    const got = {};
    for (const [t, g] of [['circle'], ['rect'], ['crect', 'rect'], ['polygon'], ['cpolygon', 'polygon'], ['ellipse', 'circle'], ['carc', 'arc3'], ['mline', 'line'], ['slot', 'rect']]) { await open([]); await tool(t, g); await dbl([10, 10]); got[t] = (await f()).ents.length + ' ' + await inHand(); }
    ok('A double-click leaves no shape too small to see: it is the first click, and the shape goes on from there (CB-224)', Object.entries(got).every(([t, x]) => x === '0 ' + t + ':1'), JSON.stringify(got));
    await open([]); await key('c'); await click([0, 0]); await dbl([20, 0]); r = await f(); const n = await inHand(); await key('l'); await click([-40, -20]); await click([-20, -20]); await dbl([-20, 0]);
    ok('A double-click on a shape’s last point finishes it and begins no other; on a line’s end it ends the chain', r.ents.length === 1 && near(r.ents[0].r, 20, 0.1) && n === 'circle:0' && (await f()).ents.length === 3 && (await inHand()) === 'line:0', JSON.stringify([r.ents, n, await inHand()]));
    await open([]); await key('r'); await click([-20, 0]); await quiet(); await click([20, 0]); r = [(await f()).ents.length, await inHand(), await said()]; await click([20, 15]);
    ok('A rectangle of no height is not made, and why is said', r[0] === 0 && r[1] === 'rect:1' && /up or down/.test(r[2]) && (await f()).ents.length === 4, JSON.stringify(r));
    await open([]); await tool('cline', 'line'); await click([-20, 0]); await click([20, 5]); r = await inHand(); await click([-20, 20]); await click([20, 30]); const x = await f();
    ok('A centre line ends at its second click, the tool still in hand (CB-238)', r === 'line:0' && x.ents.length === 2 && x.ents.every(e => e.k) && nearPt(x.ents[1].a, [-20, 20], 0.1) && !/coincident/.test(cons(x)), JSON.stringify([r, x]));
  });

  await section('An arc about its centre', async () => {
    await open([]); await tool('carc', 'arc3'); await click([-40, -12]); await click([-27.5, -12]); const s0 = await J(() => window.JEKcad.sk.draft.pts); await move([-34, 0.4]); const at = await J(() => window.JEKcad.sk.snap.p); await click([-34, 0.4]); await key('Escape'); r = await f(); const a = r.ents[0], R = Math.hypot(s0[1][0] - s0[0][0], s0[1][1] - s0[0][1]), end = [a.c[0] + a.r * Math.cos(a.a1 * Math.PI / 180), a.c[1] + a.r * Math.sin(a.a1 * Math.PI / 180)];
    ok('The end of an arc held level with the origin is where its circle is level with it: its centre, start and size stay (CB-239)', nearPt(a.c, s0[0]) && near(a.r, R) && near(end[1], 0) && nearPt(end, at) && r.cons.some(c => c.t === 'horizontal' && c.r.length === 2), JSON.stringify([s0, at, end, r]));
    await open([]); await tool('carc', 'arc3'); await click([-40, -30]); await click([-30, -30]); await click([-34, 0.4]); r = await f();
    ok('and where the circle does not reach that far it is not held level', near(r.ents[0].c[1], -30, 0.1) && near(r.ents[0].r, 10, 0.1) && !r.cons.some(c => c.t === 'horizontal' && c.r.some(x => /p[01]/.test(x.k))), JSON.stringify(r));
  });

  await section('Values and marks', async () => {
    await open([]); await key('r'); await click([0, 0]); await move([40, 25]); await type('40'); await key('Enter'); await type('25'); await key('Enter'); await key('Escape'); const bad = [];
    for (const hh of [60, 30, 20]) { await J(h => { const v = window.JEKcad.view; v.hh = h; v.target = [20, 12, 0]; v.dirty = true; }, hh); await wait(150); bad.push(...await J(() => { const X = window.JEKcad.sk.labels, D = X.filter(x => x.item.t === 'dim'), K = X.filter(x => x.item.t === 'con'); return K.flatMap(k => D.filter(d => k.x0 < d.x1 && k.x1 > d.x0 && k.y0 < d.y1 && k.y1 > d.y0).map(() => k.mark)); })); }
    await pic('marks'); ok('A constraint’s mark stands clear of a dimension’s value, near and far (CB-236)', !bad.length && (await f()).dims.length === 2, bad.join());
    const d = newDoc(); d.features.push(newFeature(d, 'sketch', { plane: { std: 'front' }, ents: [L('a', [0, 0], [80, 0]), L('b', [80, 0], [55, 90]), L('c', [55, 90], [49, 90]), L('e', [49, 90], [0, 0])], cons: [], dims: [{ id: 'd1', t: 'pl', r: [{ e: 'c', k: 'a' }, { e: 'a' }], v: 90, x: '90', off: [46, 0] }, { id: 'd2', t: 'len', r: [{ e: 'a' }], v: 80, x: '80' }] })); await load(d);
    await J(() => window.JEKcad.viewFrom('iso')); await wait(700); await q.click('#featureBar button:has-text("Extrude")'); await settle();
    // the lines drawn, read as they are stroked: the 90's runs from (101, 0) to (101, 90) of the sketch
    r = await J(() => { const K = window.JEKcad, c = document.getElementById('over').getContext('2d'), S = []; let p = null; const mv = c.moveTo, ln = c.lineTo; c.moveTo = function (x, y) { p = [x, y]; mv.call(c, x, y); }; c.lineTo = function (x, y) { S.push([p, [x, y]]); p = [x, y]; ln.call(c, x, y); }; K.view.dirty = true; return new Promise(res => setTimeout(() => { delete c.moveTo; delete c.lineTo; const A = K.project([101, 0, 0]), B = K.project([101, 0, 90]), n = (u, w) => Math.hypot(u[0] - w[0], u[1] - w[1]) < 1.5; res([S.some(([u, w]) => (n(u, A) && n(w, B)) || (n(u, B) && n(w, A))), S.length, A, B]); }, 400)); });
    await pic('leaning'); ok('A dimension’s line lies in its sketch’s plane when the sketch is seen at a slant (CB-229)', r[0], JSON.stringify(r)); await key('Escape'); await settle();
  });

  await section('Pictures and panels', async () => {
    await open([L('l', [-40, 0], [0, 2]), L('m', [-40, 20], [0, 26])]); await tool('line', 'line'); await q.hover('[data-sktool="line"]'); await wait(300);
    const col = () => J(() => window.getComputedStyle(document.querySelector('[data-sktool="line"]')).backgroundColor), under = await col(); await q.mouse.move(700, 500); await wait(300); const away = await col();
    r = await J(() => { const g = s => document.querySelector(s + ' svg').innerHTML; return [g('[data-skpick="cline"]') !== g('[data-sktool="construct"]'), g('[data-skpick="circle3"]') !== g('[data-skpick="circle"]')]; });
    ok('The tool in hand is as orange under the pointer as away from it, and Centre line has a picture of its own (CB-237)', under === away && r.every(Boolean), JSON.stringify([under, away, r]));
    const jumps = {};
    for (const [t, g] of [['mirror'], ['lpat', 'mirror'], ['cpat', 'mirror'], ['transform', 'mirror']]) { await key('Escape'); await key('Escape'); await tool(t, t === 'mirror' ? null : g); const y = () => J(() => document.getElementById('mirrorOk').getBoundingClientRect().y), y0 = await y(); await click([-30, 0.5]); jumps[t] = [await J(() => window.JEKcad.sk.sel.length), Math.round(10 * (await y() - y0)) / 10]; if (t === 'mirror') await pic('mirror'); }
    ok('Nothing in the panels of Mirror, the patterns and Transform moves as the first shape is chosen (CB-240)', Object.values(jumps).every(x => x[0] === 1 && x[1] === 0), JSON.stringify(jumps));
  });

  await section('What an extrude takes', async () => {
    const slit = box('t', 20, 2, 5, -1), plate = [...box('s', 30, 30, -15, -15), C('c', [0, 0], 6.35)], words = () => J(() => { const e = document.getElementById('allTaken'); return e ? e.textContent : ''; });
    const go = async ents => { await open(ents); await q.click('#sketchOk'); await settle(); await q.click('#featureBar button:has-text("Extrude")'); await settle(); const x = [await J(() => window.JEKcad.app.editing.f.regions.length), await words()]; return x; };
    const cut = await go([...plate, ...slit]); await pic('pieces'); await key('Escape'); await settle(); const hole = await go(plate); await key('Escape'); await settle(); const two = await go([...box('s', 10, 10), ...box('t', 10, 10, 20)]); await key('Escape'); await settle();
    ok('Shapes that cross: the panel says that every piece is taken and how to leave one out; a plate with a hole, or two shapes apart, say nothing (CB-218)', cut[0] === 5 && /cross, so all 5 pieces are taken\. Click a piece/.test(cut[1]) && hole.join() === '1,' && two.join() === '2,', JSON.stringify([cut, hole, two]));
  });

  await section('Words of a Hole', async () => {
    const d = newDoc(), s = newFeature(d, 'sketch', { plane: { std: 'top' }, ents: box('s', 60, 40) }); d.features.push(s); const e = newFeature(d, 'extrude', { sketch: s.id, depth: '10' }); e.regions = [[30, 20]]; d.features.push(e); await load(d);
    await J(() => window.JEKcad.viewFrom('top')); await wait(700); await q.click('#featureBar button:has-text("Hole")'); await settle();
    const c = await J(() => window.JEKcad.project([30, 20, 10])), o = await q.locator('#over').boundingBox(); await q.mouse.move(o.x + c[0] + 4, o.y + c[1] + 3, { steps: 4 }); await wait(200); const tip = await J(() => (window.JEKcad.app.hover || {}).snap); await q.mouse.click(o.x + c[0] + 4, o.y + c[1] + 3); await settle(); const help = await J(() => document.getElementById('holeHelp').textContent); await pic('hole');
    ok('A Hole put at the middle of a face says that it is the middle as the face is now, and what would hold it (CB-212)', /middle of the face as it is now/.test(tip || '') && /a hole stays where it is/.test(help) && /exact place/.test(help), JSON.stringify([tip, help]));
    await q.click('#holeSizes'); await settle(); const says = await said(); await click((await f()).ents.find(x => x.t === 'point').c); const a = await J(() => window.JEKcad.project([0, 12, 10])); await q.mouse.move(o.x + a[0], (await q.locator('#over').boundingBox()).y + a[1], { steps: 4 }); await q.mouse.down(); await q.mouse.up(); await wait(80); await move([12, 28]); await click([12, 28]); const asks = await J(() => !!document.getElementById('dimInput')); await key('Escape');
    ok('Set its exact place… says each click, the one that puts the size down among them, and they work (CB-210)', /the point, then an edge of the part, then where the size goes, and type it/.test(says) && asks, JSON.stringify([says, asks]));
  });

  await section('Silhouette', async () => {
    const d = newDoc(); d.features.push(newFeature(d, 'sketch', { plane: { std: 'top' }, ents: [{ id: 'e', t: 'ellipse', c: [0, 30], rx: 14, ry: 7, rot: 0 }, ...box('s', 20, 20, -10, -20)] })); const e = newFeature(d, 'extrude', { sketch: d.features[0].id, depth: '10' }); e.regions = [[0, 30], [0, -10]]; d.features.push(e, newFeature(d, 'sketch', { plane: { std: 'right' }, ents: [] })); await load(d);
    await J(() => window.JEKcad.editFeature(2)); await settle(); await J(() => window.JEKcad.fit()); await settle(); await tool('silh', 'use'); await quiet(); await click([30, 5]); await wait(900); r = await f(); const s = await said(); await pic('silhouette');
    const ys = r.ents.filter(x => x.t === 'line').map(x => x.a[0]).sort((a, c) => a - c);
    ok('The silhouette of an ellipse pushed out is found wherever on its side is clicked: two lines, each tied to its face (CB-221)', r.ents.length === 2 && near(ys[0], 23, 0.01) && near(ys[1], 37, 0.01) && r.ents.every(x => x.src && x.src.kind === 'silh') && /they follow/.test(s), JSON.stringify([r.ents, s]));
    await quiet(); await click([-10, 5]); await wait(500); ok('A flat face says that it is flat', /flat, so it has no silhouette/.test(await said()), await said());
    await J(() => { const K = window.JEKcad; K.finishSketch(); }); await settle(); await J(() => { const K = window.JEKcad; K.checkpoint(); K.doc().features[1].depth = '16'; K.changed(); }); await settle(); await J(() => window.JEKcad.editFeature(2)); await settle();
    r = await f(); ok('and the lines follow the side when it is made taller', r.ents.length === 2 && r.ents.every(x => near(Math.abs(x.a[1] - x.b[1]), 16, 1e-3)), JSON.stringify(r.ents));
  });

  ok('No page errors in the sketch checks', !qe.length, qe.join(' | '));
  await q.close();
}
