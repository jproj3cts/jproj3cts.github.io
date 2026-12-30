// A beam's envelope as it is drawn: points enough along a leg to meet its waist (envelopeSteps).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { beamAt, envelopeSteps } = await import('../../src/core/beams-hom.js');

test('a beam\u2019s outline meets a waist far smaller than its steps, and runs within 4% of the beam between its points near it', () => {
  // 0.45 um at 1064 nm, 2 mm down a leg of 1 m
  const zR = Math.PI * 0.45e-3 ** 2 / 1064e-6, qr = -2, w = t => beamAt(qr + t, zR, 1, 1064).w, ts = envelopeSteps(0, 1000, 96, [[qr, zR]]);
  assert.ok(Math.abs(Math.min(...ts.map(w)) - 0.45e-3) < 1e-9, 'the waist itself');
  assert.ok(ts[0] === 0 && ts.at(-1) === 1000 && ts.every((t, i) => !i || t >= ts[i - 1]));
  for (let t = 1.99; t < 2.01; t += 1e-5) { const i = ts.findIndex(v => v > t), a = ts[i - 1], b = ts[i], line = w(a) + (w(b) - w(a)) * (t - a) / (b - a); assert.ok(Math.abs(line / w(t) - 1) < 0.04, 'at ' + t + ': ' + line + ' for ' + w(t)); }
  assert.equal(envelopeSteps(0, 10, 96, [[-5, 100]]).length, 97, 'none added where the steps are fine enough');
});

/* A beam is drawn cut along the surface it meets. Behind a grating the cut was worked out as if the light had been
   refracted, and leaned with each order: a wide beam was pinched before it (SP-225). It is the grating's own plane, whichever order. */
test('a beam is cut along a grating\u2019s own plane for every order, sent back or let through, and along a mask that bends it', async () => {
  const { openBench, engine } = await import('../../headless.mjs'), E = await engine(), R = await import('../../src/ui/render.js');
  const G = (mode, angle, o) => ({ type: 'grating', id: 'G', name: 'G', x: 0, y: 0, angle, length: 50, lpmm: 600, mode, blaze: 0, ...o });
  const wedge = { type: 'mask', id: 'G', name: 'G', x: 0, y: 0, angle: 170, length: 50, amp: '1', delay: '300*x', preset: 'custom' };
  for (const [what, el, least] of [['reflecting', G('reflect', 160), 2], ['transmitting', G('transmit', 155), 2], ['tipped', G('transmit', 180, { tip: 12 }), 2], ['mask', wedge, 1]]) {
    await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, elements: [{ type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, wavelength: 780, gauss: true, w0: 3, width: 6, rays: 3, power: 1 }, el] });
    E.TRACE.traceScene();
    const B = E.TRACE.lastTrace.beams, a = el.angle * Math.PI / 180, t = (el.tip || 0) * Math.PI / 180, n = [Math.cos(a) * Math.cos(t), Math.sin(a) * Math.cos(t), Math.sin(t)];
    const on = B.map((b, i) => [b, i]).filter(([b]) => b.ev && b.ev.el === 'G');
    assert.ok(on.length >= least, what + ': ' + on.length + ' ways on');
    for (const [b, i] of on) for (const [q, w] of [[R.segPlanes(B, i).p0, 'out'], [R.segPlanes(B, b.parent).p1, 'in']]) {
      assert.ok(q, what + ', ' + w);
      assert.ok(Math.abs(Math.abs(q.n3[0] * n[0] + q.n3[1] * n[1] + q.n3[2] * n[2]) - 1) < 1e-9, `${what}, order ${b.ev.order}, ${w}: ${q.n3} for ${n}`);
    }
  }
});

/* A beam met by an opaque body is cut along the body: each of its lines from where it meets the body to where it is clear of it (SP-257) */
test('the lines of a beam meet a turned block on its own faces, and end at its corners', async () => {
  const { meshAcross, meshEncode } = await import('../../src/core/stl.js');
  const T = [], P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [15 * x, 10 * y]), tri = (...v) => T.push(...v.flat());
  for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4]; tri([...a, -5], [...b, -5], [...b, 5]); tri([...a, -5], [...b, 5], [...a, 5]); }
  for (const z of [-5, 5]) { tri([...P[0], z], [...P[1], z], [...P[2], z]); tri([...P[0], z], [...P[2], z], [...P[3], z]); }
  const el = { type: 'stl', id: 'B', name: 'B', x: 40, y: 2, z: 75, angle: 30, mesh: meshEncode(T, 'block') }, a = Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
  // by hand: the line y = u through the block's slabs |along| <= 15, |across| <= 10 in its own frame
  const slab = u => { const f = (o, d, h) => [(-h - o) / d, (h - o) / d].sort((p, q) => p - q), A = f(-40 * c + (u - 2) * s, c, 15), B = f(40 * s + (u - 2) * c, -s, 10), i = Math.max(A[0], B[0]), o = Math.min(A[1], B[1]); return i < o ? [i, o] : null; };
  const runs = meshAcross(el, [0, 0, 75], [1, 0, 0], [0, 1, 0], 40);
  assert.equal(runs.length, 1);
  for (const [u, i, o] of runs[0]) { const w = slab(u); assert.ok(w && Math.abs(i - w[0]) < 0.01 && Math.abs(o - w[1]) < 0.01, u + ': ' + [i, o] + ' for ' + w); }
  const half = 15 * s + 10 * c;
  assert.ok(Math.abs(runs[0][0][0] - (2 - half)) < 0.05 && Math.abs(runs[0].at(-1)[0] - (2 + half)) < 0.05, 'to its corners');
  assert.deepEqual(meshAcross(el, [0, 0, 75], [1, 0, 0], [0, 1, 0], 40, 80), [], 'a body behind where the light set out is not met');
  assert.deepEqual(meshAcross(el, [0, 0, 81], [1, 0, 0], [0, 1, 0], 40), [], 'nor one that lies under the beam');
  // (an answer is kept by the object as it stands: moved, it is worked out afresh, and put back it is the first again)
  const x0 = el.x; el.x = x0 + 3;
  const on = meshAcross(el, [0, 0, 75], [1, 0, 0], [0, 1, 0], 40);
  assert.ok(Math.abs(on[0][1][1] - runs[0][1][1] - 3) < 1e-6, 'moved 3 mm along the beam, it is met 3 mm further on');
  el.x = x0;
  assert.deepEqual(meshAcross(el, [0, 0, 75], [1, 0, 0], [0, 1, 0], 40), runs, 'put back, as it was');
});
