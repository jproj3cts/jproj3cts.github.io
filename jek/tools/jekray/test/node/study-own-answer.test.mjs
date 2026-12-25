/* A study's readings are each step's own (core/study.js). On the page the field worker works out the light on a
   photodiode, a fibre tip or a receiving horn, a drive's levels and a pulse's spectrum, and the last answer stands
   meanwhile; a scan, a tolerance, the optimiser or a horn's frequency sweep that read that would keep another step's
   figure. Here the page's side runs with a stand-in for the worker: it takes the bench as it was when asked, as the
   real one does, and answers a moment later. Each study is held against the readings worked out one by one. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();
const { hooks } = await import('../../src/core/hooks.js');
const PD = await import('../../src/engines/pd-cavity.js'), EL = await import('../../src/engines/elec.js'), SC = await import('../../src/engines/scatter.js');
const BT = await import('../../src/engines/beam-tree.js'), DF = await import('../../src/engines/diffraction.js'), CL = await import('../../src/engines/scatter-cavity.js');
const LP = await import('../../src/engines/loop.js'), PU = await import('../../src/core/pulses.js');
const O = await import('../../src/ui/optimise.js');
const TR = E.TRACE, by = id => E.ST.project.elements.find(e => e.id === id);
const none = { fieldWorker: hooks.fieldWorker, fwRequest: hooks.fwRequest, scatterAsk: hooks.scatterAsk };
let asks = 0;
const kinds = [];
/* the worker's answer for the bench as it stands when it is asked (worked out now, sent later) */
const work = (kind, a) => {
  const el = a && a.id && by(a.id), J = el && DF.popScreenPrep(el);
  if (kind === 'face') return PD.faceFieldJob(el);
  if (kind === 'detector') return J ? { key: J.key + '|' + el.length + CL.cavLoadKey(), r: PD.detectorField(el, BT.popRun(TR.lastTrace.beams, J.srcs, { keep: J.keep })) } : null;
  if (kind === 'screen') return J ? { key: J.key, D: DF.popDiffraction(el, BT.popRun(TR.lastTrace.beams, J.srcs, { keep: J.keep }), { noStrehl: !!a.noStrehl }) } : { key: null, D: null };
  if (kind === 'strehl') return J ? { key: J.key, I: DF.popStrehlIdeal(el, BT.popRun(TR.lastTrace.beams, J.srcs, { keep: J.keep })) } : { key: null, I: 0 };
  if (kind === 'detlevels') return { mw: EL.detLevels(a.states) };
  if (kind === 'loop') return { R: LP.loopRun() };
  if (kind === 'spm') return PU.fibreSPM(a.F, a.nm, a.len, a.P, a.Pavg, a.gdd, a.sp);
  throw new Error('not asked here: ' + kind);
};
const later = v => new Promise(r => setTimeout(() => r(v), 1));
const page = () => Object.assign(hooks, { fieldWorker: () => true, fwRequest: (kind, slot, args) => { asks++; kinds.push(kind); const on = hooks.fieldWorker; hooks.fieldWorker = () => null; try { return later(work(kind, args)); } finally { hooks.fieldWorker = on; } } });
const alone = () => Object.assign(hooks, none);
const light = m => ({ rays: false, envelope: m === 'gauss', field: m === 'field' });
const open = (els, extra = {}) => openBench({ format: 'jekray', version: 1, light: light('field'), elements: els, ...extra });
const src = (w0, o = {}) => Object.assign({ type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, wavelength: 1550, gauss: true, w0, z0: 100, rays: 1, width: 2 * w0, power: 1 }, o);
const wf = (() => { const a = 2.2, V = 2 * Math.PI * a * 0.12 / 1.55; return 1e-3 * a * (0.65 + 1.619 * V ** -1.5 + 2.879 * V ** -6); })(), wc = 1550e-6 * 11 / (Math.PI * wf);
/* one reading by hand, everything worked out here */
const hand = (el, path, v, t, key) => { alone(); E.PRM.setParam(el, path, v); TR.setLastTraceKey(null); TR.traceScene(); return O.metricRaw(t, key); };
const wait = async g => { let r = g.next(); while (!r.done) { if (r.value && r.value.wait) await r.value.wait; r = g.next(); } return r.value; };
const close = (a, b, what) => assert.ok(a.length === b.length && a.every((v, i) => (v === null ? b[i] === null : Math.abs(v - b[i]) <= 1e-9 * Math.max(...b.map(Math.abs)))), what + ':\n' + a + '\n' + b);

const TIP = { type: 'fibre', id: 'C', name: 'C', x: 0, y: 0, angle: 180, coll: 11, length: 6, sweeps: { y: { min: -1, max: 1 } } };
const BENCHES = {
  'a fibre tip': [() => [src(wc), TIP], 'C', 'y', 'couple'],
  'a photodiode': [() => [src(1), { type: 'detector', id: 'C', name: 'C', x: 0, y: 0, angle: 180, length: 2, sweeps: { y: { min: -0.9, max: 0.9 } } }], 'C', 'y', 'dmw'],
  'a receiving horn': [() => [{ type: 'source', id: 'H', name: 'Horn', x: 0, y: 0, angle: 0, rays: 3, mmw: { kind: 'corrugated', ghz: 150, dbm: 0, a: 7.5, L: 60 } },
    { type: 'detector', id: 'C', name: 'C', x: 50, y: 0, angle: 180, material: 'custom', resp: 0.5, gain: 1e4, mmw: { kind: 'corrugated', a: 7.5, L: 60, rx: 'direct', rv: 1000, nep: 10, vbw: 1 }, sweeps: { y: { min: -5, max: 5 } } }], 'C', 'y', 'dmw'],
};
for (const [what, [els, id, path, key]] of Object.entries(BENCHES)) {
  test(what + ' in the diffracted field: a scan, a tolerance and the optimiser read what the settings read by hand', async () => {
    await open(els());
    const el = by(id), { min, max } = el.sweeps[path], N = 5, vs = Array.from({ length: N }, (_, i) => min + (max - min) * i / (N - 1));
    const want = vs.map(v => hand(el, path, v, el, key));
    assert.ok(Math.max(...want) > 1.2 * Math.min(...want), 'it changes across the range: ' + want);
    const start = min + 0.3 * (max - min), at = hand(el, path, start, el, key);
    page(); TR.setLastTraceKey(null); TR.traceScene(); O.metricRaw(el, key);      // (the page asks for the bench on show too)
    // at once (a script's), and a step at a time, waiting for the worker (the Scan tab's)
    close(O.scanSweep(el, path, el, key, N).map(q => q.raw), want, 'at once');
    const n0 = asks, r = await wait(O.scanGen(el, path, el, key, N, 0));
    close(r.pts.map(q => q.raw), want, 'waiting');
    assert.ok(asks - n0 >= N, 'the steps asked of the worker, not worked out on the page: ' + (asks - n0));
    assert.ok(!r.moved && el[path] === start, 'the setting put back');
    for (const S of [O.sensitivity([[el, path]], el, key), await wait(O.sensitivityGen([[el, path]], el, key, true))])
      close([S.base, S.rows[0].lo, S.rows[0].hi], [at, want[0], want[N - 1]], 'sensitivity');
    const best = Math.max(...want), goal = [{ target: el, key, goal: 'max' }];
    for (const run of [() => O.optimiseMany([[el, path]], goal), () => wait(O.optimiseGen([[el, path]], goal, { wait: true, budget: 45 })), () => { const q = O.optimise(el, path, el, key, 'max'); return { best: [q.best], rawBest: [q.bestValue] }; }]) {
      E.PRM.setParam(el, path, start); page();
      const R = await run();
      assert.ok(R.rawBest[0] >= best * (1 - 1e-9), 'the optimiser finds ' + R.rawBest[0] + ' of ' + best);
      close([R.rawBest[0]], [hand(el, path, R.best[0], el, key)], 'its best, set by hand');
    }
    alone();
  });
}

test('a fibre network fed by a tip in the diffracted field: a photodiode in it is read at each step of a scan', async () => {
  await open([src(wc), TIP, { type: 'fcomp', kind: 'pd', id: 'P', name: 'P', x: 40, y: 0 }], { fibres: [{ id: 'F', a: ['C', 0], b: ['P', 0], length: 1 }] });
  const el = by('C'), P = by('P'), vs = [-1, -0.5, 0, 0.5, 1];
  const read = () => EL.isDet(P) && TR.lastTrace.net ? E.DET.pdNetMw(P) : null;
  const want = vs.map(v => { hand(el, 'y', v, el, 'couple'); return read(); });
  assert.ok(want[2] > 10 * want[0], String(want));
  // (no measure of the tables reads it: the reading is taken as scanGen takes one)
  const M = O.METRICS.find(m => m.key === 'couple'), was = M.getEl;
  M.getEl = read;
  try { page(); close((await wait(O.scanGen(el, 'y', el, 'couple', 5, 0))).pts.map(q => q.raw), want, 'waiting'); close(O.scanSweep(el, 'y', el, 'couple', 5).map(q => q.raw), want, 'at once'); } finally { M.getEl = was; alone(); }
});

test('a receiving horn’s frequency sweep in the diffracted field reads each frequency’s own light', async () => {
  const els = BENCHES['a receiving horn'][0]();
  els[1].x = 400; els[1].mmw.points = 5; els[1].mmw.span = 40;
  await open(els);
  const { rfSweep } = await import('../../src/engines/rf-sweep.js');
  const want = rfSweep(by('C')).s21.slice();
  assert.ok(Math.max(...want) - Math.min(...want) > 0.5, String(want));
  await open(els); by('H').name = 'Horn 1';
  page(); TR.setLastTraceKey(null); TR.traceScene(); E.FF.rfCoupling(by('C'));
  close(rfSweep(by('C')).s21, want, 'the sweep');
  alone();
});

test('a particle’s scattered light: a scan of where it is waits for each place’s own scattering', async () => {
  await open([src(0.05, { x: -20, z0: 20, rays: 0, traceRays: false, power: 100, pol: 's' }), { type: 'particle', id: 'P', name: 'P', x: 0.001, y: 0, angle: 90, trapMat: 'Fused silica', trapR: 150, trapMed: 'vacuum', sweeps: { y: { min: 0, max: 0.06 } } },
    { type: 'detector', id: 'D', name: 'D', x: 0, y: 20, angle: 270, length: 5, diode: true }]);
  const el = by('P'), D = by('D');
  SC.setScatMode('sync');
  const vs = [0, 0.015, 0.03, 0.045, 0.06], want = vs.map(v => hand(el, 'y', v, D, 'dmw'));
  assert.ok(want[0] > 2 * want[4] && want[4] > 0, String(want));
  SC.scatCache.clear(); SC.scatKept.clear(); SC.setScatMode('async');
  let asked = 0;
  page(); hooks.scatterAsk = e => { asked++; const job = SC.scatterPrep(e), S = SC.scatterRun(e, BT.popRun(TR.lastTrace.beams, job.srcs, { keep: job.keep, bare: true }), { trap: false }); return later(null).then(() => { SC.scatStore(job.key, S, null); return true; }); };
  try {
    TR.setLastTraceKey(null); TR.traceScene();
    close((await wait(O.scanGen(el, 'y', D, 'dmw', 5, 0))).pts.map(q => q.raw), want, 'waiting');
    assert.equal(asked, 5, 'each place asked for once');
    SC.scatCache.clear(); SC.scatKept.clear();
    close(O.scanSweep(el, 'y', D, 'dmw', 5).map(q => q.raw), want, 'at once');
  } finally { SC.setScatMode(null); alone(); }
});

test('a pulse’s spectrum through a fibre: a scan of the laser’s power reads each power’s own pulse', async () => {
  const L = src(wc, { width: 1, tau: 200, pshape: 'sech2', rep: 80, power: 100, sweeps: { power: { min: 10, max: 200 } } });
  await openBench({ format: 'jekray', version: 1, light: light('gauss'), fibres: [{ id: 'F', a: ['C', 0], b: ['O', 0], length: 2 }],
    elements: [L, TIP, { type: 'fibre', id: 'O', name: 'O', x: 50, y: 0, angle: 0, coll: 11, length: 6 }, { type: 'screen', id: 'D', name: 'D', x: 90, y: 0, angle: 180, length: 20 }] });
  const el = by('S'), D = by('D'), want = [10, 105, 200].map(v => hand(el, 'power', v, D, 'pdur'));
  assert.ok(want[0] > 0 && Math.abs(want[2] - want[0]) > 0.01 * want[0], String(want));
  page(); PU.spmCache.clear(); PU.spmLast.clear();
  const n0 = asks;
  close((await wait(O.scanGen(el, 'power', D, 'pdur', 3, 0))).pts.map(q => q.raw), want, 'waiting');
  assert.ok(asks > n0, 'asked of the worker');
  PU.spmCache.clear(); PU.spmLast.clear();
  close(O.scanSweep(el, 'power', D, 'pdur', 3).map(q => q.raw), want, 'at once');
  alone();
});

/* A screen's figures were worked out on the page at each step, the field run and the Strehl ratio's ideal, another run as
   long, for a width too: seconds a step at 1024 points, the page held (SP-191) */
test('a screen in the diffracted field: a scan of its width asks the worker for each step\u2019s figures alone, one of its Strehl ratio for the ideal too', async () => {
  await open([src(3, { x: -30, z0: 30, popN: 128, popModel: 'round' }), { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 12, gaps: [3], materials: [{ glass: 'N-BK7' }], surfaces: [{ R: 26 }, { R: null }] },
    { type: 'screen', id: 'C', name: 'C', x: 48, y: 0, angle: 180, length: 5, sweeps: { x: { min: 47.6, max: 48.8 } } }]);
  const el = by('C'), vs = [47.6, 47.9, 48.2, 48.5, 48.8];
  for (const [key, ask] of [['fwhm', ['screen']], ['fw', ['screen']], ['strehl', ['screen', 'strehl']]]) {
    const want = vs.map(v => hand(el, 'x', v, el, key));
    assert.ok(Math.max(...want) > 1.05 * Math.min(...want) && want.every(v => v > 0), key + ' changes across the range: ' + want);
    page(); TR.setLastTraceKey(null); TR.traceScene();
    const live = PD.liveScreens; kinds.length = 0; PD.popScreenCache.clear();
    close((await wait(O.scanGen(el, 'x', el, key, 5, 0))).pts.map(q => q.raw), want, key);
    assert.equal(PD.liveScreens, live, key + ': none worked out on the page');
    assert.deepEqual([...new Set(kinds)].sort(), ask, key); assert.equal(kinds.length, 5 * ask.length);
    alone();
  }
});
