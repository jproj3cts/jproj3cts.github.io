/* What is kept of a bench while a sweep plays has each mounted optic at rest with its holder: a mirror's angle swept, its mount
   and its post were kept where the play had them, and Undo of a deletion as it played left them there for good. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine } from '../../headless.mjs';

const E = await engine(), S = await import('../../src/ui/sweeps.js'), T = await import('../../src/ui/tabs.js'), { setParam, getPath } = await import('../../src/state/params.js');
const { shareData } = await import('../../src/io/share.js');
const name = 'Fixed mirror', P = () => E.ST.project, mirror = () => P().elements.find(e => e.name === name);
const demo = JSON.parse(readFileSync(new URL('../../../demos/michelson.jekray', import.meta.url)));
/* every body of the mirror's holder: its place and way, and the mirror's own */
const stand = els => { const o = els.find(e => e.name === name); return new Map(els.filter(e => e.group === o.group).map(e => [e.stock ? e.stock.piece + (e.stock.adj || '') : 'mirror', [e.x, e.y, e.z || 0, e.angle || 0, e.tip || 0]])); };
const same = (was, els, what) => { const now = stand(els); assert.deepEqual([...now.keys()].sort(), [...was.keys()].sort(), what); for (const [k, p] of was) now.get(k).forEach((v, i) => assert.ok(Math.abs(v - p[i]) < 2e-6, what + ': the ' + k + ' at ' + now.get(k) + ', not ' + p)); };
const open = (path, min, max) => { S.stopAll(); const d = structuredClone(demo); d.light = { rays: false, envelope: true, field: false }; E.EL.loadProject(d); E.TRACE.setLastTraceKey(null); E.TRACE.traceScene(); mirror().sweeps = { [path]: { min, max, freq: 0.5, phase: 0, wave: 'sine' } }; };
/* the play's next step, as its tick takes it */
const step = (path, v) => { setParam(mirror(), path, v); S.sweepMoved(mirror(), path); E.TRACE.traceScene(); };
const written = () => ({ file: S.benchToSave().elements, link: shareData().elements, undo: JSON.parse(T.snapshot()).e });

for (const [path, min, max, at] of [['angle', -105, -75, -101.3], ['angle', -92, -88, -91.1], ['x', -10, 10, 3.7], ['y', 80, 100, 86], ['z', 73, 77, 74.2], ['held.post', -120, -60, -99], ['tip', -2, 2, 1.3]])
  test('a mirror’s ' + path + ' swept from ' + min + ' to ' + max + ': what is written as it plays has its holder at rest, and the bench plays on', () => {
    open(path, min, max); const rest = stand(P().elements);
    S.play(mirror(), path);
    for (const v of [at, (at + max) / 2, at]) {
      step(path, v); const live = stand(P().elements), W = written();
      assert.ok([...rest].some(([k, p]) => k !== 'mirror' && p.some((q, i) => Math.abs(q - live.get(k)[i]) > 0.01)), 'the play moves the holder');
      for (const [k, els] of Object.entries(W)) if (els) same(rest, els, k);
      same(live, P().elements, 'the bench itself');
    }
    // opened again, and set where it began: as it was
    const file = JSON.parse(JSON.stringify(S.benchToSave()));
    // a part deleted and put back, as it plays; then stopped, and put back where it began
    T.checkpoint(); P().elements = P().elements.filter(e => e.name !== 'Moving mirror'); step(path, (at + min) / 2); T.undo();
    assert.ok(P().elements.some(e => e.name === 'Moving mirror')); step(path, at);
    for (const [k, els] of Object.entries(written())) if (els) same(rest, els, k + ' after Undo');
    const v0 = S.benchToSave().elements.find(e => e.name === name); S.stopAll();
    setParam(mirror(), path, getPath(v0, path)); E.TRACE.traceScene(); same(rest, P().elements, 'put back after Undo');
    E.EL.loadProject(file); E.TRACE.traceScene(); same(rest, P().elements, 'the file opened');
  });
test('a script’s bench taken up as the sweep plays, and a mirror turned by a drive on Play: its holder at rest in what is written', async () => {
  open('angle', -105, -75); const rest = stand(P().elements);
  S.play(mirror(), 'angle'); step('angle', -101.3);
  T.adoptBench(JSON.parse(JSON.stringify(E.EL.serialize()))); step('angle', -83);
  for (const [k, els] of Object.entries(written())) if (els) same(rest, els, k + ' after a script');
  S.stopAll();
  const { portsOf } = await import('../../src/engines/fibre.js'), { elecExtra } = await import('../../src/engines/elec.js');
  const D = await import('../../src/ui/drives.js'), { CLOCK, setClockT } = await import('../../src/state/clock.js'), d = structuredClone(demo);
  d.light = { rays: false, envelope: true, field: false }; const m = d.elements.find(e => e.name === name); Object.assign(m, { steer: true, steerK: 1 });
  d.elements.push({ type: 'elec', kind: 'sig', id: 'G', name: 'G', x: 40, y: 150, wave: 'sine', amp: 5, f: 1, offset: 0 });
  E.EL.loadProject(d); const at = portsOf(mirror()).length - elecExtra(mirror()).length;      // (its turn input, after its optical port)
  E.EL.loadProject(Object.assign({}, d, { fibres: [{ a: ['G', 0], b: [m.id, at], wire: true }] })); CLOCK.on = new Map(); setClockT(0); D.setView('live'); D.playBench(); E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
  const still = stand(P().elements), key = () => JSON.stringify(E.TRACE.lastTrace.beams.map(b => [b.x0, b.y0, b.dx])), k0 = key();
  setClockT(0.23); E.TRACE.traceScene(); assert.notEqual(key(), k0, 'the drive turns the light');
  for (const [k, els] of Object.entries(written())) if (els) same(still, els, k + ' as a drive plays');
  D.pauseBench(); setClockT(0);
});
