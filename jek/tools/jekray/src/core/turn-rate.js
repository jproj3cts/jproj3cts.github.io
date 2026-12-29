/* Whether a computer turns the 3D view too slowly for how finely it is drawn (ui/view3d.js, View › 3D graphics): from the
   times of its last TURN_N frames drawn while the view turned, ms, or of a dozen that took 3 s (a computer at a few frames
   a second would take many turns to draw TURN_N). Its middle time, so a hitch (a shader made, a picture
   loading) does not count, and past 36 ms: about 30 frames a second, but not a screen kept at 30 to save its battery. */
export const TURN_N = 40, TURN_SLOW = 36;
export function turnsSlowly(ms) {
  const q = ms.slice(-TURN_N).sort((a, b) => a - b);
  if (q.length < TURN_N && (q.length < 12 || q.reduce((a, b) => a + b, 0) < 3000)) return false;
  return q[q.length >> 1] > TURN_SLOW;
}
