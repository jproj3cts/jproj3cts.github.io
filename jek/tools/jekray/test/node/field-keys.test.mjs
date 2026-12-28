/* The keys the field's answers are filed under (the bench's field, a screen's, the light at a fibre tip) follow the light
   they are worked out from, and nothing else. A bench whose fibre tip takes back the light it sent out and sends it out of
   a second tip through a circulator showed why: the second tip's launches were numbered after the first's, so the first's
   ids, and with them its field's key, changed once the second sent light out, and a beam's parent was its place in the
   whole trace, which other sources' beams moved. The page asks the field worker for a tip's light and traces again once
   it has it; the worker works it out on the spot. With keys that moved, every answer the worker gave was for a different
   bench, the page threw them away, and after five took the worker for broken and worked everything out itself. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();                                       // first: the page's stand-ins, then the modules in order
const TR = await import('../../src/engines/trace.js');
const { popGroupCut, popGroups, popKeyOf, popRun, popSliceCache, popSources, popStepCache } = await import('../../src/engines/beam-tree.js');
const { popDiffraction, popScreenPrep } = await import('../../src/engines/diffraction.js');
const { findCavities } = await import('../../src/engines/cavity.js');
const { getEl, allSources } = await import('../../src/state/elements.js');

/* a fibre laser into a circulator: out of its port 1 to tip A, which faces a mirror 40 mm off and takes its light back,
   and whatever comes back goes on out of port 2 to tip B, which lights a screen of its own */
const bench = (withB = true) => ({
  format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true, scale: 'lin', byPower: false }, accuracy: 'draft',
  elements: [
    { type: 'fcomp', id: 'L', name: 'Laser', x: 0, y: -200, angle: 0, kind: 'laser', nm: 1550, power: 10 },
    { type: 'fcomp', id: 'C', name: 'Circulator', x: 100, y: -200, angle: 0, kind: 'circ' },
    { type: 'fibre', id: 'A', name: 'Tip A', x: 0, y: 0, angle: 0, length: 6, core: 4.4, na: 0.12, coll: 11, popN: 128 },
    { type: 'mirror', id: 'M', name: 'Mirror', x: 40, y: 0, angle: 180, length: 25.4 },
    { type: 'fibre', id: 'B', name: 'Tip B', x: 0, y: 100, angle: 0, length: 6, core: 4.4, na: 0.12, coll: 11, popN: 128 },
    { type: 'screen', id: 'S', name: 'Screen', x: 60, y: 100, angle: 180, length: 20 }],
  fibres: [
    { id: 'f1', a: ['L', 0], b: ['C', 0], len: 1 },
    { id: 'f2', a: ['C', 1], b: ['A', 0], len: 1 },
    ...(withB ? [{ id: 'f3', a: ['C', 2], b: ['B', 0], len: 1 }] : [])],
});
const trace = () => { TR.setLastTraceKey(null); TR.traceScene(); return TR.lastTrace; };

test('a fibre tip\u2019s launches are numbered tip by tip: the first tip\u2019s keep their ids when a second sends light out too', async () => {
  await openBench(bench(true)); trace();
  const ids = allSources().filter(e => e.virtual).map(e => e.id);
  assert.ok(ids.some(id => id.startsWith('B~')), 'tip B sends out the light that came back into A: ' + ids);
  for (const t of ['A', 'B']) {
    const own = ids.filter(id => id.startsWith(t + '~')).map(id => +id.split('~')[1]).sort((a, b) => a - b);
    assert.deepEqual(own, own.map((_, i) => i), 'tip ' + t + '\u2019s launches numbered from 0: ' + own);
  }
});

test('the light arriving at tip A has the same key whether or not tip B sends light out, and the bench\u2019s field key follows only the light', async () => {
  await openBench(bench(false)); trace();
  const k0 = popScreenPrep(getEl('A')).key;
  await openBench(bench(true)); const T = trace();
  assert.ok(allSources().some(e => e.virtual && e.id.startsWith('B~')), 'B lit');
  const k1 = popScreenPrep(getEl('A')).key;
  assert.equal(k1, k0, 'tip A\u2019s key is the light at A alone');
  // (a beam's parent by its place among the beams keyed, not the whole trace's: the same beams after others key alike)
  const srcs = allSources().filter(e => e.virtual && e.id.startsWith('A~'));
  const mine = T.beams.filter(b => srcs.some(e => e.id === b.src));
  const shifted = [{ src: 'other', parent: -1 }, { src: 'other', parent: 0 }].concat(T.beams.map(b => ({ ...b, parent: b.parent >= 0 ? b.parent + 2 : b.parent })));
  assert.equal(popKeyOf(shifted.filter(b => srcs.some(e => e.id === b.src)), srcs, shifted), popKeyOf(mine, srcs, T.beams));
});

/* What a field is kept by (US-150). The bench's field is kept by popKeyOf, a screen's figures by popScreenPrep's key: a
   setting that changes the light and is in neither leaves the old field on show. So every setting of a source, a screen and
   the bench is changed here in turn, on benches of each kind of light, and the light worked out afresh: where it differs,
   its key must too. A setting added later is tried without being named here, its kind of value taken from what it is
   (a word needs its other words in WORDS). */
const lens = { type: 'lens', id: 'l1', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] };
const src = o => ({ type: 'source', id: 's1', name: 'S', x: -100, y: 0, angle: 0, width: 4, wavelength: 632.8, gauss: true, w0: 0.5, popN: 128, popSet: true, raysSet: true, rays: 3, ...o });
const scr = o => ({ type: 'screen', id: 'sc', name: 'T', x: 51, y: 0, angle: 180, length: 12, ...o });
const mirror = (id, x, angle) => ({ type: 'mirror', id, x, y: 0, angle, length: 5, R: 25, reflect: 90, transmit: 10 });
const BENCHES = {
  'a Gaussian beam': [src(), lens, scr()],
  'even light': [src({ gauss: false }), lens, scr()],
  'even light, its edge set': [src({ gauss: false, softAuto: false, soft: 0.1 }), lens, scr()],
  'a cone of even light': [src({ gauss: false, width: 0, divergence: 4 }), lens, scr()],
  'a beam of M² 1.1': [src({ m2: 1.1 }), lens, scr()],
  'a Hermite-Gauss mode': [src({ tem: 'hg', hm: 1, hn: 0 }), lens, scr()],
  'a Laguerre-Gauss mode': [src({ tem: 'lg', lp: 0, ll: 1 }), lens, scr()],
  'a laser line': [src({ cmode: 'line', coh: 5 }), { type: 'cube', id: 'c', x: -50, y: 0, angle: 0 }, lens, scr()],
  'a split laser': [src(), src({ id: 's2', y: 0.2, splitFrom: 's1', splitPhase: 30, splitPath: 1 }), lens, scr()],
  'two lasers': [src(), src({ id: 's2', y: 0.05, wavelength: 700, power: 2 }), lens, scr()],
  'a vector focus': [src(), lens, scr({ vectorFocus: 'on' })],
  'a trap': [src({ w0: 2, wavelength: 1064, power: 500 }), lens, scr({ trap: 'Rb87' })],
};
const WORDS = { popModel: ['auto', '2d'], tem: ['gauss', 'hg', 'lg'], cmode: ['single', 'line', 'broad'], lineshape: ['lorentz', 'gauss'], pshape: ['sech2', 'gauss'], pol: ['unpolarised', 's', 'p', 'linear'], pattern: ['line', 'hex'],
  vectorFocus: ['auto', 'on', 'off'], trap: ['none', 'Rb87'], trapF: ['avg', 'lo', 'hi'], mapScale: ['lin', 'log', 'log60'], body: ['chip', 'none'], splitFrom: [null, 's1'] };
// what a setting is changed to: another of its words, the other way, a number near and one well away
const others = (k, v) => k in WORDS ? WORDS[k].filter(w => w !== v) : k === 'popN' ? [256] : typeof v === 'number' ? [v + 1, v * 1.5 + 0.3] : typeof v === 'boolean' ? [!v]
  : k === 'fibre' ? [{ core: 4, na: 0.12 }] : k === 'lines' ? [[500]] : k === 'R' ? [80] : [];
// a name, and what is only the place of a file's record, are not light
const NOT = new Set(['type', 'id', 'name', 'colour', 'colourAuto', 'locked', 'group', 'bench']);
const near = (a, b) => a === b || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b)));
const same = (a, b) => a.length === b.length && a.every((v, i) => near(v, b[i]));
const thin = (A, n = 97) => { const o = []; for (let i = 0; i < A.length; i += Math.max(1, Math.floor(A.length / n))) o.push(A[i]); return o; };

// (the light itself worked out only where a key says it is the same as before)
async function lightOf(elements, was, more = {}) {
  await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, elements, ...more });
  E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
  const beams = E.TRACE.lastTrace.beams, srcs = popSources(), benchKey = popKeyOf(beams, srcs);
  const el = E.ST.project.elements.find(e => e.id === 'sc'), J = popScreenPrep(el), screenKey = J && J.key;
  for (const C of [popStepCache, popSliceCache]) { C.map.clear(); C.bytes = 0; }     // nothing kept from another setting
  let bench = null, screen = null;
  if (!was || was.benchKey === benchKey) {
    // what is drawn of the bench: every group's light half way along it, added as it is drawn
    bench = [];
    for (const g of popGroups(popRun(beams, srcs).segs)) { const c = popGroupCut(g, 0.5 * g.lead.b.len); bench.push(g.members.length, ...thin(c.I || [])); }
  }
  if (J && (!was || was.screenKey === screenKey)) {
    const D = popDiffraction(el, popRun(beams, J.srcs, { keep: J.keep }), { noStrehl: true });
    screen = [D.fwhm, D.peak, D.power, D.wx, D.wy, D.visibility, D.laser && D.laser.mW, D.tilt, D.dop, D.map.n, D.map.u0, D.map.u1, D.map.v0, D.map.v1, ...thin(D.map.v, 397), ...(D.trap ? [D.trap.fx, D.trap.fz, D.trap.U] : [])].map(v => v ?? 'none');
  }
  return { bench, screen, benchKey, screenKey, elements: JSON.parse(JSON.stringify(E.ST.project.elements)) };
}
for (const [name, elements] of Object.entries(BENCHES)) test('every setting that changes the field changes what it is kept by: ' + name, async () => {
  const was = await lightOf(elements), stale = [];
  assert.ok(was.screen, 'light on the screen');
  // (an evenly lit beam is on its screens alone: the bench draws the Gaussian beams' fields)
  assert.ok(was.bench.length > 20 || elements.every(e => e.type !== 'source' || !e.gauss), 'the bench drawn');
  // (the vector focus is slow to work out, and takes the source as the benches before it do: its screen's settings alone)
  for (const el of was.elements) if (el.type === 'screen' || (el.type === 'source' && name !== 'a vector focus')) for (const k of new Set([...Object.keys(el), 'fibre'])) {
    if (NOT.has(k) || (k === 'fibre' && el.type !== 'source') || (k === 'splitFrom' && el.id === 's1')) continue;
    for (const v of others(k, el[k])) {
      const now = await lightOf(was.elements.map(e => e === el ? { ...e, [k]: v } : e), was), what = `${el.id} ${k} ${JSON.stringify(el[k])} to ${JSON.stringify(v)}`;
      if (now.bench && !same(now.bench, was.bench)) stale.push('the bench: ' + what);
      if (now.screen && !same(now.screen, was.screen)) stale.push('the screen: ' + what);
    }
  }
  assert.deepEqual(stale, []);
});
test('a cavity held on resonance or left as built keeps its field by which', async () => {
  const els = [src({ x: -30, w0: 0.08, z0: 30 }), mirror('m1', -5, 0), mirror('m2', 5.0001, 180), scr({ x: 30 })];
  const was = await lightOf(els), id = findCavities()[0].id;
  const now = await lightOf(els, null, { cavityLock: { [id]: 'built' } });
  assert.ok(!same(now.bench, was.bench), 'the light held in it changes');
  assert.notEqual(now.benchKey, was.benchKey); assert.notEqual(now.screenKey, was.screenKey);
});

/* TB-6: a panel fills in a setting as it opens (a laser's Frequency tuning, ui/elec.js), and it comes last on the page and
   in its place on the worker's bench. The bench the page sends, loaded as the worker loads it, has the page's own keys
   whatever order its settings came in: its field's, with a drive on it seen at its mean, its trace's, its servo's loop's */
test('a bench sent to a worker has the page\u2019s keys there, whatever order its parts\u2019 settings were given in', async () => {
  const { readFileSync } = await import('node:fs'), { loadProject, serialize, setLightMode } = await import('../../src/state/elements.js');
  const { ELEC_IN, solve } = await import('../../src/engines/elec.js'), { shownBeams } = await import('../../src/engines/travel.js'), { loopGive, loopSent, loopTold } = await import('../../src/engines/loop.js');
  loadProject(JSON.parse(readFileSync(new URL('../usersim/files/power-lock.jekray', import.meta.url)))); setLightMode('field');
  for (const id of ['L', 'S', 'E', 'G']) { const e = getEl(id), k = Object.keys(e).filter(q => !/^(id|type|kind)$/.test(q)); for (const q of k.slice(0, k.length >> 1)) { const v = e[q]; delete e[q]; e[q] = v; } }
  getEl('L').fmk = 1;
  const keys = () => { trace(); solve(); return { rest: TR.traceKeyRestNow(), field: popKeyOf(shownBeams(), popSources()), loop: ELEC_IN.loopKey().slice(ELEC_IN.restKey().length) }; };
  const page = keys(), said = loopGive().said, order = Object.keys(getEl('L')).join(), sent = JSON.parse(JSON.stringify({ d: serialize(), loops: loopSent() }));
  assert.ok(page.field.includes('modBw') || page.field.includes('fmk'), 'the bench in its field\u2019s key');
  loadProject(sent.d);
  assert.notEqual(Object.keys(getEl('L')).join(), order, 'the settings in another order there');
  assert.deepEqual(keys(), page);
  assert.equal(loopGive().said, said, 'a sweep\u2019s step\u2019s loop');
  loopTold(null);
});

/* A bench of many beams on the page: its key and its screens' are asked for several times a picture, and each was megabytes
   written out anew where a drive has the light seen at its mean (the Pound-Drever-Hall example's 5000 beams: 65 ms a time,
   the page held up for a second and more as a servo's loop was solved) */
test('the beams are written out for the keys once a trace, and the keys are as they are written afresh', async () => {
  const { readFileSync } = await import('node:fs'), { loadProject } = await import('../../src/state/elements.js'), { shownBeams } = await import('../../src/engines/travel.js');
  const BT = await import('../../src/engines/beam-tree.js'), d = JSON.parse(readFileSync(new URL('../../../demos/pdh-lock.jekray', import.meta.url)));
  d.elements.find(e => e.id === 'servo').lock = 'off'; loadProject(d); TR.setLastTraceKey(null); TR.traceScene();
  const all = () => [popKeyOf(shownBeams(), popSources()), ...E.ST.project.elements.filter(e => e.type === 'screen' || e.type === 'detector').map(e => (popScreenPrep(e) || {}).key)];
  assert.ok(shownBeams().mean && shownBeams() !== TR.lastTrace.beams, 'seen at its drives\u2019 mean');
  const first = all(), n0 = BT.popKeysWritten;
  for (let i = 0; i < 5; i++) assert.deepEqual(all(), first);
  assert.equal(BT.popKeysWritten, n0, 'written out again');
  // (traced afresh: nothing is kept of the last)
  TR.setLastTraceKey(null); TR.traceScene(); assert.ok(all().every((k, i) => k === first[i]), 'the same light has the same keys'); assert.ok(BT.popKeysWritten > n0);
  // and another bench is not taken for it
  getEl('end-mirror').x += 1e-5; TR.setLastTraceKey(null); TR.traceScene(); const now = all(); assert.ok(first.every((k, i) => !k || k !== now[i]));
});
