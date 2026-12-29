/* A modulator's sidebands in a cavity (TB-25). The laser and its sidebands go round one loop as one shape of light, each a
   turn of phase of its own further round a trip: 2 pi f 2L / c for light f up in frequency. So what each builds up in the
   cavity is what the laser itself would, that much detuned; and the round trips worked out for one of them serve the rest,
   where each of a Pound-Drever-Hall lock's nine lines used to have forty of its own, on every trace of its servo's loop. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine } from '../../headless.mjs';
await engine();
const TR = await import('../../src/engines/trace.js');
const { popRun } = await import('../../src/engines/beam-tree.js');
const { cavLS, cavRunCache } = await import('../../src/engines/cavity.js');
const { allSources, loadProject, setLightMode } = await import('../../src/state/elements.js');

test('each sideband of a modulated laser builds up in a cavity as the laser would, detuned by its frequency; from one set of round trips', () => {
  const P = JSON.parse(readFileSync(new URL('../../../demos/pdh-lock.jekray', import.meta.url)));
  // (the optics alone, the modulator on a drive of its own, the laser left where it is built; the end mirror 60 nm on, so that nothing sits at a peak)
  P.elements = P.elements.filter(e => e.type !== 'elec'); P.fibres = []; Object.assign(P.elements.find(e => e.type === 'eom'), { fm: 20, beta: 1.08 });
  const end = P.elements.find(e => e.id === 'end-mirror'); end.x += 6e-5;
  P.cavityLock = Object.fromEntries(Object.keys(P.cavityLock).map(k => [k.replace(/end-mirror@[^:]*/, 'end-mirror@0.000000'), 'built']));
  loadProject(P); setLightMode('field'); TR.setLastTraceKey(null); TR.traceScene();
  const T = TR.lastTrace; popRun(T.beams, allSources(), {});
  const all = [...cavRunCache.get(T)].map(([k, S]) => ({ S, b: { fo: +(/\|f(-?[\d.e+]+)$/.exec(k) || [0, 0])[1] } })).filter(q => q.S.res);
  const L0 = all.find(q => !q.b.fo), side = all.filter(q => q.b.fo);
  assert.ok(L0 && side.length >= 4, all.length + ' solves');
  const LRT = 2 * end.x, C = 299792458e3, power = (S, d) => S.res.at(d).P / S.res.beta ** 2;
  const span = side.map(({ S, b }) => {
    const d = -2 * Math.PI * b.fo * LRT / C, got = power(S, 0), want = power(L0.S, d);
    assert.ok(Math.abs(got / want - 1) < 1e-6, b.fo / 1e6 + ' MHz: ' + got + ' for ' + want);
    // (the field too: the same light at each of the round trips' shapes)
    const y = cavLS(S.res.H, S.res.m, S.res.beta, [1, 0]), y0 = cavLS(L0.S.res.H, L0.S.res.m, L0.S.res.beta, [Math.cos(d), Math.sin(d)]);
    assert.ok(y.every((c, k) => Math.hypot(c[0] - y0[k][0], c[1] - y0[k][1]) < 1e-6 * Math.hypot(...y0[0])));
    assert.equal(S.res.Q, L0.S.res.Q, 'its round trips worked out over again');
    return got;
  });
  assert.ok(Math.max(...span) > 3 * Math.min(...span), 'the sidebands stand at different places on the line: ' + span);
  // the resonance, worked out when it is asked for: the highest of its scan, and where a sideband stands off it by its own frequency
  const { scan, dLock, Plock } = L0.S.res;
  assert.ok(Plock >= Math.max(...scan) * (1 - 1e-9) && Math.abs(L0.S.res.at(dLock).P / Plock - 1) < 1e-12);
  const q = side[0], off = (q.S.res.dLock - dLock - 2 * Math.PI * q.b.fo * LRT / C) / (2 * Math.PI);
  assert.ok(Math.abs(off - Math.round(off)) < 1e-6, 'the sideband\u2019s resonance ' + off);
});
