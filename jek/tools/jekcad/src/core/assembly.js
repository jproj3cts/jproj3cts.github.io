import { sketchId } from './sketch.js';

/* ==========================================================================
   An assembly: parts of the document's Part Studios put together. Each instance is a part (its studio's tab, the
   part's id) and where it is: p, a place, and q, a turn (a quaternion x, y, z, w); world = turn(local) + p. A mate
   joins two instances by a connector on each: a point o and two axes z and x, in the part's own coordinates,
   found on a face (its middle and its normal; a round face's axis). The kinds of mate are what they leave free:
     fastened     nothing
     revolute     turning about z
     slider       sliding along z
     cylindrical  turning about z and sliding along it
     planar       sliding in the plane square to z, and turning about z
   The connectors' z axes meet head on (two faces laid one on the other), or the same way with flip.
   Pure: no page, no kernel. The solver moves the instances that are not fixed until every mate holds.
   ========================================================================== */
export const MATE_KINDS = ['fastened', 'revolute', 'slider', 'cylindrical', 'planar'];
export const MATE_NAMES = { fastened: 'Fastened', revolute: 'Revolute', slider: 'Slider', cylindrical: 'Cylindrical', planar: 'Planar' };
const asmFin3 = (v, d) => (Array.isArray(v) && v.length >= 3 && v.slice(0, 3).every(Number.isFinite) ? v.slice(0, 3).map(Number) : d.slice());
const asmStr = (v, n) => typeof v === 'string' && v.length > 0 && v.length <= n;
const asmUnit = v => { const L = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / L, v[1] / L, v[2] / L]; };
const asmCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const asmDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/* ---------- turns ---------- */
export const qnormal = q => { const L = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / L, q[1] / L, q[2] / L, q[3] / L]; };
export const qtimes = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qturn = (q, v) => { const u = [q[0], q[1], q[2]], t = asmCross(u, v).map(x => 2 * x), c = asmCross(u, t); return [v[0] + q[3] * t[0] + c[0], v[1] + q[3] * t[1] + c[1], v[2] + q[3] * t[2] + c[2]]; };
/* a turn about an axis (a unit vector) by an angle, radians; and the turn a small vector w stands for (about w, by its length) */
export const qabout = (ax, an) => { const s = Math.sin(an / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(an / 2)]; };
const asmQvec = w => { const an = Math.hypot(w[0], w[1], w[2]); return an < 1e-14 ? [0, 0, 0, 1] : qabout([w[0] / an, w[1] / an, w[2] / an], an); };
/* a turn as angles about x, y, z (degrees, applied in that order), and back: what the panel shows and takes */
export const qFromEuler = e => { const r = Math.PI / 180; return qnormal(qtimes(qabout([0, 0, 1], e[2] * r), qtimes(qabout([0, 1, 0], e[1] * r), qabout([1, 0, 0], e[0] * r)))); };
export function qToEuler(q) {
  const [x, y, z, w] = q, d = 180 / Math.PI, s = Math.max(-1, Math.min(1, 2 * (w * y - z * x)));
  return [Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y)) * d, Math.asin(s) * d, Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z)) * d];
}
/* a point, and a direction, of a part where its instance puts them */
export const placed = (I, v) => { const r = qturn(I.q, v); return [r[0] + I.p[0], r[1] + I.p[1], r[2] + I.p[2]]; };
export const turned3 = (I, v) => qturn(I.q, v);

/* ---------- the document's assembly, checked ---------- */
function asmConn(c) {
  if (!c || typeof c !== 'object' || !asmStr(c.inst, 40)) return null;
  const z = asmUnit(asmFin3(c.z, [0, 0, 1]));
  let x = asmFin3(c.x, [1, 0, 0]); x = [0, 1, 2].map(i => x[i] - z[i] * asmDot(x, z));
  if (Math.hypot(...x) < 1e-9) x = Math.abs(z[2]) < 0.9 ? asmCross([0, 0, 1], z) : [1, 0, 0];
  // (leaf: on a sub-assembly, the path of the part in it the connector is on; o, z and x are in the sub-assembly's frame)
  return Object.assign({ inst: c.inst, o: asmFin3(c.o, [0, 0, 0]), z, x: asmUnit(x) }, asmStr(c.leaf, 400) ? { leaf: c.leaf } : {}, asmStr(c.face, 160) ? { face: c.face } : {}, c.round ? { round: true } : {}, c.on === 'edge' || c.on === 'vertex' ? { on: c.on } : {});
}
export function normAsm(a, n) {
  a = a && typeof a === 'object' ? a : {};
  const ids = new Set(), instances = [];
  for (const I of (Array.isArray(a.instances) ? a.instances : []).slice(0, 500)) {
    // an instance is of a Part Studio's part, or (asm) of another Assembly tab, a sub-assembly that moves as one
    if (!I || (!asmStr(I.asm, 40) && (!asmStr(I.studio, 40) || !asmStr(I.part, 80)))) continue;
    const id = asmStr(I.id, 40) && !ids.has(I.id) && !I.id.includes('/') ? I.id : sketchId('i'); ids.add(id);
    const q = Array.isArray(I.q) && I.q.length === 4 && I.q.every(Number.isFinite) && Math.hypot(...I.q) > 1e-9 ? qnormal(I.q.map(Number)) : [0, 0, 0, 1];
    instances.push(Object.assign({ id }, asmStr(I.asm, 40) ? { asm: I.asm } : { studio: I.studio, part: I.part }, { p: asmFin3(I.p, [0, 0, 0]), q }, asmStr(I.name, 80) ? { name: I.name } : {}, I.fixed ? { fixed: true } : {}, I.hidden ? { hidden: true } : {}));
  }
  const mids = new Set(), mates = [];
  for (const m of (Array.isArray(a.mates) ? a.mates : []).slice(0, 1000)) {
    if (!m || !MATE_KINDS.includes(m.t)) continue;
    const A = asmConn(m.a), B = asmConn(m.b);
    if (!A || !B || A.inst === B.inst || !ids.has(A.inst) || !ids.has(B.inst)) continue;
    const id = asmStr(m.id, 40) && !mids.has(m.id) ? m.id : sketchId('m'); mids.add(id);
    mates.push(Object.assign({ id, t: m.t, name: asmStr(m.name, 80) ? m.name : MATE_NAMES[m.t] + ' ' + (mates.filter(x => x.t === m.t).length + 1), a: A, b: B }, m.flip ? { flip: true } : {}, m.suppressed ? { suppressed: true } : {},
      // an offset between the two connectors (along the second's axis), and limits on what the mate leaves free
      Number.isFinite(m.off) && m.off !== 0 && (m.t === 'fastened' || m.t === 'revolute' || m.t === 'planar') ? { off: +m.off } : {},
      Number.isFinite(m.lo) && (m.t === 'slider' || m.t === 'cylindrical' || m.t === 'revolute') ? { lo: +m.lo } : {}, Number.isFinite(m.hi) && (m.t === 'slider' || m.t === 'cylindrical' || m.t === 'revolute') ? { hi: +m.hi } : {}));
  }
  return { id: asmStr(a.id, 40) ? a.id : sketchId('t'), kind: 'assembly', name: asmStr(a.name, 120) && a.name.trim() ? a.name : 'Assembly ' + (n || 1), instances, mates };
}

/* ---------- sub-assemblies ---------- */
/* every part an assembly shows, through its sub-assemblies: its id (the path of instance ids, joined by '/'), the
   instance at the top it moves with, its studio and part, where it is (a sub-assembly's place and turn put on the
   parts in it), and whether it is hidden (or in a hidden sub-assembly). tabOf(id) finds a tab. base: where the
   assembly itself is (a sub-assembly's frame); none at the top. */
export function asmLeaves(A, tabOf, base, path, hiddenUp, depth) {
  const out = [];
  if (!A || !Array.isArray(A.instances) || (depth || 0) > 8) return out;
  for (const I of A.instances) {
    const p = base ? placed(base, I.p) : I.p.slice(), q = base ? qnormal(qtimes(base.q, I.q)) : I.q.slice(), id = path ? path + '/' + I.id : I.id, hidden = !!hiddenUp || !!I.hidden;
    if (I.asm) { const S = tabOf(I.asm); if (S && S.kind === 'assembly') out.push(...asmLeaves(S, tabOf, { p, q }, id, hidden, (depth || 0) + 1)); continue; }
    out.push({ id, top: id.split('/')[0], studio: I.studio, part: I.part, p, q, hidden, name: I.name || null, sub: id.includes('/') });
  }
  return out;
}
/* whether assembly A has assembly id among its sub-assemblies, at any depth (or is it): what may not go into it */
export function asmHolds(A, id, tabOf, depth) {
  if (!A || (depth || 0) > 8) return false;
  if (A.id === id) return true;
  return (A.instances || []).some(I => I.asm && (I.asm === id || asmHolds(tabOf(I.asm), id, tabOf, (depth || 0) + 1)));
}
/* where a part of a sub-assembly is in the sub-assembly's own frame (its leaf, by path from the instance) */
export function leafInSub(I, leafId, tabOf) {
  if (!I || !I.asm) return null;
  return asmLeaves(tabOf(I.asm), tabOf, null, I.id).find(L => L.id === leafId) || null;
}

/* ---------- a connector from a face of a part's mesh ----------
   M: the mesh the kernel sends (pos, nrm, idx, faceGroups, faceKinds, faceNames). A flat face: its middle, z its
   normal (out of the part). A round one (a hole's wall, a pin's side): a point on its axis, half way along, z along
   the axis. In the part's own coordinates. */
export function faceConnector(M, face) {
  const from = M.faceGroups[2 * face], cnt = M.faceGroups[2 * face + 1];
  if (!(cnt >= 3)) return null;
  const V = i => [M.pos[3 * i], M.pos[3 * i + 1], M.pos[3 * i + 2]], N = i => [M.nrm[3 * i], M.nrm[3 * i + 1], M.nrm[3 * i + 2]];
  let A = 0; const c = [0, 0, 0], nm = [0, 0, 0], used = new Set();
  for (let k = from; k + 2 < from + cnt; k += 3) {
    const a = V(M.idx[k]), b = V(M.idx[k + 1]), d = V(M.idx[k + 2]), cr = asmCross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]), ar = Math.hypot(...cr) / 2;
    A += ar; for (let i = 0; i < 3; i++) { c[i] += ar * (a[i] + b[i] + d[i]) / 3; }
    const n0 = N(M.idx[k]); for (let i = 0; i < 3; i++) nm[i] += ar * n0[i];
    used.add(M.idx[k]); used.add(M.idx[k + 1]); used.add(M.idx[k + 2]);
  }
  if (!(A > 0)) return null;
  const mid = c.map(v => v / A), kind = M.faceKinds ? M.faceKinds[face] : 'plane', name = M.faceNames ? M.faceNames[face] : undefined;
  const frame = (o, z, round) => { z = asmUnit(z); const x = asmUnit(Math.abs(z[2]) < 0.9 ? asmCross([0, 0, 1], z) : [1, 0, 0]); return Object.assign({ o, z, x }, name ? { face: name } : {}, round ? { round: true } : {}); };
  if (kind === 'plane' || Math.hypot(...nm) / A > 0.999) return frame(mid, nm, false);
  // a round face: its axis is square to every normal (the direction the normals have least of); a point on it is
  // each corner less the radius along its normal
  const ix = [...used], S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const i of ix) { const n0 = N(i); for (let r = 0; r < 3; r++) for (let s = 0; s < 3; s++) S[r][s] += n0[r] * n0[s]; }
  // the least direction: what is left of a vector after the two greater ones are taken out (power steps on the rest)
  const big = M0 => { let v = [1, 0.7, 0.3]; for (let k = 0; k < 60; k++) { v = asmUnit([0, 1, 2].map(r => asmDot(M0[r], v))); } return v; };
  const v1 = big(S), l1 = asmDot(v1, [0, 1, 2].map(r => asmDot(S[r], v1))), S2 = S.map((row, r) => row.map((x, s) => x - l1 * v1[r] * v1[s])), v2 = big(S2);
  const ax = asmUnit(asmCross(v1, v2));
  if (!(Math.hypot(...asmCross(v1, v2)) > 1e-6)) return frame(mid, nm, false);
  const u = asmUnit(asmCross(ax, Math.abs(ax[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), w = asmCross(ax, u);
  // least squares for the centre (cu, cw) and the radius r: (p − r n)·u = cu, (p − r n)·w = cw
  let n2 = 0, su = 0, sw = 0, snu = 0, snw = 0, spn = 0, cnt2 = 0;
  for (const i of ix) { const p = V(i), n0 = N(i), pu = asmDot(p, u), pw = asmDot(p, w), nu = asmDot(n0, u), nw = asmDot(n0, w); su += pu; sw += pw; snu += nu; snw += nw; n2 += nu * nu + nw * nw; spn += pu * nu + pw * nw; cnt2++; }
  const den = n2 - (snu * snu + snw * snw) / cnt2, r = Math.abs(den) > 1e-12 ? (spn - (su * snu + sw * snw) / cnt2) / den : 0;
  const cu = (su - r * snu) / cnt2, cw = (sw - r * snw) / cnt2, hgt = asmDot(mid, ax);
  // (the axis the way that is mostly up, so two holes drilled the same way have axes the same way)
  const zz = (Math.abs(ax[2]) > 1e-6 ? ax[2] : Math.abs(ax[1]) > 1e-6 ? ax[1] : ax[0]) < 0 ? ax.map(v => -v) : ax;
  return frame([0, 1, 2].map(i => u[i] * cu + w[i] * cw + ax[i] * hgt), zz, true);
}

/* a connector on an edge: a straight one's middle, z along it; a round one's centre, z its axis; and on a corner:
   the corner itself, z the part's own z. M.seg holds each edge's steps (edgeGroups: where each edge's begin, and how many) */
export function edgeConnector(M, edge) {
  const from = M.edgeGroups[2 * edge], cnt = M.edgeGroups[2 * edge + 1];
  if (!(cnt >= 1)) return null;
  const P = [[M.seg[from * 6], M.seg[from * 6 + 1], M.seg[from * 6 + 2]]];
  for (let k = from; k < from + cnt; k++) P.push([M.seg[k * 6 + 3], M.seg[k * 6 + 4], M.seg[k * 6 + 5]]);
  const a = P[0], b = P[P.length - 1], sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const frame = (o, z, round) => { z = asmUnit(z); const x = asmUnit(Math.abs(z[2]) < 0.9 ? asmCross([0, 0, 1], z) : [1, 0, 0]); return Object.assign({ o, z, x, on: 'edge' }, round ? { round: true } : {}); };
  const kind = M.edgeKinds ? M.edgeKinds[edge] : 'line';
  if (kind === 'circle' && P.length >= 4) {
    // the circle through three of its points: its centre, and its axis square to them
    const p0 = P[0], p1 = P[Math.floor((P.length - 1) / 3)], p2 = P[Math.floor(2 * (P.length - 1) / 3)], u = sub(p1, p0), v = sub(p2, p0), n = asmCross(u, v), n2 = asmDot(n, n);
    if (n2 > 1e-18) {
      const c = asmCross(n, u).map((x, i) => (x * asmDot(v, v) + asmCross(v, n)[i] * asmDot(u, u)) / (2 * n2));
      const zz = (Math.abs(n[2]) > 1e-9 ? n[2] : Math.abs(n[1]) > 1e-9 ? n[1] : n[0]) < 0 ? n.map(x => -x) : n;
      return frame([p0[0] + c[0], p0[1] + c[1], p0[2] + c[2]], zz, true);
    }
  }
  if (kind === 'line' || P.length === 2) return frame([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], sub(b, a), false);
  const m = Math.floor(P.length / 2);
  return frame(P[m], sub(P[Math.min(P.length - 1, m + 1)], P[Math.max(0, m - 1)]), false);
}
/* does a connector (o, z) still stand on an edge that is neither straight nor round: on one of its steps as drawn
   (3 % of a step's length allows for the curve between its ends), and along it. put moves a point of the part to
   where o and z are given. How finely the edge is drawn sets where the middle of it is taken to be, so a mate made
   on it earlier keeps the place it has while that place is on the edge */
export function onEdge(M, edge, o, z, put) {
  const from = M.edgeGroups[2 * edge], cnt = M.edgeGroups[2 * edge + 1], at = k => { const q = [M.seg[3 * k], M.seg[3 * k + 1], M.seg[3 * k + 2]]; return put ? put(q) : q; };
  for (let k = from; k < from + cnt; k++) {
    const a = at(2 * k), b = at(2 * k + 1), d = [0, 1, 2].map(i => b[i] - a[i]), l = Math.hypot(...d);
    if (!(l > 0)) continue;
    const t = Math.max(0, Math.min(1, [0, 1, 2].reduce((s, i) => s + (o[i] - a[i]) * d[i], 0) / (l * l)));
    if (Math.hypot(...[0, 1, 2].map(i => a[i] + t * d[i] - o[i])) < 0.03 * l && Math.abs(asmDot(d, z)) / l > 0.97) return true;
  }
  return false;
}
export function vertexConnector(M, v) {
  if (!(3 * v + 2 < M.verts.length)) return null;
  return { o: [M.verts[3 * v], M.verts[3 * v + 1], M.verts[3 * v + 2]], z: [0, 0, 1], x: [1, 0, 0], on: 'vertex' };
}
/* the connector a pick of a part's mesh gives (a face, an edge or a corner) */
export const pickConnector = (M, p) => (p.kind === 'face' ? faceConnector(M, p.index) : p.kind === 'edge' ? edgeConnector(M, p.index) : p.kind === 'vertex' ? vertexConnector(M, p.index) : null);

/* ---------- the mates as equations, and their solving ---------- */
/* what a limit is on: how far the first connector is along the second's axis (a slider, a cylindrical), or its turn
   about it (a revolute, degrees) */
function limited(m, IA, IB) {
  const zb0 = turned3(IB, m.b.z);
  if (m.t === 'revolute') { const xa = turned3(IA, m.a.x), xb = turned3(IB, m.b.x); return Math.atan2(asmDot(asmCross(xb, xa), zb0), asmDot(xb, xa)) * 180 / Math.PI; }
  const oa = placed(IA, m.a.o), ob = placed(IB, m.b.o);
  return asmDot([oa[0] - ob[0], oa[1] - ob[1], oa[2] - ob[2]], zb0);
}
/* where a mate that leaves a slide or a turn stands, and its limits, in words; '' for the others */
export function mateStands(m, IA, IB) {
  const turn = m.t === 'revolute';
  if (!turn && m.t !== 'slider' && m.t !== 'cylindrical') return '';
  const f = v => { const r = +v.toFixed(2); return (r === 0 ? 0 : r) + (turn ? '°' : ' mm'); }, lo = m.lo !== undefined, hi = m.hi !== undefined;
  return 'at ' + f(limited(m, IA, IB)) + (lo && hi ? ' (limits ' + f(m.lo).replace(/[^\d.-]+$/, '') + ' to ' + f(m.hi) + ')' : lo ? ' (at least ' + f(m.lo) + ')' : hi ? ' (at most ' + f(m.hi) + ')' : '');
}
/* the way a part's mates leave it to slide, if it is along one line (a slider or a cylindrical mate, or several along
   the same line, and no other kind): that line's direction, or null. The other part of each must be held still: fixed, or fastened to one that is. */
export function slideAxis(asm, id) {
  const by = new Map(asm.instances.map(I => [I.id, I]));
  const held = (k, seen) => { const I = by.get(k); return !!I && (!!I.fixed || (!seen.has(k) && !!seen.add(k) && asm.mates.some(m => m.t === 'fastened' && !m.suppressed && (m.a.inst === k || m.b.inst === k) && held(m.a.inst === k ? m.b.inst : m.a.inst, seen)))); };
  let e = null;
  for (const m of asm.mates) {
    if (m.suppressed || (m.a.inst !== id && m.b.inst !== id)) continue;
    const other = by.get(m.a.inst === id ? m.b.inst : m.a.inst), z = by.has(m.b.inst) && turned3(by.get(m.b.inst), m.b.z);
    if ((m.t !== 'slider' && m.t !== 'cylindrical') || !other || !held(other.id, new Set([id]))) return null;
    if (e && Math.abs(asmDot(e, z)) < 1 - 1e-6) return null;
    e = e || asmUnit(z);
  }
  return e;
}
/* which limit, if either, a mate is past: the value to hold it at, or undefined */
function limitPin(m, IA, IB) {
  if (m.lo === undefined && m.hi === undefined) return undefined;
  const v = limited(m, IA, IB);
  return m.lo !== undefined && v < m.lo - 1e-9 ? m.lo : m.hi !== undefined && v > m.hi + 1e-9 ? m.hi : undefined;
}
function mateEqs(m, IA, IB, out, pin) {
  const oa = placed(IA, m.a.o), ob = placed(IB, m.b.o), za = turned3(IA, m.a.z), zb0 = turned3(IB, m.b.z), xa = turned3(IA, m.a.x), xb = turned3(IB, m.b.x);
  // head on (a face laid on a face), or the same way; two round faces' axes run the same way unless flipped
  const same = !!(m.a.round && m.b.round) !== !!m.flip, zb = same ? zb0 : zb0.map(v => -v), W = 20;
  // (an offset is along the second connector's own axis: a gap between two faces laid one on the other)
  const off = m.off || 0, d = [oa[0] - ob[0] - off * zb0[0], oa[1] - ob[1] - off * zb0[1], oa[2] - ob[2] - off * zb0[2]], along = asmDot(d, zb);
  for (let i = 0; i < 3; i++) out.push((za[i] - zb[i]) * W);
  // a limit that is being run into: what the mate leaves free is held at the limit (pin: see solveMates)
  if (pin !== undefined) out.push((limited(m, IA, IB) - pin) * (m.t === 'revolute' ? 0.2 : 1));
  if (m.t === 'fastened' || m.t === 'slider') for (let i = 0; i < 3; i++) out.push((xa[i] - xb[i]) * W);
  if (m.t === 'fastened' || m.t === 'revolute') out.push(d[0], d[1], d[2]);
  else if (m.t === 'slider' || m.t === 'cylindrical') for (let i = 0; i < 3; i++) out.push(d[i] - along * zb[i]);
  else if (m.t === 'planar') out.push(along);
}
/* the instances moved until the mates hold. hold: [{ inst, p, w }] soft pulls of an instance's place towards p (a
   part being dragged). Changes the instances' p and q in place; { ok, err } */
export function solveMates(asm, hold) {
  // (a pull is weighed against the mates, which leaves them a little out: so the mates are then solved alone, from there)
  // A limit holds nothing while the part is inside it; a part found past one is brought back to it, and held there
  // for that solve. So the solve is done again while anything is still past a limit.
  if (hold && hold.length) solveMatesOnce(asm, hold);
  let r = solveMatesOnce(asm, null);
  const byId = new Map(asm.instances.map(I => [I.id, I]));
  for (let k = 0; k < 4 && asm.mates.some(m => !m.suppressed && byId.has(m.a.inst) && byId.has(m.b.inst) && limitPin(m, byId.get(m.a.inst), byId.get(m.b.inst)) !== undefined); k++) r = solveMatesOnce(asm, null);
  return r;
}
function solveMatesOnce(asm, hold) {
  const byId = new Map(asm.instances.map(I => [I.id, I])), mates = asm.mates.filter(m => !m.suppressed && byId.has(m.a.inst) && byId.has(m.b.inst));
  const pulls = (hold || []).filter(hd => byId.has(hd.inst));
  if (!mates.length) return { ok: true, err: 0 };
  const pins = new Map(mates.map(m => [m.id, limitPin(m, byId.get(m.a.inst), byId.get(m.b.inst))]));
  // what moves: the instances a mate (or a pull) reaches that are not fixed; if none of a group is fixed, its first is held
  const touched = new Set(mates.flatMap(m => [m.a.inst, m.b.inst]));
  let free = asm.instances.filter(I => touched.has(I.id) && !I.fixed);
  if (!asm.instances.some(I => touched.has(I.id) && I.fixed) && !pulls.length) free = free.filter(I => I.id !== mates[0].b.inst);
  const n = free.length * 6;
  if (!n) { const F0 = []; for (const m of mates) mateEqs(m, byId.get(m.a.inst), byId.get(m.b.inst), F0, pins.get(m.id)); const e0 = Math.max(0, ...F0.map(Math.abs)); return { ok: e0 < 1e-6, err: e0 }; }
  const base = free.map(I => ({ p: I.p.slice(), q: I.q.slice() }));
  const put = x => free.forEach((I, k) => { const b = base[k]; I.p = [b.p[0] + x[6 * k], b.p[1] + x[6 * k + 1], b.p[2] + x[6 * k + 2]]; I.q = qnormal(qtimes(asmQvec([x[6 * k + 3], x[6 * k + 4], x[6 * k + 5]]), b.q)); });
  const evalF = x => { put(x); const F = []; for (const m of mates) mateEqs(m, byId.get(m.a.inst), byId.get(m.b.inst), F, pins.get(m.id)); for (const hd of pulls) { const I = byId.get(hd.inst); for (let i = 0; i < 3; i++) F.push((I.p[i] - hd.p[i]) * (hd.w || 0.05)); } return F; };
  const maxAbs = F => F.reduce((s, v) => Math.max(s, Math.abs(v)), 0);
  let x = new Float64Array(n), F = evalF(x), err = maxAbs(F), lam = 1e-6;
  for (let it = 0; it < 80 && err > 1e-10; it++) {
    const m = F.length, J = Array.from({ length: m }, () => new Float64Array(n));
    for (let j = 0; j < n; j++) { const h0 = j % 6 < 3 ? 1e-6 : 1e-7, x2 = Float64Array.from(x); x2[j] += h0; const F2 = evalF(x2); for (let i = 0; i < m; i++) J[i][j] = (F2[i] - F[i]) / h0; }
    // (JᵀJ + lam) dx = −JᵀF
    const A = Array.from({ length: n }, () => new Float64Array(n)), g = new Float64Array(n);
    for (let i = 0; i < m; i++) { const r = J[i]; for (let a = 0; a < n; a++) { if (!r[a]) continue; g[a] -= r[a] * F[i]; for (let b = a; b < n; b++) A[a][b] += r[a] * r[b]; } }
    for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) A[a][b] = A[b][a];
    let done = false;
    for (let tries = 0; tries < 12 && !done; tries++) {
      const M = A.map((row, i) => { const r = Array.from(row); r[i] += lam * (1 + row[i]); r.push(g[i]); return r; });
      for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-300) continue; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < n; r++) { if (r === c) continue; const f = M[r][c] / M[c][c]; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } }
      const x2 = Float64Array.from(x); for (let i = 0; i < n; i++) x2[i] += Math.abs(M[i][i]) > 1e-300 ? M[i][n] / M[i][i] : 0;
      const F2 = evalF(x2), e2 = maxAbs(F2);
      if (e2 < err) { x = x2; F = F2; err = e2; lam = Math.max(lam / 5, 1e-12); done = true; } else lam *= 10;
    }
    if (!done) break;
    // (the turn so far is folded into the instance, so the next step's small vector stays small)
    put(x); free.forEach((I, k) => { base[k] = { p: I.p.slice(), q: I.q.slice() }; }); x = new Float64Array(n);
  }
  put(x);
  const Fm = []; for (const m of mates) mateEqs(m, byId.get(m.a.inst), byId.get(m.b.inst), Fm, pins.get(m.id));
  const em = maxAbs(Fm);
  return { ok: em < 1e-6, err: em };
}
