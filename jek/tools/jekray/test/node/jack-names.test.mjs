/* A detector's connectors are named where the names can be read: on the housing or clear of it, never across its edge. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
import { detBox, detJacks, jackName } from '../../src/core/det-housing.js';

await engine();
const { housingInk } = await import('../../src/ui/render.js');
const el = { type: 'detector', balanced: true, sep: 30, length: 5 }, fs = 11, W = [33, 33, 20], r = 5;
const spots = (deg, k) => {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), at = (u, v) => [k * (c * u - s * v), -k * (s * u + c * v)], B = detBox(el);
  const body = [[B.x0, B.y0], [B.x1, B.y0], [B.x1, B.y1], [B.x0, B.y1]].map(q => at(...q)), P = detJacks(el).map(([u, v]) => at(u, v));
  return { at, B, J: P.map((q, i) => jackName(...q, r, [-c, s], W[i], fs, body, P.filter(p => p !== q))), back: (x, y) => [(c * x - s * y) / k, (-s * x - c * y) / k] };
};
test('the names of a balanced detector’s connectors, whichever way it faces and at every zoom they are shown at', () => {
  for (let deg = -180; deg < 180; deg += 15) for (const k of [2.3, 2.6, 3, 4, 6, 10]) {
    const { B, J, back } = spots(deg, k), what = deg + '° at ' + k;
    J.forEach((q, i) => {
      const C = [0, 0.25, 0.5, 0.75, 1].flatMap(t => [[q.x + t * W[i], q.y], [q.x + t * W[i], q.y + fs]]).map(p => back(...p)), on = C.map(([u, v]) => u > B.x0 && u < B.x1 && v > B.y0 && v < B.y1);
      assert.ok(on.every(o => o === q.on), what + ': name ' + i + ' lies across the edge');
      J.forEach((p, j) => { if (j > i) assert.ok(q.x + W[i] <= p.x || p.x + W[j] <= q.x || q.y + fs <= p.y || p.y + fs <= q.y, what + ': names ' + i + ' and ' + j + ' meet'); });
    });
  }
  // faced left, at a zoom with room only the other side of the port: turned to the inside
  assert.ok(spots(180, 4).J.every(q => q.on)); assert.ok(spots(180, 4).J[0].x + W[0] < 4 * 13.7);      // (left of its port)
});
test('a name on a housing stands out from it by 4.5 to 1, the housing grey, black, white or in a colour of its own', () => {
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, lum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]), rgb = q => [1, 3, 5].map(i => parseInt(q.slice(i, i + 2), 16));
  for (const [fill, seen] of [[undefined, '#8a939a'], ['#000000'], ['#ffffff'], ['#1f3d7a'], ['#c0392b'], ['#777777']]) {      // (#8a939a: the grey a housing is drawn in on the bench, read off its picture)
    const a = lum(seen ? rgb(seen) : rgb(fill).map(v => v + 0.17 * (255 - v))), b = lum(rgb(housingInk({ ...el, fillColour: fill }))), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    assert.ok(k >= 4.5, (fill || 'as it comes') + ': ' + k.toFixed(2));
  }
});
