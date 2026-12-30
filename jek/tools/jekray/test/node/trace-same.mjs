/* What the tests of kept and handed-over traces share (trace-store.test.mjs, trace-taken.test.mjs): the examples, what a
   trace shows as plain numbers, a trace made from nothing, and the setting to move on a bench. */
import fs from 'node:fs';
import { engine, openBench } from '../../headless.mjs';
await engine();
export const TR = await import('../../src/engines/trace.js');
export const { hooks } = await import('../../src/core/hooks.js');
export const { getPath, setParam } = await import('../../src/state/params.js');
export const ST = await import('../../src/state/project.js');
export const EL = await import('../../src/state/elements.js');

export const DIR = new URL('../../../demos/', import.meta.url);
export const demos = fs.readdirSync(DIR).filter(f => f.endsWith('.jekray')).sort();
/* what a trace shows, as plain numbers (functions and the trace's own caches left out) */
export const shown = T => JSON.stringify({ rays: T.rays, beams: T.beams, screens: T.screens, blocked: T.blocked, absorbed: T.absorbed, emitted: T.emitted, scat: T.scat && T.scat.parts,
  net: T.net && T.net.pd ? [...T.net.pd.entries()] : null }, (k, v) => (typeof v === 'function' ? undefined : v instanceof Map ? [...v.entries()] : ArrayBuffer.isView(v) ? Array.from(v) : v));
export const fresh = () => { TR.dropTraceStore(); TR.setLastTraceKey(null); TR.traceScene(); return { s: shown(TR.lastTrace), v: [...EL.VSRC.keys()].sort().join() }; };
/* the parameter to move: the bench's first sweep, else the first part's x */
export function pick() {
  for (const el of ST.project.elements) for (const [path, sw] of Object.entries(el.sweeps || {})) if (typeof getPath(el, path) === 'number') return [el, path, sw.min, sw.max];
  const el = ST.project.elements.find(e => typeof e.x === 'number' && e.type !== 'source' && e.type !== 'draw');
  return el ? [el, 'x', el.x - 0.5, el.x + 0.5] : null;
}
export { openBench };
