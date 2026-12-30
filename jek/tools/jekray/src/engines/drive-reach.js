import { facesOf } from '../core/det-pair.js';
import { MODS } from '../core/modulators.js';
import { splitRoot } from '../core/coherence.js';
import { project } from '../state/project.js';
import { lightMode } from '../state/elements.js';
import { lastTrace, partCircles, traceSceneRaw, traceWay } from './trace.js';

/* ==========================================================================
   What light a moving part can change, so that a drive's levels are traced with that light alone (engines/elec.js
   opticalAt: a bench is traced at every level of every drive).
   Light from different sources does not act on light in the parts traced here, so a source whose light comes nowhere near
   what moved goes the same way with the same power as before. A bench is traced once whole with its drives at their means,
   each source's way noted leg by leg (traceWay, engines/trace.js). Then for a level: the parts that stand or work
   otherwise than they did; the sources whose light comes near one of them, as it was or as it is now; the photodiodes that
   light falls on; and every other source that falls on those too. Those sources are traced, exactly as in the whole
   bench, those photodiodes read, and the rest read what they did. Light found somewhere else than expected (a mirror
   turned it onto another photodiode) has the level traced whole. The light a fibre network sends out of its tips is one
   source here, with whatever feeds it.
   Not where one light does act on another, or a reading asks for more than the light that lands: a gain medium, a vapour
   cell, a doubling crystal, a particle, a mod's part, a horn, the diffracted field.
   ========================================================================== */
const ACTS = new Set(['gain', 'cell', 'nlc', 'particle']);
const NET = '';                             // the light out of the fibre tips, as traceWay names it
const inNet = el => el.type === 'fcomp' || el.type === 'pic' || el.type === 'fibre';
const LEG_WIDE = 5;                             // a beam's light, counted out to this many of its radii (e^-50 of it lies beyond)
export const driveReach = { off: false, part: 0, whole: 0, none: 0 };      // (off and the counts: for the tests)

/* Does a leg of light come within a circle? leg: { bn, x, y, dx, dy (as seen from above), L, w0, w1 (a beam's radius at its two ends) } */
export function legMeets(l, x, y, R) {
  const h = Math.hypot(l.dx, l.dy), ex = x - l.x, ey = y - l.y, W = LEG_WIDE * Math.max(l.w0, l.w1);
  if (!(W < Infinity)) return true;
  if (h < 1e-12) return Math.hypot(ex, ey) <= R + W;
  const ux = l.dx / h, uy = l.dy / h, len = l.L * h, s = ex * ux + ey * uy, q = Math.abs(ex * uy - ey * ux);
  const at = Math.max(0, Math.min(len, s));
  if (Math.hypot(q, s - at) > R + W) return false;
  if (!W || !(len > 0)) return true;
  // (a beam is no wider anywhere than the straight sides from its one end to its other: the circle against those)
  const k = LEG_WIDE * (l.w1 - l.w0) / len;
  return Math.abs(k) >= 1 || q * Math.sqrt(1 - k * k) <= R + Math.max(0, LEG_WIDE * l.w0 + k * s);
}
const meets = (legs, circles) => circles.some(c => legs.some(l => l.bn === c.bn && legMeets(l, c.x, c.y, c.r)));

/* The bench's driven parts and photodiodes, or null where it is always traced whole. mean() once the drives are at their
   means, then traceMean(); level() once they are at a level, then trace(), and read(one, ref): each photodiode by one(j),
   or as it was at the means */
export function driveReachOf(movers, dets) {
  if (driveReach.off || lightMode() === 'field' || MODS.packs.size) return null;
  const E = project.elements, sources = E.filter(e => e.type === 'source');
  if (sources.length < 2 || E.some(e => ACTS.has(e.type) || e.mmw || e.mod)) return null;
  const known = E.slice(), detIds = [...new Set(dets.map(d => d.id))].map(id => dets.find(d => d.id === id));
  const turns = movers.some(m => m.type === 'mirror');
  let was = null, rest = null, falls = null, plan = null, ways = null;
  const fallsOn = W => {                     // each source's photodiodes, and whether it feeds the fibres
    const F = new Map(), tips = E.filter(e => e.type === 'fibre').flatMap(partCircles), spots = detIds.filter(d => !inNet(d)).map(d => [d.id, facesOf(d).flatMap(f => partCircles(f))]);
    for (const [id, legs] of W) F.set(id, { dets: new Set(spots.filter(([, C]) => meets(legs, C)).map(([d]) => d)), net: id !== NET && meets(legs, tips) });
    return F;
  };
  const noted = fn => { traceWay.log = new Map(); try { fn(); return traceWay.log; } finally { traceWay.log = null; } };
  const kin = new Map(sources.map(e => [e.id, splitRoot(e).id]));
  return {
    mean() { was = new Map(E.map(e => [e, Object.assign({}, e)])); rest = new Map((turns ? known : [...new Set(movers)]).map(e => [e, partCircles(e)])); },
    traceMean() { ways = noted(traceSceneRaw); falls = lastTrace.truncated ? null : fallsOn(ways); },
    level() {
      plan = null;
      if (!falls) return;
      const same = (e, s) => { const k = Object.keys(e); return k.length === Object.keys(s).length && k.every(q => e[q] === s[q]); };
      const moved = new Set(E.filter(e => !same(e, was.get(e)))), light = new Set(), circles = [];
      let net = false;
      for (const e of [...moved]) {
        if (inNet(e)) { net = true; continue; }
        const now = partCircles(e), then = rest.get(e);
        if (!then) return;                                   // (moved by no drive known here)
        // (a part that itself stands elsewhere may touch another, whose face there is then another face)
        const s = was.get(e), stands = ['x', 'y', 'z', 'angle', 'tip', 'roll'].some(k => e[k] !== s[k]);
        circles.push(...now, ...then);
        if (stands) for (const [o, C] of rest) if (o !== e && C.some(c => [...now, ...then].some(m => m.bn === c.bn && Math.hypot(m.x - c.x, m.y - c.y) <= m.r + c.r))) circles.push(...C);
        if (e.type === 'source') for (const q of sources) if (kin.get(q.id) === kin.get(e.id)) light.add(q.id);
      }
      for (const [id, legs] of ways) if (!light.has(id) && meets(legs, circles)) light.add(id);
      const hit = new Set();
      // (the light that changes, into the fibres and out of them again)
      if (net || light.has(NET) || [...light].some(id => falls.get(id)?.net)) { light.add(NET); detIds.forEach(d => inNet(d) && hit.add(d.id)); }
      for (const id of light) for (const d of falls.get(id)?.dets || []) hit.add(d);
      const need = new Set(light);
      for (const [id, f] of falls) if ([...f.dets].some(d => hit.has(d))) need.add(id);
      if (need.has(NET) || detIds.some(d => inNet(d) && hit.has(d.id))) { need.add(NET); for (const [id, f] of falls) if (f.net) need.add(id); }
      plan = { need, hit, net: light.has(NET), none: !light.size, all: sources.every(e => need.has(e.id)) };
    },
    trace() {
      if (!plan || plan.all) { plan = null; driveReach.whole++; traceSceneRaw(); return; }
      if (plan.none) { driveReach.none++; return; }          // (no light comes near what moved)
      let W;
      traceWay.only = plan.need;
      try { W = noted(traceSceneRaw); } finally { traceWay.only = null; }
      // (light gone where it did not go before, among light not traced here: the whole bench)
      const F = fallsOn(W), stray = [...F.values()].some(f => (f.net && !plan.net) || [...f.dets].some(d => !plan.hit.has(d)));
      if (stray || lastTrace.truncated) { plan = null; driveReach.whole++; traceSceneRaw(); } else driveReach.part++;
    },
    fresh: j => !plan || plan.hit.has(dets[j].id),
    read: (one, ref) => dets.map((d, j) => (!plan || plan.hit.has(d.id) ? one(j) : ref[j]))
  };
}
