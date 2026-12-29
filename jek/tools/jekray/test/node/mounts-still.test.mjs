/* A study that tries a part in other places leaves the bench as it found it, the mounts with it: after the aberration plot,
   a scan and tolerance trials every part of the example stands where it stood, to a nanometre, however often they are run. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine } from '../../headless.mjs';

const E = await engine(), { aberrations } = await import('../../src/engines/pd-cavity.js'), O = await import('../../src/ui/optimise.js');
const load = name => { E.EL.loadProject(JSON.parse(readFileSync(new URL('../../../demos/' + name + '.jekray', import.meta.url)))); E.TRACE.setLastTraceKey(null); E.TRACE.traceScene(); };
const el = id => E.ST.project.elements.find(e => e.id === id || e.name === id);
const stand = () => new Map(E.ST.project.elements.map(e => [e.id, [e.x, e.y, e.z || 0, e.angle || 0, e.tip || 0, e.roll || 0]]));
const same = (a, what) => { const b = stand(); assert.equal(b.size, a.size); for (const [id, p] of a) b.get(id).forEach((v, k) => assert.ok(Math.abs(v - p[k]) < 2e-6, what + ' left ' + el(id).name + ' at ' + b.get(id) + ', not ' + p)); };
const run = g => { let r = g.next(); while (!r.done) r = g.next(); return r.value; };

test('the aberration plot moves no mount, a field angle being the light’s and not the laser’s', () => {
  load('lens-aberrations');
  const was = stand();
  for (let i = 0; i < 3; i++) { el('scr').abN = 5 + 2 * i; const A = aberrations(el('scr')); assert.ok(A && A.fields.every(f => f.ok)); E.TRACE.traceScene(); same(was, 'plot ' + (i + 1)); }
});
test('nor does a scan of a mirror’s angle or place, or tolerance trials of them, once done', () => {
  load('michelson');
  const M = el('Moving mirror'), S = el('Output port'), was = stand();
  for (const path of ['angle', 'x', 'y']) {
    const v = M[path] || 0; (M.sweeps = M.sweeps || {})[path] = { min: v - 1, max: v + 1, freq: 1 };
    run(O.scanGen(M, path, S, 'power', 5)); E.TRACE.traceScene(); same(was, 'a scan of ' + path);
  }
  run(O.monteCarloGen([[M, 'angle'], [M, 'x']], S, 'power', 6)); E.TRACE.traceScene(); same(was, 'the trials');
});
