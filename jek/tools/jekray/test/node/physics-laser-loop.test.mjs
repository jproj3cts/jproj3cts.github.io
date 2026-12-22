/* A lasing cavity's own light (RB-5) and the polarisation it lases in (RB-17). The steady state's circulating beam is
   traced once round the loop at the saturated gain: inside it carries the power Rigrod's solve has there, and what
   comes out through the output coupler is that solve's output, now read by the detector from the light itself. A
   window at Brewster's angle costs p nothing, so the cavity lases in p whatever the seed's polarisation; uncoated and
   square to the beam, its four faces' Fresnel loss stops it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { findCavities, laserState } = await import('../../src/engines/cavity.js');

const demo = () => JSON.parse(readFileSync(new URL('../../../demos/laser-threshold.jekray', import.meta.url), 'utf8'));
const run = doc => { doc.sweeps = null; for (const e of doc.elements) e.sweeps = {}; loadProject(doc); TRACE.setLastTraceKey(null); TRACE.traceScene(); const c = findCavities()[0]; return { c, L: c && laserState(c), T: TRACE.lastTrace }; };

test('the light inside a lasing cavity carries the steady state\u2019s power, and its output is the detector\u2019s reading', () => {
  const { c, L, T } = run(demo());
  assert.ok(L && L.above && L.P > 0, 'it lases');
  const id = 'laser~' + c.id, mine = T.beams.filter(b => b.src === id);
  assert.ok(mine.length >= 4, 'the circulating light is traced: ' + mine.length + ' beams');
  // the strongest of its beams is the power arriving at the output coupler, the most anywhere in the loop
  const top = Math.max(...mine.map(b => b.lmw * b.w)) * 1e-3;
  assert.ok(Math.abs(top / L.P - 1) < 1e-3, 'inside: ' + top + ' W for ' + L.P);
  // the output: the light through the output coupler, as the solve has it
  const oc = L.outs.reduce((a, b) => b.T > a.T ? b : a), out = mine.filter(b => b.x0 > 100 + 1e-6).reduce((a, b) => Math.max(a, b.lmw * b.w), 0) * 1e-3;
  assert.ok(Math.abs(out / oc.P - 1) < 1e-3, 'out: ' + out + ' W for ' + oc.P);
  assert.ok(top / out > 15, 'many times the output inside');
});

const withWindow = (deg, pol) => {
  const d = demo();
  for (const e of d.elements) { if (e.type === 'gain') e.g0 = 1.1; if (e.type === 'source') { e.pol = pol; } }
  d.elements.push({ type: 'lens', id: 'W', name: 'Window', x: 60, y: 0, angle: deg, diameter: 25.4, surfaces: [{ R: null }, { R: null }], gaps: [3], materials: [{ glass: 'N-BK7' }] });
  return run(d);
};
test('a cavity with a window at Brewster\u2019s angle lases in p, whatever the seed\u2019s polarisation', () => {
  const want = Math.log(0.99 * 0.95);
  const S = withWindow(56.4, 's'), P = withWindow(56.4, 'p');
  for (const [name, R] of [['s seed', S], ['p seed', P]]) {
    assert.ok(R.L && R.L.above && R.L.P > 0, name + ': it lases');
    assert.ok(Math.abs(R.L.lnPassive - want) < 2e-3, name + ': the loss is the mirrors\u2019 alone, ' + R.L.lnPassive + ' for ' + want);
  }
  assert.ok(Math.abs(S.L.P / P.L.P - 1) < 1e-6, 'the same power either way: ' + S.L.P + ', ' + P.L.P);
  // its light is p
  const v = TRACE.lastTrace.beams.find(b => b.src === 'laser~' + P.c.id);
  const J = v.J, s2 = J[0] ** 2 + J[1] ** 2, p2 = J[2] ** 2 + J[3] ** 2;
  assert.ok(p2 > 1e3 * s2, 'p: ' + JSON.stringify(J));
  // square to the beam, the uncoated window's four faces a round trip stop it
  const N = withWindow(0, 's');
  assert.ok(N.L && !N.L.above, 'at normal incidence it does not lase');
});
