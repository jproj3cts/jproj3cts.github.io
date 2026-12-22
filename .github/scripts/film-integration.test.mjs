// JEKfilm and JEKray must agree on the material indices and the stack kept on a face.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../../jek/tools/shared/core/film.js';
import { coatFromFilm } from '../../jek/tools/shared/core/coatdesign.js';
import { GLASS, refIndex } from '../../jek/tools/jekray/src/core/glass.js';
import { normCoat } from '../../jek/tools/jekray/src/state/project.js';

test('the substrates are JEKray’s glasses, with the same index at every wavelength', () => {
  for (const [name, c] of Object.entries(F.FILM_GLASSES)) {
    assert.deepEqual(c, GLASS[name], name + ': the coefficients are JEKray’s');
    for (const nm of [400, 550, 1064, 1550, 5000]) {
      const a = F.filmGlassIndex(name, nm), b = refIndex({ glass: name }, nm);
      assert.ok(Number.isNaN(a) ? Number.isNaN(b) : Math.abs(a - b) < 1e-12, name + ' at ' + nm + ' nm');
    }
  }
});

test('the design index agrees with JEKray for fused silica at 532 nm', () => {
  const f = F.normFilm({ spec: { target: 'split', sub: { glass: 'Fused silica' }, lo: 500, hi: 600, design: 532, theta: 45, pol: 's', R: 30 } });
  const s = F.filmSpec(f);
  assert.ok(Math.abs(s.ns - refIndex({ glass: 'Fused silica' }, 532)) < 1e-12);
});

test('JEKray keeps the name, wavelength and layers of a transferred coating', () => {
  const f = F.normFilm({ name: 'BBAR 450–650', spec: { lo: 450, hi: 650, design: 550 }, layers: F.filmPreset('vcoat', 550) });
  const c = F.filmToCoat(f);
  const n = normCoat(c);
  assert.deepEqual([n.mode, n.design, n.label, n.layers], [c.mode, c.design, c.label, c.layers]);
});

test('a JEKray face keeps the metal in the protected-silver preset', () => {
  const f = F.normFilm({ name: 'Protected silver', spec: { target: 'hr', design: 633, lo: 600, hi: 660 }, layers: F.filmPreset('agp', 633) });
  const face = normCoat(coatFromFilm(f));
  assert.equal(face.layers[1].metal, 'Ag');
});

test('Hikari catalogue indices agree on the coating and the bench', () => {
  const f = F.normFilm({ spec: { sub: { glass: 'J-LASF016' }, lo: 450, hi: 650 } });
  for (const nm of [450, 587.5618, 1550]) assert.ok(Math.abs(F.subIndex(f.spec.sub, nm) - refIndex({ glass: 'J-LASF016' }, nm)) < 1e-12, 'JEKray’s index at ' + nm + ' nm');
});
