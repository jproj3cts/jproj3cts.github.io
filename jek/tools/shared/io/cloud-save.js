import { placeBack, placeNew } from '../core/bench-place.js';
import { stayNote, stayNoteOff } from '../ui/stay-note.js';

/* ==========================================================================
   Saving a cloud bench, for every app (JEKray, JEKion, JEKfilm, JEKcad): one set of rules, so that none of them writes
   over work it has not seen. Each app gives its own words and its own screen (cloudSaver's `app`); what is saved, when,
   and what happens when the cloud has moved on is decided here, once. Nothing here touches the page or an app's modules.

   What an app's bench is linked by (`link`, kept with the autosave in the same write: io/earlier.js):
     id, ws, name     the cloud bench
     version          the version this copy is based on
     dirty            changes here that are not in the cloud
     base             the mark (benchMark) of the bench as last opened from or saved to the cloud: nothing has changed here
                      while the bench still has it
     sent             the marks of what THIS copy has sent since then with no answer heard. A save made as the page closed
                      arrives, and its answer comes to a page no longer there; the page opened next restores the link with
                      the bench, finds the cloud a version ahead, and knows by these that the newer version is its own. The
                      link is a tab's own (the tabs of a browser share nothing here), so another tab's save is never taken
                      for this one's
     named            the bench's name here when it last agreed with the cloud's: the name is sent only once it has been
                      changed here, so a save never puts back a name changed elsewhere (JEKsuite's Rename, a fork)
     keepFirst        an Undo has gone back past a newer version opened here: that one is kept before this is saved over it
     safe             the version of the cloud's this copy need not keep before it is replaced: saved from here, or known to
                      be in the history. Any other (someone else's, another tab's or device's, an autosave perhaps) is kept
                      by the first save from here that replaces it, and that once
     newer            the version the person has been asked about and has not answered: nothing is saved meanwhile

   The rules. A save says which version it is based on, and the API refuses it (409) when the cloud has a newer one. Then:
     the newer one is the same bench, or this copy's own save   taken up as this copy's version
     nothing has changed here                                   the newer one is taken up
     else                                                       the person is asked, once for each newer version
   Taking the newer one up changes the bench and nothing else: it waits while a box is being typed in, something is held or
   a dialog is open; the view, the selection and the panels stay; and it is no step of this tab's, so Undo starts again from
   it (an Undo past it would put the old bench back, to be saved over the other's work). What was here is in Earlier versions.
   Saving over the newer one keeps it first. The API as deployed keeps a version in the history only now and then, so what
   is about to be replaced may be in no history: it is put back up as a labelled version of itself, and this copy's saved on
   top of that. Each of the two is refused if anything was saved in between, and then both start again from what is there.
   A closing page (keepalive) makes the plain save, which the API refuses rather than write over anything. When what it
   replaces has to be kept first, an API that keeps does both in the one request; with one that does not, the keeping is
   seen to while the page is open (kept in the history already? leaseRenew looks), so that this is rare as a page closes.
   ========================================================================== */
/* saved this long after the last change, and this long after the first one not saved when changes go on. A save sends the
   whole document: one of over a million characters is sent at the longer time only. (The API takes 120 writes a minute) */
export const CLOUD_SAVE_SOON = 5000, CLOUD_SAVE_EVERY = 30000, CLOUD_SAVE_BIG = 1e6;
const CLOUD_TRY_AGAIN = 60000, CLOUD_LEASE_EVERY = 60000, CLOUD_CUT_AGAIN = 10000;
/* a request a closing page makes may carry 64 KB in all, in bytes */
export const KEEPALIVE_MAX = 60000;
const textMark = t => { let h1 = 0x811c9dc5, h2 = 0x1b873593; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); h1 = Math.imul(h1 ^ c, 0x01000193); h2 = Math.imul(h2 + c, 0x5bd1e995) ^ (h2 >>> 13); } return t.length + ':' + (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36); };
const FILLED_IN = { modk: 100, fmk: 1, vsat: 1, vpi: 5 };
/* A bench's mark. Two copies have the same one when all that differs is when each was saved, what it is called and where
   it was being looked at from (the views, the tab on show): looking around is not a change to quarrel over. */
export function benchMark(text) {
  try {
    const a = JSON.parse(text);
    for (const k of ['saved', 'view', 'tab', 'active', 'name', 'cloudOf', 'cloudLink', 'keptBy', 'keptAt', 'unsaved', 'swept']) delete a[k];
    if (!a.labelFixed) delete a.labelMm;                         // (worked out from the view, once it is drawn)
    // (a modulation input's strength, written in by a part's panel as it is first opened: the same as when it is left out)
    if (Array.isArray(a.elements)) a.elements = a.elements.map(e => (e && Object.keys(FILLED_IN).some(k => e[k] === FILLED_IN[k]) ? Object.fromEntries(Object.entries(e).filter(([k, v]) => FILLED_IN[k] !== v)) : e));
    if (Array.isArray(a.benches)) a.benches = a.benches.map(b => ({ id: b.id, name: b.name }));
    return textMark(JSON.stringify(a));
  } catch (err) { return textMark(String(text)); }
}
/* the name to send with a save: only one changed here since it last agreed with the cloud's */
export const nameToSend = (link, now) => (now === (link.named === undefined ? link.name : link.named) ? undefined : now);
/* what a newer version in the cloud (its text) is to this copy: 'same', 'own' (or what this one was made from, put back
   up to keep it), 'newer' (nothing changed here) or 'ask' */
export function meetHow(link, theirs, mine) {
  const t = benchMark(theirs), m = benchMark(mine);
  return t === m ? 'same' : (link.sent || []).includes(t) || t === link.base ? 'own' : m === link.base ? 'newer' : 'ask';
}
/* This copy saved over whatever is in the cloud now, which is kept in the history first. put(version, body) saves on top
   of that version. seen: the version this copy is based on, which needs no keeping. only: the one version it may be saved
   over (else refused, as the API refuses). Gives { out, kept }: the save's answer
   and the version the other is kept as (null when there was none to keep). */
export async function saveOver({ api, id, put, body, seen, only, label, tries = 5 }) {
  let last = null;
  for (let i = 0; i < tries; i++) {
    const head = await api('/v1/benches/' + id);
    if (only && head.version !== only) throw Object.assign(new Error('This bench was saved somewhere else.'), { status: 409, version: head.version });
    try {
      let on = head.version, kept = null;
      if (head.version !== seen) {
        const list = await api('/v1/benches/' + id + '/versions');
        if (!(list.versions || []).some(v => v.version === head.version)) on = (await put(head.version, { content: head.content, checkpoint: true, label: label(head) })).version;
        kept = on;
      }
      return { out: await put(on, body), kept };
    } catch (err) { if (err.status !== 409) throw err; last = err; }       // (saved again in between: from the top)
  }
  throw last;
}
/* An old version opens as a copy, in this browser alone: its name says which it is, and so does the line that says where
   the bench is kept, until it is saved to the cloud as one of its own */
export const versionName = (name, version) => (name || 'Untitled').slice(0, 100) + ' (version ' + version + ')';
export const hereSays = name => { const m = /\(version (\d+)\)$/.exec(name || ''); return m ? 'A copy of version ' + m[1] + ', in this browser: not in the cloud' : 'Autosaved in this browser'; };
export const openedOld = (name, version, what, undo = true) => 'Version ' + version + ' of \u201c' + name + '\u201d opened as a copy, which is not in the cloud. Save to cloud makes it a ' + what + ' of its own' + (undo ? '; Undo goes back' : '');
/* ---------- the bar's Save ----------
   Save and Ctrl+S put the work in the cloud for someone who can keep it there (JEKrayPro, or a team with a plan), and in a
   file for anyone else; the File menu has both, and the key beside the one it does. settled: the account being looked up,
   waited for a moment, so that a Save pressed as the page opens goes to the right place */
export async function barSave({ settled, out, toCloud, cloud, file }) {
  if (settled) await Promise.race([settled, new Promise(r => setTimeout(r, 3000))]);
  if (out && await out()) return undefined;             // (signed out part way: neither, until signed in again)
  return toCloud() ? cloud() : file();
}
/* the button and the menu's key saying which. words: { cloud, file }, what Save does; out: signed out, with a cloud
   document here */
export function saveShown(toCloud, words, out) {
  const at = id => document.getElementById(id), b = at('btnSave'), file = at('btnSaveFile'), up = at('btnCloudSave');
  if (!b) return;
  // (signed out with a cloud document here: Save goes to the cloud once signed in again, and is nobody's "free account")
  if (out) b.dataset.out = '1'; else delete b.dataset.out;
  b.title = b.dataset.needTitle = (out ? 'Signed out: sign in, top right, to go on saving to the cloud' : toCloud ? words.cloud : words.file) + ' (Ctrl+S)';
  for (const [item, on] of [[file, !toCloud], [up, toCloud]]) {
    let k = item && item.querySelector('.k:not(.rt-why)');
    if (item && on && !k) { k = document.createElement('span'); k.className = 'k'; k.textContent = 'Ctrl+S'; item.append(k); }
    else if (k && !on) k.remove();
  }
}
/* the cloud document whose kept version was opened last, and is on the page with no link of its own: where Save's window begins */
export const versionFrom = { link: null };
/* where a new one goes unless another place is chosen: the person's own when it can keep it, else a team's that can */
export const savePlace = places => (places.find(w => w.kind === 'personal' && w.active) || places.find(w => w.active) || places[0] || {}).id;
export const downloaded = (name, old) => 'Downloaded \u201c' + name + '\u201d to this computer' + (old ? '. The copy in the cloud is still the older one' : '');
/* what is said of a cloud document that is not being saved there: signed out part way, or its plan over */
export const SIGNED_OUT = 'You have been signed out. Sign in to go on saving; your work is kept in this browser';
export const PLAN_ENDED = 'Not saved to the cloud: its plan has ended. Your work is kept in this browser';
/* ---------- saved or not, in words ----------
   The one place that decides what is said of where a document is kept (the bar's line, the File menu's, Save's dot:
   io/saved-line.js). s: cloudSaver's state(), and signedOut (for sure), viewer (of the team it is in), name, unkept (this browser has not
   kept it: 'room' or 'out'), same (touched, and nothing in it is different). Gives { key, text, tip, brief }: the few words
   in the bar, the whole of it, and the word or two where the bar has little room */
const SAVED_BRIEF = { unkept: 'Not saved', here: 'Not in the cloud', out: 'Signed out', view: 'View only', other: 'Being edited', saving: 'Saving\u2026', saved: 'Saved', dirty: 'Not saved yet', offline: 'Offline' };
export function savedWords(s) {
  const link = s.link, dirty = !!(link && link.dirty) && !s.same, W = (key, text, tip) => ({ key, text, tip: tip || text, brief: SAVED_BRIEF[key] });
  if (s.unkept && (!link || dirty)) return W('unkept', 'Not saved', s.unkept === 'out' ? 'Not saved: a free account keeps your work' : 'Not saved: this browser has no room for it. Use File to save it as a file');
  if (!link) return W('here', 'In this browser only', /\(version \d+\)$/.test(s.name || '') ? hereSays(s.name) : 'In this browser only, not in the cloud');
  if (s.standing === 'out') return W('out', 'Signed out: kept in this browser', SIGNED_OUT);
  if (s.viewer) return W('view', 'View only', 'View only: your role in its team does not save to it' + (dirty ? '. Your changes are kept in this browser' : ''));
  if (s.editing) return W('other', s.editing + ' is editing', s.editing + ' is editing' + (dirty ? '. Your changes are kept in this browser, not in the cloud' : ''));
  if (s.busy) return W('saving', 'Saving\u2026', 'Saving to the cloud\u2026');
  if (!dirty) return W('saved', 'Saved to the cloud' + (s.at ? ' ' + savedTime(s.at) : ''), s.following ? 'A newer version is in the cloud: it is shown once you are done here' : '');
  if (s.standing === 'ended') return W('here', 'In this browser only', PLAN_ENDED);
  if (link.newer) return W('dirty', 'Not saved yet', 'Not saved: changed in another tab or device. Save to cloud asks which to keep');
  if (s.offline) return W('offline', 'Offline: kept in this browser', 'Offline: kept in this browser, and saved to the cloud when back');
  return W('dirty', 'Not saved yet', s.failed || 'Not saved to the cloud yet: it is saved shortly, and is kept in this browser');
}
/* 14:02 today, else the day */
export function savedTime(t, now = Date.now()) {
  const d = new Date(t);
  return new Date(now).toDateString() === d.toDateString() ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
/* ---------- what the person is at ----------
   A bench must not change under someone's hands. held: a pointer down (a part, a pan, a slider); boxed: in a box to type in,
   on the page they are in, or with something typed in it and not yet entered; a dialog open. stirring: any of these just now */
const hands = { down: new Set(), typed: null, key: 0 };
const typeBox = a => (!!a && (a.tagName === 'TEXTAREA' || a.isContentEditable || (a.tagName === 'INPUT' && !/^(checkbox|radio|range|button|color|file|submit)$/.test(a.type))) ? a : null);
function watchHands() {
  const on = (t, f, at = window) => at.addEventListener(t, f, { capture: true, passive: true });
  on('pointerdown', e => hands.down.add(e.pointerId));
  for (const t of ['pointerup', 'pointercancel']) on(t, e => hands.down.delete(e.pointerId));
  on('dragstart', () => hands.down.add('drag'));
  for (const t of ['dragend', 'drop']) on(t, () => hands.down.clear());        // (a drag of the browser's own ends its pointer unsaid)
  on('blur', e => { if (e.target === window) hands.down.clear(); });
  on('keydown', () => { hands.key = Date.now(); });
  on('input', e => { hands.typed = typeBox(e.target); });
  on('change', () => { hands.typed = null; });
}
/* typing (or none): the app's own answer to whether something is typed and not entered, in place of a caret in a box */
function handsFull(typing) {
  if (typeof document === 'undefined' || !document.querySelector) return false;
  const box = typeBox(document.activeElement);
  return hands.down.size > 0 || !!document.querySelector('dialog[open]') || (typing ? !!box && typing(box) : !!box && (document.hasFocus() || hands.typed === box));
}
const stirring = () => hands.down.size > 0 || Date.now() - hands.key < 3000;
/* the question put up with none of its answers chosen: an Enter meant for something else answers nothing */
export function askOpen(dlg) { if (!dlg.open) dlg.showModal(); dlg.tabIndex = -1; dlg.focus(); }
/* said once it can be seen: a page in the background says it when it is looked at */
function whenSeen(fn) {
  if (typeof document === 'undefined' || document.visibilityState !== 'hidden') { fn(); return; }
  document.addEventListener('visibilitychange', () => fn(), { once: true });
}
export const savedAgo = t => {
  const d = new Date(t), s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  const hm = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return new Date().toDateString() === d.toDateString() ? 'today ' + hm : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) + ' ' + hm;
};

/* The saver an app makes once. What it gives (app):
     api, release(link, tab)     the API, and this tab's lease let go of as the page closes
     link(), setLink(link)       the link (or null); it set, kept and shown (the lease is the saver's)
     on(), me()                  whether saving is possible now, and the person's id
     content(), name(), setName(v)   the bench as it is kept, and its name on the screen
     keep()                      the bench and its link written to this browser, together, now
     say(text), toast(text, bad, action)
     open(id, still)             the cloud's bench opened here and linked; still(), asked after it has come, may call it off
     stay()                      (or none) before a newer version is taken up: gives what puts the view, selection and panels back
     forget()                    nothing before the bench that is here now is left to Undo
     picture(link)               (or none) the bench's picture sent, when the one in the cloud is behind (link.thumbOld)
     atWork()                    (or none) something of the app's own that a bench changing under it would lose
     typing(box)                 (or none) whether something is typed in the box the caret is in and not yet entered, for an app whose
                                 boxes keep the caret afterwards; without it any caret in a box of the page in use counts as typing
     unlink()                    no longer that bench's (it is gone from the cloud)
     ask(head, words, answers)   the one question, when both have changed: { theirs, mine } to call
     unask()                     that question taken away: another bench is here now
     lease()                     who is editing changed: shown; askLock(): said, when a save was wanted
     saved(link, opts), kept(link, version), refused(err, opts) (402), signedOut()
     based(link, text)           (or none) the version this copy is based on now, as it is in the cloud
     keptIn, historyIn           the app's own words for where its earlier versions and the cloud's are ('File \u203a \u2026')
     openMine(text, name)        a version that was here opened again, no longer the cloud's
     standing(link)              '', 'out' (signed out, for sure) or 'ended' (no plan where the bench is now); lookAgain(): the
                                 account looked at again, whether someone is signed in; signIn(): the ways in, opened
     shown()                     (or none) what state() gives may have changed: the bar's line is looked at again
     changing()                  (or none) the app itself is changing the bench (a sweep, a study, an optimiser): not saved meanwhile
     keeper()                    (or none) what keeps the bench in this browser (io/earlier.js), for the copies not sent
     thing                       'bench', 'Part Studio', 'coating' */
export function cloudSaver(app) {
  let timer = null, waiting = null, idle = [], busy = false, again = false, edits = 0, looked = 0, told = 0, own = false, heardTab = null, cut = {}, chan = null, since = 0, last = 0, size = 0, fault = null, following = false, touched = null;
  const text = () => { const t = app.content(); size = t.length; return t; };
  /* what is said, and the bar's line looked at again */
  const say = t => { app.say(t); shown(); }, shown = () => { if (app.shown) app.shown(); };
  const lease = { held: false, editing: null, timer: null, keeps: false };        // keeps: the API keeps what a save goes over (else saveOver does, in two steps)
  const page = Math.random().toString(36).slice(2);
  const other = 'another tab or device', lockedBy = () => 'Not saved: ' + (lease.editing ? lease.editing.name : 'someone') + ' is editing';
  const labelOf = h => (theirs(h.updated_by) ? 'Saved by ' + h.updated_by.name : 'From ' + other);
  const theirs = by => !!by && by.id !== app.me();
  const standing = link => (app.standing && link ? app.standing(link) : '');
  const haltWords = { out: SIGNED_OUT, ended: PLAN_ENDED };
  /* (the menu opened once this click is over: a click outside a menu shuts it) */
  const sayOut = () => { say(SIGNED_OUT); app.toast(SIGNED_OUT, true, app.signIn ? { label: 'Sign in', stays: true, fn: () => setTimeout(app.signIn) } : undefined); };
  /* the API says no one is signed in */
  function out() { const link = app.link(), known = standing(link) === 'out'; app.signedOut(); if (link && !known) sayOut(); }
  const later = (ms, opts) => { clearTimeout(timer); timer = setTimeout(() => { timer = null; push(opts); }, ms); };
  /* no longer in the cloud: what is here is this browser's own from now on */
  function gone(link) { app.unlink(); if (app.keeper && !app.link()) app.keeper().unsentDrop(link.id); }
  const askLater = 'Not saved: changed in ' + other + '. Save to cloud asks which to keep';
  /* the link as it is once the bench here and the cloud's agree */
  function linked(link) { Object.assign(link, { base: benchMark(text()), sent: [], named: app.name() }); delete link.newer; return link; }
  /* the cloud's name for it, on the screen, unless it has been changed here */
  function takeName(link, name) {
    if (typeof name !== 'string' || !name) return;
    const mine = app.name();
    if (nameToSend(link, mine) === undefined && name !== mine) { app.setName(name); link.named = app.name(); }
    link.name = name;
  }
  /* the next save by itself: soon after the last change, and in good time when they go on. While a part is being dragged, or
     the app is changing the bench itself (a sweep, a study, an optimiser), it waits for the end of it */
  const due = () => Math.max(0, Math.min(size > CLOUD_SAVE_BIG ? Infinity : last + CLOUD_SAVE_SOON, since + CLOUD_SAVE_EVERY) - Date.now());
  function soon(wait = 0) {
    timer = setTimeout(() => {
      const busyHere = hands.down.size > 0 || !!(app.changing && app.changing());
      if (!busyHere) text();                                           // (as big as it is now)
      if (busyHere || due() > 0) { soon(busyHere ? 700 : 0); return; }
      timer = null; push({});
    }, Math.max(wait, due()));
  }
  /* A part picked or the view moved comes here as a change does, and it is nothing the cloud has not: nothing is said of it
     (it stays dirty until the next save looks, as the safe side). Looked at with the change, a large one's a moment later, and
     again a moment later for what was not in place yet; once something is different it is no longer looked at */
  const asInCloud = link => !link.newer && !link.label && !link.byHand && !link.keepFirst && !(link.sent || []).length && nothingNew(link) && nameToSend(link, app.name()) === undefined;
  function touchedLook(link) {
    const t = touched;
    if (!t || t.link !== link || !t.same) return;
    if (size < 2e5) t.same = asInCloud(link);
    if (t.same && !t.timer) t.timer = setTimeout(() => { t.timer = null; if (touched !== t || app.link() !== link || !link.dirty) return; t.same = asInCloud(link); if (!t.same) shown(); }, 300);
  }
  function edited() {
    const link = app.link();
    if (!link) return;
    edits++; last = Date.now();
    if (!link.dirty || !since) since = last;
    if (!link.dirty) touched = { link, same: true, timer: null };
    link.dirty = true; touchedLook(link); shown(); hold();
    if (standing(link)) { say(haltWords[standing(link)]); return; }       // (kept here, and it goes on saying so)
    if (!app.on()) return;
    if (!timer) soon();          // (it looks again at when, as it comes due; after a failure, trying again has its own time)
  }
  const owed = link => link.keepFirst || link.version !== link.safe;           // (what the next save replaces is to be kept first)
  const nothingNew = link => !link.dirty || (!!link.base && benchMark(text()) === link.base);
  const putBench = (id, version, body, closing) => {
    const text = JSON.stringify(body);
    return app.api('/v1/benches/' + id, { method: 'PUT', keepalive: !!closing && new TextEncoder().encode(text).length < KEEPALIVE_MAX,
      headers: { 'Content-Type': 'application/json', 'If-Match': '"' + version + '"' }, body: text });
  };
  const sending = (link, mark) => { link.sent = [mark, ...(link.sent || []).filter(m => m !== mark)].slice(0, 6); };
  /* the last changes to a bench another has taken the place of (its content as it left): a plain save, or a word */
  async function sendLeft(link, content, name) {
    if (!link || !link.dirty) return;
    const K = app.keeper && app.keeper();
    if (K) K.unsentLeft(link, content);
    const mark = benchMark(content);
    if (mark === link.base && !link.keepFirst && !link.byHand && !link.label && !(link.sent || []).length && nameToSend(link, name) === undefined) { link.dirty = false; if (K) K.unsentDrop(link.id); return; }        // (nothing in it that the cloud has not)
    try {
      if (!app.on() || link.newer || link.keepFirst) throw new Error('not now');
      sending(link, mark);
      const body = { content, name: nameToSend(link, name), ...(link.byHand ? { checkpoint: true } : {}) };
      let out;
      try { out = !owed(link) ? await putBench(link.id, link.version, body, true) : lease.keeps ? await putBench(link.id, link.version, Object.assign({ keep: true }, body), true)
        : (await saveOver({ api: app.api, id: link.id, put: (v, x) => putBench(link.id, v, x), body, only: link.version, label: labelOf })).out; }
      catch (err) {
        // (refused, when the newer one is this copy's own save, still on its way as the bench was left: on top of that)
        const head = err.status === 409 && await app.api('/v1/benches/' + link.id);
        if (!head || !link.sent.includes(benchMark(head.content))) throw err;
        out = await putBench(link.id, head.version, body, true);
      }
      Object.assign(link, { version: out.version, safe: out.version, name: out.name || link.name, base: mark, sent: [], dirty: false }); delete link.byHand;
      if (K && !(app.link() && app.link().id === link.id)) K.unsentDrop(link.id);
      closedSay(link.id, IN_CLOUD);
      tell({ id: link.id, version: out.version, name: out.name });
    } catch (err) { closedSay(link.id, 'Its last changes are not in the cloud: they are kept in this browser. Open it again to send them.'); app.toast('The last changes to \u201c' + link.name + '\u201d did not reach the cloud. They are in ' + (app.keptIn || 'Earlier versions, in this browser') + '.', true); }
  }
  /* ---------- changes no page has any more ----------
     A cloud bench worked on without a connection, its page closed since: its own copy (io/earlier.js) sent by the next page of
     the app that can. Only over the version it was based on, or its own save: a newer one is the person's to decide on, when
     that bench is opened (the copy opens then, and asks). A page with a bench open holds its lock, in every tab, and what an
     open page has is that page's to send. A browser without locks sends none this way */
  const lockName = id => 'jek-doc:' + id, locks = () => (typeof navigator !== 'undefined' && navigator.locks) || null;
  const holding = { id: null, free: null };
  function hold() {
    const id = (app.link() || {}).id || null;
    if (id === holding.id || !locks() || !app.keeper) return;
    if (holding.free) holding.free();
    holding.id = id; holding.free = null;
    if (id) { const p = new Promise(r => { holding.free = r; }); locks().request(lockName(id), { mode: 'shared' }, () => p).catch(() => {}); }
  }
  /* whether another page has it open */
  async function elsewhere(id) {
    if (!locks()) return false;
    const n = (await locks().query()).held.filter(l => l.name === lockName(id)).length;
    return n > (holding.id === id ? 1 : 0);
  }
  async function sendOne(c, K) {
    const d = JSON.parse(c.text), link = d.cloudLink, name = d.name;
    for (const k of ['cloudOf', 'cloudLink', 'keptBy', 'keptAt', 'unsaved', 'swept']) delete d[k];
    if (!link || link.id !== c.id || link.newer || link.keepFirst) return;
    const content = JSON.stringify(d), mark = benchMark(content), head = await app.api('/v1/benches/' + c.id), theirsNow = benchMark(head.content), body = { content, name: nameToSend(link, name), ...(link.byHand ? { checkpoint: true } : {}) };
    if (!(theirsNow === mark && body.name === undefined)) {
      const own = (link.sent || []).includes(theirsNow);
      if (head.version !== link.version && !own && theirsNow !== link.base && theirsNow !== mark) return;
      const out = own || link.version === link.safe && head.version === link.version ? await putBench(c.id, head.version, body)
        : (await saveOver({ api: app.api, id: c.id, put: (v, x) => putBench(c.id, v, x), body, only: head.version, label: labelOf })).out;
      tell({ id: c.id, version: out.version, name: out.name });
      app.toast('The changes to \u201c' + (out.name || name) + '\u201d that were waiting in this browser are in the cloud now');
    }
    K.unsentDrop(c.id, c.text);
  }
  /* tried again, a little later each time, while one could not go: the tab that held it is still closing (or is open, and
     sends it itself), or there was no answer. One that waits for the person (left) is not asked about again as it is */
  const left = new Map(); let keptTimer = null, keptWait = 0;
  async function sendKept() {
    const K = app.keeper && app.keeper();
    clearTimeout(keptTimer); keptTimer = null;
    if (!K || !app.on() || !locks()) return;
    let again = false;
    for (const c of K.unsent()) {
      if ((app.link() || {}).id === c.id || left.get(c.id) === c.text) continue;
      try {
        const went = await locks().request(lockName(c.id), { ifAvailable: true }, async l => { if (!l) return false; await sendOne(c, K); return true; });
        if (!went) again = true; else if (K.unsentOf(c.id) === c.text) left.set(c.id, c.text);
      } catch (err) {
        if (err.status === 401) return;                                       // (signed out: the next page)
        if (!err.status || err.status >= 500 || err.status === 429) again = true; else left.set(c.id, c.text);      // (else it stays here, for when it is opened)
      }
    }
    keptWait = again ? Math.min(60000, keptWait ? keptWait * 2 : 3000) : 0;
    if (again) keptTimer = setTimeout(sendKept, keptWait);
  }
  /* before a cloud bench is opened in this page: when its own copy, with changes not sent, is here and no other page has it,
     the page begins again from that (true), and it is sent, or the person asked, as for any bench worked on offline */
  async function openUnsent(id) {
    const K = app.keeper && app.keeper();
    if (!K || K.took() === id || !K.unsentOf(id)) return false;
    // (a tab just closed can hold it a moment longer: a few seconds before it is taken to be open there)
    for (let i = 0; await elsewhere(id); i++) { if (i === 12) return false; await new Promise(r => setTimeout(r, 250)); }
    if (!K.unsentOf(id)) return false;
    app.keep();
    location.replace(location.pathname + location.search + '#cloud=' + id); location.reload();
    return true;
  }
  /* opts: checkpoint (kept in the history: Save to cloud), over (saved over a newer one, which is kept first), keepalive
     (the page may be closing), quiet */
  async function push(opts = {}) {
    const link = app.link();
    if (!link || !app.on()) return false;
    if (lease.editing && !lease.held) { say(lockedBy()); if (opts.checkpoint && !opts.quiet) app.askLock(); return false; }
    if (link.newer && !opts.checkpoint && !opts.over) { say(askLater); return false; }
    if (busy && opts.checkpoint && !opts.keepalive) { await new Promise(r => idle.push(r)); return app.link() === link ? push(opts) : false; }      // (Save pressed while one is on its way: after it)
    if (busy) { again = true; return false; }
    // just now kept in the history, by a Save before this one (or the try that made up for one): not a second time
    if (opts.checkpoint && !opts.over && cut.id === link.id && cut.version === link.version && Date.now() - cut.t < CLOUD_CUT_AGAIN && benchMark(text()) === link.base && !link.newer && !(link.sent || []).length && nameToSend(link, app.name()) === undefined) return true;
    // nothing is different from what is in the cloud (a part picked, the view moved): no version is made of it
    if (!opts.checkpoint && !opts.over && link.dirty && asInCloud(link)) {
      clearTimeout(timer); timer = null; link.dirty = false; app.keep(); say('Saved to the cloud'); app.saved(link, { same: true });
      return true;
    }
    clearTimeout(timer); timer = null;
    busy = true; again = false; fault = null; following = false;
    if (opts.checkpoint && !opts.quiet) link.byHand = true;              // (asked for: kept in the history even when it only goes up at a later try, after a reload perhaps)
    const byHand = !!link.byHand, tried = byHand && opts.quiet;
    const content = text(), typed = app.name(), at = edits, mark = benchMark(content), label = link.label;
    const put = (version, body) => putBench(link.id, version, body, opts.keepalive);
    if (!opts.keepalive) say('Saving to the cloud\u2026');
    sending(link, mark);
    app.keep();
    let met = false;
    // (asked for by hand: said where it is seen, not only in the File menu's line)
    const failed = text => { fault = Object.assign({ text }, fault); say(text); if (opts.checkpoint && !opts.quiet) app.toast(text + '. It is kept in this browser meanwhile', true); };
    try {
      const body = { content, name: nameToSend(link, typed), checkpoint: !!opts.checkpoint || byHand || !!label, label: label || undefined };
      const over = opts.over || owed(link), atOnce = over && lease.keeps && await put(link.version, Object.assign({ over: !!opts.over, keep: !!owed(link) }, body));
      const { out, kept } = atOnce ? { out: atOnce, kept: atOnce.kept } : over
        ? await saveOver({ api: app.api, id: link.id, put, body, seen: owed(link) ? null : link.version, only: opts.over ? null : link.version, label: labelOf })
        : { out: await put(link.version, body), kept: null };
      if (body.name !== undefined) link.named = typed;
      if (app.based) app.based({ id: link.id, version: out.version }, content);
      Object.assign(link, { version: out.version, safe: out.version, base: mark, sent: [], dirty: app.link() === link && edits !== at, at: Date.now() });
      if (body.checkpoint) cut = { id: link.id, version: out.version, t: Date.now() };
      own = true;                                                  // (work done here is in the cloud's version now)
      delete link.newer; delete link.label; delete link.keepFirst; delete link.byHand;
      tell({ id: link.id, version: out.version, name: out.name });
      if (app.link() !== link) { if (out.name) link.name = out.name; return false; }             // another bench was opened meanwhile
      takeName(link, out.name);
      fault = null;
      if (link.dirty && !timer) { since = Date.now(); soon(); }
      app.keep();
      say('Saved to the cloud ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
      app.saved(link, opts);
      if (tried && !opts.keepalive) app.toast('Saved to the cloud now, and kept in its history');
      if (kept && opts.over) { app.kept(link, kept); return 'said'; }
      return true;
    } catch (err) {
      if (app.link() !== link) return false;
      if (err.status === 409) met = true;
      else if (err.status === 423) {
        lease.held = false; lease.editing = err.editing || lease.editing; app.lease();
        say(lockedBy());
        if (!opts.quiet && !opts.keepalive) app.askLock();
      }
      else if (err.status === 402) { say(PLAN_ENDED); app.refused(err, opts); }
      else if (err.status === 401) out();
      else if (err.status === 404) gone(link);
      else if (err.status && err.status < 500 && err.status !== 429) failed('Not saved to the cloud: ' + err.message);
      else { if (!err.status) fault = { offline: true }; failed(err.status ? 'Not saved to the cloud: ' + err.message + ' It is tried again in a minute' : 'Offline: will save to the cloud when back'); later(CLOUD_TRY_AGAIN, { quiet: true }); }
      if (!met) return false;
    } finally {
      busy = false; shown();
      for (const go of idle.splice(0)) go();
      if (again && !met && app.link()) { again = false; later(2000, {}); }
    }
    return meet(link, opts);
  }
  /* the cloud has a newer version than this copy's: what it is, and what follows */
  async function meet(link, opts = {}) {
    let head;
    try { head = await app.api('/v1/benches/' + link.id); }
    catch (err) { if (app.link() === link) { say('Not saved: changed somewhere else'); later(CLOUD_TRY_AGAIN, { quiet: true }); } return false; }
    if (app.link() !== link || busy || !(head.version > link.version)) return false;
    const how = (h => (h === 'ask' && opts.renewed && nothingNew(link) ? 'newer' : h))(meetHow(link, head.content, text()));
    if (how === 'same') {
      link.version = head.version; if (head.updated_at) link.at = head.updated_at; if ((link.sent || []).includes(benchMark(head.content))) link.safe = head.version;
      link.dirty = false; link.base = benchMark(text()); if (app.based) app.based(link, head.content); link.sent = []; delete link.newer;
      takeName(link, head.name); app.keep(); say('Saved to the cloud'); app.saved(link, { same: true });
      return true;
    }
    if (how === 'own') { link.version = link.safe = head.version; delete link.newer; takeName(link, head.name); return push(Object.assign({}, opts, { keepalive: false })); }
    if (how === 'newer') return (await follow(link, head.updated_by)) ? 'said' : false;
    // both changed: asked, once for each newer version (Save to cloud asks again)
    say(askLater);
    if (link.newer === head.version && !opts.checkpoint) return false;
    if (!opts.checkpoint && stirring()) { waitFor(link); return false; }
    link.newer = head.version;
    app.ask(head, '\u201c' + link.name + '\u201d was saved ' + (theirs(head.updated_by) ? 'by ' + head.updated_by.name : 'from ' + other) + (head.updated_at ? ', ' + savedAgo(head.updated_at) : '') + ', after it was opened here. There are changes here that are not in it. Which one do you want to carry on with? The other is kept: yours in ' + (app.keptIn || 'Earlier versions, in this browser') + ', the cloud\u2019s in ' + (app.historyIn || 'its history') + '.', {
      theirs: async () => { try { if (app.link() === link) await takeUp(link, () => true, head.updated_by, true); } catch (err) { app.toast(err.message, true); } },
      mine: () => { if (app.link() === link) push({ over: true, checkpoint: true }); },
    });
    return false;
  }
  /* the cloud's newer version in the place of what is here, everything else as it was: true when it is, false when free()
     called it off, else undefined (it went elsewhere) */
  async function takeUp(link, free, by, asked) {
    let back = null, off = false;
    // (what was here is the person's own work, unsaved or the last they saved: a word that stays until they have seen it)
    const mine = asked || !nothingNew(link) || (own && link.safe === link.version && heardTab !== link.id) ? { text: text(), name: app.name() } : null;
    const ok = await app.open(link.id, () => { off = app.link() !== link || !free(); if (!off && app.stay) back = app.stay(); return !off; });
    if (off) return false;
    if (!ok) return undefined;
    app.forget();
    if (back) back();
    if (mine && app.openMine && typeof document !== 'undefined') stayNote('replaced', '\u201c' + mine.name + '\u201d is now the version ' + (theirs(by) ? by.name + ' saved' : 'saved from ' + other) + '. Yours, as it was here, is kept in ' + (app.keptIn || 'this browser') + '.', [{ label: 'Open mine', fn: () => app.openMine(mine.text, mine.name) }]);
    own = false; heardTab = null;
    return true;
  }
  const atWork = () => handsFull(app.typing) || !!(app.atWork && app.atWork());
  /* the same, by itself, when nothing here would be lost by it; it waits until the person's hands are off the bench */
  async function follow(link, by) {
    try {
      const ok = atWork() ? false : await takeUp(link, () => nothingNew(link) && !atWork(), by);
      if (ok === false && app.link() === link) { following = true; say('A newer version is in the cloud: it is shown once you are done here'); waitFor(link); }
      if (!ok) return false;
      whenSeen(() => app.toast(theirs(by) ? by.name + ' saved a newer version of this ' + app.thing + ': it is shown now.' : 'Opened the newer version of \u201c' + link.name + '\u201d, saved from ' + other));
      return true;
    } catch (err) { return false; }        // (the next renewal tries again)
  }
  function waitFor(link) {
    clearTimeout(waiting);
    waiting = setTimeout(() => { waiting = null; if (app.link() !== link || !app.on()) return; if (nothingNew(link) ? atWork() : stirring()) waitFor(link); else meet(link, { renewed: true }); }, 700);
  }
  /* ---------- the editing lease ----------
     Whoever has a cloud bench open to edit holds its lease, renewed every minute while the page has it; the API refuses a
     save against someone else's. It is the person's, and each tab's of theirs: it goes with the last. A renewal brings back the cloud's version and name, so a bench
     that moved on without this page is noticed within the minute, and at once when it was another tab of this browser
     (the channel, below). Offline, or the API down, nothing changes: the work goes on and is saved when it can be. */
  async function leaseStart() {
    clearTimeout(lease.timer); lease.timer = null;
    Object.assign(lease, { held: false, editing: null });
    app.lease(); stand(); hold();
    if (app.link() && app.on()) await leaseRenew();
  }
  /* the line that says where the bench is kept, when it is not being saved to the cloud */
  function stand() { const s = standing(app.link()); if (s === 'out' || s && app.link().dirty) say(haltWords[s]); return s; }
  async function leaseRenew(take) {
    const link = app.link();
    if (!link || !app.on()) return;
    let r;
    try { r = await app.api('/v1/benches/' + link.id + '/lease', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(take ? { take: true, tab: page } : { tab: page }) }); }
    catch (err) {
      if (app.link() !== link) return;
      if (err.status === 404) { gone(link); return; }
      if (err.status === 401) { out(); return; }
    } finally {
      if (app.link() === link) { clearTimeout(lease.timer); lease.timer = setTimeout(() => leaseRenew(), CLOUD_LEASE_EVERY); }
    }
    if (!r || app.link() !== link) return;
    const was = lease.held;
    lease.keeps = !!r.keeps; lease.held = !!r.held; lease.editing = theirs(r.editing) ? r.editing : null;
    app.lease(was, take);
    if (!lease.held && lease.editing) say(lockedBy());
    else if (!was && lease.held && !link.newer) { say(link.dirty ? 'Saving to the cloud\u2026' : 'Saved to the cloud'); if (link.dirty && !timer && !take) later(2000, { quiet: true }); }
    // (an API that keeps nothing by itself as a save replaces it: whether this version is in the history, looked at now)
    if (!r.keeps && r.version === link.version && !link.keepFirst && link.version !== link.safe && looked !== link.version) inHistory(link);
    if (r.version === link.version && !busy && r.name && r.name !== link.name) { takeName(link, r.name); app.keep(); }        // (renamed on another computer)
    if (!(r.version > link.version) || busy) return;             // (busy: the newer one may be the save on its way)
    if (nothingNew(link)) { if (!waiting) await meet(link, { renewed: true }); return; }
    if (take) return;                                            // (taking over: what is here goes on top, below)
    if (!lease.held && lease.editing) { if (was || told !== r.version) app.toast(lease.editing.name + (was ? ' took over this ' + app.thing + ' and saved it' : ' saved a newer version of this ' + app.thing) + '. Your changes here are not in the cloud: take it back, or work on a copy.', true); told = r.version; return; }
    if (link.newer !== r.version) await meet(link);
  }
  async function inHistory(link) {
    const v = looked = link.version;
    try { const list = await app.api('/v1/benches/' + link.id + '/versions'); if (link.version === v && (list.versions || []).some(x => x.version === v)) link.safe = v; }
    catch (err) { looked = 0; }
  }
  /* taken over from whoever is editing: what is here saved over theirs, which is kept first */
  async function takeOver() {
    const link = app.link();
    await leaseRenew(true);
    if (!link || app.link() !== link || !lease.held) return false;
    app.toast('You are editing this ' + app.thing + ' now');
    if (link.dirty) await push({ over: true, checkpoint: true, quiet: true });
    return true;
  }
  function leaseStop(link) {
    clearTimeout(lease.timer); lease.timer = null;
    if (!link || !app.on() || !lease.held) return;
    lease.held = false;
    app.release(link, page);
    tell({ id: link.id, gone: true });
  }
  /* the tabs of this browser, told of a save (or a name given in JEKsuite) at once, and when one lets the lease go */
  function tell(m) { if (chan) try { chan.postMessage(Object.assign({ page }, m)); } catch (err) { /* the minute's renewal tells */ } }
  function heard(m) {
    const link = app.link();
    if (!m || m.page === page || !link || m.id !== link.id) return;
    if (m.name && !(m.version > link.version)) { takeName(link, m.name); app.keep(); }
    if (m.gone) setTimeout(() => leaseRenew(), 1500);            // (this tab is still here: the lease taken again, which an API from before a lease a tab let go of)
    else if (m.version > link.version || m.changed) { heardTab = link.id; leaseRenew(); }
  }
  function wire() {
    watchHands();
    if (typeof BroadcastChannel === 'function') try { chan = new BroadcastChannel('jek-cloud'); chan.onmessage = e => heard(e.data); } catch (err) { chan = null; }
    const up = () => { const link = app.link(); return link && link.dirty ? push({ keepalive: true, quiet: true }) : null; };
    // (looked away from, for JEKsuite perhaps: the last changes go up, then the picture they made old)
    const away = async () => { const link = app.link(); await up(); if (app.picture && link && link.thumbOld && app.link() === link && app.on()) { await app.picture(link); tell({ id: link.id, picture: true }); } };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') away(); });
    window.addEventListener('pagehide', () => { up(); leaseStop(app.link()); });
    hold();
    const waitOn = n => { if (app.on()) sendKept(); else if (n) setTimeout(() => waitOn(n - 1), 1000); };
    setTimeout(() => waitOn(30), 1500);
    window.addEventListener('online', () => setTimeout(sendKept, 1500));
    window.addEventListener('pageshow', e => { if (e.persisted) leaseStart(); });
  }
  /* asked as another file is about to open here (an app has one tab), and what it gives called once it has (its id, or null
     for a copy of a version, and its name): what was here is said to be closed, for a while, with the way back to it */
  const IN_CLOUD = 'It is saved in the cloud.', closed = { id: null, el: null, start: '' };
  function closedSay(id, how) { if (closed.el && closed.id === id && closed.el.isConnected) closed.el.querySelector('p').textContent = closed.start + how; }
  function tookPlace(l = app.link()) {
    const was = l && { id: l.id, name: l.name };
    return (id, name) => {
      if (!was || was.id === id || typeof document === 'undefined') return;
      // (whether it has changes is asked now, what was half typed in it counted; and it is said again once they are there, or are not: sendLeft)
      const start = '\u201c' + was.name + '\u201d is closed: \u201c' + name + '\u201d opened in its place. ', el = stayNote('closed', start + (l.dirty ? 'Its last changes are on their way to the cloud.' : IN_CLOUD),
        [{ label: 'Open it again', fn: () => { location.hash = '#cloud=' + was.id; } }]);
      Object.assign(closed, { id: was.id, el, start });
      setTimeout(() => { if (el.isConnected) stayNoteOff('closed'); }, 15000);
    };
  }
  /* a new link, or none */
  function relink(link) { if (link) versionFrom.link = null; looked = 0; since = 0; fault = null; following = false; own = false; clearTimeout(timer); clearTimeout(waiting); timer = waiting = null; touched = null; again = false; app.unask(); app.setLink(link); return leaseStart(); }
  /* how things stand, for savedWords. (Offline is said of changes the cloud has not had) */
  const state = () => { const link = app.link(); return { link, same: !!(link && link.dirty && touched && touched.link === link && touched.same), standing: standing(link), busy: busy && !(link && link.dirty === false), editing: lease.editing && !lease.held ? lease.editing.name : '', at: link && link.at,
    offline: !!(fault && fault.offline) || typeof navigator !== 'undefined' && navigator.onLine === false, failed: fault && fault.text ? fault.text : '', following }; };
  return {
    state, stand, halted: () => !!standing(app.link()), linkSays: link => (!link ? '' : haltWords[standing(link)] && (link.dirty || standing(link) === 'out') ? haltWords[standing(link)] : link.dirty ? 'Saving to the cloud shortly' : 'Saved to the cloud'),
    /* signed out with a cloud bench here: said, true. outAtSave: at a Save, once the account has been looked at again */
    sayOut: () => (standing(app.link()) === 'out' ? (sayOut(), true) : false),
    outAtSave: async () => (standing(app.link()) === 'out' && !(app.lookAgain && await app.lookAgain()) ? (sayOut(), true) : false),
    lease, push, edited, linked, unchanged: link => nothingNew(link), takeName, leaseStart, leaseRenew, leaseStop, takeOver, heard, wire,
    relink, tookPlace, openUnsent, sendKept,
    sendLeft,
    /* another bench has taken this one's place, whichever way (File > New, Open, an example, another cloud bench): the last
       changes to the one that left (text, name: as it was) go up, and what is here now is no longer that one's. coming: the
       cloud bench that is being opened, whose own link the app gives next (true: this one, as it is to be). A newer version of
       the same one takes nothing's place: what was here is for the rules above */
    leave(text, name, coming) {
      const was = app.link(), same = coming === true || !!was && coming === was.id;
      if (!coming) versionFrom.link = null;
      if (!same && typeof document !== 'undefined') stayNoteOff('closed');                     // (of the one before this, and this one goes now)
      if (was && !same) { sendLeft(was, text, name); leaseStop(was); }
      placeNew(was);
      if (was && !coming) relink(null);
    },
    /* an Undo or a Redo brought back the bench of another place, with the link it had. One of the same cloud bench, from
       before a newer version of it was opened here, stays linked as it is, and that version is kept before this is saved */
    backTo(at) {
      const was = app.link(), link = placeBack(at, was);
      if (link === undefined) return;
      if (was && link && was.id === link.id) { was.dirty = was.keepFirst = true; return; }
      if (was) leaseStop(was);
      if (link) link.dirty = nameToSend(link, app.name()) !== undefined || benchMark(text()) !== link.base;
      relink(link);
    },
  };
}
