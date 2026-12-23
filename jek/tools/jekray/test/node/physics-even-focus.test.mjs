/* Physics regressions: an evenly lit beam (a top-hat source, its edge soft or hard) brought to a focus on the round field,
   with and without plane blocks of glass on its way, against the closed form and the 2D field. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();                                       // first: the page's stand-ins, then the modules in order
const { popScreenPrep, popDiffraction } = await import('../../src/engines/diffraction.js');
const { popRun } = await import('../../src/engines/beam-tree.js');

async function focusOf(elements) {
  const B = await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, elements });
  B.trace();
  const el = E.ST.project.elements.find(e => e.id === 'sc'), job = popScreenPrep(el);
  return popDiffraction(el, popRun(E.TRACE.lastTrace.beams, job.srcs, { keep: job.keep }));
}

/* An evenly lit beam through a plane block (US-148). Its edge's fringes are full of dark rings, where the field changes its
   sign from one sample to the next: read as a steep wavefront, each surface halved the round grid until the focus no longer
   fitted, and a beam splitter cube gave a Strehl ratio of 1.47 and a spot 4.6 um wide. */
{
  const src = o => ({ type: 'source', id: 's1', x: -100, y: 0, angle: 0, width: 4, wavelength: 632.8, gauss: false, ...o });
  const lens = { type: 'lens', id: 'l1', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: -51.5 }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] };
  const scr = x => ({ type: 'screen', id: 'sc', x, y: 0, angle: 180, width: 12 });
  const cube = x => ({ type: 'cube', id: 'c' + x, x, y: 0, angle: 0 });
  const at = (s, blocks, x = 51) => focusOf([src(s), ...blocks, lens, scr(x)]);
  test('an evenly lit beam comes to the same focus through a plane block of glass as without it, a jinc\'s width wide', async () => {
    for (const edge of [{}, { softAuto: false, soft: 0.02 }]) for (const popN of [256, 512]) {
      const free = await at({ popN, ...edge }, []);
      const window = { type: 'window', id: 'w1', x: -50, y: 0, angle: 0, diameter: 50.8, thickness: 25 };
      for (const [name, blocks] of [['a cube', [cube(-50)]], ['two cubes', [cube(-70), cube(-35)]], ['a window', [window]]]) {
        const q = await at({ popN, ...edge }, blocks), what = `${name}, ${popN} points, edge ${edge.soft ?? 'as given'}`;
        assert.ok(Math.abs(q.fwhm / free.fwhm - 1) < 0.02, `${what}: ${q.fwhm * 1e3} um wide against ${free.fwhm * 1e3}`);
        assert.ok(Math.abs(q.strehl / free.strehl - 1) < 0.03, `${what}: Strehl ${q.strehl} against ${free.strehl}`);
        assert.ok(Math.abs(q.peak / q.power / (free.peak / free.power) - 1) < 0.03, `${what}: peak a watt ${q.peak / q.power} against ${free.peak / free.power}`);
      }
      // 1.029 lambda f / D for a hard edge; f is the distance from the back principal plane, 1.2 mm inside the lens
      const airy = 1.029 * 632.8e-6 * 50.4 / 4;
      assert.ok(Math.abs(free.fwhm / airy - 1) < 0.03, `${free.fwhm * 1e3} um wide, the jinc's ${airy * 1e3}`);
    }
  });
  test('the round field\'s Strehl ratio is at most 1 over a range of widths, edges and blocks, and the 2D field\'s', async () => {
    for (const edge of [{}, { softAuto: false, soft: 0 }]) for (const width of [1, 2, 4, 6]) for (const x of [50, 51]) for (const blocks of [[], [cube(-50)], [cube(-70), cube(-35)]]) {
      const q = await at({ width, ...edge }, blocks, x);
      assert.ok(q.strehl > 0 && q.strehl <= 1.001, `${width} mm wide, ${blocks.length} cubes, screen at ${x}, edge ${edge.soft ?? 'as given'}: ${q.strehl}`);
    }
    const r = await at({}, [cube(-50)]), f = await at({ popModel: '2d' }, [cube(-50)]);
    assert.ok(Math.abs(r.strehl / f.strehl - 1) < 0.01 && Math.abs(r.fwhm / f.fwhm - 1) < 0.01, `round ${r.strehl}, ${r.fwhm}; 2D ${f.strehl}, ${f.fwhm}`);
  });
}

test('a small hole passes its share of an evenly lit beam, at the default grid, and a lens brings it to the closed form\u2019s height', async () => {
  // (US-309: the soft edge the grid needs took light from the rim, and the middle came out 7.5% bright on 256 points)
  const { engine } = await import('../../headless.mjs'), E = await engine();
  const PC = await import('../../src/engines/pd-cavity.js');
  const ideal = { mode: 'band', lo: 400, hi: 900, R: 0 }, X = 200.61, read = (popModel, ...els) => {
    E.EL.loadProject(JSON.parse(JSON.stringify({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, elements: [
      { type: 'source', id: 'S', name: 'S', x: -75, y: 0, angle: 0, wavelength: 633, gauss: false, width: 4, popN: 256, popSet: true, popModel, pol: 's', power: 1, rays: 11 }, ...els] })));
    E.TRACE.setLastTraceKey(null); E.TRACE.traceScene(); PC.popScreenCache.clear();
    return PC.diffraction(E.ST.project.elements.find(e => e.type === 'screen'));
  };
  const lens = { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 205.4191666, coat: ideal }, { R: -205.4191666, coat: ideal }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] };
  const iris = { type: 'stop', id: 'I', name: 'I', x: -50, y: 0, angle: 0, aperture: 1, outer: 25.4 }, at = { type: 'screen', id: 'C', name: 'C', x: X, y: 0, angle: 180, length: 25.4 };
  const near = (got, want, rel, msg) => assert.ok(Math.abs(got / want - 1) < rel, `${msg}: ${got}, ${want} expected`);
  near(read('auto', iris, lens, at).power, 1 / 16, 0.005, 'the round engine');
  near(read('2d', iris, lens, at).power, 1 / 16, 0.012, 'the grid');
  // folded by a mirror first
  near(read('auto', { type: 'mirror', id: 'M', name: 'M', x: -60, y: 0, angle: 135, length: 25.4, reflect: 100 }, { ...iris, x: -60, y: 25, angle: 90 }, { ...at, x: -60, y: 60, angle: -90 }).power, 1 / 16, 0.005, 'past a mirror');
  // the whole beam brought to its focus: power pi a^2 / (lambda f)^2 on the axis
  near(read('auto', lens, at).peak, Math.PI * 4 / (0.633e-3 * 200) ** 2, 0.03, 'the focus');
  // the Strehl ratio against the lens that lights the screen's middle most. The light sets out from an iris d = 49.4 mm
  // before the lens, so few wavelengths across (a^2 / lambda f = 2) that one a little stronger, imaging it smaller, does better by 2%
  let most = 0;
  for (let A = -0.3; A < 0.3; A += 1e-3) { const B = 200 + 49.4 * A, u = Math.PI * A * 0.25 / (2 * 0.633e-3 * B) || 1e-9; most = Math.max(most, (200 / B * Math.sin(u) / u) ** 2); }
  near(read('auto', iris, lens, at).strehl, 1 / most, 0.003, 'the Strehl ratio');
});
