// The catalogue and face comparisons run in .github/scripts/film-integration.test.mjs.
import '../../../shared/test/film.test.mjs';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import * as F from '../../../shared/core/film.js';
import * as CD from '../../../shared/core/coatdesign.js';
import { bandGrid, evenMean, filmMerit, readCoat, readMerit } from '../../../shared/core/film-band.js';
import { coatPreset, qwot, stackAmp } from '../../../shared/core/coatings.js';
const { stackR } = CD;

// (every limit there would be, given or suggested; and a coating with those suggested taken as its own)
const { allLimits, suggestedLimits, takeLimits } = await import('../../../shared/core/film-make.js'), limitsOf = (...a) => allLimits(...a).filter(r => r.used), own = f => { takeLimits(f.make, suggestedLimits(f, F.filmSpec(f), f.make)); return f; };

test('needle optimisation adds layers where they help, and material choice finds better materials', async () => {
  const O = await import('../../src/core/film-opt.js');
  const f = F.normFilm({ spec: { target: 'ar', lo: 400, hi: 800, design: 550 }, layers: coatPreset('vcoat', 550) });
  const a = await O.filmNeedle(f.layers, F.filmSpec(f));
  assert.ok(a.after < a.before / 3 && a.layers.length > 2, 'a V-coat over 400–800 nm: ' + a.before + ' to ' + a.after + ', ' + a.layers.length + ' layers');
  assert.ok(a.layers.every(L => L.d >= 1), 'no layer thinner than 1 nm');
  assert.ok(a.layers.every((L, i) => i === 0 || L.n !== a.layers[i - 1].n), 'no two neighbours of one material');
  assert.deepEqual(O.needleMaterials([{ n: 1.38, d: 1 }]), [1.38, 1.46, 2.1]);
  const g = F.normFilm({ spec: { target: 'ar', lo: 450, hi: 650, design: 550 }, layers: [{ n: 1.46, d: 94 }, { n: 1.46, d: 65 }, { n: 1.46, d: 84 }] });
  const b = await O.filmMaterials(g.layers, F.filmSpec(g));
  assert.ok(b.after < b.before / 10 && b.changed >= 1, 'three SiO2 layers: ' + b.before + ' to ' + b.after);
  const m = await O.filmNeedle([{ n: 1.46, d: 200 }, { n: 1, d: 150, metal: 'Ag' }], F.filmSpec(F.normFilm({ spec: { target: 'hr', lo: 600, hi: 700, design: 650 } })));
  assert.ok(m.layers.some(L => L.metal === 'Ag'), 'a metal layer stays');
});
test('the words for fringes and lines too narrow come up for none of the examples', async () => {
  const { FILM_EXAMPLES } = await import('../../src/io/files.js'); assert.ok(FILM_EXAMPLES.length > 5);
  for (const [slug] of FILM_EXAMPLES) { const f = F.normFilm(JSON.parse(readFileSync(new URL('../../../demos/' + slug + '.jekfilm', import.meta.url), 'utf8'))); assert.equal(F.thickFringes(f, F.filmSpec(f)), '', slug); }
});
test('the examples are what their descriptions say', async () => {
  const fs = await import('node:fs');
  const { FILM_EXAMPLES } = await import('../../src/io/files.js');
  const load = slug => F.normFilm(JSON.parse(fs.readFileSync(new URL('../../../demos/' + slug + '.jekfilm', import.meta.url), 'utf8')));
  const S = f => CD.coatSummary(f.layers, F.filmSpec(f)), pc = v => 100 * v;
  assert.deepEqual(FILM_EXAMPLES.map(e => e[0]), ['vcoat-1064', 'bbar-visible', 'hr-1064', 'longpass-600', 'splitter-45', 'protected-silver']);
  for (const [slug, name] of FILM_EXAMPLES) assert.equal(load(slug).name.replace(', s', ''), name.replace(', s', ''), slug);
  let s = S(load('vcoat-1064')); assert.ok(pc(s.worst) < 0.01 && load('vcoat-1064').layers.length === 2, 'V-coat');
  s = S(load('bbar-visible')); assert.ok(Math.abs(pc(s.mean) - 0.12) < 0.01 && Math.abs(pc(s.meanAt) - 0.20) < 0.01 && load('bbar-visible').layers.length === 5, 'BBAR ' + pc(s.mean) + ' ' + pc(s.meanAt));
  s = S(load('hr-1064')); assert.ok(Math.round(pc(s.mean) * 10) / 10 >= 99.8 && load('hr-1064').layers.length === 21, 'HR');
  const lp = load('longpass-600'), sp = F.filmSpec(lp), R = nm => pc(stackR(lp.layers, 1, sp.ns, 1, nm, 'avg'));
  for (const nm of [460, 500, 540]) assert.ok(R(nm) > 90, 'long-pass reflects ' + nm + ' nm: ' + R(nm));
  for (const nm of [650, 700, 740]) assert.ok(R(nm) < 10, 'long-pass passes ' + nm + ' nm: ' + R(nm));
  assert.equal(lp.layers.length, 17);
  const sp45 = load('splitter-45'), c = CD.coatCurve(sp45.layers, F.filmSpec(sp45), 40), d = CD.coatCurve(sp45.layers, F.filmSpec(sp45), 50);
  assert.ok([...c.R, ...d.R].every(v => v >= 0.45 && v <= 0.55), 'splitter: 45–55% at 40° and 50°');
  s = S(load('protected-silver')); assert.ok(Math.abs(pc(s.mean) - 98.9) < 0.05, 'protected silver ' + pc(s.mean));
});

test('the data export: the band, the angle and the layers as tables with units, written in every format', async () => {
  globalThis.document = undefined;
  const { dfWrite } = await import('../../../shared/core/datafiles.js');
  // filmDataSet reads the designer's coating: built here from the same parts, without the page
  const src = (await import('node:fs')).readFileSync(new URL('../../src/io/film-data.js', import.meta.url), 'utf8');
  assert.match(src, /name: 'band'/); assert.match(src, /name: 'angle'/); assert.match(src, /name: 'layers'/);
  const f = F.normFilm({ name: 'Protected silver', spec: { target: 'hr', design: 633, lo: 600, hi: 660 }, layers: F.filmPreset('agp', 633) });
  const s = F.filmSpec(f), c = CD.coatCurve(f.layers, s, 0, 21);
  const set = { meta: { title: f.name, tool: 'JEKfilm' }, items: [{ kind: 'table', name: 'band', cols: [{ name: 'wavelength', unit: 'nm', values: c.nms }, { name: 'R', unit: '%', values: c.R.map(v => 100 * v) }] },
    { kind: 'table', name: 'layers', cols: [{ name: 'material', unit: '', values: ['n 1.46', 'Ag'], type: 'str' }, { name: 'QWOT', unit: '', values: [2, NaN] }] }] };
  for (const fmt of ['csv', 'json', 'xlsx', 'npz', 'mat']) { const W = await dfWrite(set, fmt); assert.ok(W.bytes.length > 100, fmt); }
});
test('what a coater is sent: the coating and its substrate only; R and T limits with what the design gives; the drawing note', async () => {
  const fs = await import('node:fs');
  const M = await import('../../../shared/core/film-make.js');
  const load = slug => F.normFilm(JSON.parse(fs.readFileSync(new URL('../../../demos/' + slug + '.jekfilm', import.meta.url), 'utf8')));
  assert.deepEqual(Object.keys(M.normMake({ part: 'x', qty: 9, size: 25, surfaces: 2, durability: 'mil-675' })).sort(), ['durability', 'limits', 'splitTol', 'witness'], 'nothing of the part beyond its substrate');
  // an AR: R mean, R max and T mean; a dielectric stack passes all it does not reflect
  const ar = load('bbar-visible'), as = F.filmSpec(ar), rows = M.suggestedLimits(ar, as, ar.make); assert.equal(M.makeLimits(ar, as, ar.make).length, 0, 'none is its own');
  assert.deepEqual(rows.map(r => r.key), ['mean', 'max', 'tmean']);
  const Rm = rows[0].design, Tm = rows[2].design;
  assert.ok(Math.abs(Rm + Tm - 100) < 1e-6, 'R + T = 100 % with no absorption: ' + Rm + ' + ' + Tm);
  assert.ok(rows.every(r => r.ok && r.auto), 'the defaults are met by the design');
  assert.equal(rows[2].op, 'ge'); assert.ok(rows[2].value <= Tm);
  // one figure for one thing: the design's curve, Make it, and the tolerance run's nominal read the same wavelengths
  const CD = await import('../../../shared/core/coatdesign.js'), TL = await import('../../../shared/core/film-tol.js');
  const f0 = F.normFilm({ ...ar, spec: { ...ar.spec, theta: 0 } }), s0 = F.filmSpec(f0), c0 = F.filmCurves(f0).R0, m0 = evenMean(c0);
  const said = { make: limitsOf(f0, s0, f0.make)[0].design / 100, tolerance: TL.filmTolerance(f0.layers, s0, { runs: 10 }).mean.nominal };
  for (const [k, v] of Object.entries(said)) assert.ok(Math.abs(v - m0) < 1e-12, 'R mean, ' + k + ': ' + v + ' against the Design tab’s ' + m0);
  // a limit set by hand is kept, and one the design misses says so
  const hand = M.makeLimits(ar, as, M.normMake({ limits: { mean: 0.01 } }));
  assert.ok(hand[0].value === 0.01 && !hand[0].auto && !hand[0].ok);
  // a metal absorbs: R + T is under 100 %
  const ag = load('protected-silver'), gs = F.filmSpec(ag);
  assert.ok(M.surfaceT(ag.layers, gs, 1, gs.design) + stackR(ag.layers, gs.n0, gs.ns, 1, gs.design, gs.pol) < 0.999, 'silver absorbs');
  // an edge: R on the reflected side, R and T on the passed one
  const lp = load('longpass-600');
  assert.deepEqual(limitsOf(lp, F.filmSpec(lp), lp.make).map(r => r.key), ['refl', 'pass', 'tpass']);
  // the drawing note: a line a requirement, ρ(λ) or τ(λ), the band, the angles and the polarisation; then the durability
  assert.equal(M.drawingNote(ar, as, ar.make)[1], 'no limits ordered on ρ(λ) or τ(λ)'); const note = M.drawingNote(own(ar), as, ar.make);
  assert.equal(note.length, 1 + rows.length + 1);
  assert.ok(!/ISO 9211/.test(note.join()), 'the durability is MIL-C-48497A: ISO 9211 is not named beside it');
  assert.match(note[1], new RegExp('^mean ρ\\(λ\\) ≤ ' + rows[0].value + ' %, ' + as.lo + ' nm ≤ λ ≤ ' + as.hi + ' nm, AOI '));
  assert.match(note[3], /^mean τ\(λ\) ≥ /);
  assert.match(note[note.length - 1], /^Durability: MIL-C-48497A \(moderate abrasion, adhesion, humidity\)$/);
});
test('the field in the stack: |E|² at the outer surface is that of the wave in and the wave back, in the substrate |t|² times its admittance ratio, the interfaces where the layers meet', async () => {
  const { stackField } = await import('../../src/core/film-field.js');
  const L = [{ n: 2.1, d: 120 }, { n: 1.46, d: 180 }, { n: 2.1, d: 60 }], ns = 1.52;
  for (const [ci, pol] of [[1, 's'], [Math.cos(0.6), 's'], [Math.cos(0.6), 'p']]) {
    const F = stackField(L, 1, ns, ci, 633, pol), r = stackAmp(L, 1, ns, ci, 633, pol);
    // (r is of the field along the surface: for p the part across it, just outside, goes as 1 − r)
    const along = (1 + r[0]) ** 2 + r[1] ** 2, front = pol === 's' ? along : ci * ci * along + (1 - ci * ci) * ((1 - r[0]) ** 2 + r[1] ** 2);
    assert.ok(Math.abs(F.E2[0] - front) < 1e-9, pol + ' front ' + F.E2[0] + ' vs ' + front);
    assert.deepEqual(F.bounds, [0, 120, 300, 360]);
    assert.ok(F.z.every((z, i) => !i || z >= F.z[i - 1]), 'depth runs inwards');
  }
  // square on, no absorption: the power into the substrate, ns |E|², is what is not reflected
  const F0 = stackField(L, 1, ns, 1, 633, 's'), r0 = stackAmp(L, 1, ns, 1, 633, 's');
  assert.ok(Math.abs(ns * F0.E2[F0.E2.length - 1] - (1 - (r0[0] ** 2 + r0[1] ** 2))) < 1e-9);
  // a quarter-wave HR: the field falls off into the stack, its peak at the outer surface's side
  const hr = [];
  for (let k = 0; k < 8; k++) hr.push({ n: 2.1, d: qwot(2.1, 1064) }, { n: 1.46, d: qwot(1.46, 1064) });
  const H = stackField(hr, 1, 1.45, 1, 1064, 's');
  assert.ok(H.E2[H.E2.length - 1] < 0.01, 'next to nothing reaches the substrate');
});
test('p at an angle: |E|² is the whole of it, with the part across the surface, so that what a layer takes in is the sum of n k |E|² 4π/λ over it; it jumps at a boundary as the index squared (FB-109)', async () => {
  const { stackField } = await import('../../src/core/film-field.js'), { layerK, layerN } = await import('../../../shared/core/coatings.js'), { surfaceT } = await import('../../../shared/core/film-make.js');
  const stacks = [[{ n: 1.46, d: 188 }, { n: 1, d: 60, metal: 'Ag' }], [{ n: 1, d: 25, metal: 'Ag' }], [{ n: 2.1, d: 80 }, { n: 1, d: 12, metal: 'Al' }, { n: 1.38, d: 150 }], [{ n: 2.9, d: 50, mat: 'TiO2' }, { n: 1.5, d: 90, mat: 'SiO2' }]];
  for (const L of stacks) for (const deg of [30, 60]) for (const pol of ['s', 'p']) {
    const nm = L[0].mat ? 330 : 633, ci = Math.cos(deg * Math.PI / 180), F = stackField(L, 1, 1.52, ci, nm, pol, 400), r = stackAmp(L, 1, 1.52, ci, nm, pol); let took = 0;
    L.forEach((x, j) => { let s = 0; for (let i = 0; i <= 400; i++) s += (i === 0 || i === 400 ? 1 : i % 2 ? 4 : 2) * F.E2[F.at[j] + i]; took += s * x.d / 1200 * layerN(x, nm) * layerK(x, nm) * 4 * Math.PI / nm / ci; });
    const lost = 1 - r[0] ** 2 - r[1] ** 2 - surfaceT(L, { n0: 1, ns: 1.52 }, ci, nm, pol);
    assert.ok(lost > 0.005 && Math.abs(took - lost) < 1e-6, pol + ' ' + deg + ': ' + took + ', lost ' + lost);
    if (pol === 's') assert.ok(F.sides.every(([a, b]) => Math.abs(a - b) < 1e-12), 's has one value at a boundary');
  }
  // on glass alone, at Brewster's angle nothing is sent back: the whole of the wave, 1, on the outside; inside its own strength
  const nb = 1.5, B = Math.atan(nb), G = stackField([{ n: nb, d: 100 }], 1, nb, Math.cos(B), 500, 'p');
  assert.ok(Math.abs(G.sides[0][0] - 1) < 1e-12 && Math.abs(G.sides[0][1] - 1 / nb ** 2) < 1e-12 && Math.abs(G.sides[1][0] - G.sides[1][1]) < 1e-12, JSON.stringify(G.sides));
  // the 1064 nm mirror at 45 degrees: 1.06 at the most in its layers (2.11 was the part along the surface, over that of the wave in)
  const fs = await import('node:fs'), hr = F.normFilm(JSON.parse(fs.readFileSync(new URL('../../../demos/hr-1064.jekfilm', import.meta.url), 'utf8'))), s = F.filmSpec(hr), H = stackField(hr.layers, 1, s.ns, Math.cos(Math.PI / 4), 1064, 'p');
  assert.ok(Math.abs(Math.max(...H.E2.slice(H.at[0])) - 1.056) < 1e-3 && Math.abs(H.sides[0][0] - 1.858) < 1e-3);
});
test('the yield: the tolerance runs counted against the Make it limits, each alone and all at once', async () => {
  const fs = await import('node:fs');
  const M = await import('../../../shared/core/film-make.js'), T = await import('../../../shared/core/film-tol.js');
  const f = own(F.normFilm(JSON.parse(fs.readFileSync(new URL('../../../demos/bbar-visible.jekfilm', import.meta.url), 'utf8')))), s = F.filmSpec(f);
  const res = T.filmTolerance(f.layers, s, { kind: 'rel', sigma: 2, runs: 60, seed: 3 });
  assert.equal(res.stacks.length, 60);
  const Y = M.filmYield(res.stacks, f, s, f.make), lims = M.makeLimits(f, s, f.make);
  assert.equal(Y.runs, 60);
  assert.deepEqual(Y.rows.map(r => [r.key, r.value]), lims.map(r => [r.key, r.value]), 'the limits judged are the coating’s own');
  // counted by hand: each run against each limit, held at its value
  let all = 0; const each = lims.map(() => 0);
  for (const L of res.stacks) {
    const got = M.makeLimits({ ...f, layers: L }, s, { limits: Object.fromEntries(lims.map(r => [r.key, r.value])) });
    got.forEach((g, i) => { if (g.ok) each[i]++; });
    if (got.every(g => g.ok)) all++;
  }
  assert.equal(Y.pass, all); assert.deepEqual(Y.rows.map(r => r.pass), each);
  assert.ok(Y.pass <= Math.min(...each), 'all at once is no more than the hardest alone');
  // no error: every run is the design, which meets its own default limits
  const none = M.filmYield(T.filmTolerance(f.layers, s, { sigma: 0, runs: 10 }).stacks, f, s, f.make);
  assert.equal(none.pass, 10);
  // a limit tighter than the design: no run meets it
  const tight = M.filmYield(res.stacks, f, s, M.normMake({ limits: { mean: 0.001 } }));
  assert.equal(tight.pass, 0);
});
test('every example meets the limits given or suggested for it, so its coating specification sends no limit the design misses', async () => {
  const fs = await import('node:fs');
  const M = await import('../../../shared/core/film-make.js');
  const { FILM_EXAMPLES } = await import('../../src/io/files.js');
  for (const [slug] of FILM_EXAMPLES) {
    const f = F.normFilm(JSON.parse(fs.readFileSync(new URL('../../../demos/' + slug + '.jekfilm', import.meta.url), 'utf8')));
    const miss = limitsOf(f, F.filmSpec(f), f.make).filter(r => !r.ok);
    assert.deepEqual(miss.map(r => r.label), [], slug + ' misses ' + miss.map(r => r.label + ' ' + r.design.toFixed(2) + ' vs ' + r.value).join(', '));
  }
});
test('what the substrate takes in 10 mm, by its maker’s transmission table; none held past it, or for a crystal', () => {
  // Ohara's S-LAH64: 0.972 in 10 mm at 400 nm; Schott's N-BK7: 0.992 in 25 mm
  assert.ok(Math.abs(F.subAbsorbed({ glass: 'S-LAH64' }, 400) - 0.028) < 1e-6);
  assert.ok(Math.abs(F.subAbsorbed({ glass: 'N-BK7' }, 400) - (1 - 0.992 ** 0.4)) < 1e-9);
  assert.equal(F.subAbsorbed({ glass: 'N-BK7' }, 3000), null);
  assert.equal(F.subAbsorbed({ glass: 'CaF2' }, 550), null);
  assert.equal(F.subAbsorbed({ n: 1.5 }, 550), null);
  assert.deepEqual(F.subTransRange({ glass: 'N-BK7' }), [300, 2500]);
});
test('a substrate from the makers’ catalogues: kept by name, its index the catalogue’s, a band outside its formula’s range said', () => {
  const f = F.normFilm({ spec: { sub: { glass: 'J-LASF016' }, lo: 450, hi: 650 } });
  assert.deepEqual(f.spec.sub, { glass: 'J-LASF016' }, 'a Hikari glass is kept');
  assert.ok(Math.abs(F.subIndex({ glass: 'S-LAH64' }, 587.5618) - 1.788) < 1e-3, 'an Ohara glass');
  assert.equal(F.subOutOfRange(f.spec.sub, 450, 650), null, 'the visible is inside its range');
  const r = F.subOutOfRange(f.spec.sub, 450, 3000);
  assert.ok(r && r[1] < 3000, 'a band to 3000 nm runs past it: ' + r);
  assert.deepEqual(F.subOutOfRange({ glass: 'N-BK7' }, 450, 3000), [300, 2500], 'a glass of the list has its catalogue range too');
  assert.equal(F.subOutOfRange({ glass: 'CaF2' }, 450, 3000), null, 'a crystal has none to flag');
  assert.deepEqual(F.normFilm({ spec: { sub: { glass: 'Unobtainium' } } }).spec.sub, { glass: 'N-BK7' }, 'a name not known falls back as before');
});
test('a default limit is written with its own decimals, between 0 and 100, and the design meets it', async () => {
  const { normMake } = await import('../../../shared/core/film-make.js');
  const check = (spec, layers, make, said) => {
    const f = F.normFilm({ spec, layers });
    for (const r of limitsOf(f, F.filmSpec(f), normMake(make))) {
      assert.ok(r.value >= 0 && r.value <= 100, said + ' ' + r.label + ': ' + r.value);
      assert.ok(String(r.value).replace(/e.*$/, '').replace(/^0?\.?0*|\./g, '').length <= 4, said + ' ' + r.label + ' is written ' + r.value);
      // (a splitter's limits are the reflectance asked ± its tolerance, and its T min what they leave: met when they are)
      if (spec.target !== 'split' || r.key === 'tmin' && limitsOf(f, F.filmSpec(f), normMake(make))[1].ok) assert.ok(r.ok, said + ' ' + r.label + ': ' + r.design + ' against ' + r.value);
    }
  };
  for (let d = 1; d <= 400; d++) check({ target: 'ar', lo: 500, hi: 600 }, [{ n: 1.38, d }], {}, 'AR, ' + d + ' nm');
  for (const target of ['hr', 'edge', 'split']) for (let d = 1; d <= 150; d++) check({ target, lo: 500, hi: 600, R: 33.3 }, [{ n: 2.1, d }, { n: 1.38, d: 90 }], { splitTol: 3.1 }, target + ', ' + d + ' nm');
  // over all of it and under nothing: silver judged as an AR, a splitter of 1 and of 99 %, a mirror that reflects next to nothing
  check({ target: 'ar' }, [{ n: 1, metal: 'Ag', d: 150 }], {}, 'silver');
  check({ target: 'split', R: 1 }, [{ n: 1.38, d: 100 }], {}, 'R 1 %'); check({ target: 'split', R: 99 }, [{ n: 1.38, d: 100 }], {}, 'R 99 %');
  check({ target: 'hr', sub: { n: 1.01 } }, [], {}, 'a mirror of nothing');
  // (the V-coat example's in Node, a bare N-BK7's in Chromium)
  const f = F.normFilm(JSON.parse(readFileSync(new URL('./fixed/examples.json', import.meta.url), 'utf8'))['vcoat-1064']);
  assert.equal(limitsOf(f, F.filmSpec(f), f.make)[0].value, 0.0025);
  // a limit kept as nothing is no limit
  assert.deepEqual(normMake({ limits: { mean: null, max: '', tmean: 0 } }).limits, { tmean: 0 });
});
test('the tolerance table: the figures the target is judged by, each with the value nine runs in ten do as well as or better than', async () => {
  const fs = await import('node:fs');
  const { filmTolerance, nineInTen } = await import('../../../shared/core/film-tol.js');
  const load = slug => F.normFilm(JSON.parse(fs.readFileSync(new URL('../../../demos/' + slug + '.jekfilm', import.meta.url), 'utf8')));
  // the splitter's, judged from 40 to 50 degrees: the largest and the smallest of all of them, not of 40 alone (FB-119)
  { const f = load('splitter-45'), s = F.filmSpec(f), T = filmTolerance(f.layers, s, { sigma: 0, runs: 10 }), all = [], first = []; for (let d = 40; d <= 50; d++) for (let nm = s.lo; nm <= s.hi; nm++) { const R = stackR(f.layers, s.n0, s.nsAt(nm), Math.cos(d * Math.PI / 180), nm, s.pol); all.push(R); if (d === 40) first.push(R); }
    for (const [key, best] of [['min', Math.min], ['max', Math.max]]) { const r = T.rows.find(q => q.key === key); assert.ok(Math.abs(r.nine - best(...all)) < 1e-4 && r.nine === r.nominal, key); } assert.ok(Math.max(...all) - Math.max(...first) > 0.03, 'the two differ'); }
  const want = { 'vcoat-1064': ['merit le', 'mean le', 'max le'], 'hr-1064': ['merit le', 'mean ge', 'min ge'], 'splitter-45': ['merit le', 'min ge', 'max le', 'tmin ge'], 'longpass-600': ['merit le', 'refl ge', 'pass le'] };
  for (const [slug, rows] of Object.entries(want)) {
    const f = load(slug), s = F.filmSpec(f), runs = 170, T = filmTolerance(f.layers, s, { sigma: 3, runs });
    assert.deepEqual(T.rows.map(r => r.key + ' ' + r.op), rows, slug);
    // each run's figure worked out again here from its own stack, and counted
    const fig = (L, key) => {
      // (over the angles judged, as Make it takes it: held below to R looked at over them)
      if (s.theta > s.theta0 && key !== 'merit') return limitsOf({ ...f, layers: L }, s, {}).find(r => r.key === key).design / 100;
      const c = CD.coatCurve(L, s, s.theta0), at = (keep, end) => [...c.R.filter((r, i) => keep(c.nms[i])), stackR(L, s.n0, s.nsAt(end), 1, end, s.pol)];   // (a side to its very end)
      if (key === 'merit') return readMerit(readCoat(L, s, bandGrid(f.layers, s)));                    // (read where the design is, as a run's is)
      return key === 'mean' ? evenMean(c.R) : key === 'max' ? Math.max(...c.R) : key === 'min' ? Math.min(...c.R)
        : key === 'refl' ? Math.min(...at(nm => nm < 588, 588)) : Math.max(...at(nm => nm > 612, 612));
    };
    for (const r of T.rows) {
      const v = T.stacks.map(L => fig(L, r.key)), good = x => v.filter(y => (r.op === 'le' ? y <= x + 1e-14 : y >= x - 1e-14)).length;         // (the run that is the figure is worked out here another way: rounding)
      const better = v.filter(y => (r.op === 'le' ? y < r.nine - 1e-14 : y > r.nine + 1e-14)).length;
      assert.ok(good(r.nine) >= 0.9 * runs && better < 0.9 * runs, slug + ' ' + r.label + ': ' + good(r.nine) + ' of ' + runs + ' do as well as ' + r.nine);
      assert.ok(r.op === 'le' ? r.nine >= r.median : r.nine <= r.median, slug + ' ' + r.label + ': the middle run is on the better side of it');
      if (r.key !== 'merit') assert.ok(Math.abs(r.nominal - fig(f.layers, r.key)) < 1e-14, slug + ' ' + r.label);
    }
  }
  // an edge outside the band has the one side it has; nine in ten counted whole at any number of runs
  const lp = load('longpass-600');
  assert.deepEqual(filmTolerance(lp.layers, F.filmSpec(F.normFilm({ ...lp, spec: { ...lp.spec, lo: 650, hi: 750 } })), { runs: 10 }).rows.map(r => r.key), ['merit', 'pass']);
  for (let n = 1; n <= 60; n++) for (const op of ['le', 'ge']) { const v = Array.from({ length: n }, (_, i) => (i * 7) % 61), x = nineInTen(v, op); assert.ok(v.filter(y => (op === 'le' ? y <= x : y >= x)).length >= 0.9 * n, n + ' ' + op); }
});
test('a figure beside its limit never reads better than it is', async () => {
  const { limText, nearText, roundWorse } = await import('../../../shared/core/film-make.js');
  assert.equal(limText(99.9974, 'ge'), '99.997'); assert.equal(limText(99.99996, 'ge'), '99.999', 'not 100.000');
  assert.equal(limText(0.20004, 'le'), '0.201', 'over a limit of 0.2, and says so'); assert.equal(limText(0.007741, 'le'), '0.00775'); assert.equal(limText(0.0099999, 'le'), '0.010');
  assert.equal(limText(100, 'ge'), '100.000'); assert.equal(limText(100 - 1e-13, 'ge'), '100.000', 'rounding noise is nothing'); assert.equal(limText(0, 'le'), '0.000'); assert.equal(limText(NaN, 'le'), '—');
  for (let i = 0; i < 4000; i++) {
    const v = 100 * Math.pow((i * 0.6180339887) % 1, 6), le = roundWorse(v, 'le'), ge = roundWorse(v, 'ge');
    assert.ok(le >= v - 1e-8 && ge <= v + 1e-8 && +limText(v, 'le') === le && +F.dsFix(le, 3).replace(/×10⁻⁶/, 'e-6').replace(/×10⁻⁵/, 'e-5').replace(/×10⁻⁴/, 'e-4').replace(/×10⁻³/, 'e-3') === le || v < 1e-6, v + ': ' + le + ' ' + ge + ' ' + F.dsFix(le, 3));
  }
  // beside its limit: never on the wrong side of it, met or missed, however near
  assert.equal(limText(99.99999996, 'ge', 99.9995), '99.9999'); assert.equal(limText(99.99949, 'ge', 99.9995), '99.999'); assert.equal(limText(100 - 1e-10, 'ge', 100), '100.000'); assert.equal(limText(0.0024961, 'le', 0.0024963), '0.0024961');
  assert.equal(nearText(5.6004, 'le', 5.6), '5.6004', 'a miss does not read 5.600'); assert.equal(nearText(5.5996, 'le', 5.6), '5.600'); assert.equal(nearText(99.99996, 'ge', 99.99997), '99.99996');
  for (let i = 0; i < 6000; i++) {
    const u = (i * 0.6180339887) % 1, limit = i % 3 ? +(100 - Math.pow(u, 5)).toPrecision(12) : +(0.001 + Math.pow(u, 5)).toPrecision(8), v = Math.min(100, Math.max(0, limit + (i % 2 ? 1 : -1) * Math.pow(10, -1 - 8 * ((i * 0.7548776662) % 1))));
    for (const op of ['le', 'ge']) for (const f of [limText, nearText]) { const t = +f(v, op, limit), met = op === 'le' ? v <= limit + 1e-9 : v >= limit - 1e-9; assert.equal(op === 'le' ? t <= limit : t >= limit, met, v + ' ' + op + ' ' + limit + ' reads ' + t); assert.ok(Math.abs(t - v) <= Math.max(1.1e-3, 1e-2 * v)); }
  }
  // through the pages: the 1064 nm V-coat passes 99.997% on average, and the specification does not say 100
  const { filmSpecRecs } = await import('../../../shared/io/film-pages.js');
  class Page { constructor() { this.t = []; } fillText(t) { this.t.push(t); } moveTo() {} lineTo() {} setLineDash() {} fillRect() {} beginPath() {} stroke() {} }
  const f = F.normFilm(JSON.parse((await import('node:fs')).readFileSync(new URL('../../../demos/vcoat-1064.jekfilm', import.meta.url), 'utf8'))), T = limitsOf(f, F.filmSpec(f), f.make).find(r => r.key === 'tmean').design;
  // (for information, and beside a limit)
  for (const [g, at] of [[F.normFilm(JSON.parse(F.filmText(f))), 2], [own(f), 3]]) { const t = filmSpecRecs(Page, g, {})[0].t, said = t[t.indexOf('T mean (%)') + at];
    assert.ok(T < 100 && +said <= T && +said > T - 0.001, T + ' is printed ' + said); }
});
test('the three-layer broadband preset is a quarter, a half and a quarter wave: 0.094% mean and 0.270% at most on N-BK7 over 450 to 650 nm', () => {
  const f = F.normFilm({ spec: { lo: 450, hi: 650, design: 550 }, layers: F.filmPreset('bb3', 550) }), s = CD.coatSummary(f.layers, F.filmSpec(f));
  assert.deepEqual(f.layers.map(L => +(L.d / qwot(L.n, 550)).toFixed(6)), [1, 2, 1]);
  assert.ok(Math.abs(100 * s.mean - 0.094) < 0.001 && Math.abs(100 * s.worst - 0.270) < 0.001, 'R mean ' + 100 * s.mean + ', max ' + 100 * s.worst);
  const one = CD.coatSummary(F.newFilm().layers, F.filmSpec(F.newFilm())); assert.ok(s.mean < one.mean / 10 && s.worst < one.worst / 5, 'and does better than one layer of MgF2');
});
test('with no error the tolerance table’s nominal, median and nine in ten are one figure in every row, the merit the Design tab’s', async () => {
  const fs = await import('node:fs'), { filmTolerance } = await import('../../../shared/core/film-tol.js');
  for (const slug of ['vcoat-1064', 'bbar-visible', 'hr-1064', 'longpass-600', 'splitter-45', 'protected-silver']) {
    const f = F.normFilm(JSON.parse(fs.readFileSync(new URL('../../../demos/' + slug + '.jekfilm', import.meta.url), 'utf8'))), s = F.filmSpec(f);
    for (const r of filmTolerance(f.layers, s, { sigma: 0, runs: 10 }).rows) {
      assert.ok(r.median === r.nominal && r.nine === r.nominal, slug + ' ' + r.label + ': ' + [r.nominal, r.median, r.nine]);
      if (r.key === 'merit') assert.equal(r.nominal, filmMerit(f.layers, s), slug);
    }
  }
});
test('axis marks: none written twice, and each reads as itself, in the infrared, on a narrow band and near nothing', async () => {
  const { niceTicks, tickTexts } = await import('../../src/ui/plot.js');
  assert.deepEqual(tickTexts(niceTicks(9000, 12000, 6)), ['9000', '9500', '10000', '10500', '11000', '11500', '12000']);
  for (const [a, b] of [[9000, 12000], [10000, 10600], [10590, 10610], [19999.9, 20000], [1064, 1064.0001], [100, 20000], [0, 89], [0, 2.5e6], [1e6, 1.002e6], [0, 0.003], [0, 1e-7], [450, 650], [550, 550]]) for (const n of [4, 6]) {
    const ts = niceTicks(a, b, n), said = tickTexts(ts), step = ts.length > 1 ? ts[1] - ts[0] : 1;
    assert.equal(new Set(said).size, ts.length, a + ' to ' + b + ': ' + said);
    ts.forEach((t, i) => assert.ok(Math.abs(+said[i] - t) <= 1e-6 * step + 1e-9 * Math.abs(t), t + ' is written ' + said[i]));
  }
});
test('a splitter’s limits agree: T min is what its limit on R max and the stack’s absorption leave', async () => {
  const of = (spec, layers, make) => { const f = F.normFilm({ spec: { target: 'split', sub: { glass: 'N-BK7' }, lo: 522, hi: 542, design: 532, angles: 'band', theta0: 45, theta: 45, pol: 's', ...spec }, layers, make }); return Object.fromEntries(limitsOf(f, F.filmSpec(f), f.make).map(r => [r.key, r])); };
  const three = [{ n: 2.1, d: 67.26 }, { n: 1.46, d: 104.13 }, { n: 2.1, d: 21.73 }];
  let r = of({}, three, { splitTol: 5 }); assert.deepEqual([r.min.value, r.max.value, r.tmin.value], [45, 55, 45]); assert.ok(r.tmin.ok && r.max.ok);
  r = of({}, three, { splitTol: 5, limits: { max: 60 } }); assert.equal(r.tmin.value, 40, 'a limit on R set by hand is followed'); assert.ok(r.tmin.auto);
  r = of({}, three, { splitTol: 5, limits: { tmin: 30 } }); assert.equal(r.tmin.value, 30, 'and one on T set by hand kept');
  r = of({ R: 33.3 }, three, { splitTol: 3.1 }); assert.equal(r.tmin.value, 63.6);
  // any design: with nothing absorbed T misses exactly when R does; a metal's share is left out of it, and a design that meets R meets T
  let met = 0, missed = 0;
  for (let d = 1; d < 60; d++) {
    r = of({ R: 20 }, [{ n: 2.1, d: 2 * d }], { splitTol: 5 }); assert.equal(r.tmin.ok, r.max.ok, d + ' nm'); if (r.max.ok) met++; else missed++;
    r = of({}, [{ n: 1, metal: 'Ag', d }, { n: 1.46, d: 60 }], { splitTol: 12 }); if (r.max.ok) assert.ok(r.tmin.ok, 'silver, ' + d + ' nm'); assert.ok(r.max.value + r.tmin.value < 100);
  }
  assert.ok(met > 5 && missed > 5, met + ' ' + missed);
});
test('a mirror a hair from 100% reads as meeting the limit it meets on the pages: its limits, its run', async () => {
  const { filmSpecRecs } = await import('../../../shared/io/film-pages.js'), { filmTolerance } = await import('../../../shared/core/film-tol.js');
  class Page { constructor() { this.t = []; } fillText(t) { this.t.push(t); } moveTo() {} lineTo() {} setLineDash() {} fillRect() {} beginPath() {} stroke() {} }
  const f = F.normFilm({ spec: { target: 'hr', lo: 1060, hi: 1068, design: 1064 }, layers: Array.from({ length: 61 }, (_, i) => ({ n: i % 2 ? 1.46 : 2.1, d: qwot(i % 2 ? 1.46 : 2.1, 1064) })), make: { limits: { min: 99.9995 } } }), s = F.filmSpec(f);
  const [a, b] = filmSpecRecs(Page, f, { tol: filmTolerance(f.layers, s, { sigma: 0.1, runs: 10 }) }).map(p => p.t), at = a.indexOf('R min (%)');
  assert.ok(a[at + 2] === '≥ 99.9995' && +a[at + 3] >= 99.9995 && a[at + 4] === 'met', a.slice(at, at + 5).join(' | '));
  const all = [...b, ...filmSpecRecs(Page, f, { tol: filmTolerance(f.layers, s, { sigma: 0.1, runs: 10 }) }).slice(2).flatMap(p => p.t)], r = all.indexOf('R min (%)');
  assert.ok(all.slice(r + 1, r + 4).every(t => +t >= 99.9995), all.slice(r, r + 4).join(' | '));
});
test('a limit kept in a file with rounding noise is read clean, on the page, in the note and saved again', async () => {
  const { drawingNote, normMake } = await import('../../../shared/core/film-make.js');
  assert.deepEqual(normMake({ limits: { mean: 5.6000000000000005, max: 0.0024999999999999996, tmean: 99.4 }, splitTol: 3.1000000000000005 }), { durability: 'mil-48497', witness: true, splitTol: 3.1, limits: { mean: 5.6, max: 0.0025, tmean: 99.4 } });
  const f = F.normFilm({ make: { limits: { mean: 5.6000000000000005 } } }); assert.match(drawingNote(f, F.filmSpec(f), f.make)[1], /≤ 5\.6 %/); assert.ok(!/00000/.test(F.filmText(f)));
});
test('an edge’s limits are judged to the ends of the wavelengths they name, in Make it, the yield, the tolerance table and the note', async () => {
  const fs = await import('node:fs'), { drawingNote, filmYield } = await import('../../../shared/core/film-make.js'), { filmTolerance } = await import('../../../shared/core/film-tol.js');
  const lp = F.normFilm(JSON.parse(fs.readFileSync(new URL('./fixed/examples.json', import.meta.url), 'utf8'))['longpass-600']);
  assert.ok(Math.abs(limitsOf(lp, F.filmSpec(lp), lp.make)[0].design - 70.70) < 0.01, 'the example’s R min over 450–588 nm');
  // [edge, theta, band]: a side's ends on a point of the band, between two, on a part of a nanometre, and cut by the band
  for (const [edge, theta, lo, hi] of [[600, 0, 450, 750], [603, 0, 450, 750], [675, 30, 450, 750], [611.13, 0, 500, 700], [600, 0, 450, 600], [600, 0, 600, 750]]) for (const passBelow of [false, true]) {
    const f = F.normFilm({ ...lp, spec: { ...lp.spec, edge, theta, lo, hi, passBelow } }), s = F.filmSpec(own(f)), rows = limitsOf(f, s, f.make), said = JSON.stringify(f.spec);
    assert.ok(rows.length > 0, said);
    for (const r of rows) {
      const [a, b] = /^([\d.]+)–([\d.]+) nm$/.exec(r.where).slice(1).map(Number); assert.deepEqual(r.on, [a, b], said);
      assert.ok(b <= 0.98 * edge + 1e-9 && b > 0.98 * edge - 0.11 || b === hi, said + ' ' + r.where); assert.ok(a >= 1.02 * edge - 1e-9 && a < 1.02 * edge + 0.11 || a === lo, said + ' ' + r.where);
      if (r.q !== 'R') continue;
      const at = nm => { let w = r.op === 'ge' ? 101 : -1; for (const d of theta ? [0, 7.5, 15, 22.5, 30] : [0]) { const R = 100 * stackR(f.layers, s.n0, s.nsAt(nm), Math.cos(d * Math.PI / 180), nm, s.pol); w = r.op === 'ge' ? Math.min(w, R) : Math.max(w, R); } return w; };
      for (const nm of [a, b]) assert.ok(r.op === 'ge' ? r.design <= at(nm) + 1e-12 : r.design >= at(nm) - 1e-12, said + ' ' + r.label + ' ' + r.design + ' leaves out ' + at(nm) + ' at ' + nm + ' nm');
    }
    const T = filmTolerance(f.layers, s, { sigma: 0, runs: 10 }), Y = filmYield(T.stacks, f, s, f.make), same = (a, b) => Math.abs(a - b) < 1e-9;
    assert.ok(Y.rows.every((r, i) => same(r.p10, rows[i].design)), said + ': the yield');
    if (!theta) for (const r of T.rows.slice(1)) assert.ok(same(100 * r.nine, rows.find(q => q.key === r.key).design), said + ': the tolerance table, ' + r.label);
    assert.ok(rows.every((r, i) => drawingNote(f, s, f.make)[i + 1].includes(r.on[0] + ' nm ≤ λ ≤ ' + r.on[1] + ' nm')), said);
  }
});
test('the needle and the choice of materials tell the merit the page shows, before, after and on the way', async () => {
  const { materialSteps, needleSteps } = await import('../../src/core/film-opt.js');
  for (const spec of [{ lo: 400, hi: 800, theta: 40 }, { target: 'edge', edge: 560, lo: 450, hi: 700 }, { target: 'split', lo: 500, hi: 600 }]) for (const search of [needleSteps, materialSteps]) {
    const f = F.normFilm({ spec, layers: [{ n: 1.38, d: 60 }, { n: 2.1, d: 130 }, { n: 1.46, d: 80 }] }), s = F.filmSpec(f), steps = search(f.layers, s), told = new Set();
    let q; while (!(q = steps.next()).done) told.add(q.value.merit);
    assert.equal(q.value.before, filmMerit(f.layers, s)); assert.equal(q.value.after, filmMerit(q.value.layers, s)); assert.ok(told.has(q.value.before) && [...told].every(m => m > 0), 'before, on the way');
    const way = [...told, q.value.after]; assert.ok(way.every((m, i) => !i || m <= way[i - 1]), 'a step kept, or the thicknesses settled at the end, is never worse by the page’s own merit: ' + way);
    assert.ok(q.value.after < q.value.before);
  }
});
test('a search never ends worse than it began, nor keeps a step that is worse, by the merit the page shows (FB-96)', async () => {
  // bands so wide that the few points a search goes by miss what the page reads: these ended 1.6% and 1.2% over a step before
  const { materialSteps, needleSteps } = await import('../../src/core/film-opt.js');
  for (const [search, spec, d] of [[needleSteps, { lo: 300, hi: 2000 }, 300], [materialSteps, { target: 'hr', lo: 400, hi: 1100 }, 1500]]) {
    const f = F.normFilm({ spec, layers: [{ n: 2.1, d }, { n: 1.46, d: d + 37 }] }), s = F.filmSpec(f), steps = search(f.layers, s), way = [filmMerit(f.layers, s)];
    let q; while (!(q = steps.next()).done) way.push(q.value.merit); way.push(q.value.after);
    assert.ok(way.every((m, i) => !i || m <= way[i - 1]), [...new Set(way)].join()); assert.equal(q.value.after, filmMerit(q.value.layers, s));
  }
});
test('Choose materials counts the layers that are of another material, not its changes on the way', async () => {
  const { filmMaterials } = await import('../../src/core/film-opt.js');
  for (const ns of [[1.38, 2.1], [2.1, 1.38, 2.1]]) {
    const f = F.normFilm({ layers: ns.map((n, i) => ({ n, d: 80 + 13 * i })) }), o = filmMaterials(f.layers, F.filmSpec(f)), other = o.layers.filter((L, i) => L.n !== ns[i]).length;
    assert.ok(other > 0 && o.changed === other, o.changed + ' said, ' + other + ' of ' + ns.length);
  }
});
test('the exports name each layer’s material and the medium the light comes from, and give the file format’s version as the format’s', async () => {
  const { filmDataSet } = await import('../../src/io/film-data.js'), { filmCsv } = await import('../../src/io/files.js'), { dfWrite } = await import('../../../shared/core/datafiles.js');
  const f = F.normFilm({ name: 'Mixed', spec: { n0: 1.333333, sub: { glass: 'Fused silica' } }, layers: [{ n: 1.46, d: 90 }, { n: 2.1, d: 60 }, { n: 1.52, d: 70 }, { n: 1, d: 100, metal: 'Al' }] }), names = ['SiO2', 'Ta2O5', 'index of my own, n = 1.52', 'Aluminium (Al)'];
  const set = filmDataSet(f), col = set.items.find(i => i.name === 'layers').cols.find(c => c.name === 'material'); assert.deepEqual(col.values, names);
  assert.equal(set.meta.incident_medium, 'a medium of n = 1.333333, not air'); assert.equal(set.meta.incident_n, 1.333333); assert.equal(filmDataSet(F.newFilm()).meta.incident_medium, 'air');
  assert.ok(!('version' in set.meta) && set.meta.format_version === 1);
  for (const fmt of ['csv', 'json', 'xlsx', 'npz', 'mat']) assert.ok((await dfWrite(set, fmt)).bytes.length > 100, fmt);
  const js = new TextDecoder().decode((await dfWrite(set, 'json')).bytes); for (const n of names) assert.ok(js.includes(n), n); assert.ok(js.includes('not air') && !/"version"/.test(js));
  const csv = filmCsv(f).split('\r\n'); assert.ok(csv.includes('incident medium,"a medium of n = 1.333333, not air"') && csv.includes('substrate,Fused silica') && csv.includes('layer 2,Ta2O5,60 nm') && csv.includes('layer 4,Aluminium (Al),100 nm'), csv.slice(-8).join('|'));
});
test('a share of the runs is written plainly, to the runs it is counted from, and never as all or none of them when it is not', async () => {
  const { runsShare } = await import('../../../shared/core/film-make.js');
  assert.deepEqual([[7, 2000], [1, 2000], [0, 200], [2000, 2000], [1999, 2000], [1000, 2000], [1, 3], [1, 200], [0, 0]].map(a => runsShare(...a)), ['0.35', '0.05', '0.0', '100.0', '99.95', '50.0', '33.3', '0.50', '—']);
  for (let k = 0; k <= 2000; k++) { const t = runsShare(k, 2000); assert.match(t, /^\d+\.\d\d?$/); assert.ok(Math.abs(+t - k / 20) <= 0.0501 && (k === 0) === (+t === 0) && (k === 2000) === (+t === 100), k + ' reads ' + t); }
});
test('an edge near the band’s end: a side with nothing of the band has no limit and it is said, on the page and in the file; any side listed is drawn', async () => {
  const { noSide } = await import('../../../shared/core/film-make.js'), { filmSpecRecs } = await import('../../../shared/io/film-pages.js'), { filmTolerance } = await import('../../../shared/core/film-tol.js');
  class Page { constructor() { this.t = []; } fillText(t) { this.t.push(t); } moveTo() {} lineTo() {} setLineDash() {} fillRect() {} beginPath() {} stroke() {} }
  for (const [edge, passBelow, keys, side] of [[459.2, true, 'refl', 'passed'], [459.18, true, 'refl', 'passed'], [459.4, true, 'refl,pass,tpass', ''], [637.2, false, 'refl', 'passed'], [637, true, 'refl,pass,tpass', ''], [800, true, 'pass,tpass', 'reflected'], [600, true, 'refl,pass,tpass', '']]) {
    const f = F.normFilm({ spec: { target: 'edge', edge, passBelow, lo: 450, hi: 650, design: 550 }, layers: [{ n: 2.1, d: 65 }, { n: 1.46, d: 94 }] }), s = F.filmSpec(f), rows = limitsOf(f, s, f.make), t = filmSpecRecs(Page, f, {})[0].t.join(' ');
    assert.equal(rows.map(r => r.key).join(), keys, 'edge ' + edge); assert.ok(rows.every(r => r.on[1] - r.on[0] >= 0.0999 && !/^([\d.]+)–\1 /.test(r.where)), edge + ': ' + rows.map(r => r.where));
    assert.equal(noSide(s).includes('No limit on the ' + side + ' side: '), !!side, edge + ': ' + noSide(s)); assert.equal(/No limit on the/.test(t), !!side); assert.equal(filmTolerance(f.layers, s, { runs: 10 }).rows.slice(1).map(r => r.key).join(), keys.replace(',tpass', ''));
  }
  const thin = F.normFilm({ spec: { target: 'edge', edge: 550, lo: 545, hi: 555 }, layers: [{ n: 2.1, d: 65 }] }); assert.match(noSide(F.filmSpec(thin)), /reflected or the passed side/); assert.equal(limitsOf(thin, F.filmSpec(thin), thin.make).length, 0);
});
test('suggested limits do not contradict each other: no looser on the mean than on the largest', async () => {
  const { normMake } = await import('../../../shared/core/film-make.js');
  for (const n0 of [1, 1.333, 1.333333]) for (let d = 0; d < 260; d += 4) for (const L of [[{ n: 2.1, d }], [{ n: 1.38, d }], [{ n: 1, metal: 'Ag', d }]]) for (const make of [{}, { limits: { max: 30 } }]) {
    const f = F.normFilm({ spec: { n0, lo: 500, hi: 540 }, layers: L }), [mean, max] = limitsOf(f, F.filmSpec(f), normMake(make)), said = n0 + ' ' + JSON.stringify(L) + ' ' + mean.value + ' ' + max.value;
    if (max.ok) assert.ok(mean.value <= max.value, said); assert.ok(mean.ok, said);
  }
});
test('an axis marks both its ends and round values between, evenly where the ends are round, none on another, at any width', async () => {
  const { axisMarks, readText, roundRange } = await import('../../src/ui/plot.js');
  assert.deepEqual(axisMarks(450, 650, 440).map(m => m.t), [450, 500, 550, 600, 650]); assert.deepEqual(axisMarks(0, 89, 420).map(m => m.t), [0, 10, 20, 30, 40, 50, 60, 70, 80, 89]);
  for (const [a, b] of [[450, 650], [1000.25, 1100.75], [10600, 10600.5], [0, 89], [100, 20000], [1064, 1064.01], [633, 633]]) for (const w of [200, 270, 440, 800]) {
    const ms = axisMarks(a, b, w); assert.equal(ms[0].t, a); assert.equal(ms[ms.length - 1].t, b);
    ms.forEach((m, i) => assert.ok(!i || Math.min(m.x, w + 9 - m.half) - m.half > ms[i - 1].x + ms[i - 1].half, [a, b, w, m.s].join()));
  }
  assert.deepEqual(roundRange(99.852, 100), [99.85, 100]); assert.deepEqual(roundRange(0, 1.02), [0, 1.2]); assert.deepEqual(roundRange(0, 97), [0, 100]);
  // read near 100% to what is left of it, elsewhere to three figures
  assert.deepEqual([99.4321, 99.9132, 99.99823, 100, 42.1234, 0.012345].map(readText), ['99.43', '99.913', '99.9982', '100', '42.1', '0.0123']);
});
test('no axis mark runs off the plot, at a narrow band and a long wavelength', async () => {
  const { linePlotSvg } = await import('../../src/ui/plot.js'), was = globalThis.document, node = tag => ({ tag, at: {}, kids: [], setAttribute(k, v) { this.at[k] = v; }, append(...k) { this.kids.push(...k); }, addEventListener() {}, set className(v) { this.at.class = v; } });
  globalThis.document = { createElementNS: (ns, tag) => node(tag), createElement: node, createTextNode: t => t };
  try {
    for (const [a, b] of [[10600, 10600.5], [15000, 15000.02], [450, 650], [100, 20000], [1064, 1064.01]]) {
      const svg = linePlotSvg(node('div'), { id: 'x', label: '', series: [{ label: 'R', xs: [a, b], ys: [0, 1] }] }), marks = [], walk = n => { if (!n || !n.kids) return; if (n.tag === 'text' && n.at['text-anchor'] === 'middle' && n.at.class !== 'title') marks.push([+n.at.x, String(n.kids[0])]); n.kids.forEach(walk); }; walk(svg);
      assert.ok(marks.length > 2); marks.forEach(([x, t], i) => { assert.ok(x + 3 * t.length <= 520 && x - 3 * t.length >= 0, t + ' at ' + x); assert.ok(!i || x - 3 * t.length > marks[i - 1][0] + 3 * marks[i - 1][1].length, t + ' runs into the one before'); });
    }
  } finally { globalThis.document = was; }
});
test('the merit is the mean square over the band and the angles, its ends no more than their share', () => {
  // against the same integral in steps of a hundredth of the band and forty of the angles (Simpson's as well)
  const load = slug => F.normFilm(JSON.parse(readFileSync(new URL('../../../demos/' + slug + '.jekfilm', import.meta.url), 'utf8'))), q = (n, k) => Array.from({ length: k }, (_, i) => ({ n: n[i % 2], d: 550 / (4 * n[i % 2]) }));
  const cases = [['ten-layer mirror', F.normFilm({ spec: { target: 'hr', lo: 450, hi: 650, design: 550 }, layers: q([2.1, 1.46], 10) }), 1e-4], ['V-coat', load('vcoat-1064'), 1e-3], ['broadband AR', load('bbar-visible'), 0.01], ['mirror', load('hr-1064'), 1e-3], ['splitter', load('splitter-45'), 1e-3], ['silver', load('protected-silver'), 1e-3], ['long-pass', load('longpass-600'), 0.01]];
  for (const [name, f, tol] of cases) {
    const s = F.filmSpec(f), m = filmMerit(f.layers, s), right = filmMerit(f.layers, s, 2401, s.theta > s.theta0 ? 41 : 1);
    assert.ok(Math.abs(m / right - 1) < tol, name + ': ' + m + ', right ' + right);
  }
  assert.ok(Math.abs(filmMerit(cases[0][1].layers, F.filmSpec(cases[0][1])) - 0.1041) < 5e-5, 'FB-89: 0.115 was said of it');
  // the merit and the mean beside it are one sum: with nothing wanted reflected and R the same everywhere, the one is the square of the other
  const flat = F.normFilm({ spec: { sub: { n: 1.5 }, lo: 500, hi: 600 }, layers: [] }), s = F.filmSpec(flat), R = evenMean(CD.coatCurve([], s, 0).R); assert.ok(Math.abs(R - 0.04) < 1e-12 && Math.abs(filmMerit([], s) - 0.0016) < 1e-12);
  assert.ok(Math.abs(evenMean(Array.from({ length: 121 }, (_, i) => (i / 120) ** 3)) - 0.25) < 1e-12, 'a cubic’s mean is exact');
});
test('the largest and the smallest over a wide band are found between the points too, and are one figure in Make it, the yield, the tolerance table and the merit’s own readings (FB-101)', async () => {
  const M = await import('../../../shared/core/film-make.js'), TL = await import('../../../shared/core/film-tol.js'), { bandOf, bandWorst, coatPoints, reflectAt } = await import('../../../shared/core/film-band.js');
  const forty = Array.from({ length: 40 }, (_, i) => ({ n: i % 2 ? 1.46 : 2.1, d: (i % 2 ? 94 : 65) * (i === 0 || i === 39 ? 0.5 : 1) })), qw = (n, l) => Array.from({ length: n }, (_, i) => ({ n: i % 2 ? 1.46 : 2.1, d: l / 4 / (i % 2 ? 1.46 : 2.1) }));
  for (const [spec, layers, N] of [[{ target: 'edge', lo: 400, hi: 1400, edge: 603.7, passBelow: false, sub: { n: 1.52 } }, forty, 481], [{ target: 'edge', lo: 400, hi: 1400, edge: 603.7, passBelow: false, theta: 45, pol: 'p', sub: { n: 1.52 } }, forty, 481],
    [{ target: 'hr', lo: 400, hi: 1000, theta: 30 }, qw(21, 550)], [{ lo: 450, hi: 650 }, [{ n: 1.46, d: 20000 }]], [{ target: 'split', lo: 400, hi: 2000 }, qw(9, 1000)], [{ target: 'ar', lo: 450, hi: 650 }, qw(3, 550), 121]]) {
    const f = own(F.normFilm({ spec, layers })), s = F.filmSpec(f), rows = limitsOf(f, s, f.make), T = TL.filmTolerance(f.layers, s, { sigma: 0, runs: 10 }), Y = M.filmYield(T.stacks, f, s, f.make), said = JSON.stringify(spec);
    if (N) assert.equal(coatPoints(f.layers, s), N, said);
    for (const r of rows.filter(q => q.q === 'R' && q.key !== 'mean')) {
      let right = r.op === 'ge' ? 101 : -1;
      for (const d of s.theta ? [0, 1, 2, 3, 4].map(j => s.theta * j / 4) : [0]) for (let nm = r.on[0]; nm <= r.on[1]; nm += 0.05) { const v = 100 * stackR(f.layers, s.n0, CD.coatNs(s, nm), Math.cos(d * Math.PI / 180), nm, s.pol); right = r.op === 'ge' ? Math.min(right, v) : Math.max(right, v); }
      assert.ok(Math.abs(r.design - right) < 0.005, said + ' ' + r.label + ': ' + r.design + ', right ' + right);
      const y = Y.rows.find(q => q.key === r.key), t = T.rows.find(q => q.key === r.key); assert.ok(y.nominal === r.design && y.p10 === r.design, said + ': the yield'); if (!s.theta) assert.equal(100 * t.nominal, r.design, said + ': the tolerance table');
      // the plot’s own lowest or highest point is as far as can be drawn (520 across)
      if (!s.theta) { const C = F.filmCurves(f), on = C.R0.filter((v, i) => C.nms[i] >= r.on[0] && C.nms[i] <= r.on[1]).map(v => 100 * v); assert.ok(Math.abs((r.op === 'ge' ? Math.min(...on) : Math.max(...on)) - right) < 1, said + ': the curve drawn'); }
    }
  }
  // the smallest and the largest of a band are found whichever way round, at an end too, and there is none where a figure is missing
  const s = F.filmSpec(F.newFilm()), b = bandOf(nm => nm / 1000, s, [0], 121); assert.deepEqual([bandWorst(b, 'le').nm, bandWorst(b, 'ge').nm], [650, 450]);
  assert.ok(Number.isNaN(bandWorst(bandOf(nm => (nm > 500 ? NaN : 1), s, [0], 121), 'le').v)); assert.ok(reflectAt([], s)(550, 1) > 0.04);
});
test('what so many runs can tell of the yield: Wilson’s interval, against the binomial counted out', async () => {
  const { runsKnown, runsRange } = await import('../../../shared/core/film-make.js');
  assert.deepEqual([runsRange(169, 200), runsRange(0, 200), runsRange(200, 200), runsRange(1782, 2000)], [['78.8', '88.9'], ['0.0', '1.9'], ['98.1', '100.0'], ['87.7', '90.4']]);
  // of all the yields there could be, the interval holds the true one about 19 times in 20
  const lg = [0]; for (let i = 1; i <= 200; i++) lg[i] = lg[i - 1] + Math.log(i);
  for (const p of [0.03, 0.2, 0.5, 0.845, 0.98]) { let held = 0; for (let k = 0; k <= 200; k++) { const [a, b] = runsRange(k, 200).map(Number); if (100 * p >= a - 0.05 && 100 * p <= b + 0.05) held += Math.exp(lg[200] - lg[k] - lg[200 - k] + k * Math.log(p) + (200 - k) * Math.log(1 - p)); } assert.ok(held > 0.92 && held < 0.99, p + ': ' + held); }
  assert.equal(runsKnown(169, 200), 'From 200 runs the yield is known to be between 78.8% and 88.9%, 19 times in 20.');
});
test('a splitter’s tolerance table has T min, the same in every run as Make it gives it, a layer that absorbs or none (FB-132)', async () => {
  const { filmTolerance } = await import('../../../shared/core/film-tol.js');
  for (const layers of [[{ n: 2.1, d: 65 }, { n: 1.46, d: 94 }], [{ n: 1.46, d: 94 }, { n: 1, d: 12, metal: 'Ag' }]]) {
    const f = F.normFilm({ spec: { target: 'split', lo: 500, hi: 600, design: 550, theta: 30 }, layers, make: { limits: { tmin: 40 } } }), s = F.filmSpec(f), T = filmTolerance(f.layers, s, { sigma: 2, runs: 20 }), r = T.rows.find(q => q.key === 'tmin'), of = L => limitsOf({ ...f, layers: L }, s, f.make).find(q => q.key === 'tmin').design / 100;
    assert.deepEqual([r.label, r.op], ['T min', 'ge']); assert.ok(Math.abs(r.nominal - of(f.layers)) < 1e-6); assert.ok(Math.abs(r.nine - T.stacks.map(of).sort((a, b) => b - a)[17]) < 1e-5);
  }
});
