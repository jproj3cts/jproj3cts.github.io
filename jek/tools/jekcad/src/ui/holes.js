import { edgeConnector, faceConnector } from '../core/assembly.js';
import { newFeature } from '../core/doc.js';
import { sketchId } from '../core/sketch.js';
import { toPlane, toWorld } from '../engines/kernel.js';
import { kernelAsk } from '../page/kernel.js';
import { h } from '../../../shared/ui/dom.js';
import { app, regenSoon, toast, toastOff } from './app.js';
import { overlayPick, setTool, startSketch } from './sketcher.js';
import { okDialog, openFeature, refFor, showDialog } from './dialog.js';
import { V, pickAt, project } from './view3d.js';

/* ==========================================================================
   Where a Hole goes: a click on a flat face puts a hole there. Its places are the points of a sketch on that face, an
   ordinary one, made here and kept with the panel until OK puts both in the list (E.made: the sketch in hand, E.madeAt:
   its place in the list, or -1 for a new one; E.frame: its plane). A sketch from the list is copied the same way as soon
   as a click changes it, so Cancel leaves it as it was.
   ========================================================================== */
const HOLE_SNAP_PX = 11, HOLE_HIT_PX = 9, HOLE_TWICE_MS = 500;
const hdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/* what a new Hole starts as: the last Hole in the list, but for where it goes and what it cuts */
const HOLE_LIKE = ['kind', 'size', 'fit', 'threadDepth', 'dia', 'end', 'depth', 'tip', 'cbDia', 'cbDepth', 'csDia', 'csAngle'];
export function holeAsLast(f, at) {
  const g = app.doc.features.slice(0, at).reverse().find(x => x.type === 'hole');
  if (g) for (const k of HOLE_LIKE) f[k] = g[k];
}
export const holeSketch = E => E.made || app.doc.features.find(x => x.id === E.f.sketch && x.type === 'sketch') || null;
const sketchPoints = sk => (sk ? sk.ents.filter(e => e.t === 'point' && !e.k) : []);
export const holePoints = E => sketchPoints(holeSketch(E));
const holeFrame = E => (E.made && E.frame) || (app.result && app.result.frames[E.f.sketch]) || null;
const meshPicked = p => { const o = V.parts.get(p.part); return o && o.userData.p; };
/* the places on a flat face a hole is likely wanted at: the centres of its round edges, and its middle (of the box round
   it, along its longest straight edge) */
const HOLE_SPOTS = new WeakMap();
function likelySpots(M, i) {
  let by = HOLE_SPOTS.get(M); if (!by) HOLE_SPOTS.set(M, by = new Map());
  if (by.has(i)) return by.get(i);
  const out = [], C = faceConnector(M, i), js = [];
  (M.edgeFaces || []).forEach((fs, j) => { if (fs.includes(i)) js.push(j); });
  for (const j of js) if (M.edgeKinds[j] === 'circle') { const c = edgeConnector(M, j); if (c && c.round && !out.some(x => Math.hypot(...x.o.map((v, k) => v - c.o[k])) < 1e-3)) out.push({ o: c.o, words: 'the centre of the round edge' }); }
  if (C && js.length) {
    const s = M.seg, at = k => [s[k], s[k + 1], s[k + 2]];
    let d = C.x, long = 0;
    for (const j of js) if (M.edgeKinds[j] === 'line') { const k = 6 * M.edgeGroups[2 * j], e = k + 6 * M.edgeGroups[2 * j + 1] - 3, v = at(e).map((x, n) => x - s[k + n]), L = Math.hypot(...v); if (L > long * 1.0001) { long = L; d = v.map(x => x / L); } }
    const w = [C.z[1] * d[2] - C.z[2] * d[1], C.z[2] * d[0] - C.z[0] * d[2], C.z[0] * d[1] - C.z[1] * d[0]], lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (const j of js) for (let k = 6 * M.edgeGroups[2 * j], e = k + 6 * M.edgeGroups[2 * j + 1]; k < e; k += 3) { const q = at(k).map((x, n) => x - C.o[n]); [d, w].forEach((a, n) => { const t = hdot(q, a); lo[n] = Math.min(lo[n], t); hi[n] = Math.max(hi[n], t); }); }
    const o = C.o.map((x, n) => x + d[n] * (lo[0] + hi[0]) / 2 + w[n] * (lo[1] + hi[1]) / 2);
    // (a round face's is its edge's centre, but for the straight steps the edge is drawn in)
    const size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1]);
    if (!out.some(x => Math.hypot(...x.o.map((v, k) => v - o[k])) < 0.005 * size)) out.push({ o, words: 'the middle of the face as it is now' });
  }
  by.set(i, out);
  return out;
}
/* a pick of a face with where the hole would go: the place under the pointer, or a likely one close by (snap: its name) */
function holeSpot(p, sx, sy) {
  const M = meshPicked(p);
  if (!M || M.faceKinds[p.index] !== 'plane') return p;
  let best = null, bd = HOLE_SNAP_PX;
  for (const s of likelySpots(M, p.index)) { const q = project(s.o), d = Math.hypot(q[0] - sx, q[1] - sy); if (d < bd) { bd = d; best = s; } }
  return Object.assign({}, p, best ? { at: best.o, snap: best.words } : { at: p.point });
}
/* the point of the Hole's own sketch under the pointer */
function holeAt(E, sx, sy) {
  const F = holeFrame(E); let best = null, bd = HOLE_HIT_PX;
  if (F) for (const e of holePoints(E)) { const q = project(toWorld(F, e.c)), d = Math.hypot(q[0] - sx, q[1] - sy); if (d < bd) { bd = d; best = e; } }
  return best;
}
/* what a click would do for a Hole: a point taken off, a sketch with points chosen, or a face drilled */
export function holePick(sx, sy) {
  const E = app.editing, e = holeAt(E, sx, sy);
  if (e) return { kind: 'holeAt', ent: e.id };
  const o = E.made ? null : overlayPick(sx, sy, 'sketch') || overlayPick(sx, sy, 'regions'), other = o && o.sketch !== E.f.sketch ? o : null;
  if (other && sketchPoints(app.doc.features.find(x => x.id === other.sketch)).length) return other;
  const p = pickAt(sx, sy, 'face');
  return p ? holeSpot(p, sx, sy) : other;
}
/* the clicks, one after the other: each may have to ask the kernel */
export function holeClick(p) {
  const E = app.editing;
  E.turn = (E.turn || Promise.resolve()).then(() => (app.editing === E ? holePlaced(E, p) : null)).catch(err => toast('That place: ' + err.message, true));
  return E.turn;
}
const HOLE_OTHER = 'That is another face. The Hole panel asks what to do.';
const holeAgain = () => { toastOff(HOLE_OTHER); showDialog(); regenSoon(40); };
/* the sketch in hand to be changed: a copy of the one in the list */
function holeOwn(E) {
  if (E.made) return;
  E.madeAt = app.doc.features.findIndex(x => x.id === E.f.sketch); E.frame = holeFrame(E); E.made = JSON.parse(JSON.stringify(app.doc.features[E.madeAt]));
  const by = app.doc.features.filter(g => g.type === 'hole' && g.id !== E.f.id && g.sketch === E.made.id);
  if (by.length) toast(E.made.name + ' is also the sketch of ' + by.map(g => g.name).join(' and ') + ', so what you change here changes there too.');
}
const holePoint = (F, at) => ({ id: sketchId('p'), t: 'point', c: toPlane(F, at).map(v => +v.toFixed(3) + 0) });
const holePointAt = (F, at) => ({ id: sketchId('p'), t: 'point', c: toPlane(F, at).map(v => +v.toFixed(6) + 0) });
export function holeBegin(E, ref, F, p) {
  E.made = newFeature(app.doc, 'sketch', { plane: ref, ents: [(p.snap ? holePointAt : holePoint)(F, p.at)] });
  Object.assign(E, { madeAt: -1, frame: F, other: null, autoSk: false, put: performance.now() });
  E.f.sketch = E.made.id;
  holeAgain();
}
/* the plane of a face picked, or null (and said) if it has none */
async function holeFace(E, p) {
  const r = await refFor(p), F = r && await kernelAsk('frame', { ref: r });
  if (!F) toast('A hole goes into a flat face, and this one is not flat.', true);
  return F && app.editing === E ? { r, F } : null;
}
async function holePlaced(E, p) {
  let e = p.kind === 'holeAt' ? holePoints(E).find(x => x.id === p.ent) : null;
  const M = p.kind === 'face' && meshPicked(p), F = holeFrame(E);
  if (p.kind === 'holeAt' && !e) return;
  if (p.kind === 'face') {
    if (!M || M.faceKinds[p.index] !== 'plane') { toast('A hole goes into a flat face, and this one is not flat.', true); return; }
    const q = project(p.at); e = holeAt(E, q[0], q[1]);
  }
  if (e) {
    // (the second click of a double-click is not for the hole the first one made)
    if (performance.now() - (E.put || -1e9) < HOLE_TWICE_MS) return;
    holeOwn(E);
    const S = E.made, off = x => x.r.some(r => r.e === e.id);
    S.ents = S.ents.filter(x => x.id !== e.id); S.cons = S.cons.filter(x => !off(x)); S.dims = S.dims.filter(x => !off(x));
    if (E.madeAt < 0 && !holePoints(E).length) { E.made = null; E.frame = null; E.f.sketch = null; }
    E.other = null; holeAgain();
    return;
  }
  const C = faceConnector(M, p.index), here = F && Math.abs(hdot(F.n, C.z)) > 1 - 1e-6 && Math.abs(hdot(p.at.map((v, i) => v - F.o[i]), F.n)) < 1e-3;
  if (here) { holeOwn(E); E.made.ents.push((p.snap ? holePointAt : holePoint)(F, p.at)); E.put = performance.now(); E.other = null; E.autoSk = false; holeAgain(); return; }
  // (a sketch has one plane, so one Hole has one: what is meant is asked, and nothing placed is lost. The sketch a new Hole
  // took of itself gives way to the face clicked)
  if (holePoints(E).length && !E.autoSk) { E.other = p; showDialog(); toast(HOLE_OTHER); return; }
  const f = await holeFace(E, p);
  if (f) holeBegin(E, f.r, f.F, p);
}
/* Hole pressed with a face chosen: a hole where it was clicked, unless the sketch it starts on lies in that face */
export async function holeOnChosen(E, p) {
  const M = meshPicked(p), C = M && M.faceKinds[p.index] === 'plane' && faceConnector(M, p.index), F = holeFrame(E);
  if (!C || (F && Math.abs(hdot(F.n, C.z)) > 1 - 1e-6 && Math.abs(hdot(C.o.map((v, i) => v - F.o[i]), F.n)) < 1e-3)) return;
  const q = p.point && project(p.point), mid = likelySpots(M, p.index).find(s => /middle/.test(s.words)) || likelySpots(M, p.index)[0];
  if (!q && !mid) return;
  const f = await holeFace(E, p);
  if (f && !E.made) holeBegin(E, f.r, f.F, q ? holeSpot(p, q[0], q[1]) : { at: mid.o, snap: mid.words });
}
/* ---------- the panel's words ---------- */
export const holeAsk = E => (holePoints(E).length ? '' : 'Click the face where the hole goes');
export function holeRows(E) {
  const n = holePoints(E).length, btn = (id, words, fn) => h('button', { type: 'button', class: 'rt-btn', id, onclick: fn }, words);
  if (E.other) return h('div', { class: 'cad-ask', id: 'holeOther' }, h('p', null, 'That is another face. One Hole drills from one face.'),
    btn('holeMove', 'Start again on that face', () => holeMoved(E)), btn('holeAlso', 'OK, then a new Hole there', () => holeAlso(E)), btn('holeKeep', 'Never mind', () => { E.other = null; holeAgain(); }));
  // (as tall with no hole yet as with one, so that the settings under it do not move as the first is placed)
  const place = btn('holeSizes', n > 1 ? 'Set their exact places…' : 'Set its exact place…', () => { E.then = () => holeSizes(E.f.sketch); okDialog(); });
  if (!n) { place.disabled = true; place.title = 'Once a hole is placed'; }
  return h('div', { class: 'cad-ask cad-holeask', id: 'holeHelp' }, h('p', null, n ? 'Click the face again for another hole. Click a hole’s point to take it off.' : 'Or choose a sketch that has points: each point is a hole.'),
    h('p', null, 'If the part changes size, a hole stays where it is. Its exact place, set from the edges, holds it to them.'), place);
}
async function holeMoved(E) { const p = E.other, f = await holeFace(E, p); if (f) holeBegin(E, f.r, f.F, p); }
async function holeAlso(E) {
  const p = E.other, f = await holeFace(E, p);
  if (!f) return;
  E.then = () => { openFeature('hole'); if (app.editing) holeBegin(app.editing, f.r, f.F, p); };
  okDialog();
}
/* the points given sizes: the hole made as it is, and its sketch opened with Dimension in hand */
async function holeSizes(id) {
  const i = app.doc.features.findIndex(x => x.id === id);
  if (i < 0 || !await startSketch(app.doc.features[i], i, false)) return;
  setTool('dim');
  toast('Click the point, then an edge of the part, then where the size goes, and type it. Do the same for the other way. Then Finish.');
}
/* ---------- over the view: the points placed, and where a click would put the next ---------- */
export function holeOverlay(c) {
  const E = app.editing, F = holeFrame(E), hov = app.hover, on = E.field && E.field.kind === 'sketch';
  const ring = (q, r, col) => { c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.arc(q[0], q[1], r, 0, 7); c.stroke(); c.strokeStyle = col; c.lineWidth = 2; c.stroke(); };
  c.setLineDash([]);
  if (F) for (const e of holePoints(E)) {
    const q = project(toWorld(F, e.c)), off = on && hov && hov.kind === 'holeAt' && hov.ent === e.id;
    ring(q, 6, off ? '#d04040' : '#e0892e');
    if (off) { c.beginPath(); for (const s of [1, -1]) { c.moveTo(q[0] - 3, q[1] - 3 * s); c.lineTo(q[0] + 3, q[1] + 3 * s); } c.stroke(); holeSay(c, q, 'Click: take it off'); }
    else { c.fillStyle = '#e0892e'; c.beginPath(); c.arc(q[0], q[1], 2, 0, 7); c.fill(); }
  }
  if (on && hov && hov.kind === 'face' && hov.at) { const q = project(hov.at); ring(q, 5, '#e0892e'); if (hov.snap) holeSay(c, q, hov.snap[0].toUpperCase() + hov.snap.slice(1)); }
}
function holeSay(c, q, words) {
  c.font = '12px system-ui, sans-serif'; c.textAlign = 'start'; c.textBaseline = 'middle';
  const w = c.measureText(words).width;
  c.fillStyle = 'rgba(28,31,36,0.88)'; c.fillRect(q[0] + 12, q[1] - 24, w + 10, 18);
  c.fillStyle = '#fff'; c.fillText(words, q[0] + 17, q[1] - 14.5);
}
