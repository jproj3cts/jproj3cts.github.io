/* What a Gaussian beam's figures leave out (US-311): how much wider a lens's aberration makes the beam, told from rays drawn
   from it, against the second moment of the same light in the diffracted field; and next to nothing where the lens is
   slow, so a screen says it only where it matters. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
const E = await engine();                                       // first: the page's stand-ins, then the modules in order
const PC = await import('../../src/engines/pd-cavity.js');
const { aberrationAt } = await import('../../src/engines/aberration.js');

const lens = (R1, R2, x, o) => ({ type: 'lens', id: 'l' + x, name: 'L', x, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: R1 }, { R: R2 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }], ...o });
function at(field, w0, x, ...els) {
  E.EL.loadProject(JSON.parse(JSON.stringify({ format: 'jekray', version: 1, light: { rays: false, envelope: !field, field }, elements: [
    { type: 'source', id: 'S', name: 'S', x: -75, y: 0, angle: 0, wavelength: 633, gauss: true, w0, width: 2 * w0, pol: 's', popN: 512, popSet: true }, ...els,
    { type: 'screen', id: 'C', name: 'C', x, y: 0, angle: 180, length: 25.4 }] })));
  E.TRACE.setLastTraceKey(null); E.TRACE.traceScene(); PC.popScreenCache.clear();
  return E.ST.project.elements.find(e => e.id === 'C');
}
function both(w0, x, ...els) {
  const got = aberrationAt(at(false, w0, x, ...els)), h = E.TRACE.lastTrace.screens.C.find(q => q.chief), w = Math.sqrt(0.633e-3 / Math.PI * (h.qr ** 2 + h.qi ** 2) / h.qi);
  return [got, PC.diffraction(at(true, w0, x, ...els)).wx / w];
}
test('the aberration a Gaussian beam leaves out widens or narrows it as the diffracted field has it', () => {
  // the opening bench's lens in a 4 mm beam, about its focus, and a plano-convex one the wrong way round
  for (const [w0, x, L] of [[2, 1.04, lens(51.5, -51.5, -50)], [2, 1.19, lens(51.5, -51.5, -50)], [2, 1.5, lens(51.5, -51.5, -50)], [3, 50, lens(null, -51.5, -50)], [1, 0.5, lens(51.5, -51.5, -50, { angle: 8 })]]) {
    const [a, want] = both(w0, x, L);
    assert.ok(Math.abs(a.ratio / want - 1) < 0.04, `${a.ratio} times as wide at ${x} mm, ${want} in the field`);
    assert.equal(a.el, L.id);
  }
  assert.ok(both(2, 1.19, lens(51.5, -51.5, -50))[0].ratio > 1.4, 'at the Gaussian figures\u2019 own focus');
});
test('and is next to nothing for a slow lens, a beam a stop has narrowed, or none', () => {
  const small = (...a) => { const r = aberrationAt(at(false, ...a)); assert.ok(Math.abs(r.ratio - 1) < 0.03, String(r.ratio)); };
  small(1, 1.19, lens(51.5, -51.5, -50));
  small(2, 160, lens(205.42, -205.42, -50));
  small(2, 1.19, { type: 'stop', id: 'I', name: 'I', x: -60, y: 0, angle: 0, aperture: 1.5 }, lens(51.5, -51.5, -50));
  assert.equal(aberrationAt(at(false, 2, 0)).el, null);
});
