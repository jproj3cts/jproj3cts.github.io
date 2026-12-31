import { h } from '../ui/dom.js';
import { appHooks } from '../core/app-hooks.js';
import { account, accountsOn, api } from './account.js';

/* ---------- The Share window of every app ----------
   With an account it opens on the links the person has (the server keeps one list for every app) and a button,
   Make a link; a link is made by that button alone. Without accounts there is nothing to list: the work is in the link. */
export const sharesOpen = () => accountsOn() && account !== null;
/* what Make a link does, and for a free account how many it has room for */
export function shareWords(what) {
  const left = appHooks.tasterLeft('share a link');
  return 'Make a link gives a short address that opens ' + what + ' as it is now, for anyone. A copy is kept with your account until you delete the link.'
    + (left === null || left === undefined ? '' : left > 0 ? ' Your free account has room for ' + left + ' more.' : ' Your free account’s links are all in use: delete one below to make another.');
}
/* the links there are, into box, each with when it was made and how often opened, to copy or delete. url(id) its
   address; current the one on show; gone(id) once one is deleted; note a line above them; more(link) an app's own buttons for a link, between Copy and Delete */
export async function shareLinksInto(box, { url, current, gone, note, more }) {
  box.replaceChildren(h('p', { class: 'note' }, 'Your share links…'));
  let links;
  try { links = (await api('/v1/me/links')).links; } catch (err) { box.replaceChildren(h('p', { class: 'note' }, 'Your share links could not be listed: ' + err.message)); return; }
  const day = t => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const rows = links.map(l => h('li', { class: l.id === current ? 'cur' : '' },
    h('span', { class: 'nm' }, l.name), h('span', { class: 'mono' }, new URL(url(l.id)).pathname), h('span', { class: 'rt-lsub' }, day(l.created_at) + ' · opened ' + l.opens + (l.opens === 1 ? ' time' : ' times')),
    h('button', { type: 'button', class: 'rt-link', onclick: e => { navigator.clipboard.writeText(url(l.id)).then(() => { e.target.textContent = 'Copied'; }, () => {}); } }, 'Copy'),
    more ? more(l) : null,
    h('button', { type: 'button', class: 'rt-link', 'aria-label': 'Delete the link ' + l.id, onclick: async () => {
      try { await api('/v1/links/' + l.id, { method: 'DELETE' }); } catch (err) { appHooks.toast('Could not delete it: ' + err.message, true); return; }
      appHooks.toast('Deleted: ' + url(l.id) + ' no longer opens.');
      await gone(l.id);
      shareLinksInto(box, { url, current, gone, note, more });
    } }, 'Delete')));
  box.replaceChildren(h('details', { open: links.length <= 5 ? '' : null }, h('summary', null, 'Your share links (' + links.length + ')'),
    links.length && note ? h('p', { class: 'note' }, note) : null,
    links.length ? h('ul', { class: 'rt-sharelinks' }, ...rows) : h('p', { class: 'note' }, 'None yet.')));
}
