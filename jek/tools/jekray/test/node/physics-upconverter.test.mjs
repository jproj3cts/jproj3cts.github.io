/* An IF sent up by one horn and brought down by another, by power (TB-13). A voltage v into the upconverter's 50 ohm makes a
   carrier of v^2 / 50 less its conversion loss, and a mixer gives a carrier of P as sqrt(2 R P) V of IF, less its own: so the
   receiver's panel, the wire behind it and the analyser say one power, for a carrier that is sent up and for a plain one. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';

const E = await engine(), X = await import('../../src/engines/elec.js');
const { rfCoupling, detectorReading } = await import('../../src/engines/fibre-face.js'), { pkey } = await import('../../src/engines/fibre.js'), { RF_HORNS } = await import('../../src/core/rf.js');
const by = id => E.ST.project.elements.find(e => e.id === id), R = 50, IFBW = 5e9, dB = d => Math.pow(10, -d / 10);
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), what + ': ' + a + ', not ' + b);
/* a 150 GHz horn (tx) facing a mixer 120 mm off, its LO at lo, an analyser behind it; V, what drives the horn's IF input */
function link(tx, V, { cl = 6, lo = 147 } = {}) {
  E.EL.loadProject({ format: 'jekray', version: 1, minPower: 1e-9, elements: [
    { type: 'source', id: 'H', name: 'Horn', x: 0, y: 0, angle: 0, rays: 3, mmw: Object.assign({ kind: 'smooth', ghz: 150, dbm: 3, a: 7.5, L: 60 }, tx) },
    { type: 'detector', id: 'R', name: 'Rx', x: 120, y: 0, angle: 180, material: 'custom', mmw: { kind: 'corrugated', a: 7.5, L: 60, rx: 'mixer', lo, cl, trx: 1000, tant: 295, ifbw: IFBW / 1e6 } },
    { type: 'elec', kind: 'spec', id: 'A', name: 'A', x: 220, y: 40 }, ...(V ? [Object.assign({ type: 'elec', id: 'V', name: 'V', x: -90, y: 40 }, V)] : [])],
  fibres: [{ a: ['R', 0], b: ['A', 0], wire: true }, ...(V ? [{ a: ['V', 0], b: ['H', 0], wire: true }] : [])] });
  E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
  const wire = X.solve().out.get(pkey('R', 0)), seen = X.specSignal(by('A')).S, C = rfCoupling(by('R')), r = detectorReading(by('R'));
  // the power of the tones into 50 ohm, mW, the IF band's one pole taken off
  const power = S => S.tones.reduce((a, t) => a + (t.re ** 2 + t.im ** 2) * (1 + (t.f / IFBW) ** 2) / (2 * R) * 1e3, 0);
  return { wire: power(wire), seen: power(seen), panel: r.ifMw, tones: wire.tones, mw: C.mw, sent: E.TRACE.sourceMw(by('H')), S: wire };
}
const agree = (L, P, what) => { near(L.panel, P, 1e-9, what + ', the panel'); near(L.wire, P, 1e-9, what + ', the wire'); near(L.seen, P, 1e-9, what + ', the analyser'); };

test('a plain carrier and one sent up: the panel, the wire and the analyser give the power taken in less the mixer’s loss', () => {
  for (const cl of [0, 6, 10]) {
    const L = link({}, null, { cl }); assert.ok(L.mw > 0.1); agree(L, L.mw * dB(cl), 'a plain carrier, ' + cl + ' dB');
    const U = link({ tx: 'up', cl: 6 }, { kind: 'dc', v: 1 }, { cl }); agree(U, U.mw * dB(cl), 'sent up, ' + cl + ' dB'); assert.equal(U.tones.length, 1);
  }
});
test('from the IF in to the IF out: V²/50, less both conversion losses and the link', () => {
  for (const [a, b] of [[0, 0], [6, 6], [3, 9]]) {
    // steady volts, all on the carrier; then a tone, V²/100, in two sidebands of a quarter of V² / 50 each
    const D = link({ tx: 'up', cl: a }, { kind: 'dc', v: 0.7 }, { cl: b }), link1 = D.mw / D.sent, want = v2 => 1e3 * v2 / R * dB(a) * RF_HORNS.smooth.g * link1 * dB(b);
    agree(D, want(0.49), 'steady, ' + a + ' and ' + b + ' dB');
    const T = link({ tx: 'up', cl: a }, { kind: 'sig', wave: 'sine', f: 1e9, amp: 0.7, offset: 0 }, { cl: b });
    agree(T, want(0.49 / 2), 'a tone, ' + a + ' and ' + b + ' dB');
    assert.deepEqual(T.tones.map(t => Math.round(t.f / 1e9)), [2, 4]);
    const p = T.tones.map(t => (t.re ** 2 + t.im ** 2) * (1 + (t.f / IFBW) ** 2)); near(p[0], p[1], 1e-9, 'the two sidebands alike');
  }
});
