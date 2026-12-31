/* What a servo's bench says of itself (engines/loop.js, engines/elec.js): a loop that is not solved is never called
   clipped; a run that ends before the loop has settled says so, and one that has does not. The bench is a Michelson
   interferometer with one mirror on a piezo, held on the side of its fringe at 1.26 V. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { ELEC, solve } = await import('../../src/engines/elec.js');
const { loopOf } = await import('../../src/engines/loop.js');
const { partHeadline } = await import('../../src/ui/optimise.js');

const mirror = (id, name, x, y, angle, o) => Object.assign({ id, type: 'mirror', name, x, y, angle, length: 25.4 }, o);
const wires = [['pd', 0, 'servo', 0], ['dc', 0, 'servo', 1], ['servo', 2, 'm1', 0]].map(([a, i, b, j]) => ({ a: [a, i], b: [b, j], wire: true }));
export const michelson = ({ y = 25, light = 'gauss', servo = {} } = {}) => ({ format: 'jekray', version: 1, name: 't',
  light: { rays: light === 'rays', envelope: light === 'gauss', field: light === 'field' }, fibres: JSON.parse(JSON.stringify(wires)), elements: [
    { id: 's', type: 'source', name: 'Source 1', x: -80, y: 0, angle: 0, wavelength: 633, power: 1, gauss: true, w0: 1, z0: 50, width: 2 },
    { id: 'bs', type: 'cube', name: 'BS', x: 0, y: 0, angle: 0, size: 12.7, mode: 'npbs', reflect: 50 },
    mirror('m1', 'Mirror 1', 25, 0, 180, { piezo: true, piezoK: 20 }), mirror('m2', 'Mirror 2', 0, y, 270),
    { id: 'pd', type: 'detector', name: 'Detector 1', x: 0, y: -40, angle: 90, length: 3.6, gain: 10000 },
    { id: 'servo', type: 'elec', kind: 'servo', name: 'Servo', x: 150, y: -150, angle: 0, ...servo },
    { id: 'dc', type: 'elec', kind: 'dc', name: 'DC', x: -150, y: -150, angle: 0, v: 1.26 }] });
const open = o => { loadProject(michelson(o)); TRACE.setLastTraceKey(null); TRACE.traceScene(); solve(); };
/* all a bench says of its loop: every note, and the rows of the three parts in it */
const says = () => [...solve().warn.values()].flat().concat(ELEC.readout(getEl('servo'))[0].map(r => r.join(': ')),
  ...['m1', 'pd'].map(id => ELEC.moreReadout(getEl(id), null)[0].map(r => r.join(': '))));

test('a loop that is not solved is said to be that, not clipped', () => {
  open({ light: 'rays' });
  assert.ok(loopOf(getEl('servo')).refused);
  const S = says();
  assert.ok(!S.some(t => /clipped/i.test(t)), 'nothing on the bench is clipped: ' + S.filter(t => /clipped/i.test(t)).join(' | '));
  assert.ok(S.some(t => /Mirror 1.*loop is not solved/.test(t)) || S.some(t => /^Note: Its piezo input.*loop is not solved/.test(t)), S.join(' | '));
});

test('a steering mirror driven by a loop that is not solved is refused with it, not left as if undriven', () => {
  const B = michelson({ light: 'rays' });
  Object.assign(B.elements[2], { piezo: false, steer: true, steerK: 0.001 });
  loadProject(B); TRACE.setLastTraceKey(null); TRACE.traceScene();
  assert.ok((solve().warn.get('m1') || []).some(n => /turn input is not worked out/.test(n)), JSON.stringify([...solve().warn]));
});

test('a run that ends before the loop has settled says so; one that has does not', () => {
  // (an integrator holds the error at nothing once it has settled: at the 10 ms a servo is added with it is not there yet)
  for (const [tsim, y, settled] of [[0.01, 25, false], [0.01, 25.0001, false], [0.05, 25, true], [0.05, 25.0001, true]]) {
    open({ y, servo: { tsim } });
    const L = loopOf(getEl('servo')), said = (solve().warn.get('servo') || []).some(n => /^Not settled: .*Raise \u201cLoop solved for\u201d/.test(n));
    assert.equal(Math.abs(L.e) < 1e-3, settled, 'the error at the end, ' + L.e + ' V, at ' + tsim);
    assert.equal(said, !settled, tsim + ' s, from ' + y + ': ' + JSON.stringify(L.notes));
  }
});

/* The page's side, with a stand-in for its worker: it takes the bench as it was when asked, and answers when it is let */
const { hooks } = await import('../../src/core/hooks.js');
const { DRV, opticalJob } = await import('../../src/engines/elec.js');
const { loopRun } = await import('../../src/engines/loop.js');
const { signalOf } = await import('../../src/engines/elec.js');
async function onPage(fn) {
  const was = { fieldWorker: hooks.fieldWorker, fwRequest: hooks.fwRequest, playing: hooks.playing }, jobs = [], HERE = DRV.HERE;
  hooks.fieldWorker = () => true; DRV.HERE = Infinity;           // (the loop alone is asked for: the drives' levels traced here)
  // (a job the page asks for in the place of one not done yet drops it, as the real one does)
  hooks.fwRequest = kind => { assert.equal(kind, 'loop'); while (jobs.length) jobs.shift().done(null);
    hooks.fieldWorker = () => null; let R; try { R = loopRun(); } finally { hooks.fieldWorker = () => true; }
    return new Promise(done => jobs.push({ R, done })); };
  const land = async () => { const j = jobs.shift(); j.done({ R: j.R }); await new Promise(r => setTimeout(r, 0)); };
  try { await fn(jobs, land); } finally { DRV.HERE = HERE; Object.assign(hooks, was); }
}
const at = y => { getEl('m2').y = y; TRACE.setLastTraceKey(null); TRACE.traceScene(); solve(); };
const row = name => (ELEC.readout(getEl('servo'))[0].find(r => r[0] === name) || [])[1];

test('while a sweep plays the servo\u2019s readout keeps its last solved figures, and each solve is let finish', async () => {
  await onPage(async (jobs, land) => {
    loadProject(michelson({ servo: { tsim: 0.05 } })); TRACE.setLastTraceKey(null); at(25);
    assert.equal(loopOf(getEl('servo')), null, 'nothing to show before the first answer');
    await land(); at(25);
    const u0 = loopOf(getEl('servo')).u, says0 = row('Output at the end');
    assert.ok(!loopOf(getEl('servo')).old && row('Loop') === 'Solved in time');
    hooks.playing = () => true;
    // three frames go by while the loop is solved for the first of them
    for (const y of [25.00002, 25.00004, 25.00006]) {
      at(y);
      const L = loopOf(getEl('servo'));
      assert.ok(L && L.old && L.u === u0 && row('Output at the end') === says0, 'the last figures at ' + y);
      assert.match(row('Loop'), /^Updating/);
      assert.equal(signalOf(getEl('servo'), 0).dc, u0, 'its output held where the last answer left it');
      assert.equal(jobs.length, 1);
    }
    await land();
    assert.ok(loopOf(getEl('servo')).u < u0 - 0.5, 'the first frame\u2019s answer is shown, not dropped: ' + loopOf(getEl('servo')).u + ' from ' + u0);
    // a step the sweep comes round to again is there as it is reached
    await land(); at(25.00002);
    assert.ok(!loopOf(getEl('servo')).old && row('Loop') === 'Solved in time');
  });
});

test('figures of a moment before are marked late, every one of them, while the loop is solved again, and only then', async () => {
  // (they stood at full strength for 20 s and more, 'Locked' among them, the one line that says so out of view)
  await onPage(async (jobs, land) => {
    loadProject(michelson({ servo: { tsim: 0.05 } })); TRACE.setLastTraceKey(null); at(25); await land(); at(25);
    const rows = () => ELEC.readout(getEl('servo'))[0], late = r => r[2] === true, says = r => r[0] === 'Loop' || r[0] === 'Note';
    assert.ok(rows().some(r => r[0] === 'Unity gain at') && !rows().some(late), 'as solved: ' + JSON.stringify(rows().filter(late)));
    assert.match(partHeadline(getEl('servo')), /^Holding: error /);
    at(25.00002);
    assert.equal(partHeadline(getEl('servo')), 'The loop is being solved\u2026', 'the line at the top of its panel is not of a moment before');
    assert.match(rows().find(r => r[0] === 'Loop')[1], /^Updating/);
    assert.deepEqual(rows().filter(r => late(r) === says(r)), []);
    await land(); at(25.00002); assert.ok(!rows().some(late));
  });
});

test('a loop that turns out slow is not waited for because the last one was quick', async () => {
  await onPage(async (jobs, land) => {
    loadProject(michelson({ servo: { tsim: 0.05 } })); TRACE.setLastTraceKey(null); at(25); await land(); at(25);
    let reads = 0; const was = hooks.answered; hooks.answered = () => { reads++; };
    try {
      // (asked for at 25.00002, and never answered; the bench is changed on at once)
      at(25.00002); const slow = jobs[0]; at(25.00004); assert.ok(jobs[0] === slow, 'given its time, as the last took under a second');
      await new Promise(r => setTimeout(r, 3200));
      assert.ok(reads > 0, 'the page looks again once it has had it'); at(25.00004);
      assert.ok(jobs.length === 1 && jobs[0] !== slow, 'and the bench as it is now is asked for');
      const u = jobs[0].R.servos.servo.u; await land(); at(25.00004); assert.ok(!loopOf(getEl('servo')).old && loopOf(getEl('servo')).u === u);
    } finally { hooks.answered = was; }
  });
});

/* The mirror scanned moves 100 nm: at 2 x 2 pi / 633 nm of phase a metre the light swings through 0.316 of a fringe with
   the drives at rest. With the loop closed the piezo (20 nm a volt) takes up the 100 nm, 5 V of the servo's output, and
   the detector stays at the 1.26 V it is held at. */
const O = await import('../../src/ui/optimise.js');
test('a scan with the servo\u2019s loop closed holds the setpoint, one with its drives at rest runs over the fringe, and each says which', async () => {
  const B = michelson({ servo: { tsim: 0.05 } });
  B.elements[3].sweeps = { y: { min: 25, max: 25.0001, freq: 0.5, phase: 0, wave: 'sine' } };
  loadProject(B); TRACE.setLastTraceKey(null); TRACE.traceScene();
  const pd = getEl('pd'), S = getEl('servo'), m2 = getEl('m2');
  assert.ok(O.measurable().includes(S), 'the servo can be measured');
  assert.deepEqual(O.metricsOf(pd).filter(m => m.fam === 'servo').map(m => m.key), ['lvolt', 'lmw']);
  const scan = (t, k) => O.scanSweep(m2, 'y', t, k, 3).map(q => q.raw);
  const V = scan(pd, 'lvolt'), rest = scan(pd, 'dvolt'), out = scan(S, 'sout'), err = scan(S, 'serr');
  assert.ok(V.every(v => Math.abs(v - 1.26) < 0.01), 'held: ' + V);
  assert.ok(err.every(v => Math.abs(v) < 1e-4), 'its error: ' + err);
  assert.ok(Math.abs(out[0] - out[2] - 5) < 0.05, '100 nm at 20 nm a volt: ' + out);
  assert.ok(rest[0] - rest[2] > 2, 'at rest: ' + rest);
  assert.match(O.metricRead([[pd, 'lvolt']]), /^read with the servo\u2019s loop solved at each setting/);
  assert.match(O.metricRead([[pd, 'dvolt']]), /^read with the servo\u2019s drives at rest: its loop is not closed/);
  // the panel's line is the loop's, and says so; with the lock off there is no loop closed and nothing is said of one
  assert.match(O.partHeadline(pd), /1\.26 V out, the servo\u2019s loop closed$/);
  S.lock = 'off'; TRACE.setLastTraceKey(null); TRACE.traceScene();
  assert.match(O.partHeadline(pd), / V out$/);
  assert.equal(O.metricRead([[pd, 'dvolt']]), '');
  assert.ok(!O.measurable().includes(S) && !O.metricsOf(pd).some(m => m.fam === 'servo'));
});
/* US-277: Scan closes the loop whatever is measured. The detector's own two are the loop's answer for it; any other figure is
   read with the drive where the loop leaves it, which is the bench with the mirror put there by hand (20 nm a
   volt of the servo's output, along its normal) */
test('a scan that closes the loop reads any measure where the loop ends', async () => {
  const B = michelson({ servo: { tsim: 0.05 } });
  B.elements[3].sweeps = { y: { min: 25, max: 25.0001, freq: 0.5, phase: 0, wave: 'sine' } };
  B.elements.push({ id: 'c', type: 'screen', name: 'Camera', x: 0, y: -60, angle: 90, length: 10 });
  const load = b => { loadProject(b); TRACE.setLastTraceKey(null); TRACE.traceScene(); return ['pd', 'm2', 'servo'].map(getEl); };
  let [pd, m2, S] = load(B);
  const scan = (k, closed) => O.scanSweep(m2, 'y', pd, k, 3, closed).map(q => q.raw);
  assert.ok(scan('dvolt', true).every(v => Math.abs(v - 1.26) < 0.01));
  assert.deepEqual(scan('dvolt', true), scan('lvolt', false));
  assert.deepEqual([O.closedName(pd, 'dvolt'), O.closedName(pd, 'dsnr'), O.closedName(S, 'sout')], ['Output voltage, the loop closed (V)', 'Signal to noise, the loop closed (dB)', 'Output, where the loop ends (V)']);
  const shut = scan('dsnr', true), rest = scan('dsnr', false), u = O.scanSweep(m2, 'y', S, 'sout', 3).map(q => q.raw);
  assert.ok(Math.max(...shut) - Math.min(...shut) < 0.05 && rest[0] - rest[2] > 1, shut + ' / ' + rest);
  for (const i of [0, 2]) {
    const C = michelson({ y: [25, 0, 25.0001][i] }); C.elements[2].x -= 20e-6 * u[i]; C.elements[2].piezo = false; C.fibres = [];
    [pd] = load(C);
    assert.ok(Math.abs(O.metricRaw(pd, 'dsnr') - shut[i]) < 0.01, i + ': ' + O.metricRaw(pd, 'dsnr') + ' for ' + shut[i]);
  }
  assert.match(O.metricRead([[load(B)[0], 'dsnr']], true), /^read with the servo\u2019s loop solved at each setting, where it ends/);
  // (a loop that cannot be solved: nothing is read for it, and it says why)
  [pd, m2] = load({ ...B, light: { rays: true, envelope: false, field: false } });
  const no = O.scanSweep(m2, 'y', pd, 'dsnr', 3, true);
  assert.ok(no.every(q => q.raw === null && /loop is not solved/.test(q.why)), JSON.stringify(no));
});
test('on the page, a scan with the loop closed waits for the worker\u2019s loop at each step', async () => {
  const B = michelson({ servo: { tsim: 0.05 } });
  B.elements[3].sweeps = { y: { min: 25, max: 25.0001, freq: 0.5, phase: 0, wave: 'sine' } };
  loadProject(B); TRACE.setLastTraceKey(null); TRACE.traceScene();
  const want = O.scanSweep(getEl('m2'), 'y', getEl('servo'), 'sout', 3).map(q => q.raw);
  loadProject(B); TRACE.setLastTraceKey(null); TRACE.traceScene();
  await onPage(async (jobs, land) => {
    const g = O.scanGen(getEl('m2'), 'y', getEl('servo'), 'sout', 3, 0);
    let r = g.next(), asked = 0;
    while (!r.done) { if (r.value.wait) { asked += jobs.length; while (jobs.length) await land(); await r.value.wait; } r = g.next(); }
    assert.ok(asked >= 2, 'asked of the worker: ' + asked);
    r.value.pts.forEach((q, i) => assert.ok(Math.abs(q.raw - want[i]) < 1e-4, i + ': ' + q.raw + ' for ' + want[i]));
  });
});

/* The light at each level of the drives, traced in the worker where the page would be held by it (engines/elec.js DRV) */
test('the light at each level of a drive is worked out off the page, once a bench, and a bench come back to has its own at once', async () => {
  const was = { fieldWorker: hooks.fieldWorker, fwRequest: hooks.fwRequest, fwDrop: hooks.fwDrop, HERE: DRV.HERE }, jobs = [], asked = [], dropped = [];
  const V = () => { const S = solve().out.get([...solve().out.keys()].find(k => k.startsWith('pd'))); return S.pending ? 'pending' : { dc: S.dc, n: S.psd[100], tones: S.tones }; };
  const settle = async () => { while (jobs.length) jobs.shift()(); await new Promise(r => setTimeout(r, 0)); };
  loadProject(michelson({ servo: { tsim: 0.05 } }));
  at(25); const A = V(); at(25.00003); const B = V();
  assert.notEqual(A.n, B.n);
  DRV.kept.clear();                                              // (the loops' own answers are kept: they are asked for at the last bench)
  hooks.fieldWorker = () => true; DRV.HERE = -1;                 // (no time on the page at all)
  hooks.fwDrop = slot => { dropped.push(slot); jobs.length = 0; };
  hooks.fwRequest = (kind, slot, args) => {
    asked.push(kind);
    hooks.fieldWorker = () => null; let o; try { o = structuredClone(kind === 'loop' ? { R: loopRun() } : opticalJob(structuredClone(args))); } finally { hooks.fieldWorker = () => true; }
    return new Promise(done => jobs.push(() => done(o)));
  };
  try {
    at(25); assert.equal(V(), 'pending');
    assert.deepEqual(asked, ['optical']);
    await settle(); assert.deepEqual(V(), A, 'the figures worked out on the page');
    at(25.00003); assert.equal(V(), 'pending'); await settle();
    assert.deepEqual(V(), B);
    at(25);
    assert.deepEqual(V(), A, 'its own answer, at once');
    assert.equal(asked.length, 2, 'and nothing asked for');
    // a bench whose loop is still to be solved: nothing asked of the light until the loop has said where its drive stands
    at(25.00005); assert.equal(V(), 'pending');
    assert.deepEqual(asked.slice(2), ['loop']);
    await settle(); assert.equal(V(), 'pending');
    assert.deepEqual(asked.slice(2), ['loop', 'optical']);
    // (and a job at work for a bench since left is dropped)
    at(25); assert.deepEqual(V(), A); assert.deepEqual(dropped, ['optical']);
    at(25.00007); V(); at(25); V(); assert.deepEqual(dropped, ['optical', 'loop']);
  } finally { DRV.HERE = was.HERE; delete was.HERE; DRV.slow = DRV.asked = ''; Object.assign(hooks, was); }
});

test('a loop being solved says how many traces it has made and how far through its time it is, for the bar (SP-276)', async () => {
  const { hooks } = await import('../../src/core/hooks.js'), { loopSaid } = await import('../../src/ui/sweeps.js');
  loadProject(michelson({ servo: { tsim: 0.05 } })); TRACE.setLastTraceKey(null);
  const told = [], was = hooks.jobSaid; hooks.jobSaid = at => { if (at.traces !== undefined) told.push(at); };
  let R; try { R = loopRun(); } finally { hooks.jobSaid = was; }
  assert.ok(told.length > 10 && told.every((q, i) => !i || q.traces >= told[i - 1].traces), 'the count goes up');
  assert.ok(told.at(-1).traces <= R.evals && told.at(-1).traces > 1);
  assert.ok(Math.max(...told.map(q => q.t)) > 0.9 * 0.05 && Math.abs(told.at(-1).of - 0.05) < 1e-4);
  assert.deepEqual(loopSaid({ traces: 37, t: 0.021, of: 0.05 }), { text: 'the bench traced 37 times, 21 ms of 50 ms', frac: null });
  assert.deepEqual(loopSaid({ level: 3, of: 8 }), { text: 'level 3 of 8', frac: 0.25 });
});
test('the bar never says more than the whole: a second run, a cycle after the run and the gain where it ends are said to be that', async () => {
  // (it read "27.8 ms of 20 ms" in the cycle after the run, went back to a smaller count with no word of a second run, and
  // stood still at the last count while the loop's gain was traced)
  const { hooks } = await import('../../src/core/hooks.js'), { loopSaid } = await import('../../src/ui/sweeps.js');
  const told = [], was = hooks.jobSaid;
  hooks.jobSaid = at => { if (at.traces !== undefined) told.push({ ...at }); };
  let R;
  try {
    // (another signal in the loop, a slow one: a cycle after each run)
    const B = michelson({ y: 25.00003, servo: { tsim: 0.05 } });
    B.elements.push({ id: 'g', type: 'elec', kind: 'sig', name: 'Drift', x: 0, y: -200, angle: 0, f: 700, amp: 0.02, wave: 'sine' }, { id: 'sum', type: 'elec', kind: 'sum', name: 'Sum', x: 0, y: -250, angle: 0 });
    B.fibres = [['pd', 0, 'sum', 0], ['g', 0, 'sum', 1], ['sum', 2, 'servo', 0], ['dc', 0, 'servo', 1], ['servo', 2, 'm1', 0]].map(([a, i, b, j]) => ({ a: [a, i], b: [b, j], wire: true }));
    loadProject(B); TRACE.setLastTraceKey(null); R = loopRun();
  } finally { hooks.jobSaid = was; }
  assert.ok(R.servos.servo.cycle, 'the cycle after the run is gone through');
  const run = told.filter(q => !q.part), parts = told.map(q => [q.again, q.part, q.round].join());
  assert.ok(told.every(q => q.t <= q.of * (1 + 1e-9)), 'past its whole: ' + JSON.stringify(told.find(q => q.t > q.of * (1 + 1e-9))));
  assert.ok(told.every((q, i) => !i || q.traces >= told[i - 1].traces), 'the traces are counted on through it all');
  // the time goes back only where another part is begun, and is said to be
  told.forEach((q, i) => { if (i && q.t < told[i - 1].t) assert.notEqual(parts[i], parts[i - 1], JSON.stringify([told[i - 1], q])); });
  assert.ok(run.length && told.some(q => q.part === 'cycle') && told.at(-1).part === 'ends' && told.some(q => q.again === 'second'), [...new Set(parts)].join(' | '));
  assert.equal(loopSaid({ traces: 9, t: 0.004, of: 0.02, again: 'second' }).text, 'the bench traced 9 times, second run from the light where the first settled, 4 ms of 20 ms');
  assert.match(loopSaid({ traces: 9, t: 0.004, of: 0.02, again: 'third' }).text, /third run from the light where the second settled/);
  assert.equal(loopSaid({ traces: 9, t: 0.001, of: 0.002, part: 'cycle', round: 2 }).text, 'the bench traced 9 times, round 2 of the bench’s other signals after the run, 1 ms of 2 ms');
  assert.equal(loopSaid({ traces: 9, t: 0.02, of: 0.02, part: 'ends' }).text, 'the bench traced 9 times, now for its loop gain where it ends');
});
test('a sweep’s step whose servo’s loop is solved first says so, not a count of beam segments that is not there', async () => {
  const { segsSaid } = await import('../../src/ui/sweeps.js'), { runShare } = await import('../../src/engines/beam-tree.js');
  const at = { share: 0, traces: 12, t: 0.01, of: 0.05 };
  assert.equal(segsSaid(at), 'the servo’s loop: the bench traced 12 times, 10 ms of 50 ms'); assert.equal(runShare(at), 0);
  assert.equal(segsSaid({ level: 4 }), 'the servo’s loop: level 4 of its drives');
  assert.equal(segsSaid({ done: 3, of: 9 }), 'beam segment 3 of 9'); assert.equal(runShare({ done: 3, of: 6 }), 0.25);
});

test('what a wire brings of a loop still being worked out is late, and nothing else on the bench is', async () => {
  const { wireLate } = await import('../../src/engines/elec.js');
  await onPage(async (jobs, land) => {
    const B = michelson({ servo: { tsim: 0.05 } });
    B.elements.push({ id: 'lpf', type: 'elec', kind: 'lpf', name: 'F', x: 60, y: -150, angle: 0, fc: 1000 }, { id: 'o1', type: 'elec', kind: 'scope', name: 'O1', x: 100, y: -200, angle: 0 }, { id: 'o2', type: 'elec', kind: 'scope', name: 'O2', x: 100, y: -250, angle: 0 });
    B.fibres.push(...[['pd', 0, 'lpf', 0], ['lpf', 1, 'o1', 0], ['dc', 0, 'o1', 1], ['servo', 2, 'o2', 0]].map(([a, i, b, j]) => ({ a: [a, i], b: [b, j], wire: true })));
    const late = () => [['o1', 0], ['o1', 1], ['o2', 0], ['o2', 1], ['o1', undefined]].map(([id, i]) => wireLate(getEl(id), i));
    loadProject(B); TRACE.setLastTraceKey(null); at(25);
    assert.deepEqual(late(), [true, false, true, false, true], 'before the first answer');
    await land(); at(25); assert.deepEqual(late(), [false, false, false, false, false], 'solved');
    at(25.00002); assert.deepEqual(late(), [true, false, true, false, true], 'the bench changed');
  });
});

test('a photodiode whose light is still being worked out says so, and gives no 0 as its reading (TB-71)', async () => {
  const { pdSignalAll } = await import('../../src/engines/detector.js'), was = { fieldWorker: hooks.fieldWorker, fwRequest: hooks.fwRequest }, HERE = DRV.HERE;
  hooks.fieldWorker = () => true; hooks.fwRequest = () => new Promise(() => {}); DRV.HERE = -1;
  try {
    loadProject({ format: 'jekray', version: 1, name: 't', light: { rays: false, envelope: true, field: false }, elements: [{ id: 's', type: 'source', name: 'S', x: -50, y: 0, angle: 0, wavelength: 1064, power: 1, gauss: true, w0: 0.3, pol: 's' },
      { id: 'm', type: 'eom', name: 'M', x: 0, y: 0, angle: 0, length: 10, emode: 'amplitude', vpi: 5, bias: 90, beta: 0, ext: true }, { id: 'pd', type: 'detector', name: 'P', x: 50, y: 0, angle: 180, length: 10 }, { id: 'g', type: 'elec', kind: 'sig', name: 'G', x: 0, y: 80, wave: 'sine', f: 777, amp: 1.7 }], fibres: [{ a: ['g', 0], b: ['m', 0], wire: true }] });
    TRACE.setLastTraceKey(null); TRACE.traceScene();
    const S = pdSignalAll(getEl('pd')); assert.ok(S.pending, JSON.stringify([S.dc, S.Vdc])); assert.ok(S.dc !== 0 && S.Vdc !== 0, 'no 0 put on it');
  } finally { DRV.HERE = HERE; Object.assign(hooks, was); }
});

test('a mixer whose inputs share no frequency says so, with both; one whose inputs share one says nothing', () => {
  const gen = (id, f, o) => ({ id, type: 'elec', kind: 'sig', name: id, x: 0, y: 0, angle: 0, wave: 'sine', f, amp: 1, offset: 0, ...o });
  const says = (a, b) => { loadProject({ format: 'jekray', version: 1, name: 'm', elements: [gen('A', ...a), gen('B', ...b), { id: 'mix', type: 'elec', kind: 'mixer', name: 'Mixer', x: 90, y: 0, angle: 0 }],
    fibres: [['A', 0, 'mix', 0], ['B', 0, 'mix', 1]].map(([p, i, q, j]) => ({ a: [p, i], b: [q, j], wire: true })) }); return partHeadline(getEl('mix')); };
  assert.equal(says([25e6], [20e6]), 'Its inputs are at 25 and 20 MHz and share no frequency: nothing at DC');
  assert.equal(says([25e6, { offset: 1 }], [20e6, { offset: 1 }]), 'Its inputs are at 25 and 20 MHz and share no frequency: its DC is from their DC levels alone');
  assert.equal(says([20e6], [20e6]), '');
  // (a square wave has its third harmonic, which a sine at three times its frequency brings down to DC)
  assert.equal(says([1e6, { wave: 'square' }], [3e6]), '');
  assert.match(says([1e6, { wave: 'square' }], [2.5e6]), /^Its inputs are at 1 and 2\.5 MHz and share no frequency/);
});

test('as a sweep of another part plays, a step is shown once its loop is solved: the servo\u2019s figures are always of the setting on show', async () => {
  globalThis.requestAnimationFrame = globalThis.requestAnimationFrame || (() => 1);
  const { tick } = await import('../../src/ui/optimise.js'), SW = await import('../../src/ui/sweeps.js'), { readFileSync } = await import('node:fs');
  const { loopWaits } = await import('../../src/engines/loop.js');
  const B = JSON.parse(readFileSync(new URL('../usersim/files/mixed-drives.jekray', import.meta.url), 'utf8')), id = q => B.elements.find(q).id;
  const S = id(e => e.kind === 'servo'), N = id(e => e.sweeps && e.sweeps.od);
  loadProject(B); TRACE.setLastTraceKey(null); TRACE.traceScene(); solve();
  const rest = loopOf(getEl(S)).fu, od0 = getEl(N).od, seen = new Set();
  // (the loop gain goes as what the filter lets through)
  const right = when => { const L = loopOf(getEl(S)), fu = rest * 10 ** (od0 - getEl(N).od); assert.ok(L && !L.old, when + ': of a moment before'); assert.ok(Math.abs(L.fu / fu - 1) < 0.03, when + ': ' + L.fu + ' Hz with the filter at ' + getEl(N).od + ', for ' + fu); };
  await onPage(async (jobs, land) => {
    hooks.playing = () => SW.playing.size > 0;
    const loops = hooks.fwRequest; hooks.fwRequest = (kind, ...a) => (kind === 'loop' ? loops(kind, ...a) : new Promise(() => {}));        // (the drives' average is not looked at here)
    SW.playing.set(SW.sweepKey(getEl(N), 'od'), { id: N, path: 'od' }); SW.setAnimLast(null);
    try {
      for (let k = 0; k < 40; k++) { tick(1000 + 100 * k); right('frame ' + k); seen.add(getEl(N).od); if (k % 3 === 2 && jobs.length) { await land(); right('answered at frame ' + k); } }
      assert.ok(seen.size > 8, 'it plays on: ' + seen.size + ' steps');
    } finally { SW.playing.clear(); }
    right('stopped'); assert.equal(loopWaits(), false);
  });
});

test('a servo\u2019s readout says once that its loop is being worked out, and its notes give the steps in a unit that fits them', async () => {
  const { readFileSync } = await import('node:fs'), B = JSON.parse(readFileSync(new URL('../usersim/files/mixed-drives.jekray', import.meta.url), 'utf8')), S = B.elements.find(e => e.kind === 'servo');
  S.ki += 1;                 // (a bench no other test has solved)
  await onPage(async (jobs, land) => {
    const loops = hooks.fwRequest; hooks.fwRequest = (kind, ...a) => (kind === 'loop' ? loops(kind, ...a) : new Promise(() => {}));
    loadProject(B); TRACE.setLastTraceKey(null); TRACE.traceScene(); solve();
    const rows = () => ELEC.readout(getEl(S.id))[0];
    assert.deepEqual(rows().filter(r => /Working out the loop/.test(r[1])).map(r => r[0]), ['Loop']);
    await land();
    const steps = rows().filter(r => r[0] === 'Note' && /loop\u2019s steps/.test(r[1]));
    assert.ok(steps.length && steps.every(r => /steps \(2\.5 \u00b5s\) can follow/.test(r[1])), JSON.stringify(rows()));
  });
});

test('a servo’s gain changed asks the bench for little light it has not had before, and ends where it would have from nothing', () => {
  const at = ki => michelson({ y: 25.00003, servo: { tsim: 0.05, ki } });
  // (how often a mirror is looked at: with every trace of the bench, and not between them)
  const run = () => { const m = getEl('m2'); let n = 0, y = m.y; Object.defineProperty(m, 'y', { get: () => (n++, y), set: v => { y = v; }, enumerable: true, configurable: true }); return { R: loopRun(), n }; };
  const fresh = B => { loadProject(B); TRACE.setLastTraceKey(null); return run(); };
  // (another bench between, so that nothing of the first is kept)
  const other = at(100); other.elements.find(e => e.id === 'm2').y += 1e-5;
  const want = fresh(at(130)); fresh(other); fresh(at(100)); getEl('servo').ki = 130;
  const got = run();
  assert.equal(got.R.servos.servo.u, want.R.servos.servo.u); assert.deepEqual([...got.R.ports], [...want.R.ports]);
  assert.ok(got.n < 0.5 * want.n, got.n + ' looks against ' + want.n);
});
