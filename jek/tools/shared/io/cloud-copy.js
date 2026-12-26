import { folderWindow } from '../ui/folder-window.js';
import { savePlace } from './cloud-save.js';

/* ==========================================================================
   A copy of a cloud document, for every app (JEKray, JEKion, JEKfilm, JEKcad): File › Make a copy…, Work on a copy while
   someone else is editing, and Keep mine as a copy. The copy is of what is here, changes not in the cloud included, and
   nothing is saved to the original first. It goes beside the original (its workspace and folder) where the person may
   save there, else to a place of their own; and what is said names the place. Make a copy asks its name and place in the
   folder window (ui/folder-window.js), which opens there.
     app: tool (the app, for the folder it used last), api, saver, thing ('bench'…)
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
  async function homeOf(link, p) {
    if (!p.beside) return p;
    try {
      const at = (await app.api('/v1/benches/' + link.id)).folder_id;
      if (at) { p.folder = at; const l = await app.api('/v1/workspaces/' + link.ws + '/folders'); p.folderName = ((l.folders || []).find(f => f.id === at) || {}).name || ''; }
    } catch (err) { /* at the top, then */ }
    return p;
  }
  const refused = (err, p) => app.toast(err.status === 402 ? (p.w.kind === 'personal' ? 'A copy in the cloud needs JEKrayPro.' : p.w.name + ' has no active plan.') : 'Could not make a copy: ' + err.message, true);
  /* File › Make a copy…, and Work on a copy. The cloud's fork is of a version it has, and remembers which (so that the two
     can be compared and merged): the version this copy is based on, then what has been changed here saved on top of it */
  async function make() {
    const link = app.link(), p = link && placeOf(link);
    if (!p || !p.w) return false;
    const it = '\u201c' + link.name + '\u201d';
    return !!await folderWindow({
      title: 'Make a copy', app: app.tool, go: 'Make a copy', name: (link.name || app.name()) + ' (copy)',
      words: 'You carry on in the copy, with what is here now. ' + it + ' stays as it is in the cloud.' + (p.beside ? '' : ' You cannot save where ' + it + ' is, so choose a place of your own.'),
      at: homeOf(link, p).then(x => ({ ws: x.w.id, folder: x.folder })),
      take: async at => {
        if (app.link() !== link) return false;
        const to = { name: at.name, workspace_id: at.ws, folder_id: at.folder }, fork = more => app.api('/v1/benches/' + link.id + '/fork', send(Object.assign({}, to, more)));
        let changed = !app.saver.unchanged(link), f;
        if (changed) try { f = await fork({ version: link.version }); } catch (err) { if (err.status !== 404) throw err; }      // (an autosave, not in the history: of the newest, then)
        if (!f) f = await fork();
        if (f.forked_version !== undefined && f.forked_version !== link.version) changed = true;                              // (what is here is not what was copied)
        if (app.link() !== link) return false;
        app.setName(f.name);
        app.relink({ id: f.id, ws: f.workspace_id, folder: at.folder, version: f.version, safe: f.version, name: f.name, dirty: false });
        if (app.keeper) app.keeper().unsentDrop(link.id);                    // (its changes are the copy's now)
        const now = app.link();
        if (changed) { now.base = null; now.dirty = true; await app.saver.push({ checkpoint: true, quiet: true }); }
        if (app.link() === now) app.copied(now, 'fork');
        app.toast('You are now working on \u201c' + f.name + '\u201d, in ' + at.path + '. ' + it + ' is as it was.');
        return true;
      },
    });
  }
  /* what is here as a copy of its own, at once (Keep mine as a copy) */
  async function keepMine(link) {
    const p = placeOf(link);
    if (!p.w) return false;
    try {
      await homeOf(link, p);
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
