import { h } from '../ui/dom.js';
import { savePlace } from './cloud-save.js';

/* ==========================================================================
   A copy of a cloud document, for every app (JEKray, JEKion, JEKfilm, JEKcad): File › Make a copy…, Work on a copy while
   someone else is editing, and Keep mine as a copy. The copy is of what is here, changes not in the cloud included, and
   nothing is saved to the original first. It goes beside the original (its workspace and folder) where the person may
   save there, else to a place of their own; and what is said names the place.
     app: api, saver, thing ('bench'…)
          places()               the workspaces the person can save to; placeName(w)
          link(), relink(link)   the document's link; the page carried on in another
          name(), setName(name), content(name)
          copied(link, kind)     'fork' (Make a copy) or 'keep': the picture, the count
          toast(text, bad)
   ========================================================================== */
const send = body => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export function cloudCopier(app) {
  const wordsOf = p => app.placeName(p.w) + (p.folderName ? ' \u203a ' + p.folderName : '');
  /* where a copy goes: { w, beside, folder, folderName } */
  function placeOf(link) {
    const places = app.places(), own = places.find(w => w.id === link.ws && (w.active || w.kind === 'personal'));
    return { w: own || places.find(w => w.id === savePlace(places)), beside: !!own, folder: null, folderName: '' };
  }
  async function folderOf(link, p) {
    if (!p.beside) return p;
    try {
      const at = (await app.api('/v1/benches/' + link.id)).folder_id;
      if (at) { p.folder = at; const l = await app.api('/v1/workspaces/' + link.ws + '/folders'); p.folderName = ((l.folders || []).find(f => f.id === at) || {}).name || ''; }
    } catch (err) { /* at the top, then */ }
    return p;
  }
  const refused = (err, p) => app.toast(err.status === 402 ? (p.w.kind === 'personal' ? 'A copy in the cloud needs JEKrayPro.' : p.w.name + ' has no active plan.') : 'Could not make a copy: ' + err.message, true);
  /* the copy's name, asked in the page's own dialog, which says where it goes: the name, or '' */
  function ask(link, p, folder) {
    return new Promise(res => {
      const old = document.getElementById('cloudForkDialog'); if (old) old.close();
      let out = '';
      const it = '\u201c' + link.name + '\u201d', note = h('p', { class: 'rt-subsmall', id: 'cloudForkWhere' });
      const say = () => { note.textContent = p.beside ? 'It goes in ' + wordsOf(p) + ', beside ' + it + '.' : 'It goes in ' + wordsOf(p) + ': you cannot save where ' + it + ' is.'; };
      say(); folder.then(say);
      const inp = h('input', { type: 'text', id: 'cloudForkName', value: (link.name || app.name()) + ' (copy)', spellcheck: 'false', maxlength: '120' });
      const dlg = h('dialog', { class: 'rt-dialog', id: 'cloudForkDialog', 'aria-labelledby': 'cloudForkTitle' }, h('h2', { id: 'cloudForkTitle' }, 'Make a copy'),
        h('p', null, 'You carry on in the copy, with what is here now. ' + it + ' stays as it is in the cloud.'),
        h('form', { method: 'dialog', onsubmit: e => { e.preventDefault(); out = inp.value.trim(); if (out) dlg.close(); } },
          h('div', { class: 'rt-rows' }, h('div', { class: 'rt-f wide' }, h('label', { for: 'cloudForkName' }, 'Name of the copy'), inp)), note,
          h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => dlg.close() }, 'Cancel'), h('button', { class: 'rt-btn primary', type: 'submit', id: 'cloudForkMake' }, 'Make a copy'))));
      dlg.addEventListener('close', () => { dlg.remove(); res(out); });
      document.body.append(dlg); dlg.showModal(); inp.select();
    });
  }
  /* File › Make a copy…, and Work on a copy. The cloud's fork is of a version it has, and remembers which (so that the two
     can be compared and merged): the version this copy is based on, then what has been changed here saved on top of it */
  async function make() {
    const link = app.link(), p = link && placeOf(link);
    if (!p || !p.w) return false;
    const folder = folderOf(link, p), name = await ask(link, p, folder);
    if (!name || app.link() !== link) return false;
    try {
      await folder;
      const to = { name, workspace_id: p.w.id, ...(p.beside ? {} : { folder_id: null }) }, fork = more => app.api('/v1/benches/' + link.id + '/fork', send(Object.assign({}, to, more)));
      let changed = !app.saver.unchanged(link), f;
      if (changed) try { f = await fork({ version: link.version }); } catch (err) { if (err.status !== 404) throw err; }      // (an autosave, not in the history: of the newest, then)
      if (!f) f = await fork();
      if (f.forked_version !== undefined && f.forked_version !== link.version) changed = true;                              // (what is here is not what was copied)
      if (app.link() !== link) return false;
      app.setName(f.name);
      app.relink({ id: f.id, ws: f.workspace_id, folder: p.folder, version: f.version, safe: f.version, name: f.name, dirty: false });
      if (app.keeper) app.keeper().unsentDrop(link.id);                    // (its changes are the copy's now)
      const now = app.link();
      if (changed) { now.base = null; now.dirty = true; await app.saver.push({ checkpoint: true, quiet: true }); }
      if (app.link() === now) app.copied(now, 'fork');
      app.toast('You are now working on \u201c' + f.name + '\u201d, in ' + wordsOf(p) + '. \u201c' + link.name + '\u201d is as it was.');
      return true;
    } catch (err) { refused(err, p); return false; }
  }
  /* what is here as a copy of its own, at once (Keep mine as a copy) */
  async function keepMine(link) {
    const p = placeOf(link);
    if (!p.w) return false;
    try {
      await folderOf(link, p);
      const name = app.name() + ' (my copy)';
      const b = await app.api('/v1/workspaces/' + p.w.id + '/benches', send({ name, folder_id: p.folder || undefined, content: app.content(name) }));
      if (app.link() !== link) return false;
      app.setName(b.name || name);
      app.relink({ id: b.id, ws: b.workspace_id || p.w.id, folder: p.folder, version: b.version || 1, safe: b.version || 1, name: b.name || name, dirty: false });
      if (app.keeper) app.keeper().unsentDrop(link.id);                    // (its changes are the copy's now)
      app.copied(app.link(), 'keep');
      app.toast('Kept yours as \u201c' + (b.name || name) + '\u201d, in ' + wordsOf(p));
      return true;
    } catch (err) { refused(err, p); return false; }
  }
  return { make, keep: keepMine };
}
