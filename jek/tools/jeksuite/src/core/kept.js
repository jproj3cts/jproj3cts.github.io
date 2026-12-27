/* ==========================================================================
   What the apps keep in this browser, read and never written: each app has one autosave, its bench as it was last on the
   page, with the cloud bench it is a copy of, if any (shared/io/earlier.js: cloudOf, cloudLink, keptAt). Work that is a
   copy of none is in this browser alone; a copy with changes the cloud has not had is said on its card.
   ========================================================================== */
/* each app's autosave, and the store an older one kept its cloud link in (test/node/kept.test.mjs checks them against
   the apps' sources) */
export const KEPT_KEYS = {
  jekray: ['jek-raytracer-session-v1', 'jek-cloud-link'], jekoptic: ['jek-raytracer-session-v1-optic', 'jek-cloud-link-optic'],
  jekrf: ['jek-raytracer-session-v1-rf', 'jek-cloud-link-rf'], jekrfd: ['jek-raytracer-session-v1-rfd', 'jek-cloud-link-rfd'],
  jekfilm: ['jek-film-v1', 'jek-film-cloud-link'], jekion: ['jek-ion-session-v1', 'jek-ion-cloud-link'], jekcad: ['jek-cad-session-v1', 'jek-cad-cloud-link'],
};
/* is there anything on it: an empty bench is not work */
const THINGS = ['elements', 'fibres', 'electrodes', 'ions', 'detectors', 'layers', 'features'];
const some = d => THINGS.some(k => Array.isArray(d[k]) && d[k].length > 0);
function keptOf(app, text, old) {
  let d; try { d = JSON.parse(text); } catch (err) { return null; }
  if (!d || typeof d !== 'object') return null;
  // (one from before the autosave said what it is a copy of: the link kept beside it, if it is of the same name)
  let link = d.cloudLink || null;
  if (!d.keptBy && d.cloudOf === undefined) try { const o = JSON.parse(old); if (o && o.id && o.name === d.name) link = o; } catch (err) { /* none */ }
  const id = d.cloudOf || (link && link.id) || null;
  if (!id && ![d, ...(Array.isArray(d.benches) ? d.benches : []), ...(Array.isArray(d.tabs) ? d.tabs : [])].some(x => x && some(x))) return null;
  return { app, name: String(d.name || '').trim() || 'Untitled', at: +d.keptAt || Date.parse(d.saved) || 0, id, waiting: !!(link && link.dirty) };
}
/* a cloud bench with changes not sent has a copy of its own, under its id (shared/io/earlier.js UNSENT_MARK) */
const UNSENT = ':unsent:';
/* get(key): the browser's store, keys: what is in it. The newest first: { app, name, at, id (the cloud bench it is a copy of, or null), waiting } */
const readBefore = new Map();
export function keptHere(get, keys = []) {
  const out = [];
  for (const [app, [key, linkKey]] of Object.entries(KEPT_KEYS)) {
    const text = get(key) || '';
    const old = get(linkKey) || '', was = readBefore.get(key);
    // (read again only when it has changed: a bench can be megabytes)
    const k = !text ? null : was && was.text === text && was.old === old ? was.k : keptOf(app, text, old);
    readBefore.set(key, { text, old, k });
    if (k) out.push(Object.assign({}, k));
    for (const own of keys.filter(x => x.startsWith(key + UNSENT))) {
      const w = keptOf(app, get(own), ''), same = w && w.id && out.find(o => o.app === app && o.id === w.id);
      if (same) same.waiting = same.waiting || w.waiting; else if (w && w.waiting) out.push(w);
    }
  }
  return out.sort((a, b) => b.at - a.at);
}
/* the earlier versions each app keeps beside its autosave (shared/io/earlier.js: snaps), for the ones that have any, as
   { app, n, name (the last one's), at }. Theirs to open: File › Earlier versions there */
export const EARLIER_KEYS = { jekray: 'jek-raytracer-snapshots', jekoptic: 'jek-raytracer-snapshots-optic', jekrf: 'jek-raytracer-snapshots-rf', jekrfd: 'jek-raytracer-snapshots-rfd',
  jekfilm: 'jek-film-snapshots', jekion: 'jek-ion-snapshots', jekcad: 'jek-cad-snapshots' };
const earlierRead = new Map();
export function earlierHere(get) {
  const out = [];
  for (const [app, key] of Object.entries(EARLIER_KEYS)) {
    const text = get(key) || '', was = earlierRead.get(key);
    let e = was && was.text === text ? was.e : null;
    if (text && !(was && was.text === text)) try {
      const L = JSON.parse(text).filter(s => s && typeof s.json === 'string');
      if (L.length) e = { app, n: L.length, name: String(L[0].name || '').trim() || 'Untitled', at: +L[0].t || 0 };
    } catch (err) { /* unreadable: none */ }
    earlierRead.set(key, { text, e });
    if (e) out.push(Object.assign({}, e));
  }
  return out.sort((a, b) => b.at - a.at);
}
