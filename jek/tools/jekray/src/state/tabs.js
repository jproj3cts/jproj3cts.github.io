import { allParts, project } from './project.js';

/* ---------- Tabs: benches of their own ----------
   A project holds one or more benches, each on a tab with its own view; every element is on
   one of them. They are traced as one scene: a ray keeps to the bench it is on, and a link
   plane hands it to its partner on another (see the tracer). project.view is always the
   view of the tab on show. */
export function ensureBenches(p) {
  if (!Array.isArray(p.benches) || !p.benches.length) p.benches = [{ id: 'b1', name: 'Bench 1', view: p.view || { cx: 0, cy: 0, scale: 4 } }];
  const ids = new Set(p.benches.map(b => b.id));
  if (!ids.has(p.tab)) p.tab = p.benches[0].id;
  for (const e of allParts(p)) if (!ids.has(e.bench)) e.bench = p.benches[0].id;     // (suppressed parts too)
  p.view = p.benches.find(b => b.id === p.tab).view;
  return p;
}
export const curBench = () => project.benches.find(b => b.id === project.tab) || project.benches[0];
export const onTab = el => el.bench === project.tab;
export const benchName = id => { const b = project.benches.find(b2 => b2.id === id); return b ? b.name : '?'; };
/* The tabs light or a signal can pass between, the one given among them: joined by a link plane and its partner, a fibre or
   a wire, or a feedthrough and its partner, one after another */
export function tabsJoined(id = project.tab) {
  if (project.benches.length < 2) return new Set([id]);
  const on = new Map(project.elements.map(e => [e.id, e.bench])), ways = [], pairs = new Map(), end = q => on.get(Array.isArray(q) ? q[0] : q);
  for (const f of project.fibres || []) ways.push([end(f.a), end(f.b)]);
  for (const e of project.elements) if (e.pair && (e.type === 'link' || e.kind === 'thru')) {
    const k = e.type + '|' + e.pair, was = pairs.get(k);
    if (was) ways.push([was, e.bench]); else pairs.set(k, e.bench);
  }
  const out = new Set([id]);
  for (let n = 0; n < out.size;) { n = out.size; for (const [a, b] of ways) if (a && b && a !== b && (out.has(a) || out.has(b))) { out.add(a); out.add(b); } }
  return out;
}
/* link planes by pair name, in bench order: the first two of a name are partners */
export function linkPairs() {
  const m = new Map();
  for (const e of project.elements) if (e.type === 'link') { if (!m.has(e.pair)) m.set(e.pair, []); m.get(e.pair).push(e); }
  return m;
}
export function linkPartner(el) {
  const L = linkPairs().get(el.pair) || [];
  const i = L.indexOf(el);
  return i === 0 && L.length > 1 ? L[1] : i === 1 ? L[0] : null;
}

