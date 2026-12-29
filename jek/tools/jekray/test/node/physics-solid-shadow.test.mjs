/* An opaque imported solid across a beam (RB-45): its shadow cuts the beam as a stop's edge does. The beam keeps the light
   that misses it, its field is cut to the solid's outline and diffracts from it, and its middle ray passing the solid no
   longer ends the beam (a fan's rays then reached a camera one by one, each a point: a peak several times too high) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench } from '../../headless.mjs';
import { meshEncode } from '../../src/core/stl.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' ' + a + ' vs ' + b);
// a block a (along the beam) by b (across) by c (up), centred on its part
const block = (a, b, c) => meshEncode(blockTris(a, b, c), 'block');
function blockTris(a, b, c) {
  const P = [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]], T = [], tri = (p, q, r) => T.push(...p, ...q, ...r);
  const lo = P.map(([x, y]) => [x, y, -c / 2]), hi = P.map(([x, y]) => [x, y, c / 2]);
  for (let i = 1; i < 3; i++) { tri(lo[0], lo[i + 1], lo[i]); tri(hi[0], hi[i], hi[i + 1]); }
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tri(lo[i], lo[j], hi[j]); tri(lo[i], hi[j], hi[i]); }
  return T;
}
const erf = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
const W0 = 1;
const laser = { type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 633, power: 1, w0: W0, z0: 0, rays: 0, gauss: true, popN: 128 };
const det = { type: 'detector', id: 'D', name: 'D', x: 40, y: 0, angle: 180, length: 30 };
const cam = { type: 'ccd', id: 'C', name: 'C', x: 40, y: 0, angle: 180, nx: 300, ny: 40, pitch: 10, exposure: 1e-6, well: 1e15, noise: false };
// a solid covering everything across from y = e upwards (side 1) or downwards (side -1), in the beam at x = -20
const slab = (e, side) => ({ type: 'stl', id: 'T', name: 'T', x: -20, y: e + side * 20, angle: 0, mesh: block(2, 40, 40) });
// (in the diffracted field, unless said: the detector's share is the Gaussian beams')
const bench = (els, m = 'field') => openBench({ format: 'jekray', version: 1, light: { rays: m === 'rays', envelope: m === 'gauss', field: m === 'field' }, elements: els, fibres: [] });

test('a solid over part of a Gaussian beam passes the share outside it, and only that', async () => {
  for (const [e, side] of [[0.5, 1], [-0.3, -1], [0.9, -1]]) {
    const B = await bench([laser, slab(e, side), det], 'gauss');
    B.trace();
    // the light in y < e (side 1) or y > e (side -1), at the beam's width there
    const w = W0 * Math.hypot(1, 40 * 633e-6 / (Math.PI * W0 * W0)), pass = 0.5 * (1 + side * erf(Math.SQRT2 * e / w));
    near(B.detector('D').mw, pass, 0.006, 'edge at ' + e + ', side ' + side);
  }
});

// (US-218: its readout counted the rays that ended on it, and said no light met it where a whole beam stopped)
test('a solid\u2019s own reading is the share it stops, of a beam as of rays, and nothing where the light misses it', async () => {
  const { engine } = await import('../../headless.mjs'), E = await engine(), { blockedPct } = await import('../../src/engines/pd-cavity.js');
  const took = async (e, side, m, src = laser) => { const B = await bench([src, slab(e, side), det], m); B.trace(); return blockedPct(E.ST.project.elements.find(p => p.id === 'T')); };
  const w = W0 * Math.hypot(1, 40 * 633e-6 / (Math.PI * W0 * W0));
  for (const m of ['gauss', 'field']) {
    near(await took(-20, 1, m), 100, 0.01, m + ': all of it');
    near(await took(0.5, 1, m), 50 * (1 - erf(Math.SQRT2 * 0.5 / w)), 0.6, m + ': part of it');
    near(await took(12, 1, m) || 0, 0, 1e-6, m + ': clear of it');
  }
  near(await took(-20, 1, 'rays', { ...laser, rays: 11, width: 2 }), 100, 1e-9, 'rays');
});

test('a solid\u2019s edge cuts the field as a knife edge does: the same light, the same fringes on a camera', async () => {
  const B1 = await bench([laser, slab(0.4, 1), cam]); B1.trace(); const A = B1.ccd('C', { frame: true });
  let best = null;
  for (const side of [1, -1]) {
    const B2 = await bench([laser, { type: 'stop', id: 'K', name: 'K', x: -20, y: 0, angle: 0, shape: 'knife', offset: 0.4, side, outer: 50, aperture: 5 }, cam]);
    B2.trace(); const K = B2.ccd('C', { frame: true });
    const diff = A.electrons.reduce((a, v, i) => a + Math.abs(v - K.electrons[i]), 0) / K.electrons.reduce((a, v) => a + v, 0);
    if (!best || diff < best.diff) best = { diff, K };
  }
  near(A.mw, best.K.mw, 0.015 * best.K.mw, 'power on the camera');
  assert.ok(best.diff < 0.03, 'the frames differ by ' + best.diff);
});

test('a solid across a beam\u2019s middle no longer ends the beam: a fan\u2019s focus dims, never brightens', async () => {
  const fan = (i, y) => ({ type: 'source', id: 'F' + i, name: 'F' + i, x: -100, y, angle: 0, wavelength: 1000, power: 1, width: 8, rays: 19, pattern: 'hex', gauss: false, splitFrom: i ? 'F0' : null });
  const lens = { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 60, surfaces: [{ R: 103.4 }, { R: -103.4 }], gaps: [5], materials: [{ glass: 'N-BK7' }] };
  const ccd = { type: 'ccd', id: 'C', name: 'C', x: 102.7, y: 0, angle: 180, nx: 200, ny: 40, pitch: 5, exposure: 1e-6, well: 1e12, noise: false };
  const bar = y => ({ type: 'stl', id: 'T', name: 'T', x: -50, y, angle: 0, mesh: block(2, 2, 30) });
  const run = async els => { const B = await bench([...els, lens, ccd]); const t = B.trace(); return { t, c: B.ccd('C') }; };
  // one fan: a bar across its pupil takes light from the focus, and never adds to its peak
  const open = await run([fan(0, 0)]);
  for (const dy of [0, 2, 3]) {
    const cut = await run([fan(0, 0), bar(dy)]);
    assert.ok(cut.t.beams >= open.t.beams, 'the beam goes on past the bar (' + cut.t.beams + ' beams)');
    assert.ok(cut.c.mw < open.c.mw, 'light blocked: ' + cut.c.mw + ' of ' + open.c.mw);
    assert.ok(cut.c.peak < open.c.peak, 'the peak ' + cut.c.peak + ' against ' + open.c.peak);
  }
  // three fans split from one laser (a segmented pupil): a bar on one takes its share, and the beam goes on
  const three = [fan(0, -12), fan(1, 0), fan(2, 12)], open3 = await run(three), cut3 = await run([...three, bar(12)]);
  assert.ok(cut3.t.beams >= open3.t.beams);
  near(cut3.c.mw / open3.c.mw, 1 - (1 - (await run([fan(0, 12), bar(12)])).c.mw / (await run([fan(0, 12)])).c.mw) / 3, 0.01, 'a third of that fan\u2019s loss');
  // clear of every beam: nothing changes
  const clear = await run([fan(0, 0), bar(30)]);
  near(clear.c.mw, open.c.mw, 1e-3 * open.c.mw, 'a solid clear of the light');
});

// (SP-256: what the glass took was counted of the whole launch, however little of the beam a solid or a stop had left)
test('what glass absorbs is of the light that reaches it, not of what a solid or a stop before it took', async () => {
  const lens = { type: 'lens', id: 'L', name: 'L', x: 10, y: 0, angle: 0, surfaces: [{ R: 200, semi: 15 }, { R: -200, semi: 15 }], gaps: [8], materials: [{ glass: 'N-SF11' }] };
  const TRACE = await import('../../src/engines/trace.js');
  const took = async before => { const B = await bench([{ ...laser, wavelength: 400 }, ...before, lens, det], 'gauss'); B.trace(); return Object.values(TRACE.lastTrace.tally).reduce((a, t) => a + t.absorbedMw, 0); };
  const all = await took([]), w = W0 * Math.hypot(1, 40 * 400e-6 / (Math.PI * W0 * W0)), stop = { type: 'stop', id: 'K', name: 'K', x: -20, y: 0, angle: 0, shape: 'iris', aperture: 1, outer: 50 };
  assert.ok(all > 0.01, 'the glass absorbs at 400 nm: ' + all);
  for (const e of [0.5, -0.9]) near(await took([slab(e, 1)]) / all, 0.5 * (1 + erf(Math.SQRT2 * e / w)), 0.006, 'a solid with its edge at ' + e);
  near(await took([stop]) / all, 1 - Math.exp(-2 * 0.25 / (w * w)), 0.006, 'an iris');
});

// (SP-115: the lens's front sphere, carried on past its rim, comes up through the beam between the mirrors. Next to none of
// the light is on it, but the search for a solid stopped there, and the block behind it was passed by)
test('a lens\u2019s sphere carried on past its rim hides no solid behind it', async () => {
  const silver = { mode: 'stack', design: 550, layers: [{ n: 1.46, d: 188.4 }, { metal: 'Ag', d: 150 }] }, y2 = -78.614;
  const els = lens => [laser, ...(lens ? [{ type: 'lens', id: 'L', name: 'L', x: 0.342, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] }] : []),
    { type: 'mirror', id: 'M1', name: 'M1', x: 25, y: 0, angle: 225, length: 25.4, coat: silver }, { type: 'mirror', id: 'M2', name: 'M2', x: 25, y: y2, angle: 45, length: 25.4, coat: silver },
    { ...det, x: 120, y: y2, length: 200 }];
  const read = async (lens, m, more = []) => { const B = await bench([...els(lens), ...more], m); B.trace(); return B.detector('D').mw; };
  for (const m of ['gauss', 'field']) for (const lens of [true, false]) {
    assert.ok(await read(lens, m) > 0.85, 'with no block');
    for (const y of [-60, -55.73, -50, -40, -30]) near(await read(lens, m, [{ type: 'stl', id: 'B', name: 'B', x: 25, y, angle: 0, mesh: block(30, 20, 10) }]), 0, 1e-4, m + (lens ? ', lens' : '') + ', block at y ' + y);
  }
  // and over part of the beam, its edge shares the light out (a block to x = 25.1 from above, one from below)
  const part = await read(true, 'gauss', [{ type: 'stl', id: 'B', name: 'B', x: 25 + 15.1, y: -56, angle: 0, mesh: block(30, 20, 10) }]) / await read(true, 'gauss');
  const over = await read(true, 'gauss', [{ type: 'stl', id: 'B', name: 'B', x: 25 - 14.9, y: -56, angle: 0, mesh: block(30, 20, 10) }]) / await read(true, 'gauss');
  assert.ok(part > 0.4 && part < 0.85, 'an edge near the middle: ' + part);
  near(part + over, 1, 0.01, 'the two blocks\u2019 edges on the same line pass the beam between them');
});

/* What stands beyond a lens is met by the beam the lens makes of it. The light a solid takes had been worked out for the
   beam as it left the laser, and kept: a widened beam went through whatever its narrow start would have cleared, and a
   narrowed one was cut, by none of its light, at whatever its wide start would have touched */
test('a solid beyond a lens cuts the beam the lens has made: a widened one as a knife edge there does, a narrowed one not at all', async () => {
  const lens = (id, x, f) => ({ type: 'lens', id, name: id, x, y: 0, angle: 0, diameter: f < 50 ? 12 : 50, surfaces: [{ R: 1.03 * f }, { R: -1.03 * f }], gaps: [f < 50 ? 3 : 5], materials: [{ glass: 'N-BK7' }] });
  const src = { ...laser, x: 0, w0: 0.3 }, D = { ...det, x: 500, length: 60 }, X = 400;
  const slabAt = (e, side) => ({ ...slab(e, side), x: X }), knife = (e, side) => ({ type: 'stop', id: 'K', name: 'K', x: X, y: 0, angle: 0, shape: 'knife', offset: e, side, outer: 50, aperture: 5 });
  // ten times wider: 0.3 mm to 3 mm
  const wide = [lens('L1', 100, 20), lens('L2', 320, 200)], mw = async els => { const B = await bench([src, ...els, D], 'gauss'); B.trace(); return B.detector('D').mw; };
  const open = await mw(wide), cut = await mw([...wide, slabAt(1.5, 1)]), knives = [await mw([...wide, knife(1.5, 1)]), await mw([...wide, knife(1.5, -1)])];
  assert.ok(Math.min(...knives.map(k => Math.abs(k - cut))) < 0.01 * open, 'past the solid ' + cut + ', past a knife edge there ' + knives + ', open ' + open);
  assert.ok(cut < 0.9 * open && cut > 0.5 * open, 'the solid takes a share: ' + cut + ' of ' + open);
  // ten times narrower: 3 mm to 0.3 mm, a solid 1.25 mm off it, more than four of its radii
  const { engine } = await import('../../headless.mjs'), E = await engine();
  const B = await openBench({ format: 'jekray', version: 1, light: { envelope: true }, elements: [{ ...src, w0: 3 }, lens('L2', 100, 200), lens('L1', 320, 20), { ...slab(1.25, 1), x: 340 }, D], fibres: [] }); B.trace();
  assert.equal(E.TRACE.lastTrace.beams.filter(b => b.ev && b.ev.surf && b.ev.surf.shadowOf).length, 0, 'planes the narrow beam is cut at');
});

/* A solid takes light where the light meets it, at the beam's width there. A clamp's arm half a millimetre over a focus had been
   counted at the plate's front edge, a centimetre before it, where the beam is three times as wide as its own height off */
test('a plate under a converging beam takes the share its edge covers there, and an arm of it over the focus none', async () => {
  const lens = { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 50, surfaces: [{ R: 103 }, { R: -103 }], gaps: [5], materials: [{ glass: 'N-BK7' }] };
  const src = { ...laser, x: -100, w0: 6 }, { engine } = await import('../../headless.mjs'), E = await engine();
  const run = async els => { const B = await bench([src, lens, ...els], 'gauss'); B.trace(); return E.TRACE.lastTrace.beams.filter(b => b.dx > 0.5); };
  // where the lens brings it, and how wide it is a way before that
  const q = (await run([])).pop(), zr = Math.abs(q.qi), F = q.x0 - q.qr, W = x => Math.sqrt(633e-6 * zr / Math.PI * (1 + ((x - F) / zr) ** 2));
  // one body: a plate 30 mm long whose top is 0.5 mm under the axis, its middle at the focus, and a block 0.5 mm over it, 4 mm long
  const box = (x0, x1, z0, z1) => blockTris(x1 - x0, 20, z1 - z0).map((v, i) => v + (i % 3 === 0 ? (x0 + x1) / 2 : i % 3 === 2 ? (z0 + z1) / 2 : 0));
  const body = { type: 'stl', id: 'T', name: 'T', x: F, y: 0, angle: 0, mesh: meshEncode([...box(-15, 15, -6.5, -0.5), ...box(-2, 2, 0.5, 6.5)], 'clamp') };
  const want = 0.5 * (1 + erf(Math.SQRT2 * 0.5 / W(F - 15)));
  assert.ok(want < 0.9 && want > 0.6, 'the plate stands well into the light: ' + want);
  const past = (await run([body])).filter(b => b.x0 > F - 15.5 && b.x0 < F + 5);
  near(past[past.length - 1].w / q.w, want, 0.012, 'the share past the plate\u2019s edge and the arm');
});
