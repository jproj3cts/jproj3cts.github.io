import test from 'node:test';
import assert from 'node:assert/strict';
import { engine, openBench } from '../../headless.mjs';
const E = await engine();
/* An acousto-optic modulator's housing: a solid with a window, its socket at its RF port (core/aom-case.js) */
const C = await import('../../src/core/aom-case.js');
const { portsOf } = await import('../../src/engines/fibre.js');
const { holderPieces } = await import('../../src/core/holders.js');
const aom = o => ({ type: 'aom', id: 'A', name: 'A', x: 0, y: 0, angle: 0, length: 4, rf: 200, v: 4200, eff: 80, ...o });
const src = o => ({ type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, wavelength: 532, rays: 1, width: 0.5, gauss: true, w0: 0.25, power: 1, ...o });
const det = (id, x, y, o) => ({ type: 'detector', diode: true, id, name: id, x, y, angle: 180, length: 4, ...o });
const read = async els => { const B = await openBench({ format: 'jekray', version: 1, elements: els }); B.trace(); return B; };

test('left out, it is the bare crystal it was; a housing has its settings, and goes with them', () => {
  const bare = E.EL.normElement(aom()), on = E.EL.normElement(aom({ body: 'case', bodyText: '200 MHz' }));
  assert.ok(!C.AOM_CASE_KEYS.some(k => k in bare));
  assert.deepEqual([on.bodyL, on.bodyW, on.bodyH, on.bodyText], [22, 50, 20, '200 MHz']);
  C.aomBodySet(on, 'crystal'); assert.ok(!C.AOM_CASE_KEYS.some(k => k in on));
});

const closed = T => {
  const seen = new Map(), key = i => [T[i], T[i + 1], T[i + 2]].map(v => (Math.round(v * 1e3) || 0)).join();
  for (let i = 0; i < T.length; i += 9) { const v = [key(i), key(i + 3), key(i + 6)]; if (new Set(v).size < 3) continue; for (let j = 0; j < 3; j++) { const k = v[j] + '|' + v[(j + 1) % 3]; seen.set(k, (seen.get(k) || 0) + 1); } }
  for (const [k, n] of seen) { const [a, b] = k.split('|'); if (seen.get(b + '|' + a) !== n) return false; }
  return true;
};
const volume = T => { let v = 0; for (let i = 0; i < T.length; i += 9) v += (T[i] * (T[i + 4] * T[i + 8] - T[i + 5] * T[i + 7]) - T[i + 1] * (T[i + 3] * T[i + 8] - T[i + 5] * T[i + 6]) + T[i + 2] * (T[i + 3] * T[i + 7] - T[i + 4] * T[i + 6])) / 6; return v; };
test('each piece is a closed solid facing outwards, and none stands in the window', () => {
  for (const o of [{}, { length: 0.5, bodyL: 12, bodyW: 10, bodyH: 5 }, { length: 30 }, { bodyL: 80, bodyW: 120, bodyH: 60 }]) {
    const e = E.EL.normElement(aom({ body: 'case', ...o })), a = e.length / 2;
    for (const p of C.aomPieces(e)) {
      assert.equal(closed(p.T), true); assert.ok(volume(p.T) > 0);
      if (!p.inside) for (let i = 0; i < p.T.length; i += 3) assert.ok(Math.abs(p.T[i + 1]) > a || Math.abs(p.T[i + 2]) > 0.6 * a, 'clear of its aperture');
    }
  }
});

test('both orders leave as from the bare crystal, at any height and tipped a little on its platform', async () => {
  for (const o of [{}, { angle: 0.7 }, { tip: 2 }]) {
    const z = o.tip ? {} : { z: 120 }, y1 = 200 * 532e-9 * 200e6 / 4200;       // (λ f / v, 200 mm on)
    const at = (body) => read([src(z), aom({ ...o, ...z, ...(body ? { body } : {}) }), det('D0', 200, 0, { ...z, length: 3 }), det('D1', 199, y1, { ...z, length: 4 })]);
    const a = await at(''), b = await at('case');
    for (const d of ['D0', 'D1']) assert.ok(Math.abs(a.detector(d).mw - b.detector(d).mw) < 1e-6, d + ' ' + a.detector(d).mw + ' ' + b.detector(d).mw);
    assert.ok(b.detector('D1').mw + b.detector('D0').mw > 0.9, 'and the light is there');
  }
});

test('light that misses the window stops on the housing, and on its socket; it passes a bare crystal', async () => {
  for (const y of [-7, 10, 30]) {
    const b = async body => (await read([src({ y }), aom(body ? { body } : {}), det('D', 100, y)])).detector('D').mw;
    assert.ok(await b('') > 0.9, 'bare, at ' + y); assert.ok(await b('case') < 1e-6, 'housed, at ' + y);
  }
  assert.ok((await read([src({ y: 60 }), aom({ body: 'case' }), det('D', 100, 60)])).detector('D').mw > 0.9, 'and passes beside it');
});

test('its RF port is at its socket, and its platform is its own size, under the housing', () => {
  const e = E.EL.normElement(aom({ body: 'case' })), [p] = portsOf(e), J = C.aomJack(e), B = C.aomCaseBox(e);
  assert.deepEqual([p.name, p.x, p.y], ['rf', J[0], J[1]]); assert.equal(J[1], B.y1);
  const top = holderPieces(e, 75, 'kin', {}).find(q => q.piece === 'front').T; let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < top.length; i += 3) { lo = Math.min(lo, top[i + 1]); hi = Math.max(hi, top[i + 1]); }
  assert.ok(lo < B.y0 && hi - lo < 75, 'platform ' + (hi - lo) + ' mm');
});
