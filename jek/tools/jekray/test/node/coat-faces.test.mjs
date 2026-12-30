/* A coating designed for a face, and the face it goes on: the way round its layers are listed (a face from the thinner side,
   the Coating designer from where the light comes), the designer's start for a face, and the face found again after its part is
   turned round, added to, or put back by an Undo. Thin metal films are met as any stack, from both sides. (FJ-1 to 18) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '?test', href: '' };
workerShim();
const { loadProject, normElement } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const TRACE = await import('../../src/engines/trace.js');
const FC = await import('../../src/io/film-coats.js');
const { flipLens } = await import('../../src/ui/plots.js');
const { coatFilmDoc } = await import('../../src/ui/lens-drawing.js');
const { filmSubCost, stackR } = await import('../../../shared/core/coatdesign.js');
const { filmSpec, normFilm } = await import('../../../shared/core/film.js');
const { faceAmps } = await import('../../../shared/core/face-pol.js');
const { coatOpaque, mirrorCoatAmps } = await import('../../src/core/mirror-coat.js');
const { protectedCoat } = await import('../../../shared/core/coatings.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');
const { cabs2 } = await import('../../../shared/core/numeric.js');

const load = elements => { loadProject({ format: 'jekray', version: 1, name: 'c', elements, minPower: 1e-9 }); TRACE.setLastTraceKey(null); TRACE.traceScene(); return ST.project.elements; };
const designR = f => { const d = normFilm(f), s = filmSpec(d); return stackR(d.layers, s.n0, s.ns, 1, s.design, 'avg'); };
const OUT = { format: 'jekfilm', version: 1, name: 'Out of glass', spec: { n0: 1.52, sub: { n: 1 }, design: 550 }, layers: [{ n: 1.38, d: 100 }, { n: 2.10, d: 65 }] };

test('a coating designed for light leaving glass reflects on a face what the designer says (FJ-1)', () => {
  const want = designR(OUT), c = FC.filmFaceCoat(OUT);
  assert.ok(Math.abs(want - 0.3108) < 5e-4, String(want));
  // the face, met from the glass and from the air
  for (const [a, b] of [[1.52, 1], [1, 1.52]]) { const F = faceAmps({ coat: c }, a, b, 1, 550); assert.ok(Math.abs(cabs2(F.rs) - want) < 1e-9, a + ': ' + cabs2(F.rs)); }
  assert.deepEqual(c.layers.map(L => L.n), [2.10, 1.38]);
  // its document is the design again, and the same coating through a file
  assert.deepEqual(coatFilmDoc(ST.normCoat(JSON.parse(JSON.stringify(c)))).layers, normFilm(OUT).layers);
  assert.equal(filmSubCost(c, 1.52), null); assert.ok(Math.abs(filmSubCost(c, 1.75).design - want) < 1e-9);
  // one designed from the air stays as it was
  assert.deepEqual(FC.filmFaceCoat({ ...OUT, spec: { n0: 1, sub: { n: 1.52 }, design: 550 } }).layers.map(L => L.n), [1.38, 2.10]);
});
test('on a bench: the plate passes what the turned coating and a bare face leave (FJ-1)', () => {
  const [, plate, det] = load([{ type: 'source', id: 'S', name: 'S', x: -50, y: 0, angle: 0, wavelength: 550, gauss: true, w0: 0.5, rays: 1, power: 1 },
    { type: 'lens', id: 'P', name: 'P', x: 0, y: 0, diameter: 25, surfaces: [{ R: null }, { R: null, coat: FC.filmFaceCoat({ ...OUT, spec: { ...OUT.spec, n0: 1.51852 } }) }], gaps: [3], materials: [{ glass: 'custom', n: 1.51852 }] },
    { type: 'detector', id: 'D', name: 'D', x: 60, y: 0, angle: 180, length: 10 }]);
  assert.equal(plate.surfaces[1].coat.turned, true);
  const got = detectorReading(det).mw, r = ((1.51852 - 1) / (2.51852)) ** 2, want = (1 - r) * (1 - designR({ ...OUT, spec: { ...OUT.spec, n0: 1.51852 } }));
  assert.ok(Math.abs(got - want) < 0.02 * want, got + ' against ' + want);
});
test('Design… on a cemented face starts between its two glasses, and the seed reflects what the face does (FJ-5)', () => {
  const lit = { type: 'source', id: 'S', name: 'S', x: -90, y: 0, angle: 0, wavelength: 550 }, [, d] = load([lit, { type: 'lens', id: 'D', name: 'D', diameter: 25, surfaces: [{ R: 80 }, { R: -40 }, { R: -200 }], gaps: [5, 3], materials: [{ glass: 'N-BK7' }, { glass: 'N-SF11' }] }]);
  const s = FC.filmSeed(d, d.surfaces[1], 'D'), f = filmSpec(normFilm(s));
  assert.ok(Math.abs(f.n0 - 1.5185) < 1e-3 && Math.abs(f.ns - 1.7919) < 2e-3, f.n0 + ' ' + f.ns);
  assert.ok(designR(s) < 1e-4, String(designR(s)));
  // the denser glass first: the light leaves it, and what stands on the face is what the designer shows
  const [, e] = load([lit, { type: 'lens', id: 'E', name: 'E', diameter: 25, surfaces: [{ R: 80 }, { R: -40, coat: { mode: 'stack', design: 550, layers: [{ n: 1.38, d: 90 }, { n: 2.1, d: 40 }] } }, { R: -200 }], gaps: [5, 3], materials: [{ glass: 'N-SF11' }, { glass: 'N-BK7' }] }]);
  const t = FC.filmSeed(e, e.surfaces[1], 'E'), g = filmSpec(normFilm(t)), F = faceAmps(e.surfaces[1], g.n0, g.ns, 1, 550);
  assert.ok(g.n0 > g.ns && Math.abs(designR(t) - cabs2(F.rs)) < 1e-9);
  assert.deepEqual(FC.filmFaceCoat(t).layers.map(L => L.n), [1.38, 2.1], 'and comes back as it was');
});
test('Design… on a face that has a designed coating keeps what it was designed to (FJ-7), its wavelength unrounded (FJ-18)', () => {
  const f = { format: 'jekfilm', version: 1, name: 'Mine', spec: { target: 'split', R: 30, lo: 600, hi: 660, design: 632.8, theta: 45, pol: 's', sub: { glass: 'N-BK7' } }, make: { limits: { rMax: 31 } }, layers: [{ n: 2.1, d: 70 }] };
  const [l] = load([{ type: 'lens', id: 'L', name: 'L', diameter: 25, surfaces: [{ R: 80, coat: FC.filmFaceCoat(f) }, { R: -80 }], gaps: [5], materials: [{ glass: 'N-BK7' }] }]);
  const s = FC.filmSeed(l, l.surfaces[0], 'L'), a = normFilm(s), b = normFilm(f);
  assert.deepEqual({ ...a.spec, sub: 0 }, { ...b.spec, sub: 0 }); assert.deepEqual(a.make, b.make); assert.equal(s.name, 'Mine'); assert.equal(s.spec.design, 632.8);
});
test('Design… on a mirror set by hand: a reflector at the angle it meets the light, the mirror itself unchanged (FJ-6)', () => {
  const [, m] = load([{ type: 'source', id: 'S', name: 'S', x: -50, y: 0, angle: 0, wavelength: 633, gauss: true, w0: 0.5, rays: 1 }, { type: 'mirror', id: 'M', name: 'M', x: 0, y: 0, angle: 150, length: 25, reflect: 100 }]);
  const s = FC.filmSeed(m, m, 'M');
  assert.equal(m.coat, undefined); assert.equal(s.spec.target, 'hr'); assert.equal(s.spec.theta, 30); assert.equal(s.layers.length, 13);
});
test('a face is found by its own token: turned round, added to, copied, saved, and undone (FJ-8, FJ-15)', () => {
  globalThis.window = globalThis.window || {}; const was = globalThis.window.open; globalThis.window.open = () => null;
  try {
    const mk = () => load([{ type: 'lens', id: 'L', name: 'L', diameter: 25, surfaces: [{ R: 80, hole: 2 }, { R: -60, fresnel: 0.5 }], gaps: [5], materials: [{ glass: 'N-BK7' }] }])[0];
    let l = mk(); const before = JSON.stringify(l);
    FC.designInFilm({ el: l, holder: l.surfaces[0], label: 'L, surface 1' });
    const token = l.surfaces[0].forCoat; assert.match(token, /^f[a-z0-9]{4,12}$/);
    flipLens(l);
    assert.equal(FC.faceOf(token).holder, l.surfaces[1]); assert.equal(l.surfaces[1].R, -80);
    assert.ok(l.surfaces[1].hole === 2 && l.surfaces[0].fresnel === 0.5, 'its hole and its rings turned with it');
    l.surfaces.unshift({ R: null, k: 0, a2: 0, A: [] }); assert.equal(FC.faceOf(token).holder, l.surfaces[2]);
    // a file: the token is in it; a copy of the part carries it too, and the face asked for comes first
    const saved = JSON.parse(JSON.stringify(l)); load([{ ...saved, id: 'Copy' }, saved]);
    assert.equal(FC.faceOf(token).el.id, 'L');
    // an Undo to before it was asked for: its place, as no other face could be it; a lens the same both ways round is not guessed at
    load([JSON.parse(before)]); assert.equal(FC.faceOf(token).holder, ST.project.elements[0].surfaces[0]);
    const sym = load([{ type: 'lens', id: 'Y', name: 'Y', diameter: 25, surfaces: [{ R: 80 }, { R: -80 }], gaps: [5], materials: [{ glass: 'N-BK7' }] }])[0], plain = JSON.stringify(sym);
    FC.designInFilm({ el: sym, holder: sym.surfaces[0], label: 'Y, surface 1' }); const t2 = sym.surfaces[0].forCoat;
    load([JSON.parse(plain)]); assert.equal(FC.faceOf(t2), null);
    assert.equal(normElement({ type: 'mirror', forCoat: 'x<y' }).forCoat, undefined);
  } finally { globalThis.window.open = was; }
});
test('45 nm of gold on a mirror passes what its layers do, and reflects from behind; a protected metal is opaque (FJ-17)', () => {
  const thin = ST.normCoat({ mode: 'stack', design: 550, layers: [{ metal: 'Au', n: 1, d: 45 }] }), F = mirrorCoatAmps(thin, Math.cos(Math.PI / 3), 488, false), T = cabs2(F.ts);
  assert.ok(Math.abs(T - 0.0792) < 5e-4, String(T));        // (0.0792: a transfer matrix worked out apart from ours, n 1.127, k 1.838)
  assert.ok(!coatOpaque(thin, 488)); assert.ok(coatOpaque(protectedCoat('Ag'), 633));
  const bench = (angle, at) => load([{ type: 'source', id: 'S', name: 'S', x: -50, y: 0, angle: 0, wavelength: 420, gauss: true, w0: 0.5, rays: 1, power: 1, pol: 's' }, { type: 'mirror', id: 'M', name: 'M', x: 0, y: 0, angle, length: 25, coat: thin }, Object.assign({ type: 'detector', id: 'D', name: 'D', length: 20 }, at)]);
  const c = Math.SQRT1_2, from = back => mirrorCoatAmps(thin, c, 420, back), through = { x: 60, y: 0, angle: 180 }, up = { x: 0, y: 60, angle: -90 }, down = { x: 0, y: -60, angle: 90 };
  const read = (a, at) => detectorReading(bench(a, at)[2]).mw;
  for (const [a, back] of [[135, false], [-45, true]]) {
    const t = read(a, through), r = Math.max(read(a, up), read(a, down)), want = [cabs2(from(back).ts), cabs2(from(back).rs)];
    assert.ok(Math.abs(t - want[0]) < 0.02 * want[0] && Math.abs(r - want[1]) < 0.02 * want[1], a + ': ' + [t, r] + ' against ' + want);
  }
});
