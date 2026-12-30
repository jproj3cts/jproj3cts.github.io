/* What a field sweep's rendered frames are kept under. The bench's field is keyed by the light (popKeyOf over the
   trace) and the 3D volumes by that and the board as the light meets it (volLightBox): an edit the light never reaches
   (a part off the beam, which may make the board bigger) or a change of how the field is drawn (Light › Field
   intensity) leaves every key as it was, so a sweep renders on and plays every frame; an edit in the beam changes the
   key, and the sweep renders again (ui/sweeps.js sweepBenchEdited). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { openBench, engine } from '../../headless.mjs';

const BENCH = { format: 'jekray', version: 1, minPower: 2, light: { rays: true, envelope: false, field: true, scale: 'lin', byPower: true }, elements: [
  { type: 'source', id: 'S', name: 'Source 1', x: -60, y: 0, angle: 0, wavelength: 633, rays: 41, width: 4, gauss: true, w0: 2, pattern: 'hex' },
  { type: 'cube', id: 'C', name: 'Beam splitter 1', x: 0, y: 0, angle: 5, size: 12.7, reflect: 50 },
  { type: 'mirror', id: 'M', name: 'Mirror off', x: -110, y: 80, angle: 0, diameter: 12.7 },
  { type: 'mirror', id: 'M2', name: 'Mirror in', x: 60, y: 0, angle: 45, diameter: 25.4 }] };

async function setup() {
  const B = await openBench(BENCH); B.trace();
  const E = await engine();
  const BT = await import('../../src/engines/beam-tree.js'), VOL = await import('../../src/engines/volume.js');
  const el = name => E.ST.project.elements.find(e => e.name === name);
  const key = () => { B.trace(); return BT.popKeyOf(E.TRACE.lastTrace.beams, BT.popSources()); };
  return { B, E, BT, VOL, el, key };
}

test('a part moved where the light never goes leaves the field key; one moved in the beam changes it', async () => {
  const { el, key } = await setup();
  const k0 = key();
  el('Mirror off').x = -160; el('Mirror off').y = 120;
  assert.equal(key(), k0, 'off the beam: the same field');
  el('Mirror in').x = 70;
  assert.notEqual(key(), k0, 'in the beam: another field');
});

test('the field intensity scale is how the field is drawn, not part of its key', async () => {
  const { E, key } = await setup();
  const k0 = key();
  for (const sc of ['log', 'log60', 'lin']) { E.ST.project.light.scale = sc; assert.equal(key(), k0, sc); }
});

test('a 3D volume is kept under the board as the light meets it, and is the same on any board that holds the light', async () => {
  const { E, BT, VOL, key } = await setup();
  key();
  const beams = E.TRACE.lastTrace.beams, srcs = BT.popSources();
  // the board grown on the side no light reaches (a part put far behind the source), and on one side the light leaves by
  const bb = [-212, -112, 163, 188], behind = [-412, -112, 163, 188], ahead = [-212, -400, 163, 400];
  assert.deepEqual(VOL.volLightBox(behind, beams, srcs), VOL.volLightBox(bb, beams, srcs), 'grown behind the source: the same key');
  assert.notDeepEqual(VOL.volLightBox(ahead, beams, srcs), VOL.volLightBox(bb, beams, srcs), 'grown where the light runs on: another key');
  const R = BT.popRun(beams, srcs, {}), tab = E.ST.project.tab;
  const a = VOL.volData(R.segs, tab, bb, null), b = VOL.volData(R.segs, tab, behind, null), c = VOL.volData(R.segs, tab, VOL.volLightBox(bb, beams, srcs), null);
  const sig = V => V.segs.map(s => [s.i, s.ts.length, s.ts[0].toFixed(6), s.ts[s.ts.length - 1].toFixed(6)].join()).join(';');
  assert.ok(a.segs.length > 0, 'there is a volume');
  assert.equal(sig(b), sig(a), 'the volume on the bigger board is the same');
  assert.equal(sig(c), sig(a), 'cutting to the light box is cutting to the board');
});

test('how a screen’s pattern is drawn (on its face in 3D, to which scale) is no part of the trace’s key or of its field’s', async () => {
  const B = await openBench(Object.assign({}, BENCH, { elements: BENCH.elements.concat([{ type: 'screen', id: 'D', name: 'Screen', x: 30, y: 0, angle: 180, length: 20 }]) })); B.trace();
  const E = await engine(), DF = await import('../../src/engines/diffraction.js');
  const scr = E.ST.project.elements.find(e => e.id === 'D');
  const keys = () => { B.trace(); const J = DF.popScreenPrep(scr); return [E.TRACE.traceKeyNow(), J && J.key]; };
  const k0 = keys();
  assert.ok(k0[1], 'the light reaches the screen');
  scr.faceMap = true; assert.deepEqual(keys(), k0, 'the pattern on its face');
  scr.mapScale = 'log'; assert.deepEqual(keys(), k0, 'its scale');
  scr.length = 22; assert.notDeepEqual(keys(), k0, 'its size is part of both');
});

test('a 3D volume’s segments carry their beams’ colours, and segments added together the colour of both by power', async () => {
  const VOL = await import('../../src/engines/volume.js');
  assert.deepEqual(VOL.volRgb('#ff8000').map(v => +v.toFixed(3)), [1, 0.502, 0]);
  assert.deepEqual(VOL.volRgb(undefined), [1, 1, 1]);
  const { E, BT } = await setup();
  const beams = E.TRACE.lastTrace.beams, srcs = BT.popSources(), R = BT.popRun(beams, srcs, {});
  const V = VOL.volData(R.segs, E.ST.project.tab, [-212, -112, 163, 188], null);
  assert.ok(V.segs.length > 0 && V.segs.every(s => Array.isArray(s.rgb) && s.rgb.length === 3 && s.rgb.every(c => c >= 0 && c <= 1)), 'each has a colour');
  // two of one shape, a red of three parts and a blue of one: three quarters red
  const seg = (rgb, cw) => ({ two: false, M: 2, o: [0, 0, 0], e: [1, 0, 0], ts: [0, 1], rmax: [1, 1], I: new Float32Array([1, 1, 1, 1]), peak: 1, coh: 0, launch: Math.random(), rgb, cw });
  const m = VOL.volMerge([seg([1, 0, 0], 3), seg([0, 0, 1], 1)]);
  assert.equal(m.segs.length, 1);
  assert.deepEqual(m.segs[0].rgb, [0.75, 0, 0.25]);
  assert.equal(m.segs[0].I[0], 2);
});

test('a screen’s figures made without the Strehl ratio (a sweep’s steps) are the same figures, and the ratio put in later is the same ratio', async () => {
  // (the ideal behind the ratio is the whole field run over again, so a step rendered ahead leaves it out: noStrehl)
  const { engine } = await import('../../headless.mjs'); const E2 = await engine();
  const { popRun } = await import('../../src/engines/beam-tree.js');
  const { popDiffraction, popScreenPrep, popStrehlFill, popStrehlIdeal, popStrehlSet } = await import('../../src/engines/diffraction.js');
  const { strehlOf, popScreenCache } = await import('../../src/engines/pd-cavity.js');
  for (const round of [true, false]) {
    E2.EL.loadProject({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, elements: [
      { type: 'source', id: 'S', name: 'Laser', x: -100, y: 0, angle: 0, wavelength: 633, gauss: true, w0: 2, popN: 256, rays: 3, width: 6, ...(round ? {} : { popModel: '2d' }) },
      { type: 'lens', id: 'L', name: 'L1', x: 0, y: round ? 0 : 0.8, angle: 0, diameter: 12.7, surfaces: [{ R: 51.5 }, { R: null }], gaps: [4], materials: [{ glass: 'N-BK7' }] },
      { type: 'screen', id: 'C', name: 'Sc', x: 100, y: 0, angle: 180, length: 10 }] });
    E2.TRACE.setLastTraceKey(null); E2.TRACE.traceScene(); popScreenCache.clear();
    const el = E2.EL.getEl('C'), J = popScreenPrep(el), run = () => popRun(E2.TRACE.lastTrace.beams, J.srcs, { keep: J.keep });
    const full = popDiffraction(el, run()), bare = popDiffraction(el, run(), { noStrehl: true });
    assert.ok(full.strehl > 0 && full.strehl <= 1.0001, 'a ratio to compare: ' + full.strehl);
    assert.equal(bare.strehl, null); assert.equal(bare.strehlLeft, true);
    for (const k of Object.keys(full)) if (typeof full[k] !== 'function' && !/^strehl/.test(k)) assert.deepEqual(bare[k], full[k], k + ' is the same without it');
    // put in from the same run, and from the ideal alone as a worker sends it
    const twin = Object.assign({}, bare), I = popStrehlIdeal(el, run());
    assert.equal(popStrehlFill(el, run(), bare).strehl, full.strehl); assert.equal(bare.strehlLeft, undefined);
    assert.equal(popStrehlSet(twin, I).strehl, full.strehl);
    assert.equal(strehlOf(el), full.strehl, 'and asked of the bench as it stands');
  }
});

test('a screen’s figures made without its trap (a sweep’s steps, its Trap tab shut) are the same figures, and the trap put in later is the same trap', async () => {
  const fs = await import('node:fs');
  const E = await engine();
  const DIF = await import('../../src/engines/diffraction.js'), BT = await import('../../src/engines/beam-tree.js'), PD = await import('../../src/engines/pd-cavity.js');
  for (const demo of ['dipole-trap', 'optical-lattice']) {
    const B = await openBench(JSON.parse(fs.readFileSync(new URL('../../../demos/' + demo + '.jekray', import.meta.url), 'utf8'))); B.trace();
    const scr = E.ST.project.elements.find(e => e.type === 'screen' && e.trap && e.trap !== 'none');
    assert.ok(scr, demo + ' has a screen with a trap');
    const J = DIF.popScreenPrep(scr), run = () => BT.popRun(E.TRACE.lastTrace.beams, J.srcs, { keep: J.keep });
    const full = DIF.popDiffraction(scr, run()), lite = DIF.popDiffraction(scr, run(), { noTrap: true });
    assert.ok(full.trap && !full.trap.error, 'a trap');
    assert.equal(lite.trapLeft, true); assert.equal(lite.trap, undefined);
    const plain = D => JSON.stringify(D, (k, v) => k === 'trap' || k === 'trapLeft' ? undefined : ArrayBuffer.isView(v) ? Array.from(v) : v);
    assert.equal(plain(lite), plain(full), demo + ': everything but the trap the same');
    DIF.popTrapSet(lite, DIF.popTrapOf(scr, run()));
    assert.equal(lite.trapLeft, undefined);
    assert.equal(JSON.stringify(lite.trap), JSON.stringify(full.trap), demo + ': the trap put in later');
    // and asked for on the spot, from figures kept without it
    PD.popScreenCache.set(scr.id, { key: J.key, D: DIF.popDiffraction(scr, run(), { noTrap: true }) });
    assert.equal(JSON.stringify(PD.trapOf(scr)), JSON.stringify(full.trap));
  }
});

test('the slices drawn of a group whose light a change leaves alone are kept, and are the slices a fresh run draws', async () => {
  const { B, E, BT, el } = await setup();
  if (!globalThis.ImageData) globalThis.ImageData = class { constructor(a, b) { this.width = a; this.height = b; this.data = new Uint8ClampedArray(a * b * 4); } };
  const C = BT.popSliceCache, wipe = () => { C.map.clear(); C.bytes = 0; BT.popStepCache.map.clear(); BT.popStepCache.bytes = 0; };
  const draw = () => { B.trace(); C.hits = C.misses = 0; const R = BT.popRun(E.TRACE.lastTrace.beams, BT.popSources(), { draw: true });
    return R.segs.filter(sg => sg.draw).map(sg => ({ i: sg.i, ts: sg.draw.ts, Ys: sg.draw.Ys, lin: Array.from(sg.draw.lin), gs: Array.from(sg.draw.gs), alpha: sg.draw.alpha, dec: sg.draw.dec, members: sg.draw.members })); };
  wipe();
  const first = draw(), groups = first.length;
  assert.ok(groups >= 3 && C.hits === 0 && C.misses === groups, 'a first run slices every group: ' + groups + ', ' + C.misses);
  // the same bench again: every group from what was kept, the same to the last bit, in arrays of its own
  const again = draw();
  assert.equal(C.hits, groups);
  assert.deepEqual(again, first);
  // the mirror past the splitter moved: the light before it is drawn as kept, the light after it sliced again
  el('Mirror in').x = 70;
  const moved = draw();
  assert.ok(C.hits >= 1 && C.misses >= 1 && C.hits + C.misses === moved.length, 'some kept, some sliced: ' + C.hits + ', ' + C.misses);
  wipe();
  assert.deepEqual(draw(), moved, 'as a run with nothing kept draws them');
  // the intensity scale is how they are drawn: the kept slices, shown to the new scale
  E.ST.project.light.scale = 'log';
  const log = draw();
  assert.equal(C.misses, 0);
  assert.ok(log.every((g, k) => g.dec !== moved[k].dec) && log.every((g, k) => assert.deepEqual(g.lin, moved[k].lin) || true));
});

test('the ideal behind a Strehl ratio from the trace alone, where one beam arrives, is the ideal found after a run of the real field', async () => {
  // (a still bench asks a second worker for it while the first carries the real field: popStrehlLone)
  const fs = await import('node:fs');
  const { engine } = await import('../../headless.mjs'); const E2 = await engine();
  const { popRun, popStepCache } = await import('../../src/engines/beam-tree.js');
  const { popScreenPrep, popStrehlIdeal, popStrehlLone } = await import('../../src/engines/diffraction.js');
  let lone = 0, many = 0;
  for (const demo of ['dipole-trap', 'poissons-spot', 'youngs-double-slit', 'bessel-beam', 'mach-zehnder', 'michelson']) {
    E2.EL.loadProject(JSON.parse(fs.readFileSync(new URL('../../../demos/' + demo + '.jekray', import.meta.url), 'utf8')));
    E2.TRACE.setLastTraceKey(null); E2.TRACE.traceScene();
    for (const el of E2.ST.project.elements.filter(e => e.type === 'screen')) {
      const J = popScreenPrep(el); if (!J) continue;
      popStepCache.map.clear(); popStepCache.bytes = 0;                    // as a worker that has run nothing of the real field
      const quick = popStrehlLone(el, J);
      const full = popStrehlIdeal(el, popRun(E2.TRACE.lastTrace.beams, J.srcs, { keep: J.keep }));
      if (quick === null) { many++; continue; }
      lone++;
      assert.ok(Object.is(quick, full), demo + ', ' + el.name + ': ' + quick + ' against ' + full);
    }
  }
  assert.ok(lone >= 4 && many >= 2, 'screens with one arrival and with several were both tried: ' + lone + ', ' + many);
});

test('the slices drawn along the beams keep to the scene’s budget wherever the run is drawn, the workers included', async () => {
  const fs = await import('node:fs');
  const BT = await import('../../src/engines/beam-tree.js');
  // the budget shared out: the most for a few beams, fewer each for many, never under six
  const beams = n => Array.from({ length: n }, () => ({ src: 's' })).concat([{ src: 'other' }]);
  assert.equal(BT.popPerFor(beams(10), [{ id: 's' }]), 48);
  assert.equal(BT.popPerFor(beams(100), [{ id: 's' }]), 18);
  assert.equal(BT.popPerFor(beams(1000), [{ id: 's' }]), 6);
  // every run that draws is given it: the page's, a sweep's and the workers' (which drew every segment at the most)
  for (const f of ['src/worker/main.js', 'src/ui/heavy.js', 'src/ui/sweeps.js']) {
    const text = fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
    // (every set of options that draws, in the call or named before it)
    const draws = text.match(/\{[^{}\n]*\bdraw: true[^}]*\}/g) || [];
    assert.ok(draws.length > 0, f + ' draws a run');
    for (const d of draws) assert.ok(/per: popPerFor\(/.test(d), f + ' draws with the budget: ' + d);
  }
});

test('a tight focus drawn with wide stray light on the same path keeps rows of the picture on the focus', async () => {
  const fs = await import('node:fs');
  const B = await openBench(JSON.parse(fs.readFileSync(new URL('../../../demos/levitated-trap.jekray', import.meta.url), 'utf8'))); B.trace();
  const E = await engine(), BT = await import('../../src/engines/beam-tree.js');
  const beams = E.TRACE.lastTrace.beams, srcs = BT.popSources();
  const R = BT.popRun(beams, srcs, { draw: true, per: BT.popPerFor(beams, srcs) });
  // the trap's focus is at the origin, its waist 1.3 um; light most of a millimetre wide runs with it through the lens pair
  let seen = 0;
  for (const sg of R.segs) {
    const b = sg.b, D = sg.draw;
    if (!D || D.members < 2) continue;
    const tp = -b.x0 * b.dx - b.y0 * b.dy, off = Math.abs(b.x0 * b.dy - b.y0 * b.dx);
    if (tp < 0.5 || tp > b.len - 0.5 || off > 1e-3 || popWaist(sg) > 0.01) continue;
    seen++;
    let k = 0; for (let j = 0; j < D.ts.length; j++) if (Math.abs(D.ts[j] - tp) < Math.abs(D.ts[k] - tp)) k = j;
    const col = D.lin.subarray(k * 192, (k + 1) * 192), peak = Math.max(...col), lit = [...col].filter(v => v > 0.5 * peak).length;
    assert.ok(D.Ys[k] > 0.5, 'the slice is still drawn out to the stray light, hundreds of times as wide: ' + D.Ys[k]);
    assert.ok(D.Yi[k] < 0.01, 'half its rows are on the focus, microns wide: ' + D.Yi[k]);
    assert.ok(lit >= 12, 'the focus is ' + lit + ' rows across at half its height (it was 2 to 4)');
    // and the bright rows span the waist: a 1.3 um waist is 1.5 um across at half height
    const span = lit * 2 * D.Yi[k] / 96;
    assert.ok(span > 0.8e-3 && span < 3e-3, 'which is ' + (span * 1000).toFixed(2) + ' um across');
  }
  assert.ok(seen >= 2, 'both trap beams were found: ' + seen);
  function popWaist(sg) { const F = sg.F0, lam = F.lam0 / F.n; return Math.sqrt(lam * F.zR / Math.PI); }
});

test('a preview’s coarse run holds a finer 2D grid to its own, leaves a round beam alone, and leaves nothing a full run takes up', async () => {
  // (a sweep's first pass, ui/sweeps.js renderOnPool: setPopCoarse(n) for the run, its fields kept under keys of their own)
  const E = await engine(), BT = await import('../../src/engines/beam-tree.js');
  // (a lens off the axis makes any beam's field 2D; on it, a round beam's stays radial)
  const bench = (model, y = 0.3) => ({ format: 'jekray', version: 1, light: { rays: true, envelope: false, field: true, scale: 'lin', byPower: true }, elements: [
    Object.assign({ type: 'source', id: 'S', name: 'Laser', x: -60, y: 0, angle: 0, wavelength: 1064, power: 100, rays: 7, width: 2, gauss: true, w0: 0.4, popN: 256 }, model),
    { type: 'lens', id: 'L', name: 'Lens', x: -10, y, angle: 0, f: 40, length: 20 },
    { type: 'screen', id: 'D', name: 'Screen', x: 30, y: 0, angle: 180, length: 20 }] });
  const wipe = () => { BT.popStepCache.map.clear(); BT.popStepCache.bytes = 0; BT.popSliceCache.map.clear(); BT.popSliceCache.bytes = 0; };
  const run = () => { const beams = E.TRACE.lastTrace.beams, srcs = BT.popSources(); return BT.popRun(beams, srcs, { draw: true, per: BT.popPerFor(beams, srcs) }); };
  const grids = R => [...new Set(R.segs.map(s => s.F0 && s.F0.N).filter(Boolean))];
  const same = (A, B) => A.segs.length === B.segs.length && A.segs.every((s, i) => { const t = B.segs[i]; if (!s.F0 !== !t.F0) return false; if (!s.F0) return true;
    return s.F0.N === t.F0.N && ['re', 'im'].every(k => s.F0[k].length === t.F0[k].length && s.F0[k].every((v, j) => v === t.F0[k][j])); });
  try {
    const B = await openBench(bench({ popModel: '2d' })); B.trace();
    wipe(); const fresh = run();
    assert.deepEqual(grids(fresh), [256], 'the full run: the source’s grid');
    wipe(); BT.setPopCoarse(128); const coarse = run();
    assert.equal(BT.popCoarseHit(), 256, 'the source’s grid was held');
    assert.deepEqual(grids(coarse), [128], 'the coarse run: the preview’s grid');
    BT.setPopCoarse(0);
    const after = run();          // (the caches hold the coarse run's fields: the full one takes none of them)
    assert.equal(BT.popCoarseHit(), 0);
    assert.ok(same(after, fresh), 'the full run after a coarse one is the full run');
    // a grid no finer than the preview's is its own
    BT.setPopCoarse(512); wipe(); const wide = run();
    assert.equal(BT.popCoarseHit(), 0, 'no source held');
    assert.ok(same(wide, fresh));
    BT.setPopCoarse(0);
    // a round beam's field is radial: nothing to hold
    const B2 = await openBench(bench({}, 0)); B2.trace();
    wipe(); const r0 = run(); wipe(); BT.setPopCoarse(128); const r1 = run();
    assert.equal(BT.popCoarseHit(), 0, 'a round beam is not held');
    assert.ok(same(r0, r1), 'and its run is the full one');
  } finally { BT.setPopCoarse(0); wipe(); }
});

test('the field’s key is the same whichever order a part’s settings stand in: a tip set by a sweep’s step, and one the bench was loaded with', async () => {
  // (norm leaves a tip of 0 out, so one set later comes last among the part's settings; loaded set, it comes where norm
  // puts it. The page and a worker loaded at another step of the sweep wrote one light as two keys, and half a
  // rendered sweep's frames were kept under keys the page never asked for.)
  const E = await engine(), BT = await import('../../src/engines/beam-tree.js');
  const bench = tip => ({ format: 'jekray', version: 1, light: { rays: true, envelope: false, field: true }, elements: [
    { type: 'source', id: 'S', name: 'Laser', x: -60, y: 0, angle: 0, wavelength: 633, rays: 5, width: 2, gauss: true, w0: 0.5 },
    Object.assign({ type: 'mirror', id: 'M', name: 'Mirror', x: 0, y: 0, angle: 45, diameter: 25.4 }, tip ? { tip } : {}),
    { type: 'screen', id: 'D', name: 'Screen', x: 0, y: 60, angle: 270, length: 30 }] });
  const key = () => { E.TRACE.setLastTraceKey(null); E.TRACE.traceScene(); return BT.popKeyOf(E.TRACE.lastTrace.beams, BT.popSources()); };
  await openBench(bench(2)); const loaded = key(), M1 = E.ST.project.elements.find(e => e.id === 'M');
  await openBench(bench(0)); const M2 = E.ST.project.elements.find(e => e.id === 'M'); M2.tip = 2; const set = key();
  assert.notDeepEqual(Object.keys(M1), Object.keys(M2), 'the settings stand in two orders (else this checks nothing)');
  assert.equal(set, loaded, 'one light, one key');
  M2.tip = 1;
  assert.notEqual(key(), loaded, 'another tip is another key');
});

test('a body’s view from above is kept for each pose it has stood in: a sweep’s steps come back to views already made', async () => {
  const TV = await import('../../src/core/topview.js');
  // a wedge, six triangles' worth of a prism
  const T = new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 5, 10, 0, 5, 0, 10, 5, 0, 0, 0, 10, 0, 0, 10, 0, 5, 0, 0, 0, 10, 0, 5, 0, 0, 5]);
  const a = TV.trisTopView('wedge', T, 0, 0), b = TV.trisTopView('wedge', T, 3, 0), c = TV.trisTopView('wedge', T, -3, 1);
  assert.notEqual(a, b); assert.notEqual(b, c);
  for (let k = 0; k < 3; k++) {
    assert.equal(TV.trisTopView('wedge', T, 0, 0), a, 'level again: the view made before');
    assert.equal(TV.trisTopView('wedge', T, 3, 0), b);
    assert.equal(TV.trisTopView('wedge', T, -3, 1), c);
  }
  const T2 = T.slice(); T2[2] = 1;
  assert.notEqual(TV.trisTopView('wedge', T2, 0, 0), a, 'another shape under the same name: its own view');
  // (and no more than its keep, however many poses: on a coarse grid, which makes each view at once)
  for (let k = 0; k < 2000; k++) TV.trisTopView('wedge', T, k / 100, 0, 16);
  assert.ok(TV.topViewCache.size <= 1500, 'kept: ' + TV.topViewCache.size);
});

test('a sweep’s step is kept without its 2D legs’ samples: the grid, pilots and drawn slices stay, a round leg stays whole, and the page’s unpacking gives such a leg no light to ask for', async () => {
  const E = await engine(), BT = await import('../../src/engines/beam-tree.js'), W = await import('../../src/worker/main.js'), PW = await import('../../src/page/workers.js');
  const fs = await import('node:fs'), demo = name => JSON.parse(fs.readFileSync(new URL('../../../demos/' + name + '.jekray', import.meta.url), 'utf8'));
  const d = demo('michelson');
  for (const e of d.elements) if (e.type === 'source') { e.popN = 128; e.popModel = '2d'; }
  const B = await openBench(d); B.trace(); E.ST.project.light.field = true;
  const beams = E.TRACE.lastTrace.beams, srcs = BT.popSources();
  const views = o => Object.values(o || {}).filter(v => ArrayBuffer.isView(v)).reduce((a, v) => a + v.byteLength, 0);
  const R = BT.popRun(beams, srcs, {}), whole = R.segs.reduce((a, sg) => a + views(sg.F0), 0);
  assert.ok(R.segs.length > 4 && R.segs.every(sg => sg.eng === '2d') && whole > 1e6, 'a 2D run with its samples: ' + whole + ' bytes');
  const was = R.segs.map(sg => ({ F0: sg.F0, ax: sg.F0.ax, ay: sg.F0.ay, N: sg.F0.N, n: sg.F0.n, lam0: sg.F0.lam0 }));
  // as a worker sends a sweep's step (bare: no drawing in Node), and as the page takes it up
  const sent = structuredClone(W.fwPackRun(R, [], true, true));
  assert.equal(sent.segs.reduce((a, sg) => a + views(sg.F0), 0), 0, 'no samples are sent');
  sent.segs.forEach((sg, q) => { assert.ok(sg.F0.slim, 'marked'); assert.deepEqual([sg.F0.N, sg.F0.n, sg.F0.lam0, sg.F0.ax, sg.F0.ay], [was[q].N, was[q].n, was[q].lam0, was[q].ax, was[q].ay], 'its grid and pilots as they were'); });
  assert.ok(R.segs.every((sg, q) => sg.F0 === was[q].F0 && sg.leg), 'the worker’s own run is left whole');
  const got = PW.fwUnpackRun(sent, beams);
  assert.ok(got.slim && got.segs.every(sg => sg.leg === null && sg.b === beams[sg.i] && sg.src && sg.src.id), 'unpacked: slim, each leg with its beam and source and no light');
  // sent whole where it is not a sweep's step
  const full = PW.fwUnpackRun(structuredClone(W.fwPackRun(R, [], true)), beams);
  assert.ok(!full.slim && full.segs.every(sg => sg.leg && views(sg.F0) > 0), 'a run asked for whole comes whole');
  // in place, as the page does for a step it renders itself; twice over changes nothing more
  const R2 = BT.popRun(beams, srcs, {});
  BT.runSlim(R2); BT.runSlim(R2);
  assert.ok(R2.slim && R2.segs.every(sg => sg.F0.slim && sg.leg === null && views(sg.F0) === 0), 'made slim in place');
  // a round leg is a line of samples: kept
  const plain = demo('michelson'); plain.elements = plain.elements.filter(e => e.type !== 'stl');        // (a mount near the light has its legs 2D)
  const B3 = await openBench(plain); B3.trace(); E.ST.project.light.field = true;
  const b3 = E.TRACE.lastTrace.beams, R3 = BT.runSlim(BT.popRun(b3, BT.popSources(), {}));
  assert.ok(R3.segs.length && R3.segs.every(sg => sg.eng !== '2d' && sg.leg && views(sg.F0) > 0) && !R3.slim, 'round legs are left as they are');
});

/* A render worker is sent the bench only when it differs from the one it was sent last (ui/sweeps.js swAsk). A sweep's
   step changes the worker's bench by its swept values, so after one the worker is no longer at the bench it was sent:
   the next job of another kind (the 3D view's share of a paused step's field, 'volpart') must send the bench again. It
   did not when the paused step's bench read as the one sent before (the sweep paused where its render began): the
   worker, still at the last step it rendered, answered as another bench, the page asked again every frame, and the 3D
   view never got its field (the browser check "A sweep of a 2D field keeps each step…" failed one run in four). */
test('a render worker that has rendered a sweep’s step is sent the bench again before any other job', async () => {
  await engine();
  const { swAsk } = await import('../../src/ui/sweeps.js');
  const got = [], W = { w: { postMessage: m => got.push(m) }, sent: null, jobs: new Map(), seq: 0 };
  const P = '{"bench":"as paused"}', ask = (args, kind) => { swAsk(W, P, args, kind); return got[got.length - 1]; };
  assert.ok(ask({ sets: [['L', 'y', 0]] }).proj, 'the first job carries the bench');
  assert.ok(!ask({ sets: [['L', 'y', 0.2]] }).proj, 'another step: its values set again, no need of the bench');
  assert.equal(ask({}, 'warm').proj, P, 'after a step, the bench again');
  assert.ok(!ask({ key: 'k' }, 'volpart').proj, 'and not again while nothing has changed it');
  ask({ sets: [['L', 'y', 0.4]] });
  assert.equal(ask({ key: 'k' }, 'volpart').proj, P, 'a share of the field asked of a worker that rendered a step since');
  assert.ok(!ask({ sets: [] }).proj && !ask({}, 'warm').proj, 'a step that set nothing leaves the bench as sent');
});

test('coincident 3D maps count each coherent launch once, even after an independent beam or a different launch', async () => {
  await engine();
  const { volMerge } = await import('../../src/engines/volume.js');
  const segment = (i, launch, coh, rgb) => ({
    i, launch, coh, rgb, cw: 1, peak: 1, two: true, M: 2, o: [0, 0, 0], e: [1, 0, 0],
    ts: [0, 1], rmax: [1, 1], I: new Float32Array(8).fill(1),
  });
  const a = segment(2, 'A', true, [1, 0, 0]), b = segment(3, 'B', true, [0, 1, 0]);
  const single = segment(1, 'A', false, [0, 0, 1]);
  const maps = [single, a, b, { ...a, i: 4 }, { ...b, i: 5 }];
  for (const order of [maps, maps.slice().reverse(), [b, a, single, maps[4], maps[3]]]) {
    const V = volMerge(structuredClone(order));
    assert.equal(V.segs.length, 1);
    assert.equal(V.peak, 3);
    assert.equal(V.segs[0].cw, 3);
    assert.deepEqual(V.segs[0].rgb, [1 / 3, 1 / 3, 1 / 3]);
    assert.ok(V.segs[0].I.every(x => x === 3));
  }
});

test('rotated Michelson: 1 mW unpolarised gives the sum of two 0.5 mW orthogonal launches on every 3D grid', async () => {
  const E = await engine(), BT = await import('../../src/engines/beam-tree.js'), VOL = await import('../../src/engines/volume.js');
  const fs = await import('node:fs');
  const bench = JSON.parse(fs.readFileSync(new URL('../../../demos/michelson.jekray', import.meta.url), 'utf8'));
  const theta = Math.PI / 6, c = Math.cos(theta), s = Math.sin(theta);
  for (const el of bench.elements) {
    const { x, y } = el;
    el.x = x * c - y * s; el.y = x * s + y * c; el.angle += 30;
  }
  const laser = bench.elements.find(el => el.type === 'source');
  async function volumes(pol, power) {
    Object.assign(laser, { pol, power });
    const B = await openBench(bench); B.trace();
    const R = BT.popRun(E.TRACE.lastTrace.beams, BT.popSources(), {}), tab = E.ST.project.tab;
    const V = VOL.volData(R.segs, tab, null);
    if (pol === 'unpolarised') {
      const shares = VOL.volShare(R.segs, tab, 3, null);
      const pieces = shares.reverse().flatMap(only => VOL.volData(R.segs, tab, null, only).segs);
      assert.ok(isDeepStrictEqual(VOL.volMerge(VOL.volStitch(pieces)), V), 'worker completion order must not change the result');
      // the same shared out by a worker and sent (volPlan): each share from the segments it says it needs, and no more
      const plan = structuredClone(VOL.volPlan(R.segs, tab, 3, null));
      assert.ok(isDeepStrictEqual(plan.map(p => new Map(p.only)), VOL.volShare(R.segs, tab, 3, null)));
      const sent = plan.flatMap(p => VOL.volData(R.segs.filter(sg => p.need.includes(sg.i)), tab, null, new Map(p.only)).segs);
      assert.ok(isDeepStrictEqual(VOL.volMerge(VOL.volStitch(sent)), V), 'each share needs only the segments it names');
    }
    // The two-launch trace has different beam indices. Pair by position, direction and sampling grid.
    const grids = new Map(V.segs.map(v => [JSON.stringify([v.o, v.e, v.M, v.two, ...v.ts, ...v.rmax]), v]));
    assert.ok(grids.size > 0 && grids.size === V.segs.length);
    return grids;
  }
  const S = await volumes('s', 0.5), P = await volumes('p', 0.5), U = await volumes('unpolarised', 1);
  assert.equal(U.size, S.size); assert.equal(U.size, P.size);
  const most = Math.max(...[...U.values()].map(v => v.peak));
  for (const [grid, v] of U) {
    const a = S.get(grid), b = P.get(grid);
    assert.ok(a && b, 'matching grids for both polarisations');
    // Irradiance in W/mm². Allow Float32 rounding at the scale of each map, and what is left of arms that cancel (a dark
    // port's 1e-24 W/mm², some 1e-20 of the light) at the scale of the brightest.
    const tol = 3e-7 * (a.peak + b.peak) + 1e-25 * most;
    let peak = 0, err = 0;
    for (let j = 0; j < v.I.length; j++) {
      const sum = a.I[j] + b.I[j];
      peak = Math.max(peak, sum); err = Math.max(err, Math.abs(v.I[j] - sum));
    }
    assert.ok(Math.abs(v.peak - peak) <= tol && err <= tol, 'segment ' + v.i + ': ' + v.peak + ' vs ' + peak + ' W/mm², max error ' + err);
  }
});
