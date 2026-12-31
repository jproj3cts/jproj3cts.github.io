/* While a part of a bench slow to trace is dragged, the trace worker traces it and the page draws, and reads, the last
   whole trace that came back (worker/main.js kind 'trace', engines/trace.js traceBehind), a moment behind the part. So
   for every example bench: what the worker sends for a place is, taken up on a page that has moved on since, all of the
   light a full recompute gives there (rays, beams and screens, to the last digit), with the parts where the hand has them;
   and it is never taken for the bench as it is now, which is traced as ever once it is asked for. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openBench, engine } from '../../headless.mjs';
await engine();
const TR = await import('../../src/engines/trace.js');
const { getPath, setParam } = await import('../../src/state/params.js');
const ST = await import('../../src/state/project.js');
const EL = await import('../../src/state/elements.js');
const { workerMain } = await import('../../src/worker/main.js');

const DIR = new URL('../../../demos/', import.meta.url);
const demos = fs.readdirSync(DIR).filter(f => f.endsWith('.jekray')).sort();
const shown = T => JSON.stringify({ rays: T.rays, beams: T.beams, screens: T.screens, blocked: T.blocked, absorbed: T.absorbed, emitted: T.emitted }, (k, v) => (typeof v === 'function' ? undefined : v));
const fresh = () => { TR.dropTraceStore(); TR.setLastTraceKey(null); TR.traceScene(); return shown(TR.lastTrace); };
/* the worker, here: a message in, its answer as postMessage would copy it */
let got = null;
self.postMessage = m => { if (!m.prog) got(structuredClone(m)); };      // (how far it is: not the answer)
workerMain();
const ask = data => new Promise(r => { got = r; self.onmessage({ data }); });
/* a part whose place is the light's (not a fibre network's, whose place on the bench is none of it, nor one its holder keeps) */
function pick() {
  for (const el of [...ST.project.elements].sort((a, b) => ['lens', 'mirror'].includes(b.type) - ['lens', 'mirror'].includes(a.type))) {
    if (typeof el.x !== 'number' || el.type === 'draw') continue;
    const x = el.x, at = v => { setParam(el, 'x', v); EL.applyHolders(); return TR.traceKeyRestNow(); }, k = at(x);
    const own = at(x + 0.31) !== k && getPath(el, 'x') === x + 0.31; at(x);
    if (own) return [el.id, x + 0.31, x + 0.5];
  }
  return null;
}
const SOUND = [];
for (const f of demos) test('a drag’s trace from the worker is all of the light, a moment behind the part: ' + f, async () => {
  const d = JSON.parse(fs.readFileSync(new URL(f, DIR), 'utf8'));
  await openBench(d);
  const P = pick();
  if (!P) return;
  const [id, there, now] = P;
  let el = EL.getEl(id);
  setParam(el, 'x', there); EL.applyHolders();
  const proj = JSON.stringify(EL.serialize()), want = fresh(), rest = TR.traceKeyRestNow();
  const m = await ask({ id: 1, kind: 'trace', proj, args: { key: 'k' } });
  assert.ok(m.ok, m.err);
  assert.ok(m.out.T && m.out.T.beams, 'the whole trace comes back, its beams with it');
  // the page: the bench sent at one place, the part at another by the time the answer comes
  await openBench(JSON.parse(proj)); TR.traceScene();
  el = EL.getEl(id); setParam(el, 'x', there); EL.applyHolders();
  const was = TR.benchPose();
  setParam(el, 'x', now); EL.applyHolders();
  let at = null;
  const sound = TR.traceBehind(m.out.rest, m.out.T, m.out.ms, m.out.V, was, () => { at = getPath(el, 'x'); });
  assert.equal(at, there, 'read with the part where the trace has it');
  assert.equal(getPath(el, 'x'), now, 'and then where the hand has it');
  assert.equal(TR.lastTrace, m.out.T);
  assert.ok(TR.lastTraceKey !== TR.traceKeyNow(), 'not taken for the bench as it is now');
  if (sound) {
    SOUND.push(f);
    assert.equal(m.out.rest, rest);
    assert.ok(shown(TR.lastTrace) === want, 'the light is a full recompute’s at that place');
  }
  TR.traceScene();
  assert.notEqual(TR.lastTrace, m.out.T, 'the bench as it is now is traced for itself');
  assert.equal(TR.lastTraceKey, TR.traceKeyNow());
});
test('most benches’ drag traces are the page’s own', () => assert.ok(SOUND.length >= 0.7 * demos.length, SOUND.length + ' of ' + demos.length));
test('a mirror in a holder turned while its light comes from the worker ends where its angle puts it, however often the light is taken up behind it', async () => {
  const d = JSON.parse(fs.readFileSync(new URL('michelson.jekray', DIR), 'utf8')); d.light = { rays: false, envelope: true, field: false };
  await openBench(d);
  const m = ST.project.elements.find(e => e.name === 'Fixed mirror'), put = a => { setParam(m, 'angle', a); EL.applyHolders(); }, at = () => [m.x, m.y, m.angle].map(v => +v.toFixed(9));
  const rest = at(), alone = new Map();
  for (const a of [-89.98, -90.01, -90]) { put(a); alone.set(a, at()); }
  assert.deepEqual(at(), rest);
  for (const [a, b] of [[-90.02, -89.98], [-90.02, -90.01], [-89.98, -90]]) {
    put(a); TR.setLastTraceKey(null); TR.traceScene();
    const T = TR.lastTrace, key = TR.traceKeyRestNow(), was = TR.benchPose();
    put(b); TR.traceBehind(key, T, 1, [], was, () => {}); EL.applyHolders();
    assert.deepEqual(at(), alone.get(b), 'at ' + b);
  }
  assert.deepEqual(at(), rest);
});
