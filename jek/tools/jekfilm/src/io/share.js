import { EMBED, TEST_MODE } from '../../../shared/core/runtime.js';
import { designPro } from '../../../shared/ui/pro.js';
import { goal, track } from '../../../shared/io/usage.js';
import { account, accountsOn, api } from '../../../shared/io/account.js';
import { shareLinksInto, shareWords, sharesOpen } from '../../../shared/io/share-links.js';
import { h } from '../../../shared/ui/dom.js';
import { stayNote } from '../../../shared/ui/stay-note.js';
import { FILM_FORMAT, filmText, normFilm } from '../../../shared/core/film.js';
import { film } from '../ui/designer.js';
import { toast } from '../ui/bar.js';
import { filmSignIn } from './film-account.js';
import { filmAutosave, openFilmData } from './files.js';

/* ==========================================================================
   A coating shared as a link, as JEKray and JEKion share benches: the coating deflated and written after #p= ('f', or
   'g' plain where the browser cannot compress), or, with an account, kept by the API as a short link, /f/ and ten
   capitals on the site (jek-api src/links.js, the same store as the other apps' links with JEKfilm's own letters; the
   site's 404 page forwards /f/<id> here as #s=<id>, and the other apps send JEKfilm's links here). Making a short link
   needs an account (a free one keeps three at once, JEKrayPro any number); anyone opens one, and the coating opened is a copy, linked to nothing.
   ========================================================================== */
const fb64u = bytes => { let t = ''; for (let i = 0; i < bytes.length; i += 0x8000) t += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const funb64u = t => { const s2 = atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4)); const u = new Uint8Array(s2.length); for (let i = 0; i < s2.length; i++) u[i] = s2.charCodeAt(i); return u; };
async function fstream(bytes, T) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(T)).arrayBuffer()); }
/* the part after #p=: "f" then deflated JSON, or "g" then plain JSON */
export async function filmShareHash(f) {
  const json = new TextEncoder().encode(filmText(f || film));
  if (typeof CompressionStream !== 'undefined') { try { return 'f' + fb64u(await fstream(json, new CompressionStream('deflate-raw'))); } catch (err) { /* plain below */ } }
  return 'g' + fb64u(json);
}
const OTHER_LINKS = { z: 'jekray', j: 'jekray', q: 'jekray', i: 'jekion', k: 'jekion', c: 'jekcad', d: 'jekcad' };
export async function readFilmHash(hash) {
  const kind = hash[0], body = hash.slice(1);
  if (OTHER_LINKS[kind]) { const nm = { jekion: 'JEKion', jekray: 'JEKray', jekcad: 'JEKcad' }[OTHER_LINKS[kind]]; throw new Error('that is a ' + nm + (nm === 'JEKcad' ? ' Part Studio' : ' bench') + ': open the link in ' + nm); }
  if (kind !== 'f' && kind !== 'g') throw new Error('the link is not one of the Coating designer’s');
  let bytes;
  try { bytes = funb64u(body); } catch (err) { throw new Error('the link is damaged (it may have been cut short)'); }
  if (kind === 'f') {
    if (typeof DecompressionStream === 'undefined') throw new Error('this browser cannot read compressed links; ask for the .coat file instead');
    try { bytes = await fstream(bytes, new DecompressionStream('deflate-raw')); } catch (err) { throw new Error('the link is damaged (it may have been cut short)'); }
  }
  let d;
  try { d = JSON.parse(new TextDecoder().decode(bytes)); } catch (err) { throw new Error('the link does not hold a coating'); }
  if (!d || d.format !== FILM_FORMAT) throw new Error('the link does not hold a coating');
  return normFilm(d);
}
export const filmShortUrl = id => location.origin + '/f/' + id;
const FILM_MADE = new Map();
async function filmShortLink() {
  const text = await filmShareHash();
  if (FILM_MADE.has(text)) return FILM_MADE.get(text);
  const r = await api('/v1/links', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: film.name || 'Untitled coating', data: text }) });
  FILM_MADE.set(text, r.id);
  return r.id;
}
/* the Share window: a link on show (made: { url, id }), or with an account none yet, the links there are and Make a link
   (opening it makes none); why: words above, on a link deleted */
function filmShareWindow(made, why) {
  let dlg = document.getElementById('filmShare');
  if (!dlg) { dlg = h('dialog', { class: 'rt-dialog', id: 'filmShare', 'aria-labelledby': 'filmShareTitle' }); document.body.append(dlg); }
  const box = made && h('input', { type: 'text', id: 'filmShareUrl', readonly: '', value: made.url, 'aria-label': 'The link', class: 'film-shareurl' }), links = h('div', { id: 'filmShareLinks' });
  const act = made ? h('button', { class: 'rt-btn primary', type: 'button', id: 'filmShareCopy', onclick: () => { box.select(); navigator.clipboard.writeText(made.url).then(() => { act.textContent = 'Copied'; }, () => {}); } }, 'Copy link')
    : h('button', { class: 'rt-btn primary', type: 'button', id: 'filmShareMake', onclick: () => { act.disabled = true; shareFilm().catch(filmShareFailed).finally(() => { act.disabled = false; }); } }, 'Make a link');
  dlg.replaceChildren(h('h2', { id: 'filmShareTitle' }, 'Share this coating'), box || '',
    h('p', { class: 'rt-subsmall' }, !made ? (why || '') + shareWords('this coating') : made.id ? 'Anyone with the link opens this coating as it is now, as a copy of their own. The link is kept with your account until you delete it below, or under Shared links in JEKsuite.'
      : made.url.length.toLocaleString() + ' characters. Anyone with the link opens this coating as it is now; it travels in the link itself.'),
    links, h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => dlg.close() }, 'Close'), act));
  if (!made || made.id) shareLinksInto(links, { url: filmShortUrl, current: made && made.id, note: 'The links from the other JEK apps are among them; each opens in its own app.',
    gone: id => { for (const [k, v] of FILM_MADE) if (v === id) FILM_MADE.delete(k); if (made && id === made.id) filmShareWindow(null, 'You deleted this link, and it no longer opens. '); } });
  if (!dlg.open) dlg.showModal();
  if (box) box.select(); else act.focus();
  return act;
}
const filmShareFailed = err => toast('Could not make a link: ' + err.message, true);
const openShare = () => (sharesOpen() ? filmShareWindow(null) : shareFilm());
/* Make a link: a short link with an account (a free one keeps a few, JEKrayPro any number), the coating in the link itself without accounts */
export async function shareFilm() {
  const short = accountsOn();
  if (short && !account) { filmSignIn('export', 'share a link'); return null; }
  if (short && !designPro('share a link')) return null;
  const id = short ? await filmShortLink() : null, url = short ? filmShortUrl(id) : location.origin + location.pathname + '#p=' + await filmShareHash();
  const copy = filmShareWindow({ url, id });
  goal('share'); track('share', 'film-link');
  try { await navigator.clipboard.writeText(url); copy.textContent = 'Copied'; } catch (err) { /* the button copies */ }
  return url;
}
/* one that does not open, said until it is put away: what is on the page is one's own last coating, not the one shared */
function deadLink(err) {
  stayNote('link', 'That link could not be opened: ' + String(err.message).replace(/\.$/, '') + '. What is here is yours, \u201c' + film.name + '\u201d, and not the coating that was shared.');
  return false;
}
/* a link opened (#p=… or a short one): its coating here, a copy linked to nothing (Undo brings the last one back) */
export async function openFilmHash(hash) {
  try {
    const d = await readFilmHash(hash);
    if (!openFilmData(d)) return false;
    filmAutosave();
    if (!EMBED) toast('Opened the shared coating. Undo brings yours back.');
    track('import', 'film-link');
    return true;
  } catch (err) { return deadLink(err); }
}
export async function openFilmShort(id) {
  let r;
  try { r = await api('/v1/links/' + encodeURIComponent(id)); } catch (err) { return deadLink(err); }
  const other = OTHER_LINKS[String(r.data || '')[0]];
  if (other) { location.replace('/jek/tools/' + other + '.html#s=' + encodeURIComponent(id)); return false; }
  return openFilmHash(r.data);
}
export function wireShare() {
  // the bar's Share (top right, as in the other apps; hidden on a narrow screen) and File › Share a link…
  for (const id of ['btnShare', 'btnShareMenu']) {
    const b = document.getElementById(id);
    b.addEventListener('click', () => { Promise.resolve(openShare()).catch(filmShareFailed); });
    if (TEST_MODE) b.dataset.test = '1';
  }
}
