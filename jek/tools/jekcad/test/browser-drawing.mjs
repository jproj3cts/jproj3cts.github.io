import { readFileSync } from 'node:fs';
import { newDoc, newFeature } from '../src/core/doc.js';
import { circleSketch, rectSketch } from './node/helpers.mjs';
/* Drawings and assemblies, each driven as a person does, with the mouse and the keys (the CB numbers are the user
   simulator's ledger's, test/usersim/CAD-BUGS.md). Called by browser.mjs with its own browser, base address and ok. */
const near = (a, b, t) => Math.abs(a - b) <= t;
const block = (w, h, t) => { const d = newDoc(), s = rectSketch(d, w, h); s.hide = true; d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], depth: String(t), op: 'new' })); return d; };
/* a plate 60 × 40 × 10 with its corners rounded to 6, and three holes: Ø8 at (15, 25); Ø8 at (40, 20); Ø3 at (11, 11), whose
   centre is 1.1 mm from where the rest of the corner's circle would be */
function roundedPlate() {
  const d = newDoc(); d.name = 'Mount';
  const L = (id, a, b) => ({ id, t: 'line', a, b }), A = (id, c, a0) => ({ id, t: 'arc', c, r: 6, a0, a1: a0 + 90 }), O = (id, c, r) => ({ id, t: 'circle', c, r });
  const s = newFeature(d, 'sketch', { plane: { std: 'top' }, cons: [], dims: [], ents: [L('l1', [6, 0], [54, 0]), A('a1', [54, 6], 270), L('l2', [60, 6], [60, 34]), A('a2', [54, 34], 0), L('l3', [54, 40], [6, 40]), A('a3', [6, 34], 90), L('l4', [0, 34], [0, 6]), A('a4', [6, 6], 180), O('h1', [15, 25], 4), O('h2', [40, 20], 4), O('h3', [11, 11], 1.5)] });
  s.hide = true;
  d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[30, 5]], depth: '10', op: 'new' }));
  return d;
}

export async function checkDrawing(b, base, ok, shot) {
  const q = await b.newPage({ viewport: { width: 1400, height: 880 }, acceptDownloads: true }), qe = [], asked = [];
  q.on('pageerror', e => qe.push(e.message));
  q.on('dialog', d => { asked.push(d.type()); d.dismiss().catch(() => {}); });
  await q.goto(base + '/jek/tools/jekcad.html?test');
  await q.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 }).catch(() => {});
  const J = (f, a) => q.evaluate(f, a), wait = ms => q.waitForTimeout(ms);
  const settle = async () => { await wait(300); await q.waitForFunction(() => window.JEKcad.regenIdle() && !window.JEKcad.app.busy, null, { timeout: 30000 }).catch(() => {}); await wait(150); };
  const load = async d => { await J(t => window.JEKcad.load(JSON.parse(t)), JSON.stringify(d)); await settle(); };
  const drawn = async () => { await settle(); await q.waitForFunction(() => window.JEKcad.dr.data && window.JEKcad.dr.drawn && window.JEKcad.dr.drawn.layout.views.every(v => v.box), null, { timeout: 30000 }).catch(() => {}); };
  const newDraw = async () => { await q.click('#tabAdd'); await q.click('.cad-tabmenu button:has-text("New Drawing")'); await drawn(); };
  // (the canvas's place is asked for each time: the bar above it is not as high on every tab)
  let over = await q.locator('#over').boundingBox();
  // where a point of a view (in its own millimetres) is on the screen
  const pt = async (dir, uv) => { over = await q.locator('#over').boundingBox(); const r = await J(([k, p]) => { const K = window.JEKcad, L = K.dr.drawn.layout, v = L.views.find(x => x.dir === k), s = L.toSheet(v, p), c = K.dr.cam; return [c.x + s[0] * c.z, c.y + s[1] * c.z]; }, [dir, uv]); return [over.x + r[0], over.y + r[1]]; };
  const click = async (p, o) => { await q.mouse.move(p[0], p[1], { steps: 3 }); await wait(50); await q.mouse.click(p[0], p[1], o); await wait(200); };
  const pick = async (dir, uv, dx = 0, dy = 0) => { const p = await pt(dir, uv); await click([p[0] + dx, p[1] + dy]); };
  const tool = async k => { await q.click('[data-drw="' + k + '"]'); await wait(100); };
  const dims = () => J(() => window.JEKcad.dr.drawn.dims.map(x => x.g.label || x.g.text).join());
  const toast = () => J(() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.textContent : ''; });
  const quiet = () => J(() => document.getElementById('toast').classList.remove('show'));
  const drop = async () => { await J(() => { const K = window.JEKcad; K.checkpoint(); K.app.drw.dims = []; K.changed(); K.setDrwTool('dim'); }); await settle(); await quiet(); };
  let r;

  /* ---------- what a dimension holds to ---------- */
  await load(roundedPlate()); await newDraw();
  await tool('dim');
  // the centres of the two larger holes, the first a little off it; the second lights up as the pointer comes to it
  await pick('top', [15, 25], 2, 0); r = [await J(() => { const p = window.JEKcad.dr.pick; return p && [p.at, ...p.w.map(v => +v.toFixed(3))].join(); }), await J(() => document.getElementById('hint').textContent)];
  { const p = await pt('top', [40, 20]); await q.mouse.move(p[0] - 1, p[1], { steps: 3 }); await wait(60); }
  r.push(await J(() => { const p = window.JEKcad.dr.hover; return p && [p.at, ...p.w.map(v => +v.toFixed(3))].join(); })); await shot(q, 'drawing-centre');
  await pick('top', [40, 20]); await pick('top', [27, 50]); await settle(); r.push(await dims());
  ok('A length is measured from a hole’s centre to another’s, each lit as a corner is (CB-70)', r[0] === 'centre,15,25,10' && /centre/.test(r[1]) && r[2] === 'centre,40,20,10' && r[3] === '25', JSON.stringify(r));
  // from a corner to a centre, up the plate; and to the centre of a round, which is not drawn
  await pick('top', [6, 0]); await pick('top', [15, 25]); await pick('top', [70, 12]); await settle(); r = [await dims()];
  await pick('top', [54, 34]); await pick('top', [40, 20]); await pick('top', [47, -9]); await settle(); r.push(await dims());
  ok('… from a corner to a centre, and from a round corner’s centre (CB-70)', r[0] === '25,25' && r[1] === '25,25,14', JSON.stringify(r));
  // the hole moved in the Part Studio, then deleted there
  const holeTo = async c => { await J(c2 => { const K = window.JEKcad, s = K.file().tabs[0].features[0]; K.checkpoint(); if (c2) s.ents.find(e => e.id === 'h1').c = c2; else s.ents = s.ents.filter(e => e.id !== 'h1'); K.changed(); }, c); await drawn(); };
  await holeTo([17, 28]); r = [await dims()]; await shot(q, 'drawing-centre-moved');
  await quiet(); await holeTo(null); await wait(200);
  const told = await J(() => [document.getElementById('toast').textContent, [...document.querySelectorAll('#drwDims .nm')].map(x => x.textContent.split(' · ')[0]).join('|'), [...document.querySelectorAll('#drwSide .cad-shead')].map(x => x.textContent).find(x => /^Dimensions/.test(x))]);
  ok('Dimensions that lose what they measured are told of as they go, named in the list by what they read, and counted apart (CB-194)', /^2 dimensions have lost what they measured on the model: 23 mm, 28 mm\./.test(told[0]) && told[1] === 'lost (was 23 mm)|lost (was 28 mm)|14 mm' && told[2] === 'Dimensions (1, and 2 lost)', JSON.stringify(told));
  r.push(await dims(), await J(() => [...document.querySelectorAll('#drwDims .nm')].map(x => x.textContent.split(' ')[0]).join()));
  await q.keyboard.press('Control+z'); await settle(); await q.keyboard.press('Control+z'); await drawn(); r.push(await dims());
  ok('… it follows the hole, and is listed as lost when the hole has gone (CB-70)', r[0] === '23,28,14' && r[1] === '14' && r[2] === 'lost,lost,14' && r[3] === '25,25,14', JSON.stringify(r));

  // a hole's rim and its centre mark near a round's centre, which is not drawn: they are what a click there takes
  { const d = roundedPlate(); d.features[0].ents.find(e => e.id === 'h3').c = [6.9, 6.9]; await load(d); } await newDraw(); await tool('dim');
  await pick('top', [6, 6]); await settle(); r = [await dims()];
  await pick('top', [54, 0]); await pick('top', [6, 6]); r.push(await J(() => window.JEKcad.dr.pick2 && window.JEKcad.dr.pick2.w.map(v => +v.toFixed(3)).join()));
  await q.keyboard.press('Escape');
  ok('A round’s centre does not win over what is drawn by it (CB-70)', r[0] === 'Ø3' && r[1] === '6.9,6.9,10', JSON.stringify(r));

  await load(roundedPlate()); await newDraw(); await tool('dim');
  // where the rest of the corner's circle would be, by the small hole; then the round itself, and a rim
  await pick('top', [6 + 6 * Math.SQRT1_2, 6 + 6 * Math.SQRT1_2]); await settle();
  r = [await dims()];
  await pick('top', [6 - 6 * Math.SQRT1_2, 6 - 6 * Math.SQRT1_2]); await settle(); r.push(await dims());
  await pick('top', [40 + 4 * Math.SQRT1_2, 20 + 4 * Math.SQRT1_2]); await settle(); r.push(await dims());
  ok('A round corner is picked by the arc that is drawn, not by the rest of its circle (CB-71)', !/R6/.test(r[0]) && /R6$/.test(r[1]) && /Ø8$/.test(r[2]), JSON.stringify(r));

  await drop();
  await pick('top', [6, 0], -1, -1); await pick('top', [54, 0], 1, -1); await pick('top', [30, -9]); await settle();
  ok('A click where a round begins takes the corner, not the radius (CB-112)', await dims() === '48', await dims());

  await drop();
  // from the front, the ends of the rounds and the seams of the holes are not drawn: nothing there to take
  const seen = await J(() => { const K = window.JEKcad, v = K.dr.drawn.layout.views.find(x => x.dir === 'front'); return K.dr.data.views[v.id].vis.length; });
  await pick('front', [6, 10]); r = [await J(() => !!window.JEKcad.dr.pick)];
  // (the outline's own corner is where the ends of two rounds are, seen from here: it holds, and measures the plate)
  await pick('front', [0, 10]); r.push(await J(() => !!window.JEKcad.dr.pick)); await pick('front', [60, 10]); await pick('front', [30, 18]); await settle(); r.push(await dims());
  ok('A dimension takes only points that are drawn (CB-73)', seen > 3 && !r[0] && r[1] && r[2] === '60', JSON.stringify([seen, r]));

  // a disc from the side: the outline's corners are of no corner of the model
  { const d = newDoc(), s = circleSketch(d, [10, 10], 10); s.hide = true; d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[10, 10]], depth: '8', op: 'new' })); await load(d); }
  await newDraw(); await tool('dim'); await quiet(); await pick('front', [0, 8]);
  r = [await J(() => !!window.JEKcad.dr.pick), await toast()];
  ok('… and says so where a line only ends on the paper (CB-73)', !r[0] && /not a corner of the part/.test(r[1]), JSON.stringify(r));
  await load(roundedPlate()); await newDraw();

  /* ---------- the tools say what they want ---------- */
  await quiet(); await tool('section');
  r = await J(() => { const h = document.getElementById('hint'), b = document.querySelector('[data-drw="section"]'), o = document.querySelector('[data-drw="note"]'); return { hint: h.textContent, vis: getComputedStyle(h).visibility, toast: document.getElementById('toast').textContent, same: getComputedStyle(b).backgroundColor === getComputedStyle(o).backgroundColor, on: b.getAttribute('aria-pressed'), off: o.getAttribute('aria-pressed') }; });
  ok('Section says on being chosen that Shift cuts across the view (CB-74)', r.vis === 'visible' && /Shift/.test(r.hint) && /Shift/.test(r.toast), JSON.stringify(r));
  const hints = [];
  for (const k of ['dim', 'ang', 'note', 'balloon', 'detail', 'select']) { await tool(k); hints.push(await J(() => document.getElementById('hint').textContent)); }
  await tool('dim'); await pick('top', [6, 0]); hints.push(await J(() => document.getElementById('hint').textContent)); await q.keyboard.press('Escape');
  ok('A drawing’s tool is lit while it is on, and the hint says what to click, step by step (CB-75)', !r.same && r.on === 'true' && r.off === 'false' && new Set(hints).size === 7 && /corner/.test(hints[0]) && /second corner/.test(hints[6]), JSON.stringify([r, hints]));

  // the example plate: hole centres 60 × 34 apart, 10 from the short edges and 8 from the long ones, counterbores 4.4 deep
  await load(JSON.parse(readFileSync(new URL('../../demos/lens-mount-plate.jekcad', import.meta.url), 'utf8'))); await newDraw(); await tool('dim');
  const length = async (dir, a, b2, at) => { await pick(dir, a); await pick(dir, b2); await pick(dir, at); await settle(); };
  await length('top', [-30, 17], [30, 17], [0, 34]); await length('top', [30, -17], [30, 17], [52, 0]);
  await length('top', [-40, 19], [-30, 17], [-35, 41]); await length('top', [34, -25], [30, -17], [64, -21]);
  ok('The example plate’s holes are dimensioned by their centres (CB-70)', await dims() === '60,34,10,8', await dims());
  // cut up through the two holes on the left: the counterbore's depth, and from one hole's wall to the other's
  await tool('section'); await pick('top', [-30, 0]); await drawn();
  // (the section stands as the top view does, y up it and z across)
  await quiet(); await tool('dim');
  await length('section', [8, -21], [3.6, -21], [6, -34]); await length('section', [0, -14.75], [0, 19.25], [-8, 2]);
  r = await dims(); await tool('select'); await shot(q, 'drawing-section');
  ok('The corners a section’s cut makes are held to: a counterbore’s depth, the holes’ pitch (CB-73)', r === '60,34,10,8,4.4,34', r);
  const sent = async k => { const [dl] = await Promise.all([q.waitForEvent('download', { timeout: 20000 }).catch(() => null), q.click('[data-drw="' + k + '"]')]); return dl ? readFileSync(await dl.path(), 'latin1') : ''; };
  { const pdf = await sent('pdf'), dxf = await sent('dxf'); r = [60, 34, 10, 8, 4.4].map(n => pdf.includes('(' + n + ') Tj') && dxf.includes('\n1\n' + n + '\n')); r.push((pdf.match(/\(34\) Tj/g) || []).length, (dxf.match(/\n1\n34\n/g) || []).length); }
  ok('… and the PDF and the DXF have them (CB-70, CB-73)', r.join() === 'true,true,true,true,true,2,2', r.join());
  // the holes deeper and moved, in the Part Studio
  await J(() => { const K = window.JEKcad, fs = K.file().tabs[0].features; K.checkpoint(); fs.find(f => f.id === 'h1').cbDepth = '5 mm'; const e = fs.find(f => f.id === 'sk2').ents; e.find(x => x.id === 'p0').c = [-30, -15]; e.find(x => x.id === 'p3').c = [-29, 17]; K.changed(); }); await drawn();
  r = [await dims()]; 
  ok('… they follow the model (CB-73)', r[0] === '59,34,11,8,5,31.77', JSON.stringify(r));

  // the angle between a counterbore's floor and its wall, both lines of the cut's making
  await J(() => { const K = window.JEKcad; K.checkpoint(); K.app.drw.dims = []; K.changed(); }); await drawn();
  await tool('ang'); await pick('section', [3, -18.1]); await pick('section', [5.5, -19]); await pick('section', [6, -30]); await settle();
  ok('An angle is measured between lines the cut makes (CB-73)', await dims() === '90°', await dims() + ' ' + await toast());

  // the holes' top edges bevelled: a corner of the bevel is one no reference is sure of, and is refused
  { const d = JSON.parse(readFileSync(new URL('../../demos/lens-mount-plate.jekcad', import.meta.url), 'utf8'));
    d.features.push(Object.assign(newFeature(newDoc(), 'chamfer', { edges: [['h1.m3', -17], ['h1.m8', 17]].map(([n, y]) => ({ kind: 'edge', part: 'ex1', faces: ['ex1.end', n], pt: [-34, y, 8], type: 'circle' })), distance: '0.5 mm' }), { id: 'ch' })); await load(d); }
  const made = await J(() => window.JEKcad.app.result.features.every(f => f.ok));
  await newDraw(); await tool('section'); await pick('top', [-30, 0]); await drawn(); await quiet(); await tool('dim');
  await pick('section', [8, -21.5]); r = [made, await J(() => !!window.JEKcad.dr.pick), await toast()];
  await quiet(); await pick('section', [3.6, -21]); r.push(await J(() => (window.JEKcad.dr.pick || {}).at));
  ok('A corner the cut makes on a hole’s bevel is refused, and says so; the hole’s own is taken (CB-73)', r[0] && !r[1] && /made by the cut/.test(r[2]) && r[3] === 'cut', JSON.stringify(r));

  /* ---------- the title block, tolerances, undo ---------- */
  await load(roundedPlate()); await newDraw();
  await q.click('#drw-title'); await q.keyboard.type('Lens mount'); await q.click('#drw-by'); await wait(500); await q.keyboard.type('JK mild steel'); await q.keyboard.press('Tab'); await wait(500); await q.keyboard.type('Steel dd');
  r = await J(() => ({ on: document.activeElement.id, tool: window.JEKcad.dr.tool }));
  await click(await pt('top', [30, 33])); await settle();
  r.title = await J(() => window.JEKcad.app.drw.title);
  r.shown = await J(() => ['title', 'by', 'material'].map(k => document.getElementById('drw-' + k).value).join('|'));
  ok('The title block is filled in box after box, by the mouse and by Tab, and nothing typed is lost (CB-72)', r.on === 'drw-material' && r.tool === 'select' && r.title.title === 'Lens mount' && r.title.by === 'JK mild steel' && r.title.material === 'Steel dd' && r.shown === 'Lens mount|JK mild steel|Steel dd', JSON.stringify(r));
  // a button pressed straight after typing still does what it says
  await q.fill('#drw-note', 'Deburr'); await q.click('#drwSheetAdd', { delay: 250 }); await drawn();
  r = await J(() => [window.JEKcad.app.drw.sheets.length, window.JEKcad.app.drw.title.note]);
  ok('… and the button pressed next is not lost either (CB-72)', r[0] === 2 && r[1] === 'Deburr', r.join());
  await q.selectOption('#drw-at', '0'); await drawn();

  await tool('dim'); await pick('top', [40 + 4 * Math.SQRT1_2, 20 + 4 * Math.SQRT1_2]); await settle(); await tool('select');
  await q.click('#drwDims .cad-irow .nm'); await wait(200);
  await q.click('#drw-suf'); await q.keyboard.type('THRU'); await q.keyboard.press('Enter'); await settle(); r = [await dims()];
  await q.click('#drw-tolp'); await q.keyboard.type('0.1'); await click(await pt('top', [30, 33])); await settle(); r.push(await dims());
  await q.click('#drwDims .cad-irow .nm'); await wait(200); const steps = await J(() => window.JEKcad.app.history.length);
  await q.click('#drw-suf'); await q.keyboard.press('Enter'); await q.click('#drwTolApply'); await settle(); r.push(await J(() => window.JEKcad.app.history.length) - steps);
  await q.selectOption('#drw-tolk', ''); await settle(); r.push(await dims());
  ok('After it is taken on Return, a tolerance on leaving its box, and a value under None makes it ±; None takes it off (CB-78)', r[0] === 'Ø8 THRU' && r[1] === 'Ø8 ±0.1 THRU' && r[2] === 0 && r[3] === 'Ø8 THRU', JSON.stringify(r));

  // zoomed in, with a tool on: Undo and Redo leave both
  { const p = await pt('top', [15, 25]); await q.mouse.move(p[0], p[1]); for (let i = 0; i < 4; i++) { await q.mouse.wheel(0, -200); await wait(60); } }
  await tool('dim');
  const cam = () => J(() => { const K = window.JEKcad; return [K.dr.cam.z, K.dr.cam.x, K.dr.cam.y].map(v => +v.toFixed(3)).join() + ' ' + K.dr.tool; }), c0 = await cam();
  await q.keyboard.press('Control+z'); await settle(); const c1 = await cam(); await q.keyboard.press('Control+y'); await settle();
  ok('Undo and Redo keep a drawing’s zoom and its tool (CB-80)', c1 === c0 && await cam() === c0 && /dim$/.test(c0), [c0, c1, await cam()].join(' | '));
  await tool('select'); await tool('fit');

  /* ---------- notes, file names ---------- */
  await tool('note'); await pick('top', [30, 47]);
  const box = await J(() => { const d = document.getElementById('noteDialog'); return !!d && d.open && document.activeElement.id; });
  if (box) { await q.keyboard.type('Anodise black'); await q.keyboard.press('Enter'); await q.keyboard.type('All edges 0.5'); await shot(q, 'drawing-note'); await q.click('#noteOk'); } await settle();
  r = await J(() => window.JEKcad.app.drw.notes.map(n => n.text));
  if (box) { await q.click('#drwNotes .nm'); await wait(400); await q.dblclick('#drwNotes .nm'); await wait(150); await q.keyboard.type(' max'); await q.keyboard.press('Control+Enter'); await settle(); }
  const n2 = await J(() => window.JEKcad.app.drw.notes.map(n => n.text));
  if (box) { await q.dblclick('#drwNotes .nm'); await wait(150); await q.keyboard.type('zzz'); await q.keyboard.press('Escape'); await settle(); }
  const n3 = await J(() => window.JEKcad.app.drw.notes.map(n => n.text));
  ok('A note is typed in the page’s own box, Return for a new line, and changed in it (CB-82)', box === 'noteText' && r[0] === 'Anodise black\nAll edges 0.5' && n2[0] === 'Anodise black\nAll edges 0.5 max' && n3[0] === n2[0] && !asked.length, JSON.stringify([box, r, n2, n3, asked]));

  await tool('select');
  const file = async k => { const [dl] = await Promise.all([q.waitForEvent('download', { timeout: 20000 }).catch(() => null), q.click('[data-drw="' + k + '"]')]); return dl; };
  const f1 = await file('pdf'), f2 = await file('dxf');
  await q.fill('#drw-title', ''); await q.keyboard.press('Tab'); await settle();
  const f3 = await file('pdf');
  r = [f1, f2, f3].map(d => d && d.suggestedFilename());
  ok('A drawing’s files are named by its title, or by the document and the drawing (CB-81)', r.join() === 'Lens mount.pdf,Lens mount.dxf,Mount - Drawing 1.pdf', r.join());
  // the circles in both files: no straight step of the Ø8 rim turns as much as a 32nd of a circle does
  const pdf = f1 ? readFileSync(await f1.path(), 'latin1') : '', dxf = f2 ? readFileSync(await f2.path(), 'utf8') : '';
  const longest = Math.max(0, ...pdf.split('\n').filter(l => (l.match(/ l/g) || []).length > 20).map(l => (l.match(/ l/g) || []).length)), scale = await J(() => window.JEKcad.dr.drawn.layout.s);
  const per = 2 * Math.PI * 4 * scale, steps8 = Math.max(...pdf.split('\n').filter(l => / m /.test(l) && / l S$/.test(l)).map(l => { const n = l.match(/-?[\d.]+(?= )/g).map(Number); let len = 0; for (let i = 2; i + 1 < n.length; i += 2) len += Math.hypot(n[i] - n[i - 2], n[i + 1] - n[i - 1]); return near(len, per, per * 0.01) ? n.length / 2 - 1 : 0; }));
  ok('Circles are smooth on the sheet, in the PDF and in the DXF (CB-76)', longest >= 96 && steps8 >= 96 && (dxf.match(/\nLINE\n/g) || dxf.match(/LINE/g) || []).length > 96 * 6, JSON.stringify([longest, steps8, (dxf.match(/LINE/g) || []).length]));
  await shot(q, 'drawing-sheet');

  /* ---------- undo from another tab ---------- */
  await tool('overall'); await settle();
  await q.locator('#tabBar [data-kind="studio"]').first().click(); await settle(); await quiet();
  await q.keyboard.press('Control+z'); await settle(); r = [await toast()]; await quiet();
  await q.keyboard.press('Control+Shift+z'); await settle(); r.push(await toast());
  ok('Undo and Redo of a step on another tab say what it was, and where (CB-106)', /^Undid: a change to the dimensions of “Drawing 1”/.test(r[0]) && /^Redid: a change to the dimensions of “Drawing 1”/.test(r[1]), JSON.stringify(r));

  /* ---------- an assembly: its names, its rows, its mates ---------- */
  await load(block(40, 40, 10));
  const s1 = await J(() => window.JEKcad.file().tabs[0].id), s2 = await J(() => window.JEKcad.addTab('studio')); await settle();
  { const d = newDoc(), s = circleSketch(d, [5, 5], 5); s.hide = true; d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[5, 5]], depth: '20', op: 'new' })); await J(t => { const K = window.JEKcad, e = JSON.parse(t); K.checkpoint(); K.app.doc.features.push(...e.features); K.changed(); }, JSON.stringify(d)); await settle(); }
  const name = (n, m) => J(([a, c]) => { const K = window.JEKcad, D = K.app.doc, id = K.app.result.parts[0].id; K.checkpoint(); D.parts[id] = Object.assign({}, D.parts[id], { name: a, material: c }); K.changed(); return id; }, [n, m]);
  await q.click('.cad-matbtn'); const mat = await J(() => [...document.querySelectorAll('.cad-matlist [role="option"]')].map(o => o.dataset.material).find(v => v)); await q.keyboard.press('Escape');
  const p2 = await name('Pin', mat); await settle();
  await J(s => window.JEKcad.switchTab(s), s1); await settle(); const p1 = await name('Block', mat); await settle();
  await J(() => window.JEKcad.addTab('assembly')); await settle();
  for (const a of [[s1, p1], [s2, p2], [s2, p2]]) { await J(x => window.JEKcad.addInstance(...x), a); await settle(); }
  const names = () => J(() => [[...document.querySelectorAll('#instList .nm')], [...document.querySelectorAll('#bomTable tbody td:nth-child(2)')]].map(l => l.map(x => x.textContent.replace(' (fixed)', '')).join()));
  r = await names();
  await J(([t, id]) => { const K = window.JEKcad; K.checkpoint(); K.file().tabs.find(x => x.id === t).parts[id].name = 'Block'; K.changed(); }, [s2, p2]); await settle();
  const twin = await names();
  await q.keyboard.press('Control+z'); await settle();
  ok('A part’s Part Studio is named after it only where two are called the same (CB-87)', r[0] === 'Block,Pin,Pin' && r[1] === 'Block,Pin' && twin[1] === 'Block (Part Studio 1),Block (Part Studio 2)' && /^Block \(Part Studio 1\),Block \(Part Studio 2\),/.test(twin[0]), JSON.stringify([r, twin]));

  r = await J(() => { const h = [...document.querySelectorAll('#bomTable th')].map(x => x.textContent), tr = document.querySelector('#bomTable tbody tr:nth-child(2)'); return [h[4], tr.title, tr.lastChild.textContent]; });
  ok('The bill of materials says that its mass is the total, and what each weighs (CB-92)', r[0] === 'Total mass' && parseFloat(r[1]) > 0 && near(parseFloat(r[2]), 2 * parseFloat(r[1]), 0.01) && /each/.test(r[1]), JSON.stringify(r));

  // the pin, and a mate's flip, lit when they are on
  const lit = sel => J(s => document.querySelector(s).classList.contains('lit'), sel);
  await q.mouse.move(over.x + 500, over.y + 20); await wait(100);
  const opac = sel => J(s => getComputedStyle(document.querySelector(s)).opacity, sel);
  r = [await opac('#instList li:nth-child(1) [data-icon="pin"]'), await opac('#instList li:nth-child(2) [data-icon="pin"]'), await lit('#instList li:nth-child(1) [data-icon="pin"]')];
  ok('The pin is lit on a part that is fixed, and not on one that is free (CB-113)', r[0] === '1' && r[1] === '0' && r[2], JSON.stringify(r));

  // its own menu: on a row, on the bill's row, on the part in the view
  await J(() => { window.__menus = []; document.addEventListener('contextmenu', e => window.__menus.push(e.defaultPrevented)); });
  const menu = () => J(() => [...document.querySelectorAll('.cad-tabmenu button')].map(x => x.textContent).join());
  await J(() => window.JEKcad.viewFrom('iso')); await wait(600);
  const at = async w => { over = await q.locator('#over').boundingBox(); const c = await J(async w2 => { for (let i = 0; i < 200 && window.JEKcad.view.anim; i++) await new Promise(r => setTimeout(r, 10)); return window.JEKcad.project(w2); }, w); return [over.x + c[0], over.y + c[1]]; };
  const mid = i => J(k => { const bb = window.JEKcad.app.result.parts[k].bbox; return [(bb[0][0] + bb[1][0]) / 2, (bb[0][1] + bb[1][1]) / 2, bb[1][2]]; }, i);
  await q.click('#instList li:nth-child(2) .nm', { button: 'right' }); await wait(100); r = [await menu()]; await q.keyboard.press('Escape');
  await q.click('#bomTable tbody tr:nth-child(1) td:nth-child(2)', { button: 'right' }); await wait(100); r.push(await menu()); await q.keyboard.press('Escape');
  await q.click('#bomTable tbody tr:nth-child(2) td:nth-child(2)', { button: 'right' }); await wait(100); r.push(await menu()); await q.keyboard.press('Escape');
  await click(await at(await mid(1)), { button: 'right' }); r.push(await menu()); await shot(q, 'assembly-menu');
  if (r[3]) { await q.click('.cad-tabmenu button:has-text("Hide")'); await settle(); }
  const st = await J(() => ({ hid: window.JEKcad.app.asm.instances.map(I => !!I.hidden).join(), all: window.__menus.every(x => x), n: window.__menus.length }));
  ok('A part has a menu of the program’s own on its row, on the bill’s row and in the view, and the browser’s stays away (CB-90)', r[0] === 'Rename…,Fix it where it is,Hide,Delete' && r[1] === 'Rename…,Let it move,Hide,Delete' && r[2] === 'Select all 2,Hide all 2' && r[3] === r[0] && st.hid === 'false,true,false' && st.all && st.n === 4, JSON.stringify([r, st]));
  if (/true/.test(st.hid)) { await q.keyboard.press('Control+z'); await settle(); }

  // the place of a part says of which point
  await q.click('#instList li:nth-child(2) .nm'); await wait(200);
  r = await J(() => document.getElementById('asmSide').textContent);
  ok('A part’s place says which point of it the figures are of (CB-93)', /Place of Pin/.test(r) && /origin of its own Part Studio/.test(r), r.slice(-300));
  await q.keyboard.press('Escape');

  // a slider: the pin's end face onto the block's top, seen before Mate is pressed, with the way it slides
  // (the second pin, clear of the panel)
  const pz = i => J(k => window.JEKcad.app.result.parts[k].bbox.map(v => v.map(x => +x.toFixed(3))), i), kept = () => J(() => JSON.stringify(window.JEKcad.app.asm.instances.map(I => I.p)));
  const was = await pz(2), doc0 = await kept(), hist = await J(() => window.JEKcad.app.history.length);
  await q.click('[data-asm="slider"]'); await q.waitForSelector('#matePanel');
  await click(await at(await mid(2))); await click(await at([8, 30, 10]));
  const look = await pz(2), axis = await J(() => (window.JEKcad.mateAxis ? window.JEKcad.mateAxis() : null)), says = await J(() => document.querySelector('#matePanel .cad-fstatus').textContent);
  await shot(q, 'assembly-slider');
  // the figures of the two faces are of the parts as they are shown
  await q.waitForFunction(() => window.JEKcad.app.sel.length === 2 && !document.getElementById('measure').hidden, null, { timeout: 5000 }).catch(() => {}); await wait(300);
  r = await J(() => document.getElementById('measure').textContent);
  ok('With a mate looked at, what is measured is what is shown: one face over the other, as far off as the part is drawn (a slider may stand anywhere along its line) (CB-186)', /dX0 mm/.test(r) && /dY0 mm/.test(r) && look.some(c => near(Math.abs(c[2] - 10), parseFloat((/^Parallel distance([\d.]+)/.exec(r) || [])[1]), 2e-3)), JSON.stringify([look, r.slice(0, 300)]));
  await q.click('#mateFlip'); await wait(200); const flipped = await pz(2);
  await q.click('#mateFlip'); await wait(200);
  const still = await kept() === doc0 && await J(() => window.JEKcad.app.history.length) === hist;
  await q.click('#mateCancel'); await wait(200); const gone = await pz(2);
  ok('With both faces chosen the part is shown where the mate puts it, and Flip turned, before Mate is pressed; Cancel puts it back (CB-89)', JSON.stringify(look) !== JSON.stringify(was) && near((look[0][0] + look[1][0]) / 2, 20, 1e-2) && near((look[0][1] + look[1][1]) / 2, 20, 1e-2) && JSON.stringify(flipped) !== JSON.stringify(look) && still && JSON.stringify(gone) === JSON.stringify(was), JSON.stringify([was, look, flipped, gone, still]));
  ok('A slider shows the line it slides along, and says from where its distances are (CB-89)', axis && axis.slides && axis.plus[1] < axis.o[1] - 40 && axis.minus[1] > axis.o[1] + 40 && near(axis.plus[0], axis.o[0], 1) && /second one chosen/.test(says), JSON.stringify([axis, says]));
  await q.click('[data-asm="slider"]'); await q.waitForSelector('#matePanel');
  await click(await at(await mid(2))); await click(await at([8, 30, 10])); await q.click('#mateOk'); await settle();
  ok('… and Mate leaves it where it was shown (CB-89)', JSON.stringify(await pz(2)) === JSON.stringify(look), JSON.stringify([look, await pz(2)]));
  await q.mouse.move(over.x + 500, over.y + 20); await wait(100);
  r = await J(() => [...document.querySelectorAll('#mateList li .cad-eye')].map(x => x.dataset.icon + ':' + x.title.split(':')[0]).join());
  ok('A mate’s Suppress has a sign of its own, not the eye that hides a part (CB-193)', /suppress:Suppress/.test(r) && !/eye/.test(r), r);
  const flip = '#mateList li [data-icon="flip"]'; r = [await opac(flip)];
  await q.hover('#mateList li'); await q.click(flip); await settle(); await q.mouse.move(over.x + 500, over.y + 20); await wait(150);
  r.push(await opac(flip), await J(s => document.querySelector(s).getAttribute('aria-pressed'), flip), await J(() => !!window.JEKcad.app.asm.mates[0].flip));
  ok('A mate’s flip is lit when it is flipped, and not when it is not (CB-91)', r.join() === '0,1,true,true', r.join());

  // parts that run into each other: the row is read to its end, the volume too
  await J(() => { const K = window.JEKcad, A = K.app.asm; K.checkpoint(); A.mates = []; A.instances[1].p = [15, 15, 5]; A.instances[2].p = [15, 15, -5]; A.instances[1].name = 'Locating pin, long, at the left'; A.instances[2].name = 'Locating pin, long, at the right'; K.changed(); }); await settle();
  await q.click('[data-asm="clash"]'); await q.waitForSelector('#clashList li', { timeout: 15000 }).catch(() => {}); await wait(200);
  await shot(q, 'assembly-clash');
  r = await J(() => [...document.querySelectorAll('#clashList li')].map(l => { const e = l.querySelector('.nm'); return [e.scrollWidth <= e.clientWidth + 1, /mm³ shared$/.test(l.title)]; }));
  ok('Interference lists each pair with its volume in sight (CB-88)', r.length === 3 && r.every(x => x[0] && x[1]), JSON.stringify(r));

  // a balloon on a part in the isometric view of a drawing of it
  await J(() => { const K = window.JEKcad, A = K.app.asm; K.checkpoint(); A.instances[1].p = [15, 15, 10]; A.instances[2].p = [55, 15, 0]; K.changed(); }); await settle();
  await newDraw(); await tool('balloon'); await quiet();
  const iso = w => J(w2 => { const v = window.JEKcad.dr.drawn.layout.views.find(x => x.dir === 'iso'), dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2]; return [dot(w2, v.F.x), dot(w2, v.F.up)]; }, w);
  await pick('iso', await iso([0, 0, 10])); await drawn(); r = [await J(() => window.JEKcad.app.drw.balloons.length)];
  // (a pin has no corners: by the rim of its end)
  await pick('iso', await iso([65, 20, 20])); await drawn(); r.push(await J(() => window.JEKcad.app.drw.balloons.length), await J(() => Object.values(window.JEKcad.dr.balloonNo).join()));
  await tool('select'); await shot(q, 'drawing-assembly');
  ok('A balloon takes a corner, or a round edge, in the isometric view (CB-77)', r.join() === '1,2,1,2', JSON.stringify([r, await toast()]));
  ok('Drawings and assemblies: no errors on the page, and none of the browser’s own boxes', !qe.length && !asked.length, JSON.stringify([qe, asked]));
  await q.close();
}
