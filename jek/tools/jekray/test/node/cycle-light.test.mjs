/* How bright a beam that a drive changes is drawn while the bench is seen moving (TB-17, TB-51): in proportion to its power
   against its own most of the cycle; a beam nothing drives, and every beam in Steady state, as ever. The light itself is
   an amplitude modulator's, (1 + cos(pi V / Vpi)) / 2 of the laser. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine } from '../../headless.mjs';

const E = await engine(), { ELEC } = await import('../../src/engines/elec.js');
const { shownLight, STEADY } = await import('../../src/engines/steady.js'), { cycleLight } = await import('../../src/engines/cycle-light.js');
const { CLOCK, setClockT } = await import('../../src/state/clock.js'), { setLoadGen } = await import('../../src/engines/trace.js');
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, what + ': ' + a + ', not ' + b);
const by = id => E.ST.project.elements.find(e => e.id === id);
let gen = 100;
const load = (change = () => {}, light) => {
  const p = JSON.parse(readFileSync(new URL('../usersim/files/modulated-beam.jekray', import.meta.url)));
  if (light) p.light = light;
  change(id => p.elements.find(e => e.id === id), p); E.EL.loadProject(p); setLoadGen(++gen); E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
};
const seen = (t, rate, f) => { CLOCK.on = new Map(ELEC.driveAll().map(g => [g.id, null])); CLOCK.rate = rate; CLOCK.slow = rate !== 1; setClockT(t / rate); try { E.TRACE.traceScene(); return f(); } finally { CLOCK.on = null; CLOCK.rate = 1; CLOCK.slow = false; setClockT(0); } };
/* what each leg is drawn at now, of its most: [before the modulator, after it] */
const drawn = () => { const L = shownLight(), C = cycleLight(L); return C && L.beams.map((b, i) => [b.x0, b.w, C.beams[i] ? C.beams[i][0] : 1]); };
const after = D => D.filter(d => d[0] > 0), before = D => D.filter(d => d[0] < 0);
const lit = V => (1 + Math.cos(Math.PI * V / 5)) / 2;

test('a modulated beam is drawn in proportion to its power, the beam before the modulator as ever', () => {
  load();
  shownLight();
  assert.equal(cycleLight(shownLight()), null, 'Steady state');
  assert.ok(STEADY.most, 'its most is there from the steady light');
  // 2 V at 1 Hz: all of the light at 0 V, 0.655 of it at a quarter of the cycle, from the first moment shown
  seen(0.25, 1, () => { const D = drawn(); assert.ok(after(D).length); for (const d of after(D)) near(d[2], lit(2), 0.01, 'at its least'); for (const d of before(D)) assert.equal(d[2], 1, 'before the modulator'); });
  seen(0, 1, () => { for (const d of after(drawn())) near(d[2], 1, 1e-6, 'at its most'); });
  seen(0.25, 1, () => { for (const d of after(drawn())) near(d[2], lit(2), 1e-3, 'at its least, its most seen'); });
  seen(0.1, 1, () => { for (const d of after(drawn())) near(d[2], lit(2 * Math.sin(0.2 * Math.PI)), 1e-3, 'between'); });
});
test('rays too, and a laser whose own power is driven (TB-51), the fading of weak light on or off', () => {
  load(() => {}, { rays: true, envelope: false, field: false });
  seen(0, 1, () => cycleLight(shownLight()));
  seen(0.25, 1, () => { const L = shownLight(), C = cycleLight(L), K = L.rays.map((r, i) => (C.rays[i] ? C.rays[i][0] : 1)); near(Math.min(...K), lit(2), 1e-3, 'rays'); });
  for (const byPower of [true, false]) {
    load((el, p) => { Object.assign(el('L'), { modk: 20, ext: true }); p.fibres = [{ a: ['G', 0], b: ['L', 0], wire: true }]; }, { rays: false, envelope: true, field: false, byPower });
    seen(0.25, 1, () => cycleLight(shownLight()));
    seen(0.75, 1, () => { for (const d of drawn()) near(d[2], 0.6 / 1.4, 1e-3, 'the laser at its least'); });
  }
});
test('a drive too quick to be seen leaves its beam as ever; an edited bench begins again', () => {
  load(el => { el('G').f = 1000; });
  shownLight();
  for (const t of [0, 0.1, 0.37]) seen(t, 1, () => { for (const d of drawn()) assert.equal(d[2], 1, 'at its mean'); });
  load(); seen(0, 1, () => cycleLight(shownLight()));
  by('L').power = 0.1;
  seen(0, 1, () => { for (const d of drawn()) near(d[2], 1, 1e-3, 'a tenth of the laser, at its most'); });
});
test('the two moments of a cycle at one level are one light, whichever was traced first: a page that kept the one and its worker that traced the other name it alike', async () => {
  const { popKeyOf, popSources } = await import('../../src/engines/beam-tree.js');
  const { shownBeams } = await import('../../src/engines/travel.js');
  const fresh = i => { load(() => {}, { rays: false, envelope: false, field: true }); return seen(i / 24, 1, () => popKeyOf(shownBeams(), popSources())); };
  let apart = 0;
  // (going up at i, coming down at 12 - i: the sine's two values differ in their last digit)
  for (let i = 1; i < 6; i++) { if (Math.sin(2 * Math.PI * i / 24) !== Math.sin(2 * Math.PI * (12 - i) / 24)) apart++; assert.equal(fresh(i), fresh(12 - i), 'moments ' + i + ' and ' + (12 - i)); }
  assert.ok(apart, 'their levels do differ so');
  assert.notEqual(fresh(1), fresh(2));
});
