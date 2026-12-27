/* An electronic instrument's compact size (core/net-size.js compact, el.compact): an old file opens as it was, the
   setting is kept only when compact, a new one from the palette has it, the body is smaller with its ports apart and
   on its ends, its wires stay on, and nothing it reads or puts out depends on it, switched on or off. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
const E = await engine();
const { elecFit, portList, ELEC, ELEC_KINDS, inputOf, solve } = await import('../../src/engines/elec.js');
const { portWorld } = await import('../../src/engines/fibre.js');
const { NET_SIZE } = await import('../../src/core/net-size.js');
const { slimBench } = await import('../../src/state/slim.js');
const KINDS = ['scope', 'spec', 'lockin', 'sig', 'dc', 'noise', 'servo', 'daq'], SWITCHED = KINDS.slice(0, 6);
const load = (elements, fibres) => { E.EL.loadProject({ format: 'jekray', version: 1, elements, fibres: fibres || [] }); return E.ST.project; };
const mk = o => load([Object.assign({ type: 'elec', name: 'A', x: 0, y: 0 }, o)]).elements[0];

test('the kinds with a compact size are the instruments, the servo and the DAQ', () => {
  assert.deepEqual(Object.keys(ELEC_KINDS).filter(k => (NET_SIZE.elec[k] || {}).compact).sort(), KINDS.slice().sort());
});

test('a file that does not say is full size, and is saved without a word of it', () => {
  for (const kind of KINDS) {
    const el = mk({ kind }), F = elecFit(el), T = NET_SIZE.elec[kind];
    assert.ok(!('compact' in el), kind);
    assert.deepEqual([F.len, F.depth, F.T], [T.L, T.D, T], kind);
    assert.ok(!('compact' in mk({ kind, compact: false })) && !('compact' in mk({ kind, compact: 'yes' })), kind);
  }
});

test('compact is kept by saving, by a share link and by a copy; a part with no such size drops it', () => {
  for (const kind of KINDS) {
    mk({ kind, compact: true });
    const said = JSON.parse(JSON.stringify(E.EL.serialize()));
    assert.equal(said.elements[0].compact, true, kind);
    assert.equal(load(said.elements).elements[0].compact, true, kind);
    E.EL.loadProject(JSON.parse(JSON.stringify(slimBench(E.EL.serialize()))));
    assert.equal(E.ST.project.elements[0].compact, true, kind);
    assert.equal(E.EL.normElement(JSON.parse(JSON.stringify(E.ST.project.elements[0]))).compact, true, kind);
  }
  for (const o of [{ kind: 'amp' }, { kind: 'mixer' }, { type: 'fcomp', kind: 'laser' }, { type: 'mirror' }]) assert.ok(!('compact' in mk(Object.assign({ compact: true }, o))), JSON.stringify(o));
});

test('one from the palette starts compact; any other block says nothing of it', () => {
  for (const kind of Object.keys(ELEC_KINDS)) assert.equal(E.EL.makeElement('elec:' + kind, 0, 0).compact, KINDS.includes(kind) ? true : undefined, kind);
});

test('a compact one is far smaller, centred where it was, its inputs on one end and its outputs on the other, each clear of the next', () => {
  for (const kind of KINDS) {
    const full = elecFit(mk({ kind })), n = portList(mk({ kind })).length, el = mk({ kind, compact: true }), F = elecFit(el), P = portList(el);
    assert.ok(F.len * F.depth < 0.25 * full.len * full.depth && F.len <= 80 && F.depth <= 60, kind);
    assert.equal(P.length, n, kind);
    for (const p of P) { assert.equal(p.x, (p.elec === 'in' ? -1 : 1) * F.len / 2, kind); assert.ok(Math.abs(p.y) < F.depth / 2 - 4, kind); }
    // (an SMA's nut is 6.4 mm across)
    const gap = Math.min(...P.flatMap((p, i) => P.slice(i + 1).map(q => Math.hypot(p.x - q.x, p.y - q.y))));
    assert.ok(gap > (kind === 'lockin' ? 10 : 8), kind + ' ' + gap);
    // what is picked is its body, no more
    assert.ok(ELEC.hit(el, F.len / 2 - 1, 0, 0) && !ELEC.hit(el, F.len / 2 + 5, 0, 0) && !ELEC.hit(el, 0, F.depth / 2 + 5, 0), kind);
  }
});

test('a lock-in’s six ports keep their names and numbers in both sizes', () => {
  const dir = c => portList(mk({ kind: 'lockin', compact: c })).map(p => p.elec);
  assert.deepEqual(ELEC.names(mk({ kind: 'lockin', compact: true })), ['signal', 'ref', 'x', 'y', 'b', 'sine out']);
  assert.deepEqual(dir(true), ['in', 'in', 'out', 'out', 'in', 'out']);
  assert.deepEqual(dir(true), dir(false));
});

/* a generator, supply and noise source into a servo, a DAQ, a lock-in, a scope and an analyser: every signal of it */
const chain = (compact, off) => {
  const at = (kind, id, i, o) => Object.assign({ type: 'elec', kind, id, name: id, x: i * 500, y: 40 * i, angle: 25 * i }, compact ? { compact: true } : {}, off && kind !== 'servo' && kind !== 'daq' ? { off: true } : {}, o);
  const w = (id, a, pa, b, pb) => ({ id, a: [a, pa], b: [b, pb], wire: true, path: [] });
  return load([at('sig', 'G', 0, { f: 1000, amp: 0.7, offset: 0.1 }), at('noise', 'N', 1, { psd: 200 }), at('dc', 'V', 2, { v: 1.3 }), at('servo', 'P', 3, { kp: 2, ki: 0, lock: 'on' }), at('daq', 'D', 4, { bits: 10 }),
    at('lockin', 'L', 5, { harm: 1 }), at('scope', 'O', 6), at('spec', 'S', 7)],
  [w('1', 'G', 0, 'L', 0), w('2', 'G', 1, 'L', 1), w('3', 'V', 0, 'P', 0), w('4', 'P', 2, 'D', 0), w('5', 'L', 2, 'O', 0), w('6', 'D', 1, 'O', 1), w('7', 'N', 0, 'S', 0), w('8', 'N', 0, 'L', 4)]);
};
const heard = () => {
  const R = solve(), out = {};
  for (const [k, S] of R.out) out[k] = JSON.parse(JSON.stringify(S, (q, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v)));
  return { out, warn: [...R.warn].map(([k, v]) => [k, v]), scope: [0, 1].map(j => inputOf(E.ST.project.elements[6], j)).map(S => S && [S.dc, S.tones]) };
};

test('every signal is the same in both sizes, and the wires stay on their ports', () => {
  chain(false); const full = heard(), F0 = E.ST.project.fibres.map(f => [f.id, f.a, f.b]);
  assert.ok(full.out && Object.values(full.out).some(S => S.tones && S.tones.length) && Object.values(full.out).some(S => S.dc > 0.1), 'there is something to compare');
  const P = chain(true);
  assert.deepEqual(heard(), full);
  assert.deepEqual(P.fibres.map(f => [f.id, f.a, f.b]), F0);
  assert.equal(P.fibres.length, 8);
  // (each end stands at its part's port, turned as the part is)
  for (const f of P.fibres) for (const [id, i] of [f.a, f.b]) {
    const el = P.elements.find(e => e.id === id), p = portList(el)[i], q = portWorld(el, i), a = el.angle * Math.PI / 180;
    assert.ok(Math.hypot(q.x - (el.x + p.x * Math.cos(a) - p.y * Math.sin(a)), q.y - (el.y + p.x * Math.sin(a) + p.y * Math.cos(a))) < 1e-9);
  }
});

test('a compact instrument is switched off as a full one is; a servo and a DAQ have no switch in either', () => {
  chain(false, true); const full = heard();
  assert.ok(E.ST.project.elements.filter(e => SWITCHED.includes(e.kind)).every(e => e.off));
  chain(true, true);
  assert.ok(E.ST.project.elements.filter(e => SWITCHED.includes(e.kind)).every(e => e.off && e.compact));
  assert.deepEqual(heard(), full);
  assert.equal(inputOf(E.ST.project.elements[7], 0).psd.every(v => v === 0), true, 'the noise source is silent');
  for (const kind of ['servo', 'daq']) for (const compact of [false, true]) assert.ok(!('off' in mk({ kind, compact, off: true })), kind);
});
