/* A sweep's traces kept while it plays (engines/trace.js traceStore) are shown in place of tracing the bench again, so a
   kept trace must be the trace a full recompute gives at that step, whatever the bench went through before it. For every
   example bench: a parameter (the bench's own sweep, or the first part's x) at one value traced from nothing, against
   the trace kept for that value while a sweep plays after other values: the same rays, beams, detectors' light, fibre
   network and particles' scattered light, to the last digit. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DIR, EL, ST, TR, demos, fresh, getPath, hooks, openBench, pick, setParam, shown } from './trace-same.mjs';

const KEPT = [], MISSED = [];
for (const f of demos) {
  test('a kept trace is the full recompute at its step: ' + f, async () => {
    await openBench(JSON.parse(fs.readFileSync(new URL(f, DIR), 'utf8')));
    const P = pick();
    if (!P) return;
    const [el, path, a, b] = P, mid = (a + b) / 2;
    const was = hooks.playing;
    try {
      // the step traced from nothing, with nothing kept
      hooks.playing = () => false;
      setParam(el, path, mid); const want = fresh();
      // a sweep playing: other steps first, then this one (traced and kept), others, and this one again (taken as kept)
      hooks.playing = () => true; TR.dropTraceStore();
      if (!TR.traceStoreOn()) return;                          // (a bench whose traces carry state from one to the next keeps none)
      for (const v of [a, mid, b, a]) { setParam(el, path, v); TR.traceScene(); }
      const hits = TR.traceStoreHits;
      setParam(el, path, mid); TR.traceScene();
      const gotHit = TR.traceStoreHits > hits; if (gotHit) KEPT.push(f); else MISSED.push(f);
      const got = { s: shown(TR.lastTrace), v: [...EL.VSRC.keys()].sort().join() };
      assert.equal(got.v, want.v, 'the sources it made');
      assert.ok(got.s === want.s, 'the trace shown equals a full recompute' + (gotHit ? ' (kept)' : ''));
    } finally { hooks.playing = was; TR.dropTraceStore(); }
  });
}
test('the examples’ sweeps are kept: most benches take their steps’ traces as kept', () => {
  if (process.env.SHOW) console.log('# kept', KEPT.length, 'not', MISSED.join(', '));
  assert.ok(KEPT.length >= 0.75 * demos.length, KEPT.length + ' of ' + demos.length + ' (not: ' + MISSED.join(', ') + ')');
});

/* A full trace made in the trace worker after a change by hand to a slow bench with fibres, circuits, imported bodies or
   particles on it (page/workers.js, kind 'fullany'), taken as the page's own by adoptTraceFrom: only for the bench as it
   is, and then it is what the page would trace itself. */
const ADOPTED = [];
for (const f of demos) {
  test('a full trace from the trace worker is taken only for the bench as it is, and is the full recompute: ' + f, async () => {
    await openBench(JSON.parse(fs.readFileSync(new URL(f, DIR), 'utf8')));
    const P = pick();
    if (!P) return;
    const [el, path, a, b] = P;
    const was = hooks.playing;
    try {
      hooks.playing = () => false;
      setParam(el, path, (a + b) / 2); const want = fresh();
      if (!TR.traceAdoptable()) return;
      const msg = structuredClone({ rest: TR.traceKeyRestNow(), T: TR.lastTrace, ms: TR.lastTraceMs, V: [...EL.VSRC.values()] });
      // the bench moved on since: not taken
      const b0 = getPath(el, path);
      setParam(el, path, a); TR.setLastTraceKey(null); TR.traceScene();
      const other = TR.lastTrace;
      // (a setting the trace does not follow, a fibre network's, leaves its key as it was: the page would not trace again either)
      if (TR.traceKeyRestNow() !== msg.rest) {
        assert.equal(TR.adoptTraceFrom(msg.rest, structuredClone(msg.T), msg.ms, structuredClone(msg.V)), false, 'taken for another bench');
        assert.equal(TR.lastTrace, other);
      }
      // back as it was: taken, and the same as tracing it
      setParam(el, path, b0);
      const took = TR.adoptTraceFrom(msg.rest, msg.T, msg.ms, msg.V);
      if (took) { ADOPTED.push(f); assert.equal(TR.lastTrace, msg.T); assert.equal(TR.lastTraceKey, TR.traceKeyNow(), 'current'); }
      else TR.traceScene();
      assert.equal([...EL.VSRC.keys()].sort().join(), want.v, 'the sources it made');
      assert.ok(shown(TR.lastTrace) === want.s, 'the trace shown equals a full recompute' + (took ? ' (the worker\'s)' : ''));
    } finally { hooks.playing = was; TR.dropTraceStore(); }
  });
}
test('the trace worker\'s full traces are taken on most benches', () => {
  if (process.env.SHOW) console.log('# adopted', ADOPTED.length, 'of', demos.length);
  assert.ok(ADOPTED.length >= 0.7 * demos.length, ADOPTED.length + ' of ' + demos.length);
});
/* A particle's pictures (its scattered field's estimate, its 3D radiation pattern) are made with the trace but are no
   part of the light: ticking one off leaves the trace's key as it was and the trace in use; ticking one on that the
   trace was not made with traces again, once, and the trace then has it. What the bench shows of them follows its ticks. */
test('a particle’s picture ticks are no part of the trace’s key; a trace serves a bench that wants no more pictures than it has', async () => {
  const d = JSON.parse(fs.readFileSync(new URL('optical-tweezers.jekray', DIR), 'utf8'));
  await openBench(d);
  const P = ST.project.elements.find(e => e.type === 'particle');
  assert.ok(P, 'the example has a particle');
  P.scatLight = true; P.scatField = true; P.scatShape3d = false;
  TR.setLastTraceKey(null); TR.traceScene();
  const fan = () => ((TR.lastTrace.scat && TR.lastTrace.scat.fans) || []).find(F => F.part === P.id);
  assert.ok(fan(), 'the particle is in the light');
  const k0 = TR.traceKeyNow(), n0 = TR.traceCount, T0 = TR.lastTrace;
  assert.ok(fan().field, 'made with its field picture');
  P.scatField = false; TR.traceScene();
  assert.equal(TR.traceKeyNow(), k0, 'the key as it was');
  assert.equal(TR.traceCount, n0, 'nothing traced');
  assert.ok(TR.lastTrace === T0 && !fan().field && fan().fieldKept, 'the same trace, the picture not shown, kept');
  P.scatField = true; TR.traceScene();
  assert.ok(TR.traceCount === n0 && fan().field, 'shown again, nothing traced');
  P.scatShape3d = true; TR.traceScene();
  assert.equal(TR.traceCount, n0 + 1, 'a picture it was not made with: traced once');
  assert.ok(fan().lobe && fan().field, 'and it has both');
  TR.traceScene(); assert.equal(TR.traceCount, n0 + 1);
});

/* a rod tilted by t and by t + 180 degrees is one rod: one key for its scattering, so one answer solved and kept for both */
test('a particle’s scattering is keyed by its tilt within half a turn: t and t + 180 are one answer', async () => {
  const SC = await import('../../src/engines/scatter.js');
  await openBench(JSON.parse(fs.readFileSync(new URL('optical-tweezers.jekray', DIR), 'utf8')));
  const P = ST.project.elements.find(e => e.type === 'particle');
  P.trapShape = 'cylinder'; P.trapLen = 400;
  const key = t => { P.trapTilt = t; TR.setLastTraceKey(null); TR.traceScene(); return SC.scatterPrep(P).key; };
  const k48 = key(48);
  assert.equal(key(-132), k48, '48 and -132');
  assert.equal(key(228 - 360), k48);
  assert.notEqual(key(138), k48, 'a quarter turn on is another rod');
  assert.equal(key(180), key(0)); assert.equal(key(-180), key(0));
  for (const [t, c] of [[48, 48], [-132, 48], [156, 156], [-24, 156], [180, 0], [-180, 0], [0, 0], [90, 90], [-90, 90]]) assert.equal(SC.scatTilt({ trapTilt: t }), c, 'tilt ' + t);
});
