import { newDoc, newFeature } from '../src/core/doc.js';
import { circleSketch, pointsSketch, rectSketch } from './node/helpers.mjs';
/* The dialogs, the lists, the view and the kernel's strip, each driven as a person does, with the mouse and the keys
   (the CB numbers are the user simulator's ledger's, test/usersim/CAD-BUGS.md). Called by browser.mjs with its own
   browser, base address and ok. */
const near = (a, b, t) => Math.abs(a - b) <= t;
const block = (w, h, t) => { const d = newDoc(), s = rectSketch(d, w, h); s.hide = true; d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], depth: String(t), op: 'new' })); return d; };

export async function checkStudio(b, base, ok, shot) {
  const q = await b.newPage({ viewport: { width: 1400, height: 880 } }), qe = [];
  q.on('pageerror', e => qe.push(e.message));
  const open = async () => { await q.goto(base + '/jek/tools/jekcad.html?test'); await q.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 }).catch(() => {}); };
  await open();
  const J = (f, a) => q.evaluate(f, a), wait = ms => q.waitForTimeout(ms);
  const settle = async () => { await wait(300); await q.waitForFunction(() => window.JEKcad.regenIdle() && !window.JEKcad.app.busy, null, { timeout: 30000 }).catch(() => {}); await wait(150); };
  const load = async d => { await J(t => { const K = window.JEKcad; if (K.app.editing) K.closeDialog(); if (K.app.sketch) K.cancelSketch(); K.load(JSON.parse(t)); }, JSON.stringify(d)); await settle(); };
  const at = async w => { const r = await J(async w2 => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.project(w2); }, w), o = await q.locator('#over').boundingBox(); return [o.x + r[0], o.y + r[1]]; };
  const click = async (w, o) => { const c = await at(w); await q.mouse.move(c[0], c[1]); await q.mouse.click(c[0], c[1], o); };
  const view = async v => { await J(k => window.JEKcad.viewFrom(k), v); await wait(600); };
  const text = s => J(k => { const e = document.querySelector(k); return e ? e.textContent : null; }, s);
  const cancel = async () => { if (await q.$('#featureCancel')) await q.click('#featureCancel'); await settle(); };
  const inView = pts => J(ps => ps.every(p => { const K = window.JEKcad, r = K.project(p); return r[0] >= 0 && r[1] >= 0 && r[0] <= K.view.w && r[1] <= K.view.h; }), pts);

  /* ---------- dialogs ---------- */
  await load(newDoc());
  await q.click('[data-feature="sketch"]'); await wait(150);
  let r = await J(() => ({ all: document.getElementById('featureDialog').textContent, box: document.getElementById('fs-plane').textContent, empty: document.getElementById('fs-plane').classList.contains('empty') }));
  ok('Sketch asks for its plane with nothing chosen yet, and nothing stray in its words (CB-2, CB-20)', !/null/.test(r.all) && r.empty && !/Top/.test(r.box), JSON.stringify(r));
  await cancel();
  const tips = await J(() => ['extrude', 'revolve'].map(k => document.querySelector('[data-feature="' + k + '"]').title));
  ok('Extrude and Revolve say what they do in plain words (CB-13)', /closed sketch shape/.test(tips[0]) && /closed sketch shape/.test(tips[1]), tips.join(' | '));

  // New on an empty document; its name taken with Return
  const before = await J(() => [document.getElementById('btnUndo').disabled, window.JEKcad.app.file.name]);
  await J(() => document.getElementById('btnNew').click()); await wait(150);
  r = await J(() => ({ undo: document.getElementById('btnUndo').disabled, toast: document.getElementById('toast').textContent }));
  ok('New with nothing drawn makes no Undo step, and says so (CB-12)', before[0] && r.undo && /new already/.test(r.toast), JSON.stringify([before, r]));
  await q.click('#docName'); await q.fill('#docName', 'Bracket'); await q.keyboard.press('Enter');
  r = await J(() => [window.JEKcad.app.file.name, document.activeElement.id]);
  ok('Return in the document’s name takes it and leaves the box (CB-57)', r[0] === 'Bracket' && r[1] !== 'docName', r.join());

  // a plane made: seen before OK, its box active; then chosen by its row
  await load(block(20, 15, 10)); await view('iso');
  await J(() => window.JEKcad.openFeature('plane')); await settle();
  r = await J(() => ({ on: document.getElementById('fs-ref').classList.contains('on'), ov: window.JEKcad.view.overlays.length }));
  await click([10, 0, 5]); await settle();
  const pv = await J(() => { const K = window.JEKcad, f = K.app.result.preview; return { kind: K.app.editing.f.ref.kind, n: f && f.frame && f.frame.n.map(v => Math.round(v)), text: document.getElementById('fs-ref').textContent }; });
  await shot(q, 'rest-plane');
  ok('Plane: the first face clicked is taken, and the plane being made is drawn (CB-49)', r.on && r.ov >= 4 && pv.kind === 'face' && pv.n && Math.abs(pv.n[1]) === 1, JSON.stringify([r, pv]));
  await q.fill('#fd-offset', '200'); await q.keyboard.press('Tab'); await settle();
  await q.click('#featureOk'); await settle();
  await view('iso');
  const far = await J(() => window.JEKcad.app.result.frames[window.JEKcad.app.doc.features[2].id].o);
  ok('Fit takes in a plane that was made (CB-53)', Math.abs(far[1]) > 150 && await inView([far]), JSON.stringify(far));
  await J(() => window.JEKcad.openFeature('sketch')); await wait(150);
  await q.click('.cad-frow-f[data-i="2"] .nm'); await settle();
  r = await J(() => ({ on: window.JEKcad.sketchOn(), pl: window.JEKcad.app.sketch && window.JEKcad.app.sketch.f.plane, id: window.JEKcad.app.doc.features[2].id }));
  ok('A plane one has made is chosen by its row in the list (CB-48)', r.on && r.pl && r.pl.feature === r.id, JSON.stringify(r));
  await J(() => window.JEKcad.cancelSketch()); await settle();

  // the preview and Iso; the pivot with no part shown
  { const d = newDoc(); d.features.push(rectSketch(d, 20, 15)); await load(d); await view('top'); }
  await q.click('[data-feature="extrude"]'); await settle();
  await q.fill('#fd-depth', '80'); await q.keyboard.press('Tab'); await settle();
  await view('iso');
  ok('Iso and Fit take in the preview of what is being made (CB-53)', await inView([[0, 0, 80], [20, 15, 80], [20, 0, 80], [0, 15, 80]]), 'the preview runs off the view');
  r = await J(() => document.querySelector('#fd-depth').closest('label, .cad-frow, div').textContent);
  await q.selectOption('#fd-end', 'symmetric'); await settle();
  const sym = await J(() => document.querySelector('#fd-depth').closest('label, .cad-frow, div').textContent);
  ok('Symmetric’s depth says it is the whole, half on each side (CB-61)', /other way/.test(r) && /half on each side/.test(sym) && !/other way/.test(sym), r + ' | ' + sym);
  await cancel();
  await load(block(60, 40, 10)); await view('iso');
  await J(() => window.JEKcad.editFeature(1)); await settle();
  { const n = await J(() => window.JEKcad.view.parts.size), o = await q.locator('#over').boundingBox(), m0 = await at([30, 20, 5]);
    await q.mouse.move(o.x + o.width - 120, o.y + o.height - 120); await q.mouse.down({ button: 'right' }); await q.mouse.move(o.x + o.width - 220, o.y + o.height - 160, { steps: 5 }); await q.mouse.up({ button: 'right' }); await wait(200);
    const m1 = await at([30, 20, 5]);
    ok('With a dialog open on the first part the view still turns about the middle of it (CB-25)', n === 0 && Math.hypot(m1[0] - m0[0], m1[1] - m0[1]) < 1, JSON.stringify([n, m0, m1])); }
  await q.selectOption('#fd-end', 'upto'); await settle();
  r = await J(() => [document.getElementById('fs-upto').classList.contains('on'), document.getElementById('fs-regions').classList.contains('on')]);
  ok('Up to face: its own box is the one asking (CB-50)', r[0] && !r[1], r.join());
  await cancel();

  // Hole: a face clicked; the thread's words; its sketch put away
  await view('iso');
  await J(() => window.JEKcad.openFeature('hole')); await settle();
  await q.selectOption('#fd-kind', 'tapped').catch(() => {}); await settle();
  r = await J(() => [...document.querySelectorAll('#featureDialog option')].map(o => o.textContent).find(t => /^M6 × 1 /.test(t)));
  ok('The thread list gives the pitch and the drill (CB-60)', /M6 × 1 · drill Ø5\b/.test(r || ''), String(r));
  await q.click('#fs-sketch'); await click([30, 20, 10]); await wait(200);
  const said = await text('#holeHelp');
  await shot(q, 'rest-hole');
  const free = await J(() => { const t = document.getElementById('toast'), was = t.className; if (!t.textContent) t.textContent = 'The whole of this face is chosen, with its holes. '.repeat(2); t.classList.add('show'); const x = t.getBoundingClientRect().left - document.getElementById('featureDialog').getBoundingClientRect().right; t.className = was; return x; });
  ok('What the page says is clear of an open dialog (CB-4)', free > 0, free + ' px');
  await q.click('#holeSizes'); await settle();
  r = await J(() => ({ on: window.JEKcad.sketchOn(), t: window.JEKcad.sk.tool, kind: window.JEKcad.app.sketch && window.JEKcad.app.sketch.f.plane.kind }));
  ok('Hole with a face clicked has a point there, and opens the sketch it is in for its sizes (CB-15, CB-145)', /point/.test(said) && r.on && r.t === 'dim' && r.kind === 'face', JSON.stringify([said, r]));
  await J(() => window.JEKcad.cancelSketch()); await settle();
  { const d = block(60, 40, 10); d.features.push(pointsSketch(d, [[10, 10]])); await load(d); }
  await J(() => { window.JEKcad.app.sel = []; window.JEKcad.openFeature('hole'); }); await settle();
  await q.click('#featureOk'); await settle();
  r = await J(() => window.JEKcad.app.doc.features.map(f => [f.type, !!f.hide]));
  ok('A hole’s sketch is put away with OK, as an extrude’s is (CB-19)', r.length === 4 && r[2][1], JSON.stringify(r));
  { const d = newDoc(), prof = circleSketch(d, [0, 0], 3), path = newFeature(d, 'sketch', { plane: { std: 'front' }, ents: [{ id: 'pl1', t: 'line', a: [0, 0], b: [0, 30] }], cons: [], dims: [] });
    d.features.push(prof, path, newFeature(d, 'sweep', { sketch: prof.id, regions: [[0, 0]], path: path.id, op: 'new' })); await load(d); }
  const made = await J(() => window.JEKcad.app.result.parts.length);
  await J(() => { const K = window.JEKcad, s = K.app.doc.features[2]; K.app.doc.features.pop(); K.openFeature('sweep'); Object.assign(K.app.editing.f, { sketch: s.sketch, regions: s.regions, path: s.path }); }); await settle();
  await q.click('#featureOk'); await settle();
  r = await J(() => window.JEKcad.app.doc.features.map(f => [f.type, !!f.hide]));
  ok('A sweep’s path is put away with its profile (CB-19)', made === 1 && r[0][1] && r[1][1], JSON.stringify([made, r]));

  // Revolve: the diagonals of a centre rectangle are no axis; the axis named; x, y and z clicked
  const centred = c => { const d = newDoc(), s = rectSketch(d, 20, 10, { std: 'front' }, c); const [x, z] = c; for (const [k, a, e] of [['k1', [x, z], [x + 10, z + 10]], ['k2', [x + 10, z], [x, z + 10]]]) s.ents.push({ id: k, t: 'line', a, b: e, k: true }); s.dims = []; s.cons = []; d.features.push(s); return d; };
  { const d = centred([5, 0]); d.features[0].ents = d.features[0].ents.filter(e => e.id !== 'k2'); await load(d); } await view('front');
  await q.click('[data-feature="revolve"]'); await settle();
  r = await J(() => ({ axis: window.JEKcad.app.editing.f.axis, box: document.getElementById('fs-axis').textContent }));
  ok('Revolve does not take a rectangle’s own diagonal for its axis (CB-51)', r.axis === null, JSON.stringify(r));
  await q.click('[data-axis="x"]'); await settle();
  r = await J(() => [window.JEKcad.app.editing.f.axis, document.getElementById('fs-axis').textContent]);
  ok('… and offers the axes by name as well', r[0] === 'x' && /The x axis/.test(r[1]), r.join());
  await q.click('#fs-axis'); { const o = await at([10, 0, 5]); await q.mouse.move(o[0], o[1]); await q.mouse.wheel(0, 900); await wait(300); }
  { const o = await at([0, 0, 0]); await q.mouse.move(o[0], o[1] - 150); await wait(100); await shot(q, 'rest-axis'); await q.mouse.click(o[0], o[1] - 150); await settle(); }
  r = await J(() => ({ axis: window.JEKcad.app.editing.f.axis, box: document.getElementById('fs-axis').textContent, st: document.getElementById('featureStatus').textContent, v: window.JEKcad.app.result.preview.rep.ok }));
  ok('A click on the z axis chooses it, and the box says so (CB-51)', r.axis === 'z' && /The z axis/.test(r.box) && r.v, JSON.stringify(r));
  await q.click('#featureOk'); await settle();
  const vz = await J(() => window.JEKcad.app.result.parts.reduce((s, p) => s + p.volume, 0));
  ok('… and the part is the ring about it', near(vz, Math.PI * (15 * 15 - 5 * 5) * 10, 5), String(vz));
  { const d = centred([5, 0]), s = d.features[0]; d.features.push(newFeature(d, 'revolve', { sketch: s.id, regions: [[10, 1]], axis: { e: 'k1' }, op: 'new' })); await load(d); }
  r = await J(() => { const f = document.querySelector('.cad-frow-f[data-i="1"]'); return { warn: !!f.querySelector('.cad-fwarn'), title: f.title, ok: window.JEKcad.app.result.features[1].ok }; });
  await J(() => window.JEKcad.editFeature(1)); await settle();
  const st = await J(() => { const s = document.getElementById('featureStatus'); return [s.className, s.textContent, document.getElementById('fs-axis').textContent]; });
  ok('A saved revolve that makes no volume stays, marked in the list and in its dialog, its line named (CB-51)', r.ok && r.warn && /no volume/.test(r.title) && /warn/.test(st[0]) && /no volume/.test(st[1]) && /Construction line of .* mm long/.test(st[2]), JSON.stringify([r, st]));
  await cancel();

  // an empty tool is an error in the dialog; a hole that stops short is a warning
  { const d = block(60, 40, 10); d.features.push(pointsSketch(d, [[10, 10]], { std: 'top' })); d.features.push(newFeature(d, 'hole', { sketch: d.features[2].id })); await load(d); }
  r = await J(() => { const R = window.JEKcad.app.result.features[3], f = document.querySelector('.cad-frow-f[data-i="3"]'); return { w: R.info && R.info.warn, shown: !!f.querySelector('.cad-fwarn') }; });
  ok('A hole that removes next to nothing is marked in the list (CB-1)', !!r.w === r.shown && r.shown, JSON.stringify(r));

  /* ---------- variables ---------- */
  { const d = block(60, 40, 10); d.variables.push({ name: 'w', expr: '12 mm', kind: 'len' }); d.features[1].depth = '#w'; await load(d); }
  await J(() => document.getElementById('btnVariables').click()); await wait(200);
  r = await J(() => ({ open: document.getElementById('varsDialog').open, use: (document.querySelector('[data-use="0"]') || {}).textContent, f: window.JEKcad.app.doc.features[1].name }));
  await q.click('#varAdd'); await q.keyboard.type('len'); await q.keyboard.press('Tab');
  await q.keyboard.press('Control+a'); await q.keyboard.type('2 * #w'); await q.keyboard.press('Tab'); await settle();
  await shot(q, 'rest-vars');
  const v = await J(() => ({ v: window.JEKcad.app.doc.variables, val: (document.querySelector('[data-val="1"]') || {}).textContent, use: (document.querySelector('[data-use="0"]') || {}).textContent }));
  ok('Variables: a new one takes the typing, Tab goes on to its value, and each says what it drives (CB-58)', r.open && r.use === r.f && v.v[1] && v.v[1].name === 'len' && v.v[1].expr === '2 * #w' && v.val === '24 mm' && /#len/.test(v.use), JSON.stringify([r, v]));
  if (await J(() => document.getElementById('varsDialog').open)) await q.click('#varsClose');

  /* ---------- lists ---------- */
  await load(block(60, 40, 10)); await view('iso');
  await q.dblclick('.cad-part .nm'); await wait(150);
  if (await q.$('.cad-part input.cad-rename')) { await q.keyboard.type('Base'); await q.keyboard.press('Enter'); } await settle();
  const n1 = await text('.cad-part .nm');
  await q.click('.cad-part .nm', { button: 'right' }); await wait(150);
  const items = await J(() => [...document.querySelectorAll('.cad-rowmenu [role="menuitem"]')].map(x => x.textContent));
  if (items.includes('Rename')) { await q.click('.cad-rowmenu >> text=Rename'); await wait(100); await q.keyboard.type('Foot'); await q.keyboard.press('Enter'); await settle(); }
  ok('A part is renamed by a double-click on its name, and from its own menu by the right button (CB-26)', n1 === 'Base' && items.includes('Rename') && await text('.cad-part .nm') === 'Foot', JSON.stringify([n1, items]));
  const pl = await J(() => { const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 200 }), row = document.querySelector('.cad-frow-p[data-plane="top"]'); row.dispatchEvent(e); return [e.defaultPrevented, [...document.querySelectorAll('.cad-rowmenu [role="menuitem"]')].map(x => x.textContent).join()]; });
  ok('A plane’s row has a menu of its own too (CB-26)', pl[0] && /Sketch on it/.test(pl[1]), pl.join(' '));
  await q.keyboard.press('Escape');
  await q.click('.cad-part .cad-more'); await wait(100);
  if (items.includes('Volume and mass')) await q.click('.cad-rowmenu >> text=Volume and mass'); await settle();
  const fig = await text('#measure');
  await shot(q, 'rest-figures');
  ok('Volume and mass is in the part’s menu, and the figures give its size over all (CB-18, CB-65)', items.includes('Volume and mass') && /Volume/.test(fig) && /60 × 40 × 10 mm/.test(fig), JSON.stringify([items, fig]));
  await q.hover('.cad-part'); const eye = await q.$('.cad-part .cad-eye'); if (eye) await eye.click(); await settle();
  r = await J(() => [!!document.querySelector('.cad-part .cad-eye.off svg'), !!document.querySelector('.cad-part.hid')]);
  ok('A part’s row has the eye the features have (CB-55)', !!eye && r[0] && r[1], r.join());
  await q.click('.cad-frow-f[data-i="1"] .nm', { button: 'right' }); await wait(100);
  const own = await q.$('.cad-rowmenu >> text=Edit its sketch'); if (own) await own.click(); await settle();
  ok('A feature’s menu leads to its sketch (CB-56)', await J(() => window.JEKcad.sketchOn() && window.JEKcad.app.sketch.f.id === window.JEKcad.app.doc.features[0].id), 'the sketch did not open');
  await J(() => window.JEKcad.app.sketch && window.JEKcad.cancelSketch()); await settle();

  /* ---------- help ---------- */
  await q.setViewportSize({ width: 1400, height: 420 });
  await J(() => document.getElementById('btnHelpKeys').click()); await wait(150);
  r = await J(() => { const d = document.getElementById('helpDialog'), h = document.getElementById('helpTitle').getBoundingClientRect(), o = d.getBoundingClientRect(); const out = [d.scrollHeight > d.clientHeight, d.scrollTop, h.top >= o.top - 1]; d.close(); return out; });
  ok('Mouse and keys opens at its top (CB-5)', r[0] && r[1] === 0 && r[2], r.join());
  await q.setViewportSize({ width: 1400, height: 880 });
  r = await J(() => [...document.querySelectorAll('.rt-menu a[href], .rt-title a')].filter(a => /\/jek\//.test(a.getAttribute('href')) && !a.target).map(a => a.getAttribute('href')));
  ok('The links to other pages open beside the work, not over it (CB-11)', r.length === 0, r.join(' '));

  /* ---------- the view ---------- */
  // section: a block with a pocket behind the cut; the cut face is one colour, and the bar can be closed
  { const d = block(60, 40, 30), c = rectSketch(d, 20, 8, null, [20, 28]); c.hide = true; d.features.push(c, newFeature(d, 'extrude', { sketch: c.id, regions: [[25, 30]], depth: '30', op: 'remove', flip: true })); await load(d); }
  await view('iso'); await J(() => document.getElementById('btnSection').click()); await wait(150);
  await J(() => { const s = document.getElementById('secAt'); s.value = -20; s.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(200);
  await view('front'); await wait(200); await shot(q, 'rest-section');
  ok('The section’s slider reaches right through a part in front of the plane', await J(() => +document.getElementById('secAt').value === -20), await J(() => document.getElementById('secAt').value));
  const px = await J(() => { const K = window.JEKcad, c = K.view.renderer.domElement, k = c.width / K.view.w, o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const g = o.getContext('2d'); g.drawImage(c, 0, 0); const cols = new Set(); for (let x = 5; x <= 55; x += 0.03) { const p = K.project([x, 20, 15]); cols.add([...g.getImageData(Math.round(p[0] * k), Math.round(p[1] * k), 1, 1).data].slice(0, 3).join()); } return [...cols]; });
  ok('A section’s cut face is solid: the edges behind it do not show through (CB-54)', px.length === 1 && px[0].split(',')[0] > px[0].split(',')[2] * 1.5, px.join(' | '));
  r = await J(() => { const h = document.getElementById('hint').getBoundingClientRect(), s = document.getElementById('sectionCtl').getBoundingClientRect(); return [h.height > 0, h.bottom <= s.top || h.top >= s.bottom || h.right <= s.left]; });
  const shut = await q.$('#secClose'); if (shut) await shut.click(); await wait(100);
  ok('The hint stands clear of the section’s bar, and the bar has a close (CB-54)', r[0] && r[1] && !!shut && await J(() => document.getElementById('sectionCtl').hidden && !window.JEKcad.view.section), r.join());
  { const d = newDoc(), s = newFeature(d, 'sketch', { plane: { std: 'top' }, ents: [{ id: 'el1', t: 'ellipse', c: [0, 0], rx: 20, ry: 9, a: 0 }], cons: [], dims: [] }); s.hide = true; d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[0, 0]], depth: '30', op: 'new' })); await load(d); }
  await view('front'); await shot(q, 'rest-ellipse');
  r = await J(() => { const K = window.JEKcad, o = [...K.view.parts.values()][0], p = o.userData.p; let up = 0; const seg = o.userData.edges.geometry.attributes.position.array; for (let i = 0; i < seg.length; i += 6) if (Math.abs(seg[i + 5] - seg[i + 2]) > 1) up++; let picks = 0; for (let x = -15; x <= 15; x += 0.25) { const c = K.project([x, -9, 15]), g = K.pickAt(c[0], c[1], 'edge'); if (g && g.kind === 'edge') picks++; } return { faces: p.faceGroups.length / 2, up, picks }; });
  ok('An ellipse’s side is drawn without lines between its pieces, and they are not picked (CB-64)', r.faces > 6 && r.up === 0 && r.picks === 0, JSON.stringify(r));

  /* ---------- the kernel at work ---------- */
  // a plate of 100 holes: a depth changed, and the part stays on the page while the plate is made again
  { const d = block(200, 200, 10), pts = []; for (let i = 0; i < 100; i++) pts.push([10 + 20 * (i % 10), 10 + 20 * Math.floor(i / 10)]); const s = pointsSketch(d, pts, { std: 'top' }); s.hide = true; d.features.push(s, newFeature(d, 'hole', { sketch: s.id })); d.features[1].flip = true; await load(d); }
  await J(() => window.JEKcad.editFeature(1)); await settle();
  await q.fill('#fd-depth', '-12'); await q.keyboard.press('Tab'); await settle();
  await J(() => { const K = window.JEKcad; window.__seen = []; window.__t = setInterval(() => window.__seen.push([K.app.busy, K.app.result.parts.length, K.view.parts.size, document.querySelectorAll('.cad-part').length, document.getElementById('busy').hidden ? '' : document.getElementById('busy').textContent]), 15); });
  await q.click('#featureOk'); await settle();
  r = await J(() => { clearInterval(window.__t); return window.__seen; });
  { const busy = r.filter(x => x[0]), words = [...new Set(busy.map(x => x[4]))];
    ok('While the plate is made again its last shape stays in the view and in the list, and the step under way is named (CB-24)', busy.length > 5 && busy.every(x => x[1] === 1 && x[2] === 1 && x[3] === 1) && words.some(w => /Making Hole 1 \(4 of 4\)/.test(w)), JSON.stringify([busy.length, words, busy.filter(x => x[2] !== 1).length])); }
  // stopped: the worker ended, the parts as they were, and made when asked
  const d0 = await J(() => { const K = window.JEKcad; K.checkpoint(); K.app.doc.features[1].depth = '-14'; K.changed(); return -K.app.result.parts[0].bbox[0][2]; });
  await q.waitForFunction(() => window.JEKcad.app.busy, null, { timeout: 5000 }).catch(() => {});
  await J(() => { const s = document.getElementById('busyStop'); if (s) s.click(); }); await wait(300);
  r = await J(() => { const K = window.JEKcad; return { busy: K.app.busy, z: -K.app.result.parts[0].bbox[0][2], toast: document.getElementById('toast').textContent }; });
  if (await q.$('#toast button')) await q.click('#toast button'); await settle();
  const z2 = await J(() => -window.JEKcad.app.result.parts[0].bbox[0][2]);
  ok('A rebuild is stopped, the parts staying as they were, and made when asked for (CB-9)', near(d0, 12, 0.01) && !r.busy && near(r.z, 12, 0.01) && /Stopped/.test(r.toast) && near(z2, 14, 0.01), JSON.stringify([d0, r, z2]));
  ok('… with nothing thrown on the page', !qe.length, qe.join(' | '));
  await q.close();

  // a worker that stops once is started again; one that stops every time leaves the work to the page, which says so
  for (const bad of [1, 99]) {
    const w = await b.newPage({ viewport: { width: 1200, height: 800 } });
    await w.addInitScript(n => { const W = window.Worker; let left = n; window.__workers = 0; window.Worker = class extends W { constructor(...a) { super(...a); window.__workers++; } postMessage(m, t) { if (m && m.kind === 'regen' && m.args.doc && m.args.doc.features.length && left > 0) { left--; setTimeout(() => this.onerror(new ErrorEvent('error', { message: 'gone', cancelable: true })), 5); return; } super.postMessage(m, t); } }; }, bad);
    await w.goto(base + '/jek/tools/jekcad.html?test');
    await w.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 }).catch(() => {});
    await w.evaluate(t => window.JEKcad.load(JSON.parse(t)), JSON.stringify(block(20, 20, 5)));
    await w.waitForFunction(() => window.JEKcad.app.result && window.JEKcad.app.result.parts.length === 1, null, { timeout: 40000 }).catch(() => {});
    const s = await w.evaluate(() => ({ n: window.JEKcad.app.result.parts.length, workers: window.__workers, toast: document.getElementById('toast').textContent }));
    await w.close();
    if (bad === 1) ok('A kernel worker that stops is started again and makes the model (CB-9)', s.n === 1 && s.workers === 2 && !/on the page itself/.test(s.toast), JSON.stringify(s));
    else ok('… and one that stops again leaves the work to the page, which says so (CB-9)', s.n === 1 && s.workers === 2 && /on the page itself/.test(s.toast), JSON.stringify(s));
  }
}

/* assemblies: a slider's drag, what its row says, and whose Part 1 is whose */
export async function checkAsmRows(b, base, ok, shot) {
  const q = await b.newPage({ viewport: { width: 1400, height: 880 } }), qe = [];
  q.on('pageerror', e => qe.push(e.message));
  await q.goto(base + '/jek/tools/jekcad.html?test');
  await q.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 }).catch(() => {});
  const settle = async () => { await q.waitForTimeout(300); await q.waitForFunction(() => window.JEKcad.regenIdle() && !window.JEKcad.app.busy, null, { timeout: 30000 }).catch(() => {}); await q.waitForTimeout(200); };
  const at = async w => { const r = await q.evaluate(async w2 => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.project(w2); }, w), o = await q.locator('#over').boundingBox(); return [o.x + r[0], o.y + r[1]]; };
  await q.evaluate(t => window.JEKcad.load(JSON.parse(t)), JSON.stringify(block(40, 40, 10))); await settle();
  const s1 = await q.evaluate(() => window.JEKcad.file().tabs[0].id), s2 = await q.evaluate(() => window.JEKcad.addTab('studio')); await settle();
  await q.evaluate(t => { const K = window.JEKcad, d = JSON.parse(t); K.checkpoint(); K.app.doc.features.push(...d.features); K.changed(); }, JSON.stringify(block(10, 10, 15))); await settle();
  const p2 = await q.evaluate(() => window.JEKcad.app.result.parts[0].id);
  await q.evaluate(s => window.JEKcad.switchTab(s), s1); await settle();
  const p1 = await q.evaluate(() => window.JEKcad.app.result.parts[0].id);
  await q.evaluate(() => window.JEKcad.addTab('assembly')); await settle();
  const ids = [await q.evaluate(a => window.JEKcad.addInstance(...a), [s1, p1])]; await settle();
  ids.push(await q.evaluate(a => window.JEKcad.addInstance(...a), [s2, p2])); await settle();
  await q.evaluate(([a, c]) => { const K = window.JEKcad, A = K.app.asm; K.checkpoint(); A.instances[0].fixed = true; A.instances[1].fixed = false; A.instances[1].p = [15, 15, 20]; const con = (id, o, z) => ({ inst: id, o, x: [1, 0, 0], z: [0, 0, z] }); A.mates.push({ id: 'mslide', name: 'Slider 1', t: 'slider', a: con(c, [5, 5, 0], -1), b: con(a, [20, 20, 0], 1), flip: false, off: 0 }); K.changed(); }, ids); await settle();
  await q.evaluate(() => window.JEKcad.viewFrom('iso')); await q.waitForTimeout(600);
  const z = () => q.evaluate(i => window.JEKcad.app.asm.instances.find(x => x.id === i).p.slice(), ids[1]);
  const p0 = await z(), top = [p0[0] + 5, p0[1] + 5, p0[2] + 15], c0 = await at(top);
  await q.mouse.move(c0[0], c0[1]); await q.mouse.down(); await q.mouse.move(c0[0], c0[1] - 50, { steps: 8 }); await q.mouse.up(); await settle();
  const pz = await z(), c1 = await at([pz[0] + 5, pz[1] + 5, pz[2] + 15]);
  ok('A part on a slider keeps under the pointer along its line, at a slant too (CB-28)', near(c1[1] - c0[1], -50, 1.5) && near(c1[0], c0[0], 1) && near(pz[0], p0[0], 1e-3), JSON.stringify([p0, pz, c1[1] - c0[1]]));
  const row = () => q.evaluate(() => (document.querySelector('[data-mateid="mslide"]') || {}).textContent);
  const r1 = await row();
  await q.evaluate(() => { const K = window.JEKcad; K.checkpoint(); Object.assign(K.app.asm.mates[0], { lo: 0, hi: 40 }); K.changed(); }); await settle();
  const r2 = await row(), pm = await z();
  await shot(q, 'rest-asm');
  ok('A mate’s row says where it stands and its limits (CB-29)', r1.includes('at ' + +pz[2].toFixed(2) + ' mm') && r2.includes('at ' + +pm[2].toFixed(2) + ' mm (limits 0 to 40 mm)'), JSON.stringify([r1, r2, pz, pm]));
  const names = await q.evaluate(() => ({ inst: [...document.querySelectorAll('#instList .nm')].map(x => x.textContent), bom: [...document.querySelectorAll('#bomTable tbody tr')].map(x => x.textContent), tabs: window.JEKcad.file().tabs.map(t => t.name) }));
  ok('Parts of two Part Studios are told apart by the studio’s name, in the list, the mates and the bill (CB-27)', names.inst[0].includes('(' + names.tabs[0] + ')') && names.inst[1].includes('(' + names.tabs[1] + ')') && r1.includes('(' + names.tabs[1] + ')') && names.bom.length === 2 && names.bom.every((t, i) => t.includes('(' + names.tabs[i] + ')')) && !qe.length, JSON.stringify([names, r1, qe]));
  // the block turning about an upright axis through its middle, held by a corner of its top: the corner goes round with the
  // pointer, from above and at a slant, wherever the block's own origin is
  const turn = async view => {
    await q.evaluate(([a, c]) => { const K = window.JEKcad, A = K.app.asm, con = (id, o, z) => ({ inst: id, o, x: [1, 0, 0], z: [0, 0, z] }); K.checkpoint(); Object.assign(A.instances[1], { p: [15, 15, 20], q: [0, 0, 0, 1] }); A.mates = [{ id: 'mturn', name: 'Revolute 1', t: 'revolute', a: con(c, [5, 5, 0], -1), b: con(a, [20, 20, 20], 1) }]; K.changed(); }, ids); await settle();
    await q.evaluate(v => window.JEKcad.viewFrom(v), view); await q.waitForTimeout(600);
    const hand = t => at([20 + 5 * Math.cos(t), 20 + 5 * Math.sin(t), 35]), h0 = await hand(-0.6);
    await q.mouse.move(...h0); await q.mouse.down(); for (let k = 1; k <= 12; k++) await q.mouse.move(...await hand(-0.6 + Math.PI / 2 * k / 12)); await q.mouse.up(); await settle();
    return q.evaluate(() => { const I = window.JEKcad.app.asm.instances[1]; return [2 * Math.atan2(I.q[2], I.q[3]) * 180 / Math.PI, I.q[0], I.q[1]].map(v => +v.toFixed(3)); });
  };
  const tops = [await turn('top'), await turn('iso')];
  ok('A part on a revolute mate turns with the pointer: taken a quarter round, it is turned a quarter, seen from above and at a slant (CB-190)', tops.every(v => near(v[0], 90, 3) && v[1] === 0 && v[2] === 0), JSON.stringify(tops));
  // its turn set (by its handle or in the panel) is the turn it has; on a slider, which lets it turn no way, it stays put
  const set = await q.evaluate(ids2 => { const K = window.JEKcad, A = K.app.asm, I = A.instances[1], z = a => [0, 0, Math.sin(a / 2), Math.cos(a / 2)]; K.poseInstance(ids2[1], I.p, z(0.5)); const r = [2 * Math.atan2(I.q[2], I.q[3])]; A.mates[0].t = 'slider'; K.poseInstance(ids2[1], [15, 15, 30], [0, 0, 0, 1]); const p = I.p.slice(), q0 = I.q.slice(); K.poseInstance(ids2[1], [p[0] + 1, p[1], p[2] + 4], z(0.3)); return [...r, ...p.map((v, i) => I.p[i] - v), ...q0.map((v, i) => I.q[i] - v)]; }, ids); await settle();
  ok('A part’s turn is kept where its mate leaves it free, and moves nothing where it does not (CB-188)', near(Math.abs(set[0]), 0.5, 1e-6) && set.slice(1).every(v => Math.abs(v) < 1e-9), JSON.stringify(set));
  // in a section of the assembly, an edge of the half cut away is not chosen, and one of the half kept is
  await q.evaluate(() => { window.JEKcad.viewFrom('top'); document.getElementById('btnSection').click(); const s = document.getElementById('secAt'); s.value = '-20'; s.dispatchEvent(new Event('input', { bubbles: true })); }); await q.waitForTimeout(600);
  const over = async w => { const c = await at(w), o = await q.locator('#over').boundingBox(); return q.evaluate(([x, y]) => (window.JEKcad.pickAt(x, y) || {}).kind || '-', [c[0] - o.x, c[1] - o.y]); };
  const sec = [await over([0, 8, 10]), await over([8, 0, 10]), await over([0, 32, 10]), await over([8, 40, 10])];
  await q.evaluate(() => document.getElementById('btnSection').click()); sec.push(await over([0, 8, 10]), await over([8, 0, 10]));
  ok('In an assembly’s section, too, nothing on the half cut away is chosen (CB-189)', sec.join() === '-,-,edge,edge,edge,edge', sec.join());
  // a slider made by two clicks, the block's bottom right edge to the plate's top right one: the block stays where it is along it
  await q.evaluate(() => { const K = window.JEKcad, A = K.app.asm; K.checkpoint(); A.mates = []; Object.assign(A.instances[1], { p: [60, -20, 0], q: [0, 0, 0, 1] }); K.changed(); }); await settle();
  await q.evaluate(() => { window.JEKcad.viewFrom('iso'); }); await q.waitForTimeout(600);
  const press = async w => { const c = await at(w); await q.mouse.move(c[0], c[1], { steps: 2 }); await q.waitForTimeout(80); await q.mouse.click(c[0], c[1]); await q.waitForTimeout(200); };
  await q.click('[data-asm="slider"]'); await q.waitForSelector('#matePanel'); await press([70, -15, 0]); await press([40, 20, 10]);
  const look = await q.evaluate(() => { const m = window.JEKcad.as.mate; return { on: [m.a, m.b].map(c => c && c.on).join(), p: m.look && m.look[1].p }; });
  await shot(q, 'rest-mate'); await q.click('#mateOk', { timeout: 4000 }).catch(() => {}); await settle();
  const made = await q.evaluate(() => { const A = window.JEKcad.app.asm; return { n: A.mates.length, p: A.instances[1].p }; }), said = await q.evaluate(() => (document.querySelector('[data-mateid] ') || {}).textContent || '');
  ok('A slider from an edge to an edge leaves the part where it is along the line, in the preview and once made (CB-188)', look.on === 'edge,edge' && !!look.p && made.n === 1 && look.p.every((v, i) => near(v, made.p[i], 1e-6)) && [-20, -10].some(y => near(look.p[1], y, 1e-3)) && /at -?35 mm/.test(said) && !qe.length, JSON.stringify([look, made, said, qe]));
  await q.close();
}
