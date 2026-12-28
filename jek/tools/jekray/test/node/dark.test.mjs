/* Why a part is dark, in words (US-111, US-120): no source, every source at 0 mW, or the light meeting its back or its
   edge. A part the light does reach, or misses for another reason, is told neither. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench } from '../../headless.mjs';

const { ST } = await (await import('../../headless.mjs')).engine();
const { darkLine, missedSide, noSource, underFloor } = await import('../../src/engines/dark.js');
const S = (o = {}) => ({ type: 'source', id: 's', name: 'S', x: -50, y: 0, angle: 0, gauss: true, w0: 1, width: 2, rays: 5, ...o });
const side = async (part, src = {}, light = { envelope: true }, more = []) => { const B = await openBench({ format: 'jekray', version: 1, light, elements: [...(src ? [S(src)] : []), ...more, { id: 'd', name: 'D', x: 20, y: 0, length: 10, ...part }] }); B.trace(); return missedSide(ST.project.elements.find(e => e.id === 'd')); };
const LIGHTS = [{ rays: true, envelope: false, field: false }, { envelope: true }];

test('light from behind and along the face, in Rays and as beams', async () => {
  for (const light of LIGHTS) for (const part of [{ type: 'screen' }, { type: 'detector' }, { type: 'detector', diode: true }]) {
    const at = angle => side({ ...part, angle }, {}, light), n = JSON.stringify([light, part]);
    assert.equal(await at(0), 'back', n); assert.equal(await at(30), 'back', n);
    assert.equal(await at(90), 'edge', n); assert.equal(await at(-90), 'edge', n);
    assert.equal(await at(180), '', n); assert.equal(await at(150), '', n);
  }
  assert.equal(await side({ type: 'screen', angle: 0 }, { gauss: false }, LIGHTS[0]), 'back', 'a fan of rays alone');
});
test('light that goes by, above it, stopped before it, or on another tab is neither', async () => {
  assert.equal(await side({ type: 'screen', angle: 0, y: 30 }), '');
  assert.equal(await side({ type: 'screen', angle: 0, z: 100 }), '');
  assert.equal(await side({ type: 'screen', angle: 0 }, {}, undefined, [{ type: 'screen', id: 'w', name: 'W', x: 0, y: 0, angle: 180, length: 20 }]), '');
});
test('a fold: the screen dropped edge-on in the folded beam says so', async () => {
  const m = { type: 'mirror', id: 'm', name: 'M', x: 20, y: 0, angle: 135, length: 25 };
  assert.equal(await side({ type: 'screen', angle: 180, y: 11 }, {}, undefined, [m]), 'edge');
  assert.equal(await side({ type: 'screen', angle: -90, y: 11 }, {}, undefined, [m]), '');
  assert.equal(await side({ type: 'screen', angle: 90, y: 11 }, {}, undefined, [m]), 'back');
});
test('no source on the bench, and sources at 0 mW', async () => {
  const says = async els => { await openBench({ format: 'jekray', version: 1, elements: els }); return noSource(); };
  const D = { type: 'screen', id: 'd', name: 'D', x: 20, y: 0, angle: 180 };
  assert.equal(await says([D]), 'there is no source on the bench');
  assert.equal(await says([S({ suppressed: true }), D]), 'the source is suppressed');
  assert.equal(await says([S({ power: 0 }), D]), 'the source is at 0 mW');
  assert.equal(await says([S({ power: 0 }), S({ id: 't', name: 'T', power: 0 }), D]), 'every source is at 0 mW');
  assert.equal(await says([S({ power: 0 }), S({ id: 't', name: 'T' }), D]), '');
  assert.equal(await says([{ type: 'fcomp', kind: 'laser', id: 'l', name: 'L', x: 0, y: 0 }, D]), '');
  await openBench({ format: 'jekray', version: 1, elements: [D] });
  assert.equal(darkLine(ST.project.elements[0]), 'No light: there is no source on the bench');
});
/* light under the power floor (US-233): an isolator's return, cos^2(2 theta)/4 of a quarter of the source's 1 mW */
const isolator = (rot, light, floor = 0.1) => openBench({ format: 'jekray', version: 1, light, minPower: floor, elements: [
  { type: 'source', id: 's', name: 'S', x: -100, y: 0, angle: 0, gauss: true, w0: 0.5, width: 0, rays: 1, pol: 'p', power: 1 },
  { type: 'cube', id: 'c', name: 'C', x: -60, y: 0, angle: 0, size: 20, reflect: 50, material: 'none' },
  { type: 'polariser', id: 'a', name: 'A', x: -30, y: 0, angle: 0, length: 25, axis: 0 },
  { type: 'faraday', id: 'f', name: 'F', x: 0, y: 0, angle: 0, length: 25, rotation: rot },
  { type: 'polariser', id: 'b', name: 'B', x: 30, y: 0, angle: 0, length: 25, axis: 45 },
  { type: 'mirror', id: 'm', name: 'M', x: 60, y: 0, angle: 180, length: 25 },
  { type: 'detector', id: 'd', name: 'D', x: -60, y: -50, angle: 90, length: 20 }] });
for (const [name, light] of [['Rays', LIGHTS[0]], ['Gaussian beams', LIGHTS[1]]]) test('light under the power floor says so on a detector: ' + name, async () => {
  // (the cube's faces take the same share at any angle: against the reading at 30°, cos^2(84°) / cos^2(60°))
  const el = () => ST.project.elements.find(e => e.id === 'd');
  let B = await isolator(30, light);
  const mw30 = B.detector('D').mw, want = mw30 * (Math.cos(84 * Math.PI / 180) / 0.5) ** 2;
  assert.ok(mw30 > 0); assert.equal(underFloor(el()), null, 'a reading is not explained away');
  B = await isolator(42, light);
  assert.equal(B.detector('D').mw, 0);
  const before = ST.project.minPower, u = underFloor(el());
  assert.ok(u && Math.abs(u.mw / want - 1) < 0.02, JSON.stringify([u, want]));
  assert.equal(ST.project.minPower, before); assert.equal(B.detector('D').mw, 0);
  assert.equal(darkLine(el()), 'Its light is below the power floor');
});
test('a scan marks the steps whose light fell below the power floor', async () => {
  const { scanSweep } = await import('../../src/ui/optimise.js');
  await isolator(42, LIGHTS[1]);
  const E = id => ST.project.elements.find(e => e.id === id);
  E('f').sweeps = { rotation: { min: 30, max: 44, rate: 1, wave: 'triangle' } };
  const pts = scanSweep(E('f'), 'rotation', E('d'), 'dmw', 6);
  assert.deepEqual(pts.map(q => q.under || 0), pts.map(q => (q.raw > 0 ? 0 : 0.1)));
  assert.ok(pts[0].raw > 0 && pts.some(q => q.under === 0.1), JSON.stringify(pts));
});
test('while the rays are still being traced the Bench panel says so, not that no light crosses the tab (SP-35)', async () => {
  const { benchReadout } = await import('../../src/ui/readouts.js'), { loadProject } = await import('../../src/state/elements.js'), P = await import('../../src/state/project.js'), T = await import('../../src/engines/trace.js');
  loadProject({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, elements: [
    { type: 'source', id: 'S', name: 'S', x: -50, y: 0, angle: 0, wavelength: 633, gauss: true, w0: 1, width: 4, rays: 5 }, { type: 'screen', id: 'D', name: 'D', x: 50, y: 0, angle: 180, length: 20 }] });
  T.traceScene();
  // Rays chosen, the trace on show still the beams' (a slow bench's is worked out in the background)
  P.project.light = { ...P.project.light, rays: true, envelope: false };
  assert.match(benchReadout()[1], /still being traced/);
  T.traceScene();
  assert.ok(benchReadout()[0].some(([k, v]) => k === 'Rays from sources' && v === '5'));
  // and a bench with no light on this tab says that, once traced
  P.project.elements[0].angle = 0; P.project.elements = P.project.elements.filter(e => e.type !== 'source'); T.traceScene();
  assert.doesNotMatch(benchReadout()[1], /being traced/);
});
/* the light of n lasers, each on a screen of its own (powers 10, 9, 8…), and one screen in the dark */
test('the light ends at more places than are named: how many others', async () => {
  const says = async (n, last = 0) => {
    const els = [{ type: 'screen', id: 'd', name: 'Dark', x: 20, y: 200, angle: 180, length: 5 }];
    for (let i = 0; i < n; i++) els.push(S({ id: 's' + i, name: 'S' + i, y: 20 * i, power: last && i === n - 1 ? last : 10 - i }), { type: 'screen', id: 'w' + i, name: 'W' + i, x: 20, y: 20 * i, angle: 180, length: 15, absorb: true });
    const B = await openBench({ format: 'jekray', version: 1, light: { envelope: true }, elements: els }); B.trace(); return darkLine(ST.project.elements[0]);
  };
  assert.equal(await says(3), 'The light ends at W0, W1 and W2');
  assert.equal(await says(4), 'The light ends at W0, W1, W2 and 1 other');
  assert.equal(await says(5), 'The light ends at W0, W1, W2 and 2 others');
  assert.equal(await says(4, 0.05), 'The light ends at W0, W1 and W2');     // (a part that takes under a hundredth of it is not counted)
});
/* Rays are lines with powers: at a double slit narrower than the gaps between them none may go through, and at a
   Michelson's port they add as powers (SP-216) */
test('in Rays a screen says that no ray met a stop\u2019s openings, and that two paths of one laser add without interference', async () => {
  const { partHeadline } = await import('../../src/ui/optimise.js'), light = m => ({ rays: m === 'rays', envelope: m === 'gauss', field: false });
  const says = async (mode, els) => { const B = await openBench({ format: 'jekray', version: 1, light: light(mode), elements: els }); B.trace(); return partHeadline(ST.project.elements.find(e => e.id === 'c')); };
  const src = rays => ({ type: 'source', id: 's', name: 'HeNe', x: -50, y: 0, angle: 0, wavelength: 633, gauss: true, w0: 1, width: 4, rays }), screen = { type: 'screen', id: 'c', name: 'Cam', x: 60, y: 0, angle: 180, length: 25 };
  const slits = { type: 'stop', id: 'd', name: 'Slits', x: 0, y: 0, shape: 'double', aperture: 0.04, sep: 0.25, outer: 25 };
  assert.match(await says('rays', [src(11), slits, screen]), /^No ray meets an opening of Slits: choose Gaussian beams/);
  assert.match(await says('rays', [src(201), slits, screen]), /^Spot .* of the light, counted from 201 rays$/);
  assert.match(await says('gauss', [src(11), slits, screen]), /^Spot /);
  assert.equal(await says('rays', [src(11), { ...slits, shape: 'disc', aperture: 10 }, screen]), 'The light ends at Slits');
  const mm = [src(5), { type: 'cube', id: 'b', name: 'BS', x: 0, y: 0, angle: 0, size: 20, split: 50 }, { type: 'mirror', id: 'm', name: 'A', x: 50, y: 0, angle: 180, length: 20 },
    { type: 'mirror', id: 'n', name: 'B', x: 0, y: 50, angle: 270, length: 20 }, { ...screen, x: 0, y: -50, angle: 90 }];
  assert.match(await says('rays', mm), /^Spot .*\. Its power and spot add the paths as powers in Rays, without interference/);
  assert.doesNotMatch(await says('gauss', mm), /interference/);
  // (one path, through an uncoated lens: nothing to say)
  assert.match(await says('rays', [src(11), { type: 'lens', id: 'l', name: 'L', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] }, screen]), /^Spot .* of the light$/);
});
/* beams that cancel over the whole of a screen (SP-273): the Mach-Zehnder example's Output 2 read 5e-20 mW, and gave the RMS
   spot and the profile of the rounding of a sum that is nothing */
test('a screen whose beams cancel is dark: no spot, no curve, in every light model, and it says why', async () => {
  const { default: fs } = await import('node:fs');
  const { screenStats, binnedField } = await import('../../src/engines/screen-stats.js'), { diffraction } = await import('../../src/engines/pd-cavity.js'), { metricRaw } = await import('../../src/ui/optimise.js');
  const demo = JSON.parse(fs.readFileSync(new URL('../../../demos/mach-zehnder.jekray', import.meta.url), 'utf8'));
  const at = async (light, off = 0) => {
    const d = JSON.parse(JSON.stringify(demo)); d.light = { rays: false, envelope: false, field: false, ...light };
    const m = d.elements.find(e => e.type === 'mirror' && !(e.reflect < 100)); m.y += off;
    const B = await openBench(d); B.trace(); return ['Output 1', 'Output 2'].map(n => ST.project.elements.find(e => e.name === n));
  };
  for (const light of [{ envelope: true }, { field: true }]) {
    const [one, two] = await at(light), s = screenStats(two), b = binnedField(two);
    assert.deepEqual([s.dark, s.beams, s.mw, s.powerPct, s.rms, s.full, s.centroid, s.stokes.S0, s.interference], [true, 2, 0, 0, null, null, null, 0, 0]);
    assert.ok(b.max === 0 && b.coh.every(v => v === 0) && b.incMax > 0, 'no curve');
    // what it would have were the two added as powers is half of what the bright output has, all of the light
    assert.ok(Math.abs(s.incMw - screenStats(one).mw / 2) < 1e-9, s.incMw + ' against half of ' + screenStats(one).mw);
    assert.equal(metricRaw(two, 'rms'), null); assert.equal(metricRaw(two, 'power'), 0);
    assert.match(darkLine(two), /^Dark: the beams that reach it cancel/);
    assert.equal(screenStats(one).dark, undefined);
    if (light.field) { const D = diffraction(two); assert.deepEqual([D.dark, D.power, D.peak, D.interference, D.stokes], [true, 0, 0, 0, null]); }
  }
  // (Rays gives powers, added as powers; its curve, added as fields, has nothing to draw)
  const [, r] = await at({ rays: true }); assert.equal(binnedField(r).max, 0);
  // a hundredth of a nanometre off it there is light, little as it is, and its spot is the beam's
  const [o1, o2] = await at({ envelope: true }, 1e-8), s = screenStats(o2);
  assert.ok(!s.dark && s.mw > 1e-12 && s.mw < 1e-7, 'some light: ' + s.mw);
  assert.ok(Math.abs(s.rms - screenStats(o1).rms) < 0.02, 'its spot ' + s.rms);
});

/* seven lasers, each through a modulator of its own onto a screen of its own, driven alike a seventh of a cycle apart: the light of
   the moment is strongest on each in turn */
test('while the drives play, where the light ends names the same parts all through their cycle (TB-75)', async () => {
  const { CLOCK } = await import('../../src/state/clock.js'), els = [{ type: 'screen', id: 'd', name: 'Dark', x: 60, y: 400, angle: 180, length: 5 }], fibres = [];
  for (let i = 0; i < 7; i++) {
    els.push(S({ id: 's' + i, name: 'S' + i, y: 40 * i, pol: 's', power: 1 }), { type: 'eom', id: 'm' + i, name: 'M' + i, x: 0, y: 40 * i, angle: 0, length: 6, emode: 'amplitude', bias: 90, beta: 0, loss: 0, vpi: 5, ext: true },
      { type: 'screen', id: 'w' + i, name: 'W' + i, x: 40, y: 40 * i, angle: 180, length: 15, absorb: true }, { type: 'elec', kind: 'sig', id: 'g' + i, name: 'G' + i, x: -20, y: 40 * i + 20, wave: 'sine', f: 0.5, amp: 2.4, phase: 360 / 7 * i });
    fibres.push({ a: ['g' + i, 0], b: ['m' + i, 0], wire: true });
  }
  const B = await openBench({ format: 'jekray', version: 1, light: { envelope: true }, elements: els, fibres }), T = await import('../../src/engines/trace.js'), was = { ...CLOCK }, said = [], strongest = new Set();
  try {
    CLOCK.live = true; CLOCK.on = null; CLOCK.rate = 1;
    for (let k = 0; k < 80; k++) { CLOCK.at = 0.05 * k; B.trace(); said.push(darkLine(ST.project.elements[0])); const e = Object.entries(T.lastTrace.tally[ST.project.tab].ends).sort((a, b) => b[1] - a[1])[0]; strongest.add(e[0]); }
  } finally { Object.assign(CLOCK, was); }
  assert.ok(strongest.size >= 5, 'the strongest goes round them: ' + [...strongest]);
  // (it settles within the first cycle, 2 s, and is the same all through the next)
  assert.deepEqual([...new Set(said.slice(40))], ['The light ends at W0, W1, W2 and 4 others']);
});
