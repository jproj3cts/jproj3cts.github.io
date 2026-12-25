/* A source whose ray fan and waist are not of one beam, as a file may have them: left as they are, and said
   (test/usersim/SPEED-BUGS.md, SP-51). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { openBench, engine } from '../../headless.mjs';

const E = await engine(), { fanApart, gaussFromFan } = await import('../../src/engines/cavity.js');
const { fanApartSaid } = await import('../../src/ui/parts/source.js'), { setParam } = await import('../../src/state/params.js');
const SRC = { type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 633, rays: 3, gauss: true };
const open = async s => { const B = await openBench({ format: 'jekray', version: 1, elements: [{ ...SRC, ...s }] }); B.trace(); return E.ST.project.elements[0]; };

test('a file’s source keeps a width and a waist that disagree, and its panel says which light uses which (SP-51)', async () => {
  const el = await open({ width: 2, divergence: 0, w0: 0.5, z0: 0 });
  assert.deepEqual([el.width, el.w0, el.z0], [2, 0.5, 0], 'as the file has them');
  const F = fanApart(el);
  assert.ok(Math.abs(F.width - 1) < 1e-9 && Math.abs(F.divergence) < 1e-9, JSON.stringify(F));
  assert.match(fanApartSaid(el), /^Its rays and its waist are not of one beam\. At the source the rays are 2 mm wide, collimated; the waist, which Gaussian beams and the field use, makes it 1 mm wide, collimated\./);
  setParam(el, 'width', 3);
  assert.equal(fanApart(el), null, 'one of them changed, the other follows');
  assert.equal(fanApartSaid(el), '');
});

test('a source whose fan and waist are of one beam says nothing', async () => {
  for (const s of [{ width: 1, w0: 0.5, z0: 0 }, { width: 4, w0: 2 }, { width: 2, w0: 1, m2: 3 }]) assert.equal(fanApart(await open(s)), null, JSON.stringify(s));
  // a diverging beam, a point source and a higher mode, each set in the panel
  for (const s of [{ width: 2, divergence: 3 }, { width: 0, divergence: 10 }, { width: 2, divergence: -1, tem: 'lg', lp: 1, ll: 2 }, { width: 2, m2: 4, divergence: 0.5 }]) {
    const el = await open(s); gaussFromFan(el); assert.equal(fanApart(el), null, JSON.stringify(s));
  }
});

test('the examples that say it', async () => {
  const dir = new URL('../../../demos/', import.meta.url), said = [];
  for (const f of readdirSync(dir).filter(f => f.endsWith('.jekray'))) {
    await openBench(JSON.parse(readFileSync(new URL(f, dir))));
    if (E.ST.project.elements.some(e => fanApart(e))) said.push(f.slice(0, -7));
    // (a longer note is taken out of the panel, to Help › About)
    for (const e of E.ST.project.elements) if (e.type === 'source') assert.ok(fanApartSaid(e).length <= 240, f + ': ' + fanApartSaid(e).length);
  }
  // (Michelson's and Mach–Zehnder's 2 mm beams stay collimated to a part in 10,000: nothing to say)
  assert.deepEqual(said, ['fabry-perot', 'fox-li', 'laser-threshold', 'optical-lattice', 'pdh-lock']);
});
