/* A screen's figures, a field's key and the cavities found are worked out once for a trace and kept with it
   (engines/screen-stats.js, engines/beam-tree.js, engines/cavity.js), so a sweep's step played again works nothing out,
   and a worker that traces for the page sends the figures with the trace. For every example bench, in its own light and
   in the Gaussian one: what is kept, or sent, is what is worked out afresh at that step, to the last digit; and what
   was read with a part moved but not traced yet is not kept as the step's. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openBench, engine } from '../../headless.mjs';
await engine();
const TR = await import('../../src/engines/trace.js');
const { hooks } = await import('../../src/core/hooks.js');
const { getPath, setParam } = await import('../../src/state/params.js');
const ST = await import('../../src/state/project.js');
const EL = await import('../../src/state/elements.js');
const { screenStats, binKey } = await import('../../src/engines/screen-stats.js');
const { popKeyOf, popSources } = await import('../../src/engines/beam-tree.js');
const { findCavities } = await import('../../src/engines/cavity.js');
const { workerMain } = await import('../../src/worker/main.js');

const DIR = new URL('../../../demos/', import.meta.url);
const demos = fs.readdirSync(DIR).filter(f => f.endsWith('.jekray')).sort();
let got = null;
self.postMessage = m => { if (!m.prog) got(structuredClone(m)); };      // (how far it is: not the answer)
workerMain();
const ask = data => new Promise(r => { got = r; self.onmessage({ data }); });
const flat = v => JSON.stringify(v, (k, x) => (typeof x === 'function' || k === 'b' ? undefined : ArrayBuffer.isView(x) ? Array.from(x, String) : typeof x === 'number' && !isFinite(x) ? String(x) : x));
const screens = () => ST.project.elements.filter(e => e.type === 'screen');
const read = () => ({ figs: flat(screens().map(e => screenStats(e))), key: popSources().length ? popKeyOf(TR.lastTrace.beams, popSources()) : '', cav: flat(findCavities().map(c => ({ ...c, trace: 0 }))) });
const same = (a, b, what) => { for (const k of Object.keys(b)) { let i = 0; while (i < b[k].length && a[k][i] === b[k][i]) i++; assert.ok(a[k] === b[k], what + ': ' + k + ' at ' + i + ', ' + a[k].slice(Math.max(0, i - 60), i + 60) + ' for ' + b[k].slice(Math.max(0, i - 60), i + 60)); } };
function pick() {
  for (const el of ST.project.elements) for (const [path, sw] of Object.entries(el.sweeps || {})) if (typeof getPath(el, path) === 'number') return [el.id, path, sw.min, sw.max];
  const el = ST.project.elements.find(e => typeof e.x === 'number' && e.type !== 'source' && e.type !== 'draw');
  return el ? [el.id, 'x', el.x - 0.5, el.x + 0.5] : null;
}
let KEPT = 0, SENT = 0, ALL = 0;
for (const f of process.env.ONE ? [process.env.ONE] : demos) for (const light of ['rays', 'envelope', 'field']) test('a step’s figures kept or sent are those worked out afresh: ' + f + ', ' + light, async t => {
  const d = JSON.parse(fs.readFileSync(new URL(f, DIR), 'utf8'));
  // (the field for the benches that show it: its key)
  if (light === 'field' && !(d.light && d.light.field)) { t.skip('its light has no field'); return; }
  d.light = { ...d.light, rays: false, envelope: false, field: false, [light]: true };
  await openBench(d);
  const P = pick();
  if (!P) return;
  const [id, path, a, b] = P, mid = a + 0.37 * (b - a), was = hooks.playing, put = v => { setParam(EL.getEl(id), path, v); TR.traceScene(); };
  try {
    hooks.playing = () => false; TR.dropTraceStore(); TR.setLastTraceKey(null);
    put(mid);
    const want = read(), proj = JSON.stringify(EL.serialize());
    if (ST.project.elements.some(e => TR.TRACE_STATEFUL.has(e.type)) || !TR.traceKeepable(TR.lastTrace)) return;
    if (screens().length && light !== 'field') ALL++;
    hooks.playing = () => true; TR.dropTraceStore(); TR.setLastTraceKey(null);
    put(mid); const T = TR.lastTrace;
    same(read(), want, 'the first time round');
    const first = screens().map(e => screenStats(e)), cav = findCavities();
    // on to another step, read before it is traced: the figures of nowhere, and not to be this step's
    setParam(EL.getEl(id), path, b); read(); TR.traceScene(); read();
    put(mid);
    if (TR.lastTrace === T) {
      same(read(), want, 'come round again');
      screens().forEach((e, i) => assert.ok(screenStats(e) === first[i], 'kept, not worked out again: ' + e.name));
      assert.ok(findCavities() === cav, 'the cavities too');
      if (screens().length && light !== 'field') KEPT++;
    }
    // nothing read at a step before the bench had moved on from it: worked out when it comes round, not kept from there
    TR.dropTraceStore(); TR.setLastTraceKey(null); put(mid);
    setParam(EL.getEl(id), path, b); read(); TR.traceScene(); put(mid);
    same(read(), want, 'read out of its place, then come round');
    // from a worker, as a sweep's step (its field is another matter)
    if (light === 'field') return;
    TR.dropTraceStore(); TR.setLastTraceKey(null); put(a);
    const ids = screens().map(e => e.id);
    const m = await ask({ id: 1, kind: 'step', proj, args: { sets: [], ids: [], trace: true, figs: ids } });
    assert.ok(m.ok, m.err);
    await openBench(JSON.parse(proj)); hooks.playing = () => true; TR.dropTraceStore(); put(a);
    if (TR.lastTraceKey.endsWith(m.out.trace.rest)) return;      // (a sweep that changes nothing in the light)
    assert.ok(TR.keepTraceFrom(m.out.trace.rest, m.out.trace.T, m.out.trace.ms, m.out.trace.V), 'the worker’s step is kept');
    put(mid);
    if (TR.lastTrace === m.out.trace.T && screens().length) {
      SENT++;
      for (const e of screens()) assert.ok(TR.lastTrace.figs.get('S|' + binKey(e)) === screenStats(e), 'read from what was sent');
    }
    same(read(), want, 'sent by a worker');
  } finally { hooks.playing = was; TR.dropTraceStore(); }
});
test('most benches with screens have their figures kept, and sent', () => { assert.ok(KEPT >= 0.75 * ALL && SENT >= 0.75 * ALL, KEPT + ', ' + SENT + ' of ' + ALL); });
/* A trace held while the bench is looked at elsewhere (holdTrace: a sweep's first step, before it plays) comes back with
   its screens' figures: they are not worked out again for a bench that is as it was; nor put back for one that is not */
test('a trace held comes back with its figures', async () => {
  const S = await import('../../src/engines/screen-stats.js'), T = await import('../../src/engines/trace.js'), P = await import('../../src/state/project.js');
  await openBench(JSON.parse(fs.readFileSync(new URL('../../../demos/fabry-perot.jekray', import.meta.url), 'utf8')));
  T.traceScene();
  const scr = P.project.elements.find(e => e.type === 'screen'), M = P.project.elements.find(e => e.type === 'mirror'), was = S.screenStats(scr), x = M.x;
  let back = T.holdTrace();
  M.x = x + 0.3; T.traceScene(); assert.ok(S.screenStats(scr) !== was);
  M.x = x; back();
  assert.ok(S.screenStats(scr) === was, 'the same figures, not worked out again');
  back = T.holdTrace();
  M.x = x + 0.3; back();
  assert.ok(S.screenStats(scr) !== was, 'the bench moved: read afresh');
  M.x = x;
});
