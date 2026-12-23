/* ---------- Sign-up prompts: whether one may show ----------
   One cap for them all (io/account.js): once the share dialog, the note after a file save or the return-visit card
   has shown, none of them shows again for a week. */
export const NUDGE_DAYS = 7;
export const nudgeCapOk = (last, now) => !(now - (Number(last) || 0) < NUDGE_DAYS * 864e5);
// a link that opens something of its own: a shared bench, an example, a tour, the gallery, the JEKrayPro box,
// My benches, a pack, an invitation, or a sign-in or payment coming back
const OWN_LINK = /[#?&](p=|s=|demo=|tour=|examples|pro\b|benches|pack=|jekinvite=|jekauth=|jekbilling=)/;
/* The return-visit card: the bench was restored from this browser on a later visit (not a reload in the same
   session), the person is known to be signed out, the bench has parts, nothing else is up (the welcome note, a
   tour, another prompt), the visit did not come by a link of its own, and the cap allows.
   s: { on, restored, again, signedOut, parts, busy, arrived, last, now } */
export function returnDue(s) {
  return !!(s.on && s.restored && !s.again && s.signedOut && s.parts > 0 && !s.busy && !OWN_LINK.test(s.arrived || '') && nudgeCapOk(s.last, s.now));
}
/* A free account offered in a note: only once the person is known to be signed out (not while the account is still being
   looked up, nor when it could not be). s: { on, known, signedIn } */
export const offerDue = s => !!(s.on && s.known && !s.signedIn);
/* The note on a bench worked on (io/account.js workNudge): the person is known to be signed out, has not been asked
   this session, the bench has parts, and it has had WORK_EDITS edits or WORK_MS since the first; held back (not
   dropped) while something is being dragged or something else is up.
   s: { on, signedOut, asked, parts, edits, since, busy }; 'now', 'later' (looked at again) or '' (not this time) */
/* A quiet moment, the only time that note may open: nothing held down (a drag, a part off the palette), nothing pressed,
   typed or moved for QUIET_MS, no measuring, no sweep or study running, no dialog, menu or list open, no box being typed
   in, and no part in use under where the note would stand.
   s: { held, still (ms since the last of them), measuring, running, open, typing, under } */
export const QUIET_MS = 2500;
export const quietNow = s => !(s.held || !(s.still >= QUIET_MS) || s.measuring || s.running || s.open || s.typing || s.under);
export const WORK_EDITS = 10, WORK_MS = 5 * 60e3;
export function workDue(s) {
  if (!s.on || !s.signedOut || s.asked || !(s.edits > 0)) return '';
  if (s.edits < WORK_EDITS && s.since < WORK_MS) return 'later';
  if (!(s.parts > 0)) return '';
  return s.busy ? 'later' : 'now';
}
