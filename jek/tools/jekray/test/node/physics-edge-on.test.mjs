/* Physics regressions: a Gaussian beam at a part met on its edge or at a steep slant. The light outside the part's outline
   goes on: its share against closed forms and against rays spread as the beam's light is, its field against the Fresnel integral. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();                                       // first: the page's stand-ins, then the modules in order
const { popScreenPrep, popDiffraction } = await import('../../src/engines/diffraction.js');
const { popRun } = await import('../../src/engines/beam-tree.js');

const W = 3, near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a}, not ${b}`);
const screen = { type: 'screen', id: 'sc', name: 'T', x: 200, y: 0, angle: 180, length: 400 };
const beam = { type: 'source', id: 's1', name: 'S', x: -200, y: 0, angle: 0, wavelength: 633, gauss: true, w0: W, z0: 200, pol: 'p' };
const fan = { ...beam, gauss: false, width: 15, rays: 41, raysSet: true, pattern: 'hex' };
const lens = (o, R = 51.5, t = 3.6) => ({ type: 'lens', id: 'p', name: 'P', x: 0, y: 0, angle: 90, diameter: 25.4, surfaces: [{ R }, { R: R && -R }], gaps: [t], materials: [{ glass: 'N-BK7' }], ...o });
async function trace(elements, light = {}) {
  const B = await openBench({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false, ...light }, elements });
  B.trace();
  return E.TRACE.lastTrace;
}
// the share of the beam's light that comes to the screen, and of it what comes straight on
async function shares(part) {
  const out = { all: 0, straight: 0 };
  for (const b of (await trace([beam, part, screen])).beams) if (b.endEl === 'sc') { out.all += b.w; if (Math.abs(b.dy) < 1e-9 && Math.abs(b.y0) < 1e-6) out.straight += b.w; }
  return out;
}
// the same from rays over the beam's cross-section, each weighed by the beam's light there
async function rayShares(part) {
  const at = new Map(), out = { all: 0, straight: 0 }; let tot = 0;
  for (const r of (await trace([fan, screen], { rays: true, envelope: false })).screens.sc) if (!r.chief) { const g = Math.exp(-2 * (r.y * r.y + (r.z || 0) ** 2) / (W * W)); at.set(r.id, [g, r.y, r.w]); tot += g * r.w; }
  for (const r of (await trace([fan, part, screen], { rays: true, envelope: false })).screens.sc) if (!r.chief && at.has(r.id)) {
    const [g, y, w] = at.get(r.id); out.all += g * r.w / tot;
    if (Math.abs(r.y - y) < 1e-9 && r.w > 0.999 * w) out.straight += g * r.w / tot;
  }
  return out;
}
const erf = x => { let s = 0; const n = 4000; for (let i = 0; i < n; i++) { const t = (i + 0.5) * x / n; s += Math.exp(-t * t); } return 2 / Math.sqrt(Math.PI) * s * x / n; };
// the share of a beam between a and b across it
const band = (a, b) => (erf(Math.SQRT2 * b / W) - erf(Math.SQRT2 * a / W)) / 2;

test('a plate of glass met edge-on takes the light on its rim, and the rest goes on', async () => {
  for (const t of [1, 5]) for (const y of [0, 1, 3, 6]) {
    const { all } = await shares(lens({ y }, null, t));
    near(all, 1 - band(y - t / 2, y + t / 2) * band(-12.7, 12.7), 0.003, `${t} mm thick, ${y} mm off`);
  }
  // one that covers the beam still ends it
  near((await shares(lens({}, null, 40))).all, 0, 1e-9, 'a rod');
});
test('a lens of any kind met edge-on lets by what its outline does not cover, as rays do', async () => {
  const parts = {
    'a biconvex lens': lens({}), 'a biconvex lens, off the beam': lens({ y: 3 }), 'a biconcave lens': lens({ y: 4 }, -51.5),
    'an asphere': lens({ y: 3, surfaces: [{ R: 20, k: -1 }, { R: null }], gaps: [6] }),
    'a doublet with air in it': lens({ surfaces: [{ R: null }, { R: null }, { R: null }, { R: null }], gaps: [1.5, 2, 1.5], materials: [{ glass: 'N-BK7' }, { glass: 'AIR' }, { glass: 'N-BK7' }] })
  };
  for (const [name, p] of Object.entries(parts)) {
    const b = await shares(p), r = await rayShares(p);
    assert.ok(r.straight > 0.05, name);
    near(b.straight, r.straight, 0.02, name);
  }
});
test('a lens met at a slant hides what its faces and rim cover, and no light is counted twice', async () => {
  for (const [name, R, t] of [['biconvex', 51.5, 3.6], ['flat', null, 5]]) for (const angle of [75, 80, 85, 89]) for (const y of [0, 3]) {
    const p = lens({ angle, y }, R, t), b = await shares(p), r = await rayShares(p);
    if (r.straight > 0.03) near(b.straight, r.straight, 0.025, `${name}, turned ${angle}, ${y} mm off`);
    assert.ok(b.all <= 1 + 1e-9, `${name}, turned ${angle}, ${y} mm off: ${b.all} of the beam`);
  }
});
test('a curved mirror met edge-on, and a lamp’s body, take what they cover', async () => {
  // a mirror's bowl seen from its side: from its vertex to its rim, 1/2 inch out, narrower towards its top and bottom
  const sag = r => 100 - Math.sqrt(100 * 100 - r * r), n = 4000;
  let bowl = 0;
  for (let i = 0; i < n; i++) { const z = -12.7 + 25.4 * (i + 0.5) / n; bowl += band(sag(Math.abs(z)), sag(12.7)) * Math.exp(-2 * z * z / (W * W)) * 25.4 / n * Math.sqrt(2 / Math.PI) / W; }
  for (const R of [100, -100]) near((await shares({ type: 'mirror', id: 'p', name: 'P', x: 0, y: 0, angle: 90, shape: 'spherical', R, diameter: 25.4 })).all, 1 - bowl, 0.01, 'a mirror of radius ' + R);
  const lamp = o => ({ type: 'source', id: 'p', name: 'P', x: 0, y: 0, angle: 0, wavelength: 550, gauss: false, lamp: true, lampD: 2, lampShape: 'sphere', rays: 1, raysSet: true, ...o });
  const got = async o => (await trace([beam, lamp(o), screen])).beams.filter(b => b.endEl === 'sc' && b.src === 's1').reduce((a, b) => a + b.w, 0);
  near(await got({}), Math.exp(-2 / (W * W)), 0.003, 'a sphere');
  near(await got({ lampShape: 'cylinder', lampL: 40, lampTip: 90 }), 1 - band(-1, 1), 0.003, 'a cylinder');
});
test('the field behind a plate met edge-on is the Fresnel integral of the light its rim leaves', async () => {
  const lam = 633e-6, L = 200, t = 5;
  // (512 points: on 256 the fringes near 1/e^2 are too coarse to say where the last crossing is, by 4%)
  await trace([{ ...beam, popN: 512 }, lens({}, null, t), { ...screen, length: 30, width: 30 }], { envelope: false, field: true });
  const el = E.ST.project.elements.find(e => e.id === 'sc'), job = popScreenPrep(el);
  const q = popDiffraction(el, popRun(E.TRACE.lastTrace.beams, job.srcs, { keep: job.keep }));
  near(q.power, 1 - band(-t / 2, t / 2), 0.005, 'its power');
  // the beam, at its waist, less the strip, carried 200 mm on: across, half the distance between the outermost points at 1/e^2
  // of its peak (behind an edge the second moment has no limit), and up, where nothing is cut, the beam's own radius
  const N = 6000, H = 12, dx = 2 * H / N, X = [], I = [];
  for (let i = 0; i < N; i++) { const x = -H + (i + 0.5) * dx; if (Math.abs(x) > t / 2) X.push([x, Math.exp(-x * x / (W * W))]); }
  for (let u = 0; u <= 14; u += 0.01) { let a = 0, b = 0; for (const [x, A] of X) { const p = Math.PI * (u - x) ** 2 / (lam * L); a += A * Math.cos(p); b += A * Math.sin(p); } I.push(a * a + b * b); }
  const top = Math.max(...I) * Math.exp(-2); let k = I.length - 1; while (I[k] < top) k--;
  near(q.wx / (k * 0.01), 1, 0.02, 'its radius across');
  near(q.wy, W, 0.02, 'its radius up');
});
