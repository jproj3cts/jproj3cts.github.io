import { BEAM_Z } from './constants.js';

/* Linked boxes: plain document operations, shared by the UI and tests. No optics are approximated.
   Members remain real elements. Stable template IDs, component IDs and instance IDs have separate jobs. */
const bxHeight = e => e.z === undefined ? BEAM_Z : e.z;
export const bxClone = x => JSON.parse(JSON.stringify(x));
export const bxId = () => 'bx-' + globalThis.crypto.randomUUID();
export const bxEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const BX_SKIP = new Set(['id', 'bench', 'group', 'splitFrom', 'pair', 'x', 'y', 'z', 'angle']);
const BX_BAD_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
export function bxValidate(t) {
  if (!t || t.format !== 'jek-box' || t.schema !== 1 || typeof t.id !== 'string' || !t.id || !Number.isInteger(t.revision) || t.revision < 1 || !Array.isArray(t.elements) || !t.elements.length) throw new Error('Invalid box file.');
  const ids = new Set();
  for (const e of t.elements) {
    if (!e || typeof e.id !== 'string' || !e.id || ids.has(e.id) || typeof e.type !== 'string' || !Number.isFinite(e.x) || !Number.isFinite(e.y)) throw new Error('Invalid or duplicate box component.');
    ids.add(e.id);
  }
  for (const f of t.fibres || []) if (!Array.isArray(f.a) || !Array.isArray(f.b) || !ids.has(f.a[0]) || !ids.has(f.b[0]) || !Number.isInteger(f.a[1]) || f.a[1] < 0 || !Number.isInteger(f.b[1]) || f.b[1] < 0) throw new Error('Invalid internal connection.');
  return bxClone(t);
}
export function bxCapture(doc, ids, name, id = bxId(), revision = 1) {
  const wanted = new Set(ids), elements = doc.elements.filter(e => wanted.has(e.id));
  if (!elements.length) throw new Error('Select at least one component.');
  const groups = new Set(elements.map(e => e.group).filter(Boolean));
  const t = { format: 'jek-box', schema: 1, id, revision, name: String(name || 'Untitled Box').slice(0, 120), elements: bxClone(elements),
    fibres: bxClone((doc.fibres || []).filter(f => wanted.has(f.a[0]) && wanted.has(f.b[0]))),
    assemblies: bxClone((doc.assemblies || []).filter(a => groups.has(a.id) && doc.elements.filter(e => e.group === a.id).every(e => wanted.has(e.id)))),
    mates: bxClone((doc.mates || []).filter(m => wanted.has(m.a.el) && wanted.has(m.b.el))), library: bxClone(doc.library || []), mods: bxClone(doc.mods || []) };
  // A referenced split source must travel with the box; otherwise retain no accidental link to another experiment.
  for (const e of t.elements) if (e.splitFrom && !wanted.has(e.splitFrom)) throw new Error('Include the source referenced by ' + e.name + ' before creating this box.');
  return bxValidate(t);
}
const bxAllElements = doc => [...doc.elements, ...(doc.suppressed || [])];
export const bxMembers = (doc, box) => bxAllElements(doc).filter(e => Object.values(box.map).includes(e.id));
export const bxOwner = (doc, el) => (doc.boxes || []).find(b => Object.values(b.map || {}).includes(typeof el === 'string' ? el : el.id));
// References only: names and user-authored text must never be remapped as IDs.
export function bxRemap(value, map, key = '') {
  if (typeof value === 'string') return ['id', 'group', 'splitFrom', 'el', 'ref'].includes(key) && map[value] ? map[value] : value;
  if (Array.isArray(value)) {
    if (['a', 'b'].includes(key) && typeof value[0] === 'string') return [map[value[0]] || value[0], ...value.slice(1)];
    return value.map(v => bxRemap(v, map, key));
  }
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).filter(([k]) => !BX_BAD_KEYS.has(k)).map(([k, v]) => [k, bxRemap(v, map, k)]));
  return value;
}
export function bxAttach(doc, t, map = null, instanceId = bxId()) {
  const m = map || Object.fromEntries(t.elements.map(e => [e.id, e.id]));
  const b = { instanceId, templateId: t.id, revision: t.revision, name: t.name, map: m, collapsed: true,
    template: bxClone(t), baseline: bxClone(bxAllElements(doc).filter(e => Object.values(m).includes(e.id))) };
  doc.boxes = (doc.boxes || []).filter(x => bxMembers(doc, x).length && !Object.values(x.map).some(id => Object.values(m).includes(id)));
  doc.boxes.push(b);
  return b;
}
export function bxPlace(doc, raw, at = { x: 0, y: 0 }, bench = doc.tab, idfn = bxId) {
  const t = bxValidate(raw), iid = idfn(), map = Object.fromEntries(t.elements.map(e => [e.id, idfn()]));
  for (const e of t.elements) if (e.group && !map[e.group]) map[e.group] = idfn();
  const cx = t.elements.reduce((s, e) => s + e.x, 0) / t.elements.length, cy = t.elements.reduce((s, e) => s + e.y, 0) / t.elements.length;
  const dx = at.x - cx, dy = at.y - cy, made = t.elements.map(e => {
    const v = bxRemap(e, map); v.bench = bench; v.x += dx; v.y += dy;
    if (v.pair) v.pair = iid + ':' + v.pair;
    return v;
  });
  doc.elements.push(...made);
  doc.fibres = (doc.fibres || []).concat((t.fibres || []).map(f => { const v = bxRemap(f, map); v.id = idfn(); for (const p of v.path || []) { p.x += dx; p.y += dy; } return v; }));
  doc.assemblies = (doc.assemblies || []).concat(bxRemap(t.assemblies || [], map));
  doc.mates = (doc.mates || []).concat(bxRemap(t.mates || [], map).map(m => ({ ...m, id: idfn() })));
  for (const key of ['library', 'mods']) {
    doc[key] = doc[key] || [];
    for (const x of t[key] || []) if (!doc[key].some(y => (x.id && y.id === x.id) || (x.name && y.name === x.name) || bxEqual(x, y))) doc[key].push(bxClone(x));
  }
  return bxAttach(doc, t, Object.fromEntries(t.elements.map(e => [e.id, map[e.id]])), iid);
}
export function bxOverrides(doc, b) {
  const out = {}, pose = bxPose(doc, b);
  for (const [cid, eid] of Object.entries(b.map)) {
    const e = bxAllElements(doc).find(x => x.id === eid), old = b.baseline.find(x => x.id === eid);
    if (!e || !old) continue;
    const d = {};
    for (const k of new Set([...Object.keys(e), ...Object.keys(old)])) if (!BX_SKIP.has(k) && !BX_BAD_KEYS.has(k) && !bxEqual(e[k], old[k])) d[k] = e[k] === undefined ? { remove: true } : { value: bxClone(e[k]) };
    // Pose of the whole box is not an override. Relative component adjustments are.
    const ux = pose.c * (e.x - pose.dx) + pose.s * (e.y - pose.dy), uy = -pose.s * (e.x - pose.dx) + pose.c * (e.y - pose.dy);
    const deltas = { x: ux - old.x, y: uy - old.y, z: bxHeight(e) - pose.dz - bxHeight(old), angle: bxAngle((e.angle || 0) - pose.a - (old.angle || 0)) };
    for (const [k, delta] of Object.entries(deltas)) if (Math.abs(delta) > 1e-4) d[k] = { delta };
    if (Object.keys(d).length) out[cid] = d;
  }
  return out;
}
// A rigid 2D move of the instance is separate from its parameter overrides.
const bxAngle = a => ((a + 180) % 360 + 360) % 360 - 180;
function bxPose(doc, b) {
  const pairs = b.baseline.map(old => ({ old, cur: bxAllElements(doc).find(e => e.id === old.id) })).filter(p => p.cur);
  const identity = { c: 1, s: 0, a: 0, dx: 0, dy: 0, dz: 0 };
  const candidates = [identity, ...pairs.map(({ old, cur }) => {
    const a = bxAngle((cur.angle || 0) - (old.angle || 0)), r = a * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    return { c, s, a, dx: cur.x - c * old.x + s * old.y, dy: cur.y - s * old.x - c * old.y, dz: bxHeight(cur) - bxHeight(old) };
  })];
  const score = p => pairs.reduce((n, { old, cur }) => n + (Math.hypot(cur.x - (p.c * old.x - p.s * old.y + p.dx), cur.y - (p.s * old.x + p.c * old.y + p.dy)) < 1e-3 && Math.abs(bxAngle((cur.angle || 0) - (old.angle || 0) - p.a)) < 1e-3 && Math.abs(bxHeight(cur) - bxHeight(old) - p.dz) < 1e-3 ? 1 : 0), 0);
  // Prefer no box motion on a tie: editing one of two components must not move the other.
  let best = identity, bestScore = score(identity);
  for (const p of candidates) { const n = score(p); if (n > bestScore) { best = p; bestScore = n; } }
  return best;
}
// Orientation relative to the saved template, including rotations already absorbed into a refreshed baseline.
export function bxRotation(doc, b) {
  const seed = b.template.elements.find(e => b.baseline.some(v => v.id === b.map[e.id]));
  const base = seed && b.baseline.find(e => e.id === b.map[seed.id]);
  return bxAngle((base?.angle || 0) - (seed?.angle || 0) + bxPose(doc, b).a);
}
export function bxRefresh(doc, b, raw, ports = null, reset = false) {
  const t = bxValidate(raw);
  if (t.id !== b.templateId) throw new Error('Box identity mismatch.');
  const over = reset ? {} : bxOverrides(doc, b), pose = bxPose(doc, b), oldIds = new Set(Object.values(b.map)), map = { ...b.map };
  // Find the transform from template coordinates to the baseline, then compose the instance's move.
  const seed = b.template.elements.find(e => map[e.id] && b.baseline.some(v => v.id === map[e.id]));
  if (!seed) throw new Error('Box has no surviving anchor.');
  const baseline = b.baseline.find(e => e.id === map[seed.id]), a0 = (baseline.angle || 0) - (seed.angle || 0), r0 = a0 * Math.PI / 180, c0 = Math.cos(r0), s0 = Math.sin(r0);
  const tx = baseline.x - c0 * seed.x + s0 * seed.y, ty = baseline.y - s0 * seed.x - c0 * seed.y, z0 = bxHeight(baseline) - bxHeight(seed);
  const turn = p => { const x = c0 * p.x - s0 * p.y + tx, y = s0 * p.x + c0 * p.y + ty; return [pose.c * x - pose.s * y + pose.dx, pose.s * x + pose.c * y + pose.dy]; };
  for (const e of t.elements) if (!map[e.id]) map[e.id] = bxId();
  for (const e of t.elements) if (e.group && !map[e.group]) {
    const old = b.template.elements.find(x => x.group === e.group), live = old && b.baseline.find(x => x.id === b.map[old.id]);
    map[e.group] = live && live.group || bxId();
  }
  const bench = baseline.bench, made = t.elements.map(e => {
    const v = bxRemap(e, map); [v.x, v.y] = turn(e); v.angle = (e.angle || 0) + a0 + pose.a; v.bench = bench;
    if (e.z !== undefined || z0 || pose.dz) v.z = bxHeight(e) + z0 + pose.dz;
    if (e.pair) v.pair = b.instanceId + ':' + e.pair;
    return v;
  }), clean = bxClone(made);
  for (const e of t.elements) {
    const changes = over[e.id] || {}, v = made.find(x => x.id === map[e.id]);
    for (const [k, change] of Object.entries(changes)) {
      if (change.delta !== undefined) continue;
      if (change.remove) delete v[k]; else v[k] = bxClone(change.value);
    }
    const dx = changes.x?.delta || 0, dy = changes.y?.delta || 0;
    v.x += pose.c * dx - pose.s * dy; v.y += pose.s * dx + pose.c * dy;
    if (changes.z) v.z = bxHeight(v) + changes.z.delta;
    if (changes.angle) v.angle = bxAngle(v.angle + changes.angle.delta);
  }
  const external = (doc.fibres || []).filter(f => oldIds.has(f.a[0]) !== oldIds.has(f.b[0]));
  for (const f of external) for (const end of [f.a, f.b]) if (oldIds.has(end[0])) {
    const e = made.find(x => x.id === end[0]), was = doc.elements.find(x => x.id === end[0]);
    if (!e || ports && (!ports(e)[end[1]] || !bxEqual(ports(was)[end[1]], ports(e)[end[1]]))) throw new Error('A connected external port would be removed or changed (' + (was && was.name || end[0]) + '). Disconnect or repair that connection first.');
  }
  const oldGroups = new Set(b.baseline.map(e => e.group).filter(Boolean));
  doc.elements = doc.elements.filter(e => !oldIds.has(e.id)).concat(made);
  doc.fibres = (doc.fibres || []).filter(f => !(oldIds.has(f.a[0]) && oldIds.has(f.b[0]))).concat((t.fibres || []).map(f => { const v = bxRemap(f, map); v.id = bxId(); for (const p of v.path || []) { [p.x, p.y] = turn(p); for (const k of ['h1', 'h2']) if (p[k]) { const r = (a0 + pose.a) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), [x, y] = p[k]; p[k] = [c * x - s * y, s * x + c * y]; } } return v; }));
  doc.assemblies = (doc.assemblies || []).filter(a => !oldGroups.has(a.id)).concat(bxRemap(t.assemblies || [], map));
  doc.mates = (doc.mates || []).filter(m => !(oldIds.has(m.a.el) && oldIds.has(m.b.el))).concat(bxRemap(t.mates || [], map).map(m => ({ ...m, id: bxId() })));
  for (const key of ['library', 'mods']) {
    doc[key] ||= [];
    for (const item of t[key] || []) if (!doc[key].some(v => (item.id && v.id === item.id) || (item.name && v.name === item.name) || bxEqual(v, item))) doc[key].push(bxClone(item));
  }
  Object.assign(b, { name: t.name, revision: t.revision, template: bxClone(t), baseline: clean, map: Object.fromEntries(t.elements.map(e => [e.id, map[e.id]])) });
  return { removedOverrides: Object.keys(over).filter(id => !t.elements.some(e => e.id === id)) };
}
export function bxSync(doc, templates, ports) {
  const changes = [], errors = [];
  for (const b of doc.boxes || []) {
    const t = templates.find(t => t.id === b.templateId);
    if (t && t.revision > b.revision) {
      try { const result = bxRefresh(doc, b, t, ports); changes.push({ instanceId: b.instanceId, ...result }); }
      catch (err) { errors.push({ instanceId: b.instanceId, message: err.message }); }
    }
  }
  return { changes, errors };
}
export function bxImpact(experiments, id) {
  return experiments.flatMap(e => { const instances = (e.data.boxes || []).filter(b => b.templateId === id); return instances.length ? [{ id: e.id, name: e.name, count: instances.length }] : []; });
}
export function bxOuterPorts(doc, b, ports) {
  const ids = new Set(Object.values(b.map)), internal = new Set((doc.fibres || []).filter(f => ids.has(f.a[0]) && ids.has(f.b[0])).flatMap(f => [f.a.join('#'), f.b.join('#')]));
  return bxMembers(doc, b).flatMap(e => ports(e).map((p, i) => ({ element: e, port: i, spec: p })).filter(p => !internal.has(e.id + '#' + p.port)));
}
export function bxCopyRecords(doc, ids) {
  const s = new Set(ids);
  return bxClone((doc.boxes || []).filter(b => Object.values(b.map).every(id => s.has(id))));
}
export function bxPasteRecords(doc, records, elementMap, sourceElements = []) {
  for (const b of records || []) {
    if (!Object.values(b.map).every(id => elementMap.has(id))) continue;
    const c = bxClone(b); c.instanceId = bxId();
    c.map = Object.fromEntries(Object.entries(b.map).map(([k, v]) => [k, elementMap.get(v)]));
    // Carry parameter overrides, remapping the baseline pose by the paste displacement.
    c.baseline = b.baseline.map(e => { const n = bxClone(e); n.id = elementMap.get(e.id); const live = doc.elements.find(x => x.id === n.id); if (live) { const source = sourceElements.find(x => x.id === e.id) || e; n.x += live.x - source.x; n.y += live.y - source.y; n.angle = (n.angle || 0) + (live.angle || 0) - (source.angle || 0); n.bench = live.bench; n.group = live.group; } return n; });
    doc.boxes = (doc.boxes || []).concat(c);
  }
}
