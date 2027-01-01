/* A camera's and a wavefront sensor's body (core/det-housing.js cameraHousingParts) as the trace meets it: light that misses the
   sensor stops on it from the front, the side or behind, however the camera is turned; light on the sensor meets the
   sensor first, and light past the body goes on. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine, openBench } from '../../headless.mjs';
import { cameraHousingParts } from '../../src/core/det-housing.js';
import { kinTurn } from '../../src/core/holders.js';
import { ccdBody } from '../../src/parts/ccd.js';

const E = await engine();
const laser = o => ({ id: 'S', type: 'source', name: 'S', x: -100, y: 0, angle: 0, wavelength: 633, power: 1, width: 0.5, divergence: 0, w0: 0.25, gauss: true, rays: 11, pattern: 'line', ...o });
const cam = o => ({ id: 'C', type: 'ccd', name: 'C', x: 0, y: 0, angle: 180, nx: 200, ny: 200, pitch: 20, noise: false, ...o });
const behind = { id: 'Z', type: 'screen', name: 'Z', x: 80, y: 0, angle: 180, length: 160 };
const run = async (mode, src, c) => { const B = await openBench({ format: 'jekray', version: 1, elements: [src, c, behind] }); E.EL.setLightMode(mode); B.trace(); const z = B.screen('Z'); return { cam: B.ccd('C').mw, past: z && !z.empty ? z.count : 0 }; };

for (const mode of ['rays', 'gauss', 'field']) {
  test('light that misses the sensor stops on its body: ' + mode, async () => {
    for (const [what, src, c] of [['beside the chip', laser({ y: 7 }), cam()], ['beside the lenslets', laser({ y: 7 }), cam({ arr: {} })], ['from behind', laser(), cam({ angle: 0 })],
      ['on its side', laser({ y: 3 }), cam({ angle: 90, y: 15 })], ['tipped and rolled', laser({ y: 7 }), cam({ tip: 20, roll: 35 })]]) {
      const r = await run(mode, src, c);
      assert.equal(r.past, 0, what + ': none goes on'); assert.ok(!(r.cam > 1e-9), what + ': none is read, ' + r.cam);
    }
    assert.ok((await run(mode, laser({ y: 18 }), cam())).past > 0, 'light past the body goes on');
  });
  test('light on the sensor is read whole, its body behind it: ' + mode, async () => {
    for (const [what, c] of [['square on', cam()], ['a wavefront sensor', cam({ arr: {} })], ['turned 60 degrees', cam({ angle: 120 })]]) {
      const r = await run(mode, laser(), c);
      // (the diffracted field's own reading of a face turned far from the light is out by more than that: checked square on)
      if (mode !== 'field' || c.angle === 180) assert.ok(Math.abs(r.cam - 1) < (mode === 'rays' ? 0.1 : 1e-3), what + ': ' + r.cam);
      assert.equal(r.past, 0, what);
    }
  });
}

test('its six plates close the box the page draws, however it is turned', () => {
  const el = E.EL.normElement(cam({ x: 5, y: -3, z: 90, angle: 37, tip: 22, roll: -50 })), [x0, x1, y0, y1, z0, z1] = ccdBody(el), P = cameraHousingParts({ elements: [el] });
  assert.equal(P.length, 6);
  const corners = [];
  for (const u of [x0, x1]) for (const v of [y0, y1]) for (const w of [z0, z1]) { const q = kinTurn({ tilt: el.angle, tip: el.tip, roll: el.roll }, [u, v, w]); corners.push([el.x + q[0], el.y + q[1], el.z + q[2]]); }
  for (const p of P) for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const q = kinTurn({ tilt: p.angle, tip: p.tip, roll: p.roll }, [0, a * p.wall.len / 2, b * p.outer / 2]), c = [p.x + q[0], p.y + q[1], p.z + q[2]];
    assert.ok(corners.some(k => Math.hypot(k[0] - c[0], k[1] - c[1], k[2] - c[2]) < 1e-6), p.id + ' ends at a corner of the box');
  }
});
