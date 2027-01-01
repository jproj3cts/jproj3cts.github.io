import { beamOn, getEl, lightMode } from '../state/elements.js';
import { cavEventABCD, qThrough } from './cavity.js';
import { popInvR, popPhiExact } from './field.js';
import { popScreen } from './phase-screen.js';
import { lastTrace } from './trace.js';

/* What a Gaussian beam's figures leave out: the aberration of the parts it came through. The rays are drawn from the beam,
   each a place and a slope in it (in units of the beam's own radius and divergence, where a stretch of space turns the pair by the
   Gouy phase it adds), and at each surface each is bent by the slope of the surface's wavefront error there, the real surface
   traced against the pilot's spheres (engines/phase-screen.js, as the diffracted field takes it). For one thin lens the
   spread of their places is the second-moment radius of the aberrated wave, exactly. */
const RAYS = 512, WIDE = 1.6;
/* places and slopes across the beam and up it, each a normal deviate of variance 1/4: a lattice of points in four dimensions,
   each with its mirror image. Spread WIDE times as far as the beam and weighed back (the fifth number), for a lens's error is
   mostly in the beam's skirts */
let drawn = null;
function draws() {
  if (drawn) return drawn;
  const g = 1.1673039782614187, out = [];
  for (let i = 0; i < RAYS / 2; i++) {
    const u = [1, 2, 3, 4].map(k => (0.5 + (i + 1) / g ** k) % 1), p = [0, 2].flatMap(k => { const r = Math.sqrt(-2 * Math.log(1 - u[k])), a = 2 * Math.PI * u[k + 1]; return [r * Math.cos(a), r * Math.sin(a)]; });
    const w = Math.exp(-0.5 * (WIDE * WIDE - 1) * p.reduce((a, v) => a + v * v, 0)), q = p.map(v => v * WIDE / 2);
    out.push([...q, w], [...q.map(v => -v), w]);
  }
  return (drawn = out);
}
const spreadOf = (R, of) => { let s = 0, m = 0, q = 0; R.forEach((p, i) => { const v = of(p, i); s += p[4]; m += p[4] * v; q += p[4] * v * v; }); return Math.sqrt(Math.max(0, q / s - (m / s) ** 2)); };
const LONG = 60;                                     // parts met past which a beam is not followed (light held in a cavity)

/* how many times as wide in the bench plane beam i of the trace is at its end with its parts' aberration in, and the part
   that adds most of it, and where along its last stretch it is narrowest so, at mm on from its end, w wide there:
   { ratio, el, bent (how far that part turns its light, of the beam's own divergence), focus: { at, w } or null }, or null where it cannot be told */
export function beamAberration(i) {
  const B = lastTrace.beams || [], chain = [];
  for (let j = i; j >= 0 && chain.length <= LONG; j = B[j].parent) chain.unshift(j);
  if (!chain.length || chain.length > LONG) return null;
  const b0 = B[chain[0]], src = getEl(b0.src);
  if (!src || !beamOn(src)) return null;
  const lam0 = b0.nm * 1e-6, m2 = src.m2 > 1 ? src.m2 : 1, k0 = 2 * Math.PI / lam0;
  let qx = [b0.qr / b0.n, b0.qi / b0.n], qy = qx, rays = draws().map(p => p.slice()), free = rays.map(p => p.slice()), most = 0, el = null;
  const run = (q, L) => [q[0] + L, q[1]], turn = (R, k, g) => { const c = Math.cos(g), s = Math.sin(g); for (const p of R) { const x = p[k], y = p[k + 1]; p[k] = x * c + y * s; p[k + 1] = y * c - x * s; } };
  for (let c = 0; c < chain.length; c++) {
    const b = B[chain[c]], ev = c ? b.ev : null;
    if (ev) {
      if (ev.mfit && ev.surf && ev.surf.tile) return null;             // (a beam over many lenslets: it takes their mean, and what each does to its own piece is no error of a lens)
      const m = cavEventABCD(ev, lam0);
      const ox = m && qThrough(m.x, qx), oy = m && qThrough(m.y, qy);
      if (!ox || !oy || !(ox[1] > 0) || !(oy[1] > 0)) return null;
      if (ev.surf && (ev.mode !== 'P' || ev.surf.kind === 'iris')) {
        const n1 = ev.n1, n2 = ev.mode === 'T' ? ev.n2 : ev.n1, inv = [popInvR(qx) / n1, popInvR(qy) / n1], outv = [popInvR(ox) / n2, popInvR(oy) / n2];
        const w = [qx, qy].map(q => Math.sqrt(lam0 * m2 * (q[0] * q[0] + q[1] * q[1]) / (Math.PI * q[1])));
        const tr = popScreen(ev, inv[0], inv[1], lam0);
        // the path the surface adds at a point of the beam beyond what the beam's own parabolas are given
        const err = (x, y) => {
          const r = tr(x, y);
          if (!r[4] || r[3] < 0) return null;
          return k0 * r[0] - popPhiExact(k0 * n1, inv[0], inv[1], x, y) + popPhiExact(k0 * n2, outv[0], outv[1], r[1], r[2]);
        };
        const kicks = [], h = 1e-3, plate = ev.mode === 'P';       // (a stop: it bends none, and those off its opening end there)
        rays = rays.filter((p, j) => {
          const x = p[0] * w[0], y = p[2] * w[1];
          if (plate) { if (tr(x, y)[3] >= 0) return true; free[j] = null; return false; }
          const a = err(x + h * w[0], y), z = err(x - h * w[0], y), u = err(x, y + h * w[1]), v = err(x, y - h * w[1]);
          if (a === null || z === null || u === null || v === null) { free[j] = null; return false; }
          const kx = (a - z) / (4 * h * m2), ky = (u - v) / (4 * h * m2);
          p[1] += kx; p[3] += ky; kicks.push(kx);
          return true;
        });
        free = free.filter(Boolean);
        if (rays.length < RAYS / 16) return null;
        const s = plate ? 0 : spreadOf(rays, (p, j) => kicks[j]);
        if (s > most) { most = s; el = ev.surf.el.id; }
        for (const R of [rays, free]) for (const p of R) { if (m.x[0] < 0) { p[0] = -p[0]; p[1] = -p[1]; } if (m.y[0] < 0) { p[2] = -p[2]; p[3] = -p[3]; } }
      }
      qx = ox; qy = oy;
    }
    const L = (b.len3 || b.len) / b.n;
    for (const [q, k] of [[qx, 0], [qy, 2]]) { const g = Math.atan((q[0] + L) / q[1]) - Math.atan(q[0] / q[1]); turn(rays, k, g); turn(free, k, g); }
    qx = run(qx, L); qy = run(qy, L);
  }
  // Where the rays drawn draw closest together, on along the beam from its end (back along it, negative): each goes in a
  // straight line, from w p0 across at the slope of the beam's own sphere there and p1 of its divergence
  const last = B[chain[chain.length - 1]], rho2 = qx[0] * qx[0] + qx[1] * qx[1], w = Math.sqrt(lam0 * m2 * rho2 / (Math.PI * qx[1])), unit = 1 / (2 * spreadOf(free, p => p[0]));
  const x = p => w * p[0], u = p => w * qx[0] / rho2 * p[0] + lam0 * m2 / (Math.PI * w) * p[1], sx = spreadOf(rays, x), su = spreadOf(rays, u), sum = spreadOf(rays, p => x(p) + u(p));
  const on = -(sum * sum - sx * sx - su * su) / (2 * su * su);
  // (only on the stretch it is on: before that stand the parts it came through)
  const at = on * last.n >= -(last.len3 || last.len) ? on * last.n : null;
  return { ratio: spreadOf(rays, p => p[0]) / spreadOf(free, p => p[0]), el, bent: most, focus: at === null ? null : { at, w: 2 * unit * spreadOf(rays, p => x(p) + on * u(p)) } };
}

/* the same for the beam a screen's own figures are of, the strongest to arrive: kept for the trace */
let abKept = new Map(), abOf = null;
export function aberrationAt(el) {
  if (abOf !== lastTrace) { abOf = lastTrace; abKept = new Map(); }
  if (!abKept.has(el.id)) { let i = -1; (lastTrace.beams || []).forEach((b, k, B) => { if (b.endEl === el.id && !b.fan && (i < 0 || b.w * b.lmw > B[i].w * B[i].lmw * (1 + 1e-9))) i = k; }); abKept.set(el.id, i < 0 ? null : beamAberration(i)); }
  return abKept.get(el.id);
}
/* the microlens array whose spots a Gaussian beam's figures at a part leave out: the beam came over many of its lenslets as one */
export function lostSpots(el) {
  const B = lastTrace.beams || [];
  for (const b of B) if (b.endEl === el.id && !b.fan) for (let q = b, n = 0; q && n < LONG; q = B[q.parent], n++) if (q.ev && q.ev.mfit && q.ev.surf && q.ev.surf.tile) return q.ev.surf.el.name;
  return '';
}
/* the part whose aberration a wavefront read in Gaussian beams leaves out most of: '' where none bends the light by a
   thousandth of the beam's own divergence, too little for the reading to show */
export function lostFigure(el) { const a = aberrationAt(el), p = a && a.bent > 1e-3 && getEl(a.el); return p ? p.name : ''; }
/* the part whose aberration a Gaussian beam's figures at a screen leave out, how many times as wide the beam is with it, and
   where it is narrowest, where that changes them by a tenth or more */
export function lostAberration(el) { const a = aberrationAt(el), p = a && getEl(a.el); return p && Math.abs(a.ratio - 1) > 0.1 ? { name: p.name, ratio: a.ratio, focus: a.focus } : null; }
/* what a wavefront sensor's reading taken from Gaussian beams leaves out, in words, or '' (the optimiser says it too) */
export function wfsLost(el) {
  if (lightMode() !== 'gauss') return '';
  const spots = lostSpots(el), lens = spots ? '' : lostFigure(el);
  return spots ? 'A Gaussian beam goes through ' + spots + ' as one beam, without its spots. Choose Diffracted field to read them.'
    : lens ? 'A Gaussian beam takes every lens and mirror as perfect, so the aberration of ' + lens + ' is not in this. Choose Diffracted field to read it.' : '';
}
