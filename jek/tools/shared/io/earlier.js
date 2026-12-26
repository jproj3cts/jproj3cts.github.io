import { h } from '../ui/dom.js';
import { benchMark } from './cloud-save.js';

/* ==========================================================================
   The bench kept in this browser, for every app: the autosave (one for all the app's tabs) and the earlier versions beside
   it. Two rules keep one from losing work to the other:
     what an autosave is about to replace is looked at first. Another tab's bench goes into Earlier versions before this
     tab's takes its place; this tab's own goes there when it is the state before the first change after a pause, or when
     nothing has been kept for a few minutes: the state someone would want back is the one before the change, not after it
     the bench as it stands when the page closes or is reloaded is an earlier version too, whatever was made in the last
     minutes, and is the autosave the next page restores.
   The autosave carries, in the same write, the cloud link the bench has (io/cloud-save.js) and which page wrote it: kept
   apart, the bench of one tab and the link of another could meet in the page opened next, and one cloud bench be saved over
   another, or an old copy over a newer version without a word.
   ========================================================================== */
export const EARLIER_MAX = 16;
const EARLIER_EVERY = 5 * 60e3, EARLIER_PAUSE = 2 * 60e3, EARLIER_CHARS = 2.5e6;
/* an autosave's own words, before the bench: { cloudOf, cloudLink, keptBy, keptAt, unsaved, swept } (an older one has cloudOf alone, or none) */
export function keptHead(text) {
  if (typeof text !== 'string' || !text) return {};
  const m = /^\{"cloudOf":(?:null|"(?:[^"\\]|\\.)*"),"keptBy":"(\w*)","keptAt":(\d+)[,}]/.exec(text.slice(0, 400));
  return m ? { keptBy: m[1], keptAt: +m[2] } : {};
}
/* the earlier versions brought within their bounds, newest first: the newest four stay; of the rest the copies this browser
   made by itself go before the others, and among those the one with the closest neighbours, so what is left spreads over time */
export function thinned(list, max = EARLIER_MAX, chars = EARLIER_CHARS) {
  const out = list.slice();
  const size = () => out.reduce((a, s) => a + s.json.length, 0);
  while (out.length > 1 && (out.length > max || size() > chars)) {
    const from = Math.min(4, out.length - 1), at = out.map((s, i) => i).slice(from), auto = at.filter(i => out[i].why === 'Autosave'), pool = auto.length ? auto : at;
    const gap = i => (i + 1 < out.length ? out[i - 1].t - out[i + 1].t : Infinity);
    out.splice(pool.reduce((a, i) => (gap(i) <= gap(a) ? i : a), pool[0]), 1);
  }
  return out;
}
/* one more in the list: the same bench is there once, under its latest time */
export function withEarlier(list, entry) {
  const same = s => (s.m || benchMark(s.json)) === entry.m;
  const twin = list.find(same);
  // (a tab that is being worked on beside this one is one entry, not one for every turn they take)
  const turn = entry.by ? list.find(s => s.by === entry.by && s.why === entry.why && Math.abs(entry.t - s.t) < EARLIER_EVERY) : null;
  const rest = list.filter(s => s !== turn && !same(s));
  return thinned([...rest, twin && twin.t > entry.t ? twin : entry].sort((a, b) => b.t - a.t));
}
/* app: { store, snaps } the two keys; bench() what is kept, as data; link() its cloud link; may() whether anything is kept
   here at all; parts(data) how many things are on it, and what they are called (word); unsaved(), for an app with a mark
   of changes not saved, whether it is up, and swept(), for one with sweeps, where the paused ones began (a list): both kept
   with the bench, for the page opened next to put them up again */
export function benchKeeper(app) {
  const page = Math.random().toString(36).slice(2, 12);
  let seen = null, kept = 0, touched = 0, wrote = false, last = '', full = false;
  const get = k => { try { return localStorage.getItem(k); } catch (err) { return null; } };
  const read = () => { try { const v = JSON.parse(get(app.snaps)); return Array.isArray(v) ? v.filter(s => s && typeof s.json === 'string') : []; } catch (err) { return []; } };
  const text = () => { const link = app.link(); return JSON.stringify(Object.assign({ cloudOf: link ? link.id : null, keptBy: page, keptAt: Date.now() }, link ? { cloudLink: link } : {}, app.unsaved && app.unsaved() ? { unsaved: true } : {}, app.swept && app.swept().length ? { swept: app.swept() } : {}, app.bench())); };
  /* into the list; false when the browser has no room for it even alone */
  function add(json, why, t, by) {
    let data; try { data = JSON.parse(json); } catch (err) { return true; }
    for (const k of ['cloudOf', 'cloudLink', 'keptBy', 'keptAt', 'unsaved', 'swept']) delete data[k];
    const n = app.parts(data);
    if (!n) return true;
    json = JSON.stringify(data);
    let list = withEarlier(read(), Object.assign({ t, why, name: data.name, n, json, m: benchMark(json) }, by ? { by } : {}));
    // (a full store: the least wanted given up until it fits)
    for (;;) {
      try { localStorage.setItem(app.snaps, JSON.stringify(list)); return true; }
      catch (err) { if (list.length <= 1) return false; list = thinned(list, list.length - 1); }
    }
  }
  /* what the autosave is about to replace, kept if it should be; false when another tab's could not be */
  function mind(was, m) {
    const t = Date.now(), H = keptHead(was), pause = t - touched >= EARLIER_PAUSE, due = pause || t - kept >= EARLIER_EVERY;
    if (!was) { touched = t; return true; }
    const own = H.keptBy === page, another = !!H.keptBy && !own && seen !== H.keptBy + H.keptAt;
    if ((own && last ? last : benchMark(was)) === m) return true;          // (looked around, or saved to the cloud: no change)
    touched = t;
    if (!another && !due) return true;
    if (!another) kept = t;
    return add(was, another ? 'From another tab' : 'Autosave', H.keptAt || t, another ? H.keptBy : null) || !another;
  }
  return {
    read, text,
    /* whether the browser took the last of what was written here (io/saved-line.js says when not) */
    room: () => !full,
    /* the bench as it stands now, as the list has them (null when there is nothing on it) */
    current() { const data = JSON.parse(JSON.stringify(app.bench())), n = app.parts(data); return n ? { t: Date.now(), name: data.name, n, now: true, kept: !!app.may() } : null; },
    /* the autosave this page begins from: its own from here on */
    begin() { const s = get(app.store), H = keptHead(s); seen = H.keptBy ? H.keptBy + H.keptAt : null; return s; },
    /* the bench written now. Throws when the browser will not have it. handed: to a sign-in, which leaves the page, so
       whether anything is kept here otherwise or not */
    write(handed) {
      if (handed !== true && !app.may()) return;
      const now = text(), m = benchMark(now);
      full = true;                                                  // (until it is in)
      if (!mind(get(app.store), m)) throw new Error('no room');
      for (;;) {
        try { localStorage.setItem(app.store, now); wrote = true; last = m; full = false; return; }
        catch (err) {
          // no room: this tab's own older copies give way to the work itself, another tab's do not
          const list = read(), i = list.map(s => !s.by).lastIndexOf(true);
          if (i < 0) throw err;
          list.splice(i, 1);
          localStorage.setItem(app.snaps, JSON.stringify(list));
        }
      }
    },
    /* the bench as it is, into Earlier versions, before something takes its place */
    keep(why) { if (app.may() && add(JSON.stringify(app.bench()), why, Date.now())) kept = Date.now(); },
    /* the page closing, or reloading: only what was changed here is this page's to write */
    closing(pending) {
      if (!app.may() || !wrote && !pending) return;
      try { if (pending || keptHead(get(app.store)).keptBy !== page) this.write(); } catch (err) { /* the last autosave stands */ }
      add(JSON.stringify(app.bench()), 'When the page was closed', Date.now());
    },
  };
}

/* the end of the page, for an app with a timer of its own: pending() stops it, and says whether it was waiting */
export function wireKeeper(keeper, pending) {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && pending()) try { keeper.write(); } catch (err) { /* the last autosave stands */ } });
  window.addEventListener('pagehide', () => keeper.closing(pending()));
}
/* the cloud link an autosave carries (data: it, parsed); one from before it carried any, the link kept beside it (old),
   if it is of the same name: every tab wrote its own there, so it may be another's */
export const linkKept = (data, old) => (data.keptBy ? data.cloudLink || null : old && old.id && old.name === data.name ? old : null);

/* ---------- the list, as every app shows it ---------- */
export function earlierWhen(t) {
  const d = new Date(t), hm = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return new Date().toDateString() === d.toDateString() ? 'Today ' + hm : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' ' + hm;
}
/* opt: { word: ['part', 'parts'], now() the bench on the screen as text, differs(json) how one differs from it in a few
   words (or none), open(data, when), empty } */
export function earlierRows(list, opt) {
  const cur = opt.current || null;
  if (!list.length && !cur) return [h('p', null, opt.empty || 'Nothing kept yet. Copies appear here as you work, and when you close the page.')];
  const now = benchMark(opt.now());
  // (first, the one on the screen: it is kept here too, and a copy that is the same is not said twice)
  const first = cur ? [h('div', { class: 'now' }, h('span', { class: 'when' }, 'Now, ' + earlierWhen(cur.t).replace('Today ', '')),
    h('span', { class: 'what', title: cur.name }, cur.name || 'Untitled', ' ', h('small', null, cur.n + ' ' + opt.word[cur.n === 1 ? 0 : 1] + ' \u00b7 ' + (cur.kept ? 'As it is on the screen, kept in this browser' : 'As it is on the screen'))))] : [];
  return first.concat(list.filter(s => !cur || (s.m || benchMark(s.json)) !== now).map(s => {
    const same = (s.m || benchMark(s.json)) === now;
    let how = same ? 'As it is on the screen now' : '';
    if (!same && opt.differs) try { how = opt.differs(s.json); } catch (err) { how = ''; }
    return h('div', null,
      h('span', { class: 'when' }, earlierWhen(s.t)),
      h('span', { class: 'what', title: s.name }, s.name || 'Untitled', ' ', h('small', null, s.n + ' ' + opt.word[s.n === 1 ? 0 : 1] + ' \u00b7 ' + String(s.why).replace(/^Before opening Opening the (shared )?bench\u2026$/, 'Before opening another bench')), how ? h('small', { class: 'how', title: how }, how) : null),
      h('button', { class: 'rt-btn', type: 'button', onclick: () => opt.open(JSON.parse(s.json), earlierWhen(s.t).replace('Today ', '')) }, 'Open'));
  }));
}
/* the list in a dialog of its own, for an app whose page has none */
export function earlierDialog(keeper, opt) {
  let dlg = document.getElementById('snapsDialog');
  if (!dlg) {
    dlg = h('dialog', { class: 'rt-dialog rt-wide', id: 'snapsDialog', 'aria-labelledby': 'snapsTitle' },
      h('h2', { id: 'snapsTitle' }, 'Earlier versions'),
      h('p', null, 'Copies this browser kept: every few minutes as you work, when the page was closed, and before something else took the place of ' + opt.thing + '. Opening one replaces what is here. Undo brings it back.'),
      h('div', { class: 'rt-snaps', id: 'snapsList' }),
      h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn primary', type: 'button', onclick: () => dlg.close() }, 'Close')));
    document.body.append(dlg);
  }
  document.getElementById('snapsList').replaceChildren(...earlierRows(keeper.read(), Object.assign({ current: keeper.current() }, opt, { open: (d, when) => { dlg.close(); opt.open(d, when); } })));
  dlg.showModal();
}
