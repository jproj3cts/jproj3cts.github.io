/* While a sweep plays in the diffracted field, a photodiode's and a fibre tip's light comes from the field worker a
   moment after the step is on show. What is read meanwhile is of the step before: it is given as pending, and is never
   kept as that step's own, however many steps the sweep has, nor when the sweep is paused. Here the page's side runs
   with a stand-in for the worker, which takes the bench as it was when asked and answers when told to. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();
const { hooks } = await import('../../src/core/hooks.js');
const PD = await import('../../src/engines/pd-cavity.js'), DF = await import('../../src/engines/diffraction.js'), BT = await import('../../src/engines/beam-tree.js');
const CL = await import('../../src/engines/scatter-cavity.js'), SS = await import('../../src/engines/sweep-store.js'), RO = await import('../../src/engines/detector.js');
const { studyNow } = await import('../../src/core/study.js');
const TR = E.TRACE, by = id => E.ST.project.elements.find(e => e.id === id), none = { fieldWorker: hooks.fieldWorker, fwRequest: hooks.fwRequest };

const work = (kind, a) => {
  const el = by(a.id), J = DF.popScreenPrep(el);
  if (kind === 'face') return PD.faceFieldJob(el);
  assert.equal(kind, 'detector');
  return J ? { key: J.key + '|' + el.length + CL.cavLoadKey(), r: PD.detectorField(el, BT.popRun(TR.lastTrace.beams, J.srcs, { keep: J.keep })) } : null;
};
const queue = [];
const page = () => { PD.setAnswersHere(false); Object.assign(hooks, { fieldWorker: () => true, fwRequest: (kind, slot, args) => { hooks.fieldWorker = () => null; let v; try { v = work(kind, args); } finally { hooks.fieldWorker = () => true; } return new Promise(r => queue.push(() => r(v))); } }); };
const alone = () => { PD.setAnswersHere(true); Object.assign(hooks, none); queue.length = 0; };
const answer = async () => { while (queue.length) queue.shift()(); await new Promise(r => setTimeout(r, 0)); };

const N = 24, steps = Array.from({ length: N }, (_, i) => 0.2 + 2.8 * i / (N - 1)), w0 = 0.5;
const iris = { type: 'stop', id: 'I', name: 'Iris', x: 0, y: 0, angle: 0, aperture: 1, sweeps: { aperture: { min: 0.2, max: 3 } } };
const laser = { type: 'source', id: 'S', name: 'Laser', x: -60, y: 0, angle: 0, wavelength: 633, gauss: true, w0, width: 2 * w0, rays: 7, power: 1, pol: 'p' };
const open = end => openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, elements: [laser, iris, end] });
/* the page's step: the sweep's value set, and the step's own trace, kept from the cycle before unless its key has changed */
const kept = new Map();
const show = a => {
  by('I').aperture = a; TR.setLastTraceKey(null);
  const key = a + '|' + PD.faceFieldGen;
  if (by('F') || !kept.has(a)) { if (!kept.has(key)) { TR.traceScene(); kept.set(key, TR.lastTrace); } TR.setLastTrace(kept.get(key)); if (!by('F')) kept.set(a, TR.lastTrace); } else TR.setLastTrace(kept.get(a));
};
const run = () => SS.stepRunBegin([['I', 'aperture']], N, (k, i) => steps[i], 'test');

test('an iris swept before a photodiode: each step reads 1 - exp(-2a^2/w^2), or says it is being worked out', async () => {
  await open({ type: 'detector', id: 'D', name: 'Det', x: 40, y: 0, angle: 180, length: 10, material: 'custom', resp: 1 });
  kept.clear(); page(); run();
  try {
    const right = a => 1 - Math.exp(-2 * (a / 2) ** 2 / (w0 * w0));
    let done = 0;
    for (let cycle = 0; cycle < 6; cycle++) {
      done = 0;
      for (const a of steps) {
        show(a);
        // (read more than once while it is on show, as the page does)
        for (let k = 0; k < 2; k++) {
          const r = E.FF.detectorReading(by('D')), S = RO.pdSignal(by('D'));
          assert.equal(!!S.pending, !!r.pending);
          // (a study or an export asks for the step's own, there and then)
          if (r.pending && cycle === 0 && a === steps[4]) assert.ok(Math.abs(studyNow(() => E.FF.detectorReading(by('D'))).mw - right(a)) < 0.01, 'asked for now');
          if (r.pending) continue;
          assert.ok(Math.abs(r.mw - right(a)) < 0.01, `cycle ${cycle}, iris ${a}: ${r.mw}, not ${right(a)}`);
          if (!k) done++;
        }
        // the worker is slower than the steps: it answers at every third
        if (steps.indexOf(a) % 3 === cycle % 3) await answer();
      }
    }
    assert.equal(done, N, 'every step answered for by the end, and kept');
    // paused on a step the worker had not reached: right as soon as it answers
    by('D').y = 0.1; kept.clear(); show(steps[5]);
    assert.ok(E.FF.detectorReading(by('D')).pending, 'moved: pending');
    show(steps[9]); assert.ok(E.FF.detectorReading(by('D')).pending);
    for (let k = 0; k < 3; k++) { await answer(); E.FF.detectorReading(by('D')); }
    const r = E.FF.detectorReading(by('D'));
    assert.ok(!r.pending && Math.abs(r.mw - right(steps[9])) < 0.01, 'paused: ' + r.mw + ', ' + r.pending);
  } finally { alone(); SS.stepInvalidate('file'); }
});

test('the same before a fibre tip: its coupling is the step\u2019s own, or pending, and so is the fibre\u2019s photodetector', async () => {
  await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, elements: [laser, iris, { type: 'fibre', id: 'F', name: 'Tip', x: 40, y: 0, angle: 180, coll: 11, length: 6 },
    { type: 'fcomp', kind: 'pd', id: 'P', name: 'PD', x: 60, y: 40 }], fibres: [{ id: 'f1', a: ['F', 0], b: ['P', 0] }] });
  alone();
  const want = steps.map(a => { by('I').aperture = a; TR.setLastTraceKey(null); TR.traceScene(); return [E.FF.fibreCoupling(by('F')).mw, RO.pdNetMw(by('P'))]; });
  assert.ok(want[N - 1][1] > 5 * want[0][1], 'the sweep changes it: ' + want[0] + ' to ' + want[N - 1]);
  by('F').y = 1e-9;                                    // (another bench to the worker, the same to the eye)
  kept.clear(); page(); run();
  try {
    let done = 0;
    for (let cycle = 0; cycle < 5; cycle++) {
      done = 0;
      for (const a of steps) {
        const i = steps.indexOf(a);
        show(a);
        const late = E.FF.facePending(by('F')), r = E.FF.fibreCoupling(by('F'));
        assert.equal(!!RO.pdSignal(by('P')).pending, late, 'cycle ' + cycle + ', step ' + i);
        if (!late) { done++; assert.ok(Math.abs(r.mw - want[i][0]) < 1e-6 && Math.abs(RO.pdNetMw(by('P')) - want[i][1]) < 1e-6, `cycle ${cycle}, iris ${a}: ${r.mw}, ${RO.pdNetMw(by('P'))}, not ${want[i]}`); }
        if (i % 2 === cycle % 2) await answer();
      }
    }
    assert.equal(done, N, 'every step answered for by the end, and kept');
  } finally { alone(); SS.stepInvalidate('file'); }
});
