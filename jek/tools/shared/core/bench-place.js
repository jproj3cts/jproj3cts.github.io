/* Which bench is on the page, of those that have been since it was opened: a number for each, and the cloud link each one
   had when it left. An Undo that brings back the bench before (File > Open undone) brings its own link back with it, so the
   bench that comes back is never saved over the cloud bench it was replaced by. Every app's undo steps carry the number
   (placeNow). A bench opened again from its own cloud copy stays the same one. */
let place = 1, places = 1;
const placeLinks = new Map();
export const placeNow = () => place;
/* another bench takes this one's place; link: the cloud link of the one that leaves */
export function placeNew(link) { placeLinks.set(place, link || null); place = ++places; }
/* the bench with this number is back: its link (null for none), or undefined when it never left */
export function placeBack(n, link) {
  if (n === undefined || n === place) return undefined;
  placeLinks.set(place, link || null); place = n;
  return placeLinks.get(n) || null;
}
/* an undo step that is the whole bench as text (JEKion, JEKfilm, JEKcad), with the place it is of; and the two again */
export const placeStep = json => place + '\n' + json;
export function placeSplit(step) { const i = step.indexOf('\n'); return { at: +step.slice(0, i), json: step.slice(i + 1) }; }
