/* What a saved file opens to, in figures: each part's volume, area, box and faces' names, each plane and sketch, what each
   feature says, and the file as it is written again (its digest). fixtures/before-fields.json is this of the demo and the fixtures as
   they were before the format had its optional fields (24 Dec 2026), and fields.test.mjs holds them to it. */
import { createHash } from 'node:crypto';
import { fileData, normFile } from '../../src/core/doc.js';

const r = v => (typeof v === 'number' ? +v.toFixed(6) + 0 : Array.isArray(v) ? v.map(r) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, r(x)])) : v);
export function openedAs(K, text) {
  const F = normFile(JSON.parse(text)), out = { saved: createHash('sha256').update(JSON.stringify(fileData(F))).digest('hex'), tabs: [] };
  for (const t of F.tabs.filter(x => x.kind === 'studio')) {
    const R = K.regen(t), S = K.state();
    out.tabs.push(r({ parts: R.parts.map(p => ({ id: p.id, volume: p.volume, area: p.area, bbox: p.bbox, faces: p.faceNames })), frames: R.frames, says: R.features.map(f => (f.ok ? f.info.warn || 'ok' : f.error || 'off')), sketches: Object.fromEntries(Object.entries(S.sketches).map(([k, s]) => [k, s.ents.filter(e => e.t !== 'image')])) }));
  }
  return out;
}
