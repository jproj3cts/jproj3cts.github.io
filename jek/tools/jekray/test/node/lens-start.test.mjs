/* What a new lens design starts from: a singlet or a cemented doublet, the doublet an achromat by the engine's own
   trace; and the design knowing it is still as it started, until something in it is changed. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const E = await import('../../src/engines/lens-engine.js');
const D = await import('../../src/engines/lens-design.js');
const { glassInfo } = await import('../../src/core/glass.js');

const LINES = [486.13, 587.56, 656.27];
function start(kind) {
  loadProject({ format: 'jekray', version: 1, elements: [
    { type: 'stop', id: 'S', name: 'Stop', x: -8, y: 0, angle: 0, aperture: 10, outer: 25.4, group: 'g1' },
    Object.assign({ type: 'lens', id: 'L', name: D.LENS_STARTS[kind].label, x: 0, y: 0, angle: 0, group: 'g1' }, JSON.parse(JSON.stringify(D.LENS_STARTS[kind].lens)))],
  assemblies: [{ id: 'g1', name: 'd', ref: 'L', cond: { aperture: { kind: 'epd', v: 10 }, fields: [{ deg: 0 }, { deg: 5 }], waves: LINES.map(nm => ({ nm })), primary: 1 }, design: D.startDesign(kind) }] });
  return ST.project.assemblies[0];
}
/* where a ray at height h meets the axis, mm after the last surface: a real ray, by its miss on the image plane and its slope */
function focus(asm, nm, h) {
  const P = D.designPrescription(asm), at = im => { P.image = im; const S = D.designSystem(asm, P, nm); return E.traceField(S, 0, [[0, h]]).rays[0].y; };
  const a = at(40), b = at(50);
  return 40 + 10 * a / (a - b);
}

test('the doublet is a crown cemented to a flint, f = 50 mm, its F and C light at one focus, against a singlet’s 0.77 mm', () => {
  const s = start('singlet'), sing = LINES.map(nm => focus(s, nm, 0.05));
  const asm = start('doublet'), F = D.designFigures(asm, D.designPrescription(asm)), z = LINES.map(nm => focus(asm, nm, 0.05));
  const [cr, fl] = D.LENS_STARTS.doublet.lens.materials.map(m => glassInfo(m.glass));
  assert.ok(cr.vd > 55 && fl.vd < 50, `Abbe numbers ${cr.vd} and ${fl.vd}`);
  assert.ok(Math.abs(F.efl - 50) < 0.01, 'EFL ' + F.efl);
  assert.ok(Math.abs(sing[2] - sing[0] - 0.77) < 0.02, 'singlet F to C ' + (sing[2] - sing[0]));
  assert.ok(Math.abs(z[2] - z[0]) < 0.005, 'F to C ' + (z[2] - z[0]));
  // the secondary spectrum: d focuses short of them by about f/2000
  assert.ok(z[0] - z[1] > 0.01 && z[0] - z[1] < 0.05, 'd against F ' + (z[0] - z[1]));
  // and at the edge of the pupil every line stays within 0.15 mm, where the singlet's d alone falls short by over 0.7 mm
  const edge = LINES.map(nm => focus(asm, nm, 1));
  assert.ok(edge.every(v => Math.abs(v - z[1]) < 0.15), edge.map(v => v - z[1]).join());
  assert.ok(sing[1] - focus(start('singlet'), LINES[1], 1) > 0.7);
  assert.ok(Math.abs(F.seidel.sum.SII) < 2e-4, 'coma ' + F.seidel.sum.SII);
});
test('the doublet’s merit has its axial colour; and its crown keeps an edge', () => {
  const asm = start('doublet');
  assert.deepEqual(D.designOf(asm).merit.ops.map(o => o.op), ['CL']);
  const L = D.LENS_STARTS.doublet.lens, sag = R => R - Math.sign(R) * Math.sqrt(R * R - 12.7 ** 2);
  assert.ok(L.gaps[0] - sag(L.surfaces[0].R) + sag(L.surfaces[1].R) > 1);
  assert.ok(L.gaps[1] - sag(L.surfaces[1].R) + sag(L.surfaces[2].R) > 1);
});
test('a design knows what it started from until something in it changes, and is started again from the other', () => {
  let asm = start('singlet');
  assert.equal(D.startOf(asm), 'singlet');
  D.commitDesign(asm, D.designPrescription(asm));
  D.startAs(asm, 'doublet');
  D.commitDesign(asm, D.designPrescription(asm));
  assert.equal(D.startOf(asm), 'doublet');
  const lens = ST.project.elements.find(e => e.type === 'lens');
  assert.equal(lens.name, 'Cemented doublet');
  assert.equal(lens.surfaces.length, 3);
  D.designOf(asm).vars.push('R:L.0'); assert.equal(D.startOf(asm), null);
  asm = start('doublet'); ST.project.elements.find(e => e.type === 'lens').surfaces[0].R = 30; assert.equal(D.startOf(asm), null);
});
