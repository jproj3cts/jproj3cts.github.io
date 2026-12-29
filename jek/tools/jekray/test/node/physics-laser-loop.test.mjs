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
  const d = demo(); d.elements = d.elements.filter(e => e.type !== 'stl');           // (its mounts leave no room for a tilted window: without them)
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

// a high reflector, a gain sheet and a flat 90% output mirror, a 1 mW seed sent in through it
const osc = (g0, light = { rays: false, envelope: true, field: false }, more = {}) => ({ format: 'jekray', version: 1, name: 't', snap: 0, maxBounces: 200, minPower: 0.1, light, elements: [
  { type: 'mirror', id: 'a', name: 'HR', x: -38, y: 0, angle: 0, R: 200, reflect: 100 },
  { type: 'gain', id: 'g', name: 'Gain', x: 0, y: 0, angle: 0, g0, isat: 2.9, centre: 1064, fwhm: 0.6 },
  { type: 'mirror', id: 'm', name: 'OC', x: 50, y: 0, angle: 180, reflect: 90, transmit: 10 },
  { type: 'source', id: 's', name: 'Seed', x: 60, y: 0, angle: 180, wavelength: 1064, power: 1, gauss: true, w0: 2, z0: 0, width: 4 }], ...more });
const RAYS = { rays: true, envelope: false, field: false }, GAUSS = { rays: false, envelope: true, field: false }, FIELD = { rays: false, envelope: false, field: true };

test('a cavity\u2019s finesse, line width and modes are its own, whatever its gain does and whichever the light model', async () => {
  const { popRun } = await import('../../src/engines/beam-tree.js'), { allSources, getEl } = await import('../../src/state/elements.js');
  const { cavCold, cavModes, cavSolved, gainNow } = await import('../../src/engines/cavity.js');
  // 90% kept a round trip: pi sqrt(r) / (1 - r), r = sqrt(0.9)
  const r = Math.sqrt(0.9), F = Math.PI * Math.sqrt(r) / (1 - r), modes = [];
  for (const g0 of [1, 1.04, 1.2]) for (const light of [RAYS, GAUSS, FIELD]) {
    const { c, L, T } = run(osc(g0, light)), at = g0 + ' ' + JSON.stringify(light);
    assert.ok(Math.abs(c.rho0 ** 2 - 0.9) < 1e-9, at + ': keeps ' + c.rho0 ** 2);
    assert.ok(Math.abs(c.finesse / F - 1) < 1e-9, at + ': finesse ' + c.finesse + ' for ' + F);
    assert.ok(Math.abs(c.linewidth / 28.566e6 - 1) < 1e-3, at + ': line width ' + c.linewidth);
    assert.equal(L.above, g0 > 1.1);
    // the gain a pass: the round trip's loss made up where it lases, the small-signal gain where it does not
    assert.ok(Math.abs(gainNow(getEl('g'), 1064) - (L.above ? 1 / r : g0)) < 1e-9, at + ': gain ' + gainNow(getEl('g'), 1064));
    popRun(T.beams, allSources());
    const S = cavCold(cavSolved.get(c.id), c.gained);
    modes.push([at, cavModes(S.res, c.fsr, 3).map(m => m.loss), S.res.Plock / S.res.beta ** 2]);
  }
  for (const [at, loss, up] of modes) {
    assert.equal(loss.length, 3);
    // (each within what the solve pins a mode down to: 0.2% of its round trip)
    assert.ok(Math.abs(loss[0] - 0.1) < 4e-3, at + ': the strongest mode loses ' + loss[0]);
    loss.forEach((v, i) => assert.ok(Math.abs(v - modes[0][1][i]) < 1e-6, at + ': mode ' + i + ' loses ' + v + ', ' + modes[0][1][i] + ' with no gain'));
    assert.ok(Math.abs(up / modes[0][2] - 1) < 1e-6, at + ': built up ' + up);
  }
});

test('a laser\u2019s output and circulating power are measures of its mirrors, in every light model, and its power received is given in mW too', async () => {
  const { metricRaw, metricsFor } = await import('../../src/ui/optimise.js'), { getEl } = await import('../../src/state/elements.js');
  const keys = id => metricsFor(getEl(id)).map(m => m.key);
  for (const light of [RAYS, GAUSS, FIELD]) for (const g0 of [1, 1.04, 1.06, 1.2, 1.3]) {
    const { L } = run(osc(g0, light)), at = g0 + ' ' + JSON.stringify(light);
    // Rigrod's laser of a thin sheet passed twice a round trip, all its loss (T 0.1) the output: G fixed by the round trip,
    // S = X (r + r G) at the sheet for a power X on the coupler, r its 0.9
    const G = 1 / Math.sqrt(0.9), Psat = 2.9 * 10 * Math.PI * L.G[0].w ** 2 / 2;
    const X = g0 > G ? Psat * (Math.log(g0) - Math.log(G)) / ((G - 1) * 0.9 * (1 + G)) : 0;
    assert.ok(Math.abs(metricRaw(getEl('m'), 'lasout') - 100 * X) <= 1e-6 * X, at + ': output ' + metricRaw(getEl('m'), 'lasout') + ' for ' + 100 * X);
    assert.ok(Math.abs(metricRaw(getEl('m'), 'lascirc') - 1000 * X) <= 1e-5 * X, at + ': circulating ' + metricRaw(getEl('m'), 'lascirc') + ' for ' + 1000 * X);
    assert.equal(metricRaw(getEl('a'), 'lasout'), 0);
    if (g0 === 1.3 && light !== FIELD) { const got = metricRaw(getEl('m'), 'mw'); assert.ok(Math.abs(got / (1000 * X) - 1) < 0.01, at + ': ' + got + ' mW received of ' + 1000 * X); }
  }
  assert.ok(keys('m').includes('lasout') && keys('m').includes('lascirc'));
  // a mirror of a cavity with no gain in it is no laser's
  const { project } = await import('../../src/state/project.js');
  project.elements = project.elements.filter(e => e.type !== 'gain');
  const { traceScene } = await import('../../src/engines/trace.js'); traceScene();
  assert.ok(!keys('m').includes('lasout') && metricRaw(getEl('m'), 'lasout') === null);
});

test('a bench with gain and no source says a seed lets its cavity be found', async () => {
  const { benchReadout } = await import('../../src/ui/readouts.js'), bare = osc(1.2);
  bare.elements = bare.elements.filter(e => e.type !== 'source');
  run(bare);
  assert.match(benchReadout()[1], /there is no source on the bench.*A laser cavity is found from light sent into it: a weak seed source aimed along the cavity lets it be found\.$/);
  run({ ...bare, elements: bare.elements.filter(e => e.type !== 'gain') });
  assert.doesNotMatch(benchReadout()[1], /seed/);
});

test('with no loss but the output coupler, the best is the least transmission, up to Psat ln g0', () => {
  const { L } = run(osc(1.2)), most = L.G[0].Psat * Math.log(1.2);
  assert.equal(L.best.least, true);
  assert.ok(Math.abs(L.best.P / most - 1) < 1e-3, L.best.P + ' W for ' + most);
  // a second mirror that lets 1% out gives the coupler a best of its own (Rigrod)
  const lossy = osc(1.2); lossy.elements[0].reflect = 99;
  const M = run(lossy).L;
  assert.ok(!M.best.least && M.best.R > 0.9 && M.best.R < 0.99, 'R ' + M.best.R);
});

test('a scan of a laser\u2019s output is its steady state\u2019s at each step, with none of the light on the mirror added up for it', async () => {
  const O = await import('../../src/ui/optimise.js'), { getEl } = await import('../../src/state/elements.js');
  run(osc(1.2));
  const el = getEl('g'), oc = getEl('m'), n = 7;
  el.sweeps = { g0: { min: 1, max: 1.3 } };
  const pts = O.scanSweep(el, 'g0', oc, 'lasout', n);
  assert.equal(pts.length, n);
  for (const q of pts) {
    const { L } = run(osc(q.v)), P = L.above ? 1000 * L.outs[0].P : 0;
    assert.ok(Math.abs(q.raw - P) <= 1e-9 * Math.max(1, P), 'x' + q.v + ': ' + q.raw + ' mW for ' + P);
    // (0 below threshold is what it sends out, not light lost under the power floor; and no pass of the seed's is left out of it)
    assert.ok(!q.under && !q.left && !q.why, JSON.stringify(q));
  }
});
