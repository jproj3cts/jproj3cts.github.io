/* ==========================================================================
   One look at the bench
   A picture is drawn, and its panels brought up to date, in one go of the page: nothing on the bench is set meanwhile. But
   whatever they show asked for the circuits' answer by itself, and to know that the kept one was still of this bench each
   wrote the whole bench out as a key: with a photodiode's panel open in Live, some twenty-five times a picture.
   For the length of asOne(fn) such an answer is taken again as it was, without the key. It is let go at the end, when
   anything that changes without the bench does (of: the trace, the clock's moment, an answer landing from a worker), and by
   lookOver, for what does set the bench on the way (an exercise's putting back). Nothing is kept from one picture to the next.
   check: for the tests, every answer kept is worked out afresh too, and one that is not the same is counted in wrong.
   ========================================================================== */
export const LOOK = { kept: null, of: null, check: false, hits: 0, made: 0, wrong: [] };
export function asOne(fn) {
  if (LOOK.kept) return fn();
  LOOK.kept = new Map(); LOOK.of = null;
  try { return fn(); } finally { LOOK.kept = LOOK.of = null; }
}
export const lookOver = () => { LOOK.kept = LOOK.of = null; };
/* what make() gives, or gave already in this look: name what it is, of all it goes by but the bench, same(a, b) */
export function inLook(name, of, make, same = Object.is) {
  if (!LOOK.kept) return make();
  if (!LOOK.of || of.length !== LOOK.of.length || of.some((v, i) => !Object.is(v, LOOK.of[i]))) { LOOK.kept = new Map(); LOOK.of = of; }
  const K = LOOK.kept, at = LOOK.of;
  if (K.has(name)) {
    LOOK.hits++;
    const v = K.get(name);
    if (LOOK.check) { LOOK.kept = null; let w; try { w = make(); } finally { LOOK.kept = K; } if (!same(v, w)) LOOK.wrong.push(typeof name === 'string' ? name : name.name || 'a reading'); }
    return v;
  }
  LOOK.made++;
  const v = make();
  // (kept only if nothing it goes by has moved on while it was worked out: LOOK.of is then another's)
  if (LOOK.kept === K && LOOK.of === at) K.set(name, v);
  return v;
}
