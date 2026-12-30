import { newDoc, newFeature } from '../src/core/doc.js';
import { rectSketch } from './node/helpers.mjs';
/* What clicks, drags and the right button do in a sketch: a dimension put where it is clicked, Select's clicks that add,
   its menu and its box, what a point is held level with and joined to, and a cut corner's sizes. Driven with the mouse.
   Called by browser.mjs with its own browser, base address and ok. */
const near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;

export async function checkPicks(b, base, ok, shot) {
  const q = await b.newPage({ viewport: { width: 1400, height: 880 } }), qe = [];
  q.on('pageerror', e => qe.push(e.message));
  await q.goto(base + '/jek/tools/jekcad.html?test');
  await q.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 });
  const J = (f, a) => q.evaluate(f, a), wait = ms => q.waitForTimeout(ms);
  const settle = async () => { await wait(250); await q.waitForFunction(() => window.JEKcad.regenIdle() && !window.JEKcad.app.busy && !window.JEKcad.view.anim, null, { timeout: 30000 }).catch(() => {}); await wait(100); };
  const px = async uv => { const r = await J(async u => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.toScreen(u); }, uv), o = await q.locator('#over').boundingBox(); return [o.x + r[0], o.y + r[1]]; };
  const move = async uv => { const c = await px(uv); await q.mouse.move(c[0], c[1], { steps: 3 }); await wait(40); };
  const click = async (uv, o) => { const c = await px(uv); await q.mouse.move(c[0], c[1], { steps: 3 }); await q.mouse.click(c[0], c[1], o); await wait(40); };
  const drag = async (u, w, o = {}) => { const c = await px(u), z = await px(w); await q.mouse.move(c[0], c[1]); await q.mouse.down(o); await q.mouse.move(z[0], z[1], { steps: 8 }); if (o.held) await o.held(); await q.mouse.up(o); await wait(80); };
  // a sketch on Top of these shapes, opened, 120 mm of it up the view about mid
  const open = async (ents, cons, dims, mid) => {
    const d = newDoc(); d.features.push(newFeature(d, 'sketch', { plane: { std: 'top' }, ents, cons: cons || [], dims: dims || [] }));
    await J(t => { const K = window.JEKcad; if (K.app.sketch) K.cancelSketch(); K.load(JSON.parse(t)); }, JSON.stringify(d)); await settle();
    await J(() => window.JEKcad.editFeature(0)); await settle();
    await J(c => { const v = window.JEKcad.view; v.hh = 60; v.target = [...c, 0]; v.dirty = true; }, mid || [0, 0]); await wait(150);
  };
  const f = () => J(() => { const x = window.JEKcad.app.sketch.f; return { ents: x.ents, cons: x.cons, dims: x.dims }; }), sel = () => J(() => window.JEKcad.sk.sel.map(x => x.t + ':' + (x.id || x.e + '.' + (x.k || ''))).join());
  const hint = () => J(() => document.getElementById('hint').textContent), box = () => J(() => { const i = document.getElementById('dimInput'); return i && { v: i.value, all: i.selectionEnd - i.selectionStart === i.value.length && document.activeElement === i }; });
  const depth = () => J(() => window.JEKcad.sk.undo.length), key = async k => { await q.keyboard.press(k); await wait(40); }, menu = () => J(() => [...document.querySelectorAll('.cad-rowmenu button')].map(x => x.textContent).join('|')), row = async t => { await q.click('.cad-rowmenu button:has-text("' + t + '")', { timeout: 3000 }); await wait(60); };
  const section = async (name, fn) => { try { await fn(); } catch (err) { ok(name, false, err.message.split('\n').slice(0, 3).join(' ')); await q.keyboard.press('Escape').catch(() => {}); } };
  const P = (id, c) => ({ id, t: 'point', c }), L = (id, a, c) => ({ id, t: 'line', a, b: c });
  let r;

  // the keys of someone quick, or of a page slow to give the box the keyboard (its timers held back here)
  await section('A size typed before its box has the keyboard', async () => {
    await open([P('p', [0, 0]), { id: 'c', t: 'circle', c: [-40, 20], r: 8 }]); await key('d');
    await J(() => { const was = window.setTimeout; window.__timer = was; window.setTimeout = (fn, ms, ...a) => was(fn, ms || 500, ...a); });
    const got = [];
    for (const keys of [['7', 'Enter'], ['1', '0', 'Enter'], ['Enter']]) {
      await click([-32, 20]); await click([-20, 30]); got.push(await J(() => { const i = document.getElementById('dimInput'); return !!i && document.activeElement !== i; }));
      for (const k of keys) await q.keyboard.press(k);
      got.push((await f()).dims.map(d => d.x).join(), !!(await box())); await wait(600); await J(() => document.getElementById('dimInput') && document.getElementById('dimInput').blur()); await q.keyboard.press('Control+z'); await wait(60);
    }
    await J(() => { window.setTimeout = window.__timer; });
    ok('A size typed before its box has the keyboard goes into the box, and Enter takes it (CB-245)', got.join() === 'true,7,false,true,10,false,true,16,false', JSON.stringify(got));
  });
  await section('A dimension put where it is clicked', async () => {
    await open([P('p', [10, 5]), P('q', [40, 25]), L('l', [-60, -20], [-20, -20]), L('m', [-60, -40], [-25, -30]), { id: 'c', t: 'circle', c: [-40, 20], r: 8 }, { id: 'a', t: 'arc', c: [50, -30], r: 10, a0: 0, a1: 180 }]);
    await key('d'); const h0 = await hint(); await click([10, 5]); const h1 = await hint(); await click([40, 25]); const h2 = await hint(), none = await box(), now = [];
    for (const u of [[25, 45], [65, 15], [25, 15]]) { await move(u); now.push(await J(() => { const n = window.JEKcad.sk.dimNew; return n && [n.dir, +n.v.toFixed(2)].join(' '); })); }
    await move([25, 45]); if (shot) await shot(q, 'picks-dimension'); const n0 = (await f()).dims.length;
    await click([25, 45]);
    // (the box takes the keyboard a turn after it opens: waited for, a second at most, then read)
    await q.waitForFunction(() => { const i = document.getElementById('dimInput'); return i && document.activeElement === i; }, null, { timeout: 1000 }).catch(() => {}); r = await box(); const D = (await f()).dims[0], at = D && await J(() => { const J2 = window.JEKcad, l = J2.sk.dimPos.get(J2.app.sketch.f.dims[0].id); return l; }), want = await J(() => window.JEKcad.toScreen([25, 45]));
    ok('A dimension between two points goes with the pointer before anything is made: level above them, upright beside, straight between; the next click puts it there and asks for its value (CB-146, CB-201)', !none && n0 === 0 && now.join() === 'h 30,v 20, 36.06' && r && r.v === '30' && r.all && D.dir === 'h' && near(at[0], want[0], 1.5) && near(at[1], want[1], 1.5), JSON.stringify([none, n0, now, r, D, at, want]));
    ok('The hint says each step of it: what to click, the second thing, where the value goes, and to type it', /or two things/.test(h0) && /second point/.test(h1) && /above or below.*level.*beside.*upright.*straight/.test(h2) && /Type the value, then Enter/.test(await hint()), JSON.stringify([h0, h1, h2, await hint()]));
    await q.keyboard.type('33'); await key('Enter'); r = await f();
    ok('The value typed is taken, across only', r.dims.length === 1 && near(Math.abs(r.ents[1].c[0] - r.ents[0].c[0]), 33) && near(r.ents[1].c[1] - r.ents[0].c[1], 20, 1e-4), JSON.stringify([r.dims, r.ents.slice(0, 2)]));
    // one thing by itself: nothing is made by the click on it
    const one = async (on, to) => { await click(on); const early = !!(await box()); await click(to); const v = await box(); await key('Enter'); return [early, v && v.v].join(); };
    const got = [await one([-40, -20], [-40, -10]), await one([-32, 20], [-20, 30]), await one([50, -20], [50, -5])]; r = (await f()).dims.slice(1).map(d => d.t + (d.off ? '*' : '')).join();
    ok('A line, a circle and an arc alone are placed the same way (CB-201)', got.join('|') === 'false,40|false,16|false,10' && r === 'len*,dia*,rad*', JSON.stringify([got, r]));
    // a click on another thing picks it, and still makes nothing
    await click([-55, -20]); await click([-42.5, -35]); const mid = [await box(), (await f()).dims.length]; await click([-5, -25]); const ang = await box(); await key('Escape'); const left = (await f()).dims.length;
    ok('A second line clicked is measured to, not taken for a place; the angle is placed by the click after, and Esc in its box keeps none', !mid[0] && mid[1] === 4 && ang && near(+ang.v, 15.95, 0.1) && left === 4, JSON.stringify([mid, ang, left]));
    // a right-click, then Esc, lets go of what is picked and keeps the tool
    await click([-55, -20]); await click([0, -45], { button: 'right' }); const t1 = await J(() => [window.JEKcad.sk.tool, !!window.JEKcad.sk.dimPick].join()); await click([-55, -20]); await key('Escape'); const t2 = await J(() => [window.JEKcad.sk.tool, !!window.JEKcad.sk.dimPick].join()); await key('Escape');
    ok('A right-click or Esc lets go of what was picked first, then of the tool', t1 === 'dim,false' && t2 === t1 && await J(() => window.JEKcad.sk.tool) === 'select', JSON.stringify([t1, t2]));
    await open([{ id: 'c', t: 'circle', c: [-40, 20], r: 8 }, L('l', [0, 0], [30, 0])]); await key('d'); await click([-32, 20]); await q.keyboard.type('12'); await key('Enter'); r = await f();
    await click([-34, 20]); await click([15, 0]); await click([-55, 10]); const cl = await box(); await key('Enter');
    ok('A size typed straight after the circle is clicked is its size; a circle then a line is its centre’s distance from the line', near(r.ents[0].r, 6) && r.dims[0].x === '12' && cl && cl.v === '20', JSON.stringify([r.ents[0], r.dims, cl]));
  });

  await section('An outline closed a hair off straight, and a slot typed', async () => {
    // an L whose last corner is 0.01 mm to the left of its start, closed there
    const O = off => [[L('a', [0, 0], [50, 0]), L('b', [50, 0], [50, 18]), L('c', [50, 18], [6 + off, 18]), L('d', [6 + off, 18], [6 + off, 28]), L('e', [6 + off, 28], [off, 28])],
      [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e']].map(([x, y], i) => ({ id: 'j' + i, t: 'coincident', r: [{ e: x, k: 'b' }, { e: y, k: 'a' }] })).concat([{ id: 'o', t: 'coincident', r: [{ e: 'a', k: 'a' }, { e: 'origin' }] }, ...[['a', 'horizontal'], ['b', 'vertical'], ['c', 'horizontal'], ['d', 'vertical'], ['e', 'horizontal']].map(([x, t]) => ({ id: 'w' + x, t, r: [{ e: x }] }))]),
      [['a', 50], ['b', 18], ['d', 10], ['e', 6]].map(([x, v]) => ({ id: 'd' + x, t: 'len', r: [{ e: x }], v, x: String(v) }))];
    const close = async (o, extra) => { const [e, c, d] = O(o); await open(e, c.concat(extra || []), d, [25, 14]); await key('l'); await click([o, 28]); await click([0, 0]); const x = await f(), l = x.ents.find(z => z.t === 'line' && !['a', 'b', 'c', 'd', 'e'].includes(z.id)); return [x, l, l && x.cons.filter(z => z.r.length === 1 && z.r[0].e === l.id).map(z => z.t).join()]; };
    let [x, l, tie] = await close(-0.01); if (shot) await shot(q, 'picks-closed');
    ok('An outline closed 0.01 mm off straight has its last edge made upright, and says so with its mark (CB-228)', tie === 'vertical' && Math.abs(l.a[0] - l.b[0]) < 1e-6 && near(Math.hypot(x.ents[4].b[0] - x.ents[4].a[0], x.ents[4].b[1] - x.ents[4].a[1]), 6) && Math.hypot(...x.ents[0].a) < 1e-6, JSON.stringify([tie, l]));
    [x, l, tie] = await close(-3);
    ok('One that leans by 3 mm is left leaning', tie === '' && Math.abs(l.a[0] - l.b[0]) > 2.9, JSON.stringify([tie, l]));
    [x, l, tie] = await close(-0.01, [{ id: 'fx', t: 'fix', r: [{ e: 'e', k: 'b' }], at: [-0.01, 28] }]); const said = await J(() => document.getElementById('toast').textContent);
    ok('Where nothing it joins can move, it is drawn as it is and that is said', tie === '' && x.ents.length === 6 && near(x.ents[4].b[0], -0.01, 1e-6) && /not quite upright/.test(said), JSON.stringify([tie, l, said]));
    // a slot from the origin and one from nowhere: level as they are clicked, and as their length is typed
    const slot = async (from, how) => { await open([P('p', [70, 55])]); await key('Escape'); await J(() => window.JEKcad.setTool('slot')); await click(from); await move([from[0] + 30, from[1] + 0.3]); if (how) { await q.keyboard.type('50'); await key('Enter'); await wait(60); await q.keyboard.type('20'); await key('Enter'); } else { await click([from[0] + 50, from[1] + 0.3]); await click([from[0] + 20, from[1] + 10]); } const y = await f(), k = y.ents.find(e => e.t === 'line' && e.k); return k ? [Math.abs(k.a[1] - k.b[1]) < 1e-6, y.cons.filter(c => c.t === 'horizontal').length, y.dims.map(d => d.v).join('x'), +Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1]).toFixed(3)].join() : 'none'; };
    const got = [await slot([0, 0], true), await slot([0, 0], false), await slot([-20, 20], true), await slot([-20, 20], false)];
    ok('A slot drawn level is held level, its length clicked or typed, from the origin or from anywhere (CB-227)', got[0] === 'true,1,50x20,50' && got[2] === 'true,1,50x20,50' && /^true,1,,/.test(got[1]) && /^true,1,,/.test(got[3]), JSON.stringify(got));
  });

  await section('Level with what is near', async () => {
    // 60 mm half the view's height: about 7 px to the mm
    await open([P('p', [-70, 30.2])]); const mm = await J(() => { const K = window.JEKcad, a = K.toScreen([0, 0]), c = K.toScreen([1, 0]); return Math.hypot(c[0] - a[0], c[1] - a[1]); });
    const ties = async uv => { await key('p'); await click(uv); const x = await f(), n = x.cons.length; await key('Control+z'); return n; };
    const off = 3 / mm, far = [-70 + 480 / mm, 30.2 + off], close = [-70 + 110 / mm, 30.2 + off];
    r = [await ties(far), await ties(close), await ties([250 / mm, off]), await ties([480 / mm, off])];
    ok('A point is held level with another only when it is near: not with one 480 pixels off, but with one 110 off, and with the origin from anywhere (CB-43)', r.join() === '0,1,1,1', JSON.stringify([r, mm]));
    await key('l'); await click([-10, -20]); await click([60, -20 + off]); await key('Escape'); r = await f();
    ok('A long line nearly level is held level still', r.cons.some(c => c.t === 'horizontal' && c.r.length === 1), JSON.stringify(r.cons));
  });

  await section('A point dropped on another', async () => {
    const lines = [L('l', [10, 10], [40, 10]), L('m', [-40, -10], [-20, 20])];
    await open(lines); let seen = null; await drag([10, 10], [0.4, 0.4], { held: async () => { seen = await J(() => !!window.JEKcad.sk.dropOn); if (shot) await shot(q, 'picks-drop'); } }); r = await f(); const said = await J(() => document.getElementById('toast').textContent), n = await depth();
    ok('A corner dropped by the origin is joined to it, shown before it is let go and said after (CB-44)', seen === true && r.cons.length === 1 && r.cons[0].t === 'coincident' && r.cons[0].r.some(x => x.e === 'origin') && near(Math.hypot(...r.ents[0].a), 0) && /Joined to the origin.*Shift/.test(said) && n === 1, JSON.stringify([seen, r.cons, r.ents[0], said, n]));
    await drag([0, 0], [12, -8]); const held = await f(); ok('and stays there when it is dragged again', near(Math.hypot(...held.ents[0].a), 0) && held.cons.length === 1, JSON.stringify(held));
    const B = r.ents[0].b; await drag(B, [-19.7, 19.8]); r = await f();
    ok('A line’s end dropped by another’s is joined to it', r.cons.length === 2 && near(r.ents[0].b[0], r.ents[1].b[0]) && near(r.ents[0].b[1], r.ents[1].b[1]), JSON.stringify(r));
    await key('Control+z'); const u1 = await f(); await key('Control+z'); const u2 = await f();
    ok('Undo takes the drag and the join away in one step', u1.cons.length === 1 && u2.cons.length === 0 && near(u2.ents[0].a[0], 10), JSON.stringify([u1.cons.length, u2]));
    await q.keyboard.down('Shift'); await drag([10, 10], [0.4, 0.4]); await q.keyboard.up('Shift'); r = await f();
    ok('With Shift held it is dropped where the pointer is, and joined to nothing', r.cons.length === 0 && near(r.ents[0].a[0], 0.4, 0.2) && Math.hypot(...r.ents[0].a) > 0.1, JSON.stringify(r));
    // held by its sizes 0.5 off the origin: it cannot get there, so it is not joined and nothing is thrown about
    await open([L('l', [0.8, 0], [30, 0]), P('p', [30, 0])], [{ id: 'x', t: 'fix', r: [{ e: 'l', k: 'b' }], at: [30, 0] }, { id: 'h', t: 'horizontal', r: [{ e: 'l' }] }], [{ id: 'd', t: 'len', r: [{ e: 'l' }], v: 29.2, x: '29.2' }]);
    await drag([0.8, 0], [0, 0]); r = await f(); ok('One held off it by a size is not joined', r.cons.length === 2 && near(r.ents[0].a[0], 0.8), JSON.stringify(r));
    // a rectangle's corner brought to its next one: the side between is not shrunk to nothing
    const d = newDoc(), s = rectSketch(d, 30, 20, null, [10, 10]); await open(s.ents, s.cons, []); const e0 = (await f()).ents; await drag(e0[0].a, e0[0].b); r = await f();
    ok('A corner is not joined to the next one of its own side', r.cons.length === s.cons.length, JSON.stringify(r.cons));
  });

  await section('Choosing in a sketch', async () => {
    const shapes = [L('l', [-40, 0], [0, 0]), L('m', [-40, 20], [0, 26]), { id: 'c', t: 'circle', c: [40, 20], r: 8 }];
    await open(shapes, [], [{ id: 'd', t: 'dia', r: [{ e: 'c' }], v: 16, x: '16' }]); await key('s'); await click([-30, 0]); await click([-20, 23]); const two = await sel(), h = await hint(); await click([-30, 0]); const one = await sel(); await q.keyboard.down('Shift'); await click([32, 20]); await q.keyboard.up('Shift'); const more = await sel(); await click([20, -40]); const no = await sel();
    ok('A plain click adds to what is chosen, one on a chosen thing lets it go, Shift+click goes on working, and a click on nothing lets all go (CB-38)', two === 'ent:l,ent:m' && one === 'ent:m' && more === 'ent:m,ent:c' && no === '' && /^2 chosen/.test(h), JSON.stringify([two, one, more, no, h]));
    // a drag of something not chosen moves that, and leaves what is chosen chosen and where it is
    await click([-30, 0]); await drag([-20, 23], [-20, 30]); r = await f();
    ok('A shape dragged that is not chosen moves by itself, and what is chosen stays so (CB-38)', await sel() === 'ent:l' && near(r.ents[1].a[1], 27, 0.3) && r.ents[0].a[1] === 0, JSON.stringify([await sel(), r.ents]));
    // two lines and Parallel; the next click starts again
    await click([-20, 30]); await q.click('[data-con="parallel"]'); await wait(80); const par = (await f()).cons.length; await click([32, 20]);
    ok('Two lines clicked one after the other take Parallel; the next click after it begins again', par === 1 && await sel() === 'ent:c', JSON.stringify([par, await sel()])); await click([20, -40]);
    // the menu of a shape, of a dimension, and of several
    await click([32, 20], { button: 'right' }); const m1 = await menu(); if (shot) await shot(q, 'picks-menu'); await row('Make construction'); r = await f(); const k = !!r.ents[2].k;
    const lab = await J(() => { const l = window.JEKcad.sk.labels.find(x => x.item.t === 'dim'), o = document.getElementById('over').getBoundingClientRect(); return [o.x + (l.x0 + l.x1) / 2, o.y + (l.y0 + l.y1) / 2]; });
    await q.mouse.click(...lab, { button: 'right' }); const m2 = await menu(); await row('Change its value'); const b2 = await box(); await key('Escape'); await q.mouse.click(...lab, { button: 'right' }); await row('Delete'); r = await f();
    ok('A right-click on a shape opens its menu, with construction and Delete; on a dimension, its value and Delete (CB-41)', m1 === 'Make construction|Delete this circle' && k && m2 === 'Change its value…|Delete this dimension' && b2 && b2.v === '16' && r.dims.length === 0 && r.ents.length === 3, JSON.stringify([m1, k, m2, b2, r.dims.length]));
    await click([20, -40]); await click([-30, 0]); await click([32, 20]); await click([32, 20], { button: 'right' }); const m3 = await menu(); await row('Delete'); r = await f(); await key('Control+z'); const back = (await f()).ents.length;
    ok('Among several chosen it is for them all, and Undo brings them back in one step', /Delete the 2 chosen/.test(m3) && r.ents.map(e => e.id).join() === 'm' && back === 3, JSON.stringify([m3, r.ents.length, back]));
    // a right drag turns the view and opens nothing; a right-click with a tool in hand puts it down
    const eye = () => J(() => window.JEKcad.view.q.map(v => +v.toFixed(3)).join()), v0 = await eye(); await drag([32, 20], [50, 0], { button: 'right' }); const v1 = await eye(), m4 = await menu(); await J(() => window.JEKcad.viewFrom('top')); await settle();
    await key('l'); await click([32, 20], { button: 'right' }); const m5 = await menu(), tool = await J(() => window.JEKcad.sk.tool);
    ok('A right-drag from a shape still turns the view, and a right-click with a tool in hand puts it down: no menu from either', v0 !== v1 && m4 === '' && m5 === '' && tool === 'select', JSON.stringify([v0, v1, m4, m5, tool]));
    // joined ends come apart again
    await open([L('l', [-40, 0], [0, 0]), L('m', [0, 0], [30, 20])], [{ id: 'j', t: 'coincident', r: [{ e: 'l', k: 'b' }, { e: 'm', k: 'a' }] }]); await click([0, 0], { button: 'right' }); const m6 = await menu(); await row('Separate'); r = await f();
    ok('The menu of a joined end separates it', /^Make construction\|Separate from what it is joined to\|Delete this line$/.test(m6) && r.cons.length === 0 && r.ents.length === 2, JSON.stringify([m6, r.cons]));
  });

  await section('A box in a sketch', async () => {
    const J2 = (id, a, k, c, k2) => ({ id, t: 'coincident', r: [{ e: a, k }, { e: c, k: k2 }] });
    await open([L('l', [-40, 0], [0, 0]), L('m', [0, 0], [30, 20]), L('n', [-40, 30], [-10, 32]), P('p', [-30, 10])], [J2('j', 'l', 'b', 'm', 'a')]);
    await drag([-50, 40], [-8, -10]); const s1 = await sel();
    await click([40, -40]); await drag([-5, 5], [45, -5]); const s2 = await sel();
    await click([40, -40]); await drag([-50, 5], [40, -10]); await wait(50); const s3 = await sel(); await key('Delete'); r = await f();
    ok('A box takes the points in it of shapes not wholly in it, one where two meet, and none beside a shape taken whole (CB-97)', s1 === 'ent:n,ent:p,pt:l.a' && s2 === 'pt:l.b' && s3 === 'ent:l', JSON.stringify([s1, s2, s3]));
    ok('and Delete after a box takes away the whole shapes alone', r.ents.map(e => e.id).join() === 'm,n,p', JSON.stringify(r.ents.map(e => e.id)));
    // two stray ends boxed, then Horizontal: they are two points to it
    await open([L('l', [-40, 0], [0, 4]), L('m', [30, 40], [10, 0])]); await drag([-6, 8], [16, -6]); const s4 = await sel(); await q.click('[data-con="horizontal"]'); await wait(80); r = await f();
    ok('Two lines’ ends boxed take a constraint between them', s4 === 'pt:l.b,pt:m.b' && r.cons.length === 1 && near(r.ents[0].b[1], r.ents[1].b[1]), JSON.stringify([s4, r.cons]));
  });

  await section('A cut corner', async () => {
    const d = newDoc(), s = rectSketch(d, 60, 40); s.dims.forEach((x, i) => { x.v = i ? 40 : 60; }); await open(s.ents, s.cons, s.dims, [30, 20]); await key('Escape');
    await q.click('[data-skgroup="fillet"]'); await q.click('[data-skpick="chamfer"]'); await q.fill('[data-skopt="chamferD"]', '4'); await key('Tab'); for (const c of [[60, 0], [60, 40]]) await click(c); await key('Escape'); if (shot) await shot(q, 'picks-corners');
    const text = () => f().then(x => x.dims.map(z => z.t + '=' + z.x).join()), t0 = await text(), all = await J(() => window.JEKcad.sk.defined.size === window.JEKcad.app.sketch.f.ents.length);
    ok('Two corners chamfered: the 60 and the 40 stay, each chamfer reads the 4 that was typed, and all is still defined (CB-36, CB-175)', t0 === 'dist=60,dist=40,dist=4,dist=4' && all, JSON.stringify([t0, all]));
    const lab = await J(() => { const K = window.JEKcad, p = K.sk.dimPos.get(K.app.sketch.f.dims[0].id), o = document.getElementById('over').getBoundingClientRect(); return [o.x + p[0], o.y + p[1]]; });
    await q.mouse.dblclick(...lab); await q.waitForSelector('#dimInput', { timeout: 3000 }); await wait(40); await q.fill('#dimInput', '50'); await key('Enter'); r = await f(); const xs = r.ents.filter(e => e.t === 'line').flatMap(e => [e.a[0], e.b[0]]), ys = r.ents.filter(e => e.t === 'line').flatMap(e => [e.a[1], e.b[1]]);
    ok('The 60 typed as 50 afterwards: 50 across the corners that were, 40 up', near(Math.max(...xs) - Math.min(...xs), 50, 1e-5) && near(Math.max(...ys) - Math.min(...ys), 40, 1e-5), JSON.stringify([xs, ys]));
    await key('Control+z'); await key('Control+z'); const t1 = await text(); await key('Control+z');
    ok('Each corner is one step of Undo', t1 === 'dist=60,dist=40,dist=4' && await text() === 'len=60,len=40', JSON.stringify([t1, await text()]));
  });
  ok('None of it raised an error in the page', !qe.length, qe.join(' | '));
  await J(() => { if (window.JEKcad.app.sketch) window.JEKcad.cancelSketch(); });
  await q.close();
}
