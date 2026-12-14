import { BEAM_Z } from './constants.js';

/* ==========================================================================
   Boxes: a group of parts under a cover, kept with the bench
   A Box is a group with more to it: its members are picked, moved, copied and turned as one (as a group's are), it can
   be covered (drawn as a closed box with only its unconnected ports on its sides), and it has a floor, a breadboard of
   its own at a height above the table: the parts of a fibre network, a circuit or a chip in it stand on that floor,
   and its free-space parts rise and fall with it. Nothing about the light is approximated: the members are the bench's
   own parts, traced as ever, covered or not.
   A box as the bench keeps it: { id, name, members: [part ids], collapsed, angle, floor } and, for one that came from
   the cloud folders or was saved to them, src { id, v, name, map }: the saved Box, the version this copy is, and which
   of the saved Box's parts each member is (map: member id -> the saved part's id), so a newer version can take the
   members' places, their fibres and wires to the rest of the bench kept.
   Plain operations on a document ({ elements, suppressed, fibres, boxes }), shared by the page and the tests.
   ========================================================================== */
export const BOX_FLOOR_T = 12.7;                            // the floor's thickness, mm: a breadboard's
export const bxClone = x => JSON.parse(JSON.stringify(x));
export const bxId = () => 'bx-' + globalThis.crypto.randomUUID();
const bxParts = doc => [...(doc.elements || []), ...(doc.suppressed || [])];
const bxAngle = a => ((a + 180) % 360 + 360) % 360 - 180;
const bxNum = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);

/* where a box came from, as a bench may keep it (nothing for a box of the bench's own) */
function bxSrc(src, members) {
  if (!src || typeof src !== 'object' || typeof src.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(src.id)) return {};
  const map = {}, m = src.map && typeof src.map === 'object' ? src.map : {};
  for (const id of members) if (typeof m[id] === 'string') map[id] = m[id].slice(0, 80);
  return { src: { id: src.id, v: Math.max(1, Math.round(bxNum(src.v, 1))), name: String(src.name || '').slice(0, 120), map } };
}
/* the boxes as a bench may keep them: each with at least one part still on the bench, a part in one box only (the
   first that names it), on one tab (its first member's) */
export function bxNorm(list, doc) {
  const byId = new Map(bxParts(doc).map(e => [e.id, e])), taken = new Set(), out = [];
  for (const b of Array.isArray(list) ? list : []) {
    if (!b || typeof b !== 'object' || !Array.isArray(b.members)) continue;
    const first = b.members.map(id => byId.get(id)).find(Boolean);
    const members = [...new Set(b.members)].filter(id => typeof id === 'string' && byId.has(id) && !taken.has(id) && byId.get(id).bench === first.bench);
    if (!members.length) continue;
    for (const id of members) taken.add(id);
    out.push({ id: typeof b.id === 'string' && b.id ? b.id.slice(0, 80) : bxId(), name: String(b.name || 'Box').slice(0, 120), members,
      collapsed: b.collapsed !== false, angle: bxAngle(bxNum(b.angle, 0)), floor: Math.max(0, Math.min(1000, bxNum(b.floor, 0))), ...bxSrc(b.src, members) });
  }
  return out;
}
export const bxMembers = (doc, box) => { const ids = new Set(box.members); return bxParts(doc).filter(e => ids.has(e.id)); };
export const bxOwner = (doc, el) => { const id = typeof el === 'string' ? el : el && el.id; return (doc.boxes || []).find(b => b.members.includes(id)) || null; };
/* a box made of these parts (those not in a box already, on the first one's tab): added to the document, returned */
export function bxMake(doc, ids, name) {
  const want = new Set(ids), free = bxParts(doc).filter(e => want.has(e.id) && !bxOwner(doc, e));
  const members = free.filter(e => e.bench === (free[0] || {}).bench).map(e => e.id);
  if (!members.length) throw new Error('Select parts that are not in a box already.');
  const b = { id: bxId(), name: String(name || 'Box').slice(0, 120), members, collapsed: true, angle: 0, floor: 0 };
  doc.boxes = (doc.boxes || []).concat(b);
  return b;
}
/* its floor put at a height: a part that stands on a floor (net(e): a fibre component, a circuit block, a chip part)
   follows it by itself; the free-space parts, each at its own height above the table, go up or down by as much */
export function bxSetFloor(doc, box, z, net) {
  const to = Math.max(0, Math.min(1000, bxNum(z, 0))), dz = to - box.floor;
  if (!dz) return 0;
  for (const e of bxMembers(doc, box)) if (!net(e)) e.z = Math.max(0, (e.z === undefined ? BEAM_Z : e.z) + dz);
  box.floor = to;
  return dz;
}
/* the ports a covered box shows: its members' ports that no fibre or wire inside the box uses */
export function bxOuterPorts(doc, box, ports) {
  const ids = new Set(box.members), inner = new Set((doc.fibres || []).filter(f => ids.has(f.a[0]) && ids.has(f.b[0])).flatMap(f => [f.a.join('#'), f.b.join('#')]));
  return bxMembers(doc, box).flatMap(e => ports(e).map((p, i) => ({ element: e, port: i, spec: p })).filter(p => !inner.has(e.id + '#' + p.port)));
}
/* copied with its parts (only a box whose every member is copied), and pasted with them under their new ids */
export const bxCopyRecords = (doc, ids) => { const s = new Set(ids); return bxClone((doc.boxes || []).filter(b => b.members.every(id => s.has(id)))); };
export function bxPasteRecords(doc, records, idMap) {
  for (const b of Array.isArray(records) ? records : []) {
    if (!b || !Array.isArray(b.members) || !b.members.every(id => idMap.has(id))) continue;
    doc.boxes = (doc.boxes || []).concat(Object.assign(bxClone(b), { id: bxId(), members: b.members.map(id => idMap.get(id)) }));
  }
  doc.boxes = bxNorm(doc.boxes, doc);
}
/* turned as one by so many degrees (the page turns the parts; the box's frame goes with them) */
export const bxTurned = (box, degs) => { box.angle = bxAngle(box.angle + degs); };

/* ---------- the holes in a cover ----------
   A cover is drawn, never traced: the light goes on through the box's parts as it does uncovered. Where it crosses a
   wall the cover is drawn with a hole, so the picture is of a box the light can get into and out of.
   frame { x0, x1, y0, y1 } in the box's own axes; paths: the rays, each a list of [u, v, z] in those axes.
   → [{ side (0: x0, 1: x1, 2: y0, 3: y1), at (along that wall), z, r }]: crossings closer than a hole's rim are one hole */
export function bxHoles(f, paths, rim = 3) {
  const hits = [[], [], [], []];
  const cut = (side, a0, a1, wall, b0, b1, lo, hi, z0, z1) => {
    if ((a0 - wall) * (a1 - wall) >= 0) return;
    const t = (wall - a0) / (a1 - a0), b = b0 + t * (b1 - b0);
    if (b > lo && b < hi) hits[side].push([b, z0 + t * (z1 - z0)]);
  };
  for (const p of paths) for (let i = 1; i < p.length; i++) {
    const [u0, v0, z0] = p[i - 1], [u1, v1, z1] = p[i];
    if (![u0, v0, z0, u1, v1, z1].every(Number.isFinite)) continue;
    cut(0, u0, u1, f.x0, v0, v1, f.y0, f.y1, z0, z1); cut(1, u0, u1, f.x1, v0, v1, f.y0, f.y1, z0, z1);
    cut(2, v0, v1, f.y0, u0, u1, f.x0, f.x1, z0, z1); cut(3, v0, v1, f.y1, u0, u1, f.x0, f.x1, z0, z1);
  }
  const out = [];
  hits.forEach((list, side) => {
    list.sort((a, b) => a[0] - b[0]);
    let g = null;
    for (const [b, z] of list) {
      if (g && b - g.hi <= 2 * rim) { g.hi = b; g.z0 = Math.min(g.z0, z); g.z1 = Math.max(g.z1, z); }
      else out.push(g = { side, lo: b, hi: b, z0: z, z1: z });
    }
  });
  return out.map(g => ({ side: g.side, at: (g.lo + g.hi) / 2, z: (g.z0 + g.z1) / 2, r: Math.max(g.hi - g.lo, g.z1 - g.z0) / 2 + rim }));
}

/* ---------- a Box saved by itself (a .jekbox: the cloud folders' tool 'jekbox') ----------
   What a copy of its parts carries (the page's clipboard form: elements, the fibres and wires among them, mates), with
   the box's own record. Put on a bench, its parts are that bench's own from then on: a copy, as a coating on a face is. */
export const BOX_FORMAT = 'jekbox';
export function bxFile(clip, box) {
  const here = new Set(clip.elements.map(e => e.id)), { src, ...own } = bxClone(box);
  return Object.assign({}, bxClone(clip), { format: BOX_FORMAT, version: 1, name: box.name, boxes: [Object.assign(own, { members: own.members.filter(id => here.has(id)) })] });
}
export function bxFileOk(d) {
  return !!d && d.format === BOX_FORMAT && Array.isArray(d.elements) && d.elements.length > 0 && Array.isArray(d.boxes) && d.boxes.length === 1
    && Array.isArray(d.boxes[0].members) && d.elements.every(e => e && typeof e.id === 'string');
}
