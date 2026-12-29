/* A bench of a set size: the table a bench tab stands on, as its owner has it, in place of one that grows round its parts.
   Kept with the tab as `table`: { cx, cy, w, h } in mm, its middle, its width (along x) and its depth (along y). Its holes are the
   bench's, 25 mm apart, so it is whole holes each way, its edge half a pitch out from the last of them. It is drawn, in 2D
   and in 3D; the light does not meet it (it lies under the parts), as it does not the table that fits. */
export const TABLE_PITCH = 25, TABLE_MIN = 50, TABLE_MAX = 10000;
const across = v => Math.min(TABLE_MAX, Math.max(TABLE_MIN, Math.round(v / TABLE_PITCH) * TABLE_PITCH));
// (its low edge halfway between two holes)
const middle = (c, w) => Math.round((c - w / 2 + TABLE_PITCH / 2) / TABLE_PITCH) * TABLE_PITCH - TABLE_PITCH / 2 + w / 2;
/* a table as kept: whole holes, on the bench's holes; null for none, or one that is not a size */
export function normTable(t) {
  if (!t || typeof t !== 'object' || !(+t.w > 0) || !(+t.h > 0) || !Number.isFinite(+t.w) || !Number.isFinite(+t.h)) return null;
  const w = across(+t.w), h = across(+t.h), c = v => (Number.isFinite(+v) ? Math.min(1e5, Math.max(-1e5, +v)) : 0);
  return { cx: middle(c(t.cx), w), cy: middle(c(t.cy), h), w, h };
}
export const tableEdges = t => ({ x0: t.cx - t.w / 2, x1: t.cx + t.w / 2, y0: t.cy - t.h / 2, y1: t.cy + t.h / 2 });
