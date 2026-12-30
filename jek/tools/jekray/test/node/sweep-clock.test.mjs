/* The sweeps' clock against real time (ui/optimise.js tick), its frames given by hand: a slow sweep keeps its time on a
   machine that draws few frames, one whose steps take longer than they last slows by that much, and a frame on the same
   step traces nothing. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
globalThis.requestAnimationFrame = () => 1;
const { loadProject } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const CK = await import('../../src/state/clock.js');
const SW = await import('../../src/ui/sweeps.js');
const OP = await import('../../src/ui/optimise.js');
const TR = await import('../../src/engines/trace.js');

/* played for `secs` s of frames `ms` apart: how far the clock went, the pace said, and how many frames gave a new trace */
function played(freq, ms, secs, steps) {
  loadProject({ format: 'jekray', version: 1, elements: [{ type: 'source', id: 'S', name: 'S', x: -50, y: 0 },
    { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, surfaces: [{ R: 50 }, { R: -50 }], gaps: [5], materials: [{ glass: 'N-BK7' }], sweeps: { x: { min: -10, max: 10, freq, phase: 0, wave: 'sine', ...(steps ? { steps } : null) } } }] });
  const el = ST.project.elements[1];
  SW.playing.clear(); SW.playing.set(SW.sweepKey(el, 'x'), { id: 'L', path: 'x' }); SW.setAnimLast(null);
  const from = CK.clockT; let traces = 0, was = null;
  for (let t = 1000; t <= 1000 + 1000 * secs; t += ms) { OP.tick(t); if (TR.lastTrace !== was) { was = TR.lastTrace; traces++; } }
  const out = { gone: (CK.clockT - from) / secs, pace: OP.sweepPace(), traces, n: SW.fieldFramesOf(el.sweeps.x) };
  SW.playing.clear();
  return out;
}
test('at 4 frames a second a 0.05 Hz sweep keeps its time, and a frame on the same step traces nothing', () => {
  const r = played(0.05, 250, 20, 24), auto = played(0.05, 250, 20);
  assert.ok(Math.abs(r.gone - 1) < 0.02 && Math.abs(r.pace - 1) < 0.02, JSON.stringify(r));
  assert.ok(Math.abs(auto.gone - 1) < 0.02, JSON.stringify(auto));
  assert.ok(r.traces <= r.n + 1, JSON.stringify(r));
});
test('one whose steps take longer than they last goes a step a frame, no more, and its pace says how slow that is', () => {
  const r = played(0.5, 500, 10);           // 24 steps in 2 s: 83 ms each, drawn every 500 ms (0.1 s a frame, as before)
  assert.ok(Math.abs(r.pace - 0.2) < 0.02, JSON.stringify(r));
  const s = played(0.1, 1000, 20);          // 0.417 s a step, drawn every second
  assert.ok(Math.abs(s.pace - 1 / (0.1 * s.n)) < 0.02, JSON.stringify(s));
});
test('at 60 frames a second a sweep of any rate keeps its time', () => {
  for (const f of [0.05, 0.5, 5, 20]) { const r = played(f, 1000 / 60, 4); assert.ok(Math.abs(r.gone - 1) < 0.02, f + ' Hz: ' + JSON.stringify(r)); }
});

/* SP-21: how many steps a cycle a sweep with no Steps set plays on */
const bench = (light, sweep, more = []) => {
  loadProject({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: false, ...light }, elements: [{ type: 'source', id: 'S', name: 'S', x: -50, y: 0, gauss: true, w0: 1 },
    { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, surfaces: [{ R: 50 }, { R: -50 }], gaps: [5], materials: [{ glass: 'N-BK7' }], sweeps: { x: { min: -10, max: 10, freq: 0.5, phase: 0, wave: 'sine', ...sweep } } }, ...more] });
  TR.traceScene();
  return ST.project.elements[1].sweeps.x;
};
test('with no Steps set a sweep moves in about 30 steps a second in rays and Gaussian beams, a typed count kept, a field’s 24', () => {
  for (const light of [{ rays: true }, { envelope: true }]) {
    for (const [freq, n] of [[0.5, 60], [0.25, 120], [0.05, 600], [0.01, 600], [5, 24]]) assert.equal(SW.playStepsOf(bench(light, { freq })), n, JSON.stringify(light) + freq);
    assert.equal(SW.playStepsOf(bench(light, { steps: 10 })), 10);
  }
  assert.equal(SW.playStepsOf(bench({ field: true }, {})), 24);
  assert.equal(SW.playStepsOf(bench({ field: true }, { steps: 90 })), 90);
  assert.equal(SW.playStepsOf(bench({ rays: true }, {}, [{ type: 'particle', id: 'P', name: 'P', x: 60, y: 0 }])), 24, 'a particle solved for each step');
  // (played: as many places in a second of its way as it has steps then)
  bench({ envelope: true }, { wave: 'ramp' }); SW.playing.clear(); SW.playing.set('L|x', { id: 'L', path: 'x' }); SW.setAnimLast(null); CK.setClockT(0);
  const at = new Set();
  for (let t = 0; t < 1000; t += 1000 / 60) { OP.tick(t); at.add(ST.project.elements[1].x); }
  SW.playing.clear();
  assert.ok(at.size >= 29 && at.size <= 32, at.size + ' places');
});
test('a page that draws under 22 frames a second is asked for fewer steps, never under 24 a cycle; one that keeps up for no fewer', () => {
  assert.equal(SW.plainHz(30, 50, 30, 1000), 30);
  assert.equal(SW.plainHz(30, 15, 0, 1000), 30);
  assert.ok(Math.abs(SW.plainHz(30, 20, 20, 1000) - 13) < 1e-9);         // 50 ms a step: 13 a second, 65% of its time
  assert.ok(Math.abs(SW.plainHz(30, 20, 10, 1000) - 7.8) < 1e-9);        // ten that moved nothing at a sixtieth: 83 ms a step
  const run = (freq, ms) => { const sw = bench({ envelope: true }, { freq }); SW.playing.clear(); SW.playing.set('L|x', { id: 'L', path: 'x' }); SW.setAnimLast(null); let was = null; for (let t = 0; t < 4000;) { OP.tick(t); const x = ST.project.elements[1].x; t += x === was ? 1000 / 60 : ms; was = x; } const n = SW.playStepsOf(sw); SW.playing.clear(); return n; };
  assert.equal(run(0.1, 1000 / 60), 300);
  const slow = run(0.1, 50);                                             // (a step 50 ms, a frame between a sixtieth: 13 a second)
  assert.ok(slow >= 124 && slow <= 132, slow + ' steps');
  assert.equal(run(0.5, 200), 24);
  assert.equal(SW.playStepsOf(bench({ envelope: true }, {})), 60, 'another bench begins afresh');
});
test('a page busy as a sweep begins is asked for more steps again once it has time to spare; one that has none is not, and no page for ever', () => {
  assert.equal(SW.plainMore(6, 60, 6, 1000), 30);                        // (a step in a sixtieth, six a second)
  assert.equal(SW.plainMore(30, 60, 30, 1000), 0);
  assert.equal(SW.plainMore(13, 32, 13, 1000), 0);                       // (50 ms a step: 13 a second is what it has time for)
  assert.equal(SW.plainMore(6, 60, 0, 1000), 0);
  // each step ms(t) long to draw: the steps it is asked for, look by look
  const run = (ms, end) => { const sw = bench({ envelope: true }, { freq: 0.1 }); SW.playing.clear(); SW.playing.set('L|x', { id: 'L', path: 'x' }); SW.setAnimLast(null); const N = []; let was = null; for (let t = 0; t < end;) { OP.tick(t); const x = ST.project.elements[1].x, n = SW.playStepsOf(sw); if (n !== N.at(-1)) N.push(n); t += x === was ? 1000 / 60 : ms(t); was = x; } SW.playing.clear(); return N; };
  const busy = run(t => (t < 1500 ? 120 : 1000 / 60), 9000);
  assert.ok(busy.length >= 3 && busy[1] < 100 && busy.at(-1) >= 290, 'busy at first: ' + busy);
  const slow = run(() => 50, 9000); assert.ok(slow.length === 2 && slow[1] <= 132, 'slow all through: ' + slow);
  const onoff = run(t => (t % 6000 < 2500 ? 120 : 1000 / 60), 60000);
  assert.ok(onoff.filter((n, i) => i && n > onoff[i - 1]).length <= 3, 'by turns: ' + onoff);
});
test('in Slow motion a sweep goes by the bench’s one clock, slowed as its drives are (TB-26)', () => {
  // 0.3 Hz, a mirror's drive of 1 Hz slowed to a cycle in 4 s: "1 s = 250 ms". In 3.333 s the sweep is a quarter of its way round
  const at = rate => {
    loadProject({ format: 'jekray', version: 1, elements: [{ type: 'source', id: 'S', name: 'S', x: -50, y: 0 },
      { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, surfaces: [{ R: 50 }, { R: -50 }], gaps: [5], materials: [{ glass: 'N-BK7' }], sweeps: { x: { min: -10, max: 10, freq: 0.3, phase: 0, wave: 'sine', steps: 240 } } }] });
    const el = ST.project.elements[1];
    CK.setClockT(0); CK.CLOCK.rate = rate; SW.playing.clear(); SW.playing.set(SW.sweepKey(el, 'x'), { id: 'L', path: 'x' }); SW.setAnimLast(null);
    try { for (let t = 1000; t <= 1000 + 1000 / 0.3; t += 1000 / 60) OP.tick(t); return [el.x, CK.driveTime('')]; } finally { CK.CLOCK.rate = 1; CK.CLOCK.live = false; SW.playing.clear(); CK.setClockT(0); }
  };
  CK.CLOCK.live = true;
  const [fast, t1] = at(1); CK.CLOCK.live = true; const [slow, t2] = at(0.25);
  // (a sweep's sine starts from its least)
  const where = t => -10 * Math.cos(2 * Math.PI * 0.3 * t);
  assert.ok(Math.abs(fast - where(t1)) < 0.4 && t1 > 3.2, 'Live: ' + fast + ' at ' + t1);
  assert.ok(Math.abs(slow - where(t2)) < 0.4 && Math.abs(t2 - t1 / 4) < 0.01, 'Slow motion: ' + slow + ' at ' + t2 + ' s of the bench’s time');
  assert.ok(Math.abs(slow) < 0.5 && fast < -9, 'a quarter of the way round, and all of it: ' + slow + ', ' + fast);
});
