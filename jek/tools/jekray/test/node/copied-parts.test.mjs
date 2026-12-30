/* A line of parts copied beside itself (SP-178): the two splitter cubes overlap, and a beam goes to and fro between their
   faces, asking at each for the same few shares of itself. The share of an uncut beam in a region is worked out once
   (engines/beam-cut.js regionShare), and an outline's distance is looked for no further than it can matter (regionAt,
   bodyShadow): the light is, to the last digit, what it was with neither. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openBench, engine } from '../../headless.mjs';
await engine();
const TR = await import('../../src/engines/trace.js');
const ST = await import('../../src/state/project.js');
const { facetBody, facetsMet, wayAxes } = await import('../../src/engines/beam-cut.js');
const { frame } = await import('../../src/core/mask.js');
const { elementSurfaces } = await import('../../src/core/stl.js');
const { screenStats } = await import('../../src/engines/screen-stats.js');

const d = JSON.parse(fs.readFileSync(new URL('../usersim/files/forty.jekray', import.meta.url), 'utf8'));
d.elements = d.elements.slice(0, 8);
d.elements.push(...d.elements.map(e => ({ ...structuredClone(e), id: e.id + 'c', name: e.name + ' copy', x: e.x + 5, y: e.y - 5 })));
/* what fn does, and how many exponentials it took: a share told by squares takes one a square */
function counted(fn) {
  const exp = Math.exp; let n = 0;
  Math.exp = x => { n++; return exp(x); };
  try { return [fn(), n]; } finally { Math.exp = exp; }
}
const near = (a, b, rel = 1e-12) => assert.ok(Math.abs(a - b) <= rel * Math.abs(b), a + ' for ' + b);
test('copied parts: the light and the readings are what they were with every share worked out anew', async () => {
  await openBench(d);
  const shown = () => { TR.dropTraceStore(); TR.setLastTraceKey(null); TR.traceScene(); return JSON.stringify([TR.lastTrace.beams, TR.lastTrace.screens], (k, v) => (typeof v === 'function' ? undefined : v)); };
  const first = shown();
  assert.ok(first === shown(), 'traced again, from the shares kept');
  // (read on a build without them: main at 8eb9612e, a face's loss averaged over the beam's own two widths, RB-76; and again since light that goes past
  // a part meets another whose face lies in its plane, as these cubes' do, RB-80: 981 beams for 887, a hundred-thousandth more light on the screen)
  assert.equal(TR.lastTrace.beams.length, 981);
  near(TR.lastTrace.beams.reduce((a, b) => a + b.w, 0), 28.747702762744186);
  // (0.3569 until beams cut alike add as fields, SP-130: the two cubes' splitting faces lie in one plane, and the light that goes
  // to and fro between them, cut at one edge, comes in seven passes of one path. Read with regionShare keeping nothing; to 1e-10, as its
  // passes are added in another order since engines/face-sum.js)
  near(ST.project.elements.filter(e => e.type === 'screen').map(e => screenStats(e)).find(Boolean).power, 0.43608106091105403, 1e-10);
});
test('the share of a beam on a cube’s faces is worked out once, and another width’s is its own', () => {
  const cube = ST.project.elements.find(e => e.type === 'cube'), S = elementSurfaces(cube).map(s => Object.assign(s, { f: s.lf ? TR.subFrame(frame(cube), s.lf) : frame(cube) })), B = facetBody(cube, S, 0), X = wayAxes(1, 0, 0), C = B.C, P = [C[0] - 50, C[1] + 9.7, C[2]];
  const ask = w => counted(() => JSON.stringify(facetsMet(B, P, X, w, null, null).faces.map(f => [f.share, f.t])));
  const [a, n] = ask(1), [b, m] = ask(1), [c, k] = ask(1.1);
  assert.ok(n > 200 && k > 200, 'told by squares: ' + n + ' and ' + k);
  assert.equal(b, a); assert.notEqual(c, a);
  assert.ok(m < 5, 'asked again it takes ' + m + ' of ' + n);
});
