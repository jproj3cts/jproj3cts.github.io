import { newDoc, newFeature } from '../src/core/doc.js';
import { pointsSketch, rectSketch } from './node/helpers.mjs';
/* Optics mounts in the Hole's dialog: Optic bore chosen, its own settings shown and the rest hidden; the optic changed
   and the retaining ring's thread following it; set screws chosen; a cage layout starting the hole at the rods' Ø6;
   a clearance hole offering screws alone. Called by browser.mjs with its own browser, base address and ok. */
export async function checkOptics(b, base, ok) {
  const q = await b.newPage({ viewport: { width: 1400, height: 880 } }), qe = [];
  q.on('pageerror', e => qe.push(e.message));
  await q.goto(base + '/jek/tools/jekcad.html?test');
  await q.waitForFunction(() => window.JEKcad && window.JEKcad.view.ready && window.JEKcad.app.regenCount > 0, null, { timeout: 60000 });
  const J = (f, a) => q.evaluate(f, a), wait = ms => q.waitForTimeout(ms);
  const settle = async () => { await wait(300); await q.waitForFunction(() => window.JEKcad.regenIdle() && !window.JEKcad.app.busy, null, { timeout: 60000 }).catch(() => {}); await wait(150); };
  const d = newDoc(), s = rectSketch(d, 60, 60), ps = pointsSketch(d, [[30, 30]]);
  d.features.push(s, newFeature(d, 'extrude', { sketch: s.id, regions: [[1, 1]], depth: '15' }), ps, newFeature(d, 'hole', { sketch: ps.id, flip: true }));
  await J(t => window.JEKcad.load(JSON.parse(t)), JSON.stringify(d)); await settle();
  await J(() => window.JEKcad.editFeature(3)); await q.waitForSelector('#fd-kind'); await settle();
  const shown = () => J(() => ['optic', 'opticDia', 'opticThick', 'lip', 'retain', 'ring', 'ringSpace', 'modelThread', 'clearance', 'setSize', 'setCount', 'dia', 'size', 'layout', 'cage'].filter(k => document.getElementById('fd-' + k)));
  const value = k => J(k2 => (document.getElementById('fd-' + k2) || {}).value, k);
  const v0 = await J(() => window.JEKcad.app.result.parts[0].volume);
  await q.selectOption('#fd-kind', 'optic'); await settle();
  const optic = await shown(), ring1 = await value('ring');
  await q.selectOption('#fd-optic', '2in'); await settle();
  const ring2 = await value('ring'), err2 = await J(() => (document.getElementById('featureStatus') || {}).textContent || '');
  await q.selectOption('#fd-optic', '1in'); await settle();
  await q.selectOption('#fd-retain', 'screws'); await settle();
  const screws = await shown(), setSizes = await J(() => [...document.querySelectorAll('#fd-setSize option')].map(o => o.value));
  await q.click('#featureOk'); await settle();
  const after = await J(() => ({ v: window.JEKcad.app.result.parts[0].volume, threads: window.JEKcad.app.result.parts[0].threads.map(t => t.label), kind: window.JEKcad.doc().features[3].kind }));
  ok('Hole › Optic bore: its settings shown (the diameter hidden), the ring’s thread following the optic (SM1, then SM2 for Ø2″, which the 60 mm block cannot hold), set screws offering screws alone; the bore cut with its screws threaded',
    ['optic', 'opticThick', 'lip', 'retain', 'ring', 'ringSpace', 'modelThread'].every(k => optic.includes(k)) && !optic.includes('dia') && !optic.includes('opticDia') && !optic.includes('setSize')
    && ring1 === 'SM1' && ring2 === 'SM2' && screws.includes('setSize') && screws.includes('clearance') && !screws.includes('ring')
    && setSizes.includes('4-40') && setSizes.includes('8-32') && !setSizes.includes('SM1') && after.kind === 'optic' && after.v < v0 - 5000 && after.threads.filter(t => /4-40/.test(t)).length === 2 && !qe.length,
    JSON.stringify([optic, ring1, ring2, err2, screws, setSizes.length, after, v0, qe]));
  // a cage layout: the hole starts at Ø6 for the rods; a clearance hole lists no optics thread
  await J(() => window.JEKcad.editFeature(3)); await q.waitForSelector('#fd-kind'); await settle();
  await q.selectOption('#fd-kind', 'simple'); await settle();
  await q.selectOption('#fd-layout', 'cage'); await settle();
  const cage = { dia: await value('dia'), cage: await value('cage') };
  await q.selectOption('#fd-kind', 'clear'); await settle();
  const sizes = await J(() => [...document.querySelectorAll('#fd-size option')].map(o => o.value));
  await q.click('#featureOk'); await settle();
  const holes = await J(() => window.JEKcad.app.result.features.slice(-1)[0].info);
  await q.close();
  ok('Hole › Layout: Cage rods start the hole at Ø6 mm on the 30 mm cage; four holes cut; a clearance hole lists the inch screws and no optics thread',
    cage.dia === '6 mm' && cage.cage === '30mm' && holes && holes.holes === 4 && sizes.includes('8-32') && sizes.includes('1/4-20') && !sizes.includes('SM1') && !qe.length, JSON.stringify([cage, holes, sizes.slice(-8), qe]));
}
