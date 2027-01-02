/* ==========================================================================
   A sketch: its shapes, the constraints between them, and its dimensions (begun as JEKray's Model-mode sketch,
   core/sketch.js there, and owned here since). The shapes are lines (a, b), arcs (centre c, radius r, from angle
   a0 to a1 counter-clockwise, degrees), circles (c, r) and points (c); k marks a construction shape. Constraints and
   dimensions name their points (a line's ends a and b and its middle m, an arc's centre c and ends p0, p1, a
   circle's centre c, a point's c) or the shapes themselves, and the sketch's origin.
   The solver moves the shapes' numbers as little as it can so that every constraint and dimension holds: a
   dimension changed, a point dragged, the model regenerated with a variable changed.

   Constraints (t): coincident (two points), oncurve (a point on a line, circle or arc), horizontal and vertical (a
   line, or two points), parallel, perpendicular, equal (two lines' lengths, or two circles' or arcs' radii), tangent
   (a line and a circle or arc, or two of those), midpoint (a point at a line's middle), concentric, fix (a point
   where it is), symmetric (two points about a line). Dimensions (t): dist (two points; h or v: across or up only),
   len (a line), pl (a point from a line), rad, dia (a circle or arc), ang (between two lines); v is its value, mm
   or degrees, and x what was typed for it (an expression, which may name the Variables table's #names).
   ========================================================================== */
const deg = Math.PI / 180;
const num = (v, d) => { const x = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(x) ? x : d; };
export const CON_KINDS = ['coincident', 'oncurve', 'horizontal', 'vertical', 'parallel', 'perpendicular', 'equal', 'tangent', 'midpoint', 'concentric', 'fix', 'symmetric', 'normal', 'curvature', 'offset'];
export const DIM_KINDS = ['dist', 'len', 'pl', 'rad', 'dia', 'ang'];
export const ENT_KINDS = ['line', 'arc', 'circle', 'point', 'ellipse', 'spline', 'text', 'image'];
const sfin = (v, d) => { const x = num(v, d); return Number.isFinite(x) ? x : d; };
const okRef = r => r && typeof r === 'object' && typeof r.e === 'string' && r.e.length < 30 && (r.k === undefined || /^(a|b|m|c|p0|p1|p2|p3|pa|pb|q\d{1,3})$/.test(r.k));
const cleanRef = r => (r.k ? { e: r.e, k: r.k } : { e: r.e });
let sidN = 0;
export const sketchId = p => p + Date.now().toString(36).slice(-3) + (sidN++).toString(36) + Math.floor(Math.random() * 1296).toString(36);
/* a sketch's constraints and dimensions, checked against its shapes: one that names a shape not there is dropped */
export function normCons(cons, ents) {
  const ids = new Set(ents.map(e => e.id).concat('origin')), of = id => ents.find(e => e.id === id);
  return (Array.isArray(cons) ? cons : []).slice(0, 2000).filter(c => c && CON_KINDS.includes(c.t) && Array.isArray(c.r) && c.r.length >= 1 && c.r.length <= (c.t === 'equal' || c.t === 'offset' ? 4 : 3) && c.r.every(okRef) && c.r.every(r => ids.has(r.e)))
    .map(c => Object.assign({ id: typeof c.id === 'string' && c.id.length < 30 ? c.id : sketchId('c'), t: c.t, r: c.r.map(cleanRef) }, c.t === 'fix' && Array.isArray(c.at) ? { at: c.at.slice(0, 6).map(v => sfin(v, 0)) } : {},
      c.t === 'tangent' && (c.s === 1 || c.s === -1) ? { s: c.s } : {}, c.t === 'offset' && c.r.length === 2 && Number.isFinite(+c.d) && +c.d > 0 ? { d: +c.d } : {}, c.t === 'tangent' && (c.at === 'p0' || c.at === 'p1') ? { at: c.at } : {}, c.end !== undefined && endFits(c, of) ? { end: c.end } : {}));
}
/* a Tangent's or a Curvature's end: the end (a or b, p0 or p1) of the line or arc that the spline's named end runs on from,
   and is held to leave the way it goes there, never back over it. One from before has none, and takes either way */
function endFits(c, of) {
  if ((c.t !== 'tangent' && c.t !== 'curvature') || c.r.length !== 2) return false;
  const es = c.r.map(r => of(r.e)), si = es[0] && es[0].t === 'spline' ? 0 : 1, sp = es[si], o = es[1 - si];
  return !!sp && !!o && sp.t === 'spline' && /^q\d+$/.test(c.r[si].k || '') && (o.t === 'line' ? c.end === 'a' || c.end === 'b' : o.t === 'arc' && (c.end === 'p0' || c.end === 'p1'));
}
export function normDims(dims, ents) {
  const ids = new Set(ents.map(e => e.id).concat('origin'));
  return (Array.isArray(dims) ? dims : []).slice(0, 1000).filter(d => d && DIM_KINDS.includes(d.t) && Array.isArray(d.r) && d.r.length >= 1 && d.r.length <= 2 && d.r.every(okRef) && d.r.every(r => ids.has(r.e)))
    .map(d => Object.assign({ id: typeof d.id === 'string' && d.id.length < 30 ? d.id : sketchId('d'), t: d.t, r: d.r.map(cleanRef), v: d.t === 'ang' ? sfin(d.v, 90) : Math.max(0, sfin(d.v, 10)) },
      d.dir === 'h' || d.dir === 'v' ? { dir: d.dir } : {}, d.s === 1 || d.s === -1 ? { s: d.s } : {}, d.rev && d.t === 'ang' ? { rev: true } : {}, Array.isArray(d.off) && d.off.length === 2 ? { off: [sfin(d.off[0], 0), sfin(d.off[1], 0)] } : {},
      typeof d.x === 'string' && d.x.length < 200 ? { x: d.x } : {}));
}

/* ---------- a shape's numbers, and its points from them ---------- */
const PARAMS = {
  line: [['a', 0], ['a', 1], ['b', 0], ['b', 1]], arc: [['c', 0], ['c', 1], ['r'], ['a0'], ['a1']], circle: [['c', 0], ['c', 1], ['r']], hole: [['c', 0], ['c', 1], ['d']],
  slot: [['a', 0], ['a', 1], ['b', 0], ['b', 1], ['r']], poly: [['c', 0], ['c', 1], ['r'], ['rot']], rect: [['c', 0], ['c', 1], ['w'], ['h'], ['rot']], point: [['c', 0], ['c', 1]], text: [['c', 0], ['c', 1]], image: [['c', 0], ['c', 1]], ellipse: [['c', 0], ['c', 1], ['rx'], ['ry'], ['rot']],
};
/* an ellipse: its centre c, half-widths rx (along its own x, turned rot degrees) and ry; its points are c, pa (the
   end of rx) and pb (the end of ry), which is how it is sized and turned: by dimensions and constraints on them.
   A spline: its points pts (the curve goes through them; cv: they are a Bézier curve's control points instead) */
// (an offset of a curve has no numbers of its own to solve for: its points are worked out from the curve it is off)
const paramsOf = e => (e.of ? [] : e.t === 'spline' ? e.pts.flatMap((q, i) => [['pts', i, 0], ['pts', i, 1]]) : PARAMS[e.t] || []);
const getP = (e, p) => (p.length === 3 ? e[p[0]][p[1]][p[2]] : p.length === 2 ? e[p[0]][p[1]] : e[p[0]]);
const setP = (e, p, v) => { if (p.length === 3) e[p[0]][p[1]][p[2]] = v; else if (p.length === 2) e[p[0]][p[1]] = v; else e[p[0]] = v; };
/* a point of a shape, by its key; the origin is [0, 0] */
export function hpt(E, r) {
  if (r.e === 'origin') return [0, 0];
  const e = E.get(r.e); if (!e) return [0, 0];
  const k = r.k || 'c';
  switch (e.t) {
    case 'line': return k === 'a' ? e.a : k === 'b' ? e.b : [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];
    case 'slot': return k === 'a' ? e.a : k === 'b' ? e.b : [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];
    case 'arc': { if (k === 'c') return e.c; const a = (k === 'p0' ? e.a0 : e.a1) * deg; return [e.c[0] + e.r * Math.cos(a), e.c[1] + e.r * Math.sin(a)]; }
    case 'rect': {
      if (k === 'c' || k === 'm') return e.c;
      const i = +k.slice(1), w = e.w / 2, hh = e.h / 2, q = [[w, -hh], [w, hh], [-w, hh], [-w, -hh]][i] || [0, 0], a = e.rot * deg;
      return [e.c[0] + q[0] * Math.cos(a) - q[1] * Math.sin(a), e.c[1] + q[0] * Math.sin(a) + q[1] * Math.cos(a)];
    }
    case 'ellipse': { if (k === 'c') return e.c; const a = e.rot * deg, r = k === 'pa' ? e.rx : e.ry, t = k === 'pa' ? a : a + Math.PI / 2; return [e.c[0] + r * Math.cos(t), e.c[1] + r * Math.sin(t)]; }
    case 'spline': return e.pts[+String(k).slice(1)] || e.pts[0] || [0, 0];
    default: return e.c || [0, 0];
  }
}
/* the keys of a shape's points: its ends (and the like), then its centre */
export function entKeys(e) {
  switch (e.t) {
    case 'line': return ['a', 'b'];
    case 'slot': return ['a', 'b'];
    case 'arc': return ['p0', 'p1', 'c'];
    case 'rect': return ['p0', 'p1', 'p2', 'p3', 'c'];
    case 'ellipse': return ['pa', 'pb', 'c'];
    case 'spline': return e.pts.map((q, i) => 'q' + i);
    default: return ['c'];
  }
}
export const lineDir = e => [e.b[0] - e.a[0], e.b[1] - e.a[1]];
const radiusOf = e => (e.t === 'hole' ? e.d / 2 : e.r);
/* an ellipse or a spline as points along it (an ellipse all the way round, its first point not said again; a
   spline from its first point to its last, or round to its first again when it is closed). A spline goes through
   its points, each stretch a cubic that leaves a point the way the points either side of it lie (Catmull and
   Rom's); with cv its points are one Bézier curve's control points; with cn (rho, three points) it is a conic. step, degrees, sets how fine. */
/* a curve trimmed keeps what it is, and a range along it: u0 to u1, where the whole curve runs from 0 to 1 (an
   ellipse round from the end of its rx; a spline from its first point to its last; a closed one may run on past 1) */
export const curveIsClosed = e => (e.t === 'ellipse' || (e.t === 'spline' && !!e.closed && !e.cv && !e.cn)) && e.u0 === undefined;
/* the point of a whole ellipse or spline at u */
export function curveAt(e, u) {
  if (e.t === 'ellipse') { const a = e.rot * deg, ca = Math.cos(a), sa = Math.sin(a), t = 2 * Math.PI * u, x = e.rx * Math.cos(t), y = e.ry * Math.sin(t); return [e.c[0] + x * ca - y * sa, e.c[1] + x * sa + y * ca]; }
  const P = e.pts;
  if (e.cn && P.length === 3) { const w = e.cn / (1 - e.cn), t = u, b0 = (1 - t) * (1 - t), b1 = 2 * t * (1 - t) * w, b2 = t * t, d = b0 + b1 + b2; return [0, 1].map(k => (b0 * P[0][k] + b1 * P[1][k] + b2 * P[2][k]) / d); }
  if (e.cv) { let Q = P.map(q => q.slice()); while (Q.length > 1) Q = Q.slice(1).map((q, j) => [Q[j][0] + (q[0] - Q[j][0]) * u, Q[j][1] + (q[1] - Q[j][1]) * u]); return Q[0]; }
  const m = P.length, cl = !!e.closed && m > 2, at = i => (cl ? P[((i % m) + m) % m] : P[Math.max(0, Math.min(m - 1, i))]), spans = cl ? m : m - 1;
  let x = u * spans; if (cl) x = ((x % spans) + spans) % spans; else x = Math.max(0, Math.min(spans, x));
  const s = Math.min(spans - 1, Math.floor(x)), t = x - s, t2 = t * t, t3 = t2 * t, p0 = at(s - 1), p1 = at(s), p2 = at(s + 1), p3 = at(s + 2);
  return [0, 1].map(k => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3));
}
export function curvePts(e, step) {
  const fine = Math.max(1, Math.min(8, Math.round(6 / (step || 6) * 2)));
  if (e.u0 !== undefined && e.u1 !== undefined) {
    // a stretch of it: in as many even steps as that much of the whole curve has
    const full = e.t === 'ellipse' ? 48 * fine : e.cn ? 32 * fine : e.cv ? 16 * fine * Math.max(1, e.pts.length - 1) : 8 * fine * (e.closed && e.pts.length > 2 ? e.pts.length : e.pts.length - 1);
    const n = Math.max(2, Math.ceil(full * (e.u1 - e.u0))), out = [];
    for (let i = 0; i <= n; i++) out.push(curveAt(e, e.u0 + (e.u1 - e.u0) * i / n));
    return out;
  }
  if (e.t === 'ellipse') {
    const n = 48 * fine, a = e.rot * deg, ca = Math.cos(a), sa = Math.sin(a), out = [];
    for (let i = 0; i < n; i++) { const t = 2 * Math.PI * i / n, x = e.rx * Math.cos(t), y = e.ry * Math.sin(t); out.push([e.c[0] + x * ca - y * sa, e.c[1] + x * sa + y * ca]); }
    return out;
  }
  const P = e.pts, out = [];
  if (e.cn && P.length === 3) {
    // a conic: from its first point to its last, steered by the middle one, rho saying how near that it comes
    const w = e.cn / (1 - e.cn), n = 32 * fine;
    for (let i = 0; i <= n; i++) { const t = i / n, b0 = (1 - t) * (1 - t), b1 = 2 * t * (1 - t) * w, b2 = t * t, d = b0 + b1 + b2; out.push([0, 1].map(k => (b0 * P[0][k] + b1 * P[1][k] + b2 * P[2][k]) / d)); }
    return out;
  }
  if (e.cv) {
    // de Casteljau's steps down the control points
    const n = 16 * fine * Math.max(1, P.length - 1);
    for (let i = 0; i <= n; i++) { const t = i / n; let Q = P.map(q => q.slice()); while (Q.length > 1) Q = Q.slice(1).map((q, j) => [Q[j][0] + (q[0] - Q[j][0]) * t, Q[j][1] + (q[1] - Q[j][1]) * t]); out.push(Q[0]); }
    return out;
  }
  const m = P.length, cl = !!e.closed && m > 2, at = i => (cl ? P[((i % m) + m) % m] : P[Math.max(0, Math.min(m - 1, i))]), per = 8 * fine, spans = cl ? m : m - 1;
  for (let s = 0; s < spans; s++) {
    const p0 = at(s - 1), p1 = at(s), p2 = at(s + 1), p3 = at(s + 2);
    for (let i = 0; i < per; i++) { const t = i / per, t2 = t * t, t3 = t2 * t; out.push([0, 1].map(k => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3))); }
  }
  if (!cl) out.push(P[m - 1].slice());
  return out;
}
/* where a spline ends: the point, the way the curve travels there (a unit vector), and how it bends there (its
   curvature, to the left positive). first: its first point; else its last. A closed spline has no end. */
export function splineEnd(e, first) {
  const P = e.pts, m = P.length, cr = (a, b) => a[0] * b[1] - a[1] * b[0], sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  if (e.t !== 'spline' || m < 2 || (e.closed && !e.cv && !e.cn)) return null;
  let d1, d2;
  if ((e.cn && m === 3) || e.cv) {
    // a Bézier curve's (and a conic's) ends leave along the first and last sides of the control points
    const n = m - 1, a = first ? sub(P[1], P[0]) : sub(P[m - 1], P[m - 2]), b = m > 2 ? (first ? sub(P[2], P[1]) : sub(P[m - 2], P[m - 3])) : [0, 0];
    const L = Math.hypot(a[0], a[1]) || 1e-12, w = e.cn && m === 3 ? e.cn / (1 - e.cn) : 1;
    const k = m > 2 ? (n - 1) / n / (w * w) * (first ? cr(a, b) : cr(b, a)) / (L * L * L) : 0;
    return { p: first ? P[0] : P[m - 1], t: [a[0] / L, a[1] / L], k };
  }
  const at = i => P[Math.max(0, Math.min(m - 1, i))], s = first ? 0 : m - 2, p0 = at(s - 1), p1 = at(s), p2 = at(s + 1), p3 = at(s + 2), t = first ? 0 : 1;
  d1 = [0, 1].map(k => 0.5 * ((-p0[k] + p2[k]) + 2 * (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t + 3 * (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t));
  d2 = [0, 1].map(k => 0.5 * (2 * (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) + 6 * (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t));
  const L = Math.hypot(d1[0], d1[1]) || 1e-12;
  return { p: first ? P[0] : P[m - 1], t: [d1[0] / L, d1[1] / L], k: cr(d1, d2) / (L * L * L) };
}
/* a point's distance from an ellipse or a spline, signed (one side of the curve positive), 0 on it */
function sdCurve(p, e) {
  if (e.t === 'ellipse') { const a = e.rot * deg, ca = Math.cos(a), sa = Math.sin(a), dx = p[0] - e.c[0], dy = p[1] - e.c[1], x = dx * ca + dy * sa, y = -dx * sa + dy * ca; return (Math.hypot(x / e.rx, y / e.ry) - 1) * Math.min(e.rx, e.ry); }
  const Q = curvePts(e, 3), n = Q.length, last = e.closed ? n : n - 1;
  let bd = Infinity, sg = 1;
  for (let i = 0; i < last; i++) {
    const a = Q[i], b = Q[(i + 1) % n], ux = b[0] - a[0], uy = b[1] - a[1], L2 = ux * ux + uy * uy || 1e-24, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / L2));
    const qx = a[0] + ux * t - p[0], qy = a[1] + uy * t - p[1], d = Math.hypot(qx, qy);
    if (d < bd) { bd = d; sg = ux * (p[1] - a[1]) - uy * (p[0] - a[0]) < 0 ? -1 : 1; }
  }
  return sg * bd;
}
const isFreeCurve = e => !!e && (e.t === 'ellipse' || e.t === 'spline');
/* the end of a line or an arc that is within tol of a point, by its key; null if neither is, or it is another shape */
export function endNear(e, p, tol) {
  const E = new Map([[e.id, e]]), ks = e.t === 'line' ? ['a', 'b'] : e.t === 'arc' ? ['p0', 'p1'] : [];
  let best = null, bd = tol;
  for (const k of ks) { const q = hpt(E, { e: e.id, k }), d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d <= bd) { bd = d; best = k; } }
  return best;
}
/* the angle between the way a spline leaves its end A (first: its first point) and the way the line or arc o runs out at
   its end k: 0 when it runs straight on, half a turn when it doubles back */
function runOnAngle(A, first, o, k) {
  const s = first ? 1 : -1, t = [A.t[0] * s, A.t[1] * s], w = k === 'b' || k === 'p1' ? 1 : -1;
  const d = o.t === 'line' ? lineDir(o) : [o.c[1] - A.p[1], A.p[0] - o.c[0]], g = [d[0] * w, d[1] * w];
  return Math.atan2(g[0] * t[1] - g[1] * t[0], g[0] * t[0] + g[1] * t[1]);
}
/* a spline's point next to the end a constraint is on, swung about that end to where the line or arc runs on to, if it is
   more than 30 degrees off: where a solver that takes small steps is started from */
function turnEnd(E, c) {
  const si = E.get(c.r[0].e).t === 'spline' ? 0 : 1, sp = E.get(c.r[si].e), o = E.get(c.r[1 - si].e), A = endOfRef(sp, c.r[si]); if (!A) return;
  const first = c.r[si].k === 'q0', p = first ? sp.pts[0] : sp.pts[sp.pts.length - 1], q = first ? sp.pts[1] : sp.pts[sp.pts.length - 2];
  const a = runOnAngle(A, first, o, c.end); if (Math.abs(a) < Math.PI / 6) return;
  const x = q[0] - p[0], y = q[1] - p[1], cs = Math.cos(a), sn = Math.sin(a);
  q[0] = p[0] + x * cs + y * sn; q[1] = p[1] + y * cs - x * sn;
}
/* the end of a spline a constraint means: the one its reference names (q0, or its last point) */
const endOfRef = (e, r) => splineEnd(e, !(r.k && r.k !== 'q0'));
const curveC = e => e.c;
// a point's signed distance from a line (left of it, positive)
const sdLine = (p, e) => { const d = lineDir(e), L = Math.hypot(d[0], d[1]) || 1e-12; return ((p[0] - e.a[0]) * d[1] - (p[1] - e.a[1]) * d[0]) / -L; };

/* how far an offset's copy is from its shape: a line's from the line (its first end's distance; parallel holds the
   other), an arc's or a circle's the difference of their radii */
const offsetGap = (o, c) => (!o || !c ? null : o.t === 'line' && c.t === 'line' ? Math.abs(sdLine(c.a, o)) : o.r !== undefined && c.r !== undefined ? Math.abs(c.r - o.r) : null);

/* ---------- each constraint and dimension as equations (residuals that are 0 when it holds) ---------- */
function conResiduals(E, c, out) {
  const P = r => hpt(E, r), en = r => E.get(r.e);
  switch (c.t) {
    case 'coincident': { const a = P(c.r[0]), b = P(c.r[1]); out.push(a[0] - b[0], a[1] - b[1]); return; }
    // normal: a line square to a circle or an arc where it meets it, which is a line through its centre
    case 'normal': { const A = en(c.r[0]), B = en(c.r[1]), L = A && A.t === 'line' ? A : B, C = L === A ? B : A; if (L && L.t === 'line' && C && C.c && C.r !== undefined) out.push(sdLine(C.c, L)); return; }
    case 'oncurve': { const p = P(c.r[0]), e = en(c.r[1]); if (!e) return; if (isFreeCurve(e)) out.push(sdCurve(p, e)); else if (e.t === 'line') out.push(sdLine(p, e)); else out.push(Math.hypot(p[0] - curveC(e)[0], p[1] - curveC(e)[1]) - radiusOf(e)); return; }
    case 'horizontal': case 'vertical': {
      const k = c.t === 'horizontal' ? 1 : 0;
      if (c.r.length === 1) { const e = en(c.r[0]); if (e && e.t === 'line') out.push(e.a[k] - e.b[k]); return; }
      const a = P(c.r[0]), b = P(c.r[1]); out.push(a[k] - b[k]); return;
    }
    case 'parallel': case 'perpendicular': {
      const e1 = en(c.r[0]), e2 = en(c.r[1]); if (!e1 || !e2) return;
      const d1 = lineDir(e1), d2 = lineDir(e2), L = (Math.hypot(...d1) * Math.hypot(...d2)) || 1e-12;
      out.push(c.t === 'parallel' ? (d1[0] * d2[1] - d1[1] * d2[0]) / L * 50 : (d1[0] * d2[0] + d1[1] * d2[1]) / L * 50);
      return;
    }
    case 'equal': {
      // (of four points: the first two as far apart as the other two)
      if (c.r.length === 4) { const [a, b, p, q] = c.r.map(P); out.push(Math.hypot(b[0] - a[0], b[1] - a[1]) - Math.hypot(q[0] - p[0], q[1] - p[1])); return; }
      const e1 = en(c.r[0]), e2 = en(c.r[1]); if (!e1 || !e2) return;
      if (e1.t === 'line' && e2.t === 'line') out.push(Math.hypot(...lineDir(e1)) - Math.hypot(...lineDir(e2)));
      else out.push(radiusOf(e1) - radiusOf(e2));
      return;
    }
    case 'tangent': {
      const e1 = en(c.r[0]), e2 = en(c.r[1]); if (!e1 || !e2) return;
      if (e1.t === 'spline' || e2.t === 'spline') {
        // a spline's end leaving the way the other shape goes there: along a line, square to an arc's radius, the way
        // another spline's end goes, square to an ellipse's way out
        const si = e1.t === 'spline' ? 0 : 1, sp = si ? e2 : e1, o = si ? e1 : e2;
        if (!c.r[si].k && (o.t === 'line' || o.t === 'arc' || o.t === 'circle')) {
          // part-way along the spline (no end named): the line just touches it (the curve all to one side of the
          // line, s, and nowhere across it), or the circle does (the curve's nearest point, or with s below 0 its
          // farthest, on the circle). Taken along the curve in fine steps, the best one sharpened by its neighbours.
          const Q = curvePts(sp, 1), n = Q.length, cl = !!sp.closed && !sp.cv && !sp.cn;
          const f = o.t === 'line' ? Q.map(q => sdLine(q, o)) : Q.map(q => Math.hypot(q[0] - o.c[0], q[1] - o.c[1]));
          let s = c.s; if (!s && o.t === 'line') { let m = 0; for (const v of f) if (Math.abs(v) > Math.abs(m)) m = v; s = m < 0 ? -1 : 1; }
          const lo = o.t === 'line' ? s > 0 : !(s < 0);
          let bi = 0; for (let i = 1; i < n; i++) if (lo ? f[i] < f[bi] : f[i] > f[bi]) bi = i;
          let v = f[bi];
          if (cl || (bi > 0 && bi < n - 1)) { const a = f[(bi - 1 + n) % n], b = f[(bi + 1) % n], den = a - 2 * v + b; if (Math.abs(den) > 1e-14) v -= (b - a) * (b - a) / (8 * den); }
          out.push(o.t === 'line' ? v : v - radiusOf(o));
          return;
        }
        const A = endOfRef(sp, c.r[si]); if (!A) return;
        if (c.end) { out.push(runOnAngle(A, c.r[si].k === 'q0', o, c.end) * 50); return; }
        if (o.t === 'line') { const d = lineDir(o), n = Math.hypot(...d) || 1e-12; out.push((A.t[0] * d[1] - A.t[1] * d[0]) / n * 50); }
        else if (o.t === 'arc' || o.t === 'circle') out.push((A.t[0] * (A.p[0] - o.c[0]) + A.t[1] * (A.p[1] - o.c[1])) / (Math.hypot(A.p[0] - o.c[0], A.p[1] - o.c[1]) || 1e-12) * 50);
        else if (o.t === 'spline') { const B = endOfRef(o, c.r[1 - si]); if (B) out.push((A.t[0] * B.t[1] - A.t[1] * B.t[0]) * 50); }
        else if (o.t === 'ellipse') { const a = o.rot * deg, ca = Math.cos(a), sa = Math.sin(a), dx = A.p[0] - o.c[0], dy = A.p[1] - o.c[1], x = (dx * ca + dy * sa) / (o.rx * o.rx), y = (-dx * sa + dy * ca) / (o.ry * o.ry), g = [x * ca - y * sa, x * sa + y * ca]; out.push((A.t[0] * g[0] + A.t[1] * g[1]) / (Math.hypot(g[0], g[1]) || 1e-12) * 50); }
        return;
      }
      if (e1.t === 'ellipse' || e2.t === 'ellipse') {
        // a line touching an ellipse: as far from its centre as the ellipse reaches that way
        const el = e1.t === 'ellipse' ? e1 : e2, L = el === e1 ? e2 : e1;
        if (L.t === 'circle' || L.t === 'arc') {
          // a circle touching an ellipse: the ellipse's nearest point to the circle's centre is on the circle (with s
          // below 0, its farthest: the ellipse inside the circle). Found round the ellipse, then closed in on.
          const a = el.rot * deg, ca = Math.cos(a), sa = Math.sin(a), far = c.s < 0;
          const dAt = t => { const x = el.rx * Math.cos(t), y = el.ry * Math.sin(t); return Math.hypot(el.c[0] + x * ca - y * sa - L.c[0], el.c[1] + x * sa + y * ca - L.c[1]); };
          let bt = 0, bd = far ? -Infinity : Infinity;
          for (let i = 0; i < 72; i++) { const t = 2 * Math.PI * i / 72, d = dAt(t); if (far ? d > bd : d < bd) { bd = d; bt = t; } }
          let lo = bt - 2 * Math.PI / 72, hi = bt + 2 * Math.PI / 72;
          for (let i = 0; i < 60; i++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if ((dAt(m1) < dAt(m2)) !== far) hi = m2; else lo = m1; }
          out.push(dAt((lo + hi) / 2) - radiusOf(L)); return;
        }
        if (L.t !== 'line') return;
        const d = lineDir(L), n = Math.hypot(...d) || 1e-12, nx = d[1] / n, ny = -d[0] / n, a = el.rot * deg, u = nx * Math.cos(a) + ny * Math.sin(a), v = -nx * Math.sin(a) + ny * Math.cos(a);
        out.push(Math.abs(sdLine(el.c, L)) - Math.hypot(el.rx * u, el.ry * v)); return;
      }
      if (e1.t === 'line' || e2.t === 'line') {
        const L = e1.t === 'line' ? e1 : e2, C = L === e1 ? e2 : e1;
        // at an arc's end on the line (a fillet, a tangent arc): the radius there square to the line (as the distance form
        // alone is met only to second order there, which leaves the end seeming free to slide)
        if (c.at && C.t === 'arc') { const p = hpt(E, { e: C.id, k: c.at }), d = lineDir(L), n = Math.hypot(...d) || 1e-12; out.push(((p[0] - C.c[0]) * d[0] + (p[1] - C.c[1]) * d[1]) / n); return; }
        out.push(Math.abs(sdLine(curveC(C), L)) - radiusOf(C)); return;
      }
      const d = Math.hypot(e1.c[0] - e2.c[0], e1.c[1] - e2.c[1]), s = c.s || 1;
      out.push(s > 0 ? d - (radiusOf(e1) + radiusOf(e2)) : d - Math.abs(radiusOf(e1) - radiusOf(e2)));
      return;
    }
    // curvature: a spline's end bending as much as the shape it runs into there (a line: not at all)
    case 'curvature': {
      const e1 = en(c.r[0]), e2 = en(c.r[1]); if (!e1 || !e2) return;
      const si = e1.t === 'spline' ? 0 : 1, sp = si ? e2 : e1, o = si ? e1 : e2; if (sp.t !== 'spline') return;
      const A = endOfRef(sp, c.r[si]); if (!A) return;
      let ko = 0;
      if (o.t === 'arc' || o.t === 'circle') ko = (A.t[0] * (o.c[1] - A.p[1]) - A.t[1] * (o.c[0] - A.p[0]) < 0 ? -1 : 1) / (o.r || 1e-12);
      else if (o.t === 'spline') { const B = endOfRef(o, c.r[1 - si]); if (!B) return; const same = c.r[si].k === 'q0' ? c.r[1 - si].k === 'q0' : c.r[1 - si].k !== 'q0'; ko = same ? -B.k : B.k; }
      else if (o.t !== 'line') return;
      out.push((A.k - ko) * 400);
      // (added where a Tangent from before is already, which may be doubled back: this one says which way)
      if (c.end) out.push(runOnAngle(A, c.r[si].k === 'q0', o, c.end) * 50);
      return;
    }
    case 'midpoint': {
      const p = P(c.r[0]), e = en(c.r[1]);
      // (of three points: the first half-way between the other two)
      if (c.r.length === 3) { const a = P(c.r[1]), b = P(c.r[2]); out.push(p[0] - (a[0] + b[0]) / 2, p[1] - (a[1] + b[1]) / 2); return; }
      if (!e) return; const m = hpt(E, { e: c.r[1].e, k: 'm' }); out.push(p[0] - m[0], p[1] - m[1]); return;
    }
    // an offset's copy held its distance from its shape: the distance it was made at (d), or (four shapes) the distance
    // the chain's first copy is from its shape, so one dimension there moves every copy of the chain
    case 'offset': {
      const g = offsetGap(en(c.r[0]), en(c.r[1]));
      if (g === null) return;
      if (c.r.length === 4) { const g0 = offsetGap(en(c.r[2]), en(c.r[3])); if (g0 !== null) out.push(g - g0); } else if (c.d > 0) out.push(g - c.d);
      return;
    }
    case 'concentric': { const e1 = en(c.r[0]), e2 = en(c.r[1]); if (!e1 || !e2) return; const a = hpt(E, { e: e1.id, k: 'c' }), b = hpt(E, { e: e2.id, k: 'c' }); out.push(a[0] - b[0], a[1] - b[1]); return; }
    case 'fix': { const p = P(c.r[0]), at = c.at || p; out.push(p[0] - at[0], p[1] - at[1]); return; }
    case 'symmetric': {
      const a = P(c.r[0]), b = P(c.r[1]), L = en(c.r[2]); if (!L) return;
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = lineDir(L), n = Math.hypot(...d) || 1e-12;
      out.push(sdLine(m, L), ((b[0] - a[0]) * d[0] + (b[1] - a[1]) * d[1]) / n);
      return;
    }
  }
}
function dimResidual(E, d, out) {
  const P = r => hpt(E, r), en = r => E.get(r.e);
  switch (d.t) {
    case 'dist': { const a = P(d.r[0]), b = P(d.r[1]); if (d.dir === 'h') out.push((d.s || 1) * (b[0] - a[0]) - d.v); else if (d.dir === 'v') out.push((d.s || 1) * (b[1] - a[1]) - d.v); else out.push(Math.hypot(b[0] - a[0], b[1] - a[1]) - d.v); return; }
    case 'len': { const e = en(d.r[0]); if (e && e.t === 'line') out.push(Math.hypot(...lineDir(e)) - d.v); else if (e && e.t === 'slot') out.push(Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) - d.v); return; }
    case 'pl': { const p = P(d.r[0]), e = en(d.r[1]); if (e && e.t === 'line') out.push((d.s || 1) * sdLine(p, e) - d.v); return; }
    case 'rad': case 'dia': { const e = en(d.r[0]); if (!e) return; const r = e.t === 'slot' ? e.r : e.t === 'rect' ? (e.rad || 0) : radiusOf(e); out.push((d.t === 'dia' ? 2 * r : r) - d.v); return; }
    case 'ang': {
      const e1 = en(d.r[0]), e2 = en(d.r[1]); if (!e1 || !e2) return;
      // rev: the second line taken the other way along, so the angle is the one inside the corner the lines make
      const u = lineDir(e1), k = d.rev ? -1 : 1, w = lineDir(e2).map(x => x * k), cr = u[0] * w[1] - u[1] * w[0], dt = u[0] * w[0] + u[1] * w[1];
      out.push((Math.atan2((d.s || 1) * cr, dt) / deg - d.v) * 0.5);
      return;
    }
  }
}
/* which way a dimension between two points p and q goes, by where its value is put (at; px, a pixel's worth of the
   sketch): 'h' level, above or below them; 'v' upright, beside them; null straight from one to the other, between them
   or off a corner of the box they span. Two that are level with each other, or one above the other, have only that one */
export function dimDir(p, q, at, px) {
  const lo = [Math.min(p[0], q[0]), Math.min(p[1], q[1])], hi = [Math.max(p[0], q[0]), Math.max(p[1], q[1])];
  if (hi[0] - lo[0] < 4 * px) return 'v';
  if (hi[1] - lo[1] < 4 * px) return 'h';
  const within = (i, m) => at[i] >= lo[i] - m && at[i] <= hi[i] + m;
  if (within(0, 14 * px) && within(1, 14 * px)) return null;
  return within(0, 0) ? 'h' : within(1, 0) ? 'v' : null;
}
/* what a dimension measures now (to show, or to start a new one at) */
export function dimMeasure(ents, d) {
  const E = new Map(ents.map(e => [e.id, e])), out = [];
  dimResidual(E, Object.assign({}, d, { v: 0 }), out);
  return d.t === 'ang' ? out[0] / 0.5 : out[0];
}

/* ---------- the solver ---------- */
/* every number of every shape (each a variable), and each equation with the shapes it depends on */
function system(ents, cons, dims, extra) {
  const E = new Map(ents.map(e => [e.id, e])), vars = [], at = new Map();
  for (const e of ents) { at.set(e.id, vars.length); for (const p of paramsOf(e)) vars.push([e, p]); }
  const eqs = [];
  const deps = rs => [...new Set(rs.filter(r => r.e !== 'origin').map(r => r.e))];
  for (const c of cons) eqs.push({ f: out => conResiduals(E, c, out), d: deps(c.r), src: c });
  for (const d of dims) eqs.push({ f: out => dimResidual(E, d, out), d: deps(d.r), src: d });
  for (const x of extra || []) eqs.push({ f: out => { const p = hpt(E, x.r); out.push((p[0] - x.to[0]) * (x.w || 1), (p[1] - x.to[1]) * (x.w || 1)); }, d: deps([x.r]), src: x });
  return { E, vars, at, eqs };
}
function evalAll(S) {
  const F = [], rows = [];
  for (const q of S.eqs) { const o = []; q.f(o); rows.push([F.length, o.length]); F.push(...o); }
  return { F, rows };
}
// the Jacobian, by small steps in each variable, re-evaluating only the equations that depend on its shape
function jacobian(S, F0, rows) {
  const m = F0.length, n = S.vars.length, J = Array.from({ length: m }, () => new Float64Array(n));
  const byEnt = new Map();
  S.eqs.forEach((q, i) => { for (const id of q.d) { if (!byEnt.has(id)) byEnt.set(id, []); byEnt.get(id).push(i); } });
  for (let j = 0; j < n; j++) {
    const [e, p] = S.vars[j], x0 = getP(e, p), h = 1e-7 * Math.max(1, Math.abs(x0));
    setP(e, p, x0 + h);
    for (const i of byEnt.get(e.id) || []) {
      const o = []; S.eqs[i].f(o); const [r0] = rows[i];
      for (let k = 0; k < o.length; k++) J[r0 + k][j] = (o[k] - F0[r0 + k]) / h;
    }
    setP(e, p, x0);
  }
  return J;
}
// (A + lam I) y = b, by Gaussian elimination with pivoting (A square, small)
function solveSym(A, b, lam) {
  const m = b.length, M = A.map((row, i) => { const r = Array.from(row); r[i] += lam; r.push(b[i]); return r; });
  for (let c = 0; c < m; c++) {
    let p = c; for (let r = c + 1; r < m; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-300) continue;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < m; r++) { const f = M[r][c] / M[c][c]; if (f) for (let k = c; k <= m; k++) M[r][k] -= f * M[c][k]; }
  }
  const y = new Float64Array(m);
  for (let r = m - 1; r >= 0; r--) { let s = M[r][m]; for (let k = r + 1; k < m; k++) s -= M[r][k] * y[k]; y[r] = Math.abs(M[r][r]) > 1e-300 ? s / M[r][r] : 0; }
  return y;
}
const maxAbs = F => F.reduce((s, v) => Math.max(s, Math.abs(v)), 0);
/* every constraint and dimension made to hold, the shapes moved as little as they can be (each step the smallest that
   would solve the equations, Levenberg's damping keeping it in hand): { ok, err (the largest left, mm), it } */
/* the points of a spline set d off an ellipse or a spline (a closed one: outwards, as a circle's offset is) */
export function offsetCurvePts(e, d) {
  const P = curvePts(e, 3), cl = curveIsClosed(e), n = P.length;
  let A = 0; if (cl) for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; A += a[0] * b[1] - b[0] * a[1]; }
  const sg = cl ? (A > 0 ? -1 : 1) : 1, m = Math.max(3, Math.min(48, cl ? Math.round(n / 4) : Math.round(n / 4) + 1)), pts = [];
  for (let j = 0; j < (cl ? m : m + 1); j++) {
    const i = cl ? Math.round(j * n / m) % n : Math.min(n - 1, Math.round(j * (n - 1) / m)), a = P[cl ? (i - 1 + n) % n : Math.max(0, i - 1)], b = P[cl ? (i + 1) % n : Math.min(n - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    pts.push([P[i][0] - (b[1] - a[1]) / L * d * sg, P[i][1] + (b[0] - a[0]) / L * d * sg]);
  }
  return pts;
}
/* every offset of a curve set again from its curve as it is now (of: { e: the curve, d: how far }) */
export function refreshOffsets(ents) {
  for (const e of ents) {
    if (!e.of) continue;
    const src = ents.find(x => x.id === e.of.e);
    if (!src || (src.t !== 'ellipse' && src.t !== 'spline') || src.of) { delete e.of; continue; }
    e.pts = offsetCurvePts(src, e.of.d);
    if (curveIsClosed(src)) e.closed = true; else delete e.closed;
  }
}
export function solveSketch(ents, cons, dims, extra, opts) {
  const r = solveCore(ents, cons, dims, extra, opts);
  refreshOffsets(ents);
  return r;
}
function solveCore(ents, cons, dims, extra, opts) {
  opts = opts || {};
  const S = system(ents, cons || [], dims || [], extra);
  if (!S.eqs.length || !S.vars.length) return { ok: true, err: 0, it: 0 };
  let { F, rows } = evalAll(S), err = maxAbs(F), lam = 1e-9, it = 0;
  const tol = opts.tol || 1e-9, n = S.vars.length;
  // (a curvature bends sharply with its points: its steps may need holding back further before one helps)
  const deep = (cons || []).some(c => c.t === 'curvature') ? 16 : 8;
  for (; it < (opts.iters || 60) && err > tol && !(opts.until && Date.now() > opts.until); it++) {
    const J = jacobian(S, F, rows), m = F.length;
    // the smallest step: dx = -J^T y, (J J^T + lam) y = F
    const A = Array.from({ length: m }, () => new Float64Array(m));
    for (let i = 0; i < m; i++) for (let k = i; k < m; k++) { let s = 0; const a = J[i], b = J[k]; for (let j = 0; j < n; j++) s += a[j] * b[j]; A[i][k] = s; A[k][i] = s; }
    const tr = A.reduce((s, row, i) => s + row[i], 0) / Math.max(1, m);
    const keep = S.vars.map(([e, p]) => getP(e, p));
    let improved = false;
    for (let tries = 0; tries < deep; tries++) {
      const y = solveSym(A, F, lam * Math.max(tr, 1e-12));
      for (let j = 0; j < n; j++) { let s = 0; for (let i = 0; i < m; i++) s -= J[i][j] * y[i]; const [e, p] = S.vars[j]; setP(e, p, keep[j] + s); }
      const r = evalAll(S), e2 = maxAbs(r.F);
      if (e2 < err || !Number.isFinite(err)) { F = r.F; rows = r.rows; err = e2; lam = Math.max(lam / 4, 1e-12); improved = true; break; }
      S.vars.forEach(([e, p], j) => setP(e, p, keep[j]));
      lam *= 10;
    }
    if (!improved) break;
  }
  // a shape's sizes stay sizes (a radius, a width above nothing)
  for (const e of ents) { if (e.r !== undefined && e.t !== 'rect') e.r = Math.abs(e.r) || 1e-4; if (e.t === 'hole') e.d = Math.abs(e.d) || 1e-3; if (e.t === 'rect') { e.w = Math.abs(e.w) || 1e-3; e.h = Math.abs(e.h) || 1e-3; } if (e.t === 'ellipse') { e.rx = Math.abs(e.rx) || 1e-4; e.ry = Math.abs(e.ry) || 1e-4; } }
  return { ok: err <= Math.max(tol * 1e3, 1e-7), err, it };
}
/* a sketch solved after one thing in it changed (a dimension typed), the rest left where it was as far as it can
   be: every other shape's points are held, lightly, while the change is taken up, so it is the shape that was
   dimensioned that moves and a loose shape it touches stays put; then solved once more with nothing held. (The shape
   that moves is held too, ten times more lightly, to where it has got to so far, a few times over: where the others'
   holds and the change cannot both be met, a way it is free to go would otherwise be tied to nothing but rounding, and
   it could run off along it by metres) */
export function solveNear(ents, cons, dims, freeIds, opts) {
  const free = new Set(freeIds || []), E = new Map(ents.map(e => [e.id, e])), hold = [];
  for (const e of ents) for (const k of entKeys(e)) hold.push({ r: { e: e.id, k }, to: hpt(E, { e: e.id, k }).slice(), w: free.has(e.id) ? 0.003 : 0.03 });
  for (let n = 0; n < (free.size ? 5 : 1); n++) {
    if (n) for (const h of hold) if (free.has(h.r.e)) h.to = hpt(E, h.r).slice();
    solveSketch(ents, cons, dims, hold, opts);
  }
  return solveSketch(ents, cons, dims, null, opts);
}
/* a dimension d of a sketch given a new value (d.v, set already): the shapes solved with it (solveNear), those not tied
   to what it measures left alone. Taken only if no shape is thrown far off, further than the change of size can account
   for: solved plainly then, and refused if that throws one too (but an angle, which can truly send a corner a long way).
   { ok, why ('clash' or 'jump') }; refused, the shapes are as they were */
export function solveDim(ents, cons, dims, d, freeIds, opts) {
  const G = tiedTo(ents, cons, dims, d.r.map(r => r.e)), was = JSON.stringify(G.ents), W = JSON.parse(was), back = () => { const o = JSON.parse(was); G.ents.forEach((e, i) => Object.assign(e, o[i])); };
  const from = Math.abs(dimMeasure(W, d)), E0 = new Map(W.map(e => [e.id, e]));
  let lo = [0, 0], hi = [0, 0];
  for (const e of W) for (const k of entKeys(e)) { const p = hpt(E0, { e: e.id, k }), r = e.r || 0; lo = [Math.min(lo[0], p[0] - r), Math.min(lo[1], p[1] - r)]; hi = [Math.max(hi[0], p[0] + r), Math.max(hi[1], p[1] + r)]; }
  const size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1]), far = 5 * (d.t === 'ang' ? size : size * Math.max(1, from > 1e-9 ? d.v / from : 1) + Math.abs(d.v - from));
  const moved = () => { const E = new Map(G.ents.map(e => [e.id, e])); let m = 0; for (const e of W) { for (const k of entKeys(e)) { const p = hpt(E, { e: e.id, k }), q = hpt(E0, { e: e.id, k }); m = Math.max(m, Math.hypot(p[0] - q[0], p[1] - q[1])); } if (e.r) m = Math.max(m, Math.abs(E.get(e.id).r - e.r)); } return m; };
  let why = 'clash', best = null, least = Infinity;
  for (const way of [() => solveNear(G.ents, G.cons, G.dims, freeIds, opts), () => solveSketch(G.ents, G.cons, G.dims, null, opts)]) {
    const r = way();
    if (r.ok) { const m = moved(); if (m <= far) return { ok: true }; why = 'jump'; if (m < least) { least = m; best = JSON.stringify(G.ents); } }
    else if (why === 'clash') { back(); return { ok: false, why }; }
    back();
  }
  if (best && d.t === 'ang') { const o = JSON.parse(best); G.ents.forEach((e, i) => Object.assign(e, o[i])); return { ok: true }; }
  return { ok: false, why };
}
/* ---------- a sketch's groups: the shapes joined to one another by constraints and dimensions (the origin joins
   nothing), each group with what holds it. Nothing done to one moves another, so each can be solved by itself ---------- */
export function sketchGroups(ents, cons, dims) {
  const up = new Map(ents.map(e => [e.id, e.id])), top = id => { while (up.get(id) !== id) { up.set(id, up.get(up.get(id))); id = up.get(id); } return id; };
  const join = (a, b) => { if (up.has(a) && up.has(b)) up.set(top(a), top(b)); };
  const firstOf = x => { const r = x.r.find(y => up.has(y.e)); return r && r.e; };
  for (const x of (cons || []).concat(dims || [])) { const a = firstOf(x); if (a) for (const r of x.r) join(a, r.e); }
  for (const e of ents) if (e.of) join(e.id, e.of.e);          // (an offset goes with the curve it is off)
  const G = new Map(), of = id => { const t = top(id); if (!G.has(t)) G.set(t, { ents: [], cons: [], dims: [] }); return G.get(t); };
  for (const e of ents) of(e.id).ents.push(e);
  for (const [list, key] of [[cons, 'cons'], [dims, 'dims']]) for (const x of list || []) { const a = firstOf(x); if (a) of(a)[key].push(x); }
  return [...G.values()];
}
/* the shapes tied to some of a sketch's, those among them, with what holds them (the shapes themselves, not copies) */
export function tiedTo(ents, cons, dims, ids) {
  const want = new Set(ids), G = sketchGroups(ents, cons, dims).filter(g => g.ents.some(e => want.has(e.id)));
  return { ents: G.flatMap(g => g.ents), cons: G.flatMap(g => g.cons), dims: G.flatMap(g => g.dims) };
}
/* a drag's step: the shapes pulled to extra, then solved with nothing pulled. A spline held to run on from an end (a
   constraint's end) could follow a pull to the other side only by its end shrinking to nothing: a step that would break
   the sketch so is not taken, and it waits where it was for the pointer to come back. Only the shapes tied to what is
   pulled are solved: the work of a step goes with the cube of how many there are */
export function dragSketch(ents, cons, dims, extra) {
  ({ ents, cons, dims } = tiedTo(ents, cons, dims, extra.map(x => x.r.e)));
  const was = cons.some(c => c.end) && solveSketch(JSON.parse(JSON.stringify(ents)), cons, dims, null, { iters: 1 }).err < 1e-6 ? JSON.stringify(ents) : null;
  // (a pull that cannot be followed so is taken up by the rest first, and the curvatures, which bend sharply, after)
  for (const first of was ? [cons, cons.filter(c => c.t !== 'curvature')] : [cons]) {
    solveSketch(ents, first, dims, extra, { iters: 30 });
    if (first !== cons) solveSketch(ents, first, dims, null, { iters: 30 });
    if (solveSketch(ents, cons, dims, null, { iters: first === cons ? 30 : 60 }).err < 1e-6 || !was) return true;
    const back = JSON.parse(was); ents.forEach((e, i) => Object.assign(e, back[i]));
  }
  return false;
}
/* is a sketch small enough for definedEnts to work out? Each of its groups is worked out by itself, so it is the largest
   group that says */
const DEFINED_MAX = 240, numbersOf = ents => ents.reduce((n, e) => n + paramsOf(e).length, 0);
export const definedKnown = (ents, cons, dims) => numbersOf(ents) <= DEFINED_MAX || sketchGroups(ents, cons, dims).every(g => numbersOf(g.ents) <= DEFINED_MAX);
/* which shapes are fully defined: none of their numbers can move without breaking a constraint or a dimension (the
   null space of the equations' Jacobian has no part in them). Returns a Set of their ids. Each group's answer is kept, so
   a change to one works out that one again; definedEnts.ran counts those worked out (for the tests) */
const definedKept = new Map();
export function definedEnts(ents, cons, dims) {
  const out = new Set();
  for (const g of sketchGroups(ents, cons, dims)) {
    if (numbersOf(g.ents) > DEFINED_MAX) continue;          // (a group this big is not worked out: nothing in it is shown as fully defined)
    const key = JSON.stringify([g.ents.map(e => [e.id, e.t, e.of, e.cv, e.cn, e.closed, e.u0, e.u1, ...paramsOf(e).map(p => getP(e, p))]), g.cons, g.dims.map(d => [d.t, d.r, d.v, d.dir, d.s, d.rev])]);
    let ids = definedKept.get(key);
    if (!ids) { ids = [...definedIn(g.ents, g.cons, g.dims)]; definedEnts.ran = (definedEnts.ran || 0) + 1; }
    definedKept.delete(key); definedKept.set(key, ids); if (definedKept.size > 600) definedKept.delete(definedKept.keys().next().value);
    for (const id of ids) out.add(id);
  }
  return out;
}
function definedIn(ents, cons, dims) {
  const S = system(ents, cons || [], dims || []);
  const n = S.vars.length; if (!n) return new Set();
  const { F, rows } = evalAll(S), J = jacobian(S, F, rows), m = F.length;
  // J^T J, its eigenvectors by Jacobi's rotations; those with a (relatively) zero eigenvalue span the freedom left
  const A = Array.from({ length: n }, () => new Float64Array(n));
  for (let i = 0; i < n; i++) for (let k = i; k < n; k++) { let s = 0; for (let r = 0; r < m; r++) s += J[r][i] * J[r][k]; A[i][k] = s; A[k][i] = s; }
  const V = Array.from({ length: n }, (_, i) => { const r = new Float64Array(n); r[i] = 1; return r; });
  for (let sweep = 0; sweep < 30; sweep++) {
    let off = 0; for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k++) off += A[i][k] * A[i][k];
    if (off < 1e-22) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(A[p][q]) < 1e-14) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const akp = A[k][p], akq = A[k][q]; A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq; }
      for (let k = 0; k < n; k++) { const apk = A[p][k], aqk = A[q][k]; A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < n; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
    }
  }
  const ev = Array.from({ length: n }, (_, i) => A[i][i]), top = Math.max(1e-12, ...ev.map(Math.abs));
  const free = new Float64Array(n);
  for (let k = 0; k < n; k++) if (Math.abs(ev[k]) < 1e-9 * top) for (let i = 0; i < n; i++) free[i] += V[i][k] * V[i][k];
  const out = new Set();
  for (const e of ents) { const a = S.at.get(e.id), np = paramsOf(e).length; let ok = np > 0; for (let j = a; j < a + np; j++) if (free[j] > 1e-8) ok = false; if (ok) out.add(e.id); }
  // (an offset of a curve has no numbers of its own: it is as fixed as its curve is)
  for (const e of ents) if (e.of && out.has(e.of.e)) out.add(e.id);
  return out;
}
/* does a constraint or a dimension say nothing that the others do not say already? Its equations' slopes (at the shapes
   as they are, solved) made of the others' slopes: taking it away would free nothing. (A sketch too big to work it out
   says no.) */
export function addsNothing(ents, cons, dims, x) {
  const S = system(ents, cons.filter(c => c !== x), dims.filter(d => d !== x)), one = system(ents, x.v === undefined ? [x] : [], x.v === undefined ? [] : [x]);
  if (!S.vars.length || S.vars.length > 400 || S.eqs.length > 800) return false;
  const slopes = Q => { const { F, rows } = evalAll(Q); return jacobian(Q, F, rows); };
  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
  // each row with the part along the rows before it taken away (twice, against rounding): what is left, of a length of 1
  const base = [], left = r => { const L = Math.sqrt(dot(r, r)); if (L < 1e-9) return null; const q = r.map(v => v / L); for (let k = 0; k < 2; k++) for (const b of base) { const t = dot(q, b); for (let i = 0; i < q.length; i++) q[i] -= t * b[i]; } return q; };
  for (const r of slopes(S)) { const q = left(r), L = q ? Math.sqrt(dot(q, q)) : 0; if (L > 1e-5) base.push(q.map(v => v / L)); }
  return slopes(one).every(r => { const q = left(r); return !q || Math.sqrt(dot(q, q)) < 1e-5; });
}
/* ---------- constraints added by hand: taken only if the sketch stays the sketch it was ---------- */
const SWAPS = { coincident: 1, parallel: 1, perpendicular: 1, equal: 1, tangent: 1, concentric: 1, horizontal: 1, vertical: 1, curvature: 1, normal: 1 };
const refKey = r => r.e + (r.k ? '.' + r.k : '');
/* two constraints that say the same thing of the same shapes (in either order, where the order says nothing) */
export function sameCon(a, b) {
  if (a.t !== b.t || a.r.length !== b.r.length) return false;
  const A = a.r.map(refKey), B = b.r.map(refKey);
  if (a.t === 'symmetric') return A[2] === B[2] && A.slice(0, 2).sort().join() === B.slice(0, 2).sort().join();
  return SWAPS[a.t] ? A.sort().join() === B.sort().join() : A.join() === B.join();
}
/* what a solve did to the shapes: null if they are still themselves, 'collapse' if a line or a round shape shrank to
   nothing, 'jump' if one was thrown far outside the sketch (or, with round, an arc or circle made a different size),
   'loop' if (with round) a spline that did not cross itself does now. all: the whole
   sketch, where was is a part of it */
function solveHarm(was, now, round, all) {
  const W = new Map(was.map(e => [e.id, e])), size = e => (e.t === 'line' ? Math.hypot(...lineDir(e)) : e.t === 'ellipse' ? Math.min(e.rx, e.ry) : e.r);
  for (const e of now) { const a = size(W.get(e.id)), b = size(e); if (a > 1e-6 && b < a * 1e-3) return 'collapse'; }
  const ptsOf = e => (e.t === 'spline' ? curvePts(e, 6) : entKeys(e).map(k => hpt(new Map([[e.id, e]]), { e: e.id, k })));
  let lo = [0, 0], hi = [0, 0];
  for (const e of all || was) for (const p of ptsOf(e).concat(e.t === 'circle' ? [[e.c[0] - e.r, e.c[1] - e.r], [e.c[0] + e.r, e.c[1] + e.r]] : [])) { lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1])]; hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1])]; }
  const far = (round ? 0.75 : 1.5) * Math.hypot(hi[0] - lo[0], hi[1] - lo[1]);
  for (const e of now) {
    if (e.t !== 'arc' && ptsOf(e).some(p => p[0] < lo[0] - far || p[0] > hi[0] + far || p[1] < lo[1] - far || p[1] > hi[1] + far)) return 'jump';
    if (round && e.r !== undefined) { const a = W.get(e.id).r; if (e.r > a * 1.5 || e.r < a / 1.5) return 'jump'; }
  }
  if (round) for (const e of now) if (e.t === 'spline' && !e.of && ptsMoved(W.get(e.id), e) > 1e-6 && selfCrossed(e) && !selfCrossed(W.get(e.id))) return 'loop';
  return null;
}
/* how far a spline's points have gone, at most */
const ptsMoved = (a, b) => Math.max(...b.pts.map((p, i) => Math.hypot(p[0] - a.pts[i][0], p[1] - a.pts[i][1])));
/* does a spline cross itself? */
export function selfCrossed(e) {
  const P = curvePts(e, 2), cl = curveIsClosed(e), n = P.length, last = cl ? n : n - 1, side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  for (let i = 0; i < last; i++) for (let j = i + 2; j < last; j++) {
    if (cl && i === 0 && j === n - 1) continue;
    const a = P[i], b = P[i + 1], p = P[j], q = P[(j + 1) % n];
    if (Math.max(a[0], b[0]) < Math.min(p[0], q[0]) || Math.max(p[0], q[0]) < Math.min(a[0], b[0]) || Math.max(a[1], b[1]) < Math.min(p[1], q[1]) || Math.max(p[1], q[1]) < Math.min(a[1], b[1])) continue;
    if (side(a, b, p) * side(a, b, q) < 0 && side(p, q, a) * side(p, q, b) < 0) return true;
  }
  return false;
}
/* a line turned about its middle to lie along another (o), or square across it (kind), whichever way round is nearer, and
   with it every line held parallel or square to it */
function turnLine(ents, cons, id, o, kind) {
  const E = new Map(ents.map(e => [e.id, e])), a = E.get(id), b = E.get(o);
  if (!a || !b || a.t !== 'line' || b.t !== 'line') return;
  const d = lineDir(a), w = kind === 'parallel' ? lineDir(b) : [-lineDir(b)[1], lineDir(b)[0]], g = Math.atan2(d[0] * w[1] - d[1] * w[0], d[0] * w[0] + d[1] * w[1]), t = g > Math.PI / 2 ? g - Math.PI : g < -Math.PI / 2 ? g + Math.PI : g, cs = Math.cos(t), sn = Math.sin(t), all = [id];
  for (const x of all) for (const c of cons) if ((c.t === 'parallel' || c.t === 'perpendicular') && c.r.some(r => r.e === x)) for (const r of c.r) if (r.e !== o && !all.includes(r.e)) all.push(r.e);
  for (const x of all) { const e = E.get(x); if (!e || e.t !== 'line') continue; const m = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]; for (const k of ['a', 'b']) { const u = e[k][0] - m[0], v = e[k][1] - m[1]; e[k] = [m[0] + u * cs - v * sn, m[1] + u * sn + v * cs]; } }
}
/* how far a spline's end (that a constraint's end is of) is from its next point */
function endSide(ents, c) {
  const r = c.r.find(x => x.k), P = ents.find(e => e.id === r.e).pts, m = P.length, [p, q] = r.k === 'q0' ? [P[0], P[1]] : [P[m - 1], P[m - 2]];
  return Math.hypot(q[0] - p[0], q[1] - p[1]);
}
/* constraints put on a sketch: the shapes solved as gently as they can be, and nothing changed at all if they are held
   already ('already'), cannot hold with the others ('clash'), or hold only with a shape shrunk to nothing ('collapse')
   or thrown far off ('jump'). { ok, why, bent (how far a spline's points had to go, where that is more than a quarter of
   its size), loop (a spline crosses itself now: only where no other way was found) } */
export function addCons(sk, made, until) {
  const fresh = made.filter((c, i) => !sk.cons.some(x => sameCon(x, c)) && !made.slice(0, i).some(x => sameCon(x, c)));
  if (!fresh.length) return { ok: false, why: 'already' };
  // (only the shapes tied to these are solved: the work goes with the cube of how many there are)
  const { ents, cons, dims } = tiedTo(sk.ents, sk.cons.concat(fresh), sk.dims, fresh.flatMap(c => c.r.map(r => r.e))), was = JSON.parse(JSON.stringify(ents)), opts = { iters: 80, until };
  const E = new Map(was.map(e => [e.id, e])), curved = fresh.some(c => (c.t === 'curvature' || c.t === 'tangent') && c.r.some(r => r.k && E.get(r.e) && E.get(r.e).t === 'spline'));
  // (what is tried besides the plain ways is given up after a moment, in a sketch so big that it is slow)
  const soon = () => ({ iters: 80, until: Math.min(until || Infinity, Date.now() + 200) });
  const turns = [], ways = [es => solveSketch(es, cons, dims, null, opts), es => solveNear(es, cons, dims, [], opts)];
  // (two shapes brought to touch keep their sizes: the radii that nothing holds are held at first, only while it is solved)
  if (!curved && fresh.some(c => c.t === 'tangent')) ways.unshift(es => {
    const sized = new Set(dims.filter(d => d.t === 'rad' || d.t === 'dia').map(d => d.r[0].e));
    return solveSketch(es, cons, dims.concat(es.filter(e => (e.t === 'circle' || e.t === 'arc') && !sized.has(e.id)).map(e => ({ t: 'rad', r: [{ e: e.id }], v: e.r }))), null, soon());
  });
  // (two lines square to each other cannot be turned parallel by small steps, nor two parallel ones square, as neither way
  // round is nearer: one, then the other, is started from where it is to be)
  if (fresh.some(c => c.t === 'parallel' || c.t === 'perpendicular')) for (const n of [1, 0]) turns.push(es => { for (const c of fresh) if (c.t === 'parallel' || c.t === 'perpendicular') turnLine(es, cons.filter(c => !fresh.includes(c)), c.r[n].e, c.r[1 - n].e, c.t); return solveSketch(es, cons, dims, null, soon()); });
  if (curved) {
    // a spline's end is bent to the shape it meets, not that shape to the spline: the shape held where it is first
    const splines = new Set(fresh.flatMap(c => c.r.map(r => r.e)).filter(id => E.get(id) && E.get(id).t === 'spline').slice(0, 1));
    // (its own points lightly, by a weight, before they are let go, so it bends where it is)
    const hold = w => es => {
      const M = new Map(es.map(e => [e.id, e])), at = (e, w2) => entKeys(e).map(k => ({ r: { e: e.id, k }, to: hpt(M, { e: e.id, k }).slice(), w: w2 }));
      const still = es.filter(e => !splines.has(e.id)).flatMap(e => at(e, 1));
      if (w) solveSketch(es, cons, dims, still.concat(es.filter(e => splines.has(e.id)).flatMap(e => at(e, w))), opts);
      solveSketch(es, cons, dims, still, opts);
      return solveSketch(es, cons, dims, null, opts);
    };
    // (and, where it is to run on from an end it sets off well away from, from its next point put round to that side)
    const turned = fresh.filter(c => c.end), round = way => es => { const M = new Map(es.map(e => [e.id, e])); for (const c of turned) turnEnd(M, c); return way(es); };
    const kept = [0.3, 0.03, 0].map(hold); if (turned.length) kept.push(...[0.3, 0.03, 0].map(w => round(hold(w))));
    // (only if it cannot be so: both free to move)
    if (kept.some(way => { const es = JSON.parse(JSON.stringify(was)); return way(es).ok && !solveHarm(was, es, true, sk.ents); })) ways.length = 0;
    ways.unshift(...kept);
  }
  // (a spline has many ways to bend: of those that hold, the one that moves its points least, and
  // the shapes it meets hardly at all)
  let why = 'clash', best = null, least = Infinity, loop = null, leastLoop = Infinity;
  for (const way of ways.concat(turns)) {
    const es = JSON.parse(JSON.stringify(was)), r = way(es), harm = r.ok ? solveHarm(was, es, curved, sk.ents) : null;
    if (harm && harm !== 'loop' && !turns.includes(way) && why !== 'collapse') why = harm;
    if (!r.ok || (harm && harm !== 'loop')) continue;
    let moved = !curved ? 0 : Math.max(...es.map((e, i) => { const at = (x, k) => hpt(new Map([[x.id, x]]), { e: x.id, k }), d = entKeys(e).map(k => { const p = at(e, k), q = at(was[i], k); return Math.hypot(p[0] - q[0], p[1] - q[1]); }); return e.t === 'spline' ? Math.max(...d) : 10 * Math.max(Math.abs((e.r || 0) - (was[i].r || 0)), ...d); }));
    // (nor its first side shrunk to next to nothing, which is how one drawn doubled back gets round with the least movement)
    for (const c of fresh) if (c.end) moved *= Math.max(1, endSide(was, c) / Math.max(1e-9, endSide(es, c)) / 2);
    if (harm) { if (moved < leastLoop) { leastLoop = moved; loop = es; } continue; }
    if (moved < least) { least = moved; best = es; }
    if (!curved) break;
  }
  const looped = !best && !!loop; if (looped) best = loop;
  if (best) {
    const bent = !curved ? 0 : Math.max(0, ...best.filter(e => e.t === 'spline' && !e.of).map(e => { const a = E.get(e.id), m = ptsMoved(a, e), size = i => Math.max(...a.pts.map(p => p[i])) - Math.min(...a.pts.map(p => p[i])); return m > Math.hypot(size(0), size(1)) / 4 ? m : 0; }));
    const B = new Map(best.map(e => [e.id, e])); sk.ents = sk.ents.map(e => B.get(e.id) || e); sk.cons = sk.cons.concat(fresh); return Object.assign({ ok: true }, bent ? { bent } : {}, looped ? { loop: true } : {});
  }
  return { ok: false, why };
}
/* what keeps constraints from being put on a sketch (addCons said 'clash'): the constraints and dimensions any one of
   which, taken away, would let them hold. Joins of ends are left out: they are what makes the shape. ms: how long it may
   look for; what it has found by then is what it gives */
export function clashWith(sk, made, ms) {
  const until = Date.now() + ms, ids = made.flatMap(c => c.r.map(r => r.e)), G = tiedTo(sk.ents, sk.cons.concat(made), sk.dims, ids), E = new Map(G.ents.map(e => [e.id, e])), out = [];
  const from = r => (E.get(r.e) || {}).ref, near = x => x.r.filter(r => ids.includes(r.e)).length;
  const could = G.cons.concat(G.dims).filter(x => !made.includes(x) && x.t !== 'coincident' && !(x.r.length === 1 && from(x.r[0]))).sort((a, b) => near(b) - near(a));
  if (numbersOf(G.ents) > 400) return out;          // (one step of the solver takes too long)
  for (const x of could) {
    if (Date.now() > until) break;
    if (addCons({ ents: JSON.parse(JSON.stringify(G.ents)), cons: G.cons.filter(c => c !== x && !made.includes(c)), dims: G.dims.filter(d => d !== x) }, made, until).ok) out.push(x);
  }
  return out;
}

/* ---------- regions: the plane cut by every curve of the sketch, as a CAD program's sketch regions ----------
   Every (non-construction) shape's outline is cut where it crosses another; the faces those edges bound are the regions,
   each an outline and the holes in it (what lies inside it, not joined to it). A region is chosen by a point inside it,
   so a choice survives the sketch being changed while the region is still there. */
export function sketchRegions(ents, outline) {
  // (each step of an outline remembers the shape it is a step of: a region's outline carries, as .src, the shape
  // each of its sides lies on, so the kernel can make the region's face of true lines and arcs)
  const segs = [], srcOf = [];
  for (const e of ents) {
    if (e.k || e.t === 'point') continue;
    const P = outline(e), closed = e.t === 'spline' || e.t === 'ellipse' ? curveIsClosed(e) : !(e.t === 'line' || e.t === 'arc');
    for (let i = 0; i + 1 < P.length; i++) { segs.push([P[i], P[i + 1]]); srcOf.push(e); }
    if (closed && P.length > 2) { segs.push([P[P.length - 1], P[0]]); srcOf.push(e); }
  }
  if (!segs.length) return [];
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const s of segs) for (const p of s) { lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1])]; hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1])]; }
  const scale = Math.max(1, hi[0] - lo[0], hi[1] - lo[1]), tol = 1e-7 * scale;
  // where segments cross: each cut there
  const cuts = segs.map(() => [0, 1]);
  const bb = s => [Math.min(s[0][0], s[1][0]), Math.min(s[0][1], s[1][1]), Math.max(s[0][0], s[1][0]), Math.max(s[0][1], s[1][1])];
  const B = segs.map(bb);
  // (in order across, so a piece is tried only against those that begin before it ends: the same pairs meet, far fewer tried)
  const across = segs.map((x, i) => i).sort((i, j) => B[i][0] - B[j][0]);
  for (let m = 0; m < across.length; m++) for (let k = m + 1; k < across.length && B[across[k]][0] <= B[across[m]][2] + tol; k++) {
    const i = Math.min(across[m], across[k]), j = Math.max(across[m], across[k]), a = B[i], b = B[j];
    if (a[0] > b[2] + tol || b[0] > a[2] + tol || a[1] > b[3] + tol || b[1] > a[3] + tol) continue;
    const [p, p2] = segs[i], [q, q2] = segs[j], r = [p2[0] - p[0], p2[1] - p[1]], s = [q2[0] - q[0], q2[1] - q[1]], den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-14 * scale * scale) continue;
    const t = ((q[0] - p[0]) * s[1] - (q[1] - p[1]) * s[0]) / den, u = ((q[0] - p[0]) * r[1] - (q[1] - p[1]) * r[0]) / den;
    const et = tol / (Math.hypot(...r) || 1), eu = tol / (Math.hypot(...s) || 1);
    if (t < -et || t > 1 + et || u < -eu || u > 1 + eu) continue;
    cuts[i].push(Math.min(1, Math.max(0, t))); cuts[j].push(Math.min(1, Math.max(0, u)));
  }
  // the vertices (merged within tol) and the edges between them
  const verts = [], grid = new Map(), cell = Math.max(tol * 4, 1e-9);
  const vid = p => {
    const gx = Math.round(p[0] / cell), gy = Math.round(p[1] / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const L = grid.get((gx + dx) + ',' + (gy + dy)); if (L) for (const v of L) if (Math.hypot(verts[v][0] - p[0], verts[v][1] - p[1]) <= tol * 2) return v; }
    verts.push(p); const k = gx + ',' + gy; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(verts.length - 1); return verts.length - 1;
  };
  const edges = new Map();
  segs.forEach((s, i) => {
    const ts = [...new Set(cuts[i])].sort((x, y) => x - y);
    for (let k = 0; k + 1 < ts.length; k++) {
      if (ts[k + 1] - ts[k] < 1e-12) continue;
      const P = t => [s[0][0] + (s[1][0] - s[0][0]) * t, s[0][1] + (s[1][1] - s[0][1]) * t];
      const a = vid(P(ts[k])), b = vid(P(ts[k + 1]));
      if (a !== b) edges.set(Math.min(a, b) + '-' + Math.max(a, b), [a, b, srcOf[i]]);
    }
  });
  // edges that end nowhere bound nothing: taken away until none is left
  const adj = new Map();
  const link = () => { adj.clear(); for (const [a, b] of edges.values()) { if (!adj.has(a)) adj.set(a, []); if (!adj.has(b)) adj.set(b, []); adj.get(a).push(b); adj.get(b).push(a); } };
  link();
  for (let changedAny = true; changedAny;) {
    changedAny = false;
    for (const [k, [a, b]] of edges) if (adj.get(a).length < 2 || adj.get(b).length < 2) { edges.delete(k); changedAny = true; }
    if (changedAny) link();
  }
  // round each vertex, its edges by angle; each face traced keeping it on the left
  const ang = (a, b) => Math.atan2(verts[b][1] - verts[a][1], verts[b][0] - verts[a][0]);
  for (const [v, L] of adj) L.sort((x, y) => ang(v, x) - ang(v, y));
  const used = new Set(), cycles = [];
  for (const [a, b] of [...edges.values()].flatMap(([a, b]) => [[a, b], [b, a]])) {
    if (used.has(a + '>' + b)) continue;
    const cyc = [], cs = [];
    let u = a, v = b, guard = 0;
    while (!used.has(u + '>' + v) && guard++ < 100000) {
      used.add(u + '>' + v); cyc.push(u); cs.push(edges.get(Math.min(u, v) + '-' + Math.max(u, v))[2]);
      // at v: the edge just clockwise of the way back (v to u)
      const L = adj.get(v), i = L.indexOf(u), w = L[(i - 1 + L.length) % L.length];
      u = v; v = w;
    }
    // an edge gone along both ways in the one loop joins two loops and bounds nothing (a line from one hole to
    // another, or from the rim in to a hole): taken out, its loop is the two it joined, as if it were not drawn
    // (kept, the region has a slit along it and its solid a cut of no width, whose edges cannot be rounded)
    for (const [c, s2] of unbridged(cyc, cs)) if (c.length >= 3) cycles.push(Object.assign(c.map(i => verts[i]), { src: s2 }));
  }
  const area = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  const faces = cycles.filter(c => area(c) > tol * tol).map(c => ({ outer: c, holes: [], a: area(c) }));
  const rims = cycles.filter(c => area(c) < -tol * tol);
  // each component's rim (traced clockwise) a hole in the smallest face round it
  for (const r of rims) {
    const q = r[0];
    let best = null;
    for (const f of faces) if (f.a > -area(r) - tol && inside(f.outer, q) && !f.outer.some(p => p === q) && (!best || f.a < best.a)) best = f;
    if (best) best.holes.push(r);
  }
  for (const f of faces) f.pt = innerPoint(f, scale);
  return faces.map(f => ({ outer: f.outer, holes: f.holes, area: f.a - f.holes.reduce((s, h) => s - area(h), 0), pt: f.pt })).filter(f => f.pt);
}
/* a traced loop of vertices (edge k from cyc[k] to cyc[k + 1]) split where one edge is gone along both ways in it:
   the loops on either side of it, each split again until none is left */
function unbridged(cyc, cs) {
  const n = cyc.length;
  for (let k = 0; k < n; k++) for (let m = k + 1; m < n; m++) {
    if (cyc[k] !== cyc[(m + 1) % n] || cyc[(k + 1) % n] !== cyc[m]) continue;
    const inner = [cyc.slice(k + 1, m), cs.slice(k + 1, m)], outer = [cyc.slice(m + 1).concat(cyc.slice(0, k)), cs.slice(m + 1).concat(cs.slice(0, k))];
    return [...unbridged(...inner), ...unbridged(...outer)];
  }
  return [[cyc, cs]];
}
export function inside(P, q) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; }
  return c;
}
export const inRegion = (R, q) => inside(R.outer, q) && !R.holes.some(h => inside(h, q));
// a point well inside a region (to choose it by): its middle if that is in it, else just inside one of its edges
function innerPoint(f, scale) {
  const R = { outer: f.outer, holes: f.holes };
  const n = f.outer.length, c = f.outer.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n], [0, 0]);
  if (inRegion(R, c)) return c;
  let best = null, bd = -1;
  for (let i = 0; i < n; i++) {
    const a = f.outer[i], b = f.outer[(i + 1) % n], d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...d);
    if (L < 1e-12) continue;
    for (const eps of [L * 0.2, L * 0.05, scale * 1e-4]) {
      const q = [(a[0] + b[0]) / 2 - d[1] / L * eps, (a[1] + b[1]) / 2 + d[0] / L * eps];
      if (inRegion(R, q)) { if (eps > bd) { bd = eps; best = q; } break; }
    }
  }
  return best;
}
