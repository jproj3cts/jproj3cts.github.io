// A sweep's spread for a tolerance study (Sweeps › Tolerance): ± about the setting's value, kept in the bench file
// beside From–To; with none, a study moves it through its From–To range, as every bench saved before had it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
import { seededRng } from '../../../shared/core/numeric.js';

const LM = { rays: true, envelope: false, field: false };
const bench = (sweep, o = {}) => ({ format: 'jekray', version: 1, light: LM, ...o, elements: [
  { type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 633, width: 10, rays: 15 },
  { type: 'lens', id: 'L', name: 'Lens', x: 0, y: 0, angle: 0, diameter: 25, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [4], materials: [{ glass: 'N-BK7' }],
    sweeps: { x: Object.assign({ min: -1, max: 1, freq: 0.25, phase: 0, wave: 'sine' }, sweep) } },
  { type: 'screen', id: 'Sc', name: 'Screen', x: 60, y: 0, angle: 180, length: 20 }] });

test('a sweep keeps its spread through saving and opening; a spread that is not a positive number is dropped', async () => {
  for (const [tol, kept] of [[0.25, 0.25], [3, 3], [0, undefined], [-1, undefined], ['x', undefined], [undefined, undefined]]) {
    const B = await openBench(bench(tol === undefined ? {} : { tol }));
    const saved = B.serialize(), sw = saved.elements.find(e => e.name === 'Lens').sweeps.x;
    assert.equal(sw.tol, kept, 'tol ' + tol);
    const again = await openBench(Object.assign({ format: 'jekray', version: 1 }, saved));
    assert.equal(again.serialize().elements.find(e => e.name === 'Lens').sweeps.x.tol, kept, 'reopened, tol ' + tol);
    assert.deepEqual([sw.min, sw.max], [-1, 1], 'its range as it was');
  }
});

test('Sensitivity (and Monte Carlo, through the same tolSpread) moves a setting through its spread, ± about where it is; with none, through its From–To range as before', async () => {
  await engine();
  const O = await import('../../src/ui/optimise.js');
  const read = async (sweep, at = 0) => {
    const B = await openBench(bench(sweep));
    B.set('Lens', 'x', at);
    const ST = (await engine()).ST, lens = ST.allParts().find(e => e.name === 'Lens'), screen = ST.allParts().find(e => e.name === 'Screen');
    return { lens, screen, spread: O.tolSpread(lens, 'x', at), S: O.sensitivity([[lens, 'x']], screen, 'rms') };
  };
  // none: the range, wherever the setting stands (as benches had it before a sweep kept a spread)
  const old = await read({});
  assert.deepEqual(old.spread, [-1, 1]);
  assert.deepEqual((await read({}, 0.5)).spread, [-1, 1]);
  // ± about the value
  assert.deepEqual((await read({ tol: 0.25 }, 0.5)).spread, [0.25, 0.75]);
  // ±1 about 0 is the old range: the same result to the last digit
  const same = await read({ tol: 1 });
  assert.equal(same.S.rows[0].worst, old.S.rows[0].worst);
  assert.equal(same.S.rows[0].lo, old.S.rows[0].lo);
  assert.equal(same.S.rows[0].hi, old.S.rows[0].hi);
  // a narrower spread moves the spot less, and the study puts the lens back
  const less = await read({ tol: 0.25 });
  assert.ok(less.S.rows[0].worst < 0.6 * old.S.rows[0].worst, less.S.rows[0].worst + ' against ' + old.S.rows[0].worst);
  assert.equal(less.lens.x, 0);
});

test('Monte Carlo samples the original design while edits and saves between frames see the live bench', async t => {
  const B = await openBench(bench({ tol: 0.25 }));
  const { ST, EL, SS } = await engine(), O = await import('../../src/ui/optimise.js');
  const frames = [], owner = ST.project, lens = EL.getEl('L'), screen = EL.getEl('Sc');
  t.mock.method(globalThis, 'requestAnimationFrame', f => frames.push(f));
  const trials = 32, rnd = seededRng(trials);
  // Reference each sampled setting with a separate, forced trace.
  const expected = Array.from({ length: trials }, () => {
    B.set('Lens', 'x', -0.25 + 0.5 * rnd()).trace();
    return SS.screenStats(screen).rms;
  }).sort((a, b) => a - b);
  B.set('Lens', 'x', 0).trace();
  const nominal = SS.screenStats(screen).rms;
  let result;
  O.monteCarlo([[lens, 'x']], screen, 'rms', trials, 'uniform', i => {
    assert.equal(ST.project, owner);
    assert.equal(B.serialize().elements.find(e => e.id === 'L').x, i === 15 ? 0 : 3);
    if (i === 15) {
      assert.equal(SS.screenStats(screen).rms, nominal);
      B.set('Lens', 'x', 3);
    }
  }, (samples, value) => { result = { samples, value }; });
  while (frames.length) frames.shift()();
  assert.deepEqual(result, { samples: expected, value: nominal });
  assert.equal(lens.x, 3);
  assert.equal(O.mcJob, null);
});

test('a queued tolerance batch cannot run on a newly opened bench', async t => {
  await openBench(bench({ tol: 1 }));
  const { EL } = await engine(), O = await import('../../src/ui/optimise.js');
  const frames = [];
  t.mock.method(globalThis, 'requestAnimationFrame', f => frames.push(f));
  O.monteCarlo([[EL.getEl('L'), 'x']], EL.getEl('Sc'), 'rms', 30, 'uniform', () => {}, () => assert.fail('stale study finished'));
  frames.shift()();
  const next = await openBench(bench({}));
  next.set('Lens', 'x', 7);
  frames.shift()();
  assert.equal(O.mcJob, null);
  assert.equal(next.get('Lens', 'x'), 7);
});

test('a failed scan, sensitivity calculation or search restores the live bench and its reading', async t => {
  const B = await openBench(bench({})), { ST, EL, TRACE, SS } = await engine();
  const O = await import('../../src/ui/optimise.js');
  const owner = ST.project, lens = EL.getEl('L'), screen = EL.getEl('Sc');
  // A diameter change also clears the explicit aperture of each surface.
  lens.surfaces[0].semi = 9;
  lens.sweeps.diameter = { min: 22, max: 28 };
  B.trace();
  const original = structuredClone(B.serialize().elements), nominal = SS.screenStats(screen).rms;
  const vars = [[lens, 'diameter']], terms = [{ target: screen, key: 'rms', goal: 'min' }];
  const metric = O.metricByKey('rms'), read = metric.get;
  let calls;
  t.mock.method(metric, 'get', st => {
    if (++calls === 2) throw new Error('interrupted reading');
    return read(st);
  });
  for (const run of [
    () => O.scanSweep(lens, 'diameter', screen, 'rms', 5),
    () => O.sensitivity(vars, screen, 'rms'),
    () => O.optimise(lens, 'diameter', screen, 'rms', 'min'),
    () => O.optimiseMany(vars, terms),
  ]) {
    calls = 0;
    assert.throws(run, /interrupted reading/);
    assert.equal(ST.project, owner);
    assert.deepEqual(B.serialize().elements, original);
    assert.equal(TRACE.lastTraceKey, TRACE.traceKeyNow());
    assert.equal(SS.screenStats(screen).rms, nominal);
  }
});

test('search batches expose only the starting settings, including when stopped early', async () => {
  const B = await openBench(bench({ min: -20, max: 20 })), { EL } = await engine();
  const O = await import('../../src/ui/optimise.js');
  const lens = EL.getEl('L'), screen = EL.getEl('Sc');
  const vars = [[lens, 'x']], terms = [{ target: screen, key: 'rms', goal: 'min' }];
  let stop = false, edits = 0;
  const g = O.optimiseGen(vars, terms, { stop: () => stop, beforeApply: () => { edits++; assert.equal(lens.x, 0); } });
  let best;
  for (let i = 0; i < 30; i++) {
    best = g.next().value.best;
    assert.equal(B.serialize().elements.find(e => e.id === 'L').x, 0);
    assert.equal(edits, 0);
  }
  stop = true;
  let r;
  do r = g.next(); while (!r.done);
  assert.ok(r.value.stopped && r.value.improved);
  assert.equal(r.value.bestMerit, best);
  assert.equal(lens.x, r.value.best[0]);
  assert.equal(edits, 1);
  const kept = lens.x;
  const unchanged = O.optimiseMany([[lens, 'x', { min: kept, max: kept }]], terms, { beforeApply: () => assert.fail('empty edit') });
  assert.equal(unchanged.improved, false);
  assert.equal(lens.x, kept);
  assert.equal(lens.sweeps.x.min, -20);
});

test('a trial with fewer splitter outputs cannot disconnect a fibre on the real bench', async () => {
  const data = bench({});
  data.elements.push(
    { type: 'fcomp', id: 'F', kind: 'split', name: 'Splitter', x: 10, y: 80, ways: 4, sweeps: { ways: { min: 2, max: 4 } } },
    { type: 'fcomp', id: 'D', kind: 'pd', name: 'Receiver', x: 40, y: 80 });
  data.fibres = [{ a: ['F', 4], b: ['D', 0], len: 1, loss: 0 }];
  const B = await openBench(data), { EL } = await engine();
  const O = await import('../../src/ui/optimise.js');
  const before = structuredClone(B.serialize().fibres);
  assert.equal(before.length, 1);
  O.scanSweep(EL.getEl('F'), 'ways', EL.getEl('Sc'), 'rms', 3);
  assert.equal(EL.getEl('F').ways, 4);
  assert.deepEqual(B.serialize().fibres, before);
});
