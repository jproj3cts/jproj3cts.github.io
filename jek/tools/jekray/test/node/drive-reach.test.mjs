/* A drive's levels are traced with the light alone that the moving part can change (engines/drive-reach.js). What the
   photodiodes read must be what the whole bench traced at every level gives, to the last bit: benches of every kind of
   driven part, laid out at random so that beams cross, share photodiodes and are steered from one to another, are worked
   out both ways. And which surfaces a ray can meet at all (engines/reach.js), against every one tried. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const { traceScene, setLastTraceKey } = await import('../../src/engines/trace.js');
const { ELEC, elecExtra } = await import('../../src/engines/elec.js');
const { portsOf } = await import('../../src/engines/fibre.js');
const { driveReach, legMeets } = await import('../../src/engines/drive-reach.js');
const { reachAlong, reachIndex } = await import('../../src/engines/reach.js');

let seed = 1;
const rnd = (a, b) => { seed = seed * 48271 % 2147483647; return a + (b - a) * seed / 2147483647; }, pick = L => L[Math.floor(rnd(0, L.length))];
const src = (id, x, y, o) => ({ type: 'source', id, name: id, x, y, angle: 0, wavelength: 633, rays: 5, width: 1, power: 2, ...o });
const det = (id, x, y, o) => ({ type: 'detector', id, name: id, x, y, angle: 180, length: 12, ...o });
const eom = (id, x, y, o) => ({ type: 'eom', id, name: id, x, y, angle: 0, length: 12, emode: 'amplitude', bias: 90, beta: 0, loss: 0, vpi: 5, ...o });
const gen = (id, o) => ({ type: 'elec', kind: 'sig', id, name: id, x: 0, y: 900, wave: 'sine', f: 1000, amp: 1, offset: 0, ...o });
let k = 0;
/* the bench's every photodiode, with the light a drive can change traced alone (or, off, the whole bench always) */
function read(els, wires, fibres, mode, off) {
  const B = { format: 'jekray', version: 1, ghosts: false, maxBounces: 40, light: { rays: mode === 'rays', envelope: mode !== 'rays', field: false, scale: 'lin' }, elements: els };
  const port = (id, name) => { const E = getEl(id), X = elecExtra(E), i = X.findIndex(p => p.name === name); assert.ok(i >= 0, id + ' has ' + name); return portsOf(E).length - X.length + i; };
  loadProject({ ...B, name: 'r' + k++, fibres: [] });
  const w = wires.map(([a, b, name]) => ({ a: [a, 0], b: [b, port(b, name)], wire: true }));
  loadProject({ ...B, name: 'r' + k++, fibres: [...fibres, ...w] });
  Object.assign(driveReach, { off, part: 0, whole: 0, none: 0 });
  setLastTraceKey(null); traceScene();
  try {
    const S = els.filter(e => e.type === 'detector' || e.kind === 'pd').map(e => { const s = ELEC.detSignalFull(getEl(e.id)); return [e.id, s.refused || 0, s.dc, s.tones.map(t => [t.f, t.re, t.im]), Array.from(s.psd)]; });
    return { S: JSON.stringify(S), moves: S.some(s => s[3].some(t => Math.hypot(t[1], t[2]) > 1e-9)), part: driveReach.part, whole: driveReach.whole, none: driveReach.none };
  } finally { driveReach.off = false; }
}
function same(what, els, wires, fibres = [], mode = 'rays') {
  const a = read(els, wires, fibres, mode, true), b = read(els, wires, fibres, mode, false);
  assert.equal(b.S, a.S, what);
  assert.equal(a.part + a.whole + a.none, 0);
  return b;
}
/* channels: a laser, something driven and a photodiode each, apart */
const channels = n => [Array.from({ length: n }, (_, i) => [src('S' + i, 0, 40 * i), eom('M' + i, 80, 40 * i), det('D' + i, 400, 40 * i), gen('G' + i, { f: 1000 * Math.sqrt(i + 1) })]).flat(), Array.from({ length: n }, (_, i) => ['G' + i, 'M' + i, 'mod'])];

test('separate channels: each level traced with its own channel alone, in rays and in beams', () => {
  for (const mode of ['rays', 'beams']) {
    const r = same('channels, ' + mode, ...channels(4), [], mode);
    assert.ok(r.moves && r.part > 20 && r.whole <= 8, JSON.stringify([r.part, r.whole]));
  }
});
test('two lasers on one photodiode: both are traced where one is driven', () => {
  const els = [src('S', 0, 0), src('T', 200, -200, { angle: 90 }), { type: 'splitter', id: 'B', name: 'B', x: 200, y: 0, angle: 45, length: 40, reflect: 50 }, eom('M', 80, 0), det('D', 400, 0), src('U', 0, 300), det('E', 400, 300), gen('G')];
  const r = same('a photodiode shared', els, [['G', 'M', 'mod']]);
  assert.ok(r.moves && r.part > 0);
});
test('a mirror that turns its light from one photodiode to another laser’s', () => {
  const els = [src('S', 0, 0), { type: 'mirror', id: 'M', name: 'M', x: 200, y: 0, angle: 135, length: 25, steer: true, steerK: 1 }, det('D', 200, 200, { angle: -90 }), src('T', 0, 200), det('E', 240, 200), gen('G', { amp: 6 })];
  for (const mode of ['rays', 'beams']) { const r = same('steered, ' + mode, els, [['G', 'M', 'turn']], [], mode); assert.ok(r.whole > 0, 'levels traced whole: ' + r.whole); }
});
test('a laser off at its drive’s mean lights its photodiode all the same', () => {
  const r = same('off at the mean', [src('S', 0, 0, { ext: true, modk: 100 }), det('D', 300, 0), src('T', 0, 100), det('E', 300, 100), gen('G', { offset: -1, amp: 1 })], [['G', 'S', 'mod']]);
  assert.ok(r.moves);
});
test('light through fibres: what feeds a tip goes with what comes out of them', () => {
  const fib = (a, b) => ({ id: a + b, a: [a, a === 'M' ? 1 : 0], b: [b, 0], len: 1, loss: 0, conn: 'splice', ftype: 'smf' });
  const els = [src('S', 0, 0), { type: 'fibre', id: 'I', name: 'I', x: 100, y: 0, angle: 180 }, { type: 'fcomp', kind: 'eom', id: 'M', name: 'M', x: 150, y: 80, angle: 0, emode: 'amplitude', bias: 90, beta: 0, loss: 0, vpi: 5 }, { type: 'fibre', id: 'O', name: 'O', x: 200, y: 0, angle: 0 }, det('D', 260, 0), src('T', 0, 200), eom('N', 80, 200), det('E', 300, 200), gen('G'), gen('H', { f: 1700 })];
  for (const mode of ['rays', 'beams']) { const r = same('fibres, ' + mode, els, [['G', 'M', 'mod'], ['H', 'N', 'mod']], [fib('I', 'M'), fib('M', 'O')], mode); assert.ok(r.part > 0, JSON.stringify([r.part, r.whole])); }
});
test('random benches: every kind of driven part, beams that cross and share photodiodes', () => {
  let part = 0, moves = 0;
  const N = +process.env.REACH_N || 14, from = +process.env.REACH_FROM || 8;
  for (let n = from; n < from + N; n++) {
    seed = 77 + 1009 * n; for (let i = 0; i < 9; i++) rnd(0, 1);
    const els = [], wires = [], C = pick([2, 2, 3]);
    for (let i = 0; i < C; i++) {
      const y = i * pick([12, 30, 60]), kind = pick(['eom', 'aom', 'chopper', 'turn', 'tip', 'piezo', 'laser', 'fm']), wide = rnd(0.5, 8), a = 180 + rnd(-40, 40);
      els.push(src('S' + i, 0, y, { width: wide, angle: rnd(-1.5, 1.5), wavelength: pick([532, 633]), ...(kind === 'laser' ? { ext: true, modk: 60 } : {}), ...(kind === 'fm' ? { ext: true, fmk: 200 } : {}) }));
      const x = rnd(100, 160), G = 'G' + i;
      if (kind === 'eom') els.push(eom('M' + i, x, y)); else if (kind === 'aom') els.push({ type: 'aom', id: 'M' + i, name: 'M' + i, x, y, angle: 0, length: 20 });
      else if (kind === 'chopper') els.push({ type: 'chopper', id: 'M' + i, name: 'M' + i, x, y, angle: 0, length: 30, f: 300 + 100 * i });
      else if (kind === 'turn' || kind === 'tip') els.push({ type: 'mirror', id: 'M' + i, name: 'M' + i, x, y, angle: a, length: 25, steer: true, steerK: rnd(0.2, 2) });
      else if (kind === 'piezo') els.push({ type: 'mirror', id: 'M' + i, name: 'M' + i, x, y, angle: a, length: 25, piezo: true });
      if (kind === 'fm') els.push({ type: 'grating', id: 'R' + i, name: 'R' + i, x, y, angle: rnd(150, 210), length: 30, lines: 600 });
      if (kind !== 'chopper') { els.push(gen(G, { f: 1000 + 370 * i, amp: rnd(0.3, 2) })); wires.push([G, kind === 'laser' || kind === 'fm' ? 'S' + i : 'M' + i, { laser: 'mod', fm: 'fm', aom: 'rf', turn: 'turn', tip: 'tip', piezo: 'piezo' }[kind] || 'mod']); }
      if (rnd(0, 1) < 0.5) els.push({ type: 'splitter', id: 'B' + i, name: 'B' + i, x: rnd(180, 260), y: y + rnd(-5, 5), angle: rnd(20, 70), length: 30, reflect: 50 });
      if (rnd(0, 1) < 0.4) els.push({ type: 'lens', id: 'L' + i, name: 'L' + i, x: rnd(180, 260), y, angle: 0 });
      // (its photodiode down its beam, or where its mirror sends it: the mirror's normal at a, the light back at 2a - 180)
      const back = ['turn', 'tip', 'piezo'].includes(kind) ? 2 * a - 180 : 0, l = back ? rnd(100, 200) : rnd(200, 280), p = back * Math.PI / 180;
      els.push(det('D' + i, x + l * Math.cos(p) + rnd(-2, 2), y + l * Math.sin(p) + rnd(-2, 2), { angle: back + 180, length: pick([5, 12]) }));
      if (rnd(0, 1) < 0.6) els.push(det('E' + i, rnd(-60, 200), y + pick([-60, 80]), { angle: rnd(0, 360) }));
    }
    const t0 = performance.now(), mode = n % 2 ? 'beams' : 'rays', r = same('random bench ' + n + ', ' + mode, els, wires, [], mode);
    part += r.part; moves += r.moves;
    if (process.env.REACH_SAY) console.log('bench', n, mode, r.moves, r.part, r.whole, r.none, (performance.now() - t0).toFixed(0) + ' ms');
  }
  assert.ok(part > N && moves > N / 3, `${part} levels traced in part, ${moves} benches whose light moves`);
});
test('which circles a line comes near: the tree and the plain list give what trying each gives, in order', () => {
  seed = 5;
  for (const n of [0, 1, 20, 49, 300, 2000]) {
    const C = Array.from({ length: n }, (_, i) => [rnd(-1e3, 1e3), rnd(-1e3, 1e3), i % 97 === 50 ? Infinity : pick([0, 1, 20, 200])]), G = reachIndex(C);
    for (let q = 0; q < 60; q++) {
      const a = rnd(0, 2 * Math.PI), l = pick([1, 0.3, 1e-5]), dx = q % 7 ? l * Math.cos(a) : pick([0, 1]), dy = q % 7 ? l * Math.sin(a) : 0, px = rnd(-1200, 1200), py = rnd(-1200, 1200), h = Math.hypot(dx, dy);
      const got = [...reachAlong(G, px, py, dx, dy).out.slice(0, G.count)];
      const must = C.flatMap(([x, y, r], i) => { const s = h ? Math.max(0, ((x - px) * dx + (y - py) * dy) / h) : 0; return !(r < Infinity) || Math.hypot(x - px - (h && s * dx / h), y - py - (h && s * dy / h)) <= r ? [i] : []; });
      assert.ok(must.every(i => got.includes(i)), 'none left out');
      assert.ok(got.every((v, i) => !i || v > got[i - 1]), 'in order, each once');
      if (n === 2000) assert.ok(got.length < n / 2, 'and most not given: ' + got.length);
    }
  }
});
test('a leg of light and a circle: its length, its width at each end', () => {
  const leg = { x: 0, y: 0, dx: 1, dy: 0, L: 100, w0: 1, w1: 1 };
  assert.ok(legMeets(leg, 50, 14, 10) && !legMeets(leg, 50, 16, 10));
  assert.ok(!legMeets(leg, 120, 0, 10) && legMeets(leg, 112, 0, 10) && !legMeets(leg, -20, 0, 10));
  const wide = { ...leg, w1: 5 };                          // 5 mm of light at the start, 25 at the end
  assert.ok(legMeets(wide, 95, 30, 10) && !legMeets(wide, 5, 30, 10));
  assert.ok(legMeets({ ...leg, w1: Infinity }, 5, 900, 1));
});
