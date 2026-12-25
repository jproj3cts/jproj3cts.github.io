/* How parts look in the 3D view, against what the physics says they must: a metal's colour from its reflectance (gold
   keeps red and loses blue, silver and aluminium near white), a quarter-wave mirror stack the colour of its design
   wavelength square on and bluer when tilted, a plain or flat coating no colour at all, and the second harmonic along
   a doubling crystal from nothing at its entry face to what the trace launches at its exit. Then on a bench: the trace
   notes what share of each beam a vapour cell passes, which is what its fluorescence is drawn from. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
const L = await import('../../src/core/looks.js');
const { coatPreset } = await import('../../../shared/core/coatings.js');
const { nlcConvert } = await import('../../src/core/nlc.js');
import { readFileSync } from 'node:fs';
import { engine } from '../../headless.mjs';
const E = await engine();
const run = b => { E.EL.loadProject(b); E.TRACE.setLastTraceKey(null); E.TRACE.traceScene(); return E.TRACE.lastTrace; };

const BK7 = { glass: 'N-BK7' };
const hr = nm => ({ mode: 'stack', design: nm, layers: coatPreset('hr', nm) });

test('a spectrum as a colour: flat is grey, a red edge is red', () => {
  assert.deepEqual(L.spectrumRgb(() => 0.5).map(v => +v.toFixed(6)), [0.5, 0.5, 0.5]);
  const [r, g, b] = L.spectrumRgb(nm => (nm > 600 ? 1 : 0));
  assert.ok(r > 0.5 && g < 0.1 && b < 0.01, [r, g, b].join());
});

test('metals in their colours, from their reflectance: gold yellow, silver and aluminium white', () => {
  const [r, g, b] = L.metalRgb('Au');
  assert.ok(r > 0.85 && g > 0.6 && g < r - 0.1 && b < 0.5, [r, g, b].join());
  for (const m of ['Ag', 'Al']) { const c = L.metalRgb(m); assert.ok(Math.max(...c) - Math.min(...c) < 0.06 && Math.min(...c) > 0.85, m + ' ' + c.join()); }
});

test('a quarter-wave mirror stack: the colour of its design wavelength, moving to the blue as it is tilted', () => {
  const red = L.coatLook(hr(633), BK7), n = red.steps;
  assert.equal(red.rgb.length, 3 * n);
  const at = k => red.rgb.slice(3 * k, 3 * k + 3);
  assert.ok(at(0)[0] > 0.85 && at(0)[2] < 0.3 && at(0)[1] < 0.6, 'square on: ' + at(0).join());
  // tilted to 60 degrees (ci 0.5): its band has moved down, the green up
  assert.ok(at(n / 2)[1] > at(0)[1] + 0.05, at(0)[1] + ' -> ' + at(n / 2)[1]);
  const blue = L.coatLook(hr(450), BK7);
  assert.ok(blue.rgb[2] > 0.85 && blue.rgb[0] < 0.3, blue.rgb.slice(0, 3).join());
  // (its reflectance square on is the trace's own)
  assert.ok(L.lookR(hr(633), BK7, 633, 1) > 0.97);
});

test('no colour where the coating has none: bare glass, a flat figure, a mirror coating (its metal is its colour)', () => {
  for (const c of [null, { mode: 'bare' }, { mode: 'ar', R: 0.5 }, { mode: 'custom', R: 30 }, { mode: 'mirror', metal: 'Au' }, { mode: 'stack', layers: [] }]) assert.equal(L.coatLook(c, BK7), null, JSON.stringify(c));
  // a band coating that reflects only the blue end has one
  const b = L.coatLook({ mode: 'band', lo: 400, hi: 480, R: 90 }, BK7);
  assert.ok(b && b.rgb[2] > 0.5 && b.rgb[0] < 0.1, b && b.rgb.slice(0, 3).join());
});

test('materials that are not clear glass: silicon and germanium mirrors, zinc selenide yellow', () => {
  assert.ok(L.bodyLook({ glass: 'Silicon' }).metal && L.bodyLook({ glass: 'Germanium' }).metal);
  assert.ok(L.bodyLook({ glass: 'ZnSe' }).opacity > 0.3 && !L.bodyLook({ glass: 'ZnSe' }).metal);
  assert.equal(L.bodyLook({ glass: 'N-BK7' }), null);
  assert.equal(L.bodyLook(undefined), null);
});

test('the harmonic along a doubling crystal: none at the entry face, the trace’s own at the exit, growing between', () => {
  const hits = run(JSON.parse(readFileSync(new URL('../../../demos/frequency-doubling.jekray', import.meta.url), 'utf8'))).nlc;
  assert.ok(hits.length >= 2, String(hits.length));
  for (const H of hits) {
    const el = E.ST.project.elements.find(e => e.id === H.id), P2 = L.shgAlong(el, H, 12);
    assert.equal(P2[0], 0);
    assert.ok(Math.abs(P2[12] / H.r.P2 - 1) < 1e-9, P2[12] + ' against ' + H.r.P2);
    // phase-matched as the demo is, it only grows; halfway it is well short of the end
    for (let k = 1; k <= 12; k++) assert.ok(P2[k] >= P2[k - 1] * (1 - 1e-9), el.name + ' step ' + k);
    assert.ok(P2[6] < 0.6 * P2[12], P2[6] / P2[12] + '');
    assert.ok(nlcConvert(el, H.P, H.nm, H.q, H.n, H.cth).P2 === H.r.P2);
  }
});

test('a vapour cell: the trace notes the share of each beam it passes, less on resonance than off', () => {
  const bench = nm => ({ format: 'jekray', version: 1, name: 'cell', elements: [
    { type: 'source', name: 'Laser', x: -100, y: 0, angle: 0, wavelength: nm, gauss: true, w0: 1, z0: 0, rays: 1, power: 0.001 },
    { type: 'cell', name: 'Rb', x: 0, y: 0, angle: 0, temp: 60 }, { type: 'detector', name: 'PD', x: 100, y: 0, angle: 180 }] });
  const T = nm => { const c = run(bench(nm)).cells; assert.ok(c.length >= 1 && c.every(h => h.T === c[0].T)); return c[0].T; };
  const on = T(780.2414), off = T(781);
  assert.ok(off > 0.999 && off <= 1, String(off));
  assert.ok(on >= 0 && on < 0.99, String(on));
});

test('a gain medium glows only where its line is visible: Nd:YAG\u2019s 1064 nm not at all, Ti:sapphire\u2019s red wing red', () => {
  assert.equal(L.gainGlow(1064, 0.6), null);
  assert.equal(L.gainGlow(1030, 9), null);
  const t = L.gainGlow(800, 180);
  // (red the most, blue the least: the Lorentzian's long wing reaches the green, so it is an orange-red)
  assert.ok(t && t.rgb[0] === 1 && t.rgb[1] < 0.7 && t.rgb[2] < t.rgb[1] && t.seen > 0.2, JSON.stringify(t));
  const g = L.gainGlow(532, 10);
  assert.ok(g.rgb[1] === 1 && g.rgb[0] < 0.3 && g.seen > 0.3, JSON.stringify(g));
});

test('an opaque body\'s finish from its colour: an imported part in a stock holder\'s colours is the same stuff', async () => {
  const { holderBodies } = await import('../../src/core/holders.js');
  const pieces = holderBodies(E.EL.normElement({ type: 'mirror', name: 'M', x: 0, y: 0, z: 75, angle: 0 }), 75, undefined, { imperial: false });
  assert.ok(pieces && pieces.length > 3);
  const seen = new Set(pieces.map(p => L.bodyFinish(p.colour)));
  assert.deepEqual([...seen].sort(), ['black', 'steel'], 'every stock piece is anodised black or ground steel');
  assert.equal(L.bodyFinish('#000000'), 'black');
  assert.equal(L.bodyFinish('#8a8f96'), 'dyed', 'an import with no colour of its own keeps its grey');
  for (const c of ['#e07b39', '#301010', '#96a3d9', '#ffffff']) assert.equal(L.bodyFinish(c), 'dyed', c);
});
