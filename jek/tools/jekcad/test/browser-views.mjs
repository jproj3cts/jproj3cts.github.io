import { newDoc, newFeature } from '../src/core/doc.js';
import { circleSketch, pointsSketch, rectSketch } from './node/helpers.mjs';
/* The view and its cube, the section, measuring, the lists' menus and what a drawing holds to, each driven as a person
   does, with the mouse and the keys (the CB numbers are the user simulator's ledger's, test/usersim/CAD-BUGS.md).
   Called by browser.mjs with its own browser, base address and ok. */
const near = (a, b, t) => Math.abs(a - b) <= t;
/* a block w × h × t; its extrude's id as ex, for what is put on it */
function block(w, h, t) { const d = newDoc(), s = rectSketch(d, w, h); s.hide = true; const ex = newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], depth: String(t), op: 'new' }); d.features.push(s, ex); return { d, s, ex }; }
/* … drilled at pts from the top */
function drilled(w, h, t, pts, hole) {
  const B = block(w, h, t), ps = pointsSketch(B.d, pts, { kind: 'face', part: B.ex.id, names: [B.ex.id + '.end'], pt: [1, 1, t], type: 'plane', out: true });
  ps.hide = true; B.d.features.push(ps, newFeature(B.d, 'hole', Object.assign({ sketch: ps.id, end: 'through' }, hole)));
  return Object.assign(B, { ps });
}

/* a page with JEKcad open, and what a test does on it */
async function page(b, base, size) {
  // (883: the view 784 px high, for which the checks of an edge's own pixels below were measured)
  const q = await b.newPage({ viewport: size || { width: 1400, height: 883 }, acceptDownloads: true }), errors = [];
  q.on('pageerror', e => errors.push(e.message));
  await q.goto(base + '/jek/tools/jekcad.html?test');
  await q.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 }).catch(() => {});
  const J = (f, a) => q.evaluate(f, a), wait = ms => q.waitForTimeout(ms);
  const settle = async () => { await wait(300); await q.waitForFunction(() => window.JEKcad.regenIdle() && !window.JEKcad.app.busy, null, { timeout: 30000 }).catch(() => {}); await wait(150); };
  const load = async d => { await J(t => { const K = window.JEKcad; if (K.app.editing) K.closeDialog(); if (K.app.sketch) K.cancelSketch(); K.load(JSON.parse(t)); }, JSON.stringify(d)); await settle(); };
  const at = async w => { const r = await J(async w2 => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.project(w2); }, w), o = await q.locator('#over').boundingBox(); return [o.x + r[0], o.y + r[1]]; };
  const click = async (w, o) => { const c = await at(w); await q.mouse.move(c[0], c[1], { steps: 2 }); await q.mouse.click(c[0], c[1], o); };
  const view = async v => { await J(k => window.JEKcad.viewFrom(k), v); await wait(300); };
  const toast = () => J(() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.textContent : ''; });
  const quiet = () => J(() => document.getElementById('toast').classList.remove('show'));
  // the rows of the menu open: { what each says: [can it be chosen, its tip] }
  const menu = s => J(k => Object.fromEntries([...document.querySelectorAll(k + ' button')].map(x => [x.textContent, [!x.disabled, x.title]])), s);
  // the colours drawn in the 3D view in a square n across about a point of the model
  const seen = (w, n = 9) => J(([w2, n2]) => { const K = window.JEKcad, r = K.project(w2), cv = document.getElementById('view'), k = cv.width / K.view.w, c = document.createElement('canvas'); c.width = c.height = n2; const g = c.getContext('2d'); g.drawImage(cv, r[0] * k - n2 / 2, r[1] * k - n2 / 2, n2, n2, 0, 0, n2, n2); const d = g.getImageData(0, 0, n2, n2).data, out = []; for (let i = 0; i < d.length; i += 4) out.push([d[i], d[i + 1], d[i + 2]]); return out; }, [w, n]);
  return { q, errors, J, wait, settle, load, at, click, view, toast, quiet, menu, seen };
}

export async function checkViews(b, base, ok, shot) {
  const { q, errors, J, wait, settle, load, at, click, view, toast, quiet, menu, seen } = await page(b, base);
  let r;

  /* ---------- measuring ---------- */
  await load(block(40, 30, 20).d); await view('iso');
  const stale = [], gap = await q.locator('#over').boundingBox();
  for (let i = 0; i < 6; i++) {
    // a face, then nothing: the first measurement is still on its way when nothing is chosen any more
    await click([20, 15, 20]); await wait(20); await q.mouse.click(gap.x + 60, gap.y + 500);
    await wait(400); stale.push(await J(() => document.getElementById('measure').hidden));
  }
  await click([20, 15, 20]); await wait(400); const shown = await J(() => !document.getElementById('measure').hidden);
  ok('A measurement still on its way does not come back once nothing is chosen (CB-130)', stale.every(Boolean) && shown, JSON.stringify([stale, shown]));
  // the angle of an upright edge from the top, and of one lying in it
  const angle = async (a, c) => { await q.keyboard.press('Escape'); await click(a); await click(c); await wait(500); return J(() => { const m = [...document.querySelectorAll('#measureRows dt')].find(x => x.textContent === 'Angle'); return m ? m.nextElementSibling.textContent : document.getElementById('measure').hidden ? 'hidden' : 'none'; }); };
  r = [await angle([20, 15, 20], [40, 0, 8]), await angle([20, 15, 20], [20, 0, 0])];
  ok('An edge square to a face reads 90°, one that lies along it no 90° (CB-154)', /^90\s?°$/.test(r[0]) && !/90/.test(r[1]) && r[1] !== 'hidden', JSON.stringify(r));
  await q.keyboard.press('Escape');

  /* ---------- the feature being edited, on the model ---------- */
  { const { d, ex } = block(40, 30, 20), side = (await J(() => window.JEKcad.app.result.parts[0].faceNames)).length;
   const names = d.features[0].ents.map(e => ex.id + '.' + e.id);
    d.features.push(newFeature(d, 'fillet', { edges: [{ kind: 'edge', part: ex.id, faces: [ex.id + '.end', names[0]], pt: [20, 0, 20], type: 'line' }], radius: '2 mm' })); await load(d); }
  await view('iso'); await q.dblclick('.cad-frow-f[data-i="2"]'); await settle();
  // the overlay's ink across the edge, a little up and down from its middle
  const thick = async w => { const c = await J(w2 => { const K = window.JEKcad, p = K.project(w2), cv = document.getElementById('over'), k = cv.width / K.view.w, d = cv.getContext('2d').getImageData(Math.round(p[0] * k), Math.round((p[1] - 12) * k), 1, Math.round(24 * k)).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128 && d[i] > 180 && d[i + 2] < 100) n++; return n / k; }, w); return +c.toFixed(1); };
  r = [await J(() => window.JEKcad.editedEdges().map(e => [e[0], e[1], e[2], e[3], e[4], e[5]].map(v => Math.round(v)).join())), await thick([20, 0, 20]), await thick([20, 30, 20])]; await shot(q, 'views-fillet');
  await J(() => { window.JEKcad.app.sel = []; const K = window.JEKcad; K.viewFrom('back'); }); await wait(300);
  r.push(await thick([10, 0, 20]));
  ok('A fillet opened shows its own edge, thick, from the front and through the part from behind (CB-174)', r[0].length === 1 && /^(0,0,20,40,0,20|40,0,20,0,0,20)$/.test(r[0][0]) && r[1] >= 3.5 && r[2] < 1 && r[3] >= 2.5, JSON.stringify(r));
  await q.click('#featureCancel'); await settle();
  ok('… and no longer once it is closed (CB-174)', (await J(() => window.JEKcad.editedEdges().length)) === 0);

  /* ---------- the edges alone, in the dark ---------- */
  await view('iso');
  const lightest = async w => Math.max(...(await seen(w)).map(c => (c[0] + c[1] + c[2]) / 3)), darkest = async w => Math.min(...(await seen(w)).map(c => (c[0] + c[1] + c[2]) / 3));
  const theme = async k => { await J(t => document.querySelector('[data-theme="' + t + '"]').click(), k); await wait(250); }, mode = async m => { await J(k => document.querySelector('[data-mode="' + k + '"]').click(), m); await wait(250); };
  const was = await J(() => (document.querySelector('[data-theme][aria-checked="true"]') || { dataset: {} }).dataset.theme);
  await theme('dark'); await J(() => { const K = window.JEKcad; K.app.doc.features[2].suppressed = true; K.changed(); }); await settle(); r = [await lightest([40, 0, 10])];
  await mode('wire'); r.push(await lightest([40, 0, 10])); await shot(q, 'views-wire-dark'); await theme('light'); r.push(await darkest([40, 0, 10]));
  await theme('dark'); r.push(await lightest([40, 0, 10])); await mode('shadedEdges'); if (was) await theme(was);
  ok('Edges only is drawn light in the dark, dark in the light, and follows a change of theme (CB-149)', r[1] > 125 && r[2] < 115 && r[3] > 125, JSON.stringify(r));

  /* ---------- the section ---------- */
  { const d = newDoc(); for (const x of [0, 30]) { const s = rectSketch(d, 30, 20, null, [x, 0]); s.hide = true; s.dims = [{ id: 'w' + x, t: 'len', r: [{ e: s.ents[0].id }], v: 10, x: '30' }, { id: 'h' + x, t: 'len', r: [{ e: s.ents[1].id }], v: 10, x: '20' }]; d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[x + 5, 5]], depth: '20', op: 'new' })); } await load(d); }
  await J(() => { const b2 = document.getElementById('btnSection'); if (b2.getAttribute('aria-checked') !== 'true') b2.click(); }); await wait(200);
  r = [await J(() => [document.getElementById('secAtBox').value, document.getElementById('secAt').value].join())];
  await q.click('#secAtBox', { clickCount: 3 }); await q.keyboard.type('-7.25'); await q.keyboard.press('Enter'); await wait(200);
  const cut = () => J(() => { const s = window.JEKcad.view.section; return [document.getElementById('secAtBox').value, +document.getElementById('secAt').value, +(s.o[1]).toFixed(3)].join(); }); r.push(await cut());
  await q.click('#secAtBox', { clickCount: 3 }); await q.keyboard.type('deep'); await q.keyboard.press('Enter'); r.push(await cut());
  await q.click('#secAtBox', { clickCount: 3 }); await q.keyboard.type('-900'); await q.keyboard.press('Tab'); r.push(await cut()); const lo = await J(() => +document.getElementById('secAt').min);
  await J(() => { const s = document.getElementById('secAt'); s.value = '-10'; s.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(200); r.push(await cut());
  ok('The section’s offset is typed in a box, kept to the slider’s span, and follows the slider; it starts in the middle of the parts (CB-150)', r.join(' ') === '-5,-5 -7.25,-7.25,7.25 -7.25,-7.25,7.25 ' + [lo, lo, -lo].join() + ' -10,-10,10', JSON.stringify(r));
  await view('front'); await wait(200);
  { const n = (await J(() => window.JEKcad.app.result.parts.length)), c = [(await seen([15, 10, 10], 1))[0], (await seen([45, 10, 10], 1))[0]]; await shot(q, 'views-section');
    ok('The cut faces of two parts that touch are not the one shade (CB-150)', n === 2 && c.every(x => x[0] > x[2] + 60) && Math.max(...c[0].map((v, i) => Math.abs(v - c[1][i]))) > 25, JSON.stringify([n, c])); }
  // the front half is cut away: seen from above, nothing there is lit up or chosen, by a click or in a box, and what was
  // chosen before the cut is not drawn there; the half kept is as ever
  { const [lo2, hi2] = await J(() => window.JEKcad.app.result.parts[0].bbox), y0 = lo2[1], y1 = hi2[1], ym = (y0 + y1) / 2, x0 = lo2[0], z = hi2[2], xm = x0 + 11;
    await J(v => { const e = document.getElementById('secAt'); e.value = String(-v); e.dispatchEvent(new Event('input', { bubbles: true })); }, ym); await wait(200);
    const lit = async w => { const c = await at(w); await q.mouse.move(c[0], c[1], { steps: 2 }); await wait(120); return J(() => (window.JEKcad.app.hover || {}).kind || '-'); };
    const chosen = async w => { await click(w); await wait(150); const s = await J(() => window.JEKcad.app.sel.map(x => x.kind).join() || '-'); await q.keyboard.press('Escape'); await J(() => { window.JEKcad.app.sel = []; window.JEKcad.selectPick(null, true); }); return s; };
    const orange = async w => (await seen(w)).some(c => c[0] > 180 && c[2] < 110), gone = [[xm, y0, z], [x0, y0, z], [x0, y0 + 5, z], [xm, y0 + 4, z]], kept = [[xm, y1, z], [x0, y1, z], [x0, y1 - 5, z], [xm, y1 - 4, z]];
    const boxed = async () => { const a = await at([x0 - 4, y1 + 4, z]), c = await at([x0 + 64, y0 - 4, z]); await q.mouse.move(...a); await q.mouse.down(); await q.mouse.move(...c, { steps: 4 }); await q.mouse.up(); await wait(200); const s = await J(y => { const K = window.JEKcad, L = K.app.sel.filter(x => x.kind === 'edge'); return [L.length, L.filter(x => { const p = K.app.result.parts.find(y => y.id === x.part), g = p.edgeGroups, e = p.seg.subarray(6 * g[2 * x.index], 6 * (g[2 * x.index] + g[2 * x.index + 1])); for (let k = 1; k < e.length; k += 3) if (e[k] > y - 0.01) return false; return true; }).length]; }, ym); return s; };
    const toggle = () => J(() => document.getElementById('btnSection').click());
    await view('top'); await J(() => { window.JEKcad.app.sel = []; });
    const cutAway = []; for (const w of gone) cutAway.push(await lit(w), await chosen(w));
    const there = []; for (const w of kept) there.push(await lit(w), await chosen(w));
    const inBox = await boxed(); await J(() => { window.JEKcad.app.sel = []; });
    await toggle(); await wait(200);
    const whole = []; for (const w of gone) whole.push(await lit(w), await chosen(w));
    const allBox = await boxed(); await J(() => { window.JEKcad.app.sel = []; });
    await click([xm, y0, z]); await q.mouse.move(5, 5); await wait(200); const before = await orange([xm, y0, z]); await toggle(); await wait(250); const after = await orange([xm, y0, z]);
    ok('In a section nothing on the half cut away is lit up or chosen, an edge, a corner or a face, by a click or in a box (CB-189)', cutAway.every(x => x === '-' || x === 'plane') && there.join() === 'edge,edge,vertex,vertex,edge,edge,face,face' && whole.join() === there.join() && inBox[0] > 0 && inBox[1] === 0 && allBox[1] > 0, JSON.stringify([cutAway, there, whole, inBox, allBox]));
    ok('… and an edge chosen before the cut is not drawn where it was cut away (CB-189)', before && !after, JSON.stringify([before, after]));
    await J(() => { window.JEKcad.app.sel = []; window.JEKcad.selectPick(null, true); }); }
  await J(() => document.getElementById('btnSection').click());

  /* ---------- Pierce and Intersection on a wall of no plain kind ---------- */
  { const d = newDoc(), s = newFeature(d, 'sketch', { plane: { std: 'top' }, ents: [{ id: 'el', t: 'ellipse', c: [0, 5], rx: 30, ry: 18, rot: 0 }], cons: [], dims: [] }); s.hide = true; d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[0, 5]], depth: '20', op: 'new' })); await load(d);
    await q.click('[data-feature="sketch"]'); await q.click('.cad-frow-p[data-plane="front"]'); await q.waitForFunction(() => window.JEKcad.sketchOn() && window.JEKcad.app.sketch.F, null, { timeout: 15000 }).catch(() => {}); await wait(400);
    await J(() => { window.JEKcad.turnStep('up'); window.JEKcad.turnStep('up'); }); await wait(400);
    const tool = async t => { await q.click('[data-skgroup="use"]'); await q.click('[data-skpick="' + t + '"]'); }, ents = t => J(k => window.JEKcad.app.sketch.f.ents.filter(e => e.t === k).map(e => (e.c || [...e.a, ...e.b]).map(v => +v.toFixed(3))), t), rim = a => [30 * Math.cos(a), 5 + 18 * Math.sin(a), 20], X = 30 * Math.sqrt(1 - 25 / 324);
    // the top rim clicked at the front, right of the middle, then left of it: neither piece goes through the plane itself
    await tool('pierce'); await click(rim(-1.2)); await wait(500); const one = await ents('point'); await tool('pierce'); await click(rim(-1.95)); await wait(500); const two = await ents('point');
    await tool('usex'); await click([4, -8, 20]); await wait(600); const cut2 = await ents('line');
    await J(() => window.JEKcad.cancelSketch()); await settle();
    ok('Pierce on any piece of a smooth rim gives the place it goes through the plane nearest the click (CB-192)', one.length === 1 && two.length === 2 && [X, -X].every((x, i) => near(two[i][0], x, 2e-3) && near(two[i][1], 20, 1e-3)), JSON.stringify([one, two]));
    ok('Intersection of an extruded ellipse with a plane through it brings in four lines (CB-191)', cut2.length === 4 && cut2.every(e => near(Math.abs(e[0]), X, 2e-3) && near(Math.abs(e[2]), X, 2e-3)), JSON.stringify(cut2)); }

  /* ---------- the cube, and the browser's own menu ---------- */
  await load(block(40, 30, 20).d);
  r = await J(() => ['#viewCube canvas', '#viewCube .cad-turn.right', '#tabAdd'].map(s => { const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.querySelector(s).dispatchEvent(e); return e.defaultPrevented; }));
  ok('The browser’s menu does not open on the view cube, its arrows or the tabs’ + (CB-151)', r.join() === 'true,true,true', r.join());
  const cube = await q.locator('#viewCube canvas').boundingBox(), mid = [cube.x + 38, cube.y + 38], stand = () => J(() => { const v = window.JEKcad.view; return [...v.q, ...v.target, v.hh].map(x => +x.toFixed(4)).join(); }), quat = s => s.split(',').slice(0, 4).join();
  await view('front'); const s0 = await stand();
  await q.mouse.move(mid[0], mid[1]); await q.mouse.down(); await q.mouse.move(mid[0] + 30, mid[1] + 10, { steps: 5 }); const s1 = await stand(); await q.mouse.move(mid[0] + 6, mid[1] + 4, { steps: 4 }); await q.mouse.up(); await wait(300); const s2 = await stand();
  // the same drag on the view itself, from the same place: the cube's turns the model just as far
  await view('front'); const o = await q.locator('#over').boundingBox(); await q.mouse.move(o.x + 60, o.y + 500); await q.mouse.down({ button: 'right' }); await q.mouse.move(o.x + 90, o.y + 510, { steps: 5 }); await q.mouse.move(o.x + 66, o.y + 504, { steps: 4 }); await q.mouse.up({ button: 'right' }); await wait(200); const s3 = await stand();
  ok('A drag on the cube turns the model as one on the view does, and is no click where it is let go (CB-152)', quat(s1) !== quat(s0) && quat(s2).split(',').every((v, i) => near(+v, +quat(s3).split(',')[i], 2e-3)), JSON.stringify([s0, s1, s2, s3]));
  // pressed in the view and let go on the cube: nothing; a plain click still looks at the face
  await view('iso'); const i0 = quat(await stand()); await q.mouse.move(o.x + 60, o.y + 500); await q.mouse.down(); await q.mouse.move(mid[0], mid[1] - 12, { steps: 4 }); await q.mouse.up(); await wait(300); const i1 = quat(await stand());
  await q.mouse.move(mid[0], mid[1] - 12); await q.mouse.down(); await q.mouse.move(mid[0] + 1, mid[1] - 12); await q.mouse.up(); await wait(300); const i2 = quat(await stand()); await view('top'); const i3 = quat(await stand());
  ok('… a drag let go on it from elsewhere is no click, a click is (CB-152)', i0 === i1 && i2 === i3, JSON.stringify([i0, i1, i2, i3]));
  const names = () => J(() => window.JEKcad.cubeLabels().sort().join());
  await view('iso'); r = [await names()]; await view('front'); r.push(await names()); await q.click('.cad-turn.right'); await wait(150); r.push(await names()); await shot(q, 'views-cube'); for (let i = 0; i < 2; i++) { await q.click('.cad-turn.right'); await wait(100); } r.push(await names());
  ok('A face of the cube is named only where its name fits on it (CB-152)', r[0] === 'Front,Right,Top' && r[1] === 'Front' && r[2] === 'Front' && r[3] !== '', JSON.stringify(r));

  /* ---------- Normal to, with nothing it can look at ---------- */
  await J(() => { window.JEKcad.app.sel = []; }); await view('iso'); await q.mouse.click(o.x + 60, o.y + 500); await J(() => { window.JEKcad.app.sel = []; }); await quiet(); await q.keyboard.press('n'); await wait(300); r = [await toast()];
  await load(drilled(40, 30, 20, [[20, 15]], { kind: 'simple', dia: '10' }).d); await quiet();
  await J(() => { const K = window.JEKcad, p = K.app.result.parts[0]; K.app.sel = [{ part: p.id, kind: 'face', index: p.faceKinds.indexOf('cylinder') }];  }); await q.keyboard.press('n'); await wait(500); r.push(await toast());
  await quiet(); await J(() => { const K = window.JEKcad, p = K.app.result.parts[0]; K.app.sel = [{ part: p.id, kind: 'face', index: p.faceNames.findIndex(n => /\.end$/.test(n)) }];  }); await q.keyboard.press('n'); await wait(500); r.push(await toast());
  r.push(await J(() => { const b2 = document.getElementById('btnDimsShown'), other = document.querySelector('[data-mode="wire"]'); return b2.dataset.icon === other.dataset.icon; }));
  ok('Normal to says what to choose when it has nothing flat; Sketch dimensions has the tick the others have (CB-153)', r[0] === 'Choose a flat face, a plane or a sketch first' && r[1] === r[0] && r[2] === '' && r[3], JSON.stringify(r));
  ok('Mouse and keys says where the Select list is (CB-155)', await J(() => { const t = document.getElementById('helpDialog').textContent; return /Select, in the bar/.test(t) && !/top right/.test(t); }));

  /* ---------- the sketch's view ---------- */
  await load(block(40, 30, 20).d); await view('iso'); await q.keyboard.press('Escape'); await q.mouse.move(o.x + 300, o.y + 300); await q.mouse.wheel(0, 240); await wait(200);
  const before = await stand(); await q.dblclick('.cad-frow-f[data-i="0"]'); await settle(); const inside = await stand(); await q.click('#sketchCancel'); await settle(); const after = await stand();
  await q.dblclick('.cad-frow-f[data-i="0"]'); await settle(); await q.click('#sketchOk'); await settle(); const done = await stand();
  ok('Cancel in a sketch puts the view back as it stood, and so does Finish (CB-157, CB-3)', inside !== before && after === before && done === before, JSON.stringify([before, inside, after, done]));

  /* ---------- the menus of the lists ---------- */
  { const { d } = block(40, 30, 20); d.features.push(newFeature(d, 'plane', { type2: 'offset', ref: { std: 'top' }, offset: '30 mm' })); await load(d); } await quiet();
  const rowMenu = async i => { await q.click('.cad-frow-f[data-i="' + i + '"]', { button: 'right' }); await wait(80); const m = await menu('.cad-rowmenu'); return m; };
  r = [await rowMenu(0)]; await q.keyboard.press('Escape'); r.push(await rowMenu(1)); await q.keyboard.press('Escape'); r.push(await rowMenu(2));
  const nm = await J(() => window.JEKcad.app.doc.features.map(f => f.name));
  ok('What a menu cannot do says why (CB-156)', !r[0]['Move up'][0] && r[0]['Move up'][1] === 'It is the first already' && !r[0]['Move down'][0] && r[0]['Move down'][1].includes(nm[1]) && r[1]['Move up'][1].includes(nm[0]) && r[2]['Move down'][1] === 'It is the last already' && !r[2]['Roll to here'][0] && /already/.test(r[2]['Roll to here'][1]) && r[2]['Move up'][0] && r[2]['Move up'][1] === '', JSON.stringify(r));
  r = [r[2]['Sketch on it'], 'Sketch on it' in r[1]]; await q.click('.cad-rowmenu button:has-text("Sketch on it")'); await settle();
  r.push(await J(() => { const K = window.JEKcad, s = K.app.sketch || K.app.editing, p = K.app.doc.features[2]; return s && s.f.type === 'sketch' && s.f.plane && s.f.plane.feature === p.id; }));
  ok('A plane’s menu has Sketch on it (CB-158)', r[0] && r[0][0] && !r[1] && r[2], JSON.stringify(r));
  await J(() => { const K = window.JEKcad; if (K.app.sketch) K.cancelSketch(); if (K.app.editing) K.closeDialog(); }); await settle();
  await q.click('#tabBar [data-tab]', { button: 'right' }); await wait(80); r = [Object.keys(await menu('.cad-tabmenu')).join()]; await q.click('.cad-tabmenu button:has-text("Rename")'); await wait(80);
  await q.keyboard.type('Bracket'); await q.keyboard.press('Enter'); await wait(150); r.push(await J(() => window.JEKcad.file().tabs[0].name));
  ok('A tab’s menu has Rename, which names it in place (CB-158)', r.join('|') === 'Rename,Duplicate,Delete|Bracket', r.join('|'));

  /* ---------- the parts' rows ---------- */
  const high = s => J(k => Math.round(document.querySelector(k).getBoundingClientRect().height), s);
  r = [await high('.cad-part'), await high('.cad-frow-f[data-i="1"]')];
  await q.dblclick('.cad-part .nm'); await wait(100); r.push(await high('.cad-part')); await shot(q, 'views-rename'); await q.keyboard.press('Escape'); await wait(100);
  await q.click('.cad-frow-f[data-i="1"]', { button: 'right' }); await q.click('.cad-rowmenu button:has-text("Rename")'); await wait(100); r.push(await high('.cad-frow-f[data-i="1"]')); await q.keyboard.press('Escape'); await wait(100);
  ok('A row stays one line high while it is renamed (CB-131)', near(r[2], r[0], 5) && near(r[3], r[1], 5), JSON.stringify(r));
  await J(() => { window.__c = 0; const c = document.querySelector('.cad-part input[type="color"]'); c.addEventListener('click', e => { window.__c++; e.preventDefault(); }); });
  await q.click('.cad-part .cad-more'); await wait(80); const pm = Object.keys(await menu('.cad-rowmenu')); await q.click('.cad-rowmenu button:has-text("Colour…")').catch(() => {}); await wait(100);
  ok('A part’s menu has Colour…, which opens its colour (CB-131)', pm.includes('Colour…') && await J(() => window.__c) === 1, pm.join());
  await quiet(); await q.click('.cad-part .cad-more'); await wait(80); const [dl] = await Promise.all([q.waitForEvent('download', { timeout: 20000 }).catch(() => null), q.click('.cad-rowmenu button:has-text("STL")')]); await wait(200); r = await toast();
  ok('Export as STEP and STL ask nothing, so have no “…”, and the note gives the units (CB-165)', pm.includes('Export as STEP') && pm.includes('Export as STL') && !!dl && /^Exported .+\.stl, in mm$/.test(r), JSON.stringify([pm, r]));
  r = await J(() => { const s = getComputedStyle(document.getElementById('hint')); return [document.getElementById('hint').textContent.length > 0, s.backgroundColor, s.borderTopWidth]; });
  ok('The hint has a ground of its own over the model (CB-132)', r[0] && !/^rgba\(.*, 0\)$|transparent/.test(r[1]) && r[2] === '1px', JSON.stringify(r));

  /* ---------- the Variables table ---------- */
  await J(() => document.getElementById('btnVariables').click()); await q.click('#varAdd'); await wait(100); await q.keyboard.type('0'); await q.keyboard.press('Tab'); await wait(100);
  const said = () => J(() => { const t = document.querySelector('#varsBody .cad-varbad'); return [t ? t.textContent : '', t ? t.previousElementSibling.querySelector('[data-var="name"]').value : '', window.JEKcad.app.doc.variables.map(v => v.name).join()]; });
  r = [await said()]; await shot(q, 'views-vars'); await q.fill('#varsBody [data-var="name"]', 'width'); await q.keyboard.press('Tab'); await wait(100); r.push(await said());
  ok('A variable’s name that is refused is explained under its row, in the dialog (CB-173)', /“0” cannot be a name/.test(r[0][0]) && r[0][1] === 'v1' && r[0][2] === 'v1' && r[1][0] === '' && r[1][2] === 'width', JSON.stringify(r));
  await J(() => document.getElementById('varsDialog').close());

  /* ---------- the cloud history's row ---------- */
  { const s = await b.newPage(); await s.route('http://localhost:8787/**', x => x.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"signed out"}', headers: { 'Access-Control-Allow-Origin': base, 'Access-Control-Allow-Credentials': 'true' } }));
    await s.goto(base + '/jek/tools/jekcad.html'); await s.waitForFunction(() => { const e = document.getElementById('btnCloudHist'); return window.JEKcad && !e.hidden; }, null, { timeout: 30000 }).catch(() => {});
    r = await s.evaluate(() => { const e = document.getElementById('btnCloudHist'); return [e.hidden, e.disabled, e.title]; }); await s.close();
    ok('History in the File menu says why it cannot be opened (CB-156)', !r[0] && r[1] && /not in the cloud yet/.test(r[2]), JSON.stringify(r)); }
  ok('No page errors in the view and the lists', !errors.length, errors.slice(0, 3).join(' | '));
  await q.close();

  // a small window with a dialog open: what the page says is clear of the dialog, the cube and its arrows
  { const s = await page(b, base, { width: 1024, height: 612 }), hits = [];
    await s.load(block(40, 30, 20).d);
    for (const open of [false, true]) {
      if (open) { await s.q.click('[data-feature="sketch"]'); await s.wait(200); }
      for (const t of ['Welcome', 'Welcome to JEKcad: a sketch, then Extrude, makes a part. The Help menu has a tour, the keys and the example parts to open and take apart']) {
        hits.push(await s.J(x => { const n = document.getElementById('toast'); n.textContent = x; n.classList.add('show'); const a = n.getBoundingClientRect(), over = e => { const c = e.getBoundingClientRect(); return c.width > 0 && a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top; }; return [...document.querySelectorAll('#viewCube canvas, #viewCube button'), ...document.querySelectorAll('.cad-dialog:not([hidden])')].filter(over).map(e => e.className).concat(a.width < 60 ? ['narrow'] : []).join(); }, t));
        await shot(s.q, 'views-small-' + hits.length);
      }
    }
    ok('In a small window a note is clear of the cube’s arrows and of an open dialog (CB-152)', hits.every(x => x === ''), JSON.stringify(hits)); await s.q.close(); }
}

/* what a drawing holds to, and its sheet on the screen */
export async function checkSheet(b, base, ok, shot) {
  const { q, errors, J, wait, settle, load, toast, quiet } = await page(b, base);
  const drawn = async () => { await settle(); await q.waitForFunction(() => window.JEKcad.dr.data && window.JEKcad.dr.drawn && window.JEKcad.dr.drawn.layout.views.every(v => v.box), null, { timeout: 30000 }).catch(() => {}); };
  const newDraw = async () => { await q.click('#tabAdd'); await q.click('.cad-tabmenu button:has-text("New Drawing")'); await drawn(); };
  const pt = async (dir, uv) => { const o = await q.locator('#over').boundingBox(), r = await J(([k, p]) => { const K = window.JEKcad, L = K.dr.drawn.layout, v = L.views.find(x => x.dir === k), s = L.toSheet(v, p), c = K.dr.cam; return [c.x + s[0] * c.z, c.y + s[1] * c.z]; }, [dir, uv]); return [o.x + r[0], o.y + r[1]]; };
  const pick = async (dir, uv) => { const p = await pt(dir, uv); await q.mouse.move(p[0], p[1], { steps: 3 }); await wait(50); await q.mouse.click(p[0], p[1]); await wait(200); };
  const tool = async k => { await q.click('[data-drw="' + k + '"]'); await wait(100); };
  const dims = () => J(() => window.JEKcad.dr.drawn.dims.map(x => x.g.label || x.g.text).join());
  const model = async (fn, a) => { await J(([f, x]) => { const K = window.JEKcad; K.checkpoint(); (0, eval)('(' + f + ')')(K.file().tabs[0].features, x); K.changed(); }, [fn.toString(), a]); await drawn(); };
  let r;

  /* ---------- a diameter on one hole of three ---------- */
  await load(drilled(80, 40, 10, [[15, 20], [40, 20], [65, 20]], { kind: 'cbore', dia: '5', cbDia: '9', cbDepth: '3' }).d); await newDraw(); await quiet();
  await tool('dim'); await pick('top', [40 + 4.5 * Math.SQRT1_2, 20 + 4.5 * Math.SQRT1_2]); await settle(); await drawn();
  const where = () => J(() => { const K = window.JEKcad, d = K.app.drw.dims[0], g = K.dr.located[d.id]; return g && g.a ? [Math.round(g.a.c[0]), Math.round(g.a.c[1]), g.a.r].join() : 'lost'; });
  r = [await dims(), await where(), await J(() => !!window.JEKcad.app.drw.dims[0].a.ref.firm)];
  const mv = (fs, [i, c]) => { const s = fs[2]; if (c) s.ents[i].c = c; else s.ents.splice(i, 1); };
  await model(mv, [0, [52, 20]]); r.push(await where()); await model(mv, [0, null]); r.push(await where()); await model(mv, [0, null]); r.push(await where());
  ok('A hole’s diameter stays on its own hole when another is moved past it or deleted, and is lost with it (CB-117)', r.join(' ') === 'Ø9 40,20,4.5 true 40,20,4.5 40,20,4.5 lost', JSON.stringify(r));

  /* ---------- the angle of a countersink ---------- */
  await load(drilled(60, 40, 12, [[30, 20]], { kind: 'csink', dia: '5', csDia: '12', csAngle: '90' }).d); await newDraw(); await quiet();
  await tool('section'); await pick('top', [30, 0]); await drawn(); await quiet();
  await tool('ang'); await pick('section', [10.25, 15.75]); await pick('section', [10.25, 24.25]); await pick('section', [20, 20]); await settle(); r = [await dims(), await toast()]; await shot(q, 'views-csink');
  await model(fs => { fs[3].csAngle = '82'; }); r.push(await dims());
  ok('An angle is measured between a countersink’s sides, cut through, and follows it (CB-118)', r[0] === '90°' && r[2] === '82°', JSON.stringify(r));
  // the same of a cone seen from outside, whose outline has no corner of the model at its ends: a post, its top bevelled
  { const d = newDoc(), s = circleSketch(d, [0, 0], 10), ex = newFeature(d, 'extrude', { sketch: s.id, regions: [[0, 0]], depth: '20', op: 'new' }); s.hide = true;
    d.features.push(s, ex, newFeature(d, 'chamfer', { edges: [{ kind: 'edge', part: ex.id, faces: [ex.id + '.end', ex.id + '.' + s.ents[0].id], pt: [-10, 0, 20], type: 'circle' }], distance: '4 mm' })); await load(d); } await newDraw(); await quiet();
  await tool('ang'); await pick('right', [-8, 18]); await pick('right', [8, 18]); await pick('right', [0, 32]); await settle(); r = [await dims(), await toast()];
  await model(fs => { fs[1].depth = '30'; }); r.push(await dims());
  ok('… and between the sides of a cone seen from outside (CB-118)', r[0] === '90°' && r[2] === '90°', JSON.stringify(r));

  /* (a plate with a hole again, for the notes and the sheet) */
  await load(drilled(60, 40, 12, [[30, 20]], { kind: 'simple', dia: '10' }).d); await newDraw(); await quiet(); await tool('dim'); await pick('top', [30 + 5 * Math.SQRT1_2, 20 + 5 * Math.SQRT1_2]); await settle();

  /* ---------- a note's row, with a dimension chosen ---------- */
  await J(() => { const K = window.JEKcad; K.checkpoint(); K.app.drw.sheets[K.app.drw.at].notes.push({ id: 'n1', text: 'Deburr', at: [40, 40] }); K.dr.sel = K.app.drw.dims[0].id; K.changed(); }); await drawn(); await tool('select');
  await J(() => { const K = window.JEKcad; K.dr.sel = K.app.drw.dims[0].id; }); await q.click('#drwDims li'); await wait(150);
  const row = async () => { await J(() => document.querySelector('[data-note="n1"]').scrollIntoView({ block: 'center' })); return q.locator('[data-note="n1"] .nm').boundingBox(); }, box = await row(), p = [box.x + 20, box.y + box.height / 2];
  const tol = await J(() => !!document.getElementById('drwTolApply'));
  // (two clicks as a hand makes them, where the row was)
  await q.mouse.click(p[0], p[1]); await wait(180); await q.mouse.down({ clickCount: 2 }); await q.mouse.up({ clickCount: 2 }); await wait(200);
  r = await J(() => { const d = document.querySelector('dialog[open] textarea, #noteText'); return d ? d.value : null; });
  ok('A note’s row opens on a double-click with a dimension chosen, whose tolerance is listed above it (CB-116)', tol && r === 'Deburr', JSON.stringify([tol, r]));
  await q.keyboard.press('Escape'); await wait(700);
  ok('… and the note is then the one chosen, the tolerance gone (CB-116)', await J(() => window.JEKcad.dr.sel === 'n1' && !document.getElementById('drwTolApply') && document.querySelector('[data-note="n1"]').classList.contains('picked')));

  /* ---------- the sheet fitted ---------- */
  const cam = () => J(() => { const K = window.JEKcad, c = K.dr.cam; return [c.z.toFixed(4), Math.round(c.x), Math.round(c.y)].join(); }), fitted = async () => { const now = await cam(); await J(() => window.JEKcad.fitSheet()); await wait(100); return now === await cam(); };
  await q.keyboard.press('Escape'); await J(() => { window.JEKcad.fitSheet(); }); await wait(200); const c0 = await cam();
  await q.click('#sideTab'); await wait(400); r = [await cam() !== c0, await fitted()]; await q.click('#sideTab'); await wait(400); r.push(await cam() === c0);
  { const o = await q.locator('#over').boundingBox(); await q.mouse.move(o.x + 300, o.y + 300); await q.mouse.wheel(0, -240); await wait(200); } const zoomed = await cam(); await q.click('#sideTab'); await wait(400); r.push(zoomed !== c0 && await cam() === zoomed); await q.click('#sideTab');
  ok('A sheet that was fitted is fitted again when the side panel goes or comes; one zoomed is left (CB-166)', r.join() === 'true,true,true,true', JSON.stringify([r, c0, zoomed]));
  ok('No page errors in the drawings', !errors.length, errors.slice(0, 3).join(' | '));
  await q.close();
}
