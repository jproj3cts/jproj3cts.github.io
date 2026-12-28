/* One Play for all that moves, a drive paused by itself, Slow motion's words and its cycle, and a screen's map drawn to one
   scale through a drive's cycle (TB-41, TB-18, TB-60). The bench: a laser through two amplitude modulators, each passing
   (1 + cos(pi V / 5)) / 2 of its light, at 1 Hz and 1.7 Hz unless said. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';

const E = await engine(), { ELEC, shownReading, signalOf } = await import('../../src/engines/elec.js');
const D = await import('../../src/ui/drives.js'), { CLOCK, setClockT, clockT, benchView, viewTime, drivesRest } = await import('../../src/state/clock.js');
const { holdScale } = await import('../../src/ui/plots.js'), { timeList, commandFind } = await import('../../src/ui/commands.js'), { playing } = await import('../../src/ui/sweeps.js');
const { shownLight } = await import('../../src/engines/steady.js'), { cycleLight } = await import('../../src/engines/cycle-light.js');
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, (what || '') + ': ' + a + ', not ' + b);
const by = id => E.ST.project.elements.find(e => e.id === id), lit = V => (1 + Math.cos(Math.PI * V / 5)) / 2;
const load = (f1 = 1, f2 = 1.7, sweeps) => {
  const eom = (id, x) => ({ type: 'eom', id, name: id, x, y: 0, angle: 0, length: 6, emode: 'amplitude', bias: 0, beta: 0, loss: 0, vpi: 5 }), sig = (id, f, x) => ({ type: 'elec', kind: 'sig', id, name: id, x, y: 90, wave: 'sine', f, amp: 2, offset: 0 });
  E.EL.loadProject({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, elements: [{ type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, gauss: true, w0: 0.3, wavelength: 1064, power: 1, pol: 's', ...(sweeps ? { sweeps } : {}) }, eom('M', 0), eom('N', 50), { type: 'detector', id: 'P', name: 'P', x: 150, y: 0, angle: 180, length: 10, bandwidth: 1e6 }, sig('G', f1, 0), ...(f2 ? [sig('H', f2, 50)] : [])],
    fibres: [{ a: ['G', 0], b: ['M', 0], wire: true }, ...(f2 ? [{ a: ['H', 0], b: ['N', 0], wire: true }] : [])] });
  playing.clear(); CLOCK.on = new Map(); drivesRest(); CLOCK.at = null; CLOCK.cycle = 4; setClockT(0); E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
};
const at = t => { setClockT(t); E.TRACE.traceScene(); }, mw = () => shownReading(by('P')).mw, V = (f, t) => 2 * Math.sin(2 * Math.PI * f * t);

test('a drive paused by itself is held at its level of that moment, and the other goes on', () => {
  load(); D.setView('live'); at(0.15);
  near(mw(), lit(V(1, 0.15)) * lit(V(1.7, 0.15)), 1e-4, 'both moving');
  D.drivePauseOne('G'); E.TRACE.traceScene();
  near(mw(), lit(V(1, 0.15)) * lit(V(1.7, 0.15)), 1e-4, 'at the moment it is paused nothing jumps');
  for (const t of [0.2, 0.4, 0.55]) { at(t); near(mw(), lit(V(1, 0.15)) * lit(V(1.7, t)), 1e-4, 'the other alone at ' + t + ' s'); }
  assert.equal(D.drivesHeld(), false); assert.equal(D.benchPlays(), true);
  // (and let go, it is where the clock has it)
  D.drivePlayOne('G'); at(0.7); near(mw(), lit(V(1, 0.7)) * lit(V(1.7, 0.7)), 1e-4, 'both again');
  // both paused, one after the other, then one alone played
  D.drivePauseOne('G'); const vG = V(1, 0.7); at(0.9); D.drivePauseOne('H'); assert.equal(D.drivesHeld(), true);
  D.drivePlayOne('H'); at(1.3); near(mw(), lit(vG) * lit(V(1.7, 1.3)), 1e-4, 'G still held');
  D.drivesPause(); D.drivePlayOne('G'); const vH = V(1.7, 1.3); at(1.55); near(mw(), lit(V(1, 1.55)) * lit(vH), 1e-4, 'H held in its turn');
  // the bench's own Play lets all of them go
  D.pauseBench(); D.playBench(); at(1.8); near(mw(), lit(V(1, 1.8)) * lit(V(1.7, 1.8)), 1e-4, 'Play');
  assert.equal(CLOCK.hold.size, 0);
});
test('a held drive is a steady level in what the photodiode gives out, and a chopper stands as it was', () => {
  load(); D.setView('live'); at(0.15); D.drivePauseOne('G');
  const tones = () => { const S = ELEC.detSignal(by('P')); return S.tones.filter(t => !t.incoh).map(t => +t.f.toFixed(3)); };
  assert.ok(tones().length && tones().every(f => Math.abs(f / 1.7 - Math.round(f / 1.7)) < 1e-6), 'the other’s harmonics alone: ' + tones());
  D.setView('steady'); assert.equal(CLOCK.hold.size, 0, 'Steady state averages every drive');
  E.EL.loadProject({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, elements: [{ type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, gauss: true, w0: 0.3, wavelength: 1064, power: 1, pol: 's' }, { type: 'chopper', id: 'C', name: 'C', x: -50, y: 0, angle: 0, f: 1, duty: 50, phase: 0 }, { type: 'eom', id: 'M', name: 'M', x: 0, y: 0, angle: 0, length: 6, emode: 'amplitude', bias: 0, beta: 0, loss: 0, vpi: 5 }, { type: 'detector', id: 'P', name: 'P', x: 150, y: 0, angle: 180, length: 10, bandwidth: 1e6 }, { type: 'elec', kind: 'sig', id: 'G', name: 'G', x: 0, y: 90, wave: 'sine', f: 1.7, amp: 2, offset: 0 }], fibres: [{ a: ['G', 0], b: ['M', 0], wire: true }] });
  drivesRest(); setClockT(0); D.setView('live');
  at(0.7); near(mw(), 0, 1e-9, 'shut'); D.drivePauseOne('C'); at(1.2); near(mw(), 0, 1e-9, 'and still, when it would be open');
  D.drivePlayOne('C'); at(1.2); near(mw(), lit(V(1.7, 1.2)), 1e-4, 'open'); D.drivePauseOne('C'); at(1.7); near(mw(), lit(V(1.7, 1.7)), 1e-4, 'and still, when it would be shut');
});
test('Play: Live, or Slow motion where nothing is slow enough to be seen in Live; the sweeps with it', () => {
  load(1000, 0); D.playBench(); assert.equal(benchView(), 'slow', 'a 1 kHz drive alone');
  load(1, 0); D.playBench(); assert.equal(benchView(), 'live', '1 Hz');
  load(1000, 1); D.playBench(); assert.equal(benchView(), 'live', 'one of them slow');
  load(1000, 0, { x: { min: -101, max: -99, freq: 0.5, phase: 0, wave: 'sine' } }); D.playBench();
  assert.equal(benchView(), 'live', 'a sweep, which Live shows'); assert.equal(playing.size, 1, 'the sweep plays'); assert.equal(D.benchPlays(), true);
  D.pauseBench(); assert.equal(playing.size, 0); assert.equal(D.drivesHeld(), true); assert.equal(D.benchPlays(), false);
});
test('Slow motion in words, its cycle of 2, 4 or 8 s, and the moment it is paused at', () => {
  load(1, 0); D.setView('slow');
  assert.equal(D.slowSaid(), '4 \u00d7 slower: 1 s here is 250 ms on the bench');
  setClockT(2.48); D.drivesPause(); assert.equal(D.momentSaid(), '0.62 s');
  const m = viewTime(); D.setCycle(8); assert.equal(D.slowSaid(), '8 \u00d7 slower: 1 s here is 125 ms on the bench'); near(viewTime(), m, 1e-12, 'the moment paused at stays');
  D.setCycle(2); assert.equal(D.slowSaid(), '2 \u00d7 slower: 1 s here is 500 ms on the bench'); near(viewTime(), m, 1e-12);
  D.drivesPlayAll(); near(viewTime(), m, 1e-12, 'and it goes on from there'); D.setCycle(4); near(viewTime(), m, 1e-12, 'playing, too');
  load(2e7, 0); D.setView('slow'); assert.equal(D.slowSaid(), '80 million \u00d7 slower: 1 s here is 12.5 ns on the bench');
  load(0.1, 0); D.setView('slow'); assert.equal(D.slowSaid(), 'Not slowed: 1 s here is 1 s on the bench');
  load(); const found = commandFind('slow motion', timeList()); assert.equal(found[0].label, 'Slow motion'); assert.equal(found.length, 4); assert.equal(found[0].off, false);
  found[1].run(); assert.equal(benchView(), 'slow'); assert.equal(CLOCK.cycle, 2);
  D.setView('steady');
});
test('a screen’s map keeps one scale through a drive’s cycle, paused too, and begins again with the bench or the view', () => {
  load(); const el = by('P'); D.setView('live');
  assert.deepEqual([1, 5, 2].map(v => holdScale(el, 'map', v)), [1, 5, 5]);
  assert.equal(holdScale(el, 'map', 9, 1, true), 5, 'a map of the bench before sets no scale');
  D.drivesPause(); assert.equal(holdScale(el, 'map', 2), 5, 'paused');
  // (light, not light for each mW: a laser at half its power is drawn half as bright)
  assert.equal(holdScale(el, 'map', 5, 0.5), 10);
  D.setView('steady'); assert.equal(holdScale(el, 'map', 2), 2, 'Steady state');
  D.setView('live'); holdScale(el, 'map', 5); by('S').power = 0.1; assert.equal(holdScale(el, 'map', 0.5), 0.5, 'another bench');
  D.setView('steady');
});
