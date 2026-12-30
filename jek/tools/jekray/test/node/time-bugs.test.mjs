/* What the bench says while it is seen in time (the third user-simulator campaign: test/usersim/TIME-BUGS.md, TB-58 to
   TB-66): a reading being worked out is never given as the moment's, the diffracted field's figures and the glass's losses
   are the mean, work for a bench that is gone is dropped, and what is said does not come and go as the light plays. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine } from '../../headless.mjs';

const E = await engine(), X = await import('../../src/engines/elec.js'), { ELEC, DRV, shownNet, shownReading } = X, RO = await import('../../src/ui/readouts.js');
const { hooks } = await import('../../src/core/hooks.js'), { CLOCK, drivesRest, setClockT } = await import('../../src/state/clock.js');
const { partHeadline } = await import('../../src/ui/optimise.js'), { screenStats } = await import('../../src/engines/screen-stats.js');
const L = await import('../../src/engines/loop.js'), S = await import('../../src/ui/sweeps.js'), W = await import('../../src/page/workers.js');
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, (what || '') + ': ' + a + ', not ' + b);
const by = id => E.ST.project.elements.find(e => e.id === id || e.name === id);
const open = p => { E.EL.loadProject(p); E.TRACE.traceScene(); };
const file = name => JSON.parse(readFileSync(new URL('../usersim/files/' + name + '.jekray', import.meta.url)));
const lens = { id: 'N', type: 'lens', name: 'Lens', x: 40, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 60 }, { R: -60 }], gaps: [4], materials: [{ glass: 'N-BK7' }] };
/* modulated-beam with a lens and a screen that lets the light by */
const withLens = (f, light) => { const p = file('modulated-beam'); p.elements.push(JSON.parse(JSON.stringify(lens)), { id: 'S', type: 'screen', name: 'Screen', x: 80, y: 0, angle: 180, length: 25, absorb: false }); p.elements.find(e => e.id === 'G').f = f; if (light) p.light = { rays: false, envelope: false, field: false, [light]: true }; return p; };
const seen = (t, rate, f) => { CLOCK.on = new Map(ELEC.driveAll().map(g => [g.id, null])); CLOCK.rate = rate; CLOCK.slow = rate !== 1; setClockT(t / rate); try { E.TRACE.traceScene(); return f(); } finally { CLOCK.on = null; CLOCK.rate = 1; CLOCK.slow = false; setClockT(0); E.TRACE.traceScene(); } };
function readout(id) {
  // (a screen's and a mirror's are in two: the main figures above the Readout's tabs, the rest on the tab Figures)
  const el = by(id), kinds = !el ? ['bench'] : el.type === 'screen' || el.type === 'mirror' && !el.mmw ? ['main', 'screen'] : [el.type], rows = [], notes = [];
  for (const kind of kinds) {
    const box = { childNodes: [], style: {}, dataset: { readout: kind }, replaceChildren() {} };
    try { RO.updateReadoutsIn({ querySelectorAll: () => [box] }, el); } catch (err) { if (!box._sig) throw err; }
    const [r, n] = JSON.parse(box._sig); rows.push(...r); if (n) notes.push(n);
  }
  const note = notes.join(' ');
  return { rows, note, get: n => (rows.find(r => r[0].startsWith(n)) || [])[1] };
}
const J0 = x => { let s = 0; for (let i = 0; i < 2000; i++) s += Math.cos(x * Math.sin(Math.PI * (i + 0.5) / 2000)) / 2000; return s; };
const MEAN = (1 + J0(2 * Math.PI / 5)) / 2;

test('in Live and Slow motion a reading still being worked out says so, as in the steady state (TB-58)', () => {
  const was = { fieldWorker: hooks.fieldWorker, fwRequest: hooks.fwRequest, fwDrop: hooks.fwDrop, HERE: DRV.HERE };
  const p = file('modulated-beam'); p.elements.find(e => e.id === 'G').f = 1000; open(p);
  hooks.fieldWorker = () => true; hooks.fwRequest = () => new Promise(() => {}); hooks.fwDrop = () => {}; DRV.HERE = -1; DRV.kept.clear();
  try {
    by('L').power = 2; E.TRACE.traceScene();
    assert.equal(shownReading(by('P')).pending, true, 'Steady state');
    for (const [rate, what] of [[1, 'Live'], [1 / 4000, 'Slow motion']]) seen(1e-4, rate, () => {
      assert.equal(shownReading(by('P')).pending, true, what);
      assert.match(partHeadline(by('P')), /being worked out/, what);
    });
  } finally { DRV.HERE = was.HERE; delete was.HERE; Object.assign(hooks, was); DRV.asked = DRV.slow = ''; DRV.kept.clear(); }
});

test('a drive too quick to see: a screen has in Live the light it has in the steady state, in the field as in beams (TB-59)', () => {
  for (const light of ['envelope', 'field']) {
    open(withLens(1000, light));
    const rest = screenStats(by('S')).powerPct;
    const at = [0, 0.13].map(t => seen(t, 1, () => screenStats(by('S')).powerPct));
    for (const v of at) near(v, rest, 0.02, light + ', Live');
    near(rest / 100, MEAN * 0.919, 0.004, light);
  }
});

test('what the glass takes in is the mean where drives move the light, at any speed (TB-61)', () => {
  const readBench = () => { const [rows] = RO.benchReadout(); return parseFloat(rows.find(r => r[0] === 'Absorbed in glass')[1]); };
  open(withLens(0)); const full = readBench();        // (its modulator at rest passes all of it)
  assert.ok(full > 0.01);
  for (const f of [1, 1000]) { open(withLens(f)); near(readBench() / full, MEAN, 0.003, f + ' Hz'); }
  // (and in Live of a slow drive, the moment's own)
  open(withLens(1)); near(seen(0.25, 1, readBench) / full, (1 + Math.cos(2 * Math.PI / 5)) / 2, 0.003, 'at the drive’s peak');
});

test('a servo’s loop, and drives’ levels, still being solved for a bench that is gone are dropped (TB-63)', () => {
  const was = { fieldWorker: hooks.fieldWorker, fwRequest: hooks.fwRequest, fwDrop: hooks.fwDrop, HERE: DRV.HERE }, dropped = [], asked = [];
  hooks.fieldWorker = () => true; hooks.fwDrop = s => dropped.push(s); hooks.fwRequest = k => { asked.push(k); return new Promise(() => {}); }; DRV.HERE = -1;
  try {
    open(file('power-lock')); X.solve();
    assert.ok(asked.includes('loop')); assert.ok(!dropped.includes('loop'));
    X.elecLeft(); assert.ok(!dropped.includes('loop'), 'its own bench is on show');
    // one with circuits and no servo
    open(file('modulated-beam')); X.solve();
    assert.deepEqual(dropped.filter(q => q === 'loop'), ['loop']);
    // and one with no circuit at all, which asks nothing of them
    open(file('power-lock')); X.solve(); dropped.length = 0;
    const p = file('modulated-beam'); p.elements = p.elements.filter(e => e.type !== 'elec'); p.fibres = []; open(p);
    X.elecLeft(); X.elecLeft();
    assert.deepEqual(dropped.filter(q => q === 'loop'), ['loop'], 'once');
  } finally { DRV.HERE = was.HERE; delete was.HERE; Object.assign(hooks, was); DRV.asked = DRV.slow = ''; }
});

test('the bar names the steady light, is not up for what playing asks for, and says of how many levels (TB-62)', () => {
  open(file('modulated-beam'));
  const b0 = W.FW.busy;
  try {
    W.FW.busy = { kind: 'steady', slot: 'steady' };
    assert.equal(S.activityNow().text, 'Computing the light averaged over its drives');
    seen(0.1, 1, () => assert.equal(S.activityNow(), null));
    W.FW.busy = { kind: 'optical', slot: 'optical', prog: { job: { level: 10, about: 35 } } };
    seen(0.1, 1, () => assert.match(S.activityNow().text, /each level of its drives: level 10 of about 35$/));
  } finally { W.FW.busy = b0; }
  const told = [], was = hooks.jobSaid; hooks.jobSaid = q => told.push(q);
  try { DRV.kept.clear(); by('G').f = 3; E.TRACE.traceScene(); X.solve(); } finally { hooks.jobSaid = was; }
  assert.ok(told.length >= 17, told.length + ' levels');
  const said = told.filter(q => q.about); assert.ok(said.length >= 17); assert.ok(said.every(q => q.about >= q.level)); assert.equal(said.at(-1).about, told.length);
});

test('a modulator’s Lost row is there all through its drive’s cycle, and the Chopper is found as a modulator (TB-66)', async () => {
  open(file('modulated-beam'));
  const rows = [0, 0.05, 0.25, 0.5, 0.8].map(t => seen(t, 1, () => readout('E').rows.map(r => r[0]).join()));
  assert.equal(new Set(rows).size, 1, rows.join(' / ')); assert.match(rows[0], /Lost/);
  assert.equal(seen(0, 1, () => readout('E').get('Lost')), '0%');
  const { partWords } = await import('../../src/ui/part-uses.js');
  assert.ok(partWords({ key: 'chopper', short: 'Chopper', long: 'Optical chopper' }).includes('modulator'));
});

test('the line under a laser’s Grid points stands while the next step’s field is worked out (TB-66)', async () => {
  const { popLine } = await import('../../src/ui/heavy.js'), line = popLine(), comes = 'Computing the field\u2026';
  assert.equal(line(comes, true), comes, 'nothing worked out yet');
  assert.equal(line('Round field on 256', true), 'Round field on 256');
  assert.equal(line(comes, true), 'Round field on 256', 'while it plays');
  assert.equal(line('Round field on 512', true), 'Round field on 512');
  assert.equal(line(comes, false), comes, 'after an edit, with nothing playing');
});

test('one laser’s light through a drive’s cycle is one beam on a screen, at so many moments (TB-66)', async () => {
  const D = await import('../../src/engines/diffraction.js'), { popRun } = await import('../../src/engines/beam-tree.js'), { shownBeams } = await import('../../src/engines/travel.js');
  const on = el => { const J = D.popScreenPrep(el); return D.popDiffraction(el, popRun(shownBeams(), J.srcs, { keep: J.keep }), { noStrehl: true, noTrap: true }); };
  open(withLens(1, 'field'));
  const d = on(by('S'));
  assert.equal(d.arrivals, 1); assert.equal(d.launches, 1); assert.ok(d.moments > 1, d.moments + ' moments');
  open(withLens(0, 'field'));
  const s = on(by('S')); assert.equal(s.arrivals, 1); assert.equal(s.moments, 0);
});

test('a generator’s frequency typed through 0 leaves the bench in the view it was in (TB-52)', async () => {
  const DR = await import('../../src/ui/drives.js'), { benchView } = await import('../../src/state/clock.js');
  open(file('modulated-beam'));
  CLOCK.on = new Map();
  try {
    for (const view of ['live', 'slow']) {
      DR.setView(view); assert.equal(benchView(), view);
      by('G').f = 0; DR.keepAll(); DR.keepAll(); assert.equal(CLOCK.on.size, 0);
      by('G').f = 0.5; DR.keepAll();
      assert.equal(benchView(), view); assert.ok(ELEC.drivesMoving(), view + ' plays on');
      if (view === 'slow') near(CLOCK.rate, 0.5, 1e-9, 'at the new drive’s own rate');
      by('G').f = 1;
    }
    // (Steady state picked is Steady state, and another bench opens in it)
    DR.setView('live'); by('G').f = 0; DR.keepAll(); DR.setView('steady'); by('G').f = 1; DR.keepAll(); assert.equal(benchView(), 'steady');
    DR.setView('live'); by('G').f = 0; DR.keepAll(); drivesRest(); by('G').f = 1; DR.keepAll(); assert.equal(benchView(), 'steady');
  } finally { drivesRest(); CLOCK.on = null; }
});

test('reading ahead in Live and Slow motion traces the drives’ mean once, and never the moment on show (TB-56)', async () => {
  const RT = await import('../../src/engines/trace.js');
  open(file('driven-24')); X.MEAN.kept = null;
  CLOCK.on = new Map(ELEC.driveAll().map(g => [g.id, null])); setClockT(0.1);
  try {
    RT.traceScene(); const shown = RT.lastTrace, key = RT.lastTraceKey, t0 = X.MEAN.traced;
    for (let i = 0; i < 6; i++) { setClockT(0.11 + i * 0.01); assert.equal(X.readAhead(), true); assert.equal(RT.lastTrace, shown); assert.equal(RT.lastTraceKey, key); }
    assert.equal(X.MEAN.traced - t0, 1);
    // (the first turn traced it, and read nothing)
    X.MEAN.kept = null; const r0 = (await import('../../src/engines/fibre-face.js')).READINGS; let n0 = r0.n; X.readAhead(); assert.equal(r0.n, n0); X.readAhead(); assert.ok(r0.n > n0);
  } finally { CLOCK.on = null; setClockT(0); }
});

test('the circuits’ photodiodes are read ahead one at a time, the same readings, and levels that cannot be done in time are given up at once (TB-56)', async () => {
  const FF = await import('../../src/engines/fibre-face.js');
  const p = file('driven-24'); open(p);
  const dets = E.ST.project.elements.filter(e => e.type === 'detector');
  let n = 0; while (X.readAhead()) assert.ok(++n < 200);
  assert.equal(n, 2 * dets.length); assert.equal(X.readAhead(), false, 'once');
  const ahead = dets.map(d => FF.detectorReading(d).mw);
  E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();          // (traced afresh: nothing kept with the light)
  assert.deepEqual(dets.map(d => FF.detectorReading(d).mw), ahead);
  // the circuits then find every one read, at the drives' means too, and say what they do with nothing read before
  const solved = ahead => {
    DRV.kept.clear(); X.MEAN.kept = null; open(file('driven-24')); if (ahead) while (X.readAhead());
    const r0 = FF.READINGS.n, v = E.ST.project.elements.filter(e => e.type === 'detector').map(d => shownNet(d).mw); return [v, FF.READINGS.n - r0];
  };
  const [quick, few] = solved(true), [slow, all] = solved(false);
  assert.deepEqual(quick, slow); assert.ok(all - few >= 2 * dets.length, 'read in the click: ' + few + ', else ' + all);
  open(p);
  const one = by(dets[0].id); one.x += 1; E.TRACE.traceScene(); assert.equal(X.readAhead(), true, 'a bench changed is read again'); 
  // the levels: on the page for DRV.HERE ms at most, and not gone on with where it can be told that they will not fit (some 5 ms a
  // level by this clock, and there are 80)
  const was = { fieldWorker: hooks.fieldWorker, fwRequest: hooks.fwRequest, fwDrop: hooks.fwDrop, HERE: DRV.HERE }, now = performance.now; let clock = 0;
  hooks.fieldWorker = () => true; hooks.fwRequest = () => new Promise(() => {}); hooks.fwDrop = () => {};
  hooks.jobSaid = () => {};
  performance.now = () => (clock += 2.5); DRV.kept.clear(); DRV.slow = DRV.asked = ''; DRV.gaveUp = 0; E.TRACE.setLastTraceMs(1);
  try { X.solve(); } finally { performance.now = now; DRV.HERE = was.HERE; delete was.HERE; Object.assign(hooks, was, { jobSaid: () => {} }); DRV.asked = DRV.slow = ''; DRV.kept.clear(); }
  assert.ok(DRV.gaveUp > 0 && DRV.gaveUp <= 8, 'given up at level ' + DRV.gaveUp);
});
