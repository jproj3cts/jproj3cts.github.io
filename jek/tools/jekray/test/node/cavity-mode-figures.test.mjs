/* A cavity's finesse by its own mode (SP-101): Fox and Li's two flat mirrors, 99.99% and 100%, a millimetre across at a Fresnel
   number of 1, spill about 32% of the light past their edges a round trip. The card gave the coatings' finesse alone, 62,829.
   The reference: the round trip as an integral over the mirrors (Fresnel's, for light with no angle in it), its largest
   eigenvalue by quadrature at 600 points: 31.97% lost, a finesse of 16.28, a line of 23.3 MHz. (The field engine's grid gives 31.39%, 16.65 and 22.8 MHz) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openBench, engine } from '../../headless.mjs';

const E = await engine(), CV = await import('../../src/engines/cavity.js'), BT = await import('../../src/engines/beam-tree.js');
const solve = async name => {
  const b = JSON.parse(fs.readFileSync(new URL('../../../demos/' + name + '.jekray', import.meta.url), 'utf8')); b.light = { rays: false, envelope: false, field: true };
  const B = await openBench(b); B.trace(); BT.popRun(E.TRACE.lastTrace.beams, E.EL.allSources());
  const c = CV.findCavities()[0], S = CV.cavSolved.get(c.id); return { c, S, M: CV.cavByMode(c, CV.cavCold(S, c.gained)) };
};
const near = (a, b, rel, what) => assert.ok(Math.abs(a / b - 1) < rel, what + ': ' + a + ' for ' + b);

test('a cavity its mirrors\u2019 edges cut has the finesse and line of its mode, not of its coatings', async () => {
  const { c, M } = await solve('fox-li');
  near(c.finesse, 62829, 1e-3, 'the coatings\u2019 finesse');
  assert.ok(M, 'its mode loses more than they take');
  near(1 - M.kept, 0.31974, 0.03, 'lost a round trip'); near(M.finesse, 16.283, 0.03, 'finesse'); near(M.linewidth, 23.309e6, 0.03, 'line, Hz'); near(M.buildup, 3.257e-3, 0.05, 'build-up');
});
test('a cavity whose mirrors are wide enough keeps the coatings\u2019 figures, and an unsolved one has no others', async () => {
  for (const name of ['fabry-perot', 'laser-threshold']) { const { c, S, M } = await solve(name); assert.ok(S && c.finesse > 0, name); assert.equal(M, null, name); }
  const { c } = await solve('fox-li'); assert.equal(CV.cavByMode(c, null), null);
});
