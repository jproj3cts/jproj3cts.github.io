/* A face whose coating is made of published films (core/film-index.js) reads on the bench as the Coating designer has it:
   its reflectance and what it passes at every wavelength, angle and polarisation, by the tracer's rays and its beams, the
   figures and the looks; its films kept through the file. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const TRACE = await import('../../src/engines/trace.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');
const F = await import('../../../shared/core/film.js');
const { coatFromFilm, stackR } = await import('../../../shared/core/coatdesign.js');
const { surfaceT } = await import('../../../shared/core/film-make.js');
const { coatR, filmLayerOf } = await import('../../../shared/core/coatings.js');
const { faceAmps } = await import('../../../shared/core/face-pol.js');
const { mirrorCoatAmps } = await import('../../src/core/mirror-coat.js');
const { lookR } = await import('../../src/core/looks.js');
const { diffProject } = await import('../../../shared/io/merge.js');
const { cabs2 } = await import('../../../shared/core/numeric.js');
const { coatFilmDoc } = await import('../../src/ui/lens-drawing.js');

const OWN = { name: 'Mine', nm: [300, 500, 800], n: [2.6, 2.3, 2.2], k: [0.09, 0.02, 0.001] };
/* designs of films with and without absorption at the light, one with a table of one's own */
const DESIGNS = [['TiO2', 'SiO2', 'TiO2'], ['HfO2', 'SiO2', 'HfO2', 'MgF2'], ['MgF2', 'Ta2O5', 'Al2O3'], [OWN, 'SiO2']].map((mats, i) =>
  F.normFilm({ name: 'Design ' + i, spec: { target: 'split', sub: { glass: 'N-BK7' }, lo: 330, hi: 800, design: 480 }, layers: mats.map((mat, j) => filmLayerOf(mat, 480, 35 + 30 * j)) }));
const face = f => ST.normCoat(coatFromFilm(JSON.parse(F.filmText(f))));

test('a face’s amplitudes are the designer’s R and T, from the air at every wavelength, angle and polarisation, the absorbed share too; from the glass by reciprocity', () => {
  let took = 0;
  for (const f of DESIGNS) {
    const s = F.filmSpec(f), coat = face(f); assert.deepEqual(coat.layers, f.layers);
    for (let nm = 330; nm <= 800; nm += 23.5) for (const deg of [0, 20, 45, 70]) {
      const ns = s.nsAt(nm), ci = Math.cos(deg * Math.PI / 180), A = faceAmps({ coat }, 1, ns, ci, nm), M = mirrorCoatAmps(coat, ci, nm, false);
      for (const p of ['s', 'p']) {
        const R = stackR(f.layers, 1, ns, ci, nm, p), T = surfaceT(f.layers, s, ci, nm, p);
        assert.ok(Math.abs(cabs2(A['r' + p]) - R) < 1e-12 && Math.abs(cabs2(A['t' + p]) - T) < 1e-12, nm + ' ' + deg + p); assert.ok(Math.abs(cabs2(M['r' + p]) - R) < 1e-9);
        const back = faceAmps({ coat }, ns, 1, Math.sqrt(1 - (Math.sin(deg * Math.PI / 180) / ns) ** 2), nm); assert.ok(Math.abs(cabs2(back['t' + p]) - T) < 1e-9, 'T the same either way');
        took = Math.max(took, 1 - R - T);
      }
      if (!deg) { assert.ok(Math.abs(coatR(coat, 1, ns, nm) - cabs2(A.rs)) < 1e-12); assert.ok(Math.abs(lookR(coat, { glass: 'N-BK7' }, nm, 1) - cabs2(A.rs)) < 1e-9); }
    }
  }
  assert.ok(took > 0.05, 'some of it is absorbed: ' + took);
});
test('on the bench, by rays and by a beam: a mirror so coated sends on what the design reflects and passes what it passes', () => {
  for (const f of DESIGNS) for (const nm of [355, 532, 700]) for (const gauss of [false, true]) for (const pol of ['s', 'p']) {
    loadProject({ format: 'jekray', version: 1, name: 'film', minPower: 1e-9, elements: [
      { type: 'source', id: 'S', name: 'S', x: 0, y: 0, angle: 0, wavelength: nm, gauss, w0: 0.5, z0: 0, rays: 1, power: 1, pol }, { type: 'mirror', id: 'M', name: 'M', x: 100, y: 0, angle: 135, length: 25.4, coat: face(f) },
      { type: 'detector', id: 'D', name: 'D', x: 100, y: 80, angle: -90, length: 10 }, { type: 'detector', id: 'E', name: 'E', x: 200, y: 0, angle: 180, length: 10 }] });
    TRACE.setLastTraceKey(null); TRACE.traceScene();
    const s = F.filmSpec(f), ns = s.nsAt(nm), got = id => detectorReading(ST.project.elements.find(e => e.id === id)).mw;
    const R = stackR(f.layers, 1, ns, Math.SQRT1_2, nm, pol), T = surfaceT(f.layers, s, Math.SQRT1_2, nm, pol), said = f.name + ' ' + nm + pol + (gauss ? ' beam' : ' ray');
    assert.ok(Math.abs(got('D') - R) < 2e-3 * Math.max(R, 0.05), said + ': reflected ' + got('D') + ' against ' + R);
    assert.ok(Math.abs(got('E') - T) < 2e-3, said + ': passed ' + got('E') + ' against ' + T);
  }
});
test('the films stay on the face through the file and back into a design; an old face’s layers are as they were', () => {
  const coat = Object.assign(face(DESIGNS[3]), { film: { spec: DESIGNS[3].spec, make: DESIGNS[3].make } });
  loadProject({ format: 'jekray', version: 1, name: 'x', elements: [{ type: 'mirror', id: 'M', x: 0, y: 0, angle: 0, coat }] });
  const c = JSON.parse(JSON.stringify(ST.project)).elements[0].coat; assert.deepEqual(ST.normCoat(c).layers, DESIGNS[3].layers);
  assert.deepEqual(coatFilmDoc(ST.normCoat(c)).layers, DESIGNS[3].layers);
  assert.ok(Math.abs(ST.normCoat({ mode: 'stack', design: 550, layers: [{ mat: 'Ta2O5', d: 60 }] }).layers[0].n - 2.1221) < 2e-4, 'its index worked out');
  const old = [{ n: 1.46, d: 94 }, { n: 1, d: 150, metal: 'Ag' }]; assert.deepEqual(ST.normCoat({ mode: 'stack', design: 550, layers: old }).layers, old);
  // two versions compared: the film is named so
  assert.equal(diffProject(F.normFilm({ layers: [{ n: 1.46, d: 90 }] }), F.normFilm({ layers: [{ n: 1.46, d: 90, mat: 'SiO2' }] })).items[0].fields.find(x => x.key === 'mat').label, 'film');
});
