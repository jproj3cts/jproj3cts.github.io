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

/* every step gives the page its turn: the clock the study reads jumps on at each look */
const slowClock = t => { let now = 0; t.mock.method(performance, 'now', () => (now += 100)); };

test('Monte Carlo samples about the design as it was set, and edits and saves between its slices see the live bench', async t => {
  const B = await openBench(bench({ tol: 0.25 }));
  const { ST, EL, SS } = await engine(), O = await import('../../src/ui/optimise.js');
  const owner = ST.project, lens = EL.getEl('L'), screen = EL.getEl('Sc');
  const trials = 32, rnd = seededRng(trials);
  // Reference each sampled setting with a separate, forced trace.
  const expected = Array.from({ length: trials }, () => {
    B.set('Lens', 'x', -0.25 + 0.5 * rnd()).trace();
    return SS.screenStats(screen).rms;
  }).sort((a, b) => a - b);
  B.set('Lens', 'x', 0).trace();
  const nominal = SS.screenStats(screen).rms;
  slowClock(t);
  const start = () => O.monteCarloGen([[lens, 'x']], screen, 'rms', trials, 'uniform');
  let g = start(), turns = 0, r;
  while (!(r = g.next()).done) {
    turns++;
    assert.equal(ST.project, owner);
    assert.equal(B.serialize().elements.find(e => e.id === 'L').x, 0);
    assert.equal(SS.screenStats(screen).rms, nominal);
    if (turns === 5) lens.name = 'Renamed';                 // (no change to the light: the study goes on, and the name stays)
  }
  assert.equal(turns, trials - 1);
  assert.deepEqual(r.value, { samples: expected, nominal, met: 0, done: trials });
  assert.deepEqual([lens.x, lens.name], [0, 'Renamed']);
  // the setting changed by hand meanwhile: the study ends there, and the change stands
  g = start(); g.next(); g.next();
  B.set('Renamed', 'x', 3);
  r = g.next();
  assert.deepEqual([r.done, r.value, lens.x], [true, null, 3]);
});

test('a queued tolerance batch cannot run on a newly opened bench', async t => {
  await openBench(bench({ tol: 1 }));
  const { EL } = await engine(), O = await import('../../src/ui/optimise.js');
  slowClock(t);
  const queue = [], results = [];
  t.mock.method(globalThis, 'setTimeout', f => { queue.push(f); return 0; });
  O.runStudy(O.monteCarloGen([[EL.getEl('L'), 'x']], EL.getEl('Sc'), 'rms', 30, 'uniform'), 'Tolerance study', 30, r => results.push(r));
  queue.shift()();
  assert.ok(O.studyJob && queue.length === 1, 'at work, its next slice waiting');
  const slice = queue.shift(), next = await openBench(bench({}));
  next.set('Lens', 'x', 7);
  slice();
  assert.equal(O.studyJob, null);
  assert.deepEqual(results, [null]);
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
  lens.sweeps.x.min = lens.sweeps.x.max = kept;
  const unchanged = O.optimiseMany(vars, terms, { beforeApply: () => assert.fail('empty edit') });
  assert.equal(unchanged.improved, false);
  assert.equal(lens.x, kept);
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

test('an end, or a trial, that runs a part into another is said and counted apart', async () => {
  // (a cube from 11 mm behind the lens, which moves 15 mm either way: only the far end meets it)
  const b = bench({ tol: 15 }); b.elements.push({ type: 'cube', id: 'C', name: 'Cube', x: 16, y: 0, angle: 0, size: 10, material: { glass: 'N-BK7' }, coat: null });
  b.elements[1].sweeps.y = { min: -0.1, max: 0.1, freq: 0.25, phase: 0, wave: 'sine' };
  await openBench(b);
  const { EL } = await engine(), O = await import('../../src/ui/optimise.js'), L = EL.getEl('L'), Sc = EL.getEl('Sc');
  const S = O.sensitivity([[L, 'x'], [L, 'y']], Sc, 'rms'), x = S.rows.find(r => r.path === 'x'), y = S.rows.find(r => r.path === 'y');
  assert.equal(x.meetHi, 'Lens and Cube'); assert.equal(x.meetLo, ''); assert.equal(x.dHi, null);
  assert.equal(x.worst, Math.abs(x.dLo)); assert.ok(x.dLo !== null && y.dHi !== null && !y.meetLo && !y.meetHi);
  let r; const g = O.monteCarloGen([[L, 'x']], Sc, 'rms', 60, 'uniform');
  do r = g.next(); while (!r.done);
  // (x from -15 to 15, meeting from about 9 to the end: a fifth of them)
  assert.equal(r.value.samples.length + r.value.met, 60); assert.ok(r.value.met > 4 && r.value.met < 22, r.value.met + ' met');
  assert.equal(L.x, 0);
  // two that stood in one another from the start are as the bench has them
  EL.getEl('C').x = 3;
  assert.equal(O.sensitivity([[L, 'y']], Sc, 'rms').rows[0].meetHi, '');
});

test('a search says why it ended: settled, out of traces, at the end of a range, begun outside one', async () => {
  const b = bench({ min: -8, max: 8 }); b.elements[1].sweeps.y = { min: -1, max: 1, freq: 0.25, phase: 0, wave: 'sine' };
  const O = await import('../../src/ui/optimise.js'), { EL } = await engine();
  const go = async (set, paths, opts) => {
    await openBench(b); const L = EL.getEl('L'); set(L);
    const r = O.optimiseMany(paths.map(p => [L, p]), [{ target: EL.getEl('Sc'), key: 'rms', goal: 'min' }], opts);
    return { r, x: L.x, said: O.optimiseSaid(r, paths.map(p => 'Lens: ' + p)) };
  };
  // (the focus is on the screen with the lens some 10 mm from the middle: past the end of this range, inside the next)
  const end = await go(() => {}, ['x']);
  assert.ok(end.r.settled && Math.abs(Math.abs(end.x) - 8) < 1e-2, 'at ' + end.x);
  assert.match(end.said, /^Better, and settled \(\d+ traces\)\. Lens: x ended at the (low|high) end of its range \(-?8\): the best may lie past it\.$/);
  const inside = await go(L => { Object.assign(L.sweeps.x, { min: -20, max: 20 }); }, ['x']);
  assert.match(inside.said, /^Better, and settled \(\d+ traces\)\.$/);
  // (of several settings together, that it is the best near there and no more)
  const both = await go(L => { Object.assign(L.sweeps.x, { min: -20, max: 20 }); }, ['x', 'y'], { budget: 2000 });
  assert.ok(both.r.settled, both.said); assert.match(both.said, /^Better, and settled \(\d+ traces\)\. That is the best near here: .*elsewhere in their ranges\./);
  const few = await go(L => { Object.assign(L.sweeps.x, { min: -20, max: 20 }); }, ['x', 'y'], { budget: 34 });
  assert.equal(few.r.settled, false); assert.match(few.said, /^Better, but it ran out of traces \(3\d\) before it settled: run it again to go on from here\./);
  const out = await go(L => { Object.assign(L.sweeps.x, { min: 0, max: 1 }); L.x = -9; }, ['x']);
  assert.match(out.said, /Lens: x started at -9, outside its range \(0 to 1\), and only the range is searched\./);
});
