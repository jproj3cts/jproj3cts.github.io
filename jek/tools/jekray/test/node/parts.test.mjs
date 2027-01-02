/* The parts registry: every part makes an element its own norm accepts and leaves alone, every
   picker key reaches a part, and the tables the page derives from the parts are whole. The
   stand-ins for the page are as in engines.test.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../src/core/constants.js';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { PARTS, PART_ORDER, TYPE_LABEL, FREE_PARTS, FREE_GROUPS, PART_BY_KEY, PALETTE_PARTS, PALETTE_GROUPS, pickerRows } = await import('../../src/parts/registry.js');
const { RF } = await import('../../src/parts/rf.js');
const { PART_UI } = await import('../../src/ui/parts/registry.js');
const { makeElement, normElement, loadProject, demoProject } = await import('../../src/state/elements.js');
const { PALETTES, PART_GROUPS } = await import('../../src/ui/experimental.js');

const strip = el => { const o = JSON.parse(JSON.stringify(el)); delete o.id; delete o.name; delete o.sweeps; return o; };
test('every part has a type that matches its key, and the labelled ones are the guide\'s', () => {
  for (const [t, P] of Object.entries(PARTS)) { assert.equal(P.type, t); assert.equal(typeof P.norm, 'function', t + ' has norm'); }
  for (const t of PART_ORDER) { assert.ok(PARTS[t], t); assert.equal(typeof PARTS[t].label, 'string', t + ' has a label'); assert.ok(PARTS[t].guide && PARTS[t].guide.what, t + ' has its guide'); }
  assert.deepEqual(Object.keys(TYPE_LABEL), PART_ORDER);
});
test('every picker key makes an element, and making then normalising again changes nothing', () => {
  demoProject();
  const keys = [...pickerRows(FREE_PARTS).map(r => r[0]), ...PALETTES.fibre.map(r => r[0]), ...pickerRows([RF]).map(r => r[0])];
  assert.ok(keys.length > 50);
  for (const k of keys) {
    const el = makeElement(k, 10, 20);
    assert.ok(el && el.type, k + ' makes an element');
    assert.equal(el.x, 10); assert.equal(el.y, 20);
    const again = normElement(JSON.parse(JSON.stringify(el)));
    assert.deepEqual(strip(again), strip(el), k + ' is stable under norm');
  }
  assert.equal(makeElement('no-such-part', 0, 0), undefined);
});
test('the keys map: lens presets are lenses, the fibre palette is fibre components, the chopper is a part of its own', () => {
  for (const k of ['lens', 'asphere', 'diffractive', 'grinrod', 'cylinder', 'axicon', 'window', 'platesplit']) assert.equal(PART_BY_KEY[k], PARTS.lens);
  for (const k of ['laser', 'coupler', 'splitter', 'combiner', 'led', 'bpd', 'soa', 'pd', 'thru']) assert.equal(PART_BY_KEY[k], PARTS.fcomp);
  assert.equal(makeElement('chopper', 0, 0).type, 'chopper'); assert.equal(PART_BY_KEY.chopper, PARTS.chopper);
  assert.equal(makeElement('elec:chopper', 0, 0).type, 'chopper');          // (the key it had: still made, for a Recent list kept from before)
  assert.equal(makeElement('splitter', 0, 0).kind, 'split'); assert.equal(makeElement('combiner', 0, 0).combine, true);
  assert.equal(makeElement('rf:horn', 0, 0).type, 'source'); assert.ok(makeElement('rf:horn', 0, 0).mmw);
});
test('the palette and rail tables come from the parts and cover each other', () => {
  const picked = new Set(PALETTES.free.map(r => r[0])), grouped = new Set(FREE_GROUPS.flatMap(([, ks]) => ks));
  assert.deepEqual([...picked].sort(), [...grouped].sort());
  assert.deepEqual(PART_GROUPS.free, FREE_GROUPS);
  assert.deepEqual(PALETTES.rf.map(r => r[0]).sort(), RF.groups.flatMap(([, ks]) => ks).sort());
  for (const k of picked) assert.ok(PART_BY_KEY[k], k + ' has a part');
});
test('every palette is built the same way: its rows the parts’ own picker entries, each row in one of its groups, each group’s keys rows', () => {
  for (const pal of Object.keys(PALETTE_PARTS)) {
    const rows = PALETTES[pal], keys = rows.map(r => r[0]), grouped = PALETTE_GROUPS[pal].flatMap(([, ks]) => ks);
    assert.ok(rows.length > 0, pal + ' has parts');
    assert.deepEqual(rows, pickerRows(PALETTE_PARTS[pal]), pal + ': the parts’ entries');
    assert.deepEqual(PART_GROUPS[pal], PALETTE_GROUPS[pal]);
    assert.equal(new Set(keys).size, keys.length, pal + ': no key twice');
    assert.deepEqual([...keys].sort(), [...grouped].sort(), pal + ': every part in a group (none left to Other), every grouped key a part');
    for (const k of keys) assert.ok(makeElement(k, 0, 0), pal + ' ' + k + ' makes a part');
  }
  // the counts as they stand, and the experimental parts in each palette
  assert.deepEqual(Object.fromEntries(Object.keys(PALETTE_PARTS).map(p => [p, PALETTES[p].length])), { free: 62, fibre: 33, elec: 21, rf: 12, pic: 8 });
  assert.ok(PALETTES.pic.every(r => r[3] === 'pic'));
  assert.deepEqual(PALETTES.elec.filter(r => r[3]).map(r => [r[0], r[3]]), [['elec:custom', 'customDC']]);
  // one Lamp entry (the flat one is its Shines setting; its old key still makes one), the modulators a group of their
  // own, and the fibre tip and collimator with the link plane
  const freeKeys = PALETTES.free.map(r => r[0]), groupOf = k => PALETTE_GROUPS.free.find(([, ks]) => ks.includes(k))[0];
  assert.ok(freeKeys.includes('lamp') && !freeKeys.includes('lamp2d'));
  assert.equal(makeElement('lamp2d', 0, 0).lampFlat, true);
  assert.deepEqual(['aom', 'eom', 'chopper'].map(groupOf), ['Modulators', 'Modulators', 'Modulators']);
  assert.deepEqual(['cube', 'platesplit', 'pellicle', 'sampler'].map(groupOf), Array(4).fill('Beam splitters'));
  assert.deepEqual(['waveplate', 'halfwave', 'polariser', 'crystal', 'faraday', 'isolator'].map(groupOf), Array(6).fill('Polarisation'));
  assert.deepEqual(['source', 'pulsed', 'ledchip', 'lamp'].map(groupOf), Array(4).fill('Sources'));
  assert.deepEqual(['link', 'fibre', 'collimator'].map(groupOf), ['Tabs', 'Tabs', 'Tabs']);
  assert.ok(PALETTE_GROUPS.elec.some(([, ks]) => ks.includes('elec:thru')), 'the electrical feedthrough is in a group');
});
test('a stop is seven parts of one type: each named for what it is, and a stop saved before keeps its shape', async () => {
  const { typeLabel } = await import('../../src/state/project.js');
  const want = { stop: ['Iris', 'round'], pinhole: ['Pinhole', 'round'], slit: ['Slit', 'slit'], doubleslit: ['Double slit', 'double'], multislit: ['Multiple slits', 'comb'], knife: ['Knife edge', 'knife'], disc: ['Opaque disc', 'disc'] };
  for (const [k, [name, shape]] of Object.entries(want)) {
    const el = makeElement(k, 0, 0);
    assert.equal(el.type, 'stop'); assert.equal(el.shape, shape); assert.equal(typeLabel(el), name); assert.ok(el.name.startsWith(name), el.name);
  }
  assert.equal(makeElement('pinhole', 0, 0).aperture, 0.05);
  // what a file from before holds, and nothing new put in it
  for (const [, shape] of Object.values(want)) { const o = normElement({ type: 'stop', name: 'Stop 1', shape, aperture: 2 }); assert.equal(o.shape, shape); assert.ok(!('pinhole' in o)); assert.equal(o.name, 'Stop 1'); }
  assert.equal(normElement({ type: 'stop' }).aperture, 5);
  // a pinhole is a round hole: a flag on any other shape is dropped
  assert.ok(!('pinhole' in normElement({ type: 'stop', shape: 'slit', pinhole: true })));
});
test('an unknown type normalises to nothing, a known one to its defaults', () => {
  assert.equal(normElement({ type: 'no-such-type' }), null);
  const m = normElement({ type: 'mirror' });
  assert.equal(m.length, 25); assert.equal(m.reflect, 100); assert.equal(m.R, null);
  assert.equal(normElement({ type: 'mirror', reflect: 150 }).reflect, 100);
});
test('every part has its page side: drawn, picked and edited', () => {
  for (const t of Object.keys(PARTS)) {
    const U = PART_UI[t];
    assert.ok(U, t + ' has a ui/parts module');
    for (const k of ['draw', 'hit', 'panel']) assert.equal(typeof U[k], 'function', t + '.' + k);
    assert.ok(t === 'draw' || Number.isInteger(U.rank), t + ' has a pick rank');
  }
  assert.deepEqual(Object.keys(PART_UI).sort(), Object.keys(PARTS).sort());
});
test('every part in every palette has the plain words it is searched by (what it is for)', async () => {
  const { PART_USES, beginsWord, partWords } = await import('../../src/ui/part-uses.js');
  await import('../../src/engines/elec.js'); await import('../../src/engines/pic.js');
  const keys = Object.keys(PALETTES).flatMap(pal => PALETTES[pal].map(r => r[0]));
  assert.ok(keys.length > 100, keys.length + ' parts');
  for (const k of keys) assert.ok(PART_USES[k] && PART_USES[k].split(' ').length >= 3, k + ' has its uses');
  for (const k of Object.keys(PART_USES)) assert.ok(keys.includes(k), k + ' is a part');
  const find = q => keys.filter(k => q.split(' ').every(w => partWords({ key: k, short: '', long: '' }).includes(w)));
  assert.ok(find('focus').includes('lens')); assert.ok(find('measure power').includes('detector'));
  // (each kind of stop by its own words; what ends a beam is the beam block)
  for (const [q, k] of [['iris', 'stop'], ['diaphragm', 'stop'], ['spatial filter', 'pinhole'], ['young', 'doubleslit'], ['razor blade', 'knife'], ['block', 'disc'], ['obstacle', 'disc'], ['card', 'disc'], ['block', 'block'], ['dump', 'block']]) assert.ok(find(q).includes(k), q + ': ' + k);
  // (“edge” begins a word of the stop's, and is only in the sampler's “wedged”)
  const w = k => partWords({ key: k, short: '', long: '' }); assert.ok(beginsWord(w('stop'), ['edge'])); assert.ok(find('edge').filter(k => !beginsWord(w(k), ['edge'])).includes('sampler'));
  // (by the job, in a newcomer's words)
  assert.ok(find('voltage').includes('waveplate')); assert.ok(find('compare').includes('balanced')); assert.ok(find('clean').includes('stop'));
  assert.ok(find('split').includes('cube')); assert.ok(find('beam splitter').includes('platesplit')); assert.ok(find('window').includes('window')); assert.ok(find('frequency doubling').includes('nlc'));
  // (the part with a slit's boxes, not the mask, which would take a formula for one)
  assert.equal(find('slit')[0], 'slit'); assert.equal(find('double slit')[0], 'doubleslit'); assert.equal(find('knife edge')[0], 'knife'); assert.ok(!find('slit').includes('mask'));
});
const { setParam, getPath } = await import('../../src/state/params.js');
const { serialize, getEl } = await import('../../src/state/elements.js');
/* what of a part differs from the part a file of it opens as (what a file leaves out as it goes without saying, a window's wedge of 0, a grating's order of 1, a list of noughts, is the same part) */
const reopens = (el, back = normElement(JSON.parse(JSON.stringify(el)))) => {
  const out = [], walk = (a, b, at) => { for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) { const x = a ? a[k] : undefined, y = b ? b[k] : undefined; if (!at && k === 'sweeps') continue; if (x && y && typeof x === 'object' && typeof y === 'object') walk(x, y, at + k + '.'); else if (x !== y && !(y === undefined && (x === 0 || k === 'diffOrder' && x === 1 || Array.isArray(x) && x.every(v => v === 0)))) out.push(at + k + ' ' + JSON.stringify(x) + ' opens as ' + JSON.stringify(y)); } };
  walk(JSON.parse(JSON.stringify(el)), JSON.parse(JSON.stringify(back)), '');
  return out;
};
test('a setting put to anything is held at once to what its part\u2019s file would open as: every number of every part of every palette', () => {
  demoProject();
  const bad = [];
  let n = 0;
  for (const P of Object.values(PALETTE_PARTS).flat()) for (const { key } of P.picker) {
    const el = makeElement(key, 3, 4), made = JSON.stringify(el);
    normElement(el); assert.equal(JSON.stringify(el), made, key + ': normalising a part leaves the part itself as it is');
    // its own numbers, and the settings its guide names that a new one has not got
    const paths = new Set(), walk = (o, at) => { for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object') walk(v, at + k + '.'); else if (typeof v === 'number') paths.add(at + k); };
    walk(JSON.parse(made), '');
    for (const k of Object.keys((PARTS[el.type].guide || {}).fields || {})) if (el[k] === undefined && typeof (normElement(Object.assign(JSON.parse(made), { [k]: 3 })) || {})[k] === 'number') paths.add(k);
    for (const p of paths) for (const v of [-1e9, -40, -0.3, 0, 0.5, 30, 1e9]) {
      const e = JSON.parse(made); setParam(e, p, v); n++;
      const d = reopens(e); if (d.length) bad.push(key + ' ' + p + ' = ' + v + ': ' + d.slice(0, 2).join('; '));
    }
  }
  assert.ok(n > 5000, n + ' settings tried');
  assert.deepEqual(bad.slice(0, 20), [], bad.length + ' of ' + n);
});
test('the settings a value moves are put back when it goes back, so a sweep\u2019s step is the same bench whatever came before it', () => {
  demoProject();
  const el = makeElement('mla', 0, 0), L = el.lenslets, R = L.R, t = el.thickness;
  setParam(el, 'lenslets.pitch', 10); assert.ok(L.R > 7 && el.thickness > t, 'as large a cell takes a larger radius and a thicker plate'); assert.equal(el.lenslets, L, 'the lenslets the same object');
  setParam(el, 'lenslets.pitch', 0.3); assert.equal(L.R, R); assert.equal(el.thickness, t);
  // (a radius typed meanwhile is the one kept)
  setParam(el, 'lenslets.pitch', 10); setParam(el, 'lenslets.R', 40); setParam(el, 'lenslets.pitch', 0.3); assert.equal(L.R, 40);
  // (a step of two settings together, whichever is put first)
  const step = (p, r, first) => { for (const [k, v] of first === 'R' ? [['lenslets.R', r], ['lenslets.pitch', p]] : [['lenslets.pitch', p], ['lenslets.R', r]]) setParam(el, k, v); return [L.pitch, L.R, el.thickness].join(); };
  for (const first of ['R', 'pitch']) { step(0.3, 7, first); const a = step(0.4, 7, first); step(10, 7, first); assert.equal(step(0.4, 7, first), a, first + ' first'); }
  // a window's wedge is a window's, not a crystal polariser's
  const w = makeElement('sampler', 0, 0); setParam(w, 'wedge', 0.7); assert.equal(w.wedge, 0.7); setParam(w, 'thickness', 12); setParam(w, 'wedge', -30); assert.equal(w.wedge, -20);
  // (a thinner plate's is less: its faces would cross before 20°)
  setParam(w, 'thickness', 5); assert.ok(Math.abs(w.wedge + Math.atan(9 / 25.4) * 180 / Math.PI) < 1e-9, String(w.wedge));
  const f = makeElement('pellicle', 0, 0); setParam(f, 'film.um', -2); assert.equal(f.film.um, 0.05); assert.equal(normElement({ ...f, film: { n: 1.5, um: 0 } }).film.um, 0.05, 'a membrane is still one, not a sheet of a millimetre\u2019s tenth');
});
test('a bench whose parts were given impossible values opens as it was saved', () => {
  const p = demoProject() || null; assert.ok(p === null || p);
  loadProject({ format: 'jekray', version: 1, name: 'held', fibres: [], elements: ['pellicle', 'sampler', 'wfs', 'mla', 'balanced'].map((k, i) => Object.assign(makeElement(k, 40 * i, 0), { id: 'p' + i })) });
  for (const [id, path, v] of [['p0', 'film.um', 1e9], ['p1', 'wedge', 30], ['p2', 'arr.pitch', -0.3], ['p2', 'arr.gap', 0], ['p3', 'lenslets.pitch', 10], ['p4', 'length', 50], ['p4', 'sep', -5]]) setParam(getEl(id), path, v);
  assert.equal(getPath(getEl('p4'), 'length'), 25); assert.equal(getPath(getEl('p4'), 'sep'), 30);
  const was = JSON.parse(JSON.stringify(serialize())); loadProject(was);
  assert.deepEqual(JSON.parse(JSON.stringify(serialize())).elements, was.elements);
});
