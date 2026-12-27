import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { newDoc, newFeature } from '../src/core/doc.js';
import { edgeConnector } from '../src/core/assembly.js';
import { circleSketch, kernel, pointsSketch, rectSketch } from './node/helpers.mjs';
/* A face that looks out of its part, a pattern's second direction, a dimension's value where it was put, a spline that runs
   on from an end, and the Picture panel going with its sketch: each driven with the mouse and the keys (the CB numbers are
   the user simulator's ledger's, test/usersim/CAD-BUGS.md). Called by browser.mjs with its own browser, base address and ok. */
const FILES = fileURLToPath(new URL('./usersim/files/', import.meta.url));
const near = (a, b, t) => Math.abs(a - b) <= t;

export async function checkFields(b, base, ok, shot) {
  const q = await b.newPage({ viewport: { width: 1400, height: 880 } }), qe = [];
  q.on('pageerror', e => qe.push(e.message));
  await q.goto(base + '/jek/tools/jekcad.html?test');
  await q.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 });
  const J = (f, a) => q.evaluate(f, a), wait = ms => q.waitForTimeout(ms);
  const settle = async () => { await wait(300); await q.waitForFunction(() => window.JEKcad.regenIdle() && !window.JEKcad.app.busy, null, { timeout: 60000 }).catch(() => {}); await wait(150); };
  const load = async d => { await J(t => { const K = window.JEKcad; if (K.app.editing) K.closeDialog(); if (K.app.sketch) K.cancelSketch(); K.load(JSON.parse(t)); }, JSON.stringify(d)); await settle(); };
  const over = async p => { const o = await q.locator('#over').boundingBox(); return [o.x + p[0], o.y + p[1]]; };
  const at = async w => over(await J(async w2 => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.project(w2); }, w));
  const click = async (w, dx = 0, dy = 0) => { const c = await at(w); await q.mouse.move(c[0] + dx, c[1] + dy); await wait(60); await q.mouse.click(c[0] + dx, c[1] + dy); await wait(120); };
  const view = async v => { await J(k => window.JEKcad.viewFrom(k), v); await wait(600); };
  const leave = async () => { await J(() => { if (window.JEKcad.app.sketch) window.JEKcad.cancelSketch(); }); await settle(); };
  const volume = () => J(() => window.JEKcad.app.result.parts.reduce((s, p) => s + p.volume, 0));
  const last = () => J(() => JSON.parse(JSON.stringify(window.JEKcad.doc().features.slice(-1)[0])));
  let r;

  /* ---------- on a chamfer (CB-110) ---------- */
  const K = await kernel(), d = newDoc(), s = rectSketch(d, 40, 30), e = newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], depth: '20', op: 'new' });
  s.hide = true; d.features.push(s, e);
  const p = K.regen(d).parts[0], i = p.edgeKinds.findIndex((k, n) => { const c = edgeConnector(p, n); return Math.abs(c.z[1]) > 0.99 && near(c.o[0], 40, 1e-6) && near(c.o[2], 20, 1e-6); });
  d.features.push(newFeature(d, 'chamfer', { edges: K.refs([{ part: p.id, kind: 'edge', index: i }]), distance: '10' }));
  const mid = [35, 15, 15];                                 // the chamfer's middle; it looks along (1, 0, 1)
  await load(d); await view('iso');
  await J(() => { window.JEKcad.app.sel = []; }); await click(mid); await q.keyboard.press('n'); await wait(700);
  r = await J(() => { const P = window.JEKcad.project, a = P([35, 15, 15]), b2 = P([36, 15, 16]); return Math.hypot(a[0] - b2[0], a[1] - b2[1]); });
  // (seen from outside: the chamfer is the first thing under its own middle)
  const lit = await J(() => { const h = window.JEKcad.pickAt(...window.JEKcad.project([35, 15, 15]).slice(0, 2), 'face'); return h && h.kind + ' ' + (window.JEKcad.app.sel[0] || {}).index + ' ' + h.index; });
  ok('N on a chamfer looks straight at it, from outside the part (CB-110)', r < 0.5 && /^face (\d+) \1$/.test(lit), r + ' ' + lit);
  await shot(q, 'fields-chamfer-n');
  await view('iso'); await q.keyboard.press('Escape'); await J(() => { window.JEKcad.app.sel = []; });
  await q.click('[data-feature="sketch"]'); await wait(150); await click(mid); await settle();
  r = await J(() => { const S = window.JEKcad.app.sketch, F = S.F; return [S.f.plane.out, F.n, F.x, F.y]; });
  ok('A sketch on a chamfer looks out of the part, its x to the right as it is seen (CB-110)', r[0] === true && near(r[1][0], Math.SQRT1_2, 1e-6) && near(r[1][2], Math.SQRT1_2, 1e-6), JSON.stringify(r));
  await wait(500);
  r = await J(() => { const S = window.JEKcad.sk, K2 = window.JEKcad, F = K2.app.sketch.F, o = K2.project(F.o), x = K2.project(F.o.map((v, k) => v + F.x[k])), y = K2.project(F.o.map((v, k) => v + F.y[k])); return [x[0] - o[0], x[1] - o[1], y[0] - o[0], y[1] - o[1]]; });
  ok('and is not seen from behind: x runs right and y up on the screen (CB-110)', r[0] > 0 && Math.abs(r[1]) < 0.01 && r[3] < 0 && Math.abs(r[2]) < 0.01, JSON.stringify(r));
  await q.keyboard.press('c'); await click(mid); await click([35, 18, 15]); await wait(150);
  await q.keyboard.press('Escape'); await q.keyboard.press('Escape'); await shot(q, 'fields-chamfer-sketch');
  const rad = await J(() => window.JEKcad.app.sketch.f.ents.find(x => x.t === 'circle').r);
  await J(() => window.JEKcad.finishSketch()); await settle();
  const v0 = 40 * 30 * 20 - 50 * 30;
  await view('iso'); await q.click('[data-feature="extrude"]'); await settle();
  if (!(await J(() => window.JEKcad.app.editing.f.regions.length))) { await click(mid); await settle(); }
  if (await q.$('#fd-op')) await q.selectOption('#fd-op', 'add');
  await q.fill('#fd-depth', '4'); await q.keyboard.press('Tab'); await settle(); await shot(q, 'fields-chamfer-boss');
  await q.click('#featureOk'); await settle();
  r = await volume(); ok('A boss drawn on it stands out of the part (CB-110)', near(r, v0 + Math.PI * rad * rad * 4, 0.05), [r, v0 + Math.PI * rad * rad * 4].join());

  // a feature from before: opened and closed again, it goes the way it went and gains nothing
  { const old = JSON.parse(JSON.stringify(d)), ref = K.refs([{ part: p.id, kind: 'face', index: 0 }])[0]; K.regen(d);
    const c = K.regen(d).parts[0]; let f = -1; for (let n = 0; n < c.faceKinds.length; n++) { const m = K.measure([{ part: c.id, kind: 'face', index: n }]).items[0]; if (m.normal && m.normal[0] > 0.1 && m.normal[2] > 0.1) f = n; }
    Object.assign(ref, K.refs([{ part: c.id, kind: 'face', index: f }])[0]); delete ref.out;
    old.features.push(newFeature(old, 'plane', { ref, offset: '3' })); await load(old); }
  const was = await J(() => [window.JEKcad.text(), window.JEKcad.app.result.frames]);
  await J(() => window.JEKcad.editFeature(3)); await settle(); await q.click('#featureOk'); await settle();
  r = await J(() => [window.JEKcad.text(), window.JEKcad.app.result.frames]);
  ok('A plane from before on a chamfer, opened and closed with OK, does not turn (CB-110)', JSON.stringify(r) === JSON.stringify(was));

  /* ---------- a pattern's second direction (CB-21) ---------- */
  { const g = newDoc(), s2 = rectSketch(g, 100, 100), b2 = newFeature(g, 'extrude', { sketch: s2.id, regions: [[1, 1]], depth: '5', op: 'new' }), up = newFeature(g, 'plane', { offset: '5' }), pt = pointsSketch(g, [[5, 5]], { feature: up.id }), h = newFeature(g, 'hole', { sketch: pt.id, dia: '4', end: 'through' });
    s2.hide = true; g.hidePlanes = true; g.features.push(s2, b2, up, pt, h); await load(g); }
  await view('iso'); await J(() => window.JEKcad.openFeature('lpattern')); await settle();
  const rows = () => J(() => ['two', 'dir2', 'dirRef2', 'flip2', 'count2', 'spacing2'].map(k => !!document.querySelector('#fd-' + k + ', #fs-' + k)).map(Number).join(''));
  if (!(await J(() => window.JEKcad.app.editing.f.items.length))) { await q.click('#featureList .cad-frow-f[data-id="' + (await J(() => window.JEKcad.doc().features.find(x => x.type === 'hole').id)) + '"]'); await settle(); }
  const r0 = await rows(), items = await J(() => window.JEKcad.app.editing.f.items.length);
  await q.fill('#fd-count', '10'); await q.fill('#fd-spacing', '10'); await q.keyboard.press('Tab');
  await q.check('#fd-two'); await wait(200); const r1 = await rows();
  await q.fill('#fd-count2', '10'); await q.fill('#fd-spacing2', '10'); await q.keyboard.press('Tab'); await settle();
  await shot(q, 'fields-grid');
  await q.click('#featureOk'); await settle();
  const hole = Math.PI * 4 * 5, f = await last();
  r = await volume();
  ok('Linear pattern: its second direction’s rows come with its tick, and 10 × 10 holes are one feature (CB-21)', r0 === '100000' && r1 === '111111' && near(r, 50000 - 100 * hole, 0.5) && f.two === true && f.dir2 === 'y', JSON.stringify([r0, r1, items, r, f]));
  await J(() => window.JEKcad.editFeature(5)); await settle(); await q.uncheck('#fd-two'); await settle(); const r2 = await rows(); await q.click('#featureOk'); await settle();
  r = await volume(); const f2 = await last();
  ok('Unticked again, it is the one row, and nothing of the second is kept (CB-21)', r2 === '100000' && near(r, 50000 - 10 * hole, 0.5) && !Object.keys(f2).some(k => /2$|^two$/.test(k)), JSON.stringify([r2, r, f2]));

  /* ---------- a dimension's value where it was put (CB-47) ---------- */
  { const g = newDoc(), sk = newFeature(g, 'sketch', { plane: { std: 'top' }, ents: [{ id: 'a', t: 'line', a: [0, 0], b: [40, 0] }, { id: 'b', t: 'line', a: [0, 4], b: [40, 4] }, { id: 'c', t: 'circle', c: [70, 10], r: 6 }, { id: 'e', t: 'circle', c: [70, 10.5], r: 6.5 }] }); g.features.push(sk); await load(g); }
  await J(() => window.JEKcad.editFeature(0)); await settle();
  const dims = () => J(() => window.JEKcad.app.sketch.f.dims), where = id => J(k => window.JEKcad.sk.dimPos.get(k), id);
  const apart = () => J(() => { const L = window.JEKcad.sk.labels.filter(x => x.item.t === 'dim'); let n = 0; for (let k = 0; k < L.length; k++) for (let m = 0; m < k; m++) if (L[k].x0 < L[m].x1 && L[k].x1 > L[m].x0 && L[k].y0 < L[m].y1 && L[k].y1 > L[m].y0) n++; return [L.length, n]; });
  await q.keyboard.press('Escape'); await q.keyboard.press('d');
  await click([20, 0, 0]); await click([27, -12, 0]); await q.keyboard.press('Enter'); await wait(250);
  let D = (await dims())[0], put = await over(await where(D.id)), want = await at([27, -12, 0]);
  ok('A line’s length stands where the second click placed it (CB-47)', near(put[0], want[0], 1.5) && near(put[1], want[1], 1.5) && !!D.off, JSON.stringify([put, want, D]));
  // two circles all but on top of each other, their sizes given no place: the circle itself clicked again
  await click([76, 10, 0]); await click([76, 10, 0]); await q.keyboard.press('Enter'); await wait(250);
  D = (await dims())[1]; const plain = !D.off;
  await click([70, 17, 0]); await click([70, 17, 0]); await q.keyboard.press('Enter'); await wait(250);
  await click([12, 4, 0]); await click([27, 14, 0]); await q.keyboard.press('Enter'); await wait(250);
  await J(() => window.JEKcad.setTool('select')); await wait(150);
  await shot(q, 'fields-dims');
  const all = await dims();
  r = await apart();
  ok('A size nobody placed goes where it did, unless another’s value is there: then clear of it (CB-47)', all.length === 4 && plain && !!all[2].off && r[0] === 4 && r[1] === 0, JSON.stringify([plain, all, r]));
  // dragged by its value, and kept in the file
  { const c = await over(await where(all[1].id)), z = await at([88, 24, 0]); await q.mouse.move(c[0], c[1]); await q.mouse.down(); await q.mouse.move(z[0], z[1], { steps: 6 }); await q.mouse.up(); await wait(200); put = await over(await where(all[1].id)); want = z; }
  await J(() => window.JEKcad.finishSketch()); await settle();
  r = await J(() => JSON.parse(window.JEKcad.text()).features[0].dims.map(x => x.off && x.off.map(v => +v.toFixed(1))));
  ok('and dragged by its value it goes with the pointer, and is saved there (CB-47)', near(put[0], want[0], 2) && near(put[1], want[1], 2) && r[1] && near(r[1][0], 18, 0.5) && near(r[1][1], 14, 0.5), JSON.stringify([put, want, r]));
  // a rectangle typed just where another dimension's value stands
  { const g = newDoc(); g.features.push(newFeature(g, 'sketch', { plane: { std: 'top' }, ents: [{ id: 'z', t: 'line', a: [-60, -40], b: [60, -40] }], dims: [{ id: 'dz', t: 'len', r: [{ e: 'z' }], v: 120, x: '120', off: [0.5, 43.7] }] })); await load(g); }
  await J(() => window.JEKcad.editFeature(0)); await settle();
  await J(() => window.JEKcad.setTool('rect')); await click([0, 0, 0]);
  { const c = await at([10, 8, 0]); await q.mouse.move(c[0], c[1]); await wait(100); } await q.keyboard.type('1'); await q.keyboard.press('Tab'); await q.keyboard.type('1'); await q.keyboard.press('Enter'); await wait(300);
  r = await apart(); await shot(q, 'fields-typed');
  ok('The sizes typed for a rectangle stand clear of a value already there (CB-47)', r[0] === 3 && r[1] === 0, JSON.stringify(r));
  await leave();

  /* ---------- a spline on from an arc's end (CB-96) ---------- */
  { const g = newDoc(); g.features.push(newFeature(g, 'sketch', { plane: { std: 'top' }, ents: [{ id: 'a', t: 'arc', c: [0, 0], r: 10, a0: 0, a1: 90 }, { id: 's', t: 'spline', pts: [[0, 10], [9, 12], [14, 20], [26, 22]] }], cons: [{ id: 'j', t: 'coincident', r: [{ e: 's', k: 'q0' }, { e: 'a', k: 'p1' }] }] })); await load(g); }
  const way = () => J(() => { const E = window.JEKcad.app.sketch.f.ents, a = E[0], P = E[1].pts, w = [-(P[0][1] - a.c[1]), P[0][0] - a.c[0]], t = [P[1][0] - P[0][0], P[1][1] - P[0][1]]; return (w[0] * t[0] + w[1] * t[1]) / Math.hypot(...w) / Math.hypot(...t); });
  for (const t of ['tangent', 'curvature']) {
    await J(() => window.JEKcad.editFeature(0)); await settle();
    await q.keyboard.press('Escape'); await J(() => window.JEKcad.setTool('select')); await wait(100);
    const c = Math.SQRT1_2 * 10; await click([c, c, 0]); await q.keyboard.down('Shift'); await click([14, 20, 0], 0, 0); await q.keyboard.up('Shift');
    let sel = await J(() => window.JEKcad.sk.sel.map(x => x.t + ':' + (x.id || x.e)));
    if (sel.length !== 2 || !sel.includes('ent:s')) { await q.keyboard.press('Escape'); await click([c, c, 0]); await q.keyboard.down('Shift'); const m = await J(() => { const P = window.JEKcad.app.sketch.f.ents[1].pts, a = P[2], b2 = P[3], p0 = P[1], p3 = P[3]; return [0, 1].map(k => (-p0[k] + 9 * a[k] + 9 * b2[k] - p3[k]) / 16).concat(0); }); await click(m); await q.keyboard.up('Shift'); sel = await J(() => window.JEKcad.sk.sel.map(x => x.t + ':' + (x.id || x.e))); }
    await q.click('[data-con="' + t + '"]'); await wait(300); await shot(q, 'fields-' + t);
    const cons = await J(() => window.JEKcad.app.sketch.f.cons), w0 = await way();
    ok((t === 'tangent' ? 'Tangent' : 'Curvature') + ' between an arc’s end and a spline drawn back over it: the spline runs on the way the arc goes (CB-96)', cons.some(x => x.t === 'tangent' && x.end === 'p1') && w0 > 0.9999, JSON.stringify([sel, cons, w0]));
    // the spline's next point dragged to the other side: it never doubles back
    const P1 = await J(() => window.JEKcad.app.sketch.f.ents[1].pts[1]), from = await at([...P1, 0]), to = await at([12, 14, 0]);
    await J(() => { window.JEKcad.sk.sel = []; }); await q.mouse.move(from[0], from[1]); await q.mouse.down(); let least = 1; for (let k = 1; k <= 8; k++) { await q.mouse.move(from[0] + (to[0] - from[0]) * k / 8, from[1] + (to[1] - from[1]) * k / 8); await wait(40); least = Math.min(least, await way()); } await q.mouse.up(); await wait(150);
    const moved = await J(() => window.JEKcad.app.sketch.f.ents[1].pts[1]); await shot(q, 'fields-' + t + '-dragged');
    ok('and dragged across it stays so (' + t + ', CB-96)', least > 0.999 && Math.hypot(moved[0] - P1[0], moved[1] - P1[1]) > 0.1, JSON.stringify([least, P1, moved]));
    await leave();
  }

  /* ---------- the Picture panel (CB-115) ---------- */
  { const g = newDoc(); g.features.push(rectSketch(g, 60, 40)); await load(g); }
  r = [];
  for (const how of ['#sketchOk', '#sketchCancel', 'tab']) {
    await J(() => window.JEKcad.editFeature(0)); await settle();
    const w = q.waitForEvent('filechooser', { timeout: 8000 }); await J(() => window.JEKcad.setTool('image')); await (await w).setFiles({ name: 'photo.png', mimeType: 'image/png', buffer: readFileSync(FILES + 'photo.png') }); await wait(500); await settle();
    const open = !!(await q.$('#skEdit'));
    if (how === 'tab') await J(() => window.JEKcad.finishSketch()); else await q.click(how); await wait(400);
    const box = await q.$('#askBox button.primary, .rt-dialog button.primary'); if (box && await box.isVisible()) await box.click();
    await settle(); r.push([how, open, !!(await q.$('#skEdit')), await J(() => !!window.JEKcad.app.sketch)]); await leave();
  }
  await shot(q, 'fields-picture');
  ok('The Picture panel closes with its sketch, finished or cancelled (CB-115)', r.every(x => x[1] && !x[2] && !x[3]), JSON.stringify(r));
  /* ---------- the window to choose a file opens though the browser clears its memory first (CB-246) ---------- */
  { const cdp = await q.context().newCDPSession(q), opened = [];
    for (const [what, go] of [['a picture', () => window.JEKcad.setTool('image')], ['Open', () => document.getElementById('btnOpen').click()]]) {
      if (what === 'a picture') { await J(() => window.JEKcad.editFeature(0)); await settle(); }
      // (the clearing asked for in the same breath as the click, before the browser opens the window)
      const w = q.waitForEvent('filechooser', { timeout: 5000 }).then(() => true, () => false);
      await Promise.all([J(go), cdp.send('HeapProfiler.collectGarbage'), cdp.send('HeapProfiler.collectGarbage')]);
      opened.push([what, await w]); await leave();
    }
    ok('The window to choose a file opens though the browser clears its memory first (CB-246)', opened.every(x => x[1]), JSON.stringify(opened)); }
  ok('and no errors in any of it', !qe.length, qe.join(' | '));
  await q.close();
}
