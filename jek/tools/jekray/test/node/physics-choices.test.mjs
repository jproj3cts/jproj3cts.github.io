/* What the owner chose of the user simulator's findings (test/usersim/USERSIM-BUGS.md): how wide a beam is on a screen, a solid
   in the beam's way, a rotator's housing, a screen's back. Each held against its closed form, or the rays. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const TRACE = await import('../../src/engines/trace.js');
const { screenStats, widthName } = await import('../../src/engines/screen-stats.js');
const { metricName, metricRaw, partHeadline } = await import('../../src/ui/optimise.js');
const { gatherData } = await import('../../src/engines/data-export.js');

const { BEAM_Z } = await import('../../src/core/constants.js');
const { meshEncode } = await import('../../src/core/stl.js');
const { blockedPct, blockedRays, diffraction } = await import('../../src/engines/pd-cavity.js');
const { findCavities } = await import('../../src/engines/cavity.js');
const { darkLine, missedSide, mostMisses } = await import('../../src/engines/dark.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');

const LIGHT = { rays: { rays: true, envelope: false, field: false }, gauss: { rays: false, envelope: true, field: false }, field: { rays: false, envelope: false, field: true } };
const load = (elements, m = 'gauss', more) => { loadProject({ format: 'jekray', version: 1, name: 'choices', elements, light: LIGHT[m], ...more }); TRACE.setLastTraceKey(null); TRACE.traceScene(); return TRACE.lastTrace; };
const byId = id => ST.project.elements.find(e => e.id === id);
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b} (within ${tol})`);
const SRC = { type: 'source', id: 'S', name: 'S', x: 0, y: 0, angle: 0, wavelength: 633, power: 1, width: 4, rays: 11, pattern: 'line', gauss: true, w0: 1, z0: 0, pol: 'p' };

// US-55: it was the width of the grid the beam was worked out on, 8w
test('a Gaussian beam on a screen is 2w wide (1/e²), and a fan of rays as wide as its outermost rays', async () => {
  const L = 3000, w = Math.hypot(1, L * 633e-6 / Math.PI), scr = { type: 'screen', id: 'D', name: 'D', x: L, y: 0, angle: 180, length: 25 };
  for (const m of ['gauss', 'field']) {
    load([SRC, scr], m);
    const st = screenStats(byId('D'));
    near(st.full, 2 * w, 2e-3 * w, m);
    assert.equal(widthName(st), 'Width (1/e²)');
    assert.equal(metricName('full', byId('D')), 'Width (1/e²)');
    assert.equal(metricRaw(byId('D'), 'full'), st.full);
    const D = JSON.stringify((await gatherData(['readouts'])));
    assert.ok(D.includes('Width (1/e²)') && !D.includes('Full width'), 'the export names it so');
  }
  load([SRC, scr], 'rays');
  near(screenStats(byId('D')).full, 4, 1e-9, 'rays');
  assert.equal(metricName('full', byId('D')), 'Full width');
  // a source with no beam is rays in every light model, and as wide as they are
  load([{ ...SRC, gauss: false }, scr], 'gauss');
  near(screenStats(byId('D')).full, 4, 1e-9, 'rays alone in Gaussian light');
  assert.equal(widthName(screenStats(byId('D'))), 'Full width');
});

// US-219: it was cut at its middle, so half the solid was lit
// a solid of the outline P (x along the beam, y across it), as tall as c, where its corners say: the mesh and its middle
const erf = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
function solid(P, c = 30) {
  const T = [], tri = (p, q, r) => T.push(...p, ...q, ...r), lo = P.map(([x, y]) => [x, y, -c / 2]), hi = P.map(([x, y]) => [x, y, c / 2]), n = P.length;
  for (let i = 1; i < n - 1; i++) { tri(lo[0], lo[i + 1], lo[i]); tri(hi[0], hi[i], hi[i + 1]); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(lo[i], lo[j], hi[j]); tri(lo[i], hi[j], hi[i]); }
  const mid = k => (Math.min(...P.map(p => p[k])) + Math.max(...P.map(p => p[k]))) / 2;
  return { type: 'stl', id: 'T', name: 'T', x: mid(0), y: mid(1), angle: 0, mesh: meshEncode(T, 'solid') };
}
const at = x => ({ type: 'screen', id: 'D', name: 'D', x, y: 0, angle: 180, length: 20 });
const reads = (els, m, more) => { load(els, m, more); const d = byId('D'); return d.type === 'detector' ? detectorReading(d).mw : m === 'field' ? (diffraction(d) || { power: 0 }).power : (screenStats(d) || { mw: 0 }).mw || 0; };
// the share of a beam of radius w left by a straight edge at y = e with the solid below it
const above = (e, w = 1) => 0.5 * (1 - erf(Math.SQRT2 * e / w));
test('an opaque block takes a beam at its front face, and a screen inside it reads nothing', () => {
  const block = solid([[20, -10], [50, -10], [50, 10], [20, 10]]);
  for (const m of ['rays', 'gauss', 'field']) {
    near(reads([SRC, block, at(19.9)], m), 1, 1e-6, m + ', before it');
    for (const x of [20.1, 28, 49, 60]) assert.equal(reads([SRC, block, at(x)], m), 0, m + ', at ' + x);
  }
  // half across the beam: half of it from the front face on, at one plane
  const half = solid([[20, -10], [50, -10], [50, 0.3], [20, 0.3]]);
  for (const m of ['gauss', 'field']) for (const x of [21, 35, 60]) near(reads([SRC, half, at(x)], m), above(0.3), 0.004, m + ', at ' + x);
  assert.deepEqual(TRACE.lastTrace.beams.map(b => b.x0), [0, 20]);
});
test('a slope takes a beam along its depth: a screen beside it is lit by what the solid has not reached yet', () => {
  // from y = -2 at x = 20 up to y = 1 at x = 50: at depth x its edge is at -2 + (x - 20) / 10
  const wedge = solid([[20, -10], [50, -10], [50, 1], [20, -2]]);
  for (const m of ['gauss', 'field']) for (const x of [25, 30, 38, 45, 49, 60, 200]) near(reads([SRC, wedge, at(x)], m), above(Math.min(1, -2 + (x - 20) / 10)), m === 'field' ? 0.012 : 0.008, m + ', at ' + x);
  assert.ok(TRACE.lastTrace.beams.length > 4 && TRACE.lastTrace.beams.length <= 10, 'a few planes: ' + (TRACE.lastTrace.beams.length - 1));
  // the same turned round, its square face first: one plane
  const back = solid([[20, -10], [50, -10], [50, -2], [20, 1]]);
  for (const m of ['gauss', 'field']) for (const x of [21, 60]) near(reads([SRC, back, at(x)], m), above(1), 0.004, m + ' turned, at ' + x);
  assert.equal(TRACE.lastTrace.beams.length, 2);
});
test('a ball takes the light inside its radius, and none of it twice', () => {
  const T = [], n = 48, p = (i, j) => { const a = Math.PI * (i / n - 0.5), b = 2 * Math.PI * j / n; return [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { T.push(...p(i, j), ...p(i, j + 1), ...p(i + 1, j + 1)); T.push(...p(i, j), ...p(i + 1, j + 1), ...p(i + 1, j)); }
  const ball = { type: 'stl', id: 'T', name: 'T', x: 20, y: 0, angle: 0, mesh: meshEncode(T, 'ball') };
  for (const m of ['gauss', 'field']) near(reads([SRC, ball, at(60)], m), Math.exp(-2), 0.003, m);
  // a second one behind it in its shadow takes nothing more
  near(reads([SRC, ball, { ...ball, id: 'U', name: 'U', x: 24 }, at(60)], 'gauss'), Math.exp(-2), 0.006, 'two in line');
});
test('a solid under a beam, and one in a cavity, are cut at their planes as one beside it is', () => {
  // the top of a sloping block 0.3 mm above the beam's axis at its far end, 0.7 mm below at its near one
  const low = { ...solid([[20, -10], [50, -10], [50, 0.3], [20, -0.7]]), roll: 90 };
  low.y = 0; low.z = BEAM_Z + (0.3 - 10) / 2;
  for (const m of ['gauss', 'field']) near(reads([SRC, low, at(60)], m), above(0.3), 0.005, m);
  near(reads([SRC, low, at(35)], 'gauss'), above(-0.2), 0.01, 'beside its middle');
  // between two mirrors: the light meets the slope pass after pass, and the cavity is told as one, of its two mirrors and the solid
  const M = (id, x, a) => ({ type: 'mirror', id, name: id, x, y: 0, angle: a, diameter: 25, R: 0, thickness: 3, coat: { mode: 'band', R: 97, lo: 380, hi: 780 } });
  const src = { ...SRC, w0: 0.14, x: -40 }, slope = solid([[20, -10], [50, -10], [50, -0.35], [20, -0.75]]), found = els => { load(els, 'gauss', { maxBounces: 80 }); return findCavities().map(c => c.id); };
  const clear = found([src, M('A', 0, 0), M('B', 100, 180)]), cut = found([src, M('A', 0, 0), slope, M('B', 100, 180)]);
  assert.equal(clear.length, 1); assert.equal(cut.length, 1);
  assert.ok(/A@/.test(cut[0]) && /B@/.test(cut[0]) && cut[0].split('T@').length > 3, 'both mirrors, and the slope at its planes each way: ' + cut[0]);
});

// US-231: a rotator of 5 mm let 4.4% of a 4 mm beam past it, unturned, and the same again on the way back
const HOUSED = { type: 'faraday', id: 'F', name: 'F', x: 60, y: 0, angle: 0, length: 5, outer: 15, rotation: 45 }, WIDE = { ...SRC, w0: 2, width: 6, rays: 25 };
const ISO = (F, more = []) => [{ ...WIDE, x: -60 }, { type: 'cube', id: 'C', name: 'C', x: 0, y: 0, angle: 0, size: 25, split: true, R: 50 }, { type: 'polariser', id: 'P1', name: 'P1', x: 30, y: 0, angle: 0, axis: 0, length: 25 }, F,
  { type: 'polariser', id: 'P2', name: 'P2', x: 90, y: 0, angle: 0, axis: 45, length: 25 }, { type: 'mirror', id: 'M', name: 'M', x: 120, y: 0, angle: 180, length: 25 }, ...more,
  { type: 'detector', id: 'D', name: 'D', x: 0, y: -40, angle: 90, length: 20, diode: true }];
test('a Faraday rotator stops the light outside its aperture, and an isolator built of one lets none back', () => {
  const cut = Math.exp(-2 * 2.5 ** 2 / 2 ** 2), D = { ...at(120), id: 'D' };
  // once through: what the aperture lets by, in each model; light wider than the housing goes on round it
  for (const m of ['gauss', 'field']) near(reads([WIDE, HOUSED, D], m), 1 - cut, 0.002, m);
  near(reads([{ ...WIDE, w0: 8 }, HOUSED, { ...D, length: 80 }], 'gauss'), 1 - Math.exp(-2 * 2.5 ** 2 / 64) + Math.exp(-2 * 7.5 ** 2 / 64), 0.004, 'round the housing');
  // rays 6 mm across, 25 of them a quarter of a millimetre apart: the 21 within 2.5 mm
  load([WIDE, HOUSED, D], 'rays'); assert.equal(TRACE.lastTrace.rays.filter(r => r.pts[r.pts.length - 2] > 100).length, 21);
  // out and back through the same aperture, unturned: a pass takes its share of a whole Gaussian each time (the beam's shape
  // after a cut is not kept past a mirror), so no less than two cuts of it, and no more than the one the light truly takes
  const both = reads(ISO({ ...HOUSED, rotation: 0 }), 'gauss') / reads(ISO({ ...HOUSED, rotation: 0, length: 25, outer: 50 }), 'gauss');
  assert.ok(both > (1 - cut) ** 2 - 0.002 && both < 1 - cut + 0.002, 'there and back: ' + both);
  // and turned 90° by the two passes: none of it comes back
  for (const m of Object.keys(LIGHT)) assert.ok(reads(ISO(HOUSED), m) < 1e-9, m + ' ' + reads(ISO(HOUSED), m));
  // a beam from the side stops on its barrel
  for (const m of Object.keys(LIGHT)) assert.equal(reads([{ ...SRC, x: 60, y: -50, angle: 90 }, HOUSED, { ...D, x: 60, y: 50, angle: 270 }], m), 0, m + ', from the side');
});

// US-127: a screen that stops the light it records let light from behind go straight through
test('the back of a screen stops the light, where the screen stops what it records', () => {
  const back = absorb => ({ type: 'screen', id: 'B', name: 'B', x: 20, y: 0, angle: 0, length: 20, absorb });
  for (const m of Object.keys(LIGHT)) {
    assert.equal(reads([SRC, back(true), at(60)], m), 0, m + ', ticked');
    assert.equal(missedSide(byId('B')), 'back', m); assert.match(darkLine(byId('B')), /^Light reaches its back/, m);
    assert.ok(!(screenStats(byId('B')) || {}).mw, m + ': none on its face');
    near(reads([SRC, back(false), at(60)], m), 1, 1e-6, m + ', not ticked');
    // half of the beam past its end goes on
    const over = angle => reads([{ ...SRC, rays: 100 }, { ...back(true), y: -10.1, angle }, at(60)], m);
    near(over(0), over(180), 1e-9, m + ', half over it, as from the front'); near(over(0), m === 'rays' ? 0.525 : above(-0.1), 0.02, m + ', half over it');
  }
});

// US-53: a lens or a mirror that next to none of a beam lands on sends all of it on, and said nothing
test('a lens or a mirror that catches less than 1% of a beam says so', () => {
  const lens = d => ({ type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: d, surfaces: [{ R: 50 }, { R: -50 }], gaps: [1], materials: [{ glass: 'N-BK7' }] });
  const mirror = d => ({ type: 'mirror', id: 'L', name: 'L', x: 0, y: 0, angle: 180, length: d }), W = { ...SRC, x: -50, w0: 5, width: 10 };
  for (const [part, way] of [[lens, 'through'], [mirror, 'off']]) {
    load([W, part(0.1)], 'gauss');
    // 1 - exp(-2 x 0.05^2 / 5^2) = 0.02% of it
    near(TRACE.lastTrace.caught.L, 1 - Math.exp(-2 * 0.05 ** 2 / 25), 2e-6, way);
    assert.equal(mostMisses(byId('L')), 'Most of the beam misses it: 0.02% lands on it. The beam is still sent ' + way + ' it whole');
    load([W, part(0.1)], 'field'); assert.match(mostMisses(byId('L')), /The light that goes round it is not followed$/);
    load([W, part(0.1)], 'rays'); assert.equal(mostMisses(byId('L')), '');
    for (const d of [1, 25]) { load([W, part(d)], 'gauss'); assert.equal(mostMisses(byId('L')), '', way + ' ' + d); }
  }
});

// US-230: 92.31% where the areas give 93.75%, and no word that it is a count
test('the share an aperture stops of an evenly lit source says how many rays it is counted from', () => {
  const even = { ...SRC, gauss: false, pattern: 'hex', rays: 11, pol: undefined }, stop = { type: 'stop', id: 'A', name: 'A', x: 30, y: 0, angle: 0, shape: 'round', aperture: 1, outer: 25 };
  for (const m of Object.keys(LIGHT)) {
    load([even, stop], m);
    near(blockedPct(byId('A')), 100 * 84 / 91, 1e-6, m); assert.equal(blockedRays(byId('A')), 91, m);
    assert.match(partHeadline(byId('A')), /^Stops 92\.31% of what its sources emit, counted from 91 rays/, m);
  }
  load([SRC, stop], 'gauss'); assert.equal(blockedRays(byId('A')), 0); assert.doesNotMatch(partHeadline(byId('A')), /counted/);
});

// US-120: "No light reaches it", whatever stood in the way
test('a part no light reaches says where the light ends', () => {
  const D = [{ type: 'screen', id: 'D', name: 'D', x: 80, y: 0, angle: 180, length: 20 }, { type: 'detector', id: 'E', name: 'E', x: 80, y: 0, angle: 180, length: 10, diode: true }];
  const P = (o = {}) => ({ angle: 0, y: 0, x: 20, ...o });
  const ways = [
    ['Stop 1', { type: 'stop', name: 'Stop 1', shape: 'round', aperture: 0, outer: 25, ...P() }], ['Card', { type: 'screen', name: 'Card', length: 25, ...P({ angle: 180 }) }],
    ['Card', { type: 'screen', name: 'Card', length: 25, ...P() }], ['Analyser', { type: 'polariser', name: 'Analyser', axis: 90, length: 25, ...P() }],
    ['Mirror 1', { type: 'mirror', name: 'Mirror 1', length: 25, reflect: 100, ...P() }], ['Block', { ...solid([[20, -10], [50, -10], [50, 10], [20, 10]]), name: 'Block' }],
    ['Rotator', { ...HOUSED, name: 'Rotator', x: 20, y: 5 }]];
  for (const m of Object.keys(LIGHT)) for (const d of D) {
    for (const [name, part] of ways) {
      load([SRC, { id: 'W', ...part }, d], m);
      const says = d.type === 'detector' ? 'No beam reaches it' : 'The light ends at ' + name;      // (the owner's words for a dark photodiode, TB-75)
      assert.equal(darkLine(byId(d.id)), says, m + ', ' + d.type + ', ' + name);
      assert.equal(partHeadline(byId(d.id)), d.type === 'detector' ? says + ' \u00b7 0 mW on it' : says);
    }
    // off the bench, by way of a mirror: no part to name
    load([SRC, { type: 'mirror', id: 'W', name: 'W', length: 25, reflect: 100, ...P({ angle: 135 }) }, d], m);
    assert.equal(darkLine(byId(d.id)), '', m + ', off the bench');
  }
  // two of them, the one that takes more first
  load([SRC, { type: 'cube', id: 'C', name: 'Cube', x: 20, y: 0, angle: 0, size: 12, split: true, R: 30 }, { type: 'screen', id: 'A', name: 'A', x: 40, y: 0, angle: 180, length: 20 }, { type: 'screen', id: 'B', name: 'B', x: 20, y: 30, angle: 270, length: 20 }, { type: 'screen', id: 'B2', name: 'B', x: 20, y: -30, angle: 90, length: 20 }, D[0]], 'gauss');
  assert.equal(darkLine(byId('D')), 'The light ends at A and B');
});

// US-92: a quarter of the power was drawn 0.72 as strong as the whole of it, in a band already faint
test('while a new diffracted field is worked out a screen\u2019s line says its figures are the last one\u2019s, and names what now stops its light at once', async () => {
  const D = { type: 'screen', id: 'Dq', name: 'D', x: 80, y: 0, angle: 180, length: 20 }, says = () => partHeadline(byId('Dq'));
  const done = async () => { for (let i = 0; i < 400 && /worked out/.test(says()); i++) await new Promise(r => setTimeout(r, 25)); return says(); };
  load([SRC, D], 'field'); assert.equal(says(), 'The field here is being worked out\u2026');
  const was = await done(); assert.match(was, /^Beam radius w [^,]+ arriving$/);
  load([{ ...SRC, w0: 0.5 }, D], 'field'); assert.equal(says(), was + ', as last worked out');
  const now = await done(); assert.match(now, /^Beam radius w [^,]+ arriving$/); assert.notEqual(now, was);
  load([SRC, { type: 'polariser', id: 'W', name: 'Analyser', axis: 90, length: 25, x: 20, y: 0, angle: 0 }, D], 'field'); assert.equal(says(), 'The light ends at Analyser');
});

test('a beam is drawn by its power: a quarter plainly fainter than the whole, a thousandth still there, a ten-thousandth gone', async () => {
  const { beamEdge, beamFill, beamSkin, powerFade } = await import('../../src/ui/render.js');
  for (const f of [beamFill, beamEdge, beamSkin]) {
    near(f(1), 1, 1e-12, f.name); assert.equal(f(1e-4), 0, f.name);
    for (let p = 1e-4; p < 1; p *= 1.2) { assert.ok(f(Math.min(1, p * 1.2)) >= f(p), f.name + ' grows'); assert.ok(f(p, true) >= f(p), f.name + ': no fainter with the fading off'); }
  }
  assert.ok(beamFill(0.5) < 0.7 && beamFill(0.25) < 0.45 && beamSkin(0.25) < 0.45, 'a half and a quarter');
  assert.ok(beamEdge(0.001) > 0.3 && beamEdge(0.001) > powerFade(0.001), 'a weak beam keeps its outline');
});

// US-136: one unpolarised laser read "Pulse 1 (45.9 %)" and "Pulse 2 (45.9 %)", and 338 rays for its 169
test('the s and p halves of an unpolarised source are one pulse and one ray each, but where a crystal parts them', async () => {
  const { pulseReport } = await import('../../src/engines/pulse.js');
  const P = { ...SRC, pol: 'none', tau: 100, wavelength: 800, w0: 0.5, width: 1 }, D = { type: 'screen', id: 'D', name: 'D', x: 300, y: 0, angle: 180, length: 60 };
  const G = { type: 'waveplate', id: 'W', name: 'W', x: 100, y: 0, angle: 0, axis: 30 };
  const read = (els, m = 'rays') => { load([...els, D], m); return { R: pulseReport(byId('D')), st: screenStats(byId('D')) }; };
  for (const extra of [[], [G]]) {
    const a = read([P, ...extra]), b = read([{ ...P, pol: 'p' }, ...extra]);
    assert.equal(a.R.branches.length, 1); assert.equal(a.R.branches[0].half, '');
    near(a.R.branches[0].share, b.R.branches[0].share, 1e-9, 'all of it'); near(a.R.dur, b.R.dur, 1e-6 * b.R.dur, 'the same pulse'); near(a.R.peak, b.R.peak, 1e-6 * b.R.peak, 'its peak');
    assert.equal(a.st.count, 11); assert.equal(b.st.count, 11);
  }
  // a calcite displacer: e and o rays side by side, at their own delays, a half each
  const C = read([P, { type: 'crystal', id: 'C', name: 'C', x: 100, y: 0, angle: 180, shape: 'displacer', crystal: 'calcite', size: 20, length: 20 }]);
  assert.deepEqual(C.R.branches.map(b => b.half).sort(), ['p', 's']); assert.equal(C.st.count, 22);
  // through a fibre, whose tip launches each half by itself
  const F = pol => { load([{ ...SRC, pol, w0: 0.0025, tau: 100, wavelength: 800 }, { type: 'fibre', id: 'A', name: 'A', x: 0.01, y: 0, angle: 180 }, { type: 'fibre', id: 'E', name: 'E', x: 50, y: 0, angle: 0 }, { ...D, x: 60 }], 'gauss', { fibres: [{ a: ['A', 0], b: ['E', 0], len: 1 }] });
    return pulseReport(byId('D')).branches.map(b => b.share); };
  assert.equal(F('none').length, 1); near(F('none')[0], F('p')[0], 1e-6, 'through a fibre');
  // a Michelson's two arms arrive as two rays from each, whatever the path between them
  const mich = (pol, d) => {
    load([{ ...SRC, x: -100, pol, rays: 3, tau: 100, wavelength: 800 }, { type: 'cube', id: 'B', name: 'B', x: 0, y: 0, angle: 0, size: 20 }, { type: 'mirror', id: 'M1', name: 'M1', x: 100 + d, y: 0, angle: 180, height: 20 },
      { type: 'mirror', id: 'M2', name: 'M2', x: 0, y: 100, angle: -90, height: 20 }, { ...D, x: 0, y: -100, angle: 90 }], 'rays');
    return [screenStats(byId('D')).count, pulseReport(byId('D')).branches.length];
  };
  assert.deepEqual([mich('p', 0), mich('none', 0)], [[6, 2], [6, 2]]); assert.deepEqual([mich('p', 1), mich('none', 1)], [[6, 2], [6, 2]]);
});

test('an unpolarised pulse split by a crystal and sent one way by a polariser is its two halves\u2019 powers added, with no fringes in its spectrum', async () => {
  const { pulseReport } = await import('../../src/engines/pulse.js');
  const read = pol => { load([{ ...SRC, pol, tau: 1000, wavelength: 800, w0: 0.5, width: 1 }, { type: 'crystal', id: 'C', name: 'C', x: 100, y: 0, angle: 180, shape: 'displacer', crystal: 'calcite', size: 20, length: 3 },
    { type: 'polariser', id: 'Q', name: 'Q', x: 200, y: 0, angle: 0, axis: 45 }, { type: 'screen', id: 'D', name: 'D', x: 300, y: 0, angle: 180, length: 60 }], 'rays'); return pulseReport(byId('D')); };
  const u = read('none'), s = read('s'), p = read('p'), top = Math.max(...u.S), at = (R, t) => { const i = R.t.findIndex(v => v >= t); if (i < 1) return 0; const f = (t - R.t[i - 1]) / (R.t[i] - R.t[i - 1]); return R.I[i - 1] * (1 - f) + R.I[i] * f; };
  assert.equal(u.branches.length, 2);
  // (each half on its own starts its clock with its own first light)
  u.S.forEach((v, i) => near(v, (s.S[Math.round(i * (s.S.length - 1) / (u.S.length - 1))] + p.S[Math.round(i * (p.S.length - 1) / (u.S.length - 1))]) / 2, 0.01 * top, 'the spectrum, sample ' + i));
  u.t.forEach((t, i) => near(u.I[i], (at(s, t) + at(p, t)) / 2, 0.01 * u.peak, 'the pulse at ' + t.toFixed(0) + ' fs'));
  near(u.parts[0].energy, (s.parts[0].energy + p.parts[0].energy) / 2, 1e-6 * u.parts[0].energy, 'its energy'); assert.equal(u.parts.length, 1);
});

// the isolator had no housing: a 4 mm beam through its 5 mm aperture passed whole, 4.4% of it round the polarisers, and back
test('an isolator stops the light outside its aperture, both ways', () => {
  const cut = Math.exp(-2 * 2.5 ** 2 / 2 ** 2), D = { ...at(120), id: 'D' }, I = { type: 'isolator', id: 'I', name: 'I', x: 60, y: 0, angle: 0, length: 5, axis: 0, extinction: 80 };
  const P = { ...WIDE, pol: 'p' };
  for (const m of ['gauss', 'field']) {
    near(reads([P, I, D], m), 1 - cut, 0.002, m);
    assert.ok(reads([P, { ...I, angle: 180 }, D], m) < 1e-6, m + ', from behind');
  }
  // one from an older file is given the rotator's housing; light beyond that goes on round it
  near(reads([{ ...P, w0: 8 }, I, { ...D, length: 80 }], 'gauss'), 1 - Math.exp(-2 * 2.5 ** 2 / 64) + Math.exp(-2 * 7.5 ** 2 / 64), 0.004, 'round the housing');
  load([P, I, D], 'rays'); assert.equal(TRACE.lastTrace.rays.filter(r => r.pts[r.pts.length - 2] > 100).length, 21);
});

/* SP-167: two screens, each with "of the light" under its name: 13.65% of both lasers' on one, 28.36% of one's on the other */
test('the line under a screen\'s name says whose light its share is of', () => {
  const two = { ...SRC, id: 'S2', name: 'Source 2', x: 0, y: 40 }, scr = (id, y, length) => ({ type: 'screen', id, name: id, x: 200, y, angle: 180, length }), says = id => partHeadline(byId(id)).replace(/^.*RMS · /, '');
  const cube = { type: 'cube', id: 'B', name: 'B', x: 100, y: 40, angle: 0, size: 12.7, reflect: 50 };
  for (const m of ['rays', 'gauss']) {
    load([SRC, scr('One', 0, 25)], m); assert.match(says('One'), /^[\d.]+% of the light$/, m + ': one laser');
    load([SRC, two, cube, scr('Both', 20, 100)], m); assert.match(says('Both'), /^[\d.]+% of its 2 sources\u2019 light$/, m + ': both');
    load([SRC, two, cube, scr('Second', 40, 10)], m); assert.match(says('Second'), /^[\d.]+% of Source 2\u2019s light$/, m + ': the second alone');
  }
});
