import { ELEC } from '../engines/elec.js';
import { benchPlays, pauseBench, playBench } from '../ui/drives.js';
import { PAGE_QUERY } from '../core/constants.js';
import { project, selectOne, selectedId } from '../state/project.js';
import { getEl } from '../state/elements.js';
import { linkKey, slimBench } from '../state/slim.js';
import { traceScene } from '../engines/trace.js';
import { requestRender } from '../ui/render.js';
import { allSweeps, benchToSave } from '../ui/sweeps.js';
import { V3D } from '../ui/view3d.js';
import { holdScroll, mainPanel, pinBoxes, pinOk, pins, renderPanel, setPins, viewState, vs } from '../ui/panel.js';
import { h } from '../../../shared/ui/dom.js';
import { saveFile, toast } from '../ui/actions.js';
import { asideBack, asideDrop, benchAside } from '../ui/tabs.js';
import { openProjectData } from './open.js';
import { account, accountsOn, api } from '../../../shared/io/account.js';
import { shareLinksInto, shareWords, sharesOpen } from '../../../shared/io/share-links.js';
import { shareSignIn, sharedCopyPrompt } from './nudges.js';
import { cloudOn, copyPlaces, newCloudBench, proWhy } from './cloud.js';
import { designPro, designWhy } from '../../../shared/ui/pro.js';
import { goal, track } from '../../../shared/io/usage.js';
import { hooks } from '../core/hooks.js';
import { EMBED, LOCKED } from '../../../shared/core/runtime.js';

/* ---------- Sharing a bench as a link ----------
   The project, less everything that is its default, compressed. A share link needs an account: the
   compressed bench is kept with it and the link is short, /s/ and ten capitals (a free account keeps
   three at once, JEKrayPro any number: jek-api src/links.js); anyone opens it. Links made
   before, which carried the bench itself after #p=, and the QR codes' /R/ ones, still open. Either way
   it opens through the same door as a pasted project, so a damaged link gets the same report. A build
   without accounts (the tests) still makes the long kind. */
const SHARE_LONG = 2000;                 // characters past which some apps cut a link
/* The panels as they are: the element shown, those pinned (in order), each one's tab and plot
   choices and where each panel and the page are scrolled. A link carries them, so whoever
   opens it sees what was being looked at and can press Play straight away. */
const plainVal = x => typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean';
export function uiState() {
  const views = {}, ids = new Set([selectedId, ...pins].filter(Boolean));
  for (const id of ids) if (viewState.has(id)) {
    const v = {};
    for (const [k, x] of Object.entries(viewState.get(id))) if (plainVal(x)) v[k] = x;
    views[id] = v;
  }
  const scroll = { main: Math.round(mainPanel.scrollTop), page: Math.round(window.scrollY || 0) };
  for (const [id, box] of pinBoxes) scroll[id] = Math.round(box._hold != null ? box._hold : box.scrollTop);
  // in the 3D view: the link opens in it, from where the camera is
  const r1 = a => a.map(v => Math.round(v * 10) / 10), c = V3D.active() && V3D.api.camera(), v3d = c ? { cam: { p: r1(c.p), t: r1(c.t) } } : null;
  return Object.assign({ sel: selectedId, pins: pins.slice(), views, scroll }, v3d ? { v3d } : {});
}
export function applyUi(ui) {
  if (!ui || typeof ui !== 'object') return;
  for (const [id, v] of Object.entries(ui.views || {})) {
    const el = getEl(id);
    if (el && v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (plainVal(x)) vs(el)[k] = x;
  }
  setPins((Array.isArray(ui.pins) ? ui.pins : []).filter(id => typeof id === 'string' && pinOk(id)));
  if (typeof ui.sel === 'string' && getEl(ui.sel) && !LOCKED) selectOne(ui.sel);      // (a locked embed has no panel, and nothing to take hold of)
  traceScene();
  renderPanel(); requestRender();
  if (ui.v3d && typeof ui.v3d === 'object') {
    const C = ui.v3d.cam, ok = a => Array.isArray(a) && a.length === 3 && a.every(x => typeof x === 'number' && isFinite(x));
    V3D.open(C && ok(C.p) && ok(C.t) ? { p: C.p, t: C.t } : null);
  }
  const sc = ui.scroll && typeof ui.scroll === 'object' ? ui.scroll : {};
  requestAnimationFrame(() => {
    if (sc.main > 0) holdScroll(mainPanel, sc.main);
    for (const [id, box] of pinBoxes) if (sc[id] > 0) holdScroll(box, sc[id]);
    if (sc.page > 0) window.scrollTo(0, sc.page);
  });
}
/* the bench less what is its default (state/slim.js), and its panels as they are */
export function shareData() {
  const out = slimBench(benchToSave());
  const ui = uiState();
  // only what is set: nothing selected, pinned, scrolled or in 3D leaves it out
  const U = {};
  if (ui.sel) U.sel = ui.sel;
  if (ui.pins.length) U.pins = ui.pins;
  if (Object.keys(ui.views).length) U.views = ui.views;
  const sc = Object.fromEntries(Object.entries(ui.scroll).filter(([, v]) => v > 0));
  if (Object.keys(sc).length) U.scroll = sc;
  if (ui.v3d) U.v3d = ui.v3d;
  if (Object.keys(U).length) out.ui = U;
  return out;
}
export const b64u = bytes => { let t = ''; for (let i = 0; i < bytes.length; i += 0x8000) t += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const unb64u = t => { const s2 = atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4)); const u = new Uint8Array(s2.length); for (let i = 0; i < s2.length; i++) u[i] = s2.charCodeAt(i); return u; };
async function streamBytes(bytes, T) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(T)).arrayBuffer()); }
/* the part after #p=: "z" then deflated JSON, or "j" then plain JSON where the browser cannot compress */
export async function shareHash(data) {
  const json = new TextEncoder().encode(JSON.stringify(data || shareData()));
  if (typeof CompressionStream !== 'undefined') {
    try { return 'z' + b64u(await streamBytes(json, new CompressionStream('deflate-raw'))); } catch (err) { /* plain below */ }
  }
  return 'j' + b64u(json);
}
export async function readShareHash(h) {
  const kind = h[0], body = h.slice(1);
  let bytes;
  try { bytes = kind === 'q' ? unb32(body) : unb64u(body); } catch (err) { throw new Error('the link is damaged (it may have been cut short)'); }
  if (kind === 'z' || kind === 'q') {
    if (typeof DecompressionStream === 'undefined') throw new Error('this browser cannot read compressed links; ask for the .jekray file instead');
    try { bytes = await streamBytes(bytes, new DecompressionStream('deflate-raw')); } catch (err) { throw new Error('the link is damaged (it may have been cut short)'); }
  } else if (kind !== 'j') throw new Error('that is not a JEKray link');
  try { return JSON.parse(new TextDecoder().decode(bytes)); } catch (err) { throw new Error('the link is damaged (it may have been cut short)'); }
}
export const shareBase = () => location.origin + location.pathname + PAGE_QUERY;      // (JEKrf's, a designer's: its own page)
/* A link for a QR code, as small as it can be: the bench without its notes, its parts renumbered
   0, 1, 2... (not where a cavity's lock setting is keyed by them), deflated, and written in base
   32 capitals after /R/ on the site, all of it in the QR code's alphanumeric mode (5.5 bits a
   character, against 8 for a byte). The site's 404 page forwards /R/... to the tool as #p=q... */
function shareDataCompact() {
  const d = shareData();
  delete d.notes;
  if (!d.cavityLock) {
    const map = new Map(), taken = new Set(d.elements.map(e => e.id));
    let k = 0;
    const next = () => { let t; do t = (k++).toString(36); while (taken.has(t)); return t; };
    for (const e of d.elements) map.set(e.id, next());
    const m = id => map.has(id) ? map.get(id) : id;
    for (const e of d.elements) { e.id = m(e.id); if (e.splitFrom) e.splitFrom = m(e.splitFrom); }
    for (const F of d.fibres || []) { F.a = [m(F.a[0]), F.a[1]]; F.b = [m(F.b[0]), F.b[1]]; delete F.id; }
    if (d.ui) {
      if (d.ui.sel) d.ui.sel = m(d.ui.sel);
      if (d.ui.pins) d.ui.pins = d.ui.pins.map(m);
      if (d.ui.views) d.ui.views = Object.fromEntries(Object.entries(d.ui.views).map(([id, v]) => [m(id), v]));
    }
  }
  return d;
}
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32 = bytes => { let out = '', acc = 0, bits = 0; for (const b of bytes) { acc = (acc << 8) | b; bits += 8; while (bits >= 5) { out += B32[(acc >>> (bits - 5)) & 31]; bits -= 5; } acc &= (1 << bits) - 1; } if (bits) out += B32[(acc << (5 - bits)) & 31]; return out; };
const unb32 = t => { const out = []; let acc = 0, bits = 0; for (const ch of t.toUpperCase()) { const v = B32.indexOf(ch); if (v < 0) throw new Error('bad'); acc = (acc << 5) | v; bits += 5; if (bits >= 8) { out.push((acc >>> (bits - 8)) & 255); bits -= 8; } acc &= (1 << bits) - 1; } return new Uint8Array(out); };
/* a short link to the bench as it is now: its id, made once for the same bench in this visit (linkKey: another view of
   it, or another part selected, gives the link there is) */
const MADE = new Map();
export async function shortLink(data = shareData()) {
  const key = linkKey(data), text = await shareHash(data);
  if (MADE.has(key)) return MADE.get(key);
  let r;
  try { r = await api('/v1/links', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: project.name || 'Untitled bench', data: text }) }); }
  catch (err) { if (err.code === 'free_links_used' && hooks.tasterOut('share a link')) err.shown = true; throw err; }   // a free account's links all in use: the card says so
  MADE.set(key, r.id);
  hooks.tasterRefresh();                             // a free account's links left, as the badge shows them
  return r.id;
}
export const shortUrl = id => location.origin + '/s/' + id;
/* the QR link: [url, alphanumeric?]: capitals throughout where the site's address allows it. With accounts,
   a short link (JEKrayPro's), /S/ and its id in capitals */
export async function qrLink() {
  if (accountsOn()) {
    // a free account's share links make a QR code too (io/tasters.js)
    if (designWhy('make a QR code of the bench') && !(hooks.tasterLeft('share a link') > 0 || MADE.size)) throw new Error(designWhy('make a QR code of the bench'));
    const id = await shortLink(), host = location.origin.toUpperCase(); track('share', 'qr');
    return /^[0-9A-Z $%*+\-.\/:]+$/.test(host) ? [host + '/S/' + id, true] : [shortUrl(id), false];
  }
  const json = new TextEncoder().encode(JSON.stringify(shareDataCompact()));
  const host = location.origin.toUpperCase();
  if (typeof CompressionStream !== 'undefined' && /^[0-9A-Z $%*+\-.\/:]+$/.test(host)) {
    try { return [host + '/R/' + b32(await streamBytes(json, new CompressionStream('deflate-raw'))), true]; } catch (err) { /* the long way below */ }
  }
  return [shareBase() + '#p=' + await shareHash(shareDataCompact()), false];
}
/* Share: the links there are, and the button that makes one (US-100: opening it makes none); signed out, the sign-in */
function shareWindow() {
  if (!sharesOpen()) return shareLink();
  shareLive(false, shareWords('this bench'));
  linksList(null);
  document.getElementById('shareDialog').showModal(); document.getElementById('shareMake').focus();
}
async function shareLink() {
  const short = accountsOn(), made = MADE.size;
  if (short && account === null) { shareSignIn(); return; }
  if (short && !designPro('share a link')) return;
  const id = short ? await shortLink() : null, hash = short ? '#s=' + id : '#p=' + await shareHash(), url = short ? shortUrl(id) : shareBase() + hash;
  showShare(url, hash, id, short && MADE.size === made);
  goal('share');
  try { await navigator.clipboard.writeText(url); document.getElementById('shareCopy').textContent = 'Copied'; }
  catch (err) { /* the button still says Copy link */ }
}
/* the dialog on a link: a short one's id, and whether it was made before; without one, the bench is in the link. listed: one
   chosen from the list, by its name there, which may be of a bench since changed, or of another */
export function showShare(url, hash, id, before, listed) {
  const dlg = document.getElementById('shareDialog'), box = document.getElementById('shareUrl'), note = document.getElementById('shareNote');
  shareLive(true);
  box.value = url;
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const embed = () => { document.getElementById('shareEmbed').value = '<iframe src="' + esc(shareBase() + (document.getElementById('shareLocked').checked ? '?embed=locked' : '?embed') + hash) + '" width="800" height="500" style="border:0;max-width:100%" loading="lazy" title="' + esc('JEKray: ' + (listed || project.name || 'bench')) + '"></iframe>'; document.getElementById('shareEmbedCopy').textContent = 'Copy embed code'; };
  document.getElementById('shareLocked').onchange = embed; embed();
  document.getElementById('shareCopy').textContent = 'Copy link';
  if (listed) { note.textContent = 'The link to ' + listed + '. Anyone with it opens the bench as it was when the link was made.'; document.getElementById('shareMake').hidden = false; linksList(id); }
  else if (id) { note.textContent = (before ? 'This is the link you made before, as the bench has not changed since. Anyone with it opens this bench, on the view and the part you had then' : 'Anyone with the link opens this bench as it is now, with the same panels open and pinned, on the same tabs and scrolled to the same place') + ', and its sweeps ready to play. A copy of it is kept with your account until you delete the link below.'; linksList(id); }
  else note.textContent = url.length.toLocaleString() + ' characters. ' + (url.length > SHARE_LONG
    ? 'That is long: some chat and email apps cut links this size. If it arrives cut short, send the .jekray file (Save .jekray) instead.'
    : 'Anyone with the link opens this bench as it is now, with the same panels open and pinned, on the same tabs and scrolled to the same place, and its sweeps ready to play; nothing is uploaded, the bench travels in the link itself.');
  if (!dlg.open) dlg.showModal();
  box.focus(); box.select();
}
/* a link on show: its address, its embed code and their Copy; none (not made yet, or deleted): why, and Make a link */
function shareLive(on, why) {
  for (const id of ['shareUrl', 'shareCopy', 'shareEmbedPart', 'shareEmbedCopy']) document.getElementById(id).hidden = !on;
  document.getElementById('shareMake').hidden = on || !accountsOn();
  if (on) return;
  document.getElementById('shareUrl').value = ''; document.getElementById('shareEmbed').value = '';
  document.getElementById('shareNote').textContent = why;
}
/* the links there are, in the window; the one on show deleted, its address goes too */
const linksList = current => shareLinksInto(document.getElementById('shareLinks'), { url: shortUrl, current, note: 'Each opens the bench as it was when the link was made.',
  more: l => h('button', { type: 'button', class: 'rt-link', 'aria-label': 'Embed code of the link ' + l.id, title: 'The code that shows this bench in a web page', onclick: () => showShare(shortUrl(l.id), '#s=' + l.id, l.id, true, l.name) }, 'Embed code'),
  gone: async id => {
    for (const [k, v] of MADE) if (v === id) MADE.delete(k);
    await hooks.tasterRefresh();
    if (id === current) shareLive(false, 'You deleted this link, and it no longer opens. ' + shareWords('this bench'));
    else if (!current) shareLive(false, shareWords('this bench'));
  } });
/* a short link opened: its bench fetched, for anyone, and opened as a long one is */
export async function openShortLink(id) {
  let r;
  try { r = await api('/v1/links/' + encodeURIComponent(id)); }
  catch (err) { toast('Could not open that link: ' + err.message, true); return; }
  // another app's link (JEKsuite's My links gives every link on /s/): opened in that app
  const other = { i: 'jekion', k: 'jekion', f: 'jekfilm', g: 'jekfilm', c: 'jekcad', d: 'jekcad' }[String(r.data || '')[0]];
  if (other) { location.replace('/jek/tools/' + other + '.html#s=' + encodeURIComponent(id)); return; }
  return openShareHash(r.data);
}
/* a link opened: its bench replaces this one, which the bar over it brings back */
export async function openShareHash(h) {
  try {
    const data = await readShareHash(h);
    const had = project && project.elements.length && !EMBED;
    const mine = had ? benchAside() : null;
    try { openProjectData(data, 'the shared bench'); } catch (err) { asideDrop(); throw err; }
    if (!EMBED) sharedBar(mine);
  } catch (err) { toast('Could not open that link: ' + err.message + '.', true); }
}
/* ?embed: the bench alone, filling the frame, with a way to open it in the full tool and to
   play its sweeps. Nothing is kept in this browser. */
export function embedMode() {
  document.body.classList.add('rt-embed');
  if (LOCKED) document.body.classList.add('rt-locked');
  const full = location.pathname + location.hash, play = playButton();
  document.getElementById('stage').append(h('div', { class: 'rt-embedbar' }, play,
    h('a', { href: full, target: '_blank', rel: 'noopener' }, 'Open in JEKray \u2197')));
}
/* Play and Pause for all the bench's sweeps, out of sight while it has none: in the embed's bar and a shared bench's */
function playButton(cls = '') {
  const going = benchPlays;
  const b = h('button', { class: cls, type: 'button', title: 'Play or pause what moves on this bench', onclick: () => { if (going()) pauseBench(); else playBench(); show(); } });
  const show = () => { b.hidden = !allSweeps().length && !ELEC.driveAll().length; b.textContent = going() ? '\u275a\u275a Pause' : '\u25b6 Play'; };
  show();
  const t = setInterval(() => { if (b.isConnected) show(); else clearInterval(t); }, 400);
  return b;
}
/* A shared bench opened, over nothing of the user's own (someone new, sent a link): what it is, Play for what moves, a copy
   of it; or over the user's own: keep it (and change it as they like), save a copy, or go
   straight back to their work. Their work is among the versions kept in this browser either way. */
function sharedBar(mine) {
  const old = document.getElementById('sharedBar');
  if (old) old.remove();
  const shut = () => { bar.remove(); asideDrop(); }, bar = h('div', { class: 'rt-sharedbar', id: 'sharedBar', role: 'status' },
    h('span', null, h('b', null, 'A shared bench.'), mine ? ' Change it as you like; your own work is kept.' : ' Change it as you like: the one you were sent stays as it is.'), playButton('rt-btn'),
    mine ? h('button', { class: 'rt-btn', type: 'button', onclick: () => { bar.remove(); asideBack(mine); toast('Back to your work'); } }, 'Back to my work') : null,
    h('button', { class: 'rt-btn', type: 'button', onclick: () => { shut(); saveSharedCopy(); } }, 'Save a copy'),
    h('button', { class: 'rt-btn primary', type: 'button', onclick: shut }, mine ? 'Keep this bench' : 'Close'));
  document.getElementById('stage').append(bar);
}
/* Save a copy: with a plan, a new cloud bench of theirs (their own workspace first, else a team they can save in);
   without one, the prompt (an account, or the file); with no accounts here, the file */
function saveSharedCopy() {
  if (!accountsOn()) { saveFile(); return; }
  track('prompt', 'shared.copy');
  if (cloudOn() && !proWhy()) {
    if (copyPlaces('').length) { track('prompt', 'shared.cloud'); newCloudBench(); return; }
  }
  sharedCopyPrompt();
}

/* the page's wiring for this module: done once, from boot.js, after every module is loaded */
export function wireShare() {
  {
    const dlg = document.getElementById('shareDialog');
    const failed = err => { if (!err.shown) toast('Could not make a link: ' + err.message, true); };
    document.getElementById('btnShare').addEventListener('click', () => { document.getElementById('shareCopy').textContent = 'Copy link'; Promise.resolve(shareWindow()).catch(failed); });
    document.getElementById('shareMake').addEventListener('click', e => { e.target.disabled = true; shareLink().catch(failed).finally(() => { e.target.disabled = false; }); });
    document.getElementById('shareClose').addEventListener('click', () => dlg.close());
    for (const [b, t] of [['shareCopy', 'shareUrl'], ['shareEmbedCopy', 'shareEmbed']]) document.getElementById(b).addEventListener('click', e => {
      const box = document.getElementById(t); box.select(); e.target.style.minWidth = e.target.offsetWidth + 'px';      // (its word changes: the button keeps its size, and the ones beside it their places)
      for (const [o, l] of [['shareCopy', 'Copy link'], ['shareEmbedCopy', 'Copy embed code']]) if (o !== b) document.getElementById(o).textContent = l;
      navigator.clipboard.writeText(box.value).then(() => { e.target.textContent = 'Copied'; }, () => { document.execCommand('copy'); e.target.textContent = 'Copied'; });
    });
  }

}
