import { newDoc, newFeature } from '../src/core/doc.js';
import { newDrawing } from '../src/core/drawing.js';
import { rectSketch } from './node/helpers.mjs';
/* A new drawing laid out tidily, its Section tool and sheet buttons, and a new mate begun the way round that turns the part
   least: the owner's decisions 9, 14 and 18, each driven with the mouse. Called by browser.mjs as browser-drawing.mjs is. */
const near = (a, b, t) => Math.abs(a - b) <= t;
const plate = () => { const d = newDoc(), s = rectSketch(d, 60, 40); s.hide = true; s.ents.push({ id: 'h', t: 'circle', c: [20, 20], r: 6 }); d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], depth: '25', op: 'new' })); return d; };

export async function checkTidy(b, base, ok, shot) {
  const q = await b.newPage({ viewport: { width: 1400, height: 880 } }), qe = [];
  q.on('pageerror', e => qe.push(e.message));
  await q.goto(base + '/jek/tools/jekcad.html?test');
  await q.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 }).catch(() => {});
  const J = (f, a) => q.evaluate(f, a), wait = ms => q.waitForTimeout(ms);
  const settle = async () => { await wait(300); await q.waitForFunction(() => window.JEKcad.regenIdle() && !window.JEKcad.app.busy, null, { timeout: 30000 }).catch(() => {}); await wait(150); };
  const load = async d => { await J(t => window.JEKcad.load(JSON.parse(t)), JSON.stringify(d)); await settle(); };
  const drawn = async () => { await settle(); await q.waitForFunction(() => window.JEKcad.dr.data && window.JEKcad.dr.drawn && window.JEKcad.dr.drawn.layout.views.every(v => v.box), null, { timeout: 30000 }).catch(() => {}); };
  const pt = async (dir, uv) => { const o = await q.locator('#over').boundingBox(), r = await J(([k, p]) => { const K = window.JEKcad, L = K.dr.drawn.layout, v = L.views.find(x => x.dir === k), s = L.toSheet(v, p), c = K.dr.cam; return [c.x + s[0] * c.z, c.y + s[1] * c.z]; }, [dir, uv]); return [o.x + r[0], o.y + r[1]]; };
  const places = () => J(() => Object.fromEntries(window.JEKcad.dr.drawn.layout.views.map(v => [v.dir, v.at.map(x => +x.toFixed(3))])));
  // a view dragged by a place in it, so far on the screen
  const drag = async (dir, uv, by, during) => { const p = await pt(dir, uv); await q.mouse.move(p[0], p[1], { steps: 2 }); await q.mouse.down(); await q.mouse.move(p[0] + by[0], p[1] + by[1], { steps: 8 }); await wait(60); const r = during ? await during() : null; await q.mouse.up(); await drawn(); return r; };
  const hint = () => J(() => document.getElementById('hint').textContent);
  let r;

  /* ---------- a view stays in line ---------- */
  await load(plate());
  await J(() => { const K = window.JEKcad, id = K.app.result.parts[0].id; K.checkpoint(); K.app.doc.parts[id] = { material: 'Aluminium 6061', density: 2.7 }; K.changed(); }); await settle();
  await q.click('#tabAdd'); await q.click('.cad-tabmenu button:has-text("New Drawing")'); await drawn();
  const p0 = await places(), says = await drag('right', [20, 12], [40, 90], hint), p1 = await places();
  ok('A side view dragged goes along its line, level with the front view, and the hint says so (CB-166)', p1.right[1] === p0.front[1] && p1.right[0] > p0.right[0] + 5 && /in line with the front/.test(says), JSON.stringify([p0, p1, says]));
  const steps = () => J(() => window.JEKcad.app.history.length), n0 = await steps();
  await drag('right', [20, 12], [0, 80]); r = [await steps() - n0, (await places()).right.join() === p1.right.join()];
  await drag('front', [30, 12], [30, 25]); const p2 = await places();
  ok('… pulled out of it, it stays and makes no step for Undo; the views follow the front view when that is moved (CB-166)', r.join() === '0,true' && p2.front[1] > p0.front[1] + 3 && p2.right[1] === p2.front[1] && p2.top[0] === p2.front[0] && p2.right[0] === p1.right[0], JSON.stringify([r, p2]));
  await q.keyboard.down('Shift'); const free = await drag('right', [20, 12], [0, -60], hint); await q.keyboard.up('Shift'); const p3 = await places();
  await drag('right', [20, 12], [10, 0]); const p4 = await places();
  ok('With Shift held it goes anywhere, and dragged again without it, back in line (CB-84)', p3.right[1] < p3.front[1] - 5 && /Let go of Shift/.test(free) && p4.right[1] === p4.front[1], JSON.stringify([p3, p4, free]));

  /* ---------- sizes, material, the parts list ---------- */
  await q.selectOption('#drw-scale', '1'); await drawn();
  await q.click('[data-drw="overall"]'); await drawn(); r = [await J(() => window.JEKcad.dr.drawn.dims.map(x => x.g.text).join())];
  await q.click('[data-drw="overall"]'); await drawn(); r.push(await J(() => window.JEKcad.app.drw.dims.length));
  ok('Overall sizes gives each size once over the whole sheet (CB-166)', r[0] === '60,25,40' && r[1] === 3, JSON.stringify(r));
  const texts = async () => { const o = await J(async () => { const x = await window.JEKcad.drwPdf(); return new TextDecoder('latin1').decode(x.bytes); }); return [...o.matchAll(/\(([^)]*)\) Tj/g)].map(m => m[1]); };
  r = [await J(() => { const e = document.getElementById('drw-material'); return [e.value, e.placeholder].join('|'); }), (await texts()).includes('Aluminium 6061')];
  await q.fill('#drw-material', 'EN AW-6082'); await q.keyboard.press('Tab'); await drawn(); { const t = await texts(); r.push(t.includes('EN AW-6082'), t.includes('Aluminium 6061')); }
  ok('The title block takes the part’s material, shown greyed in its box, until another is typed (CB-81)', r.join() === '|Aluminium 6061,true,true,false', JSON.stringify(r));
  const m0 = await places(); await drag('iso', [0, 0], [0, 30]); const m1 = await places();
  await q.click('#drw-bom'); await drawn(); const m2 = await places();
  const over = await J(() => { const L = window.JEKcad.dr.drawn.layout; return L.views.filter(v => v.at[0] + v.w * v.s / 2 > 137 && v.at[1] + v.h * v.s / 2 > 148).map(v => v.dir).join(); });
  ok('The parts list ticked on: the views make room, the one put by hand stays, and none lies under it (CB-83)', m1.iso[1] > m0.iso[1] + 3 && m2.iso.join() === m1.iso.join() && m2.front[1] < m1.front[1] && over === '', JSON.stringify([m0, m1, m2, over])); await shot(q, 'tidy-list');
  // a view put where the list is to come: it is told of
  await q.click('#drw-bom'); await drawn(); await drag('iso', [0, 0], [0, 250]); await q.click('#drw-bom'); await drawn();
  r = await J(() => document.getElementById('toast').textContent);
  ok('… and where a view put by hand is in its way, that is said (CB-83)', /The parts list lies on the isometric view/.test(r), r);

  /* ---------- the Section tool ---------- */
  await q.selectOption('#drw-scale', '0'); await drawn();
  await q.click('[data-drw="section"]'); await wait(100);
  const way = () => J(() => { const e = document.getElementById('drwWay'), on = e && e.querySelector('[aria-checked="true"]'); return on ? [e.textContent, on.textContent, e.getBoundingClientRect().width > 100].join('|') : ''; });
  // the preview: which way the orange line in the view runs, through the pointer
  const line = () => J(() => { const K = window.JEKcad, c = document.getElementById('over'), k = c.width / c.clientWidth, m = K.dr.mouse, g = c.getContext('2d'), hot = (w, h) => { const d = g.getImageData((m.sx - w) * k, (m.sy - h) * k, Math.max(1, 2 * w * k), Math.max(1, 2 * h * k)).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] > 60 && d[i + 1] < 150 && d[i + 2] < 90) n++; return n; }; return hot(50, 5) > 2 * hot(5, 50) ? 'level' : hot(5, 50) > 2 * hot(50, 5) ? 'upright' : 'none'; });
  const at = await pt('top', [45, 10]); r = [await way()];
  await q.mouse.move(at[0], at[1], { steps: 4 }); await wait(120); r.push(await line()); await shot(q, 'tidy-section');
  await q.keyboard.down('Shift'); await wait(120); r.push(await line()); await q.keyboard.up('Shift'); await wait(120); r.push(await line());
  if (r[0]) await q.click('[data-way="h"]'); r.push(await way());
  await q.mouse.move(at[0], at[1], { steps: 4 }); await wait(120); r.push(await line());
  await q.mouse.click(at[0], at[1]); await drawn();
  const cut = await J(() => { const K = window.JEKcad, D = K.app.drw, v = D.views.find(x => x.dir === 'section'), L = K.dr.drawn.layout, s = L.views.find(x => x.dir === 'section'), t = L.views.find(x => x.dir === 'top'); return { axis: v && v.axis, dx: s && L.toSheet(s, [7, 0])[0] - L.toSheet(t, [7, 0])[0], gone: !document.getElementById('drwWay') }; });
  ok('Section shows the choice, Upright or Level, on the sheet, and the line follows the pointer before the click; Shift is the other way (CB-74)', r[0] === 'Cut lineUprightLevel|Upright|true' && r[1] === 'upright' && r[2] === 'level' && r[3] === 'upright' && /\|Level\|/.test(r[4]) && r[5] === 'level', JSON.stringify(r));
  ok('… a level cut by the mouse alone, its section in line with its view, and the choice gone with the tool (CB-74, CB-84)', cut.axis === 'h' && Math.abs(cut.dx) < 1e-6 && cut.gone, JSON.stringify(cut));

  /* ---------- the sheet's buttons ---------- */
  const row = () => J(() => ['drwSheetAdd', 'drwSheetName', 'drwSheetDel'].map(id => { const e = document.getElementById(id); return e ? Math.round(e.getBoundingClientRect().left) + (e.disabled ? 'off' : '') : '-'; }));
  r = [await row()]; await q.click('#drwSheetAdd'); await drawn(); r.push(await row());
  const icons = await J(() => ['#drwSheetName', '[data-drw="note"]'].map(s => document.querySelector(s + ' svg path').getAttribute('d')));
  ok('Delete (sheet) has its own place from the start, greyed with one sheet; Rename has a pencil, not Note’s T (CB-85)', /off$/.test(r[0][2]) && r[0].map(x => parseInt(x, 10)).join() === r[1].join() && icons[0].length > 5 && icons[0] !== icons[1], JSON.stringify([r, icons]));

  /* ---------- a drawing from before ---------- */
  { const d = plate(); d.id = 'tA'; const D = JSON.parse(JSON.stringify(newDrawing('tA', 1))); delete D.sheets[0].tidy; await load({ format: 'jekcad', version: 2, tabs: [Object.assign(d, { kind: 'studio', name: 'Part Studio 1' }), D], active: D.id }); await drawn(); }
  const o0 = await places(); await drag('right', [20, 12], [30, 40]); const o1 = await places();
  r = await J(() => [window.JEKcad.text().includes('tidy'), document.getElementById('drw-material').placeholder]);
  ok('A drawing from before keeps its places, and its views are dragged as they were (decision 9)', o0.front.join() === '66,133.5' && o0.top.join() === '66,83' && o0.right.join() === '134,133.5' && near(o0.iso[1], 58.6, 0.1) && o1.right[1] > o0.right[1] + 5 && r[0] === false && r[1] === '', JSON.stringify([o0, o1, r]));

  /* ---------- an assembly: a part's place, and a mate's way round ---------- */
  await load(plate()); const s1 = await J(() => [window.JEKcad.file().tabs[0].id, window.JEKcad.app.result.parts[0].id]);
  await J(() => window.JEKcad.addTab('assembly')); await settle();
  for (let i = 0; i < 2; i++) { await J(x => window.JEKcad.addInstance(...x), s1); await settle(); }
  await q.click('#instList li:nth-child(2) .nm'); await wait(200);
  r = await J(() => { const hs = [...document.querySelectorAll('#asmSide .cad-shead')].map(x => x.textContent.split(' ')[0]), e = document.getElementById('asm-x'), s = e.getBoundingClientRect(); return [hs.join(), s.bottom < document.getElementById('side').getBoundingClientRect().bottom, (document.getElementById('poseOf') || {}).textContent]; });
  ok('A part’s place stands just under the list of parts, in sight, and says which point it is of (CB-93)', r[0] === 'Parts,Place,Bill,Mates' && r[1] && /origin of its own Part Studio/.test(r[2]), JSON.stringify(r)); await shot(q, 'tidy-place');
  await q.keyboard.press('Escape');
  // the second plate behind the first and higher: its bottom edge at the front to the first one's top edges, at the front and at the back
  const on3 = async w => { const o = await q.locator('#over').boundingBox(), c = await J(async w2 => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.project(w2); }, w); return [o.x + c[0], o.y + c[1]]; };
  const press = async w => { const c = await on3(w); await q.mouse.move(c[0], c[1], { steps: 3 }); await wait(80); await q.mouse.click(c[0], c[1]); await wait(250); };
  const look = () => J(() => { const m = window.JEKcad.as.mate, w = m.look && m.look[1].q[3]; return { on: [m.a, m.b].map(c => c && c.on).join(), turn: w === null ? null : +(2 * Math.acos(Math.min(1, Math.abs(w))) * 180 / Math.PI).toFixed(3), flip: document.getElementById('mateFlip').checked }; });
  await J(() => { const K = window.JEKcad, A = K.app.asm; K.checkpoint(); Object.assign(A.instances[1], { p: [80, 60, 30], q: [0, 0, 0, 1] }); K.changed(); K.viewFrom('iso'); }); await settle(); await wait(500);
  // (all in view, clear of the mate's panel at the left)
  { const o = await q.locator('#over').boundingBox(); await q.mouse.move(o.x + o.width - 40, o.y + 420); await q.keyboard.press('f'); await wait(600); for (let i = 0; i < 2; i++) { await q.mouse.wheel(0, 200); await wait(80); } }
  r = [];
  for (const [a, c] of [[[95, 60, 30], [15, 0, 25]], [[95, 60, 30], [45, 40, 25]], [[140, 75, 55], [15, 0, 25]]]) {
    await q.click('[data-asm="slider"]'); await q.waitForSelector('#matePanel'); await press(a); await press(c); r.push(await look()); await shot(q, 'tidy-mate' + r.length);
    if (r.length < 3) { await q.click('#mateFlip'); await wait(200); r[r.length - 1].turned = (await look()).turn; }
    await q.click('#mateCancel'); await wait(150);
  }
  ok('A slider from edge to edge begins with the part as it was turned, whichever way the edges run; Flip turns it round (CB-188)', r.slice(0, 2).every(x => x.on === 'edge,edge' && x.turn === 0 && x.turned === 180) && r[2].on === 'edge,edge' && r[2].turn === 90, JSON.stringify(r));
  await q.click('[data-asm="slider"]'); await q.waitForSelector('#matePanel'); await press([95, 60, 30]); await press([45, 40, 25]); await q.click('#mateOk'); await settle();
  const turn = () => J(() => { const A = window.JEKcad.app.asm; return [A.mates.length, +(2 * Math.acos(Math.min(1, Math.abs(A.instances[1].q[3])))).toFixed(6), A.instances[1].p.map(x => +x.toFixed(3)).join()].join('|'); });
  r = [await turn()];
  // the file opened again; the plate made thicker in its Part Studio, the edges found again
  await J(() => { const K = window.JEKcad; K.load(JSON.parse(K.text())); }); await settle(); r.push(await turn());
  await J(() => { const K = window.JEKcad; K.checkpoint(); K.file().tabs[0].features[1].depth = '30'; K.changed(); }); await settle(); await settle(); r.push(await turn());
  ok('… and stays that way in the file, and when the parts change in their Part Studio (CB-188)', r[0] === r[1] && /^1\|0\|/.test(r[0]) && /^1\|0\|/.test(r[2]) && r[2] !== r[0], JSON.stringify(r));
  // two flat faces: face to face, though that turns the part over
  await J(() => { const K = window.JEKcad, A = K.app.asm; K.checkpoint(); A.mates = []; Object.assign(A.instances[1], { p: [80, 60, 30], q: [0, 0, 0, 1] }); K.changed(); }); await settle();
  await q.click('[data-asm="fastened"]'); await q.waitForSelector('#matePanel'); await press([130, 90, 60]); await press([50, 30, 30]); r = await look();
  ok('Two flat faces still meet face to face, also where that turns the part over', r.turn === 180 && !r.flip, JSON.stringify(r)); await q.click('#mateCancel');
  ok('Tidy drawings and mates: no errors on the page', !qe.length, JSON.stringify(qe));
  await q.close();
}
