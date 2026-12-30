import { EMBED, TEST_MODE } from '../../../shared/core/runtime.js';
import { cloud } from '../core/constants.js';
import { hooks } from '../core/hooks.js';
import { MIRROR_SUB } from '../core/mirror-coat.js';
import { frame, toLocal, toLocalDir } from '../core/mask.js';
import { lastTrace } from '../engines/trace.js';
import { coatFilmDoc } from '../ui/lens-drawing.js';
import { filmSpec, normFilm } from '../../../shared/core/film.js';
import { placeNow } from '../../../shared/core/bench-place.js';
import { keepHere } from '../../../shared/ui/pro.js';
import { autosaveNow } from './autosave.js';
import { coatPreset, qwot, withFilms } from '../../../shared/core/coatings.js';
import { coatFromFilm } from '../../../shared/core/coatdesign.js';
import { normCoat, project } from '../state/project.js';
import { benchNms, getEl } from '../state/elements.js';
import { glassKey, refIndex } from '../core/glass.js';
import { h } from '../../../shared/ui/dom.js';
import { changed, toast } from '../ui/actions.js';
import { checkpoint } from '../ui/tabs.js';
import { track } from '../../../shared/io/usage.js';
import { account, accountsOn, api, whenAccount } from '../../../shared/io/account.js';

/* ==========================================================================
   JEKfilm's coatings on a bench's faces
   A coating designed in JEKfilm is a .jekfilm, kept in the cloud as a bench of its own (tool 'jekfilm'). A cloud
   bench's faces offer the coatings in its folder (filmFolder: listed when the bench is linked to the cloud), and any
   face can take a .jekfilm file from this computer. Either way the face keeps a copy of the stack (core/coatdesign.js
   coatFromFilm), so the bench traces, shares and opens offline as before; a coating from the cloud also keeps where it
   came from and its version (coat.src: { id, v }). When the folder's coating has moved on (on opening, or when
   JEKfilm saves it in another tab), the bench offers to update its faces: never without asking, so a saved bench does
   not change its numbers by itself.
   ========================================================================== */
export const filmFolder = { benchId: null, ws: null, folder: null, list: [] };      // the bench's folder (workspace, folder id) and its coatings: [{ id, name, version }]
const JEKFILM_TAB = '/jek/tools/jekfilm.html';
let filmUpdateAsked = new Set();                             // 'id@version' already offered this visit
const filmFaces = new Map();                                 // a face this page sent to JEKfilm to design for: token → { elId, i, shape, label, put (its coating as last put on, benchText), on }
const filmHeads = new Map();                                 // a linked coating that is not in the bench's folder: id → { id, name, version }, as the cloud last had it
const filmLeft = new Map();                                  // the linked coatings taken off a face this visit, to choose again: id → { id, name, at (the bench) }
/* every coating on the bench's parts, with what holds it: [{ holder, coat }] (a lens's faces, a window's, a cube's…) */
export function benchCoats() {
  const out = [], seen = new Set();
  const walk = (o, depth) => {
    if (!o || typeof o !== 'object' || depth > 4 || seen.has(o)) return;
    seen.add(o);
    if (o.coat && typeof o.coat === 'object' && o.coat.mode) out.push({ holder: o, coat: o.coat });
    for (const [k, v] of Object.entries(o)) if (k !== 'coat' && v && typeof v === 'object') walk(v, depth + 1);
  };
  for (const el of project.elements) walk(el, 0);
  return out;
}
/* the coatings in the linked cloud bench's folder, listed (none for a bench not in the cloud) */
export async function loadFilmFolder(link) {
  link = link === undefined ? cloud : link;
  Object.assign(filmFolder, { benchId: link ? link.id : null, ws: null, folder: null, list: [] });
  if (!link || !accountsOn() || !account) { hooks.renderPanel(); lookLinked(); return filmFolder.list; }
  try {
    const meta = await api('/v1/benches/' + link.id);
    const out = await api('/v1/workspaces/' + meta.workspace_id + '/benches?tool=jekfilm&folder=' + encodeURIComponent(meta.folder_id || ''));
    if (filmFolder.benchId !== link.id) return filmFolder.list;
    Object.assign(filmFolder, { ws: meta.workspace_id, folder: meta.folder_id || null });
    filmFolder.list = (out.benches || []).filter(b => b.tool === 'jekfilm').map(b => ({ id: b.id, name: b.name, version: b.version || b.head_version || 1 }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) { /* offline, or no longer ours: the faces keep their copies */ }
  hooks.renderPanel();
  filmUpdates(); lookLinked();
  return filmFolder.list;
}
/* the cloud's version of a coating, as last heard: the folder's, or one looked up by itself */
export const filmHead = id => filmFolder.list.find(f => f.id === id) || filmHeads.get(id) || null;
/* the linked coatings that are not in the bench's folder (a bench not in the cloud has none), each asked of the cloud, once
   the bench now opening is on the page; and offered if they have moved on */
export async function lookLinked() {
  await new Promise(r => setTimeout(r, 0));
  if (!accountsOn() || !account) return;
  const ids = [...new Set(benchCoats().map(c => c.coat.src && c.coat.src.id).filter(id => id && !filmFolder.list.some(f => f.id === id)))].slice(0, 20);
  const got = await Promise.all(ids.map(id => api('/v1/benches/' + id).catch(() => null)));
  for (const b of got) if (b && b.tool === 'jekfilm') filmHeads.set(b.id, { id: b.id, name: b.name, version: b.version || 1 });
  if (got.some(Boolean)) { hooks.renderPanel(); filmUpdates(); }
}
/* the page looked at again: what was saved, or put back to an earlier version in Files, while it was away (a look a minute at most) */
let lookedAt = 0;
function lookAgainAtFilms() {
  if (document.visibilityState !== 'visible' || Date.now() - lookedAt < 60000 || !benchCoats().some(c => c.coat.src)) return;
  lookedAt = Date.now();
  if (cloud) loadFilmFolder(); else lookLinked();
}
/* the substrate a JEKfilm coating was designed on, by name and index at its design wavelength ({ glass } or { n }) */
export function filmSubOf(d, design) {
  const sub = d && d.spec && d.spec.sub;
  if (!sub || typeof sub !== 'object') return null;
  if (sub.glass) { const n = refIndex({ glass: String(sub.glass) }, design); return glassKey(String(sub.glass)) && isFinite(n) ? { name: String(sub.glass), n } : null; }
  return isFinite(+sub.n) && +sub.n >= 1 ? { name: '', n: +sub.n } : null;
}
/* a .jekfilm's content as a face's coating, its design substrate kept */
export function filmFaceCoat(d, src) {
  // (light leaving the denser side: its layers turned round, and the glass is what the light comes from)
  const s = filmSpec(normFilm(d)), turned = s.n0 > s.ns, c = coatFromFilm(d, src, turned), of = filmSubOf(d, c.design);
  const sub = turned ? { name: '', n: s.n0, from: s.ns } : of && s.n0 > 1 ? { ...of, from: s.n0 } : of;
  // and what it was designed to, for the part's coating specification (state/project.js normCoat keeps it)
  return normCoat({ ...c, ...(sub ? { sub } : {}), film: { spec: d.spec, make: d.make, tol: d.tol } });
}
/* a cloud coating as a face's coating: its stack fetched, linked to it */
export async function filmCoat(id) {
  const b = await api('/v1/benches/' + id);
  if (b.tool !== 'jekfilm') throw new Error('“' + b.name + '” is not a coating');
  const d = JSON.parse(b.content);
  return filmFaceCoat(Object.assign({}, d, { name: b.name }), { id: b.id, v: b.version });
}
/* a face takes a coating from the cloud (the list's ◆ entries): fetched, then put on, as one step of Undo */
export async function useFilmOn(holder, id) {
  try {
    const coat = await filmCoat(id);
    checkpoint(); holder.coat = coat; changed(true);
    track('designer', 'film-use');
    toast('“' + coat.label + '” is on this face: a copy, linked to the coating in the Coating designer');
  } catch (err) { toast(err.status === 401 ? 'Sign in to use the coatings in the cloud' : 'Could not fetch the coating: ' + err.message, true); hooks.renderPanel(); }
}
/* a .jekfilm's content onto a face: a copy, with no link; false if it is not a coating */
export function filmDocOn(holder, d, name) {
  if (!d || d.format !== 'jekfilm') return false;
  checkpoint(); holder.coat = filmFaceCoat(Object.assign({ name }, d)); changed(true);
  return true;
}
/* a .jekfilm file from this computer onto a face: a copy, with no link (done, if given, called once it is settled) */
export function filmFileOn(holder, done) {
  const input = h('input', { type: 'file', accept: '.coat,.jekfilm,application/json', hidden: '' }), end = () => { hooks.renderPanel(); if (done) done(); };
  document.body.append(input);
  input.addEventListener('change', () => {
    const f = input.files[0]; input.remove();
    if (!f) { end(); return; }
    const rd = new FileReader();
    rd.onload = () => {
      let d = null;
      try { d = JSON.parse(rd.result); } catch (err) { /* below */ }
      if (!filmDocOn(holder, d, f.name.replace(/\.(coat|jekfilm)$/i, ''))) { toast(f.name + ' is not a coating file (.coat)', true); end(); return; }
      track('import', 'film-face-file');
      toast('“' + holder.coat.label + '” is on this face, from the file');
      if (done) done();
    };
    rd.readAsText(f);
  });
  input.addEventListener('cancel', () => { input.remove(); end(); });
  input.click();
}
/* a linked coating opened in JEKfilm, in its tab: as the cloud has it, or (v) a copy of that version */
export function openFilm(id, v) {
  const w = window.open(JEKFILM_TAB + '#cloud=' + id + (v ? '@' + v : ''), 'jekfilm'); if (w) w.focus();
}
/* the faces whose coating's cloud version has moved on: [{ id, name, from, to, holders }] */
export function filmStale() {
  const out = new Map();
  for (const { holder, coat } of benchCoats()) {
    const f = coat.src && filmHead(coat.src.id);
    if (!f || !(f.version > coat.src.v)) continue;
    const e = out.get(f.id) || { id: f.id, name: f.name, from: coat.src.v, to: f.version, holders: [] };
    e.from = Math.min(e.from, coat.src.v); e.holders.push(holder); out.set(f.id, e);
  }
  return [...out.values()];
}
/* bring the faces up to the cloud's version of their coatings (one step of Undo) */
export async function updateFilms(stale) {
  let n = 0;
  const coats = await Promise.all(stale.map(s => filmCoat(s.id).catch(() => null)));
  checkpoint();
  stale.forEach((s, i) => { if (coats[i]) for (const holder of s.holders) { holder.coat = normCoat(coats[i]); n++; } });
  changed(true);
  toast(n ? 'Updated ' + n + (n === 1 ? ' face' : ' faces') + ' to the newest coating' + (stale.length === 1 ? '' : 's') : 'Could not fetch the newer coatings', !n);
  return n;
}
/* offered once a visit for each coating's version: update the faces, or keep the copies they have */
export function filmUpdates() {
  const stale = filmStale().filter(s => !filmUpdateAsked.has(s.id + '@' + s.to));
  if (!stale.length || TEST_MODE) return stale;
  for (const s of stale) filmUpdateAsked.add(s.id + '@' + s.to);
  let dlg = document.getElementById('filmUpdate');
  if (!dlg) { dlg = h('dialog', { class: 'rt-dialog', id: 'filmUpdate', 'aria-labelledby': 'filmUpdateTitle' }); document.body.append(dlg); }
  const close = () => dlg.close(), faces = n => n + (n === 1 ? ' face' : ' faces');
  dlg.replaceChildren(h('h2', { id: 'filmUpdateTitle' }, stale.length === 1 ? 'A newer coating' : 'Newer coatings'),
    h('p', null, 'These coatings were saved again in the Coating designer since they were put on this bench. The faces keep their copies until you update them.'),
    h('ul', null, ...stale.map(s => h('li', null, h('b', null, s.name), ': version ' + s.to + ' (this bench has version ' + s.from + ', on ' + faces(s.holders.length) + ')'))),
    h('div', { class: 'rt-actions' },
      h('button', { class: 'rt-btn', type: 'button', id: 'filmUpdateKeep', onclick: () => { close(); track('designer', 'film-keep'); } }, 'Keep these copies'),
      h('button', { class: 'rt-btn primary', type: 'button', id: 'filmUpdateGo', onclick: () => { close(); track('designer', 'film-update'); updateFilms(stale); } }, 'Update the faces')));
  dlg.showModal();
  return stale;
}
/* the materials either side of a face, in the order the light at angle 0 meets them (null for air): a lens's surface has
   the gap before it and the gap after, any other part air before its own material */
export function faceSides(el, holder) {
  const i = el.surfaces ? el.surfaces.indexOf(holder) : -1, solid = m => (m && m.glass !== 'AIR' ? m : null);
  if (i < 0) return [null, el.type === 'mirror' ? MIRROR_SUB : solid(el.material) || { glass: 'N-BK7' }];
  return [i > 0 ? solid(el.materials[i - 1]) : null, solid(el.materials[i])];
}
/* the angle a mirror meets the strongest light at, degrees (0 when none reaches it) */
export function mirrorMeets(el) {
  const f = frame(el), half = (el.length || 25.4) / 2 + 1e-6;
  let best = 0, deg = 0;
  const met = (x, y, dx, dy, w) => {
    const [lx, ly] = toLocal(f, x, y), [ux] = toLocalDir(f, dx, dy), l = Math.hypot(dx, dy);
    if (Math.abs(lx) > 0.05 || Math.abs(ly) > half || !(l > 0) || !(w > best)) return;
    best = w; deg = Math.acos(Math.min(1, Math.abs(ux) / l)) * 180 / Math.PI;
  };
  for (const b of lastTrace.beams || []) if (b.bench === el.bench && isFinite(b.dx) && isFinite(b.len)) met(b.x0 + b.dx * b.len, b.y0 + b.dy * b.len, b.dx, b.dy, b.w);
  if (!best) for (const r of lastTrace.rays || []) if (r.bench === el.bench) for (let k = 2; k + 1 < r.pts.length; k += 2) met(r.pts[k], r.pts[k + 1], r.pts[k] - r.pts[k - 2], r.pts[k + 1] - r.pts[k - 1], r.w);
  return +deg.toFixed(1);
}
/* what the Coating designer starts from for a face: what stands on it, with what it was designed to where the face keeps
   that; else an anti-reflection coating (a mirror: a reflector, at the angle it meets the light), between what is either side of the face */
export function filmSeed(el, holder, label) {
  const coat = holder.coat, stack = coat && coat.mode === 'stack', nm = benchNms().find(v => v >= 200 && v <= 20000) || 550;
  const design = stack && coat.design ? coat.design : +nm.toFixed(4), kept = stack ? coatFilmDoc(coat) : null, mirror = el.type === 'mirror';
  const [m0, m1] = faceSides(el, holder), one = m1 || m0 || { glass: 'N-BK7' }, n = m => +refIndex(m, design).toFixed(5), subOf = m => ({ glass: glassKey(m.glass) || m.glass, n: n(m) });
  // a cemented face from its first glass into its second; any other from the air into its glass, or as its coating was designed: out of it
  const out = !(m0 && m1) && kept && coat.turned, spec = m0 && m1 ? { sub: subOf(m1), n0: n(m0) } : out ? { sub: { n: 1 }, n0: n(one) } : { sub: subOf(one), n0: 1 };
  const deg = mirror && !kept ? mirrorMeets(el) : 0;
  const goal = kept ? kept.spec : { target: mirror ? 'hr' : 'ar', design, lo: Math.max(100, Math.round(design * 0.85)), hi: Math.round(design * 1.15), ...(deg ? { angles: 'band', theta0: deg, theta: deg } : {}) };
  // a face lists its layers from the thinner side, the designer from where the light comes
  const ns = spec.sub.n, mid = Math.sqrt(spec.n0 * ns);
  // (between two glasses, a quarter wave of the index half way between them, by ratio: the single layer that matches the two)
  const layers = stack ? coat.layers : m0 && m1 ? [{ n: +mid.toFixed(4), d: +qwot(mid, design).toFixed(3) }] : withFilms(coatPreset(mirror ? 'hr' : 'mgf2', design), design);
  return { format: 'jekfilm', version: 1, name: kept && kept.name ? kept.name : label + ' coating', ...(kept ? { make: kept.make, tol: kept.tol } : {}),
    spec: { ...goal, ...spec, design }, layers: spec.n0 > ns ? layers.slice().reverse() : layers };
}
/* a face as its shape alone, for one that has lost its token (faceOf) */
const faceFigure = s => JSON.stringify([s.R, s.k, s.A, s.odd, s.F, s.ph, s.semi, s.hole]);
/* JEKfilm opened to design a coating, in its tab: on its own (from = null), or for a face ({ el, holder, label }),
   starting from the face's glass, the bench's wavelength and the face's stack, and offering the bench's folder to save
   it in. Put on the face there (a copy), or saved to the cloud (linked to it), the coating comes back onto the face
   (wireFilmCoats hears it, by the face's token). The token is written on the face itself (forCoat), so it is found wherever
   the face goes: the part turned round, a surface put in before it, the bench closed and opened again. Nothing else of the bench changes. */
export function designInFilm(from) {
  track('designer', 'film-from-jekray');
  const el = from && from.el, holder = from && from.holder;
  let hash = 'new';
  if (el && holder) {
    const label = from.label || el.name, i = el.surfaces ? el.surfaces.indexOf(holder) : -1;
    const token = holder.forCoat || 'f' + Math.random().toString(36).slice(2, 10);
    holder.forCoat = token;
    filmFaces.set(token, { elId: el.id, i, shape: i >= 0 ? faceFigure(holder) : '', count: i >= 0 ? el.surfaces.length : 0, at: placeNow(), label, put: null, on: null });
    if (!TEST_MODE && !EMBED && keepHere()) autosaveNow();
    const pass = { seed: filmSeed(el, holder, label), face: token, label, ws: filmFolder.ws, folder: filmFolder.folder };
    hash = 'design=' + btoa(unescape(encodeURIComponent(JSON.stringify(pass)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  const w = window.open(JEKFILM_TAB + '#' + hash, 'jekfilm'); if (w) w.focus();
  return hash;
}
/* a face sent to JEKfilm, found by the token written on it: { el, holder }, or null. A copy of its part carries the token too,
   and the one it was asked for comes first. An Undo to before it was asked for has no token: then the face at its place, if it is that
   shape, and no other face of the part could be it the other way round */
export function faceOf(token) {
  const f = filmFaces.get(token), all = [];
  for (const el of project.elements) for (const holder of el.surfaces || [el]) if (holder.forCoat === token) all.push({ el, holder });
  if (all.length) return (f && all.find(q => q.el.id === f.elId)) || all[0];
  if (!f || f.at !== placeNow()) return null;
  const el = getEl(f.elId);
  if (!el) return null;
  if (f.i < 0) return { el, holder: el };
  const S = el.surfaces || [], s = S[f.i], turned = q => faceFigure({ ...q, R: q.R === null ? null : -q.R, A: (q.A || []).map(v => -v), odd: q.odd && q.odd.map(v => -v) });
  if (!s || S.length !== f.count || faceFigure(s) !== f.shape || S.some((q, k) => k !== f.i && turned(q) === f.shape)) return null;
  return { el, holder: s };
}
/* a face's name now (its part may have been turned round, or named anew, since) */
const faceLabel = q => q.el.name + (q.el.surfaces ? ', surface ' + (q.el.surfaces.indexOf(q.holder) + 1) : '');
const coatText = c => (c ? JSON.stringify([c.mode, c.design, c.layers]) : '');
/* the bench changed: the Coating designer told when a coating it put on is no longer on its face (an Undo, another chosen
   there, the part deleted), and when it is back */
let filmChan = null;
export function facesChanged() {
  if (!filmChan) return;
  for (const [token, f] of filmFaces) {
    if (!f.put) continue;
    const q = faceOf(token), on = !!q && coatText(q.holder.coat) === f.put;
    if (on !== f.on) { f.on = on; filmChan.postMessage({ face: token, on }); }
  }
}
/* the coating from JEKfilm onto its face */
function putThere(q, token, m) {
  const had = filmFaces.get(token); if (had) had.put = null;
  if (!filmDocOn(q.holder, m.coat, m.name)) return false;
  const label = faceLabel(q), f = had || { elId: q.el.id, i: -1, shape: '', count: 0, at: 0, label };
  q.holder.forCoat = token;
  filmFaces.set(token, { ...f, label, put: coatText(q.holder.coat), on: true });
  toast('“' + q.holder.coat.label + '” is on ' + label + ', from the Coating designer'); track('designer', 'film-use');
  return true;
}
/* the page's wiring: the folder listed with each cloud link, and JEKfilm's saves in another tab heard */
export function wireFilmCoats() {
  Object.assign(hooks, { cloudLinked: link => { if (!link || link.id !== filmFolder.benchId) loadFilmFolder(link); }, filmFolder: () => filmFolder.list, useFilmOn, filmFileOn, filmDocOn, openFilm, updateFilms, designInFilm, facesChanged, filmHead,
    filmLeft: () => [...filmLeft.values()].filter(f => f.at === placeNow()), filmOff: coat => { if (coat && coat.src) filmLeft.set(coat.src.id, { id: coat.src.id, name: coat.label || 'Coating', at: placeNow() }); } });
  // a cloud bench restored with the page: its folder listed once the account is known
  whenAccount(() => { if (cloud && filmFolder.benchId !== cloud.id) loadFilmFolder(); else if (!cloud) lookLinked(); });
  if (EMBED || typeof BroadcastChannel !== 'function') return;
  // JEKfilm says when it saves a coating: a coating of this folder moves on, and the faces linked to it are offered it
  const ch = filmChan = new BroadcastChannel('jek-film'), answered = new Set();
  document.addEventListener('visibilitychange', lookAgainAtFilms);
  ch.addEventListener('message', e => {
    const m = e.data || {};
    if (m.took) { answered.add(m.took); return; }
    if (m.put && !m.coat) { if (m.ok) answered.add(m.put); return; }
    // the coating as it stands there, for a face here (its Put it on the face): a copy, and an answer, unless it has given up
    // waiting. The page that sent the face answers at once; another with that bench open (it was closed and opened again) gives it time to first,
    // and a page that knows the face but no longer has it says so last
    if (m.put && m.coat) {
      const mine = filmFaces.has(m.face), wait = mine && faceOf(m.face) ? 0 : mine ? 900 : 300 + 300 * Math.random();
      const go = () => {
        if (!(Date.now() < m.by) || answered.has(m.put)) return;
        const q = faceOf(m.face);
        if (!q && !mine) return;
        ch.postMessage({ put: m.put, ok: !!q && putThere(q, m.face, m) });
      };
      if (wait) setTimeout(go, wait); else go();
      return;
    }
    if (!m.id || !(m.version > 0)) return;
    // the coating designed for a face here: on that face now
    if (m.face && faceOf(m.face)) {
      const go = () => {
        const q = faceOf(m.face);
        if (!q || answered.has(m.face + '@' + m.version)) return;
        ch.postMessage({ took: m.face + '@' + m.version });
        filmFaces.delete(m.face); delete q.holder.forCoat; useFilmOn(q.holder, m.id);
        if (cloud && m.ws === filmFolder.ws && (m.folder || null) === filmFolder.folder) loadFilmFolder();
      };
      if (filmFaces.has(m.face)) go(); else setTimeout(go, 300 + 300 * Math.random());
      return;
    }
    const known = filmHead(m.id);
    if (known) { Object.assign(known, { version: m.version, name: m.name || known.name }); filmUpdates(); }
    else if (cloud && m.ws && m.ws === filmFolder.ws && (m.folder || null) === filmFolder.folder) loadFilmFolder();
  });
}
