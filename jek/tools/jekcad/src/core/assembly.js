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
  // (back: its x is the opposite of the one its face or edge gives, chosen when the mate was made: wayRound)
  // (leaf: on a sub-assembly, the path of the part in it the connector is on; o, z and x are in the sub-assembly's frame)
  return Object.assign({ inst: c.inst, o: asmFin3(c.o, [0, 0, 0]), z, x: asmUnit(x) }, asmStr(c.leaf, 400) ? { leaf: c.leaf } : {}, asmStr(c.face, 160) ? { face: c.face } : {}, c.round ? { round: true } : {}, c.on === 'edge' || c.on === 'vertex' ? { on: c.on } : {}, c.back ? { back: true } : {});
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
/* a turn's angle in degrees brought to within half a turn of 0 */
const asmHalf = v => v - 360 * Math.round(v / 360);
/* how far a mate is past the nearer of its limits (0: inside them). A turn's limits are met by the turn itself or by
   the same turn a full turn on or back, and the nearer one is the nearer round the circle */
function overLimit(m, IA, IB) {
  if (m.lo === undefined && m.hi === undefined) return 0;
  const v = limited(m, IA, IB), turn = m.t === 'revolute';
  const over = x => (m.lo !== undefined && x < m.lo - 1e-9 ? x - m.lo : m.hi !== undefined && x > m.hi + 1e-9 ? x - m.hi : 0);
  return (turn ? [v, v + 360, v - 360] : [v]).map(over).reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
}
/* which limit, if either, a mate is past: the value to hold it at, or undefined */
function limitPin(m, IA, IB) { const d = overLimit(m, IA, IB); return d ? limited(m, IA, IB) - d : undefined; }
/* do the two connectors' z axes run the same way: head on (a face laid on a face) unless flipped; two round faces'
   axes the same way unless flipped */
const mateSame = m => !!(m.a.round && m.b.round) !== !!m.flip;
/* a mate as equations, each 0 where it holds, put into out. rows, where given, takes how each changes as the two parts
   move: [a's place, a's turn, b's place, b's turn], a turn being a small one about the part's origin. (Worked out, not
   measured by small steps: the rounding of small steps looks like a hold on a slide or a turn the mate leaves free.) */
function mateEqs(m, IA, IB, out, pin, rows) {
  const oa = placed(IA, m.a.o), ob = placed(IB, m.b.o), za = turned3(IA, m.a.z), zb0 = turned3(IB, m.b.z), xa = turned3(IA, m.a.x), xb = turned3(IB, m.b.x);
  const zb = mateSame(m) ? zb0 : zb0.map(v => -v), W = 20, X = asmCross, no = [0, 0, 0], E = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], mul = (v, k) => v.map(x => x * k), sum = (a, b) => a.map((x, i) => x + b[i]);
  // (an offset is along the second connector's own axis: a gap between two faces laid one on the other)
  const off = m.off || 0, ab = [oa[0] - ob[0], oa[1] - ob[1], oa[2] - ob[2]], d = ab.map((v, i) => v - off * zb0[i]), along = asmDot(d, zb);
  const ra = [0, 1, 2].map(i => oa[i] - IA.p[i]), rb = [0, 1, 2].map(i => ob[i] - IB.p[i]);
  const row = (v, r) => { out.push(v); if (rows) rows.push(r()); };
  // d along a line e that stays put
  const alongE = (e, k) => [e, X(ra, e), mul(e, -1), mul(sum(X(rb, e), mul(X(zb0, e), k)), -1)];
  for (let i = 0; i < 3; i++) row((za[i] - zb[i]) * W, () => [no, mul(X(za, E[i]), W), no, mul(X(zb, E[i]), -W)]);
  // a limit that is being run into: what the mate leaves free is held at the limit (pin: see solveMates)
  if (pin !== undefined && m.t === 'revolute') row(asmHalf(limited(m, IA, IB) - pin) * 0.2, () => {
    const s = asmDot(X(xb, xa), zb0), c = asmDot(xb, xa), k = 0.2 * 180 / Math.PI / (s * s + c * c || 1);
    return [no, mul(sum(mul(X(xa, X(zb0, xb)), c), mul(X(xa, xb), -s)), k), no, mul(sum(mul(sum(X(xb, X(xa, zb0)), X(zb0, X(xb, xa))), c), mul(X(xb, xa), -s)), k)];
  });
  else if (pin !== undefined) row(limited(m, IA, IB) - pin, () => { const r = alongE(zb0, 0); return [r[0], r[1], r[2], sum(r[3], X(zb0, ab))]; });
  if (m.t === 'fastened' || m.t === 'slider') for (let i = 0; i < 3; i++) row((xa[i] - xb[i]) * W, () => [no, mul(X(xa, E[i]), W), no, mul(X(xb, E[i]), -W)]);
  if (m.t === 'fastened' || m.t === 'revolute') for (let i = 0; i < 3; i++) row(d[i], () => alongE(E[i], off));
  else if (m.t === 'slider' || m.t === 'cylindrical') for (let i = 0; i < 3; i++) row(d[i] - along * zb[i], () => { const r = alongE(sum(E[i], mul(zb, -zb[i])), off); return [r[0], r[1], r[2], sum(r[3], mul(sum(mul(X(zb, d), zb[i]), mul(X(zb, E[i]), along)), -1))]; });
  else if (m.t === 'planar') row(along, () => { const r = alongE(zb, off); return [r[0], r[1], r[2], sum(r[3], X(zb, d))]; });
}
/* the mates that count, and the parts each group of parts joined by them has */
function asmGroups(asm) {
  const byId = new Map(asm.instances.map(I => [I.id, I])), mates = asm.mates.filter(m => !m.suppressed && byId.has(m.a.inst) && byId.has(m.b.inst)), of = new Map();
  for (const m of mates) {
    const a = of.get(m.a.inst) || new Set([m.a.inst]), b = of.get(m.b.inst) || new Set([m.b.inst]);
    if (a !== b) for (const id of b) a.add(id);
    for (const id of a) of.set(id, a);
  }
  return { byId, mates, groups: [...new Set(of.values())], of };
}
/* what stays still: the parts that are fixed and, in a group with none, one: keep, if it is in the group, else the
   second part of its first mate */
function asmStill(G, keep) {
  const still = new Set([...G.of.keys()].filter(id => G.byId.get(id).fixed));
  for (const g of G.groups) if (![...g].some(id => still.has(id))) still.add(g.has(keep) ? keep : G.mates.find(m => g.has(m.b.inst)).b.inst);
  return still;
}
/* a turned by r (a turn) about the point c */
function turnAbout(I, r, c) { const v = qturn(r, [0, 1, 2].map(i => I.p[i] - c[i])); I.p = v.map((x, i) => x + c[i]); I.q = qnormal(qtimes(r, I.q)); }
/* the least turn that takes the direction u to v. Where they run opposite ways every way over is as short: over the axis x */
function leastTurn(u, v, x) {
  const c = asmCross(u, v), s = Math.hypot(...c), k = asmDot(u, v);
  return s < 1e-6 && k < 0 ? qabout(asmUnit(x), Math.PI) : s < 1e-15 ? [0, 0, 0, 1] : qabout(c.map(e => e / s), Math.atan2(s, k));
}
/* one part put where a mate has it, the mate's other part staying: turned the least, about its own origin (about: another
   point of it), then moved the least. So what the mate leaves free, a slide or a turn, stays as it was, or goes to the
   nearer limit */
function mateSet(m, IA, IB, moveA, about) {
  const I = moveA ? IA : IB, c = moveA ? m.a : m.b, turn = r => turnAbout(I, r, about ? placed(I, c.o) : I.p);
  for (let k = 0; k < 2; k++) {        // (the second time for the rounding of the first)
    const zo = moveA ? turned3(IB, m.b.z) : turned3(IA, m.a.z), z = mateSame(m) ? zo : zo.map(v => -v);
    turn(leastTurn(turned3(I, c.z), z, turned3(I, c.x)));
    if (m.t === 'fastened' || m.t === 'slider') { const x = turned3(I, c.x), xo = moveA ? turned3(IB, m.b.x) : turned3(IA, m.a.x); turn(qabout(z, Math.atan2(asmDot(asmCross(x, xo), z), asmDot(x, xo)))); }
  }
  if (m.t === 'revolute') { const d = overLimit(m, IA, IB); if (d) turn(qabout(turned3(IB, m.b.z), (moveA ? -d : d) * Math.PI / 180)); }
  const oa = placed(IA, m.a.o), ob = placed(IB, m.b.o), zb = turned3(IB, m.b.z), d = [0, 1, 2].map(i => oa[i] - ob[i] - (m.off || 0) * zb[i]), al = asmDot(d, zb);
  const slides = m.t === 'slider' || m.t === 'cylindrical', out = m.t === 'planar' ? zb.map(v => v * al) : slides ? d.map((v, i) => v - (al - overLimit(m, IA, IB)) * zb[i]) : d;
  I.p = I.p.map((v, i) => v + (moveA ? -out[i] : out[i]));
}
/* the ways round a new mate can be made, the one that turns its first part least to begin with: [{ a, flip }]. A connector's
   directions come from how its edge or face happens to run, so either end of its z and of its x will do. Two flat
   faces always meet face to face, however far that turns the part: that is what putting one on the other means; there only
   the turn about their normal is chosen. As good as each other: the plain way first */
export function waysRound(m, IA, IB) {
  const flat = c => !c.round && !c.on, out = [];
  for (const flip of flat(m.a) && flat(m.b) ? [false] : [false, true]) for (const back of [false, true]) {
    const a = Object.assign({}, m.a), I = { p: IA.p.slice(), q: IA.q.slice() };
    if (back) { a.x = a.x.map(v => -v); a.back = true; }
    mateSet(Object.assign({}, m, { a, flip, lo: undefined, hi: undefined }), I, IB, true, true);
    out.push({ a, flip, turn: 2 * Math.acos(Math.min(1, Math.abs(I.q.reduce((s, v, i) => s + v * IA.q[i], 0)))) });
  }
  return out.map((w, i) => [w, i]).sort((u, v) => (Math.abs(u[0].turn - v[0].turn) > 1e-4 ? u[0].turn - v[0].turn : u[1] - v[1])).map(([w]) => ({ a: w.a, flip: w.flip }));
}
const mateHolds = (m, IA, IB) => { const F = []; mateEqs(m, IA, IB, F, limitPin(m, IA, IB)); return F.every(v => Math.abs(v) < 1e-7); };
/* the parts put where their mates have them, one after another out from what stays still, each by one mate (one that
   holds already first): what hangs from a part goes with it. It is the whole answer unless the mates run in a loop */
function matesSet(G, still, made) {
  const holds = new Map(G.mates.map(m => [m, mateHolds(m, G.byId.get(m.a.inst), G.byId.get(m.b.inst))])), done = new Set(still), from = new Map([...done].map(id => [id, null]));
  for (;;) {
    const next = G.mates.filter(m => done.has(m.a.inst) !== done.has(m.b.inst)), m = next.find(x => holds.get(x)) || next[0];
    if (!m) return;
    const moveA = !done.has(m.a.inst), id = moveA ? m.a.inst : m.b.inst, by = moveA ? m.b.inst : m.a.inst, I = G.byId.get(id), P = G.byId.get(by), was = from.get(by), old = { p: I.p.slice(), q: I.q.slice() };
    if (was) { const r = qnormal(qtimes(P.q, [-was.q[0], -was.q[1], -was.q[2], was.q[3]])); turnAbout(I, r, was.p); I.p = I.p.map((v, i) => v + P.p[i] - was.p[i]); }
    if (!holds.get(m)) mateSet(m, G.byId.get(m.a.inst), G.byId.get(m.b.inst), moveA, m.id === made);
    done.add(id); from.set(id, was || !holds.get(m) ? old : null);
  }
}
/* the instances moved until the mates hold. hold: [{ inst, p, w, at, axes }] soft pulls of a point of an instance (at,
   in its own coordinates; its origin if not given) towards p, each way by its weight w (or axes: [[a way, its weight]]).
   made: a mate just made or changed, by its id: its first part comes to its second, turned about the place chosen on it.
   Changes the instances' p and q in place; { ok, err } */
export function solveMates(asm, hold, made) {
  const G = asmGroups(asm), pulls = (hold || []).filter(hd => G.byId.has(hd.inst)), put = P => asm.instances.forEach((I, i) => { I.p = P[i].p.slice(); I.q = P[i].q.slice(); }), now = () => asm.instances.map(I => ({ p: I.p.slice(), q: I.q.slice() }));
  if (!G.mates.length) return { ok: true, err: 0 };
  const mm = made && G.mates.find(m => m.id === made), still = asmStill(G, mm ? mm.b.inst : null);
  // (a pull is weighed against the mates, which leaves them a little out: so the mates are then solved alone, from there)
  if (pulls.length) solveMatesOnce(G, new Set([...still].filter(id => G.byId.get(id).fixed)), pulls);
  // A limit holds nothing while the part is inside it; a part found past one is brought back to it, and held there
  // for that solve. So the solve is done again while anything is still past a limit.
  const solve = () => { let r = solveMatesOnce(G, still); for (let k = 0; k < 4 && G.mates.some(m => limitPin(m, G.byId.get(m.a.inst), G.byId.get(m.b.inst)) !== undefined); k++) r = solveMatesOnce(G, still); return r; };
  const start = now();
  matesSet(G, still, made);
  const r = solve();
  if (r.ok) return r;
  // (mates in a loop that did not close from there: from where the parts were)
  const at1 = now(); put(start);
  const r2 = solve();
  if (!r2.ok && r2.err >= r.err) { put(at1); return r; }
  return r2;
}
/* the mates' equations brought to nothing together, all but the parts in still moving (Levenberg and Marquardt's way) */
function solveMatesOnce(G, still, pulls) {
  const { byId, mates } = G, free = [...G.of.keys()].filter(id => !still.has(id)).map(id => byId.get(id)), ix = new Map(free.map((I, k) => [I.id, 6 * k])), n = free.length * 6;
  const pins = new Map(mates.map(m => [m, limitPin(m, byId.get(m.a.inst), byId.get(m.b.inst))]));
  const evalF = rows => {
    const F = [];
    for (const m of mates) { const from = rows && rows.length; mateEqs(m, byId.get(m.a.inst), byId.get(m.b.inst), F, pins.get(m), rows); if (rows) for (let i = from; i < rows.length; i++) rows[i] = [[ix.get(m.a.inst), rows[i][0], rows[i][1]], [ix.get(m.b.inst), rows[i][2], rows[i][3]]]; }
    for (const hd of pulls || []) {
      const I = byId.get(hd.inst), o = placed(I, hd.at || [0, 0, 0]), d = o.map((v, i) => v - hd.p[i]), r = o.map((v, i) => v - I.p[i]);
      for (const [e, w] of hd.axes || [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(e2 => [e2, hd.w || 0.05])) { F.push(asmDot(d, e) * w); if (rows) rows.push([[ix.get(hd.inst), e.map(v => v * w), asmCross(r, e).map(v => v * w)]]); }
    }
    return F;
  };
  const maxAbs = F => F.reduce((s, v) => Math.max(s, Math.abs(v)), 0), sq = F => F.reduce((s, v) => s + v * v, 0);
  const keep = () => free.map(I => ({ p: I.p, q: I.q })), back = P => free.forEach((I, k) => { I.p = P[k].p; I.q = P[k].q; });
  const move = x => free.forEach((I, k) => { I.p = [0, 1, 2].map(i => I.p[i] + x[6 * k + i]); I.q = qnormal(qtimes(asmQvec([x[6 * k + 3], x[6 * k + 4], x[6 * k + 5]]), I.q)); });
  let F = evalF(), s0 = sq(F), lam = 1e-6, before = null;
  for (let it = 0; n && it < 120 && maxAbs(F) > 1e-10; it++) {
    const rows = [], A = Array.from({ length: n }, () => new Float64Array(n)), g = new Float64Array(n); evalF(rows);
    // (JᵀJ + lam D) dx = −JᵀF. D is the same along each axis of a part's place, and of its turn, and lam never goes
    // below 1e-6, so a way the mates leave free is not moved along
    rows.forEach((row, i) => {
      const js = [], vs = []; for (const [at, p, w] of row) if (at !== undefined) for (let k = 0; k < 3; k++) { js.push(at + k, at + 3 + k); vs.push(p[k], w[k]); }
      for (let a = 0; a < js.length; a++) { if (!vs[a]) continue; g[js[a]] -= vs[a] * F[i]; for (let b = 0; b < js.length; b++) A[js[a]][js[b]] += vs[a] * vs[b]; }
    });
    const D = new Float64Array(n); for (let a = 0; a < n; a += 3) { const t = 1 + (A[a][a] + A[a + 1][a + 1] + A[a + 2][a + 2]) / 3; D[a] = D[a + 1] = D[a + 2] = t; }
    const at0 = keep(); let done = false, gain = 0;
    for (let tries = 0; tries < 12 && !done; tries++) {
      const M = A.map((r0, i) => { const r = Array.from(r0); r[i] += lam * D[i]; r.push(g[i]); return r; });
      for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-300) continue; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < n; r++) { if (r === c) continue; const f = M[r][c] / M[c][c]; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } }
      move(M.map((r, i) => (Math.abs(r[i]) > 1e-300 ? r[n] / r[i] : 0)));
      const F2 = evalF(), s2 = sq(F2);
      if (s2 < s0) { gain = (s0 - s2) / s0; F = F2; s0 = s2; lam = Math.max(lam / 5, 1e-6); done = true; } else { back(at0); lam *= 10; }
    }
    if (done && !(pulls && gain < 1e-10)) continue;
    // (as good as it gets with a pull; a mate that holds nowhere near may only be at the top of a rise, a direction the
    // wrong way round exactly: each part turned by next to nothing, once, and gone on from there)
    if (pulls || before || maxAbs(F) < 1e-6) break;
    before = { P: keep(), F }; lam = 1e-6;
    move(Float64Array.from({ length: n }, (v, i) => (i % 6 < 3 ? 0 : 1e-4 * [0.48, 0.6, 0.64][i % 3])));
    F = evalF(); s0 = sq(F);
  }
  if (before && maxAbs(F) >= maxAbs(before.F)) { back(before.P); F = before.F; }
  const Fm = []; for (const m of mates) mateEqs(m, byId.get(m.a.inst), byId.get(m.b.inst), Fm, pins.get(m));
  const em = maxAbs(Fm);
  return { ok: em < 1e-6, err: em };
}
/* a part dragged by a point of it (at, in its own coordinates) towards the point to, as the view sees it: across is the
   view's axes, right, up and towards the eye, and how far off the point is towards the eye does not count (or a part on a
   slant could not follow). The point comes as near as the mates let it, the other parts moved only if the mates say so.
   A group with nothing fixed is towed the rest of the way as it is. false: the mates could not be solved, nothing moved */
export function dragPoint(asm, id, at, to, across) {
  const G = asmGroups(asm), I = G.byId.get(id), [right, up, eye] = across;
  const miss = () => { const o = placed(I, at), d = [0, 1, 2].map(i => to[i] - o[i]), u = asmDot(d, right), v = asmDot(d, up); return right.map((e, i) => e * u + up[i] * v); };
  const g = G.of.get(id), group = g ? [...g].map(k => G.byId.get(k)) : [I], still = group.some(x => x.fixed) ? null : group.find(x => x !== I);
  if (g) {
    const was = group.map(x => [x.p.slice(), x.q.slice()]), only = { instances: group, mates: G.mates.filter(m => g.has(m.a.inst)) };
    if (still) still.fixed = true;
    // (twice: the first leaves the mates a little out where the point cannot come all the way, and the second is from there)
    let r; for (let k = 0; k < 2; k++) r = solveMates(only, [{ inst: id, at, p: to, axes: [[right, 0.01], [up, 0.01], [eye, 0.0002]] }]);
    if (still) delete still.fixed;
    if (!r.ok) { group.forEach((x, k) => { [x.p, x.q] = was[k]; }); return false; }
  }
  if (still || !g) { const d = miss(); for (const x of group) x.p = x.p.map((v, i) => v + d[i]); }
  return true;
}
