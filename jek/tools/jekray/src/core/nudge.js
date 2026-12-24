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
/* The note after another bench was opened over one with changes not saved (io/nudges.js workLeft): never while someone
   builds, so it goes with the opening or not at all. The person is known to be signed out, has not been asked this
   session, the bench that was there had parts and changes not saved, and this browser keeps it (kept), as the note says.
   Held back while something else is up (busy), and given up once the new bench is changed or LEFT_MS have gone by.
   s: { on, signedOut, asked, parts, unsaved, kept, changed, since, busy }; 'now', 'later' (looked at again) or '' (not this time) */
export const LEFT_MS = 8e3;
export function leftDue(s) {
  if (!s.on || !s.signedOut || s.asked || !(s.parts > 0) || !s.unsaved || !s.kept || s.changed || s.since > LEFT_MS) return '';
  return s.busy ? 'later' : 'now';
}
/* A moment that note may open in: nothing held down (a drag, a part off the palette), no dialog, menu or list open, no
   box being typed in, and no part in use under where the note would stand. s: { held, open, typing, under } */
export const quietNow = s => !(s.held || s.open || s.typing || s.under);
