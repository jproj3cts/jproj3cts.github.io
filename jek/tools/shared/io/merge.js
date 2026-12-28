import { BENCH_NORMS, PART_NORMS, PART_WORDS, PART_ZEROS } from '../core/part-words.js';

/* ---------- Comparing and merging benches ----------
   A saved bench is a few bench-wide settings and some lists keyed by id: elements, fibres, the
   tabs (benches), the parts it carries (library), the mates holding parts together. Two versions are compared item by item and
   field by field; three (a common base and the two sides that grew from it) merge the git way:
   a change on one side goes in, the same change on both goes in once, and a different change
   to the same field (or one side changing what the other removed) is a conflict to be chosen.
   Nothing here knows the physics: the merged bench is for the person to look at before keeping. */

/* the lists keyed by id, and the settings compared whole; the rest (format, version, saved,
   the name, and how it is looked at: LOOKS) is left to the bench the merge lands in */
const KEYED = ['elements', 'fibres', 'benches', 'library', 'mates'];
const SETTINGS = ['snap', 'maxBounces', 'minPower', 'ghosts', 'light', 'cavityLock', 'notes', 'measures', 'mods'];
/* A JEKfilm coating (format 'jekfilm') is its design settings (spec) and its layers, from the outside in, which have no
   ids: compared, each setting by its name and each layer by its place; merged, the settings one by one and the layer
   stack whole (two sides' layers put together by place would make a stack neither designed). */
const FILM_SETTINGS = ['target', 'sub', 'n0', 'lo', 'hi', 'design', 'angles', 'theta0', 'theta', 'pol', 'R', 'edge', 'passBelow'];
export const FILM_SETTING_NAMES = { target: 'target', sub: 'substrate', n0: 'incident medium n', lo: 'band from (nm)', hi: 'band to (nm)', design: 'reference λ₀ (nm)',
  angles: 'angles', theta0: 'angles from (°)', theta: 'angles to (°)', pol: 'polarisation', R: 'reflectance wanted (%)', edge: 'edge (nm)', passBelow: 'passes below the edge', layers: 'the layers' };
/* a layer's, in the words of the designer's table, and their units */
const FILM_LAYER_WORDS = { d: ['thickness', 'nm'], n: ['index n', ''], mat: ['film', ''], metal: ['metal', ''] };
const isFilm = p => !!p && p.format === 'jekfilm';
/* a coating's settings as top-level keys, and its layers keyed by place, for comparing */
function filmFlat(p, keyedLayers) {
  const out = {}, s = (p && p.spec) || {};
  for (const k of FILM_SETTINGS) if (s[k] !== undefined) out[k] = copy(s[k]);
  const L = Array.isArray(p && p.layers) ? p.layers : [];
  if (keyedLayers) out.layers = L.map((x, i) => Object.assign({ id: String(i + 1) }, copy(x)));
  else out.layers = copy(L);
  return out;
}
function filmBack(flat, into) {
  const out = copy(into) || {};
  out.spec = Object.assign({}, out.spec || {});
  for (const k of FILM_SETTINGS) { if (flat[k] === undefined) delete out.spec[k]; else out.spec[k] = copy(flat[k]); }
  out.layers = copy(flat.layers) || [];
  return out;
}
const same = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
const copy = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const listOf = (p, k) => Array.isArray(p && p[k]) ? p[k].filter(e => e && typeof e === 'object' && typeof e.id === 'string') : [];
const mapOf = (p, k) => new Map(listOf(p, k).map(e => [e.id, e]));
/* ---------- what is a change ----------
   Files leave out what is at its default, and a newer app writes settings an older one did not have, so a setting on one
   side and not on the other is compared at what the app takes it to be when it is left out: from the table made of
   JEKray's own parts (core/part-words.js), by the part's type. What the table does not know, and what is inside a setting,
   is the same when one side has none and the other has nothing in it (0, off, no text, an empty list). Where 0 and none
   differ (a mirror's transmittance: all that is not reflected), the table says so.
   How the bench is looked at (its views, the tab on show, its labels and colours of the drawing, how a beam is drawn) and an
   app's own notes on a part (named: its name was typed) are not changes a person made: they are not listed, and a merge
   leaves them the target's (a part's notes follow the side that wrote them). */
const NOT_A_CHANGE = new Set(['view', 'named', 'spun', 'beamView', 'beamScale', 'emitView', 'vectorFocus', 'v3d', 'view3d', 'cam']);
const isNone = v => v === undefined || v === null || v === 0 || v === false || v === '' || (Array.isArray(v) ? !v.length : typeof v === 'object' && Object.values(v).every(isNone));
const plainObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
function alike(a, b) {
  if (isNone(a) && isNone(b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => alike(x, b[i]));
  if (plainObj(a) && plainObj(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => alike(a[k], b[k]));
  return same(a, b);
}
const partKind = e => (e && PART_NORMS[e.type + ':' + e.kind] ? e.type + ':' + e.kind : e && e.type);
/* are these the same setting (key) of an item (e: either side's)? */
function sameField(e, key, a, b) {
  const kind = partKind(e), D = PART_NORMS[kind] || {};
  if (Object.hasOwn(D, key)) { if (a === undefined) a = D[key]; if (b === undefined) b = D[key]; }
  else if ((PART_ZEROS[kind] || []).includes(key) && (a === 0) !== (b === 0)) return false;
  return alike(a, b);
}
const sameSetting = (key, a, b) => alike(a === undefined ? BENCH_NORMS[key] : a, b === undefined ? BENCH_NORMS[key] : b);
/* a setting as its panel names it, and its unit: ['Width', 'mm']. One the table does not know, by the file's word for it */
export const plainWord = key => key.split('.').map(k => k.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()).join(', ');
export function fieldWords(e, key) {
  for (const k of [partKind(e), e && e.type, e && e.type ? '*' : null]) { const w = k && PART_WORDS[k] && PART_WORDS[k][key]; if (w) return w.split('|'); }
  return null;
}
/* what an item is called, for a person */
export function itemLabel(kind, e) {
  if (!e) return '';
  if (kind === 'elements') return (e.name || e.type || 'element') + (e.type && e.name && e.name.toLowerCase() !== e.type.toLowerCase() ? ' (' + e.type + ')' : '');
  if (kind === 'fibres') return (e.wire ? 'wire ' : 'fibre ') + (Array.isArray(e.a) ? e.a[0] : '?') + ' to ' + (Array.isArray(e.b) ? e.b[0] : '?');
  if (kind === 'benches') return 'tab “' + (e.name || e.id) + '”';
  if (kind === 'library') return 'part “' + (e.name || e.id) + '”';
  if (kind === 'mates') return (e.type || 'mate') + ' ' + (e.a && e.a.el || '?') + ' to ' + (e.b && e.b.el || '?');
  if (kind === 'layers') return e.id;
  return e.id;
}
export const KIND_WORD = { elements: 'element', fibres: 'fibre', benches: 'tab', library: 'part', mates: 'mate', layers: 'layer', settings: 'setting' };
/* a value as a person reads it */
export function showValue(v) {
  if (v === undefined || v === null) return 'none';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(+v.toPrecision(5));
  if (typeof v === 'string') return v.length > 40 ? '“' + v.slice(0, 37) + '…”' : '“' + v + '”';
  if (typeof v === 'boolean') return v ? 'on' : 'off';
  const s = JSON.stringify(v);
  return s.length > 48 ? s.slice(0, 45) + '…' : s;
}
/* two values that differ, as [from, to] in words: long ones from where they differ, so that the two do not read the same */
export function showChange(from, to, unit) {
  const long = v => (typeof v === 'string' ? v : v && typeof v === 'object' ? JSON.stringify(v) : null), a = long(from), b = long(to);
  if (a !== null && b !== null && Math.max(a.length, b.length) > 40) {
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    const at = i > 24 ? i - 12 : 0, cut = s => (at ? '…' : '') + s.slice(at, at + 40) + (s.length > at + 40 ? '…' : '');
    return [a, b].map(s => (typeof from === 'string' ? '“' + cut(s) + '”' : cut(s)));
  }
  const say = v => showValue(v) + (unit && typeof v === 'number' ? (/^[°%×]/.test(unit) ? '' : ' ') + unit : '');
  return [typeof from === 'number' && typeof to === 'number' ? showValue(from) : say(from), say(to)];      // (25.4 to 30 mm)
}
/* the settings of two items that differ: [{ key, from, to, label?, unit? }], label the panel's name for it where it is
   known; one holding several (a film's index and thickness) by each of them */
function fieldDiff(a, b) {
  const out = [], e = b || a;
  const put = (key, from, to) => { const w = fieldWords(e, key); out.push(Object.assign({ key, from: copy(from), to: copy(to) }, w ? { label: w[0], unit: w[1] || '' } : {})); };
  const inside = (key, x, y) => { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (!alike(x[k], y[k])) { if (plainObj(x[k]) && plainObj(y[k])) inside(key + '.' + k, x[k], y[k]); else put(key + '.' + k, x[k], y[k]); } };
  for (const key of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) {
    if (key === 'id' || NOT_A_CHANGE.has(key) || sameField(e, key, a[key], b[key])) continue;
    if (plainObj(a[key]) && plainObj(b[key])) inside(key, a[key], b[key]); else put(key, a[key], b[key]);
  }
  return out;
}
/* ---------- compare ----------
   from a to b: for each keyed list, the items added, removed and changed (with their fields);
   and the settings that differ. `count` is the number of changes in all: each setting listed is one, and each item
   added or removed. */
/* A bench of one tab may leave its tab out, of the file and of its parts (JEKray's normProject takes it to be the first):
   beside one that says it, it is said for both, and is no change */
function tabbed(...all) {
  if (!all.some(p => p && Array.isArray(p.elements) && Array.isArray(p.benches) && p.benches.length)) return all;
  return all.map(p => {
    if (!p || !Array.isArray(p.elements)) return p;
    const own = Array.isArray(p.benches) && p.benches.length ? p.benches : null, benches = own || [{ id: 'b1', name: 'Bench 1' }];
    return Object.assign({}, p, { benches, elements: p.elements.map(e => (e && typeof e === 'object' && e.bench === undefined ? Object.assign({}, e, { bench: benches[0].id }) : e)) });
  });
}
export function diffProject(a, b) {
  if (isFilm(a) || isFilm(b)) {
    // a coating: its settings by name, its layers by place
    const d = diffWith(filmFlat(a, true), filmFlat(b, true), ['layers'], FILM_SETTINGS);
    for (const s of d.settings) s.key = FILM_SETTING_NAMES[s.key] || s.key;
    for (const i of d.items) for (const f of i.fields || []) { const w = FILM_LAYER_WORDS[f.key.split('.')[0]]; if (w) { f.label = w[0]; f.unit = w[1]; } }
    return d;
  }
  return diffWith(...tabbed(a, b), KEYED, SETTINGS);
}
function diffWith(a, b, KEYED, SETTINGS) {
  const out = { items: [], settings: [], count: 0 };
  for (const kind of KEYED) {
    const A = mapOf(a, kind), B = mapOf(b, kind);
    for (const [id, e] of A) {
      if (!B.has(id)) out.items.push({ kind, id, change: 'removed', label: itemLabel(kind, e), item: copy(e) });
      else { const f = fieldDiff(e, B.get(id)); if (f.length) out.items.push({ kind, id, change: 'changed', label: itemLabel(kind, B.get(id)), fields: f }); }
    }
    for (const [id, e] of B) if (!A.has(id)) out.items.push({ kind, id, change: 'added', label: itemLabel(kind, e), item: copy(e) });
  }
  for (const key of SETTINGS) if (!sameSetting(key, a && a[key], b && b[key])) out.settings.push({ key, from: copy(a && a[key]), to: copy(b && b[key]) });
  out.count = out.items.reduce((n, i) => n + (i.fields ? i.fields.length : 1), 0) + out.settings.length;
  return out;
}
/* ---------- merge ----------
   base is where both sides started; the result keeps `target`'s order, name and anything
   neither side touched, takes each side's own changes, and lists the conflicts:
     {kind, id, label, key?, base, target, source, choice}   choice: 'target' | 'source' | null
   A conflict without a key is about the item as a whole (one side removed it, the other
   changed it; or both added an item of that id, differently). `taken` counts what went in from
   each side. Call resolve() with the choices made to get the bench. */
export function merge3(base, target, source) {
  if (isFilm(target) || isFilm(source)) {
    // a coating: its settings one by one and its layers whole, then put back as a coating (target's name and the rest)
    const m = mergeWith(filmFlat(base), filmFlat(target), filmFlat(source), [], FILM_SETTINGS.concat(['layers']));
    for (const c of m.conflicts) c.label = FILM_SETTING_NAMES[c.key] || c.key;
    return Object.assign(m, { film: copy(target) });
  }
  return mergeWith(...tabbed(base, target, source), KEYED, SETTINGS);
}
function mergeWith(base, target, source, KEYED, SETTINGS) {
  const conflicts = [], taken = { target: 0, source: 0, both: 0 };
  const result = copy(target) || {};
  for (const kind of KEYED) {
    const B = mapOf(base, kind), T = mapOf(target, kind), S = mapOf(source, kind);
    const outList = [], seen = new Set();
    const push = e => { if (e && !seen.has(e.id)) { seen.add(e.id); outList.push(e); } };
    // in target's order first, then what the source added
    const ids = [...listOf(target, kind).map(e => e.id), ...listOf(source, kind).map(e => e.id).filter(id => !T.has(id))];
    for (const id of ids) {
      const b = B.get(id), t = T.get(id), s = S.get(id);
      if (!b) {
        // new on one side, or on both
        if (t && s) { if (!fieldDiff(t, s).length) { push(copy(t)); taken.both++; } else conflicts.push({ kind, id, label: itemLabel(kind, t), key: null, base: null, target: copy(t), source: copy(s), choice: null }); }
        else if (t) { push(copy(t)); taken.target++; }
        else if (s) { push(copy(s)); taken.source++; }
        continue;
      }
      if (!t && !s) continue;                                       // gone on both
      if (!t || !s) {
        // removed on one side: fine unless the other changed it
        const kept = t || s, side = t ? 'target' : 'source';
        if (!fieldDiff(b, kept).length) { taken[side === 'target' ? 'source' : 'target']++; continue; }
        conflicts.push({ kind, id, label: itemLabel(kind, kept), key: null, base: copy(b), target: copy(t), source: copy(s), choice: null });
        continue;
      }
      // in all three: field by field
      const merged = copy(t);
      let fromT = false, fromS = false;
      for (const key of new Set([...Object.keys(b), ...Object.keys(t), ...Object.keys(s)])) {
        if (key === 'id') continue;
        if (NOT_A_CHANGE.has(key)) {                                                       // (goes in without a word, unless the target has its own)
          if (same(b[key], t[key]) && !same(b[key], s[key])) { if (s[key] === undefined) delete merged[key]; else merged[key] = copy(s[key]); }
          continue;
        }
        const eq = (x, y) => sameField(t, key, x, y), tChanged = !eq(b[key], t[key]), sChanged = !eq(b[key], s[key]);
        if (!sChanged) { if (tChanged) fromT = true; continue; }                    // target's, or nobody's
        if (!tChanged || eq(t[key], s[key])) { if (s[key] === undefined) delete merged[key]; else merged[key] = copy(s[key]); if (tChanged) fromT = true; else fromS = true; continue; }
        conflicts.push({ kind, id, label: itemLabel(kind, t), key, words: fieldWords(t, key), base: copy(b[key]), target: copy(t[key]), source: copy(s[key]), choice: null });
      }
      if (fromT && fromS) taken.both++; else if (fromT) taken.target++; else if (fromS) taken.source++;
      push(merged);
    }
    result[kind] = outList;
  }
  for (const key of SETTINGS) {
    const b = base && base[key], t = target && target[key], s = source && source[key];
    const tChanged = !sameSetting(key, b, t), sChanged = !sameSetting(key, b, s);
    if (!sChanged) continue;
    if (!tChanged || sameSetting(key, t, s)) { if (s === undefined) delete result[key]; else result[key] = copy(s); taken.source++; continue; }
    conflicts.push({ kind: 'settings', id: key, label: key, key, base: copy(b), target: copy(t), source: copy(s), choice: null });
  }
  return { result, conflicts, taken };
}
/* the merged bench with each conflict settled: a choice of 'target' or 'source' on every one */
export function resolve(merge) {
  const out = copy(merge.result);
  for (const c of merge.conflicts) {
    const side = c.choice === 'source' ? 'source' : 'target';
    const v = c[side];
    if (c.kind === 'settings') { if (v === undefined) delete out[c.key]; else out[c.key] = copy(v); continue; }
    const list = out[c.kind] || (out[c.kind] = []);
    const at = list.findIndex(e => e.id === c.id);
    if (c.key) { if (at >= 0) { if (v === undefined) delete list[at][c.key]; else list[at][c.key] = copy(v); } continue; }
    // the whole item: the chosen side's, or none
    if (v) { if (at >= 0) list[at] = copy(v); else list.push(copy(v)); }
    else if (at >= 0) list.splice(at, 1);
  }
  return merge.film ? filmBack(out, merge.film) : out;
}
