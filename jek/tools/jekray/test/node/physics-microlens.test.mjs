/* A face of lenslets (core/lenslets.js), the microlens array made of it, and the wavefront sensor (engines/wfs.js), against
   what is known of them: a spot a pitch from the next, a spot's shift f tan(tilt), a square lenslet's diffraction, and a
   beam's own tilt and radius of curvature read back from the counts. Also a freeform face in the diffracted field. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis; globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const TR = await import('../../src/engines/trace.js');
const { ccdRead, wfsRead } = await import('../../src/engines/ccd.js');
const { arrFocal, arrDistance, wfsRay } = await import('../../src/engines/wfs.js');
const { normLenslets, tileGrad, tileSag, tileOf } = await import('../../src/core/lenslets.js');
const { refIndex } = await import('../../src/core/glass.js');
const { makeElement } = await import('../../src/state/elements.js');
const { diffraction } = await import('../../src/engines/pd-cavity.js');
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} against ${b} (within ${tol})`);
let n = 0;
const open = (light, elements) => { loadProject({ format: 'jekray', version: 1, name: 'm' + n++, light: { rays: light === 'rays', envelope: light !== 'rays', field: light === 'field' }, fibres: [], elements }); TR.setLastTraceKey(null); TR.traceScene(); };
const laser = o => ({ id: 'L', type: 'source', name: 'L', x: -100, y: 0, angle: 0, wavelength: 633, power: 1, gauss: true, w0: 1, width: 3, rays: 201, pol: 's', popN: 512, ...o });
const tilted = a => ({ angle: a * 180 / Math.PI, y: -Math.tan(a) * 100 });
const wfs = (arr = {}, o = {}) => ({ id: 'W', type: 'ccd', name: 'W', x: 0, y: 0, angle: 180, noise: false, arr, ...o });
const read = (light, els) => { open(light, els); return wfsRead(getEl('W')); };

test('a face of lenslets repeats every pitch, meets its neighbours at one height, and has the slope of its height', () => {
  const T = tileOf(normLenslets({ pitch: 0.3, R: 7, k: -0.5 }), 1);
  for (const [y, h] of [[0.02, 0.05], [-0.11, 0.14], [0.149, -0.149]]) {
    near(tileSag(T, y + 0.6, h - 0.9), tileSag(T, y, h), 1e-12, 'the same lenslet over');
    const e = 1e-6, g = tileGrad(T, y, h);
    near(g[0], (tileSag(T, y + e, h) - tileSag(T, y - e, h)) / (2 * e), 1e-7, 'slope across'); near(g[1], (tileSag(T, y, h + e) - tileSag(T, y, h - e)) / (2 * e), 1e-7, 'slope up');
  }
  near(tileSag(T, 0.15 - 1e-9, 0.04), tileSag(T, 0.15 + 1e-9, 0.04), 1e-9, 'one height at the crease');
});

test('rays through a microlens array make spots a pitch apart, moved f tan(tilt) by a tilt', () => {
  const L = { pitch: 0.3, R: 7, k: 0 }, f = 7 / (refIndex({ glass: 'Fused silica' }, 633) - 1), t = 1.2, idx = refIndex({ glass: 'Fused silica' }, 633);
  const mids = a => {
    open('rays', [laser({ gauss: false, width: 1.6, rays: 401, ...tilted(a) }), { id: 'A', type: 'prism', name: 'A', x: 0, y: 0, angle: 180, shape: 'window', size: 12, thickness: t, material: { glass: 'Fused silica' }, coat: { mode: 'ar', R: 0 }, lenslets: L },
      { id: 'S', type: 'screen', name: 'S', x: -t / 2 + t + f - t / idx, y: 0, angle: 180, length: 20 }]);
    const H = TR.lastTrace.screens.S.filter(q => !q.chief).map(q => -q.y), out = [];
    for (let i = -2; i <= 2; i++) { const g = H.filter(y => Math.abs(y - i * 0.3) < 0.1); assert.ok(g.length > 20, 'a spot under lenslet ' + i); out.push(g.reduce((s, y) => s + y, 0) / g.length); }
    return out;
  };
  const flat = mids(0), lean = mids(2e-3);
  flat.forEach((y, i) => near(y, (i - 2) * 0.3, 5e-4, 'spot ' + i));
  lean.forEach((y, i) => near(Math.abs(y - flat[i]), f * Math.tan(2e-3), 1e-3, 'shift ' + i));
});

test('the array keeps the light: what a sensor at its focus takes in the diffracted field', () => {
  open('field', [laser({ w0: 0.8 }), { id: 'A', type: 'prism', name: 'A', x: 0, y: 0, angle: 180, shape: 'window', size: 12, thickness: 1.2, material: { glass: 'Fused silica' }, coat: { mode: 'ar', R: 0 }, lenslets: { pitch: 0.3, R: 7, k: 0 } },
    { id: 'C', type: 'ccd', name: 'C', x: 15, y: 0, angle: 180, nx: 1000, ny: 1000, pitch: 6, noise: false, exposure: 1e-6 }]);
  const c = ccdRead(getEl('C'));
  near(c.mW, 1, 0.05, 'mW on the pixels');
  // the middle spots, by centroid of each cell's counts
  for (let i = -1; i <= 1; i++) { let s = 0, m = 0; for (let y = 475; y < 525; y++) for (let x = 0; x < 50; x++) { const q = 500 + i * 50 - 25 + x, v = c.mu[y * 1000 + q]; s += v; m += v * (q + 0.5 - 500) * 0.006; } near(m / s, i * 0.3, 0.004, 'spot ' + i); }
});

test('a spot on the wavefront sensor is the square lenslet\u2019s diffraction, and no light is lost on the way', () => {
  // one lit lenslet alone would give sinc^2 across: its neighbours here are lit too, so the light in a cell is compared as a whole
  open('gauss', [laser()]); open('gauss', [laser(), wfs({}, { pitch: 2.5, nx: 2048, ny: 2048 })]);
  const c = ccdRead(getEl('W')); near(c.mW, 1, 2e-3, 'mW');
  // the middle spot's half width: sinc^2 is a half at 0.4429 lambda d / p, and a flat wave's neighbours leave it within a tenth
  const row = Array.from({ length: 60 }, (_, i) => c.mu[1024 * 2048 + 1024 - 30 + i]), top = Math.max(...row);
  const w = row.filter(v => v > top / 2).length * 0.0025, d = arrDistance(getEl('W').arr, 633);
  near(w, 2 * 0.4429 * 633e-6 * d / 0.15, 0.1 * w + 0.0025, 'full width at half maximum');
});

for (const light of ['gauss', 'field']) test('the wavefront sensor reads a tilt, a radius and nothing of a flat beam: ' + light, () => {
  const F = read(light, [laser(), wfs()]).fit;
  near(F.tiltU, 0, 2e-6, 'flat, across'); near(F.tiltV, 0, 2e-6, 'flat, up'); assert.ok(F.rms < 8e-6, 'flat: ' + F.rms * 1e6 + ' nm');
  for (const a of [1e-3, 3e-3]) { const T = read(light, [laser(tilted(a)), wfs()]).fit; near(T.tiltU, read(light, [laser(tilted(-a)), wfs()]).fit.tiltU * -1, 1e-5, 'either way alike'); near(Math.abs(T.tiltU), a, 0.01 * a, 'tilt ' + a); near(T.tiltV, 0, 5e-6, 'none up'); }
  // a beam spreading from a waist of 30 µm 100 mm away: R = z + zR^2 / z
  const zR = Math.PI * 0.03 ** 2 / 633e-6, D = read(light, [laser({ w0: 0.03 }), wfs()]).fit;
  assert.ok(D.curv < 0, 'diverging'); near(-1 / D.curv, 100 + zR * zR / 100, 2.5, 'its radius');
});

test('the wavefront sensor read ray by ray: a tilt and a radius from one row, each ray by its own lenslet', () => {
  const a = 4e-3, R = read('rays', [laser(tilted(a)), wfs()]); assert.equal(R.fit.line, true); near(Math.abs(R.fit.tiltU), a, 0.01 * a, 'its tilt');
  const A = getEl('W').arr, at = wfsRay(A, 0.3, 0.15, 0.002, -0.001, 633);
  near(at[0], 0.3 + 0.002 * arrFocal(A, 633), 2e-5, 'a ray by its lenslet\u2019s middle'); near(at[1], 0.15 - 0.001 * arrFocal(A, 633), 2e-5, 'and up');
  const e = wfsRay(A, 0.34, 0.15, 0, 0, 633); near(e[0], 0.3, 2e-4, 'one off its middle comes to the same spot');
});

test('a bundle of rays reads as a beam does: a small tilt, none where there is none, and a lens\u2019s curve', () => {
  const hex = o => laser({ pattern: 'hex', rays: 61, width: 2, ...o }), t = 1.745e-3;
  let R = read('rays', [hex(tilted(t)), wfs()]).fit; near(Math.abs(R.tiltU), t, 0.01 * t, 'across'); near(R.tiltV, 0, 1e-6, 'up');
  R = read('rays', [hex(), wfs()]).fit; near(R.tiltU, 0, 1e-6, 'none'); assert.ok(R.rms < 1e-6, 'flat: ' + R.rms);
  // (a thin mask's lens, f 500 mm, 100 mm before it)
  const lens = { id: 'K', type: 'mask', name: 'K', x: -90, y: 0, angle: 0, length: 25, amp: '1', delay: '-(sqrt(r^2+250000)-500)/lambda', preset: 'custom' };
  R = read('rays', [hex(), lens, wfs({}, { x: 10 })]).fit; near(1 / R.curv, 400, 12, 'radius');
});
test('the rays of a wide bundle are counted once for a reading, not once for each ray', async () => {
  const { detectorReading } = await import('../../src/engines/fibre-face.js');
  open('rays', [laser({ gauss: false, pattern: 'hex', rays: 101, width: 2 }), { id: 'T', type: 'detector', name: 'T', x: 80, y: 0, angle: 180, length: 20 }]);
  const t = performance.now(), mw = detectorReading(getEl('T')).mw; near(mw, 1, 1e-9, 'all of it'); assert.ok(performance.now() - t < 1500, 'seconds to read');
});

test('the sensor\u2019s pixels get what a plate of lenslets and a camera standing apart get from the diffracted field', () => {
  const beam = laser({ w0: 0.5, popN: 1024, ...tilted(2e-3) }), cam = { nx: 400, ny: 400, pitch: 5, exposure: 1e-6 };
  open('field', [beam, wfs({ auto: false }, cam)]); const a = ccdRead(getEl('W')).mu, d = arrDistance(getEl('W').arr, 633);
  assert.ok(d > 5);
  open('field', [beam, { id: 'A', type: 'prism', name: 'A', x: 0.5, y: 0, angle: 180, shape: 'window', size: 12, thickness: 1, material: { glass: 'Fused silica' }, coat: { mode: 'ar', R: 0 }, lenslets: { pitch: 0.15, R: 2.3, k: 0 } },
    { id: 'C', type: 'ccd', name: 'C', x: 1 + 4.346, y: 0, angle: 180, noise: false, ...cam }]);
  const b = ccdRead(getEl('C')).mu;
  let ab = 0, aa = 0, bb = 0, sa = 0, sb = 0; for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] ** 2; bb += b[i] ** 2; sa += a[i]; sb += b[i]; }
  assert.ok(ab / Math.sqrt(aa * bb) > 0.99, 'the same picture: ' + ab / Math.sqrt(aa * bb)); near(sb / sa, 1, 0.03, 'the same light');
});

test('noise leaves the reading near where it was, and one seed gives one frame', () => {
  const go = seed => read('gauss', [laser(tilted(2e-3)), wfs({}, { noise: true, seed })]).fit.tiltU, a = go(1);
  assert.equal(go(1), a); assert.notEqual(go(2), a); near(Math.abs(a), 2e-3, 3e-5, 'tilt');
});

test('a freeform face\u2019s own terms are in the diffracted field: r^4 written as x and y terms spreads the light as the aspheric term does', () => {
  const width = s => { open('field', [laser({ w0: 1.5 }), { id: 'N', type: 'lens', name: 'N', x: 0, y: 0, angle: 0, diameter: 12, surfaces: [{ R: 50, ...s }, { R: null }], gaps: [3], materials: [{ glass: 'N-BK7' }] }, { id: 'S', type: 'screen', name: 'S', x: 70, y: 0, angle: 180, length: 10 }]); return diffraction(getEl('S')); };
  const a = 1.5e-4, plain = width({}), asph = width({ A: [a] }), free = width({ F: { 40: a, 22: 2 * a, '04': a } });
  assert.ok(Math.abs(asph.ee80 - plain.ee80) > 0.1 * plain.ee80, 'the term matters: ' + asph.ee80 + ' against ' + plain.ee80);
  near(free.ee80, asph.ee80, 0.02 * asph.ee80, 'radius holding 80% of the light'); near(free.peak, asph.peak, 0.03 * asph.peak, 'peak');
});

test('files: an array and a sensor keep their lenslets, plain ones carry none, and new ones have theirs', () => {
  open('rays', [{ id: 'P', type: 'prism', name: 'P', x: 0, y: 0, shape: 'window', size: 10 }, { id: 'C', type: 'ccd', name: 'C', x: 50, y: 0 }, wfs({ pitch: 0.2, R: 5 })]);
  assert.ok(!('lenslets' in getEl('P')) && !('arr' in getEl('C'))); assert.equal(getEl('W').arr.pitch, 0.2);
  const m = makeElement('mla', 0, 0), w = makeElement('wfs', 0, 0);
  assert.equal(m.lenslets.pitch, 0.3); near(arrDistance(w.arr, 633), arrFocal(w.arr, 633), 0.01, 'a new sensor\u2019s pixels at its focus');
});

test('a sensor\u2019s light is worked out once for its lenslets and pixels: how it is read or shown works none of it out again', async () => {
  const { traceKeyNow } = TR, C = await import('../../src/engines/ccd.js');
  for (const light of ['gauss', 'field']) {
    open(light, [laser(), wfs({}, { noise: true })]);
    const el = getEl('W'), key = traceKeyNow(), a = ccdRead(el), W = wfsRead(el, a);
    const mk = C.ccdMarks(); el.arr.show = 'counts'; assert.equal(C.ccdMarks(), mk);
    el.arr.show = 'spots'; assert.equal(traceKeyNow(), key, light + ': what is shown is no part of the light'); assert.equal(ccdRead(el), a, light + ': shown another way, the same reading');
    el.arr.off = 'focus'; assert.equal(traceKeyNow(), key); assert.equal(ccdRead(el), a, light + ': with the curve taken off, the same reading');
    const F = wfsRead(el).fit; assert.ok(F.rms < W.fit.rms, 'its RMS is what is left: ' + F.rms + ' of ' + W.fit.rms);
    const n = C.CCD_WORK.light;
    el.seed = 2; const b = ccdRead(el); el.noise = false; const c = ccdRead(el); el.exposure = 3; el.arr.auto = false; const d = ccdRead(el);
    assert.equal(C.CCD_WORK.light, n, light + ': the light is not worked out again for a seed, the noise or an exposure');
    assert.ok(b !== a && c !== b && d !== c && b.counts.some((v, i) => v !== a.counts[i]) && d.exposure === 3, 'each is a reading of its own');
    assert.notEqual(C.ccdMarks(), mk, 'a study is told of the sensor\u2019s settings');
    el.arr.gap += 0.5; ccdRead(el); assert.equal(C.CCD_WORK.light, n + 1, light + ': the pixels moved, it is');
  }
});

test('a sweep\u2019s second time round takes each step\u2019s reading as it was kept, and a worker\u2019s reading is the page\u2019s to the last digit', async () => {
  const C = await import('../../src/engines/ccd.js'), SS = await import('../../src/engines/sweep-store.js'), { setParam } = await import('../../src/state/params.js');
  const { hooks } = await import('../../src/core/hooks.js');
  open('gauss', [laser(), wfs({}, { noise: true, nx: 600, ny: 600 })]);
  const el = getEl('W'), L = getEl('L'), at = [0, 0.02, 0.04], set = v => { setParam(L, 'angle', v); TR.traceScene(); };
  SS.stepRunBegin([[L.id, 'angle']], 3, (k, i) => at[i], 'a sweep of its angle');
  try {
    const go = () => at.map(v => { set(v); return ccdRead(el); });
    const one = go(), n = { ...C.CCD_WORK }, two = go();
    assert.ok(SS.stepNow() !== null, 'the bench is at a step of the run');
    two.forEach((c, i) => assert.equal(c, one[i], 'step ' + i + ' is the reading kept'));
    assert.deepEqual({ ...C.CCD_WORK }, n, 'nothing worked out');
    assert.ok(new Set(one.map(c => wfsRead(el, c).fit.tiltU)).size === 3, 'each its own');
  } finally { SS.stepInvalidate('run'); }
  // asked for by the panel: the last reading, said to be old, until the worker's own comes
  open('gauss', [laser(), wfs({}, { noise: true, nx: 600, ny: 600 })]);
  const W = getEl('W'), was = { ...hooks }, asked = []; let said = 0;
  Object.assign(hooks, { fieldWorker: () => ({}), fwRequest: (kind, slot, args) => new Promise(r => asked.push([kind, () => r(structuredClone(C.ccdJob(getEl(args.id))))])), fwMismatch() {}, fwGiveUp(e) { throw e; }, answered: () => { said++; } });
  try {
    const next = async () => { const [kind, go] = asked.shift(); assert.equal(kind, 'ccd'); go(); await new Promise(r => setTimeout(r, 5)); };
    const n = C.CCD_WORK.light, r0 = C.ccdReadLater(W); assert.ok(r0.C === null && r0.busy && asked.length === 1); assert.equal(C.CCD_WORK.light, n, 'nothing worked out on the page');
    C.ccdReadLater(W); assert.equal(asked.length, 1, 'asked for once');
    await next(); const r1 = C.ccdReadLater(W); assert.ok(!r1.busy && said === 1);
    const { e, mu, rgb, counts, ...rest } = C.ccdWhole(W), k = r1.C; assert.deepEqual(Array.from(k.counts), Array.from(counts));
    for (const q of Object.keys(rest)) assert.deepEqual(k[q], rest[q], q);
    const a = wfsRead(W, k), b = wfsRead(W, C.ccdWhole(W)); assert.deepEqual(a.spots, b.spots); assert.deepEqual(a.fit.coef, b.fit.coef); assert.equal(a.fit.rms, b.fit.rms); assert.equal(a.fit.height(0.3, 0.2), b.fit.height(0.3, 0.2));
    W.x = 3; TR.traceScene(); const r2 = C.ccdReadLater(W); assert.ok(r2.C === k && r2.busy && r2.old, 'moved: the last one, and said to be of the bench as it was');
    await next(); const r3 = C.ccdReadLater(W); assert.ok(r3.C !== k && !r3.busy);
  } finally { Object.assign(hooks, was); }
});
test('a flat wavefront wider than the sensor reads flat: the lenslets past its edge send their light onto the outer spots too', () => {
  for (const light of ['gauss', 'field']) {
    const r = read(light, [laser({ w0: 4, width: 12 }), wfs()]), nm = v => Math.abs(v) * 1e6;
    assert.ok(nm(r.fit.coef[7]) < 1, light + ' spherical ' + nm(r.fit.coef[7]) + ' nm');
    assert.ok(r.fit.left < 1e-6, light + ' left ' + r.fit.left);
  }
});
test('noise does not turn a lens\u2019s curve into a tilt: a faint spot that comes or goes does not move the pupil\u2019s middle', () => {
  for (const seed of [1, 2, 3]) {
    const r = read('gauss', [laser(), { id: 'F', type: 'lens', name: 'F', x: -50, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 103 }, { R: -103 }], gaps: [3], materials: [{ glass: 'custom', n: 1.515 }], coat: { mode: 'custom', R: 0 } }, wfs({}, { noise: true, seed })]);
    const t = Math.hypot(r.fit.tiltU, r.fit.tiltV);
    assert.ok(t < 1e-5, 'seed ' + seed + ': ' + t * 1e3 + ' mrad, curve ' + 1 / r.fit.curv);
  }
});
test('a reading taken from Gaussian beams says whose aberration it leaves out, and the diffracted field\u2019s says nothing', async () => {
  const { wfsLost } = await import('../../src/engines/aberration.js');
  const lens = (R, o) => ({ id: 'F', type: 'lens', name: 'Fast', x: -50, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R }, { R: -R }], gaps: [3], materials: [{ glass: 'custom', n: 1.515 }], coat: { mode: 'custom', R: 0 }, ...o });
  open('gauss', [laser(), wfs()]); assert.equal(wfsLost(getEl('W')), '');
  open('gauss', [laser({ w0: 2, width: 6 }), lens(51.5, { angle: 10 }), wfs()]); assert.match(wfsLost(getEl('W')), /perfect, so the aberration of Fast is not in this/);
  open('field', [laser({ w0: 2, width: 6 }), lens(51.5, { angle: 10 }), wfs()]); assert.equal(wfsLost(getEl('W')), '');
});
