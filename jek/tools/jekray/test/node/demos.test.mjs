/* Every example bench, traced in Node and held against a snapshot of what it traced to: the
   beams (where each starts, its way, length and power), the rays' count and power, each
   photodiode's reading and each cavity's figures. A change to the physics shows here as the
   demo it moved and the number that moved. When a change is meant, regenerate the snapshot:
     UPDATE_SNAPSHOT=1 node --test test/node/demos.test.mjs
   and read the diff of demos.snapshot.json before committing it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const STATE = await import('../../src/state/project.js');
const { loadProject } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { pdNetMw } = await import('../../src/engines/detector.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');
const { findCavities } = await import('../../src/engines/cavity.js');

const DEMOS = new URL('../../../demos/', import.meta.url), SNAP = new URL('./demos.snapshot.json', import.meta.url);
const names = fs.readdirSync(DEMOS).filter(f => f.endsWith('.jekray')).map(f => f.slice(0, -7)).sort();
const r4 = v => +(+v).toFixed(4), r6 = v => +(+v).toPrecision(6);
function signature(name) {
  loadProject(JSON.parse(fs.readFileSync(new URL(name + '.jekray', DEMOS), 'utf8')));
  TRACE.setLastTraceKey(null); TRACE.traceScene();
  const T = TRACE.lastTrace, P = STATE.project;
  const out = {
    elements: P.elements.length,
    beams: T.beams.map(b => [r4(b.x0), r4(b.y0), r4(b.dx), r4(b.dy), r4(b.len), r6(b.w)]),
    rays: T.rays.length,
    rayPower: r6(T.rays.reduce((a, r) => a + r.w, 0)),
    detectors: Object.fromEntries(P.elements.filter(e => e.type === 'detector' || (e.type === 'fcomp' && e.kind === 'pd')).map(e => [e.name, r6(e.type === 'detector' ? (detectorReading(e).mw || 0) : pdNetMw(e))])),
  };
  try { out.cavities = findCavities().map(c => [c.surfaces.length, r6(c.fsr || 0), r6(c.finesse || 0)]); } catch (err) { out.cavities = 'error: ' + err.message; }
  return out;
}
const snapshot = fs.existsSync(SNAP) ? JSON.parse(fs.readFileSync(SNAP, 'utf8')) : {};
const fresh = {};
const close = (a, b) => typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-3 * Math.max(1, Math.abs(a), Math.abs(b)) : JSON.stringify(a) === JSON.stringify(b);
for (const name of names) {
  test('demo ' + name + ' traces as the snapshot has it', () => {
    const got = signature(name);
    fresh[name] = got;
    if (process.env.UPDATE_SNAPSHOT) return;
    const want = snapshot[name];
    assert.ok(want, 'no snapshot for ' + name + ': run with UPDATE_SNAPSHOT=1');
    assert.equal(got.elements, want.elements, 'element count');
    assert.equal(got.beams.length, want.beams.length, 'beam count');
    got.beams.forEach((b, i) => b.forEach((v, k) => assert.ok(close(v, want.beams[i][k]), 'beam ' + i + ' ' + ['x0', 'y0', 'dx', 'dy', 'len', 'w'][k] + ': ' + v + ' vs ' + want.beams[i][k])));
    assert.equal(got.rays, want.rays, 'ray count');
    assert.ok(close(got.rayPower, want.rayPower), 'ray power ' + got.rayPower + ' vs ' + want.rayPower);
    for (const [k, v] of Object.entries(got.detectors)) assert.ok(close(v, want.detectors[k]), 'detector ' + k + ': ' + v + ' vs ' + want.detectors[k]);
    assert.ok(close(got.cavities, want.cavities) || JSON.stringify(got.cavities) === JSON.stringify(want.cavities), 'cavities ' + JSON.stringify(got.cavities) + ' vs ' + JSON.stringify(want.cavities));
  });
}
test('snapshot written when asked', () => {
  if (process.env.UPDATE_SNAPSHOT) fs.writeFileSync(SNAP, JSON.stringify(fresh, null, 0).replace(/\],\[/g, '],\n['));
});
/* What Young's double slit says of its fringes, against what the bench gives: bright fringes lambda L / d apart */
test('the double-slit example opens on its fringes, and they are as far apart as its note says', async () => {
  const raw = JSON.parse(fs.readFileSync(new URL('youngs-double-slit.jekray', DEMOS), 'utf8')), slit = raw.elements.find(e => e.type === 'stop'), src = raw.elements.find(e => e.type === 'source'), scr = raw.elements.find(e => e.type === 'screen');
  const want = src.wavelength * 1e-6 * (scr.x - slit.x) / slit.sep;
  assert.ok(Math.abs(want - 1.266) < 1e-9);
  for (const words of [raw.notes, raw.elements.find(e => e.type === 'draw').text]) assert.match(words, /= 1\.266 mm apart/);
  assert.deepEqual([raw.ui.sel, raw.ui.views[scr.id].screenTab], [scr.id, 'plots']);
  const { diffraction } = await import('../../src/engines/pd-cavity.js'), { getEl } = await import('../../src/state/elements.js');
  loadProject(raw); TRACE.setLastTraceKey(null); TRACE.traceScene();
  const { x, I } = diffraction(getEl(scr.id)).cutX, top = Math.max(...I), at = [];
  // (each maximum by a parabola through its three samples; the middle one and the two beside it)
  for (let i = 1; i + 1 < x.length; i++) if (I[i] > 0.3 * top && I[i] >= I[i - 1] && I[i] > I[i + 1]) at.push(x[i] + (x[i + 1] - x[i]) * 0.5 * (I[i - 1] - I[i + 1]) / (I[i - 1] - 2 * I[i] + I[i + 1]));
  const mid = at.reduce((b, v, i) => (Math.abs(v) < Math.abs(at[b]) ? i : b), 0), gap = (at[mid + 1] - at[mid - 1]) / 2;
  // (the slits' own width, 0.1 mm, pulls the side fringes in by 2%: the maxima of cos^2(pi x/s) sinc^2(x/w))
  let peak = want; { const f = u => Math.cos(Math.PI * u / want) ** 2 * (Math.sin(Math.PI * u / 6.33) / (Math.PI * u / 6.33)) ** 2; for (let u = 0.8 * want; u < 1.2 * want; u += 1e-4) if (f(u) > f(peak)) peak = u; }
  assert.ok(Math.abs(gap - peak) < 0.01 * want, 'fringes ' + gap + ' mm apart, ' + peak + ' wanted (lambda L/d ' + want + ')');
});
const open = async name => { loadProject(JSON.parse(fs.readFileSync(new URL(name + '.jekray', DEMOS), 'utf8'))); TRACE.setLastTraceKey(null); TRACE.traceScene(); return (await import('../../src/engines/elec.js')).ELEC; };
test('nothing in the lock-in example is overloaded as it opens, and its two readings give the sample’s OD (SP-174)', async () => {
  const ELEC = await open('lockin-absorption'), of = id => Object.fromEntries(ELEC.readout(STATE.project.elements.find(e => e.id === id))[0]);
  const s = of('lis'), r = of('lir');
  assert.ok(!s.Input && !r.Input, [s.Input, r.Input].join());
  assert.ok(Math.abs(parseFloat(s.R) / parseFloat(r.R) - 10 ** -0.5) < 1e-3, s.R + ' over ' + r.R);
});
test('the spectroscopy and DAVLL examples have their dispersive signal, A − B, on a scope as the laser is tuned (SP-152)', async () => {
  const { setParam } = await import('../../src/state/params.js');
  for (const [name, laser, top] of [['polarisation-spectroscopy', 'probe', 15], ['davll-lock', 'laser', 50]]) {
    const ELEC = await open(name), el = STATE.project.elements.find(e => e.id === laser), sw = el.sweeps.wavelength, diff = STATE.project.elements.find(e => e.kind === 'sum'), scope = STATE.project.elements.find(e => e.kind === 'scope');
    assert.ok(STATE.project.fibres.some(f => f.a[0] === diff.id && f.b[0] === scope.id) && scope.mode === 'roll', name);
    const at = [];
    for (let i = 0; i <= 40; i++) {
      setParam(el, 'wavelength', sw.min + (sw.max - sw.min) * i / 40); TRACE.setLastTraceKey(null); TRACE.traceScene();
      const [n, u] = Object.fromEntries(ELEC.readout(diff)[0]).DC.replace('−', '-').split(' '), mV = n * { V: 1e3, mV: 1, 'µV': 1e-3, nV: 1e-6 }[u];
      const V = id => detectorReading(STATE.project.elements.find(e => e.id === id)).V;
      assert.ok(Math.abs(mV - 1e3 * (V('pdA') - V('pdB'))) < 0.01, name + ': ' + mV);
      at.push(mV);
    }
    assert.ok(Math.max(...at) > top && Math.min(...at) < -top, name + ': ' + Math.min(...at) + ' to ' + Math.max(...at) + ' mV');
  }
});
test('every part of every example has a name for its kind in the parts list', () => {
  for (const name of names) {
    loadProject(JSON.parse(fs.readFileSync(new URL(name + '.jekray', DEMOS), 'utf8')));
    for (const e of STATE.project.elements) { const l = STATE.typeLabel(e); assert.ok(typeof l === 'string' && l && !/undefined|null|NaN/.test(l), name + ', ' + e.name + ': ' + l); }
  }
});
