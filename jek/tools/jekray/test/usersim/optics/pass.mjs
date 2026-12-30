#!/usr/bin/env node
/* The quick pass: every structure of structures.mjs built as its parts, designed, checked against theory, saved and
   reopened, written as .zmx and read back, and traced on a bench. Writes pass.json, which ref.py traces again with an
   independent program (Optiland).   node pass.mjs [out folder] [id …] */
import { writeFileSync, mkdirSync } from 'node:fs';
import { workerShim } from '../../../../shared/worker/shim.js';
import { STRUCTURES } from './structures.mjs';
globalThis.self = globalThis; globalThis.location = { hostname: '', hash: '', search: '', href: '' }; workerShim();
const EL = await import('../../../src/state/elements.js'), ST = await import('../../../src/state/project.js'), A = await import('../../../src/core/assembly.js');
const D = await import('../../../src/engines/lens-design.js'), E = await import('../../../src/engines/lens-engine.js'), LA = await import('../../../src/engines/lens-analysis.js');
const ZE = await import('../../../src/io/zmx-export.js'), ZI = await import('../../../src/io/zmx-import.js'), DS = await import('../../../src/io/designs.js');
const T = await import('../../../src/engines/trace.js'), G = await import('../../../src/core/glass.js');
const out = process.argv[2] || '.', only = process.argv.slice(3); mkdirSync(out + '/zmx', { recursive: true }); mkdirSync(out + '/optic', { recursive: true });
const PTS = [[0, 0], [0, 1], [0, -1], [1, 0], [0, 0.7], [0.5, -0.5]], rad = Math.PI / 180;

/* the parts as the light meets them: a plain prescription (to size each part by the light through it) */
function plain(s, gaps) {
  const P = { surfaces: [], gaps: [], materials: [], stopIndex: -1 };
  let own = 0; const w = [];
  s.parts.forEach((p, i) => {
    if (typeof p === 'number') { P.gaps.push(gaps ? gaps[own++] ?? p : p); P.materials.push({ glass: 'AIR' }); return; }
    if (p.kind === 'S') { P.stopIndex = P.surfaces.length; P.surfaces.push({ R: null, k: 0, stop: true }); w.push(i); return; }
    if (p.kind === 'M') { P.surfaces.push({ R: p.R, k: p.k, mirror: true }); w.push(i); return; }
    p.R.forEach((R, j) => { P.surfaces.push({ R, k: 0, ...(p.ph ? { ph: p.ph[j] } : {}) }); w.push(i); if (j < p.t.length) { P.gaps.push(p.t[j]); P.materials.push(typeof p.g[j] === 'string' ? { glass: p.g[j] } : p.g[j]); } });
  });
  return { P, w };
}
function sizes(s) {
  const { P, w } = plain(s), nm = s.waves[s.waves.length >> 1], o = { epd: s.epd, ...(s.object ? { object: s.object } : {}) }, Y = E.lensSystem(P, nm, o), f = Math.max(...s.fields);
  const need = s.parts.map(() => 0);
  P.surfaces.forEach((_, i) => {
    const th = s.object ? 0 : Math.min(f, 50) * rad, ax = E.lensParaStep(Y, s.object ? s.object * (Y.epr / (s.object + Y.par.epz)) : Y.epr, s.object ? Y.epr / (s.object + Y.par.epz) : 0, 0, i)[0];
    const u = s.object ? -f / (s.object + Y.par.epz) : Math.tan(th), ch = E.lensParaStep(Y, -u * Y.par.epz, u, 0, i)[0];
    need[w[i]] = Math.max(need[w[i]], Math.abs(ax) + Math.abs(ch));
  });
  return need.map((h, i) => { const p = s.parts[i]; if (typeof p === 'number') return 0; if (p.D) return p.D; if (p.kind === 'S') return 2 * Y.stopR;
    const r = p.kind === 'L' ? Math.min(...p.R.filter(Boolean).map(Math.abs), Infinity) : Infinity; return +Math.min(2.3 * h + 1, 1.96 * r).toPrecision(6); });
}
function build(s) {
  const D0 = sizes(s), els = []; let x = 0, y = 0, h = 0, n = 0;
  s.parts.forEach((p, i) => {
    const c = Math.cos(h * rad), sn = Math.sin(h * rad), id = 'P' + (++n), base = { id, name: s.id + ' ' + id, group: 'g' };
    if (typeof p === 'number') { x += p * c; y += p * sn; return; }
    if (p.kind === 'S') { els.push({ ...base, type: 'stop', x, y, angle: h, aperture: D0[i], outer: D0[i] * 1.5 + 10 }); return; }
    if (p.kind === 'M') {
      els.push({ ...base, type: 'mirror', x, y, angle: h + 180 - (p.fold || 0), length: D0[i], R: p.R === null ? null : -p.R, k: p.k, ...(p.hole ? { hole: p.hole * D0[i] } : {}), ...(p.offset ? { offset: p.offset } : {}) });
      h += 180 - 2 * (p.fold || 0); return;
    }
    const tt = p.t.reduce((a, b) => a + b, 0), mats = p.g.map(g => typeof g === 'string' ? { glass: g } : g), n0 = m => G.refIndex(m, s.waves[0]);
    els.push({ ...base, type: 'lens', x: x + c * tt / 2, y: y + sn * tt / 2, angle: h, diameter: D0[i], gaps: p.t, materials: mats,
      surfaces: p.R.map((R, j) => ({ R: s.id === 'R9' && j ? -20 * (n0(mats[0]) - 1) : R, k: p.k ? (p.k[j] === 'hyper' ? -(n0(mats[0]) ** 2) : p.k[j]) : 0, ...(p.A ? { A: p.A[j] } : {}), ...(p.F ? { F: p.F[j] } : {}), ...(p.semi ? { semi: p.semi[j] } : {}), ...(p.ph ? { ph: p.ph[j] } : {}), ...(p.mangin && j ? { coat: { mode: 'mirror', metal: 'Al' } } : {}) })),
      ...(p.A || p.F || p.k ? { asphere: true } : {}), ...(p.cyl ? { cyl: p.cyl } : {}), ...(p.ph ? { diffractive: true, diffOrder: 1 } : {}), ...(p.graded ? { graded: true } : {}) });
    if (p.mangin) h += 180; else { x += c * tt; y += sn * tt; }
  });
  return els;
}
const load = (els, asm) => EL.loadProject({ format: 'jekray', version: 1, name: 't', elements: els, assemblies: asm ? [asm] : [] });
/* everything compared between one form of a design and another */
function figures(asm) {
  const P = D.designPrescription(asm), F = D.designFigures(asm, P), c = asm.cond, rays = [], R = new Float64Array(8);
  for (const w of c.waves) { const Sy = D.designSystem(asm, P, w.nm), Se = E.lensSystem(P, w.nm, D.objOpts(c, { epd: F.epd, image: P.image })); void Sy;
    for (const f of c.fields) for (const [px, py] of PTS) { const r = E.rayAt(Se, f.deg * rad, px, py, R, true); rays.push(r ? [r[0], r[1], r[3], r[4], r[5], r[7]] : null); } }
  return { P, F, rays };
}
const far = (a, b) => { let m = 0; a.forEach((r, i) => { const q = b[i]; if (!r !== !q) m = Infinity; else if (r) m = Math.max(m, Math.hypot(r[0] - q[0], r[1] - q[1])); }); return m; };
const rows = [], dump = [];
for (const s of STRUCTURES) {
  if (only.length && !only.includes(s.id)) continue;
  const bad = [], ok = [], say = (c, t) => (c ? ok : bad).push(t), fx = v => +(+v).toPrecision(7);
  try {
    const els = build(s); load(els);
    const M0 = ST.project.elements.slice();
    // what was typed is what is kept
    M0.forEach((e, i) => { const t = els[i]; for (const k of ['R', 'k', 'diameter', 'length', 'aperture', 'offset', 'hole']) if (t[k] !== undefined && t[k] !== null && Math.abs(e[k] - t[k]) > 1e-9) bad.push(`${e.name} ${k}: ${fx(t[k])} kept as ${e[k]}`);
      if (t.surfaces) t.surfaces.forEach((q, j) => { const g = e.surfaces[j]; if ((q.R || null) !== (g.R || null) || Math.abs((q.k || 0) - g.k) > 1e-12) bad.push(`${e.name} face ${j + 1}: R ${q.R} k ${q.k} kept as ${g.R}, ${g.k}`); });
      if (t.gaps && JSON.stringify(t.gaps) !== JSON.stringify(e.gaps)) bad.push(`${e.name} thickness ${t.gaps} kept as ${e.gaps}`); });
    let C = A.asmCheck(M0, {}); const first = els.find(e => e.type !== 'stop').id, given = els.map(e => e.id).join();
    if (!C.ok || C.order.join() !== given) { bad.push(C.ok ? 'the light’s order read as ' + C.order + ' for ' + given : 'refused: ' + C.why); C = A.asmCheck(M0, { ref: first, rev: false }); if (!C.ok || C.order.join() !== given) { rows.push({ s, bad: [...bad, 'and with its first part as the reference: ' + (C.why || C.order)], ok }); continue; } }
    const cond = A.normCond({ aperture: { kind: 'epd', v: s.epd }, fields: s.fields.map(deg => ({ deg })), waves: s.waves.map(nm => ({ nm })), primary: s.waves.length === 4 ? 2 : s.waves.length >> 1, ...(s.object ? { object: { kind: 'finite', d: s.object } } : {}) });
    const img = s.afocal !== undefined ? 100 : s.image;
    const asm = { id: 'g', name: s.name, ref: C.ref, rev: C.rev, cond, design: A.normDesign(img ? { image: img, solves: {} } : { solves: { 't:image': { kind: 'focus' } } }) };
    load(els, asm); const a = ST.project.assemblies[0], a0 = figures(a), { F, P } = a0, w = s.want || {};
    const want = plain(s).P, folded = s.parts.some(p => p.mangin) || s.offaxis;
    if (!folded && (P.surfaces.length !== want.surfaces.length || P.gaps.some((g, i) => Math.abs(g - want.gaps[i]) > 1e-8))) bad.push('gaps read as ' + P.gaps.map(fx) + ' for ' + want.gaps);
    if (w.efl) say(Math.abs(F.efl - w.efl) <= (w.tol || 1e-5) * Math.abs(w.efl), `focal length ${fx(F.efl)}, theory ${fx(w.efl)}`);
    const Se = F.S, sp = E.spotOf(Se, 0, E.pupilGrid(15)), SE = f => E.seidel(Se, f).sum;
    if (w.perfect) say(sp.rms < 1e-6 && sp.wfeRms < 1e-3, `axial spot ${sp.rms.toExponential(2)} mm, wavefront ${sp.wfeRms.toExponential(2)} waves (nil expected)`);
    if (w.SI) say(Math.abs(Math.abs(SE(0).SI) / w.SI - 1) < 1e-9, `SI ${SE(0).SI}, theory ${w.SI}`);
    const alone = { ...P, surfaces: P.surfaces.map(q => q.mirror ? { ...q, k: 0 } : { ...q, A: [] }) }, S0 = E.seidel(E.lensSystem(alone, s.waves[0], { epd: s.epd, image: P.image }), F.fmax).sum;
    for (const k of ['SI', 'SII', 'SIII']) if (w['no' + k]) say(Math.abs(SE(F.fmax)[k]) < (w['no' + k] === true ? 2e-3 : w['no' + k]) * Math.max(Math.abs(S0[k]), Math.abs(S0.SI), 1e-9), `${k} ${SE(F.fmax)[k].toExponential(2)} (nil expected; ${S0[k].toExponential(2)} with spheres)`);
    if (w.coma) { const g = 0.05, q = E.lensSystem(P, 550, { epd: 40, image: P.image }), y = py => E.rayAt(q, g * rad, 0, py, new Float64Array(8), true)[1], tan = (y(1) + y(-1)) / 2 - y(0), th = 3 * g * rad * 500 / (16 * (500 / 40) ** 2); say(Math.abs(Math.abs(tan) / th - 1) < 0.01, `tangential coma ${tan.toExponential(4)}, theory 3θf/16N² ${th.toExponential(4)}`); }
    if (w.achromat) { const z = nm => E.lensSystem(P, nm, { epd: s.epd }).par.bfl; say(Math.abs(z(486.13) - z(656.27)) < 2e-3 * Math.abs(F.efl), `F to C focus ${fx(z(486.13) - z(656.27))} mm at f ${fx(F.efl)}`); }
    if (w.symmetric) { const V = E.seidel(Se, F.fmax).sum; ok.push(`coma ${V.SII.toExponential(2)}, distortion ${V.SV.toExponential(2)}`); if (s.object) say(Math.abs(F.mag + 1) < 0.03, 'magnification ' + fx(F.mag)); }
    if (w.telecentric) { const r = E.chiefRay(Se, F.fmax * rad, new Float64Array(8)); say(Math.abs(r[4]) < w.telecentric, 'chief ray leaves at ' + fx(Math.asin(r[4]) / rad) + '°'); }
    if (w.grin) { const [n, g, t] = w.grin, k = Math.sqrt(-2 * g / n), e = 1 / (n * k * Math.sin(k * t)); say(Math.abs(F.efl / e - 1) < 1e-6, `rod focal length ${fx(F.efl)}, closed form ${fx(e)}`); }
    if (typeof s.afocal === 'number') { const r = E.lensParaStep(Se, 1, 0, 0, Se.N - 1); say(Math.abs(Math.abs(r[0]) / s.afocal - 1) < 0.02 && Math.abs(r[1]) < 2e-3, `expands ${fx(Math.abs(r[0]))}×, leaving at ${fx(r[1])} rad a mm`); }
    // every analysis gives numbers
    { const X = LA.anaSystems(a, P); for (const [n, f] of [['spot', () => LA.spotDiagram(X, F.fmax, 11).rms], ['fans', () => LA.rayFans(X, F.fmax, 11).waves[0].tan.filter(v => v !== null).length], ['OPD', () => LA.opdFans(X, 0, 11).waves[0].tan.filter(v => v !== null).length], ['field', () => LA.fieldCurves(X, 5).dist[0] + 1], ['illumination', () => LA.relIllum(X, 3, 16)], ['wavefront', () => LA.wavefrontMap(X, 0, 0, 16)], ['PSF', () => LA.psfAnalysis(X, 0, 0, 32)], ['MTF', () => LA.mtfAnalysis(X, 0, 20, 32)], ['long', () => LA.longitudinal(X, 7)], ['feet', () => LA.footprints(X, 11, 8)]])
      try { const v = f(); if (v === null || v === undefined || (typeof v === 'number' && !(v > 0 || v === 0))) bad.push(n + ' analysis gives ' + v); } catch (e) { bad.push(n + ' analysis fails: ' + e.message); } }
    // saved as .optic and reopened, twice through
    { const file = JSON.stringify(DS.designContent(a, 'u1')); writeFileSync(`${out}/optic/${s.id}.optic`, file); EL.loadProject(JSON.parse(file)); const b = figures(ST.project.assemblies[0]); say(far(a0.rays, b.rays) < 1e-9 && Math.abs(b.F.efl - F.efl) < 1e-9 * Math.abs(F.efl), 'reopened: rays within ' + far(a0.rays, b.rays).toExponential(1) + ' mm'); }
    // .zmx out and back
    load(els, asm);
    try {
      const z = ZE.zmxExport(ST.project.elements.slice(), s.waves); writeFileSync(`${out}/zmx/${s.id}.zmx`, z.text);
      const Z = ZI.parseZmx(z.text, s.id + '.zmx'), el = ZE.zmxPart(Z, s.id + '.zmx', 'auto'), Q = ZE.zmxAssembly(Z, el);
      let b, list, rec;
      if (Q) { list = Q.els; rec = { ...Q.asm, design: a.design }; } else { el.group = 'z'; el.id = 'z1'; list = [el]; rec = { id: 'z', name: 'z', ref: 'z1', rev: false, cond, design: a.design }; }
      load(JSON.parse(JSON.stringify(list)), JSON.parse(JSON.stringify(rec))); b = figures(ST.project.assemblies[0]);
      say(far(a0.rays, b.rays) < 1e-5, `.zmx back: ${b.P.surfaces.length} of ${P.surfaces.length} surfaces, rays within ${far(a0.rays, b.rays).toExponential(1)} mm${[...z.warnings, ...Z.warnings].length ? ' [' + [...z.warnings, ...Z.warnings].join('; ') + ']' : ''}`);
    } catch (e) { bad.push('.zmx: ' + e.message); }
    // on a bench: the bench's own trace against the design's, on the axis, where each ray crosses the image plane
    if (!s.object && !s.offaxis && Se.N) {
      const nm = cond.waves[cond.primary].nm, reach = Math.max(60, ...els.map(e => -e.x + 60));
      load([...els, { type: 'source', id: 'S', name: 'S', x: P.origin[0] - reach, y: 0, angle: 0, wavelength: nm, width: 0.9 * F.epd, divergence: 0, rays: 9, gauss: false, pol: 's' }], asm);
      T.setLastTraceKey(null); T.traceScene();
      const I = Se.img || { p: [0, 0, Se.imageZ], e2: [0, 1, 0], d: [0, 0, 1] }, seen = new Set(), got = [], exp = [], ax = Se.ax ? Se.ax[Se.N - 1].p : [0, 0, Se.z[Se.N - 1]], V = { z: ax[2], y: ax[1], r: Se.semi[Se.N - 1] };
      const q9 = P.surfaces[P.surfaces.length - 1], onLast = (lx, ly) => { const g = q9.mirror ? -1 : 1, z = g * (lx * I.d[2] + ly * I.d[1]), h = lx * I.d[1] - ly * I.d[2]; if (q9.tilt) return Math.hypot(lx, ly) < 1.5 * V.r;
        const c = q9.R ? 1 / q9.R : 0; let sg = c * h * h / (1 + Math.sqrt(Math.max(0, 1 - (1 + q9.k) * c * c * h * h))); (q9.A || []).forEach((v, j) => { sg += v * h ** (2 * j + 4); }); return Math.abs(z - sg) < 2e-3; };
      for (const r of T.lastTrace.rays) if (r.w > 0.2 / 9) for (let p = r.pts, i = 0; i + 3 < p.length; i += 2) {
        const x = p[i] - P.origin[0], y = p[i + 1] - P.origin[1], dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], key = r.src + r.rid;
        if (seen.has(key) || !onLast(x - V.z, y - V.y) || (dx * I.d[2] + dy * I.d[1]) / Math.hypot(dx, dy) < 0.3) continue;
        const q = (I.d[2] * (I.p[2] - x) + I.d[1] * (I.p[1] - y)) / (I.d[2] * dx + I.d[1] * dy); seen.add(key); got.push(Math.abs(I.e2[2] * (x + dx * q - I.p[2]) + I.e2[1] * (y + dy * q - I.p[1])));
      }
      const R = new Float64Array(8); for (let i = 0; i < 9; i++) { const h = 0.9 * F.epd * (i / 8 - 0.5); R.set([0, h, -5, 0, 0, 1, 0, 0]); E.traceRay(Se, R, 0, Se.N - 1); if (R[7]) continue; E.lensToImage(Se, R); exp.push(Math.abs(R[1])); }
      got.sort((p, q) => p - q); exp.sort((p, q) => p - q);
      const df = got.length === exp.length ? Math.max(0, ...got.map((v, i) => Math.abs(v - exp[i]))) : NaN;
      say(df < 1e-5, `bench: ${got.length} rays arrive, the design has ${exp.length}` + (isFinite(df) ? `, apart by ${df.toExponential(1)} mm` : ''));
    }
    dump.push({ id: s.id, name: s.name, epd: F.epd, object: s.object || 0, primary: cond.waves[cond.primary].nm, fields: s.fields, efl: F.efl, bfl: F.bfl, image: P.image, stop: Math.max(0, P.stopIndex), stopR: Se.stopR, pts: PTS,
      surfaces: P.surfaces.map(q => ({ R: q.R, k: q.k || 0, a2: q.a2 || 0, A: q.A || [], F: q.F || null, ph: q.ph || null, cyl: q.cyl || null, mirror: !!q.mirror, tilt: q.tilt || null, dtilt: q.dtilt || null, dec: q.dec || null })), gaps: P.gaps,
      grad: P.materials.map(m => m.grad || null), glass: P.materials.map(m => m.glass), waves: s.waves.map(nm => ({ nm, n: Array.from(E.lensSystem(P, nm).n), stopR: E.lensSystem(P, nm, D.objOpts(cond, { epd: F.epd })).stopR })), rays: a0.rays });
  } catch (e) { bad.push('threw: ' + e.stack.split('\n').slice(0, 3).join(' | ')); }
  rows.push({ s, bad, ok });
}
writeFileSync(out + '/pass.json', JSON.stringify(dump));
for (const { s, bad, ok } of rows) { console.log(`${bad.length ? '✗' : '✓'} ${s.id} ${s.name}`); for (const b of bad) console.log('    ✗ ' + b); if (process.env.ALL) for (const o of ok) console.log('    · ' + o); }
console.log(rows.filter(r => !r.bad.length).length + ' of ' + rows.length + ' clean');
process.exit(0);
