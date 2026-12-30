import { STD_PLANES, TOOL_FEATURES, appliedCount, fieldValue, normDoc, partLook, prepareDoc } from '../core/doc.js';
import { fillFlat, loopsOf } from '../core/flat.js';
import { WELD, arcSweep, carryPt, distToEnt, entCross, regionAt, regionsOf, silhouetteOf, weldEnts } from '../core/sketch-tools.js';
import { curveIsClosed, curvePts, entKeys, hpt, inside, solveSketch } from '../core/sketch.js';
import { stepNamed } from '../core/stepnames.js';
import { CAGE_SIZES, OPTIC_SIZES, extMinor, threadLabel, threadOf } from '../core/threads.js';

/* ==========================================================================
   The kernel: the feature list regenerated with OpenCascade (the vendored replicad-opencascadejs build), in the
   kernel worker on the page and as it is in the Node tests. makeKernel(oc) closes over the library; its regen(doc)
   runs every applied feature in order on the state the ones before it left (the parts, the sketches' planes, each
   tool feature's tool body), each in its own try, so a feature that fails is shown in red with its reason and the
   ones after it still regenerate where they can. The states are kept by the feature list up to each one, so an
   edit lower down regenerates only from there.

   Naming, so a feature's choices survive the model changing: every face carries names, given by the feature that
   made it (an extrude's side faces after the sketch shape they came from, its caps start and end; a fillet's after
   the feature) and carried through every later operation by OCCT's history (Modified, IsDeleted, Generated). A
   face is chosen by its names and a point on it (the point picks among several of the same name); an edge by the
   names of its two faces and its midpoint. When no face of the name is left, the nearest face to the point within a
   small distance stands in.
   ========================================================================== */
const HMAX = 2147483647, DEGR = Math.PI / 180;
export const v3 = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]), unit: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };

/* a plane's frame from its normal: y as near world z as it can be (x across), or x along world x for a level plane */
export function frameOfNormal(o, n) {
  n = v3.unit(n);
  let x, y;
  if (Math.abs(n[2]) < 0.99) { y = v3.unit(v3.sub([0, 0, 1], v3.mul(n, n[2]))); x = v3.cross(y, n); }
  else { x = [1, 0, 0]; y = v3.cross(n, x); }
  const o2 = v3.mul(n, v3.dot(o, n));        // the world origin, onto the plane
  return { o: o2, x, y, n };
}
export const toWorld = (F, p) => [F.o[0] + F.x[0] * p[0] + F.y[0] * p[1], F.o[1] + F.x[1] * p[0] + F.y[1] * p[1], F.o[2] + F.x[2] * p[0] + F.y[2] * p[1]];
export const toPlane = (F, q) => { const d = v3.sub(q, F.o); return [v3.dot(d, F.x), v3.dot(d, F.y)]; };

/* the most triangles an STL file brought in may have: more makes a part too slow to work on (40 000 take ~13 s to sew) */
export const STL_MAX = 20000;
export function makeKernel(oc) {
  const TA = oc.TopAbs_ShapeEnum;
  let tmp = [];
  const T = o => { tmp.push(o); return o; };
  const flush = () => { for (const o of tmp) { try { o.delete(); } catch (err) { /* already gone */ } } tmp = []; };
  const pnt = p => T(new oc.gp_Pnt(p[0], p[1], p[2])), gdir = v => T(new oc.gp_Dir(v[0], v[1], v[2])), gvec = v => T(new oc.gp_Vec(v[0], v[1], v[2]));
  const prog = () => T(new oc.Message_ProgressRange());
  const xyz = p => [p.X(), p.Y(), p.Z()];
  const errText = e => {
    if (e instanceof Error) return e.message;
    try { const m = oc.getExceptionMessage(e); return (Array.isArray(m) ? m.filter(Boolean).join(': ') : String(m)) || 'the kernel could not do it'; } catch (err) { return 'the kernel could not do it'; }
  };
  const listOf = L => { const out = []; while (L.Size() > 0) { out.push(L.First()); L.RemoveFirst(); } L.delete(); return out; };
  const listFrom = arr => { const L = T(new oc.NCollection_List_TopoDS_Shape()); for (const s of arr) L.Append(s); return L; };
  const hash = s => oc.ReplicadShapeHasher.HashCode(s, HMAX);
  const CAST = { [TA.TopAbs_FACE]: 'Face', [TA.TopAbs_EDGE]: 'Edge', [TA.TopAbs_VERTEX]: 'Vertex', [TA.TopAbs_SOLID]: 'Solid', [TA.TopAbs_WIRE]: 'Wire', [TA.TopAbs_SHELL]: 'Shell' };
  /* a shape's faces (edges, solids…), each once, in the explorer's order */
  function subShapes(shape, type) {
    const out = [], seen = new Map(), ex = new oc.TopExp_Explorer(shape, type, TA.TopAbs_SHAPE);
    for (; ex.More(); ex.Next()) {
      const c = ex.Current(), h = hash(c), L = seen.get(h);
      if (L && L.some(o => o.IsSame(c))) { c.delete(); continue; }
      const s = CAST[type] ? oc.TopoDS[CAST[type]](c) : c;
      if (s !== c) c.delete();
      if (L) L.push(s); else seen.set(h, [s]);
      out.push(s);
    }
    ex.delete();
    return out;
  }
  /* the index of a shape in a list of them (by hash, then IsSame) */
  function indexer(list) {
    const m = new Map();
    list.forEach((s, i) => { const h = hash(s); if (!m.has(h)) m.set(h, []); m.get(h).push(i); });
    return s => { const L = m.get(hash(s)); if (!L) return -1; for (const i of L) if (list[i].IsSame(s)) return i; return -1; };
  }
  const props = (s, kind) => { const g = T(new oc.GProp_GProps()); if (kind === 'v') oc.BRepGProp.VolumeProperties(s, g, false, false, false); else if (kind === 'a') oc.BRepGProp.SurfaceProperties(s, g, false, false); else oc.BRepGProp.LinearProperties(s, g, false, false); return { m: g.Mass(), c: xyz(T(g.CentreOfMass())) }; };
  const bbox = s => { const b = T(new oc.Bnd_Box()); oc.BRepBndLib.Add(s, b, false); if (b.IsVoid()) return null; return [xyz(T(b.CornerMin())), xyz(T(b.CornerMax()))]; };
  /* the box a shape just fits, its curves taken as they are (bbox allows for a curve's control points, which may lie off it) */
  const tightBox = s => { try { const b = T(new oc.Bnd_Box()); oc.BRepBndLib.AddOptimal(s, b, false, false); if (!b.IsVoid()) return [xyz(T(b.CornerMin())), xyz(T(b.CornerMax()))]; } catch (err) { /* the looser one */ } return bbox(s); };
  const distance = (a, b) => { const d = T(new oc.BRepExtrema_DistShapeShape(a, b)); if (!d.IsDone()) return { d: Infinity }; return { d: d.Value(), p: xyz(T(d.PointOnShape1(1))), q: xyz(T(d.PointOnShape2(1))) }; };
  const vertexAt = p => T(new oc.BRepBuilderAPI_MakeVertex(pnt(p))).Vertex();
  const compound = shapes => { const c = new oc.TopoDS_Compound(), b = T(new oc.TopoDS_Builder()); b.MakeCompound(c); for (const s of shapes) b.Add(c, s); return c; };
  const solidsOf = s => subShapes(s, TA.TopAbs_SOLID);

  /* ---------- bodies: a shape with its faces and their names ---------- */
  function mkBody(id, shape, faces, names) { return { id, shape, faces, names, ix: indexer(faces) }; }
  /* faces that have no name of their own are numbered by where they are (their middles in x, y, z order, then
     their areas), not by the order the kernel lists them in, which is not the same from one visit to the next:
     the place in that order of each of the faces asked about */
  function stableRank(faces, which) {
    const key = which.map(i => { const p = props(faces[i], 'a'); return [i, ...p.c.map(v => Math.round(v * 1e5) / 1e5), Math.round(p.m * 1e5) / 1e5]; });
    key.sort((p, q) => { for (let k = 1; k < 5; k++) if (p[k] !== q[k]) return p[k] - q[k]; return p[0] - q[0]; });
    const rank = new Map(); key.forEach((k, r) => rank.set(k[0], r));
    return rank;
  }
  function fresh(id, shape, nameOf) {
    const faces = subShapes(shape, TA.TopAbs_FACE), rank = nameOf.length >= 2 ? stableRank(faces, faces.map((f, i) => i)) : null;
    return mkBody(id, shape, faces, faces.map((f, i) => [].concat(nameOf(f, rank ? rank.get(i) : i) || [])));
  }
  /* the names carried through an operation op from the bodies that went into it to its result: Modified faces take
     the names of what they came from, faces untouched keep theirs, generated faces are named as given, the rest
     after the feature and their place */
  function carried(op, inputs, shape, fid, generated) {
    const faces = subShapes(shape, TA.TopAbs_FACE), ix = indexer(faces), names = faces.map(() => []);
    const give = (f, ns) => { const i = ix(f); if (i >= 0) for (const n of ns) if (!names[i].includes(n)) names[i].push(n); };
    for (const b of inputs) b.faces.forEach((f, i) => {
      let mods = [];
      try { mods = listOf(op.Modified(f)); } catch (err) { mods = []; }
      if (mods.length) { for (const m of mods) { give(m, b.names[i]); m.delete(); } return; }
      let gone = false;
      try { gone = op.IsDeleted(f); } catch (err) { gone = false; }
      if (!gone) give(f, b.names[i]);
    });
    for (const [src, nm] of generated || []) {
      let g = [];
      try { g = listOf(op.Generated(src)); } catch (err) { g = []; }
      g.forEach((s, k) => { give(s, [nm + (g.length > 1 ? '.' + k : '')]); s.delete(); });
    }
    { const bare = faces.map((f, i) => i).filter(i => !names[i].length), rank = bare.length ? stableRank(faces, bare) : null; for (const i of bare) names[i].push(fid + '.m' + rank.get(i)); }
    return { faces, names };
  }
  /* a body split into its solids, each a body of its own (names kept face by face) */
  function splitBody(b, idOf) {
    return solidsOf(b.shape).map((s, k) => { const faces = subShapes(s, TA.TopAbs_FACE); return mkBody(idOf(k), s, faces, faces.map(f => { const i = b.ix(f); return i >= 0 ? b.names[i].slice() : []; })); });
  }
  /* edges of a body and the faces each lies on (made once a body is asked) */
  function edgesOf(b) {
    if (b.edges) return b.edges;
    b.edges = subShapes(b.shape, TA.TopAbs_EDGE);
    const eix = indexer(b.edges);
    b.edgeFaces = b.edges.map(() => []);
    b.faces.forEach((f, i) => { for (const e of subShapes(f, TA.TopAbs_EDGE)) { const j = eix(e); if (j >= 0 && !b.edgeFaces[j].includes(i)) b.edgeFaces[j].push(i); e.delete(); } });
    return b.edges;
  }
  /* a face's normal out of the material, at the middle of its parameters */
  function faceNormalMid(face) {
    const s = T(new oc.BRepAdaptor_Surface(face, true)), u = (s.FirstUParameter() + s.LastUParameter()) / 2, v = (s.FirstVParameter() + s.LastVParameter()) / 2;
    const p = T(new oc.gp_Pnt()), du = T(new oc.gp_Vec()), dv = T(new oc.gp_Vec());
    s.D1(u, v, p, du, dv);
    let n = v3.cross([du.X(), du.Y(), du.Z()], [dv.X(), dv.Y(), dv.Z()]);
    if (face.Orientation() === oc.TopAbs_Orientation.TopAbs_REVERSED) n = v3.mul(n, -1);
    return n;
  }
  const centreOf = (b, i) => { b.cent = b.cent || []; if (!b.cent[i]) { const p = props(b.faces[i], 'a'); b.cent[i] = p.c; } return b.cent[i]; };
  function edgeMid(e) { const c = T(new oc.BRepAdaptor_Curve(e)); return xyz(T(c.Value((c.FirstParameter() + c.LastParameter()) / 2))); }
  const midOf = (b, j) => { b.mids = b.mids || []; if (!b.mids[j]) b.mids[j] = edgeMid(edgesOf(b)[j]); return b.mids[j]; };
  /* ---------- picks to refs, and refs back to faces and edges ---------- */
  function refOf(S, pick) {
    const b = S.parts.find(p => p.id === pick.part);
    if (!b) throw new Error('that part is not there');
    if (pick.kind === 'part') return { kind: 'part', part: b.id };
    if (pick.kind === 'face') { const i = pick.index; if (!b.faces[i]) throw new Error('no such face'); const type = surfType(b.faces[i]); return Object.assign({ kind: 'face', part: b.id, names: b.names[i].slice(0, 4), pt: centreOf(b, i).map(r6), type }, type === 'plane' ? { out: true } : {}); }
    if (pick.kind === 'edge') {
      const j = pick.index; edgesOf(b);
      if (!b.edges[j]) throw new Error('no such edge');
      const fs = b.edgeFaces[j];
      return { kind: 'edge', part: b.id, faces: fs.map(i => b.names[i][0]), pt: midOf(b, j).map(r6), type: curveType(b.edges[j]) };
    }
    if (pick.kind === 'vertex') { const vs = vertsOf(b); return { kind: 'vertex', part: b.id, faces: vertFaces(b)[pick.index].map(i => b.names[i][0]).slice(0, 6), pt: xyz(T(oc.BRep_Tool.Pnt(vs[pick.index]))).map(r6) }; }
    throw new Error('not a pick');
  }
  const r6 = v => +v.toFixed(6);
  const near = (a, b) => v3.len(v3.sub(a, b));
  function bodyFor(S, ref) { return S.parts.find(p => p.id === ref.part) || null; }
  function findFace(S, ref) {
    const cands = [];
    for (const b of [bodyFor(S, ref), ...S.parts].filter(Boolean)) {
      b.faces.forEach((f, i) => { if (b.names[i].some(n => ref.names.includes(n))) cands.push([b, i]); });
      if (cands.length) break;
    }
    if (cands.length === 1) return { b: cands[0][0], i: cands[0][1] };
    if (cands.length) { let best = null, bd = Infinity; for (const [b, i] of cands) { const d = distance(vertexAt(ref.pt), b.faces[i]).d + 1e-9 * near(centreOf(b, i), ref.pt); if (d < bd) { bd = d; best = { b, i }; } } return best; }
    // the name gone: the nearest face to the point, if it is on it
    let best = null, bd = Infinity;
    for (const b of S.parts) b.faces.forEach((f, i) => { const d = distance(vertexAt(ref.pt), f).d; if (d < bd) { bd = d; best = { b, i }; } });
    if (best && bd < 1e-4) return best;
    throw new Error('a chosen face is no longer there');
  }
  function findEdge(S, ref, byName) {
    const cands = [];
    for (const b of [bodyFor(S, ref), ...S.parts].filter(Boolean)) {
      edgesOf(b);
      b.edgeFaces.forEach((fs, j) => {
        const [n0, n1] = ref.faces;
        const has = (i, n) => b.names[i].includes(n);
        const ok = fs.length === 2 ? (has(fs[0], n0) && has(fs[1], n1)) || (has(fs[0], n1) && has(fs[1], n0)) : fs.length === 1 && has(fs[0], n0) && (n1 === undefined || n1 === n0);
        if (ok) cands.push([b, j]);
      });
      if (cands.length) break;
    }
    if (cands.length) { let best = null, bd = Infinity; for (const [b, j] of cands) { const d = near(midOf(b, j), ref.pt); if (d < bd) { bd = d; best = { b, j }; } } return best; }
    // (byName: for a sketch that follows this edge, only an edge still known by its faces will do)
    if (byName) throw new Error('a chosen edge is no longer there');
    let best = null, bd = Infinity;
    for (const b of S.parts) { edgesOf(b); b.edges.forEach((e, j) => { const d = near(midOf(b, j), ref.pt); if (d < bd) { bd = d; best = { b, j }; } }); }
    if (best && bd < 1e-4) return best;
    throw new Error('a chosen edge is no longer there');
  }
  /* a face or an edge not found because the feature that makes it comes further down the list (after: the features there)
     is said to be so */
  function madeLater(after, rep, f) {
    const m = rep && rep.ok === false && /^a chosen (edge|face) is no longer there$/.exec(rep.error || '');
    if (!m) return rep;
    const ids = new Set(JSON.stringify(f).match(/[A-Za-z0-9]+/g)), g = after.find(x => x.id !== f.id && ids.has(x.id));
    return g ? Object.assign({}, rep, { error: '“' + g.name + '”, which makes a chosen ' + m[1] + ', comes after it in the list: move it back below “' + g.name + '”' }) : rep;
  }
  const vertsOf = b => (b.verts || (b.verts = subShapes(b.shape, TA.TopAbs_VERTEX)));
  /* the faces that meet at each vertex of a body (made once asked) */
  function vertFaces(b) {
    if (b.vertFaces) return b.vertFaces;
    const vs = vertsOf(b), vix = indexer(vs);
    b.vertFaces = vs.map(() => []);
    b.faces.forEach((f, i) => { for (const v of subShapes(f, TA.TopAbs_VERTEX)) { const j = vix(v); if (j >= 0 && !b.vertFaces[j].includes(i)) b.vertFaces[j].push(i); v.delete(); } });
    return b.vertFaces;
  }
  /* a corner found again by the faces that met at it (the nearest to where it was, if several do) */
  function findVertex(S, ref) {
    let best = null, bd = Infinity;
    for (const b of [bodyFor(S, ref), ...S.parts].filter(Boolean)) {
      const vs = vertsOf(b), vf = vertFaces(b);
      vs.forEach((v, j) => { if (!ref.faces.every(n => vf[j].some(i => b.names[i].includes(n)))) return; const q = xyz(T(oc.BRep_Tool.Pnt(v))), d = near(q, ref.pt); if (d < bd) { bd = d; best = q; } });
      if (best) break;
    }
    if (!best) throw new Error('a chosen corner is no longer there');
    return best;
  }
  function surfType(f) {
    const s = T(new oc.BRepAdaptor_Surface(f, true)), t = s.GetType(), G = oc.GeomAbs_SurfaceType;
    return t === G.GeomAbs_Plane ? 'plane' : t === G.GeomAbs_Cylinder ? 'cylinder' : t === G.GeomAbs_Cone ? 'cone' : t === G.GeomAbs_Sphere ? 'sphere' : t === G.GeomAbs_Torus ? 'torus' : 'surface';
  }
  function curveType(e) { const c = T(new oc.BRepAdaptor_Curve(e)), t = c.GetType(), G = oc.GeomAbs_CurveType; return t === G.GeomAbs_Line ? 'line' : t === G.GeomAbs_Circle ? 'circle' : 'curve'; }
  /* a planar face's frame. out: its normal out of the material, as every reference made now asks (refOf). Without it, as
     references from before: the plane's own way, which on a face whose plane is written left-handed (most chamfers, a
     mirrored part's faces) looks into the part; what was made on one stays the way it went */
  function faceFrame(f, out) {
    const s = T(new oc.BRepAdaptor_Surface(f, true));
    if (s.GetType() !== oc.GeomAbs_SurfaceType.GeomAbs_Plane) throw new Error('the face is not flat');
    const ax = T(T(s.Plane()).Position());
    let n = xyz(T(ax.Direction()));
    if (f.Orientation() === oc.TopAbs_Orientation.TopAbs_REVERSED) n = v3.mul(n, -1);
    if (out) n = faceNormalMid(f);
    return frameOfNormal(xyz(T(ax.Location())), n);
  }
  function lineOfEdge(e) {
    const c = T(new oc.BRepAdaptor_Curve(e)), G = oc.GeomAbs_CurveType;
    if (c.GetType() === G.GeomAbs_Line) { const a = xyz(T(c.Value(c.FirstParameter()))), b = xyz(T(c.Value(c.LastParameter()))); return { p: a, d: v3.unit(v3.sub(b, a)) }; }
    if (c.GetType() === G.GeomAbs_Circle) { const ax = T(T(c.Circle()).Axis()); return { p: xyz(T(ax.Location())), d: xyz(T(ax.Direction())) }; }
    throw new Error('the edge is neither straight nor round');
  }
  /* ---------- planes ---------- */
  /* the document being made; is a feature no longer in it; and one that is there and suppressed, by its name ('' if it is not) */
  let docNow = null;
  const featNow = id => (docNow ? docNow.features.find(f => f.id === id) : null);
  const gone = id => !!docNow && !featNow(id);
  const suppName = id => { const f = featNow(id); return f && f.suppressed ? '“' + f.name + '” is suppressed: unsuppress it, or choose another' : ''; };
  function planeFrame(S, ref) {
    if (!ref) throw new Error('no plane chosen');
    if (ref.std) return STD_PLANES[ref.std];
    if (ref.feature) { const F = S.frames[ref.feature]; if (!F) throw new Error(gone(ref.feature) ? 'its plane was deleted: choose another' : suppName(ref.feature) ? 'its plane ' + suppName(ref.feature) : 'its plane is not there (it failed, or is after the rollback bar)'); return F; }
    const { b, i } = findFace(S, ref);
    return faceFrame(b.faces[i], ref.out === true);
  }
  /* ---------- sketches: their shapes as edges, and their regions as faces ---------- */
  /* a smooth curve through points of the sketch's plane (an ellipse's or a spline's, taken finely along it): one
     edge, within a thousandth of a micron of them */
  function curveEdge(F, pts) {
    if (pts.length < 2) throw new Error('a curve of one point');
    if (pts.length === 2) return T(new oc.BRepBuilderAPI_MakeEdge(pnt(toWorld(F, pts[0])), pnt(toWorld(F, pts[1])))).Edge();
    const arr = T(new oc.NCollection_Array1_gp_Pnt(1, pts.length));
    pts.forEach((q, i) => arr.SetValue(i + 1, pnt(toWorld(F, q))));
    const mk = T(new oc.GeomAPI_PointsToBSpline(arr, Math.min(3, pts.length - 1), 8, oc.GeomAbs_Shape.GeomAbs_C1, 1e-7));
    if (!mk.IsDone()) throw new Error('a curve could not be made through its points');
    return T(new oc.BRepBuilderAPI_MakeEdge(mk.Curve())).Edge();
  }
  /* the same curve as several edges end to end, a dozen points to each: the kernel measures a face's area and a
     solid's volume by sampling each edge of its outline, and one long edge of many bends is sampled too thinly */
  function curveEdges(F, pts) {
    const out = [], per = 12;
    for (let i = 0; i + 1 < pts.length; i += per) out.push(curveEdge(F, pts.slice(i, Math.min(pts.length, i + per + 1))));
    return out;
  }
  function entEdges(F, ents) {
    const out = [];
    for (const e of ents) {
      if (e.k || e.t === 'point' || e.t === 'text' || e.t === 'image') continue;
      if (e.t === 'ellipse' || e.t === 'spline') { const P = curvePts(e, 1.5); if (curveIsClosed(e)) P.push(P[0]); try { for (const edge of curveEdges(F, P)) out.push({ e, edge }); } catch (err) { /* left out */ } continue; }
      let edge;
      if (e.t === 'line') { if (Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) < 1e-9) continue; edge = T(new oc.BRepBuilderAPI_MakeEdge(pnt(toWorld(F, e.a)), pnt(toWorld(F, e.b)))).Edge(); }
      else {
        const circ = T(new oc.gp_Circ(T(new oc.gp_Ax2(pnt(toWorld(F, e.c)), gdir(F.n), gdir(F.x))), e.r));
        edge = e.t === 'circle' ? T(new oc.BRepBuilderAPI_MakeEdge(circ)).Edge() : T(new oc.BRepBuilderAPI_MakeEdge(circ, e.a0 * DEGR, (e.a0 + arcSweep(e)) * DEGR)).Edge();
      }
      out.push({ e, edge });
    }
    return out;
  }
  /* a region's outline (its corners where the page found them, each side knowing its shape) as a wire of true
     lines and arcs: each corner set exactly where its two shapes cross or end, each run of steps along one arc
     made one arc */
  function ringWire(F, ring) {
    const n = ring.length, src = ring.src, mw = T(new oc.BRepBuilderAPI_MakeWire());
    const circOf = e => T(new oc.gp_Circ(T(new oc.gp_Ax2(pnt(toWorld(F, e.c)), gdir(F.n), gdir(F.x))), e.r));
    const turn = [];
    for (let i = 0; i < n; i++) if (src[(i - 1 + n) % n] !== src[i]) turn.push(i);
    const free = e => e.t === 'ellipse' || e.t === 'spline';
    if (!turn.length) {
      if (!src[0] || src[0].t === 'line') throw new Error('an outline of one line');
      // an ellipse or a closed spline all the way round: through the points the page drew it with
      if (free(src[0])) for (const ed of curveEdges(F, ring.concat([ring[0]]))) mw.Add(ed); else mw.Add(T(new oc.BRepBuilderAPI_MakeEdge(circOf(src[0]))).Edge());
      return mw.Wire();
    }
    const ends = e => (e.t === 'line' ? [e.a, e.b] : e.t === 'arc' ? [e.a0, e.a0 + arcSweep(e)].map(a => [e.c[0] + e.r * Math.cos(a * DEGR), e.c[1] + e.r * Math.sin(a * DEGR)]) : []);
    const exact = i => {
      const A = src[(i - 1 + n) % n], B = src[i], q = ring[i], reach = 0.02 + 0.002 * Math.max(A.r || 0, B.r || 0);
      let best = q, bd = reach;
      for (const c of [...entCross(A, B), ...ends(A), ...ends(B)]) { const d = Math.hypot(c[0] - q[0], c[1] - q[1]); if (d < bd) { bd = d; best = c; } }
      // shapes that only just touch here (or miss by a hair): the corner is put on the round one, and the other's side ends there
      if (best === q) { const round = e => e.t === 'arc' || e.t === 'circle', Rn = round(A) ? A : round(B) ? B : null; if (Rn) { const d = Math.hypot(q[0] - Rn.c[0], q[1] - Rn.c[1]) || 1; best = [Rn.c[0] + (q[0] - Rn.c[0]) / d * Rn.r, Rn.c[1] + (q[1] - Rn.c[1]) / d * Rn.r]; } }
      return best;
    };
    const P = turn.map(exact), m2pi = a => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    // where a side truly starts and stops: a line at its corners; an arc on its own circle, which a corner shared with
    // another arc a hair off it is not quite on (the hair is then bridged by a line as short)
    const onRound = (E, z) => { const d = Math.hypot(z[0] - E.c[0], z[1] - E.c[1]) || 1; return [E.c[0] + (z[0] - E.c[0]) / d * E.r, E.c[1] + (z[1] - E.c[1]) / d * E.r]; };
    const span = turn.map((i0, k) => { const E = src[i0], p = P[k], q = P[(k + 1) % turn.length]; return E.t === 'line' || free(E) ? [p, q] : [onRound(E, p), onRound(E, q)]; });
    turn.forEach((i0, k) => {
      { const was = span[(k - 1 + turn.length) % turn.length][1], now = span[k][0], gap = Math.hypot(now[0] - was[0], now[1] - was[1]); if (gap > 1e-9 && gap < 4 * WELD) mw.Add(T(new oc.BRepBuilderAPI_MakeEdge(pnt(toWorld(F, was)), pnt(toWorld(F, now)))).Edge()); }
      const i1 = turn[(k + 1) % turn.length], E = src[i0], p = P[k], q = P[(k + 1) % turn.length], gap = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (E.t === 'line') { if (gap > 1e-9) mw.Add(T(new oc.BRepBuilderAPI_MakeEdge(pnt(toWorld(F, p)), pnt(toWorld(F, q)))).Edge()); return; }
      // a stretch of an ellipse or a spline: a curve through the corners the page stepped along it, from one true end to the other
      if (free(E)) { const steps2 = (i1 - i0 + n) % n || n, mids = []; for (let j = 1; j < steps2; j++) mids.push(ring[(i0 + j) % n]); for (const ed of curveEdges(F, [p, ...mids, q])) mw.Add(ed); return; }
      // the way round the circle the outline goes: by a corner in the middle of the run (or the middle of its one step)
      const steps = (i1 - i0 + n) % n || n, mid = steps > 1 ? ring[(i0 + Math.floor(steps / 2)) % n] : [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const an = z => Math.atan2(z[1] - E.c[1], z[0] - E.c[0]), ap = an(p), aq = an(q), am = an(mid);
      const whole = gap < 1e-9, ccw = whole ? true : m2pi(am - ap) < m2pi(aq - ap), a0 = ccw ? ap : aq, sweep = whole ? 2 * Math.PI : ccw ? m2pi(aq - ap) : m2pi(ap - aq);
      if (sweep > 1e-12) mw.Add(T(new oc.BRepBuilderAPI_MakeEdge(circOf(E), a0, a0 + sweep)).Edge());
    });
    if (!mw.IsDone()) throw new Error('an outline that does not close');
    return mw.Wire();
  }
  /* a face of an outline and the holes in it, checked against the area it should have */
  function ringFace(F, outer, holes, area) {
    let face = T(new oc.BRepBuilderAPI_MakeFace(ringWire(F, outer), true)).Face();
    for (const hole of holes) {
      const hf = T(new oc.BRepBuilderAPI_MakeFace(ringWire(F, hole), true)).Face(), op = T(new oc.BRepAlgoAPI_Cut());
      op.SetArguments(listFrom([face])); op.SetTools(listFrom([hf])); op.Build(prog());
      // (a hole that touches the outline leaves the region in pieces that meet at a point: kept together as one region)
      const fs = op.IsDone() ? subShapes(op.Shape(), TA.TopAbs_FACE) : [];
      if (!fs.length) throw new Error('a hole that does not cut');
      face = fs.length === 1 ? fs[0] : compound(fs);
    }
    if (Math.abs(props(face, 'a').m - area) > 0.02 * area + 1e-3) throw new Error('a face of the wrong size');
    return face;
  }
  /* several regions chosen that touch: one face of each group of them, its outline what is left of theirs when
     the sides they share are taken away. (One face pushed makes one solid; pushing each region and joining the
     solids is where the joining goes wrong, on sides that are arcs.) */
  function unionFaces(sk, idx) {
    const ids = new Map(), id = v => { if (!ids.has(v)) ids.set(v, ids.size); return ids.get(v); }, sides = [];
    for (const i of idx) for (const ring of [sk.regions[i].outer, ...sk.regions[i].holes]) ring.forEach((v, k) => sides.push({ a: id(v), b: id(ring[(k + 1) % ring.length]), p: v, src: ring.src[k] }));
    const have = new Set(sides.map(x => x.a + '>' + x.b)), left = sides.filter(x => !have.has(x.b + '>' + x.a)), from = new Map();
    for (const x of left) { if (!from.has(x.a)) from.set(x.a, []); from.get(x.a).push(x); }
    const area = P => { let t = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; t += p[0] * q[1] - q[0] * p[1]; } return t / 2; };
    const loops = [];
    for (const x0 of left) {
      if (x0.used) continue;
      const ring = [], src = [];
      for (let x = x0, guard = 0; x && !x.used && guard < 100000; guard++) { x.used = true; ring.push(x.p); src.push(x.src); x = (from.get(x.b) || []).find(y => !y.used); }
      if (ring.length >= 3) loops.push(Object.assign(ring, { src, area: area(ring) }));
    }
    const outers = loops.filter(r => r.area > 0).map(r => ({ outer: r, holes: [] }));
    for (const h of loops.filter(r => r.area < 0)) { let best = null; for (const o of outers) if (o.outer.area > -h.area && inside(o.outer, h[0]) && (!best || o.outer.area < best.outer.area)) best = o; if (best) best.holes.push(h); }
    return outers.map(o => ringFace(sk.frame, o.outer, o.holes, o.outer.area + o.holes.reduce((t, h) => t + h.area, 0)));
  }
  /* a sketch's regions as faces: the regions the page finds (core/sketch.js, the same ones it shows and lets be
     chosen), each made of true lines and arcs, its holes cut out. (OpenCascade's own splitting of the plane by
     the sketch's edges gives wrong faces where a line meets two arcs it is tangent to, as slots laid end on end do.) */
  function regionFaces(sk) {
    if (sk.faces) return sk.faces;
    const made = [];
    let Rs = [];
    try { Rs = regionsOf(sk.ents); for (const R of Rs) { try { made.push(ringFace(sk.frame, R.outer, R.holes, R.area)); } catch (err) { /* left to the splitter below */ made.push(null); } } } catch (err) { made.length = 0; made.push(null); }
    if (made.length && made.every(Boolean)) { sk.regions = Rs; return (sk.faces = made); }
    // (shapes a hair apart made the same first, and the split told how near counts as touching: curves that all but
    // coincide otherwise give faces that cut nothing, or everything)
    const F = sk.frame, es = entEdges(F, weldEnts(sk.ents));
    if (!es.length) return (sk.faces = []);
    let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (const { e } of es) for (const p of e.t === 'line' ? [e.a, e.b] : [[e.c[0] - e.r, e.c[1] - e.r], [e.c[0] + e.r, e.c[1] + e.r]]) { lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1])]; hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1])]; }
    const m = Math.max(hi[0] - lo[0], hi[1] - lo[1]) * 0.25 + 1, U = [lo[0] - m, hi[0] + m], W = [lo[1] - m, hi[1] + m];
    const pln = T(new oc.gp_Pln(T(new oc.gp_Ax3(pnt(F.o), gdir(F.n), gdir(F.x)))));
    const big = T(new oc.BRepBuilderAPI_MakeFace(pln, U[0], U[1], W[0], W[1])).Face();
    const sp = T(new oc.BRepAlgoAPI_Splitter());
    sp.SetArguments(listFrom([big])); sp.SetTools(listFrom(es.map(x => x.edge)));
    try { sp.SetFuzzyValue(WELD); } catch (err) { /* this build has no fuzzy value: exact */ }
    sp.Build(prog());
    const eps = m * 0.1;
    sk.faces = subShapes(sp.Shape(), TA.TopAbs_FACE).filter(f => { const b = oc.BRepTools.UVBounds(f); return b.UMin > U[0] + eps && b.UMax < U[1] - eps && b.VMin > W[0] + eps && b.VMax < W[1] - eps; });
    return sk.faces;
  }
  /* A cut's regions, with the model's own holes in them taken too: a region of the sketch that is a hole of a chosen
     region, drawn only by edges of the model brought into the sketch (ref), where the parts have nothing in what the
     cut would take of it. Left out, the cut's side there lies on the hole's own wall, and the two all but
     coinciding leave slivers of face and thin tubes standing where the hole was. A region with anything in it (a
     boss the cut goes round, a hole not as deep as the cut) stays out, as chosen. pieces(faces) gives the bodies
     the cut would make of them. */
  function withEmptyHoles(S, sk, pts, targets, pieces) {
    regionFaces(sk);
    const Rs = sk.regions;
    if (!Rs || !pts || !pts.length) return pts;
    const chosen = new Set(pts.map(q => (sk.was && regionAt(Rs, carryPt(sk.was, sk.ents, q))) || regionAt(Rs, q)).filter(Boolean));
    const parts = targets && targets.length ? S.parts.filter(p => targets.includes(p.id)) : S.parts;
    const more = [];
    for (const r of Rs) {
      if (chosen.has(r) || !r.outer.src || !r.outer.src.every(e => e && e.ref)) continue;
      if (![...chosen].some(c => (c.holes || []).some(hole => inside(hole, r.pt)))) continue;
      try {
        let has = 0;
        for (const b of pieces(subShapes(sk.faces[Rs.indexOf(r)], TA.TopAbs_FACE))) for (const part of parts) {
          const op = T(new oc.BRepAlgoAPI_Common());
          op.SetArguments(listFrom([part.shape])); op.SetTools(listFrom([b.shape])); op.Build(prog());
          if (!op.IsDone()) { has = Infinity; break; }
          has += Math.abs(props(op.Shape(), 'v').m);
        }
        // (nothing: less than a hundredth of a millimetre's depth of it, all told)
        if (has < Math.abs(r.area) * 0.01) more.push(r.pt);
      } catch (err) { /* not known to be empty: left as chosen */ }
    }
    return more.length ? pts.concat(more) : pts;
  }
  function sketchOf(S, id) {
    const sk = S.sketches[id];
    if (!sk) throw new Error(!id ? 'no sketch chosen' : gone(id) ? 'its sketch was deleted: choose another' : suppName(id) ? 'its sketch ' + suppName(id) : 'its sketch is not there (it failed, or is after the rollback bar)');
    return sk;
  }
  function pickRegions(sk0, pts, split) {
    let sk = sk0, faces = regionFaces(sk0), parents = null;
    if (!faces.length) throw new Error('the sketch has no closed regions');
    if (!pts || !pts.length) throw new Error('no region of the sketch is chosen');
    // split: the sketch's regions cut by the model's edges in its plane, each piece a region of its own (a piece is
    // of the sketch only inside one of the sketch's own regions: the rest of a face is not)
    if (split && sk0.extra && sk0.extra.length && sk0.regions) {
      if (!sk0.cut) sk0.cut = { frame: sk0.frame, ents: sk0.ents.concat(sk0.extra), was: sk0.was };
      const f2 = regionFaces(sk0.cut);
      if (f2.length && sk0.cut.regions) { sk = sk0.cut; faces = f2; parents = sk0.regions; }
    }
    const out = [];
    // (where the faces are the page's regions, the region a point is in is found as the page finds it: its point for a
    // sliver beside a circle can be a hair inside the true circle, the page's circle being drawn in short steps)
    const at = q => { if (sk.regions) { const r = regionAt(sk.regions, q); return r && (!parents || regionAt(parents, r.pt)) ? faces[sk.regions.indexOf(r)] : undefined; } const v = vertexAt(toWorld(sk.frame, q)); return faces.find(ff => distance(v, ff).d < 1e-6); };
    for (const pt of pts) {
      // a sketch that has just followed the model: the point as it follows its shape, else where it was
      const f = (sk0.was && at(carryPt(sk0.was, sk0.ents, pt))) || at(pt);
      if (!f) throw new Error('a chosen region of the sketch is no longer there: choose the regions again');
      if (!out.includes(f)) out.push(f);
    }
    // regions that touch pushed as one face (where the faces are the page's regions, each known by its outline)
    const each = L => L.flatMap(f => subShapes(f, TA.TopAbs_FACE));
    if (out.length > 1 && sk.regions) { try { return each(unionFaces(sk, out.map(f => faces.indexOf(f)))); } catch (err) { /* each on its own, as before */ } }
    return each(out);
  }
  /* the sketch shape an edge of a region face came from (its middle on the shape) */
  function entOfEdge(sk, edge, shift) {
    const q = toPlane(sk.frame, v3.sub(edgeMid(edge), shift || [0, 0, 0]));
    let best = null, bd = Infinity;
    for (const e of sk.ents) { if (e.k || e.t === 'point') continue; const d = distToEnt(e, q); if (d < bd) { bd = d; best = e; } }
    return best && bd < 1e-4 ? best.id : null;
  }
  /* ---------- the size of everything: how far "through all" goes ---------- */
  function bigLength(S, F) {
    let d = 100;
    for (const b of S.parts) { const bb = bbox(b.shape); if (!bb) continue; d = Math.max(d, near(bb[0], bb[1]) + near(F.o, bb[0]) + near(F.o, bb[1])); }
    return 2 * d;
  }
  /* ---------- solids from faces ---------- */
  function moved(shape, trsf) { return T(new oc.BRepBuilderAPI_Transform(shape, trsf, true, false)).Shape(); }
  const shift = v => { const t = T(new oc.gp_Trsf()); t.SetTranslation(gvec(v)); return t; };
  /* a region face pushed from a to b along d, its faces named: the sketch shape's id for a side, capA and capB the ends */
  function prism(sk, face, d, a, b, fid, capA, capB) {
    const base = Math.abs(a) > 1e-12 ? oc.TopoDS.Face(moved(face, shift(v3.mul(d, a)))) : face;
    const mk = T(new oc.BRepPrimAPI_MakePrism(base, gvec(v3.mul(d, b - a)), false, true));
    const shape = mk.Shape(), first = T(mk.FirstShape()), last = T(mk.LastShape());
    const sideNames = new Map();
    for (const e of subShapes(base, TA.TopAbs_EDGE)) {
      const ent = entOfEdge(sk, e, v3.mul(d, a)), nm = fid + '.' + (ent || 'side');
      for (const g of listOf(mk.Generated(e))) { sideNames.set(hash(g), [g, nm]); }
    }
    return fresh(fid, shape, f => { if (f.IsSame(first)) return fid + '.' + capA; if (f.IsSame(last)) return fid + '.' + capB; const s = sideNames.get(hash(f)); return s && s[0].IsSame(f) ? s[1] : null; });
  }
  /* a body copied (moved by nothing, as a copy), edges and corners its own, its faces keeping their names */
  function ownBody(b) {
    const cp = T(new oc.BRepBuilderAPI_Transform(b.shape, T(new oc.gp_Trsf()), true, false));
    return mkBody(b.id, cp.Shape(), b.faces.map(f => oc.TopoDS.Face(cp.ModifiedShape(f))), b.names);
  }
  const checksOut = s => { try { return T(new oc.BRepCheck_Analyzer(s, true, false)).IsValid(); } catch (err) { return true; } };
  /* a boolean of bodies, its faces that lie on one surface merged into one face. The merging changes edges in
     place, the boolean's and those it shares with what went in, and where small pieces meet a face along arcs it
     can leave a solid the kernel's check fails (and a part that fails it can be rounded or bevelled nowhere). So the
     boolean is made on copies of the bodies, and if the merged result fails the check it is made again on fresh
     copies and kept as it came (checked once: the check is as slow as the boolean). run(bodies) makes the boolean
     and returns it; the result is { op, bodies }, the copies its names are carried from. */
  function booleanOf(bodies, run) {
    let ins = bodies.map(ownBody), op = run(ins);
    op.SimplifyResult(true, true, 1e-6);
    if (!checksOut(op.Shape())) { ins = bodies.map(ownBody); op = run(ins); }
    return { op, bodies: ins };
  }
  /* bodies fused into one (names carried) */
  function fuseAll(bodies, fid, id) {
    if (bodies.length === 1) return Object.assign({}, bodies[0], { id: id || bodies[0].id });
    const { op, bodies: ins } = booleanOf(bodies, bs => {
      const op = T(new oc.BRepAlgoAPI_Fuse());
      op.SetArguments(listFrom([bs[0].shape])); op.SetTools(listFrom(bs.slice(1).map(b => b.shape))); op.Build(prog());
      if (!op.IsDone()) throw new Error('the pieces could not be joined');
      return op;
    });
    const shape = op.Shape(), c = carried(op, ins, shape, fid);
    return mkBody(id || bodies[0].id, shape, c.faces, c.names);
  }
  function cutBody(target, tool, fid, kind) {
    const { op, bodies: ins } = booleanOf([target, tool], ([a, b]) => {
      const op = T(kind === 'common' ? new oc.BRepAlgoAPI_Common() : new oc.BRepAlgoAPI_Cut());
      op.SetArguments(listFrom([a.shape])); op.SetTools(listFrom([b.shape])); op.Build(prog());
      if (!op.IsDone()) throw new Error(kind === 'common' ? 'the intersection could not be made' : 'the cut could not be made');
      return op;
    });
    const shape = op.Shape(), c = carried(op, ins, shape, fid);
    return mkBody(target.id, shape, c.faces, c.names);
  }
  /* what a feature adds or takes away, checked: with no solid in it there is nothing to add or cut. (An intersect with
     nothing keeps nothing of the parts, as it always has: it is warned of, by keptNone, and a saved part stays as it was) */
  function hasSolid(tool, why, op) { if (op !== 'intersect' && !solidsOf(tool.shape).length) throw new Error(why); return tool; }
  const keptNone = (tool, op) => (op === 'intersect' && !solidsOf(tool.shape).length ? { warn: 'It makes nothing, so an intersect keeps nothing of the parts' } : {});
  /* and of a feature that adds nothing to the parts it is for, or takes nothing from them: warned of, the parts left as they
     are. was, now: the parts before and after it; turn: what sends it the other way ('depth' or 'flip'), if anything does */
  const volOf = b => (b.vol === undefined ? (b.vol = props(b.shape, 'v').m) : b.vol);
  function didNothing(was, now, tool, f, made, turn) {
    if (!(f.op === 'add' || f.op === 'remove') || made.length || was.length !== now.length) return {};
    const all = L => L.reduce((s, b) => s + volOf(b), 0), v0 = all(was);
    if (Math.abs(all(now) - v0) > Math.max(1e-6 * Math.abs(volOf(tool)), 1e-9 * v0)) return {};
    return { warn: (f.op === 'add' ? 'It adds nothing: all of it is inside the part already' : 'It removes nothing: there is nothing of the part where it cuts')
      + (turn ? '. It may be going the wrong way: try ' + (turn === 'depth' ? 'a depth below 0' : 'Opposite direction') : '. It may be in the wrong place, or going the wrong way') };
  }
  /* and of one that leaves nothing at all of a part it cuts or intersects: warned of, by the part's name (lost: the ids) */
  function leftNone(was, now, lost) {
    const names = was.map((p, i) => [p.id, partLook(docNow, p.id, i).name]).filter(([id]) => lost.includes(id) && !now.some(p => p.id === id)).map(x => x[1]);
    return names.length ? { warn: 'It leaves nothing of ' + (names.length > 3 ? names.length + ' parts' : names.join(names.length > 2 ? ', ' : ' and ')) } : {};
  }
  const touches = (a, b) => distance(a.shape, b.shape).d < 1e-6;
  /* a tool body applied to the parts: new parts, added to them, cut from them, or kept where it meets them */
  function applyTool(S, fid, tool, op, targets) {
    const parts = S.parts.slice(), made = [];
    const pick = () => (targets && targets.length ? parts.filter(p => targets.includes(p.id)) : parts.filter(p => op !== 'add' || touches(p, tool)));
    if (op === 'new' || (op === 'add' && !pick().length)) {
      const bs = splitBody(tool, k => (k ? fid + '.' + k : fid));
      for (const b of bs) { let id = b.id; while (parts.some(p => p.id === id)) id += "'"; b.id = id; parts.push(b); made.push(id); }
      return { parts, made, lost: [] };
    }
    const tg = pick();
    if (!tg.length) throw new Error('there are no parts here to ' + (op === 'remove' ? 'cut' : 'intersect'));
    if (op === 'add') {
      const all = fuseAll(tg.concat([tool]), fid, tg[0].id);
      const bs = splitBody(all, k => (k ? tg[0].id + '.' + fid + '.' + k : tg[0].id));
      // solids that hold another target's faces keep that target's id
      for (const b of bs.slice(1)) { const t = tg.slice(1).find(x => x.names.some(ns => b.names.some(bn => bn[0] === ns[0]))); if (t && !bs.some(o => o !== b && o.id === t.id)) b.id = t.id; }
      const at = parts.indexOf(tg[0]);
      const rest = parts.filter(p => !tg.includes(p));
      rest.splice(Math.min(at, rest.length), 0, ...bs);
      return { parts: rest, made: [], lost: [] };
    }
    const out = [], lost = [];
    for (const p of parts) {
      if (!tg.includes(p)) { out.push(p); continue; }
      const bs = splitBody(cutBody(p, tool, fid, op === 'intersect' ? 'common' : 'cut'), k => (k ? p.id + '.' + fid + '.' + k : p.id));
      if (!bs.length) lost.push(p.id);
      out.push(...bs);
    }
    return { parts: out, made: [], lost };
  }
  const nextState = S => ({ parts: S.parts.slice(), frames: Object.assign({}, S.frames), tools: Object.assign({}, S.tools), sketches: Object.assign({}, S.sketches), threads: Object.assign({}, S.threads) });

  /* a sketch's shapes that came from edges of the model (src: the edge's ref) follow those edges: each is found
     again in the model as it is now and flattened onto the sketch's plane; if any has moved, the sketch is solved
     again, so what was drawn on it or dimensioned from it moves with it. True if the sketch changed. */
  /* the edges and corners of the model a sketch was measured from that have come loose: brought in (as construction)
     without the faces' names that say which they are, in a file from before that was put right, and no longer where
     the model has one. They are left as they are, so what was saved does not change; what to say of them, or '' */
  function looseRefs(S, f, F) {
    let left = f.ents.filter(e => e.ref && e.k && !e.src && ['point', 'line', 'circle', 'arc'].includes(e.t));
    if (!left.length) return '';
    const at = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-4;
    for (const b of S.parts) {
      if (left.some(e => e.t === 'point')) { const qs = vertsOf(b).map(v => toPlane(F, xyz(T(oc.BRep_Tool.Pnt(v))))); left = left.filter(e => e.t !== 'point' || !qs.some(q => at(q, e.c))); }
      for (const ed of edgesOf(b)) {
        if (!left.some(e => e.t !== 'point')) break;
        const sh = edgeShapes(ed, F), g = sh.length === 1 ? sh[0] : null;
        if (g) left = left.filter(e => !(e.t === 'line' ? g.t === 'line' && ((at(e.a, g.a) && at(e.b, g.b)) || (at(e.a, g.b) && at(e.b, g.a))) : g.t === e.t && at(e.c, g.c) && Math.abs(e.r - g.r) < 1e-4));
      }
    }
    if (!left.length) return '';
    const ids = new Set(left.map(e => e.id)), from = f.dims.filter(d => d.r.length > 1 && d.r.some(r => ids.has(r.e))).map(d => +d.v.toFixed(3) + (d.t === 'ang' ? '°' : ' mm')).slice(0, 4), one = left.length === 1, what = left.every(e => e.t === 'point') ? 'corner' : 'edge';
    return (one ? 'an ' + what + ' of the model' : left.length + ' ' + what + 's of the model') .replace('an corner', 'a corner') + ' brought into this sketch' + (from.length ? ' (' + (one ? 'the one ' : 'those ') + from.join(', ') + (from.length > 1 ? ' are' : ' is') + ' measured from)' : ' (dashed)') + (one ? ' no longer follows it. To mend it, open the sketch, delete that ' + what : ' no longer follow it. To mend it, open the sketch, delete those ' + what + 's') + ' and dimension from the model’s ' + what + ' again';
  }
  /* where an edge goes through a plane: points of the plane (an edge that lies in it, or misses it: none) */
  function pierceOf(edge, F) {
    const c = T(new oc.BRepAdaptor_Curve(edge)), t0 = c.FirstParameter(), t1 = c.LastParameter(), N = 96, out = [];
    const at = t => xyz(T(c.Value(t))), hOf = t => v3.dot(v3.sub(at(t), F.o), F.n);
    let tp = t0, hp = hOf(t0);
    for (let i = 1; i <= N; i++) {
      const t = t0 + (t1 - t0) * i / N, hh = hOf(t);
      if (Math.abs(hp) < 1e-9 && i === 1) out.push(toPlane(F, at(tp)));
      else if (Math.abs(hh) < 1e-9) { if (Math.abs(hp) >= 1e-9) out.push(toPlane(F, at(t))); }
      else if (hp * hh < 0) { let a = tp, b = t, ha = hp; for (let k = 0; k < 60; k++) { const m = (a + b) / 2, hm = hOf(m); if (ha * hm <= 0) b = m; else { a = m; ha = hm; } } out.push(toPlane(F, at((a + b) / 2))); }
      tp = t; hp = hh;
    }
    // (a closed edge that starts on the plane ends there too, and a sample may land on a crossing: each place once)
    return out.filter((q, i) => !out.slice(0, i).some(o => Math.hypot(o[0] - q[0], o[1] - q[1]) < 1e-6));
  }
  function followRefs(S, f, F) {
    let moved = false;
    const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-7;
    // silhouettes: each face's found again once, on its mesh as it is now; each shape takes the nearest of its kind
    const sils = new Map(), mid = g => (g.t === 'line' ? [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2] : g.t === 'spline' ? g.pts[Math.floor(g.pts.length / 2)] : g.c);
    for (const e of f.ents) {
      if (!e.ref || !e.src || e.src.kind !== 'silh') continue;
      const key = e.src.names.join('|') + '@' + e.src.pt.join(',');
      if (!sils.has(key)) { let got = []; try { const hit = findFace(S, { kind: 'face', part: e.src.part, names: e.src.names, pt: e.src.pt }); if (hit) got = silhouetteOf(coarseMesh(hit.b), hit.i, F); } catch (err) { got = []; } sils.set(key, got.map(g => ({ g, used: false }))); }
      let best = null, bd = Infinity; const m0 = mid(e);
      for (const c of sils.get(key)) { if (c.used || c.g.t !== e.t || (e.t === 'spline' && (c.g.pts.length !== e.pts.length || !!c.g.closed !== !!e.closed))) continue; const m1 = mid(c.g), d = Math.hypot(m1[0] - m0[0], m1[1] - m0[1]); if (d < bd) { bd = d; best = c; } }
      if (!best) continue;
      best.used = true;
      const g = best.g;
      if (e.t === 'line') { if (Math.hypot(g.a[0] - e.a[0], g.a[1] - e.a[1]) + Math.hypot(g.b[0] - e.b[0], g.b[1] - e.b[1]) > Math.hypot(g.b[0] - e.a[0], g.b[1] - e.a[1]) + Math.hypot(g.a[0] - e.b[0], g.a[1] - e.b[1])) [g.a, g.b] = [g.b, g.a]; if (!far(g.a, e.a) && !far(g.b, e.b)) continue; e.a = g.a; e.b = g.b; }
      else if (e.t === 'circle') { if (!far(g.c, e.c) && Math.abs(g.r - e.r) < 1e-7) continue; e.c = g.c; e.r = g.r; for (const d of f.dims) if ((d.t === 'rad' || d.t === 'dia') && d.r[0].e === e.id) { d.v = d.t === 'dia' ? 2 * e.r : e.r; d.x = String(+d.v.toFixed(6)); } }
      else if (e.t === 'spline') { if (g.pts.every((q, i) => !far(q, e.pts[i]))) continue; e.pts = g.pts; }
      else continue;
      const Em = new Map([[e.id, e]]);
      for (const c of f.cons) if (c.t === 'fix' && c.r[0].e === e.id && entKeys(e).includes(c.r[0].k)) c.at = hpt(Em, c.r[0]).slice();
      moved = true;
    }
    for (const e of f.ents) {
      if (!e.ref || !e.src || e.src.kind === 'silh') continue;
      if (e.src.kind === 'vertex') {
        if (e.t !== 'point') continue;
        let q; try { q = toPlane(F, findVertex(S, e.src)); } catch (err) { continue; }
        if (!far(q, e.c)) continue;
        e.c = q;
        for (const c of f.cons) if (c.t === 'fix' && c.r[0].e === e.id) c.at = q.slice();
        moved = true; continue;
      }
      if (e.t === 'point') {
        // a pierce point: where its edge goes through the sketch's plane now (the crossing nearest where it was)
        let qs; try { const hit = findEdge(S, e.src, true); qs = pierceOf(edgesOf(hit.b)[hit.j], F); } catch (err) { continue; }
        if (!qs.length) continue;
        const q = qs.reduce((a, b) => (Math.hypot(a[0] - e.c[0], a[1] - e.c[1]) <= Math.hypot(b[0] - e.c[0], b[1] - e.c[1]) ? a : b));
        if (!far(q, e.c)) continue;
        e.c = q;
        for (const c of f.cons) if (c.t === 'fix' && c.r[0].e === e.id) c.at = q.slice();
        moved = true; continue;
      }
      let g;
      try { const hit = findEdge(S, e.src, true), sh = edgeShapes(hit.b.edges[hit.j], F, e.src.round); if (sh.length !== 1 || sh[0].t !== e.t) continue; g = sh[0]; } catch (err) { continue; }
      if (e.t === 'line') {
        // the same way round as it was drawn
        if (Math.hypot(g.a[0] - e.a[0], g.a[1] - e.a[1]) + Math.hypot(g.b[0] - e.b[0], g.b[1] - e.b[1]) > Math.hypot(g.b[0] - e.a[0], g.b[1] - e.a[1]) + Math.hypot(g.a[0] - e.b[0], g.a[1] - e.b[1])) [g.a, g.b] = [g.b, g.a];
        if (!far(g.a, e.a) && !far(g.b, e.b)) continue;
        e.a = g.a; e.b = g.b;
      } else if (e.t === 'ellipse') {
        if (!far(g.c, e.c) && ['rx', 'ry', 'rot', 'u0', 'u1'].every(k => g[k] === e[k] || Math.abs(g[k] - e[k]) < 1e-7)) continue;
        for (const k of ['c', 'rx', 'ry', 'rot', 'u0', 'u1']) if (g[k] !== undefined) e[k] = g[k]; else delete e[k];
      } else {
        if (!far(g.c, e.c) && Math.abs(g.r - e.r) < 1e-7 && (e.t === 'circle' || (Math.abs(g.a0 - e.a0) < 1e-6 && Math.abs(g.a1 - e.a1) < 1e-6))) continue;
        e.c = g.c; e.r = g.r; if (e.t === 'arc') { e.a0 = g.a0; e.a1 = g.a1; }
        for (const d of f.dims) if ((d.t === 'rad' || d.t === 'dia') && d.r[0].e === e.id) { d.v = d.t === 'dia' ? 2 * e.r : e.r; d.x = String(+d.v.toFixed(6)); }
      }
      const Em = new Map([[e.id, e]]);
      for (const c of f.cons) if (c.t === 'fix' && c.r[0].e === e.id && entKeys(e).includes(c.r[0].k)) c.at = hpt(Em, c.r[0]).slice();
      moved = true;
    }
    if (moved) solveSketch(f.ents, f.cons, f.dims, null, { iters: 80 });
    return moved;
  }
  /* the model's edges that lie in a plane, as sketch shapes: where a sketch's regions are cut by the faces they are
     drawn on (the part of a circle that is on a face, and the part that hangs over its edge, are two regions) */
  function planeEdges(S, F) {
    const out = [];
    for (const b of S.parts) for (const e of edgesOf(b)) {
      const c = T(new oc.BRepAdaptor_Curve(e)), t0 = c.FirstParameter(), t1 = c.LastParameter();
      if (![t0, t0 + (t1 - t0) * 0.31, (t0 + t1) / 2, t1].every(t => Math.abs(v3.dot(v3.sub(xyz(T(c.Value(t))), F.o), F.n)) < 1e-6)) continue;
      for (const g of edgeShapes(e, F)) out.push(Object.assign(g, { id: 'mdl' + out.length, mdl: true }));
      if (out.length > 600) return [];                // (a model this busy in the plane: its sketch's regions are left whole)
    }
    // and where a part that passes through the plane is cut by it: the outline of the part there
    const pln = T(new oc.gp_Pln(T(new oc.gp_Ax3(pnt(F.o), gdir(F.n), gdir(F.x)))));
    for (const b of S.parts) {
      const bb = bbox(b.shape);
      if (!bb) continue;
      // (only a part with some of itself on each side of the plane)
      let lo = Infinity, hi = -Infinity;
      for (const x of [bb[0][0], bb[1][0]]) for (const y of [bb[0][1], bb[1][1]]) for (const z of [bb[0][2], bb[1][2]]) { const hgt = v3.dot(v3.sub([x, y, z], F.o), F.n); lo = Math.min(lo, hgt); hi = Math.max(hi, hgt); }
      if (!(lo < -1e-6 && hi > 1e-6)) continue;
      try {
        const sc = T(new oc.BRepAlgoAPI_Section(b.shape, pln, false));
        sc.Build(prog());
        if (!sc.IsDone()) continue;
        for (const e of subShapes(sc.Shape(), TA.TopAbs_EDGE)) for (const g of edgeShapes(e, F)) out.push(Object.assign(g, { id: 'mdl' + out.length, mdl: true }));
      } catch (err) { /* that part's outline is left out */ }
      if (out.length > 600) return [];
    }
    return out;
  }
  /* ---------- the features ---------- */
  const FEAT = {
    sketch(S, f) {
      const frame = planeFrame(S, f.plane);
      const was = f.ents.some(e => e.ref && e.src) ? JSON.parse(JSON.stringify(f.ents)) : null, moved = followRefs(S, f, frame);
      let extra = []; try { extra = planeEdges(S, frame); } catch (err) { extra = []; }
      S.sketches[f.id] = { frame, ents: f.ents, was: moved ? was : null, extra };
      S.frames[f.id] = frame;
      let loose = ''; try { loose = looseRefs(S, f, frame); } catch (err) { loose = ''; }
      return Object.assign({ frame, regions: regionFaces(S.sketches[f.id]).length, extra }, loose ? { warn: loose } : {}, moved ? { ents: f.ents, cons: f.cons, dims: f.dims, was } : {});
    },
    plane(S, f, V) {
      const base = planeFrame(S, f.ref), off = fieldValue(f, 'offset', V, 'len') * (f.flip ? -1 : 1);
      S.frames[f.id] = Object.assign({}, base, { o: v3.add(base.o, v3.mul(base.n, off)) });
      return { frame: S.frames[f.id] };
    },
    extrude(S, f, V) {
      // flat faces of the model pushed as they are, each along its own way out; or a sketch's regions
      const onFaces = !!(f.faces && f.faces.length), frames = new Map();
      const bases = onFaces ? f.faces.map(ref => { const hit = findFace(S, ref); if (!hit) throw new Error('a face to extrude is not there any more'); const face = hit.b.faces[hit.i]; let F; try { F = faceFrame(face, ref.out === true); } catch (err) { throw new Error('only a flat face can be extruded: sketch on a plane for a curved one'); } frames.set(face, F); return face; }) : null;
      const sk = onFaces ? { frame: frames.get(bases[0]), ents: [] } : sketchOf(S, f.sketch);
      // a depth below 0 goes the other way (as Opposite direction does for the ends that have no depth)
      const L = bigLength(S, sk.frame), dv = f.end === 'through' || f.end === 'upto' ? L : fieldValue(f, 'depth', V, 'len'), d1 = Math.abs(dv);
      const way = (f.flip ? -1 : 1) * (dv < 0 && f.end !== 'symmetric' ? -1 : 1) * (f.op === 'remove' ? -1 : 1), n0 = v3.mul(sk.frame.n, way);
      if (!(d1 > 1e-9)) throw new Error('the depth cannot be 0');
      const range1 = f.end === 'symmetric' ? [-d1 / 2, d1 / 2] : [0, d1];
      const piecesOf = faces => {
        const pieces = [];
        for (const face of faces) {
          const n = frames.has(face) ? v3.mul(frames.get(face).n, way) : n0;
          let b = prism(sk, face, n, range1[0], range1[1], f.id, 'start', 'end');
          if (f.end === 'upto') b = uptoTrim(S, b, f.upto, n, f.id);
          pieces.push(b);
          if (f.second && f.end !== 'symmetric') {
            const d2 = f.end2 === 'through' || f.end2 === 'upto' ? L : fieldValue(f, 'depth2', V, 'len');
            if (!(d2 > 1e-9)) throw new Error('the second depth must be more than 0');
            let b2 = prism(sk, face, v3.mul(n, -1), 0, d2, f.id, 'start2', 'end2');
            if (f.end2 === 'upto') b2 = uptoTrim(S, b2, f.upto2, v3.mul(n, -1), f.id);
            pieces.push(b2);
          }
        }
        return pieces;
      };
      // (a cut takes in the holes of the model that lie in what it takes, where they are empty already)
      // (split: each piece the model's edges cut the sketch into is chosen for itself, the model's holes among them)
      const faces = onFaces ? bases : f.split ? pickRegions(sk, f.regions, true) : pickRegions(sk, f.op === 'remove' ? withEmptyHoles(S, sk, f.regions, f.targets, piecesOf) : f.regions);
      let tool = fuseAll(piecesOf(faces), f.id, f.id);
      const draft = fieldValue(f, 'draft', V, 'ang');
      hasSolid(tool, f.end === 'upto' || (f.second && f.end2 === 'upto') ? 'it makes nothing: the sketch is already at the face to extrude up to, or past it. Choose another face, or the opposite direction' : 'it makes nothing', f.op);
      if (Math.abs(draft) > 1e-9) tool = drafted(tool, sk.frame, n0, draft, f.id);
      // (way: where it starts and the way it goes, for the arrow the page draws; both: to each side of there)
      S.tools[f.id] = { tool, op: f.op, targets: f.targets, way: { o: props(faces[0], 'a').c, n: frames.has(faces[0]) ? v3.mul(frames.get(faces[0]).n, way) : n0, both: f.end === 'symmetric' || !!f.second, on: f.end === 'through' } };
      const S0 = S.parts, r = applyTool(S, f.id, tool, f.op, f.targets);
      S.parts = r.parts;
      return Object.assign({ made: r.made }, didNothing(S0, S.parts, tool, f, r.made, f.end === 'symmetric' ? 0 : f.end === 'blind' ? 'depth' : 'flip'), leftNone(S0, S.parts, r.lost), keptNone(tool, f.op));
    },
    revolve(S, f, V) {
      const sk = sketchOf(S, f.sketch), faces = pickRegions(sk, f.regions, f.split);
      let p, d;
      if (f.axis && typeof f.axis === 'string' && /^[xyz]$/.test(f.axis)) { p = [0, 0, 0]; d = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[f.axis]; }
      else {
        const L = f.axis && sk.ents.find(e => e.id === (f.axis.e || f.axis));
        if (!L || L.t !== 'line') throw new Error('choose a line of the sketch to revolve about');
        p = toWorld(sk.frame, L.a); d = v3.unit(v3.sub(toWorld(sk.frame, L.b), p));
      }
      const full = f.kind === 'full', ang = full ? 360 : fieldValue(f, 'angle', V, 'ang');
      if (!(Math.abs(ang) > 1e-9)) throw new Error('the angle must not be 0');
      const ax = T(new oc.gp_Ax1(pnt(p), gdir(d))), sgn = f.flip ? -1 : 1;
      const pieces = faces.map(face => {
        let base = face;
        if (f.kind === 'sym') { const t = T(new oc.gp_Trsf()); t.SetRotation(ax, -ang / 2 * DEGR); base = oc.TopoDS.Face(moved(face, t)); }
        const mk = T(new oc.BRepPrimAPI_MakeRevol(base, ax, sgn * Math.min(360, Math.abs(ang)) * DEGR * Math.sign(ang), false));
        const shape = mk.Shape(), names = new Map();
        let first = null, last = null;
        if (!full) { first = T(mk.FirstShape()); last = T(mk.LastShape()); }
        for (const e of subShapes(base, TA.TopAbs_EDGE)) { const nm = f.id + '.' + (entOfEdge(sk, e, [0, 0, 0]) || 'side'); try { for (const g of listOf(mk.Generated(e))) names.set(hash(g), [g, nm]); } catch (err) { /* an edge on the axis generates nothing */ } }
        return fresh(f.id, shape, fc => { if (first && fc.IsSame(first)) return f.id + '.start'; if (last && fc.IsSame(last)) return f.id + '.end'; const s = names.get(hash(fc)); return s && s[0].IsSame(fc) ? s[1] : null; });
      });
      const tool = hasSolid(fuseAll(pieces, f.id, f.id), 'it makes nothing', f.op);
      // (a shape turned about a line through its middle goes over itself, one half taken from the other)
      const flat = Math.abs(props(tool.shape, 'v').m) < 1e-6 * props(tool.shape, 'a').m ** 1.5;
      S.tools[f.id] = { tool, op: f.op, targets: f.targets };
      const S0 = S.parts, r = applyTool(S, f.id, tool, f.op, f.targets);
      S.parts = r.parts;
      return Object.assign({ made: r.made }, didNothing(S0, S.parts, tool, f, r.made, f.kind === 'one' ? 'flip' : 0), leftNone(S0, S.parts, r.lost), keptNone(tool, f.op), flat ? { warn: 'It makes no volume: the line it turns about runs through the middle of the shape. Choose a line at its edge or beside it' } : {});
    },
    sweep(S, f) {
      const sk = sketchOf(S, f.sketch), faces = pickRegions(sk, f.regions, f.split), path = sketchOf(S, f.path);
      const spine = chainWire(path);
      const pieces = faces.map(face => {
        const mk = T(new oc.BRepOffsetAPI_MakePipeShell(spine));
        mk.Add(oc.BRepTools.OuterWire(face), false, true);
        mk.Build(prog());
        if (!mk.IsDone()) throw new Error('the profile could not be swept along that path');
        mk.MakeSolid();
        return fresh(f.id, mk.Shape(), (fc, i) => f.id + '.m' + i);
      });
      const tool = hasSolid(fuseAll(pieces, f.id, f.id), 'it makes nothing', f.op);
      S.tools[f.id] = { tool, op: f.op, targets: f.targets };
      const S0 = S.parts, r = applyTool(S, f.id, tool, f.op, f.targets);
      S.parts = r.parts;
      return Object.assign({ made: r.made }, didNothing(S0, S.parts, tool, f, r.made), leftNone(S0, S.parts, r.lost), keptNone(tool, f.op));
    },
    loft(S, f) {
      if ((f.sections || []).length < 2) throw new Error('choose two profiles or more');
      const mk = T(new oc.BRepOffsetAPI_ThruSections(true, !!f.ruled, 1e-6));
      for (const s of f.sections) { const sk = sketchOf(S, s.sketch), fs = pickRegions(sk, s.regions && s.regions.length ? s.regions : null, f.split); mk.AddWire(oc.BRepTools.OuterWire(fs[0])); }
      mk.CheckCompatibility(false);
      mk.Build(prog());
      if (!mk.IsDone()) throw new Error('the profiles could not be lofted');
      const tool = hasSolid(fresh(f.id, mk.Shape(), (fc, i) => f.id + '.m' + i), 'it makes nothing', f.op);
      S.tools[f.id] = { tool, op: f.op, targets: f.targets };
      const S0 = S.parts, r = applyTool(S, f.id, tool, f.op, f.targets);
      S.parts = r.parts;
      return Object.assign({ made: r.made }, didNothing(S0, S.parts, tool, f, r.made), leftNone(S0, S.parts, r.lost), keptNone(tool, f.op));
    },
    fillet(S, f, V) { return edgeOp(S, f, fieldValue(f, 'radius', V, 'len'), 'fillet'); },
    chamfer(S, f, V) { return edgeOp(S, f, fieldValue(f, 'distance', V, 'len'), 'chamfer'); },
    shell(S, f, V) {
      const t = fieldValue(f, 'thickness', V, 'len');
      if (!(t > 1e-9)) throw new Error('the thickness must be more than 0');
      if (!f.faces.length) throw new Error('choose the faces to remove');
      const found = f.faces.map(r => findFace(S, r)), b = found[0].b;
      if (found.some(x => x.b !== b)) throw new Error('the faces must all be on one part');
      const mk = T(new oc.BRepOffsetAPI_MakeThickSolid());
      mk.MakeThickSolidByJoin(b.shape, listFrom(found.map(x => b.faces[x.i])), f.outward ? t : -t, 1e-3, oc.BRepOffset_Mode.BRepOffset_Skin, false, false, oc.GeomAbs_JoinType.GeomAbs_Arc, false, prog());
      if (!mk.IsDone()) throw new Error('the shell could not be made: the thickness may be too big for the part');
      const shape = mk.Shape(), c = carried(mk, [b], shape, f.id);
      replacePart(S, b, mkBody(b.id, shape, c.faces, c.names));
      return {};
    },
    hole(S, f, V) {
      const sk = sketchOf(S, f.sketch), at = holeLayout(f, V), pts = sk.ents.filter(e => e.t === 'point' && !e.k).flatMap(pe => at.map(o => ({ c: [pe.c[0] + o[0], pe.c[1] + o[1]] })));
      if (!pts.length) throw new Error('the sketch has no points: put a point where each hole goes');
      // a tapped hole is drilled at its size's tap drill and its wall carries the thread; a clearance hole is the
      // size its screw passes through (close or normal fit)
      const thr = f.kind === 'tapped' || f.kind === 'clear' ? threadOf(f.size) : null;
      if ((f.kind === 'tapped' || f.kind === 'clear') && !thr) throw new Error('choose a thread size');
      if (f.kind === 'clear' && !thr.normal) throw new Error(thr.size + ' is a thread for optics, not for a screw: choose a screw size');
      // an optic bore: the optic's seat down to a lip, the clear aperture past it (opticBore gives the profile)
      const ob = f.kind === 'optic' ? opticBore(f, V) : null;
      const d = ob ? ob.aperture * 2 : f.kind === 'tapped' ? thr.tap : f.kind === 'clear' ? (f.fit === 'close' ? thr.close : thr.normal) : fieldValue(f, 'dia', V, 'len'), r = d / 2;
      if (!(r > 1e-9)) throw new Error('the diameter must be more than 0');
      const w = v3.mul(sk.frame.n, f.flip ? 1 : -1), u = sk.frame.x, L = bigLength(S, sk.frame);      // (down from the sketch's plane, or up)
      const D = f.end === 'through' ? L : fieldValue(f, 'depth', V, 'len'), z0 = -Math.max(0.5, d * 0.2);
      if (!(D > 1e-9)) throw new Error('the depth must be more than 0');
      // the profile, (radius, depth into the material), from the axis round
      let prof = [[0, z0]];
      if (ob) {
        if (!(D > ob.depth + 1e-6)) throw new Error('the hole stops before the lip: make it deeper than the bore (' + +ob.depth.toFixed(3) + ' mm), or Through all');
        prof.push([ob.bore, z0], [ob.bore, ob.depth], [r, ob.depth]);
      } else if (f.kind === 'cbore') {
        const R = fieldValue(f, 'cbDia', V, 'len') / 2, cd = fieldValue(f, 'cbDepth', V, 'len');
        if (!(R > r) || !(cd > 0) || cd >= D) throw new Error('the counterbore must be wider than the hole and shallower than it');
        prof.push([R, z0], [R, cd], [r, cd]);
      } else if (f.kind === 'csink') {
        const R = fieldValue(f, 'csDia', V, 'len') / 2, ca = fieldValue(f, 'csAngle', V, 'ang');
        if (!(R > r) || !(ca > 0 && ca < 180)) throw new Error('the countersink must be wider than the hole, its angle between 0 and 180°');
        const zc = (R - r) / Math.tan(ca / 2 * DEGR);
        prof.push([R - z0 * Math.tan(ca / 2 * DEGR), z0], [r, zc]);
      } else prof.push([r, z0]);
      prof.push([r, D]);
      if (f.end !== 'through' && f.tip) prof.push([0, D + r / Math.tan(59 * DEGR)]); else prof.push([0, D]);
      const tools = pts.map((pe, k) => {
        const c = toWorld(sk.frame, pe.c), P3 = q => v3.add(c, v3.add(v3.mul(u, q[0]), v3.mul(w, q[1])));
        const wire = T(new oc.BRepBuilderAPI_MakeWire());
        const segs = [];
        for (let i = 0; i < prof.length; i++) {
          const a = prof[i], b = prof[(i + 1) % prof.length];
          if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9) continue;
          const e = T(new oc.BRepBuilderAPI_MakeEdge(pnt(P3(a)), pnt(P3(b)))).Edge(); wire.Add(e); segs.push(e);
        }
        const face = T(new oc.BRepBuilderAPI_MakeFace(wire.Wire(), true)).Face();
        const mk = T(new oc.BRepPrimAPI_MakeRevol(face, T(new oc.gp_Ax1(pnt(c), gdir(w))), 2 * Math.PI, false));
        const names = new Map();
        segs.forEach((e, si) => { try { for (const g of listOf(mk.Generated(e))) names.set(hash(g), [g, f.id + '.h' + k + '.' + si]); } catch (err) { /* on the axis */ } });
        return fresh(f.id, mk.Shape(), fc => { const s = names.get(hash(fc)); return s && s[0].IsSame(fc) ? s[1] : null; });
      });
      // an optic bore's set screws: tapped holes out through the wall, at the middle of the optic's edge
      if (ob && ob.screws) {
        const sc = ob.screws, zs = ob.depth - ob.thick / 2;
        pts.forEach((pe, k) => {
          const c = toWorld(sk.frame, pe.c), v2 = v3.cross(w, u);
          for (let j = 0; j < sc.n; j++) {
            const a = (sc.angle + 360 * j / sc.n) * DEGR, dir = v3.add(v3.mul(u, Math.cos(a)), v3.mul(v2, Math.sin(a))), o = v3.add(v3.add(c, v3.mul(w, zs)), v3.mul(dir, ob.bore * 0.5));
            const cyl = T(new oc.BRepPrimAPI_MakeCylinder(T(new oc.gp_Ax2(pnt(o), gdir(dir))), sc.thread.tap / 2, L)).Shape();
            tools.push(fresh(f.id, cyl, () => f.id + '.s' + k + '.' + j));
          }
        });
      }
      const tool = fuseAll(tools, f.id, f.id);
      S.tools[f.id] = { tool, op: 'remove', targets: f.targets };
      const S0 = S.parts, r2 = applyTool(S, f.id, tool, 'remove', f.targets);
      S.parts = r2.parts;
      if (f.kind === 'tapped') {
        const td = f.end === 'through' ? null : fieldValue(f, 'threadDepth', V, 'len');
        if (td !== null && !(td > 0)) throw new Error('the thread depth must be more than 0');
        if (td !== null && td > D + 1e-9) throw new Error('the thread is deeper than the hole: drill deeper, or make the thread shorter');
        // (the walls are known by the hole's name and their radius: so a pattern's or a mirror's copies are threaded too)
        S.threads[f.id] = { size: f.size, internal: true, prefix: f.id + '.', r, length: td };
      }
      // a retaining ring's thread modelled (for a 3D print): its groove cut in the bore's wall over the ring's room
      if (ob && ob.ring && f.modelThread) {
        const cutters = pts.map((pe, k) => threadCutter(toWorld(sk.frame, pe.c), u, w, ob.ring, ob.bore, fieldValue(f, 'ringSpace', V, 'len'), f.id + '.t' + k));
        const r3 = applyTool(S, f.id + '.t', fuseAll(cutters, f.id + '.t', f.id + '.t'), 'remove', f.targets);
        S.parts = r3.parts;
      }
      // (the retaining ring's thread on the bore's wall, each set screw's on its own: by the hole's name and radius,
      // as a tapped hole's, since joining the tools renames their faces)
      if (ob && ob.ring) S.threads[f.id + '.ring'] = { size: ob.ring.size, internal: true, prefix: f.id + '.', r: ob.bore, length: null };
      if (ob && ob.screws) S.threads[f.id + '.set'] = { size: ob.screws.thread.size, internal: true, prefix: f.id + '.', r: ob.screws.thread.tap / 2, length: null };
      const warn = r2.lost.length ? null : holesWarn(S, f, pts.map(pe => toWorld(sk.frame, pe.c)), w, prof, z0, k => S0.every(p => Math.abs(volOf(cutBody(p, tools[k], f.id, 'common'))) < 1e-6 * Math.abs(volOf(tools[k]))));
      return Object.assign({ holes: pts.length }, warn ? { warn: warn.words } : {}, warn && warn.away ? { away: true } : {}, leftNone(S0, S.parts, r2.lost));
    },
    /* a cosmetic thread on round faces of the model: inside a hole drilled at the size's tap drill, or outside on a
       shaft at its major diameter */
    thread(S, f, V) {
      if (!f.faces.length) throw new Error('choose the round faces to thread');
      const t = threadOf(f.size);
      if (!t) throw new Error('choose a thread size');
      const names = [];
      let internal = null;
      for (const ref of f.faces) {
        const hit = findFace(S, ref);
        if (!hit) throw new Error('a face to thread is not there any more');
        const face = hit.b.faces[hit.i];
        if (surfType(face) !== 'cylinder') throw new Error('only a round face can be threaded');
        const R = T(T(new oc.BRepAdaptor_Surface(face, true)).Cylinder()).Radius(), dia = 2 * R;
        // inside or out: the face's normal points to its axis (a hole) or away (a shaft)
        const sr = T(new oc.BRepAdaptor_Surface(face, true)), ax = T(T(sr.Cylinder()).Axis()), p0 = xyz(T(ax.Location())), dd = xyz(T(ax.Direction()));
        const um = (sr.FirstUParameter() + sr.LastUParameter()) / 2, vm = (sr.FirstVParameter() + sr.LastVParameter()) / 2, c = xyz(T(sr.Value(um, vm)));
        const along = v3.dot(v3.sub(c, p0), dd), foot = v3.add(p0, v3.mul(dd, along)), out = v3.sub(c, foot);
        const nrm = faceNormalMid(face), isHole = v3.dot(nrm, out) < 0;
        const want = isHole ? t.tap : t.major;
        if (Math.abs(dia - want) > Math.max(0.05, 0.03 * want)) throw new Error('this face is Ø' + +dia.toFixed(3) + ': ' + t.size + ' needs ' + (isHole ? 'a Ø' + t.tap + ' tapping drill' : 'a Ø' + t.major + ' shaft'));
        if (internal !== null && internal !== isHole) throw new Error('thread holes and shafts in separate features');
        internal = isHole;
        names.push(hit.b.names[hit.i][0]);
      }
      const len = f.full ? null : fieldValue(f, 'length', V, 'len');
      if (len !== null && !(len > 0)) throw new Error('the length must be more than 0');
      S.threads[f.id] = { size: f.size, internal, names, length: len, near: f.faces.map(r => r.pt) };
      return { threads: names.length };
    },
    lpattern(S, f, V) {
      // a direction's instances, spacing and way (two: '2' for the second one's fields)
      const along = two => {
        const n = Math.round(fieldValue(f, 'count' + two, V, 'num')), s = fieldValue(f, 'spacing' + two, V, 'len'), ref = f['dirRef' + two];
        if (!(n >= 1 && n <= 500)) throw new Error('the ' + (two ? 'second ' : '') + 'instances must be from 1 to 500');
        let d = ref ? lineOfEdge(edgeOfRef(S, ref)).d : { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[f['dir' + two]] || [1, 0, 0];
        if (f['flip' + two]) d = v3.mul(d, -1);
        return { n, at: k => v3.mul(d, s * k) };
      };
      const A = along(''), at = [], tags = [];
      for (let k = 1; k < A.n; k++) { at.push(A.at(k)); tags.push(k); }
      if (f.two === true) {
        // the first direction's row, itself included, again at each step of the second: a copy is named by its steps along the
        // two (1x2), so it keeps its name when either count changes. One that would land on another is left out (two ways
        // along one line)
        const B = along('2');
        if (A.n * B.n > 500) throw new Error('the instances must be 500 or fewer in all: these are ' + A.n * B.n);
        const taken = [[0, 0, 0], ...at];
        for (let j = 1; j < B.n; j++) for (let i = 0; i < A.n; i++) { const v = v3.add(A.at(i), B.at(j)); if (taken.some(q => near(q, v) < 1e-6)) continue; taken.push(v); at.push(v); tags.push(i + 'x' + j); }
      }
      return patterned(S, f, at.map(shift), tags);
    },
    cpattern(S, f, V) {
      const n = Math.round(fieldValue(f, 'count', V, 'num')), A = fieldValue(f, 'angle', V, 'ang');
      if (!(n >= 1 && n <= 500)) throw new Error('the instances must be from 1 to 500');
      const ax = f.axisRef ? lineOfEdge(edgeOfRef(S, f.axisRef)) : { p: [0, 0, 0], d: { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[f.axis] || [0, 0, 1] };
      const step = Math.abs(A) >= 360 - 1e-9 ? 360 / n : n > 1 ? A / (n - 1) : 0;
      const g = T(new oc.gp_Ax1(pnt(ax.p), gdir(ax.d))), trs = [];
      for (let k = 1; k < n; k++) { const t = T(new oc.gp_Trsf()); t.SetRotation(g, step * k * DEGR); trs.push(t); }
      return patterned(S, f, trs);
    },
    mirror(S, f) {
      const F = planeFrame(S, f.plane), t = T(new oc.gp_Trsf());
      t.SetMirror(T(new oc.gp_Ax2(pnt(F.o), gdir(F.n))));
      return patterned(S, f, [t]);
    },
    delete(S, f) {
      if (!f.targets.length) throw new Error('choose the parts to delete');
      const gone = f.targets.filter(id => S.parts.some(p => p.id === id));
      if (!gone.length) throw new Error('a chosen part is not there');
      S.parts = S.parts.filter(p => !gone.includes(p.id));
      return { deleted: gone.length };
    },
    boolean(S, f) {
      const get = ids => ids.map(id => { const p = S.parts.find(x => x.id === id); if (!p) throw new Error('a chosen part is not there'); return p; });
      const tg = get(f.targets), tl = get(f.tools.filter(id => !f.targets.includes(id)));
      if (!tg.length) throw new Error('choose the parts to change');
      if (f.op === 'union') {
        if (tg.length + tl.length < 2) throw new Error('choose two parts or more');
        const all = fuseAll(tg.concat(tl), f.id, tg[0].id), bs = splitBody(all, k => (k ? tg[0].id + '.' + f.id + '.' + k : tg[0].id));
        const at = S.parts.indexOf(tg[0]), rest = S.parts.filter(p => !tg.includes(p) && !tl.includes(p));
        rest.splice(Math.min(at, rest.length), 0, ...bs); S.parts = rest;
        return {};
      }
      if (!tl.length) throw new Error('choose the tool parts');
      const tool = fuseAll(tl, f.id, tl[0].id), out = [], S0 = S.parts, lost = [];
      for (const p of S.parts) {
        if (tl.includes(p)) { if (f.keep) out.push(p); continue; }
        if (!tg.includes(p)) { out.push(p); continue; }
        const bs = splitBody(cutBody(p, tool, f.id, f.op === 'intersect' ? 'common' : 'cut'), k => (k ? p.id + '.' + f.id + '.' + k : p.id));
        if (!bs.length) lost.push(p.id);
        out.push(...bs);
      }
      S.parts = out;
      return leftNone(S0, out, lost);
    },
    import(S, f) {
      if (!f.data) throw new Error('the file is empty');
      if (f.format === 'stl') return importStl(S, f);
      const path = '/import-' + f.id + '.step';
      oc.FS.writeFile(path, f.data);
      const rd = T(new oc.STEPControl_Reader());
      const st = rd.ReadFile(path);
      try { oc.FS.unlink(path); } catch (err) { /* gone */ }
      if (st !== oc.IFSelect_ReturnStatus.IFSelect_RetDone) throw new Error('that is not a STEP file JEKcad can read');
      rd.TransferRoots(prog());
      const shape = rd.OneShape(), sols = solidsOf(shape);
      if (!sols.length) throw new Error('the STEP file has no solids');
      const made = [];
      sols.forEach((s, k) => { const id = k ? f.id + '.' + k : f.id; S.parts.push(fresh(id, s, (fc, i) => id + '.g' + i)); made.push(id); });
      return { made, solids: sols.length };
    },
  };
  /* an STL mesh as solids: its triangles sewn together, each closed shell a solid, and the triangles that lie in one
     plane merged into one face (a mount's flat faces come in as faces; a curve stays its triangles). The file carries
     no units: its numbers are taken as millimetres. Kept as base64 in the feature (f.data), as the file was. */
  function importStl(S, f) {
    let bytes;
    try { bytes = Uint8Array.from(atob(f.data), c => c.charCodeAt(0)); } catch (err) { throw new Error('that is not an STL file JEKcad can read'); }
    const path = '/import-' + f.id + '.stl';
    oc.FS.writeFile(path, bytes);
    const mesh = T(new oc.TopoDS_Shape()), ok = T(new oc.StlAPI_Reader()).Read(mesh, path);
    try { oc.FS.unlink(path); } catch (err) { /* gone */ }
    const tris = ok ? subShapes(mesh, TA.TopAbs_FACE).length : 0;
    if (!tris) throw new Error('that is not an STL file JEKcad can read');
    if (tris > STL_MAX) throw new Error('the mesh has ' + tris + ' triangles: JEKcad takes up to ' + STL_MAX + '. Bring in the part as a STEP file, or a coarser mesh');
    const sew = T(new oc.BRepBuilderAPI_Sewing(1e-6, true, true, true, false));
    sew.Add(mesh); sew.Perform(prog());
    const shells = subShapes(sew.SewedShape(), TA.TopAbs_SHELL), made = [];
    let open = 0;
    shells.forEach(sh => {
      if (!oc.BRep_Tool.IsClosed(sh)) { open++; return; }
      const fx = T(new oc.ShapeFix_Solid(T(new oc.BRepBuilderAPI_MakeSolid(oc.TopoDS.Shell(sh))).Solid()));
      fx.Perform(prog());
      const un = T(new oc.ShapeUpgrade_UnifySameDomain(fx.Solid(), true, true, false));
      un.Build();
      for (const s of solidsOf(un.Shape())) { const id = made.length ? f.id + '.' + made.length : f.id; S.parts.push(fresh(id, s, (fc, i) => id + '.g' + i)); made.push(id); }
    });
    if (!made.length) throw new Error(open ? 'the mesh is not closed, so it has no inside to make a solid of' : 'the mesh has no solids in it');
    return { made, solids: made.length, triangles: tris, open };
  }
  /* what to say of holes that did not come out as holes, read from the faces they left, each the hole's whose axis it is
     round. The drill starts a little above the sketch's plane: where the round face it starts with is left whole in the
     part, there is material over the hole; and where all that is left of the wall is that little, or nothing, the hole
     goes away from the part or beside it, or an earlier Hole has drilled there. Points in one spot are one hole, and said
     to be. { words, away: is no part there for any of them }, or null. all: the points' places; w: the way they go; bare(k): does the hole of point k take nothing away */
  /* an internal thread's groove as a solid to cut: its 60° profile, from just inside the bore's wall out to the
     thread's major diameter, lofted through 72 places a turn round the helix (a loft rather than a sweep: OpenCascade
     joins it to the part, and 72 a turn keeps the depth within a few per cent), from a pitch above the face down to
     depth. c: the hole's centre on the face; u across; w into the material. */
  function threadCutter(c, u, w, t, bore, depth, name) {
    const P = t.pitch, rIn = bore - Math.min(0.05, P * 0.1), rOut = t.major / 2, per = 72, v = v3.cross(w, u);
    const turns = Math.ceil((depth + P) / P), N = turns * per;
    if (N > 72 * 60) throw new Error('the thread is too long to model (' + turns + ' turns): make the room for the ring smaller');
    const ts = T(new oc.BRepOffsetAPI_ThruSections(true, false, 1e-6));
    for (let i = 0; i <= N; i++) {
      const a = 2 * Math.PI * i / per, z = -P + P * i / per, rad = v3.add(v3.mul(u, Math.cos(a)), v3.mul(v, Math.sin(a)));
      const at = (r, dz) => pnt(v3.add(c, v3.add(v3.mul(rad, r), v3.mul(w, z + dz))));
      const q = [at(rIn, -P * 0.45), at(rOut, 0), at(rIn, P * 0.45)], wire = T(new oc.BRepBuilderAPI_MakeWire());
      for (let j = 0; j < 3; j++) wire.Add(T(new oc.BRepBuilderAPI_MakeEdge(q[j], q[(j + 1) % 3])).Edge());
      ts.AddWire(wire.Wire());
    }
    ts.CheckCompatibility(false);
    ts.Build(prog());
    if (!ts.IsDone()) throw new Error('the thread could not be modelled');
    return fresh(name, ts.Shape(), () => name);
  }
  /* where a Hole's holes go round each point of its sketch, in the sketch's own coordinates: the point itself; the
     four corners of a cage's square (16, 30 or 60 mm, or another size: the rods of a cage system); holes equally round
     a circle; or a grid from the point (a breadboard's 25 mm or 1 inch) */
  function holeLayout(f, V) {
    const n = k => fieldValue(f, k, V, 'num'), len = k => fieldValue(f, k, V, 'len');
    if (f.layout === 'cage') { const a = (CAGE_SIZES[f.cage] || len('cageSize')) / 2; if (!(a > 0)) throw new Error('the cage’s size must be more than 0'); return [[-a, -a], [a, -a], [a, a], [-a, a]]; }
    if (f.layout === 'circle') {
      const c = Math.round(n('boltCount')), R = len('boltDia') / 2, a0 = fieldValue(f, 'boltAngle', V, 'ang');
      if (!(c >= 1 && c <= 64)) throw new Error('between 1 and 64 holes round the circle');
      if (!(R > 0)) throw new Error('the circle’s diameter must be more than 0');
      return Array.from({ length: c }, (_, i) => { const a = (a0 + 360 * i / c) * DEGR; return [R * Math.cos(a), R * Math.sin(a)]; });
    }
    if (f.layout === 'grid') {
      const nx = Math.round(n('gridX')), ny = Math.round(n('gridY')), sp = len('gridSpacing');
      if (!(nx >= 1 && ny >= 1 && nx * ny <= 400)) throw new Error('a grid of 1 to 400 holes');
      if (!(sp > 0)) throw new Error('the grid’s spacing must be more than 0');
      const out = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out.push([i * sp, j * sp]);
      return out;
    }
    return [[0, 0]];
  }
  /* an optic bore's sizes: the bore the optic sits in (a retaining ring's thread's minor diameter, else the optic
     with its clearance), down to the lip it sits on, the lip leaving the clear aperture; the bore's depth (the optic,
     and above it the ring's room); the ring's thread or the set screws */
  function opticBore(f, V) {
    const dia = OPTIC_SIZES[f.optic] || fieldValue(f, 'opticDia', V, 'len'), thick = fieldValue(f, 'opticThick', V, 'len'), lip = fieldValue(f, 'lip', V, 'len');
    if (!(dia > 0)) throw new Error('the optic’s diameter must be more than 0');
    if (!(thick > 0)) throw new Error('the optic’s thickness must be more than 0');
    if (!(lip > 0) || lip >= dia / 2) throw new Error('the lip must be more than 0 and less than the optic’s radius');
    const out = { thick, aperture: dia / 2 - lip };
    if (f.retain === 'ring') {
      const t = threadOf(f.ring);
      if (!t) throw new Error('choose the retaining ring’s thread');
      if (t.tap < dia - 1e-6) throw new Error('a ' + dia.toFixed(2) + ' mm optic does not pass through ' + t.size + ' (its bore is ' + t.tap.toFixed(2) + ' mm): choose a bigger thread');
      const room = fieldValue(f, 'ringSpace', V, 'len');
      if (!(room > 0)) throw new Error('the room above the optic for the ring must be more than 0');
      return Object.assign(out, { bore: t.tap / 2, depth: thick + room, ring: t });
    }
    const clear = fieldValue(f, 'clearance', V, 'len');
    if (!(clear >= 0)) throw new Error('the clearance cannot be below 0');
    Object.assign(out, { bore: dia / 2 + clear / 2, depth: thick + fieldValue(f, 'recess', V, 'len') });
    if (!(out.depth >= thick)) throw new Error('the recess above the optic cannot be below 0');
    if (f.retain === 'screws') {
      const t = threadOf(f.setSize), n = Math.round(fieldValue(f, 'setCount', V, 'num'));
      if (!t || !t.normal) throw new Error('choose the set screws’ size');
      if (!(n >= 1 && n <= 12)) throw new Error('between 1 and 12 set screws');
      if (t.tap > thick + 1e-6) throw new Error('a ' + t.size + ' set screw is wider than the optic’s edge is thick: choose a smaller one');
      out.screws = { thread: t, n, angle: fieldValue(f, 'setAngle', V, 'ang') };
    }
    return out;
  }
  function holesWarn(S, f, all, w, prof, z0, bare) {
    const parts = S.parts, at = all.filter((c, i) => !all.slice(0, i).some(q => near(q, c) < 1e-3)), twins = all.length - at.length;
    const n = at.length, cap = new Float64Array(n), wall = new Float64Array(n), seen = new Uint8Array(n), reach = Math.max(...prof.map(q => q[0])) + 1e-6;
    for (const b of parts) b.names.forEach((ns, i) => {
      if (!ns.some(nm => nm.startsWith(f.id + '.'))) return;
      const p = props(b.faces[i], 'a');
      let k = -1, bd = reach, hgt = 0;
      at.forEach((c, j) => { const d = v3.sub(p.c, c), t = v3.dot(d, w), r = v3.len(v3.sub(d, v3.mul(w, t))); if (r < bd) { bd = r; k = j; hgt = t; } });
      if (k < 0) return;
      seen[k] = 1;
      if (Math.abs(hgt - z0) < 1e-6 && surfType(b.faces[i]) === 'plane') cap[k] += p.m; else wall[k] += p.m;
    });
    const R0 = prof[1][0], [R1, z1] = prof[2], t = (0 - z0) / (z1 - z0), Rp = R0 + (R1 - R0) * t, over = Math.PI * (R0 + Rp) * Math.hypot(R0 - Rp, z0), shut = Math.PI * R0 * R0 * 0.98;
    let none = 0, stop = 0, again = 0;
    const by = new Set();
    for (let k = 0; k < n; k++) {
      // (one the same size as the hole before it takes that one's wall for its own: asked of the parts, not of the faces)
      const g = drilledBy(S, f, at[k], w);
      if (g && bare(all.indexOf(at[k]))) { again++; by.add(g.name); }
      else if (!seen[k] || (cap[k] > shut && wall[k] < over * 1.02)) none++;
      else if (f.end === 'through' && cap[k] > shut) stop++;
    }
    const of = m => (n === 1 ? 'The hole' : m === n ? 'All ' + n + ' holes' : m + ' of the ' + n + ' holes'), one = m => n === 1 || (m === 1 && m !== n);
    const out = [], goes = 'a hole goes down from its sketch’s plane', up = 'with Opposite direction on, a hole goes up from its sketch’s plane';
    if (twins) out.push(twins + ' of the ' + all.length + ' points ' + (twins === 1 ? 'is' : 'are') + ' in the same spot as another, and ' + (twins === 1 ? 'makes no hole of its own: delete it' : 'make no holes of their own: delete them') + ' from the sketch');
    if (again) out.push(of(again) + (one(again) ? ' is' : ' are') + ' already drilled by ' + [...by].join(' and ') + '. Choose another sketch, or put points in other places');
    if (none) out.push(of(none) + (one(none) ? ' removes' : ' remove') + ' next to nothing: ' + (f.flip ? up : goes) + ', and the part is not there. Put the sketch on the face to drill');
    if (stop) out.push(of(stop) + (one(stop) ? ' does' : ' do') + ' not go all the way through: ' + (f.flip ? up : goes) + ', and there is more of the part ' + (f.flip ? 'below' : 'above') + ' it. Put the sketch on the outside face');
    return out.length ? { words: out.join('. '), away: none === n } : null;
  }
  /* the earlier Hole that has drilled at a place, along the same line, if one has */
  function drilledBy(S, f, c, w) {
    const i = docNow.features.findIndex(g => g.id === f.id), before = i < 0 ? docNow.features : docNow.features.slice(0, i);
    return before.find(g => { const sk = g.type === 'hole' && S.tools[g.id] && S.sketches[g.sketch]; return sk && Math.abs(v3.dot(sk.frame.n, w)) > 1 - 1e-9 && sk.ents.some(e => e.t === 'point' && !e.k && near(toWorld(sk.frame, e.c), c) < 1e-3); });
  }
  function uptoTrim(S, b, ref, n, fid) {
    if (!ref) throw new Error('choose the face to extrude up to');
    const { b: tb, i } = findFace(S, ref), face = tb.faces[i];
    // the half of space beyond the face (its surface carried on), cut away
    const c = centreOf(tb, i), far = v3.add(c, v3.mul(n, bigLength(S, { o: c }) * 2));
    const hs = T(new oc.BRepPrimAPI_MakeHalfSpace(face, pnt(far))).Solid();
    const hsBody = fresh(fid, hs, () => fid + '.end');
    return cutBody(b, hsBody, fid, 'cut');
  }
  function drafted(tool, F, n, ang, fid) {
    const mk = T(new oc.BRepOffsetAPI_DraftAngle(tool.shape));
    const pln = T(new oc.gp_Pln(pnt(F.o), gdir(F.n)));
    let any = false;
    tool.faces.forEach((f, i) => { if (!tool.names[i].some(nm => /\.(start|end|start2|end2)$/.test(nm))) { mk.Add(f, gdir(n), ang * DEGR, pln, true); any = true; } });
    if (!any) return tool;
    mk.Build(prog());
    if (!mk.IsDone()) throw new Error('the draft could not be made');
    const shape = mk.Shape(), faces = subShapes(shape, TA.TopAbs_FACE), ix = indexer(faces), names = faces.map(() => []);
    tool.faces.forEach((f, i) => { let m = f; try { m = mk.ModifiedShape(f); } catch (err) { m = f; } const k = ix(m); if (k >= 0) names[k].push(...tool.names[i]); });
    { const bare = faces.map((f, i) => i).filter(i => !names[i].length), rank = bare.length ? stableRank(faces, bare) : null; for (const i of bare) names[i].push(fid + '.dm' + rank.get(i)); }
    return mkBody(tool.id, shape, faces, names);
  }
  function edgeOfRef(S, ref) { const { b, j } = findEdge(S, ref); return edgesOf(b)[j]; }
  function replacePart(S, old, nb) { S.parts = S.parts.map(p => (p === old ? nb : p)); }
  function edgeOp(S, f, size, kind) {
    if (!(size > 1e-9)) throw new Error((kind === 'fillet' ? 'the radius' : 'the distance') + ' must be more than 0');
    if (!f.edges.length) throw new Error('choose the edges' + (kind === 'fillet' ? ' to round' : ' to bevel'));
    const by = new Map();
    for (const r of f.edges) {
      if (r.kind === 'face') { const { b, i } = findFace(S, r); edgesOf(b); const L = by.get(b) || new Set(); b.edgeFaces.forEach((fs, j) => { if (fs.includes(i)) L.add(j); }); by.set(b, L); }
      else { const { b, j } = findEdge(S, r); const L = by.get(b) || new Set(); L.add(j); by.set(b, L); }
    }
    let used = 0, skipped = 0;
    for (const [b, js] of by) {
      // each new face named after the edge it rounds: by the two faces that met there (and, where two edges lie
      // between one pair of faces, their order along x, y, z), not by the order the kernel happens to list edges in,
      // which is not the same from one visit to the next
      const keyOf = j => b.edgeFaces[j].map(i => b.names[i][0]).sort().join('|');
      const ordered = [...js].sort((p, q) => { const kp = keyOf(p), kq = keyOf(q); if (kp !== kq) return kp < kq ? -1 : 1; const mp = midOf(b, p), mq = midOf(b, q); for (let i = 0; i < 3; i++) if (Math.abs(mp[i] - mq[i]) > 1e-7) return mp[i] - mq[i]; return p - q; });
      const names = new Map(), seen = new Map();
      for (const j of ordered) { const key = keyOf(j), n = seen.get(key) || 0; seen.set(key, n + 1); names.set(j, f.id + '.r' + hashText([2166136261, 1], key)[0].toString(36) + (n ? '.' + n : '')); }
      const v0 = props(b.shape, 'v').m;
      // the edges rounded together; null if the kernel cannot, or makes of them a solid that is not one (faces
      // missing, turned inside out: what a radius too big for an edge gives)
      const build = (list, sz = size) => {
        if (!list.length) return null;
        try {
          const mk = T(kind === 'fillet' ? new oc.BRepFilletAPI_MakeFillet(b.shape, oc.ChFi3d_FilletShape.ChFi3d_Rational) : new oc.BRepFilletAPI_MakeChamfer(b.shape));
          for (const j of list) mk.Add(sz, b.edges[j]);
          mk.Build(prog());
          if (!mk.IsDone()) return null;
          const shape = mk.Shape();
          if (!soundSolid(shape, v0)) return null;
          return { mk, shape, gen: list.map(j => [b.edges[j], names.get(j)]) };
        } catch (err) { return null; }
      };
      let got = build(ordered), kept = ordered;
      if (!got && ordered.length > 1) {
        // not all of them together: taken one more at a time while the solid stays sound, an edge that cannot be
        // done (alone or with those before it) left out (a whole face chosen has edges the radius fits and edges it
        // does not: small holes, thin walls). One try for each edge: each costs as much as the whole
        kept = [];
        for (const j of ordered) { const tryIt = build(kept.concat([j])); if (tryIt) { kept = kept.concat([j]); got = tryIt; } }
      }
      if (!got) throw new Error(edgeOpFit(kind, size, partSpan(b), sz => !!build(ordered, sz)));
      used += kept.length; skipped += ordered.length - kept.length;
      const c = carried(got.mk, [b], got.shape, f.id, got.gen);
      replacePart(S, b, mkBody(b.id, got.shape, c.faces, c.names));
    }
    return Object.assign({ edges: used }, skipped ? { skipped } : {});
  }
  /* why a fillet or chamfer could not be made, with the largest size that does fit the edges chosen: halved until
     one fits (seven times at most; from twice the part's own span, if the size asked for is far beyond it), then narrowed between that and twice it, and given to three figures, rounded down. A size that
     fits nowhere is said too: the edges themselves are the trouble (a corner of no width, a face that is not one). */
  const partSpan = b => { const bb = bbox(b.shape); return bb ? near(bb[0], bb[1]) : Infinity; };
  function edgeOpFit(kind, size, span, fits) {
    const what = kind === 'fillet' ? 'radius' : 'distance', nice = v => { const p = 10 ** (2 - Math.floor(Math.log10(v))); return +(Math.floor(v * p) / p).toPrecision(3); };
    let lo = 0, least = 0;
    for (let far = size / 2 > 2 * span, s2 = far ? 2 * span : size / 2, k = 0; k < (far ? 10 : 7); k++, s2 /= 2) { least = s2; if (fits(s2)) { lo = s2; break; } }
    if (!lo) return 'the ' + kind + ' could not be made: these edges cannot be ' + (kind === 'fillet' ? 'rounded' : 'bevelled') + ' at ' + fmtMM(size) + ' or any size down to ' + fmtMM(least) + '. Choose other edges, or fewer';
    let hi = Math.min(size, lo * 2);
    for (let k = 0; k < 9; k++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
    return 'the ' + kind + ' could not be made: a ' + what + ' of ' + fmtMM(size) + ' is too big for these edges. Up to about ' + fmtMM(nice(lo)) + ' fits all of them';
  }
  const fmtMM = v => +v.toPrecision(3) + ' mm';
  /* is this a solid a feature may leave: what the kernel's own check passes, with a volume, and not far from the
     volume it was made from (v0; a fillet or a chamfer takes a little off, or puts a little on) */
  function soundSolid(shape, v0) {
    try {
      if (!solidsOf(shape).length) return false;
      const v = props(shape, 'v').m;
      if (!(v > 1e-9) || (v0 > 0 && (v < 0.2 * v0 || v > 5 * v0))) return false;
      let an; try { an = T(new oc.BRepCheck_Analyzer(shape, true, false)); } catch (err) { an = T(new oc.BRepCheck_Analyzer(shape, true)); }
      return an.IsValid();
    } catch (err) { return false; }
  }
  /* a path sketch's shapes as one wire, in order end to end */
  function chainWire(sk) {
    const es = entEdges(sk.frame, sk.ents);
    if (!es.length) throw new Error('the path sketch has no shapes');
    const ends = x => { const e = x.e; if (e.t === 'line') return [e.a, e.b]; if (e.t === 'circle') return [null, null]; const s = arcSweep(e); return [[e.c[0] + e.r * Math.cos(e.a0 * DEGR), e.c[1] + e.r * Math.sin(e.a0 * DEGR)], [e.c[0] + e.r * Math.cos((e.a0 + s) * DEGR), e.c[1] + e.r * Math.sin((e.a0 + s) * DEGR)]]; };
    const same = (p, q) => p && q && Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6;
    const left = es.slice(), order = [left.shift()];
    let head = ends(order[0])[0], tail = ends(order[0])[1];
    for (let guard = 0; left.length && guard < 10000; guard++) {
      const i = left.findIndex(x => { const [a, b] = ends(x); return same(a, tail) || same(b, tail) || same(a, head) || same(b, head); });
      if (i < 0) break;
      const x = left.splice(i, 1)[0], [a, b] = ends(x);
      if (same(a, tail)) { order.push(x); tail = b; } else if (same(b, tail)) { order.push(x); tail = a; } else if (same(b, head)) { order.unshift(x); head = a; } else { order.unshift(x); head = b; }
    }
    if (left.length) throw new Error('the path’s shapes do not join end to end');
    const mw = T(new oc.BRepBuilderAPI_MakeWire());
    for (const x of order) mw.Add(x.edge);
    if (!mw.IsDone()) throw new Error('the path could not be made into one wire');
    return mw.Wire();
  }
  /* copies of tool features, or of parts, each moved by one of trs; tags: what each is called (1, 2, 3… if not given) */
  function patterned(S, f, trs, tags) {
    const tag = k => (tags ? tags[k] : k + 1);
    if (!f.items.length) throw new Error(f.of === 'parts' ? 'choose the parts' : 'choose the features');
    const copyOf = (b, t, sfx, id) => {
      const mt = T(new oc.BRepBuilderAPI_Transform(b.shape, t, true, false)), shape = mt.Shape(), faces = subShapes(shape, TA.TopAbs_FACE), ix = indexer(faces), names = faces.map(() => []);
      b.faces.forEach((fc, i) => { const k = ix(T(mt.ModifiedShape(fc))); if (k >= 0) names[k].push(...b.names[i].map(n => n + sfx)); });
      { const bare = faces.map((fc, i) => i).filter(i => !names[i].length), rank = bare.length ? stableRank(faces, bare) : null; for (const i of bare) names[i].push(f.id + '.m' + rank.get(i) + sfx); }
      return mkBody(id, shape, faces, names);
    };
    let made = 0;
    if (f.of === 'parts') {
      for (const pid of f.items) {
        const b = S.parts.find(p => p.id === pid);
        if (!b) throw new Error('a chosen part is not there');
        trs.forEach((t, k) => { S.parts.push(copyOf(b, t, '~' + f.id + '.' + tag(k), pid + '~' + f.id + '.' + tag(k))); made++; });
      }
      return { copies: made };
    }
    const S0 = S.parts, lost = [];
    for (const fid of f.items) {
      const tr = S.tools[fid];
      if (!tr) throw new Error('only extrudes, revolves, sweeps, lofts and holes that regenerated can be patterned as features; pattern the part instead');
      trs.forEach((t, k) => {
        const sfx = '~' + f.id + '.' + tag(k), tool = copyOf(tr.tool, t, sfx, f.id + '.' + tag(k));
        const r = applyTool(S, f.id + '.' + tag(k), tool, tr.op, tr.targets);
        S.parts = r.parts; lost.push(...r.lost); made++;
      });
    }
    return Object.assign({ copies: made }, leftNone(S0, S.parts, lost));
  }
  void TOOL_FEATURES;

  /* ---------- the regeneration, kept by the feature list up to each feature ---------- */
  // (what each Part Studio's features made is kept by the studio's tab, so going from one tab to another, or showing
  // an assembly of several, does not make any of them again)
  const caches = new Map();
  const hashText = (h, s) => { let a = h[0], b = h[1]; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = Math.imul(b + c, 2246822519) >>> 0; } return [a, b]; };
  const EMPTY = () => ({ parts: [], frames: {}, tools: {}, sketches: {}, threads: {} });
  let last = { S: EMPTY(), doc: null, vars: {} }, lastTop = null;
  /* each applied feature's key: the variables and every feature up to it (a step is the same step while they are) */
  function keysOf(doc, vars, upto) {
    const keys = [];
    let h = hashText([2166136261, 1], JSON.stringify(vars));
    for (let i = 0; i < upto; i++) { h = hashText(h, JSON.stringify(doc.features[i])); keys.push(h.join(':')); }
    return keys;
  }
  /* the keys of a document's steps, as regen would make them, latest first (the worker looks for one it kept) */
  function stepKeys(doc0, opts) {
    opts = opts || {};
    const doc = normDoc(JSON.parse(JSON.stringify(doc0))), { vars } = prepareDoc(doc);
    const upto = Math.min(doc.features.length, opts.upto != null ? opts.upto : appliedCount(doc));
    return keysOf(doc, vars, upto).filter((k, i) => !doc.features[i].suppressed).reverse();
  }
  /* ---------- a step's state written out and read back: what the worker keeps between visits ----------
     The parts and tools as OpenCascade's own text (BRep), each with its faces' names in the order the text gives
     them back; the planes, sketches and threads as they are. A step read back stands in the studio's cache as the
     step it was, carrying the outcomes of the features before it, so regen takes up from there. */
  const bodyOut = b => ({ id: b.id, brep: String(oc.BRepToolsWrapper.Write(b.shape)), names: b.names });
  function bodyIn(o) {
    const shape = oc.BRepToolsWrapper.Read(o.brep), faces = subShapes(shape, TA.TopAbs_FACE);
    if (faces.length !== o.names.length) throw new Error('a kept part read back with other faces');
    return mkBody(o.id, shape, faces, o.names);
  }
  const has = (cid, key) => !!(caches.get(cid || '') && caches.get(cid || '').get(key));
  function snapshot() {
    const t = lastTop;
    if (!t) return null;
    const tools = {}, sketches = {};
    for (const [k, x] of Object.entries(t.S.tools)) tools[k] = { op: x.op, targets: x.targets, tool: bodyOut(x.tool) };
    for (const [k, x] of Object.entries(t.S.sketches)) sketches[k] = { frame: x.frame, ents: x.ents, was: x.was, extra: x.extra };
    return JSON.parse(JSON.stringify({ v: 2, key: t.key, reps: t.reps, ran: t.ran, S: { parts: t.S.parts.map(bodyOut), frames: t.S.frames, tools, sketches, threads: t.S.threads } }));
  }
  function restore(snap, cid) {
    if (!snap || snap.v !== 2 || !snap.S) return false;
    const tools = {};
    for (const [k, x] of Object.entries(snap.S.tools || {})) tools[k] = { op: x.op, targets: x.targets, tool: bodyIn(x.tool) };
    const S = { parts: snap.S.parts.map(bodyIn), frames: snap.S.frames || {}, tools, sketches: snap.S.sketches || {}, threads: snap.S.threads || {} };
    const cache = caches.get(cid || '') || new Map();
    cache.set(snap.key, { S, rep: snap.reps[snap.reps.length - 1], reps: snap.reps });
    caches.set(cid || '', cache);
    return true;
  }
  function runFeature(S0, f, vars) {
    const S = nextState(S0);
    try {
      if (!FEAT[f.type]) throw new Error('JEKcad cannot make a ' + f.type + ' feature');
      const info = FEAT[f.type](S, f, vars) || {};
      return { S, rep: { id: f.id, ok: true, info } };
    } catch (err) {
      return { S: S0, rep: { id: f.id, ok: false, error: errText(err) } };
    } finally { flush(); }
  }
  /* the document regenerated up to the rollback bar (or opts.upto): every feature's outcome, the parts, the planes;
     opts.preview = { at, feature } also regenerates that feature (being edited) on the state before place at. With it: made,
     a sketch in hand for it, made first; seek, which way a hole goes is to be found (down from its sketch's plane, unless
     the part is only on the other side): the way found is the preview's flip */
  function regen(doc0, opts) {
    opts = opts || {};
    const doc = normDoc(JSON.parse(JSON.stringify(doc0))), { vars, errors } = prepareDoc(doc);
    const upto = Math.min(doc.features.length, opts.upto != null ? opts.upto : appliedCount(doc));
    docNow = doc;
    const cid = typeof doc0.id === 'string' ? doc0.id : '', cache = caches.get(cid) || new Map();
    const fresh2 = new Map(), reports = [], keys = keysOf(doc, vars, upto);
    let S = EMPTY(), top = null, ran = 0;
    for (let i = 0; i < upto; i++) {
      const f = doc.features[i], key = keys[i];
      if (f.suppressed) { reports.push({ id: f.id, suppressed: true }); continue; }
      let hit = cache.get(key);
      if (!hit) {
        // a step further on read back from a visit before (restore): taken up there, with the outcomes before it
        let j = upto - 1; while (j > i && !(cache.get(keys[j]) && cache.get(keys[j]).reps)) j--;
        if (j > i) { hit = cache.get(keys[j]); fresh2.set(keys[j], hit); S = hit.S; reports.length = 0; reports.push(...hit.reps); top = { key: keys[j], i: j }; i = j; continue; }
        if (opts.step) opts.step({ i, id: f.id });
        const t0 = Date.now(); hit = runFeature(S, f, vars); ran += Date.now() - t0;
      }
      fresh2.set(key, hit);
      S = hit.S; reports.push(hit.rep); top = { key, i };
    }
    for (let i = upto; i < doc.features.length; i++) reports.push({ id: doc.features[i].id, rolledBack: true });
    // what the old cache held and the new one does not: let go
    const keep = new Set();
    for (const v of fresh2.values()) for (const p of v.S.parts) keep.add(p.shape);
    for (const v of cache.values()) for (const p of v.S.parts) if (!keep.has(p.shape)) { try { p.shape.delete(); } catch (err) { /* shared */ } keep.add(p.shape); }
    caches.delete(cid); caches.set(cid, fresh2);
    // (the studios longest unused are let go, with their shapes)
    while (caches.size > 8) { const old = caches.keys().next().value, gone = caches.get(old); caches.delete(old); const held = new Set(); for (const c of caches.values()) for (const v of c.values()) for (const p of v.S.parts) held.add(p.shape); for (const v of gone.values()) for (const p of v.S.parts) if (!held.has(p.shape)) { try { p.shape.delete(); } catch (err) { /* shared */ } held.add(p.shape); } }
    last = { S, doc, vars };
    // (the last step made, as a visit after this one would read it back: snapshot)
    lastTop = top ? { S, key: top.key, reps: reports.slice(0, top.i + 1), ran } : null;
    let preview = null;
    if (opts.preview && opts.preview.feature) {
      const pf = JSON.parse(JSON.stringify(opts.preview.feature));
      if (pf.type === 'sketch') { const pd = { features: [pf] }; prepareDoc(Object.assign({ variables: doc.variables }, pd)); }
      if (opts.step) opts.step({ id: pf.id, preview: true });
      const pm = opts.preview.made ? JSON.parse(JSON.stringify(opts.preview.made)) : null;
      if (pm) prepareDoc(Object.assign({ variables: doc.variables }, { features: [pm] }));
      const m = pm && runFeature(S, pm, vars), seek = pf.type === 'hole' && !!opts.preview.seek, run = () => (m && !m.rep.ok ? { S, rep: Object.assign({}, m.rep, { id: pf.id }) } : runFeature(m ? m.S : S, pf, vars));
      if (seek) delete pf.flip;
      let r = run();
      if (seek && r.rep.ok && r.rep.info.away) {
        pf.flip = true;
        const up = run();
        if (up.rep.ok && !up.rep.info.away) r = up;
        else { delete pf.flip; r.rep.info.warn = 'The part is on neither side of ' + (r.rep.info.holes === 1 ? 'the hole’s point' : 'these points') + ', so nothing is drilled there. Click the face to drill'; }
      }
      preview = { rep: madeLater(doc.features.slice(opts.preview.at === undefined ? upto : opts.preview.at), r.rep, pf), frame: r.S.frames[pf.id] || null };
      if (seek) preview.flip = !!pf.flip;
      if (m && m.rep.ok) preview.madeFrame = m.rep.info.frame;
      // (what an Add joins: the parts it is not a part beside)
      if (r.rep.ok && pf.op === 'add' && !(r.rep.info && r.rep.info.made && r.rep.info.made.length)) preview.into = S.parts.filter(p => !r.S.parts.includes(p)).map(p => partLook(doc, p.id, S.parts.indexOf(p)).name);
      if (r.rep.ok) {
        const tool = r.S.tools[pf.id];
        if (tool) { preview.tool = meshBody(tool.tool, 'tool'); preview.way = tool.way || null; }
        else if (pf.type !== 'sketch' && pf.type !== 'plane') preview.parts = r.S.parts.filter(p => !S.parts.includes(p)).map(p => meshBody(p, 'preview'));
      }
      flush();
    }
    const frames = {};
    for (const [k, F] of Object.entries(S.frames)) frames[k] = F;
    if (ran && opts.step) opts.step({ draw: true });
    return { features: reports.map((r, i) => madeLater(doc.features.slice(i + 1), r, doc.features[i])), parts: S.parts.map((b, i) => Object.assign(meshBody(b, b.id), { look: partLook(doc, b.id, i), threads: threadsOf(S, b) })), frames, preview, vars, errors };
  }
  /* ---------- meshes for the page: triangles grouped by face, edges by edge, the vertices ---------- */
  const meshes = new WeakMap();
  /* how finely round edges and faces are drawn, as the turn (radians) a step may make: a hundred steps to a circle. A
     face that bends both ways (a ball, a round along a round edge) costs the square of that, so a part with many of
     them is drawn in sixty */
  const fineness = kinds => (kinds.filter(k => k === 'sphere' || k === 'torus' || k === 'surface').length > 40 ? 0.2 : 0.12);
  const meshTol = b => { const bb = bbox(b.shape) || [[0, 0, 0], [1, 1, 1]]; return Math.max(0.005, (near(bb[0], bb[1]) || 1) * 0.0015); };
  /* the kernel's mesh of a shape: its corners, normals and triangles, and [first place, places, face's hash] a face */
  function meshRaw(shape, tol, ang) {
    const raw = oc.ReplicadMeshExtractor.extract(shape, tol, ang, false), buf = oc.wasmMemory.buffer;
    const m = { pos: new Float32Array(buf, raw.getVerticesPtr(), raw.getVerticesSize()).slice(), nrm: new Float32Array(buf, raw.getNormalsPtr(), raw.getNormalsSize()).slice(),
      idx: new Uint32Array(buf, raw.getTrianglesPtr(), raw.getTrianglesSize()).slice(), fg: new Int32Array(buf, raw.getFaceGroupsPtr(), raw.getFaceGroupsSize()).slice() };
    raw.delete();
    return m;
  }
  const byHash = list => { const m = new Map(); list.forEach((s, i) => { const k = hash(s); if (!m.has(k)) m.set(k, i); }); return m; };
  /* the mesh a sketch's silhouettes are found on, on a copy of the body and as coarse as it has always been: what is
     drawn from a silhouette is in people's files, so a finer picture of the part must not move it */
  function coarseMesh(b) {
    const o = ownBody(b), m = meshRaw(o.shape, meshTol(b), 0.25), fh = byHash(o.faces), faceGroups = new Int32Array(o.faces.length * 2);
    for (let g = 0; g < m.fg.length; g += 3) { const i = fh.get(m.fg[g + 2]); if (i !== undefined) { faceGroups[2 * i] = m.fg[g]; faceGroups[2 * i + 1] = m.fg[g + 1]; } }
    return { pos: m.pos, nrm: m.nrm, idx: m.idx, faceGroups };
  }
  /* a body's faces as triangles: the round ones the kernel's, the flat ones filled from their edges as drawn
     (core/flat.js), so both meet along the same points. polys: each edge's points. A flat face with an outline that
     is not a plain one is left to the kernel. */
  function meshFaces(b, tol, ang, polys, kinds, round) {
    const parts = round ? [round] : [], left = [], fh = byHash(b.faces), faceEdges = b.faces.map(() => []), faceGroups = new Int32Array(b.faces.length * 2);
    b.edgeFaces.forEach((fs, j) => { for (const i of fs) if (kinds[i] === 'plane') faceEdges[i].push(j); });
    b.faces.forEach((f, i) => {
      if (kinds[i] !== 'plane') return;
      let idx = null, loops = null, n = null;
      if (faceEdges[i].every(j => polys[j])) {
        try {
          const F = faceFrame(f); n = v3.unit(faceNormalMid(f)); loops = loopsOf(faceEdges[i].map(j => polys[j]), Math.max(1e-4, tol * 1e-3)); idx = loops && fillFlat(loops.map(l => l.map(q => toPlane(F, q))));
          // (a face's plane may be written left-handed: its normal is then the other way from the plane's own)
          if (idx && v3.dot(n, F.n) < 0) idx.reverse();
        } catch (err) { idx = null; }
      }
      if (!idx) { left.push(f); return; }
      const pts = loops.flat(), nrm = new Float32Array(pts.length * 3);
      for (let k = 0; k < pts.length; k++) nrm.set(n, 3 * k);
      parts.push({ pos: Float32Array.from(pts.flat()), nrm, idx: Uint32Array.from(idx), fg: [0, idx.length, hash(f)] });
    });
    if (left.length) { const c = compound(left); parts.push(meshRaw(c, tol, ang)); c.delete(); }
    const sum = k => parts.reduce((n, m) => n + m[k].length, 0), pos = new Float32Array(sum('pos')), nrm = new Float32Array(sum('nrm')), idx = new Uint32Array(sum('idx'));
    let p = 0, t = 0;
    for (const m of parts) {
      pos.set(m.pos, p); nrm.set(m.nrm, p);
      for (let k = 0; k < m.idx.length; k++) idx[t + k] = m.idx[k] + p / 3;
      for (let g = 0; g < m.fg.length; g += 3) { const i = fh.get(m.fg[g + 2]); if (i !== undefined) { faceGroups[2 * i] = m.fg[g] + t; faceGroups[2 * i + 1] = m.fg[g + 1]; } }
      p += m.pos.length; t += m.idx.length;
    }
    return { pos, nrm, idx, faceGroups };
  }
  /* the edges between two pieces of one smooth surface (an ellipse, a spline or a letter pushed out is made of
     several, end to end): 1 for each where the faces' normals agree all along it, so the page draws no line there */
  function smoothEdges(b, m, polys, kinds) {
    const soft = new Uint8Array(b.edges.length), maps = new Map(), key = (x, y, z) => Math.fround(x).toFixed(3) + ',' + Math.fround(y).toFixed(3) + ',' + Math.fround(z).toFixed(3);
    const normals = i => {
      if (!maps.has(i)) { const at = new Map(), s = m.faceGroups[2 * i], e = s + m.faceGroups[2 * i + 1]; for (let k = s; k < e; k++) { const v = 3 * m.idx[k]; at.set(key(m.pos[v], m.pos[v + 1], m.pos[v + 2]), v); } maps.set(i, at); }
      return maps.get(i);
    };
    b.edgeFaces.forEach((fs, j) => {
      if (fs.length !== 2 || kinds[fs[0]] !== 'surface' || kinds[fs[1]] !== 'surface' || !polys[j]) return;
      const A = normals(fs[0]), B = normals(fs[1]);
      let met = 0;
      for (const q of polys[j]) { const u = A.get(key(...q)), v = B.get(key(...q)); if (u === undefined || v === undefined) continue; if (m.nrm[u] * m.nrm[v] + m.nrm[u + 1] * m.nrm[v + 1] + m.nrm[u + 2] * m.nrm[v + 2] < 0.9995) return; met++; }
      if (met > 1) soft[j] = 1;
    });
    return soft;
  }
  function meshBody(b, id) {
    const had = meshes.get(b);
    if (had) return Object.assign({}, had, { id });
    const bb = bbox(b.shape) || [[0, 0, 0], [1, 1, 1]], tol = meshTol(b);
    const faceKinds = b.faces.map(f => surfType(f)), ang = fineness(faceKinds), bent = b.faces.filter((f, i) => faceKinds[i] !== 'plane');
    // (the round faces first: the edges are then drawn through the same points)
    let round = null;
    if (bent.length) { const c = compound(bent); round = meshRaw(c, tol, ang); c.delete(); }
    edgesOf(b);
    // each edge's points: by its round face where it has one, else (an edge of flat faces alone) by itself. The kernel
    // gives them as the two ends of each step, one step after another
    const eh = byHash(b.edges), polys = [], bare = [];
    const take = shape => {
      const er = oc.ReplicadEdgeMeshExtractor.extract(shape, tol, ang), buf = oc.wasmMemory.buffer;
      const L = new Float32Array(buf, er.getLinesPtr(), er.getLinesSize()).slice(), eg = new Int32Array(buf, er.getEdgeGroupsPtr(), er.getEdgeGroupsSize()).slice();
      er.delete();
      for (let g = 0; g < eg.length; g += 3) {
        const j = eh.get(eg[g + 2]), q = [];
        if (j === undefined || polys[j]) continue;
        for (let k = eg[g]; k < eg[g] + eg[g + 1]; k++) { const p = [L[3 * k], L[3 * k + 1], L[3 * k + 2]], o = q[q.length - 1]; if (!o || o[0] !== p[0] || o[1] !== p[1] || o[2] !== p[2]) q.push(p); }
        if (q.length > 1) polys[j] = q;
      }
    };
    if (bent.length) { const c = compound(bent); take(c); c.delete(); }
    b.edges.forEach((e, j) => { if (!polys[j]) bare.push(e); });
    if (bare.length) { const c = compound(bare); take(c); c.delete(); }
    // the edges as segments, edge by edge. A seam (where a round face of a solid closes on itself: one face on both
    // sides) is no edge to see or pick
    let nseg = 0; for (const q of polys) if (q) nseg += q.length - 1;
    const seg = new Float32Array(nseg * 6), edgeGroups = new Int32Array(b.edges.length * 2), solid = solidsOf(b.shape).length > 0;
    let at = 0;
    b.edges.forEach((e, j) => {
      const q = polys[j], start = at;
      if (!q || (solid && b.edgeFaces[j].length < 2)) return;
      for (let k = 0; k + 1 < q.length; k++) { seg.set(q[k], at * 6); seg.set(q[k + 1], at * 6 + 3); at++; }
      edgeGroups[2 * j] = start; edgeGroups[2 * j + 1] = at - start;
    });
    const { pos, nrm, idx, faceGroups } = meshFaces(b, tol, ang, polys, faceKinds, round), edgeSoft = smoothEdges(b, { pos, nrm, idx, faceGroups }, polys, faceKinds);
    const vs = vertsOf(b), verts = new Float32Array(vs.length * 3);
    vs.forEach((v, i) => { const p = xyz(T(oc.BRep_Tool.Pnt(v))); verts.set(p, i * 3); });
    const vp = props(b.shape, 'v'), ap = props(b.shape, 'a');
    const edgeKinds = b.edges.map(e => curveType(e));
    flush();
    const m = { id, pos, nrm, idx, faceGroups, seg: seg.subarray(0, at * 6), edgeGroups, edgeSoft, verts, faceKinds, edgeKinds, faceNames: b.names.map(n => n[0]), edgeFaces: b.edgeFaces.map(L => L.slice(0, 2)), volume: vp.m, area: ap.m, centroid: vp.c, bbox: bb };
    meshes.set(b, m);
    return m;
  }
  /* ---------- what the page asks of the model as last regenerated ---------- */
  function measure(picks, doc) {
    const S = last.S, out = { items: [] };
    try {
      const shapes = picks.map(p => {
        const b = S.parts.find(x => x.id === p.part);
        if (!b) throw new Error('that part is not there');
        const look = partLook(doc || last.doc, b.id, S.parts.indexOf(b));
        if (p.kind === 'part') return { b, s: b.shape, kind: 'part', look };
        if (p.kind === 'face') return { b, s: b.faces[p.index], kind: 'face', look };
        if (p.kind === 'edge') return { b, s: edgesOf(b)[p.index], kind: 'edge', look };
        return { b, s: vertsOf(b)[p.index], kind: 'vertex', look };
      });
      measureInto(shapes, out);
    } finally { flush(); }
    return out;
  }
  function measureInto(shapes, out) {
    {
      for (const x of shapes) {
        const it = { kind: x.kind, part: x.id || x.b.id };
        if (x.kind === 'part') {
          const v = props(x.s, 'v'), a = props(x.s, 'a'), look = x.look;
          Object.assign(it, { volume: v.m, area: a.m, centroid: v.c, density: look.density, mass: look.density ? v.m / 1000 * look.density : null, name: look.name, bbox: tightBox(x.s) });
        } else if (x.kind === 'face') { const a = props(x.s, 'a'); Object.assign(it, { area: a.m, centroid: a.c, type: surfType(x.s) }); if (it.type === 'cylinder') { const s = T(new oc.BRepAdaptor_Surface(x.s, true)), cy = T(s.Cylinder()), ax = T(cy.Axis()); it.radius = cy.Radius(); it.axis = { p: xyz(T(ax.Location())), d: xyz(T(ax.Direction())) }; } if (it.type === 'plane') it.normal = faceFrame(x.s, true).n; }
        else if (x.kind === 'edge') { const l = props(x.s, 'l'); Object.assign(it, { length: l.m, type: curveType(x.s) }); if (it.type === 'circle') { const c = T(new oc.BRepAdaptor_Curve(x.s)); it.radius = T(c.Circle()).Radius(); } if (it.type === 'line') { const ln = lineOfEdge(x.s); it.dir = ln.d; it.at = ln.p; } else if (it.type === 'circle') it.axis = lineOfEdge(x.s); }
        else it.pt = xyz(T(oc.BRep_Tool.Pnt(x.s)));
        out.items.push(it);
      }
      if (shapes.length === 2) {
        const d = distance(shapes[0].s, shapes[1].s);
        out.distance = d.d; out.from = d.p; out.to = d.q;
        const [a, b] = out.items, da = a.normal || a.dir, db = b.normal || b.dir;
        if (da && db) {
          const c = v3.dot(da, db);
          // (two faces: the angle in the material between them; a face and an edge: how far the edge is out of the face, not off its normal)
          if (a.normal && b.normal) out.angle = 180 - Math.acos(Math.max(-1, Math.min(1, c))) / DEGR;
          else { const off = Math.atan2(v3.len(v3.cross(da, db)), Math.abs(c)) / DEGR; out.angle = a.normal || b.normal ? 90 - off : off; }
        }
      }
    }
  }
  /* ---------- an assembly: its instances' parts, each made in its Part Studio and moved to its place ----------
     items: [{ doc (the studio's tab), part, p, q, id, name }]. The studio the page last regenerated stays the one
     picks and references are about. */
  function trsfOf(p, q) {
    const [x, y, z, w] = q, t = T(new oc.gp_Trsf());
    t.SetValues(1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), p[0], 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), p[1], 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), p[2]);
    return t;
  }
  function asmBodies(items) {
    const keepLast = last, byDoc = new Map(), out = [];
    try {
      // (every studio made first: making one lets go of the kernel's passing objects, a place's transform among them)
      for (const it of items) if (!byDoc.has(it.doc.id)) { regen(it.doc, {}); byDoc.set(it.doc.id, { S: last.S, doc: last.doc, vars: last.vars }); }
      for (const it of items) {
        const D = byDoc.get(it.doc.id), b = D.S.parts.find(x => x.id === it.part);
        if (!b) throw new Error('a part of the assembly is not in its Part Studio any more');
        out.push({ b, it, S: D.S, doc: D.doc, vars: D.vars, t: trsfOf(it.p, it.q), look: Object.assign({}, partLook(D.doc, b.id, D.S.parts.indexOf(b)), it.name ? { name: it.name } : {}) });
      }
    } finally { last = keepLast; }
    return out;
  }
  function asmExport(fmt, items, fine) {
    try {
      const bodies = asmBodies(items), shapes = bodies.map(x => moved(x.b.shape, x.t));
      if (!shapes.length) throw new Error('there are no parts to export');
      return fmt === 'stl' ? writeStl(compound(shapes), fine) : writeStep(compound(shapes), bodies.map(x => x.look.name), 'Assembly');
    } finally { flush(); }
  }
  /* picks: [{ doc, part, p, q, id, kind, index }] (one or two): measured where the assembly has them */
  function asmMeasure(picks) {
    const out = { items: [] };
    try {
      const shapes = asmBodies(picks).map(x => {
        const k = x.it.kind, sub = k === 'part' ? x.b.shape : k === 'face' ? x.b.faces[x.it.index] : k === 'edge' ? edgesOf(x.b)[x.it.index] : vertsOf(x.b)[x.it.index];
        if (!sub) throw new Error('that is not there any more');
        // (what a move gives back is a shape of no kind: named again as the face, edge or corner it is)
        const m = moved(sub, x.t), s = k === 'part' ? m : k === 'face' ? oc.TopoDS.Face(m) : k === 'edge' ? oc.TopoDS.Edge(m) : oc.TopoDS.Vertex(m);
        return { b: x.b, id: x.it.id, s, kind: k === 'part' || k === 'face' || k === 'edge' ? k : 'vertex', look: x.look };
      });
      measureInto(shapes, out);
    } finally { flush(); }
    return out;
  }
  /* a curve as points along it: a line its two ends; anything else n0 steps, each cut into k where the curve would be
     further than tol from a step, or turn more than a 96th of a circle in one. { pts, k } */
  function curveSteps(c, n0, tol) {
    const t0 = c.FirstParameter(), t1 = c.LastParameter(), at = (i, n) => xyz(T(c.Value(t0 + (t1 - t0) * i / n)));
    if (c.GetType() === oc.GeomAbs_CurveType.GeomAbs_Line) return { pts: [at(0, 1), at(1, 1)], k: 1 };
    const P = [];
    for (let i = 0; i <= n0; i++) P.push(at(i, n0));
    let sag = 0, turn = 0;
    for (let i = 0; i < n0; i++) {
      const u = v3.sub(P[i + 1], P[i]), len = Math.hypot(...u);
      if (!(len > 1e-9)) continue;
      const d = Math.hypot(...v3.cross(u, v3.sub(at(2 * i + 1, 2 * n0), P[i]))) / len;
      sag = Math.max(sag, d); turn = Math.max(turn, 8 * d / len);
    }
    const k = Math.max(1, Math.min(40, Math.ceil(Math.max(Math.sqrt(sag / tol), Math.min(4, turn * 96 / (2 * Math.PI))) - 0.05)));
    if (k === 1) return { pts: P, k };
    return { pts: Array.from({ length: n0 * k + 1 }, (_, i) => (i % k ? at(i, n0 * k) : P[i / k])), k };
  }
  /* a vector turned by a quaternion */
  const turnQ = (q, v) => { const [x, y, z, w] = q, ux = [x, y, z], t = v3.mul(v3.cross(ux, v), 2), c = v3.cross(ux, t); return [v[0] + w * t[0] + c[0], v[1] + w * t[1] + c[1], v[2] + w * t[2] + c[2]]; };
  /* ---------- the edges a drawing's dimension holds to by more than a corner ----------
     The centre of a round edge, and the corner a section's plane makes where it crosses an edge: each is held by its
     edge, known by the two faces it lies between. The faces a feature numbers by where they stand (a hole's are: all of
     a Hole feature's faces in one count) change numbers when one of them moves past another, so those names are not
     held to as they are. A hole's face is named here by the point of the sketch the hole stands on and what it is of the
     hole: <hole>.@<point>.<w the wall, b a counterbore's wall, f its floor, s a countersink, e the end>.
     firmOf: for each face of a body its names in that form, null for one that a rebuild may give to another face.
     x: { b, S, doc, vars } */
  function firmOf(x) {
    const { b, S, doc, vars } = x;
    if (b.firm) return b.firm;
    edgesOf(b);
    const feat = id => doc.features.find(f => f.id === id), beside = i => [...new Set(b.edgeFaces.filter(fs => fs.includes(i)).flat())].filter(k => k !== i);
    const round = fc => {
      const s = T(new oc.BRepAdaptor_Surface(fc, true)), k = surfType(fc);
      if (k === 'cylinder') { const g = T(s.Cylinder()); return { p: xyz(T(T(g.Axis()).Location())), r: g.Radius(), half: 0 }; }
      if (k !== 'cone') return null;
      // (this build of the kernel does not give a cone itself: its axis and half angle from points opposite each other on it)
      const v0 = s.FirstVParameter(), ring = v => { const a = xyz(T(s.Value(0, v))), b = xyz(T(s.Value(Math.PI, v))); return { c: v3.mul(v3.add(a, b), 0.5), d: v3.sub(a, b) }; }, A = ring(v0), B = ring(v0 + 1);
      return { p: A.c, r: 0, half: Math.atan2(v3.len(v3.sub(A.d, B.d)) / 2, v3.len(v3.sub(A.c, B.c))) };
    };
    const same = (p, q) => Math.abs(p - q) < 1e-6;
    const role = (f, i) => {
      const k = surfType(b.faces[i]), R = f.kind === 'cbore' ? fieldValue(f, 'cbDia', vars, 'len') / 2 : 0;
      if (k === 'cylinder') return R && same(round(b.faces[i]).r, R) ? 'b' : 'w';
      if (k === 'plane') return R && beside(i).some(n => surfType(b.faces[n]) === 'cylinder' && same(round(b.faces[n]).r, R)) ? 'f' : 'e';
      if (k !== 'cone') return null;
      const sink = f.kind === 'csink' ? fieldValue(f, 'csAngle', vars, 'ang') / 2 : 0;
      // (a countersink of the drill point's own angle is not told from it)
      return !sink ? 'e' : same(sink, 59) ? null : same(round(b.faces[i]).half, sink * DEGR) ? 's' : 'e';
    };
    const holeName = (id, base, i) => {
      let f = feat(id);
      // (the copies of a hole that stands alone are numbered by the pattern)
      if (f && f.items && f.of !== 'parts' && f.items.length === 1) f = feat(f.items[0]);
      if (!f || f.type !== 'hole' || !S.sketches[f.sketch]) return null;
      const sk = S.sketches[f.sketch], pts = sk.ents.filter(e => e.t === 'point' && !e.k), tool = S.tools[f.id] && S.tools[f.id].tool;
      let who = pts.length === 1 ? pts[0] : null;
      if (!who && tool) {
        // which of several: the one whose axis this face of the drill is round
        const t = tool.names.findIndex(ns => ns.includes(base));
        if (t < 0) return null;
        const ax = round(tool.faces[t]), p = ax ? ax.p : centreOf(tool, t);
        who = pts.find(e => v3.len(v3.cross(v3.sub(p, toWorld(sk.frame, e.c)), sk.frame.n)) < 1e-5);
      }
      const what = who && role(f, i);
      return what ? f.id + '.@' + who.id + '.' + what : null;
    };
    const firm = (i, nm, deep) => {
      const cut = nm.indexOf('~'), base = cut < 0 ? nm : nm.slice(0, cut), copy = cut < 0 ? '' : nm.slice(cut), m = /^(.+)\.(d?m\d+|side|r([0-9a-z]+)(\.\d+)?)$/.exec(base);
      if (!m) return nm;
      const f = feat(m[1]);
      if (m[3] === undefined) { const h = m[2][0] === 'm' ? holeName(m[1], base, i) : null; return h && h + copy; }
      if (!f || (f.type !== 'fillet' && f.type !== 'chamfer')) return nm;
      // a round or a bevel is named after the two faces it lies between: as firm as they are
      if (m[4] || deep) return null;
      const by = beside(i), of = k => b.names[k][0];
      for (const p of by) for (const q of by) if (p < q && hashText([2166136261, 1], [of(p), of(q)].sort().join('|'))[0].toString(36) === m[3]) return [p, q].every(k => firm(k, of(k), true) === of(k)) ? nm : null;
      return null;
    };
    b.firm = b.names.map((ns, i) => ns.map(nm => { try { return firm(i, nm); } catch (err) { return null; } }));
    return b.firm;
  }
  const firmName = (x, i) => firmOf(x)[i].find(Boolean) || null;
  /* the edges between two faces so named (every piece, where an edge is broken): in the part they were on, or failing
     that in another. D: { S, doc, vars } */
  function edgesHeld(D, ref) {
    for (const b of [bodyFor(D.S, ref), ...D.S.parts].filter(Boolean)) {
      edgesOf(b);
      const firm = firmOf(Object.assign({ b }, D)), has = (i, n) => b.names[i].includes(n) || firm[i].includes(n), [n0, n1] = ref.faces, js = [];
      b.edgeFaces.forEach((fs, j) => { if (fs.length === 2 ? (has(fs[0], n0) && has(fs[1], n1)) || (has(fs[0], n1) && has(fs[1], n0)) : fs.length === 1 && has(fs[0], n0) && (n1 === undefined || n1 === n0)) js.push(j); });
      if (js.length) return { b, js };
    }
    return null;
  }
  /* the round edges of the hole one of the ref's faces is of, whatever is left of it (a counterbored hole made plain has
     no counterbore's rim, but its centre is where it was) */
  function holeRims(D, ref) {
    const parts = n => /^(.+\.@[^.~]+)\.\w(~.*)?$/.exec(n || ''), of = ref.faces.map(parts).find(Boolean);
    if (!of) return null;
    const mine = n => { const m = parts(n); return !!m && m[1] === of[1] && m[2] === of[2]; };
    for (const b of [bodyFor(D.S, ref), ...D.S.parts].filter(Boolean)) {
      const es = edgesOf(b), firm = firmOf(Object.assign({ b }, D)), js = [];
      b.edgeFaces.forEach((fs, j) => { if (fs.some(i => firm[i].some(mine)) && roundOf(es[j])) js.push(j); });
      if (js.length) return { b, js };
    }
    return null;
  }
  const HOLE_FACE = /^.+\.@[^.~]+\.\w(~.*)?$/;
  const roundOf = e => { const c = T(new oc.BRepAdaptor_Curve(e)); if (c.GetType() !== oc.GeomAbs_CurveType.GeomAbs_Circle) return null; const ci = T(c.Circle()), ax = T(ci.Axis()); return { c: xyz(T(ax.Location())), n: xyz(T(ax.Direction())), r: ci.Radius(), from: xyz(T(c.Value(c.FirstParameter()))), sweep: c.LastParameter() - c.FirstParameter() }; };
  /* the ref of a round edge for its centre: the edge itself, or, if one of its faces has no firm name (a bevelled hole's
     rim), another round edge about the same axis whose faces have */
  function centreRef(x, j) {
    const { b } = x, es = edgesOf(b), g = roundOf(es[j]), firm = k => b.edgeFaces[k].length > 0 && b.edgeFaces[k].every(i => firmName(x, i));
    let best = j;
    if (g && !firm(j)) { let bd = Infinity; es.forEach((e, k) => { const o = roundOf(e); if (!o || v3.len(v3.cross(o.n, g.n)) > 1e-6 || v3.len(v3.cross(v3.sub(o.c, g.c), g.n)) > 1e-6 || !firm(k)) return; const d = near(o.c, g.c); if (d < bd) { bd = d; best = k; } }); }
    return { kind: 'edge', part: b.id, faces: b.edgeFaces[best].map(i => firmName(x, i) || b.names[i][0]), pt: midOf(b, best).map(r6) };
  }
  /* a pick on a round edge of a drilled hole as a drawing keeps it: with its faces' firm names too (firm), so a diameter stays on its
     own hole whichever way the kernel counts them. Any other edge: as refOf has it */
  function holeRef(x, pick) {
    const ref = refOf(x.S, pick);
    if (pick.kind !== 'edge' || curveType(edgesOf(x.b)[pick.index]) !== 'circle') return ref;
    const firm = x.b.edgeFaces[pick.index].map(i => firmName(x, i) || x.b.names[i][0]);
    return firm.some(n => HOLE_FACE.test(n)) ? Object.assign(ref, { firm }) : ref;
  }
  /* the edge so held: between the faces so named, or failing that (a bevel on the rim, a counterbore gone) another round edge of
     the same wall, which has the same diameter; the nearest to where it was */
  function holeEdge(D, ref) {
    let hit = edgesHeld(D, Object.assign({}, ref, { faces: ref.firm }));
    const wall = ref.firm.find(n => HOLE_FACE.test(n) && /\.[wb](~|$)/.test(n));
    if (!hit && wall) for (const b of [bodyFor(D.S, ref), ...D.S.parts].filter(Boolean)) {
      const es = edgesOf(b), firm = firmOf(Object.assign({ b }, D)), js = [];
      b.edgeFaces.forEach((fs, j) => { if (fs.some(i => firm[i].includes(wall)) && roundOf(es[j])) js.push(j); });
      if (js.length) { hit = { b, js }; break; }
    }
    return hit && { b: hit.b, j: hit.js.reduce((a, k) => (near(midOf(hit.b, k), ref.pt) < near(midOf(hit.b, a), ref.pt) ? k : a)) };
  }
  /* where an edge goes through the plane at o with normal n: [{ p, side }] (side: for a circle, which is crossed twice,
     the way from the middle of the two towards this one) */
  function crossings(e, o, n) {
    const off = p => v3.dot(v3.sub(p, o), n), g = roundOf(e);
    if (g) {
      const t = v3.cross(n, g.n), tl = v3.len(t);
      if (tl < 1e-6) return [];
      const u = v3.mul(t, 1 / tl), m = v3.unit(v3.cross(g.n, u)), d = -off(g.c) / v3.dot(m, n);
      if (Math.abs(d) > g.r - 1e-6) return [];
      const a = v3.mul(v3.sub(g.from, g.c), 1 / g.r), b = v3.cross(g.n, a), h = Math.sqrt(g.r * g.r - d * d);
      return [u, v3.mul(u, -1)].map(s => ({ p: v3.add(g.c, v3.add(v3.mul(m, d), v3.mul(s, h))), side: s })).filter(x => { const q = v3.sub(x.p, g.c), w = Math.atan2(v3.dot(q, b), v3.dot(q, a)), tol = 1e-6 / g.r; return (w < -tol ? w + 2 * Math.PI : w) <= g.sweep + tol; });
    }
    const c = T(new oc.BRepAdaptor_Curve(e)), t0 = c.FirstParameter(), t1 = c.LastParameter(), at = t => xyz(T(c.Value(t)));
    if (c.GetType() === oc.GeomAbs_CurveType.GeomAbs_Line) {
      const a = at(t0), b = at(t1), da = off(a), db = off(b);
      if (Math.abs(da - db) < 1e-6 || Math.min(da, db) > 1e-7 || Math.max(da, db) < -1e-7) return [];
      return [{ p: v3.add(a, v3.mul(v3.sub(b, a), Math.max(0, Math.min(1, da / (da - db))))) }];
    }
    const N = 128, T_ = i => t0 + (t1 - t0) * i / N, ds = Array.from({ length: N + 1 }, (_, i) => off(at(T_(i)))), out = [];
    if (ds.every(d => Math.abs(d) < 1e-6)) return [];
    const put = p => { if (!out.some(x => near(x.p, p) < 1e-5)) out.push({ p }); };
    for (let i = 0; i <= N; i++) {
      if (Math.abs(ds[i]) < 1e-7) { put(at(T_(i))); continue; }
      if (i === N || Math.abs(ds[i + 1]) < 1e-7 || ds[i] * ds[i + 1] > 0) continue;
      let a = T_(i), b = T_(i + 1); for (let k = 0; k < 60; k++) { const mid = (a + b) / 2; if (off(at(mid)) * ds[i] > 0) a = mid; else b = mid; }
      put(at((a + b) / 2));
    }
    return out;
  }
  /* the one crossing meant, of all there are on the edges held to; none if there is any doubt which it is */
  function crossingOf(all, side) {
    const xs = []; for (const x of all) if (!xs.some(y => near(x.p, y.p) < 1e-5)) xs.push(x);
    if (!side) return xs.length === 1 ? xs[0] : null;
    const way = x => x.side || (xs.length === 2 ? v3.unit(v3.sub(x.p, xs.find(y => y !== x).p)) : null), on = xs.filter(x => { const w = way(x); return w && v3.dot(w, side) > 0.5; });
    return on.length === 1 ? on[0] : null;
  }
  /* the corners a section's plane makes on a part, in the part's own millimetres: each where it crosses an edge between
     two faces with firm names, and only if that says which corner it is for good. (Where the plane goes through a corner
     the part has, that corner is there to hold to) */
  function cutCorners(x, o, n) {
    const { b } = x, es = edgesOf(b), hits = [], out = [];
    es.forEach((e, j) => { if (b.edgeFaces[j].length === 2) { const xs = crossings(e, o, n); if (xs.length) hits.push({ j, xs }); } });
    if (!hits.length) return out;
    const own = vertsOf(b).filter((v, k) => vertFaces(b)[k].length > 2).map(v => xyz(T(oc.BRep_Tool.Pnt(v)))).filter(p => Math.abs(v3.dot(v3.sub(p, o), n)) < 1e-5), firm = firmOf(x);
    for (const { j, xs } of hits) {
      const [f0, f1] = b.edgeFaces[j], faces = [firmName(x, f0), firmName(x, f1)];
      if (!faces[0] || !faces[1]) continue;
      const has = (i, nm) => b.names[i].includes(nm) || firm[i].includes(nm);
      const all = hits.filter(h => { const [a, c] = b.edgeFaces[h.j]; return (has(a, faces[0]) && has(c, faces[1])) || (has(a, faces[1]) && has(c, faces[0])); }).flatMap(h => h.xs);
      for (const y of xs) {
        if (own.some(p => near(p, y.p) < 1e-5)) continue;
        const two = all.filter(z => near(z.p, y.p) > 1e-5), side = y.side || (two.length ? v3.unit(v3.sub(y.p, two[0].p)) : null), got = crossingOf(all, side);
        if (got && near(got.p, y.p) < 1e-5) out.push(Object.assign({ j, p: y.p, ref: { kind: 'edge', part: b.id, faces, pt: midOf(b, j).map(r6) } }, side ? { side: side.map(r6) } : {}));
      }
    }
    return out;
  }
  /* ---------- a drawing: parts seen square on from a direction, as lines on paper ----------
     items as an assembly's (a Part Studio's parts are items at the origin). views: [{ id, n, x }]: n towards the
     eye, x across the paper (up the paper is n × x). Each view comes back as the lines that show and the lines
     behind (each a run of points, in the view's own millimetres), hidden lines removed by the kernel. */
  function drawingViews(items, views) {
    const out = [];
    try {
      const bodies = asmBodies(items), shapes = bodies.map(x => moved(x.b.shape, x.t));
      // how far a curve may be from the lines it is drawn as: 0.01 mm on the paper with the parts right across an A2 sheet
      const fine = 2.5e-5 * Math.max(1e-3, ...shapes.map(sh => { const bb = bbox(sh); return bb ? near(bb[0], bb[1]) : 0; }));
      // each part's threads, where the drawing has it
      const threads = bodies.flatMap(x => { let ts = []; try { ts = threadsOf(x.S, x.b); } catch (err) { ts = []; } const q = x.it.q || [0, 0, 0, 1], p = x.it.p || [0, 0, 0]; return ts.map(t => Object.assign({}, t, { from: v3.add(turnQ(q, t.from), p), dir: turnQ(q, t.dir) })); });
      for (const v of views) {
        const res = { id: v.id, vis: [], hid: [], cut: [], circles: [], threads: [] };
        const up = v3.cross(v.n, v.x), P2 = p => [+v3.dot(p, v.x).toFixed(6), +v3.dot(p, up).toFixed(6)];
        let shown = shapes;
        if (v.cut) {
          // (corners: what a dimension can hold to of the corners the cut makes, each with its item's place in the list)
          res.corners = bodies.flatMap((x, i) => { const { q = [0, 0, 0, 1], p = [0, 0, 0] } = x.it, back = [-q[0], -q[1], -q[2], q[3]]; try { return cutCorners(x, turnQ(back, v3.sub(v.cut.o, p)), turnQ(back, v.cut.n)).map(k => Object.assign({ i, w: v3.add(turnQ(q, k.p), p), ref: k.ref }, k.side ? { side: k.side } : {})); } catch (err) { return []; } });
          // a section: the half of space on the eye's side of the plane taken away, and the faces left on the plane hatched
          const big = Math.max(1000, ...shapes.map(sh => { const bb = bbox(sh); return bb ? near(bb[0], bb[1]) * 4 : 0; }));
          const pf = T(new oc.BRepBuilderAPI_MakeFace(T(new oc.gp_Pln(pnt(v.cut.o), gdir(v.cut.n))), -big, big, -big, big)).Face();
          const hs = T(new oc.BRepPrimAPI_MakeHalfSpace(pf, pnt(v3.add(v.cut.o, v3.mul(v.cut.n, big))))).Solid();
          shown = [];
          for (const sh of shapes) {
            try { const op = T(new oc.BRepAlgoAPI_Cut()); op.SetArguments(listFrom([sh])); op.SetTools(listFrom([hs])); op.Build(prog()); if (op.IsDone() && solidsOf(op.Shape()).length) shown.push(op.Shape()); } catch (err) { /* that part is left out */ }
          }
          const h0 = v3.dot(v.cut.o, v.cut.n);
          for (const sh of shown) for (const fc of subShapes(sh, TA.TopAbs_FACE)) {
            if (surfType(fc) !== 'plane') continue;
            const vs = subShapes(fc, TA.TopAbs_VERTEX).map(x => xyz(T(oc.BRep_Tool.Pnt(oc.TopoDS.Vertex(x)))));
            if (!vs.length || !vs.every(p => Math.abs(v3.dot(p, v.cut.n) - h0) < 1e-6)) continue;
            // each of its loops as a ring of points: its edges stepped along and joined end to end
            for (const wr of subShapes(fc, TA.TopAbs_WIRE)) {
              const segs = subShapes(wr, TA.TopAbs_EDGE).map(e => { return curveSteps(T(new oc.BRepAdaptor_Curve(e)), 24, fine).pts.map(P2); });
              if (!segs.length) continue;
              const ring = segs.shift().slice(), same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-5;
              for (let guard = 0; segs.length && guard < 10000; guard++) {
                const end = ring[ring.length - 1], k = segs.findIndex(sg => same(sg[0], end) || same(sg[sg.length - 1], end));
                if (k < 0) break;
                const sg = segs.splice(k, 1)[0]; ring.push(...(same(sg[0], end) ? sg.slice(1) : sg.slice().reverse().slice(1)));
              }
              if (ring.length >= 3) res.cut.push(ring.flat());
            }
          }
        }
        if (shown.length) {
          const hlr = T(new oc.HLRBRep_Algo());
          for (const s of shown) hlr.Add(s, 0);
          hlr.Projector(T(new oc.HLRAlgo_Projector(T(new oc.gp_Ax2(pnt([0, 0, 0]), gdir(v.n), gdir(v.x))))));
          hlr.Update(); hlr.Hide();
          const hs = T(new oc.HLRBRep_HLRToShape(hlr));
          // (box: the view's size as it is placed by on the sheet: by each curve in 32 steps, however finely it is drawn,
          // so a drawing keeps its views where they were)
          const bx = [Infinity, Infinity, -Infinity, -Infinity];
          const take = (comp, into) => {
            if (!comp || comp.IsNull()) return;
            try { oc.BRepLib.BuildCurves3d(comp); } catch (err) { /* as they are */ }
            for (const e of subShapes(comp, TA.TopAbs_EDGE)) {
              try {
                const c = T(new oc.BRepAdaptor_Curve(e)), t0 = c.FirstParameter(), t1 = c.LastParameter();
                if (!(Math.abs(t1 - t0) > 1e-12) || !Number.isFinite(t0) || !Number.isFinite(t1)) continue;
                const { pts, k } = curveSteps(c, 32, fine), run = [];
                pts.forEach((p, i) => { const x = +p[0].toFixed(6), y = +p[1].toFixed(6); run.push(x, y); if (i % k === 0) { bx[0] = Math.min(bx[0], x); bx[1] = Math.min(bx[1], y); bx[2] = Math.max(bx[2], x); bx[3] = Math.max(bx[3], y); } });
                into.push(run);
              } catch (err) { /* that edge left out */ }
            }
          };
          take(hs.VCompound(), res.vis); take(hs.OutLineVCompound(), res.vis);
          take(hs.HCompound(), res.hid); take(hs.OutLineHCompound(), res.hid);
          if (bx[0] !== Infinity) res.box = bx;
          // round edges seen end on (each centre once, at its size): where the centre marks go
          for (const sh of shown) for (const e of subShapes(sh, TA.TopAbs_EDGE)) {
            try {
              const c = T(new oc.BRepAdaptor_Curve(e));
              if (c.GetType() !== oc.GeomAbs_CurveType.GeomAbs_Circle || Math.abs(c.LastParameter() - c.FirstParameter() - 2 * Math.PI) > 1e-6) continue;
              const ci = T(c.Circle()), d = xyz(T(T(ci.Axis()).Direction()));
              if (Math.abs(Math.abs(v3.dot(d, v.n)) - 1) > 1e-6) continue;
              const k = P2(xyz(T(ci.Location()))), r = ci.Radius();
              if (!res.circles.some(o => Math.hypot(o.c[0] - k[0], o.c[1] - k[1]) < 1e-6 && Math.abs(o.r - r) < 1e-6)) res.circles.push({ c: k, r });
            } catch (err) { /* left out */ }
          }
        }
        // the threads: seen down their axis a three-quarter circle (from the open end, or right through); from the side
        // two lines along them
        for (const t of threads) {
          const along = v3.dot(t.dir, v.n);
          if (Math.abs(along) > 0.999) { if (along < 0 || t.length >= t.wall - 1e-6) res.threads.push({ kind: 'end', c: P2(t.from), r: (t.internal ? t.major : t.minor) / 2, label: t.label }); }
          else if (Math.abs(along) < 1e-3) {
            if (v.cut && v3.dot(v3.sub(t.from, v.cut.o), v.cut.n) > 1e-6 && v3.dot(v3.sub(v3.add(t.from, v3.mul(t.dir, t.length)), v.cut.o), v.cut.n) > 1e-6) continue;
            res.threads.push({ kind: 'side', a: P2(t.from), b: P2(v3.add(t.from, v3.mul(t.dir, t.length))), half: (t.internal ? t.major : t.minor) / 2, seen: !t.internal || !!v.cut });
          }
        }
        out.push(res);
      }
    } finally { flush(); }
    return out;
  }
  /* what a drawing's dimensions hold to, found on the model as it is now. reqs: [{ doc, part, p, q, ref }] (ref: a
     corner's or an edge's, as refs gives them): a corner's place; a round edge's centre, radius and axis; where the
     assembly puts them. null where it is gone. at: a place on the edge instead, 'centre' (its centre) or 'cut' (where
     cut, a section's plane, crosses it; side: which of two). And the refs of picks, for a studio that is not the one
     in hand (a drilled hole's edge with its firm names: holeRef). at 'rim': where a round edge seen from the side is
     widest, the end of a cone's or a cylinder's outline (eye: the way to the eye of the view; side: which of its two ends). */
  function drawLocate(reqs) {
    const keepLast = last, out = [];
    try {
      const byDoc = new Map();
      for (const r of reqs) if (!byDoc.has(r.doc.id)) { regen(r.doc, {}); byDoc.set(r.doc.id, { S: last.S, doc: last.doc, vars: last.vars }); }
      for (const r of reqs) {
        const D = byDoc.get(r.doc.id), S = D.S, q = r.q || [0, 0, 0, 1], p = r.p || [0, 0, 0];
        const turn = v => turnQ(q, v), put = v => v3.add(turn(v), p);
        try {
          if (r.pick && r.at === 'centre') { const b = S.parts.find(x => x.id === r.pick.part); out.push({ ref: centreRef(Object.assign({ b }, D), r.pick.index) }); continue; }
          if (r.pick) {
            const b = S.parts.find(x => x.id === r.pick.part), x = Object.assign({ b }, D);
            if (r.at === 'rim') { const j = r.pick.index; edgesOf(b); const faces = b.edgeFaces[j].map(i => firmName(x, i)); out.push(faces.every(Boolean) ? { ref: { kind: 'edge', part: b.id, faces, pt: midOf(b, j).map(r6) } } : null); continue; }
            out.push({ ref: holeRef(x, r.pick) }); continue;
          }
          if (r.ref.kind === 'vertex') { out.push({ pt: put(findVertex(S, r.ref)) }); continue; }
          if (r.at) {
            const hit = edgesHeld(D, r.ref) || (r.at === 'centre' ? holeRims(D, r.ref) : null), es = hit && edgesOf(hit.b);
            if (!hit) { out.push(null); continue; }
            if (r.at === 'centre') { const j = hit.js.reduce((a, k) => (near(midOf(hit.b, k), r.ref.pt) < near(midOf(hit.b, a), r.ref.pt) ? k : a)), g = roundOf(es[j]); out.push(g && { pt: put(g.c) }); continue; }
            if (r.at === 'rim') {
              const eye = r.eye && turnQ([-q[0], -q[1], -q[2], q[3]], r.eye), g = hit.js.map(j => ({ j, g: roundOf(es[j]) })).filter(k => k.g && eye && Math.abs(v3.dot(k.g.n, eye)) < 1e-6);
              const x = g.length ? crossingOf(g.flatMap(k => crossings(es[k.j], k.g.c, eye)), r.side) : null;
              out.push(x ? { pt: put(x.p) } : null); continue;
            }
            const back = [-q[0], -q[1], -q[2], q[3]], o = r.cut && turnQ(back, v3.sub(r.cut.o, p)), n = r.cut && turnQ(back, r.cut.n), x = o && crossingOf(hit.js.flatMap(j => crossings(es[j], o, n)), r.side);
            out.push(x ? { pt: put(x.p) } : null); continue;
          }
          const hit = r.ref.firm ? holeEdge(D, r.ref) : findEdge(S, r.ref, true);
          if (!hit) { out.push(null); continue; }
          const e = edgesOf(hit.b)[hit.j], c = T(new oc.BRepAdaptor_Curve(e));
          if (c.GetType() === oc.GeomAbs_CurveType.GeomAbs_Circle) { const ci = T(c.Circle()), ax = T(ci.Axis()); out.push({ c: put(xyz(T(ax.Location()))), r: ci.Radius(), n: turn(xyz(T(ax.Direction()))) }); }
          else out.push(null);
        } catch (err) { out.push(null); }
      }
    } finally { last = keepLast; flush(); }
    return out;
  }
  /* a shape of the moment as a mesh and its edges, made on a copy (the faces it shares with the parts keep their own) */
  function sharedMesh(sh) {
    const ang = subShapes(sh, TA.TopAbs_FACE).length > 150 ? 0.6 : 0.2;
    const s = T(new oc.BRepBuilderAPI_Transform(sh, T(new oc.gp_Trsf()), true, false)).Shape(), tol = meshTol({ shape: s }), m = meshRaw(s, tol, ang), er = oc.ReplicadEdgeMeshExtractor.extract(s, tol, ang);
    const seg = new Float32Array(oc.wasmMemory.buffer, er.getLinesPtr(), er.getLinesSize()).slice();
    er.delete();
    return { pos: m.pos, nrm: m.nrm, idx: m.idx, seg };
  }
  /* which parts run into each other: each pair that shares some volume, and how much. Two items of one group (a
     sub-assembly's parts) are not asked about; shapes: what each pair shares too, as a mesh to draw, for as many as
     two seconds of meshing gives (the volumes are the answer; they are not to wait minutes for a picture) */
  function asmClash(items, shapes) {
    const out = [];
    let left = 2000;
    try {
      const bs = asmBodies(items).map(x => { const s = moved(x.b.shape, x.t); return { id: x.it.id, group: x.it.group, s, bb: bbox(s) }; });
      for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i], b = bs[j];
        if ((a.group && a.group === b.group) || !a.bb || !b.bb || [0, 1, 2].some(k => a.bb[0][k] > b.bb[1][k] - 1e-7 || b.bb[0][k] > a.bb[1][k] - 1e-7)) continue;
        const op = T(new oc.BRepAlgoAPI_Common());
        op.SetArguments(listFrom([a.s])); op.SetTools(listFrom([b.s])); op.Build(prog());
        if (!op.IsDone()) continue;
        const sh = op.Shape(), v = solidsOf(sh).length ? props(sh, 'v').m : 0;
        if (!(v > 1e-6)) continue;
        const c = { a: a.id, b: b.id, volume: v }, t0 = Date.now(); out.push(c);
        if (shapes && left > 0) { c.mesh = sharedMesh(sh); left -= Date.now() - t0; }
      }
    } finally { flush(); }
    return out;
  }
  /* the threads on a part, found by its faces' names (a pattern's copy of a threaded hole is threaded too: its names
     end with the hole's own): each the face, the size, its axis, where it starts (the open end) and how far it goes */
  function threadsOf(S, b) {
    const specs = Object.values(S.threads || {});
    if (!specs.length) return [];
    const out = [];
    edgesOf(b);
    b.faces.forEach((face, i) => {
      const base = b.names[i].map(nm => String(nm).split('~').pop());
      if (surfType(face) !== 'cylinder') return;
      const cy = T(T(new oc.BRepAdaptor_Surface(face, true)).Cylinder()), R = cy.Radius();
      const spec = specs.find(s => (s.names && s.names.some(n => base.includes(n))) || (s.prefix && Math.abs(R - s.r) < 1e-6 && base.some(n => n.startsWith(s.prefix))));
      if (!spec) return;
      try {
        // the face's two rims: the open one is where the thread starts (a rim shared with a face of the same hole is its bottom)
        const rims = [];
        b.edgeFaces.forEach((fs, j) => { if (!fs.includes(i) || curveType(b.edges[j]) !== 'circle') return; const ln = lineOfEdge(b.edges[j]), other = fs.find(x => x !== i); rims.push({ c: ln.p, other: other === undefined ? null : b.names[other].map(nm => String(nm).split('~').pop()) }); });
        if (rims.length < 2) { const ax = T(cy.Axis()); rims.length = 0; const p0 = xyz(T(ax.Location())), dd = xyz(T(ax.Direction())); const hs = []; for (const v of subShapes(face, TA.TopAbs_VERTEX)) hs.push(v3.dot(v3.sub(xyz(T(oc.BRep_Tool.Pnt(oc.TopoDS.Vertex(v)))), p0), dd)); if (!hs.length) return; rims.push({ c: v3.add(p0, v3.mul(dd, Math.min(...hs))), other: null }, { c: v3.add(p0, v3.mul(dd, Math.max(...hs))), other: null }); }
        rims.sort((p, q) => v3.dot(p.c, [1e-3, 1e-2, 1]) - v3.dot(q.c, [1e-3, 1e-2, 1]));
        const a = rims[0], z = rims[rims.length - 1], own = r => !!(spec.prefix && r.other && r.other.some(n => n.startsWith(spec.prefix))), ownA = own(a), ownZ = own(z);
        // (the start: the open rim; else, for a thread laid on a face, the rim nearest where it was picked)
        let from = ownA && !ownZ ? z : a, to = from === a ? z : a;
        if (spec.near && !(ownA !== ownZ)) { const q = spec.near[0], dA = v3.len ? 0 : 0; void dA; const dist = r => Math.hypot(r.c[0] - q[0], r.c[1] - q[1], r.c[2] - q[2]); if (dist(z) < dist(a)) { from = z; to = a; } }
        const span = v3.sub(to.c, from.c), L = Math.hypot(span[0], span[1], span[2]) || 1;
        const t = threadOf(spec.size);
        out.push({ face: i, size: spec.size, label: threadLabel(t, spec.length !== null && spec.length < L - 1e-6 ? spec.length : null), internal: spec.internal, major: t.major, minor: spec.internal ? t.tap : extMinor(t), pitch: t.pitch, r: R, from: from.c, dir: span.map(v => v / L), length: Math.min(L, spec.length === null ? L : spec.length), wall: L });
      } catch (err) { /* that face's thread is left unsaid */ }
    });
    return out;
  }
  /* the parts as one STEP file (each part a solid of it), or as STL */
  function exportShapes(ids) {
    const S = last.S, bs = ids && ids.length ? S.parts.filter(p => ids.includes(p.id)) : S.parts;
    if (!bs.length) throw new Error('there are no parts to export');
    return bs.length === 1 ? bs[0].shape : compound(bs.map(b => b.shape));
  }
  function exportStep(ids, whole) { try { const S = last.S, bs = ids && ids.length ? S.parts.filter(p => ids.includes(p.id)) : S.parts; return writeStep(exportShapes(ids), bs.map(b => partLook(last.doc, b.id, S.parts.indexOf(b)).name), whole || last.doc.name); } finally { flush(); } }
  /* names: the parts' own, in the shape's order; whole: what they make together (one part: its name) */
  function writeStep(shape, names, whole) {
    {
      oc.Interface_Static.SetCVal('write.step.unit', 'MM'); oc.Interface_Static.SetIVal('write.step.schema', 5);
      const w = T(new oc.STEPControl_Writer());
      w.Transfer(shape, oc.STEPControl_StepModelType.STEPControl_AsIs, true, prog());
      if (w.Write('/export.step') !== oc.IFSelect_ReturnStatus.IFSelect_RetDone) throw new Error('the STEP file could not be written');
      const bytes = oc.FS.readFile('/export.step'); oc.FS.unlink('/export.step');
      return new TextEncoder().encode(stepNamed(new TextDecoder().decode(bytes), names, names.length === 1 ? names[0] : whole || 'Parts'));
    }
  }
  function exportStl(ids, fine) { try { return writeStl(exportShapes(ids), fine); } finally { flush(); } }
  function writeStl(shape, fine) {
    {
      const bb = bbox(shape), size = bb ? near(bb[0], bb[1]) : 100;
      T(new oc.BRepMesh_IncrementalMesh(shape, Math.max(0.002, size * (fine ? 2e-4 : 1e-3)), false, fine ? 0.1 : 0.3, false));
      if (!oc.StlAPI.Write(shape, '/export.stl', false)) throw new Error('the STL file could not be written');
      const bytes = oc.FS.readFile('/export.stl'); oc.FS.unlink('/export.stl');
      return bytes;
    }
  }
  /* which side of an extrude's start a face is on: how far its middle is along the start's own normal. from: the sketch's
     id, or the face extruded (a ref) */
  function sideOf(from, ref) {
    try {
      const S = last.S, hit = typeof from === 'string' ? null : findFace(S, from), F = hit ? faceFrame(hit.b.faces[hit.i], from.out === true) : sketchOf(S, from).frame, to = findFace(S, ref);
      return v3.dot(v3.sub(centreOf(to.b, to.i), F.o), F.n);
    } finally { flush(); }
  }
  function refs(picks) { try { return picks.map(p => refOf(last.S, p)); } finally { flush(); } }
  /* a circle (or a part of one, from t0 to t1) not square to a plane, flattened onto it: a straight line where it is seen
     edge on, else an ellipse (or that part of one) */
  function slantCircle(c, ci, t0, t1, F) {
    const r = ci.Radius(), cc = toPlane(F, xyz(T(ci.Location()))), ax = xyz(T(T(ci.Axis()).Direction())), w = v3.cross(ax, F.n), k = 1 / Math.hypot(...w), u = [v3.dot(w, F.x) * k, v3.dot(w, F.y) * k];
    const tilt = Math.abs(v3.dot(ax, F.n)), full = Math.abs(t1 - t0 - 2 * Math.PI) < 1e-6, at = t => { const q = toPlane(F, xyz(T(c.Value(t)))), d = [q[0] - cc[0], q[1] - cc[1]]; return [d[0] * u[0] + d[1] * u[1], d[1] * u[0] - d[0] * u[1]]; };
    if (tilt < 1e-6) {
      // (its ends, or how far round it reaches between them, whichever is further out each way)
      const xs = [at(t0)[0], at(t1)[0]], top = Math.atan2(at(Math.PI / 2)[0], at(0)[0]);
      for (let n = -4; n <= 4; n++) { const t = top + n * Math.PI; if (t > t0 && t < t1) xs.push(n % 2 ? -r : r); }
      const P = x => [cc[0] + u[0] * x, cc[1] + u[1] * x], lo = Math.min(...xs), hi = Math.max(...xs);
      return hi - lo > 1e-7 ? { t: 'line', a: P(lo), b: P(hi) } : null;
    }
    const ry = r * tilt, E = { t: 'ellipse', c: cc, rx: r, ry, rot: Math.atan2(u[1], u[0]) / DEGR };
    if (full) return E;
    const m1 = v => ((v % 1) + 1) % 1, uOf = t => { const [x, y] = at(t); return m1(Math.atan2(y / ry, x / r) / (2 * Math.PI)); };
    let a = uOf(t0), b = uOf(t1); if (m1(uOf((t0 + t1) / 2) - a) > m1(b - a)) [a, b] = [b, a];
    return Object.assign(E, { u0: a, u1: b > a ? b : b + 1 });
  }
  /* an edge flattened onto a plane, as sketch shapes: a line or a circle where it is, else steps. round: a circle at a
     slant as the one shape it is seen as (what Use brings in now; a sketch from before has the steps) */
  function edgeShapes(e, F, round) {
    const out = [], c = T(new oc.BRepAdaptor_Curve(e)), t0 = c.FirstParameter(), t1 = c.LastParameter(), G = oc.GeomAbs_CurveType;
    if (c.GetType() === G.GeomAbs_Line) return [{ t: 'line', a: toPlane(F, xyz(T(c.Value(t0)))), b: toPlane(F, xyz(T(c.Value(t1)))) }];
    if (c.GetType() === G.GeomAbs_Circle) {
      const ci = T(c.Circle()), ax = xyz(T(T(ci.Axis()).Direction()));
      if (Math.abs(Math.abs(v3.dot(ax, F.n)) - 1) < 1e-6) {
        const cc = toPlane(F, xyz(T(ci.Location()))), r = ci.Radius();
        if (Math.abs(t1 - t0 - 2 * Math.PI) < 1e-6) return [{ t: 'circle', c: cc, r }];
        const pa = toPlane(F, xyz(T(c.Value(t0)))), pb = toPlane(F, xyz(T(c.Value(t1)))), pm = toPlane(F, xyz(T(c.Value((t0 + t1) / 2))));
        let a0 = Math.atan2(pa[1] - cc[1], pa[0] - cc[0]) / DEGR, a1 = Math.atan2(pb[1] - cc[1], pb[0] - cc[0]) / DEGR;
        const am = Math.atan2(pm[1] - cc[1], pm[0] - cc[0]) / DEGR;
        const ccw = ((am - a0) % 360 + 360) % 360 < ((a1 - a0) % 360 + 360) % 360;
        if (!ccw) [a0, a1] = [a1, a0];
        return [{ t: 'arc', c: cc, r, a0, a1 }];
      }
      if (round) { const g = slantCircle(c, ci, t0, t1, F); return g ? [g] : []; }
    }
    const n = 16; let prev = toPlane(F, xyz(T(c.Value(t0))));
    for (let k = 1; k <= n; k++) { const q = toPlane(F, xyz(T(c.Value(t0 + (t1 - t0) * k / n)))); out.push({ t: 'line', a: prev, b: q }); prev = q; }
    return out;
  }
  /* where a part (or one face of it) cuts the sketch's plane, as sketch shapes: lines, circles and arcs where the
     cut is one, else short steps */
  function sectionEdges(picks, F) {
    const out = [];
    try {
      const pln = T(new oc.gp_Pln(T(new oc.gp_Ax3(pnt(F.o), gdir(F.n), gdir(F.x)))));
      for (const p of picks) {
        const b = last.S.parts.find(x => x.id === p.part);
        if (!b) continue;
        const sc = T(new oc.BRepAlgoAPI_Section(p.kind === 'face' ? b.faces[p.index] : b.shape, pln, false));
        sc.Build(prog());
        if (!sc.IsDone()) continue;
        for (const e of subShapes(sc.Shape(), TA.TopAbs_EDGE)) {
          // (a flat cut of a curved wall may be straight without being called a line: one line then, not steps along it)
          const sh = edgeShapes(e, F), a = sh[0].a, z = sh[sh.length - 1].b, L = sh.length > 1 ? Math.hypot(z[0] - a[0], z[1] - a[1]) : 0;
          const off = q => Math.abs((q[0] - a[0]) * (z[1] - a[1]) - (q[1] - a[1]) * (z[0] - a[0])) / L;
          out.push(...(L > 1e-6 && sh.every(g => off(g.b) < 1e-6) ? [{ t: 'line', a, b: z }] : sh));
        }
      }
    } finally { flush(); }
    return out;
  }
  /* model edges flattened onto a sketch's plane, as sketch shapes (Use); one that is a single shape carries its
     edge's ref (src), so the sketch can follow the edge when the model changes */
  function projectEdges(picks, F) {
    const out = [];
    try {
      for (const p of picks) {
        const b = last.S.parts.find(x => x.id === p.part);
        if (!b) continue;
        const es = p.kind === 'edge' ? [edgesOf(b)[p.index]] : p.kind === 'face' ? subShapes(b.faces[p.index], TA.TopAbs_EDGE) : [];
        for (const e of es) {
          const sh = edgeShapes(e, F, true), slant = sh.length === 1 && edgeShapes(e, F).length !== 1;
          if (sh.length === 1) { edgesOf(b); const j = p.kind === 'edge' ? p.index : indexer(b.edges)(e); if (j >= 0) { const r = refOf(last.S, { part: b.id, kind: 'edge', index: j }); sh[0].src = Object.assign({ kind: 'edge', part: r.part, faces: r.faces, pt: r.pt }, slant ? { round: true } : {}); } }
          out.push(...sh);
        }
      }
    } finally { flush(); }
    return out;
  }
  /* the edges that run on smoothly from one of a part's edges, end to end along one face, it among them: a rim that is
     seen as one line may be many edges */
  function smoothRim(b, j0) {
    const es = edgesOf(b), ends = new Map();
    const endsOf = j => {
      if (!ends.has(j)) { const c = T(new oc.BRepAdaptor_Curve(es[j])), p = T(new oc.gp_Pnt()), v = T(new oc.gp_Vec()); ends.set(j, [[c.FirstParameter(), 1], [c.LastParameter(), -1]].map(([t, s]) => { c.D1(t, p, v); const d = xyz(v), l = Math.hypot(...d) || 1; return { p: xyz(p), d: d.map(x => x * s / l) }; })); }
      return ends.get(j);
    };
    // (the two ends in one place, and the way in along the one the way out along the other, within half a degree)
    const runsOn = (e, f) => Math.hypot(...v3.sub(e.p, f.p)) < 1e-5 && v3.dot(e.d, f.d) < -0.99996;
    const rim = [j0];
    for (const j of rim) for (const i of b.edgeFaces[j]) b.edgeFaces.forEach((fs, k) => { if (fs.includes(i) && !rim.includes(k) && endsOf(j).some(e => endsOf(k).some(f => runsOn(e, f)))) rim.push(k); });
    return rim;
  }
  /* where edges of the model go through a sketch's plane: points, each with its edge's ref so it can follow. An edge
     that is a piece of a smooth rim stands for the rim: of all the places that goes through the plane, the one nearest
     where it was clicked (the pick's point) */
  function piercePoints(picks, F) {
    const out = [];
    try {
      for (const p of picks) {
        const b = last.S.parts.find(x => x.id === p.part);
        if (!b || p.kind !== 'edge') continue;
        const es = edgesOf(b), rim = smoothRim(b, p.index), from = toPlane(F, p.point || midOf(b, p.index)), far = h => Math.hypot(h.c[0] - from[0], h.c[1] - from[1]);
        let hits = rim.flatMap(j => pierceOf(es[j], F).map(c => ({ j, c })));
        if (rim.length > 1 && hits.length) hits = [hits.reduce((x, y) => (far(y) < far(x) ? y : x))];
        for (const { j, c } of hits) { const r = refOf(last.S, { part: b.id, kind: 'edge', index: j }); out.push({ t: 'point', c, src: { kind: 'edge', part: r.part, faces: r.faces, pt: r.pt } }); }
      }
    } finally { flush(); }
    return out;
  }
  return { regen, frameOf: ref => { try { return planeFrame(last.S, ref); } finally { flush(); } }, stepKeys, has, snapshot, restore, lastRan: () => (lastTop ? lastTop.ran : 0), refs, sideOf, measure, exportStep, exportStl, project: projectEdges, section: sectionEdges, pierce: piercePoints, asmExport, asmMeasure, asmClash, drawingViews, drawLocate, state: () => last.S };
}
