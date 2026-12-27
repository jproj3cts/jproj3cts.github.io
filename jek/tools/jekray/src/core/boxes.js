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
/* a cover's walls and holes, as a bench may keep them: wall { x, y, w, d, top } (its middle on the bench, its size along
   and across its own axes, the height of its lid), holes [{ side, at, v, z, r }] */
function bxCover(b) {
  const w = b.wall, fin = v => typeof v === 'number' && isFinite(v), out = {};
  if (w && typeof w === 'object' && ['x', 'y', 'w', 'd', 'top'].every(k => fin(w[k])) && w.w > 0 && w.d > 0) out.wall = { x: w.x, y: w.y, w: w.w, d: w.d, top: w.top };
  if (Array.isArray(b.holes)) out.holes = b.holes.filter(q => q && [0, 1, 2, 3, 4].includes(q.side) && fin(q.at) && fin(q.z) && fin(q.r) && q.r > 0)
    .slice(0, 64).map(q => ({ side: q.side, at: q.at, ...(q.side === 4 ? { v: fin(q.v) ? q.v : 0 } : {}), z: q.z, r: q.r }));
  return out;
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
      collapsed: b.collapsed !== false, angle: bxAngle(bxNum(b.angle, 0)), floor: Math.max(0, Math.min(1000, bxNum(b.floor, 0))), ...bxSrc(b.src, members), ...bxCover(b) });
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

/* ---------- the cover: walls the light meets, and the holes in them ----------
   A covered box is an enclosure: four walls and a lid, each a plate that takes the light that lands on it, with a round
   hole where a beam is meant to go through. The trace meets them as it meets a stop (bxWallParts: each wall is a stop
   whose plate is the wall and whose openings are its holes), so rays end on a wall, a beam loses what falls outside a
   hole, and the diffracted field has the hole as its mask.
   The holes are placed for the light as it is when the bench is edited by hand: the bench is traced with the covers
   off, and a hole is made where each beam crosses a wall (bxHoles), kept with the box. They stay where they are while
   a sweep, a script or the optimiser runs, so a beam steered off its hole meets the wall.
   Along a wall a hole is at `at` from the wall's middle, in the box's own axes (side 0: the wall at -w/2, 1: at +w/2,
   both along its depth; 2: at -d/2, 3: at +d/2, both along its width; 4: the lid, at (at, v)), at height z. */
export const BOX_RIM = 3;                                    // mm: a hole's rim round the light it is made for
/* frame { w, d, floor, top } about the box's middle; paths: the light with the covers off, each a list of
   [u, v, z, reach] in the box's axes (reach: how far the light spreads about that point: a beam's width, 0 for a ray) */
export function bxHoles(f, paths, rim = BOX_RIM) {
  const hits = [[], [], [], [], []], hw = f.w / 2, hd = f.d / 2;
  const cut = (side, a0, a1, wall, b0, b1, half, z0, z1, e0, e1) => {
    if ((a0 - wall) * (a1 - wall) >= 0) return;
    const t = (wall - a0) / (a1 - a0), b = b0 + t * (b1 - b0), z = z0 + t * (z1 - z0);
    if (Math.abs(b) < half && z > f.floor && z < f.top) hits[side].push({ b, c: z, e: e0 + t * (e1 - e0) });
  };
  for (const p of paths) for (let i = 1; i < p.length; i++) {
    const [u0, v0, z0, e0 = 0] = p[i - 1], [u1, v1, z1, e1 = 0] = p[i];
    if (![u0, v0, z0, u1, v1, z1, e0, e1].every(Number.isFinite)) continue;
    cut(0, u0, u1, -hw, v0, v1, hd, z0, z1, e0, e1); cut(1, u0, u1, hw, v0, v1, hd, z0, z1, e0, e1);
    cut(2, v0, v1, -hd, u0, u1, hw, z0, z1, e0, e1); cut(3, v0, v1, hd, u0, u1, hw, z0, z1, e0, e1);
    if ((z0 - f.top) * (z1 - f.top) < 0) {                   // up or down through the lid
      const t = (f.top - z0) / (z1 - z0), u = u0 + t * (u1 - u0), v = v0 + t * (v1 - v0);
      if (Math.abs(u) < hw && Math.abs(v) < hd) hits[4].push({ b: u, c: v, e: e0 + t * (e1 - e0) });
    }
  }
  // crossings whose discs (each its reach and a rim) overlap are one hole, round them all
  const out = [];
  hits.forEach((list, side) => {
    const groups = [];
    for (const h of list.sort((p, q) => p.b - q.b)) {
      const g = groups.find(k => h.b - h.e - rim <= k.b1 + rim && h.c - h.e - rim <= k.c1 + rim && h.c + h.e + rim >= k.c0 - rim);
      if (g) { g.b0 = Math.min(g.b0, h.b - h.e); g.b1 = Math.max(g.b1, h.b + h.e); g.c0 = Math.min(g.c0, h.c - h.e); g.c1 = Math.max(g.c1, h.c + h.e); g.hits.push(h); }
      else groups.push({ b0: h.b - h.e, b1: h.b + h.e, c0: h.c - h.e, c1: h.c + h.e, hits: [h] });
    }
    for (const g of groups) {
      const at = (g.b0 + g.b1) / 2, c = (g.c0 + g.c1) / 2, r = Math.max(...g.hits.map(h => Math.hypot(h.b - at, h.c - c) + h.e)) + rim, fix = v => +v.toFixed(4);
      out.push(side === 4 ? { side, at: fix(at), v: fix(c), z: f.top, r: fix(r) } : { side, at: fix(at), z: fix(c), r: fix(r) });
    }
  });
  return out;
}
/* a covered box's walls and lid as the trace meets them: stops, each a plate (a wall: `wall.len` long, `outer` high)
   with its holes as openings ([u along it, v up it from its middle, r]). Not parts of the bench: made for each trace
   from the box's record, on its bench tab. */
export function bxWallParts(doc) {
  const out = [], byId = new Map(bxParts(doc).map(e => [e.id, e]));
  for (const b of doc.boxes || []) {
    const W = b.wall, first = b.members.map(id => byId.get(id)).find(Boolean);
    if (!b.collapsed || !W || !first || !(W.top > b.floor)) continue;
    const a = b.angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), at = (u, v) => ({ x: W.x + c * u - s * v, y: W.y + s * u + c * v });
    const tall = W.top - b.floor, mid = (b.floor + W.top) / 2, holes = b.holes || [];
    const part = (side, pos, angle, len, outer, z, tip, open) => out.push({ id: b.id + ':wall' + side, type: 'stop', name: b.name, bench: first.bench, ...pos, angle, z, ...(tip ? { tip } : {}),
      shape: 'wall', aperture: 0, outer, offset: 0, height: 0, sep: 0, pitch: 1, count: 2, side: 1, box: b.id, wall: { len, holes: open } });
    // (a wall's own axis runs to the left of its normal: along the box's depth for the two walls across its width,
    // against its width for the two along it)
    const side = k => holes.filter(q => q.side === k);
    part(0, at(-W.w / 2, 0), b.angle, W.d, tall, mid, 0, side(0).map(q => [q.at, q.z - mid, q.r]));
    part(1, at(W.w / 2, 0), b.angle, W.d, tall, mid, 0, side(1).map(q => [q.at, q.z - mid, q.r]));
    part(2, at(0, -W.d / 2), b.angle + 90, W.w, tall, mid, 0, side(2).map(q => [-q.at, q.z - mid, q.r]));
    part(3, at(0, W.d / 2), b.angle + 90, W.w, tall, mid, 0, side(3).map(q => [-q.at, q.z - mid, q.r]));
    // the lid: a plate lying flat, its own axis along the box's depth, the other against its width
    part(4, at(0, 0), b.angle, W.d, W.w, W.top, 90, side(4).map(q => [q.v, -q.at, q.r]));
  }
  return out;
}
/* is a wall open at (u along it, v up it)? Through one of its holes, or past its edge */
export const bxWallOpen = (el, u, v) => Math.abs(u) > el.wall.len / 2 || Math.abs(v) > el.outer / 2 || !!el.wall.round && u * u + v * v > el.wall.round * el.wall.round || el.wall.holes.some(([hu, hv, r]) => (u - hu) * (u - hu) + (v - hv) * (v - hv) < r * r);
/* and how far inside an opening (positive) or onto the plate (negative) that point is: the field's mask */
export const bxWallMargin = el => (u, v) => {
  let m = Math.max(Math.abs(u) - el.wall.len / 2, Math.abs(v) - el.outer / 2);
  if (el.wall.round) m = Math.max(m, Math.hypot(u, v) - el.wall.round);            // (a round plate: a photodetector's front ring)
  for (const q of el.wall.holes) { const d = q[2] - Math.hypot(u - q[0], v - q[1]); if (d > m) m = d; }      // (asked thousands of times a trace: no list made)
  return m;
};
/* what of the boxes the light depends on: the covered ones' walls and holes */
export const bxLightKey = doc => JSON.stringify((doc.boxes || []).filter(b => b.collapsed && b.wall).map(b => [b.id, b.wall, b.angle, b.floor, b.holes || null]));
/* the holes are placed again after a change made by hand (the page says so: setBxDue), and for a covered box that has none yet */
let bxDueNow = false;
export const setBxDue = on => { bxDueNow = !!on; };
export const bxDue = doc => (doc.boxes || []).some(b => b.collapsed && b.wall && (bxDueNow || !Array.isArray(b.holes)));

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
